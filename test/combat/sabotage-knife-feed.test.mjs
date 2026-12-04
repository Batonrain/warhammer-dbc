// test/combat/sabotage-knife-feed.test.mjs
//
// Саботаж, вторая половина Таланта (core, «Разбойник»): нож, оставленный в оружии, и питание
// лентой/ранцем/кабелем (+20 к атаке, после Расклина подсоединить заново).

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor } from "../support/combat-fixtures.mjs";
import { fedByLine, sabotagePenalty } from "../../module/rules/rogue-talents.mjs";
import { applySabotage } from "../../module/combat/sabotage.mjs";
import { rollClearJam } from "../../module/combat/clear-jam.mjs";
import { _reloadWeapon } from "../../module/combat/reload.mjs";

const NS = "warhammer-dbc";
const card = () => captured.chat.map(m => m.content).join("\n");

/** Оружие, у которого update пишет и system, и флаги (с оператором «-=»). */
function gun(system = {}, meta = {}) {
  const w = weaponFor({ weaponClass: "heavy", equipped: true, magazineMax: 50, magazineCur: 30, reload: "1", ...system }, { id: "gun", name: "Болтер", ...meta });
  w.flags = { [NS]: {} };
  w.isOwner = true;
  w.getFlag = (s, k) => w.flags[s]?.[k];
  w.unsetFlag = async (s, k) => { delete w.flags[s][k]; };
  w.update = async data => {
    for (const [path, v] of Object.entries(data)) {
      const fl = path.match(/^flags\.warhammer-dbc\.(-=)?(.+)$/);
      if (fl) { if (fl[1]) delete w.flags[NS][fl[2]]; else w.flags[NS][fl[2]] = v; }
      else w.system[path.replace(/^system\./, "")] = v;
    }
  };
  return w;
}

function hero(items = [], ap = 2) {
  const a = actorFor({ items });
  a.type = "character"; a.name = "Боец"; a.isOwner = true;
  a.system.actionPoints = { value: ap, max: 2 };
  a.system.skills = { techUse: { total: 60 } };
  a.update = async data => {
    for (const [path, v] of Object.entries(data)) {
      const keys = path.split("."); let node = a;
      for (const k of keys.slice(0, -1)) node = (node[k] ??= {});
      node[keys.at(-1)] = v;
    }
  };
  return a;
}

const belt = { id: "m1", type: "weaponMod", name: "Ammo Belt / Лента", system: { installedOn: "gun" } };

beforeEach(() => { resetCaptured(); globalThis.game.combat = { started: true }; });
afterEach(() => { globalThis.game.combat = undefined; });

describe("fedByLine: лента, ранец, кабель", () => {
  it("модификация «Лента» на этом оружии — да и +20 к атаке; на другом — нет", () => {
    const w = gun();
    expect(fedByLine({ items: [belt] }, w)).toBe(true);
    expect(sabotagePenalty({ items: [belt] }, w)).toBe(10);
    expect(fedByLine({ items: [{ ...belt, system: { installedOn: "other" } }] }, w)).toBe(false);
  });
  it("заряженный боеприпас-кабель (тип ammo) — да, лежащий в рюкзаке — нет", () => {
    const cable = { id: "c", type: "ammo", name: "Heavy Power Cable / Тяжёлый силовой кабель", system: {} };
    expect(fedByLine({ items: [cable] }, gun({ loadedAmmoId: "c" }))).toBe(true);
    expect(fedByLine({ items: [cable] }, gun())).toBe(false);
  });
});

describe("нож остаётся в оружии", () => {
  it("метка на оружии, нож у нападавшего не в руке; Расклин сперва тратит полудействие на нож", async () => {
    const w = gun();
    const knife = weaponFor({ weaponClass: "melee", meleeCategory: "Нож", equipped: true }, { id: "k", name: "Нож" });
    await applySabotage(hero([knife]), w, { knife, askKnife: async () => true });
    expect(w.flags[NS].sabotageKnife).toBe("Нож");
    expect(knife.system.equipped).toBe(false);
    const owner = hero([w]);
    await rollClearJam(owner, w);
    expect(owner.system.actionPoints.value).toBe(1);
    expect(w.flags[NS].sabotageKnife).toBeUndefined();
    expect(w.system.jammed).toBe(true);
    expect(card()).toContain("вынут из оружия");
  });
  it("нож забран — метки нет", async () => {
    const w = gun();
    const knife = weaponFor({ weaponClass: "melee", meleeCategory: "Нож", equipped: true }, { id: "k", name: "Нож" });
    await applySabotage(hero([knife]), w, { knife, askKnife: async () => false });
    expect(w.flags[NS].sabotageKnife).toBeUndefined();
    expect(knife.system.equipped).toBe(true);
  });
});

describe("питание лентой: после Расклина — подсоединить заново", () => {
  it("Расклин отсоединяет (0 патронов), Перезарядка возвращает те же 30 без боеприпаса", async () => {
    const w = gun();
    const owner = hero([w, belt]);
    w.parent = owner;
    await applySabotage(hero([]), w);
    expect(w.flags[NS].sabotageRefeed).toBe(true);
    captured.dice = [5];
    await rollClearJam(owner, w);
    expect(w.system.jammed).toBe(false);
    expect(w.system.magazineCur).toBe(0);
    expect(w.flags[NS].feedDisconnected).toBe(30);
    owner.system.actionPoints.value = 2;
    await _reloadWeapon(owner, w);
    expect(w.system.magazineCur).toBe(30);
    expect(w.flags[NS].feedDisconnected).toBeUndefined();
    expect(owner.system.actionPoints.value).toBe(0);
  });
  it("без ленты Расклин магазин не трогает", async () => {
    const w = gun();
    const owner = hero([w]);
    w.parent = owner;
    await applySabotage(hero([]), w);
    captured.dice = [5];
    await rollClearJam(owner, w);
    expect(w.system.magazineCur).toBe(30);
    expect(w.flags[NS].feedDisconnected).toBeUndefined();
  });
});
