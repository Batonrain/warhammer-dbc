import { SKILL_RANKS }    from "../constants/characteristics.mjs";
import { momentumOnEvade, momentumOf } from "./momentum.mjs";
import { duelistEvasionMod, duelistEvasionNotes } from "../rules/duelist-evasion.mjs";
import { logisRoutineBonus } from "../rules/logis-phase2.mjs";
import { secutorPinRefusal } from "./gladiator.mjs";
import { MELEE_STANCES, BALANCE_PARRY_MOD, gripEffects, parseGrips } from "../constants/combat.mjs";
import { currentMeleeGrip } from "../rules/hands.mjs";
import { offHandParryPenalty } from "../rules/off-hand.mjs";
import { _degWord, _hitWord, _leftoverSuccessPhrase, negatedHits, esc, relayItemUpdate } from "../helpers/utils.mjs";
import { resolveWeaponPropsList, resolveWeaponProps, aggregateAuto } from "./weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries }  from "./weapon-mods.mjs";
import { modBalance, depulsorParryPenalty, rattleModOn, rattleTriggers, RATTLE_HIT } from "../rules/weapon-mod-mode.mjs";
import { powerFieldChance } from "../rules/weapon-mod-fumble.mjs";
import { bladebreakersOffered, lanternOffered, offLanternOn, isDisarmableWeapon, hasDisarmTalent, GUARD_SPEND_COST } from "../rules/weapon-mod-guard.mjs";
import { releaseAnchorsOnParry } from "./weapon-mod-guard.mjs";
import { reactivePlateOn, REACTIVE_PLATE_BACKLASH } from "../rules/shield-mods.mjs";
import { bloodHitLocation } from "../rules/blood-replacement.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";
import { rollIcon }       from "../constants/roll-icons.mjs";
import { pickReroll }     from "../rules/reroll-pick.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { loomRerolls } from "../rules/psy-fields.mjs";
import { avoidOutcome } from "../rules/psy-arms.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { hasRuleFlag }    from "../rules/flags.mjs";
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { friendlyFireBonus } from "../rules/flamer-talents.mjs";
import { tokenRelationship } from "../regions/auras.mjs";
import { uselessCount }   from "../rules/useless-limbs.mjs";
import { isRoundCapabilityAvailable } from "../apps/game-session.mjs";
import { riposteWeapon, RIPOSTE_ROUND_FLAG } from "../rules/melee-talents.mjs";
import { potenceBalance } from "../rules/bronenosets-talents.mjs";
import { handsOccupied } from "../rules/hands.mjs";
import { overpowerOffered } from "../rules/berserker-talents.mjs";
import { overpowerButtonHtml } from "./overpower.mjs";
import { bladeBindingOffered } from "../rules/blade-binding.mjs";
import { bladeBindingButtonHtml, weaponIsBound } from "./blade-binding.mjs";
import { equippedMeleeWeapon, isIntegralAttack } from "./equipped-melee.mjs";
import { grappleDodgeBlockReason, isBiteWeapon } from "./grapple.mjs";
import { hasPugilistTalent, fistBalanceBonus } from "../rules/pugilist-talents.mjs";
import { parryWeaponFor, strikeLocation, locationAcc, rollStrikeOn, ARMED_VS_UNARMED_PARRY_BONUS, UNARMED_RIPOSTE_COST } from "./unarmed-combat.mjs";
import { withWitchsEdge } from "./witchs-edge.mjs";
import { spendReaction, canSpendReaction }  from "./action-economy.mjs";
import { avoidanceVerdict } from "./full-attack-lock.mjs";
import { terminatorDodgeVerdict } from "../rules/terminator-armour.mjs";
import { addEvasionSurplus } from "./evasion-pool.mjs";
import { recoilButtonHtml } from "./recoil.mjs";
import { overpenetrationButtonHtml } from "./overpenetration.mjs";
import { stunningLegacyButtonHtml } from "./legacy-weapon-stunning.mjs";
import { legacyBalanceFloor, legacyDefenceRerollRules, pendulumLegacyBonus, LEGACY_PENDULUM_FLAG } from "../rules/legacy-weapon.mjs";
import { registerRuleSource } from "../rules/source-registry.mjs";
import { isInCover } from "./hunker-down.mjs";
import { danceOfFireAdvantage } from "../rules/dodge-advantage.mjs";
import { duckAndCoverAdvantage } from "../rules/duck-and-cover.mjs";
import { oneAgainstAHundredAdvantage } from "../rules/one-against-a-hundred.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { adroitDegreeBonus } from "../rules/adroit.mjs";
import { retractPart, extendPart, allLimbsCompressed } from "../rules/compression.mjs";
import { activeSwarm, consumeSwarmScreamer } from "../rules/ethereal-swarm.mjs";
import { determinationToFightParryBonus } from "../rules/determination-to-fight.mjs";
import { canParryPsychic, psychicParryOutcome, hasBladeShield, bladeShieldPenNeedsPowerField } from "./blade-shield.mjs";
import { crossblockPair, CROSSBLOCK_SIZE_STEPS, maineGaucheParryReroll }
  from "../rules/dual-wield-talents.mjs";
import { attackedPrevTurn } from "../rules/turn-flags.mjs";
import { parrySizeGate } from "../rules/parry-size.mjs";
import { tokenRect } from "./horde-tokens.mjs";
import { contactType } from "../rules/tactical-map.mjs";
import { handOfKhorneAttackSizeBonus } from "../rules/hand-of-khorne.mjs";
import { phantomCopiesDodgePenalty } from "../rules/wrapped-in-chaos.mjs";
import { alluringPresencePenalty } from "../rules/alluring-presence.mjs";
import { hasGazeOfInevitability } from "../rules/gaze-of-inevitability.mjs";
import { rageAvoidanceRefusal } from "./rage-behavior.mjs";
import { isTokenInSight } from "../rules/vision-target.mjs";
import { combinedThreshold } from "../rules/test-kind.mjs";
import { flightCombinedDodge } from "../rules/flight-combined.mjs";
import { singleCombatBonus } from "./single-combat.mjs";
import { hasDodgeTalent, speedAwarenessPenalty, talentBalance, deflectableProjectile, isGrenadeProjectile, DEFLECT_BACK_DEGREES } from "../rules/dodge-talents.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";
import { withoutPossessionMods } from "../rules/body-control.mjs";
import { chooseSharedDefense, spendSharedDefense } from "./body-control.mjs";
import { seraphFreeDodgeReady, SERAPH_DODGE_FLAG } from "../rules/maglev.mjs";
import { isHandShield } from "./hand-shield.mjs";
import { RAN_METERS_FLAG } from "../rules/movement-path.mjs";
import { DEFENCE_TEST_FLAG, defenceRerollsFor, defenceRerollSectionHtml } from "../rules/defence-reroll.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { ironGardenQuality } from "../rules/iron-garden.mjs";

// Перебросы Избегания от Мутаций Наследия (Неприкасаемый, Неприступное, Защитник) — здесь,
// а не в rules/sources.mjs: Укрытие Неприкасаемого считается по зоне под токеном.
registerRuleSource("legacyDefence", a => legacyDefenceRerollRules(a, () => isInCover(a)));

/**
 * Маятник, Оружие Наследия (стр. 427): бонус к Избеганию = модификатор последней атаки этим
 * оружием, один раз до начала следующего Хода. Только положительный («может получить»);
 * переброс берёт его из carry, флаг гасит первый бросок (consume).
 */
function pendulumBonus(actor, reroll, carry) {
  return reroll ? Number(carry?.pendulum) || 0 : Math.max(0, pendulumLegacyBonus(actor));
}
const consumePendulum = async (actor, bonus, reroll) => {
  if (bonus && !reroll) await actor.unsetFlag?.("warhammer-dbc", LEGACY_PENDULUM_FLAG);
};

// Контратака (стр. 12, Талант Counter Attack) — «раз в Раунд» ключ учёта,
// тот же примитив, что у Локуса Сокрушения (constants/capabilities.mjs).
export const COUNTER_ATTACK_CAPABILITY = "technique.counterAttack";

// Сжатие (мутация Compression) — capabilityKey уже зарегистрирован
// constants/capabilities.mjs; здесь читается через hasRuleFlag, как и
// COUNTER_ATTACK_CAPABILITY выше.
export const COMPRESSION_CAPABILITY = "mutation.compression";

// Уклонение/Парирование — Реакция (стр. 12): вне активного Encounter
// spendReaction ничего не считает и всегда отдаёт true, поэтому вне боя
// кнопки продолжают работать как раньше, без ограничений.
/** Командование («Прикрытие») — ленивый импорт: command-state тянет источники правил. */
/**
 * Реакция на Избегание: своя → Прикрытие отряда → обход по «Строгости правил» (его спрашивает сам spendReaction).
 * Законное Прикрытие пробуется раньше, чем вопрос «вопреки правилу» (ревью 27.12, п. 4 фидбека).
 */
async function payDefenseReaction(actor, opts, coverOpts) {
  if (canSpendReaction(actor, opts)) return spendReaction(actor, opts);
  if (await borrowCoverReaction(actor, coverOpts)) return true;
  return spendReaction(actor, opts);
}

async function borrowCoverReaction(actor, opts = {}) {
  try { return await (await import("./command-state.mjs")).borrowCoverReaction(actor, opts); }
  catch (e) { console.warn("Warhammer DBC | Прикрытие:", e); return null; }
}
async function coverParrySteps(actor) {
  try { return (await import("./command-state.mjs")).coverParrySizeSteps(actor); }
  catch { return 0; }
}

export async function _noReactionCard(actor, label) {
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("sword")}${label} — ${esc(actor.name)}</div>
        <div class="roll-outcome">
          <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Нет доступных Реакций в этом Ходу.</span>
        </div>
      </div>`
  }, rollMode));
}

/**
 * Порог Уклонения и всё, из чего он сложился, — ОДИН расчёт на всех, кто
 * Уклоняется (wdbc-6wzt). Ровно та же причина, по которой рядом живёт
 * parryProfile: у Уклонения появился второй вызывающий — Шагоход
 * (combat/walker.mjs, книжный п.5 «Уклонение со штрафом −Размер×10,
 * комбинированное с Operate−10»), и копия этого стека модификаторов означала
 * бы второе место, где живут Усталость, Клонирующее Поле и записи реестра
 * правил.
 *
 * Реакцию НЕ тратит и карточек не пишет: это делает вызывающий.
 *
 * @param {object} actor
 * @param {number} extraMod модификатор приёма/ситуации
 */
export function dodgeProfile(actor, extraMod = 0, { clairvoyance = null } = {}) {
  // Логис Ясновидение: вместо A+Навык — Logic(I)+10×ЛД, все прочие поправки Уклонения на месте.
  const agTotal    = clairvoyance ? Number(clairvoyance.total) || 0 : (actor.system.characteristics.ag?.total ?? 0);
  const dodgeSkill = actor.system.skills?.dodge;
  const rankBonus  = clairvoyance ? 0 : (SKILL_RANKS[dodgeSkill?.rank ?? "untrained"]?.bonus ?? -20);
  const stance     = actor.system.meleeStance || "standard";
  const stBonus    = MELEE_STANCES[stance]?.dodgeBonus ?? 0;
  // Клонирующее Поле: голограммы срывают прицел — бонус носителю на физическое
  // избегание. Сила зависит от редкости поля (Poor.Q режет её вдвое).
  const cloneBonus = actor.system.cloneField?.bonus ?? 0;
  // Все модификаторы, которые система знает про этот тест, — одним сбором
  // (wdbc-ct65.1). Раньше здесь по одному дописывались Усталость, выключенная
  // силовая броня, Перевес инвентаря и Повален, а всё остальное, что книга
  // даёт Уклонению (Черты, Таланты, Происхождения, записи Конструктора),
  // сюда не доезжало вовсе: путь этой кнопки шёл мимо реестра правил.
  const allMods   = collectTestMods(actor, { kind: "skill", skill: "dodge", char: "ag" });
  // Общая Защита (rules/body-control.mjs): неконтролирующая душа — без Проявления и Даров.
  const ruleMods  = clairvoyance?.secondSoul ? withoutPossessionMods(allMods) : allMods;
  const threshold = agTotal + rankBonus + stBonus + extraMod + cloneBonus + ruleMods.total;

  const modParts = [];
  if (clairvoyance) modParts.push(clairvoyance.label);
  else if (rankBonus !== -20) modParts.push(`навык ${rankBonus >= 0 ? "+" : ""}${rankBonus}`);
  if (stBonus   !== 0)   modParts.push(`стойка ${stBonus >= 0 ? "+" : ""}${stBonus}`);
  if (extraMod  !== 0)   modParts.push(`приём ${extraMod >= 0 ? "+" : ""}${extraMod}`);
  if (cloneBonus !== 0)  modParts.push(`клон-поле +${cloneBonus}`);
  modParts.push(...ruleMods.parts);

  return { agTotal, rankBonus, stBonus, cloneBonus, ruleMods, threshold, modParts };
}

/**
 * Скоростная Внимательность (Талант Избегания, глава 3): «может совершать
 * Избегания после Бега, но получает штраф −5 за каждые полные P.b метров,
 * которые он пробежал». Бег закрывает Реакции (action-economy.mjs::
 * canSpendReaction); у носителя Избегания остаются, а дистанцию система не
 * меряет — спрашиваем у игрока (по умолчанию — полный Бег). Диалог ДО траты
 * Реакции: отмена ничего не стоит.
 * @returns {Promise<{value:number, part:string}|null>} null — игрок отказался
 */
async function _speedAwarenessMod(actor) {
  if (!actor.getFlag?.("warhammer-dbc", "running") || !hasDodgeTalent(actor, "speedAwareness")) {
    return { value: 0, part: "" };
  }
  const pb = Number(actor.system?.characteristics?.per?.bonus) || 0;
  const fullRun = Number(actor.system?.movement?.sprintRun || actor.system?.movement?.run) || 0;
  // Сколько пробежал на самом деле, мерит система (wdbc-l2urs, путь токена за
  // Бег — combat/path-limit.mjs); не мерила (токен не двигали мышью) — полный Бег.
  const measured = Number(actor.getFlag?.("warhammer-dbc", RAN_METERS_FLAG)) || 0;
  // Вниз: штраф идёт за ПОЛНЫЕ P.b м, а floor(floor(x)/n) = floor(x/n) — дробная
  // диагональ (7,5 м при P.b 4) не должна округлиться в лишние −5.
  const suggested = measured > 0 ? Math.floor(measured) : fullRun;
  const meters = await foundry.applications.api.DialogV2.wait({
    window: { title: `Скоростная Внимательность — ${actor.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 340 },
    content: `<div class="wh-skill-roll-form"><div class="roll-dlg-row"><label>Сколько метров пробежал (штраф −5 за каждые полные ${pb} м)${measured > 0 ? ", измерено по токену" : ""}:</label>
      <input type="number" name="meters" value="${suggested}" min="0" step="1"></div></div>`,
    buttons: [
      { action: "go", label: "Избегать", default: true,
        callback: (event, button) => Math.max(0, parseInt(button.form.querySelector('[name="meters"]')?.value) || 0) },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (meters == null) return null;
  const value = speedAwarenessPenalty(meters, pb);
  return { value, part: `Скоростная Внимательность: бежал ${meters} м → ${value}` };
}

const SLIP_AWAY_FLAG = "dodge.core.slipAway";

/**
 * Ускользнуть (Талант Избегания, глава 3): «раз в Раунд при тесте Уклонения от
 * атаки Захватом … либо получить бонус +30 на этот тест (нужно решить до
 * броска), либо перебросить его (можно решить после броска)». +30 выбирается в
 * окне ДО броска; переброс — кнопкой на карточке ПРОВАЛЕННОГО Уклонения
 * (slipRerollSectionHtml, обработчик hooks.mjs .wh-slip-reroll-btn), без второй
 * траты Реакции. Выбрав «Без Таланта», Талант остаётся доступен для переброса.
 * @returns {Promise<"none"|"bonus"|null>} null — отмена
 */
async function _slipAwayChoice(actor) {
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Ускользнуть — ${actor.name}` },
    classes: ["wh-roll-dialog-window"],
    position: { width: 340 },
    content: `<div class="wh-skill-roll-form"><div class="atk-range-info" style="font-size:0.85em;">
      Уклонение от Захвата. Ускользнуть — раз в Раунд: +30 на этот тест (решать до броска) или переброс после провала (кнопка на карточке — выберите «Без Таланта»).</div></div>`,
    buttons: [
      { action: "none",   label: "Без Таланта", default: true, callback: () => "none" },
      { action: "bonus",  label: "+30", callback: () => "bonus" },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  return choice ?? null;
}

/**
 * Кнопка «Ускользнуть: перебросить» на карточке проваленного Уклонения от Захвата.
 * Несёт все параметры исходного вызова: переброс повторяет тот же тест заново (новый
 * d100 остаётся, как у любого переброса) и Реакцию второй раз не берёт.
 */
function slipRerollSectionHtml(actor, p) {
  return `<div class="roll-defense-section">
    <button class="wh-slip-reroll-btn" type="button" data-actor-uuid="${esc(actor.uuid)}"
      data-extra-mod="${p.extraMod}" data-force-reroll="${esc(p.forcedReroll)}" data-hits-count="${p.hitsCount}"
      data-attacker-uuid="${esc(p.attackerUuid)}" data-melee="${p.isMelee ? 1 : 0}" data-burst="${p.burst ? 1 : 0}"
      data-attacker-is-horde="${p.attackerIsHorde ? 1 : 0}" data-attack-id="${esc(p.attackId)}"
      data-item-uuid="${esc(p.itemUuid)}" data-evade-cost="${p.evadeCost}" data-round="${game.combat?.round ?? ""}"
      title="Ускользнуть: раз в Раунд перебросить тест Уклонения от Захвата после броска. Реакция второй раз не тратится.">
      ${rollIcon("run")}Ускользнуть: перебросить Уклонение (раз в Раунд)
    </button>
  </div>`;
}

/** Балансовая копия укуса для Кусаки: «как если бы у неё был Баланс 0». */
function biteAsBalanceZero(bite) {
  const system = Object.assign(Object.create(bite.system ?? {}), { balance: 0 });
  return Object.create(bite, { system: { value: system } });
}

// wdbc-8zi (п.6): Уклонение/Парирование/Вираж/Уклонение верхом расходились
// порядком одних и тех же позиционных hitsCount/attackerUuid — перестановка
// двух вызовов молча меняла смысл (не давая ошибки типов), что уже путало
// правку одного места без остальных. Объект опций делает порядок неважным.
/** Почему Уклониться нельзя вовсе (те же запреты, что в _performDodge); "" — можно. */
export function dodgeRefusal(actor) {
  if ((Number(actor.system.conditions?.lostLegsCount) || 0) > 0) return "нет ног";
  if (uselessCount(actor.system, "leg") > 0) return "нога бесполезна";
  const grapple = grappleDodgeBlockReason(actor);
  if (grapple) return grapple;
  const lock = avoidanceVerdict(actor, "dodge");
  if (lock.blocked) return lock.reason;
  const term = terminatorDodgeVerdict(actor);
  return term.blocked ? term.reason : "";
}

export async function _performDodge(actor, {
  extraMod = 0, forcedReroll = "", hitsCount = 1, attackerUuid = "",
  isMelee = false, burst = false, attackerIsHorde = false, attackId = "", itemUuid = "", grappleAttack = false,
  // Карточка атаки (id сообщения): урон по ней уже нанесён — после удачной защиты МИ получает откат (8А, 26.12).
  attackMessageId = "",
  // Огневая Клеть (Талант Стрелка): каждое снятое попадание стоит evadeCost Успехов Уклонения (по умолчанию 1)
  evadeCost = 1,
  // Ускользнуть (переброс после провала): это повтор того же Уклонения от Захвата — Реакция второй раз не тратится
  slipReroll = false,
  // Переброс проваленного Уклонения Чертой/Талантом или за Очко (rules/defence-reroll.mjs,
  // combat/defence-reroll.mjs): { label } — повтор того же теста без Реакции и без окон;
  // carry — ответы, данные в окнах до первого броска (Скоростная Внимательность).
  reroll = null, carry = null,
  // Логис Ясновидение (combat/logis-phase2.mjs): { total, label } — тест Logic(I)+10×ЛД вместо A.
  clairvoyance = null
} = {}) {
  // Потеря ног (стр. 30-31, wdbc-r5o7.5): «нельзя Уклоняться» — хватает одной
  // потерянной ноги (книга не требует «обеих», в отличие от полной
  // неподвижности при потере ОБЕИХ ног, см. rules/character.mjs). Реакция не
  // тратится — Уклонение физически недоступно, а не просто провалено.
  if ((Number(actor.system.conditions?.lostLegsCount) || 0) > 0)
    return _noReactionCard(actor, "Уклонение (нет ног)");
  // Бесполезная нога (wdbc-x1nz.2.99) — пока не вылечена, как потерянная.
  if (uselessCount(actor.system, "leg") > 0)
    return _noReactionCard(actor, "Уклонение (нога бесполезна)");
  // Борьба (стр. 12, wdbc-x1nz.2.74): Цель не Уклоняется вовсе, держащий — лишь
  // тяжелее и не меньше цели. Реакция не тратится — как и без ног выше.
  const grappleNoDodge = grappleDodgeBlockReason(actor);
  if (grappleNoDodge) return _bladeShieldRefusal(actor, grappleNoDodge, "Уклонение");
  // Полная Атака (core, «Полная Атака»): до начала своего следующего Хода нельзя
  // совершать Физические Избегания. Реакция не тратится. В Ногу с Моментом
  // (Разбойник) разрешает Уклонение (не Парирование) со штрафом −10 после Полной
  // Атаки кулаками/ножами — штраф ложится в порог ниже.
  const fullAtkLock = avoidanceVerdict(actor, "dodge");
  if (fullAtkLock.blocked) return _bladeShieldRefusal(actor, fullAtkLock.reason, "Уклонение");
  // Терминаторская броня (стр. 235): «Не позволяет … Уклоняться» — Реакция не
  // тратится; Изящный Гигант разрешает со штрафом −10 (rules/terminator-armour.mjs).
  const termDodge = terminatorDodgeVerdict(actor);
  if (termDodge.blocked) return _bladeShieldRefusal(actor, termDodge.reason, "Уклонение");
  // Скоростная Внимательность: после Бега — спросить дистанцию (до траты Реакции).
  // Переброс не спрашивает второй раз: дистанция та же, что у первого броска.
  const speedAw = reroll ? (carry?.speedAw ?? { value: 0, part: "" }) : await _speedAwarenessMod(actor);
  if (speedAw === null) return;
  // Ускользнуть: Уклонение от атаки Захватом, раз в Раунд (+30 или переброс).
  let slip = "none";
  if (slipReroll) {
    // Переброс после провала: Талант должен быть доступен ещё раз и на этот раз тратится (раз в Раунд).
    if (!(grappleAttack && hasDodgeTalent(actor, "slipAway") && isThrottleReady(actor, SLIP_AWAY_FLAG, "round"))) {
      return ui.notifications.warn("⚠️ Ускользнуть в этом Раунде уже использовано (или нет Таланта).");
    }
    await markThrottleUsed(actor, SLIP_AWAY_FLAG, "round");
  } else if (!reroll && grappleAttack && hasDodgeTalent(actor, "slipAway") && isThrottleReady(actor, SLIP_AWAY_FLAG, "round")) {
    slip = await _slipAwayChoice(actor);
    if (slip === null) return;
  }
  // «Прикрытие» (Детальная Команда): нет своей Реакции — одолжить у соратника
  // в 3 м; у стаи Йигори (Сознание Стаи) — у члена стаи и без «Прикрытия».
  // Переброс Ускользнуть (slipReroll) — тот же тест, Реакция уже потрачена первым броском.
  // Доктрина Сераф (стр. 374): раз в Раунд за 1⚡ — Уклонение без Реакции.
  let seraphFree = false;
  if (!slipReroll && !reroll && seraphFreeDodgeReady(actor) && isThrottleReady(actor, SERAPH_DODGE_FLAG, "round")) {
    seraphFree = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Доктрина Сераф" },
      content: "<p>Уклониться без Реакции за 1⚡ (раз в Раунд)?</p>", rejectClose: false
    }).catch(() => false);
    if (seraphFree) {
      await actor.update({ "system.energy.value": (Number(actor.system?.energy?.value) || 0) - 1 });
      await markThrottleUsed(actor, SERAPH_DODGE_FLAG, "round");
    }
  }
  const attackerActor = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  // Общая Защита (Одержимый, core стр. 130): доп. Реакция второй души — её A и Уклонение (combat/body-control.mjs).
  let sharedSoul = null;
  if (!slipReroll && !reroll && !seraphFree && !clairvoyance) {
    sharedSoul = await chooseSharedDefense(actor, "dodge", { attackId, against: attackerActor });
    if (sharedSoul === false) return;
    if (sharedSoul) clairvoyance = sharedSoul;
  }
  if (sharedSoul) await spendSharedDefense(actor, attackId);
  else if (!slipReroll && !reroll && !seraphFree
      && !(await payDefenseReaction(actor, { forDefense: true, attackId, against: attackerActor }, { dodge: true }))) return _noReactionCard(actor, "Уклонение");
  if (slip !== "none") await markThrottleUsed(actor, SLIP_AWAY_FLAG, "round");
  // Переброс после провала ещё возможен (Талант есть, в этом Раунде не использован, +30 не брали).
  const slipRerollAvailable = !slipReroll && !reroll && slip === "none" && grappleAttack && hasDodgeTalent(actor, "slipAway")
    && isThrottleReady(actor, SLIP_AWAY_FLAG, "round");
  const pendulum = pendulumBonus(actor, reroll, carry);
  await consumePendulum(actor, pendulum, reroll);
  const { agTotal, threshold: dodgeThreshold, rankBonus: dodgeRank, modParts } = dodgeProfile(actor, extraMod + speedAw.value + pendulum + (slip === "bonus" ? 30 : 0) + fullAtkLock.penalty + termDodge.penalty, { clairvoyance });
  if (pendulum) modParts.push(`Маятник (Наследие) +${pendulum}`);
  // Полёт (стр. 30, core-12-m п.11.1): Уклонение на любой высоте — Комбинированное с Operate (Aeronautica)(A).
  const flightCombo = clairvoyance ? null : flightCombinedDodge(actor, { threshold: dodgeThreshold, rankBonus: dodgeRank });
  if (flightCombo) modParts.push(`В полёте: Комбинированный с Operate (Aeronautica) (${flightCombo.aero})`);
  const baseThreshold = flightCombo ? flightCombo.threshold : dodgeThreshold;
  if (speedAw.part) modParts.push(speedAw.part);
  if (termDodge.note) modParts.push(termDodge.note);
  if (fullAtkLock.note) modParts.push(fullAtkLock.note);
  if (slip === "bonus") modParts.push("Ускользнуть +30");
  if (slipReroll) modParts.push("Ускользнуть: переброс провала");
  if (reroll) modParts.push(`Переброс: ${esc(reroll.label || "")}`);
  // Фантомные Копии (Wrapped in Chaos "2-3", wdbc-1rno): штраф Уклонению
  // ЧУЖОЙ рукопашной атаки — направленный модификатор атакующий→защитник,
  // резолвится тем же путём, что Разница Размеров у Парирования ниже
  // (attackerUuid → attackerActor выше, до траты Реакции; неизвестный/пустой
  // attackerUuid — штрафа нет, тот же честный дефолт, что и там).
  const wicDodgePenalty = phantomCopiesDodgePenalty(attackerActor, isMelee);
  // Чарующее Присутствие (Слаанеш): −10 на Избегания против атак демона.
  const alluringPenalty = alluringPresencePenalty(attackerActor);
  // Бестиарий, Провидец Войны (rules/duelist-evasion.mjs) — по атакующему.
  // Логис: Рутина тратится первым броском — переброс берёт её бонус из carry; Пророчество — против физических действий.
  const logisRoutine = reroll ? (Number(carry?.logisRoutine) || 0) : logisRoutineBonus(actor, attackerActor?.uuid);
  const attackItem = itemUuid ? await fromUuid(itemUuid).catch(() => null) : null;
  const duelDodge = duelistEvasionMod(actor, attackerActor, { kind: "dodge", isMelee, combatId: game.combat?.started ? game.combat.id : "",
    physical: !["psychicPower", "techPower"].includes(attackItem?.type), logisRoutine });
  modParts.push(...duelDodge.parts);
  const preGazeThreshold = baseThreshold + wicDodgePenalty + alluringPenalty + duelDodge.mod;
  if (wicDodgePenalty !== 0) modParts.push(`Фантомные Копии атакующего ${wicDodgePenalty}`);
  if (alluringPenalty !== 0) modParts.push(`Чарующее Присутствие атакующего ${alluringPenalty}`);
  // Взор Неизбежности (стр. …, wdbc-1rno.3): защищающийся видит глаза
  // атакующего-носителя Дара — Комбинированный Порог с W−10, провал снимает
  // все Реакции (после самого броска ниже).
  const gazeActive = _gazeOfInevitabilityActive(actor, attackerActor);
  const threshold = gazeActive ? _combineWithGazeThreshold(actor, preGazeThreshold, modParts) : preGazeThreshold;

  // Навязанный переброс (Локус Кровопролития: «заставить цель перебросить тест
  // Избегания»). Режим приходит с кнопки карточки: цель обязана оставить
  // ХУДШИЙ из двух — то есть больший на d100. Танец Среди Огня и Один Против
  // Сотни (wdbc-u0by) — собственное Преимущество защищающегося (против
  // Очереди / против атаки Орды), тот же приём (roll×2 + pickReroll), но mode
  // "keepBest" — forcedReroll, если задан, приоритетнее (внешнее навязывание
  // сильнее своего Преимущества).
  const dancerAdvantage = danceOfFireAdvantage(actor, burst);
  const hordeAdvantage  = oneAgainstAHundredAdvantage(actor, attackerIsHorde);
  // Перебежка (стр. 30, wdbc-x1nz.2.38): переброс Избегания до конца Раунда —
  // тот же приём keepBest, что у соседей выше.
  const duckAdvantage   = duckAndCoverAdvantage(actor);
  const selfAdvantage   = dancerAdvantage || hordeAdvantage || duckAdvantage;
  // Борец (стр. 62): «Противники, пытающиеся Уклониться от его Захвата, должны
  // перебрасывать успешные броски на Уклонение» — режим "rerollSuccess": успешный
  // бросок перебрасывается, и ВТОРОЙ результат остаётся (даже если он лучше);
  // проваленный остаётся как есть. Это не «худший из двух» Локуса Кровопролития:
  // там оба кубика бросают сразу, здесь второй — только после успеха.
  // Веретено в Огне (rules/psy-fields.mjs): то же правило против атак E(Fl).
  const loom = !forcedReroll && loomRerolls(actor)
    && (await fromUuid(itemUuid || "").catch(() => null))?.system?.damageSubtype === "flame";
  const rerollSuccess = forcedReroll === "rerollSuccess" || loom;
  const rolled = [];
  // «Обратить бросок» с карточки защиты (Ветеран Долгой Войны): не новый
  // кубик, а тот же бросок с переставленными цифрами — combat/defence-reroll.mjs.
  if (reroll?.forcedRv) rolled.push(await new Roll(String(reroll.forcedRv)).evaluate());
  else for (let i = 0; i < ((forcedReroll && !rerollSuccess) || selfAdvantage ? 2 : 1); i++) rolled.push(await new Roll("1d100").evaluate());
  let picked = pickReroll(rolled.map(r => r.total), (!rerollSuccess && forcedReroll) || "keepBest");
  let wrestlerRerolled = false;
  if (rerollSuccess && testOutcome(picked.value, threshold).success) {
    wrestlerRerolled = true;
    rolled.push(await new Roll("1d100").evaluate());
    picked = { value: rolled.at(-1).total, index: rolled.length - 1, dropped: rolled.slice(0, -1).map(r => r.total) };
  }
  const roll   = rolled[picked.index];
  const rv     = picked.value;
  // Формула степени успеха/провала — module/rules/roll-outcome.mjs (wdbc-5dvx,
  // раньше дублировалась вручную здесь же).
  const { success: passed, deg: rolledDeg, label: fateLabel } = avoidOutcome(actor, rv, threshold);
  if (fateLabel) modParts.push(fateLabel);
  // Бой Один На Один (Палач, combat/single-combat.mjs) и Искусный (Ренегат,
  // rules/adroit.mjs): +1 Успех к успешному Уклонению (A) каждый.
  const deg = rolledDeg + singleCombatBonus(actor, { success: passed, charKey: "ag" })
    + adroitDegreeBonus(actor, "ag", passed);
  // Взор Неизбежности: «проваливают ЭТОТ тест [Комбинированный] — теряют
  // все свои Реакции» — тот же бросок выше уже решил и Уклонение, и это.
  if (gazeActive && !passed) await _applyGazeOfInevitabilityFailure(actor);

  // Стр. 12: при Успехе персонаж уклоняется от атаки и попадание становится
  // промахом — сравнивать степени успеха со степенью атакующего не нужно (это
  // не встречная проверка). Очередь/Быстрая/Молниеносная Атака дают больше
  // одного попадания за атаку — тогда Успех снимает их по одному за каждую
  // степень, не больше их числа («Избегание множественных попаданий», стр. 12).
  const cost = Math.max(1, Number(evadeCost) || 1);
  const { total: totalHits, negated, remaining } = negatedHits(passed, Math.floor(deg / cost), hitsCount);
  // Излишек Успехов сверх того, что нужно было ЭТОЙ атаке — банкуется на
  // попадания ДРУГИХ атак того же противника в этом Ходу (стр. 12, «...после
  // успешного Избегания одной его атаки у персонажа остались не потраченные
  // Успехи...», module/combat/evasion-pool.mjs). Молча ничего не делает вне
  // боя или без attackerUuid (кнопки контратаки/старые вызовы его не несут).
  // При удвоенной цене (Огневая Клеть) снятое попадание стоит cost Успехов.
  const leftover = passed ? deg - negated * cost : 0;
  // Момент Гладиатора: успешное Избегание — +1 очко.
  const momentumBefore = momentumOf(actor);
  if (passed) await momentumOnEvade(actor);
  const momentumGained = momentumOf(actor) > momentumBefore;
  // Флак (rules/flak.mjs): уклонившийся от атаки — попадание по нему уже не «прямое».
  if (passed && negated > 0 && attackId && typeof actor.setFlag === "function") {
    const { EVADED_FLAG, evadedAfter } = await import("../rules/flak.mjs");
    await actor.setFlag("warhammer-dbc", EVADED_FLAG, evadedAfter(actor.getFlag?.("warhammer-dbc", EVADED_FLAG), attackId));
  }
  const banked = leftover > 0 && await addEvasionSurplus(actor, attackerUuid, leftover, extraMod);

  if (picked.dropped.length) {
    const advLabel = dancerAdvantage ? "Танец Среди Огня" : hordeAdvantage ? "Один Против Сотни" : "Перебежка";
    modParts.push(wrestlerRerolled
      ? `${loom ? "Веретено в Огне" : "Борец"}: успешный бросок переброшен, прежний ${picked.dropped.join(", ")}`
      : (forcedReroll && !rerollSuccess)
      ? `навязанный переброс, отброшено ${picked.dropped.join(", ")}`
      : `${advLabel}: Преимущество, отброшено ${picked.dropped.join(", ")}`);
  }

  let outcomeHtml;
  if (!passed) {
    outcomeHtml = `<span class="roll-failure">Уклонение провалено — ${deg} ${_degWord(deg)}. ${
      totalHits > 1 ? `Все ${totalHits} ${_hitWord(totalHits)} проходят.` : "Получает попадание."}${
      gazeActive ? " Взор Неизбежности: все Реакции потеряны." : ""}</span>`;
  } else if (remaining === 0) {
    outcomeHtml = `<span class="roll-success">Уклонение успешно — ${deg} ${_degWord(deg)}${
      totalHits > 1 ? `, снимает все ${totalHits} ${_hitWord(totalHits)}` : ""}! Атака промахивается.</span>`;
  } else {
    outcomeHtml = `<span class="roll-failure">${rollIcon("warn","#ffb84d")}Уклонение успешно — ${deg} ${_degWord(deg)}, снимает ${negated} из ${totalHits} ${_hitWord(totalHits)}. ${remaining} ${_hitWord(remaining)} всё ещё проходит.</span>`;
  }
  const leftoverNote = banked
    ? `<div class="roll-defense-note">Остаётся ${leftover} ${_leftoverSuccessPhrase(leftover)} — можно потратить на попадания других атак этого противника в этом Ходу (2 Усп./попадание).</div>`
    : "";

  // Отскок (стр. 12, wdbc-9wvm): вместо нивеляции — только от СТРЕЛКОВОЙ
  // атаки (isMelee=false) и только при успешном Уклонении. Рукопашный
  // Отскок = Вольт (п.6 правила) — отдельная точка входа, не эта кнопка
  // (см. заголовок module/combat/recoil.mjs).
  const recoilSection = (passed && !isMelee) ? recoilButtonHtml(actor) : "";
  // Снаряд летит дальше (стр. 12, wdbc-x1nz.2.39): только у дистанционной
  // атаки с известным оружием (itemUuid) — рукопашный удар «лететь дальше» не
  // может, а кнопки контратаки/старые вызовы itemUuid не несут (тот же честный
  // дефолт, что у attackerUuid выше).
  const overpenSection = (passed && !isMelee) ? overpenetrationButtonHtml(itemUuid) : "";
  // Ошеломляющее, Оружие Наследия, стрелковая ветка (wdbc-1rno.35, стр.
  // 427): «Если цель Уклонилась» — кнопка на карточке этого самого
  // Уклонения, только для стрелкового оружия с этой Мутацией (сам гейт —
  // внутри stunningLegacyButtonHtml, ей нужен резолвленный предмет, не UUID).
  const stunningItem = (passed && !isMelee && itemUuid) ? await fromUuid(itemUuid).catch(() => null) : null;
  const stunningSection = stunningItem ? stunningLegacyButtonHtml(stunningItem, actor.uuid) : "";

    await postTestCard(actor, {
    icon: rollIcon("run"), title: `Уклонение — ${esc(actor.name)}`, actorUuid: actor.uuid,
    threshold: rollStatLine({ label: clairvoyance ? (clairvoyance.stat || "Logic(I)") : "Ag", base: agTotal, parts: modParts, threshold, rv }),
    outcome: outcomeHtml,
    sections: [leftoverNote, recoilSection, overpenSection, stunningSection,
      ...duelistEvasionNotes(actor, { kind: "dodge", passed, deg, isMelee }).map(t => `<div class="roll-defense-note">${t}</div>`),
      // Ускользнуть: провал Уклонения от Захвата можно перебросить кнопкой (раз в Раунд, без второй Реакции).
      (!passed && slipRerollAvailable)
        ? slipRerollSectionHtml(actor, { extraMod, forcedReroll, hitsCount, attackerUuid, isMelee, burst, attackerIsHorde, attackId, itemUuid, evadeCost })
        : "",
      // Перебросы Черт и Талантов (rules/defence-reroll.mjs): окна броска у защиты нет, поэтому — кнопкой после провала.
      defenceRerollSectionHtml(defenceRerollsFor(actor, "dodge", {
        attackerActor, isMelee, passed, rerolled: !!(reroll || slipReroll) }), "dodge")]
  }, { rolls: [roll], flags: defenceTestFlags(actor, "dodge", {
    extraMod, forcedReroll, hitsCount, attackerUuid, isMelee, burst, attackerIsHorde, attackId, itemUuid, grappleAttack, evadeCost,
    attackMessageId, ...(clairvoyance ? { clairvoyance } : {})
  }, { speedAw, logisRoutine, pendulum }, { passed, rerolled: !!(reroll || slipReroll),
    undo: passed ? { momentum: momentumGained, evaded: negated > 0 ? attackId || "" : "", banked: banked ? leftover : 0 } : null }) });
  await offerUndoAfterDefence(actor, attackMessageId, negated, totalHits);
}

/** Защита сняла попадания карточки, по которой урон уже нанесён — МИ карточка отката (combat/damage-undo.mjs). */
async function offerUndoAfterDefence(actor, attackMessageId, negated, total) {
  if (!attackMessageId || !(negated > 0)) return;
  try {
    const { postDefenceDamageUndoOffer } = await import("./damage-undo.mjs");
    await postDefenceDamageUndoOffer(actor, attackMessageId, { negated, total });
  } catch (e) { console.warn("Warhammer DBC | Защита: карточка отката урона не создана:", e); }
}

/**
 * Флаги карточки защиты: параметры вызова и ответы окон — чтобы переброс
 * (кнопкой Черты/Таланта или за Очко из меню карточки) повторил ТОТ ЖЕ тест.
 */
function defenceTestFlags(actor, kind, opts, carry, { passed, rerolled, undo = null }) {
  return { "warhammer-dbc": { [DEFENCE_TEST_FLAG]: {
    kind, actorUuid: actor?.uuid ?? "", opts, carry, passed: !!passed, rerolled: !!rerolled, ...(undo ? { undo } : {}),
    round: globalThis.game?.combat?.round ?? null, combatId: globalThis.game?.combat?.id ?? null
  } } };
}

// Распыление/Spray (wdbc-p06s, свойство оружия «Дальнобойное», стр. 166-170):
// «Атака по каплевидному шаблону; попадает автоматически по всем на пути,
// цель отменяет попадание броском A+0 (без Реакции), при успехе — Отскок как
// при Уклонении, если её база полностью накрыта». Это НЕ Уклонение — другой
// Навык (Acrobatics, не Dodge), не тратит Реакцию (spendReaction здесь
// сознательно не зовётся) и не встречный тест. Геометрию накрытия Базы
// шаблоном код не отслеживает (тот же honest-compromise, что у blastRecoilNote
// в attack-card.mjs) — Отскок предлагается кнопкой на любом успехе, без гейта
// кодом; читающий карточку сам решает по столу, обязателен ли он здесь.
// Sprayer / Распылитель (3-8318, стр. 108): стрелок с Талантом даёт целям
// шаблона Spray −20 на ЭТОТ тест; полноценное Уклонение Талант не трогает
// (книга: «Это не влияет на полноценные тесты Избегания»), поэтому штраф живёт
// только здесь, а не в _performDodge. Читается у АТАКУЮЩЕГО (attacker), а не у
// цели; без attacker (старая кнопка без uuid в чате) штрафа нет.
export const SPRAYER_CAPABILITY = "flamer.core.sprayer";
export const SPRAYER_CANCEL_PENALTY = -20;

/** Отношение токена защищающегося к токену стрелка ("ally"|"enemy"|"neutral") или null, если токен не найден. */
export function _tokenRelationshipOf(attacker, defender) {
  const a = attacker?.getActiveTokens?.()?.[0]?.document;
  const d = defender?.getActiveTokens?.()?.[0]?.document;
  return (a && d) ? tokenRelationship(a.disposition, d.disposition) : null;
}

// Спаренное + Спрей (книга): при удвоении расхода боеприпасов цели получают −20 на тест A+0
// для отмены попадания, а на 3+ Провала — 2 попадания (Уклоняться от них — как обычно).
export const TWIN_SPRAY_CANCEL_PENALTY = -20;
export const TWIN_SPRAY_DOUBLE_HIT_FAILS = 3;

export async function _performSprayCancel(actor, { attacker = null, doubled = false, bonus = 0, bonusLabel = "", title = "" } = {}) {
  // Ярость: «не может совершать Избегания» — отмена попадания Акробатикой тоже Избегание.
  if (await rageAvoidanceRefusal(actor, "evade", "Отмена попадания (Spray)")) return false;
  const agTotal  = actor.system.characteristics.ag?.total ?? 0;
  const acroSkill = actor.system.skills?.acrobatics;
  const rankBonus = SKILL_RANKS[acroSkill?.rank ?? "untrained"]?.bonus ?? -20;
  const cloneBonus = actor.system.cloneField?.bonus ?? 0;
  // Тест идёт Акробатикой, а не Уклонением, и Реакцию не тратит — поэтому
  // штраф выключенной брони берётся обычный физический (−10 характеристике),
  // а не реакционный −40: REACTION_SKILLS знает только Dodge/Parry, а ключ
  // навыка здесь другой. Ветвить это руками не нужно, сбор различает сам.
  const ruleMods  = collectTestMods(actor, { kind: "skill", skill: "acrobatics", char: "ag" });
  const sprayerMod = (attacker && hasTalentCapability(attacker, SPRAYER_CAPABILITY)) ? SPRAYER_CANCEL_PENALTY : 0;
  // Дружественный Огонь (rules/flamer-talents.mjs): +30 всем, кто не враг стрелка по расположению токенов.
  const friendlyMod = attacker ? friendlyFireBonus(attacker, { relationship: _tokenRelationshipOf(attacker, actor) }) : 0;
  const doubledMod = doubled ? TWIN_SPRAY_CANCEL_PENALTY : 0;
  const threshold = agTotal + rankBonus + cloneBonus + ruleMods.total + sprayerMod + friendlyMod + doubledMod + bonus;

  const roll = await new Roll("1d100").evaluate();
  const rv     = roll.total;
  const { success: passed, deg } = testOutcome(rv, threshold);

  const modParts = [];
  if (rankBonus !== -20) modParts.push(`навык ${rankBonus >= 0 ? "+" : ""}${rankBonus}`);
  if (cloneBonus !== 0)  modParts.push(`клон-поле +${cloneBonus}`);
  modParts.push(...ruleMods.parts);
  if (sprayerMod) modParts.push(`Sprayer / Распылитель ${SPRAYER_CANCEL_PENALTY}`);
  if (friendlyMod) modParts.push(`Friendly Fire / Дружественный Огонь +${friendlyMod}`);
  if (doubledMod) modParts.push(`Спаренное: удвоенный расход ${TWIN_SPRAY_CANCEL_PENALTY}`);
  if (bonus) modParts.push(`${bonusLabel || "ситуация"} ${bonus > 0 ? "+" : ""}${bonus}`);
  const doubleHitNote = (doubled && !passed && deg >= TWIN_SPRAY_DOUBLE_HIT_FAILS)
    ? ` <b>Спаренное: ${TWIN_SPRAY_DOUBLE_HIT_FAILS}+ Провала — цель получает 2 попадания</b> (от них можно Уклоняться как обычно).` : "";

  const outcomeHtml = passed
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}! Попадание отменено (если шаблон не накрывает Базу целиком — иначе годится только Отскок ниже, стр. 12).</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Попадание проходит.${doubleHitNote}</span>`;

  const recoilSection = passed ? recoilButtonHtml(actor) : "";

  await postTestCard(actor, {
    icon: rollIcon("run"),
    title: `${title || "Тест на отмену (Распыление, Acrobatics A+0)"} — ${esc(actor.name)}`, actorUuid: actor.uuid,
    threshold: rollStatLine({ label: "Ag", base: agTotal, parts: modParts, threshold, rv }),
    outcome: outcomeHtml, sections: [recoilSection]
  }, { rolls: [roll] });
  return passed;
}

/**
 * Порог Парирования и всё, из чего он сложился, — ОДИН расчёт на два вызова
 * (wdbc-bwf9). Парирование обычной атаки и Парирование психосилы Талантом «Щит
 * Клинков» считаются по книге одинаково (тест WS+навык+баланс+свойства
 * оружия), различаются только тем, ЧТО отменяет успех. Раньше расчёт жил
 * внутри _performParry, и второму вызову пришлось бы завести его копию —
 * то есть второе место, где живут бонусы Дуэлянтского и Шага За Шагом.
 *
 * Реакцию НЕ тратит и карточек не пишет: это делает вызывающий, у которого
 * свой текст отказа.
 *
 * @param {object} actor
 * @param {number} extraMod        модификатор приёма/ситуации
 * @param {?object} [weaponOverride] чем парируем, если не «надетое рукопашное»
 * @param {object} [opts]
 * @param {boolean} [opts.useCrossblock=true] спрашивается ДО вызова (askCrossblock)
 *
 * Разница Размеров (стр. 12, module/rules/parry-size.mjs) сюда НЕ входит —
 * это условие, допускающее сам тест («требует Навык Parry, продвинутый на
 * +10/+20/+30»), а не штраф к его порогу. Гейт проверяет вызывающая сторона
 * (_performParry) ДО вызова parryProfile, ей нужен резолв атакующего актора
 * по attackerUuid, которого здесь нет.
 */
export function parryProfile(actor, extraMod = 0, weaponOverride = null, { useCrossblock = true, clairvoyance = null } = {}) {
  // Логис Ясновидение — см. dodgeProfile.
  const wsTotal    = clairvoyance ? Number(clairvoyance.total) || 0 : (actor.system.characteristics.ws?.total ?? 0);
  const parrySkill = actor.system.skills?.parry;
  const rankBonus  = clairvoyance ? 0 : (SKILL_RANKS[parrySkill?.rank ?? "untrained"]?.bonus ?? -20);

  // Интегральные атаки (кулак/пинок) надеты всегда — без фильтра они
  // перехватывали бы парирование у настоящего оружия (см. equipped-melee.mjs).
  const meleeWeapon = weaponOverride ?? equippedMeleeWeapon(actor);

  // Эффекты модификаций парирующего оружия (баланс, Защитное/Power Field и т.п.)
  const modFx      = getModEffects(actor, meleeWeapon);
  // Хват (стр. 39, wdbc-x1nz.2.45 + wdbc-x1nz.2.68): «Баланс оружия
  // принудительно ставится в это значение» (balSet) у Ближнего/Хвостового
  // Хвата, «Баланс −1» (balMod, ОТНОСИТЕЛЬНО system.balance) у Одноручного
  // как вторичного хвата двуручного оружия — раньше читался только на АТАКЕ
  // (selection.mjs), Парирование всегда брало «голый» system.balance, и
  // выбор Хвата в диалоге атаки не менял Порог Парирования тем же оружием.
  // currentMeleeGrip — тот же сохранённый hudGrip, что диалог атаки пишет по
  // роллу (module/rules/hands.mjs), с тем же фоллбэком на первый Хват
  // профиля; «вторичный» — этот хват отличается от первого в строке grips.
  // Фоллбэк «1р» на пустой sys.grips — ТОТ ЖЕ, что у currentMeleeGrip (а не
  // null): иначе у оружия без заполненного grips (пак ещё не бэкфиллен)
  // gripKeyNow="1р" (фоллбэк currentMeleeGrip) сравнивался бы с primary=null
  // и ложно считался вторичным хватом на любом обычном мече.
  const gripKeyNow  = meleeWeapon ? currentMeleeGrip(meleeWeapon) : null;
  const gripPrimary = meleeWeapon ? (parseGrips(meleeWeapon.system?.grips)[0] || "1р") : null;
  const gripFx      = gripKeyNow ? gripEffects(gripKeyNow, gripKeyNow !== gripPrimary, { spear: meleeWeapon?.system?.meleeCategory === "Копьё" }) : null;
  // Безоружный Мастер (стр. 62): кулаки с Балансом ниже 0 получают +1.
  const baseBalance = parseInt(meleeWeapon?.system.balance ?? 0) + (gripFx?.balMod || 0)
    + fistBalanceBonus(actor, meleeWeapon);
  // Могущество (Броненосец): двуручное в одной руке — Баланс −2.
  const potenceBal = meleeWeapon ? potenceBalance(actor, meleeWeapon, gripKeyNow, { freeHand: handsOccupied(actor).free >= 1 }) : null;
  // Подавитель Инерции (мод И-7): Баланс «поднят до» выбранного уровня.
  const balance    = legacyBalanceFloor(meleeWeapon, modBalance((gripFx?.balSet ?? potenceBal ?? baseBalance) + (modFx.balanceMod || 0), modFx));
  const balanceMod = BALANCE_PARRY_MOD[String(balance)];

  const stance    = actor.system.meleeStance || "standard";
  const stBonus   = MELEE_STANCES[stance]?.parryBonus ?? 0;

  // Свойства парирующего оружия (+ модификации): Защитное (+15), Силовое поле,
  // Дуэлянтское (+10 Парирование), Шаг За Шагом (+10 — Парирование само по
  // себе означает «в рукопашном бою», условие свойства выполнено безусловно)
  const parryProps    = resolveWeaponPropsList(withWitchsEdge(meleeWeapon, mergeWeaponPropEntries(meleeWeapon, modFx)));
  const pwp            = aggregateAuto(parryProps);
  const { defensive: defensiveBonus, dueling: duelingBonus, step: stepBonus, total: defBonus } =
    parryPropBonuses(pwp);
  // Тот же общий сбор, что у _performDodge (wdbc-ct65.1).
  const allMods  = collectTestMods(actor, { kind: "skill", skill: "parry", char: "ws" });
  const ruleMods = clairvoyance?.secondSoul ? withoutPossessionMods(allMods) : allMods;
  // Determination To Fight/Решительность Сражаться (wdbc-1rno): +30 при
  // отрицательных Ранах + прошлый раунд в Защитной Стойке.
  const dtfBonus = determinationToFightParryBonus(actor);

  // Крестовой Блок (стр. 62, wdbc-pb60): с двумя рукопашными Баланса не ниже 0
  // персонаж «суммирует бонусы на Парирование от свойств, Качества и
  // модификаций ОБОИХ оружий». Считается тем же расчётом, что и у первого
  // оружия — иначе второе место правды, и Защитное второй руки однажды
  // разошлось бы с Защитным первой.
  //
  // Баланс второго оружия сюда НЕ входит: балансом отвечает то оружие, которым
  // отбиваешь, и книга перечисляет именно свойства/Качество/модификации.
  // Парировать обоими — ВЫБОР игрока (wdbc-2hg): книга говорит «если он
  // парирует обоими», и цена этого выбора — Контратака с Ответным Ударом.
  // Пока бонус второго оружия суммировался сам, отказаться было нельзя: боец
  // с парой клинков терял Контратаку в каждом Парировании, не выбирая.
  const crossblock = useCrossblock ? crossblockPair(actor) : null;
  const crossWeapon = crossblock
    ? [crossblock.main, crossblock.off].find(w => w?.id !== meleeWeapon?.id)
    : null;
  // Свойства, Качество и модификации второго оружия — тем же расчётом, что у
  // первого (строки qualityMod/weaponModTest ниже), иначе Качество второй руки
  // терялось (Sahara core-2-cross-parry).
  const crossProps = crossWeapon ? weaponParryPropBonus(actor, crossWeapon) : 0;
  const crossQuality = crossWeapon ? (Number(qualityEffects(crossWeapon, ironGardenQuality(actor, crossWeapon)).auto?.testMod) || 0) : 0;
  const crossModTest = crossWeapon?.system?.weaponClass === "melee" ? (Number(getModEffects(actor, crossWeapon).attackMod) || 0) : 0;
  const crossBonus = crossProps + crossQuality + crossModTest;

  // Неосновная рука (rules/off-hand.mjs): −20, если парирующее оружие в неосновной руке.
  const offHand = offHandParryPenalty(actor, meleeWeapon, pwp);
  // Качество (05-00): Плохое −10, Хорошее +5, Лучшее +10 «ко всем тестам с этим
  // оружием» — Парирование тоже тест с ним; модификация Утяжелённое (−10 «на все
  // тесты использования») — единственная рукопашная с attackMod, идёт тем же путём.
  const qualityMod = meleeWeapon ? (Number(qualityEffects(meleeWeapon, ironGardenQuality(actor, meleeWeapon)).auto?.testMod) || 0) : 0;
  // + Дуэльная Рукоятка (И-9): Парирование подстроенному владельцу (modFx.parryMod).
  const weaponModTest = meleeWeapon?.system?.weaponClass === "melee" ? (Number(modFx.attackMod) || 0) + (Number(modFx.parryMod) || 0) : 0;
  const threshold = wsTotal + rankBonus + (balanceMod ?? 0) + stBonus + defBonus + extraMod
                  + ruleMods.total + dtfBonus + crossBonus + offHand.value + qualityMod + weaponModTest;

  const modParts = [];
  if (clairvoyance) modParts.push(clairvoyance.label);
  else if (rankBonus !== -20) modParts.push(`навык ${rankBonus >= 0 ? "+" : ""}${rankBonus}`);
  if (balanceMod !== 0 && balanceMod != null) modParts.push(`баланс ${balanceMod >= 0 ? "+" : ""}${balanceMod}`);
  if (stBonus !== 0)     modParts.push(`стойка ${stBonus >= 0 ? "+" : ""}${stBonus}`);
  if (defensiveBonus !== 0) modParts.push(`Защитное +${defensiveBonus}`);
  if (duelingBonus !== 0)   modParts.push(`Дуэлянтское +${duelingBonus}`);
  if (stepBonus !== 0)      modParts.push(`Шаг За Шагом +${stepBonus}`);
  if (extraMod !== 0)    modParts.push(`приём ${extraMod >= 0 ? "+" : ""}${extraMod}`);
  modParts.push(...ruleMods.parts);
  if (dtfBonus !== 0)    modParts.push(`Решительность Сражаться +${dtfBonus}`);
  if (crossBonus !== 0)  modParts.push(`Крестовой Блок: «${crossWeapon.name}» ${crossBonus >= 0 ? "+" : ""}${crossBonus}`
    + ((crossQuality || crossModTest) ? ` (свойства ${crossProps}, Качество ${crossQuality}, модификации ${crossModTest})` : ""));
  if (offHand.value !== 0) modParts.push(`${offHand.label} ${offHand.value}`);
  if (qualityMod !== 0)  modParts.push(`Качество ${qualityMod >= 0 ? "+" : ""}${qualityMod}`);
  if (weaponModTest !== 0) modParts.push(`модификации ${weaponModTest >= 0 ? "+" : ""}${weaponModTest}`);

  return { wsTotal, meleeWeapon, balance, balanceMod, threshold, modParts, pwp, modFx,
           crossblock: crossblock ? { weapon: crossWeapon, bonus: crossBonus,
                                      sizeSteps: CROSSBLOCK_SIZE_STEPS, solo: !!crossblock.solo } : null };
}

/**
 * Бонусы к Парированию от свойств оружия: Защитное +15, Дуэлянтское +10, Шаг За
 * Шагом +10. Одно место правды на оба оружия — Крестовой Блок считает второе
 * тем же расчётом, а не своей копией, иначе они однажды разойдутся.
 */
function parryPropBonuses(props) {
  const defensive = props?.defensive    ? 15 : 0;
  const dueling   = props?.duelingParry ? 10 : 0;
  const step      = props?.stepByStep   ? 10 : 0;
  return { defensive, dueling, step, total: defensive + dueling + step };
}

/** Тот же бонус, но для оружия, которое ещё не разобрано (второе в Крестовом Блоке). */
export function weaponParryPropBonus(actor, weapon) {
  if (!weapon) return 0;
  const modFx = getModEffects(actor, weapon);
  const props = aggregateAuto(resolveWeaponPropsList(
    withWitchsEdge(weapon, mergeWeaponPropEntries(weapon, modFx))));
  return parryPropBonuses(props).total;
}

/** Отказ Парирования (или Уклонения): почему нельзя. Реакция при этом не тратится. */
function _bladeShieldRefusal(actor, why, what = "Парирование") {
  return postTestCard(actor, {
    icon: rollIcon("sword"), title: `${what} — ${esc(actor.name)}`, actorUuid: actor.uuid,
    outcome: `<span class="roll-failure">${rollIcon("ban","#ff6b6b")}${why}</span>`
  });
}

/**
 * Спросить, парировать ли обоими оружиями (Крестовой Блок, стр. 62).
 *
 * Вопрос задаётся, только если есть ЧТО терять: пара сложилась и Контратака
 * у бойца есть и доступна в этом Раунде. Иначе «обоими» ничего не стоит —
 * берём его молча, как и раньше.
 *
 * @returns {Promise<boolean>} парировать ли обоими
 */
export async function askCrossblock(actor) {
  const pair = crossblockPair(actor);
  // Димахер с одним клинком: «обоими» не парирует — Контратаку терять не за что.
  if (!pair || pair.solo) return true;
  const canCounter = hasRuleFlag(actor, COUNTER_ATTACK_CAPABILITY)
                  && isRoundCapabilityAvailable(actor, COUNTER_ATTACK_CAPABILITY);
  if (!canCounter) return true;
  const both = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Крестовой Блок" },
    content: "<p>Парировать <b>обоими</b> оружиями?</p>"
      + "<p>Да — бонусы обоих сложены и можно парировать существ на ступень Размера крупнее, "
      + "но Контратака и Ответный Удар в этом Парировании недоступны (стр. 62).<br>"
      + "Нет — парируете одним, Контратака остаётся.</p>",
    yes: { label: "Обоими" }, no: { label: "Одним" }
  }).catch(() => true);
  return both !== false;
}

/**
 * Защищающийся в Базовом/Глубоком контакте со стрелком (module/rules/
 * tactical-map.mjs::contactType, тот же геометрический расчёт, что у
 * Свободной Атаки, module/combat/free-attack.mjs) — стр. 12: «Парирование
 * работает только от атак в ближнем бою, в т.ч. выстрелов в рукопашной»,
 * отдельно от Таланта «Щит Клинков» (стр. 62, парирует С ЛЮБОЙ дистанции).
 * Без токена хотя бы у одной стороны решить нечем — не Парирование, а Талант
 * должен решать (consistent с прежним поведением до контакта).
 */
function _inMeleeContactWithAttacker(actor, attackerActor) {
  const myToken = actor?.getActiveTokens?.(false, true)?.[0];
  const atkToken = attackerActor?.getActiveTokens?.(false, true)?.[0];
  if (!myToken || !atkToken) return false;
  const rectA = tokenRect(myToken), rectB = tokenRect(atkToken);
  if (!rectA || !rectB) return false;
  return contactType(rectA, rectB) !== "none";
}

/**
 * Взор Неизбежности (Дар Нургла, wdbc-1rno.3, rules/gaze-of-inevitability.mjs):
 * «Противники, что могут видеть глаза персонажа..., должны комбинировать
 * любой тест на Избегание ОТ ЕГО АТАК с тестом на W−10.» — только когда
 * носитель Дара сам АТАКУЕТ (attackerActor), не любое Избегание вообще.
 * Геометрия — та же «кто кого видит» (дальность+сектор, БЕЗ стен), что у
 * остальных подобных проверок проекта (rules/vision-target.mjs). Без
 * токена хотя бы у одной стороны — эффект не проверяется (тот же честный
 * дефолт, что у контакта с стрелком выше).
 */
function _gazeOfInevitabilityActive(actor, attackerActor) {
  if (!attackerActor || !hasGazeOfInevitability(attackerActor)) return false;
  const myToken = actor?.getActiveTokens?.(false, true)?.[0];
  const atkToken = attackerActor?.getActiveTokens?.(false, true)?.[0];
  if (!myToken || !atkToken) return false;
  const grid = { size: canvas?.grid?.size || 100, distance: canvas?.scene?.grid?.distance ?? canvas?.grid?.distance ?? 1 };
  return isTokenInSight(myToken, atkToken, grid);
}

/**
 * Комбинированный Порог (обычные правила системы — rules/test-kind.mjs::
 * combinedThreshold, Math.min из двух Порогов на одном броске) — Избегание
 * с W−10 самого защищающегося. Возвращает итоговый Порог, дописывает
 * подпись модификатора в modParts для карточки.
 */
function _combineWithGazeThreshold(actor, threshold, modParts) {
  const wpTotal = Number(actor.system.characteristics?.wp?.total) || 0;
  const gazeThreshold = wpTotal - 10;
  modParts.push(`Взор Неизбежности: Комбинированный с W−10 (${gazeThreshold})`);
  return combinedThreshold(threshold, gazeThreshold);
}

/** «Проваливают этот тест — теряют все свои Реакции» (оба пула, тот же уровень, что у Врасплох/Оглушения). */
async function _applyGazeOfInevitabilityFailure(actor) {
  const upd = {};
  if ((Number(actor.system.reactions?.value) || 0) !== 0) upd["system.reactions.value"] = 0;
  if ((Number(actor.system.reactions?.defenseValue) || 0) !== 0) upd["system.reactions.defenseValue"] = 0;
  if ((Number(actor.system.reactions?.strangeValue) || 0) !== 0) upd["system.reactions.strangeValue"] = 0;
  if (Object.keys(upd).length) await actor.update(upd);
}

// wdbc-8zi (п.6): тот же объект опций, что у _performDodge выше — раньше
// hitsCount/attackerUuid стояли в другом порядке, чем там, и перепутать
// вызов при правке было легко.
export async function _performParry(actor, {
  extraMod = 0, attackerUuid = "", hitsCount = 1, burst = false,
  attackerIsHorde = false, isMelee = true, attackerWeaponUuid = "", attackId = "", attackMessageId = "",
  chomper = false, forAlly = "",
  // Парирование без траты Реакции по Таланту (Помазанник — подпись Таланта; hooks.mjs .wh-parry-btn[data-anointed]).
  freeReaction = "",
  // Запрещённый Приём (Cheap Shot): каждое снятое попадание стоит evadeCost Успехов.
  evadeCost = 1,
  attackBaseKey = "", // База атаки (opts.baseKey карточки): Пересилить действует только против Полной Атаки
  // Переброс проваленного Парирования (см. _performDodge): без Реакции и без окон;
  // carry — ответы окон первого броска (Крестовой Блок, Скоростная Внимательность).
  reroll = null, carry = null,
  // Логис Ясновидение — см. _performDodge.
  clairvoyance = null
} = {}) {
  // Полная Атака (core, «Полная Атака»): Физические Избегания закрыты до начала
  // следующего Хода. Реакция не тратится. Реприз (Берсерк) открывает Парирование
  // после успешной дополнительной атаки Яростного Штурма; В Ногу с Моментом
  // Парирование НЕ открывает (книга: «но не Парирование»).
  const fullAtkLock = avoidanceVerdict(actor, "parry");
  if (fullAtkLock.blocked) return _bladeShieldRefusal(actor, fullAtkLock.reason, "Парирование");
  // Резолв атакующего — нужен и для Разницы Размеров (стр. 12, ЛЮБОЙ
  // Парирование), и для контакта при стрельбе ниже. Неизвестный/нерезолвящийся
  // attackerUuid — Размер атакующего считается 0 (нет штрафа), тот же честный
  // дефолт, что у остальных cross-actor резолвов этого файла.
  const attackerActor  = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  const attackerWeapon = attackerWeaponUuid ? await fromUuid(attackerWeaponUuid).catch(() => null) : null;
  // Общая Защита (Одержимый): выбор до вопросов и проверок — Ранг Парирования ниже берётся у выбранной души.
  let sharedSoul = null;
  if (!reroll && !freeReaction && !clairvoyance) {
    sharedSoul = await chooseSharedDefense(actor, "parry", { attackId, against: attackerActor });
    if (sharedSoul === false) return;
    if (sharedSoul) clairvoyance = sharedSoul;
  }

  // Крестовой Блок платит Контратакой (стр. 62), поэтому спрашивается ДО
  // броска — и только когда цена реальна: Талант Контратаки есть и доступен в
  // этом Раунде. Нечем платить — выгода бесплатна, и спрашивать не о чем.
  // Переброс второй раз не спрашивает (и не платит Контратакой повторно).
  const useCrossblock = reroll ? !!carry?.useCrossblock : await askCrossblock(actor);

  // Длань Кхорна (wdbc-1rno): +2 эффективного Размера атакующего, когда бьёт
  // именно этой рукой — не своё поле на акторе, читается с оружия атаки.
  //
  // Размер берётся из sizeTotal, а НЕ из size: size — только база («0 =
  // Человек»), а весь реальный Размер существ приходит Чертой «Size/Размер
  // (X)»/«Hulking/Громила» через ActiveEffect на system.sizeMod, который
  // rules/character/movement.mjs сводит в system.sizeTotal. По одному size у
  // Астартес, Огрина и Дредноута читался бы 0 (это уже находили на живых
  // данных, см. комментарий там же), и вся Разница Размеров не срабатывала бы
  // ни разу. У техники своего sizeTotal нет — там size и есть итог, отсюда ??.
  const sizeOf = a => Number(a?.system?.sizeTotal ?? a?.system?.size) || 0;
  const attackerSize = sizeOf(attackerActor) + handOfKhorneAttackSizeBonus(attackerWeapon);
  // «Прикрытие» (Детальная Команда): Парировать можно врага на 1 Размер
  // крупнее, чем обычно — защищающийся считается на ступень крупнее.
  const defenderSize  = sizeOf(actor) + (await coverParrySteps(actor));
  // Крестовой Блок поднимает предел «невозможно» на ступень (стр. 62) — та же
  // РЕАЛЬНАЯ (после вопроса игроку) готовность биться обоими, что идёт в
  // parryProfile ниже, не повторный независимый вопрос "есть ли пара".
  const crossblockActive = useCrossblock && !!crossblockPair(actor);
  // Разница Размеров (стр. 12) — условие, допускающее сам тест («требует
  // Навык Parry, продвинутый на +10/+20/+30»), не штраф к порогу: сверяется с
  // уже вложенным Рангом ДО построения профиля Парирования (parrySize.mjs).
  const parryRankBonus = clairvoyance?.secondSoul ? clairvoyance.rank
    : (SKILL_RANKS[actor.system.skills?.parry?.rank ?? "untrained"]?.bonus ?? -20);
  const sizeGate = parrySizeGate(attackerSize, defenderSize, parryRankBonus,
                                 crossblockActive ? CROSSBLOCK_SIZE_STEPS : 0);
  // Склонение по последней цифре: 1 ступень, 2-4 ступени, 5+ ступеней
  // (и 11-14 — ступеней). Раньше было «крупнее на 5 ступени».
  const stepWord = n => {
    const t = n % 100, o = n % 10;
    if (t >= 11 && t <= 14) return "ступеней";
    if (o === 1) return "ступень";
    if (o >= 2 && o <= 4) return "ступени";
    return "ступеней";
  };
  if (sizeGate.impossible) {
    return _bladeShieldRefusal(actor,
      `Противник крупнее на ${sizeGate.steps} ${stepWord(sizeGate.steps)} Размера — Парирование вообще невозможно (стр. 12).`);
  }
  if (!sizeGate.allowed) {
    // Ранга выше «Ветеран» (+30) в системе нет (constants/characteristics.mjs::
    // SKILL_RANKS), а при Крестовом Блоке предел «вообще невозможно» поднят на
    // ступень, и requiredBonus доходит до 40. Раньше 40 молча сваливался в
    // «expert» и печаталось «требует Ветеран (+40)» — ранга с таким числом не
    // существует. Честнее сказать, что не дотягивает и максимальный.
    const byBonus = Object.values(SKILL_RANKS).find(r => r.bonus === sizeGate.requiredBonus);
    const top = Object.values(SKILL_RANKS).reduce((a, b) => (b.bonus > a.bonus ? b : a));
    const need = byBonus
      ? `требует Навык «Парирование», продвинутый минимум до «${byBonus.label}» (+${sizeGate.requiredBonus})`
      : `недостижимо: нужен Ранг Парирования +${sizeGate.requiredBonus}, а выше «${top.label}» (+${top.bonus}) Рангов нет`;
    return _bladeShieldRefusal(actor,
      `Противник крупнее на ${sizeGate.steps} ${stepWord(sizeGate.steps)} Размера — Парирование ${need} (стр. 12).`);
  }

  // Безоружный Бой (core.json, стр. 40, wdbc-x1nz.2.71): стрелок без
  // рукопашного «считается безоружным против невооруженных атак, но
  // вооруженным во всех прочих случаях» — Парирует своим стволом по профилю
  // «Ударить оружием» (Баланс −1/−2 книги), а не голыми руками с −20.
  // attackerUnarmedKnown — атака ИЗВЕСТНА как безоружная (оружие резолвнулось
  // и оно интегральное); неизвестное оружие атакующего ни +20, ни «стрелок
  // безоружен» не включает.
  const attackerUnarmedKnown = !!attackerWeapon && isIntegralAttack(attackerWeapon);
  const parryWith = parryWeaponFor(actor, { attackerUnarmed: isMelee && attackerUnarmedKnown });
  // Скоростная Внимательность: после Бега — спросить дистанцию (до траты Реакции).
  // Кусака (глава 3): «может пытаться Парировать своей атакой укусом, как если
  // бы у неё был Баланс 0».
  let chomperBite = null;
  if (chomper) {
    chomperBite = hasDodgeTalent(actor, "chomper") ? [...(actor.items ?? [])].find(i => isBiteWeapon(i)) : null;
    if (!chomperBite) return _bladeShieldRefusal(actor, "Кусака: нужен Талант Chomper/Кусака и атака укусом.");
  }
  const speedAw = reroll ? (carry?.speedAw ?? { value: 0, part: "" }) : await _speedAwarenessMod(actor);
  if (speedAw === null) return;
  const pendulum = pendulumBonus(actor, reroll, carry);
  const { wsTotal, meleeWeapon, balance, balanceMod, threshold: parryProfileThreshold, modParts, pwp, crossblock, modFx: parryModFx } =
    parryProfile(actor, extraMod + speedAw.value + pendulum,
      chomperBite ? biteAsBalanceZero(chomperBite) : (parryWith?.improvisedFrom ? parryWith : null), { useCrossblock, clairvoyance });
  if (speedAw.part) modParts.push(speedAw.part);
  if (pendulum) modParts.push(`Маятник (Наследие) +${pendulum}`);
  // Секуторий (Гладиатор): прижатым щитом оружием и самим занятым щитом не парируют.
  const pinWhy = meleeWeapon ? secutorPinRefusal(actor, meleeWeapon) : "";
  if (pinWhy) return _bladeShieldRefusal(actor, esc(pinWhy));
    // Сцепление Клинков (Талант «Рукопашных»): сцепленным оружием парировать нельзя до начала Хода цепляющего.
  if (meleeWeapon && weaponIsBound(actor, meleeWeapon.id)) {
    return _bladeShieldRefusal(actor, `«${esc(meleeWeapon.name)}» сцеплено клинком противника (Сцепление Клинков) — парировать им нельзя до начала Хода цепляющего или пока не разойдутся.`);
  }
  // Оплот (глава 3): щиты считаются имеющими Баланс 1 для других Талантов
  // (Щит Клинков, Отбить Выстрел); модификатор Баланса самого Парирования — настоящий.
  const bulwarkShield = hasDodgeTalent(actor, "bulwark") && isHandShield(meleeWeapon);
  const talentBal = talentBalance(balance, { bulwark: hasDodgeTalent(actor, "bulwark"), isShield: isHandShield(meleeWeapon) });

  // Безоружное Парирование / Кулак.Б (core.json, раздел «Безоружный Бой»):
  // «Невооруженный персонаж получает штраф –20 на Парирование полноценного
  // рукопашного оружия.» «Кулак.Б... может Парировать рукопашное оружие,
  // наносящее R Dmg (со свойством Power Field – также оружие, наносящее E
  // Dmg), считаясь полноценным оружием» — экземпция от этого штрафа, но
  // ТОЛЬКО против R/E-атак (иначе Кулак.Б получает тот же −20, что голый
  // кулак). attackerWp нужен и здесь (тип урона/Power Field атакующего), и
  // ниже — Power Field против безоружной защиты.
  const attackerWp = attackerWeapon ? aggregateAuto(resolveWeaponProps(attackerWeapon)) : null;
  const attackerIsUnarmed = !attackerWeapon || isIntegralAttack(attackerWeapon);
  const defenderUnarmed = !meleeWeapon || isIntegralAttack(meleeWeapon);
  const attackerDmgType = attackerWeapon?.system?.damageType || "";
  const armoredFistExempt = defenderUnarmed && meleeWeapon?.system?.meleeSubtype === "Кулак.Б"
    && (attackerDmgType === "rending" || (attackerDmgType === "energy" && !!attackerWp?.powerField));
  // Безоружный Мастер (стр. 62, 3-eddb): «считается вооруженным при парировании
  // других атак голыми руками» — снимает −20 и включает правила «вооружён
  // против безоружного» (+20, Ответный удар) для кулаков. Нужен реальный кулак
  // на актёре (Ответный удар бьёт им).
  const unarmedMasterArmed = defenderUnarmed && !!meleeWeapon && hasPugilistTalent(actor, "unarmedMaster");
  const unarmedParryPenalty = (defenderUnarmed && !attackerIsUnarmed && !armoredFistExempt && !unarmedMasterArmed) ? -20 : 0;
  if (unarmedParryPenalty) modParts.push(`безоружное Парирование ${unarmedParryPenalty}`);
  // «Вооруженный персонаж получает бонус +20 на Парирование безоружных атак»
  // (wdbc-x1nz.2.69). Кулак.Б — всё ещё кулак (defenderUnarmed), бонуса нет
  // (кроме мастера: «Безоружный Мастер» считает его вооружённым).
  const armedVsUnarmedBonus = (isMelee && attackerUnarmedKnown && (!defenderUnarmed || unarmedMasterArmed)) ? ARMED_VS_UNARMED_PARRY_BONUS : 0;
  if (armedVsUnarmedBonus) modParts.push(`вооружён против безоружной атаки +${armedVsUnarmedBonus}`);
  // Чарующее Присутствие (Слаанеш): −10 на Избегания против атак демона (Парирование — тоже Избегание).
  const alluringParryPenalty = alluringPresencePenalty(attackerActor);
  if (alluringParryPenalty) modParts.push(`Чарующее Присутствие атакующего ${alluringParryPenalty}`);
  // Бестиарий, Секуторий, Провидец Войны (rules/duelist-evasion.mjs).
  const logisRoutine = reroll ? (Number(carry?.logisRoutine) || 0) : logisRoutineBonus(actor, attackerActor?.uuid);
  const duelParry = duelistEvasionMod(actor, attackerActor, { kind: "parry", isMelee, attackerWeapon, parryWeapon: meleeWeapon, combatId: game.combat?.started ? game.combat.id : "",
    physical: !["psychicPower", "techPower"].includes(attackerWeapon?.type), logisRoutine });
  modParts.push(...duelParry.parts);
  // Моды атакующего оружия (И-4/И-8): Штормовое Поле, Открытый Механизм, Депульсор Поле.
  const attackerModOwner = attackerWeapon?.parent ?? null;
  const attackerModFx = (attackerModOwner?.items && attackerWeapon?.type === "weapon") ? getModEffects(attackerModOwner, attackerWeapon) : null;
  // Депульсор Поле (мод И-8, core стр. 207): Парирование этим оружием или против него — −10, против силового −20.
  const depulsorPenalty = (isMelee && !defenderUnarmed && !attackerIsUnarmed)
    ? (parryModFx?.depulsorField ? depulsorParryPenalty({ powerField: !!attackerWp?.powerField }) : 0)
      || (attackerModFx?.depulsorField ? depulsorParryPenalty({ powerField: !!pwp?.powerField }) : 0)
    : 0;
  if (depulsorPenalty) modParts.push(`Депульсор Поле ${depulsorPenalty}`);
  const baseParryThreshold = parryProfileThreshold + unarmedParryPenalty + armedVsUnarmedBonus + alluringParryPenalty + duelParry.mod + depulsorPenalty;

  // Взор Неизбежности (стр. …, wdbc-1rno.3) — тот же приём, что у Уклонения
  // (_performDodge): защищающийся видит глаза атакующего-носителя Дара —
  // Комбинированный Порог с W−10, провал снимает все Реакции.
  const gazeActive = _gazeOfInevitabilityActive(actor, attackerActor);
  const threshold = gazeActive ? _combineWithGazeThreshold(actor, baseParryThreshold, modParts) : baseParryThreshold;

  // ── Парирование СТРЕЛЬБЫ ───────────────────────────────────────────────
  // Стр. 12: «работает только от атак в ближнем бою, в т.ч. выстрелов в
  // рукопашной» — Базовый/Глубокий контакт со стрелком разрешает парировать
  // ВСЕМ, без Таланта, как обычную рукопашную атаку (полная шкала степеней
  // ниже). Стр. 62 («Щит Клинков», wdbc-3e2x): «может перехватывать клинком
  // пули и лучи» С ЛЮБОЙ дистанции — отдельная, более сильная возможность,
  // требует Баланс 1+ и режет степень до 1 (книга: «Успех ВСЕГДА блокирует
  // только одно попадание» — это про парирование БЕЗ контакта дистанционно,
  // не про общее правило рукопашной).
  const contactParry = !isMelee && _inMeleeContactWithAttacker(actor, attackerActor);
  // Отбить Выстрел (глава 3): дозвуковые снаряды и метательное можно парировать
  // оружием Баланса 1+ без контакта — и без ограничения «одно попадание».
  const deflectMode = !isMelee && !contactParry && hasDodgeTalent(actor, "deflectShot")
    && deflectableProjectile(attackerWeapon?.system);
  if (deflectMode && talentBal < 1) {
    return _bladeShieldRefusal(actor,
      `«Отбить Выстрел» требует оружия с Балансом 1 и выше — у ${meleeWeapon ? `«${esc(meleeWeapon.name)}»` : "голых рук"} Баланс ${balance >= 0 ? "+" : ""}${balance}.`);
  }
  if (!isMelee && !contactParry && !deflectMode) {
    if (!hasBladeShield(actor)) {
      return _bladeShieldRefusal(actor,
        "Стрелковую атаку без Базового контакта со стрелком может парировать только персонаж с Талантом «Щит Клинков» (стр. 62) — либо дозвуковой снаряд и метательное «Отбить Выстрел».");
    }
    if (talentBal < 1) {
      return _bladeShieldRefusal(actor,
        `«Щит Клинков» требует оружия с Балансом 1 и выше — у ${meleeWeapon ? `«${esc(meleeWeapon.name)}»` : "голых рук"} Баланс ${balance >= 0 ? "+" : ""}${balance}.`);
    }
    // «Стрелковое оружие с Pen 6 и более считается имеющим свойство Power Field в расчете парирования»
    // (стр. 62). Решение владельца 24.10.2026 (Sahara 62, п.3, вариант 2): такую стрельбу парирует только
    // оружие с Power Field — обычный клинок против пробивающего выстрела бесполезен. Pen — базовый Pen
    // оружия стрелка (system.penetration); Pen именно этого выстрела с модами в Парирование не едет.
    if (bladeShieldPenNeedsPowerField(attackerWeapon?.system?.penetration) && !pwp.powerField) {
      return _bladeShieldRefusal(actor,
        `Выстрел с Pen ${Number(attackerWeapon.system.penetration)} (6 и более) считается имеющим Power Field — парировать его можно только оружием со свойством Power Field (Щит Клинков, стр. 62). У ${meleeWeapon ? `«${esc(meleeWeapon.name)}»` : "голых рук"} его нет.`);
    }
  }

  // Баланс −2 (или иное значение, помеченное null) — оружием нельзя парировать
  if (balanceMod === null) {
    const rollMode = game.settings.get("core", "rollMode");
    const messageData = ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("sword")}Парирование — ${esc(actor.name)}</div>
          ${meleeWeapon
            ? `<div style="font-size:0.82em;color:#5a4a30;margin-bottom:2px;">
                 Оружие: ${esc(meleeWeapon.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})
               </div>`
            : ""
          }
          <div class="roll-outcome">
            <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Этим оружием нельзя парировать (Баланс ${balance >= 0 ? "+" : ""}${balance}).</span>
          </div>
        </div>`
    }, rollMode);

    await ChatMessage.create(messageData);
    return;
  }

  if (sharedSoul) await spendSharedDefense(actor, attackId);
  else if (!reroll && !freeReaction
      && !(await payDefenseReaction(actor, { forDefense: true, attackId, parryAgainst: attackerActor }))) return _noReactionCard(actor, "Парирование");
  await consumePendulum(actor, pendulum, reroll);
  if (reroll) modParts.push(`Переброс: ${esc(reroll.label || "")}`);
  if (freeReaction) modParts.push(`${esc(freeReaction)}: без Реакции`);

  // Танец Среди Огня и Один Против Сотни (wdbc-u0by) — Преимущество на
  // Парирование против Очереди / против атаки Орды, тот же приём
  // roll×2 + pickReroll, что у Уклонения выше.
  const dancerAdvantage = danceOfFireAdvantage(actor, burst);
  const hordeAdvantage  = oneAgainstAHundredAdvantage(actor, attackerIsHorde);
  // Мэн-Гош (стр. 62, wdbc-pb60): «перебрасывать тесты на Парирование ЭТИМ
  // ножом», если им не били в предыдущий Ход. Переброс с выбором лучшего — то
  // же самое, что делают два Преимущества выше, поэтому считается тем же
  // приёмом, а не отдельной веткой.
  const maineGauche     = maineGaucheParryReroll(actor, meleeWeapon, attackedPrevTurn(actor));
  // Перебежка (стр. 30, wdbc-x1nz.2.38) — тот же переброс, что у Уклонения выше.
  const duckAdvantage   = duckAndCoverAdvantage(actor);
  // Оплот: «может перебрасывать тесты Парирования щитом» — тот же приём, что
  // «может перебрасывать» у Ненависти: бросок ×2, лучший.
  const selfAdvantage   = dancerAdvantage || hordeAdvantage || maineGauche || duckAdvantage || bulwarkShield;
  const rolled = [];
  if (reroll?.forcedRv) rolled.push(await new Roll(String(reroll.forcedRv)).evaluate());
  else for (let i = 0; i < (selfAdvantage ? 2 : 1); i++) rolled.push(await new Roll("1d100").evaluate());
  const picked   = pickReroll(rolled.map(r => r.total), "keepBest");
  const roll     = rolled[picked.index];
  const rv       = picked.value;
  // Формула степени успеха/провала — module/rules/roll-outcome.mjs (wdbc-5dvx).
  const { success: passed, deg: rolledDeg, label: fateLabel } = avoidOutcome(actor, rv, threshold);
  if (fateLabel) modParts.push(fateLabel);
  // Бой Один На Один (Палач) и Искусный (Ренегат): Парирование — навык на WS.
  const deg = rolledDeg + singleCombatBonus(actor, { success: passed, charKey: "ws" })
    + adroitDegreeBonus(actor, "ws", passed);
  // Взор Неизбежности: «проваливают ЭТОТ тест [Комбинированный] — теряют
  // все свои Реакции» — тот же бросок выше уже решил и Парирование, и это.
  if (gazeActive && !passed) await _applyGazeOfInevitabilityFailure(actor);

  // Стр. 12: при Успехе персонаж отбивает или блокирует атаку и попадание
  // становится промахом — сравнивать степени успеха со степенью атакующего не
  // нужно (это не встречная проверка). Очередь/Быстрая/Молниеносная Атака дают
  // больше одного попадания за атаку — тогда Успех снимает их по одному за
  // каждую степень, не больше их числа («Избегание множественных попаданий»).
  // Стр. 62: «Успех на этом тесте парирования ВСЕГДА блокирует только одно
  // попадание, независимо от количества Успехов» — это про Парирование
  // СТРЕЛЬБЫ дистанционно, «Щитом Клинков». В рукопашной, включая парирование
  // выстрела В КОНТАКТЕ (contactParry — та же строка стр. 12, что и разрешает
  // сам приём выше), работает общее правило стр. 12 (по попаданию за степень).
  const parryCost = Math.max(1, Number(evadeCost) || 1);
  const effectiveDeg = Math.floor(((isMelee || contactParry || deflectMode) ? deg : Math.min(deg, 1)) / parryCost);
  const { total: totalHits, negated, remaining } = negatedHits(passed, effectiveDeg, hitsCount);
  const parried = passed;
  // Момент Гладиатора: успешное Парирование — +1 очко.
  if (passed) await momentumOnEvade(actor);
  // Излишек Успехов — банкуется на попадания ДРУГИХ атак того же противника
  // в этом Ходу (стр. 12, module/combat/evasion-pool.mjs). См. _performDodge.
  // При Парировании СТРЕЛЬБЫ банковать нечего: книга даёт ровно одно снятое
  // попадание независимо от числа Успехов, значит «излишка» в её смысле не
  // возникает. В рукопашной пул работает как раньше.
  const leftover = passed && isMelee ? deg - negated * parryCost : 0;
  const banked = leftover > 0 && await addEvasionSurplus(actor, attackerUuid, leftover, extraMod);

  if (picked.dropped.length) {
    // Книга называет это по-разному, и подпись должна называть так же: у
    // Танца и Сотни это Преимущество, у Мэн-Гоша — переброс.
    modParts.push(
      dancerAdvantage ? `Танец Среди Огня: Преимущество, отброшено ${picked.dropped.join(", ")}`
      : hordeAdvantage ? `Один Против Сотни: Преимущество, отброшено ${picked.dropped.join(", ")}`
      : duckAdvantage ? `Перебежка: Преимущество, отброшено ${picked.dropped.join(", ")}`
      : maineGauche ? `Мэн-Гош: переброс ножом, отброшено ${picked.dropped.join(", ")}`
      : `Оплот: переброс парирования щитом, отброшено ${picked.dropped.join(", ")}`);
  }

  let outcomeHtml;
  if (!passed) {
    outcomeHtml = `<span class="roll-failure">Парирование провалено — ${deg} ${_degWord(deg)}. ${
      totalHits > 1 ? `Все ${totalHits} ${_hitWord(totalHits)} проходят.` : "Получает попадание."}${
      gazeActive ? " Взор Неизбежности: все Реакции потеряны." : ""}</span>`;
  } else if (remaining === 0) {
    outcomeHtml = `<span class="roll-success">Парирование успешно — ${deg} ${_degWord(deg)}${
      totalHits > 1 ? `, снимает все ${totalHits} ${_hitWord(totalHits)}` : ""}! Атака отражена.</span>`;
  } else {
    outcomeHtml = `<span class="roll-failure">${rollIcon("warn","#ffb84d")}Парирование успешно — ${deg} ${_degWord(deg)}, снимает ${negated} из ${totalHits} ${_hitWord(totalHits)}. ${remaining} ${_hitWord(remaining)} всё ещё проходит.</span>`;
  }
  const leftoverNote = banked
    ? `<div class="roll-defense-note">Остаётся ${leftover} ${_leftoverSuccessPhrase(leftover)} — можно потратить на попадания других атак этого противника в этом Ходу (2 Усп./попадание).</div>`
    : "";

  // Силовое поле: при успешном парировании автоматически кидаем 1d100 —
  // на 1–75 оружие противника (без Power Field / Reinforced) уничтожено.
  const allRolls = [roll];
  let powerFieldNote = "";
  // Независимое оружие (книга, Independent): парирование силовым полем «отображает
  // толчки и удары в торс и плечи» — на разрушение не бросается.
  // Моды (И-4, core стр. 207): Штормовое Поле — шанс 100%; Открытый Механизм без Reinforced — уничтожается без шанса.
  const pfChanceDef = powerFieldChance(parryModFx, attackerModFx, !!attackerWp?.reinforced);
  if (parried && pwp.powerField && !attackerWp?.independent) {
    const pfRoll = await new Roll("1d100").evaluate();
    allRolls.push(pfRoll);
    const destroyed = pfRoll.total <= pfChanceDef;
    // Безоружная атака (core.json, «Безоружный Бой», wdbc-x1nz.2.70): кулак
    // «уничтожить» нельзя — «это считается попаданием этим оружием в
    // атакующую часть тела с 1 Успехом (используя S.b. атакующего при
    // парировании безоружной атаки силовым оружием), но сама безоружная атака
    // остается доступной». 1 Успех — без доп. кубиков/степеней.
    if (destroyed && isMelee && attackerUnarmedKnown && attackerActor) {
      const location = strikeLocation(attackerWeapon);
      const { roll: hitRoll } = await rollStrikeOn(attackerActor, {
        weapon: meleeWeapon, sbActor: attackerActor, wielder: actor, location, source: actor,
        corruptionBonus: actor.system?.corruptionBonus ?? 0
      });
      allRolls.push(hitRoll);
      powerFieldNote = `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Силовое поле — бросок: <b>${pfRoll.total}</b> →
        <span class="roll-success">безоружная атака «${esc(attackerWeapon.name)}» разбита о поле: попадание ${esc(meleeWeapon.name)} в ${locationAcc(location)} атакующего — <b>${hitRoll.total}</b> Dmg (S.b атакующего, 1 Успех). Сама безоружная атака остаётся доступной.</span>
      </div>`;
    } else {
      powerFieldNote = `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Силовое поле — бросок: <b>${pfRoll.total}</b> →
        ${destroyed
          ? `<span class="roll-success">оружие противника <b>уничтожено</b> (если без Power Field / Reinforced)!</span>`
          : `<span class="roll-failure">оружие противника уцелело (${pfChanceDef + 1}+).</span>`}
      </div>`;
    }
  }

  // Безоружное Парирование / Кулак.Б, продолжение (core.json, «Безоружный
  // Бой»): «Если силовое оружие «уничтожает» безоружную атаку, это считается
  // попаданием этим оружием в атакующую часть тела с 1 Успехом (используя
  // S.b. атакующего при парировании безоружной атаки силовым оружием), но
  // сама безоружная атака остается доступной.» Тот же бросок 1–75, что у
  // обычного Силового поля выше, но по СВОЙСТВАМ АТАКУЮЩЕГО оружия (не pwp
  // защитника) — и вместо «оружие уничтожено» защитник получает попадание
  // (формула/S.b атакующего, deg=1 — «1 Успех», без доп. кубиков). Книга не
  // исключает Кулак.Б из этой угрозы («если только оно не привело к
  // разрушению кулака свойством Power Field») — гейт по defenderUnarmed, не
  // по armoredFistExempt.
  let unarmedPowerFieldNote = "";
  if (parried && defenderUnarmed && attackerWp?.powerField && attackerActor) {
    const pfRoll2 = await new Roll("1d100").evaluate();
    allRolls.push(pfRoll2);
    const destroyed = pfRoll2.total <= powerFieldChance(attackerModFx, null);
    if (destroyed) {
      // «В атакующую часть тела» (wdbc-x1nz.2.70): Пинок отбивал Ногой,
      // Удар головой — Головой; раньше здесь была прибита Рука.
      const location = strikeLocation(meleeWeapon);
      const { roll: dmgRoll } = await rollStrikeOn(actor, {
        weapon: attackerWeapon, sbActor: attackerActor, wielder: attackerActor, location, source: attackerActor,
        corruptionBonus: attackerActor.system?.corruptionBonus ?? 0
      });
      allRolls.push(dmgRoll);
      unarmedPowerFieldNote = `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Силовое поле противника — бросок: <b>${pfRoll2.total}</b> →
        <span class="roll-failure">безоружная защита не выдержала: попадание ${esc(attackerWeapon.name)} в ${locationAcc(location)} — <b>${dmgRoll.total}</b> Dmg (S.b атакующего, 1 Успех).</span>
      </div>`;
    } else {
      unarmedPowerFieldNote = `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Силовое поле противника — бросок: <b>${pfRoll2.total}</b> → <span class="roll-success">безоружная защита выдержала (76+).</span>
      </div>`;
    }
  }

  // Силовое Поле, обратная сторона (книга): «когда им успешно парируют оружие
  // без этого свойства, ИЛИ его парируют оружием без этого свойства» — 1d100,
  // на 1–75 второе оружие уничтожается. Выше — поле у парирующего; здесь —
  // поле у АТАКУЮЩЕГО, а парирует оружие без Power Field/Reinforced.
  // Безоружная защита разобрана отдельной веткой выше.
  let attackerPowerFieldNote = "";
  if (parried && isMelee && !defenderUnarmed && meleeWeapon
      && attackerWp?.powerField && !pwp.powerField && !pwp.reinforced) {
    const pfRoll3 = await new Roll("1d100").evaluate();
    allRolls.push(pfRoll3);
    const pfChanceAtt = powerFieldChance(attackerModFx, parryModFx, !!pwp.reinforced);
    // Реактивная Пластина на щите (мод И-10, core стр. 226): «вместо щита уничтожается одна из реактивных пластин,
    // нанося атакующему попадание 2d10 X Dmg, Pen 0, Tearing» — кнопка урона на атакующего.
    const pfHit = pfRoll3.total <= pfChanceAtt;
    const plate = (pfHit && isHandShield(meleeWeapon) && actor.isOwner) ? reactivePlateOn(actor, meleeWeapon.id) : null;
    let plateHtml = "";
    if (plate) {
      await plate.update({ "system.spent": true });
      const back = await new Roll(REACTIVE_PLATE_BACKLASH).evaluate();
      const locRoll = await new Roll("1d100").evaluate();
      allRolls.push(back, locRoll);
      const loc = bloodHitLocation(locRoll.total, HIT_LOCATIONS);
      plateHtml = `<span class="roll-success">вместо щита взорвалась реактивная пластина «${esc(plate.name)}» — щит цел.</span>
        <button class="wh-apply-dmg-btn" type="button" data-force-target="${esc(attackerActor?.uuid ?? attackerUuid)}"
          data-damage="${back.total}" data-penetration="0" data-damage-type="blast" data-damage-subtype="" data-hit-location="${loc}"
          data-weapon-name="Реактивная Пластина" data-attacker="${esc(actor.name)}" data-attacker-uuid="${esc(actor.uuid)}">
          Урон ${back.total} X (Pen 0, Tearing) → ${esc(attackerActor?.name ?? "атакующий")} (${loc})</button>
        <div class="roll-defense-note">От взрыва пластины атакующий может Уклониться как от стрельбы; при 5+ Успехах его атаки — Избегает сам, без Реакции.</div>`;
    }
    attackerPowerFieldNote = `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Силовое поле противника — бросок: <b>${pfRoll3.total}</b> →
        ${plate ? plateHtml : pfHit
          ? `<span class="roll-failure">парирующее оружие «${esc(meleeWeapon.name)}» <b>уничтожено</b>!</span>`
          : `<span class="roll-success">парирующее оружие уцелело (76+).</span>`}
      </div>`;
  }

  // Контратака (стр. 12, Талант Counter Attack): «успешно Парировав, персонаж
  // может тут же атаковать этим же оружием со штрафом −10, раз в Раунд» — по
  // выбору игрока, поэтому кнопка, а не авто-атака. Без активного Combat
  // isRoundCapabilityAvailable считает её всегда доступной (раунд отследить
  // нечем) — тот же приём, что у Локуса Сокрушения.
  //
  // Крестовой Блок (стр. 62): «если парирует обоими — не может использовать
  // Counter Attack и Riposte». Бонус второго оружия и есть парирование обоими,
  // поэтому кнопка Контратаки при нём не показывается, а вместо неё в карточку
  // идёт строка с причиной — иначе игрок решит, что Талант «пропал».
  // Цена — за само парирование обоими, а не за величину бонуса: пара без
  // Защитного даёт 0 к порогу, но предел Размера поднимает так же.
  // Одним клинком (Димахер) — не «обоими»: Контратака и Ответный Удар остаются.
  const crossblockUsed = !!crossblock && !crossblock.solo;
  const counterAttackHtml = (parried && meleeWeapon && !crossblockUsed
      && hasRuleFlag(actor, COUNTER_ATTACK_CAPABILITY)
      && isRoundCapabilityAvailable(actor, COUNTER_ATTACK_CAPABILITY))
    ? `<div class="roll-defense-section">
         <button class="wh-counter-attack-btn" type="button"
           data-weapon-id="${meleeWeapon.id}" data-attacker-uuid="${attackerUuid}"
           ${meleeWeapon.improvisedFrom ? `data-improvised="1"` : ""}>
           ${rollIcon("sword")}Контратака (−10)
         </button>
       </div>`
    : "";

  // Ответный удар по безоружной атаке (core.json, «Безоружный Бой»,
  // wdbc-x1nz.2.69): «может потратить 2 Успеха в тесте на Парирование, чтобы
  // нанести атакующему урон своего оружия с S.b атакующего вместо своего (в
  // атакующую конечность)». «Может» — выбор игрока, поэтому кнопка. Тратятся
  // Успехи СВЕРХ снятых попаданий (leftover): те же, что иначе ушли бы в пул
  // Избегания стр. 12, и в бою клик списывает их из пула
  // (hooks.mjs → performUnarmedRiposte), чтобы одни Успехи не тратить дважды.
  const riposteHtml = (parried && isMelee && attackerUnarmedKnown && (!defenderUnarmed || unarmedMasterArmed) && attackerActor
      && leftover >= UNARMED_RIPOSTE_COST)
    ? `<div class="roll-defense-section">
         <button class="wh-unarmed-riposte-btn" type="button"
           data-weapon-id="${meleeWeapon.id}" ${meleeWeapon.improvisedFrom ? `data-improvised="1"` : ""}
           data-attacker-uuid="${attackerUuid}" data-attacker-weapon-uuid="${attackerWeaponUuid}"
           data-banked="${banked ? "1" : "0"}">
           ${rollIcon("sword")}Ответный удар в ${locationAcc(strikeLocation(attackerWeapon))} (${UNARMED_RIPOSTE_COST} Успеха)
         </button>
       </div>`
    : "";

  // Рипост (Талант «Рукопашных», rules/melee-talents.mjs, Sahara 3-8dc5): после успешного
  // Парирования — свободная базовая атака +0 ДРУГИМ оружием (Баланс ≥ 0), Избегания цели −20,
  // раз в Раунд. Кнопка несёт само оружие ответа; обработчик — hooks.mjs (.wh-riposte-btn).
  const riposteWith = (parried && meleeWeapon)
    ? riposteWeapon(actor, meleeWeapon, {
        roundAvailable: isRoundCapabilityAvailable(actor, RIPOSTE_ROUND_FLAG), crossblock: crossblockUsed
      })
    : null;
  const talentRiposteHtml = riposteWith
    ? `<div class="roll-defense-section">
         <button class="wh-riposte-btn" type="button"
           data-weapon-id="${riposteWith.id}" data-attacker-uuid="${attackerUuid}">
           ${rollIcon("sword")}Рипост «${esc(riposteWith.name)}» (+0, Избегание цели −20, без Реакции)
         </button>
       </div>`
    : "";

  // Пересилить (Талант Берсерка, rules/berserker-talents.mjs, Sahara 3-861e): у АТАКОВАВШЕГО Талант, а его
  // атака — Полная Атака → S+0 vs S+0, чтобы проигнорировать это Парирование (кнопка; обработчик — hooks.mjs).
  const overpowerHtml = (attackerActor && overpowerOffered(attackerActor, { baseKey: attackBaseKey, parried }))
    ? overpowerButtonHtml({ attackerUuid, defenderUuid: actor.uuid, attackerName: attackerActor.name })
    : "";

  // Сцепление Клинков (Талант «Рукопашных», combat/blade-binding.mjs): у АТАКОВАВШЕГО Талант, Парирование удалось не щитом —
  // S+0 vs S+0, чтобы сцепить оба оружия (кнопка; обработчик — hooks.mjs).
  const bladeBindingHtml = (attackerActor && bladeBindingOffered(attackerActor, {
      parried, parryIsShield: isHandShield(meleeWeapon), hasParryWeapon: !!meleeWeapon && !isIntegralAttack(meleeWeapon),
      hasAttackWeapon: !!attackerWeapon && !isIntegralAttack(attackerWeapon) }))
    ? bladeBindingButtonHtml({ attackerUuid, defenderUuid: actor.uuid, attackerWeaponUuid, parryWeaponId: meleeWeapon.id, attackerName: attackerActor.name })
    : "";

  // Моды И-9 (core стр. 226): Клинколомы и Фонарь — по 2 Успеха СВЕРХ снятых попаданий (как Ответный удар):
  // в бою списываются из пула Избегания (hooks.mjs → combat/weapon-mod-guard.mjs::performGuardSpend).
  const parryIsShield = !!meleeWeapon && isHandShield(meleeWeapon);
  const guardBtn = (kind, label) => `<div class="roll-defense-section">
         <button class="wh-guard-spend-btn" type="button" data-kind="${kind}"
           data-weapon-id="${meleeWeapon?.id ?? ""}" data-attacker-uuid="${attackerUuid}" data-banked="${banked ? "1" : "0"}">
           ${rollIcon("sword")}${label} (${GUARD_SPEND_COST} Успеха)
         </button></div>`;
  const bladebreakersHtml = (meleeWeapon && attackerActor && bladebreakersOffered({
      parried, isMelee, leftover, parryModFx, attackerDisarmable: isDisarmableWeapon(attackerActor, attackerWeapon), hasDisarm: hasDisarmTalent(actor) }))
    ? guardBtn("bladebreakers", "Клинколомы: Обезоружить свободным действием") : "";
  const lantern = parryIsShield ? offLanternOn(actor, meleeWeapon) : null;
  const lanternHtml = (attackerActor && lanternOffered({ parried, isMelee, leftover, parryIsShield, lantern }))
    ? guardBtn("lantern", `Фонарь: вспышка в лицо — Blinding (${Number(lantern.system.effects.lanternBlinding)})`) : "";
  // Якоря (core стр. 226): «пока не … использует щит для Парирования» — Парирование этим щитом их снимает.
  const anchorsNote = parryIsShield ? await releaseAnchorsOnParry(actor, meleeWeapon) : "";
  // Трещотка на ОРУЖИИ АТАКУЮЩЕГО (мод И-7, core стр. 223): «когда его успешно парируют, кроме как щитом, оно тратит
  // 1 заряд и наносит цели стрелковое попадание 2d10 R, Pen 2, Tearing» — заряд списывается сам, кнопка урона — по парировавшему.
  const rattle = (attackerModOwner && rattleTriggers({ parried, isMelee, parryIsShield, hasParryWeapon: !!meleeWeapon }))
    ? rattleModOn(attackerModOwner, attackerWeapon?.id) : null;
  let rattleHtml = "";
  if (rattle) {
    await relayItemUpdate(rattle, { "system.charges.value": Math.max(0, (Number(rattle.system.charges?.value) || 0) - 1) });
    const hitRoll = await new Roll(RATTLE_HIT.damage).evaluate();
    const locRoll = await new Roll("1d100").evaluate();
    allRolls.push(hitRoll, locRoll);
    const loc = bloodHitLocation(locRoll.total, HIT_LOCATIONS);
    rattleHtml = `<div class="roll-defense-section">
        <div class="roll-defense-note">⚙️ Трещотка «${esc(rattle.name)}» (${esc(attackerActor?.name ?? "атакующий")}): зубья отстрелены в парировавшего — стрелковое попадание (Уклонение — как от стрельбы). Зарядов: ${Math.max(0, (Number(rattle.system.charges?.value) || 0) - 1)}.</div>
        <button class="wh-apply-dmg-btn" type="button" data-force-target="${esc(actor.uuid)}"
          data-damage="${hitRoll.total}" data-penetration="${RATTLE_HIT.penetration}" data-damage-type="${RATTLE_HIT.damageType}" data-damage-subtype=""
          data-hit-location="${loc}" data-weapon-name="Трещотка" data-attacker="${esc(attackerActor?.name ?? "")}" data-attacker-uuid="${esc(attackerActor?.uuid ?? attackerUuid)}">
          Урон ${hitRoll.total} R (Pen ${RATTLE_HIT.penetration}, Tearing) → ${esc(actor.name)} (${loc})</button></div>`;
  }

  // Что именно даёт Крестовой Блок сверх суммы бонусов — и чего он стоит.
  // Предел Размера (стр. 12, wdbc-1rno) — теперь настоящий расчёт
  // (module/rules/parry-size.mjs, crossblockActive выше), не напоминание
  // столу. Строка печатается только при парировании ОБОИМИ: и выгода (сумма
  // бонусов, предел Размера), и цена (Контратака) — одно и то же решение.
  const crossblockNote = crossblock?.solo
    ? `<div class="roll-defense-note">${rollIcon("sword")}Крестовой Блок (Димахер, одним клинком): `
      + `предел «Парирование невозможно» по Размеру поднят на ${CROSSBLOCK_SIZE_STEPS} ступень; Контратака и Ответный Удар доступны.</div>`
    : crossblock
    ? `<div class="roll-defense-note">${rollIcon("sword")}Крестовой Блок: парируете обоими`
      + `${crossblock.bonus ? ` (+${crossblock.bonus} от «${esc(crossblock.weapon.name)}»)` : " (бонусов второго оружия нет)"}`
      + `, Контратака и Ответный Удар в этом Парировании недоступны.`
      + ` Предел «Парирование невозможно» по Размеру поднят на ${CROSSBLOCK_SIZE_STEPS} ступень.</div>`
    : "";

  // Кусака: непарированные попадания — в голову; сразу после — Обезоруживание.
  const chomperNote = chomperBite
    ? `<div class="roll-defense-note">${rollIcon("sword")}Кусака: парирование укусом (Баланс 0). Все попадания этой атаки, которых Парирование не отменило, идут в голову, если не были Избирательными.</div>`
      + (parried && attackerActor ? `<div class="roll-defense-section">
           <button class="wh-chomper-disarm-btn" type="button" data-attacker-uuid="${attackerUuid}">
             ${rollIcon("sword")}Обезоружить атакующего (выбить только парированное оружие)
           </button></div>` : "")
    : "";
  // Отбить Выстрел: 5+ Успехов на гранате — отбить обратно.
  const deflectNote = deflectMode
    ? `<div class="roll-defense-note">${rollIcon("sword")}Отбить Выстрел: ${passed ? "снаряд отбит в сторону или уничтожен" : "не удалось"}.${
        passed && deg >= DEFLECT_BACK_DEGREES && isGrenadeProjectile(attackerWeapon?.system)
          ? ` 5+ Успехов — граната летит обратно.</div>${await deflectedGrenadeHtml(actor, attackerWeapon, attackerActor, allRolls)}<div>` : ""}</div>`
    : "";

  await postTestCard(actor, {
    icon: rollIcon("sword"), title: `Парирование — ${esc(actor.name)}${forAlly ? ` (за ${esc(forAlly)})` : ""}`, actorUuid: actor.uuid,
    threshold: rollStatLine({ label: clairvoyance ? (clairvoyance.stat || "Logic(I)") : "WS", base: wsTotal, parts: modParts, threshold, rv }),
    lines: [meleeWeapon
      ? `<div style="font-size:0.82em;color:#5a4a30;margin-bottom:2px;">Оружие: ${esc(meleeWeapon.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})</div>`
      : ""],
    outcome: outcomeHtml,
    sections: [leftoverNote, powerFieldNote, unarmedPowerFieldNote, attackerPowerFieldNote, crossblockNote, chomperNote, deflectNote, counterAttackHtml, talentRiposteHtml, overpowerHtml, bladeBindingHtml, riposteHtml,
      bladebreakersHtml, lanternHtml, anchorsNote, rattleHtml,
      ...duelistEvasionNotes(actor, { kind: "parry", passed, deg, isMelee, attackerWeapon }).map(t => `<div class="roll-defense-note">${t}</div>`),
      // Перебросы Черт и Талантов (rules/defence-reroll.mjs) — кнопкой после провала, окна у защиты нет.
      defenceRerollSectionHtml(defenceRerollsFor(actor, "parry", { attackerActor, isMelee, passed, rerolled: !!reroll }), "parry")]
  }, { rolls: allRolls, flags: defenceTestFlags(actor, "parry", {
    extraMod, attackerUuid, hitsCount, burst, attackerIsHorde, isMelee, attackerWeaponUuid, attackId, attackMessageId,
    chomper, forAlly, evadeCost, attackBaseKey, ...(clairvoyance ? { clairvoyance } : {})
  }, { speedAw, useCrossblock, logisRoutine, pendulum }, { passed, rerolled: !!reroll }) });
  // Парирование за союзника — урон лежит на нём, а не на парирующем: откат МИ делает сам.
  if (!forAlly) await offerUndoAfterDefence(actor, attackMessageId, negated, totalHits);
}

/**
 * ПАРИРОВАНИЕ ПСИХОСИЛЫ Талантом «Щит Клинков» (wdbc-bwf9).
 *
 * Отличается от обычного Парирования только тем, что отменяет: не попадание, а
 * эффекты психосилы целиком (Книга Жаб-Псайкеров: «При успешном парировании
 * эффекты психосилы нивелируются»). Poor.Q ноктиковый щит развеивает частично —
 * снижает эPR за каждый успех, и тогда сила не отменена, а ослаблена.
 *
 * Порог тот же самый — parryProfile выше, один расчёт на оба вида Парирования.
 * Парируем ИМЕННО тем предметом, который разрешён книгой (tool), а не «надетым
 * рукопашным»: у варлока в другой руке может быть что угодно.
 *
 * Излишек Успехов в пул Избегания НЕ банкуется: пул книги (стр. 12) — про
 * попадания атак того же противника, а психосила попаданий не раздаёт.
 */
export async function _performPsychicParry(actor, { powerName = "", ePR = 0, extraMod = 0 } = {}) {
  // Ярость: Парирование открывает только Боевой Гнев (rules/rage-behavior.mjs); Реакция не тратится.
  if (await rageAvoidanceRefusal(actor, "parry", "Парирование психосилы")) return;
  const { ok, tool, weakens, reason } = canParryPsychic(actor);
  if (!ok) {
    return postTestCard(actor, {
      icon: rollIcon("sword"), title: `Парирование психосилы — ${esc(actor.name)}`, actorUuid: actor.uuid,
      outcome: `<span class="roll-failure">${rollIcon("ban","#ff6b6b")}Парировать психосилу нечем: ${esc(reason)}.</span>`
    });
  }

  const { wsTotal, balance, balanceMod, threshold, modParts } = parryProfile(actor, extraMod, tool);
  if (balanceMod === null) {
    return postTestCard(actor, {
      icon: rollIcon("sword"), title: `Парирование психосилы — ${esc(actor.name)}`, actorUuid: actor.uuid,
      outcome: `<span class="roll-failure">${rollIcon("ban","#ff6b6b")}Этим предметом нельзя парировать (Баланс ${balance >= 0 ? "+" : ""}${balance}).</span>`
    });
  }

  if (!(await spendReaction(actor, { forDefense: true }))) return _noReactionCard(actor, "Парирование психосилы");

  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const { success: passed, deg, label: fateLabel } = avoidOutcome(actor, rv, threshold);
  if (fateLabel) modParts.push(fateLabel);
  const { negated, ePRLeft, drop } = psychicParryOutcome(passed, deg, weakens, ePR);

  let outcomeHtml;
  if (!passed) {
    outcomeHtml = `<span class="roll-failure">Парирование провалено — ${deg} ${_degWord(deg)}. Психосила действует полностью.</span>`;
  } else if (negated) {
    outcomeHtml = `<span class="roll-success">Парирование успешно — ${deg} ${_degWord(deg)}! Эффекты психосилы нивелированы.</span>`;
  } else {
    outcomeHtml = `<span class="roll-failure">${rollIcon("warn","#ffb84d")}Парирование успешно — ${deg} ${_degWord(deg)}, но щит развеивает не полностью: эPR ${ePR} − ${drop} = <b>${ePRLeft}</b>. Психосила действует ослабленной.</span>`;
  }

  return postTestCard(actor, {
    icon: rollIcon("sword"),
    title: `Парирование психосилы${powerName ? ` «${esc(powerName)}»` : ""} — ${esc(actor.name)}`,
    actorUuid: actor.uuid,
    threshold: rollStatLine({ label: "WS", base: wsTotal, parts: modParts, threshold, rv }),
    lines: [`<div style="font-size:0.82em;color:#5a4a30;margin-bottom:2px;">Чем парирует: ${esc(tool.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})${weakens ? " — Poor.Q: развеивает частично" : ""}</div>`],
    outcome: outcomeHtml
  }, { rolls: [roll] });
}

/**
 * Сжатие (мутация Compression, wdbc-1rno, стр. текста мутации) — реактивная
 * АЛЬТЕРНАТИВА Уклонению/Парированию для ОДНОГО попадания в конечность/
 * голову: тратит Реакцию (тот же гейт, что Уклонение/Парирование), БЕЗ
 * броска, всегда нивелирует ровно это попадание — книга не даёт теста,
 * просто «может втянуть эту часть тела». `location` — метка HIT_LOCATIONS
 * (constants/combat.mjs: «Голова»/«П. Рука»/«Л. Рука»/«П. Нога»/«Л. Нога»),
 * читается из карточки атаки (attack-card.mjs::defenseSection передаёт её
 * кнопке через data-атрибут, сама карточка Foundry-документов не касается —
 * доступность способности проверяется здесь, не на этапе рендера).
 *
 * Не смоделировано намеренно — см. шапку rules/compression.mjs: зрение при
 * втянутой Голове, мобильность при втянутых Ногах, выпуск удерживаемого
 * оружия из втягиваемой Руки — только чат-заметки, без числа/автоснятия.
 */
export async function _performCompression(actor, location, attackerUuid = "", attackId = "") {
  const rollMode = game.settings.get("core", "rollMode");
  if (!hasRuleFlag(actor, COMPRESSION_CAPABILITY)) {
    return ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("shield")}Сжатие — ${esc(actor.name)}</div>
          <div class="roll-outcome">
            <span class="roll-failure">${rollIcon("ban","#ff6b6b")}У цели нет мутации «Сжатие» (Compression).</span>
          </div>
        </div>`
    }, rollMode));
  }
  if (await rageAvoidanceRefusal(actor, "evade", "Сжатие")) return;
  if (!(await spendReaction(actor, { forDefense: true, attackId }))) return _noReactionCard(actor, "Сжатие");

  const current = actor.getFlag("warhammer-dbc", "compressedParts") ?? [];
  const updated = retractPart(current, location);
  await actor.update({ "flags.warhammer-dbc.compressedParts": updated });

  const notes = [];
  if (location === "Голова") notes.push("лишается зрения (но не слуха), пока голова не разложена обратно");
  if (location === "П. Нога" || location === "Л. Нога")
    notes.push("мобильность снижена, пока нога не разложена обратно (величина — на усмотрение МИ)");
  if (location === "П. Рука" || location === "Л. Рука")
    notes.push("оружие/инструмент в этой руке пришлось выпустить (снимите/переместите вручную)");
  if (allLimbsCompressed(updated))
    notes.push("все конечности втянуты — помещается в пространства, слишком малые для обычных людей/космодесантников");

  // Кнопки «Разложить», по одной на каждую СЕЙЧАС втянутую часть (не только
  // ту, что втянута этим кликом — прошлые попадания могли втянуть другие).
  // data-actor-uuid на корне карточки — тот же приём, что уже несёт
  // _performParry для кнопки Контратаки (не полагаться на «выбранный
  // токен», карточка может открыться спустя ходы после самого Сжатия).
  const extendBtns = updated.map(loc => `
      <button class="wh-extend-btn" type="button" data-location="${loc}"
        title="Полудействие: разложить эту часть тела обратно (экономика действий не отслеживается — отыгрывается вручную)">
        Разложить ${loc}
      </button>`).join("");

  await postTestCard(actor, {
    icon: rollIcon("shield"), title: `Сжатие — ${esc(actor.name)}`, actorUuid: actor.uuid,
    outcome: `<span class="roll-success">Втягивает ${location} в торс (вместе с бронёй/снаряжением на ней) — попадание нивелировано.</span>`,
    sections: [
      notes.length ? `<div class="roll-defense-note">${notes.join("; ")}.</div>` : "",
      `<div class="roll-defense-section">${extendBtns}</div>`
    ]
  });
}

/**
 * Разложить одну втянутую часть тела обратно (за полудействие, книга) —
 * кнопка «Разложить» в карточке самого Сжатия выше (data-actor-uuid на
 * корне карточки, тот же приём, что у Контратаки после Парирования).
 * Экономика полудействия НЕ отслеживается системой — тот же принцип, что у
 * Pure Form/Mist Transformation, отыгрывается вручную.
 */
export async function _performExtendBodyPart(actor, location) {
  const current = actor.getFlag("warhammer-dbc", "compressedParts") ?? [];
  if (!current.includes(location)) return;
  const updated = extendPart(current, location);
  await actor.update({ "flags.warhammer-dbc.compressedParts": updated });
  await postTestCard(actor, {
    icon: rollIcon("shield"), title: `Сжатие — ${esc(actor.name)}`,
    outcome: `<span class="roll-success">Раскладывает ${location} обратно (полудействие).</span>`
  }, { sound: false });
}

/**
 * Ethereal Swarm / Эфирная Стая (wdbc-1rno, Дар Тзинч) — реактивное
 * поглощение ОДНОГО попадания призрачным Крикуном: тест Cor+0, НЕ через
 * spendReaction (книга прямо оговаривает «не тратит Реакций», в отличие от
 * Сжатия). Стая призывается отдельной kind:"script" записью самого предмета
 * (rules/ethereal-swarm.mjs::summonSwarm) — здесь только чтение остатка и
 * бросок.
 */
export async function _performEtherealSwarm(actor, attackerUuid = "") {
  const worldTime = game.time.worldTime;
  const swarm = activeSwarm(actor, worldTime);
  if (!swarm) {
    return ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("warp")}Эфирная Стая — ${esc(actor.name)}</div>
          <div class="roll-outcome">
            <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Стая не призвана, пуста или истёк срок.</span>
          </div>
        </div>`
    }, game.settings.get("core", "rollMode")));
  }

  const cor = Number(actor.system?.corruption?.value) || 0;
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const { success, deg: dof } = testOutcome(rv, cor);
  if (success) await consumeSwarmScreamer(actor);

  await postTestCard(actor, {
    icon: rollIcon("warp"), title: `Эфирная Стая — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Cor", base: cor, threshold: cor, rv }),
    outcome: success
      ? `<span class="roll-success">Успех — Крикун (осталось ${swarm.count - 1}) принимает попадание на себя и изгоняется в Варп. Попадание нивелировано.</span>`
      : `<span class="roll-failure">Провал — ${dof} ${_degWord(dof)}, Крикун не успевает обрести реальность. Попадание проходит как обычно.</span>`
  }, { rolls: [roll] });
}

/** Отбить Выстрел, 5+ Успехов: урон отбитой гранаты по тому, кто её метнул; с Blast — кнопка шаблона. */
export async function deflectedGrenadeHtml(actor, grenade, attacker, rolls = []) {
  const sys = grenade?.system;
  if (!sys?.damage || !attacker) return "";
  const blast = Number(aggregateAuto(resolveWeaponProps(grenade)).blastRating) || 0;
  const roll = await new Roll(String(sys.damage)).evaluate();
  rolls.push(roll);
  const tmpl = blast
    ? `<button class="wh-place-template-btn" type="button" data-shape="circle" data-meters="${blast}">Шаблон Взрыва (${blast} м)</button>` : "";
  return `<div class="roll-defense-section">${tmpl}
    <button class="wh-apply-dmg-btn" type="button" ${blast ? "" : `data-force-target="${esc(attacker.uuid)}"`}
      data-damage="${roll.total}" data-penetration="${Number(sys.penetration) || 0}" data-damage-type="${esc(sys.damageType || "impact")}"
      data-damage-subtype="${esc(sys.damageSubtype || "")}" data-hit-location="Торс" data-blast="${blast}"
      data-weapon-name="${esc(grenade.name)}" data-attacker="${esc(actor.name)}" data-attacker-uuid="${esc(actor.uuid)}">
      Граната обратно: ${roll.total} → ${blast ? "цели в шаблоне" : esc(attacker.name)}</button></div>`;
}
