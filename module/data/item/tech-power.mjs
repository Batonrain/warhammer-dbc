// module/data/item/tech-power.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ТЕХНОЧУДО — сила техножреца: проверка навыка (обычно Технология),
//  расход Когнитивности и энергии, «скомпилированные» чудеса держатся сами.
// ════════════════════════════════════════════════════════════════════════════

/** Умолчание `effects`: те же нули, что раздавал template.json. */
function emptyEffects() {
  // Пара charBonusStat/charBonusValue — см. psychic-power.mjs: не заполнена
  // нигде, но её читает legacyEffectsToChanges, поэтому оставлена как была.
  return { charBonusStat: "", charBonusValue: 0, charBonuses: [] };
}

import { migrateCharBonusPair } from "./_legacy-char-bonus.mjs";

export class TechPowerData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ObjectField, ArrayField } = foundry.data.fields;
    const num  = (initial, label) => new NumberField({ initial, nullable: false, label });
    const list = label => new ArrayField(new ObjectField(), { label });
    return {
      description:   new HTMLField({ initial: "", label: "Описание" }),
      notes:         new HTMLField({ initial: "", label: "Заметки" }),
      discipline:    new StringField({ initial: "", label: "Дисциплина" }),
      subtype:       new StringField({ initial: "", label: "Подтип" }),
      // Пусто — у чуда нет моделируемого типа (в книге «Тип: –» или только
      // Реагирование/Физическое/Стрельба…, core-7 п.1). Раньше умолчание было
      // «imperative», и 59 чудес книги без типа показывали «Императив (X)».
      miracleType:   new StringField({ initial: "", label: "Тип чуда" }),
      extraTypes:    new ArrayField(new ObjectField(), { label: "Дополнительные типы" }),
      // X основного типа формулой («Императив (I.b×2)»): «I.b», «I.b*2».
      // Пусто — X берётся числом из rating (rules/tech-miracle-data.mjs::techRating).
      ratingFormula: new StringField({ initial: "", label: "X формулой" }),
      iron:          new StringField({ initial: "", label: "Железо" }),
      // Книжная цена в Опыте (wdbc-2b61) — фиксированная, не зависит от
      // Склонностей/Мировоззрения (мигрирована в module/migrations/tech-power-costs.mjs).
      cost:          num(0, "Стоимость в опыте"),
      rating:        num(1, "Рейтинг"),
      cognitionCost: num(1, "Расход Когнитивности"),
      energyCost:    num(0, "Расход энергии"),
      // Цена активации «X ⚙» (стр. 367–392: Вокс Всеведенье, Голографическая
      // Маска…): X выбирает техножрец при активации, выбор кладётся в xValue.
      costX:         new BooleanField({ initial: false, label: "Цена X ⚙ (выбор при активации)" }),
      xValue:        num(0, "Выбранный X"),
      // Процесс (стр. 368): чудо можно держать активным, платя цену в начале
      // Хода. «Процесс: Да» — бесплатно (process без цены); «Нет» — false.
      process:       new BooleanField({ initial: false, label: "Процесс" }),
      sustainCost:   num(0, "Стоимость поддержания"),
      // Цена Процесса в ⚡ (7 чудес, «1 ⚙, 1 ⚡»): платится Катушкой, при
      // нехватке — Усталостью, Компенсатор снижает (core-7 п.3).
      sustainEnergy: num(0, "Поддержание в ⚡"),
      // «X ⚙ (У)» у Процесса — цена Процесса равна выбранному X (xValue).
      sustainCostX:  new BooleanField({ initial: false, label: "Цена Процесса = X" }),
      // «(У)» — Уникальный Процесс: «можно держать в Процессах только по
      // одному каждое» — второе одноимённое в Процесс не встаёт.
      uniqueProcess: new BooleanField({ initial: false, label: "Уникальный Процесс" }),
      sustainAction: new StringField({ initial: "free", label: "Действие поддержания" }),
      testSkill:     new StringField({ initial: "techUse", label: "Навык проверки" }),
      testMod:       num(0, "Модификатор проверки"),
      action:        new StringField({ initial: "full", label: "Действие" }),
      sustained:     new BooleanField({ initial: false, label: "Поддерживается сейчас" }),
      compiled:      new BooleanField({ initial: false, label: "Скомпилировано" }),
      // Срок без Процесса (пачка Ж): «до начала следующего Хода», «на 1d5 Раундов»
      // и т.п. — успешная активация включает записи Конструктора чуда на этот
      // срок (та же метка psyTimed, что у психосил, rules/psy-duration.mjs).
      // Пусто — срока нет. Формула числом/от «int» (I.b); единица — round/minute/hour.
      activeDuration: new StringField({ initial: "", label: "Срок без Процесса" }),
      activeUnit:    new StringField({ initial: "round", label: "Единица срока" }),
      range:        new StringField({ initial: "", label: "Дальность" }),
      damage:        new StringField({ initial: "", label: "Урон" }),
      damageType:    new StringField({ initial: "energy", label: "Тип урона" }),
      // Подвид из скобок книги (wdbc-9zpt) — см. psychic-power.mjs.
      damageSubtype: new StringField({ initial: "", label: "Подвид урона" }),
      penetration:   num(0, "Пробитие"),
      // Пробитие формулой поверх числа («Pen ½I.b» книги) — rules/tech-power-pen.mjs.
      penetrationFormula: new StringField({ initial: "", label: "Пробитие (формула)" }),
      // Свойства атаки Техночуда (тот же реестр, что у оружия и психосил, стр.
      // 166-170): раньше их негде было завести, и Экстремальный урон, Рвущее
      // и подобное для техночудес не считались вовсе — только текстом в «Эффекте».
      weaponProps:   list("Свойства атаки"),
      effect:        new StringField({ initial: "", label: "Эффект" }),
      // «Негативно воздействующее» Техночудо (Digital Hatred / Цифровая
      // Ненависть, Sahara 3-2501): урон, помеха, отключение или иное вредящее
      // воздействие на цель. Проставляется в паке по книге; читает
      // rules/digital-hatred.mjs. false по умолчанию — пользовательское чудо
      // скидки не получает, пока автор не отметил его вредящим.
      harmful:       new BooleanField({ initial: false, label: "Вредит цели" }),
      effects:      new ObjectField({ initial: emptyEffects, label: "Механика" }),
      bookSource:    new StringField({ initial: "", label: "Книга-источник" })
    };
  }

  /** @override — общий разбор пары charBonusStat/charBonusValue. */
  static migrateData(source) { return migrateCharBonusPair(source); }
}
