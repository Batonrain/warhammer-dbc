// module/rules/kind-outcome.mjs
//
// Считает исход теста с учётом выбранного Вида (стр. 25-26): Комбинированный
// подменяет Порог на наименьший из двух, Расширенный копит банк Успехов на
// акторе, Встречный (с известным броском соперника) сравнивается сразу.
// Крит-диапазон, наоборот, не зависит от Вида — считается всегда.
//
// Раньше жила приватным методом actor-sheet.mjs (`_resolveKindOutcome`) —
// сюда вынесена без изменений в арифметике, чтобы её мог позвать любой
// диалог броска, а не только Навык/Характеристика. `actor` — параметр вместо
// `this.actor`, остальное дословно то же самое; test/sheets/skill-roll.test.mjs
// остаётся зелёным как доказательство, что вынос не сдвинул числа.

import { testOutcome, criticalOutcome } from "./roll-outcome.mjs";
import { otherFate } from "./psy-arms.mjs";
import { resolveTest, critSuccessOnlyFromRules } from "./resolve-test.mjs";
import { combinedThreshold, resolveOpposed } from "./test-kind.mjs";
import { extendedTestKey, applyGain, EXTENDED_CRIT_LOSS } from "./extended-test.mjs";
import { unnaturalRating, unnaturalDegreeBonus, hasUnnaturalCharacteristic } from "./unnatural-characteristic.mjs";
import { sorcerersPlateDeg } from "./bronenosets-talents.mjs";
import { critLineHtml } from "./test-kind-widget.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
// Автозапуск kind:"script" по Крит.Успеху/Провалу (wdbc-1rno) — переиспользует
// тот же поиск записи и throttle, что кнопка «▶ Запустить» на листе предмета
// (apps/mechanics.mjs), и тот же исполнитель кода (apps/item-script.mjs).
import { getItemMechanics, findMechEntryById, scriptRunReady, markScriptRunUsed } from "../apps/mechanics.mjs";
import { executeItemCode } from "../apps/item-script.mjs";
import { egomaniaOverrideResult } from "./egomania.mjs";
import { singleCombatBonus, singleCombatNoUnnaturalTie, singleCombatLine } from "../combat/single-combat.mjs";
import { adroitDegreeBonus } from "./adroit.mjs";
import { hasRuleFlag } from "./flags.mjs";
import { HYPNO_SCARS, hypnoScarsStun } from "./replicant.mjs";
import { PERSONAL_ADAPTATION_CAPABILITY, PERSONAL_ADAPTATION_FLAG,
         personalAdaptationCap, personalAdaptationBonusFor, nextPersonalAdaptationBonuses, personalAdaptationKey }
  from "./personal-adaptation.mjs";
import { matchFailDegreeTriggers } from "./fail-degree-triggers.mjs";
import { masteryCrit, MASTERY_CRIT_LINE } from "./mastery.mjs";

/**
 * Последствия общего триггера «N+ Провала» (rules/fail-degree-triggers.mjs,
 * wdbc-1rno.22) по имени `handler` записи реестра. Каждое возвращает html для
 * карточки проваленного теста (едет в critLine — её рисуют все вызывающие).
 * Обвязка — динамическим импортом, как у Гипно-Шрамов ниже: combat/fear.mjs
 * сам статически импортирует этот файл, а он — чистый конвейер.
 */
const FAIL_DEGREE_HANDLERS = {
  // Возвращает { html, undo } — откат кладётся в outcome.failUndo (rules/fail-undo.mjs, task-e30b).
  infernalWillShock: async (actor, info) =>
    (await import("../combat/fear.mjs")).rollInfernalWillShockDetailed(actor, info)
};

/**
 * «Провалил тест на N+ Провала» (rules/fail-degree-triggers.mjs): запустить сработавшие последствия, их
 * откаты — в `failUndo` (мутирует) под именем обработчика. Возвращает html для карточки. Ошибка последствия
 * не роняет сам бросок.
 */
async function runFailDegreeTriggers(actor, outcome, ctx, failUndo) {
  let html = "";
  for (const t of matchFailDegreeTriggers(outcome, ctx ?? {}, flag => hasRuleFlag(actor, flag))) {
    const run = FAIL_DEGREE_HANDLERS[t.handler];
    if (!run) { console.error(`Warhammer DBC | триггер «${t.id}»: нет последствия «${t.handler}»`); continue; }
    try {
      const res = await run(actor, { deg: outcome.deg, ctx: ctx ?? {}, trigger: t });
      // Последствие возвращает строку карточки либо { html, undo } (откат — в failUndo под именем обработчика).
      if (typeof res === "string") html += res;
      else if (res) {
        html += res.html ?? "";
        if (res.undo) failUndo[t.handler] = res.undo;
      }
    } catch (e) {
      console.error(`Warhammer DBC | Ошибка последствия «${t.id}»:`, e);
    }
  }
  return html;
}

/**
 * Последствия провала для «Переброс за Очко» (hooks.mjs, doReroll; Sahara failundo п.1). Переброс заменяет
 * исходный бросок, поэтому и последствия считаются заново — по НОВОМУ броску: Ступор Гипно-Шрамов при Крит.
 * Провале теста I и триггеры «N+ Провала» (Шок Инфернальной Воли). Исход — тот же testOutcome/criticalOutcome,
 * что у общего исхода; доп. Провалы правил (failDegMod) сюда не входят — переброс их не знает и раньше.
 * @param {object} actor
 * @param {{rv:number, threshold:number, ctx:object}} p  ctx — как у resolveKindOutcome (kind/skill/char/actor)
 * @returns {Promise<{html:string, failUndo:?object, success:boolean, deg:number}>}
 */
export async function rerollFailConsequences(actor, { rv, threshold, ctx }) {
  const { success, deg } = testOutcome(rv, threshold);
  const crit = criticalOutcome(rv, resolveTest(ctx).crit);
  const failUndo = {};
  let html = "";
  if (hypnoScarsStun(crit, ctx, hasRuleFlag(actor, HYPNO_SCARS))) {
    const { applyHypnoScarsStun } = await import("../combat/replicant.mjs");
    const stun = await applyHypnoScarsStun(actor);
    html += stun.html;
    if (stun.undo) failUndo.hypno = stun.undo;
  }
  if (!success) html += await runFailDegreeTriggers(actor, { success, deg, crit }, ctx, failUndo);
  return { html, failUndo: Object.keys(failUndo).length ? failUndo : null, success, deg };
}

/**
 * Виды теста — независимые: любое подмножество combined/extended/opposed
 * может быть задано разом на одном вызове (стр. 25-26, wdbc-y9i8, «довести по
 * букве правил» — книга нигде не пишет, что они взаимоисключающие: Крафт
 * часто и есть Комбинированный Расширенный, долгое состязание — Встречный
 * Расширенный, и т.д.). Раньше здесь была строка `kind`, и включалась ровно
 * одна ветка — теперь каждый блок гейтится присутствием СВОИХ данных.
 * Порядок исполнения важен для пересечений: Комбинированный подменяет `eff`
 * ПЕРЕД тем, как считается success/deg — поэтому Встречный и банк
 * Расширенного, если тоже заданы, уже видят Комбинированный Порог/степень, а
 * не исходный baseEff. Встречный сравнивает МОЮ (уже комбинированную) степень
 * с ОДНИМ броском соперника — соперник своего Комбинированного не получает
 * (решение пользователя, 18.09.2026: было бы вдвое больше полей ради редкого
 * случая, симметрию всегда можно завести вторым отдельным тестом).
 *
 * @param {object} actor документ актора (нужен для resolveTest и банка Расширенного)
 * @param {object} params
 * @param {number} params.baseEff  Порог до учёта Комбинированного (Сложность/усталость/etc уже внутри)
 * @param {number} params.rv       результат уже брошенного d100
 * @param {object} params.ctx      контекст для resolveTest (kind/char/skill/…)
 * @param {?{charKey:string, target:number, label?:string, assistCount?:number}} [params.combined]
 *   `target` — УЖЕ полностью посчитанный Предел второй половины (Сложность/
 *   автомодификаторы/Ассистенты внутри, см. actor-sheet.mjs::_runTest,
 *   wdbc-y9i8); `label` — точное имя второго Навыка/Характеристики для
 *   карточки (без него — обратная подстановка по charKey, только для голой
 *   Характеристики); `assistCount` — Ассистенты ВТОРОГО столбца, свои,
 *   отдельные от общих `assistCount`/`deg` теста.
 * @param {?{label:string, goal:number}} [params.extended]
 * @param {?{threshold:number, roll:number, safe?:boolean, unnatural?:boolean}} [params.opposed]
 *   `safe` — «vss», галочка рядом со Встречным, не отдельный Вид (стр. 26).
 * @param {number} [params.fixedDeg] число Успехов автоуспеха (Логарифм Определённости)
 * @param {boolean} [params.autoSuccess] тест засчитан успешным независимо от
 *   броска (Беспомощная цель, Infamy ≥ рейтинг Страха и т.п.) — тот же смысл,
 *   что у одноимённого параметра testOutcome.
 * @returns {Promise<{eff:number, success:boolean, deg:number, crit:object,
 *   critLine:string, kindLabel:?string, combinedLine:string,
 *   combinedAssistCount:?number, extendedLine:string, opposedLine:string,
 *   failUndo:?object}>}
 *   failUndo — откат последствий провала, наложенных этим броском (Шок
 *   Инфернальной Воли, Ступор Гипно-Шрамов; rules/fail-undo.mjs), null — нечего
 *   откатывать; вызывающий кладёт его во флаг карточки (cardFailUndo).
 *   combinedAssistCount — null, если тест не Комбинированный или у второго
 *   столбца нет своих Ассистентов; иначе assistCount ТОГО столбца, чей Предел
 *   реально используется (ниже) — им и нужно заменить внешний assistCount
 *   при начислении «+N степени за Успех» (см. actor-sheet.mjs::_runTest).
 */
/**
 * Запускает scriptTrigger-правила (wdbc-1rno), чей side совпадает с реальным
 * исходом (crit.success/crit.failure) — область (modScope) уже отобрана
 * в resolve-test.mjs::scriptTriggersFromRules, здесь только сверка стороны и
 * сам запуск. Ошибка одного скрипта не должна ронять весь бросок — тот же
 * принцип, что у ручной кнопки «▶ Запустить» (apps/mechanics.mjs::runMechScriptEntry).
 */
export async function runScriptTriggers(actor, triggers, crit) {
  for (const t of triggers ?? []) {
    const matches = (t.side === "critSuccess" && crit.success) || (t.side === "critFailure" && crit.failure);
    if (!matches) continue;
    // .find, не Collection.get: actor.items здесь трактуется как обычный
    // перебираемый список — тот же приём, что у rules/predicates.mjs
    // (wearsPowerArmour и т.п.), а не Foundry-специфичный Map-метод.
    const item = (actor?.items ?? []).find(i => i.id === t.itemId);
    if (!item) continue;
    const entry = findMechEntryById(getItemMechanics(item), t.entryId);
    if (!entry || entry.kind !== "script") continue;
    const code = (entry.code || "").trim();
    if (!code) continue;
    if (!scriptRunReady(item, entry)) continue;
    let result;
    try {
      result = await executeItemCode(item, code, null);
    } catch (e) {
      console.error(`Warhammer DBC | Ошибка авто-скрипта Механики «${entry.label || entry.id}» предмета «${item.name}»:`, e);
      continue;
    }
    // Самоотказ кода (truthy — см. комментарий executeItemCode) — троттлинг
    // не трогаем, тем же приёмом, что apps/mechanics.mjs::runMechScriptEntry
    // (runmechscriptentry).
    if (result) continue;
    if (entry.scriptThrottleUnit) await markScriptRunUsed(item, entry);
  }
}

/**
 * Мастерство (стр. 62), хвост после Ассистентов: исход уже посчитан без них, а
 * помощники дотянули степень до 5+ — это тоже Критический Успех. Возвращает
 * строку карточки (пусто, если крита нет или он уже учтён в исходе) и запускает
 * скрипты «по Крит. Успеху» (Полимат и подобные), которые исход не стартовал —
 * без этого строка на карточке была, а скрипт молчал (62-3093, п.3).
 * Если крит уже был в исходе (натуральный 1–5 или 5+ без Ассистентов) —
 * скрипты в нём уже запущены, второй раз не зовём.
 * @param {object} actor тот же актор, что уходил в resolveKindOutcome
 * @param {object} outcome результат resolveKindOutcome
 * @param {{skill?:string, group?:string, specialty?:string}} skillCtx
 * @param {number} deg итоговая степень с Ассистентами
 * @returns {Promise<string>}
 */
export async function applyAssistedMasteryCrit(actor, outcome, skillCtx, deg) {
  if (outcome?.masteryCrit || outcome?.crit?.success) return "";
  if (!masteryCrit(actor, skillCtx, { success: outcome?.success, deg })) return "";
  // failure:false — успех не бывает Крит. Провалом; иначе скрипты «по Крит.
  // Провалу» (уже отработавшие в исходе при броске 96+) запустились бы второй раз.
  await runScriptTriggers(actor, outcome.scriptTriggers, { success: true, failure: false });
  return MASTERY_CRIT_LINE;
}

export async function resolveKindOutcome(actor, { baseEff, rv, ctx, combined, extended, opposed,
    opposedSelected = false, opposedSafeSelected = false, autoSuccess = false, autoFail: askedFail = [], successMul = 1, successAdd = 0, fixedDeg = null }) {
  // opposedSelected/opposedSafeSelected — сама галочка «Встречный», отдельно
  // от opposed (данные соперника): полтеста без Порога/Броска соперника
  // (сравнивается вручную позже) — всё равно Встречный тест по RAW, шапка
  // карточки и бонус Персональной Адаптации должны это видеть, даже когда
  // самого сравнения (opposedLine ниже) ещё не происходит.
  const oppSelected = !!opposed || opposedSelected;
  const oppSafe = opposed ? !!opposed.safe : opposedSafeSelected;
  // kindLabel — только для шапки карточки («Медицина · Комбинированный,
  // Расширенный»), список активных Видов через запятую, а не единственное
  // значение: их теперь может быть сколько угодно разом.
  const kindLabel = [
    combined ? "Комбинированный" : null,
    extended ? "Расширенный" : null,
    oppSelected ? (oppSafe ? "Безопасный встречный" : "Встречный") : null
  ].filter(Boolean).join(", ") || null;

  let eff = baseEff;
  // Personal Adaptation/Персональная Адаптация (Тзинч, wdbc-1rno): бонус
  // против КОНКРЕТНОЙ цели прошлых встречных тестов — диалог не может
  // показать его галочкой (вид теста выбирается уже ПОСЛЕ сбора модификаторов,
  // см. шапку rules/personal-adaptation.mjs), поэтому прибавляется прямо к
  // Порогу здесь же, своей строкой в карточке.
  let personalAdaptationLine = "";
  if (oppSelected && ctx?.targetActor
      && hasRuleFlag(actor, PERSONAL_ADAPTATION_CAPABILITY)) {
    const bonus = personalAdaptationBonusFor(
      actor.getFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG) ?? [], personalAdaptationKey(ctx.targetActor), game.time?.worldTime ?? 0);
    if (bonus > 0) {
      eff += bonus;
      // wdbc-fyvv: НЕ через rollStatLine — эта строка не тест-плашка, а важная
      // для игрока информация (за что и на сколько вырос Порог, персонаж
      // копил это скрытно), прятать её за наведением мыши неверно так же, как
      // и у combinedLine ниже.
      personalAdaptationLine = `<div class="roll-threshold">🧠 Персональная Адаптация: +${bonus} против ${esc(ctx.targetActor.name)} → Порог <b>${eff}</b></div>`;
    }
  }
  let combinedLine = "";
  // combinedAssistCount (wdbc-y9i8): у каждого столбца Комбинированного —
  // свой пул Ассистентов, но «+1 степень при Успехе» книга даёт за помощь
  // ИМЕННО тому тесту, что реально бросается (тому, чей Предел ниже) — не за
  // оба сразу. null здесь значит «нет отдельного второго столбца» — тогда
  // снаружи (_runTest) используется обычный assistCount, как раньше.
  let combinedAssistCount = null;
  // usedCharKey (wdbc-x1nz.2.2): та же логика, что у combinedAssistCount выше
  // — Характеристика столбца, чей Предел реально используется. По умолчанию
  // это ctx.char (столбец А/обычный тест); если у Комбинированного реально
  // бросается столбец Б (его Предел ниже), Сверхъестественная Характеристика
  // ниже (бонус степени и тай-брейк Встречного) должна смотреть на ЕГО
  // Характеристику, не на ctx.char — иначе Unnatural столбца Б молча
  // терялась бы.
  let usedCharKey = ctx?.char;
  if (combined) {
    // Явный Предел (даже 0 не вводят намеренно — 0 здесь «не задан»), иначе
    // характеристика по ключу; ключ не распознан — второй половины нет, порог
    // остаётся базовым, а не схлопывается в 0 с гарантированным провалом.
    const otherChar = actor.system.characteristics?.[combined.charKey] ?? null;
    const otherEff = combined.target || (otherChar ? Number(otherChar.total) || 0 : baseEff);
    eff = combinedThreshold(baseEff, otherEff);
    if (otherEff <= baseEff && combined.charKey) usedCharKey = combined.charKey;
    // label (wdbc-y9i8) — диалог второго столбца теперь знает точное имя
    // второго Навыка/Характеристики и передаёт его явно, вместо обратной
    // подстановки по charKey (та работала только для голой Характеристики —
    // «For.Lore (Astartes Implants)» под именем «Интеллект» книге не верна).
    const otherLabel = combined.label || CHARACTERISTICS[combined.charKey]?.label || combined.charKey;
    const unresolved = !combined.target && !otherChar && !combined.label
      ? ` <span class="roll-failure">(характеристика «${esc(combined.charKey || "—")}» не распознана — вторая половина не учтена)</span>` : "";
    if (typeof combined.assistCount === "number") combinedAssistCount = otherEff <= baseEff ? combined.assistCount : null;
    const bAssistNote = combined.assistCount
      ? ` <span class="roll-dlg-note">(Ассистенты: <b>${combined.assistCount}</b>${combinedAssistCount === combined.assistCount ? `, +${combined.assistCount} к степени` : ""})</span>`
      : "";
    combinedLine = `<div class="roll-threshold">🔗 Комбинированный: второй Предел <b>${otherEff}</b> (${esc(otherLabel)})${unresolved} → итоговый Порог <b>${eff}</b>${bAssistNote}</div>`;
  }

  const resolved = resolveTest(ctx);
  // Галочки «автопровал» из окна броска (Громыхающий Гигант: бесшумное передвижение).
  if (askedFail.length) resolved.autoFail = [...(resolved.autoFail ?? []), ...askedFail];
  // Автопровал от правила (wdbc-x1nz.2.89, эффект autoFail — Ослеплённый
  // «автоматически проваливает тесты на BS», «Раны и Урон», «Статусы»).
  // Сильнее autoSuccess: тот — про цель/обстоятельство, а этот — про то, что
  // бросающий физически не может выполнить тест. Степень провала — обычная,
  // если бросок и так выше Порога, иначе 1.
  // «Засчитывается только Критическим Успехом» (эффект critSuccessOnly —
  // Скрытые Узоры Ворона против Пси-Чутья): обычный Успех — Провал с 1 Провалом.
  const critGate = critSuccessOnlyFromRules(resolved.rules ?? [], resolved.ctx ?? ctx);
  const critOnlyMiss = critGate.length > 0 && !criticalOutcome(rv, resolved.crit).success;
  const autoFail = (resolved.autoFail ?? []).length > 0 || critOnlyMiss;
  if (critOnlyMiss && !(resolved.autoFail ?? []).length) resolved.autoFail = critGate;
  // Рок на Избегание, Экспертиза на прочее (rules/psy-arms.mjs).
  const outcome0 = otherFate(actor, testOutcome(rv, eff, { autoSuccess: autoSuccess && !autoFail, crit: resolved.crit }), resolved.ctx ?? ctx);
  const success = autoFail ? false : outcome0.success;
  // Минимум Провалов от правила (эффект autoFail.degrees, по умолчанию 1): если
  // бросок и так провален глубже — остаётся он, иначе берётся минимум.
  const autoFailDeg = Math.max(1, ...(resolved.autoFail ?? []).map(a => a.degrees || 1));
  // fixedDeg — столько Успехов даёт автоуспех (Логарифм Определённости: 3 за ЛД).
  const rawDeg = !autoFail ? (fixedDeg ?? outcome0.deg)
    : outcome0.success ? autoFailDeg : Math.max(outcome0.deg, autoFailDeg);
  const crit = criticalOutcome(rv, resolved.crit);
  const autoFailLine = autoFail
    ? `<div class="roll-threshold">⛔ Автопровал: ${resolved.autoFail.map(a => esc(a.label)).join(", ")}</div>`
    : outcome0.label ? `<div class="roll-threshold">🎲 ${esc(outcome0.label)}</div>` : "";
  // Строка автопровала едет вместе с critLine: её рисуют ВСЕ вызывающие
  // карточки (лист, Страх, Верховая езда), отдельного поля они не знают.
  // Автоуспех (Страх: Бесстрашный, Идолопоклонник, Пресыщенный, Ярость) — тест засчитан без оглядки на бросок:
  // заголовок «Критический Провал!» рядом с «Успех» противоречит. Сам crit остаётся для триггеров ниже.
  let critLine = autoFailLine + critLineHtml(autoSuccess && !autoFail ? { ...crit, failure: false } : crit);
  // Hypno-Scars / Гипно-Шрамы (Репликант): «при Критическом Провале теста I
  // впадает в Ступор на 1 Раунд». Сам бросок d100 здесь есть всегда — и при
  // автоуспехе тоже, чего книга и требует («бросать d100 даже для тестов I,
  // которые он проходит автоматически»). Обвязка — динамическим импортом:
  // combat/replicant.mjs тянет лист Состояний, а этот файл — чистый конвейер.
  // failUndo (task-e30b): что наложено сразу при броске — карточка хранит это, чтобы снять, если провал потом
  // засчитают успехом (rules/fail-undo.mjs).
  const failUndo = {};
  if (hypnoScarsStun(crit, ctx, hasRuleFlag(actor, HYPNO_SCARS))) {
    const { applyHypnoScarsStun } = await import("../combat/replicant.mjs");
    const stun = await applyHypnoScarsStun(actor);
    critLine += stun.html;
    if (stun.undo) failUndo.hypno = stun.undo;
  }
  // Сверхъестественная Характеристика (стр. 26, wdbc-y9i8): +1 Успех за
  // каждые полные 2 рейтинга Unnatural — но ТОЛЬКО на Успехе, и только по
  // Характеристике, которой реально бросали (usedCharKey — ctx.char, либо
  // Характеристика столбца Б Комбинированного, если реально используется её
  // Предел, см. usedCharKey выше, wdbc-x1nz.2.2). rating=0 у обычных
  // акторов — Math.floor даёт 0, unnaturalLine остаётся пустой, для всех
  // остальных тестов это no-op.
  const unnaturalRatingHere = success ? unnaturalRating(ctx?.actor, usedCharKey) : 0;
  const unnaturalBonus = unnaturalDegreeBonus(unnaturalRatingHere);
  // Бой Один На Один (Палач, rules/single-combat.mjs): +1 Успех на успешный
  // тест WS/S/A, пока на сцене ровно один враг в контакте без чужой подмоги.
  // Строка едет вместе с unnaturalLine — её рисует тот же лист.
  const singleCombatDeg = singleCombatBonus(actor, { success, charKey: usedCharKey });
  // Искусный (Adroit, Ренегат — rules/adroit.mjs): +1 Успех к успешному
  // тесту на выбранную Характеристику (usedCharKey — ей реально бросали).
  const adroitBonus = adroitDegreeBonus(ctx?.actor ?? actor, usedCharKey, success);
  // Латы Чародея (Броненосец): +½ AP торса к Успехам встречного W против психосилы.
  const sorcPlateDeg = sorcerersPlateDeg(ctx?.actor ?? actor, { success, ctx, charKey: usedCharKey });
  const unnaturalLine = (unnaturalBonus > 0
    ? `<div class="roll-threshold">🧬 Сверхъестественная Характеристика (${unnaturalRatingHere}): +${unnaturalBonus} ${_degWord(unnaturalBonus)}</div>`
    : "") + (singleCombatDeg ? singleCombatLine(actor, usedCharKey) : "") + (adroitBonus > 0
    ? `<div class="roll-threshold">🎯 Искусный (${esc(CHARACTERISTICS[usedCharKey]?.abbr ?? usedCharKey)}): +${adroitBonus} ${_degWord(adroitBonus)}</div>`
    : "") + (sorcPlateDeg > 0
    ? `<div class="roll-threshold">🛡️ Латы Чародея: +${sorcPlateDeg} ${_degWord(sorcPlateDeg)} (½ AP торса)</div>` : "");
  // failDegMod (wdbc-1rno: Sentient Cyst «+3 Провала при провале») — только
  // на провале, успешный тест не трогает; не может увести степень ниже 1
  // (та же граница, что testOutcome держит для success выше).
  // Множитель Успехов (successMul, 20.11.2026 — Кортекс Малагры «утраивает
  // Успехи на встречных тестах…»): только на Успехе, по всем Успехам теста
  // (с надбавками выше) и ДО сравнения встречного теста ниже — иначе
  // умножение ничего не решало бы. Ассистентов лист прибавляет позже.
  const mul = success ? Math.max(1, Math.floor(Number(successMul) || 1)) : 1;
  // Надбавка Успехов (successAdd, «Тактика Террора» +2) — только на Успехе, до множителя.
  const add = success ? Math.max(0, Math.floor(Number(successAdd) || 0)) : 0;
  const preMulDeg = success ? rawDeg + unnaturalBonus + singleCombatDeg + adroitBonus + sorcPlateDeg + add : 0;
  const uncappedDeg = success ? preMulDeg * mul : Math.max(1, rawDeg + (resolved.failDegExtra || 0));
  const successMulLine = (add > 0 ? `<div class="roll-threshold">➕ +${add} ${_degWord(add)} (отмеченное условие)</div>` : "") + (mul > 1
    ? `<div class="roll-threshold">✖ Успехи ×${mul}: ${preMulDeg} → <b>${uncappedDeg}</b></div>` : "");
  // Потолок Успехов (successDegMax, BONE-Head Огрина — тесты I): только на
  // Успехе, после надбавки Сверхъестественной Характеристики. Ассистентов
  // лист прибавляет позже и режет тем же degCap (sheets/actor-sheet.mjs).
  const degCap = success ? (resolved.successDegMax?.value ?? null) : null;
  const baseDeg = degCap != null ? Math.min(degCap, uncappedDeg) : uncappedDeg;
  const degCapLine = degCap != null
    ? `<div class="roll-threshold">${resolved.successDegMax.labels.map(l => esc(l)).join(", ")}${uncappedDeg > baseDeg ? ` — было бы ${uncappedDeg}` : ""}</div>`
    : "";
  // Автозапуск kind:"script" по Крит.Успеху/Провалу (wdbc-1rno: «Полимат»,
  // «Библиотека Акаши») — после того, как crit уже посчитан для ЭТОГО броска.
  // Мастерство (стр. 62): «5+ Успехов в тесте на выбранный Навык» считается
  // Критическим Успехом — для карточки и для скриптов по Крит.Успеху тоже.
  // Здесь степень без Ассистентов (их прибавляет лист позже); если Ассистенты
  // дотянули до 5, лист дорисовывает строку сам (sheets/actor-sheet.mjs).
  const masteryHit = !crit.success && masteryCrit(actor,
    { skill: ctx?.skill, group: ctx?.group, specialty: ctx?.specialty }, { success, deg: baseDeg });
  const critEff = masteryHit ? { ...crit, success: true } : crit;
  if (masteryHit) critLine += MASTERY_CRIT_LINE;
  await runScriptTriggers(actor, resolved.scriptTriggers, critEff);
  // «Провалил тест на N+ Провала» (wdbc-1rno.22, Инфернальная Воля) — по
  // ИТОГОВОЙ степени провала (baseDeg, с failDegMod внутри), после крита: часть
  // правил исключает Крит. Провал. Ошибка последствия не роняет сам бросок —
  // тот же принцип, что у авто-скриптов выше.
  critLine += await runFailDegreeTriggers(actor, { success, deg: baseDeg, crit: critEff }, ctx, failUndo);

  let extendedLine = "";
  if (extended) {
    const key = extendedTestKey(extended.label);
    const flagPath = `extendedTests.${key}`;
    const prev = actor.getFlag("warhammer-dbc", flagPath) || { accumulated: 0 };
    // Критический Провал отнимает 5–15 Успехов «по решению ГМа» (стр. 25; Разобрать h4nbw): по умолчанию
    // EXTENDED_CRIT_LOSS снимается сам, ГМ правит ±-полем панели «Расширенные тесты».
    const critLoss = !success && crit?.failure ? EXTENDED_CRIT_LOSS : 0;
    const gain = success ? baseDeg : -critLoss;
    const { accumulated, done } = applyGain(prev.accumulated, gain, extended.goal);
    // testKey (wdbc-nysl: панель «Расширенные тесты» на листе) — чем именно
    // бросали, чтобы «Переоткрыть» знал, какой Навык/Характеристику
    // предзаполнить, и чтобы игрок мог сменить их прямо в панели перед
    // повторным броском. skill есть только у теста Навыка (ctx.skill) —
    // характеристика тогда читается из ctx.char.
    const testKey = ctx?.skill ? `skill:${ctx.skill}` : (ctx?.char ? `char:${ctx.char}` : prev.testKey ?? null);
    await actor.setFlag("warhammer-dbc", flagPath, { accumulated, target: extended.goal, label: extended.label, testKey });
    extendedLine = `<div class="roll-threshold">📈 Расширенный «${esc(extended.label)}»: ${gain >= 0 ? "+" : "−"}${Math.abs(gain)} → Банк <b>${accumulated}</b>/${extended.goal}${done ? " — <b>ГОТОВО</b>" : ""}${
      critLoss ? ` · Критический Провал: −${critLoss} из Банка (ГМ может поправить до 5–15 полем «±» на панели)` : ""}</div>`;
  }

  let opposedLine = "";
  if (opposed) {
    // unnatural (стр. 26, wdbc-y9i8): «моя» сторона — свой актор/своя
    // Характеристика (usedCharKey — та же, что и у бонуса степени выше,
    // wdbc-x1nz.2.2: ctx.char либо столбец Б Комбинированного, если реально
    // используется его Предел), всегда известны. «Их» сторона — только если
    // opposed.unnatural пришло от вызывающего кода (авто-встречный со
    // знакомым opponentActor, галочка в диалоге при ручном вводе, или ответ
    // соперника-игрока) — без этого поля тай-брейк просто не сработает,
    // как и до этой правки.
    const mine = { deg: baseDeg, success, threshold: eff, unnatural: hasUnnaturalCharacteristic(actor, usedCharKey),
                   noUnnaturalTie: singleCombatNoUnnaturalTie(actor, usedCharKey) };
    const theirsOutcome = testOutcome(opposed.roll, opposed.threshold);
    const theirs = { ...theirsOutcome, threshold: opposed.threshold, unnatural: !!opposed.unnatural };
    // Egomania/Эгомания (Слаанеш, wdbc-1rno): «автоматически побеждает в
    // любом встречном тесте против социальных взаимодействий» — actor здесь
    // всегда бросающий («моя» сторона сравнения), соперник в этом пути
    // (NPC-автобросок) даже не несёт своего документа, только Порог/бросок —
    // проверить его собственную Эгоманию здесь физически нечем.
    const result = egomaniaOverrideResult(actor, ctx?.skill,
      "mine", resolveOpposed(mine, theirs, { safe: !!opposed.safe }));
    const winnerLabel = result.winner === "mine" ? "Вы побеждаете"
      : result.winner === "theirs" ? "Соперник побеждает" : "Ничья — решает ГМ";
    const unnaturalNote = result.unnaturalTieBreak
      ? ` <span class="roll-dlg-note">(🧬 Сверхъестественная Характеристика уравняла исход)</span>` : "";
    opposedLine = `<div class="roll-threshold">⚔ ${winnerLabel}${result.winner ? `, margin <b>${result.margin}</b>` : ""}${unnaturalNote}</div>`;

    // «После КАЖДОГО встречного теста» — растёт независимо от исхода выше
    // (книга не говорит «после победы»), поэтому запись безусловна.
    if (ctx?.targetActor && hasRuleFlag(actor, PERSONAL_ADAPTATION_CAPABILITY)) {
      const cap = personalAdaptationCap(actor.system?.corruptionBonus);
      const nextList = nextPersonalAdaptationBonuses(
        actor.getFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG) ?? [], personalAdaptationKey(ctx.targetActor),
        game.time?.worldTime ?? 0, cap);
      await actor.setFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG, nextList);
    }
  }

  // degCapLine едет в unnaturalLine: вызывающие карточки уже рисуют её рядом
  // со степенью, отдельного поля они не знают (как autoFailLine в critLine).
  return { eff, success, deg: baseDeg, crit: critEff, masteryCrit: masteryHit, scriptTriggers: resolved.scriptTriggers ?? [],
           critLine, kindLabel, combinedLine, combinedAssistCount,
           failUndo: Object.keys(failUndo).length ? failUndo : null,
           personalAdaptationLine, extendedLine, opposedLine, unnaturalLine: unnaturalLine + successMulLine + degCapLine,
           degCap, degCapLine };
}
