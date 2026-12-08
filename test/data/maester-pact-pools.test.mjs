// QA 07.12: «на Ст.4 максимум Культивации 4, а щит Прожектора стоит 5». Книга (core стр. 160,
// таблица «Макс. Культивации» 3/3/4/5/6/7, «Инъекции» 7/8/9/10/12/14): на Стадии 4 — 6 Культивации.
// Пулы складываются из Черт и всех купленных Стадий Пакта (Стадии покупаются по порядку);
// у актора с одной «Стадией 4» без 2–3 пул меньше книжного — это не персонаж по правилам.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "../support/foundry-stub.mjs";
import { PACKS_SRC } from "../support/pack-docs.mjs";
import { resourcePoolDefs } from "../../module/rules/resource-pools.mjs";
import { LIFE_VIRUS_TABLE, STAGE4_MENU, CULTIVATION_POOL, DOSES_POOL } from "../../module/rules/maester-talents.mjs";

const load = dir => fs.readdirSync(path.join(PACKS_SRC, dir)).filter(f => f.endsWith(".json") && f !== "_Folder.json")
  .map(f => JSON.parse(fs.readFileSync(path.join(PACKS_SRC, dir, f), "utf8")));
const traits = load("traits/Элитные_архетипы/Мейстер");
const talents = load("talents/Элитные_архетипы/Мейстер");
const named = (docs, n) => docs.find(d => d.name.startsWith(`${n} /`));
const actorAt = stage => ({ type: "character", system: {}, items: [named(traits, "Cultivation"), named(traits, "Life Virus"),
  ...Array.from({ length: stage }, (_, i) => named(talents, `Maester Pact Stage ${i + 1}`))] });

describe("пулы Мейстера по Стадиям Пакта (книга, стр. 160)", () => {
  for (let s = 0; s <= 5; s++) {
    it(`Стадия ${s}: Культивация ${LIFE_VIRUS_TABLE.cultivation[s]}, Инъекции ${LIFE_VIRUS_TABLE.doses[s]}`, () => {
      const defs = resourcePoolDefs(actorAt(s));
      expect(defs.get(CULTIVATION_POOL)?.max).toBe(LIFE_VIRUS_TABLE.cultivation[s]);
      expect(defs.get(DOSES_POOL)?.max).toBe(LIFE_VIRUS_TABLE.doses[s]);
    });
  }

  it("каждый пункт меню Стадии 4 по карману Мейстеру Стадии 4", () => {
    const max = resourcePoolDefs(actorAt(4)).get(CULTIVATION_POOL).max;
    expect(Math.max(...STAGE4_MENU.map(m => m.cost))).toBeLessThanOrEqual(max);
  });
});
