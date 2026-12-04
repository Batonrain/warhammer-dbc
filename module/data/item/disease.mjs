// module/data/item/disease.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БОЛЕЗНЬ — варп-зараза или обычная хворь: заразность, инкубация, симптомы и
//  чем лечится. Работает, пока active.
// ════════════════════════════════════════════════════════════════════════════

export class DiseaseData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ArrayField, SchemaField } = foundry.data.fields;
    return {
      diseaseType: new StringField({ initial: "warp", label: "Природа" }),
      severity:    new StringField({ initial: "", label: "Тяжесть" }),
      god:         new StringField({ initial: "nurgle", label: "Бог" }),
      contagion:   new StringField({ initial: "", label: "Заразность" }),
      incubation:  new StringField({ initial: "", label: "Инкубация" }),
      symptoms:    new StringField({ initial: "", label: "Симптомы" }),
      vectors:     new StringField({ initial: "", label: "Пути передачи" }),
      // Те же пути передачи, но структурно: каждому — свой тест заражения T±N
      // (кнопка «Заражение» на болезни, combat/disease-infection.mjs). Текст
      // выше остаётся словом книги; пусто — книга Порога не даёт («на усмотрение
      // МИ», авто-заражение), заражает ГМ. Сверка с текстом —
      // test/data/disease-vectors-vs-book.test.mjs.
      vectorTests: new ArrayField(new SchemaField({
        label: new StringField({ initial: "", label: "Путь передачи" }),
        char:  new StringField({ initial: "t", label: "Характеристика теста" }),
        mod:   new NumberField({ initial: 0, integer: true, nullable: false, label: "Модификатор" })
      }), { label: "Тесты заражения" }),
      // Последствия заражения, которые система исполняет сама (Sahara task-3ab7,
      // rules/disease-infection.mjs::infectionEffects): charDamage — «немедленно
      // 2d10 урона в А» (Хворь Слабости), autoSuccessPoint — «Очко Бесчестия/
      // Судьбы после провала = авто-успех» (Ходячая Оспа). Текст книги остаётся
      // в vectors; пусто — болезнь заражает без последствий.
      infectionEffects: new ArrayField(new SchemaField({
        kind:    new StringField({ initial: "charDamage", label: "Вид последствия" }),
        label:   new StringField({ initial: "", label: "Подпись" }),
        char:    new StringField({ initial: "ag", label: "Характеристика (для урона)" }),
        formula: new StringField({ initial: "", label: "Формула урона" })
      }), { label: "Последствия заражения" }),
      cure:        new StringField({ initial: "", label: "Лечение" }),
      active:      new BooleanField({ initial: false, label: "Действует" }),

      // ── Течение болезни (core-11 п.2, Основная книга стр. 470–472) ─────────
      // Читают rules/disease-course.mjs и combat/disease-course.mjs (часы
      // Состояний), rules/fatigue-locks.mjs и sheets/tabs/conditions.mjs.
      // Пустые значения — болезнь ведёт себя как раньше (только текст).
      //
      // Усталость: «1 уровень Усталости, который не может быть снят до
      // окончания болезни» (fatigueLock), «не может никак снять последний
      // уровень Усталости» (fatigueKeepLast), «не может снимать Усталость
      // любым способом» и «если… теряет сознание от Усталости… вместо этого
      // умирает» (Вздох Смерти — fatigueNoRemoval, faintIsDeath).
      fatigueLock:      new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Неснимаемая Усталость" }),
      fatigueKeepLast:  new BooleanField({ initial: false, label: "Последний уровень Усталости не снимается" }),
      fatigueNoRemoval: new BooleanField({ initial: false, label: "Усталость не снимается ничем" }),
      faintIsDeath:     new BooleanField({ initial: false, label: "Обморок от Усталости — смерть" }),
      // Тесты и урон по часам: everyHours — раз в N часов от заражения;
      // morning — «утром каждого дня»; char пусто — урон без теста. formula —
      // бросок урона, {dof} — Провалы теста («Провалы урона в Т» → "{dof}").
      // keys — Характеристики через запятую, "wounds" — непоглощаемый урон в
      // торс (Чума Неверия). locked — урон не восстанавливается, пока болезнь
      // не излечена.
      periodicTests: new ArrayField(new SchemaField({
        label:      new StringField({ initial: "", label: "Подпись" }),
        everyHours: new NumberField({ initial: 0, min: 0, nullable: false, label: "Раз в N часов" }),
        morning:    new BooleanField({ initial: false, label: "Утром каждого дня" }),
        char:       new StringField({ initial: "t", label: "Характеристика теста (пусто — без теста)" }),
        mod:        new NumberField({ initial: 0, integer: true, nullable: false, label: "Модификатор" }),
        formula:    new StringField({ initial: "{dof}", label: "Урон ({dof} — Провалы)" }),
        keys:       new StringField({ initial: "t", label: "Куда урон" }),
        locked:     new BooleanField({ initial: false, label: "Не лечится до излечения" }),
        // «Вне постели» (Тяжёлая болезнь): тик пропускается, пока режим лечения — Постельный.
        notInBed:   new BooleanField({ initial: false, label: "Только вне постельного режима" }),
        // Стадии по числу провалов (Трескающиеся Кости): countFail — провал теста
        // не бьёт уроном, а прибавляет 1 к счётчику failStage.count; minCount/
        // maxCount — тик идёт, только пока счётчик в этих пределах (0 — без предела);
        // bleeding — тик накладывает Кровотечение.
        countFail:  new BooleanField({ initial: false, label: "Провал — +1 к счётчику стадий" }),
        minCount:   new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Со стадии (провалов)" }),
        maxCount:   new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "По стадию (провалов)" }),
        bleeding:   new BooleanField({ initial: false, label: "Накладывает Кровотечение" }),
        // Критический Эффект от провала (Воспалённый Саван — «Крит. Эффект I 1d5+Провалы
        // в торс»; Проклятие Гнили — «C 1d5+Провалы во все части тела, +1 за каждый
        // проваленный тест»). critType — вид урона таблицы; critFormula — уровень,
        // {dof} — Провалы, {count} — сколько тестов уже провалено (critGrow копит).
        critType:       new StringField({ initial: "", label: "Крит. Эффект: вид урона" }),
        critFormula:    new StringField({ initial: "", label: "Крит. Эффект: уровень" }),
        critAll:        new BooleanField({ initial: false, label: "Крит во все части тела" }),
        critGrow:       new BooleanField({ initial: false, label: "Каждый провал +1 к криту" }),
        // Саван: «Покровительство Нургла игнорирует криты с Кровотечением/смертью».
        critSkipPatron: new StringField({ initial: "", label: "Покровитель, которому криты с Кровотечением/смертью не страшны" }),
        // Мортус (Цветение): «больной получает ещё дополнительную усталость» — Усталость за тик.
        fatigueGain:    new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Усталости за тик" }),
        // Штамм Фидаэ: «За каждый пункт истончения Завесы этот тест получает штраф −10».
        modPerVeil:     new NumberField({ initial: 0, integer: true, nullable: false, label: "Мод. за ступень Завесы" })
      }), { label: "Тесты по часам" }),
      // «Персонажи, имеющие покровительство Нургла, (и орки) игнорируют все
      // эффекты этой болезни» — болезнь у такого носителя не действует
      // (rules/disease-immunity.mjs). immuneTraits — имена Черт через запятую.
      immunePatron: new StringField({ initial: "", label: "Не действует на Покровителя" }),
      immuneTraits: new StringField({ initial: "", label: "Не действует на носителей Черт" }),
      // Штамм Цветения (rules/blossom-strains.mjs): poxus, mortus, necrosus, dolorus, tentarus, technophage.
      strain: new StringField({ initial: "", label: "Штамм" }),
      // Проклятие Гнили: «теряет иммунитет к обычным болезням» (Оолитическая Почка).
      losesCommonImmunity: new BooleanField({ initial: false, label: "Снимает иммунитет к обычным болезням" }),
      // Проклятие Гнили: «Любой C(Tx) урон по больному увеличивается на T.b больного».
      toxicPlusTb: new BooleanField({ initial: false, label: "C(Tx) урон по больному +T.b" }),
      // Ходячая Оспа: «Сразу после заражения больной делает бросок W+0. При Успехе…
      // 1 непоглощаемого R Dmg в начале каждого своего Хода, пока не умрёт. При
      // неудаче он Оглушается на 3 Хода… получает +10 Ран и Трейты…» — тест сразу
      // после заражения (combat/disease-course.mjs::onInfectStep); failTraitId —
      // Черта из пака traits, которую получает провалившийся (Оспоходец).
      onInfect: new SchemaField({
        char:              new StringField({ initial: "", label: "Тест сразу после заражения (пусто — нет)" }),
        mod:               new NumberField({ initial: 0, integer: true, nullable: false, label: "Модификатор" }),
        successTurnWounds: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Успех: непоглощаемых Ран в начале Хода" }),
        failStunRounds:    new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Провал: Оглушён, Раундов" }),
        failTraitId:       new StringField({ initial: "", label: "Провал: Черта из пака" })
      }),
      infectResult: new StringField({ initial: "", label: "Итог теста при заражении (пишет система)" }),
      // Вздох Смерти: «Каждый раз, когда больной получает Усталость, он испускает
      // психическую волну… на всех существ в радиусе 7 м. Все они должны пройти
      // тест на Т+0, или заразиться» — карточка с кнопками заражения.
      fatigueWave: new SchemaField({
        radius: new NumberField({ initial: 0, min: 0, nullable: false, label: "Волна при Усталости, м (0 — нет)" }),
        char:   new StringField({ initial: "t", label: "Тест волны" }),
        mod:    new NumberField({ initial: 0, integer: true, nullable: false, label: "Мод. теста волны" })
      }),
      // Носитель Черты trait бьёт в рукопашной (Оспоходец, Чумной Зомби): рана с
      // непоглощённым уроном — тест заражения char+mod (пусто — без теста);
      // killedInfect — «убитые рукопашными атаками… автоматически заражаются»;
      // killedRise — «убив незаражённое существо… жертва сама поднимается как Зомби».
      meleeSpread: new SchemaField({
        trait:        new StringField({ initial: "", label: "Распространяет носитель Черты" }),
        char:         new StringField({ initial: "", label: "Тест при ране" }),
        mod:          new NumberField({ initial: 0, integer: true, nullable: false, label: "Мод. теста при ране" }),
        killedInfect: new BooleanField({ initial: false, label: "Убитый — заражён сразу" }),
        killedRise:   new BooleanField({ initial: false, label: "Убитый — восстаёт" })
      }),
      // Смерть больного → восстание (Чума Неверия: «через 7 минут он встаёт как
      // Чумной Зомби… восстанавливает весь запас Ран и сразу же удваивает их»).
      riseOnDeath: new SchemaField({
        traitId:      new StringField({ initial: "", label: "Черта восставшего (пак traits)" }),
        delayMinutes: new NumberField({ initial: 0, min: 0, nullable: false, label: "Через, минут" }),
        doubleWounds: new BooleanField({ initial: false, label: "Раны восстановить и удвоить" })
      }),
      // Гниль Нургла: «Когда Т упадёт до 0 и персонаж умирает, из его трупа
      // призывается Чумонос… до 7 дней. Если у персонажа было Inf 50+ — Герольд Нургла».
      onDeathSummon: new SchemaField({
        actorId:    new StringField({ initial: "", label: "Призывается (пак bestiary)" }),
        altActorId: new StringField({ initial: "", label: "…или при высоком Inf" }),
        altInfMin:  new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Inf не ниже" }),
        days:       new NumberField({ initial: 0, min: 0, nullable: false, label: "Существует, суток" })
      }),
      // Мемовирус (rules/disease-symptoms.mjs): автоуспех «вспомнить», тест W−20
      // перед новым знанием, −5/неделю к социальным до −20.
      recallAuto:    new BooleanField({ initial: false, label: "Вспомнить — автоуспех" }),
      curiosityMod:  new NumberField({ initial: 0, integer: true, nullable: false, label: "Тест W перед новым знанием" }),
      socialPerWeek: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Штраф к социальным за неделю" }),
      socialMax:     new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Потолок штрафа к социальным" }),
      // Вирус Облитератора: стадии по неделям (rules/disease-symptoms.mjs).
      obliteratorVirus: new BooleanField({ initial: false, label: "Вирус Облитератора" }),
      oblStage:         new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Достигнутая стадия (пишет система)" }),
      // «Излечение возможно только в инкубационный период и первую неделю».
      cureWindowDays: new NumberField({ initial: 0, min: 0, nullable: false, label: "Лечится только первые N суток" }),
      // Штамм Фидаэ: «Когда его I опускается до 0, он умирает».
      deathChar: new StringField({ initial: "", label: "Смерть, когда Характеристика дошла до 0" }),
      // Счётчик стадий (Трескающиеся Кости): count пишет система; deathAt —
      // столько провалов = смерть; bonusFrom…bonusTo — на этих стадиях
      // +bonusValue к бонусу bonusChar («+2 T.b» на 1–2 провалах).
      failStage: new SchemaField({
        count:      new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Провалов набрано" }),
        deathAt:    new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Смерть на провале" }),
        bonusFrom:  new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Бонус со стадии" }),
        bonusTo:    new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Бонус по стадию" }),
        bonusChar:  new StringField({ initial: "", label: "Бонус какой Характеристики" }),
        bonusValue: new NumberField({ initial: 0, integer: true, nullable: false, label: "Прибавка к бонусу" }),
        deathText:  new StringField({ initial: "", label: "Текст смерти на последнем провале" }),
        // На стадиях бонуса (bonusFrom…bonusTo): «не может получить перелом костей и
        // игнорирует соответствующие критические эффекты» и «+4 T.b против I урона»
        // (impactBonus — прибавка к Поглощению сверх bonusValue).
        unbreakable: new BooleanField({ initial: false, label: "Нет переломов на стадиях бонуса" }),
        impactBonus: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Доп. T.b против I урона" }),
        // Стадии capFrom…capTo: «S, T и A снижаются до 7. Он имеет только 1 ОД в раунд
        // и 0 реакций, а каждое полудействие или ментальное действие требует теста
        // W+10, или… в течение следующей минуты больной полностью беспомощен».
        capFrom:      new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Потолок со стадии" }),
        capTo:        new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Потолок по стадию" }),
        capChars:     new StringField({ initial: "", label: "Какие Характеристики не выше" }),
        capValue:     new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Не выше" }),
        apCap:        new NumberField({ initial: -1, integer: true, min: -1, nullable: false, label: "ОД в раунд (−1 — без потолка)" }),
        reactionsCap: new NumberField({ initial: -1, integer: true, min: -1, nullable: false, label: "Реакций (−1 — без потолка)" }),
        painChar:     new StringField({ initial: "", label: "Тест боли на каждое действие" }),
        painMod:      new NumberField({ initial: 0, integer: true, nullable: false, label: "Мод. теста боли" }),
        // Подписи стадий для карточки: на from…to провалах — text.
        stageTexts: new ArrayField(new SchemaField({
          from: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "С провала" }),
          to:   new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "По провал" }),
          text: new StringField({ initial: "", label: "Что происходит" })
        }))
      }),
      // Лечение: cureMode "bank" — расширенный тест Medicae копит Успехи до
      // cureBank («набора 14 Успехов на расширенном тесте Medicae–40»; банк 1 —
      // одиночный тест), не чаще раза в cureEveryHours; "days" — проходит сама
      // за cureDays суток (формула, бросается при заражении), каждый Успех
      // Medicae сокращает срок на день. cureMod — модификатор теста по книге.
      cureMode:       new StringField({ initial: "", label: "Как лечится" }),
      cureMod:        new NumberField({ initial: 0, integer: true, nullable: false, label: "Модификатор лечения" }),
      cureBank:       new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Банк Успехов" }),
      cureEveryHours: new NumberField({ initial: 0, min: 0, nullable: false, label: "Тест лечения не чаще, ч" }),
      cureDays:       new StringField({ initial: "", label: "Проходит сама за, суток" }),
      // cureMode "rest" (Вздох Смерти): «неделя непрерывного отдыха… затем тест
      // Т+20: успех — излечение, провал — +1 Усталость». cureRestDays суток подряд
      // в режиме Отдых/Постельный, тест cureChar с cureMod; restSince пишет система.
      cureRestDays:   new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Суток непрерывного отдыха" }),
      cureChar:       new StringField({ initial: "t", label: "Характеристика теста после отдыха" }),
      restSince:      new NumberField({ initial: 0, nullable: false, label: "Отдыхает с (worldTime)" }),
      // Состояние течения (пишет система): момент заражения, накопленные
      // Успехи, последний тест лечения, момент выздоровления.
      infectedAt:   new NumberField({ initial: 0, nullable: false, label: "Заражён (worldTime)" }),
      cureProgress: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Набрано Успехов" }),
      cureLastAt:   new NumberField({ initial: 0, nullable: false, label: "Последний тест лечения (worldTime)" }),
      cureEndsAt:   new NumberField({ initial: 0, nullable: false, label: "Пройдёт сама (worldTime)" }),
      // Нарастающая болезнь (Чума Разрушения, rules/disease-escalation.mjs): штраф
      // за день накопительно, Беспомощен при штрафе > T, «взрыв» на день burstDay;
      // Астартес — 0 Ран и новый цикл, astartesCycles циклов. cycle/cycleAt пишет система.
      // «Использовал все очки действия за Ход → 1d5 урона А» (Хворь Слабости):
      // формула и Характеристики; пусто — нет. Излечение «полным восстановлением
      // урона А» — болезнь проходит, когда урон в эти Характеристики сошёл в 0.
      // Хрупкая Кома: «Его T не может упасть ниже 1, но когда W падает ниже 0,
      // больной заключается в… кому» — пол T от урона этой болезни и кома при W 0.
      tFloor:      new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "T не ниже (от этой болезни)" }),
      comaAtZeroWp: new BooleanField({ initial: false, label: "Кома, когда W дошла до 0" }),
      // Хрупкая Кома (Книга Болезней стр. 28): «восстанавливает W только через 7
      // недель комы, получая 2d10 W» — срок и бросок; comaAt пишет система.
      comaRecoverWeeks:   new NumberField({ initial: 0, min: 0, nullable: false, label: "Выход из комы через, недель" }),
      comaRecoverFormula: new StringField({ initial: "", label: "Восстановление W при выходе" }),
      comaAt:             new NumberField({ initial: 0, nullable: false, label: "В коме с (worldTime)" }),
      // «Пока T существа 10 и ниже, оно теряет иммунитет ко всем болезням, неважно
      // какой у него был источник, кроме как от Stuff of Nightmares».
      immunityLossAtT: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "T не выше — нет иммунитета к болезням" }),
      // «Больной должен каждый день тратить по 3 часа в непрерывной медитации, что
      // отменяет потерю характеристик. Один день отменяет потерю сегодняшней и
      // прошлой характеристики… пока больной полностью не восстановится, после
      // чего болезнь погибает» — кнопка на утренней карточке.
      meditationHours: new NumberField({ initial: 0, min: 0, nullable: false, label: "Медитация от потерь, часов в день" }),
      allApDamage: new SchemaField({
        formula: new StringField({ initial: "", label: "Урон за Ход со всеми ОД" }),
        keys:    new StringField({ initial: "", label: "В какие Характеристики" })
      }, { label: "Урон за все ОД" }),
      escalation: new SchemaField({
        perDay:         new NumberField({ initial: 0, min: 0, nullable: false, label: "Штраф за день" }),
        helplessAboveT: new BooleanField({ initial: false, label: "Беспомощен при штрафе больше T" }),
        burstDay:       new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "День развязки" }),
        astartesCycles: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Циклов у Астартес" }),
        burstText:      new StringField({ initial: "", label: "Текст развязки (смерть)" }),
        cycleText:      new StringField({ initial: "", label: "Текст развязки у Астартес (новый цикл)" }),
        cycle:          new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Цикл" }),
        cycleAt:        new NumberField({ initial: 0, nullable: false, label: "Начало цикла (worldTime)" })
      }, { label: "Нарастание" }),
      description: new HTMLField({ initial: "", label: "Описание" }),
      notes:       new HTMLField({ initial: "", label: "Заметки" }),
      bookSource:  new StringField({ initial: "", label: "Книга-источник" })
    };
  }
}
