// Несвязанный токен собирает актора лениво, а источники правил при подготовке
// опрашивают токены сцены. До починки недособранный токен собирался заново до
// переполнения стека в каждом источнике, и клиент зависал при загрузке мира.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import "../support/foundry-stub.mjs";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { WarhammerTokenDocument } from "../../module/documents/token.mjs";
import { collectRules } from "../../module/rules/collect.mjs";
import "../../module/rules/sources.mjs";

// Правим предков, от которых классы наследуют на деле, и возвращаем как было:
// модули в прогоне общие на все файлы.
const coreToken = Object.getPrototypeOf(WarhammerTokenDocument.prototype);
const coreActor = Object.getPrototypeOf(WarhammerActor.prototype);
const corePrepare = coreActor.prepareData;
const DEPTH_LIMIT = 5;
let depth = 0, built = [];

beforeAll(() => {
  // Ленивая сборка — как у ядра: isLazyDelta, пока delta не построена, а готова
  // она только после подготовки данных её актора (common/documents/token.mjs, ActorDeltaField).
  Object.defineProperty(coreToken, "isLazyDelta", { configurable: true, get() { return !this._synthetic; } });
  Object.defineProperty(coreToken, "actor", { configurable: true, get() {
    if (this._synthetic) return this._synthetic;
    if (depth >= DEPTH_LIMIT) throw new RangeError("рекурсия сборки актора");
    depth++;
    try {
      built.push(this.id);
      const actor = Object.assign(new WarhammerActor(), { id: this.id, type: "minion", system: {}, items: [], flags: {} });
      actor.prepareData();
      return this._synthetic = actor;
    } finally { depth--; }
  } });
  // Настоящая подготовка спрашивает правила у всех источников.
  coreActor.prepareData = function () { collectRules(this); };
});

afterAll(() => {
  delete coreToken.isLazyDelta;
  delete coreToken.actor;
  coreActor.prepareData = corePrepare;
});

afterEach(() => { delete globalThis.canvas; built = []; });

const scene = (...ids) => {
  const tokens = ids.map(id => Object.assign(new WarhammerTokenDocument(), { id }));
  globalThis.canvas = { scene: { tokens, grid: { size: 100 } } };
  return tokens;
};

describe("актор несвязанного токена", () => {
  it("собирается один раз, а не заходит в самого себя", () => {
    const [t] = scene("a");
    expect(t.actor?.id).toBe("a");
    expect(built).toEqual(["a"]);
  });

  it("при подготовке не тянет за собой сборку соседей по сцене", () => {
    const [a] = scene("a", "b", "c");
    expect(a.actor?.id).toBe("a");
    expect(built).toEqual(["a"]);
  });

  it("вне подготовки видны все токены сцены", () => {
    const tokens = scene("a", "b", "c");
    expect(tokens.map(t => t.actor?.id)).toEqual(["a", "b", "c"]);
  });

  it("сбой подготовки не оставляет токены без акторов", () => {
    const [t] = scene("a");
    const real = coreActor.prepareData;
    coreActor.prepareData = () => { throw new Error("сбой"); };
    expect(() => new WarhammerActor().prepareData()).toThrow("сбой");
    coreActor.prepareData = real;
    expect(t.actor?.id).toBe("a");
  });
});
