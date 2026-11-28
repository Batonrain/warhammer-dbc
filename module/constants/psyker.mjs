// module/constants/psyker.mjs

// ── Природа Дара ────────────────────────────────────────────────────────────
// Параметры Природы Дара (Усиленный режим = push):
//   pushBonusType: "fixed" → pushBonus; "roll" → pushFormula (бонус к эPR)
//   pushPhenType:  "flat"  → pushPhenValue фикс. к броску Феноменов;
//                  "perPoint" → pushPhenValue × (бонусные пункты PR)
//   normalPhenMod: модификатор к броску Феноменов в Обычном режиме
//   isChaos: Хаосит (Варп-Шок не накладывает на него Порчу)
export const PSY_NATURES = {
  bound: {
    label: "Связанный",
    pushBonusType: "fixed", pushBonus: 3,
    pushPhenType: "flat", pushPhenValue: 10,
    normalPhenMod: 0,
    ignoresOwnPhenomena: false, isChaos: false
  },
  // Несвязанный/Демонический (книга стр. 289): «от +1 до +5» / «от +1 до +4» к
  // эPR — псайкер выбирает сам, как Древнее Мастерство (core-5 п.5).
  unbound: {
    label: "Несвязанный",
    pushBonusType: "choice", pushChoiceMax: 5,
    pushPhenType: "perPoint", pushPhenValue: 5,
    normalPhenMod: 10,
    ignoresOwnPhenomena: false, isChaos: false
  },
  daemonic: {
    label: "Демонический",
    pushBonusType: "choice", pushChoiceMax: 4,
    pushPhenType: "perPoint", pushPhenValue: 10,
    normalPhenMod: 10,
    ignoresOwnPhenomena: true, isChaos: true
  },
  // Природа Дара Аэльдари — используется автоматически для рас Аэльдари.
  // Усиленный режим: игрок выбирает бонус +1..+4 к эPR, ценой +15 к броску
  // Феноменов за каждый пункт (т.е. +15..+60).
  ancientMastery: {
    label: "Древнее Мастерство",
    pushBonusType: "choice", pushChoiceMax: 4,
    pushPhenType: "perPoint", pushPhenValue: 15,
    normalPhenMod: 0,
    ignoresOwnPhenomena: false, isChaos: false, isEldar: true
  }
};

// ── Режимы манифестации ─────────────────────────────────────────────────────
export const PSY_MODES = {
  safe: {
    label: "Безопасный",
    desc: "эPR = ½ mPR (окр. вверх). Феномены не вызываются.",
    phenomena: "never"
  },
  normal: {
    label: "Обычный",
    desc: "эPR = mPR. Феномен при любом дубле на успешном психотесте или натуральном 99.",
    phenomena: "double"
  },
  push: {
    label: "Усиленный",
    desc: "эPR = mPR + бонус (зависит от Природы Дара). Феномен вызывается всегда.",
    phenomena: "always"
  }
};

// ── Типы психосил ───────────────────────────────────────────────────────────
export const PSY_POWER_TYPES = {
  attack:       "Атака",
  aura:         "Аура",
  infusion:     "Вливание",
  duration:     "Длительная (X)",
  change:       "Изменение (X)",
  touch:        "Касание",
  indirect:     "Непрямое",
  summon:       "Призыв",
  psychicBlade: "Психический Клинок",
  psychicShoot: "Психострельба",
  concentration:"Концентрация",
  cycle:        "Цикл",
  other:        "Прочее"
};

// ── Действия ────────────────────────────────────────────────────────────────
export const PSY_ACTIONS = {
  free:     "Свободное",
  reaction: "Реакция",
  half:     "Полудействие",
  full:     "Полное действие",
  extended: "Длительное"
};

// ── Пути Силы ───────────────────────────────────────────────────────────────
// testMod — мод. к психотесту; ePR — прибавка к эПР; phenMod — мод. к броску
// Феноменов. note — текст для тех Путей, что не автоматизируются полностью.
// talent — Путь открывает Талант с этим именем (Blasphemous Incantation,
// Meditation, Corpus Conversion, Sacrifice: «Псайкер может использовать Путь
// Силы …»). Без Таланта Пути нет в выпадающем списке окна манифестации
// (sheets/tabs/psychic.mjs::pathAvailable) — тот же приём, что `flag` у Рун
// Сигиллитов ниже.
export const PSY_PATHS = {
  "":            { label: "— Без Пути —",          req: "",                                          testMod: 0,  ePR: 0, phenMod: 0,  note: "" },
  psychofocus:   { label: "Психофокус",            req: "психофокус в руке/контакте с кожей",         testMod: 0,  ePR: 0, phenMod: 0,  focusTest: true, note: "Свободное действие, тест W+0 (1/ход, в свой Ход): Успех +10, Крит. успех +15, Крит. провал −10 к этому психотесту. Качество привязанного на листе предмета-фокуса: Good.Q — +5 к бонусу на силах резонирующей Дисциплины; Best.Q — то же и крит. провал не штрафует." },
  incantation:   { label: "Инкантация",            req: "Талант Blasphemous Incantation",             testMod: 0,  ePR: 1, phenMod: 20, talent: "Blasphemous Incantation", note: "Полудействие→полное действие при манифестации." },
  meditation:    { label: "Медитация",             req: "Талант Meditation",                          testMod: 0,  ePR: 3, phenMod: 0,  talent: "Meditation", note: "Требует концентрации; развеивается при Оглушении." },
  // Книга стр. 291: «после успешного психотеста … +T.b дополнительных Успехов … и 1d10 урона в T»;
  // Астартес, демоны и Одержимые не способны (core-5 п.3). Выбор Пути в окне = «беру, если успех».
  corpus:        { label: "Телесная Конверсия",     req: "Талант Corpus Conversion",                   testMod: 0,  ePR: 0, phenMod: 0,  corpusConversion: true, talent: "Corpus Conversion", note: "Только при успехе: +T.b Успехов, 1d10 урона в T. Провал ничего не стоит. Не для Астартес, демонов и Одержимых." },
  sacrifice:     { label: "Жертва",                req: "Талант Sacrifice",                           testMod: 0,  ePR: 0, phenMod: 0,  talent: "Sacrifice", note: "Подготовка 1d5 мин, тест Forbidden Lore (Warp)+0 (окно предложит); +1 эPR за нечётный Успех, потолок по Навыку; один каст. Феномен вне Усиленного — пеплом тело жертвы." },
  unholy:        { label: "Нечестивые Символы",     req: "Scholastic Lore (Occult) +0",                testMod: -10, ePR: 0, phenMod: 0, note: "Символы на союзнике/объекте; −10 к психотесту (на объекте — −20, вручную). Манифестация через символы — 3 полных Хода." },
  familiar:      { label: "Псайбер-Фамильяр",       req: "связанный псайбер-фамильяр",                 testMod: 0,  ePR: 0, phenMod: 0,  note: "Дальность считается от фамильяра." },
  personal:      { label: "Личный Фокус",           req: "Scholastic Lore (Occult) +10",               testMod: 0,  ePR: 0, phenMod: 0,  note: "Носитель фокуса — союзник: поддержание на нём без предела дальности (выход из дальности силу не снимает), «касание» — на расстоянии; нужна связь (вокс/телепатия). С Нечестивыми Символами — без их предела дальности." },
  choir:         { label: "Психический Хор",        req: "Forbidden Lore (Warp) +0",                   testMod: 0,  ePR: 0, phenMod: 0,  note: "Хористы — выцеленные (T) псайкеры в радиусе W.b м: +1 бPR за каждого, потолок P.b + уровни Forbidden Lore (Warp); Хористы не манифестируют, пока связаны. Каст без Хора разрывает связь." },
  runeFate:      { label: "Руна Судьбы",            req: "Руна Судьбы касается кожи (при бPR 6+ — привязана к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Нельзя силы из Божественных Дисциплин и силы, манифестируемые броском на Порчу. Снижает цену действия манифестации/поддержания на 1 ступень (Полное→Полудействие→Свободное). Снижение до Свободного — только для первой психосилы в раунде." },
  runeBattle:    { label: "Руна Битвы",             req: "Руна Битвы касается кожи (при бPR 6+ — привязана к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Нельзя силы из Божественных Дисциплин и силы, манифестируемые броском на Порчу. Манифестирует вторую психосилу той же стоимостью действия (две одинаковые или разные); поддерживаемые поддерживаются как одна (берётся наименьшее значение) и развеиваются вместе." },
  // Руны Сигиллитов (wdbc-fsl9, DoomBC — Психокеры-Жабы, стр. 101-102).
  //
  // `flag` — единственный Путь в списке, который ПОКАЗЫВАЕТСЯ не всем: без
  // Черты «Магия Сигиллитов» его нет в выпадающем списке вовсе (sheets/tabs/
  // psychic.mjs). Остальные Пути поля не несут и ведут себя как прежде —
  // псайкер без этой Черты не видит в окне манифестации ни одного изменения.
  //
  // `focusTest` — книжное «считается Best.Q Психофокусом на все дисциплины»:
  // это ровно тот же свободный тест W+0, что у Пути «Психофокус». Качество
  // привязанного предмета-фокуса (rules/psy-focus.mjs) читается и здесь, а
  // `focusQuality: "best"` + `focusAllDisciplines` дают самому Пути Best.Q на
  // все Дисциплины без предмета: +5 к бонусу и крит. провал не штрафует
  // (rules/psy-focus.mjs::focusQualityEffect, третий аргумент).
  //
  // `runeCost` — метка «этот Путь платит Рунами» (rules/sigillite-runes.mjs).
  //
  // `subPaths` (wdbc-qd6w) — единственный Путь в реестре, где книга прямо разрешает
  // СКЛАДЫВАТЬ механики нескольких других Путей одновременно, а не выбирать
  // один взаимоисключающе (обычное поведение всех прочих записей этого
  // реестра): «может использовать механику ВСЕХ следующих путей ОДНОВРЕМЕННО
  // (необязательно все сразу, псайкер может определять желаемые)» (стр.
  // 101-102). Ключи — записи ЭТОГО ЖЕ реестра (incantation/meditation/
  // unholy): их ePR/testMod/phenMod читаются напрямую через subPathTotals
  // ниже, вместо второй копии тех же чисел на записи sigillite.
  sigillite:     { label: "Руны Сигиллитов",       req: "Черта Sigillite Magic / Магия Сигиллитов", testMod: 0, ePR: 0, phenMod: 0,
                   flag: "psychicPath.sigillites.runeMagic",
                   runeMode: true, phenOnly99: true, focusTest: true, focusQuality: "best", focusAllDisciplines: true, runeCost: true,
                   subPaths: ["incantation", "meditation", "unholy"],
                   note: "Только Безопасный/Обычный режим; Феномен лишь на 99. Психофокус (W+0) считается Best.Q на все Дисциплины: +5 к полученному бонусу, крит. провал не штрафует. Цена — бPR психосилы × 2 Руны, считается и списывается сама. Отметьте любую комбинацию флажков ниже (Инкантация/Медитация/Нечестивые Символы) — они складываются кумулятивно, а не выбираются взаимоисключающе. Инкантация также поднимает действие манифестации на ступень (полудействие→полное) — в бою ОД списываются по поднятой цене. НЕ автоматизировано и остаётся на столе: −30 всем попыткам обнаружить манифестацию, доп. −30 при варп-прорыве, доступ к Тауматургии." }
};

/**
 * Суммарный вклад отмеченных суб-механик Пути `pathKey` (сейчас — только
 * «Руны Сигиллитов», см. `subPaths` выше). Каждый ключ в `selectedKeys` —
 * запись ЭТОГО ЖЕ реестра PSY_PATHS; неизвестный ключ или ключ, не входящий
 * в `subPaths` этого Пути, тихо игнорируется (защита от рассинхрона разметки
 * окна с данными, а не жалоба в консоль — это не `when`-предикат книги, а
 * список чекбоксов одного конкретного диалога).
 *
 * Числа НЕ копируются — читаются напрямую из тех же записей PSY_PATHS,
 * которыми пользуется одиночный выбор Пути, поэтому правка книжных чисел
 * Инкантации/Медитации/Нечестивых Символов в одном месте меняет и обычный
 * выбор, и комбинацию Сигиллита разом.
 *
 * @param {string} pathKey
 * @param {string[]} [selectedKeys]
 * @returns {{ePR:number, testMod:number, phenMod:number, labels:string[]}}
 */
export function subPathTotals(pathKey, selectedKeys) {
  const allowed = new Set(PSY_PATHS[pathKey]?.subPaths || []);
  let ePR = 0, testMod = 0, phenMod = 0;
  const labels = [];
  for (const key of (Array.isArray(selectedKeys) ? selectedKeys : [])) {
    if (!allowed.has(key)) continue;
    const sub = PSY_PATHS[key];
    if (!sub) continue;
    ePR     += sub.ePR || 0;
    testMod += sub.testMod || 0;
    phenMod += sub.phenMod || 0;
    labels.push(sub.label);
  }
  return { ePR, testMod, phenMod, labels };
}

/**
 * Ступень действия манифестации после Пути Силы: Инкантация (сама или отмеченным
 * подпутём Рун Сигиллитов) — Полудействие→Полное; Руна Судьбы — на ступень ниже
 * (Полное→Полудействие→Свободное), до Свободного только первой психосилой Раунда.
 * Длительное, Реакцию и Свободное Пути не двигают — книга называет только эти ступени.
 *
 * @param {string} action  поле `system.action` силы (пусто — Полудействие)
 * @param {string} [pathKey]
 * @param {string[]} [subKeys]  отмеченные подпути (как у subPathTotals)
 * @param {{firstInRound?:boolean}} [opts]
 * @returns {string} ключ PSY_ACTIONS
 */
export function pathManifestAction(action, pathKey = "", subKeys = [], { firstInRound = true } = {}) {
  const a = action || "half";
  const incantation = pathKey === "incantation"
    || (!!PSY_PATHS[pathKey]?.subPaths?.includes("incantation") && Array.isArray(subKeys) && subKeys.includes("incantation"));
  if (incantation) return a === "free" ? "half" : a === "half" ? "full" : a;
  if (pathKey === "runeFate") return a === "full" ? "half" : (a === "half" && firstInRound) ? "free" : a;
  return a;
}
