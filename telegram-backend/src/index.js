const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
const STATUSES = ["PENDING", "DONE", "MISSED", "POSTPONED", "CANCELLED"];

function reply(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}
function cors(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type, x-ines-account",
    "vary": "Origin"
  };
}
function randomToken(bytes = 24) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
}
async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
async function telegram(env, method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || "Telegram API error");
  return result.result;
}
function keyboard() {
  return { inline_keyboard: [[
    { text: "Aujourd’hui", callback_data: "menu:today" },
    { text: "Mes habitudes", callback_data: "menu:habits" }
  ], [
    { text: "Progression", callback_data: "menu:progress" },
    { text: "Aide", callback_data: "menu:help" }
  ]] };
}
async function send(env, chatId, text, markup) {
  return telegram(env, "sendMessage", {
    chat_id: chatId, text, reply_markup: markup, disable_web_page_preview: true
  });
}
async function handleStart(message, env) {
  const chatId = String(message.chat.id);
  const telegramUserId = String(message.from.id);
  const payload = (message.text || "").trim().split(/\s+/).slice(1)[0];

  if (payload) {
    const codeHash = await digest(payload.toUpperCase());
    const pairing = await env.DB.prepare(
      "SELECT account_id FROM telegram_pairing_codes WHERE code_hash = ? AND expires_at > ? AND consumed_at IS NULL"
    ).bind(codeHash, new Date().toISOString()).first();

    if (!pairing) {
      await send(env, chatId, "Code invalide ou expiré. Génère un nouveau code depuis INES-OS.");
      return;
    }
    const now = new Date().toISOString();
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO telegram_links (account_id, telegram_user_id, telegram_chat_id, linked_at) VALUES (?, ?, ?, ?)").bind(pairing.account_id, telegramUserId, chatId, now),
        env.DB.prepare("UPDATE telegram_pairing_codes SET consumed_at = ? WHERE code_hash = ? AND consumed_at IS NULL").bind(now, codeHash)
      ]);
      await send(env, chatId, "Connexion établie avec INES-OS. Utilise le menu ci-dessous pour commencer.", keyboard());
    } catch {
      await send(env, chatId, "Ce compte Telegram est déjà associé ou le code vient d’être utilisé. Vérifie la liaison dans INES-OS.");
    }
    return;
  }

  const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? OR telegram_chat_id = ?").bind(telegramUserId, chatId).first();
  if (linked) {
    await send(env, chatId, "INES-OS est connecté. Choisis une commande.", keyboard());
  } else {
    await send(env, chatId, "Pour connecter INES-OS, ouvre l’application, génère un code de liaison puis envoie /start suivi de ce code ici.\n\nExemple : /start ABC123");
  }
}
async function handleUpdate(update, env) {
  if (update.message?.text) {
    const msg = update.message;
    const chatId = String(msg.chat.id);
    const command = msg.text.trim().split(/\s+/)[0].split("@")[0].toLowerCase();
    if (command === "/start") return handleStart(msg, env);

    const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? AND telegram_chat_id = ?")
      .bind(String(msg.from.id), chatId).first();
    if (!linked) {
      await send(env, chatId, "Compte non associé. Ouvre INES-OS et utilise la fonction de liaison Telegram.");
      return;
    }
    if (command === "/help") {
      await send(env, chatId, "Commandes INES-OS :\n/today — actions du jour\n/habits — habitudes\n/progress — progression\n/help — aide", keyboard());
    } else if (command === "/today" || command === "/habits" || command === "/progress") {
      await send(env, chatId, "La liaison est active. La synchronisation des actions, habitudes et XP sera activée dans la prochaine étape.", keyboard());
    } else {
      await send(env, chatId, "Commande inconnue. Utilise /help.", keyboard());
    }
    return;
  }

  if (update.callback_query) {
    const q = update.callback_query;
    const chatId = String(q.message?.chat?.id || "");
    const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? AND telegram_chat_id = ?")
      .bind(String(q.from.id), chatId).first();
    if (!linked) {
      await telegram(env, "answerCallbackQuery", { callback_query_id: q.id, text: "Compte non associé." });
      return;
    }
    const action = (q.data || "").split(":")[1];
    const messages = {
      today: "La synchronisation des actions du jour arrive dans la prochaine étape.",
      habits: "La synchronisation des habitudes arrive dans la prochaine étape.",
      progress: "La progression sera affichée après activation de la synchronisation.",
      help: "Commandes : /today, /habits, /progress, /help."
    };
    await telegram(env, "answerCallbackQuery", { callback_query_id: q.id });
    if (messages[action]) await send(env, chatId, messages[action], keyboard());
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = cors(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (request.method === "GET" && url.pathname === "/health") {
      return reply({
        ok: true, service: "ines-os-api",
        databaseConfigured: Boolean(env.DB),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        webhookConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET)
      }, 200, headers);
    }

    if (request.method === "POST" && url.pathname === "/api/telegram/pairing") {
      if (!env.DB) return reply({ error: "Database unavailable" }, 503, headers);
      const accountId = randomToken(16);
      const code = randomToken(4).toUpperCase();
      const codeHash = await digest(code);
      const now = new Date();
      const expires = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      await env.DB.prepare("INSERT INTO accounts (id, timezone) VALUES (?, 'Europe/Paris')").bind(accountId).run();
      await env.DB.prepare("INSERT INTO telegram_pairing_codes (code_hash, account_id, expires_at) VALUES (?, ?, ?)")
        .bind(codeHash, accountId, expires).run();
      return reply({ ok: true, accountId, code, expiresAt: expires, instructions: `Dans Telegram, envoie /start ${code} au bot INES-OS.` }, 200, headers);
    }

    if ((request.method === "GET" || request.method === "POST") && url.pathname === "/api/sync") {
      if (!env.DB) return reply({ error: "Database unavailable" }, 503, headers);
      const accountId = request.headers.get("x-ines-account") || "";
      if (!/^[a-f0-9]{32}$/.test(accountId)) return reply({ error: "Unauthorized" }, 401, headers);
      const account = await env.DB.prepare("SELECT id FROM accounts WHERE id = ?").bind(accountId).first();
      if (!account) return reply({ error: "Unauthorized" }, 401, headers);
      if (request.method === "GET") {
        const rows = await env.DB.prepare("SELECT id, item_type, payload_json, status, scheduled_at, revision, updated_at FROM sync_items WHERE account_id = ? ORDER BY updated_at ASC").bind(accountId).all();
        return reply({ ok: true, items: (rows.results || []).map(row => ({ id: row.id, type: row.item_type, payload: JSON.parse(row.payload_json), status: row.status, scheduledAt: row.scheduled_at, revision: row.revision, updatedAt: row.updated_at })) }, 200, headers);
      }
      let body;
      try { body = await request.json(); } catch { return reply({ error: "Invalid JSON" }, 400, headers); }
      if (!Array.isArray(body.items) || body.items.length > 500) return reply({ error: "Invalid items" }, 400, headers);
      const now = new Date().toISOString();
      const statements = [];
      for (const item of body.items) {
        if (!item || !["task", "habit"].includes(item.type) || !["PENDING", "DONE", "MISSED", "POSTPONED", "CANCELLED"].includes(item.status)) continue;
        const id = String(item.id || "");
        if (!id || id.length > 100) continue;
        const payload = JSON.stringify(item.payload || {});
        const scheduledAt = item.scheduledAt ? String(item.scheduledAt) : null;
        statements.push(env.DB.prepare(
          "INSERT INTO sync_items (id, account_id, item_type, payload_json, status, scheduled_at, revision, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?) ON CONFLICT(account_id, id) DO UPDATE SET item_type = excluded.item_type, payload_json = excluded.payload_json, status = excluded.status, scheduled_at = excluded.scheduled_at, revision = sync_items.revision + CASE WHEN sync_items.payload_json != excluded.payload_json OR sync_items.status != excluded.status OR COALESCE(sync_items.scheduled_at,'') != COALESCE(excluded.scheduled_at,'') THEN 1 ELSE 0 END, updated_at = CASE WHEN sync_items.payload_json != excluded.payload_json OR sync_items.status != excluded.status OR COALESCE(sync_items.scheduled_at,'') != COALESCE(excluded.scheduled_at,'') THEN excluded.updated_at ELSE sync_items.updated_at END"
        ).bind(id, accountId, item.type, payload, item.status, scheduledAt, now));
      }
      if (statements.length) await env.DB.batch(statements);
      const rows = await env.DB.prepare("SELECT id, item_type, payload_json, status, scheduled_at, revision, updated_at FROM sync_items WHERE account_id = ? ORDER BY updated_at ASC").bind(accountId).all();
      return reply({ ok: true, items: (rows.results || []).map(row => ({ id: row.id, type: row.item_type, payload: JSON.parse(row.payload_json), status: row.status, scheduledAt: row.scheduled_at, revision: row.revision, updatedAt: row.updated_at })) }, 200, headers);
    }

    if (request.method === "POST" && url.pathname === "/telegram/webhook") {
      const expected = env.TELEGRAM_WEBHOOK_SECRET;
      const supplied = request.headers.get("x-telegram-bot-api-secret-token");
      if (!expected || !supplied || supplied !== expected) return reply({ error: "Unauthorized" }, 401);
      let update;
      try { update = await request.json(); } catch { return reply({ error: "Invalid JSON" }, 400); }
      if (!Number.isInteger(update?.update_id)) return reply({ error: "Invalid Telegram update" }, 400);
      const exists = await env.DB.prepare("SELECT update_id FROM processed_telegram_updates WHERE update_id = ?").bind(update.update_id).first();
      if (exists) return reply({ ok: true, duplicate: true });
      try {
        await handleUpdate(update, env);
        await env.DB.prepare("INSERT OR IGNORE INTO processed_telegram_updates (update_id) VALUES (?)").bind(update.update_id).run();
      } catch (error) {
        console.error("Telegram update failed", error);
        return reply({ error: "Update processing failed" }, 500);
      }
      return reply({ ok: true, accepted: true });
    }
    return reply({ error: "Not found" }, 404, headers);
  },
  async scheduled(controller, env, ctx) {
    // Notification scheduler is intentionally deferred until PWA sync is live.
    ctx.waitUntil(Promise.resolve());
  }
};
