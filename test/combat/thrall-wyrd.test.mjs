// test/combat/thrall-wyrd.test.mjs — Тралл-Вирд (core-12-m п.8): Миньон принимает
// Феномен/Прорыв хозяина на себя ценой жизни, за Реакцию, не дальше W×10 м.
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { thrallWyrdsOf, thrallWyrdRange, thrallWyrdButtonHtml, performThrallWyrdDeath } from "../../module/combat/thrall-wyrd.mjs";

const psyker = { uuid: "Actor.psy", name: "Псайкер", isOwner: true, system: { characteristics: { wp: { total: 45 } } } };
function thrall(uuid = "Actor.t1", master = "Actor.psy", dead = false) {
  const flags = { deceased: dead };
  return { uuid, name: "Тралл", system: { masterUuid: master },
    items: [{ type: "trait", name: "Thrall-Wyrd / Тралл-Вирд", system: {} }],
    getFlag: (_n, k) => flags[k], setFlag: async (_n, k, v) => { flags[k] = v; }, update: async () => {} };
}
let prev;
beforeEach(() => { resetCaptured(); prev = globalThis.game.actors; });
afterEach(() => { globalThis.game.actors = prev; });

describe("Тралл-Вирд", () => {
  it("свои живые Тралл-Вирды; чужие и мёртвые — нет", () => {
    const list = [thrall("Actor.t1"), thrall("Actor.t2", "Actor.other"), thrall("Actor.t3", "Actor.psy", true)];
    expect(thrallWyrdsOf(psyker, list).map(a => a.uuid)).toEqual(["Actor.t1"]);
  });
  it("радиус — W×10 м", () => { expect(thrallWyrdRange(psyker)).toBe(450); });
  it("кнопка есть только при Тралл-Вирде", () => {
    globalThis.game.actors = [thrall()];
    expect(thrallWyrdButtonHtml(psyker)).toMatch(/wh-thrall-wyrd-btn/);
    globalThis.game.actors = [];
    expect(thrallWyrdButtonHtml(psyker)).toBe("");
  });
  it("ГМ убивает только Тралл-Вирда этого хозяина", async () => {
    const mine = thrall(), stranger = thrall("Actor.t9", "Actor.other");
    await performThrallWyrdDeath(stranger, psyker);
    expect(stranger.getFlag("warhammer-dbc", "deceased")).toBe(false);
    await performThrallWyrdDeath(mine, psyker);
    expect(mine.getFlag("warhammer-dbc", "deceased")).toBe(true);
  });
});
