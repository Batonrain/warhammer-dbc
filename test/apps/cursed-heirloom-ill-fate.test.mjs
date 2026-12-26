// Проклятое Наследство «Злой Рок» (Арсенал стр. 62): при каждой трате Очков Бесчестия d10,
// на 1 Очко уходит без эффекта. Аудит 25.12, «досчитать руками».
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spendFromInfamyPool } from "../../module/apps/infamy-points.mjs";

const NS = "warhammer-dbc";
function actorWith(curseKey) {
  const items = curseKey ? [{ id: "w1", type: "weapon", name: "Клинок", flags: { [NS]: { cursedHeirloom: { key: curseKey } } } }] : [];
  return {
    id: "a1", uuid: "Actor.a1", name: "Еретик", type: "character", isOwner: true,
    system: { alignment: "heretic", fate: { value: 3, max: 5 }, characteristics: { inf: { bonus: 5 } }, conditions: {} },
    flags: { [NS]: {} }, items, updates: [],
    getFlag(ns, k) { return this.flags[ns]?.[k]; },
    async setFlag(ns, k, v) { (this.flags[ns] ??= {})[k] = v; },
    async unsetFlag(ns, k) { delete this.flags[ns]?.[k]; },
    async update(u) { this.updates.push(u); if ("system.fate.value" in u) this.system.fate.value = u["system.fate.value"]; }
  };
}

const realGetProperty = globalThis.foundry.utils.getProperty;
beforeEach(() => {
  resetCaptured();
  globalThis.foundry.utils.getProperty = (o, p) => String(p).split(".").reduce((x, k) => x?.[k], o);
});
afterEach(() => { globalThis.foundry.utils.getProperty = realGetProperty; });

describe("Злой Рок", () => {
  it("d10 = 1: Очко списано, трата возвращает null (без эффекта)", async () => {
    captured.nextRoll = 1;
    const a = actorWith("illFate");
    expect(await spendFromInfamyPool(a, 1, "system.fate.value")).toBe(null);
    expect(a.system.fate.value).toBe(2);
    expect(captured.chat.at(-1).content).toContain("Злой Рок");
  });
  it("d10 > 1: обычная трата, пул пишет вызывающий", async () => {
    captured.nextRoll = 7;
    const a = actorWith("illFate");
    const r = await spendFromInfamyPool(a, 1, "system.fate.value");
    expect(captured.warnings).toEqual([]);
    expect(r.poolValue).toBe(2);
    expect(a.updates).toHaveLength(0);
  });
  it("без проклятья и при принудительной потере — без броска", async () => {
    captured.nextRoll = 1;
    expect((await spendFromInfamyPool(actorWith("toxic"), 1, "system.fate.value")).poolValue).toBe(2);
    expect((await spendFromInfamyPool(actorWith("illFate"), 1, "system.fate.value", { forced: true })).poolValue).toBe(2);
  });
});
