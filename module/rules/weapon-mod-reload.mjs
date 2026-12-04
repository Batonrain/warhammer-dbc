// module/rules/weapon-mod-reload.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Магазин и перезарядка от модификаций (справка Аудита «Моды оружия» И-3,
//  core стр. 171, 207):
//    Древкопушка / Ствол-рукоятка — «Rld удваивается до максимума в 10», у
//      Ствола-рукоятки ещё «Clip уменьшается до 1»;
//    Ракетный Барабан — «Clip 3 … Перезарядка заряжает только одну ракету, а
//      Rapid Reload действует только на первую Перезарядку этого оружия в Раунд»;
//    Дуплюс — «при первой перезарядке Rld уменьшается вдвое (окр.▼)»: связка из
//      двух магазинов, первый переворот быстрый, следующая смена — обычная.
//  Чистые функции; агрегат — combat/weapon-mods.mjs::getModEffects, применение —
//  combat/reload.mjs.
// ════════════════════════════════════════════════════════════════════════════

/**
 * Цена Перезарядки в ОД с модами: Rld × множитель (не выше потолка, Полных
 * действий), затем Дуплюс — вдвое (окр.▼).
 * @param {number} apCost  цена по книжному полю Rld (combat/reload.mjs::reloadApCost)
 * @param {{reloadMult?:number, reloadCap?:number}} fx
 * @param {{duplusFlip?:boolean}} [opts]
 */
export function modReloadAp(apCost, fx, { duplusFlip = false } = {}) {
  let ap = Math.max(0, Number(apCost) || 0);
  const mult = Number(fx?.reloadMult) || 1;
  if (ap > 0 && mult !== 1) {
    ap = Math.round(ap * mult);
    const cap = Number(fx?.reloadCap) || 0;
    if (cap > 0) ap = Math.min(ap, cap * 2);
  }
  if (duplusFlip) ap = Math.floor(ap / 2);
  return ap;
}

/**
 * Сколько патронов будет в магазине после Перезарядки: обычно — полный
 * магазин; Ракетный Барабан — «заряжает только одну ракету».
 */
export function magazineAfterReload(cur, max, fx) {
  const c = Math.max(0, Number(cur) || 0), m = Math.max(0, Number(max) || 0);
  return fx?.reloadOneRound ? Math.min(m, c + 1) : m;
}

/**
 * Можно ли Rapid Reload на эту Перезарядку: у Ракетного Барабана — только на
 * первую в Раунд (метка Раунда на оружии). Вне боя (ключа нет) — можно.
 */
export function rapidReloadAllowed(fx, lastRoundKey, roundKey) {
  if (!fx?.rapidReloadOncePerRound || !roundKey) return true;
  return lastRoundKey !== roundKey;
}
