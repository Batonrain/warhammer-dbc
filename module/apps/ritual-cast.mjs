// module/apps/ritual-cast.mjs
// ════════════════════════════════════════════════════════════════════════
//  Бросок Ритуала (стр. 393-425) — чистая математика порога и резолюция
//  провала (Отвращение Варпа/Феномен/Прорыв/Проклятье), вынесенные из
//  GM-консоли «Завеса и Мистика» (module/apps/veil.mjs), чтобы их мог звать
//  и диалог «Провести ритуал» на листе персонажа (module/sheets/
//  ritual-cast-dialog.mjs) — раньше кидать ритуал мог только ГМ через окно
//  Завесы, теперь каждый со своего листа.
//
//  Требования к ритуалисту гейтят бросок, требования к ассистентам — нет
//  (они проверяются по каждому помощнику отдельно, гейта на них не бывает,
//  см. checkRequirements в module/apps/mechanics.mjs).
//
//  Отвращение Варпа Завесу не двигает — в таблице книги (стр. 395) о Завесе
//  ни слова (core-8 п.1.2, решение Сергея 28.11.2026, вопрос 20). Таблицу
//  провала выбирает вид Цены Ошибки предмета (constants/rituals.mjs::
//  ritualFailureKind), последствия ложатся на лист кнопками (core-8 п.1.3,
//  rules/ritual-consequences.mjs + combat/psy-phen-fx.mjs).
// ════════════════════════════════════════════════════════════════════════

import { RITUAL_TYPES_MAP, RITUAL_SUMMON_MODS, CURSE_FAMILIARITY, CURSE_SYMPATHY,
         lookupAversion, ritualFailureKind, perFailMod, buildRitualSkills, ritualSkillOption, charAbbr,
         applyRitualItem } from "../constants/rituals.mjs";
import { isHellInBottle, bottleGrudgePenalty } from "../rules/hell-bottle.mjs";
import { signedDegrees } from "../rules/roll-outcome.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { isSoulBindingRitual } from "../rules/soul-binding.mjs";
import { spiresNear, spirePhenBonus, explodeSpires } from "../combat/crystal-spire.mjs";
import { soulBindingButtonHtml } from "../combat/soul-binding.mjs";
import { getPhenomenon, getPeril } from "../constants/psyker-tables.mjs";
import { WARP_GODS, WARP_GODS_MAP } from "../constants/veil.mjs";
import { godRelationCat } from "../constants/patronage.mjs";
import { MARK_LABELS } from "../constants/talent-requirements.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { ringWeaveBonus, fleshOfFleshFocusWeapon, FLESH_OF_FLESH_FOCUS, CURSE_FOCUS_SYMPATHY_KEYS } from "../rules/runic-weave.mjs";
import { isItemActive } from "./effects.mjs";
import { hasRubricOfAhriman, ritualPerilPick } from "../rules/rubric-sorcerer.mjs";
import { ritualVoidBreak, VOID_RITUAL_TEXT } from "../rules/null-zones.mjs";
import { ritualVeilGate, ritualVeilMessage } from "../rules/veil-steps.mjs";
import { checkRequirements, getItemRequirements } from "./mechanics.mjs";
import { veilIcon } from "../constants/veil-icons.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { defaultSpawnDemonFn } from "./demon-summon.mjs";
import { defaultBindArmigerWeaponFn } from "./armiger-weapon.mjs";
import { defaultBindDemonMountFn } from "./demon-mount.mjs";
import { isHerdSpiritsRitual } from "./herd-spirits-summon.mjs";
import { esc } from "../helpers/utils.mjs";
import { phenFxFor, phenFxHtml, psiFilterNote } from "../combat/psy-phen-fx.mjs";
import { psiAmplifier, signedMod } from "../rules/psyker.mjs";
import { summonBudgetKind } from "../rules/demonic-dominion.mjs";
import { ritualParticipants, failureCentersOnAssistant, failureEachPhenomenon, parseCostCorruption, aversionFx }
  from "../rules/ritual-consequences.mjs";
import { hasDominator, isOwnArmiger } from "../rules/dominator.mjs";
import { pickReroll } from "../rules/reroll-pick.mjs";
import { hasEruditeInfernal, hasFallbacks, hasInstructor } from "../rules/occultist-talents.mjs";
import { evaluateAssistants, tallyAssistants, reserveVictims, maxReserveAssistants, INSTRUCTOR_PREP_HOURS }
  from "../rules/ritual-assistants.mjs";
import { advanceWorldClock } from "../helpers/world-clock.mjs";
import { DARK_SEER_FLAG, darkSeerAdvantage } from "../rules/dark-seer.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { boundByBloodSacrifice } from "../rules/blood-smith-talents.mjs";
import { postTestCard, testCardHtml, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { hasBlasphemousIncantation, blasphemousAdvantage } from "../rules/ritual-talents.mjs";
import { hasWarprod, warprodPick, splitCostDice, ritualCostText, scapegoatFor, divineMaskGod,
         brainwashedAssistants, brainwashedList, SCAPEGOAT_FLAG, BRAINWASHED_FLAG } from "../rules/ritual-talents.mjs";

const sgn = n => (n >= 0 ? "+" : "") + n;

/** Максимум псайкер-бонуса ритуалиста (стр. 393: «до +2×PR»). */
export function psykerMaxBonus(actor) {
  return actor?.system?.psyker ? 2 * (actor.system.psyker.rating || 0) : 0;
}

/**
 * Три строки таблицы «Модификаторы Призыва», которые система знает про лист
 * сама (корбук, «VI. МИСТИКА → РИТУАЛЫ»): «Персонаж имеет метку бога демона
 * +30», «Персонаж имеет покровительство (но не метку) бога демона +20» и
 * «Персонаж имеет покровительство или метку враждебного бога −20».
 *
 * Первые две книга держит взаимоисключающими прямым текстом, поэтому
 * Покровительство при наличии Метки не считается вовсе. Третья с ними
 * складывается: это отдельная строка про ДРУГОГО бога, и носитель Метки
 * Кхорна с фавором Слаанеш, зовущий кхорнита, получает и +30, и −20.
 *
 * Кто кому враждебен, книга определяет ровно один раз — матрицей отношений
 * Богов в «I. СОЗДАНИЕ ПЕРСОНАЖА → ОПЫТ и СТАРТОВОЕ СНАРЯЖЕНИЕ» (стр. 23),
 * где Слаанеш↔Кхорн и Нургл↔Тзинч стоят «Вражд.», а Неделимый нейтрален всем.
 * Второго определения в книге нет, поэтому «враждебный бог» читается этой
 * матрицей — она уже живёт в constants/patronage.mjs → godRelationCat().
 *
 * Метка спрашивается возможностью `mark.<бог>` (её выдаёт Черта из
 * packs-src/traits/Метки_Богов), а не полем `patronGod`: это разные сущности,
 * и вся разница между +30 и +20 именно в них. А вот для −20 книга принимает
 * ЛЮБОЕ из двух («покровительство ИЛИ метку»), поэтому здесь они равноправны.
 * @returns {{god:string, mark:boolean, patronage:boolean, enemy:boolean,
 *   enemyGod:string}|null} null — бог демона не назван, строки остаются ручными.
 */
export function autoSummonMods(actor, god) {
  if (!god || !WARP_GODS_MAP[god]) return null;
  const mark = hasRuleFlag(actor, `mark.${god}`);
  // Божественная Маска (rules/ritual-talents.mjs): на Cor.b часов покровительство выбранного Бога
  // «для ритуалов и демонического владычества» — подменяет собственное на это время.
  const mask = divineMaskGod(actor, globalThis.game?.time?.worldTime ?? 0);
  const patronGod = mask?.god || actor?.system?.patronGod || "";
  // Не список «кто чей враг» вторым экземпляром, а вопрос матрице: если книга
  // однажды разведёт богов иначе, менять придётся её одну.
  const enemyGod = WARP_GODS
    .map(g => g.key)
    .filter(key => godRelationCat(key, god) === "enemy")
    .find(key => hasRuleFlag(actor, `mark.${key}`) || patronGod === key) || "";
  return { god, mark, patronage: !mark && patronGod === god, enemy: !!enemyGod, enemyGod };
}

const summonModValue = key => RITUAL_SUMMON_MODS.find(m => m.key === key)?.value || 0;

/** Начальное состояние броска для предмета-Ритуала: путь проведения из книги. */
export function newRitualState(actor, item, buildSkills = buildRitualSkills) {
  return {
    name: item?.name || "", type: "summon",
    skillValue: "", testChar: "", gmMod: 0,
    // assistants/assistSacrificed — БЕЗЫМЯННЫЕ ассистенты числом (консоль «Завеса
    // и Мистика», толпа рабов без листов). Именованные — assistantList
    // (rules/ritual-assistants.mjs): {uuid, name, role, sacrificed, actor}; на
    // Порог оба источника ложатся вместе. instructorPrepared — «8 часов
    // подготовки» Таланта Инструктор, не переносится между бросками (книга:
    // «требуется каждый раз»).
    assistants: 0, assistSacrificed: 0, assistBonus: 10,
    assistantList: [], instructorPrepared: false, blasphemousDouble: false,
    summon: {}, curseFam: "close", curseSymp: {},
    numerology: {}, numMod: 0, psyker: false, psykerBonus: 0,
    aversionPerFail: 5, extraMods: [], extraSel: {},
    // Демон, объявленный ГМом за столом (Бестиарий игроку не виден,
    // ownership.PLAYER:"NONE") — имя ищет и токен на сцене создаёт ГМ
    // (module/apps/demon-summon.mjs), Inf уходит модификатором в порог.
    // Бог демона называется там же и нужен не для поиска, а для двух строк
    // Модификаторов Призыва, которые считаются по листу (autoSummonMods).
    demonName: "", demonInf: 0, demonGod: "",
    ...applyRitualItem(actor, item, buildSkills)
  };
}

/**
 * Порог теста и разбивка — та же математика, что раньше держала
 * VeilMystic._ritualData() (module/apps/veil.mjs), без частей, специфичных
 * для GM-консоли (список акторов/пресетов/предметов на выбор — там их
 * незачем считать: актор и предмет уже известны диалогу).
 */
export function ritualThreshold(R, actor, item) {
  const chars = actor?.system?.characteristics || {};
  const skills = actor ? buildRitualSkills(actor) : [];
  const skillOpt = ritualSkillOption(skills, R.skillValue);
  const testChar = R.testChar || skillOpt?.char || "int";

  const charAdj = (skillOpt && testChar !== skillOpt.char)
    ? ((chars[testChar]?.total ?? 0) - (chars[skillOpt.char]?.total ?? 0)) : 0;
  // Навыка нет — нетренированный тест: характеристика пути −20 (а не голые −20).
  const baseVal = skillOpt ? skillOpt.total + charAdj : (chars[testChar]?.total ?? 0) - 20;

  const isCurse = R.type === "curse";
  const isSummonLike = ["summon", "dominion", "binding", "gate"].includes(R.type);
  // Бонус даёт не число присутствующих ассистентов, а число ПРИНЕСЁННЫХ В
  // ЖЕРТВУ (стр. 393-425: «+10 за каждого ассистента, которого в конце
  // ритуала принесли в жертву») — не больше, чем их вообще участвовало.
  // Именованные ассистенты оцениваются по assistReq предмета: негодный исключён
  // из броска целиком (решение владельца 19.10.2026), запасной бонуса не даёт
  // (книга, Fallbacks). Отметка подготовки действует только у носителя Таланта.
  const fallbacks = hasFallbacks(actor);
  const instructor = hasInstructor(actor);
  const assistantRows = evaluateAssistants(R.assistantList,
    item ? getItemRequirements(item, "assistReq") : [],
    { check: checkRequirements, instructorPrepared: instructor && !!R.instructorPrepared });
  const assistantTally = tallyAssistants(assistantRows);
  const sacrificed = Math.min(Math.max(0, R.assistSacrificed || 0), R.assistants || 0)
    + assistantTally.sacrificed;
  const assistTotal = sacrificed * (R.assistBonus || 0);
  // Метка/Покровительство бога демона считаются по листу, если бог назван.
  // Авто-строка только ДОБАВЛЯЕТ: Метку из источника, которого система пока
  // не знает, ГМ по-прежнему может отметить руками. А вот сложить обе строки
  // нельзя никогда — книга пишет «покровительство (но не метку)», то есть с
  // Меткой это +30, а не +50 (раньше две отмеченные пилюли давали +50).
  const auto = isSummonLike ? autoSummonMods(actor, R.demonGod) : null;
  const marked = !!(auto?.mark || R.summon?.mark);
  // Эрудит-Инфернал (occultist-talents.mjs): «игнорирует штрафы за
  // недостаточные знания о призываемом или покоряемом демоне» — три строки
  // Модификаторов Призыва про незнание демона, гасятся безусловно.
  const KNOWLEDGE_PENALTY_KEYS = ["littleKnown", "nothingKnown", "falseKnow"];
  const eruditeInfernal = isSummonLike && hasEruditeInfernal(actor);
  // Связанный Кровью (Кузнец Крови, rules/blood-smith-talents.mjs): Призыв порабощённого демона —
  // восемь капель крови дают эффект жертвоприношения.
  const bloodSacrifice = isSummonLike && boundByBloodSacrifice(actor, R.type, R.demonName);
  const summonOn = key => {
    if (key === "sacrifice" && bloodSacrifice) return true;
    if (eruditeInfernal && KNOWLEDGE_PENALTY_KEYS.includes(key)) return false;
    if (key === "mark") return marked;
    // Строка Покровительства читается «но не метку» — с Меткой её нет вовсе.
    if (key === "patronage") return !marked && !!(auto?.patronage || R.summon?.patronage);
    if (key === "enemyMark") return !!(auto?.enemy || R.summon?.enemyMark);
    return !!R.summon?.[key];
  };
  // Авто-строки выводятся отдельно и с именем Бога: игрок не отмечал их сам и
  // должен видеть, откуда взялись +30/+20/−20.
  const autoMark   = !!auto?.mark;
  const autoPatron = !!(auto?.patronage && summonOn("patronage"));
  const autoEnemy  = !!auto?.enemy;
  const isAuto = key => (key === "sacrifice" && bloodSacrifice) || (key === "mark" && autoMark)
                     || (key === "patronage" && autoPatron)
                     || (key === "enemyMark" && autoEnemy);
  // Погашенные Эрудитом штрафы — строкой разбивки: отмеченная галочка «молча» не
  // двигала Порог и читалась как баг (фидбек Сергея 01.01.2027).
  const eruditeWaived = eruditeInfernal
    ? KNOWLEDGE_PENALTY_KEYS.reduce((s, k) => (R.summon?.[k] ? s + summonModValue(k) : s), 0) : 0;
  const summonTotal = RITUAL_SUMMON_MODS.reduce(
    (s, m) => (summonOn(m.key) && !isAuto(m.key) ? s + m.value : s), 0);
  const autoTotal = RITUAL_SUMMON_MODS.reduce(
    (s, m) => (isAuto(m.key) ? s + m.value : s), 0);
  const godName = key => MARK_LABELS[key] || WARP_GODS_MAP[key]?.label || key;
  const godLabel = auto ? godName(auto.god) : "";
  const famVal = isCurse ? (CURSE_FAMILIARITY.find(f => f.key === R.curseFam)?.value || 0) : 0;
  // Плоть от Плоти (руническая вязь, core-9): оружие — фокус +60 против последней раненой им
  // души; цель Проклятия — единственный отмеченный (T) токен. Заменяет строки Симпатии «фокус…».
  const curseTargets = isCurse ? [...(globalThis.game?.user?.targets ?? [])].map(t => t.actor).filter(Boolean) : [];
  const fleshWeapon = curseTargets.length === 1 ? fleshOfFleshFocusWeapon(actor, curseTargets[0], isItemActive) : null;
  const fleshMod = fleshWeapon ? FLESH_OF_FLESH_FOCUS : 0;
  const sympTotal = isCurse ? CURSE_SYMPATHY.reduce((s, m) => s
    + (R.curseSymp?.[m.key] && !(fleshMod && CURSE_FOCUS_SYMPATHY_KEYS.includes(m.key)) ? m.value : 0), 0) : 0;
  const prMax = psykerMaxBonus(actor);
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  const numMod = R.numMod || 0;
  const extraTotal = (R.extraMods || []).reduce((s, m, i) => s + (R.extraSel?.[i] ? (Number(m.value) || 0) : 0), 0);
  // −Inf призываемого демона (напр. Призыв Демонического Владыки) — узнаётся
  // только если ритуалист вписал Inf (демона называет ГМ, см. demonInf выше).
  const demonMod = isSummonLike ? -(Number(R.demonInf) || 0) : 0;
  // Длань Кольценосца / Владыки Колец (rules/runic-weave.mjs): +5/+10 на ритуалы с кругами.
  const ring = actor ? ringWeaveBonus(k => hasRuleFlag(actor, k), R, item) : null;
  const ringMod = ring?.bonus ?? 0;

  // Ад в Бутылке: демон помнит заключивших его — −30 к призыву с участием любого из них.
  const grudgeMod = R.type === "summon" && !isHellInBottle(item)
    ? bottleGrudgePenalty(R.demonName, ritualParticipants(actor, R.assistantList).map(p => p.actor)) : 0;

  const threshold = baseVal + (R.gmMod || 0) + assistTotal + summonTotal + autoTotal + famVal + sympTotal + prBonus + numMod + extraTotal + demonMod + ringMod + fleshMod + grudgeMod;

  const rows = [
    { label: skillOpt ? `${skillOpt.label} (${charAbbr(testChar)})` : `Навык не изучен (${charAbbr(testChar)} −20)`, val: baseVal, primary: true },
    { label: "Сложность ритуала", val: R.gmMod || 0 },
    ...(assistTotal ? [{ label: `Жертва ассистентов ×${sacrificed}`, val: assistTotal }] : []),
    ...(summonTotal ? [{ label: "Модификаторы призыва", val: summonTotal }] : []),
    ...(eruditeWaived ? [{ label: `Эрудит-Инфернал: штраф за незнание демона (−${Math.abs(eruditeWaived)}) не действует`, val: 0 }] : []),
    ...(bloodSacrifice ? [{ label: "Связанный Кровью: восемь капель крови вместо жертвы", val: summonModValue("sacrifice") }] : []),
    ...(autoMark ? [{ label: `Метка ${godLabel}`, val: summonModValue("mark") }] : []),
    ...(autoPatron ? [{ label: `Покровительство ${godLabel} (без Метки)`, val: summonModValue("patronage") }] : []),
    ...(autoEnemy ? [{ label: `Враждебный Бог: ${WARP_GODS_MAP[auto.enemyGod]?.label || auto.enemyGod}`,
                      val: summonModValue("enemyMark") }] : []),
    ...(isCurse && famVal ? [{ label: "Знакомство с целью", val: famVal }] : []),
    ...(isCurse && sympTotal ? [{ label: "Симпатия", val: sympTotal }] : []),
    ...(fleshMod ? [{ label: `Плоть от Плоти: «${fleshWeapon.name}» — фокус`, val: fleshMod }] : []),
    ...(prBonus ? [{ label: "Псайкер (+2×PR)", val: prBonus }] : []),
    ...(numMod ? [{ label: "Нумерология", val: numMod }] : []),
    ...(extraTotal ? [{ label: "Модификаторы ритуала", val: extraTotal }] : []),
    ...(ringMod ? [{ label: `Руническая Вязь «${ring.label}»`, val: ringMod }] : []),
    ...(grudgeMod ? [{ label: "Ад в Бутылке: демон помнит заключивших его", val: grudgeMod }] : []),
    ...(demonMod ? [{ label: `−Inf демона${R.demonName ? ` (${R.demonName})` : ""}`, val: demonMod }] : [])
  ].map(r => ({ ...r, signed: sgn(r.val) }));

  const req = item ? checkRequirements(actor, getItemRequirements(item, "req")) : { ok: true, failed: [] };

  return {
    isCurse, isSummonLike, testChar, eruditeInfernal,
    rows, threshold, thresholdSigned: sgn(threshold), prMax,
    // Ассистенты-акторы для диалога и для перехвата провала (Запасные Планы).
    assistantRows, assistantTally, fallbacks, instructor, blasphemous: hasBlasphemousIncantation(actor),
    reserveMax: fallbacks ? maxReserveAssistants(actor) : 0,
    // Какие строки Призыва реально сработали и какие из них поставила система
    // сама — диалогу, чтобы подсветить пилюли, а не повторять у себя правило
    // «покровительство, но не метку» вторым экземпляром.
    summonOn: RITUAL_SUMMON_MODS.filter(m => summonOn(m.key)).map(m => m.key),
    summonAuto: RITUAL_SUMMON_MODS.filter(m => isAuto(m.key)).map(m => m.key),
    reqOk: req.ok, reqFailed: req.failed
  };
}

/** Требования не выполнены — подтвердить или отменить (дефолтный confirmUnmet). */
export async function confirmUnmetRequirements(actor, failed) {
  return Dialog.confirm({
    title: "Требования ритуала не выполнены",
    content: `<p><b>${esc(actor.name)}</b> не проходит требования ритуала:</p>
      <ul>${failed.map(f => `<li>${esc(f)}</li>`).join("")}</ul>
      <p>Провести всё равно?</p>`,
    defaultYes: false
  });
}

/**
 * Завеса слишком плотна для ритуала — спросить ГМа, продолжать ли (дефолтный confirmVeil).
 * DialogV2: старый Dialog в v14 устарел (так же сделано в остальных новых окнах системы).
 */
export async function confirmVeilTooThick(gate, ritualName) {
  return foundry.applications.api.DialogV2.confirm({
    window: { title: "Завеса слишком плотна" },
    content: `<p>${esc(ritualVeilMessage(gate, ritualName))}</p><p>Продолжить?</p>`,
    // Подписи заданы явно: без них кнопки берут язык ядра, а в мире он en.
    yes: { label: "Да" },
    no: { label: "Нет", default: true },
    rejectClose: false
  });
}

/**
 * Запасные Планы на провале ритуала (дефолтный fallbackChoiceFn): «главный
 * ритуалист может убить одного из запасных ассистентов и проигнорировать срыв
 * или провести тест на ритуал еще раз уже в следующий Ход (это не считается как
 * переброс)». Спрашивается ДО розыгрыша цены ошибки: Отвращение Варпа двигает
 * Завесу сразу, откатить это после публикации карточки нельзя.
 * @returns {Promise<{mode:"ignore"|"retry", victimUuid:string}|null>} null — не убивать.
 */
export async function chooseFallbackSacrifice({ actor, victims, ritualName }) {
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: "Запасные Планы" },
    content: `<p>Ритуал «${esc(ritualName)}» провален. <b>${esc(actor.name)}</b> может убить одного запасного
        ассистента, чтобы проигнорировать срыв <i>или</i> провести тест ещё раз в следующий Ход (не переброс).
        В любом случае цена ошибки (Отвращение Варпа, Феномен) не применяется.</p>
      <div class="form-group"><label>Кого</label>
        <select name="victim">${victims.map(v => `<option value="${esc(v.uuid)}">${esc(v.name)}</option>`).join("")}</select>
      </div>`,
    rejectClose: false,
    buttons: [
      { action: "ignore", label: "Проигнорировать срыв", default: true,
        callback: (ev, button) => ({ mode: "ignore", victimUuid: button.form.elements.victim.value }) },
      { action: "retry", label: "Повторить в следующий Ход",
        callback: (ev, button) => ({ mode: "retry", victimUuid: button.form.elements.victim.value }) },
      { action: "skip", label: "Не убивать", callback: () => null }
    ]
  });
  return result && typeof result === "object" ? result : null;
}

/**
 * Состояния (CONDITIONS_DEF), которые предмет-Ритуал накладывает при
 * успехе (item.system.conditionsGranted) — пилюлями с draggable=true.
 * Ритуал редко имеет фиксированную цель на листе (демон/жертва/третье лицо
 * ещё не токен), поэтому не применяется автоматически: ГМ тащит пилюлю на
 * лист актора, которому состояние действительно принадлежит (module/hooks.mjs
 * ловит dragstart, module/sheets/actor-sheet.mjs — drop).
 */
function conditionPillsHtml(item, heading = "Накладывает") {
  const list = item?.system?.conditionsGranted || [];
  const pills = list.map(c => {
    const def = CONDITIONS_DEF[c.key];
    if (!def) return "";
    const lvlTxt = def.hasLevel && c.level ? ` ${c.level}` : "";
    const noteTxt = c.note ? ` (${esc(c.note)})` : "";
    const payload = esc(JSON.stringify({ type: "wh-condition", key: c.key, level: c.level || 0 }));
    return `<span class="wh-cond-drag" draggable="true" data-payload="${payload}"
      title="Перетащите на лист актора, подверженного состоянию">
      ${def.svg || def.icon} ${esc(def.label)}${lvlTxt}${noteTxt}</span>`;
  }).filter(Boolean).join("");
  return pills ? `<div class="wh-ritual-conditions"><b>${esc(heading)}:</b> ${pills}</div>` : "";
}

/**
 * Кнопки последствий (формат psy-phen-fx.mjs) на участников ритуала. Записи «на
 * себя» получает каждый цель-участник отдельной строкой — так Ритуалист после
 * броска выбирает, на кого центрировать выброс (если книга это разрешает);
 * записи «выделенным» — одним набором.
 * @param {object[]} fxList
 * @param {{uuid:string,name:string,lead:boolean}[]} targets
 */
function consequenceButtons(fxList, targets) {
  if (!fxList?.length || !targets?.length) return "";
  const onSelf = f => f.who === "self" || f.self;
  const selfFx = fxList.filter(onSelf);
  const otherFx = fxList.filter(f => !onSelf(f));
  const out = [];
  if (otherFx.length) out.push(phenFxHtml(otherFx, targets[0].uuid));
  if (selfFx.length) {
    if (targets.length === 1) out.push(phenFxHtml(selfFx, targets[0].uuid, { selfWord: "Ритуалисту" }));
    else {
      out.push(`<div class="rf-text">Главный Ритуалист выбирает, на ком центрировать (после броска):</div>`);
      for (const t of targets) {
        out.push(`<div class="rf-text"><b>${esc(t.name)}</b>${t.lead ? " (Ритуалист)" : ""}:</div>${phenFxHtml(selfFx, t.uuid, { selfWord: "" })}`);
      }
    }
  }
  return out.join("");
}

/**
 * Модификаторы «как на ритуал призыва» для Демонического Владычества (core-8
 * п.1.4, стр. 393): все строки Порога ритуала, кроме навыка (база — W),
 * сложности ритуала и −Inf демона (демон бросает свой W сам).
 */
export function dominionModsFromRows(rows = []) {
  return rows.filter(r => !r.primary && r.label !== "Сложность ритуала" && !String(r.label).startsWith("−Inf демона"))
    .map(r => ({ label: r.label, val: Number(r.val) || 0 })).filter(r => r.val);
}

/** Кого может задеть выброс провала: Ритуалист, а при книжной оговорке — и ассистенты. */
function failureTargets(R, actor, item) {
  const all = ritualParticipants(actor, R?.assistantList);
  return failureCentersOnAssistant(item?.system?.failureCost) ? all : all.slice(0, 1);
}

/**
 * Бросок цены ошибки 1d100. Варпоотвод (R.warprod) — два броска, меньший (rules/ritual-talents.mjs).
 * @returns {Promise<{roll:Roll, note:string}>}
 */
async function warprodD100(R, allRolls) {
  const a = await new Roll("1d100").evaluate(); allRolls.push(a);
  if (!R.warprod) return { roll: a, note: "" };
  const b = await new Roll("1d100").evaluate(); allRolls.push(b);
  const keep = warprodPick(a.total, b.total) === a.total ? a : b;
  return { roll: keep, note: `<div class="rf-text">Варпоотвод: брошено ${a.total} и ${b.total}, взят ${keep.total}.</div>` };
}

/**
 * Цена ритуала на карточке: проза «Цена» (Успех) или «Цена ошибки» (Провал) с кубиками,
 * брошенными в строке. Варпоотвод бросает каждый кубик дважды и берёт меньший; Козёл Отпущения
 * переносит цену на подготовленную жертву; Маска чужого Бога даёт +1d5 Порчи (сразу на лист).
 */
async function ritualCostSection(R, actor, item, success, allRolls) {
  const out = [];
  const text = ritualCostText(item, success);
  // Порча строки Цены (core-8 п.1.3): «+1d5 Порчи до максимума в 60» — кнопкой
  // на каждого, кого касается (Ритуалист или все участники), с потолком; в
  // строке этот кубик не бросается, чтобы не было двух разных чисел.
  const corr = text ? parseCostCorruption(text) : null;
  if (text) {
    const pieces = [];
    const parts = splitCostDice(text);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.text !== undefined) { pieces.push(esc(p.text)); continue; }
      if (corr && /^\s*Порчи/i.test(parts[i + 1]?.text ?? "")) { pieces.push(esc(p.raw)); continue; }
      let r;
      try { r = await new Roll(p.formula).evaluate(); } catch { pieces.push(esc(p.raw)); continue; }
      allRolls.push(r);
      if (R.warprod) {
        const r2 = await new Roll(p.formula).evaluate(); allRolls.push(r2);
        const keep = warprodPick(r.total, r2.total);
        pieces.push(`${esc(p.raw)} [<b>${keep}</b> <span style="opacity:0.7;">(Варпоотвод: ${r.total} / ${r2.total})</span>]`);
      } else pieces.push(`${esc(p.raw)} [<b>${r.total}</b>]`);
    }
    const goat = scapegoatFor(actor, R.name || item?.name);
    const who = goat ? ` — ложится на <b>${esc(goat.name)}</b> (Козёл Отпущения)` : "";
    out.push(`<div class="roll-threshold" style="font-size:0.85em;"><b>${success ? "Цена" : "Цена ошибки"}</b>${who}: ${pieces.join("")}</div>`);
    if (corr) {
      const all = ritualParticipants(actor, R?.assistantList);
      const targets = goat ? [{ uuid: goat.uuid, name: goat.name || "Козёл Отпущения", lead: false }]
        : (corr.who === "all" ? all : all.slice(0, 1));
      const limit = corr.cap ? ` (до ${corr.cap})` : (corr.eligibleMax ? ` (если Cor ≤ ${corr.eligibleMax})` : "");
      const fxs = targets.map(t => ({
        kind: "cor", who: "self", formula: corr.formula, cap: corr.cap, eligibleMax: corr.eligibleMax,
        warprod: !!R?.warprod, source: success ? "Цена ритуала" : "Цена Ошибки ритуала",
        text: `☠ ${t.name}: +${corr.formula} Порчи${limit}`
      }));
      const btns = fxs.map((fx, i) => phenFxHtml([fx], targets[i].uuid)).join("");
      if (btns) out.push(btns);
    }
    if (goat) await actor.unsetFlag?.("warhammer-dbc", SCAPEGOAT_FLAG);
  }
  const mask = divineMaskGod(actor, globalThis.game?.time?.worldTime ?? 0);
  const own = actor?.system?.patronGod || "";
  if (mask && own && godRelationCat(own, mask.god) === "enemy") {
    const c = await new Roll("1d5").evaluate(); allRolls.push(c);
    const cur = Number(actor.system?.corruption?.value) || 0;
    await actor.update({ "system.corruption.value": Math.min(100, cur + c.total) });
    out.push(`<div class="roll-threshold" style="font-size:0.85em;"><b>Божественная Маска</b> (${esc(WARP_GODS_MAP[mask.god]?.label || mask.god)} — враг вашего Бога): +${c.total} Порчи.</div>`);
  }
  const willing = brainwashedAssistants(actor, R.assistantList);
  if (willing.length) {
    const used = new Set(willing.map(w => w.uuid));
    await actor.setFlag?.("warhammer-dbc", BRAINWASHED_FLAG, brainwashedList(actor).filter(e => !used.has(e.uuid)));
    out.push(`<div class="roll-threshold" style="font-size:0.85em;"><b>Промывка Мозгов:</b> ${willing.map(w => esc(w.name)).join(", ")} участвует добровольно, даже ценой жизни.</div>`);
  }
  return out.join("");
}

/** Бросок Отвращения Варпа с надбавкой extra и кнопками строки на targets. */
async function warpAversionBlock(R, extra, allRolls, targets) {
  const extraTxt = extra ? ` +${extra}` : "";
  const { roll: aRoll, note: wpNote } = await warprodD100(R, allRolls);
  const total = aRoll.total + extra;
  const a = lookupAversion(total);
  return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("spiral")} Отвращение Варпа: ${aRoll.total}${extraTxt} = <b>${total}</b> → ${esc(a.name)}</div>${wpNote}
      <div class="rf-text">${esc(a.text)}</div>
      ${consequenceButtons(aversionFx(a), targets)}</div>`;
}

/**
 * Отвращение Варпа для провала ритуала вне castRitual (Ритуал Создания
 * Демонического Оружия, консоль Завесы, core-8 п.3.4): «+perFail за каждый
 * Провал после первого», кнопки Насмешки/Сражения — на Ритуалиста.
 * @returns {Promise<{html:string, rolls:Roll[]}>}
 */
export async function rollWarpAversion({ failures = 1, perFail = 5, actor = null, warprod = false } = {}) {
  const rolls = [];
  const extra = Math.max(0, (Number(failures) || 1) - 1) * perFailMod(perFail);
  const targets = actor ? ritualParticipants(actor, []) : [];
  // Хрустальный Шпиль (core стр. 261): Отвращение ритуала у шпиля — шпиль взрывается вместо него.
  const spires = actor ? spiresNear(actor) : [];
  if (spires.length) return { html: await explodeSpires(spires, actor, "Отвращение Варпа"), rolls };
  const html = await warpAversionBlock({ warprod }, extra, rolls, targets)
    // Тралл-Вирд (core-12-m п.8): Отвращение Варпа Хозяина — на себя.
    + (actor ? (await import("../combat/thrall-wyrd.mjs")).thrallWyrdButtonHtml(actor) : "")
    + (actor ? (await import("../combat/chaos-throne.mjs")).throneIgnoreButtonHtml(actor) : "");
  return { html, rolls };
}

/** Резолюция провала: Отвращение Варпа / Феномен / Прорыв / «Что Посеешь…» / ничего. */
async function ritualFailure(R, failures, prMax, allRolls, actor = null, item = null) {
  const kind = ritualFailureKind(R);
  // «Нет» — ничего; «своя» — никакой таблицы, только текст Цены Ошибки (его
  // печатает ritualCostSection, кубики в нём бросаются там же).
  if (kind === "none" || kind === "custom") return "";
  const targets = actor ? failureTargets(R, actor, item) : [];
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  // «Феномен за каждый Провал» (Окно в Будущее, Третий Глаз Рау'Кереса) —
  // столько бросков, сколько Провалов, без надбавки за Провал.
  const each = kind === "phenomenon" && failureEachPhenomenon(item?.system?.failureCost);
  // Хрустальный Шпиль (core стр. 261): Феномены ритуала у шпиля +20 (+10 за каждый следующий),
  // Отвращение Варпа — шпиль взрывается вместо него.
  const spires = actor ? spiresNear(actor) : [];
  if (kind === "aversion" && spires.length) return explodeSpires(spires, actor, "Отвращение Варпа");
  const spirePhen = kind === "aversion" ? 0 : spirePhenBonus(spires);
  const extra = (each ? 0 : Math.max(0, failures - 1) * perFailMod(R.aversionPerFail)) + prBonus + spirePhen;
  const extraTxt = extra ? ` +${extra}${spirePhen ? ` (Шпиль +${spirePhen})` : ""}` : "";

  // Трон Хаоса (core стр. 260): ритуалист у трона может проигнорировать Отвращение на себе за 10 Ран щита.
  if (kind === "aversion") return (await warpAversionBlock(R, extra, allRolls, targets))
    + (actor ? (await import("../combat/chaos-throne.mjs")).throneIgnoreButtonHtml(actor) : "");
  if (kind === "curse") {
    // Проклятье ложится на Ритуалиста (пилюли тех же Состояний, что ритуал
    // накладывает на цель); при ассистентах — тест Scholastic Lore (Occult) −20
    // кнопкой, чтобы перенаправить (обработчик — module/hooks.mjs).
    const assists = targets.length ? ritualParticipants(actor, R.assistantList).filter(p => !p.lead) : [];
    const redirect = assists.length
      ? `<button type="button" class="wh-ritual-curse-redirect" data-actor-uuid="${esc(actor.uuid)}"
          data-assistants="${esc(assists.map(a => a.name).join(", "))}">🎲 Перенаправить на ассистента: Scholastic Lore (Occult) −20</button>`
      : "";
    return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("demon")} «Что Посеешь…»</div>
      <div class="rf-text">Вырвавшиеся энергии проклинают самого Ритуалиста. При наличии ассистентов проклятье падает на главного Ритуалиста, но он может пройти Scholastic Lore (Occult) −20, чтобы перенаправить его на ассистента.</div>
      ${conditionPillsHtml(item, "Проклятье на Ритуалиста")}${redirect}</div>`;
  }
  if (each) {
    const blocks = [];
    for (let i = 0; i < Math.max(1, failures); i++) blocks.push(await phenomenonBlock(R, kind, extra, extraTxt, allRolls, actor, targets));
    return blocks.join("");
  }
  return phenomenonBlock(R, kind, extra, extraTxt, allRolls, actor, targets);
}

/** Один бросок Феномена/Прорыва провала с кнопками последствий. */
async function phenomenonBlock(R, kind, baseExtra, baseTxt, allRolls, actor, targets) {
  // Пси-Усилитель (биоимплант Друкхари): «к варп-феноменам и варп-прорывам» — и к тем, что вызвал ритуал.
  const amp = psiAmplifier(actor);
  const ampMod = kind === "peril" || kind === "breach" ? amp.peril : amp.phen;
  const extra = baseExtra + ampMod;
  const extraTxt = baseTxt + (ampMod ? ` ${signedMod(ampMod)} (${esc(amp.label)})` : "");
  const { roll: fRoll, note: wpNote } = await warprodD100(R, allRolls);
  let total = fRoll.total + extra;
  const asBreach = kind === "peril" || kind === "breach" || total >= 75;
  // Рубрика Аримана / Душесвязанный (Колдун Рубрики, остаток PR #596): на Прорыв — два броска,
  // берётся меньший (rules/rubric-sorcerer.mjs::ritualPerilPick; как rollPeril у психосил).
  let twoRollNote = "";
  if (asBreach && actor && (hasRubricOfAhriman(actor) || hasRuleFlag(actor, "psychic.perilTwoRolls"))) {
    const second = await new Roll("1d100").evaluate(); allRolls.push(second);
    const pick = ritualPerilPick(total, second.total + extra, (kind === "peril" || kind === "breach") ? 0 : 75);
    twoRollNote = `<div class="rf-text">${hasRubricOfAhriman(actor) ? "Рубрика Аримана" : "Душесвязанный"}: второй бросок на Прорыв ${second.total}${extraTxt} = ${second.total + extra} — взят ${pick.keep}, отброшен ${pick.drop}.</div>`;
    total = pick.keep;
  }
  const obj = asBreach ? getPeril(total) : getPhenomenon(total);
  const nm = obj.label || obj.name || (asBreach ? "Варп-Прорыв" : "Феномен");
  const tx = obj.text || obj.effect || obj.desc || "";
  const failLabel = asBreach ? `${veilIcon("storm")} Варп-Прорыв` : `${veilIcon("star")} Психический Феномен`;
  // Корона Просперо (core стр. 251): «при вызове Феномена или Прорыва» — ритуалом тоже.
  const crown = actor ? await (await import("../combat/crown-of-prospero.mjs")).crownOfProsperoHtml(actor, allRolls, { isActive: isItemActive, phenMod: amp.phen }) : "";
  return `<div class="wh-ritual-fail wv-tier-thin">
    <div class="rf-title">${failLabel}: ${fRoll.total}${extraTxt} = <b>${total}</b> → ${esc(nm)}</div>${wpNote}${twoRollNote}
    ${tx ? `<div class="rf-text">${esc(tx)}</div>` : ""}
    ${consequenceButtons(phenFxFor(nm, { peril: asBreach }), targets)}${psiFilterNote(actor, obj)}${crown}</div>`;
}

/**
 * Провести ритуал: гейт требований → бросок 1d100 → резолюция провала →
 * карточка в чат. `item` нужен для гейта требований (checkRequirements);
 * без него (совместимость со старым «руками, без предмета») гейт молчит.
 *
 * Гейт Завесы идёт ПЕРВЫМ, до требований и до любой траты (Sahara task-df48): если книга ставит
 * ритуалу минимальное Истончение (item.system.veilMin — «Призыв Демонического Владыки» +3), а
 * Завеса там, где стоит ритуалист (сцена + аура Раны в Реальности), тоньше не стала — ГМу
 * показывается вопрос «Продолжить?» (confirmVeil), игроку — отказ без вопроса: Завесу двигает
 * ГМ, он же может провести ритуал вопреки. Феномен провала Завесу не читает — как и раньше.
 * @returns {Promise<{success:boolean, deg:number, threshold:number, roll:number}|null>}
 *   null — отменено отказом Завесы или подтверждением требований.
 */
export async function castRitual(R, actor, {
  item = null, confirmUnmet = confirmUnmetRequirements,
  spawnDemonFn = defaultSpawnDemonFn, bindWeaponFn = defaultBindArmigerWeaponFn,
  bindMountFn = defaultBindDemonMountFn, isOwnArmigerFn = isOwnArmiger,
  veilGateFn = ritualVeilGate, confirmVeil = confirmVeilTooThick,
  fallbackChoiceFn = chooseFallbackSacrifice, dominionDemonsFn = null,
  // Отложенный призыв (core стр. 395, apps/delayed-summon.mjs): вопрос «отложить?» — подменяется в тестах.
  delayChoiceFn = null,
  // Переброс ритуала после Провала (Освятители, Красное Эхо — combat/fail-reroll.mjs): вопрос игроку.
  rerollConfirmFn = null
} = {}) {
  if (!actor) { ui.notifications?.warn("Ритуал: не выбран Ритуалист."); return null; }
  // Пустота Парии (task-1452): ритуал в ауре мгновенно обрывается без
  // последствий срыва, Пария не участвует ни ритуалистом, ни ассистентом.
  // Обрыв — не провал: Цены Ошибки, Феномена и Завесы нет.
  const voidBreak = ritualVoidBreak(actor, (R?.assistantList ?? []).map(a => a?.actor).filter(Boolean));
  if (voidBreak) {
    await postTestCard(actor, testCardHtml({
      icon: `${veilIcon("ritual")} `, title: `Ритуал: ${esc(R?.name || item?.name || RITUAL_TYPES_MAP[R?.type]?.label || R?.type || "")}`,
      classes: "wh-ritual-card",
      threshold: `<div class="roll-threshold">${esc(voidBreak.actor.name)}: ${VOID_RITUAL_TEXT[voidBreak.reason]}</div>`,
      outcome: outcomeHtml(false, "Ритуал оборван — без последствий")
    }), { sound: false });
    return { success: false, deg: 0, threshold: null, roll: null, voidBroken: voidBreak.reason };
  }
  const veilGate = veilGateFn(item, actor);
  if (!veilGate.ok) {
    if (!game.user?.isGM) {
      ui.notifications?.warn(`${ritualVeilMessage(veilGate, item?.name)} Попросите МИ изменить Завесу или провести ритуал за вас.`);
      return null;
    }
    if (!await confirmVeil(veilGate, item?.name)) return null;
  }
  const d = ritualThreshold(R, actor, item);
  if (!d.reqOk) {
    const proceed = await confirmUnmet(actor, d.reqFailed);
    if (!proceed) return null;
  }
  // Ад в Бутылке (стр. 398): встречный тест против демона, отмеченного целью (T).
  const bottleDaemonActor = isHellInBottle(item)
    ? (dominionDemonsFn ?? (await import("./demonic-dominion.mjs")).targetedDemons)()[0] ?? null : null;
  if (isHellInBottle(item) && !bottleDaemonActor) {
    ui.notifications?.warn("Ад в Бутылке: отметьте (T) токен призванного демона.");
    return null;
  }
  // Инструктор (стр. 98): 8 часов подготовки перед ритуалом — Календарь двигается сам.
  // Ниже — только сам ритуал: отказ без цели стоит выше, иначе повторный клик двигал бы Календарь дважды.
  if (d.instructor && R.instructorPrepared) {
    await postTestCard(actor, { icon: "📜", title: "Инструктор: подготовка ассистентов",
      lines: [`<div class="roll-threshold">${INSTRUCTOR_PREP_HOURS} ч подготовки: ${await advanceWorldClock(INSTRUCTOR_PREP_HOURS * 3600)}</div>`] }, { sound: false });
  }
  // Соглашение Доблести (Кузнец Крови): любой ритуал, кроме Призыва, нарушает обет.
  {
    const { checkValourViolation } = await import("../combat/valourous-accord.mjs");
    await checkValourViolation(actor, "ritual", item ?? { name: R.type, system: { ritualType: R.type } });
  }
  // wdbc-1rno: Инфернальный Оруженосец/Рыцарь Бога — «простым N-минутным
  // ритуалом, НЕ требующим тестов». Требования к ритуалисту уже проверены/
  // подтверждены выше (ritualThreshold/confirmUnmet) — noTest снимает только
  // сам бросок и Порог, не право персонажа провести ритуал вообще.
  if (item?.system?.noTest) return castNoTestRitual(R, actor, { spawnDemonFn, bindWeaponFn, bindMountFn });
  // wdbc-1rno, шаг E: «автоматически побеждает во всех тестах Владычества
  // против него [своего Оруженосца]» — не свойство ЭТОГО предмета-ритуала
  // (Владычество разыгрывается обычными книжными ритуалами, см. Rite of
  // Audacity), а свойство ЦЕЛИ, названной в R.demonName. Гейт требований и
  // Порог с Модификаторами Призыва тут ни при чём — своего демона обязывать
  // себе подчиниться незачем никаким тестом вовсе.
  if (R.type === "dominion" && isOwnArmigerFn(actor, R.demonName)) return castAutoWinDominion(R, actor);
  if (R.type === "dominion" && R.demonName) {
    const { findBrokenDominionDemon, confirmDominionOver } = await import("../combat/warpsmith.mjs");
    const broken = findBrokenDominionDemon(actor, R.demonName);
    if (broken) {
      await confirmDominionOver(broken);
      return castAutoWinDominion(R, actor, { broken: true });
    }
  }
  // Демоническое Владычество без предмета-ритуала (core-8 п.1.4, стр. 393) —
  // встречный тест W vs W против отмеченных (T) демонов с модификаторами
  // призыва. Ритуалы-предметы типа Владычества (Дерзость, Доказательство Силы)
  // закрепляются своим навыком — их путь прежний.
  if (R.type === "dominion" && !item) {
    const { rollDemonicDominion, targetedDemons } = await import("./demonic-dominion.mjs");
    const demons = (dominionDemonsFn ?? targetedDemons)();
    if (demons.length) {
      const res = await rollDemonicDominion(actor, demons, { mods: dominionModsFromRows(d.rows), title: R.name || "Демоническое Владычество" });
      const won = res.results.some(r => r.outcome === "win");
      return { success: won, deg: 0, threshold: res.threshold, roll: res.rv, dominion: res.results };
    }
  }
  // Общий сбор модификаторов (wdbc-ct65.3): Порог ритуала считался целиком
  // ритуальной арифметикой (ritualThreshold), мимо реестра правил — Усталость
  // Ритуалиста и его Черты в него не попадали.
  const ruleMods = collectTestMods(actor, { kind: "skill", char: d.testChar || "wp", ritual: true });
  const threshold = d.threshold + ruleMods.total;
  // Dominator / Покоритель (wdbc-u0by): «Преимущество на тесты Демонического
  // Владычества» — безусловно для R.type==="dominion", авто (кнопка «Провести
  // ритуал» катает сразу, без отдельного шага под переброс).
  const dominatorAdv = R.type === "dominion" && hasDominator(actor);
  // Ведун Тьмы (Демонолог, rules/dark-seer.mjs): Преимущество, если тест
  // идёт на «правильной» I/W, а не на подменённой. Два источника
  // Преимущества не складываются — бросков всё равно два.
  const darkSeerAdv = darkSeerAdvantage(hasRuleFlag(actor, DARK_SEER_FLAG), { ...R, testChar: d.testChar });
  // Богохульная Инкантация (591-r5): время ритуала ×2 — Преимущество на все его тесты.
  const blasphemousAdv = blasphemousAdvantage(actor, R.blasphemousDouble);
  const advantage = dominatorAdv || darkSeerAdv || blasphemousAdv;
  const rolled = [];
  for (let i = 0; i < (advantage ? 2 : 1); i++) rolled.push(await new Roll("1d100").evaluate());
  const picked = pickReroll(rolled.map(r => r.total), "keepBest");
  let roll = rolled[picked.index];
  let rv = roll.total;
  // Переброс Культуры на Провале ритуала («ритуал с жертвой разумного» — знает игрок).
  let ritualRerollNote = "";
  const ritualCrit = { crit: resolveTest({ actor: actor, kind: "skill" }).crit };
  if (signedDegrees(rv, threshold, ritualCrit) <= 0) {
    const fr = await import("../combat/fail-reroll.mjs");
    const rr = await fr.rerollOnFail(actor, { kind: "skill", char: d.testChar || "wp", ritual: true },
      { threshold, rv, confirm: rerollConfirmFn ?? fr.confirmRitualReroll });
    if (rr) { roll = rr.roll; rv = rr.rv; ritualRerollNote = rr.note; }
  }
  // Замена Крови «Варп» (597-r6): +1 Успех на успешный ритуал.
  const baseDeg = signedDegrees(rv, threshold, ritualCrit);
  const warpBlood = baseDeg > 0 && hasRuleFlag(actor, "mutation.bloodReplacement.warpSuccess");
  const deg = baseDeg + (warpBlood ? 1 : 0);
  const allRolls = [roll];
  const bottle = bottleDaemonActor ? await import("./hell-bottle.mjs") : null;
  const contest = bottle ? await bottle.rollBottleContest(bottleDaemonActor, { success: deg > 0, deg: Math.max(1, Math.abs(deg)), threshold }, allRolls) : null;
  const success = contest ? contest.win : deg > 0;
  // Прошёл свой тест, но проиграл встречный — один Провал.
  const failDeg = deg > 0 ? 1 : Math.abs(deg);
  const advLabel = [dominatorAdv ? "Покоритель" : "", darkSeerAdv ? "Ведун Тьмы" : "",
    blasphemousAdv ? "Богохульная Инкантация (время ритуала ×2)" : ""].filter(Boolean).join(", ");
  const dominatorNote = picked.dropped.length
    ? ` · ${advLabel}: Преимущество, отброшено ${picked.dropped.join(", ")}` : "";
  const typeLabel = RITUAL_TYPES_MAP[R.type]?.label || R.type;
  // Разбивка Порога: к ритуальным слагаемым добавлены подписи из реестра
  // (wdbc-kuun) — Порог уже считался с Усталостью Ритуалиста, но в карточке
  // её видно не было.
  const breakdown = [...d.rows.map(r => `${r.label}: ${r.signed}`), ...ruleMods.parts].join(" · ");

  // Запасные Планы: жертва запасного гасит цену ошибки в ОБОИХ исходах — и «проигнорировать срыв»,
  // и «повторить в следующий Ход» (решение владельца 30.10.2026, Sahara fallbacks-instructor; прежнее
  // допущение «повтор цену не снимает» отменено): повтор — вторая попытка, а не расплата за первую.
  // Срыв от внешних факторов (раздел «Срыв Ритуала») в системе не моделируется —
  // перехватывается только провал на броске закрепления.
  let fallbackHtml = "";
  let ignoreFailure = false;
  if (!success && d.fallbacks) {
    const victims = reserveVictims(d.assistantRows);
    if (victims.length) {
      const choice = await fallbackChoiceFn({ actor, victims, ritualName: R.name || item?.name || typeLabel });
      const victim = victims.find(v => v.uuid === choice?.victimUuid);
      if (victim && (choice.mode === "ignore" || choice.mode === "retry")) {
        ignoreFailure = true;
        fallbackHtml = `<div class="roll-threshold" style="font-size:0.85em;"><b>Запасные Планы:</b> ${esc(victim.name)} принесён в жертву — ${choice.mode === "ignore"
          ? "срыв проигнорирован, цена ошибки не применяется."
          : "ритуал можно провести ещё раз в следующий Ход (не считается перебросом); цена ошибки не применяется."}</div>`;
      }
    }
  }
  R.warprod = hasWarprod(actor);
  const failHtml = success ? ""
    : fallbackHtml + (ignoreFailure ? "" : await ritualFailure(R, failDeg, d.prMax, allRolls, actor, item)
        // Тралл-Вирд (core-12-m п.8): «Феномен, Прорыв или Отвращение Варпа» Хозяина — на себя.
        + (actor ? (await import("../combat/thrall-wyrd.mjs")).thrallWyrdButtonHtml(actor) : ""));
  const costHtml = ignoreFailure ? "" : await ritualCostSection(R, actor, item, success, allRolls);
  const condHtml = success ? conditionPillsHtml(item) : "";
  // Токен демона — только движковый тип "summon" (действительно материализует
  // НОВОГО демона; Владычество/Связывание/Врата действуют на уже имеющегося
  // или не дают конкретной сущности) и только если ритуалист назвал демона.
  // Истинная Форма нестабильна (core-8 п.1.5): срок дестабилизации идёт у
  // каждого призванного, кроме Хоста; у Вселения в труп — свой, в Днях (ниже). Число токенов — по
  // бюджету Успехов у Презреннейших и Воинства Богов (п.1.6).
  const budget = summonBudgetKind(item);
  // Ритуалы других разделов с движковым типом «призыв» (Ищейка, Возрождение…)
  // не ставят демона в Истинную Форму — у них срока нет. Форму «Вселение/Хост»
  // выбирает R.summonForm (выпадашка в окне проведения — у роли UI).
  const summonSection = !item || item.system?.ritualType === "summon";
  const trueFormSummon = summonSection && !["vessel", "host"].includes(R.summonForm);
  // Вселение в труп тоже нестабильно: 1d5+2×W.b−Inf.b (мин. 2) Дней с лестницей
  // Завесы (стр. 394, справка Аудита core-9). Хост — своя механика, срока здесь нет.
  const destabilize = trueFormSummon ? true : summonSection && R.summonForm === "vessel" ? "vessel" : false;
  // Отложенный призыв (core стр. 395): четыре ритуала призыва можно держать незавершёнными до I.b часов.
  let delayedHtml = "";
  const participants = ritualParticipants(actor, R.assistantList).map(p => p.actor);
  if (success && contest) {
    delayedHtml = contest.line + await bottle.bottleDemon(actor, bottleDaemonActor, { successes: Math.max(1, deg), ritualName: item?.name ?? "", participants });
  } else if (success && R.type === "summon" && R.demonName) {
    const { isDelayableRitual } = await import("../rules/delayed-summon.mjs");
    const ds = await import("./delayed-summon.mjs");
    const delay = isDelayableRitual(item);
    const gates = (!item || item.system?.ritualType === "summon") ? ds.xaniteParticipants(participants) : [];
    const choice = (delay || gates.length) ? (R.delaySummon ?? await (delayChoiceFn ?? ds.askDelaySummon)(actor, R.demonName, { delay, gates })) : false;
    const data = { demonName: R.demonName, successes: deg, budget, startDestabilize: destabilize,
      ritualName: item?.name ?? R.name ?? "", dominionMods: dominionModsFromRows(d.rows) };
    if (choice?.gate) delayedHtml = await ds.lockInGate(actor, choice.gate, data);
    else if (choice && delay) delayedHtml = await ds.delaySummon(actor, data);
    if (!delayedHtml) await spawnDemonFn(R.demonName, actor.uuid, { startDestabilize: destabilize, budget, successes: deg });
  }
  const demonHtml = delayedHtml || (contest?.line ?? "") || ((success && R.demonName)
    ? `<div class="roll-threshold" style="font-size:0.85em;">Демон: <b>${esc(R.demonName)}</b>${R.type === "summon"
      ? (budget ? ` — токены по ${deg} Успех(ам) размещает МИ (сколько хватит Успехов).` : " — токен размещён на сцене.") : ""}</div>`
    : "");
  // «Сразу после призыва Главный Ритуалист может провести Демоническое
  // Владычество над призванным демоном за свободное действие» — со всеми
  // бонусами жертв и ассистентов ритуала (стр. 393). Кнопка → module/hooks.mjs.
  const dominionHtml = (success && !contest && R.type === "summon" && R.demonName && !delayedHtml)
    ? `<div class="roll-threshold" style="font-size:0.85em;">
        <button type="button" class="wh-dominion-btn" data-actor-uuid="${esc(actor.uuid)}"
          data-mods="${esc(JSON.stringify(dominionModsFromRows(d.rows)))}"
          title="Отметьте (T) призванных демонов и нажмите">👁 Демоническое Владычество (свободное действие)</button>
      </div>`
    : "";
  // Призыв Духов Стада (wdbc-xxb7) — бюджет успехов на Минотавров/Троллей/
  // Великанов распределяет ГМ в отдельном диалоге (Бестиарий игроку скрыт),
  // не сразу здесь: кнопка в карточке, обработчик — module/hooks.mjs.
  const herdHtml = (success && isHerdSpiritsRitual(item))
    ? `<div class="roll-threshold" style="font-size:0.85em;">
        <button type="button" class="wh-herd-spirits-btn" data-actor-uuid="${actor.uuid}"
          data-successes="${deg}">🐂 Распределить Духов Стада (${deg} усп.)</button>
      </div>`
    : "";

  // Ритуал Связывания Души (Sahara 581-ddee): после успеха — встречный тест с целью кнопкой карточки.
  const soulBindHtml = (success && isSoulBindingRitual(item)) ? soulBindingButtonHtml(actor, deg) : "";
  const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  // Класс `wh-ritual-card` идёт в classes: styles/ui/veil.css рисует по нему
  // блок провала ритуала селектором `.wh-ritual-card .rf-*`, то есть класс
  // обязан стоять на том же узле, что и `wh-roll-result`. Строка Порога здесь
  // своего формата (имя ритуалиста · тип ритуала вместо характеристики),
  // поэтому base — готовая строка (см. rollStatLine).
  await postTestCard(actor, testCardHtml({
    icon: `${veilIcon("ritual")} `, title: `Ритуал: ${esc(R.name || typeLabel)}`,
    classes: "wh-ritual-card",
    threshold: rollStatLine({ base: `${esc(actor.name)} · ${esc(typeLabel)}`, threshold, rv }),
    lines: [
      `<div class="roll-threshold" style="font-size:0.8em;opacity:0.85;">${esc(breakdown)}${dominatorNote ? esc(dominatorNote) : ""}</div>`,
      ...(ritualRerollNote ? [ritualRerollNote] : []),
      ...(warpBlood ? [`<div class="roll-threshold">Замена Крови (Варп): +1 Успех</div>`] : [])
    ],
    outcome: success
      ? outcomeHtml(true, `Ритуал удался — ${deg} ${deg === 1 ? "Успех" : "Успех(ов)"}`)
      : outcomeHtml(false, `Ритуал провален — ${failDeg} Провал(ов)`),
    sections: [
      demonHtml, dominionHtml, herdHtml, soulBindHtml, failHtml, costHtml, condHtml,
      `<details class="roll-dice-details"><summary>📊 Показать кубы</summary>${dice}</details>`
    ]
  }), { rolls: allRolls });

  return { success, deg, threshold, roll: rv };
}

/**
 * Ритуал без теста (wdbc-1rno) — вызывается ТОЛЬКО из castRitual выше, когда
 * item.system.noTest установлен: требования к ритуалисту уже проверены/
 * подтверждены там же. Ни Порога, ни броска книга для такого ритуала не
 * даёт вовсе — результат гарантирован, единственная цена — время (проза
 * ритуала называет его отдельно, механикой не считается).
 * @returns {Promise<{success:true, deg:1, threshold:null, roll:null}>}
 */
async function castNoTestRitual(R, actor, { spawnDemonFn, bindWeaponFn, bindMountFn }) {
  // Токен демона — та же логика, что в основном пути: только "summon" и
  // только если ритуалист (тут — сам предмет) назвал демона. asMinion
  // (Инфернальный Оруженосец/Рыцарь Бога — «без траты слотов Миньонов»)
  // проставляет system.masterUuid созданному демону. asWeapon/asMount —
  // третий/второй книжные исходы того же ритуала (ниже) — демон НЕ встаёт
  // отдельным Актором-Миньоном вовсе, поэтому оба исключены здесь.
  if (R.type === "summon" && R.demonName && !R.asWeapon && !R.asMount) {
    await spawnDemonFn(R.demonName, actor.uuid, { asMinion: !!R.asMinion, veilThinner: !!R.veilThinner, startDestabilize: !!R.startDestabilize });
  }
  // asWeapon (шаг D той же серии) — тот же ритуал, второй книжный исход:
  // демон вселяется в оружие Ритуалиста, а не встаёт Миньоном. R.weaponId —
  // id предмета-оружия на самом Ритуалисте, выбранного в диалоге проведения
  // (module/sheets/ritual-cast-dialog.mjs); нет выбранного оружия — вселять
  // некуда, ритуал всё равно засчитан (проведён), но без демона в вещи.
  let weaponHtml = "";
  if (R.type === "summon" && R.demonName && R.asWeapon) {
    const weapon = R.weaponId ? actor.items?.get(R.weaponId) : null;
    if (weapon) {
      const res = await bindWeaponFn(weapon.uuid, R.demonName, R.demonGod);
      // relayed — вселение ушло сокетом активному ГМу и выполнится у него;
      // утверждать «вселён» здесь нечестно, результат нам недоступен.
      weaponHtml = `<div class="roll-threshold" style="font-size:0.85em;">Оруженосец ${res?.relayed ? "передан МИ для вселения в оружие" : "вселён в оружие"}: <b>${esc(weapon.name)}</b>${res?.ok === false ? ` — ${esc(res.reason || "не осквернено")}` : ""}</div>`;
    } else {
      weaponHtml = `<div class="roll-threshold" style="font-size:0.85em;">Оружие для вселения не выбрано — Оруженосец остаётся в Истинной Форме.</div>`;
    }
  }
  // asMount (wdbc-1rno, «Рыцарь Бога») — третий книжный исход: демон
  // вселяется в УЖЕ ИМЕЮЩЕГОСЯ скакуна/технику персонажа, не встаёт новым
  // Актором. R.mountUuid — из диалога (обычно текущий скакун с панели
  // «ВЕРХОМ»); нет выбранного/найденного — вселять некуда, тем же приёмом,
  // что asWeapon выше.
  let mountHtml = "";
  if (R.type === "summon" && R.demonName && R.asMount) {
    const mountUuid = R.mountUuid || actor.system?.mount?.uuid || "";
    if (mountUuid) {
      const res = await bindMountFn(mountUuid, actor, R.demonName, R.demonGod);
      mountHtml = `<div class="roll-threshold" style="font-size:0.85em;">${esc(R.demonName)} ${res?.relayed ? "передан МИ для вселения в скакуна/технику" : "вселён в скакуна/технику"}${res?.mountName ? `: <b>${esc(res.mountName)}</b>` : ""}${res?.ok === false ? ` — ${esc(res.reason || "не осквернено")}` : ""}</div>`;
    } else {
      mountHtml = `<div class="roll-threshold" style="font-size:0.85em;">Скакун/техника не выбраны — ${esc(R.demonName)} остаётся в Истинной Форме.</div>`;
    }
  }
  const demonHtml = R.demonName
    ? `<div class="roll-threshold" style="font-size:0.85em;">Демон: <b>${esc(R.demonName)}</b>${R.type === "summon" && !R.asWeapon && !R.asMount ? " — токен размещён на сцене." : ""}${R.asMinion && !R.asWeapon && !R.asMount ? " Привязан Миньоном без слота." : ""}</div>${weaponHtml}${mountHtml}`
    : "";

  await postTestCard(actor, testCardHtml({
    icon: `${veilIcon("ritual")} `, title: `Ритуал: ${esc(R.name || RITUAL_TYPES_MAP[R.type]?.label || R.type)}`,
    classes: "wh-ritual-card",
    threshold: `<div class="roll-threshold">${esc(actor.name)} — ритуал не требует теста, результат гарантирован.</div>`,
    outcome: outcomeHtml(true, "Ритуал проведён"),
    sections: [demonHtml]
  }), { sound: false });

  return { success: true, deg: 1, threshold: null, roll: null };
}

/**
 * Автопобеда во Владычестве против своего же демона-Оруженосца (wdbc-1rno,
 * шаг E) — вызывается ТОЛЬКО из castRitual выше, когда R.type==="dominion" и
 * isOwnArmiger(actor, R.demonName) подтвердил цель. В отличие от
 * castNoTestRitual, это не свойство предмета (обычный ритуал Владычества
 * остаётся обычным против чужого демона) — только результат гарантирован
 * для ЭТОЙ конкретной цели, ни Порог, ни требования ритуала не отменяются
 * этой веткой (они уже проверены в castRitual выше, до этой точки).
 * @returns {Promise<{success:true, deg:1, threshold:null, roll:null}>}
 */
async function castAutoWinDominion(R, actor, { broken = false } = {}) {
  await postTestCard(actor, testCardHtml({
    icon: `${veilIcon("ritual")} `, title: `Ритуал: ${esc(R.name || RITUAL_TYPES_MAP[R.type]?.label || R.type)}`,
    classes: "wh-ritual-card",
    threshold: `<div class="roll-threshold">${esc(actor.name)} — ${broken ? "Сломленный демон автоматически проваливает встречный тест W, Владычество над ним без броска" : "Владычество над собственным Оруженосцем не требует теста, победа гарантирована"}.</div>`,
    outcome: outcomeHtml(true, `Владычество подтверждено${R.demonName ? ` — ${esc(R.demonName)}` : ""}`)
  }), { sound: false });

  return { success: true, deg: 1, threshold: null, roll: null };
}
