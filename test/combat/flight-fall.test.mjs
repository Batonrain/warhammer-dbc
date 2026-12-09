// test/combat/flight-fall.test.mjs — автопадение летящего (core-12-m п.11.2, стр. 30).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { flightFallTrigger } from "../../module/combat/movement-actions.mjs";

const flyer = alt => ({ system: { movement: { altitude: alt } } });
describe("автопадение", () => {
  it("новое Оглушение в полёте — падает; на земле и при уже наложенном — нет", () => {
    const ch = { system: { conditions: { stunned: 2 } } };
    expect(flightFallTrigger(flyer("high"), ch, {})).toBe("stunned");
    expect(flightFallTrigger(flyer("landed"), ch, {})).toBe("");
    expect(flightFallTrigger(flyer("low"), ch, { stunned: 1 })).toBe("");
  });
  it("Захват и Беспомощность тоже; посторонние Состояния — нет", () => {
    expect(flightFallTrigger(flyer("low"), { system: { conditions: { grappling: true } } })).toBe("grappling");
    expect(flightFallTrigger(flyer("low"), { system: { conditions: { helpless: true } } })).toBe("helpless");
    expect(flightFallTrigger(flyer("low"), { system: { conditions: { prone: true } } })).toBe("");
  });
});
