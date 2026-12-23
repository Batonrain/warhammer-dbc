// test/sheets/sheet-listeners.test.mjs
//
// Слушатели листа персонажа, которые шаг 5.3 выносит из activateListeners:
// вкладка РАЗВИТИЕ (характеристики, ранги навыков, ★), вкладка ГЕМУНКУЛ,
// Элитный архетип в шапке, вкладка БОЙ, улучшения на носителе (вкладка
// Снаряжения), Проявление Одержимого и применение расы, Прошлого и легиона.
//
// Тест написан ДО выноса и работает через сам лист: activateListeners навешивает
// обработчики, тест дёргает их и смотрит, что легло в актора. После переезда в
// модули он не меняется ни на строку — совпадение ожиданий до и после и есть
// доказательство, что переезд ничего не поменял.

import "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured, listenerHtml } from "../support/foundry-stub.mjs";
import { weaponFor } from "../support/combat-fixtures.mjs";
import { eliteRaceMatch } from "../../module/sheets/elite-picker.mjs";

// Динамический импорт: глобали Foundry должны быть на месте раньше листа.
const { WarhammerCharacterSheet, onBodySubtab } = await import("../../module/sheets/actor-sheet.mjs");
const { newSlateState } = await import("../../module/sheets/tabs/slate.mjs");

/** Обновление по плоскому пути: Foundry меняет документ на месте, тесты — тоже. */
function applyPath(target, path, value) {
  const keys = path.split(".");
  let cur = target;
  for (const key of keys.slice(0, -1)) cur = (cur[key] ??= {});
  cur[keys.at(-1)] = value;
}

/**
 * Лист с записывающим актором. Конструктор приложения не вызывается, поэтому
 * поля класса (состояние свёрток окна) проставляем сами — в игре их заводит
 * сам класс.
 */
function sheetFor({ items = [], ...system } = {}) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const actor = {
    id: "actor-stub", name: "Подставной", system, items: list, updates: [], deleted: [],
    update: async data => {
      actor.updates.push(data);
      for (const [path, value] of Object.entries(data)) applyPath(actor, path, value);
      return data;
    },
    createEmbeddedDocuments: async (_type, docs) => {
      captured.created.push(...docs);
      return docs.map(d => ({ ...d, sheet: { render: () => {} } }));
    },
    deleteEmbeddedDocuments: async (_type, ids) => {
      actor.deleted.push(...ids);
      return ids;
    }
  };
  const sheet = Object.create(WarhammerCharacterSheet.prototype);
  Object.defineProperty(sheet, "actor",      { value: actor, configurable: true });
  Object.defineProperty(sheet, "isEditable", { value: true,  configurable: true });
  return sheet;
}

/** Навесить слушатели листа и вернуть их по ключу «селектор:событие». */
function wire(sheet, nodes) {
  const html = listenerHtml(nodes);
  Object.defineProperty(sheet, "element", { value: html[0], configurable: true });
  sheet._gearHostCollapse ??= new Set();
  sheet._panelCollapse ??= new Set();
  sheet._slate ??= newSlateState();
  sheet._onRender({}, {});
  return html.handlers;
}

const ev = (dataset = {}, value) => ({
  preventDefault: () => {}, stopPropagation: () => {},
  currentTarget: { dataset, value }
});

/** Талант-предмет на листе: ★ переключает «выдан» ↔ «куплен». */
function talentItem({ id = "tal-1", name = "Меткий стрелок", tier = 1,
                      aptitudes = [], granted = true, purchased = !granted,
                      cost = 0, costManual = false } = {}) {
  const it = {
    id, name, type: "talent",
    system: { tier, aptitudes, granted, purchased, cost, costManual },
    updates: [],
    async update(data) { it.updates.push(data); Object.assign(it.system, {}); return data; }
  };
  return it;
}

beforeEach(resetCaptured);

describe("лист навешивает слушатели вкладок", () => {
  it("после activateListeners обработчики есть у всех вынесенных подсистем", () => {
    const handlers = wire(sheetFor({ characteristics: {}, skills: {}, groupSkills: {} }));

    for (const key of [
      ".char-input:change", ".char-improvement-select:change",
      ".skill-rank-select:change", ".grant-toggle[data-talent]:click",  // РАЗВИТИЕ
      ".haem-advance-btn:click", ".haem-toggle-btn:click",              // ГЕМУНКУЛ
      ".elite-pick-btn:click", ".elite-add-btn:click",                  // шапка
      ".technique-btn:click",                                           // БОЙ
      ".weapon-attack-roll:click", ".pain-absorb-btn:click",
      ".apt-char-add-btn:click", ".fatigue-add-btn:click"               // уже вынесенные
    ]) expect(handlers, key).toHaveProperty(key);
  });
});

describe("вкладка РАЗВИТИЕ: характеристики и навыки", () => {

  it("уровень улучшения пишется вместе с накопительной ценой", async () => {
    const sheet = sheetFor({ aptitudes: ["ws", "offence"], characteristics: { ws: {} } });
    const handlers = wire(sheet);

    await handlers[".char-improvement-select:change"](ev({ char: "ws" }, "trained"));

    expect(sheet.actor.updates[0]).toEqual({
      "system.characteristics.ws.improvement": "trained",
      "system.characteristics.ws.cost": 850,                // 100+250+500, Дружественная
      // Цену поставила сама эта ветка — пометка «вписано руками» снимается,
      // иначе строка выпала бы из пересчёта по Склонностям (wdbc-rcr9).
      "system.characteristics.ws.costManual": false
    });
  });

  it("★ фиксирует уровень характеристики как выданный и снимает его цену", async () => {
    const sheet = sheetFor({
      aptitudes: ["ws", "offence"],
      characteristics: { ws: { improvement: "trained", grantedImp: "none", cost: 850 } }
    });
    const handlers = wire(sheet);

    await handlers[".grant-toggle[data-char]:click"](ev({ char: "ws" }));
    expect(sheet.actor.updates[0]).toEqual({
      "system.characteristics.ws.grantedImp": "trained",
      "system.characteristics.ws.cost": 0,
      "system.characteristics.ws.costManual": false
    });

    // Повторное нажатие снимает ★ — за уровень снова платят.
    await handlers[".grant-toggle[data-char]:click"](ev({ char: "ws" }));
    expect(sheet.actor.updates[1]).toEqual({
      "system.characteristics.ws.grantedImp": "none",
      "system.characteristics.ws.cost": 850,
      "system.characteristics.ws.costManual": false
    });
  });

  it("★ без выбранного уровня ничего не пишет, а объясняет порядок", async () => {
    const sheet = sheetFor({ characteristics: { ws: {} }, skills: { medicae: {} } });
    const handlers = wire(sheet);

    await handlers[".grant-toggle[data-char]:click"](ev({ char: "ws" }));
    await handlers[".grant-toggle[data-skill]:click"](ev({ skill: "medicae" }));

    expect(sheet.actor.updates).toEqual([]);
    expect(captured.warnings).toHaveLength(2);
  });

  it("★ у навыка помечает его ранг выданным", async () => {
    const sheet = sheetFor({
      aptitudes: ["int", "knowledge"],
      skills: { medicae: { rank: "knows", cost: 100 } }
    });
    const handlers = wire(sheet);

    await handlers[".grant-toggle[data-skill]:click"](ev({ skill: "medicae" }));

    expect(sheet.actor.updates[0]).toEqual({
      "system.skills.medicae.grantedRank": "knows",
      "system.skills.medicae.cost": 0,
      "system.skills.medicae.costManual": false
    });
  });

  it("★ у таланта возвращает цену по склонностям", async () => {
    const talent = talentItem({ aptitudes: ["ws", "offence"], granted: true });
    const sheet  = sheetFor({ aptitudes: ["ws", "offence"], items: [talent] });
    const handlers = wire(sheet);

    await handlers[".grant-toggle[data-talent]:click"](ev({ talent: "tal-1" }));

    expect(talent.updates[0]).toEqual({
      "system.granted": false, "system.purchased": true,
      "system.costManual": false, "system.cost": 150
    });
  });

  // ★ сама ставит цену — и «снимаю» (по Склонностям), и «ставлю» (0). Оставить
  // при этом взведённым costManual значило бы исключить талант из пересчёта по
  // Склонностям навсегда, причём с числом, которого ГМ руками не вписывал.
  it("★ снимает пометку «цена вручную» в обе стороны", async () => {
    const bought = talentItem({ aptitudes: ["ws", "offence"], granted: true, costManual: true });
    const s1 = sheetFor({ aptitudes: ["ws", "offence"], items: [bought] });
    await wire(s1)[".grant-toggle[data-talent]:click"](ev({ talent: "tal-1" }));
    expect(bought.updates[0]["system.costManual"]).toBe(false);

    const granted = talentItem({ aptitudes: ["ws", "offence"], granted: false,
                                 cost: 150, costManual: true });
    const s2 = sheetFor({ aptitudes: ["ws", "offence"], items: [granted] });
    await wire(s2)[".grant-toggle[data-talent]:click"](ev({ talent: "tal-1" }));
    expect(granted.updates[0]).toEqual({
      "system.granted": true, "system.purchased": false,
      "system.costManual": false, "system.cost": 0
    });
  });

  it("★ у записи Группы Навыков считает цену от её Характеристики", async () => {
    const sheet = sheetFor({
      aptitudes: ["int", "knowledge"],
      groupSkills: { scholasticLore: [{ specialty: "Тактика", rank: "trained", char: "int", cost: 300 }] }
    });
    const handlers = wire(sheet);

    await handlers[".grant-toggle[data-group]:click"](ev({ group: "scholasticLore", index: "0" }));

    expect(sheet.actor.updates[0]).toEqual({
      "system.groupSkills.scholasticLore": [
        { specialty: "Тактика", rank: "trained", char: "int", cost: 0, grantedRank: "trained", costManual: false }
      ]
    });
  });

  it("ранг навыка пишет накопительную цену выше выданного архетипом", async () => {
    const sheet = sheetFor({
      aptitudes: ["int", "knowledge"],
      skills: { medicae: { rank: "knows", grantedRank: "knows", cost: 0 } }
    });
    const handlers = wire(sheet);

    await handlers[".skill-rank-select:change"](ev({ skill: "medicae" }, "trained"));

    expect(sheet.actor.updates[0]).toEqual({
      "system.skills.medicae.rank": "trained",
      "system.skills.medicae.cost": 350,                    // одна ступень: первая выдана
      "system.skills.medicae.costManual": false
    });
  });

  it("поля характеристики и цен пишут число как есть", async () => {
    const sheet = sheetFor({ characteristics: { ws: {} }, skills: { medicae: {} } });
    const handlers = wire(sheet);

    await handlers[".char-input:change"](ev({ char: "ws", field: "base" }, "35"));
    await handlers[".char-cost-input:change"](ev({ char: "ws" }, "500"));
    await handlers[".skill-cost-input:change"](ev({ skill: "medicae" }, "мусор"));

    expect(sheet.actor.updates).toEqual([
      { "system.characteristics.ws.base": 35 },
      // Ввод в поле «Цена» руками взводит costManual (wdbc-rcr9).
      { "system.characteristics.ws.cost": 500, "system.characteristics.ws.costManual": true },
      { "system.skills.medicae.cost": 0, "system.skills.medicae.costManual": true }
    ]);
  });
});

describe("вкладка ГЕМУНКУЛ", () => {

  it("кнопка трейта берёт его и снимает повторным нажатием", async () => {
    const sheet = sheetFor({ haemonculus: { stage: 4, flesh: [] } });
    const handlers = wire(sheet);

    await handlers[".haem-toggle-btn:click"](ev({ kind: "flesh", key: "bite" }));
    expect(sheet.actor.updates[0]).toEqual({ "system.haemonculus.flesh": [{ key: "bite", ranks: 1 }] });

    await handlers[".haem-toggle-btn:click"](ev({ kind: "flesh", key: "bite" }));
    expect(sheet.actor.updates[1]).toEqual({ "system.haemonculus.flesh": [] });
  });

  it("кнопки рейтинга двигают взятый трейт, но не ниже единицы", async () => {
    const sheet = sheetFor({ haemonculus: { stage: 4, flesh: [{ key: "bite", ranks: 1 }] } });
    const handlers = wire(sheet);

    await handlers[".haem-rank-btn:click"](ev({ kind: "flesh", key: "bite", delta: "1" }));
    expect(sheet.actor.system.haemonculus.flesh[0].ranks).toBe(2);

    await handlers[".haem-rank-btn:click"](ev({ kind: "flesh", key: "bite", delta: "-1" }));
    await handlers[".haem-rank-btn:click"](ev({ kind: "flesh", key: "bite", delta: "-1" }));
    expect(sheet.actor.system.haemonculus.flesh[0].ranks).toBe(1);
  });

  it("ступень поднимается после подтверждения и откатывается без него", async () => {
    const sheet = sheetFor({ haemonculus: { stage: 2 } });
    const handlers = wire(sheet);

    await handlers[".haem-advance-btn:click"](ev());
    expect(sheet.actor.system.haemonculus.stage).toBe(3);

    captured.confirmAnswer = false;
    await handlers[".haem-advance-btn:click"](ev());
    expect(sheet.actor.system.haemonculus.stage).toBe(3);   // отказ — ступень на месте

    await handlers[".haem-descend-btn:click"](ev());        // откат без вопросов
    expect(sheet.actor.system.haemonculus.stage).toBe(2);
  });
});

describe("Элитный архетип в шапке", () => {

  it("дополнительные архетипы добавляются, правятся и удаляются", async () => {
    const sheet = sheetFor({ eliteArchetypesExtra: [] });
    const handlers = wire(sheet);

    await handlers[".elite-add-btn:click"](ev());
    expect(sheet.actor.system.eliteArchetypesExtra).toEqual([""]);

    await handlers[".elite-extra-input:change"](ev({ index: "0" }, "Инквизитор"));
    expect(sheet.actor.system.eliteArchetypesExtra).toEqual(["Инквизитор"]);

    await handlers[".elite-extra-remove:click"](ev({ index: "0" }));
    expect(sheet.actor.system.eliteArchetypesExtra).toEqual([]);
  });

  it("пикер записывает выбранный архетип в основное поле", async () => {
    const sheet = sheetFor({ race: "human", eliteArchetype: "" });
    const handlers = wire(sheet);

    handlers[".elite-pick-btn:click"](ev());
    expect(captured.dialog.title).toBe("Элитный архетип");

    const picker = listenerHtml();
    captured.dialog.render(picker);
    await picker.handlers[".ep-item:click"](ev({ name: "Инквизитор" }));

    expect(sheet.actor.updates[0]).toEqual({ "system.eliteArchetype": "Инквизитор" });
  });

  it("подбор по расе: метка книги покрывает субрасы Друкхари", () => {
    const match = (system, entry) => eliteRaceMatch(sheetFor(system).actor, entry);
    const wrack = { race: "drukhari", subrace: "wrack" };

    expect(match(wrack, { race: "Любая" })).toBe(true);
    // Субраса ищется и в поле расы, и в поле субрасы: метка «Друкхари» по книге
    // покрывает Развалин и Мандрагор, как бы они ни были записаны на листе.
    expect(match({ race: "wrack" },   { race: "Друкхари" })).toBe(true);
    expect(match(wrack,               { race: "Развалина" })).toBe(true);
    expect(match(wrack,               { race: "Космодесантник" })).toBe(false);
  });
});

describe("вкладка ЭФФЕКТЫ: Страх, Расстройства, Болезни", () => {

  /** Предмет-строка вкладки: тест смотрит, удалили его или переключили. */
  const rowItem = ({ id = "it-1", type = "disorder", active = false } = {}) => {
    const it = {
      id, type, name: "Строка", system: { active }, updates: [], deleted: false,
      sheet: { render: () => {} },
      async delete() { it.deleted = true; },
      async update(data) { it.updates.push(data); return data; }
    };
    return it;
  };

  it("кнопка Страха открывает свой тест", () => {
    const handlers = wire(sheetFor({ characteristics: { wp: { total: 40 } } }));

    handlers[".fear-roll:click"](ev());

    expect(captured.dialog.title).toBe("😱 Тест Страха");
  });

  it("бросок Порчи идёт как тест Воли", () => {
    const handlers = wire(sheetFor({ characteristics: { wp: { total: 40 } } }));

    handlers[".corruption-roll:click"](ev());

    expect(captured.dialog.window.title).toBe("Проверка: Воля (Порча)");   // DialogV2
  });

  it("строка расстройства удаляется крестиком", async () => {
    const row = rowItem();
    const handlers = wire(sheetFor({ items: [row] }));

    await handlers[".disorder-remove-btn:click"](ev({ itemId: "it-1" }));

    expect(row.deleted).toBe(true);
  });

  it("болезнь заводится, переключается и удаляется", async () => {
    const row = rowItem({ type: "disease" });
    const sheet = sheetFor({ items: [row] });
    const handlers = wire(sheet);

    await handlers[".disease-add-btn:click"](ev());
    expect(captured.created).toEqual([
      { name: "Новая болезнь", type: "disease", system: { diseaseType: "warp" } }
    ]);

    await handlers[".disease-active-toggle:click"](ev({ itemId: "it-1" }));
    expect(row.updates[0]).toEqual({ "system.active": true });

    await handlers[".disease-remove-btn:click"](ev({ itemId: "it-1" }));
    expect(row.deleted).toBe(true);
  });

  // wdbc-dbveg: болезнь действует, только когда включена (isItemActive), поэтому
  // ActiveEffect на самой болезни (самодельная, GM добавил) переключается вместе
  // с кнопкой «Действует»: без пересчёта disabled штраф не включался бы после
  // заражения и висел бы после выключения.
  it("кнопка «Действует» пересчитывает ActiveEffect болезни в обе стороны", async () => {
    const fx = { id: "fx1", disabled: true };
    const row = rowItem({ type: "disease" });
    row.effects = [fx];
    row.effectUpdates = [];
    row.update = async data => { row.updates.push(data); row.system.active = data["system.active"]; };
    row.updateEmbeddedDocuments = async (_t, ups) => { row.effectUpdates.push(ups); for (const u of ups) fx.disabled = u.disabled; };
    const handlers = wire(sheetFor({ items: [row] }));

    await handlers[".disease-active-toggle:click"](ev({ itemId: "it-1" }));
    expect(row.system.active).toBe(true);
    expect(fx.disabled).toBe(false);

    await handlers[".disease-active-toggle:click"](ev({ itemId: "it-1" }));
    expect(row.system.active).toBe(false);
    expect(fx.disabled).toBe(true);
  });
});

// Слоты живут в system.aspirations.slots. Само поле `aspirations` — объект (в
// нём же Фактор Прибыли), и массив, записанный прямо в него, схема отбрасывала:
// выбор Стремления не переживал перерисовку листа.
describe("Стремления (три жёстких слота)", () => {

  it("выбор из списка и «Своё» пишутся в свой слот", async () => {
    const sheet = sheetFor({ aspirations: { slots: [] } });
    const handlers = wire(sheet);

    await handlers[".aspir-select:change"](ev({ index: "1" }, "shame-1"));
    expect(sheet.actor.system.aspirations.slots).toEqual([{ id: "" }, { id: "shame-1" }, { id: "" }]);

    await handlers[".aspir-select:change"](ev({ index: "2" }, "__custom__"));
    expect(sheet.actor.system.aspirations.slots[2]).toEqual({ custom: true, name: "", mods: "", desc: "" });
  });

  it("крестик чистит слот, не сдвигая остальные", async () => {
    const sheet = sheetFor({ aspirations: { slots: [{ id: "pride-1" }, { id: "shame-1" }, { id: "motive-1" }] } });
    const handlers = wire(sheet);

    await handlers[".aspir-remove:click"](ev({ index: "0" }));

    expect(sheet.actor.system.aspirations.slots).toEqual([{ id: "" }, { id: "shame-1" }, { id: "motive-1" }]);
  });

  it("поля своего Стремления дописываются к слоту", async () => {
    const sheet = sheetFor({ aspirations: { slots: [{ custom: true, name: "", mods: "" }] } });
    const handlers = wire(sheet);

    await handlers[".aspir-custom-name, .aspir-custom-mods:change"]({
      preventDefault: () => {}, stopPropagation: () => {},
      currentTarget: { dataset: { index: "0" }, value: "Месть", classList: { contains: () => true } }
    });

    expect(sheet.actor.system.aspirations.slots[0]).toEqual({ custom: true, name: "Месть", mods: "" });
  });

  it("Фактор Прибыли рядом в том же поле не затирается", async () => {
    const sheet = sheetFor({ aspirations: { profitFactor: 45, slots: [] } });
    const handlers = wire(sheet);

    await handlers[".aspir-select:change"](ev({ index: "0" }, "pride-1"));

    expect(sheet.actor.system.aspirations.profitFactor).toBe(45);
  });

  it("«без модификаторов» помечает слот и оставляет запись на месте", async () => {
    const sheet = sheetFor({ aspirations: { slots: [{ id: "pride:1" }, { id: "" }, { id: "" }] } });
    const handlers = wire(sheet);

    await handlers[".aspir-nomods:change"]({
      preventDefault: () => {}, currentTarget: { dataset: { index: "0" }, checked: true }
    });

    expect(sheet.actor.system.aspirations.slots[0]).toEqual({ id: "pride:1", noMods: true });
  });

  it("выбор другой записи в помеченном слоте не снимает пометку, а пустой слот её не несёт", async () => {
    const sheet = sheetFor({ aspirations: { slots: [{ id: "pride:1", noMods: true }, { id: "" }, { id: "" }] } });
    const handlers = wire(sheet);

    await handlers[".aspir-select:change"](ev({ index: "0" }, "pride:2"));
    expect(sheet.actor.system.aspirations.slots[0]).toEqual({ id: "pride:2", noMods: true });

    await handlers[".aspir-select:change"](ev({ index: "0" }, ""));
    expect(sheet.actor.system.aspirations.slots[0]).toEqual({ id: "" });
  });
});

describe("Пути Аэльдари", () => {

  it("Путь добавляется и убирается по индексу", async () => {
    const sheet = sheetFor({ paths: [{ key: "warlock", grade: "novice" }] });
    const handlers = wire(sheet);

    await handlers[".path-add-btn:click"](ev());
    expect(sheet.actor.system.paths).toEqual([
      { key: "warlock", grade: "novice" }, { key: "", grade: "" }
    ]);

    await handlers[".path-remove:click"](ev({ index: "0" }));
    expect(sheet.actor.system.paths).toEqual([{ key: "", grade: "" }]);
  });

  it("смена Пути сбрасывает градацию на первую доступную", async () => {
    const sheet = sheetFor({ paths: [{ key: "", grade: "" }] });
    const handlers = wire(sheet, {
      ".path-sel":   [{ dataset: { index: "0" }, value: "warlock" }],
      ".path-grade": [{ dataset: { index: "0" }, value: "" }]
    });

    await handlers[".path-sel, .path-grade:change"](ev());

    expect(sheet.actor.system.paths).toEqual([{ key: "warlock", grade: "novice" }]);
  });
});

describe("вкладка БОЙ", () => {

  const fighter = (extra = {}) => ({
    characteristics: { ws: { total: 45, bonus: 4 }, bs: { total: 40, bonus: 4 }, s: { total: 40, bonus: 4 } },
    fatigue: { value: 0 },
    ...extra
  });

  // Стойка/База/обычные Приёмы (Взмах, Выпад и т.д.) выбираются теперь прямо
  // в диалоге атаки (test/sheets/attack-dialog.test.mjs) — своих кнопок на
  // вкладке БОЙ у них больше нет. Кнопка .technique-btn осталась только для
  // Состязаний (Повалить/Финт/Давление/Напролом, module/combat/techniques.mjs).
  it("состязательный приём открывает свой диалог", () => {
    const handlers = wire(sheetFor(fighter()));

    handlers[".technique-btn:click"](ev({ technique: "knockdown" }));

    expect(captured.dialog.title).toBe("Повалить");
  });

  it("кнопка атаки у оружия ближнего боя открывает окно сразу", () => {
    const blade = weaponFor({ weaponClass: "melee", equipped: true }, { id: "w-1", name: "Цепной меч" });
    const handlers = wire(sheetFor(fighter({ items: [blade] })));

    handlers[".weapon-attack-roll:click"](ev({ itemId: "w-1" }));

    expect(captured.dialog.window.title).toBe("Атака: Цепной меч");
  });

  it("кнопка лечения открывает диалог Первой Помощи", () => {
    const handlers = wire(sheetFor(fighter({ wounds: { value: 5, max: 12 } })));

    handlers[".wounds-heal-btn:click"](ev());

    expect(captured.dialog.window.title).toBe("Лечение");
  });

  it("Очки Боли впитываются и тратятся в пределах пула", async () => {
    const sheet = sheetFor(fighter({ fate: { value: 0, max: 2 } }));
    const handlers = wire(sheet);

    await handlers[".pain-absorb-btn:click"](ev());
    expect(sheet.actor.system.fate.value).toBe(1);

    await handlers[".pain-spend-btn:click"](ev());
    await handlers[".pain-spend-btn:click"](ev());           // пусто — трата не проходит
    expect(sheet.actor.system.fate.value).toBe(0);
    expect(sheet.actor.updates).toHaveLength(2);
  });
});

describe("Снаряжение: улучшения на носителе", () => {

  /** Улучшение: update пишет по плоскому пути, как настоящий документ, — иначе
   *  синхронизация эффектов читала бы состояние ДО правки. */
  function modItem({ id = "mod-1", disabled = true, ...system } = {}) {
    const it = {
      id, name: "Улучшение", type: "armorMod",
      system: { installedOn: "", active: false, activatable: true, ...system },
      updates: [], effectUpdates: [], effects: { contents: [{ id: "fx-1", disabled }] },
      async update(data) {
        it.updates.push(data);
        for (const [path, value] of Object.entries(data)) applyPath(it, path, value);
        return data;
      },
      async updateEmbeddedDocuments(_type, docs) { it.effectUpdates.push(...docs); return docs; }
    };
    return it;
  }

  it("установка на носителя включает эффекты улучшения", async () => {
    const mod = modItem({ activatable: false });
    const handlers = wire(sheetFor({ items: [mod] }));

    await handlers[".gear-mod-install:change"](ev({ itemId: "mod-1" }, "host-1"));

    expect(mod.system.installedOn).toBe("host-1");
    expect(mod.effectUpdates).toEqual([{ _id: "fx-1", disabled: false }]);
  });

  it("снятие с носителя гасит и включаемую систему, и её эффекты", async () => {
    const mod = modItem({ installedOn: "host-1", active: true, disabled: false });
    const handlers = wire(sheetFor({ items: [mod] }));

    await handlers[".gear-mod-uninstall:click"](ev({ itemId: "mod-1" }));

    expect(mod.updates[0]).toEqual({ "system.installedOn": "", "system.active": false });
    expect(mod.effectUpdates).toEqual([{ _id: "fx-1", disabled: true }]);
  });

  it("ВКЛ/выкл включаемой системы переключает её эффекты", async () => {
    const mod = modItem({ installedOn: "host-1" });
    const handlers = wire(sheetFor({ items: [mod] }));

    await handlers[".armormod-active-toggle:click"](ev({ itemId: "mod-1" }));

    expect(mod.system.active).toBe(true);
    expect(mod.effectUpdates).toEqual([{ _id: "fx-1", disabled: false }]);
  });

  it("цена психосилы и техночуда пишется числом", async () => {
    const power = {
      id: "psy-1", type: "psychicPower", name: "Сила", system: { cost: 0 }, updates: [],
      async update(data) { power.updates.push(data); return data; }
    };
    const handlers = wire(sheetFor({ items: [power] }));

    await handlers[".psy-cost-input, .tech-cost-input:change"](ev({ itemId: "psy-1" }, "400"));

    expect(power.updates[0]).toEqual({ "system.cost": 400 });
  });

  describe("возврат книжной цены психосилы/техночуда из компендиума (wdbc-2b61)", () => {
    const realPacks = globalThis.game.packs;
    afterEach(() => { globalThis.game.packs = realPacks; });

    const stubPack = (key, docs) => {
      globalThis.game.packs = { get: k => (k === key ? { getDocuments: async () => docs } : null) };
    };

    it("психосила: цена берётся из warhammer-dbc.psychic-powers по имени", async () => {
      const power = {
        id: "psy-1", type: "psychicPower", name: "Сила", system: { cost: 999 }, updates: [],
        async update(data) { power.updates.push(data); return data; }
      };
      stubPack("warhammer-dbc.psychic-powers", [{ uuid: "u1", name: "Сила", system: { cost: 300 } }]);
      const handlers = wire(sheetFor({ items: [power] }));

      await handlers[".psy-cost-reset, .tech-cost-reset:click"](ev({ itemId: "psy-1" }));

      expect(power.updates[0]).toEqual({ "system.cost": 300 });
    });

    it("техночудо: цена берётся из warhammer-dbc.tech-powers, а не из psychic-powers", async () => {
      const power = {
        id: "tech-1", type: "techPower", name: "Чудо", system: { cost: 999 }, updates: [],
        async update(data) { power.updates.push(data); return data; }
      };
      stubPack("warhammer-dbc.tech-powers", [{ uuid: "u2", name: "Чудо", system: { cost: 500 } }]);
      const handlers = wire(sheetFor({ items: [power] }));

      await handlers[".psy-cost-reset, .tech-cost-reset:click"](ev({ itemId: "tech-1" }));

      expect(power.updates[0]).toEqual({ "system.cost": 500 });
    });

    it("источник не найден в компендиуме — предупреждение, цена не трогается", async () => {
      const power = {
        id: "psy-1", type: "psychicPower", name: "Неизвестная", system: { cost: 42 }, updates: [],
        async update(data) { power.updates.push(data); return data; }
      };
      stubPack("warhammer-dbc.psychic-powers", []);
      const handlers = wire(sheetFor({ items: [power] }));

      await handlers[".psy-cost-reset, .tech-cost-reset:click"](ev({ itemId: "psy-1" }));

      expect(power.updates).toEqual([]);
      expect(captured.warnings.some(w => w.includes("Неизвестная"))).toBe(true);
    });
  });
});

describe("Одержимость: Проявление", () => {

  const possessed = () => ({
    possession: { demon: "katart", manifested: false }, corruption: { value: 30 }
  });

  it("Провал теста Cor+20 добавляет Порчу, но форму всё равно включает", async () => {
    const sheet = sheetFor(possessed());
    const handlers = wire(sheet);
    captured.nextRoll = 90;                                  // 90 > 30+20 — Провал

    await handlers[".poss-manifest-btn:click"](ev());

    expect(sheet.actor.system.possession.manifested).toBe(true);
    expect(sheet.actor.system.corruption.value).toBe(31);
    expect(captured.chat.at(-1).flavor).toContain("Провал");
  });

  it("успех Порчу не трогает, а заключение демона не бросает тест", async () => {
    const sheet = sheetFor(possessed());
    const handlers = wire(sheet);
    captured.nextRoll = 40;                                  // 40 ≤ 50 — Успех

    await handlers[".poss-manifest-btn:click"](ev());
    expect(sheet.actor.system.corruption.value).toBe(30);

    await handlers[".poss-manifest-btn:click"](ev());        // обратно в смертную форму
    expect(sheet.actor.system.possession.manifested).toBe(false);
    expect(captured.chat.at(-1).content).toContain("смертная форма");
  });
});

// Кнопки геносемени/Иннари/Арлекина/легиона перевезены с jQuery-обвязки
// activateRaceListeners на действия ApplicationV2 (wdbc-n1k): в разметке у
// них теперь [data-action], а не отдельный addEventListener в _onRender,
// поэтому wire()/listenerHtml тут ни при чём — действие достаточно вызвать
// напрямую из карты static DEFAULT_OPTIONS.actions с this = лист.
describe("Применение расы, Прошлого и легиона", () => {

  const traitNames = () => captured.created.filter(d => d.type === "trait").map(d => d.name);
  const actions = WarhammerCharacterSheet.DEFAULT_OPTIONS.actions;

  // Кнопка Геносемени (geneApply) снята по просьбе пользователя — стартовые
  // таланты расы для существующих персонажей теперь выдаёт «Применить расу»
  // (raceApply) по константам расы. splitTopLevel обязан разобрать
  // «Resistance (Cold, Heat, Poisons)», не развалив её по запятым в скобках.
  it("«Применить расу» выдаёт и стартовые таланты расы", async () => {
    const sheet = sheetFor({ characteristics: {}, race: "astartes" });

    await actions.raceApply.call(sheet, ev());

    const talentNames = captured.created.filter(d => d.type === "talent").map(d => d.name);
    expect(talentNames).toContain("Resistance (Cold, Heat, Poisons)");
    expect(talentNames.length).toBe(9);   // 9 стартовых талантов Астартес в константах
  });

  it("Иннари получает Черты Иннари поверх бонусов Прошлого", async () => {
    const sheet = sheetFor({ characteristics: {}, ynnariPast: "aeldari" });

    await actions.ynnariApply.call(sheet, ev());

    expect(traitNames().length).toBeGreaterThan(0);
  });

  // Слушатель ".race-select" (обнуление субрасы при смене расы) ушёл вместе с
  // activateRaceListeners и пока не восстановлен: селект в шапке до задачи со
  // слотами пишет ключ напрямую атрибутом name, без применения (wdbc-n1k).
});

// wdbc-ycgk (полный редизайн вкладки ТЕЛО): субвкладки Плоть/Разум/Скверна —
// тот же приём window-состояния, что и onPanelCollapse (this._bodySubtab, не
// actor.update), проверяется отдельно от _onRender-обвязки: настоящий DOM
// нужен здесь (querySelectorAll/classList), а не listenerHtml-заглушка
// (та отдаёт для незаявленных селекторов узел без classList — см. защитный
// `?.` в самом onBodySubtab, добавленный именно из-за этого).
describe("onBodySubtab (wdbc-ycgk): переключение субвкладок ТЕЛА", () => {
  function fakeTab(subtab) {
    const classes = new Set(subtab === "flesh" ? ["bc-subtab", "active"] : ["bc-subtab"]);
    return {
      dataset: { subtab },
      classList: { toggle: (cls, on) => { on ? classes.add(cls) : classes.delete(cls); }, contains: cls => classes.has(cls) }
    };
  }
  function fakePanel(name) {
    const classes = new Set(name === "flesh" ? ["bc-subpanel", "active"] : ["bc-subpanel"]);
    return {
      dataset: { subpanel: name },
      classList: { toggle: (cls, on) => { on ? classes.add(cls) : classes.delete(cls); }, contains: cls => classes.has(cls) }
    };
  }

  function fakeCogitator() {
    const tabs = { flesh: fakeTab("flesh"), mind: fakeTab("mind"), corruption: fakeTab("corruption") };
    const panels = { flesh: fakePanel("flesh"), mind: fakePanel("mind"), corruption: fakePanel("corruption") };
    return {
      tabs, panels,
      querySelectorAll(sel) {
        if (sel === ".bc-subtab") return Object.values(tabs);
        if (sel === ".bc-subpanel") return Object.values(panels);
        return [];
      }
    };
  }

  it("клик по субвкладке переключает active на ней и на её субпанели, снимает с остальных", () => {
    const cog = fakeCogitator();
    const clickedTab = cog.tabs.mind;
    clickedTab.closest = () => cog; // target.closest(".body-cogitator")
    const sheet = { _bodySubtab: "flesh" };

    onBodySubtab.call(sheet, {}, clickedTab);

    expect(sheet._bodySubtab).toBe("mind");
    expect(cog.tabs.flesh.classList.contains("active")).toBe(false);
    expect(cog.tabs.mind.classList.contains("active")).toBe(true);
    expect(cog.tabs.corruption.classList.contains("active")).toBe(false);
    expect(cog.panels.flesh.classList.contains("active")).toBe(false);
    expect(cog.panels.mind.classList.contains("active")).toBe(true);
    expect(cog.panels.corruption.classList.contains("active")).toBe(false);
  });

  it("без data-subtab на цели (не та кнопка) — ничего не делает", () => {
    const sheet = { _bodySubtab: "flesh" };
    onBodySubtab.call(sheet, {}, { dataset: {}, closest: () => null });
    expect(sheet._bodySubtab).toBe("flesh");
  });
});
