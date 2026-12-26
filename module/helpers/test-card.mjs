// module/helpers/test-card.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Общий сборщик карточки теста в чат (wdbc-kuun).
//
//  До него карточки собирались вручную в 92 файлах: 237 вызовов
//  ChatMessage.create и 232 самодельных блока <div class="wh-roll-result">. В
//  каждом заново повторялись шапка с иконкой, строка Порога, строка броска,
//  строка исхода, примечание о перебросе и обёртка applyRollMode. Следствия
//  были ровно три:
//
//   • вид карточек разъезжался между подсистемами — разный порядок строк и
//     разные подписи одного и того же;
//   • любое улучшение (кнопка, подсветка крита, показ источника модификатора)
//     нужно было вносить 232 раза, поэтому не вносилось;
//   • HTML внутри JS не покрыт ни линтером разметки, ни тестами.
//
//  Почему функция, а не .hbs-шаблон (задача предлагала шаблон). Претензия
//  «HTML не покрыт проверками» решается и так: разметка съехала в ОДНО место,
//  и это место проверяется тестом без запуска Foundry. Шаблон Handlebars
//  потребовал бы асинхронного renderTemplate на каждом из 92 мест и научить
//  заглушку Foundry компилировать шаблоны — иначе разом краснеют все тесты,
//  читающие текст карточки. Разметка при этом всё равно осталась бы одна.
//  Переезд в .hbs остаётся возможным следующим шагом: он затронет один файл.
//
//  Строитель (testCardHtml) — чистая функция: ни ChatMessage, ни game, ни
//  бросков. Публикация (postTestCard) отделена от него ровно поэтому.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "./utils.mjs";

/** Знак перед числом: «+10», «−10», пустая строка у нуля. */
const sgn = v => (v > 0 ? `+${v}` : (v < 0 ? `${v}` : ""));

/**
 * Строка Порога: «Ag: 35 (😓 Усталость −10, стойка +10) → Порог: 35».
 *
 * `parts` — уже готовые подписи слагаемых (их отдаёт collectTestMods в
 * rules/roll-mods.mjs). Пустой список означает «Порог равен базе», и скобок
 * тогда нет вовсе: пустые скобки в карточке выглядят как потерянные данные.
 */
export function thresholdLine({ prefix = "", label = "Порог", base = null, parts = [], threshold }) {
  const shown = (parts ?? []).filter(Boolean);
  const lead = prefix ? `${esc(prefix)} | ` : "";
  const head = base == null ? "" : `${lead}${esc(label)}: <b>${base}</b>`;
  const mods = shown.length ? ` (${shown.map(esc).join(", ")})` : "";
  const arrow = base == null ? "" : " → ";
  return `<div class="roll-threshold">${head}${mods}${arrow}Порог: <b>${threshold}</b></div>`;
}

/**
 * «Статлиния» — строка из ячеек «подпись/значение», которой карточка атаки
 * заменяет строку Порога: Бросок, Режим, Порог стоят в ряд, а не столбиком.
 *
 * Заведена не ради атаки одной: любой карточке, где Порог и бросок читаются
 * вместе, эта форма подходит лучше двух отдельных строк.
 *
 * `title` — всплывающая подсказка ячейки (используется rollStatLine для
 * разбивки базы и модификаторов Порога, чтобы не раздувать саму плашку).
 *
 * @param {Array<{label: string, value: string|number, note?: string, title?: string}>} stats
 */
export function statLine(stats = []) {
  const cells = (stats ?? []).filter(Boolean).map(st => {
    const title = st.title ? ` title="${esc(st.title)}"` : "";
    return `<span class="roll-stat"${title}><label>${esc(st.label)}</label><b>${st.value}</b>${st.note ?? ""}</span>`;
  }).join("");
  return cells ? `<div class="roll-statline">${cells}</div>` : "";
}

/**
 * Плашка результата теста — общая форма для ВСЕХ тестов, не только боевых
 * (wdbc-fyvv): один ряд ячеек Бросок / Режим / Порог. До этого треть карточек
 * (боевые, см. statLine выше) уже была такой, а остальные писали Порог
 * текстовой строкой (thresholdLine) и Бросок — отдельной строкой под ней;
 * вид и порядок расходились от подсистемы к подсистеме.
 *
 * `label` — то же, что раньше подписывало текстовую строку Порога
 * (характеристика или навык теста: «Ag», «WS», «Command(F)»…) — здесь это
 * подпись ячейки Режим. Разбивка базы и модификаторов (раньше стояла текстом
 * рядом с Порогом: «Ag: 35 (Усталость −10, стойка +10)») переезжает во
 * всплывающую подсказку ячейки Порога — за столом важно итоговое число,
 * не то, из чего оно сложилось.
 *
 * @param {object} o
 * @param {string} [o.prefix]    доп. контекст перед label в подсказке («Цель: Имя»)
 * @param {string} [o.label]     характеристика/навык — подпись ячейки Режим;
 *   без неё ячейка Режим не рисуется (тесты без label — фиксированные, без
 *   слагаемых, см. thresholdLine({ threshold }))
 * @param {?number} [o.base]     базовое значение до модификаторов
 * @param {string[]} [o.parts]   уже готовые подписи слагаемых
 * @param {?number} [o.threshold] итоговый Порог; null — ячейки Порога нет
 *   (переброс без исходного теста под рукой, только новое число)
 * @param {?number} [o.rv]       выпавшее число; null — ячейки Броска нет
 * @param {string} [o.rerollNote] подпись переброса ПРЯМО В ячейке Броска
 *   (инлайновая, как у карточки атаки) — блочный текст о переброске
 *   (`<div class="roll-defense-note">…</div>`) в статлинию не переезжает и
 *   остаётся отдельным блоком карточки, как раньше
 */
export function rollStatLine({ prefix = "", label = "", base = null, parts = [], threshold = null, rv = null, rerollNote = "" }) {
  const shown = (parts ?? []).filter(Boolean);
  const lead = prefix ? `${prefix} | ` : "";
  const breakdown = base == null
    ? ""
    : `${lead}${label ? `${label}: ` : ""}${base}${shown.length ? ` (${shown.join(", ")})` : ""}`;
  return statLine([
    rv == null ? null : { label: "Бросок", value: rv, note: rerollNote },
    label ? { label: "Режим", value: esc(label) } : null,
    threshold == null ? null : { label: "Порог", value: threshold, title: breakdown }
  ]);
}

/**
 * Разметка карточки теста. Порядок строк — тот, что сложился в боевых
 * карточках и стал общим: шапка, Порог, свои строки, бросок, переброс, крит,
 * исход, свои блоки.
 *
 * @param {object}   o
 * @param {string}   [o.prelude]    блок ПЕРЕД шапкой: у приёмов Борьбы и карточек
 *   урона там стоит предисловие («Приём: Замахнуться», чип Орды), и без него
 *   их пришлось бы оставить со своей разметкой
 * @param {string}   o.icon         готовая разметка иконки (constants/roll-icons.mjs)
 * @param {string}   o.title        заголовок; имя актора дописывается сюда же вызывающим
 * @param {string}   [o.actorUuid]  для кнопок карточки, читающих владельца
 * @param {string}   [o.classes]    доп. классы корня рядом с `wh-roll-result`:
 *   у части подсистем за них цеплялась своя вёрстка (`sq-chat` у Отряда,
 *   `wh-daemon-card` у Демона), и без них карточка теряет вид
 * @param {string[]} [o.head]       блоки сразу под шапкой, ДО Порога: у карточки
 *   атаки там стоят Особые Свойства, Качество и «Хват и приёмы»
 * @param {string}   [o.threshold]  готовая строка Порога (см. thresholdLine) или
 *   статлиния (см. statLine) — они занимают одно место
 * @param {string[]} [o.lines]      свои строки между Порогом и броском
 * @param {number}   [o.rv]         выпавшее число; null — карточка без броска
 * @param {string}   [o.dice]       отрендеренные кубики Foundry
 * @param {string}   [o.rerollNote] примечание о перебросе
 * @param {string}   [o.critLine]   строка Критического Успеха/Провала
 * @param {string}   o.outcome      разметка исхода
 * @param {string[]} [o.sections]   свои блоки после исхода (кнопки, таблицы)
 */
export function testCardHtml({
  prelude = "", icon = "", title = "", actorUuid = "", classes = "", head = [], threshold = "", lines = [],
  rv = null, dice = "", rerollNote = "", critLine = "", outcome = "", sections = []
} = {}) {
  const parts = [
    prelude,
    // Пустая шапка не рисуется: карточка без заголовка (предисловие уже всё
    // сказало) иначе получала бы пустую полосу сверху.
    (icon || title) ? `<div class="roll-header">${icon}${title}</div>` : "",
    ...(head ?? []).filter(Boolean),
    threshold,
    ...(lines ?? []).filter(Boolean),
    rv == null ? "" : `<div class="roll-dice">Бросок: <b>${rv}</b></div>`,
    dice, rerollNote, critLine,
    outcome ? `<div class="roll-outcome">${outcome}</div>` : "",
    ...(sections ?? []).filter(Boolean)
  ].filter(Boolean);
  const uuid = actorUuid ? ` data-actor-uuid="${actorUuid}"` : "";
  const cls = ["wh-roll-result", ...String(classes).split(/\s+/).filter(Boolean)].join(" ");
  return `<div class="${cls}"${uuid}>${parts.join("")}</div>`;
}

/** Успех/провал одной строкой — тот же вид во всех подсистемах. */
export function outcomeHtml(success, text) {
  return `<span class="roll-${success ? "success" : "failure"}">${text}</span>`;
}

/**
 * Отправить карточку теста в чат. Режим броска (`core.rollMode`) читается
 * здесь, а не на каждом месте вызова: раньше эта строчка повторялась 237 раз
 * и в паре мест отличалась.
 *
 * `speaker` и `whisper` нужны карточкам, которые говорит не персонаж
 * (системные уведомления от «Системы») или которые видны не всем. Карточка с
 * `whisper` уходит МИМО режима броска — почему, см. комментарий в теле; то же
 * делает явный `ignoreRollMode` для карточек, которые вовсе не бросок.
 *
 * @returns {Promise<ChatMessage>}
 */
export async function postTestCard(actor, card, {
  rolls = [], sound = true, flags = null, speaker = null, whisper = null, ignoreRollMode = false, blind = false
} = {}) {
  const content = typeof card === "string" ? card : testCardHtml(card);
  const data = {
    // speaker переопределяется для карточек, которые говорит не персонаж:
    // системные уведомления идут от «Системы» (alias), и getSpeaker с
    // отсутствующим актором подставил бы туда текущего пользователя.
    speaker: speaker ?? ChatMessage.getSpeaker({ actor }),
    ...(whisper ? { whisper } : {}),
    // blind: автор шёпота иначе видит его содержимое (тайный бросок ГМа, Расплавление).
    ...(blind ? { blind: true } : {}),
    content,
    ...(rolls.length ? { rolls } : {}),
    ...(sound ? { sound: CONFIG.sounds.dice } : {}),
    // Флаги карточки (кнопки читают из них свой контекст — переброс Страха,
    // «Вера в прошлое»). Кладутся ДО applyRollMode: тот меняет только
    // видимость сообщения и флаги не трогает.
    ...(flags ? { flags } : {})
  };
  // Адресная карточка НЕ проходит через applyRollMode. Тот при публичном
  // режиме броска ОБНУЛЯЕТ список адресатов (Foundry, ChatMessage.applyMode:
  // `if (mode === "public") whisper.length = 0;`) — и приватная записка ГМу
  // ушла бы всему столу. Режим броска здесь и не нужен: карточка уже
  // адресная, скрывать её вторично не от кого.
  //
  // Заглушка Foundry в тестах делает applyRollMode тождественной, поэтому
  // проверка «whisper дошёл» была бы зелёной и при ошибке. Тест ниже
  // проверяет не результат, а то, что applyRollMode вообще не звался.
  // ignoreRollMode — для карточек, которые НЕ бросок: выданное игроку
  // имущество, выпавшие оружию свойства, расклад Таро. Режим броска скрывает
  // БРОСКИ; спрятать от игрока то, что он получил, — не то же самое, и
  // молча сделать это, «унифицируя», было бы хуже разнобоя.
  if (whisper || ignoreRollMode) return ChatMessage.create(data);
  return ChatMessage.create(ChatMessage.applyRollMode(data, game.settings.get("core", "rollMode")));
}

/**
 * Данные сообщения с бросками под текущий режим броска (`core.rollMode`) — для
 * карточек, собранных не через postTestCard (решение Сергея 25.12: тайный режим
 * обязан скрывать и их). Адресные (whisper) сюда не передавать — см. postTestCard.
 * Без настроек (лёгкие заглушки тестов) данные возвращаются как есть.
 */
export function rollModeData(data) {
  // v14: режим в core.messageMode; core.rollMode без сохранённого значения — null
  // (QA 25.12: «слепой бросок» игрока уходил всем). До v14 — прежний rollMode.
  const get = key => { try { return globalThis.game?.settings?.get?.("core", key); } catch { return null; } };
  const CM = globalThis.ChatMessage;
  const messageMode = typeof CM?.applyMode === "function" ? get("messageMode") : null;
  if (messageMode) return CM.applyMode(data, messageMode);
  const mode = get("rollMode");
  return mode && typeof CM?.applyRollMode === "function" ? CM.applyRollMode(data, mode) : data;
}

export { sgn as modSign };
