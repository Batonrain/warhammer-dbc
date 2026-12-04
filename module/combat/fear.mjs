// module/combat/fear.mjs
// ════════════════════════════════════════════════════════════════════════
//  Тест Страха / Ментальной Травмы. Вынесено из actor-sheet.mjs (по образцу
//  defense.mjs) — свободные функции, а не методы листа, чтобы кнопка
//  бесплатного переброса (см. ниже) могла вызвать их из hooks.mjs.
// ════════════════════════════════════════════════════════════════════════

import { FEAR_RATINGS, SHOCK_TABLE, TRAUMA_TABLE, lookupTable } from "../constants/fear-tables.mjs";
import { _degWord, esc }                               from "../helpers/utils.mjs";
import { rollIcon }                                from "../constants/roll-icons.mjs";
import { ruleFlagLabels, hasRuleFlag }             from "../rules/flags.mjs";
import { hasTalentCapability, hasAbility } from "../rules/ability-by-key.mjs";
import { isRuleUsageUsed }                         from "../apps/game-session.mjs";
import { resolveKindOutcome }                      from "../rules/kind-outcome.mjs";
import { rollD100WithReroll }                      from "../rules/test-kind-widget.mjs";
import { conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { autoTestMods } from "../rules/roll-mods.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { TEST_CHAR_FLAG } from "../rules/beyond-human.mjs";
// Пилюли крит-таблиц (wdbc-xql6) карточке Шока больше не нужны: строка
// применяется сама (applyShockRow), кнопка лишь задвоила бы Без сознания.
import { deathButtonHtml } from "./crit-effect-parser.mjs";
import { applyConditionWithDuration, clearConditionDuration } from "./condition-effects.mjs";
import { activeShock, shockFlagPatch, shockRecoveryBlock, SHOCK_FLAG, SHOCK_SCENE_FLAG,
         SHOCK_HALF_ACTION_FLAG, MACHINE_MIND_FLAG } from "../rules/shock.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { rollMoraleTest }                          from "../rules/morale-test.mjs";
import { applyLordOfExoditesFailPenalty }          from "./lord-of-exodites.mjs";
import { infernalWillReduction, infernalWillShockTotal } from "../rules/infernal-will.mjs";
import { mindKillerShockReduction } from "../rules/mind-killer.mjs";
import { failUndoOf, failUndoLabels, FAIL_UNDO_SETTLED_FLAG, FAIL_UNDO_FLAG, cardFailUndo } from "../rules/fail-undo.mjs";
import { cardOnceUsed, markCardOnce } from "./card-once.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }            from "../constants/skills.mjs";
import { fearIgnore, FEAR_IGNORE_LABELS }          from "../rules/fear-ignore.mjs";
import { moraleAutoPass }                          from "../rules/morale-auto.mjs";
import { voidRerollsMorale, voidStripsMoraleAuto } from "../rules/null-zones.mjs";
import { pariahVoidMoraleReroll }                  from "../rules/pariah-morale.mjs";
import { JADED_CAP }                               from "../rules/courage-talents.mjs";
import { INFERNAL_FAMILIARITY_CAP }                from "../rules/defiance-talents.mjs";
import { stampedeNoteHtml }                        from "../rules/stampede.mjs";

/** Возможность «Абсолютная вера в прошлое» (Мир-кладбище). */
export const FAITH_FLAG = "fear.faithInThePast";

/** Полный иммунитет к Страху — автоуспех любого теста Страха (wdbc-m7we). */
export const FEAR_IMMUNE_FLAG = "fear.immune";

/** Флаг актора: наибольший рейтинг Страха, против которого уже был тест в этой сцене. */
export const FEAR_FACED_FLAG = "fearFacedRating";

/**
 * «Новая сцена»/«Конец сессии» — забыть пройденные тесты Страха и штраф Шока
 * «до конца сцены» (стр. 53). Несвязанные токены хранят флаги в своём
 * дельта-акторе, которого нет в game.actors, — поэтому обходятся и токены
 * текущей сцены.
 */
export async function clearFearSceneState() {
  const actors = new Set(game.actors ?? []);
  for (const t of canvas?.scene?.tokens ?? []) if (t.actor) actors.add(t.actor);
  for (const a of actors) {
    for (const key of [FEAR_FACED_FLAG, SHOCK_SCENE_FLAG]) {
      if (a.getFlag?.("warhammer-dbc", key)) await a.unsetFlag("warhammer-dbc", key);
    }
  }
}

/**
 * Тест Страха (1d100 + 10×Провалы−1 − Infamy → таблица Шока при провале).
 * ratingKey — ключ FEAR_RATINGS. properties.demon + провал → карточка
 * получает кнопку ОДНОГО бесплатного переброса; opts.free помечает, что
 * ЭТОТ вызов — уже сам такой переброс, поэтому повторно кнопку не даём
 * (одна бесплатная попытка на тест, не бесконечная цепочка).
 */
export async function _executeFearRoll(actor, ratingKey, type, infamy, mod, properties = {}, opts = {}) {
  // «Страх и Машины» (стр. 53): машина без свободы воли бросает на Int.
  const charKey = fearChar(actor);
  const wp = actor.system.characteristics[charKey]?.total ?? 0;
  // Все пути «игнорировать Страх» — одним местом, rules/fear-ignore.mjs:
  //  • Стальное Сердце (Мутация, wdbc-tsz6): все рейтинги Страха на 1 меньше
  //    настоящего, на 0 — автоуспех. 4 god-гейтнутые субмутации (доп. −1
  //    против конкретных типов целей) не реализованы — сюда не доходит
  //    категория источника, только числовой рейтинг;
  //  • память сцены (стр. 53): «один тест на Страх в Ход — против
  //    сильнейшего источника, и до конца сцены все прочие источники равного
  //    или меньшего рейтинга игнорируются». Сравнивается настоящий рейтинг,
  //    не пониженный Стальным Сердцем; переброс Демона (opts.free) — тот же
  //    тест, не новая встреча;
  //  • Инфернальное Знакомство (Талант, 3-defiance): против демона рейтинг на 1
  //    меньше (rules/fear-ignore.mjs), на 0 — автоуспех;
  //  • автоуспех Важного по Infamy или своему Страху (стр. 53) — ниже, в autoPass.
  // properties.unignorable — «не может игнорировать этот Страх» (Затронутый
  // Варпом, субмутация 1, wdbc-1rno.26; ставит диалог sheets/tabs/
  // disorders.mjs) — снимает все три. Едет в properties, а не в opts, чтобы
  // бесплатный переброс Демона (hooks.mjs, ctx.properties) получил его сам.
  const important = type === "important";
  const faced = Number(actor.getFlag?.("warhammer-dbc", FEAR_FACED_FLAG)) || 0;
  const infernalFamiliar = !!properties.demon && hasTalentCapability(actor, INFERNAL_FAMILIARITY_CAP);
  const ignore = fearIgnore({
    rating: ratingKey, important, infamy, faced,
    ownFear: Number(actor.system.fearRating) || 0,
    steelHeart: hasRuleFlag(actor, "mutation.heartOfSteel"),
    // Инфернальное Знакомство: «всех демонов» — источник отмечен галочкой «Демон».
    infernal: infernalFamiliar,
    free: !!opts.free, unignorable: !!properties.unignorable
  });
  const r  = FEAR_RATINGS[ignore.rating] || FEAR_RATINGS[1];
  const ratingMod = important ? r.important : r.normal;

  if (ignore.skip) {
    await postTestCard(actor, {
      title: `Тест Страха — ${esc(actor.name)}`,
      outcome: `<span class="roll-success">Не требуется — в этой сцене уже был тест против Страха ${faced}</span>`,
      lines: [`<div class="roll-threshold">Источники Страха ${Number(ratingKey)} и ниже до конца сцены игнорируются.</div>`]
    });
    return;
  }
  // Память только растёт: неигнорируемый Страх 3 после теста против Страха 4
  // проходит мимо памяти сцены и не должен понижать её до 3.
  if (!opts.free && Number(ratingKey) > faced) await actor.setFlag?.("warhammer-dbc", FEAR_FACED_FLAG, Number(ratingKey));
  // Вид теста/Кубик/Крит из диалога (rules/test-kind-widget.mjs) — только у
  // самого первого броска; бесплатный переброс Демона (opts.free) идёт уже
  // Базовым тестом без tk, это отдельная книжная механика, не общий Кубик.
  const tk = opts.tk || {};
  // Штрафы состояния тела (Усталость и прочее) — из конвейера. Тест Страха
  // это тест Морали по книге, отсюда morale:true (та же область, что читает
  // resolveTest ниже при разборе исхода).
  //
  // Именно autoMods, а НЕ collectTestMods: галочки правил у Страха уже свои —
  // их показывает диалог (sheets/tabs/disorders.mjs::openFearDialog) и
  // складывает в `mod`. Общий сбор добавил бы отмеченную галочку второй раз.
  // fearTest — тег именно Страха (не Запугивания/Пыток/Подавления): на него
  // даёт +10 Талант Сопротивление (Fear), rules/resilience-talents.mjs.
  // Radiant Presence/Блистательное Присутствие (Sahara 3-ac78, 19.10.2026):
  // та же галочка диалога, что остальные свойства — properties.radiantPresence,
  // не отдельный сбор (иначе задвоило бы, как и у остальных галочек здесь).
  const ruleMods = autoTestMods(actor, { kind: "skill", char: charKey, morale: true, fearTest: true, radiantPresence: !!properties.radiantPresence });
  const baseEff  = wp + ratingMod + mod + (tk.difficulty || 0) + ruleMods.total;
  // Саркофаг Дредноута (стр. 57, wdbc-drn): пилот, отключённый от чувств,
  // автоматически проходит тесты Страха независимо от Infamy.
  // fear.immune — ОБЩЕЕ имя иммунитета к Страху, которое может выдать любой
  // предмет (wdbc-m7we). До него иммунитет умела только одна подсистема
  // (Саркофаг Дредноута), и Дар «Инфернальная Воля» обещал его текстом, а
  // система всё равно требовала тест. Читатель был, не хватало имени.
  //
  // Отличие от «Стального Сердца» выше: то лишь снижает воспринимаемый
  // рейтинг на 1, и Страх 3 остаётся Страхом 2 — тест по-прежнему нужен.
  // Иммунитет — не «игнорирование» (rules/fear-ignore.mjs), поэтому
  // «нельзя игнорировать» его не снимает.
  //
  // Infamy и собственный Страх (стр. 53) — привилегия Важных персонажей: оба
  // условия стоят в одной фразе с ними; считает их fearIgnore выше.
  // Into the Jaws of Hell/В Самое Пекло (Sahara 3-ac78, 19.10.2026) — та же
  // галочка диалога, решение стола: рядом сражается командующий с Талантом.
  // Ярость (Frenzy, стр. 62): «автоматически проходит тесты Морали» — тест
  // Страха это тест Морали (morale:true выше), поэтому тоже без броска.
  // Бесстрашный и Идолопоклонник (кумир рядом) — тот же автопроход Морали, что
  // у Ярости (rules/morale-auto.mjs). Пресыщенный (Sahara 3-scope): галочка
  // «Земной ужас» в окне Страха (properties.mundaneHorror) — только у носителя
  // Таланта; сверхъестественные ужасы «пугают как обычно», их различает стол.
  const moraleAuto = moraleAutoPass(actor);
  const jadedAuto = !!properties.mundaneHorror && hasTalentCapability(actor, JADED_CAP);
  // Пустота Парии (task-1452): псайкер или демон в ауре «игнорирует любые
  // эффекты, что позволяли бы им проходить эти тесты автоматически» — весь
  // список ниже не действует (Ярость/Бесстрашный гасит уже moraleAutoPass).
  const voidNoAuto = voidStripsMoraleAuto(actor);
  const autoPass = !voidNoAuto && (ignore.autoPass
                   || !!moraleAuto
                   || jadedAuto
                   || hasRuleFlag(actor, "sarcophagus.autoPassFear")
                   // «Извне» (Медуза) — и по имени: старая копия без ключа (приёмка #581).
                   || hasAbility(actor, FEAR_IMMUNE_FLAG, "Извне", "trait")
                   || !!properties.intoTheJawsOfHell);
  const autoParts = [];
  if (moraleAuto && moraleAuto.by !== "rage") autoParts.push(moraleAuto.label);
  if (voidNoAuto) autoParts.push("🕳 Пустота Парии: автоуспехи Морали не действуют");
  if (jadedAuto) autoParts.push("Пресыщенный: земной ужас — автоуспех");
  // Видимая причина сниженного рейтинга: иначе игрок видит «Страх 1» у демона Страха 2.
  if (infernalFamiliar && !properties.unignorable) {
    autoParts.push(`Инфернальное Знакомство: демон — Страх ${Number(ratingKey)} → ${Math.max(0, ignore.rating)}${ignore.autoPass && ignore.rating <= 0 ? ", тест не нужен" : ""}`);
  }
  // Видимая причина: игрок с Infamy 60 иначе не поймёт, почему автоуспеха нет.
  const ignoreNote = ignore.cancelled.length
    ? `<div class="roll-threshold">Этот Страх нельзя игнорировать — не действуют: ${ignore.cancelled.map(k => FEAR_IGNORE_LABELS[k]).join(", ")}.</div>`
    : "";

  const reroll = tk.reroll || null;
  // Пустота Парии (task-1452): успешный тест Морали перебрасывается. Успех
  // судится по базовому Порогу — надбавки Комбинированного/Адаптации ниже
  // к тесту Страха не приходят.
  const { roll, rv, rolls, rerollNote } = await pariahVoidMoraleReroll(
    await rollD100WithReroll(reroll), baseEff, voidRerollsMorale(actor));

  const outcome = await resolveKindOutcome(actor, {
    baseEff, rv, combined: tk.combined, extended: tk.extended, opposed: tk.opposed,
    ctx: { actor, kind: "skill", char: charKey, morale: true, fearTest: true }, autoSuccess: autoPass
  });
  const { eff, success, deg } = outcome;
  const dof      = success ? 0 : deg;
  const allRolls = [roll];
  let shockHtml  = "";
  let shockUndo  = null;
  let moraleUndo = null;
  // Благородство Обязывает (Герольд, core-13 п.4): провал Страха гасит Архетип.
  if (!success) (await import("../apps/mechanics.mjs")).noblesseObligeFailed(actor, "Страх").catch(e => console.error(e));
  if (!success) {
    const sRoll = await new Roll("1d100").evaluate(); allRolls.push(sRoll);
    // Infamy вычитают только Важные персонажи (стр. 53).
    const shockInfamy = important ? infamy : 0;
    // Убийца Разума: −½I от броска Шока (rules/mind-killer.mjs).
    const mindKiller = mindKillerShockReduction(actor);
    const total = sRoll.total + 10 * (dof - 1) - shockInfamy - mindKiller;
    if (total <= 0) {
      shockHtml = `<div class="roll-outcome"><span class="roll-success">${rollIcon("shield","#4dffa6")}Шок предотвращён (${mindKiller ? "Infamy, Убийца Разума" : "Infamy"})</span></div>`;
    } else {
      const row = lookupTable(SHOCK_TABLE, total);
      shockHtml = `<div class="roll-damage-section">
        <div class="roll-damage-label">Шок (${sRoll.total}${dof > 1 ? ` +${10 * (dof - 1)}` : ""}${shockInfamy ? ` −${shockInfamy}` : ""}${mindKiller ? ` −${mindKiller} Убийца Разума` : ""} = ${total}):</div>
        <div class="roll-threshold">${row?.text ?? "—"}</div>
        ${/* Сегодня ни одна строка Шоковой таблицы смерть напрямую не
             утверждает — это закреплено сторожем (test/combat/crit-effect-
             parser.test.mjs, «Шоковая таблица: …только условная»), и вызов
             ниже возвращает пустую строку. Он остаётся намеренно (wdbc-e9e):
             SHOCK_TABLE — данные, а не код, и если в неё когда-нибудь попадёт
             безусловно смертельная строка, кнопка появится сама. Обратное —
             убрать вызов — означало бы, что такую строку заметят только за
             столом. */""}
        ${row?.text ? deathButtonHtml(row.text, actor.uuid) : ""}</div>`;
      // Строка Шока применяется сама (rules/shock.mjs) — ГМу остаётся
      // только то, чего система не видит: путь к побегу, ближайшая цель.
      const applied = await applyShockRow(actor, row);
      shockHtml += applied.html;
      shockUndo = applied.undo;
    }
  }
  await applyLordOfExoditesFailPenalty(actor, { dof, usedReroll: !!reroll });
  // Страх — тест Морали: провал снимает Командование (combat/command-state.mjs).
  if (!success) {
    const { handleMoraleFailure } = await import("./command-state.mjs");
    moraleUndo = await handleMoraleFailure(actor);
    // Затоптать (Stampede): провал теста Воли → безумная скачка; только подсказка
    // Мастеру (rules/stampede.mjs). Машина без свободы воли тестирует Int, не Волю.
    if (charKey === "wp") shockHtml += stampedeNoteHtml(actor);
  }
  // 5+ степеней провала Страха → Ментальная Травма (в конце сцены)
  if (!success && dof >= 5) {
    shockHtml += `<div class="roll-threshold" style="margin-top:4px;color:#9a0000;font-weight:bold;">5+ степеней провала — в конце сцены пройдите тест Ментальной Травмы (кнопка «Травма»).</div>`;
  }

  // «Абсолютная вера в прошлое» (Мир-кладбище): при провале владелец может
  // потратить Очко Судьбы/Бесчестья и считать тест пройденным с 1 успехом,
  // получив 1 Порчи. Решение принимается ПОСЛЕ броска, поэтому это кнопка в
  // карточке, а не галочка в диалоге. Один раз за столкновение — метку ставит
  // обработчик в hooks.mjs, сбрасывает «Новая сцена» (apps/game-session.mjs).
  const faithLabel = (!success && !isRuleUsageUsed(actor, FAITH_FLAG))
    ? ruleFlagLabels(actor, FAITH_FLAG)[0] : null;
  const faithCtx = faithLabel ? { actorId: actor.id, actorUuid: actor.uuid, label: faithLabel } : null;
  // Что отменить, если провал потом станет успехом (переброс Демона, «Вера
  // в прошлое»): наложенный Шок и потерянное Командование.
  const failUndo = (shockUndo || moraleUndo || outcome.failUndo)
    ? { shock: shockUndo, morale: moraleUndo, ...(outcome.failUndo ?? {}) } : null;

  const canReroll = !!properties.demon && !success && !opts.free;
  // Командир может поднять бойца Запугиванием (core-14 п.9, combat/commander-rescue.mjs).
  const { commanderRescueFlag, commanderRescueHtml } = await import("./commander-rescue.mjs");
  const rescue = success ? null : commanderRescueFlag(actor, { dof, kind: "fear", failUndo });
  shockHtml += commanderRescueHtml(rescue);
  await _postFearMsg(actor, "Тест Страха", r.label, wp, ratingMod + mod, rv, eff, success, dof, shockHtml, allRolls, {
    commanderRescue: rescue,
    properties, rerollCtx: canReroll ? { ratingKey, type, infamy, mod, failUndo } : null,
    faithCtx: faithCtx ? { ...faithCtx, failUndo } : null, charLabel: charKey === "int" ? "Int" : "W", testChar: charKey || "wp",
    // Переброс за Очко (меню Очков, hooks.mjs) и «+10» снимают Шок/Командование по общему флагу отката
    // карточки (rules/fail-undo.mjs) — раньше откат был только у Демона, «Веры» и командира (возврат QA 30.11).
    failUndo: cardFailUndo(actor, failUndo),
    rerollNote, critLine: outcome.critLine, kindLabel: outcome.kindLabel,
    combinedLine: outcome.combinedLine, extendedLine: outcome.extendedLine, opposedLine: outcome.opposedLine,
    difficulty: tk.difficulty || 0, ruleParts: [...ruleMods.parts, ...autoParts], ignoreNote
  });
}

/**
 * Заводит след активной Травмы — предмет mentalTrauma, без дублей по тексту.
 *
 * Имя предмета обрезается: строка таблицы бывает в несколько предложений, а в
 * списке нужна подпись. Полный текст лежит в описании.
 */
export async function createTraumaItem(actor, row) {
  const text = String(row?.text ?? "").trim();
  if (!text) return null;
  if (actor.items.some(i => i.type === "mentalTrauma" && i.system?.description === text)) return null;
  const label = text.length > 60 ? text.slice(0, 57) + "…" : text;
  const [item] = await actor.createEmbeddedDocuments("Item", [{
    name: label, type: "mentalTrauma",
    // Всегда W+0: в таблице Травмы своего модификатора теста нет, в отличие
    // от Расстройств.
    system: { description: text, testChar: "wp", testMod: 0 }
  }]);
  return item;
}

/** Тест Ментальной Травмы (W+0) → при провале таблица Травмы. Без Демона. */
export async function _executeTraumaRoll(actor, mod = 0, tk = {}) {
  const wp   = actor.system.characteristics.wp?.total ?? 0;
  // Тот же autoMods, что у теста Страха выше, и по той же причине: галочки
  // приходят из диалога в `mod`. Ментальная Травма — не тест Морали по книге
  // (в отличие от Страха и выхода из Шока), поэтому morale здесь не ставится.
  const ruleMods = autoTestMods(actor, { kind: "skill", char: "wp", mentalTrauma: true });
  const baseEff = wp + mod + (tk.difficulty || 0) + ruleMods.total;

  const reroll = tk.reroll || null;
  const { roll, rv, rolls, rerollNote } = await rollD100WithReroll(reroll);

  const outcome = await resolveKindOutcome(actor, {
    baseEff, rv, combined: tk.combined, extended: tk.extended, opposed: tk.opposed,
    ctx: { actor, kind: "skill", char: "wp", mentalTrauma: true }
  });
  const { eff, success, deg } = outcome;
  const dof  = success ? 0 : deg;
  const allRolls = [roll];
  let traumaHtml = "";
  if (!success) {
    const tRoll = await new Roll("1d100").evaluate(); allRolls.push(tRoll);
    const total = tRoll.total + 10 * (dof - 1);
    const row   = lookupTable(TRAUMA_TABLE, total);
    traumaHtml = `<div class="roll-damage-section">
      <div class="roll-damage-label">Травма (${tRoll.total}${dof > 1 ? ` +${10 * (dof - 1)}` : ""} = ${total}):</div>
      <div class="roll-threshold">${row?.text ?? "—"}</div></div>`;
    // Провал оставляет постоянный след. Без него «Подавление Травмы» на
    // вкладке Показатели не знало бы, что тестировать: раньше результат
    // просто падал в чат и исчезал.
    await createTraumaItem(actor, row);
  }
  const sub = mod ? `тест W${mod >= 0 ? "+" : ""}${mod}` : "тест W+0";
  await _postFearMsg(actor, "🧠 Ментальная Травма", sub, wp, mod, rv, eff, success, dof, traumaHtml, allRolls, {
    rerollNote, critLine: outcome.critLine, kindLabel: outcome.kindLabel,
    combinedLine: outcome.combinedLine, extendedLine: outcome.extendedLine, opposedLine: outcome.opposedLine,
    difficulty: tk.difficulty || 0, ruleParts: ruleMods.parts
  });
}

/** Характеристика тестов Страха и Шока: машина без свободы воли — Int (стр. 53). */
export function fearChar(actor) {
  return hasRuleFlag(actor, MACHINE_MIND_FLAG) ? "int" : "wp";
}

const UNIT_WORDS = { rounds: "Раундов", hours: "часов" };

/**
 * Применить строку таблицы Шока (стр. 53) — данные SHOCK_TABLE[].effect.
 * Возвращает html-строки для карточки и «откат» — что именно наложено, чтобы
 * бесплатный переброс Демона и «Вера в прошлое» могли это снять: оба
 * превращают проваленный тест в пройденный уже ПОСЛЕ броска Шока.
 */
export async function applyShockRow(actor, row) {
  const eff = row?.effect ?? {};
  const undo = { conditions: [], halfAction: false, sceneChanged: false,
                 prevScene: actor.getFlag?.("warhammer-dbc", SHOCK_SCENE_FLAG) ?? null };
  const notes = [];
  const patch = shockFlagPatch(actor, eff);
  if (eff.shocked) {
    const fields = conditionApplyFields("shocked", null, actor);
    if (Object.keys(fields).length) { Object.assign(patch, fields); undo.conditions.push("shocked"); }
    else delete patch[`flags.warhammer-dbc.${SHOCK_FLAG}`];   // иммунитет к Шоку
  }
  undo.halfAction = `flags.warhammer-dbc.${SHOCK_HALF_ACTION_FLAG}` in patch;
  undo.sceneChanged = `flags.warhammer-dbc.${SHOCK_SCENE_FLAG}` in patch;
  if (Object.keys(patch).length) await actor.update(patch);
  const shockedNow = undo.conditions.includes("shocked");

  for (const [key, formula, unit] of [["unconscious", eff.unconscious, "rounds"],
                                      ["helpless", eff.helpless, "rounds"],
                                      ["helpless", eff.catatonia, "hours"]]) {
    if (!formula) continue;
    const r = await new Roll(formula).evaluate();
    if (await applyConditionWithDuration(actor, key, { value: r.total, unit })) {
      undo.conditions.push(key);
      notes.push(`${key === "unconscious" ? "Без сознания" : "Беспомощен"}: <b>${r.total}</b> ${UNIT_WORDS[unit]} (${formula}) — снимется само`);
    }
  }
  if (undo.halfAction) notes.push("В следующий Ход — только 1 ОД (одно Полудействие)");
  if (shockedNow && eff.penalty) notes.push(`${eff.penalty} ко всем тестам, кроме T, пока в Шоке — учитывается само`);
  if (shockedNow && eff.apLock) notes.push("Не может действовать, пока в Шоке — ОД и Реакции 0");
  if (shockedNow && eff.fleeing) notes.push("Нет пути к побегу — галочка «😨 Шок: нет пути к побегу» (−20) в диалогах тестов");
  if (shockedNow && eff.noFirstTurn) notes.push("В первый Ход Шока оправиться нельзя — напоминание придёт Ходом позже");
  if (eff.scenePenalty) notes.push(`${eff.scenePenalty} ко всем тестам${eff.sceneAllTests ? "" : ", кроме T,"} до конца сцены — учитывается само`);
  let html = notes.length
    ? `<div class="roll-threshold">${notes.map(n => `• ${n}`).join("<br>")}</div>` : "";
  if (eff.heartAttack) {
    html += `<div class="roll-defense-btns">
      <button class="wh-shock-heart-btn" type="button" data-actor-uuid="${actor.uuid}">${rollIcon("skull", "#ff6b6b")} Тест T+0 — сердечный приступ</button>
    </div>`;
  }
  return { html, undo };
}

/**
 * Инфернальная Воля (Общие мутации, d100 44; wdbc-1rno.22): тест Навыка
 * провален на 4+ Провала (не Крит.) — бросок по таблице Шока. Зовёт общий
 * триггер «N+ Провала» из rules/kind-outcome.mjs (FAIL_DEGREE_HANDLERS),
 * строка уходит в карточку проваленного теста вместе с critLine.
 *
 * Отличия от Шока после теста Страха (_executeFearRoll выше), по решениям
 * владельца 02.10.2026: Infamy не вычитается; вместо неё — снижение на Cor
 * (rules/infernal-will.mjs::infernalWillReduction), автоматическое; строки
 * про «источник Страха» применяются как есть, источник — предмет
 * проваленного теста. Откат (task-e30b): `undo` от applyShockRow уходит в
 * outcome.failUndo (rules/kind-outcome.mjs) → флаг карточки → снимается, если
 * провал позже засчитан успехом (revertCardFailure). Состояния, уже висевшие до этого
 * броска (Шок после Страха и т.п.), откат не снимает. Не покрыто: переброс, который
 * провалился снова, нового Шока не бросает (переброс идёт мимо общего исхода) —
 * оба пробела записаны в label mutation.infernalWill (constants/capabilities.mjs).
 *
 * @param {Actor} actor
 * @param {{deg:number, ctx?:{skill?:string, group?:string, specialty?:string}}} info
 * @returns {Promise<string>} html для карточки теста
 */
export async function rollInfernalWillShock(actor, info = {}) {
  return (await rollInfernalWillShockDetailed(actor, info)).html;
}

/**
 * То же, что rollInfernalWillShock, но вместе с откатом наложенной строки Шока.
 * @returns {Promise<{html:string, undo:?object}>}
 */
export async function rollInfernalWillShockDetailed(actor, { deg, ctx = {} } = {}) {
  const reduction = infernalWillReduction(actor, ctx);
  const sRoll = await new Roll("1d100").evaluate();
  const mindKiller = mindKillerShockReduction(actor);
  const total = infernalWillShockTotal(sRoll.total, deg, reduction.value) - mindKiller;
  const fails = Math.max(1, Number(deg) || 1);
  const formula = `${sRoll.total}${fails > 1 ? ` + ${10 * (fails - 1)}` : ""}${reduction.value ? ` − ${reduction.value}` : ""}${mindKiller ? ` − ${mindKiller} (Убийца Разума)` : ""} = ${total}`;
  const head = `<div class="roll-damage-label">🜏 Инфернальная Воля — ${fails} ${_degWord(fails)} теста Навыка, бросок Шока (${formula}):</div>`;
  // Подпись снижения — всегда, и при нуле: «Навык не дружественный» объясняет,
  // почему Cor не помог.
  const why = `<div class="roll-threshold">${esc(reduction.label)}</div>`;
  if (total <= 0) {
    return { html: `<div class="roll-damage-section">${head}${why}
      <div class="roll-outcome"><span class="roll-success">${rollIcon("shield","#4dffa6")}Шок предотвращён (Cor)</span></div></div>`, undo: null };
  }
  const row = lookupTable(SHOCK_TABLE, total);
  // Q-6: «источник Страха» строк 41–60/81–100 — то, на чём персонаж провалил тест.
  const skillDef = SKILLS_DEF[ctx.skill] ?? GROUP_SKILLS_DEF[ctx.group];
  const skillLabel = skillDef ? `${skillDef.label}${ctx.specialty ? `: ${ctx.specialty}` : ""}` : "";
  const sourceNote = /источник/i.test(row?.text ?? "")
    ? `<div class="roll-threshold">Источник Страха — предмет проваленного теста${skillLabel ? ` (${esc(skillLabel)})` : ""}.</div>` : "";
  // Что уже висело до этого броска, откат не трогает: персонаж, бывший в Шоке после Страха, не должен
  // потерять его вместе с новым, когда провал засчитают успехом (applyShockRow кладёт в undo всё наложенное).
  const before = Object.fromEntries(["shocked", "unconscious", "helpless"].map(k => [k, !!actor.system?.conditions?.[k]]));
  const applied = await applyShockRow(actor, row);
  const undo = applied.undo
    ? { ...applied.undo, conditions: (applied.undo.conditions ?? []).filter(k => !before[k]) } : null;
  return {
    html: `<div class="roll-damage-section">${head}${why}
    <div class="roll-threshold">${row?.text ?? "—"}</div>${sourceNote}
    ${row?.text ? deathButtonHtml(row.text, actor.uuid) : ""}</div>${applied.html}`,
    undo
  };
}

/**
 * Проваленный тест Страха засчитан пройденным (переброс Демона, «Вера в
 * прошлое») — снять Шок и вернуть потерянное Командование.
 */
export async function revertFearFailure(actor, failUndo) {
  if (!failUndo) return;
  await revertShock(actor, failUndo.shock);
  // Последствия общего исхода любого теста (task-e30b): Шок Инфернальной Воли и Ступор Гипно-Шрамов.
  await revertShock(actor, failUndo.infernalWillShock);
  await revertShock(actor, failUndo.hypno);
  if (failUndo.morale) {
    const { revertMoraleFailure } = await import("./command-state.mjs");
    await revertMoraleFailure(failUndo.morale);
  }
}

/**
 * Провал теста, брошенного с карточки `message`, засчитан успехом (переброс за Очко, «+10», «Провал → Очко
 * Бесчестия → Успех», Хирургия Легиона, Мастерство) — снять то, что этот провал уже наложил (task-e30b).
 * Откат лежит во флаге карточки (rules/fail-undo.mjs). Раз на карточку: снят — помечена, второй вызов ничего
 * не делает (иначе устаревший откат снял бы новый Шок от другого события).
 * @param {ChatMessage} message
 * @param {{keep?:boolean}} [opts]  keep — откат не выполнять, а лишь пометить карточку (переброс провалился снова
 *   и откат ушёл на новую карточку)
 * @returns {Promise<string[]>} подписи снятых последствий (пусто — откатывать было нечего)
 */
export async function revertCardFailure(message, { keep = false } = {}) {
  const failUndo = failUndoOf(message);
  if (!failUndo || cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG)) return [];
  await markCardOnce(message, FAIL_UNDO_SETTLED_FLAG);
  if (keep) return [];
  const actor = failUndo.actorUuid ? await fromUuid(failUndo.actorUuid).catch(() => null) : null;
  if (!actor) return [];
  try { await revertFearFailure(actor, failUndo); }
  catch (e) { console.error("Warhammer DBC | не удалось снять последствия провала:", e); return []; }
  return failUndoLabels(failUndo);
}

/** Строка карточки о снятых последствиях ("" — ничего не снято). */
export function failUndoLineHtml(labels) {
  return labels?.length
    ? `<div class="roll-threshold">↩ Провал засчитан успехом — сняты последствия: <b>${labels.map(esc).join(", ")}</b></div>` : "";
}

/**
 * Персонаж кнопки карточки Страха. По uuid, а не по id: у несвязанного токена
 * id — это id актора-прототипа в мире, и кнопка сработала бы на него, а не
 * на сам токен. actorId — для карточек, созданных до этой правки.
 */
export async function fearCardActor(ctx) {
  if (ctx?.actorUuid) {
    const a = await fromUuid(ctx.actorUuid).catch(() => null);
    if (a) return a;
  }
  return ctx?.actorId ? game.actors?.get(ctx.actorId) ?? null : null;
}

/** Снять то, что наложил applyShockRow (переброс Демона, «Вера в прошлое»). */
export async function revertShock(actor, undo) {
  if (!actor || !undo) return;
  const patch = {};
  if (undo.conditions?.includes("shocked")) Object.assign(patch, conditionRemoveFields("shocked"));
  if (undo.halfAction) patch[`flags.warhammer-dbc.-=${SHOCK_HALF_ACTION_FLAG}`] = null;
  if (undo.sceneChanged) {
    if (undo.prevScene) patch[`flags.warhammer-dbc.${SHOCK_SCENE_FLAG}`] = undo.prevScene;
    else patch[`flags.warhammer-dbc.-=${SHOCK_SCENE_FLAG}`] = null;
  }
  for (const key of ["unconscious", "helpless", "dazed"]) {
    if (!undo.conditions?.includes(key)) continue;
    await clearConditionDuration(actor, key);
    Object.assign(patch, conditionRemoveFields(key));
  }
  if (Object.keys(patch).length) await actor.update(patch);
}

/**
 * Такт Шока на границе Хода (стр. 53) — тест выхода катается по кнопке, тем
 * же приёмом, что напоминание Подавления (combat/suppression.mjs::
 * postSuppressionRecoveryPrompt). Провал НЕ отнимает эффекты Командования
 * (книга оговаривает отдельно), поэтому здесь нет «важный»/Infamy — только W+0.
 *
 * at:"start" — начало Хода (condition-ticks.mjs), at:"end" — конец Хода
 * (hooks.mjs); prompt:false — только сдвинуть «первый Ход», без кнопки
 * (выход в конце Хода даёт лишь «Укрепление Морали» Командования).
 *
 * «Первый Ход Шока»: ставится "pending" при наложении. Начало Хода делает его
 * текущим ("active"), конец Хода — прошедшим. Шок, полученный посреди своего
 * Хода, считает первым этот же Ход.
 */
export async function postShockRecoveryPrompt(actor, { at = "start", prompt = true } = {}) {
  const shock = activeShock(actor);
  if (shock?.firstTurn) {
    const next = (at === "start" && shock.firstTurn === "pending") ? "active" : "";
    await actor.setFlag?.("warhammer-dbc", SHOCK_FLAG, { ...shock, firstTurn: next });
    if (at === "start") {
      await postTestCard(actor, {
        icon: rollIcon("target","#8fd0ff"), title: `${esc(actor.name)} в Шоке — начало Хода`,
        outcome: `<span class="roll-failure">Первый Ход Шока — оправиться нельзя</span>`
      }, { sound: false });
    }
    return;
  }
  if (!prompt) return;
  if (shockRecoveryBlock(actor)) return;
  const where = at === "end" ? "конец Хода" : "начало Хода";
  const far = shock?.fleeing ? " Только если персонаж уже вдали от источника Страха." : "";
  const char = fearChar(actor) === "int" ? "Int" : "W";
  const rollMode = game.settings.get("core", "rollMode");
  const messageData = ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("target","#8fd0ff")}${esc(actor.name)} в Шоке — ${where}</div>
        <div class="roll-threshold">Тест ${char}+0 на выход из Шока.${far}</div>
        <div class="roll-defense-btns">
          <button class="wh-shock-recovery-btn" type="button" data-actor-uuid="${actor.uuid}">Тест</button>
        </div>
      </div>`,
    sound: null
  }, rollMode);
  await ChatMessage.create(messageData);
}

/** Тест выхода из Шока (стр. 53): W+0 (машина — Int+0), тест Морали. Успех снимает conditions.shocked. */
export async function rollShockRecovery(actor) {
  const block = shockRecoveryBlock(actor);
  if (block) {
    globalThis.ui?.notifications?.warn?.(`${actor.name}: ${block}.`);
    return { success: false, blocked: block };
  }
  const char = fearChar(actor);
  const wp = actor.system.characteristics[char]?.total ?? 0;
  const { eff, parts, roll, rv, rerollNote, success, dof, usedReroll } =
    await rollMoraleTest(actor, wp, { affectsCommand: false, char });
  if (success) await actor.update(conditionRemoveFields("shocked"));
  await applyLordOfExoditesFailPenalty(actor, { dof, usedReroll });

  await postTestCard(actor, {
    icon: rollIcon("target","#8fd0ff"), title: `Выход из Шока — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: char === "int" ? "Int" : "WP", base: wp, parts, threshold: eff, rv }),
    rerollNote,
    outcome: success
      ? `<span class="roll-success">Успех — Шок снят</span>`
      : `<span class="roll-failure">Провал — всё ещё в Шоке</span>`
  }, { rolls: [roll] });
  return { success, rv, eff };
}

/**
 * Сердечный приступ (строка 171+): «тест T+0 или умереть; при Успехе —
 * кататония на 1d5 часов». Смерть — через ту же кнопку «Констатировать
 * смерть», что у крит-таблиц: её жмёт владелец, и за ней стоит Спасение от
 * смерти (rules/death-save.mjs).
 */
export async function rollHeartAttack(actor) {
  const t = actor.system.characteristics.t?.total ?? 0;
  const ruleMods = autoTestMods(actor, { kind: "skill", char: "t" });
  const eff = t + ruleMods.total;
  const { roll, rv, rerollNote } = await rollD100WithReroll(null);
  const { success } = testOutcome(rv, eff);
  let extra;
  if (success) {
    const r = await new Roll("1d5").evaluate();
    await applyConditionWithDuration(actor, "helpless", { value: r.total, unit: "hours" });
    extra = `<div class="roll-threshold">Кататония: Беспомощен <b>${r.total}</b> часов (1d5) — снимется само.</div>`;
  } else {
    extra = deathButtonHtml("Персонаж умирает от сердечного приступа.", actor.uuid);
  }
  await postTestCard(actor, {
    icon: rollIcon("skull", "#ff6b6b"), title: `Сердечный приступ — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "T", base: t, parts: ruleMods.parts, threshold: eff, rv }),
    rerollNote,
    outcome: success
      ? `<span class="roll-success">Выжил — кататония</span>`
      : `<span class="roll-failure">Провал — сердце останавливается</span>`,
    sections: [extra]
  }, { rolls: [roll] });
  return { success };
}

/**
 * Общая карточка для Страха/Травмы. rerollCtx (только у Страха, при
 * непройденном тесте с «Демон») добавляет кнопку и кладёт контекст в
 * flags.warhammer-dbc.fearTest — оттуда её читает обработчик в hooks.mjs.
 */
export async function _postFearMsg(actor, header, sub, wp, mod, rv, eff, success, dof, extraHtml, allRolls,
  { properties = {}, rerollCtx = null, faithCtx = null, rerollNote = "", critLine = "", charLabel = "W",
    kindLabel = null, combinedLine = "", extendedLine = "", opposedLine = "", difficulty = 0, ruleParts = [],
    ignoreNote = "", testChar = "wp", commanderRescue = null, failUndo = null } = {}) {
  const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  // Свойства источника Страха (напр. Демон) — для будущих эффектов, которые
  // будут цепляться за них (Хатред и т.п.); здесь же дают бесплатный переброс.
  const propLabels = { demon: "Демон", unignorable: "Нельзя игнорировать", mundaneHorror: "Земной ужас" };
  const activeProps = Object.entries(properties).filter(([, v]) => v).map(([k]) => propLabels[k] || k);
  const propsHtml = activeProps.length
    ? `<div class="roll-threshold">Свойства: <b>${activeProps.join(", ")}</b></div>` : "";
  const rerollHtml = rerollCtx ? `
    <div class="roll-defense-section roll-fear-reroll">
      <div class="roll-defense-title">Демон — доступен бесплатный переброс</div>
      <div class="roll-defense-btns">
        <button type="button" class="wh-fear-reroll-btn">🎲 Бесплатный переброс</button>
      </div>
    </div>` : "";
  // Карточка в чате одна на всех, поэтому кнопку рисуем всем, а класс
  // wh-owner-only прячет её у тех, кто не владеет актором (обработчик всё
  // равно перепроверяет права). Неактивна, если тратить нечего.
  const hasPoint = (Number(actor.system.fate?.value) || 0) > 0;
  const faithHtml = faithCtx ? `
    <div class="roll-defense-section roll-fear-faith wh-owner-only" data-actor-uuid="${actor.uuid}">
      <div class="roll-defense-title">${faithCtx.label}</div>
      <div class="roll-defense-btns">
        <button type="button" class="wh-fear-faith-btn" ${hasPoint ? "" : "disabled"}
                title="${hasPoint ? "Потратить Очко: тест пройден с 1 успехом, +1 Порчи" : "Нет Очков Судьбы/Бесчестья"}">
          🕯️ Вера в прошлое
        </button>
      </div>
    </div>` : "";

  // Строка Порога и вся обвязка карточки — общим сборщиком (wdbc-kuun).
  // Раньше разметка жила здесь своей копией: «Сложность» и модификатор
  // дописывались к числу без разделителей, тогда как боевые карточки
  // перечисляли слагаемые в скобках через запятую. Теперь вид один.
  const parts = [
    mod !== 0 ? `модификатор ${mod >= 0 ? "+" : ""}${mod}` : "",
    difficulty !== 0 ? `📊 Сложность ${difficulty >= 0 ? "+" : ""}${difficulty}` : "",
    ...ruleParts
  ];
  await postTestCard(actor, {
    title: `${header}${kindLabel ? ` · ${kindLabel}` : ""} — ${esc(actor.name)}`,
    threshold: rollStatLine({ prefix: sub, label: charLabel, base: wp, parts, threshold: eff, rv }),
    lines: [combinedLine, propsHtml, ignoreNote],
    rerollNote, critLine,
    outcome: success
      ? `<span class="roll-success">Успех — выстоял</span>`
      : `<span class="roll-failure">Провал — ${dof} ${_degWord(dof)}</span>`,
    sections: [
      extraHtml, extendedLine, opposedLine, rerollHtml, faithHtml,
      `<details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>`
    ]
  }, {
    rolls: allRolls,
    // Кнопки карточки читают свой контекст из флагов сообщения: бесплатный
    // переброс «Демон» (hooks.mjs) и «Вера в прошлое» (Особенность Мира).
    // testChar — Характеристика теста для «За Гранью Человека» при перебросе за Очко (Sahara 62-6d8b).
    flags: {
      "warhammer-dbc": {
        [TEST_CHAR_FLAG]: testChar,
        ...(failUndo ? { [FAIL_UNDO_FLAG]: failUndo } : {}),
        ...(rerollCtx ? { fearTest: { actorId: actor.id, actorUuid: actor.uuid, properties, ...rerollCtx } } : {}),
        ...(faithCtx ? { faithInThePast: faithCtx } : {}),
        ...(commanderRescue ? { commanderRescue } : {})
      }
    }
  });
}
