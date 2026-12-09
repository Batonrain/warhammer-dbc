// test/combat/vehicle-force-move.test.mjs
//
// Против Техники (стр. 27): встречный Athletics(S) атакующего vs Operate(A)+20
// пилота, пилот временно Unnatural A(2×разница), если не имеет лучше.
// wdbc-x1nz.2.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { pilotOperateThreshold, useVehiclePushContest } from "../../module/combat/vehicle-force-move.mjs";
import { realCreature } from "../support/real-creature.mjs";

// Operate — ГРУППОВОЙ Навык: значения skills.operate.total у актора нет (прежняя
// фикстура с этим полем скрывала, что штраф пилота всегда был −20). Пилот
// Шагохода/Техники ведёт Operate (Surface): запись группы groupSkills.operate,
// её total посчитан расчётом актора (Ag + надбавка ранга + мод).
// operate: число — total записи Surface; null — записи нет (нетренирован).
// Эта фикстура — ПИЛОТ (и атакующий в тестах, где SPD не читается); у атакующего, чей SPD задаёт
// дальность, фикстура — realCreature (test/support/real-creature.mjs).
// `extraOperate` — прочие специализации Operate, чтобы тест видел, что берётся именно Surface.
function actor({ athletics = 40, operate = 40, ag = 40, ap = 2, traits = [], extraOperate = [] } = {}) {
  const operateEntries = [...extraOperate];
  if (operate !== null) operateEntries.unshift({ specKey: "surface", specialty: "Surface", rank: "trained", total: operate });
  return {
    id: "a1", name: "Гвардеец", type: "character", items: traits,
    system: {
      characteristics: { ag: { total: ag } },
      skills: { athletics: { total: athletics } },
      groupSkills: { operate: operateEntries },
      actionPoints: { value: ap, max: 2 }
    },
    update: async () => {}
  };
}

function unnaturalAgTrait(rating) {
  return {
    type: "trait", name: `Unnatural Agility (${rating}) / Сверхъестественная Ловкость`,
    system: { effects: { charBonuses: [{ stat: "ag", value: rating }] } }
  };
}

beforeEach(() => {
  resetCaptured();
  globalThis.game.time = { worldTime: 0 };
});
afterEach(() => { delete globalThis.game.combat; });

describe("pilotOperateThreshold", () => {
  it("без Unnatural A и без разницы Размеров — просто Operate+20, без бонуса Успехов", () => {
    const { threshold, degreeBonus, tempRating, ownRating } = pilotOperateThreshold(actor({ operate: 40 }), 0);
    expect(threshold).toBe(60);
    expect(degreeBonus).toBe(0);
    expect(tempRating).toBe(0);
    expect(ownRating).toBe(0);
  });

  it("берётся Operate (Surface) пилота, а не других специализаций Operate", () => {
    const pilot = actor({
      operate: 45,
      extraOperate: [
        { specKey: "aeronautica", specialty: "Aeronautica", rank: "veteran", total: 80 },
        { specKey: "voidship", specialty: "Voidship", rank: "veteran", total: 70 }
      ]
    });
    const { threshold, base } = pilotOperateThreshold(pilot, 0);
    expect(base).toBe(45);
    expect(threshold).toBe(65);
  });

  it("Surface найдена и по сырой записи без ключа — «Surface» / «Наземное», как у остального кода", () => {
    for (const specialty of ["Surface", "Наземное"]) {
      const pilot = actor({ operate: null, extraOperate: [{ specialty, rank: "trained", total: 55 }] });
      expect(pilotOperateThreshold(pilot, 0).base).toBe(55);
    }
  });

  it("записи Surface нет — нетренированный Operate: Ag пилота −20 (а не вечные −20 без Ag)", () => {
    const pilot = actor({ operate: null, ag: 38 });
    const { threshold, base } = pilotOperateThreshold(pilot, 0);
    expect(base).toBe(18);
    expect(threshold).toBe(38); // 18 + 20 книги
  });

  it("устаревшее поле skills.operate.total не читается", () => {
    const pilot = actor({ operate: null, ag: 40 });
    pilot.system.skills.operate = { total: 99 };
    expect(pilotOperateThreshold(pilot, 0).base).toBe(20);
  });

  it("разница Размеров 2 — временный Unnatural A(4), +2 Успеха на успешный тест", () => {
    const { degreeBonus, tempRating } = pilotOperateThreshold(actor({ operate: 40 }), 2);
    expect(tempRating).toBe(4);
    expect(degreeBonus).toBe(2); // floor(4/2)
  });

  it("уже есть Unnatural A(6) лучше временного (4) — своё побеждает, не занижается", () => {
    const pilot = actor({ operate: 40, traits: [unnaturalAgTrait(6)] });
    const { tempRating, ownRating } = pilotOperateThreshold(pilot, 2);
    expect(ownRating).toBe(6);
    expect(tempRating).toBe(6); // max(6, 2*2=4) = 6, своё не занижено
  });
});

describe("useVehiclePushContest", () => {
  it("не хватает ОД в бою — предупреждает, никто не бросает", async () => {
    globalThis.game.combat = { started: true };
    const attacker = actor({ ap: 0 });
    const pilot = actor({ operate: 40 });
    await useVehiclePushContest(attacker, pilot, { mode: "push" });
    expect(captured.warnings.length).toBe(1);
    expect(captured.chat.length).toBe(0);
  });

  it("атакующий выигрывает — карточка с исходом и дистанцией", async () => {
    captured.nextRoll = 5; // и атакующий, и пилот берут этот же nextRoll (без dice-очереди)
    // Атакующий — НАСТОЯЩИЙ персонаж (схема + пересчёт листа): прежняя фикстура с выдуманным
    // `movement.spd` скрывала, что потолок Толкания всегда 0 (Sahara spd-0).
    // Высокий Athletics → много Успехов. S в фикстуре = athletics + 20 (нетренирован −20),
    // а Характеристика выше 100 не бывает (core-12-m п.2) — потому 80, не 90.
    const attacker = realCreature({ athletics: 80, spd: 10 });
    const pilot = actor({ operate: 10 }); // низкий Operate+20=30, тот же rv=5 даёт меньше Успехов
    await useVehiclePushContest(attacker, pilot, { mode: "push" });
    expect(captured.chat.length).toBe(1);
    // 8 Успехов (Порог 80, бросок 5) × 0,5м = 4м при SPD 10 — потолок не режет, но и не 0м
    expect(captured.chat[0].content).toContain("сдвинуто на 4м");
  });
});
