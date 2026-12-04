// module/rules/shield-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды щитов, меняющие AP и то, что щит прикрывает (справка Аудита «Моды
//  оружия» И-10, core стр. 226).
//
//  Складной            — «AP уменьшается на 1. В сложенном состоянии он защищает
//                         только руку, на которой установлен, но не мешает
//                         использовать другое оружие этой рукой … разложить и
//                         сложить за свободное действие». ВКЛ мода = сложен.
//  Взрывное Экранирование — «удваивает свой AP против шаблонов взрывов».
//  Реактивная Пластина — «10+ непоглощённого X урона в прикрытую щитом часть —
//                         урон −3d10, пластина уничтожена; до 3 пластин»; Power
//                         Field уничтожает пластину вместо щита.
//  Павеза              — «за полудействие установить щит на землю как не
//                         деградирующее укрытие с AP, как у щита». ВКЛ = стоит.
//
//  Чистые функции: акторы и предметы — литералы с items/system.
// ════════════════════════════════════════════════════════════════════════════

/** Порог непоглощённого X урона, на котором взрывается Реактивная Пластина. */
export const REACTIVE_PLATE_THRESHOLD = 10;
/** Насколько пластина уменьшает урон. */
export const REACTIVE_PLATE_REDUCTION = "3d10";
/** Попадание атакующему, когда Power Field уничтожает пластину: 2d10 X, Pen 0, Tearing (лишний кубик, худший отброшен). */
export const REACTIVE_PLATE_BACKLASH = "3d10dl1";

const fx = m => m?.system?.effects ?? {};

/** Моды, установленные на этот щит (израсходованные — не в счёт). */
export function shieldModsOn(actor, shieldId) {
  if (!shieldId) return [];
  return [...(actor?.items ?? [])].filter(m => m?.type === "weaponMod"
    && m.system?.installedOn === shieldId && !m.system?.spent);
}

/** Поправка AP щита от модов (Складной −1). */
export function shieldApDelta(mods) {
  return mods.reduce((s, m) => s + (Number(fx(m).shieldApMod) || 0), 0);
}

/** Щит сложен (Складной, ВКЛ). */
export function shieldFolded(mods) {
  return mods.some(m => fx(m).shieldFoldable && m.system?.active);
}

/** Павеза установлена (ВКЛ) — щит на земле, не в руке. */
export function paviseDeployed(mods) {
  return mods.some(m => fx(m).pavise && m.system?.active);
}

/** Множитель AP щита против шаблона взрыва (Взрывное Экранирование ×2). */
export function shieldBlastMult(mods) {
  return mods.some(m => fx(m).blastShielding) ? 2 : 1;
}

/** Рука, на которой щит (локация брони). */
export function shieldArmKey(hand) {
  return hand === "right" ? "rightArm" : "leftArm";
}

/**
 * Укрытие от Павез, установленных персонажем: наибольший AP щита (с поправками модов).
 * @param {(shield:object) => number} baseAp  AP щита без модов (hand-shield.mjs: shieldAP + Демонический)
 */
export function paviseCoverAp(actor, baseAp = s => Number(s?.system?.shieldAP) || 0) {
  let best = 0;
  for (const s of actor?.items ?? []) {
    if (s?.type !== "weapon" || !s.system?.equipped) continue;
    const mods = shieldModsOn(actor, s.id);
    if (!paviseDeployed(mods)) continue;
    best = Math.max(best, Math.max(0, baseAp(s) + shieldApDelta(mods)));
  }
  return best;
}

/** Срабатывает ли Реактивная Пластина на этом уроне. */
export function reactivePlateTriggers({ damageType, netDamage, covered, plate }) {
  return !!(plate && covered && damageType === "blast" && (Number(netDamage) || 0) >= REACTIVE_PLATE_THRESHOLD);
}

/** Первая целая Реактивная Пластина на щите. */
export function reactivePlateOn(actor, shieldId) {
  return shieldModsOn(actor, shieldId).find(m => fx(m).reactivePlate) ?? null;
}
