// module/helpers/ownership.mjs — права документа записью целиком.
// «ownership.-=id» ядро 14 отклоняет (DocumentOwnershipField принимает только id и уровень), и вместе
// с ним теряется вся запись. Лишний ключ уходит заменой всей карты прав.

/** Карта прав, которой ядро заменит прежнюю, а не дополнит. */
export function ownershipReplacement(ownership) {
  const R = globalThis.foundry?.data?.operators?.ForcedReplacement;
  return R ? R.create({ ...ownership }) : { ...ownership };
}

/** Вернуть уровни игроков: [{id, level}], level null — личной записи не было. false — ядро запись не приняло. */
export async function restoreOwnership(actor, users = []) {
  if (!users.length) return true;
  const next = { ...(actor.ownership ?? {}) };
  for (const { id, level } of users) {
    if (level == null) delete next[id];
    else next[id] = level;
  }
  await actor.update({ ownership: ownershipReplacement(next) });
  return users.every(({ id, level }) => (actor.ownership?.[id] ?? null) === (level ?? null));
}
