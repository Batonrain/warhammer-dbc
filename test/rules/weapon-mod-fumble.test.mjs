// test/rules/weapon-mod-fumble.test.mjs — Критический Провал и Power Field от модов (справка «Моды оружия» И-4, core стр. 207).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { fumbleCrit, powerFieldChance, stormFumbleLocation, sameModAttackPenalty } from "../../module/rules/weapon-mod-fumble.mjs";
import { criticalOutcome } from "../../module/rules/roll-outcome.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";

const mod = (effects, name = "Мод") => ({ id: name, type: "weaponMod", name, system: { installedOn: "w1", requiresWorn: [], effects } });
const actorWith = (...mods) => ({ id: "a", items: Object.assign([...mods], { filter: f => mods.filter(f) }) });
const flail = { id: "w1", system: {} };

describe("Предел Критических Провалов", () => {
  it("Дополнительная Голова −2 (две — −4), Открытый Механизм −5", () => {
    const head = getModEffects(actorWith(mod({ fumbleShift: 2 }, "Голова1"), mod({ fumbleShift: 2 }, "Голова2")), flail);
    expect(head.fumbleShift).toBe(4);
    expect(criticalOutcome(92, fumbleCrit(undefined, head)).failure).toBe(true);
    expect(criticalOutcome(91, fumbleCrit(undefined, head)).failure).toBe(false);
    expect(criticalOutcome(94, fumbleCrit(undefined, { fumbleShift: 2 })).failure).toBe(true);
    expect(criticalOutcome(93, fumbleCrit(undefined, { fumbleShift: 2 })).failure).toBe(false);
    expect(criticalOutcome(91, fumbleCrit(undefined, { fumbleShift: 5 })).failure).toBe(true);
    // правило со своим failExtra складывается со сдвигом мода
    expect(fumbleCrit({ failExtra: 1, successExtra: 2 }, { fumbleShift: 2 })).toEqual({ failExtra: 3, successExtra: 2 });
    expect(fumbleCrit({ failExtra: 1 }, {})).toEqual({ failExtra: 1 });
  });
});

describe("Power Field", () => {
  it("75% обычно; Штормовое Поле — 100%; Открытый Механизм без Reinforced — 100%", () => {
    expect(powerFieldChance({}, {})).toBe(75);
    expect(powerFieldChance({ stormField: true }, {})).toBe(100);
    expect(powerFieldChance({}, { powerFieldFragile: true })).toBe(100);
    expect(powerFieldChance({}, { powerFieldFragile: true }, true)).toBe(75);
    expect(powerFieldChance(null, null)).toBe(75);
  });
  it("Штормовое Поле бьёт по руке, которой держат; в двух — случайная", () => {
    expect(stormFumbleLocation("left", 1)).toBe("Л. Рука");
    expect(stormFumbleLocation("right", 9)).toBe("П. Рука");
    expect(stormFumbleLocation("", 3)).toBe("П. Рука");
    expect(stormFumbleLocation("", 8)).toBe("Л. Рука");
  });
});

describe("Депульсор: −10 по таким же", () => {
  it("штраф, только если на оружии цели такой же мод", () => {
    const fx = getModEffects(actorWith(mod({ vsSameModAttackMod: -10 }, "Депульсорные Предохранители")), flail);
    expect(sameModAttackPenalty(fx.vsSameMod, ["Депульсорные Предохранители"])).toBe(-10);
    expect(sameModAttackPenalty(fx.vsSameMod, ["Прицел"])).toBe(0);
    expect(sameModAttackPenalty([], ["Депульсорные Предохранители"])).toBe(0);
  });
});

describe("пак: моды И-4", () => {
  const fx = n => allPackDocuments("weapon-mods").find(d => d.doc.name.startsWith(n))?.doc.system.effects;
  it("числа из книги", () => {
    expect(fx("Extra Head").fumbleShift).toBe(2);
    expect(fx("Open Mechanism")).toMatchObject({ fumbleShift: 5, swiftExtraHits: 1, powerFieldFragile: true });
    expect(fx("Depulsor Safeties")).toMatchObject({ fumbleSelfHitOn100Only: true, vsSameModAttackMod: -10 });
    expect(fx("Storm Field")).toMatchObject({ stormField: true, damageMod: 2, penMod: 2 });
  });
});
