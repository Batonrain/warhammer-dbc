// Пожар и разгерметизация узлов корабля (Книга Пустоты v4, гл. V, V5-9).
import { describe, it, expect } from "vitest";
import { nodeStateEvent, fireTurnEnd, crewAfterLoss, NODE_STATE_LOSSES } from "../../module/rules/ship-node-states.mjs";

describe("события узла", () => {
  it("загорелся — пожар; разгерметизирован — разгерметизация; горящий выстужен — особые потери", () => {
    expect(nodeStateEvent({}, { onFire: true })).toBe("fire");
    expect(nodeStateEvent({}, { depressurized: true })).toBe("depressurized");
    expect(nodeStateEvent({ onFire: true }, { onFire: false, depressurized: true })).toBe("vent");
    expect(nodeStateEvent({ onFire: true }, { onFire: false })).toBe("");
    expect(NODE_STATE_LOSSES.vent).toMatchObject({ cp: "1d5", cm: "2d10" });
  });
});

describe("конец СХ корабля", () => {
  it("горящий узел повреждён и гаснет; уничтоженный не «чинится» до повреждённого; не горящие не трогаются", () => {
    const { updates, burnt } = fireTurnEnd([
      { id: "a", name: "Мостик", system: { onFire: true, status: "intact" } },
      { id: "b", name: "Арсенал", system: { onFire: true, status: "destroyed" } },
      { id: "c", name: "Трюм", system: { onFire: false, status: "intact" } }
    ]);
    expect(updates).toEqual([
      { _id: "a", "system.onFire": false, "system.status": "damaged" },
      { _id: "b", "system.onFire": false }
    ]);
    expect(burnt).toEqual(["Мостик", "Арсенал"]);
  });
  it("потери экипажа не уводят CP/CM ниже нуля", () => {
    expect(crewAfterLoss({ population: 3, morale: 50 }, 5, 7)).toEqual({ "system.crew.population": 0, "system.crew.morale": 43 });
  });
});
