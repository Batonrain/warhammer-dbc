// test/combat/censer.test.mjs — Кадило (мод, core стр. 222): какие гранаты годятся и что делает попадание газом.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { isGasGrenade, censerHitParts, censerModOn, censerFillOptions, censerRefillPlan, censerGasCharges } from "../../module/combat/censer.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const grenade = en => allPackDocuments("weapons").find(({ doc }) => doc.name.split("/")[0].trim() === en)?.doc;

describe("Кадило", () => {
  it("заправка — гранаты с газом или дымом, не Фраг", () => {
    expect(isGasGrenade(grenade("Smoke").system)).toBe(true);
    expect(isGasGrenade(grenade("Hallucinogenic").system)).toBe(true);
    expect(isGasGrenade(grenade("Blight").system)).toBe(true);
    expect(isGasGrenade(grenade("Frag").system)).toBe(false);
  });
  it("Дымовая — облако 7 м без урона; Моровая — урон и Toxic, без Blast", () => {
    expect(censerHitParts(grenade("Smoke").system)).toMatchObject({ smoke: 7, damage: "" });
    const blight = censerHitParts(grenade("Blight").system);
    expect(blight.damage).toBe("2d10");
    expect(blight.effectProps.map(p => p.key)).toEqual(["linger", "toxic"]);
  });
  it("мод Кадила на оружии находится по installedOn", () => {
    const owner = { items: [] };
    const w = { id: "m1", parent: owner };
    owner.items.push(w, { type: "weaponMod", system: { installedOn: "m1", effects: { censer: true } } });
    expect(censerModOn(w)).toBeTruthy();
    expect(censerModOn({ id: "x", parent: owner })).toBe(null);
  });
});

// М6А (Сергей 26.12): газ — порциями из Химии (зарядов столько, сколько «Эффект» газа, стр. 285),
// дым — Дымовой Гранатой на полный бак; и то и другое тратится, бесплатной заправки из компендиума нет.
describe("Кадило: заправка", () => {
  const chem = en => allPackDocuments("chemistry").find(({ doc }) => doc.name.split("/")[0].trim() === en)?.doc;
  it("заряды порции — по книге: Душащий Газ 5, Шип 10; ТП-III в кадило нельзя", () => {
    expect(censerGasCharges(chem("Choking Gas"))).toBe(5);
    expect(censerGasCharges(chem("Thorn"))).toBe(10);
    expect(censerGasCharges(chem("TP-III"))).toBe(0);
  });
  it("варианты — только свои порции газа и Дымовые гранаты, Фраг и пустые порции не в счёт", () => {
    const gas = { ...chem("Choking Gas"), uuid: "g", system: { ...chem("Choking Gas").system, quantity: 3 } };
    const empty = { ...chem("Thorn"), uuid: "t", system: { ...chem("Thorn").system, quantity: 0 } };
    const smoke = { ...grenade("Smoke"), uuid: "s" };
    const frag = { ...grenade("Frag"), uuid: "f" };
    const opts = censerFillOptions({ items: [gas, empty, smoke, frag] });
    expect(opts.map(o => [o.kind, o.uuid, o.perPortion, o.qty])).toEqual([["gas", "g", 5, 3], ["smoke", "s", 0, 1]]);
    expect(censerFillOptions({ items: [] })).toEqual([]);
  });
  it("полный бак Душащего Газа — 4 порции; не хватает порций — сколько есть; другой газ — бак с нуля", () => {
    expect(censerRefillPlan({ kind: "gas", have: 0, max: 20, sameFill: true, perPortion: 5, qty: 9 })).toEqual({ portions: 4, charges: 20 });
    expect(censerRefillPlan({ kind: "gas", have: 12, max: 20, sameFill: true, perPortion: 5, qty: 9 })).toEqual({ portions: 2, charges: 20 });
    expect(censerRefillPlan({ kind: "gas", have: 0, max: 20, sameFill: true, perPortion: 5, qty: 2 })).toEqual({ portions: 2, charges: 10 });
    expect(censerRefillPlan({ kind: "gas", have: 12, max: 20, sameFill: false, perPortion: 10, qty: 9 })).toEqual({ portions: 2, charges: 20 });
    expect(censerRefillPlan({ kind: "smoke", have: 3, max: 20, sameFill: false, perPortion: 0, qty: 1 })).toEqual({ portions: 1, charges: 20 });
  });
});
