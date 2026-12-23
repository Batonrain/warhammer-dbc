// test/sheets/dossier.test.mjs
// Вкладка «Досье» и её окна: строки элитных архетипов, происхождение, свой
// архетип вместо книжного, снятие, легион и Проклятье.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { captured, fakeForm, resetCaptured } from "../support/foundry-stub.mjs";
import { clipText, dossierContext, eliteRows, nextEliteText } from "../../module/sheets/dossier-context.mjs";
import { dropElite, openElitePicker } from "../../module/sheets/elite-picker.mjs";
import { changeLegion, legionDraft } from "../../module/sheets/legion-picker.mjs";
import { applyLegion } from "../../module/apps/races.mjs";
import { curseChoicesOf } from "../../module/constants/legions.mjs";

function actor(system = {}, items = []) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? undefined;
  const a = {
    id: "a1", name: "Кемет", type: "character", items: list, updates: [], created: [],
    system: { race: "astartes", characteristics: {}, skills: {}, groupSkills: {}, aptitudes: [], patronGod: "", geneSeed: {},
              eliteArchetype: "", eliteArchetypesExtra: [], experience: { total: 5000, spent: 0, current: 5000 }, ...system },
    getFlag: () => undefined, setFlag: async () => {},
    update: async data => { a.updates.push(data); return data; },
    createEmbeddedDocuments: async (_type, docs) => { a.created.push(...docs); return docs.map((d, i) => ({ ...d, id: `n${i}` })); },
    deleteEmbeddedDocuments: async () => []
  };
  return a;
}
const elite = (id, name, system = {}) => ({ id, name, type: "eliteArchetype", system: { traits: [], ...system } });

beforeEach(resetCaptured);
vi.stubGlobal("window", { innerWidth: 1600, innerHeight: 900 });

describe("строки элитных архетипов", () => {
  it("идут в порядке покупки, вписанное руками имя остаётся без предмета", () => {
    const rows = eliteRows(actor(
      { eliteArchetype: "Rubric Sorcerer / Колдун Рубрики", eliteArchetypesExtra: ["Инквизитор", "Kenetai / Кенетаи"] },
      [elite("k", "Kenetai / Кенетаи", { paidCost: 4000 }), elite("r", "Rubric Sorcerer / Колдун Рубрики", { paidCost: 1000, traits: ["Dust / Прах"] })]
    ));
    expect(rows.map(r => [r.main, r.id, r.paid])).toEqual([["Колдун Рубрики", "r", 1000], ["Инквизитор", "", 0], ["Кенетаи", "k", 4000]]);
    expect(rows[0].traits).toBe("Прах");
  });

  it("предмет без имени в полях актора тоже виден: им заплачено", () => {
    expect(eliteRows(actor({}, [elite("x", "Кенетаи", { paidCost: 500 })])).map(r => r.id)).toEqual(["x"]);
  });

  it("цена следующего названа словами", () => {
    expect(nextEliteText(0)).toBe("");
    expect(nextEliteText(1)).toBe("следующий стоит вдвое дороже");
    expect(nextEliteText(3)).toMatch(/в 8 раз дороже$/);
    expect(nextEliteText(5)).toMatch(/в 32 раза дороже$/);
  });
});

describe("происхождение", () => {
  const rows = ctx => dossierContext(actor(), { ...ctx }).origin;

  it("одно поле актора стоит в одной строке у любой расы", () => {
    const flags = { isAeldari: true, isDrukhari: true, isHarlequin: true, isYnnari: true, showWorldOrigin: true,
                    ynnariPastOptions: [], harlequinPastOptions: [] };
    const names = rows(flags).map(r => r.field.name).filter(Boolean);
    expect(names).toContain("system.band");
    expect(new Set(names).size).toBe(names.length);
  });

  it("у Астартес геносемя и культура открывают окно легиона", () => {
    const list = rows({ isAstartes: true, headerGeneSeedName: "Тысяча Сынов", headerCultureName: "Тысяча Сынов" });
    expect(list.map(r => [r.label, r.value, r.field.legion])).toEqual([["Геносемя", "Тысяча Сынов", true], ["Культура", "Тысяча Сынов", true]]);
  });

  it("имена вариантов экранированы, выбранный отмечен", () => {
    const [row] = rows({ homeworld: { current: "w", label: "Мир", options: [{ key: "w", label: "<b>Мир</b>" }] } });
    expect(row.field.options).toContain('<option value="w" selected>&lt;b&gt;Мир&lt;/b&gt;</option>');
  });

  it("вариант списка несёт подсказку, модификаторы выбранного раскрашены", () => {
    const [world, omen] = rows({
      homeworld: { current: "p", label: "Мир удовольствий", charLabel: "+3 F, −3 W", featureName: "Нега разума",
                   options: [{ key: "p", label: "Мир удовольствий", chars: "+3 F, −3 W", effect: "Нега разума: +10 на тесты Зависимости." }] },
      divination: { current: "", label: "", effect: "", options: [{ key: "m", name: "Лишь безумные будут процветать", effect: "W +3 и +3 очка Порчи." }] }
    });
    expect(world.field.options).toContain('data-mods="+3 F, −3 W" data-effect="Нега разума: +10 на тесты Зависимости."');
    expect(world.field.options).toMatch(/<option value="random">/);
    expect(world.mods).toBe('<b class="st-plus">+3 F</b>, <b class="st-minus">−3 W</b>');
    expect(omen.field.options).toContain('data-effect="W +3 и +3 очка Порчи."');
  });

  it("длинный текст режется по концу фразы", () => {
    expect(clipText("<p>Первая фраза. Вторая фраза длиннее первой.</p>", 20)).toBe("Первая фраза.");
    expect(clipText("коротко", 20)).toBe("коротко");
  });
});

describe("окно элитных архетипов", () => {
  /** Поля «Свой архетип» лежат в подробностях окна. */
  const own = fields => fakeForm({}, { ".duo-info [name]": Object.entries(fields).map(([name, value]) => ({ name, value })) });

  it("свой архетип ложится предметом и списывает цену с множителем за взятые", async () => {
    const a = actor({ eliteArchetype: "Кенетаи" }, [elite("k", "Кенетаи", { paidCost: 500 })]);
    const done = openElitePicker(a);
    await new Promise(r => setTimeout(r));
    await captured.press("save", own({ name: "Инквизитор", cost: "300" }));
    await done;
    expect(a.created[0]).toMatchObject({ name: "Инквизитор", type: "eliteArchetype", system: { cost: 300, paidCost: 600 } });
    expect(a.updates[0]["system.eliteArchetypesExtra"]).toEqual(["Инквизитор"]);
  });

  it("без названия и по «Закрыть» ничего не покупается", async () => {
    for (const [button, fields] of [["save", { name: "", cost: "300" }], ["cancel", { name: "Инквизитор", cost: "0" }]]) {
      const a = actor(), done = openElitePicker(a);
      await new Promise(r => setTimeout(r));
      await captured.press(button, own(fields));
      await done;
      expect(a.created).toEqual([]);
    }
  });

  it("снятие удаляет предмет, а вписанное руками имя убирает из полей", async () => {
    let gone = false;
    const a = actor({ eliteArchetype: "Инквизитор", eliteArchetypesExtra: ["Кенетаи"] }, [{ ...elite("k", "Кенетаи", { paidCost: 500 }), delete: async () => { gone = true; } }]);
    await dropElite(a, { itemId: "k", name: "Кенетаи" });
    expect(gone).toBe(true);
    expect(captured.dialog.content).toContain("500");
    expect(a.updates).toEqual([]);

    await dropElite(a, { itemId: "", name: "Инквизитор" });
    expect(a.updates).toEqual([{ "system.eliteArchetype": "", "system.eliteArchetypesExtra": ["Кенетаи"] }]);

    captured.confirmAnswer = false;
    await dropElite(a, { itemId: "", name: "Кенетаи" });
    expect(a.updates).toHaveLength(1);
  });
});

describe("окно легиона", () => {
  it("смена легиона сбрасывает орден и Проклятье, смена культуры только её орден", () => {
    const start = { legion: "XV", chapter: "", cultureLegion: "XII", cultureChapter: "x", curse: "" };
    expect(changeLegion(start, "legion", "I")).toMatchObject({ legion: "I", chapter: "", cultureLegion: "XII", cultureChapter: "x", curse: "Непрощённый" });
    expect(changeLegion(start, "cultureLegion", "")).toMatchObject({ legion: "XV", cultureLegion: "", cultureChapter: "" });
  });

  it("открывается на уже взятом Проклятье", () => {
    const a = actor({ geneSeed: { legion: "I" } }, [{ id: "c", type: "trait", name: "Проклятье: Павший", system: { source: "Легион" } }]);
    expect(legionDraft(a)).toEqual({ legion: "I", chapter: "", cultureLegion: "", cultureChapter: "", curse: "Павший" });
  });

  it("орден с собственным Проклятьем не спрашивает легионное", async () => {
    expect(curseChoicesOf("I", "")).toHaveLength(2);
    expect(curseChoicesOf("I", "vengeance")).toEqual([]);

    const granted = [];
    await applyLegion(actor({ geneSeed: { legion: "I", chapter: "vengeance" } }), { createTraits: async list => { granted.push(...list); return list.length; } });
    expect(granted.find(t => t.name.startsWith("Проклятье"))?.benefit).toContain("W−10");
  });

  it("выбранное в окне Проклятье выдаётся без второго вопроса", async () => {
    const names = async curse => {
      const granted = [];
      await applyLegion(actor({ geneSeed: { legion: "I" } }), { createTraits: async list => { granted.push(...list); return list.length; }, curse });
      return granted.map(t => t.name).filter(n => n.startsWith("Проклятье"));
    };
    expect(await names("Павший")).toEqual(["Проклятье: Павший"]);
    expect(await names("")).toEqual([]);
    expect(captured.dialog).toBeFalsy();
  });
});
