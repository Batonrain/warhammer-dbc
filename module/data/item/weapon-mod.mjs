// module/data/item/weapon-mod.mjs
// ════════════════════════════════════════════════════════════════════════════
//  МОДИФИКАЦИЯ ОРУЖИЯ — прицел, глушитель, удлинённый ствол и т.п.
//  Действует, пока установлена на носитель (installedOn = id оружия).
//
//  `effects` здесь, в отличие от Черт и имплантов, — НЕ уходящий формат:
//  правки профиля оружия (меткость, урон, дальность, ёмкость) в ActiveEffect
//  не переезжают, их считает разбор оружия. Поэтому ключи перечислены схемой:
//  опечатка в пути дала бы тихий ноль.
// ════════════════════════════════════════════════════════════════════════════

import { stringList, repairStringListAt } from "../string-list.mjs";
import { migrateCharBonusPair } from "./_legacy-char-bonus.mjs";
import { infoguardField } from "./infoguard.mjs";

export class WeaponModData extends foundry.abstract.TypeDataModel {

  /** @override */
  static defineSchema() {
    const { HTMLField, StringField, BooleanField, NumberField, ObjectField, SchemaField, ArrayField } = foundry.data.fields;
    const props = label => new ArrayField(new ObjectField(), { label });
    return {
      description:  new HTMLField({ initial: "", label: "Описание" }),
      notes:        new HTMLField({ initial: "", label: "Заметки" }),
      category:     new StringField({ initial: "ranged", label: "Категория" }),
      infoguard:    infoguardField(),
      modGroup:     new StringField({ initial: "other", label: "Группа" }),
      requirement:  new StringField({ initial: "", label: "Требование" }),
      // «Интегрируется с X и бесполезен без них» (wdbc-1rno.38: Целеуказатель,
      // Омни-Прицел) — имена предметов (любая половина двуязычного), из которых
      // на персонаже должен быть активен ХОТЯ БЫ ОДИН: снаряжение надето,
      // имплант установлен. Пусто — мод работает без условий. Гейтит ВЕСЬ мод
      // (combat/weapon-mods.mjs::modWornRequirementMet), не отдельное поле.
      // Не путать с requirement выше — то текст «на что ставится/как установить».
      requiresWorn: stringList("Работает, только пока на персонаже есть"),
      // Включаемый мод (Порты Авточувств: «подключено», rules/autosense-jacks.mjs) —
      // та же пара, что у Модификаций брони (data/item/armor-mod.mjs).
      activatable:  new BooleanField({ initial: false, label: "Включаемая" }),
      active:       new BooleanField({ initial: false, label: "Включена" }),
      installedOn:  new StringField({ initial: "", label: "Установлена на" }),
      weight:       new NumberField({ initial: 0, nullable: false, label: "Вес" }),
      // Хранится не при себе (wdbc-6rj) — не учитывается в Нагрузке; см.
      // комментарий в data/item/weapon.mjs.
      stored:       new BooleanField({ initial: false, label: "Хранится (не при себе)" }),
      availability: new NumberField({ initial: 0, integer: true, nullable: false, label: "Доступность" }),
      quality:      new StringField({ initial: "common", label: "Качество" }),
      bookSource:   new StringField({ initial: "", label: "Книга-источник" }),
      effects: new SchemaField({
        attackMod:      new NumberField({ initial: 0, nullable: false, label: "Меткость" }),
        damageMod:      new NumberField({ initial: 0, nullable: false, label: "Урон" }),
        penMod:         new NumberField({ initial: 0, nullable: false, label: "Пробитие" }),
        rangeMod:       new NumberField({ initial: 0, nullable: false, label: "Дальность" }),
        rangeMult:      new NumberField({ initial: 1, nullable: false, label: "Дальность, множитель" }),
        clipMod:        new NumberField({ initial: 0, nullable: false, label: "Ёмкость" }),
        clipMult:       new NumberField({ initial: 1, nullable: false, label: "Ёмкость, множитель" }),
        rofSemiMod:     new NumberField({ initial: 0, nullable: false, label: "Очередь, короткая" }),
        rofFullMod:     new NumberField({ initial: 0, nullable: false, label: "Очередь, полная" }),
        // Бонус к ПОПАДАНИЮ в конкретном режиме огня (wdbc-1rno.38, Целеуказатель:
        // «+5 на короткие очереди и +10 на длинные») — в отличие от rofSemiMod/
        // rofFullMod выше, которые меняют ЧИСЛО выстрелов (RoF на листе,
        // sheets/sheet-helpers.mjs). Читаются пилюлями режима в attack-dialog.mjs.
        rofSingleAttackMod: new NumberField({ initial: 0, nullable: false, label: "Попадание: одиночный выстрел" }),
        rofSemiAttackMod:   new NumberField({ initial: 0, nullable: false, label: "Попадание: короткая очередь" }),
        rofFullAttackMod:   new NumberField({ initial: 0, nullable: false, label: "Попадание: длинная очередь" }),
        reliabilityMod: new NumberField({ initial: 0, nullable: false, label: "Надёжность" }),
        // «+N на попадание по противникам в жёсткой броне» (Пернатое/Шипованное,
        // стр. 222) — строка окна атаки, если цель носит Жёсткую броню (rules/hard-armour.mjs).
        vsHardArmourAttackMod: new NumberField({ initial: 0, nullable: false, label: "Попадание по жёсткой броне" }),
        // Rld оружия в Полных действиях (Барабанный Магазин, стр. 200: «Rld на 1»)
        // — combat/reload.mjs прибавляет 2 ОД за единицу.
        reloadMod:      new NumberField({ initial: 0, nullable: false, label: "Перезарядка (Полных действий)" }),
        balanceMod:     new NumberField({ initial: 0, nullable: false, label: "Баланс" }),
        weightPct:      new NumberField({ initial: 0, nullable: false, label: "Вес, %" }),
        // Хват (wdbc-8vp1, Pistol Grip): мод даёт оружию НОВЫЙ вариант хвата
        // (напр. винтовке — "1р"), которого нет в собственном sys.grips
        // предмета — attack-dialog.mjs добавляет его в список пилюль. gripRangeMult
        // — множитель Дальности, действующий ТОЛЬКО пока выбран именно этот
        // хват (в отличие от безусловного rangeMult выше).
        grantsGrip:     new StringField({ initial: "", label: "Даёт Хват" }),
        gripRangeMult:  new NumberField({ initial: 1, nullable: false, label: "Дальность на этом Хвате, множитель" }),
        // Стрельба от бедра без Прицеливания (wdbc-aj6t, Secondary Grip) —
        // отдельные от безусловных rofSemiMod/rofFullMod поля, применяются
        // только пока Прицеливание не взято И хват не "1р" (см. attack-dialog.mjs).
        hipFireSemiMod:       new NumberField({ initial: 0, nullable: false, label: "От бедра: короткая очередь" }),
        hipFireFullMod:       new NumberField({ initial: 0, nullable: false, label: "От бедра: длинная очередь" }),
        hipFireSuppressionMod: new NumberField({ initial: 0, nullable: false, label: "От бедра: подавление" }),
        // Прицелы с меткой «прицеливание» (wdbc-1rno.5, находка 12/12, стр.
        // 198): «дают эффект только для атаки с использованием Полу-/Полного
        // Прицеливания» — зеркало hipFire* выше (тот бонус ТОЛЬКО БЕЗ
        // Прицеливания, этот ТОЛЬКО С НИМ), читаются отдельно от безусловных
        // attackMod и runningMod в attack-dialog.mjs.
        aimAttackMod:    new NumberField({ initial: 0, nullable: false, label: "Пока Прицеливаюсь: попадание" }),
        aimIgnoresRunning: new BooleanField({ initial: false, label: "Пока Прицеливаюсь: игнорирует штраф за Бег цели" }),
        // Подстройка под конкретного персонажа (wdbc-1rno, Custom Grip):
        // fittedToId — id актора, под которого подстроена модификация;
        // fittedBonus — ± к Атаке (attackMod) для него, зеркальный штраф всем
        // остальным. Пусто по умолчанию — до подстройки бонус не действует
        // ни для кого (модификация просто установлена, ещё не подогнана).
        fittedToId:     new StringField({ initial: "", label: "Подстроена под" }),
        fittedBonus:    new NumberField({ initial: 0, nullable: false, label: "Бонус подстройки (±)" }),
        // Дуэльная Рукоятка (справка «Моды оружия» И-9, core стр. 207): «+5 на Парирование
        // этим оружием только для того персонажа, под которого она настроена» — без штрафа прочим.
        parryFittedMod: new NumberField({ initial: 0, nullable: false, label: "Парирование (только подстроенному)" }),
        addProps:        props("Добавляет свойства"),
        // Снимаемые свойства — ключи-строки (data/string-list.mjs).
        removeProps:     stringList("Снимает свойства"),
        mechAddProps:    props("Добавляет свойства (механикум)"),
        mechRemoveProps: stringList("Снимает свойства (механикум)"),
        // Фильтр профиля (справка «Моды оружия» И-1, core стр. 207): мод действует
        // только на профилях оружия, где ЕСТЬ все свойства props, урон одного из
        // damageTypes/subtypes и подпись не из excludeLabels («Посох»). Пусто — на всех.
        // Читает rules/weapon-mod-profile.mjs::modProfileMatches.
        profileFilter: new SchemaField({
          props:         stringList("Только профили со свойствами"),
          damageTypes:   stringList("Только профили с типом урона"),
          subtypes:      stringList("Только профили с подвидом урона"),
          excludeLabels: stringList("Кроме профилей")
        }, { label: "Фильтр профиля" }),
        // Урон по режиму огня и дистанции (справка «Моды оружия» И-2, core стр. 171):
        // Кольцевой Ускоритель «+3/2/1 Dmg для одиночных / коротких / длинных очередей»,
        // Востроя «+2 Dmg для одиночных», Инжектор Зарядов «+2 на Короткой, +3 в Упор
        // и в рукопашной, только болты X Dmg» (rangeDamageType "blast").
        // Читает rules/weapon-mod-damage.mjs::modShotDamage.
        rofSingleDamageMod: new NumberField({ initial: 0, nullable: false, label: "Урон: одиночный выстрел" }),
        rofSemiDamageMod:   new NumberField({ initial: 0, nullable: false, label: "Урон: короткая очередь" }),
        rofFullDamageMod:   new NumberField({ initial: 0, nullable: false, label: "Урон: длинная очередь" }),
        rangeDamageMod: new SchemaField({
          pointBlank: new NumberField({ initial: 0, nullable: false, label: "В Упор и в рукопашной" }),
          short:      new NumberField({ initial: 0, nullable: false, label: "Короткая" }),
          long:       new NumberField({ initial: 0, nullable: false, label: "Дальняя" }),
          extreme:    new NumberField({ initial: 0, nullable: false, label: "Экстремальная" })
        }, { label: "Урон по дистанции" }),
        rangeDamageType: new StringField({ initial: "", label: "Урон по дистанции — только тип урона" }),
        // Стабилизатор Силового Поля (И-5): E → R лезвиями / I(Cr) бойками (rules/weapon-mod-profile.mjs::stabilizedDamage).
        powerFieldStabilizer: new BooleanField({ initial: false, label: "E → R/I(Cr) (Стабилизатор)" }),
        // «+1 к рейтингу свойства Concussive (если оно у атаки есть)» — Телдритовый Сердечник.
        concussiveBonus: new NumberField({ initial: 0, nullable: false, label: "Concussive +N (если есть)" }),
        // ── Режим оружия от мода (справка «Моды оружия» И-6, core стр. 171) ──────────
        // «Добавляет оружию режим с …» — мод включаемый (activatable), числа ниже действуют,
        // пока он включён. Читает rules/weapon-mod-mode.mjs (урон/Пробитие/дальность) и
        // combat/weapon-mods.mjs::getModEffects (условия режима огня, Закрепления, движения).
        rangeSet:      new NumberField({ initial: 0, nullable: false, label: "Дальность: задать (м), 0 — нет" }),
        penMult:       new NumberField({ initial: 1, nullable: false, label: "Пробитие, множитель (окр.▼)" }),
        damageDiceMod: new NumberField({ initial: 0, integer: true, nullable: false, label: "Кубики урона ±" }),
        damageSet:     new StringField({ initial: "", label: "Урон: задать (формула), пусто — нет" }),
        // Бласт Модуль: «Twin-Linked, но не даёт +1 попадания (если только у оружия нет его от другого источника)».
        twinLinkedNoHit: new BooleanField({ initial: false, label: "Twin-Linked без +1 попадания" }),
        rofFullSet:    new NumberField({ initial: 0, integer: true, nullable: false, label: "Длинная очередь: RoF (0 — нет)" }),
        requiresBraced: new BooleanField({ initial: false, label: "Только при Закреплении" }),
        requiresStill: new BooleanField({ initial: false, label: "Только в Ход без движения" }),
        rofOnly:       new StringField({ initial: "", label: "Только режим огня (single/semi/full)" }),
        rofLock:       new BooleanField({ initial: false, label: "Другие режимы огня запрещены" }),
        noAmmoUse:     new BooleanField({ initial: false, label: "Не тратит боеприпас" }),
        halfDamageBands: stringList("Урон вдвое меньше (окр.▲) на дистанциях"),
        swarmBonusDice: new NumberField({ initial: 0, integer: true, nullable: false, label: "+Nd10 по Рою (Swarm)" }),
        // Бласт Модуль: «после каждой атаки в этом режиме −1 к Надёжности, пока не починят»; копится в system.wear.
        wearPerAttack: new NumberField({ initial: 0, integer: true, nullable: false, label: "Износ за атаку в режиме (−Надёжность)" }),
        // Вспышковый Модуль: «после использования режима бак нужно сменить» — тратит заряд system.charges.
        chargePerAttack: new NumberField({ initial: 0, integer: true, nullable: false, label: "Расход заряда за атаку в режиме" }),
        smokeOnShooter: new NumberField({ initial: 0, integer: true, nullable: false, label: "Smoke (X) на стрелке при выстреле" }),
        // ── Заряды мода (справка «Моды оружия» И-7, core стр. 207) ───────────────────
        // Прометеево Поле / Ядовитый Желоб: «за каждое успешное попадание (после Избеганий) тратит 1 заряд» —
        // списывается кнопкой «Применить урон» (combat/damage.mjs), пока заряды есть — действует chargedEffects.
        chargePerHit:  new NumberField({ initial: 0, integer: true, nullable: false, label: "Расход заряда за попадание" }),
        // Подавитель Инерции: «1 заряд — Баланс до 0, 3 заряда — Баланс до 1 до начала своего следующего Хода».
        balanceTiers:  props("Включение за заряды: {charges, balance}"),
        untilNextTurn: new BooleanField({ initial: false, label: "Выключается в начале своего следующего Хода" }),
        // ── Магазин и перезарядка (справка «Моды оружия» И-3, core стр. 171, 207) — rules/weapon-mod-reload.mjs ──
        // Древкопушка/Ствол-рукоятка: «Rld удваивается до максимума в 10» — reloadMult 2, reloadCap 10.
        reloadMult:    new NumberField({ initial: 1, nullable: false, label: "Перезарядка, множитель" }),
        reloadCap:     new NumberField({ initial: 0, nullable: false, label: "Перезарядка не дольше (Полных действий), 0 — нет" }),
        // Ствол-рукоятка «Clip уменьшается до 1», Ракетный Барабан «Clip 3» — задать ёмкость.
        clipSet:       new NumberField({ initial: 0, integer: true, nullable: false, label: "Ёмкость: задать, 0 — нет" }),
        // Дуплюс: «при первой перезарядке Rld вдвое (окр.▼)» — чередуется: переворот связки / новая связка.
        reloadHalfAlternate: new BooleanField({ initial: false, label: "Каждая вторая перезарядка вдвое быстрее (Дуплюс)" }),
        // Ракетный Барабан: «Перезарядка заряжает только одну ракету».
        reloadOneRound: new BooleanField({ initial: false, label: "Перезарядка добавляет 1 патрон" }),
        rapidReloadOncePerRound: new BooleanField({ initial: false, label: "Rapid Reload — только первая Перезарядка в Раунд" }),
        // ── Критический Провал и Power Field (справка «Моды оружия» И-4, core стр. 207) ──
        // Дополнительная Голова «Предел Критических Провалов опускается на 2» (складывается), Открытый Механизм — на 5.
        fumbleShift:   new NumberField({ initial: 0, integer: true, nullable: false, label: "Предел Крит. Провалов ниже на" }),
        // Депульсорные Предохранители: «попадание по себе только на 100, а не на любом Критическом Провале».
        fumbleSelfHitOn100Only: new BooleanField({ initial: false, label: "Попадание по себе только на 100" }),
        // Депульсор: «−10 атаки по персонажам, что тоже носят депульсорные ремни» (тот же мод на оружии цели).
        vsSameModAttackMod: new NumberField({ initial: 0, nullable: false, label: "Атака по носителю такого же мода" }),
        // Штормовое Поле: Power Field срабатывает всегда (100% вместо 75%); Крит. Провал — попадание в свою руку без S.b.
        stormField:    new BooleanField({ initial: false, label: "Power Field 100%, Крит. Провал — по своей руке" }),
        // Открытый Механизм: «Power Field автоматически уничтожает это оружие без броска, если нет Reinforced».
        powerFieldFragile: new BooleanField({ initial: false, label: "Power Field уничтожает без броска" }),
        // Открытый Механизм: «+1 попадание на всех успешных Быстрых и Молниеносных атаках».
        swiftExtraHits: new NumberField({ initial: 0, integer: true, nullable: false, label: "+попаданий Быстрой/Молниеносной" }),
        // ── Условия по цели (справка «Моды оружия» И-8, core стр. 171, 207) ─────────────────
        // Эфиропроводящее Поле: +1 кубик по цели с ≥3 поддерживаемыми психосилами, ещё +1 при ≥7.
        aetherConduit: new BooleanField({ initial: false, label: "+кубики по цели с поддерживаемыми психосилами" }),
        // Вольтаический Зарядник: «+1d10 Dmg против целей с Трейтом Machine и техники», только со Scatter.
        vsMachineDice: new NumberField({ initial: 0, integer: true, nullable: false, label: "+Nd10 по Machine/технике (со Scatter)" }),
        // Снятый Противовспышковый Щит: «−20 на все Избегания против этого оружия».
        evasionMod:    new NumberField({ initial: 0, nullable: false, label: "Избегания против этого оружия" }),
        // Снятый Противовспышковый Щит: «сразу после выстрела стрелок получает попадание Blinding (2)».
        selfBlinding:  new NumberField({ initial: 0, integer: true, nullable: false, label: "Blinding (X) на стрелке после выстрела" }),
        // Векторная Отдача: «на Короткой и в Упор цель тратит 2 Успеха вместо 1 на Уклонение».
        closeEvadeCost: new NumberField({ initial: 0, integer: true, nullable: false, label: "Успехов Уклонения за попадание (Короткая/Упор)" }),
        // Депульсор Поле: Парирование этим оружием или против него −10 (металл), −20 (силовое).
        depulsorField: new BooleanField({ initial: false, label: "Депульсор: Парирование −10/−20" }),
        // Откалиброванные Эмиттеры: «наносит Экстремальный Урон — получает свойство Flame» (на это попадание).
        extremeFlame:  new BooleanField({ initial: false, label: "Экстремальный Урон → Flame" }),
        // Встроенный ствол (Shaftgun «polearm» / Handlegun «blade», core стр. 222, вариант Б): мод встраивает
        // пистолет/винтовку профилем оружия-носителя (rules/integrated-gun.mjs). Пусто — не встраивает.
        // blank:true — в Foundry 14 поле с choices по умолчанию не принимает "" (QA 01.12: все моды стали недействительными).
        integratesWeapon: new StringField({ initial: "", blank: true, choices: ["", "polearm", "blade", "combi", "bayonet"], label: "Встраивает оружие" }),
        // ── Парирование и защита (справка «Моды оружия» И-9, core стр. 226) — rules/weapon-mod-guard.mjs ──
        // Клинколомы: «после успешного Парирования клинковой атаки — 2 оставшихся Успеха → Обезоруживание
        // свободным действием (нужен Талант)».
        bladebreakers: new BooleanField({ initial: false, label: "2 Успеха Парирования → Обезоружить (Клинколомы)" }),
        // Фонарь: «фонарь выключен, Парирование щитом рукопашной атаки — 2 Успеха: включить, попадание Blinding (X)
        // атакующему». Включён/выключен — тумблер activatable/active самого мода.
        lanternBlinding: new NumberField({ initial: 0, integer: true, nullable: false, label: "2 Успеха Парирования → Blinding (X) атакующему (Фонарь, 0 — нет)" }),
        // Безопасная Гарда: «+2 AP против рукопашных атак в руку с оружием; примитивное оружие — примитивная броня».
        safeguardAp:   new NumberField({ initial: 0, integer: true, nullable: false, label: "+AP руке с оружием против рукопашных атак" }),
        // Безопасная Гарда: «позволяет атаковать оружием, используя профиль латной перчатки» (combat/weapon-profiles.mjs).
        gauntletProfile: new BooleanField({ initial: false, label: "Профиль латной перчатки" }),
        // Зеркало: «при наличии Таланта Blind Fighting позволяет Избегать от атак со спины без обычных штрафов».
        rearMirror:    new BooleanField({ initial: false, label: "С Blind Fighting — Избегания атак со спины без штрафа" }),
        // Якоря: «пока не совершит движение (или его смещают) или не Парирует щитом — Трейт Sturdy» — мод включаемый,
        // Sturdy даёт его запись Механики; движение токена и Парирование этим щитом выключают (combat/weapon-mod-guard.mjs).
        anchors:       new BooleanField({ initial: false, label: "Выключается движением и Парированием этим щитом (Якоря)" }),
        // Коготь Корвус: «профили меча, ножа, глефы, копья — приёмы Захват и Повалить; Выпад −10 и без Tearing».
        corvusTalon:   new BooleanField({ initial: false, label: "Захват/Повалить клинком, Выпад −10 без Tearing (Коготь Корвус)" }),
        // ── AP щита (справка «Моды оружия» И-10, core стр. 226) — rules/shield-mods.mjs, combat/hand-shield.mjs ──
        // Складной: «AP уменьшается на 1».
        shieldApMod:   new NumberField({ initial: 0, integer: true, nullable: false, label: "AP щита ±" }),
        // Складной: «в сложенном состоянии защищает только руку, на которой установлен, и не мешает другому оружию
        // этой руки» — мод включаемый: ВКЛ = сложен (свободное действие).
        shieldFoldable: new BooleanField({ initial: false, label: "Сложен (ВКЛ): только своя рука, руку не занимает" }),
        // Взрывное Экранирование: «удваивает свой AP против шаблонов взрывов».
        blastShielding: new BooleanField({ initial: false, label: "AP щита ×2 против шаблонов взрывов" }),
        // Реактивная Пластина (одна пластина — один мод, до трёх на щите): «10+ непоглощённого X урона в прикрытую
        // часть — урон −3d10, пластина уничтожена»; Power Field уничтожает пластину вместо щита — 2d10 X атакующему.
        reactivePlate: new BooleanField({ initial: false, label: "Реактивная пластина" }),
        // Павеза: «за полудействие установить щит на землю как не деградирующее укрытие с AP щита» — ВКЛ = установлена:
        // укрытие от стрельбы из передней полусферы, щит рук не занимает и не прикрывает как ручной.
        pavise:        new BooleanField({ initial: false, label: "Установлена (ВКЛ): укрытие с AP щита" }),
        // ── Перегрев плазмы (справка «Моды оружия» И-11, core стр. 171) — combat/plasma-heatsink.mjs ──
        // Выгорающий Тепловой Банк: «Перегрев не ранит, а ставит на стрелке Smoke (4); мод уничтожен, −1 Надёжность до ремонта».
        burnoutHeatsink: new BooleanField({ initial: false, label: "Перегрев → Smoke (4), мод сгорает (Выгорающий Банк)" }),
        // Критический Накопитель: «Реакция — отложить Перегрев до следующего выстрела: +1d10, затем Перегрев и поломка;
        // не выстрелил за 2 Раунда — взрыв Blast (3/+2) +1d10 в конце Хода».
        criticalCapacitor: new BooleanField({ initial: false, label: "Реакция: отложить Перегрев (Критический Накопитель)" }),
        // Откладывающий Тепловой Банк: «Реакция — бросить оружие без урона; 1d5+1 Раундов не стреляет, взявший — 2d10 E(Fl)».
        delayerHeatsink: new BooleanField({ initial: false, label: "Реакция: бросить оружие при Перегреве (Откладывающий Банк)" }),
        // Реактор Модели Риза: «не получает Recharge в режиме Maximal» (Overheats снимает removeProps).
        maximalNoRecharge: new BooleanField({ initial: false, label: "Maximal без Recharge" }),
        // Паттерн Риза: смягчает режимы Настройки Мощности на этом оружии (rules/power-setting.mjs::RIZA_POWER_MODES).
        rizaTuning:    new BooleanField({ initial: false, label: "Паттерн Риза: мягче Настройка Мощности" }),
        // Паттерн Люций: всегда Перегрузка без −2 Надёжности, RoF S/–/– (rules/power-setting.mjs, core стр. 171).
        // Спиральный Магазин: подствольник ставится на магазин (rules/integrated-gun.mjs, core стр. 200).
        helicalMount:  new BooleanField({ initial: false, label: "Подствольник на магазине (Спиральный Магазин)" }),
        luciusTuning:  new BooleanField({ initial: false, label: "Паттерн Люций: всегда Перегрузка, RoF S/–/–" }),
        // ── Ракеты, гранаты, Лафет (справка «Моды оружия» И-12, core стр. 171) — rules/launcher-mods.mjs ──
        // Рикошетный Модуль: Таланты Grenade Cooking и Grenadier — как при метании гранаты.
        ricochetGrenade: new BooleanField({ initial: false, label: "Таланты гранат для выстрелов (Рикошетный Модуль)" }),
        // Инжектор Запала: после Прицеливания — мин./макс. дальность подрыва.
        safetyFuse:    new BooleanField({ initial: false, label: "Мин./макс. дальность подрыва после Прицеливания" }),
        // Урон неразорвавшегося снаряда ближе минимума: ракета «1d10+3», граната гранатомёта «1d10−1» (I(Cr), Primitive).
        fuseInertDamage: new StringField({ initial: "", label: "Урон без подрыва (ближе минимума)" }),
        // Лафет: перманентно Закреплено, вес — в Толкание, без Бега.
        gunCarriage:   new BooleanField({ initial: false, label: "Лафет: всегда Закреплено, без Бега" }),
        // ── Остаток И-7/И-8 и одиночные (справка «Моды оружия», core стр. 171, 223–225) ──
        // Эфирный Накопитель: «нанёс попадание (после Избеганий и щитов) — можно разрядить: 1d10+5 непоглощаемого E,
        // 2d10+5 по псайкерам и демонам; 12 Раундов оружие игнорирует Daemonic и Stuff of Nightmares; перезарядка
        // 1 час; не-Хаоситы получают 1d5 Порчи» — combat/aetheric-accumulator.mjs; заряд — system.charges (1 из 1).
        aethericAccumulator: new BooleanField({ initial: false, label: "Разряд по попаданию (Эфирный Накопитель)" }),
        // Трещотка: «когда это оружие успешно парируют, кроме как щитом, — тратит заряд и наносит цели стрелковое
        // попадание 2d10 R, Pen 2, Tearing» (combat/defense.mjs, заряды — system.charges 5).
        rattle:        new BooleanField({ initial: false, label: "Парировали не щитом — 2d10 R, Pen 2, Tearing парирующему (Трещотка)" }),
        // Кадило: «при каждой атаке (даже промахе) цель и атакующий получают попадание газом или дымом из бака
        // (20 зарядов)». Чем заправлено — system.censerFill (combat/censer.mjs).
        censer:        new BooleanField({ initial: false, label: "Каждая атака — попадание газом цели и себе (Кадило)" }),
        // Пентаграмматические Печати: вписанный Бог или Истинное Имя — system.seal (rules/daemon-bane-mods.mjs).
        pentagrammicSeals: new BooleanField({ initial: false, label: "Печати: Бог или Истинное Имя" }),
        // Лаз-Трекер: «после Полу-/Полного Прицеливания ракеты накладывают Переброс успешных Избеганий от них,
        // или Помеху на Избегания для целей Размером 2+».
        lasTracker:    new BooleanField({ initial: false, label: "С Прицеливанием: Переброс успешных Избеганий / Помеха (Размер 2+)" }),
        // Прицел Окулюс: «уменьшает штрафы на Избирательные выстрелы на 10, или на 20, если цель в укрытии».
        calledShotReduce:      new NumberField({ initial: 0, integer: true, nullable: false, label: "Штраф Избирательной меньше на" }),
        calledShotReduceCover: new NumberField({ initial: 0, integer: true, nullable: false, label: "…если цель в укрытии — на" }),
        // Широкоугловой Прицел: «сектор обстрела в Карауле увеличивается до 180°».
        overwatchArc:  new NumberField({ initial: 0, integer: true, nullable: false, label: "Сектор Караула до (°), 0 — нет" }),
        // Модуль Ярнсрума: «одной рукой — метнуть как метательное с Rng S.b×2, по WS или BS на выбор; раз в Ход
        // свободным действием вернуть в руку» (профиль combat/weapon-profiles.mjs::jarnthrumaThrowProfile).
        jarnthruma:    new BooleanField({ initial: false, label: "Метнуть одной рукой, Rng S.b×2 (Модуль Ярнсрума)" }),
        // Фантазм Поле: «люди (не Астартес и не Ксеносы) в поле зрения и в ½P м от включённого поля — +5 к Морали
        // и +1 Успех к эффектам Команд» (rules/phantasm-field.mjs).
        phantasmField: new BooleanField({ initial: false, label: "Аура: +5 Морали, +1 Успех Команд людям (Фантазм Поле)" })
      }, { label: "Механика" }),
      // Пентаграмматические Печати: «вписать символику одного из Богов или Истинное Имя демона за 1 час».
      // god — ключ Бога (khorne/nurgle/tzeentch/slaanesh/undivided), name/actorId — демон Истинного Имени.
      seal: new SchemaField({
        god:     new StringField({ initial: "", blank: true, label: "Бог печатей" }),
        name:    new StringField({ initial: "", blank: true, label: "Истинное Имя (демон)" }),
        actorId: new StringField({ initial: "", blank: true, label: "Демон Истинного Имени (id актора)" })
      }, { label: "Печати" }),
      // Кадило: чем заправлен бак — граната с газом или дымом (имя и uuid предмета).
      censerFill: new SchemaField({
        name: new StringField({ initial: "", blank: true, label: "Заправлено" }),
        uuid: new StringField({ initial: "", blank: true, label: "Граната заправки (uuid)" })
      }, { label: "Заправка Кадила" }),
      // Эфирный Накопитель: «игнорирует Daemonic и Stuff of Nightmares 1 минуту (12 Раундов)» — до какого Раунда боя
      // (combatId/untilRound) или, вне боя, до какой секунды мирового времени (untilTime).
      bane: new SchemaField({
        combatId:   new StringField({ initial: "", blank: true, label: "Бой" }),
        untilRound: new NumberField({ initial: 0, integer: true, nullable: false, label: "До Раунда" }),
        untilTime:  new NumberField({ initial: 0, nullable: false, label: "До времени мира (с)" })
      }, { label: "Разряд действует" }),
      // Эфирный Накопитель: «перезарядиться 1 час» — с какой секунды мирового времени заряд можно вернуть.
      rechargeAt: new NumberField({ initial: 0, nullable: false, label: "Перезаряжен к (время мира, с)" }),
      // Мод израсходован (Реактивная Пластина взорвалась) — не действует до замены.
      spent:        new BooleanField({ initial: false, label: "Израсходован" }),
      // Дуплюс: связка уже перевёрнута — следующая Перезарядка обычная.
      duplusFlipped: new BooleanField({ initial: false, label: "Дуплюс: связка перевёрнута" }),
      // Пока у мода есть заряды (charges.value > 0) — действует и этот набор (Прометеево Поле: +1 кубик и Flame).
      chargedEffects: new SchemaField({
        damageMod:     new NumberField({ initial: 0, nullable: false, label: "Урон" }),
        damageDiceMod: new NumberField({ initial: 0, integer: true, nullable: false, label: "Кубики урона ±" }),
        addProps:      props("Добавляет свойства")
      }, { label: "Пока есть заряды" }),
      // Выбранный уровень Подавителя Инерции (Баланс «поднят до» этого числа, пока мод включён).
      chosenBalance: new NumberField({ initial: 0, integer: true, nullable: false, label: "Баланс поднят до" }),
      // Морозное Поле (core стр. 207): «алмазное лезвие … даёт +2 Dmg, +2 Pen и Reinforced, когда оружие
      // ВЫКЛЮЧЕНО» — набор действует вместо effects, если атака идёт выключенным оружием (окно атаки,
      // галочка «Оружие выключено»; combat/weapon-mods.mjs::getModEffects({ weaponOff })).
      offEffects: new SchemaField({
        damageMod: new NumberField({ initial: 0, nullable: false, label: "Урон" }),
        penMod:    new NumberField({ initial: 0, nullable: false, label: "Пробитие" }),
        addProps:  props("Добавляет свойства")
      }, { label: "Когда оружие выключено" }),
      // Переключение режима стоит ОД (Угловой Ствол: «сгибание или выпрямление — полудействие»).
      toggleApCost: new NumberField({ initial: 0, integer: true, nullable: false, label: "Переключение, ОД" }),
      // Накопленный износ режима (Бласт Модуль) — −Надёжность оружия до ремонта (обнуляет ремонт оружия).
      wear:         new NumberField({ initial: 0, integer: true, nullable: false, label: "Износ (−Надёжность)" }),
      // Заряды мода (бак Вспышкового Модуля, батарея Подавителя Инерции): max 0 — зарядов нет.
      charges: new SchemaField({
        value:  new NumberField({ initial: 0, integer: true, nullable: false, label: "Заряды" }),
        max:    new NumberField({ initial: 0, integer: true, nullable: false, label: "Заряды, максимум" }),
        // Rld смены бака/батареи (Полных действий).
        reload: new NumberField({ initial: 0, nullable: false, label: "Смена заряда, Полных действий" })
      }, { label: "Заряды" }),
      drukhari:     new BooleanField({ initial: false, label: "Друкхари" })
    };
  }

  /**
   * Общий разбор пары charBonusStat/charBonusValue; снимаемые свойства,
   * испорченные прежней схемой в {}, — в метку для мировой миграции
   * (data/string-list.mjs).
   * @override
   */
  static migrateData(source) {
    repairStringListAt(source, "requiresWorn");
    repairStringListAt(source, "effects.removeProps");
    repairStringListAt(source, "effects.mechRemoveProps");
    repairStringListAt(source, "effects.halfDamageBands");
    for (const k of ["props", "damageTypes", "subtypes", "excludeLabels"]) repairStringListAt(source, `effects.profileFilter.${k}`);
    return migrateCharBonusPair(source);
  }
}
