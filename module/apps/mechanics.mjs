// module/apps/mechanics.mjs
// ════════════════════════════════════════════════════════════════════════
//  Единый Конструктор — вкладка «МЕХАНИКА» на листе предмета. Заменяет
//  собой три ранее раздельных места (кнопка «🧙 Конструктор» на вкладке
//  «Эффекты», вкладку «Выдачи», вкладку «Скрипты») одним списком групп:
//  без кода, дроплистами + драг-н-дропом настраивается ВСЁ, что предмет
//  делает при получении актором — характеристики, Черты/Таланты/Навыки, а
//  для нестандартных случаев — свободный код (kind:"script", тот же
//  исполнитель, что и раньше, см. item-script.mjs).
//
//  Хранение: flags.warhammer-dbc.mechanics — массив ГРУПП:
//    { id, operator: "AND"|"OR", entries: [ЗАПИСЬ, ...] }
//  «И»-группа применяет ВСЕ свои записи; «ИЛИ»-группа при получении
//  предмета показывает диалог выбора, и применяется только ОДНА запись.
//
//  Виды записи (entry.kind):
//    corruption: { op:"add"|"subtract", corruptionValue,
//                  corruptionCap?, corruptionIfBelow?, corruptionElse? }
//      Необязательные поля (rules/corruption-entry.mjs): «не выше N»
//      (corruptionCap — Одержимый: +3d5, но не выше Cor 90) и «если Порчи
//      меньше N» (corruptionIfBelow; при Порче ≥ N бросается corruptionElse,
//      пусто — ничего). Пусто — прежнее поведение.
//      → ОДНОРАЗОВАЯ ПЕРМАНЕНТНАЯ правка system.corruption.value (хранимое
//      состояние, не производное — как .advance/.supernatural у
//      характеристик, ActiveEffect тут не подходит). corruptionValue —
//      строка-формула: обычное число ("5") ИЛИ бросок XdY ("2d10"), Roll
//      разбирает оба варианта одинаково; результат броска идёт в чат для
//      прозрачности. Откат при снятии предмета — через тот же
//      flags.warhammer-dbc.poolApplied={pool,amount}, что раньше писали
//      скрипт-шаблоны «± Очки пула» (см. Hooks.on("deleteItem",...) в
//      warhammer-dbc.mjs — общий, ничего нового туда добавлять не пришлось).
//    characteristic: { charKey, field:"total"|"bonus",
//                       op:"add"|"subtract"|"multiply"|"divideUp"|"divideDown",
//                       value }
//      → создаёт ActiveEffect ПРЯМО НА ЭТОМ ПРЕДМЕТЕ (не на акторе) в момент
//      получения — тем самым он корректно снимается, если предмет уберут с
//      актора (embedded-документ уходит вместе с предметом), и одинаково
//      работает независимо от пути получения (покупка/драг-н-дроп/скрипт).
//      Раньше кнопка «Конструктор» создавала такой ActiveEffect СРАЗУ, не
//      дожидаясь актора, — сознательно отказались: единая точка приложения
//      (получение предмета) проще для понимания и не даёт эффекту повиснуть
//      на непривязанном предмете, лежащем в списке предметов мира/папке.
//    trait / talent: как в старой системе Выдач — sourceUuid/sourceName/
//      sourceImg/sourceHasRating (драг-н-дроп) + rating (Черта) или
//      specialization (Талант). Специализация «любые N»/«любой 1» — выбор
//      при получении из перечня самого Таланта библиотеки, тем же диалогом/
//      коллектором Мастера, что у Навыков (rules/talent-spec-choice.mjs,
//      resolveTalentSpecChoice); выбранные ложатся одним Талантом через запятую.
//    equipment choice: equipChoiceIds (закрытый список id) и equipBudgetMin
//      (только в JSON: «до N» вместо «ровно N», Сплайс — 0–3 доп. адаптации);
//      label непуст — им подписано окно выбора вместо «выбор — «Черты»».
//    skill: skillScope:"plain"|"group", skillKey, specKey/specialty, rank.
//      specKey:"__choice__" (wdbc-jo51-подобный приём) — «по выбору при
//      получении»: specChoiceKeys — кандидаты, отмеченные автором,
//      specChoiceCount — сколько РАЗНЫХ актор берёт из них (resolveEntry-
//      SpecChoice спрашивает диалогом). specKey:"__choice_any__" (wdbc-2n5t)
//      — другая ось: не специализация внутри уже зафиксированного автором
//      Навыка, а САМ Навык/группа+специализация целиком на выбор актора, из
//      полного masteryTargets() (тот же список, что у ручной покупки
//      Таланта Mastery). grantsMastery (совместно с __choice_any__) —
//      applyMechEntry ДОПОЛНИТЕЛЬНО выдаёт Талант Mastery на тот же
//      Навык/специализацию, что выбрал актор (checkbox «+ Талант Mastery» в
//      Конструкторе, wdbc-shr находка 9 — раньше не был упомянут здесь).
//    script: { label, code, scriptThrottleUnit, scriptThrottleMax,
//               capabilityCostPool, capabilityCostAmount } —
//      свободный JS. Два независимых пути исполнения: (1) applyMechEntry —
//      автоматически, РОВНО ОДИН РАЗ при получении предмета (как и всё
//      остальное в этом файле); (2) кнопка «▶ Запустить» (runMechScriptEntry,
//      wdbc-f4jt) — повторно нажимаемая, для активных многократно
//      используемых способностей. scriptThrottleUnit ("round"/"battle"/
//      "scene"/"session"/"day"/"" — без гейта) гейтит ТОЛЬКО кнопку, через
//      module/rules/cooldown.mjs; applyMechEntry throttleUnit не читает.
//      scriptThrottleMax (умолчание 1) — при >1 гейт идёт через СЧЁТЧИК «до
//      N раз» (cooldown.mjs::incrementThrottleCount, wdbc-sk8s) вместо
//      единичного gate — для любого из пяти unit, включая "day" (там свой
//      смысл — номер календарных суток, а не worldTime-интервал между
//      использованиями из единичного gate выше). Оба пути зовут
//      executeItemCode() из item-script.mjs (тот же контекст: item, actor,
//      token, speaker, game, ui, ChatMessage, event).
//      capabilityCostPool/Amount (wdbc-suwp) — те же поля, что уже несёт
//      kind:"capability" (wdbc-1dc8): непусто — кнопка «▶ Запустить» ТАКЖЕ
//      гейтится доступностью пула (module/combat/capability-cost.mjs) и
//      списывает цену ПОСЛЕ успешного исполнения кода (провал, как и у
//      троттлинга, ничего не списывает). Записи с заданной ценой ИЛИ
//      частотой дополнительно всплывают на панели актора «ВОЗМОЖНОСТИ
//      СЕЙЧАС» (module/rules/item-rules.mjs::ruleFromEntry, effect
//      kind:"scriptAbility") — не только внутри листа своего предмета,
//      как раньше.
//    weight: { weightScope:"all"|"carry"|"lift"|"push",
//               weightMode:"kg"|"index", weightValue }
//      → тоже ActiveEffect НА ПРЕДМЕТЕ. "kg" бьёт по готовому результату
//      (system.encumbrance.<carry|lift|push>, final-фаза — они пересчиты-
//      ваются с нуля каждый цикл, как и характеристики). "index" бьёт по
//      ВХОДНОМУ полю (system.encumbrance.indexBonus.<all|carry|lift|push>,
//      initial-фаза — читается actor.mjs ДО расчёта, сдвигает индекс
//      S.b+T.b по таблице стр. 27 нелинейно, "all" сдвигает разом все три
//      категории через общую базу).
//    rollmod: skillScope/skillKey/specKey/specialty (как у skill, без
//      rank) + value (число) + label (имя модификатора) → не создаёт
//      ничего сам по себе, а ДОПИСЫВАЕТ запись в flags.warhammer-dbc.
//      rollMods предмета (тот же массив, что читает ownMods() в
//      sheets/roll-window/sources.mjs) — галочка в диалоге броска нужного навыка.
//    poolMax: { value } → ActiveEffect на system.fate.max (final-фаза,
//      тоже полностью пересчитывается каждый цикл — безопасно). Это одно и
//      то же поле для «Очков Судьбы» (Империум) и «Очков Бесчестья»/Infamy
//      (Хаоситы) — см. module/apps/infamy-points.mjs: лист лишь ПОДПИСЫВАЕТ
//      это поле по-разному в зависимости от мировоззрения, значение общее.
//    wounds: { op:"add"|"subtract"|"multiply"|"divide", woundsValue }
//      → ОДНОРАЗОВАЯ ПЕРМАНЕНТНАЯ правка system.wounds.max (хранимое
//      состояние, как у corruption выше — та же схема формулы/отката,
//      woundsApplied={amount} вместо poolApplied). ×/÷ округляют вниз.
//    movement: { movementTarget:"spd"|"halfMove"|"move"|"charge"|"run",
//                op:"add"|"subtract", movementValue }
//      → ActiveEffect НА ПРЕДМЕТЕ, как characteristic/weight. "spd" бьёт по
//      ВХОДНОМУ полю system.movement.spdBonus (initial-фаза — читается
//      actor.mjs ДО расчёта Полудвижения/Движения/Натиска/Бега, поэтому
//      каскадно меняет все четыре, как и штатный бонус SPD от Черт); прямой
//      выбор halfMove/move/charge/run бьёт по готовому результату (final-
//      фаза, тот же приём, что carry/lift/push у kind:"weight").
//    terrainIgnore: { ignoreTerrainProps: string[] } — ключи свойств Трудного
//      Ландшафта (см. module/regions/difficult-terrain.mjs TERRAIN_PROPS),
//      которые актор игнорирует при тесте A+0 (Бег/Натиск через зону).
//      НЕ создаёт ActiveEffect и вообще ничего не пишет при получении —
//      это ЖИВОЙ запрос: пока предмет на акторе, ignoredTerrainKeysForActor()
//      (module/combat/movement-terrain.mjs) читает его Механику напрямую;
//      уйдёт предмет — сам перестанет учитываться, без отдельного отката.
//    reroll: { rerollScope:"all"|"char"|"skill"|"attack"|"initiative"|"social",
//              rerollLimit: "round"|"turn"|"battle"|"scene"|"session"|"day" — «раз в …» (только данные),
//              rerollChar / skillKey (уточнение области), rerollMode:"keepBest"|
//              "keepWorst"|"reverse", label }
//      "reverse" — «обратить бросок» (поменять местами десятки и единицы d100,
//      Ветеран Долгой Войны): один бросок, берётся меньший из двух прочтений
//      (rules/reroll-pick.mjs::reverseD100).
//      → ЖИВОЙ ЗАПРОС, как terrainIgnore: при получении предмета не пишет
//      ничего. В момент броска rulesFromItemMechanics (module/rules/
//      item-rules.mjs) превращает запись в правило формата docs/rules-format.md
//      с эффектом `rollMode`, и диалог броска показывает переброс отдельной
//      строкой. Область (`target`) — та же, что у модификаторов: «+10 к тестам
//      Ловкости» и «переброс теста Ловкости» обязаны срабатывать на одних
//      бросках. Активность источника решает общий isItemActive: выключенный
//      Локус Герольда перебросов не даёт.
//      Заведено под Локусы Герольдов (DoomBC — Хаос, стр. 27-32), где книга
//      раздаёт перебросы россыпью: «раз в Раунд перебросить любой тест A».
//    equipment: { equipMode:"direct"|"choice", equipQty,
//                 // direct — конкретный предмет из дропдауна (кэш компендиумов
//                 // GRANTABLE_CATEGORIES, см. equipmentOptionsHtml/_equipIndex):
//                 equipSourceUuid, equipSourceName, equipSourceImg,
//                 // choice — категория + фильтры, живой Обозреватель компендиумов
//                 // (openCompendiumBrowser pickMode) открывается В МОМЕНТ выдачи:
//                 equipCategoryPack, equipWeaponType, equipWeaponProp,
//                 equipArmorType, equipMaxAvailability }
//      → создаёт embedded-копию выбранного (direct) либо выбранного игроком/ГМ'ом
//      в момент выдачи (choice, Dialog-промис как у showMechChoiceDialog) предмета
//      НА АКТОРЕ, system.quantity := equipQty (если поле есть у типа), тегирует
//      flags.warhammer-dbc.grantedByItem — общий deleteItem-откат подхватывает
//      его так же, как Черты/Таланты. Отмена диалога выбора (choice) — просто
//      ничего не выдаётся, без ошибки.
//    armour: { armourLocation:"all"|"head"|"body"|"leftArm"|"rightArm"|
//               "leftLeg"|"rightLeg"|"eye", op:"add"|"subtract", armourValue }
//      "eye" (wdbc-1rno.10, Зрящие Рога) — не локация AP, а броня самих глаз:
//      эффект на system.absorption.eyeBonus, действует только на попадание в Глаз.
//      → ActiveEffect НА ПРЕДМЕТЕ на system.armorBonus.<локация> — ту самую
//      СКЛАДЫВАЕМУЮ надбавку AP, которой пользуются Естественная Броня и
//      подкожные импланты (см. AP_LOCATIONS в constants/effect-keys.mjs). Фаза
//      "initial": поле хранимое, расчёт листа читает его в середине
//      prepareDerivedData, рядом с бронёй от Черт, а не после. "all" — шесть
//      изменений разом, по одному на локацию.
//      Заведено потому, что Черта «Natural Armour (X)» раздаёт AP только СРАЗУ
//      НА ВСЕ шесть локаций, и выдать «+4 только в торс» (Чёрный Панцирь) ею
//      было нечем: rescaleTraitByRating масштабирует значение, но не сужает
//      набор локаций.
//    absorption: { absorptionTarget:"vsType:<energy|impact|rending|blast|chemical>"|
//                   "vsSubtype:<crushing|fragmentation|electrical|flame|laser|toxic>"|
//                   "vsSubtypeAt:<локация>:<подвид>" (бонус ОДНОЙ локации, wdbc-1rno.10),
//                   op:"add"|"subtract", absorptionValue }
//      → ActiveEffect НА ПРЕДМЕТЕ на system.absorption.vsType.<тип> или
//      system.absorption.vsSubtype.<подвид> (module/combat/damage.mjs, wdbc-q0q8)
//      — та же роль, что «Очки Брони» выше, но не складываемый AP локации, а
//      AP ПРОТИВ КОНКРЕТНОГО ТИПА/ПОДВИДА УРОНА, суммируемый по всем
//      локациям сразу (см. вычисление armorVsType/armorVsSubtype,
//      rules/character/armour.mjs). Фаза "final": производное поле,
//      пересчитывается заново каждый цикл prepareDerivedData.
//      Заведено потому, что этот бонус раньше умели давать только Свойства
//      брони (module/constants/items.mjs::ARMOR_PROPERTIES) и Модификации
//      брони — Мутация/Черта/Талант, дающие «+2 AP против R, но −2 против
//      I(Cr)» (Панцирь, субмутация «Стальной Мех»), не были Бронёй и такой
//      записи не имели вовсе, только сырой ActiveEffect без when-гейтов.
//    shieldSubtype: { shieldSubtypeMode:"exclude"|"override", shieldSubtypeKey,
//                      shieldSubtypeRatingMax } — ТОЛЬКО для type:"forcefield".
//      → ЖИВОЙ ЗАПРОС: ничего не пишет при получении, читается НАПРЯМУЮ с
//      самого предмета в момент броска щита (combat/damage.mjs::
//      _rollActiveShield) — не создаёт синтетический ActiveEffect на акторе
//      (не входит в DURABLE_MECH_KINDS). mode:"exclude" — щит вообще не
//      срабатывает против этого подвида урона (Нерушимая Лента против I(Cr));
//      mode:"override" — на бросок ПРОТИВ этого подвида рейтинг щита
//      заменяется на shieldSubtypeRatingMax вместо currentRating, не
//      складывается с ним (Морозное Сердце: 1-25 обычно, 1-75 против E(Fl)).
//      Заведено под подвиды урона в скобках книги (wdbc-q0q8) — до этого вида
//      записи щит либо ловил любой урон одним числом, либо не ловил вовсе;
//      «против конкретного подвида — иначе» выразить было нечем.
//    shieldVsCondition: { shieldVsConditionKey } — ТОЛЬКО для type:"forcefield".
//      → ЖИВОЙ ЗАПРОС, как shieldSubtype (см. blankMechEntry): ничего не пишет
//      при получении, читается НАПРЯМУЮ с предмета combat/damage.mjs::
//      rollShieldAgainstConditionTick в момент ТИКА Состояния (Кровотечение/
//      Горение/Радиация — module/combat/condition-ticks.mjs), а не в момент
//      обычного попадания: тик наносит урон НАПРЯМУЮ через applyWoundLoss, минуя
//      весь конвейер урона (applyDamageToActor/_rollActiveShield выше), поэтому
//      обычный автоматический бросок щита туда не долетает. Записи нет — щит
//      против тика вообще не рассматривается (как было). shieldVsConditionKey —
//      дропдаун из СПЕЦИАЛЬНО ОГРАНИЧЕННОГО списка (сейчас только "burning") —
//      список = ровно те condKey, для которых condition-ticks.mjs реально ЗОВЁТ
//      эту функцию; добавлять сюда ключ без соответствующего вызова в тике
//      значило бы дать игроку выбор, который молча ничего не делает (см.
//      диагностику «эффект не работает» в шапке скилла dbc-mechanics).
//      При успешном броске (currentRating, либо override kind:"shieldSubtype"
//      того же предмета, если передан damageSubtype — Морозное Сердце даёт
//      1-75 против E(Fl) ОДНОЙ и той же записью override на оба случая: и
//      обычное попадание, и тик Горения) Состояние СНИМАЕТСЯ ЦЕЛИКОМ
//      (conditionRemoveFields), а не поглощается только текущий тик — книга
//      («может бросаться против урона от Горения, гася персонажа при
//      срабатывании») описывает именно тушение, не однократное поглощение.
//      Заведено под Frozen Heart/Морозное Сердце (wdbc-5knb): обычная механика
//      Щита (см. _rollActiveShield) в принципе не имела точки входа «бросить
//      щит против тика состояния», только против свежего попадания оружия.
//    shieldArmorGate: {} (без полей — сама запись и есть флаг) — ТОЛЬКО для
//      type:"forcefield". → ЖИВОЙ ЗАПРОС, как shieldSubtype/shieldVsCondition
//      выше: ничего не пишет при получении, читается НАПРЯМУЮ combat/damage.mjs::
//      _rollActiveShield (helper _hasShieldArmorGate) в момент выбора самого
//      мощного активного щита против ЭТОГО попадания. Присутствие записи
//      выключает щит для данного удара целиком (щит как будто не активен —
//      другой активный щит другой природы всё ещё может сработать), если (а)
//      на торсе нет надетой брони со свойством Hard/«Жёсткая» (_hasHardArmorAtBody,
//      wdbc-yday — читает system.properties брони, не просто факт ношения) —
//      «жёсткий нагрудник» не установлен, устройство обесточено, ИЛИ (б) сама
//      локация этого попадания не закрыта надетой бронёй, любой
//      (wornOnly[armorKey] ≤ 0) — книга не называет вид брони для этой
//      оговорки, только для нагрудника. wornOnly — та же величина, что
//      отличает надетую броню от естественной/трейтовой для правила «Глаз»
//      (rules/character.mjs) — для локации проверяется факт «надета хоть
//      какая-то броня», не порог AP (книга порога не называет). Заведено под
//      Frozen Heart/Морозное Сердце (wdbc-giae, стр. 220: «должен быть
//      установлен жёсткий нагрудник и даёт щит только на участках тела,
//      закрытых бронёй»).
//    burningGrace: {} (без полей — сама запись и есть флаг) — НЕ ограничена
//      одним типом предмета (в отличие от shieldSubtype/shieldVsCondition/
//      shieldArmorGate выше): Cooler/Охладитель — armorMod, Frozen Heart/
//      Морозное Сердце — forcefield, а книжный эффект («даёт улучшение
//      Cooler, пока активен» / «игнорировать все негативные эффекты Горения
//      1d5 Ходов, если пламя наносит не больше 1d10 урона», wdbc-3pv5) у
//      обоих один и тот же. ЖИВОЙ ЗАПРОС И АВТОМАТИКА разом: читается
//      combat/damage.mjs::hasBurningGraceCapability из combat/condition-
//      ticks.mjs::ensureBurningGrace в момент тика/Паники Горения — без
//      кнопки, потому что у способности нет ни цены, ни исхода «хуже, чем
//      не пробовать» (в отличие от shieldVsCondition, где бросок может не
//      сработать), спрашивать игрока нечего. Порог урона поджигания (≤10) и
//      длительность окна (1d5 Ходов) — книжные константы, не поля записи: у
//      обоих известных на 15.09.2026 предметов число одно и то же, заводить
//      под него редактируемое поле было бы гаданием на будущее.
//    trait.integralPreset: string[] (необязательно, только данными) — имена
//      естественных атак, которые книга называет прямо в записи расы
//      («Natural Weapons (1, Рога, Укус, Когти, Копыта)»): выданная Черта
//      получает готовый выбор integralChosen, окно с галочками не всплывает.
//    integralAttack: { equipSourceUuid, equipSourceName, equipSourceImg,
//                      integralRating? — формула X образца, если у источника нет рейтинга }
//      → ВСТРОЕННАЯ АТАКА: то же создание предмета-оружия на акторе, что и у
//      equipment режима "direct", но с двумя отличиями, ради которых она и
//      заведена отдельным видом. Первое: выданное оружие сразу
//      system.equipped = true — и боевой HUD (equippedWeapons() в apps/hud.mjs),
//      и вкладка БОЙ (combatMeleeWeapons/combatRangedWeapons в sheets/
//      sheet-helpers.mjs) отбирают оружие ровно по этому полю, так что надетому
//      предмету не нужно ни строчки нового кода, чтобы там появиться. Второе:
//      на предмете ставится flags.warhammer-dbc.integralAttack, по которому
//      хуки preUpdateItem/preDeleteItem (warhammer-dbc.mjs) не дают его ни снять,
//      ни удалить, пока источник на акторе и активен — это часть тела (Кислотный
//      Плевок Железы Бетчера) или машины (Пинок Дредноута), а не снаряжение,
//      которое игрок волен отложить.
//      Живёт и снимается тем же syncGrantedEquipment, что и equipment "direct":
//      сняли имплант в Хирургиконе — атака ушла вместе с ним.
//      equipOptional: true (wdbc-o368c) — «по выбору»: такие записи предмета
//      собираются в ОДНО окно с галочками при получении (Естественное
//      Оружие — у существа могут быть и Когти, и Рога), выбор помнится флагом
//      источника integralChosen. «X» в уроне оружия-образца (и Пробитие при
//      флаге penetrationFromRating) берётся из рейтинга источника и
//      пересчитывается при его смене — rules/integral-rating.mjs.
//    loyalty: { loyaltyMinionType:""|"human"|"beast"|"machine"|"daemon",
//               loyaltyOp:"add"|"subtract", loyaltyValue }
//      → ОДНОРАЗОВАЯ ПЕРМАНЕНТНАЯ правка system.loyalty.value у ВСЕХ Миньонов
//      владельца предмета (module/apps/minions.mjs: отдельные акторы
//      character/daemon с system.masterUuid === actor.uuid), опционально
//      суженная одним из четырёх типов миньона книги (стр. 111-113); "" —
//      любой тип. Как corruption/wounds — хранимое состояние, а не
//      производное, поэтому ActiveEffect тут не годится.
//      Отката при снятии предмета НЕТ, и это осознанный пробел: правка
//      нескольких ЧУЖИХ акторов сразу не укладывается в откат deleteItem,
//      который работает по флагу на предмете владельца.
//    condition: { condKey, condMode:"apply"|"remove"|"immunity"|"mitigate"|
//                  "onTargetFail", condLevel, condMitigate:"ignore"|"half" }
//      → СОСТОЯНИЕ (wdbc-tl0f). Книга пишет пять оборотов, и до этого вида
//      записи ни один из них не выражался данными — только кодом:
//      «накладывает Оглушение на N раундов» (condMode:"apply" + condLevel),
//      «снимает Кровотечение» (condMode:"remove"), «иммунитет к Ослеплению»
//      (condMode:"immunity"), «Состояние на нём не даёт обычного штрафа /
//      даёт половину» (condMode:"mitigate" + condMitigate), «цель провалила
//      делегированный тест Сопротивления этой психосилы — Оглушение до начала
//      своего Хода» (condMode:"onTargetFail" + condLevel/condDurationUnit,
//      wdbc-tqfj — Choir of Poxes). Пятый режим той же формы, что «Наложить»
//      (те же поля величины/срока), но триггер другой: не получение предмета
//      владельцем, а провал ЧУЖОГО делегированного теста, вызванного этим
//      предметом (module/rules/on-target-fail.mjs, читает Механику ЖИВЬЁМ в
//      момент резолва теста — не кэширует condKey/уровень/срок заранее).
//      condKey — ключ из реестра Состояний (constants/conditions.mjs), тот же
//      источник, из которого строятся схема существа, лист и иконки токена.
//      Два режима РАЗОВЫЕ, применяются к владельцу в момент получения предмета
//      через ту же единую точку, что и весь остальной код (wdbc-fejd,
//      sheets/tabs/conditions.mjs — conditionApplyFields/conditionRemoveFields):
//        apply  — наложить; condLevel идёт в счётчик Состояния, если он у него
//                 есть (раунды Оглушения, уровни Кровотечения), иначе не пишется;
//        remove — снять (и обнулить счётчик).
//      Два режима ЖИВЫЕ, ничего не пишут при получении (как terrainIgnore/
//      reroll/fatigue) — их читают прямо в момент события:
//        immunity — module/rules/condition-guards.mjs, спрашивается из единой
//                 точки наложения: Состояние не накладывается НИКАКИМ путём,
//                 пока предмет на акторе. Это шире прежнего иммунитета к
//                 СВОЙСТВУ ОРУЖИЯ (weaponPropertyImmunity.*, constants/
//                 capabilities.mjs), который сам оговаривает, что «другие пути
//                 наложить то же состояние им не гасятся»;
//        mitigate — module/rules/item-rules.mjs: вытесняет книжное правило
//                 Состояния (rules/library/conditions.mjs) через overrides и,
//                 в режиме "half", подставляет вместо него ополовиненную копию.
//                 Состояние остаётся на листе и на токене — исчезает только его
//                 штраф, ровно как говорит книга.
//    group: { } — ВЛОЖЕННАЯ подгруппа И/ИЛИ (поле entry.group = {id,operator,
//      entries:[...]}, та же форма, что и группа верхнего уровня). Даёт выбор
//      между НАБОРАМИ из нескольких записей сразу — напр. ИЛИ: [И: Болтер +
//      4 обоймы] / [И: Болт-пистолет + 4 обоймы] — а не между одиночными
//      предметами. Рекурсивно: подгруппа может содержать свои вложенные
//      подгруппы, максимум 5 уровней (верхняя группа = уровень 1); дропдаун
//      «Вид записи» перестаёт предлагать «Вложенная группа» на 5-м уровне.
//      Применяется той же логикой, что и группа верхнего уровня (applyGroupEntries) —
//      И применяет все записи подгруппы, ИЛИ показывает диалог выбора одной.
//    cohesion: { cohesionRole:"any"|"leader"|"commander"|"coordinator"|
//                "subordinate", op:"add"|"subtract"|"multiply"|"divide",
//                cohesionValue }
//      → ОДНОРАЗОВАЯ ПЕРМАНЕНТНАЯ правка НЕ у актора-владельца предмета, а у
//      ОТРЯДА (Actor type:"squad"), в котором состоит этот актор — бьёт по
//      system.cohesion.base (постоянная Слаженность, не бой-к-бою). Роль
//      проверяется по square.system.posts.{leader,commander,coordinator}
//      .uuid + system.members[].uuid (см. squadRoleOf()/findMemberSquad() —
//      переехали в module/rules/squad-roles.mjs, wdbc-shr находка 9; здесь
//      только импортируются). "any" — достаточно просто состоять в
//      отряде. ×/÷ округляют вниз.
//      Это НЕ разовое правило "получил — применили" — состав/посты отряда
//      меняются в любой момент, а условие "роль подходит" должно оставаться
//      живым, поэтому reconcileCohesionForActor() (экспорт) перепроверяет
//      ВСЕ cohesion-записи актора заново и вызывается: (1) отсюда же при
//      получении предмета, (2) из Hooks.on("updateActor", ...) в
//      warhammer-dbc.mjs при каждом изменении состава/постов отряда —
//      подходит теперь — применяет, перестал подходить/вышел — откатывает
//      (flags.warhammer-dbc.cohesionApplied={squadUuid,amount} на предмете).
//      Откат при УДАЛЕНИИ предмета — отдельно, в Hooks.on("deleteItem",...),
//      т.к. предмета уже не будет к моменту, когда reconcile мог бы его найти.
//    counterAttack: { ccDamage, ccPen, ccDamageType, ccDamageSubtype, ccTearing,
//                      ccShocking, ccOnMiss, ccOnUnarmedOrGrapple, ccLabel }
//      (ccDamageSubtype — подвид из скобок книги, ключ DAMAGE_SUBTYPES или ""
//      — едет на кнопку «Применить урон», wdbc-9zpt)
//      → ВСТРЕЧНАЯ АТАКА (wdbc-2wy7, Шипы/Цепные Бандольеры, стр. брони): пока
//      предмет на акторе и активен (armorMod — установлен и, если включаемый,
//      включён), противник, который промахнулся рукопашной по владельцу ИЛИ
//      провёл против него безоружную атаку/приём «Захват» (даже успешно —
//      шипы ранят от самого контакта), получает попадание в ответ. ЖИВОЙ
//      ЗАПРОС, как reroll/terrainIgnore выше: ничего не пишет и не создаёт
//      при получении предмета — читается прямо в момент атаки, module/combat/
//      counter-attack.mjs, дальше module/combat/attack.mjs (_executeAttackRoll)
//      добавляет в карточку кнопку «Применить урон» атакующему (без Парирования
//      — только Уклонение, по тексту обеих записей брони) и, если сорвал
//      несколько записей сразу (напр. Шипы + отдельная Черта), показывает их
//      все. ccDamage — формула урона (кубы + S.b/T.b/… — тот же парсер, что у
//      урона оружия, module/helpers/utils.mjs::resolveCharFormula), ccTearing —
//      свойство Рвущее через тот же движок, что у обычного оружия (module/
//      combat/weapon-properties.mjs::applyDamageDiceMods) — заново формулу и
//      Рвущее не пишем. ccShocking (wdbc-z5mn, Electric Arc/Электродуга —
//      «Электрическая броня») — свойство Шокирующее: та же запись
//      WEAPON_PROPERTIES.shocking (module/constants/weapon-properties.mjs —
//      тест T+0, иначе Оглушение на 1 раунд), что у обычного оружия, не копия
//      правила; кнопка эффекта бьёт по known-атакующему тем же приёмом, что
//      кнопка урона (forceActor у buildTargetEffectButtons, module/combat/
//      weapon-properties.mjs — см. counter-attack.mjs). ccOnMiss/
//      ccOnUnarmedOrGrapple — независимые галочки: можно оставить любую одну
//      или обе разом (та же гибкость вкл/выкл, что у остальных живых записей).
//      НЕ покрывает: провал/победа в самих тестах раздела «Борьба» (Заломить/
//      Пересилить/Вырваться/Выкрутиться/Перехватить Контроль, module/combat/
//      grapple.mjs — ALL_TESTS) — те идут через встречный module/combat/
//      techniques.mjs::_showContestDialog, симметричный между двумя любыми
//      участниками БЕЗ единого понятия «атакующий против владельца» (обе
//      стороны могут вызвать любое из пяти действий на своём Ходу), общий с
//      добрым десятком других приёмов (Повалить, Финт, Давление) — увязать
//      именно эту пару предметов брони с этим тестом означало бы re-архитектуру
//      общего диалога встречных тестов ради одной строки правила, честный
//      диагноз зафиксирован тикетом, не форсировался обходной путь.
//    attackProp: { apScope:"unarmed"|"melee"|"ranged"|"attack", apKey,
//                  apRating, apRating2, apTargetPsyker }
//      → СВОЙСТВО АТАКИ (wdbc-rmrm9, Electric Arc/Электродуга): атаки
//      владельца выбранной области получают Особое Свойство Оружия из
//      constants/weapon-properties.mjs::WEAPON_PROPERTIES (apKey — ключ
//      записи, apRating/apRating2 — её X/Y, число или формула с кубами вроде
//      «2d10+T.b»). ЖИВОЙ ЗАПРОС, как counterAttack/reroll выше: ничего не
//      пишет и не создаёт при получении предмета — module/rules/
//      item-rules.mjs собирает из него правило grantWeaponProp с target
//      "weapon:<apScope>" (или "attack" при apScope:"attack") в момент самой
//      атаки, ровно как test/reroll-модификаторы собираются из
//      testMod/reroll. apScope:"unarmed" — интегральные безоружные атаки
//      (Кулак/Пинок/…, isIntegralAttack), не обычное оружие в руке.
//    charRecovery: { crTargets: string[], crMode:"block"|"period", crHours, label }
//      → ЖИВОЙ ЗАПРОС (wdbc-x1nz.2.83), как reroll/testMod/attackProp выше:
//      ничего не пишет и не создаёт при получении предмета. module/rules/
//      item-rules.mjs собирает из записи правило { kind:"charRecovery",
//      target, mode, hours } (docs/rules-format.md), которое читает
//      module/rules/char-loss.mjs::actorRecoveryPolicy() при каждом часовом
//      шаге восстановления Урона в Характеристики. crTargets — Характеристики
//      записи (мультивыбор constants/characteristics.mjs, включая
//      псевдо-пункт «Все») → target "t" / "t,s" / "all" — та же нотация, что
//      у книжных источников (Лучевая болезнь — rules/library/conditions.mjs).
//      crMode:"block" — эти Характеристики вообще не восстанавливаются
//      пассивно, пока предмет на акторе (Гниль Нургла — T, зависимость от
//      препарата — I/P/W/F); crMode:"period" — восстанавливаются раз в
//      crHours часов вместо раза в час (Гниль Нургла — все Характеристики
//      раз в 7 часов, той же записью «Все»). Несколько источников по одной
//      Характеристике — любой block побеждает; иначе берётся самый длинный
//      period (recoveryPolicy(), char-loss.mjs).
//
//  Идемпотентность: flags.warhammer-dbc.mechanicsApplied — один раз при
//  createItem (см. Hooks.on("createItem", ...) в warhammer-dbc.mjs).
//
//  «Бесплатность» (★ на вкладке «Развитие» листа актора) — см. подробности
//  в описании applyMechEntry(): Талант получает granted/purchased/cost,
//  Навык — grantedRank; у Черт такой механики в схеме нет вообще.
// ════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF, GROUP_SKILLS_DEF }      from "../constants/skills.mjs";
import { skillGrantOutcome, findSameTalent, createOrRankTalent,
         talentDuplicatePolicy, skillDuplicatePolicy,
         altTalentCandidates, altSkillCandidates, talentLibraryEntry } from "../rules/duplicate-grants.mjs";
import { refundXP, skillStepsCost, talentCost, skillReason, talentReason }
  from "./duplicate-refund.mjs";
import { MINION_TYPES, minionsOf, loyaltyAfterChange } from "./minions.mjs";
import { SKILL_RANKS, CHARACTERISTICS }       from "../constants/characteristics.mjs";
import { specOptions, findGroupEntry }        from "../constants/skill-specializations.mjs";
import { dynamicAptKind }                     from "../constants/advancement.mjs";
import { masteryTargets, masteryTarget, masteryAptitudes, masteryLabel } from "../rules/mastery-targets.mjs";
import { statAtLeast, itemsNamed, rankAtLeast } from "../rules/req-atom.mjs";
import { normalizeBudget, BUDGET_XP, BUDGET_MODES } from "../rules/pick-budget.mjs";
import { pickXPCost }                          from "../rules/pick-xp-cost.mjs";
import { freeGrantedPower }                    from "../rules/granted-powers.mjs";
import { planCorruption, capCorruptionGain, corruptionLimitsSuffix } from "../rules/corruption-entry.mjs";
import { ITEM_QUALITY, ITEM_QUALITY_LIST }     from "../constants/quality.mjs";
import { hasSubmutations }                     from "../rules/submutations.mjs";
import { rollSubmutation, chooseSubmutation }  from "./submutations.mjs";
import { voidSuppressesMutation, fieldDisablesImplant } from "../rules/null-zones.mjs";
import { MINION_GROUPS, MINION_TIERS }         from "../constants/minions.mjs";
import { isMinionTalent }                      from "../rules/minion-build.mjs";
import { applyMinionSlot, promptMinionSlot }   from "./minion-talent.mjs";
import { executeItemCode }                    from "./item-script.mjs";
import { isThrottleReady, markThrottleUsed,
         throttleCount, isThrottleCountAvailable, incrementThrottleCount } from "../rules/cooldown.mjs";
import { squadRoleOf, findMemberSquad } from "../rules/squad-roles.mjs";
import { TERRAIN_PROPS }                      from "../regions/difficult-terrain.mjs";
import { EQUIP_ANY_PACK, EQUIP_ANY_LABEL, EQUIP_SHOP_PACKS } from "../rules/equip-shop.mjs";
import { openCompendiumBrowser, GRANTABLE_CATEGORIES, coreWeaponTypeFolders, weaponTypeFolderIds } from "./compendium-browser.mjs";
import { AVAILABILITY, DAMAGE_TYPES, DAMAGE_SUBTYPES } from "../constants/items.mjs";
import { WEAPON_PROPERTIES }                  from "../constants/weapon-properties.mjs";
import { isItemActive, syncItemEffectsDisabled, syncItemEffectsDisabledNow, gearRequiresWearing } from "./effects.mjs";
import { queueByItem } from "../helpers/item-queue.mjs";
import { setMutationsSuppressed as _setMutationsSuppressed } from "../rules/mutation-suppression.mjs";
import { suppressedArchetypes, suppressibleArchetypeOf, itemShouldBeSuppressed, ITEM_FLAG as ARCH_ITEM_FLAG, CHARS_FLAG as ARCH_CHARS_FLAG, TIMED_FLAG as ARCH_TIMED_FLAG, HERALD, hasNoblesseOblige } from "../rules/archetype-suppression.mjs";
import { expectedPhase, AP_LOCATIONS, EYE_ARMOUR_KEY } from "../constants/effect-keys.mjs";
import { raceEntries, raceDef }               from "./race-library.mjs";
import { ELITE_ARCHETYPES }                   from "../constants/elite-archetypes.mjs";
import { WARP_GODS, WARP_GODS_MAP }           from "../constants/veil.mjs";
import { CAPABILITIES, CAPABILITY_OPTIONS } from "../constants/capabilities.mjs";
import { CAPABILITY_COST_POOLS, capabilityCostLabel, capabilityCostGate, spendCapabilityCost } from "../combat/capability-cost.mjs";
import { KNOWN_RESOURCE_POOLS, RESOURCE_REFILL_UNITS } from "../rules/resource-pools.mjs";
import { hasRuleFlag }                      from "../rules/flags.mjs";
import { CONDITIONS, CONDITIONS_DEF, conditionLevelField, isConditionMark } from "../constants/conditions.mjs";
import { conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { applyConditionWithDuration } from "../combat/condition-effects.mjs";
import { DURATION_UNITS, durationLabel, conditionEntryTerm, conditionHasLevelInput }
  from "../rules/condition-duration.mjs";
import { buildLegionOptions, buildChapterOptions, getLegion, getChapter } from "../constants/legions.mjs";
import { hasVoidGatedEntries } from "../rules/void-split.mjs";
import { entryWhenOk, whenConditions, whenSubmutations, whenTalentSpec, whenWoundTier, whenPatronGod, whenCondition, whenQuality, whenChosenEffect } from "../rules/mech-when.mjs";
import { TIER_LABELS as WOUND_TIER_LABELS } from "../rules/wound-tier.mjs";
import { grantedTraitFlags, DICE_RATING } from "../rules/trait-grant.mjs";
import { flattenMechEntries } from "../rules/fatigue-grace.mjs";
import { toggleParentId, isToggleOn } from "../rules/toggle-abilities.mjs";
import { INTEGRAL_CHOSEN_FLAG, RATING_TEMPLATE_FLAG, sourceRating, ratingTemplateOf, applyRatingTemplate,
         optionalIntegralEntries, integralEntrySelected, presetIntegralChoice } from "../rules/integral-rating.mjs";
import { parseSubmutations } from "../rules/submutations.mjs";
import { mechFormulaTotal, mechFormulaTotalSafe, mechRollData, mechItemRollData } from "../rules/mech-formula.mjs";
import { psyGrantsToRegrant }                from "../rules/psy-grants.mjs";
import { contribOf }                         from "../rules/flesh-is-weak.mjs";
import { hasEliteArchetype }                  from "../rules/predicates.mjs";
import { dreadUuidForRating, isDreadUuid }    from "../rules/daemonic-dread.mjs";
import { esc } from "../helpers/utils.mjs";
import { TRAIT_LIB_PACKS, TALENT_LIB_PACKS } from "../constants/library-packs.mjs";
import { anySpecCount, talentSpecOptions, withPickedSpecs } from "../rules/talent-spec-choice.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const FLAG = "warhammer-dbc";
// Подсказка полям «Значение»/«Рейтинг», принимающим формулу mech-formula.mjs
// вместо голого числа — те же короткие ключи, что книга пишет как «X.b».
const MECH_FORMULA_HINT = "Число или формула бонуса характеристики: ws/bs/s/t/ag/int/per/wp/fel/inf/cor "
  + "(cor — Cor.b), + - * /, ceil()/floor()/round(). Напр.: ag*2, ceil(cor/2)";
// Подсказка полю урона «Встречной атаки» (kind:"counterAttack") — та же
// нотация, что в поле «Урон» у оружия (S.b/T.b/... через resolveCharFormula),
// а не mech-formula.mjs выше: тут нужны кубы (XdY), не голое число/бонус.
const CC_DAMAGE_HINT = "Формула урона, как у оружия: кубы + S.b/T.b/Ag.b/... (resolveCharFormula). Напр.: 1d5+S.b, 1d10+2+S.b";
const SKILL_RANK_STEPS = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };
const higherRank = (a, b) => (SKILL_RANK_STEPS[a] ?? 0) >= (SKILL_RANK_STEPS[b] ?? 0) ? a : b;
// Операции записи «± Характеристика» — только складываемые. Её эффект целится
// в ХРАНИМУЮ надбавку (characteristicEffectKey → bonusFx/totalFx): только
// оттуда число доходит до брони, навыков и перемещений, которые считаются тем
// же проходом. Надбавка начинается с нуля, поэтому «×2» дало бы ровно ноль —
// пункт в списке был, а механики за ним никакой. Умножение осталось там, где
// работает: Раны и Слаженность (FOUR_OP_OPTIONS) — разовые правки хранимого
// числа, их applyFourOp считает от текущего значения.
const OP_OPTIONS = [
  { value: "add",        label: "+ прибавить" },
  { value: "subtract",   label: "− вычесть" }
];
/**
 * Цель записи kind:"absorption": "vsType:<тип>" | "vsSubtype:<подвид>" |
 * "vsSubtypeAt:<локация>:<подвид>" (wdbc-1rno.10: Укреплённые Рога —
 * «+Cor.b AP против I(Cr) в голову», бонус одной локации, а не всех шести).
 * @returns {{scope:string, key:string, loc:string, path:string}|null} path —
 *   ключ ActiveEffect; null — цель не выбрана или локация неизвестна.
 */
export function parseAbsorptionTarget(target) {
  const [scope, a, b] = String(target || "").split(":");
  if ((scope === "vsType" || scope === "vsSubtype") && a)
    return { scope, key: a, loc: "", path: `system.absorption.${scope}.${a}` };
  if (scope === "vsSubtypeAt" && a && b && Object.hasOwn(AP_LOCATIONS, a))
    return { scope, key: b, loc: a, path: `system.absorption.vsSubtypeAt.${a}.${b}` };
  return null;
}

const OP_SIGN = { add: "+", subtract: "−", multiply: "×", divide: "÷", divideUp: "÷↑", divideDown: "÷↓" };
const CORRUPTION_OP_OPTIONS = [
  { value: "add",      label: "+ добавить" },
  { value: "subtract", label: "− вычесть" }
];
const FOUR_OP_OPTIONS = [
  { value: "add",      label: "+ добавить" },
  { value: "subtract", label: "− вычесть" },
  { value: "multiply", label: "× умножить" },
  { value: "divide",   label: "÷ разделить" }
];
// Движение (kind:"movement") — цель бонуса/штрафа. "spd" — общая скорость,
// от которой считаются остальные три (см. комментарий в шапке файла и
// actor.mjs); остальные — существующие параметры движения напрямую.
const MOVEMENT_TARGETS = [
  { key: "spd",      label: "SPD — общая скорость (пересчитывает всё ниже)" },
  { key: "halfMove", label: "Полудвижение" },
  { key: "move",     label: "Движение" },
  { key: "charge",   label: "Натиск" },
  { key: "run",      label: "Бег" }
];
const MOVEMENT_TARGET_LABELS = Object.fromEntries(MOVEMENT_TARGETS.map(t => [t.key, t.label]));
const TERRAIN_PROP_LABELS = Object.fromEntries(TERRAIN_PROPS.map(p => [p.key, p.label]));
// Ключи Состояний, чей ТИК умеет спрашивать щит (kind:"shieldVsCondition",
// wdbc-5knb) — сознательно НЕ весь CONDITIONS_DEF: список = ровно то, что
// condition-ticks.mjs реально проверяет (rollShieldAgainstConditionTick).
// Добавлять сюда ключ без соответствующего вызова в тике дало бы игроку
// выбор, молча ничего не делающий — расширять оба места вместе.
const SHIELD_VS_CONDITION_KEYS = ["burning"];

// Типы брони (kind:"equipment", режим «Выбор» → фильтр system.armorType) —
// зеркалит дропдаун «Тип» на вкладке Брони (templates/item/parts/armor.hbs);
// отдельного экспортируемого списка констант в проекте для них нет.
const ARMOR_TYPES = {
  simple: "Простая", flak: "Флак", mesh: "Ячеистая",
  carapace: "Панцирная", power: "Силовая", aspect: "Аспектная"
};
const COHESION_ROLE_OPTIONS = [
  { value: "any",         label: "Любая (быть в отряде)" },
  { value: "coordinator", label: "Координатор" },
  { value: "leader",      label: "Лидер" },
  { value: "commander",   label: "Командир" },
  { value: "subordinate", label: "Подчинённый" }
];
// «Частота» кнопки «▶ Запустить» у kind:"script" (wdbc-f4jt) — единицы те
// же, что у module/rules/cooldown.mjs::THROTTLE_UNITS, "" = без гейта (кнопка
// доступна всегда). Список продублирован (не импортирует THROTTLE_UNITS
// напрямую), т.к. тут нужны русские лейблы для <select>, а не сами значения.
const SCRIPT_THROTTLE_OPTIONS = [
  { value: "",        label: "Без ограничения" },
  { value: "turn",    label: "Раз в Ход" },
  { value: "round",   label: "Раз в Раунд" },
  { value: "battle",  label: "Раз за бой" },
  { value: "scene",   label: "Раз за сцену" },
  { value: "session", label: "Раз за сессию" },
  { value: "day",     label: "Раз в сутки" },
  { value: "month",   label: "Раз в месяц" }
];
const SCRIPT_THROTTLE_LABELS = Object.fromEntries(SCRIPT_THROTTLE_OPTIONS.map(o => [o.value, o.label]));
/** Ключ флага перезарядки кнопки «▶ Запустить» конкретной записи kind:"script". */
const scriptThrottleFlag = entryId => `mechScript-${entryId}`;
// Счётчик «до N раз» (module/rules/cooldown.mjs::incrementThrottleCount,
// wdbc-sk8s) — при scriptThrottleMax > 1 гейт идёт через счётчик вместо
// единичного isThrottleReady/markThrottleUsed (та worldTime-семья "day" —
// интервал МЕЖДУ использованиями, не лимит НА сутки; здесь "day" — свой
// смысл, номер календарных суток, см. cooldown.mjs::liveValue). При
// scriptThrottleMax === 1 (умолчание) — как раньше, единичный gate.
// wdbc-shr, находка 12: раньше был третий независимый литерал того же
// списка единиц (после THROTTLE_UNITS в cooldown.mjs и значений
// SCRIPT_THROTTLE_OPTIONS прямо над этой строкой) — три источника истины,
// которые ничто не заставляло меняться синхронно (добавили "month" в
// cooldown.mjs — и его пришлось руками дописывать сюда и в
// SCRIPT_THROTTLE_OPTIONS отдельно, забыть об одном месте было легко).
// SCRIPT_THROTTLE_OPTIONS уже несёт ровно те единицы, что предлагает
// дропдаун «Частота» ("" — единственная, которую здесь нужно исключить, она
// значит «без гейта», а не «единица для счётчика») — Set строится из него.
const COUNTABLE_THROTTLE_UNITS = new Set(SCRIPT_THROTTLE_OPTIONS.map(o => o.value).filter(Boolean));

/** Цена записи kind:"script" в форме, которую понимает capability-cost.mjs — null, если бесплатно. */
function scriptCostOf(entry) {
  return entry.capabilityCostPool
    ? { pool: entry.capabilityCostPool, amount: Math.max(1, Number(entry.capabilityCostAmount) || 1) }
    : null;
}

/**
 * Готова ли кнопка «▶ Запустить» записи — троттлинг (учитывает
 * scriptThrottleMax > 1 — счётчик, не единичный gate) И, если задана,
 * доступность пула цены (wdbc-suwp: без актора-владельца платная запись
 * недоступна — списывать цену не с чего). Экспортирована (wdbc-1rno): тот
 * же throttle нужен и кнопке «▶ Запустить», и автозапуску по исходу теста
 * (rules/kind-outcome.mjs) — гейт один на оба пути, не дублируется.
 */
export function scriptRunReady(item, entry) {
  const unit = entry.scriptThrottleUnit || "";
  if (unit) {
    const max = Number(entry.scriptThrottleMax) || 1;
    const flag = scriptThrottleFlag(entry.id);
    const throttleOk = (max > 1 && COUNTABLE_THROTTLE_UNITS.has(unit))
      ? isThrottleCountAvailable(item, flag, unit, max)
      : isThrottleReady(item, flag, unit);
    if (!throttleOk) return false;
  }
  const cost = scriptCostOf(entry);
  if (cost) {
    if (!item.actor) return false;
    if (capabilityCostGate(item.actor, cost).disabled) return false;
  }
  return true;
}

/** Человекочитаемый статус кнопки «▶ Запустить» — общая часть для листа предмета и панели актора «ВОЗМОЖНОСТИ СЕЙЧАС». */
function scriptRunStatus(item, entry) {
  const unit = entry.scriptThrottleUnit || "";
  const max = Number(entry.scriptThrottleMax) || 1;
  const cost = scriptCostOf(entry);
  const parts = [];
  if (unit) {
    if (max > 1 && COUNTABLE_THROTTLE_UNITS.has(unit)) {
      const used = throttleCount(item, scriptThrottleFlag(entry.id), unit);
      parts.push(`${used}/${max} (${SCRIPT_THROTTLE_LABELS[unit] || unit})`);
    } else if (!isThrottleReady(item, scriptThrottleFlag(entry.id), unit)) {
      parts.push(`занято (${SCRIPT_THROTTLE_LABELS[unit] || unit})`);
    }
  }
  if (cost) {
    if (!item.actor) parts.push("нет актора-владельца — цену списать не с чего");
    else {
      const gate = capabilityCostGate(item.actor, cost);
      parts.push(gate.disabled ? gate.title : `цена: ${capabilityCostLabel(cost)}`);
    }
  }
  return { ready: scriptRunReady(item, entry), cost, label: parts.join("; ") };
}

/** Отмечает запись использованной — счётчиком или единичным gate, см. scriptRunReady. Экспортирована по той же причине. */
export async function markScriptRunUsed(item, entry) {
  const unit = entry.scriptThrottleUnit || "";
  if (!unit) return;
  const max = Number(entry.scriptThrottleMax) || 1;
  const flag = scriptThrottleFlag(entry.id);
  if (max > 1 && COUNTABLE_THROTTLE_UNITS.has(unit)) return incrementThrottleCount(item, flag, unit, max);
  return markThrottleUsed(item, flag, unit);
}
const KIND_LABELS = {
  corruption: "Порча", wounds: "Раны", cohesion: "Слаженность отряда",
  characteristic: "Характеристика", trait: "Черта", talent: "Талант", skill: "Навык",
  weight: "Вес", rollmod: "Модификатор броска", poolMax: "Максимум пула (Судьба/Аблативные Раны)",
  weaponProp: "Оружие: Свойство",
  movement: "Движение: Скорость", terrainIgnore: "Движение: Ландшафт (игнор)",
  fatigue: "Усталость",
  condition: "Состояние",
  reroll: "Переброс",
  testMod: "Модификатор теста",
  failDegMod: "Доп. Провалы при провале",
  capability: "Возможность",
  armour: "Очки Брони (локация)",
  absorption: "AP против типа/подвида урона",
  shieldSubtype: "Щит: подвид урона",
  shieldVsCondition: "Щит: против тика Состояния",
  shieldArmorGate: "Щит: только по бронированным участкам",
  burningGrace: "Горение: окно без эффектов (Cooler)",
  counterAttack: "Встречная атака",
  attackProp: "Свойство атаки",
  charRecovery: "Восстановление урона в Характеристики",
  equipment: "Снаряжение",
  integralAttack: "Интегральная атака",
  loyalty: "Лояльность миньонов",
  aura: "Аура (эффект на окружающих)",
  resourcePool: "Пул ресурса архетипа (Жажда, Вдохновение, Месть…)",
  group: "Вложенная группа",
  script: "Код"
};
/** Виды записи, которые читаются ТОЛЬКО у силового поля (type:"forcefield"). */
const FORCEFIELD_ONLY_KINDS = new Set(["shieldSubtype", "shieldVsCondition", "shieldArmorGate"]);
// Максимальная глубина вложенности подгрупп (kind:"group") — верхняя группа
// вкладки МЕХАНИКА уже уровень 1, поэтому подгрупп-в-подгруппах допускается 4.
const MAX_GROUP_DEPTH = 5;
const WEIGHT_SCOPE_LABELS = { all: "Общее", carry: "Ношение", lift: "Подъём", push: "Толкание" };
// Области «Свойства атаки» (kind:"attackProp", wdbc-rmrm9) — какие атаки
// владельца получают Особое Свойство Оружия из WEAPON_PROPERTIES.
const AP_SCOPE_LABELS = {
  unarmed: "Безоружные атаки (Кулак/Пинок/…, интегральные)",
  melee: "Рукопашные атаки",
  conductiveMelee: "Рукопашные электропроводящим оружием в электропроводящей броне",
  highTechMelee: "Рукопашные высокотехнологичным оружием (не безоружные, не Primitive)",
  ranged: "Стрелковые атаки",
  attack: "Любые атаки",
};
// Область override склонности (capability, capabilityMode:"aptOverride", wdbc-zk69).
const CAPABILITY_APT_SCOPE_LABELS = { skill: "Навык", talent: "Талант", characteristic: "Характеристика" };
// Области «Переброса» (kind:"reroll"). Совпадают с областями `target` в
// docs/rules-format.md: одна и та же область обязана значить одно и то же и в
// «+10 к тестам Ловкости», и в «перебросить тест Ловкости».
const REROLL_SCOPES = [
  ["all",        "любой тест"],
  ["char",       "тест характеристики и навыков на ней"],
  ["skill",      "тест навыка"],
  ["attack",     "тест атаки"],
  // Атака безоружная или естественным оружием (интегральная, ctx.unarmed) — Амулет Клыков (снаряжение С-1,
  // возврат QA 01.12: «тест характеристики WS» до окна атаки не доходит, resolve-test.mjs).
  ["weapon:unarmed", "тест атаки безоружной/естественным оружием"],
  ["initiative", "Инициатива"],
  ["social",     "социальные навыки"],
  ["shield",     "тесты на щиты"],
  ["opposed",    "встречные тесты"],
  // Избегание — Уклонение или Парирование (стр. 12). Переброс предлагается и
  // кнопкой на карточке проваленной защиты (rules/defence-reroll.mjs).
  ["evasion",    "тест Избегания (Уклонение, Парирование)"],
  // Тесты Морали (Страх/выход из Шока/Паника от Горения/Подавление/встречные
  // Запугивание и Пытки) — wdbc-zepq, Lord of the Exodites.
  ["morale",     "тесты Морали"],
  // Только тест на Подавление (Стальные Нервы, Sahara 3-scope) — уже «Морали».
  ["suppression", "тест на Подавление"],
  // Только тест Страха (ctx.fearTest) — Пьянящий Рёв Шумового Десантника (Sahara 1-54b9).
  ["fear",        "тест Страха"],
  ["climbing",   "Карабканье"],
  ["terrain",    "тест Трудного Ландшафта"],
  // Импланты Механикум (сверка Архетипов 28.09.2026): «тесты работы с
  // Ноосферой» (Ноосферное Подключение) и «тесты зарядки» Катушки Потенции
  // (Электу-Индукторы) — свои ctx-флаги, как у Карабканья: оба идут по
  // Tech-Use, а «skill:techUse» подхватил бы любой тест Технологии.
  ["noosphere",  "тесты работы с Ноосферой"],
  ["coilCharge", "зарядка Катушки Потенции"],
  // Сопротивление психосиле (не Выжигание Души) и сопротивление допросу —
  // Бастион Железной Воли, Ортопрокси (Sahara 3-defiance).
  ["psychicPower", "сопротивление психосиле"],
  // Непреклонный (resistChar = W, «влияющие на разум») и Солипсизм (кроме
  // непрямых, вкл. Выжигание Души) — решения владельца 25.10.2026.
  ["psychicMind", "сопротивление психосиле по Воле («на разум»)"],
  ["psychicDirect", "сопротивление психосиле, кроме непрямых (и Выжигание Души)"],
  ["possession", "сопротивление Атаке Одержимостью"],
  ["interrogation", "сопротивление допросу"],
  ["ritual", "тест ритуала"],
  // Засекание проявления психосилы (Awareness) и распознание психосилы
  // (Forbidden Lore (Psykers)) — Ведьмоискатель; цель броска игрок отмечает
  // галочкой в окне теста (ctx.psychicDetect).
  // Работает ТОЛЬКО для kind:"reroll": галочка окна меняет контекст блока
  // перебросов, а не расчёта Порога (модификатор с этой областью не сработает).
  ["psychicDetect", "засекание/распознание психосилы (галочка в окне теста; только переброс)"],
  // Тест «достать снаряжение» (apps/requisition.mjs, ctx.requisition): «+N к
  // Реквизиции» данными, без отдельного Таланта (docs/rules-format.md).
  ["requisition", "Реквизиция («достать снаряжение»)"],
  // Тесты против яда и болезни (ctx.poisonTest/diseaseTest, resolve-test.mjs) —
  // Санктус Чистка (пачка Ж): «+3×I.b на все тесты против ядов и болезней».
  ["poison",      "тесты против яда"],
  ["disease",     "тесты против болезни"],
  // Импланты 05.12 (справка Аудита za-stolom §7): Жара/Холод окружения
  // (combat/temperature-hazard.mjs, heatTest/coldTest), тест T Регенерации
  // (combat/rubric-sorcerer.mjs, ctx.regeneration) и встречный тест «удержать
  // оружие» против Обезоруживания (combat/opposed-contest.mjs, ctx.disarmResist).
  ["heat",         "тесты против жары окружения"],
  ["cold",         "тесты против холода окружения"],
  ["regeneration", "тест Регенерации"],
  ["disarmResist", "удержать оружие (против Обезоруживания)"],
  // Манифестация психосилы (wdbc-4bxa) — «power» само по себе уже область
  // («любая психосила»), имя (powerName) необязательно сужает до конкретной.
  ["power",      "манифестация психосилы"]
];
const REROLL_SCOPE_LABEL = (e) => {
  switch (e.rerollScope) {
    case "char":  return e.rerollChar ? `тесты ${CHARACTERISTICS[e.rerollChar]?.label || e.rerollChar} и навыков на ней` : "";
    case "skill": return e.skillKey ? `тест «${(SKILLS_DEF[e.skillKey] || GROUP_SKILLS_DEF[e.skillKey])?.label || e.skillKey}»` : "";
    case "power": return e.powerName ? `манифестация «${e.powerName}»` : "манифестация любой психосилы";
    default: return REROLL_SCOPES.find(([v]) => v === e.rerollScope)?.[1] || "";
  }
};

// «Усталость» (kind:"fatigue") — каскад «действие → уточнение». Действие пока
// одно; список оставлен на вырост, чтобы будущее («Снять уровень», «Порог
// потери сознания») не ломало уже сохранённые записи.
const FATIGUE_ACTIONS = [["threshold", "Порог штрафа"]];
// «Состояние» (kind:"condition", wdbc-tl0f/wdbc-tqfj) — пять оборотов книги
// одним каскадом «режим → уточнение». apply/remove разовые (владелец, момент
// получения), immunity/mitigate/onTargetFail живые (читаются
// rules/condition-guards.mjs, rules/item-rules.mjs и rules/on-target-fail.mjs
// соответственно). Порядок в списке — от самого частого к редкому.
const CONDITION_MODES_UI = [
  ["apply",         "Наложить"],
  ["remove",        "Снять"],
  ["immunity",      "Иммунитет"],
  ["mitigate",      "Смягчить штраф"],
  ["onTargetFail",  "Цели при провале теста Сопротивления этой психосилы"]
];
const CONDITION_MODE_LABELS = Object.fromEntries(CONDITION_MODES_UI);
const CONDITION_MITIGATE_UI = [
  ["ignore", "штрафа нет вовсе"],
  ["half",   "половина штрафа"]
];
const CONDITION_MITIGATE_LABELS = Object.fromEntries(CONDITION_MITIGATE_UI);
// Подпись счётчика Состояния — тот же смысл, что в реестре: "rounds" — срок,
// "level"/"count" — сила/штуки. Пустая строка означает «счётчика нет», и поле
// величины у записи не показывается вовсе.
const CONDITION_COUNTER_LABELS = { rounds: "раундов", level: "уровней", count: "штук" };
const conditionCounterLabel = (key) => CONDITION_COUNTER_LABELS[CONDITIONS[key]?.counter] || "";
const FATIGUE_THRESHOLD_CHARS = [["t", "Бонус Стойкости (T.b)"], ["wp", "Бонус Воли (WP.b)"],
  // Enduring / Стойкий Репликанта — rules/fatigue-grace.mjs.
  ["unt", "Рейтинг Сверхъест. Стойкости (Unnatural T)"]];
// Действия над Свойством оружия (kind:"weaponProp"). increase/decrease появляются
// в дропдауне только когда перетащенное свойство обладает рейтингом (см.
// buildEntryFieldsHtml) — рейтинговых свойств большинство, но не все.
const WEAPON_PROP_ACTIONS = [
  ["add", "Добавить свойство"], ["remove", "Убрать свойство"], ["replace", "Заменить свойство"]
];
const WEAPON_PROP_ACTIONS_RATED = [["increase", "Увеличить рейтинг"], ["decrease", "Уменьшить рейтинг"]];

/** Текст специализации для превью skill/rollmod — учитывает specKey:"__choice__". */
function specChoiceLabel(entry) {
  if (entry.specKey === "__choice__") {
    const n = (entry.specChoiceKeys || []).length;
    if (!n) return "по выбору (не выбрано ни одной)";
    const need = Math.max(1, Number(entry.specChoiceCount) || 1);
    return need > 1 ? `любые ${need} из ${n}` : `по выбору из ${n}`;
  }
  return entry.specialty || "?";
}

/** Строка-формула ("5" или "2d10") → { total, roll, isDice }. Пустая/битая — 0. */
async function evalFormula(formula) {
  const f = String(formula ?? "0").trim();
  try {
    const roll = await new Roll(f || "0").evaluate();
    return { total: roll.total, roll, isDice: /d\s*\d/i.test(f) };
  } catch (e) {
    return { total: Number(f) || 0, roll: null, isDice: false };
  }
}

/** +/−/×/÷ поверх текущего значения; результат всегда округляется вниз. */
function applyFourOp(cur, op, amount) {
  let result;
  switch (op) {
    case "subtract": result = cur - amount; break;
    case "multiply": result = cur * amount; break;
    case "divide":   result = amount ? cur / amount : cur; break;
    default:         result = cur + amount; break; // "add" и незнакомые значения
  }
  return Math.floor(result);
}

/**
 * Ключ эффекта для записи «± Характеристика».
 *
 * «Бонус (÷10)» целится не в `.bonus`, а в хранимое `.bonusFx`: `.bonus`
 * считается расчётом листа (documents/actor.mjs), и эффект поверх готового
 * числа менял бы лист, но не броню, навыки и перемещения, которые считаются
 * тем же проходом ниже (wdbc-5wm). Фазу к ключу подбирает expectedPhase.
 */
export function characteristicEffectKey(entry) {
  // Инициатива (wdbc-v9a7) — не характеристика с Бонусом/Значением, а плоское
  // производное число (documents/actor.mjs). "Итог"/"Бонус" тут ни при чём,
  // charKey:"initiative" целится напрямую в system.initiative.
  if (entry.charKey === "initiative") return "system.initiative";
  // Размер (wdbc-w8ws) — тот же приём: плоское число, не Бонус/Итог.
  // "sizeNoSpd" — та же цель Размера, но заведомо НЕ двигающая SPD
  // (Absurdly Fat/Абсурдно Толстый: «+1 Размер, не влияя на SPD»,
  // rules/character.mjs держит её отдельным аккумулятором от sizeMod).
  if (entry.charKey === "size") return "system.sizeMod";
  if (entry.charKey === "sizeNoSpd") return "system.sizeModNoSpd";
  const field = (entry.field || "total") === "bonus" ? "bonusFx" : "totalFx";
  return `system.characteristics.${entry.charKey}.${field}`;
}

// ── Незавершённые сохранения Механики (wdbc-kntg) ───────────────────────────
// Каждый обработчик панели Конструктора устроен одинаково: прочитать
// getItemMechanics → поправить копию → сохранить НАБОР ГРУПП ЦЕЛИКОМ. Чтение
// синхронное, запись асинхронная (setFlag идёт на сервер), очереди между ними
// не было — и два быстрых клика подряд успевали прочитать одни и те же старые
// данные. Второй перезаписывал набор без правки первого, и галочка молча
// пропадала: найдено живой проверкой гейта «Когда Качество», но касалось всех
// обработчиков разом (Тир Ран, Покровитель, Состояние, поля самих записей).
//
// Лечится в одном месте на всех: пока сохранение не подтверждено, чтение
// отдаёт уже записанное значение отсюда, а сами сохранения выстраиваются в
// цепочку по предмету. Запись живёт ровно до конца своего сохранения — дальше
// свежие данные лежат в самом документе, и подмена больше не нужна.
const _mechPending = new Map();

/** Ключ предмета для очереди: uuid у настоящего документа, id у тестовых моков. */
const mechPendingKey = item => item?.uuid || item?.id || item;

/** Нормализованный список групп механики предмета (только чтение). */
export function getItemMechanics(item) {
  const pending = _mechPending.get(mechPendingKey(item));
  if (pending) return pending.groups;
  const arr = item.getFlag(FLAG, "mechanics");
  return Array.isArray(arr) ? arr : [];
}

/**
 * Рекурсивный поиск группы по id — ищет и среди верхнеуровневых групп, и
 * внутри вложенных подгрупп (entry.kind==="group" → entry.group), на любую
 * глубину. Id всегда уникальны (randomID()), поэтому неоднозначности нет.
 */
export function findMechGroup(groups, groupId) {
  for (const g of groups || []) {
    if (g.id === groupId) return g;
    for (const e of g.entries || []) {
      if (e.kind === "group" && e.group) {
        const found = findMechGroup([e.group], groupId);
        if (found) return found;
      }
    }
  }
  return null;
}

/** Рекурсивный поиск записи по (groupId, entryId) — см. findMechGroup(). */
export function findMechEntry(groups, groupId, entryId) {
  const g = findMechGroup(groups, groupId);
  return g ? (g.entries || []).find(e => e.id === entryId) || null : null;
}

/**
 * Поиск записи ПО ОДНОМУ entryId, без groupId — на любую глубину вложенности
 * подгрупп. Id уникальны (randomID()), см. findMechGroup(). Нужен
 * kind-outcome.mjs::resolveKindOutcome (wdbc-1rno): эффект scriptTrigger
 * несёт только entryId (чистые данные, без ссылки на группу — тот же
 * принцип, что у grantItem/uuid), группу для него никто не отслеживал.
 */
export function findMechEntryById(groups, entryId) {
  for (const g of groups || []) {
    for (const e of g.entries || []) {
      if (e.id === entryId) return e;
      if (e.kind === "group" && e.group) {
        const found = findMechEntryById([e.group], entryId);
        if (found) return found;
      }
    }
  }
  return null;
}

// ── Кэш компендиумов «Снаряжения» — для дропдауна kind:"equipment" режима
// «Непосредственно предмет» (buildEntryFieldsHtml — синхронная сборка HTML,
// pack.getIndex() асинхронный, поэтому читаем заранее построенный кэш, тот
// же приём, что PACKS/CACHE в module/apps/origin-shared.mjs). ──────────────
let _equipIndex = null;   // { [pack]: [{uuid, name, img}] }

async function _refreshEquipmentIndex() {
  const out = {};
  for (const { pack: id } of GRANTABLE_CATEGORIES) {
    const pack = game.packs.get(`warhammer-dbc.${id}`);
    if (!pack) { out[id] = []; continue; }
    const index = await pack.getIndex();
    out[id] = index.contents
      .map(it => ({ uuid: `Compendium.warhammer-dbc.${id}.${it._id}`, name: it.name, img: it.img }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }
  _equipIndex = out;
}

/** Кэш строится после готовности мира и обновляется при правках компендиумов снаряжения. */
export function initEquipmentIndex() {
  Hooks.once("ready", () => _refreshEquipmentIndex());
  const packIds = new Set(GRANTABLE_CATEGORIES.map(c => `warhammer-dbc.${c.pack}`));
  for (const h of ["createItem", "deleteItem", "updateItem"])
    Hooks.on(h, doc => { if (doc?.pack && packIds.has(doc.pack)) _refreshEquipmentIndex(); });
}

/**
 * <optgroup> по категориям для дропдауна режима «Непосредственно предмет».
 * onlyPacks — сузить список паков (интегральной атакой может быть только
 * оружие: её кладут в руки боевому HUD, а он умеет бросать лишь weapon).
 */
function equipmentOptionsHtml(selectedUuid, onlyPacks = null) {
  if (!_equipIndex) return `<option value="">— компендиумы ещё загружаются, переоткройте лист —</option>`;
  const cats = onlyPacks ? GRANTABLE_CATEGORIES.filter(c => onlyPacks.includes(c.pack)) : GRANTABLE_CATEGORIES;
  return cats.map(({ pack, label }) => {
    const items = _equipIndex[pack] || [];
    if (!items.length) return "";
    const opts = items.map(it => optHtml(it.uuid, it.name, it.uuid === selectedUuid)).join("");
    return `<optgroup label="${esc(label)}">${opts}</optgroup>`;
  }).join("");
}

export function blankMechEntry(kind = "characteristic") {
  return {
    id: foundry.utils.randomID(), kind,
    // group — вложенная И/ИЛИ подгруппа (см. шапку файла), только у kind:"group".
    group: kind === "group" ? blankMechGroup("AND") : null,
    // corruption (op — общее поле с characteristic)
    corruptionValue: "1",
    // необязательные: «не выше N», «только если Порча < N», «иначе» (corruption-entry.mjs)
    corruptionCap: "", corruptionIfBelow: "", corruptionElse: "",
    // wounds (op — общее поле)
    woundsValue: "1",
    // cohesion (op — общее поле)
    cohesionRole: "any", cohesionValue: "1",
    // characteristic
    charKey: "s", field: "total", op: "add", value: 1,
    // trait/talent
    sourceUuid: "", sourceName: "", sourceImg: "", sourceHasRating: false, rating: "", specialization: "",
    // «Миньон Хаоса» — один Талант на двадцать разных слуг (стр. 111): пара
    // «группа + сила» решает и уровень Таланта, и что покажет блок в СОЦИУМе.
    minionGroup: "", minionTier: "",
    // skill / rollmod — specKey:"__choice__" => specChoiceKeys (кандидаты) и
    // specChoiceCount (сколько РАЗНЫХ из них берёт актор при получении,
    // см. resolveEntrySpecChoice): «Общие знания (любые 4)».
    skillScope: "plain", skillKey: "", specKey: "", specialty: "",
    specChoiceKeys: [], specChoiceCount: 1, rank: "untrained",
    // grantsMastery (wdbc-2n5t, wdbc-shr находка 8): пропущен в исходном
    // наборе полей — новая запись рождалась вовсе БЕЗ этого поля (undefined),
    // а не с явным false. undefined и false одинаково «не отмечено» для
    // чекбокса и для applyMechEntry/describeMechEntry — заметного визуального
    // бага это не давало, но isEntryComplete и любая другая проверка
    // Object.hasOwn(entry, "grantsMastery") расходилась бы с записями,
    // прошедшими через сохранение (saveMech пишет false после первого же
    // change-события .grant-entry-grants-mastery). Объявлено явно, как и
    // остальные булевы поля выше (sourceHasRating и т.п.).
    grantsMastery: false,
    // weight
    weightScope: "all", weightMode: "kg", weightValue: 1,
    // movement (op — общее поле)
    movementTarget: "spd", movementValue: 1,
    // armour (op — общее поле): "all" = все шесть локаций разом
    armourLocation: "body", armourValue: 1,
    // absorption (op — общее поле): "vsType:<тип>" | "vsSubtype:<подвид>"
    absorptionTarget: "", absorptionValue: 1,
    // shieldSubtype (wdbc-q0q8) — только для предметов type:"forcefield":
    // читается НАПРЯМУЮ с самого предмета в момент броска щита
    // (combat/damage.mjs::_rollActiveShield), не создаёт синтетический
    // ActiveEffect на акторе (не входит в DURABLE_MECH_KINDS). mode:"exclude"
    // — щит вообще не срабатывает против этого подвида (Нерушимая Лента);
    // mode:"override" — на бросок ПРОТИВ этого подвида рейтинг щита заменяется
    // на shieldSubtypeRatingMax вместо currentRating, не складывается с ним
    // (Морозное Сердце: 1-25 обычно, 1-75 против E(Fl)).
    shieldSubtypeMode: "exclude", shieldSubtypeKey: "", shieldSubtypeRatingMax: 0,
    // shieldVsCondition (wdbc-5knb) — тоже только для type:"forcefield", тоже
    // ЖИВОЙ запрос (см. шапку файла): читается rollShieldAgainstConditionTick
    // (combat/damage.mjs) в момент ТИКА Состояния, а не попадания. Успех
    // снимает Состояние целиком, не только текущий тик.
    shieldVsConditionKey: "",
    // shieldArmorGate (wdbc-giae) — тоже только для type:"forcefield", тоже
    // ЖИВОЙ запрос, без собственных полей (присутствие записи — сам флаг):
    // читается _rollActiveShield (combat/damage.mjs) при выборе активного
    // щита против конкретного попадания. См. шапку файла.
    // burningGrace (wdbc-3pv5) — armorMod ИЛИ forcefield, живой запрос без
    // полей (присутствие записи — сам флаг): читается hasBurningGraceCapability
    // (combat/damage.mjs) из ensureBurningGrace (combat/condition-ticks.mjs).
    // terrainIgnore
    ignoreTerrainProps: [],
    // counterAttack — «Встречная атака» (wdbc-2wy7): живой запрос, читается в
    // момент атаки против владельца (module/combat/counter-attack.mjs), при
    // получении предмета ничего не делает. ccDamage — формула урона (кубы +
    // S.b/T.b/…, тот же парсер, что у оружия — см. CC_DAMAGE_HINT).
    ccDamage: "1d5", ccPen: 0, ccDamageType: "rending", ccDamageSubtype: "", ccTearing: false, ccShocking: false,
    ccOnMiss: true, ccOnUnarmedOrGrapple: true, ccLabel: "",
    // attackProp — «Свойство атаки» (wdbc-rmrm9): живой запрос, читается в
    // момент атаки владельца (module/rules/item-rules.mjs), при получении
    // предмета ничего не делает. apRating/apRating2 — число или формула
    // (та же нотация, что у ccDamage — MECH_FORMULA_HINT/CC_DAMAGE_HINT).
    // apTargetPsyker — свойство только против цели-псайкера (wdbc-1rno.10).
    apScope: "unarmed", apKey: "", apRating: "", apRating2: "", apTargetPsyker: false,
    // charRecovery — «Восстановление урона в Характеристики» (wdbc-x1nz.2.83):
    // живой запрос, читается rules/char-loss.mjs::actorRecoveryPolicy() через
    // rules/item-rules.mjs, при получении предмета ничего не делает.
    // crTargets — ключи Характеристик (пусто ⇒ ничего не выбрано, запись
    // считается незаполненной, см. isEntryComplete); "all" в массиве — та же
    // область "all", что у книжных источников (все Характеристики разом).
    crTargets: [], crMode: "block", crHours: 1,
    // reroll — «Переброс»: живой запрос, читается в момент броска
    // (module/rules/item-rules.mjs), при получении предмета ничего не делает.
    rerollScope: "all", rerollChar: "ag", rerollMode: "keepBest",
    // testMod — «Модификатор теста»: тот же живой запрос, области общие
    // с «Перебросом» (rerollChar/skillKey переиспользуются как уточнение).
    // modAuto — «сам, без галочки» (rules/item-rules.mjs, wdbc-6rjtc.8).
    modScope: "all", modValueMode: "flat", modCharBonus: "inf", modAuto: false,
    // Область «power» у reroll/testMod: пусто — любая манифестация, имя —
    // только эта психосила (wdbc-4umq: поле объявлено, как у сохранённых записей).
    powerName: "",
    // reroll: чей бросок перебрасывается — свой или навязанный цели.
    rerollWho: "self",
    // capability — имя возможности из constants/capabilities.mjs
    capabilityKey: "",
    // capability cost (wdbc-1dc8): пусто — бесплатно, иначе кнопка «Потратить»
    // на листе актора списывает эту цену из пула при использовании
    // (module/combat/capability-cost.mjs — pool не адрес хранения, три
    // термина делят одно и то же поле актора, см. заголовок файла).
    capabilityCostPool: "", capabilityCostAmount: 1,
    // capability, второй режим (wdbc-zk69): «Навык/Талант/Характеристика
    // всегда Дружественный/Враждебный, независимо от Покровительства»
    // (Африэль/Эльданар/Серый Человек). capabilityMode переключает автор —
    // читается им, а не заполненностью полей (module/rules/item-rules.mjs),
    // иначе переключение назад на "flag" оставляло бы «висячий» override.
    capabilityMode: "flag", capabilityAptScope: "skill",
    capabilityAptMatch: "", capabilityAptAlign: "ally",
    // fatigue — каскад: действие → характеристика (см. шапку файла)
    fatigueAction: "threshold", fatigueThresholdChar: "t",
    // condition — Состояние (wdbc-tl0f): каскад «режим → уточнение».
    // condLevel читается только режимом "apply" и только у Состояний со
    // счётчиком; condMitigate — только режимом "mitigate".
    condKey: "", condMode: "apply", condLevel: "1", condMitigate: "ignore",
    // Срок (wdbc-uqco) — отдельно от силы: у Состояния со счётчиком «уровни»
    // condLevel означает СИЛУ, а сколько оно держится — вот это. Пустая
    // единица = срока нет, Состояние висит до ручного снятия, как раньше.
    condDurationValue: "1", condDurationUnit: "",
    // equipment
    equipMode: "direct", equipQty: 1,
    equipSourceUuid: "", equipSourceName: "", equipSourceImg: "",
    equipCategoryPack: "weapons", equipWeaponType: "", equipWeaponProp: "",
    equipArmorType: "", equipMaxAvailability: 5,
    // Качество выданного («Narthecium (Good.Q)») и фильтры небоевых паков:
    // ступень Таланта, потолок Пси-Рейтинга.
    equipQuality: "common", equipTalentTier: "", equipMaxPsyRating: "", equipImplantCategory: "",
    // Δ к ПР врождённой психосилы у КОПИИ, которую получает актор (equipMode
    // "direct") — оригинал в компендиуме не трогается, см. wdbc-gzuf.
    equipPrRequiredDelta: 0,
    // Бюджет выбора (rules/pick-budget.mjs): штуками или опытом.
    equipBudgetMode: "count", equipBudgetValue: 1,
    // loyalty — тип миньона ("" = любой), знак и величина (см. шапку файла)
    loyaltyMinionType: "", loyaltyOp: "add", loyaltyValue: 1,
    // aura — «X метров вокруг актора» (module/regions/auras.mjs); grant —
    // предмет, перетащенный в ту же drop-зону, что у trait/talent
    // (sourceUuid/sourceName/sourceImg), но БЕЗ ограничения по типу и БЕЗ
    // смены kind при дропе (см. _onDropAuraGrant в item-sheet.mjs) — движок
    // ауры клонирует любой предмет по UUID, не только Черту/Талант.
    auraRadius: "1", auraAffects: "allies", auraIncludesSelf: false,
    // immuneTraitNames (wdbc-995w) — через запятую, имена Черт/Талантов,
    // дающие цели иммунитет к этой ауре (Daemonic Presence: «Daemonic, From
    // Beyond, Machine, Stuff of Nightmares»). Пусто — иммунитета нет ни у кого.
    auraImmuneTraits: "",
    // weaponProp — «Свойство» перетаскивается (weaponPropKey/Label/HasRating[2]),
    // «Новое свойство» — только при weaponPropAction:"replace".
    weaponPropAction: "add",
    weaponPropKey: "", weaponPropLabel: "", weaponPropHasRating: false, weaponPropHasRating2: false,
    weaponPropValue: "1", weaponPropValue2: "0",
    weaponPropNewKey: "", weaponPropNewLabel: "", weaponPropNewHasRating: false, weaponPropNewHasRating2: false,
    weaponPropNewValue: "1", weaponPropNewValue2: "0",
    // script / rollmod (label) / poolMax (value, shared with characteristic)
    label: "", code: "",
    // script — «Частота» кнопки «▶ Запустить» (wdbc-f4jt): "" = без гейта,
    // scriptThrottleMax > 1 — счётчик «до N раз» вместо единичного gate
    // (round/battle/scene/session; "day" считает только 1, см. mechanics.mjs).
    scriptThrottleUnit: "", scriptThrottleMax: 1,
    // script — «Триггер» (wdbc-1rno): "" = только кнопкой «▶ Запустить»
    // (как раньше), "critSuccess"/"critFailure" — автозапуск сразу после
    // подходящего по modScope теста (kind-outcome.mjs), не дожидаясь клика.
    // modScope/rerollChar/skillKey переиспользуются как область — те же поля,
    // что у testMod/failDegMod.
    scriptTrigger: "",
    // script — «При выдаче»: true = код срабатывает сам, когда предмет попал на
    // актора (пассивные записи: стартовое расстройство, флаг Таланта). По умолчанию
    // запись — только кнопка «▶ Запустить»; иначе кнопки с ценой и откатом
    // срабатывали бы при выдаче Черты в Мастере создания.
    scriptOnGrant: false,
    // resourcePool — пул ресурса элитного архетипа (rules/resource-pools.mjs):
    // записи с одним ключом складываются (Черта задаёт пул, Стадии Пакта —
    // прибавки). Живой запрос, при выдаче ничего не пишет.
    resPoolKey: "", resPoolLabel: "", resPoolMax: "", resPoolRefill: "",
    resPoolRoundCap: "", resPoolGainLabel: "", resPoolGainAmount: "",
    resPoolAsInfamy: false, resPoolAsInfamyCap: "", resPoolAsInfamyCor: "", resPoolAsInfamyNote: "",
    resPoolBoostChars: "", resPoolFailChars: "", resPoolFailSkills: "",
    // when — необязательное условие по Геносемени, общее для ЛЮБОГО вида
    // записи (см. entryWhenOk ниже): пустой conditions = применяется всегда.
    // Несколько вариантов в conditions — ИЛИ («legion VII, ИЛИ legion X орден
    // stardragons, ИЛИ legion XIX» — так у Железы Бетчера сразу три линии, где
    // она не работает, одной записью, а не тремя её копиями). negate
    // переворачивает смысл целиком: «выдать этим» ⇄ «выдать всем, КРОМЕ этих».
    when: { negate: false, conditions: [] }
  };
}

export function blankMechGroup(operator = "AND") {
  return { id: foundry.utils.randomID(), operator, entries: [blankMechEntry()] };
}

/** Человекочитаемое описание записи — для превью на листе и диалога выбора ИЛИ. */
export function describeMechEntry(entry) {
  switch (entry.kind) {
    case "corruption": {
      if (entry.corruptionValue === "" || entry.corruptionValue == null) return "Порча: (не задано)";
      const sign = OP_SIGN[entry.op] ?? "+";
      return `Порча: ${sign}${entry.corruptionValue}${corruptionLimitsSuffix(entry)}`;
    }
    case "wounds": {
      if (entry.woundsValue === "" || entry.woundsValue == null) return "Раны: (не задано)";
      const sign = OP_SIGN[entry.op] ?? entry.op;
      return `Раны (максимум): ${sign} ${entry.woundsValue}`;
    }
    case "cohesion": {
      const roleLabel = COHESION_ROLE_OPTIONS.find(r => r.value === entry.cohesionRole)?.label ?? entry.cohesionRole;
      if (entry.cohesionValue === "" || entry.cohesionValue == null) return `Слаженность отряда (${roleLabel}): (не задано)`;
      const sign = OP_SIGN[entry.op] ?? entry.op;
      return `Слаженность отряда (${roleLabel}): ${sign} ${entry.cohesionValue}`;
    }
    case "characteristic": {
      if (!entry.charKey) return "Характеристика: (не выбрана)";
      if (entry.charKey === "initiative") {
        const sign = OP_SIGN[entry.op] ?? entry.op;
        return `Инициатива: ${sign} ${entry.value ?? ""}`;
      }
      if (entry.charKey === "size" || entry.charKey === "sizeNoSpd") {
        const sign = OP_SIGN[entry.op] ?? entry.op;
        const noSpd = entry.charKey === "sizeNoSpd" ? " (без влияния на SPD)" : "";
        return `Размер: ${sign} ${entry.value ?? ""}${noSpd}`;
      }
      const abbr = CHARACTERISTICS[entry.charKey]?.abbr ?? entry.charKey;
      const fieldLabel = entry.field === "bonus" ? "бонус" : "значение";
      const sign = OP_SIGN[entry.op] ?? entry.op;
      return `Характеристика: ${abbr} — ${fieldLabel} ${sign} ${entry.value ?? ""}`;
    }
    case "trait": {
      if (!entry.sourceUuid) return "Черта: (перетащите предмет)";
      const rating = entry.rating !== "" && entry.rating != null ? ` (рейтинг ${entry.rating})` : "";
      // «Deadly Natural Weapons (X, Y)» — атаки выбраны записью (rules/trait-grant.mjs).
      const picked = Array.isArray(entry.integralChosen) && entry.integralChosen.length
        ? `, атаки выбраны: ${entry.integralChosen.length}` : "";
      return `Черта: ${entry.sourceName || "?"}${rating}${picked}`;
    }
    case "talent": {
      if (!entry.sourceUuid) return "Талант: (перетащите предмет)";
      const spec = entry.specialization ? ` (${entry.specialization})` : "";
      const rating = entry.rating !== "" && entry.rating != null ? ` (рейтинг ${entry.rating})` : "";
      return `Талант: ${entry.sourceName || "?"}${spec}${rating}`;
    }
    case "skill": {
      if (entry.specKey === "__choice_any__") {
        const rankLabel = SKILL_RANKS[entry.rank]?.label || entry.rank;
        return `Навык: любой (на выбор актора) — ${rankLabel}${entry.grantsMastery ? " + Талант Mastery" : ""}`;
      }
      if (!entry.skillKey) return "Навык: (не выбран)";
      const def = entry.skillScope === "group" ? GROUP_SKILLS_DEF[entry.skillKey] : SKILLS_DEF[entry.skillKey];
      const label = def?.label || entry.skillKey;
      const spec = entry.skillScope === "group" ? ` (${specChoiceLabel(entry)})` : "";
      const rankLabel = SKILL_RANKS[entry.rank]?.label || entry.rank;
      return `Навык: ${label}${spec} — ${rankLabel}`;
    }
    case "weight": {
      const scopeLabel = WEIGHT_SCOPE_LABELS[entry.weightScope] ?? entry.weightScope;
      if (entry.weightValue === "" || entry.weightValue == null) return `Вес: ${scopeLabel} (не задано)`;
      const sign = Number(entry.weightValue) >= 0 ? "+" : "";
      const unit = entry.weightMode === "index" ? "к индексу S.b+T.b" : "кг";
      return `Вес: ${scopeLabel} ${sign}${entry.weightValue} ${unit}`;
    }
    case "movement": {
      const label = MOVEMENT_TARGET_LABELS[entry.movementTarget] ?? entry.movementTarget;
      if (entry.movementValue === "" || entry.movementValue == null) return `Движение: ${label} (не задано)`;
      const sign = OP_SIGN[entry.op] ?? "+";
      return `Движение: ${label} ${sign}${entry.movementValue}`;
    }
    case "armour": {
      const loc = entry.armourLocation === "all" ? "все локации"
        : entry.armourLocation === "eye" ? "Глаза"
        : (AP_LOCATIONS[entry.armourLocation] ?? entry.armourLocation);
      if (entry.armourValue === "" || entry.armourValue == null) return `Очки Брони: ${loc} (не задано)`;
      const sign = OP_SIGN[entry.op] ?? "+";
      return `Очки Брони: ${loc} ${sign}${entry.armourValue}`;
    }
    case "absorption": {
      const abs = parseAbsorptionTarget(entry.absorptionTarget);
      const absKey = abs?.key;
      const label = !abs ? ""
                  : abs.scope === "vsType" ? (DAMAGE_TYPES[absKey] || absKey)
                  : (DAMAGE_SUBTYPES[absKey]?.label || absKey) + (abs.loc ? ` (${AP_LOCATIONS[abs.loc]})` : "");
      if (!label) return "AP против типа/подвида урона (не задано)";
      if (entry.absorptionValue === "" || entry.absorptionValue == null) return `AP против ${label} (не задано)`;
      const sign = OP_SIGN[entry.op] ?? "+";
      return `AP против ${label}: ${sign}${entry.absorptionValue}`;
    }
    case "shieldSubtype": {
      const subLabel = DAMAGE_SUBTYPES[entry.shieldSubtypeKey]?.label || entry.shieldSubtypeKey;
      if (!subLabel) return "Щит: подвид урона (не задано)";
      return entry.shieldSubtypeMode === "override"
        ? `Щит: против ${subLabel} рейтинг заменяется на 1–${entry.shieldSubtypeRatingMax || 0}`
        : `Щит: не действует против ${subLabel}`;
    }
    case "shieldVsCondition": {
      const condLabel = CONDITIONS_DEF[entry.shieldVsConditionKey]?.label || entry.shieldVsConditionKey;
      if (!condLabel) return "Щит: против тика Состояния (не задано)";
      return `Щит: можно бросить против тика «${condLabel}» — при успехе Состояние снимается целиком`;
    }
    case "shieldArmorGate":
      return "Щит: не срабатывает по локациям без надетой брони (и требует надетой Жёсткой брони на торсе)";
    case "burningGrace":
      return "Горение: пока активен — при поджигании ≤10 урона даёт 1d5 Ходов без эффектов Горения (автоматически)";
    case "resourcePool": {
      if (!entry.resPoolKey) return "Пул ресурса: (не задан ключ)";
      const name = entry.resPoolLabel || KNOWN_RESOURCE_POOLS[entry.resPoolKey]?.label || entry.resPoolKey;
      const parts = [];
      if (String(entry.resPoolMax ?? "").trim()) parts.push(`максимум ${/^-/.test(String(entry.resPoolMax)) ? "" : "+"}${entry.resPoolMax}`);
      if (String(entry.resPoolRoundCap ?? "").trim()) parts.push(`за Раунд +${entry.resPoolRoundCap}`);
      if (entry.resPoolRefill) parts.push(`восполняется ${RESOURCE_REFILL_UNITS[entry.resPoolRefill] ?? entry.resPoolRefill}`);
      if (String(entry.resPoolGainAmount ?? "").trim()) parts.push(`${entry.resPoolGainLabel || "пополнение"} +${entry.resPoolGainAmount}`);
      if (entry.resPoolAsInfamy) parts.push("как Очки Бесчестия");
      if (String(entry.resPoolAsInfamyCap ?? "").trim()) parts.push(`как Бесчестие за Раунд +${entry.resPoolAsInfamyCap}`);
      if (entry.resPoolBoostChars) parts.push(`+10 к тестам ${entry.resPoolBoostChars}`);
      if (entry.resPoolFailChars) parts.push(`провал ${entry.resPoolFailChars} → Успех`);
      if (entry.resPoolFailSkills) parts.push(`провал теста ${entry.resPoolFailSkills} → Успех`);
      return `Пул «${name}»${parts.length ? `: ${parts.join(", ")}` : ""}`;
    }
    case "terrainIgnore": {
      if (!entry.ignoreTerrainProps?.length) return "Ландшафт: игнорировать (не выбрано)";
      const labels = entry.ignoreTerrainProps.map(k => TERRAIN_PROP_LABELS[k] || k);
      return `Ландшафт: игнорирует — ${labels.join(", ")}`;
    }
    case "counterAttack": {
      if (!String(entry.ccDamage ?? "").trim()) return "Встречная атака: (формула урона не задана)";
      const triggers = [];
      if (entry.ccOnMiss) triggers.push("промах противника в рукопашной");
      if (entry.ccOnUnarmedOrGrapple) triggers.push("безоружная атака/Захват против владельца");
      const sub = DAMAGE_SUBTYPES[entry.ccDamageSubtype]?.book;
      const dt = (DAMAGE_TYPES[entry.ccDamageType] || entry.ccDamageType) + (sub ? ` ${sub}` : "");
      const tear = entry.ccTearing ? ", Рвущее" : "";
      const shock = entry.ccShocking ? ", Шокирующее" : "";
      const label = entry.ccLabel ? `«${entry.ccLabel}» ` : "";
      return `Встречная атака: ${label}${entry.ccDamage} ${dt}, Проб. ${entry.ccPen ?? 0}${tear}${shock} — ${
        triggers.length ? triggers.join(" / ") : "(триггер не выбран)"}`;
    }
    case "attackProp": {
      const scopeLabel = AP_SCOPE_LABELS[entry.apScope] || entry.apScope;
      if (!scopeLabel) return "Свойство атаки: (область не выбрана)";
      const def = WEAPON_PROPERTIES[entry.apKey];
      if (!def) return `Свойство атаки: ${scopeLabel} — (свойство не выбрано)`;
      const ratings = [entry.apRating, entry.apRating2].filter(v => String(v ?? "").trim() !== "");
      const ratingStr = ratings.length ? ` (${ratings.join("/")})` : "";
      const vsPsyker = entry.apTargetPsyker ? " (только по псайкерам)" : "";
      return `Свойство атаки: ${scopeLabel} — ${def.label}${ratingStr}${vsPsyker}`;
    }
    case "charRecovery": {
      if (!Array.isArray(entry.crTargets) || !entry.crTargets.length) return "Восстановление урона в Характеристики: (не выбрано)";
      const targetLabel = entry.crTargets.includes("all")
        ? "Все Характеристики"
        : entry.crTargets.map(k => CHARACTERISTICS[k]?.label || k).join(", ");
      const modeLabel = entry.crMode === "period"
        ? `восстанавливается раз в ${Number(entry.crHours) || 1} ч. (вместо раза в час)`
        : "не восстанавливается, пока предмет активен";
      return `Восстановление урона в Характеристики: ${targetLabel} — ${modeLabel}`;
    }
    case "capability": {
      if (entry.capabilityMode === "aptOverride") {
        if (!entry.capabilityAptMatch) return "Возможность (override склонности): (не задано совпадение)";
        const scopeLabel = CAPABILITY_APT_SCOPE_LABELS[entry.capabilityAptScope] || entry.capabilityAptScope;
        const alignLabel = entry.capabilityAptAlign === "enemy" ? "Враждебный" : "Дружественный";
        return `${scopeLabel} «${entry.capabilityAptMatch}» — ${alignLabel} независимо от Покровительства`;
      }
      if (!entry.capabilityKey) return "Возможность: (не выбрана)";
      const costLabel = entry.capabilityCostPool
        ? ` — цена: ${capabilityCostLabel({ pool: entry.capabilityCostPool, amount: entry.capabilityCostAmount })}`
        : "";
      return `Возможность: ${CAPABILITIES[entry.capabilityKey]?.label || entry.capabilityKey}${costLabel}`;
    }
    case "testMod": {
      const scope = REROLL_SCOPE_LABEL({ ...entry, rerollScope: entry.modScope });
      if (!scope) return "Модификатор теста: (область не выбрана)";
      const multVal = Number(entry.modCharBonusMultiplier) || 1;
      const mult = multVal !== 1 ? `${multVal}×` : "";
      const bonusOf = entry.modCharBonus === "pr" ? "Пси-Рейтинг"
        : entry.modCharBonus === "cor" ? "Порча (Cor.b)"
        : (CHARACTERISTICS[entry.modCharBonus]?.label || entry.modCharBonus);
      const val = entry.modValueMode === "charBonus"
        ? `+${mult}Бонус ${bonusOf}${entry.modCharBonus === "cor" ? " (окр.▲)" : ""}`
        : entry.modValueMode === "masterCharBonus"
        ? `+${mult}Бонус ${bonusOf} ХОЗЯИНА${entry.modCharBonus === "cor" ? " (окр.▲)" : ""}`
        : entry.modValueMode === "halvePenalty"
        ? "½ штрафа (вкл. необученность)"
        : entry.modValueMode === "autoSuccess"
        ? "автоуспех (галочка)"
        : entry.modValueMode === "autoFail"
        ? "автопровал (сам)"
        : entry.modValueMode === "autoFailAsk"
        ? "автопровал (галочка)"
        : entry.modValueMode === "successMul"
        ? `Успехи ×${Number(entry.value) || 2} (галочка)`
        : entry.modValueMode === "formula"
        ? `формула: ${entry.value}`
        : `${Number(entry.value) >= 0 ? "+" : ""}${entry.value}`;
      return `Модификатор теста: ${scope} — ${val}${entry.modAuto ? " (сам)" : ""}`;
    }
    case "failDegMod": {
      const scope = REROLL_SCOPE_LABEL({ ...entry, rerollScope: entry.modScope });
      if (!scope) return "Доп. Провалы при провале: (область не выбрана)";
      const n = Number(entry.value) || 0;
      return `Доп. Провалы при провале: ${scope} — ${n >= 0 ? "+" : ""}${n}`;
    }
    case "reroll": {
      const modeLabel = entry.rerollMode === "keepWorst" ? "худший из двух"
        : entry.rerollMode === "reverse" ? "обратить (десятки ↔ единицы)" : "лучший из двух";
      const scope = REROLL_SCOPE_LABEL(entry);
      return scope ? `Переброс: ${scope} — ${modeLabel}` : "Переброс: (область не выбрана)";
    }
    case "condition": {
      const label = CONDITIONS_DEF[entry.condKey]?.label;
      if (!label) return "Состояние: (не выбрано)";
      const mode = entry.condMode || "apply";
      if (mode === "remove")   return `Состояние: снять «${label}»`;
      if (mode === "immunity") return `Состояние: иммунитет к «${label}» — не накладывается ничем`;
      if (mode === "mitigate") {
        const how = CONDITION_MITIGATE_LABELS[entry.condMitigate === "half" ? "half" : "ignore"];
        return `Состояние: «${label}» — ${how}`;
      }
      const bits = [];
      if (conditionHasLevelInput(entry.condKey)) {
        bits.push(`${conditionCounterLabel(entry.condKey)}: ${entry.condLevel ?? "1"}`);
      }
      const term = conditionEntryTerm(entry);
      const termLabel = durationLabel(term.value, term.unit)
        || (term.unit ? `${term.value} ${term.unit}` : "");
      if (termLabel) bits.push(`на ${termLabel}`);
      if (mode === "onTargetFail") {
        return bits.length
          ? `Состояние: цели при провале теста Сопротивления — «${label}» (${bits.join(", ")})`
          : `Состояние: цели при провале теста Сопротивления — «${label}»`;
      }
      return bits.length
        ? `Состояние: наложить «${label}» (${bits.join(", ")})`
        : `Состояние: наложить «${label}»`;
    }
    case "fatigue": {
      if (entry.fatigueAction !== "threshold") return "Усталость: (действие не выбрано)";
      if (entry.fatigueThresholdChar === "unt") return "Усталость: штрафов нет, пока она не выше рейтинга Unnatural T";
      const charLabel = entry.fatigueThresholdChar === "wp" ? "Воли" : "Стойкости";
      return `Усталость: штраф начинается с Бонуса ${charLabel} (вместо 1)`;
    }
    case "equipment": {
      const qty = Math.max(1, parseInt(entry.equipQty) || 1);
      if (entry.equipMode === "choice") {
        // Подпись автора («Ген-Сплайс: Сенсорная адаптация») понятнее
        // «выбор — «Черты» ×1» — её и видит игрок в окне выбора.
        if (entry.label) return entry.label;
        const cat = entry.equipCategoryPack === EQUIP_ANY_PACK ? EQUIP_ANY_LABEL
          : GRANTABLE_CATEGORIES.find(c => c.pack === entry.equipCategoryPack)?.label ?? entry.equipCategoryPack;
        const bits = [];
        if (entry.equipCategoryPack === "weapons" && entry.equipWeaponType)
          bits.push(coreWeaponTypeFolders().find(f => f.id === entry.equipWeaponType)?.name);
        if (entry.equipCategoryPack === "weapons" && entry.equipWeaponProp) bits.push(WEAPON_PROPERTIES[entry.equipWeaponProp]?.label);
        if (entry.equipCategoryPack === "armor" && entry.equipArmorType) bits.push(ARMOR_TYPES[entry.equipArmorType]);
        const filt = bits.length ? ` (${bits.join(", ")})` : "";
        const r = Number(entry.equipMaxAvailability);
        const avail = Number.isFinite(r) && r < 5 ? `, R ≤ ${r >= 0 ? "+" : ""}${r}` : "";
        return `Снаряжение: выбор — «${cat}»${filt}${avail} ×${qty}`;
      }
      if (!entry.equipSourceUuid) return "Снаряжение: (выберите предмет)";
      const prDelta = Number(entry.equipPrRequiredDelta);
      const prNote = prDelta ? `, ПР ${prDelta > 0 ? "+" : ""}${prDelta}` : "";
      return `Снаряжение: ${entry.equipSourceName || "?"} ×${qty}${prNote}`;
    }
    case "integralAttack": {
      if (!entry.equipSourceUuid) return "Интегральная атака: (выберите оружие)";
      if (entry.equipOptional) return `Интегральная атака по выбору: ${entry.equipSourceName || "?"} — предлагается галочкой при получении`;
      return `Интегральная атака: ${entry.equipSourceName || "?"} — надета всегда, снять и удалить нельзя`;
    }
    case "loyalty": {
      const typeLabel = entry.loyaltyMinionType
        ? (MINION_TYPES[entry.loyaltyMinionType]?.label || entry.loyaltyMinionType)
        : "любой тип";
      if (entry.loyaltyValue === "" || entry.loyaltyValue == null)
        return `Лояльность: (не задано) — миньоны (${typeLabel})`;
      const sign = OP_SIGN[entry.loyaltyOp] ?? "+";
      return `Лояльность: ${sign}${entry.loyaltyValue} миньонам (${typeLabel})`;
    }
    case "aura": {
      const affectsLabel = { allies: "союзникам", enemies: "врагам", all: "всем" }[entry.auraAffects] || "союзникам";
      const selfNote = entry.auraIncludesSelf ? ", включая себя" : "";
      const immuneNote = entry.auraImmuneTraits ? `, кроме ${entry.auraImmuneTraits}` : "";
      if (!entry.sourceUuid) return `Аура: ${entry.auraRadius ?? "?"}м, ${affectsLabel}${selfNote}${immuneNote} (перетащите предмет)`;
      return `Аура: ${entry.auraRadius ?? "?"}м, ${affectsLabel}${selfNote}${immuneNote} → ${entry.sourceName || "?"}`;
    }
    case "rollmod": {
      if (!entry.skillKey) return "Модификатор броска: (не выбран навык)";
      const def = entry.skillScope === "group" ? GROUP_SKILLS_DEF[entry.skillKey] : SKILLS_DEF[entry.skillKey];
      const label = def?.label || entry.skillKey;
      const spec = entry.skillScope === "group" ? ` (${entry.specKey ? specChoiceLabel(entry) : "любая специализация"})` : "";
      const sign = Number(entry.value) >= 0 ? "+" : "";
      const name = entry.label ? `«${entry.label}» ` : "";
      return `Модификатор броска: ${name}${label}${spec} ${sign}${entry.value ?? ""}`;
    }
    case "poolMax": {
      const label = entry.poolTarget === "ablativeWounds" ? "Аблативные Раны"
        : entry.poolTarget === "infamy" ? "Очки Бесчестия (Хаосит)" : "Очки Судьбы или Бесчестья";
      if (entry.value === "" || entry.value == null) return `${label}: (не задано)`;
      const sign = Number(entry.value) >= 0 ? "+" : "";
      return `${label}: ${sign}${entry.value} (максимум)`;
    }
    case "weaponProp": {
      if (!entry.weaponPropKey) return "Оружие: Свойство (перетащите свойство)";
      const action = entry.weaponPropAction || "add";
      if (action === "replace") {
        if (!entry.weaponPropNewKey) return `Оружие: заменить «${entry.weaponPropLabel}» на… (перетащите новое)`;
        const rating = entry.weaponPropNewHasRating ? ` (${entry.weaponPropNewValue ?? "?"})` : "";
        return `Оружие: заменить «${entry.weaponPropLabel}» → «${entry.weaponPropNewLabel}»${rating}`;
      }
      if (action === "increase" || action === "decrease") {
        const sign = action === "increase" ? "+" : "−";
        return `Оружие: «${entry.weaponPropLabel}» рейтинг ${sign}${entry.weaponPropValue ?? "?"}`;
      }
      if (action === "remove") return `Оружие: убрать «${entry.weaponPropLabel}»`;
      const rating = entry.weaponPropHasRating ? ` (${entry.weaponPropValue ?? "?"})` : "";
      return `Оружие: добавить «${entry.weaponPropLabel}»${rating}`;
    }
    case "script": {
      const base = entry.label ? `Код: ${entry.label}` : (entry.code?.trim() ? "Код (без названия)" : "Код: (пусто)");
      const costLabel = entry.capabilityCostPool
        ? ` — цена: ${capabilityCostLabel({ pool: entry.capabilityCostPool, amount: entry.capabilityCostAmount })}`
        : "";
      let withCost = base + costLabel;
      if (entry.scriptTrigger) {
        const scope = REROLL_SCOPE_LABEL({ ...entry, rerollScope: entry.modScope });
        const triggerLabel = entry.scriptTrigger === "critFailure" ? "Критический Провал" : "Критический Успех";
        withCost += ` — авто на ${triggerLabel}${scope ? ` (${scope})` : " (область не выбрана)"}`;
      }
      return withCost;
    }
    case "group": {
      const g = entry.group;
      const entries = g?.entries || [];
      if (!entries.length) return "Вложенная группа: (пусто)";
      const opLabel = g.operator === "OR" ? "ИЛИ" : "И";
      const parts = entries.map(describeMechEntry);
      return `${opLabel}: ${parts.join(g.operator === "OR" ? " / " : ", ")}`;
    }
    default:
      return "?";
  }
}

/** Специализация группового навыка задана: конкретная/своя, либо «по выбору» хотя бы с одним кандидатом. */
function groupSpecOk(e) {
  if (e.specKey === "__choice__") return (e.specChoiceKeys || []).length > 0;
  return !!e.specKey || !!e.specialty;
}

function isEntryComplete(e) {
  const numOk = v => v !== "" && v != null && !Number.isNaN(Number(v));
  // Значение/Рейтинг могут быть формулой mech-formula.mjs ("ag*2",
  // "ceil(cor/2)"), не только голым числом — числовая проверка тогда молча
  // отсеяла бы запись как «не заполнена». mechFormulaTotal бросает на
  // синтаксически негодную строку — этого достаточно для проверки полноты,
  // сами величины ({} вместо актора) тут не нужны.
  const formulaOk = v => {
    if (v === "" || v == null) return false;
    if (numOk(v)) return true;
    try { mechFormulaTotal(v, {}); return true; } catch (err) { return false; }
  };
  switch (e.kind) {
    case "corruption":
      return !!(e.corruptionValue && String(e.corruptionValue).trim());
    case "wounds":
      return !!(e.woundsValue && String(e.woundsValue).trim());
    case "cohesion":
      return !!e.cohesionRole && !!(e.cohesionValue && String(e.cohesionValue).trim());
    case "characteristic":
      return !!e.charKey && formulaOk(e.value);
    case "trait": case "talent":
      return !!e.sourceUuid;
    case "skill":
      // "__choice_any__" (wdbc-2n5t) — Навык целиком на выбор актора при
      // выдаче, автор его не указывает: skillKey/skillScope тут заведомо
      // пусты, это не незаполненность записи.
      if (e.specKey === "__choice_any__") return true;
      if (!e.skillKey) return false;
      if (e.skillScope === "group" && !groupSpecOk(e)) return false;
      return true;
    case "weight":
      return !!e.weightScope && formulaOk(e.weightValue);
    case "movement":
      return !!e.movementTarget && formulaOk(e.movementValue);
    case "armour":
      return !!e.armourLocation && formulaOk(e.armourValue);
    case "absorption":
      return !!parseAbsorptionTarget(e.absorptionTarget) && formulaOk(e.absorptionValue);
    case "shieldSubtype":
      if (!e.shieldSubtypeKey) return false;
      return e.shieldSubtypeMode === "override" ? Number(e.shieldSubtypeRatingMax) > 0 : true;
    case "shieldVsCondition":
      return SHIELD_VS_CONDITION_KEYS.includes(e.shieldVsConditionKey);
    case "shieldArmorGate":
      return true; // без полей — сама запись и есть флаг, нечему быть незаполненным
    case "burningGrace":
      return true; // без полей — сама запись и есть флаг, нечему быть незаполненным
    case "resourcePool":
      return !!String(e.resPoolKey ?? "").trim();
    case "terrainIgnore":
      return Array.isArray(e.ignoreTerrainProps) && e.ignoreTerrainProps.length > 0;
    case "counterAttack":
      return !!String(e.ccDamage ?? "").trim() && !!(e.ccOnMiss || e.ccOnUnarmedOrGrapple);
    case "attackProp":
      return !!e.apScope && !!e.apKey && !!WEAPON_PROPERTIES[e.apKey];
    case "charRecovery":
      if (!Array.isArray(e.crTargets) || !e.crTargets.length) return false;
      return e.crMode === "period" ? numOk(e.crHours) && Number(e.crHours) > 0 : true;
    case "fatigue":
      return e.fatigueAction === "threshold" && !!e.fatigueThresholdChar;
    case "condition":
      // Величина проверяется только там, где она вообще есть: у Состояния без
      // счётчика пустой condLevel — не незаполненность записи.
      if (!e.condKey || !CONDITIONS_DEF[e.condKey]) return false;
      // onTargetFail несёт те же поля величины/срока, что apply — проверяется
      // так же, не как immunity/remove/mitigate ниже (только condKey).
      if (!["apply", "onTargetFail"].includes(e.condMode || "apply")) return true;
      // Сила проверяется только там, где она вообще есть; срок — только если
      // автор его задал (единица непуста). Ни то ни другое не обязательно:
      // «Повален» без срока и без уровня — полноценная запись.
      if (conditionHasLevelInput(e.condKey) && !formulaOk(e.condLevel)) return false;
      if (e.condDurationUnit && !formulaOk(e.condDurationValue)) return false;
      return true;
    case "reroll":
      if (e.rerollScope === "char")  return !!e.rerollChar;
      if (e.rerollScope === "skill") return !!e.skillKey;
      return !!e.rerollScope;
    case "testMod":
      if (e.modScope === "char")  return !!e.rerollChar;
      if (e.modScope === "skill") return !!e.skillKey;
      // power не требует имени — «power» само по себе валидная область (см. item-rules.mjs::scopeTarget).
      if (["halvePenalty", "autoSuccess", "autoFail", "autoFailAsk"].includes(e.modValueMode)) return !!e.modScope;
      if (e.modValueMode === "charBonus" || e.modValueMode === "masterCharBonus") return !!e.modCharBonus;
      if (e.modValueMode === "formula") return !!e.modScope && formulaOk(e.value);
      return !!e.modScope && numOk(e.value);
    case "failDegMod":
      if (e.modScope === "char")  return !!e.rerollChar;
      if (e.modScope === "skill") return !!e.skillKey;
      return !!e.modScope && numOk(e.value);
    case "capability":
      return e.capabilityMode === "aptOverride"
        ? !!e.capabilityAptScope && !!String(e.capabilityAptMatch || "").trim()
        : !!e.capabilityKey;
    case "equipment":
      if (!numOk(e.equipQty) || Number(e.equipQty) <= 0) return false;
      return e.equipMode === "choice" ? !!e.equipCategoryPack : !!e.equipSourceUuid;
    case "integralAttack":
      return !!e.equipSourceUuid;
    case "loyalty":
      return numOk(e.loyaltyValue);
    case "rollmod":
      if (!e.skillKey) return false;
      if (e.skillScope === "group" && !groupSpecOk(e)) return false;
      return numOk(e.value);
    case "poolMax":
      return formulaOk(e.value);
    case "aura":
      return formulaOk(e.auraRadius) && !!e.sourceUuid;
    case "weaponProp":
      if (!e.weaponPropKey) return false;
      if (e.weaponPropAction === "replace") return !!e.weaponPropNewKey;
      return true;
    case "script":
      if (!(e.code && e.code.trim())) return false;
      if (!e.scriptTrigger) return true;
      if (e.modScope === "char")  return !!e.rerollChar;
      if (e.modScope === "skill") return !!e.skillKey;
      return !!e.modScope;
    case "group":
      return !!(e.group?.entries || []).some(isEntryComplete);
    default:
      return false;
  }
}

/**
 * Человекочитаемое описание entry.when — суффикс к превью записи (пусто, если
 * условий нет). `item` — источник записи, только ради имён строк субмутации
 * (сама таблица живёт в его system.benefit, entryWhenOk смотрит только на
 * label — а тут для читаемости хочется ещё и название).
 */
function describeMechWhen(when, item = null) {
  const parts = [];
  const conditions = whenConditions(when);
  if (conditions.length) {
    const names = conditions.map(c => {
      const lg = getLegion(c.legion);
      const ch = c.chapter ? getChapter(c.legion, c.chapter) : null;
      const base = ch ? `${lg?.num ?? c.legion} ${ch.name}` : `${lg?.num ?? c.legion} ${lg?.name ?? c.legion}`;
      return c.ageAtLeast ? `${base}, Возраст ≥ ${c.ageAtLeast}` : base;
    });
    parts.push(`Геносемя ${when.negate ? "≠" : "="} ${names.join(" или ")}`);
  }
  const subs = whenSubmutations(when);
  if (subs.length) {
    const table = item?.type === "mutation" ? parseSubmutations(item.system?.benefit || "").entries : [];
    const names = subs.map(label => {
      const e = table.find(x => x.label === label);
      return e ? `${label} — ${e.name}` : label;
    });
    parts.push(`субмутация ${when?.negateSub ? "≠" : "="} ${names.join(" или ")}`);
  }
  const ts = whenTalentSpec(when);
  if (ts) parts.push(`Талант ${when?.negateTalent ? "≠" : "="} ${ts.name} (${ts.specialization})`);
  const tiers = whenWoundTier(when);
  if (tiers.length) {
    const names = tiers.map(t => WOUND_TIER_LABELS[t] || t);
    parts.push(`Тир Ран ${when?.negateWoundTier ? "≠" : "="} ${names.join(" или ")}`);
  }
  if (when?.requireRage) parts.push(`Ярость ${when?.negateRage ? "≠" : "="} да`);
  if (when?.requireActivated) parts.push("включено до конца боя/сцены");
  const gods = whenPatronGod(when);
  if (gods.length) {
    const names = gods.map(k => WARP_GODS_MAP[k]?.label || k);
    parts.push(`Покровитель ${when?.negatePatronGod ? "≠" : "="} ${names.join(" или ")}`);
  }
  if (when?.requireSealedArmour) parts.push(`Герметичная броня ${when?.negateSealedArmour ? "≠" : "="} да`);
  const condKeys = whenCondition(when);
  if (condKeys.length) {
    const names = condKeys.map(k => CONDITIONS_DEF[k]?.label || k);
    parts.push(`Состояние ${when?.negateCondition ? "≠" : "="} ${names.join(" или ")}`);
  }
  const quals = whenQuality(when);
  if (quals.length) {
    const names = quals.map(k => ITEM_QUALITY[k]?.abbr || k);
    parts.push(`Качество ${when?.negateQuality ? "≠" : "="} ${names.join(" или ")}`);
  }
  const chosenLabels = whenChosenEffect(when);
  if (chosenLabels.length) {
    parts.push(`Выбранный эффект Best.Q ${when?.negateChosenEffect ? "≠" : "="} ${chosenLabels.join(" или ")}`);
  }
  // Связка видна в сводке: «ИЛИ» между условиями меняет смысл записи целиком,
  // и молчать о нём в описании значит показывать не то, что записано.
  const join = when?.anyOf ? " ИЛИ " : "; ";
  return parts.length ? ` · Когда: ${parts.join(join)}` : "";
}

/**
 * Находит исходный документ Черты/Таланта по сохранённому UUID; если он
 * недоступен (напр. UUID указывал на embedded-предмет конкретного актора,
 * которого с тех пор удалили/переименовали) — тот же приём отказоустойчивости,
 * что и у buildTraits()/buildTalents() в module/apps/homeworlds.mjs: ищем по
 * имени в соответствующей библиотеке (warhammer-dbc.traits/.talents).
 */
async function resolveMechSource(entry) {
  if (entry.sourceUuid) {
    const doc = await fromUuid(entry.sourceUuid).catch(() => null);
    if (doc) return doc;
  }
  if (!entry.sourceName) return null;
  const packIds = entry.kind === "trait" ? TRAIT_LIB_PACKS : TALENT_LIB_PACKS;
  const norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  for (const packId of packIds) {
    const pack = game.packs.get(packId);
    if (!pack) continue;
    const index = await pack.getIndex();
    const hit = index.find(e => norm(e.name) === norm(entry.sourceName)
      || norm(e.name.split("/")[0]) === norm(entry.sourceName.split("/")[0]));
    if (hit) return pack.getDocument(hit._id);
  }
  return null;
}

/**
 * Черта-шаблон «(X)» несёт эффект, равный своему рейтингу — так заведён пак
 * (проверено на всех шести параметрических Чертах с эффектами). Выдача с другим
 * рейтингом обязана двигать и эффект: иначе рейтинг остаётся только в тексте, а
 * «Сверхъест. Сила (4)» даёт +1, как шаблонная единица.
 *
 * Меняются ТОЛЬКО числа, равные рейтингу шаблона. Всё прочее к рейтингу
 * отношения не имеет: у «Машины (3)» броня равна рейтингу, а порог теста — нет.
 *
 * @param {object} data   копия документа Черты (src.toObject()), правится на месте
 * @param {number|string} rating  рейтинг выдачи
 * @returns {object} тот же data — для сцепления с вызовом
 */
/** Рейтинг — чистый кубик («1d5», «d10», «2d10+2»): бросается один раз при выдаче. */
export function isDiceRating(rating) {
  return /^\s*\d*d\d+(\s*[+-]\s*\d+)?\s*$/i.test(String(rating ?? ""));
}

export function rescaleTraitByRating(data, rating) {
  const base = Number(data?.system?.rating) || 0;
  const next = Number(rating) || 0;
  if (!base || !next || base === next) return data;
  const swap = v => (Number(v) === base ? next : v);

  for (const eff of data.effects || [])
    for (const ch of (eff.system?.changes || eff.changes || [])) ch.value = swap(ch.value);

  const e = data.system.effects;
  if (e) {
    for (const k of ["charBonusValue", "armourAll", "fearRating", "sizeMod", "initMod", "speedMod"])
      if (Number(e[k])) e[k] = swap(e[k]);
    for (const cb of [...(e.charBonuses || []), ...(e.charValueBonuses || [])])
      if (cb) cb.value = swap(cb.value);
  }
  return data;
}

// ── Слаженность отряда (kind:"cohesion") ─────────────────────────────────
// squadRoleOf/findMemberSquad переехали в module/rules/squad-roles.mjs
// (wdbc-sk8s) — понадобились ещё и находкам Adjutant/Voice of God.

function cohesionRoleMatches(entryRole, actualRole) {
  if (!actualRole) return false;
  return entryRole === "any" || entryRole === actualRole;
}

/**
 * Пересматривает ВСЕ записи kind:"cohesion" на предметах актора против его
 * ТЕКУЩЕГО членства/поста в отряде — применяет то, что теперь подходит,
 * откатывает то, что перестало (сменился отряд/пост/вышел). Идемпотентно:
 * сверяется с уже применённым flags.warhammer-dbc.cohesionApplied=
 * {squadUuid,amount} на каждом предмете. Вызывается и отсюда (получение
 * предмета), и из Hooks.on("updateActor", ...) в warhammer-dbc.mjs при
 * любом изменении состава/постов ЛЮБОГО отряда — единая точка правды,
 * не разрозненные join/leave-обработчики.
 */
/** Снять с отряда применённую этим предметом Слаженность и стереть флаг. */
async function rollbackAppliedCohesion(item, applied) {
  const oldSquad = await fromUuid(applied.squadUuid).catch(() => null);
  if (oldSquad) {
    const cur = Number(oldSquad.system.cohesion?.base) || 0;
    await oldSquad.update({ "system.cohesion.base": cur - applied.amount });
  }
  await item.unsetFlag(FLAG, "cohesionApplied");
}

export async function reconcileCohesionForActor(actor) {
  if (!actor || !(actor instanceof Actor)) return;
  const squad = findMemberSquad(actor.uuid);
  const role  = squad ? squadRoleOf(squad, actor.uuid) : null;

  for (const item of actor.items) {
    const entry = getItemMechanics(item)
      .flatMap(g => g.entries || [])
      .find(e => e.kind === "cohesion" && isEntryComplete(e));
    const applied = item.getFlag(FLAG, "cohesionApplied");

    // Записи уже нет (напр. Историю комплекта сняли/перебросили —
    // apps/armour-history.mjs вырезает её группу), а Слаженность применена:
    // откат идёт по флагу — в нём есть и отряд, и величина, запись не нужна.
    if (!entry) {
      if (applied?.squadUuid && applied.amount) await rollbackAppliedCohesion(item, applied);
      continue;
    }

    const shouldApply = !!squad && cohesionRoleMatches(entry.cohesionRole, role);
    if (shouldApply && applied?.squadUuid === squad.uuid) continue; // уже верно приложено

    if (applied?.squadUuid && applied.amount) await rollbackAppliedCohesion(item, applied);
    if (!shouldApply) continue;

    const { total } = await evalFormula(entry.cohesionValue);
    const curBase = Number(squad.system.cohesion?.base) || 0;
    const newBase = applyFourOp(curBase, entry.op, total);
    await squad.update({ "system.cohesion.base": newBase });
    await item.setFlag(FLAG, "cohesionApplied", { squadUuid: squad.uuid, amount: newBase - curBase });
  }
}

// ── Коллектор простых ИЛИ/спец-выборов ───────────────────────────────────
// По умолчанию showMechChoiceDialog/showSpecChoiceDialog сами открывают
// Dialog. Вызывающий, который хочет собрать эти выборы в СВОЙ UI (Мастер
// создания персонажа — Этап 3), оборачивает свой вызов в withMechCollector:
// пока коллектор активен, оба диалога отдают выбор ЕМУ вместо Dialog, а он
// сам решает, как и когда его получить (напр. отрисовать строку в форме
// шага и ждать клика). Бюджетные покупки (kind:"equipment" →
// openCompendiumBrowser) коллектор НЕ перехватывает — им нужен полноценный
// экран (дерево компендиума, поиск), в маленькую форму шага не влезают,
// остаются отдельным окном независимо от коллектора.
let _activeMechCollector = null;

/**
 * @param {{choose:(item,entries)=>Promise, chooseSpec:(label,choices,need)=>Promise}} collector
 * @param {() => Promise<any>} fn
 */
export function withMechCollector(collector, fn) {
  const prev = _activeMechCollector;
  _activeMechCollector = collector;
  const restore = () => { _activeMechCollector = prev; };
  return Promise.resolve().then(fn).then(r => { restore(); return r; }, e => { restore(); throw e; });
}

/** Диалог выбора ОДНОЙ специализации из нескольких кандидатов («по выбору»). */
function showSpecChoiceDialog(skillLabel, choices, need = 1) {
  if (_activeMechCollector) return _activeMechCollector.chooseSpec(skillLabel, choices, need);
  return new Promise(resolve => {
    let resolved = false;
    // Одну выбирают радиокнопками, несколько — галочками: у рас сплошь
    // «Общие знания (любые 4)», и там нужны РАЗНЫЕ четыре, а не одна четырежды.
    const many = need > 1;
    const rows = choices.map((c, i) => `<label class="grant-choice-row">
      <input type="${many ? "checkbox" : "radio"}" name="spec-choice" value="${i}" ${!many && i === 0 ? "checked" : ""}/>
      <span>${esc(c.display)}</span></label>`).join("");
    new Dialog({
      title: `Выбор специализации — ${skillLabel}`,
      content: `<div class="wh-grant-choice">
        <p>${many ? `Выберите ${need} разных специализации:` : "Выберите специализацию:"}</p>
        ${rows}
        ${many ? `<p class="grant-choice-count" data-need="${need}"></p>` : ""}</div>`,
      buttons: {
        pick: {
          icon: '<i class="fas fa-check"></i>', label: "Применить",
          callback: html => {
            if (resolved) return;
            const picked = [...html.find('input[name="spec-choice"]:checked')]
              .map(el => choices[parseInt(el.value)]).filter(Boolean);
            resolved = true;
            resolve(many ? picked : (picked[0] ?? null));
          }
        },
        skip: { label: "Пропустить", callback: () => { if (!resolved) { resolved = true; resolve(many ? [] : null); } } }
      },
      default: "pick",
      close: () => { if (!resolved) { resolved = true; resolve(many ? [] : null); } },
      render: html => {
        if (!many) return;
        // Кнопка «Применить» ждёт ровно нужное число: недобор молча съел бы
        // слоты, перебор выдал бы лишнее.
        const btn = html.closest(".app").find('button[data-button="pick"]');
        const upd = () => {
          const n = html.find('input[name="spec-choice"]:checked').length;
          html.find(".grant-choice-count").text(`Выбрано ${n} из ${need}`);
          btn.prop("disabled", n !== need);
        };
        html.find('input[name="spec-choice"]').on("change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 380 }).render(true);
  });
}

/**
 * Диалог настройки «Повтор Таланта — Выбор альтернативного» (rules/
 * duplicate-grants.mjs, talentDuplicatePolicy). Список — уже отфильтрованные
 * кандидаты той же Группы/Ступени, минус имеющиеся. Пусто/отмена → null,
 * вызывающий код фолбэчит на компенсацию опытом.
 */
function showAltTalentDialog(dupName, candidates) {
  const rows = candidates.map((c, i) => `<label class="grant-choice-row">
    <input type="radio" name="alt-talent" value="${i}" ${i === 0 ? "checked" : ""}/>
    <span>${esc(c.name)}</span></label>`).join("");
  return new Promise(resolve => {
    let resolved = false;
    new Dialog({
      title: `Дубль Таланта: ${dupName}`,
      content: `<div class="wh-grant-choice">
        <p>«${esc(dupName)}» уже есть — выберите вместо него другой Талант той же Группы и Ступени:</p>
        ${rows}</div>`,
      buttons: {
        pick: {
          icon: '<i class="fas fa-check"></i>', label: "Выдать",
          callback: html => {
            if (resolved) return;
            const idx = parseInt(html.find('input[name="alt-talent"]:checked').val());
            resolved = true;
            resolve(candidates[idx] ?? null);
          }
        },
        refund: { label: "Компенсировать опытом", callback: () => { if (!resolved) { resolved = true; resolve(null); } } }
      },
      default: "pick",
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  });
}

// Очередь попапов «Дубль Навыка» — сама выдача Механики (applyGroupEntries,
// _applyItemMechanics) для ОДНОГО предмета идёт строго по одной записи за
// раз, но РАЗНЫЕ источники (Раса и Архетип, оба выдают Групповые Навыки)
// применяются независимо друг от друга и не сериализованы между собой —
// см. комментарий у _mechRuns ниже про уже пойманную живьём гонку
// «Геносемя выдала 38 органов вместо 19» (тот же класс бага, для предметов,
// не Навыков). Если оба источника одновременно решат, что их Групповой
// Навык — дубль (ни один ещё не успел записать свой раньше другого), оба
// открывают this Dialog не глядя друг на друга — игрок живьём видел 4 таких
// окна стопкой при Архетипе Пират (2× Общие знания + 2× Ремесло). Очередь
// не устраняет саму гонку определения «дубль ли это» (это отдельная,
// более рискованная правка сериализации между РАЗНЫМИ предметами), но
// гарантирует, что попапы САМИ не открываются кучей — следующий появляется
// только после того, как игрок ответил на предыдущий.
let _altSkillDialogQueue = Promise.resolve();

/**
 * Диалог настройки «Повтор Навыка — Выбор альтернативного» (skillDuplicatePolicy).
 * Групповой Навык (Общие знания и т.п.) — специализация свободным текстом:
 * закрытого списка вариантов книга не даёт. Обычный — выбор другого Навыка
 * из полного списка (candidates от altSkillCandidates). Пусто/отмена → null.
 */
function showAltSkillDialog(dupLabel, opts) {
  const result = _altSkillDialogQueue.then(() => _showAltSkillDialogNow(dupLabel, opts));
  // Не даём одному отменённому/упавшему диалогу застопорить очередь навсегда.
  _altSkillDialogQueue = result.then(() => {}, () => {});
  return result;
}

function _showAltSkillDialogNow(dupLabel, { group, candidates }) {
  const body = group
    ? `<div class="wh-grant-choice">
        <p>«${esc(dupLabel)}» с такой Специализацией уже есть — впишите другую:</p>
        <input type="text" id="alt-skill-spec" class="pm-input pm-wide" placeholder="Новая специализация"/></div>`
    : `<div class="wh-grant-choice">
        <p>«${esc(dupLabel)}» уже на этой или более высокой ступени — выберите другой Навык:</p>
        ${candidates.map((c, i) => `<label class="grant-choice-row">
          <input type="radio" name="alt-skill" value="${i}" ${i === 0 ? "checked" : ""}/>
          <span>${esc(c.label)}</span></label>`).join("")}</div>`;
  return new Promise(resolve => {
    let resolved = false;
    new Dialog({
      title: `Дубль Навыка: ${dupLabel}`,
      content: body,
      buttons: {
        pick: {
          icon: '<i class="fas fa-check"></i>', label: "Выдать",
          callback: html => {
            if (resolved) return;
            resolved = true;
            if (group) {
              const spec = String(html.find("#alt-skill-spec").val() || "").trim();
              resolve(spec ? { specialty: spec } : null);
            } else {
              const idx = parseInt(html.find('input[name="alt-skill"]:checked').val());
              resolve(candidates[idx] ?? null);
            }
          }
        },
        refund: { label: "Компенсировать опытом", callback: () => { if (!resolved) { resolved = true; resolve(null); } } }
      },
      default: "pick",
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  });
}

/**
 * Если у записи skill/rollmod specKey:"__choice__" — просит актора выбрать ОДНУ
 * специализацию из отмеченных GM'ом кандидатов (specChoiceKeys) и возвращает
 * КОПИЮ записи с уже подставленными specKey/specialty; иначе — запись как есть.
 *
 * specKey:"__choice_any__" (wdbc-2n5t) — другая ось выбора: не специализация
 * ВНУТРИ уже зафиксированного автором Навыка/группы (это делает "__choice__"
 * выше), а САМ Навык/группа+специализация — целиком на усмотрение актора, из
 * ПОЛНОГО списка masteryTargets() (rules/mastery-targets.mjs, тот же список,
 * что у ручной покупки Таланта Mastery — «Знания Веков» и подобные мутации
 * дают именно его). Голые группы без специализации исключены из кандидатов:
 * ранг группового Навыка хранится ПОспециальностям (system.groupSkills), класть
 * его некуда без выбранной специальности. entry.skillKey/skillScope автора не
 * важны для этого режима — резолв сам решает и то, и другое по выбору актора,
 * плюс кладёт masteryKey (композитный ключ masteryTargets) — по нему, если
 * entry.grantsMastery, applyMechEntry ниже довыдаёт Талант Mastery на то же.
 *
 * Пропуск диалога (Пропустить/закрыть) → null, вызывающий код не применяет запись.
 */
async function resolveEntrySpecChoice(entry) {
  if (entry.specKey === "__choice_any__") {
    const choices = masteryTargets()
      .filter(t => !t.group || t.spec)
      .map(t => ({ key: t.key, display: t.label }));
    if (!choices.length) return [];
    const picked = await showSpecChoiceDialog("любой Навык", choices, 1);
    if (!picked) return [];
    const target = masteryTarget(picked.key);
    if (!target) return [];
    const resolved = target.group
      ? { ...entry, skillScope: "group", skillKey: target.group, specKey: target.spec,
          specialty: specOptions(target.group).find(s => s.key === target.spec)?.display || target.spec,
          masteryKey: target.key }
      : { ...entry, skillScope: "plain", skillKey: target.key, specKey: "", specialty: "", masteryKey: target.key };
    return [resolved];
  }
  if (entry.specKey !== "__choice__") return [entry];
  const def = GROUP_SKILLS_DEF[entry.skillKey];
  const keys = new Set(entry.specChoiceKeys || []);
  const choices = specOptions(entry.skillKey).filter(c => keys.has(c.key));
  if (!choices.length) return [];
  const need = Math.min(Math.max(1, Number(entry.specChoiceCount) || 1), choices.length);
  const chosen = await showSpecChoiceDialog(def?.label || entry.skillKey, choices, need);
  const list = Array.isArray(chosen) ? chosen : (chosen ? [chosen] : []);
  return list.map(c => ({ ...entry, specKey: c.key, specialty: c.display }));
}

/**
 * Талант «на выбор» (rules/talent-spec-choice.mjs): «Resistance (любые 2)» —
 * варианты берутся у самого Таланта библиотеки, выбранные ложатся одной
 * записью через запятую. Не «на выбор» или список Таланта не перечислим —
 * запись как есть ([entry]); пропуск диалога — [] (Талант не выдаётся, как и
 * пропущенный выбор Навыка).
 */
async function resolveTalentSpecChoice(entry) {
  const need0 = anySpecCount(entry.specialization);
  if (need0 == null) return [entry];
  const src = await resolveMechSource(entry);
  const options = talentSpecOptions(src?.system?.specialization);
  if (!options) return [entry];
  // Русская подпись варианта — тем же словарём, что у Мастера создания.
  // Динамический импорт: creation.mjs через races.mjs сам тянет этот файл.
  let ru = s => s;
  try { ({ ruSpec: ru } = await import("./creation.mjs")); } catch { /* подпись останется английской */ }
  const choices = options.map(o => {
    const r = ru(o);
    return { key: o, display: r && r !== o ? `${o} — ${r}` : o };
  });
  const need = Math.min(need0, choices.length);
  const label = String(src?.name || entry.sourceName || "Талант").split("/").pop().trim();
  const chosen = await showSpecChoiceDialog(label, choices, need);
  const list = Array.isArray(chosen) ? chosen : (chosen ? [chosen] : []);
  if (!list.length) return [];
  return [withPickedSpecs(entry, list.map(c => c.key))];
}

/**
 * Применяет одну запись механики: создаёт ActiveEffect/предмет, правит навык,
 * либо исполняет код. `preAsked` — результат resolveEntrySpecChoice, уже
 * полученный ЗАРАНЕЕ через resolveDirectAsk (Promise.all соседей в
 * applyGroupEntries) — если задан, повторно диалог/коллектор не зовём.
 */
/** Талант с целями «на выбор» (targetChoiceCount): цели спрашивает окно целей, а не выбор специализации. */
function asksTalentTargets(entry) {
  return entry?.kind === "talent" && Number(entry.targetChoiceCount) > 0 && !entry.targets?.length;
}

export async function applyMechEntry(actor, entry, sourceItem, fromChoice = false, applied = new Set(), preAsked = null) {
  // Подгруппа — не запись, а узел И/ИЛИ: отыгрываются её листья, отметку
  // получают тоже они.
  if (entry.kind === "group") {
    await applyGroupEntries(actor, entry.group, sourceItem, applied);
    return;
  }

  // Условие «Когда» не пройдено — запись пропускается БЕЗ отметки applied,
  // чтобы она осталась кандидатом на будущее: сменит актор Геносемя позже
  // (Мастер поправит легион/орден на листе) — следующий прогон Механики её
  // подхватит, а не будет молча считать «уже разобрана и мимо».
  if (!entryWhenOk(actor, entry, sourceItem)) return;

  // Каждая запись отыгрывается по одному разу — Порча не бросается дважды,
  // выданная Черта не приезжает второй копией. Долговечные записи при этом
  // ничего не делают (их эффекты ведёт syncMechanicsEffects), но отметку
  // получают тоже: по ней видно, какая ветка ИЛИ-группы уже выбрана.
  if (applied.has(entry.id)) return;
  applied.add(entry.id);

  if (entry.kind === "skill" || entry.kind === "rollmod") {
    const resolved = preAsked ?? await resolveEntrySpecChoice(entry);
    if (!resolved.length) return;
    // «Любые N» разворачиваются в N записей с уже выбранными специализациями.
    // Отметку о применении несёт каждая своя — иначе вторая и третья сочлись бы
    // за уже применённые и молча пропали.
    if (resolved.length > 1) {
      for (const e of resolved) {
        await applyMechEntry(actor, { ...e, id: `${entry.id}:${e.specKey}` }, sourceItem, fromChoice, applied);
      }
      return;
    }
    entry = resolved[0];
  }

  // Талант с целями «на выбор» (Peer/Hatred/Good Reputation: Придворный, Отступник,
  // Предсказание — dbc-152): игрок выбирает targetChoiceCount целей до выдачи,
  // они ложатся в system.targets (читатели rules/hatred.mjs, social-talents.mjs).
  const askedTargets = asksTalentTargets(entry);
  if (askedTargets) {
    const { promptTargetChoices, targetChoiceLabel } = await import("./target-choice.mjs");
    const src = await resolveMechSource(entry);
    const title = String(src?.name || entry.sourceName || "Талант").split("/").pop().trim();
    const picked = await promptTargetChoices(title, Number(entry.targetChoiceCount), "Выберите, к кому относится Талант");
    if (!picked) return;
    entry = { ...entry, targets: picked, specialization: picked.map(targetChoiceLabel).join(", ") };
  }

  // Талант «любые N» (rules/talent-spec-choice.mjs) — выбор специализаций до
  // выдачи, тем же диалогом/коллектором Мастера, что у Навыков.
  // Цели уже выбраны окном выше — «любая» в специализации была лишь подписью
  // к ним, второй вопрос («Выбор специализации») не задаём (task-eb2d).
  if (entry.kind === "talent" && !askedTargets && anySpecCount(entry.specialization) != null) {
    const resolved = preAsked ?? await resolveTalentSpecChoice(entry);
    if (!resolved.length) return;
    entry = resolved[0];
  }

  if (entry.kind === "corruption") {
    const cur = Number(actor.system.corruption?.value) || 0;
    // «Если Порчи меньше N» (corruptionIfBelow): при Порче ≥ N бросается
    // «иначе» (пусто — запись ничего не даёт); без условия — основная формула.
    const { formula, branch } = planCorruption(entry, cur);
    if (!formula) return;
    let total = 0, roll = null;
    try {
      roll = await new Roll(formula).evaluate();
      total = roll.total;
    } catch (e) {
      total = Number(formula) || 0;
    }
    const rolled = entry.op === "subtract" ? -total : total;
    // «Не выше N» (corruptionCap): прибавка урезается до предела.
    const signed = capCorruptionGain(entry, cur, rolled);
    await actor.update({ "system.corruption.value": Math.max(0, cur + signed) });
    // {pool, amount} — тот же формат, что раньше писали скрипт-шаблоны «± Очки
    // пула»: общий откат в Hooks.on("deleteItem", ...) читает его сам, без
    // отдельной логики для kind:"corruption".
    // Несколько записей на одном предмете складываются: иначе откат снял бы только последнюю.
    const prev = sourceItem.getFlag?.(FLAG, "poolApplied");
    await sourceItem.setFlag(FLAG, "poolApplied", { pool: "corruption",
      amount: signed + (prev?.pool === "corruption" ? Number(prev.amount) || 0 : 0) });
    // Бросок XdY — в чат, для прозрачности (флэт-число просто применяется тихо).
    if (roll && /d\s*\d/i.test(formula)) {
      const note = signed !== rolled ? ` (выпало ${rolled >= 0 ? "+" : ""}${rolled}, предел Cor ${Number(entry.corruptionCap)})` : "";
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: `${sourceItem.name}: Порча ${signed >= 0 ? "+" : ""}${signed}${note}${branch === "else" ? " (Порча уже не меньше порога)" : ""}`
      });
    }
    return;
  }

  if (entry.kind === "wounds") {
    const { total, roll, isDice } = await evalFormula(entry.woundsValue);
    const cur = Number(actor.system.wounds?.max) || 0;
    const newMax = applyFourOp(cur, entry.op, total);
    // Максимум упал ниже текущих Ран — текущие урезаются до нового максимума (возврат QA тред #24, Сердце Кровавого Черепа).
    const curValue = Number(actor.system.wounds?.value) || 0;
    await actor.update({ "system.wounds.max": Math.max(0, newMax),
      ...(curValue > Math.max(0, newMax) ? { "system.wounds.value": Math.max(0, newMax) } : {}) });
    // {amount} — как у poolApplied/charValueApplied, откат в Hooks.on("deleteItem",...).
    await sourceItem.setFlag(FLAG, "woundsApplied",
      { amount: newMax - cur + (Number(sourceItem.getFlag?.(FLAG, "woundsApplied")?.amount) || 0) });
    if (roll && isDice) {
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: `${sourceItem.name}: Раны (максимум) ${newMax - cur >= 0 ? "+" : ""}${newMax - cur}`
      });
    }
    return;
  }

  if (entry.kind === "cohesion") {
    // Вся логика (поиск отряда, роль, откат/применение) — в reconcileCohesionForActor(),
    // она же вызывается при каждом изменении состава/постов отряда.
    await reconcileCohesionForActor(actor);
    return;
  }

  // Характеристика/вес/перемещение — долговечные записи: их эффект заводит и
  // потом ведёт syncMechanicsEffects, чтобы правка на листе доходила до актора
  // (wdbc-473). Здесь остаётся только ИЛИ-ветка: выбранная в диалоге запись в
  // пересборку не попадает, и эффект ей нужен прямо сейчас.
  if (DURABLE_MECH_KINDS.has(entry.kind)) {
    if (fromChoice) await sourceItem.createEmbeddedDocuments("ActiveEffect", [mechEffectData(entry, sourceItem, actor)]);
    return;
  }

  if (entry.kind === "script") {
    // Кнопки «▶ Запустить» при выдаче не срабатывают — только записи с «При выдаче».
    if (entry.scriptOnGrant) await executeItemCode(sourceItem, entry.code, null);
    return;
  }

  if (entry.kind === "resourcePool") {
    // Живой запрос (rules/resource-pools.mjs::resourcePoolDefs) — при выдаче ничего не пишем.
    return;
  }

  if (entry.kind === "terrainIgnore") {
    // Ничего не пишем и не создаём — см. комментарий в шапке файла:
    // ignoredTerrainKeysForActor() читает Механику предмета напрямую, живьём.
    return;
  }

  if (entry.kind === "counterAttack") {
    // Живой запрос, как terrainIgnore выше: module/combat/counter-attack.mjs
    // читает Механику предмета прямо в момент атаки против владельца — писать
    // и откатывать нечего.
    return;
  }

  if (entry.kind === "attackProp") {
    // Живой запрос (wdbc-rmrm9): правила атаки собираются в момент самой
    // атаки — module/rules/item-rules.mjs превращает запись в правило
    // grantWeaponProp (target "weapon:<apScope>" / "attack") — писать и
    // откатывать нечего, ровно как у reroll/testMod ниже.
    return;
  }

  if (entry.kind === "aura") {
    // Ничего не пишем и не создаём здесь — как terrainIgnore выше:
    // flags.warhammer-dbc.aura на предмете (не в этом applied-цикле) ведёт
    // syncAuraFlag ниже, а исполняет её живьём module/regions/auras.mjs.
    return;
  }

  if (entry.kind === "reroll" || entry.kind === "testMod" || entry.kind === "capability" || entry.kind === "failDegMod") {
    // Живой запрос, как terrainIgnore выше: правило собирается в момент броска
    // (rulesFromItemMechanics в module/rules/item-rules.mjs). Писать и
    // откатывать нечего — уйдёт предмет или выключат Локус, и переброс сам
    // перестанет предлагаться. failDegMod (wdbc-1rno) — «Доп. Провалы при
    // провале» (Sentient Cyst/Разумная Циста): тот же живой путь, не
    // применяется молча (см. kind-outcome.mjs::resolveKindOutcome).
    return;
  }

  if (entry.kind === "fatigue") {
    // Тоже живой запрос: fatigueGraceForActor() (rules/fatigue-grace.mjs)
    // читает Механику в момент теста, писать и откатывать нечего.
    return;
  }

  if (entry.kind === "condition") {
    const key = String(entry.condKey || "").trim();
    if (!key || !CONDITIONS_DEF[key]) return;
    const mode = entry.condMode || "apply";
    // Иммунитет, Смягчение и «цели при провале теста Сопротивления» — живой
    // запрос, как fatigue выше: их читают rules/condition-guards.mjs (в момент
    // наложения), rules/item-rules.mjs (в момент броска) и
    // rules/on-target-fail.mjs (в момент финализации делегированного теста,
    // wdbc-tqfj) соответственно. Писать и откатывать нечего.
    if (mode === "immunity" || mode === "mitigate" || mode === "onTargetFail") return;
    if (mode === "remove") {
      const fields = conditionRemoveFields(key);
      if (Object.keys(fields).length) await actor.update(fields);
      return;
    }
    // Наложение идёт через ту же единую точку, что весь остальной код
    // (wdbc-fejd) — вместе с проверкой иммунитета самого получателя: предмет,
    // накладывающий Оглушение на носителя, не должен обходить его же
    // иммунитет к Оглушению, откуда бы тот ни пришёл.
    // Величина и срок — обе формулы mech-formula.mjs, как «Рейтинг» у Черты:
    // «Оглушение на T.b раундов» книга пишет чаще, чем на фиксированное число.
    // Минимум 1: наложенное Состояние со счётчиком 0 по общему договору единой
    // точки считается СНЯТЫМ (conditionAdjustFields), то есть запись бы ничего
    // не сделала, а автор ждал бы обратного.
    const rd = mechRollData(actor);
    const num = (f) => Math.max(1, Math.round(mechFormulaTotalSafe(f ?? "1", rd)));
    const level = conditionHasLevelInput(key) ? num(entry.condLevel) : null;
    const term = conditionEntryTerm(entry);
    // Наложение со сроком идёт через combat/condition-effects.mjs: оно вешает
    // штатную Duration на тот же эффект, что рисует иконку, и само спрашивает
    // иммунитет через единую точку. Без срока — прежний путь, ничего лишнего
    // не создаётся (новое живёт рядом со старым).
    await applyConditionWithDuration(actor, key, {
      level, value: term.unit ? num(term.value) : 0, unit: term.unit
    });
    return;
  }

  if (entry.kind === "equipment") {
    // «только при старте с Архетипом» (core-13 п.3): персонаж берёт Архетип позже.
    if (entry.startOnly && sourceItem?.getFlag?.(FLAG, "startGearDeclined")) return;
    let uuid = entry.equipSourceUuid;
    if (entry.equipMode === "choice") {
      // Живой выбор в момент выдачи — Обозреватель компендиумов, сужен фильтрами
      // категории/типа/свойства/типа брони/макс. Редкости (см. compendium-browser.mjs
      // pickMode). Отмена (null) — просто ничего не выдаём, без ошибки.
      const filters = {};
      // Раскрываем ветку («Рукопашное — любое») в список её листьев ДО фильтра —
      // предметы лежат только в листьях, ITEM_FILTERS.folderId сравнивает
      // folderId предмета с этим списком (compendium-filters.mjs).
      if (entry.equipCategoryPack === "weapons" && entry.equipWeaponType) filters.folderId = weaponTypeFolderIds(entry.equipWeaponType);
      if (entry.equipCategoryPack === "weapons" && entry.equipWeaponProp) filters.weaponProp = entry.equipWeaponProp;
      if (entry.equipCategoryPack === "armor"   && entry.equipArmorType)  filters.armorType = entry.equipArmorType;
      if (entry.equipTalentTier !== "" && entry.equipTalentTier != null)   filters.talentTier = Number(entry.equipTalentTier);
      if (entry.equipMaxPsyRating !== "" && entry.equipMaxPsyRating != null) filters.maxPsyRating = Number(entry.equipMaxPsyRating);
      if (entry.equipCategoryPack === "implants" && entry.equipImplantCategory) filters.implantCategory = entry.equipImplantCategory;
      // «Любая Редкость» = 5 = БЕЗ потолка (как в describeMechEntry выше): фильтр
      // maxAvailability отбрасывает предметы без Редкости (импланты, Ритуалы —
      // compendium-filters.mjs), а «любая» обязана их показывать.
      const availCap = Number(entry.equipMaxAvailability);
      if (Number.isFinite(availCap) && availCap < 5) filters.maxAvailability = availCap;
      // Закрытый список id (equipChoiceIds): «1 мутация из списка» Мутанта.
      if (Array.isArray(entry.equipChoiceIds) && entry.equipChoiceIds.length) filters.ids = [...entry.equipChoiceIds];

      // equipBudgetMin — «до N» (Сплайс: 0–3 дополнительные адаптации),
      // поле только в JSON пака, редактора в Конструкторе пока нет.
      const budget = normalizeBudget({ mode: entry.equipBudgetMode, value: entry.equipBudgetValue, min: entry.equipBudgetMin });
      const picked = await openCompendiumBrowser(false, {
        pack: entry.equipCategoryPack === EQUIP_ANY_PACK ? EQUIP_SHOP_PACKS : entry.equipCategoryPack, filters, budget,
        prompt: describeMechEntry(entry),
        // Цена в опыте считается для ЭТОГО актора: у Талантов она зависит от
        // Склонностей и культуры, а не лежит в записи компендиума.
        xpCost: budget.mode === BUDGET_XP ? (it => pickXPCost(actor, it)) : null
      });
      if (!picked) return;
      // Бюджет больше одной штуки — Обозреватель отдаёт список. Расходуемые
      // типы (гранаты, боеприпасы — STACKABLE_TYPES в compendium-browser.mjs)
      // можно взять по нескольку одного и того же — тот же uuid встречается в
      // списке несколько раз подряд. Схлопываем в count ДО раздачи: иначе
      // вторая и третья одинаковая запись получили бы тот же составной id
      // (`${entry.id}:${u}`) и applied.has() тихо съел бы их как «уже применено».
      const list = Array.isArray(picked) ? picked : [picked];
      if (list.length > 1) {
        const counts = new Map();
        for (const u of list) counts.set(u, (counts.get(u) || 0) + 1);
        for (const [u, qty] of counts) {
          await applyMechEntry(actor, { ...entry, equipMode: "direct", equipSourceUuid: u, equipQty: qty,
                                        id: `${entry.id}:${u}` }, sourceItem, fromChoice, applied);
        }
        return;
      }
      uuid = list[0];
      if (!uuid) return;
    }
    const src = uuid ? await fromUuid(uuid).catch(() => null) : null;
    const data = src ? src.toObject() : {
      name: entry.equipSourceName || "?", type: "gear",
      img: entry.equipSourceImg || "icons/svg/item-bag.svg", system: {}
    };
    delete data._id;
    const qty = Math.max(1, parseInt(entry.equipQty) || 1);
    if ("quantity" in (data.system || {})) data.system.quantity = qty;
    if (data.type === "disease") data.system.active = true;
    // «Narthecium (Good.Q)» — качество часть выдачи, а не украшение: от него
    // зависят и Надёжность, и модификаторы. Ставим только там, где поле есть.
    if (entry.equipQuality && entry.equipQuality !== "common"
        && "quality" in (data.system || {})) data.system.quality = entry.equipQuality;
    // Δ к ПР врождённой психосилы — правит только КОПИЮ на акторе, оригинал
    // психосилы в компендиуме используют и другие персонажи (wdbc-gzuf).
    if (Number(entry.equipPrRequiredDelta) && "prRequired" in (data.system || {})) {
      data.system.prRequired = Math.max(1, (Number(data.system.prRequired) || 0) + Number(entry.equipPrRequiredDelta));
    }
    // equipEntryId — какая именно запись Механики это выдала; читает
    // syncGrantedEquipment ниже, чтобы не плодить дубли и опознавать «своё»
    // при пересинхронизации по активности источника (импланты — installed/disabled).
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}), grantedByItem: sourceItem.id, equipEntryId: entry.id,
      ...grantedInstallFlag(entry, data) } };
    mountGrantedWeaponMod(entry, data, sourceItem);
    freeGrantedPower(data);
    // Многократный Талант (system.hasRating — Enemy и т.п.), уже взятый
    // раньше, не задваивается: createOrRankTalent поднимает ему ранг вместо
    // создания второго предмета. Для любых других выдач — обычное создание.
    const { item: granted } = await createOrRankTalent(actor, data);
    // Мутация с субмутациями сразу спрашивает свою строку — тот же приём,
    // что у ручного добавления мутации (sheets/tabs/mutations.mjs).
    if (granted?.type === "mutation" && hasSubmutations(granted.system?.benefit || "")) {
      // submutationChoice — строка выбирается, а не бросается («Мутант может
      // выбирать субмутацию в пределах 1-10»).
      if (entry.submutationChoice) await chooseSubmutation(granted, { actor });
      else await rollSubmutation(granted, { actor });
    }
    return;
  }

  if (entry.kind === "integralAttack") {
    // «По выбору» выдаёт не эта запись, а общее окно с галочками
    // (resolveOptionalIntegralChoice) и затем syncGrantedEquipment.
    if (entry.equipOptional) return;
    // Это оружие у актора уже есть своё (конвертер профиля, statblock/build.mjs).
    if (sourceItem.getFlag(FLAG, "equipWaived")?.includes(entry.id)) return;
    const data = await buildIntegralAttackData(entry, sourceItem);
    if (data) await actor.createEmbeddedDocuments("Item", [data]);
    return;
  }

  if (entry.kind === "loyalty") {
    // Правим ЧУЖИХ акторов — миньонов владельца предмета. Ограничение по типу
    // необязательно: пустое значение означает «любой тип».
    const amount = (entry.loyaltyOp === "subtract" ? -1 : 1) * (Number(entry.loyaltyValue) || 0);
    const targets = minionsOf(actor, [...(game.actors ?? [])])
      .filter(m => !entry.loyaltyMinionType || m.system.minionType === entry.loyaltyMinionType)
      .filter(m => !m.getFlag?.(FLAG, "rubricGolem"));
    for (const minion of targets) {
      await minion.update({ "system.loyalty.value": loyaltyAfterChange(minion, amount) });
    }
    return;
  }

  if (entry.kind === "rollmod") {
    const when = { kind: "skill" };
    if (entry.skillScope === "group") {
      when.group = entry.skillKey;
      if (entry.specKey || entry.specialty) when.specialty = entry.specialty || entry.specKey;
    } else {
      when.skill = entry.skillKey;
    }
    const cur = foundry.utils.deepClone(sourceItem.getFlag(FLAG, "rollMods") || []);
    cur.push({ when, value: Number(entry.value) || 0, label: entry.label || describeMechEntry(entry) });
    await sourceItem.setFlag(FLAG, "rollMods", cur);
    return;
  }

  if (entry.kind === "trait" || entry.kind === "talent") {
    // Имплант с Талантом «по Качеству» (Модуль Агрессии) ведёт выдачу живьём —
    // syncLiveGrants: разовая выдача здесь не знала ни «установлен ли», ни
    // Качества, ни возврата опыта за совпадающий Талант не должна печатать.
    if (hasLiveSyncedGrants(sourceItem)) return;
    // Выключенная грань (Локус): выдаст syncGrantedAbilities, когда её включат.
    if (toggleParentId(sourceItem) && !isToggleOn(sourceItem)) return;
    const src = await resolveMechSource(entry);
    const data = src ? src.toObject() : {
      name: entry.sourceName || "?", type: entry.kind,
      img: entry.sourceImg || "icons/svg/aura.svg", system: {}
    };
    delete data._id;

    // Привязка «Мастерства» хранится в записи ключом Навыка, а на самом Таланте
    // живёт подписью («Запретные знания (Демоны)»): по ней его читают на листе и
    // с ней же сравнивают повторную выдачу. Разводим одно и другое здесь, до
    // проверки на повтор, — иначе ключ никогда не совпал бы с подписью и второе
    // «Мастерство» тем же Навыком легло бы вторым предметом.
    const isMastery = entry.kind === "talent" && dynamicAptKind(data.name) === "skill";
    const specKey   = entry.specialization || data.system?.specialization || "";
    const spec      = isMastery && specKey ? (masteryLabel(specKey) || specKey) : specKey;

    // Тот же Талант из второго источника повторить нечем — вместо копии
    // возвращается его цена: столько он стоил бы самому персонажу.
    if (entry.kind === "talent") {
      const same = findSameTalent(actor.items, { name: data.name, system: { specialization: spec } });
      if (same) {
        if (talentDuplicatePolicy() === "altTalent") {
          const owned = actor.items.filter(i => i.type === "talent").map(i => i.name);
          const candidates = altTalentCandidates(data.name, owned);
          const picked = candidates.length ? await showAltTalentDialog(data.name, candidates) : null;
          const altSrc = picked ? await talentLibraryEntry(picked.name) : null;
          if (altSrc) {
            const altData = foundry.utils.deepClone(altSrc);
            delete altData._id;
            altData.system = { ...altData.system, granted: true, purchased: false, cost: 0 };
            altData.flags = { ...(altData.flags || {}), [FLAG]: { ...(altData.flags?.[FLAG] || {}),
              grantedByItem: sourceItem.id, abilityEntryId: entry.id } };
            await actor.createEmbeddedDocuments("Item", [altData]);
            return;
          }
        }
        // Политика «Компенсация опытом» (по умолчанию) или фолбэк altTalent
        // без кандидатов/без выбора — как раньше.
        await refundXP(actor, talentCost(actor, same),
          talentReason(same.name, same.system?.specialization));
        return;
      }
    }
    // Рейтинг — формула Механики (mech-formula.mjs), не голое число: «cor/2»,
    // «ceil(cor/2)» и т.п. считаются по актору-получателю в момент выдачи —
    // «Multiple Arms (+1)» и «Unnatural S (½Cor.b, окр.▲)» заводятся одной
    // записью, разница только в тексте поля.
    // Рейтинг-кубик («Swarm (1d5)», core-13 п.11): формула Механики кубы не
    // понимает — бросается один раз при выдаче, результат в чат.
    let ratingTotal = (entry.rating !== "" && entry.rating != null)
      ? mechFormulaTotalSafe(entry.rating, mechRollData(actor)) : null;
    if (isDiceRating(entry.rating)) {
      const roll = await new Roll(String(entry.rating)).evaluate();
      ratingTotal = roll.total;
      await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
        content: `<div class="wh-roll-result"><div class="roll-header">${esc(data.name)} — рейтинг</div><div class="roll-threshold">${esc(String(entry.rating))} = <b>${roll.total}</b></div></div>` }));
    }
    if (entry.kind === "trait") {
      if (ratingTotal !== null && data.system) {
        rescaleTraitByRating(data, ratingTotal);   // пока system.rating — рейтинг шаблона
        data.system.hasRating = true;
        data.system.rating = ratingTotal;
      }
    } else {
      data.system = {
        ...(data.system || {}),
        specialization: spec,
        granted: true, purchased: false, cost: 0
      };
      // Цели Таланта (Enemy/Hatred/Peer — rules/talent-targets.mjs) из записи:
      // «Enemy (Adeptus Mechanicus, Dark Mechanicum)» Дискорданта иначе лёг бы
      // без целей и не срабатывал ни против кого — подпись в специализации
      // предикаты не читают.
      if (Array.isArray(entry.targets) && entry.targets.length)
        data.system.targets = foundry.utils.deepClone(entry.targets);
      // Рейтинговый Талант (Psy Rating, Enemy…): рейтинг задаётся записью
      // Механики, а не берётся из значения по умолчанию в компендиуме —
      // иначе Ведьма/Псайкер/Чародей получали бы Пси-Рейтинг 1 вместо 3/2.
      if (entry.kind === "talent" && data.system.hasRating && ratingTotal !== null) {
        data.system.rating = ratingTotal;
      }
      // «Мастерство» наследует склонности того Навыка, которым овладело
      // (стр. 62). Выдано оно даром, но склонности всё равно нужны: по ним
      // считается цена следующих покупок, а не его собственная.
      if (isMastery && specKey) {
        const apts = masteryAptitudes(specKey);
        if (apts.length) { data.system.aptitudes = apts; data.system.aptSource = specKey; }
      }
      // Талант Миньона без пары «группа + сила» — Миньон ниоткуда: блок в
      // СОЦИУМе не поймёт, какой это слот, а счётчик занятых поедет.
      if (entry.kind === "talent" && isMinionTalent({ type: "talent", name: data.name })) {
        if (entry.minionGroup && entry.minionTier) {
          const def = MINION_TIERS[entry.minionTier];
          applyMinionSlot(data, {
            group: entry.minionGroup, tier: entry.minionTier,
            talentTier: def?.talentTier ?? 1,
            label: `${MINION_GROUPS[entry.minionGroup]?.label || entry.minionGroup}, ${def?.label || entry.minionTier}`
          });
        } else {
          // Книга называет не всё: «Minion (Средний)» задаёт силу, а группу
          // оставляет на выбор. Недостающее спрашиваем тем же окном, что и при
          // покупке с листа, — выдумывать за книгу нельзя.
          const pick = await promptMinionSlot(actor, src || { name: data.name, system: data.system });
          if (!pick) return;
          // То, что книга назвала, за ней и остаётся: спрашивали недостающее.
          const tier = entry.minionTier || pick.tier;
          const group = entry.minionGroup || pick.group;
          const def = MINION_TIERS[tier];
          applyMinionSlot(data, {
            group, tier, talentTier: def?.talentTier ?? pick.talentTier,
            label: `${MINION_GROUPS[group]?.label || group}, ${def?.label || tier}`
          });
        }
      }
    }
    // abilityEntryId — не для отката при удалении предмета-источника (тот
    // работает по одному grantedByItem), а для ЖИВОЙ пересинхронизации:
    // syncGrantedAbilities ниже по нему отличает свою выдачу от чужой и от
    // копии, которую ГМ положил руками.
    // Естественные атаки, названные книгой прямо в записи расы —
    // «Natural Weapons (1, Рога, Укус, Когти, Копыта)» Зверолюда (по именам,
    // entry.integralPreset) или «Deadly Natural Weapons (2, Когти.Р (на руках и
    // ногах))» Гарпии (по id, entry.integralChosen, rules/trait-grant.mjs) —
    // ставятся сразу, без окна; рейтинг-формула (Flyer (A.b×2)) — там же.
    const preset = entry.kind === "trait"
      ? presetIntegralChoice(data.flags?.[FLAG]?.mechanics || [], entry.integralPreset) : null;
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}),
      ...grantedTraitFlags(entry), grantedByItem: sourceItem.id, abilityEntryId: entry.id,
      ...(preset ? { [INTEGRAL_CHOSEN_FLAG]: preset } : {}) } };
    await actor.createEmbeddedDocuments("Item", [data]);
    return;
  }

  if (entry.kind !== "skill") return;

  if (entry.skillScope === "group") {
    const arr = foundry.utils.deepClone(actor.system.groupSkills?.[entry.skillKey] || []);
    const found = findGroupEntry(actor, entry.skillKey, entry.specKey || entry.specialty);
    const idx = found ? arr.findIndex(e =>
      (found.specKey && e.specKey === found.specKey) || (!found.specKey && e.specialty === found.specialty)) : -1;
    if (idx >= 0) {
      // Тот же групповой Навык из второго источника: ступень выше, а на
      // потолке — возврат опыта (rules/duplicate-grants.mjs), либо, по
      // настройке ГМ, другая Специализация того же Навыка вместо возврата.
      const prev = arr[idx].rank || "untrained";
      const out  = skillGrantOutcome(prev, entry.rank);
      let altSpec = null;
      if (out.duplicate && skillDuplicatePolicy() === "altSkill") {
        const label = GROUP_SKILLS_DEF[entry.skillKey]?.label || entry.skillKey;
        altSpec = await showAltSkillDialog(label, { group: true, candidates: [] });
      }
      // Специализация вводится свободным текстом — уже имеющаяся строка дала бы
      // второй такой же Навык; тогда идём по обычной ветке (ступень/возврат).
      const norm = s => String(s || "").trim().toLowerCase();
      const specTaken = altSpec?.specialty && arr.some(e => norm(e.specialty) === norm(altSpec.specialty));
      if (altSpec?.specialty && !specTaken) {
        arr.push({ specialty: altSpec.specialty, rank: entry.rank, grantedRank: entry.rank, cost: 0 });
      } else {
        arr[idx].rank        = out.rank;
        arr[idx].grantedRank = higherRank(arr[idx].grantedRank || "untrained", out.rank);
        if (out.refundSteps.length) {
          await refundXP(actor,
            skillStepsCost(actor, entry.skillKey, out.refundSteps, { group: true, specialty: arr[idx].specialty }),
            skillReason(`${GROUP_SKILLS_DEF[entry.skillKey]?.label || entry.skillKey}`
              + ` (${arr[idx].specialty || arr[idx].specKey || "?"})`, entry.rank, prev));
        }
      }
    } else {
      arr.push({
        specialty: entry.specialty || entry.specKey || "?",
        ...(entry.specKey ? { specKey: entry.specKey } : {}),
        rank: entry.rank, grantedRank: entry.rank, cost: 0
      });
    }
    await actor.update({ [`system.groupSkills.${entry.skillKey}`]: arr });
  } else {
    const cur = actor.system.skills?.[entry.skillKey] || {};
    // Тот же Навык из второго источника поднимает ступень, а на потолке
    // возвращает цену третьей покупки (rules/duplicate-grants.mjs), либо, по
    // настройке ГМ, выдаёт ту же ступень другому Навыку вместо возврата.
    const out = skillGrantOutcome(cur.rank || "untrained", entry.rank);
    let altKey = null;
    if (out.duplicate && skillDuplicatePolicy() === "altSkill") {
      const label = SKILLS_DEF[entry.skillKey]?.label || entry.skillKey;
      const candidates = altSkillCandidates(entry.skillKey, actor.system.skills || {});
      const picked = candidates.length ? await showAltSkillDialog(label, { group: false, candidates }) : null;
      altKey = picked?.key || null;
    }
    const targetKey = altKey || entry.skillKey;
    const targetCur = altKey ? (actor.system.skills?.[altKey] || {}) : cur;
    const targetOut = altKey ? skillGrantOutcome(targetCur.rank || "untrained", entry.rank) : out;
    const newRank    = targetOut.rank;
    const newGranted = higherRank(targetCur.grantedRank || "untrained", targetOut.rank);
    if (targetOut.refundSteps.length) {
      await refundXP(actor,
        skillStepsCost(actor, targetKey, targetOut.refundSteps, { entryChar: entry.char }),
        skillReason(SKILLS_DEF[targetKey]?.label || targetKey, entry.rank, targetCur.rank || "untrained"));
    }
    const upd = {
      [`system.skills.${targetKey}.rank`]: newRank,
      [`system.skills.${targetKey}.grantedRank`]: newGranted
    };
    // См. комментарий в history: точный пересчёт .cost требует skillCumCost()
    // (приватный замыкающий метод actor-sheet.mjs, завязан на Склонности и
    // культуру конкретного актора) — недоступен отсюда. Гарантированно верно,
    // когда выдаваемый ранг покрывает текущий целиком (стандартный случай —
    // навык «с нуля»): тогда цена точно 0. Если ранг уже был натренирован
    // выше выдаваемого — cost осознанно не трогаем, GM пересчитает вручную
    // кнопкой ★ на «Развитии».
    if (SKILL_RANK_STEPS[newGranted] >= SKILL_RANK_STEPS[newRank]) {
      upd[`system.skills.${targetKey}.cost`] = 0;
    }
    await actor.update(upd);
  }

  // «+ Талант Mastery для этого же Навыка» (wdbc-2n5t, «Знания Веков» и
  // подобные) — рекурсивный синтетический kind:"talent", переиспользует ВЕСЬ
  // существующий путь выдачи Mastery (isMastery/masteryLabel/masteryAptitudes,
  // отказ второй копии — компенсация опытом) без дублирования кода. masteryKey
  // кладёт resolveEntrySpecChoice(specKey:"__choice_any__") — тот ЖЕ выбор
  // актора, что дал сам Навык выше, а не второй независимый вопрос: следует за
  // ИСХОДНЫМ выбором, даже если altSkill-политика перенаправила сам ранг
  // Навыка на другой ключ при повторе.
  if (entry.grantsMastery && entry.masteryKey) {
    await applyMechEntry(actor, {
      id: `${entry.id}:mastery`, kind: "talent",
      sourceUuid: "", sourceName: "Mastery / Мастерство",
      specialization: entry.masteryKey, rating: ""
    }, sourceItem, fromChoice, applied);
  }
}

/** Диалог выбора одной записи из ИЛИ-группы при получении предмета. */
/** Подсказка у варианта ИЛИ, доступного только при создании персонажа (entry.creationOnly). */
export const CREATION_ONLY_HINT = "Берётся только при создании персонажа";

/**
 * Строки окна выбора ИЛИ. Вариант с creationOnly (Адаптация Ветерана: Черты
 * псайкеров — «только при создании персонажа», задача 4-d16e) вне создания
 * виден серым и не выбирается; при создании (creation) — как все.
 */
export function mechChoiceRowsHtml(entries, { creation = false } = {}) {
  const locked = e => !creation && !!e?.creationOnly;
  const first = entries.findIndex(e => !locked(e));
  return entries.map((e, i) => {
    const off = locked(e);
    return `<label class="grant-choice-row${off ? " is-locked" : ""}"${off ? ` title="${esc(CREATION_ONLY_HINT)}"` : ""}>
      <input type="radio" name="mech-choice" value="${i}" ${i === first ? "checked" : ""}${off ? " disabled" : ""}/>
      <span>${esc(describeMechEntry(e))}${off ? ` — <i>${esc(CREATION_ONLY_HINT.toLowerCase())}</i>` : ""}</span></label>`;
  }).join("");
}

function showMechChoiceDialog(item, entries) {
  if (_activeMechCollector) return _activeMechCollector.choose(item, entries);
  return new Promise(resolve => {
    let resolved = false;
    // Окно Dialog открывается только вне Мастера создания (там выбор собирает коллектор).
    const rows = mechChoiceRowsHtml(entries, { creation: false });
    new Dialog({
      title: `Выбор — ${item.name}`,
      content: `<div class="wh-grant-choice">
        <p>Предмет «${esc(item.name)}» предлагает один из вариантов на выбор:</p>${rows}</div>`,
      buttons: {
        pick: {
          icon: '<i class="fas fa-check"></i>', label: "Применить",
          callback: html => {
            if (resolved) return;
            resolved = true;
            const idx = parseInt(html.find('input[name="mech-choice"]:checked:not(:disabled)').val());
            resolve(entries[idx] ?? null);
          }
        },
        skip: { label: "Пропустить", callback: () => { if (!resolved) { resolved = true; resolve(null); } } }
      },
      default: "pick",
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  });
}

/**
 * kind:"weaponProp" — не разовая правка «получил предмет → применили», а живая
 * конфигурация модификации оружия: пересчитывает system.effects.mechAddProps/
 * mechRemoveProps ЦЕЛИКОМ из ВСЕХ завершённых записей weaponProp на предмете
 * при КАЖДОМ изменении (не только при createItem, как остальные виды) — иначе
 * правки на уже лежащей на акторе модификации (обычный сценарий: weaponMod
 * создаётся на месте и настраивается, а не «выдаётся» готовым из библиотеки)
 * не подхватывались бы. Отдельные поля mechAddProps/mechRemoveProps (не
 * addProps/removeProps) — чтобы не задевать ручной раздел «Даруемые свойства»
 * на листе модификации; getModEffects (combat/weapon-mods.mjs) сливает оба
 * источника при броске. Идемпотентно — пишет, только если результат отличается.
 *
 * Запись напрямую в system.effects, в обход ActiveEffect — намеренное,
 * задокументированное исключение (комментарий у LEGACY_ONLY_KEYS в
 * migrations/item-effects.mjs, wdbc-ng6c, B6): changes не умеет выразить
 * «добавить элемент в массив свойств оружия», а не случайный обход правила.
 */
export async function syncWeaponPropItemEffects(item) {
  const groups = getItemMechanics(item);
  const entries = groups.flatMap(g => g.entries || []).filter(e => e.kind === "weaponProp" && isEntryComplete(e));
  const addProps = [], removeProps = [];
  for (const e of entries) {
    const action = e.weaponPropAction || "add";
    if (action === "remove" || action === "replace") removeProps.push(e.weaponPropKey);
    if (action === "add") {
      addProps.push({ key: e.weaponPropKey, rating: Number(e.weaponPropValue) || 0, rating2: Number(e.weaponPropValue2) || 0 });
    } else if (action === "replace") {
      addProps.push({ key: e.weaponPropNewKey, rating: Number(e.weaponPropNewValue) || 0, rating2: Number(e.weaponPropNewValue2) || 0 });
    } else if (action === "increase") {
      addProps.push({ key: e.weaponPropKey, ratingDelta: Number(e.weaponPropValue) || 0 });
    } else if (action === "decrease") {
      addProps.push({ key: e.weaponPropKey, ratingDelta: -(Number(e.weaponPropValue) || 0) });
    }
  }
  const cur = item.system.effects || {};
  const same = JSON.stringify(cur.mechAddProps ?? []) === JSON.stringify(addProps)
            && JSON.stringify(cur.mechRemoveProps ?? []) === JSON.stringify(removeProps);
  if (same) return;
  await item.update({ "system.effects.mechAddProps": addProps, "system.effects.mechRemoveProps": removeProps });
}

/**
 * Данные предмета для записи kind:"integralAttack" — общий сборщик для первой
 * выдачи (applyMechEntry) и для пересинхронизации (syncGrantedEquipment):
 * оба пути обязаны класть на актора ОДИН И ТОТ ЖЕ предмет, иначе снятая и
 * заново выданная интегральная атака отличалась бы от первоначальной.
 *
 * Источник не нашёлся (запись ссылается на удалённый предмет пака) — вернём
 * null и ничего не выдадим: подделывать боевой профиль заглушкой нельзя, в
 * отличие от kind:"equipment", где заглушкой становится безобидный gear.
 */
async function buildIntegralAttackData(entry, sourceItem) {
  const src = entry.equipSourceUuid ? await fromUuid(entry.equipSourceUuid).catch(() => null) : null;
  if (!src) {
    ui.notifications?.warn(`${sourceItem.name}: интегральная атака «${entry.equipSourceName || "?"}» не найдена в компендиуме.`);
    return null;
  }
  const data = src.toObject();
  delete data._id;
  // Надета всегда: и HUD, и вкладка БОЙ отбирают оружие по system.equipped,
  // а снять её игрок не сможет — см. preUpdateItem в warhammer-dbc.mjs.
  data.system = { ...(data.system || {}), equipped: true };
  // Профиль от рейтинга источника (Укус (X) и т.п., wdbc-o368c): «X» в уроне
  // образца подставляется, образец помнится для пересчёта при смене X.
  const template = ratingTemplateOf(data.system, data.flags?.[FLAG]);
  // integralRating — формула X самой записи (Рог Чумоноса: «½Cor.b (окр.▼)»),
  // когда у источника нет своего рейтинга (Мутация не Черта); считается от
  // владельца на момент выдачи и пересчитывается при пересинхронизации.
  const ratingFormula = String(entry.integralRating ?? "").trim();
  const rating = sourceRating(sourceItem.system)
    ?? (ratingFormula ? mechFormulaTotalSafe(ratingFormula, mechItemRollData(sourceItem.parent, sourceItem)) : null);
  const rated = !!template && rating !== null;
  if (rated) Object.assign(data.system, applyRatingTemplate(template, rating));
  // equipSourceUuid — устойчивый идентификатор вида удара (кулак/пинок/…):
  // кнопки HUD ищут предмет по нему, и переименование предмета игроком не
  // должно убивать кнопку (см. apps/hud.mjs, UNARMED_SOURCE_IDS).
  data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}),
    grantedByItem: sourceItem.id, equipEntryId: entry.id, integralAttack: true,
    equipSourceUuid: entry.equipSourceUuid,
    ...(rated ? { [RATING_TEMPLATE_FLAG]: template } : {}),
    ...(rated && ratingFormula && sourceRating(sourceItem.system) === null ? { integralRatingFormula: ratingFormula } : {}) } };
  return data;
}

// Записи, выдающие предмет на актора «намертво»: kind:"equipment" в режиме
// "direct" (фиксированный предмет, не «выбор») и kind:"integralAttack" — из
// АНД-цепочек: верхнеуровневая группа + вложенные АНД-подгруппы.
// ИЛИ-ветки сознательно пропускаются — там выбор делается ОДИН РАЗ диалогом
// в момент выдачи (showMechChoiceDialog/applyMechEntry), переигрывать его
// при каждой пересинхронизации активности источника не нужно и не должно.
function collectDirectEquipmentEntries(groups, actor = null, item = null, { ignoreWhen = false } = {}) {
  const out = [];
  const walk = (entries, operator) => {
    if (operator === "OR") return;
    for (const e of entries) {
      if (e.kind === "integralAttack" && isEntryComplete(e)) {
        if (integralEntrySelected(e, item?.getFlag?.(FLAG, INTEGRAL_CHOSEN_FLAG))) out.push(e);
      }
      else if (e.kind === "equipment" && e.equipMode !== "choice" && isEntryComplete(e)) out.push(e);
      else if (e.kind === "group" && e.group) walk(e.group.entries || [], e.group.operator);
    }
  };
  for (const g of groups) walk(g.entries || [], g.operator);
  return ignoreWhen ? out : out.filter(e => entryWhenOk(actor, e, item));
}

/**
 * Надели/сняли предмет, чьи выдачи — только интегральные атаки (Сердце Кровавого Черепа, Подрывной Жилет,
 * Серебряные Клыки): атака появляется и гаснет вместе с ним. Зовёт хук updateItem на смену system.equipped.
 * Предметы, выдающие настоящее снаряжение, не трогает: пересборка вернула бы проданное и потеряла бы
 * состояние (патроны, износ). Оружие — тоже: его части живут с ним и в рюкзаке.
 */
export async function syncIntegralAttacksOnEquip(item) {
  if (item.type === "weapon" || !(item.parent instanceof Actor)) return;
  const all = collectDirectEquipmentEntries(getItemMechanics(item), item.parent, item, { ignoreWhen: true });
  if (all.length && all.every(e => e.kind === "integralAttack")) await syncGrantedEquipment(item);
}

// Записи kind:"aura" из АНД-цепочек — та же оговорка про ИЛИ-ветки, что и у
// equipment/ability выше: аура не переспрашивает разовый выбор на каждой
// пересинхронизации.
// radiusOnly — у психосилы запись ауры без выдачи задаёт только радиус: её записи
// «на цель» действуют на всех в радиусе (rules/psychic-sustain-target.mjs, core-6 6b).
function collectAuraEntries(groups, { radiusOnly = false } = {}) {
  const out = [];
  const walk = (entries, operator) => {
    if (operator === "OR") return;
    for (const e of entries || []) {
      if (e.kind === "aura" && (isEntryComplete(e) || (radiusOnly && isEntryComplete({ ...e, sourceUuid: "radius-only" })))) out.push(e);
      else if (e.kind === "group" && e.group) walk(e.group.entries || [], e.group.operator);
    }
  };
  for (const g of groups) walk(g.entries || [], g.operator);
  return out;
}

/**
 * Приводит flags.warhammer-dbc.aura предмета в соответствие с его
 * kind:"aura" записями Механики. Не создаёт ActiveEffect и не эмбедит
 * предметы сама — только настраивает конфиг-флаг в формате, который живьём
 * читает module/regions/auras.mjs (radius/affects/includesSelf/grant). Тот же
 * приём, что syncMechanicsEffects (idempotent, трогает только свой ключ) —
 * только результат не эффект, а флаг.
 *
 * Несколько записей kind:"aura" разом на одном предмете — радиус/область/
 * «включая себя» берутся у ПЕРВОЙ завершённой (одна аура — один набор правил
 * геометрии), а их grant-предметы собираются в один список: так один Дар
 * может выдавать окружающим сразу несколько Черт одной аурой.
 *
 * Бонус/штраф К ТЕСТУ союзникам/врагам в радиусе (wdbc-j0ip/wdbc-elng) — не
 * отдельный вид записи и не новый ключ эффекта: `grant` клонирует
 * ПРЕДМЕТ ЦЕЛИКОМ (module/regions/auras.mjs::sweepAurasOnScene), а значит
 * если у Черты/Таланта-шаблона в `grant` есть СВОЯ запись Механики
 * kind:"testMod" (module/rules/item-rules.mjs — живой модификатор теста,
 * читается с ЛЮБОГО предмета актора через rulesFromItemMechanics), клон несёт
 * её с собой на каждого затронутого — testMod сработает сам, отдельного кода
 * в auras.mjs не нужно. Знак `value` в testMod-записи шаблона решает бонус это
 * или штраф, `entry.auraAffects` ("allies"/"enemies"/"all") — кому: та же
 * пара полей, что и у любой другой ауры, значит книжные «союзники в ауре
 * получают +X к тесту Y» и «враги получают −X к тесту Y» — одна и та же
 * Черта-шаблон с testMod внутри, различающаяся только auraAffects и знаком
 * value. Проверено на реальном примере — DoomBC, Шаман Зверолюдей, Аура
 * Скверны (module/combat/beastman-shaman.mjs::grantTempTestMod) — там
 * способность не выдаётся Конструктором, поэтому временная Черта с той же
 * testMod-записью собирается кодом на лету, а не через grant/sourceUuid.
 */
export async function syncAuraFlag(item) {
  const actor = item.parent instanceof Actor ? item.parent : null;
  const entries = collectAuraEntries(getItemMechanics(item), { radiusOnly: item.type === "psychicPower" })
    .filter(e => entryWhenOk(actor, e, item));
  const cur = item.getFlag(FLAG, "aura") || null;
  if (!entries.length) {
    // Снимается только флаг, поставленный этой же синхронизацией (managed):
    // ауру, настроенную ГМом руками до Конструктора, стирать нельзя.
    if (cur?.managed) await item.unsetFlag(FLAG, "aura");
    return;
  }
  // «rating»/«rating2» — рейтинги самой Черты-источника: радиус и величина ауры
  // «Демоническое Присутствие X/Y» (X — штраф, Y — радиус) задаются формулами
  // «rating» и «rating2» и живут вместе с рейтингом предмета (dbc-114, 13.11.2026).
  const rd = { ...mechRollData(actor),
    rating: Number(item.system?.rating) || 0, rating2: Number(item.system?.rating2) || 0 };
  // Аура психосилы (core-6 п.3): «PR м» / «PR×N м» — от эPR каста (sustainedEpr), как и
  // бонусы поддерживаемых сил (rules/item-rules.mjs); без каста — от бPR, как раньше.
  if (item.type === "psychicPower" && item.system?.sustainedEpr != null) rd.pr = Number(item.system.sustainedEpr) || 0;
  const first = entries[0];
  // {uuid, rating} — не голый uuid: «Аура Жизни» выдаёт Regeneration(1), а
  // шаблон в паке хранит Regeneration(3) — без рейтинга запись auras.mjs
  // клонировала бы предмет как есть, и рейтинг разошёлся бы с текстом.
  // rating === null у записей без параметра («X» в имени шаблона нет).
  const want = {
    managed: true,
    radius: mechFormulaTotalSafe(first.auraRadius, rd),
    affects: first.auraAffects === "enemies" || first.auraAffects === "all" ? first.auraAffects : "allies",
    includesSelf: !!first.auraIncludesSelf,
    immuneTraitNames: String(first.auraImmuneTraits || "").split(",").map(s => s.trim()).filter(Boolean),
    grant: entries.filter(e => e.sourceUuid).map(e => {
      const rating = (e.rating !== "" && e.rating != null) ? mechFormulaTotalSafe(e.rating, rd) : null;
      // Ступень «Демонического Ужаса» выбирается по рейтингу (rules/daemonic-dread.mjs);
      // любой другой источник или запись без рейтинга — как есть.
      // Рейтинг при этом не передаётся: ступень уже выбрана, а клону-Ужасу
      // (hasRating:false) «рейтинг X» приписывать не нужно.
      return { uuid: dreadUuidForRating(e.sourceUuid, rating), rating: isDreadUuid(e.sourceUuid) ? null : rating };
    })
  };
  const same = cur && cur.managed === want.managed && cur.radius === want.radius && cur.affects === want.affects
    && cur.includesSelf === want.includesSelf
    && JSON.stringify(cur.immuneTraitNames || []) === JSON.stringify(want.immuneTraitNames)
    && JSON.stringify(cur.grant || []) === JSON.stringify(want.grant);
  if (!same) await item.setFlag(FLAG, "aura", want);
}

/**
 * Живая пересинхронизация записей kind:"equipment" (снаряжение/оружие,
 * которое Черта/Талант/Имплант ВЫДАЁТ предметом на актора) с активностью
 * источника — см. isItemActive() в module/apps/effects.mjs. У большинства
 * типов (Черта/Талант) источник активен всегда, пока он на акторе — там это
 * не меняет уже существующее поведение (выдано один раз при createItem,
 * остаётся навсегда). А вот у Импланта есть собственное состояние —
 * хирургически установлен/снят, исправен/неисправен (installed/disabled) —
 * и выданное им оружие должно появляться и исчезать вместе с этим
 * состоянием, а не жить вечно после однократной выдачи. Вызывается и из
 * applyItemMechanics (первая выдача — если источник родился неактивным, тут
 * же откатит лишнее), и из мест, переключающих installed/disabled
 * (surgeon.mjs) — тот же приём, что syncItemEffectsDisabled для
 * ActiveEffect-грантов (характеристики и т.п.), но для embedded-предметов.
 */
export async function syncGrantedEquipment(sourceItem) {
  const actor = sourceItem.parent;
  if (!(actor instanceof Actor)) return;
  const all = collectDirectEquipmentEntries(getItemMechanics(sourceItem), actor, sourceItem, { ignoreWhen: true });
  if (!all.length) return;
  let entries = all.filter(e => entryWhenOk(actor, e, sourceItem));

  let grantedNow = actor.items.filter(i =>
    i.getFlag(FLAG, "grantedByItem") === sourceItem.id && i.getFlag(FLAG, "equipEntryId"));

  if (!isItemActive(sourceItem)) {
    // Встроенный мод оружия (595-r0) — часть ствола, а не выдача «пока
    // надето»: купленное/перенесённое оружие лежит не надетым, и мод обязан
    // быть на нём и там (возврат QA 01.12.2026 — Прицел Игловинтовки
    // пропадал). Остальные выдачи по-прежнему гаснут с источником.
    const integral = new Set(all.filter(e => isIntegralWeaponPart(e, sourceItem)).map(e => e.id));
    const drop = grantedNow.filter(i => !integral.has(i.getFlag(FLAG, "equipEntryId")));
    if (drop.length) await actor.deleteEmbeddedDocuments("Item", drop.map(i => i.id));
    if (!integral.size) return;
    grantedNow = grantedNow.filter(i => !drop.includes(i));
    entries = entries.filter(e => integral.has(e.id));
  }

  // Условие «Когда» записи больше не выполняется (смена субмутации и
  // подобное) — выданное ею снаряжение/интегральная атака снимается, тем же
  // приёмом, что уже делает syncGrantedAbilities для Черт/Талантов
  // (task-8cfb, живая проверка 22.10.2026: раньше копилось навсегда).
  const allIds = new Set(all.map(e => e.id));
  const passingIds = new Set(entries.map(e => e.id));
  const stale = grantedNow.filter(i => {
    const id = i.getFlag(FLAG, "equipEntryId");
    return allIds.has(id) && !passingIds.has(id);
  });
  if (stale.length) await actor.deleteEmbeddedDocuments("Item", stale.map(i => i.id));
  const live = grantedNow.filter(i => !stale.includes(i));

  const haveIds = new Set(live.map(i => i.getFlag(FLAG, "equipEntryId")));
  // equipWaived — выдачи, которые «Обновить мир» дописал уже купленной копии
  // (content-sync.mjs, waiveNewOneShots): по книге их давно внёс ГМ руками.
  const waived = new Set(sourceItem.getFlag(FLAG, "equipWaived") || []);
  const toCreate = [];
  for (const e of entries) {
    if (haveIds.has(e.id) || waived.has(e.id)) continue;
    if (e.kind === "integralAttack") {
      const data = await buildIntegralAttackData(e, sourceItem);
      if (data) toCreate.push(data);
      continue;
    }
    const src = e.equipSourceUuid ? await fromUuid(e.equipSourceUuid).catch(() => null) : null;
    const data = src ? src.toObject() : {
      name: e.equipSourceName || "?", type: "gear",
      img: e.equipSourceImg || "icons/svg/item-bag.svg", system: {}
    };
    delete data._id;
    const qty = Math.max(1, parseInt(e.equipQty) || 1);
    if ("quantity" in (data.system || {})) data.system.quantity = qty;
    if (data.type === "disease") data.system.active = true;
    // Качество и «сразу установлен» — как у разовой выдачи (applyMechEntry).
    if (e.equipQuality && e.equipQuality !== "common" && "quality" in (data.system || {})) data.system.quality = e.equipQuality;
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}), grantedByItem: sourceItem.id, equipEntryId: e.id,
      ...grantedInstallFlag(e, data) } };
    mountGrantedWeaponMod(e, data, sourceItem);
    freeGrantedPower(data);
    toCreate.push(data);
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  await syncIntegralRatings(sourceItem, live);
}

/**
 * Рейтинг источника сменили на листе (Укус (1) → Укус (3)) — выданные им
 * интегральные атаки с образцом профиля пересчитываются (wdbc-o368c).
 * Зовётся из syncGrantedEquipment; тот — из хука updateItem на смену
 * system.rating (warhammer-dbc.mjs).
 */
async function syncIntegralRatings(sourceItem, granted) {
  const sourceR = sourceRating(sourceItem.system);
  const updates = [];
  for (const w of granted) {
    const template = w.getFlag?.(FLAG, RATING_TEMPLATE_FLAG);
    if (!template) continue;
    // Рейтинг от формулы записи (integralRating), а не от самого источника.
    const formula = w.getFlag?.(FLAG, "integralRatingFormula");
    const rating = sourceR !== null ? sourceR
      : formula ? mechFormulaTotalSafe(formula, mechItemRollData(sourceItem.parent, sourceItem)) : null;
    if (rating === null) continue;
    const want = applyRatingTemplate(template, rating);
    const patch = {};
    if (want.damage !== w.system?.damage) patch["system.damage"] = want.damage;
    if ("penetration" in want && Number(want.penetration) !== Number(w.system?.penetration))
      patch["system.penetration"] = want.penetration;
    if (Object.keys(patch).length) updates.push({ _id: w.id, ...patch });
  }
  if (updates.length) await sourceItem.parent.updateEmbeddedDocuments("Item", updates);
}

/**
 * Окно «по выбору» для интегральных атак (wdbc-o368c): все записи
 * integralAttack с equipOptional одного предмета — галочками в одном окне.
 * Спрашивается один раз: ответ (даже пустой) пишется флагом integralChosen,
 * дальше его читает collectDirectEquipmentEntries.
 */
async function resolveOptionalIntegralChoice(item) {
  if (item.getFlag(FLAG, INTEGRAL_CHOSEN_FLAG) !== undefined) return;
  const entries = optionalIntegralEntries(getItemMechanics(item));
  if (!entries.length) return;
  const chosen = await showIntegralChoiceDialog(item, entries);
  await item.setFlag(FLAG, INTEGRAL_CHOSEN_FLAG, chosen);
}

/** Галочки «какие естественные атаки есть у существа» — массив id записей. */
function showIntegralChoiceDialog(item, entries) {
  return new Promise(resolve => {
    let resolved = false;
    const done = v => { if (!resolved) { resolved = true; resolve(v); } };
    const rows = entries.map(e => `<label class="grant-choice-row">
      <input type="checkbox" name="integral-choice" value="${esc(e.id)}"/>
      <span>${esc(e.equipSourceName || "?")}</span></label>`).join("");
    new Dialog({
      title: `Выбор — ${item.name}`,
      content: `<div class="wh-grant-choice">
        <p>Какие атаки «${esc(item.name)}» есть у существа? Отметьте все подходящие.</p>${rows}</div>`,
      buttons: {
        pick: {
          icon: '<i class="fas fa-check"></i>', label: "Применить",
          callback: html => done(html.find('input[name="integral-choice"]:checked').map((_, el) => el.value).get())
        },
        skip: { label: "Ничего", callback: () => done([]) }
      },
      default: "pick",
      close: () => done([])
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  });
}

// Записи, выдающие Черту или Талант, из тех же АНД-цепочек. ИЛИ-ветки
// пропускаются по той же причине, что и у снаряжения: выбор там сделан один
// раз диалогом, переигрывать его на каждом включении нельзя.
function collectDirectAbilityEntries(groups, actor = null, item = null, { ignoreWhen = false } = {}) {
  const out = [];
  const walk = (entries, operator) => {
    if (operator === "OR") return;
    for (const e of entries) {
      if ((e.kind === "trait" || e.kind === "talent") && isEntryComplete(e)) out.push(e);
      else if (e.kind === "group" && e.group) walk(e.group.entries || [], e.group.operator);
    }
  };
  for (const g of groups) walk(g.entries || [], g.operator);
  return ignoreWhen ? out : out.filter(e => entryWhenOk(actor, e, item));
}

/**
 * Есть ли у предмета выдача Черты/Таланта с условием «Когда» — такие записи
 * надо пересверять не только на правку самого предмета, но и на смену
 * состояния актора (Ярость, Раны, Состояния; warhammer-dbc.mjs, updateActor).
 */
export function hasWhenGatedAbilityGrant(item) {
  // Гейт Состояния — when.condition; when.conditions — Геносемя (легион), от
  // состояния актора не зависит; anyOf — способ сложения гейтов, не гейт.
  // Дар Одержимого (manifestedGift) — выдача только в Проявлении (книга стр. 129).
  const when = e => e?.when && (e.when.requireRage || whenWoundTier(e.when).length
    || whenCondition(e.when).length || whenPatronGod(e.when).length || e.when.predicates?.manifestedGift);
  return [...collectDirectAbilityEntries(getItemMechanics(item), null, item, { ignoreWhen: true }),
    ...collectDirectEquipmentEntries(getItemMechanics(item), null, item, { ignoreWhen: true })].some(when);
}

/**
 * Имплант выдаёт Таланты/Черты «по Качеству» (запись с условием «Когда
 * Качество»: Модуль Агрессии — Cold Fury и Fire in Blood только на Good/Best) —
 * такой имплант ведётся ЖИВОЙ синхронизацией (syncLiveGrants): выдача следует
 * за установкой, извлечением и сменой Качества. Остальные импланты выдают
 * по-старому, разово при получении (Астартес-органы и т.п.): им живая сверка
 * сняла бы выданное у органа без флага «установлен».
 */
export function hasLiveSyncedGrants(item) {
  // Психосила выдаёт Черты/Таланты только пока активна (поддержание или срок,
  // core-6 6a): разовая выдача при изучении силы клала бы их навсегда и
  // возвращала опыт за уже купленный Талант. Ведёт syncPsyPowerMechanics.
  // Техночудо — то же, пока оно в Процессах (core-7 п.6, Маглев: Flyer/Hoverer).
  if (item?.type === "psychicPower" || item?.type === "techPower")
    return collectDirectAbilityEntries(getItemMechanics(item), null, item, { ignoreWhen: true }).length > 0;
  // Носимое или включаемое снаряжение (справка «Снаряжение» С-2): Черта держится, пока предмет надет и включён
  // (Фото-Визор — Dark Sight, Прыжковый Ранец — Flyer), и снимается вместе с ним — тот же isItemActive.
  if (item?.type === "gear" || item?.type === "tool") {
    const sys = item.system ?? {};
    if (!gearRequiresWearing(sys) && !sys.activatable) return false;
    return collectDirectAbilityEntries(getItemMechanics(item), null, item, { ignoreWhen: true }).some(e => e.kind === "trait");
  }
  // Препарат (Шквал, core стр. 282: «Трейты Unnatural S и T»): Черта — только пока он действует (isItemActive).
  // Модификация брони (Сопла — Flyer (2) в невесомости, стр. 232): пока стоит на надетой броне и включена.
  if (item?.type === "drug" || item?.type === "armorMod")
    return collectDirectAbilityEntries(getItemMechanics(item), null, item, { ignoreWhen: true }).some(e => e.kind === "trait");
  if (item?.type !== "implant") return false;
  return collectDirectAbilityEntries(getItemMechanics(item), null, item, { ignoreWhen: true })
    .some(e => whenQuality(e.when).length > 0);
}

// Очередь живых сверок по предмету — тот же приём, что _mechRuns/_syncRuns:
// два хука updateItem подряд (стрелка ↓↓ по списку Качества) иначе оба видели
// бы «Cold Fury ещё нет» и оба его создали — дубль остался бы до извлечения.
const _liveGrantRuns = new Map();

/** Живая сверка выдачи Талантов импланта (см. hasLiveSyncedGrants); прочим предметам — ничего. */
export function syncLiveGrants(item) {
  if (!hasLiveSyncedGrants(item)) return Promise.resolve();
  const key = item?.uuid || item?.id;
  if (!key) return syncGrantedAbilities(item);
  const run = (_liveGrantRuns.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(() => syncGrantedAbilities(item));
  _liveGrantRuns.set(key, run);
  run.catch(() => {}).finally(() => { if (_liveGrantRuns.get(key) === run) _liveGrantRuns.delete(key); });
  return run;
}

/**
 * Надели/сняли броню, включили/вставили систему: живые выдачи Черт модификаций брони
 * (Сопла — Flyer в невесомости; справка «Системы брони» 28.12).
 */
export async function syncLiveGrantsOnActiveChange(item, changed) {
  const sys = changed?.system;
  if (!(item?.parent instanceof Actor) || !sys
      || (sys.equipped === undefined && sys.active === undefined && sys.installedOn === undefined)) return;
  // Снаряжение/препараты сверяет свой хук (warhammer-dbc.mjs, «Снаряжение С-2») — здесь только моды.
  if (item.type !== "armor" && item.type !== "armorMod") return;
  // Все моды актора, а не только этой брони: Анвилус усиливает Flyer только при Соплах, и снятые
  // Сопла (installedOn уже пуст) должны пересверить и его.
  for (const it of item.parent.items.filter(m => m.type === "armorMod"))
    if (hasLiveSyncedGrants(it)) await syncLiveGrants(it);
}

/** Сменилась гравитация сцены: выдачи с условием «невесомость» (Сопла, Маневровые Двигатели) у актёров сцены. */
export async function syncWeightlessGrants(scene) {
  const gated = e => e?.when?.predicates?.weightlessScene !== undefined;
  for (const tok of scene?.tokens ?? []) {
    for (const it of tok.actor?.items ?? []) {
      if (!hasLiveSyncedGrants(it)) continue;
      if (collectDirectAbilityEntries(getItemMechanics(it), null, it, { ignoreWhen: true }).some(gated)) await syncLiveGrants(it);
    }
  }
}

/** Есть ли в Механике предмета запись любого вида с условием «Когда Качество». */
function hasQualityGatedEntry(item) {
  const walk = entries => (entries || []).some(e =>
    e?.kind === "group" ? walk(e.group?.entries) : whenQuality(e?.when).length > 0);
  return getItemMechanics(item).some(g => walk(g.entries));
}

/**
 * Качество предмета на акторе сменили: записи с гейтом «Когда Качество»
 * пересобираются сразу — эффекты (Poor.Q −10 к I) и выданные Таланты.
 * Хук updateItem зовёт это ДО проверки «правка Механики»: Качество — поле
 * system, под mechanicsRelevantChange оно не попадает.
 */
export async function onItemQualityChanged(item, changed) {
  if (changed?.system?.quality === undefined) return;
  if (!(item?.parent instanceof Actor) || !hasQualityGatedEntry(item)) return;
  await syncMechanicsEffects(item);
  await syncLiveGrants(item);
  // Выдача предметом по Качеству (импланты 05.12: Когти-Лезвия Good.Q — оружие
  // с Tearing, Встроенный Рефрактор — щит своего рейтинга). Только при записи
  // снаряжения/интегральной атаки С гейтом Качества: у прочих разовая выдача
  // при смене Качества заново не создаётся (проданное не вернётся).
  if (hasQualityGatedEquipment(item)) await syncQualityEquipment(item);
  await syncAuraFlag(item);
}

// Очередь сверок выдачи по Качеству — как _liveGrantRuns: два хука подряд
// (стрелка ↓↓ по Качеству Рефрактора) иначе оба создали бы щит — дубль.
const _qualityEquipRuns = new Map();

/** Сверка выданного снаряжения/встроенных атак после смены Качества, по очереди на предмет. */
export function syncQualityEquipment(item) {
  const key = item?.uuid || item?.id;
  if (!key) return syncGrantedEquipment(item);
  const run = (_qualityEquipRuns.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(() => syncGrantedEquipment(item));
  _qualityEquipRuns.set(key, run);
  run.catch(() => {}).finally(() => { if (_qualityEquipRuns.get(key) === run) _qualityEquipRuns.delete(key); });
  return run;
}

/** Есть ли запись «Снаряжение»/«Интегральная атака» с условием «Когда Качество». */
function hasQualityGatedEquipment(item) {
  const walk = entries => (entries || []).some(e =>
    e?.kind === "group" ? walk(e.group?.entries) : ((e?.kind === "equipment" || e?.kind === "integralAttack") && whenQuality(e?.when).length > 0));
  return getItemMechanics(item).some(g => walk(g.entries));
}

/**
 * Живая пересинхронизация выдачи Черт и Талантов с активностью источника —
 * сестра syncGrantedEquipment выше, и заведена ровно тогда, когда у источника
 * появилось выключаемое состояние: подспособность переключаемой способности
 * (Локус Герольда, module/rules/toggle-abilities.mjs). Пока источниками были
 * только Черты, Таланты и Расы, «активен всегда» держалось само собой, и
 * разовой выдачи при createItem хватало.
 *
 * Отличие от первой выдачи (applyMechEntry) сознательное: там Талант умеет
 * не задвоиться и вернуть опыт за совпадение (findSameTalent/refundXP), здесь
 * — нет. Локус даёт Hatred на бой, а не покупает его персонажу: возвращать за
 * него опыт при каждом переключении значило бы печатать опыт кнопкой.
 * Поэтому включение кладёт СВОЮ копию с меткой abilityEntryId, а выключение
 * снимает ровно её, не трогая одноимённый Талант, купленный персонажем.
 */
export async function syncGrantedAbilities(sourceItem) {
  const actor = sourceItem.parent;
  if (!(actor instanceof Actor)) return;
  const all = collectDirectAbilityEntries(getItemMechanics(sourceItem), actor, sourceItem, { ignoreWhen: true });
  if (!all.length) return;
  const entries = all.filter(e => entryWhenOk(actor, e, sourceItem));

  const grantedNow = actor.items.filter(i =>
    i.getFlag(FLAG, "grantedByItem") === sourceItem.id && i.getFlag(FLAG, "abilityEntryId"));

  if (!isItemActive(sourceItem)) {
    const gone = grantedNow.filter(i => actor.items.has?.(i.id) ?? true).map(i => i.id);
    if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
    return;
  }

  // Условие «Когда» записи больше не выполняется (вышел из Ярости, сменился
  // Тир Ран…) — выданное ею снимается, как эффект у syncMechanicsEffects
  // (wdbc-0diqq: раньше Черта «пока в Ярости» оставалась висеть).
  // Только записи И-цепочек (all) — выдачу ИЛИ-выбора не трогаем.
  const allIds = new Set(all.map(e => e.id));
  const passingIds = new Set(entries.map(e => e.id));
  const stale = grantedNow.filter(i => {
    const id = i.getFlag(FLAG, "abilityEntryId");
    return allIds.has(id) && !passingIds.has(id);
  });
  // Параллельная сверка соседнего хука могла уже снять (QA 28.12: «id … does not exist»).
  const staleIds = stale.filter(i => actor.items.has?.(i.id) ?? true).map(i => i.id);
  if (staleIds.length) await actor.deleteEmbeddedDocuments("Item", staleIds);

  const haveIds = new Set(grantedNow.map(i => i.getFlag(FLAG, "abilityEntryId")));
  const live = hasLiveSyncedGrants(sourceItem);
  const toCreate = [];
  for (const e of entries) {
    if (haveIds.has(e.id)) continue;
    const src = await resolveMechSource(e);
    const data = src ? src.toObject() : {
      name: e.sourceName || "?", type: e.kind,
      img: e.sourceImg || "icons/svg/aura.svg", system: {}
    };
    delete data._id;
    if (e.kind === "talent" && live) {
      // У персонажа этот Талант уже есть (куплен, или дан другим источником) —
      // второй копии «в подарок» не кладём: она задваивала бы строку и, будучи
      // бесплатной, не нужна. Снимать при извлечении импланта тоже нечего.
      const same = findSameTalent(actor.items, { name: data.name,
        system: { specialization: e.specialization || data.system?.specialization || "" } });
      if (same && same.getFlag(FLAG, "grantedByItem") !== sourceItem.id) continue;
      // Дар, а не покупка — как у applyMechEntry: цена 0, опыта не стоит.
      data.system = { ...(data.system || {}), granted: true, purchased: false, cost: 0 };
    }
    if (e.kind === "trait" && e.rating !== "" && e.rating != null && "rating" in (data.system || {})) {
      // Черта-шаблон «(X)»: эффект двигается вместе с рейтингом, как у applyMechEntry
      // («Unnatural T (+PR)» психосилы иначе давала бы +1 шаблона, core-6 6a).
      const r = mechFormulaTotalSafe(e.rating, mechItemRollData(actor, sourceItem));
      rescaleTraitByRating(data, r);
      data.system.rating = r;
    }
    if (e.kind === "talent" && e.specialization) data.system.specialization = e.specialization;
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}),
      ...grantedTraitFlags(e), grantedByItem: sourceItem.id, abilityEntryId: e.id } };
    toCreate.push(data);
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
}

// Поля записи, где Конструктор принимает формулу (rules/mech-formula.mjs).
const FORMULA_FIELDS = ["value", "rating", "rating2", "integralRating", "auraRadius", "armourValue", "movementValue", "weightValue", "absorptionValue"];
const PLAIN_NUMBER = /^\s*[+-]?\d+(\.\d+)?\s*$/;
/** Формула, а не число и не кубы (кубы бросаются один раз при выдаче — так задумано). */
export const isLiveFormula = v => typeof v === "string" && v.trim() !== "" && !PLAIN_NUMBER.test(v) && !DICE_RATING.test(v);

/** Изменения актора, от которых зависят формулы Механики (mechRollData: Cor.b, характеристики, PR). */
export function formulaInputsChanged(changed) {
  const sys = changed?.system;
  return !!sys && (sys.corruption !== undefined || sys.characteristics !== undefined || sys.psyker !== undefined
    || sys.subraceTier !== undefined);
}

/**
 * Аудит 25.12, баг 1: бонусы «½Cor.b», «A.b×2», «+PR» считались один раз — при выдаче.
 * Набрал Порчу или вкачал характеристику — эффект и рейтинг выданной Черты оставались
 * прежними. Пересверяет предметы актора с формулами: эффекты (syncMechanicsEffects сам
 * ничего не пишет, если число то же), выданные Черты с изменившимся рейтингом (снять и
 * выдать заново, тем же путём, что у психосил по эPR) и радиус управляемой ауры.
 */
export function refreshActorFormulaMechanics(actor) {
  if (!(actor instanceof Actor)) return;
  // Две быстрые смены Порчи — два прохода; очередь по актору не даёт им перекрыться.
  return queueByItem(actor, () => _refreshActorFormulaMechanics(actor));
}

/** Отпечаток входов формул Механики (Cor.b, Порча, PR, Подраса, характеристики) — для сверки «изменилось ли». */
export function formulaInputSignature(actor) {
  const s = actor?.system ?? {};
  const chars = Object.entries(s.characteristics ?? {}).map(([k, c]) => `${k}:${c?.total ?? ""}/${c?.bonus ?? ""}`).join(",");
  return [s.corruptionBonus, s.corruption?.value, s.psyker?.rating, s.subraceTier, chars].join("|");
}
const lastFormulaSig = new WeakMap();

/**
 * Риск 2 аудита 25.12: Cor.b, характеристики и PR меняют не только правки актора, но и эффекты и
 * предметы (снял пояс +10 S, выключил эффект). Пересчёт — только если отпечаток входов сменился.
 * Записи самого пересчёта входы обычно не меняют; формула от собственного результата («Бонус S» =
 * S.b) меняет их каждый раз и крутилась бы вечно — после FORMULA_CHAIN_LIMIT проходов подряд стоп
 * с предупреждением. Очередь — та же, по актору.
 */
const FORMULA_CHAIN_LIMIT = 10, FORMULA_CHAIN_GAP_MS = 1000;
const formulaChain = new WeakMap();   // актор → { n, at }: проходы, идущие один за другим
export function refreshFormulasOnInputChange(actor) {
  if (!(actor instanceof Actor)) return;
  return queueByItem(actor, async () => {
    const sig = formulaInputSignature(actor);
    if (lastFormulaSig.get(actor) === sig) return;
    const prev = formulaChain.get(actor);
    const n = prev && Date.now() - prev.at < FORMULA_CHAIN_GAP_MS ? prev.n + 1 : 1;
    formulaChain.set(actor, { n, at: Date.now() });
    if (n > FORMULA_CHAIN_LIMIT) {
      if (n === FORMULA_CHAIN_LIMIT + 1) ui.notifications?.warn(`⚠️ ${actor.name}: формула Механики зависит от собственного результата — пересчёт остановлен. Проверьте записи Конструктора на его предметах.`);
      return;
    }
    lastFormulaSig.set(actor, sig);
    await _refreshActorFormulaMechanics(actor);
    formulaChain.set(actor, { n, at: Date.now() });
  });
}

/**
 * Новый рейтинг выданной Черты — тем же документом: выбор игрока (integralChosen —
 * «какие атаки есть у существа»), правки и id сохраняются. Эффекты шаблона «(X)»
 * следуют за числом, как при выдаче (rescaleTraitByRating); урон выданных атак и ауру
 * пересчитывает хук updateItem по system.rating (warhammer-dbc.mjs).
 */
async function rerateGrantedTrait(trait, rating) {
  const data = trait.toObject();
  rescaleTraitByRating(data, rating);
  await trait.update({ system: { ...data.system, rating } });
  const fx = (data.effects ?? []).map(e => (e.system?.changes
    ? { _id: e._id, "system.changes": e.system.changes } : { _id: e._id, changes: e.changes ?? [] }));
  if (fx.length && typeof trait.updateEmbeddedDocuments === "function") await trait.updateEmbeddedDocuments("ActiveEffect", fx);
}

async function _refreshActorFormulaMechanics(actor) {
  for (const item of [...(actor.items ?? [])]) {
    const entries = flattenMechEntries(getItemMechanics(item));
    const formulas = entries.filter(e => FORMULA_FIELDS.some(f => isLiveFormula(e?.[f])));
    if (!formulas.length) continue;
    if (formulas.some(e => e.kind !== "trait" && e.kind !== "talent" && e.kind !== "aura")) await syncMechanicsEffects(item);
    if (formulas.some(e => e.kind === "aura") || item.getFlag?.(FLAG, "aura")?.managed) await syncAuraFlag(item);
    if (!formulas.some(e => e.kind === "trait" && isLiveFormula(e.rating)) || !isItemActive(item)) continue;
    const direct = collectDirectAbilityEntries(getItemMechanics(item), actor, item, { ignoreWhen: true })
      .filter(e => isLiveFormula(e.rating));
    const granted = actor.items.filter(i => i.getFlag(FLAG, "grantedByItem") === item.id);
    const rd = mechItemRollData(actor, item);
    const byId = new Map(direct.map(e => [e.id, e]));
    for (const trait of granted) {
      const e = byId.get(trait.getFlag(FLAG, "abilityEntryId"));
      if (e?.kind !== "trait" || !("rating" in (trait.system ?? {}))) continue;
      // Рейтинг Machine несёт и вклад «Плоти Слабой» (флаг на Черте) — пересчёт формулы его не стирает.
      const rating = mechFormulaTotalSafe(e.rating, rd) + contribOf(trait);
      if (Number(trait.system.rating) !== rating) await rerateGrantedTrait(trait, rating);
    }
  }
}

/**
 * Снимает Черты/Таланты, выданные И-цепочками sourceItem, чей гейт «Когда»
 * больше не проходит (смена субмутации/Геносемени/Мастерства и т.п.) —
 * та же половина логики, что в syncGrantedAbilities выше, НО без её гейта по
 * isItemActive(sourceItem): тот решает другой вопрос («включён ли сам
 * источник» — напр. установлен ли Имплант) и раньше для kind:"trait"/
 * "talent" вообще не проверялся (applyMechEntry выдаёт их безусловно при
 * первом применении) — заводить этот гейт здесь заодно значило бы менять
 * поведение не по теме задачи. Зовётся из _applyItemMechanics на КАЖДОЕ
 * применение Механики, не только по toggle-источникам (task-8cfb, живая
 * проверка 22.10.2026: мусор от Majestic Horns копился при каждой смене
 * субмутации, потому что это не вызывалось вовсе).
 *
 * Снятую запись убираем и из `applied` (persisted вызывающим как
 * mechanicsApplied) — иначе обещание строки applyMechEntry «не пройдено
 * «Когда» — пропускаем БЕЗ отметки applied, чтобы остаться кандидатом на
 * будущее» не сдержится: единожды отмеченную запись applyMechEntry больше не
 * трогает никогда, даже если снятая здесь субмутация потом выпадет снова.
 */
async function removeStaleAbilityGrants(sourceItem, applied) {
  const actor = sourceItem.parent;
  if (!(actor instanceof Actor)) return;
  const all = collectDirectAbilityEntries(getItemMechanics(sourceItem), actor, sourceItem, { ignoreWhen: true });
  if (!all.length) return;
  const allIds = new Set(all.map(e => e.id));
  const passingIds = new Set(all.filter(e => entryWhenOk(actor, e, sourceItem)).map(e => e.id));
  // actor.items не всегда задан (лёгкие фикстуры/превью) — тем же приёмом,
  // что duplicate-grants.mjs::findSameTalent(items = []).
  const grantedNow = (actor.items ?? []).filter(i =>
    i.getFlag(FLAG, "grantedByItem") === sourceItem.id && i.getFlag(FLAG, "abilityEntryId"));
  const stale = grantedNow.filter(i => {
    const id = i.getFlag(FLAG, "abilityEntryId");
    return allIds.has(id) && !passingIds.has(id);
  });
  if (!stale.length) return;
  await actor.deleteEmbeddedDocuments("Item", stale.map(i => i.id));
  for (const i of stale) applied?.delete(i.getFlag(FLAG, "abilityEntryId"));
}

/**
 * Пересверяет Черты/Таланты, выданные записями с условием «Рядовой»
 * (when.predicates.rankAndFile), после смены system.rankAndFile. Раса выдаёт
 * их на Этапе 1 Мастера, а флажок ставится только на Этапе 2 — без пересверки
 * Рядовой Человек сохранил бы чемпионские Черты (корбук стр. 5), а снявший
 * флажок при повторном проходе остался бы без них.
 *
 * Трогает только такие записи: общий syncGrantedAbilities выдачу по
 * несработавшему условию не снимает, и менять это для всех источников разом
 * здесь незачем.
 */
export async function syncRankAndFileGrants(actor) {
  if (!(actor instanceof Actor)) return;
  for (const item of [...actor.items]) {
    const gated = collectDirectAbilityEntries(getItemMechanics(item))
      .filter(e => e.when?.predicates && Object.hasOwn(e.when.predicates, "rankAndFile"));
    for (const e of gated) {
      const granted = actor.items.filter(i =>
        i.getFlag(FLAG, "grantedByItem") === item.id && i.getFlag(FLAG, "abilityEntryId") === e.id);
      const ok = entryWhenOk(actor, e, item);
      if (!ok && granted.length) await actor.deleteEmbeddedDocuments("Item", granted.map(i => i.id));
      if (ok && !granted.length) await applyMechEntry(actor, e, item);
    }
  }
}

/** Условия «Когда», которые зависят от надетой брони и установленных имплантов. */
const GEAR_GATED_PREDICATES = ["bionicOrMetalArmour"];

/** Есть ли у предмета долговечная запись с условием по снаряжению (чистая функция). */
export function hasGearGatedDurable(item) {
  return collectMechEntries(getItemMechanics(item)).durable
    .some(e => GEAR_GATED_PREDICATES.some(k => e.when?.predicates && Object.hasOwn(e.when.predicates, k)));
}

/**
 * Броню надели или сняли, бионику поставили или извлекли: эффекты долговечных
 * записей с условием по снаряжению (Доктрина Лорентика: +I.b×2 к WS/BS/S/A
 * при бионике или металлической броне) пересобираются у всех предметов актора.
 * Сама сборка эффектов смотрит «Когда» только при правке своего предмета.
 */
export async function syncGearGatedEffects(actor) {
  if (!(actor instanceof Actor)) return;
  for (const item of [...actor.items]) {
    if (hasGearGatedDurable(item)) await syncMechanicsEffects(item);
  }
}

/**
 * Подавляет/возвращает ВСЕ Мутации/Дары актора, кроме источника (Pure Form) —
 * тонкая обёртка над rules/mutation-suppression.mjs, передающая ей свои же
 * локальные функции пересинхронизации (dependency injection, см. шапку того
 * модуля — так исключён цикл item-script → mutation-suppression → mechanics
 * → item-script). Экспортирована сюда же, откуда её достаёт
 * runMechScriptEntry, чтобы дать script-контексту kind:"script" (wdbc-1rno,
 * Pure Form/Чистая Форма).
 */
/**
 * Элитный Архетип целиком гаснет и возвращается (rules/archetype-suppression.mjs):
 * Сила Из Плоти — живое условие (Machine, чужой Фрейм), Соглашение Доблести —
 * срок в мировом времени. Флаг на каждом Таланте/Черте Архетипа (их читают
 * isItemActive и itemsNamed) и archetypeCharsOff на предмете Архетипа (бонусы
 * к Характеристикам) — та же цепочка пересинхронизации, что у Пустоты Парии.
 * @returns {Promise<string[]>} имена предметов, сменивших состояние
 */
/**
 * Благородство Обязывает (core-13 п.4): провал теста Страха или Подавления —
 * Архетип Герольда гаснет до конца боя (вне боя — до смены сцены).
 */
export async function noblesseObligeFailed(actor, what = "Страх") {
  if (!actor || !hasNoblesseOblige(actor)) return false;
  // Бой — тот, в котором стоит сам актор (не «бой, открытый у ГМа»); вне боя —
  // сцена, на которой провал (ревью core-13: перезагрузка страницы не снимает).
  const { combatOfActor } = await import("../combat/actor-combat.mjs");
  const combatId = combatOfActor(actor)?.id ?? "";
  const sceneId = combatId ? "" : (globalThis.canvas?.scene?.id ?? game.scenes?.active?.id ?? "");
  await actor.setFlag(FLAG, ARCH_TIMED_FLAG, { [HERALD]: { combatId, sceneId, reason: `провален тест: ${what}` } });
  await syncArchetypeSuppression(actor);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">Благородство Обязывает — ${esc(actor.name)}</div><div class="roll-threshold">Провален тест (${esc(what)}): Таланты и Черты Герольда не действуют до конца ${combatId ? "боя" : "сцены"}.</div></div>` });
  return true;
}

/** Снять «до конца боя/сцены» Герольда (конец боя — combatId, смена сцены — без боя). */
export async function clearNoblesseOblige(actor, combatId = null) {
  const raw = actor?.getFlag?.(FLAG, ARCH_TIMED_FLAG) ?? {};
  const v = raw[HERALD];
  if (!v || v.until != null) return;
  if (combatId !== null && v.combatId && v.combatId !== combatId) return;
  await actor.setFlag(FLAG, ARCH_TIMED_FLAG, { [HERALD]: null });
  await syncArchetypeSuppression(actor);
}

export async function syncArchetypeSuppression(actor, now = Number(game?.time?.worldTime) || 0) {
  const names = [];
  if (!actor?.items) return names;
  const set = suppressedArchetypes(actor, now);
  for (const item of [...actor.items]) {
    const isArch = item.type === "eliteArchetype";
    if (!isArch && !suppressibleArchetypeOf(item)) continue;
    const want = itemShouldBeSuppressed(actor, item, now, set);
    const key = isArch ? ARCH_CHARS_FLAG : ARCH_ITEM_FLAG;
    if (!!item.getFlag(FLAG, key) === want) continue;
    await item.setFlag(FLAG, key, want);
    await syncItemEffectsDisabled(item);
    if (!isArch) {
      await syncWeaponPropItemEffects(item);
      await syncGrantedAbilities(item);
      await syncGrantedEquipment(item);
    }
    names.push(item.name);
  }
  return names;
}

/**
 * Пустота Парии / поле Дискорданта (rules/null-zones.mjs): гасит на акторе
 * сверхъестественные мутации/Дары (в Пустоте) и электронные импланты (в поле)
 * флагом nullSuppressed и возвращает их при выходе — та же цепочка
 * пересинхронизации, что у Чистой Формы ниже. Зовётся хуком на появление/
 * снятие Черты-метки зоны и на новую мутацию/имплант (warhammer-dbc.mjs).
 * `zoneChanged: false` — повод не вход/выход, а новая мутация: Пустота та же,
 * пересобирать спорные нечего, а новая свои выдачи получает сама (applyMechEntry).
 * Пересборка в этот момент шла внахлёст с первой выдачей и клала Черту дважды
 * (QA 07.12: «Массивный Интеллект» — две Unnatural Intelligence).
 * @returns {Promise<string[]>} имена предметов, сменивших состояние
 */
export async function syncNullZoneSuppression(actor, { zoneChanged = true } = {}) {
  const names = [];
  for (const item of [...(actor?.items ?? [])]) {
    let want;
    if (item.type === "mutation") want = voidSuppressesMutation(actor, item);
    else if (item.type === "implant") want = fieldDisablesImplant(actor, item);
    else continue;
    if (!!item.getFlag(FLAG, "nullSuppressed") === want) {
      // Спорная мутация гаснет не целиком, а записями с when.predicates
      // { inPariahVoid: false } (rules/void-split.mjs, task-f568): живые
      // правила следят сами, а эффекты, выданные Черты/Таланты и интегральные
      // атаки пересобираются здесь же, при входе/выходе из Пустоты.
      if (zoneChanged && item.type === "mutation" && !want && hasVoidGatedEntries(getItemMechanics(item))) {
        await syncMechanicsEffects(item);
        await syncGrantedAbilities(item);
        await syncGrantedEquipment(item);
      }
      continue;
    }
    await item.setFlag(FLAG, "nullSuppressed", want);
    await syncItemEffectsDisabled(item);
    await syncWeaponPropItemEffects(item);
    await syncGrantedAbilities(item);
    await syncGrantedEquipment(item);
    names.push(item.name);
  }
  return names;
}

/**
 * Психосила включилась/погасла (поддержание, срок) или сменила эPR каста
 * (core-6 6a, rules/psy-grants.mjs): эффекты, свойства, выдачи Черт/Талантов
 * и снаряжения — по isItemActive; при новом эPR пересобираются формулы «pr»
 * долговечных записей, а Черты с рейтингом от PR выдаются заново («Burrower (PR)»).
 */
// Очередь на силу: манифестация пишет срок и эPR двумя update подряд — два хука
// вперемешку оба не нашли бы выдачу и создали бы её дважды.
const _psySyncQueue = new Map();
export function syncPsyPowerMechanics(item, opts = {}) {
  const key = item?.uuid ?? item?.id;
  const prev = _psySyncQueue.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(() => _syncPsyPowerMechanics(item, opts));
  _psySyncQueue.set(key, next);
  const done = () => { if (_psySyncQueue.get(key) === next) _psySyncQueue.delete(key); };
  next.then(done, done);
  return next;
}
async function _syncPsyPowerMechanics(item, { epr = false } = {}) {
  const actor = item?.parent;
  if (!(actor instanceof Actor)) return;
  if (epr) await syncMechanicsEffects(item);
  await syncItemEffectsDisabled(item);
  await syncWeaponPropItemEffects(item);
  if (epr && isItemActive(item)) {
    const entries = collectDirectAbilityEntries(getItemMechanics(item), actor, item, { ignoreWhen: true });
    const granted = actor.items.filter(i => i.getFlag(FLAG, "grantedByItem") === item.id);
    const stale = psyGrantsToRegrant(entries, granted, mechItemRollData(actor, item));
    if (stale.length) await actor.deleteEmbeddedDocuments("Item", stale);
  }
  await syncGrantedAbilities(item);
  await syncGrantedEquipment(item);
}

export async function setMutationsSuppressed(sourceItem, suppressed) {
  return _setMutationsSuppressed(sourceItem, suppressed, {
    syncItemEffectsDisabled, syncWeaponPropItemEffects, syncGrantedAbilities, syncGrantedEquipment
  });
}

// ── Живая пересборка эффектов ───────────────────────────────────────────────
//
// Долговечные записи — не разовое действие «получил предмет → применили», а
// конфигурация: их эффекты пересобираются при КАЖДОЙ правке Механики, иначе
// настройка предмета, уже лежащего на акторе, никуда не доходит (wdbc-473).
// Тем же приёмом живёт kind:"weaponProp" (syncWeaponPropItemEffects выше).
//
// Разовых записей (Порча, Раны, Слаженность, выдача предмета/Черты/Таланта,
// Код) это не касается: повтор бросил бы кубик заново и выдал второй предмет.
/**
 * equipInstall (только в JSON пака, редактора нет — как equipBudgetMin):
 * выданный имплант сразу «хирургически установлен» (флаг installed, читает
 * rules/item-gates.mjs::isImplantActive). Фрейм Паладина: бионика фрейма — его
 * тело, а не запчасти в рюкзаке (решение Сергея 27.11.2026).
 */
export function grantedInstallFlag(entry, data) {
  return entry?.equipInstall && data?.type === "implant" ? { installed: true } : {};
}

/**
 * Запись выдачи — встроенная часть оружия («сразу установлен» у
 * kind:"equipment" на стволе): живёт, пока оружие у актора, надето оно или
 * лежит в рюкзаке (syncGrantedEquipment).
 */
export function isIntegralWeaponPart(entry, sourceItem) {
  return !!entry?.equipInstall && entry.kind !== "integralAttack" && sourceItem?.type === "weapon" && !!sourceItem?.id;
}

/**
 * Встроенный мод оружия (595-r0; книга, таблицы оружия «(+Scope, Red-Dot)»):
 * оружие с записью equipment + equipInstall выдаёт Модификацию сразу
 * установленной на себя (installedOn = id оружия) и без своего веса — она
 * часть оружия; теста установки нет («получены одновременно с оружием»,
 * стр. 199). Откат — общий grantedByItem: ушло оружие, ушёл и мод.
 */
export function mountGrantedWeaponMod(entry, data, sourceItem) {
  if (!isIntegralWeaponPart(entry, sourceItem) || data?.type !== "weaponMod") return data;
  data.system = { ...(data.system || {}), installedOn: sourceItem.id, weight: 0 };
  return data;
}

export const DURABLE_MECH_KINDS = new Set(["characteristic", "weight", "movement", "poolMax", "armour", "absorption"]);

/**
 * Эффект, отыгрывающий одну долговечную запись. Метка — id самой записи.
 *
 * `value`/`weightValue`/`movementValue`/`armourValue` — формула Механики
 * (mech-formula.mjs), не голое число: «cor/2», «ag*2», «ceil(cor/2)» и т.п.,
 * как их даёт книга («Flyer (A.b×2)», «Natural Armour (½Cor.b, окр.▲)»).
 * Простое число внутри формулы работает как раньше. Считается ЗАНОВО при
 * каждой пересинхронизации (см. syncMechanicsEffects) — если Cor или другая
 * характеристика изменится, эффект подхватит новое значение при следующей
 * правке Механики предмета или броске субмутации, но не мгновенно сам по
 * себе (тот же уровень «живости», что у остальной Механики).
 */
function mechEffectData(entry, sourceItem, actor = null) {
  // «rating» — рейтинг самой Черты (Двусоставный (X) → +X к SPD).
  const rd = mechItemRollData(actor, sourceItem);
  const num = f => mechFormulaTotalSafe(f, rd);
  const changes = [];
  if (entry.kind === "characteristic") {
    const key = characteristicEffectKey(entry);
    changes.push({ key, type: entry.op, value: num(entry.value),
                   phase: expectedPhase(key), priority: 0 });
  } else if (entry.kind === "weight") {
    const value = num(entry.weightValue);
    if (entry.weightMode === "index") {
      const key = `system.encumbrance.indexBonus.${entry.weightScope}`;
      changes.push({ key, type: "add", value, phase: expectedPhase(key), priority: 0 });
    } else {
      const targets = entry.weightScope === "all" ? ["carry", "lift", "push"] : [entry.weightScope];
      for (const t of targets) {
        const key = `system.encumbrance.${t}`;
        changes.push({ key, type: "add", value, phase: expectedPhase(key), priority: 0 });
      }
    }
  } else if (entry.kind === "movement") {
    const key = entry.movementTarget === "spd"
      ? "system.movement.spdBonus" : `system.movement.${entry.movementTarget}`;
    changes.push({ key, type: entry.op, value: num(entry.movementValue),
                   phase: expectedPhase(key), priority: 0 });
  } else if (entry.kind === "poolMax") {
    // «infamy» — сдвиг максимума Бесчестия Хаосита (Inf.b ± N, apps/infamy-points.mjs):
    // fate.max у Хаосита не читается, +1 туда молча пропадал.
    const key = entry.poolTarget === "ablativeWounds" ? "system.wounds.ablativeMax"
      : entry.poolTarget === "infamy" ? "system.infamyMaxMod" : "system.fate.max";
    changes.push({ key, type: "add", value: num(entry.value),
                   phase: expectedPhase(key), priority: 0 });
  } else if (entry.kind === "armour") {
    // «eye» — броня глаз (Зрящие Рога): не локация AP_LOCATIONS, а своё поле
    // absorption.eyeBonus, которое читает только попадание в Глаз.
    if (entry.armourLocation === "eye") {
      changes.push({ key: EYE_ARMOUR_KEY, type: entry.op === "subtract" ? "subtract" : "add",
                     value: num(entry.armourValue),
                     phase: expectedPhase(EYE_ARMOUR_KEY), priority: 0 });
    }
    const locs = entry.armourLocation === "eye" ? []
      : entry.armourLocation === "all" ? Object.keys(AP_LOCATIONS) : [entry.armourLocation];
    for (const loc of locs) {
      const key = `system.armorBonus.${loc}`;
      changes.push({ key, type: entry.op === "subtract" ? "subtract" : "add",
                     value: num(entry.armourValue),
                     phase: expectedPhase(key), priority: 0 });
    }
  } else if (entry.kind === "absorption") {
    const abs = parseAbsorptionTarget(entry.absorptionTarget);
    if (abs) {
      const key = abs.path;
      changes.push({ key, type: entry.op === "subtract" ? "subtract" : "add",
                     value: num(entry.absorptionValue),
                     phase: expectedPhase(key), priority: 0 });
    }
  }
  return {
    name: describeMechEntry(entry), img: sourceItem.img,
    system: { changes },
    flags: { [FLAG]: { mechEntry: entry.id } }
  };
}

/**
 * Долговечные записи И-цепочек и id ВСЕХ записей предмета.
 *
 * ИЛИ-ветки пропускаются намеренно, как и в collectDirectEquipmentEntries:
 * выбор в них делается ОДИН РАЗ диалогом при получении предмета, и пересборка
 * либо переиграла бы его, либо отыграла бы сразу все альтернативы.
 */
function collectMechEntries(groups) {
  const durable = [], allIds = new Set(), durableKindIds = new Set();
  const walk = (entries, operator) => {
    for (const e of entries || []) {
      allIds.add(e.id);
      if (e.kind === "group" && e.group) { walk(e.group.entries, e.group.operator); continue; }
      // durableKindIds — записи, чей ТЕКУЩИЙ вид вообще умеет эффект, независимо
      // от ветки И/ИЛИ и полноты заполнения. Отдельно от durable, потому что
      // отвечает на другой вопрос: не «какой эффект собрать», а «вправе ли эта
      // запись иметь эффект хоть какой-то» (см. syncMechanicsEffects, wdbc-cx1x).
      if (DURABLE_MECH_KINDS.has(e.kind)) durableKindIds.add(e.id);
      if (operator !== "OR" && DURABLE_MECH_KINDS.has(e.kind) && isEntryComplete(e)) durable.push(e);
    }
  };
  for (const g of groups || []) walk(g.entries, g.operator);
  return { durable, allIds, durableKindIds };
}

/**
 * Приводит эффекты предмета в соответствие с его Механикой. Идемпотентна:
 * совпало — не пишет. Трогает только СВОИ эффекты (метка mechEntry): ручной
 * эффект ГМа и след миграции остаются на месте.
 */
// Очередь сверки эффектов по предмету (wdbc-hbxrl) — тот же приём, что
// _mechRuns у applyItemMechanics ниже. Сохранение Механики зовёт сверку
// напрямую (saveMechanics), и тут же хук updateItem на акторе зовёт её ещё раз
// через applyItemMechanics. Две параллельные сверки видят один и тот же
// снимок item.effects и обе удаляют эффект сменившей вид записи — вторая
// падает «ActiveEffect … does not exist!» (разовая красная плашка при смене
// вида записи Конструктора). По очереди вторая видит уже итог первой.
// Очередь общая с включением эффектов (syncItemEffectsDisabled, аудит 25.12 — гонка при снятии поддержания).
export function syncMechanicsEffects(item) {
  return queueByItem(item, () => _syncMechanicsEffects(item));
}

async function _syncMechanicsEffects(item) {
  const actor = item.parent instanceof Actor ? item.parent : null;
  const { durable, allIds, durableKindIds } = collectMechEntries(getItemMechanics(item));
  // durableIds — ВСЕ И-ветвенные долговечные записи, даже те, чьё «Когда»
  // сейчас не выполнено: их эффект должен ИСЧЕЗНУТЬ (не просто не появиться),
  // а не остаться от прошлого раза, когда условие ещё выполнялось.
  const durableIds = new Set(durable.map(e => e.id));
  const wanted = new Map(durable.filter(e => entryWhenOk(actor, e, item)).map(e => [e.id, mechEffectData(e, item, actor)]));

  const toDelete = [], toCreate = [];
  const seen = new Set();
  for (const fx of item.effects ?? []) {
    const entryId = fx.getFlag?.(FLAG, "mechEntry");
    if (!entryId) continue;
    // Запись убрали с листа — уносим и её эффект.
    if (!allIds.has(entryId)) { toDelete.push(fx.id); continue; }
    const want = wanted.get(entryId);
    if (!want) {
      // Три случая на одну ветку, и они разные:
      //  - И-ветвенная запись, чьё «Когда» сейчас не выполнено — эффект следом
      //    за ней (durableIds);
      //  - запись СМЕНИЛА вид на такой, что эффектов не заводит вовсе
      //    (wdbc-cx1x) — эффект от прежнего вида уносим, откуда бы он ни
      //    взялся: новая запись Конструктора всегда начинается видом
      //    «Характеристика» и сразу создаёт эффект, так что переключение вида
      //    на нужный оставляло молча работающий фантомный бонус навсегда;
      //  - ИЛИ-ветвенная запись, чей вид ПО-ПРЕЖНЕМУ долговечен, — не трогаем:
      //    выбор в ИЛИ делается один раз диалогом при выдаче, и созданный тогда
      //    эффект есть единственный след этого выбора.
      if (durableIds.has(entryId) || !durableKindIds.has(entryId)) toDelete.push(fx.id);
      continue;
    }
    // На одну запись — ровно один эффект (wdbc-b3mz). Второй и последующие
    // уносим, откуда бы они ни взялись: гонка при сохранении, двойной вызов,
    // старые данные из мира. Без этого один раз задвоившийся эффект оставался
    // задвоенным навсегда — обход помечал запись увиденной и шёл дальше, а
    // Черта «+1 к Силе» тихо давала +2. Проверка идёт ДО сравнения содержимого:
    // копия может отличаться от эталона, и тогда её незачем ни оставлять, ни
    // пересоздавать — она просто лишняя.
    if (seen.has(entryId)) { toDelete.push(fx.id); continue; }
    seen.add(entryId);
    const same = fx.name === want.name
      && JSON.stringify(fx.system?.changes ?? []) === JSON.stringify(want.system.changes);
    if (!same) { toDelete.push(fx.id); toCreate.push(want); }
  }
  for (const [id, want] of wanted) if (!seen.has(id)) toCreate.push(want);

  if (toDelete.length) await item.deleteEmbeddedDocuments("ActiveEffect", toDelete);
  if (toCreate.length) await item.createEmbeddedDocuments("ActiveEffect", toCreate);
  // wdbc-s9dj: createEmbeddedDocuments не проставляет disabled — новый эффект
  // приходит включённым по умолчанию Foundry, даже если сам предмет сейчас
  // неактивен (психосила/техночудо с isSustained=false и т.п., см.
  // isItemActive выше). Раньше это гасил только ручной клик по тумблеру
  // «Поддерживать» (sheets/tabs/psychic.mjs) — при ПЕРВОЙ выдаче предмета или
  // любой правке его Механики бонус (характеристика/броня/движение/лимит
  // пула) висел включённым до первого клика игрока. Безусловно (не только
  // когда toDelete/toCreate непусты) — идемпотентна и дёшева, а без этого
  // осталась бы дыра «Механика не поменялась, но isItemActive успел
  // измениться где-то ещё до этого вызова». Без очереди: мы уже в ней.
  await syncItemEffectsDisabledNow(item);
}

/**
 * Применяет ОДНУ группу (И — все записи, ИЛИ с >1 завершённой записью —
 * диалог выбора одной) — общая для верхнеуровневых групп И ВЛОЖЕННЫХ
 * подгрупп (kind:"group"), рекурсия идёт через applyMechEntry ⇄ здесь.
 */
/**
 * Ветки ИЛИ-выбора, которые вообще можно выбрать: завершённые и прошедшие
 * своё «Когда». Ветка, которую applyMechEntry всё равно отбросит по «Когда»
 * (Дар чужого Бога-покровителя у Божественно Одарённого Нумена), в диалог
 * не попадает — иначе выбор молча не давал ничего.
 */
export function orChoiceEntries(actor, entries, sourceItem) {
  return (entries || []).filter(isEntryComplete).filter(e => entryWhenOk(actor, e, sourceItem));
}

/**
 * Выбор в ИЛИ-группе уже сделан — по ВСЕМ её веткам, а не по прошедшим «Когда»
 * (wdbc-6rjtc.5): Дар Кхорна, взятый при Покровителе Кхорн, остаётся выбором и
 * после смены Покровителя — иначе следующая правка Механики выдала бы второй
 * Дар или молча единственную оставшуюся ветку «мутация».
 */
function orChoiceMade(group, applied) {
  return (group?.entries || []).filter(isEntryComplete).some(e => branchTaken(e, applied));
}

/** Ветка отыграна: сама запись, а у ветки-подгруппы (Дом навигатора) — любой её лист; отметку получают только листья. */
function branchTaken(entry, applied) {
  if (entry?.kind === "group") return (entry.group?.entries || []).some(e => branchTaken(e, applied));
  return applied.has(entry?.id);
}

async function applyGroupEntries(actor, group, sourceItem, applied) {
  const isOr = group?.operator === "OR";
  // Выбор делается ОДИН раз: если одна из веток уже отыграна, вопрос задан и
  // отвечен — переспрашивать на каждой правке Механики нельзя.
  if (isOr && orChoiceMade(group, applied)) return;
  const entries = isOr
    ? orChoiceEntries(actor, group?.entries, sourceItem)
    : (group?.entries || []).filter(isEntryComplete);
  if (!entries.length) return;
  if (isOr && entries.length > 1) {
    const chosen = await showMechChoiceDialog(sourceItem, entries);
    if (chosen) await applyMechEntry(actor, chosen, sourceItem, true, applied);
  } else {
    // Опрос вложенных ИЛИ-подгрупп (showMechChoiceDialog) и прямых записей
    // spec-выбора (showSpecChoiceDialog — «Общие знания», «Учёные знания» и
    // т.п., specKey:"__choice__") сам по себе ничего не пишет в актора —
    // запись происходит только внутри applyMechEntry, ПОСЛЕ ответа. Поэтому
    // вопросы для СОСЕДНИХ записей этой И-группы можно задать ОДНОВРЕМЕННО
    // (в Мастере создания коллектор получает все строки выбора сразу, а не
    // одну за другой — иначе Расы с несколькими spec-выборами всплывали по
    // одной строке за клик «Далее», в отличие от Архетипов с ИЛИ-подгруппами,
    // см. wdbc-2ot) — а сама ЗАПИСЬ в актора всё равно идёт строго по одной,
    // в неизменном исходном порядке ниже. Порядок применения (и то, от чего
    // зависят «Когда» и общие поля вроде Порчи/Ран) не меняется — меняется
    // только момент, в который задаётся вопрос, а не момент записи.
    // Единственная ветка ИЛИ (прочие отсеяло «Когда») — всё равно выбор:
    // долговечной записи эффект заводит только выдача (fromChoice),
    // пересборка syncMechanicsEffects ИЛИ-ветки не собирает.
    const picks = await Promise.all(entries.map(e => resolveDirectAsk(e, applied, sourceItem, actor)));
    for (let i = 0; i < entries.length; i++) {
      const pick = picks[i];
      const entry = entries[i];
      if (pick?.type === "or") {
        if (pick.chosen) await applyMechEntry(actor, pick.chosen, sourceItem, true, applied);
      } else if (pick?.type === "spec") {
        await applyMechEntry(actor, entry, sourceItem, isOr, applied, pick.resolved);
      } else {
        await applyMechEntry(actor, entry, sourceItem, isOr, applied);
      }
    }
  }
}

/**
 * Прямая запись, чей опрос можно задать заранее, БЕЗ применения — вызывается
 * для всех соседей одной И-группы одновременно (Promise.all в
 * applyGroupEntries), чтобы все их вопросы дошли до коллектора Мастера
 * разом, а не по очереди. Две формы:
 *   - вложенная ИЛИ-подгруппа (>1 незавершённой альтернативы, ещё не
 *     отвеченная) — showMechChoiceDialog;
 *   - прямая запись kind:"skill"/"rollmod" со specKey:"__choice__" — то же
 *     самое resolveEntrySpecChoice, что applyMechEntry звал бы сама, просто
 *     раньше по времени.
 * Для любой другой записи (включая уже отвеченную/не подходящую по «Когда»)
 * возвращает undefined — применяющий цикл в applyGroupEntries обрабатывает
 * её как раньше, через applyMechEntry.
 */
async function resolveDirectAsk(entry, applied, sourceItem, actor) {
  if (entry.kind === "group") {
    if (entry.group?.operator !== "OR" || orChoiceMade(entry.group, applied)) return undefined;
    const subEntries = orChoiceEntries(actor, entry.group.entries, sourceItem);
    if (subEntries.length <= 1) return undefined;
    return { type: "or", chosen: (await showMechChoiceDialog(sourceItem, subEntries)) || null };
  }
  // «Любой Навык» (__choice_any__, wdbc-2n5t) спрашивается тем же пакетным
  // каскадом, что и обычный выбор: иначе вопросы всплывали бы по одному за
  // клик «Далее» — регресс, который уже чинили 20.08 (parallel-spec-choices).
  if ((entry.kind === "skill" || entry.kind === "rollmod")
      && (entry.specKey === "__choice__" || entry.specKey === "__choice_any__")
      && !applied.has(entry.id) && entryWhenOk(actor, entry, sourceItem)) {
    return { type: "spec", resolved: await resolveEntrySpecChoice(entry) };
  }
  // Талант «любые N» — тем же пакетом, что Навыки «на выбор».
  if (entry.kind === "talent" && !asksTalentTargets(entry) && anySpecCount(entry.specialization) != null
      && !applied.has(entry.id) && entryWhenOk(actor, entry, sourceItem)) {
    return { type: "spec", resolved: await resolveTalentSpecChoice(entry) };
  }
  return undefined;
}

/**
 * id записей, чьё РАЗОВОЕ применение уже состоялось.
 *
 * Флаг был булевым «предмет свою механику отработал» — этого хватало, пока
 * применение случалось единственный раз, на createItem. Но настраивают предмет
 * и уже лежащим на акторе (Черта из библиотеки приезжает пустой), и вопрос
 * стоит поштучно: какая ИМЕННО запись уже сработала. Старое `true` читается как
 * «всё, что тогда лежало», иначе первый же прогон на живом мире переиграл бы
 * Порчу, Раны и выдачи по второму разу.
 */
function appliedEntryIds(item) {
  const flag = item.getFlag(FLAG, "mechanicsApplied");
  if (Array.isArray(flag)) return new Set(flag);
  // Читать `true` как «всё, что лежит СЕЙЧАС» можно только один раз, и делает
  // это миграция (materializeMechanicsApplied) — при загрузке мира, когда
  // ничего дописать ещё не успели. Здесь такая же догадка проглотила бы
  // запись, дописанную до первого прогона.
  if (flag === true) return allMechEntryIds(item);
  return new Set();
}

/**
 * Есть ли у предмета запись (или ИЛИ-группа) с условием «Когда», которая при
 * выдаче была пропущена, а теперь условие выполнено. Чемпион-Терминатор (5-c24e):
 * архетип выдаёт броню в рюкзак, «+5 к WS/BS» и Черты брони при выдаче
 * пропускаются — надели броню позже, и их надо доиграть (applyItemMechanics
 * идемпотентен: уже применённое не повторит).
 */
export function hasPendingWhenEntries(item) {
  const actor = item?.parent;
  if (!actor) return false;
  const applied = appliedEntryIds(item);
  const hasWhen = e => e?.when && Object.keys(e.when).length > 0;
  // ИЛИ-группа: выбор ещё не сделан, а хоть одна ветка «с Когда» теперь проходит.
  // И-группа: любая её запись (или вложенная группа) недоиграна.
  const pending = group => (group?.operator === "OR"
    ? !orChoiceMade(group, applied) && (group.entries || []).some(b => hasWhen(b) && entryWhenOk(actor, b, item))
    : (group?.entries || []).some(e => (e.kind === "group" && e.group)
      ? pending(e.group)
      : hasWhen(e) && !applied.has(e.id) && entryWhenOk(actor, e, item)));
  return getItemMechanics(item).some(pending);
}

/** id всех записей механики предмета, включая вложенные подгруппы. */
export function allMechEntryIds(item) {
  return collectMechEntries(getItemMechanics(item)).allIds;
}

// Очередь применений — по одной на предмет.
//
// Идемпотентность держится на флаге mechanicsApplied, а он читается в НАЧАЛЕ
// применения и пишется в КОНЦЕ. Пока два применения одного предмета не
// перекрывались, этого хватало. Но стартов бывает несколько и они независимы:
// прямой вызов из applyRace рядом с хуком createItem (для этого и заведён
// SKIP_MECHANICS_HOOK), а на холодном мире — и просто два хука, разошедшиеся
// во времени из-за сетевых round-trip'ов на каждую выдачу. Оба читают ещё
// ПУСТОЙ флаг, оба считают себя первыми и оба выдают всё целиком: Черта
// Геносемя раздавала 38 органов вместо 19, архетип Апотекарий — два Нартеция.
// Ловилось только вживую: Hooks в тестовом стенде — пустышка, и одиночный
// прогон ничего про эту гонку не доказывал.
//
// Лечится не подавлением второго вызова, а его ОЧЕРЕДЬЮ: второй ждёт первого и
// начинает, когда флаг уже записан, — то есть видит применённое и пропускает
// его. Законный повтор (ГМ дописал запись на листе) при этом работает как
// прежде, просто не внахлёст. Ключ — uuid: он уникален и у вложенных
// предметов, тогда как id повторяется между акторами.
const _mechRuns = new Map();

export function applyItemMechanics(item) {
  const key = item?.uuid || item?.id;
  if (!key) return _applyItemMechanics(item);
  // Провал предыдущего применения не должен рвать очередь следующему.
  const run = (_mechRuns.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(() => _applyItemMechanics(item));
  _mechRuns.set(key, run);
  // Хвост очереди убираем, только если за это время его не сменил новый вызов.
  run.catch(() => {}).finally(() => { if (_mechRuns.get(key) === run) _mechRuns.delete(key); });
  return run;
}

/**
 * Применяет механику предмета к актору. Зовётся из хуков createItem и
 * updateItem (warhammer-dbc.mjs): дописать запись на предмет, который УЖЕ у
 * актора, — обычный сценарий, и он обязан работать так же, как настройка
 * предмета в списке мира до броска на лист.
 */
async function _applyItemMechanics(item) {
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;

  const applied = appliedEntryIds(item);
  // Снимок СОДЕРЖИМОГО, не только размера: removeStaleAbilityGrants может
  // снять id в ТОМ ЖЕ прогоне, где applyGroupEntries добавил другой — размер
  // не изменится, хотя набор поменялся, и правка потеряется без записи флага
  // (task-8cfb, живая проверка 22.10.2026 — возврат к прежней субмутации не
  // перевыдавал снятое).
  const before = [...applied].sort().join(",");
  // Верхнеуровневые группы Механики предмета независимы друг от друга — то
  // же самое «И» между соседями, что и entries ВНУТРИ одной группы. Заворачиваем
  // их в синтетическую И-группу kind:"group", чтобы пройти через ОБЩИЙ путь
  // applyGroupEntries — тогда их прямые ИЛИ-подгруппы (напр. независимые
  // ИЛИ-выборы Навыка у одного архетипа) опрашиваются одновременно, а не по
  // очереди, той же гарантированно безопасной веткой (см. комментарий там).
  await applyGroupEntries(actor, {
    operator: "AND",
    entries: getItemMechanics(item).map(g => ({ kind: "group", group: g, id: g.id }))
  }, item, applied);
  // Запись kind:"cohesion" сняли с предмета, а её Слаженность на отряде
  // осталась — applyGroupEntries до reconcile без записи не дойдёт.
  if (item.getFlag(FLAG, "cohesionApplied")
      && !getItemMechanics(item).some(g => (g.entries || []).some(e => e.kind === "cohesion"))) {
    await reconcileCohesionForActor(actor);
  }
  await syncMechanicsEffects(item);
  await syncWeaponPropItemEffects(item);
  await syncAuraFlag(item);
  // Интегральные атаки «по выбору» (wdbc-o368c) — окно с галочками один раз,
  // сами предметы выдаёт syncGrantedEquipment ниже по записанному выбору.
  await resolveOptionalIntegralChoice(item);
  // Условие «Когда» выдачи Черты/Таланта больше не выполняется (смена
  // субмутации и подобное) — снимаем её, тем же приёмом, что уже есть у
  // syncGrantedAbilities, но БЕЗ её гейта по isItemActive(sourceItem): тот
  // решает другой вопрос (активен ли сам источник — напр. установлен ли
  // Имплант) и не должен задним числом начать гасить гранты kind:"trait"/
  // "talent" у источников, что раньше этот гейт на них не трогал
  // (task-8cfb, живая проверка 22.10.2026 — только про когда-гейт).
  await removeStaleAbilityGrants(item, applied);
  // Имплант с Талантами «по Качеству»: выдача (и возврат неустановленному) — тут.
  await syncLiveGrants(item);
  // Источник мог родиться неактивным (напр. Имплант создан ещё не
  // установленным) — откатывает то, что applyMechEntry(equipment) уже
  // успел выдать выше, чтобы конечное состояние сразу было верным.
  await syncGrantedEquipment(item);
  // Пишем, только если что-то действительно отыгралось: иначе каждый прогон
  // правил бы предмет и будил хук updateItem по кругу.
  if ([...applied].sort().join(",") !== before) await item.setFlag(FLAG, "mechanicsApplied", [...applied]);
}

// ── HTML-разметка вкладки (собирается в JS, не в .hbs — см. обоснование в
// истории doombc-grants-system: форма записи слишком по-разному выглядит
// по kind, глубокая вложенная логика на чистом Handlebars была бы хрупкой
// без возможности живого рендера). Инжектируется через {{{ }}}.

function optHtml(value, label, selected) {
  return `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(label)}</option>`;
}

/**
 * Пункты дроплиста «навык» области записи (testMod/reroll/failDegMod/скрипт по
 * исходу): обычные и групповые. Ключ один — skillKey; групповой
 * (forbiddenLore…) расчёт ловит как ctx.group (resolve-test.mjs), ключи двух
 * списков не пересекаются.
 */
function scopeSkillOptsHtml(selected) {
  const opts = (def) => Object.entries(def).map(([k, d]) => optHtml(k, d.label || k, selected === k)).join("");
  return `<optgroup label="Обычные">${opts(SKILLS_DEF)}</optgroup><optgroup label="Групповые">${opts(GROUP_SKILLS_DEF)}</optgroup>`;
}

function buildEntryFieldsHtml(groupId, ent, canEdit) {
  const dis = canEdit ? "" : "disabled";
  if (ent.kind === "corruption") {
    const opOpts = CORRUPTION_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-corruption-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-corruption-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.corruptionValue ?? "")}" placeholder="напр. 5 или 2d10" ${dis}/>
      <input type="text" class="mech-corruption-cap" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.corruptionCap ?? "")}" placeholder="не выше Cor" title="Предел: итоговая Порча не поднимется выше этого числа (Одержимый: 90). Пусто — без предела." ${dis}/>
      <input type="text" class="mech-corruption-below" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.corruptionIfBelow ?? "")}" placeholder="если Порча &lt;" title="Условие: основная формула бросается, только если текущая Порча меньше этого числа. Пусто — всегда." ${dis}/>
      <input type="text" class="mech-corruption-else" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.corruptionElse ?? "")}" placeholder="иначе (напр. 1d5)" title="Что получить, если Порча уже не меньше порога. Пусто — ничего." ${dis}/>`;
  }

  if (ent.kind === "wounds") {
    const opOpts = FOUR_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-wounds-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-wounds-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.woundsValue ?? "")}" placeholder="напр. 5 или 2d10" ${dis}/>`;
  }

  if (ent.kind === "cohesion") {
    const roleOpts = COHESION_ROLE_OPTIONS.map(o => optHtml(o.value, o.label, (ent.cohesionRole || "any") === o.value)).join("");
    const opOpts = FOUR_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-cohesion-role" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${roleOpts}</select>
      <select class="mech-cohesion-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-cohesion-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.cohesionValue ?? "")}" placeholder="напр. 5 или 2d10" ${dis}/>`;
  }

  if (ent.kind === "characteristic") {
    // Инициатива (wdbc-v9a7) / Размер (wdbc-w8ws) — псевдо-характеристики в
    // конце списка: не из CHARACTERISTICS (тех ровно 10), у них нет
    // Бонуса/Итога — плоское число, поэтому поле "field" для них скрыто.
    // "Размер (без SPD)" — тот же Размер, но целится в отдельный ключ
    // (system.sizeModNoSpd), который rules/character.mjs не пускает в SPD.
    const isFlatPseudo = ent.charKey === "initiative" || ent.charKey === "size" || ent.charKey === "sizeNoSpd";
    const charOpts = Object.entries(CHARACTERISTICS).map(([k, m]) => optHtml(k, `${m.abbr} — ${m.label}`, ent.charKey === k)).join("")
      + optHtml("initiative", "Иниц. — Инициатива", ent.charKey === "initiative")
      + optHtml("size", "Разм. — Размер", ent.charKey === "size")
      + optHtml("sizeNoSpd", "Разм. — Размер (без SPD)", ent.charKey === "sizeNoSpd");
    const fieldOpts = [["total", "Итоговое значение"], ["bonus", "Бонус (÷10)"]]
      .map(([v, l]) => optHtml(v, l, (ent.field || "total") === v)).join("");
    const opOpts = OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-char-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${charOpts}</select>
      ${isFlatPseudo ? "" : `<select class="mech-char-field" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${fieldOpts}</select>`}
      <select class="mech-char-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-char-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.value ?? "")}" placeholder="напр. 1 или ag*2" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "trait" || ent.kind === "talent") {
    const dropInner = ent.sourceUuid
      ? `<img src="${esc(ent.sourceImg || "icons/svg/item-bag.svg")}" class="grant-drop-img"/>
         <span class="grant-drop-name">${esc(ent.sourceName || "?")}</span>
         ${canEdit ? `<button type="button" class="grant-drop-clear" data-action="grantDropClear" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Убрать предмет">✕</button>` : ""}`
      : `<span class="grant-drop-placeholder">${canEdit ? `Перетащите ${ent.kind === "trait" ? "Черту" : "Талант"} сюда` : "—"}</span>`;
    let out = `<div class="grant-drop-zone" data-group-id="${groupId}" data-entry-id="${ent.id}">${dropInner}</div>`;
    if ((ent.kind === "trait" || ent.kind === "talent") && ent.sourceHasRating) {
      out += `<input type="text" class="grant-entry-rating" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.rating ?? "")}" placeholder="Рейтинг: 1 или ag*2" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
    }
    if (ent.kind === "talent" && ent.sourceUuid) {
      // «Мастерство» владеет конкретным Навыком (стр. 62), и от того, каким,
      // зависят его склонности и цена. Поэтому у него не строка, а список: с
      // произвольной подписью привязку было бы не с чем сверить.
      // «Миньон Хаоса» — один Талант на двадцать слуг: пара «группа + сила»
      // решает и уровень Таланта, и что покажет блок в СОЦИУМе.
      if (isMinionTalent({ type: "talent", name: ent.sourceName })) {
        const gOpts = Object.entries(MINION_GROUPS)
          .map(([k, d]) => optHtml(k, d.label, (ent.minionGroup || "") === k)).join("");
        const tOpts = Object.entries(MINION_TIERS)
          .map(([k, d]) => optHtml(k, d.label, (ent.minionTier || "") === k)).join("");
        out += `<select class="mech-minion-group" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
            ${optHtml("", "— группа —", !ent.minionGroup)}${gOpts}</select>
          <select class="mech-minion-tier" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
            ${optHtml("", "— сила —", !ent.minionTier)}${tOpts}</select>`;
      } else if (dynamicAptKind(ent.sourceName) === "skill") {
        const opts = masteryTargets()
          .map(t => optHtml(t.key, t.label, ent.specialization === t.key)).join("");
        out += `<select class="grant-entry-spec" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
          ${optHtml("", "— выберите Навык —", !ent.specialization)}${opts}</select>`;
      } else {
        out += `<input type="text" class="grant-entry-spec" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.specialization || "")}" placeholder="Специализация" ${dis}/>`;
      }
    }
    return out;
  }

  if (ent.kind === "skill") {
    let out = buildSkillSelectorHtml(groupId, ent, dis);
    const rankOpts = Object.entries(SKILL_RANKS).map(([k, d]) => optHtml(k, d.label, (ent.rank || "untrained") === k)).join("");
    out += `<select class="grant-entry-rank" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${rankOpts}</select>`;
    return out;
  }

  if (ent.kind === "weight") {
    const scopeOpts = Object.entries(WEIGHT_SCOPE_LABELS).map(([v, l]) => optHtml(v, l, (ent.weightScope || "all") === v)).join("");
    const modeOpts = [["kg", "В килограммах (+/−)"], ["index", "Бонус к индексу S.b+T.b"]]
      .map(([v, l]) => optHtml(v, l, (ent.weightMode || "kg") === v)).join("");
    return `<select class="mech-weight-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
      <select class="mech-weight-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      <input type="text" class="mech-weight-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weightValue ?? "")}" placeholder="напр. 1 или ag*2" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "movement") {
    const targetOpts = MOVEMENT_TARGETS.map(t => optHtml(t.key, t.label, (ent.movementTarget || "spd") === t.key)).join("");
    const opOpts = CORRUPTION_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-move-target" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${targetOpts}</select>
      <select class="mech-move-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-move-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.movementValue ?? "")}" placeholder="напр. 1 или ag*2" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "armour") {
    const locOpts = [optHtml("all", "Все локации", (ent.armourLocation || "body") === "all")]
      .concat(Object.entries(AP_LOCATIONS)
        .map(([k, l]) => optHtml(k, l, (ent.armourLocation || "body") === k)))
      .concat(optHtml("eye", "Глаза (только попадание в Глаз)", ent.armourLocation === "eye")).join("");
    const opOpts = CORRUPTION_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-armour-loc" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${locOpts}</select>
      <select class="mech-armour-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-armour-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.armourValue ?? "")}" placeholder="напр. 1 или ceil(cor/2)" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "absorption") {
    const typeOpts = Object.entries(DAMAGE_TYPES)
      .map(([k, l]) => optHtml(`vsType:${k}`, `Тип: ${l}`, ent.absorptionTarget === `vsType:${k}`)).join("");
    const subtypeOpts = Object.entries(DAMAGE_SUBTYPES)
      .map(([k, d]) => optHtml(`vsSubtype:${k}`, `Подвид: ${d.label}`, ent.absorptionTarget === `vsSubtype:${k}`)).join("");
    const atOpts = Object.entries(AP_LOCATIONS).map(([loc, locLabel]) =>
      `<optgroup label="Подвид только в локации: ${locLabel}">${Object.entries(DAMAGE_SUBTYPES)
        .map(([k, d]) => optHtml(`vsSubtypeAt:${loc}:${k}`, `${locLabel}: ${d.label}`,
          ent.absorptionTarget === `vsSubtypeAt:${loc}:${k}`)).join("")}</optgroup>`).join("");
    const opOpts = CORRUPTION_OP_OPTIONS.map(o => optHtml(o.value, o.label, (ent.op || "add") === o.value)).join("");
    return `<select class="mech-absorption-target" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="" ${ent.absorptionTarget ? "" : "selected"}>— выберите —</option>
        <optgroup label="Широкий тип">${typeOpts}</optgroup>
        <optgroup label="Подвид (в скобках книги)">${subtypeOpts}</optgroup>
        ${atOpts}
      </select>
      <select class="mech-absorption-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="text" class="mech-absorption-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.absorptionValue ?? "")}" placeholder="напр. 1 или ceil(cor/2)" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "shieldSubtype") {
    const modeOpts = [["exclude", "Не действует против подвида"], ["override", "Рейтинг заменяется против подвида"]]
      .map(([v, l]) => optHtml(v, l, (ent.shieldSubtypeMode || "exclude") === v)).join("");
    const subtypeOpts = Object.entries(DAMAGE_SUBTYPES)
      .map(([k, d]) => optHtml(k, d.label, ent.shieldSubtypeKey === k)).join("");
    return `<select class="mech-shield-subtype-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      <select class="mech-shield-subtype-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="" ${ent.shieldSubtypeKey ? "" : "selected"}>— подвид —</option>${subtypeOpts}
      </select>
      ${ent.shieldSubtypeMode === "override"
        ? `<input type="number" class="mech-shield-subtype-rating" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.shieldSubtypeRatingMax ?? 0)}" placeholder="напр. 75" ${dis}/>`
        : ""}`;
  }

  if (ent.kind === "shieldVsCondition") {
    const condOpts = SHIELD_VS_CONDITION_KEYS
      .map(k => optHtml(k, CONDITIONS_DEF[k]?.label || k, ent.shieldVsConditionKey === k)).join("");
    return `<select class="mech-shield-vs-condition-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="" ${ent.shieldVsConditionKey ? "" : "selected"}>— состояние —</option>${condOpts}
      </select>`;
  }

  if (ent.kind === "terrainIgnore") {
    const chosen = new Set(ent.ignoreTerrainProps || []);
    const opts = TERRAIN_PROPS.map(p =>
      `<option value="${esc(p.key)}" ${chosen.has(p.key) ? "selected" : ""}>${esc(p.label)} (${p.mod >= 0 ? "+" : ""}${p.mod})</option>`
    ).join("");
    return `<select class="mech-terrain-ignore" multiple size="6" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opts}</select>`;
  }

  if (ent.kind === "counterAttack") {
    const dtOpts = Object.entries(DAMAGE_TYPES)
      .map(([v, l]) => optHtml(v, l, (ent.ccDamageType || "rending") === v)).join("");
    return `
      <input type="text" class="mech-cc-damage" data-group-id="${groupId}" data-entry-id="${ent.id}"
             value="${esc(ent.ccDamage ?? "")}" placeholder="напр. 1d5+S.b" title="${esc(CC_DAMAGE_HINT)}" ${dis}/>
      <select class="mech-cc-damage-type" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${dtOpts}</select>
      <select class="mech-cc-damage-subtype" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Подвид урона из скобок книги" ${dis}>
        <option value="" ${ent.ccDamageSubtype ? "" : "selected"}>— подвид —</option>${Object.entries(DAMAGE_SUBTYPES)
          .map(([k, d]) => optHtml(k, d.label, ent.ccDamageSubtype === k)).join("")}
      </select>
      <input type="number" class="mech-cc-pen" min="0" value="${esc(ent.ccPen ?? 0)}"
             title="Пробитие" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>
      <label class="mech-cc-check"><input type="checkbox" class="mech-cc-tearing" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.ccTearing ? "checked" : ""} ${dis}/> Рвущее</label>
      <label class="mech-cc-check"><input type="checkbox" class="mech-cc-shocking" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.ccShocking ? "checked" : ""} ${dis}/> Шокирующее (тест T+0, иначе Оглушение на 1 раунд атакующему)</label>
      <label class="mech-cc-check"><input type="checkbox" class="mech-cc-on-miss" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.ccOnMiss ? "checked" : ""} ${dis}/> при промахе противника (рукопашная)</label>
      <label class="mech-cc-check"><input type="checkbox" class="mech-cc-on-unarmed" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.ccOnUnarmedOrGrapple ? "checked" : ""} ${dis}/> при безоружной атаке/Захвате против владельца</label>
      <input type="text" class="mech-cc-label" placeholder="подпись в карточке (по умолчанию — имя предмета)" value="${esc(ent.ccLabel || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
  }

  if (ent.kind === "attackProp") {
    // Свойство атаки (kind:"attackProp", wdbc-rmrm9): выбор области атак
    // владельца + свойство из WEAPON_PROPERTIES + его рейтинг(и). Смена
    // области/свойства сохраняет запись и даёт листу перерисоваться (тот же
    // приём, что у .mech-fatigue-action выше) — так поля рейтинга
    // появляются/прячутся по факту def.rating/def.rating2 выбранного свойства.
    // Область «name:<Оружие>» (Мясник → Нартеций, wdbc-x1nz.2.101) в списке
    // не предлагается, но стоящая в данных — показывается и не сбрасывается.
    const scopeEntries = Object.entries(AP_SCOPE_LABELS);
    if (String(ent.apScope || "").startsWith("name:"))
      scopeEntries.push([ent.apScope, `Только оружие «${ent.apScope.slice(5)}»`]);
    const scopeOpts = scopeEntries
      .map(([v, l]) => optHtml(v, l, (ent.apScope || "unarmed") === v)).join("");
    const propOpts = Object.values(WEAPON_PROPERTIES)
      .map(p => optHtml(p.key, `${p.label} (${p.en})`, ent.apKey === p.key)).join("");
    const def = WEAPON_PROPERTIES[ent.apKey];
    const ratingHtml = (!def || def.rating) ? `
      <input type="text" class="mech-ap-rating" value="${esc(ent.apRating ?? "")}"
             placeholder="X, напр. 7 или PR" title="${esc(CC_DAMAGE_HINT)}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>` : "";
    const rating2Html = (!def || def.rating2) ? `
      <input type="text" class="mech-ap-rating2" value="${esc(ent.apRating2 ?? "")}"
             placeholder="Y, напр. 2d10+T.b" title="${esc(CC_DAMAGE_HINT)}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>` : "";
    return `
      <select class="mech-ap-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
      <select class="mech-ap-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="" ${ent.apKey ? "" : "selected"}>— свойство —</option>${propOpts}
      </select>${ratingHtml}${rating2Html}
      <label class="mech-cc-check"><input type="checkbox" class="mech-ap-target-psyker" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.apTargetPsyker ? "checked" : ""} ${dis}/> только по псайкерам</label>`;
  }

  if (ent.kind === "charRecovery") {
    // «Восстановление урона в Характеристики» (wdbc-x1nz.2.83) — мультивыбор
    // Характеристик (та же форма multi-select, что у Ландшафта/игнора выше) +
    // режим «не восстанавливается» / «медленнее» с полем часов, показанным
    // только у второго (тот же приём каскада, что у .mech-fatigue-action).
    const chosen = new Set(ent.crTargets || []);
    const opts = [["all", "— Все Характеристики —"], ...Object.entries(CHARACTERISTICS).map(([k, c]) => [k, c.label || k])]
      .map(([k, l]) => `<option value="${esc(k)}" ${chosen.has(k) ? "selected" : ""}>${esc(l)}</option>`).join("");
    const modeOpts = [["block", "Не восстанавливается"], ["period", "Медленнее"]]
      .map(([v, l]) => optHtml(v, l, (ent.crMode || "block") === v)).join("");
    const hoursHtml = ent.crMode === "period" ? `
      <input type="number" class="mech-cr-hours" min="1" value="${esc(ent.crHours ?? 1)}"
             title="Раз в сколько часов восстанавливается (вместо обычного 1 в час)"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>` : "";
    return `
      <select class="mech-cr-chars" multiple size="6" title="Какие Характеристики — «Все» перекрывает остальной выбор"
              data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opts}</select>
      <select class="mech-cr-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      ${hoursHtml}
      <input type="text" class="mech-reroll-label" placeholder="подпись (источник в списках восстановления)" value="${esc(ent.label || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
  }

  if (ent.kind === "capability") {
    // Два режима (wdbc-zk69): обычная именованная Возможность (флаг) или
    // override склонности «Навык/Талант/Характеристика Х всегда Дружественный/
    // Враждебный». Смена режима сохраняет запись и даёт листу перерисоваться
    // (тот же приём, что у .mech-fatigue-action ниже по файлу, item-sheet.mjs).
    const mode = ent.capabilityMode === "aptOverride" ? "aptOverride" : "flag";
    const modeOpts = [["flag", "Возможность (именованный флаг)"],
                       ["aptOverride", "Дружественный/Враждебный Навык/Талант/Характеристика"]]
      .map(([v, l]) => optHtml(v, l, mode === v)).join("");
    const modeSelect = `<select class="mech-capability-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>`;

    if (mode === "aptOverride") {
      const scopeOpts = Object.entries(CAPABILITY_APT_SCOPE_LABELS)
        .map(([v, l]) => optHtml(v, l, (ent.capabilityAptScope || "skill") === v)).join("");
      const alignOpts = [["ally", "Дружественный"], ["enemy", "Враждебный"], ["neutral", "Нейтральный"]]
        .map(([v, l]) => optHtml(v, l, (ent.capabilityAptAlign || "ally") === v)).join("");
      const matchHint = ent.capabilityAptScope === "characteristic"
        ? "ключ характеристики, точно: ws, bs, s, t, ag, int, per, wp, fel"
        : "имя из компендиума (подстрока, как «Hatred (X)» ловится по «Hatred») или «группа:Имя» для целой ветки";
      return `${modeSelect}
        <select class="mech-capability-apt-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
        <input type="text" class="mech-capability-apt-match" placeholder="совпадение" title="${esc(matchHint)}"
               value="${esc(ent.capabilityAptMatch || "")}" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>
        <select class="mech-capability-apt-align" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${alignOpts}</select>
        <input type="text" class="mech-reroll-label" placeholder="подпись" value="${esc(ent.label || "")}"
               data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
    }

    const opts = CAPABILITY_OPTIONS
      .map(([k, l]) => `<option value="${esc(k)}" ${ent.capabilityKey === k ? "selected" : ""}>${esc(l)}</option>`).join("");
    // Цена в пуле (wdbc-1dc8): пусто — бесплатно (как раньше), иначе на листе
    // актора у этой Возможности появляется кнопка «Потратить» (module/combat/
    // capability-cost.mjs). Поле числа скрыто, пока пул не выбран — смена
    // селекта сохраняет запись и даёт листу перерисоваться (тот же приём,
    // что у .mech-fatigue-action ниже по файлу, item-sheet.mjs).
    const poolOpts = [["", "— без цены —"], ...Object.entries(CAPABILITY_COST_POOLS).map(([k, p]) => [k, p.label])]
      .map(([v, l]) => `<option value="${esc(v)}" ${(ent.capabilityCostPool || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const amountHtml = ent.capabilityCostPool ? `
      <input type="number" class="mech-capability-cost-amount" min="1" value="${esc(ent.capabilityCostAmount ?? 1)}"
             title="Сколько списывать за использование" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>` : "";
    return `${modeSelect}
      <select class="mech-capability-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="">— возможность —</option>${opts}</select>
      <input type="text" class="mech-reroll-label" placeholder="подпись" value="${esc(ent.label || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>
      <select class="mech-capability-cost-pool" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}
              title="Цена в пуле: списывается кнопкой на листе актора">${poolOpts}</select>${amountHtml}`;
  }

  if (ent.kind === "testMod") {
    const scopeOpts = REROLL_SCOPES
      .map(([v, l]) => `<option value="${v}" ${ent.modScope === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const modeOpts = [["flat", "число"], ["formula", "формула (½Cor и т.п.)"], ["charBonus", "бонус характеристики"],
      ["masterCharBonus", "бонус характеристики ХОЗЯИНА (system.masterUuid)"], ["halvePenalty", "ополовинить штраф (½, вкл. необученность)"],
      ["autoSuccess", "автоуспех теста (галочка в окне броска)"],
      ["autoFail", "автопровал теста (всегда, сам)"],
      ["autoFailAsk", "автопровал теста (галочка в окне броска — «в условии»)"],
      ["successMul", "умножить Успехи (галочка в окне броска; число — множитель)"]]
      .map(([v, l]) => `<option value="${v}" ${ent.modValueMode === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const charSel = (cls, val, extra = []) => `<select class="${cls}" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${
      [...Object.entries(CHARACTERISTICS).map(([k, c]) => [k, c.label || k]), ...extra].map(([k, l]) =>
        `<option value="${k}" ${val === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    let detail = "";
    if (ent.modScope === "char") detail = charSel("mech-reroll-char", ent.rerollChar);
    else if (ent.modScope === "skill") {
      detail = `<select class="mech-reroll-skill" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="">— навык —</option>${scopeSkillOptsHtml(ent.skillKey)}</select>`;
    } else if (ent.modScope === "power") {
      detail = `<input type="text" class="mech-reroll-power" placeholder="— любая психосила (или впишите имя) —"
                 value="${esc(ent.powerName || "")}" title="Пусто — любая манифестация; имя — только эта психосила (любая половина двуязычного названия)"
                 data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
    }
    // «Бонус характеристики» умеет и Пси-Рейтинг с множителем («+3×PR»,
    // Психосилы, wdbc-jw81): без этих двух полей запись из пака показывалась
    // бы неверно и затиралась первым же кликом по селекту.
    const valueField = (ent.modValueMode === "charBonus" || ent.modValueMode === "masterCharBonus")
      ? charSel("mech-mod-char", ent.modCharBonus, [["pr", "Пси-Рейтинг"], ["cor", "Порча (Cor.b)"]])
        + `<input type="number" class="mech-mod-char-mult" min="0.1" step="0.1" title="множитель бонуса (1 — как есть; 0.5 — «½Cor.b», книга всегда округляет вверх)"
                  value="${esc(ent.modCharBonusMultiplier || 1)}" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>×`
      : ["halvePenalty", "autoSuccess", "autoFail", "autoFailAsk"].includes(ent.modValueMode) ? ""
      : ent.modValueMode === "formula"
      ? `<input type="text" class="mech-mod-formula" value="${esc(ent.value ?? "")}"
                placeholder="напр. ceil(cor/2)" title="${esc(MECH_FORMULA_HINT)}"
                data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`
      : `<input type="number" class="mech-entry-value" value="${esc(ent.value)}"
                data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
    return `<select class="mech-mod-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
      ${detail}
      <select class="mech-mod-valuemode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      ${valueField}
      <input type="text" class="mech-reroll-label" placeholder="подпись в диалоге" value="${esc(ent.label || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>
      <label class="mech-cc-check" title="Не галочка в окне броска, а сразу в Пороге — для навязанных штрафов (Poor.Q)"><input type="checkbox" class="mech-mod-auto" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.modAuto ? "checked" : ""} ${dis}/> сам, без галочки</label>`;
  }

  // «Доп. Провалы при провале» (kind:"failDegMod", wdbc-1rno: Sentient Cyst
  // «+3 Провала, когда персонаж проваливает тест») — та же область, что у
  // testMod (переиспользует modScope/rerollChar/skillKey), но БЕЗ режима
  // значения: только флэт-число, всегда безусловно суммируется на провале
  // (не галочка — см. kind-outcome.mjs::resolveKindOutcome, тот же принцип,
  // что у критDiapазона, а не у testMod).
  if (ent.kind === "failDegMod") {
    const scopeOpts = REROLL_SCOPES
      .map(([v, l]) => `<option value="${v}" ${ent.modScope === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const charSel = (cls, val) => `<select class="${cls}" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${
      Object.entries(CHARACTERISTICS).map(([k, c]) =>
        `<option value="${k}" ${val === k ? "selected" : ""}>${esc(c.label || k)}</option>`).join("")}</select>`;
    let detail = "";
    if (ent.modScope === "char") detail = charSel("mech-reroll-char", ent.rerollChar);
    else if (ent.modScope === "skill") {
      detail = `<select class="mech-reroll-skill" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="">— навык —</option>${scopeSkillOptsHtml(ent.skillKey)}</select>`;
    } else if (ent.modScope === "power") {
      detail = `<input type="text" class="mech-reroll-power" placeholder="— любая психосила (или впишите имя) —"
                 value="${esc(ent.powerName || "")}" title="Пусто — любая манифестация; имя — только эта психосила"
                 data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
    }
    return `<select class="mech-mod-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
      ${detail}
      <input type="number" class="mech-entry-value" value="${esc(ent.value)}" title="доп. Провалы (число, может быть отрицательным)"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>
      <input type="text" class="mech-reroll-label" placeholder="подпись" value="${esc(ent.label || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
  }

  if (ent.kind === "reroll") {
    const scopeOpts = REROLL_SCOPES
      .map(([v, l]) => `<option value="${v}" ${ent.rerollScope === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const modeOpts = [["keepBest", "лучший из двух"], ["keepWorst", "худший из двух"],
      ["reverse", "обратить (десятки ↔ единицы)"]]
      .map(([v, l]) => `<option value="${v}" ${ent.rerollMode === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    // Уточнение показывается только там, где оно есть: у «любого теста»,
    // атаки, Инициативы и социальных навыков области хватает самой по себе.
    let detail = "";
    if (ent.rerollScope === "char") {
      const opts = Object.entries(CHARACTERISTICS)
        .map(([k, c]) => `<option value="${k}" ${ent.rerollChar === k ? "selected" : ""}>${esc(c.label || k)}</option>`).join("");
      detail = `<select class="mech-reroll-char" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opts}</select>`;
    } else if (ent.rerollScope === "skill") {
      const opts = scopeSkillOptsHtml(ent.skillKey);
      detail = `<select class="mech-reroll-skill" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="">— навык —</option>${opts}</select>`;
    } else if (ent.rerollScope === "power") {
      detail = `<input type="text" class="mech-reroll-power" placeholder="— любая психосила (или впишите имя) —"
                 value="${esc(ent.powerName || "")}" title="Пусто — любая манифестация; имя — только эта психосила"
                 data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
    }
    // "opponent" (wdbc-1rno, Уравнитель) — третье значение, ИНОЙ путь доставки,
    // чем у "target": не «мой бросок навязывает переброс цели» (ручная
    // проводка через attack-dialog.mjs/attack-card.mjs), а «чужой бросок ПО
    // МНЕ сам получает переброс, если его базовая Характеристика для этого
    // теста выше моей» (отдельный источник правил, item-rules.mjs::
    // opposedTargetRerollRules) — сравнение зашито в само значение, не
    // настраивается.
    const whoOpts = [["self", "свой бросок"], ["target", "навязать цели"],
      ["opponent", "противнику — если его Характеристика выше моей"]]
      .map(([v, l]) => `<option value="${v}" ${ent.rerollWho === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    return `<select class="mech-reroll-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>
      ${detail}
      <select class="mech-reroll-who" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${whoOpts}</select>
      <select class="mech-reroll-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      <input type="text" class="mech-reroll-label" placeholder="подпись в диалоге" value="${esc(ent.label || "")}"
             data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
  }

  if (ent.kind === "fatigue") {
    // Каскад: сначала ЧТО делать с Усталостью, потом уточнение. Действие пока
    // одно, но выбор оставлен списком — чтобы будущие действия («Снять
    // уровень» и т.п.) не потребовали переделки уже сохранённых записей.
    const actionOpts = FATIGUE_ACTIONS
      .map(([v, l]) => optHtml(v, l, (ent.fatigueAction || "threshold") === v)).join("");
    const charOpts = FATIGUE_THRESHOLD_CHARS
      .map(([v, l]) => optHtml(v, l, (ent.fatigueThresholdChar || "t") === v)).join("");
    const charSelect = (ent.fatigueAction || "threshold") === "threshold"
      ? `<select class="mech-fatigue-char" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${charOpts}</select>`
      : "";
    return `<select class="mech-fatigue-action" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${actionOpts}</select>${charSelect}`;
  }

  if (ent.kind === "condition") {
    // Каскад «режим → уточнение», тот же приём, что у .mech-fatigue-action:
    // смена режима перерисовывает поля, лишние поля просто не показываются
    // (величина — только у «Наложить» и только у Состояния со счётчиком,
    // выбор смягчения — только у «Смягчить штраф»).
    const mode = ent.condMode || "apply";
    // МЕТКИ (mark:true, wdbc-5uae) предлагаются только в режиме «Снять» —
    // единственном, который для них работает. Наложить их нельзя (ставит своё
    // действие), иммунитет и смягчение к ним неприменимы (первый спрашивается
    // в точке наложения, второго нет в книжном реестре штрафов). Показать
    // пункт, который молча ничего не сделает, хуже, чем не показать.
    const marksOk = mode === "remove";
    const keyOpts = optHtml("", "— Состояние —", !ent.condKey)
      + Object.entries(CONDITIONS)
          .filter(([k]) => marksOk || !isConditionMark(k) || ent.condKey === k)
          .map(([k, c]) => optHtml(k, c.label, ent.condKey === k)).join("");
    const modeOpts = CONDITION_MODES_UI.map(([v, l]) => optHtml(v, l, mode === v)).join("");
    // Сила и срок — разные поля и разные вопросы (wdbc-uqco). Сила есть только
    // у Состояний со счётчиком «уровни/штуки»: у «раундов» счётчик и ЕСТЬ срок,
    // спрашивать его дважды незачем.
    const hasLevelTermFields = mode === "apply" || mode === "onTargetFail";
    const counter = conditionCounterLabel(ent.condKey);
    const levelInput = (hasLevelTermFields && conditionHasLevelInput(ent.condKey))
      ? `<input type="text" class="mech-cond-level" data-group-id="${groupId}" data-entry-id="${ent.id}"
                value="${esc(ent.condLevel ?? "")}" placeholder="${esc(counter)}: 1 или t"
                title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`
      : "";
    const term = conditionEntryTerm(ent);
    const unitOpts = DURATION_UNITS.map(u => optHtml(u.key, u.label, term.unit === u.key)).join("");
    const termHtml = hasLevelTermFields
      ? `<input type="text" class="mech-cond-duration" data-group-id="${groupId}" data-entry-id="${ent.id}"
                value="${esc(term.value ?? "")}" placeholder="срок: 2 или t" title="${esc(MECH_FORMULA_HINT)}"
                ${term.unit ? "" : "disabled"} ${dis}/>
         <select class="mech-cond-duration-unit" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}
                 title="Раунды считает боевой трекер, минуты и часы — «Летоисчисление»">${unitOpts}</select>`
      : "";
    const mitigateSelect = mode === "mitigate"
      ? `<select class="mech-cond-mitigate" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}
                title="Состояние остаётся на листе и на токене — снимается только его штраф">${
          CONDITION_MITIGATE_UI.map(([v, l]) => optHtml(v, l, (ent.condMitigate || "ignore") === v)).join("")}</select>`
      : "";
    return `<select class="mech-cond-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>
      <select class="mech-cond-key" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${keyOpts}</select>
      ${levelInput}${termHtml}${mitigateSelect}`;
  }

  if (ent.kind === "integralAttack") {
    // Тот же класс, что у «Снаряжения»: обработчик .mech-equip-source в
    // item-sheet.mjs пишет equipSourceUuid/Name по id группы и записи, вида
    // записи не касаясь, — своего слушателя тут заводить незачем.
    return `<select class="mech-equip-source" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
      <option value="">— выберите оружие —</option>
      ${equipmentOptionsHtml(ent.equipSourceUuid, ["weapons"])}
    </select>
    <label class="mech-cc-check" title="Все такие записи предмета предлагаются галочками в одном окне при получении (напр. Естественное Оружие: Когти, Рога, Укус...)"><input type="checkbox" class="mech-integral-optional" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.equipOptional ? "checked" : ""} ${dis}/> по выбору</label>
    <input type="text" class="mech-integral-rating" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.integralRating ?? "")}"
           placeholder="X, напр. floor(cor/2)" title="Рейтинг X образца (1d10+X, Pen X), если у источника своего рейтинга нет. ${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "equipment") {
    const mode = ent.equipMode || "direct";
    const modeOpts = [["direct", "Непосредственно предмет"], ["choice", "Выбор (категория + фильтры)"]]
      .map(([v, l]) => optHtml(v, l, mode === v)).join("");
    let out = `<select class="mech-equip-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${modeOpts}</select>`;

    if (mode === "direct") {
      out += `<select class="mech-equip-source" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
        <option value="">— выберите предмет —</option>
        ${equipmentOptionsHtml(ent.equipSourceUuid)}
      </select>`;
    } else {
      const cat = ent.equipCategoryPack || "weapons";
      const catOpts = GRANTABLE_CATEGORIES.map(c => optHtml(c.pack, c.label, cat === c.pack)).join("")
        + optHtml(EQUIP_ANY_PACK, EQUIP_ANY_LABEL, cat === EQUIP_ANY_PACK);
      out += `<select class="mech-equip-cat" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${catOpts}</select>`;
      if (cat === "weapons") {
        // «Тип» — папка компендиума корбука (Авто и стаб/Дробовики/Автопушки/
        // Силовое/Шоковое/...), не поле в системе предмета — см. coreWeaponTypeFolders().
        const typeOpts = [`<option value="">— любой тип —</option>`]
          .concat(coreWeaponTypeFolders().map(f => optHtml(f.id, f.name, (ent.equipWeaponType || "") === f.id))).join("");
        const propOpts = [`<option value="">— любое свойство —</option>`]
          .concat(Object.values(WEAPON_PROPERTIES).map(p => optHtml(p.key, p.label, (ent.equipWeaponProp || "") === p.key))).join("");
        out += `<select class="mech-equip-wtype" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${typeOpts}</select>
          <select class="mech-equip-wprop" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${propOpts}</select>`;
      }
      if (cat === "armor") {
        const atOpts = [`<option value="">— любой тип —</option>`]
          .concat(Object.entries(ARMOR_TYPES).map(([v, l]) => optHtml(v, l, (ent.equipArmorType || "") === v))).join("");
        out += `<select class="mech-equip-atype" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${atOpts}</select>`;
      }
      if (cat === "talents") {
        // «7 талантов 1 уровня» — это ступень Таланта, а не его цена.
        const tierOpts = [`<option value="">— любая ступень —</option>`]
          .concat([1, 2, 3].map(t => optHtml(String(t), `Ступень ${t}`, String(ent.equipTalentTier ?? "") === String(t)))).join("");
        out += `<select class="mech-equip-tier" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${tierOpts}</select>`;
      }
      if (cat === "psychic-powers") {
        out += `<input type="number" class="mech-equip-pr" min="0" step="1" placeholder="до ПР"
          data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.equipMaxPsyRating ?? "")}" ${dis}/>`;
      }
      const availOpts = Object.entries(AVAILABILITY)
        .map(([v, l]) => optHtml(v, l, String(ent.equipMaxAvailability ?? 5) === v)).join("");
      out += `<select class="mech-equip-avail" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${availOpts}</select>`;

      // Бюджет: штуками («7 талантов») или опытом («500хр на Психосилы»).
      const bmOpts = BUDGET_MODES.map(m => optHtml(m.key, m.label, (ent.equipBudgetMode || "count") === m.key)).join("");
      out += `<select class="mech-equip-budget-mode" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${bmOpts}</select>
        <input type="number" class="mech-equip-budget-value" min="0" step="1" placeholder="Бюджет"
          data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.equipBudgetValue ?? 1)}" ${dis}/>`;
    }
    // Качество — часть выдачи: «Narthecium (Good.Q)» отличается от обычного и
    // Надёжностью, и модификаторами.
    const qOpts = ITEM_QUALITY_LIST
      .map(k => optHtml(k, ITEM_QUALITY[k].label, (ent.equipQuality || "common") === k)).join("");
    out += `<select class="mech-equip-quality" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${qOpts}</select>`;
    if (mode === "direct") {
      out += `<input type="number" class="mech-equip-qty" min="1" step="1" placeholder="Кол-во" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.equipQty ?? 1)}" ${dis}/>`;
      // Не про качество, а про ПР врождённой психосилы — поле бессмысленно
      // для остальных категорий, но безвредно (см. применение в кланировании).
      out += `<input type="number" class="mech-equip-pr-delta" step="1" placeholder="Δ ПР (если психосила)"
        title="Δ к требуемому ПР у копии на акторе (только для врождённых психосил)"
        data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.equipPrRequiredDelta ?? 0)}" ${dis}/>`;
    }
    return out;
  }

  if (ent.kind === "loyalty") {
    const typeOpts = [`<option value="">— любой тип —</option>`]
      .concat(Object.entries(MINION_TYPES)
        .map(([k, d]) => optHtml(k, d.label, (ent.loyaltyMinionType || "") === k))).join("");
    const opOpts = CORRUPTION_OP_OPTIONS
      .map(o => optHtml(o.value, o.label, (ent.loyaltyOp || "add") === o.value)).join("");
    return `<select class="mech-loyalty-type" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${typeOpts}</select>
      <select class="mech-loyalty-op" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${opOpts}</select>
      <input type="number" class="mech-loyalty-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.loyaltyValue ?? 1)}" ${dis}/>`;
  }

  if (ent.kind === "rollmod") {
    let out = buildSkillSelectorHtml(groupId, ent, dis);
    out += `<input type="text" class="mech-rollmod-label" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.label || "")}" placeholder="Имя модификатора" ${dis}/>
      <input type="number" class="mech-rollmod-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.value ?? "")}" placeholder="±значение" ${dis}/>`;
    return out;
  }

  if (ent.kind === "resourcePool") {
    const f = (field, ph, title = "", w = "") => `<input type="text" class="mech-respool-field" data-field="${field}" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent[field] ?? "")}" placeholder="${esc(ph)}" title="${esc(title || MECH_FORMULA_HINT)}" ${w ? `style="width:${w}"` : ""} ${dis}/>`;
    const known = Object.entries(KNOWN_RESOURCE_POOLS).map(([k, m]) => `<option value="${esc(k)}">${esc(m.label)}</option>`).join("");
    const refillOpts = Object.entries(RESOURCE_REFILL_UNITS).map(([v, l]) => optHtml(v, `Восполнение: ${l}`, (ent.resPoolRefill || "") === v)).join("");
    return `<input type="text" class="mech-respool-field" data-field="resPoolKey" list="mech-respool-keys-${ent.id}" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.resPoolKey ?? "")}" placeholder="ключ: thirst / inspiration / vengeance" title="Записи с одним ключом складываются: Черта задаёт пул, Стадии Пакта — прибавки" ${dis}/>
      <datalist id="mech-respool-keys-${ent.id}">${known}</datalist>
      ${f("resPoolLabel", "подпись на листе", "Подпись пула на листе (берётся первая непустая)")}
      ${f("resPoolMax", "+ к максимуму")}
      <select class="mech-respool-field" data-field="resPoolRefill" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${refillOpts}</select>
      ${f("resPoolRoundCap", "+ к лимиту за Раунд", "Сколько можно потратить за Раунд боя (пусто/0 у всех записей — без лимита)")}
      ${f("resPoolGainLabel", "кнопка пополнения", "Подпись кнопки «+» у пула на листе (Испить кровь, Медитация…)")}
      ${f("resPoolGainAmount", "+ к пополнению", "Сколько даёт кнопка «+» (складывается по записям)")}
      <label class="grant-when-negate-label" title="Пул можно тратить вместо Очка Бесчестия (Переброс, +10, Успех, способности полосы)"><input type="checkbox" class="mech-respool-field" data-field="resPoolAsInfamy" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.resPoolAsInfamy ? "checked" : ""} ${dis}/> как Бесчестие</label>
      ${f("resPoolAsInfamyCap", "+ к лимиту «как Бесчестие» за Раунд")}
      ${f("resPoolAsInfamyCor", "Порча не выше (при такой трате)", "«Считает при этом свою Cor 0-19» — пиши 19")}
      ${f("resPoolAsInfamyNote", "ограничение траты (текстом)", "Напоминание игроку в окне выбора, код не проверяет")}
      ${f("resPoolBoostChars", "+10 к тестам: int, wp", "Ключи Характеристик через запятую: +10 к тесту за 1 очко из меню карточки")}
      ${f("resPoolFailChars", "провал → Успех: int, wp", "Ключи Характеристик через запятую: кнопка в карточке проваленного теста")}
      ${f("resPoolFailSkills", "провал → Успех: medicae, regeneration", "Ключи Навыков через запятую (regeneration — тест T Регенерации): кнопка в карточке проваленного теста")}`;
  }

  if (ent.kind === "poolMax") {
    const targetOpts = [["fate", "Судьба/Бесчестье"], ["infamy", "Бесчестие Хаосита (Inf.b ± N)"], ["ablativeWounds", "Аблативные Раны (wdbc-smy7)"]]
      .map(([v, l]) => optHtml(v, l, (ent.poolTarget || "fate") === v)).join("");
    return `<select class="mech-poolmax-target" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${targetOpts}</select>
      <input type="text" class="mech-poolmax-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.value ?? "")}" placeholder="напр. -1, 2 или ceil(cor/2)" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>`;
  }

  if (ent.kind === "aura") {
    const affectsOpts = [["allies", "Союзникам"], ["enemies", "Врагам"], ["all", "Всем"]]
      .map(([v, l]) => optHtml(v, l, (ent.auraAffects || "allies") === v)).join("");
    const dropInner = ent.sourceUuid
      ? `<img src="${esc(ent.sourceImg || "icons/svg/item-bag.svg")}" class="grant-drop-img"/>
         <span class="grant-drop-name">${esc(ent.sourceName || "?")}</span>
         ${canEdit ? `<button type="button" class="grant-drop-clear" data-action="grantDropClear" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Убрать предмет">✕</button>` : ""}`
      : `<span class="grant-drop-placeholder">${canEdit ? "Перетащите предмет сюда" : "—"}</span>`;
    return `<input type="text" class="mech-aura-radius" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.auraRadius ?? "")}" placeholder="напр. 3 или cor" title="${esc(MECH_FORMULA_HINT)}" ${dis}/>
      <span>м</span>
      <select class="mech-aura-affects" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${affectsOpts}</select>
      <label class="grant-when-negate-label" title="Действует и на самого владельца, не только на окружающих">
        <input type="checkbox" class="mech-aura-self" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.auraIncludesSelf ? "checked" : ""} ${dis}/> вкл. себя
      </label>
      <input type="text" class="mech-aura-immune" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.auraImmuneTraits ?? "")}" placeholder="иммунитет: Черты через запятую (необязательно)" title="Цель с любой из перечисленных Черт/Талантов не задевается этой аурой (напр. Daemonic, From Beyond, Machine, Stuff of Nightmares)" ${dis}/>
      <div class="grant-drop-zone aura-drop-zone" data-group-id="${groupId}" data-entry-id="${ent.id}">${dropInner}</div>`;
  }

  if (ent.kind === "weaponProp") {
    // Свойство выбирается драг-н-дропом предмета типа «weaponProperty» (компендиум
    // «Свойства оружия»), не дропдауном — та же зона .grant-drop-zone, что у
    // Черты/Таланта, но с классом .wprop-drop-zone (свой обработчик _onDrop в
    // item-sheet.mjs) и data-slot ("prop" | "newProp" — второй только у replace).
    const actionOpts = WEAPON_PROP_ACTIONS
      .concat(ent.weaponPropHasRating ? WEAPON_PROP_ACTIONS_RATED : [])
      .map(([v, l]) => optHtml(v, l, (ent.weaponPropAction || "add") === v)).join("");
    const dropZone = (slot, key, label) => {
      const inner = key
        ? `<span class="grant-drop-name">${esc(label || key)}</span>
           ${canEdit ? `<button type="button" class="wprop-drop-clear" data-action="wpropDropClear" data-group-id="${groupId}" data-entry-id="${ent.id}" data-slot="${slot}" title="Убрать">✕</button>` : ""}`
        : `<span class="grant-drop-placeholder">${canEdit ? "Перетащите Свойство оружия сюда" : "—"}</span>`;
      return `<div class="grant-drop-zone wprop-drop-zone" data-group-id="${groupId}" data-entry-id="${ent.id}" data-slot="${slot}">${inner}</div>`;
    };
    const action = ent.weaponPropAction || "add";
    let out = `<select class="wprop-action" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${actionOpts}</select>`;
    out += dropZone("prop", ent.weaponPropKey, ent.weaponPropLabel);
    if (action === "add") {
      if (ent.weaponPropHasRating)
        out += `<input type="number" class="wprop-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weaponPropValue ?? "")}" placeholder="Рейтинг" ${dis}/>`;
      if (ent.weaponPropHasRating2)
        out += `<input type="number" class="wprop-value2" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weaponPropValue2 ?? "")}" placeholder="Рейтинг Y" ${dis}/>`;
    } else if (action === "increase" || action === "decrease") {
      out += `<input type="number" class="wprop-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weaponPropValue ?? "")}" min="0" placeholder="На сколько" ${dis}/>`;
    } else if (action === "replace") {
      out += dropZone("newProp", ent.weaponPropNewKey, ent.weaponPropNewLabel);
      if (ent.weaponPropNewHasRating)
        out += `<input type="number" class="wprop-new-value" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weaponPropNewValue ?? "")}" placeholder="Рейтинг" ${dis}/>`;
      if (ent.weaponPropNewHasRating2)
        out += `<input type="number" class="wprop-new-value2" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.weaponPropNewValue2 ?? "")}" placeholder="Рейтинг Y" ${dis}/>`;
    }
    return out;
  }

  if (ent.kind === "script") {
    const unit = ent.scriptThrottleUnit || "";
    const throttleOpts = SCRIPT_THROTTLE_OPTIONS.map(o => optHtml(o.value, o.label, unit === o.value)).join("");
    const maxInput = (unit && COUNTABLE_THROTTLE_UNITS.has(unit))
      ? `<input type="number" class="mech-script-throttle-max" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.scriptThrottleMax ?? 1)}" min="1" title="До скольки раз (1 = единожды)" ${dis}/>`
      : "";
    // Цена в пуле (wdbc-suwp) — те же поля/классы, что у kind:"capability"
    // (wdbc-1dc8): mechField(".mech-capability-cost-pool"/...-amount) в
    // item-sheet.mjs уже пишет в entry.capabilityCostPool/Amount независимо
    // от kind, переиспользуем без новой JS-разводки. Непусто — «▶ Запустить»
    // ДОПОЛНИТЕЛЬНО гейтится доступностью пула (scriptRunReady) и списывает
    // цену при успехе (runMechScriptEntry).
    const poolOpts = [["", "— без цены —"], ...Object.entries(CAPABILITY_COST_POOLS).map(([k, p]) => [k, p.label])]
      .map(([v, l]) => `<option value="${esc(v)}" ${(ent.capabilityCostPool || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    const costAmountHtml = ent.capabilityCostPool ? `
      <input type="number" class="mech-capability-cost-amount" min="1" value="${esc(ent.capabilityCostAmount ?? 1)}"
             title="Сколько списывать за использование" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>` : "";
    // Триггер по исходу (wdbc-1rno) — автозапуск сразу после теста, а не
    // только кнопкой. При выборе критерия область (modScope) обязательна —
    // тот же выбор скоупа, что у testMod/failDegMod (переиспользует классы,
    // те же листенеры item-sheet.mjs подхватывают без правок).
    const triggerOpts = [
      ["", "вручную (кнопка ▶)"],
      ["critSuccess", "авто: Критический Успех"],
      ["critFailure", "авто: Критический Провал"]
    ].map(([v, l]) => optHtml(v, l, (ent.scriptTrigger || "") === v)).join("");
    let triggerScopeHtml = "";
    if (ent.scriptTrigger) {
      const scopeOpts = REROLL_SCOPES
        .map(([v, l]) => `<option value="${v}" ${ent.modScope === v ? "selected" : ""}>${esc(l)}</option>`).join("");
      const charSel = (cls, val) => `<select class="${cls}" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${
        Object.entries(CHARACTERISTICS).map(([k, c]) =>
          `<option value="${k}" ${val === k ? "selected" : ""}>${esc(c.label || k)}</option>`).join("")}</select>`;
      let detail = "";
      if (ent.modScope === "char") detail = charSel("mech-reroll-char", ent.rerollChar);
      else if (ent.modScope === "skill") {
        detail = `<select class="mech-reroll-skill" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
          <option value="">— навык —</option>${scopeSkillOptsHtml(ent.skillKey)}</select>`;
      } else if (ent.modScope === "power") {
        detail = `<input type="text" class="mech-reroll-power" placeholder="— любая психосила (или впишите имя) —"
                   value="${esc(ent.powerName || "")}" title="Пусто — любая манифестация; имя — только эта психосила"
                   data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}/>`;
      }
      triggerScopeHtml = `<select class="mech-mod-scope" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>${scopeOpts}</select>${detail}`;
    }
    return `<input type="text" class="mech-script-label" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.label || "")}" placeholder="Название (для себя)" ${dis}/>
      <select class="mech-script-throttle" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Частота кнопки «▶ Запустить»" ${dis}>${throttleOpts}</select>
      ${maxInput}
      <select class="mech-capability-cost-pool" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}
              title="Цена в пуле: списывается при успешном «▶ Запустить»">${poolOpts}</select>${costAmountHtml}
      <select class="mech-script-trigger" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Автозапуск по исходу теста" ${dis}>${triggerOpts}</select>
      ${triggerScopeHtml}
      <label class="mech-script-ongrant-label" title="Запустить код сам, когда предмет попал на персонажа. Выключено — только кнопка «▶ Запустить».">
        <input type="checkbox" class="mech-script-ongrant" data-group-id="${groupId}" data-entry-id="${ent.id}" ${ent.scriptOnGrant ? "checked" : ""} ${dis}/> При выдаче
      </label>
      <textarea class="mech-script-code" data-group-id="${groupId}" data-entry-id="${ent.id}" spellcheck="false" placeholder="// произвольный JS — item, actor, token, speaker, game, ui, ChatMessage, event" ${dis}>${esc(ent.code || "")}</textarea>`;
  }

  return "";
}

/**
 * <select> выбора навыка: обычные и групповые двумя optgroup, значение
 * кодируется как «scope:key». Один и тот же список нужен обоим конструкторам
 * предмета — Механике и Требованиям, — а различаются они только классом и
 * набором data-атрибутов, поэтому и те и другие приходят параметром
 * (wdbc-c4o). Специализация сюда не входит: у Механики в ней есть «Своя…» и
 * «По выбору при получении…», у Требований — «любая», и это разные списки.
 */
function skillRefSelectHtml(cls, dataAttrs, ent, dis) {
  const curVal = ent.skillKey ? `${ent.skillScope}:${ent.skillKey}` : "";
  const plainOpts = Object.entries(SKILLS_DEF).map(([k, d]) => optHtml(`plain:${k}`, d.label, curVal === `plain:${k}`)).join("");
  const groupOpts = Object.entries(GROUP_SKILLS_DEF).map(([k, d]) => optHtml(`group:${k}`, d.label, curVal === `group:${k}`)).join("");
  return `<select class="${cls}" ${dataAttrs} ${dis}>
    <option value="">— выберите навык —</option>
    <optgroup label="Обычные">${plainOpts}</optgroup>
    <optgroup label="Групповые">${groupOpts}</optgroup>
  </select>`;
}

/**
 * Дроплисты выбора навыка (+специализации, для групповых) — общие для
 * kind:"skill" и kind:"rollmod". «Любой Навык» (specKey:"__choice_any__",
 * wdbc-2n5t) — отдельный переключатель, а не пункт ОБЩЕГО с Требованиями
 * skillRefSelectHtml (см. его шапку): там «любой Навык» смысла не имеет,
 * поэтому не трогаем тот список, а просто прячем его целиком под галочкой.
 * Только у kind:"skill" — у rollmod такого режима нет, autor обязан указать
 * конкретный Навык, «любой» тут был бы «любой штраф/бонус любому Навыку сразу».
 */
function buildSkillSelectorHtml(groupId, ent, dis) {
  const d = `data-group-id="${groupId}" data-entry-id="${ent.id}"`;
  let out = "";
  if (ent.kind === "skill") {
    const isAny = ent.specKey === "__choice_any__";
    out += `<label class="grant-skill-any-label" title="Навык целиком выбирает актор при получении — «Знания Веков» и подобные">
      <input type="checkbox" class="grant-entry-skill-any" ${d} ${isAny ? "checked" : ""} ${dis}/> любой Навык
    </label>`;
    if (isAny) {
      out += `<label class="grant-skill-any-mastery-label" title="Довыдать Талант Mastery на тот же Навык">
        <input type="checkbox" class="grant-entry-grants-mastery" ${d} ${ent.grantsMastery ? "checked" : ""} ${dis}/> + Талант Mastery
      </label>`;
      return out;
    }
  }
  out += skillRefSelectHtml("grant-entry-skillref", d, ent, dis);
  if (ent.skillScope === "group" && ent.skillKey) {
    const specs = specOptions(ent.skillKey);
    const isChoice = ent.specKey === "__choice__";
    const isCustom = !isChoice && !ent.specKey && !!ent.specialty;
    const specOpts = specs.map(s => optHtml(s.key, s.display, ent.specKey === s.key)).join("");
    out += `<select class="grant-entry-specialty" data-group-id="${groupId}" data-entry-id="${ent.id}" ${dis}>
      <option value="">— специализация —</option>
      ${specOpts}
      <option value="__custom__" ${isCustom ? "selected" : ""}>Своя…</option>
      <option value="__choice__" ${isChoice ? "selected" : ""}>По выбору при получении…</option>
    </select>`;
    if (isCustom) {
      out += `<input type="text" class="grant-entry-spec-custom" data-group-id="${groupId}" data-entry-id="${ent.id}" value="${esc(ent.specialty)}" placeholder="Название специализации" ${dis}/>`;
    }
    // «По выбору» — отметьте checkbox'ами НЕСКОЛЬКО кандидатов; актор выбирает
    // из них диалогом в момент получения предмета (resolveEntrySpecChoice).
    // Сколько именно — задаёт счётчик: у рас сплошь «Общие знания (любые 4)»,
    // и четырьмя отдельными записями это не написать — диалог четырежды
    // предложил бы тот же список, а повторный выбор занял бы один слот.
    if (isChoice) {
      const chosen = new Set(ent.specChoiceKeys || []);
      out += `<label class="grant-spec-choice-count" title="Сколько РАЗНЫХ специализаций выбирает актор при получении">
        любые <input type="number" class="grant-entry-spec-count" data-group-id="${groupId}" data-entry-id="${ent.id}"
                     min="1" value="${Math.max(1, Number(ent.specChoiceCount) || 1)}" ${dis}/>
      </label>`;
      const rows = specs.map(s => `<label class="grant-spec-choice-row">
        <input type="checkbox" class="grant-entry-spec-choice" data-group-id="${groupId}" data-entry-id="${ent.id}" data-key="${esc(s.key)}" ${chosen.has(s.key) ? "checked" : ""} ${dis}/>
        <span>${esc(s.display)}</span></label>`).join("");
      out += `<div class="grant-spec-choice-list">${rows || "<em>Нет вариантов специализации</em>"}</div>`;
    }
  }
  return out;
}

/**
 * depth — глубина ГРУППЫ, содержащей эту запись (верхний уровень = 1).
 * «Вложенная группа» пропадает из дропдауна «Вид записи», когда её выбор
 * создал бы подгруппу глубже MAX_GROUP_DEPTH — но текущий kind:"group" не
 * скрывается сам у себя, даже если данные почему-то оказались глубже (напр.
 * после ручной правки JSON) — иначе выбор в <select> не совпал бы ни с
 * одним <option> и вид записи visually «съехал» бы на другой.
 */
/**
 * Условие «Когда» — общая строка под записью, для ЛЮБОГО вида (kind), не
 * только Импланта: гейт по Геносемени актора (см. entryWhenOk). Ни одного
 * варианта не заполнено — условия нет, запись работает как раньше, всем.
 * Орден не выбран в варианте (значение «весь легион / своя банда») — этот
 * вариант держит только легион, подходит и наследникам без своей более узкой
 * записи. Несколько вариантов — ИЛИ, с общим переключателем «не» на всех разом
 * (Железа Бетчера не работает СРАЗУ у трёх линий — три варианта одной записи).
 *
 * Второй, независимый блок — «Когда субмутация»: показывается только у
 * Мутации с разобранной таблицей субмутаций (parseSubmutations), список строк
 * берётся прямо из её собственного текста — так автор Механики не может
 * опечататься в подписи и рассинхронизироваться с таблицей. Одна и та же
 * Мутация несёт по записи на каждый набор строк, чьё действие отличается —
 * применяется только та, чья субмутация сейчас выпала (system.submutation).
 *
 * Дальше в том же духе идут ЕЩЁ ВОСЕМЬ независимых блоков (wdbc-shr,
 * находка 9 — этот catalog обрывался на втором, хотя функция ниже реализует
 * все десять): третий — «Когда Талант» (актор владеет Талантом/Чертой с
 * именем+специализацией, wdbc-ta4y); четвёртый — «Когда Тир Ран»
 * (healthy/light/heavy/dying, wdbc-wyr3); пятый — «Когда Ярость»
 * (actor.system.inRage); шестой — «Когда Покровитель» (system.patronGod,
 * wdbc-xxb7); седьмой — «Когда Герметичная броня» (wearsSealedArmour,
 * wdbc-1rno); восьмой — «Когда Состояние» (список ключей Состояний,
 * wdbc-tl0f); девятый — «Когда Качество» (ступень качества САМОГО предмета,
 * wdbc-9k2q); десятый — «Когда выбранный эффект Best.Q» (item.system.
 * chosenEffects, wdbc-jo51). Все складываются по «И» умолчанием, либо по
 * «ИЛИ» через отдельный переключатель anyOf (wdbc-n48f) — см. каждый блок
 * ниже по коду и общий разбор в module/rules/mech-when.mjs (там же —
 * entryWhenOk, единая точка, где все десять реально проверяются).
 */
function buildEntryWhenHtml(groupId, ent, canEdit, item = null) {
  const dis = canEdit ? "" : "disabled";
  const w = ent.when || {};
  const conditions = (w.conditions || []).length ? w.conditions : [{ legion: "", chapter: "" }];
  const d = `data-group-id="${groupId}" data-entry-id="${ent.id}"`;
  const rows = conditions.map((c, i) => `<div class="grant-when-row">
    <select class="grant-when-legion" ${d} data-when-idx="${i}" ${dis}>${buildLegionOptions(c.legion || "")}</select>
    <select class="grant-when-chapter" ${d} data-when-idx="${i}" ${dis}>${buildChapterOptions(c.legion || "", c.chapter || "")}</select>
    <label class="grant-when-age-label" title="Дополнительно — не меньше этого Возраста (вкладка Записи)">
      Возраст ≥ <input type="number" class="grant-when-age" ${d} data-when-idx="${i}" min="0"
                        value="${c.ageAtLeast ?? ""}" placeholder="—" ${dis}/>
    </label>
    ${canEdit && conditions.length > 1 ? `<button type="button" class="grant-when-row-remove" data-action="grantWhenRemove" ${d} data-when-idx="${i}" title="Убрать вариант">✕</button>` : ""}
  </div>`).join("");

  const subTable = item?.type === "mutation" ? parseSubmutations(item.system?.benefit || "").entries : [];
  const subHtml = subTable.length ? (() => {
    const chosen = new Set(w.submutations || []);
    const boxes = subTable.map(e => `<label class="grant-when-sub-row">
      <input type="checkbox" class="grant-when-submutation" ${d} data-sub-label="${esc(e.label)}" ${chosen.has(e.label) ? "checked" : ""} ${dis}/>
      <span>${esc(e.label)} — ${esc(e.name)}</span>
    </label>`).join("");
    return `<div class="grant-entry-when grant-entry-when-sub">
      <span class="grant-when-label">Когда субмутация</span>
      <label class="grant-when-negate-label">
        <input type="checkbox" class="grant-when-sub-negate" ${d} ${w.negateSub ? "checked" : ""} ${dis}/> не
      </label>
      <span>=</span>
      <div class="grant-when-sub-list">${boxes}</div>
    </div>`;
  })() : "";

  // «Когда Талант» (wdbc-ta4y) — третий независимый гейт: «у актора есть
  // Талант/Черта с таким именем И такой специализацией». Одно имя+специализация,
  // не список ИЛИ-вариантов (см. mech-when.mjs) — свободный текст, а не
  // выпадающий список: имя может быть любым Талантом/Чертой библиотеки, не
  // только «Мастерством».
  const ts = w.talentSpec || { name: "", specialization: "" };
  const talentHtml = `<div class="grant-entry-when grant-entry-when-talent">
    <span class="grant-when-label">Когда Талант</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-talent-negate" ${d} ${w.negateTalent ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <input type="text" class="grant-when-talent-name" ${d} value="${esc(ts.name)}" placeholder="Имя Таланта/Черты" ${dis}/>
    <input type="text" class="grant-when-talent-spec" ${d} value="${esc(ts.specialization)}" placeholder="Специализация" ${dis}/>
  </div>`;

  // «Когда Тир Ран» (wdbc-wyr3) — четвёртый независимый гейт: список из
  // healthy/light/heavy/dying (WOUND_TIER_LABELS, тот же ключ, что подписан
  // в блоке РАНЫ на листе), между вариантами ИЛИ.
  const tierChosen = new Set(w.woundTier || []);
  const tierBoxes = Object.entries(WOUND_TIER_LABELS).map(([key, label]) => `<label class="grant-when-tier-row">
    <input type="checkbox" class="grant-when-tier" ${d} data-tier-key="${key}" ${tierChosen.has(key) ? "checked" : ""} ${dis}/>
    <span>${esc(label)}</span>
  </label>`).join("");
  const tierHtml = `<div class="grant-entry-when grant-entry-when-tier">
    <span class="grant-when-label">Когда Тир Ран</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-tier-negate" ${d} ${w.negateWoundTier ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <div class="grant-when-tier-list">${tierBoxes}</div>
  </div>`;

  // «Когда Ярость» — пятый независимый гейт: простой тумблер по
  // actor.system.inRage («Горящая Голова», Бронзовый Мирмидон и т.п.).
  const rageHtml = `<div class="grant-entry-when grant-entry-when-rage">
    <span class="grant-when-label">Когда Ярость</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-rage-negate" ${d} ${w.negateRage ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <label class="grant-when-rage-row">
      <input type="checkbox" class="grant-when-rage" ${d} ${w.requireRage ? "checked" : ""} ${dis}/>
      <span>актор в Ярости</span>
    </label>
  </div>`;

  // «Когда включено» — гейт активации «до конца боя или сцены» (rules/
  // item-activation.mjs): запись действует, пока сам предмет включён кнопкой.
  const activatedHtml = `<div class="grant-entry-when grant-entry-when-activated">
    <span class="grant-when-label">Когда включено</span>
    <label class="grant-when-activated-row">
      <input type="checkbox" class="grant-when-activated" ${d} ${w.requireActivated ? "checked" : ""} ${dis}/>
      <span>предмет включён до конца боя/сцены</span>
    </label>
  </div>`;

  // «Когда Покровитель» (wdbc-xxb7) — шестой независимый гейт: список ключей
  // WARP_GODS (khorne/nurgle/slaanesh/tzeentch/undivided), между вариантами
  // ИЛИ — та же форма, что у Тира Ран. Источник — actor.system.patronGod.
  const patronChosen = new Set(w.patronGod || []);
  const patronBoxes = WARP_GODS.map(g => `<label class="grant-when-patron-row">
    <input type="checkbox" class="grant-when-patron" ${d} data-god-key="${g.key}" ${patronChosen.has(g.key) ? "checked" : ""} ${dis}/>
    <span>${esc(g.label)}</span>
  </label>`).join("");
  const patronHtml = `<div class="grant-entry-when grant-entry-when-patron">
    <span class="grant-when-label">Когда Покровитель</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-patron-negate" ${d} ${w.negatePatronGod ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <div class="grant-when-patron-list">${patronBoxes}</div>
  </div>`;

  // «Когда Герметичная броня» (wdbc-1rno) — седьмой независимый гейт: тот же
  // тумблер-паттерн, что у Ярости, по PREDICATES.wearsSealedArmour (надета ли
  // броня со свойством Sealed/Закрытая). «Без гермодоспеха» книги — это «не» +
  // галочка.
  // Связка гейтов: «И» (умолчание) или «ИЛИ» (wdbc-n48f). Без неё способность
  // вида «работает в Ярости ИЛИ при тяжёлых Ранах» приходилось заводить двумя
  // записями, и они расходились при первой же правке.
  const anyOfHtml = `<div class="grant-entry-when grant-entry-when-anyof">
    <span class="grant-when-label">Связка условий</span>
    <label class="grant-when-anyof-row" title="По умолчанию все заполненные условия «Когда» должны выполниться разом. С галочкой достаточно любого одного.">
      <input type="checkbox" class="grant-when-anyof" ${d} ${w.anyOf ? "checked" : ""} ${dis}/>
      <span>достаточно любого условия (ИЛИ вместо И)</span>
    </label>
  </div>`;

  const sealedArmourHtml = `<div class="grant-entry-when grant-entry-when-sealed">
    <span class="grant-when-label">Когда Герметичная броня</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-sealed-negate" ${d} ${w.negateSealedArmour ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <label class="grant-when-sealed-row">
      <input type="checkbox" class="grant-when-sealed" ${d} ${w.requireSealedArmour ? "checked" : ""} ${dis}/>
      <span>надета броня со свойством Sealed</span>
    </label>
  </div>`;

  // «Когда Состояние» (wdbc-tl0f) — восьмой независимый гейт: список ключей
  // Состояний, между вариантами ИЛИ. Состояний 27, поэтому не россыпь галочек,
  // как у Тира Ран и Покровителя (там 4 и 5), а компактный список с
  // множественным выбором — иначе панель «Когда» разрослась бы на пол-экрана.
  const condChosen = new Set(w.condition || []);
  const condOpts = Object.entries(CONDITIONS)
    .map(([key, c]) => `<option value="${key}" ${condChosen.has(key) ? "selected" : ""}>${esc(c.label)}</option>`).join("");
  const condHtml = `<div class="grant-entry-when grant-entry-when-cond">
    <span class="grant-when-label">Когда Состояние</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-cond-negate" ${d} ${w.negateCondition ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <select class="grant-when-cond" ${d} multiple size="4"
            title="Ctrl/Shift — выбрать несколько; между ними ИЛИ. Пусто — условия нет" ${dis}>${condOpts}</select>
  </div>`;

  // «Когда Качество» (wdbc-9k2q) — девятый независимый гейт: ступень качества
  // САМОГО предмета (ITEM_QUALITY_LIST, те же четыре ключа, что в выпадашке
  // «Качество» на вкладке предмета), между вариантами ИЛИ. Так пишется книжное
  // «Good.Q умеет ещё и вот это»: запись с when.quality ["good","best"] висит
  // на том же предмете, что и общая, и включается только на своих ступенях.
  const qualChosen = new Set(w.quality || []);
  const qualBoxes = ITEM_QUALITY_LIST.map(key => `<label class="grant-when-qual-row">
    <input type="checkbox" class="grant-when-qual" ${d} data-qual-key="${key}" ${qualChosen.has(key) ? "checked" : ""} ${dis}/>
    <span>${esc(ITEM_QUALITY[key].abbr)}</span>
  </label>`).join("");
  const qualHtml = `<div class="grant-entry-when grant-entry-when-qual">
    <span class="grant-when-label" title="Ступень качества самого предмета. Пусто — условия нет, запись работает на любом качестве">Когда Качество</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-qual-negate" ${d} ${w.negateQuality ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <div class="grant-when-qual-list">${qualBoxes}</div>
  </div>`;

  // «Когда выбранный эффект Best.Q» (wdbc-jo51) — десятый независимый гейт:
  // список подписей ИЗ СОБСТВЕННОГО system.bestQualityEffects предмета
  // (implant-bestq-choice.mjs, wdbc-ukpu), между вариантами ИЛИ — та же
  // разметка, что у субмутации выше, но список берётся не из таблицы
  // мутации, а из bestQualityEffects Био-импланта Друкхари. Рендерится,
  // только когда у предмета вообще есть такой список (не у любого implant —
  // только у Best.Q-имплантов с вариантами).
  const bestQOptions = Array.isArray(item?.system?.bestQualityEffects) ? item.system.bestQualityEffects : [];
  const chosenHtml = bestQOptions.length ? (() => {
    const chosen = new Set(w.chosenEffect || []);
    const boxes = bestQOptions.map(o => `<label class="grant-when-chosen-row">
      <input type="checkbox" class="grant-when-chosen" ${d} data-chosen-label="${esc(o.label)}" ${chosen.has(o.label) ? "checked" : ""} ${dis}/>
      <span>${esc(o.label)}</span>
    </label>`).join("");
    return `<div class="grant-entry-when grant-entry-when-chosen">
      <span class="grant-when-label" title="Выбранный игроком бонусный эффект Best.Q (system.chosenEffects) этого же предмета">Когда выбранный эффект Best.Q</span>
      <label class="grant-when-negate-label">
        <input type="checkbox" class="grant-when-chosen-negate" ${d} ${w.negateChosenEffect ? "checked" : ""} ${dis}/> не
      </label>
      <span>=</span>
      <div class="grant-when-chosen-list">${boxes}</div>
    </div>`;
  })() : "";

  return `<div class="grant-entry-when">
    <span class="grant-when-label">Когда Геносемя</span>
    <label class="grant-when-negate-label">
      <input type="checkbox" class="grant-when-negate" ${d} ${w.negate ? "checked" : ""} ${dis}/> не
    </label>
    <span>=</span>
    <div class="grant-when-rows">${rows}</div>
    ${canEdit ? `<button type="button" class="grant-when-row-add" data-action="grantWhenAdd" ${d} title="Добавить ещё вариант (ИЛИ)">➕</button>` : ""}
  </div>${subHtml}${talentHtml}${tierHtml}${rageHtml}${activatedHtml}${patronHtml}${sealedArmourHtml}${condHtml}${qualHtml}${chosenHtml}${anyOfHtml}`;
}

/**
 * Кнопка «▶ Запустить» записи kind:"script" (wdbc-f4jt) — ручной, повторно
 * нажимаемый путь в отличие от applyMechEntry (тот отыгрывает код РОВНО
 * ОДИН РАЗ, при получении предмета, и не годится для повторно используемых
 * способностей вроде «Костяной Песни»). Без item (нет актора/контекста,
 * напр. предпросмотр вне листа) не рендерится вовсе — запускать код
 * без документа-владельца флага перезарядки не на чем.
 */
function buildScriptRunHtml(groupId, ent, canEdit, item) {
  if (!item) return "";
  const hasCode = !!(ent.code && ent.code.trim());
  const status = scriptRunStatus(item, ent);
  const statusLabel = hasCode && status.label ? `— ${status.label}` : "";
  return `<div class="grant-entry-script-run">
    <button type="button" class="mech-script-run" data-group-id="${groupId}" data-entry-id="${ent.id}"
      ${(!canEdit || !hasCode || !status.ready) ? "disabled" : ""} title="Выполнить код записи">▶ Запустить</button>
    <span class="mech-script-run-status">${esc(statusLabel)}</span>
  </div>`;
}

function buildEntryHtml(groupId, ent, canEdit, depth = 1, item = null) {
  // Виды «Щит: …» читаются только у type:"forcefield" (wdbc-4umq) — у прочих
  // предметов в списке их нет; уже выбранный не прячется, чтобы не пропасть
  // молча. item неизвестен (null) — список полный, как раньше.
  const kindEntries = Object.entries(KIND_LABELS)
    .filter(([k]) => k !== "group" || ent.kind === "group" || depth < MAX_GROUP_DEPTH)
    .filter(([k]) => !FORCEFIELD_ONLY_KINDS.has(k) || ent.kind === k || !item || item.type === "forcefield");
  const kindOpts = kindEntries.map(([k, l]) => optHtml(k, l, ent.kind === k)).join("");
  const isScript = ent.kind === "script";
  const isGroup  = ent.kind === "group";
  return `<div class="grant-entry ${isScript ? "grant-entry-script" : ""} ${isGroup ? "grant-entry-group" : ""}" data-group-id="${groupId}" data-entry-id="${ent.id}">
    <div class="grant-entry-row">
      <select class="grant-entry-kind" data-group-id="${groupId}" data-entry-id="${ent.id}" ${canEdit ? "" : "disabled"}>${kindOpts}</select>
      ${buildEntryFieldsHtml(groupId, ent, canEdit)}
      ${canEdit ? `<button type="button" class="grant-entry-remove" data-action="grantEntryRemove" data-group-id="${groupId}" data-entry-id="${ent.id}" title="Удалить запись">✕</button>` : ""}
    </div>
    ${isScript ? buildScriptRunHtml(groupId, ent, canEdit, item) : ""}
    ${buildEntryWhenHtml(groupId, ent, canEdit, item)}
    <div class="grant-entry-preview">${esc(describeMechEntry(ent) + describeMechWhen(ent.when, item))}</div>
    ${isGroup ? buildGroupHtml(ent.group || blankMechGroup(), canEdit, depth + 1, true, item) : ""}
  </div>`;
}

/**
 * nested — true для подгрупп (kind:"group" внутри записи): скрывает кнопку
 * «✕ Удалить группу» (удаление — через «✕» самой записи-контейнера у
 * родителя, отдельной кнопки не нужно), но оставляет переключатель И/ИЛИ.
 */
function buildGroupHtml(grp, canEdit, depth = 1, nested = false, item = null) {
  const entriesHtml = (grp.entries || []).map(e => buildEntryHtml(grp.id, e, canEdit, depth, item)).join("")
    || `<div class="grant-empty-hint"><em>Записей нет</em></div>`;
  const opHint = grp.operator === "OR" ? "актор выбирает одну запись" : "применяются все записи";
  return `<div class="grant-group ${nested ? "grant-group-nested" : ""}" data-group-id="${grp.id}">
    <div class="grant-group-head">
      <span class="grant-op-badge grant-op-${grp.operator}">${grp.operator === "OR" ? "ИЛИ" : "И"}</span>
      <span class="grant-op-hint">${opHint}</span>
      ${canEdit ? `<button type="button" class="grant-op-toggle" data-action="grantOpToggle" data-group-id="${grp.id}" title="Переключить И/ИЛИ">⇄</button>` : ""}
      ${canEdit && !nested ? `<button type="button" class="grant-group-remove" data-action="grantGroupRemove" data-group-id="${grp.id}" title="Удалить группу">✕</button>` : ""}
    </div>
    <div class="grant-entries">${entriesHtml}</div>
    ${canEdit ? `<button type="button" class="grant-entry-add" data-action="grantEntryAdd" data-group-id="${grp.id}">➕ Запись</button>` : ""}
  </div>`;
}

/**
 * Задевает ли правка предмета (changed из хука updateItem) его Механику —
 * предикат единственного хука пересборки (warhammer-dbc.mjs). Чистая функция,
 * вынесена ради честного теста (mechanics-submutation-when.test.mjs): хук в
 * стенде не зовётся, а стрельнёт он или нет — решает ровно это условие.
 *
 * Два триггера, оба через `!== undefined`, а не проверку на правду:
 * — flags.mechanics: снятие последней группы приходит как mechanics: [] и
 *   обязано дойти до пересборки, а не быть принятым за «механику не трогали»;
 * — system.submutation: бросок/реролл/сброс субмутации (apps/submutations.mjs
 *   пишет только system.submutation.*) меняет гейт when.submutations
 *   (rules/mech-when.mjs) — без пересборки гейтованные записи не выдались бы
 *   никогда.
 */
export function mechanicsRelevantChange(changed) {
  const f = changed?.flags?.["warhammer-dbc"];
  return f?.mechanics !== undefined
      || changed?.system?.submutation !== undefined
      // Включение/выключение «до конца боя или сцены» (rules/item-activation.mjs)
      // меняет гейт when.requireActivated — долговечные записи пересобираются.
      || f?.activated !== undefined || (!!f && Object.hasOwn(f, "-=activated"));
}

// Поля-формулы записей по kind — те самые, что isEntryComplete гоняет через
// formulaOk и МОЛЧА отсеивает при негодной строке. Чтобы отсев не был тихим,
// saveItemMechanics при сохранении предупреждает автора (см. ниже).
const FORMULA_FIELD_BY_KIND = {
  characteristic: "value", poolMax: "value",
  weight: "weightValue", movement: "movementValue", armour: "armourValue",
  absorption: "absorptionValue"
};

/** Непустые формулы записей (рекурсивно, с подгруппами), которые не разбираются. */
function collectBrokenFormulas(entries) {
  const bad = [];
  for (const e of entries || []) {
    if (e.kind === "group") { bad.push(...collectBrokenFormulas(e.group?.entries)); continue; }
    const field = FORMULA_FIELD_BY_KIND[e.kind];
    const v = field && e[field];
    if (v == null || String(v).trim() === "") continue;
    try { mechFormulaTotal(v, {}); } catch { bad.push(String(v)); }
  }
  return bad;
}

/**
 * Запускает код записи kind:"script" по кнопке «▶ Запустить» (wdbc-f4jt) —
 * повторно нажимаемый путь, в отличие от applyMechEntry (тот отыгрывает
 * script РОВНО ОДИН РАЗ, при получении предмета — не годится для активных
 * многократно используемых способностей вроде «Костяной Песни»). Флаг
 * перезарядки хранится на ПРЕДМЕТЕ (scriptThrottleFlag), тем же приёмом,
 * что slowReload оружия корабля (module/sheets/ship-sheet.mjs) — свой
 * экземпляр способности у каждого владельца копии предмета.
 *
 * Провал кода НЕ тратит попытку — сперва выполняем, только потом (при
 * успехе) отмечаем использованной, тем же порядком, что и remaining-семья
 * в module/rules/cooldown.mjs у остальных троттлингов. Цена в пуле
 * (wdbc-suwp, capabilityCostPool/Amount) — тот же порядок: гейт проверяется
 * ДО запуска (как троттлинг), а списание идёт ПОСЛЕ успешного выполнения
 * (как отметка троттлинга) — провальный код цену не ест.
 */
export async function runMechScriptEntry(item, groupId, entryId) {
  if (!item) return;
  const entry = findMechEntry(getItemMechanics(item), groupId, entryId);
  if (!entry || entry.kind !== "script") return;
  const code = (entry.code || "").trim();
  if (!code) return ui.notifications.warn(`У записи «${entry.label || "без названия"}» нет кода.`);
  const unit = entry.scriptThrottleUnit || "";
  if (unit && !scriptRunReady(item, entry)) {
    return ui.notifications.warn(`«${entry.label || item.name}» пока недоступна (${SCRIPT_THROTTLE_LABELS[unit] || unit}).`);
  }
  const cost = scriptCostOf(entry);
  if (cost) {
    if (!item.actor) return ui.notifications.warn(`«${entry.label || item.name}»: нет актора-владельца, цену списать не с чего.`);
    const gate = capabilityCostGate(item.actor, cost);
    if (gate.disabled) return ui.notifications.warn(`⚠️ ${gate.title}`);
  }
  let result;
  try {
    // setMutationsSuppressed (wdbc-1rno) — доступна ЛЮБОЙ ручной кнопке
    // «▶ Запустить», не только Pure Form: обычным записям она просто не
    // нужна, лишний параметр в области видимости их кода не касается.
    result = await executeItemCode(item, code, null, { setMutationsSuppressed });
  } catch (e) {
    console.error(`Warhammer DBC | Ошибка скрипта Механики «${entry.label || entry.id}» предмета «${item.name}»:`, e);
    return ui.notifications.error(`Скрипт «${entry.label || item.name}»: ${e.message}`);
  }
  // Код сам отклонил попытку (вернул truthy — обычно результат собственного
  // ui.notifications.warn(...), см. комментарий executeItemCode) — не наш
  // троттлинг/цена здесь ни при чём, тратить их не за что (runmechscriptentry,
  // живая проверка 22.10.2026: клик не в свой Ход сжигал лимит «раз-в-Раунд»,
  // хотя Взрывное Действие ни разу не сработало).
  // Отказ строкой («Жестокое Солнце: нужна Порча 60+») показывается игроку: раньше он молча
  // глотался, и кнопка «ничего не делала» (возврат QA тред #24).
  if (typeof result === "string" && result.trim()) ui.notifications.warn(result);
  if (result) return;
  if (unit) await markScriptRunUsed(item, entry);
  if (cost) await spendCapabilityCost(item.actor, cost, entry.label || item.name);
}

/**
 * Строка для панели актора «ВОЗМОЖНОСТИ СЕЙЧАС» (wdbc-suwp) — kind:"script"
 * записи с ценой ИЛИ частотой всплывают там же, где уже живут kind:"capability"
 * (не только внутри листа своего предмета, как раньше). Источник списка —
 * module/rules/item-rules.mjs::ruleFromEntry (effect kind:"scriptAbility"),
 * этот хелпер лишь превращает координаты (item/groupId/entryId) в готовые для
 * шаблона поля, той же логикой, что buildScriptRunHtml на листе предмета.
 * null, если запись не найдена/не script — источник данных мог устареть
 * между рендерами (предмет сняли, запись удалили в Конструкторе).
 */
export function scriptAbilityRow(item, groupId, entryId) {
  if (!item) return null;
  const entry = findMechEntry(getItemMechanics(item), groupId, entryId);
  if (!entry || entry.kind !== "script") return null;
  const status = scriptRunStatus(item, entry);
  return {
    label: entry.label || item.name,
    hasCode: !!(entry.code && entry.code.trim()),
    ready: status.ready,
    statusLabel: status.label,
    costLabel: status.cost ? capabilityCostLabel(status.cost) : ""
  };
}

/** Исполняемая часть записей kind:"script" (с подгруппами) по id: код, запуск при выдаче, триггер. */
function scriptEntriesOf(groups) {
  const out = new Map();
  const walk = entries => {
    for (const e of entries || []) {
      if (e?.kind === "script") out.set(String(e.id), JSON.stringify([e.code ?? "", !!e.scriptOnGrant, e.scriptTrigger ?? ""]));
      else if (e?.kind === "group") walk(e.group?.entries);
    }
  };
  for (const g of groups || []) walk(g?.entries);
  return out;
}

/**
 * Поменялся ли код записей «Код» (добавлен, правлен, удалён). Чужой предмет
 * правит ГМ по сокету — без этой проверки игрок вписал бы в чужую Черту код,
 * который исполнится у владельца (scriptOnGrant) или по его кнопке.
 */
export function scriptEntriesChanged(before, after) {
  const a = scriptEntriesOf(before), b = scriptEntriesOf(after);
  return a.size !== b.size || [...a].some(([id, s]) => b.get(id) !== s);
}

/**
 * Записать механику предмета. Настраивают её все за столом, а не один Мастер:
 * Черты, Таланты и снаряжение лежат в компендиумах и в мире, и своими для
 * игрока не бывают. Клиенту чужой предмет писать не дают, поэтому без прав на
 * документ правка уходит Мастеру по системному сокету (обработчик —
 * warhammer-dbc.mjs), а он пишет её у себя.
 *
 * Досчёт system.effects.mechAddProps/mechRemoveProps идёт при КАЖДОМ
 * сохранении, а не только из полей weaponProp: иначе смена kind или удаление
 * записи не подчистили бы то, что раньше построил kind:"weaponProp".
 *
 * Пересборку эффектов отсюда НЕ зовём: на неё подписан хук updateItem — он
 * ловит любую правку Механики, не только с листа предмета.
 */
export async function saveItemMechanics(item, groups) {
  if (!item) return;
  // Битую формулу isEntryComplete отсеет как «не заполнена» — молча. Само
  // сохранение не блокируем (черновик дописывают в несколько заходов), но
  // автору говорим сразу, а не через тихое исчезновение записи из выдачи.
  const broken = collectBrokenFormulas((groups || []).flatMap(g => g.entries || []));
  if (broken.length) ui.notifications?.warn(
    `«${item.name}»: формула не разбирается, запись не применится: ${broken.map(f => `«${f}»`).join(", ")}`);

  const write = async () => {
    if (item.isOwner) {
      await item.setFlag("warhammer-dbc", "mechanics", groups);
      // Без этого вкладка «Эффекты» врала бы про уже НЕСУЩЕСТВУЮЩУЮ Механику:
      // syncMechanicsEffects раньше звалась только из хука createItem/updateItem
      // НА АКТОРЕ (_applyItemMechanics) — правка Механики на предмете без
      // актора (или до его выдачи) молча оставляла старые ActiveEffect висеть,
      // хотя порождавшая их запись уже удалена/заменена в этом же saveMechanics.
      await syncMechanicsEffects(item);
      await syncWeaponPropItemEffects(item);
      return;
    }
    if (!game.users?.activeGM) {
      return ui.notifications?.warn(
        "Правка не сохранена: предмет не ваш, а МИ нет в игре — записать её некому.");
    }
    if (scriptEntriesChanged(getItemMechanics(item), groups)) {
      return ui.notifications?.warn("Правка не сохранена: код записей «Код» на чужом предмете меняет только МИ или владелец.");
    }
    // Не свой предмет: правку исполнит ГМ по сокету. Подтверждения отсюда не
    // видно, документ обновится приходом его правки — как и раньше; очередь
    // ниже всё равно держит порядок отправки.
    sendToGM("itemMechanics", { uuid: item.uuid, groups });
  };

  // Очередь на предмет (wdbc-kntg, см. _mechPending выше): следующее
  // сохранение стартует только после предыдущего, а чтение до подтверждения
  // отдаёт уже записанные группы — иначе быстрый второй клик прочитал бы
  // данные ДО первого и перезаписал бы его правку.
  const key  = mechPendingKey(item);
  const prev = _mechPending.get(key);
  const entry = { groups, chain: null };
  _mechPending.set(key, entry);
  entry.chain = Promise.resolve(prev?.chain).catch(() => {}).then(write);
  try {
    await entry.chain;
  } finally {
    // Снимает ТОЛЬКО свою запись: если поверх уже встало следующее
    // сохранение, чтение обязано видеть его, а не откатываться к документу.
    if (_mechPending.get(key) === entry) _mechPending.delete(key);
  }
}

/**
 * Собирает HTML всех групп механики предмета — идёт в контекст листа предмета.
 * `canEdit` — можно ли вообще править этот предмет: запертый компендиум не
 * перепишет и Мастер. Роль здесь ни при чём — механику настраивают все.
 */
export function buildMechanicsTabHtml(item, canEdit) {
  return getItemMechanics(item).map(g => buildGroupHtml(g, canEdit, 1, false, item)).join("");
}

// ══════════════════ ТРЕБОВАНИЯ (условия-предпосылки) ══════════════════
//
// Второй конструктор рядом с Механикой: те же группы И/ИЛИ, но записи не
// ЧТО-ТО ДЕЛАЮТ, а ПРОВЕРЯЮТСЯ на акторе. Заведён ради предмета-Ритуала
// (требования к ритуалисту и отдельно к ассистентам, стр. 393-425), но сам
// движок ни к чему ритуальному не привязан — годится любому предмету.
//
// Хранение: flags.warhammer-dbc.<flagKey> — массив групп той же формы, что и
// mechanics: { id, operator:"AND"|"OR", entries:[...] }. Вложенных подгрупп
// здесь сознательно нет: двух уровней хватает на любое требование книги, а
// плоский список читается легче.

export const REQ_KIND_LABELS = {
  reqSkill:      "Навык",
  reqTalent:     "Талант",
  reqTrait:      "Черта",
  reqRace:       "Раса",
  reqArchetype:  "Элитный архетип",
  reqPatron:     "Покровительство Бога",
  reqCapability: "Возможность",
  reqStat:       "Показатель (характеристика/Порча/Психорейтинг)",
  reqPower:      "Психосила",
  // Техночудо-предшественник («Требования: Vox Warding», стр. 367–392, core-7 п.5).
  reqTech:       "Техночудо"
};

/**
 * Требования «есть предмет с таким именем»: тип предмета и подписи. Одна
 * таблица на описание, проверку, поле перетаскивания и приём перетаскивания
 * в листе предмета — чтобы пятый такой вид не правился в четырёх местах.
 */
export const REQ_SOURCE_KINDS = {
  reqTalent: { type: "talent",       what: "Талант",    acc: "Талант" },
  reqTrait:  { type: "trait",        what: "Черта",     acc: "Черту" },
  reqPower:  { type: "psychicPower", what: "Психосила", acc: "Психосилу" },
  reqTech:   { type: "techPower",    what: "Техночудо", acc: "Техночудо" }
};

// Показатель — общий числовой порог: 10 характеристик + Порча + Психорейтинг.
// Один вид записи вместо трёх (reqCorruption/reqInfamy/reqPR по отдельности),
// т.к. форма проверки одинаковая — «значение поля ≥ N» — как reqSkill одним
// видом накрывает и обычные, и групповые навыки.
export const REQ_STAT_OPTIONS = [
  ...Object.entries(CHARACTERISTICS).map(([key, c]) => ({ key, label: c.label })),
  { key: "corruption", label: "Порча" },
  { key: "psyRating",  label: "Психорейтинг" }
];
const REQ_STAT_MAP = Object.fromEntries(REQ_STAT_OPTIONS.map(s => [s.key, s]));

/** Пустая запись-требование. */
export function blankReqEntry(kind = "reqSkill") {
  return {
    id: foundry.utils.randomID(), kind,
    // reqSkill
    skillScope: "plain", skillKey: "", specKey: "", specialty: "", rank: "knows",
    // reqTalent / reqTrait / reqPower — источник перетаскивается, рейтинг
    // необязателен и есть только у Черты
    sourceUuid: "", sourceName: "", sourceImg: "", sourceHasRating: false, rating: "",
    // reqRace / reqArchetype / reqPatron
    raceKey: "", archetypeName: "", patronKey: "",
    // reqCapability — имя из constants/capabilities.mjs. Так книжное «доступно
    // только пилоту Дредноута» становится проверяемым условием, а не примечанием.
    capabilityKey: "",
    // reqStat — «Cor 60», «PR 7+», «Inf 40+» (стр. 393-425): характеристика
    // или Порча/Психорейтинг не ниже порога.
    statKey: "", statThreshold: ""
  };
}

export function blankReqGroup(operator = "AND") {
  return { id: foundry.utils.randomID(), operator, entries: [blankReqEntry()] };
}

/** Нормализованный список групп-требований предмета (только чтение). */
export function getItemRequirements(item, flagKey) {
  const arr = item.getFlag(FLAG, flagKey);
  return Array.isArray(arr) ? arr : [];
}

/** Человекочитаемое описание требования — для превью и строки на листе. */
export function describeReqEntry(e) {
  switch (e.kind) {
    case "reqSkill": {
      if (!e.skillKey) return "Навык: (не выбран)";
      const def = e.skillScope === "group" ? GROUP_SKILLS_DEF[e.skillKey] : SKILLS_DEF[e.skillKey];
      const spec = e.skillScope === "group" && e.specialty ? ` (${e.specialty})` : "";
      const rank = SKILL_RANKS[e.rank]?.label || e.rank;
      return `Навык: ${def?.label || e.skillKey}${spec} — не ниже «${rank}»`;
    }
    case "reqTalent":
    case "reqTrait":
    case "reqPower":
    case "reqTech": {
      const what = REQ_SOURCE_KINDS[e.kind].what;
      if (!e.sourceName) return `${what}: (перетащите)`;
      const r = (e.kind === "reqTrait" && e.rating !== "" && e.rating != null)
        ? ` — рейтинг не ниже ${e.rating}` : "";
      return `${what}: ${e.sourceName || "?"}${r}`;
    }
    case "reqRace":
      return e.raceKey ? `Раса: ${raceDef(e.raceKey)?.label || e.raceKey}` : "Раса: (не выбрана)";
    case "reqArchetype":
      return e.archetypeName ? `Элитный архетип: ${e.archetypeName}` : "Элитный архетип: (не выбран)";
    case "reqPatron":
      return e.patronKey
        ? `Покровительство: ${WARP_GODS_MAP[e.patronKey]?.label || e.patronKey}`
        : "Покровительство: (не выбрано)";
    case "reqCapability":
      return e.capabilityKey
        ? (CAPABILITIES[e.capabilityKey]?.label || e.capabilityKey)
        : "Возможность: (не выбрана)";
    case "reqStat": {
      if (!e.statKey) return "Показатель: (не выбран)";
      const label = REQ_STAT_MAP[e.statKey]?.label || e.statKey;
      const thr = e.statThreshold === "" || e.statThreshold == null ? "?" : e.statThreshold;
      return `${label}: не ниже ${thr}`;
    }
    default:
      return "(неизвестное требование)";
  }
}

/** Заполнено ли требование настолько, чтобы его можно было проверять. */
export function isReqComplete(e) {
  switch (e.kind) {
    case "reqSkill":     return !!e.skillKey;
    // Сверка идёт по имени, поэтому один только UUID проверять нечем.
    case "reqTalent":
    case "reqTrait":
    case "reqPower":
    case "reqTech":      return !!e.sourceName;
    case "reqRace":      return !!e.raceKey;
    case "reqArchetype": return !!e.archetypeName;
    case "reqPatron":    return !!e.patronKey;
    case "reqCapability": return !!e.capabilityKey;
    case "reqStat":      return !!e.statKey && e.statThreshold !== "" && e.statThreshold != null;
    default:             return false;
  }
}

/** Выполняет ли актор ОДНО требование. */
export function actorMeetsReq(actor, e) {
  if (!actor) return false;
  switch (e.kind) {
    case "reqSkill": {
      if (e.skillScope === "group") {
        const arr = actor.system.groupSkills?.[e.skillKey] || [];
        // Специализация не задана — годится любая специализация группы.
        if (!e.specKey && !e.specialty)
          return arr.some(x => rankAtLeast(x.rank, e.rank));
        // Задана — ищем её общим сопоставителем: в данных специализация
        // лежит то ключом, то английской меткой, то русской (Конструктор
        // персонажа пишет русскую), и сравнение строк напрямую не сходится.
        // Ранг спрашивается у НАЙДЕННОЙ записи: «Запретные знания (Демоны)
        // на Ветеране» не закрываются Ветераном по Варпу.
        const hit = findGroupEntry(actor, e.skillKey, e.specKey || e.specialty);
        return !!hit && rankAtLeast(hit.rank, e.rank);
      }
      return rankAtLeast(actor.system.skills?.[e.skillKey]?.rank, e.rank);
    }
    case "reqTalent":
    case "reqTrait":
    case "reqPower":
    case "reqTech": {
      const type = REQ_SOURCE_KINDS[e.kind].type;
      // Сверка имени — общий слой (rules/req-atom.mjs → itemHasName):
      // двуязычная, по любой половине «Eng / Рус», специализация в скобках
      // на конце отбрасывается. Тот же канон, что и у elite-requirements.mjs
      // и talent-requirements.mjs (wdbc-0pki) — перетащенный из компендиума
      // образец и лежащий на акторе предмет разные документы, общее только name.
      const hits = itemsNamed(actor, e.sourceName, [type]);
      if (!hits.length) return false;
      // Рейтинг есть только у Черты: в схеме Таланта поля rating нет, и
      // требование по нему было бы невыполнимо навсегда.
      if (e.kind !== "reqTrait" || e.rating === "" || e.rating == null) return true;
      const need = Number(e.rating) || 0;
      return hits.some(i => (Number(i.system?.rating) || 0) >= need);
    }
    case "reqRace":
      return actor.system.race === e.raceKey;
    case "reqArchetype":
      // Канон hasEliteArchetype: строка шапки + список «дополнительных» +
      // ПРЕДМЕТ типа eliteArchetype (куплен пикером) — раньше предмет не
      // проверялся, и требование не видело честно взятый архетип (wdbc-91o8).
      return hasEliteArchetype(actor, e.archetypeName);
    case "reqPatron":
      return actor.system.patronGod === e.patronKey;
    // Возможность спрашивается у общего реестра правил (module/rules/flags.mjs),
    // а не у полей актора: «пилот Дредноута» — это ссылка с ЧУЖОГО актора
    // (место экипажа саркофага), и в system персонажа её нет вовсе.
    case "reqCapability":
      return hasRuleFlag(actor, e.capabilityKey);
    case "reqStat":
      if (!e.statKey) return false;
      return statAtLeast(actor, e.statKey, e.statThreshold);
    default:
      return false;
  }
}

/**
 * Проверка всех групп требований. И-группа — нужны ВСЕ её записи, ИЛИ-группа
 * — хотя бы одна; между группами всегда И, как и в Механике. Незаполненные
 * записи игнорируются, пустой список требований = «годится любой».
 * @returns {{ok:boolean, failed:string[]}}
 */
export function checkRequirements(actor, groups) {
  const failed = [];
  for (const g of groups || []) {
    const entries = (g.entries || []).filter(isReqComplete);
    if (!entries.length) continue;
    const ok = g.operator === "OR"
      ? entries.some(e => actorMeetsReq(actor, e))
      : entries.every(e => actorMeetsReq(actor, e));
    if (!ok) {
      failed.push(g.operator === "OR"
        ? `одно из: ${entries.map(describeReqEntry).join(" / ")}`
        : entries.filter(e => !actorMeetsReq(actor, e)).map(describeReqEntry).join("; "));
    }
  }
  return { ok: failed.length === 0, failed };
}

/** Поля одной записи-требования. reqKey — какой набор групп правим (data-req). */
function buildReqFieldsHtml(reqKey, groupId, e, dis) {
  const d = `data-req="${reqKey}" data-group-id="${groupId}" data-entry-id="${e.id}"`;
  switch (e.kind) {
    case "reqSkill": {
      const ranks = Object.entries(SKILL_RANKS).map(([k, def]) => optHtml(k, def.label, (e.rank || "knows") === k)).join("");
      let out = skillRefSelectHtml("req-skillref", d, e, dis)
        + `<select class="req-rank" ${d} ${dis}>${ranks}</select>`;
      if (e.skillScope === "group" && e.skillKey) {
        const specs = specOptions(e.skillKey).map(s => optHtml(s.key, s.display, e.specKey === s.key)).join("");
        out += `<select class="req-spec" ${d} ${dis}>
          <option value="">— любая специализация —</option>${specs}
        </select>`;
      }
      return out;
    }
    case "reqTalent":
    case "reqTrait":
    case "reqPower":
    case "reqTech": {
      const what = REQ_SOURCE_KINDS[e.kind].acc;
      const inner = (e.sourceUuid || e.sourceName)
        ? `<img src="${esc(e.sourceImg || "icons/svg/aura.svg")}" class="grant-drop-img"/>
           <span class="grant-drop-name">${esc(e.sourceName || "?")}</span>
           ${dis ? "" : `<button type="button" class="req-drop-clear" data-action="reqDropClear" ${d} title="Убрать">✕</button>`}`
        : `<span class="grant-drop-placeholder">${dis ? "—" : `Перетащите ${what} сюда`}</span>`;
      let out = `<div class="grant-drop-zone req-drop-zone" ${d}>${inner}</div>`;
      // Рейтинг только у Черты. У Таланта поля rating в схеме нет
      // (module/data/item/talent.mjs), и требование по нему нельзя было бы
      // выполнить никогда — поле не показываем, чтобы не заводить ловушку.
      // Внутри Черты спрашиваем всегда: у перетащенного из компендиума
      // образца hasRating может быть не выставлен.
      if (e.kind === "reqTrait") {
        out += `<input type="number" class="req-rating" ${d} value="${esc(e.rating ?? "")}"
                       placeholder="рейтинг ≥" title="Минимальный рейтинг (пусто — не важен)" ${dis}/>`;
      }
      return out;
    }
    case "reqRace": {
      const opts = Object.values(raceEntries()).map(r => optHtml(r.key, r.label, e.raceKey === r.key)).join("");
      return `<select class="req-race" ${d} ${dis}><option value="">— выберите расу —</option>${opts}</select>`;
    }
    case "reqArchetype": {
      const names = [...new Set(ELITE_ARCHETYPES.map(a => a.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
      const opts = names.map(n => optHtml(n, n, e.archetypeName === n)).join("");
      return `<select class="req-archetype" ${d} ${dis}><option value="">— выберите архетип —</option>${opts}</select>`;
    }
        case "reqCapability": {
      const opts = CAPABILITY_OPTIONS
        .map(([k, l]) => `<option value="${esc(k)}" ${e.capabilityKey === k ? "selected" : ""}>${esc(l)}</option>`).join("");
      return `<select class="req-capability-key" ${d} ${dis}>
        <option value="">— возможность —</option>${opts}</select>`;
    }
    case "reqPatron": {
      const opts = WARP_GODS.map(g => optHtml(g.key, g.label, e.patronKey === g.key)).join("");
      return `<select class="req-patron" ${d} ${dis}><option value="">— выберите Бога —</option>${opts}</select>`;
    }
    case "reqStat": {
      const opts = REQ_STAT_OPTIONS.map(s => optHtml(s.key, s.label, e.statKey === s.key)).join("");
      return `<select class="req-stat-key" ${d} ${dis}><option value="">— показатель —</option>${opts}</select>
        <input type="number" class="req-stat-threshold" ${d} value="${esc(e.statThreshold ?? "")}"
               placeholder="не ниже…" title="Минимальное значение" ${dis}/>`;
    }
    default:
      return "";
  }
}

/** Одна группа требований. */
function buildReqGroupHtml(reqKey, grp, isGM) {
  const dis = isGM ? "" : "disabled";
  const d = `data-req="${reqKey}" data-group-id="${grp.id}"`;
  const entries = (grp.entries || []).map(e => {
    const kindOpts = Object.entries(REQ_KIND_LABELS).map(([k, l]) => optHtml(k, l, e.kind === k)).join("");
    return `<div class="grant-entry" data-req="${reqKey}" data-group-id="${grp.id}" data-entry-id="${e.id}">
      <div class="grant-entry-row">
        <select class="req-entry-kind" data-req="${reqKey}" data-group-id="${grp.id}" data-entry-id="${e.id}" ${dis}>${kindOpts}</select>
        ${buildReqFieldsHtml(reqKey, grp.id, e, dis)}
        ${isGM ? `<button type="button" class="req-entry-remove" data-action="reqEntryRemove" data-req="${reqKey}" data-group-id="${grp.id}" data-entry-id="${e.id}" title="Удалить условие">✕</button>` : ""}
      </div>
      <div class="grant-entry-preview">${esc(describeReqEntry(e))}</div>
    </div>`;
  }).join("") || `<div class="grant-empty-hint"><em>Условий нет</em></div>`;

  const opHint = grp.operator === "OR" ? "достаточно одного условия" : "нужны все условия";
  return `<div class="grant-group" data-req="${reqKey}" data-group-id="${grp.id}">
    <div class="grant-group-head">
      <span class="grant-op-badge grant-op-${grp.operator}">${grp.operator === "OR" ? "ИЛИ" : "И"}</span>
      <span class="grant-op-hint">${opHint}</span>
      ${isGM ? `<button type="button" class="req-op-toggle" data-action="reqOpToggle" ${d} title="Переключить И/ИЛИ">⇄</button>` : ""}
      ${isGM ? `<button type="button" class="req-group-remove" data-action="reqGroupRemove" ${d} title="Удалить группу">✕</button>` : ""}
    </div>
    <div class="grant-entries">${entries}</div>
    ${isGM ? `<div class="mech-group-add-row">
      <button type="button" class="req-entry-add" data-action="reqEntryAdd" ${d}>➕ Условие</button>
    </div>` : ""}
  </div>`;
}

/** Собирает HTML всех групп требований предмета — идёт в контекст листа. */
export function buildRequirementsHtml(item, flagKey, isGM) {
  const groups = getItemRequirements(item, flagKey);
  if (!groups.length) return `<div class="grant-empty-hint"><em>Требований нет — доступно всем</em></div>`;
  return groups.map(g => buildReqGroupHtml(flagKey, g, isGM)).join("");
}
