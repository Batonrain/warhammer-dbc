// module/constants/items.mjs

// Подписи типов предмета — те же, что в lang/ru.json → TYPES.Item. Перечень
// полный (system.json → documentTypes.Item): пропущенный тип выводится игроку
// кодовым словом, как homeworld и eliteArchetype в «Социуме».
export const ITEM_TYPES = {
  weapon:       "Оружие",
  weaponMod:    "Модификация оружия",
  ammo:         "Боеприпасы",
  armor:        "Броня",
  armorMod:     "Модификация брони",
  forcefield:   "Силовое поле",
  gear:         "Снаряжение",
  drug:         "Препараты",
  tool:         "Инструменты",
  cybernetic:   "Кибернетика",
  talent:       "Талант",
  ability:      "Способность",
  mutation:     "Мутация",
  trait:        "Черта (Трейт)",
  implant:      "Имплант",
  psychicPower: "Психосила",
  techPower:    "Техносила",
  navigatorPower: "Сила навигатора",
  mentalDisorder: "Ментальное расстройство",
  mentalTrauma:   "Ментальная травма",
  ritual:         "Ритуал",
  vehicleGear:    "Оснащение техники",
  vehicleTrait:   "Черта техники",
  smallCraft:     "Малое судно (МЛА)",
  race:           "Раса",
  subrace:        "Субраса",
  runicWeave:     "Руническая Вязь",
  homeworld:      "Происхождение",
  divination:     "Предсказание",
  aspiration:     "Стремление",
  archetype:      "Архетип",
  eliteArchetype: "Элитный архетип",
  faction:        "Фракция",
  disease:        "Болезнь",
  weaponProperty: "Свойство оружия",
  armourHistoryEntry: "Запись истории брони",
  component:      "Узел корабля",
  shipHull:       "Корпус корабля",
  cargo:          "Груз",
  torpedo:        "Торпеда",
  celestialBody:  "Небесное тело",
  warpRoute:      "Варп-маршрут"
};

// Типы снаряжения (вкладка «Снаряжение»). Кнопка «Добавить предмет» предлагает
// только их — без талантов/черт/психосил/расстройств и прочих способностей.
export const GEAR_ITEM_TYPES = [
  "weapon", "weaponMod", "ammo", "armor", "armorMod",
  "forcefield", "gear", "drug", "tool", "runicWeave"
];

export const WEAPON_CLASSES = {
  melee:      "Рукопашное",
  thrown:     "Метательное",
  pistol:     "Пистолет",
  basic:      "Ручное",
  heavy:      "Тяжёлое",
  launcher:   "Пусковое",
  stationary: "Стационарное",
  // Дальние атаки демонов в компендиуме (Плевок, Дыхание) — без класса книги.
  ranged:     "Стрелковое"
};

// Тип оружия (system.weaponType) — один словарь на лист оружия, «Снаряжение» и
// боеприпасы. У естественных атак демонов в поле уже русское слово.
export const WEAPON_TYPES = {
  laser:        "Лазерное",
  solid:        "Твердотельное",
  bolt:         "Болтерное",
  melta:        "Мельта",
  plasma:       "Плазма",
  flame:        "Зажигательное",
  grav:         "Гравитонное",
  lowtech:      "Низкотехнологичное",
  launcher:     "Пусковое",
  explosive:    "Взрывчатка",
  exotic:       "Экзотическое",
  chain:        "Цепное",
  power:        "Силовое",
  shock:        "Шоковое",
  psychic:      "Психосиловое",
  splinter:     "Осколочное",
  darklight:    "Тёмносветовое",
  shuriken:     "Сюрикеновое",
  wraithbone:   "Психокостяное",
  fusion:       "Фузионное",
  prisma:       "Призменное",
  rocket:       "Ракетное",
  grenade:      "Гранатное",
  primitive:    "Примитивное",
  acid:         "Кислотное",
  monofilament: "Моносетевое",
  needler:      "Игольное"
};

/** Подпись типа оружия; «any» бывает только у боеприпаса — подходит к любому. */
export const weaponTypeLabel = type => type === "any" ? "Любое" : WEAPON_TYPES[type] ?? String(type ?? "");

export const DAMAGE_TYPES = {
  energy:   "Энергетический",
  impact:   "Ударный",
  rending:  "Режущий",
  blast:    "Взрывной",
  chemical: "Химический"
};

// Подвиды урона в скобках из книги (wdbc-q0q8): у Энергетического их три
// (Электрический/Огненный/Лазерный), у остальных широких типов — по одному
// или ни одного (Режущий подвида не даёт). `parent` — какой DAMAGE_TYPES
// этот подвид уточняет, читает combat/attack-weapon.mjs при подстановке
// умолчания и content-пасс при валидации «подвид совпадает с типом урона
// профиля». Пустая строка "" на оружии/профиле — «книга не называет подвид»,
// это подавляющее большинство предметов, а не пробел данных.
export const DAMAGE_SUBTYPES = {
  crushing:      { label: "Дробящий I(Cr)",      parent: "impact",   book: "I(Cr)" },
  fragmentation: { label: "Осколочный X(Fr)",    parent: "blast",    book: "X(Fr)" },
  electrical:    { label: "Электрический E(El)", parent: "energy",   book: "E(El)" },
  flame:         { label: "Огненный E(Fl)",      parent: "energy",   book: "E(Fl)" },
  laser:         { label: "Лазерный E(Ls)",      parent: "energy",   book: "E(Ls)" },
  toxic:         { label: "Токсический C(Tx)",   parent: "chemical", book: "C(Tx)" }
};

export const AVAILABILITY = {
  "-5": "−5 Повсеместно",
  "-4": "−4 Распространено",
  "-3": "−3 Изобильно",
  "-2": "−2 Обычно",
  "-1": "−1 Средне",
   "0": "0 Дефицит",
   "1": "+1 Редко",
   "2": "+2 Очень редко",
   "3": "+3 Чрезвычайно редко",
   "4": "+4 Почти уникально",
   "5": "+5 Уникально"
};

// ── Группы модификаций оружия (по типу оружия) ──────────────────────────────
export const WEAPON_MOD_GROUPS = {
  ranged: {
    melee:     "Рукопашные",
    sights:    "Прицелы",
    flexibility:"Гибкость",
    other:     "Прочие",
    altMag:    "Альтернативные магазины",
    autoStab:  "Авто и Стаб оружие",
    las:       "Лаз Оружие",
    bolt:      "Болт оружие",
    plasma:    "Плазменное оружие",
    melta:     "Мельта оружие",
    flamer:    "Огнемёты",
    shotgun:   "Дробовики",
    launcher:  "Ракетные установки",
    grenade:   "Гранатомёты"
  },
  melee: {
    materials: "Материалы",
    blades:    "Клинки",
    bludgeon:  "Дробящее",
    polearm:   "Древковое",
    chain:     "Цепное",
    power:     "Силовое",
    psychic:   "Психосиловое",
    misc:      "Разное"
  },
  shield: {
    shield: "Щиты"
  }
};

// ── Группы модификаций брони ────────────────────────────────────────────────
//   armor       — обычные модификации брони
//   powerSystem — Системы Силовой брони (только для брони типа «Силовая»)
export const ARMOR_MOD_GROUPS = {
  armor: {
    general:       "Общие",
    reinforcement: "Укрепление",
    helmet:        "Шлем",
    torso:         "Торс",
    limbs:         "Конечности",
    backpack:      "Ранец",
    mystic:        "Мистическое"
  },
  powerSystem: {
    standard: "Стандартные системы",
    helmet:   "Шлем",
    torso:    "Торс",
    arms:     "Руки",
    legs:     "Ноги",
    backpack: "Ранец"
  }
};

// Директивы auto.* (читает module/combat/armor-properties.mjs, применяет
// module/documents/actor.mjs при сборе AP по локациям + module/combat/damage.mjs
// при поглощении): noApVsType — не даёт AP от указанного типа урона;
// doubleApVsType — удваивает AP от указанного типа урона; noApRanged — не даёт
// AP от стрелковых атак; noApJointCalled/noApEyeCalled — не даёт AP при
// Избирательном попадании в Сочленение/Глаз (полностью, сверх базового правила
// ÷3 — см. resolveArmorAbsorptionAP); noJointReduction — у этой брони нет
// сочленений, которые можно выцелить (Мягкая): базовое ÷3 к ней не применяется,
// идёт полный AP; jointArmour (rating) — ГАРАНТИРОВАННЫЙ МИНИМУМ AP при
// попадании в Сочленение/Шею (после обычного ÷3, Math.max — никогда не хуже
// расчётного значения, только поднимает низкое); blocksPrimitiveDouble —
// Примитивное оружие атакующего не удваивает AP этой брони;
// noApVsSubtype/doubleApVsSubtype/apBonusVsSubtype —
// та же тройка, что noApVsType/doubleApVsType/apBonusVsType выше, но по
// подвиду урона (DAMAGE_SUBTYPES) вместо широкого типа — на уровень точнее,
// читает combat/damage.mjs через system.absorption.vsSubtype (wdbc-q0q8).
// conductive/flak переведены на них 12.09.2026 — книжная сверка (core.json,
// стр. 226-227) дала дословную цитату: «Она не дает AP от E(El) урона»
// (Conductive) и «Удваивает AP против X(Fr) урона» (Flak) — оба уже в
// оригинале говорят про подвид, не про весь широкий тип, открытый вопрос
// закрыт не предположением, а текстом книги.
// runesOfProtection — на каждое попадание извне
// автоматический тест W+0+(бPR×5) (как Активный Щит — исход всегда ≥0, выбор
// «пробовать» не бывает «нет»), +(бPR+Успехи+4) AP при успехе / +бPR при
// провале, добавляется к armorAP этой локации ДО Копья/Пробития
// (_rollRunesOfProtection, module/combat/damage.mjs). Свойство без auto —
// только напоминание (desc/label на листе), как у большинства WEAPON_PROPERTIES.
export const ARMOR_PROPERTIES = {
  blinders:   { label: "Blinders / Шоры",        desc: "Шлем. Уменьшает угол обзора до X°." },
  cloak:      { label: "Cloak / Плащ",            desc: "Не защищает с фронта 90°, кроме особых позиций.", auto: { frontArcNoProtect: true } },
  conductive: { label: "Conductive / Проводящая", desc: "Не даёт AP от E(El) урона.", auto: { noApVsSubtype: "electrical" } },
  flak:       { label: "Flak / Флак",             desc: "Удваивает AP против X(Fr) урона, кроме прямых попаданий.", auto: { doubleApVsSubtype: "fragmentation" } },
  // Вулканизированный Плащ (wdbc-q0q8, стр. 230): «Утраивает AP против E(El)
  // урона» — единственный известный предмет с ×3 (не ×2, как Flak), поэтому
  // свой auto-ключ tripleApVsSubtype, а не переиспользование doubleApVsSubtype.
  vulcanized: { label: "Vulcanized / Вулканизированная", desc: "Утраивает AP против E(El) урона.", auto: { tripleApVsSubtype: "electrical" } },
  // Броня Огненного Дракона (wdbc-q0q8, aeldari.json): «Их AP работает против
  // урона от Огня и удваивается против E(Fl) урона» — НЕ про обычный конвейер
  // попадания (там AP брони и так всегда действует против любого типа урона,
  // добавлять нечего), а про исключение из «Горение игнорирует броню целиком»
  // (combat/condition-ticks.mjs, стр. «Раны и Урон» — тик Горения бьёт
  // applyWoundLoss напрямую, минуя весь конвейер урона). auto здесь НЕ
  // читается aggregateArmorAuto (это не про попадание) — condition-ticks.mjs
  // сканирует resolveArmorProps сам, берёт AP ТЕЛА именно этого предмета
  // (не суммарное AP актора — «их AP», не общее), удваивает.
  fireproof:  { label: "Fireproof / Огнеупорная", desc: "Собственное AP тела (удвоенное) применяется против урона от тика Горения, который иначе полностью игнорирует броню.", auto: { apVsBurningBody: true } },
  // Панцирь Темпестус (wdbc-q0q8, стр. 229): «встроенный нижний слой флак-
  // пластин... AP 8 против X(Fr) урона». Число ФИКСИРОВАНО книгой (не выбор
  // игрока), но механизм те же propRatings, что у Protective/Gorget — не
  // добавляем отдельного «фиксированного» auto-ключа ради одного предмета.
  flakLining: { label: "Flak Lining / Флак-подложка", desc: "+X AP против X(Fr) урона (скрытый слой флак-пластин).", rating: true, auto: { apBonusVsSubtype: "fragmentation" } },
  // Панцирь Темпестус (wdbc-aq4c, стр. 229): второе число ТОЙ ЖЕ фразы книги,
  // что уже дала flakLining выше («...AP 4 на сочленениях и AP 8 против X(Fr)
  // урона») — тот же встроенный слой флак-подложки, но другая семантика и
  // другое число: не бонус против типа/подвида урона, а ГАРАНТИРОВАННЫЙ
  // МИНИМУМ AP на попадании в Сочленение/Шею (стр. 34: обычно ÷3 от AP
  // локации, округление вниз). Свой rating-ключ, а не переиспользование
  // flakLining — числа разные (4 и 8), одним полем их не выразить.
  jointLining: { label: "Joint Lining / Флак-подложка сочленений", desc: "Гарантирует минимум X AP при попадании в Сочленение/Шею (не хуже обычного деления AP локации на 3).", rating: true, auto: { jointArmour: true } },
  // rating: X — порог 1d10 (см. desc), на X+ случайное попадание в голову
  // переносится в Торс. Хранится в system.propRatings.gorget (armor.mjs) —
  // тот же свободный реестр, что и у Protective. Само использование в бою —
  // кнопка на карточке атаки (combat/attack.mjs::gorget/combat/attack-card.mjs,
  // wdbc-8b5).
  gorget:     { label: "Gorget / Горжет",          desc: "Защищает шею. При случайном (не Избирательном) попадании в голову можно бросить 1d10, и на X+ перенести попадание в Торс.", rating: true, auto: { gorget: true } },
  // «Нельзя носить 2 жёстких на одной части» — валидация НЕ через auto (это
  // не про попадание, это про экипировку), а в sheets/tabs/gear.mjs::equipItem
  // (_conflictingHardArmor), wdbc-8b5. «Сон/отдых не снимает последний
  // уровень Усталости» — не автоматизировано (нет общей точки входа «отдых» —
  // Усталость снимается вручную).
  hard:       { label: "Hard / Жёсткая",          desc: "Нельзя снимать, не оставляя Усталость. Нельзя носить 2 жёстких на одной части." },
  heavy:      { label: "Heavy / Тяжёлая",         desc: "−10 к Stealth. Нельзя плавать.", auto: { skillMod: { stealth: -10 } } },
  open:       { label: "Open / Открытый",          desc: "Шлем. Нет визора. Избирательные атаки в лицо игнорируют AP.", auto: { noApEyeCalled: true } },
  primitive:  { label: "Primitive / Примитивная", desc: "Не получает бонус AP от примитивного оружия.", auto: { blocksPrimitiveDouble: true } },
  // rating: X — +X AP против урона от среды (DAMAGE_TYPES.chemical уже есть в
  // системе — читается как noApVsType/vsTypeBonus-подобная надбавка ниже, но
  // ЗНАКОМ наоборот: не «−AP», а «+X AP» этому конкретному типу, поэтому свой
  // отдельный auto-ключ propertyApBonusVsType, не noApVsType/doubleApVsType).
  protective: { label: "Protective / Защитная",   desc: "+X AP против урона от среды (химия/радиация/осколки — DAMAGE_TYPES.chemical).", rating: true, auto: { apBonusVsType: "chemical" } },
  rods:       { label: "Rods / Стержни",           desc: "Не даёт AP против стрелковых атак и Избирательных попаданий в сочленения.", auto: { noApRanged: true, noApJointCalled: true } },
  // «Полный комплект» (все 6 локаций закрыты небронированной сквозной дырой)
  // даёт полный иммунитет к химическому урону по коже, пока не пробита ни одна
  // из закрывающих частей (стр. 228). Актор-уровневый флаг, не per-loc AP —
  // см. rules/character.mjs::sealedFullSuit, combat/damage.mjs.
  sealed:     { label: "Sealed / Закрытая",        desc: "Полный комплект даёт иммунитет к химическому урону, действующему на кожу (DAMAGE_TYPES.chemical). Теряется, как только пробита любая закрывающая часть." },
  stealthed:  { label: "Stealthed / Скрытная",    desc: "+10 к Stealth. Скрывает от тепловизора.", auto: { skillMod: { stealth: 10 } } },
  // Проверено по первоисточнику (wdbc-8b5, 01.09.2026): в книге у Undersuit
  // НЕТ явного механического правила (ни «нельзя надеть два не-Undersuit», ни
  // ограничения по слоям) — только флейвор «можно незаметно носить под другой
  // бронёй». Оставлено без auto сознательно, не как пробел.
  undersuit:  { label: "Undersuit / Подкладка",   desc: "Носится под другой бронёй." },
  soft:       { label: "Soft / Мягкая",           desc: "Нет AP от I(Cr) урона. Нет Сочленений.", auto: { noApVsSubtype: "crushing", noJointReduction: true } },
  void:       { label: "Void / Пустотная",         desc: "Защита от вакуума, жара, газов, радиации. 6 часов воздуха." },
  // ── Эльдарские (Азуриане) ──
  // rating: текст Пути/группы (напр. «Варп-Пауки»), как у оружейного aspect —
  // хранится в system.propRatings.aspect (та же строка, что и у Gorget/
  // Protective, но текстом, не числом). Штраф −20 на ВСЕ тесты, пока не
  // соответствует Пути — sheets/roll-window/sources.mjs::armorAspectMods
  // (wdbc-8b5/wdbc-28ld), тот же общий диалог Навыка/Характеристики
  // (_showSkillRollDialog), что уже даёт Heavy/Stealthed. Матчинг текста
  // рейтинга с AZURIANE_PATHS — constants/aeldari-paths.mjs::findAspectPathKey.
  aspect:     { label: "Aspect / Аспект",          desc: "Броня аспекта. Без соответствующего Пути — штраф −20 на все тесты, пока носишь броню. Не-Асуриане/Иннари: модификация R3 убирает штраф.", rating: true, ratingText: true },
  // «+бPR×5 на тесты против 9 состояний» убрано (30/31.08.2026): в
  // первоисточнике (aeldari.json, рядом с Wraithbone Regeneration) этой
  // фразы нет — только тест на AP-бонус и «считается чародейским силовым
  // щитом» для эффектов/обхода. Была ошибочно добавлена в описание раньше.
  runesOfProtection: {
    label: "Runes of Protection / Защитные Руны",
    desc: "При попадании извне (не от урона эффектов вроде отравления; исключение — Выжигание Души) носитель может пройти тест W+0+(бPR×5): успех → +(бPR+Успехи+4) AP, провал → +бPR AP. Считается чародейским силовым щитом в расчёте эффектов и способов его обхода, не мешает работать другим силовым щитам.",
    auto: { runesOfProtection: true }
  },
  // wdbc-8b5, 01.09.2026: «не теряет Sealed/Void при пробитии, пока носит
  // псайкер» — реализовано (rules/void-air.mjs::wraithboneRegenIgnoresBreach,
  // читается и Sealed'ом в rules/character.mjs). «Восстанавливает AP раз в
  // 3 раунда рядом с Певцом Кости» — НЕ реализовано: требует и geometry
  // (радиус 30м — инфраструктура токен-дистанций есть, wdbc-void-shields), и
  // throttle «раз в 3 раунда» (примитив есть, wdbc-f4jt), но также понятия
  // «утраченный AP брони, который можно восстановить», которого в системе
  // сейчас в общем виде НЕТ (armorCorrosion — только Corrosive, не общий урон
  // по AP; после-боевая деградация из history.zones — ручная запись ГМа, не
  // хранимый «текущий недостающий AP»). Нужно архитектурное решение, что
  // именно «восстанавливает» это свойство, прежде чем кодить.
  wraithboneRegen: { label: "Wraithbone Regeneration / Регенерация Психокости", desc: "В руках псайкера броня самовосстанавливается; не теряет Sealed/Void при пробитии. Рядом с Певцом Кости (Следующий+) восстанавливает AP раз в 3 раунда." },
  special:    { label: "Special / Особое",         desc: "Особые правила — см. описание предмета." }
};

// ── Снаряжение и Инструменты ────────────────────────────────────────────────

// Категории снаряжения (папки компендиума «Снаряжение» + группировка на листе).
export const GEAR_CATEGORIES = {
  rig:      "Разгрузка",
  mobility: "Мобильность",
  head:     "Головное",
  misc:     "Разное",
  mystic:   "Мистическое"
};

// Категории инструментов (папки компендиума «Инструменты»).
export const TOOL_CATEGORIES = {
  general:    "Общие",
  kits:       "Наборы инструментов",
  stationary: "Стационарное",
  consumable: "Расходники",
  mystic:     "Мистическое"
};

// Удобство разгрузки — влияет на Quick Draw и перемещение при снятии/укладке.
export const RIG_COMFORT = {
  normal:      "Удобная",
  awkward:     "Неудобная",       // не даёт пользоваться Quick Draw
  veryAwkward: "Очень неудобная"  // + нельзя перемещаться в Ход снятия/укладки
};

// Стандартные размеры слотов/предметов на разгрузке (Ш×В в «клетках»).
export const RIG_SLOT_SIZES = {
  "1x1": "1×1 — граната, 2 магазина, увелич./дуплюс/барабан",
  "2x1": "2×1 — нож, пистолет, компакт-винтовка, бомба, магазин тяж.",
  "3x1": "3×1 — карабин, гладиус, булава, топор, ракета, аптечка, набор инстр.",
  "4x1": "4×1 — винтовка, одноручное рукопашное",
  "5x1": "5×1 — двуручное рукопашное, длинная винтовка",
  "5x2": "5×2 — тяжёлое оружие",
  "3x3": "3×3 — щит",
  "4x3": "4×3 — прыжковый ранец, рюкзак, вокс-кастер",
  "5x3": "5×3 — ранец с боеприпасами"
};

// ── Химия ─────────────────────────────────────────────────────────────────────

export const DRUG_CATEGORIES = {
  medicine: "Медицина",
  narcotic: "Наркотики",
  poison:   "Яды",
  elixir:   "Эликсиры"
};

export const DRUG_DELIVERY = {
  injection:   "Инъекция",
  gas:         "Газ/Аэрозоль",
  liquid:      "Жидкость",
  smoke:       "Курение",
  patch:       "Припарка",
  pill:        "Таблетка",
  food:        "Еда (яд)",
  wound:       "Рана (яд)",
  contact:     "Контакт (яд)",
  gas_contact: "Газ-Контакт (яд)",
  gas_eye:     "Газ-Глаза (яд)"
};

export const DRUG_CHAR_KEYS = {
  ws:  "WS",
  bs:  "BS",
  s:   "S",
  t:   "T",
  ag:  "Ag",
  int: "Int",
  per: "Per",
  wp:  "WP",
  fel: "Fel"
};

