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
import { resolveTest } from "../../module/rules/resolve-test.mjs";
import { readFileSync } from "node:fs";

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

// Живая проверка QA 28.11: окно атаки пропускает autoMods только из белого списка
// (sheets/attack-dialog.mjs, ruleAutoModsHtml) — «weapon.ordnanceRecoil» туда не
// входил, и −30 до Порога атаки не доезжал.
describe("Артиллерия: штраф доходит до окна атаки", () => {
  it("resolveTest кладёт −30 в autoMods атаки", () => {
    const r = resolveTest({ actor: shooter(true), kind: "attack", char: "bs" });
    expect(r.autoMods.find(m => m.ruleId === "weapon.ordnanceRecoil")?.value).toBe(-30);
  });
  it("окно атаки пропускает weapon.ordnanceRecoil (общий отбор rules/attack-auto-mods.mjs)", async () => {
    const { attackDialogAutoMods } = await import("../../module/rules/attack-auto-mods.mjs");
    expect(attackDialogAutoMods([{ ruleId: "weapon.ordnanceRecoil", value: -30 }])).toHaveLength(1);
  });
});

// Живая проверка QA 28.11 (core-7 п.6): Императивы Защитника/Завоевателя
// (rules/imperative-effects.mjs, id «imperative.<char>») тоже не доезжали
// до Порога в окне атаки — их не было в белом списке.
describe("Императивы: бонус доходит до окна атаки", () => {
  it("окно атаки пропускает imperative.* (общий отбор)", async () => {
    const { attackDialogAutoMods } = await import("../../module/rules/attack-auto-mods.mjs");
    expect(attackDialogAutoMods([{ ruleId: "imperative.ws", value: 30 }])).toHaveLength(1);
  });
});
