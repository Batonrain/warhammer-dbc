// test/rules/tech-doctrines.test.mjs — Доктрины Люминен (пачка Ж).
import { describe, it, expect } from "vitest";
import { doctrineAttackMods, doctrineDropsCompensator, negavoltSpendMax } from "../../module/rules/tech-doctrines.mjs";

const tp = (name, extra = {}) => ({ type: "techPower", name, system: { subtype: "Люминен", sustained: false, ...extra } });
const priest = (...on) => ({ items: on.map(n => tp(n, { sustained: true })) });

describe("Доктрины Люминен", () => {
  it("Фульгурит: Шок получает Tearing и Pen +½I.b (окр.▲); без Доктрины — ничего", () => {
    const m = doctrineAttackMods(priest("Doctrina Fulgurite"), tp("Luminen Shock"), { ib: 5 });
    expect([m.props.map(p => p.key), m.pen]).toEqual([["tearing"], 3]);
    expect(doctrineAttackMods(priest(), tp("Luminen Shock"), { ib: 5 }).pen).toBe(0);
    expect(doctrineAttackMods(priest("Doctrina Fulgurite"), tp("Luminen Surge"), { ib: 5 }).pen).toBe(0);
  });
  it("Корпускарии: Всплеск Pen +½ Успехов и без Компенсатора", () => {
    const a = priest("Doctrina Corpuscarii");
    expect(doctrineAttackMods(a, tp("Luminen Surge"), { deg: 3 }).pen).toBe(2);
    expect(doctrineDropsCompensator(a, tp("Luminen Surge"))).toBe(true);
    expect(doctrineDropsCompensator(priest(), tp("Luminen Surge"))).toBe(false);
  });
  it("Негавольт: до 3 ⚙ на Люминен, по Ненавистной — 2; не Люминен — 0", () => {
    const a = priest("Doctrina Negavolt");
    expect(negavoltSpendMax(a, tp("Luminen Surge"))).toBe(3);
    expect(negavoltSpendMax(a, tp("Luminen Surge"), { hated: true })).toBe(2);
    expect(negavoltSpendMax(a, { type: "techPower", name: "Moravec Eyes", system: { subtype: "Моравек" } })).toBe(0);
  });
});

// Мелочь ревью пачки Ж: «Ненавистная цель» Негавольта — по Таланту Hatred, а не по
// скидке Цифровой Ненависти (та требует ещё и свой Талант, и «вредящее» чудо).
import { negavoltHated } from "../../module/rules/tech-doctrines.mjs";
describe("Негавольт: Ненавистная цель", () => {
  const hatredAll = { type: "talent", name: "Hatred / Ненависть", system: { targets: [{ kind: "all", ref: "", value: "", name: "Все!" }] } };
  const foe = { type: "npc", name: "Орк", items: [], system: {} };
  it("есть Hatred на всех целей — да; без Таланта или без цели — нет", () => {
    expect(negavoltHated({ items: [hatredAll] }, [foe])).toBe(true);
    expect(negavoltHated({ items: [] }, [foe])).toBe(false);
    expect(negavoltHated({ items: [hatredAll] }, [])).toBe(false);
    expect(negavoltHated({ items: [hatredAll] }, [foe, null])).toBe(false);
  });
  it("лист берёт negavoltHated, а не скидку Цифровой Ненависти", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8");
    expect(src).toMatch(/askNegavoltDice\(actor, item, \{ hated: negavoltHated\(actor, hatredTargets\) \}\)/);
  });
});
