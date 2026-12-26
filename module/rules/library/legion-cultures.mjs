// module/rules/library/legion-cultures.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Перебросы Культур Легионов и Орденов «раз за сцену или бой» (core-11 п.4.2,
//  Основная книга, «Черты Легионов» стр. 489–506). Условие — Культура
//  персонажа (`culture`, rules/legion-culture.mjs): своя у ордена или
//  перенятая чужая. Ограничитель «раз за сцену» — rules/legion-culture-reroll.mjs.
//
//  Переброс правила — тот же рисунок, что у Охотников на Ангелов
//  (library/yigori.mjs): в окне броска «лучший из 2», у защиты — кнопкой на
//  проваленной карточке (rules/defence-reroll.mjs).
//
//  Сужения, которых запись не умеет: «эти Навыки» Ультрамаринов и Несущих
//  Слово — это выданные Культурой специализации (Common Lore (War)…), а
//  область `skill:commonlore` ловит всю группу; разница — только в том, по
//  какой специализации бросают. Перебросы, привязанные к обстоятельствам,
//  которых система не знает сама, — выбор игрока: переброс в окне — радиокнопка,
//  берёт её тот, кто знает обстоятельство (атака из скрытности, Раунд высадки,
//  Путь «Жертва»). Ритуалу с жертвой переброс предлагается после провала
//  (apps/ritual-cast.mjs), опасностям среды — сам после провала (combat/hazard-reroll.mjs).
//  Отмена траты Очка Бесчестия (Огненные Ангелы, «Вера и Пламя») — кнопка на карточке
//  переброса за Очко (combat/beyond-human.mjs, М3В).
// ════════════════════════════════════════════════════════════════════════════

import { LEGION_CULTURE_LIMIT } from "../legion-culture-keys.mjs";

const reroll = (target, label) => ({ kind: "rollMode", target, mode: "keepBest", rolls: 2, limit: LEGION_CULTURE_LIMIT, label });

export const LEGION_CULTURE_RULES = [
  {
    // I Тёмные Ангелы, Ангелы Мщения, Сыны Медузы: «переброс любого броска
    // (атакующего или защитного) против другого Астартес один раз за сцену или бой».
    id: "legion.culture.vsAstartes",
    label: "Культура: переброс против Астартес",
    when: { culture: ["I", "I/vengeance", "X/sonsofmedusa"], targetIsAstartes: true },
    effects: [reroll("all", "Культура Легиона: против Астартес (раз за сцену)")]
  },
  {
    // XIII Ультрамарины: «один переброс теста на эти Навыки, Command, или Logic за сцену или бой».
    id: "legion.culture.ultramarines",
    label: "Культура Ультрамаринов: переброс",
    when: { culture: ["XIII"] },
    effects: ["skill:command", "skill:logic", "skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore", "skill:linguistics"]
      .map(t => reroll(t, "Культура Ультрамаринов (раз за сцену)"))
  },
  {
    // XV Тысяча Сынов: «один переброс любого броска на Навыки Lore за сцену или бой».
    id: "legion.culture.thousandSons",
    label: "Культура Тысячи Сынов: переброс Lore",
    when: { culture: ["XV"] },
    effects: ["skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore"]
      .map(t => reroll(t, "Культура Тысячи Сынов: Lore (раз за сцену)"))
  },
  {
    // XVII Несущие Слово: «один переброс теста на эти Навыки, Charm, или Deceive за сцену или бой».
    id: "legion.culture.wordBearers",
    label: "Культура Несущих Слово: переброс",
    when: { culture: ["XVII"] },
    effects: ["skill:charm", "skill:deceive"].map(t => reroll(t, "Культура Несущих Слово (раз за сцену)"))
  },
  {
    // «Эти Навыки» — именно специализации «Изначальной Истины» (стр. 489, Аудит 29.11):
    // Common Lore (Chaos), Forbidden Lore (Daemons, Heresy, Warp), Linguistics (Chaos Glyphs,
    // True Tongue). Не любой Lore. Ограничитель общий с записью выше — раз за сцену на всё.
    id: "legion.culture.wordBearers.lore",
    label: "Культура Несущих Слово: переброс Знаний «Изначальной Истины»",
    when: { culture: ["XVII"], skillSpecialty: {
      commonlore: ["chaos|хаос"],
      forbiddenlore: ["daemon|демон", "heresy|ерес", "warp|варп"],
      linguistics: ["glyph|глиф", "true\\s*tongue|истинн"]
    } },
    effects: ["skill:commonlore", "skill:forbiddenlore", "skill:linguistics"]
      .map(t => reroll(t, "Культура Несущих Слово (раз за сцену)"))
  },
  {
    // Красные Когти: «раз за сцену или бой перебросить любой тест S, T, или W».
    id: "legion.culture.redTalons",
    label: "Культура Красных Когтей: переброс S, T, W",
    when: { culture: ["X/redtalons"] },
    effects: ["basedon:s", "basedon:t", "basedon:wp"].map(t => reroll(t, "Культура Красных Когтей (раз за сцену)"))
  },
  {
    // Повелители Железа: «перебросить любой тест Lore, Tech-Use, или Medicae, чтобы что-то вспомнить».
    id: "legion.culture.ironLords",
    label: "Культура Повелителей Железа: переброс Lore, Tech-Use, Medicae",
    when: { culture: ["X/ironlords"] },
    effects: ["skill:commonlore", "skill:scholasticlore", "skill:forbiddenlore", "skill:techuse", "skill:medicae"]
      .map(t => reroll(t, "Культура Повелителей Железа (раз за сцену)"))
  },
  {
    // Рапторы: «один переброс теста на Survival за сцену или бой».
    id: "legion.culture.raptors",
    label: "Культура Рапторов: переброс Survival",
    when: { culture: ["XIX/raptors"] },
    effects: [reroll("skill:survival", "Культура Рапторов (раз за сцену)")]
  },
  {
    // Бранители: «один переброс теста на Stealth… за сцену или бой» (атака из скрытности — «Разобрать»).
    id: "legion.culture.revilers",
    label: "Культура Бранителей: переброс Stealth",
    when: { culture: ["XIX/revilers"] },
    effects: [reroll("skill:stealth", "Культура Бранителей (раз за сцену)")]
  },
  {
    // Бранители: «…или на атаку из скрытности» — тот же переброс Культуры; из
    // скрытности ли атака, знает игрок (радиокнопка в окне атаки).
    id: "legion.culture.revilers.stealthAttack",
    label: "Культура Бранителей: переброс атаки из скрытности",
    when: { culture: ["XIX/revilers"] },
    effects: [reroll("attack", "Культура Бранителей: атака из скрытности (раз за сцену)")]
  },
  {
    // Бранители: «бросать на урон рукопашных атак по застигнутым Врасплох целям два
    // раза, выбирая лучший» — возможность; читает combat/attack.mjs (двойной бросок урона).
    id: "legion.culture.revilers.surprisedDamage",
    label: "Культура Бранителей: урон по Врасплох — лучший из двух",
    when: { culture: ["XIX/revilers"] },
    effects: [{ kind: "grantFlag", target: "damage.bestOfTwoVsSurprised" }]
  },
  {
    // XIII Немезис, «Кающиеся Палачи»: «+10 на тесты против ментальных расстройств».
    id: "legion.culture.nemesis.trauma",
    label: "Культура Немезиса: +10 против ментальных расстройств",
    when: { culture: ["XIII/nemesis"] },
    effects: [{ kind: "rollBonus", target: "mentalTrauma", value: 10, auto: true, label: "⚖ Кающиеся Палачи +10" }]
  },
  {
    // Немезис: «один переброс за сцену или бой теста против опасностей среды
    // (температура, вакуум, радиация, необычная гравитация)». Эти тесты катаются
    // без окна — переброс тратится сам на провале (combat/hazard-reroll.mjs).
    id: "legion.culture.nemesis.hazard",
    label: "Культура Немезиса: переброс против опасностей среды",
    when: { culture: ["XIII/nemesis"] },
    effects: [reroll("hazard", "Культура Немезиса: опасность среды (раз за сцену)")]
  },
  {
    // XIII Белые Консулы, «Единая Сила»: «раз за сцену или бой перебросить любой
    // тест на общение с или командование людьми» — социальные Навыки (Command — тоже).
    id: "legion.culture.whiteConsuls",
    label: "Культура Белых Консулов: переброс общения с людьми",
    when: { culture: ["XIII/whiteconsuls"], targetHumanOrUnset: true },
    effects: [reroll("social", "Культура Белых Консулов: общение или командование людьми (раз за сцену)")]
  },
  {
    // XVII Пророки Пути: «+20 и один переброс на сцену или бой для всех тестов
    // социального взаимодействия с другими Хаоситами, не являющимися подчинёнными
    // или врагами». Цель — Хаосит; «не подчинённый и не враг» — галочка игрока.
    id: "legion.culture.prophetsOfPath",
    label: "Культура Пророков Пути: общение с Хаоситами",
    when: { culture: ["XVII/prophetsofpath"], targetIsHeretic: true },
    effects: [
      { kind: "rollBonus", target: "social", value: 20, label: "🜏 Пастыри Чёрного Крестового Похода: с Хаоситом (не подчинённым и не врагом)" },
      reroll("social", "Культура Пророков Пути: общение с Хаоситом (раз за сцену)")
    ]
  },
  {
    // XIII Аврора, «Стальной Прилив»: «раз за сцену или бой перебросить любой тест
    // на оперирование наземной машиной…» — Operate (Surface).
    id: "legion.culture.aurora.operate",
    label: "Культура Авроры: переброс Operate (Surface)",
    when: { culture: ["XIII/aurora"], skillSpecialty: { operate: ["surface|наземн"] } },
    effects: [reroll("skill:operate", "Культура Авроры: наземная машина (раз за сцену)")]
  },
  {
    // «…или ее оружием, или любой тест атаки или Избегания в Раунд высадки» — что
    // стреляет оружие наземной машины или идёт Раунд высадки, знает игрок.
    id: "legion.culture.aurora.combat",
    label: "Культура Авроры: переброс атаки/Избегания",
    when: { culture: ["XIII/aurora"] },
    effects: [reroll(["attack", "evasion"], "Культура Авроры: оружие наземной машины или Раунд высадки (раз за сцену)")]
  },
  {
    // XV Красное Эхо, «Заклание»: «переброс психотеста с Путём Силы «Жертва»» (Путь
    // выбирают в окне силы — радиокнопку берёт игрок) «или теста ритуала, в котором
    // приносится в жертву разумное существо» (предложение после провала ритуала).
    id: "legion.culture.redEcho.reroll",
    label: "Культура Красного Эха: переброс жертвенных сил и ритуалов",
    when: { culture: ["XV/redecho"] },
    effects: [
      reroll("power", "Культура Красного Эха: Путь «Жертва» (раз за сцену)"),
      reroll("ritual", "Культура Красного Эха: ритуал с жертвой разумного (раз за сцену)")
    ]
  },
  {
    // «+5 на психотесты и тесты ритуалов за каждый уровень истончения Завесы от
    // массовых смертей» — факторы Завесы сцены «массовая смерть» и «активная
    // война» (constants/veil.mjs), источник — rules/red-echo-veil.mjs.
    id: "legion.culture.redEcho.veil",
    label: "Культура Красного Эха: Завеса от массовых смертей",
    when: { culture: ["XV/redecho"] },
    effects: [{ kind: "rollBonus", target: ["power", "ritual"], valueFrom: { source: "massDeathVeil", multiplier: 5 }, auto: true,
      label: "🩸 Заклание: Завеса от массовых смертей" }]
  },
  {
    // I Освятители: «перебросы любых тестов на ритуалы, в которых жертвы приносятся
    // в полноценном бою» — без ограничения «раз за сцену»; предложение после провала.
    id: "legion.culture.consecrators",
    label: "Культура Освятителей: переброс ритуала с жертвой в бою",
    when: { culture: ["I/consecrators"] },
    effects: [{ kind: "rollMode", target: "ritual", mode: "keepBest", rolls: 2, label: "Культура Освятителей: жертвы принесены в полноценном бою" }]
  },
  {
    // V Воины Богомолы, геносемя, «Ухо Лимана»: «+10 на все тесты вождения байков,
    // езды верхом, и маневры и Избегания на технике с Трейтом Fast» — верховые тесты.
    id: "legion.geneseed.mantisLymansEar",
    label: "Ухо Лимана (Воины Богомолы): +10 верхом",
    when: { geneSeedChapter: ["V/mantis"] },
    effects: [{ kind: "rollBonus", target: "mount", value: 10, auto: true, label: "👂 Ухо Лимана: верхом +10" }]
  },
  {
    // VIII Повелители Ночи, геносемя «Оккулоб»: «+20 на тесты зрения во тьме, +10 в
    // полутьме, +0 на свету и –10 на ярком свету» (Dark Sight — Чертой при «Применить
    // Легион»). Освещения сцена не знает — галочки в окне теста, где выбрано Зрение.
    id: "legion.geneseed.occulobe",
    label: "Оккулоб (Повелители Ночи): зрение по освещению",
    when: { geneSeedLegion: ["VIII"], testSense: ["sight"] },
    effects: [
      { kind: "rollBonus", target: "all", value: 20, label: "👁 Оккулоб: смотрю во тьме" },
      { kind: "rollBonus", target: "all", value: 10, label: "👁 Оккулоб: смотрю в полутьме" },
      { kind: "rollBonus", target: "all", value: -10, label: "👁 Оккулоб: смотрю на ярком свету" }
    ]
  },
  {
    // III Насильники, «Венец Чувственности»: «Если персонаж с начала своего Хода
    // подвигался больше, чем на A.b+1 м, или получил непоглощенный урон, он может до
    // конца своего следующего Хода перебрасывать все тесты WS и А». Метку ставят
    // путь токена (combat/path-limit.mjs) и потеря Ран (hooks.mjs); срок — rules/until-turn-end.mjs.
    id: "legion.culture.violators.crown",
    label: "Венец Чувственности (Насильники): переброс WS и A",
    when: { culture: ["III/violators"], untilTurnEnd: "crownOfSensation" },
    effects: [{ kind: "rollMode", target: ["basedon:ws", "basedon:ag", "weapon:melee"], mode: "keepBest", rolls: 2,
      label: "Венец Чувственности: тест WS или A" }]
  },
  {
    // III Дети Императора, геносемя: «Ухо Лимана — +20 к слуху» — тест Внимательности/
    // Восприятия, где в окне выбран Слух (testSense). Без выбора чувства — не применяется.
    id: "legion.geneseed.lymansEar",
    label: "Ухо Лимана (Дети Императора): +20 к слуху",
    when: { geneSeedLegion: ["III"], testSense: ["hearing"] },
    effects: [{ kind: "rollBonus", target: "all", value: 20, auto: true, label: "👂 Ухо Лимана +20" }]
  },
  {
    // V Уничтожители, геносемя: «Каталептический Узел — −20 против ментальных
    // расстройств/травм» — тест Ментальной Травмы (scope mentalTrauma).
    id: "legion.geneseed.destroyersCatalepsean",
    label: "Каталептический Узел (Уничтожители): −20 против травм",
    when: { geneSeedChapter: ["V/destroyers"] },
    effects: [{ kind: "rollBonus", target: "mentalTrauma", value: -20, auto: true, label: "🧠 Каталептический Узел −20" }]
  },
  {
    // VIII Повелители Ночи, «Тактика Террора»: «+10 на атаки по целям под
    // Запугиванием/Шоком/Паникой/Подавлением». Состояния цели: Шок (Паника —
    // строки таблицы Шока), Подавлен, Устрашён (Страх от Грозного Вопля).
    // Проигравший Запугивание теряет Мораль — отдельного Состояния нет, решает стол.
    id: "legion.culture.nightLords.terror",
    label: "Культура Повелителей Ночи: +10 по запуганной цели",
    when: { culture: ["VIII"], targetHasCondition: ["shocked", "pinned", "dreadWailFeared"] },
    effects: [{ kind: "rollBonus", target: "attack", value: 10, auto: true, label: "🦇 Тактика Террора +10" }]
  },
  {
    // VIII: «…и +2 Успеха на любые успешные тесты для создания ужасающей
    // обстановки, вроде распятых трупов и трансляции криков боли в вокс»
    // (стр. 490). Какой тест «создаёт обстановку», решает игрок — галочка в окне.
    id: "legion.culture.nightLords.terrorSetting",
    label: "Культура Повелителей Ночи: ужасающая обстановка",
    when: { culture: ["VIII"] },
    effects: [{ kind: "successAdd", target: "all", value: 2, label: "🦇 Создаю ужасающую обстановку (Тактика Террора)" }]
  },
  {
    // VIII Братство Ночи, «Храм Ужаса»: «+2 СУ на ужасающую обстановку; +3 на
    // ритуалы на такой местности за каждую степень Успеха её создания, и
    // держится это столько дней, сколько было степеней Успеха» — метка
    // terrorGround (rules/terror-ground.mjs), ритуал читает источник terrorGround.
    id: "legion.culture.brotherhoodNight.terrorSetting",
    label: "Культура Братства Ночи: ужасающая обстановка",
    when: { culture: ["VIII/brotherhoodnight"] },
    effects: [{ kind: "successAdd", target: "all", value: 2, markFlag: "terrorGround", label: "🕯 Создаю ужасающую обстановку (Храм Ужаса)" }]
  },
  {
    // VI, Проклятье Вульфена: «штраф –20 на все связанные с речью тесты». Метка —
    // Черта «Wulfen» (rules/wulfen.mjs). [допущение] Речь: Charm, Command, Deceive,
    // Inquiry, Interrogate, Intimidate.
    id: "legion.curse.wulfen.speech",
    label: "Вульфен: −20 на тесты речи",
    when: { hasTrait: ["Wulfen"] },
    effects: [{ kind: "rollBonus", target: ["skill:charm", "skill:command", "skill:deceive", "skill:inquiry", "skill:interrogate", "skill:intimidate"],
      value: -20, auto: true, label: "🐺 Вульфен: речь −20" }]
  },
  {
    // Воины Богомолы, «Боевая Дымка» (rules/curse-test.mjs): «штраф –20 на все тесты
    // против Оглушения или сильной боли». Какой тест против боли, знает игрок — галочка.
    id: "legion.curse.battleHaze.stun",
    label: "Боевая Дымка: −20 против Оглушения и боли",
    when: { hasTrait: ["Battle Haze"] },
    effects: [{ kind: "rollBonus", target: "all", value: -20, askOnly: true, label: "🌫 Боевая Дымка: против Оглушения или сильной боли −20" }]
  },
  {
    // III Консорциум, «Прародители»: «Преимущество на все тесты на любую работу с
    // Геносеменем» — без лимита. Что тест про геносемя, знает игрок: переброс в окне
    // предлагается галочкой на Medicae и Forbidden Lore (Astartes Implants), тот же
    // круг, что rules/legion-surgery.mjs::legionSurgeryTestEligible (М3В, Сергей 26.12).
    id: "legion.culture.consortium.geneseed",
    label: "Культура Консорциума: работа с геносеменем",
    when: { culture: ["III/consortium"] },
    effects: [{ kind: "rollMode", target: ["skill:medicae", "skill:forbiddenlore"], mode: "keepBest", rolls: 2,
      label: "🧬 Работа с геносеменем — Преимущество (Прародители; Forbidden Lore — только Astartes Implants)" }]
  }
];
