// test/sheets/armor-aspect-mod.test.mjs
//
// Aspect (wdbc-8b5/wdbc-28ld, стр. 228): «−20 на ВСЕ тесты, пока носишь
// броню без соответствующего Пути». Галочка окна броска, источник — sheets/roll-window/sources.mjs.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { armorAspectMods } from "../../module/sheets/roll-window/sources.mjs";

function armor({ id = "a1", equipped = true, properties = [], propRatings = {} } = {}) {
  return { id, name: `Броня ${id}`, type: "armor", system: { equipped, properties, propRatings } };
}

function actorWith(items = [], system = {}) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  return { items: list, system: { paths: [], ...system } };
}

describe("armorAspectMods", () => {
  it("нет надетой брони — штрафа нет", () => {
    expect(armorAspectMods(actorWith())).toEqual([]);
  });

  it("Aspect без заполненного рейтинга (пустая строка) — не штрафует", () => {
    const actor = actorWith([armor({ properties: ["aspect"], propRatings: {} })]);
    expect(armorAspectMods(actor)).toEqual([]);
  });

  it("Aspect с рейтингом, у персонажа нет нужного Пути — штраф −20", () => {
    const actor = actorWith([armor({ properties: ["aspect"], propRatings: { aspect: "Варп-Пауки" } })]);
    expect(armorAspectMods(actor)).toEqual([{ value: -20, label: "Броня a1: нет Пути «Варп-Пауки»", from: "" }]);
  });

  it("Aspect с рейтингом, у персонажа ЕСТЬ нужный Путь — штрафа нет", () => {
    const actor = actorWith(
      [armor({ properties: ["aspect"], propRatings: { aspect: "Варп-Пауки" } })],
      { paths: [{ key: "warpspider", grade: "novice" }] }
    );
    expect(armorAspectMods(actor)).toEqual([]);
  });

  it("снятая (не equipped) броня не участвует", () => {
    const actor = actorWith([armor({ properties: ["aspect"], propRatings: { aspect: "Варп-Пауки" }, equipped: false })]);
    expect(armorAspectMods(actor)).toEqual([]);
  });
});
