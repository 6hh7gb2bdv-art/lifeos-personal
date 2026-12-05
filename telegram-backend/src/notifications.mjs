const STATUS_LABELS = {
  DONE: "réalisées",
  MISSED: "non réalisées",
  POSTPONED: "reportées",
  PENDING: "en attente"
};

function count(items, type, status) {
  return items.filter(item => item.item_type === type && item.status === status).length;
}

function itemTitle(item) {
  return String(item.payload?.text || item.payload?.name || "Élément").trim().slice(0, 110);
}

export function buildEveningReport(items, day) {
  const active = (Array.isArray(items) ? items : []).filter(item =>
    item && (item.item_type === "task" || item.item_type === "habit") &&
    Object.prototype.hasOwnProperty.call(STATUS_LABELS, item.status)
  );
  const types = [["task", "Actions"], ["habit", "Habitudes"]];
  const lines = ["BILAN DU JOUR — " + day, ""];

  for (const [type, label] of types) {
    const total = active.filter(item => item.item_type === type).length;
    const done = count(active, type, "DONE");
    lines.push(label + " : " + done + "/" + total + " réalisées");
  }

  const totals = Object.fromEntries(
    Object.keys(STATUS_LABELS).map(status => [status, active.filter(item => item.status === status).length])
  );
  lines.push(
    "",
    "Total : " + totals.DONE + " réalisées · " + totals.MISSED + " non réalisées · " +
      totals.POSTPONED + " reportées · " + totals.PENDING + " en attente"
  );

  const openItems = active.filter(item => item.status === "PENDING" || item.status === "POSTPONED");
  if (openItems.length) {
    lines.push("", "À suivre");
    for (const item of openItems.slice(0, 20)) {
      const state = item.status === "POSTPONED" ? "Reportée" : "En attente";
      lines.push("• " + state + " — " + itemTitle(item));
    }
    if (openItems.length > 20) lines.push("… +" + (openItems.length - 20) + " autres");
  } else {
    lines.push("", "Aucun élément restant en attente.");
  }

  return { text: lines.join("\n").slice(0, 3900), openItems };
}
