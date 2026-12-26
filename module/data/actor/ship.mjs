// module/data/actor/ship.mjs
// ════════════════════════════════════════════════════════════════════════════
//  КОРАБЛЬ — корпус, характеристики и экипаж; всё оборудование лежит
//  предметами типа component, а `hull`/`chars` здесь — уже сведённый итог,
//  который пересчитывает documents/actor.mjs по установленным компонентам.
//
//  `distortions` — журнал искажений Осквернения (по записи на бросок),
//  `officers` — ростер должностей с прикреплёнными персонажами.
// ════════════════════════════════════════════════════════════════════════════

export class ShipData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { StringField, HTMLField, BooleanField, NumberField, ObjectField, SchemaField, ArrayField } = foundry.data.fields;
    const num = (initial, label) => new NumberField({ initial, nullable: false, label });
    const str = (initial, label) => new StringField({ initial, label });
    return {
      shipType:         str("transport", "Тип"),
      shipRelation:     str("neutral", "Отношение"),
      voidShieldsDown:  new BooleanField({ initial: false, label: "Пустотные щиты сбиты" }),
      // Прочность щитов (Книга Пустоты v4, гл. V, rules/ship-power.mjs): погашено попаданий
      // с начала своего СХ и «поднята только половина VS» после схлопывания/опускания.
      shieldsSpent:     num(0, "Погашено щитами"),
      shieldsHalf:      new BooleanField({ initial: false, label: "Щиты подняты наполовину" }),
      // Распределение энергии (гл. V): режим до начала следующего СХ и орудие режима «Орудия».
      powerMode:        str("even", "Распределение энергии"),
      powerGun:         str("", "Орудие под усиленной энергией"),
      origin:           str("", "Происхождение"),
      captain:          str("", "Капитан"),
      influence:        num(0, "Влияние"),
      spMax:            num(0, "Очки корабля"),
      passengersAboard: num(0, "Пассажиров на борту"),
      // Припасы: 6 — полный запас, дальше убывает по одному за переход.
      supplies:         new SchemaField({ value: num(6, "Запас") }, { label: "Припасы" }),
      // Плазменный бак, туны (Книга Пустоты v4, гл. VIII). Пусто (null) — бак полон.
      plasma:           new SchemaField({ value: new NumberField({ required: false, nullable: true, initial: null, min: 0, label: "Плазма" }) }, { label: "Плазма" }),
      defilement:       num(0, "Осквернение"),
      crewIsChaos:      new BooleanField({ initial: false, label: "Экипаж служит Хаосу" }),
      // Пророк Гэллерпокса (wdbc-1rno.1): заражена ли одна из жизнеобеспечивающих
      // систем корабля техновирусом Гэллерпокса. В системе нет отдельной
      // сущности «подсистема корабля» — заражение живёт на самом Ship-акторе
      // целиком (module/rules/prophet-of-gallerpox.mjs).
      gallerpoxInfected: new BooleanField({ initial: false, label: "Заражена Гэллерпоксом" }),
      distortions:      new ArrayField(new ObjectField(), { label: "Журнал искажений" }),
      hull: new SchemaField({
        spaceMax:       num(0, "Пространство"),
        powerGen:       num(0, "Генерация Мощности"),
        sp:             num(0, "Очки корабля"),
        turnArc:        str("90°", "Угол разворота"),
        weaponCapacity: str("", "Оружейные слоты")
      }, { label: "Корпус" }),
      chars: new SchemaField({
        speed:           num(0, "Скорость"),
        manoeuvrability: num(0, "Манёвренность"),
        detection:       num(0, "Обнаружение"),
        voidShields:     num(0, "Пустотные щиты"),
        armour:          num(0, "Броня"),
        turretRating:    num(0, "Рейтинг турелей"),
        hdw:             num(0, "Крейсерский ход (HDW)")
      }, { label: "Характеристики" }),
      hullIntegrity: new SchemaField({
        value: num(0, "Текущая"), max: num(0, "Максимум")
      }, { label: "Прочность корпуса" }),
      crew: new SchemaField({
        population: num(100, "Численность"),
        morale:     num(100, "Мораль"),
        moraleMax:  num(100, "Максимум морали"),
        rating:     str("", "Выучка")
      }, { label: "Экипаж" }),
      officers: new ArrayField(new ObjectField(), { label: "Должности" }),
      // Странности (Книга Пустоты v4, rules/ship-quirks.mjs): ключ строки таблицы
      // и её постоянные Свойства с уже брошенными кубиками.
      history: new SchemaField({
        key:       str("", "Предыстория"),
        shipProps: new ArrayField(new ObjectField(), { label: "Свойства Предыстории" })
      }, { label: "Предыстория" }),
      spirit: new SchemaField({
        key:       str("", "Характер машинного духа"),
        shipProps: new ArrayField(new ObjectField(), { label: "Свойства машинного духа" })
      }, { label: "Характер машинного духа" }),
      notes:    new HTMLField({ initial: "", label: "Заметки" }),
      // Аудит 25.12: книга-источник, как у техники; строка на листе — после макета UI.
      bookSource: str("", "Книга-источник")
    };
  }

  /**
   * @override — свободная заметка «Класс корпуса» (shipClass) снята со схемы
   * (wdbc-zuf4). У кораблей живых миров текст ещё лежит в _source и при
   * первом же update() ушёл бы как неизвестный ключ — дописываем его в
   * Заметки, если его там ещё нет. Идемпотентно.
   */
  static migrateData(source) {
    const cls = String(source?.shipClass || "").trim();
    if (cls) {
      const notes = String(source.notes || "");
      if (!notes.includes(cls)) source.notes = `<p>Класс корпуса: ${cls}</p>${notes}`;
    }
    delete source?.shipClass;
    return source;
  }
}
