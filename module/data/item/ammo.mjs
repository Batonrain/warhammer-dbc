// module/data/item/ammo.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БОЕПРИПАС — правит профиль оружия, в которое заряжен (combat/attack.mjs
//  берёт его через weapon.system.loadedAmmoId). Подходящие типы оружия
//  перечислены в weaponTypes.
// ════════════════════════════════════════════════════════════════════════════

export class AmmoData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ObjectField, ArrayField } = foundry.data.fields;
    const num = (initial, label) => new NumberField({ initial, nullable: false, label });
    return {
      description:        new HTMLField({ initial: "", label: "Описание" }),
      notes:              new HTMLField({ initial: "", label: "Заметки" }),
      weaponTypes:        new ArrayField(new StringField(), { label: "Подходит к типам оружия" }),
      ammoCategory:       new StringField({ initial: "bullets", label: "Категория" }),
      rarity:             num(0, "Редкость"),
      quantity:           num(0, "Количество"),
      weight:             num(0, "Вес"),
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке; см.
      // комментарий в data/item/weapon.mjs.
      stored:             new BooleanField({ initial: false, label: "Хранится (не при себе)" }),
      availability:       num(0, "Доступность"),
      attackMod:          num(0, "Меткость"),
      damageMod:          num(0, "Урон"),
      damageDiceMod:      num(0, "Кубы урона"),
      // «Меняет кубик урона на 1d5» (Капсула, стр. 204): грань кубика базы
      // взамен; 0 — не менять (combat/attack-weapon.mjs::swapDamageDie).
      damageDieOverride:  num(0, "Кубик урона взамен (грани)"),
      // Токс Спрэй (стр. 206): Надёжность оружия меняется навсегда при первой
      // зарядке — метка на оружии, не копится (rules/ammo-scar.mjs).
      permReliabilityMod: num(0, "Надёжность оружия навсегда"),
      // Адский Огонь (стр. 188, 205): против биологических игнорирует Natural
      // Armour (combat/damage.mjs, rules/natural-machine-armour.mjs).
      ignoreNaturalArmourBio: new BooleanField({ initial: false, label: "Игнорирует Естественную Броню (биологические)" }),
      // Щитобой Экзитуса (стр. 188): купола и сквозные щиты не защищают, перегрузка
      // бросается с порогом ×2 (combat/damage.mjs, rules/ammo-override.mjs::shieldbreakerOverloads).
      shieldbreaker: new BooleanField({ initial: false, label: "Щитобой: купола и сквозные щиты не защищают" }),
      damageTypeOverride: new StringField({ initial: "", label: "Тип урона взамен" }),
      // Подвид урона взамен (wdbc-q0q8) — та же роль, что damageTypeOverride
      // выше, но для DAMAGE_SUBTYPES: боеприпас, меняющий природу урона
      // оружия (напр. зажигательный патрон), может задавать и подвид.
      damageSubtypeOverride: new StringField({ initial: "", label: "Подвид урона взамен" }),
      penetrationMod:     num(0, "Пробитие"),
      rangeMod:           num(0, "Дальность"),
      rangeMultiplier:    num(1, "Дальность, множитель"),
      // Снаряд орудия техники (wdbc-nzzgn): АБСОЛЮТНЫЕ Dmg/Pen/Rng из книги,
      // ЗАМЕНЯЮТ базу орудия, а не складываются с ней (rules/ammo-override.mjs).
      // Пусто / null / 0 — «не задано»: боеприпас правит профиль, как прежде.
      damageOverride:      new StringField({ initial: "", label: "Урон взамен (кубы)" }),
      penetrationOverride: new NumberField({ initial: null, nullable: true, label: "Пробитие взамен" }),
      rangeOverride:       num(0, "Дальность взамен"),
      // Имя орудия (английская часть), которому снаряд принадлежит; пусто —
      // подбор по типу оружия, как у боеприпасов персонажей.
      weaponTag:           new StringField({ initial: "", label: "Орудие (тег)" }),
      special:            new StringField({ initial: "", label: "Особенности" }),
      properties:         new ArrayField(new ObjectField(), { label: "Свойства" }),
      // Свойства, которые боеприпас у оружия ОТНИМАЕТ: Инферно Тзинча гасит
      // Tearing, и одним лишь текстом в «Особенностях» это не считалось.
      removeProps:        new ArrayField(new StringField(), { label: "Убирает свойства" }),
      condMods:           new ArrayField(new ObjectField(), { label: "Условные модификаторы" }),
      drukhari:           new BooleanField({ initial: false, label: "Друкхари" }),
      bookSource:         new StringField({ initial: "", label: "Книга-источник" }),
      // Снаряжение Легиона — см. data/item/gear.mjs.
      legion:             new BooleanField({ initial: false, label: "Легион (снаряжение Легиона)" }),
      // Свой размер на разгрузке (стр. 243, «Размеры предметов», wdbc-x1nz.2) —
      // переопределяет умолчание itemSizeStr() (module/constants/rig.mjs),
      // которое без этого поля даёт ЛЮБОМУ боеприпасу голое "1x1" — магазин
      // тяжёлого оружия по книге занимает 2×1.
      itemSize:           new StringField({ initial: "", label: "Размер (разгрузка)" })
    };
  }
}
