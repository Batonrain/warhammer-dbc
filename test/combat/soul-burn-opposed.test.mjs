// test/combat/soul-burn-opposed.test.mjs
//
// Выжигание Души (книга стр. 289, core-5 п.1): «тест на W+тPR×5 vs W+тPR×5.
// Если псайкер побеждает, он наносит противнику d10 непоглощаемого E Dmg за
// каждый Успех. … каждым оружием не более 1 раза в Раунд (не Ход!)».
// Победа — по общему встречному тесту (rules/test-kind.mjs::resolveOpposed):
// Провалы проигравшего тоже идут в разницу.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { soulBurnUsedThisRound, markSoulBurn } from "../../module/rules/soul-burn.mjs";

const { _executeSoulBurn } = await import("../../module/hooks.mjs");

const store = () => {
  const flags = {};
  return { getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; }, flags };
};
const caster = () => ({
  id: "psy1", name: "Псайкер", uuid: "Actor.psy1", type: "character", items: [], ...store(),
  system: { characteristics: { wp: { total: 30 } }, psyker: { currentRating: 2 } }       // Порог 40
});
function victim() {
  const v = {
    id: "vic1", name: "Жертва", uuid: "Actor.vic1", type: "character", items: [], getFlag: () => undefined,
    system: {
      absorption: { body: 0, toughnessBonus: 0, propFlags: {} },
      characteristics: { wp: { total: 30, bonus: 3 }, t: { bonus: 4, total: 40 }, int: { bonus: 5, total: 50 } },
      psyker: { currentRating: 0 }, wounds: { value: 40, critical: 0, max: 40 }                   // Порог 30
    },
    async update() {}
  };
  return v;
}

beforeEach(() => { resetCaptured(); globalThis.game.combat = undefined; });
afterEach(() => { globalThis.game.combat = undefined; });

describe("Выжигание Души — встречный тест", () => {
  it("псайкер 2 Успеха, цель 2 Провала → 4d10", async () => {
    captured.dice = [25, 45, 1, 1, 1, 1];        // 40−25 → 2 Успеха; 45 vs 30 → 2 Провала
    await _executeSoulBurn(caster(), victim());
    const card = captured.chat.at(-1).content;
    expect(card).toContain("4d10");
  });
  it("оба провалили: меньше Провалов побеждает", async () => {
    captured.dice = [45, 65, 1, 1, 1];                 // псайкер 1 Провал, цель 4 Провала → псайкер с 3
    await _executeSoulBurn(caster(), victim());
    expect(captured.chat.at(-1).content).toContain("3d10");
  });
  it("ничья по Успехам — выше Порог (псайкер 40 > 30)", async () => {
    captured.dice = [35, 25, 1];                 // оба 1 Успех → Порог решает, перевес 1
    await _executeSoulBurn(caster(), victim());
    expect(captured.chat.at(-1).content).toContain("1d10");
  });
  it("цель победила — урона нет", async () => {
    captured.dice = [39, 5];                     // псайкер 1 Успех, цель 3 Успеха
    await _executeSoulBurn(caster(), victim());
    expect(captured.chat.at(-1).content).toContain("Цель устояла");
  });
});

describe("Выжигание Души — каждым оружием не больше 1 раза в Раунд", () => {
  it("метка по оружию и Раунду", () => {
    expect(soulBurnUsedThisRound(null, "c1:1", "w1")).toBe(false);
    const st = markSoulBurn(null, "c1:1", "w1");
    expect(soulBurnUsedThisRound(st, "c1:1", "w1")).toBe(true);
    expect(soulBurnUsedThisRound(st, "c1:1", "w2")).toBe(false);   // другое оружие — можно
    expect(soulBurnUsedThisRound(st, "c1:2", "w1")).toBe(false);   // новый Раунд — можно
    expect(soulBurnUsedThisRound(st, null, "w1")).toBe(false);     // вне боя ограничения нет
  });
  it("второе Выжигание тем же оружием в Раунде — отказ без бросков", async () => {
    globalThis.game.combat = { id: "c1", round: 1, started: true, combatants: [] };
    const a = caster();
    captured.dice = [25, 45, 1, 1, 1, 1];
    await _executeSoulBurn(a, victim(), { weaponId: "w1" });
    const n = captured.chat.length;
    captured.dice = [25, 45, 1, 1, 1, 1];
    await _executeSoulBurn(a, victim(), { weaponId: "w1" });
    expect(captured.chat.length).toBe(n);
    expect(captured.warnings.join(" ")).toMatch(/1 раза в Раунд/);
  });
});

// Фидбек игроков 27.12: Выжигание упало с ошибкой, а «1 раз в Раунд» уже потрачен.
describe("Выжигание Души — чужая цель и сбой", () => {
  let prev;
  const emitted = [];
  beforeEach(() => {
    emitted.length = 0;
    prev = { socket: globalThis.game.socket, users: globalThis.game.users, user: globalThis.game.user };
    globalThis.game.socket = { emit: (_c, payload) => emitted.push(payload) };
    globalThis.game.users = { activeGM: { id: "gm" } };
    globalThis.game.user = { ...globalThis.game.user, id: "u1", isGM: false };
  });
  afterEach(() => { Object.assign(globalThis.game, prev); });

  it("цель не своя — урон уходит МИ, на карточке Раны до и после", async () => {
    const v = victim();
    v.isOwner = false;
    let wrote = false;
    v.update = async () => { wrote = true; };
    captured.dice = [25, 45, 3, 3, 3, 3];        // 4d10 по 3 → 12
    await _executeSoulBurn(caster(), v);
    expect(wrote).toBe(false);
    expect(emitted.at(-1)).toMatchObject({ targetUuid: "Actor.vic1", op: { kind: "soulBurnDamage", amount: 12 } });
    expect(captured.chat.at(-1).content).toMatch(/Раны: <b>40<\/b> → <b>28<\/b>/);
  });

  it("цель не своя и МИ нет в игре — Раны на карточке без изменений", async () => {
    globalThis.game.users = { activeGM: null };
    const v = victim();
    v.isOwner = false;
    captured.dice = [25, 45, 3, 3, 3, 3];
    await _executeSoulBurn(caster(), v);
    expect(captured.chat.at(-1).content).toMatch(/Раны: <b>40<\/b> → <b>40<\/b>/);
  });

  it("сбой уже после урона — метка Раунда остаётся (второго Выжигания нет)", async () => {
    globalThis.game.combat = { id: "c1", round: 1, started: true, combatants: [] };
    const a = caster();
    a.unsetFlag = async (_s, k) => { delete a.flags[k]; };
    const chat = globalThis.ChatMessage.create;
    globalThis.ChatMessage.create = async () => { throw new Error("карточка"); };
    captured.dice = [25, 45, 1, 1, 1, 1];
    try {
      await expect(_executeSoulBurn(a, victim(), { weaponId: "w1" })).rejects.toThrow("карточка");
    } finally { globalThis.ChatMessage.create = chat; }
    expect(soulBurnUsedThisRound(a.flags.soulBurnWeapons, "c1:1", "w1")).toBe(true);
  });

  it("сбой посреди Выжигания — метка «1 раз в Раунд» снимается", async () => {
    globalThis.game.combat = { id: "c1", round: 1, started: true, combatants: [] };
    const a = caster();
    a.unsetFlag = async (_s, k) => { delete a.flags[k]; };
    const v = victim();
    v.update = async () => { throw new Error("нет прав"); };
    captured.dice = [25, 45, 1, 1, 1, 1];
    await expect(_executeSoulBurn(a, v, { weaponId: "w1" })).rejects.toThrow("нет прав");
    expect(soulBurnUsedThisRound(a.flags.soulBurnWeapons, "c1:1", "w1")).toBe(false);
  });
});
