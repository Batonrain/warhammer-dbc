// module/rules/psy-variant-apply.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ЧТО ВЫБРАННЫЙ ВАРИАНТ ДЕЛАЕТ С ЛИСТОМ — пять психосил с окном выбора при
//  касте (6-core, решение Сергея 29.11; окно — UI, rules/psy-variant-specs.mjs
//  и apps/psy-variant-choice.mjs). Чистая часть; обвязка Foundry —
//  combat/psy-variant-apply.mjs.
//
//  Всё выданное — предметы с меткой призыва (rules/summoned-weapon.mjs,
//  kind "psyVariant"): сила развеялась или истёк её срок — предметы уходят
//  сами (orphanedSummons). Повторная манифестация или «✎ сменить» на листе —
//  прежние предметы снимаются, новые кладутся заново.
//
//  Книга (core):
//   • Био-Пушка (стр. 332) — оружие-пистолет одного из четырёх профилей;
//     из торса/головы — Independent, из торса ещё +1d10 Dmg и Recharge.
//   • Лепка Плоти (стр. 332) — один Трейт; «(3/+2)»: нет Трейта — 3, есть — +2.
//   • Живой Панцирь (стр. 332) — 2 AP за Успех на голову/торс/руки/ноги или
//     +1 ко всем выращенным; не складывается с носимой бронёй (броня листа
//     и так берёт больший AP на локации), Conductive.
//   • Мантия Демон-Принца (стр. 308) — два набора из трёх; «постоянные»
//     Daemonic/Fear/Warp Instability уже лежат в Конструкторе самой силы.
//   • Веретено Судьбы (стр. 348) — +20 к W, T и ещё одной Характеристике.
//
//  Как ложится «(+X)» на уже имеющийся Трейт: Черты, чьё число идёт
//  эффектом в общий складываемый канал (Natural Armour — AP, Unnatural X —
//  бонус Характеристики), выдаются второй копией с рейтингом X — каналы
//  складываются сами. Остальные рейтинги читаются по имени Трейта (обычно
//  берётся больший), поэтому копия получает ИТОГ: прежний рейтинг + X.
//  Multiple Arms — рейтинг уже полное число рук: прежнее (или 2) + 2.
// ════════════════════════════════════════════════════════════════════════════

import { summonFlagData, summonedBy } from "./summoned-weapon.mjs";
import { bioCannonProfiles, carapaceAp } from "./psy-variant-specs.mjs";
import { ATTACK_CHAR_FLAG } from "./psy-arms.mjs";
import { PSY_TIMED_FLAG, psyTimedActive } from "./psy-duration.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;
const arr = v => (Array.isArray(v) ? v : (v ? [v] : []));

/** Метка призыва у всего, что кладёт вариант. */
export const PSY_VARIANT_SUMMON = "psyVariant";

/**
 * Трейты компендиума warhammer-dbc.traits.
 *  base — рейтинг, если Трейта нет («ab» — A.b персонажа); plus — прибавка, если есть;
 *  mode — "channel": число эффектом в складываемый канал (копия с рейтингом plus),
 *         "arms":    Multiple Arms, рейтинг — полное число рук;
 *         иначе      копия с итогом «прежний + plus».
 *  noAttack — снять с копии интегральную атаку (когти Мантии выдаются своим оружием).
 */
export const VARIANT_TRAITS = Object.freeze({
  amphibious:           { id: "AE4vEU0dsm1gU2UA", name: "Amphibious" },
  amorphous:            { id: "VhKtLT6d0Ar2js73", name: "Amorphous" },
  burrower:             { id: "AtusicBXFwcncAmM", name: "Burrower" },
  crawler:              { id: "3IUpInrP6u5gL52W", name: "Crawler" },
  digitigrade:          { id: "fhVhZ7K5XS77irv9", name: "Digitigrade" },
  flyer:                { id: "6PG9FuSMS13O6Ou8", name: "Flyer" },
  multipleArms:         { id: "b2B8zxbhoK961wEf", name: "Multiple Arms", mode: "arms" },
  naturalArmour:        { id: "bvO8S59a6fOSBXcK", name: "Natural Armour", mode: "channel" },
  deadlyNaturalWeapons: { id: "izr4BASd4MVkw3Cm", name: "Deadly Natural Weapons" },
  quadruped:            { id: "31D26GZsnxBNJO5n", name: "Quadruped" },
  regeneration:         { id: "6cf11ucGdzYt6ndt", name: "Regeneration" },
  sturdy:               { id: "ZPrppKroO0nNHfMf", name: "Sturdy" },
  stuffOfNightmares:    { id: "njhMytZB06EWtsQA", name: "Stuff of Nightmares" },
  unnaturalT:           { id: "jY9DymS8AVjRrTsp", name: "Unnatural Toughness", mode: "channel" },
  unnaturalS:           { id: "rSU3EzCeVbGZU8mv", name: "Unnatural Strength", mode: "channel" },
  darkSight:            { id: "MlSi5w3BAFj20nYV", name: "Dark Sight" },
  toxic:                { id: "MSb7CEndj6xoMwzm", name: "Toxic" },
  unnaturalSenses:      { id: "7x1jLzfRKXuA0vew", name: "Unnatural Senses" },
  warpWeapon:           { id: "17kjHMse8uAUQwgp", name: "Warp Weapon" }
});

/** Лепка Плоти: «(база/+прибавка)»; без рейтинга — null. */
const FLESH_RATING = {
  burrower: [3, 2], digitigrade: [3, 2], flyer: ["ab", 2], multipleArms: [null, 2],
  naturalArmour: [2, 1], deadlyNaturalWeapons: [2, 1], quadruped: [1, 1]
};
/** Мантия: «(+X)» — прибавка к имеющемуся (без Трейта — X); «(X)» — ровно X, с имеющимся — больший. */
const MANTLE_PLUS = { naturalArmour: 3, regeneration: 4, unnaturalT: 2, multipleArms: 2, unnaturalS: 3 };
const MANTLE_FIXED = { digitigrade: 3, flyer: "ab", quadruped: 2, toxic: 2, unnaturalSenses: 5, deadlyNaturalWeapons: 2 };

const englishName = name => String(name ?? "").split("/")[0].replace(/\(.*$/, "").trim().toLowerCase();

/**
 * Больший рейтинг Трейта у актора — НЕ считая выданного вариантом этой же силы
 * (иначе повторный выбор складывал бы сам с собой).
 * @returns {number|null} null — Трейта нет
 */
export function ownTraitRating(actor, key, powerId = "") {
  const def = VARIANT_TRAITS[key];
  if (!def) return null;
  let best = null;
  for (const i of [...(actor?.items ?? [])]) {
    if (i?.type !== "trait" || englishName(i.name) !== def.name.toLowerCase()) continue;
    const s = summonedBy(i);
    if (s?.kind === PSY_VARIANT_SUMMON && s.sourceId === String(powerId)) continue;
    best = Math.max(best ?? 0, n(i.system?.rating));
  }
  return best;
}

/** Рейтинг копии по правилу «(база/+прибавка)». null — Трейт без рейтинга. */
export function grantRating(key, [base, plus], has, { ab = 0 } = {}) {
  const def = VARIANT_TRAITS[key];
  if (plus == null && base == null) return null;
  const b = base === "ab" ? n(ab) : base;
  if (plus === "max") return has == null ? b : Math.max(n(has), n(b));
  if (def?.mode === "arms") return Math.max(2, n(has)) + n(plus);
  if (has == null) return b ?? n(plus);
  return def?.mode === "channel" ? n(plus) : n(has) + n(plus);
}

/**
 * Какие Трейты выдать: [{key, id, rating, noAttack}].
 * @param {(key:string) => number|null} hasOf  рейтинг уже имеющегося Трейта (ownTraitRating)
 */
export function variantTraitPlan(kind, picks, { ab = 0, hasOf = () => null } = {}) {
  const p = picks ?? {};
  const out = [];
  const add = (key, rule, extra = {}) => {
    const def = VARIANT_TRAITS[key];
    if (!def) return;
    out.push({ key, id: def.id, rating: rule ? grantRating(key, rule, hasOf(key), { ab }) : null, ...extra });
  };
  if (kind === "fleshMould" && p.mode === "trait" && p.trait) add(p.trait, FLESH_RATING[p.trait]);
  if (kind === "daemonMantle") {
    const sets = arr(p.sets);
    const mantle = key => (MANTLE_PLUS[key] != null ? [MANTLE_PLUS[key], MANTLE_PLUS[key]]
      : MANTLE_FIXED[key] != null ? [MANTLE_FIXED[key], "max"] : null);
    if (sets.includes("fortitude")) for (const k of arr(p.fortitude)) add(k, mantle(k));
    if (sets.includes("beast")) for (const k of arr(p.beast)) add(k, mantle(k));
    if (sets.includes("predator")) {
      add("deadlyNaturalWeapons", mantle("deadlyNaturalWeapons"), { noAttack: true });
      add("unnaturalS", mantle("unnaturalS"));
      add("warpWeapon", null);
    }
  }
  return out;
}

/**
 * Данные копии Трейта из компендиума: рейтинг, метка призыва. Эффекты-числа,
 * равные прежнему рейтингу (Natural Armour, Unnatural X), пересчитываются на новый.
 */
export function variantTraitData(src, { rating = null, power, noAttack = false } = {}) {
  const data = structuredClone(src);
  delete data._id;
  const old = n(data.system?.rating);
  if (rating != null) {
    data.system = { ...(data.system ?? {}), rating };
    data.effects = (data.effects ?? []).map(e => {
      const sys = e.system ?? {};
      const fix = c => (n(c?.value) === old && old ? { ...c, value: rating } : c);
      return { ...e, ...(e.changes ? { changes: e.changes.map(fix) } : {}), system: { ...sys, ...(sys.changes ? { changes: sys.changes.map(fix) } : {}) } };
    });
    const fx = data.system.effects;
    if (fx?.charBonusValue === old && old) data.system.effects = { ...fx, charBonusValue: rating };
    if (fx?.armourAll === old && old) data.system.effects = { ...data.system.effects, armourAll: rating };
  }
  const nsFlags = { ...(data.flags?.[NS] ?? {}) };
  if (noAttack && Array.isArray(nsFlags.mechanics)) {
    nsFlags.mechanics = nsFlags.mechanics
      .map(g => ({ ...g, entries: (g.entries ?? []).filter(e => e.kind !== "integralAttack") }))
      .filter(g => g.entries.length);
  }
  data.flags = { ...(data.flags ?? {}), [NS]: { ...nsFlags, ...summonFlagData({ sourceId: power?.id ?? "", kind: PSY_VARIANT_SUMMON, psychic: true }) } };
  return data;
}

const summon = power => summonFlagData({ sourceId: power?.id ?? "", kind: PSY_VARIANT_SUMMON, psychic: true });
const prop = (key, rating) => (rating == null ? { key } : { key, rating });

/** Био-Пушка: оружие-пистолет выбранного профиля и части тела (стр. 332). */
export function bioCannonWeapon(power, picks, pr) {
  const p = Math.max(0, n(pr));
  const key = picks?.profile, part = picks?.part || "arm";
  const prof = bioCannonProfiles(p).find(o => o.key === key);
  if (!prof) return null;
  const base = {
    needle: { range: 5 * p, rof: [1, 3, 6], dice: 1, bonus: p, type: "rending", pen: p, props: [prop("crippling", 2), prop("scatter")] },
    acid:   { range: 2.5 * p, rof: [1, 0, 0], dice: 1, bonus: 2 * p, type: "chemical", pen: p, props: [prop("corrosive", 2), prop("spray")] },
    lance:  { range: 10 * p, rof: [1, 0, 0], dice: 1, bonus: 2 * p, type: "rending", pen: 2 * p, props: [prop("accurate"), prop("piercing")] },
    whip:   { range: 5 * p, rof: [1, 0, 0], dice: 1, bonus: 2 * p, type: "rending", pen: p, props: [prop("precise"), prop("tearing")] }
  }[key];
  const props = [...base.props];
  if (part !== "arm") props.push(prop("independent"));
  if (part === "torso") props.push(prop("recharge"));
  const dice = base.dice + (part === "torso" ? 1 : 0);
  const partLabel = { arm: "рука", torso: "торс", head: "голова" }[part] ?? part;
  const notes = ["∞: живое оружие, боеприпасы не тратит."];
  if (part === "arm") notes.push("Ладонь и предплечье непригодны для других задач.");
  if (part === "head") notes.push("Пока растёт из головы — говорить нельзя.");
  if (key === "whip") notes.push("WS вместо BS по выбору (берётся больший); попадание — Контакт Плоти; в рукопашной — Flexible.");
  return {
    name: `Био-Пушка: ${prof.label} (${partLabel})`, type: "weapon", img: power?.img || "icons/svg/acid.svg",
    system: {
      weaponClass: "pistol", weaponType: "", grips: part === "arm" ? "1р" : "", range: base.range,
      rof_single: base.rof[0], rof_semi: base.rof[1], rof_full: base.rof[2],
      damage: `${dice}d10+${base.bonus}`, damageType: base.type, damageSubtype: "", penetration: base.pen,
      weaponProps: props, magazineMax: 0, magazineCur: 0, reload: "",
      special: notes.join(" "), weight: 0, quantity: 1, availability: 0, equipped: true, stored: false
    },
    flags: { [NS]: { ...summon(power), ...(key === "whip" ? { [ATTACK_CHAR_FLAG]: "best" } : {}) } }
  };
}

/** Мантия, Хищнические Дары: демонические когти — профиль Когтей Deadly Natural Weapons (2) и выбранное свойство. */
export function mantleClawsWeapon(power, claws) {
  const props = [prop("reinforced")];
  const extra = { crippling: prop("crippling", 3), felling: prop("felling", 3), flame: prop("flame"), flexible: prop("flexible"),
    tearing: prop("tearing"), toxic: prop("toxic", 2), tainted: prop("tainted") }[claws];
  if (extra) props.push(extra);
  return {
    name: "Демонические когти (Мантия Демон-Принца)", type: "weapon", img: power?.img || "icons/svg/claw.svg",
    system: {
      weaponClass: "melee", weaponType: "primitive", grips: "1р", range: 1, rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "1d10+2", damageType: "rending", damageSubtype: "", penetration: 2, balance: 0,
      weaponProps: props, magazineMax: 0, magazineCur: 0,
      special: "Deadly Natural Weapons (2): когти. Warp Weapon — Трейтом Мантии.", weight: 0, quantity: 1, availability: 0, equipped: true, stored: false
    },
    flags: { [NS]: summon(power) }
  };
}

const LOC_KEYS = { head: ["head"], body: ["body"], arms: ["leftArm", "rightArm"], legs: ["leftLeg", "rightLeg"] };

/** Живой Панцирь: «броня» с AP по выращенным локациям, Conductive (стр. 332). */
export function carapaceArmour(power, points) {
  const ap = carapaceAp(points);
  const system = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  for (const [g, locs] of Object.entries(LOC_KEYS)) for (const l of locs) system[l] = ap[g] ?? 0;
  if (!Object.values(system).some(v => v > 0)) return null;
  return {
    name: "Живой Панцирь", type: "armor", img: power?.img || "icons/svg/shield.svg",
    system: { ...system, armorType: "simple", equipped: true, stored: false, weight: 0, availability: 0,
      properties: ["conductive"], description: "Хитин, костяные пластины, роговая чешуя. С носимой бронёй не складывается: на каждой локации берётся больший AP." },
    flags: { [NS]: summon(power) }
  };
}

/** Веретено Судьбы: +20 к W, T и выбранной Характеристике (стр. 348). */
export const FATE_LOOM_BONUS = 20;
export function fateLoomTrait(power, char) {
  const chars = ["wp", "t", ...(char && !["wp", "t"].includes(char) ? [char] : [])];
  const changes = chars.map(c => ({ key: `system.characteristics.${c}.totalFx`, type: "add", value: FATE_LOOM_BONUS, phase: "initial", priority: 0 }));
  const label = { wp: "W", t: "T", ws: "WS", bs: "BS", s: "S", ag: "A", per: "P", int: "Int", fel: "Fel", a: "A", p: "P" };
  return {
    name: `Веретено Судьбы: +${FATE_LOOM_BONUS} к ${chars.map(c => label[c] ?? c).join(", ")}`, type: "trait", img: power?.img || "icons/svg/clockwork.svg",
    system: { benefit: "Судьба работает на колдуна, пока действует Веретено Судьбы.", hasRating: false, rating: 0,
      effects: { charValueBonuses: chars.map(stat => ({ stat, value: FATE_LOOM_BONUS })) } },
    effects: [{ name: "Веретено Судьбы", img: power?.img || "icons/svg/clockwork.svg", transfer: true, system: { changes } }],
    flags: { [NS]: { migratedEffect: true, ...summon(power) } }
  };
}

/** Ключ Характеристики окна → ключ листа (в окне «a» — Ловкость, «p» — Восприятие). */
export const FATE_CHAR_KEY = Object.freeze({ ws: "ws", bs: "bs", s: "s", a: "ag", p: "per", int: "int", fel: "fel" });

/** Предметы, не требующие компендиума (оружие, броня, +20). */
export function variantDirectItems(kind, power, picks, { pr = 0 } = {}) {
  const p = picks ?? {};
  if (kind === "bioCannon") return [bioCannonWeapon(power, p, pr)].filter(Boolean);
  if (kind === "livingCarapace") return [carapaceArmour(power, p.points)].filter(Boolean);
  if (kind === "fateLoom") return [fateLoomTrait(power, FATE_CHAR_KEY[p.char] ?? "")];
  if (kind === "daemonMantle" && arr(p.sets).includes("predator")) return [mantleClawsWeapon(power, p.claws)];
  return [];
}

/**
 * Сила действует: поддерживается или идёт её срок (Мантия, Веретено — «Длительное»).
 * ctx ({worldTime, combat}) — проверить и сам срок: метка, которую ещё не сняли
 * (бой удалён до конца срока), силу не держит.
 */
export function psyVariantActive(power, ctx = null) {
  if (power?.system?.isSustained) return true;
  if (!power?.flags?.[NS]?.[PSY_TIMED_FLAG]) return false;
  return ctx ? psyTimedActive(power, ctx) : true;
}

/** Веретено Судьбы: «Длительное (1d5+PR Раундов)» — разбор сроков кубики не берёт, срок бросается при касте. */
export const fateLoomRounds = (d5, pr) => Math.max(1, n(d5) + Math.max(0, n(pr)));

/**
 * Правка силы сняла её метку срока (updateItem). Foundry v13 шлёт «-=psyTimed», v14 —
 * ключ psyTimed с ForcedDeletion; надёжно одно: ключ тронут, а метки после правки нет.
 */
export function psyTimedRemoved(item, changes) {
  const fl = changes?.flags?.[NS];
  if (item?.type !== "psychicPower" || !fl || typeof fl !== "object") return false;
  return ("psyTimed" in fl || "-=psyTimed" in fl) && !item.flags?.[NS]?.[PSY_TIMED_FLAG];
}

/** Силы с «Поддержание: Свободное действие» — успешный каст сразу их поддерживает. */
export const SUSTAINED_VARIANTS = Object.freeze(["bioCannon", "fleshMould", "livingCarapace"]);

/** Лепка Плоти, чужая внешность: без образца — тест Deceive +5×Успехи. */
export const guiseDeceiveBonus = deg => 5 * Math.max(0, n(deg));

// ── Веретено Судьбы: Раны и Очки Бесчестия (стр. 348) ───────────────────────

/** Успех: Раны поднимаются до 1d5, если ниже. @returns {number|null} новое значение или null */
export const fateLoomWoundsUp = (current, d5) => (n(current) < n(d5) ? n(d5) : null);
/** Конец: Раны опускаются до 0, если ещё выше. */
export const fateLoomWoundsDown = current => (n(current) > 0 ? 0 : null);
