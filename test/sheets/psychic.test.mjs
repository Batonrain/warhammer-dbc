import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured, fakeHtml, listenerHtml } from "../support/foundry-stub.mjs";
import { setPsychicVessel } from "../../module/rules/psychic-vessel.mjs";
import { registerRuleSource, clearRuleSources, getRuleSources } from "../../module/rules/sources.mjs";
import {
  activateNavigatorPower,
  activatePsychicListeners,
  executePsychotest,
  resolvePsyCastAttr,
  rollPsyWpTest,
  rollPsyniscience,
  showManifestDialog
} from "../../module/sheets/tabs/psychic.mjs";

function item({ name = "Взор Варпа", type = "psychicPower", system = {} } = {}) {
  const it = {
    id: `${type}-1`,
    name,
    type,
    system,
    updates: [],
    update: async data => {
      it.updates.push(data);
      return data;
    }
  };
  return it;
}

function actor({ race = "human", items = [], fatigue = 0, system = {} } = {}) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const flags = {};
  const a = {
    id: "actor-1",
    name: "Псайкер",
    items: list,
    updates: [],
    getFlag: (scope, key) => flags[`${scope}.${key}`],
    setFlag: async (scope, key, value) => { flags[`${scope}.${key}`] = value; },
    unsetFlag: async (scope, key) => { delete flags[`${scope}.${key}`]; },
    system: {
      race,
      fatigue: { value: fatigue },
      psyker: { rating: 3, currentRating: 3, sustain: 0, class: "bound" },
      skills: { psyniscience: { rank: "veteran", total: 52 } },
      corruption: { value: 12 },
      corruptionBonus: 1,
      wounds: { value: 8, max: 10, critical: 0 },
      characteristics: {
        wp: { total: 40, value: 40, bonus: 4 },
        per: { total: 35, value: 35, bonus: 3 },
        t: { total: 42, value: 42, bonus: 4 },
        s: { total: 30, value: 30, bonus: 3 }
      },
      ...system
    },
    update: async data => {
      a.updates.push(data);
      for (const [path, value] of Object.entries(data)) {
        const parts = path.split(".");
        let target = a;
        for (const part of parts.slice(0, -1)) {
          target[part] ??= {};
          target = target[part];
        }
        target[parts.at(-1)] = value;
      }
      return data;
    },
    updateEmbeddedDocuments: async (type, docs) => {
      a.updatedEmbedded = { type, docs };
      return docs;
    }
  };
  return a;
}

beforeEach(resetCaptured);

describe("psychic cast attribute resolver", () => {
  it("divination без явной характеристики кастуется через Псинауку", () => {
    expect(resolvePsyCastAttr(actor(), { discipline: "divination" })).toEqual({
      key: "psyniscience",
      val: 52,
      abbr: "Псинаука"
    });
  });

  it("Техномантия бросается от Навыка Logic(I), а не от голого I (06-07, стр. 223)", () => {
    const a = actor();
    a.system.skills = { ...(a.system.skills || {}), logic: { total: 47 } };
    expect(resolvePsyCastAttr(a, { discipline: "technomancy", testChar: "int" })).toEqual({ key: "logic", val: 47, abbr: "Логика" });
    // Техномантия Железных Рук (Жабья Книга Псайкеров) — та же Logic(I).
    expect(resolvePsyCastAttr(a, { discipline: "Техномантия X–го", testChar: "int" }).key).toBe("logic");
    expect(resolvePsyCastAttr(a, { discipline: "technomancy", testChar: "cor" }).key).toBe("cor");
  });

  it("явная Псинаука использует навык", () => {
    expect(resolvePsyCastAttr(actor(), { testChar: "psyniscience" }).val).toBe(52);
  });

  it("cor использует значение Порчи", () => {
    expect(resolvePsyCastAttr(actor(), { testChar: "cor" })).toEqual({
      key: "cor",
      val: 12,
      abbr: "Порча"
    });
  });

  it("обычная характеристика берёт total и аббревиатуру", () => {
    expect(resolvePsyCastAttr(actor(), { testChar: "wp" })).toMatchObject({
      key: "wp",
      val: 40,
      abbr: "WP"
    });
  });
});

describe("psychic manifestation", () => {
  it("showManifestDialog собирает диалог и сохраняет callback психотеста", () => {
    const a = actor({ system: { psyker: { rating: 2, currentRating: 0, sustain: 2, class: "bound" } } });

    showManifestDialog(a, item({ system: { discipline: "divination", powerType: "utility" } }));

    expect(captured.dialog.title).toBe("Манифестация: Взор Варпа");
    expect(captured.dialog.content).toContain("тPR = 0");
    expect(captured.dialog.content).toContain("Порог психотеста (Псинаука)");
    expect(captured.dialog.buttons.cast.label).toBe("Психотест!");
  });

  // Perfect Sorcerer/Совершенный Чародей (wdbc-1rno, Тзинч): Высшее
  // Колдовство книжно закрыто для персонажей с Покровительством конкретного
  // Бога (rules/perfect-sorcerer.mjs) — showManifestDialog должен блокировать
  // манифестацию раньше открытия диалога, тем же тактом, что и Метка выше.
  // Книга (constants/disciplines.mjs, запись highSorcery) различает ИЗУЧЕНИЕ и
  // ПРИМЕНЕНИЕ: Покровительство закрывает первое, но «если они получают
  // покровительство Богов после этого, они сохраняют способность их
  // использования». Манифестацию книга закрывает другой фразой — «Псайкеры
  // не-Хаоситы не могут изучать или манифестировать». Прежние три теста
  // требовали блока по Покровительству и закрепляли ошибку: колдун, выучивший
  // силу до присяги Богу, получал отказ на своё же заклинание.
  describe("Высшее Колдовство: манифестацию закрывает не Покровительство, а не-Хаосит", () => {
    const saved = getRuleSources();
    afterEach(() => {
      clearRuleSources();
      for (const [key, fn] of saved) registerRuleSource(key, fn);
    });

    it("не-Хаосит — манифестация блокируется, диалог не открывается", () => {
      clearRuleSources();
      const a = actor({ system: { alignment: "loyalist", patronGod: "" } });
      showManifestDialog(a, item({ system: { discipline: "highSorcery" } }));
      expect(captured.dialog).toBeFalsy();
      expect(captured.warnings.some(w => w.includes("Высшего Колдовства"))).toBe(true);
    });

    it("хаосит с Покровительством Бога — диалог открывается: выученное остаётся доступным", () => {
      clearRuleSources();
      const a = actor({ system: { alignment: "heretic", patronGod: "tzeentch" } });
      showManifestDialog(a, item({ system: { discipline: "highSorcery" } }));
      expect(captured.dialog.title).toContain("Манифестация");
    });

    it("хаосит с Хаосом Неделимым — диалог открывается", () => {
      clearRuleSources();
      const a = actor({ system: { alignment: "heretic", patronGod: "undivided" } });
      showManifestDialog(a, item({ system: { discipline: "highSorcery" } }));
      expect(captured.dialog.title).toContain("Манифестация");
    });

    it("не-Хаосит, но другая дисциплина — запрет Высшего Колдовства не касается", () => {
      clearRuleSources();
      const a = actor({ system: { alignment: "loyalist", patronGod: "" } });
      showManifestDialog(a, item({ system: { discipline: "divination" } }));
      expect(captured.dialog.title).toContain("Манифестация");
    });
  });

  // Мононить «Поцелуй Мимика» (Volunteer Actor/Доброволец Актёр, wdbc-ux8a):
  // доп. блок манифестации психосил — тот же такт, что Высшее Колдовство выше.
  describe("Мононить «Поцелуй Мимика»: mimicWireBlocksPowers блокирует манифестацию", () => {
    it("флаг стоит — манифестация блокируется, диалог не открывается", () => {
      const a = actor({ system: { conditions: { mimicWire: true, mimicWireBlocksPowers: true } } });
      showManifestDialog(a, item({ system: { discipline: "divination" } }));
      expect(captured.dialog).toBeFalsy();
      expect(captured.warnings.some(w => w.includes("мононить блокирует манифестацию"))).toBe(true);
    });

    it("mimicWire стоит, но без mimicWireBlocksPowers — манифестация доступна", () => {
      const a = actor({ system: { conditions: { mimicWire: true, mimicWireBlocksPowers: false } } });
      showManifestDialog(a, item({ system: { discipline: "divination" } }));
      expect(captured.dialog.title).toContain("Манифестация");
    });
  });

  // Parasite/Паразит (Трейт — общий, wdbc-ux8a): хост под полным контролем
  // паразита «не может использовать психосилы» — тот же гейт-приём выше.
  describe("Parasite/Паразит: possessedByParasiteUuid блокирует манифестацию", () => {
    it("флаг стоит — манифестация блокируется, диалог не открывается", () => {
      const a = actor({});
      a.flags = { "warhammer-dbc": { possessedByParasiteUuid: "Actor.parasite" } };
      a.getFlag = (scope, key) => a.flags[scope]?.[key];
      showManifestDialog(a, item({ system: { discipline: "divination" } }));
      expect(captured.dialog).toBeFalsy();
      expect(captured.warnings.some(w => w.includes("под контролем паразита"))).toBe(true);
    });

    it("флага нет — манифестация доступна", () => {
      const a = actor({});
      showManifestDialog(a, item({ system: { discipline: "divination" } }));
      expect(captured.dialog.title).toContain("Манифестация");
    });
  });

  // wdbc-jpmh: Путь Силы («Инкантация»/«Медитация»/«Жертва»/«Телесная
  // Конверсия» — PSY_PATHS, module/constants/psyker.mjs) уже даёт реальные
  // эффекты при выборе (ePR/phenMod/testMod и т.п. в самом расчёте) — не
  // хватало только видимости условия доступа (req) в самом списке.
  // Пути за Талантом (19.11.2026, sheets/tabs/psychic.mjs::pathAvailable)
  // видны только носителю Таланта — здесь он есть, отсутствие проверяет
  // test/tools/talent-general-batch3.test.mjs.
  it("выпадающий список Путей Силы несёт требование доступа в title, помечает звёздочкой", () => {
    const a = actor({
      system: { psyker: { rating: 2, currentRating: 0, sustain: 2, class: "bound" } },
      items: [
        { id: "ti", name: "Blasphemous Incantation / Богохульная Инкантация", type: "talent", system: {} },
        { id: "tm", name: "Meditation / Медитация", type: "talent", system: {} }
      ]
    });

    showManifestDialog(a, item({ system: { discipline: "divination", powerType: "utility" } }));

    expect(captured.dialog.content).toContain('value="incantation" title="Талант Blasphemous Incantation">Инкантация *');
    expect(captured.dialog.content).toContain('value="meditation" title="Талант Meditation">Медитация *');
    // «— Без Пути —» — единственный пункт без req: без звёздочки и без title.
    expect(captured.dialog.content).toContain('<option value="">— Без Пути —</option>');
  });

  it("executePsychotest считает порог, бросает d100 и пишет карточку", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5 } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 2,
      prMod: 0,
      mode: "normal",
      path: "",
      modifier: 0,
      eldar: false,
      pushChoice: 1,
      damagePR: 0,
      rangePR: 0,
      profileIdx: -1,
      variantIdx: -1
    });

    expect(captured.rolls).toEqual(["1d100"]);
    expect(captured.chat[0].content).toContain("<label>Порог</label><b>55</b>");
    expect(captured.chat[0].content).toContain("Манифестация удалась");
  });

  // Путь «Псайбер-Фамильяр» (rules/psychic-vessel.mjs, wdbc-q30d): раньше
  // заметка была всегда одним и тем же текстом-напоминанием, теперь называет
  // текущего носителя по имени, если он назначен (Spirit Talk на время
  // захвата или связанный фамильяр).
  it("Путь «Псайбер-Фамильяр»: назначенный носитель называется по имени в заметке", async () => {
    const a = actor();
    await setPsychicVessel(a, { uuid: "Actor.v1", name: "Захваченный Призрачный Страж" });
    const power = item({ system: { testChar: "wp", powerType: "utility" } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "familiar", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.chat[0].content).toContain("Захваченный Призрачный Страж");
  });

  it("Путь «Псайбер-Фамильяр» без назначенного носителя — общая заметка без имени", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility" } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "familiar", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.chat[0].content).toContain("Дальность считается от фамильяра");
  });

  it("другой Путь (не familiar) — носитель в заметку не подмешивается", async () => {
    const a = actor();
    await setPsychicVessel(a, { uuid: "Actor.v1", name: "Захваченный Страж" });
    const power = item({ system: { testChar: "wp", powerType: "utility" } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.chat[0].content).not.toContain("Захваченный Страж");
  });

  // Раньше урон психосилы бросался в обход движка свойств оружия: Рвущее не
  // добавляло куб, а Экстремальный урон не проверялся вовсе. Теперь атака
  // психосилы идёт через тот же rollExtremeDamage/applyDamageDiceMods, что и
  // обычное оружие (module/combat/attack.mjs).
  it("урон атакующей психосилы подхватывает Рвущее и Экстремальный урон, как у оружия", async () => {
    const a = actor();
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "1d10+2", damageType: "energy",
      weaponProps: [{ key: "tearing", rating: 0, rating2: 0 }]
    } });
    // Очередь кубов: психотест (успех), затем 2 куба Рвущего (10 держим, 3 сбрасываем),
    // затем 1d5 Экстремального урона.
    captured.dice = [5, 10, 3, 4];

    await executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    // Формула получила лишний куб Рвущего и kh1 — то же, что делает
    // applyDamageDiceMods у обычного оружия.
    expect(captured.rolls).toContain("2d10kh1+2");
    expect(captured.rolls).toContain("1d5");
    expect(captured.chat[0].content).toContain("Урон (Энергетический, Проб. 0): <b>12</b>");
    expect(captured.chat[0].content).toContain("Экстремальный урон");
    expect(captured.chat[0].content).toContain("d5: 4");
  });

  // wdbc-9zpt: подвид урона из скобок книги («1d10+PR E(Fl)») должен доехать
  // до кнопки «Применить урон» — иначе Проводящая/Флак/иммунитеты к подвиду
  // на уроне психосил молча не работали.
  it("подвид основного профиля едет на кнопку урона", async () => {
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "1d10", damageType: "energy", damageSubtype: "flame"
    } });
    captured.dice = [5, 6];
    await executePsychotest(actor(), power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });
    expect(captured.chat[0].content).toContain('data-damage-subtype="flame"');
  });

  it("подвид доп. профиля берётся из профиля, не из основного", async () => {
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "1d10", damageType: "energy", damageSubtype: "flame",
      profiles: [{ label: "Яд", damage: "1d10", damageType: "chemical", damageSubtype: "toxic", penetration: 0, propsText: "" }]
    } });
    captured.dice = [5, 6];
    await executePsychotest(actor(), power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: 0, variantIdx: -1
    });
    expect(captured.chat[0].content).toContain('data-damage-subtype="toxic"');
  });

  // wdbc-1mwm9: доп. профиль умеет то же, что основной — Пробитие формулой
  // («PR», Devastating Rain: Pen PR) и формульные рейтинги свойств в
  // propsText («Felling (PR)»). Раньше Пробитие профиля шло Number() → 0,
  // а рейтинг свойства parseInt() → 0.
  it("доп. профиль: Пробитие и рейтинг свойства формулой от PR", async () => {
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "1d10", damageType: "energy",
      profiles: [{ label: "Яд", damage: "1d10", damageType: "chemical", damageSubtype: "toxic",
        penetration: "PR", propsText: "Felling (PR*2)" }]
    } });
    captured.dice = [5, 6];
    await executePsychotest(actor(), power, {
      mPR: 3, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 3, rangePR: 3, profileIdx: 0, variantIdx: -1
    });
    const html = captured.chat[0].content;
    expect(html).toContain('data-penetration="3"');
    expect(html).toContain('data-felling="6"');
  });

  // wdbc-luca: сила без прямого урона (Death of Machines — книжная таблица
  // Dmg/Pen «–», весь эффект через Haywire) должна оставлять damage ПУСТЫМ,
  // не «–»: непустая строка уходила в new Roll() и падала исключением
  // Unresolved StringTerm при каждом успехе.
  it("damage=\"\" (сила без прямого урона, эффект только через weaponProps) — не бросает урон, не падает", async () => {
    const a = actor();
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "", damageType: "energy",
      weaponProps: [{ key: "haywire", rating: "PR*3", rating2: "2d10+5" }]
    } });
    captured.nextRoll = 10;

    await expect(executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    })).resolves.not.toThrow();

    expect(captured.rolls).not.toContain("");
    expect(captured.rolls.some(f => f.includes("–"))).toBe(false);
    // Haywire всё равно должен показаться — эффект не завязан на damage.
    expect(captured.chat[0].content).toContain("ЭМИ");
  });

  // wdbc-86rm: у психосил с Дугой (Lightning Bolt/Chain Lightning/Storm
  // Knight и подобные) кнопки .wh-arc-btn в карточке манифестации не было
  // вовсе — buildTargetEffectButtons её не строит (arc: auto:{arc:null},
  // без targetEffect), реальная кнопка жила только в attack-card.mjs
  // (обычное оружие). Обработчик hooks.mjs::.wh-arc-btn общий и переиспользован
  // как есть — проверяется только сама разметка/гейт, не клик по ней.
  describe("Дуга у психосил (wdbc-86rm): .wh-arc-btn появляется, если первое попадание достигло порога X", () => {
    it("первое попадание >= arcRating — кнопка есть, несёт arcDamage/attacker-uuid", async () => {
      const a = actor();
      a.uuid = "Actor.caster-arc-test";
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10+100", damageType: "energy", // гарантированно бьёт порог arcRating=7
        weaponProps: [{ key: "arc", rating: 7, rating2: "2d10" }]
      } });
      captured.dice = [10, 5]; // психотест успех, дайс урона 1d10=5 (итог 105 >= 7)

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      const card = captured.chat[0].content;
      expect(card).toContain("wh-arc-btn");
      expect(card).toContain('data-arc-damage="2d10"');
      expect(card).toContain('data-attacker-uuid="Actor.caster-arc-test"');
    });

    it("первое попадание не достигло arcRating — кнопки нет (только текстовая памятка)", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1", damageType: "energy", // фиксированный маленький урон
        weaponProps: [{ key: "arc", rating: 999, rating2: "2d10" }]
      } });
      captured.nextRoll = 10;

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      const card = captured.chat[0].content;
      expect(card).not.toContain("wh-arc-btn");
      expect(card).toContain("Дуга"); // текстовая памятка (buildPropertyChatBlock) остаётся
    });
  });

  // wdbc-zlx7: requiredSuccesses на записи weaponProps — свойство срабатывает
  // только при достаточном числе Успехов ЭТОГО психотеста (Fire Bolt/Barrage/
  // Storm, Neural Storm), а не на любое попадание.
  describe("requiredSuccesses (wdbc-zlx7): свойство атаки психосилы только при N+ Успехах", () => {
    it("deg < requiredSuccesses — кнопки/заметки свойства в карточке нет вовсе", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy",
        weaponProps: [{ key: "flame", requiredSuccesses: 3 }]
      } });
      captured.nextRoll = 30; // wp.total=40 → |30-40|/10+1 = deg 2 (< 3)

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).not.toContain('data-wp-key="flame"');
    });

    it("deg >= requiredSuccesses — кнопка/заметка свойства есть", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy",
        weaponProps: [{ key: "flame", requiredSuccesses: 3 }]
      } });
      captured.nextRoll = 10; // deg = |10-40|/10+1 = 4 (>= 3)

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).toContain('data-wp-key="flame"');
    });

    it("без requiredSuccesses (обычная запись) — поведение прежнее, не отсекается", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy",
        weaponProps: [{ key: "flame" }]
      } });
      captured.nextRoll = 30; // тот же низкий deg=2 — но без порога не задет

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).toContain('data-wp-key="flame"');
    });
  });

  // wdbc-ufns: «Х» (Vortex of Doom: Х=½Успехи(окр.▲), используется сразу в
  // damage/penetration/weaponProps-rating одного предмета) — sys.xFormula
  // считается один раз и подставляется во все три места.
  describe("xFormula (wdbc-ufns): производное «Х» в damage/pen/weaponProps-rating", () => {
    it("Х=ceil(СУ/2) при deg=5 (Х=3) — damage «3d10+Х», pen «2*Х», Blast(Х) все получают 3", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "3d10+Х", damageType: "impact", penetration: "2*Х",
        xFormula: "ceil(СУ/2)",
        weaponProps: [{ key: "blast", rating: "Х" }]
      } });
      captured.nextRoll = 10; // wp.total=40 → deg=|10-40|/10+1=4 → Х=ceil(4/2)=2

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      const card = captured.chat[0].content;
      // deg=4 → Х=ceil(4/2)=2 → damage "3d10+2", pen "2*2"=4, Blast(2)
      expect(captured.rolls).toContain("3d10+2");
      expect(card).toContain("Проб. 4");
      expect(card).toContain("Взрывное (2)");
    });

    it("без xFormula — «Х» в чужой формуле не подставляется (не задет предмет без sys.xFormula)", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy", penetration: "0"
      } });
      captured.nextRoll = 10;

      await executePsychotest(a, power, {
        mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.rolls).toContain("1d10");
    });
  });

  // wdbc-5kd: system.penetration был NumberField — книжные силы вроде
  // «Разрушения» (Pen=PR) и «Сверхъестественного Шторма» (Pen=PR×3) не могли
  // записать своё настоящее Пробитие и хранили выдуманный 0. Схема переведена
  // на формулу строкой (как damage), и «PR» в ней должен подставляться тем же
  // эффективным ПР урона (damagePR), что и в самом уроне — Пробитие штормовой
  // силы обязано падать вместе с уроном, если игрок снизил именно этот аспект.
  describe("Пробитие психосилы — формула (wdbc-5kd)", () => {
    it("«PR×3» (записано как PR*3) считается через damagePR манифестации", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy", penetration: "PR*3"
      } });
      captured.nextRoll = 10; // психотест точно проходит

      await executePsychotest(a, power, {
        mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      // damagePR: 0 в диалоге = взять полный эPR (здесь эPR = mPR = 2) → 2×3 = 6.
      expect(captured.chat[0].content).toContain("Проб. 6");
      expect(captured.chat[0].content).toContain('data-penetration="6"');
    });

    it("голое число по-прежнему работает как формула из одного терма — старые данные пака не ломаются", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy", penetration: "8"
      } });
      captured.nextRoll = 10;

      await executePsychotest(a, power, {
        mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).toContain("Проб. 8");
    });

    // Данные пака до миграции хранили именно число (тип поля schema был
    // NumberField) — resolvePen должен принять и его напрямую, не только строку.
    it("число (не строка) в penetration тоже считается верно", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10", damageType: "energy", penetration: 8
      } });
      captured.nextRoll = 10;

      await executePsychotest(a, power, {
        mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).toContain("Проб. 8");
    });

    it("аспект урона (damagePR), сниженный игроком отдельно от психотеста, тянет за собой и Пробитие", async () => {
      const a = actor();
      const power = item({ system: {
        testChar: "wp", powerType: "attack", testMod: 0,
        damage: "1d10+PR", damageType: "energy", penetration: "PR"
      } });
      captured.nextRoll = 10;

      await executePsychotest(a, power, {
        // эPR психотеста — 4 (mPR), но игрок в диалоге отдельно ополовинил
        // аспект урона до 2 — Пробитие силы, завязанное на тот же PR, что и
        // урон, обязано взять именно эти 2, а не полный эPR=4.
        mPR: 4, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
        pushChoice: 1, damagePR: 2, rangePR: 0, profileIdx: -1, variantIdx: -1
      });

      expect(captured.chat[0].content).toContain("Проб. 2");
    });
  });

  // wdbc-5kd: превью Пробития в списке сил на листе (buildGetData → psyPowers,
  // читает tab-combat.hbs/tab-psy.hbs через {{#if p.penetration}}). Formula-строка
  // "PR"/"0" сюда попадала бы СЫРЫМ ТЕКСТОМ и, хуже, строка "0" (в отличие от
  // числа 0) для Handlebars ИСТИННА — «(Пб 0)» вылезло бы у всех 590+ сил пака,
  // у которых Пробития вообще нет. module/sheets/sheet-helpers.mjs обязан сам
  // посчитать формулу в число тем же тПР, что и для превью Порога рядом.
  describe("список психосил на листе (buildGetData) — превью Пробития (wdbc-5kd)", () => {
    // Лист персонажа — самый тяжёлый граф модулей; первый импорт под нагрузкой
    // полного прогона шёл дольше 20 с, первый тест падал по таймауту, а второй —
    // следом на недогруженном классе (QA 30.11.2026). Грузим один раз, со своим сроком.
    let sheetOf, WarhammerCharacterSheet, buildGetData;
    beforeAll(async () => {
      ({ sheetOf } = await import("../support/foundry-stub.mjs"));
      ({ WarhammerCharacterSheet } = await import("../../module/sheets/actor-sheet.mjs"));
      ({ buildGetData } = await import("../../module/sheets/sheet-helpers.mjs"));
    }, 180_000);

    it("«PR» в списке — уже посчитанное число (по тПР), а не сырой текст формулы", async () => {
      const power = {
        id: "p1", name: "Разрушение", type: "psychicPower",
        system: { testChar: "wp", powerType: "attack", damage: "2d10+2*PR", penetration: "PR", cost: 100 },
        getFlag: () => undefined
      };
      const sheet = sheetOf(WarhammerCharacterSheet, {
        items: [power], characteristics: {}, skills: {}, groupSkills: {},
        psyker: { rating: 5, currentRating: 3 }
      });
      sheet.actor.items.contents = sheet.actor.items;

      const row = buildGetData(sheet.actor).psyPowers?.find(p => p.id === "p1");
      expect(row.penetration).toBe(3); // тПР=3 подставлен в «PR» и посчитан
    });

    it("penetration «0» (голое число — тоже формула) остаётся числом 0, а не непустой строкой «(Пб 0)»", async () => {
      const power = {
        id: "p1", name: "Взор Варпа", type: "psychicPower",
        system: { testChar: "wp", powerType: "utility", damage: "", penetration: "0", cost: 100 },
        getFlag: () => undefined
      };
      const sheet = sheetOf(WarhammerCharacterSheet, {
        items: [power], characteristics: {}, skills: {}, groupSkills: {},
        psyker: { rating: 5, currentRating: 3 }
      });
      sheet.actor.items.contents = sheet.actor.items;

      const row = buildGetData(sheet.actor).psyPowers?.find(p => p.id === "p1");
      // Число 0, НЕ строка "0" — {{#if}} в hbs должен счесть его ложным.
      expect(row.penetration).toBe(0);
      expect(row.penetration).not.toBe("0");
    });
  });

  // Жалоба игрока: «Варп-Оружие» на психосиле не срабатывает. wp (aggregateAuto)
  // и раньше считал warpSoak верно — но кнопка «Применить урон» его не несла:
  // клик уходил в applyDamageToActor с warpSoak по умолчанию false, и цель
  // защищалась бронёй/Стойкостью как обычно. Тест бьёт по самой кнопке.
  it("Варп-Оружие на психосиле кладёт warpSoak в кнопку «Применить урон», силовые щиты не обходит", async () => {
    const a = actor();
    const power = item({ system: {
      testChar: "wp", powerType: "attack", testMod: 0,
      damage: "1d10+2", damageType: "energy",
      weaponProps: [{ key: "warpWeapon", rating: 0, rating2: 0 }]
    } });
    captured.dice = [5, 7];

    await executePsychotest(a, power, {
      mPR: 1, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    const card = captured.chat[0].content;
    expect(card).toContain('data-warp-soak="1"');
    expect(card).toContain('data-ignore-shield="0"');
  });

  it("callback диалога передаёт значения формы в психотест", async () => {
    const a = actor();
    showManifestDialog(a, item({ system: { testChar: "wp", powerType: "utility" } }));
    captured.nextRoll = 40;

    await captured.dialog.buttons.cast.callback(fakeHtml({
      "#psy-pr": "3",
      "#psy-pr-mod": "1",
      "#psy-mode": "normal",
      "#psy-path": "",
      "#psy-mod": "5",
      "#psy-push-bonus": "1",
      "#psy-pr-dmg": "0",
      "#psy-pr-range": "0",
      "#psy-profile": "-1",
      "#psy-variant": "-1"
    }));

    expect(captured.chat[0].content).toContain("mPR <b>3</b> +1 = <b>4</b>");
    expect(captured.chat[0].content).toContain("<label>Порог</label><b>65</b>");
  });
});

// Тест Сопротивления ЦЕЛИ (wdbc-5vf4) — книжный «Психотест X vs Y+N»:
// resistChar/resistMod (module/data/item/psychic-power.mjs) читаются живьём
// прямо при манифестации, а не через Конструктор — testMod с этого предмета
// применялся бы к тестам ВЛАДЕЛЬЦА (см. заметки в 83 паках психосил), не к
// выбранной цели.
describe("тест Сопротивления цели (wdbc-5vf4)", () => {
  afterEach(() => { delete game.user.targets; });

  it("успешная манифестация + указан resistChar + есть наведённая цель — карточка несёт кнопку запроса с верными данными", async () => {
    const a = actor();
    a.uuid = "Actor.caster-1";
    game.user.targets = [{ actor: { uuid: "Actor.target-1", name: "Культист" } }];
    const power = item({ system: {
      testChar: "wp", powerType: "utility", testMod: 5,
      resistChar: "t", resistMod: -5
    } });
    captured.nextRoll = 30; // Порог 55 (как в соседнем тесте) — успех.

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    const card = captured.chat[0].content;
    expect(card).toContain("Манифестация удалась");
    // Встречный тест (core-5 п.1): Успехи и Порог псайкера едут в кнопке.
    expect(card).toContain("Цель делает встречный тест Сопротивления");
    expect(card).toContain("<b>T -5</b>");
    expect(card).toContain(`data-caster-deg="3"`);          // Порог 55, бросок 30 → 3 Успеха
    expect(card).toContain(`data-caster-threshold="55"`);
    expect(card).toContain(`data-caster-success="1"`);
    expect(card).toContain('class="psy-resist-request-btn"');
    expect(card).toContain('data-target-uuid="Actor.target-1"');
    expect(card).toContain('data-caster-uuid="Actor.caster-1"');
    expect(card).toContain('data-char-key="t"');
    expect(card).toContain('data-mod="-5"');
  });

  // data-discipline/data-target-token-uuid (wdbc-1rno, Фатализм/Нургл) —
  // hooks.mjs проверяет их ДО открытия обычного диалога Характеристики
  // (rules/fatalism.mjs). Без discipline="divination" в данных — пустая
  // строка, кнопка остаётся обычной (тот же гейт fatalismBlocksPower не
  // сработает ни при каком радиусе).
  it("кнопка несёт дисциплину силы и UUID токена цели (не актора)", async () => {
    const a = actor();
    a.uuid = "Actor.caster-1";
    game.user.targets = [{ actor: { uuid: "Actor.target-1", name: "Культист" }, document: { uuid: "Scene.s1.Token.t1" } }];
    const power = item({ system: {
      testChar: "wp", powerType: "utility", testMod: 5,
      discipline: "divination", resistChar: "t", resistMod: -5
    } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    const card = captured.chat[0].content;
    expect(card).toContain('data-discipline="divination"');
    expect(card).toContain('data-target-token-uuid="Scene.s1.Token.t1"');
  });

  it("resistChar задан, но цель не наведена — подсказка вместо кнопки", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5, resistChar: "wp", resistMod: 0 } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    const card = captured.chat[0].content;
    expect(card).toContain("Наведите цель");
    expect(card).not.toContain('class="psy-resist-request-btn"');
  });

  it("resistChar пуст (сила без встречного теста) — секции Сопротивления в карточке нет вовсе", async () => {
    const a = actor();
    game.user.targets = [{ actor: { uuid: "Actor.target-1", name: "Культист" } }];
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5 } });
    captured.nextRoll = 30;

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.chat[0].content).not.toContain("Цель делает тест Сопротивления");
  });

  it("манифестация провалена — Сопротивление цели не предлагается (до цели дело не доходит)", async () => {
    const a = actor();
    game.user.targets = [{ actor: { uuid: "Actor.target-1", name: "Культист" } }];
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5, resistChar: "t", resistMod: 0 } });
    captured.nextRoll = 99; // выше Порога 55 — провал.

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.chat[0].content).toContain("Психотест провален");
    expect(captured.chat[0].content).not.toContain("Цель делает тест Сопротивления");
  });
});

// wdbc-8m0x: степень успеха психотеста манифестации раньше жила только как
// локальная переменная внутри executePsychotest — после ChatMessage.create
// след пропадал, и для психосилы, которую потом поддерживают несколько
// раундов, на листе не оставалось следа, с каким результатом её наложили.
describe("wdbc-8m0x: степень успеха поддерживаемой силы сохраняется на предмете", () => {
  it("успешная манифестация пишет system.sustainedDegree на предмет психосилы", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5 } });
    captured.nextRoll = 30; // Порог 55 (WP 40 + 5×2 + мод 5 + 10), успех, |30-55|/10+1 = 3.

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(power.updates).toContainEqual({ "system.sustainedDegree": 3, "system.sustainedEpr": 2 });
  });

  it("провал манифестации не оставляет степень (поддерживать нечего)", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5 } });
    captured.nextRoll = 90; // выше Порога 55 — провал.

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(power.updates).toContainEqual({ "system.sustainedDegree": null, "system.sustainedEpr": null });
  });

  // wdbc-1wvn: эPR психотеста фиксируется на предмете тем же приёмом, что и
  // sustainedDegree — сустейн-баффы к ДРУГИМ тестам обязаны считать бонус по
  // эPR МОМЕНТА КАСТА (книга), а не по текущему тPR персонажа на момент того
  // позднего теста.
  it("успешная манифестация с mPR>1 пишет эPR психотеста на предмет", async () => {
    const a = actor();
    const power = item({ system: { testChar: "wp", powerType: "utility", testMod: 5 } });
    captured.nextRoll = 30; // Порог 40+5×5+5=70, |30-70|/10+1=5, успех.

    await executePsychotest(a, power, {
      mPR: 5, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(power.updates).toContainEqual({ "system.sustainedDegree": 5, "system.sustainedEpr": 5 });
  });

  // wdbc-vxgd: Force Blade — успешная манифестация открывает диалог-«магазин»
  // (module/apps/force-blade-choice.mjs), результат уходит в
  // system.effects.weaponBuff отдельным item.update.
  it("успешная манифестация психосилы с hasWeaponShop открывает диалог свойств", async () => {
    const a = actor();
    const power = item({
      name: "Force Blade / Психосиловой Клинок",
      system: { testChar: "wp", powerType: "psychicBlade", testMod: -10, hasWeaponShop: true }
    });
    captured.nextRoll = 30; // Порог 40+5×2-10=40, |30-40|/10+1=2, успех.

    const promise = executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });
    // Внутри executePsychotest несколько await до самого диалога (бросок,
    // запись sustainedDegree/sustainedEpr) — дать микрозадачам довести
    // выполнение до конструктора Dialog, прежде чем читать captured.dialog.
    for (let i = 0; i < 20 && !captured.dialog; i++) await Promise.resolve();

    expect(captured.dialog?.title).toMatch(/Force Blade/i);
    const html = fakeHtml({}, { ".fb-shop-cb:checked": [{ dataset: { id: "shocking" } }] });
    captured.dialog.buttons.ok.callback(html);
    await promise;

    const wb = power.updates.at(-1)["system.effects.weaponBuff"];
    expect(wb.enabled).toBe(true);
    expect(wb.addProps).toContainEqual({ key: "force" });
    expect(wb.addProps).toContainEqual({ key: "shocking" });
  });

  it("провал манифестации Force Blade не открывает диалог", async () => {
    const a = actor();
    const power = item({
      name: "Force Blade / Психосиловой Клинок",
      system: { testChar: "wp", powerType: "psychicBlade", testMod: -10, hasWeaponShop: true }
    });
    captured.nextRoll = 90; // выше Порога 40 — провал.

    await executePsychotest(a, power, {
      mPR: 2, prMod: 0, mode: "normal", path: "", modifier: 0, eldar: false,
      pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
    });

    expect(captured.dialog).toBe(null);
    expect(power.updates.some(u => "system.effects.weaponBuff" in u)).toBe(false);
  });

  it("снятие поддержания Force Blade сбрасывает weaponBuff", async () => {
    const power = item({
      name: "Force Blade / Психосиловой Клинок",
      system: {
        sustainable: true, isSustained: true, hasWeaponShop: true,
        effects: { weaponBuff: { enabled: true, scope: "equipped", damageMod: 0, penMod: 0, rangeMod: 0, balanceMod: 0, addProps: [{ key: "force" }] } }
      }
    });
    const a = actor({ items: [power] });
    const html = listenerHtml();

    activatePsychicListeners(html, a, {});
    await html.handlers[".psy-sustain-cb:change"]({
      currentTarget: { dataset: { itemId: power.id }, checked: false }
    });

    const upd = power.updates.at(-1);
    // weaponId: "" — привязка к конкретному оружию тоже снимается, иначе
    // следующая манифестация на другое оружие оставила бы старую.
    expect(upd["system.effects.weaponBuff"]).toEqual({
      enabled: false, scope: "equipped", weaponId: "",
      damageMod: 0, penMod: 0, rangeMod: 0, balanceMod: 0, addProps: []
    });
  });

  it("успешное применение Силы навигатора тоже пишет sustainedDegree", async () => {
    const a = actor();
    const power = item({
      type: "navigatorPower",
      system: { testChar: "per", testMod: 0, range: "10 м" }
    });
    captured.nextRoll = 20; // Порог 35 (Per 35), успех, |20-35|/10+1 = 2.

    await activateNavigatorPower(a, power);

    expect(power.updates).toContainEqual({ "system.sustainedDegree": 2 });
  });

  it("снятие галочки «Подд.» у психосилы сбрасывает сохранённую степень", async () => {
    const power = item({ system: { sustainable: true, isSustained: true, sustainedDegree: 3 } });
    const a = actor({ items: [power] });
    const html = listenerHtml();

    activatePsychicListeners(html, a, {});
    await html.handlers[".psy-sustain-cb:change"]({
      currentTarget: { dataset: { itemId: power.id }, checked: false }
    });

    expect(power.updates.at(-1)).toEqual({
      "system.isSustained": false,
      "system.sustainedDegree": null,
      "system.sustainedEpr": null,
      "system.sustainedTargetUuid": ""
    });
  });

  // wdbc-lmd2 (найдено внутри wdbc-q0q8): цель поддержания фиксируется по
  // game.user.targets в момент включения — без выделенного токена остаётся
  // пустой строкой, психосила всё равно поддерживается как раньше.
  it("включение галочки «Подд.» не трогает сохранённую степень", async () => {
    const power = item({ system: { sustainable: true, isSustained: false, sustainedDegree: 3 } });
    const a = actor({ items: [power] });
    const html = listenerHtml();

    activatePsychicListeners(html, a, {});
    await html.handlers[".psy-sustain-cb:change"]({
      currentTarget: { dataset: { itemId: power.id }, checked: true }
    });

    expect(power.updates.at(-1)).toEqual({ "system.isSustained": true, "system.sustainedTargetUuid": "" });
  });

  it("снятие поддержания Силы навигатора (в общем переключателе на одну) сбрасывает степень", async () => {
    const active = item({
      name: "Третий глаз", type: "navigatorPower",
      system: { sustainable: true, isSustained: true, sustainedDegree: 4 }
    });
    const other = item({
      name: "Иное зрение", type: "navigatorPower",
      system: { sustainable: true, isSustained: false }
    });
    const a = actor({ items: [active, other] });
    const html = listenerHtml();

    activatePsychicListeners(html, a, {});
    await html.handlers[".nav-sustain-cb:change"]({
      currentTarget: { dataset: { itemId: active.id }, checked: false }
    });

    expect(a.updatedEmbedded.docs).toContainEqual({
      _id: active.id, "system.isSustained": false, "system.sustainedDegree": null
    });
  });
});

// Психотест — такой же тест конвейера, как бросок навыка и атака: правила с
// областью `power:` должны доходить и до окна манифестации, и до броска.
// Правило подставляется своим источником, как в test/rules/collect.test.mjs.
describe("правила реестра в психотесте", () => {
  const DEFAULT_SOURCES = getRuleSources();

  const withRule = (target, value = 10) => {
    clearRuleSources();
    registerRuleSource("тест", () => [{
      id: "psy.test", label: "Правило силы",
      effects: [{ kind: "rollBonus", target, value }]
    }]);
  };

  afterEach(() => {
    clearRuleSources();
    for (const [key, fn] of DEFAULT_SOURCES) registerRuleSource(key, fn);
  });

  it("правило области power доходит до окна манифестации", () => {
    withRule("power");
    showManifestDialog(actor(), item({ system: { testChar: "wp", powerType: "utility" } }));
    expect(captured.dialog.content).toContain("Правило силы");
    expect(captured.dialog.content).toContain('class="rule-mod"');
  });

  it("правило чужой силы в окно не попадает", () => {
    withRule("power:smite");
    showManifestDialog(actor(), item({ name: "Warp Sight / Взор Варпа" }));
    expect(captured.dialog.content).not.toContain("Правило силы");
  });

  it("правило своей силы попадает по любой половине имени", () => {
    withRule("power:порицание");
    showManifestDialog(actor(), item({ name: "Smite / Порицание" }));
    expect(captured.dialog.content).toContain("Правило силы");
  });

  it("отмеченная галочка меняет порог психотеста", async () => {
    withRule("power", 10);
    const a = actor();
    showManifestDialog(a, item({ system: { testChar: "wp", powerType: "utility" } }));
    captured.nextRoll = 30;

    // W 40 + 5×эPR 2 = 50, плюс +10 отмеченного правила.
    await captured.dialog.buttons.cast.callback(fakeHtml({
      "#psy-pr": "2", "#psy-pr-mod": "0", "#psy-mode": "normal", "#psy-path": "",
      "#psy-mod": "0", "#psy-push-bonus": "1", "#psy-pr-dmg": "0",
      "#psy-pr-range": "0", "#psy-profile": "-1", "#psy-variant": "-1"
    }, { ".rule-mod:checked": [{ dataset: { value: "10" } }] }));

    expect(captured.chat[0].content).toContain("<label>Порог</label><b>60</b>");
  });

  it("неотмеченная галочка порог не трогает", async () => {
    withRule("power", 10);
    const a = actor();
    showManifestDialog(a, item({ system: { testChar: "wp", powerType: "utility" } }));
    captured.nextRoll = 30;

    await captured.dialog.buttons.cast.callback(fakeHtml({
      "#psy-pr": "2", "#psy-pr-mod": "0", "#psy-mode": "normal", "#psy-path": "",
      "#psy-mod": "0", "#psy-push-bonus": "1", "#psy-pr-dmg": "0",
      "#psy-pr-range": "0", "#psy-profile": "-1", "#psy-variant": "-1"
    }));

    expect(captured.chat[0].content).toContain("<label>Порог</label><b>50</b>");
  });

  it("галочка «ополовинить штраф» делит штрафы, округляя в пользу игрока", async () => {
    withRule("power", 0);
    const a = actor();
    showManifestDialog(a, item({ system: { testChar: "wp", powerType: "utility" } }));
    captured.nextRoll = 30;

    // W 40 + 5×эPR 2 = 50, штраф −25 ополовинен до −12.
    await captured.dialog.buttons.cast.callback(fakeHtml({
      "#psy-pr": "2", "#psy-pr-mod": "0", "#psy-mode": "normal", "#psy-path": "",
      "#psy-mod": "-25", "#psy-push-bonus": "1", "#psy-pr-dmg": "0",
      "#psy-pr-range": "0", "#psy-profile": "-1", "#psy-variant": "-1"
    }, { ".rule-mod:checked": [{ dataset: { value: "0", halve: "1" } }] }));

    expect(captured.chat[0].content).toContain("<label>Порог</label><b>38</b>");
  });
});

describe("psychic roll helpers", () => {
  it("rollPsyniscience делегирует общий бросок навыка", () => {
    const calls = [];

    rollPsyniscience(actor(), (...args) => calls.push(args));

    expect(calls[0]).toEqual(["Психочутьё", 52, "per", { skill: "psyniscience" }]);
  });

  it("rollPsyWpTest пишет карточку W + PR×5", async () => {
    captured.nextRoll = 42;

    await rollPsyWpTest(actor(), "Пси-капюшон", "Заметка");

    expect(captured.rolls).toEqual(["1d100"]);
    expect(captured.chat[0].content).toContain("<label>Порог</label><b>55</b>");
    expect(captured.chat[0].content).toContain("Успех");
  });

  it("activateNavigatorPower применяет штраф усталости и не вызывает феномены", async () => {
    const a = actor({ fatigue: 1 });
    const power = item({
      name: "Третий глаз",
      type: "navigatorPower",
      system: { testChar: "per", testMod: 5, range: "30 м", effect: "Смещение" }
    });
    captured.nextRoll = 40;

    await activateNavigatorPower(a, power);

    expect(captured.chat[0].content).toContain("<label>Порог</label><b>30</b>");
    expect(captured.chat[0].content).toContain("Навигатор не бросает");
    expect(captured.chat[0].content).toContain("Провал");
  });
});

describe("psychic sheet listeners", () => {
  it("activatePsychicListeners привязывает кнопки Псайканы к actor-only API", () => {
    const handlers = {};
    const html = {
      find: selector => ({
        click: fn => { handlers[`${selector}:click`] = fn; },
        change: fn => { handlers[`${selector}:change`] = fn; }
      })
    };
    const calls = { rolls: [], soulBurn: [] };
    const a = actor();

    activatePsychicListeners(html, a, {
      rollSkill: (...args) => calls.rolls.push(args),
      resolveSoulBurn: id => calls.soulBurn.push(id)
    });

    handlers[".psy-sense-btn:click"]();
    handlers[".psy-soulburn-btn:click"]();
    handlers[".psy-rating-input:change"]({ currentTarget: { value: "4" } });

    expect(calls.rolls[0]).toEqual(["Психочутьё", 52, "per", { skill: "psyniscience" }]);
    expect(calls.soulBurn).toEqual(["actor-1"]);
    expect(a.updates.at(-1)).toEqual({ "system.psyker.rating": 4 });
  });
});
