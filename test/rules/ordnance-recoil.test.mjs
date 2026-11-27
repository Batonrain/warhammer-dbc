// test/rules/ordnance-recoil.test.mjs
//
// Сверка core, пачка 2: Ordnance (05-01) — «все остальные атаки этого же
// существа или машины до начала следующего Хода стрелка получают штраф –30».
// Метка ordnanceFired живёт до начала своего Хода (rules/turn-flags.mjs).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import "../../module/rules/sources.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";
import { TURN_SCOPED_FLAGS } from "../../module/rules/turn-flags.mjs";

const shooter = (flag) => ({
  type: "character", items: [], system: { characteristics: {} },
  getFlag: (scope, key) => (key === "ordnanceFired" ? flag : undefined)
});

describe("Артиллерия: −30 к прочим атакам до начала своего Хода", () => {
  it("после выстрела — атака −30", () => {
    const m = collectTestMods(shooter(true), { kind: "attack", char: "bs" });
    expect(m.list.some(x => x.value === -30 && /Артиллерия/.test(x.label))).toBe(true);
  });
  it("без выстрела — штрафа нет", () => {
    const m = collectTestMods(shooter(undefined), { kind: "attack", char: "bs" });
    expect(m.list.some(x => /Артиллерия/.test(x.label))).toBe(false);
  });
  it("не атака (тест навыка) — штрафа нет", () => {
    const m = collectTestMods(shooter(true), { kind: "skill", char: "ag" });
    expect(m.list.some(x => /Артиллерия/.test(x.label))).toBe(false);
  });
  it("метка снимается в начале своего Хода", () => {
    expect(TURN_SCOPED_FLAGS.ordnanceFired).toBeTruthy();
  });
});
