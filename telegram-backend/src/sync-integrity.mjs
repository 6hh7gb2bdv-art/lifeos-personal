export const SYNC_TYPES = new Set(["task", "habit"]);
export const SYNC_STATUSES = new Set(["PENDING", "DONE", "MISSED", "POSTPONED", "CANCELLED"]);

export function stableSyncJSON(value) {
  if (Array.isArray(value)) return "[" + value.map(stableSyncJSON).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stableSyncJSON(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

export function normalizeSyncItem(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Élément invalide." };
  const id = String(input.id ?? "").trim();
  if (!id || id.length > 100) return { ok: false, error: "Identifiant d’élément invalide." };
  if (!SYNC_TYPES.has(input.type)) return { ok: false, error: "Type d’élément invalide." };
  if (!SYNC_STATUSES.has(input.status)) return { ok: false, error: "Statut d’élément invalide." };
  if (!input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) return { ok: false, error: "Contenu d’élément invalide." };
  let payloadJSON;
  try { payloadJSON = stableSyncJSON(input.payload); } catch { return { ok: false, error: "Contenu JSON invalide." }; }
  if (new TextEncoder().encode(payloadJSON).byteLength > 32768) return { ok: false, error: "Contenu d’élément trop volumineux." };
  const scheduledAt = input.scheduledAt == null || input.scheduledAt === "" ? null : String(input.scheduledAt);
  if (scheduledAt && (scheduledAt.length > 80 || (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledAt) && !Number.isFinite(Date.parse(scheduledAt))))) {
    return { ok: false, error: "Date de planification invalide." };
  }
  const baseRevision = input.baseRevision === undefined ? 0 : Number(input.baseRevision);
  if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) return { ok: false, error: "Révision de base invalide." };
  return {
    ok: true,
    item: { id, type: input.type, status: input.status, payload: input.payload, payloadJSON, scheduledAt, baseRevision }
  };
}

export function syncItemDiffers(current, next) {
  return current.item_type !== next.type ||
    current.status !== next.status ||
    current.payload_json !== next.payloadJSON ||
    (current.scheduled_at || null) !== next.scheduledAt;
}

export function syncRevisionMatches(current, baseRevision) {
  return current ? Number(current.revision) === baseRevision : baseRevision === 0;
}
