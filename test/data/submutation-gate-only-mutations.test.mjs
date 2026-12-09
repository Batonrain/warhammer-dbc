// QA 07.12 (wdbc-maxef): у Черты «Чародейский Барьер» запись выдачи щита была с гейтом
// субмутации «1» — у Черты нет таблицы субмутаций, гейт никогда не проходит (rules/mech-when.mjs),
// щит не выдавался. Гейт субмутации имеет смысл только у Мутаций.
import { describe, it, expect } from "vitest";
import path from "node:path";
import { allPacksFiles, packFileText, PACKS_SRC, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";

const walk = a => (a || []).flatMap(e => e.entries ? walk(e.entries) : e.group?.entries ? walk(e.group.entries) : [e]);

describe("гейт субмутации — только у Мутаций", () => {
  it("ни одна не-Мутация не ждёт субмутацию", () => {
    const bad = [];
    for (const full of allPacksFiles()) {
      const text = packFileText(full);
      if (!text.includes("\"submutations\"")) continue;
      const j = JSON.parse(text);
      if (j.type === "mutation") continue;
      if (walk(j.flags?.["warhammer-dbc"]?.mechanics).some(e => (e.when?.submutations || []).some(Boolean)))
        bad.push(path.relative(PACKS_SRC, full));
    }
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});
