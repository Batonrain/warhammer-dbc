// module/rules/crystal-spire.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хрустальный Шпиль (core стр. 261, «Инструменты») — чистые правила.
//  «Установленный на земле и активированный … шпиль создает вокруг себя ауру
//  радиусом 20м, в которой все психосилы, ритуалы, и Феномены получают бонус
//  +20. Если психосила, усиленная шпилем, вызвала Прорыв, или ритуал вызвал
//  Отвращение Варпа, вместо эффектов Прорыва или Отвращения шпиль уничтожается,
//  нанося 1d10+5 E Dmg; Pen 5, Concussive (2), Blast (10). Эффект нескольких
//  шпилей складывается, но дополнительные шпили дают только +10 вместо +20 и
//  если они взрываются, каждый из них увеличивает радиус взрыва на 5 и урон на
//  1d10 за каждый другой шпиль, участвовавший в усилении.»
//
//  Шпиль — предмет-инструмент с флагом crystalSpire; «установлен и
//  активирован» — флаг crystalSpireOn (кнопка предмета). Стоит там, где токен
//  его владельца [допущение: отдельного токена у шпиля нет — носитель ставит
//  его рядом с собой]. Разбитый — crystalSpireBroken, больше не включается.
// ════════════════════════════════════════════════════════════════════════════

export const SPIRE_FLAG = "crystalSpire";
export const SPIRE_ON_FLAG = "crystalSpireOn";
export const SPIRE_BROKEN_FLAG = "crystalSpireBroken";
export const SPIRE_RADIUS = 20;

const NS = "warhammer-dbc";

/** Шпиль установлен, включён и цел. */
export function spireActive(item) {
  const f = item?.flags?.[NS];
  return !!f?.[SPIRE_FLAG] && !!f?.[SPIRE_ON_FLAG] && !f?.[SPIRE_BROKEN_FLAG];
}

/** Активные шпили актора. */
export function activeSpiresOf(actor) {
  return [...(actor?.items ?? [])].filter(spireActive);
}

/** Бонус n шпилей: первый +20, каждый следующий +10. */
export function spireBonus(n) {
  const k = Math.max(0, Math.trunc(Number(n) || 0));
  return k ? 20 + 10 * (k - 1) : 0;
}

/** Взрыв одного шпиля, когда в усилении участвовало n шпилей. */
export function spireExplosion(n) {
  const others = Math.max(0, Math.trunc(Number(n) || 1) - 1);
  return { damage: `${1 + others}d10+5`, pen: 5, blast: 10 + 5 * others, concussive: 2, damageType: "energy" };
}
