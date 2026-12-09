// module/rules/phantasm-field.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фантазм Поле (мод силового оружия, core стр. 223; справка Аудита «Моды
//  оружия», одиночные): «Все люди (не Астартес или Ксеносы), в поле зрения и в
//  пределах ½P метров от которых включено это поле (включая врагов), получают
//  +5 на все тесты Морали и +1 Успех к эффектам полученных ими Команд (до
//  ограничений Риска)».
//
//  ½P — Восприятие САМОГО получателя: поле действует на того, кто его видит
//  в пределах половины своего P в метрах. «В поле зрения» не проверяется —
//  линии видимости в расчёте нет (за столом); носитель поля сам в нём (0 м).
//
//  Поле «включено» — тумблер ВКЛ/выкл самого мода (activatable/active) на
//  снаряжённом оружии. Источник правил — rules/sources.mjs («phantasmField»):
//  +5 к тестам Морали; +1 Успех Короткой Команды — rules/command-effects.mjs
//  (commandRulesFor, extraSuccesses), его зовёт combat/command-state.mjs.
// ════════════════════════════════════════════════════════════════════════════

/** «Люди»: человек и недочеловеки (папка «Люди» пака Рас), кроме Астартес. */
export const PHANTASM_HUMAN_RACES = new Set(["human", "ogryn", "ratling", "beastman", "replicant", "yigori"]);
export const PHANTASM_MORALE_BONUS = 5;
export const PHANTASM_COMMAND_SUCCESSES = 1;

/** Человек ли (не Астартес и не Ксенос) — раса из папки «Люди» и нет Черты Astartes. */
export function phantasmRecipient(actor) {
  if (!PHANTASM_HUMAN_RACES.has(String(actor?.system?.race ?? ""))) return false;
  return ![...(actor?.items ?? [])].some(i => i?.type === "trait" && /^astartes(?![a-z])/i.test(String(i?.name ?? "").trim()));
}

/** Радиус для получателя: ½P (м). */
export const phantasmReach = actor => (Number(actor?.system?.characteristics?.per?.total) || 0) / 2;

/** У этого актора включено Фантазм Поле на снаряжённом оружии. */
export function hasActivePhantasm(actor) {
  const items = [...(actor?.items ?? [])];
  return items.some(m => m?.type === "weaponMod" && m.system?.effects?.phantasmField
    && (!m.system?.activatable || m.system?.active)
    && items.some(w => w?.id === m.system?.installedOn && w?.type === "weapon" && w.system?.equipped !== false));
}

/**
 * Попадает ли получатель под какое-нибудь поле: distances — расстояния (м) до носителей
 * включённых полей (свой — 0).
 */
export function phantasmCovers(actor, distances = []) {
  if (!phantasmRecipient(actor)) return false;
  const reach = phantasmReach(actor);
  return (distances ?? []).some(d => Number.isFinite(Number(d)) && Number(d) <= reach);
}

/** Правило +5 к тестам Морали под полем. */
export function phantasmMoraleRules(covered) {
  if (!covered) return [];
  const label = "Фантазм Поле: +5 к Морали";
  return [{ id: "weaponMod.phantasmField.morale", label, when: {},
    effects: [{ kind: "rollBonus", target: "morale", value: PHANTASM_MORALE_BONUS, auto: true, label }] }];
}

/**
 * Расстояния (м) от токена актора до носителей включённых полей на сцене; свой включённый — 0.
 * @param {(a:object, b:object, grid:object) => number} distanceFn  rules/token-distance.mjs::tokenDocDistance
 */
export function phantasmDistancesOnScene(actor, scene, distanceFn) {
  const out = hasActivePhantasm(actor) ? [0] : [];
  const mine = actor?.getActiveTokens?.(false, true)?.[0];
  if (!scene || !mine || typeof distanceFn !== "function") return out;
  for (const t of scene.tokens ?? []) {
    const b = t.actor;
    if (!b || b === actor || t === mine || !hasActivePhantasm(b)) continue;
    out.push(distanceFn(mine, t, scene.grid));
  }
  return out;
}

/** Актор под Фантазм Полем сейчас (сцена канваса). */
export function phantasmCoversNow(actor, distanceFn) {
  if (!phantasmRecipient(actor)) return false;
  return phantasmCovers(actor, phantasmDistancesOnScene(actor, globalThis.canvas?.scene, distanceFn));
}
