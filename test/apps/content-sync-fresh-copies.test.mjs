// Аудит 25.12, порция 5, п.1: «Обновить мир» у свежих копий ничего не отмечает сам.
// Было: предметы существ и машин без compendiumSource сверялись с одноимённой вещью библиотеки,
// опора без снимка = текущее значение → «чисто» → отмечено; у 142 существ 5998 полей, у машин
// пропадало место стрелка, с персонажа снималось надетое.
import { describe, it, expect } from "vitest";
import { PACK_SCAN_TIMEOUT, allPackDocuments } from "../support/pack-docs.mjs";
import { buildPackIndex, buildSyncReport, defaultSyncSelection, diffItemAgainstPack } from "../../module/apps/content-sync.mjs";

const ITEM_PACKS = ["weapons", "vehicle-weapons", "traits", "talents", "armour", "gear", "implants", "psychic-powers", "mutations"];
const itemUuid = (pack, d) => `Compendium.warhammer-dbc.${pack}.Item.${d._id}`;
const actorUuid = (pack, d) => `Compendium.warhammer-dbc.${pack}.Actor.${d._id}`;

function library() {
  return ITEM_PACKS.flatMap(p => {
    try { return allPackDocuments(p).map(({ doc }) => ({ ...doc, uuid: itemUuid(p, doc) })); } catch { return []; }
  });
}
function packActors(pack) {
  return allPackDocuments(pack).filter(({ doc }) => Array.isArray(doc.items)).map(({ doc }) => ({
    ...doc, uuid: actorUuid(pack, doc),
    items: doc.items.map(i => ({ ...i, id: i._id, uuid: `${actorUuid(pack, doc)}.Item.${i._id}` }))
  }));
}
// Копия в мире: те же предметы с теми же _id; withSource — с compendiumSource актора (свежий вынос).
const copy = (a, withSource) => ({
  id: `w-${a._id}`, name: a.name, type: a.type, _stats: withSource ? { compendiumSource: a.uuid } : {},
  items: a.items.map(i => ({ ...structuredClone(i), _stats: {}, flags: structuredClone(i.flags ?? {}) }))
});

describe("«Обновить мир»: свежие копии существ и машин", () => {
  const lib = library();
  const actors = [...packActors("bestiary"), ...packActors("vehicles")];
  const index = buildPackIndex(lib, actors);

  it("вынесенные из компендиума — 0 строк вовсе", () => {
    const report = buildSyncReport(actors.map(a => copy(a, true)), index);
    expect(report.rows.length).toBe(0);
  }, PACK_SCAN_TIMEOUT);

  it("старые копии без источника (найдены по имени) — строки видны, отмечено 0", () => {
    const report = buildSyncReport(actors.map(a => copy(a, false)), index);
    expect(report.rows.length).toBeGreaterThan(0);   // сам разброс с библиотекой есть
    expect(defaultSyncSelection(report.rows).size).toBe(0);
  }, PACK_SCAN_TIMEOUT);
});

describe("«Обновить мир»: поля состояния и шаблон (X)", () => {
  const pack = { uuid: "u1", name: "Болтер", type: "weapon", system: { equipped: false, magazineCur: 0, installedOn: "", vehicleMount: { gunner: "" }, dmg: "1d10+9" } };
  const it1 = { id: "i1", name: "Болтер", type: "weapon", _stats: { compendiumSource: "u1" }, flags: {},
    system: { equipped: true, magazineCur: 24, installedOn: "x", vehicleMount: { gunner: "Actor.g" }, dmg: "1d10+9" } };
  it("надето, патроны, мод, место стрелка — не предлагаются", () => {
    expect(diffItemAgainstPack(it1, pack)).toEqual([]);
  });
  it("рейтинг у «Черта (X)» не предлагается", () => {
    const t = { uuid: "u2", name: "Unnatural Strength (X) / Сверхъестественная Сила (X)", type: "trait", system: { rating: 1 } };
    expect(diffItemAgainstPack({ id: "t", name: "Сверхъестественная Сила (5)", type: "trait", flags: {}, system: { rating: 5 } }, t)).toEqual([]);
  });
  it("без своей опоры — видно, но не отмечено; принятое сверкой — отмечено", () => {
    const p2 = { uuid: "u3", name: "Меч", type: "weapon", system: { dmg: "1d10+5" } };
    const mk = accepted => ({ id: "s", name: "Меч", type: "weapon", _stats: { compendiumSource: "u3" },
      flags: { "warhammer-dbc": { contentSync: { baseline: { dmg: "1d10+4" }, ...(accepted ? { accepted: { dmg: true } } : {}) } } }, system: { dmg: "1d10+4" } });
    const idx = buildPackIndex([p2]);
    expect(defaultSyncSelection(buildSyncReport([{ id: "a", type: "character", items: [mk(false)] }], idx).rows).size).toBe(0);
    expect(defaultSyncSelection(buildSyncReport([{ id: "a", type: "character", items: [mk(true)] }], idx).rows).size).toBe(1);
  });
});

describe("«Обновить мир»: опора МЕХАНИКИ от миграции (возврат QA 25.12)", () => {
  const mech = v => [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "testMod", value: v }] }];
  const pack = { uuid: "u9", name: "Нартеций", type: "gear", system: {}, flags: { "warhammer-dbc": { mechanics: mech(-10) } } };
  const item = accepted => ({ id: "n", name: "Нартеций", type: "gear", _stats: { compendiumSource: "u9" }, system: {},
    flags: { "warhammer-dbc": { mechanics: mech(0), contentSync: { mechanicsBaseline: mech(0), ...(accepted ? { accepted: { "@mechanics": true } } : {}) } } } });
  it("опора без accepted — строка видна, галочки нет; принятая сверкой — отмечена", () => {
    const idx = buildPackIndex([pack]);
    const rep0 = buildSyncReport([{ id: "a", type: "character", items: [item(false)] }], idx);
    expect(rep0.rows.some(r => r.path === "@mechanics")).toBe(true);
    expect(defaultSyncSelection(rep0.rows).size).toBe(0);
    expect(defaultSyncSelection(buildSyncReport([{ id: "a", type: "character", items: [item(true)] }], idx).rows).size).toBe(1);
  });
});

describe("«Обновить мир»: порция 6", () => {
  const packActor = { uuid: "A.veh", items: [{ _id: "w1", id: "w1", type: "weapon", name: "Heavy Stubber / Тяжёлый Стаббер", system: { range: 240, penetration: 3 } }] };
  const lib = [{ uuid: "L.hf", type: "weapon", name: "Heavy Flamer / Тяжёлый Огнемёт", system: { range: 60, penetration: 6 } }];
  const idx = buildPackIndex(lib, [packActor]);
  const copyWith = (id, item) => ({ id, name: "Машина", type: "vehicle", _stats: { compendiumSource: "A.veh" }, items: [item] });

  it("орудие, заменённое «Вариантом орудия» (тот же id), не сверяется с прежним", () => {
    const swapped = { id: "w1", type: "weapon", name: "Heavy Flamer / Тяжёлый Огнемёт", _stats: {}, flags: {}, system: { range: 60, penetration: 6 } };
    expect(buildSyncReport([copyWith("v1", swapped)], idx).rows).toEqual([]);
  });

  it("две копии одного существа — у каждой своя запись", () => {
    const it2 = () => ({ id: "w1", type: "weapon", name: "Heavy Stubber / Тяжёлый Стаббер", _stats: {}, flags: {}, system: { range: 120, penetration: 3 } });
    const rows = buildSyncReport([copyWith("v1", it2()), copyWith("v2", it2())], idx).rows;
    const keys = rows.flatMap(r => r.entries.map(e => e.entryKey));
    expect(keys).toEqual(["v1::w1::range", "v2::w1::range"]);
  });

  it("рейтинг Черты без «(X)» в имени и поля jammed/qty — не предлагаются", () => {
    const fear = { uuid: "u", name: "Fear / Страх", type: "trait", system: { rating: 1 } };
    expect(diffItemAgainstPack({ id: "t", name: "Страх", type: "trait", flags: {}, system: { rating: 3 } }, fear)).toEqual([]);
    const gun = { uuid: "g", name: "Ствол", type: "weapon", system: { jammed: false, qty: 1 } };
    expect(diffItemAgainstPack({ id: "w", name: "Ствол", type: "weapon", flags: {}, system: { jammed: true, qty: 4 } }, gun)).toEqual([]);
  });
});
