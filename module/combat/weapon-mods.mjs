// module/combat/weapon-mods.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Модификации оружия: привязка к оружию и агрегация эффектов.
//  Модификация — Item типа "weaponMod" с system.installedOn = id оружия.
// ─────────────────────────────────────────────────────────────────────────────

import { fullyArmedReliabilityBonus } from "./fully-armed.mjs";
import { runtRifleIsLong } from "../rules/runt.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { CHAIN_SHOT_FLAG, chainShotReliabilityPenalty, flyByRoundKey } from "../rules/moritat-talents.mjs";
import { brotherhoodBuffsFor } from "../rules/kenetai-talents.mjs";
import { itemHasKey } from "../rules/item-marker.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { retinalDisplayBlocked } from "../rules/vision-aids.mjs";
import { powerSettingEffects } from "../rules/power-setting.mjs";
import { BARREL_SWAP } from "../rules/integrated-gun.mjs";
import { sightEffectsOf, sightGrants, SIGHT_EFFECT } from "../rules/sight-effects.mjs";
import { buffValue, isUnarmedBuffTarget } from "../rules/psy-weapon-buff.mjs";
import { modProfileMatches } from "../rules/weapon-mod-profile.mjs";
import { shotDamageEntry } from "../rules/weapon-mod-damage.mjs";
import { modModeApplies } from "../rules/weapon-mod-mode.mjs";
import { falconGripFor } from "../rules/body-gear.mjs";
import { getHeldHand } from "../rules/hands.mjs";
import { feverPoisonProps } from "../rules/plague-monk-talents.mjs";
import { armRofMods } from "../rules/psy-arms.mjs";

/** Все установленные на данное оружие модификации (среди предметов актора). */
export function getInstalledMods(actor, weapon) {
  if (!actor || !weapon) return [];
  return actor.items.filter(i =>
    i.type === "weaponMod" && i.system.installedOn === weapon.id
  );
}

/**
 * Выполнено ли «интегрируется с X и бесполезен без них» (wdbc-1rno.38):
 * среди предметов актора есть АКТИВНЫЙ предмет с одним из имён
 * system.requiresWorn мода. Активность — общая isItemActive (apps/effects.mjs):
 * снаряжение с местом ношения — надето, имплант — установлен Хирургеоном и не
 * неисправен (и не погашен полем Дискорданта). Пустой список — условия нет.
 *
 * Сравнение по имени (rules/predicates.mjs::itemHasName, любая половина
 * двуязычного) — тот же приём, что у Респиратора/Противогаза
 * (wearsGasProtection).
 *
 * Дисплей, ВСТРОЕННЫЙ в предмет (силовая/эльдарская броня, Маска Шпиона,
 * Всевидящее Око…), отдельного предмета «Ретинальный Дисплей» не создаёт, и по
 * имени его не найти. Такие предметы несут метку «Возможность»
 * RETINAL_DISPLAY_CAPABILITY (Конструктор, данные пака; решение владельца
 * 02.10.2026, task-1a59). Метка засчитывается ЛЮБОМУ требованию, где назван
 * ретинальный дисплей (Целеуказатель, Омни-Прицел), и никакому другому: мод,
 * требующий только Бионический Глаз или MIU, броне с дисплеем не обрадуется.
 * Активность предмета с меткой спрашивается так же, как у предмета по имени.
 */
export const RETINAL_DISPLAY_CAPABILITY = "device.retinalDisplay";
const RETINAL_DISPLAY_NAME = { name: "Retinal Display / Ретинальный Дисплей" };

export function modWornRequirementMet(actor, mod) {
  const need = (mod?.system?.requiresWorn ?? []).filter(n => typeof n === "string" && n.trim());
  if (!need.length) return true;
  const wantsDisplay = need.some(n => itemHasName(RETINAL_DISPLAY_NAME, n));
  // Глаза Хаоса / Глаза-Стебельки: дисплей есть, а пользы от него нет (Sahara task-b65d).
  const displayUseless = wantsDisplay && retinalDisplayBlocked(actor);
  const other = need.filter(n => !itemHasName(RETINAL_DISPLAY_NAME, n));
  return [...(actor?.items ?? [])].some(i =>
    ((displayUseless ? other : need).some(n => itemHasName(i, n))
      || (wantsDisplay && !displayUseless && itemHasKey(i, RETINAL_DISPLAY_CAPABILITY)))
    && isItemActive(i));
}

// ── Один прицел за атаку (wdbc-1rno.40) ────────────────────────────────────
// Книга, «Модификации → Прицелы»: «Хотя на оружие можно установить несколько
// прицелов, для каждой атаки можно пользоваться только одним». Прицел — мод
// группы «sights» (constants/items.mjs::WEAPON_MOD_GROUPS; в паке это ровно
// десять модов папки «Прицелы», сторож — test/combat/weapon-mod-sights.test.mjs).
// Выбор живёт флагом на ОРУЖИИ, как Хват/Профиль (hudGrip/hudProfile): его
// одинаково видят окно атаки, бросок (combat/attack.mjs), лист и бюджет рук —
// показанный порог не разойдётся с брошенным. Ставит его окно атаки
// (sheets/attack/dialog.mjs, выпадающий список «Прицел»).
export const SIGHT_MOD_GROUP = "sights";
export const ACTIVE_SIGHT_FLAG = "hudSight";

/** Прицел ли эта модификация оружия. */
export function isSightMod(mod) {
  return mod?.type === "weaponMod" && mod?.system?.modGroup === SIGHT_MOD_GROUP;
}

/**
 * id прицела, через который ведётся атака, или null, если прицелов нет.
 * Сохранённый на оружии выбор — если такой прицел всё ещё стоит И работает;
 * иначе первый РАБОЧИЙ (требование «носит X» выполнено), рабочих нет — первый.
 * «Работает» проверяется и у сохранённого: снял Ретинальный Дисплей — выбранный
 * раньше Целеуказатель стал бесполезен, и молча оставлять оружие вовсе без
 * прицела (теряя +5 стоящего рядом Коллиматорного) было бы хуже, чем
 * переключиться на рабочий.
 */
export function activeSightId(actor, weapon) {
  const sights = getInstalledMods(actor, weapon).filter(isSightMod);
  if (!sights.length) return null;
  const saved = weapon?.getFlag?.("warhammer-dbc", ACTIVE_SIGHT_FLAG)
    ?? weapon?.flags?.["warhammer-dbc"]?.[ACTIVE_SIGHT_FLAG];
  const working = sights.filter(s => modWornRequirementMet(actor, s));
  if (saved && working.some(s => s.id === saved)) return saved;
  return (working[0] ?? sights[0]).id;
}

/**
 * Модификации, которые ДЕЙСТВУЮТ на это оружие сейчас: установленные, минус
 * те, чьё требование «носит предмет X» не выполнено (wdbc-1rno.38), минус все
 * прицелы, кроме выбранного (wdbc-1rno.40). Все читатели эффектов модов
 * (getModEffects, окно атаки, ситуативные гасители штрафов, бюджет рук) берут
 * этот список, а не getInstalledMods, — иначе «бесполезный» или невыбранный мод
 * тихо работал бы в одном месте и молчал в другом.
 */
export function getActiveMods(actor, weapon, { profile = null } = {}) {
  const sightId = activeSightId(actor, weapon);
  // Включаемый мод (И-6: режимы Бласт Модуля, огнемётных модулей…) молчит, пока выключен.
  let own = getInstalledMods(actor, weapon).filter(m =>
    (!isSightMod(m) || m.id === sightId) && modWornRequirementMet(actor, m)
    && !(m.system?.activatable && !m.system?.active));
  // Тандем (rules/tandem.mjs, Sahara system-destroyed п.2): выстрел из профиля-тандема — это выстрел встроенного
  // оружия, поэтому его моды (они остались на листе, привязанные к id ушедшего предмета) действуют вместе с модами
  // тяжёлого носителя. Прицел встроенного выбирается по его собственному сохранённому флагу.
  // Встроенный ствол рукопашного (Древкопушка/Ствол-рукоятка, rules/integrated-gun.mjs): выстрел — это выстрел
  // самого ствола, моды клинка/древка (Латейская Сталь, силовые поля) на него не действуют, а моды ствола
  // (Компактное, прицелы — остались на листе с его id) — действуют.
  if (profile?.integrated) {
    const gid = profile.integratedSource?._id || "";
    if (!gid) return [];
    const gFlags = profile.integratedSource?.flags ?? {};
    return getActiveMods(actor, { id: gid, flags: gFlags, getFlag: (scope, key) => gFlags?.[scope]?.[key] });
  }
  const guestId = profile?.tandem ? (profile.tandemGuestId || profile.tandemSource?._id || "") : "";
  if (!guestId || guestId === weapon?.id) return own;
  const guestFlags = profile.tandemSource?.flags ?? {};
  const guest = { id: guestId, flags: guestFlags, getFlag: (scope, key) => guestFlags?.[scope]?.[key] };
  const guestMods = getActiveMods(actor, guest);
  // Один прицел за атаку (wdbc-1rno.40): у встроенного оружия свой прицел — прицелы носителя на этот выстрел молчат.
  if (guestMods.some(isSightMod)) own = own.filter(m => !isSightMod(m));
  return [...own, ...guestMods];
}

/**
 * Начало Хода актора: моды «до начала своего следующего Хода» (Подавитель Инерции, И-7) выключаются.
 * Зовёт хук updateCombat (hooks.mjs) у активного ГМа.
 */
export async function expireTurnMods(actor) {
  for (const m of actor?.items ?? []) {
    if (m.type !== "weaponMod" || !m.system?.active || !m.system?.effects?.untilNextTurn) continue;
    await m.update({ "system.active": false });
  }
}

/**
 * Ёмкость магазина с модификациями (Барабанный Магазин ×2 и т.п.): одна формула
 * для листа (sheet-helpers.mjs) и перезарядки (combat/reload.mjs) — иначе лист
 * показывал 60, а перезарядка заряжала 30 (возврат QA 01.12).
 */
export function effectiveClipMax(magazineMax, modFx) {
  // «Clip уменьшается до 1» (Ствол-рукоятка), «Clip 3» (Ракетный Барабан) — ёмкость задана модом.
  if (Number(modFx?.clipSet) > 0) return Number(modFx.clipSet);
  return Math.round((Number(magazineMax) || 0) * (modFx?.clipMult || 1)) + (modFx?.clipMod || 0);
}

/**
 * Сворачивает эффекты всех установленных модификаций в один объект.
 * Числовые — складываются; множители (rangeMult/clipMult) — перемножаются.
 * addProps — список {key,rating,rating2}; removeProps — массив ключей.
 *
 * Поля читаются из system.effects НАПРЯМУЮ, без проверки migratedEffect — и
 * это не пробел, а задокументированное исключение: комментарий у LEGACY_ONLY_KEYS в
 * migrations/item-effects.mjs перечисляет их явно.
 * В LEGACY_ONLY_KEYS их заносить нельзя (это заблокировало бы migratedEffect
 * навсегда для любой реальной модификации — там эти поля заполнены штатно, не
 * как остаток старой миграции) — сами поля в ActiveEffect не переносятся
 * вовсе, это отдельная, самостоятельная система «эффектов оружия» (wdbc-ng6c, B4).
 */
/** Есть ли у мода набор «когда оружие выключено» (Морозное Поле). */
const hasOffEffects = mod => {
  const o = mod?.system?.offEffects;
  return !!o && !!(Number(o.damageMod) || Number(o.penMod) || (o.addProps ?? []).length);
};

/**
 * @param {object} [opts]
 * @param {object|null} [opts.profile]  профиль атаки (фильтр профиля И-1)
 * @param {boolean} [opts.weaponOff]    атака выключенным оружием (Морозное Поле: свой набор)
 * @param {{rofMode?:string, braced?:boolean, moved?:boolean}} [opts.shot]  условия режима мода (И-6);
 *        не переданное поле условие не проверяет (лист, окно до выбора режима)
 */
export function getModEffects(actor, weapon, { profile = null, weaponOff = false, shot = {} } = {}) {
  const fx = {
    attackMod: 0, damageMod: 0, penMod: 0, rangeMod: 0, rangeMult: 1,
    clipMod: 0, clipMult: 1, rofSemiMod: 0, rofFullMod: 0,
    rofSingleAttackMod: 0, rofSemiAttackMod: 0, rofFullAttackMod: 0,
    reliabilityMod: 0, balanceMod: 0, weightPct: 0, reloadMod: 0, bonusDice: 0,
    addProps: [], removeProps: [], names: [],
    // Кто сколько внёс в попадание: any — всегда (сумма = attackMod), остальные — по режиму огня
    // (сумма = rof*AttackMod). По ним окно атаки называет каждую модификацию отдельной строкой чека.
    hitParts: { any: [], single: [], semi: [], full: [] },
    // Телдритовый Сердечник: «+1 к рейтингу Concussive, если оно у атаки есть» (mergeWeaponPropEntries).
    concussiveBonus: 0,
    // Парирование этим оружием (Дуэльная Рукоятка) — combat/defense.mjs.
    parryMod: 0,
    powerFieldStabilizer: false,
    // Урон по режиму огня и дистанции (И-2): записи модов, считает rules/weapon-mod-damage.mjs::modShotDamage.
    shotDamage: [],
    // Лазерная точка (Лазерный/Омни-Прицел, rules/laser-sight.mjs): после атаки ГМу уходит шёпот с тестом обнаружения стрелка.
    laserDot: false,
    // Режим мода (И-6, rules/weapon-mod-mode.mjs): урон/Пробитие/дальность «задать», ± кубики, ½ урона по дистанциям.
    rangeSet: 0, penMult: 1, damageDiceMod: 0, damageSet: "", swarmBonusDice: 0, halfDamageBands: [],
    twinLinkedNoHit: false, noAmmoUse: false, smokeOnShooter: 0, rofFullSet: 0, rofSingleOnly: false,
    // Моды, которые после атаки в режиме изнашиваются (Бласт) или тратят заряд (бак Вспышки): [{id, name, wear, charge}].
    modeAfterAttack: [],
    // Бласт Модуль: «при Надёжности −1 режим нельзя использовать — оружие Заклинивает».
    wearLock: false,
    // Подавитель Инерции: Баланс «поднят до» этого числа (null — нет); читают защита и лист.
    balanceFloor: null,
    // Магазин и перезарядка (И-3, rules/weapon-mod-reload.mjs): Rld ×N (не выше потолка), «Clip задать»,
    // Дуплюс (id мода — у него метка переворота), Ракетный Барабан (по 1 ракете, Rapid Reload раз в Раунд).
    reloadMult: 1, reloadCap: 0, clipSet: 0, duplusModId: "", reloadOneRound: false, rapidReloadOncePerRound: false,
    // Критический Провал и Power Field (И-4): сдвиг Предела, «по себе только на 100», Штормовое Поле,
    // Открытый Механизм (хрупок к Power Field, +попадания Быстрой/Молниеносной), Депульсор (−10 по таким же).
    fumbleShift: 0, fumbleSelfHitOn100Only: false, stormField: false, powerFieldFragile: false, swiftExtraHits: 0,
    vsSameMod: [],
    // Условия по цели (И-8): Эфиропроводящее Поле, Вольтаический, Снятый Щит, Векторная Отдача, Депульсор, Эмиттеры.
    chargeHitMods: [],
    aetherConduit: false, vsMachineDice: 0, evasionMod: 0, selfBlinding: 0, closeEvadeCost: 0, depulsorField: false, extremeFlame: false,
    // Парирование и защита (И-9): Клинколомы, Коготь Корвус. Фонарь, Гарда, Зеркало и Якоря читаются по самим модам
    // (rules/weapon-mod-guard.mjs) — им важен тумблер или рука, а не атака этим оружием.
    bladebreakers: false, corvusTalon: false,
    // Перегрев плазмы (И-11): Реактор Риза — Maximal без Recharge.
    maximalNoRecharge: false,
    // Ракеты и гранаты (И-12): Рикошетный Модуль, Инжектор Запала.
    ricochetGrenade: false, safetyFuse: false, fuseInertDamage: "",
    // Лаз-Трекер (И-8), Прицел Окулюс (одиночный): навязанный переброс Избеганий, скидка штрафа Избирательной.
    lasTracker: false, calledShotReduce: 0, calledShotReduceCover: 0
  };
  const hit = (mode, item, value) => {
    if (Number(value)) fx.hitParts[mode].push({ name: String(item?.name ?? item).split("/").pop().trim(), value: Number(value) });
  };
  // Накопленный износ режима (Бласт Модуль) — Надёжность оружия, даже когда режим выключен, до ремонта.
  for (const m of getInstalledMods(actor, weapon)) fx.reliabilityMod -= Math.max(0, Number(m.system?.wear) || 0);
  // Древкопушка: «интеграция винтовки без Combi снижает Баланс оружия на 1» — пока ствол встроен (не для выстрела).
  // Комби-Болтер (core стр. 171): ствол заменён подствольником — «теряет свойство Twin-Linked и второй магазин»
  // (второй магазин — двойной расход Twin-Linked; магазин в системе один).
  if (!profile?.integrated) for (const p of (weapon?.system?.profiles ?? [])) {
    fx.balanceMod += Number(p?.integratedBalance) || 0;
    if (p?.integratedModId === BARREL_SWAP) fx.removeProps.push("twinLinked");
  }
  const activeMods = getActiveMods(actor, weapon, { profile });
  fx.laserDot = !!sightGrants(activeMods, SIGHT_EFFECT.laserDot);
  for (const mod of activeMods) {
    // Морозное Поле: атака выключенным оружием — действует только набор «когда выключено».
    if (weaponOff && hasOffEffects(mod)) {
      const o = mod.system.offEffects;
      fx.damageMod += Number(o.damageMod) || 0;
      fx.penMod    += Number(o.penMod) || 0;
      for (const p of (o.addProps || [])) fx.addProps.push(p);
      fx.names.push(mod.name);
      continue;
    }
    // Омни-Прицел «комбинирует эффекты всех остальных прицелов»: его поля дополнены
    // числами остальных (rules/sight-effects.mjs); у прочих модов — их собственные.
    const e = sightEffectsOf(mod);
    // «Только на профилях лезвий / со свойством Tearing / кроме Посоха…» (И-1): не тот профиль — мод молчит.
    if (!modProfileMatches(e.profileFilter, weapon, profile)) continue;
    // Режим мода (И-6): только одиночными / при Закреплении / в Ход без движения.
    if (!modModeApplies(e, shot)) continue;
    if (Number(e.rangeSet) > 0) fx.rangeSet = Number(e.rangeSet);
    fx.penMult *= (e.penMult ?? 1);
    fx.damageDiceMod += Number(e.damageDiceMod) || 0;
    if (e.damageSet) fx.damageSet = String(e.damageSet);
    fx.swarmBonusDice += Number(e.swarmBonusDice) || 0;
    for (const b of (e.halfDamageBands || [])) if (!fx.halfDamageBands.includes(b)) fx.halfDamageBands.push(b);
    if (e.twinLinkedNoHit) fx.twinLinkedNoHit = true;
    if (e.noAmmoUse) fx.noAmmoUse = true;
    fx.smokeOnShooter = Math.max(fx.smokeOnShooter, Number(e.smokeOnShooter) || 0);
    // «Длинная очередь RoF 6» (Скорострельный) — прибавка до заданного числа к RoF оружия.
    if (Number(e.rofFullSet) > 0) fx.rofFullSet = Math.max(fx.rofFullSet, Number(e.rofFullSet));
    const wear = Number(e.wearPerAttack) || 0, charge = Number(e.chargePerAttack) || 0;
    if (wear || charge) fx.modeAfterAttack.push({ id: mod.id, name: mod.name, wear, charge });
    if (wear) fx.wearLock = true;
    // Магазин и перезарядка (И-3).
    fx.reloadMult *= (e.reloadMult ?? 1) || 1;
    if (Number(e.reloadCap) > 0) fx.reloadCap = fx.reloadCap ? Math.min(fx.reloadCap, Number(e.reloadCap)) : Number(e.reloadCap);
    if (Number(e.clipSet) > 0) fx.clipSet = Number(e.clipSet);
    if (e.reloadHalfAlternate) fx.duplusModId = mod.id;
    if (e.reloadOneRound) fx.reloadOneRound = true;
    if (e.rapidReloadOncePerRound) fx.rapidReloadOncePerRound = true;
    // Критический Провал и Power Field (И-4).
    fx.fumbleShift += Number(e.fumbleShift) || 0;
    if (e.fumbleSelfHitOn100Only) fx.fumbleSelfHitOn100Only = true;
    if (e.stormField) fx.stormField = true;
    if (e.powerFieldFragile) fx.powerFieldFragile = true;
    fx.swiftExtraHits += Number(e.swiftExtraHits) || 0;
    if (Number(e.vsSameModAttackMod)) fx.vsSameMod.push({ name: mod.name, mod: Number(e.vsSameModAttackMod) });
    // Условия по цели (И-8).
    if (e.aetherConduit) fx.aetherConduit = true;
    fx.vsMachineDice += Number(e.vsMachineDice) || 0;
    fx.evasionMod += Number(e.evasionMod) || 0;
    fx.selfBlinding = Math.max(fx.selfBlinding, Number(e.selfBlinding) || 0);
    fx.closeEvadeCost = Math.max(fx.closeEvadeCost, Number(e.closeEvadeCost) || 0);
    if (e.depulsorField) fx.depulsorField = true;
    if (e.extremeFlame) fx.extremeFlame = true;
    // Парирование и защита (И-9).
    if (e.bladebreakers) fx.bladebreakers = true;
    if (e.corvusTalon) fx.corvusTalon = true;
    // Перегрев плазмы (И-11).
    if (e.maximalNoRecharge) fx.maximalNoRecharge = true;
    if (e.ricochetGrenade) fx.ricochetGrenade = true;
    if (e.safetyFuse) fx.safetyFuse = true;
    if (e.fuseInertDamage) fx.fuseInertDamage = String(e.fuseInertDamage);
    // Лаз-Трекер и Прицел Окулюс.
    if (e.lasTracker) fx.lasTracker = true;
    fx.calledShotReduce = Math.max(fx.calledShotReduce, Number(e.calledShotReduce) || 0);
    fx.calledShotReduceCover = Math.max(fx.calledShotReduceCover, Number(e.calledShotReduceCover) || 0);
    // Заряд «за попадание» (И-7): только моды, прошедшие фильтры этой атаки.
    if ((Number(e.chargePerHit) || 0) > 0) fx.chargeHitMods.push(mod.id);
    // Заряды (И-7): пока они есть — набор chargedEffects (Прометеево Поле: +1 кубик, Flame; Желоб: Toxic).
    const ch = mod.system?.charges, ce = mod.system?.chargedEffects;
    if (ce && (Number(ch?.max) || 0) > 0 && (Number(ch?.value) || 0) > 0) {
      fx.damageMod += Number(ce.damageMod) || 0;
      fx.damageDiceMod += Number(ce.damageDiceMod) || 0;
      for (const p of (ce.addProps || [])) fx.addProps.push(p);
    }
    // Подавитель Инерции: включён — Баланс оружия «поднят до» выбранного уровня.
    if ((e.balanceTiers ?? []).length) fx.balanceFloor = Math.max(fx.balanceFloor ?? -99, Number(mod.system?.chosenBalance) || 0);
    fx.concussiveBonus += Number(e.concussiveBonus) || 0;
    if (e.powerFieldStabilizer) fx.powerFieldStabilizer = true;
    const sd = shotDamageEntry(e);
    if (sd) fx.shotDamage.push(sd);
    fx.attackMod      += e.attackMod      || 0;
    hit("any", mod, e.attackMod);
    // Подстройка под конкретного персонажа (Custom Grip и т.п.): бонус только
    // для актора, под которого модификация подстроена, зеркальный штраф всем
    // прочим. Пустой fittedToId — ещё не подстроена, бонус не действует.
    if (e.fittedToId) {
      const fitted = (e.fittedToId === actor.id ? 1 : -1) * (Number(e.fittedBonus) || 0);
      fx.attackMod += fitted;
      hit("any", mod, fitted);
      // Дуэльная Рукоятка (И-9): +N к Парированию — только подстроенному, прочим ничего.
      if (e.fittedToId === actor.id) fx.parryMod += Number(e.parryFittedMod) || 0;
    }
    fx.damageMod      += e.damageMod      || 0;
    fx.penMod         += e.penMod         || 0;
    fx.rangeMod       += e.rangeMod       || 0;
    fx.rangeMult      *= (e.rangeMult ?? 1) || 1;
    fx.clipMod        += e.clipMod        || 0;
    fx.clipMult       *= (e.clipMult ?? 1) || 1;
    fx.rofSemiMod     += e.rofSemiMod     || 0;
    fx.rofFullMod     += e.rofFullMod     || 0;
    fx.rofSingleAttackMod += e.rofSingleAttackMod || 0;
    fx.rofSemiAttackMod   += e.rofSemiAttackMod   || 0;
    fx.rofFullAttackMod   += e.rofFullAttackMod   || 0;
    hit("single", mod, e.rofSingleAttackMod);
    hit("semi",   mod, e.rofSemiAttackMod);
    hit("full",   mod, e.rofFullAttackMod);
    fx.reliabilityMod += e.reliabilityMod || 0;
    fx.reloadMod      += Number(e.reloadMod) || 0;
    fx.balanceMod     += e.balanceMod     || 0;
    fx.weightPct      += e.weightPct      || 0;
    for (const p of (e.addProps || [])) fx.addProps.push(p);
    for (const k of (e.removeProps || [])) fx.removeProps.push(k);
    // Построено Конструктором Механики (kind:"weaponProp", см. module/apps/mechanics.mjs) —
    // отдельные поля, чтобы не задевать addProps/removeProps ручного раздела «Даруемые
    // свойства» выше на листе модификации; здесь просто доливаются в тот же поток.
    for (const p of (e.mechAddProps || [])) fx.addProps.push(p);
    for (const k of (e.mechRemoveProps || [])) fx.removeProps.push(k);
    fx.names.push(mod.name);
  }

  // Power Setting / Настройка Мощности (rules/power-setting.mjs): выбранный режим — Усиление или
  // Перегрузка — даёт Dmg/Pen/Надёжность и Surge поверх обычных эффектов модов.
  // Паттерн Риза (И-11) на этом же оружии смягчает режимы (rules/power-setting.mjs).
  const lucius = activeMods.some(m => m.system?.effects?.luciusTuning);
  const power = powerSettingEffects(weapon, activeMods, { riza: activeMods.some(m => m.system?.effects?.rizaTuning), lucius });
  // Паттерн Люций: «RoF уменьшается до S/–/–» (rules/weapon-mod-mode.mjs::sysWithModRof).
  if (lucius) fx.rofSingleOnly = true;
  if (power) {
    fx.damageMod += power.damageMod;
    fx.penMod += power.penMod;
    fx.reliabilityMod += power.reliabilityMod;
    for (const p of power.addProps) fx.addProps.push(p);
    fx.names.push(power.label);
  }

  // ── Усиление от поддерживаемых психосил (Force-оружие, благословения и т.п.) ──
  for (const power of actor.items) {
    if (power.type !== "psychicPower" || !power.system.isSustained) continue;
    const wb = power.system.effects?.weaponBuff;
    if (!wb || !wb.enabled) continue;
    const scope = wb.scope || "equipped";
    if (scope === "equipped" && !weapon.system.equipped) continue;
    if (scope === "force" && !(weapon.system.weaponProps || []).some(p => p.key === "force")) continue;
    // Безоружные атаки (Молоторукий, Гефест): интегральная атака-удар (rules/psy-weapon-buff.mjs).
    if (scope === "unarmed" && !isUnarmedBuffTarget(weapon)) continue;
    // Психосила, наложенная на КОНКРЕТНОЕ оружие (Force Blade, wdbc-vxgd):
    // книга даёт свойства именно тому предмету, на котором манифестировали.
    // Пустое поле — прежнее поведение «по всей надетой», чтобы старые записи
    // и случай «выбирать было не из чего» не остались без способности вовсе.
    if (wb.weaponId && String(wb.weaponId) !== String(weapon.id)) continue;
    // Числа могут зависеть от эPR каста: «PR», «½PR» (rules/psy-weapon-buff.mjs).
    const epr = power.system.sustainedEpr ?? power.system.sustainedDegree ?? 0;
    fx.damageMod  += buffValue(wb.damageMod, epr);
    fx.penMod     += buffValue(wb.penMod, epr);
    fx.rangeMod   += buffValue(wb.rangeMod, epr);
    fx.bonusDice  += Number(wb.bonusDice) || 0;
    // wdbc-vxgd: Баланс — не запись weaponProps, а прямое числовое поле
    // оружия (system.balance, combat/defense.mjs::parryProfile) — тот же
    // канал balanceMod, что уже используют Модификации оружия выше.
    fx.balanceMod += Number(wb.balanceMod) || 0;
    for (const p of (wb.addProps || [])) fx.addProps.push(typeof p?.rating === "string" ? { ...p, rating: buffValue(p.rating, epr) } : p);
    fx.names.push(power.name);
  }

  // Клинки Братства (Кенетаи, rules/kenetai-talents.mjs): Психический Клинок союзного Кенетаи —
  // и на этом рукопашном оружии, с вдвое меньшим эPR.
  for (const { name, buff } of brotherhoodBuffsFor(actor, weapon)) {
    fx.damageMod  += buff.damageMod;
    fx.penMod     += buff.penMod;
    fx.rangeMod   += buff.rangeMod;
    fx.balanceMod += buff.balanceMod;
    for (const p of buff.addProps) fx.addProps.push(p);
    fx.names.push(name);
  }

  // Fully Armed / Во Всеоружии (Черта, wdbc-1rno) — +1 Надёжность для
  // не-тяжёлого стрелкового оружия с установленным Custom Grip (см.
  // module/combat/fully-armed.mjs; вес — отдельно, в module/constants/rig.mjs).
  fx.reliabilityMod += fullyArmedReliabilityBonus(actor, weapon);
  // Цепной Выстрел (Моритат): Надёжность −1 на Ход цепочки.
  fx.reliabilityMod -= chainShotReliabilityPenalty(actor?.getFlag?.("warhammer-dbc", CHAIN_SHOT_FLAG)
    ?? actor?.flags?.["warhammer-dbc"]?.[CHAIN_SHOT_FLAG], weapon?.id, flyByRoundKey(globalThis.game?.combat));

  // Горячечная Скорость (Чумной Монах): трупный яд на оружии — Cor.b Раундов.
  for (const p of feverPoisonProps(weapon)) {
    fx.addProps.push(p);
    if (p.key === "toxic") fx.names.push("Трупный яд");
  }

  // Runt / Коротышка (Ратлинг): «считает все винтовки длинными винтовками» —
  // свойство «Длинная Винтовка» (нельзя стрелять в рукопашной), пока на
  // винтовке нет модификации Compact (module/rules/runt.mjs).
  if (runtRifleIsLong(actor, weapon)) {
    fx.addProps.push({ key: "longRifle", rating: 0, rating2: 0 });
    fx.names.push("Коротышка: винтовка как длинная");
  }

  // Хватка Ястреба (core стр. 243, rules/body-gear.mjs): оружию в руке с перстнями — Reinforced; Poor −10 WS/BS
  // этой рукой; Good/Best — рукопашным Power Field, ломающее оружие на 1–40 (powerFieldChance).
  const falcon = falconGripFor(actor, weapon, { isActive: isItemActive, handOf: getHeldHand });
  if (falcon) {
    const q = falcon.system?.quality;
    fx.addProps.push({ key: "reinforced", rating: 0, rating2: 0 });
    if (q === "poor") { fx.attackMod -= 10; hit("any", falcon, -10); }
    if ((q === "good" || q === "best") && weapon?.system?.weaponClass === "melee") {
      fx.addProps.push({ key: "powerField", rating: 0, rating2: 0 });
      fx.falconField = true;
    }
    fx.names.push(falcon.name);
  }

  // Корвидари (боеприпас, core стр. 171): «удваивает бонусы от лазерного прицела и позволяет получать эти
  // бонусы для очередей» — к одиночному ещё раз бонус лазерных прицелов, к очередям — двойной.
  const loaded = weapon?.system?.loadedAmmoId ? actor?.items?.get?.(weapon.system.loadedAmmoId) : null;
  if (fx.laserDot && loaded?.flags?.["warhammer-dbc"]?.korvidari) {
    const laser = activeMods.filter(m => sightGrants([m], SIGHT_EFFECT.laserDot))
      .reduce((n, m) => n + (Number(sightEffectsOf(m).rofSingleAttackMod) || 0), 0);
    fx.rofSingleAttackMod += laser;
    fx.rofSemiAttackMod += 2 * laser;
    fx.rofFullAttackMod += 2 * laser;
    hit("single", loaded, laser);
    hit("semi",   loaded, 2 * laser);
    hit("full",   loaded, 2 * laser);
    if (laser) fx.names.push(loaded.name);
  }
  // Вихрь Клинков: очереди +5/+0 вместо +0/−10.
  const armRof = armRofMods(weapon);
  fx.rofSemiAttackMod += armRof.semi;
  fx.rofFullAttackMod += armRof.full;
  hit("semi", "Вихрь Клинков", armRof.semi);
  hit("full", "Вихрь Клинков", armRof.full);

  return fx;
}

/**
 * Итоговый список свойств оружия с учётом модификаций:
 * собственные weaponProps + добавленные модами − убранные модами.
 * Возвращает массив {key, rating, rating2} (для resolveWeaponPropsList).
 */
export function mergeWeaponPropEntries(weapon, modFx) {
  const own = foundry.utils.deepClone(weapon?.system?.weaponProps ?? []);
  const removed = new Set(modFx?.removeProps ?? []);
  const result = own.filter(p => !removed.has(p.key));
  for (const p of (modFx?.addProps ?? [])) {
    if (removed.has(p.key)) continue;
    const existing = result.find(x => x.key === p.key);
    // ratingDelta (Конструктор: «увеличить/уменьшить рейтинг») — ОТНОСИТЕЛЬНАЯ
    // прибавка к уже посчитанному рейтингу, а не абсолютное значение (в отличие
    // от rating ниже, который берёт максимум при совпадении ключа).
    if (p.ratingDelta != null) {
      if (existing) {
        if (typeof existing.rating !== "string") existing.rating = Math.max(0, (existing.rating || 0) + p.ratingDelta);
      } else {
        result.push({ key: p.key, rating: Math.max(0, p.ratingDelta), rating2: 0 });
      }
      continue;
    }
    if (existing) {
      // Берём больший рейтинг, если свойство уже есть (строковые — формулы кубика — не максимизируем)
      existing.rating  = (typeof existing.rating === "string" || typeof p.rating === "string")
        ? (existing.rating || p.rating || 0)
        : Math.max(existing.rating  || 0, p.rating  || 0);
      // rating2 может быть формулой кубика (строка, напр. «2d10») — не вычисляем max.
      existing.rating2 = (typeof existing.rating2 === "string" || typeof p.rating2 === "string")
        ? (existing.rating2 || p.rating2 || 0)
        : Math.max(existing.rating2 || 0, p.rating2 || 0);
    } else {
      result.push({ key: p.key, rating: p.rating || 0, rating2: p.rating2 || 0 });
    }
  }
  // Телдритовый Сердечник: +N к Concussive, только если свойство у атаки уже есть.
  const conc = result.find(x => x.key === "concussive");
  if (conc && modFx?.concussiveBonus && typeof conc.rating !== "string") conc.rating = (Number(conc.rating) || 0) + modFx.concussiveBonus;
  return result;
}
