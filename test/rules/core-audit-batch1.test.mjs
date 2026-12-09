// test/rules/core-audit-batch1.test.mjs
//
// Сверка Основной книги, пачка 1 «Бой: баги ядра» (27.11.2026). Каждый блок —
// одно расхождение с книгой, закрытое этой пачкой; чистые функции без Foundry.

import "../support/foundry-stub.mjs";
import { describe, it, expect, afterEach } from "vitest";

import { dropDamageDice, effectiveDamage } from "../../module/combat/attack-weapon.mjs";
import { gripEffects } from "../../module/constants/combat.mjs";
import { _getAmmoSpent, suppressionRofOf } from "../../module/helpers/utils.mjs";
import { suppressionTestMod } from "../../module/combat/suppression.mjs";
import { hordeState, hordeAbsorptionVsPen } from "../../module/rules/horde-damage.mjs";
import { hordeSystemFrom } from "../../module/rules/horde-convert.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../../module/rules/cooldown.mjs";
import { hitLocation } from "../../module/combat/attack-outcome.mjs";
import { LOCATION_TO_ARMOR } from "../../module/combat/damage.mjs";
import { isJointLocation, isJointAim, aimZoneOf } from "../../module/rules/joint-hits.mjs";
import { normalizeCompressibleLocation } from "../../module/rules/compression.mjs";
import { testOutcome } from "../../module/rules/roll-outcome.mjs";
import { naturalMachineOverlap } from "../../module/rules/natural-machine-armour.mjs";
import { charSetFromDice, rollCharDice } from "../../module/apps/creation.mjs";
import { roundOwnTurnMarkFields, conditionAdjustFields, conditionApplyFields } from "../../module/sheets/tabs/conditions.mjs";

afterEach(() => { globalThis.game.combat = undefined; });

describe("Хват «1р» у двуручного: −1 кубик урона (или −4), стр. 39", () => {
  it("dropDamageDice: 2d10 → 1d10, 1d10 → 1d10−4, без кубиков — как было", () => {
    expect(dropDamageDice("2d10+5", 1)).toBe("1d10+5");
    expect(dropDamageDice("1d10+5", 1)).toBe("1d10+5-4");
    expect(dropDamageDice("d10", 1)).toBe("1d10-4");
    expect(dropDamageDice("8", 1)).toBe("8");
    expect(dropDamageDice("2d10+5", 0)).toBe("2d10+5");
  });

  it("gripEffects: «1р» вторичным хватом снимает кубик, основным — нет", () => {
    expect(gripEffects("1р", true).diceDrop).toBe(1);
    expect(gripEffects("1р", false).diceDrop).toBe(0);
    expect(gripEffects("2р", true).diceDrop).toBe(0);
  });

  it("effectiveDamage применяет потерю кубика к формуле оружия", () => {
    const sys = { damage: "2d10+3", damageType: "impact", penetration: 2 };
    expect(effectiveDamage({ sys, gripDiceDrop: 1 }).damage).toBe("1d10+3");
  });
});

describe("Стрельба на Подавление полуавтоматом или автоматом (стр. 34)", () => {
  const sys = { rof_semi: 3, rof_full: 10 };
  it("RoF и расход — по выбору стрелка", () => {
    expect(suppressionRofOf(sys, "semi")).toBe(3);
    expect(suppressionRofOf(sys, "full")).toBe(10);
    expect(suppressionRofOf(sys, "")).toBe(10);
    expect(_getAmmoSpent({ system: sys }, "suppression", "semi")).toBe(3);
    expect(_getAmmoSpent({ system: sys }, "suppression")).toBe(10);
  });
  it("штраф цели: полуавтомат −10, автомат −20", () => {
    expect(suppressionTestMod(sys, "semi")).toBe(-10);
    expect(suppressionTestMod(sys, "full")).toBe(-20);
    expect(suppressionTestMod({ rof_semi: 3, rof_full: 0 }, "full")).toBe(-10);
  });
});

describe("Орды", () => {
  it("ослаблена только при потере БОЛЕЕ 50%", () => {
    expect(hordeState({ value: 30, start: 60 })).toBe("steady");
    expect(hordeState({ value: 29, start: 60 })).toBe("weakened");
  });

  it("Пробивание снижает AP брони-предмета, но не Стойкость из ручного поля", () => {
    expect(hordeAbsorptionVsPen({ manual: 4, armourAP: 6, penetration: 0 })).toBe(10);
    expect(hordeAbsorptionVsPen({ manual: 4, armourAP: 6, penetration: 4 })).toBe(6);
    expect(hordeAbsorptionVsPen({ manual: 4, armourAP: 6, penetration: 9 })).toBe(4);
  });

  it("«Конвертировать в Орду» не переносит броню дважды", () => {
    const sys = { absorption: { body: 10 }, wounds: { max: 20, value: 20 }, characteristics: {} };
    const items = [{ type: "armor", name: "Панцирь", system: { equipped: true, body: 6 } }];
    expect(hordeSystemFrom(sys, items).absorption).toBe(4);
    expect(hordeSystemFrom(sys, []).absorption).toBe(10);
  });
});

describe("«Раз в Раунд» — от своего Хода до своего Хода", () => {
  function actorWithFlags() {
    const store = {};
    return {
      uuid: "Actor.last",
      getFlag: (scope, key) => store[`${scope}.${key}`],
      setFlag: async (scope, key, value) => { store[`${scope}.${key}`] = value; }
    };
  }
  it("ходящий последним не получает второе использование в начале нового Раунда до своего Хода", async () => {
    const first = { uuid: "Actor.first" };
    const actor = actorWithFlags();
    const turns = [{ actor: first }, { actor }];
    globalThis.game.combat = { round: 1, turn: 1, turns };
    await markCapabilityUsed(actor, "some.flag", "round");
    // Раунд 2, ходит первый — у последнего ещё не начался свой Ход.
    globalThis.game.combat = { round: 2, turn: 0, turns };
    expect(isCapabilityAvailable(actor, "some.flag", "round")).toBe(false);
    // Начался его Ход — доступно снова.
    globalThis.game.combat = { round: 2, turn: 1, turns };
    expect(isCapabilityAvailable(actor, "some.flag", "round")).toBe(true);
  });
});

describe("Избирательная атака: сторона конечности и Сочленения (стр. 34)", () => {
  it("левая рука/нога и Сочленения конечностей — свои места попадания", () => {
    expect(hitLocation({ rv: 50, hit: true, aimTarget: { value: "armL" } }).label).toBe("Л. Рука");
    expect(hitLocation({ rv: 50, hit: true, aimTarget: { value: "legL" } }).label).toBe("Л. Нога");
    expect(hitLocation({ rv: 50, hit: true, aimTarget: { value: "joint" } }).label).toBe("Сочленение / Шея");
    expect(hitLocation({ rv: 50, hit: true, aimTarget: { value: "jointArmL" } }).label).toBe("Сочленение / Л. Рука");
  });
  it("Сочленение конечности бьёт по броне этой конечности, Сжатие — та же конечность", () => {
    expect(LOCATION_TO_ARMOR["Сочленение / Л. Рука"]).toBe("leftArm");
    expect(LOCATION_TO_ARMOR["Сочленение / П. Нога"]).toBe("rightLeg");
    expect(normalizeCompressibleLocation("Сочленение / Л. Нога")).toBe("Л. Нога");
  });
  it("помощники", () => {
    expect(isJointLocation("Сочленение / Шея")).toBe(true);
    expect(isJointLocation("Сочленение / П. Рука")).toBe(true);
    expect(isJointLocation("Голова")).toBe(false);
    expect(isJointAim("jointLegR")).toBe(true);
    expect(isJointAim("leg")).toBe(false);
    expect(aimZoneOf("armL")).toBe("arm");
    expect(aimZoneOf("head")).toBe("head");
  });
});

describe("Критический Успех/Провал решает исход (стр. 25)", () => {
  it("1–5 — Успех при любом Пределе, 96–100 — Провал при любом", () => {
    expect(testOutcome(4, 3)).toEqual({ success: true, deg: 1 });
    expect(testOutcome(97, 110)).toEqual({ success: false, deg: 1 });
    expect(testOutcome(5, -20).success).toBe(true);
    expect(testOutcome(96, 200).success).toBe(false);
  });
  it("обычные броски — как раньше", () => {
    expect(testOutcome(30, 50)).toEqual({ success: true, deg: 3 });
    expect(testOutcome(70, 50)).toEqual({ success: false, deg: 3 });
  });
  it("расширенный крит-диапазон тоже решает исход; autoSuccess сильнее", () => {
    expect(testOutcome(93, 120, { crit: { failExtra: 5 } }).success).toBe(false);
    expect(testOutcome(99, 50, { autoSuccess: true }).success).toBe(true);
  });
});

describe("Естественная Броня и Машина не складываются", () => {
  const trait = (name, ap) => ({
    type: "trait", name,
    effects: [{ disabled: false, system: { changes: ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]
      .map(k => ({ key: `system.armorBonus.${k}`, type: "add", value: ap })) } }]
  });
  it("снимается меньшая из двух", () => {
    const actor = { items: [trait("Natural Armour / Естественная Броня (X)", 2), trait("Machine / Машина (X)", 3)] };
    expect(naturalMachineOverlap(actor).body).toBe(2);
  });
  it("одна Черта — ничего не снимается", () => {
    expect(naturalMachineOverlap({ items: [trait("Machine / Машина (X)", 3)] }).body).toBe(0);
  });
});

describe("Наборы Генерации из одних кубиков (стр. 3)", () => {
  it("9 старших из первых 9+Бонусных; смена числа Бонусных пересчитывает те же кубики", () => {
    const dice = [5, 12, 7, 20, 3, 9, 11, 14, 8, 18, 2];
    expect(charSetFromDice(dice, 0).vals).toEqual([20, 14, 12, 11, 9, 8, 7, 5, 3]);
    expect(charSetFromDice(dice, 2).vals).toEqual([20, 18, 14, 12, 11, 9, 8, 7, 5]);
  });
  it("rollCharDice — n бросков 2d10", () => {
    const d = rollCharDice(11);
    expect(d).toHaveLength(11);
    expect(d.every(v => v >= 2 && v <= 20)).toBe(true);
  });
});

describe("«N Раундов», наложенное в свой Ход, помечается", () => {
  it("носитель сейчас ходит — метка; чужой Ход — без метки", () => {
    const actor = { uuid: "Actor.v", system: { conditions: {} }, items: [] };
    globalThis.game.combat = { combatant: { actor } };
    expect(roundOwnTurnMarkFields(actor, "stunned")).toEqual({ "flags.warhammer-dbc.roundCondOwnTurn.stunned": true });
    expect(conditionAdjustFields(actor, "blinded", 1)["flags.warhammer-dbc.roundCondOwnTurn.blinded"]).toBe(true);
    expect(conditionApplyFields("stunned", 2, actor)["flags.warhammer-dbc.roundCondOwnTurn.stunned"]).toBe(true);
    globalThis.game.combat = { combatant: { actor: { uuid: "Actor.other" } } };
    expect(roundOwnTurnMarkFields(actor, "stunned")).toEqual({});
    // Состояния без счётчика Раундов и Удушье не помечаются.
    globalThis.game.combat = { combatant: { actor } };
    expect(roundOwnTurnMarkFields(actor, "prone")).toEqual({});
    expect(roundOwnTurnMarkFields(actor, "suffocating")).toEqual({});
  });
});
