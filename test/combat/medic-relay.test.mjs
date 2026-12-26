// Решение Сергея 25.12 (аудит, вопрос 4А): медик лечит чужого персонажа через МИ, как Финт.
// МИ пропускает только лечебные правки — игрок не может через «медика» записать в чужой лист что угодно.
import { describe, it, expect } from "vitest";
import { medicDataError, checkTargetWrite } from "../../module/combat/gm-relay.mjs";
import { conditionRemoveFields } from "../../module/sheets/tabs/conditions.mjs";
import { clearStumpTimerFields, lostSideFields } from "../../module/rules/limb-loss.mjs";
import { recoveryFields } from "../../module/rules/useless-limbs.mjs";

describe("Запись медика через МИ", () => {
  it("лечебные правки проходят: Кровотечение, Кома, Калечение, Без сознания", () => {
    for (const c of ["bleeding", "coma", "crippling", "unconscious"]) expect(medicDataError(conditionRemoveFields(c)), c).toBe("");
  });

  it("обрубок, бионика с адаптацией, снаряды Проникающего, Реанимировать", () => {
    expect(medicDataError(clearStumpTimerFields("lostArms", "right"))).toBe("");
    expect(medicDataError({ ...lostSideFields("lostArms", "left", { lost: false }), ...recoveryFields("leftArm", { days: 3, worldTime: 10 }) })).toBe("");
    expect(medicDataError({ "system.piercingWounds.body": 0 })).toBe("");
    expect(medicDataError({ "system.wounds.value": 0, "system.wounds.critical": 0, "system.conditions.stunned": true,
      "system.conditions.stunnedRounds": 1, "flags.warhammer-dbc.deceased": false })).toBe("");
    expect(medicDataError({ "flags.warhammer-dbc.-=susAnActive": null, "system.conditions.unconscious": false })).toBe("");
  });

  it("всё прочее — отказ: наложить Состояние, поднять Раны выше 0, чужие поля", () => {
    expect(medicDataError({ "system.conditions.bleeding": true })).not.toBe("");
    expect(medicDataError({ "system.conditions.prone": false })).not.toBe("");
    expect(medicDataError({ "system.wounds.value": 10 })).not.toBe("");
    expect(medicDataError({ "system.characteristics.ws.base": 99 })).not.toBe("");
    expect(medicDataError({ "flags.warhammer-dbc.deceased": true })).not.toBe("");
    expect(medicDataError({})).not.toBe("");
  });

  it("«Раны 0» и Оглушение здоровому — отказ; мертвецу от носителя «Реанимировать» — можно", () => {
    const op = { kind: "medic", data: { "system.wounds.value": 0, "system.conditions.stunned": true, "flags.warhammer-dbc.deceased": false } };
    const talent = { type: "talent", name: "Reanimate / Реанимировать", system: {}, flags: {} };
    const medic = { items: [talent] }, dead = { system: {}, flags: { "warhammer-dbc": { deceased: true } } };
    const check = (initiator, target) => checkTargetWrite(op, { initiatorOwned: true, initiator, target }).ok;
    expect(check(medic, { system: { wounds: { value: 30 } }, flags: {} })).toBe(false);
    expect(check({ items: [] }, dead)).toBe(false);
    expect(check(medic, dead)).toBe(true);
  });

  it("адаптация бионики на целой конечности — отказ, на потерянной — можно", () => {
    const op = { kind: "medic", data: recoveryFields("leftArm", { days: 3, worldTime: 10 }) };
    const check = system => checkTargetWrite(op, { initiatorOwned: true, initiator: { items: [] }, target: { system, flags: {} } }).ok;
    expect(check({})).toBe(false);
    expect(check({ lostLimbs: { leftArm: { lost: true } } })).toBe(true);
  });

  it("МИ сверяет и владельца медика", () => {
    const op = { kind: "medic", data: conditionRemoveFields("bleeding") };
    expect(checkTargetWrite(op, { initiatorOwned: true }).ok).toBe(true);
    expect(checkTargetWrite(op, { initiatorOwned: false }).ok).toBe(false);
  });
});

// Находка Аудита 25.12: прижигание, ампутация, пришивание, фиксация, Гангрена и уход
// за чужим пациентом шли мимо МИ — теперь их правила целиком выполняет МИ.
describe("Хирургия чужого пациента через МИ", () => {
  const ctx = { initiatorOwned: true, initiator: { uuid: "A.medic" }, target: { uuid: "A.patient" } };
  it("шесть режимов проходят, прочее и «сам себе» — отказ", () => {
    for (const mode of ["careAssign", "cauterize", "setLimb", "amputate", "reattach", "gangreneSurgery"])
      expect(checkTargetWrite({ kind: "medicSurgery", mode, opts: {} }, ctx).ok, mode).toBe(true);
    expect(checkTargetWrite({ kind: "medicSurgery", mode: "firstAid", opts: {} }, ctx).ok).toBe(false);
    expect(checkTargetWrite({ kind: "medicSurgery", mode: "amputate" }, ctx).ok).toBe(false);
    expect(checkTargetWrite({ kind: "medicSurgery", mode: "amputate", opts: {} },
      { ...ctx, target: { uuid: "A.medic" } }).ok).toBe(false);
  });
});
