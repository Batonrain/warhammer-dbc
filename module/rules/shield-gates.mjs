// module/rules/shield-gates.mjs
// ════════════════════════════════════════════════════════════════════════
//  КОГДА СИЛОВОЙ ЩИТ ВООБЩЕ УЧАСТВУЕТ В БРОСКЕ (корбук, «Силовые щиты»,
//  стр. 240–242; сверка Основной книги, пачка 3).
//
//  Чистые проверки для combat/damage.mjs::_rollActiveShield. Общие правила:
//    • Купол и Сквозной щит «не срабатывают против атак в Борьбе».
//    • «Технологические силовые щиты Poor.Q не работают против варп-оружия»
//      (стр. 204) — прочие щиты варп-оружие не обходит.
//  Собственные условия предметов (флаги на самом щите, тот же приём, что
//  shieldHitLocations у Рога-Дефлектора):
//    • shieldPatron: "khorne"/"tzeentch"… — «Только персонаж под
//      Покровительством … получает эффекты этого щита» (Корона Красной
//      Бронзы, Призматический Амулет).
//    • shieldOnlyVsWarp: true — «срабатывает только от варп-оружия и
//      психосил» (Корона Красной Бронзы).
//    • shieldPsyRating: {mult, cap, overloadMult} — рейтинг от бPR носителя,
//      без Пси-Рейтинга щита нет вовсе (Мерцающие Робы: 1-PR×9/PR×2, рейтинг
//      не выше 81).
//    • shieldHand: "main" — щит только на руку, где надет предмет (Руническая
//      Перчатка); рука — основная (system.mainHand).
// ════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

export const SHIELD_PATRON_FLAG = "shieldPatron";
export const SHIELD_ONLY_VS_WARP_FLAG = "shieldOnlyVsWarp";
export const SHIELD_PSY_RATING_FLAG = "shieldPsyRating";
export const SHIELD_HAND_FLAG = "shieldHand";

function flagOf(item, key) {
  return item?.getFlag?.(NS, key) ?? item?.flags?.[NS]?.[key];
}

/** Ключ покровителя актора (как rules/talent-targets.mjs::actorPatronKey). */
function patronKey(actor) {
  const sys = actor?.system ?? {};
  const raw = sys.allegiance ?? (sys.alignment === "heretic" ? sys.patronGod : "");
  return String(raw ?? "").trim();
}

/** Базовый Пси-Рейтинг носителя. */
export function basePsyRating(actor) {
  return Math.max(0, Number(actor?.system?.psyker?.rating) || 0);
}

/**
 * Рейтинг щита от Пси-Рейтинга (Мерцающие Робы). null — у щита такого
 * правила нет; {rating:0} — носитель не псайкер, щита нет.
 */
export function psyShieldProfile(shield, actor) {
  const cfg = flagOf(shield, SHIELD_PSY_RATING_FLAG);
  if (!cfg) return null;
  const pr = basePsyRating(actor);
  const mult = Number(cfg.mult) || 0;
  const cap = Number(cfg.cap) || 0;
  const rating = cap > 0 ? Math.min(cap, pr * mult) : pr * mult;
  return { rating, overload: pr * (Number(cfg.overloadMult) || 0) };
}

/** Метки попадания основной руки — для щита «только на руку, где надет». */
export function mainHandLocations(actor) {
  return actor?.system?.mainHand === "left"
    ? ["Л. Рука", "Сочленение / Л. Рука"]
    : ["П. Рука", "Рука", "Сочленение / П. Рука"];
}

/** Прикрывает ли щит-«перчатка» это попадание. Нет флага — не ограничивает. */
export function handShieldCovers(shield, actor, hitLocation) {
  if (flagOf(shield, SHIELD_HAND_FLAG) !== "main") return true;
  return mainHandLocations(actor).includes(hitLocation);
}

/**
 * Участвует ли щит в выборе против этого попадания.
 * @param {object} shield  предмет forcefield
 * @param {object} actor   носитель
 * @param {{grappleAttack?:boolean, warpWeapon?:boolean, psychicPower?:boolean, hitLocation?:string}} ctx
 */
export function shieldGateOpen(shield, actor, { grappleAttack = false, warpWeapon = false, psychicPower = false, hitLocation = "" } = {}) {
  const s = shield?.system ?? {};
  const type = s.shieldType || "dome";
  const nature = s.shieldNature || "technological";
  if (grappleAttack && (type === "dome" || type === "penetrating")) return false;
  if (warpWeapon && nature === "technological" && (s.quality || "common") === "poor") return false;
  const patron = flagOf(shield, SHIELD_PATRON_FLAG);
  if (patron && patronKey(actor) !== patron) return false;
  if (flagOf(shield, SHIELD_ONLY_VS_WARP_FLAG) && !warpWeapon && !psychicPower) return false;
  const psy = psyShieldProfile(shield, actor);
  if (psy && psy.rating <= 0) return false;
  if (!handShieldCovers(shield, actor, hitLocation)) return false;
  return true;
}
