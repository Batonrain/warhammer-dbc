// module/rules/weapon-mod-mode.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Режим оружия от модификации (справка Аудита «Моды оружия» И-6, core стр. 171):
//  «Добавляет оружию режим с …» — мод включаемый (system.activatable, кнопка ВКЛ/выкл
//  на вкладке Бой), пока включён — меняет урон, Пробитие, дальность, режимы огня.
//    Бласт Модуль       — −50% Rng, +1d10+1 Dmg, +2 Pen, Overheats, Surge (2), Twin-Linked без +1 попадания,
//                         после атаки −1 Надёжности до ремонта; на −1 режим клинит оружие;
//    Модуль Распыления  — Rng 10 м, −1 кубик, ½Pen (окр.▼), Spray;
//    Модуль Возгорания  — −50% Rng, Flame, Maximal, Overheats;
//    Вспышковый Модуль  — −Flame/−Linger, +1d10 Dmg, ещё +1d10 по Рою; бак одноразовый;
//    Термальный Модуль  — 1 Dmg, Pen 0, −Flame/−Linger, топливо не тратит;
//    Инфракрасное       — урон вдвое (окр.▲) на Дальней и Экстремальной;
//    Скорострельный     — длинная очередь RoF 6, только при Закреплении;
//    Коллиматоры        — Twin-Linked только одиночным и только в Ход без движения;
//    Вторичные Триггеры — только одиночные, −1 Надёжность;
//    Угловой Ствол / Выхлопной Тормоз — −1 Надёжность (Тормоз: Smoke (1) на стрелке).
//  Чистые функции; агрегат — combat/weapon-mods.mjs::getModEffects, применение —
//  combat/attack.mjs (урон/Пробитие), sheets/attack-dialog.mjs (дальность).
// ════════════════════════════════════════════════════════════════════════════

import { dropDamageDice } from "../combat/attack-weapon.mjs";

/**
 * «+1d10 Dmg»: у формулы с d10 первого броска растёт число кубиков («1d10+2» →
 * «2d10+2»), иначе кубики дописываются отдельно («1d5» → «1d5+1d10»).
 */
export function addDamageDice(damage, n = 1) {
  const add = Math.max(0, Math.trunc(Number(n) || 0));
  if (!add) return damage;
  if (!damage) return `${add}d10`;
  const m = String(damage).match(/^(\s*)(\d*)d10(?!\d)/i);
  if (!m) return `${damage}+${add}d10`;
  return `${m[1]}${Number(m[2] || 1) + add}d10${String(damage).slice(m[0].length)}`;
}

/**
 * Формула урона в режиме мода: «задать» (Термальный: 1), затем ± кубики
 * (Распыление −1, Бласт/Вспышка +1, Вспышка по Рою ещё +1).
 * @param {string} damage
 * @param {{damageSet?:string, damageDiceMod?:number, swarmBonusDice?:number}} fx
 * @param {{swarm?:boolean}} ctx
 */
export function modeDamage(damage, fx, { swarm = false } = {}) {
  let d = fx?.damageSet ? String(fx.damageSet) : damage;
  const dice = (Number(fx?.damageDiceMod) || 0) + (swarm ? (Number(fx?.swarmBonusDice) || 0) : 0);
  if (dice < 0) d = dropDamageDice(d, -dice);
  else if (dice > 0) d = addDamageDice(d, dice);
  return d;
}

/** Пробитие в режиме мода: «½Pen (окр.▼)», «Pen 0» (множитель 0). */
export function modePen(pen, fx) {
  const mult = fx?.penMult ?? 1;
  return mult === 1 ? pen : Math.floor((Number(pen) || 0) * mult);
}

/**
 * Дальность с модами: «Rng 10 м» (Распыление) задаёт число целиком, иначе
 * Rng × множитель + прибавка (Длинный Ствол, Бласт −50%).
 */
export function modRange(range, fx) {
  if (Number(fx?.rangeSet) > 0) return Number(fx.rangeSet);
  return Math.round((Number(range) || 0) * ((fx?.rangeMult ?? 1) || 1)) + (Number(fx?.rangeMod) || 0);
}

/**
 * Скорострельный Модуль: «режим длинной очереди с RoF 6» — system оружия, каким его видят
 * окно атаки и бросок (длинная очередь не ниже заданной). Без мода — тот же объект.
 */
export function sysWithModRof(sys, fx) {
  // Паттерн Люций: «RoF уменьшается до S/–/–».
  if (fx?.rofSingleOnly) return { ...sys, rof_semi: 0, rof_full: 0 };
  const set = Number(fx?.rofFullSet) || 0;
  return set > (Number(sys?.rof_full) || 0) ? { ...sys, rof_full: set } : sys;
}

/** Урон вдвое на этой дистанции (Инфракрасное: Дальняя/Экстремальная). */
export function modHalvesDamage(fx, band) {
  return !!band && (fx?.halfDamageBands ?? []).includes(band);
}

/**
 * Действует ли режим мода в этой атаке. Поле контекста, которое не передано
 * (лист, окно атаки до выбора режима), условие не проверяет.
 * @param {object} e — system.effects мода
 * @param {{rofMode?:string, braced?:boolean, moved?:boolean}} shot
 */
export function modModeApplies(e, shot = {}) {
  const rof = shot?.rofMode;
  if (e?.rofOnly && rof && rof !== "melee" && rof !== e.rofOnly) return false;
  if (e?.requiresBraced && shot?.braced === false) return false;
  if (e?.requiresStill && shot?.moved === true) return false;
  return true;
}

/**
 * Переключение включаемого мода (кнопка ВКЛ/выкл): цена в ОД и нужна ли смена
 * заряда. Угловой Ствол — «сгибание или выпрямление занимает полудействие»
 * (toggleApCost в обе стороны); Вспышковый Модуль — включить с пустым баком
 * значит сменить бак (Rld 2 = 4 ОД, charges.reload Полных действий).
 * @param {object} mod
 * @param {boolean} turningOn
 * @param {number} [baseCost] цена по иным правилам (Порты Авточувств: 2 ОД на подключение)
 * @returns {{cost:number, refill:boolean}}
 */
export function modToggleGate(mod, turningOn, baseCost = 0) {
  const sys = mod?.system ?? {};
  let cost = Math.max(Number(baseCost) || 0, Math.max(0, Number(sys.toggleApCost) || 0));
  const ch = sys.charges ?? {};
  // Подавитель Инерции платит зарядами за уровень (affordableBalanceTiers), а не меняет батарею при включении.
  const refill = !!turningOn && (Number(ch.max) || 0) > 0 && (Number(ch.value) || 0) <= 0
    && !(sys.effects?.balanceTiers ?? []).length;
  if (refill) cost += 2 * Math.max(0, Number(ch.reload) || 0);
  return { cost, refill };
}

// ── Условия по цели (справка «Моды оружия» И-8, core стр. 171, 207) ──────────────────

/** Эфиропроводящее Поле: «на цели поддерживается хотя бы 3 психосилы — +1 кубик, 7 и больше — ещё +1». */
export function aetherConduitDice(sustainedCount) {
  const n = Number(sustainedCount) || 0;
  return (n >= 3 ? 1 : 0) + (n >= 7 ? 1 : 0);
}

/**
 * Сколько психосил «поддерживается на цели»: поддерживаемые силы любого псайкера,
 * нацеленные на неё (sustainedTargetUuid), и её собственные поддерживаемые без цели
 * («на себе») — тот же счёт, что rules/warp-effect-guard.mjs::psychicPowersActingOn,
 * только по всем видам сил. Сила самой цели, наложенная на другого, не считается.
 * @param {object} target
 * @param {Iterable<object>} casters  акторы мира (game.actors)
 */
export function sustainedPowersOn(target, casters = []) {
  if (!target) return 0;
  let n = 0;
  const pool = new Set([...(casters ?? []), target]);
  for (const caster of pool) {
    for (const item of caster?.items ?? []) {
      if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
      const tgt = item.system?.sustainedTargetUuid ?? "";
      if (tgt ? (!!target.uuid && tgt === target.uuid) : caster === target) n++;
    }
  }
  return n;
}

/**
 * Депульсор Поле: «Парирование этим оружием или этого оружия — −10, если другое оружие из металла,
 * психокости или хитина, до −20, если оно силовое». Материал оружия в данных не ведётся — любое оружие
 * считается металлическим (меч с Primitive — тоже сталь); деревянная дубина — за столом.
 * @param {{powerField?:boolean}|null} other  свойства второго оружия (null — безоружный)
 */
export function depulsorParryPenalty(other) {
  if (!other) return 0;
  return other.powerField ? -20 : -10;
}

/** Баланс с Подавителем Инерции: «поднять Баланс до 0 / до 1» — не ниже выбранного уровня. */
export function modBalance(balance, fx) {
  const floor = fx?.balanceFloor;
  return floor == null ? balance : Math.max(Number(balance) || 0, Number(floor));
}

/**
 * Подавитель Инерции: включение за заряды — «1 заряд, чтобы поднять Баланс до 0, или
 * 3 заряда — до 1». Уровни, на которые хватает зарядов.
 * @returns {{charges:number, balance:number}[]}
 */
export function affordableBalanceTiers(mod) {
  const have = Number(mod?.system?.charges?.value) || 0;
  return (mod?.system?.effects?.balanceTiers ?? [])
    .map(t => ({ charges: Number(t?.charges) || 0, balance: Number(t?.balance) || 0 }))
    .filter(t => t.charges > 0 && t.charges <= have);
}

/**
 * Списание заряда за успешное попадание (И-7): моды оружия с chargePerHit и зарядами.
 * @returns {{id:string, value:number}[]} новые остатки
 */
export function chargesAfterHit(mods) {
  const out = [];
  for (const m of mods ?? []) {
    const per = Number(m?.system?.effects?.chargePerHit) || 0;
    const have = Number(m?.system?.charges?.value) || 0;
    if (per > 0 && have > 0) out.push({ id: m.id, value: Math.max(0, have - per) });
  }
  return out;
}

/** Цена перезарядки мода в ОД: Rld ½ — 1 ОД, Rld N — 2N ОД. */
export const modReloadApCost = mod => Math.round(2 * Math.max(0, Number(mod?.system?.charges?.reload) || 0));

const ROF_LABEL = { single: "одиночными", semi: "короткими очередями", full: "длинными очередями" };

/**
 * Запрет режима огня включённым модом (Вторичные Триггеры: «только в режиме
 * одиночных выстрелов»). Возвращает текст отказа или "".
 * @param {object[]} mods — действующие моды оружия
 */
export function rofLockReason(mods, rofMode) {
  if (!rofMode || rofMode === "melee") return "";
  for (const m of mods ?? []) {
    const e = m?.system?.effects ?? {};
    if (e.rofLock && e.rofOnly && e.rofOnly !== rofMode)
      return `«${m.name}» включён: стрелять можно только ${ROF_LABEL[e.rofOnly] ?? e.rofOnly}.`;
  }
  return "";
}

// ── Трещотка (мод цепного оружия И-7, core стр. 223) ────────────────────────────────
// «Это оружие имеет 5 зарядов, и когда его успешно парируют, кроме как щитом, оно тратит 1 заряд и наносит
// цели стрелковое попадание 2d10 R Dmg, Pen 2, Tearing». Tearing — лишний кубик, худший отброшен.
export const RATTLE_HIT = { damage: "3d10dl1", damageType: "rending", penetration: 2 };

/** Трещотка с зарядом на этом оружии (null — нет или пуста). */
export function rattleModOn(owner, weaponId) {
  if (!weaponId) return null;
  return [...(owner?.items ?? [])].find(m => m?.type === "weaponMod" && m.system?.installedOn === weaponId
    && m.system?.effects?.rattle && !m.system?.spent && (Number(m.system?.charges?.value) || 0) > 0) ?? null;
}

/** Срабатывает ли Трещотка: рукопашное Парирование удалось оружием, и это не щит. */
export const rattleTriggers = ({ parried = false, isMelee = false, parryIsShield = false, hasParryWeapon = false } = {}) =>
  !!(parried && isMelee && hasParryWeapon && !parryIsShield);

/**
 * Лаз-Трекер (мод ракетной установки И-8, core стр. 171): «после Полного Прицеливания или Полу-Прицеливания
 * такие ракеты накладывают Переброс успешных Избеганий от них, или Помеху на Избегания для целей Размером 2+».
 * Режим навязанного переброса защиты (combat/defense.mjs): "rerollSuccess" / "keepWorst"; "" — не действует.
 */
export function lasTrackerDefenceReroll({ lasTracker = false, aimed = false, isMelee = false, targetSize = 0 } = {}) {
  if (!lasTracker || !aimed || isMelee) return "";
  return (Number(targetSize) || 0) >= 2 ? "keepWorst" : "rerollSuccess";
}

/**
 * Прицел Окулюс (И, одиночный, core стр. 171): «уменьшает штрафы на Избирательные выстрелы на 10, или на 20,
 * если цель в укрытии» — до нуля, не в плюс. aimPenalty — штраф Избирательной (≤ 0).
 */
export function calledShotRelief({ reduce = 0, reduceCover = 0, aimPenalty = 0, inCover = false } = {}) {
  const pen = -(Number(aimPenalty) || 0);
  if (pen <= 0) return 0;
  const by = inCover && Number(reduceCover) > 0 ? Number(reduceCover) : (Number(reduce) || 0);
  return Math.max(0, Math.min(by, pen));
}
