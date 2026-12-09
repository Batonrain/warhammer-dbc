import { describe, it, expect } from "vitest";
import { activeRunicWeaveId, siblingRunicWeaves } from "../../module/rules/runic-weave.mjs";

describe("Рунические Вязи — какая активна", () => {
  it("одна вязь без позиции — активна сама по себе", () => {
    expect(activeRunicWeaveId([{ id: "a", wornPosition: "" }])).toBe("a");
  });

  it("внутренняя перекрывает внешнюю", () => {
    const weaves = [{ id: "outer", wornPosition: "outer" }, { id: "inner", wornPosition: "inner" }];
    expect(activeRunicWeaveId(weaves)).toBe("inner");
  });

  it("порядок в массиве не важен — внутренняя всё равно побеждает", () => {
    const weaves = [{ id: "inner", wornPosition: "inner" }, { id: "outer", wornPosition: "outer" }];
    expect(activeRunicWeaveId(weaves)).toBe("inner");
  });

  it("обе снаружи (не задано) — побеждает первая по порядку", () => {
    const weaves = [{ id: "first", wornPosition: "outer" }, { id: "second", wornPosition: "" }];
    expect(activeRunicWeaveId(weaves)).toBe("first");
  });

  it("пустой список — нет активной", () => {
    expect(activeRunicWeaveId([])).toBeNull();
    expect(activeRunicWeaveId(undefined)).toBeNull();
  });
});

describe("siblingRunicWeaves", () => {
  const weave = (id, installedOn) => ({ id, type: "runicWeave", system: { installedOn } });

  it("без installedOn — вязь одна сама с собой", () => {
    const w = weave("a", "");
    expect(siblingRunicWeaves([w], w)).toEqual([w]);
  });

  it("находит все вязи на том же предмете, включая себя", () => {
    const a = weave("a", "armor1");
    const b = weave("b", "armor1");
    const other = weave("c", "armor2");
    const gearItem = { id: "d", type: "gear", system: { gearCategory: "misc" } };
    const result = siblingRunicWeaves([a, b, other, gearItem], a);
    expect(result.map(w => w.id).sort()).toEqual(["a", "b"]);
  });
});

import { owlFeatherBonus, RUNE_OWNER_FLAG } from "../../module/rules/runic-weave.mjs";

describe("Совиное Перо: +15 псайкеру, чья руна в вязи, на силу с единственной целью — носителем", () => {
  const owl = owner => ({ type: "runicWeave", flags: { "warhammer-dbc": { [RUNE_OWNER_FLAG]: owner,
    mechanics: [{ entries: [{ kind: "capability", capabilityKey: "runicWeave.owlFeather" }] }] } } });
  const wearer = items => ({ uuid: "Actor.w", items });
  const has = (a, k) => (a.items ?? []).some(i => i.flags?.["warhammer-dbc"]?.mechanics?.[0]?.entries?.[0]?.capabilityKey === k);
  const psy = { uuid: "Actor.psy" };
  it("руна этого псайкера, цель одна — +15", () => expect(owlFeatherBonus(psy, [wearer([owl("Actor.psy")])], has)).toBe(15));
  it("руна другого псайкера или пустая — 0", () => {
    expect(owlFeatherBonus(psy, [wearer([owl("Actor.other")])], has)).toBe(0);
    expect(owlFeatherBonus(psy, [wearer([owl("")])], has)).toBe(0);
  });
  it("целей две — 0", () => expect(owlFeatherBonus(psy, [wearer([owl("Actor.psy")]), wearer([])], has)).toBe(0));
});

import "../support/foundry-stub.mjs";
import { ritualThreshold } from "../../module/apps/ritual-cast.mjs";

describe("Плоть от Плоти: оружие — фокус +60 для Проклятия на последнюю раненую им душу", () => {
  const fof = { id: "wv", type: "runicWeave", system: { installedOnType: "carrier", installedOn: "blade" },
    flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "capability", capabilityKey: "runicWeave.fleshOfFlesh" }] }] } } };
  const blade = victim => ({ id: "blade", name: "Атам", type: "weapon", system: { equipped: true },
    flags: { "warhammer-dbc": { fleshOfFleshTarget: victim } } });
  const ritualist = items => {
    const list = [...items]; list.get = id => list.find(i => i.id === id) ?? null;
    const a = { id: "boss", uuid: "Actor.boss", name: "Колдун", type: "character", items: list,
      system: { characteristics: { int: { total: 40, bonus: 4 } }, skills: {}, groupSkills: {} } };
    for (const i of list) i.parent = a;
    return a;
  };
  const R = over => ({ name: "Проклятие", type: "curse", skillValue: "", testChar: "int", gmMod: 0, assistants: 0,
    assistSacrificed: 0, assistBonus: 10, summon: {}, curseFam: "", curseSymp: {}, numerology: {}, numMod: 0, ...over });
  const target = uuid => { globalThis.game.user = { targets: new Set([{ actor: { uuid, name: "Жертва", type: "character" } }]) }; };

  it("цель — последняя раненая этим оружием: строка +60", () => {
    target("Actor.victim");
    const d = ritualThreshold(R(), ritualist([blade("Actor.victim"), fof]), null);
    expect(d.rows.some(r => r.label.includes("Плоть от Плоти") && r.val === 60)).toBe(true);
  });
  it("цель другая или вязи нет — строки нет", () => {
    target("Actor.other");
    expect(ritualThreshold(R(), ritualist([blade("Actor.victim"), fof]), null).rows.some(r => r.label.includes("Плоть"))).toBe(false);
    target("Actor.victim");
    expect(ritualThreshold(R(), ritualist([blade("Actor.victim")]), null).rows.some(r => r.label.includes("Плоть"))).toBe(false);
  });
  it("фокус +60 заменяет Симпатию «фокус», а не складывается с ней", () => {
    target("Actor.victim");
    const d = ritualThreshold(R({ curseSymp: { organ: true, targetHome: true } }), ritualist([blade("Actor.victim"), fof]), null);
    expect(d.rows.find(r => r.label === "Симпатия")?.val).toBe(30);
  });
});

import { owlFeatherSenseRules } from "../../module/rules/runic-weave.mjs";
describe("Совиное Перо: +30 Пси-чутью владельцу руны (галочка)", () => {
  const owl = (owner, system = { installedOn: "arm1" }) => ({ type: "runicWeave", system, flags: { "warhammer-dbc": { [RUNE_OWNER_FLAG]: owner,
    mechanics: [{ entries: [{ kind: "capability", capabilityKey: "runicWeave.owlFeather" }] }] } } });
  it("галочка за носителя вязи с руной этого псайкера; чужая руна и ненанесённая — нет", () => {
    const actors = [{ id: "w1", name: "Вирд", items: [owl("Actor.psy")] }, { id: "w2", name: "Б", items: [owl("Actor.x")] },
      { id: "w3", name: "В", items: [owl("Actor.psy", { installedOn: "" })] }];
    const r = owlFeatherSenseRules({ uuid: "Actor.psy" }, actors);
    expect(r).toHaveLength(1);
    expect(r[0].effects[0]).toMatchObject({ kind: "rollBonus", target: "skill:psyniscience", value: 30 });
    expect(r[0].effects[0].auto).toBeUndefined();
    expect(r[0].label).toContain("Вирд");
  });
});
