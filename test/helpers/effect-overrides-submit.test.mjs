import { describe, it, expect } from "vitest";
import { stripEffectOverrides, dropStaleCombatCounters } from "../../module/helpers/effect-overrides-submit.mjs";

// Актор-эльдар: база Реакций 1, Эльдарское Тело +1 → итог 2;
// база Судьбы 2, Эльданар +1 → итог 3.
function eldar({ reactionsSrc = 1, fateSrc = 2 } = {}) {
  return {
    _source: { system: { reactions: { max: reactionsSrc }, fate: { max: fateSrc } } },
    system:  { reactions: { max: reactionsSrc + 1 }, fate: { max: fateSrc + 1 } },
    overrides: { system: { reactions: { max: reactionsSrc + 1 }, fate: { max: fateSrc + 1 } } }
  };
}

describe("stripEffectOverrides — прибавки эффектов не уходят в базу", () => {
  it("нетронутое поле: в базу уходит та же база, а не итог (не копится)", () => {
    const actor = eldar();
    const form = { "system.reactions.max": 2, "system.fate.max": 3, "name": "Эльдар" };
    stripEffectOverrides(form, actor);
    expect(form["system.reactions.max"]).toBe(1);
    expect(form["system.fate.max"]).toBe(3 - 1);
    expect(form.name).toBe("Эльдар");
  });

  it("сто правок подряд не растят базу (было: 98 Реакций к концу создания)", () => {
    let src = 1;
    for (let i = 0; i < 100; i++) {
      const actor = eldar({ reactionsSrc: src });
      const form = { "system.reactions.max": actor.system.reactions.max };
      stripEffectOverrides(form, actor);
      src = form["system.reactions.max"];
    }
    expect(src).toBe(1);
  });

  it("игрок вписал новый итог — на листе будет ровно он (чинит накопленное)", () => {
    const actor = eldar({ reactionsSrc: 97 });          // итог 98
    const form = { "system.reactions.max": 2 };
    stripEffectOverrides(form, actor);
    expect(form["system.reactions.max"]).toBe(1);        // база 1 + эффект 1 = 2
  });

  it("поля без эффекта не трогает", () => {
    const actor = eldar();
    const form = { "system.wounds.max": 12 };
    stripEffectOverrides(form, actor);
    expect(form["system.wounds.max"]).toBe(12);
  });

  it("не число — поле не отправляется (как ActorSheet v1)", () => {
    const actor = {
      _source: { system: { notes: "a" } }, system: { notes: "b" }, overrides: { system: { notes: "b" } }
    };
    const form = { "system.notes": "b" };
    stripEffectOverrides(form, actor);
    expect("system.notes" in form).toBe(false);
  });

  it("актор без overrides — форма как есть", () => {
    const form = { "system.fate.max": 3 };
    stripEffectOverrides(form, { system: {}, _source: {} });
    expect(form["system.fate.max"]).toBe(3);
  });
});

describe("dropStaleCombatCounters — старое число ОД из формы не возвращает потраченное", () => {
  it("правили Стойку — ОД и Реакции в базу не уходят; правили ОД — уходят только они", () => {
    const form = () => ({ "system.actionPoints.value": 2, "system.reactions.value": 1, "system.meleeStance": "defensive" });
    expect(dropStaleCombatCounters(form(), "system.meleeStance")).toEqual({ "system.meleeStance": "defensive" });
    expect(dropStaleCombatCounters(form(), "system.actionPoints.value"))
      .toEqual({ "system.actionPoints.value": 2, "system.meleeStance": "defensive" });
  });
});
