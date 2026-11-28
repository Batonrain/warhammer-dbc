// Ас Оператор и Танковый Командир (остаток Талантов, 20.11.2026).
import { describe, it, expect } from "vitest";
import { aceOperatorLeft, aceOperatorButtonHtml, commandedVehicle, crewInitiatives } from "../../module/combat/ace-operator.mjs";

describe("Ас Оператор", () => {
  it("Провалов меньше на A.b, не ниже нуля", () => {
    expect(aceOperatorLeft(5, 3)).toBe(2);
    expect(aceOperatorLeft(2, 4)).toBe(0);
  });
  it("кнопка только у водителя с Талантом и на провале", () => {
    const d = { uuid: "A.d", items: [{ type: "talent", name: "Ace Operator / Ас Оператор" }], system: { characteristics: { ag: { bonus: 4 } } } };
    const v = { uuid: "A.v" };
    expect(aceOperatorButtonHtml(d, v, { kind: "swerve", failures: 2 })).toMatch(/wh-ace-operator-btn/);
    expect(aceOperatorButtonHtml(d, v, { kind: "swerve", failures: 0 })).toBe("");
    expect(aceOperatorButtonHtml({ ...d, items: [] }, v, { kind: "swerve", failures: 2 })).toBe("");
  });
});

describe("Танковый Командир", () => {
  it("машина, где актор — командир", () => {
    const v = { type: "vehicle", system: { stations: [{ role: "Commander", uuid: "A.c" }, { role: "driver", uuid: "A.d" }] } };
    expect(commandedVehicle({ uuid: "A.c" }, [v])).toBe(v);
    expect(commandedVehicle({ uuid: "A.d" }, [v])).toBeNull();
  });
  it("экипаж сразу после командира", () => {
    expect(crewInitiatives(15, ["x", "y"])).toEqual([{ id: "x", value: 14.99 }, { id: "y", value: 14.98 }]);
  });
});

// 584-a-b: Ас Оператор во встречном Вираже против Тарана — у каждой проваленной стороны.
import { aceOperatorRamContest, aceOperatorOnceKey } from "../../module/combat/ace-operator.mjs";
describe("Ас Оператор во встречном Вираже против Тарана", () => {
  it("водитель Виража: 2 Провала − A.b 4 → Успех 1; Таран провален — Вираж выигрывает", () => {
    const r = aceOperatorRamContest({ mineRv: 30, mineTh: 15, ramRv: 90, ramTh: 60 }, "swerve", 4);
    expect(r.swerve).toMatchObject({ success: true, deg: 1 });
    expect(r.swerveWins).toBe(true);
  });
  it("Успех 1 после Аса против Тарана с 3 Успехами — Таран всё равно попадает", () => {
    expect(aceOperatorRamContest({ mineRv: 30, mineTh: 15, ramRv: 35, ramTh: 60 }, "swerve", 4).swerveWins).toBe(false);
  });
  it("таранящий водитель: его Провал становится Успехом — Вираж с 1 Успехом проигрывает по Порогу", () => {
    const r = aceOperatorRamContest({ mineRv: 10, mineTh: 15, ramRv: 65, ramTh: 60 }, "ram", 3);
    expect(r.ram).toMatchObject({ success: true, deg: 1 });
    expect(r.swerveWins).toBe(false);   // ничья 1:1 решается Пределом — у Тарана 60 > 15
  });
  it("у сторон разные метки «использован»", () => {
    expect(aceOperatorOnceKey({ kind: "swerveRam", side: "ram" })).not.toBe(aceOperatorOnceKey({ kind: "swerveRam", side: "swerve" }));
    expect(aceOperatorOnceKey({ kind: "swerve" })).toBe("aceOperatorUsed");
  });
});
