// test/apps/content-sync.test.mjs
//
// «Обновить мир»: сопоставление предмета актёра с документом пака и
// трёхсторонний диффинг (опора/актёр/пак) без жёсткого списка полей по типу.

import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import {
  nameKeys, sameValue, buildPackIndex, matchPackSource,
  diffItemAgainstPack, buildSyncReport, applySyncReport,
  MECH_PATH, EFFECTS_PATH, NAME_PATH, effectsOf, fieldLabel, describeValue
} from "../../module/apps/content-sync.mjs";

const doc = (uuid, name, type, system = {}) => ({ uuid, name, type, system });

const item = ({ id = "i1", name = "Штука", type = "gear", system = {}, src, baseline } = {}) => ({
  id, name, type, system,
  _stats: src ? { compendiumSource: src } : {},
  flags: baseline ? { "warhammer-dbc": { contentSync: { baseline } } } : {}
});

describe("nameKeys", () => {
  it("полное имя без регистра + обе половины двуязычного", () => {
    expect(nameKeys("Sword / Меч")).toEqual(["sword / меч", "sword", "меч"]);
  });
  it("без разделителя — только целиком", () => {
    expect(nameKeys("Болтер")).toEqual(["болтер"]);
  });
  it("пусто — пустой список", () => { expect(nameKeys("")).toEqual([]); });
});

describe("sameValue", () => {
  it("примитивы и NaN-безопасность", () => {
    expect(sameValue(1, 1)).toBe(true);
    expect(sameValue(1, "1")).toBe(false);
    expect(sameValue(null, undefined)).toBe(false);
  });
  it("массивы и объекты — по глубине, без учёта порядка ключей", () => {
    expect(sameValue({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(sameValue([1, { x: 1 }], [1, { x: 1 }])).toBe(true);
    expect(sameValue([1, 2], [1, 2, 3])).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});

describe("matchPackSource", () => {
  it("сперва по compendiumSource", () => {
    const sword = doc("Compendium...s1", "Sword / Меч", "weapon");
    const index = buildPackIndex([sword]);
    expect(matchPackSource(item({ src: sword.uuid, name: "Другое", type: "weapon" }), index)).toBe(sword);
  });
  it("откат на имя, любую половину, без учёта регистра — но только внутри своего типа", () => {
    const sword = doc("u1", "Sword / Меч", "weapon");
    const index = buildPackIndex([sword]);
    expect(matchPackSource(item({ name: "меч", type: "weapon" }), index)).toBe(sword);
    expect(matchPackSource(item({ name: "SWORD", type: "weapon" }), index)).toBe(sword);
    expect(matchPackSource(item({ name: "Меч", type: "gear" }), index)).toBe(null);
  });
  it("нет соответствия — null", () => {
    const index = buildPackIndex([doc("u1", "Sword / Меч", "weapon")]);
    expect(matchPackSource(item({ name: "Самопал" }), index)).toBe(null);
  });
});

describe("matchPackSource: неоднозначное имя (task-8d6a)", () => {
  // Граната «Rad / Рад» и ракета «Rad / Ракета: Рад» отзываются на половину «rad».
  const grenade = doc("u-gren", "Rad / Рад", "weapon", { dmg: "2d10" });
  const rocket  = doc("u-rock", "Rad / Ракета: Рад", "weapon", { dmg: "4d10" });

  it("копия с коротким именем «Rad» без uuid источника НЕ сопоставляется ни с одним из двух", () => {
    for (const docs of [[grenade, rocket], [rocket, grenade]]) {
      const index = buildPackIndex(docs);
      expect(matchPackSource(item({ name: "Rad", type: "weapon" }), index)).toBe(null);
    }
  });

  it("попадает в «Без соответствия» отчёта, а не в строки замены", () => {
    const actor = { id: "a1", name: "Тест", items: [item({ name: "Rad", type: "weapon", system: { dmg: "9d10" } })] };
    const report = buildSyncReport([actor], buildPackIndex([grenade, rocket]));
    expect(report.rows).toEqual([]);
    expect(report.unmatched.map(u => u.itemName)).toEqual(["Rad"]);
  });

  it("полное имя однозначно и находит свой документ, даже когда половина общая", () => {
    const index = buildPackIndex([grenade, rocket]);
    expect(matchPackSource(item({ name: "Rad / Рад", type: "weapon" }), index)).toBe(grenade);
    expect(matchPackSource(item({ name: "Rad / Ракета: Рад", type: "weapon" }), index)).toBe(rocket);
  });

  it("однозначная вторая половина по-прежнему работает: «Рад» только у гранаты", () => {
    const index = buildPackIndex([grenade, rocket]);
    expect(matchPackSource(item({ name: "Ракета: Рад", type: "weapon" }), index)).toBe(rocket);
  });

  it("compendiumSource решает без оглядки на неоднозначность имени", () => {
    const index = buildPackIndex([grenade, rocket]);
    expect(matchPackSource(item({ name: "Rad", type: "weapon", src: rocket.uuid }), index)).toBe(rocket);
  });

  it("два документа с общей половиной, но ОДИНАКОВЫМ содержимым, не мешают (дубль в двух паках)", () => {
    const a = doc("u-a", "Radium Jezzail", "weapon", { dmg: "1d10" });
    const b = doc("u-b", "Radium Jezzail", "weapon", { dmg: "1d10" });
    const index = buildPackIndex([a, b]);
    expect(matchPackSource(item({ name: "Radium Jezzail", type: "weapon" }), index)).toBe(a);
  });

  it("тот же ключ у документов РАЗНЫХ типов — не неоднозначность", () => {
    const w = doc("u-w", "Rad", "weapon", { dmg: "2d10" });
    const g = doc("u-g", "Rad", "gear", {});
    const index = buildPackIndex([w, g]);
    expect(matchPackSource(item({ name: "Rad", type: "weapon" }), index)).toBe(w);
    expect(matchPackSource(item({ name: "Rad", type: "gear" }), index)).toBe(g);
  });
});

describe("diffItemAgainstPack", () => {
  it("пак не менял поле относительно опоры — не показываем, даже если поле правили локально", () => {
    const pack = doc("u1", "Болтер", "weapon", { dmg: "1d10+4", cost: 100 });
    const it1 = item({ system: { dmg: "1d10+4", cost: 999 }, baseline: { dmg: "1d10+4", cost: 100 } });
    expect(diffItemAgainstPack(it1, pack)).toEqual([]);
  });

  it("пак изменил поле, актёр не трогал (== опоре) — clean", () => {
    const pack = doc("u1", "Болтер", "weapon", { dmg: "1d10+5" });
    const it1 = item({ system: { dmg: "1d10+4" }, baseline: { dmg: "1d10+4" } });
    const diffs = diffItemAgainstPack(it1, pack);
    expect(diffs).toEqual([{ path: "dmg", baseVal: "1d10+4", actorVal: "1d10+4", packVal: "1d10+5", status: "clean" }]);
  });

  it("пак изменил поле, актёр тоже отклонился от опоры — conflict", () => {
    const pack = doc("u1", "Болтер", "weapon", { dmg: "1d10+5" });
    const it1 = item({ system: { dmg: "1d10+9 (МИ)" }, baseline: { dmg: "1d10+4" } });
    const diffs = diffItemAgainstPack(it1, pack);
    expect(diffs[0].status).toBe("conflict");
  });

  it("нет опоры вовсе (предмет новее фичи) — опора = текущее, первое расхождение clean", () => {
    const pack = doc("u1", "Болтер", "weapon", { cost: 150 });
    const it1 = item({ system: { cost: 100 } }); // без baseline
    const diffs = diffItemAgainstPack(it1, pack);
    expect(diffs).toEqual([{ path: "cost", baseVal: 100, actorVal: 100, packVal: 150, status: "clean" }]);
  });

  it("нет документа пака — пусто", () => {
    expect(diffItemAgainstPack(item(), null)).toEqual([]);
  });
});

describe("buildSyncReport / applySyncReport", () => {
  const pack = doc("u1", "Болтер", "weapon", { dmg: "1d10+5", cost: 150 });
  const index = buildPackIndex([pack]);

  const actorA = {
    id: "a1", name: "Актёр А",
    items: [item({ id: "i1", name: "Болтер", type: "weapon", src: "u1", system: { dmg: "1d10+4", cost: 100 }, baseline: { dmg: "1d10+4", cost: 100 } })]
  };
  const actorB = {
    id: "a2", name: "Актёр Б",
    items: [item({ id: "i2", name: "Болтер", type: "weapon", src: "u1", system: { dmg: "1d10+9 (МИ)", cost: 100 }, baseline: { dmg: "1d10+4", cost: 100 } })]
  };
  const actorC = {
    id: "a3", name: "Актёр В",
    items: [item({ id: "i3", name: "Самопал", type: "weapon", system: { dmg: "1d5" } })]
  };

  it("группирует по (пак, поле), несопоставленные — отдельно", () => {
    const report = buildSyncReport([actorA, actorB, actorC], index);
    expect(report.unmatched).toEqual([{
      actorId: "a3", actorName: "Актёр В", itemId: "i3", itemName: "Самопал",
      itemType: "weapon", itemTypeLabel: "Оружие"
    }]);
    const dmgRow = report.rows.find(r => r.path === "dmg");
    expect(dmgRow.entries.map(e => e.status).sort()).toEqual(["clean", "conflict"]);
    const costRow = report.rows.find(r => r.path === "cost");
    expect(costRow.entries).toHaveLength(2);
    expect(costRow.entries.every(e => e.status === "clean")).toBe(true);
  });

  it("применяет только отмеченные записи, конфликт по умолчанию не трогает", async () => {
    const report = buildSyncReport([actorA, actorB], index);
    const dmgRow = report.rows.find(r => r.path === "dmg");
    const cleanEntry = dmgRow.entries.find(e => e.status === "clean");
    const conflictEntry = dmgRow.entries.find(e => e.status === "conflict");

    const updateCalls = [];
    globalThis.game = {
      actors: {
        get: id => ({
          id,
          updateEmbeddedDocuments: async (docType, updates) => updateCalls.push({ id, docType, updates })
        })
      }
    };

    const result = await applySyncReport(report, new Set([cleanEntry.entryKey]));
    expect(result).toEqual({ actors: 1, items: 1 });
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].updates).toEqual([{
      _id: cleanEntry.itemId,
      "flags.warhammer-dbc.contentSync.accepted.dmg": true,
      "system.dmg": "1d10+5",
      "flags.warhammer-dbc.contentSync.baseline.dmg": "1d10+5"
    }]);
    expect(conflictEntry).toBeTruthy(); // конфликт остался неотмеченным — не в updateCalls
  });

  it("у предмета появился выключатель — включён он или нет, берётся из пака (Авточувства, приёмка #612)", async () => {
    for (const active of [true, false]) {
      const src = doc("u9", "Авточувства", "armourSystem", { activatable: true, active });
      const old = item({ id: "i9", name: "Авточувства", type: "armourSystem", src: "u9", system: { activatable: false, active: false },
        baseline: { activatable: false } });
      const report = buildSyncReport([{ id: "a9", name: "Десантник", items: [old] }], buildPackIndex([src]));
      const calls = [];
      globalThis.game = { actors: { get: () => ({ updateEmbeddedDocuments: async (_t, u) => calls.push(...u) }) } };
      await applySyncReport(report, new Set(report.rows.flatMap(r => r.entries).map(e => e.entryKey)));
      expect(calls[0]).toMatchObject({ "system.activatable": true, "system.active": active });
    }
  });

  // wdbc-daz п.5: у ObjectField (system.charBonus и т.п.) Foundry
  // (common/data/fields.mjs, ObjectField#_updateDiff) СЛИВАЕТ новое значение
  // со старым через diffObject/mergeObject, а не заменяет целиком — снятый в
  // паке подключ иначе оставался бы на актёре и подсвечивался бы «есть
  // обновление» на каждом следующем прогоне «Обновить мир». Подтверждено
  // эмпирически на настоящем DataModel этой версии Foundry (не по докам):
  // update({charBonus:{ws,bs}}) поверх {ws,bs,ag} оставляет ag на месте.
  it("поле-объект: применение явно удаляет подключ, который пак убрал", async () => {
    const packArmor = doc("u2", "Броня", "armor", { charBonus: { ws: 10, bs: 3 } });
    const indexArmor = buildPackIndex([packArmor]);
    const actorD = {
      id: "a4", name: "Актёр Г",
      items: [item({
        id: "i4", name: "Броня", type: "armor", src: "u2",
        system: { charBonus: { ws: 5, bs: 3, ag: 2 } },
        baseline: { charBonus: { ws: 5, bs: 3, ag: 2 } }
      })]
    };
    const report = buildSyncReport([actorD], indexArmor);
    const row = report.rows.find(r => r.path === "charBonus");
    const entry = row.entries[0];

    const updateCalls = [];
    globalThis.game = {
      actors: {
        get: id => ({
          id,
          updateEmbeddedDocuments: async (docType, updates) => updateCalls.push({ id, docType, updates })
        })
      }
    };

    await applySyncReport(report, new Set([entry.entryKey]));
    expect(updateCalls[0].updates[0]["system.charBonus"]).toEqual({ ws: 10, bs: 3, "-=ag": null });

    // Опора лежит в ТОМ ЖЕ объекте обновления и пишется в flags — а flags
    // сливаются точно так же. Раньше сюда клали сырой packVal, `ag` в опоре
    // оставался, и на следующем прогоне строка возвращалась уже с пометкой
    // «конфликт»: поле почищено, опора — нет.
    expect(updateCalls[0].updates[0]["flags.warhammer-dbc.contentSync.baseline.charBonus"])
      .toEqual({ ws: 10, bs: 3, "-=ag": null });
  });

  // Тот же случай, доведённый до конца: после применения строка не должна
  // вернуться вовсе — ни «есть обновление», ни тем более «конфликт».
  it("после применения строка не возвращается на следующем прогоне", async () => {
    const packArmor = doc("u2", "Броня", "armor", { charBonus: { ws: 10, bs: 3 } });
    const indexArmor = buildPackIndex([packArmor]);
    const before = item({
      id: "i4", name: "Броня", type: "armor", src: "u2",
      system: { charBonus: { ws: 5, bs: 3, ag: 2 } },
      baseline: { charBonus: { ws: 5, bs: 3, ag: 2 } }
    });
    const report = buildSyncReport([{ id: "a4", name: "Актёр Г", items: [before] }], indexArmor);
    const entry = report.rows.find(r => r.path === "charBonus").entries[0];

    const updateCalls = [];
    globalThis.game = {
      actors: { get: id => ({ id, updateEmbeddedDocuments: async (t, u) => updateCalls.push(...u) }) }
    };
    await applySyncReport(report, new Set([entry.entryKey]));

    // Применяем патч так, как это сделал бы Foundry: "-=<ключ>" снимает ключ.
    const applyPatch = (was, patch) => {
      const out = { ...was };
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith("-=")) delete out[k.slice(2)]; else out[k] = v;
      }
      return out;
    };
    const after = item({
      id: "i4", name: "Броня", type: "armor", src: "u2",
      system: { charBonus: applyPatch(before.system.charBonus, updateCalls[0]["system.charBonus"]) },
      baseline: { charBonus: applyPatch(
        before.flags["warhammer-dbc"].contentSync.baseline.charBonus,
        updateCalls[0]["flags.warhammer-dbc.contentSync.baseline.charBonus"]) }
    });
    const again = buildSyncReport([{ id: "a4", name: "Актёр Г", items: [after] }], indexArmor);
    expect(again.rows.find(r => r.path === "charBonus")).toBeUndefined();
  });
});


// ── wdbc-lddr: Механика из пака доезжает до уже созданных персонажей ────────
//
// Механика предмета живёт не в system, а во flags.warhammer-dbc.mechanics —
// и сверка её не видела вовсе. Из-за этого у персонажа, созданного ДО правки,
// Талант обновлял ОПИСАНИЕ («МЕХАНИЗИРОВАНО», system.notes в сверку входит) и
// не получал самой механики: текст на листе утверждал то, чего в предмете нет.
//
// Механика — такое же поле со своей опорой, как и любое поле system: правка,
// сделанная ГМом на конкретном предмете актёра, отличима от паковой и уходит
// в «конфликт», а не затирается молча.

const mech = label => [{ id: "g1", operator: "AND", entries: [{ id: "e1", kind: "testMod", label }] }];

/** Предмет с механикой (и, возможно, со своей опорой механики). */
const mechItem = ({ id = "m1", name = "Талант", type = "talent", system = {},
                    src, mechanics, mechBaseline } = {}) => {
  const flags = { "warhammer-dbc": {} };
  if (mechanics) flags["warhammer-dbc"].mechanics = mechanics;
  if (mechBaseline) flags["warhammer-dbc"].contentSync = { mechanicsBaseline: mechBaseline };
  return { id, name, type, system, _stats: src ? { compendiumSource: src } : {}, flags };
};

const mechDoc = (uuid, name, type, mechanics, system = {}) =>
  ({ uuid, name, type, system, flags: { "warhammer-dbc": { mechanics } } });

describe("Механика Конструктора участвует в сверке (wdbc-lddr)", () => {
  it("у персонажа механики нет, в паке появилась — строка «чисто», применимо", () => {
    const pack = mechDoc("u9", "Боевое Построение", "talent", mech("Построение"));
    const it0  = mechItem({ src: "u9", name: "Боевое Построение" });
    const diff = diffItemAgainstPack(it0, pack);
    const row  = diff.find(d => d.path === MECH_PATH);
    expect(row).toBeTruthy();
    expect(row.status).toBe("clean");
    expect(row.packVal).toEqual(mech("Построение"));
  });

  it("механика совпадает с паком — строки нет вовсе", () => {
    const pack = mechDoc("u9", "Боевое Построение", "talent", mech("Построение"));
    const it0  = mechItem({ src: "u9", mechanics: mech("Построение") });
    expect(diffItemAgainstPack(it0, pack).find(d => d.path === MECH_PATH)).toBeUndefined();
  });

  it("МИ правил механику на предмете актёра — конфликт, а не молчаливое затирание", () => {
    const pack = mechDoc("u9", "Боевое Построение", "talent", mech("Построение"));
    const it0  = mechItem({
      src: "u9",
      mechanics:    mech("Правка МИ"),
      mechBaseline: mech("Старое паковое")
    });
    const row = diffItemAgainstPack(it0, pack).find(d => d.path === MECH_PATH);
    expect(row.status).toBe("conflict");
    expect(row.actorVal).toEqual(mech("Правка МИ"));
  });

  it("в паке механики нет и у предмета нет — не показываем пустое расхождение", () => {
    const pack = doc("u8", "Простая Черта", "trait", { notes: "текст" });
    const it0  = mechItem({ src: "u8", type: "trait" });
    expect(diffItemAgainstPack(it0, pack).find(d => d.path === MECH_PATH)).toBeUndefined();
  });

  it("механику из пака СНЯЛИ — предмету тоже предлагается снять", () => {
    const pack = doc("u7", "Черта", "trait", {});
    const it0  = mechItem({ src: "u7", type: "trait", mechanics: mech("Устаревшее") });
    const row = diffItemAgainstPack(it0, pack).find(d => d.path === MECH_PATH);
    expect(row).toBeTruthy();
    expect(row.packVal).toEqual([]);
  });

  it("применение пишет саму механику и продвигает её опору", async () => {
    const pack  = mechDoc("u9", "Боевое Построение", "talent", mech("Построение"));
    const index = buildPackIndex([pack]);
    const actor = { id: "a9", name: "Ветеран", items: [mechItem({ id: "m9", name: "Боевое Построение", src: "u9" })] };
    const report = buildSyncReport([actor], index);
    const row = report.rows.find(r => r.path === MECH_PATH);
    expect(row).toBeTruthy();

    const updateCalls = [];
    globalThis.game = {
      actors: { get: id => ({ id, updateEmbeddedDocuments: async (t, u) => updateCalls.push({ id, t, u }) }) }
    };
    await applySyncReport(report, new Set([row.entries[0].entryKey]));
    expect(updateCalls[0].u).toEqual([{
      _id: "m9",
      "flags.warhammer-dbc.mechanics": mech("Построение"),
      "flags.warhammer-dbc.contentSync.mechanicsBaseline": mech("Построение"),
      "flags.warhammer-dbc.contentSync.accepted.@mechanics": true
    }]);
  });

  it("подпись поля в окне — человеческая, а не имя флага", () => {
    expect(fieldLabel(MECH_PATH)).not.toContain("flags");
    expect(fieldLabel(MECH_PATH)).toMatch(/МЕХАНИКА|Механика/);
    expect(fieldLabel("notes")).toBe("notes");
  });

  it("значение Механики показывается сводкой, а не простынёй JSON", () => {
    const shown = describeValue(MECH_PATH, mech("Построение"));
    expect(shown).not.toContain("{");
    expect(shown).toContain("1");
    expect(describeValue(MECH_PATH, [])).toBe("—");
  });
});

// ════════════════════════════════════════════════════════════════════════════
//  PR #568: в паке у уже купленного архетипа появились НОВЫЕ разовые записи
//  (Порча, Раны, выдача снаряжения). Перенос механики на существующую копию
//  будит updateItem → applyItemMechanics, и они отыгрались бы по второму
//  разу поверх того, что ГМ уже внёс по книге руками.
// ════════════════════════════════════════════════════════════════════════════

describe("сверка не отыгрывает новые разовые записи на уже купленной копии", () => {
  const oldMech = [{ id: "g1", operator: "AND", entries: [{ id: "cap1", kind: "capability" }] }];
  const newMech = [{ id: "g1", operator: "AND", entries: [
    { id: "cap1", kind: "capability" },
    { id: "cap2", kind: "capability" },
    { id: "cor1", kind: "corruption", corruptionValue: "1d10" },
    { id: "g2", kind: "group", group: { operator: "AND", entries: [
      { id: "eq1", kind: "equipment", equipMode: "direct", equipSourceUuid: "Compendium.x.Item.r" },
      { id: "tal1", kind: "talent" }
    ] } }
  ] }];

  const run = async (applied) => {
    const pack = mechDoc("u5", "Чумной Десантник", "eliteArchetype", newMech);
    const it0 = mechItem({ id: "e5", name: "Чумной Десантник", type: "eliteArchetype", src: "u5",
                           mechanics: oldMech, mechBaseline: oldMech });
    if (applied !== undefined) it0.flags["warhammer-dbc"].mechanicsApplied = applied;
    it0.getFlag = (scope, key) => it0.flags[scope]?.[key];
    const report = buildSyncReport([{ id: "a5", name: "Ветеран", items: [it0] }], buildPackIndex([pack]));
    const row = report.rows.find(r => r.path === MECH_PATH);
    const calls = [];
    globalThis.game = { actors: { get: id => ({ id, items: { get: () => it0 },
      updateEmbeddedDocuments: async (t, u) => calls.push(...u) }) } };
    await applySyncReport(report, new Set([row.entries[0].entryKey]));
    return calls[0];
  };

  it("id новых Порчи и выдачи — в mechanicsApplied того же update, постоянные не трогаются", async () => {
    const upd = await run(["cap1"]);
    expect(upd["flags.warhammer-dbc.mechanics"]).toEqual(newMech);
    expect(upd["flags.warhammer-dbc.mechanicsApplied"]).toEqual(["cap1", "cor1", "eq1"]);
  });

  it("прямая выдача снаряжения не создаётся и живой пересинхронизацией", async () => {
    const upd = await run(["cap1"]);
    expect(upd["flags.warhammer-dbc.equipWaived"]).toEqual(["eq1"]);
  });

  it("старое булево true читается как «всё прежнее применено»", async () => {
    const upd = await run(true);
    expect(upd["flags.warhammer-dbc.mechanicsApplied"]).toEqual(["cap1", "cor1", "eq1"]);
  });

  it("новых разовых нет — mechanicsApplied не пишется", async () => {
    const pack = mechDoc("u6", "Т", "talent", mech("Новое"));
    const it0 = mechItem({ id: "m6", src: "u6", mechanics: mech("Старое"), mechBaseline: mech("Старое") });
    const report = buildSyncReport([{ id: "a6", name: "В", items: [it0] }], buildPackIndex([pack]));
    const calls = [];
    globalThis.game = { actors: { get: id => ({ id, items: { get: () => it0 },
      updateEmbeddedDocuments: async (t, u) => calls.push(...u) }) } };
    await applySyncReport(report, new Set([report.rows[0].entries[0].entryKey]));
    expect(Object.keys(calls[0])).not.toContain("flags.warhammer-dbc.mechanicsApplied");
  });
});

// Приёмка #597: Эмпат, Эмоциональный Взрыв и Материальное Крушение получили
// записи выдачи атак Медузы. Отменять их, как прочие новые выдачи, нельзя: у
// Медузы, взятой раньше, атак не было вовсе. Атака уже на листе — отменяется.
describe("атаки Медузы «Обновить мир» выдаёт, а не отменяет", () => {
  const empath = packDocById("packs-src/traits/Элитные_архетипы/Медуза", "Dns2RucO8Rfe0J2o");
  const packMech = empath.flags["warhammer-dbc"].mechanics;
  const run = async (actorItems) => {
    const pack = mechDoc("u8", empath.name, "trait", packMech);
    const it0 = mechItem({ id: "em", name: empath.name, type: "trait", src: "u8", mechanics: [], mechBaseline: [] });
    it0.getFlag = (scope, key) => it0.flags[scope]?.[key];
    it0.parent = { items: [it0, ...actorItems] };
    const report = buildSyncReport([{ id: "a8", name: "Медуза", items: [it0] }], buildPackIndex([pack]));
    const row = report.rows.find(r => r.path === MECH_PATH);
    const calls = [];
    globalThis.game = { actors: { get: id => ({ id, items: { get: () => it0 },
      updateEmbeddedDocuments: async (t, u) => calls.push(...u) }) } };
    await applySyncReport(report, new Set([row.entries[0].entryKey]));
    return calls[0];
  };

  it("в паке Эмпат выдаёт атаки записями equipment", () => {
    expect(packMech.flatMap(g => g.entries).filter(e => e.kind === "equipment")).toHaveLength(5);
  });

  it("атак на листе нет — ни одна не отменена", async () => {
    const upd = await run([]);
    expect(upd["flags.warhammer-dbc.equipWaived"]).toBeUndefined();
    expect(upd["flags.warhammer-dbc.mechanicsApplied"]).toBeUndefined();
  });

  it("Глазная Вспышка уже на листе (МИ перетащил) — отменена только она", async () => {
    const upd = await run([{ id: "w1", type: "weapon", name: "Eyeburst / Глазная Вспышка" }]);
    expect(upd["flags.warhammer-dbc.equipWaived"]).toEqual(["Ls4Km6wHuHZxMj7y"]);
  });
});

// Ревью #581 п.2: «Посвящение» получило новую ИЛИ-группу из 4 Черт. У демона,
// которому ГМ уже вписал одну из них руками, «Обновить мир» всплывал окном
// выбора Бога и мог положить вторую копию. Ветка, Черта которой уже на листе,
// считается выбранной; нет ни одной — окно остаётся (выбор действительно нужен).
describe("новая ИЛИ-группа: уже лежащая на листе ветка считается выбранной", () => {
  const orMech = [{ id: "or1", operator: "OR", entries: [
    { id: "kh", kind: "trait", sourceName: "Blood for the Blood God / Кровь Богу Крови" },
    { id: "ng", kind: "trait", sourceName: "Mockery of Life / Насмешка Над Жизнью" }
  ] }];
  const run = async (actorItems) => {
    const pack = mechDoc("u7", "Посвящение", "trait", orMech);
    const it0 = mechItem({ id: "d7", name: "Посвящение", type: "trait", src: "u7", mechanics: [], mechBaseline: [] });
    it0.getFlag = (scope, key) => it0.flags[scope]?.[key];
    it0.parent = { items: [it0, ...actorItems] };
    const report = buildSyncReport([{ id: "a7", name: "Демон", items: [it0] }], buildPackIndex([pack]));
    const row = report.rows.find(r => r.path === MECH_PATH);
    const calls = [];
    globalThis.game = { actors: { get: id => ({ id, items: { get: () => it0 },
      updateEmbeddedDocuments: async (t, u) => calls.push(...u) }) } };
    await applySyncReport(report, new Set([row.entries[0].entryKey]));
    return calls[0];
  };

  it("Черта ветки уже на листе (любой половиной имени) — её id в mechanicsApplied", async () => {
    const upd = await run([{ id: "x", type: "trait", name: "Mockery of Life / Насмешка Над Жизнью" }]);
    expect(upd["flags.warhammer-dbc.mechanicsApplied"]).toEqual(["ng"]);
    const ru = await run([{ id: "x", type: "trait", name: "Кровь Богу Крови" }]);
    expect(ru["flags.warhammer-dbc.mechanicsApplied"]).toEqual(["kh"]);
  });

  it("ни одной ветки на листе — отметки нет, выбор остаётся за МИ", async () => {
    const upd = await run([{ id: "x", type: "weapon", name: "Mockery of Life" }]);
    expect(Object.keys(upd)).not.toContain("flags.warhammer-dbc.mechanicsApplied");
  });
});

// ════════════════════════════════════════════════════════════════════════════
//  Эффекты предмета (wdbc-9aj9). Найдено живой проверкой: сверка не смотрела
//  на встроенную коллекцию ActiveEffect вовсе, и любая поломка, осевшая в
//  эффекте, «Обновить мир» не лечил и даже не показывал.
//
//  Именной случай — Боевые Латы Скитарии: миграция перенесла очки брони в
//  эффект на предмете, пак потом починили, у нового персонажа всё верно, а у
//  старого броня по-прежнему задваивалась.
// ════════════════════════════════════════════════════════════════════════════

/** ActiveEffect в форме, в которой он лежит и на предмете, и в документе пака. */
const fx = (name, changes, extra = {}) =>
  ({ name, transfer: true, statuses: [], system: { changes }, ...extra });

const ch = (key, value) => ({ key, type: "add", value, phase: "final", priority: 0 });

const fxItem = ({ id = "a1", name = "Латы", type = "armor", system = {},
                  src, effects = [], effectsBaseline } = {}) => {
  const flags = { "warhammer-dbc": {} };
  if (effectsBaseline) flags["warhammer-dbc"].contentSync = { effectsBaseline };
  return { id, name, type, system, effects, _stats: src ? { compendiumSource: src } : {}, flags };
};

const fxDoc = (uuid, name, type, effects, system = {}) => ({ uuid, name, type, system, effects });

describe("Эффекты предмета участвуют в сверке (wdbc-9aj9)", () => {
  it("у персонажа эффект со старым числом, в паке новое — строка есть, решает МИ", () => {
    // Именно «решает ГМ», а не «чисто»: опоры у эффектов нет ни у одного
    // предмета в мире, а значит утверждать «актёр не правил» не на чем.
    // Живой замер: у двух персонажей ГМ вручную вписал верную степень
    // шаблонной Черты, и «чистая» строка предлагала откатить её на паковую.
    const pack = fxDoc("u1", "Латы", "armor", [fx("Латы", [ch("system.armour.body", 6)])]);
    const item = fxItem({ src: "u1", effects: [fx("Латы (перенесено)", [ch("system.armour.body", 12)])] });
    const row = diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH);
    expect(row).toBeTruthy();
    expect(row.status).toBe("conflict");
    expect(row.packVal[0].changes[0].value).toBe(6);
  });

  it("после первого применения опора есть — строка становится обычной «чистой»", () => {
    const pack = fxDoc("u1", "Латы", "armor", [fx("Латы", [ch("system.armour.body", 6)])]);
    const base = [{ name: "Латы", transfer: true, statuses: [],
                    changes: [{ key: "system.armour.body", type: "add", value: 12, phase: "final", priority: 0 }] }];
    const item = fxItem({ src: "u1", effectsBaseline: base,
                          effects: [fx("Латы", [ch("system.armour.body", 12)])] });
    const row = diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH);
    expect(row.status).toBe("clean");
  });

  it("эффекты совпадают с паком — строки нет вовсе", () => {
    const eff = [fx("Латы", [ch("system.armour.body", 6)])];
    const pack = fxDoc("u1", "Латы", "armor", eff);
    const item = fxItem({ src: "u1", effects: eff });
    expect(diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH)).toBeUndefined();
  });

  it("МИ правил эффект на предмете актёра — конфликт, а не молчаливое затирание", () => {
    const pack = fxDoc("u1", "Латы", "armor", [fx("Латы", [ch("system.armour.body", 6)])]);
    const item = fxItem({
      src: "u1",
      effectsBaseline: [{ name: "Латы", transfer: true, statuses: [],
                          changes: [{ key: "system.armour.body", type: "add", value: 12, phase: "final", priority: 0 }] }],
      effects: [fx("Латы", [ch("system.armour.body", 99)])]
    });
    const row = diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH);
    expect(row.status).toBe("conflict");
  });

  it("эффекты Конструктора в сверку не входят — их ведёт syncMechanicsEffects", () => {
    // Иначе сверка дралась бы с Конструктором за одну и ту же коллекцию: его
    // эффектов в паке нет вовсе, и каждый предмет с Механикой давал бы строку.
    const pack = fxDoc("u1", "Талант", "talent", []);
    const item = fxItem({
      src: "u1", type: "talent", name: "Талант",
      effects: [fx("Талант: +1 к Силе", [ch("system.characteristics.s.total", 1)],
                   { flags: { "warhammer-dbc": { mechEntry: "e1" } } })]
    });
    expect(diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH)).toBeUndefined();
  });

  it("выключенность эффекта не считается расхождением — её ведёт надетость предмета", () => {
    // syncItemEffectsDisabled переключает disabled по тому, надет ли предмет:
    // сравнивай сверка это поле, каждый снятый предмет давал бы ложную строку.
    const pack = fxDoc("u1", "Латы", "armor", [fx("Латы", [ch("system.armour.body", 6)], { disabled: false })]);
    const item = fxItem({ src: "u1", effects: [fx("Латы", [ch("system.armour.body", 6)], { disabled: true })] });
    expect(diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH)).toBeUndefined();
  });

  it("порядок эффектов в коллекции не считается расхождением", () => {
    const a = fx("Альфа", [ch("system.a", 1)]);
    const b = fx("Бета",  [ch("system.b", 2)]);
    const pack = fxDoc("u1", "Латы", "armor", [a, b]);
    const item = fxItem({ src: "u1", effects: [b, a] });
    expect(diffItemAgainstPack(item, pack).find(d => d.path === EFFECTS_PATH)).toBeUndefined();
  });

  it("окно называет поле по-человечески и показывает, что правит эффект", () => {
    expect(fieldLabel(EFFECTS_PATH)).not.toContain("@");
    expect(fieldLabel(EFFECTS_PATH)).toMatch(/Эффект/);
    const shown = describeValue(EFFECTS_PATH, effectsOf({ effects: [fx("Латы", [ch("system.armour.body", 6)])] }));
    expect(shown).toContain("Латы");
    expect(shown).toContain("system.armour.body");
    expect(describeValue(EFFECTS_PATH, [])).toBe("—");
  });
});

describe("Название корабельного предмета участвует в сверке (Книга Пустоты v4)", () => {
  const hull = doc("Compendium.warhammer-dbc.ship-components.Item.h1", "Sword Frigate / Фрегат «Меч»", "component", { sp: 40 });
  const names = rows => rows.filter(r => r.path === NAME_PATH);

  it("переименованный в паке узел: строка «Название», без опоры — решает МИ", () => {
    const old = item({ name: "Sword-class Frigate / Фрегат класса «Меч»", type: "component", system: { sp: 40 }, src: hull.uuid });
    const [row] = names(buildSyncReport([{ id: "a1", name: "Корабль", items: [old] }], buildPackIndex([hull])).rows);
    expect(row).toMatchObject({ packVal: hull.name, entries: [{ actorVal: old.name, status: "conflict" }] });
    expect(fieldLabel(NAME_PATH)).toBe("Название");
  });
  it("имя, совпадающее с паком, строки не даёт; у оружия персонажа имя не сверяется", () => {
    const same = item({ name: hull.name, type: "component", system: { sp: 40 }, src: hull.uuid });
    expect(names(diffItemAgainstPack(same, hull))).toEqual([]);
    const sword = doc("u1", "Sword / Меч", "weapon");
    expect(names(diffItemAgainstPack(item({ name: "Мой меч", type: "weapon", src: "u1" }), sword))).toEqual([]);
  });
  it("применение пишет имя и опору имени", async () => {
    const old = item({ id: "i9", name: "Старое", type: "component", system: { sp: 40 }, src: hull.uuid });
    const report = buildSyncReport([{ id: "a1", name: "Корабль", items: [old] }], buildPackIndex([hull]));
    const updates = [];
    globalThis.game = { actors: { get: () => ({ items: { get: () => old }, updateEmbeddedDocuments: async (_t, list) => updates.push(...list) }) } };
    await applySyncReport(report, new Set([`a1::i9::${NAME_PATH}`]));
    expect(updates).toEqual([{ _id: "i9", name: hull.name, "flags.warhammer-dbc.contentSync.nameBaseline": hull.name }]);
    delete globalThis.game;
  });
});
