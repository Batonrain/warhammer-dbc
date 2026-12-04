// test/combat/infamy-boost.test.mjs
// core-10 п.3 (стр. 438, вопрос 25, макет одобрен Сергеем 28.11): Усиление за Очки
// Бесчестия заявляется до броска — поле в окне, +10 за каждое, Тзинчу недоступно.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { usesInfamyBoostField, infamyBoostBonus, infamyBoostOptions } from "../../module/rules/infamy-boost.mjs";
import { infamyBoostRowHtml, readInfamyBoost, spendInfamyBoost } from "../../module/combat/infamy-boost.mjs";

const actor = ({ alignment = "heretic", patronGod = "khorne", pool = 3, race = "human" } = {}) => {
  const a = { name: "Чемпион", type: "character", items: [], flags: {},
    system: { alignment, patronGod, race, fate: { value: pool, max: 5 }, characteristics: { inf: { total: 40, bonus: 4 } }, corruption: { value: 10 } },
    getFlag: () => undefined, update: async d => { if ("system.fate.value" in d) a.system.fate.value = d["system.fate.value"]; } };
  return a;
};

describe("Усиление до броска", () => {
  it("поле — только у Хаоситов с Бесчестием; не у Судьбы и не у Боли Друкхари", () => {
    expect(usesInfamyBoostField(actor())).toBe(true);
    expect(usesInfamyBoostField(actor({ alignment: "loyalist" }))).toBe(false);
    expect(usesInfamyBoostField(actor({ race: "drukhari" }))).toBe(false);
  });
  it("+10 за каждое; список 0…пул", () => {
    expect(infamyBoostBonus(3)).toBe(30);
    expect(infamyBoostOptions(2)).toEqual([0, 1, 2]);
  });
  it("строка окна: список по пулу; у Тзинчита — недоступна с подсказкой", () => {
    const html = infamyBoostRowHtml(actor());
    expect(html).toContain('name="infamyBoost"');
    expect(html).toContain('value="3"');
    const tz = infamyBoostRowHtml(actor({ patronGod: "tzeentch" }));
    expect(tz).toContain("disabled");
    expect(infamyBoostRowHtml(actor({ alignment: "loyalist" }))).toBe("");
  });
  it("чтение формы и списание 2 Очков", async () => {
    // Заглушка getProperty не читает путь — здесь нужен настоящий (пул system.fate.value).
    const prev = foundry.utils.getProperty;
    foundry.utils.getProperty = (o, p) => p.split(".").reduce((x, k) => x?.[k], o);
    const form = { querySelector: () => ({ value: "2" }) };
    expect(readInfamyBoost(form)).toBe(2);
    const a = actor();
    const r = await spendInfamyBoost(a, 2);
    expect(r).toMatchObject({ bonus: 20, poolValue: 1 });
    expect(a.system.fate.value).toBe(1);
    foundry.utils.getProperty = prev;
  });
});
