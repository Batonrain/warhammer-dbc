// Фреймы Кибернетики Механикум (27.11.2026).
import { describe, it, expect, afterEach } from "vitest";
import "../support/foundry-stub.mjs";
import {
  frameKeyOf, installedFrames, nonHominisFrameInstalled, frameInstallPlan,
  frameCognitionMaxMod, frameCognitionRegenMod, frameEnergyMaxMod, frameSpeedMod,
  frameCompensatorMod, frameMiracleCognitionExtra, frameLitanyRatingMod,
  dominusDiscount, cognisSpendPlan, frameRules, frameWoundsMods, frameAbsorbTbMod,
  DOMINUS_HALF_FLAG, DOMINUS_COGNIS_FLAG
} from "../../module/rules/frames.mjs";
import { grantedInstallFlag, mountGrantedWeaponMod } from "../../module/apps/mechanics.mjs";

const NS = "warhammer-dbc";
const item = (name, { category = "mechFrame", installed = true, disabled = false, ...system } = {}) => {
  const flags = { installed, disabled };
  return { type: "implant", name, system: { category, ...system }, getFlag: (ns, k) => (ns === NS ? flags[k] : undefined) };
};
const frame = (en, ru, opts) => item(`${en} Frame / Фрейм ${ru}`, opts);
const actor = (items = [], { flags = {}, cognition = 0 } = {}) => ({
  items, system: { cognition: { value: cognition } }, flags: { [NS]: flags }
});
const lex = () => frame("Lexmechanic", "Лексмеханика");
const max = () => frame("Maximus", "Максимус");

afterEach(() => { delete globalThis.game.combat; });

describe("Фреймы: опознание", () => {
  it("ключ по любой половине имени, только категория mechFrame", () => {
    expect(frameKeyOf(frame("Dominus", "Доминус"))).toBe("dominus");
    expect(frameKeyOf(item("Фрейм Ксенарита"))).toBe("xenarite");
    expect(frameKeyOf(item("Dominus Frame", { category: "bionic-arm" }))).toBeNull();
  });
  it("действует только установленный и не отключённый", () => {
    const a = actor([lex(), frame("Artisan", "Ремесленника", { installed: false }), frame("Reductor", "Редуктор", { disabled: true })]);
    expect(installedFrames(a)).toEqual(["lexmechanic"]);
  });
  it("Хоминис не гасит Силу Из Плоти, другой фрейм — гасит", () => {
    expect(nonHominisFrameInstalled(actor([frame("Hominis", "Хоминис")]))).toBe(false);
    expect(nonHominisFrameInstalled(actor([lex()]))).toBe(true);
  });
});

describe("Фреймы: установка", () => {
  it("Космодесантнику нельзя", () => {
    expect(frameInstallPlan("artisan", { astartes: true }).blocked).toBe(true);
  });
  it("новый фрейм заменяет прежний", () => {
    expect(frameInstallPlan("artisan", { installed: ["lexmechanic"] })).toMatchObject({ blocked: false, replace: ["lexmechanic"] });
  });
  it("Максимус — только поверх фрейма, кроме Фактор и Хоминис", () => {
    expect(frameInstallPlan("maximus", { installed: [] }).blocked).toBe(true);
    expect(frameInstallPlan("maximus", { installed: ["factor"] }).blocked).toBe(true);
    expect(frameInstallPlan("maximus", { installed: ["dominus"] })).toMatchObject({ blocked: false, replace: [] });
  });
  it("смена базы под Максимусом: подходящая оставляет его, Хоминис — снимает", () => {
    expect(frameInstallPlan("artisan", { installed: ["dominus", "maximus"] }).replace).toEqual(["dominus"]);
    expect(frameInstallPlan("hominis", { installed: ["dominus", "maximus"] }).replace).toEqual(["dominus", "maximus"]);
  });
});

describe("Фреймы: пулы и числа", () => {
  it("Лексмеханик: ⚙ +1 в Ход, ⚡ −2, Раны −3, T.b поглощения −2", () => {
    const a = actor([lex()]);
    expect(frameCognitionRegenMod(a)).toBe(1);
    expect(frameEnergyMaxMod(a)).toBe(-2);
    expect(frameWoundsMods(a)).toEqual([{ label: "Фрейм Лексмеханика", value: -3 }]);
    expect(frameAbsorbTbMod(a)).toBe(-2);
  });
  it("Максимус снимает штрафы и даёт +5 ⚙, +5 ⚡, +10 Ран", () => {
    const a = actor([lex(), max()]);
    expect(frameCognitionMaxMod(a)).toBe(5);
    expect(frameCognitionRegenMod(a)).toBe(1);
    expect(frameEnergyMaxMod(a)).toBe(5);
    expect(frameWoundsMods(a)).toEqual([{ label: "Фрейм Максимус", value: 10 }]);
    expect(frameAbsorbTbMod(a)).toBe(0);
  });
  it("Эксплоратор: ⚙ −1 в Ход, Компенсатор −20", () => {
    const a = actor([frame("Explorator", "Эксплоратора")]);
    expect(frameCognitionRegenMod(a)).toBe(-1);
    expect(frameCompensatorMod(a)).toBe(-20);
  });
  it("Ремесленник: SPD −1", () => {
    expect(frameSpeedMod(actor([frame("Artisan", "Ремесленника")]))).toBe(-1);
    expect(frameSpeedMod(actor([]))).toBe(0);
  });
  it("Технопровидец: +1⚙ Ноо/Аниматеургии, +1 рейтинг Славословий кроме Кибертеургии", () => {
    const a = actor([frame("Engineseer", "Технопровидца")]);
    const p = d => ({ system: { discipline: d } });
    expect(frameMiracleCognitionExtra(a, p("nootheurgy"))).toBe(1);
    expect(frameMiracleCognitionExtra(a, p("animatheurgy"))).toBe(1);
    expect(frameMiracleCognitionExtra(a, p("motivotheurgy"))).toBe(0);
    expect(frameLitanyRatingMod(a, p("motivotheurgy"))).toBe(1);
    expect(frameLitanyRatingMod(a, p("cybertheurgy"))).toBe(0);
  });
});

describe("Фреймы: штрафы к тестам", () => {
  const targets = rules => rules.flatMap(r => r.effects.map(e => [e.target, e.value]));
  it("Ремесленник −10 Уклонению", () => {
    expect(targets(frameRules(actor([frame("Artisan", "Ремесленника")])))).toEqual([["skill:dodge", -10]]);
  });
  it("Доминус: −20 A пешком, −20 BS естественными руками", () => {
    const r = targets(frameRules(actor([frame("Dominus", "Доминус")]), { weapon: { id: "gun" } }));
    expect(r).toEqual([["basedon:ag", -20], [["basedon:bs", "weapon:ranged"], -20]]);
  });
  it("Доминус на гусеницах и с оружием на мехадендрите — без штрафов", () => {
    const a = actor([frame("Dominus", "Доминус"),
      item("Tracked Legs / Гусеничные ноги", { category: "bionic-leg" }),
      item("Мехадендрит", { category: "mechadendrite", linkedWeapon: "gun" })]);
    expect(frameRules(a, { weapon: { id: "gun" } })).toEqual([]);
  });
  it("Ксенарит: −20 общению и ещё −20 Командованию", () => {
    expect(targets(frameRules(actor([frame("Xenarite", "Ксенарита")])))).toEqual([["social", -20], ["skill:command", -20]]);
  });
  it("Максимус снимает все", () => {
    expect(frameRules(actor([frame("Xenarite", "Ксенарита"), max()]))).toEqual([]);
  });
});

describe("Доминус: раз в Ход", () => {
  const dominus = flags => actor([frame("Dominus", "Доминус")], { flags, cognition: 2 });
  it("полудействие: скидка 1 ОД, пока не потрачено в этом Ходу", () => {
    globalThis.game.combat = { id: "c1", round: 2, turn: 3 };
    expect(dominusDiscount(dominus(), 2)).toEqual({ cost: 1, used: true });
    expect(dominusDiscount(dominus({ [DOMINUS_HALF_FLAG]: { combatId: "c1", round: 2, turn: 3 } }), 2)).toEqual({ cost: 2, used: false });
    expect(dominusDiscount(dominus({ [DOMINUS_HALF_FLAG]: { combatId: "c1", round: 2, turn: 2 } }), 2)).toEqual({ cost: 1, used: true });
    expect(dominusDiscount(actor([]), 2)).toEqual({ cost: 2, used: false });
  });
  it("бонусная ⚙ на Cognis идёт первой", () => {
    globalThis.game.combat = { id: "c1", round: 1, turn: 0 };
    expect(cognisSpendPlan(dominus(), 3)).toEqual({ bonus: 1, pool: 2, ok: true });
    expect(cognisSpendPlan(dominus({ [DOMINUS_COGNIS_FLAG]: { combatId: "c1", round: 1, turn: 0 } }), 3)).toEqual({ bonus: 0, pool: 3, ok: false });
  });
});

describe("Выдача импланта установленным", () => {
  it("equipInstall ставит флаг только импланту", () => {
    expect(grantedInstallFlag({ equipInstall: true }, { type: "implant" })).toEqual({ installed: true });
    expect(grantedInstallFlag({ equipInstall: true }, { type: "gear" })).toEqual({});
    expect(grantedInstallFlag({}, { type: "implant" })).toEqual({});
  });
});

describe("Встроенный мод оружия (595-r0)", () => {
  const w = { id: "W1", type: "weapon" };
  it("мод с equipInstall от оружия — установлен на него, без веса", () => {
    const d = mountGrantedWeaponMod({ equipInstall: true }, { type: "weaponMod", system: { weight: 0.5, installedOn: "" } }, w);
    expect(d.system).toMatchObject({ installedOn: "W1", weight: 0 });
  });
  it("без equipInstall, не мод или источник не оружие — не трогается", () => {
    expect(mountGrantedWeaponMod({}, { type: "weaponMod", system: { installedOn: "" } }, w).system.installedOn).toBe("");
    expect(mountGrantedWeaponMod({ equipInstall: true }, { type: "gear", system: {} }, w).system.installedOn).toBeUndefined();
    expect(mountGrantedWeaponMod({ equipInstall: true }, { type: "weaponMod", system: { installedOn: "" } }, { id: "T", type: "talent" }).system.installedOn).toBe("");
  });
});
