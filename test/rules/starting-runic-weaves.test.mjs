// test/rules/starting-runic-weaves.test.mjs — стартовые вязи оккультиста (core стр. 433, 9-core).
import { describe, it, expect } from "vitest";
import { startingRunicWeaveLines, parseGearEntry } from "../../module/rules/creation-gear.mjs";

describe("Стартовые Рунические вязи по Schol.Lore(Occult)", () => {
  it("+0 — одна до R0; +30 — четыре до R0..R3; без навыка — ничего", () => {
    expect(startingRunicWeaveLines("knows")).toEqual(["1 Руническая вязь (до R0)"]);
    expect(startingRunicWeaveLines("expert")).toHaveLength(4);
    expect(startingRunicWeaveLines("expert").at(-1)).toBe("1 Руническая вязь (до R3)");
    expect(startingRunicWeaveLines("untrained")).toEqual([]);
    expect(startingRunicWeaveLines(undefined)).toEqual([]);
  });
  it("строка разбирается выбором из пака вязей с потолком Редкости", () => {
    const [spec] = parseGearEntry("1 Руническая вязь (до R2)");
    expect(spec).toMatchObject({ kind: "pick", count: 1, packs: ["runic-weaves"], maxAvailability: 2 });
  });
});
