// test/regions/linger-special.test.mjs
//
// Сверка Основной книги, пачка 2, хвост (04.12.2026): Linger «?/Y».
// Вихревая граната (стр. 187), Нанитовый Репликатор (стр. 188), Чёрный Дым
// (Linger (Cor.b), стр. 439). Цепочка: данные пака → агрегат свойств →
// кнопка на карточке → срок/дрейф при размещении → ход стрелка.

import "../support/foundry-stub.mjs";

import { describe, it, expect, vi, beforeEach } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import path from "node:path";
import {
  aggregateAuto, resolveWeaponPropsList, hasLinger, resolveLingerRounds
} from "../../module/combat/weapon-properties.mjs";
import { attackCard } from "../../module/combat/attack-card.mjs";
import {
  vortexStep, naniteGrowth, isEndlessLinger, lingerModeOf, NANITE_SPLIT_RADIUS
} from "../../module/regions/linger-special.mjs";
import { LINGER_ZONE_TYPE, processShooterTurnStart } from "../../module/regions/linger-zone.mjs";

const props = list => aggregateAuto(resolveWeaponPropsList(list));

describe("Вихрь: шаг в начале Хода бросившего", () => {
  it("числа d8 и d10 совпали — портал схлопывается", () => {
    expect(vortexStep(4, 4).collapse).toBe(true);
  });
  it("не совпали — смещение на d10 м по розе d8", () => {
    expect(vortexStep(3, 7)).toEqual({ collapse: false, meters: 7, roseIndex: 2 });
  });
  it("десятка на d10 совпасть не может", () => {
    expect(vortexStep(8, 10).collapse).toBe(false);
  });
});

describe("Наниты: рост после смещения", () => {
  it("2 → 3 → 4, без деления", () => {
    expect(naniteGrowth(2)).toEqual({ radius: 3, split: false });
    expect(naniteGrowth(3)).toEqual({ radius: 4, split: false });
  });
  it("4 → 5: делится на два шаблона по 2 м", () => {
    expect(naniteGrowth(4)).toEqual({ radius: NANITE_SPLIT_RADIUS, split: true });
  });
});

describe("Linger «?/Y» и Linger (Cor.b) в агрегате свойств", () => {
  it("«?» — бессрочная зона, не NaN и не «нет зоны»", () => {
    const wp = props([{ key: "linger", rating: "?", rating2: "1d10", mode: "vortex" }]);
    expect(wp.lingerRating).toBe("?");
    expect(isEndlessLinger(wp.lingerRating)).toBe(true);
    expect(hasLinger(wp)).toBe(true);
  });
  it("дрейф кубиком остаётся строкой («1d10»), не NaN", () => {
    expect(props([{ key: "linger", rating: "?", rating2: "1d10" }]).lingerDrift).toBe("1d10");
    expect(props([{ key: "linger", rating: "?", rating2: "1d5" }]).lingerDrift).toBe("1d5");
  });
  it("режим особой зоны переносится; незнакомый — пусто", () => {
    expect(props([{ key: "linger", rating: "?", mode: "nanite" }]).lingerMode).toBe("nanite");
    expect(props([{ key: "linger", rating: 3, mode: "чепуха" }]).lingerMode).toBe("");
    expect(lingerModeOf({ mode: "vortex" })).toBe("vortex");
  });
  it("Cor.b — формула, держит зону до размещения", () => {
    const wp = props([{ key: "linger", rating: "Cor.b" }]);
    expect(wp.lingerRating).toBe("Cor.b");
    expect(hasLinger(wp)).toBe(true);
  });
  it("старые случаи не сдвинулись: без рейтинга зоны нет, число — максимум, дрейф числом", () => {
    expect(hasLinger(props([{ key: "linger" }]))).toBe(false);
    expect(props([{ key: "linger", rating: 2 }, { key: "linger", rating: 4 }]).lingerRating).toBe(4);
    expect(props([{ key: "linger", rating: 3, rating2: 2 }]).lingerDrift).toBe(2);
  });
});

describe("resolveLingerRounds — формула от стрелка", () => {
  it("Cor.b берётся из Cor.b стрелка", async () => {
    expect(await resolveLingerRounds("Cor.b", vi.fn(), { cor: 6 })).toBe(6);
    expect(await resolveLingerRounds("Cor.b", vi.fn(), { cor: 4 })).toBe(4);
  });
  it("без данных стрелка — 0 (зоны нет)", async () => {
    expect(await resolveLingerRounds("Cor.b", vi.fn())).toBe(0);
  });
});

describe("кнопка зоны на карточке атаки", () => {
  const base = {
    actorName: "Скитарий", weaponName: "Нанитовый Репликатор", wp: {},
    threshold: 45, rv: 23, modeLine: "Одиночный", hit: true, deg: 3,
    hitsCount: 1, hits: [{ total: 14, loc: "Торс" }],
    hitLocLabel: "Торс", locRoll: 32, dtLabel: "Разрывной", pen: 4
  };
  it("«?» подписан «до конца по правилу оружия», режим и дрейф в атрибутах", () => {
    const html = attackCard({ ...base, wp: { blastRating: 2, lingerRating: "?", lingerDrift: "1d5", lingerMode: "nanite" } });
    expect(html).toContain('data-linger="?"');
    expect(html).toContain('data-linger-drift="1d5"');
    expect(html).toContain('data-linger-mode="nanite"');
    expect(html).toContain("бессрочно");
  });
});

/* ---------------------------------------- */

const ATTACKER = "Actor.attacker123456";

function fakeBehavior(sys = {}) {
  return {
    type: LINGER_ZONE_TYPE, disabled: false,
    system: {
      turnsPassed: 0, roundsTotal: 1, driftMeters: 0, driftFormula: "", endless: false, mode: "",
      damageData: { attackerUuid: ATTACKER },
      _drift: vi.fn().mockResolvedValue(undefined),
      _vortexTurn: vi.fn().mockResolvedValue(false),
      _naniteGrow: vi.fn().mockResolvedValue(undefined),
      ...sys
    },
    update: vi.fn().mockResolvedValue(undefined)
  };
}
const fakeScene = regions => ({ regions, deleteEmbeddedDocuments: vi.fn().mockResolvedValue(undefined) });
const fakeCombatant = scene => ({ actor: { uuid: ATTACKER }, combat: { scene } });

describe("processShooterTurnStart — особые зоны", () => {
  beforeEach(() => { globalThis.game = { ...globalThis.game, user: { isGM: true } }; });

  it("бессрочная зона не истекает по счёту Ходов", async () => {
    const b = fakeBehavior({ endless: true, turnsPassed: 9, roundsTotal: 1 });
    const scene = fakeScene([{ id: "r1", behaviors: [b] }]);
    await processShooterTurnStart(fakeCombatant(scene));
    expect(scene.deleteEmbeddedDocuments).not.toHaveBeenCalled();
    expect(b.update).toHaveBeenCalledWith({ "system.turnsPassed": 10 });
  });

  it("дрейф кубиком (driftFormula) запускает смещение и без driftMeters", async () => {
    const b = fakeBehavior({ endless: true, driftFormula: "1d5" });
    await processShooterTurnStart(fakeCombatant(fakeScene([{ id: "r1", behaviors: [b] }])));
    expect(b.system._drift).toHaveBeenCalledOnce();
  });

  it("Вихрь: схлопнулся — зона удаляется, обычный дрейф не идёт", async () => {
    const b = fakeBehavior({ endless: true, mode: "vortex", driftFormula: "1d10" });
    b.system._vortexTurn.mockResolvedValue(true);
    const scene = fakeScene([{ id: "r1", behaviors: [b] }]);
    await processShooterTurnStart(fakeCombatant(scene));
    expect(scene.deleteEmbeddedDocuments).toHaveBeenCalledWith("Region", ["r1"]);
    expect(b.system._drift).not.toHaveBeenCalled();
  });

  it("Вихрь: не схлопнулся — зона живёт, смещение делает сам шаг Вихря", async () => {
    const b = fakeBehavior({ endless: true, mode: "vortex", driftFormula: "1d10" });
    const scene = fakeScene([{ id: "r1", behaviors: [b] }]);
    await processShooterTurnStart(fakeCombatant(scene));
    expect(b.system._vortexTurn).toHaveBeenCalledOnce();
    expect(b.system._drift).not.toHaveBeenCalled();
    expect(scene.deleteEmbeddedDocuments).not.toHaveBeenCalled();
  });

  it("Наниты: сначала смещение, потом рост", async () => {
    const order = [];
    const b = fakeBehavior({ endless: true, mode: "nanite", driftFormula: "1d5" });
    b.system._drift.mockImplementation(async () => { order.push("drift"); });
    b.system._naniteGrow.mockImplementation(async () => { order.push("grow"); });
    await processShooterTurnStart(fakeCombatant(fakeScene([{ id: "r1", behaviors: [b] }])));
    expect(order).toEqual(["drift", "grow"]);
  });
  it("двойник, родившийся при делении, в этот же Ход не смещается и не растёт (ревью 93ce06886)", async () => {
    const twin = fakeBehavior({ endless: true, mode: "nanite", driftFormula: "1d5" });
    const regions = [];
    const b = fakeBehavior({ endless: true, mode: "nanite", driftFormula: "1d5" });
    b.system._naniteGrow.mockImplementation(async () => { regions.push({ id: "r2", behaviors: [twin] }); });
    regions.push({ id: "r1", behaviors: [b] });
    await processShooterTurnStart(fakeCombatant(fakeScene(regions)));
    expect(twin.system._drift).not.toHaveBeenCalled();
    expect(twin.system._naniteGrow).not.toHaveBeenCalled();
    expect(twin.update).not.toHaveBeenCalled();
  });
});

describe("_naniteGrow: деление на 5 м", () => {
  it("двойник помнит стоящих внутри — «вошёл» при создании их не бьёт", async () => {
    const { LingerZoneBehaviorType } = await import("../../module/regions/linger-zone.mjs");
    const created = [];
    const scene = { createEmbeddedDocuments: vi.fn(async (_t, data) => { created.push(...data); return [{ uuid: "Scene.s.Region.r2", behaviors: [] }]; }) };
    const region = {
      parent: scene, name: "Наниты",
      toObject: () => ({ _id: "r1", shapes: [{ type: "circle", x: 0, y: 0, radius: 400 }],
        behaviors: [{ _id: "b1", type: LINGER_ZONE_TYPE, system: { hitLog: { old: "1-0" }, radiusMeters: 4 } }] }),
      update: vi.fn().mockResolvedValue(undefined)
    };
    globalThis.game = { ...globalThis.game, combat: { round: 3, turn: 1 } };
    globalThis.ChatMessage = { create: vi.fn().mockResolvedValue(undefined) };
    const tpl = await import("../../module/combat/templates.mjs");
    vi.spyOn(tpl, "tokensInRegion").mockReturnValue([{ id: "tokA" }]);
    const sys = Object.create(LingerZoneBehaviorType.prototype);
    Object.defineProperty(sys, "region", { value: region });
    Object.defineProperty(sys, "behavior", { value: { update: vi.fn().mockResolvedValue(undefined) } });
    Object.assign(sys, { radiusMeters: 4, damageData: {} });
    await sys._naniteGrow();
    expect(created).toHaveLength(1);
    expect(created[0].behaviors[0].system.hitLog).toEqual({ tokA: "3-1" });
    expect(created[0].behaviors[0].system.radiusMeters).toBe(2);
  });
});

/* ---------------------------------------- */

function readPack(dir, id) {
  return packDocById(path.join("packs-src/weapons", dir), id);
}
const lingerOf = doc => doc.system.weaponProps.find(p => p.key === "linger");

describe("данные паков (книга стр. 187, 188, 439)", () => {
  it("Вихревая: Linger (?/1d10), режим Вихря", () => {
    const l = lingerOf(readPack("Имперское/Стрелковое/Гранаты", "DdnfKgMIg1x7vkml"));
    expect(l).toMatchObject({ rating: "?", rating2: "1d10", mode: "vortex" });
  });
  it("Нанитовый Репликатор: Linger (?/1d5), режим нанитов", () => {
    const l = lingerOf(readPack("Имперское/Стрелковое/Механикум", "WKT4npNPRSErovD8"));
    expect(l).toMatchObject({ rating: "?", rating2: "1d5", mode: "nanite" });
  });
  it("Чёрный Дым: Linger (Cor.b), а не приближение 4", () => {
    const l = lingerOf(readPack("Интегральные_атаки", "d1OlXhH944PqX5aD"));
    expect(l.rating).toBe("Cor.b");
  });
});

// Возврат QA 07.12: смещение портала Вихревой бьёт токен само, и тут же Foundry сообщает
// «вошёл в регион» — карточка «под порталом» приходила дважды. Теперь одна на токен за Ход.
describe("Вихревая: смещение и «вошёл в регион» — одна карточка", () => {
  it("второй источник в тот же Ход токен не бьёт; следующий Ход — бьёт", async () => {
    const { LingerZoneBehaviorType } = await import("../../module/regions/linger-zone.mjs");
    const region = { name: "Вихревая", toObject: () => ({ shapes: [{ type: "circle", x: 0, y: 0, radius: 100 }] }),
      update: vi.fn().mockResolvedValue(undefined) };
    const actor = { name: "Гвардеец", uuid: "Actor.g", items: [] };
    const token = { id: "tokA", actor };
    globalThis.game = { ...globalThis.game, user: { isGM: true }, combat: { round: 2, turn: 0 } };
    const cards = [];
    globalThis.ChatMessage = { create: vi.fn(async d => { cards.push(String(d.content)); }), getSpeaker: () => ({}) };
    const tpl = await import("../../module/combat/templates.mjs");
    vi.spyOn(tpl, "tokensInRegion").mockReturnValue([token]);
    const sys = Object.create(LingerZoneBehaviorType.prototype);
    const hitLog = {}, written = {}; // запись в базу ещё не вернулась — hitLog зоны пуст
    Object.defineProperty(sys, "region", { value: region });
    Object.defineProperty(sys, "behavior", { value: { update: vi.fn(async p => {
      for (const [k, v] of Object.entries(p)) written[k.replace("system.hitLog.", "")] = v; }) } });
    Object.assign(sys, { mode: "vortex", damageData: {}, facingDeg: 0, hitLog });
    const enter = LingerZoneBehaviorType.events[CONST.REGION_EVENTS.TOKEN_ENTER];
    const doom = () => cards.filter(c => c.includes("под порталом")).length;

    await sys._drift(2, 0, "");
    await enter.call(sys, { name: CONST.REGION_EVENTS.TOKEN_ENTER, data: { token } });
    expect(doom()).toBe(1);
    expect(written.tokA).toBe("2"); // метка — Раунд: не чаще раза в Раунд (стр. 169)

    globalThis.game.combat = { round: 3, turn: 0 };
    await enter.call(sys, { name: CONST.REGION_EVENTS.TOKEN_ENTER, data: { token } });
    await sys._drift(2, 0, "");
    expect(doom()).toBe(2);
    vi.restoreAllMocks();
  });
});
