const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "ines-os-api",
        databaseConfigured: Boolean(env.DB),
        telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN)
      });
    }

    if (request.method === "POST" && url.pathname === "/telegram/webhook") {
      const expected = env.TELEGRAM_WEBHOOK_SECRET;
      const supplied = request.headers.get("x-telegram-bot-api-secret-token");

      if (!expected || !supplied || supplied !== expected) {
        return json({ error: "Unauthorized" }, 401);
      }

      let update;
      try {
        update = await request.json();
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }

      if (!Number.isInteger(update?.update_id)) {
        return json({ error: "Invalid Telegram update" }, 400);
      }

      // Webhook processing is intentionally not enabled until account linking,
      // callback validation, and idempotent status transitions are implemented.
      return json({ ok: true, accepted: true, updateId: update.update_id }, 202);
    }

    return json({ error: "Not found" }, 404);
  },

  async scheduled(controller, env, ctx) {
    // Scheduler implementation is added after timezone-aware delivery rules,
    // account linking, and duplicate-delivery handling are tested.
    if (!env.DB) return;
    ctx.waitUntil(Promise.resolve());
  }
};
