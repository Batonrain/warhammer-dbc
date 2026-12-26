// module/rules/ship-repair.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Длительный ремонт (Книга Пустоты v4, гл. VIII): силами экипажа (недели
//  Tech-Use +0, 1d5 HI за успешную неделю), Грубый ремонт узла (Poor.Q до
//  настоящего ремонта) и ремонт в доках (реквизиция −10 за каждые 5 HI).
// ════════════════════════════════════════════════════════════════════════════

/** Статусы узлов, которые чинит успешный ремонт (уничтоженные — только замена). */
export const REPAIRABLE_STATES = ["damaged", "unpowered"];

/**
 * Ремонт силами экипажа за N недель.
 * @param {Array<{success:boolean, degrees:number}>} weeks — тест Tech-Use(I) +0 каждой недели
 * @param {number[]} d5 — 1d5 на каждую успешную неделю
 * @param {number} easyToRepair — Easy to Repair (X): ещё X HI при успехе
 */
export function crewRepair(weeks, d5 = [], { hi = 0, hiMax = 0, easyToRepair = 0 } = {}) {
  let succ = 0, fail = 0, goodWeeks = 0;
  for (const w of weeks || []) {
    if (w.success) { succ += Math.max(1, Number(w.degrees) || 0); goodWeeks++; } else fail += Math.max(1, Number(w.degrees) || 0);
  }
  const ok = fail <= succ && goodWeeks > 0;
  if (!ok) return { ok: false, hi: Number(hi) || 0, restored: 0, successes: succ, failures: fail };
  const gain = d5.slice(0, goodWeeks).reduce((s, r) => s + (Number(r) || 0), 0) + (Number(easyToRepair) || 0);
  const next = Math.min(Number(hiMax) || 0, (Number(hi) || 0) + gain);
  return { ok: true, hi: next, restored: next - (Number(hi) || 0), successes: succ, failures: fail };
}

/** Патч узлов после успешного ремонта: повреждённые, разгерметизированные и обесточенные — в строй. */
export function repairedNodeUpdates(nodes) {
  return (nodes || []).filter(n => {
    const s = n.system || {};
    return s.damaged || s.depressurized || REPAIRABLE_STATES.includes(s.status);
  }).map(n => ({ _id: n.id ?? n._id, "system.damaged": false, "system.depressurized": false, "system.status": "intact" }));
}

/** Грубый ремонт: неделя, Tech-Use(I) +0; уничтоженный узел так не починить. */
export function ruggedRepair(node, success) {
  const st = node?.system?.status;
  if (st === "destroyed") return { ok: false, reason: "Уничтоженный узел нужно заменить." };
  if (!success) return { ok: false, reason: "Провал: неделя потрачена." };
  // shortcut: Poor.Q до настоящего ремонта не ставится (у Poor.Q выбор «два из»), ГМ помнит по карточке.
  return { ok: true, update: { "system.damaged": false, "system.status": "intact" }, note: "До настоящего ремонта узел считается Poor.Q." };
}

/** В доках: тестов реквизиции −10 — по одному на каждые 5 HI (окр. ▲); 1 HI = 1 день; замена узла +1d5 дней. */
export function dockRepairPlan(hiToRestore, replacedNodes = 0) {
  const hi = Math.max(0, Number(hiToRestore) || 0);
  return { tests: Math.ceil(hi / 5), testMod: -10, days: hi, extraDiceForNodes: `${Number(replacedNodes) || 0}d5` };
}
