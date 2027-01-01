// test/apps/ritual-cast.test.mjs
//
// module/apps/ritual-cast.mjs — математика порога и бросок Ритуала, вынесенные
// из GM-консоли «Завеса и Мистика» (module/apps/veil.mjs), чтобы их мог звать
// и диалог «Провести ритуал» на листе персонажа (29.08.2026, см. план
// dazzling-weaving-taco). Вкладка «Ритуалы» в окне Завесы временно оставлена
// рядом с диалогом для сравнения (решение пользователя) — переписана как
// тонкая обёртка над этой же математикой, без своего дублирующего расчёта;
// последний блок ниже проверяет именно эту обёртку.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { applyRitualItem, buildRitualSkills, ritualPathOptions } from "../../module/constants/rituals.mjs";
import { ritualThreshold, castRitual, confirmUnmetRequirements, psykerMaxBonus }
  from "../../module/apps/ritual-cast.mjs";
import { VeilMystic } from "../../module/apps/veil.mjs";
import { clearRuleSources, registerRuleSource, getRuleSources } from "../../module/rules/sources.mjs";

const savedRuleSources = getRuleSources();
/** Метки актора приходят возможностями из реестра — реестр возвращаем как был. */
function restoreRuleSources() {
  clearRuleSources();
  for (const [key, fn] of savedRuleSources) registerRuleSource(key, fn);
}

beforeEach(() => { resetCaptured(); globalThis.game.user = {}; });

/** Актор с групповыми навыками: у каждой специализации своя строка. */
function actorFor({ groupSkills = {}, skills = {}, ...rest } = {}) {
  return {
    system: {
      characteristics: { int: { total: 40 }, wp: { total: 35 }, per: { total: 30 } },
      skills, groupSkills, ...rest
    }
  };
}

const ritual = system => ({ id: "rit-1", name: "Зов Малефика", type: "ritual", system });
const skillsOf = actor => buildRitualSkills(actor);

describe("подстановка ритуала-предмета (applyRitualItem)", () => {
  const scholar = actorFor({
    groupSkills: {
      forbiddenLore: [
        { specialty: "Демоны", total: 38, rank: "knows",   char: "int" },
        { specialty: "Варп",   total: 45, rank: "adept",   char: "int" }
      ]
    },
    skills: { awareness: { total: 41, rank: "knows" } }
  });

  it("групповой навык берёт СВОЮ специализацию, а не первую попавшуюся", () => {
    const applied = applyRitualItem(scholar, ritual({
      testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Warp",
      testChar: "int", testMod: -20
    }), skillsOf);

    const chosen = skillsOf(scholar).find(s => s.value === applied.skillValue);
    expect(chosen.label).toContain("Варп");
  });

  it("нужной специализации у актора нет — тест нетренированным, чужая специализация не берётся", () => {
    const applied = applyRitualItem(scholar, ritual({
      testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Ересь", testChar: "wp", testMod: -30
    }), skillsOf);

    expect(applied.skillValue).toBe("");
    // W 35 − 20 (не изучен) − 30 (Сложность)
    expect(ritualThreshold({ ...applied, type: "other" }, scholar, null).threshold).toBe(35 - 20 - 30);
  });

  it("группы у актора нет вовсе — навык не подставляется молча", () => {
    const applied = applyRitualItem(actorFor(), ritual({
      testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Warp"
    }), skillsOf);

    expect(applied.skillValue).toBe("");
  });

  it("обычный навык подставляется по ключу", () => {
    const applied = applyRitualItem(scholar, ritual({
      testSkillScope: "plain", testSkillKey: "awareness"
    }), skillsOf);

    expect(applied.skillValue).toBe("skill:awareness");
  });

  it("имя, характеристика и сложность переезжают в форму", () => {
    const applied = applyRitualItem(scholar, ritual({
      testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Warp",
      testChar: "wp", testMod: -30
    }), skillsOf);

    expect(applied.name).toBe("Зов Малефика");
    expect(applied.testChar).toBe("wp");
    expect(applied.gmMod).toBe(-30);
    expect(applied.itemId).toBe("rit-1");
  });

  it("пустой предмет даёт безопасные умолчания", () => {
    const applied = applyRitualItem(scholar, ritual({}), skillsOf);

    expect(applied.testChar).toBe("int");
    expect(applied.gmMod).toBe(0);
  });

  // wdbc-1rno: Дары вроде Инфернального Оруженосца дают ГОТОВЫЙ ритуал на
  // конкретного демона — noTest/asMinion/demonName/demonInf фиксированы на
  // предмете, игрок их не вписывает (в отличие от обычного «Призыва»).
  it("noTest/asMinion/asWeapon/asMount/veilThinner/startDestabilize/demonName/demonInf/demonGod переезжают из предмета в R", () => {
    const applied = applyRitualItem(scholar, ritual({
      noTest: true, asMinion: true, asWeapon: true, asMount: true, veilThinner: true, startDestabilize: true,
      demonName: "Кровопускатель", demonInf: 35, demonGod: "khorne", failureType: "summon"
    }), skillsOf);

    expect(applied).toMatchObject({
      noTest: true, asMinion: true, asWeapon: true, asMount: true, veilThinner: true, startDestabilize: true,
      demonName: "Кровопускатель", demonInf: 35, demonGod: "khorne", type: "summon"
    });
  });

  it("булевы поля по умолчанию false, а не отсутствуют", () => {
    const applied = applyRitualItem(scholar, ritual({}), skillsOf);

    expect(applied).toMatchObject({
      noTest: false, asMinion: false, asWeapon: false, asMount: false, veilThinner: false, startDestabilize: false
    });
  });

  it("незаполненные demonName/demonInf не подставляются поверх умолчаний R", () => {
    const applied = applyRitualItem(scholar, ritual({}), skillsOf);

    expect(applied.demonName).toBeUndefined();
    expect(applied.demonInf).toBeUndefined();
  });

  // Контентный тип предмета не определяет движковый сам по себе: у одной
  // категории книги встречаются и blessing, и summon, и binding.
  it("контентный тип ритуала (ritualType) движковый не подставляет", () => {
    const applied = applyRitualItem(scholar, ritual({ ritualType: "necromancy" }), skillsOf);

    expect(applied.type).toBeUndefined();
  });

  it("заполненный failureType подставляется как движковый тип", () => {
    const applied = applyRitualItem(scholar, ritual({ ritualType: "necromancy", failureType: "phenomenon" }), skillsOf);

    expect(applied.type).toBe("phenomenon");
  });

  it("модификатор Отвращения за Провал переезжает в форму, по умолчанию 5", () => {
    const withMod = applyRitualItem(scholar, ritual({ aversionPerFail: 10 }), skillsOf);
    expect(withMod.aversionPerFail).toBe(10);

    const withoutMod = applyRitualItem(scholar, ritual({}), skillsOf);
    expect(withoutMod.aversionPerFail).toBe(5);
  });

  it("extraMods предмета переезжают в форму как есть, по умолчанию пусто", () => {
    const withExtra = applyRitualItem(scholar, ritual({
      extraMods: [{ label: "С всадником", value: -20 }]
    }), skillsOf);
    expect(withExtra.extraMods).toEqual([{ label: "С всадником", value: -20 }]);

    const withoutExtra = applyRitualItem(scholar, ritual({}), skillsOf);
    expect(withoutExtra.extraMods).toEqual([]);
  });
});

describe("альтернативные пути проведения (ritualPathOptions)", () => {
  const scholar = actorFor({
    groupSkills: {
      forbiddenLore: [
        { specialty: "Demons", total: 38, rank: "knows", char: "int" },
        { specialty: "Warp",   total: 45, rank: "adept", char: "int" }
      ]
    }
  });

  it("нет rollPaths — только основной путь предмета", () => {
    const item = ritual({ testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Demons", testChar: "int", testMod: -20 });
    const paths = ritualPathOptions(scholar, item, skillsOf);

    expect(paths).toHaveLength(1);
    expect(paths[0].key).toBe("default");
    expect(paths[0].skillValue).toContain("forbiddenLore");
    expect(paths[0].gmMod).toBe(-20);
  });

  it("rollPaths добавляет альтернативы под РЕАЛЬНЫЕ навыки актёра", () => {
    const item = ritual({
      testSkillScope: "group", testSkillKey: "forbiddenLore", testSpecialty: "Demons", testChar: "int", testMod: -20,
      rollPaths: [{ scope: "group", key: "forbiddenLore", specialty: "Warp", char: "int", mod: -30 }]
    });
    const paths = ritualPathOptions(scholar, item, skillsOf);

    expect(paths).toHaveLength(2);
    expect(paths[1].key).toBe("alt:0");
    expect(paths[1].gmMod).toBe(-30);
    expect(paths[1].skillValue).toContain("1"); // индекс строки Warp у актёра
  });
});

describe("порог и гейт требований (ritualThreshold)", () => {
  const raceGroup = (...raceKeys) => ({
    id: "g", operator: "AND",
    entries: raceKeys.map((raceKey, n) => ({ id: `e${n}`, kind: "reqRace", raceKey }))
  });
  const ritualItem = (id, name, flags = {}) => ({
    id, name, type: "ritual", system: { testChar: "int", testMod: -20 },
    getFlag: (_scope, key) => flags[key]
  });
  const actor = (race = "human") => ({
    id: "act-1", name: "Каэль Ворн", type: "character",
    // I 0: без Навыка база — I −20 = −20, числа строк ниже считаются от неё.
    system: { race, characteristics: { int: { total: 0 } }, skills: {}, groupSkills: {} }
  });
  const baseR = over => ({
    name: "", type: "summon", skillValue: "", testChar: "int", gmMod: -20,
    assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
    numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, ...over
  });

  it("предмет не передан — гейта нет", () => {
    const d = ritualThreshold(baseR(), actor(), null);
    expect(d.reqOk).toBe(true);
  });

  it("требования не выполнены — гейт называет причину", () => {
    const item = ritualItem("r1", "Зов", { req: [raceGroup("drukhari")] });
    const d = ritualThreshold(baseR(), actor("human"), item);

    expect(d.reqOk).toBe(false);
    expect(d.reqFailed).toEqual(["Раса: Друкхари"]);
  });

  it("требования выполнены — гейт молчит", () => {
    const item = ritualItem("r1", "Зов", { req: [raceGroup("human")] });
    const d = ritualThreshold(baseR(), actor("human"), item);

    expect(d.reqOk).toBe(true);
  });

  // Требования к ассистентам проверяются по каждому помощнику отдельно, а не по
  // ритуалисту: гейт проведения на них не смотрит.
  it("требования к ассистентам порог не гейтят", () => {
    const item = ritualItem("r1", "Зов", { assistReq: [raceGroup("drukhari")] });
    const d = ritualThreshold(baseR(), actor("human"), item);

    expect(d.reqOk).toBe(true);
  });

  it("жертва ассистентов/призыв/псайкер/нумерология складываются в порог и в разбивку", () => {
    const a = actor();
    a.system.psyker = { rating: 4 };
    const d = ritualThreshold(baseR({
      gmMod: -20, assistants: 2, assistSacrificed: 2, assistBonus: 10, psyker: true, psykerBonus: 5, numMod: 15,
      summon: { trueName: true }
    }), a, null);

    // −20 (нет навыка) + −20 (сложность) + 20 (жертва 2×10) + 30 (Истинное
    // Имя, RITUAL_SUMMON_MODS.trueName) + 5 (псайкер, не выше 2×4) + 15 (нумерология).
    expect(d.threshold).toBe(-20 - 20 + 20 + 30 + 5 + 15);
    expect(d.rows.some(r => r.label.includes("Жертва ассистентов"))).toBe(true);
  });

  // Ассистенты — те, кто присутствует; в жертву приносят не больше, чем их
  // вообще участвовало (стр. 393-425: бонус только за ПРИНЕСЁННЫХ в жертву).
  it("присутствие ассистентов без жертвы бонуса не даёт", () => {
    const d = ritualThreshold(baseR({ assistants: 3, assistSacrificed: 0, assistBonus: 10 }), actor(), null);
    expect(d.threshold).toBe(-20 - 20);
    expect(d.rows.some(r => r.label.includes("Жертва ассистентов"))).toBe(false);
  });

  it("жертва не может превысить число присутствующих ассистентов", () => {
    const d = ritualThreshold(baseR({ assistants: 1, assistSacrificed: 5, assistBonus: 10 }), actor(), null);
    // 1 (клампится к числу ассистентов) × 10, не 5×10.
    expect(d.threshold).toBe(-20 - 20 + 10);
  });

  it("псайкер-бонус клампится к 2×PR", () => {
    const a = actor();
    a.system.psyker = { rating: 2 };
    const d = ritualThreshold(baseR({ psyker: true, psykerBonus: 99 }), a, null);
    expect(d.prMax).toBe(4);
    expect(d.rows.find(r => r.label.includes("Псайкер")).val).toBe(4);
  });

  // extraMods — ситуативные модификаторы КОНКРЕТНОГО ритуала (из его же
  // прозы), поверх общих списков движка; extraSel — какие отмечены в форме.
  it("отмеченный extraMods добавляется в порог и в разбивку", () => {
    const d = ritualThreshold(baseR({
      extraMods: [{ label: "Ассистент принесён в жертву", value: 10 }, { label: "С всадником", value: -20 }],
      extraSel: { 0: true }
    }), actor(), null);

    // −20 (нет навыка) + −20 (сложность, умолчание baseR) + 10 (extraMods[0]).
    expect(d.threshold).toBe(-20 - 20 + 10);
    expect(d.rows.find(r => r.label === "Модификаторы ритуала").val).toBe(10);
  });

  it("невыбранный extraMods в порог не идёт", () => {
    const d = ritualThreshold(baseR({
      extraMods: [{ label: "С всадником", value: -20 }], extraSel: {}
    }), actor(), null);
    expect(d.threshold).toBe(-20 - 20);
    expect(d.rows.some(r => r.label === "Модификаторы ритуала")).toBe(false);
  });

  // Erudite-Infernal / Эрудит-Инфернал (occultist-talents.mjs, Sahara
  // 3-2a39): «игнорирует штрафы за недостаточные знания о демоне» —
  // littleKnown/nothingKnown/falseKnow (RITUAL_SUMMON_MODS) гасятся
  // безусловно, пока Талант есть.
  const withTalent = (name, base) => ({ ...base, items: [{ type: "talent", name, system: {} }] });

  it("без Таланта штраф «ничего не знает» считается как обычно", () => {
    const d = ritualThreshold(baseR({ summon: { nothingKnown: true } }), actor(), null);
    expect(d.threshold).toBe(-20 - 20 - 30);
  });

  it("Erudite-Infernal гасит «ничего не знает»/«ложные знания»/«мало знает»", () => {
    const a = withTalent("Erudite-Infernal", actor());
    const d1 = ritualThreshold(baseR({ summon: { nothingKnown: true } }), a, null);
    const d2 = ritualThreshold(baseR({ summon: { falseKnow: true } }), a, null);
    const d3 = ritualThreshold(baseR({ summon: { littleKnown: true } }), a, null);
    expect(d1.threshold).toBe(-20 - 20);
    expect(d2.threshold).toBe(-20 - 20);
    expect(d3.threshold).toBe(-20 - 20);
  });

  // Подсказка (фидбек Сергея 01.01.2027): отмеченный штраф «молча» не
  // менял Порог, и это читалось как баг — разбивка называет причину.
  it("погашенный штраф знаний виден в разбивке с именем Таланта, без Таланта строки нет", () => {
    const a = withTalent("Erudite-Infernal", actor());
    const d = ritualThreshold(baseR({ summon: { nothingKnown: true, falseKnow: true } }), a, null);
    const row = d.rows.find(r => r.label.includes("Эрудит-Инфернал"));
    expect(row?.val).toBe(0);
    expect(row.label).toContain("−70");
    expect(d.eruditeInfernal).toBe(true);
    const plain = ritualThreshold(baseR({ summon: { nothingKnown: true } }), actor(), null);
    expect(plain.rows.some(r => r.label.includes("Эрудит"))).toBe(false);
    expect(plain.eruditeInfernal).toBe(false);
  });

  it("Erudite-Инфернал не гасит положительные строки Призыва", () => {
    const a = withTalent("Эрудит-Инфернал", actor());
    const d = ritualThreshold(baseR({ summon: { trueName: true, nothingKnown: true } }), a, null);
    expect(d.threshold).toBe(-20 - 20 + 30);
  });

  it("Erudite-Infernal не гасит штраф на ритуалах не-призыва (type!==summon-like)", () => {
    // Талант по книге — именно про Модификаторы ПРИЗЫВА (summon/dominion/
    // binding/gate); на Проклятьях свои Факторы Знакомства/Симпатии, и
    // RITUAL_SUMMON_MODS там штатно не выставляются (R.summon остаётся
    // пустым из формы) — здесь нарочно выставлен вручную, чтобы проверить
    // границу гейта, а не реальный сценарий игры.
    const a = withTalent("Erudite-Infernal", actor());
    const d = ritualThreshold(baseR({ type: "curse", summon: { nothingKnown: true } }), a, null);
    expect(d.threshold).toBe(-20 - 20 - 30);
  });

  // Бестиарий скрыт от игрока — Inf демона вписывается вручную (ГМ называет
  // его за столом), но модификатор всё равно должен уйти в порог и подпись.
  it("Inf призываемого демона уходит штрафом −Inf в порог и в разбивку с именем", () => {
    const d = ritualThreshold(baseR({ demonName: "Кровожад", demonInf: 45 }), actor(), null);
    expect(d.threshold).toBe(-20 - 20 - 45);
    expect(d.rows.find(r => r.label.includes("−Inf")).label).toContain("Кровожад");
  });

  it("не summon-like тип — Inf демона в порог не идёт", () => {
    const d = ritualThreshold(baseR({ type: "circle", demonInf: 45 }), actor(), null);
    expect(d.threshold).toBe(-20 - 20);
    expect(d.rows.some(r => r.label.includes("−Inf"))).toBe(false);
  });

  it("демон не назван — модификатора нет даже при summon-like типе", () => {
    const d = ritualThreshold(baseR({ demonInf: 0 }), actor(), null);
    expect(d.rows.some(r => r.label.includes("−Inf"))).toBe(false);
  });

  // Корбук, «VI. МИСТИКА → РИТУАЛЫ», таблица «Модификаторы Призыва»: строки
  // «Персонаж имеет метку бога демона +30» и «Персонаж имеет покровительство
  // (но не метку) бога демона +20». Обе система знает про лист сама — Метку
  // по возможности mark.<бог> (wdbc-k1q4, первая половина), Покровительство
  // по system.patronGod, — и считать их руками игроку не за что.
  describe("Метка и Покровительство бога демона считаются сами (wdbc-k1q4)", () => {
    afterEach(restoreRuleSources);

    const hero = ({ marks = [], patron = "" } = {}) => {
      clearRuleSources();
      registerRuleSource("test", () => marks.map(key => ({
        id: `mark.${key}`, label: `Метка ${key}`, when: {},
        effects: [{ kind: "grantFlag", target: `mark.${key}` }]
      })));
      const a = actor();
      a.system.patronGod = patron;
      return a;
    };

    it("Метка бога демона даёт +30, ничего не отмечая руками", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne" }), hero({ marks: ["khorne"] }), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
      expect(d.rows.some(r => r.label.includes("Метка Кхорна"))).toBe(true);
    });

    it("Покровительство без Метки даёт +20, а не +30", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne" }), hero({ patron: "khorne" }), null);
      expect(d.threshold).toBe(-20 - 20 + 20);
      expect(d.rows.some(r => r.label.includes("Покровительство Кхорна"))).toBe(true);
    });

    it("Метка и Покровительство одного бога не складываются — книга даёт «но не метку»", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne" }), hero({ marks: ["khorne"], patron: "khorne" }), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
    });

    it("отмеченные руками обе строки тоже не складываются", () => {
      const d = ritualThreshold(baseR({ summon: { mark: true, patronage: true } }), hero(), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
    });

    it("Метка и фавор чужого бога сами ничего не дают", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne" }),
        hero({ marks: ["nurgle"], patron: "nurgle" }), null);
      expect(d.threshold).toBe(-20 - 20);
    });

    it("бог демона не назван — обе строки остаются ручными", () => {
      const d = ritualThreshold(baseR({ summon: { mark: true } }), hero(), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
      // Ручная отметка идёт общей строкой «Модификаторы призыва», без имени бога.
      expect(d.rows.some(r => r.label.includes("Метка"))).toBe(false);
    });

    // Авто-строка только ДОБАВЛЯЕТ: если Метка пришла из источника, которого
    // система пока не знает, ГМ по-прежнему может отметить её руками — но и
    // тогда +30 остаётся одним, а не двумя.
    it("ручная отметка при названном боге не даёт вторых +30", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne", summon: { mark: true } }),
        hero({ marks: ["khorne"] }), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
    });

    it("ручная отметка работает и когда сам лист Метки не знает", () => {
      const d = ritualThreshold(baseR({ demonGod: "khorne", summon: { mark: true } }), hero(), null);
      expect(d.threshold).toBe(-20 - 20 + 30);
    });

    it("не summon-like тип — авто-строк нет вовсе", () => {
      const d = ritualThreshold(baseR({ type: "circle", demonGod: "khorne" }), hero({ marks: ["khorne"] }), null);
      expect(d.threshold).toBe(-20 - 20);
    });

    // «Персонаж имеет покровительство или метку враждебного бога −20». Кто кому
    // враждебен, книга определяет один раз — матрицей отношений Богов
    // (корбук, стр. 23: Слаанеш↔Кхорн и Нургл↔Тзинч «Вражд.», Неделимый
    // нейтрален всем), она же считает цену Продвижений. Второго определения в
    // книге нет, поэтому строка Призыва читается ею же.
    describe("враждебный Бог −20 по матрице отношений (стр. 23)", () => {
      it("Метка Слаанеш при вызове кхорнита — −20", () => {
        const d = ritualThreshold(baseR({ demonGod: "khorne" }), hero({ marks: ["slaanesh"] }), null);
        expect(d.threshold).toBe(-20 - 20 - 20);
        expect(d.rows.some(r => r.label.includes("Враждебный Бог: Слаанеш"))).toBe(true);
      });

      it("для −20 годится и одно Покровительство, без Метки", () => {
        const d = ritualThreshold(baseR({ demonGod: "nurgle" }), hero({ patron: "tzeentch" }), null);
        expect(d.threshold).toBe(-20 - 20 - 20);
        expect(d.rows.some(r => r.label.includes("Враждебный Бог: Тзинч"))).toBe(true);
      });

      it("нейтральный Бог штрафа не даёт — враждебны только две пары", () => {
        for (const [demon, mine] of [["khorne", "nurgle"], ["khorne", "tzeentch"],
                                     ["slaanesh", "nurgle"], ["nurgle", "khorne"]]) {
          const d = ritualThreshold(baseR({ demonGod: demon }), hero({ marks: [mine] }), null);
          expect(d.threshold, `${mine} → ${demon}`).toBe(-20 - 20);
        }
      });

      it("Неделимый нейтрален всем в обе стороны", () => {
        expect(ritualThreshold(baseR({ demonGod: "undivided" }), hero({ marks: ["khorne"] }), null).threshold)
          .toBe(-20 - 20);
        expect(ritualThreshold(baseR({ demonGod: "khorne" }), hero({ patron: "undivided" }), null).threshold)
          .toBe(-20 - 20);
      });

      it("своя Метка и вражеский фавор складываются: +30 и −20 разом", () => {
        // Отдельные строки таблицы про РАЗНЫХ богов — взаимоисключение книга
        // прописывает только Метке с Покровительством одного и того же бога.
        const d = ritualThreshold(baseR({ demonGod: "khorne" }),
          hero({ marks: ["khorne"], patron: "slaanesh" }), null);
        expect(d.threshold).toBe(-20 - 20 + 30 - 20);
      });

      it("Бог демона не назван — строка остаётся ручной", () => {
        const d = ritualThreshold(baseR({ summon: { enemyMark: true } }), hero({ marks: ["slaanesh"] }), null);
        expect(d.threshold).toBe(-20 - 20 - 20);
        expect(d.rows.some(r => r.label.includes("Враждебный Бог"))).toBe(false);
      });

      it("ручная отметка при названном боге не даёт вторых −20", () => {
        const d = ritualThreshold(baseR({ demonGod: "khorne", summon: { enemyMark: true } }),
          hero({ marks: ["slaanesh"] }), null);
        expect(d.threshold).toBe(-20 - 20 - 20);
      });
    });
  });
});

describe("максимум псайкер-бонуса (psykerMaxBonus)", () => {
  it("нет псайкера — 0", () => {
    expect(psykerMaxBonus({ system: {} })).toBe(0);
    expect(psykerMaxBonus(null)).toBe(0);
  });
  it("псайкер с PR даёт 2×PR", () => {
    expect(psykerMaxBonus({ system: { psyker: { rating: 3 } } })).toBe(6);
  });
});

describe("проведение ритуала (castRitual)", () => {
  const actor = () => ({ id: "act-1", name: "Каэль Ворн", type: "character",
    system: { characteristics: { int: { total: 40 } }, skills: {}, groupSkills: {} } });
  const baseR = over => ({
    name: "Тест", type: "summon", skillValue: "", testChar: "int", gmMod: -20,
    assistants: 0, assistBonus: 10, summon: {}, curseFam: "close", curseSymp: {},
    numerology: {}, numMod: 0, psyker: false, psykerBonus: 0, aversionPerFail: 5, ...over
  });

  it("актора нет — предупреждает и не бросает", async () => {
    const res = await castRitual(baseR(), null);
    expect(res).toBeNull();
    expect(captured.warnings.length).toBe(1);
    expect(captured.rolls).toEqual([]);
  });

  it("требования не выполнены и отклонены подтверждением — бросок не идёт", async () => {
    const item = { id: "r1", getFlag: (_s, k) => (k === "req"
      ? [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "reqRace", raceKey: "drukhari" }] }]
      : undefined) };
    const confirmUnmet = async () => false;
    const res = await castRitual(baseR(), actor(), { item, confirmUnmet });

    expect(res).toBeNull();
    expect(captured.rolls).toEqual([]);
    expect(captured.chat).toEqual([]);
  });

  it("требования не выполнены, но подтверждены — бросок идёт", async () => {
    const item = { id: "r1", getFlag: (_s, k) => (k === "req"
      ? [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "reqRace", raceKey: "drukhari" }] }]
      : undefined) };
    // Порог отрицателен (нет навыка), бросок провалится — на провал уходит
    // второй кубик (Отвращение Варпа по умолчанию), очередь на оба.
    captured.dice = [10, 10];
    const res = await castRitual(baseR(), actor(), { item, confirmUnmet: async () => true });

    expect(res).not.toBeNull();
    expect(captured.chat.length).toBe(1);
  });

  it("успех — карточка в чат, без Отвращения Варпа", async () => {
    // Нет навыка → база −20; при gmMod +50 порог +30, роль 1 гарантированно проходит.
    captured.dice = [1];
    const res = await castRitual(baseR({ gmMod: 50 }), actor());

    expect(res.success).toBe(true);
    expect(captured.chat[0].content).toContain("Ритуал удался");
    expect(captured.chat[0].content).not.toContain("Отвращение Варпа");
  });

  // Бестиарий скрыт от игрока — токен размещает ГМ (module/apps/demon-summon.mjs),
  // здесь проверяется только что castRitual зовёт переданный spawnDemonFn
  // ровно когда нужно: успех + движковый тип "summon" + названный демон.
  it("успех типа summon с demonName зовёт spawnDemonFn и подписывает карточку", async () => {
    captured.dice = [1];
    const calls = [];
    const spawnDemonFn = async (name, ritualistUuid) => calls.push({ name, ritualistUuid });
    const a = actor(); a.uuid = "Actor.act-1";
    const res = await castRitual(baseR({ gmMod: 50, type: "summon", demonName: "Кровожад" }), a, { spawnDemonFn });

    expect(res.success).toBe(true);
    expect(calls).toEqual([{ name: "Кровожад", ritualistUuid: "Actor.act-1" }]);
    expect(captured.chat[0].content).toContain("Кровожад");
    expect(captured.chat[0].content).toContain("токен размещён");
  });

  it("успех типа dominion с demonName подписывает карточку, но токен не спавнит", async () => {
    captured.dice = [1];
    const calls = [];
    const spawnDemonFn = async (name) => calls.push(name);
    const res = await castRitual(baseR({ gmMod: 50, type: "dominion", demonName: "Кровожад" }), actor(), { spawnDemonFn });

    expect(res.success).toBe(true);
    expect(calls).toEqual([]);
    expect(captured.chat[0].content).toContain("Кровожад");
    expect(captured.chat[0].content).not.toContain("токен размещён");
  });

  // Dominator / Покоритель (wdbc-u0by): «Преимущество на тесты Демонического
  // Владычества» — только type==="dominion" И есть Талант, roll×2 + keepBest,
  // тот же приём, что у Уклонения/Парирования/OneAgainstAHundred/Electrovigour.
  const dominator = () => ({ type: "talent", name: "Dominator / Покоритель", system: {} });

  it("тип dominion + Талант Покоритель — два броска, лучший (меньший) взят", async () => {
    const a = actor();
    a.items = [dominator()];
    captured.dice = [80, 20];
    const res = await castRitual(baseR({ gmMod: 50, type: "dominion" }), a);

    expect(res.roll).toBe(20);
    expect(captured.chat[0].content).toContain("Покоритель: Преимущество, отброшено 80");
  });

  it("тип dominion, но нет Таланта — один бросок как раньше", async () => {
    const a = actor();
    captured.dice = [20];
    const res = await castRitual(baseR({ gmMod: 50, type: "dominion" }), a);

    expect(res.roll).toBe(20);
    expect(captured.chat[0].content).not.toContain("Покоритель");
  });

  it("есть Талант, но тип не dominion — Преимущество не применяется", async () => {
    const a = actor();
    a.items = [dominator()];
    captured.dice = [20];
    const res = await castRitual(baseR({ gmMod: 50, type: "summon" }), a);

    expect(res.roll).toBe(20);
    expect(captured.chat[0].content).not.toContain("Покоритель");
  });

  // Богохульная Инкантация (591-r5): время ритуала ×2 — Преимущество на его тесты.
  const blasph = () => ({ type: "talent", name: "Blasphemous Incantation / Богохульная Инкантация", system: {} });
  it("Богохульная Инкантация с галочкой «время ×2» — Преимущество на любом ритуале", async () => {
    const a = actor();
    a.items = [blasph()];
    captured.dice = [80, 20];
    const res = await castRitual(baseR({ gmMod: 50, type: "summon", blasphemousDouble: true }), a);
    expect(res.roll).toBe(20);
    expect(captured.chat[0].content).toContain("Богохульная Инкантация (время ритуала ×2): Преимущество, отброшено 80");
  });
  it("Богохульная Инкантация без галочки или галочка без Таланта — один бросок", async () => {
    const a = actor();
    a.items = [blasph()];
    captured.dice = [20];
    expect((await castRitual(baseR({ gmMod: 50, type: "summon" }), a)).roll).toBe(20);
    captured.chat.length = 0;
    captured.dice = [20];
    expect((await castRitual(baseR({ gmMod: 50, type: "summon", blasphemousDouble: true }), actor())).roll).toBe(20);
    expect(captured.chat[0].content).not.toContain("Богохульная");
  });

  it("провал типа summon с demonName — spawnDemonFn не зовётся", async () => {
    captured.dice = [95, 40];
    const calls = [];
    const spawnDemonFn = async (name) => calls.push(name);
    const res = await castRitual(baseR({ gmMod: 0, type: "summon", demonName: "Кровожад" }), actor(), { spawnDemonFn });

    expect(res.success).toBe(false);
    expect(calls).toEqual([]);
  });

  it("демон не назван — spawnDemonFn не зовётся, подписи демона в карточке нет", async () => {
    captured.dice = [1];
    const calls = [];
    const spawnDemonFn = async (name) => calls.push(name);
    await castRitual(baseR({ gmMod: 50, type: "summon" }), actor(), { spawnDemonFn });

    expect(calls).toEqual([]);
    expect(captured.chat[0].content).not.toContain("Демон:");
  });

  // Состояния, наложенные ритуалом (item.system.conditionsGranted) — пилюли
  // draggable=true, чтобы ГМ перенёс их на лист подверженного актора; не
  // применяются автоматически (см. заголовок ritual-cast.mjs).
  it("успех с conditionsGranted — пилюли состояний в карточке, draggable", async () => {
    captured.dice = [1];
    const item = {
      id: "r1", getFlag: () => undefined,
      system: { conditionsGranted: [{ key: "blinded", level: 3, note: "на 1 час" }, { key: "deafened", level: 0, note: "" }] }
    };
    const res = await castRitual(baseR({ gmMod: 50 }), actor(), { item });

    expect(res.success).toBe(true);
    expect(captured.chat[0].content).toContain("Накладывает");
    expect(captured.chat[0].content).toContain('draggable="true"');
    expect(captured.chat[0].content).toContain("Ослеплён");
    expect(captured.chat[0].content).toContain("на 1 час");
    expect(captured.chat[0].content).toContain("data-payload=");
    expect(captured.chat[0].content).toContain("blinded");
    expect(captured.chat[0].content).toContain("Оглох");
  });

  it("провал — пилюли состояний не показаны, даже если conditionsGranted заполнен", async () => {
    captured.dice = [95, 40];
    const item = { id: "r1", getFlag: () => undefined, system: { conditionsGranted: [{ key: "blinded", level: 1 }] } };
    const res = await castRitual(baseR({ gmMod: 0, type: "summon" }), actor(), { item });

    expect(res.success).toBe(false);
    expect(captured.chat[0].content).not.toContain("Накладывает");
  });

  it("нет conditionsGranted — блока «Накладывает» нет", async () => {
    captured.dice = [1];
    const res = await castRitual(baseR({ gmMod: 50 }), actor());
    expect(captured.chat[0].content).not.toContain("Накладывает");
  });

  it("провал с типом «summon» вызывает Отвращение Варпа, но Завесу не двигает (core-8 п.1.2)", async () => {
    // Порог = −20 (нет навыка) + 0 (сложность) = −20; провал на 95 → 12 Провалов,
    // extra = 11×5 = 55; аверсия 40+55=95 → «Нападение» (91-100). О Завесе в
    // таблице книги ни слова — прежний сдвиг +2 снят (решение Сергея, вопрос 20).
    captured.dice = [95, 40];
    const shifts = [];
    const res = await castRitual(baseR({ gmMod: 0, type: "summon" }), actor(),
      { veilShiftFn: async (delta, note) => shifts.push({ delta, note }) });

    expect(res.success).toBe(false);
    expect(captured.chat[0].content).toContain("Отвращение Варпа");
    expect(shifts).toEqual([]);
  });

  it("провал с типом «circle» (failure:none) не бросает Отвращение и не двигает Завесу", async () => {
    captured.dice = [95];
    const shifts = [];
    const res = await castRitual(baseR({ gmMod: 0, type: "circle" }), actor(),
      { veilShiftFn: async (delta, note) => shifts.push({ delta, note }) });

    expect(res.success).toBe(false);
    expect(captured.chat[0].content).not.toContain("Отвращение Варпа");
    expect(shifts).toEqual([]);
    expect(captured.rolls.length).toBe(1); // только основной бросок, без второго на провал
  });

  it("провал с типом «curse» (failure:curse) — фиксированный текст, без второго броска", async () => {
    captured.dice = [95];
    const res = await castRitual(baseR({ gmMod: 0, type: "curse" }), actor());

    expect(res.success).toBe(false);
    expect(captured.chat[0].content).toContain("Что Посеешь");
    expect(captured.rolls.length).toBe(1);
  });

  // wdbc-1rno: Инфернальный Оруженосец/Рыцарь Бога — «простым N-минутным
  // ритуалом, НЕ требующим тестов». item.system.noTest снимает бросок целиком.
  describe("ритуал без теста (item.system.noTest)", () => {
    it("не бросает кубы — всегда автоуспех", async () => {
      const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
      const res = await castRitual(baseR({ type: "summon" }), actor(), { item });

      expect(res).toEqual({ success: true, deg: 1, threshold: null, roll: null });
      expect(captured.rolls).toEqual([]);
      expect(captured.chat[0].content).toContain("не требует теста");
    });

    it("зовёт spawnDemonFn с asMinion, если R.asMinion — демон привязывается Миньоном без слота", async () => {
      const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
      const calls = [];
      const spawnDemonFn = async (name, ritualistUuid, opts) => calls.push({ name, ritualistUuid, opts });
      const a = actor(); a.uuid = "Actor.act-1";

      await castRitual(baseR({ type: "summon", demonName: "Кровопускатель", asMinion: true }), a, { item, spawnDemonFn });

      expect(calls).toEqual([{ name: "Кровопускатель", ritualistUuid: "Actor.act-1",
        opts: { asMinion: true, veilThinner: false, startDestabilize: false } }]);
      expect(captured.chat[0].content).toContain("Привязан Миньоном без слота");
    });

    it("без demonName — ничего не спавнит, но всё равно автоуспех", async () => {
      const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
      const calls = [];
      const spawnDemonFn = async (...args) => calls.push(args);

      const res = await castRitual(baseR({ type: "summon" }), actor(), { item, spawnDemonFn });

      expect(res.success).toBe(true);
      expect(calls).toEqual([]);
    });

    it("требования не выполнены и отклонены подтверждением — даже без теста ритуал не проводится", async () => {
      const item = { id: "r1", system: { noTest: true }, getFlag: (_s, k) => (k === "req"
        ? [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "reqRace", raceKey: "drukhari" }] }]
        : undefined) };
      const confirmUnmet = async () => false;

      const res = await castRitual(baseR({ type: "summon" }), actor(), { item, confirmUnmet });

      expect(res).toBeNull();
      expect(captured.chat).toEqual([]);
    });

    it("noTest без указания item — идёт обычным путём с броском (нечего проверять)", async () => {
      captured.dice = [1];
      const res = await castRitual(baseR({ gmMod: 50, type: "summon" }), actor());

      expect(res.roll).toBe(1);
      expect(captured.rolls.length).toBe(1);
    });

    // wdbc-1rno, шаг E: «автоматически побеждает во всех тестах Владычества
    // против него [своего Оруженосца]» — это НЕ свойство предмета-noTest
    // (обычный ритуал Владычества против своей же цели), поэтому тесты без
    // item вовсе, только с isOwnArmigerFn.
    describe("автопобеда во Владычестве против своего Оруженосца (isOwnArmigerFn)", () => {
      it("своя цель — не бросает, автоуспех, без предмета вовсе", async () => {
        const isOwnArmigerFn = () => true;
        const res = await castRitual(baseR({ type: "dominion", demonName: "Кровопускатель" }), actor(), { isOwnArmigerFn });

        expect(res).toEqual({ success: true, deg: 1, threshold: null, roll: null });
        expect(captured.rolls).toEqual([]);
        expect(captured.chat[0].content).toContain("не требует теста");
        expect(captured.chat[0].content).toContain("Кровопускатель");
      });

      it("чужая цель (isOwnArmigerFn:false) — обычный бросок, как раньше", async () => {
        captured.dice = [1];
        const isOwnArmigerFn = () => false;
        const res = await castRitual(baseR({ gmMod: 50, type: "dominion", demonName: "Чужой демон" }), actor(), { isOwnArmigerFn });

        expect(res.roll).toBe(1);
        expect(captured.rolls.length).toBe(1);
      });

      it("тип не dominion — isOwnArmigerFn не спрашивается вовсе", async () => {
        let called = false;
        const isOwnArmigerFn = () => { called = true; return true; };
        captured.dice = [1];

        await castRitual(baseR({ gmMod: 50, type: "summon" }), actor(), { isOwnArmigerFn });
        expect(called).toBe(false);
      });

      it("требования не выполнены и отклонены — автопобеда всё равно не спасает от гейта", async () => {
        const item = { id: "r1", getFlag: (_s, k) => (k === "req"
          ? [{ id: "g", operator: "AND", entries: [{ id: "e", kind: "reqRace", raceKey: "drukhari" }] }]
          : undefined) };
        const confirmUnmet = async () => false;
        const isOwnArmigerFn = () => true;

        const res = await castRitual(baseR({ type: "dominion", demonName: "Кровопускатель" }), actor(),
          { item, confirmUnmet, isOwnArmigerFn });

        expect(res).toBeNull();
        expect(captured.chat).toEqual([]);
      });
    });

    // wdbc-1rno, шаг D: тот же ритуал, второй книжный исход — демон вселяется
    // в оружие Ритуалиста, а не встаёт Миньоном (Инфернальный Оруженосец —
    // «может тем же ритуалом призвать его в своё оружие»).
    describe("asWeapon — тот же ритуал вселяет демона в оружие, а не в Миньона", () => {
      // Настоящий Foundry EmbeddedCollection (common/utils/collection.mjs) —
      // Map ПЛЮС Array-подобные методы (some/find/filter/map/every/forEach) и
      // итератор по значениям, не по [key,value] парам. Голый `new Map(...)`
      // этого не несёт — безобидно, пока ничего не звало их на этом акторе.
      // core.powerArmourFineManipulation (wdbc-x1nz.4) — правило источника
      // «core», отбирается по предикату wearsPowerArmourWithoutBlackCarapace
      // (читает actor.items.some(...)) у КАЖДОГО hasRuleFlag независимо от
      // расы/предмета актора, и первым прогнало этот путь на данном моке —
      // голый Map ронял тест TypeError'ом, хотя в реальном Foundry всё было
      // бы штатно (Collection.some есть). Чиним верность мока, а не предикат.
      class FakeItemsCollection extends Map {
        [Symbol.iterator]() { return this.values(); }
        some(fn)    { return [...this.values()].some(fn); }
        find(fn)    { return [...this.values()].find(fn); }
        filter(fn)  { return [...this.values()].filter(fn); }
        map(fn)     { return [...this.values()].map(fn); }
        every(fn)   { return [...this.values()].every(fn); }
        forEach(fn) { return [...this.values()].forEach(fn); }
      }
      const actorWithWeapon = (weapon) => {
        const a = actor(); a.uuid = "Actor.act-1";
        a.items = new FakeItemsCollection(weapon ? [["w1", weapon]] : []);
        return a;
      };

      it("зовёт bindWeaponFn с uuid выбранного оружия, не зовёт spawnDemonFn", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const weapon = { id: "w1", name: "Цепной Клинок", uuid: "Item.w1" };
        const spawnCalls = [], bindCalls = [];
        const spawnDemonFn = async (...args) => spawnCalls.push(args);
        const bindWeaponFn = async (...args) => { bindCalls.push(args); return { ok: true }; };

        const res = await castRitual(
          baseR({ type: "summon", demonName: "Кровопускатель", demonGod: "khorne", asWeapon: true, weaponId: "w1" }),
          actorWithWeapon(weapon), { item, spawnDemonFn, bindWeaponFn });

        expect(res.success).toBe(true);
        expect(spawnCalls).toEqual([]);
        expect(bindCalls).toEqual([["Item.w1", "Кровопускатель", "khorne"]]);
        expect(captured.chat[0].content).toContain("Оруженосец вселён в оружие");
        expect(captured.chat[0].content).toContain("Цепной Клинок");
        expect(captured.chat[0].content).not.toContain("токен размещён");
        expect(captured.chat[0].content).not.toContain("Привязан Миньоном");
      });

      it("оружие не выбрано (weaponId не указывает на предмет актора) — ритуал всё равно проведён, демон никуда не вселён", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindCalls = [];
        const bindWeaponFn = async (...args) => bindCalls.push(args);

        const res = await castRitual(
          baseR({ type: "summon", demonName: "Кровопускатель", asWeapon: true }),
          actorWithWeapon(null), { item, bindWeaponFn });

        expect(res.success).toBe(true);
        expect(bindCalls).toEqual([]);
        expect(captured.chat[0].content).toContain("не выбрано");
      });

      it("bindWeaponFn сообщает об отказе (уже демоническое) — причина видна в карточке", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const weapon = { id: "w1", name: "Цепной Клинок", uuid: "Item.w1" };
        const bindWeaponFn = async () => ({ ok: false, reason: "Это оружие уже демоническое." });

        await castRitual(
          baseR({ type: "summon", demonName: "Кровопускатель", asWeapon: true, weaponId: "w1" }),
          actorWithWeapon(weapon), { item, bindWeaponFn });

        expect(captured.chat[0].content).toContain("уже демоническое");
      });
    });

    // wdbc-1rno, «Рыцарь Бога»: третий книжный исход того же ритуала — демон
    // вселяется в УЖЕ ИМЕЮЩЕГОСЯ скакуна/технику персонажа, а не встаёт новым
    // Актором-Миньоном (asMinion) и не привязывается к предмету на Ритуалисте
    // (asWeapon у Оруженосца) — сосуд выбирается по UUID (R.mountUuid), с
    // фолбэком на текущий скакун с панели «ВЕРХОМ» (actor.system.mount.uuid).
    describe("asMount — тот же ритуал вселяет демона в скакуна/технику, а не в Миньона", () => {
      it("зовёт bindMountFn с R.mountUuid, не зовёт spawnDemonFn", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const spawnCalls = [], bindCalls = [];
        const spawnDemonFn = async (...args) => spawnCalls.push(args);
        const bindMountFn = async (...args) => { bindCalls.push(args); return { ok: true, mountName: "Джаггернаут" }; };
        const a = actor(); a.uuid = "Actor.act-1";

        const res = await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", demonGod: "khorne", asMount: true, mountUuid: "Actor.mount-1" }),
          a, { item, spawnDemonFn, bindMountFn });

        expect(res.success).toBe(true);
        expect(spawnCalls).toEqual([]);
        expect(bindCalls).toEqual([["Actor.mount-1", a, "Джаггернаут", "khorne"]]);
        expect(captured.chat[0].content).toContain("вселён в скакуна/технику");
        expect(captured.chat[0].content).toContain("Джаггернаут");
        expect(captured.chat[0].content).not.toContain("токен размещён");
        expect(captured.chat[0].content).not.toContain("Привязан Миньоном");
      });

      // wdbc-his: defaultBindDemonMountFn возвращал undefined во всех ветках,
      // поэтому res всегда был undefined — карточка печатала «вселён» даже при
      // отказе, а имя скакуна в неё не попадало вовсе. Отказ видел только
      // нажавший, всплывашкой.
      it("отказ вселения виден В КАРТОЧКЕ, а не только всплывашкой", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindMountFn = async () => ({ ok: false, reason: "Этот скакун уже одержим." });
        const a = actor(); a.uuid = "Actor.act-1";

        await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", demonGod: "khorne", asMount: true, mountUuid: "Actor.mount-1" }),
          a, { item, bindMountFn });

        expect(captured.chat.at(-1).content).toContain("уже одержим");
      });

      it("передано МИ сокетом — карточка не утверждает успех", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindMountFn = async () => ({ ok: true, relayed: true });
        const a = actor(); a.uuid = "Actor.act-1";

        await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", demonGod: "khorne", asMount: true, mountUuid: "Actor.mount-1" }),
          a, { item, bindMountFn });

        const card = captured.chat.at(-1).content;
        expect(card).toContain("передан МИ");
        expect(card).not.toContain("вселён в скакуна");
      });

      it("без R.mountUuid — берёт actor.system.mount.uuid (текущий скакун с панели «ВЕРХОМ»)", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindCalls = [];
        const bindMountFn = async (...args) => { bindCalls.push(args); return { ok: true }; };
        const a = actor(); a.uuid = "Actor.act-1"; a.system.mount = { uuid: "Actor.current-mount" };

        await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", asMount: true }),
          a, { item, bindMountFn });

        expect(bindCalls[0][0]).toBe("Actor.current-mount");
      });

      it("ни R.mountUuid, ни текущего скакуна нет — ритуал всё равно проведён, демон никуда не вселён", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindCalls = [];
        const bindMountFn = async (...args) => bindCalls.push(args);

        const res = await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", asMount: true }),
          actor(), { item, bindMountFn });

        expect(res.success).toBe(true);
        expect(bindCalls).toEqual([]);
        expect(captured.chat[0].content).toContain("не выбраны");
      });

      it("bindMountFn сообщает об отказе (уже одержим) — причина видна в карточке", async () => {
        const item = { id: "r1", system: { noTest: true }, getFlag: () => undefined };
        const bindMountFn = async () => ({ ok: false, reason: "Этот скакун уже одержим." });

        await castRitual(
          baseR({ type: "summon", demonName: "Джаггернаут", asMount: true, mountUuid: "Actor.mount-1" }),
          actor(), { item, bindMountFn });

        expect(captured.chat[0].content).toContain("уже одержим");
      });
    });
  });
});

describe("confirmUnmetRequirements", () => {
  it("спрашивает подтверждение через Dialog.confirm и возвращает ответ", async () => {
    captured.confirmAnswer = false;
    const ok = await confirmUnmetRequirements({ name: "Каэль" }, ["Раса: Друкхари"]);
    expect(ok).toBe(false);
    expect(captured.dialog.title).toContain("не выполнены");
  });
});

// Вкладка «Ритуалы» окна Завесы — тонкая обёртка над ritualThreshold/castRitual
// (см. заголовок файла): проверяем только то, что своё у обёртки (выбор
// Ритуалиста/его предмета, гейт требований через тот же checkRequirements),
// не переповторяя саму математику порога — та уже покрыта выше.
describe("вкладка «Ритуалы» (VeilMystic._ritualData/_castRitual)", () => {
  const raceGroup = (...raceKeys) => ({
    id: "g", operator: "AND",
    entries: raceKeys.map((raceKey, n) => ({ id: `e${n}`, kind: "reqRace", raceKey }))
  });
  const ritualItem = (id, name, flags = {}) => ({
    id, name, type: "ritual", system: { testChar: "int", testMod: -20 },
    getFlag: (_scope, key) => flags[key]
  });

  /** Ритуалист на сцене: раса человек, один-два ритуала на листе. */
  function ritualist(items) {
    const list = [...items];
    list.get = id => list.find(i => i.id === id) ?? null;
    return {
      id: "act-1", name: "Каэль Ворн", type: "character",
      system: { race: "human", characteristics: { int: { total: 40 } }, skills: {}, groupSkills: {} },
      items: list
    };
  }

  /** Консоль без приложения: только то, что читают _ritualData/_castRitual. */
  function consoleFor(actor, ritual = {}) {
    globalThis.game.actors = { get: id => (actor.id === id ? actor : null) };
    return {
      ritual: { ritualistId: actor.id, itemId: "", name: "", type: "summon",
                skillValue: "", testChar: "", gmMod: -20, assistants: 0, assistBonus: 10,
                summon: {}, curseFam: "close", curseSymp: {}, numerology: {}, numMod: 0,
                psyker: false, psykerBonus: 0, aversionPerFail: 5, ...ritual },
      _ritualActors: () => [{ id: actor.id, name: actor.name }],
      render: () => {}
    };
  }

  const dataOf = ctx => VeilMystic.prototype._ritualData.call(ctx);
  const castOf = ctx => VeilMystic.prototype._castRitual.call(ctx);

  it("ритуал не выбран — гейта нет, ведём вручную", () => {
    const actor = ritualist([ritualItem("r1", "Зов", { req: [raceGroup("drukhari")] })]);
    const d = dataOf(consoleFor(actor));

    expect(d.reqOk).toBe(true);
    expect(d.ritualItems.map(r => r.name)).toEqual(["Зов"]);
  });

  it("выбран ритуал, требования не выполнены — гейт называет причину", () => {
    const actor = ritualist([ritualItem("r1", "Зов", { req: [raceGroup("drukhari")] })]);
    const d = dataOf(consoleFor(actor, { itemId: "r1" }));

    expect(d.reqOk).toBe(false);
    expect(d.reqFailed).toEqual(["Раса: Друкхари"]);
  });

  it("ритуал чужого актора выбранным не остаётся", () => {
    const actor = ritualist([ritualItem("r1", "Зов")]);
    const ctx = consoleFor(actor, { itemId: "чужой-ритуал" });
    const d = dataOf(ctx);

    expect(ctx.ritual.itemId).toBe("");
    expect(d.ritualItems.every(r => !r.selected)).toBe(true);
  });

  it("_castRitual делегирует в castRitual с выбранным предметом — карточка в чат", async () => {
    const actor = ritualist([ritualItem("r1", "Зов")]);
    const ctx = consoleFor(actor, { itemId: "r1", gmMod: 50 });
    captured.dice = [1]; // порог заведомо высокий (gmMod +50) — гарантированный успех

    await castOf(ctx);

    expect(captured.chat.length).toBe(1);
    expect(captured.chat[0].content).toContain("Ритуал удался");
  });

  it("без выбранного Ритуалиста _castRitual предупреждает и не бросает", async () => {
    const ctx = consoleFor(ritualist([]));
    ctx.ritual.ritualistId = "";
    globalThis.game.actors = { get: () => null };

    await castOf(ctx);

    expect(captured.warnings.length).toBe(1);
    expect(captured.rolls).toEqual([]);
  });
});
