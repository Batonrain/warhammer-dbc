// module/data/actor/_creature.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Общая часть схемы «существа» — всё, что одинаково у Персонажа, Демона и
//  Принца Демонов: характеристики, навыки, ресурсы, состояния, одержимость.
//  Различий между ними ровно три:
//   - у Персонажа в каждой характеристике и навыке есть ещё поле «выдано»
//     (grantedImp / grantedRank) — включается опцией `granted`;
//   - у Демона другое умолчание Мировоззрения, оно перекрывается в его схеме;
//   - свои поля (Демон: истинное имя и ранг, Персонаж: покровитель и жизненно
//     важные органы) каждый тип дописывает сам.
//
//  Характеристики и навыки строятся из CHARACTERISTICS/SKILLS_DEF, а не
//  перечисляются: список навыков должен быть один, иначе новый навык появится
//  в игре, но не в схеме, и его значения не сохранятся.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
// Состояния (conditions) — набор один и тот же у всех существ, строится из
// реестра constants/conditions.mjs (wdbc-w88h), а не перечисляется здесь: тот
// же приём, что у Навыков (SKILLS_DEF выше).
// CONDITION_STORED_KEYS, а не CONDITION_KEYS: МЕТКИ (mark:true, wdbc-5uae)
// своего хранимого поля не получают — они целиком производные, считаются из
// чужого источника на каждом пересчёте (rules/character.mjs::readAllMirrors).
import { CONDITION_STORED_KEYS, CONDITION_COUNTERS } from "../../constants/conditions.mjs";
import { LOST_SIDE_KEYS, FINGER_SIDE_KEYS } from "../../rules/limb-loss.mjs";
import { USELESS_SIDES } from "../../rules/useless-limbs.mjs";

const USELESS_LIMB_KEYS = Object.keys(USELESS_SIDES);

/** Зоны попадания — порядок как в листе. */
export const HIT_LOCATIONS = ["head", "leftArm", "rightArm", "body", "leftLeg", "rightLeg"];

/**
 * Общий блок полей существа.
 * @param {object} [options]
 * @param {boolean} [options.granted] добавить поля «выдано» (только Персонаж)
 */
/**
 * system.reactions был свободным текстом (памятка игрока «2 (Талант X)»),
 * стал схемой экономики Реакций. Без переноса SchemaField._cast молча
 * выбрасывает строку — непустой текст уезжает в system.notes, а поле
 * очищается, чтобы схема заполнила значения по умолчанию. Зовётся из
 * migrateData каждой модели, что раскладывает creatureSchema.
 */
export function migrateReactionsString(source) {
  if (typeof source?.reactions !== "string") return source;
  const memo = source.reactions.trim();
  if (memo) {
    const note = `<p><b>Реакции (старое поле):</b> ${memo}</p>`;
    source.notes = source.notes ? `${source.notes}\n${note}` : note;
  }
  delete source.reactions;
  return source;
}

export function creatureSchema({ granted = false } = {}) {
  const { StringField, HTMLField, BooleanField, NumberField, ObjectField, SchemaField, ArrayField } = foundry.data.fields;
  const num  = (initial, label) => new NumberField({ initial, nullable: false, label });
  const str  = (initial, label) => new StringField({ initial, label });
  const bool = (initial, label) => new BooleanField({ initial, label });
  const objList = label => new ArrayField(new ObjectField(), { label });
  const strList = label => new ArrayField(new StringField(), { label });
  /** Пара «текущее / максимум» — раны, судьба, усталость и прочие запасы. */
  const pool = label => new SchemaField({ value: num(0, "Текущее"), max: num(0, "Максимум") }, { label });

  const charFields = {};
  for (const [key, def] of Object.entries(CHARACTERISTICS)) {
    charFields[key] = new SchemaField({
      base:         num(0, "База"),
      advance:      num(0, "Продвижение"),
      supernatural: num(0, "Сверхъестественное"),
      // Цель эффектов, добавляющих к БОНУСУ характеристики (Конструктор,
      // миграция старого system.effects). Отдельное поле, а не supernatural:
      // «Сверхъестественное» — редактируемый ввод на вкладке Продвижения, и
      // эффект в нём показал бы игроку чужое число, а правка ввода поверх
      // применённого эффекта задвоила бы его. Тот же приём, что у
      // system.armorBonus рядом с ручным system.armor.
      bonusFx:      num(0, "Надбавка к Бонусу (эффекты)"),
      // То же самое для ЗНАЧЕНИЯ характеристики. Отдельное поле нужно по той
      // же причине, что и bonusFx: `total` расчёт листа собирает заново из
      // base/advance/..., и эффект поверх готового числа не поднимал ни Бонус
      // (он уже выведен), ни навыки, ни броню — «+10 к Стойкости» меняло
      // только показанную цифру.
      totalFx:      num(0, "Надбавка к Значению (эффекты)"),
      improvement:  str("none", "Улучшение"),
      ...(granted ? { grantedImp: str("none", "Улучшение от источника") } : {}),
      total:        num(0, "Значение"),
      bonus:        num(0, "Бонус"),
      cost:         num(0, "Потрачено опыта"),
      // ГМ вписал цену руками — пересчёт по Склонностям/Покровительству её не
      // трогает (wdbc-rcr9). Тот же приём, что у Талантов (item/talent.mjs).
      costManual:   bool(false, "Цена задана вручную")
    }, { label: def.label });
  }

  // Знаковый ручной модификатор к Итогу характеристики («Мод.» на листе):
  // плюс прибавляет, минус вычитает. Имя поля (charDamage) сохранено ради
  // совместимости с уже записанными данными акторов.
  const charDamageFields = {};
  for (const [key, def] of Object.entries(CHARACTERISTICS))
    charDamageFields[key] = num(0, def.label);

  // Урон в Характеристики по книге (wdbc-x1nz.2.83) — отдельно от ручного
  // «Мод.» выше: ≥ 0, не опускает Итог ниже 0, отходит по 1 в час
  // (charLossAt — момент следующего восстановления). rules/char-loss.mjs.
  const charLossFields = {};
  const charLossAtFields = {};
  for (const [key, def] of Object.entries(CHARACTERISTICS)) {
    charLossFields[key] = new NumberField({ initial: 0, nullable: false, integer: true, min: 0, label: def.label });
    charLossAtFields[key] = num(0, def.label);
  }

  const skillFields = {};
  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    skillFields[key] = new SchemaField({
      rank: str("untrained", "Ранг"),
      ...(granted ? { grantedRank: str("untrained", "Ранг от источника") } : {}),
      cost:  num(0, "Потрачено опыта"),
      // См. characteristics.costManual выше (wdbc-rcr9).
      costManual: bool(false, "Цена задана вручную"),
      // Постоянная прибавка к Навыку (wdbc-q4wb): снаряжение, обстоятельства,
      // договорённость за столом — всё, что держится дольше одного броска.
      // Входит в total (rules/character.mjs) и потому сразу оказывается в
      // Пороге любого теста этого Навыка. Разовый бонус на ОДИН бросок сюда
      // не пишут — для него поле «Модификатор» в самом окне броска
      // (actor-sheet.mjs::_showSkillRollDialog, #skill-modifier).
      mod:   num(0, "Модификатор"),
      // −20 — бросок нетренированного навыка: значение пересчитывается
      // в prepareDerivedData, здесь только умолчание пустого листа.
      total: num(-20, "Значение")
    }, { label: def.label });
  }

  const groupSkillFields = {};
  for (const [key, def] of Object.entries(GROUP_SKILLS_DEF))
    groupSkillFields[key] = objList(def.label);

  // Каждый вызов отдаёт СВОИ экземпляры полей: поле принадлежит ровно одной
  // схеме, и подстановка одного набора и в armor, и в armorBonus валит систему
  // при загрузке («field already belongs to some other parent»).
  const armorFields = () => Object.fromEntries(HIT_LOCATIONS.map(loc => [loc, num(0, loc)]));

  const conditionFields = {};
  for (const flag of CONDITION_STORED_KEYS) {
    conditionFields[flag] = bool(false, flag);
    const counter = CONDITION_COUNTERS[flag];
    if (counter) conditionFields[flag + counter] = num(0, flag + counter);
  }
  // Горение (wdbc-3pv5, Cooler/Охладитель + Морозное Сердце): два бесхозных
  // числа сверх общего флаг+счётчик выше — burningLevel (counter:"level")
  // остаётся свободным ручным полем ГМ, ни один код его не читает. Эти два —
  // читает combat/condition-ticks.mjs::ensureBurningGrace: burningSourceDamage
  // — урон ПОДЖИГАНИЯ (для сравнения с книжным порогом ≤10, «Cooler» книги),
  // выставляется в момент наложения Горения (combat/weapon-properties.mjs
  // Flame → module/hooks.mjs::_applyWeaponPropEffect, крит-эффект «Загорается»
  // → combat/crit-effect-parser.mjs::applyCritEffectPill); burningGraceRounds
  // — сколько Ходов из книжных 1d5 ещё действует «игнорировать все негативные
  // эффекты Горения». Оба гасит conditionRemoveFields("burning") вместе с
  // самим флагом — новое загорание не должно унаследовать чужой остаток.
  conditionFields.burningSourceDamage = num(0, "Горение: урон поджигания");
  conditionFields.burningGraceRounds  = num(0, "Горение: Ходов без эффектов (Cooler)");
  // Сладкий Туман (wdbc-1rno) — момент истечения (game.time.worldTime),
  // 0 = не активно. Тот же приём ручной надстройки, что и два поля выше:
  // sweetMist сам по себе булев без "часового" counter (тех трёх типов не
  // хватает), момент истечения хранится отдельным числом.
  conditionFields.sweetMistExpiresAt = num(0, "Сладкий Туман: worldTime истечения");
  // Обморок от Усталости (wdbc-x1nz.2.95, «Статусы»: «теряет сознание на
  // 10–T.b минут, до минимума в 1 минуту») — момент пробуждения
  // (game.time.worldTime), 0 = персонаж не в обмороке от Усталости. Тот же
  // приём, что sweetMistExpiresAt выше; будит combat/condition-clock.mjs по
  // хуку updateWorldTime, гасит conditionRemoveFields("unconscious").
  conditionFields.fatigueFaintWakeAt = num(0, "Обморок от Усталости: worldTime пробуждения");
  // Мононить «Поцелуй Мимика» (wdbc-ux8a) — «за доп. 10 сек/1м можно лишить
  // цель психосил/техночудес», опциональная надстройка сверх самого
  // Состояния (та же форма ручной надстройки, что burningSourceDamage/
  // sweetMistExpiresAt выше) — читает module/sheets/tabs/psychic.mjs.
  conditionFields.mimicWireBlocksPowers = bool(false, "Мононить: блокирует психосилы/техночудеса");
  // Потеря Конечностей — с wdbc-x1nz.2.100 по сторонам в system.lostLimbs
  // ниже (там же таймеры Гангрены обрубков); lostX/*Count — производные.

  return {
    // Книга-источник (wdbc-7pjs). У предметов это поле есть у полутора десятков
    // типов, а у существ не было ни у одного — и открыв демона из Бестиария,
    // ГМ не мог узнать, из какой он книги. Лежит в общей части, а не в схеме
    // Демона: Персонажи Бестиария (83 из 115) книжные ровно так же.
    bookSource:    str("", "Книга-источник"),
    race:          str("", "Раса"),
    subrace:       str("", "Подраса"),
    // Уровень купленной субрасы (Затупленный 1–4: 500/750/1000/1250 xp).
    // Формулы Механики читают его как «subtier» (rules/mech-formula.mjs).
    subraceTier:   num(1, "Уровень субрасы"),
    ynnariPast:    str("", "Прошлое Иннари"),
    harlequinPast: str("", "Прошлое Арлекина"),
    harlequinMasque: str("", "Маскарад"),
    navigatorHouse:  str("", "Дом Навигаторов"),
    lineageOrigin:   str("", "Происхождение линии"),
    archetype:       str("", "Архетип"),
    eliteArchetype:  str("", "Элитный архетип"),
    eliteArchetypesExtra: strList("Дополнительные элитные архетипы"),
    alignment:     str("loyalist", "Мировоззрение"),
    isPsyker:      bool(false, "Псайкер"),
    isTechpriest:  bool(false, "Техножрец"),
    isRogueTrader: bool(false, "Вольный торговец"),
    meleeStance:   str("standard", "Стойка"),
    // Основная рука ("right"/"left"): оружие в другой руке парирует с −20 (rules/off-hand.mjs).
    mainHand:      str("right", "Основная рука"),
    meleeBase:     str("standard", "База"),
    // Ярость (Frenzy) — ручной тумблер состояния боя, тот же приём, что
    // meleeStance: полная механика Ярости (+10 WS/S/W, −20 BS/I/F, стр. 15)
    // НЕ реализована (только capability-заглушки berserker.core.frenzy и
    // т.п.) — это поле нужно только как ГЕЙТ для условных возможностей вроде
    // Дара Кхорна «Purity of Wrath» (weaponPropertyImmunity.* только в
    // Ярости, wdbc-plsf), см. rules/mech-when.mjs requiresRage.
    inRage:        bool(false, "В Ярости"),
    // «Кумир рядом» (Идолопоклонник, Sahara 3-scope): пока стоит галочка, носитель
    // автоматически проходит тесты Морали (rules/morale-auto.mjs). Сбрасывается
    // вручную; кумир — не ссылка на актора (у Эльдар это целая группа).
    idolNearby:    bool(false, "Кумир рядом"),
    aiming:       str("none", "Прицеливание"),
    initiativeMod: num(0, "Модификатор Инициативы"),
    aspirations: new SchemaField({
      pride:        str("", "Гордость"),
      motivation:   str("", "Побуждение"),
      influence:    str("", "Влияние"),
      profitFactor: num(0, "Фактор Прибыли"),
      // Три слота выбора (стр. 22): [0] Гордость, [1] Мотивация, [2] Позор —
      // позиция и есть категория. Хранились в самом `aspirations` массивом,
      // но поле объявлено объектом, и схема массив молча отбрасывала: выбор
      // не доживал до перезагрузки листа. Поэтому у слотов своё поле.
      slots:        objList("Стремления")
    }, { label: "Устремления" }),
    experience: new SchemaField({
      // Журнал начислений: откуда взялся опыт помимо ручной правки «Всего».
      // Возврат за совпавшую выдачу приходит сам собой, посреди применения
      // расы или Архетипа, и разобраться потом, откуда взялись лишние 300,
      // было бы негде.
      log:          objList("Журнал опыта"),
      total:        num(0, "Всего"),
      spent:        num(0, "Потрачено"),
      spentChar:    num(0, "На характеристики"),
      spentSkills:  num(0, "На навыки"),
      spentTalents: num(0, "На таланты"),
      spentPsy:     num(0, "На психосилы"),
      spentTech:    num(0, "На техночудеса"),
      spentElite:   num(0, "На элитные архетипы"),
      spentOther:   num(0, "На прочее"),
      // Куплено Бесчестия за опыт (стр. 437, core-10 п.2): по 100 xp за 1 Inf, до 45 —
      // rules/infamy-purchase.mjs; опыт входит в «На характеристики».
      infamyBought: num(0, "Куплено Бесчестия за опыт"),
      current:      num(0, "Свободно")
    }, { label: "Опыт" }),
    wounds: new SchemaField({
      value:        num(0, "Текущие"),
      max:          num(0, "Максимум"),
      critical:     num(0, "Критические"),
      firstAidUsed: bool(false, "Первая помощь оказана"),
      // «Первая помощь не может вылечить больше Ран, чем персонаж потерял
      // после предыдущего оказания первой помощи» (wdbc-x1nz.2.103). null —
      // Первую Помощь ещё не оказывали: предел — вся нехватка. Растёт в
      // documents/actor.mjs::_preUpdate на ЛЮБУЮ потерю Ран (путей урона
      // много), обнуляется Первой Помощью (sheets/tabs/healing.mjs).
      lostSinceFirstAid: new NumberField({ initial: null, nullable: true, integer: true, min: 0, label: "Потеряно после Первой Помощи" }),
      // Талант «Перешивание» (3-dc87): когда (game.time.worldTime, секунды) и
      // с каким исходом оказана последняя Первая Помощь — повтор после провала
      // разрешён, пока не прошло I.b минут. Читается ТОЛЬКО вместе с
      // firstAidUsed (новый урон его сбрасывает), поэтому в тех местах сброса
      // не дублируется.
      firstAidAt:     new NumberField({ initial: null, nullable: true, label: "Время последней Первой Помощи" }),
      firstAidFailed: bool(false, "Последняя Первая Помощь провалена"),
      // Аблативные Раны (wdbc-smy7) — отдельный пул ПЕРЕД обычными Ранами
      // (напр. Дар Нургла «Абсурдно Толстый»: +10 аблативных, регенерация
      // 1/Ход). ablativeMax — цель kind:"poolMax" Конструктора
      // (poolTarget:"ablativeWounds"), ablative — текущее значение,
      // расходуется поглощением урона (module/rules/wounds.mjs).
      ablative:     num(0, "Аблативные (текущие)"),
      ablativeMax:  num(0, "Аблативные (максимум)")
    }, { label: "Раны" }),
    // Естественное лечение по Календарю (wdbc-x1nz.2.104, книга «Лечение»):
    // режим, медик на уходе, момент следующего лечения и итог теста ухода
    // на текущий период. Считает combat/healing-clock.mjs, таблица —
    // rules/healing-clock.mjs.
    healing: new SchemaField({
      regimen:   new StringField({ initial: "active", choices: ["active", "rest", "bedRest"], label: "Режим лечения" }),
      caregiver: new StringField({ initial: "", label: "Медик на уходе (UUID)" }),
      nextAt:    num(0, "Следующее лечение (worldTime)"),
      careOk:    bool(false, "Уход на этот период успешен")
    }, { label: "Лечение" }),
    // Аблативный AP-щит (wdbc-bxw6, напр. Роба Чемпиона: 1 тPR → 2 аблативных
    // AP) — ОТДЕЛЬНЫЙ пул от аблативных Ран выше: не поглощение урона по
    // очкам, а плоская добавка к AP при каждом попадании, которая теряет
    // ровно 1 заряд за попадание (независимо от урона) и дополнительно тает
    // в начале каждого нового Раунда (см. module/rules/ablative-ap.mjs,
    // combat/damage.mjs). max — на что щит поднимается активацией, value —
    // текущий остаток.
    ablativeApShield: new SchemaField({
      value: num(0, "Аблативный AP-щит (текущий)"),
      max:   num(0, "Аблативный AP-щит (максимум)")
    }, { label: "Аблативный AP-щит" }),
    fate:      pool("Судьба"),
    // Сдвиг максимума Очков Бесчестия Хаосита (Inf.b ± N) — пишется
    // ActiveEffect'ом Механики poolMax с целью «infamy» (Наследник +1,
    // Затупленный −уровень); читает apps/infamy-points.mjs::actorInfamyMax.
    infamyMaxMod: num(0, "Сдвиг максимума Бесчестия"),
    deadMight: pool("Мощь мёртвых"),
    // Руны Сигиллитов (wdbc-fsl9) — ресурс Элитного Архетипа «Последователь
    // Ордена Сигиллитов». Пул, а не Состояние: у Состояния в этой системе нет
    // ни поля под максимум, ни слота в пересчёте листа, а на нуле его тег
    // просто гаснет — разбор в шапке rules/sigillite-runes.mjs. `max`
    // считается производно там же, где deadMight.max (rules/character.mjs),
    // и равен нулю у всех, у кого нет Черты «Магия Сигиллитов».
    sigilliteRunes: pool("Руны Сигиллитов"),
    // Очки Трофеев Мастера Казней (Sahara task-bbe1): максимум P.b считает rules/character.mjs
    // (rules/trophy-points.mjs); начисление — вручную на листе, трата — Туманный Прыжок.
    trophyPoints: pool("Очки Трофеев"),
    // Пулы ресурсов элитных архетипов (Жажда, Очки Вдохновения, Очки Мести…):
    // { <ключ>: текущее значение }. Какие пулы есть и их максимумы — не здесь,
    // а записи Конструктора kind:"resourcePool" на Чертах/Талантах актора
    // (rules/resource-pools.mjs): максимум растёт от Стадий Пакта живьём.
    resourcePools: new ObjectField({ initial: {}, label: "Пулы ресурсов архетипов" }),
    fatigue:   pool("Усталость"),
    // Отношения (вкладка СОЦИУМ): к кому этот персонаж как относится. Запись —
    // ссылка на актора и четыре модификатора, по одному на Навык таблицы
    // Отношений (constants/relations.mjs): отношение бывает несимметричным,
    // «предан, но не верит» — это Командование +20 при Обмане −10.
    relations: objList("Отношения"),
    // Командование вне Отряда (вкладка СОЦИУМ, панель «Под моим Присутствием»).
    // Командовать можно и теми, кто в Отряд не сведён: наёмник, орда и пара
    // миньонов — обычный сброд. Поля повторяют лист Отряда, но без Слаженности
    // и Риска: это свойства сведённого отряда, а не командира, и у случайной
    // группы их взять неоткуда.
    //
    // Состояние Команд живёт здесь, у отдающего, — так же, как у Отряда, — а
    // подчинённые читают карточку в чате: на них ничего не пишется, кроме
    // обратной метки (flags.warhammer-dbc.commandedBy).
    command: new SchemaField({
      // Дрессировка (глава «Командование»): Survival(P) вместо Command(F),
      // до P.b животных, лимит Успехов 2 + продвижения Awareness/Survival.
      training: bool(false, "Дрессировка"),
      presence: new SchemaField({
        active:  bool(false, "Присутствие"),
        benefit: str("extreme", "Преимущество")
      }, { label: "Командное Присутствие" }),
      shortCommand: new SchemaField({
        active:    bool(false, "Отдан"),
        key:       str("inspire", "Приказ"),
        successes: num(0, "Успехи"),
        note:      str("", "Пометка"),
        // Вид тестов Общей Команды и получатель Личной — rules/command-effects.mjs.
        testKind:      str("", "Вид тестов"),
        recipientUuid: str("", "Получатель"),
        // Когда отдано — Команда гаснет в начале следующего Хода отдающего
        // (combat/command-state.mjs::expireCommandsAtTurnStart).
        combatId:  str("", "Бой"),
        round:     num(0, "Раунд")
      }, { label: "Короткая Команда" }),
      detailCommand: new SchemaField({
        active:    bool(false, "Отдан"),
        successes: num(0, "Успехи"),
        // Ключи купленных эффектов — строки (ObjectField превращал их в {}).
        picks:     strList("Выбранное"),
        coverSuccesses: num(0, "Успехи в Прикрытии"),
        tactic:    str("", "Особая Тактика"),
        combatId:  str("", "Бой"),
        round:     num(0, "Раунд")
      }, { label: "Детальная Команда" })
    }, { label: "Командование" }),
    // Подчинённые вне Отряда: ссылка на актора плюс заметка. Тип любой из
    // допустимых, включая Орду и миньона, а что до кого доходит — считает
    // rules/command.mjs.
    followers: objList("Под моим Присутствием"),
    // Знание варп-маршрутов ЭТИМ Проводником (wdbc-r0w9): {routeUuid, level},
    // level — один из UNKNOWN/PRESUMED/KNOWN/LEARNED/CHOSEN (module/apps/
    // warp-route.mjs::ROUTE_KNOWLEDGE_LEVELS). Отдельно от самого предмета
    // Маршрута (module/data/item/warp-route.mjs) — знание индивидуально у
    // каждого Проводника, а признаки маршрута общие; тот же приём, что у
    // `dp.system.dp.gifts` Демона-Принца ({targetUuid, x} на дарителе).
    knownRoutes: objList("Известные варп-маршруты"),
    // Миньоны (стр. 111-113). Поля общие у всех троих намеренно: миньоном
    // бывает Персонаж и Демон, Хозяином — они же и Принц Демонов, а отдельного
    // типа актора у миньона нет (module/apps/minions.mjs).
    masterUuid: str("", "Хозяин"),
    minionType: str("", "Тип миньона"),
    minionTier: str("", "Уровень миньона"),
    loyalty:    pool("Лояльность"),
    // Верховой бой (стр. 477-478). Ссылку на скакуна хранит ВСАДНИК, наоборот
    // чем у Миньонов выше: скакуном бывает и `vehicle`, а общей схемы существа
    // у техники нет — поле «кто на мне едет» пришлось бы заводить дважды, в
    // двух несвязанных схемах. У всадника оно одно и всегда одно: сидеть в
    // двух сёдлах разом нельзя. Обратный список собирается перебором акторов
    // (ridersOf в rules/mount.mjs).
    mount: new SchemaField({
      uuid: str("", "Скакун"),
      role: str("rider", "Место"),
      // Скорость скакуна в ТЕКУЩЕМ Ходу: от неё зависят штрафы стрельбы,
      // доступные углы поворота и высота падения из седла. Состояние боя, а не
      // свойство персонажа, поэтому сбрасывается вручную кнопкой панели.
      speed: str("still", "Скорость в Ходу"),
      // «Приспособиться к ритму скакуна»: пара действует в наименьшую
      // инициативу обоих, зато скакун тратит свои действия, бьёт и реагирует.
      sync:     bool(false, "В ритм скакуна"),
      // Связь MIU, телепатия или подчинённый демон — тогда руки свободны.
      linked:   bool(false, "Связь без рук"),
      skidUsed: bool(false, "Занос совершён"),
      // Лезвия (X): счётчик атак Лезвиями в текущем Ходу — лимит зависит от
      // ранга Навыка управления (Тренированное 1, Опытный 2, Ветеран 3), сброс
      // вручную кнопкой панели, как и skidUsed выше (wdbc-8nz6).
      bladesUsed: num(0, "Лезвия использованы в этот Ход"),
      // Переехать (Талант Всадника): «байк, над которым персонаж потрудился хотя бы ¼
      // смены» — uuid именно того байка (сменил байк — доработка не переезжает).
      tunedBikeUuid: str("", "Байк доработан под «Переехать»")
    }, { label: "Верхом" }),
    insanity:   new SchemaField({ value: num(0, "Значение"), threshold: num(0, "Порог") }, { label: "Безумие" }),
    corruption: new SchemaField({ value: num(0, "Значение"), threshold: num(0, "Порог") }, { label: "Порча" }),
    characteristics: new SchemaField(charFields, { label: "Характеристики" }),
    charDamage:      new SchemaField(charDamageFields, { label: "Мод. характеристик" }),
    charLoss:        new SchemaField(charLossFields, { label: "Урон в Характеристики" }),
    charLossAt:      new SchemaField(charLossAtFields, { label: "Восстановление урона в Характеристики (worldTime)" }),
    // Порции урона со своим темпом (task 1-8, rules/char-loss.mjs): руна
    // Сигиллита (1 за 8 ч, не лечится сверхъестественным), пытки (W — не
    // раньше суток), перманентный урон из крит-таблиц (hours 0).
    charLossPortions: new ArrayField(new SchemaField({
      key:     new StringField({ initial: "", label: "Характеристика" }),
      amount:  new NumberField({ initial: 0, integer: true, min: 0, nullable: false, label: "Урон" }),
      hours:   new NumberField({ initial: 0, min: 0, nullable: false, label: "Период восстановления, ч (0 — никогда)" }),
      until:   new NumberField({ initial: 0, nullable: false, label: "Не раньше (worldTime)" }),
      at:      new NumberField({ initial: 0, nullable: false, label: "Следующее восстановление (worldTime)" }),
      source:  new StringField({ initial: "", label: "Источник" }),
      noMagic: new BooleanField({ initial: false, label: "Не лечится сверхъестественным" }),
      // core-11: заперт замком Усталости (thirst|hunger|sleep|heat|cold) — не
      // восстанавливается и не лечится, пока источник не кончился
      // (rules/fatigue-locks.mjs::releaseFatigueLockFields).
      lock:    new StringField({ initial: "", label: "Заперт, пока не кончится (источник)" })
    }), { label: "Урон в Характеристики со своим темпом" }),
    skills:          new SchemaField(skillFields, { label: "Навыки" }),
    // ПЕРЕОПРЕДЕЛЕНИЕ ПРИВЯЗКИ СКЛОННОСТЕЙ (wdbc-1pvq): «у нашего стола
    // Уклонение относится к Интеллекту и Знанию, а не к Ловкости и Защите».
    // Свободный объект, а не перечень полей: ключи — Характеристики и Навыки,
    // и перечислять их вторым списком рядом с CHAR_APTITUDES/SKILLS_DEF
    // значило бы завести второе место правды о том, что вообще существует.
    // Форма: { char: { ws: ["int","knowledge"] }, skill: { dodge: [...] } }.
    // Пусто = книжная привязка (module/rules/aptitude-binding.mjs).
    aptitudeBinding: new ObjectField({ label: "Привязка Склонностей" }),
    groupSkills:     new SchemaField(groupSkillFields, { label: "Групповые навыки" }),
    armor:      new SchemaField(armorFields(), { label: "Броня" }),
    // Складываемая надбавка AP от эффектов (constants/effect-keys.mjs) —
    // отдельно от `armor`, который берётся по максимуму, а не суммируется.
    armorBonus: new SchemaField(armorFields(), { label: "Надбавка брони" }),
    // Свойство оружия Corrosive (X), wdbc-plsf: стойкая потеря AP в месте
    // попадания (после расчёта урона), пока броню не починят (Trade(Armourer)
    // +0, ½ смены). Вычитается из armorAP в prepareDerivedData (documents/
    // actor.mjs) — отдельное хранимое поле, а не правка `armor`, тем же
    // приёмом, что armorBonus рядом с ним.
    armorCorrosion: new SchemaField(armorFields(), { label: "Разъедено (Corrosive)" }),
    // УКРЫТИЕ ПО ЧАСТЯМ ТЕЛА (wdbc-qkua). До этого AP укрытия было общим на
    // всего персонажа: зона Region отдавала одно число (combat/cover.mjs::
    // coverApForToken), и «выглянул из-за стены головой и рукой» выразить было
    // нечем. Здесь две вещи, обе ручные и обе на листе:
    //   ap — своё число AP укрытия на случай, когда ГМ не размечает зоны вовсе
    //        (иначе цифру укрытия в системе взять неоткуда);
    //   шесть галочек — какие конечности реально прикрыты прямо сейчас.
    // Ни одна не отмечена — укрытие считается общим, как раньше: так лист
    // старого персонажа продолжает работать без правки.
    cover: new SchemaField({
      ap: num(0, "AP укрытия (вручную)"),
      ...Object.fromEntries(HIT_LOCATIONS.map(loc => [loc, bool(false, loc)]))
    }, { label: "Укрытие" }),
    // Свойство оружия Piercing, wdbc-plsf: снаряд застрял в ране (после
    // непоглощённого урона), пока цель не потратит полудействие на извлечение
    // (+1 непоглощаемого R Dmg в ту же часть). Штраф −10 на действия этой
    // частью тела — GM-отыгрыш (в системе нет понятия «тест использует эту
    // часть тела»); автоматизирован только клинически чистый кусок: −1 SPD
    // при попадании в торс/ногу (movement.mjs) и кнопка извлечения.
    piercingWounds: new SchemaField(armorFields(), { label: "Проникающие ранения (0/1 по зоне)" }),
    // Потеря Конечностей по сторонам (wdbc-x1nz.2.100, rules/limb-loss.mjs):
    // rightHand/leftHand/rightArm/…/leftEye — потеряна ли и когда проверка
    // Гангрены обрубка (0 — обрубок обработан/закрыт). Состояния lostX и их
    // *Count считаются отсюда (rules/character.mjs).
    // rightFingers/leftFingers — «Пальцы» мутации Loss of Limb (wdbc-1rno.6.1):
    // без Состояния, −10 к атакам оружием в этой руке. mutation — потеряно
    // мутацией: вернуть можно только Best.Q бионикой.
    lostLimbs: new SchemaField(Object.fromEntries([...LOST_SIDE_KEYS, ...FINGER_SIDE_KEYS].map(sideKey => [sideKey, new SchemaField({
      lost:       bool(false, "Потеряна"),
      gangreneAt: num(0, "worldTime: проверка Гангрены обрубка"),
      regenAt:    num(0, "worldTime: часть тела отрастёт (Йигори, New Men)"),
      mutation:   bool(false, "Потеряна мутацией (только Best.Q бионика)")
    }, { label: sideKey })])), { label: "Потерянные конечности" }),
    // Бесполезные Конечности (wdbc-x1nz.2.99, «Бесполезные Конечности и
    // Ампутация») — по каждой руке/ноге свои срок, попытки и Гангрена
    // (rules/useless-limbs.mjs). Теги «Бесполезная рука/нога» — зеркала.
    uselessLimbs: new SchemaField(Object.fromEntries(USELESS_LIMB_KEYS.map(side => [side, new SchemaField({
      state:          str("", "Состояние лечения"),
      rounds:         num(0, "Бесполезна ещё Раундов"),
      noAidAt:        num(0, "worldTime: без помощи станет перманентной"),
      healAt:         num(0, "worldTime: конец срока в лубке"),
      attempts:       num(0, "Проваленных попыток зафиксировать"),
      healMod:        num(0, "Мод. тестов лечения этой конечности"),
      gangreneAt:     num(0, "worldTime: проверка Гангрены"),
      gangreneChance: num(0, "Шанс Гангрены, %")
    }, { label: side })])), { label: "Бесполезные конечности" }),
    // Свойство оружия Crippling (X), wdbc-plsf: шипы/осколки в ране после
    // непоглощённого урона от этого оружия — при трате обоих ОД в Ход на
    // физическое действие цель получает X непоглощаемого урона в ту же часть
    // (снимается любой мед. помощью/полным исцелением). Триггер «оба ОД на
    // физическое действие» не отслеживается автоматически (нет разметки
    // «физическое» на действиях в economy) — рана хранится списком, урон
    // наносится кнопкой в чате по решению игрока/ГМ.
    crippledWounds: objList("Раны с шипами (Crippling)"),
    // Точка расширения (wdbc-ls9d): плоское снижение входящего урона ДО вычета
    // из Ран, отдельно от AP/T.b — например, эффект-Черта «входящий урон −N».
    // Складывается тем же приёмом, что armorBonus/indexBonus: ХРАНИМОЕ поле,
    // эффекты целятся сюда в фазе "initial", несколько источников суммируются
    // сами (см. combat/damage.mjs).
    incomingDamageReduction: num(0, "Снижение входящего урона"),
    extraHands: num(0, "Доп. руки (временная прибавка к числу рук)"),
    movement: new SchemaField({
      halfMove: num(0, "Полуход"), move: num(0, "Ход"),
      charge:   num(0, "Натиск"),  run:  num(0, "Бег"),
      spdBonus: num(0, "Надбавка SPD"),
      // Высота полёта (стр. 30: Приземная/Низкая/Высокая) — состояние Хода,
      // а не свойство персонажа, тот же приём, что system.mount.speed.
      // Дефолт "landed" ("не летит"), НЕ "ground" (wdbc-x1nz.2.16, найдено
      // живым тестом) — DataModel всегда заполняет поле своим initial, так
      // что `|| "landed"` в showFlightDialog (module/combat/movement-actions.
      // mjs) никогда не сработал бы, будь тут "ground": свежий Flyer-актор,
      // ни разу не открывавший диалог Полёта, уже читался бы как «летит на
      // Приземной высоте» и получал бы дармовой автоигнор Трудного Ландшафта.
      altitude: str("landed", "Высота полёта (landed/ground/low/high)")
    }, { label: "Перемещение" }),
    initiative: num(0, "Инициатива"),
    size:       num(0, "Размер"),
    encumbrance: new SchemaField({
      current:          num(0, "Текущий вес"),
      effectiveCurrent: num(0, "Эффективный вес"),
      gravity:          num(1, "Гравитация"),
      max:   num(0, "Предел"),
      carry: num(0, "Нести"),
      lift:  num(0, "Поднять"),
      push:  num(0, "Толкать"),
      indexBonus: new SchemaField({
        all:   num(0, "Все"),
        carry: num(0, "Нести"),
        lift:  num(0, "Поднять"),
        push:  num(0, "Толкать")
      }, { label: "Сдвиг индекса" })
    }, { label: "Грузоподъёмность" }),
    psyker: new SchemaField({
      class:         str("bound", "Класс псайкера"),
      rating:        num(0, "Психорейтинг"),
      sustain:       num(0, "Поддерживается"),
      currentRating: num(0, "Текущий рейтинг"),
      // wdbc-l6zg: Фокус Дисциплины — выбор игрока при создании персонажа
      // (core.json стр.293), ключи PSY_DISCIPLINES. Читатель:
      // module/rules/psy-focus.mjs::effectiveFocusDisciplines.
      focusDisciplines: strList("Фокусы Дисциплин"),
      // Предмет-Психофокус, который сейчас в деле (Psy Focus / Психофокус,
      // core.json стр.243), и Дисциплина, с которой он «резонирует» (Good.Q+).
      // Читатель: module/rules/psy-focus.mjs::focusQualityEffect.
      focusItemId:      str("", "Предмет-Психофокус"),
      focusResonance:   str("", "Резонанс Психофокуса (Дисциплина)")
    }, { label: "Псайкер" }),
    cognition: new SchemaField({
      value: num(0, "Текущая"), max: num(0, "Максимум"), regen: num(0, "Восстановление")
    }, { label: "Когнитивность" }),
    // Общий тумблер «подключён к Ноосфере» (вкладка ТЕХ). Пока это ручная
    // памятка ГМа: читателя у поля нет — Таланты вида «Виртуальная Память»
    // ещё не смоделированы (у них notes «Не смоделировано»). Когда дойдёт,
    // читать это поле, а не заводить свой флаг каждому Таланту.
    noosphereConnected: bool(false, "Подключён к Ноосфере"),
    energy: pool("Энергия"),
    // Катушка Апокрифа (Талант Техномистика, Sahara 3-2501, пачка J): вторая
    // Катушка Потенции. value — хранимый заряд; max пересчитывает расчёт актора
    // (rules/character/final-pools.mjs) — база основной Катушки без бонусов
    // Талантов, заряды напрямую не тратятся (rules/technomystic-resources.mjs).
    apocryphaEnergy: pool("Катушка Апокрифа"),
    geneSeed: new SchemaField({
      origin:         str("", "Происхождение"),
      legion:         str("", "Легион"),
      chapter:        str("", "Орден"),
      cultureLegion:  str("", "Культура легиона"),
      cultureChapter: str("", "Культура ордена")
    }, { label: "Геносемя" }),
    bio: new SchemaField({
      gender:     str("", "Пол"),
      age:        num(0, "Возраст"),
      // Собственный вес тела (кг), БЕЗ снаряжения — оно уже отдельно в
      // system.encumbrance.current. Нужен для Метания/Дубины (стр. 27-28,
      // module/combat/improvised-weapon.mjs): полный вес актора как снаряда
      // = это поле + encumbrance.current, а опора при Метании сравнивается
      // именно с этим (голым весом тела бросающего), не с полным.
      weight:     num(0, "Вес"),
      height:     str("", "Рост"),
      build:      str("", "Телосложение"),
      hair:       str("", "Волосы"),
      divination: str("", "Прорицание"),
      features:   str("", "Особые приметы"),
      prejudices: str("", "Предубеждения"),
      souvenir:   str("", "Памятная вещь")
    }, { label: "Внешность" }),
    notes:          new HTMLField({ initial: "", label: "Заметки" }),
    // Заготовка под Limited Vision (стр. правил про Ограниченное зрение):
    // текст, который ГМ пишет отдельно от Заметок — то, что видно владельцу
    // ограниченного зрения на этом акторе. Пока просто текстовое поле на
    // Записях; сама фильтрация показа по типу зрения — отдельная задача.
    limitedVisionData: new HTMLField({ initial: "", label: "Данные (Limited Vision)" }),
    craftAvailable: bool(false, "Доступно ремесло"),
    possessed:      bool(false, "Одержим"),
    possession: new SchemaField({
      demon:            str("katart", "Демон"),
      demonName:        str("", "Имя демона"),
      // Лист демона Двойного Духа — uuid Актора «daemon» (rules/twin-spirit.mjs).
      demonUuid:        str("", "Лист демона"),
      symbiosis:        num(0, "Симбиоз"),
      manifested:       bool(false, "Проявлен"),
      greaterPossessed: bool(false, "Великая одержимость"),
      demonWounds:      pool("Раны демона"),
      swapWs:           bool(false, "Подмена WS"),
      swapBs:           bool(false, "Подмена BS"),
      notes:            str("", "Заметки")
    }, { label: "Одержимость" }),
    // Экономика действий в бою (стр. 12): 2 ОД + 1 Реакция в начале своего
    // Хода, восполняются полностью каждый Ход — тратятся только пока активен
    // Encounter (module/combat/action-economy.mjs). max — база (2/1) плюс
    // надбавка ActiveEffect Таланта (эффект складывает прямо в max, фаза
    // "initial" — тот же приём, что у system.movement.spdBonus).
    actionPoints: new SchemaField({
      value: num(2, "Текущие"), max: num(2, "Максимум")
    }, { label: "Очки действия" }),
    // defenseValue/defenseMax — доп. Реакции, которые тратятся ТОЛЬКО на
    // Избегание (Уклонение/Парирование, стр. 12) и расходуются раньше
    // универсальных (Защитная Стойка, стр. 15, даёт ровно такую — см.
    // MELEE_STANCES.defensive в constants/combat.mjs).
    reactions: new SchemaField({
      value: num(1, "Текущие"), max: num(1, "Максимум"),
      defenseValue: num(0, "Текущие (только Избегание)"),
      defenseMax:   num(0, "Максимум (только Избегание)"),
      // «Странная» Реакция Таланта Strange Technique — только на атаки вроде хвоста/
      // мехадендритов; максимум читается с Таланта (rules/melee-talents.mjs), не хранится.
      strangeValue: num(0, "Текущие (только странные атаки)")
    }, { label: "Реакции" }),
    // Ручная надбавка к Лимиту Атак за Ход (combat/attack-limit.mjs, стр. 12):
    // книжная база — 1, Решительность Сражаться поднимает до 2 автоматически;
    // это поле — ГМ-правка сверх обоих для исключений, которых правило не
    // покрывает (houserule/способность существа без своей записи Конструктора).
    attackLimitBonus: num(0, "Надбавка к Лимиту Атак"),
    aptitudes:        strList("Склонности"),
    advanceTalents:   objList("Таланты в Развитии"),
    paths:            objList("Пути"),
    world:            str("", "Мир"),
    band:             str("", "Отряд"),
    drukhariFaction:  str("", "Фракция друкхари"),
    drukhariDistrict: str("", "Район друкхари"),
    insanityBonus:    num(0, "Надбавка Безумия"),
    corruptionBonus:  num(0, "Надбавка Порчи"),
    conditions: new SchemaField(conditionFields, { label: "Состояния" })
  };
}
