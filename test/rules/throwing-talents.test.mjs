// test/rules/throwing-talents.test.mjs — метательное оружие (rules/throwing-talents.mjs).
import { describe, it, expect } from "vitest";
// Возврат QA 01.12: гранаты без RoF в данных (31 из 34 в паке, копии на листах)
// бросались без режима — попадание без кнопки урона. Книга (core стр. 187):
// у гранат RoF S/–/–. Запасной режим «Одиночный» для гранаты без RoF.
import { grenadeSingleFallback } from "../../module/rules/throwing-talents.mjs";
describe("граната без RoF — одиночный бросок", () => {
  it("граната с нулевыми RoF — да; с RoF или не граната — нет", () => {
    expect(grenadeSingleFallback({ weaponType: "grenade", rof_single: 0, rof_semi: 0, rof_full: 0 })).toBe(true);
    expect(grenadeSingleFallback({ weaponType: "grenade", rof_single: 1 })).toBe(false);
    expect(grenadeSingleFallback({ weaponType: "bolt", rof_single: 0 })).toBe(false);
  });
  it("окно атаки даёт «Одиночный» по запасному правилу", async () => {
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/sheets/attack-dialog.mjs", "utf8")).toMatch(/if \(sys\.rof_single > 0 \|\| grenadeSingleFallback\(sys\)\)/);
  });
  it("в паке у всех гранат есть одиночный режим", async () => {
    const { packDocuments } = await import("../support/pack-docs.mjs");
    const bad = packDocuments("weapons", "weapon").map(x => x.doc)
      .filter(d => d.system?.weaponType === "grenade" && grenadeSingleFallback(d.system)).map(d => d.name);
    expect(bad).toEqual([]);
  });
});
