// test/sheets/tech-process.test.mjs
//
// core-7 п.3 (книга стр. 367–368): Усталость вместо ⚡, Процесс встаёт сам после
// успешной активации, Уникальный Процесс, одна Доктрина, Манипула (Х) руками.

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { activateTechMiracle, startTechProcess, cognitionRest } from "../../module/sheets/tabs/tech.mjs";
import { energyShortfall, processEnergyTotal, uniqueProcessBlock, doctrinesToDrop, manipulaHands }
  from "../../module/rules/tech-process.mjs";

function miracle(extra = {}, id = "m1", name = "Тестовое Чудо") {
  const it = { id, name, type: "techPower",
    system: { miracleType: "", extraTypes: [], rating: 0, cognitionCost: 0, energyCost: 0, testSkill: "techUse", testMod: 0,
      iron: "", damage: "", weaponProps: [], process: false, sustained: false, ...extra }, updates: [], effects: [],
    update: async d => { it.updates.push(d); for (const [k, v] of Object.entries(d)) it.system[k.replace(/^system\./, "")] = v; } };
  return it;
}

function priest({ energy = 0, fatigue = 0, items = [] } = {}) {
  const updates = [];
  const a = {
    id: "p", name: "Техножрец", uuid: "Actor.p", type: "character", items, updates,
    getFlag: () => undefined, setFlag: async () => {},
    system: {
      noosphereConnected: true, cognition: { value: 10, max: 10, regen: 2 }, energy: { value: energy, max: 10 },
      fatigue: { value: fatigue }, conditions: {},
      characteristics: { t: { total: 50, bonus: 5 }, int: { total: 40, bonus: 4 } },
      skills: { techUse: { total: 60 } }, techCompBonus: 0, corruptionBonus: 0
    },
    update: async u => {
      updates.push(u);
      for (const [k, v] of Object.entries(u)) {
        const keys = k.split("."); let o = a;
        for (const kk of keys.slice(0, -1)) o = (o[kk] ??= {});
        o[keys.at(-1)] = v;
      }
    }
  };
  return a;
}

beforeEach(() => { resetCaptured(); globalThis.game.user = { targets: [] }; globalThis.game.combat = undefined; });

describe("чистые правила Процессов", () => {
  it("недостача ⚡ — Усталостью", () => {
    expect(energyShortfall(0, 1)).toEqual({ energyAfter: 0, fatigue: 1 });
    expect(energyShortfall(3, 2)).toEqual({ energyAfter: 1, fatigue: 0 });
  });
  it("цена Процессов в ⚡ — только у держащихся", () => {
    const a = priest({ items: [miracle({ sustained: true, sustainEnergy: 1 }, "a"), miracle({ sustained: false, sustainEnergy: 2 }, "b")] });
    expect(processEnergyTotal(a)).toBe(1);
  });
  it("Уникальный Процесс: второе одноимённое не встаёт", () => {
    const on = miracle({ sustained: true, uniqueProcess: true }, "a", "Vox Seal / Вокс Печать");
    const twin = miracle({ uniqueProcess: true }, "b", "Vox Seal / Вокс Печать");
    expect(uniqueProcessBlock(priest({ items: [on, twin] }), twin)).toMatch(/Уникальный Процесс/);
    expect(uniqueProcessBlock(priest({ items: [twin] }), twin)).toBe("");
  });
  it("Доктрина — основной или доп. тип; прежние Доктрины к выключению", () => {
    const d1 = miracle({ sustained: true, miracleType: "doctrine" }, "a");
    const d2 = miracle({ miracleType: "anima", extraTypes: [{ type: "doctrine", x: 0 }] }, "b");
    expect(doctrinesToDrop(priest({ items: [d1, d2] }), d2)).toEqual([d1]);
    expect(doctrinesToDrop(priest({ items: [d1] }), miracle({}, "c"))).toEqual([]);
  });
  it("Манипула: X рук из основного или доп. типа", () => {
    expect(manipulaHands(miracle({ miracleType: "manipula", rating: 2 }))).toBe(2);
    expect(manipulaHands(miracle({ miracleType: "compensator", extraTypes: [{ type: "manipula", x: 1 }] }))).toBe(1);
    expect(manipulaHands(miracle())).toBe(0);
  });
});

describe("активация: Усталость вместо Энергии", () => {
  it("1 ⚡ при пустой Катушке: согласие — успех, Катушка 0, Усталость +1", async () => {
    const a = priest({ energy: 0 });
    captured.confirmAnswer = true; captured.nextRoll = 10;
    await activateTechMiracle(a, miracle({ energyCost: 1 }));
    expect(a.system.energy.value).toBe(0);
    expect(a.system.fatigue.value).toBe(1);
  });
  it("отказ — ничего не тратится и не бросается", async () => {
    const a = priest({ energy: 0 });
    captured.confirmAnswer = false;
    await activateTechMiracle(a, miracle({ energyCost: 1 }));
    expect(a.updates).toEqual([]);
    expect(captured.chat).toEqual([]);
  });
  it("провал — Усталость не берётся (⚡ платится только при Успехе)", async () => {
    const a = priest({ energy: 0 });
    captured.confirmAnswer = true; captured.nextRoll = 95;
    await activateTechMiracle(a, miracle({ energyCost: 1 }));
    expect(a.system.fatigue.value).toBe(0);
  });
});

describe("Процесс после активации", () => {
  it("успех — чудо с Процессом держится само", async () => {
    const m = miracle({ process: true, sustainCost: 1 });
    captured.nextRoll = 10;
    await activateTechMiracle(priest({ items: [m] }), m);
    expect(m.system.sustained).toBe(true);
  });
  it("«Тест: Автоматически» — успех без броска, даже при выпавших 95 (пачка Ж)", async () => {
    const m = miracle({ process: true, sustainCost: 1, testSkill: "auto" });
    captured.nextRoll = 95;
    await activateTechMiracle(priest({ items: [m] }), m);
    expect(m.system.sustained).toBe(true);
    expect(captured.chat.at(-1)?.content ?? "").toMatch(/Автоматически/);
  });
  it("срок без Процесса — метка psyTimed после успеха, при провале нет (пачка Ж)", async () => {
    const flags = {};
    const m = miracle({ activeDuration: "1" });
    m.setFlag = async (ns, k, v) => { flags[k] = v; };
    captured.nextRoll = 10;
    await activateTechMiracle(priest({ items: [m] }), m);
    expect(flags.psyTimed?.unit).toBe("worldTime");
    const f2 = {}; const p = miracle({ activeDuration: "1" }, "m3");
    p.setFlag = async (ns, k, v) => { f2[k] = v; };
    captured.nextRoll = 95;
    await activateTechMiracle(priest({ items: [p] }), p);
    expect(f2.psyTimed).toBeUndefined();
  });
  it("срок кубиком «1d5» — бросается при активации, в срок и карточку (UI 78348d906)", async () => {
    const flags = {};
    const m = miracle({ activeDuration: "1d5", testSkill: "auto" });
    m.setFlag = async (ns, k, v) => { flags[k] = v; };
    captured.nextRoll = 3;
    await activateTechMiracle(priest({ items: [m] }), m);
    expect(flags.psyTimed?.expiresAt).toBeGreaterThan(0);
    expect(captured.chat.at(-1)?.content ?? "").toMatch(/бросок срока 1d5: 3/);
  });
  it("без Процесса и при провале — не держится", async () => {
    const plain = miracle({ process: false });
    captured.nextRoll = 10;
    await activateTechMiracle(priest({ items: [plain] }), plain);
    expect(plain.system.sustained).toBe(false);
    const p = miracle({ process: true }, "m2");
    captured.nextRoll = 95;
    await activateTechMiracle(priest({ items: [p] }), p);
    expect(p.system.sustained).toBe(false);
  });
  it("новая Доктрина выключает прежнюю", async () => {
    const old = miracle({ process: true, sustained: true, miracleType: "doctrine" }, "a", "Доктрина А");
    const neu = miracle({ process: true, miracleType: "doctrine" }, "b", "Доктрина Б");
    const line = await startTechProcess(priest({ items: [old, neu] }), neu);
    expect(neu.system.sustained).toBe(true);
    expect(old.system.sustained).toBe(false);
    expect(line).toMatch(/Доктрина «Доктрина А» выключена/);
  });
});

describe("начало Хода: Процессы в Энергии", () => {
  const maglev = () => miracle({ miracleType: "compensator", rating: 0, process: true, sustained: true, sustainCost: 0.5, sustainEnergy: 1 }, "mg", "Maglev Chariot");
  it("Компенсатор провален, Катушка пуста — 1 Усталости", async () => {
    const a = priest({ energy: 0, items: [maglev()] });
    a.system.cognition.value = 5;
    captured.nextRoll = 95;
    await cognitionRest(a, { auto: true });
    expect(a.system.fatigue.value).toBe(1);
    expect(a.system.cognition.value).toBe(6);   // +2 восстановления, −½ округлено вверх = −1
  });
  it("Компенсатор прошёл — ⚡ не тратится", async () => {
    const a = priest({ energy: 3, items: [maglev()] });
    captured.nextRoll = 10;
    await cognitionRest(a, { auto: true });
    expect(a.system.energy.value).toBe(3);
    expect(a.system.fatigue.value).toBe(0);
  });
  it("не техножрец — начало Хода ничего не пишет", async () => {
    const a = priest();
    a.system.cognition = { value: 0, max: 0, regen: 0 };
    await cognitionRest(a, { auto: true });
    expect(a.updates).toEqual([]);
    expect(captured.chat).toEqual([]);
  });
});
