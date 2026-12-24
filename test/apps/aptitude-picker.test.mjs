// test/apps/aptitude-picker.test.mjs
//
// Окно «Склонности» (лист и Мастер создания). До сохранения оно обещает, сколько
// опыта вернётся и что подешевеет; лист обязан насчитать ровно столько же.

import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { aptitudeRefund, charImpCost, setAptitudes } from "../../module/sheets/tabs/advance.mjs";
import { aptitudeCovers, aptitudeDiff, outcastPick, pricedByAptitudes, toggleAptitude } from "../../module/apps/aptitude-picker.mjs";

const talent = (name, aptitudes, extra = {}) =>
  ({ id: name, name, type: "talent", system: { tier: 1, aptitudes, purchased: true, cost: 0, specialization: "", ...extra } });

function actor(system = {}, items = []) {
  const a = {
    system: { aptitudes: [], characteristics: {}, skills: {}, groupSkills: {}, ...system },
    items,
    writes: 0,
    update: async data => {
      a.writes += 1;
      for (const [path, value] of Object.entries(data)) {
        const keys = path.split("."), last = keys.pop();
        keys.reduce((o, k) => (o[k] ??= {}), a)[last] = value;
      }
    },
    updateEmbeddedDocuments: async (_type, docs) => {
      a.writes += 1;
      for (const d of docs) items.find(i => i.id === d._id).system.cost = d["system.cost"];
    }
  };
  return a;
}

const spent = a => [
  ...Object.values(a.system.characteristics), ...Object.values(a.system.skills),
  ...Object.values(a.system.groupSkills).flat(), ...a.items.map(i => i.system)
].reduce((sum, x) => sum + (Number(x.cost) || 0), 0);

/** Псайкер с покупками всех видов; цены стоят по его нынешнему набору. */
async function bought() {
  const a = actor({
    aptitudes: ["ws"],
    characteristics: { wp: { improvement: "average" }, ws: { improvement: "simple" }, s: { improvement: "simple", cost: 77, costManual: true } },
    skills: { awareness: { rank: "trained" } },
    groupSkills: {
      operate: [{ specialty: "Звездолёт", rank: "trained", char: "int" }],
      trade:   [{ specialty: "Оружейник", rank: "knows", char: "int" }]
    }
  }, [
    talent("Warp Sense", ["wp", "psyker"]), talent("Ручная цена", ["wp", "psyker"], { cost: 40, costManual: true }),
    talent("Sound Constitution / Крепкое Телосложение", ["t", "defence"])
  ]);
  await setAptitudes(a, a.system.aptitudes);
  a.writes = 0;
  return a;
}

describe("возврат опыта до сохранения", () => {
  it.each([
    ["добавить две", ["ws", "wp", "psyker"]],
    ["сменить одну", ["int"]],
    ["снять всё", []],
    ["полный набор", ["ws", "wp", "int", "per", "psyker", "fieldcraft", "knowledge", "defence"]]
  ])("%s: обещание равно тому, что насчитал лист", async (_name, next) => {
    const a = await bought();
    const before = spent(a), promised = aptitudeRefund(a, next);
    expect(a.writes).toBe(0);
    expect(a.system.aptitudes).toEqual(["ws"]);

    await setAptitudes(a, next);
    expect(before - spent(a)).toBe(promised);
  });

  it("считает настоящую разницу, а не ноль", async () => {
    const a = await bought();
    // Сила Воли +10: враждебная 500 + 750 против дружественной 100 + 250; Талант 400 против 150.
    expect(aptitudeRefund(a, ["ws", "wp", "psyker"])).toBe(900 + 250);
    expect(aptitudeRefund(a, [])).toBe(-(500 - charImpCost(a, "ws", "simple")));
  });
});

describe("что даёт Склонность", () => {
  const library = [talent("Warp Sense", ["wp", "psyker"]), talent("Jaded", ["wp", "defence"]),
    talent("Sound Constitution / Крепкое Телосложение", ["t", "defence"])];

  it("перечисляет Характеристики, Навыки и число Талантов", () => {
    const priced = pricedByAptitudes(actor(), library);
    const psyker = aptitudeCovers("psyker", priced);
    expect(psyker.names).toContain("Сила Воли");
    expect(psyker.names).toContain("Психочутьё");
    expect(psyker.talents).toBe(1);
    expect(aptitudeCovers("wp", priced).names).not.toContain("Сила Воли");
    expect(aptitudeCovers("wp", priced).talents).toBe(2);
  });

  it("молчит о том, чью цену Склонности не меняют: Ремесло и Таланты с ценой из книги", () => {
    const priced = pricedByAptitudes(actor(), library);
    expect(aptitudeCovers("int", priced).names).not.toContain("Ремесло");
    expect(aptitudeCovers("t", priced).talents).toBe(0);
  });

  it("своя привязка Навыка сильнее книжной таблицы", () => {
    const own = actor({ aptitudeBinding: { skill: { command: ["wp", "offence"] } } });
    expect(aptitudeCovers("social", pricedByAptitudes(actor())).names).toContain("Командование");
    expect(aptitudeCovers("social", pricedByAptitudes(own)).names).not.toContain("Командование");
    expect(aptitudeCovers("offence", pricedByAptitudes(own)).names).toContain("Командование");
  });

  it("сравнивает наборы: подешевело и подорожало", () => {
    const priced = pricedByAptitudes(actor(), library);
    const d = aptitudeDiff(priced, ["ws"], ["wp", "psyker"]);
    expect(d.up.names).toContain("Сила Воли");
    expect(d.up.talents).toBe(2);
    expect(d.down.names).toEqual(expect.arrayContaining(["Рукопашная", "Парирование"]));
    expect(aptitudeDiff(priced, ["ws"], ["ws"])).toEqual({ up: { names: [], talents: 0 }, down: { names: [], talents: 0 } });
  });
});

describe("сколько можно отметить", () => {
  const four = ["ws", "bs", "s", "t"];

  it("в Мастере пятую Характеристику не добавить, снять и заменить можно", () => {
    expect(toggleAptitude(four, "ag", { strict: true })).toEqual(four);
    expect(toggleAptitude(four, "t", { strict: true })).toEqual(["ws", "bs", "s"]);
    expect(toggleAptitude(four, "offence", { strict: true })).toEqual([...four, "offence"]);
  });

  it("на листе лишнюю можно: её дают раса и Путь Изгоя; порядок всегда книжный", () => {
    expect(toggleAptitude(four, "ag")).toEqual([...four, "ag"]);
    expect(toggleAptitude(["psyker", "wp"], "ws")).toEqual(["ws", "wp", "psyker"]);
  });
});

describe("какую Склонность дал Путь Изгоя", () => {
  const eight = ["ws", "bs", "s", "t", "offence", "defence", "general", "finesse"];
  const outcast = { system: { paths: [{ key: "outcast" }] } };

  it.each([
    ["девятая на Пути",                 outcast,                   [...eight, "wp"], "wp", "",   "wp"],
    ["девятая без Пути",                { system: { paths: [] } }, [...eight, "wp"], "wp", "",   ""],
    ["восьмая на Пути — ещё своя",      outcast,                   eight,            "ws", "",   ""],
    ["отмеченная осталась в наборе",    outcast,                   [...eight, "wp"], "ws", "wp", "wp"],
    ["отмеченную сняли",                outcast,                   eight,            "wp", "wp", ""]
  ])("%s", (_name, a, draft, key, current, expected) => {
    expect(outcastPick(a, draft, key, current)).toBe(expected);
  });
});
