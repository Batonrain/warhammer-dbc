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

// Sahara 13-5 (возврат QA 30.11): два быстрых сдвига времени — два
// параллельных обхода; запись флага у Foundry идёт через сервер, и второй
// обход успевал прочитать ещё «не предложено» → две карточки «Срок вышел».
describe("параллельные обходы срока (13-5)", () => {
  it("два обхода разом — одна карточка, даже когда флаг пишется с задержкой", async () => {
    const actor = makeActor();
    globalThis.game.actors = [actor];
    const item = actor.items[0];
    await activateItemUntil(item, { label: "Боевая форма Вампира", seconds: 1200, renew: RENEW });
    const realSet = item.setFlag;
    item.setFlag = async (s, k, v) => { await new Promise(r => setTimeout(r, 20)); return realSet(s, k, v); };
    resetCaptured();
    await Promise.all([clearExpiredActivations(1200), clearExpiredActivations(1260)]);
    expect(captured.chat).toHaveLength(1);
  });
});

import { serialized, coalesced, stepRunner } from "../../module/helpers/serial-queue.mjs";
import fs from "node:fs";
import path from "node:path";

describe("serialized: обработчик хука по одному", () => {
  it("второй вызов стартует после первого; ошибка цепочку не рвёт", async () => {
    const log = [];
    const f = serialized(async n => {
      log.push(`start${n}`);
      await new Promise(r => setTimeout(r, 10));
      if (n === 1) throw new Error("boom");
      log.push(`end${n}`);
    });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const p1 = f(1).catch(() => "err");
    const p2 = f(2);
    expect(await p1).toBe("err");
    await p2;
    expect(log).toEqual(["start1", "start2", "end2"]);
    errSpy.mockRestore();
  });
});

// Возврат QA 03.12: время мира тикает раз в 1–2 с, такт обхода дольше —
// у serialized очередь росла без конца, сроки вне боя не снимались.
describe("coalesced: такты времени мира не копятся", () => {
  it("пока идёт вызов, новые сливаются в один следующий с последними аргументами", async () => {
    const calls = [];
    let release;
    const f = coalesced(async (...a) => { calls.push(a); if (calls.length === 1) await new Promise(r => { release = r; }); });
    const p1 = f(1, 10);
    await Promise.resolve();
    const p2 = f(2, 20), p3 = f(3, 30), p4 = f(4, 40);
    release();
    await Promise.all([p1, p2, p3, p4]);
    expect(calls).toEqual([[1, 10], [4, 40]]);
  });
  it("merge суммирует dt слитых тактов", async () => {
    const calls = [];
    let release;
    const f = coalesced(async (t, dt) => { calls.push([t, dt]); if (calls.length === 1) await new Promise(r => { release = r; }); },
      (prev, next) => [next[0], prev[1] + next[1]]);
    const p1 = f(100, 1);
    await Promise.resolve();
    const p2 = f(102, 2), p3 = f(105, 3);
    release();
    await Promise.all([p1, p2, p3]);
    expect(calls).toEqual([[100, 1], [105, 5]]);
  });
  it("вызовы в одном синхронном куске сливаются ещё до старта", async () => {
    const calls = [];
    const f = coalesced(async (t, dt) => { calls.push([t, dt]); }, (prev, next) => [next[0], prev[1] + next[1]]);
    await Promise.all([f(1, 1), f(2, 2)]);
    expect(calls).toEqual([[2, 3]]);
  });
  it("синхронный throw обычной функции очередь не убивает", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const seen = [];
    const f = coalesced(n => { if (n === 1) throw new Error("sync"); seen.push(n); });
    await f(1);
    await f(2);
    expect(seen).toEqual([2]);
    errSpy.mockRestore();
  });
  it("ошибка такта не рвёт следующие; параллели нет", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let live = 0, maxLive = 0;
    const seen = [];
    const f = coalesced(async n => {
      live++; maxLive = Math.max(maxLive, live);
      await new Promise(r => setTimeout(r, 5));
      live--;
      if (n === 1) throw new Error("boom");
      seen.push(n);
    });
    const p1 = f(1);
    await new Promise(r => setTimeout(r, 0)); // такт 1 уже идёт
    const p2 = f(2);
    await Promise.all([p1, p2]);
    await f(3);
    expect(seen).toEqual([2, 3]);
    expect(maxLive).toBe(1);
    expect(errSpy).toHaveBeenCalledTimes(1);
    errSpy.mockRestore();
  });
});

describe("stepRunner: шаг не держит обработчик", () => {
  it("ошибка шага в консоль, следующий шаг идёт", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const step = stepRunner();
    const log = [];
    expect(await step("a", () => { throw new Error("x"); })).toBe("done");
    expect(await step("b", () => log.push("b"))).toBe("done");
    expect(log).toEqual(["b"]);
    expect(errSpy).toHaveBeenCalledTimes(1);
    errSpy.mockRestore();
  });
  it("зависший шаг отпускает через limitMs и до конца не запускается вторым", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const step = stepRunner({ limitMs: 20 });
    let release, runs = 0;
    const hang = () => { runs++; return new Promise(r => { release = r; }); };
    expect(await step("hang", hang)).toBe("late");
    expect(warnSpy.mock.calls[0][0]).toMatch(/«hang» идёт дольше/);
    expect(await step("hang", hang)).toBe("busy");
    expect(runs).toBe(1);
    release();
    await new Promise(r => setTimeout(r, 0));
    expect(await step("hang", () => { runs++; })).toBe("done");
    expect(runs).toBe(2);
    warnSpy.mockRestore();
  });
});

describe("hooks.mjs: сроки вне боя и конец боя", () => {
  const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../module/hooks.mjs"), "utf8");
  const head = src.indexOf(`Hooks.on("updateWorldTime", coalesced(async`);
  const body = src.slice(head, src.indexOf("}, (prev, next) =>", head));
  it("updateWorldTime — через coalesced, dt слитых тактов суммируется", () => {
    expect(head).toBeGreaterThan(0);
    expect(src.slice(head, src.indexOf("\n", src.indexOf("}, (prev, next) =>", head)))).toMatch(/\(prev, next\) => \[next\[0\], \(Number\(prev\[1\]\) \|\| 0\) \+ \(Number\(next\[1\]\) \|\| 0\)\]/);
  });
  it("срочные сроки — свой такт, длинный обход акторов — свой (возврат QA п.24①)", () => {
    const fastEnd = body.indexOf("}));");
    const fast = body.slice(0, fastEnd), slow = body.slice(fastEnd);
    for (const s of ["sweepExpiredControl", "sweepConditionDurations", "clearExpiredActivations", "endTimedZones"]) expect(fast, s).toContain(s);
    expect(fast).not.toContain("plateClock");
    expect(slow).toMatch(/\}\)\);\s*(\/\/[^\n]*\s*)*const actorTimeStep = stepRunner\(/);
    expect(slow).toContain(`Hooks.on("updateWorldTime", coalesced(async (worldTime, dt) => {`);
    expect(slow).toContain("plateClock");
    expect(slow).not.toContain("sweepConditionDurations");
  });
  it("контроль и сроки Состояний — первыми, до медленных обходов", () => {
    const at = s => body.indexOf(s);
    expect(at("sweepExpiredControl")).toBeGreaterThan(0);
    expect(at("sweepExpiredControl")).toBeLessThan(at("sweepConditionDurations"));
    expect(at("sweepConditionDurations")).toBeLessThan(at("clearExpiredActivations"));
    expect(at("sweepConditionDurations")).toBeLessThan(at("plateClock"));
  });
  it("каждый шаг такта — под worldTimeStep", () => {
    const line = i => body.slice(body.lastIndexOf("\n", i), body.indexOf("\n", i));
    // однострочные шаги — обёртка в той же строке
    for (const s of ["clearExpiredActivations", "lifeVirusClock", "clearExpiredThirstUnnatural", "endTimedZones"]) {
      expect(line(body.indexOf(s)), s).toContain("await worldTimeStep(");
    }
    // шаги-блоки — обёртка открыта в пределах пары строк выше
    for (const [s, near, step] of [["sweepExpiredControl", 2, "worldTimeStep"], ["sweepConditionDurations", 3, "worldTimeStep"], ["plateClock", 6, "actorTimeStep"]]) {
      const i = body.indexOf(s);
      const lines = body.slice(body.lastIndexOf(`await ${step}(`, i), i).split("\n").length - 1;
      expect(lines, s).toBeLessThanOrEqual(near);
    }
  });
  it("пропущенный шаг актора не теряет dt (Дестабилизация)", () => {
    expect(body).toMatch(/processDestabilizeTick\(actor, now, tickDt,/);
    expect(src).toMatch(/if \(ran === "busy"\) carriedDt\.set\(actor\.uuid, tickDt\);/);
  });
  it("конец боя снимает контроль сразу, до длинной цепочки", () => {
    const at = src.indexOf("await resolveTrancesForCombat(combat);");
    const handler = src.lastIndexOf(`Hooks.on("deleteCombat"`, at);
    const rel = src.indexOf("await releaseControlOnCombatEnd(combat);", handler);
    expect(rel).toBeGreaterThan(handler);
    expect(rel).toBeLessThan(at);
    expect(src.indexOf("await releaseControlOnCombatEnd(combat);", rel + 1)).toBe(-1);
  });
});
