// module/rules/launcher-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды гранатомётов, ракетниц и тяжёлого оружия (справка Аудита «Моды оружия»
//  И-12, core стр. 171).
//
//  Рикошетный Модуль — «…использовать Таланты Grenade Cooking и Grenadier для
//    выстрелов, как если бы это было метание гранаты». Детонация после 1–2
//    рикошетов — геометрия, за столом.
//  Инжектор Запала Безопасности — «После Прицеливания оператор может ввести
//    минимальную и максимальную дальность. Ближе минимальной ракета не детонирует,
//    а разбивается о цель (1d10+3 I(Cr), Primitive); дальше максимальной —
//    автоматически детонирует через 1d5 м».
//  Лафет — «перемещать оружие, используя вес Толкания вместо Ношения, при этом
//    нельзя совершать Бег. Оружие перманентно Закреплено». Поворот 45° за Ход
//    вместо сектора — за столом (сектор Закрепления не ограничивается).
//
//  Чистые функции; актор и предметы — литералы.
// ════════════════════════════════════════════════════════════════════════════

/** Удар неразорвавшейся ракетой ближе минимальной дальности. */
export const FUSE_INERT = Object.freeze({ damage: "1d10+3", damageType: "impact", damageSubtype: "crushing" });
/** Через сколько метров за максимальной дальностью ракета детонирует сама. */
export const FUSE_OVERRUN_FORMULA = "1d5";

const fx = m => m?.system?.effects ?? {};

/** Для Талантов Grenade Cooking / Grenadier выстрел с Рикошетным Модулем — как брошенная граната. */
export function ricochetTalentSys(sys, modFx) {
  return modFx?.ricochetGrenade ? { ...sys, weaponClass: "thrown", weaponType: "grenade" } : sys;
}

/**
 * Исход Инжектора Запала по дистанции до цели (м).
 * @returns {"inert"|"overrun"|"normal"}
 */
export function fuseOutcome(distance, { min = 0, max = 0 } = {}) {
  if (distance == null || distance === "") return "normal";
  const d = Number(distance);
  if (!Number.isFinite(d)) return "normal";
  if (Number(min) > 0 && d < Number(min)) return "inert";
  if (Number(max) > 0 && d > Number(max)) return "overrun";
  return "normal";
}

/** Оружие стоит на Лафете (мод с gunCarriage установлен на нём). */
export function onGunCarriage(actor, weapon) {
  if (!weapon?.id) return false;
  return [...(actor?.items ?? [])].some(m => m?.type === "weaponMod" && m.system?.installedOn === weapon.id && fx(m).gunCarriage);
}

/** id оружия на Лафете и самих лафетов — их вес идёт в Толкание, не в Ношение. */
export function carriageItemIds(actor) {
  const items = [...(actor?.items ?? [])];
  const ids = new Set();
  for (const m of items) {
    if (m?.type !== "weaponMod" || !fx(m).gunCarriage || !m.system?.installedOn) continue;
    if (!items.some(i => i?.id === m.system.installedOn)) continue;
    ids.add(m.id);
    ids.add(m.system.installedOn);
  }
  return ids;
}

/** Нельзя Бежать: у персонажа снаряжено оружие на Лафете. */
export function carriageBlocksRun(actor) {
  return [...(actor?.items ?? [])].some(w => w?.type === "weapon" && w.system?.equipped && onGunCarriage(actor, w));
}
