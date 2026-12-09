// module/data/item/weapon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОРУЖИЕ — самый широкий тип: профиль, свойства, боепитание, а сверх того три
//  надстройки, каждая со своим набором полей:
//   - демоническое оружие (связанный демон и профиль до связывания);
//   - установка на технику (станция, сектор обстрела, боекомплект);
//   - ручной щит — рукопашное оружие, дающее AP на прикрываемые зоны.
//
//  Второй профиль (offProfile) и полосы дальности хранятся свободными: их
//  ключи задаёт сам предмет, схемой их не перечислить. Двупрофильные поля
//  разбираются отдельно (wdbc-ff4.8).
// ════════════════════════════════════════════════════════════════════════════

import { infoguardField } from "./infoguard.mjs";

export class WeaponData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ObjectField, SchemaField, ArrayField } = foundry.data.fields;
    const num  = (initial, label) => new NumberField({ initial, nullable: false, label });
    const list = label => new ArrayField(new ObjectField(), { label });
    return {
      description:  new HTMLField({ initial: "", label: "Описание" }),
      notes:        new HTMLField({ initial: "", label: "Заметки" }),
      infoguard:    infoguardField(),
      rangeBands:   list("Полосы дальности"),
      // Второй профиль: ключи те же, что у основного, но набор задаёт предмет.
      offProfile:   new ObjectField({ label: "Второй профиль" }),
      gripProps2h:  list("Свойства в двух руках"),
      corEffects:   list("Эффекты порчи"),
      weaponClass:  new StringField({ initial: "melee", label: "Класс" }),
      weaponType:   new StringField({ initial: "laser", label: "Тип" }),
      // Техника для поля Дискорданта (rules/null-zones.mjs): "electric" —
      // отключается сразу, "mechanical" — заклинивает позже, "none" — не
      // задевается. Пусто — по weaponType (запасной вариант для старых данных).
      techClass:    new StringField({ initial: "", label: "Техника (поле Дискорданта)" }),
      // Свой размер на разгрузке (стр. 27) — переопределяет вывод по
      // weaponClass в itemSizeStr(), когда конкретный предмет не совпадает
      // с общим правилом (напр. карабин 3×1 против винтовки 4×1).
      itemSize:     new StringField({ initial: "", label: "Размер (разгрузка)" }),
      range:        num(0, "Дальность"),
      // Длина Оружия, правило 5 (стр. 39, wdbc-x1nz.2.67.2): у части
      // рукопашного оружия книга даёт Rng диапазоном («мин-макс», напр.
      // Гладий 1-3, Меч 2-4) — персонаж выбирает длину атаки из него на
      // каждую атаку (module/sheets/attack/selection.mjs). range несёт
      // верхнюю границу, как и раньше; rangeMin — нижнюю, когда книга её
      // даёт. 0 (по умолчанию) — оружие без выбора длины, обычный случай,
      // диалог атаки пикер не показывает вовсе.
      rangeMin:     num(0, "Дальность (мин.)"),
      balance:      num(0, "Баланс"),
      grips:        new StringField({ initial: "", label: "Хват" }),
      profileLabel: new StringField({ initial: "", label: "Название профиля" }),
      // Категория для Талантов «Арсенал» (Melee Training/Приёмы, стр. 14, 62):
      // меч/топор/булава и т.п. НЕ то же самое, что profileLabel (у него своя
      // роль — ярлык профиля хвата для HUD) — заполняется отдельно, из
      // profileLabel как источника, но своим полем, чтобы не путать смыслы.
      meleeCategory: new StringField({ initial: "", label: "Категория (Арсенал)" }),
      // Книжные подтипы ВНУТРИ категории (core.json, «Типы Рукопашного
      // Оружия»): Рапира/Сабля у «Меч», Кулак.Б у «Кулаки» (meleeCategory у
      // всех троих остаётся базовым — «Меч»/«Кулаки», иначе разошлось бы с
      // Melee Training/MELEE_CATEGORIES/MELEE_MANEUVERS.categories,
      // завязанными на буквальное значение категории). Пусто — без подтипа;
      // "Рапира"/"Сабля"/"Кулак.Б" — единственные ожидаемые значения на сейчас.
      meleeSubtype: new StringField({ initial: "", label: "Подтип (Меч: Рапира/Сабля; Кулаки: Кулак.Б)" }),
      profiles:     list("Профили"),
      // Перезарядка — строка: в книге это и «1», и «полн.», и «2 полн.».
      reload:       new StringField({ initial: "1", label: "Перезарядка" }),
      magazineCur:  num(0, "В магазине"),
      magazineMax:  num(0, "Ёмкость магазина"),
      rof_single:   num(0, "Скорострельность: одиночный"),
      rof_semi:     num(0, "Скорострельность: короткая"),
      rof_full:     num(0, "Скорострельность: полная"),
      damage:       new StringField({ initial: "", label: "Урон" }),
      damageType:   new StringField({ initial: "impact", label: "Тип урона" }),
      // Подвид урона в скобках книги — I(Cr)/X(Fr)/E(El)/E(Fl)/E(Ls)/C(Tx)
      // (wdbc-q0q8, module/constants/items.mjs::DAMAGE_SUBTYPES). Пустая
      // строка — книга не называет подвид у этого профиля (большинство
      // оружия); не проверяется на совпадение с damageType схемой — эта
      // сверка содержательная (контентный проход), не структурная.
      damageSubtype: new StringField({ initial: "", label: "Подвид урона (I(Cr)/X(Fr)/E(El)/E(Fl)/E(Ls)/C(Tx))" }),
      penetration:  num(0, "Пробитие"),
      quality:      new StringField({ initial: "common", label: "Качество" }),
      bookSource:   new StringField({ initial: "", label: "Книга-источник" }),
      availability: num(0, "Доступность"),
      weight:       num(0, "Вес"),
      // Хранится не при себе (wdbc-6rj) — склад/кузов/каюта: не учитывается в
      // Нагрузке (rules/character.mjs), в отличие от «Снаряжено»/«Носится»
      // выше/ниже — те по-прежнему весят, просто не дают эффектов.
      stored:       new BooleanField({ initial: false, label: "Хранится (не при себе)" }),
      // Расходное оружие (гранаты и т.п.) — тот же приём, что у Снаряжения/
      // Боеприпасов (data/item/gear.mjs, ammo.mjs): несколько одинаковых
      // предметов лежат ОДНОЙ записью с числом, а не N раздельными.
      quantity:     new NumberField({ initial: 1, integer: true, nullable: false, label: "Количество" }),
      attackBonus:  num(0, "Бонус к попаданию"),
      special:      new StringField({ initial: "", label: "Особенности" }),
      equipped:     new BooleanField({ initial: false, label: "Снаряжено" }),
      loadedAmmoId: new StringField({ initial: "", label: "Заряженный боеприпас" }),
      weaponProps:  list("Свойства"),
      needsRecharge: new BooleanField({ initial: false, label: "Требует перезарядки" }),
      // «Нельзя стрелять в следующий ход» (стр. Перезарядка, weapon-properties.mjs)
      // — не «до начала следующего Хода носителя», а РОВНО один Ход целиком.
      // 1 сразу после выстрела: на СЛЕДУЮЩЕМ старте Хода носителя досчитывается
      // до 0 (needsRecharge остаётся true — этот Ход ещё заблокирован), на Ходе
      // ПОСЛЕ ЭТОГО needsRecharge наконец снимается (module/combat/prisma.mjs —
      // processPrismaTurnStart — образец точки входа, тот же хук начала Хода).
      rechargeTurnsRemaining: new NumberField({ initial: 0, integer: true, min: 0, label: "Ходов до готовности" }),
      // Призма (стр. 74 Книги Аэльдари): текущий накопленный заряд, живёт на
      // предмете тем же приёмом, что needsRecharge — +1/Ход в руках (движок:
      // module/combat/prisma.mjs), сбрасывается наполовину после выстрела.
      prismaCharge: new NumberField({ initial: 0, integer: true, min: 0, label: "Заряд Призмы" }),
      legacyWeapon: new BooleanField({ initial: false, label: "Реликвия" }),
      sacred:       new BooleanField({ initial: false, label: "Освящённое" }),
      // Оружие Наследия (стр. 426-428). Признак «реликвия» выше существовал и
      // раньше — он остаётся отметкой на листе, а здесь лежит сама механика:
      // История (одна, при Возвышении), Характер (выбирается при первой
      // Мутации и больше не меняется) и сами Мутации по порогам Порчи.
      //
      // preProps/preDamage/prePen — снимок профиля ДО Возвышения, как у
      // демонического оружия рядом: связь может порваться Ревностью, и
      // возвращать оружию обычный вид надо по снимку, а не вычитанием.
      legacy: new SchemaField({
        active:      new BooleanField({ initial: false, label: "Оружие Наследия" }),
        legendary:   new BooleanField({ initial: false, label: "Легендарное" }),
        historyKey:  num(0, "История (бросок)"),
        historyName: new StringField({ initial: "", label: "Название Истории" }),
        historyText: new StringField({ initial: "", label: "Правило Истории" }),
        character:   new StringField({ initial: "", label: "Характер" }),
        mutations:   list("Мутации"),
        // Наследие Излишеств (История 6, стр. 427): выбранная Характеристика
        // (кроме WS/BS), по которой доступен опциональный риск +10/W+0-Порча.
        excessChar:  new StringField({ initial: "", label: "Излишества: Характеристика" }),
        // Быстрое/skilled 8-8 (стр. 428): рукопашная ветка — если оружие УЖЕ
        // имело Flexible на момент получения Мутации, вместо повторного
        // гранта книга даёт «Уклонения от него получают −10». Разово решается
        // при apps/legacy-weapon.mjs::rollMutation — после этого weaponProps
        // не хранит различия «Flexible от Мутации» vs «Flexible изначально»,
        // так что сам факт «нужен ли живой −10» фиксируется здесь.
        swiftDodgePenalty: new BooleanField({ initial: false, label: "Быстрое: −10 Уклонению (рукопашная)" }),
        bonus:       num(0, "Бонус Наследия к Dmg/Pen"),
        preProps:    list("Свойства до Возвышения"),
        preDamage:   new StringField({ initial: "", label: "Урон до Возвышения" }),
        prePen:      num(0, "Пробитие до Возвышения"),
        preQuality:  new StringField({ initial: "", label: "Качество до Возвышения" })
      }, { label: "Наследие" }),
      daemonWeapon: new SchemaField({
        bound:      new BooleanField({ initial: false, label: "Демон связан" }),
        god:        new StringField({ initial: "", label: "Бог" }),
        demonName:  new StringField({ initial: "", label: "Имя демона" }),
        binding:    num(0, "Связывание"),
        demonWb:    num(0, "Бонус Силы Воли демона" ),
        // Точная W демона (стр. 429–430 «W демона»; справка Аудита core-9, решение
        // Сергея 03.12). 0 — неизвестна (старое оружие, Кузница без актора):
        // тогда прежнее округление 10×W.b (rules/demonic-dominion.mjs::weaponDemonW).
        demonW:     num(0, "Сила Воли демона"),
        demonInf:   num(0, "Влияние демона"),
        subdued:    new BooleanField({ initial: false, label: "Усмирён" }),
        runic:      new BooleanField({ initial: false, label: "Рунное" }),
        properties: list("Свойства связанного"),
        preProps:   list("Свойства до связывания"),
        preDamage:  new StringField({ initial: "", label: "Урон до связывания" }),
        prePen:     num(0, "Пробитие до связывания")
      }, { label: "Демоническое оружие" }),
      vehicleMount: new SchemaField({
        isMounted: new BooleanField({ initial: false, label: "Установлено на технику" }),
        operator:  new StringField({ initial: "gunner", label: "Кто стреляет" }),
        stationId: new StringField({ initial: "", label: "Станция" }),
        mount:     new StringField({ initial: "turret", label: "Установка" }),
        hArc:      new StringField({ initial: "360°", label: "Сектор по горизонтали" }),
        vArc:      new StringField({ initial: "", label: "Сектор по вертикали" }),
        standard:  new BooleanField({ initial: false, label: "Штатное" }),
        reloads:   num(10, "Боекомплект"),
        // Варианты орудия на этом разъёме (Книга Машин) — список «Вариант орудия» на листе техники.
        // Был только в паке, без поля Foundry его отбрасывал и список не показывался (Аудит 07.12).
        options:   new ArrayField(new StringField(), { label: "Варианты орудия" }),
        // Размер машины, с которой снято орудие (наименьший из машин, что его несут; Книга
        // Машин). null — неизвестно. Читает Ординатор: «оружие техники Размером 3 и меньше»
        // (решение Сергея 27.11.2026, rules/secutor-talents.mjs::ordinatorGunRefusal).
        sourceSize: new NumberField({ initial: null, nullable: true, integer: true, label: "Размер машины-носителя" })
      }, { label: "Установка на технику" }),
      drukhari:     new BooleanField({ initial: false, label: "Друкхари" }),
      // Ручной щит (корбук стр. 215). В template.json объявлены не были.
      // Умолчание shieldAP — именно null: «щитовость» определяется наличием
      // поля (isHandShield в combat/hand-shield.mjs, isShield в
      // sheets/sheet-helpers.mjs), и 0 сделал бы щитом всё оружие подряд.
      shieldAP:     new NumberField({ initial: null, nullable: true, label: "AP щита" }),
      shieldZones:  new StringField({ initial: "", label: "Прикрываемые зоны" }),
      shieldForm:   new StringField({ initial: "", label: "Форма щита" }),
      // Уничтожено (wdbc-vwfk, Reformation Song/Песня Изменений: рукопашное
      // без Reinforced при «Разрушении» уничтожается). Тот же приём, что
      // armor.mjs::breached — чистая метка состояния, снимается только
      // вручную/чтением этого поля; чинить/переигрывать последствия
      // (нельзя атаковать уничтоженным оружием и т.п.) решает читатель.
      destroyed:    new BooleanField({ initial: false, label: "Уничтожено" }),
      // Заклинило (wdbc-vwfk) — впервые становится РЕАЛЬНЫМ состоянием, а не
      // разовой строкой в чате: combat/attack.mjs пишет true при срабатывании
      // существующего jamThreshold(), UI (sheet-helpers.mjs::weaponView,
      // tab-combat.hbs) блокирует кнопку «Атака» тем же приёмом, что magEmpty.
      // Снимается кнопкой «Расклинить» (combat/clear-jam.mjs::rollClearJam,
      // wdbc-x1nz.2.52) — Полное действие, тест Tech-Use+0 или
      // Trade(Weaponsmith)+0 (стр. 35), не мгновенно.
      jammed:       new BooleanField({ initial: false, label: "Заклинило" }),
      // Номер Раунда, до конца которого «Расклинить» заблокировано (0 — не
      // заблокировано). Ставит Reformation Song/Разрушение (стрелковое —
      // «не расклинивается 1 раунд»); обычное заклинивание в бою эту
      // блокировку не трогает.
      jamLockedRound: new NumberField({ initial: 0, integer: true, nullable: false, label: "Расклин заблокирован до раунда" }),
      // Испорченные Клином патроны (стр. 41, wdbc-x1nz.2.61): при заклинивании
      // 2×RoF патронов из магазина уходят СЮДА (не пропадают насовсем) —
      // «Расклин» их не трогает, снимает только jammed выше; вернуть их в
      // magazineCur умеет отдельный тест Trade(Weaponsmith)+10 вне боя
      // (combat/clear-jam.mjs::rollRestoreJammedAmmo).
      jammedAmmo:   new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Испорчено Клином" }),
      // Психокостяное (wdbc-vwfk) — реальный флаг «валидная цель Reformation
      // Song», а не текстовая договорённость: reformation-song-dialog.mjs
      // фильтрует кандидатов по нему. Заведено по тому же прецеденту, что
      // drukhari чуть выше — данные проставляются при авторинге предмета
      // (см. packs-src), готовой UI-галочки на листе нет ни у одного из этих
      // двух флагов; отметить новый/самодельный предмет можно правкой поля
      // напрямую. Засеяно true только на предметах, где психокостяная
      // природа однозначна текстом/папкой пака (Психокостяное, Азуриане) —
      // неоднозначные случаи (напр. броня с частично психокостяными
      // элементами) сознательно не тронуты, см. notes Reformation Song.
      wraithbone:       new BooleanField({ initial: false, label: "Психокостяное" }),
      // Иммунно к Reformation Song (сложный принцип работы или мистическая/
      // божественная природа, книжная оговорка) — читается ТОЛЬКО вместе с
      // wraithbone:true. По умолчанию false везде: у книги нет отдельного
      // списка «что именно иммунно», это описано как ситуативное решение
      // ГМа за столом — поле здесь ради того, чтобы решение ГМа один раз
      // записанное на предмете дальше применялось автоматически.
      wraithboneImmune: new BooleanField({ initial: false, label: "Иммунно к Reformation Song" })
    };
  }

  /**
   * Подтип Меча из имени, если не проставлен руками (приёмка #516): в паках
   * meleeSubtype пуст у всех Сабель/Рапир, поля на листе нет — без этого
   * правила Рапиры/Сабли не включались никогда. Производное, в базу не пишется.
   * @override
   */
  prepareBaseData() {
    if (this.meleeSubtype || this.meleeCategory !== "Меч") return;
    const name = this.parent?.name ?? "";
    if (/Сабля/i.test(name)) this.meleeSubtype = "Сабля";
    else if (/Рапира/i.test(name)) this.meleeSubtype = "Рапира";
  }
}
