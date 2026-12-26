// test/data/tech-powers-zh.test.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Пачка Ж (127-7-core): эффекты Техночудес из книги (стр. 376–392) записями
//  Конструктора в паке. Сторож: у каждого чуда пачки есть записи нужного вида,
//  а записи «живого запроса» (возможности, модификаторы, перебросы) дают правила.
//  Долговечные (Характеристика, SPD, AP, Черты) проверяются по самой записи.
// ════════════════════════════════════════════════════════════════════════════

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";

const NS = "warhammer-dbc";
const entriesOf = d => (d.flags?.[NS]?.mechanics ?? []).flatMap(g => g.entries ?? []);

// en-имя → что должно быть в записях: [kind, проверка записи]
const EXPECT = {
  "Doctrina Bakhan": [["capability", e => e.capabilityKey === "drugs.afterEffectAddictionImmune"]],
  "Rite of Pure Thought": [["capability", e => e.capabilityKey === "fear.immune"], ["capability", e => e.capabilityKey === "panic.immune"]],
  "Rite of Machine's Clarity": [["capability", e => e.capabilityKey === "suppression.immune"]],
  "EFM Speed": [["movement", e => e.movementTarget === "spd" && e.movementValue === "ceil(int/2)"]],
  "EFM Fortitude": [["armour", e => e.armourLocation === "leftLeg" && e.armourValue === "ceil(int/2)"]],
  "Psalm of the Iron Spider": [["trait", e => /Crawler/.test(e.sourceName)], ["trait", e => /Quadruped/.test(e.sourceName) && e.rating === "2"]],
  "Rite of Open Mind": [["testMod", e => e.skillKey === "scrutiny" && e.value === "x*5"]],
  "Runic Aegis": [["reroll", e => e.rerollScope === "psychicDirect"]],
  "Psalm of the Singing Blades": [["attackProp", e => e.apKey === "resonant" && e.apScope === "unarmed"]],
  "Runic Redoubt": [["aura", e => e.sourceUuid.endsWith("RunicRedoubtWard") && e.auraRadius === "ceil(int/2)"]],
  "Sanctus Purge": [["testMod", e => e.modScope === "poison" && e.value === "int*3"], ["testMod", e => e.modScope === "disease"]],
  // Решение Сергея 25.12 (А): бонус к Характеристике при бионике или металлической броне (test/rules/lorentic-doctrine.test.mjs).
  "Doctrina Lorentica": [["characteristic", e => e.charKey === "bs" && e.value === "int*2" && e.when?.predicates?.bionicOrMetalArmour === true]],
  "Doctrina Praxis": [["reroll", e => e.rerollScope === "evasion"]],
  "Doctrina Cestica": [["reroll", e => e.rerollScope === "char" && e.rerollChar === "s"]],
  "EFM Potence": [["characteristic", e => e.charKey === "s" && e.value === "int*3"], ["trait", e => /Unnatural Strength/.test(e.sourceName)]]
};

describe("Пачка Ж: эффекты Техночудес записями", () => {
  const docs = packDocuments("tech-powers", "techPower").map(x => x.doc);
  const byEn = new Map(docs.map(d => [d.name.split(" / ")[0], d]));

  it("у каждого чуда пачки — записи нужного вида", () => {
    const bad = [];
    for (const [en, checks] of Object.entries(EXPECT)) {
      const d = byEn.get(en);
      if (!d) { bad.push(`${en}: нет в паке`); continue; }
      for (const [kind, ok] of checks)
        if (!entriesOf(d).some(e => e.kind === kind && ok(e))) bad.push(`${en}: нет записи ${kind}`);
    }
    expect(bad).toEqual([]);
  }, PACK_SCAN_TIMEOUT);

  it("Открытый Разум: «x» подставляется выбранным X цены", () => {
    const d = structuredClone(byEn.get("Rite of Open Mind"));
    d.system.xValue = 3;
    const rules = rulesFromItemMechanics([d]);
    const scr = rules.flatMap(r => r.effects).find(ef => ef.target?.includes?.("scrutiny"));
    expect(scr?.formula).toBe("3*5");
  }, PACK_SCAN_TIMEOUT);

  it("Проклятья и Молитвы брони — шаблон по высокотехнологичной броне, ½I.b против двух типов урона", () => {
    const want = { "Maledict of Rust": ["subtract", ["impact", "rending"]], "Maledict of Cracks": ["subtract", ["energy", "blast"]],
      "Prayer of Ceramite": ["add", ["energy", "blast"]], "Prayer of Plasteel": ["add", ["impact", "rending"]] };
    for (const [en, [op, types]] of Object.entries(want)) {
      const z = byEn.get(en)?.flags?.[NS]?.techZone;
      expect(z?.who, en).toBe("highTechArmour");
      expect(z.entries.map(e => [e.kind, e.op, e.absorptionTarget, e.absorptionValue]), en)
        .toEqual(types.map(t => ["absorption", op, `vsType:${t}`, "ceil(int/2)"]));
    }
  }, PACK_SCAN_TIMEOUT);

  it("Смазка и Заклинивание — шаблон сдвигает Пределы оружия", () => {
    expect(byEn.get("Blessing of Lubrication")?.flags?.[NS]?.techZone?.weapon).toEqual({ crit: 5, jam: 10 });
    expect(byEn.get("Maledict of Jamming")?.flags?.[NS]?.techZone?.weapon).toEqual({ crit: -20, jam: -20 });
  }, PACK_SCAN_TIMEOUT);

  it("ЭФМ Могущество — срок «до начала следующего Хода», Процесса нет", () => {
    const s = byEn.get("EFM Potence").system;
    expect([s.process, s.activeDuration, s.activeUnit]).toEqual([false, "1", "round"]);
  }, PACK_SCAN_TIMEOUT);
});

describe("Санктус Чистка: области яда и болезни в правилах", () => {
  it("записи дают rollBonus на poison и disease", () => {
    const d = packDocuments("tech-powers", "techPower").map(x => x.doc).find(x => x.name.startsWith("Sanctus Purge"));
    const targets = rulesFromItemMechanics([d]).flatMap(r => r.effects).map(e => e.target);
    expect(targets).toEqual(expect.arrayContaining(["poison", "disease"]));
  }, PACK_SCAN_TIMEOUT);
});
