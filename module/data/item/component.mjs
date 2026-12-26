// module/data/item/component.mjs
// ════════════════════════════════════════════════════════════════════════════
//  КОМПОНЕНТ КОРАБЛЯ — самый многочисленный тип пака (полтысячи записей).
//  Один тип покрывает три роли, у каждой свой блок:
//   - корпус (hull): запас Пространства, генерация Мощности, ходовые качества;
//   - надстройка (chars): плюсы к характеристикам корабля;
//   - орудие (weapon): батарея, лэнс, ангар.
//  Роль задаётся полем `kind`, лишние блоки просто остаются в нулях.
// ════════════════════════════════════════════════════════════════════════════

export class ComponentData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { StringField, HTMLField, BooleanField, NumberField, ObjectField, SchemaField, ArrayField } = foundry.data.fields;
    const num  = (initial, label) => new NumberField({ initial, nullable: false, label });
    const str  = (initial, label) => new StringField({ initial, label });
    const html = (initial, label) => new HTMLField({ initial, label });
    const list = label => new ArrayField(new ObjectField(), { label });
    return {
      kind:          str("supplemental", "Вид компонента"),
      power:         num(0, "Мощность"),
      space:         num(0, "Пространство"),
      sp:            num(0, "Стоимость (SP)"),
      rarity:        num(0, "Редкость"),
      quality:       str("common", "Качество"),
      qualityPicks:  list("Выбранные качества"),
      qualityCustom: new BooleanField({ initial: false, label: "Своё качество" }),
      hulls:         str("", "Корпуса"),
      aspects:       str("", "Аспекты"),
      bookSource:    str("", "Книга-источник"),
      description:   html("", "Описание"),
      notes:         html("", "Заметки"),
      essential:     new BooleanField({ initial: false, label: "Основной" }),
      external:      new BooleanField({ initial: false, label: "Внешний" }),
      damaged:       new BooleanField({ initial: false, label: "Повреждён" }),
      status:        str("intact", "Состояние"),
      // Книга Пустоты v4, гл. V (rules/ship-node-states.mjs): горит / разгерметизирован —
      // не «Состояние» узла: разгерметизированный работает (в пустотных костюмах).
      onFire:        new BooleanField({ initial: false, label: "Пожар" }),
      depressurized: new BooleanField({ initial: false, label: "Разгерметизирован" }),
      lcBonus:       num(0, "Бонус Вместимости"),
      pcBonus:       num(0, "Бонус Мощности"),
      modChar:       str("", "Изменяемая характеристика"),
      modValue:      num(0, "Изменение характеристики"),
      shipProps:     list("Свойства"),
      hull: new SchemaField({
        spaceMax:       num(0, "Пространство корпуса"),
        powerGen:       num(0, "Генерация Мощности"),
        turnArc:        str("90°", "Угол разворота"),
        weaponCapacity: str("", "Оружейные слоты"),
        hullIntegrity:  num(0, "Прочность корпуса")
      }, { label: "Корпус" }),
      chars: new SchemaField({
        speed:           num(0, "Скорость"),
        manoeuvrability: num(0, "Манёвренность"),
        detection:       num(0, "Обнаружение"),
        voidShields:     num(0, "Пустотные щиты"),
        armour:          num(0, "Броня"),
        turretRating:    num(0, "Рейтинг турелей"),
        hdw:             num(0, "Крейсерский ход (HDW)")
      }, { label: "Характеристики корабля" }),
      weapon: new SchemaField({
        wType:    str("macrobattery", "Тип орудия"),
        strength: num(0, "Сила"),
        damage:   str("", "Урон"),
        crit:     num(0, "Крит"),
        range:    num(0, "Дальность"),
        // Нова-орудие бьёт не ближе rangeMin ПЕ («6–40» в книге v4)
        rangeMin: num(0, "Дальность от"),
        arc:      str("", "Сектор обстрела"),
        // Крюйт-камера (Книга Пустоты v4, гл. I/VIII): у торпедных аппаратов и
        // нова-орудий ёмкость задана узлом; макробатарея вмещает S × 15 и
        // считается в rules/ship-ammo.mjs; noAmmo — орудие от двигателя
        // (Тёмная пушка, Молниевая дуга и т. п.), боезапаса не тратит.
        gr:       num(0, "Крюйт-камера (вмещает)"),
        noAmmo:   new BooleanField({ initial: false, label: "Не тратит боезапас" }),
        // Израсходовано с последнего пополнения (лист корабля, rules/ship-ammo.mjs gunRoomState).
        spent:    num(0, "Израсходовано зарядов")
      }, { label: "Орудие" })
    };
  }
}
