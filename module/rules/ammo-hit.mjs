// module/rules/ammo-hit.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Боеприпасы с эффектом на ЦЕЛЬ при попадании (core стр. 171, справка Аудита
//  «Боеприпасы» раздел 2) — чистые правила. Обвязка — combat/ammo-hit.mjs
//  (зовётся из combat/damage.mjs, где цель и непоглощённый урон известны).
//
//  Метка боеприпаса — flags.warhammer-dbc.ammoHit = ключ ниже.
//   derevenant — «если этот болт наносит урон по цели, не поклоняющейся
//     Императору как своему единственному богу, та не может никаким образом
//     восстанавливать Раны (даже тратой Очков Бесчестия или Судьбы) в течение
//     следующих 2-х Раундов». Цель «поклоняется» — лоялист имперской расы
//     (IMPERIAL_RACES; раса не указана — зверь, не поклоняется). Запрет — метка
//     NO_HEAL_FLAG, проверка в preUpdateActor (hooks.mjs) ловит любой путь лечения.
//   witchbane — «если цель получила хотя бы 1 Урона …, она должна развеять одну
//     психосилу (по своему выбору), понижает свой mPR на 1 на 1d10 Ходов и должна
//     немедленно пройти тест на нестабильность, если имеет Трейт Warp
//     Instability». mPR −1 — метка WITCHBANE_FLAG, потолок манифестации
//     (rules/psyker-talents.mjs::manifestPrCeiling).
//   bleeder — «когда она наносит непоглощенный урон по биологической цели,
//     бросьте 1d10 – если результат не выше урона, цель получает Кровотечение».
//   staggerer — «цель при попадании должна пройти тест S+20+(15×Размер), или
//     ее собьет с ног».
//   quake — «все стоящие на земле в 3 м от цели (и цель) — A−20 или сбиты с
//     ног» (кнопка шаблона в карточке урона).
//  Асфикс — по имени боеприпаса на кнопке Toxic (как Гиперрост): яд игнорирует
//  Daemonic и Stuff of Nightmares; отравленный — −30 к ментальным действиям и
//  встречным тестам против Варпа до конца следующего Хода стрелка
//  [допущение: до конца следующего Раунда].
// ════════════════════════════════════════════════════════════════════════════

export const AMMO_HIT_FLAG = "ammoHit";
export const NO_HEAL_FLAG = "noWoundRecovery";
export const WITCHBANE_FLAG = "witchbanePr";
export const ASPHYX_FLAG = "asphyxMark";
export const QUAKE_RADIUS = 3;
export const QUAKE_MOD = -20;
export const ASPHYX_MOD = -30;

const NS = "warhammer-dbc";

/** Ключ эффекта боеприпаса или "". */
export function ammoHitKind(ammo) {
  return String(ammo?.flags?.[NS]?.[AMMO_HIT_FLAG] ?? "");
}

/** Метка «до Раунда N боя» (вне боя — по мировому времени, 6 с на Раунд). */
export function roundsMark(rounds, { combatId = null, round = 0, worldTime = 0 } = {}) {
  const k = Math.max(1, Math.trunc(Number(rounds) || 1));
  return combatId ? { combatId: String(combatId), untilRound: (Number(round) || 0) + k }
    : { combatId: "", untilTime: (Number(worldTime) || 0) + 6 * k };
}

/** Метка ещё действует. */
export function markActive(mark, { combatId = null, round = 0, worldTime = 0 } = {}) {
  if (!mark) return false;
  if (mark.combatId) return mark.combatId === String(combatId ?? "") && (Number(round) || 0) <= Number(mark.untilRound);
  return (Number(worldTime) || 0) <= Number(mark.untilTime);
}

/** Расы Империума: из них Императору может поклоняться лоялист. Прочие (ксеносы, зверолюди) — нет. */
export const IMPERIAL_RACES = new Set(["human", "astartes", "ogryn", "ratling", "squat", "navigator", "afriel", "inheritor",
  "pariah", "mutant", "stunted", "discordant", "splice", "replicant", "yigori", "grayman"]);

/**
 * Деревенант: цель не верует в одного лишь Императора — не лоялист, либо раса
 * не имперская (Друкхари, Эльдар, зверолюди и т.п. — даже с мировоззрением
 * loyalist по умолчанию). Раса не указана — это звери бестиария (Кхимера, Грокс,
 * скакуны): Императору не молятся, тоже под эффектом.
 */
export function derevenantAffects(target) {
  if (target?.system?.alignment !== "loyalist") return true;
  return !IMPERIAL_RACES.has(String(target?.system?.race ?? ""));
}

/**
 * Запрет лечения: новые Раны не выше текущих, Крит. Раны не ниже текущих.
 * @returns {{wounds?:number, critical?:number}|null} поправка или null (лечения нет)
 */
export function blockWoundRecovery(sys, next = {}) {
  const fix = {};
  const w = Number(sys?.wounds?.value) || 0, c = Number(sys?.wounds?.critical) || 0;
  if (next.wounds !== undefined && Number(next.wounds) > w) fix.wounds = w;
  if (next.critical !== undefined && Number(next.critical) < c) fix.critical = c;
  return Object.keys(fix).length ? fix : null;
}

/** Кровопускатель: Кровотечение, если 1d10 не выше непоглощённого урона. */
export function bleederBleeds(roll, netDamage) {
  return Number(netDamage) > 0 && Number(roll) <= Number(netDamage);
}

/** Шататель: модификатор теста S цели — +20 и +15 за Размер. */
export function staggererMod(size) {
  return 20 + 15 * (Number(size) || 0);
}

/** Биологическая цель: не Техника и без Черты Машина. */
export function isBiological(target, hasMachine) {
  return target?.type !== "vehicle" && !hasMachine;
}

/** Имя боеприпаса — Асфикс. */
export function isAsphyxAmmoName(name) {
  return /(^|\/|\s)(Asphyx|Асфикс)(\s|\/|$)/i.test(String(name ?? ""));
}

/** Иммунитет к яду — только от Daemonic / Stuff of Nightmares (Асфикс его не замечает). */
export function asphyxPiercesImmunity(labels = []) {
  const list = (labels ?? []).filter(Boolean);
  return list.length > 0 && list.every(l => /Daemonic|Демонич|Stuff of Nightmares|Кошмар/i.test(String(l)));
}

/**
 * Правила отравленного Асфиксом: −30 (не складывается) к манифестации и тестам
 * на W и Int — «ментальные действия» и встречные тесты против психосил,
 * Выжигания Души, Одержимости (все они — тесты Воли).
 */
export function asphyxRules(actor, ctx = {}) {
  if (!markActive(actor?.flags?.[NS]?.[ASPHYX_FLAG], ctx)) return [];
  const label = `Асфикс: ${ASPHYX_MOD} (ментальные действия, против Варпа)`;
  return [{ id: "ammo.asphyx", label, when: {},
    effects: [{ kind: "rollBonus", target: ["power", "basedon:wp", "basedon:int"], value: ASPHYX_MOD, auto: true, label }] }];
}

/**
 * Ионизированное (боеприпас мельты, core стр. 171) по полосе дальности:
 * «Упор — +1 кубик и Blinding (1); Боевая — наибольший кубик заменяется
 * наименьшим; Дальняя и дальше — −1 кубик».
 * @returns {{addDice:number, dropDice:number, blinding:boolean, swapHighLow:boolean}}
 */
export function ionizedByBand(band, { pointBlank = false } = {}) {
  if (pointBlank || band === "pointBlank") return { addDice: 1, dropDice: 0, blinding: true, swapHighLow: false };
  if (band === "combat") return { addDice: 0, dropDice: 0, blinding: false, swapHighLow: true };
  if (band === "long" || band === "extreme") return { addDice: 0, dropDice: 1, blinding: false, swapHighLow: false };
  return { addDice: 0, dropDice: 0, blinding: false, swapHighLow: false };
}

/** На сколько урон меньше, если наибольший кубик считать наименьшим. */
export function highToLowCut(dice = []) {
  const d = (dice ?? []).map(Number).filter(Number.isFinite);
  return d.length >= 2 ? Math.max(...d) - Math.min(...d) : 0;
}
