// test/apps/infamy-points-max.test.mjs
//
// actorInfamyMax (wdbc-k1hc): максимум пула Очков Бесчестия у Хаосита/
// Демон-Принца — Inf.b, а не хранимый system.fate.max (та же развилка, что
// у actor-sheet.mjs::_infamyMax/hud.mjs — расхождение с fate.max объявлено
// багом, не альтернативной механикой).

import { describe, it, expect } from "vitest";
import { actorInfamyMax, changeActorInfamy } from "../../module/apps/infamy-points.mjs";

describe("actorInfamyMax", () => {
  it("Хаосит (alignment heretic) — Inf.b, не fate.max", () => {
    const actor = { type: "character", system: {
      alignment: "heretic", fate: { max: 3 }, characteristics: { inf: { bonus: 4 } }
    } };
    expect(actorInfamyMax(actor)).toBe(4);
  });

  it("Демон-Принц — Inf.b тоже, fate.max у него роли не играет", () => {
    const actor = { type: "demonPrince", system: {
      fate: { max: 9 }, characteristics: { inf: { bonus: 5 } }
    } };
    expect(actorInfamyMax(actor)).toBe(5);
  });

  it("обычный лоялист — собственный system.fate.max", () => {
    const actor = { type: "character", system: {
      alignment: "loyalist", fate: { max: 3 }, characteristics: { inf: { bonus: 4 } }
    } };
    expect(actorInfamyMax(actor)).toBe(3);
  });

  it("отрицательное/нечисловое значение клампится в 0", () => {
    expect(actorInfamyMax({ type: "character", system: { alignment: "heretic" } })).toBe(0);
    expect(actorInfamyMax({ type: "character", system: {} })).toBe(0);
    expect(actorInfamyMax({ type: "character" })).toBe(0);
  });
});

// «Рядовые противники, даже имеющие свое Бесчестие, лишены этой способности»
// (корбук, Очки Бесчестия) — флажок system.rankAndFile, стр. 4.
describe("actorInfamyMax — Рядовой", () => {
  it("у Рядового Очков Бесчестия нет ни у лоялиста, ни у Хаосита", () => {
    expect(actorInfamyMax({ type: "character", system: {
      rankAndFile: true, alignment: "loyalist", fate: { max: 3 } } })).toBe(0);
    expect(actorInfamyMax({ type: "character", system: {
      rankAndFile: true, alignment: "heretic", characteristics: { inf: { bonus: 4 } } } })).toBe(0);
  });
});

describe("changeActorInfamy — пул сверх максимума (QA 26.12)", () => {
  const heretic = (value, inf = 0) => {
    const a = { type: "character", system: { alignment: "heretic", fate: { value }, characteristics: { inf: { bonus: inf } } },
      async update(u) { a.system.fate.value = u["system.fate.value"]; } };
    return a;
  };
  it("начисление не режет уже накопленное сверх максимума, но и не растит его", async () => {
    const a = heretic(2, 0);
    expect((await changeActorInfamy(a, 1)).after).toBe(2);
    expect((await changeActorInfamy(heretic(1, 3), 5)).after).toBe(3);
  });
  it("возврат потраченного Очка (refund) потолком не режется", async () => {
    const a = heretic(2, 0);
    expect((await changeActorInfamy(a, 1, { refund: true })).after).toBe(3);
  });
  it("списание как было", async () => {
    expect((await changeActorInfamy(heretic(2, 0), -1)).after).toBe(1);
    expect((await changeActorInfamy(heretic(0, 2), -1)).after).toBe(0);
  });
});
