// test/rules/talent-group-price.test.mjs
//
// Культура легиона и субрасы красят целую Группу Талантов (gbq7): Экзорцисты
// берут «Пси-стойкость» как дружественную, Повелители Ночи «Смелость» как
// враждебную. Группа — папка библиотеки. Каталог передавал её документом, а
// сравнивали её со строкой; пересчёт цен не передавал вовсе. Группу теперь
// находит сама talentCategory по имени Таланта.

import "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { talentCategory } from "../../module/sheets/item-picker.mjs";
import { talentCost } from "../../module/apps/duplicate-refund.mjs";
import { recalcAllAdvanceCosts } from "../../module/sheets/tabs/advance.mjs";
import { refreshTalentGroupIndex } from "../../module/rules/duplicate-grants.mjs";
import { LEGIONS } from "../../module/constants/legions.mjs";
import { TALENT_COST } from "../../module/constants/advancement.mjs";
import { clearRuleSources, registerRuleSource, getRuleSources } from "../../module/rules/sources.mjs";

const saved = getRuleSources();
const pack = (list) => ({
  getIndex: async () => list.map(([name, folder]) => ({ name, folder, system: { tier: 1 } })),
  folders: { get: name => ({ name }) }
});

beforeEach(async () => {
  clearRuleSources();
  globalThis.game.packs = new Map([["warhammer-dbc.talents", pack([
    ["Test Ward / Проба Стойкости", "Пси-стойкость"], ["Test Nerve / Проба Смелости", "Смелость"],
    ["Test Rush / Проба Берсерка", "Берсерк"], ["Cold Fury / Холодная Ярость", "Берсерк"], ["Test Plain / Проба", "Общие"]
  ])]]);
  await refreshTalentGroupIndex();
});
afterEach(async () => {
  globalThis.game.packs = undefined;
  await refreshTalentGroupIndex();
  clearRuleSources();
  for (const [key, fn] of saved) registerRuleSource(key, fn);
});

const actorOf = (legion, chapter = "", items = []) => ({
  system: { aptitudes: [], characteristics: {}, skills: {}, groupSkills: {}, geneSeed: { legion, chapter }, patronGod: "", race: "astartes" }, items
});
/** Орден по ключу: в каком он легионе, знает сам список. */
const LEGION_OF = chapter => actorOf(LEGIONS.find(l => l.chapters.some(c => c.id === chapter)).id, chapter);
const talent = name => ({ id: "t1", type: "talent", name, system: { tier: 1, aptitudes: [], purchased: true, cost: 0 } });

describe("Группа Талантов в культуре легиона", () => {
  it("Экзорцисты: Пси-стойкость дружественная, остальное решают Склонности", () => {
    expect(talentCategory(actorOf("VII", "exorcists"), "Test Ward / Проба Стойкости")).toBe("ally");
    expect(talentCategory(actorOf("VII", "exorcists"), "Test Plain / Проба")).toBeNull();
  });

  it("Повелители Ночи: Смелость враждебная", () => {
    expect(talentCategory(actorOf("VIII"), "Test Nerve / Проба Смелости")).toBe("enemy");
  });

  it("Повелители Железа: Берсерк враждебный, кроме названных исключений", () => {
    const iron = LEGION_OF("ironlords");
    expect(talentCategory(iron, "Test Rush / Проба Берсерка")).toBe("enemy");
    expect(talentCategory(iron, "Cold Fury / Холодная Ярость")).toBeNull();
  });

  it("цена после пересчёта и возврат за дубль те же, что в каталоге", async () => {
    const item = talent("Test Ward / Проба Стойкости"), actor = actorOf("VII", "exorcists", [item]);
    expect(talentCost(actor, item)).toBe(TALENT_COST.ally[0]);
    let written = null;
    actor.updateEmbeddedDocuments = async (_type, list) => { written = list; };
    await recalcAllAdvanceCosts(actor);
    expect(written).toEqual([{ _id: "t1", "system.cost": TALENT_COST.ally[0] }]);
  });

  it("группа из правила субрасы («группа:Скорость» Серых Людей) работает для Талантов", () => {
    registerRuleSource("test", () => [{ id: "t", when: {},
      effects: [{ kind: "grantAptitudeOverride", scope: "talent", match: "группа:Берсерк", align: "ally" }] }]);
    expect(talentCategory(actorOf(""), "Test Rush / Проба Берсерка")).toBe("ally");
    expect(talentCategory(actorOf(""), "Test Plain / Проба")).toBeNull();
  });
});
