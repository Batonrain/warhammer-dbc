// test/rules/phantasm-field.test.mjs — Фантазм Поле (мод силового оружия, core стр. 223).
import { describe, it, expect } from "vitest";
import { phantasmRecipient, phantasmReach, hasActivePhantasm, phantasmCovers, phantasmMoraleRules,
  phantasmDistancesOnScene, PHANTASM_MORALE_BONUS } from "../../module/rules/phantasm-field.mjs";

const person = (race, per = 40, items = []) => ({ system: { race, characteristics: { per: { total: per } } }, items });
const fieldOn = (active = true, equipped = true) => [
  { id: "w", type: "weapon", system: { equipped } },
  { id: "m", type: "weaponMod", system: { installedOn: "w", activatable: true, active, effects: { phantasmField: true } } }
];

describe("Фантазм Поле", () => {
  it("люди и недочеловеки — да; Астартес и ксенос — нет", () => {
    expect(phantasmRecipient(person("human"))).toBe(true);
    expect(phantasmRecipient(person("ogryn"))).toBe(true);
    expect(phantasmRecipient(person("astartes"))).toBe(false);
    expect(phantasmRecipient(person("aeldari"))).toBe(false);
    expect(phantasmRecipient(person("human", 40, [{ type: "trait", name: "Astartes / Астартес" }]))).toBe(false);
  });

  it("радиус — ½P получателя", () => {
    expect(phantasmReach(person("human", 41))).toBe(20.5);
    expect(phantasmCovers(person("human", 40), [20])).toBe(true);
    expect(phantasmCovers(person("human", 40), [21])).toBe(false);
    expect(phantasmCovers(person("astartes", 40), [0])).toBe(false);
  });

  it("поле — только включённое на снаряжённом оружии", () => {
    expect(hasActivePhantasm({ items: fieldOn(true) })).toBe(true);
    expect(hasActivePhantasm({ items: fieldOn(false) })).toBe(false);
    expect(hasActivePhantasm({ items: fieldOn(true, false) })).toBe(false);
  });

  it("носитель — в своём поле (0 м); правило +5 к Морали", () => {
    const self = person("human", 30, fieldOn(true));
    expect(phantasmDistancesOnScene(self, null, () => 0)).toEqual([0]);
    const [rule] = phantasmMoraleRules(true);
    expect(rule.effects[0]).toMatchObject({ kind: "rollBonus", target: "morale", value: PHANTASM_MORALE_BONUS });
    expect(phantasmMoraleRules(false)).toEqual([]);
  });
});
