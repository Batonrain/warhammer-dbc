// test/rules/blossom-strains.test.mjs — штаммы Цветения (Книга Болезней, стр. 29).
import { describe, it, expect } from "vitest";
import { activeStrains, strainAbsorption, strainCritGuard, strainPrCap, strainIgnoresFatigue,
  strainImmuneConditions, strainPainStupor, strainRules } from "../../module/rules/blossom-strains.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const WARP = "packs-src/diseases/Варп_болезни";
const sick = (strain, patron = false, t = 4) => {
  const a = { system: { patronGod: patron ? "nurgle" : "", characteristics: { t: { bonus: t } } }, items: [] };
  a.items.push({ type: "disease", name: `Цветение: ${strain}`, parent: a, system: { active: true, strain, immunePatron: "nurgle" } });
  return a;
};

describe("штаммы в паке", () => {
  it.each([["BlossomPoxus0001", "poxus"], ["BlossomMortus001", "mortus"], ["BlossomNecrosus1", "necrosus"],
    ["BlossomDolorus01", "dolorus"], ["BlossomTentarus1", "tentarus"], ["BlossomTechnoph1", "technophage"]])("%s — %s", (id, key) => {
    const s = packDocById(WARP, id).system;
    expect(s.strain).toBe(key);
    expect(s.immunePatron).toBe("nurgle");
  });
  it("Мортус: утренний тик даёт и Усталость", () => {
    expect(packDocById(WARP, "BlossomMortus001").system.periodicTests[0].fatigueGain).toBe(1);
  });
});

describe("больной и покровитель Нургла", () => {
  it("покровитель получает свои эффекты, хотя болезнь его «игнорирует»", () => {
    expect(activeStrains(sick("poxus", true))[0]).toMatchObject({ strain: "poxus", patron: true });
  });
  it("Поксус: больному −20 к социальным и PR ≤ 7; покровителю F/W +20, +49 против психосил, без Экстремального, крит −1−T.b/7", () => {
    expect(strainRules(sick("poxus")).flatMap(r => r.effects)).toEqual([expect.objectContaining({ target: "social", value: -20 })]);
    expect(strainPrCap(sick("poxus"))).toBe(7);
    expect(strainPrCap(sick("poxus", true))).toBeNull();
    const fx = strainRules(sick("poxus", true)).flatMap(r => r.effects);
    expect(fx.map(e => [e.target, e.value])).toEqual([["basedon:fel", 20], ["basedon:wp", 20], ["psychicPower", 29], ["basedon:wp", 29]]);
    expect(strainCritGuard(sick("poxus", true, 14))).toEqual({ noExtreme: true, critReduce: 3 });
    expect(strainCritGuard(sick("poxus", false))).toEqual({ noExtreme: false, critReduce: 0 });
  });
  it("Мортус покровителя: Усталость не действует, крафт +20", () => {
    expect(strainIgnoresFatigue(sick("mortus", true))).toBe(true);
    expect(strainIgnoresFatigue(sick("mortus"))).toBe(false);
    expect(strainRules(sick("mortus", true))[0].effects[0]).toMatchObject({ target: "skill:trade", value: 20 });
  });
  it("Некросус: больному без T.b/Machine и −1 AP; покровителю T.b всегда и Natural Armour +1 за Раунд до 7", () => {
    expect(strainAbsorption(sick("necrosus"))).toMatchObject({ noTbMachine: true, armourMinus: 1, tbAlways: false, naturalArmour: 0 });
    expect(strainAbsorption(sick("necrosus", true), { round: 3, inCombat: true }).naturalArmour).toBe(3);
    expect(strainAbsorption(sick("necrosus", true), { round: 12, inCombat: true }).naturalArmour).toBe(7);
    expect(strainAbsorption(sick("necrosus", true)).naturalArmour).toBe(1);
  });
  it("Долорус: больному ступор от ран; покровителю Страх, Шок, Подавление не действуют", () => {
    expect(strainPainStupor(sick("dolorus"))).toBe(true);
    expect(strainPainStupor(sick("dolorus", true))).toBe(false);
    expect([...strainImmuneConditions(sick("dolorus", true))]).toEqual(["shocked", "pinned"]);
    expect(strainRules(sick("dolorus", true))[0].effects[0]).toEqual({ kind: "grantFlag", target: "fear.immune" });
  });
  it("Технофаг покровителя: снаряжение не подвержено Haywire", () => {
    expect(strainRules(sick("technophage", true))[0].effects[0]).toEqual({ kind: "grantFlag", target: "weaponPropertyImmunity.haywire" });
  });
  it("выключенная болезнь ничего не даёт", () => {
    const a = sick("poxus"); a.items[0].system.active = false;
    expect(strainRules(a)).toEqual([]);
  });
});
