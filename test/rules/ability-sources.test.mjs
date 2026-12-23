// test/rules/ability-sources.test.mjs
// Вкладка «Черты»: группы по источнику, вложенность, подпись «кто выдал».

import { describe, it, expect } from "vitest";
import { groupTraitRows, sourceChip, traitGroupKey } from "../../module/rules/ability-sources.mjs";

const item = (id, type, name, by, source = "") =>
  ({ id, type, name, system: { source }, flags: { "warhammer-dbc": by ? { grantedByItem: by } : {} } });
const mapOf = (...items) => new Map(items.map(i => [i.id, i]));
const row = (...items) => ({ id: items[0].id, name: items[0].name, items });

const elite  = item("e", "eliteArchetype", "Rubric Sorcerer / Колдун Рубрики");
const rubric = item("t1", "trait", "1. Rubric / 1. Рубрика Аримана", "e");
const will   = item("t2", "trait", "Unnatural Willpower / Сверхъест. Воля", "t1");
const heart  = item("i1", "implant", "Secondary Heart / Второе сердце");
const ossmo  = item("i2", "implant", "Ossmodula / Оссмодула");
const str1   = item("t3", "trait", "Unnatural Strength / Сверхъест. Сила", "i1");
const str2   = item("t4", "trait", "Unnatural Strength / Сверхъест. Сила", "i2");
const legion = item("t5", "trait", "Legacy / Наследие", null, "Легион");
const lone   = item("t6", "trait", "Homebrew / Своя");
const all    = mapOf(elite, rubric, will, heart, ossmo, str1, str2, legion, lone);

describe("groupTraitRows", () => {
  it("порядок групп, вложенность под выдавшей Чертой и имя архетипа в заголовке", () => {
    const out = groupTraitRows([row(lone), row(str1, str2), row(will), row(legion), row(rubric)], all);
    expect(out.map(g => g.label)).toEqual([
      "Элитный архетип: Колдун Рубрики", "Раса, легион, родной мир", "Импланты", "Остальные"
    ]);
    expect(out[0].rows.map(r => [r.id, r.kid])).toEqual([["t1", false], ["t2", true]]);
    expect(out[0].count).toBe(2);
  });

  it("ни одна Черта не теряется, даже если источники замкнулись в круг", () => {
    const a = item("a", "trait", "A / А", "b"), b = item("b", "trait", "B / Б", "a");
    const out = groupTraitRows([row(a), row(b)], mapOf(a, b));
    expect(out.flatMap(g => g.rows).map(r => r.id).sort()).toEqual(["a", "b"]);
  });

  it("выдавшего уже нет на листе: Черта уходит в «Остальные»", () => {
    const orphan = item("o", "trait", "Orphan / Сирота", "gone");
    expect(traitGroupKey(orphan, mapOf(orphan))).toBe("other");
  });
});

describe("sourceChip", () => {
  it("один источник назван без номера, два перечислены, больше — посчитаны", () => {
    const third = item("t7", "trait", "Unnatural Strength / Сверхъест. Сила", "t1");
    expect(sourceChip([will], all)).toEqual({ text: "Рубрика Аримана", title: "Рубрика Аримана" });
    expect(sourceChip([str1, str2], all)).toEqual({ text: "Второе сердце, Оссмодула", title: "Второе сердце, Оссмодула" });
    expect(sourceChip([str1, str2, third], all)).toEqual({ text: "источников: 3", title: "Второе сердце, Оссмодула, Рубрика Аримана" });
    expect(sourceChip([lone], all)).toBeNull();
    expect(sourceChip([legion], all).text).toBe("Легион");
  });
});
