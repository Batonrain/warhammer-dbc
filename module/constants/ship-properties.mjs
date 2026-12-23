// ─────────────────────────────────────────────────────────────────────────────
//  РЕЕСТР СВОЙСТВ УЗЛОВ КОРАБЛЯ (Aspects). Аналог свойств оружия персонажей.
//  Каждое свойство: { key, label, en, rating, rating2, cat, desc, auto }
//    rating  : true → принимает рейтинг (X)
//    rating2 : true → принимает второй рейтинг (X/Y)
//    cat     : "char" | "weapon" | "crew" | "hull" | "misc"
//    auto    : директивы автоматизации (читаются в _prepareShipData):
//       charKey + per : chars[charKey] += per × rating
//       powerGenPer   : выработка энергии += per × rating
//       hiPer         : макс. Прочности корпуса += per × rating
//       moralePer     : макс. Морали += per × rating
//       crewPer       : макс. Населения += per × rating
//       aimer: true   : бонус BS орудия = rating (на узле-орудии — только ему,
//                       на прочем узле — всем орудиям корабля)
//       repairMod     : штраф к Tech-Use при ремонте (информативно)
//
//  Боевые директивы (читаются в module/combat/ship-attack.mjs::
//  aggregateShipAttackAuto, подключены в ship-sheet.mjs::_resolveShipAttack —
//  не в prepareShipDerived выше, это разовые модификаторы ОДНОГО выстрела,
//  не характеристика корабля):
//       havocBonus: true          : +rating к результату крита (getShipCrit)
//       terminalPenetration: true : кубики урона ≤ rating перебрасываются один раз
//       volkiteDouble: true       : попадания, прошедшие щиты, удваиваются
//       lifetakerPer: true        : урон CP цели за непоглощённое попадание (wdbc-qhwb)
//
//  Ship-wide директивы (читаются в module/rules/ship.mjs::prepareShipDerived,
//  накапливаются со ВСЕХ узлов + Корпуса, как armored/fast — не про один
//  выстрел, а про весь корабль целиком, wdbc-qhwb):
//       ramDicePer: true       : rating — формула кубика (ratingDice), суммируется
//                                в derived.ramDice[], читает _resolveRam
//       devastatingPer: true   : derived.devastatingByType[rating2] += rating
//       orbitalStrikePer: true : derived.orbitalStrike += rating
//
//  ratingDice/ratingOptions/rating2Options — типы поля рейтинга чипа свойства
//  (templates/item/parts/component.hbs и ship-hull.hbs): ratingDice — текстовое
//  поле-формула («1d10», как у weapon.hbs); ratingOptions/rating2Options —
//  чекбокс-группа/select из перечисленных {value,label}, а не число.
// ─────────────────────────────────────────────────────────────────────────────

// Типы узлов-оружия (совпадает с WTYPE_LABELS в ship-sheet.mjs) — переиспользуется
// как rating2Options у devastating/effectiveDistance (Y — тип узла-оружия).
export const WTYPE_OPTIONS = [
  { value: "macrobattery", label: "Макробатарея" },
  { value: "lance",        label: "Лэнс" },
  { value: "nova",         label: "Нова-орудие" },
  { value: "torpedo",      label: "Торпеды" },
  { value: "bay",          label: "Ангар" }
];

export const SHIP_PROPERTIES = {
  aimer:           { key:"aimer", label:"Целеуказатель", en:"Aimer (X)", rating:true, cat:"weapon",
                     desc:"Тесты BS из лэнсов/нова-орудий/макробатарей получают +X. На узле-орудии — только из него.", auto:{ aimer:true } },
  archeotech:      { key:"archeotech", label:"Археотех", en:"Archeotech", cat:"misc",
                     desc:"Ремонт силами экипажа: Tech-Use −20 (−10 c FL(Archeotech)). Свойство Archeotech.", auto:{ repairMod:-20 } },
  armored:         { key:"armored", label:"Бронированный", en:"Armored (X)", rating:true, cat:"char",
                     desc:"+X к Броне корабля (иногда только с указанной дуги).", auto:{ charKey:"armour", per:1 } },
  breathingHeat:   { key:"breathingHeat", label:"Дышащий Жаром", en:"Breathing Heat (X)", rating:true, cat:"hull",
                     desc:"Плазменные движки вырабатывают дополнительно +X энергии.", auto:{ powerGenPer:1 } },
  chainReaction:   { key:"chainReaction", label:"Цепная реакция", en:"Chain Reaction (Y)", rating:true, cat:"weapon",
                     desc:"При крите 1–2 от этого орудия критический эффект бьёт по Y узлам." },
  clumsy:          { key:"clumsy", label:"Неповоротливый", en:"Clumsy (X)", rating:true, cat:"char",
                     desc:"−X к Манёвренности корабля.", auto:{ charKey:"manoeuvrability", per:-1 } },
  controlFeatures: { key:"controlFeatures", label:"Особенности управления", en:"Control Features (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Штраф/бонус X к определённым тестам Y на борту корабля." },
  coreArchitecture:{ key:"coreArchitecture", label:"Основа конструкции", en:"Core Architecture", cat:"misc",
                     desc:"Всегда виден при успешной Активной Авгурии — слишком велик для сокрытия." },
  crowded:         { key:"crowded", label:"Толпа", en:"Crowded (X)", rating:true, cat:"crew",
                     desc:"Вмещает больше экипажа: макс. CP +X.", auto:{ crewPer:1 } },
  deadlyRamming:   { key:"deadlyRamming", label:"Смертельный Таран", en:"Deadly Ramming (X)", rating:true, ratingDice:true, cat:"weapon",
                     desc:"Урон при таране +X (X — формула кубика, напр. 1d10).", auto:{ ramDicePer:true } },
  deathFromSky:    { key:"deathFromSky", label:"Смерть с небес", en:"Death From the Sky", cat:"weapon",
                     // В системе нет резолва планетарной бомбардировки вообще — остаётся текстовым правилом (wdbc-qhwb).
                     desc:"Бомбардировочные орудия (макробатарея, только Н/НП/К слоты); орбитальная бомбардировка усилена (вручную)." },
  devastating:     { key:"devastating", label:"Разрушительное", en:"Devastating (X; Y)", rating:true, rating2:true, rating2Options:WTYPE_OPTIONS, cat:"weapon",
                     desc:"Все атаки узлов типа Y получают +X к урону.", auto:{ devastatingPer:true } },
  dreadnought:     { key:"dreadnought", label:"Дредноут", en:"Dreadnought", cat:"hull",
                     desc:"Колоссальный корпус: нет потерь CM/CP от пробоин до HI 100; Internal Defense (+20); нельзя «Проложить курс»/«Манёвр уклонения»." },
  easyToRepair:    { key:"easyToRepair", label:"Лёгкий в починке", en:"Easy to Repair (X)", rating:true, cat:"hull",
                     desc:"Длительный ремонт восстанавливает доп. +X Прочности корпуса при успехе." , auto:{ repairHiPer:1 } },
  effectiveDistance:{ key:"effectiveDistance", label:"Эффективная дистанция", en:"Effective Distance (X; Y)", rating:true, rating2:true, rating2Options:WTYPE_OPTIONS, cat:"weapon",
                     desc:"Изменяет макс. эфф. дистанцию узлов типа Y на X. Дальность в диалоге стрельбы выбирается вручную (не измеряется числом) — это только информативная пометка, не автобонус." },
  enduringSpirit:  { key:"enduringSpirit", label:"Стойкий Дух", en:"Enduring Spirit (X)", rating:true, cat:"crew",
                     desc:"Снижает все потери CM на X (мин. 1)." , auto:{ cmLossPer:-1 } },
  energyOnShields: { key:"energyOnShields", label:"Энергию на щиты", en:"Energy on Shields", cat:"misc",
                     desc:"1/СР тест Tech-Use −10 → удвоить щиты на СХ одного противника (не Длительное действие)." },
  excellentPilots: { key:"excellentPilots", label:"Превосходные пилоты", en:"Excellent Pilots", cat:"misc",
                     desc:"Эскадрилья не получает штрафа за численность менее половины." },
  explosive:       { key:"explosive", label:"Взрывоопасный", en:"Explosive", cat:"misc",
                     desc:"При Повреждении/Уничтожении — 10% взрыв: узел уничтожен, кораблю 2d5 урона HI." },
  external:        { key:"external", label:"Внешний", en:"External", cat:"misc",
                     desc:"Не требует пространства корпуса; уничтожается/повреждается только Критическим Попаданием." },
  fast:            { key:"fast", label:"Быстрый", en:"Fast (X)", rating:true, cat:"char",
                     desc:"+X к Скорости корабля.", auto:{ charKey:"speed", per:1 } },
  fasterThanLight: { key:"fasterThanLight", label:"Быстрее света", en:"Faster Than Light (X)", rating:true, cat:"misc",
                     desc:"Позволяет путешествовать между системами вне Варпа без Варп-двигателя; длительность пути — как при варп-странствии, умноженная на X." },
  flickeringShield:{ key:"flickeringShield", label:"Мерцающий щит", en:"Flickering Shield", cat:"misc",
                     desc:"Когда щит отменяет попадание — 1d10; на 3 и менее щит локально перегружается и не отменяет." },
  fragileCraft:    { key:"fragileCraft", label:"Хрупкое Судно", en:"Fragile Craft", cat:"misc",
                     desc:"+1 к потерям эскадрильи (до её размера) или −5 на тест Обслуживания." },
  fragileEngine:   { key:"fragileEngine", label:"Хрупкий Двигатель", en:"Fragile Engine", cat:"misc",
                     desc:"Криты по двигателям всегда считаются как разрушение (результат 8–10)." },
  fragileHull:     { key:"fragileHull", label:"Хрупкий Корпус", en:"Fragile Hull (X)", rating:true, cat:"hull",
                     desc:"−X из Прочности корпуса.", auto:{ hiPer:-1 } },
  havoc:           { key:"havoc", label:"Опустошительное", en:"Havoc (X)", rating:true, cat:"weapon",
                     desc:"Криты от такой атаки получают +X к критическому результату.", auto:{ havocBonus:true } },
  heretech:        { key:"heretech", label:"Техноересь", en:"Heretech (X)", rating:true, cat:"misc",
                     desc:"Ремонт: Tech-Use −30 (−10 c подходящим FL). Привлекает внимание Адепта.", auto:{ repairMod:-30 } },
  highSpirit:      { key:"highSpirit", label:"Высокая Мораль", en:"High Spirit (X)", rating:true, cat:"crew",
                     desc:"Макс. CM +X.", auto:{ moralePer:1 } },
  hybridShip:      { key:"hybridShip", label:"Корабль-гибрид", en:"Hybrid Ship (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Может ставить узлы типа X, предназначенные для класса Y (выбирать «тяжелейший» вариант)." },
  inbuild:         { key:"inbuild", label:"Предустановленные Узлы", en:"In-build (X, Y/Z)", cat:"misc",
                     desc:"Предустановленные узлы (X), число Y; пространство уже вычтено, требует Z энергии; не демонтируются." },
  inertialess:     { key:"inertialess", label:"Безынерционный", en:"Inertialess", cat:"misc",
                     desc:"Не ограничен в направлении движения и числе поворотов, пока хватает SPD." },
  integral:        { key:"integral", label:"Встроенное", en:"Integral (X)", rating:true, cat:"misc",
                     // X — ссылка на ДРУГОЙ узел; поля-ссылки на предмет у рейтингов свойств нет — остаётся текстовым примечанием (wdbc-qhwb).
                     desc:"Нельзя стать целью критического попадания; уничтожение узла X отключает и это улучшение (следите вручную)." },
  internalDefense: { key:"internalDefense", label:"Внутренняя Оборона", en:"Internal Defense (X)", rating:true, cat:"crew",
                     desc:"Защита от Абордажа и «Ударил-отступил» +X." , auto:{ boardingDefPer:1 } },
  lifetaker:       { key:"lifetaker", label:"Забирающее жизни", en:"Lifetaker (X)", rating:true, cat:"weapon",
                     desc:"При непоглощённом попадании макроорудиями призрачного света — урон CP X (за каждое попадание залпа).", auto:{ lifetakerPer:true } },
  limited:         { key:"limited", label:"Ограниченный", en:"Limited (X)", rating:true, cat:"misc",
                     desc:"Определённые узлы/улучшения установить нельзя или они не действуют." },
  locationReq:     { key:"locationReq", label:"Требования к расположению", en:"Location Requirements (X)", rating:true,
                     ratingOptions:[
                       { value:"prow",   label:"Н (нос)" },
                       { value:"dorsal", label:"НП (надпалуба)" },
                       { value:"star",   label:"ПБ (правый борт)" },
                       { value:"port",   label:"ЛБ (левый борт)" },
                       { value:"keel",   label:"К (киль)" }
                     ], cat:"weapon",
                     desc:"Требования к слоту Орудийной оснащённости для установки (допустимые дуги)." },
  lowSpirit:       { key:"lowSpirit", label:"Низкая Мораль", en:"Low Spirit (X)", rating:true, cat:"crew",
                     desc:"Макс. CM −X.", auto:{ moralePer:-1 } },
  maneuverable:    { key:"maneuverable", label:"Манёвренный", en:"Maneuverable (X)", rating:true, cat:"char",
                     desc:"+X к Манёвренности корабля.", auto:{ charKey:"manoeuvrability", per:1 } },
  multipurpose:    { key:"multipurpose", label:"Многоцелевой Корабль", en:"Multipurpose Craft (X; Y, Z)", rating:true, cat:"misc",
                     desc:"Основное назначение X (Рейтинг Судна); может работать как Y с Рейтингом Z." },
  orbitalStrike:   { key:"orbitalStrike", label:"Орбитальный Удар", en:"Orbital Strike (X)", rating:true, cat:"weapon",
                     desc:"Тесты BS по целям на поверхности планеты +X.", auto:{ orbitalStrikePer:true } },
  paucity:         { key:"paucity", label:"Малочисленность", en:"Paucity (X)", rating:true, cat:"crew",
                     desc:"Макс. CP −X.", auto:{ crewPer:-1 } },
  penetrating:     { key:"penetrating", label:"Пробивное", en:"Penetrating (X)", rating:true,
                     ratingOptions:[
                       { value:"armour",      label:"Броню" },
                       { value:"voidShields", label:"Пуст. щиты" },
                       // Голополей как защиты корабля в системе нет — остаётся текстовым примечанием.
                       { value:"holofields",  label:"Голополя (вручную)" }
                     ], cat:"weapon",
                     desc:"Игнорирует определённые защиты X (голополя, броню, щиты). Пробивание голополей учитывайте вручную." },
  repairDeck:      { key:"repairDeck", label:"Ремонтная палуба", en:"Repair Deck", cat:"misc",
                     desc:"После боя с потерями авиации: тест Tech-Use −10, за каждый успех восстановить 2 аппарата." },
  repulsionEffect: { key:"repulsionEffect", label:"Эффект Отталкивания", en:"Repulsion Effect", cat:"misc",
                     desc:"Нет штрафов за манёвры в туманностях/кольцах/облаках из мелких частиц." },
  robustCraft:     { key:"robustCraft", label:"Крепкое Судно", en:"Robust Craft", cat:"misc",
                     desc:"−1 к потерям эскадрильи (мин. 0) или +5 на тест Обслуживания." },
  robustDesign:    { key:"robustDesign", label:"Надёжная конструкция", en:"Robust Design (X)", rating:true, cat:"misc",
                     desc:"При повреждении/разгерметизации/крите — 1d10; при X и выше эффект игнорируется." },
  ruggedHull:      { key:"ruggedHull", label:"Крепкий Корпус", en:"Rugged Hull (X)", rating:true, cat:"hull",
                     desc:"+X к Прочности корпуса.", auto:{ hiPer:1 } },
  sacred:          { key:"sacred", label:"Освящённый", en:"Sacred (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Получая DP, сокращает их число на X до минимума Y." , auto:{ dpReducePer:1, dpFloor:true } },
  scentInWarp:     { key:"scentInWarp", label:"Запах в Варпе", en:"Scent in Warp (X)", rating:true, cat:"misc",
                     desc:"±X при бросках по таблице Столкновений в варпе." },
  sensitive:       { key:"sensitive", label:"Чуткий", en:"Sensitive (X)", rating:true, cat:"char",
                     desc:"+X к Обнаружению корабля.", auto:{ charKey:"detection", per:1 } },
  shootingOnMove:  { key:"shootingOnMove", label:"Стрельба на ходу", en:"Shooting On The Move", cat:"misc",
                     desc:"Можно прервать Манёвр, совершить Атаку и завершить Манёвр." },
  slowReload:      { key:"slowReload", label:"Медленная Перезарядка", en:"Slow Reload", cat:"weapon",
                     desc:"Не может стрелять на следующий СХ после атаки." },
  slowed:          { key:"slowed", label:"Медлительный", en:"Slowed (X)", rating:true, cat:"char",
                     desc:"−X из Скорости корабля.", auto:{ charKey:"speed", per:-1 } },
  temperedFlesh:   { key:"temperedFlesh", label:"Закалённая Плоть", en:"Tempered Flesh (X)", rating:true, cat:"crew",
                     desc:"Снижает все потери CP на X (мин. 1)." , auto:{ cpLossPer:-1 } },
  terminalPenetration:{ key:"terminalPenetration", label:"Глубокое Пробитие", en:"Terminal Penetration (X)", rating:true, cat:"weapon",
                     desc:"При броске на урон перебрасывайте результат ≤ X (повторный бросок окончателен).", auto:{ terminalPenetration:true } },
  travelSupplies:  { key:"travelSupplies", label:"Запасы путешествия", en:"Travel Supplies (X)", rating:true, cat:"misc",
                     desc:"Максимум запасов хватает на X месяцев (базово 6).", auto:{ suppliesMonths:true } },
  unseeing:        { key:"unseeing", label:"Незрячий", en:"Unseeing (X)", rating:true, cat:"char",
                     desc:"−X из Обнаружения корабля.", auto:{ charKey:"detection", per:-1 } },
  vapourisation:   { key:"vapourisation", label:"Испарение", en:"Vapourisation", cat:"weapon",
                     desc:"При крите 1–2 от этого узла эффект влияет на два узла вместо одного." },
  viciousDesign:   { key:"viciousDesign", label:"Порочная Конструкция", en:"Vicious Design (X)", rating:true, cat:"misc",
                     desc:"Получая DP, корабль получает дополнительно +X DP." , auto:{ dpExtraPer:1 } },
  voidShadow:      { key:"voidShadow", label:"Пустотная Тень", en:"Void Shadow (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Манёвр «Тихий ход» +X; авгуры против корабля на тихом ходу −Y." , auto:{ silentRunPer:1, augurVsPer:1 } },
  volkite:         { key:"volkite", label:"Волкитное", en:"Volkite", cat:"weapon",
                     desc:"Количество попаданий, прошедших пустотные щиты, удваивается.", auto:{ volkiteDouble:true } },
  warpLuring:      { key:"warpLuring", label:"Приманивающий Варп", en:"Warp Luring (X)", rating:true, cat:"misc",
                     desc:"Как часто (в днях) требуется бросок по таблице Столкновений в варпе." },
  warpSpeed:       { key:"warpSpeed", label:"Варп-скорость", en:"Warp Speed (X)", rating:true, cat:"misc",
                     desc:"Модификатор Актуального времени варп-путешествия." },
  weakArmor:       { key:"weakArmor", label:"Ослабленная Броня", en:"Weak Armor (X)", rating:true, cat:"char",
                     desc:"−X из Брони корабля.", auto:{ charKey:"armour", per:-1 } },
  weakFlesh:       { key:"weakFlesh", label:"Слабая Плоть", en:"Weak Flesh (X)", rating:true, cat:"crew",
                     desc:"Увеличивает все потери CP на X." , auto:{ cpLossPer:1 } },
  weakSpirit:      { key:"weakSpirit", label:"Слабый Дух", en:"Weak Spirit (X)", rating:true, cat:"crew",
                     desc:"Увеличивает все потери CM на X." , auto:{ cmLossPer:1 } },
  xenotech:        { key:"xenotech", label:"Ксенотех", en:"Xenotech", cat:"misc",
                     desc:"Ремонт: Tech-Use −30 (−10 c FL подходящей ксенорасы; 0 у её представителя). Привлекает Ордо Ксенос.", auto:{ repairMod:-30 } }
};

export const SHIP_PROPERTIES_LIST = Object.values(SHIP_PROPERTIES);
