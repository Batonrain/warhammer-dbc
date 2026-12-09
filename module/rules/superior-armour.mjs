// module/rules/superior-armour.mjs
// ════════════════════════════════════════════════════════════════════════
//  СВЕРХБРОНЯ (корбук, стр. 235, «Терминаторская броня»; стр. 230,
//  Фениксийские Латы — «имеет сверхброню как у Терминаторской брони»).
//
//  «Сверхброня: Имеет второй профиль AP под основным. Атаки с Pen, равным или
//  ниже этого уровня, уменьшают урон вдвое (окр. ▲, до поглощения) и не
//  наносят Экстремальный Урон. Сочленения и визоры брони не имеют сверхброни».
//
//  Второй профиль лежит в system.apSecond надетой брони: { head, body, arms,
//  legs, kind:"super" } (module/data/item/armor.mjs). Читает
//  combat/damage.mjs::applyDamageToActor — после окончательного места
//  попадания (редиректы, Прикрытие Головы), до расчёта поглощения.
//  «Визор» — цель «Глаз (Голова)», та же условность, что у Бронзового
//  Мирмидона (rules/bronze-myrmidon.mjs).
// ════════════════════════════════════════════════════════════════════════

/**
 * Броня, поглощённая Облитератором (Самоперековывание, стр. 128, 3-core-fc1c):
 * «Поглощение Терминаторской брони даёт сверхброню и силовой щит как у неё» —
 * не надета, но её второй профиль и встроенный щит действуют.
 */
export function absorbedTerminatorArmour(item) {
  return item?.type === "armor" && !!(item.flags?.["warhammer-dbc"]?.livingArsenal ?? item.getFlag?.("warhammer-dbc", "livingArsenal"))
    && /saturnyne|cataphractii|indom[ie]nus|tartaros|terminator aegis|терминатор|катафракт|тартарос|сатурнин|индомитус|индоминус/i.test(String(item.name ?? ""));
}

/** Зона второго профиля для ключа брони (armorKey из LOCATION_TO_ARMOR). */
const PROFILE_ZONE = {
  head: "head", body: "body",
  leftArm: "arms", rightArm: "arms",
  leftLeg: "legs", rightLeg: "legs"
};

/** Сочленения и визор сверхброни не имеют. */
export function superiorArmourExcluded(hitLocation) {
  const loc = String(hitLocation ?? "");
  return loc.startsWith("Сочленение") || loc === "Глаз (Голова)";
}

/**
 * Рейтинг сверхброни в месте попадания: наибольший второй профиль среди
 * надетой брони, которая закрывает эту часть тела. 0 — сверхброни нет.
 * @returns {{rating:number, item:?object}}
 */
export function superiorArmourAt(actor, armorKey, hitLocation) {
  const none = { rating: 0, item: null };
  if (!actor || superiorArmourExcluded(hitLocation)) return none;
  const zone = PROFILE_ZONE[armorKey];
  if (!zone) return none;
  let best = none;
  for (const item of actor.items ?? []) {
    if (item?.type !== "armor" || item.system?.stored) continue;
    if (!item.system?.equipped && !absorbedTerminatorArmour(item)) continue;
    const second = item.system?.apSecond;
    if (!second || second.kind !== "super") continue;
    if (!(Number(item.system?.[armorKey]) > 0)) continue;
    const rating = Number(second[zone] ?? second[armorKey]) || 0;
    if (rating > best.rating) best = { rating, item };
  }
  return best;
}

/** Срабатывает ли сверхброня: Pen атаки не выше второго профиля. */
export function superiorArmourApplies(rating, penetration) {
  return Number(rating) > 0 && (Number(penetration) || 0) <= Number(rating);
}

/** Урон вдвое, окр. вверх, до поглощения. */
export function superiorArmourDamage(rawDamage) {
  return Math.ceil((Number(rawDamage) || 0) / 2);
}
