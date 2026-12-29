// test/apps/effects.test.mjs
//
// isItemActive решает, действуют ли эффекты предмета: именно им выставляется
// `disabled` при переносе механики (migrations/item-effects.mjs) и при каждой
// смене состояния (syncItemEffectsDisabled). У модификаций к «установлен и
// включён» добавляется надетость носителя: старый расчёт модификаций брони
// смотрел на неё (getInstalledArmorMods в combat/armor-mods.mjs), и механика,
// уехавшая в ActiveEffect, обязана считать так же — иначе Керамит из рюкзака
// даёт AP наравне с надетым.

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import fs   from "node:fs";
import path from "node:path";
import { isItemActive, createBlankEffect, gearRequiresWearing,
         syncOrphanedModEffects, syncEffectsOnStateChange } from "../../module/apps/effects.mjs";

const MODULE = path.resolve(import.meta.dirname, "../../module");

/** Актор с предметами: модификации нужен доступ к носителю через parent. */
function actorWith(...items) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const actor = { items: list };
  for (const item of list) item.parent = actor;
  return actor;
}

const armor = (id, equipped) => ({ id, type: "armor", system: { equipped } });
const mod   = (installedOn, extra = {}) =>
  ({ id: "mod", type: "armorMod", system: { installedOn, ...extra } });

describe("isItemActive: модификация и её носитель", () => {
  it("установлена на надетую броню — активна", () => {
    const m = mod("armor-1");
    actorWith(armor("armor-1", true), m);

    expect(isItemActive(m)).toBe(true);
  });

  it("носитель снят — неактивна", () => {
    const m = mod("armor-1");
    actorWith(armor("armor-1", false), m);

    expect(isItemActive(m)).toBe(false);
  });

  it("включаемая система на надетой броне без включения неактивна", () => {
    const m = mod("armor-1", { activatable: true, active: false });
    actorWith(armor("armor-1", true), m);

    expect(isItemActive(m)).toBe(false);
  });

  it("не установлена — неактивна", () => {
    expect(isItemActive(mod(""))).toBe(false);
  });

  it("предмет вне актора (компендиум, боковая панель) — судим по своим полям", () => {
    expect(isItemActive(mod("armor-1"))).toBe(true);
  });

  it("носитель удалён с актора — модификация осиротела и больше не действует (wdbc-z6em)", () => {
    // Тот же случай, что уже верно считает module/rules/character.mjs:205:
    // ссылка на носителя есть, а носителя на акторе нет. Оружия/брони, в
    // которую мод был вставлен, больше не существует — её улучшение обязано
    // выключиться вместе с ней, а не остаться висеть на персонаже.
    const m = mod("armor-1");
    actorWith(m);   // брони armor-1 на акторе нет: её удалили

    expect(isItemActive(m)).toBe(false);
  });

  it("включаемый мод-сирота не оживает от своего тумблера", () => {
    const m = mod("wpn-1", { activatable: true, active: true });
    m.type = "weaponMod";
    actorWith(m);

    expect(isItemActive(m)).toBe(false);
  });
});

const weapon = (id, equipped) => ({ id, type: "weapon", system: { equipped } });
const holder = (id, installedOn, slots = 3) =>
  ({ id, type: "armorMod", system: { installedOn, runicWeaveSlots: slots } });
const weave = (id, extra = {}) => ({ id, type: "runicWeave", system: { installedOnType: "carrier", ...extra } });

describe("isItemActive: Руническая Вязь", () => {
  it("не установлена — неактивна", () => {
    expect(isItemActive(weave("w"))).toBe(false);
  });

  it("установлена на снятую броню — неактивна", () => {
    const w = weave("w", { installedOn: "armor-1" });
    actorWith(armor("armor-1", false), w);
    expect(isItemActive(w)).toBe(false);
  });

  it("единственная вязь на надетой броне — активна", () => {
    const w = weave("w", { installedOn: "armor-1" });
    actorWith(armor("armor-1", true), w);
    expect(isItemActive(w)).toBe(true);
  });

  it("на надетом оружии — активна", () => {
    const w = weave("w", { installedOn: "wpn-1" });
    actorWith(weapon("wpn-1", true), w);
    expect(isItemActive(w)).toBe(true);
  });

  it("две вязи на одной броне — активна только ближайшая к телу (изнутри)", () => {
    const outer = weave("outer", { installedOn: "armor-1", wornPosition: "outer" });
    const inner = weave("inner", { installedOn: "armor-1", wornPosition: "inner" });
    actorWith(armor("armor-1", true), outer, inner);
    expect(isItemActive(inner)).toBe(true);
    expect(isItemActive(outer)).toBe(false);
  });

  // core-9 п.1.1 (стр. 433): «вязи снаружи брони повреждаются, если броня получает
  // эффекты, снижающие её AP, но ремонт брони, снимающий эти эффекты, восстанавливает
  // и целостность вязи» — живой запрос по system.armorCorrosion актора.
  it("внешняя вязь на броне, потерявшей AP в своей локации, — повреждена и не действует", () => {
    const outer = weave("outer", { installedOn: "armor-1", wornPosition: "outer" });
    const a = armor("armor-1", true); a.system.body = 6;
    const act = actorWith(a, outer);
    act.system = { armorCorrosion: { body: 2 } };
    expect(isItemActive(outer)).toBe(false);
    act.system.armorCorrosion.body = 0;   // ремонт
    expect(isItemActive(outer)).toBe(true);
  });

  it("потеря AP в локации, которую броня не закрывает, внешнюю вязь не трогает", () => {
    const outer = weave("outer", { installedOn: "armor-1", wornPosition: "outer" });
    const a = armor("armor-1", true); a.system.head = 4;
    const act = actorWith(a, outer);
    act.system = { armorCorrosion: { leftLeg: 3 } };
    expect(isItemActive(outer)).toBe(true);
  });

  it("внутренняя вязь от потери AP не повреждается", () => {
    const inner = weave("inner", { installedOn: "armor-1", wornPosition: "inner" });
    const a = armor("armor-1", true); a.system.body = 6;
    const act = actorWith(a, inner);
    act.system = { armorCorrosion: { body: 2 } };
    expect(isItemActive(inner)).toBe(true);
  });

  it("держатель (Загадка Маата) — активность решает ручной тумблер, не положение", () => {
    const h = holder("holder", "armor-1");
    const on  = weave("on",  { installedOn: "holder", active: true });
    const off = weave("off", { installedOn: "holder", active: false });
    actorWith(armor("armor-1", true), h, on, off);
    expect(isItemActive(on)).toBe(true);
    expect(isItemActive(off)).toBe(false);
  });

  it("держатель установлен, но носитель держателя снят — неактивна", () => {
    const h = holder("holder", "armor-1");
    const on = weave("on", { installedOn: "holder", active: true });
    actorWith(armor("armor-1", false), h, on);
    expect(isItemActive(on)).toBe(false);
  });

  it("installedOnType:vehicle — активна самим фактом владения, без носителя", () => {
    const w = weave("w", { installedOnType: "vehicle" });
    actorWith(w);
    expect(isItemActive(w)).toBe(true);
  });

  it("installedOnType:region — активна всегда (живой пересчёт снаружи, см. runic-weave-zone.mjs)", () => {
    const w = weave("w", { installedOnType: "region", installedOn: "" });
    expect(isItemActive(w)).toBe(true);
  });
});

const tech = (extra = {}) => ({ type: "techPower", system: { miracleType: "imperative", sustained: false, compiled: false, extraTypes: [], ...extra } });

describe("isItemActive: Техночудо (wdbc-yu32)", () => {
  it("Процесс (sustained) — активно независимо от типа чуда", () => {
    expect(isItemActive(tech({ sustained: true }))).toBe(true);
  });

  it("Пассивное — активно всегда", () => {
    expect(isItemActive(tech({ miracleType: "passive", sustained: false }))).toBe(true);
  });

  it("Императив/Компенсатор/Манипула/Анима/Доктрина без Процесса — неактивно (не про удерживаемое состояние источника, см. разбор в тикете)", () => {
    for (const miracleType of ["imperative", "compensator", "manipula", "anima", "doctrine"]) {
      expect(isItemActive(tech({ miracleType }))).toBe(false);
    }
  });

  it("Славословие без компиляции — неактивно", () => {
    expect(isItemActive(tech({ miracleType: "slavoslovie", compiled: false }))).toBe(false);
  });

  it("Славословие скомпилировано — активно (книга: держится как Процесс, пока не использовано)", () => {
    expect(isItemActive(tech({ miracleType: "slavoslovie", compiled: true }))).toBe(true);
  });

  it("Славословие как дополнительный тип (extraTypes) — тоже учитывается", () => {
    const item = tech({ miracleType: "imperative", extraTypes: [{ type: "slavoslovie", x: 1 }], compiled: true });
    expect(isItemActive(item)).toBe(true);
  });
});

// wdbc-egll: у подавляющего большинства Мутаций/Даров своего «активна ли»
// нет вовсе (эффект действует, пока предмет на акторе) — activatable:true
// включает его именно для тех немногих, где книга сама говорит «до конца
// боя/сцены» (Живое Оружие и подобные).
describe("isItemActive: Мутация/Дар с activatable", () => {
  const mut = (extra = {}) => ({ id: "m", type: "mutation", system: { ...extra } });

  it("activatable не заведён — активна всегда, как Талант/Черта", () => {
    expect(isItemActive(mut())).toBe(true);
  });

  it("activatable:true, active:false — не активна", () => {
    expect(isItemActive(mut({ activatable: true, active: false }))).toBe(false);
  });

  it("activatable:true, active:true — активна", () => {
    expect(isItemActive(mut({ activatable: true, active: true }))).toBe(true);
  });
});

// Мутация/Дар подавлена Чистой Формой (rules/mutation-suppression.mjs, wdbc-1rno).
describe("isItemActive: Мутация/Дар (подавление Чистой Формой)", () => {
  const mutation = (suppressed) => ({
    id: "m1", type: "mutation", system: {},
    getFlag: (scope, key) => (scope === "warhammer-dbc" && key === "suppressed") ? suppressed : undefined
  });

  it("флаг suppressed не выставлен — активна", () => {
    expect(isItemActive(mutation(undefined))).toBe(true);
  });

  it("suppressed:false — активна", () => {
    expect(isItemActive(mutation(false))).toBe(true);
  });

  it("suppressed:true — не активна", () => {
    expect(isItemActive(mutation(true))).toBe(false);
  });
});

// У ActiveEffect картинка называется img: поле icon Foundry объединила с ним в
// v12, и схема v13+ чужое имя молча отбрасывает — эффект получает умолчание
// ядра icons/svg/aura.svg. Видно по packs-src: у всех созданных миграцией
// эффектов стоит именно оно.
describe("isItemActive: снаряжение и признак «надето» (wdbc-9h7g)", () => {
  // До wdbc-9h7g снаряжение попадало в default «активен всегда»: противогаз
  // защищал от газа, лёжа в рюкзаке. Теперь носимая вещь (у которой книга
  // сказала, КУДА она надевается — заполнено system.worn) работает только
  // надетой, а ненадеваемая (хим-лаборатория) — как раньше.
  const gear = (system) => ({ id: "g", type: "gear", system });

  it("носимое и надетое — активно", () => {
    expect(isItemActive(gear({ worn: "Голова (И)", equipped: true }))).toBe(true);
  });

  it("носимое, но не надетое — неактивно (противогаз в рюкзаке не защищает)", () => {
    expect(isItemActive(gear({ worn: "Голова (И)", equipped: false }))).toBe(false);
  });

  it("ненадеваемое снаряжение работает как раньше, без тумблера", () => {
    expect(isItemActive(gear({ worn: "", equipped: false }))).toBe(true);
    expect(isItemActive(gear({ equipped: false }))).toBe(true);
  });

  it("пробелы в «Носится» за пометку не считаются", () => {
    expect(isItemActive(gear({ worn: "   ", equipped: false }))).toBe(true);
  });

  it("gearRequiresWearing отвечает на тот же вопрос отдельно", () => {
    expect(gearRequiresWearing({ worn: "Кисть" })).toBe(true);
    expect(gearRequiresWearing({ worn: "" })).toBe(false);
    expect(gearRequiresWearing(undefined)).toBe(false);
  });
});

// wdbc-x1nz.2 (аудит инструментов/снаряжения): Мучитель — бонус должен
// требовать явного включения (полудействие поддержания книга не считает, но
// хотя бы «включил ли вообще» тумблер проверяет), независимо от ношения.
describe("isItemActive: gear — включаемое (wdbc-x1nz.2, Мучитель)", () => {
  const gear = (system) => ({ id: "g", type: "gear", system });

  it("включаемое, не включено — неактивно, даже без требования ношения", () => {
    expect(isItemActive(gear({ worn: "", activatable: true, active: false }))).toBe(false);
  });

  it("включаемое и включено — активно", () => {
    expect(isItemActive(gear({ worn: "", activatable: true, active: true }))).toBe(true);
  });

  it("не включаемое (activatable:false) — как раньше, активно по факту владения", () => {
    expect(isItemActive(gear({ worn: "", activatable: false, active: false }))).toBe(true);
  });

  it("носимое И включаемое — нужны оба условия", () => {
    expect(isItemActive(gear({ worn: "Кисть", equipped: true, activatable: true, active: false }))).toBe(false);
    expect(isItemActive(gear({ worn: "Кисть", equipped: false, activatable: true, active: true }))).toBe(false);
    expect(isItemActive(gear({ worn: "Кисть", equipped: true, activatable: true, active: true }))).toBe(true);
  });
});

// wdbc-x1nz.2: tool не имел вовсе «активен ли» — любой инструмент в инвентаре
// давал свою механику Конструктора, даже лежащий в рюкзаке (найдено на
// Ауспексе). Не включаемый инструмент по-прежнему активен по факту владения —
// баг был не в этом, а в отсутствии способа СДЕЛАТЬ инструмент отключаемым.
describe("isItemActive: tool (wdbc-x1nz.2)", () => {
  const tool = (system) => ({ id: "t", type: "tool", system });

  it("не включаемый — активен всегда, как раньше", () => {
    expect(isItemActive(tool({}))).toBe(true);
    expect(isItemActive(tool({ activatable: false }))).toBe(true);
  });

  it("включаемый, не включён — неактивен", () => {
    expect(isItemActive(tool({ activatable: true, active: false }))).toBe(false);
  });

  it("включаемый и включён — активен", () => {
    expect(isItemActive(tool({ activatable: true, active: true }))).toBe(true);
  });
});

describe("картинка создаваемого эффекта", () => {
  it("createBlankEffect берёт картинку предмета", async () => {
    const created = [];
    const item = {
      img: "systems/warhammer-dbc/assets/item-icons/talent.svg",
      createEmbeddedDocuments: async (_type, docs) => {
        created.push(...docs);
        return docs.map(() => ({ sheet: { render: () => {} } }));
      }
    };

    await createBlankEffect(item);

    expect(created[0].img).toBe(item.img);
    expect(created[0].icon).toBeUndefined();
  });

  it("ни одна точка создания эффекта не передаёт icon", () => {
    // Точек семь и правка в них одинаковая — проверка ловит и восьмую, которую
    // напишут по образцу соседней (wdbc-s94).
    const offenders = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { walk(full); continue; }
        if (!entry.name.endsWith(".mjs")) continue;
        const src = fs.readFileSync(full, "utf8");
        for (const call of src.matchAll(/createEmbeddedDocuments\("ActiveEffect",[^;]*?icon:/gs))
          offenders.push(`${path.relative(MODULE, full)}: ${call[0].split("\n").at(-1).trim()}`);
      }
    };
    walk(MODULE);
    expect(offenders).toEqual([]);
  });
});


// ── wdbc-z6em, вторая половина: сквозной путь «удалили носитель» ────────────
//
// Живая проверка 06.09.2026 показала, что одного верного предиката мало:
// isItemActive возвращала false для мода-сироты, но СОХРАНЁННЫЙ флаг
// ActiveEffect.disabled сам не пересчитывается — update пришёл не моду, а
// удалённому носителю. В игре бонус Керамита продолжал висеть на персонаже
// после удаления брони, хотя юнит-тест предиката был зелёный. Отсюда правило:
// у каждой такой починки должен быть тест НА ПУТЬ, а не только на предикат.

describe("syncOrphanedModEffects: эффекты гаснут вместе с удалённым носителем", () => {
  /** Модификация с одним включённым эффектом и учётом вызовов обновления. */
  function modWithEffect({ id = "mod", installedOn = "armor-1", disabled = false } = {}) {
    const calls = [];
    const m = {
      id, type: "armorMod", system: { installedOn },
      effects: { contents: [{ id: "fx1", disabled }] },
      updateEmbeddedDocuments: async (type, updates) => { calls.push({ type, updates }); }
    };
    return { m, calls };
  }

  it("носителя больше нет — эффект мода выключается", async () => {
    const { m, calls } = modWithEffect();
    const actor = actorWith(m);   // брони armor-1 на акторе уже нет

    await syncOrphanedModEffects(actor, "armor-1");
    expect(calls).toHaveLength(1);
    expect(calls[0].updates).toEqual([{ _id: "fx1", disabled: true }]);
  });

  it("модификации ДРУГОГО носителя не трогаются", async () => {
    const { m, calls } = modWithEffect({ id: "other", installedOn: "armor-2" });
    const actor = actorWith(m);

    await syncOrphanedModEffects(actor, "armor-1");
    expect(calls).toEqual([]);
  });

  it("эффект уже выключен — лишнего обновления не шлём", async () => {
    const { m, calls } = modWithEffect({ disabled: true });
    const actor = actorWith(m);

    await syncOrphanedModEffects(actor, "armor-1");
    expect(calls).toEqual([]);
  });

  it("носитель на месте и надет (сняли не его) — эффект остаётся включённым", async () => {
    const { m, calls } = modWithEffect();
    const actor = actorWith(armor("armor-1", true), m);

    await syncOrphanedModEffects(actor, "armor-1");
    expect(calls).toEqual([]);
  });
});

// QA 28.12 (Магнетические Подошвы): выключатель мода на листе ПРЕДМЕТА и снятие
// брони не кнопкой листа меняли поле, но disabled эффекта оставался прежним —
// −10 A «залипал». Тот же тест на путь: хук updateItem зовёт эту функцию.
describe("syncEffectsOnStateChange: включение/надетость меняют эффекты следом", () => {
  function fxItem(base, disabled) {
    const calls = [];
    return { item: { ...base, effects: { contents: [{ id: "fx1", disabled }] },
      updateEmbeddedDocuments: async (type, updates) => { calls.push(updates); } }, calls };
  }

  it("включили мод на листе предмета — эффект мода включается", async () => {
    const { item: m, calls } = fxItem(mod("armor-1", { activatable: true, active: true }), true);
    actorWith(armor("armor-1", true), m);
    await syncEffectsOnStateChange(m, { system: { active: true } });
    expect(calls).toEqual([[{ _id: "fx1", disabled: false }]]);
  });

  it("выключили мод — эффект гаснет", async () => {
    const { item: m, calls } = fxItem(mod("armor-1", { activatable: true, active: false }), false);
    actorWith(armor("armor-1", true), m);
    await syncEffectsOnStateChange(m, { system: { active: false } });
    expect(calls).toEqual([[{ _id: "fx1", disabled: true }]]);
  });

  it("сняли броню — гаснут эффекты её модов", async () => {
    const { item: m, calls } = fxItem(mod("armor-1", { activatable: true, active: true }), false);
    const a = armor("armor-1", false);
    actorWith(a, m);
    await syncEffectsOnStateChange(a, { system: { equipped: false } });
    expect(calls).toEqual([[{ _id: "fx1", disabled: true }]]);
  });

  it("правка не о состоянии (имя, вес) — ничего не трогаем", async () => {
    const { item: m, calls } = fxItem(mod("armor-1", { activatable: true, active: false }), false);
    actorWith(armor("armor-1", true), m);
    await syncEffectsOnStateChange(m, { name: "x", system: { weight: 2 } });
    expect(calls).toEqual([]);
  });
});
