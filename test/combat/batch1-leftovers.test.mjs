// test/combat/batch1-leftovers.test.mjs
//
// Остаток пачки 1 (Таланты): Всё – Оружие, Сальто, Опытный Всадник, Отбить Выстрел (граната обратно).

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { improvisedMeleeProfile, everythingAWeaponStrips, registerNoImprovisedPenalty } from "../../module/combat/weapon-profiles.mjs";
import { saltoEvades, SALTO_FLAG } from "../../module/regions/linger-zone.mjs";
import { skilledRiderLeap } from "../../module/combat/mount.mjs";
import { deflectedGrenadeHtml } from "../../module/combat/defense.mjs";

const realFromUuid = globalThis.fromUuid;
beforeEach(() => resetCaptured());
afterEach(() => { globalThis.fromUuid = realFromUuid; registerNoImprovisedPenalty(null); });

describe("Всё – Оружие", () => {
  it("«Ударить оружием» без штрафа; Избирательная не в торс — без Primitive", () => {
    const actor = { items: [] };
    const gun = { id: "g", type: "weapon", parent: actor, system: { weaponClass: "basic", equipped: true } };
    expect(improvisedMeleeProfile(gun).attackMod).toBe(-10);
    expect(everythingAWeaponStrips(actor, "head")).toBe(false);
    registerNoImprovisedPenalty(() => true);
    expect(improvisedMeleeProfile(gun).attackMod).toBe(0);
    expect(everythingAWeaponStrips(actor, "head")).toBe(true);
    expect(everythingAWeaponStrips(actor, "torso")).toBe(false);
    expect(everythingAWeaponStrips(actor, undefined)).toBe(false);
  });
});

describe("Сальто", () => {
  const hero = (talent = true) => {
    const a = { name: "Ловкач", type: "character", uuid: "Actor.s", flags: { "warhammer-dbc": {} },
      items: talent ? [{ type: "talent", name: "Salto / Сальто", system: {}, flags: {} }] : [],
      system: { skills: { dodge: { total: 50 } }, characteristics: { ag: { total: 50, bonus: 5 } }, conditions: {} } };
    a.getFlag = (_s, k) => a.flags["warhammer-dbc"][k];
    a.update = async d => { a.flags["warhammer-dbc"][SALTO_FLAG] = d[`flags.warhammer-dbc.${SALTO_FLAG}`]; };
    return a;
  };
  it("успех — попадания нет, второй раз в тот же Ход не предлагается", async () => {
    const a = hero();
    captured.dice = [20];
    expect(await saltoEvades(a, "Дым", "c:1-0")).toBe(true);
    captured.dice = [20];
    expect(await saltoEvades(a, "Дым", "c:1-0")).toBe(false);
    captured.dice = [90];
    expect(await saltoEvades(a, "Дым", "c:1-1")).toBe(false);
  });
  it("без Таланта — ничего", async () => {
    expect(await saltoEvades(hero(false), "Дым", "c:1-0")).toBe(false);
    expect(captured.chat).toHaveLength(0);
  });
});

describe("Опытный Всадник: спрыгнуть", () => {
  const rider = () => ({ type: "character", uuid: "Actor.r", name: "Всадник", items: [], flags: {},
    system: { size: 0, characteristics: { ag: { total: 40 } }, skills: { survival: { rank: "trained" } }, groupSkills: {},
      mount: { uuid: "Actor.b", role: "rider", speed: "half" }, conditions: {} },
    getFlag: () => undefined, update: async () => {} });
  it("порог — A + ранг + 10; успех без падения, провал — падает", async () => {
    globalThis.fromUuid = async () => ({ type: "character", uuid: "Actor.b", name: "Скакун", items: [], system: { size: 1, movement: { halfMove: 8 } } });
    captured.dice = [60];
    expect(await skilledRiderLeap(rider())).toBe(true);
    captured.dice = [61, 4];
    expect(await skilledRiderLeap(rider())).toBe(false);
    expect(captured.chat.at(-1).content).toContain("Выпал из седла");
  });
});

describe("Отбить Выстрел: граната обратно", () => {
  it("урон гранаты — в метнувшего; со Взрывом — кнопка шаблона без жёсткой цели", async () => {
    const actor = { uuid: "Actor.d", name: "Дуэлянт" }, att = { uuid: "Actor.a", name: "Метатель" };
    captured.dice = [5, 4];
    const one = await deflectedGrenadeHtml(actor, { name: "Граната", system: { damage: "2d10", penetration: 2, weaponProps: [] } }, att);
    expect(one).toContain('data-force-target="Actor.a"');
    captured.dice = [5, 4];
    const blast = await deflectedGrenadeHtml(actor, { name: "Граната", system: { damage: "2d10", weaponProps: [{ key: "blast", rating: 3 }] } }, att);
    expect(blast).toContain('data-meters="3"');
    expect(blast).not.toContain("data-force-target");
  });
});
