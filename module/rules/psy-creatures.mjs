// module/rules/psy-creatures.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы, призывающие существо, — чистая часть. Foundry — combat/psy-creatures.mjs.
//   • Лесной Дух и Великий Дух (Мировой Певец): копия из Бестиария с аспектом;
//   • Призрачный Олень, Живущие Внизу, Истинная Иллюзия: профиль по формуле силы.
//  На акторе-призыве — flags.psyCreature { key, itemUuid, casterUuid, pr, aspect };
//  на силе — flags.psyCreatures [uuid…]: сколько живых держит поддержание.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;

export const PSY_CREATURES = Object.freeze({
  "Forest Spirit": "forestSpirit", "The Great Spirit": "greatSpirit", "Phantom Stag": "stag",
  "Those Who Live Below": "tentacles", "True Illusion": "illusion"
});
export function psyCreatureOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_CREATURES)) if (itemHasName(item, name)) return key;
  return "";
}
/** Профиль из Бестиария. */
export const CREATURE_BESTIARY = Object.freeze({ forestSpirit: "Лесной Дух", greatSpirit: "Древолюд" });

export const CREATURE_FLAG = "psyCreature";
export const CREATURE_LIST_FLAG = "psyCreatures";
export const creatureData = actor => actor?.flags?.[NS]?.[CREATURE_FLAG] ?? null;
export const creatureList = power => (Array.isArray(power?.flags?.[NS]?.[CREATURE_LIST_FLAG]) ? power.flags[NS][CREATURE_LIST_FLAG] : []);

/** Сколько существ силы держат одновременно: Лесных Духов — до бPR, прочих призывов — один. */
export const creatureLimit = (key, caster) => (key === "forestSpirit" ? Math.max(1, n(caster?.system?.psyker?.rating)) : 1);
/** «Поддержание каждой психосилы идёт отдельно»: добавка к цене за духов сверх первого. */
export function creatureSustainExtra(actor) {
  let sum = 0;
  for (const i of actor?.items ?? []) {
    if (!i.system?.isSustained || psyCreatureOf(i) !== "forestSpirit") continue;
    sum += Math.max(0, creatureList(i).length - 1) * (i.system.sustainCost ?? 1);
  }
  return sum;
}

// ── Аспекты древесных духов ─────────────────────────────────────────────────

export const ASPECTS = Object.freeze({ birch: "Аспект Берёзы", oak: "Аспект Дуба", willow: "Аспект Ивы" });
export const ASPECT_NUMBERS = Object.freeze({
  forestSpirit: { claws: [1, 3], crippling: 3, ap: 2, over: 1, wounds: 26, spd: 5, willowAp: 2, grab: 20 },
  greatSpirit: { claws: [2, 4], crippling: 4, ap: 3, over: 3, wounds: 100, spd: 7, willowAp: 3, grab: 30 }
});
const AP_KEYS = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];
const apChanges = value => AP_KEYS.map(k => ({ key: `system.armorBonus.${k}`, value }));

/** Черта с эффектами (та же форма, что у вливаний psy-body). */
const trait = (name, benefit, changes = [], { rating = 0, flags = {} } = {}) => ({
  name, type: "trait", img: "icons/svg/aura.svg",
  system: { benefit, hasRating: rating > 0, rating },
  effects: changes.length ? [{ name, img: "icons/svg/aura.svg", transfer: true, system: { changes: changes.map(c => ({ type: "add", priority: 0, phase: "initial", ...c })) } }] : [],
  flags: { [NS]: { migratedEffect: true, ...flags } }
});
const isWeapon = (i, name) => i.type === "weapon" && itemHasName(i, name);

/**
 * Аспект на данных копии из Бестиария (правит на месте).
 * @returns {string[]} Таланты, которые аспект добавляет (по английскому имени)
 */
export function applyAspect(data, key, aspect) {
  const num = ASPECT_NUMBERS[key];
  if (!num || !ASPECTS[aspect]) return [];
  data.items ??= [];
  if (aspect === "birch") {
    for (const w of data.items) {
      if (!isWeapon(w, "Fists")) continue;
      w.name = "Claws / Когти";
      Object.assign(w.system, { rangeMin: num.claws[0], range: num.claws[1], meleeCategory: "Когти", meleeSubtype: "",
        weaponProps: [...(w.system.weaponProps ?? []).filter(p => p.key !== "crunch"), { key: "crippling", rating: num.crippling }, { key: "tearing" }] });
    }
    data.items.push(trait("Birch Aspect / Аспект Берёзы", `Когти Rng ${num.claws.join("–")}, Crippling (${num.crippling}), Tearing; Lightning Attack.`));
    return ["Lightning Attack"];
  }
  if (aspect === "oak") {
    const ch = data.system.characteristics;
    for (const k of ["bs", "ag"]) Object.assign(ch[k], { base: n(ch[k].base) - 10 });
    data.system.wounds = { ...data.system.wounds, max: num.wounds, value: num.wounds };
    const zones = Object.fromEntries(AP_KEYS.map(k => [k, num.ap]));
    data.items.push(
      trait("Oak Aspect / Аспект Дуба", `AP +${num.ap}, Сверхброня ${num.over}, Раны ${num.wounds}, SPD −${num.spd}, BS и A −10.`, [{ key: "system.movement.spdBonus", value: -num.spd }]),
      { name: "Oak Bark / Дубовая Кора", type: "armor", img: "icons/svg/shield.svg",
        system: { ...zones, equipped: true, weight: 0, apSecond: { head: num.over, body: num.over, arms: num.over, legs: num.over, kind: "super" } } });
    return [];
  }
  data.items = data.items.filter(i => !isWeapon(i, "Fists"));
  for (const w of data.items) if (isWeapon(w, "Root Whip") && !itemHasName(w, "Root Whip (Mighty)")) Object.assign(w.system, { rangeMin: 0, range: 15 });
  data.items.push(trait("Willow Aspect / Аспект Ивы", `AP −${num.willowAp}; +${num.grab} на обезоруживание и Захват, A вместо S в Захвате.`, apChanges(-num.willowAp)));
  return ["Disarm", "Dexterous Fighter", "Eldanesh Technique"];
}

const willowOf = actor => {
  const c = creatureData(actor);
  return c?.aspect === "willow" ? n(ASPECT_NUMBERS[c.key]?.grab) : 0;
};
/** +20/+30 Ивы к обезоруживанию и Захвату (0 — нет аспекта). */
export const willowBonus = willowOf;

// ── Профили по формуле ──────────────────────────────────────────────────────

/** Трейты Призрачного Оленя: [имя в паке, рейтинг (null — PR)]. */
export const STAG_TRAITS = Object.freeze([
  ["Amphibious", 0], ["Amorphous", 0], ["Burrower", null], ["Crawler", 0], ["Digitigrade", 3], ["Flyer", 12],
  ["Multiple Arms", 2], ["Natural Armour", 6], ["Deadly Natural Weapons", 4], ["Quadruped", 1]
]);
/** «За 3 Успеха — один трейт». */
export const stagPicks = deg => Math.min(STAG_TRAITS.length, Math.max(0, Math.floor(n(deg) / 3)));
export const illusionMaxSize = pr => Math.max(0, Math.floor(n(pr) / 3));
export const tentacleCount = pr => Math.max(1, Math.ceil(n(pr) / 2));

const chars = map => Object.fromEntries(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"].map(k => [k, { base: Math.max(0, n(map[k] ?? map.rest)) }]));
const total = (actor, k) => n(actor?.system?.characteristics?.[k]?.total);
const bonus = (actor, k) => n(actor?.system?.characteristics?.[k]?.bonus);
const actorData = (name, system, items) => ({ name, type: "character", img: "icons/svg/aura.svg", system: { bodyType: "other", ...system }, items });
const melee = (name, system) => ({ name, type: "weapon", img: "icons/svg/sword.svg",
  system: { weaponClass: "melee", weaponType: "Естественное", equipped: true, stored: false, weight: 0, quantity: 1, rangeMin: 0, ...system } });

/**
 * Данные актора по формуле силы.
 * @returns {{ data: object, pack: Array<[string, number, number?]> }} pack — Трейты из пака: имя, рейтинг, второй рейтинг
 */
export function formulaCreature(key, caster, { pr = 0, picks = [], name = "", size = 0 } = {}) {
  const W = total(caster, "wp"), half = Math.ceil(pr / 2);
  if (key === "stag") {
    const P = total(caster, "per"), sb = Math.floor(P / 10), add = pr - sb;
    return {
      data: actorData("Призрачный Олень", { characteristics: chars({ ws: W, bs: W, s: P, t: P, ag: P, rest: 10 }), wounds: { value: 10 + 2 * pr, max: 10 + 2 * pr } },
        [melee("Удар Фантома", { range: 1, damage: `1d10${add ? (add > 0 ? `+${add}` : `${add}`) : ""}`, damageType: "energy", penetration: 4, weaponProps: [{ key: "tearing" }], meleeCategory: "",
          notes: `Книга: 1d10+PR (${pr}) E; S.b ${sb} добавляет сам лист.` })]),
      pack: STAG_TRAITS.filter(([t]) => picks.includes(t)).map(([t, r]) => [t, r ?? pr])
    };
  }
  if (key === "tentacles") return {
    data: actorData("Щупальце-корень", {
      characteristics: chars({ ws: W, s: W, rest: 10 }), wounds: { value: pr, max: pr },
      skills: { athletics: { rank: "veteran" }, parry: { rank: "trained" } }
    }, [
      melee("Корневое Щупальце", { range: 10, damage: "1d5", damageType: "impact", damageSubtype: "crushing", penetration: 0, weaponProps: [{ key: "reinforced" }], meleeCategory: "Кулаки", notes: "Этим оружием щупальце берёт в Захват." }),
      trait("Unnatural Strength / Сверхъестественная Сила", `+${half} к S.b.`, [{ key: "system.characteristics.s.bonusFx", value: half }], { rating: half }),
      trait("Корневая Плоть", `Поглощение ${pr} (T.b); Реакций на физическое Избегание — без ограничения; +${3 * pr} ко всем тестам.`,
        [{ key: "system.characteristics.t.bonusFx", value: pr - 1 }, { key: "system.reactions.defenseMax", value: 20 }])
    ]),
    pack: []
  };
  return {
    data: actorData(name || "Истинная Иллюзия", {
      characteristics: chars({ rest: W }), wounds: { value: 1, max: 1 },
      skills: Object.fromEntries(Object.keys(SKILLS_DEF).map(k => [k, { rank: "knows" }]))
    }, [
      ...(size ? [trait(`Size (${size}) / Размер (${size})`, `Размер ${size}.`, [{ key: "system.sizeMod", value: size }], { rating: size })] : []),
      trait("Телекинетическая Оболочка", `AP ${pr}, T.b = W.b псайкера (${bonus(caster, "wp")}); непоглощённый урон разрушает иллюзию.`, apChanges(pr))
    ]),
    pack: [["Daemonic Armament", 0, Math.floor(pr / 2)]]
  };
}

// ── Правила и захват ────────────────────────────────────────────────────────

/** Правила существ (источник «psyCreatures»). */
export function psyCreatureRules(actor) {
  const c = creatureData(actor), out = [];
  if (c?.key === "tentacles" && n(c.pr)) out.push({ id: "psycreature.tentacle", label: "Живущие Внизу (+3×PR)", when: {},
    effects: [{ kind: "rollBonus", target: "all", value: 3 * n(c.pr), auto: true }] });
  const items = [...(actor?.items ?? [])].filter(i => i.type === "trait");
  if (items.some(i => itemHasName(i, "Wood Spirit") || itemHasName(i, "Great Spirit"))) {
    const label = "В живом лесу";
    out.push({ id: "psycreature.forest", label, when: {}, effects: [
      { kind: "rollBonus", target: "skill:stealth", value: 60, label },
      { kind: "rollMode", target: ["skill:awareness", "skill:stealth"], mode: "keepBest", rolls: 2, label }] });
  }
  return out;
}

/** Сколько Раундов щупальце держит нынешнюю цель. */
export const HOLD_FLAG = "psyHoldRounds";
export const heldRounds = actor => (creatureData(actor)?.key === "tentacles" ? n(actor?.flags?.[NS]?.[HOLD_FLAG]) : 0);
/** +бPR псайкера к урону Заломить за каждый Раунд удержания. */
export const holdDamage = actor => heldRounds(actor) * n(creatureData(actor)?.basePr);

/** Ближайший враг в пределах reach, которого ещё никто из щупалец не держит. list: [{ actor, distance, enemy, held }] */
export function nearestPrey(list, reach = 10) {
  return (list ?? []).filter(x => x.enemy && !x.held && n(x.distance) <= reach).sort((a, b) => a.distance - b.distance)[0] ?? null;
}
