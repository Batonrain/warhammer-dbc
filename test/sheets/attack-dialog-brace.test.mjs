// test/sheets/attack-dialog-brace.test.mjs
//
// Стр. 35, wdbc-x1nz.2.56: галочка «Тяжёлое оружие: без Закрепления» теперь
// автоотмечается по настоящему состоянию Закрепления (combat/brace-weapon.mjs),
// а не остаётся вечно снятой, как раньше (когда Закрепление было только
// текстовым допущением без всякого состояния).

import { describe, it, expect, beforeEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { atkMod } from "../support/attack-window.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";
import { declareBrace } from "../../module/combat/brace-weapon.mjs";

/** Актор с флагами и токеном на сцене — Закрепление нужно и то, и другое. */
function braceActor(overrides = {}) {
  const a = actorFor(overrides);
  a.type = "character";
  a.uuid = "Actor.a1";
  a.system.actionPoints = { value: 2, max: 2 };
  const store = {};
  a.getFlag = (scope, key) => store[`${scope}.${key}`];
  a.setFlag = async (scope, key, value) => { store[`${scope}.${key}`] = value; };
  a.unsetFlag = async (scope, key) => { delete store[`${scope}.${key}`]; };
  a.update = async data => {
    for (const [path, value] of Object.entries(data)) {
      const keys = path.split(".");
      let node = a;
      for (const k of keys.slice(0, -1)) node = (node[k] ??= {});
      node[keys.at(-1)] = value;
    }
  };
  return a;
}

beforeEach(() => {
  resetCaptured();
  setTargets([]);
  globalThis.canvas = { grid: { size: 1 }, tokens: { placeables: [] } };
  globalThis.game.combat = { started: true };
});

describe("Тяжёлое оружие: галочка «без Закрепления» следует настоящему состоянию", () => {
  it("тяжёлое оружие, Закрепление не объявлено — галочка отмечена (штраф действует)", () => {
    const weapon = weaponFor({ weaponClass: "heavy" }, { id: "w1" });
    const actor  = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -30, checked: true });
  });

  it("тяжёлое оружие, реально Закреплено — галочка снята", async () => {
    const weapon = weaponFor({ weaponClass: "heavy" }, { id: "w1" });
    const actor  = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    globalThis.canvas.tokens.placeables.push({ actor, document: { x: 0, y: 0, width: 1, height: 1, rotation: 0 } });
    await declareBrace(actor, weapon);

    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -30, checked: false });
  });

  it("не тяжёлое оружие — галочка снята по умолчанию, как раньше", () => {
    const weapon = weaponFor({ weaponClass: "basic" }, { id: "w1" });
    const actor  = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ checked: false });
  });

  // Bulging Biceps/Бугрящиеся Мышцы (стр. 12, capabilities.mjs::
  // rangedCore.core.bulgingBiceps): «не получает штрафов за стрельбу из
  // тяжёлого оружия без Закрепления» — штраф снят целиком, даже не Закреплено.
  it("Bulging Biceps/Бугрящиеся Мышцы: штраф снят целиком, даже не Закреплено", () => {
    const weapon = weaponFor({ weaponClass: "heavy" }, { id: "w1" });
    const talent = {
      type: "talent", name: "Bulging Biceps / Бугрящиеся Мышцы",
      flags: { "warhammer-dbc": { mechanics: [{ operator: "AND", entries: [
        { kind: "capability", capabilityKey: "rangedCore.core.bulgingBiceps", label: "" }
      ] }] } }
    };
    const actor = braceActor({ items: [weapon, talent], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);

    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: 0, checked: false });
  });
});

// Возврат QA 25.12 (пачка Г, 3): Бластмастер [Альт] — оружие «basic», а свой ствол
// «Альт. режим» стреляет как тяжёлое (fireClass, core стр. 188). Штраф −30 берётся
// по классу выбранного профиля, а не предмета.
describe("Класс профиля: альт. режим тяжёлым оружием", () => {
  const altWeapon = () => weaponFor({ weaponClass: "basic", profiles: [
    { label: "Альт. режим", ownFire: true, range: 150, rof_single: 1, damage: "3d10+10", penetration: 8, fireClass: "heavy" }
  ] }, { id: "w1" });

  it("выбран альт. режим — галочка отмечена, −30", () => {
    const weapon = altWeapon();
    const actor = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon, { profileIdx: 0 });
    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -30, checked: true });
  });

  it("альт. режим Закреплён — галочка снята (Закрепление доступно оружию с тяжёлым стволом)", async () => {
    const weapon = altWeapon();
    const actor = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    globalThis.canvas.tokens.placeables.push({ actor, document: { x: 0, y: 0, width: 1, height: 1, rotation: 0 } });
    await declareBrace(actor, weapon);
    showAttackDialog(actor, weapon, { profileIdx: 0 });
    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ value: -30, checked: false });
  });

  it("основной ствол — галочка снята", () => {
    const weapon = altWeapon();
    const actor = braceActor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    showAttackDialog(actor, weapon);
    expect(atkMod("Тяжёлое оружие: без Закрепления")).toMatchObject({ checked: false });
  });
});
