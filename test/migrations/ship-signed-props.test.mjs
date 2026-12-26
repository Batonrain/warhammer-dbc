// test/migrations/ship-signed-props.test.mjs
//
// Книга Пустоты v4 (V2-3): «отрицательные» Свойства кораблей → Свойства со
// знаком. Чистая функция патча, без Foundry.

import { describe, it, expect } from "vitest";
import { signedPropsPatch, SIGNED_PROPS } from "../../module/migrations/ship-signed-props.mjs";
import { SHIP_PROPERTIES } from "../../module/constants/ship-properties.mjs";

const node = (shipProps, flags) => ({ type: "component", system: { shipProps }, ...(flags ? { flags } : {}) });

describe("перевод Свойств кораблей на знак", () => {
  it("Slowed (2) → Fast (−2), Weak Spirit (1) → Enduring Spirit (−1); прочее не трогается", () => {
    const patch = signedPropsPatch(node([{ key: "slowed", rating: 2 }, { key: "aimer", rating: 5 }, { key: "weakSpirit", rating: "1" }]));
    expect(patch["system.shipProps"]).toEqual([{ key: "fast", rating: -2 }, { key: "aimer", rating: 5 }, { key: "enduringSpirit", rating: -1 }]);
  });

  it("Effective Distance → Long Range, знак тот же, тип орудия — подписью", () => {
    const patch = signedPropsPatch(node([{ key: "effectiveDistance", rating: 3, rating2: "macrobattery" }]));
    expect(patch["system.shipProps"]).toEqual([{ key: "longRange", rating: 3, rating2: "Макробатарея" }]);
  });

  it("опора «Обновить мир» догоняется тем же переводом", () => {
    const flags = { "warhammer-dbc": { contentSync: { baseline: { shipProps: [{ key: "clumsy", rating: 5 }] } } } };
    const patch = signedPropsPatch(node([{ key: "clumsy", rating: 5 }], flags));
    expect(patch["flags.warhammer-dbc.contentSync.baseline.shipProps"]).toEqual([{ key: "maneuverable", rating: -5 }]);
  });

  it("идемпотентна и не трогает чужие типы предметов", () => {
    expect(signedPropsPatch(node([{ key: "fast", rating: -2 }]))).toBeNull();
    expect(signedPropsPatch({ type: "weapon", system: { shipProps: [{ key: "slowed", rating: 1 }] } })).toBeNull();
    expect(signedPropsPatch({ type: "shipHull", system: { shipProps: [{ key: "weakArmor", rating: 2 }] } })["system.shipProps"])
      .toEqual([{ key: "armored", rating: -2 }]);
  });

  it("каждый новый ключ есть в реестре, старых там больше нет", () => {
    for (const [from, to] of Object.entries(SIGNED_PROPS)) {
      expect(SHIP_PROPERTIES[to], to).toBeTruthy();
      expect(SHIP_PROPERTIES[from], from).toBeUndefined();
    }
  });
});
