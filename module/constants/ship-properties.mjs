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
//       grants        : [{key,rating}] — Свойство даёт другие Свойства (Дредноут → Internal Defense)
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
// как rating2Options у devastating (Y — тип узла-оружия).
export const WTYPE_OPTIONS = [
  { value: "macrobattery", label: "Макробатарея" },
  { value: "lance",        label: "Лэнс" },
  { value: "nova",         label: "Нова-орудие" },
  { value: "torpedo",      label: "Торпеды" },
  { value: "bay",          label: "Ангар" }
];

export const SHIP_PROPERTIES = {
  aimer:           { key:"aimer", label:"Целеуказатель", en:"Aimer (±X)", rating:true, cat:"weapon",
                     desc:"Тесты BS из лэнсов, нова-орудий, макробатарей и торпедных аппаратов (у торпед — при подходе залпа) ±X; уточнение после «;» — где действует. На узле-орудии — только из него.", auto:{ aimer:true } },
  archeotech:      { key:"archeotech", label:"Археотех", en:"Archeotech", cat:"misc",
                     desc:"Срочный и Длительный ремонт узла: Tech-Use −20 (−10 с Forbidden Lore (Archeotech)). Можно не чинить при Длительном ремонте — 1d5 урона CM.", auto:{ repairMod:-20 } },
  armored:         { key:"armored", label:"Бронированный", en:"Armored (±X)", rating:true, cat:"char",
                     desc:"±X к Броне корабля, иногда только с указанной дуги (Weak Armor — теперь Armored (−X)).", auto:{ charKey:"armour", per:1 } },
  breathingHeat:   { key:"breathingHeat", label:"Дышащий Жаром", en:"Breathing Heat (±X)", rating:true, cat:"hull",
                     desc:"Плазменные движки вырабатывают ±X энергии к P.Gen.", auto:{ powerGenPer:1 } },
  chainReaction:   { key:"chainReaction", label:"Цепная реакция", en:"Chain Reaction (Y)", rating:true, cat:"weapon",
                     desc:"При крите 1–2 от этого орудия критический эффект бьёт по Y узлам. Каждый следующий источник добавляет к Y только 1: (2) и (2) дают (3)." },
  controlFeatures: { key:"controlFeatures", label:"Особенности управления", en:"Control Features (±X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Штраф/бонус X к определённым тестам Y на борту корабля." },
  coreArchitecture:{ key:"coreArchitecture", label:"Основа конструкции", en:"Core Architecture", cat:"misc",
                     desc:"Всегда виден при успешной Активной Авгурии — слишком велик для сокрытия." },
  crowded:         { key:"crowded", label:"Толпа", en:"Crowded (±X)", rating:true, cat:"crew",
                     desc:"Макс. CP ±X (Paucity — теперь Crowded (−X)).", auto:{ crewPer:1 } },
  deadlyRamming:   { key:"deadlyRamming", label:"Смертельный Таран", en:"Deadly Ramming (X)", rating:true, ratingDice:true, cat:"weapon",
                     desc:"Урон при таране +X (X — формула кубика, напр. 1d10).", auto:{ ramDicePer:true } },
  deathFromSky:    { key:"deathFromSky", label:"Смерть с небес", en:"Death From the Sky", cat:"weapon",
                     // В системе нет резолва планетарной бомбардировки вообще — остаётся текстовым правилом (wdbc-qhwb).
                     desc:"Бомбардировочное орудие — макробатарея, только слоты Н/НП/К. На орбите персонажам на борту +20 к Intimidate против планетарных. В Орбитальной бомбардировке — вдвое больший участок, +20 повреждения крупным целям, +10 к урону персонажам и технике (вручную)." },
  devastating:     { key:"devastating", label:"Разрушительное", en:"Devastating (X; Y)", rating:true, rating2:true, rating2Options:WTYPE_OPTIONS, cat:"weapon",
                     desc:"Все атаки узлов типа Y получают +X к урону.", auto:{ devastatingPer:true } },
  dreadnought:     { key:"dreadnought", label:"Дредноут", en:"Dreadnought", cat:"hull",
                     desc:"Нет урона CM и CP от повреждений корпуса, пока HI не ниже 100; Internal Defense (+20). Нельзя: Проложить новый курс, Манёвр уклонения, Полный разворот, Над палубой, Под килём, Боковой сдвиг.",
                     auto:{ grants:[{ key:"internalDefense", rating:20 }] } },
  easyToRepair:    { key:"easyToRepair", label:"Лёгкий в починке", en:"Easy to Repair (X)", rating:true, cat:"hull",
                     desc:"Успешный Длительный ремонт восстанавливает ещё X HI. Банк Успехов постройки меньше на 5% за единицу X (не больше 25%)." , auto:{ repairHiPer:1 } },
  enduringSpirit:  { key:"enduringSpirit", label:"Стойкий Дух", en:"Enduring Spirit (±X)", rating:true, cat:"crew",
                     desc:"+X: потери CM меньше на X (мин. 1); −X: больше на X (Weak Spirit — теперь Enduring Spirit (−X))." , auto:{ cmLossPer:-1 } },
  energyOnShields: { key:"energyOnShields", label:"Энергию на щиты", en:"Energy on Shields", cat:"misc",
                     desc:"Раз за СР, Длительное Действие: Tech-Use −10 → оставшиеся щиты удваиваются (не больше VS×2) до начала своего следующего СХ. Схлопнувшиеся так не поднять." },
  excellentPilots: { key:"excellentPilots", label:"Превосходные пилоты", en:"Excellent Pilots", cat:"misc",
                     desc:"Эскадрилья даёт крылу полный бонус +5, даже когда у неё осталась половина машин и меньше." },
  explosive:       { key:"explosive", label:"Взрывоопасный", en:"Explosive", cat:"misc",
                     desc:"Повреждён или Уничтожен (не Обесточен и не Разгерметизирован) — 10% взрыв: узел уничтожен, кораблю 2d5 урона HI." },
  external:        { key:"external", label:"Внешний", en:"External", cat:"misc",
                     desc:"Не требует пространства корпуса; уничтожается/повреждается только Критическим Попаданием." },
  fast:            { key:"fast", label:"Быстрый", en:"Fast (±X)", rating:true, cat:"char",
                     desc:"±X к Скорости корабля (Slowed — теперь Fast (−X)).", auto:{ charKey:"speed", per:1 } },
  fasterThanLight: { key:"fasterThanLight", label:"Быстрее света", en:"Faster Than Light (X)", rating:true, cat:"misc",
                     desc:"Можно не ставить Варп-двигатель и ходить между системами вне варпа; длительность — как при варп-странствии, умноженная на X." },
  flickeringShield:{ key:"flickeringShield", label:"Мерцающий щит", en:"Flickering Shield", cat:"misc",
                     desc:"Когда щит отменяет попадание — 1d10; на 3 и менее щит локально перегружается и не отменяет." },
  fragileCraft:    { key:"fragileCraft", label:"Хрупкое Судно", en:"Fragile Craft", cat:"misc",
                     desc:"Детальный метод потерь: эскадрилья теряет на 1 малое судно больше (до её размера). Абстрактный: тест Обслуживания −5." },
  fragileEngine:   { key:"fragileEngine", label:"Хрупкий Двигатель", en:"Fragile Engine", cat:"misc",
                     desc:"Криты «Поломка маневровых двигателей» и «Отказ двигателей» — всегда результат 8–10 (повреждение плазменного двигателя сразу считается уничтожением)." },
  havoc:           { key:"havoc", label:"Опустошительное", en:"Havoc (X)", rating:true, cat:"weapon",
                     desc:"Криты от такой атаки получают +X к критическому результату.", auto:{ havocBonus:true } },
  heretech:        { key:"heretech", label:"Техноересь", en:"Heretech (X)", rating:true, cat:"misc",
                     desc:"Срочный и Длительный ремонт узла: Tech-Use −30 (−10 с Forbidden Lore (X)). Можно не чинить при Длительном ремонте — 1d5 урона CM. Привлекает Адептус.", auto:{ repairMod:-30 } },
  highSpirit:      { key:"highSpirit", label:"Высокая Мораль", en:"High Spirit (±X)", rating:true, cat:"crew",
                     desc:"Макс. CM ±X (Low Spirit — теперь High Spirit (−X)).", auto:{ moralePer:1 } },
  hybridShip:      { key:"hybridShip", label:"Корабль-гибрид", en:"Hybrid Ship (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Может ставить узлы типа X для класса Y; из нескольких вариантов берётся самый «тяжёлый»." },
  inbuild:         { key:"inbuild", label:"Предустановленные Узлы", en:"In-build (X, Y/Z)", cat:"misc",
                     desc:"Корабль уже несёт Y узлов X: их пространство вычтено, всем вместе нужно Z энергии (вырабатывающие дают как обычно). Не демонтируются, ограничение «Корпуса» узла не действует." },
  inertialess:     { key:"inertialess", label:"Безынерционный", en:"Inertialess", cat:"misc",
                     desc:"Не ограничен в направлении движения и числе поворотов, пока хватает SPD." },
  integral:        { key:"integral", label:"Встроенное", en:"Integral (X)", rating:true, cat:"misc",
                     // X — ссылка на ДРУГОЙ узел; поля-ссылки на предмет у рейтингов свойств нет — остаётся текстовым примечанием (wdbc-qhwb).
                     desc:"Не может стать целью критического попадания; если узел X повреждён или уничтожен — отключается и это улучшение (следите вручную)." },
  internalDefense: { key:"internalDefense", label:"Внутренняя Оборона", en:"Internal Defense (X)", rating:true, cat:"crew",
                     desc:"Встречные тесты Command при защите от Абордажа и Ударил-отступил +X." , auto:{ boardingDefPer:1 } },
  lifetaker:       { key:"lifetaker", label:"Забирающее жизни", en:"Lifetaker (X)", rating:true, cat:"weapon",
                     desc:"При непоглощённом попадании макроорудиями призрачного света — урон CP X (за каждое попадание залпа).", auto:{ lifetakerPer:true } },
  limited:         { key:"limited", label:"Ограниченный", en:"Limited (X)", rating:true, cat:"misc",
                     desc:"Перечисленные узлы и Свойства нельзя установить или они не действуют; бывает слот с допустимым типом орудия («НП только лэнсы»)." },
  locationReq:     { key:"locationReq", label:"Требования к расположению", en:"Location Requirements (X)", rating:true,
                     ratingOptions:[
                       { value:"prow",   label:"Н (нос)" },
                       { value:"dorsal", label:"НП (надпалуба)" },
                       { value:"star",   label:"ПБ (правый борт)" },
                       { value:"port",   label:"ЛБ (левый борт)" },
                       { value:"keel",   label:"К (киль)" }
                     ], cat:"weapon",
                     desc:"Требования к слоту Орудийной оснащённости для установки (допустимые дуги)." },
  maneuverable:    { key:"maneuverable", label:"Манёвренный", en:"Maneuverable (±X)", rating:true, cat:"char",
                     desc:"±X к Манёвренности корабля (Clumsy — теперь Maneuverable (−X)).", auto:{ charKey:"manoeuvrability", per:1 } },
  multipurpose:    { key:"multipurpose", label:"Многоцелевой Корабль", en:"Multipurpose Craft (X; Y, Z)", rating:true, cat:"misc",
                     desc:"Обычно выполняет задачу X со своим SR; можно отправить как Y — тогда SR Z." },
  orbitalStrike:   { key:"orbitalStrike", label:"Орбитальный Удар", en:"Orbital Strike (X)", rating:true, cat:"weapon",
                     desc:"Тесты BS по целям на поверхности планеты +X.", auto:{ orbitalStrikePer:true } },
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
                     desc:"Каждый критический эффект по узлу — 1d10; X и выше — эффект игнорируется. Уточнение после «;» — против какого эффекта или для какого узла; «весь урон» — от любого." },
  ruggedHull:      { key:"ruggedHull", label:"Крепкий Корпус", en:"Rugged Hull (±X)", rating:true, cat:"hull",
                     desc:"±X к Прочности корпуса (Fragile Hull — теперь Rugged Hull (−X)).", auto:{ hiPer:1 } },
  sacred:          { key:"sacred", label:"Освящённый", en:"Sacred (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Получая DP, сокращает их число на X до минимума Y." , auto:{ dpReducePer:1, dpFloor:true } },
  scentInWarp:     { key:"scentInWarp", label:"Запах в Варпе", en:"Scent in Warp (±X)", rating:true, cat:"misc",
                     desc:"±X к броскам по Таблице Варп-столкновений." },
  sensitive:       { key:"sensitive", label:"Чуткий", en:"Sensitive (±X)", rating:true, cat:"char",
                     desc:"±X к Обнаружению корабля (Unseeing — теперь Sensitive (−X)).", auto:{ charKey:"detection", per:1 } },
  shootingOnMove:  { key:"shootingOnMove", label:"Стрельба на ходу", en:"Shooting On The Move", cat:"misc",
                     desc:"Можно прервать Манёвр, совершить Атаку и завершить Манёвр." },
  slowReload:      { key:"slowReload", label:"Медленная Перезарядка", en:"Slow Reload", cat:"weapon",
                     desc:"Не может стрелять на следующий СХ после атаки." },
  temperedFlesh:   { key:"temperedFlesh", label:"Закалённая Плоть", en:"Tempered Flesh (±X)", rating:true, cat:"crew",
                     desc:"+X: потери CP меньше на X (мин. 1); −X: больше на X (Weak Flesh — теперь Tempered Flesh (−X))." , auto:{ cpLossPer:-1 } },
  terminalPenetration:{ key:"terminalPenetration", label:"Глубокое Пробитие", en:"Terminal Penetration (X)", rating:true, cat:"weapon",
                     desc:"При броске на урон перебрасывайте результат ≤ X (повторный бросок окончателен).", auto:{ terminalPenetration:true } },
  travelSupplies:  { key:"travelSupplies", label:"Запасы путешествия", en:"Travel Supplies (±X)", rating:true, cat:"misc",
                     desc:"Склады вмещают провизии на 6 ± X месяцев.", auto:{ suppliesPer:1 } },
  vapourisation:   { key:"vapourisation", label:"Испарение", en:"Vapourisation", cat:"weapon",
                     desc:"При крите 1–2 эффект бьёт по двум узлам — как Chain Reaction (2), складывается с ним по его правилу." },
  viciousDesign:   { key:"viciousDesign", label:"Порочная Конструкция", en:"Vicious Design (X)", rating:true, cat:"misc",
                     desc:"Получая DP, корабль получает дополнительно +X DP." , auto:{ dpExtraPer:1 } },
  voidShadow:      { key:"voidShadow", label:"Пустотная Тень", en:"Void Shadow (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Манёвр «Тихий ход» +X; авгуры против корабля на тихом ходу −Y." , auto:{ silentRunPer:1, augurVsPer:1 } },
  volkite:         { key:"volkite", label:"Волкитное", en:"Volkite", cat:"weapon",
                     desc:"Количество попаданий, прошедших пустотные щиты, удваивается.", auto:{ volkiteDouble:true } },
  warpLuring:      { key:"warpLuring", label:"Приманивающий Варп", en:"Warp Luring (X)", rating:true, cat:"misc",
                     desc:"Число — раз во сколько дней бросать по Таблице Варп-столкновений; «+/−X» — поправка к обычному сроку (не чаще раза в день); «/X» или «×X» — срок делится или умножается (окр. ▲)." },
  warpSpeed:       { key:"warpSpeed", label:"Варп-скорость", en:"Warp Speed (X)", rating:true, cat:"misc",
                     desc:"Поправка к итоговой Длительности варп-прыжка после таблицы: число — дни; «/X» или «×X» — делится или умножается (окр. ▲)." },
  xenotech:        { key:"xenotech", label:"Ксенотех", en:"Xenotech (X/Y)", rating:true, rating2:true, cat:"misc",
                     desc:"Ремонт узла: Tech-Use −30 (−10 с Forbidden Lore ксенорасы X, без штрафа у её представителя). Y: D — обычные правила; E — другие расы узлом не пользуются. Привлекает Ордо Ксенос.", auto:{ repairMod:-30 } },

  // ── Новые в Книге Пустоты v4 (гл. II), V2-2. Механика там, где в системе есть
  //    что менять; остальное пока правило текстом (плазма, добыча, путешествие,
  //    стрельба вне диалога атаки — своих систем ещё нет).
  advancedShields: { key:"advancedShields", label:"Продвинутые щиты", en:"Advanced Shields (X)", rating:true, cat:"char",
                     desc:"±X к VS корабля. Без работающего узла пустотных щитов не действует.", auto:{ advShieldsPer:1 } },
  barrage:         { key:"barrage", label:"Орудийный шквал", en:"Barrage (X)", rating:true, cat:"weapon",
                     desc:"За каждый Успех теста BS — X попаданий вместо обычного числа (½ — одно за два Успеха), но не больше S узла." },
  cloudDiver:      { key:"cloudDiver", label:"Облачный ныряльщик", en:"Cloud Diver (X)", rating:true, cat:"misc",
                     desc:"+X к тестам сбора Атмосферными сифонами; бури атмосферы не наносят урона при Провале." },
  daBigRedButton:  { key:"daBigRedButton", label:"Бальшая красная кнопка", en:"Da Big Red Button", cat:"misc",
                     desc:"Control Features (+10/Полный вперёд). Если в этом СХ корабль не поворачивает — Fast (+1d5), бросок в начале Манёвра." },
  deepGunRoom:     { key:"deepGunRoom", label:"Глубокие крюйт-камеры", en:"Deep Gun Room (X)", rating:true, cat:"weapon",
                     desc:"Крюйт-камеры вмещают больше: макробатарея +S×X зарядов, торпедный аппарат и нова-орудие +X торпед/боеголовок." },
  effectiveRange:  { key:"effectiveRange", label:"Эффективная дальность", en:"Effective Range (X; Y)", rating:true, rating2:true, cat:"weapon",
                     desc:"По цели дальше X ПЕ урон орудия становится Y." },
  efficientDrive:  { key:"efficientDrive", label:"Экономичный двигатель", en:"Efficient Drive", cat:"hull",
                     desc:"Линейный крейсер, гранд-крейсер и линкор тратят плазму как обычный корабль, а не вдвое больше." },
  extractor:       { key:"extractor", label:"Добытчик", en:"Extractor (X)", rating:true, cat:"misc",
                     desc:"Корабль может вести Добычу ресурса X (гл. VIII, раздел Добыча)." },
  flakScreen:      { key:"flakScreen", label:"Зенитная завеса", en:"Flak Screen (X)", rating:true, cat:"char",
                     desc:"±X к TR корабля (уточнение после «;» — когда действует).", auto:{ charKey:"turretRating", per:1 } },
  fuelHungry:      { key:"fuelHungry", label:"Прожорливый", en:"Fuel Hungry", cat:"hull",
                     desc:"+1 тун плазмы за каждую пройденную VL (и на Перегоне) и за каждый день в варпе." },
  fuelReserve:     { key:"fuelReserve", label:"Запас топлива", en:"Fuel Reserve (X)", rating:true, cat:"hull",
                     desc:"Баки вмещают на X тунов плазмы больше." },
  harvest:         { key:"harvest", label:"Урожай", en:"Harvest (X)", rating:true, cat:"crew",
                     desc:"Каждый месяц X Грузов провизии; пока узел Повреждён, Уничтожен или Обесточен — нет.", auto:{ harvestPer:1 } },
  holoShrouded:    { key:"holoShrouded", label:"Под голополем", en:"Holo-Shrouded", cat:"weapon",
                     desc:"Турели цели не действуют на торпеды и эскадрильи с этим свойством." },
  incendiary:      { key:"incendiary", label:"Воспламеняющее", en:"Incendiary", cat:"weapon",
                     desc:"Каждое Критическое попадание этого орудия — крит «Пожар!»." },
  lc:              { key:"lc", label:"Грузоподъёмность", en:"LC (X; Y)", rating:true, rating2:true, cat:"misc",
                     desc:"LC корабля +X (Y — какой груз помещается в эти места).", auto:{ lcPer:1 } },
  loadzUvBoyz:     { key:"loadzUvBoyz", label:"Пално парней", en:"Loadz uv Boyz", cat:"crew",
                     desc:"Control Features (+10/Command) и Tempered Flesh (+1).", auto:{ grants:[{ key:"temperedFlesh", rating:1 }] } },
  longRange:       { key:"longRange", label:"Дальнобойность", en:"Long Range (X; Y)", rating:true, rating2:true, cat:"weapon",
                     desc:"RNG Орудийных узлов типа Y ±X ПЕ (бывшая Effective Distance). Дальность в диалоге стрельбы выбирается вручную — учитывайте сами." },
  nonLethal:       { key:"nonLethal", label:"Несмертельное", en:"Non-lethal", cat:"weapon",
                     desc:"Никогда не вызывает Критических попаданий и не снижает HI цели; остальные эффекты как обычно." },
  notProppa:       { key:"notProppa", label:"Ни па орчьи", en:"Not Proppa", cat:"misc",
                     desc:"−10 на все тесты, пока корабль идёт Тихим ходом." },
  overreach:       { key:"overreach", label:"Дальний огонь", en:"Overreach", cat:"weapon",
                     desc:"По цели дальше RNG, но не дальше RNG×2, нет штрафа −10." },
  pc:              { key:"pc", label:"Пассажировместимость", en:"PC (X; Y)", rating:true, rating2:true, cat:"misc",
                     desc:"PC корабля +X, места для пассажиров вида Y.", auto:{ pcPer:1 } },
  powerHungry:     { key:"powerHungry", label:"Энергозатратное", en:"Power Hungry (X; Y)", rating:true, rating2:true, cat:"hull",
                     desc:"Узлы типа Y потребляют на X P больше/меньше (дробное — от P узла, скидка окр. ▲, не меньше 1 P); P узла не ниже 1." },
  proficiency:     { key:"proficiency", label:"Компетентность", en:"Proficiency (X)", rating:true, cat:"crew",
                     desc:"±X к CR корабля." },
  radShielded:     { key:"radShielded", label:"Противорадиационная защита", en:"Rad-Shielded", cat:"misc",
                     desc:"Во Всплесках радиации DT не уменьшается вдвое (−5 за лишний источник остаётся); нет Сбоя датчиков, вокс молчит." },
  replacer:        { key:"replacer", label:"Замена", en:"Replacer (X)", rating:true, cat:"misc",
                     desc:"Заменяет узлы типа X: их можно не ставить; повреждение или уничтожение узла X кораблю не мешает." },
  selfSustaining:  { key:"selfSustaining", label:"Самодостаточный", en:"Self-Sustaining", cat:"misc",
                     desc:"Орудие стреляет без боезапаса; двигатель не тратит плазму и не переходит На плазменные пары." },
  specialAmmo:     { key:"specialAmmo", label:"Особые боеприпасы", en:"Special Ammunition (X)", rating:true, cat:"weapon",
                     desc:"Заряжается только боеприпасами X; обычные торпеды и снаряды не встают." },
  surveyor:        { key:"surveyor", label:"Изыскатель", en:"Surveyor (X)", rating:true, cat:"misc",
                     desc:"+X к Разведке недр и к Изучению издалека." },
  tanker:          { key:"tanker", label:"Танкер", en:"Tanker", cat:"hull",
                     desc:"Борт о борт перекачивает другому кораблю 500 тунов плазмы в час (впятеро быстрее)." },
  thrust:          { key:"thrust", label:"Тяга", en:"Thrust (X)", rating:true, cat:"char",
                     desc:"±X к HDW (Крейсерскому Ходу).", auto:{ charKey:"hdw", per:1 } },
  thrustVectoring: { key:"thrustVectoring", label:"Векторизация тяги", en:"Thrust Vectoring (X)", rating:true, cat:"misc",
                     desc:"X раз за бой (без числа — каждый СХ) дополнительный поворот на 45°, не чаще раза за СХ." },
  torpedoz:        { key:"torpedoz", label:"Тарпеды", en:"Torpedoz", cat:"weapon",
                     desc:"Торпеды не кончаются: аппараты заряжены плазменными торпедами, другие — по решению МИ." },
  transmitter:     { key:"transmitter", label:"Трансмиттер", en:"Transmitter", cat:"misc",
                     desc:"Пересылка только что полученного астропатического послания: +30 к психотесту, считанные минуты." },
  unpowered:       { key:"unpowered", label:"Автономное питание", en:"Unpowered", cat:"misc",
                     desc:"Узел никогда не бывает Обесточен." },
  unreliableGunz:  { key:"unreliableGunz", label:"Ненадёжные пушки", en:"Unreliable Gunz", cat:"weapon",
                     desc:"Сила макробатареи случайна: определяется заново перед каждым выстрелом узла." },
  warpReflection:  { key:"warpReflection", label:"Отражение в варпе", en:"Warp Reflection (X)", rating:true, cat:"misc",
                     desc:"Вера узла: Империум и враги Хаоса — Sacred (2/1); Боги Хаоса — Vicious Design (1); тау и идеологии — ничего. +X к подходящему Ритуалу Очищения (Тёмные Боги — и к Осквернению Пустотного Титана)." }
};

export const SHIP_PROPERTIES_LIST = Object.values(SHIP_PROPERTIES);
