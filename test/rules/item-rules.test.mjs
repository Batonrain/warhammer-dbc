// Правила, которые предметы актора дают через Конструктор. Первый такой вид —
// «Переброс» (Локусы Герольдов); дальше тем же путём поедут остальные.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { rulesFromItemMechanics } from "../../module/rules/item-rules.mjs";
import { rollModsFromRules } from "../../module/rules/resolve-test.mjs";
import { packDocByFileHint } from "../support/pack-doc.mjs";

const SYSTEM = "warhammer-dbc";
let errors;
beforeEach(() => { errors = vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => errors.mockRestore());

/** Предмет с одной И-группой Механики. */
const item = (name, entries, extraFlags = {}) => ({
  id: name, name,
  flags: { [SYSTEM]: { mechanics: [{ id: "g1", operator: "AND", entries }], ...extraFlags } }
});

const reroll = (over = {}) => ({
  id: "e1", kind: "reroll", rerollScope: "char", rerollChar: "ag",
  rerollMode: "keepBest", label: "", ...over
});

describe("rulesFromItemMechanics: сборка правил", () => {
  it("запись «Переброс» превращается в правило с эффектом rollMode", () => {
    const rules = rulesFromItemMechanics([item("Локус Грации", [reroll()])]);
    expect(rules).toEqual([{
      id: "item.Локус Грации.e1",
      label: "Локус Грации",
      when: {},
      // who — чей бросок перебрасывается; по умолчанию свой, см. capability.test.mjs
      effects: [{ kind: "rollMode", target: "basedon:ag", mode: "keepBest", rolls: 2, who: "self" }]
    }]);
  });

  it("подпись записи важнее имени предмета — у одной способности бывает два переброса", () => {
    const rules = rulesFromItemMechanics([item("Локус", [reroll({ label: "Переброс Ловкости" })])]);
    expect(rules[0].label).toBe("Переброс Ловкости");
  });

  it("области собираются из вида: навык, атака, инициатива, социальные, любой тест", () => {
    const cases = [
      [reroll({ rerollScope: "skill", skillKey: "dodge" }), "skill:dodge"],
      [reroll({ rerollScope: "attack" }), "attack"],
      [reroll({ rerollScope: "initiative" }), "initiative"],
      [reroll({ rerollScope: "social" }), "social"],
      [reroll({ rerollScope: "all" }), "all"]
    ];
    for (const [entry, target] of cases) {
      const rules = rulesFromItemMechanics([item("И", [entry])]);
      expect(rules[0].effects[0].target).toBe(target);
    }
  });

  it("режим «худший из двух» доезжает до правила", () => {
    const rules = rulesFromItemMechanics([item("И", [reroll({ rerollMode: "keepWorst" })])]);
    expect(rules[0].effects[0].mode).toBe("keepWorst");
  });

  // testMod modValueMode:"formula" (wdbc-1rno) — formula едет как строка на
  // effect.formula, не превращается в Number() (это отличает её от голого
  // "flat", который берёт Number(entry.value) сразу тут же, до броска).
  it("testMod modValueMode:formula кладёт строку формулы в effect.formula, не число", () => {
    const testMod = {
      id: "e1", kind: "testMod", modScope: "skill", skillKey: "awareness",
      modValueMode: "formula", value: "ceil(cor/2)", label: "Чёрные Глаза"
    };
    const rules = rulesFromItemMechanics([item("Чёрные Глаза", [testMod])]);
    expect(rules[0].effects[0]).toEqual({ kind: "rollBonus", target: "skill:awareness", formula: "ceil(cor/2)" });
  });

  // wdbc-4bxa: область "power" у kind:testMod — resolve-test.mjs::powerScopeApplies
  // уже читала её для эффектов ЛЮБОГО источника; здесь — только производитель для
  // контентных записей Конструктора (item-rules.mjs::scopeTarget).
  it("testMod modScope:power без имени даёт голую область power (любая психосила)", () => {
    const testMod = { id: "e1", kind: "testMod", modScope: "power", modValueMode: "flat", value: 10, label: "" };
    const rules = rulesFromItemMechanics([item("Серый Человек", [testMod])]);
    expect(rules[0].effects[0]).toEqual({ kind: "rollBonus", target: "power", value: 10 });
  });

  it("testMod modScope:power с powerName сужает область до power:<имя>", () => {
    const testMod = {
      id: "e1", kind: "testMod", modScope: "power", powerName: "Doombolt",
      modValueMode: "flat", value: 10, label: ""
    };
    const rules = rulesFromItemMechanics([item("Серый Человек", [testMod])]);
    expect(rules[0].effects[0]).toEqual({ kind: "rollBonus", target: "power:Doombolt", value: 10 });
  });

  // failDegMod (wdbc-1rno, Sentient Cyst) — тот же scopeTarget, что testMod,
  // но эффект своего вида kind:"failDegMod" (не rollBonus): применяется после
  // броска, не в галочках диалога, см. resolve-test.mjs/kind-outcome.mjs.
  it("failDegMod кладёт effect kind:failDegMod с областью и значением", () => {
    const entry = { id: "e1", kind: "failDegMod", modScope: "social", value: 3, label: "Разумная Циста" };
    const rules = rulesFromItemMechanics([item("Разумная Циста", [entry])]);
    expect(rules[0].effects[0]).toEqual({ kind: "failDegMod", target: "social", value: 3 });
  });

  // script с scriptTrigger (wdbc-1rno, «Полимат») — эффект несёт только
  // АДРЕС записи (itemId/entryId), не сам код: исполнение — kind-outcome.mjs.
  it("script с scriptTrigger кладёт effect kind:scriptTrigger с адресом записи", () => {
    const entry = {
      id: "e1", kind: "script", scriptTrigger: "critSuccess", modScope: "skill", skillKey: "trade",
      code: 'await actor.update({});', label: "Крит на Крафте"
    };
    const rules = rulesFromItemMechanics([item("Полимат", [entry])]);
    expect(rules[0].effects[0]).toEqual({
      kind: "scriptTrigger", target: "skill:trade", side: "critSuccess", itemId: "Полимат", entryId: "e1"
    });
  });

  it("script БЕЗ scriptTrigger (ручной режим) правил не даёт вовсе", () => {
    const entry = { id: "e1", kind: "script", scriptTrigger: "", code: 'await actor.update({});' };
    const rules = rulesFromItemMechanics([item("Обычный код", [entry])]);
    expect(rules).toEqual([]);
  });
});

describe("rulesFromItemMechanics: что НЕ должно давать правил", () => {
  it("выключенный предмет правил не даёт — иначе Локус действовал бы всегда", () => {
    const off = item("Локус Грации", [reroll()]);
    expect(rulesFromItemMechanics([off], () => false)).toEqual([]);
  });

  it("прочие виды записи здесь не при чём", () => {
    expect(rulesFromItemMechanics([item("Черта", [{ id: "e", kind: "characteristic" }])])).toEqual([]);
  });

  it("ИЛИ-ветки пропускаются: там выбор делается один раз при выдаче", () => {
    const or = { id: "x", name: "x", flags: { [SYSTEM]: {
      mechanics: [{ id: "g", operator: "OR", entries: [reroll()] }] } } };
    expect(rulesFromItemMechanics([or])).toEqual([]);
  });

  it("незаполненная область характеристики отбрасывается с жалобой", () => {
    expect(rulesFromItemMechanics([item("И", [reroll({ rerollChar: "" })])])).toEqual([]);
    expect(errors).toHaveBeenCalled();
  });

  it("предмет без Механики молчит, и пустой список тоже", () => {
    expect(rulesFromItemMechanics([{ id: "a", name: "a", flags: {} }])).toEqual([]);
    expect(rulesFromItemMechanics([])).toEqual([]);
    expect(rulesFromItemMechanics(undefined)).toEqual([]);
  });
});

// wdbc-u0by: «Преимущество» книги (стр. 25 — «бросить 2 раза, взять лучший»)
// = kind:"reroll"+keepBest. Проверяются РЕАЛЬНЫЕ pack-файлы (не синтетика
// выше) — три находки, где скоуп выражается без потери смысла книги
// существующими видами Конструктора (остальные из 16 найденных either
// требуют новой архитектуры — межакторный грант у Journeyman, привязка к
// нестандартному тестовому конвейеру у Крафта/Ритуалов, — либо условие,
// которое `reroll`/`when` не умеет сузить: враг-Орда/burst-огонь/«как
// свободное действие»/пока цель не знает о расе и т.п. — оставлены
// capability-заглушками с честной причиной в capabilities.mjs).
describe("wdbc-u0by: реальные pack-файлы «Преимущество» → reroll", () => {
  const readMechanics = path => {
    const data = packDocByFileHint(path);
    return data.flags["warhammer-dbc"].mechanics;
  };
  const asItem = (name, mechanics) => ({ id: name, name, flags: { [SYSTEM]: { mechanics } } });

  it("Fast And Swift / Быстрый И Проворный — Преимущество на Stealth", () => {
    const mechanics = readMechanics("packs-src/talents/Азуриани/Fast_And_Swift___Быстрый_И_Проворный_25aXMVI2JipSNQLC.json");
    const rules = rulesFromItemMechanics([asItem("Fast And Swift", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "skill:stealth", mode: "keepBest" });
  });

  it("Data Acquisition / Получение Данных — Преимущество на Awareness", () => {
    const mechanics = readMechanics("packs-src/traits/Data_Acquisition___Получение_Данных_SbegSSBYvV0d2LFC.json");
    const rules = rulesFromItemMechanics([asItem("Data Acquisition", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "skill:awareness", mode: "keepBest" });
  });

  it("Battle Sage / Мудрец Битвы — Преимущество на Common Lore (War), скоуп без специализации (документированный компромисс)", () => {
    const mechanics = readMechanics("packs-src/talents/Элитные_архетипы/Виткис/Battle_Sage___Мудрец_Битвы_7HZcZyigkPuJDzTN.json");
    const rules = rulesFromItemMechanics([asItem("Battle Sage", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "skill:commonlore", mode: "keepBest" });
  });

  it("Take Everything / Забирай Всё — Преимущество на Awareness И Commerce (решение пользователя: поиск+оценка)", () => {
    const mechanics = readMechanics("packs-src/traits/Take_Everything___Забирай_Вс__tmc7Vu21z6v63Rtd.json");
    // Третья запись — возможность trait.takeEverything (окно Разгрузки,
    // сверка Архетипов 28.09.2026), не переброс.
    const rules = rulesFromItemMechanics([asItem("Take Everything", mechanics)])
      .filter(r => r.effects[0].kind === "rollMode");
    expect(rules).toHaveLength(2);
    const targets = rules.map(r => r.effects[0].target).sort();
    expect(targets).toEqual(["skill:awareness", "skill:commerce"]);
  });

  it("Sentry / Часовой — опциональный переброс на ЛЮБОЙ тест Awareness (честное самоподтверждение, wdbc-u0by)", () => {
    const mechanics = readMechanics("packs-src/talents/Внимательность/Sentry___Часовой_lT9AL69ChvRqqKFS.json");
    const rules = rulesFromItemMechanics([asItem("Sentry", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].label).toBe("Часовой (своб. действие)");
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "skill:awareness", mode: "keepBest" });
  });

  it("Thumper / Громыхатель — опциональный переброс на ЛЮБОЙ тест Т (честное самоподтверждение, wdbc-u0by)", () => {
    const mechanics = readMechanics("packs-src/talents/Стойкость/Thumper___Громыхатель_Ju4TfiB2tCSxSx6T.json");
    const rules = rulesFromItemMechanics([asItem("Thumper", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "basedon:t", mode: "keepBest" });
  });

  it("Lying Speech Of A Liar — опциональный переброс на ЛЮБОЙ соц. тест (честное самоподтверждение, wdbc-u0by)", () => {
    const mechanics = readMechanics("packs-src/traits/Lying_Speech_Of_A_Liar___Лживые_Речи_Лже_dLVeOXKGeRJIooVZ.json");
    const rules = rulesFromItemMechanics([asItem("Lying Speech", mechanics)]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toMatchObject({ kind: "rollMode", target: "social", mode: "keepBest" });
  });

  it("Defiance / Неповиновение — НЕ переброс на любой тест (3-defiance: запись была шире книги); переброс выдаёт rules/hatred.mjs, здесь только возможность", () => {
    const mechanics = readMechanics("packs-src/talents/Пси_стойкость/Defiance___Неповиновение_HY6YCo2KkCztt329.json");
    const rules = rulesFromItemMechanics([asItem("Defiance", mechanics)]);
    expect(rules.flatMap(r => r.effects).some(e => e.kind === "rollMode")).toBe(false);
    expect(rules.flatMap(r => r.effects)).toEqual([{ kind: "grantFlag", target: "psyResist.core.defiance" }]);
  });

  it("Truth-Seer / Правдовидец — опциональный переброс на тесты WS (диалог Состязаний, wdbc-u0by), плюс прежние capability-записи целы", () => {
    const mechanics = readMechanics("packs-src/mutations/Дары_Богов/Кхорн/Truth_Seer___Правдовидец_OEpvkX6R2nc5y3RZ.json");
    expect(mechanics.length).toBeGreaterThan(1); // прежняя группа + новая
    const rules = rulesFromItemMechanics([asItem("Truth-Seer", mechanics)]);
    const rerollRule = rules.find(r => r.effects[0]?.kind === "rollMode");
    expect(rerollRule.effects[0]).toMatchObject({ target: "basedon:ws", mode: "keepBest" });
  });
});

describe("rulesFromItemMechanics: вложенные подгруппы", () => {
  it("И-подгруппа внутри И-группы просматривается", () => {
    const nested = item("И", [
      { id: "g2", kind: "group", group: { id: "g2", operator: "AND", entries: [reroll()] } }
    ]);
    expect(rulesFromItemMechanics([nested])).toHaveLength(1);
  });
});

// wdbc-suwp: kind:"script" с ценой ИЛИ частотой всплывает на панели актора
// «ВОЗМОЖНОСТИ СЕЙЧАС» как effect kind:"scriptAbility" — не сам эффект теста
// (там нечего резолвить), а координаты (itemId/groupId/entryId) для кнопки
// «▶ Запустить» (module/apps/mechanics.mjs::runMechScriptEntry).
describe("rulesFromItemMechanics: kind:\"script\" → scriptAbility", () => {
  const script = (over = {}) => ({ id: "e1", kind: "script", code: "1;", ...over });

  it("частота без цены — правило есть, groupId проставлен", () => {
    const rules = rulesFromItemMechanics([item("Дар", [script({ scriptThrottleUnit: "battle" })])]);
    expect(rules).toEqual([{
      id: "item.Дар.e1", label: "Дар", when: {},
      effects: [{ kind: "scriptAbility", itemId: "Дар", groupId: "g1", entryId: "e1" }]
    }]);
  });

  it("цена без частоты — тоже правило (не только троттлинг делает запись способностью)", () => {
    const rules = rulesFromItemMechanics(
      [item("Дар", [script({ capabilityCostPool: "infamy", capabilityCostAmount: 1 })])]);
    expect(rules).toHaveLength(1);
  });

  it("ни цены, ни частоты — правила нет: кнопка и так видна на листе своего предмета", () => {
    expect(rulesFromItemMechanics([item("Дар", [script()])])).toEqual([]);
  });

  it("scriptOnPanel без цены и частоты — правило есть (Перевертыш, wdbc-tkeh1)", () => {
    const rules = rulesFromItemMechanics([item("Дар", [script({ scriptOnPanel: true })])]);
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0].kind).toBe("scriptAbility");
  });

  it("пустой код — правила нет, даже если частота задана", () => {
    expect(rulesFromItemMechanics(
      [item("Дар", [script({ code: "", scriptThrottleUnit: "battle" })])])).toEqual([]);
  });

  it("подпись записи важнее имени предмета, как у остальных видов", () => {
    const rules = rulesFromItemMechanics(
      [item("Дар", [script({ scriptThrottleUnit: "battle", label: "Кровавый Клинок" })])]);
    expect(rules[0].label).toBe("Кровавый Клинок");
  });

  it("ИЛИ-ветки пропускаются — как и у остальных видов записи", () => {
    const or = { id: "x", name: "x", flags: { [SYSTEM]: {
      mechanics: [{ id: "g", operator: "OR", entries: [script({ scriptThrottleUnit: "battle" })] } ] } } };
    expect(rulesFromItemMechanics([or])).toEqual([]);
  });

  it("вложенная И-подгруппа несёт свой собственный groupId, не родительский", () => {
    const nested = item("Дар", [
      { id: "sub", kind: "group",
        group: { id: "g2", operator: "AND", entries: [script({ scriptThrottleUnit: "battle" })] } }
    ]);
    const rules = rulesFromItemMechanics([nested]);
    expect(rules[0].effects[0].groupId).toBe("g2");
  });
});

// entry.when — тот же гейт по Геносемени, что у разовой выдачи/долговечных
// записей (module/apps/mechanics.mjs), но здесь он должен закрывать и «живой
// запрос» — Оолитическая Почка на XIV легион даёт testMod «против болезней»,
// и без этой проверки его получил бы любой Астартес, не только Гвардия Смерти.
describe("rulesFromItemMechanics: гейт по Геносемени (entry.when)", () => {
  const gated = (w) => reroll({ when: w });

  it("без актора — правило как раньше, всем", () => {
    const rules = rulesFromItemMechanics([item("И", [gated({ negate: false, conditions: [{ legion: "XIV" }] })])]);
    expect(rules).toHaveLength(1);
  });

  it("легион совпал — правило есть", () => {
    const actor = { system: { geneSeed: { legion: "XIV", chapter: "" } } };
    const rules = rulesFromItemMechanics(
      [item("И", [gated({ negate: false, conditions: [{ legion: "XIV" }] })])], () => true, actor);
    expect(rules).toHaveLength(1);
  });

  it("легион не совпал — правила нет", () => {
    const actor = { system: { geneSeed: { legion: "VI", chapter: "" } } };
    const rules = rulesFromItemMechanics(
      [item("И", [gated({ negate: false, conditions: [{ legion: "XIV" }] })])], () => true, actor);
    expect(rules).toEqual([]);
  });

  it("negate — правило у всех, кроме перечисленных", () => {
    const stardragon = { system: { geneSeed: { legion: "X", chapter: "stardragons" } } };
    const ironlord   = { system: { geneSeed: { legion: "X", chapter: "ironlords" } } };
    const w = { negate: true, conditions: [{ legion: "VII" }, { legion: "X", chapter: "stardragons" }, { legion: "XIX" }] };
    expect(rulesFromItemMechanics([item("И", [gated(w)])], () => true, stardragon)).toEqual([]);
    expect(rulesFromItemMechanics([item("И", [gated(w)])], () => true, ironlord)).toHaveLength(1);
  });
});

// wdbc-7khe: «Тонкая работа» — +20 на тесты Trade, требующие точности
// (Странные Руки, субмутация 9 «Костлявые Руки»). Книжное условие «требующие
// точности» решает игрок за столом, не код (список специализаций Ремесла,
// которые считать «точными», пришлось бы поддерживать и спорить о каждой) —
// поэтому величина всегда едет обычной testMod-записью, гейтованной
// when.submutations на строку 9, а «применить здесь или нет» решает игрок
// галочкой ОБЫЧНОГО модификатора правила в диалоге (rules/roll-mods.mjs::
// ruleRollModsHtml, sheets/roll-window/sources.mjs::ownMods) — тем же путём, что
// «ополовинить штраф» Особенностей Происхождения: система не решает молча,
// применим бонус или нет, галочка всегда предлагается, снимается вручную.
// Отдельного гейта/чекбокса «Тонкая работа» в коде заводить не пришлось:
// modScope:"skill" + skillKey:"trade" уже матчится ТОЛЬКО с ctx.group==="trade"
// (effectAppliesTo, resolve-test.mjs — тот же приём, что и у Cartograph/Forgery
// Kit, wdbc-5dyh, resolve-test.test.mjs) — чекбокс появляется в диалоге только
// на бросках именно группы Ремесло, и только у актора, чья Мутация сейчас
// несёт нужную субмутацию (entryWhenOk, mech-when.mjs).
describe("rulesFromItemMechanics + rollModsFromRules: «Тонкая работа» — testMod гейтованный when.submutations (wdbc-7khe)", () => {
  // wdbc-5tz: настоящая запись пака (Странные_Руки_ApXVLD3qzW9ngnuC.json,
  // entry «strangeHands-sub9-boneHands») гейтована ДВУМЯ условиями разом —
  // when.submutations:["9"] И when.patronGod:["slaanesh"] (Костлявые Руки —
  // дар именно Слаанеш). Фикстура ниже раньше несла только первое условие:
  // тест был зелёным независимо от того, жив ли в паке гейт по Богу, потому
  // что (а) сама фикстура его не заявляла и (б) ни один вызов не передавал
  // actor третьим аргументом — entryWhenOk пропускает проверку patronGod
  // вовсе, если actor нет (см. mech-when.mjs::entryWhenOk, `if (patronGods.length && actor)`).
  // Теперь фикстура зеркалит оба условия реальной записи, и есть actor —
  // либо тест ничего не доказывает о живом гейте.
  const fineWorkTradeMod = (subs, patronGod = ["slaanesh"]) => ({
    id: "bonyHandsFineWork", kind: "testMod", modScope: "skill", skillKey: "trade",
    modValueMode: "flat", value: 20, label: "Тонкая работа (Костлявые Руки)",
    when: { submutations: subs, patronGod }
  });
  const bonyHands = (submutationLabel, patronGod = ["slaanesh"]) => ({
    id: "strangeHands", name: "Странные Руки",
    system: { submutation: { label: submutationLabel } },
    flags: { [SYSTEM]: { mechanics: [{ id: "g1", operator: "AND", entries: [fineWorkTradeMod(["9"], patronGod)] }] } }
  });
  /** Актор-Слаанешит по умолчанию — единственный, у кого субмутация 9 вообще книжно возможна. */
  const slaaneshActor = (god = "slaanesh") => ({ system: { patronGod: god } });

  it("субмутация 9 (Костлявые Руки) выпала у Слаанешита — запись даёт правило testMod +20 на skill:trade", () => {
    const rules = rulesFromItemMechanics([bonyHands("9")], () => true, slaaneshActor());
    expect(rules).toHaveLength(1);
    expect(rules[0].effects[0]).toEqual({ kind: "rollBonus", target: "skill:trade", value: 20 });
  });

  // wdbc-5tz: без этого теста фикстура могла бы потерять patronGod, а тест
  // выше остался бы зелёным — actor есть, но с ПРАВИЛЬНЫМ богом, и гейт
  // прошёл бы что с проверкой, что без неё.
  it("та же субмутация 9, но актор не Слаанешит — гейт patronGod держит, правила нет", () => {
    expect(rulesFromItemMechanics([bonyHands("9")], () => true, slaaneshActor("tzeentch"))).toEqual([]);
    expect(rulesFromItemMechanics([bonyHands("9")], () => true, { system: {} })).toEqual([]);
  });

  it("выпала другая субмутация — записи нет вовсе, откуда бы бонусу ни взяться", () => {
    expect(rulesFromItemMechanics([bonyHands("2-3")], () => true, slaaneshActor())).toEqual([]);
  });

  it("субмутация ещё не выбрана — записи нет (та же логика, что у прочих субмутаций мутации)", () => {
    expect(rulesFromItemMechanics([bonyHands("")], () => true, slaaneshActor())).toEqual([]);
  });

  it("бонус — опциональная галочка (не auto): требует, чтобы игрок отметил чекбокс на этом броске", () => {
    const rules = rulesFromItemMechanics([bonyHands("9")], () => true, slaaneshActor());
    const mods = rollModsFromRules(rules, { group: "trade", specialty: "Armourer" });
    expect(mods).toEqual([{ ruleId: "item.Странные Руки.bonyHandsFineWork",
      label: "Тонкая работа (Костлявые Руки)", value: 20, halvePenalty: false }]);
    // auto:true — список ситуативных штрафов тела/снаряжения, эта запись туда
    // не едет: игрок решает сам, применим ли бонус здесь, как и «ополовинить штраф».
    expect(rollModsFromRules(rules, { group: "trade", specialty: "Armourer" }, { auto: true })).toEqual([]);
  });

  it("чекбокс — только для Ремесла: другой групповой Навык (или голый skill) бонус не видит", () => {
    const rules = rulesFromItemMechanics([bonyHands("9")], () => true, slaaneshActor());
    expect(rollModsFromRules(rules, { group: "navigation", specialty: "Surface" })).toEqual([]);
    expect(rollModsFromRules(rules, { skill: "commerce" })).toEqual([]);
  });

  // wdbc-5tz: фикстура выше набрана руками — здесь сверяем её форму с
  // НАСТОЯЩЕЙ записью пака через packDocByFileHint (уже импортирован выше
  // для другого блока), чтобы будущий дрейф пака (снятый гейт, другое
  // значение) уронил именно этот тест, а не остался незамеченным.
  it("настоящая запись пака гейтована только строкой 9 (цвет Слаанеш — не условие, решение 26.09.2026)", () => {
    const data = packDocByFileHint(
      "packs-src/mutations/Общие_мутации/Strange_Hands___Странные_Руки_ApXVLD3qzW9ngnuC.json");
    const mechanics = data.flags[SYSTEM].mechanics;
    const entry = mechanics.flatMap(g => g.entries).find(e => e.id === "strangeHands-sub9-boneHands");
    expect(entry).toBeTruthy();
    expect(entry.when.submutations).toEqual(["9"]);
    expect(entry.when.patronGod ?? []).toEqual([]);
    expect(entry.modScope).toBe("skill");
    expect(entry.skillKey).toBe("trade");
    expect(entry.value).toBe(20);

    // И живой прогон именно этих (не ручных) данных — не только форма JSON,
    // но и что rulesFromItemMechanics с ними реально согласится дать бонус
    // Слаанешиту и откажет кому угодно ещё.
    const asItem = (submutationLabel) => ({
      id: "strangeHands", name: "Странные Руки",
      system: { submutation: { label: submutationLabel } },
      flags: { [SYSTEM]: { mechanics } }
    });
    const slaaneshRules = rulesFromItemMechanics([asItem("9")], () => true, slaaneshActor());
    expect(slaaneshRules.some(r => r.effects.some(ef => ef.target === "skill:trade" && ef.value === 20))).toBe(true);
    const tzeentchRules = rulesFromItemMechanics([asItem("9")], () => true, slaaneshActor("tzeentch"));
    expect(tzeentchRules.some(r => r.effects.some(ef => ef.target === "skill:trade" && ef.value === 20))).toBe(true);
    const otherRow = rulesFromItemMechanics([asItem("3")], () => true, slaaneshActor());
    expect(otherRow.some(r => r.effects.some(ef => ef.target === "skill:trade"))).toBe(false);
  });
});
