// test/apps/item-activation-renew.test.mjs
//
// Боевая форма Вампира (Стадия Пакта 2, книга): «после Cor.b×10 минут в этой
// форме обязан либо вернуться в обычную форму, либо потратить ещё 3 Жажды».
// Раньше срок молча снимал форму. Теперь у срочной активации с продлением
// (renew) по сроку — карточка «Вернуться / Потратить 3 Жажды» (#595), форма
// держится до выбора; повторный ход часов вторую карточку не шлёт.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, vi } from "vitest";

const spent = [];
vi.mock("../../module/combat/capability-cost.mjs", () => ({
  spendCapabilityCost: async (actor, cost, label) => {
    if (actor._broke) return false;
    spent.push({ cost, label });
    return true;
  }
}));

const { activateItemUntil, clearExpiredActivations, resolveActivationRenew } =
  await import("../../module/apps/item-activation.mjs");
const { activationExpiryAction, activationData } = await import("../../module/rules/item-activation.mjs");

const NS = "warhammer-dbc";
function makeItem(actor) {
  const flags = {};
  const item = {
    name: "Стадия Пакта 2", uuid: "Actor.a.Item.i", actor, isOwner: true,
    get flags() { return { [NS]: flags }; },
    getFlag: (_s, k) => flags[k],
    setFlag: async (_s, k, v) => { flags[k] = structuredClone(v); },
    unsetFlag: async (_s, k) => { delete flags[k]; }
  };
  return item;
}
function makeActor() {
  const actor = { name: "Вампир", uuid: "Actor.a", items: [], system: { corruptionBonus: 2 } };
  actor.items.push(makeItem(actor));
  return actor;
}
const RENEW = { pool: "res:thirst", amount: 3, label: "3 Жажды" };

beforeEach(() => {
  resetCaptured();
  spent.length = 0;
  globalThis.game.time = { worldTime: 0 };
  globalThis.game.scenes = [];
});

describe("activationExpiryAction (чистая)", () => {
  it("без продления — снять; с продлением — предложить, уже предложено — ждать", () => {
    expect(activationExpiryAction(activationData({ until: 10 }))).toBe("deactivate");
    expect(activationExpiryAction(activationData({ until: 10, renew: RENEW }))).toBe("offer");
    expect(activationExpiryAction({ ...activationData({ until: 10, renew: RENEW }), pending: true })).toBe("wait");
  });
  it("renew нормализуется: без пула или цены — не сохраняется", () => {
    expect(activationData({ until: 10, renew: { pool: "", amount: 3 } }).renew).toBeUndefined();
    expect(activationData({ until: 10, renew: { ...RENEW, seconds: 1200 } }).renew)
      .toEqual({ pool: "res:thirst", amount: 3, label: "3 Жажды", seconds: 1200 });
  });
});

describe("срок Боевой формы", () => {
  it("срок вышел — карточка с выбором, форма не снята; второй ход часов — без второй карточки", async () => {
    const actor = makeActor();
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { label: "Боевая форма Вампира", seconds: 1200, renew: RENEW });
    resetCaptured();

    await clearExpiredActivations(1200);
    expect(item.getFlag(NS, "activated")).toBeTruthy();
    expect(captured.chat).toHaveLength(1);
    const html = captured.chat[0].content;
    expect(html).toContain("Вернуться");
    expect(html).toContain("Потратить 3 Жажды");
    expect(html).toContain('data-item-uuid="Actor.a.Item.i"');

    await clearExpiredActivations(1300);
    expect(captured.chat).toHaveLength(1);
  });

  it("«Вернуться» — форма снята", async () => {
    const actor = makeActor();
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { seconds: 1200, renew: RENEW });
    await clearExpiredActivations(1200);
    await resolveActivationRenew(item, "back");
    expect(item.getFlag(NS, "activated")).toBeUndefined();
  });

  it("«Потратить 3 Жажды» — цена списана, новый срок Cor.b×10 мин от текущего времени", async () => {
    const actor = makeActor();
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { seconds: 1200, renew: RENEW });
    await clearExpiredActivations(1200);
    globalThis.game.time.worldTime = 1500;
    await resolveActivationRenew(item, "renew");
    expect(spent).toEqual([{ cost: { pool: "res:thirst", amount: 3 }, label: "Боевая форма — продление" }]);
    const st = item.getFlag(NS, "activated");
    expect(st.until).toBe(1500 + 1200);
    expect(st.pending).toBeFalsy();
    // следующий срок — снова выбор
    resetCaptured();
    await clearExpiredActivations(2700);
    expect(captured.chat).toHaveLength(1);
  });

  it("Жажды не хватило — форма остаётся, выбор не сгорает", async () => {
    const actor = makeActor();
    actor._broke = true;
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { seconds: 1200, renew: RENEW });
    await clearExpiredActivations(1200);
    await resolveActivationRenew(item, "renew");
    expect(item.getFlag(NS, "activated")?.pending).toBe(true);
  });

  it("без продления срок снимает форму, как раньше", async () => {
    const actor = makeActor();
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { seconds: 600 });
    await clearExpiredActivations(600);
    expect(item.getFlag(NS, "activated")).toBeUndefined();
  });
});
