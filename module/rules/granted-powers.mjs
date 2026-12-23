// module/rules/granted-powers.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы и техночудеса, ВЫДАННЫЕ записью Конструктора (kind:"equipment"):
//  «500хр на Психосилы» Чародея, врождённые силы Отешии. Опыта за них игрок не
//  платит, а статьи «На психосилы»/«На техночудеса» складывают system.cost
//  каждого такого предмета (rules/character.mjs) — поэтому у выданной копии
//  цена 0, и это видно на листе (t qcvh).
//
//  Модуль чистый: его читают выдача (apps/mechanics.mjs), «Обновить мир»
//  (apps/content-sync.mjs) и миграции.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
const POWER_TYPES = new Set(["psychicPower", "techPower"]);

/** Сила (психосила/техночудо), которую выдал другой предмет, а не купил игрок. */
export function isGrantedPower(item) {
  return POWER_TYPES.has(item?.type) && !!item.flags?.[NS]?.grantedByItem;
}

/** Обнуляет цену силы в КОПИИ, которую сейчас выдадут; прочие типы не трогает. */
export function freeGrantedPower(data) {
  if (isGrantedPower(data)) data.system = { ...(data.system || {}), cost: 0 };
  return data;
}
