// module/combat/movement-actions.mjs
// ════════════════════════════════════════════════════════════════════════
//  Движение (стр. 28-30), кроме Трудного Ландшафта (движение-terrain.mjs):
//   A. Боевые типы (Полудвижение/Полное/Натиск/Бег/Выход из Боя, стр. 32) —
//      тратят ОД через action-economy.mjs, Бег ставит флаг
//      flags.warhammer-dbc.running, читаемый в module/sheets/attack-dialog.mjs
//      (модификатор атакующим по бегущему) и в action-economy.mjs (блокирует
//      Реакции бегущего). Выход из Боя ставит disengageActive — гасит
//      Свободную Атаку на следующее движение (module/combat/free-attack.mjs,
//      wdbc-2xku), блокируется Вызовом/Challenge (system.conditions.challenged).
//      Все пять также ставят flags.warhammer-dbc.movedThisTurn — тот же флаг
//      ставит и просто перемещение токена по канвасу (initMovedFlagTracking,
//      конец файла), независимо от того, было ли оно объявлено кнопкой отсюда.
//      И дописывают свою дистанцию (SPD×N) в бюджет пути Хода
//      (grantMoveAllowance, flags.warhammer-dbc.moveAllowanceThisTurn): сумма
//      объявленного — сколько токен может пройти за Ход; дальше его не пускает
//      combat/path-limit.mjs (wdbc-l2urs, rules/movement-path.mjs).
//      Читается Импульсным (wp.impulse, attack-dialog.mjs — бонус к очередям
//      удваивается, пока стрелок НЕ двигался). Снимается resetActionEconomy
//      в начале следующего Хода актора (action-economy.mjs) — тот же приём,
//      что у running/exposedAggressive. НЕ путать с system.movedThisTurn на
//      схеме Техники (data/actor/vehicle.mjs) — другое поле, другой владелец,
//      сбрасывается вручную ГМом, сюда отношения не имеет.
//   B. Отдельные механики кнопками (Карабканье/Прыжки/Плавание/Падение/
//      Полёт) — по образцу showDifficultTerrainDialog из movement-terrain.mjs:
//      Dialog + тест 1d100 + чат-карточка исхода.
//   C. Марш/Бег/Форсированный марш вне боя (нарратив) — кумулятивный тест T
//      каждый час (flags.warhammer-dbc.marchHours, −10 за каждый час), провал → addFatigue
//      (module/sheets/tabs/conditions.mjs), побочный флаг marchPPenalty
//      читает marchPenalty() там же (actor-sheet.mjs, _getMarchPenalty).
//  Кнопка Token HUD — initMovementActionsHud(), по образцу
//  initDifficultTerrainHud из movement-terrain.mjs; та же панель — на
//  вкладке БОЙ (templates/actor/parts/tab-combat.hbs, combat.mjs).
// ════════════════════════════════════════════════════════════════════════

import { carriageBlocksRun } from "../rules/launcher-mods.mjs";
import { FAST_MOVE_FLAG } from "../rules/hard-target.mjs";
import { HIP_SHOOTING_FLAG, hipShootingWeapon } from "../rules/gunner-talents.mjs";
import { RUN_AND_GUN_PENDING_FLAG, hasRunAndGun } from "../rules/run-and-gun.mjs";
import { runAndGunOfferHtml, markChargeChecked, markChargeFailed, chargeFailedThisRound } from "./free-shot.mjs";
import { offerRunningThrow } from "./running-throw.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollStatLine } from "../helpers/test-card.mjs";
import { spendActionPoints, isEncounterActive, FULL_MOVE_HALF_FLAG } from "./action-economy.mjs";
import { addFatigue, fatiguePenalty, conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { fallDamageSectionHtml } from "./fall-damage.mjs";
import { digitigradeGroupingBonus } from "../rules/digitigrade.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { falseAdvanceOffered } from "../rules/melee-talents.mjs";
import { showMovementRing, clearRangeRings } from "./range-rings.mjs";
import { clearRangeCells } from "./range-cells.mjs";
import { showReachableCells } from "./reachable-cells.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";
import { spendRecoil, recoilRemaining, spdMeters } from "./recoil-pool.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { unnaturalRating, unnaturalDegreeBonus } from "../rules/unnatural-characteristic.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { NO_RUN_CAP, RUBRICAE } from "../rules/rubricae.mjs";
import { crawlerMoveBan, markCrawlerMove } from "../rules/crawler.mjs";
import { critNoRunBan, critRunFatigue } from "./crit-penalties.mjs";
import { isRoundCapabilityAvailable, markRoundCapabilityUsed } from "../apps/game-session.mjs";
import { raceMatches } from "../rules/race.mjs";
import { isGrappled, manifestedGift } from "../rules/predicates.mjs";
import { grappleMoveAllowed } from "./grapple.mjs";
import { pickReroll } from "../rules/reroll-pick.mjs";
import { enemyContactTokenDocs, offerFreeAttack } from "./free-attack.mjs";
import { equippedLegacyWeaponWithMutation } from "../rules/legacy-weapon.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { MELEE_STANCES } from "../constants/combat.mjs";
import { twoHandedTestPenalty, TWO_HANDED_PENALTY_LABEL } from "../rules/hands.mjs";
import { uselessCount } from "../rules/useless-limbs.mjs";
import { divineProtectionActive } from "../rules/death-save.mjs";
import { hasDodgeTalent, catfallHeight, catfallLeg, CATFALL_TUCK_BONUS } from "../rules/dodge-talents.mjs";
import { equippedTerminatorArmour } from "../rules/terminator-armour.mjs";
import { heavyBodyMoveBan, heavyBodyLimitsRun, heavyBodyOf } from "../rules/heavy-body.mjs";
import { hasSpeedTalent, standUpApCost, jumpApCost, repositionAvailable, sprintFatigueDue, breacherReady } from "../rules/speed-talents.mjs";
import { leapUpDenied, standUpExtraApCost } from "../rules/takedown.mjs";
import { isHandShield } from "./hand-shield.mjs";
import { PATH_LIMIT_OFF_FLAG, PATH_LIMIT_ACTOR_TYPES, grantMoveAllowance, isForcedMove } from "../rules/movement-path.mjs";
import { isNextMoveForced, toggleNextMoveForced } from "./forced-next-move.mjs";
import { talentMoveDefsFor } from "../rules/talent-moves.mjs";
import { movementApCost, movementApNote } from "./psychic-sprint.mjs";
import { movesPosition } from "../helpers/token-after-update.mjs";

// Захват (стр. 12, wdbc-x1nz.2.31): «только действия Борьбы или не-Физические»
// — Движение Физическое (см. тип действия «Физическое», стр. 12), поэтому
// каждое боевое объявление движения ниже сначала спрашивает isGrappled.
// Действия Борьбы (Оторваться и т.п.) живут в combat/grapple.mjs и этот гейт
// не проходят — им сюда не заходить.
function _blockedByGrapple(actor, { move = false } = {}) {
  // Куколка в контакте с металлом: Раунд без движения (combat/tech-assassin.mjs::useChrysalis).
  if (actor?.getFlag?.("warhammer-dbc", "chrysalisStill")) {
    ui.notifications.warn("⚠️ Куколка: в этом Раунде без движения.");
    return true;
  }
  if (!isGrappled(actor)) return false;
  // «Полудвижение и Движение, если его Размер больше цели» — держащему
  // (wdbc-x1nz.2.75); Бег/Натиск/Вольт и прочее — нет.
  if (move && grappleMoveAllowed(actor)) return false;
  ui.notifications.warn("⚠️ В Захвате: доступны только действия Борьбы или не-Физические (стр. 12).");
  return true;
}

// Локус Стремительности (стр. 29, wdbc-smc): бонусное полудействие, которое
// можно потратить ТОЛЬКО на Движение (не на атаку/что-либо ещё) — раз в
// Раунд, тот же троттлинг, что у technique.baseFullAttack (game-session.mjs).
const BONUS_HALF_MOVE_CAPABILITY = "action.bonusHalfMove";

/**
 * Достижимость SPD×N вокруг токена актора — честная подсветка клеток
 * (wdbc-rgi8), а на Gridless сцене (клетки не применимы) резервный круг
 * showMovementRing (M-ступень wdbc-fb2d). Гасит подсветку/кольца дальности
 * атаки (range-cells.mjs/range-rings.mjs), если прицеливание было активно —
 * один активный канвас-оверлей за раз, как и раньше.
 */
function _showReachRing(actor, meters) {
  const token = actor?.getActiveTokens?.(false)?.[0] ?? null;
  if (!token) return;
  clearRangeRings();
  clearRangeCells();
  if (!showReachableCells(token, meters)) showMovementRing(token, meters);
}

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

/** Добавляет к сбору collectTestMods штраф «тест двумя руками» (rules/hands.mjs), если он есть. */
function _withTwoHandedPenalty(mods, actor) {
  const value = twoHandedTestPenalty(actor);
  if (!value) return mods;
  return {
    list:  [...mods.list, { label: TWO_HANDED_PENALTY_LABEL, value }],
    total: mods.total + value,
    parts: [...mods.parts, `${TWO_HANDED_PENALTY_LABEL} ${sgn(value)}`]
  };
}

/** Потеря ОБЕИХ ног (стр. 30-31, wdbc-r5o7.5): «не может ходить» — жёсткий запрет, не тест. */
function _bothLegsLost(actor) {
  // Бесполезная нога (wdbc-x1nz.2.99) считается как потерянная.
  return (Number(actor.system.conditions?.lostLegsCount) || 0) + uselessCount(actor.system, "leg") >= 2;
}

/**
 * Божественная Защита (стр. 233, rules/death-save.mjs): «в любом бою до конца
 * сессии он может совершать только полудвижения» — Полное Движение, Натиск и
 * Бег запрещены. true — запрещено, предупреждение уже показано.
 */
function _blockedByDivineProtection(actor, label) {
  if (!divineProtectionActive(actor)) return false;
  ui.notifications.warn(`⚠️ Божественная Защита: до конца сессии — только полудвижения (${label} недоступен).`);
  return true;
}

/** Потеря ОБЕИХ стоп: сам факт не блокирует движение, но требует Acrobatics−10 «просто чтобы идти». */
function _bothFeetLost(actor) {
  return (Number(actor.system.conditions?.lostFeetCount) || 0) >= 2;
}

/**
 * Без обеих стоп «персонаж требует броска на Acrobatics–10 просто чтобы
 * ходить, балансируя на обрубках» («Раны и Урон», стр. 43; wdbc-x1nz.2.97
 * п.4). Раньше это был Dialog.confirm «бросок сделан?» и только у части
 * движений — теперь настоящий бросок на КАЖДОМ боевом движении (Полу/Полное/
 * Натиск/Бег/Выход из Боя/Полушаг/свободное Полудвижение Наследия).
 *
 * Порог — тем же приёмом, что Прыжок (_resolveJump): Навык + общий сбор
 * collectTestMods, поэтому штрафы тела доезжают сами — в том числе −20
 * «на все тесты Движения» той же потери стоп (conditions.lostFeetOrLegs,
 * rules/library/conditions.mjs), итого Acrobatics−30 по книге (−10 броска
 * + −20 Движения). _d100 с actor — Помеха после Полного Движения тоже
 * доезжает. Карточка броска — в чат всегда; вызыватель решает, что значит
 * провал для ОД (см. каждое движение ниже).
 *
 * @returns {Promise<boolean>} true — пошёл, false — не удержался
 */
async function _rollWalkOnStumps(actor, moveLabel) {
  const acro = skillTotal(actor, "acrobatics");
  const bodyMods = collectTestMods(actor, { kind: "skill", skill: "acrobatics", char: "ag" });
  const threshold = acro - 10 + bodyMods.total;
  const { rv, passed, deg, unnatLine } = await _d100(threshold, actor, { charKey: "ag" });
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Удержался на обрубках: ${esc(moveLabel)}.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Не удержал равновесие: ${esc(moveLabel)} не совершено.</span>`;
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run", passed ? "#b0a080" : "#c0392b")}${esc(actor.name)} — Ходьба без обеих стоп</div>
    ${rollStatLine({ label: "Acrobatics", base: acro, parts: ["−10 (без обеих стоп)", ...bodyMods.parts], threshold, rv })}
    <div class="roll-outcome">${outcome}</div>${unnatLine}
  </div>`);
  return passed;
}

/**
 * Бионическая Нога Poor.Q (core стр. 263): «при совершении Бега или Натиска персонаж должен
 * пройти тест на А+0, или падает и останавливается на полпути к назначенному месту».
 * Провал — Повален; сколько ещё можно пройти (половину) решает вызыватель.
 * @returns {Promise<boolean>} true — ноги выдержали (или Poor.Q ноги нет)
 */
export async function rollPoorBionicLeg(actor, moveLabel) {
  const leg = [...(actor?.items ?? [])].find(i => i?.type === "implant" && i.system?.installed
    && i.system?.quality === "poor" && itemHasName(i, "Bionic Leg"));
  if (!leg) return true;
  const ag = Number(actor.system.characteristics?.ag?.total) || 0;
  const bodyMods = collectTestMods(actor, { kind: "characteristic", char: "ag" });
  const threshold = ag + bodyMods.total;
  const { rv, passed, deg, unnatLine } = await _d100(threshold, actor, { charKey: "ag" });
  if (!passed) {
    const fields = conditionApplyFields("prone", null, actor);
    if (Object.keys(fields).length) await actor.update(fields);
  }
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Нога выдержала: ${esc(moveLabel)}.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Падает на полпути: пройти можно только половину, дальше — Повален.</span>`;
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run", passed ? "#b0a080" : "#c0392b")}${esc(actor.name)} — ${esc(moveLabel)} на Бионической Ноге Poor.Q</div>
    ${rollStatLine({ label: "A", base: ag, parts: bodyMods.parts, threshold, rv })}
    <div class="roll-outcome">${outcome}</div>${unnatLine}
  </div>`);
  return passed;
}

/**
 * Флаг «двигался в этом Ходу» — ставят и Действия Движения ниже (раздел A),
 * и реальное перемещение токена по канвасу (initMovedFlagTracking, конец
 * файла). Идемпотентно: повторная постановка уже true — без лишнего update.
 */
export async function markMovedThisTurn(actor) {
  if (!actor || actor.getFlag("warhammer-dbc", "movedThisTurn")) return;
  await actor.setFlag("warhammer-dbc", "movedThisTurn", true);
  // Бросок на Бегу (Талант Метания): первое Движение Хода в бою — предложить тест Acrobatics−10 (combat/running-throw.mjs).
  await offerRunningThrow(actor);
}

/**
 * Категория «сколько подвигался в этом Ходу» — грубее movedThisTurn (тот
 * только boolean), нужна Snapshot/Выстрелу Навскидку (wdbc-1rno,
 * dodge.core.snapshot: «подвигался не больше полудвижения»). "half" —
 * Полудвижение/Выход из Боя (оба SPD×1, одна физическая дистанция несмотря
 * на разную стоимость ОД); "full" — Полное Движение/Бег/Натиск (SPD×2 и
 * больше). Монотонно: однажды поставленное "full" не откатывается назад на
 * "half" в рамках Хода (declareHalfMove после declareFullMove — тот же Ход,
 * дистанция уже была больше половины). Сырое перемещение токена мышью
 * (initMovedFlagTracking ниже) категорию сам не ставит; её по честно
 * измеренному пути выставляет combat/path-limit.mjs::onMoveToken (wdbc-l2urs):
 * прошёл за Ход дальше Полудвижения — "full", даже если Действие Движения не
 * объявлялось.
 */
export async function markMoveDegreeThisTurn(actor, degree) {
  if (!actor) return;
  const current = actor.getFlag("warhammer-dbc", "moveDegreeThisTurn");
  if (current === "full" || current === degree) return;
  await actor.setFlag("warhammer-dbc", "moveDegreeThisTurn", degree);
}

// Бюджет пути Хода (wdbc-l2urs): сумма записей grantMoveAllowance — сколько
// метров токену разрешено пройти за Ход, дальше combat/path-limit.mjs не
// пускает (rules/movement-path.mjs). Функция вынесена в чистый модуль, чтобы
// Удар Ассасина, Пересилить и прочие движения могли писать в бюджет, не
// импортируя этот файл (он тянет Захват и пол-боя). Звать ПОСЛЕ того, как
// Движение состоялось, — запрещённое или проваленное ничего не даёт. Гасится
// в начале следующего Хода владельца (реестр rules/turn-flags.mjs).
export { grantMoveAllowance };

// Внутренние гейты/кольцо дальности — для combat/talent-move.mjs (Движение по Таланту, task-bbe1).
export { _blockedByGrapple as blockedByGrapple, _showReachRing as showReachRing, _bothLegsLost as bothLegsLost };

/**
 * Начало боя: флаги «двигался» (movedThisTurn, moveDegreeThisTurn) остались от расстановки токенов ДО боя
 * (initMovedFlagTracking метит любое перемещение, и вне боя тоже), а гасит их только начало СВОЕГО Хода.
 * Без этой чистки Скорость Сокола («не двигался») ложно отказывала бы до первого Хода, а Импульсное оружие
 * считало бы расстановку движением. Зовёт ГМ из combatStart (hooks.mjs).
 * @param {Combat} combat
 */
export async function clearStaleMovedFlags(combat) {
  for (const combatant of combat?.combatants ?? []) {
    const actor = combatant?.actor;
    if (!actor?.getFlag) continue;
    for (const key of ["movedThisTurn", "moveDegreeThisTurn"]) {
      if (actor.getFlag("warhammer-dbc", key) !== undefined) await actor.unsetFlag("warhammer-dbc", key);
    }
  }
}

/**
 * Тумблер «Следующий сдвиг — вынужденный» (толчок, перевозка): ровно одно
 * следующее перетаскивание токена не считается в лимит пути и гаснет само
 * (combat/forced-next-move.mjs, обвязка — combat/path-limit.mjs).
 */
export function toggleForcedNextMove(actor) {
  if (!actor?.uuid) return false;
  const on = toggleNextMoveForced(actor.uuid, actor.name);
  ui.notifications.info(on
    ? `${actor.name}: следующий сдвиг токена вынужденный — в лимит пути не пойдёт (сработает один раз).`
    : `${actor.name}: вынужденный сдвиг отключён.`);
  return on;
}

/** ГМ: снять/вернуть лимит пути конкретному персонажу (особый случай, сломавшаяся история). */
export async function togglePathLimitOff(actor) {
  if (!actor) return;
  const off = !!actor.getFlag("warhammer-dbc", PATH_LIMIT_OFF_FLAG);
  if (off) await actor.unsetFlag("warhammer-dbc", PATH_LIMIT_OFF_FLAG);
  else await actor.setFlag("warhammer-dbc", PATH_LIMIT_OFF_FLAG, true);
  ui.notifications.info(off
    ? `${actor.name}: лимит пути за Ход снова действует.`
    : `${actor.name}: лимит пути за Ход снят (МИ).`);
}

// Полёт (стр. 30) доступен только актору с Чертой Flyer/Hoverer (module/rules/
// mount.mjs держит тот же список для скакунов/байков — здесь та же проверка,
// но по Чертам самого актора, а не его скакуна).
const FLIGHT_TRAIT_NAMES = ["Flyer", "Летун", "Летающий", "Hoverer", "Парящий"];
const FLYER_TRAIT_NAMES  = ["Flyer", "Летун", "Летающий"];
const FLIGHT_TRAIT_ITEM_TYPES = new Set(["trait", "vehicleTrait"]);

export function actorCanFly(actor) {
  return (actor?.items ?? []).some(item =>
    FLIGHT_TRAIT_ITEM_TYPES.has(item?.type)
    && FLIGHT_TRAIT_NAMES.some(name => itemHasName(item, name)))
    || manifestedGift(actor, "Крылья");
}

// Hoverer БЕЗ Flyer поднимается только на Приземную (стр. 30: «Персонажи с
// Трейтом Flyer или Hoverer могут подниматься на Приземную... а Персонажи с
// Трейтом Flyer — перемещаться... на Низкую» и выше) — Низкая/Высокая требуют
// именно Flyer, отдельно от общего гейта actorCanFly выше.
export function actorHasFlyer(actor) {
  return (actor?.items ?? []).some(item =>
    FLIGHT_TRAIT_ITEM_TYPES.has(item?.type)
    && FLYER_TRAIT_NAMES.some(name => itemHasName(item, name)))
    // Дар Одержимого «Крылья» — Flyer (A.b×2), пока демон проявлен.
    || manifestedGift(actor, "Крылья");
}

// Half-Step/Полушаг (Талант, стр. 12, wdbc-9wvm): доступен только с этим
// Талантом — та же проверка присутствия по имени, что у actorCanFly выше.
export function actorHasHalfStep(actor) {
  return hasAbility(actor, "ability.halfStep", "Half-Step", "talent");
}

/** Итог Навыка (с учётом Тренировки) — умолчание на саму характеристику,
 *  если записи Навыка на акторе нет вовсе. Экспортирована — тем же приёмом
 *  пользуется module/combat/assassin-strike.mjs (wdbc-qpcg), чтобы не
 *  дублировать формулу. */
export function skillTotal(actor, key) {
  const sk = actor.system.skills?.[key];
  if (sk?.total != null) return sk.total;
  const charKey = SKILLS_DEF[key]?.char;
  return actor.system.characteristics?.[charKey]?.total ?? 0;
}

/**
 * 1d100 против порога — степень считает общее ядро module/rules/roll-outcome.mjs
 * (wdbc-5dvx). `actor` — необязателен: если задан и на нём висит
 * fullMoveDisadvantage (стр. 28, wdbc-x1nz.2.34 — «после Полного Движения
 * можно ещё полудействие, не Атаку, но его тесты с Помехой»), бросок берёт
 * ХУДШИЙ из двух d100 (та же общая Помеха, что и «Кубик» диалога атаки —
 * rules/reroll-pick.mjs::pickReroll("keepWorst")) и гасит флаг — на большее,
 * чем один следующий тест, книжная Помеха не рассчитана. Прочие вызыватели
 * _d100 (Падение, Марш) actor не передают — их Полное Движение не касается.
 */
/**
 * Строка «⬆ Неестественная Ловкость (4): +2 Успеха (уже в итоге)» под
 * результатом карточки движения (пачка Г п.11, макет одобрен Сергеем 30.11) —
 * только при Успехе с прибавкой. Пусто — строки нет.
 */
const successWord = n => (n % 10 === 1 && n % 100 !== 11) ? "Успех" : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? "Успеха" : "Успехов";

export function unnaturalLineHtml(charKey, rating, unnat) {
  if (!(unnat > 0)) return "";
  const label = CHARACTERISTICS[charKey]?.label ?? String(charKey ?? "");
  return `<div class="roll-threshold" style="font-size:0.8em;opacity:0.85;">⬆ Неестественная ${esc(label)} (${rating}): +${unnat} ${successWord(unnat)} (уже в итоге)</div>`;
}

async function _d100(threshold, actor = null, { charKey = null, unnaturalOf = actor } = {}) {
  let roll = await new Roll("1d100").evaluate();
  let rv = roll.total;
  if (actor?.getFlag?.("warhammer-dbc", "fullMoveDisadvantage")) {
    const roll2 = await new Roll("1d100").evaluate();
    const picked = pickReroll([rv, roll2.total], "keepWorst");
    if (picked.index === 1) { roll = roll2; rv = picked.value; }
    await actor.unsetFlag("warhammer-dbc", "fullMoveDisadvantage");
  }
  const { success: passed, deg: rawDeg } = testOutcome(rv, threshold);
  // Сверхъестественная Характеристика (книга, стр. 26): на Успехе +1 Успех за
  // каждые полные 2 рейтинга по Характеристике теста — и в карабканье,
  // прыжках, плавании, Группировании и маршах, где от Успехов прямо зависят
  // метры и урон (пример книги: Раптор с Unnatural S (4) — +2 Успеха Athletics).
  const rating = unnaturalRating(unnaturalOf, charKey);
  const unnat = passed ? unnaturalDegreeBonus(rating) : 0;
  return { roll, rv, passed, deg: rawDeg + unnat, unnat, unnatLine: unnaturalLineHtml(charKey, rating, unnat) };
}

/**
 * Ложный Натиск (rules/melee-talents.mjs, Sahara 3-8dc5): после Полудвижения/Полного
 * движения, закончившегося в контакте с врагом, — один Финт или Давление за свободное
 * действие. Кнопки на карточке Движения; обработчик — hooks.mjs (.wh-false-advance-btn),
 * раз на карточку. «В контакте с врагом» система не меряет — подтверждает игрок.
 */
export function falseAdvanceHtml(actor) {
  if (!falseAdvanceOffered(actor)) return "";
  return `<div class="roll-threshold">🎭 Ложный Натиск: закончили движение в контакте с врагом — один Финт или Давление за свободное действие (один раз на это движение).</div>
    <button class="wh-false-advance-btn" type="button" data-kind="feint" data-actor-uuid="${actor.uuid}">Финт (свободное действие)</button>
    <button class="wh-false-advance-btn" type="button" data-kind="press" data-actor-uuid="${actor.uuid}">Давление (свободное действие)</button>`;
}

async function _postCard(actor, content) {
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content,
    sound: CONFIG.sounds.dice
  }, game.settings.get("core", "rollMode")));
}

// ════════════════════════════════════════════════════════════════════════
// A. Боевые типы движения (стр. 32)
// ════════════════════════════════════════════════════════════════════════

export async function declareHalfMove(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor, { move: true })) return;
  // Потеря обеих ног (стр. 30-31, wdbc-r5o7.5): «не может ходить» вообще.
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  const useBonus = hasRuleFlag(actor, BONUS_HALF_MOVE_CAPABILITY)
    && isRoundCapabilityAvailable(actor, BONUS_HALF_MOVE_CAPABILITY);
  if (useBonus) {
    await markRoundCapabilityUsed(actor, BONUS_HALF_MOVE_CAPABILITY);
  } else if (!await spendActionPoints(actor, 1, { physical: true })) {
    return ui.notifications.warn("⚠️ Не хватает ОД.");
  }
  // wdbc-x1nz.2.97 п.4: бросок ПОСЛЕ оплаты — провал съедает действие, как
  // проваленный Прыжок/Карабканье ниже (попытка была, движения нет).
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Полудвижение")) return;
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "half");
  await grantMoveAllowance(actor, "half", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — Полудвижение</div>
    <div class="roll-threshold">${useBonus
      ? "Бонусное полудействие (Локус Стремительности, 0 ОД)."
      : "Полудействие (1 ОД)."} Перемещение до SPD×1.</div>
    ${falseAdvanceHtml(actor)}
  </div>`);
}

/**
 * Лучшая Часть Отваги/skilled 5-6, Оружие Наследия, стрелковая ветка
 * (wdbc-1rno.35, стр. 427): «Если выстрел этого оружия не убил и не
 * обезвредил цель, персонаж может совершить Полудвижение за свободное
 * действие.» Кнопка живёт на карточке урона (combat/legacy-weapon-brave-
 * heart.mjs) — «жива и не обезврежена» стол подтверждает самим кликом, тот
 * же честный уровень, что Kiss of Mimic/Silent Elimination (damage.mjs).
 * Без spendActionPoints вовсе — свободное действие, 0 ОД.
 */
export async function declareLegacyBraveHeartMove(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  // Свободное действие — провал броска просто отменяет шаг, ОД не было.
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Полудвижение")) return;
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "half");
  await grantMoveAllowance(actor, "braveHeart", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — Лучшая Часть Отваги</div>
    <div class="roll-threshold">Свободное действие (0 ОД) — выстрел не убил и не обезвредил цель. Перемещение до SPD×1.</div>
  </div>`);
}

export async function declareFullMove(actor, { hipShooting = false } = {}) {
  if (!actor) return;
  if (_blockedByDivineProtection(actor, "Полное Движение")) return;
  if (_blockedByGrapple(actor, { move: true })) return;
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  const fullMoveAp = movementApCost(actor, 2);
  if (!await spendActionPoints(actor, fullMoveAp, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Полное Движение")) return;
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "full");
  await grantMoveAllowance(actor, "full", actor.system.movement?.move);
  // Стр. 28, wdbc-x1nz.2.34: доп. полудействие после Полного Движения (не
  // Атака) — его тест с Помехой. По решению пользователя автоматизировано
  // только для следующего Карабканья/Прыжка/Плавания этого же Хода (они уже
  // проходят через общий _d100(threshold, actor)) — остальные возможные
  // полудействия разбросаны по десяткам разных диалогов, подключать некуда.
  // Флаг гасится первым же использованием _d100 с actor, а на случай, если
  // не потратится вовсе, есть и turn-scoped safety-net (TURN_SCOPED_FLAGS).
  await actor.setFlag("warhammer-dbc", "fullMoveDisadvantage", true);
  // Полудействие после перемещения (Sahara task-5003) — оплачивает его метка, а не ОД:
  // атаке она не годится (combat/action-economy.mjs::FULL_MOVE_HALF_FLAG). У Стрельбы от
  // Бедра выстрел уже входит в то же Полное действие — второго полудействия она не даёт.
  if (!hipShooting && isEncounterActive()) await actor.setFlag("warhammer-dbc", FULL_MOVE_HALF_FLAG, true);
  // Стрельба от Бедра (rules/gunner-talents.mjs, Sahara 3-5fbf): то же Полное Движение за 2 ОД, но одиночный
  // выстрел этого Хода входит в то же действие — без ОД; метка взводит кнопку выстрела (combat/free-shot.mjs).
  if (hipShooting) await actor.setFlag("warhammer-dbc", HIP_SHOOTING_FLAG, true);
  _showReachRing(actor, actor.system.movement?.move);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — ${hipShooting ? "Стрельба от Бедра (Полное Движение + Одиночный Выстрел)" : "Полное Движение"}</div>${hipShooting ? `
    <div class="roll-threshold">Стрельба от Бедра: один Одиночный Выстрел (не Избирательный, без Прицеливания, не длинная винтовка и не тяжёлое) в этом Ходу — без дополнительных ОД.</div>
    <button class="wh-free-shot-btn" type="button" data-kind="hipShooting" data-actor-uuid="${actor.uuid}">🎯 Выстрел от бедра</button>` : ""}
    <div class="roll-threshold">Полное действие (${fullMoveAp} ОД). Перемещение до ${hasSpeedTalent(actor, "sprint") ? "SPD×3 (Спринт — на дистанцию Натиска)" : "SPD×2"}.</div>${movementApNote(actor)}
    <div class="roll-threshold" style="font-size:0.85em;">${hipShooting ? "" : "Осталось полудействие (не атака) — оплатится само, без ОД. "}Тесты этого Хода получают Помеху (стр. 32): Карабканье/Прыжок/Плавание — сами, окно теста Навыка/Характеристики — выбрана заранее.</div>
    ${falseAdvanceHtml(actor)}
  </div>`);
}

export async function declareCharge(actor) {
  if (!actor) return;
  if (_blockedByDivineProtection(actor, "Натиск")) return;
  if (_blockedByGrapple(actor)) return;
  // Повален (стр. 30-31, wdbc-r5o7.2): «нельзя Бег и Натиск».
  if (actor.system.conditions?.prone)
    return ui.notifications.warn("⚠️ Повален — нельзя объявить Натиск. Сначала встать (Полудействие).");
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  // Стойки с noCharge (стр. 15: Частокол — древковое оружие мешает Натиску;
  // Защитная, wdbc-x1nz.2.66.6 — «не даёт совершать Натиск») — тот же флаг,
  // что уже гейтит пилюлю Базы «Натиск» в диалоге атаки (module/sheets/
  // attack/selection.mjs::computeBaseOptions), здесь для отдельной HUD-кнопки.
  const stanceKey = actor.system?.meleeStance || "standard";
  if (MELEE_STANCES[stanceKey]?.noCharge) {
    return ui.notifications.warn(`⚠️ Недоступно в Стойке «${MELEE_STANCES[stanceKey].label}».`);
  }
  // Прикрывающий Огонь (Талант Стрелка): бывшие противники стрелка проходят тест Подавления при Натиске на него;
  // провал — Натиск не объявляется (проверка ДО отметок Натиска и движения).
  if (chargeFailedThisRound(actor)) {
    return ui.notifications.warn(`⚠️ ${actor.name}: тест Подавления (Прикрывающий Огонь) в этом Раунде уже провален — Натиск не удался.`);
  }
  // Ползун (core-12-m п.9): Бег или Натиск — раз в 2 Раунда.
  const crawlerCharge = crawlerMoveBan(actor) || critNoRunBan(actor);
  if (crawlerCharge) return ui.notifications.warn(`⚠️ ${crawlerCharge}`);
  // wdbc-x1nz.2.97 п.4: без обеих стоп — тот же бросок, что у ходьбы. ОД
  // Натиска обычно списываются на броске атаки; раз до атаки дело не дошло,
  // провал списывает их здесь (Полное действие потрачено на попытку — тот же
  // исход, что у проваленных Полудвижения/Бега). База «Натиск» не ставится.
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Натиск")) {
    await spendActionPoints(actor, 2, { physical: true });
    return;
  }
  // Бионическая Нога Poor.Q: упал на полпути — до врага не добежал, Натиска нет, ОД потрачены.
  if (!await rollPoorBionicLeg(actor, "Натиск")) {
    await spendActionPoints(actor, 2, { physical: true });
    await markMovedThisTurn(actor);
    await grantMoveAllowance(actor, "charge", Math.floor((Number(actor.system.movement?.charge) || 0) / 2));
    return;
  }
  const { coveringFireChargeCheck } = await import("./covering-fire.mjs");
  if (!await coveringFireChargeCheck(actor)) {
    await markChargeFailed(actor);
    return ui.notifications.warn(`⚠️ ${actor.name}: тест Подавления (Прикрывающий Огонь) провален — Натиск не удался.`);
  }
  await markChargeChecked(actor);   // окно атаки с Базой «Натиск» в этом Раунде проверку не повторяет
  await markCrawlerMove(actor);
  await critRunFatigue(actor);
  await actor.update({ "system.meleeBase": "charge",
                       [`flags.warhammer-dbc.${FAST_MOVE_FLAG}`]: true });
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "full");
  await grantMoveAllowance(actor, "charge", actor.system.movement?.charge);
  // Стрельба на Бегу (Талант Стрелка, rules/run-and-gun.mjs): метка «свободный выстрел на Натиске не сделан».
  if (hasRunAndGun(actor)) await actor.setFlag("warhammer-dbc", RUN_AND_GUN_PENDING_FLAG, true);
  _showReachRing(actor, actor.system.movement?.charge);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("sword","#ff9d4d")}${esc(actor.name)} — Натиск</div>${runAndGunOfferHtml(actor)}
    <div class="roll-threshold">Перемещение до ${heavyBodyLimitsRun(actor) ? `${actor.system.movement?.charge ?? 0} м (${heavyBodyOf(actor)?.cap === "spd3" ? "Громыхающий Гигант — всего не больше SPD×3 за Ход" : "тяжёлое тело — не дальше Полного Движения"})` : hasSpeedTalent(actor, "preternaturalSpeed") ? "SPD×6 (Запредельная Скорость — на дистанцию Бега)" : "SPD×3"} (не менее 4м), заканчивая в контакте с противником.</div>
    <div class="roll-threshold" style="font-size:0.85em;">База «Натиск» выбрана — рукопашный приём +20, ${movementApCost(actor, 2)} ОД спишутся на броске атаки.</div>${movementApNote(actor)}
  </div>`);
}

/**
 * Выход из Боя (wdbc-2xku): Полное действие, перемещение до SPD×1, не
 * провоцирует Свободную Атаку (module/combat/free-attack.mjs) — ставит разовый
 * флаг disengageActive, гасящий первое же обнаруженное перемещение этого
 * токена. Вызов/Challenge (X) блокирует добровольный выход из рукопашной,
 * пока наложено system.conditions.challenged (снимается по книге — кроме
 * уклонения от атаки по площади, решает ГМ, поэтому подтверждение, а не
 * жёсткий запрет).
 */
export async function declareDisengage(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  if (actor.system.conditions?.challenged) {
    const confirmed = await Dialog.confirm({
      title: "Вызов (Challenge)",
      content: `<p>${esc(actor.name)} под эффектом Вызова: нельзя добровольно выходить из рукопашной, кроме как чтобы увернуться от атаки по площади.</p><p>Это тот самый случай?</p>`
    });
    if (!confirmed) return;
  }
  if (!await spendActionPoints(actor, 2, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Выход из Боя")) return;
  await actor.setFlag("warhammer-dbc", "disengageActive", true);
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "half");
  await grantMoveAllowance(actor, "disengage", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  // Прикрывающий Огонь (Талант Стрелка, combat/covering-fire.mjs): враги в контакте запоминаются ДО движения.
  // Динамический импорт — файл сам тянет free-attack/suppression, статический круг не нужен.
  const { offerCoveringFire } = await import("./covering-fire.mjs");
  const coverHtml = await offerCoveringFire(actor);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#4dffa6")}${esc(actor.name)} — Выход из Боя</div>
    <div class="roll-threshold">Полное действие (2 ОД). Перемещение до SPD×1, не провоцирует Свободную Атаку.</div>${coverHtml}
  </div>`);
}

/**
 * Лучшая Часть Отваги/skilled 5-6, Оружие Наследия, рукопашная ветка
 * (wdbc-1rno.35, стр. 427): «Персонаж может пройти тест на Charm+0 vs P+0
 * или Inf+0 vs P+0, чтобы Выйти из Боя за полудействие.» Тот же эффект, что
 * declareDisengage, но 1 ОД вместо 2 — по выигранному встречному тесту
 * против ОДНОГО выбранного противника из контакта (enemyContactTokenDocs,
 * combat/free-attack.mjs — тот же список, что дал бы Свободную Атаку).
 * Тот же двухшаговый приём, что Вольт (_rollVaultContest/wh-vault-contest-
 * btn): свой бросок катается сразу, кнопка на каждого врага в контакте
 * ждёт клика — второй бросок (их Per) и решение случаются по клику
 * (resolveLegacyBraveDisengageContest, hooks.mjs). Charm или Inf — какая
 * выше у актора СЕЙЧАС, книжное «или» не создаёт стратегической разницы,
 * которую стоило бы отдавать отдельным диалогом. Буквально «+0»: без
 * ситуативных модификаторов — книга не просит больше.
 */
export async function declareLegacyBraveDisengage(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  if (actor.system.conditions?.challenged) {
    const confirmed = await Dialog.confirm({
      title: "Вызов (Challenge)",
      content: `<p>${esc(actor.name)} под эффектом Вызова: нельзя добровольно выходить из рукопашной, кроме как чтобы увернуться от атаки по площади.</p><p>Это тот самый случай?</p>`
    });
    if (!confirmed) return;
  }
  // wdbc-x1nz.2.97 п.4: бросок на обрубках — до встречного теста. ОД здесь
  // списываются только при выигранном встречном (resolveLegacyBraveDisengage-
  // Contest), поэтому и провал ходьбы их не трогает — тот же исход, что у
  // проигранного встречного.
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Выход из Боя")) return;

  const felTotal = Number(actor.system?.characteristics?.fel?.total) || 0;
  const infTotal = Number(actor.system?.characteristics?.inf?.total) || 0;
  const charKey = infTotal > felTotal ? "inf" : "fel";
  const charLabel = charKey === "fel" ? "Charm(Fel)" : "Inf";
  const myTotal = Math.max(felTotal, infTotal);
  const myRoll = await new Roll("1d100").evaluate();

  const tokenDoc = actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const contacts = tokenDoc ? enemyContactTokenDocs(tokenDoc) : [];
  const contestBtns = contacts.map(en => {
    const enemyActor = en.actor;
    if (!enemyActor) return "";
    return `<button class="wh-legacy-brave-contest-btn" type="button"
      data-actor-uuid="${actor.uuid}" data-enemy-uuid="${enemyActor.uuid}"
      data-char-key="${charKey}" data-my-roll="${myRoll.total}" data-my-total="${myTotal}">
      Встречный тест: ${esc(enemyActor.name)}
    </button>`;
  }).join("");

  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#4dffa6")}${esc(actor.name)} — Лучшая Часть Отваги</div>
    ${rollStatLine({ label: charLabel, base: myTotal, threshold: myTotal, rv: myRoll.total })}
    <div class="roll-threshold" style="font-size:0.85em;">Выход из Боя за полудействие (1 ОД вместо 2) — выберите противника для встречного теста Per+0.</div>
    ${contestBtns ? `<div class="roll-defense-btns">${contestBtns}</div>`
      : `<div class="roll-threshold" style="font-size:0.85em;">Нет врагов в рукопашной с ним.</div>`}
  </div>`);
}

/** Клик по кнопке встречного теста выше — их бросок Per+0, решение, применение эффекта. */
export async function resolveLegacyBraveDisengageContest(actorUuid, enemyUuid, charKey, myRollTotal, myTotal) {
  const actor = await fromUuid(actorUuid).catch(() => null);
  const enemyActor = await fromUuid(enemyUuid).catch(() => null);
  if (!actor) return ui.notifications.warn("⚠️ Актор не найден.");
  if (!enemyActor) return ui.notifications.warn("⚠️ Противник не найден.");

  const charLabel = charKey === "fel" ? "Charm(Fel)" : "Inf";
  const theirTotal = Number(enemyActor.system?.characteristics?.per?.total) || 0;
  const theirRoll = await new Roll("1d100").evaluate();
  const mine = { ...testOutcome(Number(myRollTotal) || 0, Number(myTotal) || 0), threshold: Number(myTotal) || 0 };
  const theirs = { ...testOutcome(theirRoll.total, theirTotal), threshold: theirTotal };
  const { winner } = resolveOpposed(mine, theirs);

  if (winner !== "mine") {
    return _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#c0392b")}${esc(actor.name)} — Лучшая Часть Отваги (провал)</div>
      <div class="roll-threshold">Против Per+0 ${esc(enemyActor.name)}: <b>${theirRoll.total}</b> vs <b>${theirTotal}</b> — не вышло. Обычный Выход из Боя (2 ОД) всё ещё доступен.</div>
    </div>`);
  }
  if (!await spendActionPoints(actor, 1, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  await actor.setFlag("warhammer-dbc", "disengageActive", true);
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "half");
  await grantMoveAllowance(actor, "disengage", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#4dffa6")}${esc(actor.name)} — Лучшая Часть Отваги: Выход из Боя</div>
    <div class="roll-threshold">${charLabel}+0 выигран против Per+0 ${esc(enemyActor.name)}: <b>${theirRoll.total}</b> vs <b>${theirTotal}</b>. Полудействие (1 ОД). Перемещение до SPD×1, не провоцирует Свободную Атаку.</div>
  </div>`);
}

/**
 * Глубокий Контакт: переноска раненого/пленного (wdbc-x1nz.2.19, стр. 31) —
 * тумблер flags.warhammer-dbc.deepContactCarry, который free-attack.mjs::
 * processTokenMove читает на КАЖДОМ перемещении этого токена, пока флаг
 * включён (в отличие от disengageActive выше — это НЕ разовый флаг:
 * переноска обычно занимает несколько перемещений подряд, снимается тем же
 * пунктом меню, когда ГМ/игрок решает, что она закончена).
 */
export async function toggleDeepContactCarry(actor) {
  if (!actor) return;
  const active = !!actor.getFlag("warhammer-dbc", "deepContactCarry");
  await actor.setFlag("warhammer-dbc", "deepContactCarry", !active);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#4dffa6")}${esc(actor.name)} — Глубокий Контакт</div>
    <div class="roll-threshold">${!active
      ? "Несёт/держит в Глубоком Контакте — движение не провоцирует Свободную Атаку (стр. 31)."
      : "Переноска закончена — движение снова провоцирует Свободную Атаку как обычно."}</div>
  </div>`);
}

export async function declareRun(actor) {
  if (!actor) return;
  if (_blockedByDivineProtection(actor, "Бег")) return;
  // Лафет (мод И-12, core стр. 171): «при этом нельзя совершать Бег».
  if (carriageBlocksRun(actor)) return ui.notifications.warn("⚠️ Оружие на лафете — Бег невозможен (сначала уберите его из рук).");
  if (_blockedByGrapple(actor)) return;
  // Повален (стр. 30-31, wdbc-r5o7.2): «нельзя Бег и Натиск».
  if (actor.system.conditions?.prone)
    return ui.notifications.warn("⚠️ Повален — нельзя объявить Бег. Сначала встать (Полудействие).");
  if (_bothLegsLost(actor))
    return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  // Частокол (стр. 15, wdbc-x1nz.2.66.9): «нельзя Натиск и Бег» — noRun несёт
  // только эта Стойка (Защитная запрещает лишь Натиск, см. noCharge выше).
  // Тяжёлое тело (rules/heavy-body.mjs): Тело Из Плотеметалла, Громыхающий Гигант.
  const heavyRunBan = heavyBodyMoveBan(actor, "run");
  if (heavyRunBan) return ui.notifications.warn(`⚠️ ${heavyRunBan}`);
  // Рубрикант (rules/rubricae.mjs): «не может совершать Бег».
  if (hasAbility(actor, NO_RUN_CAP, RUBRICAE, "trait")) return ui.notifications.warn("⚠️ Не может совершать Бег.");
  // Ползун (core-12-m п.9): Бег или Натиск — раз в 2 Раунда.
  const crawlerBan = crawlerMoveBan(actor) || critNoRunBan(actor);
  if (crawlerBan) return ui.notifications.warn(`⚠️ ${crawlerBan}`);
  const runStanceKey = actor.system?.meleeStance || "standard";
  if (MELEE_STANCES[runStanceKey]?.noRun) {
    return ui.notifications.warn(`⚠️ Недоступно в Стойке «${MELEE_STANCES[runStanceKey].label}».`);
  }
  // Спринт: Бег на двойную дистанцию Бега. Спрашиваем ДО траты ОД — отмена
  // диалога ничего не стоит. Дальше SPD×6 — повод для Усталости (см. ниже).
  const sprint = hasSpeedTalent(actor, "sprint");
  let sprintFar = false;
  if (sprint) {
    const far = await _askSprintFar(actor);
    if (far === null) return;
    sprintFar = far;
  }
  const runAp = movementApCost(actor, 2);
  if (!await spendActionPoints(actor, runAp, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  // wdbc-x1nz.2.97 п.4: Бег без обеих стоп — тот же бросок (раньше не было).
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Бег")) return;
  const legFell = !await rollPoorBionicLeg(actor, "Бег");
  await actor.setFlag("warhammer-dbc", "running", true);
  await markCrawlerMove(actor);
  await critRunFatigue(actor);
  await actor.setFlag("warhammer-dbc", FAST_MOVE_FLAG, true);
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "full");
  // Дальность по ответу игрока на вопрос Спринта: «нет» — дальше SPD×6 не
  // пустят, «да» — до SPD×12. Раньше система верила на слово и не мерила.
  const runFull = sprintFar ? (actor.system.movement?.sprintRun || actor.system.movement?.run) : actor.system.movement?.run;
  const runMeters = legFell ? Math.floor((Number(runFull) || 0) / 2) : runFull;
  await grantMoveAllowance(actor, "run", runMeters);
  _showReachRing(actor, runMeters);
  const sprintNote = sprintFar ? await _noteSprintFar(actor) : "";
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#4dffa6")}${esc(actor.name)} — Бег</div>
    <div class="roll-threshold">Полное действие (${runAp} ОД). Перемещение до ${sprintFar ? "SPD×12 (Спринт)" : "SPD×6"}${legFell ? `, но упал на полпути — не дальше ${runMeters} м` : ""}.</div>${movementApNote(actor)}${sprintNote}
    <div class="roll-threshold" style="font-size:0.85em;">До начала следующего Хода: нельзя Реакции, вся Стрельба по персонажу −20, вся Рукопашная по нему +20.</div>
  </div>`);
}

const SPRINT_FAR_FLAG = "sprintFar";
const SPRINT_FATIGUE_FLAG = "sprintFatigueDue";

/**
 * Спринт: «Бег на двойную дистанцию Бега». Дистанцию система не меряет —
 * спрашиваем, побежит ли игрок дальше обычных SPD×6. null — отмена.
 */
async function _askSprintFar(actor) {
  const run = Number(actor.system.movement?.run) || 0;
  const far = Number(actor.system.movement?.sprintRun) || run * 2;
  const answer = await foundry.applications.api.DialogV2.wait({
    window: { title: `Спринт — ${actor.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 360 },
    content: `<div class="wh-skill-roll-form"><div class="atk-range-info" style="font-size:0.85em;">
      Со Спринтом Бег — до ${far} м (SPD×12). Обычный Бег — до ${run} м (SPD×6).
      Если бежать дальше обычного два Хода подряд, в конце второго Хода +1 Усталости.
      Побежите дальше ${run} м?</div></div>`,
    buttons: [
      { action: "far",    label: `Да, дальше ${run} м`, callback: () => true },
      { action: "normal", label: "Нет, обычный Бег", default: true, callback: () => false },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  return answer ?? null;
}

/**
 * Запомнить «дальний» Бег этого Раунда. Если такой же был в прошлом Раунде
 * этого боя — Усталость взводится на конец Хода (applySprintTurnEnd).
 * @returns {Promise<string>} строка для карточки Бега
 */
async function _noteSprintFar(actor) {
  const combat = game.combat;
  const current = { combatId: combat?.id ?? "", round: Number(combat?.round) || 0 };
  const due = sprintFatigueDue(actor.getFlag("warhammer-dbc", SPRINT_FAR_FLAG), current);
  await actor.setFlag("warhammer-dbc", SPRINT_FAR_FLAG, current);
  if (!due) return `<div class="roll-threshold" style="font-size:0.85em;">Дальний Бег отмечен. Если и в следующем Раунде побежите дальше SPD×6 — в конце того Хода +1 Усталости.</div>`;
  await actor.setFlag("warhammer-dbc", SPRINT_FATIGUE_FLAG, true);
  return `<div class="roll-threshold" style="color:#ffb86b;">⚠️ Второй Ход подряд дальше обычного Бега — в конце этого Хода +1 Усталости (автоматически).</div>`;
}

/** Конец Хода: расплата за второй подряд дальний Бег со Спринтом. Звать из updateCombat. */
export async function applySprintTurnEnd(actor) {
  if (!actor?.getFlag?.("warhammer-dbc", SPRINT_FATIGUE_FLAG)) return;
  await actor.unsetFlag("warhammer-dbc", SPRINT_FATIGUE_FLAG);
  // Клеточный Контроль (стр. 332): «иммунитет к получению Усталости от бега».
  if (hasRuleFlag(actor, "fatigue.noRunFatigue")) return;
  await addFatigue(actor, 1);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#c0392b")}${esc(actor.name)} — Спринт</div>
    <div class="roll-threshold">Два Хода подряд бежал дальше обычного Бега — +1 Усталости.</div>
  </div>`);
}

const HALF_STEP_FLAG = "movement.halfStep";

/**
 * Half-Step/Полушаг (стр. 12, wdbc-9wvm): раз в Ход Свободным действием —
 * движение до ½SPD, но пройденная дистанция отнимается от дистанции Отскока
 * в этот Раунд (module/combat/recoil-pool.mjs). Игрок объявляет дистанцию
 * сам (карта вне проекта, см. заголовок recoil.mjs) — не больше ½SPD и не
 * больше остатка пула Отскока; вне боя пул бесконечен, поэтому запрос всегда
 * проходит как есть.
 */
export async function declareHalfStep(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (!actorHasHalfStep(actor)) return ui.notifications.warn("⚠️ Нужен Талант Half-Step/Полушаг.");
  // Без обеих ног «не может ходить» — Полушаг тоже ходьба (wdbc-x1nz.2.97 п.4,
  // заодно с броском на обрубках ниже: раньше Полушаг не проверял ни то, ни другое).
  if (_bothLegsLost(actor)) return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  if (!isThrottleReady(actor, HALF_STEP_FLAG, "round")) {
    return ui.notifications.warn("⚠️ Полушаг уже использован в этом Ходу.");
  }
  const half = spdMeters(actor); // SPD, не Полудвижение с множителем Черты
  const maxMeters = Math.min(half / 2, recoilRemaining(actor));
  if (maxMeters <= 0) {
    return ui.notifications.warn("⚠️ Нет остатка дистанции Отскока в этом Раунде — Полушагом двигаться нечем.");
  }
  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: `Полушаг — ${actor.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 300 },
    content: `
      <div class="wh-skill-roll-form">
        <div class="roll-dlg-row"><label>Дистанция (м, до ${maxMeters}):</label>
          <input type="number" name="meters" value="${maxMeters}" min="0" max="${maxMeters}" step="1">
        </div>
      </div>`,
    buttons: [
      {
        action: "go", icon: "fas fa-shoe-prints", label: "Полушаг!", default: true,
        callback: (event, button) => Math.max(0, parseInt(button.form.querySelector('[name="meters"]')?.value) || 0)
      },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (result == null) return;

  // wdbc-x1nz.2.97 п.4: без обеих стоп — бросок на обрубках. Провал тратит
  // раз-в-Ход Полушага (попытка была), но не дистанцию Отскока (не пошёл).
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Полушаг")) {
    await markThrottleUsed(actor, HALF_STEP_FLAG, "round");
    return;
  }
  const spent = await spendRecoil(actor, Math.min(result, maxMeters));
  await markThrottleUsed(actor, HALF_STEP_FLAG, "round");
  await markMovedThisTurn(actor);
  await grantMoveAllowance(actor, "halfStep", spent);
  _showReachRing(actor, spent);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — Полушаг</div>
    <div class="roll-threshold">Свободное действие. Перемещение на ${spent}м — списано из дистанции Отскока этого Раунда.</div>
  </div>`);
}

// ── Смена Позиции и Прорыв (Таланты Скорости, глава 3) ──────────────────────
const REPOSITION_FLAG = "movement.reposition";
const BREACHER_FLAG = "movement.breacher";

/**
 * Смена Позиции (Reposition): «В начале боя сразу после бросков Инициативы
 * персонаж может подвигаться на Полудвижение». Один раз за бой, пока идёт
 * первый Раунд. Бесплатно (0 ОД) — это не действие Хода.
 */
export function actorCanReposition(actor) {
  if (!hasSpeedTalent(actor, "reposition")) return false;
  const combat = game.combat;
  return repositionAvailable({
    combatId: combat?.id, round: combat?.round,
    ready: isThrottleReady(actor, REPOSITION_FLAG, "battle")
  });
}

export async function declareReposition(actor) {
  if (!actor) return;
  if (!hasSpeedTalent(actor, "reposition")) return ui.notifications.warn("⚠️ Нужен Талант Reposition/Смена Позиции.");
  if (_blockedByGrapple(actor, { move: true })) return;
  if (_bothLegsLost(actor)) return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  if (!actorCanReposition(actor)) {
    return ui.notifications.warn("⚠️ Смена Позиции — один раз за бой, в начале боя (первый Раунд).");
  }
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Смена Позиции")) {
    await markThrottleUsed(actor, REPOSITION_FLAG, "battle");
    return;
  }
  await markThrottleUsed(actor, REPOSITION_FLAG, "battle");
  await grantMoveAllowance(actor, "reposition", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — Смена Позиции</div>
    <div class="roll-threshold">В начале боя, 0 ОД. Полудвижение: перемещение до SPD×1. Остальные носители Таланта двигаются по порядку Инициативы.</div>
  </div>`);
}

/**
 * Карточка на старте боя: у кого есть Смена Позиции, в порядке Инициативы.
 * Сам шаг делается пунктом меню Движения («Смена Позиции»).
 */
export async function postRepositionCard(combat) {
  const holders = [...(combat?.combatants ?? [])]
    .filter(c => c.actor && hasSpeedTalent(c.actor, "reposition"))
    .sort((a, b) => (Number(b.initiative) || -Infinity) - (Number(a.initiative) || -Infinity));
  if (!holders.length) return;
  const rows = holders.map(c => `<li>${esc(c.name || c.actor.name)}${Number.isFinite(Number(c.initiative)) ? ` (Инициатива ${esc(String(c.initiative))})` : ""}</li>`).join("");
  await ChatMessage.create({
    speaker: { alias: "Начало боя" },
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#b0a080")}Смена Позиции</div>
      <div class="roll-threshold">Сразу после бросков Инициативы можно подвигаться на Полудвижение (бесплатно) — по порядку Инициативы:</div>
      <ol style="margin:4px 0 0 18px;">${rows}</ol>
      <div class="roll-threshold" style="font-size:0.85em;">Пункт «Смена Позиции» в меню Движения.</div>
    </div>`
  });
}

/** Прорыватель: Талант, щит в руке и Защитная Стойка (стр. 15). */
export function actorCanBreach(actor) {
  return breacherReady({
    talent: hasSpeedTalent(actor, "breacher"),
    shield: !!actor?.items?.some?.(i => i.system?.equipped && isHandShield(i)),
    stance: actor?.system?.meleeStance || "standard"
  });
}

/**
 * Прорыв (Breacher): «Полудвижение и Атака одним Полным действием (в любой
 * последовательности)». Атака в Защитной Стойке уже стоит Полное действие
 * (2 ОД) — оно оплачивает и Полудвижение, поэтому само Полудвижение
 * бесплатно, раз в Ход. Что Атака в этом Ходу действительно будет, система
 * не проверяет — это на игроке.
 */
export async function declareBreach(actor) {
  if (!actor) return;
  if (!actorCanBreach(actor)) {
    return ui.notifications.warn("⚠️ Прорыв: нужен Талант Breacher, щит в руке и Защитная Стойка.");
  }
  if (_blockedByGrapple(actor, { move: true })) return;
  if (_bothLegsLost(actor)) return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  if (!isThrottleReady(actor, BREACHER_FLAG, "round")) {
    return ui.notifications.warn("⚠️ Прорыв уже использован в этом Ходу.");
  }
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Прорыв")) {
    await markThrottleUsed(actor, BREACHER_FLAG, "round");
    return;
  }
  await markThrottleUsed(actor, BREACHER_FLAG, "round");
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "half");
  await grantMoveAllowance(actor, "breach", actor.system.movement?.halfMove);
  _showReachRing(actor, actor.system.movement?.halfMove);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${esc(actor.name)} — Прорыв</div>
    <div class="roll-threshold">Полудвижение (до SPD×1) бесплатно — оно входит в то же Полное действие, что и Атака. Атака в Защитной Стойке стоит 2 ОД (до или после движения).</div>
  </div>`);
}

// ── Лечь (стр. 30, wdbc-x1nz.2.36) ─────────────────────────────────────────
/**
 * Лечь: Свободное действие — накладывает Состояние «Повален» (стр. 30-31,
 * все его штрафы уже описаны там же, module/constants/conditions.mjs).
 * conditionApplyFields сама спрашивает иммунитет — пустой патч означает
 * «не наложено», предупреждаем честно, а не молча ничего не делаем.
 */
export async function declareProne(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (actor.system.conditions?.prone) return ui.notifications.warn("⚠️ Уже Повален.");
  const fields = conditionApplyFields("prone", null, actor);
  if (!Object.keys(fields).length) return ui.notifications.warn("⚠️ Иммунитет — Состояние «Повален» не наложено.");
  // whVoluntaryProne: «сбит с ног» (Кувырок) — только не добровольное падение.
  await actor.update(fields, { whVoluntaryProne: true });
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Лечь</div>
    <div class="roll-threshold">Свободное действие. Состояние «Повален» (стр. 30-31).</div>
  </div>`);
}

// ── Встать (стр. 30, wdbc-x1nz.2.36) ────────────────────────────────────────
/**
 * Встать даёт выбор (стр. 30): обычным способом (Полудействие, безусловно)
 * или прыжком (тест Acrobatics(A)+0 — Успех встаёт Свободным действием,
 * Провал даёт всем врагам в рукопашной с ним Свободную Атаку, после чего он
 * всё равно встаёт Полудействием). Диалог здесь только предлагает выбор —
 * сама логика в _standUpPlain/_standUpJump ниже, чтобы обе ветки были
 * проверяемы тестом по отдельности без поднятия настоящего Dialog.
 */
export async function declareStandUp(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (!actor.system.conditions?.prone) return ui.notifications.warn("⚠️ Персонаж не Повален — вставать не с чего.");
  // Вскочить: «может автоматически Встать за свободное действие» — выбирать нечего.
  // Не для сбитого Вырубанием носителя «Ещё Не Всё» (rules/takedown.mjs): ему Вскочить запрещён.
  const denied = leapUpDenied(actor);
  if (hasSpeedTalent(actor, "leapUp") && !denied) return _standUpPlain(actor);
  const extra = standUpExtraApCost(actor);
  return new Promise(resolve => {
    new Dialog({
      title: `Встать — ${actor.name}`,
      content: `<div class="atk-range-info" style="font-size:0.85em;padding:4px 2px;">
        ${denied ? `<b>«Ещё Не Всё»: Вскочить не помогает, любое вставание стоит ещё +1 ОД.</b><br/>` : ""}
        Обычным способом — Полудействие, всегда удаётся.<br/>
        Прыжком — тест Acrobatics(A)+0: Успех встаёт Свободным действием;
        Провал даёт всем врагам в рукопашной с ним Свободную Атаку, но он
        всё равно встаёт (Полудействием), стр. 30.
      </div>`,
      buttons: {
        plain: { label: `Обычным способом (${1 + extra} ОД)`, callback: () => resolve(_standUpPlain(actor)) },
        ...(equippedTerminatorArmour(actor) ? {} : { jump: { label: "Прыжком (тест Acrobatics)", callback: () => resolve(_standUpJump(actor)) } }),
        cancel: { label: "Отмена", callback: () => resolve(null) }
      },
      default: "plain"
    }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
  });
}

export async function _standUpPlain(actor) {
  // «Ещё Не Всё» (rules/takedown.mjs): помеченному Вскочить не помогает, а любое
  // вставание стоит +1 ОД сверх обычного. extra считается ДО снятия «Повален»:
  // вместе с ним уходит и метка.
  const extra = standUpExtraApCost(actor);
  const leapUp = hasSpeedTalent(actor, "leapUp") && !leapUpDenied(actor);
  const cost = standUpApCost(leapUp) + extra;
  if (cost > 0 && !await spendActionPoints(actor, cost, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  await actor.update(conditionRemoveFields("prone"));
  const notAll = extra ? ` «Ещё Не Всё»: Вскочить не помогает, ещё +${extra} ОД (всего ${cost} ОД).` : "";
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Встать</div>
    <div class="roll-threshold">${leapUp ? "Свободное действие (0 ОД) — Вскочить. Встал автоматически." : `Полудействие (1 ОД). Встал обычным способом.${notAll}`}</div>
  </div>`);
}

export async function _standUpJump(actor) {
  const acro = skillTotal(actor, "acrobatics");
  const { rv, passed, deg, unnatLine } = await _d100(acro, actor, { charKey: "ag" });
  const statLineHtml = rollStatLine({ label: "Acrobatics", base: acro, threshold: acro, rv });
  // «Ещё Не Всё» (rules/takedown.mjs): помеченный платит +1 ОД за ЛЮБОЙ способ встать.
  // Считается до снятия «Повален» — вместе с ним уходит и метка.
  const extra = standUpExtraApCost(actor);

  if (passed) {
    if (extra > 0 && !await spendActionPoints(actor, extra, { physical: true })) {
      return _postCard(actor, `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Встать (прыжком)</div>
        ${statLineHtml}
        <div class="roll-outcome"><span class="roll-failure">Успех — ${deg} ${_degWord(deg)}, но «Ещё Не Всё»: встать стоит +${extra} ОД, а их не хватает — остаётся Повален.</span></div>${unnatLine}
      </div>`);
    }
    await actor.update(conditionRemoveFields("prone"));
    return _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Встать (прыжком)</div>
      ${statLineHtml}
      <div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. ${extra > 0 ? `Вскочил, заплатив ${extra} ОД («Ещё Не Всё»).` : "Вскочил Свободным действием."}</span></div>${unnatLine}
    </div>`);
  }

  // Провал (стр. 30): все враги в рукопашной с ним получают Свободную Атаку —
  // тот же примитив, что уже даёт «Выход из Боя» (combat/free-attack.mjs),
  // здесь вызван проактивно (не по перемещению токена, а по факту провала).
  const tokenDoc = actor.getActiveTokens?.(false, true)?.[0] ?? null;
  if (tokenDoc) {
    for (const enemyDoc of enemyContactTokenDocs(tokenDoc)) {
      await offerFreeAttack(enemyDoc, tokenDoc);
    }
  }
  if (!await spendActionPoints(actor, 1 + extra, { physical: true })) {
    return _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Встать (прыжком)</div>
      ${statLineHtml}
      <div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Враги в рукопашной получают Свободную Атаку. ⚠️ Не хватает ОД встать Полудействием — остаётся Повален.</span></div>${unnatLine}
    </div>`);
  }
  await actor.update(conditionRemoveFields("prone"));
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#9fb4ff")}${esc(actor.name)} — Встать (прыжком)</div>
    ${statLineHtml}
    <div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Враги в рукопашной получают Свободную Атаку — но встал Полудействием${extra > 0 ? ` и ещё +${extra} ОД («Ещё Не Всё»)` : ""}.</span></div>${unnatLine}
  </div>`);
}

// ── Вольт (стр. 30, wdbc-x1nz.2.37) ─────────────────────────────────────────
/**
 * Вольт: Полудействие — выходит из Рукопашной без провоцирования обычной
 * Свободной Атаки, испытывая один встречный тест Acrobatics(A)+0 vs WS+0
 * против всех врагов, что иначе получили бы Свободную Атаку. Книга: «он
 * делает один бросок против всех врагов сразу» — читается как «его сторона
 * теста не перебрасывается на каждого врага заново», а не «враги вовсе не
 * бросают»: у каждого своя Степень WS, поэтому карточка даёт каждому врагу
 * СВОЮ кнопку теста WS+0, сравниваемую с уже готовым (фиксированным) броском
 * вольтующего — hooks.mjs::"wh-vault-contest-btn" сравнивает степени.
 */
/**
 * Ядро Вольта — сам встречный тест и кнопки контеста по врагам в контакте.
 * Общее между самостоятельным Вольтом (declareVault, платит 1 ОД сам) и
 * Отскоком из рукопашной (combat/recoil.mjs::rollRecoilVault — «считается
 * Вольтом», wdbc-zik7/wdbc-x1nz.2.40, но БЕЗ своей цены: уже оплачен
 * состоявшимся Уклонением-Реакцией, второй раз не берём).
 */
async function _rollVaultContest(actor) {
  let acro = skillTotal(actor, "acrobatics");
  let skillLabel = "Acrobatics";
  let highGuardNote = "";
  // Высокая Защитная Стойка (глава 3): «может проводить Вольт, используя
  // Parry(WS) вместо Acrobatics(A), при этом также используя модификаторы
  // баланса рукопашного оружия». Динамический импорт — defense.mjs тянет
  // recoil.mjs, а тот этот файл (круг при статическом импорте).
  if (hasDodgeTalent(actor, "highGuard")) {
    const { parryProfile } = await import("./defense.mjs");
    const prof = parryProfile(actor);
    if (prof.balanceMod === null) {
      highGuardNote = `<div class="roll-threshold" style="font-size:0.85em;">Высокая Защитная Стойка: этим оружием парировать нельзя (Баланс ${prof.balance}) — Вольт обычной Acrobatics.</div>`;
    } else {
      acro = skillTotal(actor, "parry") + (prof.balanceMod ?? 0);
      skillLabel = "Parry";
      highGuardNote = `<div class="roll-threshold" style="font-size:0.85em;">Высокая Защитная Стойка: Parry(WS) вместо Acrobatics(A), Баланс оружия ${prof.balance >= 0 ? "+" : ""}${prof.balance} (${(prof.balanceMod ?? 0) >= 0 ? "+" : ""}${prof.balanceMod ?? 0}).</div>`;
    }
  }
  const { rv, passed, deg, unnatLine } = await _d100(acro, actor, { charKey: skillLabel === "Parry" ? "ws" : "ag" });
  const moverScore = passed ? deg : -deg;
  const tokenDoc = actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const contacts = tokenDoc ? enemyContactTokenDocs(tokenDoc) : [];
  const contestBtns = contacts.map(en => {
    const enemyActor = en.actor;
    if (!enemyActor) return "";
    return `<button class="wh-vault-contest-btn" type="button"
      data-mover-uuid="${actor.uuid}" data-mover-score="${moverScore}"
      data-enemy-uuid="${enemyActor.uuid}">
      Проверить WS: ${esc(enemyActor.name)}
    </button>`;
  }).join("");
  const statLineHtml = rollStatLine({ label: skillLabel, base: acro, threshold: acro, rv }) + highGuardNote;
  const contestSection = contestBtns
    ? `<div class="roll-defense-btns">${contestBtns}</div>`
    : `<div class="roll-threshold" style="font-size:0.85em;">Нет врагов в рукопашной с ним.</div>`;
  return { statLineHtml: statLineHtml + unnatLine, contestSection };
}

/**
 * Дальность Вольта в клетках — Полудвижение. Пружинящая Стойка «уменьшает
 * свою SPD на 2 в расчете движения, но увеличивает на 2 в расчете Отскока»
 * (книга, «Стойки»): Вольт — действие движения, его −2 уже в halfMove
 * (module/rules/character/movement.mjs). Прибавка +2 Отскоку — в
 * combat/recoil-pool.mjs (recoilSpdMeters).
 */
export function vaultHalfMove(actor) {
  return actor.system.movement?.halfMove;
}

/** Перебежка: SPD×2 от самого SPD, а не от Полного Движения (у Черт-множителей оно SPD×3 и больше). */
export function duckAndCoverMeters(actor) {
  return spdMeters(actor) * 2;
}

export async function declareVault(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (!await spendActionPoints(actor, 1, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  await markMovedThisTurn(actor);
  await grantMoveAllowance(actor, "vault", vaultHalfMove(actor));
  // Вольт ЗАМЕНЯЕТ Свободную Атаку встречным тестом WS (стр. 30), а не
  // добавляется к ней — тот же разовый глушитель, что ставит «Выход из Боя»
  // (declareDisengage выше) и Натиск-сбивание (bulldoze.mjs). Без него
  // combat/free-attack.mjs::processTokenMove выдаёт тем же врагам ещё и
  // обычную Свободную Атаку, и одно движение наказывается дважды.
  await actor.setFlag("warhammer-dbc", "disengageActive", true);
  _showReachRing(actor, vaultHalfMove(actor));
  const { statLineHtml, contestSection } = await _rollVaultContest(actor);

  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#8fd0ff")}${esc(actor.name)} — Вольт</div>
    ${statLineHtml}
    <div class="roll-threshold">Полудействие (1 ОД). Выходит из Рукопашной, перемещение до SPD×1 — без обычной Свободной Атаки.</div>
    <div class="roll-threshold" style="font-size:0.85em;">Каждый враг, что мог бы дать Свободную Атаку, проверяет WS+0 против этого броска: Провал — промахивается, Успех — попадает (стр. 30).</div>
    ${contestSection}
  </div>`);
}

/**
 * Отскок из рукопашной «считается Вольтом» (стр. 12, wdbc-zik7, обновлено
 * wdbc-x1nz.2.40 — раньше это было безусловное disengageActive, до того, как
 * появился настоящий Вольт с тестом): та же механика, что у declareVault,
 * но БЕЗ своей цены ОД (уже оплачена состоявшимся Уклонением-Реакцией от
 * стрелковой атаки, вызвавшим сам Отскок) и без Полудвижения/reach-ring —
 * персонаж и так уже переместился Отскоком. Зовётся из combat/recoil.mjs::
 * performRecoil при volt=true.
 */
export async function rollRecoilVault(actor) {
  // Тот же глушитель обычной Свободной Атаки, что в declareVault: до
  // wdbc-x1nz.2.40 его ставил сам performRecoil безусловно, и при переводе
  // Отскока на Вольт он потерялся — Отскок из рукопашной снова стал
  // провоцировать Свободную Атаку сверх встречного теста.
  await actor.setFlag("warhammer-dbc", "disengageActive", true);
  const { statLineHtml, contestSection } = await _rollVaultContest(actor);
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#8fd0ff")}${esc(actor.name)} — Вольт (через Отскок)</div>
    ${statLineHtml}
    <div class="roll-threshold" style="font-size:0.85em;">Отскок из рукопашной засчитан как Вольт (стр. 12) — свой ОД не берёт, уже оплачен Уклонением.</div>
    <div class="roll-threshold" style="font-size:0.85em;">Каждый враг, что мог бы дать Свободную Атаку, проверяет WS+0 против этого броска: Провал — промахивается, Успех — попадает (стр. 30).</div>
    ${contestSection}
  </div>`);
}

/**
 * Клик врага по кнопке «Проверить WS» карточки Вольта — бросает WS+0 этого
 * врага и сравнивает Степень со СВОЕЙ (уже готовой) Степенью вольтующего.
 * Строго больше — попадает; ничья или меньше — вольтующий уходит.
 */
export async function resolveVaultContestClick(moverUuid, moverScore, enemyUuid) {
  const enemyActor = enemyUuid ? await fromUuid(enemyUuid).catch(() => null) : null;
  if (!enemyActor) return ui.notifications.warn("⚠️ Проверяющий враг не найден.");
  const moverActor = moverUuid ? await fromUuid(moverUuid).catch(() => null) : null;
  const ws = Number(enemyActor.system?.characteristics?.ws?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const { success: passed, deg } = testOutcome(rv, ws);
  const enemyScore = passed ? deg : -deg;
  const hits = enemyScore > moverScore;
  await _postCard(enemyActor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("sword","#ff9d4d")}Вольт — WS ${esc(enemyActor.name)} vs ${esc(moverActor?.name ?? "?")}</div>
    ${rollStatLine({ label: "WS", base: ws, threshold: ws, rv })}
    <div class="roll-outcome">${hits
      ? `<span class="roll-failure">Попадает по вольтующему — Степень ${enemyScore} против ${moverScore}.</span>`
      : `<span class="roll-success">Промахивается — Степень ${enemyScore} против ${moverScore}.</span>`}</div>
  </div>`);
}

// ── Перебежка (стр. 30, wdbc-x1nz.2.38) ─────────────────────────────────────
/**
 * Перебежка: Полное действие, SPD×2, «начинать и заканчивать в укрытии» —
 * в системе нет автоматического определения укрытия/LOS (см. находки
 * wdbc-x1nz «Стрельба требует линии обзора» — то же честное ограничение),
 * поэтому легальность объявляет сам игрок (тот же приём, что «Скрытая
 * атака»/«Цель Врасплох» — галочка на слово, не автоопределение). Даёт
 * бонус укрытия и переброс Избеганий/Подавления до конца Раунда флагом
 * duckAndCoverActive — читают defense.mjs (Уклонение/Парирование) и
 * suppression.mjs, ОБА через один и тот же турн-скоуп флаг ниже.
 */
export async function declareDuckAndCover(actor) {
  if (!actor) return;
  if (_blockedByGrapple(actor)) return;
  if (_bothLegsLost(actor)) return ui.notifications.warn("⚠️ Нет обеих ног (или они бесполезны) — Движение недоступно.");
  const confirmed = await Dialog.confirm({
    title: "Перебежка",
    content: `<p>Персонаж начинает и заканчивает движение в укрытии (стр. 30) — подтвердите: это действительно так?</p>
      <p style="font-size:0.85em;color:#888;">Система не считает укрытие/линию обзора автоматически — решает стол.</p>`
  });
  if (!confirmed) return;
  if (!await spendActionPoints(actor, 2, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  if (_bothFeetLost(actor) && !await _rollWalkOnStumps(actor, "Перебежка")) return; // wdbc-x1nz.2.97 п.4
  await markMovedThisTurn(actor);
  await markMoveDegreeThisTurn(actor, "full");
  await grantMoveAllowance(actor, "duck", duckAndCoverMeters(actor));
  await actor.setFlag("warhammer-dbc", "duckAndCoverActive", true);
  _showReachRing(actor, duckAndCoverMeters(actor));
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#9fe8b0")}${esc(actor.name)} — Перебежка</div>
    <div class="roll-threshold">Полное действие (2 ОД). Перемещение до SPD×2, старт/финиш в укрытии.</div>
    <div class="roll-threshold" style="font-size:0.85em;">До конца Раунда: бонус укрытия, с которого начал, и переброс тестов Избегания/Подавления.</div>
  </div>`);
}

// ════════════════════════════════════════════════════════════════════════
// B. Отдельные механики — кнопками (стр. 29-30)
// ════════════════════════════════════════════════════════════════════════

// ── Карабканье ──────────────────────────────────────────────────────────
/**
 * Модификаторы только области «Карабканье» — и галочки, и «сами» (modAuto:
 * Альпинистская Разгрузка +30, QA core-4). Общие модификаторы Athletics сюда
 * не входят: их кладёт сбор теста в _resolveClimb, иначе задвоились бы.
 */
export function climbOnlyMods(actor) {
  const base = collectTestMods(actor, { kind: "skill", skill: "athletics", char: "s" }).list;
  const r = resolveTest({ actor, kind: "skill", skill: "athletics", char: "s", climbing: true });
  return [...r.autoMods, ...r.mods.filter(m => !m.askOnly)]
    .filter(m => !base.some(b => b.label === m.label && Number(b.value) === Number(m.value)));
}

export function showClimbDialog(actor) {
  if (!actor) return;
  const ath  = skillTotal(actor, "athletics");
  const acro = skillTotal(actor, "acrobatics");
  const spd  = spdMeters(actor); // SPD, не Полудвижение с множителем Черты

  // Бонусы источников со scopeTarget «climbing» (wdbc-egll) — испольщик
  // жмёт "Тест!", а не отдельная галочка: тот же неопросный приём, что и у
  // Усталости в этом же диалоге ниже (не общий диалог Навыка с чекбоксами).
  // Предзаполнено в «Доп. мод», редактируемо — источник виден подписью.
  const climbMods  = climbOnlyMods(actor);
  const climbBonus = climbMods.reduce((sum, m) => sum + (Number(m.value) || 0), 0);
  const climbNote  = climbMods.length
    ? `<div style="font-size:0.82em;color:#8fd0ff;">${climbMods.map(m => `${sgn(m.value)} ${esc(m.label)}`).join(", ")}</div>`
    : "";

  new Dialog({
    title: "Карабканье",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Склон:</label>
          <select id="cl-type">
            <option value="simple">Простой (Athletics+0)</option>
            <option value="sheer">Отвесный (Athletics−10 и Acrobatics+0, оба)</option>
            <option value="rope">Спуск на верёвке (Athletics+10, только вниз)</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label>Athletics (S):</label><input id="cl-ath" type="number" value="${ath}"/></div>
        <div class="atk-dlg-row"><label>Acrobatics (A):</label><input id="cl-acro" type="number" value="${acro}"/></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="cl-mod" type="number" value="${climbBonus}"/></div>
        ${climbNote}
        <div class="atk-range-info" style="font-size:0.82em;">
          Простой/Отвесный: SPD/2 (${(spd / 2).toFixed(1)}) + Успехи, м. Провал — падение (стр. 29).
          Верёвка: только спуск, 10+3×Успехи м. Нужны верёвка, костыли и молоток (или надёжная опора).
        </div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const type  = html.find("#cl-type").val();
          const athV  = parseInt(html.find("#cl-ath").val()) || 0;
          const acroV = parseInt(html.find("#cl-acro").val()) || 0;
          const md    = parseInt(html.find("#cl-mod").val()) || 0;
          await _resolveClimb(actor, type, athV, acroV, md, spd);
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

export async function _resolveClimb(actor, type, ath, acro, mod, spd) {
  // Стр. 29, wdbc-x1nz.2.34: «Карабканье и Прыжки — Полное действие» — раньше
  // тест катился, а ОД не списывались вовсе (действие было фактически бесплатным).
  if (!await spendActionPoints(actor, 2, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  let passed, deg, statLineHtml, extraNote = "", unnatLine = "";
  // Штрафы состояния тела и снаряжения — общим сбором (wdbc-kuun): раньше
  // здесь считалась одна Усталость вручную, а выключенная броня и Перевес
  // инвентаря до Карабканья не доезжали, хотя это физическое действие.
  // Athletics идёт по S, Acrobatics по Ag — сборы разные.
  // wdbc-x1nz.2.97 п.3: Карабканье — тест двумя руками; без кисти/руки −20
  // («Раны и Урон», стр. 43), обоим Пределам отвесного склона тоже.
  const athMods  = _withTwoHandedPenalty(collectTestMods(actor, { kind: "skill", skill: "athletics",  char: "s"  }), actor);
  const acroMods = _withTwoHandedPenalty(collectTestMods(actor, { kind: "skill", skill: "acrobatics", char: "ag" }), actor);
  const modsNote = m => (m.parts.length ? ` (${m.parts.join(", ")})` : "");

  if (type === "rope") {
    // Спуск на верёвке (стр. 29): Athletics+10, 10+3×Усп. м. На 1 Провал —
    // спускается только на 5м (без падения). На 2+ Провала — отдельный тест
    // на S+0 (сырая Сила, не навык — тот же приём, что тест T у Марша) или
    // падение со стартовой позиции.
    const threshold = ath + 10 + mod + athMods.total;
    const r = await _d100(threshold, actor, { charKey: "s" });
    unnatLine = r.unnatLine;
    statLineHtml = rollStatLine({
      label: "Athletics", base: ath,
      parts: ["+10 (верёвка)", mod ? sgn(mod) : "", ...athMods.parts],
      threshold, rv: r.rv
    });
    passed = r.passed; deg = r.deg;
    let dist, outcomeText;
    if (passed) {
      dist = 10 + 3 * deg;
      outcomeText = `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Спустился на ${dist}м.</span>`;
    } else if (deg === 1) {
      dist = 5;
      outcomeText = `<span class="roll-failure">Провал (1 ст.) — спустился только на ${dist}м, не падает.</span>`;
    } else {
      const sTotal = Number(actor.system.characteristics?.s?.total) || 0;
      const sRoll = await new Roll("1d100").evaluate();
      const sHeld = testOutcome(sRoll.total, sTotal).success;
      extraNote = `<div class="roll-threshold">S+0 <b>${sTotal}</b> · 1d100: <b>${sRoll.total}</b> — ${sHeld ? "удержался" : "падает со стартовой позиции!"}</div>`;
      outcomeText = sHeld
        ? `<span class="roll-failure">Провал (${deg} ст.) — не продвинулся, но удержался.</span>`
        : `<span class="roll-failure">Провал (${deg} ст.) — падает со стартовой позиции!</span>`;
    }
    // Спуск тоже путь токена: без записи лимит пути не пустил бы спуститься.
    await grantMoveAllowance(actor, "climb", dist);
    await _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#b0a080")}Карабканье (верёвка) — ${esc(actor.name)}</div>
      ${statLineHtml}
      ${extraNote}
      <div class="roll-outcome">${outcomeText}</div>${unnatLine}
    </div>`);
    return;
  }

  if (type === "sheer") {
    const athThreshold  = ath - 10 + mod + athMods.total;
    const acroThreshold = acro + mod + acroMods.total;
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const athOut = testOutcome(rv, athThreshold), acroOut = testOutcome(rv, acroThreshold);
    const passA = athOut.success;
    const passB = acroOut.success;
    passed = passA && passB;
    // Успех — по худшему из двух Пределов, Провал — по самому глубокому провалу.
    deg = passed ? Math.min(athOut.deg, acroOut.deg) : Math.max(passA ? 0 : athOut.deg, passB ? 0 : acroOut.deg);
    // Два НЕЗАВИСИМЫХ Предела разом (оба должны пройти) — в одну ячейку
    // Порога (wdbc-fyvv) не сводятся: плашка несёт только Бросок, сама
    // пара Пределов — строкой под ней, как раньше.
    statLineHtml = rollStatLine({ rv });
    extraNote = `<div class="roll-threshold">Athletics−10 <b>${athThreshold}</b>${modsNote(athMods)} и Acrobatics <b>${acroThreshold}</b>${modsNote(acroMods)} (оба)</div>`;
  } else {
    const threshold = ath + mod + athMods.total;
    const r = await _d100(threshold, actor, { charKey: "s" });
    unnatLine = r.unnatLine;
    passed = r.passed; deg = r.deg;
    statLineHtml = rollStatLine({
      label: "Athletics", base: ath,
      parts: [mod ? sgn(mod) : "", ...athMods.parts],
      threshold, rv: r.rv
    });
  }

  const dist = (spd / 2 + deg).toFixed(1);
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Взобрался на ${dist}м.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Персонаж падает!</span>`;

  // Дальность подъёма — путь токена (wdbc-l2urs): иначе лимит пути не пустил бы взобраться.
  if (passed) await grantMoveAllowance(actor, "climb", Number(dist));
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}Карабканье — ${esc(actor.name)}</div>
    ${statLineHtml}
    ${extraNote}
    <div class="roll-outcome">${outcome}</div>${unnatLine}
  </div>`);
}

// ── Прыжки ──────────────────────────────────────────────────────────────
const JUMP_FORMULAS = {
  vplace: { label: "Вертикальный с места",   dist: (sb, deg) => sb / 4 },
  vrun:   { label: "Вертикальный с разбега", dist: (sb, deg) => sb / 2 + deg / 2 },
  hplace: { label: "Горизонтальный с места", dist: (sb, deg) => sb + deg / 2 },
  hrun:   { label: "Горизонтальный с разбега", dist: (sb, deg) => sb + deg }
};

export function showJumpDialog(actor) {
  if (!actor) return;
  // Терминаторская броня (стр. 235): «Не позволяет Прыгать» — Изящный Гигант этого не снимает.
  if (equippedTerminatorArmour(actor)) {
    ui.notifications.warn(`⚠️ ${actor.name}: Терминаторская броня не позволяет Прыгать.`);
    return;
  }
  const heavyJumpBan = heavyBodyMoveBan(actor, "jump");
  if (heavyJumpBan) {
    ui.notifications.warn(`⚠️ ${actor.name}: ${heavyJumpBan}`);
    return;
  }
  const acro = skillTotal(actor, "acrobatics");
  const sb   = Number(actor.system.characteristics?.s?.bonus) || 0;

  new Dialog({
    title: "Прыжок",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Тип:</label>
          <select id="jp-type">
            <option value="vplace">Вертикальный с места (S.b/4)</option>
            <option value="vrun">Вертикальный с разбега (S.b/2+Усп/2)</option>
            <option value="hplace">Горизонтальный с места (S.b+Усп/2)</option>
            <option value="hrun">Горизонтальный с разбега (S.b+Усп)</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label>Разбег:</label>
          <select id="jp-runup">
            <option value="0">Нет / &lt;8м (+0)</option>
            <option value="10">8м (+10)</option>
            <option value="20">12м (+20)</option>
            <option value="30">16м (+30)</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label>Acrobatics (A):</label><input id="jp-acro" type="number" value="${acro}"/></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="jp-mod" type="number" value="0"/></div>
        ${hasSpeedTalent(actor, "jumper") ? `<div class="atk-dlg-row"><label>Как часть Натиска (Прыгун, 0 ОД):</label><input id="jp-charge" type="checkbox"${actor.system.meleeBase === "charge" ? " checked" : ""}/></div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">Мин. дистанция разбега 4м (стр. 29-30).${hasSpeedTalent(actor, "jumper") ? " Прыгун: Полудействие вместо Полного." : ""}</div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const type  = html.find("#jp-type").val();
          const runup = parseInt(html.find("#jp-runup").val()) || 0;
          const acroV = parseInt(html.find("#jp-acro").val()) || 0;
          const md    = parseInt(html.find("#jp-mod").val()) || 0;
          await _resolveJump(actor, type, acroV, runup, md, sb, { partOfCharge: html.find("#jp-charge").is(":checked") });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

export async function _resolveJump(actor, type, acro, runup, mod, sb, { partOfCharge = false } = {}) {
  // Стр. 29, wdbc-x1nz.2.34: то же самое — Полное действие, ОД раньше не списывались.
  // Прыгун: Полудействие, а как часть Натиска — без отдельной платы.
  const cost = jumpApCost({ jumper: hasSpeedTalent(actor, "jumper"), partOfCharge });
  if (cost > 0 && !await spendActionPoints(actor, cost, { physical: true })) return ui.notifications.warn("⚠️ Не хватает ОД.");
  // Штрафы состояния тела — общим сбором, как у Карабканья выше (wdbc-kuun).
  const bodyMods = collectTestMods(actor, { kind: "skill", skill: "acrobatics", char: "ag" });
  const threshold = acro + runup + mod + bodyMods.total;
  const { rv, passed, deg, unnatLine } = await _d100(threshold, actor, { charKey: "ag" });
  const f = JUMP_FORMULAS[type];
  const dist = passed ? f.dist(sb, deg).toFixed(1) : 0;
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. ${f.label}: ${dist}м.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Прыжок не удался.</span>`;

  // Горизонтальный прыжок — путь токена (wdbc-l2urs): дальность броска входит
  // в бюджет Хода, иначе лимит пути не пустил бы допрыгнуть. Вертикальный
  // (высота) по земле не идёт.
  if (passed && (type === "hplace" || type === "hrun")) await grantMoveAllowance(actor, "jump", Number(dist));
  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}Прыжок — ${esc(actor.name)}</div>
    ${rollStatLine({
      label: "Acrobatics", base: acro,
      parts: [runup ? `+${runup} (разбег)` : "", mod ? sgn(mod) : "", ...bodyMods.parts],
      threshold, rv
    })}
    <div class="roll-outcome">${outcome}</div>${unnatLine}
  </div>`);
}

// ── Плавание ────────────────────────────────────────────────────────────
export function showSwimDialog(actor) {
  if (!actor) return;
  const ath = skillTotal(actor, "athletics");
  const sb  = Number(actor.system.characteristics?.s?.bonus) || 0;

  new Dialog({
    title: "Плавание",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Athletics (S):</label><input id="sw-ath" type="number" value="${ath}"/></div>
        <div class="atk-dlg-row"><label><input id="sw-heavy" type="checkbox"/> Тяж. оружие/броня (−30)</label></div>
        <div class="atk-dlg-row"><label><input id="sw-ext" type="checkbox"/> Свыше T.b часов (кумулятивный тест, как марш)</label></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="sw-mod" type="number" value="0"/></div>
        <div class="atk-range-info" style="font-size:0.82em;">
          Успех — SPD = ½S.b (${(sb / 2).toFixed(1)}м). Провал — не может двигаться (стр. 30).
        </div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const athV = parseInt(html.find("#sw-ath").val()) || 0;
          const heavy = html.find("#sw-heavy").is(":checked");
          const ext   = html.find("#sw-ext").is(":checked");
          const md    = parseInt(html.find("#sw-mod").val()) || 0;
          await _resolveSwim(actor, athV, heavy, ext, md, sb);
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

export async function _resolveSwim(actor, ath, heavy, ext, mod, sb) {
  // Плот (стр. 232): включённые буи — плавучесть, штраф тяжёлой брони к Плаванию снят.
  const raft = heavy && hasRuleFlag(actor, "swim.buoyant");
  if (raft) heavy = false;
  // Плавание НЕ каталогизировано книгой как отдельное действие со своей
  // ценой ОД (стр. 30 говорит только «требует тест», в отличие от явного
  // «Действие: Полное действие» у Карабканья/Прыжка) — ОД здесь намеренно
  // не списываются, это не тот же пробел. Помеха после Полного Движения
  // (wdbc-x1nz.2.34) применяется — пользователь явно включил Плавание в её
  // список, это не требует своей цены действия.
  const bodyMods = collectTestMods(actor, { kind: "skill", skill: "athletics", char: "s" });
  const threshold = ath + (heavy ? -30 : 0) + mod + bodyMods.total;
  const { rv, passed, deg, unnatLine } = await _d100(threshold, actor, { charKey: "s" });
  const dist = passed ? (sb / 2).toFixed(1) : 0;
  if (passed) await grantMoveAllowance(actor, "swim", Number(dist)); // плыть тоже путь токена (wdbc-l2urs)
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Плывёт, SPD ${dist}м.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Не может двигаться.</span>`;

  // Свыше T.b часов (стр. 30): отдельный кумулятивный тест на сырую Т
  // (не Athletics) — не решает, движется ли персонаж (это выше, по
  // Athletics), только копит Усталость за час, как у Марша (_hourlyTest).
  let staminaLine = "";
  if (ext) {
    const t = Number(actor.system.characteristics?.t?.total) || 0;
    const s = await _hourlyTest(actor, { threshold: t, slow: false });
    staminaLine = `<div class="roll-threshold">Выносливость (T${s.penalty ? `, −${s.penalty} кумулятив` : ""}) <b>${s.effThreshold}</b> · 1d100: <b>${s.rv}</b> — ${s.passed ? "Успех" : "Провал, +1 Усталость"}</div>`;
  }

  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#6fe6ff")}Плавание — ${esc(actor.name)}</div>
    ${rollStatLine({
      label: "Athletics", base: ath,
      parts: [heavy ? "− 30 (тяж.)" : "", raft ? "Плот: без −30" : "", mod ? sgn(mod) : "", ...bodyMods.parts],
      threshold, rv
    })}
    ${staminaLine}
    <div class="roll-outcome">${outcome}</div>${unnatLine}
  </div>`);
}

// ── Падение и Группирование ────────────────────────────────────────────
/**
 * Breeze/Бриз (Общие Мутации, wdbc-1rno): «полностью игнорирует
 * сопротивление воздуха, терминальная скорость падения не ограничена» —
 * буквально снимает потолок в 25м этой формулы (единственный мех. стенд-ин
 * терминальной скорости в системе — не физическая модель, просто потолок
 * высоты). Обоюдоострый пункт книги: без сопротивления воздуха урон с
 * ОЧЕНЬ большой высоты становится БОЛЬШЕ, не меньше — Мутация, не только
 * благо.
 */
const GRAV_SPRINGS_M = 20;
export async function _resolveFallDamage(actor, height, { tuck = false } = {}) {
  // Гравишют (core стр. 243): Operate (Aeronautica)+30 — посадка без урона, провал — высота = Провалы.
  const chute = await (await import("./body-gear.mjs")).gravchuteLanding(actor, height);
  if (chute?.safe) {
    await _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#6fe6ff")}Падение — ${esc(actor.name)}</div>
      <div class="roll-threshold">Высота <b>${height}</b>м</div>${chute.line}
      <div class="roll-outcome"><span class="roll-success">Приземлился без урона.</span></div></div>`);
    return;
  }
  let chuteLine = chute?.line ?? "";
  if (chute) height = chute.height;
  // Грав Рессоры (стр. 239): в сознании и не Оглушён — высота −20 м, до 20 м — на ноги без вреда.
  const conds = actor.system?.conditions ?? {};
  if (hasRuleFlag(actor, "fall.gravSprings") && !conds.unconscious && !conds.stunned) {
    if (height <= GRAV_SPRINGS_M) {
      await _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#6fe6ff")}Падение — ${esc(actor.name)}</div>
      <div class="roll-threshold">Высота <b>${height}</b>м · Грав Рессоры гасят до ${GRAV_SPRINGS_M} м</div>${chuteLine}
      <div class="roll-outcome"><span class="roll-success">Приземлился на ноги без урона.</span></div></div>`);
      return;
    }
    chuteLine += `<div class="roll-threshold">Грав Рессоры: высота ${height} → ${height - GRAV_SPRINGS_M} м</div>`;
    height -= GRAV_SPRINGS_M;
  }
  const capped = !hasRuleFlag(actor, "mutation.breeze");
  // Кошачье Приземление (глава 3): высота в расчёте урона −A.b, +20 на
  // Группирование, приземляется на ноги и весь урон идёт в ногу.
  const catfall = hasDodgeTalent(actor, "catfall");
  const damageHeight = catfall ? catfallHeight(height, Number(actor.system?.characteristics?.ag?.bonus) || 0) : height;
  const cappedHeight = capped ? Math.min(damageHeight, 25) : damageHeight;
  const dmgRoll = await new Roll(`1d10 + ${cappedHeight}`).evaluate();
  let reduction = 0, tuckLine = "", perfectLanding = false;
  if (tuck) {
    // Двусоставный (X): +5×X на Группирование (rules/digitigrade.mjs, wdbc-ird9n).
    const digi = digitigradeGroupingBonus(actor);
    // Маневровые Двигатели (стр. 239): «+20 на Группирование».
    const thrust = hasRuleFlag(actor, "fall.tuckPlus20") ? 20 : 0;
    const acro = skillTotal(actor, "acrobatics") + digi + (catfall ? CATFALL_TUCK_BONUS : 0) + thrust;
    const { rv, passed, deg, unnatLine } = await _d100(acro, null, { charKey: "ag", unnaturalOf: actor });
    reduction = passed ? deg : 0;
    // Стр. 30: «Если на Группировании набрано больше Успехов, чем высота
    // падения, персонаж приземляется на ноги и не получает никакого урона» —
    // отдельная гарантия СВЕРХ обычного «−1 урона за успех» чуть выше: не
    // просто вычесть deg из 1d10+высоты (бросок мог бы всё равно дать урон),
    // а обнулить его целиком.
    perfectLanding = passed && deg > height;
    tuckLine = `<div class="roll-threshold">Группирование (Acrobatics ${acro}${digi ? `, Двусоставный +${digi}` : ""}${catfall ? `, Кошачье Приземление +${CATFALL_TUCK_BONUS}` : ""}${thrust ? ", Маневровые Двигатели +20" : ""}) · 1d100: <b>${rv}</b> — ${
      passed
        ? (perfectLanding ? `Успех, ${deg} усп. > высоты — приземлился на ноги без урона!` : `Успех, −${deg} урона`)
        : "Провал, без смягчения"}</div>${unnatLine}`;
  }
  const finalDmg = perfectLanding ? 0 : Math.max(0, dmgRoll.total - reduction);
  const outcomeText = perfectLanding
    ? `Приземлился на ноги — урон: <b>0</b> I.`
    : `Урон: <b>${finalDmg}</b> I (Impact), броня не учитывается, Стойкость поглощает.`;
  // «После получения урона от падения персонаж становится Лежачим» (стр. 30).
  let proneLine = "";
  let catfallLine = "";
  let hitLocation = "Торс";
  if (catfall) {
    // Всегда приземляется на ноги, весь урон — в одну случайную ногу (d2).
    const legRoll = await new Roll("1d2").evaluate();
    hitLocation = catfallLeg(legRoll.total);
    catfallLine = `<div class="roll-threshold">Кошачье Приземление: высота в расчёте урона ${height} → ${damageHeight} (−A.b), приземлился на ноги${finalDmg > 0 ? `, урон — в ${hitLocation.toLowerCase()}` : ""}.</div>`;
  }
  if (finalDmg > 0 && !catfall) {
    try {
      await actor.update(conditionApplyFields("prone", null, actor));
      proneLine = `<div class="roll-allout-note">Персонаж лежит на земле.</div>`;
    } catch {
      proneLine = `<div class="roll-allout-note">Нет прав на лист — отметьте «Лежачий» вручную.</div>`;
    }
  }

  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("skull","#ff6b6b")}Падение — ${esc(actor.name)}</div>
    <div class="roll-threshold">Высота <b>${height}</b>м${(capped && height > 25) ? " (ограничено терминальной скоростью 25)" : ""}${(!capped && height > 25) ? " (Бриз: терминальная скорость не ограничена)" : ""} · 1d10+${cappedHeight}: <b>${dmgRoll.total}</b></div>
    ${chuteLine}
    ${tuckLine}
    ${catfallLine}
    <div class="roll-outcome"><span class="${finalDmg > 0 ? "roll-failure" : "roll-success"}">${outcomeText}</span></div>
    ${finalDmg > 0 ? fallDamageSectionHtml(finalDmg, "Падение", hitLocation) : ""}
    ${proneLine}
  </div>`);
}

export function showFallDialog(actor) {
  if (!actor) return;
  const ab = Number(actor.system.characteristics?.ag?.bonus) || 0;

  new Dialog({
    title: "Падение",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Высота (м):</label><input id="fl-h" type="number" value="3"/></div>
        <div class="atk-dlg-row"><label><input id="fl-tuck" type="checkbox" checked/> Группирование (Acrobatics+0)</label></div>
        <div class="atk-dlg-row"><label><input id="fl-vol" type="checkbox"/> Добровольный прыжок (Acrobatics+0, отдельное полное действие, успех: −A.b=${ab}м)</label></div>
        <div class="atk-range-info" style="font-size:0.82em;">1d10 + высота I Dmg (потолок 25м), броня не учитывается (стр. 30).</div>
      </form>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Урон!",
        callback: async html => {
          let h = parseInt(html.find("#fl-h").val()) || 0;
          const tuck = html.find("#fl-tuck").is(":checked");
          const vol  = html.find("#fl-vol").is(":checked");
          if (vol) {
            const acro = skillTotal(actor, "acrobatics");
            const { passed } = await _d100(acro, null, { charKey: "ag", unnaturalOf: actor });
            if (passed) h = Math.max(0, h - ab);
            ui.notifications.info(passed
              ? `Добровольный прыжок удался — высота падения −${ab}м.`
              : `Добровольный прыжок не удался — падение с исходной высоты.`);
          }
          await _resolveFallDamage(actor, h, { tuck });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

// ── Полёт ───────────────────────────────────────────────────────────────
// «landed» — явное «не летит, стоит на земле», а не отсутствие значения:
// раньше диалог подставлял `|| "ground"` только для UI, но нигде не было
// состояния, отличимого от «летит на Приземной высоте» (это давало бы
// автоигнор Трудного Ландшафта пешему персонажу с Чертой Flyer/Hoverer,
// который прямо сейчас не летит вовсе). wdbc-x1nz.2.
const FLIGHT_ALTITUDES = {
  landed: { label: "Не летит (на земле)" },
  ground: { label: "Приземная (до 2м)" },
  low:    { label: "Низкая" },
  high:   { label: "Высокая" }
};

// Высоты, при которых персонаж реально находится в полёте (не «landed») —
// читает и showFlightDialog (гейт Hoverer/Flyer, синхронизация elevation),
// и movement-terrain.mjs (автоигнор Трудного Ландшафта, стр. 30).
export const IN_FLIGHT_ALTITUDES = ["ground", "low", "high"];

// Порядок уровней Высоты (стр. 30) — соседние индексы дают книжную цену
// перехода. landed↔ground — свободное действие, ground↔low — полудействие,
// low↔high — полное действие. «Низкая↔Приземная — также частью Натиска»
// (без доп. цены сверх самого Натиска) НЕ смоделировано — определять «это
// сейчас часть Натиска» негде (Натиск считается на совсем другом пути,
// combat/movement-actions.mjs::declareCharge, момент клика «Установить
// высоту» с ним никак не связан).
const ALTITUDE_ORDER = ["landed", "ground", "low", "high"];
const ALTITUDE_STEP_COST = [0, 1, 2]; // цена шага landed→ground, ground→low, low→high

/**
 * Цена Смены Высоты (стр. 30, wdbc-x1nz.2.34) между соседними уровнями.
 * Прыжок через уровень (landed→low и т.п.) за одно действие книга не даёт —
 * null означает «недопустимо одним действием».
 */
export function _altitudeChangeCost(from, to) {
  const a = ALTITUDE_ORDER.indexOf(from);
  const b = ALTITUDE_ORDER.indexOf(to);
  if (a < 0 || b < 0 || Math.abs(a - b) !== 1) return null;
  return ALTITUDE_STEP_COST[Math.min(a, b)];
}

// TokenDocument#elevation (нативное поле Foundry, метры сцены) синхронизируется
// с игровым тиром высоты — не заменяет сам тир (боевые правила завязаны на
// категорию, не на метраж — книга не даёт числа для границы Низкая/Высокая),
// а даёт честную видимую высоту токена на канвасе своими средствами Foundry.
// НЕ путать с «уровнями» (отдельные этажи/подземелья) — то модуль Levels,
// здесь только Z-координата самого токена, ничего больше.
//
// Приземная — 0, не 2 (хотя книга буквально даёт «до высоты 2м»): в проекте
// УЖЕ есть механика «Положение выше» (module/combat/tactical-map.mjs::
// hasHighGround, +10 в рукопашной) — она сравнивает elevation атакующего и
// цели БЕЗ разбора источника разницы. Книга явно говорит про Приземную «без
// всяких ограничений» — ненулевая elevation тут дала бы летящему на 2м
// незаслуженный авто-бонус «Положение выше» против наземного противника,
// которого книга не обещает. Низкая/Высокая ненулевые (10/25, те же числа,
// что в FLIGHT_LOC_TABLE) — там рукопашная и так блокируется отдельно
// (sheets/attack/mods.mjs), hasHighGround до них не доходит вовсе.
const FLIGHT_ELEVATION_BY_TIER = { landed: 0, ground: 0, low: 10, high: 25 };

async function _syncFlightElevation(actor, alt) {
  const elevation = FLIGHT_ELEVATION_BY_TIER[alt] ?? 0;
  const tokens = actor.getActiveTokens?.(false, true) ?? [];
  for (const tokenDoc of tokens) await tokenDoc.update?.({ elevation });
}

// Высота падения при потере управления (стр. 30) — по высоте полёта и типу
// движения. Это ВЫСОТА (тот же вход, что у обычного Падения), а не готовый
// урон — раньше здесь дублировался укороченный расчёт «Урон: N» напрямую
// из таблицы, без броска 1d10, без потолка терминальной скорости и без
// Группирования. wdbc-x1nz.2.
const FLIGHT_LOC_TABLE = {
  ground: { none: 0,  half: 0,  full: 3,  charge: 6,  run: 9  },
  low:    { none: 10, half: 12, full: 15, charge: 20, run: 25 },
  high:   { none: 25, half: 25, full: 25, charge: 25, run: 25 }
};
const FLIGHT_MOVE_LABELS = {
  none: "Неподвижен", half: "Полудвижение", full: "Полное движение",
  charge: "Натиск", run: "Бег"
};

export function showFlightDialog(actor) {
  if (!actor) return;
  if (!actorCanFly(actor)) {
    return ui.notifications.warn(`${actor.name}: нет Черты Flyer/Hoverer — полёт недоступен.`);
  }
  const hasFlyer = actorHasFlyer(actor);
  const current = actor.system.movement?.altitude || "landed";
  const lift = actor.system.encumbrance?.flight;
  const liftBlock = lift && !lift.canFly
    ? `груз ${lift.load} кг тяжелее Ношения для полёта ${lift.carry} кг (силовая броня не помогает)` : "";
  // Hoverer БЕЗ Flyer (стр. 30) — только Приземная/Не летит, Низкая и
  // Высокая из выбора убираются целиком, не просто дизейблятся.
  const availableAlts = hasFlyer
    ? FLIGHT_ALTITUDES
    : { landed: FLIGHT_ALTITUDES.landed, ground: FLIGHT_ALTITUDES.ground };

  new Dialog({
    title: "Полёт",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Высота:</label>
          <select id="fly-alt">
            ${Object.entries(availableAlts).map(([k, v]) =>
              `<option value="${k}" ${k === current ? "selected" : ""}>${v.label}</option>`).join("")}
          </select>
        </div>
        ${liftBlock
          ? `<div class="atk-range-info" style="font-size:0.82em;color:#e0a030;">Ограниченная Подъёмная Сила: ${esc(liftBlock)} — взлететь нельзя.</div>`
          : lift ? `<div class="atk-range-info" style="font-size:0.82em;">Ограниченная Подъёмная Сила: груз ${lift.load} из ${lift.carry} кг Ношения для полёта.</div>` : ""}
        ${!hasFlyer
          ? `<div class="atk-range-info" style="font-size:0.82em;color:#e0a030;">Только Hoverer — доступна лишь Приземная высота, Низкая/Высокая требуют Flyer (стр. 30).</div>`
          : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          Flyer/Hoverer: Приземная — свободное действие, на ней игнорирует Трудный Ландшафт.
          ${hasFlyer
            ? `Flyer: Приземная↔Низкая — полудействие, Низкая↔Высокая — полное действие,
               Низкая↔Приземная — также частью Натиска. На Низкой — недосягаема рукопашной,
               стрелковое −10, недоступна в помещениях с потолком &lt;5м.`
            : ""}
          Все тесты Acrobatics/Dodge на любой высоте — комбинированные с Operate (Aeronautica)(A),
          теми же модификаторами (стр. 30). Уклонение система комбинирует сама; Acrobatics — вид «Комбинированный» в окне теста.
        </div>
        <div class="atk-range-info" style="font-size:0.82em;">
          Потеря управления — высота падения по типу движения (Неподвиж./Полу/Полное/Натиск/Бег),
          дальше как обычное Падение (1d10+высота, Группирование):<br/>
          Приземная 0/0/3/6/9${hasFlyer ? " · Низкая 10/12/15/20/25 · Высокая 25/25/25/25/25" : ""}.
        </div>
      </form>`,
    buttons: {
      set: { icon: '<i class="fas fa-check"></i>', label: "Установить высоту",
        callback: async html => {
          const alt = html.find("#fly-alt").val();
          if ((alt === "low" || alt === "high") && !actorHasFlyer(actor)) {
            return ui.notifications.warn(`${actor.name}: только Hoverer — доступна лишь Приземная высота (стр. 30).`);
          }
          // Limited Lift (Гарпия): с грузом тяжелее Ношения для полёта не взлететь
          // (rules/limited-lift.mjs, system.encumbrance.flight считает лист).
          if (alt !== "landed" && liftBlock) {
            return ui.notifications.warn(`${actor.name}: Ограниченная Подъёмная Сила — ${liftBlock}.`);
          }
          if (alt === current) {
            // Тот же уровень — не Смена Высоты (нет ни ОД, ни движения),
            // только пересинхронизация TokenDocument#elevation на случай рассхождения.
            await actor.update({ "system.movement.altitude": alt });
            return _syncFlightElevation(actor, alt);
          }
          const cost = _altitudeChangeCost(current, alt);
          if (cost === null) {
            return ui.notifications.warn(
              `${actor.name}: за одно действие можно сменить Высоту только на один уровень (стр. 30) — ` +
              "выберите соседний со «" + FLIGHT_ALTITUDES[current].label + "».");
          }
          if (!await spendActionPoints(actor, cost, { physical: true })) {
            return ui.notifications.warn("⚠️ Не хватает ОД.");
          }
          await actor.update({ "system.movement.altitude": alt });
          await _syncFlightElevation(actor, alt);
          // «Перемещение до SPD×1» вместе со Сменой Высоты — путь по земле в бюджет Хода
          // (сам подъём по вертикали измеритель пути не считает).
          await grantMoveAllowance(actor, "altitude", actor.system.movement?.halfMove);
          _showReachRing(actor, actor.system.movement?.halfMove);
          ui.notifications.info(
            `${actor.name}: высота полёта — ${FLIGHT_ALTITUDES[alt].label} ` +
            `(${cost === 0 ? "свободное действие" : cost === 1 ? "полудействие" : "полное действие"}). Перемещение до SPD×1.`);
        } },
      loc: { icon: '<i class="fas fa-dice-d10"></i>', label: "Потеря управления",
        callback: html => {
          const alt = html.find("#fly-alt").val();
          _showFlightLocDialog(actor, alt);
        } },
      cancel: { label: "Отмена" }
    },
    default: "set"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 440 }).render(true);
}

// ── Автопадение (core-12-m п.11.2, стр. 30) ──────────────────────────────────
// «Оглушён, без сознания, в Захвате, опутан — падает: с Высокой на Низкую, на
// следующий Ход на землю». Карточка-предложение при наложении такого Состояния
// на летящего (hooks.mjs, updateActor); падение — кнопкой (решает стол: может,
// его держит соратник).
export const FLIGHT_FALL_CONDITIONS = ["stunned", "unconscious", "helpless", "grappling"];

/** Состояние, из-за которого летящий падает, впервые наложено этой правкой ("" — нет). */
export function flightFallTrigger(actor, changes, prev = {}) {
  const alt = actor?.system?.movement?.altitude;
  if (!IN_FLIGHT_ALTITUDES.includes(alt)) return "";
  const c = changes?.system?.conditions ?? {};
  const on = v => v === true || (typeof v === "number" && v > 0);
  const holder = actor?.getFlag?.("warhammer-dbc", "grappleRole") === "attacker";
  return FLIGHT_FALL_CONDITIONS.find(k => on(c[k]) && !on(prev?.[k]) && !(k === "grappling" && holder)) ?? "";
}

export async function offerFlightFall(actor, cond) {
  const alt = actor.system?.movement?.altitude;
  const label = { stunned: "Оглушён", unconscious: "Без сознания", helpless: "Беспомощен/опутан", grappling: "в Захвате" }[cond] ?? cond;
  const next = alt === "high" ? "Высокая → Низкая, в следующий Ход — на землю" : "падает на землю";
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">🪂 Падение — ${esc(actor.name)}</div>
      <div class="roll-threshold">${esc(label)} в полёте (${esc(FLIGHT_ALTITUDES[alt]?.label ?? alt)}): ${next} (стр. 30).</div>
      <button type="button" class="wh-flight-fall-btn" data-actor-uuid="${esc(actor.uuid)}">Падение</button></div>` });
}

/** Кнопка «Падение»: с Высокой — на Низкую; ниже — Потеря управления (бросок высоты) и на землю. */
export async function applyFlightFall(actor) {
  const alt = actor?.system?.movement?.altitude;
  if (!IN_FLIGHT_ALTITUDES.includes(alt)) return ui.notifications.info(`${actor?.name}: уже на земле.`);
  if (alt === "high") {
    await actor.update({ "system.movement.altitude": "low" });
    await _syncFlightElevation(actor, "low");
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-threshold">🪂 ${esc(actor.name)}: Высокая → Низкая. Если к следующему Ходу не придёт в себя — нажмите «Падение» ещё раз.</div>
        <button type="button" class="wh-flight-fall-btn" data-actor-uuid="${esc(actor.uuid)}">Падение</button></div>` });
  }
  await actor.update({ "system.movement.altitude": "landed" });
  await _syncFlightElevation(actor, "landed");
  return _showFlightLocDialog(actor, alt);
}

function _showFlightLocDialog(actor, alt) {
  new Dialog({
    title: "Потеря управления — тип движения",
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Тип движения:</label>
          <select id="loc-move">
            ${Object.entries(FLIGHT_MOVE_LABELS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}
          </select>
        </div>
        <div class="atk-dlg-row"><label><input id="loc-tuck" type="checkbox" checked/> Группирование (Acrobatics+0)</label></div>
      </form>`,
    buttons: {
      ok: { icon: '<i class="fas fa-dice-d10"></i>', label: "Падение!", callback: async html => {
        const move = html.find("#loc-move").val();
        const tuck = html.find("#loc-tuck").is(":checked");
        const height = FLIGHT_LOC_TABLE[alt]?.[move] ?? 0;
        await _resolveFallDamage(actor, height, { tuck });
      } },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 380 }).render(true);
}

// ════════════════════════════════════════════════════════════════════════
// C. Марш/Бег/Форсированный марш вне боя (стр. 29)
// ════════════════════════════════════════════════════════════════════════

// ── Базовая нарративная скорость (таблица «Движение в нарративном
//    времени», стр. 29) — используется для строки-подсказки над кнопками
//    маршей на вкладке БОЙ (character-context.mjs::movementNarrative).
//    В минуту точно равно SPD×24м на всех строках таблицы, в день точно
//    равно часу×10 на всех строках — обе зависимости подтверждены по
//    книге. Час — НЕ чистая формула (округления автора книги
//    непоследовательны, см. транскрипт сессии), поэтому опорные точки
//    книги ниже + линейная интерполяция между ними, за пределами
//    последней пары — экстраполяция по наклону последнего отрезка.
const NARRATIVE_HOUR_KM_TABLE = [
  [0.5, 1], [1, 2], [2, 3], [3, 4], [4, 6], [5, 7],
  [6, 9], [7, 10], [8, 12], [9, 13], [10, 14]
];

function _narrativeHourKm(spd) {
  const t = NARRATIVE_HOUR_KM_TABLE;
  if (spd <= t[0][0]) return t[0][1] * (spd / t[0][0]);
  for (let i = 1; i < t.length; i++) {
    const [x0, y0] = t[i - 1], [x1, y1] = t[i];
    if (spd <= x1) return y0 + (y1 - y0) * (spd - x0) / (x1 - x0);
  }
  const [x0, y0] = t[t.length - 2], [x1, y1] = t[t.length - 1];
  return y1 + (y1 - y0) / (x1 - x0) * (spd - x1);
}

/** Базовая (×1, неспешный темп) нарративная скорость по SPD — стр. 29, плюс
 *  готовые значения под множители Ускоренного марша (×2, единица — день,
 *  т.к. держится до T.b часов) и Бега (×3, единица — час, т.к. держится
 *  1 час) — ими подписаны кнопки маршей на вкладке БОЙ. */
export function narrativeSpeed(spd) {
  const s = Number(spd) || 0.5;
  const hourKm = _narrativeHourKm(s);
  const perDay = Number((hourKm * 10).toFixed(1));
  return {
    perMinute: Math.round(s * 24),
    perHour: Number(hourKm.toFixed(1)),
    perDay,
    perDayX2: Number((perDay * 2).toFixed(1)),
    perHourX3: Number((hourKm * 3).toFixed(1))
  };
}

/** Общий кумулятивный тест «час за часом» (Марш/Бег/Форс.марш/длит. Плавание).
 *  Книга (стр. 29): «тест на T с кумулятивными модификаторами −10 (−10 за первый
 *  час, −20 за второй, −30 за третий…)» — штраф растёт КАЖДЫЙ час, а не только
 *  после провала. startPenalty — штраф первого теста: у Ускоренного марша первый
 *  тест (по истечении T.b часов) идёт на T+0, дальше −10, −20…
 *  Провал → +1 Усталость. */
async function _hourlyTest(actor, { threshold, slow = false, startPenalty = 10 }) {
  const hours = Number(actor.getFlag("warhammer-dbc", MARCH_HOURS_FLAG)) || 0;
  const penalty = startPenalty + 10 * hours;
  const effThreshold = threshold - penalty;
  const { rv, passed, deg } = await _d100(effThreshold, null, { charKey: "t", unnaturalOf: actor });
  await actor.setFlag("warhammer-dbc", MARCH_HOURS_FLAG, hours + 1);
  if (!passed) await addFatigue(actor, 1, { slow });
  return { rv, passed, deg, effThreshold, penalty, nextPenalty: penalty + 10 };
}

/** Сколько часовых тестов уже пройдено в этом марше/заплыве (кумулятив −10 за каждый). */
const MARCH_HOURS_FLAG = "marchHours";

const MARCH_KINDS = {
  accelerated: {
    label: "Ускоренный марш", mult: "×2", pPenalty: -10, trackBonus: 10,
    note: "До T.b часов без теста; тест T+0 при превышении, дальше — каждый час, кумулятивно."
  },
  run: {
    label: "Марафонский бег", mult: "×3", pPenalty: -20, trackBonus: 30,
    note: "1 час; тест T каждый час, кумулятивно."
  },
  forced: {
    label: "Форсированный марш", mult: "как обычный марш", pPenalty: 0, trackBonus: 0,
    note: "После обычных 8ч марша; тест T каждый час, кумулятивно. Усталость от него восстанавливается вдвое медленнее."
  }
};

export function showMarchDialog(actor, kind) {
  if (!actor) return;
  const def = MARCH_KINDS[kind];
  if (!def) return;
  const t = Number(actor.system.characteristics?.t?.total) || 0;
  const active = actor.getFlag("warhammer-dbc", "marchKind") === kind;
  const hours = active ? Number(actor.getFlag("warhammer-dbc", MARCH_HOURS_FLAG)) || 0 : 0;
  const nextPenalty = (kind === "accelerated" ? 0 : 10) + 10 * hours;
  const astartesExempt = kind === "forced" && raceMatches(actor.system, "astartes");

  new Dialog({
    title: def.label,
    content: `
      <form class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Toughness (T):</label><input id="mch-t" type="number" value="${t}"/></div>
        <div class="atk-dlg-row"><label>Штраф этого часа:</label><span>−${nextPenalty}</span></div>
        <div class="atk-range-info" style="font-size:0.82em;">${def.note}</div>
        <div class="atk-range-info" style="font-size:0.82em;">
          Скорость ${def.mult}. Побочно: P ${def.pPenalty !== 0 ? sgn(def.pPenalty) : "+0"}${def.trackBonus ? `, тестам обнаружения персонажа +${def.trackBonus}` : ""}.
        </div>
        ${astartesExempt ? `<div class="atk-range-info" style="font-size:0.82em;color:#4dffa6;">Космодесантник: без теста и без Усталости (стр. 29).</div>` : ""}
      </form>`,
    buttons: {
      test: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест часа",
        callback: async html => {
          const tv = parseInt(html.find("#mch-t").val()) || 0;
          if (!active) {
            // Новый марш — кумулятив с нуля (книга: −10 за первый час, −20 за второй…).
            await actor.unsetFlag("warhammer-dbc", MARCH_HOURS_FLAG);
            await actor.setFlag("warhammer-dbc", "marchKind", kind);
            await actor.setFlag("warhammer-dbc", "marchPPenalty", def.pPenalty);
            // Стр. 29: «тесты на его отслеживание или засекание получают
            // бонус» — читает НАБЛЮДАТЕЛЬ через ctx.targetActor (флаг стоит
            // на этом же акторе, целься в него — rules/situational.mjs::
            // marchTrackBonus), не сам маршируюший.
            await actor.setFlag("warhammer-dbc", "marchTrackBonus", def.trackBonus);
          }
          await _resolveMarchHour(actor, def, tv, kind === "forced", { startPenalty: kind === "accelerated" ? 0 : 10 });
        } },
      stop: { label: "Закончить марш",
        callback: async () => {
          await actor.unsetFlag("warhammer-dbc", "marchKind");
          await actor.unsetFlag("warhammer-dbc", MARCH_HOURS_FLAG);
          await actor.unsetFlag("warhammer-dbc", "marchPPenalty");
          await actor.unsetFlag("warhammer-dbc", "marchTrackBonus");
          ui.notifications.info(`${actor.name}: марш закончен.`);
        } },
      cancel: { label: "Отмена" }
    },
    default: "test"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

export async function _resolveMarchHour(actor, def, t, slow, { startPenalty = 10 } = {}) {
  // Космодесантники (стр. 29): «в силу своей физиологии не имеют этого
  // ограничения и могут маршировать сутки напролёт без каких-либо негативных
  // последствий» — исключение только у Форсированного марша (slow=true,
  // единственный вызывающий с этим флагом, см. showMarchDialog), не у
  // Ускоренного марша/Бега — те штрафуют P и требуют теста ВСЕМ расам одинаково,
  // книга освобождает Астартес именно от «обычный марш длится 8 часов, дальше
  // форсировать», а не от temp/бега вовсе.
  if (slow && raceMatches(actor.system, "astartes")) {
    await _postCard(actor, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("run","#b0a080")}${def.label} — ${esc(actor.name)}</div>
      <div class="roll-outcome"><span class="roll-success">Космодесантник — маршируют сутки напролёт без теста и последствий (стр. 29).</span></div>
    </div>`);
    return;
  }
  const { rv, passed, deg, effThreshold, penalty, nextPenalty } = await _hourlyTest(actor, { threshold: t, slow, startPenalty });
  const outcome = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Следующий час: −${nextPenalty}.</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. +1 Усталость, следующий час: −${nextPenalty}.</span>`;

  await _postCard(actor, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("run","#b0a080")}${def.label} — ${esc(actor.name)}</div>
    ${rollStatLine({
      label: "T", base: t,
      parts: [penalty ? `− ${penalty} (кумулятив)` : ""],
      threshold: effThreshold, rv
    })}
    <div class="roll-outcome">${outcome}</div>
  </div>`);
}

// ════════════════════════════════════════════════════════════════════════
// Меню — общее для Token HUD, вкладки БОЙ и вкладки «Движение» боевого HUD
// (module/apps/hud.mjs) — один источник списка пунктов на все три места,
// чтобы гейты (isEncounterActive/actorCanFly/actorHasHalfStep) не разъехались.
// ════════════════════════════════════════════════════════════════════════

/**
 * Пункты меню Движения для актора — общие для Dialog (showMovementMenu) и
 * для вкладки «Движение» боевого HUD. action() вызывает ровно то же, что
 * раньше вызывал callback кнопки Dialog.
 */
export function movementMenuItems(actor) {
  const items = [];
  if (isEncounterActive()) {
    items.push({ key: "halfmove", label: "Полудвижение", cost: "1 ОД", action: () => declareHalfMove(actor) });
    items.push({ key: "fullmove", label: "Полное движение", cost: "2 ОД", action: () => declareFullMove(actor) });
    // Стрельба от Бедра (Талант Стрелка): Полное Движение + Одиночный Выстрел одним полным действием.
    if (hipShootingWeapon(actor)) {
      items.push({ key: "hipshooting", label: "Стрельба от Бедра", cost: "2 ОД", action: () => declareFullMove(actor, { hipShooting: true }) });
    }
    items.push({ key: "charge", label: "Натиск", cost: "", action: () => declareCharge(actor) });
    items.push({ key: "run", label: "Бег", cost: "2 ОД", action: () => declareRun(actor) });
    items.push({ key: "disengage", label: "Выход из Боя", cost: "2 ОД", action: () => declareDisengage(actor) });
    // Лучшая Часть Отваги/skilled 5-6, Оружие Наследия, рукопашная ветка
    // (wdbc-1rno.35, стр. 427) — только при наличии Мутации на экипированном
    // оружии, тот же приём, что actorHasHalfStep ниже.
    if (equippedLegacyWeaponWithMutation(actor, "Лучшая Часть Отваги")) {
      items.push({ key: "legacyBraveDisengage", label: "Выход из Боя (Лучшая Часть Отваги)", cost: "1 ОД, тест",
        action: () => declareLegacyBraveDisengage(actor) });
    }
    items.push({ key: "vault", label: "Вольт", cost: "1 ОД", action: () => declareVault(actor) });
    items.push({ key: "duckAndCover", label: "Перебежка", cost: "2 ОД", action: () => declareDuckAndCover(actor) });
    if (actorHasHalfStep(actor)) {
      items.push({ key: "halfstep", label: "Полушаг", cost: "Талант", action: () => declareHalfStep(actor) });
    }
    // Таланты Скорости: пункт виден, только когда применим (тот же приём).
    if (actorCanReposition(actor)) {
      items.push({ key: "reposition", label: "Смена Позиции", cost: "Талант, 0 ОД", action: () => declareReposition(actor) });
    }
    if (actorCanBreach(actor)) {
      items.push({ key: "breach", label: "Прорыв", cost: "Талант, 0 ОД", action: () => declareBreach(actor) });
    }
    // Таланты/Черты с Движением без своей механики (rules/talent-moves.mjs): общий пункт, цену и дистанцию
    // берёт из таблицы; talent-move.mjs грузится лениво — он сам импортирует этот файл.
    if (talentMoveDefsFor(actor).length) {
      items.push({ key: "talentMove", label: "Движение по Таланту", cost: "Талант",
        action: async () => (await import("./talent-move.mjs")).showTalentMoveDialog(actor) });
    }
    // Лечь/Встать (стр. 30, wdbc-x1nz.2.36) — взаимоисключающие по текущему
    // Состоянию «Повален»: лежачему нет смысла предлагать «Лечь», стоящему —
    // «Встать» (тот же приём, что actorHasHalfStep выше — пункт меню виден,
    // только когда применим).
    if (actor.system.conditions?.prone) {
      // «Ещё Не Всё» (rules/takedown.mjs): помеченному Вскочить не помогает, +1 ОД к любому способу.
      items.push({ key: "standup", label: "Встать", cost: standUpExtraApCost(actor) ? "+1 ОД" : "", action: () => declareStandUp(actor) });
    } else {
      items.push({ key: "prone", label: "Лечь", cost: "Своб.", action: () => declareProne(actor) });
    }
  }
  items.push({ key: "climb", label: "Карабканье", cost: "", action: () => showClimbDialog(actor) });
  items.push({ key: "jump", label: "Прыжок", cost: "", action: () => showJumpDialog(actor) });
  items.push({ key: "swim", label: "Плавание", cost: "", action: () => showSwimDialog(actor) });
  items.push({ key: "fall", label: "Падение", cost: "", action: () => showFallDialog(actor) });
  items.push({
    key: "deepContactCarry",
    label: actor.getFlag("warhammer-dbc", "deepContactCarry")
      ? "Глубокий Контакт: закончить переноску" : "Глубокий Контакт: несу/держу",
    cost: "",
    action: () => toggleDeepContactCarry(actor)
  });
  if (actorCanFly(actor)) {
    items.push({ key: "fly", label: "Полёт", cost: "", action: () => showFlightDialog(actor) });
  }
  if (!isEncounterActive()) {
    items.push({ key: "marchA", label: "Ускоренный марш", cost: "", action: () => showMarchDialog(actor, "accelerated") });
    items.push({ key: "marchR", label: "Марафонский бег", cost: "", action: () => showMarchDialog(actor, "run") });
    items.push({ key: "marchF", label: "Форсированный марш", cost: "", action: () => showMarchDialog(actor, "forced") });
  }
  // Толчок/перевозка руками стола: следующий сдвиг не считается в лимит пути
  // (в бою; тумблер сам гаснет после одного сдвига и на смене Хода).
  if (isEncounterActive() && PATH_LIMIT_ACTOR_TYPES.includes(actor.type)) {
    items.push({
      key: "forcedNextMove",
      label: isNextMoveForced(actor.uuid) ? "Вынужденный сдвиг: ВКЛ (отключить)" : "Следующий сдвиг — вынужденный",
      cost: "толчок/перевозка",
      action: () => toggleForcedNextMove(actor)
    });
  }
  // ГМ: обойти лимит пути для этого персонажа (особые случаи — перевозка,
  // Движение по Таланту, которого система не знает, сбитая история Хода).
  // Самого ГМа лимит не блокирует и так (combat/path-limit.mjs).
  if (globalThis.game?.user?.isGM) {
    const off = !!actor.getFlag?.("warhammer-dbc", PATH_LIMIT_OFF_FLAG);
    items.push({
      key: "pathLimitToggle",
      label: off ? "Лимит пути: вернуть (МИ)" : "Лимит пути: снять (МИ)",
      cost: "",
      action: () => togglePathLimitOff(actor)
    });
  }
  return items;
}

export function showMovementMenu(actor) {
  if (!actor) return;
  const buttons = {};
  for (const it of movementMenuItems(actor)) {
    buttons[it.key] = { label: it.cost ? `${it.label} (${it.cost})` : it.label, callback: it.action };
  }
  buttons.cancel = { label: "Закрыть" };

  new Dialog({
    title: "Движение",
    content: `<div class="atk-range-info" style="font-size:0.85em;padding:4px 2px;">Выберите действие (стр. 28-30).</div>`,
    buttons,
    default: "cancel"
  }, { classes: ["dialog", "wh-attack-dialog"], width: 320 }).render(true);
}

// Токены техники/Орды/Отряда/Формации не участвуют в этом разделе —
// у них своя механика движения (module/combat/vehicle.mjs и т.п.).
const MOVEMENT_MENU_EXCLUDED_TYPES = ["vehicle", "ship", "horde", "squad", "formation", "starSystem", "planet"];

export function initMovementActionsHud() {
  Hooks.on("renderTokenHUD", (hud, html, data) => {
    const tokenDoc = hud.object?.document;
    const actor    = tokenDoc?.actor;
    if (!actor || MOVEMENT_MENU_EXCLUDED_TYPES.includes(actor.type)) return;

    const isGM = game.user.isGM;
    const owns = actor.isOwner;
    if (!isGM && !owns) return;

    const el = html instanceof HTMLElement ? html : html?.[0];
    if (!el) return;
    const col = el.querySelector(".col.left") || el.querySelector(".col-left")
             || el.querySelector(".left") || el;
    if (el.querySelector(".wh-movement-btn")) return;   // без дублей при перерисовке

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon wh-movement-btn";
    btn.dataset.action = "whMovement";
    btn.title = "Движение (стр. 28-30)";
    btn.innerHTML = `<i class="fas fa-person-running"></i>`;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      showMovementMenu(actor);
    });
    col.appendChild(btn);
  });
}

// ════════════════════════════════════════════════════════════════════════
// Флаг «двигался в этом Ходу» от РЕАЛЬНОГО перемещения токена по канвасу —
// не только от кнопок раздела A выше (drag мышью, macro, любой чужой код,
// меняющий x/y). Тот же приём обнаружения, что у Свободной Атаки
// (module/combat/free-attack.mjs, movesPosition/preUpdateToken), но здесь
// не нужен «before» контактов — только сам факт смещения. Отдельная
// подписка на updateToken, а не довесок к initFreeAttackHooks — система
// уже держит несколько независимых updateToken/updateCombat обработчиков
// под разные задачи, не смешивая их в одну функцию (см. те же зоны Ord/
// graviton, экономику действий в hooks.mjs).
export function initMovedFlagTracking() {
  Hooks.on("updateToken", async (tokenDoc, changes, options, userId) => {
    // Только клиент-инициатор перемещения — иначе флаг попытались бы
    // выставить с каждого подключённого клиента разом (тот же приём, что у
    // free-attack.mjs).
    if (userId !== game.user.id) return;
    if (!movesPosition(changes)) return;
    if (isForcedMove(options)) return; // толкнули/перевезли — сам токен не двигался (task-bbe1)
    const actor = tokenDoc.actor;
    if (!actor || MOVEMENT_MENU_EXCLUDED_TYPES.includes(actor.type)) return;
    await markMovedThisTurn(actor);
  });
}
