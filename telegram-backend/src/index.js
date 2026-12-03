const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function reply(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}
function cors(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization, content-type, x-ines-account",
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
const APP_URL = "https://lifeos-personal.6hh7gb2bdv.workers.dev/";
function itemDeepLink(item) {
  const key = item.item_type === "habit" ? "openHabit" : "openTask";
  return APP_URL + "?" + key + "=" + encodeURIComponent(item.id);
}
function deadlineEmoji(item, today) {
  if (item.item_type === "habit") return "🔁";
  const deadline = item.payload && item.payload.deadline;
  if (!deadline) return "♾️";
  if (deadline < today) return "🔴";
  if (deadline === today) return "🟠";
  const tomorrow = new Date(today + "T12:00:00");
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = tomorrow.getFullYear() + "-" + String(tomorrow.getMonth()+1).padStart(2,"0") + "-" + String(tomorrow.getDate()).padStart(2,"0");
  return deadline === next ? "🟡" : "📅";
}
function difficultyEmoji(item) {
  const difficulty = Number(item.payload && item.payload.difficulty) || 2;
  if (difficulty <= 1) return "🟢";
  if (difficulty <= 2) return "🟡";
  if (difficulty <= 3) return "🟠";
  return "🔥";
}
function itemLabel(item, today) {
  const title = String(item.payload && (item.payload.text || item.payload.name) || "Élément").slice(0, 110);
  return (item.item_type === "task" ? "⬜ " + deadlineEmoji(item, today) + " " + difficultyEmoji(item) : "⬜ 🔁") + " " + title;
}
function itemOpenButton(item, label) {
  return { text: "💟", url: itemDeepLink(item) };
}
function keyboard() {
  return { inline_keyboard: [[
    { text: "Aujourd’hui", callback_data: "menu:today" },
    { text: "Mes habitudes", callback_data: "menu:habits" }
  ], [
    { text: "Vue d’ensemble", callback_data: "menu:overview" },
    { text: "Aide", callback_data: "menu:help" }
  ]] };
}
async function send(env, chatId, text, markup) {
  return telegram(env, "sendMessage", {
    chat_id: chatId, text, reply_markup: markup, disable_web_page_preview: true
  });
}

async function handleStart(message, env) {
  const chatId = String(message.chat.id), telegramUserId = String(message.from.id);
  const payload = (message.text || "").trim().split(/\s+/).slice(1)[0];
  if (payload) {
    const codeHash = await digest(payload.toUpperCase());
    const pairing = await env.DB.prepare("SELECT account_id FROM telegram_pairing_codes WHERE code_hash = ? AND expires_at > ? AND consumed_at IS NULL").bind(codeHash, new Date().toISOString()).first();
    if (!pairing) { await send(env, chatId, "Code invalide ou expiré. Génère un nouveau code depuis INES-OS."); return; }
    const now = new Date().toISOString();
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO telegram_links (account_id, telegram_user_id, telegram_chat_id, linked_at) VALUES (?, ?, ?, ?)").bind(pairing.account_id, telegramUserId, chatId, now),
        env.DB.prepare("UPDATE telegram_pairing_codes SET consumed_at = ? WHERE code_hash = ? AND consumed_at IS NULL").bind(now, codeHash)
      ]);
      await send(env, chatId, "Connexion établie avec INES-OS. Utilise le menu ci-dessous pour commencer.", keyboard());
    } catch { await send(env, chatId, "Ce compte Telegram est déjà associé ou le code vient d’être utilisé. Vérifie la liaison dans INES-OS."); }
    return;
  }
  const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? OR telegram_chat_id = ?").bind(telegramUserId, chatId).first();
  if (linked) await send(env, chatId, "INES-OS est connecté. Choisis une commande.", keyboard());
  else await send(env, chatId, "Pour connecter INES-OS, ouvre l’application, génère un code de liaison puis envoie /start suivi de ce code ici.\n\nExemple : /start ABC123");
}

function helpText() {
  return [
    "GUIDE DES EMOJIS — INES-OS",
    "",
    "/today : actions, un message par action",
    "/habits : habitudes, un message par habitude",
    "/overview : synthèse groupée des actions",
    "",
    "REPÈRES DANS UNE ACTION",
    "⬜ Action à faire",
    "🔁 Habitude récurrente",
    "💟 Ouvrir directement la fiche dans INES-OS",
    "",
    "ÉCHÉANCE — 1er emoji",
    "🔴 En retard",
    "🟠 Échéance aujourd’hui",
    "🟡 Échéance demain",
    "📅 Échéance ultérieure",
    "♾️ Aucune échéance définie",
    "",
    "DIFFICULTÉ — 2e emoji",
    "🟢 Facile",
    "🟡 Moyenne",
    "🟠 Difficile",
    "🔥 Très difficile",
    "",
    "STATUT",
    "Réalisé : terminé dans INES-OS",
    "Non réalisé : marqué comme non réalisé",
    "Reporté : nouvelle date planifiée",
    "À faire : encore en attente",
    "",
    "Telegram sert à consulter et ouvrir les fiches. Les statuts et les XP se gèrent uniquement dans INES-OS."
  ].join("\n");
}
function taskGroupLabel(item, today) {
  if (item.status === "DONE") return "RÉALISÉES";
  if (item.status === "MISSED") return "NON RÉALISÉES";
  if (item.status === "POSTPONED") return "REPORTÉES";
  const deadline = item.payload && item.payload.deadline;
  if (!deadline) return "SANS ÉCHÉANCE";
  if (deadline < today) return "EN RETARD";
  if (deadline === today) return "À FAIRE AUJOURD’HUI";
  const tomorrow = new Date(today + "T12:00:00");
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = tomorrow.getFullYear() + "-" + String(tomorrow.getMonth()+1).padStart(2,"0") + "-" + String(tomorrow.getDate()).padStart(2,"0");
  return deadline === next ? "DEMAIN" : "PLUS TARD";
}

async function loadItems(env, accountId, type, today) {
  const query = type === "habit"
    ? "SELECT id, item_type, payload_json, status, scheduled_at FROM sync_items WHERE account_id = ? AND item_type = 'habit' AND json_extract(payload_json, '$.day') = ? AND status != 'CANCELLED' ORDER BY scheduled_at ASC"
    : "SELECT id, item_type, payload_json, status, scheduled_at FROM sync_items WHERE account_id = ? AND item_type = 'task' AND status != 'CANCELLED' ORDER BY scheduled_at ASC";
  const result = type === "habit" ? await env.DB.prepare(query).bind(accountId, today).all() : await env.DB.prepare(query).bind(accountId).all();
  return (result.results || []).map(row => ({ ...row, item_type: row.item_type, payload: JSON.parse(row.payload_json || "{}") }));
}
async function showItems(env, chatId, accountId, type) {
  const p = parisParts(new Date()), today = p.year + "-" + p.month + "-" + p.day;
  const items = await loadItems(env, accountId, type, today);
  if (!items.length) {
    await send(env, chatId, type === "habit" ? "Aucune habitude prévue aujourd’hui." : "Aucune action synchronisée.", keyboard());
    return;
  }
  for (const item of items.slice(0, 40)) {
    const status = item.status === "DONE" ? "Réalisé" : item.status === "MISSED" ? "Non réalisé" : item.status === "POSTPONED" ? "Reporté" : "À faire";
    const scheduled = scheduledLocalParts(item.scheduled_at);
    const time = scheduled ? "\nHeure : " + String(scheduled.hour).padStart(2,"0") + ":" + String(scheduled.minute).padStart(2,"0") : "";
    await send(env, chatId, itemLabel(item, today) + "\nStatut : " + status + time, { inline_keyboard: [[itemOpenButton(item)]] });
  }
}
async function showOverview(env, chatId, accountId) {
  const p = parisParts(new Date()), today = p.year + "-" + p.month + "-" + p.day;
  const items = await loadItems(env, accountId, "task", today);
  const groups = ["RÉALISÉES","NON RÉALISÉES","REPORTÉES","EN RETARD","À FAIRE AUJOURD’HUI","DEMAIN","PLUS TARD","SANS ÉCHÉANCE"];
  const buckets = Object.fromEntries(groups.map(name => [name, []]));
  for (const item of items) buckets[taskGroupLabel(item, today)].push(item);
  const lines = ["ACTIONS — VUE D’ENSEMBLE", ""];
  for (const group of groups) {
    const entries = buckets[group];
    if (!entries.length) continue;
    lines.push(group + " · " + entries.length);
    for (const item of entries.slice(0, 12)) lines.push(itemLabel(item, today));
    if (entries.length > 12) lines.push("… +" + (entries.length - 12) + " autres");
    lines.push("");
  }
  if (!items.length) lines.push("Aucune action synchronisée.");
  await send(env, chatId, lines.join("\n").trim().slice(0, 3900), keyboard());
}

async function handleUpdate(update, env) {
  if (update.message?.text) {
    const msg = update.message, chatId = String(msg.chat.id);
    const command = msg.text.trim().split(/\s+/)[0].split("@")[0].toLowerCase();
    if (command === "/start") return handleStart(msg, env);
    const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? AND telegram_chat_id = ?").bind(String(msg.from.id), chatId).first();
    if (!linked) { await send(env, chatId, "Compte non associé. Ouvre INES-OS et utilise la fonction de liaison Telegram."); return; }
    if (command === "/help") await send(env, chatId, helpText(), keyboard());
    else if (command === "/today") await showItems(env, chatId, linked.account_id, "task");
    else if (command === "/habits") await showItems(env, chatId, linked.account_id, "habit");
    else if (command === "/overview") await showOverview(env, chatId, linked.account_id);
    else if (command === "/progress") {
      const row = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) AS done FROM sync_items WHERE account_id = ? AND item_type = 'task'").bind(linked.account_id).first();
      await send(env, chatId, "Progression synchronisée\nActions : " + (row?.done || 0) + " réalisées sur " + (row?.total || 0) + ".", keyboard());
    } else await send(env, chatId, "Commande inconnue. Utilise /help.", keyboard());
    return;
  }
  if (update.callback_query) {
    const q = update.callback_query, chatId = String(q.message?.chat?.id || "");
    const linked = await env.DB.prepare("SELECT account_id FROM telegram_links WHERE telegram_user_id = ? AND telegram_chat_id = ?").bind(String(q.from.id), chatId).first();
    if (!linked) { await telegram(env, "answerCallbackQuery", { callback_query_id: q.id, text: "Compte non associé." }); return; }
    const parts = (q.data || "").split(":");
    if (parts[0] === "menu") {
      await telegram(env, "answerCallbackQuery", { callback_query_id: q.id });
      if (parts[1] === "today") return showItems(env, chatId, linked.account_id, "task");
      if (parts[1] === "habits") return showItems(env, chatId, linked.account_id, "habit");
      if (parts[1] === "overview") return showOverview(env, chatId, linked.account_id);
      if (parts[1] === "progress") {
        const row = await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) AS done FROM sync_items WHERE account_id = ? AND item_type = 'task'").bind(linked.account_id).first();
        return send(env, chatId, "Progression : " + (row?.done || 0) + " réalisés sur " + (row?.total || 0) + " actions synchronisées.", keyboard());
      }
      if (parts[1] === "help") return send(env, chatId, helpText(), keyboard());
    }
    await telegram(env, "answerCallbackQuery", { callback_query_id: q.id });
  }
}

function parisParts(date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}
function slotMatches(now, hour, minute) {
  const p = parisParts(now);
  const current = Number(p.hour) * 60 + Number(p.minute);
  const start = Math.floor(current / 5) * 5;
  return start === hour * 60 + minute;
}
function scheduledLocalParts(value) {
  if (!value) return null;
  const raw = String(value).trim();

  // Date-only deadlines use the default reminder time: 09:00 Paris.
  let match = /^(\d{4}-\d{2}-\d{2})$/.exec(raw);
  if (match) return { day: match[1], hour: 9, minute: 0 };

  // ISO timestamps with Z or an explicit offset are absolute instants.
  // Convert them to Europe/Paris before comparing reminder slots.
  if (/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    const p = parisParts(date);
    return { day: p.year + "-" + p.month + "-" + p.day, hour: Number(p.hour), minute: Number(p.minute) };
  }

  // Offset-free timestamps are local wall-clock values from INES-OS.
  match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(raw);
  if (match) return { day: match[1], hour: Number(match[2]), minute: Number(match[3]) };

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  const p = parisParts(date);
  return { day: p.year + "-" + p.month + "-" + p.day, hour: Number(p.hour), minute: Number(p.minute) };
}
async function deliverOnce(env, accountId, chatId, key, type, scheduledFor, message, markup) {
  const now = new Date();
  const reservedAt = now.toISOString();
  const staleBefore = new Date(now.getTime() - 2 * 60 * 1000).toISOString();
  const reservation = await env.DB.prepare("INSERT OR IGNORE INTO telegram_deliveries (delivery_key, account_id, telegram_chat_id, delivery_type, scheduled_for, reserved_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(key, accountId, chatId, type, scheduledFor, reservedAt).run();
  let claimed = !!reservation.meta && Number(reservation.meta.changes) === 1;
  if (!claimed) {
    const reclaimed = await env.DB.prepare("UPDATE telegram_deliveries SET reserved_at = ? WHERE delivery_key = ? AND sent_at IS NULL AND (reserved_at IS NULL OR reserved_at < ?)")
      .bind(reservedAt, key, staleBefore).run();
    claimed = !!reclaimed.meta && Number(reclaimed.meta.changes) === 1;
  }
  if (!claimed) return false;
  try {
    const sent = await send(env, chatId, message, markup);
    await env.DB.prepare("UPDATE telegram_deliveries SET message_id = ?, sent_at = ?, reserved_at = NULL WHERE delivery_key = ? AND reserved_at = ?")
      .bind(String(sent.message_id), new Date().toISOString(), key, reservedAt).run();
    return true;
  } catch (error) {
    await env.DB.prepare("DELETE FROM telegram_deliveries WHERE delivery_key = ? AND sent_at IS NULL AND reserved_at = ?").bind(key, reservedAt).run();
    throw error;
  }
}
async function runNotifications(env, now) {
  if (!env.DB || !env.TELEGRAM_BOT_TOKEN) return;
  const p = parisParts(now);
  const day = p.year + "-" + p.month + "-" + p.day;
  const hh = Number(p.hour), mm = Number(p.minute);
  const slot = Math.floor(mm / 5) * 5;
  const links = await env.DB.prepare("SELECT account_id, telegram_chat_id FROM telegram_links").all();
  for (const link of links.results || []) {
    const rows = await env.DB.prepare("SELECT id, item_type, payload_json, status, scheduled_at, revision FROM sync_items WHERE account_id = ? AND status IN ('PENDING','POSTPONED')").bind(link.account_id).all();
    const items = (rows.results || []).map(row => ({ ...row, payload: JSON.parse(row.payload_json || "{}"), schedule: scheduledLocalParts(row.scheduled_at) }));
    const todays = items.filter(item => item.schedule && item.schedule.day === day && item.status !== "CANCELLED");
    if (hh === 8 && slot === 0) {
      const tasks = todays.filter(x => x.item_type === "task");
      const habits = todays.filter(x => x.item_type === "habit");
      const lines = ["Bonjour. Voici ton programme du jour :"];
      const buttons = [];
      if (tasks.length) {
        lines.push("", "Actions", ...tasks.map(x => itemLabel(x, day)));
        buttons.push(...tasks.slice(0, 8).map(x => [itemOpenButton(x)]));
      }
      if (habits.length) {
        lines.push("", "Habitudes", ...habits.map(x => itemLabel(x, day) + (x.schedule ? " — " + String(x.schedule.hour).padStart(2, "0") + ":" + String(x.schedule.minute).padStart(2, "0") : "")));
        buttons.push(...habits.slice(0, Math.max(0, 8-buttons.length)).map(x => [itemOpenButton(x)]));
      }
      if (!tasks.length && !habits.length) lines.push("", "Aucun élément planifié ou synchronisé pour aujourd’hui.");
      await deliverOnce(env, link.account_id, link.telegram_chat_id, "morning:" + link.account_id + ":" + day, "morning_summary", day + "T08:00", lines.join("\n"), buttons.length ? { inline_keyboard: buttons } : keyboard());
    }
    if ((hh === 14 || hh === 18) && slot === 0) {
      const pending = todays.filter(x => x.status === "PENDING" && (x.item_type === "task" || x.item_type === "habit"));
      const label = hh === 14 ? "Rappel de 14 h" : "Rappel de 18 h";
      const lines = [label + " — voici ce qu’il reste à faire :"];
      const buttons = pending.slice(0, 8).map(x => [itemOpenButton(x)]);
      if (pending.length) lines.push(...pending.map(x => itemLabel(x, day)));
      else lines.push("Tout est à jour pour le moment.");
      await deliverOnce(env, link.account_id, link.telegram_chat_id, "reminder:" + link.account_id + ":" + day + ":" + hh, "global_reminder", day + "T" + String(hh).padStart(2, "0") + ":00", lines.join("\n"), buttons.length ? { inline_keyboard: buttons } : keyboard());
    }
    const due = todays.filter(x => x.schedule && x.schedule.hour === hh && Math.floor(x.schedule.minute / 5) === Math.floor(mm / 5));
    const dueHabits = due.filter(x => x.item_type === "habit");
    if (dueHabits.length) {
      const names = dueHabits.map(x => itemLabel(x, day));
      const buttons = dueHabits.slice(0, 8).map(x => [itemOpenButton(x)]);
      const minuteKey = String(hh).padStart(2, "0") + ":" + String(slot).padStart(2, "0");
      await deliverOnce(env, link.account_id, link.telegram_chat_id, "habit-time:" + link.account_id + ":" + day + ":" + minuteKey, "habit_group", day + "T" + minuteKey, "Habitudes prévues à " + minuteKey + "\n" + names.join("\n"), { inline_keyboard: buttons });
    }
    for (const item of due.filter(x => x.item_type === "task")) {
      const title = itemLabel(item, day);
      const timeKey = String(hh).padStart(2, "0") + ":" + String(slot).padStart(2, "0");
      const difficulty = Number(item.payload && item.payload.difficulty) || 2;
      const difficultyText = difficulty <= 1 ? "Facile" : difficulty <= 2 ? "Moyenne" : difficulty <= 3 ? "Difficile" : "Très difficile";
      const deadlineText = item.payload && item.payload.deadline ? "Échéance : " + item.payload.deadline : "Sans échéance fixe";
      const notification = "ACTION À FAIRE\n\n" + title + "\n" + deadlineText + "\nDifficulté : " + difficultyText + "\nHeure prévue : " + timeKey;
      await deliverOnce(env, link.account_id, link.telegram_chat_id, "task-time:" + link.account_id + ":" + item.id + ":" + day + ":" + timeKey, "task_due", day + "T" + timeKey, notification, { inline_keyboard: [[itemOpenButton(item)]] });
    }
    if (hh === 23 && slot === 55) {
      await deliverOnce(env, link.account_id, link.telegram_chat_id, "closure:" + link.account_id + ":" + day, "daily_closure", day + "T23:55", "Clôture de la journée. Consulte INES-OS pour vérifier les éléments restants.", keyboard());
    }
  }
}

/* INES-OS user accounts and full-state cloud sync */
const AUTH_PASSWORD_ITERATIONS = 100000;
const AUTH_SESSION_DAYS = 365;
const AUTH_MAX_DATA_BYTES = 2_000_000;
let authSchemaReady = null;

function ensureAuthSchema(db) {
  if (!db) throw new Error("Base cloud non configurée");
  if (!authSchemaReady) {
    authSchemaReady = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, salt TEXT NOT NULL, data_json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) )"),
      db.prepare("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) )"),
      db.prepare("CREATE INDEX IF NOT EXISTS idx_sessions_user_expiry ON sessions(user_id, expires_at)"),
      db.prepare("CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at)"),
      db.prepare("CREATE TABLE IF NOT EXISTS ai_access_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, scopes_json TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, last_used_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) )"),
      db.prepare("CREATE INDEX IF NOT EXISTS idx_ai_access_tokens_user ON ai_access_tokens(user_id, created_at)")
    ]).catch(error => {
      authSchemaReady = null;
      throw error;
    });
  }
  return authSchemaReady;
}

function normalizeAccountUsername(value) {
  const cleaned = String(value ?? "").normalize("NFKC").trim().replace(/\s+/gu, " ");
  return cleaned.toLocaleLowerCase("fr-FR");
}

function hexToBytes(value) {
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function deriveAccountPasswordHash(password, saltHex) {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: hexToBytes(saltHex),
    iterations: AUTH_PASSWORD_ITERATIONS,
    hash: "SHA-256"
  }, material, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeHexEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function accountTimestamp(value) {
  if (value === undefined || value === null || value === "") return new Date().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function readAccountBody(request, maxBytes = AUTH_MAX_DATA_BYTES + 65536) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    const error = new Error("Données trop volumineuses : limite de 2 Mo.");
    error.status = 413;
    throw error;
  }
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid JSON object");
    return body;
  } catch {
    const error = new Error("Corps JSON invalide.");
    error.status = 400;
    throw error;
  }
}

function serializeAccountData(value, username = "") {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const error = new Error("État INES-OS invalide.");
    error.status = 400;
    throw error;
  }
  const json = JSON.stringify(value);
  const encoder = new TextEncoder();
  const rowBytes = encoder.encode(json).byteLength + encoder.encode(String(username)).byteLength + 512;
  if (rowBytes > AUTH_MAX_DATA_BYTES) {
    const error = new Error("Données trop volumineuses : limite de 2 Mo.");
    error.status = 413;
    throw error;
  }
  return json;
}

function accountBearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header);
  return match ? match[1].toLowerCase() : "";
}

async function findAccountSession(db, token) {
  if (!token) return null;
  return db.prepare(
    "SELECT s.token, s.user_id, s.expires_at, u.username, u.data_json, u.updated_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?"
  ).bind(token, new Date().toISOString()).first();
}

function accountSessionExpiry() {
  return new Date(Date.now() + AUTH_SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

async function createAccountSession(db, userId) {
  const token = randomToken(32);
  const expiresAt = accountSessionExpiry();
  await db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(token, userId, expiresAt).run();
  return { token, expiresAt };
}

function accountError(message, status = 400, headers = {}) {
  return reply({ ok: false, error: message }, status, headers);
}

async function handleAccountAPI(request, env, headers, url) {
  headers = { ...headers, "cache-control": "no-store", "pragma": "no-cache" };
  if (!env.DB) return accountError("Base cloud non configurée", 503, headers);
  try {
    await ensureAuthSchema(env.DB);
  } catch (error) {
    console.error("INES-OS account schema initialization failed", error);
    return accountError("Base cloud indisponible", 503, headers);
  }

  const db = env.DB;
  const path = url.pathname;
  const method = request.method;

  try {
    if (path === "/api/account/register" && method === "POST") {
      const body = await readAccountBody(request);
      const username = normalizeAccountUsername(body.username);
      if (Array.from(username).length < 2) return accountError("Pseudo trop court", 400, headers);
      const password = String(body.password ?? "");
      if (Array.from(password).length < 4) return accountError("4 caractères minimum requis", 400, headers);
      const existing = await db.prepare("SELECT id FROM users WHERE username = ?").bind(username).first();
      if (existing) return accountError("Pseudo déjà pris", 409, headers);

      const dataJSON = serializeAccountData(body.data || {}, username);
      const updatedAt = accountTimestamp(body.updatedAt);
      if (!updatedAt) return accountError("Horodatage local invalide.", 400, headers);
      const userId = randomToken(16);
      const salt = randomToken(16);
      const passwordHash = await deriveAccountPasswordHash(password, salt);
      const sessionToken = randomToken(32);
      const expiresAt = accountSessionExpiry();
      try {
        await db.batch([
          db.prepare("INSERT INTO users (id, username, password_hash, salt, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(userId, username, passwordHash, salt, dataJSON, updatedAt),
          db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(sessionToken, userId, expiresAt)
        ]);
      } catch (error) {
        if (String(error?.message || "").toLowerCase().includes("unique")) return accountError("Pseudo déjà pris", 409, headers);
        throw error;
      }
      return reply({ ok: true, token: sessionToken, username, data: JSON.parse(dataJSON), updatedAt, expiresAt }, 201, headers);
    }

    if (path === "/api/account/login" && method === "POST") {
      const body = await readAccountBody(request);
      const username = normalizeAccountUsername(body.username);
      if (Array.from(username).length < 2) return accountError("Pseudo trop court", 400, headers);
      const password = String(body.password ?? "");
      const user = await db.prepare("SELECT id, username, password_hash, salt, data_json, updated_at FROM users WHERE username = ?")
        .bind(username).first();
      if (!user || !constantTimeHexEqual(await deriveAccountPasswordHash(password, user.salt), user.password_hash)) {
        return accountError("Pseudo ou mot de passe incorrect", 401, headers);
      }
      const session = await createAccountSession(db, user.id);
      let userData;
      try { userData = JSON.parse(user.data_json || "{}"); } catch { userData = {}; }
      return reply({ ok: true, token: session.token, username: user.username, data: userData, updatedAt: user.updated_at, expiresAt: session.expiresAt }, 200, headers);
    }

    if (path === "/api/account/logout" && method === "POST") {
      const token = accountBearerToken(request);
      if (!token) return accountError("Session invalide ou expirée.", 401, headers);
      await db.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
      return reply({ ok: true }, 200, headers);
    }

    const aiTokensPath = path === "/api/account/ai-tokens";
    const aiTokenRevokeMatch = /^\/api\/account\/ai-tokens\/([a-f0-9]{32})$/i.exec(path);
    if ((aiTokensPath && (method === "GET" || method === "POST")) || (aiTokenRevokeMatch && method === "DELETE")) {
      const ownerSession = await findAccountSession(db, accountBearerToken(request));
      if (!ownerSession) return accountError("Session invalide ou expirée.", 401, headers);
      if (method === "GET") {
        const rows = await db.prepare(
          "SELECT id, scopes_json, expires_at, revoked_at, last_used_at, created_at FROM ai_access_tokens WHERE user_id = ? ORDER BY created_at DESC"
        ).bind(ownerSession.user_id).all();
        return reply({ ok: true, tokens: (rows.results || []).map(row => ({
          id: row.id, scopes: JSON.parse(row.scopes_json), expiresAt: row.expires_at,
          revokedAt: row.revoked_at, lastUsedAt: row.last_used_at, createdAt: row.created_at
        })) }, 200, headers);
      }
      if (method === "DELETE") {
        const revokedAt = new Date().toISOString();
        const result = await db.prepare(
          "UPDATE ai_access_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL"
        ).bind(revokedAt, aiTokenRevokeMatch[1].toLowerCase(), ownerSession.user_id).run();
        return reply({ ok: true, revoked: Number(result.meta?.changes) === 1 }, 200, headers);
      }
      const body = await readAccountBody(request, 4096);
      const allowedSections = new Set([
        "tasks", "goals", "completedGoals", "habits", "notes",
        "health", "healthGoals", "healthTrackers", "attributeHistory",
        "finance", "progression"
      ]);
      if (!Array.isArray(body.scopes) || !body.scopes.length || body.scopes.length > allowedSections.size ||
          body.scopes.some(scope => typeof scope !== "string" || !allowedSections.has(scope)) ||
          new Set(body.scopes).size !== body.scopes.length) {
        return accountError("Scopes invalides : indique une ou plusieurs sections autorisées, sans doublon.", 400, headers);
      }
      const expiresInDays = body.expiresInDays === undefined ? 30 : Number(body.expiresInDays);
      if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 90) {
        return accountError("La durée doit être comprise entre 1 et 90 jours.", 400, headers);
      }
      const rawToken = randomToken(32);
      const tokenId = randomToken(16);
      const tokenHash = await digest(rawToken);
      const tokenExpiry = new Date(Date.now() + expiresInDays * 86400000).toISOString();
      await db.prepare(
        "INSERT INTO ai_access_tokens (id, user_id, token_hash, scopes_json, expires_at) VALUES (?, ?, ?, ?, ?)"
      ).bind(tokenId, ownerSession.user_id, tokenHash, JSON.stringify(body.scopes), tokenExpiry).run();
      return reply({
        ok: true, id: tokenId, token: rawToken, scopes: body.scopes, expiresAt: tokenExpiry,
        warning: "Ce jeton ne sera plus affiché. Conserve-le dans un gestionnaire de secrets."
      }, 201, headers);
    }

    const isBeacon = path === "/api/account/sync/beacon" && method === "POST";
    const isSync = path === "/api/account/sync" && (method === "GET" || method === "PUT");
    const isAIContext = path === "/api/account/ai-context" && method === "GET";
    if (isBeacon || isSync || isAIContext) {
      let body = null;
      let token = accountBearerToken(request);
      if (method === "PUT" || isBeacon) {
        body = await readAccountBody(request, AUTH_MAX_DATA_BYTES + 65536);
        if (!token && isBeacon && /^[a-f0-9]{64}$/i.test(String(body.token || ""))) token = String(body.token).toLowerCase();
      }
      const session = await findAccountSession(db, token);
      const expiresAt = accountSessionExpiry();
      if (isAIContext) {
        const allowedSections = new Set([
          "tasks", "goals", "completedGoals", "habits", "notes",
          "health", "healthGoals", "healthTrackers", "attributeHistory",
          "finance", "progression"
        ]);
        const requested = String(url.searchParams.get("sections") || "")
          .split(",").map(value => value.trim()).filter(Boolean);
        const uniqueRequested = [...new Set(requested)];
        if (!uniqueRequested.length) {
          return accountError("Précise les sections à lire dans le paramètre sections.", 400, headers);
        }
        if (uniqueRequested.length !== requested.length || uniqueRequested.some(section => !allowedSections.has(section))) {
          return accountError("Une ou plusieurs sections demandées ne sont pas autorisées ou sont répétées.", 400, headers);
        }
        let access = session;
        let tokenScopes = null;
        if (!access && token) {
          const tokenHash = await digest(token);
          access = await db.prepare(
            "SELECT t.id AS access_token_id, t.user_id, t.scopes_json, u.data_json, u.updated_at FROM ai_access_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > ?"
          ).bind(tokenHash, new Date().toISOString()).first();
          if (access) {
            try { tokenScopes = JSON.parse(access.scopes_json); }
            catch { return accountError("Scopes du jeton illisibles.", 500, headers); }
            if (!Array.isArray(tokenScopes) || uniqueRequested.some(section => !tokenScopes.includes(section))) {
              return accountError("Ce jeton ne possède pas les droits de lecture demandés.", 403, headers);
            }
            await db.prepare("UPDATE ai_access_tokens SET last_used_at = ? WHERE id = ?")
              .bind(new Date().toISOString(), access.access_token_id).run();
          }
        }
        if (!access) return accountError("Session ou jeton IA invalide, révoqué ou expiré.", 401, headers);
        let userData;
        try { userData = JSON.parse(access.data_json || "{}"); }
        catch { return accountError("Données cloud illisibles.", 500, headers); }
        if (!userData || typeof userData !== "object" || Array.isArray(userData)) {
          return accountError("État INES-OS invalide.", 500, headers);
        }
        const selectedData = {};
        for (const section of uniqueRequested) {
          if (Object.prototype.hasOwnProperty.call(userData, section)) selectedData[section] = userData[section];
        }
        if (session) {
          await db.prepare("UPDATE sessions SET expires_at = ? WHERE token = ?").bind(expiresAt, token).run();
        }
        return reply({
          ok: true,
          readOnly: true,
          schemaVersion: 1,
          updatedAt: access.updated_at,
          sections: selectedData
        }, 200, headers);
      }
      if (!session) return accountError("Session invalide ou expirée.", 401, headers);
      if (method === "GET") {
        await db.prepare("UPDATE sessions SET expires_at = ? WHERE token = ?").bind(expiresAt, token).run();
        let userData;
        try { userData = JSON.parse(session.data_json || "{}"); } catch { userData = {}; }
        return reply({ ok: true, username: session.username, data: userData, updatedAt: session.updated_at, expiresAt }, 200, headers);
      }

      const dataJSON = serializeAccountData(body.data, session.username);
      const updatedAt = accountTimestamp(body.updatedAt);
      if (!updatedAt) return accountError("Horodatage local invalide.", 400, headers);

      if (updatedAt <= session.updated_at) {
        await db.prepare("UPDATE sessions SET expires_at = ? WHERE token = ?").bind(expiresAt, token).run();
        if (updatedAt === session.updated_at && dataJSON === session.data_json) {
          return reply({ ok: true, username: session.username, updatedAt, expiresAt }, 200, headers);
        }
        let cloudData;
        try { cloudData = JSON.parse(session.data_json || "{}"); } catch { cloudData = {}; }
        return reply({ ok: false, conflict: true, data: cloudData, updatedAt: session.updated_at, expiresAt }, 409, headers);
      }

      const written = await db.batch([
        db.prepare("UPDATE users SET data_json = ?, updated_at = ? WHERE id = ? AND updated_at < ?")
          .bind(dataJSON, updatedAt, session.user_id, updatedAt),
        db.prepare("UPDATE sessions SET expires_at = ? WHERE token = ?").bind(expiresAt, token)
      ]);
      const changes = written[0]?.meta?.changes;
      if (Number(changes) !== 1) {
        const latest = await db.prepare("SELECT data_json, updated_at FROM users WHERE id = ?").bind(session.user_id).first();
        let cloudData;
        try { cloudData = JSON.parse(latest?.data_json || "{}"); } catch { cloudData = {}; }
        return reply({ ok: false, conflict: true, data: cloudData, updatedAt: latest?.updated_at || "", expiresAt }, 409, headers);
      }
      return reply({ ok: true, username: session.username, updatedAt, expiresAt }, 200, headers);
    }

    return accountError("Not found", 404, headers);
  } catch (error) {
    if (error?.status) return accountError(error.message, error.status, headers);
    console.error("INES-OS account API error", error);
    return accountError("Erreur interne de synchronisation cloud.", 500, headers);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = cors(request);
    if (env.DB) {
      try { await ensureAuthSchema(env.DB); }
      catch (error) { console.error("INES-OS account schema initialization failed", error); }
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (request.method === "GET" && url.pathname === "/health") {
      return reply({
        ok: true, service: "ines-os-api",
        databaseConfigured: Boolean(env.DB),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        webhookConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET)
      }, 200, headers);
    }

    if (url.pathname.startsWith("/api/account/")) return handleAccountAPI(request, env, headers, url);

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
      const claim = await env.DB.prepare("INSERT OR IGNORE INTO processed_telegram_updates (update_id) VALUES (?)").bind(update.update_id).run();
      if (!claim.meta || Number(claim.meta.changes) !== 1) return reply({ ok: true, duplicate: true });
      try {
        await handleUpdate(update, env);
      } catch (error) {
        await env.DB.prepare("DELETE FROM processed_telegram_updates WHERE update_id = ?").bind(update.update_id).run();
        console.error("Telegram update failed", error);
        return reply({ error: "Update processing failed" }, 500);
      }
      return reply({ ok: true, accepted: true });
    }
    return reply({ error: "Not found" }, 404, headers);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runNotifications(env, new Date(controller.scheduledTime || Date.now())));
  }
};
