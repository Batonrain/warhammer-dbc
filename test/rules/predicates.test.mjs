import { describe, it, expect } from "vitest";
import { PREDICATES, wearsGasProtection, wearsActivePowerArmour, wearsPowerArmourWithoutBlackCarapace } from "../../module/rules/predicates.mjs";

/** Подставной актор: обычный литерал, никакого Foundry. */
const actor = ({ items = [], ...system } = {}) => ({
  system: { characteristics: {}, ...system },
  items
});

const talent = name => ({ type: "talent", name });
const trait  = name => ({ type: "trait",  name });
const chars  = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { total: v }]));

// actor.items в живой игре — Foundry EmbeddedCollection (Map-based, полифиллит
// .some() сама); ritual-cast.test.mjs симулирует её настоящим `Map` без .some()
// — wdbc-x1nz.4: wearsPowerArmour/wearsActivePowerArmour падали TypeError на
// таком акторе при любом hasRuleFlag-вызове, даже не про броню вовсе.
describe("предикаты силовой брони не падают на Map-подобных actor.items", () => {
  const powerArmourItem = { type: "armor", system: { equipped: true, armorType: "power", active: true } };
  const mapActor = items => ({ system: {}, items: new Map(items.map((it, i) => [`i${i}`, it])) });

  it("wearsActivePowerArmour: Map без .some() не роняет расчёт", () => {
    expect(() => wearsActivePowerArmour(mapActor([powerArmourItem]))).not.toThrow();
    expect(wearsActivePowerArmour(mapActor([powerArmourItem]))).toBe(true);
    expect(wearsActivePowerArmour(mapActor([]))).toBe(false);
  });

  it("wearsPowerArmourWithoutBlackCarapace: Map без .some() не роняет расчёт", () => {
    expect(() => wearsPowerArmourWithoutBlackCarapace(mapActor([powerArmourItem]))).not.toThrow();
    expect(wearsPowerArmourWithoutBlackCarapace(mapActor([powerArmourItem]))).toBe(true);
  });
});

describe("race", () => {
  const race = PREDICATES.race;

  it("раса актора есть в списке", () => {
    expect(race(actor({ race: "astartes" }), {}, ["astartes", "human"])).toBe(true);
  });

  it("раса актора вне списка", () => {
    expect(race(actor({ race: "human" }), {}, ["astartes"])).toBe(false);
  });

  it("одиночное значение читается как список из одного", () => {
    expect(race(actor({ race: "human" }), {}, "human")).toBe(true);
  });
});

describe("subrace", () => {
  it("субраса актора есть в списке", () => {
    expect(PREDICATES.subrace(actor({ subrace: "navigator" }), {}, ["navigator"])).toBe(true);
  });

  it("субраса не задана", () => {
    expect(PREDICATES.subrace(actor(), {}, ["navigator"])).toBe(false);
  });
});

describe("sizeMax", () => {
  const sizeMax = PREDICATES.sizeMax;

  it("Размер по умолчанию нулевой", () => {
    expect(sizeMax(actor(), {}, 1)).toBe(true);
  });

  it("вклад Черт учитывается", () => {
    expect(sizeMax(actor({ sizeMod: 2 }), {}, 1)).toBe(false);
  });

  it("базовый Размер складывается с вкладом Черт", () => {
    expect(sizeMax(actor({ size: 1, sizeMod: 1 }), {}, 1)).toBe(false);
  });

  it("готовый sizeTotal с листа берётся как есть", () => {
    expect(sizeMax(actor({ size: 1, sizeMod: 1, sizeTotal: 1 }), {}, 1)).toBe(true);
  });
});

describe("geneSeedLegion", () => {
  const geneSeedLegion = PREDICATES.geneSeedLegion;

  it("легион актора есть в списке", () => {
    expect(geneSeedLegion(actor({ geneSeed: { legion: "VIII" } }), {}, ["VIII"])).toBe(true);
  });

  it("легион актора вне списка", () => {
    expect(geneSeedLegion(actor({ geneSeed: { legion: "I" } }), {}, ["VIII"])).toBe(false);
  });

  it("Геносемени нет вовсе", () => {
    expect(geneSeedLegion(actor(), {}, ["VIII"])).toBe(false);
  });
});

describe("psyRatingMin", () => {
  const psyRatingMin = PREDICATES.psyRatingMin;

  it("рейтинг не ниже порога", () => {
    expect(psyRatingMin(actor({ psyker: { rating: 3 } }), {}, 1)).toBe(true);
  });

  it("рейтинг ниже порога", () => {
    expect(psyRatingMin(actor({ psyker: { rating: 0 } }), {}, 1)).toBe(false);
  });

  it("Пси-Рейтинга нет вовсе — как ноль", () => {
    expect(psyRatingMin(actor(), {}, 1)).toBe(false);
  });
});

describe("woundTier", () => {
  const woundTier = PREDICATES.woundTier;
  const withTier = tier => actor({ wounds: { tier } });

  it("тир актора есть в списке", () => {
    expect(woundTier(withTier("heavy"), {}, ["heavy", "dying"])).toBe(true);
  });

  it("тир актора вне списка", () => {
    expect(woundTier(withTier("healthy"), {}, ["heavy", "dying"])).toBe(false);
  });

  it("одиночное значение читается как список из одного", () => {
    expect(woundTier(withTier("dying"), {}, "dying")).toBe(true);
  });

  it("тир не посчитан (нет system.wounds.tier) — не проходит", () => {
    expect(woundTier(actor(), {}, ["healthy"])).toBe(false);
  });
});

describe("wearsSealedArmour (wdbc-1rno)", () => {
  const wearsSealedArmour = PREDICATES.wearsSealedArmour;
  const armour = (properties, equipped = true) => ({ type: "armor", system: { equipped, properties } });

  it("надета броня со свойством sealed — true", () => {
    expect(wearsSealedArmour(actor({ items: [armour(["sealed", "heavy"])] }))).toBe(true);
  });

  it("надета броня без sealed — false", () => {
    expect(wearsSealedArmour(actor({ items: [armour(["heavy"])] }))).toBe(false);
  });

  it("sealed-броня есть, но не надета — false", () => {
    expect(wearsSealedArmour(actor({ items: [armour(["sealed"], false)] }))).toBe(false);
  });

  it("нет брони вовсе — false", () => {
    expect(wearsSealedArmour(actor())).toBe(false);
  });
});

describe("wearsGasProtection (wdbc-1rno)", () => {
  const gear = (name, equipped = true) => ({ type: "gear", name, system: { equipped, gearCategory: "head" } });

  it("надет Респиратор — true", () => {
    expect(wearsGasProtection(actor({ items: [gear("Respirator / Респиратор")] }))).toBe(true);
  });

  it("надет Противогаз — true", () => {
    expect(wearsGasProtection(actor({ items: [gear("Gas Mask / Противогаз")] }))).toBe(true);
  });

  it("Респиратор есть, но не надет — false", () => {
    expect(wearsGasProtection(actor({ items: [gear("Respirator / Респиратор", false)] }))).toBe(false);
  });

  it("другой головной предмет (не Респиратор/Противогаз) — false", () => {
    expect(wearsGasProtection(actor({ items: [gear("Helmet / Шлем")] }))).toBe(false);
  });

  it("нет предметов вовсе — false", () => {
    expect(wearsGasProtection(actor())).toBe(false);
  });
});

describe("charMin", () => {
  const charMin = PREDICATES.charMin;

  it("все пороги пройдены", () => {
    expect(charMin(actor({ characteristics: chars({ s: 45, t: 40 }) }), {}, { s: 40, t: 40 })).toBe(true);
  });

  it("один порог не пройден", () => {
    expect(charMin(actor({ characteristics: chars({ s: 45, t: 35 }) }), {}, { s: 40, t: 40 })).toBe(false);
  });

  it("отсутствующая характеристика считается нулём", () => {
    expect(charMin(actor(), {}, { s: 1 })).toBe(false);
  });
});

// wdbc-vsma: книга просит именно Бонус («требует S.b 5 или выше»), и подменять
// его полным значением нельзя — в Бонус идут ступени Unnatural и надбавки
// эффектов, у Астартес эти два числа расходятся.
describe("charBonusMin", () => {
  const charBonusMin = PREDICATES.charBonusMin;
  const bonuses = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { bonus: v }]));

  it("Бонус не ниже порога — true", () => {
    expect(charBonusMin(actor({ characteristics: bonuses({ s: 5 }) }), {}, { s: 5 })).toBe(true);
    expect(charBonusMin(actor({ characteristics: bonuses({ s: 8 }) }), {}, { s: 5 })).toBe(true);
  });

  it("Бонус ниже порога — false", () => {
    expect(charBonusMin(actor({ characteristics: bonuses({ s: 4 }) }), {}, { s: 5 })).toBe(false);
  });

  it("смотрит на Бонус, а не на полное значение", () => {
    // S 45 без Unnatural — это S.b 4: порог «S.b 5» не пройден, хотя charMin
    // с порогом 40 такого актора пропустил бы.
    const weak = { characteristics: { s: { total: 45, bonus: 4 } } };
    expect(charBonusMin(actor(weak), {}, { s: 5 })).toBe(false);
    // Unnatural Strength поднимает Бонус, не трогая полное значение: тот же
    // S 45, но S.b 8 — порог пройден.
    const unnatural = { characteristics: { s: { total: 45, bonus: 8 } } };
    expect(charBonusMin(actor(unnatural), {}, { s: 5 })).toBe(true);
  });

  it("несколько порогов сразу — все должны пройти", () => {
    const a = actor({ characteristics: bonuses({ s: 5, t: 3 }) });
    expect(charBonusMin(a, {}, { s: 5, t: 3 })).toBe(true);
    expect(charBonusMin(a, {}, { s: 5, t: 4 })).toBe(false);
  });

  it("отсутствующая характеристика считается нулём", () => {
    expect(charBonusMin(actor(), {}, { s: 1 })).toBe(false);
  });
});

describe("hasTalent и hasTrait", () => {
  const soldier = actor({ items: [
    talent("Nerves of Steel / Стальные Нервы"),
    talent("Resistance (Cold) / Сопротивление (Холод)"),
    trait("Gene-Seed / Геносемя")
  ] });

  it("имя ищется по английской половине", () => {
    expect(PREDICATES.hasTalent(soldier, {}, "Nerves of Steel")).toBe(true);
  });

  it("имя ищется и по русской половине", () => {
    expect(PREDICATES.hasTalent(soldier, {}, "Стальные Нервы")).toBe(true);
  });

  it("специализация в скобках при сравнении отбрасывается", () => {
    expect(PREDICATES.hasTalent(soldier, {}, "Resistance")).toBe(true);
  });

  it("чужой Талант не находится", () => {
    expect(PREDICATES.hasTalent(soldier, {}, "Frenzy")).toBe(false);
  });

  it("список требует все имена сразу", () => {
    expect(PREDICATES.hasTalent(soldier, {}, ["Nerves of Steel", "Gene-Seed"])).toBe(true);
    expect(PREDICATES.hasTalent(soldier, {}, ["Nerves of Steel", "Frenzy"])).toBe(false);
  });

  it("hasTrait находит Черту", () => {
    expect(PREDICATES.hasTrait(soldier, {}, "Геносемя")).toBe(true);
  });

  it("предметы других типов не считаются", () => {
    expect(PREDICATES.hasTrait(actor({ items: [{ type: "weapon", name: "Gene-Seed" }] }), {}, "Gene-Seed")).toBe(false);
  });

  it("lacksTrait — ни одной из перечисленных", () => {
    expect(PREDICATES.lacksTrait(soldier, {}, "Symbol of Power")).toBe(true);
    expect(PREDICATES.lacksTrait(soldier, {}, "Геносемя")).toBe(false);
    expect(PREDICATES.lacksTrait(soldier, {}, ["Symbol of Power", "Gene-Seed"])).toBe(false);
  });
});

describe("weaponClass", () => {
  const bolter = { system: { weaponClass: "basic" } };

  it("класс оружия из контекста есть в списке", () => {
    expect(PREDICATES.weaponClass(actor(), { weapon: bolter }, ["basic", "heavy"])).toBe(true);
  });

  it("класс оружия вне списка", () => {
    expect(PREDICATES.weaponClass(actor(), { weapon: bolter }, ["melee"])).toBe(false);
  });

  it("оружия в контексте нет", () => {
    expect(PREDICATES.weaponClass(actor(), {}, ["melee"])).toBe(false);
  });
});

describe("charNotIn", () => {
  const exempt = ["t", "inf", "cor"];

  it("характеристика теста не входит в список — истинно (правило действует)", () => {
    expect(PREDICATES.charNotIn(actor(), { char: "ws" }, exempt)).toBe(true);
  });

  it("характеристика теста входит в список — ложно (правило не действует)", () => {
    expect(PREDICATES.charNotIn(actor(), { char: "t" }, exempt)).toBe(false);
    expect(PREDICATES.charNotIn(actor(), { char: "inf" }, exempt)).toBe(false);
  });

  it("регистр не важен", () => {
    expect(PREDICATES.charNotIn(actor(), { char: "T" }, exempt)).toBe(false);
  });

  it("нет ctx.char (тест без характеристики) — список ничего не исключает", () => {
    expect(PREDICATES.charNotIn(actor(), {}, exempt)).toBe(true);
  });
});

describe("charIn", () => {
  const mental = ["int", "per", "wp", "fel", "inf"];

  it("характеристика теста входит в список — истинно", () => {
    expect(PREDICATES.charIn(actor(), { char: "wp" }, mental)).toBe(true);
  });

  it("характеристика теста не входит в список — ложно", () => {
    expect(PREDICATES.charIn(actor(), { char: "ws" }, mental)).toBe(false);
  });

  it("регистр не важен", () => {
    expect(PREDICATES.charIn(actor(), { char: "WP" }, mental)).toBe(true);
  });

  it("нет ctx.char (тест без характеристики) — не входит ни в какой список", () => {
    expect(PREDICATES.charIn(actor(), {}, mental)).toBe(false);
  });
});

describe("targetHasTrait", () => {
  it("у цели есть такая Черта", () => {
    const targetActor = actor({ items: [trait("Daemonic / Демонический")] });
    expect(PREDICATES.targetHasTrait(actor(), { targetActor }, "Daemonic")).toBe(true);
  });

  it("цели нет в контексте", () => {
    expect(PREDICATES.targetHasTrait(actor(), {}, "Daemonic")).toBe(false);
  });

  // ctx.target в контексте броска — флаг «бросок нацелен» (rules/match-context.mjs),
  // а не актор. Предикат не должен принимать его за цель.
  it("флаг ctx.target целью не считается", () => {
    expect(PREDICATES.targetHasTrait(actor(), { target: true }, "Daemonic")).toBe(false);
  });
});

describe("hasCondition / targetHasCondition / targetLacksCondition", () => {
  it("hasCondition: истинно, если хоть одно из перечисленных Состояний стоит на акторе", () => {
    const a = actor({ conditions: { prone: true } });
    expect(PREDICATES.hasCondition(a, {}, "prone")).toBe(true);
    expect(PREDICATES.hasCondition(a, {}, ["stunned", "prone"])).toBe(true);
    expect(PREDICATES.hasCondition(a, {}, "stunned")).toBe(false);
  });

  it("hasCondition: у актора без conditions вовсе — false, не падает", () => {
    expect(PREDICATES.hasCondition(actor(), {}, "prone")).toBe(false);
  });

  it("targetHasCondition: смотрит на ctx.targetActor, не на самого actor", () => {
    const targetActor = actor({ conditions: { prone: true } });
    expect(PREDICATES.targetHasCondition(actor(), { targetActor }, "prone")).toBe(true);
    expect(PREDICATES.targetHasCondition(actor({ conditions: { prone: true } }), {}, "prone")).toBe(false);
  });

  it("targetLacksCondition: истинно, только если НИ ОДНОГО из списка нет", () => {
    const targetActor = actor({ conditions: { stunned: true } });
    expect(PREDICATES.targetLacksCondition(actor(), { targetActor }, ["stunned", "helpless"])).toBe(false);
    expect(PREDICATES.targetLacksCondition(actor(), { targetActor }, ["helpless"])).toBe(true);
  });
});

describe("targetKeepsNimbleInArmour", () => {
  const armor = (armorType, equipped = true) => ({ type: "armor", system: { armorType, equipped } });
  const blackCarapace = (installed = true) => ({
    type: "implant", name: "19. Чёрный Панцирь / Black Carapace",
    flags: { "warhammer-dbc": { installed } }
  });

  it("нет силовой брони — условие не проверяется, штраф остаётся", () => {
    const targetActor = actor({ items: [armor("flak")] });
    expect(PREDICATES.targetKeepsNimbleInArmour(actor(), { targetActor })).toBe(true);
  });

  it("силовая броня без Чёрного Панциря гасит Nimble", () => {
    const targetActor = actor({ items: [armor("power")] });
    expect(PREDICATES.targetKeepsNimbleInArmour(actor(), { targetActor })).toBe(false);
  });

  it("силовая броня с установленным Чёрным Панцирем — Nimble сохраняется", () => {
    const targetActor = actor({ items: [armor("power"), blackCarapace(true)] });
    expect(PREDICATES.targetKeepsNimbleInArmour(actor(), { targetActor })).toBe(true);
  });

  it("Чёрный Панцирь не установлен (лежит в инвентаре) — не считается", () => {
    const targetActor = actor({ items: [armor("power"), blackCarapace(false)] });
    expect(PREDICATES.targetKeepsNimbleInArmour(actor(), { targetActor })).toBe(false);
  });

  it("снятая силовая броня штраф не гасит", () => {
    const targetActor = actor({ items: [armor("power", false)] });
    expect(PREDICATES.targetKeepsNimbleInArmour(actor(), { targetActor })).toBe(true);
  });
});

describe("hasSize и targetHasSize", () => {
  it("нулевой Размер — false", () => {
    expect(PREDICATES.hasSize(actor())).toBe(false);
    expect(PREDICATES.targetHasSize(actor(), { targetActor: actor() })).toBe(false);
  });

  it("ненулевой Размер — true", () => {
    expect(PREDICATES.hasSize(actor({ sizeMod: 1 }))).toBe(true);
    expect(PREDICATES.targetHasSize(actor(), { targetActor: actor({ sizeMod: 1 }) })).toBe(true);
  });
});

describe("hexMarkedPreyAllyBonus", () => {
  const predicate = PREDICATES.hexMarkedPreyAllyBonus;
  const marked = (god) => ({
    items: [], system: {},
    getFlag: (scope, key) => (scope === "warhammer-dbc" && key === "hexMarkedPrey") ? { shamanUuid: "Actor.shaman1", god } : undefined
  });
  const unmarked = { items: [], system: {}, getFlag: () => undefined };

  it("зверолюд-союзник, цель помечена, value не задан (базовый +15) — true независимо от god", () => {
    expect(predicate(actor({ race: "beastman" }), { targetActor: marked("khorne") }, true)).toBe(true);
    expect(predicate(actor({ race: "beastman" }), { targetActor: marked("tzeentch") }, true)).toBe(true);
  });

  it("цель не помечена — false", () => {
    expect(predicate(actor({ race: "beastman" }), { targetActor: unmarked }, true)).toBe(false);
  });

  it("не зверолюд — false, даже под меткой", () => {
    expect(predicate(actor({ race: "human" }), { targetActor: marked("khorne") }, true)).toBe(false);
  });

  it("value строкой (god-ответвление, wdbc-w8z4) — true только при совпадении god метки", () => {
    expect(predicate(actor({ race: "beastman" }), { targetActor: marked("khorne") }, "khorne")).toBe(true);
    expect(predicate(actor({ race: "beastman" }), { targetActor: marked("nurgle") }, "khorne")).toBe(false);
  });

  it("value строкой без метки/не-зверолюда — false, как и базовая форма", () => {
    expect(predicate(actor({ race: "beastman" }), { targetActor: unmarked }, "khorne")).toBe(false);
    expect(predicate(actor({ race: "human" }), { targetActor: marked("khorne") }, "khorne")).toBe(false);
  });
});

describe("targetIsPsyker (Рога Кровожада, wdbc-1rno.10)", () => {
  const isPsyker = (t, v) => PREDICATES.targetIsPsyker({}, { targetActor: t }, v);

  it("Пси-Рейтинг ≥ 1 или флаг isPsyker — псайкер", () => {
    expect(isPsyker({ system: { psyker: { rating: 1 } } })).toBe(true);
    expect(isPsyker({ system: { isPsyker: true } })).toBe(true);
  });

  it("без Пси-Рейтинга и флага, без цели — не псайкер", () => {
    expect(isPsyker({ system: { psyker: { rating: 0 } } })).toBe(false);
    expect(isPsyker({ system: {} })).toBe(false);
    expect(PREDICATES.targetIsPsyker({}, {}, true)).toBe(false);
  });

  it("демон без Пси-Рейтинга — не псайкер (в отличие от targetPsykerOrDaemon)", () => {
    const daemon = { type: "daemon", system: { psyker: { rating: 0 } } };
    expect(isPsyker(daemon)).toBe(false);
  });

  it("value:false инвертирует", () => {
    expect(isPsyker({ system: { isPsyker: true } }, false)).toBe(false);
    expect(isPsyker({ system: {} }, false)).toBe(true);
  });
});

describe("общее требование к предикатам", () => {
  const value = {
    race: ["human"], subrace: ["navigator"], geneSeedLegion: ["VIII"], culture: ["XII"], psyRatingMin: 1,
    skillSpecialty: { forbiddenlore: ["daemon"] },
    targetWbMax: 3,
    geneSeedChapter: ["V/destroyers"],
    sizeMax: 1, charMin: { s: 40 }, charBonusMin: { s: 5 },
    woundTier: ["heavy"],
    // В Ярости (wdbc-wyr3) — читает actor.system.inRage, значение из `when`
    // не участвует (тот же случай, что avatarOfSlaughterOnBerserker ниже).
    inRage: undefined,
    // Герметичная броня (wdbc-1rno) — читает actor.items, значение из `when`
    // не участвует, тот же случай, что inRage выше.
    wearsSealedArmour: undefined,
    // Силовая Броня без Чёрного Панциря (стр. 233, wdbc-x1nz.4): тот же
    // случай, что wearsSealedArmour — читает actor.items, значение из `when`
    // не участвует.
    wearsPowerArmourWithoutBlackCarapace: undefined,
    hasInstalledImplant: "Preomnor",
    // Градация Пути Азуриан (wdbc-4e60): значение — объект-отбор.
    pathGradeMin: { group: "Путь Воина", grade: "next" },
    hasTalent: "Frenzy", hasTrait: "Gene-Seed", weaponClass: ["melee"],
    // «нет ни одной из» (Символ Власти снимает часть Отвращения к Порядку).
    lacksTrait: "Symbol of Power",
    targetHasTrait: "Daemonic", targetLacksCondition: "stunned",
    hasCondition: "prone", targetHasCondition: "prone",
    // Ослеплён по-настоящему (wdbc-x1nz.2.89): свой флаг ИЛИ оба глаза.
    isBlinded: true,
    // Слепое Зрение без шлема (Талант Внимательности) — читает Таланты и броню
    // актора, значение из `when` только включает/выключает.
    blindsightActive: true,
    rankAndFile: false,
    bionicOrMetalArmour: true,
    // Пустота Парии / демон / цель-псайкер или демон (rules/null-zones.mjs,
    // сверка главы I, 26.09.2026).
    inPariahVoid: true, isDaemon: true, targetPsykerOrDaemon: true, targetSoulless: false, inDiscordantField: true,
    // Цель/источник — Космодесантник (Angel Hunters, Йигори, сверка главы I).
    targetIsAstartes: true,
    // Цель — псайкер, без демонов (Рога Кровожада, wdbc-1rno.10).
    targetIsPsyker: true,
    // Рог Чумоноса в ране (wdbc-1rno.10) — читает метку и ранения актора, значение из when не участвует.
    hasLodgedHorn: undefined,
    haywireFieldMin: 3,
    charNotIn: ["t", "inf", "cor"],
    charIn: ["int", "per", "wp", "fel", "inf"],
    hasSize: undefined, targetHasSize: undefined, targetKeepsNimbleInArmour: undefined,
    // Бестелесный (rules/incorporeal.mjs, dbc-114): состояние актора, значение из `when` — «да/нет».
    incorporeal: true,
    // Момент Гладиатора (rules/momentum.mjs, dbc-114): очки из флага актора.
    momentumMin: 1,
    targetSizeMax: -1,
    attackMelee: true,
    // Принадлежность к фракции — своя и у цели (дерево фракций).
    hasFaction: "chaos", targetHasFaction: "chaos",
    // Метка Avatar of Slaughter/Аватар Резни (wdbc-sk8s) — читает флаг самого
    // актора, значение из `when` не участвует.
    avatarOfSlaughterOnBerserker: undefined,
    // Метка Hex-Marked Prey/Проклятая Метка (wdbc-xxb7) — читает флаг ЦЕЛИ
    // (ctx.targetActor); значение из `when` — необязательный фильтр по god
    // (wdbc-w8z4, см. describe("hexMarkedPreyAllyBonus") выше), undefined
    // здесь достаточно для базовой сигнатуры «строго boolean».
    hexMarkedPreyAllyBonus: undefined,
    // Ненависть (wdbc-1rno) — читает actor.items (targets собственных
    // Талантов Ненависти) и ctx.targetActor, значение из `when` не участвует
    // (тот же случай, что hasFaction выше, но без литерала — набор целей
    // разный у каждого владельца).
    hasHatredTarget: undefined,
    // Защитник, Оружие Наследия (wdbc-1rno.35) — читает флаг ЦЕЛИ
    // (ctx.targetActor), значение из `when` не участвует, тот же случай, что
    // avatarOfSlaughterOnBerserker/hexMarkedPreyAllyBonus выше.
    legacyGuardianMarked: undefined,
    // Подавляющее поле друкхарийской брони цели (wdbc-j8cn) — читает
    // system.fieldPsyMod ЦЕЛИ, значение из `when` не участвует.
    targetHasFieldPsyMod: undefined,
    // Цель без герметичной брони (wdbc-1rno.11, Миазмы) — читает ЦЕЛЬ.
    targetLacksSealedArmour: undefined,
    // Обут ли (Barefoot / Босоногий Ратлинга): false — «босиком».
    wearsFootwear: false,
    // Свободная рука (Сияющий Глаз, справка «Снаряжение» С-1).
    freeHand: true,
    // Терминаторская броня (dbc-10, Чемпион-Терминатор).
    wearsTerminatorArmour: true,
    // Сцена в невесомости/микро-гравитации (Пустота в Венах Сквата, wdbc-9tpng).
    weightlessScene: true,
    // Змееподобная цель (Безграничное Тщеславие Наги) — читает ЦЕЛЬ.
    targetSerpentine: true,
    // Цель — носитель Таланта / демон (Отверженный, wdbc-nzzgn) — читают ЦЕЛЬ.
    targetHasTalent: "Forsaken",
    targetIsDaemon: true,
    // База рукопашной атаки, держащаяся на акторе (system.meleeBase).
    meleeBaseIs: ["charge"],
    // Чувство, выбранное в окне теста Внимательности (ctx.sense).
    testSense: ["hearing"],
    // Обучение мехадендритам (Mechadendrite Use), утилитарные дендриты — wdbc-qbyvc.
    mechadendriteTraining: "utility",
    // Перегрузка Модулями Скитарии (rules/skitarii-modules.mjs).
    skitariiModulesOverLimit: true,
    underBalefulDirge: true,
    // Дар Одержимого в Проявлении (Варп-Зрение вытесняет Ослепление, живая проверка pr-584).
    manifestedGift: "Варп-Зрение",
    // Культуры Легионов (пачка 11): Белые Консулы, Пророки Пути.
    targetHumanOrUnset: true,
    targetIsHeretic: true,
    // Венец Чувственности Насильников: метка «до конца своего следующего Хода».
    untilTurnEnd: "crownOfSensation",
    hasArmourMod: ["Thrusters"],
    lacksArmourMod: ["Anvilus Stabilizer"]
  };

  it("на пустом акторе каждый возвращает строго true или false", () => {
    for (const [key, fn] of Object.entries(PREDICATES)) {
      expect(typeof fn({}, {}, value[key]), key).toBe("boolean");
    }
  });

  it("реестр совпадает со справочником: ни лишних условий, ни забытых", () => {
    expect(Object.keys(PREDICATES).sort()).toEqual(Object.keys(value).sort());
  });
});

// ── Общие предикаты листа: Элитный архетип и Одержимый ──────────────────────
import { hasEliteArchetype, isPossessed, giftNamesOf, GIFT_NAME_PREFIX } from "../../module/rules/predicates.mjs";

describe("hasEliteArchetype — три источника, двуязычные имена", () => {
  const actor = ({ elite = "", extra = [], items = [] } = {}) =>
    ({ system: { eliteArchetype: elite, eliteArchetypesExtra: extra }, items });

  it("строка в шапке, список дополнительных, предмет", () => {
    expect(hasEliteArchetype(actor({ elite: "Чернокнижник" }), "Чернокнижник")).toBe(true);
    expect(hasEliteArchetype(actor({ extra: ["Одержимый"] }), "Одержимый")).toBe(true);
    expect(hasEliteArchetype(actor({ items: [{ type: "eliteArchetype", name: "Sorcerer / Чернокнижник" }] }), "Чернокнижник")).toBe(true);
  });

  it("чужое имя и пустой актор — false", () => {
    expect(hasEliteArchetype(actor(), "Чернокнижник")).toBe(false);
    expect(hasEliteArchetype(null, "Чернокнижник")).toBe(false);
  });
});

describe("isPossessed — один предикат на вкладку и на пикер Даров", () => {
  it("чекбокс Хаосита", () => {
    expect(isPossessed({ system: { alignment: "heretic", possessed: true }, items: [] })).toBe(true);
  });
  it("чекбокс без heretic не считается, архетип «Одержимый» — считается", () => {
    expect(isPossessed({ system: { alignment: "loyalist", possessed: true }, items: [] })).toBe(false);
    expect(isPossessed({ system: { alignment: "loyalist", eliteArchetype: "Одержимый" }, items: [] })).toBe(true);
  });
});

// wdbc-rc5z: раньше по-разному сломано в двух местах — rules/character.mjs
// сравнивал ВСЮ строку имени с «Дар: X» (не находил реальные бигвальные
// записи пака), sheets/tabs/possession.mjs звал name.startsWith («Дар: » не
// в начале строки у «Carapace / Дар: Панцирь»). Общий giftNamesOf проверяет
// КАЖДУЮ половину имени на префикс.
describe("giftNamesOf — Дары Одержимого по двуязычному имени", () => {
  it("реальный формат пака: английская половина первая", () => {
    const actor = { items: [{ type: "talent", name: "Carapace / Дар: Панцирь" }] };
    expect(giftNamesOf(actor)).toEqual(new Set(["Панцирь"]));
  });

  it("старый формат без английской половины — тоже находит", () => {
    const actor = { items: [{ type: "talent", name: "Дар: Гигант" }] };
    expect(giftNamesOf(actor)).toEqual(new Set(["Гигант"]));
  });

  it("несколько Даров разом, не-таланты и предметы без префикса игнорируются", () => {
    const actor = { items: [
      { type: "talent", name: "Carapace / Дар: Панцирь" },
      { type: "talent", name: "Giant / Дар: Гигант" },
      { type: "trait", name: "Дар: Не считается — не talent" },
      { type: "talent", name: "Iron Discipline" }
    ] };
    expect(giftNamesOf(actor)).toEqual(new Set(["Панцирь", "Гигант"]));
  });

  it("пустой актор — пустое множество", () => {
    expect(giftNamesOf({ items: [] })).toEqual(new Set());
    expect(giftNamesOf(null)).toEqual(new Set());
  });

  it("GIFT_NAME_PREFIX — общая константа с завершающим пробелом", () => {
    expect(GIFT_NAME_PREFIX).toBe("Дар: ");
  });
});

describe("rankAndFile", () => {
  const raf = PREDICATES.rankAndFile;
  it("true — Рядовой, false — чемпион", () => {
    expect(raf(actor({ rankAndFile: true }), {}, true)).toBe(true);
    expect(raf(actor({ rankAndFile: false }), {}, true)).toBe(false);
    expect(raf(actor({ rankAndFile: true }), {}, false)).toBe(false);
    expect(raf(actor({}), {}, false)).toBe(true);
  });
});

describe("skillSpecialty", () => {
  const p = PREDICATES.skillSpecialty;
  const v = { forbiddenlore: ["daemon|демон", "warp|варп"], linguistics: ["true\\s*tongue"] };
  it("группа и специализация совпали — да; другая специализация или группа — нет", () => {
    expect(p({}, { group: "forbiddenLore", specialty: "Daemons" }, v)).toBe(true);
    expect(p({}, { group: "forbiddenlore", specialty: "Варп" }, v)).toBe(true);
    expect(p({}, { group: "forbiddenlore", specialty: "Xenos" }, v)).toBe(false);
    expect(p({}, { group: "linguistics", specialty: "True Tongue" }, v)).toBe(true);
    expect(p({}, { group: "scholasticlore", specialty: "Occult" }, v)).toBe(false);
    expect(p({}, { skill: "charm" }, v)).toBe(false);
  });
});

describe("targetWbMax (Величие — только на слабовольных)", () => {
  const p = PREDICATES.targetWbMax;
  const t = wb => ({ targetActor: { system: { characteristics: { wp: { bonus: wb } } } } });
  it("W.b цели не выше порога — да; выше — нет; цели нет — да", () => {
    expect(p({}, t(3), 3)).toBe(true);
    expect(p({}, t(4), 3)).toBe(false);
    expect(p({}, {}, 3)).toBe(true);
  });
});

describe("freeHand (Сияющий Глаз, справка «Снаряжение» С-1)", () => {
  // QA 01.12: handsOccupied возвращает сводку {used, free, …}, а не число — условие не срабатывало никогда.
  it("пустые руки — рука свободна", () => {
    const a = { items: [], system: {}, flags: {} };
    expect(PREDICATES.freeHand(a, {}, true)).toBe(true);
    expect(PREDICATES.freeHand(a, {}, false)).toBe(false);
  });
});
