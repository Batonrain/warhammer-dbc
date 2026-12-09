// module/rules/psy-body.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы-вливания в тело и доспех — чистая часть. Foundry — combat/psy-body.mjs.
//   • Богорождённый, Мышечная Масса (core): Unnatural, Regeneration, аблатив — предметами
//     с меткой призыва (исчезают вместе с поддержанием);
//   • Психосиловая Броня, Приготовленный Разум (аэльдари, Варлок);
//   • Садовник: заросли запутывают (Snare (0)) кнопкой карточки;
//   • Кровь Демонов: Daemonic и аблатив — только под бронёй, кроме сочленений и глаз.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { summonFlagData } from "./summoned-weapon.mjs";
import { isJointLocation, JOINT_NECK } from "./joint-hits.mjs";
import { DAEMONBLOOD_FLAG } from "./daemonblood.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;
const up = v => Math.ceil(n(v) / 2);

export const PSY_BODY = Object.freeze({
  "Godkin": "godkin", "Muscle Mass": "muscleMass", "Force Armor": "forceArmor", "Prepared Mind": "preparedMind", "Gardener": "gardener"
});
export function psyBodyOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_BODY)) if (itemHasName(item, name)) return key;
  return "";
}
export const sustainedBody = (actor, key) => [...(actor?.items ?? [])].find(i => i.system?.isSustained && psyBodyOf(i) === key) ?? null;
const eprOf = item => n(item?.system?.sustainedEpr);

export const MUSCLE_COMPACT_FLAG = "psyMuscleCompact";
export const BACKLASH_FLAG = "psyMindBacklash";
export const GODKIN_AT_FLAG = "psyGodkinAt";
export const MENTAL_AP_FLAG = "psyMentalAp";
export const DAY = 86400;

const CHARS = {
  s: ["Unnatural Strength (X) / Сверхъестественная Сила (X)", "S.b"],
  t: ["Unnatural Toughness (X) / Сверхъестественная Стойкость (X)", "T.b"],
  ag: ["Unnatural Agility (X) / Сверхъестественная Ловкость (X)", "A.b"]
};
const trait = (power, name, rating, benefit, changes = [], extra = {}) => ({
  name, type: "trait", img: power.img || "icons/svg/aura.svg",
  system: { benefit, hasRating: rating > 0, rating: Math.max(0, rating), ...extra },
  effects: changes.length ? [{ name, img: "icons/svg/aura.svg", transfer: true, system: { changes: changes.map(c => ({ type: "add", priority: 0, phase: "initial", ...c })) } }] : [],
  flags: { [NS]: { migratedEffect: true, ...summonFlagData({ sourceId: power.id, kind: psyBodyOf(power), psychic: true }) } }
});
const unnatural = (power, key, x) => trait(power, CHARS[key][0], x, `+${x} к ${CHARS[key][1]}, пока поддерживается «${power.name}».`,
  [{ key: `system.characteristics.${key}.bonusFx`, value: x }], { effects: { charBonusStat: key, charBonusValue: x } });

/** Числа Мышечной Массы: полная или «влезающая в броню». */
export const muscleNumbers = (pr, compact) => (compact
  ? { s: Math.min(4, n(pr)), t: Math.min(4, up(pr)), ag: Math.min(2, up(pr)), ablative: 0 }
  : { s: n(pr), t: up(pr), ag: up(pr), ablative: n(pr) });

/** Предметы успешной манифестации. */
export function psyBodyItems(key, power, { pr = 0, compact = false } = {}) {
  if (key === "godkin") return [unnatural(power, "s", 4), unnatural(power, "t", 4), unnatural(power, "ag", 4),
    trait(power, "Regeneration / Регенерация (X)", 10, "В начале Хода тест T+0 → +10 Ран.")];
  if (key === "muscleMass") {
    const m = muscleNumbers(pr, compact);
    return [unnatural(power, "s", m.s), unnatural(power, "t", m.t), unnatural(power, "ag", m.ag),
      ...(m.ablative ? [trait(power, "Muscle Mass / Мышечная Масса: кокон", 0, `${m.ablative} аблативных Ран; голову не защищают.`,
        [{ key: "system.wounds.ablativeMax", value: m.ablative }])] : [])];
  }
  return [];
}

/** Правила, пока поддерживается (источник «psyBody»). */
export function psyBodyRules(actor) {
  const out = [];
  const rule = (id, label, effects) => out.push({ id: `psybody.${id}`, label, when: {}, effects });
  if (sustainedBody(actor, "godkin")) {
    rule("godkin", "Богорождённый", [
      { kind: "rollBonus", target: ["basedon:ws", "weapon:melee", "basedon:bs", "weapon:ranged"], value: 30, auto: true }]);
    rule("godkin.social", "Богорождённый: с другими Астартес", [{ kind: "rollBonus", target: "social", value: 60 }]);
  }
  if (sustainedBody(actor, "forceArmor")) rule("forcearmor", "Психосиловая Броня светится", [{ kind: "rollBonus", target: "skill:stealth", value: -20, auto: true }]);
  if ([...(actor?.items ?? [])].some(i => i.flags?.[NS]?.[BACKLASH_FLAG])) {
    rule("backlash", "Откат Приготовленного Разума", [{ kind: "rollBonus", target: ["basedon:wp", "basedon:int", "power"], value: -20, auto: true }]);
  }
  return out;
}

/** Богорождённый: «пытаться манифестировать только раз в 24 часа». Текст отказа. */
export function psyBodyGate(item, now = 0) {
  if (psyBodyOf(item) !== "godkin") return "";
  const at = item.flags?.[NS]?.[GODKIN_AT_FLAG];
  if (at == null || n(now) < n(at) || n(now) - n(at) >= DAY) return "";
  return `попытка — раз в 24 часа, осталось ${Math.ceil((DAY - (n(now) - n(at))) / 3600)} ч.`;
}

// ── Попадания ───────────────────────────────────────────────────────────────

/** AP от Психосиловой Брони: действует и против Warp Weapon. */
export const forceArmorAp = actor => eprOf(sustainedBody(actor, "forceArmor"));

/** Часть тела закрыта надетой бронёй, и попадание не в сочленение и не в глаз. */
export function armouredHit(actor, armorKey, hitLocation) {
  if (isJointLocation(hitLocation) || hitLocation === JOINT_NECK || /^Глаз/.test(String(hitLocation))) return false;
  return [...(actor?.items ?? [])].some(i => i.type === "armor" && i.system?.equipped && !i.system?.stored && n(i.system[armorKey]) > 0);
}

const daemonbloodLeft = actor => n(actor?.flags?.[NS]?.[DAEMONBLOOD_FLAG]);
/** Кровь Демонов: Daemonic (+½PR) по закрытым бронёй местам, пока цел её аблатив. */
export function daemonbloodTb(actor, armorKey, hitLocation) {
  if (!(daemonbloodLeft(actor) > 0) || !armouredHit(actor, armorKey, hitLocation)) return 0;
  const p = [...(actor?.items ?? [])].find(i => i.type === "psychicPower" && itemHasName(i, "Daemonblood"));
  return p ? up(p.system?.sustainedEpr ?? actor?.system?.psyker?.currentRating ?? actor?.system?.psyker?.rating) : 0;
}

/** Мышечная Масса: её T.b не защищает голову. */
export function muscleHeadTb(actor, armorKey) {
  if (armorKey !== "head") return 0;
  const p = sustainedBody(actor, "muscleMass");
  return p ? [...actor.items].filter(i => i.flags?.[NS]?.summonedBy?.sourceId === p.id && itemHasName(i, "Unnatural Toughness"))
    .reduce((s, i) => s + n(i.system?.rating), 0) : 0;
}

/** Сколько аблативных Ран не действует против этого попадания. */
export function ablativeHeldBack(actor, armorKey, hitLocation) {
  const pool = n(actor?.system?.wounds?.ablative);
  if (pool <= 0) return 0;
  let held = 0;
  const muscle = armorKey === "head" ? sustainedBody(actor, "muscleMass") : null;
  if (muscle && !muscle.flags?.[NS]?.[MUSCLE_COMPACT_FLAG]) held += eprOf(muscle);
  if (daemonbloodLeft(actor) > 0 && !armouredHit(actor, armorKey, hitLocation)) held += daemonbloodLeft(actor);
  return Math.min(pool, held);
}

// ── Приготовленный Разум ────────────────────────────────────────────────────

/** Сколько ОД зарезервировано под Ментальные действия. */
export const mentalApOf = actor => n(actor?.flags?.[NS]?.[MENTAL_AP_FLAG]);
/** Сколько ОД этому действию недоступно: физическое и атака ментальное ОД не тратят. */
export const apBarred = (actor, { physical, attack } = {}) => (physical === true || attack ? Math.min(mentalApOf(actor), n(actor?.system?.actionPoints?.value)) : 0);
