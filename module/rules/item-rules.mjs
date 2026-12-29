// module/rules/item-rules.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПРАВИЛА ОТ ПРЕДМЕТОВ — мост между Конструктором и конвейером теста.
//
//  Конструктор (module/apps/mechanics.mjs) умеет две вещи: применить запись
//  один раз при получении предмета и повесить ActiveEffect. Ни то, ни другое не
//  годится для правил, которые живут В МОМЕНТ БРОСКА: «раз в Раунд перебросить
//  любой тест A» нельзя ни применить заранее, ни выразить числом в эффекте.
//
//  Такие записи и превращаются здесь в правила формата docs/rules-format.md —
//  те же, что пишет библиотека правил (module/rules/library/). Дальше их
//  просеивает по `when` тот же отбор и показывает тот же диалог: конвейеру
//  всё равно, пришло правило из книги или с предмета игрока.
//
//  Активность источника спрашивается снаружи (аргумент `isActive`), а не здесь:
//  её знает module/apps/effects.mjs, а этот файл обязан считаться без Foundry.
//  Благодаря ей выключенный Локус Герольда правил не даёт — тот же рубильник,
//  что гасит его эффекты и выдачи.
//
//  Виды записи, которые сюда доехали:
//    reroll  — «Переброс»: rerollScope, rerollChar / skillKey,
//              rerollMode (keepBest|keepWorst), label.
//    testMod — «Модификатор теста»: modScope, modValueMode (flat|formula|
//              charBonus|halvePenalty), value / modCharBonus, label. formula
//              (wdbc-1rno) — mech-formula.mjs нотация, считается заново на
//              каждый бросок от ctx.actor. charBonus нужен там, где числа
//              в данных быть не может: «+Inf герольда» у каждого своё.
//              modAuto — применяется сам, а не галочкой (Poor.Q-штрафы).
//    failDegMod — «Доп. Провалы при провале» (wdbc-1rno): modScope, value,
//              label. Считается ПОСЛЕ броска (kind-outcome.mjs), а не в
//              галочках диалога — суммируется безусловно, только если тест
//              уже провален.
//    script (только с scriptTrigger заполненным, wdbc-1rno) — modScope,
//              scriptTrigger (critSuccess|critFailure), itemId/entryId
//              (адрес самой записи, не код). Пустой scriptTrigger правила
//              не даёт вовсе — запись остаётся только ручной кнопкой
//              «▶ Запустить» на листе предмета.
//    capability — «Возможность»: capabilityKey, label. Именованная способность,
//              которую читает hasRuleFlag() (module/rules/flags.mjs). Ею
//              выражается всё, что не число и не переброс: снятие штрафа,
//              подмена характеристики, авто-успех, бонусное действие, база
//              приёма, аура, деление Ужасов, игнор шаблонов Linger. Имя —
//              договор между записью и тем местом кода, что её читает; список
//              занятых имён держится в module/constants/capabilities.mjs.
//              Второй режим той же записи (wdbc-zk69, capabilityMode:"aptOverride"):
//              capabilityAptScope ("skill"|"talent"|"characteristic") +
//              capabilityAptMatch + capabilityAptAlign ("ally"|"enemy") —
//              Навык/Талант/Характеристика всегда Дружественный/Враждебный
//              независимо от Покровительства, читает
//              module/rules/aptitude-overrides.mjs.
//    condition (только режим "mitigate", wdbc-tl0f) — «Смягчение» Состояния:
//              condKey + condMitigate ("ignore" — штрафа нет вовсе, "half" —
//              половина). Три остальных режима той же записи сюда не едут:
//              apply/remove разовые (applyMechEntry), immunity читает
//              rules/condition-guards.mjs в момент наложения.
//    charRecovery (wdbc-x1nz.2.83) — «Восстановление урона в Характеристики»:
//              crTargets (массив ключей, "all" — все разом), crMode
//              ("block"|"period"), crHours. Область — та же нотация "t" /
//              "t,s" / "all", что читает rules/char-loss.mjs::
//              actorRecoveryPolicy(), никакого своего перевода не нужно —
//              собранные ключи склеиваются запятой. Живой запрос: правило
//              собирается заново на каждый часовой шаг восстановления, а не
//              пишется на актора при получении предмета.
//    script  — «Код» с ценой ИЛИ частотой (wdbc-suwp): не эффект для теста,
//              а координаты (itemId/groupId/entryId) для панели актора
//              «ВОЗМОЖНОСТИ СЕЙЧАС» — там kind:"capability" (кнопка
//              «Потратить») и kind:"script" (кнопка «▶ Запустить»,
//              module/apps/mechanics.mjs::runMechScriptEntry) стоят рядом.
//              Записи без цены/частоты сюда не едут — их кнопка и так видна
//              на листе своего предмета, панель актора не про них.
//  Области у обоих общие (scopeTarget) и совпадают с `target` из
//  docs/rules-format.md: одна область обязана значить одно и то же везде.
//  Остальные виды из Локусов (подмена характеристики, снятие штрафа, авто-успех,
//  бонусное действие, база приёма) поедут сюда же — см. биду wdbc-h5f.
// ════════════════════════════════════════════════════════════════════════════

import { isKnownCapability } from "../constants/capabilities.mjs";
import { entryWhenOk } from "./mech-when.mjs";
import { gearQualityRollMod } from "../constants/quality.mjs";
import { onceLimitKey } from "./once-limit.mjs";
import { RAGE_NO_BS_PENALTY, RAGE_BS_RULE_ID } from "./rage.mjs";
import { conditionRulesFor, ALT_SENSES_CAPABILITIES } from "./library/conditions.mjs";
// Лист-модуль (только константы календаря): круга импортов не замыкает (wdbc-795h).
import { addictionRecords, readWithdrawalEntries } from "./drug-withdrawal.mjs";

/**
 * Возможности, которые по книге сами снимают книжное правило (вытеснением,
 * `overrides`): Sonar Sense/Unnatural Senses, выданные Конструктором, гасят
 * «все штрафы Ослепления» (wdbc-x1nz.2.89, «Раны и Урон», «Статусы») — ровно
 * как одноимённая Черта по имени (conditions.blinded.altSenses). Изнутри
 * `when` Возможность не спросить (рекурсия отбора), поэтому вытесняет
 * носитель самой Возможности.
 *
 * Таблица собирается при первом обращении, а не при загрузке модуля: rage.mjs через
 * predicates.mjs замыкает круг импортов на этот файл, и если первым загружен rage.mjs,
 * его константы здесь ещё не готовы — ключ получался «undefined», и Модуль Агрессии
 * Best.Q переставал снимать штраф BS (красный aggression-module.test.mjs, 01.12.2026).
 */
let _capabilityOverrides = null;
function capabilityOverrides() {
  return _capabilityOverrides ??= {
    ...Object.fromEntries(
      ALT_SENSES_CAPABILITIES.map(key => [key, ["conditions.blinded", "conditions.blinded.blindFighting"]])),
    // Модуль Агрессии Best.Q: «убирает штраф к BS в Ярости» — гасит только
    // BS-строку Ярости; штрафы к I и F (последний снимает Cold Fury) остаются.
    [RAGE_NO_BS_PENALTY]: [RAGE_BS_RULE_ID]
  };
}

const SYSTEM = "warhammer-dbc";

/** Механика предмета — и у живого документа, и у сырых данных пака. */
const mechanicsOf = (item) => {
  const raw = item?.flags?.[SYSTEM]?.mechanics;
  return Array.isArray(raw) ? raw : [];
};

/**
 * Область эффекта из полей записи. Пустая обязательная часть — не «ноль», а
 * ошибка автора: правило без области сработало бы на каждом броске в игре.
 *
 * @returns {?string} null, если запись заполнена не до конца
 */
function scopeTarget(rawScope, entry, ruleId, what) {
  const scope = String(rawScope || "all");
  // shield — тесты на щиты (Локус Преломления), opposed — общие встречные
  // тесты (вторая половина Локуса Цепей и перебросы, навязанные цели).
  // morale — тесты Морали по книге (Страх/Шок/Паника от Горения/Подавление/
  // встречные Запугивание и Пытки, core.json «Мораль и Потеря
  // Командования»), см. resolve-test.mjs::effectAppliesTo — wdbc-zepq, Lord
  // of the Exodites. suppression — только тест на Подавление (Стальные Нервы,
  // Sahara 3-scope), уже «morale», но без Страха/Шока/Паники. climbing — только тесты Карабканья
  // (module/combat/movement-actions.mjs::showClimbDialog), отдельно от
  // «skill:athletics», чтобы не задваиваться с тестами Борьбы, тоже идущими
  // по Athletics(S) (wdbc-egll). vsExorcism — УЖЕ узнан вид теста, не общий
  // "opposed": Локус Цепей (wdbc-smc) даёт бонус конкретно на встречный тест
  // демона против Экзорцизма/Чистой Демонологии (daemon-sheet.mjs::
  // _rollVsExorcism, kind:"vsExorcism") — обычный "opposed" сработал бы на
  // ЛЮБОМ встречном тесте, что книга не говорит.
  // terrain — тест Трудного Ландшафта (Бег/Натиск через зону,
  // combat/movement-terrain.mjs, ctx.terrain): Barefoot / Босоногий Ратлинга —
  // «+20 и переброс», Cloven One / Копытный Зверолюда — «+20». Не «char:ag»:
  // тот ловил бы любой тест Ловкости. evasion — тест Избегания (Уклонение или
  // Парирование), в т.ч. кнопкой защиты на карточке атаки (rules/defence-reroll.mjs).
  // ritual — тест ритуала (apps/ritual-cast.mjs, ctx.ritual): Раздирающий Комплект, Кастрианская Душеклеть (инструменты, core стр. 261).
  if (["all", "attack", "initiative", "social", "instability", "shield", "opposed", "morale", "suppression", "climbing", "terrain", "vsExorcism", "noosphere", "coilCharge", "psychicPower", "psychicMind", "psychicDirect", "psychicDetect", "possession", "interrogation", "requisition", "evasion", "poison", "disease", "ritual",
    // Импланты 05.12: жара/холод окружения, тест Регенерации, удержать оружие (resolve-test.mjs).
    "heat", "cold", "regeneration", "disarmResist"].includes(scope)) return scope;
  // weapon:unarmed — атаки безоружные/естественным оружием (resolve-test.mjs::attackScopeApplies, ctx.unarmed).
  if (scope === "weapon:unarmed") return scope;
  // «тест характеристики» — и все навыки на ней (правило Сергея 08.12.2026):
  // basedon:, а не голый char: (тот ловит только тест самой характеристики).
  if (scope === "char") {
    const key = String(entry.rerollChar || "").trim();
    if (key) return `basedon:${key.toLowerCase()}`;
  }
  if (scope === "skill") {
    const key = String(entry.skillKey || "").trim();
    if (key) return `skill:${key.toLowerCase()}`;
  }
  // power — манифестация психосилы (wdbc-4bxa): в отличие от char/skill, само
  // «power» без имени УЖЕ осмысленная область («+10 к любой манифестации») —
  // resolve-test.mjs::powerScopeApplies читает её как есть. Имя (если задано)
  // сужает до конкретной силы, тем же нечётким сравнением, что itemHasName
  // у Талантов/Черт (обе половины двуязычного имени, без специализации).
  if (scope === "power") {
    const key = String(entry.powerName || "").trim();
    return key ? `power:${key}` : "power";
  }
  console.error(`Warhammer DBC | запись «${what}» (${ruleId}): не заполнена область «${scope}»`);
  return null;
}

/**
 * Половина штрафа — той же арифметикой, что галочка «ополовинить штраф» в
 * диалоге броска (combat/attack-threshold.mjs): модуль уменьшается, знак
 * сохраняется, дробь отбрасывается. −20 → −10, −15 → −7, +20 → +10.
 */
const halve = (n) => (n < 0 ? -Math.floor(Math.abs(n) / 2) : Math.floor(n / 2));

/** Ополовиненная копия эффектов книжного правила Состояния. */
function halvedEffects(effects, ruleId) {
  return (effects ?? []).map(fx => {
    // Значение из источника (уровень Состояния и т.п., wdbc-x1nz.2.92) —
    // числа здесь нет, ополовинивает сам расчёт теста по пометке halved
    // (rules/resolve-test.mjs::effectValue), тем же округлением к нулю.
    if (fx.valueFrom && typeof fx.value !== "number") return { ...fx, halved: true };
    if (typeof fx.value !== "number") {
      // Молча оставить полный штраф под подписью «половина» — хуже, чем
      // пожаловаться: автор увидит в консоли, что его «½» ничего не сделала.
      console.error(`Warhammer DBC | смягчение «${ruleId}»: эффект «${fx.kind}» без числового value ополовинить нечем`);
      return fx;
    }
    return { ...fx, value: halve(fx.value) };
  });
}

/**
 * «Состояние X на нём не даёт обычного штрафа» / «даёт половину» (wdbc-tl0f).
 *
 * Само Состояние не трогается: оно остаётся на листе и на токене, исчезает
 * только его ЧИСЛОВОЙ штраф из книжного реестра (rules/library/conditions.mjs).
 * Механизм — штатное вытеснение правил (`overrides`, rules/collect.mjs), а не
 * своя проверка в расчёте: правило-носитель с пустым `when` всегда доходит до
 * отбора и снимает книжное, а взамен подставляются копии.
 *
 * Одно книжное правило может покрывать НЕСКОЛЬКО Состояний сразу
 * («conditions.lostFeetOrLegs» — потеря стоп И потеря ног). Вытеснение снимает
 * его целиком, поэтому для остальных Состояний того же правила возвращается
 * копия в полную силу — иначе иммунитет к штрафу за потерю стоп молча снял бы
 * и штраф за потерю ног.
 *
 * Вызывается ОДИН раз на ключ Состояния (см. collectMitigations) — не на
 * каждую запись «Смягчение» отдельно (wdbc-vgx): иначе два независимых
 * источника «половина штрафа Оглох» дали бы два независимых half-правила,
 * которые в конвейере теста складываются как обычные модификаторы —
 * −15 + −15 = −30, то есть ровно исходный полный штраф, хотя книга обещала
 * хоть какое-то облегчение. `half` уже здесь — предвычисленный ПОБЕДИТЕЛЬ
 * (ignore сильнее half, приоритет как в condition-guards.mjs::
 * conditionMitigation, тот же вопрос «что действует, если источников
 * несколько»), поэтому одной копии довольно.
 *
 * @returns {?Array<object>} null, если смягчать нечего
 */
function mitigationRules(key, half, label, id) {
  const book = conditionRulesFor(key);
  if (!book.length) return null;   // у Состояния нет числового штрафа в реестре
  const out = [{ id, label, when: {}, effects: [], overrides: book.map(r => r.id) }];
  for (const rule of book) {
    const keys = [].concat(rule.when?.hasCondition ?? []);
    const others = keys.filter(k => k !== key);
    if (others.length) {
      out.push({ ...rule, id: `${id}.rest.${rule.id}`, when: { ...rule.when, hasCondition: others } });
    }
    if (half) {
      out.push({ ...rule, id: `${id}.half.${rule.id}`, label: `${rule.label} (½ — ${label})`,
                 when: { ...rule.when, hasCondition: [key] },
                 effects: halvedEffects(rule.effects, rule.id) });
    }
  }
  return out;
}

/**
 * Записи «Смягчение» СО ВСЕХ активных предметов актора, сведённые ОДИН РАЗ
 * на ключ Состояния — иначе mitigationRules() запускалась бы по разу на
 * КАЖДУЮ запись (см. её комментарий) и давала бы либо удвоенную половину,
 * либо half вопреки уже действующему ignore (wdbc-vgx).
 *
 * Приоритет между источниками тот же, что в condition-guards.mjs::
 * conditionMitigation (полный иммунитет сильнее половины): "ignore", встреченный
 * хоть раз, побеждает; при нескольких "half" без единого "ignore" остаётся
 * первый встреченный — вторая и далее «половина» того же штрафа не добавляет
 * ничего сверх первой (см. AGENTS.md/dbc-rules: «не складывать» повторяющийся
 * эффект одного и того же рода).
 *
 * @returns {Map<string, {mode: "ignore"|"half", label: string, id: string}>}
 */
function collectMitigations(items, isActive, actor) {
  const byKey = new Map();
  const walk = (item, entries, operator) => {
    if (operator === "OR") return;
    for (const entry of entries || []) {
      if (entry?.kind === "group" && entry.group) {
        walk(item, entry.group.entries, entry.group.operator);
        continue;
      }
      if (entry?.kind !== "condition" || (entry.condMode || "apply") !== "mitigate") continue;
      const key = String(entry.condKey || "").trim();
      if (!key) continue;
      if (!entryWhenOk(actor, entry, item)) continue;
      const mode = entry.condMitigate === "half" ? "half" : "ignore";
      const prev = byKey.get(key);
      // "ignore" перебивает уже отмеченный "half"; "half" второй источник не
      // трогает первый — ни "half"→"half" (не складывать половины), ни
      // "half"→"ignore" не должно НИЧЕГО терять из уже найденного "ignore".
      if (!prev || (prev.mode === "half" && mode === "ignore")) {
        byKey.set(key, { mode, label: entry.label || item.name, id: `item.${item.name}.${entry.id}` });
      }
    }
  };
  for (const item of items || []) {
    if (!isActive(item)) continue;
    for (const group of mechanicsOf(item)) walk(item, group.entries, group.operator);
  }
  return byKey;
}

/**
 * Рейтинг свойства атаки: число/строка записи как есть, а «rating» — рейтинг
 * самой Черты-источника (Токсичный (X) даёт естественному оружию Toxic (X),
 * wdbc-ird9n): у каждого носителя Черты он свой.
 */
function attackPropRating(raw, item) {
  if (String(raw ?? "").trim().toLowerCase() === "rating") return Number(item?.system?.rating) || 0;
  return raw ?? 0;
}

/** Запись → правило. Неизвестный вид молча пропускается: он не про броски. */
function ruleFromEntry(item, entry, groupId = null) {
  const id = `item.${item.name}.${entry?.id}`;

  if (entry?.kind === "reroll") {
    const target = scopeTarget(entry.rerollScope, entry, id, "Переброс");
    if (target === null) return null;
    return {
      id, label: entry.label || item.name, when: {},
      effects: [{
        kind: "rollMode", target,
        mode: entry.rerollMode === "keepWorst" ? "keepWorst"
            : entry.rerollMode === "reverse" ? "reverse" : "keepBest",
        rolls: entry.rerollMode === "reverse" ? 1 : 2,
        // «Раз в Раунд/сцену/…» (поле rerollLimit, данные): счётчик на акторе
        // (rules/roll-mods.mjs::onceLimit, тратит combat/angel-hunters.mjs::commitRerollUse).
        ...(entry.rerollLimit ? { limit: onceLimitKey(entry.rerollLimit, `${item.id ?? item._id ?? item.name}-${entry.id ?? ""}`) } : {}),
        // who:"target" — переброс НАВЯЗАН цели: «заставить цель перебросить
        // Избегание» (Локус Кровопролития), «заставить цель соблазнения
        // перебросить встречный тест» (Локус Очарования). Без пометки демон
        // перебрасывал бы собственный бросок, то есть ровно наоборот.
        //
        // who:"opponent" — обратное направление (Уравнитель, Дар Нургла):
        // запись живёт на ЗАЩИЩАЮЩЕМСЯ и навязывает переброс АТАКУЮЩЕМУ на его
        // же броске. Своей пометки у него не было, и он сваливался в "self" —
        // то есть попадал к атакующему в список ДОБРОВОЛЬНЫХ перебросов
        // радиокнопкой, по умолчанию снятой. Наказание, предложенное
        // наказуемому на выбор, за столом не срабатывает никогда, а заодно
        // вытесняло из единственного слота собственный полезный переброс
        // атакующего. Отдельное значение нужно, чтобы sheets/attack/dialog.mjs
        // применил его без спроса — тем же приёмом, что forcedDefenceReroll.
        who: entry.rerollWho === "target"   ? "target"
           : entry.rerollWho === "opponent" ? "opponent"
           : "self"
      }]
    };
  }

  if (entry?.kind === "testMod") {
    const target = scopeTarget(entry.modScope, entry, id, "Модификатор теста");
    if (target === null) return null;
    // Четыре режима значения: плоское число, «бонус своей характеристики»,
    // «бонус характеристики ХОЗЯИНА» и «ополовинить штраф». Второй нужен там,
    // где числа в данных быть не может: «+Inf герольда» у каждого Герольда
    // своё (Локус Цепей). Третий (masterCharBonus, wdbc-1rno шаг F) — тот же
    // приём, но для Черты, висящей на Миньоне/демоне, а число берётся с
    // ЛИСТА ХОЗЯИНА (actor.system.masterUuid) — «Инфернальный Оруженосец
    // считает Завесу на Cor.b ПЕРСОНАЖА тоньше»: без него любая подобная
    // формулировка книги нечем было бы посчитать вообще, characteristics{}
    // Конструктора не знает других акторов, кроме несущего Черту.
    // modCharBonusMultiplier — для «+2×PR»/«+5×PR» (wdbc-jw81, Психосилы) —
    // множитель self/masterCharBonus, читаемый effectValue() (module/rules/
    // resolve-test.mjs); опущен/1 — как раньше. halvePenalty даёт ту же
    // галочку диалога, что Особенности Происхождения (kind:"penaltyMul",
    // resolve-test.mjs::rollModsFromRules) — по решению пользователя
    // автоматической тихой отмены штрафа в системе нет нигде, галочка всегда
    // предлагается игроку, а не применяется молча (wdbc-gzuf).
    // wdbc-1wvn: сустейн-бафф психосилы к ДРУГОМУ тесту («+N×PR» у Sharpened
    // Senses и подобных) обязан считать бонус по эPR МОМЕНТА КАСТА (книга:
    // «если описание психосилы упоминает PR — это эPR»), а не по текущему
    // тPR персонажа на момент того позднего теста — тот меняется независимо
    // (взял/снял другую поддерживаемую силу). item.system.sustainedEpr
    // (module/data/item/psychic-power.mjs) хранит именно это число, пока
    // сила поддерживается (isSustained — сюда попадают только активные
    // предметы, см. registerRuleSource("items", ...) в rules/sources.mjs).
    // null — сила ещё не манифестировалась ни разу (или это не психосила
    // вовсе) — тогда, как и раньше, живой currentRating.
    const fixedEpr = entry.modCharBonus === "pr" && entry.modValueMode === "charBonus"
      && item.type === "psychicPower" ? item.system?.sustainedEpr : null;
    const multiplier = Number(entry.modCharBonusMultiplier) || 1;
    // autoSuccess (19.11.2026): «автоматически проходит тест … в условии» —
    // галочка диалога, как halvePenalty: условие (родной биом Зверя) знает
    // только стол, молча тест не засчитывается.
    // successMul (20.11.2026): «утраивает/удваивает Успехи на тестах …» —
    // тоже галочка: против какой именно силы этот встречный тест, знает стол.
    // autoFail (06.12.2026): «автоматически проваливает тесты …» — сам, без
    // броска (Скапули Poor/Comm.Q — Scrutiny); autoFailAsk — галочка, когда
    // провал только «в условии» (Громыхающий Гигант — Stealth бесшумного хода).
    const effect = entry.modValueMode === "autoSuccess"
      ? { kind: "autoSuccess", target }
      : entry.modValueMode === "autoFail"
      ? { kind: "autoFail", target }
      : entry.modValueMode === "autoFailAsk"
      ? { kind: "autoFail", target, ask: true }
      : entry.modValueMode === "successMul"
      ? { kind: "successMul", target, value: Math.max(1, Number(entry.value) || 2) }
      : entry.modValueMode === "halvePenalty"
      ? { kind: "penaltyMul", target, factor: 0.5 }
      : (fixedEpr != null)
      ? { kind: "rollBonus", target, value: fixedEpr * multiplier }
      : (entry.modValueMode === "charBonus" || entry.modValueMode === "masterCharBonus")
      ? { kind: "rollBonus", target, valueFrom: {
          [entry.modValueMode === "masterCharBonus" ? "masterCharBonus" : "selfCharBonus"]: entry.modCharBonus || "inf",
          // "> 1" пропускал бы дробные множители вроде 0.5 («½Cor.b», wdbc-1rno) —
          // условие теперь "!== 1", 1 по-прежнему опускается (то же значение, что default).
          ...(Number(entry.modCharBonusMultiplier) && Number(entry.modCharBonusMultiplier) !== 1
            ? { multiplier: Number(entry.modCharBonusMultiplier) } : {})
        } }
      // formula (wdbc-1rno) — та же mech-formula.mjs нотация, что у «Значение»/
      // «Рейтинг» Конструктора («ceil(cor/2)»), но testMod живой запрос — строка
      // едет как есть, effectValue() (resolve-test.mjs) считает от ctx.actor
      // заново на каждый бросок, не один раз при получении предмета.
      // «x» у Техночуда — выбранный X его цены (пачка Ж): подставляется сразу, остальное — на броске.
      : entry.modValueMode === "formula"
      ? { kind: "rollBonus", target, formula: item.type === "techPower"
          ? String(entry.value ?? "0").replace(/(?<![a-z.])x(?![a-z])/gi, String(Math.max(0, Number(item.system?.xValue) || 0)))
          : String(entry.value ?? "0") }
      : { kind: "rollBonus", target, value: Number(entry.value) || 0 };
    // modAuto — «сам, без галочки» (wdbc-6rjtc.8): навязанный штраф вроде
    // Poor.Q импланта игрок не выбирает, он едет в autoMods (блок «Состояние
    // (учтено в Пороге)»), как ситуативные штрафы. Только число — «ополовинить
    // штраф» остаётся галочкой.
    if (entry.modAuto && effect.kind === "rollBonus") effect.auto = true;
    // askOnly — галочка «по условию» (Ледяное Сердце «против Очарования»):
    // условие видит только стол, поэтому в бросках без окна (Мораль,
    // Запугивание, Пытки, rules/roll-mods.mjs::collectTestMods) не складывается.
    else if (entry.askOnly && effect.kind === "rollBonus") effect.askOnly = true;
    // Качество «прочего снаряжения» (стр. 165): предмет даёт бонус к тесту —
    // значит, тест «с этим снаряжением»; rollModsFromRules добавит строку качества
    // один раз на предмет (constants/quality.mjs::gearQualityRollMod).
    const qualityMod = effect.kind === "rollBonus" ? gearQualityRollMod(item) : null;
    // «Только на слабовольных» (Величие: W.b цели не выше ½PR) — порог от эPR каста
    // (sustainedEpr), иначе от текущего Пси-Рейтинга силы; сверяется на броске с целью.
    const wbHalfPr = entry.when?.targetWbMaxHalfPr
      ? Math.floor((Number(item.system?.sustainedEpr ?? item.system?.currentRating ?? item.parent?.system?.psyker?.rating) || 0) / 2) : null;
    // Условия броска из записи (справка «Системы брони» 28.12): чувство теста
    // («+10 на зрение и слух» Авточувств) и специализация группового Навыка
    // («Operate (Aeronautica)» Маневровых Двигателей) — их видит только бросок,
    // поэтому они едут в when правила, а не в гейт записи (mech-when.mjs).
    const rollWhen = {
      ...(wbHalfPr != null ? { targetWbMax: wbHalfPr } : {}),
      ...(entry.when?.testSense?.length ? { testSense: entry.when.testSense } : {}),
      ...(entry.when?.skillSpecialty ? { skillSpecialty: entry.when.skillSpecialty } : {})
    };
    return { id, label: entry.label || item.name, when: rollWhen, effects: [effect],
      ...(qualityMod ? { qualityMod: { ...qualityMod, itemId: item.id ?? item.name, itemName: item.name } } : {}) };
  }

  if (entry?.kind === "failDegMod") {
    // «Доп. Провалы при провале» (wdbc-1rno: Sentient Cyst «+3 Провала при
    // провале социального теста») — та же область, что у testMod (переиспользует
    // scopeTarget), но эффект failDegMod считается ПОСЛЕ броска
    // (resolve-test.mjs::failDegModFromRules, kind-outcome.mjs), не в
    // модификаторах диалога. Только флэт-число, не галочка — см. шапку файла.
    const target = scopeTarget(entry.modScope, entry, id, "Доп. Провалы при провале");
    if (target === null) return null;
    return { id, label: entry.label || item.name, when: {}, effects: [{ kind: "failDegMod", target, value: Number(entry.value) || 0 }] };
  }

  if (entry?.kind === "attackProp") {
    // Свойства атаки предмета временно отключены (Электродуга Best.Q
    // «Восстановление»: «лишившись Arc и Shocking (и Haywire) от этого
    // импланта на 8 часов», wdbc-3hgd0) — метка времени мира на самом
    // предмете, ставит кнопка-скрипт импланта.
    const suspendedUntil = Number(item?.flags?.["warhammer-dbc"]?.attackPropsSuspendedUntil) || 0;
    const now = (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0;
    if (suspendedUntil > now) return null;
    // «Свойство атаки» (wdbc-rmrm9, Электродуга: «Все безоружные атаки
    // получают свойства Arc (7/2d10+T.b) и Shocking») — атаки владельца
    // выбранной области получают Особое Свойство Оружия. Тот же эффект
    // grantWeaponProp, что у правил библиотеки (beastman-shaman.mjs):
    // attack-dialog.mjs доливает его в свойства атаки до расчёта урона.
    const key = String(entry.apKey || "").trim();
    if (!key) return null;
    const scope = String(entry.apScope || "attack").trim();
    const target = scope === "attack" ? "attack" : `weapon:${scope}`;
    // apTargetPsyker — «только по псайкерам» (Рога Кровожада: Flame (3d10)
    // против псайкеров, wdbc-1rno.10): предикат цели в `when` ПРАВИЛА, а не
    // записи — цель известна только в момент самой атаки (ctx.targetActor).
    // apTargetAstartes — «против Космодесантников» (Фетиш Рок Анафемы, core-9).
    const apWhen = entry.apTargetPsyker ? { targetIsPsyker: true } : entry.apTargetAstartes ? { targetIsAstartes: true } : {};
    return { id, label: entry.label || item.name, when: apWhen,
             effects: [{ kind: "grantWeaponProp", target, propKey: key,
                         rating: attackPropRating(entry.apRating, item), rating2: attackPropRating(entry.apRating2, item) }] };
  }

  if (entry?.kind === "charRecovery") {
    // «Восстановление урона в Характеристики» (wdbc-x1nz.2.83) — target у
    // char-loss.mjs::recoveryTargets() уже умеет "all"/"t"/"t,s", поэтому
    // массив просто склеивается запятой; "all" в crTargets перекрывает
    // остальной выбор (та же семантика, что у пустой строки в recoveryTargets).
    const targets = Array.isArray(entry.crTargets) ? entry.crTargets : [];
    if (!targets.length) return null;
    const target = targets.includes("all") ? "all" : targets.join(",");
    const mode = entry.crMode === "period" ? "period" : "block";
    const effect = { kind: "charRecovery", target, mode };
    if (mode === "period") effect.hours = Math.max(1, Number(entry.crHours) || 1);
    return { id, label: entry.label || item.name, when: {}, effects: [effect] };
  }

  // entry?.kind === "condition" сюда не доходит: «Смягчение» собирается не
  // по одной записи, а по ключу Состояния СРАЗУ со всех предметов
  // (collectMitigations + mitigationRules ниже, вызывается из
  // rulesFromItemMechanics отдельным проходом) — иначе несколько записей
  // «Смягчение» одного Состояния плодили бы независимые правила и либо
  // суммировали бы половины штрафа обратно в целый, либо давали половину
  // вопреки уже действующему полному иммунитету (wdbc-vgx).

  if (entry?.kind === "script" && entry.scriptTrigger) {
    // Автозапуск скрипта по исходу теста (wdbc-1rno) — «Полимат»: «Крит на
    // тесте Крафта — 1d5 Усталости + доп. тест немедленно». Ручной режим
    // (scriptTrigger:"") правил не даёт вовсе — только кнопка «▶ Запустить»
    // на листе предмета, как раньше; здесь ветка только для заполненного
    // триггера. Сам JS не резолвится тут — эффект несёт только АДРЕС записи
    // (itemId/entryId), исполнение (executeItemCode, throttle) происходит в
    // kind-outcome.mjs после того, как известен реальный исход броска.
    const target = scopeTarget(entry.modScope, entry, id, "Скрипт по исходу");
    if (target === null) return null;
    return { id, label: entry.label || item.name, when: {},
      effects: [{ kind: "scriptTrigger", target, side: entry.scriptTrigger, itemId: item.id, entryId: entry.id }] };
  }

  if (entry?.kind === "capability") {
    // Расширение той же записи «Возможность» (wdbc-zk69): вместо именованного
    // булева флага — «Навык/Талант/Характеристика Х всегда Дружественный/
    // Враждебный, независимо от Покровительства» (Африэль/Эльданар/Серый
    // Человек). Режим переключает сам автор (capabilityMode в Конструкторе,
    // module/apps/mechanics.mjs) — по нему, не по заполненности полей: иначе
    // переключение назад на обычную Возможность оставляло бы «висячий» старый
    // aptScope и запись продолжала бы читаться как override.
    if (entry.capabilityMode === "aptOverride") {
      const aptScope = String(entry.capabilityAptScope || "").trim();
      const match = String(entry.capabilityAptMatch || "").trim();
      if (!aptScope || !match) {
        console.error(`Warhammer DBC | запись «Возможность» (${id}): override склонности не заполнен (scope/match)`);
        return null;
      }
      const align = ["enemy", "neutral"].includes(entry.capabilityAptAlign) ? entry.capabilityAptAlign : "ally";
      return { id, label: entry.label || item.name, when: {},
               effects: [{ kind: "grantAptitudeOverride", scope: aptScope, match, align }] };
    }
    const key = String(entry.capabilityKey || "").trim();
    if (!key) {
      console.error(`Warhammer DBC | запись «Возможность» (${id}): не задано имя возможности`);
      return null;
    }
    // Неизвестное имя — почти наверняка опечатка: возможность молча ничего бы
    // не дала. Правило всё равно отдаём (вдруг имя завёл сторонний модуль),
    // но в консоль жалуемся.
    if (!isKnownCapability(key)) {
      console.error(`Warhammer DBC | запись «Возможность» (${id}): имя «${key}» не значится в constants/capabilities.mjs`);
    }
    // Цена в пуле (wdbc-1dc8) едет вместе с флагом — ruleFlagCost (rules/flags.mjs)
    // читает её у того же эффекта, что даёт саму возможность. Поле добавляется,
    // только когда цена реально задана — большинство записей остаются
    // бесплатными, и их эффект не меняет формы (тесты старого поведения целы).
    const cost = entry.capabilityCostPool
      ? { pool: entry.capabilityCostPool, amount: Math.max(1, Number(entry.capabilityCostAmount) || 1) }
      : null;
    return { id, label: entry.label || item.name, when: {},
             effects: [{ kind: "grantFlag", target: key, ...(cost ? { cost } : {}) }],
             ...(capabilityOverrides()[key] ? { overrides: capabilityOverrides()[key] } : {}) };
  }

  if (entry?.kind === "script") {
    // Активная способность с ценой/частотой (wdbc-suwp) — всплывает на
    // панели актора «ВОЗМОЖНОСТИ СЕЙЧАС» рядом с kind:"capability" (той же
    // sheet-helpers.mjs строкой, кнопка там зовёт runMechScriptEntry вместо
    // spendCapabilityCost). Записи БЕЗ цены и БЕЗ частоты сюда намеренно не
    // едут — кнопка «▶ Запустить» у них и так всегда видна внутри листа
    // своего предмета (module/apps/mechanics.mjs), не всякий одноразовый
    // служебный script — заявленная игроку способность.
    if (!String(entry.code || "").trim()) return null;
    const unit = entry.scriptThrottleUnit || "";
    const cost = entry.capabilityCostPool
      ? { pool: entry.capabilityCostPool, amount: Math.max(1, Number(entry.capabilityCostAmount) || 1) }
      : null;
    // scriptOnPanel — явная отметка «показывать на панели» для способности без
    // цены и без частоты (Перевертыш: ОД списывает сам скрипт, wdbc-tkeh1).
    if (!unit && !cost && !entry.scriptOnPanel) return null;
    return { id, label: entry.label || item.name, when: {},
             effects: [{ kind: "scriptAbility", itemId: item.id, groupId, entryId: entry.id }] };
  }

  return null;
}

/**
 * Правила со всех предметов актора.
 *
 * ИЛИ-ветки не просматриваются — по той же причине, что и в
 * collectDirectEquipmentEntries (mechanics.mjs): выбор в них делается один раз
 * диалогом при выдаче, и переигрывать его на каждом броске нельзя.
 *
 * @param {Iterable} items    предметы актора
 * @param {Function} isActive (item) => boolean, по умолчанию «все активны»
 * @param {object}   [actor]  владелец items — для гейта по Геносемени
 *   (entry.when, mech-when.mjs). Без него гейт считается пройденным (см.
 *   entryWhenOk): здесь это не должно случаться при обычном вызове из
 *   sources.mjs, где актор всегда есть, но функция вызывается и с сырыми
 *   данными теста без владельца — тогда веди себя как раньше, без фильтра.
 */
export function rulesFromItemMechanics(items, isActive = () => true, actor = null) {
  const out = [];
  // groupId — только для kind:"script" (runMechScriptEntry(item, groupId,
  // entryId) требует его для поиска записи); reroll/testMod/capability его
  // не используют, поэтому раньше walk() его не отслеживал вовсе.
  const walk = (item, entries, operator, groupId) => {
    if (operator === "OR") return;
    for (const entry of entries || []) {
      if (entry?.kind === "group" && entry.group) {
        walk(item, entry.group.entries, entry.group.operator, entry.group.id);
        continue;
      }
      if (!entryWhenOk(actor, entry, item)) continue;
      // «Смягчение» Состояния (kind:"condition") сюда не идёт — оно собирается
      // отдельным агрегированным проходом ниже (collectMitigations), по ключу
      // Состояния сразу со всех предметов, а не по каждой записи в отдельности
      // (wdbc-vgx, см. комментарий у ruleFromEntry). Остальные виды по-прежнему
      // дают одно правило (testMod/reroll/…) либо несколько (kind:"script").
      if (entry?.kind === "condition") continue;
      // «На цель» (core-6 6c) — правило цели психосилы, не владельца (rulesFromTargetEntries).
      if (entry?.onTarget) continue;
      const rule = ruleFromEntry(item, entry, groupId);
      if (rule) out.push(...[].concat(rule));
    }
  };
  for (const item of items || []) {
    if (isActive(item)) {
      for (const group of mechanicsOf(item)) walk(item, group.entries, group.operator, group.id);
      continue;
    }
    // Выключенное Техночудо (без Процесса и срока — isItemActive даёт false,
    // возврат QA 01.12, Катафатический Гимн): его кнопка на панели и есть
    // применение чуда, поэтому она видна, пока чудо известно. Прочие записи
    // выключенного чуда (бонусы, возможности) по-прежнему не действуют.
    if (item?.type !== "techPower") continue;
    const before = out.length;
    for (const group of mechanicsOf(item)) walk(item, group.entries, group.operator, group.id);
    const kept = out.splice(before).filter(r => r.effects?.every(e => e?.kind === "scriptAbility"));
    out.push(...kept);
  }
  for (const [key, { mode, label, id }] of collectMitigations(items, isActive, actor)) {
    const rules = mitigationRules(key, mode === "half", label, id);
    if (rules) out.push(...rules);
  }
  out.push(...addictionRecoveryRules(items, readWithdrawalEntries(actor)));
  return out;
}

/**
 * Записи «на цель» (entry.onTarget, core-6 6c) одного предмета — правила для ЦЕЛИ
 * психосилы: модификатор теста, переброс. Условие записи — по владельцу силы.
 * Источник — rules/psychic-sustain-target.mjs.
 */
export function rulesFromTargetEntries(item, owner = null) {
  const out = [];
  const walk = (entries, operator, groupId) => {
    if (operator === "OR") return;
    for (const entry of entries || []) {
      if (entry?.kind === "group" && entry.group) { walk(entry.group.entries, entry.group.operator, entry.group.id); continue; }
      if (!entry?.onTarget || entry.kind === "condition" || !entryWhenOk(owner, entry, item)) continue;
      const rule = ruleFromEntry(item, entry, groupId);
      if (rule) out.push(...[].concat(rule));
    }
  };
  for (const group of mechanicsOf(item)) walk(group.entries, group.operator, group.id);
  return out;
}

/**
 * Зависимость от препарата держит урон в Характеристики (task-56da): Тиск —
 * «не может восстанавливать урон в I, P, W и F, кроме как сверхъестественными
 * методами», Сатрофин — то же без оговорки. Действует только пока
 * зависимость ЕСТЬ — запись флага актора drugWithdrawal с addicted:true
 * (rules/drug-withdrawal.mjs; task-9717: раньше — поле предмета isAddicted).
 * Препарат в сумке без зависимости ничего не держит, поэтому это не запись
 * Конструктора (та действовала бы фактом владения), а поле самой зависимости:
 * addiction.blocksRecovery (нотация char-loss.mjs::recoveryTargets); у
 * удалённого препарата — из снимка в записи. Сверхъестественное лечение
 * (charHealFields magic) блок и так не трогает — он только для пассивного.
 */
export function addictionRecoveryRules(items, entries) {
  const out = [];
  for (const { key, name, add } of addictionRecords(items, entries)) {
    const target = String(add?.blocksRecovery || "").trim();
    if (!target) continue;
    out.push({ id: `drug.addiction.recovery.${key}`, label: `Зависимость: ${name}`, when: {},
      effects: [{ kind: "charRecovery", target, mode: "block" }] });
  }
  return out;
}

/**
 * Переброс, который ДРУГОЙ актор навязывает МНЕ прямо на моём броске —
 * «Уравнитель» (wdbc-1rno, Дар Нургла): «противник, чья БАЗОВАЯ Характеристика
 * для этой атаки выше моей, должен перебрасывать Успехи».
 *
 * Направление обратное тому, что уже есть у Локуса Кровопролития/Очарования
 * (`rerollWho:"target"` — СВОЙ бросок навязывает переброс чужому, доставка
 * вручную через attack-dialog.mjs/attack-card.mjs). Здесь запись живёт на
 * ЗАЩИЩАЮЩЕМСЯ (`ctx.targetActor`), а сработать обязана НА БРОСКЕ атакующего
 * без ручной галочки последнего — обычный источник "items"
 * (rulesFromItemMechanics) читает только СОБСТВЕННЫЕ предметы актора, поэтому
 * нужен отдельный источник (registerRuleSource, sources.mjs), читающий чужие.
 *
 * `rerollWho:"opponent"` — третье значение поля (третье, не второе: не путать
 * с "target"), с иной семантикой и путём доставки. Сравнение характеристик —
 * фиксированное поведение самого маркера, не отдельный предикат (dbc-workflow:
 * «не вводить предикат там, где хватает значения») — им Дар и назван.
 *
 * Сравниваются БАЗОВЫЕ значения (`total`, книжное WS/BS/… «45»), не Бонус
 * (`bonus`, «4») — ровно так, как написано в книге («базовая Характеристика»).
 * Строго «выше» (`>`), не «не ниже» — при равных Характеристиках книга
 * переброса не даёт.
 *
 * Работает там, где `ctx.char` уже известен на момент сбора правил (Атака —
 * attack-dialog.mjs, обычный тест Характеристики/Навыка). Источник сам НЕ
 * смотрит на `ctx.kind` вообще — принудительное применение (без галочки,
 * которую наказанный не поставил бы) требует отдельной точки в самом
 * роллере, читающей `.rerolls` и подменяющей выбор игрока; такая точка была
 * только в sheets/attack/dialog.mjs (первая половина Дара — атака).
 *
 * ВТОРАЯ половина («противник выступает атакующим во встречном тесте»,
 * wdbc-1rno.1, 15.09.2026) — та же точка теперь есть и в обычном диалоге
 * Навыка/Характеристики (sheets/actor-sheet.mjs::_runTest, гейт по
 * kind==="opposed"/"opposedSafe"), тем же приоритетом «внешнее навязывание
 * важнее своего». До этой правки предполагалось, что блокер — «Вид теста
 * известен слишком поздно» (test-kind.mjs); перепроверка показала, что
 * ctx.targetActor уже был доступен ДО выбора кубика (строка `rollCtx` в
 * _showSkillRollDialog) — реальным блокером было отсутствие точки
 * принудительного применения в actor-sheet.mjs, не порядок сбора ctx.
 */
export function opposedTargetRerollRules(actor, ctx = {}, isActive = () => true) {
  const target = ctx?.targetActor;
  const charKey = String(ctx?.char || "").trim();
  if (!target || !actor || !charKey) return [];
  const mine   = Number(actor.system?.characteristics?.[charKey]?.total) || 0;
  const theirs = Number(target.system?.characteristics?.[charKey]?.total) || 0;
  if (!(mine > theirs)) return [];

  const out = [];
  // Тот же обход, что у rulesFromItemMechanics выше, и по тем же причинам:
  // ИЛИ-ветка не просматривается (выбор в ней делается один раз диалогом при
  // выдаче, переигрывать его на каждом броске нельзя — иначе сработала бы
  // невыбранная половина «выбери одно из двух»).
  const walk = (item, entries, operator) => {
    if (operator === "OR") return;
    for (const entry of entries || []) {
      if (entry?.kind === "group" && entry.group) {
        walk(item, entry.group.entries, entry.group.operator);
        continue;
      }
      if (entry?.kind !== "reroll" || entry.rerollWho !== "opponent") continue;
      if (!entryWhenOk(target, entry, item)) continue;
      const rule = ruleFromEntry(item, entry);
      if (rule) out.push(rule);
    }
  };
  for (const item of target.items ?? []) {
    // Тот же рубильник, что гасит выдачи и эффекты предмета: не вживлённый
    // имплант и снятая модификация правил не дают (шапка этого файла).
    // Передаётся параметром, как и у rulesFromItemMechanics: прямой импорт
    // apps/effects.mjs сюда завёл бы круговую зависимость.
    if (!isActive(item)) continue;
    for (const group of mechanicsOf(item)) walk(item, group.entries, group.operator);
  }
  return out;
}
