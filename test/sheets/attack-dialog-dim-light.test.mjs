// test/sheets/attack-dialog-dim-light.test.mjs
//
// Стр. 34, wdbc-x1nz.2.46: «Стандартные Модификаторы Атаки» — Слабый свет
// штрафует только стрелковую атаку (−10), у рукопашной книжная ячейка
// пустая (0). Дым/туман и Тьма ниже штрафуют ОБЕ — этот тест их не трогает.

import { describe, it, expect, beforeEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { atkMod } from "../support/attack-window.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";

beforeEach(() => {
  resetCaptured();
  setTargets([]);
});

describe("Слабый свет (wdbc-x1nz.2.46): штраф только стрелковой", () => {
  it("стрелковое оружие — Слабый свет (-10)", () => {
    const weapon = weaponFor({ weaponClass: "basic" });
    const actor  = actorFor({ items: [weapon], aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Слабый свет")).toMatchObject({ value: -10 });
  });

  it("рукопашное оружие — Слабый свет (0), не штрафует", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Слабый свет")).toMatchObject({ value: 0 });
  });

  it("рукопашное оружие — Дым/туман и Тьма всё ещё штрафуют", () => {
    const weapon = weaponFor({ weaponClass: "melee" });
    const actor  = actorFor({ items: [weapon], aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Дым / туман")).toMatchObject({ value: -10 });
    expect(atkMod("Тьма")).toMatchObject({ value: -20 });
  });
});
