// module/sheets/tabs/psychic.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Псайкана и Силы навигатора. Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { psyDurationFor, psyTimedState, psyTimedActive, PSY_TIMED_FLAG, combatOfCaster } from "../../rules/psy-duration.mjs";
import { psyVariantKind } from "../../rules/psy-variant-specs.mjs";
import { isTouchPower, touchUsedThisRound, PSY_TOUCH_FLAG } from "../../rules/psy-touch.mjs";
import { phenCardFx, noManifestBlocks } from "../../combat/psy-phen-fx.mjs";
import { CHOIR_FLAG, choirBonus, choirBlocksManifest } from "../../rules/psychic-choir.mjs";
import { SACRIFICE_FLAG, sacrificeEprBonus, sacrificeIgnoresPhenomena } from "../../rules/sacrifice.mjs";
import { hitLocation as rollHitLocation, locationForHit } from "../../combat/attack-outcome.mjs";
import { psyResistDataset } from "../../rules/psy-resist.mjs";
import { hasUnnaturalCharacteristic } from "../../rules/unnatural-characteristic.mjs";
import { isAstartes } from "../../rules/legacy-weapon.mjs";
import { isDaemonActor } from "../../rules/predicates.mjs";
import { corpusConversionMode, corpusBonusSuccesses } from "../../rules/psy-matrix.mjs";
import { applyCharDamage } from "../../combat/char-damage.mjs";
import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { tokensWithinRadius } from "../../rules/aoe-target.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { hasRuleFlag } from "../../rules/flags.mjs";
import { owlFeatherBonus, OWL_FEATHER_BONUS, churningStreamPhenomena } from "../../rules/runic-weave.mjs";
import { corruptionSaturated } from "../../rules/corruption-thresholds.mjs";
import { isEnunciation } from "../../rules/enunciation.mjs";
import { armedForceRod } from "../../rules/force-rod.mjs";
import { applyBloodScript, churningStreamNear, labyrinthButtonsHtml, blackTongueButtonsHtml } from "../../combat/runic-weaves.mjs";
import { isPossessedByParasite } from "../../rules/parasite-trait.mjs";
import { isMentalActionBlocked, itemHasName } from "../../rules/predicates.mjs";
import { rageBlocksMental } from "../../rules/rage.mjs";
import { requiredMarks, MARK_LABELS } from "../../constants/talent-requirements.mjs";
import { dreadnoughtOf, hasOsirisMatrix } from "../../rules/dreadnought.mjs";
import { highSorceryManifestBlocked } from "../../rules/perfect-sorcerer.mjs";
import { focusQualityEffect, focusRollResult, activeFocusItem } from "../../rules/psy-focus.mjs";
import { leadCageFocused, leadCagePhen } from "../../rules/psychic-gear.mjs";
import { nullRodHeld } from "../../rules/tool-auras.mjs";
import { spiresNear, spirePhenBonus, explodeSpires } from "../../combat/crystal-spire.mjs";
import { anchorOver, anchorPushGate } from "../../combat/tizcan-anchor.mjs";
import { anchorSuppressesPhenomena } from "../../rules/tizcan-anchor.mjs";
import { glimmerGate, glimmerOn } from "../../combat/glimmerstone.mjs";
import * as psyGear from "../../combat/psychic-gear.mjs";
import { PSY_NATURES, PSY_MODES, PSY_PATHS, PSY_POWER_TYPES, PSY_ACTIONS, subPathTotals } from "../../constants/psyker.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { getPhenomenon, getPeril } from "../../constants/psyker-tables.mjs";
import { rollPeril, psychicEchoButtonHtml } from "../../combat/rubric-sorcerer.mjs";
import { calmWarpButtonsHtml } from "../../combat/calm-warp.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { _degWord, resolveCharFormula, esc } from "../../helpers/utils.mjs";
import { resolveWeaponPropsList, buildTargetEffectButtons, buildPropertyChatBlock,
         aggregateAuto, applyDamageDiceMods, resolvePropRatings, resolvePropRating,
         filterPropsBySuccesses } from "../../combat/weapon-properties.mjs";
import { attackThreshold } from "../../combat/attack-threshold.mjs";
import { psychicHitCount } from "../../combat/attack-outcome.mjs";
import { rollExtremeDamage } from "../../combat/attack.mjs";
import { triggerAttackAnimation } from "../../integrations/autoanimations.mjs";
import { ruleRollModsHtml, ruleRerollsHtml } from "../../rules/roll-mods.mjs";
import { rollD100WithReroll } from "../../rules/test-kind-widget.mjs";
import { syncItemEffectsDisabled } from "../../apps/effects.mjs";
import { autoModsTotal, autoTestMods } from "../../rules/roll-mods.mjs";
import { nailsForcePeril } from "../../rules/khorne-berserker.mjs";
import { resolveTest } from "../../rules/resolve-test.mjs";
import { getPsychicVessel, familiarPathBlock } from "../../rules/psychic-vessel.mjs";
import { manifestEprFlags, safeModeEpr, CHILD_OF_THE_WARP_PUSH_BONUS, disciplineEprBonus, psiAmplifier, aetherVeinsActive, psyDamagePR, signedMod } from "../../rules/psyker.mjs";
import { techniqueFocusFor, TECHNIQUE_FOCUS_TEST_BONUS, TECHNIQUE_FOCUS_PHEN_MOD,
         psychicSpiteApplies, hasPsychicSpite, normalizeSpiteChoice, PSYCHIC_SPITE_BONUS,
         manifestPrCeiling, RESURGENCE_FLAG,
         hasWarpWhisper, warpWhisperPenalty, hasInnumerations, innumerationsMod,
         hasFavouredByTheWarp, hasWarpConduit, WARP_CONDUIT_FORMULA, WARP_CONDUIT_PHEN_MOD,
         hasTechniqueFocus, hasPsychicPrecision, isPsychicShooting, precisionCost,
         PRECISION_COST, channelOutcome, isSignaturePower, signatureTalent, signatureToggle,
         hasFastWeaving, SIGNATURE_FLAG } from "../../rules/psyker-talents.mjs";
import { manifestActionPlan, payManifestAction, fastWeavingGateNow, signatureFreeHtml, weaveFluid, restoreFluidWeavePoint }
  from "../../combat/psyker-pools.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { spendCapabilityCost } from "../../combat/capability-cost.mjs";
import { isEncounterActive } from "../../combat/action-economy.mjs";
import { markCardOnce } from "../../combat/card-once.mjs";
import { gazeIntoAbyssReduction } from "../../rules/defiance-talents.mjs";
import { hasRuneMagic, runeMax, runeValue, runeCostForPower, runeCostTotal,
         runeStrikeMax, runeStrikeRefund, runeUpdate,
         RUNE_STRIKE_COST, isRuneLearned, hasImprovisedRune,
         runeLearnInfo, improvisedRuneCostUpdates,
         preparedRuneDiscount, markPreparedRuneUsed } from "../../rules/sigillite-runes.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../../helpers/test-card.mjs";
import { stripEffectOverrides } from "../../helpers/effect-overrides-submit.mjs";
import { bluntedCasterTest } from "../../rules/blunted.mjs";
import { applyMentalRage } from "../../combat/mental-rage.mjs";
import { arcExtraAttrs } from "../../rules/arc-extra.mjs";
import { leftSustainRange } from "../../rules/psy-range.mjs";
import { measureTokens } from "../../combat/tactical-map.mjs";
import { mechRollData } from "../../rules/mech-formula.mjs";
import { runForceBladeShop } from "../../apps/force-blade-choice.mjs";
import { runPsychicSummon } from "../../apps/telekinetic-blades.mjs";
import { charDamageButtonHtml } from "../../combat/char-damage-button.mjs";
import { voidBlocksPower, isIndirectPower } from "../../rules/null-zones.mjs";
import { hasWoundInReality, woundAuraPhenMod, woundFreeToggleGate, WOUND_FREE_FLAG } from "../../rules/wound-in-reality.mjs";
import { setWoundFree } from "../../combat/wound-in-reality.mjs";
import { sustainOffPatch } from "../../combat/psychic-sustain.mjs";
import { warpLockBlocksManifest } from "../../rules/warp-lock.mjs";
import { hasPsychicLocus, locusUsable } from "../../rules/psychic-locus.mjs";
import { locusHere, spendPsychicLocus } from "../../combat/psychic-locus.mjs";
import { warpLockButtonsHtml, applyWarpLock, resetWarpLockHour, clearWarpLockMark } from "../../combat/warp-lock.mjs";
// Элитные архетипы-псайкеры (Архимаг, Дикий Псайкер, Чернокнижник, Кенетаи…): точки окна манифестации.
import { powerVeilGate, powerVeilMessage } from "../../rules/veil-steps.mjs";
import { eliteManifestGate, eliteManifestEpr, vampirePhenomenon, eliteManifestRoll, eliteExtraPeril, eliteManifestAfter, eliteShotShape } from "../../combat/psyker-elite-hooks.mjs";
import { innerEyeActiveNow, innerEyePsyniscience } from "../../combat/archmagus.mjs";
import { highRitualistKey } from "../../rules/warlock-talents.mjs";
import { toggleSightMask, isSightMaskOn } from "../../apps/sight-overlay.mjs";
import { psyTailOf, psyTailPhenomena, psyTailRawProps, psyTailShockingMod, withTestMod, psyTailEffectProps, psyTailTerrain,
         psyBlockedLeft, lifeLeechProfile, lightningBoltHaywire, psyTailGate, deathgripBonus,
         DEATHGRIP_MODES, PSY_INDIRECT_DAMAGE, PSY_HIT_EFFECTS, choirTarget } from "../../rules/psy-tails.mjs";
import { psyFieldOf } from "../../rules/psy-fields.mjs";
import { otherFate, sphereProps } from "../../rules/psy-arms.mjs";
import { psyHitAttrs, psyTailAttrs, psyHitData, psyTailCardHtml, psyTailOnSuccess, windOfChaosType, askLightningHaywire,
         LAST_SOUL_BURN_FLAG } from "../../combat/psy-tails.mjs";
import { psyBodyGate } from "../../rules/psy-body.mjs";
import { psyBodyAttempt } from "../../combat/psy-body.mjs";
import { woundLevel } from "../../rules/wound-tier.mjs";
import { fatiguePenalty } from "../../rules/situational.mjs";
import { actorPatronKey } from "../../rules/talent-targets.mjs";
import { hasLinger } from "../../combat/weapon-properties.mjs";
import { parseRangeMeters } from "../../rules/psy-range.mjs";
import { testOutcome } from "../../rules/roll-outcome.mjs";
import { isAstralTelepathy, warpEffectByRoll } from "../../rules/astropathy.mjs";
import { actorsInPlay } from "../../rules/psy-casters.mjs";

/**
 * Через что кастуется психосила. Прорицание (divination) — через навык
 * Псинаука; также явный выбор testChar="psyniscience" использует навык.
 * Иначе — характеристика (WP/Int/Per/Fel).
 */
export function resolvePsyCastAttr(actor, sys) {
  // Высший Ритуалист (Чернокнижник): I вместо W или P, если I выше.
  // Одарённый Варпом: тест Навыком вместо Характеристики (rules/warp-gifted.mjs).
  const bySkill = String(sys.testChar || "").startsWith("skill:") ? String(sys.testChar).slice(6) : "";
  if (bySkill) return { key: bySkill, val: actor.system.skills?.[bySkill]?.total ?? -20, abbr: SKILLS_DEF[bySkill]?.label ?? bySkill };
  let key = highRitualistKey(actor, sys.testChar || "wp");
  if (sys.discipline === "divination" && (key === "per" || !sys.testChar)) key = "psyniscience";
  if (key === "psyniscience") {
    return { key, val: actor.system.skills?.psyniscience?.total ?? -20, abbr: "Псинаука" };
  }
  // Техномантия: «Logic(I) вместо W» (06-07, стр. 223) — Навык, не голая I.
  if (/^(technomancy$|Техномантия)/.test(sys.discipline ?? "") && key === "int") {
    const logic = actor.system.skills?.logic?.total;
    return { key: "logic", val: logic ?? ((actor.system.characteristics?.int?.total ?? 0) - 20), abbr: "Логика" };
  }
  if (key === "cor") {
    // Психотест на Порчу (колдовство/демонология): бросок против значения Порчи.
    return { key, val: actor.system.corruption?.value ?? 0, abbr: "Порча" };
  }
  return {
    key,
    val:  actor.system.characteristics?.[key]?.total ?? 0,
    abbr: CHARACTERISTICS[key]?.abbr ?? key.toUpperCase()
  };
}

/**
 * Саркофаг Дредноута (стр. 57): «не может манифестировать и поддерживать
 * психосилы», пока на его Дредноуте не стоит Матрица Осирис (стр. 58) —
 * она снимает запрет ценой −3 к тПР пилота (сам штраф — эффект предмета,
 * не этой возможности, здесь не считается).
 */
export function sarcophagusBlocksPsychicPowers(actor) {
  if (!hasRuleFlag(actor, "sarcophagus.noPsychicPowers")) return false;
  const dread = dreadnoughtOf(actor?.uuid, game.actors ?? []);
  return !hasOsirisMatrix(dread?.items ?? []);
}

/**
 * Метка Бога, которой не хватает для этой психосилы (wdbc-k1q4), — или null.
 *
 * Книга держит Метку отдельным гейтом от Покровительства и проверяет её НЕ
 * ТОЛЬКО при изучении: «Если псайкер теряет Метку, он также лишается
 * возможности использовать психосилы, требующие её, но не забывает их и может
 * в будущем вернуть к ним доступ, если получит Метку обратно» (корбук,
 * «V. ПСАЙКАНА → МЕХАНИКА»). Поэтому проверка стоит на манифестации, а не
 * только на карточке: пороги PR и Характеристик так себя не ведут.
 */
export function missingMarkForPower(actor, item) {
  for (const key of requiredMarks(item?.system?.requirement)) {
    if (!hasRuleFlag(actor, `mark.${key}`)) return { key, label: MARK_LABELS[key] || key };
  }
  return null;
}

/**
 * Изучение Руны конкретной психосилы (wdbc-exjp, Sigillite Magic, стр. 101-102):
 * «Псайкер получает возможность изучить Руну любой психосилы, кроме
 * Божественных и Либрариума, за 50 опыта… Чтобы изучить руну псайкер должен
 * иметь минимально требуемый бPR, указанный в требованиях психосилы».
 *
 * Тот же приём, что и покупка Элитного архетипа (apps/elite-buy.mjs): цена
 * пишется на САМ предмет (item.system.runeLearnCost — суммируется в
 * system.experience.spentPsy автоматически, rules/character.mjs), а не
 * списывается напрямую с experience.current. Нехватка опыта/бPR — вопрос
 * ГМу («в долг» бывает за столом), а не жёсткий запрет; запрещённая
 * дисциплина без «Прометеева Огня» — жёсткий запрет книги, кнопка вовсе не
 * должна была вызваться (sheet-helpers.mjs её не показывает), но проверка
 * дублируется здесь на случай прямого вызова.
 */
export async function learnSigilliteRune(actor, item) {
  if (!hasRuneMagic(actor) || isRuneLearned(item)) return;
  const info = runeLearnInfo(actor, item);
  if (!info.allowed) {
    ui.notifications.warn(
      `«${item.name}»: Руну Божественной психосилы/Либрариума нельзя изучить без Таланта ` +
      "«Prometheus Fire / Прометеев Огонь».");
    return;
  }
  if (info.prBlocked) {
    const ok = await Dialog.confirm({
      title: `${item.name}: не хватает бPR`,
      content: `<p>Книга требует минимум бPR <b>${item.system.prRequired}</b> для изучения этой Руны, ` +
        `у персонажа бPR <b>${actor.system.psyker?.rating || 0}</b>. Изучить всё равно?</p>`
    });
    if (!ok) return;
  }
  const exp = actor.system.experience ?? {};
  const current = Number(exp.current) || 0;
  if (info.cost > current) {
    const ok = await Dialog.confirm({
      title: `${item.name}: не хватает опыта`,
      content: `<p>Руна стоит <b>${info.cost}</b>${info.forbidden ? " (в т.ч. +50 за «Прометеев Огонь»)" : ""}, ` +
        `свободно <b>${current}</b>. Изучить всё равно?</p>`
    });
    if (!ok) return;
  }
  await item.update({ "system.runeLearned": true, "system.runeLearnCost": info.cost });
  // Журнал опыта (apps/xp-log.mjs) — та же запись, что у Элитного архетипа
  // (apps/elite-buy.mjs): сумма не влияет на experience.current напрямую (её
  // считает автосумма spentPsy выше), это только читаемая история трат.
  const log = Array.isArray(exp.log) ? foundry.utils.deepClone(exp.log) : [];
  log.push({ at: Date.now(), amount: -info.cost, kind: "spend",
             reason: `Руна Сигиллитов «${item.name}»${info.forbidden ? " (Прометеев Огонь)" : ""}` });
  await actor.update({ "system.experience.log": log });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p><b>Руна изучена:</b> ${esc(item.name)} — потрачено <b>${info.cost}</b> опыта.</p>`
  });
}

/**
 * @param {object} [extraOpts]  доливается в opts executePsychotest — напр.
 *   onResult({success, deg, ePR}) у Огня Души (module/combat/soulfire.mjs).
 */
/**
 * Виден ли Путь Силы этому псайкеру в окне манифестации. Путь с `flag`
 * (Руны Сигиллитов) — только носителю возможности; Путь с `talent`
 * (Инкантация, Медитация, Телесная Конверсия, Жертва) — только тому, у кого
 * этот Талант есть: «Псайкер может использовать Путь Силы …» — без Таланта
 * Путь закрыт. Остальные Пути видны всем, как и прежде.
 */
export function pathAvailable(actor, path) {
  if (path?.flag && !hasRuleFlag(actor, path.flag)) return false;
  // Телесная Конверсия: «Укрепленная плоть Астартес, эфемерные тела демонов…» — не способны.
  // Матрица Тантал (стр. 224) открывает путь Астартес, Одержимым и Демонхостам (rules/psy-matrix.mjs).
  if (path?.corpusConversion && !corpusConversionMode(actor, { astartes: isAstartes(actor), daemon: isDaemonActor(actor) }).allowed) return false;
  if (path?.talent && ![...(actor?.items ?? [])].some(i =>
    (i?.type === "talent" || i?.type === "trait") && itemHasName(i, path.talent))) return false;
  return true;
}

export function showManifestDialog(actor, item, extraOpts = {}) {
  // Энунциация (core-9) не манифестируется окном: её «произносят» без теста (combat/enunciation.mjs).
  if (isEnunciation(item)) return import("../../combat/enunciation.mjs").then(m => m.speakEnunciation(item));
  // Духовное Иссушение (Варп-Прорыв, книга стр. 292): час без манифестаций (combat/psy-phen-fx.mjs).
  if (noManifestBlocks(actor)) {
    ui.notifications.warn(`«${item.name}»: Духовное Иссушение — псайкер не может манифестировать психосилы в течение часа.`);
    return;
  }
  // Нуль Жезл (core стр. 261): «Персонаж, который держит в руках Нуль Жезл не может манифестировать психосилы».
  const rod = nullRodHeld(actor);
  if (rod) {
    ui.notifications.warn(`«${item.name}»: в руках ${rod.name} — манифестировать нельзя.`);
    return;
  }
  // Психический Хор (книга стр. 291): Хорист, связанный с Хормейстером, не манифестирует.
  const choirMaster = choirBlocksManifest(actor, actorsInPlay());
  if (choirMaster) {
    ui.notifications.warn(`«${item.name}»: ${actor.name} — Хорист в Хоре «${choirMaster.name}», манифестировать нельзя, пока связь не разорвана.`);
    return;
  }
  // Варп-Замок (rules/warp-lock.mjs): до начала следующего Хода персонаж не псайкер и манифестировать не может.
  if (warpLockBlocksManifest(actor)) {
    ui.notifications.warn(`«${item.name}»: Варп-Замок — до начала следующего Хода вы не псайкер и не можете манифестировать психосилы.`);
    return;
  }
  // Пустота Парии (rules/null-zones.mjs): психосилы в ауре развеиваются —
  // кроме Непрямых. Отказ до окна манифестации, фокус не бросается.
  if (voidBlocksPower(actor, item)) {
    ui.notifications.warn(`«${item.name}»: в Пустоте Парии психосилы развеиваются (кроме Непрямых).`);
    return;
  }
  if (sarcophagusBlocksPsychicPowers(actor)) {
    ui.notifications.warn("Саркофаг Дредноута: манифестация психосил заблокирована (нужна Матрица Осирис).");
    return;
  }
  const noMark = missingMarkForPower(actor, item);
  if (noMark) {
    ui.notifications.warn(
      `«${item.name}» требует Метку ${noMark.label}. Без Метки психосила не манифестируется — ` +
      "она не забыта, доступ вернётся вместе с Меткой (корбук, Псайкана).");
    return;
  }
  // Высшее Колдовство — книжный запрет манифестации для не-Хаоситов
  // (rules/perfect-sorcerer.mjs). По Покровительству здесь НЕ отказываем:
  // книга сохраняет право применять за тем, кто выучил силу раньше, чем
  // обрёл Покровителя.
  if (highSorceryManifestBlocked(actor, item.system?.discipline)) {
    ui.notifications.warn(
      `«${item.name}»: психосилы Высшего Колдовства манифестируют только псайкеры-хаоситы ` +
      "(корбук, запись дисциплины).");
    return;
  }
  // Мононить «Поцелуй Мимика» (Volunteer Actor/Доброволец Актёр, wdbc-ux8a):
  // за доп. 10 сек/1м мононити персонаж лишается возможности манифестировать
  // психосилы/техночудеса — тот же гейт-приём, что Высшее Колдовство выше.
  if (actor.system.conditions?.mimicWireBlocksPowers) {
    ui.notifications.warn(`«${item.name}»: мононить блокирует манифестацию психосил.`);
    return;
  }
  // Parasite/Паразит (Трейт — общий, wdbc-ux8a): хост под полным контролем
  // паразита «не может использовать психосилы» — тот же гейт-приём.
  if (isPossessedByParasite(actor)) {
    ui.notifications.warn(`«${item.name}»: тело под контролем паразита — собственные психосилы недоступны.`);
    return;
  }
  // Ментальное действие (стр. 12, wdbc-x1nz.2.32): «не может быть проведено,
  // когда разум расфокусирован (пьян/галлюцинирует/в Ярости)» — тот же
  // гейт-приём, что у мононити/Паразита выше.
  if (isMentalActionBlocked(actor)) {
    // Ярость называем отдельно: «Псайкеры не способны манифестировать психосилы, находясь в Ярости»
    // (Frenzy); снимает запрет Талант Холодная Ярость — с ним манифестация идёт со штрафом −10 на психотест.
    ui.notifications.warn(rageBlocksMental(actor)
      ? `«${item.name}»: в Ярости разум расфокусирован — псайкер не может манифестировать психосилы (Талант Холодная Ярость / Cold Fury разрешает, со штрафом −10 на психотесты).`
      : `«${item.name}»: разум расфокусирован (Ярость/Галлюцинации/Опьянение) — манифестация недоступна (стр. 12).`);
    return;
  }
  const sys      = item.system;
  const psy      = actor.system.psyker || {};
  const isEldar  = hasRuleFlag(actor, "psyker.ancientMastery");
  // Аэльдари всегда используют Природу «Древнее Мастерство» — флаг из данных
  // расы (module/rules/library/aeldari.mjs), не сравнение имени расы.
  const nature   = isEldar ? "ancientMastery" : (psy.class || "bound");
  // Манифест. PR (mPR) — свободный выбор от 1 до текущего Пси-Рейтинга (тPR),
  // стр. 289: тPR = бPR −1 за каждую поддерживаемую силу, а эPR можно снижать
  // «на любое значение до минимума в 1». `prRequired` — требование ИЗУЧЕНИЯ
  // силы («кроме требований»), а не нижняя граница манифестации, поэтому
  // список не должен им ограничиваться.
  // Потолок mPR: тPR, а у Необременённого (на свою силу) и при действующем
  // Психическом Возрождении — бPR (rules/psyker-talents.mjs::manifestPrCeiling).
  // Возрождение, ещё не включённое, добавляет верхние пункты за Очко Бесчестия.
  const ceiling  = manifestPrCeiling(actor, item, { combatId: isEncounterActive() ? game.combat.id : null });
  const maxPR    = ceiling.max;
  const minPR    = 1;
  const cast     = resolvePsyCastAttr(actor, sys);
  const charAbbr = cast.abbr;
  const charVal  = cast.val;

  let prOptions = "";
  const top = Math.max(1, maxPR);
  const listTop = ceiling.canResurge ? Math.max(top, Number(psy.rating) || 0) : top;
  for (let p = minPR; p <= listTop; p++)
    prOptions += `<option value="${p}" ${p === top ? "selected" : ""}>${p}${(ceiling.canResurge && p > maxPR) ? " — Психическое Возрождение (−1 ОБ)" : ""}</option>`;
  // тPR 0 — новые силы манифестировать нельзя (стр. 289) — кроме Возрождения.
  const prWarn = maxPR <= 0 && !ceiling.canResurge
    ? `<div class="pm-warn">тPR = 0 (все ${psy.sustain || 0} PR уходят на поддержание) — новые психосилы манифестировать нельзя.</div>`
    : (ceiling.ignored === "electrodrain"
      ? `<div class="pm-note">Электропоглощение: поддержание Фульминации тPR не снижает — доступно ${ceiling.max} (без него ${ceiling.normal}).</div>`
      : ceiling.ignored === "unburdened"
      ? `<div class="pm-note">Необременённый: поддержание (${psy.sustain || 0}) не снижает тPR для «${esc(item.name)}» — доступен весь бPR ${ceiling.max}.</div>`
      : ceiling.ignored === "resurgence"
      ? `<div class="pm-note">Психическое Возрождение действует до начала следующего Хода — поддержание не снижает тPR (бPR ${ceiling.max}).</div>`
      : (psy.sustain ? `<div class="pm-note">тPR ${maxPR} = бPR ${psy.rating || 0} − ${psy.sustain} на поддержание.${ceiling.canResurge ? " Выше тPR — только Психическим Возрождением (−1 Очко Бесчестия, до начала следующего Хода)." : ""}</div>` : ""));

  // Путь с полем `flag` (Руны Сигиллитов, wdbc-fsl9) виден только тому, кому
  // возможность реально выдана. Все прочие Пути поля не несут, поэтому у
  // псайкера без Черты список остаётся ровно прежним.
  const pathOptions = Object.entries(PSY_PATHS)
    .filter(([, p]) => pathAvailable(actor, p))
    .map(([k, p]) =>
      `<option value="${k}"${p.req ? ` title="${esc(p.req)}"` : ""}>${p.label}${p.req ? " *" : ""}</option>`).join("");

  // ── Руны Сигиллитов ───────────────────────────────────────────────────────
  // Весь блок живёт под одним гейтом: нет Черты — нет ни строки в окне, ни
  // единого лишнего символа в разметке диалога.
  const runeMagic  = hasRuneMagic(actor);
  // wdbc-p2it: цена ниже уже со скидкой Заготовленной Руны, если она сейчас
  // применима к ЭТОЙ психосиле (выбрана на бой и первая манифестация ещё не
  // потрачена) — actor передан вторым аргументом, без него (как во всех
  // прочих вызовах системы) скидка не считалась бы вовсе.
  const runeBase   = runeMagic ? runeCostForPower(item, actor) : 0;
  const runeHave   = runeMagic ? runeValue(actor) : 0;
  const runeCap    = runeMagic ? runeMax(actor) : 0;
  const strikeMax  = runeMagic ? runeStrikeMax(actor, item) : 0;
  const preparedDiscount = runeMagic ? preparedRuneDiscount(actor, item) : 0;
  // wdbc-exjp: манифестация через ЭТОТ Путь ограничена изученными Рунами —
  // Импровизированная Руна снимает ограничение ценой урона, показанной ниже
  // заранее (реальное списание — только если игрок правда выберет этот Путь
  // и нажмёт «Психотест!», см. коллбэк кнопки).
  const runeLearned    = runeMagic ? isRuneLearned(item) : true;
  const canImprovise   = runeMagic ? hasImprovisedRune(actor) : false;
  const runeBlock  = !runeMagic ? "" : `
        <div class="pm-row">
          <label title="бPR психосилы × 2 (стр. 101-102)">Руны</label>
          <div class="pm-input pm-wide" style="border:none;background:none;">
            цена <b id="pm-rune-cost">${runeBase}</b> · есть <b>${runeHave}</b> из <b>${runeCap}</b>
          </div>
        </div>
        ${preparedDiscount > 0
          ? `<div class="pm-note">Заготовленная Руна: −${preparedDiscount} уже учтено в цене (первая манифестация «${esc(item.name)}» в этом бою).</div>` : ""}
        ${strikeMax > 0 ? `
        <div class="pm-row">
          <label title="Талант «Рунный Удар»: 4 Руны за +1 эPR, можно повторять">Рунный Удар</label>
          <select id="psy-rune-strike" class="pm-input">
            ${Array.from({ length: strikeMax + 1 }, (_, i) =>
              `<option value="${i}">${i ? `+${i} эPR (${i * RUNE_STRIKE_COST} Рун)` : "— нет —"}</option>`).join("")}
          </select>
        </div>` : `<input type="hidden" id="psy-rune-strike" value="0"/>`}
        ${runeHave < runeBase
          ? `<div class="pm-warn">Рун не хватает: нужно ${runeBase}, есть ${runeHave}.</div>` : ""}
        ${!runeLearned ? (canImprovise
          ? `<div class="pm-warn">Руна «${esc(item.name)}» не изучена — через этот Путь сработает только Импровизированной Руной: −1 непогл. Рана, −1 к Мод. S/A/W.</div>`
          : `<div class="pm-warn">Руна «${esc(item.name)}» не изучена — через этот Путь манифестировать нельзя. Изучите Руну (кнопка в таблице Психосил) или возьмите Талант «Improvised Rune / Импровизированная Руна».</div>`) : ""}
        <div class="pm-row pm-sigillite-subs" id="pm-sigillite-subs" style="display:none;">
          <label title="Книга (стр. 101-102): «может использовать механику всех следующих путей одновременно, псайкер может определять желаемые» — отметьте любую комбинацию, а не один Путь">Механики Пути</label>
          <div class="pm-input pm-wide" style="border:none;background:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;">
            <label style="display:flex;gap:4px;align-items:center;"><input type="checkbox" id="psy-sub-incantation"/> Инкантация (+1 эPR, +20 Феномен, действие→полное)</label>
            <label style="display:flex;gap:4px;align-items:center;"><input type="checkbox" id="psy-sub-meditation"/> Медитация (+3 эPR, концентрация)</label>
            <label style="display:flex;gap:4px;align-items:center;"><input type="checkbox" id="psy-sub-unholy"/> Нечестивые Символы (−10 к психотесту)</label>
          </div>
        </div>`;

  const profiles = sys.profiles || [];
  const variants = sys.variants || [];

  // Данные для живого предпросмотра порога/Феномена (клиентская сторона).
  const NATx = PSY_NATURES[nature] || PSY_NATURES.bound;
  const natData = {
    normalPhenMod: NATx.normalPhenMod || 0,
    pushBonusType: NATx.pushBonusType || "fixed",
    pushBonus:     NATx.pushBonus || 0,
    pushFormula:   NATx.pushFormula || "",
    pushChoiceMax: NATx.pushChoiceMax || 0,
    pushPhenType:  NATx.pushPhenType || "flat",
    pushPhenValue: NATx.pushPhenValue || 0
  };
  const pathData = Object.fromEntries(Object.entries(PSY_PATHS).map(([k, p]) => [k, {
    ePR: p.ePR || 0, testMod: p.testMod || 0, phenMod: p.phenMod || 0, dyn: p.dynamicTestMod || "",
    runeCost: !!p.runeCost, subPaths: p.subPaths || null
  }]));
  const dynBonus = { t: actor.system.characteristics?.t?.bonus ?? 0,
                     wp: actor.system.characteristics?.wp?.bonus ?? 0 };
  const powerMod = Number(sys.testMod) || 0;
  const variantMods = variants.map(v => Number(v.testMod) || 0);
  // Штрафы состояния тела — из конвейера (wdbc-kuun): область "power", как и
  // у прочих правил манифестации. Раньше считалась одна Усталость, а
  // выключенная броня и Перевес в психотест не доезжали.
  //
  // Именно autoMods, а НЕ collectTestMods: галочки правил у психотеста уже
  // есть свои (ruleRollModsHtml ниже) и приезжают отдельным числом из
  // диалога — общий сбор сложил бы их второй раз.
  const fatigue = autoModsTotal(resolveTest({ actor, kind: "power", power: item, char: cast.key === "logic" ? "int" : cast.key, targetActor: [...(game.user?.targets ?? [])][0]?.actor ?? null }).autoMods);
  // Сдержанность (Безопасный) и Дитя Варпа (Усиленный) — Таланты, меняющие эПР;
  // тот же расчёт, что в executePsychotest (rules/psyker.mjs), иначе окно и
  // бросок разошлись бы в числе.
  const eprTalents = manifestEprFlags(actor);
  // Таланты, меняющие манифестацию (rules/psyker-talents.mjs, Sahara 3-28): Фокус
  // Техники на ЭТУ силу, Психическая Злоба по Ненавистной цели, Варповый Шёпот,
  // Проводник Варпа. Строки окна — только у тех, у кого Талант есть.
  const techFocus = techniqueFocusFor(actor, item);
  const targetActors = [...(game.user?.targets ?? [])].map(t => t.actor ?? null);
  const spiteOk = psychicSpiteApplies(actor, targetActors);
  // Совиное Перо (руническая вязь, core-9): +15, если единственная цель несёт вязь с руной псайкера.
  const owlMod = owlFeatherBonus(actor, targetActors, hasRuleFlag);
  const whisper = hasWarpWhisper(actor);
  const conduit = hasWarpConduit(actor);
  // Быстрое Плетение (пачка I1): отдельный пул 2 ОД — строка окна есть только у носителя Таланта.
  const fwGate = hasFastWeaving(actor) ? fastWeavingGateNow(actor, item) : null;
  // Цена действия в бою и покрытие пулом Быстрого Плетения — тем же планом, что спишет executePsychotest:
  // Путь Силы двигает ступень, поэтому окно пересчитывает их при смене Пути (wirePsyManifestPreview).
  const apPreview = (path = "", subPaths = []) => {
    const plan = manifestActionPlan(actor, item, { path, subPaths, fastWeaving: true });
    const cover = plan.cover;
    if (plan.kind === "none") return { text: "", cover };
    if (plan.kind === "reaction") return { text: `Действие силы — Реакция: в бою стоит 1 Реакцию (есть ${Number(actor.system.reactions?.value) || 0}).`, cover };
    return { text: `Действие силы (${PSY_ACTIONS[plan.action] ?? PSY_ACTIONS.half}) в бою стоит ${plan.cost} ОД (есть ${Number(actor.system.actionPoints?.value) || 0}).`, cover };
  };
  const amp = psiAmplifier(actor);
  const psyMeta = { charVal, charAbbr, powerMod, natData, pathData, dynBonus, variantMods, isEldar, fatigue,
                    runeBase, techFocus, owlMod, apPreview, ...eprTalents,
                    // Паразитический Проводник и подобные: +эPR силам своей дисциплины.
                    discEpr: disciplineEprBonus(actor, item).bonus, ampEpr: amp.epr };
  const talentRows = [
    psyMeta.discEpr ? `<div class="pm-note">${esc(disciplineEprBonus(actor, item).labels.join(", "))} к эPR этой силы (дисциплина) — учтено.</div>` : "",
    amp.label ? `<div class="pm-note">${esc(amp.label)}: ${[amp.epr && `+${amp.epr} эPR`, amp.phen && `${signedMod(amp.phen)} к броску Феномена`,
      amp.peril && `${signedMod(amp.peril)} к броску Прорыва`, amp.filter && `+${amp.filter} к вашим тестам против своих Феноменов и Прорывов`,
      amp.hidden && "перед психотестом бросок W−30 на скрытие следов"].filter(Boolean).join(", ")} — учтено.</div>` : "",
    owlMod ? `<div class="pm-note">Совиное Перо: цель несёт вашу личную руну — +${OWL_FEATHER_BONUS} к психотесту — учтено.</div>` : "",
    techFocus ? `<div class="pm-note">Фокус Техники: +${TECHNIQUE_FOCUS_TEST_BONUS} к психотесту этой силы, ${TECHNIQUE_FOCUS_PHEN_MOD} к её Феноменам — учтено.</div>`
      : (hasTechniqueFocus(actor) ? `<div class="pm-note" style="opacity:.75;">Фокус Техники: выбранная сила записана в поле «Специализация» Таланта; для «${esc(item.name)}» не выбрана.</div>` : ""),
    spiteOk ? `
        <div class="pm-row">
          <label title="Психическая Злоба: на Ненавистном враге +${PSYCHIC_SPITE_BONUS} к эPR — в расчёте психотеста, или дальности, или Dmg и Pen (выбрать до психотеста)">Злоба (+${PSYCHIC_SPITE_BONUS} эPR)</label>
          <select id="psy-spite" class="pm-input pm-wide">
            <option value="">— нет —</option>
            <option value="test">в психотесте</option>
            <option value="range">в дальности</option>
            <option value="damage">в Dmg и Pen</option>
          </select>
        </div>`
      : (hasPsychicSpite(actor) ? `<div class="pm-note" style="opacity:.75;">Психическая Злоба: наведите таргет (T) на Ненавистного врага — появится выбор +${PSYCHIC_SPITE_BONUS} эPR.</div>` : ""),
    whisper ? `
        <div class="pm-row">
          <label title="Варповый Шёпот: уменьшить эPR на X, чтобы наложить −10×X на тесты Пси-Чутья для засекания силы">Шёпот (−эPR)</label>
          <select id="psy-whisper" class="pm-input">
            ${Array.from({ length: Math.max(1, Math.max(maxPR, Number(psy.rating) || 0)) }, (_, i) =>
              `<option value="${i}">${i ? `−${i} эPR → засекание ${warpWhisperPenalty(i)}` : "— нет —"}</option>`).join("")}
          </select>
        </div>`
      : "",
    (hasPsychicPrecision(actor) && isPsychicShooting(sys)) ? `
        <div class="pm-row">
          <label title="Психическая Точность: стрелковая сила — уменьшить эPR на ${PRECISION_COST.part}, чтобы выбрать часть тела попадания, или на ${PRECISION_COST.fine} — для сочленений/глаз">Точность</label>
          <select id="psy-precision" class="pm-input">
            <option value="">— нет —</option>
            <option value="part">часть тела (−${PRECISION_COST.part} эPR)</option>
            <option value="fine">сочленение/глаза (−${PRECISION_COST.fine} эPR)</option>
          </select>
          <select id="psy-precision-loc" class="pm-input">
            ${HIT_LOCATIONS.map(l => `<option value="${esc(l.label)}"${l.label === "Голова" ? " selected" : ""}>${esc(l.label)}</option>`).join("")}
          </select>
        </div>`
      : "",
    (fwGate && fwGate.ok) ? `
        <div class="pm-row">
          <label title="Быстрое Плетение: отдельный пул 2 ОД, выданный в начале боя после инициативы. Только на психосилы без типа «Атака»; с началом своего Хода сбрасывается, Врасплох обнуляет">
            <input type="checkbox" id="psy-fastweave" checked/> Быстрое Плетение: −<span id="pm-fw-cover">${fwGate.cover}</span> ОД из пула (в пуле ${fwGate.left}) — на столько меньше спишутся обычные ОД</label>
        </div>`
      : ((fwGate && !["no-talent", "empty"].includes(fwGate.code)) ? `<div class="pm-note" style="opacity:.75;">${esc(fwGate.reason)}</div>` : ""),
    (hasWoundInReality(actor) && sys.sustainable) ? (() => {
      const g = woundFreeToggleGate(actor, item, { assumeSustained: true });
      return g.ok ? `
        <div class="pm-row">
          <label title="Рана в Реальности: сила, поддерживаемая бесплатно, не снижает тPR (до Cor.b сил). Все в Cor.b×2 м, включая вас, получают −5 Пси-чутьё, +10 Феномены, +10 Варп-Нестабильность за каждую такую силу; Завеса в ауре +1 за каждые три">
            <input type="checkbox" id="psy-woundfree"/> Рана в Реальности: поддерживать бесплатно (если манифестация удастся)</label>
        </div>`
        : `<input type="hidden" id="psy-woundfree" value=""/><div class="pm-note" style="opacity:.75;">${esc(g.reason)}</div>`;
    })() : "",
    (() => { const { text } = apPreview();
      return text ? `<div class="pm-note" id="pm-ap-line">${text}</div>` : ""; })(),
    isSignaturePower(actor, item) ? `<div class="pm-note">Ключевая Сила: раз в Раунд на карточке этой манифестации Очко Бесчестия бесплатно — для психотеста, Феномена и Прорыва.</div>` : "",
    conduit ? `
        <div class="pm-row">
          <label title="Проводник Варпа: в Усиленном режиме за Очко Бесчестия +${WARP_CONDUIT_FORMULA} к эPR эффектов (не психотеста); +${WARP_CONDUIT_PHEN_MOD} к броску Феномена">
            <input type="checkbox" id="psy-conduit"/> Проводник Варпа: −1 ОБ, +${WARP_CONDUIT_FORMULA} эPR эффектов, +${WARP_CONDUIT_PHEN_MOD} Феномен (только Усиленный)</label>
        </div>`
      : "",
    // Психический Локус (rules/psychic-locus.mjs): галочка, если место рядом и в нём есть Успехи.
    (() => {
      if (!hasPsychicLocus(actor)) return "";
      const u = locusUsable(actor, locusHere(actor));
      return u.ok
        ? `<div class="pm-row"><label title="Психический Локус: бросок Феномена −Успехи×5, Успехи места −1"><input type="checkbox" id="psy-locus"/> Психический Локус: −${u.reduction} к Феномену (место теряет 1 Успех)</label></div>`
        : (u.reason ? `<div class="pm-note" style="opacity:.75;">${esc(u.reason)}</div>` : "");
    })()
  ].join("");
  Object.assign(psyMeta, { spiteBonus: PSYCHIC_SPITE_BONUS, conduitFormula: WARP_CONDUIT_FORMULA });

  // Правила реестра. Манифестация — такой же тест конвейера, как бросок навыка
  // и атака: вид теста «power», область эффекта «power» или «power:<имя>». Сама
  // сила лежит в контексте целиком — по ней область и находит нужную
  // (rules/resolve-test.mjs).
  const ruleCtx = {
    kind: "power", power: item, char: cast.key === "logic" ? "int" : cast.key,
    skill: cast.key === "psyniscience" || cast.key === "logic" ? cast.key : undefined,
    targetActor: [...(game.user?.targets ?? [])][0]?.actor ?? null
  };
  const ruleMods = ruleRollModsHtml(actor, ruleCtx);
  // Перебросы области «power» (Дьяболист — обращение цифр) — радиокнопкой,
  // как в окне Страха (sheets/tabs/disorders.mjs::namedReroll).
  const ruleRerolls = ruleRerollsHtml(actor, ruleCtx);

  const discLabel = (PSY_DISCIPLINES?.[sys.discipline]?.label) || "";
  const typeLabel = (PSY_POWER_TYPES?.[sys.powerType]) || sys.powerType || "";
  const dmgLabel  = sys.damage ? ` · урон ${sys.damage}` : "";

  const content = `
      <form class="wh-psy-manifest">
        <div class="pm-header">
          <span class="pm-sigil">✨</span>
          <div class="pm-titles">
            <div class="pm-name">${esc(item.name)}</div>
            <div class="pm-sub">${[discLabel, typeLabel].filter(Boolean).join(" · ")}${dmgLabel}</div>
          </div>
          <span class="pm-nature" title="Природа Дара">${NATx.label || nature}</span>
        </div>

        <div class="pm-preview">
          <div class="pm-prev-thr-wrap">
            <div class="pm-prev-lbl">Порог психотеста (${charAbbr})</div>
            <div class="pm-prev-thr" id="pm-thr">—</div>
          </div>
          <div class="pm-prev-meta">
            <div class="pm-prev-chip">эPR <b id="pm-epr">—</b></div>
            <div class="pm-prev-chip pm-prev-phen" id="pm-phen">—</div>
          </div>
        </div>

        <div class="pm-modes" role="group" aria-label="Режим">
          <button type="button" class="pm-mode" data-mode="safe" title="эPR = ½ mPR (▲). Феномены не вызываются.">Безопасный</button>
          <button type="button" class="pm-mode is-on" data-mode="normal" title="эPR = mPR. Феномен при дубле на успехе или 99.">Обычный</button>
          <button type="button" class="pm-mode" data-mode="push" title="эPR = mPR + бонус Природы. Феномен гарантирован.">Усиленный</button>
        </div>
        <input type="hidden" id="psy-mode" value="normal"/>

        <div class="pm-row">
          <label>Манифест. PR</label>
          <select id="psy-pr" class="pm-input">${prOptions}</select>
          ${(isEldar || natData.pushBonusType === "choice") ? `
          <label class="pm-push-lbl">Усиление</label>
          <select id="psy-push-bonus" class="pm-input" title="Бонус к эPR в Усиленном режиме — на выбор (книга, «Природа Дара»)">
            ${Array.from({ length: natData.pushChoiceMax || 4 }, (_, i) => `<option value="${i + 1}">+${i + 1}</option>`).join("")}
          </select>` : ""}
        </div>
        ${prWarn}

        <div class="pm-row">
          <label>Путь Силы</label>
          <select id="psy-path" class="pm-input pm-wide">${pathOptions}</select>
        </div>
        <div class="pm-note" style="font-size:0.78em;">* — путь требует условия (наведите курсор на пункт списка); выбор не проверяется автоматически — сверьтесь сами.</div>
        ${runeBlock}
        ${profiles.length ? `
        <div class="pm-row">
          <label>Профиль</label>
          <select id="psy-profile" class="pm-input pm-wide">
            <option value="-1">Основной</option>
            ${profiles.map((p, i) => `<option value="${i}">${p.label || ("Профиль " + (i + 1))}</option>`).join("")}
          </select>
        </div>` : `<input type="hidden" id="psy-profile" value="-1"/>`}
        ${variants.length ? `
        <div class="pm-row">
          <label>Вариация</label>
          <select id="psy-variant" class="pm-input pm-wide">
            <option value="-1">— нет —</option>
            ${variants.map((v, i) => `<option value="${i}">${v.label || ("Вариация " + (i + 1))}${v.testMod ? ` (${v.testMod >= 0 ? "+" : ""}${v.testMod})` : ""}</option>`).join("")}
          </select>
        </div>` : `<input type="hidden" id="psy-variant" value="-1"/>`}
        ${talentRows}

        <details class="pm-adv">
          <summary>Дополнительно</summary>
          <div class="pm-row">
            <label>Мод. PR (±)</label>
            <input id="psy-pr-mod" class="pm-input pm-num" type="number" value="0" title="Таланты/ситуации: каст по PR±N"/>
            <label>Доп. мод. теста</label>
            <input id="psy-mod" class="pm-input pm-num" type="number" value="0"/>
          </div>
          <div class="pm-row">
            <label>эPR урона</label>
            <input id="psy-pr-dmg" class="pm-input pm-num" type="number" value="0" min="0" title="0 = полный эPR. Можно снизить эPR только для урона (мин. 1)"/>
            <label>эPR дальности</label>
            <input id="psy-pr-range" class="pm-input pm-num" type="number" value="0" min="0" title="0 = полный эPR. Можно снизить эPR только для дальности (мин. 1)"/>
          </div>
        </details>
        ${ruleMods.html}
        ${ruleRerolls.html}
      </form>`;

  new Dialog({
    title: `Манифестация: ${item.name}`,
    content,
    buttons: {
      cast: {
        icon: '<i class="fas fa-hat-wizard"></i>', label: "Психотест!",
        callback: async html => {
          // Галочки правил — тот же формат и тот же разбор, что в диалоге атаки.
          let ruleMod = 0, halveRulePenalty = false;
          html.find(".rule-mod:checked").each((_, cb) => {
            ruleMod += parseInt(cb.dataset.value) || 0;
            if (cb.dataset.halve === "1") halveRulePenalty = true;
          });
          const rerollEl = html.find(".rule-reroll-opt:checked")[0];
          const rerollIdx = parseInt(rerollEl?.dataset?.idx ?? "-1");
          const ruleReroll = rerollIdx >= 0 ? ruleRerolls.rerolls[rerollIdx] : null;
          // Руны Сигиллитов: цена считается и проверяется ДО броска — иначе
          // манифестация состоялась бы в долг. Проверка стоит только у
          // носителя Черты: у всех прочих `runeMagic` ложно и ветка не
          // выполняется вовсе.
          const path = html.find("#psy-path").val() || "";
          const runeStrike = parseInt(html.find("#psy-rune-strike").val()) || 0;
          // wdbc-qd6w: у Пути «Руны Сигиллитов» книга разрешает СКЛАДЫВАТЬ
          // Инкантацию/Медитацию/Нечестивые Символы любой комбинацией — это
          // единственный Путь реестра с полем `subPaths` (constants/
          // psyker.mjs), поэтому у всех прочих Путей список пуст и флажки
          // просто не читаются.
          const pathSubKeys = PSY_PATHS[path]?.subPaths || [];
          const sigilliteSubs = pathSubKeys.filter(key => html.find(`#psy-sub-${key}`).is(":checked"));
          // wdbc-exjp: без изученной Руны этот Путь манифестирует ТОЛЬКО через
          // Improvised Rune — без Таланта манифестация здесь обязана остаться
          // невозможной, а не молча пройти как раньше (до этого тикета список
          // изученных Рун не существовал вовсе, и Путь пускал любую силу).
          const needsImprovise = runeMagic && PSY_PATHS[path]?.runeCost && !isRuneLearned(item);
          if (needsImprovise && !hasImprovisedRune(actor)) {
            ui.notifications.warn(
              `Руна «${item.name}» не изучена — манифестировать через Путь «Руны Сигиллитов» ` +
              "нельзя без Таланта «Improvised Rune / Импровизированная Руна». Изучите Руну за опыт " +
              "(кнопка в таблице Психосил) либо возьмите Талант.");
            return;
          }
          if (runeMagic && PSY_PATHS[path]?.runeCost) {
            const need = runeCostTotal(item, runeStrike, actor);
            const have = runeValue(actor);
            if (have < need) {
              ui.notifications.warn(
                `Рун не хватает: манифестация «${item.name}» стоит ${need} ` +
                `(бPR психосилы × 2${runeStrike ? ` + ${runeStrike * RUNE_STRIKE_COST} за Рунный Удар` : ""}), ` +
                `а у персонажа ${have}.`);
              return;
            }
          }
          const { onCast, ...castOpts } = extraOpts;
          if (ruleReroll) await (await import("../../combat/angel-hunters.mjs")).commitRerollUse(actor, rerollEl.dataset);
          await executePsychotest(actor, item, {
            ...castOpts,
            ruleMod, halveRulePenalty, ruleReroll, runeStrike, improvisedRune: needsImprovise, sigilliteSubs,
            mPR:      parseInt(html.find("#psy-pr").val())     || minPR,
            prMod:    parseInt(html.find("#psy-pr-mod").val()) || 0,
            mode:     html.find("#psy-mode").val()             || "normal",
            path,
            modifier: parseInt(html.find("#psy-mod").val())    || 0,
            eldar:    isEldar,
            pushChoice: parseInt(html.find("#psy-push-bonus").val()) || 1,
            damagePR: parseInt(html.find("#psy-pr-dmg").val())   || 0,
            rangePR:  parseInt(html.find("#psy-pr-range").val()) || 0,
            profileIdx: parseInt(html.find("#psy-profile").val()) ?? -1,
            variantIdx: parseInt(html.find("#psy-variant").val()) ?? -1,
            spite:   html.find("#psy-spite").val() || "",
            whisper: parseInt(html.find("#psy-whisper").val()) || 0,
            precision: html.find("#psy-precision").val() || "",
            precisionLoc: html.find("#psy-precision-loc").val() || "",
            conduit: html.find("#psy-conduit").is(":checked"),
            locus: html.find("#psy-locus").is(":checked"),
            fastWeaving: html.find("#psy-fastweave").is(":checked"),
            woundFree: html.find("#psy-woundfree").is(":checked")
          });
          // Метки «раз в Раунд» вызывающего (Общее Колдовство) — после броска, не при открытии окна.
          await onCast?.();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "cast",
    render: html => wirePsyManifestPreview(html, psyMeta)
  }, { classes: ["dialog", "wh-attack-dialog", "warhammer-dbc", "wh-holo", "wh-psy-dialog"], width: 400 }).render(true);
}

// Живой предпросмотр окна манифестации: пилюли режима + пересчёт порога/эPR/Феномена.
export function wirePsyManifestPreview(html, m) {
  const el = html[0] ?? html;
  const $ = (sel) => el.querySelector(sel);
  const modeInput = $("#psy-mode");

  const recalc = () => {
    const mode  = modeInput.value || "normal";
    const mPR0  = parseInt($("#psy-pr")?.value) || 0;
    const prMod = parseInt($("#psy-pr-mod")?.value) || 0;
    const mod   = parseInt($("#psy-mod")?.value) || 0;
    const path  = $("#psy-path")?.value || "";
    const varIdx = parseInt($("#psy-variant")?.value ?? "-1");
    const pMR = Math.max(0, mPR0 + prMod);

    let ePR = pMR, phenText = "", eprSuffix = "";
    if (mode === "safe") { ePR = safeModeEpr(pMR, { restraint: !!m.restraint }); phenText = "Феноменов нет"; }
    else if (mode === "normal") { ePR = pMR; phenText = m.isEldar ? "Феномен: дубль 66 / крит-провал" : "Феномен: дубль / 99"; }
    else {
      let pb = 0;
      if (m.natData.pushBonusType === "choice" || m.isEldar) pb = parseInt($("#psy-push-bonus")?.value) || 1;
      else if (m.natData.pushBonusType === "roll") { pb = 0; eprSuffix = `+${m.natData.pushFormula || "1d5"}`; }
      else pb = m.natData.pushBonus || 0;
      ePR = pMR + pb + (m.childOfWarp ? CHILD_OF_THE_WARP_PUSH_BONUS : 0);
      phenText = "Феномен гарантирован";
    }
    const pd = m.pathData[path] || { ePR: 0, testMod: 0, phenMod: 0, dyn: "" };
    // wdbc-qd6w: «Руны Сигиллитов» — единственный Путь, где книга разрешает
    // складывать несколько суб-механик (Инкантация/Медитация/Нечестивые
    // Символы) одновременно, а не выбирать одну вместо целого Пути. Блок
    // флажков скрыт для всех прочих Путей — у них `subPaths` нет вовсе.
    const subsEl = $("#pm-sigillite-subs");
    if (subsEl) subsEl.style.display = pd.subPaths ? "flex" : "none";
    let subEPR = 0, subTestMod = 0;
    const subKeys = [];
    if (pd.subPaths) {
      for (const key of pd.subPaths) {
        if ($(`#psy-sub-${key}`)?.checked) {
          const sp = m.pathData[key] || {};
          subEPR += sp.ePR || 0;
          subTestMod += sp.testMod || 0;
          subKeys.push(key);
        }
      }
    }
    if (m.apPreview) {
      const ap = m.apPreview(path, subKeys);
      const apLine = $("#pm-ap-line"), fwCover = $("#pm-fw-cover");
      if (apLine) apLine.textContent = ap.text;
      if (fwCover) fwCover.textContent = String(ap.cover);
    }
    ePR += (pd.ePR || 0) + subEPR;
    // Рунный Удар (wdbc-fsl9): +1 эPR за каждые 4 Руны, и только когда Путь
    // действительно платит Рунами — переключился на Медитацию, и надбавка
    // исчезает вместе с ценой. Элементов нет ни у кого, кроме Сигиллита.
    const strike = parseInt($("#psy-rune-strike")?.value) || 0;
    if (pd.runeCost) ePR += strike;
    ePR += (m.discEpr || 0) + (m.ampEpr || 0);
    // Варповый Шёпот, Злоба, Проводник — тот же порядок и те же числа, что в
    // executePsychotest: Шёпот снимает эPR (не ниже 1), Злоба «в психотесте»
    // прибавляет только к эPR порога, Проводник — только к эPR эффектов.
    const whisperX = Math.max(0, parseInt($("#psy-whisper")?.value) || 0);
    if (whisperX > 0) ePR = Math.max(1, ePR - Math.min(whisperX, Math.max(0, ePR - 1)));
    ePR -= precisionCost($("#psy-precision")?.value, ePR);
    const spiteTest = ($("#psy-spite")?.value === "test") ? (m.spiteBonus || 0) : 0;
    const ePRTest = ePR + spiteTest;
    if (mode === "push" && $("#psy-conduit")?.checked) eprSuffix += `+${m.conduitFormula || "1d5"}`;
    const runeCostEl = $("#pm-rune-cost");
    if (runeCostEl)
      runeCostEl.textContent = pd.runeCost ? String((m.runeBase || 0) + strike * RUNE_STRIKE_COST) : "—";
    const pathTest = (pd.testMod || 0) + (pd.dyn ? (m.dynBonus[pd.dyn] || 0) : 0) + subTestMod;
    const varMod = (varIdx >= 0) ? (m.variantMods[varIdx] || 0) : 0;
    // Галочки правил считаем тем же кодом, что и сам бросок (executePsychotest),
    // иначе игрок увидит в окне одно число, а бросится другое.
    let ruleMod = 0, halveRule = false;
    el.querySelectorAll(".rule-mod:checked").forEach(cb => {
      ruleMod += parseInt(cb.dataset.value) || 0;
      if (cb.dataset.halve === "1") halveRule = true;
    });
    const thr = attackThreshold({
      base: m.charVal + 5 * ePRTest,
      mods: [mod, ruleMod, pathTest, m.powerMod, varMod, m.fatigue, m.techFocus ? TECHNIQUE_FOCUS_TEST_BONUS : 0, m.owlMod || 0],
      halvePenalty: halveRule
    });

    $("#pm-thr").textContent = thr;
    $("#pm-epr").textContent = `${ePR}${eprSuffix}${spiteTest ? ` (тест ${ePRTest})` : ""}`;
    const phenEl = $("#pm-phen");
    phenEl.textContent = phenText;
    phenEl.classList.toggle("danger", mode === "push");
    phenEl.classList.toggle("safe", mode === "safe");
  };

  // Пилюли режима.
  el.querySelectorAll(".pm-mode").forEach(b => b.addEventListener("click", () => {
    el.querySelectorAll(".pm-mode").forEach(x => x.classList.remove("is-on"));
    b.classList.add("is-on");
    modeInput.value = b.dataset.mode;
    // Поле «Усиление» актуально только в Усиленном режиме.
    const pushLbl = el.querySelector(".pm-push-lbl");
    const pushSel = $("#psy-push-bonus");
    if (pushLbl && pushSel) { const on = b.dataset.mode === "push"; pushLbl.style.opacity = pushSel.style.opacity = on ? "1" : "0.4"; }
    recalc();
  }));
  el.querySelectorAll("select, input").forEach(inp => {
    inp.addEventListener("change", recalc);
    inp.addEventListener("input", recalc);
  });

  // Раскрытие «Дополнительно» — растянуть окно диалога под новый контент,
  // иначе блок обрезается.
  const details = el.querySelector(".pm-adv");
  if (details) {
    const win = el.closest("[data-appid]");
    const app = win ? ui.windows?.[win.dataset.appid] : null;
    details.addEventListener("toggle", () => app?.setPosition?.({ height: "auto" }));
  }
  recalc();
}

/** +10 к Феноменам, пока поддерживается хотя бы одна психосила (книга стр. 289). */
export const SUSTAIN_PHEN_MOD = 10;
/** Поддерживает ли актор какую-то психосилу, кроме `item`. */
export function actorSustainsOtherPower(actor, item) {
  // Энунциации (core-9) «не влияют на tPR и феномены пользователя» — не в счёт.
  return [...(actor?.items ?? [])].some(i => i?.type === "psychicPower" && i.system?.isSustained && !isEnunciation(i)
    && i !== item && (i.id == null || i.id !== item?.id));
}

export async function executePsychotest(actor, item, opts) {
  const sys      = item.system;
  // Психический Бич (rules/psy-tails.mjs): запертая сила не манифестируется.
  const blockedLeft = psyBlockedLeft(item, game.time?.worldTime);
  if (blockedLeft > 0) return ui.notifications.warn(`⚠️ «${item.name}» заперта Психическим Бичом ещё ${Math.ceil(blockedLeft / 60)} мин.`);
  const tail     = psyTailOf(item);
  const tailGate = opts.reroll ? "" : psyTailGate(tail, actor, item, game.combat);
  if (tailGate) return ui.notifications.warn(`⚠️ «${item.name}»: ${tailGate}`);
  const bodyGate = opts.reroll ? "" : psyBodyGate(item, game.time?.worldTime);
  if (bodyGate) return ui.notifications.warn(`⚠️ «${item.name}»: ${bodyGate}`);
  const psy      = actor.system.psyker || {};
  const nature   = opts.eldar ? "ancientMastery" : (psy.class || "bound");
  const NAT      = PSY_NATURES[nature] || PSY_NATURES.bound;
  const PATH     = PSY_PATHS[opts.path] || PSY_PATHS[""];
  // Свинцовая Клеть (core стр. 243): через неё как психофокус — посторонние бонусы к Феноменам не действуют.
  const caged = leadCageFocused(activeFocusItem(actor), PATH);
  // Психосиловой Жезл (core стр. 262): взведённый жезл в руке — успешная манифестация уходит в него (combat/force-rod.mjs).
  const rodStore = (opts.enunciation || opts.reroll || opts.warpGifted || opts.onResult) ? null : armedForceRod(actor);
  // Руны Судьбы/Битвы: манифестация только в Безопасном/Обычном режиме.
  let runeNote = "";
  if (PATH.runeMode && opts.mode === "push") {
    opts.mode = "normal";
    runeNote = "Руна: Усиленный режим недоступен — использован Обычный.";
  }
  // Тизканский Якорь (core стр. 261): Усиленный режим — сначала W−30; Провал — Обычный или отказ (действие пропадает).
  // Аэльдари манифестируют Древним Мастерством (opts.eldar) — не «связанные/несвязанные», Якорь мимо.
  const anchor = (opts.enunciation || opts.eldar) ? null : anchorOver(actor);
  let anchorNote = "";
  if (anchor && opts.mode === "push" && !opts.reroll) {
    const gate = await anchorPushGate(actor, anchor);
    if (gate === "cancel") {
      const lost = opts.freeAction ? null : manifestActionPlan(actor, item, { fastWeaving: !!opts.fastWeaving, path: opts.path, subPaths: opts.sigilliteSubs, shorter: !!opts.runicWeave });
      if (lost?.ok) await payManifestAction(actor, item, lost);
      ui.notifications.info(`${actor.name}: «${item.name}» не манифестирована — действие потрачено (Тизканский Якорь).`);
      return;
    }
    if (gate === "normal") {
      opts.mode = "normal";
      anchorNote = "Тизканский Якорь: тест W−30 провален — использован Обычный режим.";
    }
  }
  const MODE     = PSY_MODES[opts.mode] || PSY_MODES.normal;
  // Цена действия силы в бою (пачка I3): ОД по полю действия самой силы (со сдвигом Пути Силы), пул Быстрого Плетения только
  // уменьшает списание. Проверка — ДО любых трат (Очко Возрождения и т.п.): отказ ничего не стоит.
  // Переброс психотеста (Ключевые Силы) действие заново не оплачивает — оно уже оплачено первой попыткой.
  // opts.freeAction — свободное действие по Черте (Оккультный Клинок): ОД не списываются.
  const actionPlan = (opts.reroll || opts.freeAction) ? null
    : manifestActionPlan(actor, item, { fastWeaving: !!opts.fastWeaving, path: opts.path, subPaths: opts.sigilliteSubs, shorter: !!opts.runicWeave });
  if (actionPlan && !actionPlan.ok) {
    ui.notifications.warn(`⚠️ ${actor.name}: «${item.name}» — ${actionPlan.reason}`);
    return;
  }
  // Одно Касание в Раунд (книга стр. 289, core-6 п.4, rules/psy-touch.mjs).
  if (!opts.reroll && isTouchPower(sys) && game.combat?.started) {
    if (touchUsedThisRound(actor.getFlag?.("warhammer-dbc", PSY_TOUCH_FLAG), game.combat)) {
      ui.notifications.warn(`⚠️ ${actor.name}: в этом Раунде Касание уже было — второе нельзя.`);
      return;
    }
    await actor.setFlag?.("warhammer-dbc", PSY_TOUCH_FLAG, { combatId: game.combat.id, round: game.combat.round });
  }
  // Путь «Псайбер-Фамильяр» — если сейчас назначен носитель (rules/
  // psychic-vessel.mjs: Spirit Talk на время захвата, либо связанный
  // фамильяр), заметка называет его по имени вместо общей формулировки.
  const vessel   = PATH === PSY_PATHS.familiar ? getPsychicVessel(actor) : null;
  // Путь «Псайбер-Фамильяр» (книга стр. 291, core-5 п.8): фамильяр не дальше W м, не для «сам».
  if (PATH === PSY_PATHS.familiar && !opts.reroll) {
    const vDoc = vessel?.uuid ? (globalThis.fromUuidSync?.(vessel.uuid) ?? null) : null;
    const vActor = vDoc?.actor ?? vDoc;
    const ta = actor.getActiveTokens?.(false)?.[0], tb = vActor?.getActiveTokens?.(false)?.[0];
    const distM = ta && tb ? (measureTokens(ta, tb)?.edgeM ?? null) : null;
    const why = familiarPathBlock({ range: sys.range, distM, wTotal: actor.system.characteristics?.wp?.total, hasVessel: !!vessel });
    if (why) { ui.notifications.warn(`⚠️ Путь «Псайбер-Фамильяр»: ${why}.`); return; }
  }
  // Одарённый Варпом (rules/warp-gifted.mjs): Характеристику теста назначает окно Черты (W или другая по решению ГМа).
  const cast     = resolvePsyCastAttr(actor, opts.castChar ? { ...sys, testChar: opts.castChar } : sys);
  const charVal  = cast.val;
  const charAbbr = cast.abbr;

  // ── Эффективный Пси-Рейтинг и модификатор к броску Феноменов ──────────────
  // Манифест. PR с учётом модификатора (таланты/ситуации: PR±N), мин. 0.
  const prMod = opts.prMod || 0;
  const mPR   = Math.max(0, (opts.mPR || 0) + prMod);
  const eliteGate = eliteManifestGate(actor, item, opts, { mPR });
  if (eliteGate) { ui.notifications.warn(`⚠️ ${actor.name}: «${item.name}» — ${eliteGate}`); return; }
  // «Только при Истончении Реальности N или выше» (rules/veil-steps.mjs::powerVeilGate,
  // Sahara 0-toad-psykers): отказ до бросков и трат. Сменить Завесу может ГМ в окне «Завеса и Мистика».
  const veilGate = powerVeilGate(item, actor);
  if (!veilGate.ok) { ui.notifications.warn(`⚠️ ${actor.name}: ${powerVeilMessage(veilGate, item.name)}`); return; }
  // Психическое Возрождение (rules/psyker-talents.mjs): mPR выше потолка тPR —
  // только за Очко Бесчестия, метка живёт до начала следующего Хода. Нет Очка —
  // манифестации нет (spendCapabilityCost уже сказал об этом игроку).
  // Облако Проблескамня (combat/glimmerstone.mjs): тест W+0 — Провал рассеивает облако до манифестации.
  const glimmer = (opts.enunciation || opts.reroll) ? { on: glimmerOn(actor), line: "" } : await glimmerGate(actor);
  const prCeiling = manifestPrCeiling(actor, item, { combatId: isEncounterActive() ? game.combat.id : null });
  // тPR 0 (всё ушло на поддержание): «не может манифестировать новые психосилы» (стр. 289) —
  // кроме Психического Возрождения. Переброс уже манифестированной силы не останавливается.
  // Энунциация (core-9) идёт не от Пси-Рейтинга: эPR фразы задан, тPR не нужен.
  if (!opts.enunciation && !opts.warpGifted && !opts.reroll && Number(psy.rating) > 0 && prCeiling.max <= 0 && !prCeiling.canResurge) {
    ui.notifications.warn(`⚠️ ${actor.name}: тPR = 0 — все PR уходят на поддержание, новые психосилы манифестировать нельзя.`);
    return;
  }
  let resurgenceLine = "";
  if (!opts.enunciation && !opts.warpGifted && prCeiling.canResurge && (opts.mPR || 0) > prCeiling.max) {
    const paid = opts.reroll || await spendCapabilityCost(actor, { pool: "infamy", amount: 1 }, "Психическое Возрождение");
    if (!paid) return;
    // Метка «до начала следующего Хода» гасится началом Хода В БОЮ; вне боя её
    // некому погасить, поэтому там Возрождение действует только на эту манифестацию.
    // В метке — id боя: кончился бой раньше своего Хода, и метка больше не действует.
    const inFight = isEncounterActive();
    if (inFight) await actor.setFlag("warhammer-dbc", RESURGENCE_FLAG, game.combat.id);
    resurgenceLine = `<div class="roll-threshold" style="font-size:0.85em;">Психическое Возрождение: −1 Очко Бесчестия, ${inFight ? "поддержание не снижает тPR до начала следующего Хода" : "вне боя — поддержание не снижает тPR только для этой манифестации"}.</div>`;
  } else if (prCeiling.ignored === "glimmer" && (opts.mPR || 0) > prCeiling.normal) {
    resurgenceLine = `<div class="roll-threshold" style="font-size:0.85em;">Облако Проблескамня: поддержание не снижает тPR (тPR ${prCeiling.normal} → бPR ${prCeiling.max}).</div>`;
  } else if (prCeiling.ignored === "unburdened" && (opts.mPR || 0) > prCeiling.normal) {
    resurgenceLine = `<div class="roll-threshold" style="font-size:0.85em;">Необременённый: поддержание не снижает тPR для этой силы (тPR ${prCeiling.normal} → бPR ${prCeiling.max}).</div>`;
  }
  let ePR = mPR;
  let pushBonus = 0;
  // Выпавшее в этой попытке (Психофокус, Проводник): кладётся во флаг карточки для переброса.
  let rolledFocus = null, rolledConduit = null, rolledSacrificeDeg = null, rolledChoirBonus = null;
  let phenMod = 0;
  const eprTalents = manifestEprFlags(actor);
  if (opts.mode === "safe") {
    ePR = safeModeEpr(mPR, { restraint: eprTalents.restraint });
  } else if (opts.mode === "normal") {
    ePR = mPR;
    phenMod = NAT.normalPhenMod;
  } else { // push (Усиленный)
    if (NAT.pushBonusType === "roll") {
      // Переброс психотеста берёт выпавшее Усиление первой попытки: «те же модификаторы».
      pushBonus = (opts.reroll && opts.rolled?.pushBonus != null)
        ? Number(opts.rolled.pushBonus)
        : (await new Roll(NAT.pushFormula).evaluate()).total;
    } else if (NAT.pushBonusType === "choice") {
      pushBonus = Math.max(1, Math.min(NAT.pushChoiceMax || 4, opts.pushChoice || 1));
    } else pushBonus = NAT.pushBonus;
    // Дитя Варпа: «+1 PR при Усиленной манифестации» — сверх Усиления природы.
    // К модификатору Феноменов не добавляется: он считается от самого Усиления
    // (pushBonus), а этот +1 — отдельная прибавка Таланта.
    ePR = mPR + pushBonus + (eprTalents.childOfWarp ? CHILD_OF_THE_WARP_PUSH_BONUS : 0);
    phenMod = NAT.pushPhenType === "flat"
      ? NAT.pushPhenValue
      : NAT.pushPhenValue * pushBonus;
  }

  // ── Бонусы Пути Силы ──────────────────────────────────────────────────────
  // wdbc-qd6w: «Руны Сигиллитов» разрешает складывать Инкантацию/Медитацию/
  // Нечестивые Символы любой отмеченной комбинацией (книга, стр. 101-102) —
  // единственный Путь реестра с `subPaths`; у всех прочих Путей subTotals
  // нулевой по построению (subPathTotals фильтрует по `PATH.subPaths`).
  const subTotals = subPathTotals(opts.path, opts.sigilliteSubs);
  ePR     += PATH.ePR || 0;
  // Путь «Жертва» (книга стр. 291, core-5 п.8): +1 эPR за нечётный Успех подготовки, потолок
  // по Forbidden Lore (Warp); подготовка тратится одним кастом (переброс берёт ту же).
  // Психический Хор (книга стр. 291, core-5 п.8): Хористы — выцеленные (T) псайкеры в радиусе
  // W.b м; +1 бPR за каждого, не выше P.b + уровней Forbidden Lore (Warp). Каст без Хора
  // разрывает прежнюю связь. Согласие Хористов и разрыв по дистанции/сознанию — за столом.
  let choirLine = "";
  let choirRefused = [];
  if (opts.path === "choir") {
    let bonus = 0, members = [];
    if (opts.reroll) bonus = Number(opts.rolled?.choirBonus) || 0;
    else {
      const me = actor.getActiveTokens?.(false)?.[0] ?? null;
      const wb = Number(actor.system.characteristics?.wp?.bonus) || 0;
      const near = [...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a && a !== actor
        && Number(a.system?.psyker?.rating) > 0
        && (() => { const t = a.getActiveTokens?.(false)?.[0]; const d = me && t ? measureTokens(me, t)?.edgeM : null; return d == null || d <= wb; })());
      // «Согласных» Хористов (стр. 291): свои (или NPC у ГМа) входят сразу; Хористов
      // чужих игроков спрашиваем ДО проявления, ждём до 60 с (вариант Б, combat/choir-consent.mjs);
      // отказ или молчание — сила идёт без них.
      members = near.filter(a => a.isOwner);
      const others = near.filter(a => !a.isOwner);
      if (others.length) {
        const { requestChoirConsents } = await import("../../combat/choir-consent.mjs");
        const answers = await requestChoirConsents(others, actor, item);
        others.forEach((a, i) => (answers[i] ? members : choirRefused).push(a));
      }
      bonus = choirBonus(actor, members.length);
      await actor.setFlag?.("warhammer-dbc", CHOIR_FLAG, { members: members.map(a => a.uuid), bonus });
    }
    ePR += bonus;
    rolledChoirBonus = bonus;
    choirLine = `<div class="roll-threshold" style="font-size:0.85em;">Психический Хор: +${bonus} бPR${members.length ? ` (Хористы: ${members.map(a => esc(a.name)).join(", ")})` : ""}; потолок — P.b + уровни Forbidden Lore (Warp). Хористы не манифестируют, пока связаны; связь рвётся сама при потере сознания или дальше W.b×5 м.</div>`
      + (choirRefused.length ? `<div class="roll-threshold" style="font-size:0.85em;">Не вошли (отказ или нет ответа за 60 с): ${choirRefused.map(a => esc(a.name)).join(", ")}.</div>` : "");
  } else if (!opts.reroll && actor.getFlag?.("warhammer-dbc", CHOIR_FLAG)) {
    await actor.unsetFlag?.("warhammer-dbc", CHOIR_FLAG);
  }
  let sacrificeLine = "";
  // Подготовка Жертвы снимается только после оплаты каста (возврат QA 30.11, crb-b п.3):
  // убийство (полное действие) могло съесть ОД — каст не оплачен, а жертва уже стёрта.
  let sacrificeConsume = false;
  let sacrificeKilledNow = false;
  if (opts.path === "sacrifice") {
    let prepDeg = opts.reroll ? Number(opts.rolled?.sacrificeDeg) || 0 : Number(actor.getFlag?.("warhammer-dbc", SACRIFICE_FLAG)?.deg) || 0;
    if (!prepDeg && !opts.reroll) {
      const prep = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Путь «Жертва»" }, rejectClose: false,
        content: "<p>Жертва не подготовлена. Провести подготовку сейчас — тест Forbidden Lore (Warp)+0, 1d5 минут?</p><p>Затем — ритуальное убийство выцеленной жертвы (полное действие); Путь доступен T.b её Ходов.</p>"
      });
      if (!prep) return;
      const { prepareSacrifice } = await import("../../combat/sacrifice.mjs");
      prepDeg = await prepareSacrifice(actor);
      if (!prepDeg) return;
    }
    // Ритуальное убийство (полное действие) и срок T.b Ходов жертвы (стр. 291, combat/sacrifice.mjs).
    if (!opts.reroll) {
      const { sacrificeReady, ritualKill } = await import("../../combat/sacrifice.mjs");
      if (!(await sacrificeReady(actor))) {
        if (!actor.getFlag?.("warhammer-dbc", SACRIFICE_FLAG)) return;
        const kill = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Путь «Жертва»" }, rejectClose: false,
          content: "<p>Жертва подготовлена, но ещё не убита. Ритуально убить выцеленную жертву сейчас — полное действие?</p>"
        });
        if (!kill || !(await ritualKill(actor))) return;
        sacrificeKilledNow = true;
      }
    }
    const bonus = sacrificeEprBonus(actor, prepDeg);
    ePR += bonus;
    rolledSacrificeDeg = prepDeg;
    sacrificeConsume = !opts.reroll;
    sacrificeLine = `<div class="roll-threshold" style="font-size:0.85em;">Жертва: +${bonus} эPR (${prepDeg} Усп. подготовки, нечётных — ${Math.ceil(prepDeg / 2)}; потолок по Forbidden Lore (Warp)).</div>`;
  }
  phenMod += leadCagePhen(PATH.phenMod || 0, caged);
  ePR     += subTotals.ePR;
  phenMod += leadCagePhen(subTotals.phenMod, caged);
  // Рунный Удар (wdbc-fsl9): «потратить дополнительно четыре руны, добавив ей
  // +1 эPR в расчёте всех эффектов». Считается только на Пути, который Рунами
  // и платит: иначе эPR рос бы бесплатно.
  //
  // Зажим по `runeStrikeMax` здесь, а не только в окне манифестации: окно —
  // не единственный вход (HUD, макрос, старая точка вызова), и запрет,
  // живущий только в разметке, обходится молча. Максимум сам учитывает и
  // наличие Таланта, и остаток Рун после базовой цены.
  const runeStrike = (PATH.runeCost && hasRuneMagic(actor))
    ? Math.min(Math.max(0, Math.trunc(Number(opts.runeStrike) || 0)), runeStrikeMax(actor, item))
    : 0;
  ePR += runeStrike;
  // Прибавка по дисциплине силы (Паразитический Проводник: Нургл и Биомантия +1).
  const discEpr = disciplineEprBonus(actor, item);
  ePR += discEpr.bonus;
  // Пси-Усилитель (биоимплант Друкхари): +эPR и Феномены по Качеству; прибавка к Прорыву — в rollPeril.
  // Клеть гасит его Феномены, как прочие посторонние бонусы.
  const amp = psiAmplifier(actor);
  const ampPhen = leadCagePhen(amp.phen, caged);
  ePR     += amp.epr;
  phenMod += ampPhen;
  // Эфирные Жилы (core стр. 268): −10 к броску Феномена в усиленном режиме.
  const veinsPhen = opts.mode === "push" && aetherVeinsActive(actor) ? -10 : 0;
  phenMod += veinsPhen;

  // ── Таланты манифестации (rules/psyker-talents.mjs, Sahara 3-28) ───────────
  // Порядок тот же, что в wirePsyManifestPreview: Шёпот снимает эPR, Злоба
  // прибавляет к одному из аспектов, Проводник — к эPR эффектов, Фокус Техники —
  // к порогу и к Феноменам.
  const talentLines = [];
  if (discEpr.bonus) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">эPR по дисциплине силы: ${esc(discEpr.labels.join(", "))}.</div>`);
  if (amp.epr && !opts.enunciation) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">${esc(amp.label)}: +${amp.epr} эPR.</div>`);
  // Скрытый резонанс (Best.Q Пси-Усилителя): «Перед манифестацией психосилы персонаж может пройти тест W–30 и при
  // успехе сокрыть все следы манифестации». Тест бесплатный, бросается сам; переброс психотеста его не повторяет.
  const traceRolls = [];
  if (amp.hidden && !opts.enunciation && !opts.reroll) {
    const tr = await new Roll("1d100").evaluate();
    traceRolls.push(tr);
    const traceAt = (actor.system.characteristics?.wp?.total ?? 0) - 30;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Скрытый резонанс (W−30): порог ${traceAt}, бросок <b>${tr.total}</b> — ${testOutcome(tr.total, traceAt).success
      ? "Успех, следов манифестации не осталось: силу по следу не изучить" : "Провал, следы манифестации остались"}.</div>`);
  }
  const whisperAsked = hasWarpWhisper(actor) ? Math.max(0, Math.trunc(Number(opts.whisper) || 0)) : 0;
  const whisperX = Math.min(whisperAsked, Math.max(0, ePR - 1));
  if (whisperX > 0) {
    ePR -= whisperX;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Варповый Шёпот: эPR −${whisperX}; тесты Пси-Чутья на засекание этой силы <b>${warpWhisperPenalty(whisperX)}</b>${opts.mode === "safe" ? " (Безопасный режим: успешные тесты на засекание перебрасываются)" : ""}.</div>`);
  }
  // Психическая Точность: стрелковая сила, −2 эPR за часть тела, −4 за сочленения/глаза.
  const precisionKey = (hasPsychicPrecision(actor) && isPsychicShooting(sys)) ? String(opts.precision || "") : "";
  const precisionCut = precisionCost(precisionKey, ePR);
  let hitLoc = "Торс";
  let hitLocChosen = false;   // Психическая Точность назвала место — кубик не читаем
  if (precisionCut) {
    hitLocChosen = true;
    ePR -= precisionCut;
    hitLoc = HIT_LOCATIONS.find(l => l.label === opts.precisionLoc)?.label ?? "Торс";
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Психическая Точность: эPR −${precisionCut}, попадание — <b>${esc(hitLoc)}</b>${precisionKey === "fine" ? " (сочленение/глаза)" : ""}.</div>`);
  } else if (precisionKey) {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Психическая Точность не применена: эPR не хватает (после снятия нужно не меньше 1).</div>`);
  }
  const spiteTargets = [...(game.user?.targets ?? [])].map(t => t.actor ?? null);
  const spiteChoice = psychicSpiteApplies(actor, spiteTargets) ? normalizeSpiteChoice(opts.spite) : "";
  if (spiteChoice) {
    const where = { test: "психотеста", range: "дальности", damage: "Dmg и Pen" }[spiteChoice];
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Психическая Злоба (Ненавистная цель): +${PSYCHIC_SPITE_BONUS} к эPR ${where}.</div>`);
  } else if (opts.spite && hasPsychicSpite(actor)) {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Психическая Злоба не применена: цель не из Ненавистных.</div>`);
  }
  // Элитные архетипы: Пламя Сердца / Мощь Переполняет (эPR), Чародейский Посох (Порог).
  ePR = await eliteManifestEpr(actor, item, opts, ePR, talentLines);
  // Энунциация (core-9): эPR жёстко задан фразой — Пути, Таланты и режим его не двигают.
  if (opts.enunciation) {
    ePR = opts.enunciation.epr;
    talentLines.push(opts.enunciation.label
      ? `<div class="roll-threshold" style="font-size:0.85em;">${opts.enunciation.label}: разряд — <b>${opts.enunciation.deg}</b> Успех(ов), эPR <b>${ePR}</b>; Феномены были при заключении, теста нет.</div>`
      : `<div class="roll-threshold" style="font-size:0.85em;">Энунциация: без теста — <b>${opts.enunciation.deg}</b> Успех(ов), эPR <b>${ePR}</b>; Феноменов нет, действие не тратится, поддержание не стоит tPR.</div>`);
  }
  const eprTest = ePR + (spiteChoice === "test" ? PSYCHIC_SPITE_BONUS : 0);
  const conduitRolls = [];
  if (opts.conduit && hasWarpConduit(actor)) {
    if (opts.mode !== "push") {
      talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Проводник Варпа работает только в Усиленном режиме — не применён.</div>`);
    } else if (opts.reroll || await spendCapabilityCost(actor, { pool: "infamy", amount: 1 }, "Проводник Варпа")) {
      let crTotal;
      if (opts.reroll && opts.rolled?.conduit != null) crTotal = Number(opts.rolled.conduit);
      else { const cr = await new Roll(WARP_CONDUIT_FORMULA).evaluate(); conduitRolls.push(cr); crTotal = cr.total; }
      rolledConduit = crTotal;
      ePR += crTotal;
      phenMod += leadCagePhen(WARP_CONDUIT_PHEN_MOD, caged);
      talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Проводник Варпа: −1 Очко Бесчестия, +${crTotal} к эPR эффектов (психотест не затронут), +${WARP_CONDUIT_PHEN_MOD} к броску Феномена.</div>`);
    }
  }
  const techFocus = techniqueFocusFor(actor, item);
  if (techFocus) {
    phenMod += TECHNIQUE_FOCUS_PHEN_MOD;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Фокус Техники: +${TECHNIQUE_FOCUS_TEST_BONUS} к психотесту, ${TECHNIQUE_FOCUS_PHEN_MOD} к Феноменам этой силы.</div>`);
  }
  // Аура Раны в Реальности (Талант Псайканы, пачка I2): «+10 на Феномены» за каждую бесплатную силу
  // любого псайкера, в чьём радиусе стоит манифестирующий (включая его самого). Метка ауры лежит на акторе.
  const woundPhen = leadCagePhen(woundAuraPhenMod(actor), caged);
  if (woundPhen) {
    phenMod += woundPhen;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Рана в Реальности (аура): +${woundPhen} к броску Феномена.</div>`);
  }
  // Книга стр. 289: «Пока псайкер поддерживает хотя бы одну психосилу, он получает +10 на все
  // Феномены» (core-5 п.4). Сама манифестируемая сила не в счёт; «бесплатные» (Цикл, Рана в
  // Реальности) — в счёт: поддержание есть, просто без цены в тPR.
  // Строка — только если Феномен действительно бросается (Sahara 10-3192): ниже, после решения.
  let sustainPhenLine = "";
  // Хрустальный Шпиль (core стр. 261): в 20 м — +20 (каждый следующий +10) и к Феноменам; Прорыв взрывает шпили.
  const spires = opts.enunciation ? [] : spiresNear(actor);
  const spirePhen = leadCagePhen(spirePhenBonus(spires), caged);
  if (spirePhen) {
    phenMod += spirePhen;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Хрустальный Шпиль${spires.length > 1 ? ` ×${spires.length}` : ""}: +${spirePhen} к броску Феномена; Прорыв взорвёт шпиль вместо своих эффектов.</div>`);
  }
  if (glimmer.line) talentLines.push(glimmer.line);
  if (actorSustainsOtherPower(actor, item) && glimmer.on) {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Облако Проблескамня: поддержание не добавляет к Феноменам.</div>`);
  } else if (actorSustainsOtherPower(actor, item)) {
    phenMod += SUSTAIN_PHEN_MOD;
    sustainPhenLine = `<div class="roll-threshold" style="font-size:0.85em;">Феномены: поддержание +${SUSTAIN_PHEN_MOD} (поддерживается другая психосила).</div>`;
  }
  if (resurgenceLine) talentLines.push(resurgenceLine);
  if (sacrificeLine) talentLines.push(sacrificeLine);
  if (choirLine) talentLines.push(choirLine);
  // Воздействие варпа (Книга Пустоты v4, «Астропатия»): каждая передача — 1d100
  // по таблице; переброс того же психотеста — та же передача, второй раз не бросается.
  if (isAstralTelepathy(item) && !opts.reroll) {
    const wr = await new Roll("1d100").evaluate();
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Воздействие варпа (1d100 = ${wr.total}; после Сосредоточения −20): ${esc(warpEffectByRoll(wr.total).text)}</div>`);
  }
  const pathLabel = PATH.label || "";
  // Динамический бонус Пути от характеристики (Телесная Конверсия: +T.b)
  const pathDynMod = PATH.dynamicTestMod
    ? (actor.system.characteristics?.[PATH.dynamicTestMod]?.bonus ?? 0) : 0;

  // Психофокус: отдельный тест W+0 (свободное действие, 1/ход). Успех → +10,
  // крит. успех (дубль на успехе) → +15, крит. провал (дубль на провале) → −10.
  // Качество привязанного предмета-Психофокуса (rules/psy-focus.mjs): Good.Q
  // +5 к полученному бонусу на силах резонирующей Дисциплины, Best.Q ещё и
  // снимает штраф крит. провала. Не у всякого Пути с focusTest есть предмет:
  // Руны Сигиллитов «считаются Best.Q на все Дисциплины» сами (PATH.focusQuality).
  let focusMod = 0, focusNote = "", focusRoll = null, focusPassed = false;
  if (PATH.focusTest) {
    const wpv = actor.system.characteristics?.wp?.total ?? 0;
    const savedFocus = opts.reroll ? opts.rolled?.focusRoll : null;
    if (savedFocus == null) focusRoll = await new Roll("1d100").evaluate();
    const fv      = savedFocus ?? focusRoll.total;
    rolledFocus   = fv;
    const fPass   = fv <= wpv;
    focusPassed   = fPass;
    const fDouble = (fv % 11 === 0) || fv === 100;
    const fEffect = focusQualityEffect(actor, item, PATH);
    const fResult = focusRollResult({ pass: fPass, double: fDouble }, fEffect);
    focusMod = fResult.mod;
    const fWord = (fPass && fDouble) ? "крит. успех" : fPass ? "успех" : fDouble ? "крит. провал" : "провал";
    const fCls  = focusMod >= 0 ? "roll-success" : "roll-failure";
    const fSource = fEffect.pathGranted ? PATH.label : fEffect.item?.name;
    const fItem = fSource
      ? ` <i>[${esc(fSource)}${fResult.itemBonus ? `: +${fResult.itemBonus} резонанс` : ""}${fResult.critFailIgnored ? ": штраф крит. провала игнорируется" : ""}]</i>`
      : "";
    focusNote = `<div class="roll-defense-note">${rollIcon("spark","#c98bff")}Психофокус (W ${wpv}): бросок <b>${fv}</b> → <span class="${fCls}">${fWord}${focusMod ? `, ${focusMod > 0 ? "+" : ""}${focusMod}` : ", без бонуса"}</span> к психотесту.${fItem} <i>(свободное действие, 1/ход, в свой Ход)</i></div>`;
  }
  const pathTestMod = (PATH.testMod || 0) + pathDynMod + focusMod + subTotals.testMod;
  // Заметка в карточку — только если хоть одна суб-механика реально отмечена
  // (subTotals.labels пуст у всех Путей без `subPaths`, и у Сигиллита без
  // отмеченных флажков — тогда действует только базовый Best.Q Психофокус).
  const subPathNote = subTotals.labels.length
    ? `Руны Сигиллитов: сложены — ${subTotals.labels.join(", ")}` +
      (opts.sigilliteSubs?.includes("incantation") ? " (Инкантация: действие манифестации на ступень выше)" : "")
    : "";

  const actorUpdates = {}; // накопленные изменения (Порча Варп-Шока, Раны Конверсии)

  // ── Эффективный PR по аспектам ─────────────────────────────────────────────
  // Псайкер может независимо снизить эPR для урона и дальности (минимум 1),
  // не трогая эPR психотеста. 0 в диалоге = использовать полный эPR.
  // Психическая Злоба прибавляет +2 ровно одному аспекту (дальность либо Dmg и
  // Pen), поэтому «полный эPR» у них свой; Исчисления ниже пересчитают оба.
  const clampPR  = (v, bonus = 0) => (v > 0 ? Math.max(1, Math.min(ePR, v)) : ePR) + bonus;
  const spiteBonusFor = aspect => (spiteChoice === aspect ? PSYCHIC_SPITE_BONUS : 0);
  let damagePR = clampPR(opts.damagePR || 0, spiteBonusFor("damage"));
  let rangePR  = clampPR(opts.rangePR  || 0, spiteBonusFor("range"));
  let aspectsDiffer = damagePR !== ePR || rangePR !== ePR;

  // wdbc-5kd/wdbc-ufns: Пробитие основного профиля — формула, не константа
  // («Разрушение» Pen=PR, «Сверхъестественный Шторм» Pen=PR×3, «Вихрь Рока»
  // Pen=2×Х где Х=½Успехи(окр.▲) — в данных «2*ceil(СУ/2)»). Раньше здесь был
  // собственный резолвер (голый \bPR\b-replace + mechFormulaTotalSafe) —
  // теперь то же самое место, что читает rating свойств оружия психосилы
  // (combat/weapon-properties.mjs::resolvePropRating): один резолвер формул на
  // damage/pen/rating, а не три независимых копии одной и той же подстановки
  // (та же причина, что у PR-подстановки в дайс-строках, wdbc-cy4z/wdbc-wv8u —
  // разошедшиеся копии рано или поздно расходятся МЕЖДУ собой, не только с
  // документацией). Раньше «PR» подставлялся, «СУ»/Cor.b — нет; теперь Пробитие
  // психосилы умеет то же самое, что Рейтинг записи Конструктора. Формула не
  // резолвится здесь СРАЗУ (deg ещё не известна, психотест ещё не брошен) —
  // atk.pen хранит СЫРУЮ формулу/число, реальное число считается ниже, вместе
  // с atkProps (там же уже есть {deg, rollData}).
  //
  // ── Профиль атаки и вариация броска ────────────────────────────────────────
  // Если выбран доп. профиль — берём его урон/тип/пробитие/свойства/урон-в-хар-ку,
  // иначе основной. Вариация добавляет свой модификатор к психотесту.
  const profile = (opts.profileIdx >= 0) ? (sys.profiles || [])[opts.profileIdx] : null;
  const atk = profile ? {
    damage:    profile.damage, damageType: profile.damageType || "energy",
    damageSubtype: profile.damageSubtype || "",
    // Пробитие доп. профиля — формула, как у основного (wdbc-1mwm9:
    // Devastating Rain, профиль C(Tx) — Pen PR); голое число по-прежнему валидно.
    pen:       profile.penetration ?? 0,
    props:     parsePsyPropsText(profile.propsText),
    charStat:  profile.charDamageStat || "",
    charForm:  profile.charDamageFormula || "",
    label:     profile.label || "профиль"
  } : {
    damage:    sys.damage, damageType: sys.damageType || "energy",
    damageSubtype: sys.damageSubtype || "",
    pen:       sys.penetration,
    props:     sys.weaponProps || [],
    charStat:  sys.charDamageStat || "",
    charForm:  sys.charDamageFormula || "",
    label:     "основной"
  };
  // Хвосты (rules/psy-tails.mjs): профиль Вытягивания Жизни — по ранению псайкера, тип Ветра Хаоса — раз и навсегда.
  const leech = tail === "lifeLeech" && !profile ? lifeLeechProfile(woundLevel(actor.system).displayKey) : null;
  if (leech) { atk.damage = leech.damage; atk.label = leech.label; }
  if (tail === "windOfChaos" && !profile) atk.damageType = await windOfChaosType(item);
  // Сфера Белого/Фантомного Пламени в руке: свойства сил Открытого Пламени.
  atk.props = sphereProps(actor, item, atk.props);
  const variant    = (opts.variantIdx >= 0) ? (sys.variants || [])[opts.variantIdx] : null;
  const variantMod = Number(variant?.testMod) || 0;
  // Искра Ненависти (core стр. 243): Пиромантия из Искры — Flame (2d10), по псайкеру (3d10).
  const sparkItem = psyGear.sparkPrepare(actor, item, atk, [...(game.user?.targets ?? [])][0]?.actor ?? null);

  const powerMod  = sys.testMod || 0; // собственный модификатор силы
  // Только autoMods — галочки приходят из диалога в opts.ruleMod, см.
  // комментарий в showManifestDialog выше.
  //
  // Держим и подписи, а не одну сумму (wdbc-lnl3): в карточке стояло намертво
  // «− 10 (😓 Усталость)», тогда как в Порог уходила фактическая сумма всех
  // автоматических штрафов — несколько уровней Усталости, выключенная силовая
  // броня, Перевес инвентаря. Порог считался верно, врала подпись, и понять
  // по карточке, откуда взялось число, было нельзя.
  const bodyMods = autoTestMods(actor, { kind: "power", power: item, char: cast.key === "logic" ? "int" : cast.key,
    // Цель — для правил «по носителю» (Аметист Искажения, ревью 01.12): без неё авто-поправки цели не видят.
    targetActor: [...(game.user?.targets ?? [])][0]?.actor ?? null });
  const fatigue = bodyMods.total;
  // Складываем тем же счётчиком, что и атака: галочка «ополовинить штраф»
  // делит сумму, только если она в минус, и округляет в пользу игрока.
  // Фокус Техники — +10 на психотест выбранной силы (rules/psyker-talents.mjs);
  // эPR порога — с надбавкой Злобы «в психотесте» (eprTest), без Проводника.
  const tfMod = techFocus ? TECHNIQUE_FOCUS_TEST_BONUS : 0;
  // Совиное Перо (руническая вязь, core-9): единственная цель несёт вязь с руной этого псайкера.
  // Вытягивание Жизни: Усталость даёт +10 вместо −10.
  const fatPen = tail === "lifeLeech" ? fatiguePenalty(actor, cast.key) : 0;
  const leechMod = fatPen < 0 ? 10 - fatPen : 0;
  if (leechMod) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Вытягивание Жизни: Усталость +10 вместо ${fatPen}.</div>`);
  const gripMod = tail === "deathgrip" ? deathgripBonus(actor, SKILL_RANKS) : 0;
  if (gripMod) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Смертельная Хватка: +${gripMod} за продвижение Medicae.</div>`);
  const owlMod = owlFeatherBonus(actor, spiteTargets, hasRuleFlag);
  if (owlMod) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Совиное Перо: цель несёт вашу личную руну — +${owlMod} к психотесту.</div>`);
  const threshold = attackThreshold({
    base: charVal + 5 * eprTest,
    mods: [opts.modifier || 0, opts.ruleMod || 0, pathTestMod, powerMod, variantMod, fatigue, tfMod, owlMod, leechMod, gripMod],
    halvePenalty: !!opts.halveRulePenalty
  });
  // Списание действия (пачка I3): ОД/Реакция по плану, пул Быстрого Плетения (отдельный пул 2 ОД,
  // выданный в начале боя) покрывает часть. Пул пересчитывался в плане, а не доверялся галочке окна.
  if (actionPlan) {
    const paidAction = await payManifestAction(actor, item, actionPlan);
    if (!paidAction.ok) {
      if (sacrificeKilledNow) {
        ui.notifications?.info(`${actor.name}: жертва убита, но на каст ОД не осталось — Путь «Жертва» ждёт следующего Хода (срок — T.b Ходов жертвы).`);
      }
      return;
    }
    talentLines.push(...paidAction.lines);
  }
  if (sacrificeConsume) await actor.unsetFlag?.("warhammer-dbc", SACRIFICE_FLAG);
  if (opts.reroll) {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">⚜ Переброс психотеста (Ключевая Сила): ${esc(opts.rerollNote || "")}. Результат прежней карточки заменён этим; те же модификаторы, поддержание и Феномен пересчитаны. Разовые траты первой попытки (ОД, Рун, Очки Возрождения/Проводника) заново не платились.</div>`);
  }
  const { roll, rv, rerollNote: ruleRerollNote } = await rollD100WithReroll(opts.ruleReroll ?? null);
  // Психострельба (книга стр. 289, core-5 п.2): Снаряд — как одиночный выстрел,
  // Обстрел/Шторм — как очереди: место попадания по перевёрнутому кубику
  // психотеста (attack-outcome.mjs::hitLocation). Психическая Точность перекрывает.
  if (!hitLocChosen && isPsychicShooting(sys)) hitLoc = rollHitLocation({ rv, hit: true }).label;
  if (ruleRerollNote) talentLines.push(ruleRerollNote);
  let { success, deg } = testOutcome(rv, threshold);
  const allRolls = focusRoll ? [roll, focusRoll] : [roll];
  allRolls.push(...traceRolls, ...conduitRolls);

  // Аэльдари, Безопасный режим: авто-успех, число успехов = тPR (mPR)
  if (opts.eldar && opts.mode === "safe") {
    success = true;
    deg = Math.max(1, mPR);
  }
  // Варп-Танцор (Чернокнижник): второй бросок A, берётся худший.
  // Экспертиза на псайкере (rules/psy-arms.mjs).
  if (!opts.eldar || opts.mode !== "safe") {
    const fate = otherFate(actor, { success, deg });
    ({ success, deg } = fate);
    if (fate.label) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">🎲 ${fate.label}</div>`);
  }
  if (!opts.reroll) await psyBodyAttempt(item);
  ({ success, deg } = await eliteManifestRoll(actor, item, opts, { success, deg, rv, threshold, charVal }, talentLines, allRolls));
  // Волна Варпа от манифестирующего (apps/sight-overlay.mjs): видят ГМ и чующие Варп
  // (активное Пси-чутьё) — остальным манифестация не показывается.
  if (success) {
    try {
      const { playWarpWave } = await import("../../apps/sight-overlay.mjs");
      const users = (game.users?.filter?.(u => u.active && (u.isGM || u.character?.getFlag?.("warhammer-dbc", "psySenseUntilNextTurn"))) ?? []).map(u => u.id);
      if (users.length) playWarpWave(actor, users);
    } catch (e) { console.warn("warhammer-dbc | волна Варпа:", e); }
  }
  // Энунциация (core-9): «не требует никакого теста» — Успехи заданы фразой.
  if (opts.enunciation) { success = true; deg = Math.max(1, Number(opts.enunciation.deg) || 1); }

  // Телесная Конверсия (книга стр. 291): только после успеха — +T.b Успехов и 1d10 урона в T.
  // Дубль Феномена решается по самому броску — добавленные Успехи на него не влияют.
  if (PATH.corpusConversion && success && pathAvailable(actor, PATH)) {
    // Матрица Тантал (стр. 224): 1d5 вместо 1d10; Астартес/Одержимым/Демонхостам — 1d10 и ½ Успехов (окр.▲).
    const cc = corpusConversionMode(actor, { astartes: isAstartes(actor), daemon: isDaemonActor(actor) });
    const tb = corpusBonusSuccesses(actor.system.characteristics?.t?.bonus, cc.half);
    deg += tb;
    const cr = await new Roll(cc.die).evaluate();
    allRolls.push(cr);
    const dmg = await applyCharDamage(actor, "t", cr.total);
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#8b0000;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия${cc.matrix ? " (Матрица Тантал)" : ""}: +${tb} Успехов${cc.half ? " (½ T.b)" : ""}, ${cr.total} урона в T (${cc.die}; ${dmg.before} → ${dmg.after}).</div>`);
  }

  // Замена Крови «Варп» (597-r6): +1 Успех на успешный психотест.
  if (success && hasRuleFlag(actor, "mutation.bloodReplacement.warpSuccess")) {
    deg += 1;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Замена Крови (Варп): +1 Успех.</div>`);
  }

  // ── Будет ли Феномен — решается СРАЗУ после психотеста ────────────────────
  // Раньше определялось ниже, прямо перед броском Феномена. Вынесено сюда
  // ради Исчислений (Sahara 3-28): «сразу после психотеста, но до бросков на
  // Феномен и эффекты психосилы» псайкер может снять 1 эPR и получить модификатор
  // до −2×I.b на бросок Феномена — эПР эффектов (урон, дальность, поддержание)
  // должны считаться уже после этого решения.
  let phenomena = false;
  const isDouble = (rv % 11 === 0) || rv === 100;
  if (PATH.phenOnly99) {
    // Руны Сигиллитов (стр. 101-102): «вызывает феномен только при выпадении
    // 99». Безопасный режим Феноменов не даёт и здесь — это общее правило
    // режима, а книжная оговорка Пути его только сужает, тем же приёмом, что
    // у Рун Судьбы/Битвы ниже.
    phenomena = (opts.mode === "normal") && rv === 99;
  } else if (PATH.phenOnly66) {
    // Руны Судьбы/Битвы: Феномен только на броске 66 в Обычном режиме.
    phenomena = (opts.mode === "normal") && success && rv === 66;
  } else if (opts.eldar) {
    // Эльдарские правила Феноменов по режимам:
    if (opts.mode === "safe") {
      phenomena = false;                                   // Безопасный — никогда
    } else if (opts.mode === "normal") {
      const critFail = !success && (isDouble || rv === 100);
      phenomena = (success && rv === 66) || critFail;      // дубль 66 на успехе или крит. провал
    } else { // push
      phenomena = !success || (success && isDouble);       // провал или дубль
    }
  } else if (MODE.phenomena === "always") {
    phenomena = true;
  } else if (MODE.phenomena === "double") {
    phenomena = (success && isDouble) || rv === 99;
  }
  // Сокрушение в Обычном режиме — только на 99; Изначальное Уничтожение — вместо Феномена сразу два Прорыва.
  const tailPhen = psyTailPhenomena(tail, opts.mode);
  if (tailPhen === "only99" && !opts.eldar && !PATH.phenOnly66) phenomena = rv === 99;
  const doublePeril = tailPhen === "doublePeril" && success && !opts.warpGifted && !opts.enunciation;
  if (doublePeril) phenomena = false;
  // Тизканский Якорь: в Обычном режиме Феномены на дублях не случаются (Poor — 99 всё ещё).
  if (phenomena && anchorSuppressesPhenomena(anchor, { mode: opts.mode, rv })) {
    phenomena = false;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#3a7a3a;">Тизканский Якорь: Варп стабилен — Феномен на дубле не вызван.</div>`);
  }
  if (anchorNote) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">${anchorNote}</div>`);
  // Бурлящий Поток (руническая вязь, core-9): в 4 м от носителя Феномен автоматический,
  // а если он и так случился бы — +30 к его броску.
  if (await churningStreamNear(actor)) {
    const cs = churningStreamPhenomena(phenomena, true);
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Бурлящий Поток (вязь в 4 м): ${phenomena ? `Феномен +${cs.phenMod}` : "Феномен вызван автоматически"}.</div>`);
    phenomena = cs.phenomena;
    phenMod += leadCagePhen(cs.phenMod, caged);
  }
  // Одарённый Варпом (rules/warp-gifted.mjs): «не вызывает Феноменов или Прорывов».
  if (opts.warpGifted) phenomena = false;
  // Энунциация (core-9): Феноменов не вызывает.
  if (opts.enunciation) phenomena = false;
  // Жертва: Феномен/Прорыв не в Усиленном режиме игнорируется — тело жертвы рассыпается пеплом.
  if (opts.path === "sacrifice" && phenomena && sacrificeIgnoresPhenomena(opts.mode)) {
    phenomena = false;
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">Жертва: Феномен проигнорирован — тело жертвы рассыпается пеплом.</div>`);
  }

  if (phenomena && await vampirePhenomenon(actor, talentLines, allRolls)) phenomena = false;
  if (phenomena && sustainPhenLine) talentLines.push(sustainPhenLine);
  if (phenomena && ampPhen) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;${ampPhen > 0 ? "color:#a33;" : ""}">${esc(amp.label)}: ${signedMod(ampPhen)} к броску Феномена.</div>`);

  // Исчисления: снять 1 эPR ради −2×I.b к броску Феномена. Спрашиваем только
  // когда Феномен действительно выпал, есть что снимать (эPR ≥ 2) и мод не нулевой.
  const innumMod = innumerationsMod(actor);
  if (phenomena && hasInnumerations(actor) && innumMod !== 0 && ePR > 1) {
    const take = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Исчисления — ${actor.name}` },
      content: `<p>«${esc(item.name)}» вызывает Феномен. Исчисления: снять <b>1 эPR</b> силы (эPR эффектов ${ePR} → ${ePR - 1}) ради <b>${innumMod}</b> к броску Феномена?</p>`,
      yes: { label: `Снять 1 эPR (${innumMod})` }, no: { label: "Нет" },
      rejectClose: false
    });
    if (take) {
      ePR -= 1;
      phenMod += innumMod;
      damagePR = clampPR(opts.damagePR || 0, spiteBonusFor("damage"));
      rangePR  = clampPR(opts.rangePR  || 0, spiteBonusFor("range"));
      aspectsDiffer = damagePR !== ePR || rangePR !== ePR;
      talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Исчисления: эPR эффектов −1 (теперь ${ePR}), бросок Феномена ${innumMod}.</div>`);
    }
  }

  if (caged) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Свинцовая Клеть: посторонние бонусы к Феноменам не действуют (кроме поддержания, Усиления и природы силы).</div>`);
  // Сердце Холодного Пламени (core стр. 243): тзинчит с Сердцем в 50 м — W+0, провал снимает эPR.
  const coldfireNear = success ? psyGear.coldfireNear(actor) : [];
  if (coldfireNear.length) {
    const cut = await psyGear.coldfireDisruption(actor, ePR, talentLines, allRolls, coldfireNear);
    if (cut <= 0) success = false;
    else if (cut !== ePR) {
      ePR = cut;
      damagePR = clampPR(opts.damagePR || 0, spiteBonusFor("damage"));
      rangePR  = clampPR(opts.rangePR  || 0, spiteBonusFor("range"));
      aspectsDiffer = damagePR !== ePR || rangePR !== ePR;
    }
  }

  // Пропускание (пачка I1, решение владельца 26.10.2026): строка в карточке — Проявлений Силы
  // как подсистемы нет. Психофокус удался и Феномена нет → «Проявлений нет».
  const channel = channelOutcome(actor, { path: opts.path, focusPassed, phenomena });
  if (channel === "quiet") {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Пропускание: Психофокус удался — <b>Проявлений Силы нет</b> (Феномена нет).</div>`);
  } else if (channel === "exposed") {
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Пропускание: Психофокус удался, но сила вызвала Феномен — проявление очевидно для всех.</div>`);
  }

  // Психосиловой Жезл (core стр. 262): бросок и Феномены играются сейчас, а сила не высвобождается и ложится в
  // жезл — до любых её эффектов (цели, срок, урон, призыв, сопротивление): дальше всё идёт как без успеха.
  let rodStoredText = "";
  const manifested = success;
  if (rodStore && success) {
    const { storeInForceRod } = await import("../../combat/force-rod.mjs");
    const r = await storeInForceRod(rodStore, actor, item, { deg, ePR, profileIdx: opts.profileIdx ?? -1, variantIdx: opts.variantIdx ?? -1 });
    if (r.ok) { success = false; rodStoredText = r.line; } else talentLines.push(r.line);
  }

  // wdbc-8m0x: сохраняем степень успеха НА ПРЕДМЕТЕ — единственное место, где
  // она переживает этот вызов (иначе deg был только локальной переменной,
  // видной лишь в этом одном чат-сообщении). Пишем при любой манифестации
  // (не только когда isSustained уже включён), чтобы число было готово к
  // моменту, когда игрок следом поставит галочку «Подд.». Провал — сброс в
  // null, поддерживать нечего.
  //
  // wdbc-1wvn: тем же приёмом сохраняем эPR психотеста — сустейн-баффы к
  // ДРУГИМ тестам (Sharpened Senses и подобные) обязаны считать бонус по эPR
  // МОМЕНТА КАСТА (книга), а не по текущему тPR персонажа на момент того
  // позднего теста. item-rules.mjs (modCharBonus:"pr") читает это поле вместо
  // currentRating, если оно не null.
  // Срок без поддержания (core-6 п.1): успешная манифестация силы со сроком включает её
  // записи Конструктора на этот срок (apps/effects.mjs::isItemActive); провал прежний срок не трогает.
  // Цели каста (core-6 6c): записи «на цель» действуют на всех выделенных при
  // успешной манифестации (Изменение (X)) — rules/psychic-sustain-target.mjs.
  if (success) {
    const uuids = [...(game.user?.targets ?? [])].map(t => t.actor?.uuid).filter(Boolean);
    await item.setFlag?.("warhammer-dbc", "psyTargets", uuids);
  }
  // Действовала ли сила ДО этого каста (окна вариантов: переброс провала и запрет повтора Веретена).
  const variantWasActive = !!item.system?.isSustained
    || psyTimedActive(item, { worldTime: game.time?.worldTime ?? 0, combat: combatOfCaster(actor) });
  {
    const dur = success ? psyDurationFor(sys, ePR, { deg, cor: Number(actor.system?.corruptionBonus) || 0 }) : null;
    if (dur) {
      await item.setFlag?.("warhammer-dbc", PSY_TIMED_FLAG, psyTimedState(dur, { worldTime: game.time?.worldTime ?? 0, combat: combatOfCaster(actor) }));
      await syncItemEffectsDisabled(item);
      talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Эффект действует ${dur.amount} ${{ round: "Раунд(ов)", minute: "мин.", hour: "ч.", day: "дн." }[dur.unit] ?? dur.unit} без поддержания — снимется сам.</div>`);
    }
  }
  // Медитация (Путь или подпуть Рун Сигиллитов): поддерживаемая сила развеется при Оглушении
  // (книга стр. 289, combat/psychic-sustain.mjs::dropMeditationOnStun).
  const viaMeditation = opts.path === "meditation" || (opts.sigilliteSubs ?? []).includes("meditation");
  // Заключение в жезл прежнее поддержание этой же силы не трогает — новой манифестации не было.
  if (!rodStoredText) await item.update({ "system.sustainedDegree": success ? deg : null, "system.sustainedEpr": success ? ePR : null });
  // Клеточный Контроль (стр. 332): после успешного каста — окно выбора эффекта (UI,
  // apps/psy-variant-choice.mjs); выбор ложится флагом на силу (rules/cellular-control.mjs).
  // Переброс (Ключевая Сила) после провала — сила проявилась впервые: окно тоже.
  if (success && (!opts.reroll || !variantWasActive) && /cellular control|клеточный контроль/i.test(String(item.name ?? ""))) {
    try { (await import("../../apps/psy-variant-choice.mjs")).openCellularChoice(item, deg); }
    catch (e) { console.warn("warhammer-dbc | окно Клеточного Контроля:", e); }
  }
  // Био-Пушка, Лепка Плоти, Живой Панцирь, Мантия Демон-Принца, Веретено Судьбы (6-core):
  // после успешного каста — окно выбора варианта (UI), выбор ложится на лист
  // (combat/psy-variant-apply.mjs). Не ждём окна: карточка каста идёт своим ходом.
  if (success && (!opts.reroll || !variantWasActive) && !rodStoredText && psyVariantKind(item)) {
    import("../../combat/psy-variant-apply.mjs").then(m => m.psyVariantOnSuccess(actor, item, { deg, epr: ePR, wasActive: variantWasActive }))
      .catch(e => console.warn("warhammer-dbc | окно варианта психосилы:", e));
  }
  if (!rodStoredText && (success && viaMeditation) !== !!item.getFlag?.("warhammer-dbc", "sustainMeditation"))
    await item.update({ "flags.warhammer-dbc.sustainMeditation": success && viaMeditation });
  // Психический Хор: сила держится на хоровом бPR — при распаде Хора развеивается (combat/psychic-choir.mjs).
  const choirCast = success && opts.path === "choir" ? (Number(rolledChoirBonus) || 0) : 0;
  if (!rodStoredText && choirCast !== (Number(item.getFlag?.("warhammer-dbc", "choirCastBonus")) || 0))
    await item.update(choirCast ? { "flags.warhammer-dbc.choirCastBonus": choirCast } : { "flags.warhammer-dbc.-=choirCastBonus": null });
  // Личный Фокус: выход цели из дальности поддержание не снимает (core-5 п.7б).
  const viaPersonal = opts.path === "personal";
  if (!rodStoredText && (success && viaPersonal) !== !!item.getFlag?.("warhammer-dbc", "sustainPersonal"))
    await item.update({ "flags.warhammer-dbc.sustainPersonal": success && viaPersonal });
  // Переброс провалился, а сила уже поддерживается прежним успехом: поддерживать нечего — снимается так же, как
  // галочкой «Подд.» (купленные свойства Силового Клинка, метка «бесплатная», цель — общим патчом).
  if (opts.reroll && !success && item.system?.isSustained) {
    await item.update(sustainOffPatch(item));
    await syncItemEffectsDisabled(item);
    talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Переброс провален: поддержание силы снято — прежний успех заменён провалом.</div>`);
  }

  // Рана в Реальности: галочка «бесплатная» из окна — только у удавшейся манифестации (поддерживать нечего,
  // если провал); пометка живёт на самой силе и гасится вместе с поддержанием.
  if (opts.woundFree && success && hasWoundInReality(actor) && !opts.reroll) {
    if (await setWoundFree(actor, item, true, { assumeSustained: true })) {
      talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Рана в Реальности: сила поддерживается бесплатно — тPR не снижается (поставьте «Подд.»). Аура Cor.b×2 м.</div>`);
    }
  }

  // wdbc-vxgd: Force Blade — «магазин» покупки свойств оружия за Успехи ЭТОГО
  // психотеста. Диалог сам пишет system.effects.weaponBuff на предмете; при
  // провале (нечего тратить) или отказе от диалога — Force Blade просто не
  // накладывает временных свойств (weaponBuff остаётся как после последнего
  // снятия поддержания).
  if (success && sys.hasWeaponShop) await runForceBladeShop(item, deg);
  // Клинки Силы (wdbc-1rno.28, apps/telekinetic-blades.mjs): Телекинетический Клинок кладёт
  // призванные клинки на лист, Лезвие — усиление на одно оружие, Точный Телекинез — руки.
  if (success) await runPsychicSummon(actor, item, { epr: ePR, deg, variantIdx: opts.variantIdx ?? -1 });


  // ── Цена в Рунах (wdbc-fsl9) ──────────────────────────────────────────────
  // Списывается ПОСЛЕ броска, потому что размер возврата зависит от исхода:
  // Rune Strike при провале возвращает I.b Рун (но не больше, чем на него же
  // и потрачено — вернуть больше, чем заплатил, книга не обещает). Достаток
  // Рун проверен ещё до открытия броска (showManifestDialog), здесь остаётся
  // только запись. Ветка целиком под гейтом Черты.
  let runeLine = "";
  if (PATH.runeCost && hasRuneMagic(actor) && !opts.reroll) {
    // wdbc-p2it: скидка Заготовленной Руны считается ДО charge (та же цена,
    // что уже показывал диалог) — если она реально применилась к ЭТОЙ
    // манифестации, метка «использована» ставится сразу после, отдельным
    // вызовом actor.setFlag: списание Рун идёт через actorUpdates/
    // actor.update ниже по конвейеру, а флаг — своя запись.
    const discount = preparedRuneDiscount(actor, item);
    const cost   = runeCostTotal(item, runeStrike, actor);
    const refund = (!manifested && runeStrike > 0)
      ? Math.min(runeStrikeRefund(actor), runeStrike * RUNE_STRIKE_COST) : 0;
    const before = runeValue(actor);
    const patch  = runeUpdate(actor, refund - cost);
    if (patch) Object.assign(actorUpdates, patch);
    const after = patch ? patch["system.resourcePools.runes"] : before;
    runeLine = `<div class="roll-threshold">Руны: −<b>${cost}</b> (бPR психосилы × 2`
      + (runeStrike ? `, из них ${runeStrike * RUNE_STRIKE_COST} на Рунный Удар +${runeStrike} эPR` : "")
      + (discount ? `, Заготовленная Руна: −${discount} (первая манифестация в этом бою)` : "")
      + `)${refund ? `, возврат за провал +<b>${refund}</b>` : ""}`
      + ` → осталось <b>${after}</b> из ${runeMax(actor)}</div>`;
    if (discount > 0) await markPreparedRuneUsed(actor);
  }

  // ── Импровизированная Руна (wdbc-exjp) ────────────────────────────────────
  // Талант Improvised Rune: манифестация ЕЩЁ НЕ изученной Руны через этот
  // Путь — «взамен получая 1 непоглощаемого R Dmg в руку и 1 урона в S, A и
  // W». Цена не заменяет обычную цену Рун выше (PATH.runeCost), а идёт
  // ДОПОЛНИТЕЛЬНО к ней — книга говорит «взамен», а не «вместо»: платится и
  // Рунами за саму манифестацию, и телом за то, что Руна не изучена. Платится
  // независимо от исхода психотеста — это цена ПОПЫТКИ сотворить неизвестную
  // Руну, а не цена успеха (та же логика, что у PATH.woundCost выше).
  let improviseLine = "";
  if (opts.improvisedRune && !opts.reroll) {
    Object.assign(actorUpdates, improvisedRuneCostUpdates(actor));
    improviseLine = `<div class="roll-threshold" style="color:#7a1010;">Импровизированная Руна: ` +
      "−1 непогл. Рана, −1 к Мод. S/A/W (не лечится психосилами, Судьбой/Бесчестием, медитацией).</div>";
  }

  // ── Авто-урон (для атакующих сил при успехе) ──────────────────────────────
  const isDamaging = ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) || tail === "infernalClaws";
  // wdbc-lui3: rating свойства психосилы может быть формулой с PR («2*PR» у
  // Blast/Devastating, «PR» у Linger) — резолвим тем же аспектом эПР, что и
  // урон (damagePR), ДО агрегации: aggregateAuto читает rating как голое
  // число (общий движок с обычным оружием, где rating всегда константа).
  // wdbc-kifa: плюс «СУ» книжного «Успехи» (deg этого психотеста, известна
  // только сейчас, после броска) и Cor.b/др. бонусы характеристик через
  // общий mechRollData(actor) — Felling(Cor.b) у Infernal Gaze.
  // wdbc-zlx7: свойства с requiredSuccesses (Neural Storm «3+ Успеха —
  // Shocking/Haywire», Fire Barrage/Bolt/Storm «N+ Успехов — поджигает»)
  // отсекаются здесь по deg ЭТОГО психотеста — ниже aggregateAuto/
  // buildTargetEffectButtons их уже не видят вовсе, как будто не было в
  // weaponProps.
  //
  // wdbc-ufns: «Х» (Vortex of Doom: Х=½Успехи(окр.▲), используется сразу в
  // damage/pen/Blast-rating/Linger-rating) — считается ОДИН раз здесь (та же
  // resolvePropRating, что и rating ниже — sys.xFormula пишется тем же
  // языком формул, «ceil(СУ/2)») и передаётся дальше через rollOpts.x во ВСЕ
  // резолверы этого предмета. Пусто у sys.xFormula → xValue=null → «Х» нигде
  // не подставляется, поведение любого другого предмета не меняется.
  // Надбавка Психической Злобы «в Dmg и Pen» идёт только урону и Пробитию — не
  // рейтингам свойств (Blast, Linger) и не «Х»: их считаем от эPR без неё.
  const ratingPR = damagePR - spiteBonusFor("damage");
  const xValue = sys.xFormula
    ? Number(resolvePropRating(sys.xFormula, ratingPR, { deg, rollData: mechRollData(actor) })) || 0
    : null;
  const rollOpts = { deg, rollData: mechRollData(actor), ...(xValue != null ? { x: xValue } : {}) };
  // Смертельная Хватка и Баллиста: выбор до броска урона (rules/psy-tails.mjs, combat/psy-tails-cast.mjs).
  let tailMode = "", ballista = null;
  if (success && tail === "deathgrip") {
    const { askSelect } = await import("../../combat/psyker-elite-common.mjs");
    tailMode = (await askSelect("Смертельная Хватка", "Как сжать орган", DEATHGRIP_MODES.map(m => ({ ...m, value: m.value || "plain" })))) || "plain";
    if (/inside/i.test(tailMode)) atk.damage = `${atk.damage}+1d10`;
  }
  if (success && tail === "ballista") {
    const { askBallista } = await import("../../combat/psy-tails-cast.mjs");
    ballista = await askBallista(actor, damagePR);
    Object.assign(atk, ballista?.atk ?? { damage: "" });
  }
  let atkProps   = filterPropsBySuccesses(
    resolvePropRatings(resolveWeaponPropsList(psyTailRawProps(tail, atk.props,
      { patron: actorPatronKey(actor), target: [...(game.user?.targets ?? [])][0]?.actor ?? null, caster: actor })), ratingPR, rollOpts),
    deg
  ).map(p => p.def?.key === "shocking" ? withTestMod(p, psyTailShockingMod(tail, ratingPR)) : p);
  // Нейральный Шторм: 3–4 Успеха — Shocking или Haywire на выбор, с 5 — оба.
  if (success && tail === "neuralStorm" && deg < 5 && atkProps.length > 1) {
    const { askSelect } = await import("../../combat/psyker-elite-common.mjs");
    const pick = await askSelect("Нейральный Шторм", "Свойство попаданий", [{ value: "shocking", label: "Shocking" }, { value: "haywire", label: "Haywire (0)" }]);
    atkProps = atkProps.filter(p => !["shocking", "haywire"].includes(p.def?.key) || p.def.key === (pick || "shocking"));
  }
  // wdbc-5kd/wdbc-ufns: тот же резолвер, что у rating выше — Пробитие никогда
  // не дайс (см. комментарий у atk.pen), поэтому дайс-ветка resolvePropRating
  // (вернула бы строку) здесь отбрасывается Number(...)||0, как и раньше
  // отбрасывала mechFormulaTotalSafe молчаливым 0 на «d» вне SAFE_REST — не
  // регрессия.
  const atkPen = Number(resolvePropRating(atk.pen, damagePR, rollOpts)) || 0;
  // Тот же движок, что читает system.weaponProps у обычного оружия
  // (module/combat/attack.mjs): без него Рвущее/Проверенное/Экстремальный урон
  // и подобные свойства атаки психосилы были только текстовой памяткой ниже,
  // а числа в бросок не попадали.
  const wp         = aggregateAuto(atkProps);
  let damageSection = "";
  // wdbc-ufns: «Х» подставляется той же текстовой заменой, что и «PR» —
  // damage остаётся дайс-капабельной строкой для Roll() ниже, через
  // resolvePropRating/mechFormulaTotalSafe (нет дайсов) её не провести.
  let dmgRaw = psyDamagePR(atk.damage, damagePR, Number(actor.system.psyker?.rating) || 0);
  if (xValue != null) dmgRaw = dmgRaw.replace(/Х/gi, String(xValue));
  // Tainted: +Cor.b к урону, как у оружия (combat/attack.mjs).
  if (wp.taintedCorB && dmgRaw) dmgRaw += `+${Number(actor.system.corruptionBonus) || 0}`;
  const dmgFormula = atk.damage
    ? applyDamageDiceMods(resolveCharFormula(dmgRaw, actor.system.characteristics, actor.system.corruptionBonus ?? 0), wp) : "";
  // Инфернальные Когти: W.b уничтоженной Выжиганием души — к урону всех когтей.
  const clawsBonus = tail === "infernalClaws" ? Number(actor.getFlag?.("warhammer-dbc", LAST_SOUL_BURN_FLAG)?.bonus) || 0 : 0;
  // Попадание, которое сила наносит позже сама (Корона, Клеть, Глаз Шторма, Бездна).
  const tailHit = tail && dmgFormula && tail !== "giftOfChaos" ? psyHitData({ actor, item, atk: { ...atk, props: atkProps.map(p => ({ key: p.key ?? p.def?.key, rating: p.rating })) }, pen: atkPen, wp, tail, pr: ratingPR, deg, formula: dmgFormula }) : null;
  const haywire = success && tail === "lightningBolt" ? await askLightningHaywire(lightningBoltHaywire(deg)) : null;
  const directDamage = !PSY_INDIRECT_DAMAGE.includes(tail) && !psyFieldOf(item);
  if (success && isDamaging && directDamage && atk.damage) {
    // Число попаданий по подтипу Психострельбы (стр. 290). Считается по самому
    // подтипу, а не по типу силы: в книге такие силы помечены «Атака ·
    // Психический Шторм · Стрельба», то есть powerType у них «Атака».
    const shootType = sys.shootSubtype || "";
    const shots = psychicHitCount(shootType, deg);
    // Оккультный Клинок (Кенетаи): одно попадание по цели атаки, Фокусированный Шторм — Pen/Dmg вместо лишних.
    const shape = eliteShotShape(actor, item, opts, { shootType, hits: shots.count, blast: wp.blastRating, damagePR });
    const hits  = tail === "infernalClaws" ? Math.ceil(ratingPR / 2) : ballista ? Math.max(1, damagePR) : shape.hits;
    const hitsNote = shots.label
      ? `${shots.label}: <b>${hits}</b> попад. (${shootType === "storm"
          ? `по 1 за каждый из ${deg} Успехов`
          : `по 1 за нечётный из ${deg} Успехов`}).`
      : "";
    try {
      const dtLabel = DAMAGE_TYPES[atk.damageType] || atk.damageType;
      const pen     = atkPen + shape.pen;
      const hitLines = [];
      let firstHitTotal = null, firstHit = null;
      for (let h = 0; h < hits; h++) {
        const dmgRoll = await new Roll(`${dmgFormula}${shape.dmg ? `+${shape.dmg}` : ""}${clawsBonus ? `+${clawsBonus}` : ""}`).evaluate();
        allRolls.push(dmgRoll);
        if (h === 0) firstHitTotal = dmgRoll.total;
        // Экстремальный урон (стр. 166-170) — тот же расчёт, что у оружия.
        // Очередь (Обстрел/Шторм): первые два попадания — в место по кубику, остальные в Торс
        // (attack-outcome.mjs::locationForHit, как у оружия); Точность — все в названное место.
        const aimed = ballista?.aim ? await ballista.aim(allRolls) : "";
        const hLoc = aimed ? aimed : hitLocChosen ? hitLoc : locationForHit(h, { label: hitLoc, hitsCount: hits });
        const ext = await rollExtremeDamage(dmgRoll, { wp, damageType: atk.damageType, hitLocation: hLoc, attacker: actor });
        if (ext.exRoll) allRolls.push(ext.exRoll);
        firstHit ??= { total: dmgRoll.total, loc: hLoc, hasExtreme: ext.hasExtreme };
        const extStr = ext.hasExtreme ? `
              <div class="roll-extreme-block">
                <b>Экстремальный урон</b> · d5: ${ext.extremeLevel}
                ${ext.critEffect ? `<div class="roll-crit-effect">${ext.critEffect}</div>` : ""}
              </div>` : "";
        hitLines.push(`
            <div class="roll-damage-hit">
              <span>${hits > 1 ? `Попадание #${h + 1}` : "Урон"} (${dtLabel}, Проб. ${pen}): <b>${dmgRoll.total}</b></span>
              <button class="wh-apply-dmg-btn" type="button"
                data-damage="${dmgRoll.total}" data-penetration="${pen}"
                data-damage-type="${atk.damageType}" data-damage-subtype="${atk.damageSubtype}"
                data-hit-location="${esc(hLoc)}"
                data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}" data-attacker-uuid="${actor.uuid}"
                data-psychic="1" data-psy-power-type="${esc(item.system?.powerType || "")}"
                data-psy-indirect="${isIndirectPower(item.system) ? 1 : ""}"
               ${psyHitAttrs(wp, { hasExtreme: ext.hasExtreme, haywire })}${tail ? psyTailAttrs(tail, { pr: ratingPR, deg, itemUuid: item.uuid, formula: tail === "stormOfChange" ? dmgFormula : tailMode, heal: leech?.heal ?? "" }) : ""}>
                ${dmgRoll.total} → ${esc(hLoc)}
              </button>
            </div>${extStr}`);
      }
      // wdbc-86rm: Дуга (wp.arcRating/arcDamage, module/combat/weapon-
      // properties.mjs::aggregateAuto) у психосил не рисовала кнопку вовсе —
      // buildTargetEffectButtons её не строит (arc: {auto:{arc:null}}, без
      // targetEffect), настоящая кнопка .wh-arc-btn до сих пор жила только в
      // attack-card.mjs (обычное оружие). Тот же гейт «первое попадание
      // очереди достигло порога X» и та же разметка — обработчик в hooks.mjs
      // (.wh-arc-btn) общий, ничего своего заводить не пришлось.
      const arcBtn = (wp.arcRating > 0 && firstHitTotal != null && firstHitTotal >= wp.arcRating) ? `
        <button class="wh-arc-btn" type="button"
          data-arc-damage="${wp.arcDamage}" data-weapon-name="${esc(item.name)}"${arcExtraAttrs(wp)}
          data-attacker="${esc(actor.name)}" data-attacker-uuid="${actor.uuid}">
          ⚡ Дуга: выберите поражённую цель → ближайшая вторая в 5м (${wp.arcDamage}(El) Pen ${wp.arcDamage})
        </button>` : "";
      // Шаблон Взрывной психосилы — та же кнопка, что у оружия (hooks.mjs .wh-place-template-btn):
      // накрытые становятся целями, а псайкер с Эгидой Воли сразу снимает до ½PR из них.
      // Остаётся (Linger) — та же стоящая зона, что у оружия; Дыхание (Spray) — конус на дальность силы;
      // ландшафт хвоста (Шторм Перемен, Борей, Тяжесть Мира) ставится вместе с шаблоном.
      const coneM = wp.spray ? parseRangeMeters(sys.range, rangePR) || 0 : 0;
      const tplM = wp.blastRating > 0 ? wp.blastRating : coneM;
      const lingerAttrs = hasLinger(wp) && firstHit ? ` data-linger="${wp.lingerRating}" data-linger-drift="${wp.lingerDrift ?? 0}"
          data-damage="${firstHit.total}" data-penetration="${pen}" data-damage-type="${atk.damageType}" data-damage-subtype="${atk.damageSubtype}"
          data-hit-location="${esc(firstHit.loc)}" data-attacker="${esc(actor.name)}"
          data-psychic="1" data-psy-power-type="${esc(sys.powerType || "")}" data-psy-indirect="${isIndirectPower(item.system) ? 1 : ""}"${psyHitAttrs(wp, { hasExtreme: firstHit.hasExtreme, haywire })}` : "";
      const blastBtn = tplM > 0 && !shape.noTemplate ? `
        <button class="wh-place-template-btn" type="button" data-shape="${wp.blastRating > 0 ? "circle" : "cone"}" data-meters="${tplM}"
          data-weapon-name="${esc(item.name)}" data-attacker-uuid="${actor.uuid}" data-item-uuid="${esc(item.uuid)}"${lingerAttrs}${psyTailTerrain(tail) ? ` data-psy-terrain="${psyTailTerrain(tail)}"` : ""}>
          🎯 Разместить ${wp.blastRating > 0 ? `шаблон Blast(${wp.blastRating} м)` : `конус (${tplM} м)`}${lingerAttrs ? ` «Остаётся» (${wp.lingerRating} раунд.)` : ""} и отметить цели
        </button>` : "";
      damageSection = `
          <div class="roll-damage-section">
            ${hitsNote ? `<div class="roll-threshold" style="font-size:0.82em;">${hitsNote}${profile ? ` Профиль «${atk.label}».` : ""} Вторичные цели (в 2м) — попадания в Торс.</div>` : (profile ? `<div class="roll-threshold" style="font-size:0.82em;">Профиль «${atk.label}».</div>` : "")}
            ${shape.line}${hitLines.join("")}
            ${arcBtn}
            ${blastBtn}
          </div>`;
    } catch(e) {
      ui.notifications.warn(`Не удалось бросить урон психосилы: ${atk.damage}`);
      console.error(e);
    }
  }

  // ── Урон в характеристику (если задан) ─────────────────────────────────────
  let charDamageSection = "";
  if (success && atk.charStat && atk.charForm) {
    try {
      const cdRoll = await new Roll(String(atk.charForm).replace(/\bPR\b/gi, damagePR)).evaluate();
      allRolls.push(cdRoll);
      const cdAbbr = CHARACTERISTICS[atk.charStat]?.abbr || atk.charStat.toUpperCase();
      charDamageSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон в характеристику <b>${cdAbbr}</b>: <b>${cdRoll.total}</b></div>
            ${charDamageButtonHtml({ amount: cdRoll.total, keys: [atk.charStat] }, { source: item.name ?? "" })}
          </div>`;
    } catch {
      ui.notifications.warn(`Не удалось бросить урон в характеристику: ${atk.charForm}`);
    }
  }

  // ── Свойства атаки психосилы: памятки + кнопки эффектов на цель ─────────────
  let attackPropsSection = "";
  if (success && !psyFieldOf(item) && (isDamaging || PSY_HIT_EFFECTS.includes(tail)) && atkProps.length && !(tail && PSY_INDIRECT_DAMAGE.includes(tail) && tail !== "foulCage" && tail !== "eyeOfTheStorm")) {
    const propBlock  = buildPropertyChatBlock(atkProps);
    // Психосилы обходят иммунитеты Daemonic (core, Трейт Daemonic (X)).
    const tailProps = psyTailEffectProps(tail, atkProps, { pr: ratingPR });
    const btnProps = [...(tail === "thundergod" ? atkProps.filter(p => p.def?.key !== "shocking") : atkProps), ...tailProps];
    const effectBtns = buildTargetEffectButtons(btnProps, { hit: true, deg, daemonBypass: true,
      psy: tail ? { tail, itemUuid: item.uuid, pr: ratingPR } : null });
    attackPropsSection = (propBlock || "") + (effectBtns || "");
  }

  const field = success ? psyFieldOf(item) : "";
  if (field) {
    const { psyFieldCardHtml, psyFieldOnSuccess } = await import("../../combat/psy-fields.mjs");
    attackPropsSection += psyFieldCardHtml(field, { actor, item, pr: ratingPR, deg });
    talentLines.push(...await psyFieldOnSuccess(field, { actor, item, pr: ratingPR }));
  }
  if (success) attackPropsSection += await (await import("../../combat/actor-control-cast.mjs")).controlOnSuccess(actor, item, { pr: ratingPR, deg });
  if (success && tail) {
    attackPropsSection += psyTailCardHtml(tail, { actor, item, pr: ratingPR, deg, rangePR, hit: tailHit });
    talentLines.push(...await psyTailOnSuccess(tail, { actor, item, pr: ratingPR, hit: tailHit, allRolls, wp }));
    if (clawsBonus) talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Инфернальные Когти: душа уничтожена — +${clawsBonus} урона (W.b).</div>`);
    if (tail === "infernalClaws") await actor.unsetFlag?.("warhammer-dbc", LAST_SOUL_BURN_FLAG);
    // Тяжесть Мира: урона нет (Grav сам), но зона — Трудный Ландшафт.
    if (tail === "weightOfTheWorld" && !damageSection && wp.blastRating > 0) {
      attackPropsSection += `
      <button class="wh-place-template-btn" type="button" data-shape="circle" data-meters="${wp.blastRating}" data-weapon-name="${esc(item.name)}"
        data-attacker-uuid="${actor.uuid}" data-item-uuid="${esc(item.uuid)}" data-psy-terrain="${psyTailTerrain(tail)}">🎯 Разместить шаблон Blast(${wp.blastRating} м) и отметить цели</button>`;
    }
  }

  // wdbc-ufns: «Разместить Вихрь» — персистентная зона (module/regions/
  // vortex-zone.mjs) для предметов с sys.vortexPersistent (сейчас только
  // Vortex of Doom). xValue уже посчитан выше (sys.xFormula), тот же, что
  // ушёл в damage/pen/Blast-rating этого попадания.
  if (success && sys.vortexPersistent && xValue != null && xValue > 0) {
    attackPropsSection += `
      <div class="roll-threshold" style="margin-top:4px;">
        <button type="button" class="wh-vortex-place-btn"
          data-x-value="${xValue}" data-owner-uuid="${esc(actor.uuid)}"
          data-item-uuid="${esc(item.uuid)}" data-item-name="${esc(item.name)}">
          🌀 Разместить Вихрь (Х=${xValue})
        </button>
      </div>`;
  }

  // ── Феномен / Прорыв ──────────────────────────────────────────────────────
  // Будет ли Феномен — решено выше (phenomena), сразу после психотеста.
  let phenSection = "";
  let perilTriggered = false;
  if (phenomena) {
    // Психический Локус: Успехи места ×5 вниз, место теряет 1 Успех (только первая попытка — переброс не платит второй раз).
    if (opts.locus && !opts.reroll) {
      const u = locusUsable(actor, locusHere(actor));
      const cut = u.ok ? await spendPsychicLocus(actor, u.reduction) : 0;
      if (cut) {
        phenMod -= cut;
        talentLines.push(`<div class="roll-threshold" style="font-size:0.85em;">Психический Локус: −${cut} к броску Феномена, у места осталось ${Math.max(0, cut / 5 - 1)} Успехов.</div>`);
      }
    }
    let phenRoll = await new Roll(`1d100 + ${phenMod}`).evaluate();
    allRolls.push(phenRoll);
    // Любимец Варпа: «бросает два кубика на Феномены (но не Прорывы) и может
    // выбрать любой из них». Выше на таблице — хуже (Прорыв в самом конце), так
    // что лучший выбор всегда меньший бросок; выбираем его и показываем второй.
    let favouredNote = "";
    if (hasFavouredByTheWarp(actor)) {
      const second = await new Roll(`1d100 + ${phenMod}`).evaluate();
      allRolls.push(second);
      const [keep, drop] = second.total < phenRoll.total ? [second, phenRoll] : [phenRoll, second];
      favouredNote = ` <i>(Любимец Варпа: два броска ${phenRoll.total} и ${second.total} — взят меньший, отброшен ${drop.total}: ${esc(getPhenomenon(drop.total).label)})</i>`;
      phenRoll = keep;
    }
    const phenVal = phenRoll.total;
    const phen = getPhenomenon(phenVal);
    phenSection = `
        <div class="psy-phenomenon">
          <div class="psy-phen-header">⚠️ Психический Феномен (бросок ${phenVal}${phenMod !== 0 ? `, мод ${phenMod >= 0 ? "+" : ""}${phenMod}` : ""})${favouredNote}</div>
          <div class="psy-phen-name">${phen.label}</div>
          <div class="psy-phen-text">${phen.text}</div>
          ${phen.overflow ? "" : phenCardFx(actor, phen, { daemonicNature: !!NAT.ignoresOwnPhenomena })}
        </div>`;

    // Прорыв (если Феномен переходит в Прорыв); усиленная Шпилем сила — шпиль взрывается вместо Прорыва.
    if (phen.peril && spires.length) {
      phenSection += await explodeSpires(spires, actor, "Прорыв");
    } else if (phen.peril) {
      perilTriggered = true;
      const perilRoll = await rollPeril(actor, allRolls);
      const peril = getPeril(perilRoll.total);
      phenSection += `
          <div class="psy-peril">
            <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ! (бросок ${perilRoll.total})${perilRoll.note}</div>
            <div class="psy-peril-name">${peril.label}</div>
            <div class="psy-peril-text">${peril.text}</div>
            ${phenCardFx(actor, peril, { peril: true })}
          </div>`;
    }
    // «Усмирение Варпа» (Очко Бесчестия, Cor 20+) — переброс Феномена/Прорыва
    // прямо с карточки; Имперское Санкционирование добавляет бесплатный
    // переброс Прорыва после оплаченного переброса Феномена (combat/calm-warp.mjs).
    phenSection += calmWarpButtonsHtml(actor, { phenMod, peril: perilTriggered, powerUuid: item.uuid });
    // Варп-Замок (Талант Псайканы, пачка I2): игнорировать выпавший Феномен/Прорыв ценой 1d5 E в голову.
    phenSection += warpLockButtonsHtml(actor) + psyGear.coldfireButtonHtml(actor);
    // Трон Хаоса (core стр. 260): игнорировать эффект на себе за 10 Ран щита трона.
    phenSection += (await import("../../combat/chaos-throne.mjs")).throneIgnoreButtonHtml(actor);
    // Тралл-Вирд (core-12-m п.8): Миньон принимает Феномен/Прорыв на себя ценой жизни.
    phenSection += (await import("../../combat/thrall-wyrd.mjs")).thrallWyrdButtonHtml(actor);
    // Лабиринт Трещин (руническая вязь) и Чёрный Язык (Фетиш) — core-9.
    phenSection += labyrinthButtonsHtml(actor, { peril: perilTriggered, ePR }) + blackTongueButtonsHtml(actor);
  } else if (opts.mode === "safe") {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;">Безопасный режим — Феномены не вызываются.</div>`;
  } else {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;color:#3a7a3a;">Феномен не вызван.</div>`;
  }

  if (doublePeril) {
    perilTriggered = true;
    for (let i = 0; i < 2; i++) {
      const perilRoll = await rollPeril(actor, allRolls);
      const peril = getPeril(perilRoll.total);
      phenSection += `
          <div class="psy-peril">
            <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ ${i + 1} из 2: ${esc(item.name)} (бросок ${perilRoll.total})${perilRoll.note}</div>
            <div class="psy-peril-name">${peril.label}</div>
            <div class="psy-peril-text">${peril.text}</div>
            ${phenCardFx(actor, peril, { peril: true })}
          </div>`;
    }
    phenSection += warpLockButtonsHtml(actor);
  }

  // Гвозди Мясника (Берсерк Кхорна): «Если он Псайкер, персонаж вызывает Прорыв на каждой успешной манифестации
  // психосилы» — Прорыв выпадает сам, без Феномена (и в Безопасном режиме тоже).
  let forcedPeril = false;
  // Жезл: Прорыв выпадает при заключении (бросок манифестации), разряд его не повторяет.
  const nailsCast = (success || !!rodStoredText) && !opts.enunciation?.rod;
  if (nailsCast && !perilTriggered && nailsForcePeril(actor) && spires.length) {
    phenSection += await explodeSpires(spires, actor, "Прорыв");
  } else if (nailsCast && !perilTriggered && nailsForcePeril(actor)) {
    forcedPeril = true;
    perilTriggered = true;
    const perilRoll = await rollPeril(actor, allRolls);
    const peril = getPeril(perilRoll.total);
    phenSection += `
        <div class="psy-peril">
          <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ! Гвозди Мясника (бросок ${perilRoll.total})${perilRoll.note}</div>
          <div class="psy-peril-name">${peril.label}</div>
          <div class="psy-peril-text">${peril.text}</div>
          ${phenCardFx(actor, peril, { peril: true })}
        </div>`;
    phenSection += warpLockButtonsHtml(actor);
  }
  // Мощь Переполняет (Дикий Псайкер): Варп-Прорыв сверх обычных Феноменов/Прорывов.
  const eliteExtra = await eliteExtraPeril(actor, opts, allRolls);
  if (eliteExtra) { phenSection += eliteExtra + warpLockButtonsHtml(actor); perilTriggered = true; forcedPeril = true; }
  // Корона Просперо (снаряжение, core стр. 251): Тзинчит при Феномене/Прорыве бросает 1d100 — 1–81 игнорирует сам, 99 — ещё Феномен.
  if (phenomena || perilTriggered) {
    const [{ crownOfProsperoHtml }, { isItemActive }] = await Promise.all([import("../../combat/crown-of-prospero.mjs"), import("../../apps/effects.mjs")]);
    phenSection += await crownOfProsperoHtml(actor, allRolls, { isActive: isItemActive, phenMod, daemonicNature: !!NAT.ignoresOwnPhenomena });
  }
  talentLines.push(...await eliteManifestAfter(actor, item, opts, { success, deg, ePR, phenomena, perilTriggered }));
  // Искра Ненависти: 1 непоглощаемый E в голову за применение (Good — Cor+10, Best — без урона).
  if (sparkItem && !opts.reroll) await psyGear.sparkAfter(actor, sparkItem, { phenomena }, talentLines, allRolls);
  // Письмена Крови (руническая вязь на помещении, core-9): эPR R в голову и Кровотечение.
  if (!opts.reroll) {
    const blood = await applyBloodScript(actor, ePR);
    if (blood) talentLines.push(blood);
  }

  // ── Варп-Шок: не-Хаоситы получают Порчу при Феномене (1d5 при Прорыве) ──────
  let warpShockSection = "";
  // Сколько Порчи эта карточка добавила (после Взгляда в Бездну; ниже, после записи, сверено с фактом): переброс психотеста Ключевой Силой
  // снимает ровно столько (combat/psyker-pools.mjs::returnWarpShock), а не пересчитывает заново — Порча других
  // источников и прежние ручные правки не трогаются.
  let warpShockApplied = 0;
  // Хаосит — Демонический дар или еретик (alignment, как в rules/perfect-sorcerer.mjs).
  const chaosPsyker = NAT.isChaos || actor.system?.alignment === "heretic";
  if ((phenomena && !chaosPsyker) || forcedPeril) {
    let corrAmt = 1;
    if (perilTriggered) {
      const corrRoll = await new Roll("1d5").evaluate();
      allRolls.push(corrRoll);
      corrAmt = corrRoll.total;
    }
    // Взгляд в Бездну (rules/defiance-talents.mjs): «на 1 Порчи меньше от
    // эффектов … Варп-Шока» — за каждое взятие, не ниже нуля.
    const gaze = Math.min(corrAmt, gazeIntoAbyssReduction(actor));
    corrAmt -= gaze;
    const curCorr = actor.system.corruption?.value || 0;
    // Насыщение (стр. 439, core-10 п.8): с Cor 90 Порчи от Феноменов и Прорывов нет (кроме лоялистов).
    const saturated = corrAmt > 0 && corruptionSaturated({ cor: curCorr, alignment: actor.system?.alignment, source: perilTriggered ? "peril" : "phenomenon" });
    if (saturated) corrAmt = 0;
    if (corrAmt > 0) { actorUpdates["system.corruption.value"] = curCorr + corrAmt; warpShockApplied = corrAmt; }
    warpShockSection = saturated
      ? `<div class="psy-warpshock">🌀 Варп-Шок: Насыщение Порчей (Cor ${curCorr}) — от Феноменов и Прорывов Порча больше не прибавляется.</div>`
      : `<div class="psy-warpshock">🌀 Варп-Шок: <b>+${corrAmt} Порчи</b>${gaze ? ` (Взгляд в Бездну −${gaze})` : ""}${perilTriggered ? " (1d5 — за Прорыв)" : ""}. Не-Хаоситы в радиусе PR×5 м от Прорыва: тест W+0 или +1 Порчи.</div>`;
  } else if (phenomena && NAT.isChaos) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:#5a4a30;">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
  } else if (phenomena) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:#5a4a30;">Варп-Шок: псайкер-Хаосит Порчи за свой Феномен не получает.</div>`;
  }
  // Колдовство (книга стр. 293, core-5 п.9): «Псайкеры не-Хаоситы получают 1 Порчи … при каждой
  // ее успешной манифестации». Складывается с Порчей Варп-Шока этой же карточки.
  if (success && sys.discipline === "sorcery" && actor.system?.alignment !== "heretic" && !opts.reroll) {
    const base = actorUpdates["system.corruption.value"] ?? (actor.system.corruption?.value || 0);
    actorUpdates["system.corruption.value"] = Math.min(100, base + 1);
    warpShockSection += `<div class="roll-threshold" style="font-size:0.85em;color:#a33;">Колдовство: не-Хаосит — <b>+1 Порчи</b> за успешную манифестацию.</div>`;
  }

  // ── Тест Сопротивления ЦЕЛИ (wdbc-5vf4) ────────────────────────────────────
  // Книжный формат «Психотест X vs Y+N» — при успешной манифестации цель
  // защищается СВОИМ тестом Y+N (см. sys.resistChar/resistMod, психика-power.mjs).
  // Только при успехе: провал манифестации — до цели дело не доходит, книжные
  // тексты («Победа: …») всегда завязаны на исход психотеста кастера.
  let resistSection = "";
  if (success && sys.resistChar) {
    const resistAbbr = CHARACTERISTICS[sys.resistChar]?.abbr ?? sys.resistChar.toUpperCase();
    const resistMod  = Number(sys.resistMod) || 0;
    const resistModTxt = `${resistMod >= 0 ? "+" : ""}${resistMod}`;
    // Тот же таргет сцены, что уже читает ruleRollModsHtml выше в
    // showManifestDialog — если игрок сменил цель между открытием диалога и
    // нажатием «Психотест!», в карточку идёт актуальный на МОМЕНТ броска.
    const targetToken = [...(game.user?.targets ?? [])][0] ?? null;
    const targetActor = targetToken?.actor ?? null;
    // data-discipline/data-target-token-uuid (wdbc-1rno, Фатализм/Нургл):
    // дисциплина силы и UUID ТОКЕНА (не актора — нужна геометрия сцены, rules/
    // fatalism.mjs::tokensWithinRadius) едут вместе с запросом. hooks.mjs
    // проверяет, не защищён ли токен аурой Фатализма, ДО открытия обычного
    // диалога Характеристики, и если да — тест не открывает вовсе, эффекты
    // силы игнорируются книжно («игнорируют эффекты», не «получают бонус на
    // сопротивление»).
    // Хор Хворей: каждый слышащий в 30 м, а не одна цель.
    const choir = tail === "choirOfPoxes" ? tokensWithinRadius(actor.token ?? actor.getActiveTokens?.(false, true)?.[0] ?? null, 30)
      .map(t => ({ token: t, hit: choirTarget(t.actor) })).filter(x => x.hit) : null;
    const resistButton = (targetActor, tokenUuid, add = 0) => `<button type="button" class="psy-resist-request-btn"
           data-target-uuid="${esc(targetActor.uuid)}" data-caster-uuid="${esc(actor.uuid)}"
           data-char-key="${esc(sys.resistChar)}" data-mod="${resistMod + add}"
           data-discipline="${esc(sys.discipline || "")}"
           data-subtype="${esc(sys.subtype || "")}"
           data-target-token-uuid="${esc(tokenUuid || "")}"
           data-item-uuid="${esc(item.uuid)}"
           data-psy-indirect="${isIndirectPower(item.system) ? 1 : ""}"
           ${psyResistDataset({ deg, success, threshold, roll: rv, unnatural: hasUnnaturalCharacteristic(actor, cast.key) })}
           data-label="${esc(`Сопротивление: ${item.name}`)}">
           📨 Запросить тест Сопротивления у ${esc(targetActor.name)}${add ? ` (${add > 0 ? "+" : ""}${add})` : ""}
         </button>`;
    const resistBtn = choir ? choir.map(x => resistButton(x.token.actor, x.token.uuid, x.hit.mod)).join("") || "В 30 м нет тех, кто услышит."
      : targetActor ? resistButton(targetActor, targetToken?.document?.uuid)
        // Принуждение: откровенно суицидальный приказ — +20 цели на встречный.
        + (itemHasName(item, "Compel") ? `<div style="font-size:0.85em;">Суицидальный приказ:</div>${resistButton(targetActor, targetToken?.document?.uuid, 20)}` : "")
      : `<div class="roll-threshold" style="font-size:0.78em;opacity:0.8;">Наведите цель (T на токене сцены) до манифестации — тогда кнопка откроет тест сразу у неё.</div>`;
    resistSection = `
        <div class="psy-resist-section roll-threshold">
          Цель делает встречный тест Сопротивления: <b>${resistAbbr} ${resistModTxt}</b> против ${deg} Успехов псайкера (Порог ${threshold})
          ${resistBtn}
        </div>`;
  }

  // ── Затупленная цель (wdbc-j8cn, rules/blunted.mjs) ──────────────────────
  // Черта Blunted (X) или Подавляющее поле друкхарийской брони: кастер
  // проходит Psyniscience−10×X, при Провале цель игнорирует эффект целиком.
  // Порог считается здесь же — игроку не нужно искать навык и вычитать.
  let bluntedSection = "";
  if (success) {
    const bTarget = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    const bt = bluntedCasterTest(actor, bTarget, item, (sys.weaponProps || []).map(p => p?.key));
    if (bt) {
      const base = Number(actor.system.skills?.[bt.skill]?.total ?? -20) || 0;
      const modTxt = `${bt.mod >= 0 ? "+" : "−"}${Math.abs(bt.mod)}`;
      bluntedSection = `
        <div class="roll-threshold" style="color:#c07000;">
          ${esc(bTarget.name)} — Затупленный (${bt.rating}): пройдите <b>${bt.label} ${modTxt}</b>
          (Порог <b>${base + bt.mod}</b>). При Провале цель полностью игнорирует эффект силы.
        </div>`;
    }
  }

  // ── Ментальный Гнев (Талант Берсерка, combat/mental-rage.mjs) ─────────────
  // Решение воздействовать на разум цели в Ярости — Ступор кастеру на 1 Раунд, эффект цели игнорируется.
  // Исход психотеста не важен; переброс Ступор заново не накладывает.
  const mentalRageSection = opts.reroll ? ""
    : await applyMentalRage(actor, item, [...(game.user?.targets ?? [])].map(t => t.actor ?? null));

  // ── Парирование психосилы Талантом «Щит Клинков» (wdbc-bwf9) ──────────────
  // Отдельная секция, а не общий defenseSection карточки атаки: от психосилы
  // не Уклоняются, Вираж и Сжатие к ней тоже не относятся, а само Парирование
  // отменяет не попадание, а эффекты силы. Кнопка показывается всегда, когда
  // манифестация удалась, — право на неё проверяется у ЗАЩИЩАЮЩЕГОСЯ в момент
  // клика (module/combat/blade-shield.mjs::canParryPsychic): на момент рендера
  // карточки токен защищающегося ещё не выбран, тот же приём, что у Сжатия.
  // Только ВРАЖДЕБНАЯ психосила: книга даёт Щиту Клинков парировать «вражеские
  // психосилы», а собственное благословение или самобаф парировать не от кого.
  // Признак враждебности тот же, что уже читает карточка: сила либо наносит
  // урон (powerType), либо требует от цели теста Сопротивления.
  const hostilePower = isDamaging || !!sys.resistChar;
  const bladeShieldSection = success && hostilePower
    ? `<div class="psy-parry-section roll-threshold">
         <button type="button" class="psy-blade-shield-btn"
           data-power-name="${esc(item.name)}" data-epr="${ePR}"
           title="Талант «Щит Клинков» + силовое эльдарское / психосиловое психокостяное оружие или ноктиковый щит в руках">
           ${rollIcon("sword")}Парировать психосилу (Щит Клинков)
         </button>
         <div style="font-size:0.78em;opacity:0.8;">Выберите токен защищающегося на сцене — Талант и предмет в руках проверятся сами.</div>
       </div>`
    : "";

  // Применяем накопленные изменения (Раны/Порча)
  const corrBefore = Number(actor.system?.corruption?.value) || 0;
  if (Object.keys(actorUpdates).length) await actor.update(actorUpdates);
  // Запоминаем то, что Порча РЕАЛЬНО выросла: перехватчики обновления актора (Пустота Парии, Серый Человек)
  // могут отменить рост, и тогда переброс не должен снимать чужую, уже набранную Порчу.
  if (warpShockApplied > 0) {
    warpShockApplied = Math.max(0, Math.min(warpShockApplied, (Number(actor.system?.corruption?.value) || 0) - corrBefore));
  }

  // wdbc-fyvv: Порог психотеста — книжная формула «хар-ка + 5×эPR» с
  // приписками Пути/Вариации, но это те же база+слагаемые, что и у прочих
  // тестов — просто одно из слагаемых само посчитано (5×эPR). Плашка встаёт
  // сразу под шапкой (там же, где у любой другой карточки), Природа/Режим/
  // Путь и разбор mPR→эPR остаются своими строками под ней — это контекст
  // силы, не слагаемые Порога.
  // Переброс есть только у карточки СВОЕЙ ключевой силы и только у первой попытки (переброс переброса книга не даёт).
  // Заключённую в жезл не перебрасывают: успех уже записан в жезле.
  const signatureRerollable = !opts.reroll && !opts.onResult && !rodStoredText && isSignaturePower(actor, item);
  const manifestCard = await postTestCard(actor, {
    icon: rollIcon("spark","#c98bff"), title: esc(item.name),
    // Энунциация (core-9): теста нет — вместо плашки «Бросок / Порог» строка фразы.
    threshold: opts.enunciation
      ? `<div class="roll-threshold">${opts.enunciation.label || "Энунциация"} — без теста: <b>${deg}</b> ${_degWord(deg)}, эPR <b>${ePR}</b></div>`
      : rollStatLine({
      label: charAbbr, base: charVal,
      parts: [
        `5×${eprTest}`,
        opts.modifier ? `${opts.modifier >= 0 ? "+" : ""}${opts.modifier}` : "",
        pathTestMod ? `${pathTestMod >= 0 ? "+" : ""}${pathTestMod} (Путь)` : "",
        variantMod ? `${variantMod >= 0 ? "+" : ""}${variantMod} (Вариация)` : "",
        tfMod ? `+${tfMod} (Фокус Техники)` : "",
        ...bodyMods.parts
      ],
      threshold, rv
    }),
    lines: [
      `<div class="roll-threshold">Природа: <b>${NAT.label}</b> | Режим: <b>${MODE.label}</b>${pathLabel ? ` | Путь: <b>${pathLabel}</b>` : ""}</div>`,
      `<div class="roll-threshold">mPR <b>${opts.mPR}</b>${prMod ? ` ${prMod >= 0 ? "+" : ""}${prMod} = <b>${mPR}</b>` : ""} → эPR <b>${ePR}</b>${pushBonus ? ` (Усиление +${pushBonus})` : ""}${(PATH.ePR || subTotals.ePR) ? ` (Путь +${(PATH.ePR || 0) + subTotals.ePR})` : ""}</div>`,
      aspectsDiffer || eprTest !== ePR ? `<div class="roll-threshold" style="font-size:0.82em;">эPR по аспектам: тест <b>${eprTest}</b>${isDamaging ? ` · урон <b>${damagePR}</b>` : ""} · дальность <b>${rangePR}</b></div>` : "",
      sys.range ? `<div class="roll-threshold" style="font-size:0.82em;">Дальность: ${String(sys.range).replace(/\bPR\b/gi, rangePR)}</div>` : "",
      sys.sustainable && sys.sustainRange ? `<div class="roll-threshold" style="font-size:0.82em;">Дальность поддержания (П): ${String(sys.sustainRange).replace(/\bPR\b/gi, rangePR)}</div>` : "",
      variant ? `<div class="roll-threshold" style="font-size:0.82em;">Вариация: <b>${variant.label || "—"}</b>${variant.note ? ` — ${variant.note}` : ""}</div>` : "",
      PATH.note ? `<div class="roll-threshold" style="font-size:0.82em;color:#5a4a30;">Путь: ${PATH.note}${vessel ? ` — <b>${esc(vessel.name)}</b>` : ""}</div>` : "",
      subPathNote ? `<div class="roll-threshold" style="font-size:0.82em;color:#5a4a30;">${subPathNote}</div>` : "",
      runeNote ? `<div class="roll-threshold" style="font-size:0.82em;color:#7a1010;">${runeNote}</div>` : "",
      runeLine,
      improviseLine,
      focusNote,
      ...talentLines
    ],
    outcome: rodStoredText ? outcomeHtml(true, rodStoredText) : outcomeHtml(success, success
      ? `${opts.enunciation ? (opts.enunciation.label ? `${opts.enunciation.label}: сила высвобождена` : "Энунциация произнесена") : "Манифестация удалась"} — ${deg} ${_degWord(deg)}`
      : `Психотест провален — ${deg} ${_degWord(deg)}`),
    sections: [mentalRageSection, bluntedSection, resistSection, bladeShieldSection, damageSection, charDamageSection,
               attackPropsSection, signatureFreeHtml(actor, item, { success, rerollable: signatureRerollable, freeSpent: !!opts.signatureFreeSpent }), phenSection, warpShockSection,
               success ? psychicEchoButtonHtml(actor) : ""]
  }, { rolls: allRolls, flags: signatureRerollable
    // Параметры броска — чтобы кнопка «Переброс» с карточки повторила тест с теми же модификаторами.
    // JSON-круг выкидывает функции (onResult и т.п.): во флаге только данные.
    ? { "warhammer-dbc": { psyManifest: { actorUuid: actor.uuid, powerUuid: item.uuid, opts: JSON.parse(JSON.stringify(opts)),
        rolled: { focusRoll: rolledFocus, pushBonus: pushBonus || null, conduit: rolledConduit, sacrificeDeg: rolledSacrificeDeg, choirBonus: rolledChoirBonus },
        warpShock: warpShockApplied } } }
    : null });
  // Бесплатное Очко Ключевых Сил этого переброса уже занято (вне боя Раунда нет — иначе новая карточка дала бы второе).
  if (opts.signatureFreeSpent && manifestCard) await markCardOnce(manifestCard, "signatureFreeUsed");
  // Засекание чужими (справка «Варп-зрение» п.2–3, combat/psy-detect.mjs): шёпоты засёкшим и ГМу.
  if (success) {
    try {
      const { announcePsyDetection } = await import("../../combat/psy-detect.mjs");
      await announcePsyDetection(actor, item, { whisperX, safe: opts.mode === "safe" });
    } catch (e) { console.warn("warhammer-dbc | засекание психосилы:", e); }
  }
  // Automated Animations (если установлен и включён) — module/integrations/autoanimations.mjs.
  triggerAttackAnimation({ actor, item, hit: success });
  // Кто открыл манифестацию с контекстом (Огонь Души с карточки урона,
  // module/combat/soulfire.mjs) — узнаёт исход; обычный каст с листа его не передаёт.
  await opts.onResult?.({ success, deg, ePR });
}

/**
 * Вышел ли носитель Плода Плоти из радиуса поддержания силы (wdbc-bd1ii).
 * эПР — зафиксированный при поддержании (sustainedEpr), иначе текущий тПР.
 */
function fruitLeftSustainRange(casterActor, bearerActor, power) {
  const a = casterActor?.getActiveTokens?.(false)?.[0] ?? null;
  const b = bearerActor?.getActiveTokens?.(false)?.[0] ?? null;
  if (!a || !b) return false;
  const pr = Number(power.system?.sustainedEpr ?? casterActor.system?.psyker?.currentRating) || 0;
  return leftSustainRange(power.system, pr, measureTokens(a, b)?.edgeM ?? null);
}

export function rollPsyniscience(actor, rollSkill) {
  // Успех — Пси-чутьё активно до начала следующего Хода (маска Варп-зрения, засечение сил).
  // Бросок навыка зовётся синхронно (как раньше), метка — после исхода.
  const mark = async data => (await import("../../rules/unseen-attack.mjs")).markPsySenseUntilNextTurn(actor, data);
  // Внутренний Глаз (Архимаг): до конца боя/сцены — автоуспех вместо броска.
  if (innerEyeActiveNow(actor)) {
    return Promise.resolve(innerEyePsyniscience(actor)).then(async ok => { if (ok) await mark({ auto: true }); return ok; });
  }
  const def = SKILLS_DEF.psyniscience;
  const sk  = actor.system.skills?.psyniscience;
  // cannotUntrained (книга, стр. 57, сноска ²): тест вообще недоступен без
  // изучения — минуя .psy-sense-btn (onSkillRoll сюда не вызывается).
  if (def?.cannotUntrained && (sk?.rank ?? "untrained") === "untrained") {
    ui.notifications.warn(`${def.label}: нельзя использовать неизученным.`);
    return;
  }
  return Promise.resolve(rollSkill(def?.label ?? "Пси-чутьё", sk?.total ?? -20, def?.char ?? "per", { skill: "psyniscience" }))
    .then(async r => {
      if (!r) return r;
      const threshold = r.threshold ?? r.eff;
      // Психосила Warp-Sight (стр. 326): +PR Успехов; провал — успех с ½PR (combat/psy-detect.mjs).
      const { boostPsySense } = await import("../../combat/psy-detect.mjs");
      const boost = boostPsySense(actor, { success: !!r.success, deg: r.deg, rv: r.rv, threshold });
      if (boost) {
        await mark(boost.mark);
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="wh-roll-result"><div class="roll-threshold">🜏 ${boost.line}</div></div>` });
      } else if (r.success) await mark({ deg: r.deg, rv: r.rv, threshold });
      return r;
    });
}

/** Тест W + PR×5 (для Пси-капюшона и Выжигания Души). */
export async function rollPsyWpTest(actor, label, note) {
  const wp  = actor.system.characteristics?.wp?.total ?? 0;
  const pr  = actor.system.psyker?.currentRating ?? 0;
  const eff = wp + 5 * pr;
  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const { success, deg } = testOutcome(rv, eff);
  await postTestCard(actor, {
    title: label,
    threshold: rollStatLine({ label: "WP", base: wp, parts: [`5×PR(${pr})`], threshold: eff, rv }),
    outcome: outcomeHtml(success, `${success ? "Успех" : "Провал"} — ${deg} ${_degWord(deg)}`),
    sections: [`<div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">${note}</div>`]
  }, { rolls: [roll] });
}

/** Применение Силы навигатора: простой тест характеристики (без Феноменов/Прорывов). */
export async function activateNavigatorPower(actor, item) {
  const sys     = item.system;
  const charKey = sys.testChar || "wp";
  const meta    = CHARACTERISTICS[charKey];
  const charVal = actor.system.characteristics?.[charKey]?.total ?? 0;
  // У Силы навигатора своего диалога с галочками нет, но берём тот же
  // autoMods — чтобы правило «+10 к манифестациям» не применялось молча.
  const fatigue = autoModsTotal(resolveTest({ actor, kind: "power", power: item, char: charKey }).autoMods);
  const eff     = charVal + (sys.testMod || 0) + fatigue;

  const roll    = await new Roll("1d100").evaluate();
  const rv      = roll.total;
  const { success, deg } = testOutcome(rv, eff);
  const allRolls = [roll];

  // Урон (если задан и сила сработала)
  let dmgSection = "";
  if (success && sys.damage) {
    const chars = actor.system.characteristics;
    const f = resolveCharFormula(String(sys.damage), chars, actor.system.corruptionBonus ?? 0);
    try {
      const dmgRoll = await new Roll(f).evaluate();
      allRolls.push(dmgRoll);
      const dt  = DAMAGE_TYPES[sys.damageType] || sys.damageType;
      const pen = sys.penetration || 0;
      dmgSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон (${dt}, Проб. ${pen}): <b>${dmgRoll.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${sys.damageType}" data-hit-location="Торс"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}"
              data-psychic="1" data-psy-power-type="${esc(item.system?.powerType || "")}"
              data-psy-indirect="${isIndirectPower(item.system) ? 1 : ""}">
              Применить урон: ${dmgRoll.total} → Торс
            </button>
          </div>`;
    } catch (e) { ui.notifications.warn(`Не удалось бросить урон: ${sys.damage}`); console.error(e); }
  }

  const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");

  // wdbc-8m0x: тот же паттерн, что у executePsychotest — сохраняем степень
  // успеха на предмете, чтобы номер был виден на листе, пока Сила поддерживается.
  await item.update({ "system.sustainedDegree": success ? deg : null });

  await postTestCard(actor, {
    icon: rollIcon("spark","#8b78ff"), title: `Сила навигатора: ${esc(item.name)}`,
    threshold: rollStatLine({
      label: meta?.abbr ?? charKey, base: charVal,
      parts: [sys.testMod ? `${sys.testMod >= 0 ? "+" : ""}${sys.testMod}` : "", fatigue ? `😓 ${fatigue}` : ""],
      threshold: eff, rv
    }),
    lines: [
      sys.powerKind ? `<div class="roll-threshold" style="font-size:0.85em;">${sys.powerKind}</div>` : "",
      sys.opposed ? `<div class="roll-threshold" style="font-size:0.85em;">Встречный — цель бросает свою хар-ку.</div>` : "",
      sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${sys.range}</b></div>` : ""
    ],
    outcome: outcomeHtml(success, `${success ? "Успех" : "Провал"} — ${deg} ${_degWord(deg)}`),
    sections: [
      dmgSection,
      sys.effect ? `<div class="roll-threshold">${sys.effect}</div>` : "",
      `<div class="roll-threshold" style="font-size:0.78em;color:#5a4a30;">Навигатор не бросает по таблицам Феноменов и Прорывов Варпа.</div>`,
      `<details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>`
    ]
  }, { rolls: allRolls });
}

export function activatePsychicListeners(html, actor, { rollSkill, resolveSoulBurn } = {}) {
  // ── Энунция (core-9): раздел вкладки МИСТИКА, вёрстка — роль UI ──────────
  // Контракт шаблона: [data-action="enunciation-create"] — окно «Создать
  // Энунциацию»; [data-action="enunciation-speak"][data-item-id] — «Произнести».
  html.find('[data-action="enunciation-create"]').click(async ev => {
    ev.preventDefault();
    const { promptCreateEnunciation } = await import("../../combat/enunciation.mjs");
    await promptCreateEnunciation(actor);
  });
  html.find('[data-action="enunciation-speak"]').click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const { speakEnunciation } = await import("../../combat/enunciation.mjs");
    await speakEnunciation(item);
  });
  // ── Силы навигатора (вкладка НАВ) ──────────────────────────────────────
  html.find(".nav-add-btn").click(async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новая сила навигатора", type: "navigatorPower" }, { parent: actor });
    item?.sheet?.render(true);
  });
  html.find(".nav-activate-btn").click(ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) activateNavigatorPower(actor, item);
  });
  html.find(".nav-sustain-cb").change(async ev => {
    const id = ev.currentTarget.dataset.itemId;
    const on = ev.currentTarget.checked;
    // Можно поддерживать только одну Силу навигатора одновременно
    const updates = [];
    for (const it of actor.items) {
      if (it.type !== "navigatorPower") continue;
      const want = it.id === id ? on : false;
      if ((it.system.isSustained || false) !== want) {
        // wdbc-8m0x: снятие поддержания (в т.ч. чужой Силы — тут можно
        // поддерживать только одну) сбрасывает сохранённую степень успеха.
        const upd = { _id: it.id, "system.isSustained": want };
        if (!want) upd["system.sustainedDegree"] = null;
        updates.push(upd);
      }
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    for (const it of actor.items) {
      if (it.type !== "navigatorPower") continue;
      await syncItemEffectsDisabled(it, it.id === id ? on : false);
    }
  });

  // ── Псайкана ──────────────────────────────────────────────────────────
  // Базовый PR и Природа Дара редактируются и в ПСИ, и в Развитии — через
  // class-обработчики (без name=), чтобы не было конфликта дублей в форме.
  html.find(".psy-rating-input").change(ev => {
    // На листе — итог с эффектами; в базу уходит число без них, иначе прибавка копилась бы.
    actor.update(stripEffectOverrides({ "system.psyker.rating": parseInt(ev.currentTarget.value) || 0 }, actor));
  });
  html.find(".psy-class-select").change(ev => {
    actor.update({ "system.psyker.class": ev.currentTarget.value });
  });

  // wdbc-l6zg: чип «Фокус Дисциплины» — клик отмечает/снимает свой выбор.
  // Дарованные способностью (Perfect Sorcerer и т.п.) чипы приходят disabled
  // из шаблона; disabled-кнопка click в браузере не всплывает, проверка ниже
  // — просто защита для тестовых стабов, где .disabled не влияет на click().
  html.find(".psy-focus-chip").click(ev => {
    if (ev.currentTarget.disabled) return;
    const key = ev.currentTarget.dataset.discipline;
    if (!key) return;
    const own = Array.isArray(actor.system.psyker?.focusDisciplines) ? actor.system.psyker.focusDisciplines : [];
    const next = own.includes(key) ? own.filter(k => k !== key) : [...own, key];
    actor.update({ "system.psyker.focusDisciplines": next });
  });

  // Предмет-Психофокус и его резонанс (rules/psy-focus.mjs::focusQualityEffect).
  // Смена предмета сбрасывает резонанс: он выбирался под другой фокус.
  html.find(".psy-focus-item-select").change(ev => {
    actor.update({
      "system.psyker.focusItemId": ev.currentTarget.value,
      "system.psyker.focusResonance": ""
    });
  });
  html.find(".psy-focus-resonance-select").change(ev => {
    actor.update({ "system.psyker.focusResonance": ev.currentTarget.value });
  });

  html.find(".psy-add-btn").click(async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новая психосила", type: "psychicPower" }, { parent: actor });
    item?.sheet?.render(true);
  });
  html.find(".psy-sustain-cb").change(async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const turningOn = ev.currentTarget.checked;
    if (turningOn && warpLockBlocksManifest(actor)) {
      ev.currentTarget.checked = false;
      ui.notifications.warn("Варп-Замок: до начала следующего Хода вы не псайкер — поддержание не включить.");
      return;
    }
    if (turningOn && sarcophagusBlocksPsychicPowers(actor)) {
      ev.currentTarget.checked = false;
      ui.notifications.warn("Саркофаг Дредноута: поддержание психосил заблокировано (нужна Матрица Осирис).");
      return;
    }
    // Заточение Силы (Fruit of Flesh/Плод Плоти, Тзинч, wdbc-1rno,
    // apps/fruit-of-flesh.mjs::activateSpellLockFruit): цель психосилы
    // выбрала провалить встречный тест на W и заточить атаку в плод — снять
    // поддержание нельзя, пока плод (fromUuid по сохранённому uuid) ещё
    // существует. Уничтоженный/удалённый плод просто не резолвится —
    // отдельного хука на его удаление не нужно.
    if (!turningOn) {
      const lockUuid = item.getFlag?.("warhammer-dbc", "fruitOfFleshLockUuid");
      const fruit = lockUuid ? await fromUuid(lockUuid) : null;
      // «...или покинет радиус поддержания» (wdbc-bd1ii): замок отпускает,
      // когда носитель плода на сцене дальше радиуса поддержания силы
      // (rules/psy-range.mjs::leftSustainRange). Нет обоих токенов на сцене
      // или радиус не числовой — выход не доказан, замок держится.
      if (fruit && !fruitLeftSustainRange(actor, fruit.actor, item)) {
        ev.currentTarget.checked = true;
        ui.notifications.warn("Заточена в Плоде Плоти — нельзя развеять, пока плод не уничтожен или не покинет радиус поддержания.");
        return;
      }
    }
    // wdbc-8m0x: снятие поддержания сбрасывает сохранённую степень успеха —
    // иначе на листе осталось бы висеть устаревшее число от прошлого каста.
    // Поддержание снято — один общий набор сбросов (combat/psychic-sustain.mjs: степень успеха, эPR, цель,
    // свойства Force Blade, замок Плода Плоти, «бесплатно» Раны в Реальности); тот же список использует Варп-Замок.
    const upd = turningOn ? { "system.isSustained": true } : sustainOffPatch(item);
    if (turningOn) {
      // wdbc-lmd2: запоминаем текущую цель (Foundry-таргетинг) — нужна
      // способностям вида «Цели психосилы получают...» (Dragon Scales/Wings
      // of the Phoenix). Ничего не выделено — сила всё равно поддерживается
      // (себе тоже можно), просто без cross-actor эффекта на посторонней цели.
      const targetActor = [...(game.user?.targets ?? [])][0]?.actor;
      upd["system.sustainedTargetUuid"] = targetActor?.uuid || "";
      // Одноимённые силы на одной цели не складываются (книга стр. 289, core-5 п.7д) — предупредить.
      if (targetActor?.uuid) {
        const { sameNameSustainOnTarget } = await import("../../combat/psychic-sustain.mjs");
        const all = [...(game.actors ?? [])].flatMap(a => [...(a.items ?? [])]);
        if (sameNameSustainOnTarget(all, item, targetActor.uuid).length)
          ui.notifications?.warn(`«${item.name}» уже поддерживается на «${targetActor.name}»: одноимённые психосилы на одной цели не складываются.`);
      }
    }
    await item.update(upd); await syncItemEffectsDisabled(item);
    // тPR ушёл ниже нуля этим поддержанием — по книге развеивается всё (core-5 п.7г).
    if (turningOn) {
      const { dropSustainOnOverstretch } = await import("../../combat/psychic-sustain.mjs");
      await dropSustainOnOverstretch(actor);
    }
  });
  // Ключевые Силы (пачка I1): звёздочка у силы — отметить/снять; список хранится на самом Таланте.
  html.find(".psy-signature-toggle").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    const talent = signatureTalent(actor);
    if (!item || !talent) return;
    const res = signatureToggle(actor, item);
    if (!res.ok) { ui.notifications.warn(res.reason); return; }
    await talent.setFlag("warhammer-dbc", SIGNATURE_FLAG, res.names);
  });
  // Варп-Замок (пачка I2): подавить потенциал в начале Хода / сбросить счётчик часа / снять метку «не псайкер».
  html.find(".psy-warplock-suppress").click(async ev => { ev.preventDefault(); await applyWarpLock(actor, "suppress"); });
  html.find(".psy-warplock-reset").click(async ev => { ev.preventDefault(); await resetWarpLockHour(actor); });
  html.find(".psy-warplock-clear").click(async ev => { ev.preventDefault(); await clearWarpLockMark(actor); });
  // Рана в Реальности (пачка I2): «бесплатно» у поддерживаемой силы — отметить/снять (до Cor.b сил).
  html.find(".psy-wound-free-toggle").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    await setWoundFree(actor, item, !item.getFlag("warhammer-dbc", WOUND_FREE_FLAG));
  });
  // Текучее Плетение (пачка I1): «Переплести» у поддерживаемой силы и возврат очка концентрацией.
  html.find(".psy-weave-btn").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await weaveFluid(actor, item);
  });
  html.find(".psy-fluid-restore-btn").click(async ev => {
    ev.preventDefault();
    await restoreFluidWeavePoint(actor);
  });
  html.find(".psy-manifest-btn").click(ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) showManifestDialog(actor, item);
  });
  html.find(".psy-learn-rune-btn").click(async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await learnSigilliteRune(actor, item);
  });
  html.find(".psy-sense-btn").click(() => {
    if (rollSkill) rollPsyniscience(actor, rollSkill);
  });
  // Маска «👁 Варп-зрение» (apps/sight-overlay.mjs): кнопка горит, пока маска включена.
  html[0]?.querySelectorAll?.('.sight-toggle-btn[data-sight="warp"]').forEach(b => b.classList?.toggle("active", isSightMaskOn("warp")));
  html.find('.sight-toggle-btn[data-sight="warp"]').click(ev => { ev.preventDefault(); toggleSightMask("warp", actor); });
  html.find(".psy-hood-btn").click(() => rollPsyWpTest(
    actor,
    "🛡️ Пси-капюшон",
    "Реакция: встречный тест W+PR×5 — уменьшает Успехи вражеской манифестации на ваши (при равенстве/больше — гасит силу)."));
  html.find(".psy-soulburn-btn").click(() => resolveSoulBurn?.(actor.id));
}

// Парсит текст особых свойств профиля психосилы («Tearing, Felling (4), Toxic (7, 2d10)»)
// в записи {key,rating,rating2}. Имена сопоставляются по label/en реестра.
function parsePsyPropsText(text) {
  if (!text) return [];
  const tokens = []; let depth = 0, cur = "";
  for (const ch of String(text)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { tokens.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) tokens.push(cur.trim());
  const byName = {};
  for (const d of Object.values(WEAPON_PROPERTIES)) {
    byName[d.label.toLowerCase()] = d.key;
    if (d.en) byName[d.en.toLowerCase()] = d.key;
  }
  const out = [];
  for (const tok of tokens) {
    if (!tok) continue;
    const m = tok.match(/^(.*?)\s*\((.*)\)\s*$/);
    let name = tok, rating = null;
    if (m) { name = m[1].trim(); rating = m[2].trim(); }
    const key = byName[name.toLowerCase()];
    if (!key) continue;
    const entry = { key, rating: 0, rating2: 0 };
    if (rating != null) {
      // Число — числом, формула («PR*2», «(PR+СУ)*3») — строкой: её считает
      // resolvePropRatings так же, как рейтинги system.weaponProps основного
      // профиля (wdbc-1mwm9; раньше parseInt давал 0 или обрезал формулу).
      const asRating = s => (/^-?\d+$/.test(s) ? Number(s) : s);
      const parts = rating.split(",").map(s => s.trim());
      if (parts[0]) entry.rating = asRating(parts[0]);
      if (parts[1]) entry.rating2 = asRating(parts[1]);
    }
    out.push(entry);
  }
  return out;
}
