// module/rules/library/core.mjs
//
// Правила основной книги — те, что действуют у всех и не зависят ни от расы, ни
// от Происхождения. Источник «core» (rules/sources.mjs) отдаёт их каждому
// актору, а отбор идёт по условию `when`.
//
// Здесь живут правила, которые нельзя приписать одной расе: Черта есть у
// нескольких, а действует она на того, кто атакует её носителя.

import { SQUAT_TRAIT_RULES } from "./squat.mjs";

export const CORE_RULES = [
  {
    // «Nimble (X) / Проворный» (книга, статья о Черте плюс сводная таблица
    // Черт): «Все атаки по нему получают штраф −Х» — флэт от РЕЙТИНГА самой
    // Черты, а не от Бонуса Ловкости цели (никакой Ag.b книга тут не
    // упоминает — старая версия правила путала штраф с другим источником).
    // Черта записана у Астартес, Азуриан, Друкхари и Кроорка, поэтому
    // правило не принадлежит расе: оно отбирается по Черте у ЦЕЛИ.
    //
    // Числа в данных быть не может — Рейтинг X хранится не в правиле, а на
    // самом предмете Черты (system.rating), и может набегать сразу с
    // нескольких грантеров («Nimble (10)» от Геносемени + «Nimble (10)» от
    // импланта «Защитные Рефлексы» — book/core.json). Поэтому `valueFrom`
    // вместо `value`; `targetTraitRating` складывает Рейтинг всех одноимённых
    // Черт цели тем же способом, что и показ строки на листе
    // (merge-abilities.mjs).
    //
    // Рейтинг в названии Черты у разных рас записан по-разному («Nimble» и
    // «Nimble (10)»), а сравнение имён отбрасывает скобки на конце
    // (rules/predicates.mjs), поэтому в условии достаточно короткого имени.
    //
    // Книга снимает штраф, если цель Оглушена или Беспомощна — это штраф за
    // скорость цели, а обездвиженная цель ей не пользуется (CONDITIONS_DEF.
    // stunned/helpless). Ступор считается Оглушением «для прочих эффектов»
    // (стр. 30-31, wdbc-r5o7.3) — тоже гасит штраф.
    //
    // Имплант «Чёрный Панцирь / Black Carapace» (DoomBC — ГЕНОСЕМЯ) прямо
    // пишет: «позволяет сохранять Трейт Nimble в силовой броне» — то есть без
    // него силовая броня штраф гасит целиком (targetKeepsNimbleInArmour).
    id: "core.nimble",
    label: "Проворный (цель уворачивается)",
    when: {
      targetHasTrait: "Nimble",
      targetLacksCondition: ["stunned", "dazed", "helpless"],
      targetKeepsNimbleInArmour: true
    },
    effects: [{
      kind: "rollBonus",
      target: "attack",
      valueFrom: { targetTraitRating: "Nimble", multiplier: -1 }
    }]
  },
  {
    // Силовая Броня (стр. 233, та же глава, что core.nimble выше, wdbc-x1nz.4):
    // «Накладывает штраф –10 на все тонкие манипуляции пальцами. Черный
    // Панцирь Космодесантников убирает этот штраф». «Тонкая манипуляция» —
    // тот же набор Навыков, что уже определён для «толстых пальцев» Физиологии
    // Громилы (ogryn.brutePhysiology.fineManipulation,
    // module/rules/library/ogryn.mjs) — Крафт/ремонт (Trade), взлом/техника
    // (Tech-Use, Security) и Ловкость Рук; один и тот же книжный термин не
    // должен значить два разных списка Навыков в двух правилах. askOnly — тот
    // же приём: тонкий ли КОНКРЕТНО этот бросок, видно только за столом.
    id: "core.powerArmourFineManipulation",
    label: "Силовая Броня: тонкая манипуляция пальцами (толстые перчатки)",
    when: { wearsPowerArmourWithoutBlackCarapace: true },
    effects: [{
      kind: "rollBonus",
      target: ["skill:trade", "skill:techuse", "skill:security", "skill:sleightofhand"],
      value: -10, askOnly: true
    }]
  },
  {
    // Преомнор (7-й орган Астартес, core.json, ГЕНОСЕМЯ): «дает бонус +20 к тестам Т против съеденных и выпитых ядов».
    id: "core.preomnor",
    label: "Преомнор: съеденный или выпитый яд",
    when: { hasInstalledImplant: "Preomnor", charIn: ["t"] },
    effects: [{ kind: "rollBonus", target: "poisonIngested", value: 20 }]
  },
  {
    // Миазмы (мутация, core.json, «73 Миазмы»; wdbc-1rno.11): «…дает бонус
    // +40 на попытки отследить его по запаху» — бонус получает ТОТ, КТО
    // выслеживает носителя, а не сам мутант (прежняя запись на предмете была
    // смоделирована наоборот). Правило со стороны бросающего по ЦЕЛИ, как
    // Nimble. Галочка, а не авто: «по запаху» — один из способов выслеживать.
    id: "core.miasmaTracking",
    label: "Цель с Миазмами: выслеживание по запаху",
    when: { targetHasTrait: "Miasma", targetLacksSealedArmour: true },
    effects: [{ kind: "rollBonus", target: "skill:survival", value: 40 }]
  },
  {
    // Терминаторская броня (корбук, стр. 235): «Не позволяет Прыгать,
    // Уклоняться и совершать любые тесты Acrobatics». Уклонение запрещено в
    // combat/defense.mjs (rules/terminator-armour.mjs, Изящный Гигант его
    // разрешает); здесь — тесты Acrobatics: провал без броска. Изящный Гигант
    // про Acrobatics не говорит, поэтому запрет на него не снимается. Не в
    // библиотеке Астартес: правило идёт от брони, а не от расы носителя.
    id: "core.terminatorNoAcrobatics",
    label: "Терминаторская броня",
    when: { wearsTerminatorArmour: true },
    effects: [{ kind: "autoFail", target: "skill:acrobatics", label: "🛡 Терминаторская броня — тесты Acrobatics запрещены" }]
  },
  {
    // Рог Чумоноса (Majestic Horns, 7, wdbc-1rno.10): «пока рог остаётся в
    // ране, цель автоматически проваливает все тесты T с 3 Провалами». Правило
    // на самом пострадавшем: метку ставит попадание «Обломить Рог»
    // (combat/damage.mjs), снимает извлечение Проникающего (rules/lodged-horn.mjs).
    id: "core.lodgedHorn",
    label: "Рог Чумоноса в ране",
    when: { hasLodgedHorn: true },
    effects: [{ kind: "autoFail", target: "basedon:t", degrees: 3,
                label: "🦴 Рог Чумоноса в ране — тесты T (3 Провала)" }]
  },
  {
    // Подавляющее поле друкхарийской брони (Психокостяной Тканый Костюм −10,
    // Призрачная Броня −20; constants/drukhari-armor-fields.mjs, wdbc-j8cn):
    // «вражеские психотесты против него получают −X». Как и Nimble — правило
    // со стороны бросающего, отобранное по состоянию ЦЕЛИ. Галочка, а не
    // auto: «вражеские» движок не различает — союзный псайкер, вливающий в
    // друкхари силу, штраф не получает, и решает это игрок.
    id: "core.drukhariFieldPsyMod",
    label: "Подавляющее поле цели",
    when: { targetHasFieldPsyMod: true },
    effects: [{
      kind: "rollBonus",
      target: "power",
      valueFrom: { targetFieldPsyMod: true }
    }]
  },
  {
    // Таблица Размера (стр. 30): каждая ступень Размера цели — ±10 к попаданию
    // по ней атакующим, знак совпадает со знаком Размера. Гейт targetHasSize
    // не даёт строке с «(+0)» лезть в чек-лист против обычного человека.
    id: "core.sizeToHit",
    label: "Размер цели",
    when: { targetHasSize: true },
    effects: [{
      kind: "rollBonus",
      target: "attack",
      valueFrom: { targetSize: true, multiplier: 10 }
    }]
  },
  {
    // В Яблочко / Deadeye Shot (core.json, «Стрелок»): «Он уменьшает штраф на
    // стрелковые атаки за Избирательные атаки или Размер цели ниже 0 на 10».
    // Здесь — половина про Размер (штраф core.sizeToHit при Размере цели ≤ −1
    // ровно −10·|Размер|, так что +10 его только уменьшает, до нуля); половина
    // про Избирательные атаки — в окне атаки (sheets/attack-dialog.mjs, aimTargets).
    id: "core.deadeyeSize",
    label: "В Яблочко: штраф за малый Размер цели меньше на 10",
    when: { hasTalent: "Deadeye Shot", targetSizeMax: -1, weaponClass: ["pistol", "basic", "heavy", "launcher", "stationary", "thrown"] },
    effects: [{ kind: "rollBonus", target: "attack", value: 10 }]
  },
  {
    // Меткий Стрелок / Sharpshooter (core.json, «Стрелок», требует Deadeye
    // Shot): «…еще на 10». Второй шаг применим, только если после первого
    // штраф за Размер ещё не обнулён: цель Размера −2 и меньше (штраф ≥ 20).
    id: "core.sharpshooterSize",
    label: "Меткий Стрелок: штраф за малый Размер цели меньше ещё на 10",
    when: { hasTalent: "Sharpshooter", targetSizeMax: -2, weaponClass: ["pistol", "basic", "heavy", "launcher", "stationary", "thrown"] },
    effects: [{ kind: "rollBonus", target: "attack", value: 10 }]
  },
  {
    // Верный Удар / Sure Strike и Выверенный Удар / Precise Blow (core.json,
    // «Рукопашные», 3-8dc5): «Он уменьшает штраф на рукопашные атаки за
    // Избирательные атаки или Размер цели ниже 0 на 10» — тот же шаг, что у
    // В Яблочко / Меткого Стрелка, только для рукопашного оружия. Половина про
    // Избирательные атаки — окно атаки (selectiveAimReduction).
    id: "core.sureStrikeSize",
    label: "Верный Удар: штраф за малый Размер цели меньше на 10",
    when: { hasTalent: "Sure Strike", targetSizeMax: -1, attackMelee: true },
    effects: [{ kind: "rollBonus", target: "attack", value: 10 }]
  },
  {
    // Выверенный Удар требует Верный Удар: второй шаг применим, только если
    // после первого штраф за Размер ещё не обнулён (Размер цели −2 и меньше).
    id: "core.preciseBlowSize",
    label: "Выверенный Удар: штраф за малый Размер цели меньше ещё на 10",
    when: { hasTalent: "Precise Blow", targetSizeMax: -2, attackMelee: true },
    effects: [{ kind: "rollBonus", target: "attack", value: 10 }]
  },
  {
    // Момент Гладиатора (dbc-114, 14.11.2026): «+5 на все тесты WS, S и A за каждое очко Момента».
    // Очки — переменная «momentum» формулы (rules/mech-formula.mjs); у кого Момента нет, она 0.
    id: "gladiator.momentum",
    label: "Момент: +5 за очко к WS, S, A",
    when: { charIn: ["ws", "s", "ag"], momentumMin: 1 },
    effects: [{ kind: "rollBonus", target: "all", formula: "momentum*5", label: "Момент", auto: true }]
  },
  {
    // Бестелесный (dbc-114, 14.11.2026): «+30 на тесты Stealth» — пока персонаж на бестелесном плане.
    id: "plane.incorporealStealth",
    label: "Бестелесен: +30 Скрытность",
    when: { incorporeal: true },
    effects: [{ kind: "rollBonus", target: "skill:stealth", value: 30 }]
  },
  {
    // Та же таблица, обратный столбец: Размер даёт МИНУС к собственным тестам
    // Скрытности (крупнее — заметнее), знак противоположен столбцу попадания.
    id: "core.sizeStealth",
    label: "Размер (Скрытность)",
    when: { hasSize: true },
    effects: [{
      kind: "rollBonus",
      target: "skill:stealth",
      valueFrom: { selfSize: true, multiplier: -10 }
    }]
  },
  {
    // «Доступна папка талантов Псайкера/Псайканы» (item-picker.mjs::
    // talentGroupLock, wdbc-sauo) раньше читала Пси-Рейтинг актора напрямую —
    // не по расе (любая раса с Пси-Рейтингом отпирает обе папки одинаково),
    // поэтому правило общее, не расовое.
    id: "core.psyker",
    label: "Пси-Рейтинг",
    when: { psyRatingMin: 1 },
    effects: [{ kind: "grantFlag", target: "talents.psyker" }]
  },
  {
    // Avatar of Slaughter/Аватар Резни (Черта, элитный архетип Берсерк
    // Кхорна, wdbc-sk8s) — раньше жила своим отдельным источником
    // "avatarOfSlaughter" (rules/sources.mjs), хотя когда-то была
    // зарегистрирована совсем как "core" — статичное when, читающее метку
    // на самом акторе (rules/predicates.mjs::avatarOfSlaughterOnBerserker),
    // без cross-actor обхода. Перенесена сюда (wdbc-shr, находка 1): нет
    // причины заводить отдельный источник ради одного статического правила,
    // когда основная книга уже отдаёт такие через "core" оптом. Атаки
    // (ctx.kind==="attack") и «манёвры» (Состязания, combat/techniques.mjs,
    // область "contest": ctx.contest ставит окно Состязания) — Sahara 1-54b9.
    id: "avatarOfSlaughter.penalty",
    label: "Аватар Резни: атака на Берсерка",
    when: { avatarOfSlaughterOnBerserker: true },
    effects: [
      { kind: "rollBonus", target: "attack", value: -20, label: "Аватар Резни: атакует Берсерка" },
      { kind: "rollBonus", target: "contest", value: -20, label: "Аватар Резни: манёвр против Берсерка" }
    ]
  },
  {
    // Aether Cocoon / Эфирный Кокон (Пси-Стойкость, wdbc-nzzgn): «за каждую
    // действующую на него психосилу (Вливания, Изменения, Ауры, Призывы)
    // +2 на встречные тесты W против психосил (кроме непрямых), демонических
    // даров и атак Одержимостью». Число сил считает valueFrom.selfPsychicPowersActing.
    // Одержимость — область possession (apps/possession-attack.mjs). −2 к штрафу
    // Daemonic Presence — regions/auras.mjs::dreadReductionFor, +1 АР против
    // варп-оружия — combat/damage.mjs. Демонические дары ведёт стол.
    id: "psyResist.aetherCocoon",
    label: "Эфирный Кокон: +2 за каждую действующую психосилу",
    when: { hasTalent: "Aether Cocoon", charIn: ["wp"] },
    effects: [{ kind: "rollBonus", target: ["psychicDirect", "possession"], auto: true,
                valueFrom: { selfPsychicPowersActing: true, multiplier: 2 } }]
  },
  {
    // Orthoproxy / Ортопрокси: «+20 на тесты сопротивления контролю разума» — какая психосила контролирует
    // разум, книга не размечает, поэтому галочка на Сопротивлении по Воле. Допрос — запись Конструктора.
    id: "psyResist.orthoproxy.mind",
    label: "Ортопрокси: сила контролирует разум",
    when: { hasTalent: "Orthoproxy" },
    effects: [{ kind: "rollBonus", target: "psychicMind", value: 20, askOnly: true }]
  },
  {
    // Forsaken / Отверженный (Пси-Стойкость, wdbc-nzzgn), две половины.
    // 1) Сам носитель: −10 на Сопротивление силам демонических псайкеров
    //    (в ctx.targetActor Сопротивления лежит кастер) и на тест против Атаки
    //    Одержимостью (вселяются только демоны — гейт по цели не нужен).
    id: "psyResist.forsaken.resist",
    label: "Отверженный: −10 к Сопротивлению силам демонов",
    when: { hasTalent: "Forsaken", targetIsDaemon: true },
    effects: [{ kind: "rollBonus", target: "psychicPower", value: -10, auto: true }]
  },
  {
    id: "psyResist.forsaken.possession",
    label: "Отверженный: −10 против Атаки Одержимостью",
    when: { hasTalent: "Forsaken" },
    effects: [{ kind: "rollBonus", target: "possession", value: -10, auto: true }]
  },
  {
    // 2) Чужие псайкеры: −10 на манифестацию силы, нацеленной на Отверженного.
    //    «Действующих ТОЛЬКО на этого персонажа» (не по области) система не
    //    различает — поэтому галочка в окне, а не автомат.
    id: "psyResist.forsaken.cast",
    label: "Цель — Отверженный: −10 к тесту силы, действующей только на него",
    when: { targetHasTalent: "Forsaken" },
    effects: [{ kind: "rollBonus", target: "power", value: -10, askOnly: true }]
  },
  // Умелые Руки (Скват) — галочки тонкой работы с отбором по Черте, отдельным
  // файлом: library/squat.mjs.
  ...SQUAT_TRAIT_RULES
];
