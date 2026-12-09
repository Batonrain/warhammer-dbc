// test/data/tools-checkbox-mods.test.mjs — инструменты (core стр. 261, справка «Инструменты» раздел 1):
// условные бонусы — галочкой в окне теста, по умолчанию выключены (иначе «капают на любой тест»).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const NS = "warhammer-dbc";
const files = fs.readdirSync("packs-src/tools", { recursive: true }).map(f => path.join("packs-src/tools", String(f))).filter(f => f.endsWith(".json"));
const doc = re => JSON.parse(fs.readFileSync(files.find(f => re.test(f.replaceAll("\\", "/"))), "utf8"));
const mods = j => (j.flags?.[NS]?.mechanics ?? []).flatMap(g => g.entries).filter(e => e.kind === "testMod");

describe("Инструменты: галочки в окне теста", () => {
  const cases = [
    [/Auspex___/, "awareness", { common: 20, good: 30 }],
    [/Investigator_Kit/, "awareness", { common: 20, good: 30, best: 40 }],
    [/Reductor/, "medicae", { common: 30 }],
    [/Medkit/, "medicae", { poor: 10, common: 20 }],
    [/Multi_Key/, "security", { common: 20 }],
    [/Combi_Tool/, "techUse", { common: 10, good: 15, best: 20 }]
  ];
  for (const [re, skill, byQ] of cases) {
    it(`${re.source}: ${skill} по Качеству, без автоприменения`, () => {
      const list = mods(doc(re));
      expect(list.length).toBeGreaterThan(0);
      for (const e of list) {
        expect(e.modAuto).toBe(false);
        // askOnly: в бросках без окна (Пытка, Мораль) галочка не складывается сама (возврат QA тред #24).
        expect(e.askOnly).toBe(true);
        expect(e.modScope).toBe("skill");
        expect(e.skillKey).toBe(skill);
      }
      for (const [q, v] of Object.entries(byQ)) {
        const hit = list.filter(e => !e.when?.quality?.length || e.when.quality.includes(q));
        expect(hit.map(e => e.value)).toEqual([v]);
      }
    });
  }
  it("Раздирающий Комплект и Душеклеть — область «ритуал»", () => {
    expect(mods(doc(/Rendering_Kit/))[0]).toMatchObject({ modScope: "ritual", value: 10, modAuto: false });
    expect(mods(doc(/Castrian_Soulcage/))[0]).toMatchObject({ modScope: "ritual", value: 20, modAuto: false });
  });
});
