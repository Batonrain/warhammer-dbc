// test/rules/preomnor.test.mjs
//
// Преомнор (7-й орган Астартес): «дает бонус +20 к тестам Т против съеденных
// и выпитых ядов». Яды и орган — настоящие документы packs-src.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { allPackDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { rollPoisonResistTest } from "../../module/sheets/tabs/drugs.mjs";
import { applyAlcoholDrink } from "../../module/combat/alcohol.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";

const ORGAN = allPackDocuments("implants").map(d => d.doc).find(d => d.name.includes("Preomnor"));
const POISONS = allPackDocuments("chemistry").map(d => d.doc).filter(d => d.type === "drug" && d.system.drugCategory === "poison");
const byName = n => POISONS.find(d => d.name.startsWith(n));

const preomnor = (flags = { installed: true }) => ({ ...ORGAN, id: "organ", flags: { "warhammer-dbc": flags } });
function actor(items = []) {
  const list = [...items];
  list.get = () => null;
  return { name: "Десантник", type: "character", items: list, getFlag: () => undefined, setFlag: async () => {}, update: async () => {},
    system: { race: "astartes", fatigue: { value: 0 }, conditions: {}, characteristics: { t: { total: 40, bonus: 4 }, wp: { total: 40, bonus: 4 } } } };
}
const threshold = () => Number(/<label>Порог<\/label><b>(-?\d+)<\/b>/.exec(captured.chat.at(-1).content)[1]);
async function resist(poison, items) {
  resetCaptured(); captured.nextRoll = 50;
  await rollPoisonResistTest(actor(items), poison);
  return threshold();
}

beforeEach(() => { resetCaptured(); game.time = { worldTime: 0 }; });

describe("Преомнор: +20 к T против съеденных и выпитых ядов", () => {
  it("яд в еде — +20, источник подписан", async () => {
    const poison = byName("Deadly Poison");
    expect(poison.system.deliveryMethod).toBe("food");
    expect(await resist(poison, [preomnor()])).toBe(await resist(poison, []) + 20);
    await resist(poison, [preomnor()]);
    expect(captured.chat.at(-1).content).toContain("Преомнор");
  }, PACK_SCAN_TIMEOUT);

  it("яд через рану — прибавки нет", async () => {
    const poison = POISONS.find(d => d.system.deliveryMethod === "wound" && (d.system.poisonTestChar || "t") === "t");
    expect(poison).toBeTruthy();
    expect(await resist(poison, [preomnor()])).toBe(await resist(poison, []));
  }, PACK_SCAN_TIMEOUT);

  it("Сладкое Молоко бьёт по Воле, а Преомнор помогает только T", async () => {
    const poison = byName("Sweet Milk");
    expect(poison.system.poisonTestChar).toBe("wp");
    expect(await resist(poison, [preomnor()])).toBe(await resist(poison, []));
  }, PACK_SCAN_TIMEOUT);

  it("Мьёд отключает космодесантнику Преомнор — прибавки нет", async () => {
    const poison = byName("Mjod");
    expect(poison.system.deliveryMethod).toBe("food");
    expect(await resist(poison, [preomnor()])).toBe(await resist(poison, []));
  }, PACK_SCAN_TIMEOUT);

  it("алкоголь — выпитый яд", async () => {
    const drink = async items => { resetCaptured(); captured.nextRoll = 50; await applyAlcoholDrink(actor(items), { name: "Амасек", type: "drug" }); return threshold(); };
    expect(await drink([preomnor()])).toBe(await drink([]) + 20);
  });

  it("орган не установлен или отключён — прибавки нет", () => {
    const mods = flags => collectTestMods(actor([preomnor(flags)]), { kind: "skill", char: "t", poisonTest: true, poisonIngested: true }).total;
    expect(mods({ installed: true })).toBe(20);
    expect(mods({})).toBe(0);
    expect(mods({ installed: true, disabled: true })).toBe(0);
  });

  it("Toxic оружия — яд не съеден", () => {
    expect(collectTestMods(actor([preomnor()]), { kind: "skill", char: "t", poisonTest: true }).total).toBe(0);
  });
});
