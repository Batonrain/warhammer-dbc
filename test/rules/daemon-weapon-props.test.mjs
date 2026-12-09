// test/rules/daemon-weapon-props.test.mjs — Демонические Свойства без машинного свойства (стр. 429–433, 8-core п.3).
import { describe, it, expect } from "vitest";
import { daemonHeldCharBonus, daemonHeldFear, daemonHeldRules, daemonOnDamageEffects } from "../../module/rules/daemon-weapon-props.mjs";

const weapon = (names, { held = true, bound = true, wb = 5 } = {}) => ({
  id: "w1", name: "Клинок", type: "weapon",
  system: { daemonWeapon: { bound, demonWb: wb, properties: names.map(name => ({ god: "slaanesh", name })) } },
  flags: { "warhammer-dbc": held ? { heldHand: "right" } : {} }
});

describe("Демоническое оружие: свойства «пока в руках»", () => {
  it("Стремительность и Сладкоуст — Unnatural A и F (½W.b, окр.▲)", () => {
    expect(daemonHeldCharBonus(weapon(["Стремительность", "Сладкоуст"]))).toEqual({ ag: 3, fel: 3 });
  });
  it("не в руке или демон не связан — ничего", () => {
    expect(daemonHeldCharBonus(weapon(["Стремительность"], { held: false }))).toEqual({});
    expect(daemonHeldCharBonus(weapon(["Стремительность"], { bound: false }))).toEqual({});
  });
  it("Вопль — Страх 1; Живая Магия — +2×W.b к психотестам и Пси-чутью без галочки", () => {
    expect(daemonHeldFear(weapon(["Вопль"]))).toBe(1);
    expect(daemonHeldFear(weapon(["Вопль"], { held: false }))).toBe(0);
    const [r] = daemonHeldRules({ items: [weapon(["Живая Магия"], { wb: 4 })] });
    expect(r.effects[0]).toMatchObject({ kind: "rollBonus", value: 8, auto: true, target: ["power", "skill:psyniscience"] });
  });
});

describe("Демоническое оружие: «нанося непоглощённый урон»", () => {
  it("Хлад Пустоты — 1d10 в T, Ослабление — в S, Дегенерация — в A, Жажда — Усталость", () => {
    const e = daemonOnDamageEffects(weapon(["Хлад Пустоты", "Ослабление", "Дегенерация", "Жажда", "Блеск"]));
    expect(e.map(x => x.char ?? `fat${x.fatigue}`)).toEqual(["t", "s", "ag", "fat1"]);
  });
});

// 8-core п.3 (остаток): ауры «пока в руках — все без Покровительства <бога> в W.b
// демона м» — Снотворный Мукус (Слаанеш: −20 A и P), Воплощение Распада (Нургл:
// −20 T), Губительный Смрад (Нургл: −10 WS/BS/A/I/P при дыхании).
import { daemonAuraRules } from "../../module/rules/daemon-weapon-props.mjs";
describe("Демоническое оружие: ауры вокруг держащего", () => {
  const pc = patron => ({ name: "Цель", system: { alignment: patron ? "heretic" : "loyal", patronGod: patron ?? "" }, items: [] });
  const src = (names, d = 3) => ({ weapon: weapon(names, { wb: 4 }), god: names[0] === "Снотворный Мукус" ? "slaanesh" : "nurgle", holder: "Держащий", distance: d });
  it("Мукус: −20 к тестам A и P в W.b м, слаанешит не задет", () => {
    const rules = daemonAuraRules(pc(null), [{ ...src(["Снотворный Мукус"]), god: "slaanesh" }]);
    expect(rules.flatMap(r => r.effects).map(e => [e.target, e.value])).toEqual([["basedon:ag", -20], ["basedon:per", -20]]);
    expect(daemonAuraRules(pc("slaanesh"), [{ ...src(["Снотворный Мукус"]), god: "slaanesh" }])).toEqual([]);
  });
  it("дальше W.b м — нет", () => {
    expect(daemonAuraRules(pc(null), [{ ...src(["Снотворный Мукус"], 5), god: "slaanesh" }])).toEqual([]);
  });
  it("Воплощение Распада −20 T; Смрад −10 WS/BS/A/I/P", () => {
    const r = daemonAuraRules(pc(null), [src(["Воплощение Распада", "Губительный Смрад"])]).flatMap(x => x.effects);
    expect(r.map(e => `${e.target}${e.value}`)).toEqual(["basedon:t-20", "basedon:ws-10", "basedon:bs-10", "basedon:ag-10", "basedon:int-10", "basedon:per-10"]);
  });
});

// 8-core п.3: Питаемый Бойней — «убив живое существо, владелец немедленно
// восстанавливает 1d10 Ран или 1d5 Усталости». Демон, машина, техника — не живые.
import { slaughterFedApplies } from "../../module/rules/daemon-weapon-props.mjs";
describe("Демоническое оружие: Питаемый Бойней", () => {
  const fed = weapon(["Питаемый Бойней"], { held: false });
  it("живая жертва — да; демон, машина, техника — нет; без свойства — нет", () => {
    expect(slaughterFedApplies(fed, { type: "npc", items: [] })).toBe(true);
    expect(slaughterFedApplies(fed, { type: "daemon", items: [] })).toBe(false);
    expect(slaughterFedApplies(fed, { type: "npc", items: [{ type: "trait", name: "Machine / Машина (X)" }] })).toBe(false);
    expect(slaughterFedApplies(fed, { type: "vehicle", items: [] })).toBe(false);
    expect(slaughterFedApplies(weapon(["Жажда"]), { type: "npc", items: [] })).toBe(false);
  });
});

describe("Питаемый Бойней: подключение", () => {
  it("смерть констатирована → registerSlaughterFedKill(жертва, оружие)", async () => {
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/sheets/tabs/body.mjs", "utf8")).toMatch(/await registerSlaughterFedKill\(actor, weapon\);/);
  });
});

// 8-core п.3: Блеск — «Тесты Избегания от этого оружия −10».
import { daemonEvasionPenalty } from "../../module/rules/daemon-weapon-props.mjs";
describe("Демоническое оружие: Блеск", () => {
  it("−10 к Избеганию от оружия; иначе 0", async () => {
    expect(daemonEvasionPenalty(weapon(["Блеск"], { held: false }))).toBe(-10);
    expect(daemonEvasionPenalty(weapon(["Жажда"]))).toBe(0);
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/combat/attack.mjs", "utf8").match(/\+ daemonEvasionPenalty\(item\)/g)).toHaveLength(3);
  });
});

import { daemonHeadCalledShotBonus } from "../../module/rules/daemon-weapon-props.mjs";
describe("Демоническое оружие: Жатва Черепов", () => {
  it("+40 к Избирательной в голову; окно атаки прибавляет его к пункту «Голова»", async () => {
    expect(daemonHeadCalledShotBonus(weapon(["Жатва Черепов"], { held: false }))).toBe(40);
    expect(daemonHeadCalledShotBonus(weapon(["Блеск"]))).toBe(0);
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/sheets/attack-dialog.mjs", "utf8")).toMatch(/headCalledShotPenalty\([\s\S]{0,200}\) \+ daemonHeadCalledShotBonus\(item\)/);
  });
});

// 8-core п.3: Мутаген (T−10 или мутация) и Желчная Закалка (−полудействие/выход
// из Караула, «яд») — тоже «нанося непоглощённый урон».
describe("Демоническое оружие: Мутаген и Желчная Закалка", () => {
  it("в списке последствий непоглощённого урона", () => {
    const e = daemonOnDamageEffects(weapon(["Мутаген", "Желчная Закалка"]));
    expect(e.map(x => x.special)).toEqual(["mutagen", "bile"]);
  });
  it("исполнитель знает оба", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("module/combat/daemon-weapon-props.mjs", "utf8");
    expect(src).toMatch(/e\.special === "mutagen"/);
    expect(src).toMatch(/e\.special === "bile"/);
  });
});

// 8-core п.3: Пронзатель — «При Экстремальном Уроне оружие получает +W.b демона к Dmg».
import { daemonExtremeDamageBonus } from "../../module/rules/daemon-weapon-props.mjs";
describe("Демоническое оружие: Пронзатель", () => {
  it("+W.b демона при Экстремальном уроне; иначе 0", async () => {
    expect(daemonExtremeDamageBonus(weapon(["Пронзатель"], { held: false, wb: 6 }), true)).toBe(6);
    expect(daemonExtremeDamageBonus(weapon(["Пронзатель"], { wb: 6 }), false)).toBe(0);
    expect(daemonExtremeDamageBonus(weapon(["Жажда"], { wb: 6 }), true)).toBe(0);
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/combat/attack.mjs", "utf8")).toMatch(/daemonExtremeDamageBonus\(item, hasExtreme\)/);
  });
});

describe("Демоническое оружие: Вопль поверх своего Страха", () => {
  // Страх Черты из пака (Fear (2)) — эффект upgrade фазы final, он уже лёг к моменту WarhammerActor#prepareData.
  const fearAfter = async (fearRating, heldFearBonus) => {
    await import("../support/foundry-stub.mjs");
    const { WarhammerActor } = await import("../../module/documents/actor.mjs");
    const self = { system: { fearRating, heldFearBonus }, items: [] };
    WarhammerActor.prototype.prepareData.call(self);
    return self.system.fearRating;
  };
  it("Вопль даёт 1 или +1 к уже имеющемуся рейтингу Страха — после финальных эффектов", async () => {
    expect(await fearAfter(0, 1)).toBe(1);
    expect(await fearAfter(2, 1)).toBe(3);   // возврат QA 01.12: было 2
    expect(await fearAfter(4, 1)).toBe(5);   // предела у Вопля нет (в отличие от Тёмной Души)
    expect(await fearAfter(2, 0)).toBe(2);
  });
});
