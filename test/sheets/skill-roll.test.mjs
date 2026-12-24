// Строки 10–11 таблицы сверки (docs/checks/stage-2.md) и фаза 4 конвейера:
// сложение галочек в диалоге, бонус снятого шлема, штраф Усталости и итоговый
// порог броска.
//
// Заглушка Foundry нужна дважды: лист наследует класс приложения при загрузке
// модуля, а диалог броска — это DialogV2, кнопку которого тест жмёт через
// captured.press. Сам расчёт порога заглушку не задействует.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured, sheetOf, fakeForm, checkbox } from "../support/foundry-stub.mjs";
import { packDocById } from "../support/pack-doc.mjs";

// Динамический импорт: глобали Foundry должны быть на месте раньше листа.
const { WarhammerCharacterSheet, onSkillRoll } = await import("../../module/sheets/actor-sheet.mjs");

const sheet = system => sheetOf(WarhammerCharacterSheet, {
  characteristics: { int: { total: 40 }, ag: { total: 35 }, fel: { total: 30 }, t: { total: 45, bonus: 4 } },
  fatigue: { value: 0 },
  ...system
});

/** Отмеченное в меню «Условие или поправка». */
const TICKED = "#test-menu [data-value]:checked";

/** Открыть диалог броска и нажать «Бросок» с заданными полями и галочками. */
async function pressRoll(system, fields = {}, checks = {}) {
  const promise = sheet(system)._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" });
  await captured.press("roll", fakeForm({
    "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0", ...fields
  }, checks));
  return promise;
}

beforeEach(resetCaptured);

describe("сложение галочек в диалоге броска", () => {
  it("ручной модификатор проходит как есть", async () => {
    expect(await pressRoll({}, { "#skill-modifier": "10" })).toMatchObject({ modifier: 10, target: 45 });
  });

  it("три источника складываются: Происхождение, предмет, правило", async () => {
    const { modifier } = await pressRoll({}, {}, {
      [TICKED]: [checkbox(20), checkbox(5), checkbox(10)]
    });
    expect(modifier).toBe(35);
  });

  it("«ополовинить штраф» ополовинивает отрицательный итог", async () => {
    const { modifier } = await pressRoll({}, { "#skill-modifier": "-20" },
      { [TICKED]: [checkbox(0, true)] });
    expect(modifier).toBe(-10);
  });

  it("«ополовинить штраф» не трогает плюс", async () => {
    const { modifier } = await pressRoll({}, { "#skill-modifier": "20" },
      { [TICKED]: [checkbox(0, true)] });
    expect(modifier).toBe(20);
  });

  it("ополовинивание округляется в пользу персонажа: −25 даёт −12", async () => {
    const { modifier } = await pressRoll({}, { "#skill-modifier": "-25" },
      { [TICKED]: [checkbox(0, true)] });
    expect(modifier).toBe(-12);
  });

  it("галочка правила доходит от реестра до разметки диалога", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "x", label: "Проверочное правило", effects: [{ kind: "rollBonus", target: "skill:medicae", value: 10 }] }
    ]);
    try {
      sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" });
      expect(captured.dialog.content).toMatch(/class="own-mod" data-value="10" data-rule-id="x"[^>]*data-name="Проверочное правило"/);
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });

  // wdbc-1rno: обычный тест Навыка раньше вообще не нёс targetActor — правила
  // вида «противник ПРОТИВ персонажа» (targetHasTrait, module/rules/
  // predicates.mjs — уже существовал, но был мёртв за пределами атак,
  // attack-dialog.mjs) не могли сработать. Теперь _showSkillRollDialog берёт
  // первый выбранный таргет сцены (game.user.targets), тем же приёмом.
  it("targetHasTrait доходит до галочки диалога, когда есть выбранный таргет", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "x", label: "Синэстезия: цель", when: { targetHasTrait: "Synesthesia" },
        effects: [{ kind: "rollBonus", target: "skill:scrutiny", value: -20 }] }
    ]);
    const targetActor = { items: [{ type: "mutation", name: "Synesthesia" }] };
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: targetActor }]) };
    try {
      sheet({})._showSkillRollDialog("Пристальность", 45, "per", false, { skill: "scrutiny" });
      expect(captured.dialog.content).toContain('data-value="-20"');
    } finally {
      globalThis.game.user = { ...globalThis.game.user, targets: new Set() };
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });

  it("без выбранного таргета та же галочка не появляется", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "x", label: "Синэстезия: цель", when: { targetHasTrait: "Synesthesia" },
        effects: [{ kind: "rollBonus", target: "skill:scrutiny", value: -20 }] }
    ]);
    globalThis.game.user = { ...globalThis.game.user, targets: new Set() };
    try {
      sheet({})._showSkillRollDialog("Пристальность", 45, "per", false, { skill: "scrutiny" });
      expect(captured.dialog.content).not.toContain("Синэстезия: цель");
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });
});

// Lord of the Exodites (wdbc-zepq): встречные Запугивание/Пытки — тесты
// Морали по книге. Диалог не знает заранее, встречным ли будет тест, поэтому
// область "morale" включается для любого броска этими двумя навыками.
describe("область Морали для Запугивания/Допроса (wdbc-zepq)", () => {
  it("правило с областью morale видно в диалоге Запугивания, но не Медицины", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "x", label: "Аура Владыки", effects: [{ kind: "rollBonus", target: "morale", value: 30 }] }
    ]);
    try {
      sheet({})._showSkillRollDialog("Запугивание", 40, "wp", false, { skill: "intimidate" });
      expect(captured.dialog.content).toContain("Аура Владыки");

      sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" });
      expect(captured.dialog.content).not.toContain("Аура Владыки");
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });

  it("то же правило видно и для Допроса (interrogate)", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "x", label: "Аура Владыки", effects: [{ kind: "rollBonus", target: "morale", value: 30 }] }
    ]);
    try {
      sheet({})._showSkillRollDialog("Допрос", 40, "int", false, { skill: "interrogate" });
      expect(captured.dialog.content).toContain("Аура Владыки");
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });
});

describe("итоговый порог броска", () => {
  /** Провести бросок навыка целиком и вернуть карточку из чата. */
  async function rollSkill(system, { roll = 50, modifier = "0" } = {}) {
    const s = sheet(system);
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.nextRoll = roll;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": modifier
    }));
    await promise;
    return captured.chat.at(-1)?.content ?? "";
  }

  it("бросается один d100", async () => {
    await rollSkill({});
    expect(captured.rolls).toEqual(["1d100"]);
  });

  it("порог складывает цель и модификатор", async () => {
    const card = await rollSkill({}, { modifier: "10" });
    expect(card).toContain("<label>Порог</label><b>55</b>");
  });

  it("Усталость видна в карточке и снижает порог", async () => {
    const card = await rollSkill({ fatigue: { value: 1 } });
    expect(card).toContain("😓 Усталость");
    expect(card).toContain("<label>Порог</label><b>35</b>");
  });

  it("успех и провал считаются от итогового порога", async () => {
    expect(await rollSkill({}, { roll: 45 })).toContain("Успех");
    expect(await rollSkill({}, { roll: 46 })).toContain("Провал");
  });
});

describe("Вид теста: любой тест можно переключить (стр. 25-26)", () => {
  /** Провести бросок навыка с произвольными полями/галочками и вернуть карточку и лист. */
  async function rollSkillWith(system, { roll = 50, fields = {}, checks = {} } = {}) {
    const s = sheet(system);
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.nextRoll = roll;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0", ...fields
    }, checks));
    await promise;
    return { content: captured.chat.at(-1)?.content ?? "", sheet: s };
  }

  // wdbc-y9i8: диалог Комбинированного теперь строит второй Предел из
  // полноценного столбца Б (свой Навык/Характеристика, своя Сложность, свой
  // Модификатор), а не из одной строки «Второй тест» с ручным Пределом.
  it("Комбинированный: Порог — наименьший из двух (второй столбец — своя Характеристика)", async () => {
    const { content } = await rollSkillWith({ characteristics: { int: { total: 40 }, ag: { total: 20 } } }, {
      roll: 25,
      fields: {
        "#kind-combined": true,
        "#cmb-b-target-select": "char:ag", "#cmb-b-char-select": "ag", "#cmb-b-modifier": "0"
      }
    });
    // 25 меньше исходного Предела 45 (был бы Успех), но больше второго Предела
    // 20, взятого как итоговый — тест проваливается.
    expect(content).toContain("Комбинированный");
    expect(content).toContain("итоговый Порог <b>20</b>");
    expect(content).toContain("Провал");
    // Имя второго столбца — реальная Характеристика, а не пустая подпись.
    expect(content).toContain("Ловкость");
  });

  it("Комбинированный: второй столбец — Навык (не голая Характеристика), с собственным Модификатором", async () => {
    const { content } = await rollSkillWith({ skills: { medicae: { total: 50 } } }, {
      roll: 60,
      fields: {
        "#kind-combined": true,
        "#cmb-b-target-select": "skill:medicae", "#cmb-b-char-select": "int", "#cmb-b-modifier": "10"
      }
    });
    // Столбец А: 45. Столбец Б: 50+10=60 → min(45,60)=45, тест успешен на 60.
    expect(content).toContain("итоговый Порог <b>45</b>");
    expect(content).toContain("Медицина");
    expect(content).toContain("Провал"); // 60 > 45
  });

  it("Расширенный: банк Успехов копится на акторе между бросками", async () => {
    const s = sheet({});
    const fields = { "#kind-extended": true, "#extended-label": "Вязь Зарока", "#extended-goal": "10" };
    const roll = async rv => {
      const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
      captured.nextRoll = rv;
      await captured.press("roll", fakeForm({
        "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0", ...fields
      }));
      await promise;
      return captured.chat.at(-1)?.content ?? "";
    };

    const first = await roll(35);
    // Успех: 45-35=10 запаса → 1 полный десяток + 1 = 2 степени = +2 к банку.
    expect(first).toContain("Банк <b>2</b>/10");
    // label/testKey (wdbc-nysl) — панель «Расширенные тесты» на вкладке
    // ПОКАЗАТЕЛИ читает их для «Переоткрыть»: skill:medicae — из rollContext
    // {skill: "medicae"}, с которым позван _rollSkill выше.
    expect(s.actor.getFlag("warhammer-dbc", "extendedTests.вязь_зарока"))
      .toEqual({ accumulated: 2, target: 10, label: "Вязь Зарока", testKey: "skill:medicae" });

    // Тот же лист, тот же актор — второй бросок продолжает банк, а не начинает заново.
    const second = await roll(25);
    expect(second).toContain("Банк <b>5</b>/10");
    expect(s.actor.getFlag("warhammer-dbc", "extendedTests.вязь_зарока"))
      .toEqual({ accumulated: 5, target: 10, label: "Вязь Зарока", testKey: "skill:medicae" });
  });

  it("Встречный: с известным броском соперника карточка сама объявляет победителя", async () => {
    const { content } = await rollSkillWith({}, {
      roll: 30,
      fields: { "#kind-opposed": true, "#opposed-threshold": "50", "#opposed-roll": "60" }
    });
    // Мои 2 степени успеха против его 2 степеней провала → margin 2-(-2)=4.
    expect(content).toContain("Вы побеждаете");
    expect(content).toContain("margin <b>4</b>");
  });

  it("Встречный: соперник не указан — карточка помечена как половина теста, сравнения нет", async () => {
    const { content } = await rollSkillWith({}, { fields: { "#kind-opposed": true } });
    expect(content).toContain("Встречный");
    expect(content).not.toContain("побеждает");
  });
});

describe("Сложность: единая таблица, отдельная строка в карточке", () => {
  async function rollSkillWith(system, { roll = 50, fields = {} } = {}) {
    const s = sheet(system);
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.nextRoll = roll;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0", ...fields
    }));
    await promise;
    return captured.chat.at(-1)?.content ?? "";
  }

  it("выбранная Сложность входит в Порог и показана своей строкой", async () => {
    const content = await rollSkillWith({}, { roll: 30, fields: { "#test-difficulty": "-20" } });
    expect(content).toContain("<label>Порог</label><b>25</b>");
    expect(content).toContain("-20 (📊 Сложность)");
    expect(content).toContain("Провал");
  });
});

describe("Критические Успехи и Провалы (стр. 25)", () => {
  async function rollSkillWith(system, { roll = 50 } = {}) {
    const s = sheet(system);
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.nextRoll = roll;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0"
    }));
    await promise;
    return captured.chat.at(-1)?.content ?? "";
  }

  it("натуральный бросок 1-5 — Критический Успех, независимо от Предела", () => {
    return rollSkillWith({}, { roll: 4 }).then(content =>
      expect(content).toContain("Критический Успех"));
  });

  it("натуральный бросок 96-100 — Критический Провал", () => {
    return rollSkillWith({}, { roll: 97 }).then(content =>
      expect(content).toContain("Критический Провал"));
  });

  it("вне диапазона — крит-строки нет", () => {
    return rollSkillWith({}, { roll: 50 }).then(content =>
      expect(content).not.toContain("Критический"));
  });
});

describe("Кубик: Преимущество/Помеха доступны на любом тесте (стр. 26)", () => {
  it("Преимущество бросает дважды и берёт меньший (лучший на d100)", async () => {
    const s = sheet({});
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.dice = [80, 20];
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0"
    }, { ".dice-mode-opt:checked": [{ value: "advantage" }] }));
    await promise;
    expect(captured.rolls).toEqual(["1d100", "1d100"]);
    expect(captured.chat.at(-1)?.content).toContain("<label>Бросок</label><b>20</b>");
  });

  it("Помеха берёт больший", async () => {
    const s = sheet({});
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" });
    captured.dice = [80, 20];
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0"
    }, { ".dice-mode-opt:checked": [{ value: "disadvantage" }] }));
    await promise;
    expect(captured.chat.at(-1)?.content).toContain("<label>Бросок</label><b>80</b>");
  });
});

describe("Кубик «Выбрать самому» (стр. 26)", () => {
  const pick = (fields = {}, checks = {}) => pressRoll({}, fields, { ".dice-mode-opt:checked": [{ value: "ask" }], ...checks });

  it("два броска, а какой оставить, спрашивает окно выбора", async () => {
    expect(await pick()).toMatchObject({ confirmPick: true, reroll: { rolls: 2, mode: "keepBest" } });
  });

  it("именной переброс уже даёт второй бросок, третьего нет", async () => {
    const named = { dataset: { idx: "0", mode: "keepBest", rolls: "2" }, text: "Локус (лучший из 2)" };
    const result = await pick({}, { ".rule-reroll-opt:checked": [named] });
    expect(result).toMatchObject({ confirmPick: true, reroll: { rolls: 2, label: "Локус (лучший из 2)" } });
  });
});

// presetModifier (wdbc-5vf4, тест Сопротивления психосилы) — genericTest
// (hooks.mjs) прокидывает число из payload делегирования в готовое поле
// «Модификатор», чтобы цели не приходилось держать его в уме и вписывать
// самой. Обычный input, значение по-прежнему можно поменять — не галочка.
describe("presetModifier: готовый модификатор предзаполняет поле диалога", () => {
  it("_rollCharacteristic передаёт presetModifier как начальное значение #skill-modifier", () => {
    const s = sheet({});
    s._rollCharacteristic("Стойкость", "T", 45, "t", true, { presetModifier: -5 });
    expect(captured.dialog.content).toMatch(/id="skill-modifier"[^>]* value="-5"/);
  });

  it("без presetModifier поле остаётся 0, как раньше", () => {
    const s = sheet({});
    s._rollCharacteristic("Стойкость", "T", 45, "t", true);
    expect(captured.dialog.content).toMatch(/id="skill-modifier"[^>]* value="0"/);
  });
});

describe("регрессия: тест Характеристики теперь тоже уважает переброс/Кубик", () => {
  // Ревизия главы «Тесты» нашла, что _rollCharacteristic полностью игнорировал
  // result.reroll — диалог показывал переброс, а бросок всегда был одиночным.
  it("Преимущество даёт два броска и на тесте Характеристики, а не только Навыка", async () => {
    const s = sheet({});
    const promise = s._rollCharacteristic("Ловкость", "Ag", 45, "ag", true);
    captured.dice = [90, 10];
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0"
    }, { ".dice-mode-opt:checked": [{ value: "advantage" }] }));
    await promise;
    expect(captured.rolls).toEqual(["1d100", "1d100"]);
    expect(captured.chat.at(-1)?.content).toContain("<label>Бросок</label><b>10</b>");
  });
});

// wdbc-uez7: та же кнопка «Делегировать», что теперь есть у любого обычного
// теста (Навык/Характеристика) — исполнитель бросает СВОИМ листом (this.actor
// в _showSkillRollDialog/_rollSkill/_rollCharacteristic — уже сам executor,
// см. hooks.mjs::registerDelegatedTestOpener("genericTest", ...)), а
// Таланты/Черты effectTargetActor с областью ":recipient" поднимают/снижают
// Порог — не иначе, чем у Лечения (healing.mjs::patientHealingMod).
function effectTarget(name, { items = [] } = {}) {
  const updates = [];
  const flags = {};
  const actor = {
    id: `${name}-stub`, name, items,
    system: { characteristics: {} },
    effects: [],
    update: async data => { updates.push(data); return data; },
    getFlag: (ns, key) => flags[`${ns}.${key}`],
    setFlag: async (ns, key, value) => { flags[`${ns}.${key}`] = value; return value; },
    // wdbc-tqfj: applyConditionWithDuration заводит ActiveEffect со сроком —
    // минимальный стенд, тот же приём, что test/combat/condition-effects.test.mjs.
    async createEmbeddedDocuments(_type, docs) {
      const made = docs.map(d => ({ ...d, update: async () => {}, delete: async () => {} }));
      actor.effects.push(...made);
      return made;
    },
    updates
  };
  return actor;
}

describe("делегированный тест (wdbc-uez7): _showSkillRollDialog с effectTargetActor", () => {
  it("без effectTargetActor — поведение не меняется: нет заметки, «Цель» — как раньше", async () => {
    const promise = sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" });
    expect(captured.dialog.content).not.toContain("бросаете листом");
    await captured.press("roll", fakeForm());
    expect(await promise).toMatchObject({ target: 45 });
  });

  it("с effectTargetActor — заметка «За …», Порог поднимается модификатором цели (:recipient)", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } = await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "pain-tol", label: "Высокий болевой порог",
        effects: [{ kind: "rollBonus", target: "skill:medicae:recipient", value: 10 }] }
    ]);
    try {
      const patient = effectTarget("Пациент");
      const promise = sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" }, "base", { effectTargetActor: patient });
      expect(captured.dialog.content).toContain("За <b>Пациент</b>, бросаете листом");
      await captured.press("roll", fakeForm());
      expect(await promise).toMatchObject({ target: 55 }); // 45 + 10
    } finally {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    }
  });

  it("effectTargetActor === this.actor (та же цель) не считается делегированием — заметки нет", () => {
    const s = sheet({});
    s._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" }, "base", { effectTargetActor: s.actor });
    expect(captured.dialog.content).not.toContain("бросаете листом");
  });

  it("кнопка «Делегировать» есть, когда effectTargetActor не задан; исчезает, когда это УЖЕ делегированный вызов", () => {
    sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" });
    expect(captured.dialog.buttons.some(b => b.action === "delegate")).toBe(true);

    const patient = effectTarget("Пациент");
    sheet({})._showSkillRollDialog("Медицина", 45, "int", false, { skill: "medicae" }, "base", { effectTargetActor: patient });
    expect(captured.dialog.buttons.some(b => b.action === "delegate")).toBe(false);
  });
});

describe("делегированный тест (wdbc-uez7): _rollSkill/_rollCharacteristic маршрутизируют последствия на effectTargetActor", () => {
  it("_rollSkill: Банк Расширенного теста пишется на effectTargetActor, не на исполнителя; карточка называет цель", async () => {
    const patient = effectTarget("Пациент");
    const s = sheet({});
    const promise = s._rollSkill("Медицина", 45, "int", { skill: "medicae" }, { effectTargetActor: patient });
    captured.nextRoll = 10; // eff=45, 10<=45 успех
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-extended": true,
      "#extended-goal": "5", "#extended-label": "Медицина"
    }));
    await promise;

    // Банк Расширенного — на пациенте (effectTargetActor), не на исполнителе.
    expect(await patient.getFlag("warhammer-dbc", "extendedTests.медицина")).toBeTruthy();
    expect(captured.chat.at(-1)?.content).toContain("— за Пациент");
  });

  it("_rollCharacteristic: то же самое — исход применяется к effectTargetActor, карточка называет цель", async () => {
    const patient = effectTarget("Пациент");
    const s = sheet({});
    const promise = s._rollCharacteristic("Воля", "WP", 45, "wp", true, { effectTargetActor: patient });
    captured.nextRoll = 10;
    await captured.press("roll", fakeForm({ "#skill-target": "45", "#skill-modifier": "0" }));
    await promise;
    expect(captured.chat.at(-1)?.content).toContain("— за Пациент");
  });
});

// wdbc-tqfj: onFailItemUuid — тот же genericTest-канал, что делегированный
// тест выше, но с третьим полем: предмет-источник теста Сопротивления
// (Choir of Poxes), чьи onTargetFail-записи накладывают Состояние
// effectTargetActor ПРИ ПРОВАЛЕ. Само чтение Mechanics уже покрыто
// test/rules/on-target-fail.test.mjs — здесь только проводка через
// _rollCharacteristic/_runTest (actor-sheet.mjs).
describe("onFailItemUuid (wdbc-tqfj): _rollCharacteristic доводит до applyOnTargetFailConditions", () => {
  const realFromUuid = globalThis.fromUuid;
  afterEach(() => { globalThis.fromUuid = realFromUuid; });

  function choirItem() {
    const item = {
      uuid: "Item.choir", actor: null,
      flags: { "warhammer-dbc": { mechanics: [{ id: "g1", operator: "AND", entries: [
        { id: "e1", kind: "condition", condMode: "onTargetFail", condKey: "stunned", condLevel: "1" }
      ] }] } }
    };
    globalThis.fromUuid = async u => (u === item.uuid ? item : null);
    return item;
  }

  it("провал цели — карточка называет наложенное Состояние", async () => {
    choirItem();
    const target = effectTarget("Цель");
    const s = sheet({});
    const promise = s._rollCharacteristic("Сопротивление", "T", 45, "t", true,
      { effectTargetActor: target, onFailItemUuid: "Item.choir" });
    captured.nextRoll = 90; // 90 > 45 — провал
    await captured.press("roll", fakeForm({ "#skill-target": "45", "#skill-modifier": "0" }));
    await promise;
    const content = captured.chat.at(-1)?.content;
    expect(content).toContain("Провал");
    expect(content).toContain("Состояние наложено");
    expect(content).toContain("Оглушение");
  });

  it("успех цели — Mechanics предмета не читается, Состояние не накладывается", async () => {
    let called = false;
    globalThis.fromUuid = async () => { called = true; return null; };
    const target = effectTarget("Цель");
    const s = sheet({});
    const promise = s._rollCharacteristic("Сопротивление", "T", 45, "t", true,
      { effectTargetActor: target, onFailItemUuid: "Item.choir" });
    captured.nextRoll = 10; // 10 <= 45 — успех
    await captured.press("roll", fakeForm({ "#skill-target": "45", "#skill-modifier": "0" }));
    await promise;
    expect(called).toBe(false);
    expect(captured.chat.at(-1)?.content).not.toContain("Состояние наложено");
  });

  it("без onFailItemUuid (обычный делегированный/личный тест Характеристики) — fromUuid не зовётся, поведение прежнее", async () => {
    let called = false;
    globalThis.fromUuid = async () => { called = true; return null; };
    const target = effectTarget("Цель");
    const s = sheet({});
    const promise = s._rollCharacteristic("Воля", "WP", 45, "wp", true, { effectTargetActor: target });
    captured.nextRoll = 90;
    await captured.press("roll", fakeForm({ "#skill-target": "45", "#skill-modifier": "0" }));
    await promise;
    expect(called).toBe(false);
  });
});

// wdbc-j814: авто-встречный тест — соперник берётся из game.user.targets,
// выбор «ваша цель на сцене» заменяет ручной ввод Порога/Броска соперника.
describe("авто-встречный тест (wdbc-j814)", () => {
  const realFromUuid = globalThis.fromUuid;
  const realUsers = globalThis.game.users;

  afterEach(() => {
    globalThis.fromUuid = realFromUuid;
    globalThis.game.user = { ...globalThis.game.user, targets: new Set() };
    globalThis.game.users = realUsers;
  });

  /** Соперник-NPC: без testUserPermission — activeOwnerOf всегда вернёт null. */
  function npcOpponent(name, { skills = {}, characteristics = {} } = {}) {
    const opp = { id: `${name}-stub`, uuid: `Actor.${name}-stub`, name,
      system: { skills, characteristics } };
    globalThis.fromUuid = async uuid => (uuid === opp.uuid ? opp : null);
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: opp }]) };
    return opp;
  }

  /** Соперник-игрок: testUserPermission совпадает с активным пользователем в game.users. */
  function playerOpponent(name) {
    const owner = { id: "u1", name: "ИгрокСоперника", active: true };
    globalThis.game.users = Object.assign([owner], { players: [owner] });
    const opp = { id: `${name}-stub`, uuid: `Actor.${name}-stub`, name,
      system: { skills: {}, characteristics: {} },
      testUserPermission: (u, level) => level === "OWNER" && u.id === owner.id };
    globalThis.fromUuid = async uuid => (uuid === opp.uuid ? opp : null);
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: opp }]) };
    return { opp, owner };
  }

  it("NPC без активного владельца: галочка сразу даёт готовый результат — одно сообщение, opposedLine заполнена", async () => {
    // Книга: против Запугивания — тест Морали, то есть Сила Воли (rules/opposed-skill.mjs).
    npcOpponent("Драго", { characteristics: { wp: { total: 40 } } });
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    // Очередь кубов: первый d100 — мой бросок (rollD100WithReroll), второй —
    // соперника (_resolveOpposedAuto), в этом порядке их и зовёт _rollSkill.
    captured.dice = [20, 60]; // мой 20<=45 успех, его 60>40 провал
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-opposed": true, "#opposed-foe": "target"
    }));
    await promise;

    expect(captured.chat).toHaveLength(1);
    const content = captured.chat[0].content;
    expect(content).toContain("Вы побеждаете");
    expect(content).not.toContain("Ждём встречный бросок");
  });

  it("мутация: неверный resolveOpposed/skillTotal должен уронить проверку margin/победителя", async () => {
    npcOpponent("Драго", { characteristics: { wp: { total: 999 } } }); // заведомо гарантированный проигрыш инициатора
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    captured.dice = [20, 21]; // мой 20<=45 успех, но соперник при пороге 999 громит степенью
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-opposed": true, "#opposed-foe": "target"
    }));
    await promise;
    // Соперник (Порог 999, почти гарантированный высокий Успех) должен
    // побеждать — если резолвер сломан (например, всегда "mine"), тест падает.
    expect(captured.chat[0].content).toContain("Соперник побеждает");
  });

  it("соперник с активным владельцем: моё сообщение без opposedLine, но с «Ждём…», плюс отдельный делегированный запрос с моими цифрами", async () => {
    playerOpponent("Ксерксот");
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    captured.nextRoll = 20;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-opposed": true, "#opposed-foe": "target"
    }));
    await promise;

    expect(captured.chat).toHaveLength(2);
    expect(captured.chat[0].content).toContain("Ждём встречный бросок");
    expect(captured.chat[0].content).not.toContain("Побеждает");

    const requestCard = captured.chat[1];
    expect(requestCard.flags?.["warhammer-dbc"]?.delegatedTest?.kind).toBe("opposedResponse");
    const payload = requestCard.flags["warhammer-dbc"].delegatedTest;
    expect(payload.initiatorSide).toMatchObject({ threshold: 45, roll: 20 });
  });

  it("«Система, сразу»: за соперника с активным владельцем бросает система, запрос ему не уходит", async () => {
    const { opp } = playerOpponent("Ксерксот");
    opp.system.characteristics.wp = { total: 40 };
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    captured.dice = [20, 60];
    await captured.press("roll", fakeForm({ "#kind-opposed": true, "#opposed-foe": "target", "#opposed-who": "system" }));
    await promise;
    expect(captured.chat).toHaveLength(1);
    expect(captured.chat[0].content).toContain("Вы побеждаете");
  });

  it("«Чем отвечает»: выбранная Характеристика заменяет книжную", async () => {
    npcOpponent("Драго", { characteristics: { wp: { total: 999 }, s: { total: 10 } } });
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    captured.dice = [20, 60]; // 60 против Силы 10 провал, против Воли 999 был бы успех
    await captured.press("roll", fakeForm({ "#kind-opposed": true, "#opposed-foe": "target", "#opposed-counter-char": "s" }));
    await promise;
    expect(captured.chat[0].content).toContain("Вы побеждаете");
    expect(captured.chat[0].content).toContain("Соперник отвечает: Сила");
  });

  it("«Сравнить самим»: вписанные раньше числа соперника в бросок не идут", async () => {
    npcOpponent("Драго");
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 45, "wp", { skill: "intimidate" });
    captured.nextRoll = 20;
    await captured.press("roll", fakeForm({ "#kind-opposed": true, "#opposed-foe": "none", "#opposed-threshold": "50", "#opposed-roll": "60" }));
    await promise;
    expect(captured.chat).toHaveLength(1);
    expect(captured.chat[0].content).not.toContain("побеждает");
  });

  it("Скрытность: соперник-NPC отвечает Внимательностью, а не Скрытностью (книга, стр. 61)", async () => {
    npcOpponent("Часовой", { skills: { stealth: { total: 999 }, awareness: { total: 10 } } });
    const s = sheet({});
    const promise = s._rollSkill("Скрытность", 45, "ag", { skill: "stealth" });
    captured.dice = [20, 60]; // мой 20<=45 успех; его 60 против Внимательности 10 — провал
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-opposed": true, "#opposed-foe": "target"
    }));
    await promise;
    const content = captured.chat[0].content;
    expect(content).toContain("Вы побеждаете");
    expect(content).toContain("Соперник отвечает: Внимательность");
  });

  it("Очарование: соперник-игрок получает запрос на тест Силы Воли, а сторона инициатора — со своей Характеристикой", async () => {
    playerOpponent("Ксерксот");
    const s = sheet({});
    const promise = s._rollSkill("Очарование", 45, "fel", { skill: "charm" });
    captured.nextRoll = 20;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-modifier": "0", "#kind-opposed": true, "#opposed-foe": "target"
    }));
    await promise;
    const payload = captured.chat[1].flags["warhammer-dbc"].delegatedTest;
    expect(payload).toMatchObject({ testKind: "characteristic", skillKey: null, charKey: "wp", hideCharSelect: true });
    expect(payload.initiatorSide).toMatchObject({ threshold: 45, roll: 20 });
  });

  it("кнопка «Делегировать» отсутствует, когда opposedRequest задан (ответ соперника не делегируется дальше)", () => {
    const s = sheet({});
    s._showSkillRollDialog("Запугивание", 45, "wp", false, { skill: "intimidate" }, "base", {
      opposedRequest: { initiatorName: "Иван", initiatorSide: { threshold: 40, roll: 30, success: true, deg: 1 }, safe: false }
    });
    expect(captured.dialog.buttons.some(b => b.action === "delegate")).toBe(false);
  });

  it("ответ соперника (opposedRequest): публикует карточку сравнения с готовым победителем", async () => {
    const s = sheet({});
    const promise = s._rollSkill("Запугивание", 50, "wp", { skill: "intimidate" }, {
      opposedRequest: { initiatorName: "Иван", initiatorSide: { threshold: 40, roll: 35, success: true, deg: 1 }, safe: false }
    });
    captured.nextRoll = 5; // 5 <= 50 — большой успех, должен побеждать
    await captured.press("roll", fakeForm({ "#skill-target": "50", "#skill-modifier": "0" }));
    await promise;
    const content = captured.chat.at(-1)?.content ?? "";
    expect(content).toContain("⚔");
    expect(content).toContain("Иван");
  });

  // Personal Adaptation/Персональная Адаптация (wdbc-1rno, Тзинч): ответчик
  // применяет накопленный бонус к СВОЕМУ Порогу против уже известного
  // инициатора (initiatorUuid, module/hooks.mjs::"opposedResponse") и растит
  // запись дальше — растёт независимо от исхода этого конкретного сравнения.
  it("ответчик с Персональной Адаптацией: накопленный бонус поднимает Порог и растёт дальше", async () => {
    const { registerRuleSource, clearRuleSources, getRuleSources } =
      await import("../../module/rules/sources.mjs");
    const saved = getRuleSources();
    const initiator = { id: "init-1", uuid: "Actor.init-1", name: "Иван" };
    globalThis.fromUuid = async uuid => (uuid === initiator.uuid ? initiator : null);

    const s = sheet({ corruptionBonus: 5 }); // cap = ⌈5/2⌉×5 = 15, довольно для роста до 15
    registerRuleSource("test", a => a === s.actor
      ? [{ id: "test.personalAdaptation", when: {},
           effects: [{ kind: "grantFlag", target: "gift.tzeentch.personalAdaptation" }] }]
      : []);
    await s.actor.setFlag("warhammer-dbc", "personalAdaptationBonuses",
      [{ targetUuid: initiator.uuid, bonus: 10, expiresAt: 999999999999 }]);

    // Без бонуса 45 > 40 — провал; с бонусом +10 Порог 50, 45<=50 — успех.
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" }, {
      opposedRequest: { initiatorName: "Иван", initiatorUuid: initiator.uuid,
        initiatorSide: { threshold: 40, roll: 35, success: true, deg: 1 }, safe: false }
    });
    captured.nextRoll = 45;
    await captured.press("roll", fakeForm({ "#skill-target": "40", "#skill-modifier": "0" }));
    await promise;

    const content = captured.chat.at(-1)?.content ?? "";
    expect(content).toContain("Персональная Адаптация");
    expect(content).toContain("+10");
    expect(content).toContain("Порог <b>50</b>");
    const list = s.actor.getFlag("warhammer-dbc", "personalAdaptationBonuses");
    expect(list.find(r => r.targetUuid === initiator.uuid).bonus).toBe(15);

    clearRuleSources();
    for (const [key, fn] of saved) registerRuleSource(key, fn);
  });
});

// Уравнитель / The Equalizer (wdbc-1rno.1, вторая половина Дара): «противник
// выступает атакующим во встречном тесте и его базовая Характеристика выше».
// s.actor в этих тестах — «противник» по формулировке книги (тот, у кого
// проверяют характеристику и кого штрафуют), targetActor — носитель Дара.
// Переброс навязан БЕЗ СПРОСА тому, кто катает (s.actor), тем же приоритетом,
// что уже даёт sheets/attack/dialog.mjs первой половине (атака). Здесь —
// точка принудительного применения в общем диалоге Навыка/Характеристики
// (_runTest, module/sheets/actor-sheet.mjs).
describe("Уравнитель / The Equalizer (wdbc-1rno.1): навязанный переброс на встречном тесте Навыка/Характеристики", () => {
  afterEach(() => {
    globalThis.fromUuid = undefined;
    globalThis.game.user = { ...globalThis.game.user, targets: new Set() };
  });

  /** Цель на сцене, несущая реальную запись Уравнителя (rerollWho:"opponent"). */
  function equalizerHolder(name, wpTotal) {
    const opp = {
      id: `${name}-stub`, uuid: `Actor.${name}-stub`, name,
      system: { skills: {}, characteristics: { wp: { total: wpTotal } } },
      items: [{ name: "The Equalizer / Уравнитель", flags: { "warhammer-dbc": { mechanics: [
        { id: "g1", operator: "AND", entries: [
          { id: "eq1", kind: "reroll", rerollScope: "all", rerollMode: "keepWorst", rerollWho: "opponent" }
        ] }
      ] } } }]
    };
    globalThis.fromUuid = async uuid => (uuid === opp.uuid ? opp : null);
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: opp }]) };
    return opp;
  }

  // Я (s.actor, катающий этот тест) играю роль «противника» по формулировке
  // книги — того, кого штрафует чужой Уравнитель. Штраф падает на МЕНЯ, когда
  // МОЯ базовая WP выше, чем у цели (носителя Дара) — ровно как в книге:
  // «противник, чья базовая Характеристика выше», а не наоборот.
  it("моя базовая WP выше цели (носителя Дара), тест Встречный — переброс форсируется (keepWorst), без моей галочки Кубика", async () => {
    equalizerHolder("Слабак", 20);
    const s = sheet({ characteristics: { wp: { total: 40 } } });
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" });
    captured.dice = [10, 90]; // keepWorst должен оставить 90, не 10
    await captured.press("roll", fakeForm({
      "#skill-target": "40", "#skill-modifier": "0", "#kind-opposed": true
    }));
    await promise;
    expect(captured.rolls).toEqual(["1d100", "1d100"]);
    expect(captured.chat.at(-1)?.content).toContain("<label>Бросок</label><b>90</b>");
  });

  it("моя базовая WP не выше цели — переброс НЕ навязывается, один бросок", async () => {
    equalizerHolder("Мортарион", 60);
    const s = sheet({ characteristics: { wp: { total: 40 } } });
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" });
    captured.nextRoll = 33;
    await captured.press("roll", fakeForm({
      "#skill-target": "40", "#skill-modifier": "0", "#kind-opposed": true
    }));
    await promise;
    expect(captured.rolls).toEqual(["1d100"]);
  });

  it("тест НЕ Встречный (kind base) — переброс не навязывается, даже если моя WP выше цели (RAW ограничивает встречным)", async () => {
    equalizerHolder("Слабак", 20);
    const s = sheet({ characteristics: { wp: { total: 40 } } });
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" });
    captured.nextRoll = 33;
    await captured.press("roll", fakeForm({ "#skill-target": "40", "#skill-modifier": "0" }));
    await promise;
    expect(captured.rolls).toEqual(["1d100"]);
  });

  it("навязанный переброс важнее МОЕГО собственного выбора Кубика (Преимущество/keepBest проигрывает)", async () => {
    equalizerHolder("Слабак", 20);
    const s = sheet({ characteristics: { wp: { total: 40 } } });
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" });
    captured.dice = [10, 90]; // keepBest (моё Преимущество) взял бы 10; форсированный keepWorst берёт 90
    await captured.press("roll", fakeForm({
      "#skill-target": "40", "#skill-modifier": "0", "#kind-opposed": true
    }, { ".dice-mode-opt:checked": [{ value: "advantage" }] }));
    await promise;
    expect(captured.chat.at(-1)?.content).toContain("<label>Бросок</label><b>90</b>");
  });

  it("на сцене нет цели — переброс не навязывается (ctx.targetActor пуст)", async () => {
    globalThis.game.user = { ...globalThis.game.user, targets: new Set() };
    const s = sheet({ characteristics: { wp: { total: 40 } } });
    const promise = s._rollSkill("Запугивание", 40, "wp", { skill: "intimidate" });
    captured.nextRoll = 33;
    await captured.press("roll", fakeForm({
      "#skill-target": "40", "#skill-modifier": "0", "#kind-opposed": true
    }));
    await promise;
    expect(captured.rolls).toEqual(["1d100"]);
  });
});

// Инфернальная Воля (wdbc-1rno.22): «любой тест Навыка» — и групповой тоже.
// Групповой Навык приходит на лист как {group, specialty} без skill
// (onSkillRoll), и исход теста должен это знать — иначе бросок Навыка
// Навигации выглядел бы для общего исхода как тест Характеристики Int.
describe("Инфернальная Воля: групповой Навык на листе — тест Навыка (wdbc-1rno.22)", () => {
  const doc =packDocById("packs-src/mutations/Общие_мутации", "vOiGjH4Hhao5ChM1");
  const mutation = { id: "m1", type: "mutation", name: doc.name, system: doc.system, flags: doc.flags,
    getFlag: (scope, key) => doc.flags?.[scope]?.[key] };

  async function rollNavigation(roll) {
    const s = sheet({ items: [mutation], patronGod: "khorne", corruption: { value: 0 } });
    const promise = s._rollSkill("Навигация: Surface", 45, "int", { group: "navigation", specialty: "Surface" });
    captured.nextRoll = roll;
    await captured.press("roll", fakeForm({
      "#skill-target": "45", "#skill-char-select": "int", "#skill-modifier": "0"
    }));
    await promise;
    return captured.chat.at(-1)?.content ?? "";
  }

  it("4 Провала группового Навыка — в карточке бросок Шока", async () => {
    // 80 против 45 → 4 Провала; тот же 80 уходит в бросок Шока.
    expect(await rollNavigation(80)).toContain("Инфернальная Воля");
  });

  it("3 Провала — Шока нет", async () => {
    expect(await rollNavigation(74)).not.toContain("Инфернальная Воля");
  });
});

// Сноска ² (книга, стр. 57): Psyniscience, Forbidden Lore и Operate
// (Aeronautica/Voidship) вообще недоступны неизученными — не просто −20,
// как у обычного Навыка (Operate (Surface) сноски ² не несёт и катается как
// любой другой). onSkillRoll — единственная точка входа с клика по строке
// Навыка/специализации на листе; клавиатурный dataset подставлен вручную,
// как и в extended-tests-panel.test.mjs::rowButton.
describe("сноска ²: нельзя использовать неизученным (стр. 57)", () => {
  const singleTarget = key => ({ dataset: { skill: key } });
  const groupTarget  = (groupkey, index) => ({ dataset: { group: "true", groupkey, index: String(index) } });

  it("Психочутьё неизученной (rank по умолчанию) — бросок не открывается, предупреждение в чат не идёт", () => {
    const s = sheet({ skills: { psyniscience: { rank: "untrained", total: -20 } } });
    onSkillRoll.call(s, {}, singleTarget("psyniscience"));
    expect(captured.dialog).toBeNull();
    expect(captured.warnings.some(w => w.includes("нельзя использовать неизученным"))).toBe(true);
  });

  it("Психочутьё изученной (rank veteran) — бросок открывается как обычно", () => {
    const s = sheet({ skills: { psyniscience: { rank: "veteran", total: 50 } } });
    onSkillRoll.call(s, {}, singleTarget("psyniscience"));
    expect(captured.dialog).not.toBeNull();
    expect(captured.warnings).toHaveLength(0);
  });

  it("обычный Навык (Медицина) без rank — штраф −20, но бросок всё равно доступен", () => {
    const s = sheet({ skills: { medicae: { total: -20 } } });
    onSkillRoll.call(s, {}, singleTarget("medicae"));
    expect(captured.dialog).not.toBeNull();
    expect(captured.warnings).toHaveLength(0);
  });

  it("Forbidden Lore (группа) неизученная специализация — блокируется", () => {
    const s = sheet({ groupSkills: { forbiddenLore: [
      { specialty: "Archeotech", specKey: "archeotech", rank: "untrained", total: -20 }
    ] } });
    onSkillRoll.call(s, {}, groupTarget("forbiddenLore", 0));
    expect(captured.dialog).toBeNull();
    expect(captured.warnings.some(w => w.includes("нельзя использовать неизученным"))).toBe(true);
  });

  it("Forbidden Lore изученная (rank trained) — бросок доступен", () => {
    const s = sheet({ groupSkills: { forbiddenLore: [
      { specialty: "Archeotech", specKey: "archeotech", rank: "trained", total: 50 }
    ] } });
    onSkillRoll.call(s, {}, groupTarget("forbiddenLore", 0));
    expect(captured.dialog).not.toBeNull();
  });

  it("Operate (Aeronautica), специализация группы Operate — неизученная блокируется", () => {
    const s = sheet({ groupSkills: { operate: [
      { specialty: "Aeronautica", specKey: "aeronautica", rank: "untrained", total: -20, char: "ag" }
    ] } });
    onSkillRoll.call(s, {}, groupTarget("operate", 0));
    expect(captured.dialog).toBeNull();
    expect(captured.warnings.some(w => w.includes("нельзя использовать неизученным"))).toBe(true);
  });

  it("Operate (Surface) — та же группа, но без сноски ²: неизученная всё равно катается", () => {
    const s = sheet({ groupSkills: { operate: [
      { specialty: "Surface", specKey: "surface", rank: "untrained", total: -20, char: "ag" }
    ] } });
    onSkillRoll.call(s, {}, groupTarget("operate", 0));
    expect(captured.dialog).not.toBeNull();
    expect(captured.warnings).toHaveLength(0);
  });
});

describe("Целеустремлённый Охотник (Мастер Казней, Sahara 1-54b9): Помеха на Command, Charm, Deceive, Inquiry", () => {
  const HUNTER = packDocById("packs-src/traits/Элитные_архетипы/Мастер_Казней", "SMFzhi92ZMmAx2pB");
  const hunterSheet = () => sheet({ items: [{ id: "h1", name: HUNTER.name, type: "trait", system: HUNTER.system, flags: HUNTER.flags, getFlag: (s, k) => HUNTER.flags?.[s]?.[k] }] });
  const open = (s, skill) => {
    const p = s._showSkillRollDialog("Тест", 40, "fel", false, { skill });
    return p;
  };
  const roll = async (s, skill, diceChoice) => {
    const p = open(s, skill);
    const content = captured.dialog.content;
    await captured.press("roll", fakeForm({
      "#skill-target": "40", "#skill-char-select": "fel", "#skill-modifier": "0", ".dice-mode-opt:checked": diceChoice
    }));
    return { content, result: await p };
  };

  it("в окне теста Command/Charm/Deceive/Inquiry кубик «Помеха» отмечен заранее, с пояснением", async () => {
    for (const skill of ["command", "charm", "deceive", "inquiry"]) {
      resetCaptured();
      const { content, result } = await roll(hunterSheet(), skill, "disadvantage");
      expect(content, skill).toMatch(/value="disadvantage" selected/);
      expect(content, skill).not.toMatch(/value="normal" selected/);
      expect(content, skill).toContain("Целеустремлённый Охотник");
      expect(result.reroll, skill).toMatchObject({ mode: "keepWorst" });
    }
  });

  it("другие Навыки и актор без Черты — Обычный кубик", async () => {
    resetCaptured();
    const { content } = await roll(hunterSheet(), "awareness", "normal");
    expect(content).toMatch(/value="normal" selected/);
    expect(content).not.toContain("Целеустремлённый Охотник");
    resetCaptured();
    const plain = await roll(sheet({}), "command", "normal");
    expect(plain.content).toMatch(/value="normal" selected/);
    expect(plain.result.reroll ?? null).toBeNull();
  });
});
