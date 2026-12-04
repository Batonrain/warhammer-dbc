// module/rules/weapon-mod-damage.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Урон модификаций по режиму огня и дистанции (справка Аудита «Моды оружия» И-2,
//  core стр. 171): Кольцевой Ускоритель (+3/+2/+1 одиночный/короткая/длинная),
//  Востроя (+2 одиночный), Инжектор Зарядов (+2 Короткая, +3 в Упор и в
//  рукопашной — только болты X Dmg). Чистые функции; агрегат — combat/weapon-mods.mjs
//  (fx.shotDamage), применение — combat/attack.mjs (прибавка к урону).
// ════════════════════════════════════════════════════════════════════════════

const ROF_FIELD = { single: "rofSingleDamageMod", semi: "rofSemiDamageMod", full: "rofFullDamageMod" };

/** Записи урона по режиму/дистанции одного мода (или null — у мода их нет). */
export function shotDamageEntry(e) {
  const rof = { single: Number(e?.rofSingleDamageMod) || 0, semi: Number(e?.rofSemiDamageMod) || 0, full: Number(e?.rofFullDamageMod) || 0 };
  const r = e?.rangeDamageMod ?? {};
  const range = { pointBlank: Number(r.pointBlank) || 0, short: Number(r.short) || 0, long: Number(r.long) || 0, extreme: Number(r.extreme) || 0 };
  if (![...Object.values(rof), ...Object.values(range)].some(Boolean)) return null;
  return { rof, range, type: String(e?.rangeDamageType ?? "") };
}

/**
 * Прибавка к урону этого выстрела от модов.
 * @param {Array} entries — shotDamageEntry всех активных модов
 * @param {{rofMode?: string, band?: string, isMelee?: boolean, pointBlank?: boolean, damageType?: string}} shot
 */
export function modShotDamage(entries, { rofMode = "", band = "", isMelee = false, pointBlank = false, damageType = "" } = {}) {
  let sum = 0;
  for (const e of entries ?? []) {
    if (!isMelee && ROF_FIELD[rofMode]) sum += e.rof?.[rofMode] ?? 0;
    if (e.type && e.type !== damageType) continue;
    const key = (isMelee || pointBlank || band === "pointBlank") ? "pointBlank" : band;
    sum += e.range?.[key] ?? 0;
  }
  return sum;
}
