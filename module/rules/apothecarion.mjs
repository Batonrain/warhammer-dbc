// module/rules/apothecarion.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Апотекарион (core стр. 261, «Инструменты», стационарные) — бонусы тестов.
//  «дает бонусы на все тесты Medicae, Scholastic Lore(Chymistry),
//  Trade(Chymist), Forbidden Lore (Astartes Implants), в зависимости от
//  Редкости: R1 +10/+10/+0, R2 +30/+20/+10, R3 +50/+30/+20, R4 +70/+40/+30,
//  R5 +90/+50/+40. Качество дополнительно модифицирует все тесты: Poor −10,
//  Good +10, Best +20.»
//
//  Редкость — поле предмета system.availability (R1…R5 — 1…5; вне — зажимается).
//  Работа «в апотекарионе» — галочка в окне броска (askOnly): система не знает,
//  где персонаж. Групповые навыки (Sch.Lore, Trade, F.L.) — галочка видна на
//  всей группе, специализацию отмечает игрок (подпись называет её).
// ════════════════════════════════════════════════════════════════════════════

export const APOTHECARION_FLAG = "apothecarion";
const TIERS = { 1: [10, 10, 0], 2: [30, 20, 10], 3: [50, 30, 20], 4: [70, 40, 30], 5: [90, 50, 40] };
const QUALITY = { poor: -10, common: 0, good: 10, best: 20 };

/** Бонусы апотекариона: { medicae, chem, implants } с Качеством. */
export function apothecarionBonuses(item) {
  const r = Math.min(5, Math.max(1, Math.trunc(Number(item?.system?.availability) || 1)));
  const q = QUALITY[item?.system?.quality] ?? 0;
  const [medicae, chem, implants] = TIERS[r];
  return { tier: r, medicae: medicae + q, chem: chem + q, implants: implants + q };
}

/** Правила для актора: лучший его апотекарион — галочки на тестах. */
export function apothecarionRules(actor) {
  const items = [...(actor?.items ?? [])].filter(i => i?.flags?.["warhammer-dbc"]?.[APOTHECARION_FLAG]);
  if (!items.length) return [];
  const best = items.map(apothecarionBonuses).sort((a, b) => b.medicae - a.medicae)[0];
  const mk = (id, target, value, label) => ({ id: `tool.apothecarion.${id}`, label, when: {},
    effects: [{ kind: "rollBonus", target, value, askOnly: true, label }] });
  const sg = n => `${n >= 0 ? "+" : ""}${n}`;
  return [
    mk("medicae", "skill:medicae", best.medicae, `Апотекарион R${best.tier}: ${sg(best.medicae)} Medicae`),
    mk("schLore", "skill:scholasticlore", best.chem, `Апотекарион R${best.tier}: ${sg(best.chem)} — только Scholastic Lore (Chymistry)`),
    mk("trade", "skill:trade", best.chem, `Апотекарион R${best.tier}: ${sg(best.chem)} — только Trade (Chymist)`),
    mk("implants", "skill:forbiddenlore", best.implants, `Апотекарион R${best.tier}: ${sg(best.implants)} — только Forbidden Lore (Astartes Implants)`)
  ].filter(r => r.effects[0].value !== 0);
}
