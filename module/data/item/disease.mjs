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
        locked:     new BooleanField({ initial: false, label: "Не лечится до излечения" })
      }), { label: "Тесты по часам" }),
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
      // Состояние течения (пишет система): момент заражения, накопленные
      // Успехи, последний тест лечения, момент выздоровления.
      infectedAt:   new NumberField({ initial: 0, nullable: false, label: "Заражён (worldTime)" }),
      cureProgress: new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Набрано Успехов" }),
      cureLastAt:   new NumberField({ initial: 0, nullable: false, label: "Последний тест лечения (worldTime)" }),
      cureEndsAt:   new NumberField({ initial: 0, nullable: false, label: "Пройдёт сама (worldTime)" }),
      description: new HTMLField({ initial: "", label: "Описание" }),
      notes:       new HTMLField({ initial: "", label: "Заметки" }),
      bookSource:  new StringField({ initial: "", label: "Книга-источник" })
    };
  }
}
