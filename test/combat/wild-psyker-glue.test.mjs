// Аудит 32: Дикий Псайкер, Foundry-обвязка (combat/wild-psyker.mjs) — ветки,
// которые пишут в актора: Щит Цепей принимает попадание, регенерирует в начале
// Хода, платит за Цепи Стремительности, получает Раны от Пожирателя Смерти и
// Остаточного Поглощения. Арифметика Щита покрыта в wild-psyker-talents.test;
// здесь — ЧТО и КОГДА пишется в system.resourcePools и флаг «Щит отключён».
import { describe, it, expect, vi, beforeEach } from "vitest";
import "../support/foundry-stub.mjs";

const test = { success: true, deg: 1 };
const ask = { number: 1 };
const veil = { total: 0 };

vi.mock("../../module/combat/psyker-elite-common.mjs", () => ({
  eliteTest: vi.fn(async () => ({ ...test })),
  askNumber: vi.fn(async () => ask.number),
  infoCard: vi.fn(async () => {}),
  setTurnFlag: vi.fn(async () => {}),
  tickTurnFlags: vi.fn(async () => []),
  actorsDistance: vi.fn(() => 0)
}));
vi.mock("../../module/combat/psyker-elite-hooks-state.mjs", () => ({
  setPendingManifest: vi.fn(async () => {}), pendingManifest: vi.fn(() => ({}))
}));
vi.mock("../../module/combat/action-economy.mjs", () => ({ spendReaction: vi.fn(async () => true) }));
vi.mock("../../module/combat/char-damage.mjs", () => ({ applyCharDamage: vi.fn(async () => ({ applied: 0, died: false })) }));
vi.mock("../../module/rules/veil-steps.mjs", () => ({ veilStepsFor: vi.fn(() => ({ ...veil })) }));

const { chainShieldIntercept, processWildPsykerTurnStart, useChainsOfAlacrity, useDeathEater, onPsyPowerPreUpdate } =
  await import("../../module/combat/wild-psyker.mjs");
const { setTurnFlag, eliteTest } = await import("../../module/combat/psyker-elite-common.mjs");

const NS = "warhammer-dbc";
const POOL = "system.resourcePools.chainShield";
const DOWN = `flags.${NS}.chainShieldDown`;

/** Точечный путь как у Foundry update: «a.b.c» → вложенное поле. */
function setPath(obj, path, v) {
  const parts = path.split(".");
  const last = parts.pop();
  let o = obj;
  for (const p of parts) o = (o[p] ??= {});
  o[last] = v;
}

/** Дикий Псайкер: бPR 3 (Щит 9 Ран), тPR 3, W.b 4. */
function psyker({ talents = [], pool = 9, down = false, cur = 3 } = {}) {
  const items = [{ type: "trait", name: "Shield of Chains / Щит Цепей" },
    ...talents.map(name => ({ type: "talent", name }))];
  const a = {
    name: "Дикий", uuid: "Actor.wild", isOwner: true, items,
    system: {
      psyker: { rating: 3, currentRating: cur },
      characteristics: { wp: { total: 45, bonus: 4 } },
      corruption: { value: 20 },
      resourcePools: { chainShield: pool }
    },
    flags: { [NS]: { chainShieldDown: down } },
    updates: [],
    getFlag: (_ns, k) => a.flags[NS][k],
    update: vi.fn(async d => { a.updates.push(d); for (const [k, v] of Object.entries(d)) setPath(a, k, v); })
  };
  return a;
}

beforeEach(() => {
  Object.assign(test, { success: true, deg: 1 });
  ask.number = 1;
  veil.total = 0;
  vi.mocked(setTurnFlag).mockClear();
  vi.mocked(eliteTest).mockClear();
  globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn() } };
  // Заглушка отдаёт undefined на любой путь — модулю нужен настоящий разбор.
  foundry.utils.getProperty = (o, p) => p.split(".").reduce((x, k) => x?.[k], o);
});

describe("Щит Цепей принимает попадание", () => {
  it("урон сверх Ран: Щит в 0 и отключён, лишнее съедено (handled)", async () => {
    const a = psyker();
    // 20 − AP 3 − W.b 4 = 13 ≥ 9 Ран.
    const r = await chainShieldIntercept(a, { rawDamage: 20 });
    expect(r.handled).toBe(true);
    expect(a.updates).toEqual([{ [POOL]: 0, [DOWN]: true }]);
  });
  it("урон меньше Ран: Щит теряет часть и остаётся включён", async () => {
    const a = psyker();
    await chainShieldIntercept(a, { rawDamage: 10 });   // 10 − 7 = 3
    expect(a.updates).toEqual([{ [POOL]: 6, [DOWN]: false }]);
  });
  it("Щит не берёт урон: ignored, Щит отключён, Щит пуст — handled:false и ни одной записи", async () => {
    const a = psyker();
    expect((await chainShieldIntercept(a, { rawDamage: 20, ignored: true })).handled).toBe(false);
    const off = psyker({ pool: 5, down: true });
    expect((await chainShieldIntercept(off, { rawDamage: 20 })).handled).toBe(false);
    const empty = psyker({ pool: 0 });
    expect((await chainShieldIntercept(empty, { rawDamage: 20 })).handled).toBe(false);
    expect([...a.updates, ...off.updates, ...empty.updates]).toEqual([]);
  });
});

describe("Начало Хода: регенерация", () => {
  it("отключённый Щит восстановил все Раны — снова включён", async () => {
    const a = psyker({ pool: 6, down: true });
    await processWildPsykerTurnStart(a);
    expect(a.updates).toEqual([{ [POOL]: 9, [DOWN]: false }]);
  });
  it("Раны не изменились (тPR 0), но Щит полон и помечен отключённым — метка снимается", async () => {
    const a = psyker({ pool: 9, down: true, cur: 0 });
    await processWildPsykerTurnStart(a);
    expect(a.updates).toEqual([{ [POOL]: 9, [DOWN]: false }]);
  });
  it("частичная регенерация отключённого: Раны растут, Щит остаётся отключён; Завеса < 0 — без записи", async () => {
    const a = psyker({ pool: 2, down: true });
    await processWildPsykerTurnStart(a);
    expect(a.updates).toEqual([{ [POOL]: 5, [DOWN]: true }]);
    veil.total = -1;
    const b = psyker({ pool: 2 });
    await processWildPsykerTurnStart(b);
    expect(b.updates).toEqual([]);
  });
});

describe("Цепи Стремительности", () => {
  const talent = "Chains of Alacrity / Цепи Стремительности";
  it("тPR списывается со Щита, метка на 1 начало Хода", async () => {
    const a = psyker({ talents: [talent] });
    await useChainsOfAlacrity(a);
    expect(a.updates).toEqual([{ [POOL]: 6, [DOWN]: false }]);
    expect(setTurnFlag).toHaveBeenCalledWith(a, "chainsOfAlacrity", 1);
  });
  it("тPR больше остатка — Щит в 0 и отключён; отключённым платить нельзя", async () => {
    const a = psyker({ talents: [talent], pool: 2 });
    await useChainsOfAlacrity(a);
    expect(a.updates).toEqual([{ [POOL]: 0, [DOWN]: true }]);
    const off = psyker({ talents: [talent], pool: 5, down: true });
    await useChainsOfAlacrity(off);
    expect(off.updates).toEqual([]);
    expect(setTurnFlag).toHaveBeenCalledTimes(1);
  });
});

describe("Пожиратель Смерти", () => {
  const talent = "Death Eater / Пожиратель Смерти";
  it("Успехи → Раны Щиту; отключённый остаётся отключён, пока не полон", async () => {
    const a = psyker({ talents: [talent], pool: 3, down: true });
    ask.number = 3; test.deg = 4;
    await useDeathEater(a);
    expect(eliteTest.mock.calls[0][1].mod).toBe(10);   // +5 за каждого после первого
    expect(a.updates).toEqual([{ [POOL]: 7, [DOWN]: true }]);
  });
  it("добрал до максимума — Щит включён, сверх максимума не растёт", async () => {
    const a = psyker({ talents: [talent], pool: 6, down: true });
    test.deg = 5;
    await useDeathEater(a);
    expect(a.updates).toEqual([{ [POOL]: 9, [DOWN]: false }]);
  });
  it("провал теста или 0 умерших — ничего не пишется", async () => {
    const a = psyker({ talents: [talent], pool: 3 });
    test.success = false;
    await useDeathEater(a);
    ask.number = 0;
    await useDeathEater(a);
    expect(eliteTest).toHaveBeenCalledTimes(1);
    expect(a.updates).toEqual([]);
  });
});

describe("Остаточное Поглощение (preUpdateItem)", () => {
  const power = caster => ({ type: "psychicPower", name: "Smite / Кара", actor: caster, system: { isSustained: true, sustainedEpr: 4 } });
  it("снятие поддержания: эPR уходит в Щит псайкера с Талантом", async () => {
    const a = psyker({ talents: ["Residual Absorption / Остаточное Поглощение"], pool: 3 });
    onPsyPowerPreUpdate(power(a), { system: { isSustained: false } });
    await vi.waitFor(() => expect(a.updates).toEqual([{ [POOL]: 7, [DOWN]: false }]));
  });
  it("прочие правки силы и включение поддержания — Щит не трогается", async () => {
    const a = psyker({ talents: ["Residual Absorption / Остаточное Поглощение"], pool: 3 });
    onPsyPowerPreUpdate(power(a), { system: { cost: 100 } });
    onPsyPowerPreUpdate(power(a), { system: { isSustained: true } });
    onPsyPowerPreUpdate({ ...power(a), system: { isSustained: false, sustainedEpr: 4 } }, { system: { isSustained: false } });
    await new Promise(r => setTimeout(r, 0));
    expect(a.updates).toEqual([]);
  });
});
