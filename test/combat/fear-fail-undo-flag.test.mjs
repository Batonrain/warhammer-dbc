// test/combat/fear-fail-undo-flag.test.mjs
//
// Возврат QA 30.11 (находка на 596-t6): переброс обычного теста Страха за
// Очко и вышел успех — а Шок/Без сознания оставались. Карточка Страха хранила
// откат только для Демона, «Веры в прошлое» и командира; меню Очков (hooks.mjs)
// и «+10» читают общий флаг отката карточки (rules/fail-undo.mjs). Теперь
// карточка Страха кладёт его всегда, когда провал что-то наложил.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { _executeFearRoll } from "../../module/combat/fear.mjs";
import { FAIL_UNDO_FLAG, failUndoOf, failUndoLabels, rerollFailUndoPlan } from "../../module/rules/fail-undo.mjs";

const NS = "warhammer-dbc";
const makeActor = () => ({
  id: "a1", uuid: "Actor.a1", name: "Ф", type: "character", items: [], effects: [], flags: {},
  getFlag: () => undefined, setFlag: async () => {}, update: async () => {},
  createEmbeddedDocuments: async () => [],
  system: { characteristics: { wp: { total: 40 } }, fatigue: { value: 0, max: 0 }, fate: { value: 1 }, conditions: {} }
});

describe("карточка Страха: общий флаг отката", () => {
  it("провал с Шоком — флаг отката с uuid бросавшего; переброс-успех его снимет", async () => {
    resetCaptured();
    captured.nextRoll = 99;
    await _executeFearRoll(makeActor(), 2, "normal", 0, 0);
    const card = captured.chat.at(-1);
    const fu = card.flags?.[NS]?.[FAIL_UNDO_FLAG];
    expect(fu).toBeTruthy();
    expect(fu.actorUuid).toBe("Actor.a1");
    expect(fu.shock?.conditions?.length).toBeGreaterThan(0);
    const msg = { flags: card.flags, getFlag: (ns, k) => card.flags?.[ns]?.[k] };
    expect(failUndoOf(msg)).toEqual(fu);
    expect(rerollFailUndoPlan({ prevFailUndo: fu, hit: true })).toEqual({ revert: true, carry: false });
    expect(failUndoLabels(fu)).toContain("Шок Страха");
  });

  it("успех — флага отката нет", async () => {
    resetCaptured();
    captured.nextRoll = 5;
    await _executeFearRoll(makeActor(), 2, "normal", 0, 0);
    expect(captured.chat.at(-1).flags?.[NS]?.[FAIL_UNDO_FLAG]).toBeUndefined();
  });
});
