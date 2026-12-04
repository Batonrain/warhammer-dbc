// test/rules/shield-stealth.test.mjs — штрафы Скрытности от включённых щитов (стр. 241).
import { describe, it, expect } from "vitest";
import { shieldStealthRules } from "../../module/rules/shield-stealth.mjs";

const ff = (name, status = "active") => ({ id: name.slice(0, 4), type: "forcefield", name, system: { equipped: true, status } });
const sum = actor => shieldStealthRules(actor).flatMap(r => r.effects).filter(e => e.auto).reduce((n, e) => n + e.value, 0);

describe("Скрытность и щиты", () => {
  it("Рефрактор включён — −10; выключен или Археотеховый — 0", () => {
    expect(sum({ items: [ff("Refractor / Рефрактор")] })).toBe(-10);
    expect(sum({ items: [ff("Refractor / Рефрактор", "overloaded")] })).toBe(0);
    expect(sum({ items: [ff("Archeotech Refractor / Археотеховый Рефрактор")] })).toBe(0);
  });
  it("Мерцающие Робы — −20, плащ поверх снимает", () => {
    expect(sum({ items: [ff("Shimmering Robes / Мерцающие Робы")] })).toBe(-20);
    expect(sum({ items: [ff("Shimmering Robes / Мерцающие Робы"), { type: "armor", name: "Плащ", system: { equipped: true } }] })).toBe(0);
  });
  it("Генератор Силового Щита — −10 сам и −20 галочкой «в темноте»", () => {
    const r = shieldStealthRules({ items: [ff("Power Field Generator / Генератор Силового Щита")] }).flatMap(x => x.effects);
    expect(r.map(e => [e.value, !!e.auto])).toEqual([[-10, true], [-20, false]]);
  });
});
