// test/migrations/tech-pack-flags.test.mjs — автоматика пачки Ж на выданных копиях Техночудес.
import { describe, it, expect } from "vitest";
import { techPackFlagPatch } from "../../module/migrations/tech-pack-flags.mjs";

const NS = "warhammer-dbc";
const pack = { flags: { [NS]: { techZone: { who: "all", entries: [] }, hitsPerSuccess: true } },
  system: { testSkill: "auto", activeDuration: "1", activeUnit: "round" } };
const copy = (sys = {}, flags = {}) => ({ type: "techPower", system: { testSkill: "techUse", testMod: 0, activeDuration: "", ...sys }, flags: { [NS]: flags } });

describe("перенос автоматики пачки Ж на копии", () => {
  it("недостающие флаги, авто-тест и срок — из пака", () => {
    expect(techPackFlagPatch(copy(), pack)).toEqual({
      [`flags.${NS}.techZone`]: { who: "all", entries: [] }, [`flags.${NS}.hitsPerSuccess`]: true,
      "system.testSkill": "auto", "system.activeDuration": "1", "system.activeUnit": "round" });
  });
  it("правленное руками и уже проставленное не трогает; повторный проход — пусто", () => {
    expect(techPackFlagPatch(copy({ testSkill: "medicae" }, { techZone: { x: 1 }, hitsPerSuccess: false }), pack)
      ?.["system.testSkill"]).toBeUndefined();
    const done = copy({ testSkill: "auto", activeDuration: "1" }, { techZone: {}, hitsPerSuccess: true });
    expect(techPackFlagPatch(done, pack)).toBe(null);
    expect(techPackFlagPatch({ type: "talent" }, pack)).toBe(null);
  });
});

describe("Псалом Открытых Врат: «1 Раунд» → «до конца Хода» (v2, ревью 01.12)", () => {
  const psalm = { flags: { [NS]: {} }, system: { activeDuration: "1", activeUnit: "turnEnd" } };
  it("копия с прежним сроком «1 Раунд» получает turnEnd; уже верная — без правки", () => {
    expect(techPackFlagPatch(copy({ activeDuration: "1", activeUnit: "round" }), psalm)).toMatchObject({ "system.activeUnit": "turnEnd" });
    expect(techPackFlagPatch(copy({ activeDuration: "1", activeUnit: "turnEnd" }), psalm)).toBeNull();
    expect(techPackFlagPatch(copy({ activeDuration: "3", activeUnit: "round" }), psalm)?.["system.activeUnit"]).toBeUndefined();
  });
});
