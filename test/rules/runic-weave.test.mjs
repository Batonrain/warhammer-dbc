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
