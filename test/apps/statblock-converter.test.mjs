// Конвертер «текст → профиль врага»: разбор мини-языка Книги Жертв и сборка
// данных актёра. Без Foundry: компендиум подставляется списком.
import { describe, it, expect, vi } from "vitest";
import { parseStatblocks, parseDamage, parseArmour, splitOutsideParens, canCreate } from "../../module/apps/statblock/parse.mjs";
import { makeIndex, pickEntry, suggestEntry, subtractFlat, buildActorPlan } from "../../module/apps/statblock/build.mjs";
import { actorToStatblock, noteParagraphs, EXPORT_TYPES } from "../../module/apps/statblock/export.mjs";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { esc } from "../../module/helpers/utils.mjs";
import { readToggleGroup, childrenOf, isToggleOn } from "../../module/rules/toggle-abilities.mjs";

const BOSS = `@0
n Босс-ноб | 27
c 60 30 60 70 60 40 50 70 40 –
ap 5
s Athletics +20; Awareness +10; Command ==+30==; Dodge +0; Parry +20
t Crushing Blow; Iron Jaws
r Dead 'Ard, Waaagh!, Unnatural S (2)
x Dead 'Ard / Крепкий: в начале своего Хода тест T+0.
x Waaagh! / ВААААГХ!: раз в раунд за Реакцию тест Command+0.
x Кровожадность: просто текст правила.
m Choppa / Рубило | Хв: 1р | Топор | 0-1 | ==1d10+8 R== | ==2== | ==Tearing== | ==–1==
e грубая броня, горсть орочьих зубов.
`;

function fakeLookup(entries) {
  const index = makeIndex(entries);
  return {
    async find(kind, name, opt) {
      const e = pickEntry(index, kind, name, opt);
      return e ? { name: e.name, type: kind, system: e.hasRating ? { rating: 0 } : {} } : null;
    },
    suggest: (kind, name) => suggestEntry(index, kind, name)
  };
}

const COMPENDIUM = [
  { kind: "talent", id: "a", pack: "talents", name: "Crushing Blow / Сокрушительный Удар", hasRating: false },
  { kind: "talent", id: "b", pack: "talents", name: "Iron Jaw / Стальная Челюсть", hasRating: false },
  { kind: "trait", id: "c", pack: "traits", name: "Unnatural Strength / Неестественная Сила (X)", hasRating: true },
  { kind: "weapon", id: "d", pack: "weapons", name: "Shoota / Шута", hasRating: false }
];

describe("разбор текста профиля", () => {
  it("Босс-ноб: имя, Раны, Характеристики, навыки, броня, оружие", () => {
    const [p] = parseStatblocks(BOSS);
    expect(p.name).toBe("Босс-ноб");
    expect(p.wounds).toBe(27);
    expect(p.chars).toMatchObject({ ws: 60, bs: 30, s: 60, t: 70, fel: 40 });
    expect(p.chars.inf ?? null).toBe(null);
    expect(p.skills.find(s => s.key === "command")).toMatchObject({ rank: "expert" });
    expect(p.skills.find(s => s.key === "dodge")).toMatchObject({ rank: "knows" });
    expect(p.armour.zones.body).toBe(5);
    expect(p.weapons[0]).toMatchObject({ kind: "melee", damage: "1d10+8", damageType: "rending", pen: 2, balance: -1 });
    expect(p.rules.map(r => r.name)).toContain("Кровожадность");
    expect(canCreate(p)).toBe(true);
  });

  it("два профиля в одном тексте; без Ран — ошибка и создавать нельзя", () => {
    const list = parseStatblocks("n Первый | 10\nc 30 30 30 30 30 30 30 30 30 –\n\nn Второй\nc 30 30 30 30 30 30 30 30 30 –\n");
    expect(list.map(p => p.name)).toEqual(["Первый", "Второй"]);
    expect(canCreate(list[0])).toBe(true);
    expect(canCreate(list[1])).toBe(false);
  });

  it("мелочи: урон-прочерк, броня «нет», точка с запятой в скобках", () => {
    expect(parseDamage("–").formula).toBe("0");
    expect(parseArmour("нет")?.zones ?? null).toBe(null);
    expect(splitOutsideParens("Lore (Chaos; Xenos); Dodge", ";").map(s => s.trim())).toEqual(["Lore (Chaos; Xenos)", "Dodge"]);
  });
});

describe("сборка актёра", () => {
  it("Таланты и Черты из компендиума, недостающее — новыми предметами", async () => {
    const [p] = parseStatblocks(BOSS);
    const { actor, items, report } = await buildActorPlan(p, fakeLookup(COMPENDIUM));
    expect(actor).toMatchObject({ name: "Босс-ноб", type: "character" });
    expect(actor.system.characteristics.s.base).toBe(60);
    expect(actor.system.wounds).toEqual({ value: 27, max: 27 });
    expect(actor.system.skills.parry.rank).toBe("veteran");

    const crushing = items.find(i => i.name.startsWith("Crushing Blow"));
    expect(crushing.system).toMatchObject({ granted: true, purchased: false, cost: 0 });
    // «Iron Jaws» нет — пустой Талант и подсказка ближайшего имени.
    expect(report.created.find(c => c.name === "Iron Jaws").suggest).toMatch(/^Iron Jaw/);
    // Unnatural S (2) → «Unnatural Strength (X)» с рейтингом.
    expect(items.find(i => i.name.startsWith("Unnatural Strength")).system.rating).toBe(2);
    // Dead 'Ard нет в компендиуме — Черта с текстом строки x.
    expect(items.find(i => i.name === "Dead 'Ard / Крепкий").system.benefit).toMatch(/тест T\+0/);
    // Правило x без строки r — тоже Черта с текстом.
    expect(items.find(i => i.name === "Кровожадность").type).toBe("trait");
  });

  it("урон рукопашного оружия из строки — без бонуса Силы (с Unnatural S)", async () => {
    const [p] = parseStatblocks(BOSS);
    const { items, report } = await buildActorPlan(p, fakeLookup(COMPENDIUM));
    const choppa = items.find(i => i.type === "weapon");
    // S 60 → S.b 6, Unnatural S (2) → 8: 1d10+8 − 8.
    expect(choppa.system).toMatchObject({ weaponClass: "melee", damage: "1d10", penetration: 2, equipped: true });
    expect(report.info.join(" ")).toMatch(/бонусом Силы \(8\)/);
    expect(subtractFlat("2d10+24", 20)).toBe("2d10+4");
    expect(subtractFlat("1d10", 4)).toBe("1d10-4");
  });

  it("строка ap — итог вместе с Natural Armour/Machine: в предмет идёт только остаток", async () => {
    const lookup = { async find(kind, name) { return kind === "trait" ? { name, type: kind, system: { hasRating: true, rating: 2 } } : null; }, suggest: () => null };
    const armour = async rest => (await buildActorPlan(parseStatblocks("n А | 5\nc 30 30 30 30 30 30 30 30 30 –\n" + rest)[0], lookup)).items.find(i => i.type === "armor");
    expect(await armour("ap Чешуя 9\nr Natural Armour (9)\n")).toBeUndefined();
    expect(await armour("ap 4\nr Natural Armour (4/4/4/4)\n")).toBeUndefined();
    expect((await armour("ap 8\nr Machine (6), Natural Armour (2)\n")).system).toMatchObject({ head: 2, body: 2 });
    expect((await armour("ap Флак 3\n")).system.body).toBe(3);
  });

  it("«Deadly Natural Weapons (3, Укус)» — и рейтинг, и уточнение", () => {
    const [p] = parseStatblocks("n А | 5\nc 30 30 30 30 30 30 30 30 30 –\nr Deadly Natural Weapons (3, Укус)\n");
    expect(p.traits[0]).toMatchObject({ rating: 3, spec: "Укус" });
  });

  it("Тип «Авто»: Daemonic среди Черт → демон", async () => {
    const [p] = parseStatblocks("n Бес | 12\nc 30 30 30 30 30 30 30 30 30 –\nr Daemonic (2)\n");
    const { actor } = await buildActorPlan(p, fakeLookup([]));
    expect(actor.type).toBe("daemon");
    expect((await buildActorPlan(p, fakeLookup([]), { type: "character" })).actor.type).toBe("character");
  });
});

describe("мелочи разбора по прогону всей Книги Жертв", () => {
  it("«T.» — Ремесло, граната — метательное, винтовка — Основное, урон C — химический", () => {
    const [p] = parseStatblocks("n А | 5\nc 30 30 30 30 30 30 30 30 30 –\ns T. (Armourer) +10\n" +
      "g Фраг-граната | Граната | SB×3 | О/–/– | 2d10 X | 0 | 1 | – | Blast (3) | –\n" +
      "g Лазган | Винтовка | 100м | О/3/– | 1d10+3 E | 0 | 60 | Полн. | – | –\n" +
      "g Гранатомёт | Гранатомёт | 60м | О/–/– | 1d10 C | 0 | 6 | 2 Полн. | – | –\n");
    expect(p.messages).toEqual([]);
    expect(p.skills[0]).toMatchObject({ key: "trade", rank: "trained", specialties: ["Armourer"] });
    expect(p.weapons.map(w => w.cls)).toEqual(["thrown", "basic", "launcher"]);
    expect(p.weapons[2].damageType).toBe("chemical");
  });

  it("Могучее вычитает S.b дважды, Сдержанное — не вычитает (как считает атака)", async () => {
    const [p] = parseStatblocks("n А | 5\nc 30 30 40 30 30 30 30 30 30 –\n" +
      "m Молот | 2р | Булава | 1 | 1d10+12 I | 2 | Mighty | 0\nm Пасть | Гол | Укус | 0 | 2d10+3 E | 4 | Contained | 0\n");
    const { items } = await buildActorPlan(p, fakeLookup([]));
    expect(items.map(i => i.system.damage)).toEqual(["1d10+4", "2d10+3"]);
  });

  it("«Psy Rating (6) = PR 6»: рейтинг уходит в уровень Таланта, пояснение — не в имя", async () => {
    const [p] = parseStatblocks("n А | 5\nc 30 30 40 30 30 30 30 30 30 –\nt Psy Rating (6) = PR 6; Свой дар = делает важное\n");
    const lookup = { async find(kind, name) { return name === "Psy Rating" ? { name, type: kind, system: { hasRating: true, rating: 0 } } : null; }, suggest: () => null };
    const { items } = await buildActorPlan(p, lookup);
    expect(items[0].system.rating).toBe(6);
    expect(items[1]).toMatchObject({ name: "Свой дар", system: { benefit: "делает важное" } });
  });
});

describe("лист → текст", () => {
  const index = makeIndex(COMPENDIUM);
  const known = (kind, name) => !!pickEntry(index, kind, name);
  const asActor = ({ actor, items }) => ({ ...actor, items });
  const GUN = "g Shoota / Шута | Основное | 60м | –/3/10 | 1d10+4 I | 0 | 30 | Полн. | Inaccurate, Unreliable | –\n";
  const build = async text => buildActorPlan(parseStatblocks(text)[0], fakeLookup(COMPENDIUM));

  it("туда и обратно: тот же профиль, и второй круг ничего не добавляет", async () => {
    const source = BOSS + GUN + "ap Пластины: голова 2, п. рука 3, л. рука 1, торс 5, ноги 2\n" +
      "s F.L. (Варп; Демоны, Псайкеры) +20\nv Вожак: крупнее.\nlore Злой & большой.\nb Прёт вперёд.\n";
    const first = await build(source);
    const text = actorToStatblock(asActor(first), { known });
    const back = await build(text);
    expect(parseStatblocks(text)[0].messages).toEqual([]);
    expect(back.actor).toEqual(first.actor);
    // Умолчания схемы: у правила из строки x рейтинга нет, у Черты из r он 0.
    const full = items => items.map(i => i.type === "trait" ? { ...i, system: { hasRating: false, rating: 0, ...i.system } } : i);
    expect(full(back.items)).toEqual(full(first.items));
    expect(actorToStatblock(asActor(back), { known })).toBe(text);
  });

  it("берёт хранимые числа, а не итог с прибавками; выданное чужой Чертой не дублирует", () => {
    const text = actorToStatblock({
      name: "Ветеран", type: "character", folder: { name: "Культ" },
      system: { characteristics: { ws: { base: 30, total: 99 } }, wounds: { max: 99 }, notes: "" },
      _source: { system: { characteristics: { ws: { base: 30, advance: 5, improvement: "simple" } }, wounds: { max: 12 } } },
      items: [
        { id: "a", name: "Unnatural Strength / Неестественная Сила (X)", type: "trait", system: { hasRating: true, rating: 2 } },
        { id: "b", name: "Crushing Blow / Сокрушительный Удар", type: "talent", system: {}, flags: { "warhammer-dbc": { grantedByItem: "a" } } }
      ]
    }, { known });
    expect(text).toBe("n Ветеран | 12\ngrp Культ\nc 40 – – – – – – – – –\nr Unnatural Strength (2)\n");
  });

  it("абзацы заметок: жирное начало — заголовок, теги и мнемоники сняты", () => {
    expect(noteParagraphs("<p><b>Снаряжение:</b> нож &amp; верёвка</p><p>Просто <i>текст</i></p>"))
      .toEqual([{ title: "Снаряжение", text: "нож & верёвка" }, { title: "", text: "Просто текст" }]);
  });
});

describe("на настоящих компендиумах: лист → текст → лист", () => {
  const PACKS = { traits: "trait", "aeldari-traits": "trait", talents: "talent", "aeldari-talents": "talent", weapons: "weapon" };
  const docs = new Map(), entries = [], actors = [];
  for (const pack of [...Object.keys(PACKS), "bestiary"]) for (const { doc } of allPackDocuments(pack)) {
    if (PACKS[pack] && doc.system) {
      docs.set(doc._id, doc);
      entries.push({ kind: PACKS[pack], id: doc._id, pack, name: doc.name, hasRating: !!doc.system.hasRating || /\(X\)/.test(doc.name) });
    }
    if (pack === "bestiary" && EXPORT_TYPES.has(doc.type) && doc.system?.characteristics) actors.push(doc);
  }
  const index = makeIndex(entries);
  const known = (kind, name) => !!pickEntry(index, kind, name);
  const lookup = { async find(kind, name, opt) { const e = pickEntry(index, kind, name, opt); return e && structuredClone(docs.get(e.id)); }, suggest: () => null };
  const trip = async actor => {
    const text = actorToStatblock(actor, { known });
    return { text, ...await buildActorPlan(parseStatblocks(text)[0], lookup) };
  };
  const byName = name => structuredClone([...docs.values()].find(d => d.name === name));
  const make = (...items) => ({ name: "А", type: "character", system: { characteristics: { s: { base: 40 } }, wounds: { max: 30 }, notes: "" }, items });

  // Что Черты выдадут сами, когда предметы лягут на лист (mechanics.mjs: integralAttack и прямое снаряжение).
  const given = items => items.flatMap(i => {
    const f = i.flags?.["warhammer-dbc"] ?? {};
    return (f.mechanics ?? []).filter(g => g.operator !== "OR").flatMap(g => g.entries ?? [])
      .filter(e => e.kind === "integralAttack" ? !e.equipOptional || f.integralChosen?.includes(e.id)
        : e.kind === "equipment" && e.equipMode !== "choice")
      .filter(e => !f.equipWaived?.includes(e.id))
      .map(e => ({ type: e.equipSourceUuid.split(".")[2] === "weapon-mods" ? "weaponMod" : e.equipSourceUuid.includes(".shields.") ? "forcefield" : "weapon", name: e.equipSourceName, system: {} }));
  });

  it("бестиарий: ни одна Черта, Талант, оружие и щит не теряются и не двоятся, тексты заметок на месте", async () => {
    expect(actors.length).toBeGreaterThan(50);
    const RUBRIC = /^Shield of Rubric/;   // снаряжение, щиты в том числе, конвертер пишет строкой e, а не предметом
    const lost = [];
    for (const a of actors) {
      const { actor, items } = await trip(a);
      const copy = [...items, ...given(items)];
      for (const type of ["trait", "talent", "weapon", "weaponMod", "forcefield"]) {
        const n = list => list.filter(i => i.type === type && !i.system.destroyed && !RUBRIC.test(i.name)).length;
        if (n(a.items) !== n(copy)) lost.push(`${a.name}: ${type} ${n(a.items)} → ${n(copy)}`);
      }
      const all = JSON.stringify([actor.system.notes, items.map(i => i.system.benefit)]);
      for (const p of noteParagraphs(a.system.notes)) if (!all.includes(esc(p.text).slice(0, 40)) && !all.includes(p.text.slice(0, 40))) lost.push(`${a.name}: «${p.title}» ${p.text.slice(0, 40)}`);
    }
    expect(lost).toEqual([]);
  });

  it("атака есть и Чертой, и строкой m — оружие одно, окно «какие атаки» не открывается", async () => {
    const row = "m Bite / Укус | – | Укус | 0 | 1d5+5 R | 0 | – | 0\n";
    const build = rows => buildActorPlan(parseStatblocks(`n А | 5\nc 30 30 40 30 30 30 30 30 30 –\nr Bite (2), Natural Weapons (1)\n${rows}`)[0], lookup);
    const both = (await build(row)).items;
    expect([...both, ...given(both)].filter(i => i.type === "weapon")).toHaveLength(1);
    expect(both.find(i => /^Natural Weapons/.test(i.name)).flags["warhammer-dbc"].integralChosen).toEqual([]);
    const only = (await build("")).items;
    expect(given(only)).toHaveLength(1);
    expect(only.find(i => /^Natural Weapons/.test(i.name)).flags["warhammer-dbc"].integralChosen).toBeUndefined();
  });

  it("Герольды: грани Локуса связаны с ним и выключены, как у оригинала", async () => {
    const heralds = actors.filter(a => /^Herald of/.test(a.name));
    expect(heralds).toHaveLength(5);
    for (const a of heralds) {
      const { items } = await trip(a);
      const parent = items.find(i => readToggleGroup(i));
      expect(readToggleGroup(parent)).toEqual({ label: "Локус", mode: "one" });
      expect(parent._id).toMatch(/^[A-Za-z0-9]{16}$/);
      const facets = childrenOf(items, parent._id);
      expect(facets).toHaveLength(6);
      expect(facets.some(isToggleOn)).toBe(false);
    }
  });

  it("число в середине имени — рейтинг; урон рукопашного считает его в S.b", async () => {
    const { text, items } = await trip(make(byName("Unnatural S (4) / Сверхъест. Сила"),
      { name: "Своя дубина", type: "weapon", system: { weaponClass: "melee", damage: "1d10+2", damageType: "impact" } }));
    expect(text).toMatch(/^r Unnatural S \(4\)$/m);
    expect(text).toMatch(/1d10\+10 I/);
    expect(items.map(i => i.system.rating ?? i.system.damage)).toEqual([4, "1d10+2"]);
    const bound = await trip(make(byName("Unnatural WS (4) / Сверхъест. Оружейное Мастерство (Связанные Душами)")));
    expect(bound.items[0].system.rating).toBe(4);
  });

  it("варианты одного имени не путаются: Болтер Астартес, Daemonic Dread (−20 W)", async () => {
    for (const name of ["Bolter / Болтер", "Bolter / Болтер (Астартес)", "Daemonic Dread (−20 W) / Демонический Ужас (−20 к W)"])
      expect((await trip(make(byName(name)))).items[0].name).toBe(name);
  });

  it("Раны, которые Черта прибавит сама, из максимума вычтены", async () => {
    const { text, actor } = await trip(make(byName("Poxwalker / Оспоходец")));
    expect(text).toMatch(/^n А \| 30$/m);
    expect(actor.system.wounds).toEqual({ value: 30, max: 20 });
  });

  it("урон и пробитие — из строки врага (ответ 1А), заготовка «1d10+X» тоже; расхождение — сообщением", async () => {
    const build = row => buildActorPlan(parseStatblocks("n А | 5\nc 30 30 40 30 30 30 30 30 30 –\n" + row)[0], lookup);
    const bite = await build("m Bite / Укус | – | Укус | 0 | 2d10+8 R | 3 | – | 0\n");
    expect(bite.items[0].system).toMatchObject({ damage: "2d10+4", penetration: 3 });
    const bolter = await build("g Bolter / Болтер | Основное | 100м | О/3/– | 1d10+1 X | 4 | 24 | Полн. | – | –\n");
    expect(bolter.items[0].system).toMatchObject({ damage: "1d10+1", penetration: 4,
      weaponClass: byName("Bolter / Болтер").system.weaponClass });
    expect(bolter.report.info.join()).toMatch(/урон 1d10\+1 и пробитие 4 взяты из текста врага, в компендиуме/);
  });

  it("мелочи: урон с буквами, дробные вес и перезарядка, текст Таланта из описания", async () => {
    const own = (name, system) => ({ name, type: "weapon", system: { weaponClass: "basic", damage: "1d10", damageType: "rending", ...system } });
    const { items, text } = await trip(make(own("Своё А", { reload: "¼", weight: 3.5 }), own("Своё Б", { damage: "1d10+X" }),
      { name: "Свой Талант", type: "talent", system: { benefit: "", description: "<p>Даёт +10.</p>" } }));
    expect(text).toContain("t Свой Талант = Даёт +10.");
    const [a, b] = items.filter(i => i.type === "weapon").map(i => i.system);
    expect(a).toMatchObject({ reload: "¼", weight: 3.5, damage: "1d10" });
    expect(b).toMatchObject({ damage: "1d10+X", damageType: "rending" });
  });
});

describe("пункт «Скопировать профиль текстом» в меню актёра", () => {
  it("только МИ и только существам; кладёт текст в буфер", async () => {
    const hooks = {}, copied = [];
    await import("../support/foundry-stub.mjs");
    vi.stubGlobal("Hooks", { on: (name, fn) => { hooks[name] = fn; }, once: () => {} });
    vi.stubGlobal("ui", { notifications: { info: () => {}, error: m => { throw new Error(m); } } });
    const { registerStatblockConverterButton } = await import("../../module/apps/statblock/converter-app.mjs");
    const actors = { a: { name: "Бес", type: "daemon", system: { wounds: { max: 7 } }, items: [] }, s: { name: "Корабль", type: "ship" } };
    vi.stubGlobal("game", { user: { isGM: true }, actors: { get: id => actors[id] }, packs: { get: () => null },
      clipboard: { copyPlainText: async t => { copied.push(t); } } });
    registerStatblockConverterButton();
    const options = [];
    hooks.getActorContextOptions(null, options);
    const li = id => ({ closest: () => ({ dataset: { entryId: id } }) });
    expect([options[0].visible(li("a")), options[0].visible(li("s")), options[0].visible(li("нет"))]).toEqual([true, false, false]);
    await options[0].onClick(null, li("a"));
    expect(copied[0]).toMatch(/^n Бес \| 7\n/);
    game.user.isGM = false;
    expect(options[0].visible(li("a"))).toBe(false);
    vi.unstubAllGlobals();
  });
});
