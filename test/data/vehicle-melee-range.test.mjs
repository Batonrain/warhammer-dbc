// QA 07.12: рукопашное оружие, встроенное в машины пака vehicles, было с дальностью 0, а в
// библиотеке vehicle-weapons и в Книге Машин — 2–7 («0-3» → 3). Рукопашная техники выходила короче книги.
import { describe, it, expect } from "vitest";
import path from "node:path";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const docs = dir => allPacksFiles().filter(f => path.relative(PACKS_SRC, f).startsWith(dir + path.sep))
  .map(f => JSON.parse(packFileText(f)));

describe("рукопашное оружие машин: дальность как в библиотеке", () => {
  it("встроенная копия = копия vehicle-weapons", () => {
    const lib = new Map(docs("vehicle-weapons").filter(j => j.system?.weaponClass === "melee").map(j => [j.name, Number(j.system.range)]));
    const bad = [];
    let seen = 0;
    for (const v of docs("vehicles")) {
      for (const it of v.items ?? []) {
        if (it.type !== "weapon" || it.system?.weaponClass !== "melee" || !lib.has(it.name)) continue;
        seen++;
        if (Number(it.system.range) !== lib.get(it.name)) bad.push(`${v.name} :: ${it.name} ${it.system.range} ≠ ${lib.get(it.name)}`);
      }
    }
    expect(seen).toBeGreaterThan(10);
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});
