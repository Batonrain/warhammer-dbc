// test/rules/cover-wear.test.mjs — износ укрытий (справка Аудита; core стр. 36, 80, 123, 226, 492).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import {
  coverZoneState, coverApMaxOf, coverBlastMult, coverShotPierces, coverWearLoss, isStarPhantomsCulture
} from "../../module/rules/cover-wear.mjs";
import { coverShotsResult, coverShotsButtonHtml } from "../../module/combat/cover-wear.mjs";

describe("состояние зоны для оверлея", () => {
  it("целое, повреждено (ниже половины), разрушено (0); старая зона без исходного — по текущему", () => {
    expect(coverZoneState({ coverAp: 16, coverApMax: 16 })).toEqual({ state: "intact", ap: 16, max: 16 });
    expect(coverZoneState({ coverAp: 7, coverApMax: 16 })).toMatchObject({ state: "damaged", ap: 7, max: 16 });
    expect(coverZoneState({ coverAp: 8, coverApMax: 16 }).state).toBe("intact");
    expect(coverZoneState({ coverAp: 0, coverApMax: 8 }).state).toBe("destroyed");
    expect(coverZoneState({ coverAp: 5, coverApMax: 0 })).toMatchObject({ state: "intact", max: 5 });
    expect(coverZoneState({ coverAp: 0, coverApMax: 0 }).state).toBe("intact");
    expect(coverApMaxOf({ coverAp: 9, coverApMax: 4 })).toBe(9);
  });
  it("Павеза — своя подпись", () => {
    expect(coverZoneState({ coverAp: 6, noWear: true }).label).toMatch(/Павеза/);
  });
});

describe("пробитие и потеря AP", () => {
  it("множитель Взрыва ×2/×3/×4 и пробитие AP×мн−Pen", () => {
    expect(coverBlastMult({ blast: 0 })).toBe(1);
    expect(coverBlastMult({ blast: 3, damageType: "impact" })).toBe(2);
    expect(coverBlastMult({ blast: 3, damageType: "blast" })).toBe(3);
    expect(coverBlastMult({ blast: 3, damageType: "blast", damageSubtype: "fragmentation" })).toBe(4);
    expect(coverShotPierces(10, 8, { pen: 4 })).toBe(true);
    expect(coverShotPierces(4, 8, { pen: 4 })).toBe(false);
  });
  it("1 AP; Тирантикос — бросок; Звёздные Фантомы — ×2", () => {
    expect(coverWearLoss()).toBe(1);
    expect(coverWearLoss({ tyranthikosRoll: 6 })).toBe(6);
    expect(coverWearLoss({ starPhantoms: true })).toBe(2);
    expect(coverWearLoss({ tyranthikosRoll: 6, starPhantoms: true })).toBe(12);
    expect(isStarPhantomsCulture("I/starphantoms")).toBe(true);
    expect(isStarPhantomsCulture("I/vengeance")).toBe(false);
  });
});

describe("Выстрелы в укрытие (Насыщение)", () => {
  it("каждый пробивший снимает AP по текущему значению; Павеза не изнашивается", () => {
    expect(coverShotsResult([10, 2, 9], { ap: 8, pen: 4 })).toMatchObject({ left: 6, lost: 2 });
    expect(coverShotsResult([10, 10], { ap: 8, pen: 4, loss: 2 })).toMatchObject({ left: 4, lost: 4 });
    expect(coverShotsResult([20], { ap: 8, noWear: true })).toMatchObject({ left: 8, lost: 0 });
  });
  it("кнопка только при выстрелах в укрытие", () => {
    expect(coverShotsButtonHtml({ n: 2, formula: "1d10+5", pen: 4 })).toContain("Выстрелы в укрытие (2)");
    expect(coverShotsButtonHtml({ n: 0, formula: "1d10" })).toBe("");
  });
});
