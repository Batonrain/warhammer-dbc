// module/data/item/psychic-power.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПСИХОСИЛА — бросок Психической Дисциплины, стоимость в ПР, поддержание.
//  Атакующая сила несёт ещё и профиль оружия (урон, пробитие, свойства).
//
//  `effects` — свободный объект, как у Черты и Таланта: механика поддерживаемой
//  силы переезжает в ActiveEffect (migrations/item-effects.mjs), а усиление
//  оружия (weaponBuff) читает combat/weapon-mods.mjs.
// ════════════════════════════════════════════════════════════════════════════

/** Умолчание `effects`: те же нули, что раздавал template.json. */
function emptyEffects() {
  return {
    // Пара charBonusStat/charBonusValue у сил не заполнена ни в одном предмете
    // пака и на лист не выведена, но её всё ещё читает legacyEffectsToChanges —
    // оставлена как была, чтобы перевод типа ничего не менял в механике.
    charBonusStat: "", charBonusValue: 0, charBonuses: [],
    armourAll: 0, fearRating: 0, sizeMod: 0, grantedTraits: "",
    // wdbc-vxgd: balanceMod — тот же канал, что у Модификаций оружия
    // (combat/weapon-mods.mjs::getModEffects), для книжных бонусов вида
    // «+1 Баланс», которые НЕ являются записью system.weaponProps (Баланс —
    // отдельное числовое поле оружия system.balance, читаемое напрямую
    // combat/defense.mjs::parryProfile, а не список свойств).
    weaponBuff: {
      enabled: false, scope: "equipped",
      damageMod: 0, penMod: 0, rangeMod: 0, balanceMod: 0, addProps: []
    }
  };
}

import { migrateCharBonusPair } from "./_legacy-char-bonus.mjs";

export class PsychicPowerData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ObjectField, ArrayField } = foundry.data.fields;
    const num  = (initial, label) => new NumberField({ initial, nullable: false, label });
    const list = label => new ArrayField(new ObjectField(), { label });
    return {
      description:   new HTMLField({ initial: "", label: "Описание" }),
      notes:         new HTMLField({ initial: "", label: "Заметки" }),
      // Книжная цена в Опыте (wdbc-2b61) — фиксированная, не зависит от
      // Склонностей/Мировоззрения (в отличие от Талантов/Навыков). Метка
      // "в ПР" — старая ошибка: Пси-Рейтинг для применения силы хранит
      // prRequired ниже, cost всегда был ценой покупки за опыт.
      cost:          num(0, "Стоимость в опыте"),
      discipline:    new StringField({ initial: "", label: "Дисциплина" }),
      subtype:       new StringField({ initial: "", label: "Подтип" }),
      powerType:     new StringField({ initial: "attack", label: "Тип силы" }),
      extraTypes:    list("Дополнительные типы"),
      shootSubtype:  new StringField({ initial: "", label: "Подтип стрельбы" }),
      prRequired:    num(1, "Требуемый ПР"),
      // Полное книжное требование строкой — «Метка Слаанеш, PR 4+, T 40+»
      // (wdbc-k1q4). prRequired выше несёт только PR и потому не мог выразить
      // ни Метку Бога, ни порог Характеристики: у Божественных Дисциплин
      // требование из трёх частей, и две из них были не видны нигде, кроме
      // книги. Разбирается тем же checkRequirement, что и у Талантов.
      requirement:   new StringField({ initial: "", label: "Требование" }),
      // «Может быть манифестирована только при Истончении Реальности N или выше»
      // (toad-psykers, Демонический Слуга; Sahara 0-toad-psykers). null — условия
      // нет; 0 — настоящий порог, поэтому поле обнуляемое, а не «0 = нет», как
      // veilMin у ритуала. Читает rules/veil-steps.mjs::powerVeilGate.
      veilMin:       new NumberField({ initial: null, nullable: true, integer: true, label: "Истончение Завесы не ниже" }),
      testChar:      new StringField({ initial: "wp", label: "Характеристика проверки" }),
      testMod:       num(0, "Модификатор проверки"),
      action:        new StringField({ initial: "half", label: "Действие" }),
      // Дальность — строка: в книге это и «10 м», и «Бонус Воли × 5 м».
      range:         new StringField({ initial: "", label: "Дальность" }),
      // wdbc-efyl: книга (core.json, глава ПСИХОСИЛЫ) прямым текстом описывает
      // силы с ДВУМЯ дальностями — «Некоторые психосилы имеют две дальности,
      // вторая из которых – дальность поддержания, отмеченная как (П)» —
      // поэтому это второе книжное число, а не производное от `range` (не
      // может быть вычислено оверрайдом: у Concentration/Концентрация PR×1м
      // манифестации и PR×5м поддержания — разные множители, не совпадающие
      // константы). Пусто (подавляющее большинство сил) — своей отдельной
      // (П)-дальности книга не даёт, «радиус поддержания» силы = `range`.
      // Тот же текстовый формат, тот же парсер (module/rules/psy-range.mjs).
      sustainRange:  new StringField({ initial: "", label: "Дальность поддержания (П)" }),
      sustainable:   new BooleanField({ initial: false, label: "Поддерживаемая" }),
      sustainCost:   num(1, "Стоимость поддержания"),
      // Тип «Цикл (X)» (книга стр. 289): при эPR каста ≥ X поддержание не стоит тPR,
      // не больше ½I.b▲ таких сил (rules/psy-cycle.mjs). 0 — у силы этого Типа нет.
      cycle:         num(0, "Цикл (X)"),
      // Срок эффекта без поддержания (core-6 п.1, rules/psy-duration.mjs): формула от PR
      // и единица. Пусто — срок берётся из Типа «Длительное (X)» в тексте, иначе его нет.
      activeDuration: new StringField({ initial: "", label: "Срок эффекта (формула от PR)" }),
      activeUnit:     new StringField({ initial: "round", label: "Единица срока" }),
      sustainAction: new StringField({ initial: "free", label: "Действие поддержания" }),
      damage:        new StringField({ initial: "", label: "Урон" }),
      damageType:    new StringField({ initial: "energy", label: "Тип урона" }),
      // Подвид из скобок книги («1d10+PR E(Fl)», wdbc-9zpt) — ключ
      // DAMAGE_SUBTYPES или "" (книга не называет). Та же роль, что у
      // weapon.damageSubtype: едет на кнопку «Применить урон».
      damageSubtype: new StringField({ initial: "", label: "Подвид урона" }),
      // Формула, не число (wdbc-5kd): книга местами задаёт Пробитие через ПР
      // самого псайкера — «Разрушение» Pen=PR, «Сверхъестественный Шторм»
      // Pen=PR×3 (записывается как «PR*3»). Прежнее NumberField умело хранить
      // только константу — авторам пака оставалось писать в notes и класть 0,
      // выдуманное значение. Читается тем же способом, что и damage: «PR»
      // подставляется реальным эПР манифестации (module/sheets/tabs/psychic.mjs),
      // остаток считает module/rules/mech-formula.mjs. Голое число — валидная
      // формула из одного терма, старые данные пака (просто "0"/"8"/…) не ломаются.
      penetration:   new StringField({ initial: "0", label: "Пробитие" }),
      // «Х» (wdbc-ufns, Vortex of Doom: «Х = ½Успехи(окр.▲)», книга использует
      // ОДНО производное число сразу в damage/penetration/weaponProps-rating).
      // Формула тем же языком, что rating/penetration («ceil(СУ/2)», «PR» и
      // т.п.) — считается ОДИН раз в psychic.mjs::executePsychotest
      // (combat/weapon-properties.mjs::resolvePropRating) и подставляется
      // текстом («Х») во все формулы этого предмета. Пусто — предмет «Х» не
      // использует, ничего не подставляется (подавляющее большинство сил).
      xFormula:      new StringField({ initial: "", label: "Формула «Х» (производное значение психосилы)" }),
      // Персистентная зона типа «Вихрь Рока» (wdbc-ufns) — раундовый тест
      // поддержания + Реакции других псайкеров, module/regions/vortex-zone.mjs.
      // true только у предметов с этой книжной механикой (пока один — Vortex
      // of Doom); кнопка размещения на карточке манифестации показывается,
      // только когда этот флаг стоит (не по факту наличия Blast вообще).
      vortexPersistent: new BooleanField({ initial: false, label: "Персистентная зона (Вихрь Рока)" }),
      weaponProps:   list("Свойства оружия"),
      charDamageStat:    new StringField({ initial: "", label: "Урон по характеристике" }),
      charDamageFormula: new StringField({ initial: "", label: "Формула урона по характеристике" }),
      profiles:      list("Дополнительные профили"),
      variants:      list("Вариации броска"),
      // Тест Сопротивления ЦЕЛИ (wdbc-5vf4) — книжный формат «Психотест X vs
      // Y+N» (стр. 289 далее): resistChar пуст = сила не требует встречного
      // теста цели (Изменение/Вливание без сопротивления, чисто
      // информационные/союзные силы). Непусто — характеристика (CHARACTERISTICS,
      // тот же набор ключей, что и у testChar/charBonusOptions), которой цель
      // защищается, + resistMod — модификатор ЕЁ теста (в книге почти всегда
      // +0; построчный разбор всех 83 сил с полем — wdbc-3x1n — нашёл ровно
      // один пример с отличным от нуля модификатором: Mentor/Ментор, −20).
      // ЖИВОЙ ЗАПРОС, не запись Конструктора: читается прямо при манифестации
      // (module/sheets/tabs/psychic.mjs::executePsychotest), как уже устроены
      // testChar/testMod рядом — не ActiveEffect (эффект метит ЧУЖОЙ, ещё не
      // существующий на момент получения предмета тест — считать заранее
      // нечем) и не перманентная правка (ничего не хранится).
      resistChar:    new StringField({ initial: "", label: "Тест Сопротивления цели (характеристика)" }),
      resistMod:     num(0, "Модификатор теста Сопротивления цели"),
      // Сила воздействует на РАЗУМ цели (Телепатия и подобные): носитель Ментального Гнева в Ярости
      // отвечает на неё Ступором кастера на 1 Раунд и игнорирует эффект (rules/mental-rage.mjs,
      // combat/mental-rage.mjs). Ставится по книжному тексту силы, не по Дисциплине.
      mindEffect:    new BooleanField({ initial: false, label: "Воздействует на разум цели" }),
      effect:        new StringField({ initial: "", label: "Эффект" }),
      isSustained:   new BooleanField({ initial: false, label: "Поддерживается сейчас" }),
      // wdbc-8m0x: степень успеха психотеста, на которой сейчас манифестирована
      // поддерживаемая сила — сила/длительность эффекта часто завязаны на неё
      // (стр. 289 и тексты конкретных сил), а без хранения приходится помнить
      // или искать в истории чата. null = нет сохранённого результата (ещё не
      // манифестировалась или поддержание снято). Пишется в executePsychotest
      // тем же item.update, что и isSustained (module/sheets/tabs/psychic.mjs),
      // и сбрасывается в null там же при снятии поддержания.
      sustainedDegree: new NumberField({ initial: null, nullable: true, integer: true, label: "Степень успеха (поддержание)" }),
      // wdbc-1wvn: эPR, на котором сила была манифестирована — держится, пока
      // сила поддерживается, тем же приёмом, что sustainedDegree выше. Книга
      // (core.json, определение эPR): «если описание психосилы упоминает PR,
      // это эPR» — сустейн-баффы к ДРУГИМ тестам (Sharpened Senses, Muscle
      // Mass, Telekine Mantle, Force Armor, Inner Clock) должны считать бонус
      // по эPR МОМЕНТА КАСТА, а не по текущему тPR персонажа, который меняется
      // независимо (снятие/взятие других поддерживаемых сил). item-rules.mjs
      // (ruleFromEntry, modCharBonus:"pr") читает это поле вместо
      // actor.system.psyker.currentRating, если оно не null. Пишется тем же
      // item.update, что и sustainedDegree (module/sheets/tabs/psychic.mjs),
      // и сбрасывается в null там же при снятии поддержания.
      sustainedEpr:    new NumberField({ initial: null, nullable: true, integer: true, label: "эPR (поддержание)" }),
      // wdbc-lmd2 (найдено внутри wdbc-q0q8): uuid актора-цели, зафиксированный
      // в момент включения «Поддерживать» (по game.user.targets, tabs/psychic.mjs).
      // Читает cross-actor источник module/rules/psychic-sustain-target.mjs —
      // способности «Цели психосилы получают...» (Dragon Scales/Wings of the
      // Phoenix), а не только владельцу. Пустая строка — цель не отмечена
      // (сила не поддерживается, либо игрок ничего не выделил при манифестации).
      sustainedTargetUuid: new StringField({ initial: "", label: "Цель поддержания (uuid)" }),
      // wdbc-vxgd: Force Blade — «магазин» покупки свойств оружия за Успехи
      // психотеста (книга: Персонаж может тратить Успехи, чтобы добавлять
      // психосиловому оружию свойства из прайс-листа 1-5 У. за штуку). Флаг
      // на психосиле, а не жёсткая привязка по имени предмета — если у
      // системы появится ВТОРАЯ такая сила, ей достаточно проставить этот
      // же флаг, диалог (module/apps/force-blade-choice.mjs) и запись в
      // system.effects.weaponBuff общие для любой психосилы с этим флагом.
      // Каталог покупаемых свойств — module/constants/force-blade-shop.mjs.
      hasWeaponShop: new BooleanField({ initial: false, label: "«Магазин» свойств оружия за Успехи" }),
      // Руна Сигиллитов (wdbc-exjp, DoomBC — Психокеры-Жабы, стр. 101-102):
      // «Псайкер получает возможность изучить Руну любой психосилы... за 50
      // опыта» — Руна привязана к КОНКРЕТНОЙ психосиле, поэтому это поле
      // самой психосилы (как isSustained/sustainedDegree выше), а не список
      // на акторе. У всех, кто не Сигиллит, поле просто лежит false и никем
      // не читается — читает только module/rules/sigillite-runes.mjs и Путь
      // Силы «Руны Сигиллитов» (tabs/psychic.mjs). runeLearnCost — сколько
      // реально уплачено (50, либо 100 за Prometheus Fire), нужно отдельно от
      // общей `cost`, чтобы обе траты складывались в system.experience.spentPsy
      // независимо (rules/character.mjs) и не путались местами в UI.
      runeLearned:   new BooleanField({ initial: false, label: "Руна изучена (Сигиллиты)" }),
      runeLearnCost: num(0, "Уплачено опыта за Руну"),
      effects:       new ObjectField({ initial: emptyEffects, label: "Механика" }),
      bookSource:    new StringField({ initial: "", label: "Книга-источник" })
    };
  }

  /** @override — общий разбор пары charBonusStat/charBonusValue. */
  static migrateData(source) { return migrateCharBonusPair(source); }
}
