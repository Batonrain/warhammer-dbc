// module/rules/chaos-throne.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Трон Хаоса (core стр. 260, «Инструменты», стационарные) — чистые правила.
//  «Трон может быть связан с душой Хаосита с Inf 60+ … Когда чемпион находится
//  в замкнутом помещении не более 100×100м с Троном Хаоса, … чемпион получает:
//  Трейты Daemonic (2), From Beyond, и Stuff of Nightmares. Раз в Раунд, после
//  завершения Хода враждебного ему персонажа, чемпион может провести
//  полноценный дополнительный Ход. Когда чемпион получает непоглощенный урон, не
//  имеющий свойства Sanctified, этот урон переносится на щит трона. Щит Трона
//  имеет 40 Ран, но когда они опускаются до 0, «лишний» урон теряется и все
//  эффекты трона отключаются. Когда в пределах Cor.b чемпиона метров от трона
//  умирает разумное существо, обладающее душой, щит трона восстанавливает W.b
//  этого существа Ран. Чемпион может проигнорировать любой эффект Феноменов,
//  Прорывов, или Отвращения Варпа на себе, потратив 10 Ран щита трона. …
//  Мобильные Троны Хаоса (R4) … радиусом 30м от трона вместо помещения, но
//  запас Ран Щита Трона уменьшается вдвое.»
//  Качество (пак): щит Poor 20, Good 60, Best 80.
//
//  Трон — предмет-инструмент на листе чемпиона (связан с ним). «В помещении с
//  троном» — тумблер «Включена» предмета (кнопка «чемпион у трона» проверяет
//  Inf 60+); система комнат не знает [допущение]. Мобильный — Редкость 4+
//  [допущение]. Трейты выдаёт живая выдача Конструктора, пока трон включён.
//  Щит — flags.warhammer-dbc.chaosThroneShield (нет — полный).
//
//  Чистый модуль: без Foundry.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
export const CHAOS_THRONE_FLAG = "chaosThrone";
export const CHAOS_THRONE_SHIELD_FLAG = "chaosThroneShield";
export const CHAOS_THRONE_INF_MIN = 60;
export const CHAOS_THRONE_IGNORE_COST = 10;
export const CHAOS_THRONE_TURN_FLAG = "chaosThroneTurn";
const SHIELD_BY_QUALITY = { poor: 20, common: 40, good: 60, best: 80 };

export const isChaosThrone = item => !!item?.flags?.[NS]?.[CHAOS_THRONE_FLAG];
/** Мобильный трон (R4): радиус 30 м и щит вдвое меньше. */
export const isMobileThrone = item => (Number(item?.system?.availability) || 0) >= 4;

/** Предел щита: по Качеству, мобильный — вдвое. */
export function throneShieldMax(item) {
  const base = SHIELD_BY_QUALITY[item?.system?.quality] ?? SHIELD_BY_QUALITY.common;
  return isMobileThrone(item) ? Math.floor(base / 2) : base;
}

/** Щит сейчас. */
export function throneShieldNow(item) {
  const v = item?.flags?.[NS]?.[CHAOS_THRONE_SHIELD_FLAG];
  return v == null ? throneShieldMax(item) : Math.max(0, Number(v) || 0);
}

/** Действующий трон чемпиона: включён (у трона) и щит не пуст. */
export function activeThrone(actor, isActive = i => !!i?.system?.active) {
  return [...(actor?.items ?? [])].find(i => isChaosThrone(i) && isActive(i) && throneShieldNow(i) > 0) ?? null;
}

/** Почему чемпион не может воспользоваться троном ("" — может). */
export function throneRefusal(actor, item) {
  const inf = Number(actor?.system?.characteristics?.inf?.total) || 0;
  if (inf < CHAOS_THRONE_INF_MIN) return `Трон Хаоса связывается только с Хаоситом Inf ${CHAOS_THRONE_INF_MIN}+ (сейчас ${inf}).`;
  if (throneShieldNow(item) <= 0) return "Щит Трона Хаоса пуст — эффекты отключены, пока души не напитают его снова.";
  return "";
}

/** Урон на щит: весь непоглощённый уходит трону, лишнее сверх щита теряется. */
export function throneAbsorb(shield, net) {
  const s = Math.max(0, Number(shield) || 0), n = Math.max(0, Number(net) || 0);
  const after = Math.max(0, s - n);
  return { net: 0, shieldAfter: after, absorbed: Math.min(s, n), lost: Math.max(0, n - s), depleted: after === 0 };
}

/** Душа умерла рядом: щит +W.b, не выше предела. */
export function throneFeed(item, wpBonus) {
  return Math.min(throneShieldMax(item), throneShieldNow(item) + Math.max(0, Number(wpBonus) || 0));
}

/** Радиус «рядом с троном» для подпитки — Cor.b чемпиона, м. */
export function throneFeedRadius(actor) {
  const sys = actor?.system ?? {};
  return Math.max(0, Number(sys.corruptionBonus ?? Math.floor((Number(sys.corruption?.value) || 0) / 10)) || 0);
}
