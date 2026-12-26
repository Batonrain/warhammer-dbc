// module/rules/psy-arms.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы-облики и вмешательства в судьбу (core.json, ПСИХОСИЛЫ) — чистая часть.
//  Обвязка Foundry — combat/psy-arms.mjs.
//
//  Оружие в руке, пока сила поддерживается (обычный предмет-оружие с меткой призыва,
//  rules/summoned-weapon.mjs): Фантомное и Белое Пламя, Электродуга, Верхом на Пламени,
//  Вихрь Клинков, телекинетические руки Точного Телекинеза. Мрачная Форма — щит и тень.
//  Точность, Сверхъестественное Чутьё — правила, пока поддерживаются (psyArmsRules).
//  Рок, Экспертиза, Непобедимый — судьба ЦЕЛИ: сила ищется по целям каста (psyFateOf).
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { summonFlagData, summonedBy } from "./summoned-weapon.mjs";
import { psyTimedActive } from "./psy-duration.mjs";
import { testOutcome } from "./roll-outcome.mjs";
import { harbingerPr } from "./actor-control.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;

/** Имя силы → ключ. Рок — только прорицательский (у Провидца аэльдари сила-тёзка другая). */
export const PSY_ARMS = {
  "Umbral Form": "umbralForm", "Phantom Flame": "phantomFlame", "White Flame": "whiteFlame", "Electric Arc": "electricArc",
  "Riding Flame": "ridingFlame", "Bladestorm": "bladestorm", "Precision Telekinesis": "tkHands", "Precision": "precision",
  "Preternatural Awareness": "awareness", "Doom": "doom", "Expertise": "expertise", "Invictus": "invictus"
};

export function psyArmOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_ARMS)) {
    if (itemHasName(item, name)) return key === "doom" && item.system?.discipline !== "divination" ? "" : key;
  }
  return "";
}

/** Поддерживаемая сила актора с этим ключом. */
export const sustainedArm = (actor, key) => [...(actor?.items ?? [])].find(i => i.system?.isSustained && psyArmOf(i) === key) ?? null;
const eprOf = item => n(item?.system?.sustainedEpr ?? item?.system?.sustainedDegree);

// ── Оружие ──────────────────────────────────────────────────────────────────

/** Флаг оружия: Характеристика теста атаки вместо WS/BS. */
export const ATTACK_CHAR_FLAG = "attackChar";
export const PSY_ARM_FLAG = "psyArm";
/** Джеты Верхом на Пламени заняты тягой: стрелять нельзя. */
export const JETS_BUSY_FLAG = "psyJetsBusy";

/** Характеристика атаки: оружие психосилы бьёт по W. */
export const attackCharOf = weapon => (weapon?.flags?.[NS]?.[ATTACK_CHAR_FLAG] === "wp" ? "wp" : "");
/** «WS вместо BS по выбору» (Хлыст Био-Пушки, стр. 332): берётся больший из двух. */
export const attackCharBest = weapon => weapon?.flags?.[NS]?.[ATTACK_CHAR_FLAG] === "best";
export const weaponArm = weapon => weapon?.flags?.[NS]?.[PSY_ARM_FLAG] ?? "";
/** Оружие психосил, которое не клинит (книга говорит прямо о Верхом на Пламени; лезвия тоже не механизм). */
export const armNeverJams = weapon => ["ridingFlame", "bladestorm"].includes(weaponArm(weapon));
/** Вихрь Клинков: «+5 и +0 для коротких и длинных очередей вместо обычных +0 и –10». */
export const armRofMods = weapon => (weaponArm(weapon) === "bladestorm" ? { semi: 5, full: 10 } : { semi: 0, full: 0 });
/** Вихрь Клинков: одиночные в рукопашной лезвий не тратят. */
export const bladesNotSpent = (weapon, rofMode, contacts) => weaponArm(weapon) === "bladestorm" && rofMode === "single" && n(contacts) > 0;

const weapon = (power, key, name, system, flags = {}) => ({
  name, type: "weapon", img: power.img || "icons/svg/fire.svg",
  system: { weight: 0, quantity: 1, availability: 0, equipped: true, stored: false, weaponType: "", ...system },
  flags: { [NS]: { ...summonFlagData({ sourceId: power.id, kind: key, psychic: true }), [PSY_ARM_FLAG]: key, ...flags } }
});
const melee = (grips, range, rest) => ({ weaponClass: "melee", grips, range, rof_single: 0, rof_semi: 0, rof_full: 0, magazineMax: 0, magazineCur: 0, ...rest });
const fire = { damageType: "energy", damageSubtype: "flame" };

/** Предметы, которые кладёт на псайкера успешная манифестация. */
export function psyArmItems(key, power, { pr = 0, tb = 0, wb = 0 } = {}) {
  switch (key) {
    case "phantomFlame": return [weapon(power, key, "Фантомное Пламя (рука)", melee("1р", 0, { ...fire, damage: `1d10+${pr}`, penetration: pr,
      weaponProps: [{ key: "flame" }, { key: "contained" }], special: "Безоружная атака рукой со сферой; пламя невидимо для не иммунных к телепатии." }))];
    case "whiteFlame": return [weapon(power, key, "Белое Пламя (рука)", melee("1р", 0, { ...fire, damage: `1d10+${2 * pr}`, penetration: pr,
      weaponProps: [{ key: "blinding", rating: 0 }, { key: "contained" }, { key: "flame", rating: "2d10" }, { key: "powerField" }], special: "Безоружная атака рукой со сгустком." }))];
    case "electricArc": return [weapon(power, key, "Электродуга", melee("2р", 0, { damageType: "energy", damageSubtype: "electrical", damage: `2d10+${2 * tb}`, penetration: pr,
      weaponProps: [{ key: "contained" }, { key: "haywire", rating: 0 }, { key: "powerField" }, { key: "shocking", rating: 0 }],
      special: `T против Shocking −${2 * pr}; Haywire +${Math.floor(pr / 3)}.` }), { psyArmPr: pr })];
    case "tkHands": return [weapon(power, key, "Телекинетические руки", melee("1р", 5 * pr, { damageType: "impact", damageSubtype: "crushing", damage: "1d5-3", penetration: 0,
      weaponProps: [{ key: "contained" }, { key: "unseen" }], special: "Безоружная атака телекинетической рукой: W вместо WS, W.b вместо S.b (прибавляется при ударе, как S.b)." }), { [ATTACK_CHAR_FLAG]: "wp" })];
    case "ridingFlame": return [
      { name: "Flyer / Летун (X)", type: "trait", img: "icons/svg/wing.svg", effects: [],
        system: { benefit: "Верхом на Пламени: летает на огненной тяге.", hasRating: true, rating: pr },
        flags: { [NS]: { ...summonFlagData({ sourceId: power.id, kind: key, psychic: true }), [PSY_ARM_FLAG]: key } } },
      ...["правая", "левая"].map(hand => weapon(power, key, `Огненный джет (${hand} рука)`, { weaponClass: "pistol", grips: "1р", range: 5 * pr,
        rof_single: 1, rof_semi: 2, rof_full: 4, ...fire, damage: `1d10+${2 * pr}`, penetration: 0, weaponProps: [{ key: "flame" }], magazineMax: 0, magazineCur: 0,
        special: "∞: не тратит боеприпасы, не клинит; W вместо BS." }, { [ATTACK_CHAR_FLAG]: "wp" }))];
    case "bladestorm": return [weapon(power, key, "Вихрь Клинков", { weaponClass: "pistol", grips: "", range: 5 * pr, rof_single: 1, rof_semi: 2, rof_full: pr,
      damageType: "rending", damageSubtype: "", damage: `1d10+${3 * pr}`, penetration: pr, weaponProps: [{ key: "independent" }],
      magazineMax: pr, magazineCur: pr, reload: "", special: "Магазин — лезвия: кончились — сила развеялась. W вместо BS." }, { [ATTACK_CHAR_FLAG]: "wp" })];
    case "umbralForm": return [{ name: "Umbral Form / Мрачная Форма", type: "forcefield", img: "icons/svg/holy-shield.svg", effects: [],
      system: { description: "Не перегружающийся чародейский сквозной щит.", shieldNature: "warp", shieldType: "penetrating", ratingMin: 1, ratingMax: umbralRating(pr),
        currentRating: umbralRating(pr), overloadThreshold: 0, equipped: true, status: "active", weight: 0 },
      flags: { [NS]: { ...summonFlagData({ sourceId: power.id, kind: key, psychic: true }) } } }];
    case "awareness": return [{ name: "Unnatural Perception (X) / Сверхъестественное Восприятие (X)", type: "trait", img: "icons/svg/eye.svg",
      system: { benefit: "+X к Бонусу Восприятия; +½X (окр.▼) Успехов на успешные тесты Восприятия.", hasRating: true, rating: pr, effects: { charBonusStat: "per", charBonusValue: pr } },
      effects: [{ name: "Сверхъестественное Чутьё", img: "icons/svg/eye.svg", transfer: true, system: { changes: [{ key: "system.characteristics.per.bonusFx", type: "add", value: pr, phase: "initial", priority: 0 }] } }],
      flags: { [NS]: { migratedEffect: true, ...summonFlagData({ sourceId: power.id, kind: key, psychic: true }) } } }];
    default: return [];
  }
}

/** «1-<20+5×PR> (макс. 1-80)». */
export const umbralRating = pr => Math.min(80, 20 + 5 * n(pr));
/** Штраф атакующим псайкера: −2 за лезвие. */
export const bladesPenalty = blades => (n(blades) > 0 ? -2 * n(blades) : 0);
/** Описание защиты для rules/attacked-mods.mjs. */
export const bladesAttackedMods = blades => ({ ranged: bladesPenalty(blades), melee: bladesPenalty(blades), calledDouble: false, label: `Вихрь Клинков (лезвий ${n(blades)})` });

/** Электродуга: поправка теста T против Shocking и броска Haywire. */
export const arcShockingMod = w => (weaponArm(w) === "electricArc" ? -2 * n(w.flags[NS].psyArmPr) : 0);
export const arcHaywireMod = w => (weaponArm(w) === "electricArc" ? Math.floor(n(w.flags[NS].psyArmPr) / 3) : 0);

/** Слит с тенью (Мрачная Форма): физических действий нет. */
export const mergedWithShadow = actor => [...(actor?.items ?? [])].some(i => summonedBy(i)?.kind === "umbralMerged");

/** Горение от Верхом на Пламени не потушить, пока сила поддерживается. */
export const unquenchable = actor => !!sustainedArm(actor, "ridingFlame");

// ── Огненные силы из сферы ──────────────────────────────────────────────────

/** Пиромантия с типом Открытое Пламя. */
export const isOpenFlamePower = item => item?.type === "psychicPower" && /Открытое Пламя/.test(`${item.system?.effect ?? ""}`)
  && item.system?.discipline === "pyromancy";

/** Свойства огненной силы, пока в руке сфера: Белое Пламя — Blinding (0) и Flame (2d10), Фантомное — Незримое. */
export function sphereProps(actor, item, props) {
  if (!isOpenFlamePower(item)) return props;
  let out = props;
  const set = (key, entry) => { out = [...out.filter(p => (p?.key ?? p) !== key), entry]; };
  if (sustainedArm(actor, "whiteFlame")) { set("blinding", { key: "blinding", rating: 0 }); set("flame", { key: "flame", rating: "2d10" }); }
  if (sustainedArm(actor, "phantomFlame")) set("unseen", { key: "unseen" });
  return out;
}

// ── Правила, пока поддерживается ────────────────────────────────────────────

/** Точность: на сколько меньше штраф Избирательной (и Размера) — 5×PR. */
export const precisionRelief = actor => 5 * eprOf(sustainedArm(actor, "precision"));

/** Источник правил «psyArms». */
export function psyArmsRules(actor) {
  const out = [];
  const rule = (id, label, when, effects) => out.push({ id: `psyarms.${id}`, label, when, effects });
  const relief = precisionRelief(actor);
  for (let k = 1; relief > 10 * (k - 1); k++) {
    rule(`precision.size${k}`, "Точность: штраф за малый Размер меньше", { targetSizeMax: -k },
      [{ kind: "rollBonus", target: "attack", value: Math.min(10, relief - 10 * (k - 1)), auto: true }]);
  }
  if (relief) for (const s of ["techUse", "security", "sleightOfHand"]) {
    rule(`precision.${s.toLowerCase()}`, "Точность: тонкая манипуляция мелкими деталями (не с Проблеском)", {}, [{ kind: "rollBonus", target: `skill:${s}`, value: relief }]);
  }
  const aware = sustainedArm(actor, "awareness");
  if (aware) rule("awareness", "Сверхъестественное Чутьё", {}, [{ kind: "rollBonus", target: "initiative", value: n(aware.system?.sustainedDegree), auto: true }]);
  if (sustainedArm(actor, "tkHands")) rule("tkhands", "Точный Телекинез: телекинетическими руками", {}, [{ kind: "grantFlag", target: "charSwap.wp.forWsS" }]);
  return out;
}

// ── Судьба цели ─────────────────────────────────────────────────────────────

/** Сила key, действующая на actor (он среди целей каста): { item, pr } или null. */
export function psyFateOf(actor, key) {
  const g = globalThis.game;
  if (!actor?.uuid || !g?.actors) return null;
  const ctx = { worldTime: g.time?.worldTime ?? 0, combat: g.combat ?? null };
  const seen = new Set(), casters = [...g.actors];
  for (const t of globalThis.canvas?.scene?.tokens ?? []) if (t.actor && !t.actorLink) casters.push(t.actor);
  let best = null;
  for (const c of casters) {
    if (!c?.uuid || seen.has(c.uuid)) continue;
    seen.add(c.uuid);
    for (const i of c.items ?? []) {
      if (psyArmOf(i) !== key || !(i.system?.isSustained || psyTimedActive(i, ctx))) continue;
      if (!(i.flags?.[NS]?.psyTargets ?? []).includes(actor.uuid) && i.system?.sustainedTargetUuid !== actor.uuid) continue;
      if (!best || eprOf(i) > best.pr) best = { item: i, pr: eprOf(i) };
    }
  }
  return best;
}

const AVOID_SKILLS = ["dodge", "parry"];
const LORE_GROUPS = ["commonLore", "scholasticLore", "forbiddenLore"];
/** Тест Избегания в контексте теста. */
export const isAvoidTest = ctx => AVOID_SKILLS.includes(ctx?.skill);
export const isLoreTest = ctx => LORE_GROUPS.includes(ctx?.group) || LORE_GROUPS.includes(ctx?.skill) || /lore/i.test(String(ctx?.group ?? ctx?.skill ?? ""));

/**
 * Рок на Избегание: «не более PR Успехов — Провал, больше — только 1 Успех».
 * Экспертиза на прочие тесты: «не более PR Успехов — как PR, Провал — как 1 Успех».
 * @returns {{success:boolean, deg:number, label:string}}
 */
export function fateOutcome({ success, deg }, { doom = null, expertise = null } = {}) {
  if (doom && success) return deg <= doom.pr ? { success: false, deg: 1, label: `Рок: Успехов не больше ${doom.pr} — Провал` } : { success: true, deg: 1, label: "Рок: засчитан 1 Успех" };
  if (expertise && !success) return { success: true, deg: 1, label: "Экспертиза: Провал считается как 1 Успех" };
  if (expertise && deg < expertise.pr) return { success: true, deg: expertise.pr, label: `Экспертиза: ${expertise.pr} Успехов` };
  return { success, deg, label: "" };
}

/** Предвестник (rules/actor-control.mjs): любой бросок — Успех с PR Успехов. null — не под ним. */
export function harbingerFate(actor) {
  const pr = harbingerPr(actor);
  return pr ? { success: true, deg: pr, label: `Предвестник: ${pr} Успехов` } : null;
}

/** Тест Избегания цели Рока. */
export const avoidFate = (actor, o) => harbingerFate(actor) ?? fateOutcome(o, { doom: psyFateOf(actor, "doom") });
/** Прочие тесты цели Экспертизы (Lore не считается). */
export const otherFate = (actor, o, ctx = {}) => harbingerFate(actor) ?? (isAvoidTest(ctx) ? avoidFate(actor, o)
  : isLoreTest(ctx) ? fateOutcome(o) : fateOutcome(o, { expertise: psyFateOf(actor, "expertise") }));
/** testOutcome теста Избегания с учётом Рока. */
export const avoidOutcome = (actor, rv, threshold) => avoidFate(actor, testOutcome(rv, threshold));

// ── Непобедимый ─────────────────────────────────────────────────────────────

const LOCATIONS = { "Голова": "head", "Торс": "body", "П. Рука": "rightArm", "Л. Рука": "leftArm", "П. Нога": "rightLeg", "Л. Нога": "leftLeg" };
/** Части тела, защищённые силовой бронёй (кроме той, куда попали). */
export function powerArmouredLocations(actor, except = "") {
  const suits = [...(actor?.items ?? [])].filter(i => i.type === "armor" && i.system?.equipped && i.system?.armorType === "power");
  return Object.entries(LOCATIONS).filter(([label, key]) => label !== except && suits.some(s => n(s.system[key]) > 0)).map(([label]) => label);
}
