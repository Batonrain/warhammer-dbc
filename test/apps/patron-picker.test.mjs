// test/apps/patron-picker.test.mjs
//
// Окно «Покровитель» (лист и Мастер создания). До сохранения оно обещает, сколько
// опыта вернётся и что подешевеет; лист обязан насчитать ровно столько же.

import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { patronRefund, recalcAllAdvanceCosts } from "../../module/sheets/tabs/advance.mjs";
import { chooseGod, chooseStereotype, needsStereotype, patronDiff, patronPrices } from "../../module/apps/patron-picker.mjs";

const talent = (name, extra = {}) =>
  ({ id: name, name, type: "talent", system: { tier: 1, aptitudes: [], purchased: true, cost: 0, specialization: "", ...extra } });

function actor(system = {}, items = []) {
  const a = {
    system: { aptitudes: [], characteristics: {}, skills: {}, groupSkills: {}, pricingModeOverride: "patronage", patronGod: "", patronStereotype: "", ...system },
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

/** Берсерк Кхорна с покупками всех видов; цены стоят по его нынешнему богу. */
async function bought(mode = "patronage") {
  const a = actor({
    pricingModeOverride: mode, aptitudes: ["s", "psyker"], patronGod: "khorne", patronStereotype: "khorne-berserker",
    characteristics: { s: { improvement: "average" }, wp: { improvement: "simple" }, ag: { improvement: "simple", cost: 77, costManual: true } },
    skills: { parry: { rank: "trained" }, dodge: { rank: "knows" } },
    groupSkills: {
      forbiddenLore: [{ specialty: "Heresy", rank: "trained", char: "int" }],
      trade:         [{ specialty: "Оружейник", rank: "knows", char: "int" }]
    }
  }, [talent("Berserk Charge"), talent("Warp Sense")]);
  await recalcAllAdvanceCosts(a);
  a.writes = 0;
  return a;
}

/** То же, что делает лист: запись бога, затем пересчёт из хука updateActor. */
async function save(a, { god, stereotype }) {
  await a.update({ "system.patronGod": god, "system.patronStereotype": stereotype });
  await recalcAllAdvanceCosts(a);
}

describe("возврат опыта до сохранения", () => {
  const picks = [
    ["враждебный бог", { god: "slaanesh", stereotype: "slaanesh-hedonist" }],
    ["другой бог", { god: "tzeentch", stereotype: "tzeentch-warlock" }],
    ["другой стереотип", { god: "khorne", stereotype: "khorne-vanguard" }],
    ["Неделимый", { god: "undivided", stereotype: "" }]
  ];
  it.each(picks.flatMap(p => [["patronage", ...p], ["mixed", ...p]]))("%s, %s: обещание равно тому, что насчитал лист", async (mode, _name, pick) => {
    const a = await bought(mode);
    const before = spent(a), promised = patronRefund(a, pick);
    expect(a.writes).toBe(0);
    expect([a.system.patronGod, a.system.patronStereotype]).toEqual(["khorne", "khorne-berserker"]);

    await save(a, pick);
    expect(before - spent(a)).toBe(promised);
    expect(promised).not.toBe(0);
  });

  it("при ценах по Склонностям бог ничего не возвращает и не отнимает", async () => {
    expect(patronRefund(await bought("aptitude"), { god: "slaanesh", stereotype: "" })).toBe(0);
  });
});

describe("что подешевеет", () => {
  const none = { up: { names: [], talents: 0 }, down: { names: [], talents: 0 } };

  it("бог двигает Навыки, стереотип Характеристики", () => {
    const a = actor(), at = pick => patronPrices(a, pick);
    const d = patronDiff(at({ god: "", stereotype: "" }), at({ god: "khorne", stereotype: "khorne-berserker" }));
    expect(d.up.names).toEqual(expect.arrayContaining(["Сила", "Парирование", "Командование"]));
    expect(d.down.names).toEqual(expect.arrayContaining(["Сила Воли", "Товарищество", "Уклонение"]));
    expect(d.up.names).not.toContain("Ремесло");
    expect(patronDiff(at({ god: "khorne", stereotype: "" }), at({ god: "khorne", stereotype: "" }))).toEqual(none);
  });

  it("при ценах по Склонностям не меняется ничего", () => {
    const a = actor({ pricingModeOverride: "aptitude" });
    expect(patronDiff(patronPrices(a, { god: "", stereotype: "" }), patronPrices(a, { god: "nurgle", stereotype: "" }))).toEqual(none);
  });
});

describe("выбор", () => {
  const start = { god: "khorne", stereotype: "khorne-smith" };

  it("чужой стереотип с новым богом не остаётся, при возврате к прежнему богу встаёт свой", () => {
    expect(chooseGod(start, "nurgle", start)).toEqual({ god: "nurgle", stereotype: "" });
    expect(chooseGod({ god: "nurgle", stereotype: "nurgle-immortal" }, "khorne", start)).toEqual(start);
    expect(chooseGod(start, "khorne", start)).toEqual(start);
  });

  it("стереотип берут только у выбранного бога", () => {
    expect(chooseStereotype(start, "khorne-vanguard")).toEqual({ god: "khorne", stereotype: "khorne-vanguard" });
    expect(chooseStereotype(start, "nurgle-immortal")).toEqual(start);
  });

  it("стереотип обязателен, пока он участвует в цене", () => {
    expect(needsStereotype("patronage", { god: "nurgle", stereotype: "" })).toBe(true);
    expect(needsStereotype("mixed", { god: "nurgle", stereotype: "nurgle-immortal" })).toBe(false);
    expect(needsStereotype("patronage", { god: "undivided", stereotype: "" })).toBe(false);
    expect(needsStereotype("aptitude", { god: "nurgle", stereotype: "" })).toBe(false);
  });
});
