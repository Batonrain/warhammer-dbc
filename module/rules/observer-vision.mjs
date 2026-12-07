// module/rules/observer-vision.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Видеть его глазами» (Аудит 06.12, пачка 3): Псайбер-фамильяр хозяину,
//  связанный душой Миньон Ритуалисту. Foundry сам ведёт зрение с токена, на
//  актора которого у игрока есть право «Наблюдатель» (client/canvas/
//  placeables/token.mjs::_isVisionSource — когда игрок не держит выбранным
//  свой зрячий токен). Здесь — только какие права выдать: владельцам-игрокам
//  смотрящего — Наблюдатель на цель, если меньше. Писать права может только
//  ГМ — через gm-relay (op observerGrant).
// ════════════════════════════════════════════════════════════════════════════

const OBSERVER = 2;

/**
 * Правка ownership цели: игроки-владельцы смотрящего получают Наблюдателя.
 * Пустой объект — менять нечего.
 * @param {object} target  {ownership}
 * @param {object} viewer  актор, testUserPermission(user, "OWNER")
 * @param {Iterable<object>} users  {id, isGM}
 */
export function observerOwnershipPatch(target, viewer, users) {
  const patch = {};
  for (const u of users ?? []) {
    if (!u || u.isGM || !viewer?.testUserPermission?.(u, "OWNER")) continue;
    if ((Number(target?.ownership?.[u.id]) || 0) < OBSERVER) patch[`ownership.${u.id}`] = OBSERVER;
  }
  return patch;
}
