// module/combat/damage.mjs

import { paviseCoverAp, reactivePlateTriggers, REACTIVE_PLATE_REDUCTION } from "../rules/shield-mods.mjs";
import { bodyGearBeforeWounds, bodyGearAfterWounds } from "./body-gear.mjs";
import { countEnduranceHit } from "./endurance.mjs";
import { markUnregenerable } from "../rules/unregenerable.mjs";
import { targetCorruptionDamage, hasTargetCorruptionDamage } from "../rules/ammo-target.mjs";
import { safeguardApAt } from "../rules/weapon-mod-guard.mjs";
import { recordDamageUndo } from "./damage-undo.mjs";
import { shieldbreakerOverloads } from "../rules/ammo-override.mjs";
import { isJointLocation } from "../rules/joint-hits.mjs";
import { psyCreatureHurt } from "./psy-creatures.mjs";
import { ablativeHeldBack, daemonbloodTb, muscleHeadTb, forceArmorAp } from "../rules/psy-body.mjs";
import { hasStuffOfNightmares } from "../rules/stuff-of-nightmares.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { diseaseImpactBonus, diseaseUnbreakable, BONE_BREAK_RE, BONE_BREAK_PILLS } from "../rules/disease-escalation.mjs";
import { strainAbsorption, strainCritGuard, strainPainStupor } from "../rules/blossom-strains.mjs";
import { critPenaltyButtonsHtml } from "./crit-penalties.mjs";
import { chainShieldIntercept } from "./wild-psyker.mjs";
import { AURA_OF_CHAOS_FLAG, auraOfChaosPhenomenon } from "../rules/twin-spirit.mjs";
import { anointedShieldBonus, ANOINTED_SHIELD_FLAG } from "../rules/terminator-talents.mjs";
import { momentumOnDamage } from "./momentum.mjs";
import { MORITURI_CAP, morituriDamage } from "../rules/morituri.mjs";
import { isDaemonActor } from "../rules/predicates.mjs";
import { daemonicTbBonus, bypassesDaemonic, bypassesStuffOfNightmares } from "../rules/daemonic-bypass.mjs";
import { SWARM_CAP, swarmDamage } from "../rules/swarm.mjs";
import { CRUMBLE_CAP, RUBRICAE, crumblesOnWoundLoss } from "../rules/rubricae.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { WARP_INSTABILITY_CAP, shouldBanish } from "../rules/warp-instability.mjs";
import { warpInstabilityOnHurt, warpInstabilityOnDealt, banishToWarp } from "./warp-instability.mjs";
import { mockeryOfLifeOnDamage, bloodGodOnKill } from "./demon-god-traits.mjs";
import { HIT_LOCATIONS }  from "../constants/combat.mjs";
import { DAMAGE_TYPES, DAMAGE_SUBTYPES } from "../constants/items.mjs";
import { _degWord, esc }       from "../helpers/utils.mjs";
import { getCriticalEffect } from "../../critical-tables.mjs";
import { LOCATION_TO_SIDE } from "../rules/useless-limbs.mjs";
import { secondaryCritHtml, ARMOR_KEY_TO_LOCATION } from "./secondary-crit.mjs";
import { critCharDamageHtml } from "./char-damage-button.mjs";
import { parseCritEffectPills, critPillsHtml, deathButtonHtml, dropButtonHtml, textAssertsDeath,
         shockDeathButtonHtml } from "./crit-effect-parser.mjs";
import { critTalentsHtml } from "./crit-talents.mjs";
import { sweetSufferingHtml } from "./sweet-suffering.mjs";
import { SHIELD_STATUS }  from "../constants/shields.mjs";
import { applyDamageToVehicle } from "./vehicle.mjs";
import { applyDamageToHorde }   from "./horde-damage.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard, outcomeHtml, rollStatLine } from "../helpers/test-card.mjs";
import { arkhanHaywireNote } from "./skitarii-modules.mjs";
import { assassinFrameHaywireReduction } from "../rules/tech-assassin.mjs";
import { vengeanceLegacyUnstoppable } from "../rules/revenant.mjs";
import { magnetoCocoonGrounded, MAGNETO_HAYWIRE_REDUCTION } from "../rules/malagra-talents.mjs";
import { haywireImmuneDevices, hasWarpforgedPlate } from "../rules/warpsmith.mjs";
import { cogitorHaywireImmune, cogitorFlameTriggers } from "../rules/cogitor-accel.mjs";
import { ablativeDamage, mountRangedApBonus, unrulyRiders } from "../rules/mount.mjs";
import { LAST_DAMAGE_WEAPON_FLAG } from "./blood-flame.mjs";
import { divineProtectionActive } from "../rules/death-save.mjs";
import { lodgesHorn, LODGED_HORN_FLAG, HORN_REGROW_FLAG, HORN_REGROW_SECONDS, NS as HORN_NS } from "../rules/lodged-horn.mjs";
import { resolveArmorAbsorptionAP, breachArmorAtLocation, armorBreachOutcome } from "./armor-properties.mjs";
import { applyWoundLoss, ablativeAbsorb } from "../rules/wounds.mjs";
import { computeWoundHealing } from "../sheets/tabs/wounds.mjs";
import { CAST_OUT_OF_DEATH_CAPABILITY, CAST_OUT_OF_DEATH_FLAG, scheduleCastOutOfDeathRegen } from "../rules/cast-out-of-death.mjs";
import { eaterOfPainHoldersNear } from "../rules/eater-of-pain.mjs";
import { realityRendingPenalty } from "../rules/wrapped-in-chaos.mjs";
import { VOLUNTEER_ACTOR_CAPABILITY, isHarlequinsKissItem } from "../rules/volunteer-actor.mjs";
import { MAGGOT_PARASITE_CAPABILITY } from "../rules/maggot-parasite.mjs";
import { conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { psyTailBeforeDamage, psyTailNet, psyTailAfterDamage } from "./psy-tails.mjs";
import { HEART_LOCATION } from "../rules/pact-traits.mjs";
import { carapaceOf, carapaceNullifies, carapaceChipped } from "../rules/glacial-carapace.mjs";
import { loseCarapaceAp } from "./glacial-carapace.mjs";
import { conditionLevelField } from "../constants/conditions.mjs";
import { isFrontArcHit, resolveAttackerToken } from "./facing.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { haywireImplantReduction, cageSharedAmount, CAGE_TAXIARCH_RADIUS_M, AURAMITE_FLAG, AURAMITE_HAYWIRE_REDUCTION } from "../rules/haywire-reduction.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
/** Бионическое Сердце Good.Q/Best.Q: +1 T.b поглощения торсом (constants/capabilities.mjs). */
export const BODY_TB_BONUS_CAPABILITY = "soak.bodyTbPlusOne";
import { BONELESS_CAP, bonelessDamage, isFractureCrit } from "../rules/boneless.mjs";
import { hasPugilistTalent, rollingWithPunchesBonus } from "../rules/pugilist-talents.mjs";
import { hardenedSoulSoakBonus, hasResilienceTalent, trueGritDamage, HUNKER_DOWN_FLAG } from "../rules/resilience-talents.mjs";
import { headGuardOffer } from "./head-guard.mjs";
import { invictusOffer } from "./psy-arms.mjs";
import { hellishResilienceOffer } from "./hellish-resilience.mjs";
import { thirstWarpIntercept } from "./thirst-warp.mjs";
import { painIsPleasureOnDamage } from "./noise-marine.mjs";
import { mortalShieldOnDamage } from "./dark-apostle.mjs";
import { abominableOnHit, plagueMarineOnDamage } from "./plague-marine.mjs";
import { putrescenceOffer } from "./putrescence.mjs";
import { sharedPainOffer } from "./shared-pain.mjs";
import { shareSoulBondDamage } from "./soul-binding.mjs";
import { hasHorrorSplit } from "../rules/horror-split.mjs";
import { paybackOfferHtml } from "./payback.mjs";
import { butchersNailsOnDamage, temperedOnDamage, paintItRedBleeds } from "./khorne-berserker.mjs";
import { paintItRedNeedsBleedPill } from "../rules/khorne-berserker.mjs";
import { applyEyeOfTheGods } from "./eye-of-the-gods.mjs";
import { offerHardeningSpend } from "./ablative-hardening.mjs";
import { statusApplyFields } from "./status-resist.mjs";
import { takedownSection } from "./takedown.mjs";
import { cleaveSection } from "./cleave.mjs";
import { settleOneWillGoDownOnFelled } from "./one-will-go-down.mjs";
import { haymakerSection } from "./pugilist-strikes.mjs";
import { vampireSection } from "./psychic-vampire.mjs";
import { hamstringSection } from "./hamstring.mjs";
import { markLastChargeHit } from "./reaper-chain.mjs";
import { markLastFinalExecutionHit } from "./final-execution.mjs";
import { markMeleeDamageDealt, markMeleeDamageApplied } from "./tenacity.mjs";
import { hollowBonesTb } from "../rules/hollow-bones.mjs";
import { evadesHordeAsSingle } from "../rules/horde-single-target.mjs";
import { inPariahVoid } from "../rules/null-zones.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { redirectHitLocationForMachine } from "../rules/bronze-myrmidon.mjs";
import { redirectHitLocationForHeadless } from "../rules/headless.mjs";
import { hasWeaponPropertyImmunity } from "./weapon-properties.mjs";
import { PACIFISM_CAPABILITY, PACIFISM_ATTACKED_FLAG } from "./pacifism.mjs";
import { QUICK_TO_ANGER_CAPABILITY, rollQuickToAngerTest } from "../rules/quick-to-anger.mjs";
import { scourgeOfChampionsCap, recordScourgeOfChampions, applyPredestined, applyNakedShield } from "./strange-invulnerability.mjs";
import { khorngorRageTest, mournerOffer, mournerTb } from "./beastman-subrace.mjs";
import { maybeGrantEnjoymentPain } from "./enjoyment.mjs";
import { isMercuryElectrified, maybeMarkMercuryLocation } from "./mercury-reaction.mjs";
import { maybePostBloodWound } from "./blood-replacement.mjs";
import { ADAPTATION_CAPABILITY, maybeGrantAdaptationBonus, adaptationBonusFor } from "./adaptation.mjs";
import { entropyArmourLoss } from "./touch-of-entropy.mjs";
import { processNurglingInfestation } from "./nurgling-infestation.mjs";
import { throughShotPierces, throughShotReductionDie } from "./through-shot.mjs";
import { activeAblativeArmorMods, getInstalledArmorMods } from "./armor-mods.mjs";
import { ablativeApAfterHit } from "../rules/ablative-ap.mjs";
import { FENRIS_KEY, FENRIS_RATING, fenrisApplies } from "../rules/runic-weave.mjs";
import { determinationToFightReduction, determinationToFightWsReduction } from "../rules/determination-to-fight.mjs";
import { justTheLightReduction } from "./just-the-light.mjs";
import { coverApForLocation } from "../rules/cover-locations.mjs";
import { coverRegionForShot } from "./cover.mjs";
import { coverWearLoss, isStarPhantomsCulture, coverApMaxOf } from "../rules/cover-wear.mjs";
import { cultureKeyOf } from "../rules/legion-culture.mjs";
import { addFatigue, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { reaperLegacyButtonHtml } from "./legacy-weapon-reaper.mjs";
import { braveHeartLegacyButtonHtml } from "./legacy-weapon-brave-heart.mjs";
import { legacyHatredShieldApForLocation } from "../rules/legacy-weapon.mjs";
import { applyHaywireToBoneHead } from "./bone-head.mjs";
import { hasFleshmetal, fleshmetalMachineApCut, fleshmetalHaywireText } from "../rules/fleshmetal.mjs";
import { machineApOf } from "../rules/fleshmetal.mjs";
import { naturalArmourIgnoredAt } from "../rules/natural-machine-armour.mjs";
import { shieldCoverageByLocation, daemonShieldDome, reactivePlateCovering } from "./hand-shield.mjs";
import { flakDirectHit, EVADED_FLAG } from "../rules/flak.mjs";
import { negativeWoundsBonus } from "../rules/gunner-talents.mjs";
import { superiorArmourAt, superiorArmourApplies, superiorArmourDamage } from "../rules/superior-armour.mjs";
import { shieldGateOpen, psyShieldProfile, SHIELD_ONLY_VS_DAEMONS_FLAG } from "../rules/shield-gates.mjs";
import { voltagheistShieldProfile, onVoltagheistShieldRoll, voltagheistShieldExpired, askVoltagheistUse } from "./voltagheist.mjs";
import { luminenDrainOnDamage } from "./luminen-drain.mjs";
import { fulguriteCoreNegates } from "./fulgurite-core.mjs";
import { psychicPowersActingOn } from "../rules/warp-effect-guard.mjs";

/** Эфирный Кокон (core стр. 100): +1 АР против варп-оружия за каждую действующую психосилу. */
export function aetherCocoonWarpAp(actor) {
  const has = [...(actor?.items ?? [])].some(i => i?.type === "talent" && /^Aether Cocoon\b/i.test(String(i.name ?? "")));
  return has ? psychicPowersActingOn(actor) : 0;
}
import { exaltedIconGiftOf, slaaneshIconSoak } from "../rules/exalted-icon.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { actorsInPlay } from "../rules/psy-casters.mjs";

/** Электродуга Best.Q «Электрическая регенерация» (wdbc-3hgd0). */
/** Отметка «этот всадник уже проходил тест удержания с этой карточки урона» (строка = номер всадника; дальше — без отметки). */
export const UNRULY_SADDLE_ROWS = 4;
export const unrulySaddleKey = i => (Number.isInteger(i) && i >= 0 && i < UNRULY_SADDLE_ROWS ? `unrulySaddle${i}` : "");

export const ELECTRIC_REGENERATION = "implant.electricArc.regeneration";

/** «Иммунитет к Corrosive, но не у брони» — Замена Крови, «Кислота» (wdbc-1rno.15). */
export const CORROSIVE_BODY_IMMUNITY = "weaponPropertyImmunity.corrosiveBodyOnly";

// ─── Свойства оружия wdbc-plsf: Corrosive/Piercing/Crippling/Haywire ──────────
// Применяются здесь (не в attack.mjs/hooks.mjs), потому что только тут разом
// известны актор, место попадания (armorKey), тип урона и непоглощённый урон.

/**
 * Разъедающее: −X AP в месте попадания; остаток рейтинга — непоглощ. C Dmg.
 * bodyImmune — «иммунитет к Corrosive, но не у носимой брони» (Замена Крови,
 * субмутация 10 «Кислота», wdbc-1rno.15): броня разъедается как обычно, а
 * остаток на тело не переходит.
 */
/** uuid токена цели удара: токен синтетического актора, иначе выцеленный токен этого актора, иначе его токен на сцене. */
function _targetTokenUuid(actor) {
  if (actor?.token?.uuid) return actor.token.uuid;
  const targeted = [...(globalThis.game?.user?.targets ?? [])]
    .find(t => t.actor === actor || (t.actor?.uuid && t.actor.uuid === actor?.uuid));
  return (targeted?.document ?? actor?.getActiveTokens?.(false, true)?.[0])?.uuid ?? "";
}

export async function _applyCorrosive(actor, armorKey, hitLocation, rating, { bodyImmune = false } = {}) {
  const currentAP = Math.max(0, Number(actor.system.absorption?.armorOnly?.[armorKey]) || 0);
  const existing  = Number(actor.system.armorCorrosion?.[armorKey]) || 0;
  const lost      = Math.min(rating, currentAP);
  const overflow  = rating - lost;
  // Аблативное Укрепление (Талант Стойкости): потеря AP — «эффект, снижающий АР»; заряд
  // прочности её гасит. Остаток сверх AP (overflow) — отдельный урон телу, его не гасит.
  const hardened = lost > 0 && await offerHardeningSpend(actor, { armorKey,
    reason: `Разъедающее (${rating}) снимет ${lost} AP брони (${hitLocation})` });
  if (!hardened) await actor.update({ [`system.armorCorrosion.${armorKey}`]: existing + lost });

  let overflowNote = "";
  if (overflow > 0 && bodyImmune) {
    overflowNote = `, остаток <b>${overflow}</b> — телу вреда нет (иммунитет к Corrosive)`;
  } else if (overflow > 0) {
    const loss = await applyWoundLoss(actor, overflow);
    const { currentWounds, newWounds, newCritical, gotCritical } = loss;
    overflowNote = `, остаток <b>${overflow}</b> — непоглощаемый урон (Раны ${currentWounds}→${newWounds}${gotCritical ? `, крит. ${newCritical}` : ""})`;
    // Остаток — непоглощаемый C Dmg: в минус он тоже даёт Крит. Эффект (wdbc-x1nz.2.85).
    overflowNote += await secondaryCritHtml(actor, loss, { damageType: "chemical", hitLocation });
  }
  return `<div class="dmg-tb-note">🧪 Разъедающее: ${hardened
    ? `−0 AP брони (${hitLocation}; Аблативное Укрепление: заряд прочности потрачен, потеря ${lost} AP проигнорирована)`
    : `−${lost} AP брони (${hitLocation})`}${overflowNote}</div>`;
}

/**
 * Убирает урон в AP брони от Разъедающего в указанной локации: техобслуживание
 * за ½ смены работы (без теста, Trade(Armourer)+0) — сам тест/время не
 * проверяются, кнопка на листе (вкладка БОЙ) доступна всегда.
 */
export async function repairArmorCorrosion(actor, armorKey) {
  if (!actor.system.armorCorrosion?.[armorKey]) {
    return ui.notifications?.info(`${actor.name}: в этой части тела нет разъеденного AP.`);
  }
  await actor.update({ [`system.armorCorrosion.${armorKey}`]: 0 });
}

/**
 * Проникающее: снаряд в ране (после непоглощённого урона) — −10 действий
 * частью тела (GM-отыгрыш: нет понятия «тест использует эту часть тела»),
 * −1 SPD торс/нога (автоматизировано, rules/character.mjs). Кнопка
 * извлечения — тот же полудействие+1 R Dmg, что и клик hooks.mjs
 * (.wh-piercing-extract-btn) вызывает extractPiercingWound().
 */
async function _applyPiercing(actor, armorKey, hitLocation) {
  const already = !!actor.system.piercingWounds?.[armorKey];
  if (!already) await actor.update({ [`system.piercingWounds.${armorKey}`]: 1 }); // NumberField — Foundry кастовал бы true в 1
  const spdNote = ["body", "leftLeg", "rightLeg"].includes(armorKey) ? "; −1 SPD" : "";
  return `<div class="dmg-tb-note">
    🏹 Проникающее: снаряд в ране (${hitLocation}) — −10 действия этой частью тела${spdNote}, пока не извлечён${already ? " (рана уже была)" : ""}
    <button class="wh-piercing-extract-btn" type="button" data-actor-uuid="${actor.uuid}" data-armor-key="${armorKey}" data-location="${hitLocation}">Извлечь снаряд (+1 непоглощ. R Dmg)</button>
  </div>`;
}

/**
 * «Обломить Рог» (Рог Чумоноса, Majestic Horns 7, wdbc-1rno.10): если это
 * попадание оружием с меткой lodgesHorn оставило Проникающее в ране, рог
 * застрял там — цель метится (rules/lodged-horn.mjs: пока рана не очищена,
 * тесты T автопровалены с 3 Провалами), а у владельца рог отрастает 3 часа.
 * Возвращает подпись для карточки урона либо "" — это не обломок.
 */
async function _applyLodgedHorn(actor, armorKey, { weaponUuid = "", attackerUuid = "" } = {}) {
  const weapon = weaponUuid ? await fromUuid(weaponUuid).catch(() => null) : null;
  if (!lodgesHorn(weapon)) return "";
  await actor.setFlag?.(HORN_NS, LODGED_HORN_FLAG, { armorKey });
  const owner = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  if (owner) await owner.setFlag?.(HORN_NS, HORN_REGROW_FLAG, (Number(game.time?.worldTime) || 0) + HORN_REGROW_SECONDS);
  return `<div class="dmg-tb-note">🦴 Рог Чумоноса остался в ране (${ARMOR_KEY_TO_LOCATION[armorKey] || armorKey}): цель автоматически проваливает тесты T с 3 Провалами, пока рог не извлечён. Рог владельца отрастёт через 3 часа.</div>`;
}

/**
 * Извлекает застрявший снаряд Проникающего: полудействие, +1 непоглощаемый
 * R Dmg в ту же часть, снимает штраф/рану. Дёргается кнопкой в чате
 * (.wh-piercing-extract-btn, hooks.mjs) из заметки _applyPiercing выше.
 */
export async function extractPiercingWound(actor, armorKey) {
  if (!actor.system.piercingWounds?.[armorKey]) {
    return ui.notifications?.info(`${actor.name}: в этой части тела нет застрявшего снаряда.`);
  }
  await actor.update({ [`system.piercingWounds.${armorKey}`]: 0 });
  // Если в ране был рог Чумоноса — метка уходит вместе с ним (rules/lodged-horn.mjs).
  if (actor.getFlag?.(HORN_NS, LODGED_HORN_FLAG)?.armorKey === armorKey) await actor.unsetFlag?.(HORN_NS, LODGED_HORN_FLAG);
  const loss = await applyWoundLoss(actor, 1);
  const { currentWounds, newWounds, newCritical, gotCritical } = loss;
  const crit = await secondaryCritHtml(actor, loss, { damageType: "rending", hitLocation: ARMOR_KEY_TO_LOCATION[armorKey] || "Торс" });
  await postTestCard(actor, {
    title: `🏹 Извлечение снаряда → ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Снаряд извлечён (${armorKey}), +1 непоглощ. R Dmg (Раны ${currentWounds}→${newWounds}${gotCritical ? `, крит. ${newCritical}` : ""})</div>`, crit]
  }, { sound: false });
}

/**
 * Калечащее: рана с шипами — записывается в system.crippledWounds (список,
 * видимый на будущее UI/для лечения) И сразу получает кнопку в этой же
 * заметке чата: игрок/ГМ решают, когда «оба ОД в Ход ушли на физические
 * действия» (в economy.mjs действия не размечены на физические/нефизические
 * — отдельный, более широкий рефакторинг, не в этом тикете) и жмут её.
 * Клик наносит непоглощаемый урон, НО НЕ снимает рану (снимается только
 * лечением/полным исцелением, стр. 168) — кнопка кликабельна многократно.
 */
export async function _applyCrippling(actor, armorKey, hitLocation, damageType, rating) {
  const wounds = [...(actor.system.crippledWounds ?? [])];
  wounds.push({ location: armorKey, locationLabel: hitLocation, rating, damageType });
  await actor.update({ "system.crippledWounds": wounds });
  return `<div class="dmg-tb-note">
    🩸 Калечащее: рана с шипами в ${hitLocation} — снимается лечением/полным исцелением
    <button class="wh-crippling-trigger-btn" type="button" data-actor-uuid="${actor.uuid}" data-rating="${rating}" data-location="${hitLocation}" data-damage-type="${damageType}">Оба ОД на физ. действие — нанести ${rating} урона</button>
  </div>`;
}

/**
 * Выгорание (Deflagrate X). Порог брони: «участок тела с AP 2 или выше».
 * AP ≥ 2 — броня выжжена, взрыв получают все вокруг, кроме цели (бросок уже
 * сделан при атаке и показан здесь, шаблон ставит игрок кнопкой «Разместить
 * шаблон» карточки). AP < 2 — взрыва нет, цель получает X непоглощаемого E.
 */
export const DEFLAGRATE_MIN_AP = 2;
export function deflagrateBranch(armorAP) {
  return (Number(armorAP) || 0) >= DEFLAGRATE_MIN_AP ? "blast" : "direct";
}
async function _applyDeflagrate(actor, { rating, roll, armorAP, hitLocation }) {
  if (deflagrateBranch(armorAP) === "blast") {
    return `<div class="dmg-tb-note">🔥 Выгорание (${rating}): броня (${hitLocation}, AP ${armorAP}) выжжена — взрыв радиусом ${rating} м по всем вокруг, КРОМЕ ${esc(actor.name)}: <b>${roll}</b> X(Fr) Dmg, Pen 0 (по правилам Взрывов).</div>`;
  }
  const loss = await applyWoundLoss(actor, rating);
  const { currentWounds, newWounds, newCritical, gotCritical } = loss;
  const crit = await secondaryCritHtml(actor, loss, { damageType: "energy", hitLocation: hitLocation || "Торс" });
  return `<div class="dmg-tb-note">🔥 Выгорание (${rating}): у цели в ${hitLocation} меньше ${DEFLAGRATE_MIN_AP} AP (${armorAP}) — взрыва нет, зато <b>${rating}</b> непоглощаемого E Dmg (Раны ${currentWounds}→${newWounds}${gotCritical ? `, крит. ${newCritical}` : ""})</div>${crit}`;
}

/** Наносит урон одной раны Калечащего (клик .wh-crippling-trigger-btn, hooks.mjs) — рана не снимается. */
export async function applyCripplingTrigger(actor, rating, hitLocation, damageType = "rending") {
  const loss = await applyWoundLoss(actor, rating);
  const { currentWounds, newWounds, newCritical, gotCritical } = loss;
  // «Урон того же типа в ту же часть тела» — Крит. Эффект по ним же (wdbc-x1nz.2.85).
  const crit = await secondaryCritHtml(actor, loss, { damageType: damageType || "rending", hitLocation: hitLocation || "Торс" });
  await postTestCard(actor, {
    title: `🩸 Калечащее (${hitLocation}) → ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Непоглощ. урон: <b>${rating}</b> (Раны ${currentWounds}→${newWounds}${gotCritical ? `, крит. ${newCritical}` : ""})</div>`, crit]
  }, { sound: false });
}

/**
 * Саркофаг Дредноута: аблативные Раны против варп-оружия восстанавливаются
 * ПОЛНОСТЬЮ к концу боя (стр. 57, wdbc-drn) — вызывается из hooks.mjs на
 * "deleteCombat", тем же приёмом, что clearAvatarOfSlaughterMarks/
 * clearSongOfSwiftnessBuffs (module/combat/avatar-of-slaughter.mjs,
 * song-of-swiftness.mjs). Пишет только тех, у кого max > 0 и есть что
 * восполнять — не дёргает документ впустую.
 */
export async function refillSarcophagusWarpWounds(combat) {
  for (const c of combat?.combatants ?? []) {
    const actor = c.actor;
    const ww = actor?.system?.sarcophagusWarpWounds;
    if (!ww || (Number(ww.max) || 0) <= 0) continue;
    if ((Number(ww.value) || 0) >= ww.max) continue;
    await actor.update({ "system.sarcophagusWarpWounds.value": ww.max });
  }
}

const HAYWIRE_TABLE = [
  { max: 2,  label: "Незначительно",         text: "Никакого эффекта." },
  { max: 4,  label: "Слабое Нарушение",       text: "Действия с хай-тек снаряжением −10. SPD силовой брони/Машин −1. Машины — 1 полудействие в Ход." },
  { max: 6,  label: "Сильное Нарушение",      text: "Действия с хай-тек снаряжением −20. Рукопашное оружие — как примитивное. SPD силовой брони −3. Машины Оглушены, пока не покинут поле." },
  { max: 8,  label: "Мёртвая Зона",           text: "Хай-тек снаряжение отключено: стрелковое не работает, рукопашное — как примитивное, силовая броня отключена, бионика отключена (штрафы по МИ). Машины Беспомощны." },
  { max: 10, label: "Длительная Мёртвая Зона", text: "Как Мёртвая Зона, но на два Хода." },
  // Машины 1d5+1 E Dmg — дефолт (стр. 168); rating2 предмета (wdbc-cy4z:
  // Death of Machines «2d10+5») подставляется в текст вместо него ниже.
  { max: Infinity, label: "ЭМИ Шторм",        text: "Как Мёртвая Зона + Качество электроники −1 (или отключение ниже Poor.Q), стрелковое Заклинивает, Машины — 1d5+1 непоглощ. E Dmg." }
];

/**
 * ЭМИ: бросок 1d10+X по таблице (стр. 168). Применяется только к персонажам/
 * тварям — Техника (actor.type "vehicle") уходит через applyDamageToVehicle
 * ДО этой функции (см. applyDamageToActor), у неё нет system.absorption/
 * этой ветки урона вовсе; урон «Машинам» по столбцу 11+ (1d5+1 E, либо
 * damage2 предмета, если задан) — ручное применение ГМом через обычную
 * кнопку «Применить урон», как и остальные эффекты таблицы (действия/SPD/
 * Заклинивание/деградация Качества) — damage2 не роллится и не применяется
 * автоматически, только заменяет текст-подсказку (симметрично дефолту).
 */
export async function _applyHaywire(actor, rating, damage2 = "", presetTotal = null) {
  // X у Haywire — РАДИУС поля в метрах, к мощности не прибавляется:
  // «Изначальная мощность ЭМИ-поля определяется броском 1d10» (стр. 168).
  // presetTotal — мощность уже брошена (ЭМИ-граната без урона: одно поле на всех в радиусе).
  const roll = presetTotal == null ? await new Roll("1d10").evaluate() : null;
  const rolledTotal = presetTotal == null ? roll.total : Number(presetTotal);
  // Магнитоморфоз (Малагра): заземлённый кокон — «интенсивность эффектов Haywire на персонажа меньше на 2».
  const cocoon = magnetoCocoonGrounded(actor);
  // Клеть Старца Таксиарха: «любой эффект Haywire на 2 меньше» (Best.Q — на 3), rules/haywire-reduction.mjs.
  const myToken = actor.getActiveTokens?.()[0]?.document;
  const shared = Math.max(0, ...(myToken ? tokensWithinRadius(myToken, CAGE_TAXIARCH_RADIUS_M, { includeHidden: true }) : [])
    .map(t => cageSharedAmount(k => hasRuleFlag(t.actor, k))));
  const cage = haywireImplantReduction(k => hasRuleFlag(actor, k), { shared });
  const cuts = [...(cocoon ? [[MAGNETO_HAYWIRE_REDUCTION, "Магнитоморфоз"]] : []), ...(cage.amount ? [[cage.amount, cage.label]] : []),
    ...(hasRuleFlag(actor, AURAMITE_FLAG) ? [[AURAMITE_HAYWIRE_REDUCTION, "Аурамитовое Экранирование"]] : [])];
  const total = cuts.reduce((t, [n]) => t - n, rolledTotal);
  const cutText = cuts.map(([n, l]) => ` − ${n} (${l})`).join("");
  if (cuts.length && total < 1) return `<div class="dmg-tb-note">🧲 Мощность ЭМИ ${rolledTotal}${cutText} — <b>без эффекта</b>.</div>`;
  const tier = HAYWIRE_TABLE.find(t => total <= t.max);
  const isStorm = tier.max === Infinity;
  const tierText = (isStorm && damage2)
    ? tier.text.replace(/1d5\+1 непоглощ\. E Dmg\.$/, `${damage2} непоглощ. E Dmg (книжный нестандартный урон этого предмета).`)
    : tier.text;
  // Плотеметалл (Sahara 3-cc96 п.8): Оглушение/Беспомощность Машины → потеря одного полудействия.
  const text = hasFleshmetal(actor) ? fleshmetalHaywireText(tierText) : tierText;
  // BONE-Head Огрина (wdbc, сверка расы Огрин): та же мощность поля сбивает
  // мозговой имплант — 3+ автопровал тестов I, 7+ Ступор (combat/bone-head.mjs).
  // rating — радиус поля: вышедший за него Огрин освобождается сам.
  const boneHeadNote = await applyHaywireToBoneHead(actor, total, rating);
  // Избавление Аркхана (Скитарии): 7+ — бионика держится ценой 1 Усталости.
  const arkhanNote = arkhanHaywireNote(actor, total);
  // Мёртвая Зона и выше выключает надетую силовую броню тем же тумблером, что
  // разряд батареи (Sahara haywire-b895): бонусы S, вес, дисплей гаснут, штрафы
  // выключенной брони включаются. Обратно — тумблером на листе, выйдя из поля.
  const { powerArmourKilledByHaywire } = await import("../rules/armour-penalty.mjs");
  const killed = powerArmourKilledByHaywire(actor, total);
  if (killed.length) await actor.updateEmbeddedDocuments("Item", killed.map(i => ({ _id: i.id, "system.active": false })));
  const armourNote = killed.length
    ? `<div class="dmg-tb-note">🔌 Силовая броня отключена ЭМИ (${killed.map(i => esc(i.name)).join(", ")}): бонусы брони погасли, действуют штрафы выключенной брони. Включить — тумблером на листе, когда поле рассеется.</div>`
    : "";
  // Ячейка Позора (Варп-кузнец): устройство с демоном иммунно к Haywire.
  const immune = haywireImmuneDevices(actor, total);
  const cellNote = immune.length
    ? `<div class="dmg-tb-note">⛓ Ячейка Позора: ${immune.map(i => esc(i.name)).join(", ")} — иммунно к ЭМИ, работает как обычно.</div>`
    : "";
  // Демоническое оружие «игнорирует эффекты Haywire» (стр. 429, core-8 п.3.5).
  const daemonArms = [...(actor?.items ?? [])].filter(i => i.type === "weapon"
    && (i.system?.daemonWeapon?.bound || vengeanceLegacyUnstoppable(actor, i)));
  const daemonNote = daemonArms.length
    ? `<div class="dmg-tb-note">⛧ Демоническое оружие и Оружие Отмщения: ${daemonArms.map(i => esc(i.name)).join(", ")} — ЭМИ на него не действует.</div>`
    : "";
  // Фрейм Ассасина (Тех-Ассасин): «считает любой эффект Haywire на 4 меньше, чем
  // он есть, в отношении своей бионики и кибернетики» (rules/tech-assassin.mjs).
  const frameShield = assassinFrameHaywireReduction(actor);
  let frameNote = "";
  if (frameShield) {
    const low = total - frameShield;
    const lowTier = low >= 1 ? HAYWIRE_TABLE.find(t => low <= t.max) : null;
    frameNote = `<div class="dmg-tb-note">🛡 Фрейм Ассасина: для его бионики и кибернетики мощность ${total}−${frameShield}=<b>${low}</b> → ${lowTier ? `<b>${lowTier.label}</b>` : "<b>без эффекта</b>"}.</div>`;
  }
  return `<div class="dmg-tb-note">📡 ЭМИ${rating ? ` (радиус ${rating} м)` : ""}: 1d10=<b>${rolledTotal}</b>${cuts.length ? `${cutText} = <b>${total}</b>` : ""} → <b>${tier.label}</b>. ${text}</div>${frameNote}${boneHeadNote}${arkhanNote}${armourNote}${cellNote}${daemonNote}`;
}

// ─── Маппинг места попадания → поле брони актора ──────────────────────────────
export const LOCATION_TO_ARMOR = {
  "Голова":           "head",
  "Торс":             "body",
  "П. Рука":          "rightArm",
  "Л. Рука":          "leftArm",
  "Рука":             "rightArm",
  "П. Нога":          "rightLeg",
  "Л. Нога":          "leftLeg",
  "Нога":             "rightLeg",
  "Сочленение / Шея": "head",
  // Сочленения конечностей (rules/joint-hits.mjs): броня той самой конечности, AP÷3.
  "Сочленение / П. Рука": "rightArm",
  "Сочленение / Л. Рука": "leftArm",
  "Сочленение / П. Нога": "rightLeg",
  "Сочленение / Л. Нога": "leftLeg",
  "Глаз (Голова)":    "head",
  "Лицо (Голова)":    "head",
  [HEART_LOCATION]:   "body"
};

// ─── Бросок щита ─────────────────────────────────────────────────────────────
/**
 * Выполняет бросок активного щита при получении урона.
 * Возвращает объект:
 *   { blocked: true }                         — попадание аннулировано
 *   { blocked: false, overloaded: true }      — щит перегружен и выключен
 *   { blocked: false, overloaded: false }     — щит не сработал
 *   null                                      — нет активного щита
 */
// Записи kind:"shieldSubtype" (wdbc-q0q8) прямо с предмета щита — читаются
// НАПРЯМУЮ, не через collectRules/gatherRules: это не эффект на акторе, а
// собственное поведение ЭТОГО предмета (та же роль, что coverVsSubtype/
// coverVsSubtypeAP выше по файлу, но требует match/override логики, а не
// плоского сложения — поэтому Конструктор, а не ещё два bare-поля схемы).
function _shieldSubtypeEntries(item) {
  const groups = item.getFlag?.("warhammer-dbc", "mechanics") || [];
  const out = [];
  for (const g of groups) for (const e of g?.entries || [])
    if (e?.kind === "shieldSubtype" && e.shieldSubtypeKey) out.push(e);
  return out;
}

/**
 * kind:"shieldArmorGate" (wdbc-giae, Морозное Сердце) — та же прямая читка
 * предмета, что shieldSubtype/shieldVsCondition выше: собственное поведение
 * ЭТОГО щита, не общее правило системы. Присутствие записи включает две
 * книжные оговорки одним флагом (стр. 220): «должен быть установлен жёсткий
 * нагрудник» и «даёт щит только на участках тела, закрытых бронёй». Первая
 * (wdbc-yday) читается _hasHardArmorAtBody ниже — свойство брони Hard/
 * «Жёсткая» (constants/items.mjs::ARMOR_PROPERTIES.hard) именно на Торсе, не
 * любая надетая броня там. Вторая по-прежнему читается в _rollActiveShield
 * ниже по absorption.wornOnly (носимая броня без естественной/трейтовой — та
 * же величина, что уже отличает надетый шлем от голой головы для правила
 * «Глаз», rules/character.mjs): книга не называет для неё конкретный вид
 * брони, «любая» остаётся «любой». Порог по AP книга не называет — «закрыто
 * бронёй» проверяется по факту (wornOnly > 0), не по минимальному рейтингу.
 */
function _hasShieldArmorGate(item) {
  const groups = item.getFlag?.("warhammer-dbc", "mechanics") || [];
  for (const g of groups) for (const e of g?.entries || [])
    if (e?.kind === "shieldArmorGate") return true;
  return false;
}

/** Есть ли на предмете запись Конструктора данного kind (общий сканер групп). */
function _hasMechKind(item, kind) {
  const groups = item.getFlag?.("warhammer-dbc", "mechanics") || [];
  for (const g of groups) for (const e of g?.entries || [])
    if (e?.kind === kind) return true;
  return false;
}

/**
 * kind:"burningGrace" (wdbc-3pv5, Cooler/Охладитель + Морозное Сердце,
 * «даёт улучшение Cooler, пока активен») — присутствие записи на активном
 * предмете и есть флаг, как shieldArmorGate выше, но НЕ ограничена
 * type:"forcefield": Cooler — armorMod, Frozen Heart — forcefield, а книжный
 * эффект («игнорировать все негативные эффекты Горения 1d5 Ходов, если
 * пламя наносит не больше 1d10 урона») у обоих один и тот же, поэтому читает
 * оба типа предметов одним геттером вместо двух копий. armorMod проверяется
 * через getInstalledArmorMods (armor-mods.mjs) — тот уже знает про
 * activatable/active и надетую ли броня, повторно эту логику здесь не пишем.
 *
 * Возвращает САМ ПРЕДМЕТ (не булево) — wdbc-lm83: живая проверка нашла, что
 * заметка в чате звала окно «Cooler» даже когда сработал только Frozen Heart
 * без Cooler на акторе, потому что раньше здесь возвращался голый true/false
 * и имя предмета неоткуда было взять. hasBurningGraceCapability ниже —
 * тонкая булева обёртка для мест, которым нужен только факт.
 * Читает module/combat/condition-ticks.mjs::ensureBurningGrace.
 */
export function burningGraceSourceItem(actor) {
  for (const item of actor?.items ?? []) {
    if (item.type === "forcefield" && item.system?.equipped && item.system?.status === "active"
      && _hasMechKind(item, "burningGrace")) return item;
  }
  for (const armor of actor?.items ?? []) {
    if (armor.type !== "armor" || !armor.system?.equipped) continue;
    // Силовая броня корбука (стр. 233): «Броня имеет модификации Thermal, Foam Sealant,
    // Thrusters и Cooler» — встроенный Охладитель записан прямо на броне (wdbc-x1nz.4).
    // Выключенная броня (active === false) «все её системы выключаются» — не действует.
    if (armor.system?.active !== false && _hasMechKind(armor, "burningGrace")) return armor;
    for (const mod of getInstalledArmorMods(actor, armor)) {
      if (_hasMechKind(mod, "burningGrace")) return mod;
    }
  }
  return null;
}

/** Булев факт способности, без имени предмета — см. burningGraceSourceItem выше. */
export function hasBurningGraceCapability(actor) {
  return !!burningGraceSourceItem(actor);
}

/**
 * «Должен быть установлен жёсткий нагрудник» (Морозное Сердце, стр. 220,
 * wdbc-yday) — проверяет свойство Hard/«Жёсткая» на надетой броне, закрывающей
 * Торс, а не просто факт ношения какой-либо брони там. Та же пара условий
 * (equipped + базовое AP локации > 0), что уже проверяет
 * sheets/tabs/gear.mjs::_conflictingHardArmor при запрете носить два Жёстких
 * элемента на одной части тела — здесь то же «есть ли на теле Жёсткая
 * броня», но по конкретной локации и без сравнения с другим предметом.
 */
function _hasHardArmorAtBody(actor) {
  return (actor.items?.contents ?? actor.items ?? []).some(i =>
    i.type === "armor" && i.system?.equipped
    && (Number(i.system?.body) || 0) > 0
    && (i.system?.properties || []).includes("hard"));
}

/**
 * Общий побочный эффект перегрузки щита — выключает щит и, если у предмета
 * заданы особые формулы (Морозное Сердце, wdbc-q0q8), бьёт по актору доп.
 * непоглощаемым уроном и Усталостью. Общая между обычным броском щита
 * (_rollActiveShield) и броском щита ПРОТИВ ТИКА Состояния
 * (rollShieldAgainstConditionTick, wdbc-5knb) — перегрузка ведёт себя
 * одинаково независимо от того, что её вызвало.
 */
async function _applyShieldOverload(shieldItem, actor, s, { attackerUuid = "", isRetaliation = false } = {}) {
  await shieldItem.update({
    "system.status":       "overloaded",
    "system.equipped":     false,
    "system.currentRating": 0
  });

  const overloadRolls = [];
  let overloadExtraHtml = "";
  // Особая перегрузка (Морозное Сердце, wdbc-q0q8): осколок впивается в
  // грудь — доп. непоглощаемый урон (мимо AP/щитов, applyWoundLoss тот же
  // приём, что у Corrosive/Entropy) и доп. Усталость, требует особого теста
  // для повторной активации (repairTest — только текст, ремонт кнопкой
  // module/combat/shield.mjs::_repairShield по-прежнему просто сбрасывает
  // статус, тест не проверяется кодом).
  if (s.overloadDamageFormula) {
    const dmgRoll = await new Roll(s.overloadDamageFormula).evaluate();
    overloadRolls.push(dmgRoll);
    await applyWoundLoss(actor, dmgRoll.total);
    overloadExtraHtml += `<div class="roll-threshold" style="color:#c07000;">Перегрузка бьёт по актору: <b>${dmgRoll.total}</b> непоглощаемого урона.</div>`;
  }
  if (s.overloadFatigueFormula) {
    const fatRoll = await new Roll(s.overloadFatigueFormula).evaluate();
    overloadRolls.push(fatRoll);
    if (fatRoll.total > 0) await addFatigue(actor, fatRoll.total);
    overloadExtraHtml += `<div class="roll-threshold" style="color:#c07000;">Доп. Усталость: <b>${fatRoll.total}</b>.</div>`;
  }
  // Корона Красной Бронзы (стр. 241, 3-core-6b3c): «Выпускает мощный психический
  // импульс, что наносит всем псайкерам в радиусе 4d10м 1 Усталости».
  const pulse = shieldItem.getFlag?.("warhammer-dbc", "shieldOverloadPsyPulse");
  if (pulse) {
    const rRoll = await new Roll(String(pulse)).evaluate();
    overloadRolls.push(rRoll);
    const token = actor.getActiveTokens?.(false, true)?.[0] ?? null;
    const names = [];
    if (token) {
      const { tokensWithinRadius } = await import("../rules/aoe-target.mjs");
      const { isPsykerActor } = await import("../rules/psyker-only.mjs");
      const { writeToTarget } = await import("./gm-relay.mjs");
      for (const t of tokensWithinRadius(token, rRoll.total, { includeSelf: true })) {
        if (!t.actor || !isPsykerActor(t.actor)) continue;
        if (await writeToTarget(t.actor, { kind: "addFatigue", amount: 1 }, actor)) names.push(t.actor.name);
      }
    }
    overloadExtraHtml += `<div class="roll-threshold" style="color:#c07000;">Психический импульс ${rRoll.total} м: 1 Усталости — ${names.length ? names.map(esc).join(", ") : "псайкеров рядом нет"}.</div>`;
  }
  if (s.overloadRepairTest) {
    overloadExtraHtml += `<div class="roll-threshold" style="color:#c07000;">Для повторной активации нужен тест: <b>${esc(s.overloadRepairTest)}</b>.</div>`;
  }
  // Перегрузка-возмездие (Arheotech Refractor, wdbc-1rno.2): «Выстреливает
  // мощный луч гамма-лазера в атакующего... Незримое» — бьёт того, кто
  // атаковал НОСИТЕЛЯ щита, обычным конвейером урона (Pen/AP/Поглощение,
  // не непоглощаемый урон, как overloadDamageFormula выше). isRetaliation
  // на входе — обрыв цепи: сама эта атака-возмездие не должна породить
  // вторую перегрузку-возмездие, если у пробитого ответным лучом атакующего
  // тоже окажется такой щит (зеркальная пара — гипотетический, но дешёвый
  // в защите край). Тип урона/Незримое зашиты здесь же, не в полях схемы
  // (см. комментарий у overloadRetaliateFormula, forcefield.mjs) —
  // единственный текущий потребитель, заводить общность рано.
  if (s.overloadRetaliateFormula && attackerUuid && !isRetaliation) {
    const attackerActor = await fromUuid(attackerUuid).catch(() => null);
    if (attackerActor) {
      const retRoll = await new Roll(s.overloadRetaliateFormula).evaluate();
      overloadRolls.push(retRoll);
      const retWarp = !!s.overloadRetaliateWarp;
      overloadExtraHtml += `<div class="roll-threshold" style="color:#c07000;">Перегрузка бьёт лучом в атакующего (${esc(attackerActor.name)}): <b>${retRoll.total}</b> E, Pen ${s.overloadRetaliatePen}, ${retWarp ? "Варп-Оружие" : "Незримое"}.</div>`;
      await applyDamageToActor(attackerActor, {
        rawDamage: retRoll.total, penetration: Number(s.overloadRetaliatePen) || 0,
        damageType: "energy", hitLocation: "Торс", warpSoak: retWarp,
        attackerUuid: actor.uuid, attackerName: actor.name,
        weaponName: `${shieldItem.name}: Перегрузка`, weaponUuid: shieldItem.uuid,
        isRetaliation: true
      });
    }
  }
  return { overloadRolls, overloadExtraHtml };
}

/** Прикрывает ли щит эту метку попадания (flags.warhammer-dbc.shieldHitLocations; нет флага — всё тело). */
export function _shieldCoversLocation(shieldItem, hitLocation) {
  const locs = shieldItem?.getFlag?.("warhammer-dbc", "shieldHitLocations");
  return !Array.isArray(locs) || !locs.length || locs.includes(hitLocation);
}

/** Неприкосновенные: «игнорирует силовые щиты демонов» — атакующий-носитель, цель — демон. */
async function _attackerIgnoresDaemonShield(attackerUuid, target) {
  if (!attackerUuid || !isDaemonActor(target)) return false;
  const attacker = await fromUuid(attackerUuid).catch(() => null);
  return !!attacker && hasRuleFlag(attacker, "shield.ignoreDaemon");
}

/** Бросок купола Демонического Щита — карточка как у прочих щитов. */
async function _rollDaemonShieldDome(actor, { item, rating }) {
  const roll = await new Roll("1d100").evaluate();
  const blocked = roll.total <= rating;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(null, {
    title: blocked ? "Щит поглотил удар" : "Бросок щита",
    threshold: `<div class="roll-threshold">Демонический Щит «${esc(item.name)}» — ${esc(actor.name)}</div>`,
    outcome: blocked
      ? `<span class="roll-success">Бросок <b>${roll.total}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано</span>`
      : `<span class="roll-failure">Бросок <b>${roll.total}</b> > Рейтинг <b>${rating}</b> — щит не сработал</span>`,
    sections: [`<div class="roll-threshold" style="font-size:0.85em; opacity:0.8;">Рейтинг: <b>${rating}</b> (10+W демона) | Тип: <b>Купол</b> | Природа: <b>Чародейский</b> | не перегружается</div>`]
  }, { rolls: [roll], speaker: { alias: "Система" } });
  return { blocked, overloaded: false };
}

/** Заряженный боеприпас стрелкового оружия попадания (Адский Огонь, Щитобой) — null, если нет. */
async function _loadedAmmoOf(weaponUuid, melee) {
  if (!weaponUuid || melee) return null;
  const w = await fromUuid(weaponUuid).catch(() => null);
  return w?.system?.loadedAmmoId ? (w.actor?.items?.get?.(w.system.loadedAmmoId) ?? null) : null;
}

/**
 * Щитобой: щит-купол/сквозной, способный перегружаться, всё равно бросается —
 * перегрузка с порогом ×2, попадание он не останавливает. Сильнейший такой щит.
 */
async function _shieldbreakerOverloadRoll(actor, { attackerUuid = "", isRetaliation = false } = {}) {
  const shield = actor.items.contents
    .filter(i => i.type === "forcefield" && i.system.equipped && i.system.status === "active"
      && ["dome", "penetrating"].includes(i.system.shieldType || "dome") && (Number(i.system.overloadThreshold) || 0) > 0)
    .sort((a, b) => (b.system.currentRating ?? 0) - (a.system.currentRating ?? 0))[0];
  if (!shield) return;
  const thr = Number(shield.system.overloadThreshold) || 0;
  const roll = await new Roll("1d100").evaluate();
  const over = shieldbreakerOverloads(roll.total, thr);
  const extra = over ? await _applyShieldOverload(shield, actor, shield.system, { attackerUuid, isRetaliation })
    : { overloadRolls: [], overloadExtraHtml: "" };
  await postTestCard(null, {
    title: over ? "Щитобой: щит перегружен" : "Щитобой: щит не защищает",
    threshold: `<div class="roll-threshold">${esc(shield.name)} — патрон Щитобой проходит сквозь щит (стр. 188)</div>`,
    outcome: over
      ? `<span class="roll-warning">Бросок <b>${roll.total}</b> ≤ перегрузка ×2 (<b>${2 * thr}</b>) — щит перегружен и выключен.</span>`
      : `<span class="roll-failure">Бросок <b>${roll.total}</b> > перегрузка ×2 (<b>${2 * thr}</b>) — щит цел, но попадание не остановил.</span>`,
    sections: [extra.overloadExtraHtml]
  }, { rolls: [roll, ...extra.overloadRolls], speaker: { alias: "Система" } });
}

async function _rollActiveShield(actor, opts = {}) {
  if (opts.shieldbreaker && !opts._sbRolled) {
    await _shieldbreakerOverloadRoll(actor, opts);
    opts = { ...opts, _sbRolled: true };
  }
  const { skipWarp = false, melee = false, damageSubtype = "", hitLocation = "", attackerUuid = "", isRetaliation = false, ignoreDomeShields = false, ignorePenetratingShields = false, grappleAttack = false, warpWeapon = false, psychicPower = false,
    // Вольтагейст: щиты, которые на этом попадании решили не применять (окно выбора ниже).
    excludeIds = [], rawDamage = 0,
    // Рунная Броня Фенриса (core-9): контекст попадания; щит вязи — кандидат наравне с предметами.
    fenris = null } = opts;
  // Ищем самый мощный активный щит (по currentRating). Освящённое оружие
  // (skipWarp) пропускает чародейские (варп-природные) щиты. Кровопомазанник
  // (wdbc-1rno, combat/turn-state-shield.mjs) даёт щит ТОЛЬКО от стрелковых
  // атак/взрывов — рукопашное попадание такой щит вообще не рассматривает
  // (не «не срабатывает», а не участвует в выборе самого мощного вовсе).
  // Нерушимая Лента (wdbc-q0q8): щит с kind:"shieldSubtype" mode:"exclude" на
  // этот подвид вообще не участвует в выборе — как будто его нет для этого
  // удара (другой активный щит другой природы всё ещё может сработать).
  // Морозное Сердце (wdbc-giae, kind:"shieldArmorGate"): щит с такой записью
  // вообще не участвует в выборе, если (а) на торсе нет надетой Жёсткой
  // брони (wdbc-yday, _hasHardArmorAtBody) — «жёсткий нагрудник» не
  // установлен, весь щит обесточен, или (б) само ЭТО попадание пришло в
  // локацию без надетой брони (любой) — «только на участках тела, закрытых
  // бронёй». armorKey — тот же LOCATION_TO_ARMOR, что и ниже по файлу для
  // обычного поглощения; wornOnly — носимая/ручная броня без
  // естественной/трейтовой добавки (rules/character.mjs).
  const wornOnly  = actor.system.absorption?.wornOnly || {};
  const hitArmorKey = LOCATION_TO_ARMOR[hitLocation] || "body";
  const vsDaemons = actor.items.contents.some(i => i.getFlag?.("warhammer-dbc", SHIELD_ONLY_VS_DAEMONS_FLAG));
  const striker = vsDaemons && attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  const daemonAttack = isDaemonActor(striker?.actor ?? striker);
  const shieldItem = actor.items.contents
    .filter(i =>
      i.type === "forcefield" &&
      i.system.equipped &&
      i.system.status === "active" &&
      !(skipWarp && (i.system.shieldNature || "technological") === "warp") &&
      !(melee && i.getFlag?.("warhammer-dbc", "turnStateShieldRangedOnly")) &&
      // Щит одной части тела (Рог-Дефлектор Однорогого, wdbc-1rno.10: «от
      // попаданий в голову, но не в глаза»): флаг — список меток попадания, на
      // которые щит вообще отзывается; попадание в Глаз — своя метка, в
      // «Голова» не входит. Нет флага — щит защищает всё тело, как раньше.
      _shieldCoversLocation(i, hitLocation) &&
      !(damageSubtype && _shieldSubtypeEntries(i).some(e => e.shieldSubtypeMode === "exclude" && e.shieldSubtypeKey === damageSubtype)) &&
      !(_hasShieldArmorGate(i) && (!_hasHardArmorAtBody(actor) || Number(wornOnly[hitArmorKey]) <= 0)) &&
      // Приём Пила (стр. 14, wdbc-x1nz.2.67): «игнорирует силовые щиты-купола»
      // — только shieldType "dome" (по умолчанию), не Дефлекторный/Сквозной.
      !(ignoreDomeShields && (i.system.shieldType || "dome") === "dome") &&
      !(ignorePenetratingShields && i.system.shieldType === "penetrating") &&
      // Вольтагейст Капелла вне своего срока (combat/voltagheist.mjs) — не участвует.
      !voltagheistShieldExpired(i) && !excludeIds.includes(i.id) &&
      // Борьба, Варп-Оружие против технологичных Poor.Q, Покровитель, «только
      // от варпа и психосил», щит от Пси-Рейтинга, щит одной руки —
      // rules/shield-gates.mjs (сверка Основной книги, пачка 3).
      shieldGateOpen(i, actor, { grappleAttack, warpWeapon, psychicPower, hitLocation, daemonAttack })
    )
    .sort((a, b) => (b.system.currentRating ?? 0) - (a.system.currentRating ?? 0))[0];

  // Рунная Броня Фенриса (руническая вязь, core-9): 1-65 против психосил/Варп-оружия/Выжигания —
  // бросается, только если нет щита-предмета сильнее (система катит один, сильнейший).
  if (fenris && hasRuleFlag(actor, FENRIS_KEY) && fenrisApplies(fenris)
      && (!shieldItem || (Number(shieldItem.system?.currentRating) || 0) < FENRIS_RATING)) {
    const { rollFenrisWard } = await import("./runic-weaves.mjs");
    return rollFenrisWard(actor, fenris);
  }
  // Купол Демонического Щита (стр. 429, 8-core п.2): чародейский, не перегружается,
  // только с углов, что щит прикрывает; катится, если нет щита-предмета сильнее.
  const dome = !skipWarp && !grappleAttack && !ignoreDomeShields ? daemonShieldDome(actor, hitArmorKey) : null;
  if (dome && (!shieldItem || (Number(shieldItem.system?.currentRating) || 0) < dome.rating)) {
    return _rollDaemonShieldDome(actor, dome);
  }
  if (!shieldItem) return null;

  const s          = shieldItem.system;
  // Мерцающие Робы: рейтинг и перегрузка — от бPR носителя на момент попадания.
  const psyProfile = psyShieldProfile(shieldItem, actor);
  // Вольтагейст Щит/Капелла (core-7 п.6, combat/voltagheist.mjs): рейтинг — по I
  // техножреца на момент попадания (с Ризой — до I), не перегружается. Книга:
  // «при каждом попадании выбирает, применять щит или нет», Ризу — «до броска»:
  // окно; «не применять» — следующий по силе щит, если есть.
  let vgProfile = null;
  if (voltagheistShieldProfile(shieldItem, actor)) {
    const use = await askVoltagheistUse(shieldItem, actor, { rawDamage });
    if (!use.apply) return _rollActiveShield(actor, { ...opts, excludeIds: [...excludeIds, shieldItem.id] });
    vgProfile = voltagheistShieldProfile(shieldItem, actor, { vestments: use.vestments });
  }
  const threshold  = psyProfile ? psyProfile.overload : vgProfile ? 0 : (s.overloadThreshold ?? 0);
  const shieldType = s.shieldType        || "dome";
  const shieldNature = s.shieldNature    || "technological";

  // Морозное Сердце (wdbc-q0q8): kind:"shieldSubtype" mode:"override" на этот
  // подвид ЗАМЕНЯЕТ рейтинг для данного броска (1-25 обычно → 1-75 против
  // E(Fl)) — не складывается с currentRating, действует только на эту проверку.
  const subtypeOverride = damageSubtype
    ? _shieldSubtypeEntries(shieldItem).find(e => e.shieldSubtypeMode === "override" && e.shieldSubtypeKey === damageSubtype && Number(e.shieldSubtypeRatingMax) > 0)
    : null;
  // Помазанник (Чемпион Терминатор, rules/terminator-talents.mjs): разовые +35 к рейтингу против этого попадания.
  const anointedBonus = anointedShieldBonus(actor);
  const baseRating = psyProfile ? psyProfile.rating : vgProfile ? vgProfile.rating : (s.currentRating ?? 0);
  const rating = (subtypeOverride ? Number(subtypeOverride.shieldSubtypeRatingMax) : baseRating) + anointedBonus;
  if (anointedBonus) await actor.unsetFlag("warhammer-dbc", ANOINTED_SHIELD_FLAG);

  // Бросок d100
  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;


  // ── Определяем результат (стр. 240) ───────────────────────────────────────
  // Бросок ≤ рейтинг → удар аннулирован. Рейтинг перегрузки (после «/») — это
  // ПОДМНОЖЕСТВО успеха (низкий бросок): удар всё равно поглощён, но щит
  // перегружается и выключается.
  const blocked    = rv <= rating;
  const overloaded = blocked && threshold > 0 && rv <= threshold;

  // ── Обновляем статус щита если перегружен ────────────────────────────────
  let overloadRolls = [];
  let overloadExtraHtml = "";
  if (overloaded) ({ overloadRolls, overloadExtraHtml } = await _applyShieldOverload(shieldItem, actor, s, { attackerUuid, isRetaliation }));
  // Вольтагейст: успешное отражение стоит техножрецу ⚡ (Компенсатор) и даёт заряд Воздаяния.
  if (vgProfile && blocked) {
    const vg = await onVoltagheistShieldRoll(shieldItem, vgProfile, blocked);
    overloadRolls.push(...vg.rolls);
    overloadExtraHtml += vg.html;
  }

  // Аура Хаоса (Дар Одержимого, apps/twin-spirit.mjs): «на любом дубле при
  // успешном броске на щит он вызывает Феномен» — бросок по таблице сразу.
  if (shieldItem.getFlag?.("warhammer-dbc", AURA_OF_CHAOS_FLAG) && auraOfChaosPhenomenon(rv, blocked)) {
    const { getPhenomenon, getPeril } = await import("../constants/psyker-tables.mjs");
    const pr = await new Roll("1d100").evaluate();
    const phen = getPhenomenon(pr.total);
    overloadRolls.push(pr);
    let peril = "";
    if (phen.peril) {
      const pp = await new Roll("1d100").evaluate();
      overloadRolls.push(pp);
      const p = getPeril(pp.total);
      peril = ` Варп-Прорыв: d100 = <b>${pp.total}</b> — <b>${esc(p.label)}</b>. ${esc(p.text)}`;
    }
    overloadExtraHtml += `<div class="roll-threshold" style="color:#a050c0;">Аура Хаоса: дубль ${rv} — Психический Феномен. d100 = <b>${pr.total}</b> — <b>${esc(phen.label)}</b>. ${esc(phen.text)}${peril}</div>`;
  }

  // ── Тип щита для отображения ──────────────────────────────────────────────
  const typeLabels = { dome: "Купол", deflector: "Дефлект.", penetrating: "Сквозной" };
  const natureLabels = { technological: "Технологический", warp: "Чародейский" };
  const typeLabel    = typeLabels[shieldType]    ?? shieldType;
  const natureLabel  = natureLabels[shieldNature] ?? shieldNature;

  // ── Лейбл результата ─────────────────────────────────────────────────────
  let resultLabel = "";
  let resultClass = "";
  if (overloaded) {
    resultLabel = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано, но щит перегружен (≤ ${threshold}) и выключен!`;
    resultClass = "roll-warning";
  } else if (blocked) {
    resultLabel = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано`;
    resultClass = "roll-success";
  } else {
    resultLabel = `Бросок <b>${rv}</b> > Рейтинг <b>${rating}</b> — щит не сработал`;
    resultClass = "roll-failure";
  }

  // ── Сообщение в чат ───────────────────────────────────────────────────────
  // Карточка говорит от лица «Системы», а не от актора-цели (щит срабатывает
  // при чужом попадании) — для этого у общего сборщика (wdbc-kuun) есть
  // speaker. Строка броска своя: число уже стоит в исходе.
  await postTestCard(null, {
    title: overloaded ? "Щит поглотил удар и перегрузился" : blocked ? "Щит поглотил удар" : "Бросок щита",
    threshold: `<div class="roll-threshold">${esc(shieldItem.name)}</div>`,
    outcome: `<span class="${resultClass}">${resultLabel}</span>`,
    sections: [
      `<div class="roll-threshold" style="font-size:0.85em; opacity:0.8;">
          Рейтинг: <b>${rating}</b>${anointedBonus ? ` (Помазанник +${anointedBonus})` : ""}
          ${threshold > 0 ? `| Порог перегрузки: <b>${threshold}</b>` : ""}
          | Тип: <b>${typeLabel}</b>
          | Природа: <b>${natureLabel}</b>
        </div>`,
      overloaded ? `<div class="roll-threshold" style="color:#c07000;">
          Щит нуждается в обслуживании перед повторным использованием.
        </div>` : "",
      overloadExtraHtml
    ]
  }, { rolls: [roll, ...overloadRolls], speaker: { alias: "Система" } });

  return { blocked, overloaded };
}

// Записи kind:"shieldVsCondition" (wdbc-5knb) — как и shieldSubtype выше,
// читаются НАПРЯМУЮ с предмета щита: собственное поведение ЭТОГО предмета,
// не общее правило.
function _shieldVsConditionEntries(item) {
  const groups = item.getFlag?.("warhammer-dbc", "mechanics") || [];
  const out = [];
  for (const g of groups) for (const e of g?.entries || [])
    if (e?.kind === "shieldVsCondition" && e.shieldVsConditionKey) out.push(e);
  return out;
}

/**
 * Бросок щита ПРОТИВ ТИКА Состояния (Frozen Heart/Морозное Сердце, wdbc-5knb;
 * книга: «может бросаться против урона от Горения, гася персонажа при
 * срабатывании»). Отдельная точка входа от _rollActiveShield выше: тик
 * Состояния (module/combat/condition-ticks.mjs) наносит урон НАПРЯМУЮ через
 * applyWoundLoss/rules/wounds.mjs, минуя весь конвейер урона
 * (applyDamageToActor), поэтому обычный автоматический бросок щита при
 * попадании сюда вообще не долетает — condition-ticks.mjs зовёт эту функцию
 * явно, ДО того как посчитать урон тика.
 *
 * Рассматриваются только щиты с записью kind:"shieldVsCondition", у которой
 * shieldVsConditionKey === condKey — обычный щит без такой записи против
 * тика Состояния по-прежнему не бросается вовсе (как было до wdbc-5knb).
 * damageSubtype (опционально) даёт kind:"shieldSubtype" override ТОГО ЖЕ
 * предмета сработать и здесь — Морозное Сердце получает рейтинг 1-75 против
 * тика Горения тем же override, что и против свежего попадания E(Fl), одной
 * записью Конструктора на оба случая.
 *
 * При успехе Состояние СНИМАЕТСЯ ЦЕЛИКОМ (conditionRemoveFields) — «гася
 * персонажа» из книги означает потушить, а не поглотить один тик и
 * продолжать гореть дальше. Возвращает true, если тик надо отменить целиком
 * (условие потушено — вызывающий код не наносит урон/Усталость этого тика).
 */
export async function rollShieldAgainstConditionTick(actor, condKey, { damageSubtype = "" } = {}) {
  const items = actor.items?.contents ?? actor.items ?? [];
  const shieldItem = items
    .filter(i =>
      i.type === "forcefield" &&
      i.system.equipped &&
      i.system.status === "active" &&
      _shieldVsConditionEntries(i).some(e => e.shieldVsConditionKey === condKey) &&
      // Морозное Сердце (shieldArmorGate): без Жёсткого нагрудника «весь щит
      // обесточен» — тот же гейт, что в обычном броске щита выше (wdbc-7wn7).
      // Проверка «попадание пришло в бронированную локацию» к тику не
      // относится: у тика Состояния нет места попадания.
      !(_hasShieldArmorGate(i) && !_hasHardArmorAtBody(actor))
    )
    .sort((a, b) => (b.system.currentRating ?? 0) - (a.system.currentRating ?? 0))[0];
  if (!shieldItem) return false;

  const s         = shieldItem.system;
  const threshold = s.overloadThreshold ?? 0;

  const subtypeOverride = damageSubtype
    ? _shieldSubtypeEntries(shieldItem).find(e => e.shieldSubtypeMode === "override" && e.shieldSubtypeKey === damageSubtype && Number(e.shieldSubtypeRatingMax) > 0)
    : null;
  const rating = subtypeOverride ? Number(subtypeOverride.shieldSubtypeRatingMax) : (s.currentRating ?? 0);

  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const blocked    = rv <= rating;
  const overloaded = blocked && threshold > 0 && rv <= threshold;

  let overloadRolls = [];
  let overloadExtraHtml = "";
  if (overloaded) ({ overloadRolls, overloadExtraHtml } = await _applyShieldOverload(shieldItem, actor, s));

  if (blocked) await actor.update(conditionRemoveFields(condKey));

  const condLabel = CONDITIONS_DEF[condKey]?.label || condKey;
  const resultLabel = blocked
    ? `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — «${condLabel}» потушено${overloaded ? ", но щит перегружен и выключен" : ""}`
    : `Бросок <b>${rv}</b> > Рейтинг <b>${rating}</b> — щит не сработал, тик идёт как обычно`;

  await postTestCard(null, {
    title: blocked ? `Щит потушил «${condLabel}»` : "Бросок щита против тика Состояния",
    threshold: `<div class="roll-threshold">${esc(shieldItem.name)}</div>`,
    outcome: `<span class="${overloaded ? "roll-warning" : blocked ? "roll-success" : "roll-failure"}">${resultLabel}</span>`,
    sections: [
      `<div class="roll-threshold" style="font-size:0.85em; opacity:0.8;">
          Рейтинг: <b>${rating}</b>${threshold > 0 ? ` | Порог перегрузки: <b>${threshold}</b>` : ""}
        </div>`,
      overloaded ? `<div class="roll-threshold" style="color:#c07000;">
          Щит нуждается в обслуживании перед повторным использованием.
        </div>` : "",
      overloadExtraHtml
    ]
  }, { rolls: [roll, ...overloadRolls], speaker: { alias: "Система" } });

  return blocked;
}

/**
 * Бросок щита против психической АУРЫ (Корона Красной Бронзы, стр. 241, пачка 3
 * сверки core): входящий в ауру поддерживаемой психосилы и в начале Хода её
 * псайкера. Урона нет, места попадания нет — только «погасил эффект ауры или нет»,
 * перегрузка — как у попадания (_applyShieldOverload, импульс Короны).
 * @returns {Promise<boolean>} true — щит погасил эффект ауры.
 */
export async function rollShieldVsPsyAura(actor, shieldItem, auraLabel = "") {
  if (!actor || !shieldItem) return false;
  const s = shieldItem.system;
  const rating = Number(s.currentRating) || 0;
  const threshold = Number(s.overloadThreshold) || 0;
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const blocked = rv <= rating;
  const overloaded = blocked && threshold > 0 && rv <= threshold;
  let overloadRolls = [];
  let overloadExtraHtml = "";
  if (overloaded) ({ overloadRolls, overloadExtraHtml } = await _applyShieldOverload(shieldItem, actor, s));
  const what = auraLabel ? `ауры «${esc(auraLabel)}»` : "психической ауры";
  await postTestCard(null, {
    title: blocked ? `${esc(shieldItem.name)}: эффект ${what} погашен` : `${esc(shieldItem.name)} против ${what}`,
    threshold: `<div class="roll-threshold">${esc(actor.name)}</div>`,
    outcome: `<span class="${overloaded ? "roll-warning" : blocked ? "roll-success" : "roll-failure"}">Бросок <b>${rv}</b> ${blocked ? "≤" : ">"} Рейтинг <b>${rating}</b> — ${blocked ? "эффект не действует до начала Хода псайкера" : "эффект ауры действует"}${overloaded ? ", щит перегружен и выключен" : ""}</span>`,
    sections: [overloadExtraHtml]
  }, { rolls: [roll, ...overloadRolls], speaker: { alias: "Система" } });
  return blocked;
}

/**
 * Защитные Руны (Runes of Protection X, wdbc-tejb): тест W+0+(бPR×5) на
 * каждое попадание извне — автоматический, тем же приёмом, что _rollActiveShield
 * выше: исход всегда ≥0 (провал всё равно даёт +бPR AP), поэтому «пробовать
 * или нет» по сути никогда не бывает «нет», спрашивать игрока незачем. Успех
 * → +(бPR+Успехи+4) AP этой локации, провал → +бPR AP. бPR — БАЗОВЫЙ Психо-
 * рейтинг (system.psyker.rating), не текущий/эффективный (currentRating) —
 * книга явно пишет «бPR», не «тPR»/«эPR» (см. module/rules/psyker.mjs).
 *
 * НЕ покрыто (сознательно, доп. случаи книги — оценить отдельно, если
 * понадобится): Выжигание Души («исключение» книги — этот урон бьёт мимо
 * applyDamageToActor совсем, минуя броню, hooks.mjs::_executeSoulBurn),
 * «считается чародейским силовым щитом» для способов его обходить
 * (Sanctified и другие анти-варп-щит эффекты здесь не проверяются), и
 * стр. 20 книги — модификаторы бPR ПО КОНКРЕТНОЙ Рунной Броне в зависимости
 * от свойств ВХОДЯЩЕЙ атаки (+1 бPR за Accurate/Blast/Concussive/Felling/
 * Extreme/Flame/Force/Grav/Maximal/Piercing/Precise/Power Field/Proven/
 * Tearing, до +3 суммарно; +2 бPR флэт за Dmg 2d10+/психосилу/техночудо;
 * +3 бPR за Lance/Melta/Mighty каждое) — не читается вообще, здесь всегда
 * голый system.psyker.rating. «Рунная Броня» (packs-src/armor) прямо в
 * тексте предмета несёт свой персональный «+2 бPR к Runes of Protection» —
 * тоже не подключён.
 */
async function _rollRunesOfProtection(actor) {
  const bPR      = Number(actor.system.psyker?.rating) || 0;
  const wpTotal  = Number(actor.system.characteristics?.wp?.total) || 0;
  const threshold = wpTotal + bPR * 5;
  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const tOut = testOutcome(rv, threshold);
  const success = tOut.success;
  const deg  = success ? tOut.deg : 0;
  const apBonus = success ? bPR + deg + 4 : bPR;

  await postTestCard(actor, {
    icon: rollIcon("shield","#8fd0ff"), title: `Защитные Руны — ${esc(actor.name)}`,
    threshold: rollStatLine({
      label: "W", base: wpTotal,
      parts: bPR ? [`бPR×5 (бPR ${bPR})`] : [],
      threshold, rv
    }),
    outcome: success
      ? outcomeHtml(true,  `Успех (${deg} ст.) — +${apBonus} AP (бPR ${bPR} + Успехи ${deg} + 4)`)
      : outcomeHtml(false, `Провал — +${apBonus} AP (бPR)`)
  }, { rolls: [roll] });

  return apBonus;
}

// ─── Применить урон к актору ──────────────────────────────────────────────────
/** Списать заряды модов оружия-источника за дошедшее попадание (rules/weapon-mod-mode.mjs::chargesAfterHit). */
async function spendModChargesOnHit(weaponUuid, chargeModIds) {
  try {
    const ids = String(chargeModIds ?? "").split(",").filter(Boolean);
    if (!ids.length) return;
    const weapon = await fromUuid(weaponUuid).catch(() => null);
    const owner = weapon?.parent;
    if (!owner?.items || weapon.type !== "weapon") return;
    // Только моды, действовавшие на ЭТУ атаку (профиль, фильтр профиля — attack.mjs кладёт их id на кнопку).
    const mods = ids.map(id => owner.items.get(id)).filter(m => m?.type === "weaponMod");
    const { chargesAfterHit } = await import("../rules/weapon-mod-mode.mjs");
    const { relayItemUpdate } = await import("../helpers/utils.mjs");
    // Чужой предмет (урон от NPC применяет игрок) — правка через Мастера.
    for (const { id, value } of chargesAfterHit(mods)) await relayItemUpdate(owner.items.get(id), { "system.charges.value": value });
  } catch (e) { console.warn("Warhammer DBC | Заряды мода за попадание:", e); }
}

export async function applyDamageToActor(actor, damageData) {
  // «Откатить урон (ГМ)» (combat/damage-undo.mjs, Sahara 596-r13): снимок цели до
  // первого попадания с этой карточки атаки — на случай, если её аннулируют.
  if (damageData?.sourceMessageId) await recordDamageUndo(actor, damageData.sourceMessageId);
  // Заряды модов оружия (И-7, core стр. 207): Прометеево Поле / Ядовитый Желоб — «за каждое успешное
  // попадание (после Избеганий) оружие тратит 1 заряд»: попадание дошло до «Применить урон».
  // Списывается один раз: повторный вызов с теми же данными (Железный Скакун, Козёл Отпущения) уже без меток.
  if (damageData?.weaponUuid && damageData.chargeMods && !damageData.ironMountRedirected) {
    const chargeMods = damageData.chargeMods;
    damageData.chargeMods = "";
    await spendModChargesOnHit(damageData.weaponUuid, chargeMods);
  }
  // Железный Скакун (core-12 п.10): попадание этой атаки по всаднику уходит
  // скакуну, на 3+ Успеха — с доп. AP (метка ставится тестом в combat/mount.mjs).
  const ironMark = !damageData?.ironMountRedirected && actor?.getFlag?.("warhammer-dbc", "ironMountRedirect");
  if (ironMark) {
    const { ironMountRedirectFor } = await import("../rules/mount.mjs");
    const combat = globalThis.game?.combat?.started ? game.combat : null;
    const r = ironMountRedirectFor(ironMark, damageData, combat);
    const mountDoc = r.ok ? await fromUuid(ironMark.mountUuid).catch(() => null) : null;
    const mount = mountDoc?.actor ?? mountDoc;
    if (mount) {
      if (!ironMark.attack && actor.isOwner) await actor.setFlag("warhammer-dbc", "ironMountRedirect", { ...ironMark, attack: r.attack });
      return applyDamageToActor(mount, { ...damageData, ironMountRedirected: true,
        extraAp: (Number(damageData.extraAp) || 0) + (Number(ironMark.ap) || 0) });
    }
  }
  // Пустота Парии (rules/null-zones.mjs): урон психосилы (кроме Непрямой)
  // по цели в ауре не проходит — сила развеивается. psychicPowerType и
  // psychicIndirect приходят с кнопки урона карточки манифестации
  // (sheets/tabs/psychic.mjs, rules/null-zones.mjs::isIndirectPower).
  if (damageData?.psychicPowerType != null && !damageData.psychicIndirect && inPariahVoid(actor)) {
    await postTestCard(actor, {
      title: `🕳 Пустота Парии → ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold">«${esc(damageData.weaponName || "Психосила")}» развеивается в ауре Парии — урон не проходит.</div>`]
    }, { sound: false });
    return;
  }
  // «Хвосты» психосил (rules/psy-tails.mjs): попадания нет / половина / свой бросок — до поглощения.
  let psyNotes = [];
  if (damageData?.psyTail) {
    const tailHit = await psyTailBeforeDamage(actor, damageData);
    if (tailHit.skip) {
      await postTestCard(actor, { title: `${esc(damageData.weaponName || "Психосила")} → ${esc(actor.name)}`,
        lines: [`<div class="roll-threshold">${esc(tailHit.skip)}</div>`] }, { sound: false });
      return;
    }
    damageData = tailHit.data;
    psyNotes = tailHit.notes;
  }
  // Ледниковый Панцирь (rules/glacial-carapace.mjs): +AP на всё тело; Flame/Crippling гасятся ценой 1 AP каждое.
  if (carapaceOf(actor)) {
    damageData = { ...damageData, extraAp: (Number(damageData.extraAp) || 0) + Number(carapaceOf(actor).ap) };
    for (const [k, off] of [["flame", false], ["crippling", 0]]) {
      const field = k === "crippling" ? "cripplingRating" : k;
      if (!damageData[field] || !carapaceNullifies(actor, k, damageData.psyItemUuid)) continue;
      damageData[field] = off;
      psyNotes.push(`<div class="dmg-tb-note">${esc(await loseCarapaceAp(actor))}</div>`);
    }
  }
  // Козёл Отпущения (руническая вязь, core-9): урон психосил и варп-оружия уходит носителю второй вязи в 90 м.
  { const { scapegoatRedirect } = await import("./runic-weaves.mjs");
    const goat = await scapegoatRedirect(actor, damageData);
    if (goat) {
      await postTestCard(actor, { title: `Козёл Отпущения: ${esc(actor.name)} → ${esc(goat.name)}`,
        lines: [`<div class="roll-threshold">Урон «${esc(damageData.weaponName || "")}» получает носитель второй вязи — ${esc(goat.name)}.</div>`] }, { sound: false });
      return applyDamageToActor(goat, { ...damageData, scapegoatRedirected: true });
    } }
  // «Крайне миролюбив» (wdbc-gzuf, Серый Человек) — флаг «атакован в этом
  // бою» взводится здесь, в единой точке резолва урона (обычные атаки через
  // hooks.mjs, атаки Орды через horde-sheet.mjs — оба пути доходят сюда).
  // Сбрасывается Hooks.on("combatStart") в warhammer-dbc.mjs. Гейт на вход
  // в Ярость читает флаг там же — module/combat/pacifism.mjs.
  if (hasRuleFlag(actor, PACIFISM_CAPABILITY) && !actor.getFlag("warhammer-dbc", PACIFISM_ATTACKED_FLAG)) {
    await actor.setFlag("warhammer-dbc", PACIFISM_ATTACKED_FLAG, true);
  }
  // Warp-Touched/Затронутый Варпом, субмутация 8 «Вспыльчивость» (wdbc-5inv):
  // тот же хук, что Pacifism выше — единая точка «персонаж получил атаку».
  // Уже в Ярости — тест не нужен (rules/quick-to-anger.mjs).
  if (hasRuleFlag(actor, QUICK_TO_ANGER_CAPABILITY) && !actor.system.inRage) {
    await rollQuickToAngerTest(actor);
  }
  // Кхорнгор: «получая урон, оскорбления или угрозы — W+10, или Ярость» (wdbc-gao07).
  await khorngorRageTest(actor);
  // Прицеливание (wdbc-1rno.5, module/rules/aiming.mjs): получение урона
  // сбивает незавершённое Прицеливание — тратится впустую, без бонуса.
  if (actor.system?.aiming && actor.system.aiming !== "none") {
    await actor.update({ "system.aiming": "none" });
  }
  // Tracking Aim/Прицел на Упреждение (wdbc-1rno.5, rules/tracking-aim.mjs) —
  // та же точка, тратится впустую вместе с самим Прицеливанием.
  if (actor.getFlag?.("warhammer-dbc", "trackingAimActive")) {
    await actor.unsetFlag("warhammer-dbc", "trackingAimActive");
  }
  // Техника: урон сразу в Структуру. Сторона брони пришла из окна атаки
  // (damageData.side), часть машины — из авто-места попадания (damageData.hitLocation).
  if (actor.type === "vehicle") {
    // C(Tx) «действует только на живых существ» (Виды Урона, wdbc-x1nz.2.82;
    // решение Сергея 23.09.2026: неживые — Техника и Укрытия, Укрытия урона
    // в системе не получают вовсе). Говорим вслух — молча пропавший урон
    // ГМ примет за баг.
    if (damageData.damageSubtype === "toxic" && !damageData.ignoreSubtypeImmunity) {
      return ChatMessage.create({
        speaker: { alias: "Система" },
        content: `<div class="wh-roll-result"><div class="roll-header">Урон → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-success">C(Tx) действует только на живых — Технику не повреждает</span></div></div>`
      });
    }
    const VEH_PARTS = ["Ходовая", "Корпус", "Орудие", "Башня"];
    // Почтенный (Талант Дредноутов): попадания атаки, от которой Избегание не спасло, — лучшая сторона,
    // шасси/орудие → корпус, один бросок урона перебрасывается (combat/venerable.mjs).
    const { venerableAdjustHit } = await import("./venerable.mjs");
    const ven = await venerableAdjustHit(actor, damageData);
    const vd = ven.data;
    return applyDamageToVehicle(actor, {
      ...vd,
      side: vd.side || "side",
      vehicleLocation: VEH_PARTS.includes(vd.hitLocation) ? vd.hitLocation : "Корпус",
      ...(ven.note ? { venerableNote: ven.note } : {})
    });
  }
  // Орда: Ран у неё нет, Поглощение лежит одним числом, а попадания всегда идут
  // в торс — общий расчёт зон брони и Критических Ран ей не подходит.
  if (actor.type === "horde") return applyDamageToHorde(actor, damageData);

  // Стазис (wdbc-1rno, Fruit of Flesh/Плод Плоти, субмутация «Оглушение»):
  // «абсолютно неуязвимы... даже пинок Титана неспособен как-то повредить»
  // — единственный TOTAL_IMMUNITY-гейт в конвейере урона, до брони/Раней/
  // Крит-эффектов и до любых Реакций-щитов (immune ко всему без исключений
  // по книжной цитате, не только к конкретному типу/подвиду урона).
  if (actor.system?.conditions?.stasis) {
    return ChatMessage.create(ChatMessage.applyRollMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp", "#8fd0ff")}Стазис — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Заморожен во времени — попадание не наносит никакого урона.</span></div>
      </div>`
    }, game.settings.get("core", "rollMode")));
  }

  // Божественная Защита (стр. 232-233): «до конца сессии он не может быть
  // ранен или убит никаким образом, чудесно спасаясь от любого возможного
  // вреда» — тот же полный гейт, что Стазис. Исключение «остался во власти
  // врагов без союзников» решает ГМ кнопкой снятия (sheets/tabs/death.mjs).
  if (divineProtectionActive(actor)) {
    return ChatMessage.create(ChatMessage.applyRollMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("skull", "#e0c060")}Божественная Защита — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Боги хранят его до конца сессии — попадание чудом не причиняет вреда.</span></div>
      </div>`
    }, game.settings.get("core", "rollMode")));
  }

  // «Избегает атак Орды как одиночная цель» (Быстрые и Мёртвые, Серый
  // Человек — rules/horde-single-target.mjs) — цель ещё не была известна на
  // момент броска Орды (magDiceBonus едет отдельным числом от horde-sheet.mjs
  // через hooks.mjs), поэтому кубы Магнитуды вычитаются здесь, где актор-цель
  // уже точно известен. Теряется при Размере 2+.
  if (Number(damageData.magDiceBonus) > 0 && evadesHordeAsSingle(actor)) {
    damageData = { ...damageData, rawDamage: Math.max(0, (Number(damageData.rawDamage) || 0) - Number(damageData.magDiceBonus)) };
  }

  // Отвратная Физиология Чумного Десантника: Реакция + T+30 — урон от этого противника уменьшается на Успехи.
  damageData = await abominableOnHit(actor, damageData);

  // Бескостный (rules/boneless.mjs, wdbc-1rno.9): ½ I(Cr) Dmg (окр.▲) до Поглощения.
  if (hasRuleFlag(actor, BONELESS_CAP)) {
    const bl = bonelessDamage(damageData.rawDamage, damageData.damageType, damageData.damageSubtype);
    if (bl.halved) damageData = { ...damageData, rawDamage: bl.raw, bonelessHalved: true };
  }

  // Рой (rules/swarm.mjs): обычные атаки (без Blast/Flame/Spray/Scatter) наносят половину урона до Поглощения.
  if (hasRuleFlag(actor, SWARM_CAP)) {
    damageData = { ...damageData, rawDamage: swarmDamage(damageData.rawDamage, {
      blast: damageData.blast, flame: damageData.flame, spray: damageData.spray, scatter: damageData.scatter }) };
  }
  // Проклятие Гнили (Основная книга, «Болезни»): «Любой C(Tx) урон по больному
  // увеличивается на T.b больного» — до Поглощения.
  if (damageData.damageType === "chemical" && damageData.damageSubtype === "toxic") {
    const { diseaseToxicBonus } = await import("../rules/disease-immunity.mjs");
    const tb = diseaseToxicBonus(actor, isItemActive);
    if (tb) damageData = { ...damageData, rawDamage: (Number(damageData.rawDamage) || 0) + tb, diseaseToxicTb: tb };
  }
  // Псиболт, Праведник (core стр. 204–205): «+½ Cor.b цели (окр. вверх) урона» — до Поглощения.
  if (damageData.weaponUuid && !damageData.melee) {
    const ammo = await _loadedAmmoOf(damageData.weaponUuid, false);
    const add = hasTargetCorruptionDamage(ammo) ? targetCorruptionDamage(actor) : 0;
    if (add) damageData = { ...damageData, rawDamage: (Number(damageData.rawDamage) || 0) + add, ammoCorruptionBonus: { name: ammo.name, add } };
  }
  const {
    rawDamage: rawDamageIn, // число — урон до поглощения (Сверхброня ниже может его уполовинить)
    penetration,     // число — бронепробитие
    damageType,      // строка — "impact", "rending" и т.д.
    damageSubtype = "", // строка — подвид в скобках книги: "crushing"/"fragmentation"/
                         // "electrical"/"flame"/"laser"/"toxic"/"" (wdbc-q0q8, DAMAGE_SUBTYPES)
    hitLocation: rawHitLocation, // строка — "Голова", "Торс" и т.д. (до редиректа Bronze Myrmidon ниже)
    attackerName,    // строка
    attackerUuid = "", // Выстрел Насквозь: нужен токен стрелка для геометрии луча (wdbc-wlwf); также цель Перегрузки-возмездия щита (wdbc-1rno.2)
    isRetaliation = false, // Перегрузка-возмездие щита (wdbc-1rno.2): true — это САМ ответный удар, обрывает цепь у _rollActiveShield ниже
    weaponName,      // строка
    weaponUuid = "", // Кровавое Пламя (wdbc-1rno): «убил этим оружием» — deathButtonHtml ниже
    unseen = false, // Незримая атака (не засечена): Скользить за Ударами не действует (core-12 п.10)
    techSource = "", // Техночудо-источник урона «uuid;активация;⚡ уплачено»: Люминен Вытягивание (combat/luminen-drain.mjs)
    felling = 0,    // Разящее (X): −X к Сверхъест. Стойкости цели
    primitive = false, // Примитивное: броня цели ×2 (макс +6)
    ignoreShield = false, // Омывание (Flush) / Варп-Оружие: игнор щита
    ignoreCover = false,  // Омывание (Flush) / Спрей: «игнорирует укрытия цели» (05-01)
    ignoreDomeShields = false, // Приём Пила (стр. 14, wdbc-x1nz.2.67): игнор щитов-куполов
    ignorePenetratingShields = false, // Выпад сквозь Сквозной щит (стр. 240, пачка Г п.13)
    stunManeuver = false, // Приём Оглушить (стр. 14, wdbc-x1nz.2.66.3): непоглощённый урон → Оглушение вместо Ран
    warpSoak = false,  // Варп-Оружие: поглощение по W.b вместо AP+T.b
    lance = false,     // Копьё/Пика: AP цели капается до 20 (до вычета Pen)
    sanctified = false, // Освящённое: игнорирует чародейские (варп) щиты
    melee = false,      // Рукопашная атака — нужно свойству брони Rods (Стержни)
    frontArcHit = false, // Атака из передней дуги защищающегося — Cloak/Плащ (wdbc-p5el)
    shieldOutOfArc = false, // Щит: атака вне арки 180° щита (core.json, «Типы Рукопашного Оружия») — геометрия не считается, решает ГМ
    deflagrateRating = 0, // Выгорание (X): рейтинг; при deflagrateRoll > 0 (на кубе урона выпало 7–10) — см. ниже
    deflagrateRoll = 0,   // Выгорание: бросок взрыва 1d10+X, сделанный при атаке (взрыв по соседям)
    corrosiveRating = 0, // Разъедающее (X): −X AP в месте попадания (wdbc-plsf)
    entropyRating = 0,   // Касание Энтропии: −X AP места попадания ДО поглощения (wdbc-1rno)
    touchOfPainIgnoreTb = false, // Касание Боли: T.b Поглощения этой атаки игнорируется целиком (wdbc-1rno)
    cripplingRating = 0, // Калечащее (X): рана с шипами (wdbc-plsf)
    piercing = false,    // Проникающее: снаряд в ране при непоглощ. уроне (wdbc-plsf)
    haywireActive = false, // ЭМИ: свойство присутствует (Haywire(0) — валидный рейтинг, wdbc-plsf)
    haywireRating = 0,   // ЭМИ (X): бросок по таблице при попадании (wdbc-plsf)
    haywireDamage2 = "", // ЭМИ: нестандартный урон Машине на тир «ЭМИ Шторм» вместо «1d5+1» (wdbc-cy4z)
    haywirePower = null, // ЭМИ: мощность поля, брошенная при атаке (одна на всех задетых); null — бросить здесь
    throughShot = false, // Выстрел Насквозь: свойство присутствует (wdbc-wlwf)
    ignoreArmour = false, // Заломить (стр. 12, Борьба): урон "игнорирующий броню" — AP=0, T.b всё равно поглощает
    blast = 0,   // Взрывное(X): уже в damageData для доп. попаданий по Орде — Странной Неуязвимости нужен сам факт свойства (wdbc-1rno)
    spray = false, // Распыление: свойство присутствует (wdbc-1rno)
    hasExtreme: hasExtremeIn = false, // Экстремальный Урон (wdbc-x1nz.2.50): гарантирует 1 непоглощаемого урона ниже
    opportunistFloor = false, // Оппортунист/versatile 10-10 (wdbc-1rno.35): минимум 1d10−2(мин.1) вместо флэт-1
    breachNoDouble = false, // Облучить (Талант Оружейника): пробитие брони Rad без удвоения AP цели
    negWoundsBonus = 0, // Пробивной Удар (rules/gunner-talents.mjs): +N к урону, если Раны уйдут в минус
    hamstring = false,   // Подрезать Сухожилья (combat/hamstring.mjs): метка атаки — Избирательная в Ногу, не Быстрая/Молниеносная
    chargeBase = false,  // Жнец (combat/reaper-chain.mjs): удар проведён с Базой «Натиск»
    extraAp = 0,         // Железный Скакун: доп. AP скакуну от этой атаки (Успехи−2), под Пробитие как броня
    finalExecution = false, // Окончательная Казнь (combat/final-execution.mjs): удар с вооружённым Талантом
    cleaveChild = false, // Разрубить (combat/cleave.mjs): это сама дополнительная атака Таланта — новых не порождает
    oneWillGoDown = false, // Один Из Нас Падёт (combat/one-will-go-down.mjs): цель выведена из строя → 1 Усталости атакующему
    haymaker = false,    // Тяжёлый Хук (combat/pugilist-strikes.mjs): попавшая цель проходит S+0 vs S+0 или Ничком — кнопка в карточке
    ignoreSubtypeImmunity = false, // Огонь Души (combat/soulfire.mjs): иммунитет к подвиду этого попадания не действует
    ignoreHandShield = false, // Омывание (Flush) / Спрей: «игнорирует бонусные AP от Защиты щитов» (ручных, стр. 202)
    grappleAttack = false, // Урон приёма в Борьбе (gm-relay source "grapple"): купол и сквозной щит не срабатывают (стр. 240)
    psychicPowerType = null, // Урон психосилы (null — не психосила): Корона Красной Бронзы срабатывает только от варпа и психосил
    sourceMessageId = "" // карточка атаки, с которой пришёл урон — к ней привязан итог пробития (wdbc-x1nz.2.79)
  } = damageData;
  let rawDamage = rawDamageIn;
  let hasExtreme = hasExtremeIn;
  // Поксус (Цветение), покровитель Нургла: «не получает экстремальный урон от вражеских атак».
  const strainGuard = strainCritGuard(actor, isItemActive);
  if (strainGuard.noExtreme) hasExtreme = false;
  // Некросус (Цветение): T.b и Machine не поглощают, броня −1 AP; покровителю — T.b всегда и Natural Armour.
  const strainAbs = strainAbsorption(actor, { round: game.combat?.started ? game.combat.round : 0, inCombat: !!game.combat?.started, isActive: isItemActive });

  // Упорство (combat/tenacity.mjs): урон по этой карточке применён — повтор больше не переспрашивает.
  if (melee) await markMeleeDamageApplied(attackerUuid, sourceMessageId);

  // Bronze Myrmidon (wdbc-1rno.1, rules/bronze-myrmidon.mjs): у актора с
  // активным Трейтом Machine (Ярость) попадание в Сочленение/Глаз резолвится
  // ДАЛЬШЕ (AP, крит-таблица) как попадание в Руку/Голову — редирект целиком,
  // одной точкой, а не патчем каждого места, читающего hitLocation.
  // Безголовый (wdbc-1rno.20, rules/headless.mjs): голова и глаз — в торс.
  // let: Прикрытие Головы (Талант Стойкости) ниже может перенести попадание на руку.
  let hitLocation = redirectHitLocationForHeadless(redirectHitLocationForMachine(rawHitLocation, actor), actor);

  // Бросок щита — ниже, после Поглощения (стр. 240, решение Сергея 27.11.2026
  // по вопросу 13 сверки): «Силовые щиты обеспечивают дополнительный уровень
  // защиты после Избегания и Поглощения. Когда персонаж получает попадание,
  // наносящее непоглощенный урон или другой вредоносный эффект, он должен
  // пройти тест…». Попадание, которое броня поглотила целиком, щит не трогает.
  let shieldResult = null;

  // ── Расчёт поглощения ─────────────────────────────────────────────────────
  const system    = actor.system;

  // Sealed «полным комплектом» (стр. 228, wdbc-8b5): полный иммунитет к
  // химическому урону по коже, пока не пробита ни одна из 6 закрывающих
  // локаций (rules/character.mjs::sealedFullSuit). Проверяется раньше щита
  // не нужно — если щит уже заблокировал попадание, сюда не дойдём вовсе.
  if (damageType === "chemical" && system.sealedFullSuit) return;

  // Странная Неуязвимость (wdbc-1rno) — четыре субмутации дают ПОЛНЫЙ
  // иммунитет к урону по категории атаки, не к побочному эффекту (в отличие
  // от восьми weaponPropertyImmunity.* выше по файлу): «Око Бури» игнорирует
  // попадания Blast/Spray целиком, «Упругий»/«Текучая Плоть»/«Пуленепробиваемый»
  // игнорируют попадания рукопашного/стрелкового оружия по damageType
  // (тупое = impact, клинковое = rending — книга не разбивает точнее).
  if ((blast > 0 && hasWeaponPropertyImmunity(actor, "blast"))
    || (spray && hasWeaponPropertyImmunity(actor, "spray"))) return;
  // Пожиратель Пламени (Странная Неуязвимость, 8): стрелковое E-попадание по нему или по цели в 3 м,
  // не со спины, пока идёт Раунд пожирания, — втянуто (combat/flame-eater.mjs).
  if (!melee && damageType === "energy") {
    const { flameEaterIntercept } = await import("./flame-eater.mjs");
    if (await flameEaterIntercept(actor, damageData)) return;
  }
  if (melee && damageType === "impact" && hasRuleFlag(actor, "damageImmunity.meleeImpact")) return;
  if (melee && damageType === "rending" && hasRuleFlag(actor, "damageImmunity.meleeRending")) return;
  if (!melee && damageType === "impact" && hasRuleFlag(actor, "damageImmunity.rangedImpact")) return;
  // Марионетка (Странная Неуязвимость, субмутация 9, wdbc-1rno.24): «Попадания
  // варп-оружия проходят сквозь него, не причиняя вреда» — warpSoak и есть
  // признак попадания свойством Warp Weapon.
  // Каменное Сердце (Когитор) — та же возможность; копия, выданная до записи
  // Конструктора, опознаётся по имени (приёмка #597).
  // Изначальное Уничтожение бьёт и их — «невзирая на свойство Warp Weapon».
  // Попадание в сердце — единственное, что Когитора берёт.
  if (warpSoak && rawHitLocation !== HEART_LOCATION && damageData.psyTail !== "primordialAnnihilation" && hasAbility(actor, "damageImmunity.warpWeapon", "Heart of Stone", "trait")) return;
  // Божественная Защита (core, Пси-Стойкость): d10 = 10 — эффект варп-оружия игнорируется (раз в Раунд, combat/warp-guard.mjs).
  if (warpSoak) {
    const { tryDivineProtection } = await import("./warp-guard.mjs");
    if (await tryDivineProtection(actor, `Попадание варп-оружия «${damageData?.weaponName || ""}»`)) return;
  }
  // Иммунитет по подвиду урона (wdbc-q0q8) — тот же приём, что три ветки выше,
  // но по DAMAGE_SUBTYPES вместо DAMAGE_TYPES/melee: полный игнор попадания,
  // не только побочного эффекта. Единое пространство имён на все 6 подвидов
  // (не по одному capability-ключу на подвид, как выше) — источник сам
  // называет подвид, а не жёстко на нём завязан код.
  if (damageSubtype && !ignoreSubtypeImmunity
      && hasRuleFlag(actor, `damageImmunity.subtype.${damageSubtype}`)) return;
  // Магнитоморфоз (Малагра): кокон, касающийся земли, нейтрализует все E(El) атаки.
  if (damageSubtype === "electrical" && magnetoCocoonGrounded(actor)) {
    ui.notifications?.info(`🧲 ${actor.name}: Магнитоморфоз — кокон заземлил E(El) атаку.`);
    return;
  }

  // Щит Цепей (Дикий Псайкер, combat/wild-psyker.mjs): попадание бьёт по Ранам Щита
  // (AP бPR, поглощение W.b); игнорируют его те, кто игнорирует чародейский щит-купол.
  const chainShield = await chainShieldIntercept(actor, { rawDamage, penetration, weaponName,
    ignored: ignoreShield || ignoreDomeShields || sanctified });
  if (chainShield.handled) return;

  // Прикрытие Головы (Талант Стойкости): раз в Раунд попадание в голову можно
  // перенести на руку. Здесь, а не раньше: попадание, которое иммунитет
  // проигнорировал, Раунд не тратит (щит бросается позже, после Поглощения, по
  // уже перенесённому месту); и до armorKey/поглощения — от места
  // зависят AP брони, укрытие и таблица Критического Эффекта.
  const headGuard = await headGuardOffer(actor, hitLocation);
  hitLocation = headGuard.hitLocation;
  const invictus = await invictusOffer(actor, hitLocation);
  hitLocation = invictus.hitLocation;

  const absorption = system.absorption || {};
  const armorKey  = LOCATION_TO_ARMOR[hitLocation] || "body";
  // Сверхброня (стр. 235, rules/superior-armour.mjs): Pen ≤ второго профиля —
  // урон вдвое (окр.▲) до поглощения и без Экстремального Урона. Варп-Оружие
  // и «игнорирующий броню» урон броню обходят целиком — сверхброни для них нет.
  const superior = (warpSoak || ignoreArmour) ? { rating: 0, item: null } : superiorArmourAt(actor, armorKey, hitLocation);
  const superiorHalved = superiorArmourApplies(superior.rating, penetration);
  const superiorRawBefore = rawDamage;
  if (superiorHalved) {
    rawDamage = superiorArmourDamage(rawDamage);
    hasExtreme = false;
  }
  // Замена Крови, субмутация «Ртуть» (wdbc-q0q8): часть тела, отмеченная
  // прошлым ранением, иммунна к E(Ls) — полный игнор попадания, тот же приём,
  // что damageImmunity.subtype.* выше, но по конкретной локации, а не всему
  // актору.
  const mercuryMarked = isMercuryElectrified(actor, armorKey);
  if (mercuryMarked && damageSubtype === "laser") return;
  // wdbc-bxw6: аблативный AP-щит (Роба Чемпиона и т.п., system.ablativeApShield)
  // — плоская добавка к поглощению ЭТОГО попадания, читается ДО того, как то
  // же попадание списывает с неё заряд (см. decrement ниже).
  const ablativeShieldBefore = Number(system.ablativeApShield?.value) || 0;

  // Правки самого актора (не embedded-предметов — тем нужен свой
  // updateEmbeddedDocuments, здесь не смешиваются), накопленные за это
  // попадание — armorCorrosion/ablativeApShield/sarcophagusWarpWounds ниже
  // писали до трёх отдельных actor.update() на одно попадание (wdbc-ye6);
  // теперь копятся здесь и уходят ОДНИМ вызовом (см. flush ниже, перед
  // applyWoundLoss). Вычисления, которые от значений этих полей зависят
  // (armorAP, rawNet), читают локальные переменные и от момента записи в БД
  // не зависят — порядок расчёта не меняется, меняется только когда
  // накопленное уходит на сервер.
  const actorUpdate = {};

  let tb, armorAP, effArmorAP, totalAbsorption;
  let hollowBonesHalved = false;
  let daemonicTbIgnored = 0;   // Daemonic (X): сколько T.b срезал обход (подпись в карточке)
  let hardenedSoulBonus = 0;
  // Адаптация (wdbc-q0q8): бонус, накопленный ПРЕДЫДУЩИМИ попаданиями этого
  // же вида урона — читается напрямую (см. adaptation.mjs, почему не через
  // vsType/vsSubtype листа). Книга: «+1 к Поглощению», а не к AP брони —
  // поэтому идёт в итог рядом с T.b (wdbc-4umq): Пробитием не срезается, в
  // Сочленении на 3 не делится, вместе с бронёй не обнуляется.
  const adaptOnlyBonus = adaptationBonusFor(actor, damageType, damageSubtype);
  // Скользить за Ударами (Талант Пугилиста, стр. 62): +½A.b поглощения против
  // безоружных атак — безоружность нападающего определяет его оружие.
  let rollingBonus = 0;
  if (melee && weaponUuid && hasPugilistTalent(actor, "rollingWithPunches")) {
    const atkWeapon = await fromUuid(weaponUuid).catch(() => null);
    rollingBonus = rollingWithPunchesBonus(actor, !!atkWeapon?.getFlag?.("warhammer-dbc", "integralAttack"), { unseen });
  }
  const adaptBonus = adaptOnlyBonus + rollingBonus;
  // Трескающиеся Кости, 1–2 провала: «+2 T.b, увеличивающийся до +4 T.b против I урона».
  const bonesImpactTb = damageType === "impact" ? diseaseImpactBonus(actor.items, isItemActive) : 0;
  let runesBonus = 0;
  let coverBonus = 0;
  let coverHunkered = false;   // Залегание повлияло на AP укрытия — для подписи в карточке
  // Касание Энтропии: сколько AP съедено этим попаданием — для подписи в карточке.
  let entropyLost = 0;
  // Аблативное Укрепление (Талант Стойкости): заметки о потраченных зарядах прочности.
  const hardeningNotes = [];
  // Стальная Челюсть: заметка, что Оглушение приёма проигнорировано (иначе карточка говорила бы «Урон поглощён полностью»).
  const statusNotes = [];
  // Подпись в карточке: пришёл ли AP от ОБЪЯВЛЕННОГО Отскока или от ручного
  // поля Укрытия на листе — писать «Отскок» про второе было бы враньём.
  let coverFromRecoil = false;
  let coverWearNote = "";

  if (warpSoak) {
    // Варп-Оружие: игнорирует броню и обычную Стойкость — поглощает только W.b.
    // Два источника «AP всё же считается» (wdbc-unku/wdbc-sg57), не суммируются
    // друг с другом — берётся лучший: capability armor.apVsWarpFull (освящённая
    // броня/руническая кольчуга — AP брони этой локации целиком) приоритетнее
    // Рунической Вязи «Эгида Г'Нелле» (½AP, окр.▼). Только персонажи/твари —
    // применение «по вязи на сторону» для техники не реализовано: урон
    // технике идёт другим путём (combat/vehicle.mjs), не через эту функцию.
    tb = 0;
    // absorption[armorKey] хранит AP + T.b (documents/actor.mjs) — Варп-Оружие
    // Стойкость не учитывает никогда, поэтому T.b вычитается, как и в обычной
    // ветке ниже: иначе «AP брони» протаскивал бы Бонус Стойкости обратно.
    const warpArmorAP = (absorption[armorKey] ?? 0) - (absorption.toughnessBonus ?? 0);
    // Латы Чародея (Броненосец) и Закалённые Варпом Латы (Варп-Кузнец) несут
    // ту же возможность; копии, выданные до записи Конструктора, — по имени (приёмка #597).
    armorAP = (hasAbility(actor, "armor.apVsWarpFull", "Sorcerer's Plate", "talent") || hasWarpforgedPlate(actor))
      ? warpArmorAP
      : hasRuleFlag(actor, "runicWeave.aegisOfGnelle")
        ? Math.floor(warpArmorAP / 2)
        : 0;
    // Психосиловая Броня (rules/psy-body.mjs): её +PR работает против Warp Weapon.
    armorAP = Math.max(armorAP, Math.min(warpArmorAP, forceArmorAp(actor)));
    // Демонический Щит (стр. 429): АР щита с демоном работает и против варп-оружия.
    armorAP = Math.max(armorAP, shieldCoverageByLocation(actor, { daemonOnly: true })[armorKey]?.ap ?? 0);
    effArmorAP = armorAP;
    // Укреплённая Душа (Талант Стойкости): «+½ I.b (окр.▲) к поглощению урона от варп-оружия».
    hardenedSoulBonus = hardenedSoulSoakBonus(actor);
    // Эфирный Кокон (core стр. 100): «за каждую действующую на него психосилу … +1 АР против варп-оружия».
    hardenedSoulBonus += aetherCocoonWarpAp(actor);
    // Некросус покровителя: «возможность использовать T.b против любого урона» — и против Варп-оружия.
    if (strainAbs.tbAlways) hardenedSoulBonus += absorption.toughnessBonus ?? 0;
    totalAbsorption = (system.characteristics?.wp?.bonus ?? 0) + armorAP + ablativeShieldBefore + adaptBonus
      + hardenedSoulBonus;
  } else {
    // T.b — не игнорируется пробитием. Разящее снижает Сверхъест. часть Стойкости.
    tb = absorption.toughnessBonus ?? 0;
    // Touch of Pain/Касание Боли (wdbc-1rno): весь T.b Поглощения этой атаки
    // обнулён — шире Разящего, тот бьёт только Сверхъест. часть.
    if (touchOfPainIgnoreTb) tb = 0;
    if (felling > 0) {
      const unnaturalT = (system.characteristics?.t?.supernatural ?? 0)
                       + (system.traitCharBonus?.t ?? 0);
      tb -= Math.min(felling, Math.max(0, unnaturalT));
      tb  = Math.max(0, tb);
    }
    // Бионическое Сердце Good.Q/Best.Q (книга, стр. 259): «+1 к T.b в расчёте
    // поглощения урона торсом» — только торс и только T.b, не значение T
    // (сверка core, пачка 4; раньше имплант давал +1 к T любого Качества).
    if (armorKey === "body" && hasRuleFlag(actor, BODY_TB_BONUS_CAPABILITY)) tb += 1;
    // Пестигор Плакальщик: T.b ×2 в течение 1 Раунда после применения (wdbc-gao07).
    tb = mournerTb(actor, tb);
    // Daemonic (X): психосилы, Force/Sanctified/Warp Weapon, Демоническое и
    // Руническое оружие, естественное оружие другого демона игнорируют +X к
    // T.b от Трейта (rules/daemonic-bypass.mjs, Sahara daemonic-force-sanctified).
    const daemonicTb = daemonicTbBonus(actor);
    // Кровь Демонов: Daemonic (+½PR) только по закрытым бронёй местам; T.b Мышечной Массы голову не защищает.
    const bloodTb = daemonbloodTb(actor, armorKey, hitLocation);
    tb = Math.max(0, tb - muscleHeadTb(actor, armorKey)) + bloodTb;
    if (daemonicTb + bloodTb > 0) {
      const atkWeapon = weaponUuid ? await fromUuid(weaponUuid).catch(() => null) : null;
      const atkDoc = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
      const attacker = atkDoc?.actor ?? atkDoc ?? null;
      if (bypassesDaemonic({ weapon: atkWeapon, attacker, psychicPowerType: damageData?.psychicPowerType ?? null, sanctified, target: actor })) {
        daemonicTbIgnored = Math.min(tb, daemonicTb + bloodTb);
        tb = Math.max(0, tb - daemonicTb - bloodTb);
      }
    }
    // Hollow Bones / Пустые Кости (Гарпия): T.b вдвое (окр.▲) против I(Cr).
    ({ tb, halved: hollowBonesHalved } = hollowBonesTb(actor, tb, damageSubtype));
    if (strainAbs.tbAlways) tb = Math.max(tb, absorption.toughnessBonus ?? 0);
    if (strainAbs.noTbMachine) tb = 0;
    if (ignoreArmour) {
      // Заломить (стр. 12): урон "игнорирующий броню" — AP этой локации не
      // считается вовсе (свойства брони/Руны/Копьё/Отскок в Укрытие сюда тоже
      // не примешиваются, им нечего модифицировать), T.b поглощает как обычно.
      armorAP = 0;
      effArmorAP = 0;
    } else {
      // AP брони — может быть уменьшен пробитием. Свойства брони этой локации
      // (Conductive/Flak/Soft/Rods/Open/Primitive) — см. armor-properties.mjs и
      // сбор флагов по локациям в documents/actor.mjs.
      // Ртуть (wdbc-q0q8): отмеченная локация «электропроводна» — тот же
      // эффект, что свойство брони Conductive (нет AP от E(El): «E(El) —
      // игнорирует электропроводящую броню», wdbc-7wn7 — раньше гасился AP
      // от ЛЮБОЙ энергии, включая огонь), только на ОДНУ часть тела и
      // временно, поэтому накладывается сверху пропFlags этой локации.
      const baseLocFlags = absorption.propFlags?.[armorKey] || {};
      const locFlags = mercuryMarked
        ? { ...baseLocFlags, noApVsSubtype: { ...(baseLocFlags.noApVsSubtype || {}), electrical: true } }
        : absorption.propFlags?.[armorKey];
      // Щит вне арки (core.json, «Типы Рукопашного Оружия», разд. «Щит»):
      // «...от атак спереди и с того боку, который прикрывает рука со щитом
      // (в арке 180°)» — геометрию системой не считает никто (нет
      // отслеживания угла атаки на сцене), решает ГМ галочкой на кнопке
      // «Применить урон» (attack-card.mjs/hooks.mjs). Срабатывает, только
      // если щит реально дал максимум этой локации (shieldSourceLoc) —
      // иначе выключать нечего, победила обычная броня.
      // Омывание/Спрей (стр. 202): «игнорирует… бонусные AP от Защиты щитов» —
      // тот же расчёт без ручного щита, что и у атаки вне его арки.
      const shieldExcluded = (shieldOutOfArc || ignoreHandShield) && !!absorption.shieldSourceLoc?.[armorKey];
      const baseArmorAP = shieldExcluded
        ? (absorption.noShield?.[armorKey] ?? 0) - (absorption.toughnessBonus ?? 0)
        : (absorption[armorKey] ?? 0) - (absorption.toughnessBonus ?? 0);
      // Primitive-броня щита (там же): «Если щит имеет свойство Primitive,
      // АР от него считается примитивной бронёй, кроме как от атак от
      // примитивного стрелкового оружия» — блокирует удвоение AP атакующим
      // Primitive-оружием (blocksPrimitiveDouble), но ТОЛЬКО от рукопашных
      // атак; стрелковый Primitive по-прежнему получает удвоение как от
      // обычной высокотех. брони. Не действует, если щит уже исключён выше.
      const shieldPrimitiveHere = !shieldExcluded && melee && !!absorption.shieldPrimitiveLoc?.[armorKey];
      const effLocFlags = shieldPrimitiveHere ? { ...(locFlags || {}), blocksPrimitiveDouble: true } : locFlags;
      // Gorget / Горжет (книга, «Броня»): «при попадании используют АР торса,
      // а не головы, если она выше (но уменьшают её как обычно при попадании
      // в сочленения)» — попадание остаётся «в шею» (armorKey/breach не
      // трогаем), подменяется только ИСТОЧНИК baseArmorAP/wornAP/layers для
      // самого расчёта AP; редукция ÷3 ниже по-прежнему применяется.
      const gorgetJointSwap = hitLocation === "Сочленение / Шея" && Number(locFlags?.gorgetRating) > 0
        && (Number(absorption.body) || 0) > (Number(absorption.head) || 0);
      const apSourceKey = gorgetJointSwap ? "body" : armorKey;
      const swappedArmorAP = gorgetJointSwap
        ? (shieldExcluded ? (absorption.noShield?.[apSourceKey] ?? 0) : (absorption[apSourceKey] ?? 0)) - (absorption.toughnessBonus ?? 0)
        : baseArmorAP;
      // Безопасная Гарда (мод И-9, core стр. 226): «+2 AP против рукопашных атак в руку с оружием. Если оружие
      // примитивное, то и броня тоже» — обычная часть идёт в базу (её удваивает Primitive атака, как всякую
      // высокотех. броню), примитивная прибавляется после.
      const guardAp = melee ? safeguardApAt(actor, armorKey) : { ap: 0, primitive: 0 };
      armorAP = resolveArmorAbsorptionAP({
        // Взрывное Экранирование (мод И-10): шаблон взрыва — AP щита вдвое (если щит в арке).
        baseArmorAP: swappedArmorAP + guardAp.ap
          + ((blast > 0 && !(shieldOutOfArc || ignoreHandShield)) ? (Number(absorption.shieldBlastExtra?.[armorKey]) || 0) : 0),
        vsTypeBonus: absorption.vsType?.[damageType] ?? 0,
        // vsSubtypeAt — бонус только этой локации (Укреплённые Рога: Cor.b AP
        // против I(Cr) в голову, wdbc-1rno.10), складывается с общим vsSubtype.
        subtypeBonus: (absorption.vsSubtype?.[damageSubtype] ?? 0)
                    + (absorption.vsSubtypeAt?.[armorKey]?.[damageSubtype] ?? 0),
        eyeBonus: absorption.eyeBonus ?? 0,
        damageType, damageSubtype, melee, hitLocation, primitive, frontArcHit,
        flags: effLocFlags,
        wornAP: absorption.wornOnly?.[apSourceKey],
        // Обнуление по предмету, а не по локации (wdbc-x1nz.2.81); Ртуть — вся
        // часть тела, поэтому целиком.
        layers: absorption.layers?.[apSourceKey] ?? null,
        otherWornAP: (shieldExcluded ? absorption.otherWornNoShield : absorption.otherWorn)?.[apSourceKey] ?? 0,
        locationNulled: mercuryMarked && damageSubtype === "electrical",
        directHit: !!damageData.flakDirect
      });
      // Рыцарь Кхорна (wdbc-1rno): демон-скакун, вселённый в технику/скакуна,
      // даёт «+8 AP от стрелковых атак» — ТОЛЬКО против !melee, книга не
      // распространяет его на рукопашный урон. Число фиксировано Даром на
      // flags.warhammer-dbc.mountPossession.apRanged (module/apps/demon-mount.mjs),
      // читается тем же геттером, что и остальные свойства одержимых скакунов.
      if (!melee) armorAP += mountRangedApBonus(actor);
      armorAP += guardAp.primitive;
      // Касание Энтропии (wdbc-1rno, Дар Нургла): безоружная/природная атака
      // разъедает AP места попадания «до нанесения урона» — то есть ЭТОМУ же
      // попаданию, в отличие от Разъедающего (оно применяется после расчёта
      // поглощения, ниже). Потеря стойкая и копится в тот же накопитель
      // system.armorCorrosion, который чинит кнопка ремонта: книга говорит
      // «исправляются сменой ремонта (тест не нужен)» — дословно она.
      // Остаток рейтинга сверх наличного AP просто пропадает: превращать его
      // в урон, как делает Разъедающее, книга здесь не разрешает.
      if (entropyRating > 0) {
        const apNow = Math.max(0, Number(absorption.armorOnly?.[armorKey]) || 0);
        entropyLost = entropyArmourLoss(apNow, entropyRating);
        // Аблативное Укрепление: потеря AP — «эффект, снижающий АР»; заряд прочности её гасит.
        if (entropyLost > 0 && await offerHardeningSpend(actor, { armorKey,
              reason: `Касание Энтропии снимет ${entropyLost} AP брони (${hitLocation}) ещё до поглощения` })) {
          hardeningNotes.push(`Аблативное Укрепление: заряд прочности потрачен — Касание Энтропии (−${entropyLost} AP) проигнорировано.`);
          entropyLost = 0;
        }
        if (entropyLost > 0) {
          const existing = Number(system.armorCorrosion?.[armorKey]) || 0;
          actorUpdate[`system.armorCorrosion.${armorKey}`] = existing + entropyLost;
          armorAP = Math.max(0, armorAP - entropyLost);
        }
      }
      // Плотеметалл (Талант Механикума, Sahara 3-cc96 п.8): «оружие со свойством
      // Sanctified игнорирует AP от Трейта Machine» — рейтинг Machine вычитается
      // из брони этого места, остальная защита (надетая броня) остаётся.
      const machineCut = fleshmetalMachineApCut(actor, { sanctified });
      if (machineCut > 0) armorAP = Math.max(0, armorAP - machineCut);
      // Адский Огонь (стр. 188, 205): заряженный боеприпас оружия «против
      // биологических существ игнорирует Трейт Natural Armour».
      {
        const hfAmmo = await _loadedAmmoOf(weaponUuid, melee);
        if (hfAmmo?.system?.ignoreNaturalArmourBio) {
          const naCut = naturalArmourIgnoredAt(actor, armorKey);
          if (naCut > 0) {
            armorAP = Math.max(0, armorAP - naCut);
            hardeningNotes.push(`${hfAmmo.name}: Естественная Броня (${naCut} AP) не поглощает.`);
          }
        }
      }
      // Некросус: Machine не поглощает, AP брони −1.
      // Machine вычитается один раз: Плотеметалл с освящённым оружием уже снял его выше (ревью).
      if (strainAbs.noTbMachine) armorAP = Math.max(0, armorAP - (machineCut > 0 ? 0 : machineApOf(actor)) - strainAbs.armourMinus);
      // Natural Armour покровителя — это AP: идёт до Пробития, как броня.
      if (strainAbs.naturalArmour > 0) armorAP += strainAbs.naturalArmour;
      // Защитные Руны (Runes of Protection, wdbc-tejb): +AP этой локации ДО
      // Копья/Пробития — читает WP/бPR актора, сама решает, применяться ли
      // (пропускает, если у брони этой локации нет свойства).
      if (absorption.propFlags?.[armorKey]?.runesOfProtection) {
        runesBonus = await _rollRunesOfProtection(actor);
        armorAP += runesBonus;
      }
      // Отскок в Укрытие (wdbc-9wvm, стр. 12): игрок объявил Отскок в зону
      // Укрытия при защите (module/combat/recoil.mjs::performRecoil) — доп. AP
      // этой зоны разово применяется к СЛЕДУЮЩЕМУ попаданию, которое пришло по
      // цели, и тратится сразу же (флаг снят), а не копится на весь бой.
      const recoilCover = Number(actor.getFlag?.("warhammer-dbc", "recoilCoverBonus")) || 0;
      if (recoilCover > 0) await actor.unsetFlag?.("warhammer-dbc", "recoilCoverBonus");
      // Ручное Укрытие по частям тела (wdbc-qkua): своё число AP с листа, для
      // стола, который не размечает зоны Укрытия на сцене — иначе цифру взять
      // неоткуда. Галочки локаций ограничивают ОБА источника: и это число, и
      // разовый бонус Отскока (см. rules/cover-locations.mjs).
      //
      // Зона Укрытия на сцене (решение Сергея 24.09.2026, «Разрушение
      // Укрытий»): её AP идёт в поглощение СТРЕЛКОВОГО попадания, если цель
      // стоит в зоне и линия огня от стрелка её пересекает
      // (combat/cover.mjs::coverRegionForShot — с проверкой линии, в отличие
      // от coverApForToken Отскока). Рукопашная — не «от стрельбы», стена не
      // мешает удару в упор.
      const targetToken = actor.getActiveTokens?.()?.[0] ?? null;
      const regionCover = (!melee && targetToken)
        ? coverRegionForShot(await resolveAttackerToken(attackerUuid), targetToken) : null;
      const regionAp = regionCover?.ap ?? 0;
      const manualCover = coverApForLocation(system.cover, armorKey, 0);
      // Павеза (мод щита И-10, core стр. 226): установленный щит — не изнашиваемое укрытие с AP щита, от стрельбы
      // из передней полусферы (180°) персонажа.
      const paviseAp = (!melee && targetToken && paviseCoverAp(actor) > 0)
        ? await (async () => {
            const att = await resolveAttackerToken(attackerUuid);
            return att && isFrontArcHit(targetToken, att, 180) ? paviseCoverAp(actor) : 0;
          })()
        : 0;
      // Залегание (Талант Стойкости): метка до начала следующего Хода — расчётный AP
      // укрытия ×2, выглядывающим частям тела — обычное AP (rules/cover-locations.mjs).
      const hunker = !!actor.getFlag?.("warhammer-dbc", HUNKER_DOWN_FLAG);
      // Больший, а не сумма: это одна и та же стена, и сложить её с собой
      // значило бы дать двойную защиту тому, кто и стоял за ней, и отскочил в неё.
      // Павеза — тоже объявленное укрытие: Залегание её удваивает, галочки локаций ограничивают.
      const declaredCover = Math.max(recoilCover, regionAp, paviseAp);
      const coverBeforeFlush = Math.max(coverApForLocation(system.cover, armorKey, declaredCover, { hunker }), manualCover);
      if (ignoreCover && coverBeforeFlush > 0) coverWearNote = `Омывание: укрытие (${coverBeforeFlush} AP) проигнорировано`;
      const combinedCoverBase = ignoreCover ? 0 : coverBeforeFlush;
      coverFromRecoil = recoilCover > 0 && combinedCoverBase === recoilCover && manualCover < recoilCover && regionAp < recoilCover;
      // Взрывы и Окружение (стр. 36, wdbc-x1nz.2.63): укрытие вдвое эффективнее
      // против любого Взрывного, втрое — против взрывов X Dmg, вчетверо —
      // против X(Fr) Dmg. К ЛЮБОМУ источнику AP (ручному и разовому Отскоку
      // разом) — книга описывает физику удара волны/осколков о преграду, а не
      // персистентность конкретного числа на листе (та отдельно, ниже).
      const blastCoverMult = blast > 0
        ? (damageSubtype === "fragmentation" ? 4 : damageType === "blast" ? 3 : 2)
        : 1;
      coverBonus = combinedCoverBase * blastCoverMult;
      coverHunkered = hunker && coverBonus > 0;
      if (coverBonus > 0) armorAP += coverBonus;
      // Щит Ненависти/vigilant 9-9, Оружие Наследия (wdbc-1rno.35, стр. 427):
      // временный +½Inf.b(окр.▲) AP на руке(ах), держащей оружие с этой
      // Мутацией, и на Торсе — до начала следующего своего Хода
      // (turn-flags.mjs гасит, если не сброшено активацией новой защиты).
      const hatredShieldBonus = legacyHatredShieldApForLocation(actor, armorKey);
      if (hatredShieldBonus > 0) armorAP += hatredShieldBonus;
      // Разрушение Укрытий (стр. 33, wdbc-x1nz.2.62): «каждый раз, когда
      // укрытие получает попадание, пробивающее его, оно теряет 1 AP».
      // «Пробивающее» — урон прошёл СКВОЗЬ укрытие (решение Сергея
      // 24.09.2026): больше его защиты против этого попадания, то есть AP
      // укрытия с множителем Взрыва за вычетом Пробития. Изнашивается то
      // укрытие, что дало защиту: число на листе или зона сцены; разовый
      // бонус Отскока ни к чему не привязан — его не портим. Тирантикос
      // («Когда атаки Терминатора повреждают Укрытия, те теряют 1d10 AP
      // вместо 1») — 1d10.
      // Звёздные Фантомы (стр. 492): «удвоенный урон в АР укрытий» — ×2 (и к 1d10).
      // Павеза (noWear зоны, стр. 226) не изнашивается (rules/cover-wear.mjs).
      if (combinedCoverBase > 0 && (Number(rawDamage) || 0) > Math.max(0, coverBonus - (penetration || 0))) {
        const attackerRaw = attackerUuid ? (await fromUuid(attackerUuid).catch(() => null)) : null;
        const attackerActor = attackerRaw?.actor ?? attackerRaw;
        const tyranthikos = [...attackerActor?.items ?? []]
          .some(i => i.type === "talent" && itemHasName(i, "Tyranthikos"));
        const coverLoss = coverWearLoss({
          tyranthikosRoll: tyranthikos ? (await new Roll("1d10").evaluate()).total : null,
          starPhantoms: isStarPhantomsCulture(cultureKeyOf(attackerActor))
        });
        if (paviseAp > 0 && paviseAp >= manualCover && paviseAp >= regionAp && paviseAp >= recoilCover) {
          coverWearNote = `Павеза: не изнашивается (${paviseAp} AP)`;
        } else if (manualCover > 0 && manualCover >= regionAp && manualCover >= recoilCover) {
          actorUpdate["system.cover.ap"] = Math.max(0, manualCover - coverLoss);
          coverWearNote = `Укрытие пробито: −${coverLoss} AP (${manualCover} → ${Math.max(0, manualCover - coverLoss)})`;
        } else if (regionCover && regionAp >= recoilCover && regionCover.behavior.system?.noWear) {
          coverWearNote = `Павеза: не изнашивается (${regionAp} AP)`;
        } else if (regionCover && regionAp >= recoilCover) {
          const left = Math.max(0, regionAp - coverLoss);
          if (game.user?.isGM) {
            // Исходный AP записывается при первом износе — для вида «повреждено/разрушено».
            await regionCover.behavior.update({ "system.coverAp": left, "system.coverApMax": coverApMaxOf(regionCover.behavior.system) });
            coverWearNote = `Зона Укрытия пробита: −${coverLoss} AP (${regionAp} → ${left})`;
          } else {
            coverWearNote = `Зона Укрытия пробита: МИ — снимите ${coverLoss} AP (${regionAp} → ${left})`;
          }
        }
      }
      // Копьё/Пика (Lance): если AP цели > 20 — снижается до 20 в расчёте
      // поглощения, ДО вычета пробития (стр. 168).
      armorAP += Number(extraAp) || 0;
      if (lance && armorAP > 20) armorAP = 20;
      // Эффективный AP брони после пробития (мин. 0)
      effArmorAP = Math.max(0, armorAP - (penetration || 0));
    }
    // Итоговое поглощение = эффективный AP + T.b (всегда) + аблативный AP-щит
    // (не подчиняется Пробитию/Копью — отдельный слой, не физическая броня).
    totalAbsorption = effArmorAP + tb + bonesImpactTb + ablativeShieldBefore + adaptBonus;
  }
  // Точка расширения (wdbc-ls9d): плоское снижение входящего урона от эффектов
  // (system.incomingDamageReduction, суммируется — см. _creature.mjs) —
  // отдельно от AP/T.b, пробитием не уменьшается.
  const otherReduction = (Number(system.incomingDamageReduction) || 0)
    + determinationToFightReduction(actor)
    + determinationToFightWsReduction(actor)
    + justTheLightReduction(actor);
  // Рассечение Реальности (wdbc-bjy1.3): зависит от позиций токенов, поэтому
  // живьём здесь, а не в prepareDerivedData — сосед подошёл/отошёл, пересчёта
  // цели не бывает. Отрицательное: −3 поглощения = +3 урона.
  const realityRending = realityRendingPenalty(actor);
  const incomingReduction = otherReduction + realityRending;

  // Непоглощённый урон. Аблативное Бронирование скакуна (стр. 478) срезает
  // его до 1, пока запас Ран полон, — первый же удар снимает слой, и дальше
  // Черта молчит до полного восстановления.
  let rawNet = Math.max(0, rawDamage - totalAbsorption - incomingReduction);
  // Возвышенная Икона Слаанеш (core стр. 262): непоглощённый урон −1, до минимума в 1.
  const slaaneshIcon = rawNet > 1 && exaltedIconGiftOf(actor) === "slaanesh";
  if (slaaneshIcon) rawNet = slaaneshIconSoak(rawNet);

  // ── Бросок щита (стр. 240): после Избегания и Поглощения ────────────────
  // Только если попадание наносит непоглощённый урон «или другой вредоносный
  // эффект»: Экстремальный минимум, ЭМИ, разъедание брони (Разъедающее,
  // Касание Энтропии). ignoreShield — приём/источник, который щит обходит
  // целиком; sanctified — катится, но чародейские щиты пропускаются.
  const harmfulEffect = hasExtreme || haywireActive || corrosiveRating > 0 || entropyRating > 0;
  // Фульгуритовое Ядро (core-7 п.6, combat/fulgurite-core.mjs): Реакцией
  // нивелирует попадание E(El) целиком — раньше щита, чтобы игрок решал сам.
  if ((rawNet > 0 || harmfulEffect) && await fulguriteCoreNegates(actor, { damageSubtype, rawDamage })) {
    if (actorUpdate["system.cover.ap"] !== undefined) await actor.update({ "system.cover.ap": actorUpdate["system.cover.ap"] });
    return;
  }
  if (!ignoreShield && (rawNet > 0 || harmfulEffect)) {
    const skipWarp = sanctified || await _attackerIgnoresDaemonShield(attackerUuid, actor);
    // Щитобой Экзитуса (стр. 188): заряженный патрон оружия — купола и сквозные не защищают.
    const shieldbreaker = !!(await _loadedAmmoOf(weaponUuid, melee))?.system?.shieldbreaker;
    shieldResult = await _rollActiveShield(actor, {
      skipWarp, shieldbreaker,
      melee, damageSubtype, hitLocation, attackerUuid, isRetaliation,
      ignoreDomeShields: ignoreDomeShields || shieldbreaker, ignorePenetratingShields: ignorePenetratingShields || shieldbreaker,
      grappleAttack, warpWeapon: warpSoak, psychicPower: psychicPowerType != null, rawDamage: rawNet,
      // Рунная Броня Фенриса (руническая вязь, core-9): участвует в выборе «сильнейший щит».
      fenris: { warpWeapon: warpSoak, psychicPower: psychicPowerType != null,
        psychicIndirect: !!damageData.psychicIndirect, sanctified: skipWarp }
    });
    if (shieldResult?.blocked) {
      // Попадание аннулировано: ни Ран, ни пробития, ни разъедания брони.
      // Износ укрытия остаётся — выстрел прошёл сквозь стену до щита.
      if (actorUpdate["system.cover.ap"] !== undefined) await actor.update({ "system.cover.ap": actorUpdate["system.cover.ap"] });
      // Кнопки свойств этой карточки (Toxic и т.п.) по этой цели — не применяются (3-core-399d).
      if (sourceMessageId) {
        const { shieldedBreachRecord } = await import("../rules/shielded-hit.mjs");
        await actor.setFlag("warhammer-dbc", "lastBreach", shieldedBreachRecord(actor.getFlag?.("warhammer-dbc", "lastBreach"), sourceMessageId));
      }
      return;
    }
  }
  // Пробитие (wdbc-k0ff): броня этой локации скомпрометирована. Считается
  // своим расчётом книги (стр. 42, wdbc-x1nz.2.78: AP ×2, ×3 против I(Cr),
  // без T.b — armorBreachOutcome), а не «любой непоглощённый урон»: удар,
  // оставивший ушиб сквозь броню, её не пробивает. warpSoak не считается:
  // варп-оружие обходит броню целиком, а не проламывает её физически.
  // То же у Заломить (ignoreArmour, приёмка #516): броню игнорирует, не ломает.
  const { breached, breachAbsorption } = (warpSoak || ignoreArmour)
    ? { breached: false, breachAbsorption: 0 }
    : armorBreachOutcome({
        rawDamage, effArmorAP, damageSubtype,
        otherAbsorption: ablativeShieldBefore + adaptBonus + incomingReduction
      });
  // Облучить (Талант Оружейника): «рассчитывать пробитие брони в расчете свойства Rad, не удваивая AP цели» —
  // отдельный расчёт ТОЛЬКО для Rad (flags.lastBreach.radBreached); обычное пробитие (метка брони, Toxic и т.п.) прежнее.
  const radBreach = (breachNoDouble && !warpSoak && !ignoreArmour)
    ? armorBreachOutcome({ rawDamage, effArmorAP, damageSubtype, noDouble: true,
        otherAbsorption: ablativeShieldBefore + adaptBonus + incomingReduction })
    : null;
  if (breached) await breachArmorAtLocation(actor, armorKey);
  if (carapaceChipped(actor, { damageType, breached })) psyNotes.push(`<div class="dmg-tb-note">${esc(await loseCarapaceAp(actor))}</div>`);
  // Итог пробития для кнопок Rad/Toxic/… той же карточки (wdbc-x1nz.2.79):
  // эффект «при пробитии брони» проверяет его в hooks.mjs::_applyWeaponPropEffect.
  // Очередь из одной карточки — пробило хоть одним попаданием, значит пробито.
  if (sourceMessageId) {
    const prev = actor.getFlag?.("warhammer-dbc", "lastBreach");
    const already = prev?.messageId === sourceMessageId && prev.breached;
    const alreadyRad = prev?.messageId === sourceMessageId ? prev.radBreached : undefined;
    // raw/absorbed — для Сквозного Выстрела (Питати): следующей цели — урон минус Поглощение этой (595-r5).
    actorUpdate["flags.warhammer-dbc.lastBreach"] = { messageId: sourceMessageId, breached: breached || !!already, landed: true,
      raw: rawDamage, absorbed: totalAbsorption + incomingReduction,
      ...(prev?.messageId === sourceMessageId && prev.shielded ? { shielded: true } : {}),
      ...(radBreach ? { radBreached: radBreach.breached || !!alreadyRad } : (alreadyRad !== undefined ? { radBreached: !!alreadyRad } : {})) };
  }

  // wdbc-bxw6: аблативные AP-моды брони и аблативный AP-щит теряют ровно 1
  // заряд с ЭТОГО попадания — независимо от нанесённого урона (rules/ablative-ap.mjs).
  // Аблативное Укрепление (Талант Стойкости): потеря заряда аблативной брони — тоже
  // «эффект, снижающий АР»; носитель может погасить её зарядом прочности той брони,
  // на которой стоит мод.
  const ablativeMods = [];
  for (const mod of activeAblativeArmorMods(actor)) {
    const host = actor.items.get?.(mod.system?.installedOn) ?? null;
    if (host && await offerHardeningSpend(actor, { armor: host,
          reason: `аблативный мод «${mod.name}» потеряет 1 заряд, его AP уменьшится` })) {
      hardeningNotes.push(`Аблативное Укрепление: заряд прочности потрачен — «${mod.name}» не теряет заряд.`);
    } else ablativeMods.push(mod);
  }
  if (ablativeMods.length) {
    await actor.updateEmbeddedDocuments("Item", ablativeMods.map(m => ({
      _id: m.id, "system.ablativeCharge": ablativeApAfterHit(m.system.ablativeCharge)
    })));
  }
  if (ablativeShieldBefore > 0) {
    actorUpdate["system.ablativeApShield.value"] = ablativeApAfterHit(ablativeShieldBefore);
  }

  // Саркофаг Дредноута: аблативные Раны ПРОТИВ ВАРП-ОРУЖИЯ (стр. 57,
  // wdbc-drn) — отдельный от общего пула (system.wounds.ablative, wdbc-smy7)
  // пул, поглощающий ТОЛЬКО warpSoak-урон, до обычных Ран и до Аблативного
  // Бронирования скакуна ниже. Восполняется до максимума в конце боя
  // (module/hooks.mjs).
  if (warpSoak && rawNet > 0) {
    const { ablative, absorbed, remaining } = ablativeAbsorb(system.sarcophagusWarpWounds?.value, rawNet);
    if (absorbed > 0) {
      actorUpdate["system.sarcophagusWarpWounds.value"] = ablative;
      rawNet = remaining;
    }
  }
  // Флаш накопленных выше правок актора — один запрос вместо до трёх.
  if (Object.keys(actorUpdate).length) await actor.update(actorUpdate);
  // Жажда Вампира (combat/thirst-warp.mjs, Sahara 583-5-t-10): урон
  // варп-оружия уходит в Жажду, пункт за 5 Ран, и тест T+10 на Оглушение.
  // После Саркофага и флаша (своё update), до Аблативного бронирования.
  let thirstWarpNote = "";
  if (warpSoak && rawNet > 0) {
    const tw = await thirstWarpIntercept(actor, rawNet);
    rawNet = tw.net;
    thirstWarpNote = tw.note;
  }

  let netDamage = ablativeDamage(rawNet, actor);
  const ablated = netDamage !== rawNet;
  // Реактивная Пластина (мод щита И-10, core стр. 226): «10+ непоглощённого X урона в прикрытую щитом часть тела —
  // пластина взрывается и уничтожается, урон −3d10». Щит вне арки / Омывание — пластина не прикрывает.
  if (!(shieldOutOfArc || ignoreHandShield)) {
    const plate = reactivePlateCovering(actor, armorKey);
    if (reactivePlateTriggers({ damageType, netDamage, covered: true, plate })) {
      const r = await new Roll(REACTIVE_PLATE_REDUCTION).evaluate();
      const before = netDamage;
      netDamage = Math.max(0, netDamage - r.total);
      await plate.update({ "system.spent": true });
      hardeningNotes.push(`Реактивная Пластина «${plate.name}» взорвалась: урон −${r.total} (${before} → ${netDamage}); пластина израсходована.`);
    }
  }
  // «Сопротивление к <подвид> урону» (Электродуга: «сопротивление к E(El)
  // урону», wdbc-3hgd0; то же слово у других друкхарийских имплантов) — книги
  // числом его не задают; принято как у Магмы Замены Крови: урон этого подвида
  // после Поглощения вдвое (окр.▲). Одно место — поменять трактовку здесь.
  const resisted = netDamage > 0 && !!damageSubtype
    && hasRuleFlag(actor, `damageResistance.subtype.${damageSubtype}`);
  if (resisted) netDamage = Math.ceil(netDamage / 2);
  // Экстремальный Урон (стр. 34, wdbc-x1nz.2.50): «если после Поглощения
  // попадание не нанесло никакого реального урона, оно наносит 1
  // непоглощаемого урона» — последняя проверка, ПОСЛЕ всех слоёв поглощения
  // (брони, Аблативного бронирования скакуна, Саркофага Дредноута выше), они
  // этот минимум больше не режут.
  const extremeFloorApplied = hasExtreme && netDamage === 0;
  let opportunistFloorRoll = null;
  if (extremeFloorApplied) {
    // Оппортунист/versatile 10-10, Оружие Наследия (wdbc-1rno.35, стр. 427):
    // «...оно наносит 1d10−2 (минимум 1) непоглощаемого урона вместо 1, как
    // обычно» — тот же момент, что и обычный флэт-минимум выше, просто иначе
    // считает величину.
    if (opportunistFloor) {
      opportunistFloorRoll = await new Roll("1d10-2").evaluate();
      netDamage = Math.max(1, opportunistFloorRoll.total);
    } else {
      netDamage = 1;
    }
  }

  // Странная Неуязвимость (wdbc-1rno.24, combat/strange-invulnerability.mjs) —
  // после минимума Экстремального Урона, до Плакальщика: тот не должен
  // тратить «раз за бой» на урон, который мутация и так срежет.
  //  • «Бич Чемпионов»: враг, уже ранивший в этом бою, — не больше 1
  //    непоглощённого с попадания.
  //  • «Предначертание»: атака персонажа выпавшего пола не опускает Раны ниже
  //    половины. Не при приёме Оглушить — тот Ран не трогает вовсе.
  const scourge = await scourgeOfChampionsCap(actor, attackerUuid, netDamage);
  netDamage = scourge.net;
  const predestined = stunManeuver ? { net: netDamage, note: "" }
    : await applyPredestined(actor, attackerUuid, netDamage);
  netDamage = predestined.net;
  //  • «Щит Наготы» (субмутация 1, вариант А Сергея 04.12): не пробило носимую броню локации — урон 0,
  //    и минимум Экстремального Урона тоже (попадание отскочило целиком).
  const wornAPHere = Number(absorption.wornOnly?.[armorKey]) || 0;
  const wornBreached = armorBreachOutcome({
    rawDamage, effArmorAP: Math.max(0, wornAPHere - (Number(penetration) || 0)), damageSubtype
  }).breached;
  const nakedShield = applyNakedShield(actor, netDamage, {
    breached: wornBreached, wornAP: wornAPHere, armourChecked: !(warpSoak || ignoreArmour)
  });
  netDamage = nakedShield.net;

  // Пестигор Плакальщик (wdbc-gao07): «раз за бой после получения непоглощённого
  // урона — уменьшить его до 1 и на 1 Раунд удвоить T.b» — после всех слоёв
  // поглощения, до Ран.
  let mournerNote = "";
  if (netDamage > 1) {
    const m = await mournerOffer(actor, netDamage);
    netDamage = m.net;
    mournerNote = m.note;
  }

  // Адская Живучесть (Талант Стойкости): получив непоглощённый урон, можно
  // потратить Очко Бесчестия на +Cor.b поглощения (против этого урона и до конца
  // своего следующего Хода). После Плакальщика (тот бесплатный и раз за бой), до
  // Ран; приём Оглушить Ран не трогает вовсе — ему бонус ни к чему.
  let hellishNote = "";
  if (netDamage > 0 && !stunManeuver) {
    const h = await hellishResilienceOffer(actor, netDamage);
    netDamage = h.net;
    hellishNote = h.note;
  }

  // Гниль Внутри (Черта Чумного Монаха, combat/putrescence.mjs): Очко Бесчестия — урон рукопашного −Cor.b, оружие портится.
  let putrescenceNote = "";
  if (netDamage > 0 && !stunManeuver) {
    const p = await putrescenceOffer(actor, netDamage, { melee, weaponUuid });
    netDamage = p.net;
    putrescenceNote = p.note;
  }
  // Общая Боль (Талант Одержимых, combat/shared-pain.mjs): в Проявлении Очко Бесчестия — урон до 1, остальное духу демона.
  if (netDamage > 1 && !stunManeuver) {
    const sp = await sharedPainOffer(actor, netDamage);
    netDamage = sp.net;
    if (sp.note) putrescenceNote = putrescenceNote ? `${putrescenceNote} ${sp.note}` : sp.note;
  }
  // Ритуал Связывания Души (combat/soul-binding.mjs): урон Варп-Оружия после поглощения — поровну со связанными душами.
  if (warpSoak && netDamage > 1 && !stunManeuver) {
    const bond = await shareSoulBondDamage(actor, netDamage);
    netDamage = bond.net;
    if (bond.note) putrescenceNote = putrescenceNote ? `${putrescenceNote} ${bond.note}` : bond.note;
  }

  // Трон Хаоса (core стр. 260): непоглощённый урон без Sanctified уходит на щит трона — последним слоем перед Ранами.
  let throneTook = false;
  if (netDamage > 0 && !sanctified && !stunManeuver) {
    const { chaosThroneAbsorb } = await import("./chaos-throne.mjs");
    const t = await chaosThroneAbsorb(actor, netDamage);
    throneTook = t.net < netDamage;
    netDamage = t.net;
    if (t.note) putrescenceNote = putrescenceNote ? `${putrescenceNote} ${t.note}` : t.note;
  }

  // Расплата (Талант Дредноутов, combat/payback.mjs): непоглощённый урон от Ненавистного — пилоту кнопка ответной атаки.
  let paybackHtml = "";
  if (netDamage > 0 && !stunManeuver && attackerUuid) {
    const src = await fromUuid(attackerUuid).catch(() => null);
    paybackHtml = paybackOfferHtml(actor, src?.actor ?? src, netDamage);
  }

  // Приём Оглушить (стр. 14, wdbc-x1nz.2.66.3): «непоглощённый урон
  // игнорируется, вместо этого цель Оглушается на 1 Ход за каждый нечётный
  // урон» — читается как ⌈netDamage/2⌉ Раундов Оглушения. Урон дальше НЕ
  // применяется как Раны — netDamage обнуляется, и все нижестоящие ветки,
  // завязанные на «netDamage > 0» (Раны, Крит, Piercing/Crippling, Нурглинги
  // и т.п.), естественно отключаются сами, без отдельного гейта на каждой.
  let stunRoundsApplied = 0;
  if (stunManeuver && netDamage > 0) {
    stunRoundsApplied = Math.ceil(netDamage / 2);
    const stunLevelField = conditionLevelField("stunned");
    const curStunRounds = stunLevelField ? (actor.system.conditions?.[stunLevelField] ?? 0) : 0;
    // Стальная Челюсть (Талант Стойкости): носитель вправе пройти T+0 и не получить Оглушение
    // (combat/status-resist.mjs — единая точка наложения).
    const stun = await statusApplyFields(actor, "stunned", Math.max(curStunRounds, stunRoundsApplied),
      { attacker: null, melee: true, source: "приём Оглушить" });
    const stunFields = stun.fields;
    if (stun.note) statusNotes.push(stun.note);
    if (Object.keys(stunFields).length) await actor.update(stunFields);
    else stunRoundsApplied = 0; // иммунитет к Оглушению или Стальная Челюсть — не наложилось, note ниже не врёт
    netDamage = 0;
  }

  // Осколок Разума: урон уходит в W и I вместо Ран.
  const sliver = await psyTailNet(actor, damageData, netDamage);
  netDamage = sliver.net;
  if (sliver.note) psyNotes.push(sliver.note);

  // Настоящая Выдержка (Талант Стойкости): пока Раны ниже 0 — урон −T.b, не
  // меньше 1; попадание, пересекающее ноль, всё равно доводит Раны хотя бы до −1.
  let trueGritReduced = 0;
  if (netDamage > 0 && hasResilienceTalent(actor, "trueGrit")) {
    const w = system.wounds ?? {};
    const tg = trueGritDamage({
      net: netDamage, tb: system.characteristics?.t?.bonus,
      value: w.value, critical: w.critical, ablative: w.ablative
    });
    netDamage = tg.net;
    trueGritReduced = tg.reduced;
  }

  // Взор Богов (Талант Стойкости): не больше 10 потерянных Ран за промежуток от
  // начала Хода носителя до начала следующего — от всех рядовых вместе и от
  // каждого значимого отдельно. Последним в цепочке: считается то, что реально
  // уйдёт в Раны; игнор щитов/Освящённое Талант обходят.
  const eye = await applyEyeOfTheGods(actor, attackerUuid, netDamage, { ignoreShield, sanctified });
  netDamage = eye.net;

  // «Бич Чемпионов»: враг запоминается, только если попадание дошло до Ран —
  // урон, проигнорированный приёмом Оглушить, не «нанесён».
  await recordScourgeOfChampions(actor, attackerUuid, netDamage);

  // Пробивной Удар / «+N при Отрицательных Ранах» (rules/gunner-talents.mjs):
  // решается здесь, когда известны и непоглощённый урон, и Раны цели. Прибавка
  // идёт в Критические целиком (остаток сверх Ран).
  const negBonus = negativeWoundsBonus({ net: netDamage, value: system.wounds?.value, bonus: negWoundsBonus });
  netDamage += negBonus;

  // Смертный Инструмент (Тёмный Апостол, combat/dark-apostle.mjs): мистический щит Богов отражает один смертельный удар.
  let mortalShieldNote = "";
  if (netDamage > 0 && !stunManeuver) {
    const shield = await mortalShieldOnDamage(actor, netDamage);
    netDamage = shield.net;
    mortalShieldNote = shield.note;
  }

  // Насмешка над Жизнью (Нургл): тест Т+10 раз в Раунд — остаться с 0 Ран (священное оружие обходит).
  const mockery = await mockeryOfLifeOnDamage(actor, { netDamage, sanctified });
  netDamage = mockery.net;
  // Идущие на Смерть (Гладиатор, rules/morituri.mjs): место с носимой бронёй AP ≤ 2 — урон после поглощения ÷3 (окр. вверх).
  if (netDamage > 0 && hasRuleFlag(actor, MORITURI_CAP)) {
    const wornAp = Number(actor.system?.absorption?.wornOnly?.[LOCATION_TO_ARMOR[hitLocation] || "body"]) || 0;
    netDamage = morituriDamage(netDamage, wornAp);
  }

  // Власяницы Переноса (Варп-Оружие → второму носителю) и Терновое Сердце слаанешита (core стр. 243).
  const bodyPre = await bodyGearBeforeWounds(actor, netDamage, { warpWeapon: warpSoak });
  netDamage = bodyPre.net;
  if (netDamage > 0) {
    await countEnduranceHit(actor);            // Превозмогание пилота Дредноута
    await markUnregenerable(actor, netDamage, { sanctified }); // Дар «Регенерация»: Sanctified не лечит
  }
  const woundLoss = await applyWoundLoss(actor, netDamage, { ablativeHeld: ablativeHeldBack(actor, armorKey, hitLocation) });
  let { currentWounds, newWounds, newCritical, gotCritical } = woundLoss;
  // Терновое Сердце (+6 А, Best — Реакция), укус Серебряных Клыков (core стр. 243).
  const bodyPost = await bodyGearAfterWounds(actor, netDamage, { attackerUuid, weaponUuid, woundsBefore: currentWounds, woundsAfter: newWounds });
  // Разделение Ужасов (combat/horror-split.mjs, Sahara 578-1f7a): ниже 0 Ран не от
  // священного/варп-оружия — кнопка «Разделиться» (2, под Локусом Трансмогрификации — 3).
  let horrorSplitHtml = "";
  if (woundLoss.gotCritical && hasHorrorSplit(actor)) {
    const { horrorSplitButtonHtml } = await import("./horror-split.mjs");
    horrorSplitHtml = horrorSplitButtonHtml(actor, { crossedZero: true, sanctified, warpWeapon: warpSoak });
  }
  // Рой: Критических Эффектов нет — при Ранах ниже 0 уничтожен (метка «погиб», Критические не копятся).
  let swarmDestroyedNote = "";
  // Рубрикант (rules/rubricae.mjs): Раны ниже 0 — рассыпается грудой пустых доспехов, та же ветка.
  const isSwarm = hasRuleFlag(actor, SWARM_CAP);
  if ((isSwarm && gotCritical) || crumblesOnWoundLoss(hasAbility(actor, CRUMBLE_CAP, RUBRICAE, "trait"), gotCritical)) {
    await actor.update({ "system.wounds.critical": Number(woundLoss.currentCritical) || 0, "flags.warhammer-dbc.deceased": true });
    gotCritical = false;
    newCritical = Number(woundLoss.currentCritical) || 0;
    swarmDestroyedNote = isSwarm
      ? `<div class="dmg-tb-note">Рой уничтожен: Раны ниже 0 — Критических Эффектов нет.</div>`
      : `<div class="dmg-tb-note">Раны ниже 0 — ${esc(actor.name)} рассыпается грудой пустых доспехов (Рубрикант).</div>`;
  }
  // Варп-Нестабильность: цель получила урон / атакующий нанёс урон; Раны ниже 0 — изгнание в Варп.
  await warpInstabilityOnHurt(actor, netDamage);
  await warpInstabilityOnDealt(attackerUuid, netDamage);
  if (hasRuleFlag(actor, WARP_INSTABILITY_CAP) && shouldBanish(woundLoss)) await banishToWarp(actor, woundLoss);
  // Момент Гладиатора: попадание дошло до урона — атакующему +1, цели −1 (одно очко на карточку атаки).
  await momentumOnDamage({ attackerUuid, target: actor, weaponUuid, melee, sourceMessageId });
  // Кровь Богу Крови (Кхорн): убийство атакующим-демоном — +2 к рукопашному урону до конца боя.
  const bloodGodNote = await bloodGodOnKill(attackerUuid, currentWounds, newWounds);

  // Боль Это Наслаждение (Талант Шумового Десантника, combat/noise-marine.mjs): непоглощённый урон снимает
  // 1 Усталости и даёт +10 на все тесты до конца следующего Хода (макс. +30).
  const painNote = await painIsPleasureOnDamage(actor, netDamage);
  // Чумной Десантник (combat/plague-marine.mjs): Жёлчный Плевок / Благословенный Гноем ставят метку
  // «заражение в конце боя» на цель, Ходячая Пустошь носителя заражает поле боя.
  const plagueNote = await plagueMarineOnDamage(actor, damageData, netDamage);
  // Гвозди Мясника (Берсерк Кхорна, combat/khorne-berserker.mjs): непоглощённый урон — карточка «тест W+10 или Ярость».
  const nailsNote = await butchersNailsOnDamage(actor, netDamage);

  // Электрическая регенерация (Электродуга Best.Q, wdbc-3hgd0): «Каждый раз,
  // когда персонаж получает E(El), он восстанавливает 1d10 ран» — решение
  // владельца 26.09.2026: после попадания E(El), нанёсшего урон.
  let electricRegenNote = "";
  if (netDamage > 0 && damageSubtype === "electrical" && hasRuleFlag(actor, ELECTRIC_REGENERATION)) {
    const regen = await new Roll("1d10").evaluate();
    // Лечение каноническим путём: сперва Критические, потом Раны до максимума.
    const w = actor.system.wounds ?? {};
    const upd = computeWoundHealing(actor.system, regen.total);
    const healed = (Number(w.critical) || 0) - upd["system.wounds.critical"]
      + upd["system.wounds.value"] - (Number(w.value) || 0);
    if (healed > 0) await actor.update(upd);
    electricRegenNote = `<div class="dmg-tb-note">⚡ Электрическая регенерация: 1d10 = ${regen.total}, восстановлено <b>${healed}</b> Ран.</div>`;
  }

  // Чем ранили в последний раз — читает sheets/tabs/body.mjs::setDeceased,
  // чтобы засчитать убийство Кровавому Пламени в тот момент, когда система
  // признаёт смерть (галочка на вкладке Тело ИЛИ кнопка в крит-строке), а не
  // только по редкой крит-строке с явным глаголом смерти. Пишется на любом
  // ранении: «последнее» и есть то, от которого умерли.
  // Люминен Вытягивание (core-7 п.6): Люминен Шок нанёс непоглощённый урон —
  // техножрецу +1 ⚡ и возврат цены Шока (автоуспех Компенсатора), цели +1 Усталости.
  if (techSource && netDamage > 0) await luminenDrainOnDamage(actor, { techSource, attackerUuid });

  if (weaponUuid && netDamage > 0) {
    await actor.setFlag("warhammer-dbc", LAST_DAMAGE_WEAPON_FLAG, weaponUuid);
    // Плоть от Плоти (руническая вязь, core-9): оружие запоминает последнюю раненую им душу.
    const { markFleshOfFlesh, cobaltFlameOnDamage } = await import("./runic-weaves.mjs");
    await markFleshOfFlesh(weaponUuid, actor);
    // Кобальтовое Пламя (руническая вязь, core-9): заражённая цель — тест T на исцеление болезней.
    await cobaltFlameOnDamage(weaponUuid, actor, netDamage);
    // Демонические Свойства «нанося непоглощённый урон» (8-core п.3): урон в T/S/A, Жажда — Усталость.
    const { daemonWeaponOnDamage } = await import("./daemon-weapon-props.mjs");
    await daemonWeaponOnDamage(weaponUuid, actor, netDamage);
    // Замена Крови «Личинки» (597-r6): рукопашное оружие, пробившее броню носителя, теряет Качество.
    if (melee && hasRuleFlag(actor, "mutation.bloodReplacement.larvae")) {
      const { larvaeCorrode } = await import("./blood-replacement.mjs");
      await larvaeCorrode(weaponUuid, actor);
    }
    // Закалённое в Крови (Берсерк Кхорна): рукопашное R-оружие нанесло урон — до конца боя его не выбить.
    await temperedOnDamage(attackerUuid, weaponUuid, netDamage);
    // Жнец (combat/reaper-chain.mjs): был ли это рукопашный Натиск — решит setDeceased, когда смерть констатируют.
    await markLastChargeHit(actor, { melee, chargeBase, attackerUuid, targetTokenUuid: _targetTokenUuid(actor) });
    // Окончательная Казнь: убийство в этом же Раунде даст убийце Страх (2) — решит setDeceased.
    await markLastFinalExecutionHit(actor, { melee, finalExecution, attackerUuid });
  }

  // Обескровливание (wdbc-x1nz.2.92): без сознания от него — «пока он не
  // получит непоглощенный урон». Динамический импорт: condition-ticks.mjs
  // сам импортирует этот файл (тот же приём, что action-economy.mjs →
  // damage.mjs).
  if (netDamage > 0 && actor.getFlag?.("warhammer-dbc", "haemorrhageFaint")) {
    const { wakeFromHaemorrhageOnDamage } = await import("./condition-ticks.mjs");
    await wakeFromHaemorrhageOnDamage(actor);
  }

  // Жнец/merciless 5-6 (wdbc-1rno.35, стр. 428): кнопка теста Т цели на
  // Кровотечение — виден только при непоглощённом уроне и Мутации на оружии.
  const reaperWeaponItem = (weaponUuid && netDamage > 0) ? await fromUuid(weaponUuid).catch(() => null) : null;
  const reaperSection = reaperWeaponItem ? reaperLegacyButtonHtml(reaperWeaponItem, actor.uuid) : "";

  // Мясник (Талант Медика, wdbc-x1nz.2.101): «Нартеций в его руках… при
  // непоглощённом уроне в сочленения также вызывает Кровотечение» — без
  // теста, в отличие от Жнеца выше. Сочленение — только Избирательная атака
  // «Сочленение / Шея» (attack-outcome.mjs).
  let butcherBleedNote = "";
  if (reaperWeaponItem && isJointLocation(hitLocation) && itemHasName(reaperWeaponItem, "Нартеций")
      && reaperWeaponItem.parent && hasRuleFlag(reaperWeaponItem.parent, "medic.core.butcher")) {
    const bleed = conditionApplyFields("bleeding", null, actor);
    if (Object.keys(bleed).length) {
      await actor.update(bleed);
      butcherBleedNote = `<div class="dmg-tb-note">🩸 Мясник: Нартеций в сочленение — Кровотечение</div>`;
    }
  }

  // Лучшая Часть Отваги/skilled 5-6, стрелковая ветка (wdbc-1rno.35, стр.
  // 427): кнопка «цель жива и не обезврежена» — не гейтится netDamage,
  // показывается на любом попадании этим оружием (стол сам решает, кликать
  // ли: тот же уровень доверия, что Kiss of Mimic/Silent Elimination выше).
  const braveHeartWeaponItem = weaponUuid ? (reaperWeaponItem ?? await fromUuid(weaponUuid).catch(() => null)) : null;
  const braveHeartSection = braveHeartWeaponItem ? braveHeartLegacyButtonHtml(braveHeartWeaponItem, attackerUuid) : "";

  // Критический эффект по таблице — только при уходе в Критические.
  // Уличный Боец (Талант Разбойника, rules/rogue-talents.mjs::criticalEffectFlatBonus): нож/кулаки
  // добавляют +½WS.b (макс. +5) к уровню Критического Эффекта — и от Отрицательных Ран (здесь),
  // и от Экстремального урона (attack.mjs::rollExtremeDamage). Раны не меняются, только строка таблицы.
  let critFlat = 0;
  if (gotCritical && attackerUuid && (reaperWeaponItem || braveHeartWeaponItem)) {
    const { criticalEffectFlatBonus } = await import("../rules/rogue-talents.mjs");
    const attackerDoc = await fromUuid(attackerUuid).catch(() => null);
    critFlat = criticalEffectFlatBonus(attackerDoc, reaperWeaponItem ?? braveHeartWeaponItem);
  }
  // Поксус покровителя: «снижает все критические эффекты на 1 и ещё на 1 за каждые 7 T.b».
  critFlat -= strainGuard.critReduce;
  // Сбруя Ярости (стр. 232): в Ярости у покровительства Кхорна «Критические Эффекты −20 (мин 0)» — гейт на записи.
  const rageCrit = gotCritical && hasRuleFlag(actor, "crit.reduce20");
  if (rageCrit) critFlat -= 20;
  let critEffect = gotCritical && newCritical + critFlat > 0 ? getCriticalEffect(damageType, hitLocation, newCritical + critFlat) : null;
  // Бескостный (wdbc-1rno.9): «игнорирует все Критические Эффекты от
  // переломов» — строка таблицы про сломанные кости не действует целиком
  // (Критические Раны остаются), в карточке — строка-причина.
  let bonelessCritNote = "";
  if (critEffect && isFractureCrit(critEffect) && hasRuleFlag(actor, BONELESS_CAP)) {
    bonelessCritNote = `<div class="dmg-tb-note">🦴 Бескостный: Критический Эффект — перелом, костей нет — не действует («${esc(critEffect.replace(/<[^>]+>/g, "").slice(0, 80))}…»).</div>`;
    critEffect = null;
  }

  // Cast Out of Death/Изгнанный из Смерти (Нургл, wdbc-1rno): «после ЛЮБОГО
  // Критического Эффекта... регенерирует к −7 в течение 7ч» — не действует
  // против варп-оружия (Выжигание Души мимо этой функции не идёт вовсе, см.
  // заголовок файла). Дедлайн только СТАВИТСЯ здесь — сама регенерация тикает
  // по «Календарю» (rules/cast-out-of-death.mjs, hooks.mjs::updateWorldTime,
  // тот же такт, что у Укрепления Плотеметаллом).
  if (critEffect && !warpSoak && hasRuleFlag(actor, CAST_OUT_OF_DEATH_CAPABILITY)) {
    await actor.setFlag("warhammer-dbc", CAST_OUT_OF_DEATH_FLAG,
      scheduleCastOutOfDeathRegen(game.time?.worldTime ?? 0));
  }
  // Персонаж физически не может умереть от Критического Эффекта, пока
  // защищён этим Даром — кнопка «Констатировать смерть» заменяется на
  // информационную строку. warpSoak — то же исключение, что и выше.
  const castOutOfDeathBlocksDeath = !!critEffect && textAssertsDeath(critEffect)
    && !warpSoak && hasRuleFlag(actor, CAST_OUT_OF_DEATH_CAPABILITY);

  // Тест «смерть от шока» не нужен тому, кто от Критического Эффекта умереть не может.
  const castOutOfDeathBlocksShockDeath = !!critEffect && !warpSoak && hasRuleFlag(actor, CAST_OUT_OF_DEATH_CAPABILITY);

  // Volunteer Actor/Доброволец Актёр (wdbc-ux8a): вместо «Констатировать
  // смерть» — кнопка «Поцелуй Мимика», когда крит-эффект утверждает смерть,
  // атакующий несёт Талант и удар нанесён именно Поцелуем Арлекина. Silent
  // Elimination/атака врасплох со спины НЕ проверяются кодом (нет детектора
  // «из скрытности»/«со спины» в системе) — стол подтверждает эти условия
  // самим кликом, тот же честный уровень автоматизации, что у остальных
  // находок тикета.
  let kissOfMimicHtml = "";
  if (critEffect && textAssertsDeath(critEffect) && !warpSoak && attackerUuid && weaponUuid) {
    const attackerActor = await fromUuid(attackerUuid).catch(() => null);
    const weaponItem = await fromUuid(weaponUuid).catch(() => null);
    if (attackerActor && hasRuleFlag(attackerActor, VOLUNTEER_ACTOR_CAPABILITY) && isHarlequinsKissItem(weaponItem)) {
      kissOfMimicHtml = `<div class="wh-crit-pills">
        <button type="button" class="wh-kiss-of-mimic-btn" data-actor-uuid="${esc(actor.uuid)}"
          data-attacker-uuid="${esc(attackerUuid)}"
          title="Volunteer Actor: вместо смерти — 1 Рана + мононить + контроль (стол подтверждает Silent Elimination/врасплох со спины)">
          🕸️ Поцелуй Мимика — захват вместо смерти</button>
      </div>`;
    }
  }

  // Maggot Parasite/Опарыш-Паразит (Нургл, wdbc-ux8a): вместо смерти самого
  // носителя — «Опарыш выскакивает» (свободное действие книги), начинает
  // контакт Трейта Parasite с целью в 3м (module/apps/parasite-trait.mjs::
  // beginParasiticContact — контакт/длительность/срыв, не мгновенный захват:
  // переоценка от 15.09.2026, полный книжный текст Трейта). Проверяется
  // capability ЖЕРТВЫ (actor), не атакующего — в отличие от Поцелуя Мимика.
  let maggotParasiteHtml = "";
  if (critEffect && textAssertsDeath(critEffect) && !warpSoak && hasRuleFlag(actor, MAGGOT_PARASITE_CAPABILITY)) {
    maggotParasiteHtml = `<div class="wh-crit-pills">
      <button type="button" class="wh-parasite-begin-contact-btn" data-actor-uuid="${esc(actor.uuid)}"
        title="Maggot Parasite: вместо смерти — начать контакт Трейта Parasite с целью в 3м">
        🪱 Опарыш выскакивает — начать заражение цели</button>
    </div>`;
  }

  // Eater of Pain/Пожиратель Боли (Слаанеш, wdbc-1rno): «любое разумное
  // существо в пределах Cor.b м [от носителя] получает Крит.Эффект» — не
  // обязательно САМ носитель, actor здесь — жертва, чей крит их и накормил.
  // Несколько носителей рядом срабатывают все разом, каждый своей кнопкой.
  let eaterOfPainButtons = "";
  if (critEffect) {
    const victimToken = actor.getActiveTokens?.(false, true)?.[0] ?? null;
    if (victimToken) {
      const holders = eaterOfPainHoldersNear(victimToken);
      eaterOfPainButtons = holders.map(({ actor: holder }) => `
        <button type="button" class="wh-eater-of-pain-btn"
          data-eater-uuid="${esc(holder.uuid)}" data-crit-value="${newCritical}">
          ${rollIcon("heart","#ff6bd6")}${esc(holder.name)}: Пожиратель Боли — бросок 1d10+1
        </button>`).join("");
    }
  }

  // Непослушный скакун (Unruly, стр. 112, 19.11.2026): «когда скакун получает
  // непоглощённый урон, всадник должен пройти тест Acrobatics+0 (−10 Натиск,
  // −20 Бег) или выпадает из седла». Раньше всадник жал кнопку на своей
  // панели сам и мог забыть — теперь кнопка теста приходит в карточку урона.
  const unrulySection = netDamage > 0
    ? unrulyRiders(actor, actorsInPlay()).map((r, i) =>
        `<button type="button" class="wh-unruly-saddle-btn" data-rider-uuid="${esc(r.uuid)}" data-row="${i}">🐎 ${esc(r.name)}: удержаться в седле (Непослушный скакун)</button>`).join("")
    : "";

  // Enjoyment/Наслаждение (wdbc-sk8s): Непоглощённый Урон / Критический
  // Эффект от атаки — 1 Боли раз за бой, без траты Реакции.
  if (netDamage > 0) await maybeGrantEnjoymentPain(actor);

  // Ртуть (wdbc-q0q8, Замена Крови): непоглощённый I/R/X урон отмечает
  // раненую часть тела — с этого момента иммунна к E(Ls), но проводит ток
  // (см. mercury-reaction.mjs). Тот же триггер netDamage > 0, что у
  // Наслаждения выше — книга не разбивает точнее «непоглощённый урон».
  if (netDamage > 0) {
    await maybeMarkMercuryLocation(
      actor, hasRuleFlag(actor, "mutation.bloodReplacement.mercuryReaction"), damageType, armorKey
    );
  }

  // Замена Крови (wdbc-1rno.15): Ранение остальных субмутаций — карточка с задетыми в 2 м
  // (combat/blood-replacement.mjs); Ртуть отмечена выше своим модулем.
  if (netDamage > 0) await maybePostBloodWound(actor, { netDamage, damageType });

  // Адаптация (wdbc-q0q8, Панцирь): непоглощённый урон — тот же триггер, что
  // Ртуть выше (см. adaptation.mjs про то, почему не буквальное «до
  // Избеганий»). Тип/подвид уже известны здесь как раз для этого попадания.
  if (netDamage > 0) {
    await maybeGrantAdaptationBonus(actor, hasRuleFlag(actor, ADAPTATION_CAPABILITY), damageType, damageSubtype);
  }

  // Заражение Нурглингами (wdbc-1rno, Дар Нургла): тот же момент — сколько
  // слуг вылезло из свежей раны, считается по величине непоглощённого урона.
  await processNurglingInfestation(actor, netDamage);

  // ── Свойства оружия wdbc-plsf: Corrosive/Piercing/Crippling/Haywire ────────
  // Гейт capability weaponPropertyImmunity.<key> — Мутации/Дары («Пылающее
  // Тело», «Щит Чистоты» и т.п.) дают его через Механику (kind: "capability").
  const propEffectNotes = [];
  for (const note of [headGuard.note, invictus.note]) if (note) propEffectNotes.push(`<div class="dmg-tb-note">${esc(note)}</div>`);
  for (const note of [...hardeningNotes, thirstWarpNote, hellishNote, putrescenceNote, mortalShieldNote, eye.note, ...statusNotes]) {
    if (note) propEffectNotes.push(`<div class="dmg-tb-note">${esc(note)}</div>`);
  }
  propEffectNotes.push(...psyNotes, ...await psyTailAfterDamage(actor, damageData, { netDamage }));
  if (butcherBleedNote) propEffectNotes.push(butcherBleedNote);
  if (paybackHtml) propEffectNotes.push(paybackHtml);
  if (horrorSplitHtml) propEffectNotes.push(horrorSplitHtml);
  // Когитор, Стадия 3: непоглощённый R/I/X — пламя из раны (combat/cogitor.mjs).
  if (cogitorFlameTriggers(actor, { netDamage, damageType })) await (await import("./cogitor.mjs")).cogitorFlames(actor);
  // Касание Энтропии сработала ВЫШЕ, до расчёта поглощения (см. там) — здесь
  // только подпись, чтобы игрок видел, почему броня вдруг не удержала.
  if (entropyLost > 0) {
    propEffectNotes.push(`<div class="dmg-tb-note">🜁 Касание Энтропии: −${entropyLost} AP брони (${hitLocation}) ещё до поглощения</div>`);
  }
  if (corrosiveRating > 0 && !hasWeaponPropertyImmunity(actor, "corrosive")) {
    propEffectNotes.push(await _applyCorrosive(actor, armorKey, hitLocation, corrosiveRating,
      { bodyImmune: hasRuleFlag(actor, CORROSIVE_BODY_IMMUNITY) }));
  }
  if (piercing && netDamage > 0 && !hasWeaponPropertyImmunity(actor, "piercing")) {
    propEffectNotes.push(await _applyPiercing(actor, armorKey, hitLocation));
    const hornNote = await _applyLodgedHorn(actor, armorKey, { weaponUuid, attackerUuid });
    if (hornNote) propEffectNotes.push(hornNote);
  }
  if (cripplingRating > 0 && netDamage > 0 && !hasWeaponPropertyImmunity(actor, "crippling")) {
    propEffectNotes.push(await _applyCrippling(actor, armorKey, hitLocation, damageType, cripplingRating));
  }
  if (haywireActive && !hasWeaponPropertyImmunity(actor, "haywire") && !cogitorHaywireImmune(actor, { sanctified })) {
    propEffectNotes.push(await _applyHaywire(actor, haywireRating, haywireDamage2, haywirePower));
  }
  // Выгорание (книга): на 7–10 куба урона по участку тела с AP 2+ — взрыв
  // радиусом X м по ВСЕМ, кроме цели (1d10+X X(Fr), Pen 0, правила Взрывов);
  // если AP участка меньше 2 — цель получает X непоглощаемого E Dmg.
  if (deflagrateRating > 0 && deflagrateRoll > 0 && !hasWeaponPropertyImmunity(actor, "deflagrate")) {
    propEffectNotes.push(await _applyDeflagrate(actor, {
      rating: deflagrateRating, roll: deflagrateRoll, armorAP, hitLocation }));
  }

  if (resisted) propEffectNotes.push(`<div class="dmg-tb-note">⚡ Сопротивление к ${damageSubtype === "electrical" ? "E(El)" : damageSubtype}: урон после поглощения вдвое.</div>`);
  if (electricRegenNote) propEffectNotes.push(electricRegenNote);
  if (painNote) propEffectNotes.push(painNote);
  if (plagueNote) propEffectNotes.push(plagueNote);
  if (nailsNote) propEffectNotes.push(nailsNote);
  propEffectNotes.push(...bodyPre.notes, ...bodyPost);
  // Боеприпасы с эффектом на цель (combat/ammo-hit.mjs): Деревенант, Гроза Ведьм, Кровопускатель, Шататель, Землетрясение.
  if (weaponUuid && !melee) {
    const hitAmmo = await _loadedAmmoOf(weaponUuid, false);
    if (hitAmmo) propEffectNotes.push(...await (await import("./ammo-hit.mjs")).ammoHitNotes(actor, hitAmmo, { netDamage }));
  }
  if (damageData.ammoCorruptionBonus) propEffectNotes.push(`<div class="dmg-tb-note">${esc(damageData.ammoCorruptionBonus.name)}: +${damageData.ammoCorruptionBonus.add} урона от Порчи цели (½ Cor.b).</div>`);
  // Странная Неуязвимость (wdbc-1rno.24) — здесь, а не в propNotes: те видны
  // только у обычного поглощения, а срезанный урон от Варп-Оружия тоже
  // должен объясняться в карточке.
  for (const note of [scourge.note, predestined.note, nakedShield.note]) {
    if (note) propEffectNotes.push(`<div class="dmg-tb-note">${esc(note)}</div>`);
  }

  // ── Сообщение в чат ──────────────────────────────────────────────────────
  const dtLabel  = DAMAGE_TYPES[damageType] || damageType;
  const dSubLabel = damageSubtype ? (DAMAGE_SUBTYPES[damageSubtype]?.label || damageSubtype) : "";

  const propNotes = [];
  if (primitive)   propNotes.push("Примитивное: броня ×2");
  if (felling > 0) propNotes.push(`Разящее ${felling}: −Сверхъест. T`);
  if (touchOfPainIgnoreTb) propNotes.push("Касание Боли: T.b Поглощения проигнорирован");
  if (hollowBonesHalved) propNotes.push("Пустые Кости: T.b вдвое (окр.▲) против I(Cr)");
  if (damageData.bonelessHalved) propNotes.push("Бескостный: I(Cr) Dmg вдвое (окр.▲) до Поглощения");
  if (daemonicTbIgnored > 0) propNotes.push(`Daemonic: оружие игнорирует +${daemonicTbIgnored} к T.b от Трейта`);
  if (mournerNote) propNotes.push(mournerNote);
  if (adaptOnlyBonus > 0) propNotes.push(`Адаптация: +${adaptOnlyBonus} Поглощения`);
  if (strainAbs.naturalArmour > 0) propNotes.push(`Некросус (покровитель Нургла): Natural Armour ${strainAbs.naturalArmour}`);
  if (strainAbs.noTbMachine) propNotes.push("Некросус: T.b и Machine не поглощают, AP брони −1");
  if (strainGuard.critReduce > 0 && gotCritical) propNotes.push(`Поксус (покровитель Нургла): Критический Эффект −${strainGuard.critReduce}`);
  if (rageCrit) propNotes.push("Сбруя Ярости: Критический Эффект −20");
  if (bonesImpactTb > 0) propNotes.push(`Трескающиеся Кости: +${bonesImpactTb} T.b против I урона`);
  if (rollingBonus > 0) propNotes.push(`Скользить за Ударами: +${rollingBonus} Поглощения (½A.b против безоружной атаки)`);
  if (ignoreHandShield && absorption.shieldSourceLoc?.[armorKey]) propNotes.push("Омывание: AP ручного щита не считается");
  if (damageData.centerBonusApplied) propNotes.push(`Могучий Выстрел: +${damageData.centerBonusApplied} (центр шаблона)`);
  if (superiorHalved) propNotes.push(`Сверхброня (${superior.item?.name ?? "броня"}, ${superior.rating}): Pen ${penetration || 0} — урон вдвое ${superiorRawBefore} → ${rawDamage}, без Экстремального Урона (крит с карточки атаки не применять)`);
  if (ignoreArmour && !warpSoak) propNotes.push("Приём Борьбы: броня проигнорирована");
  if (!warpSoak) {
    const pfNote = absorption.propFlags?.[armorKey] || {};
    // Флаги уровня ТИПА (noApVsType) — общий механизм; Проводящая и Мягкая
    // давно на подвидах (строка noApVsSubtype ниже), поэтому подпись не
    // называет свойство, а только тип (wdbc-7wn7).
    // С wdbc-x1nz.2.81 такие свойства снимают AP только своего предмета —
    // подпись говорит «предмет», а не «локация».
    if (pfNote.noEnergy && damageType === "energy")  propNotes.push(`Без AP предмета от ${DAMAGE_TYPES.energy?.label || "Энергии"}`);
    if (pfNote.noImpact && damageType === "impact")  propNotes.push(`Без AP предмета от ${DAMAGE_TYPES.impact?.label || "Удара"}`);
    if (damageSubtype === "crushing" && (hitLocation === "Голова" || hitLocation === "Глаз (Голова)" || hitLocation === "Лицо (Голова)"))
      propNotes.push("I(Cr) по голове: половина AP головы проигнорирована");
    if (mercuryMarked && damageSubtype === "electrical") propNotes.push("Ртуть: броня этой части тела электропроводна");
    if (pfNote.doubleBlast && damageType === "blast") propNotes.push("Флак: AP брони ×2");
    if (damageSubtype && pfNote.noApVsSubtype?.[damageSubtype])
      propNotes.push(`Без AP предмета от ${DAMAGE_SUBTYPES[damageSubtype]?.label || damageSubtype}`);
    if (damageSubtype === "fragmentation" && pfNote.doubleApVsSubtype?.[damageSubtype] && damageData.flakDirect)
      propNotes.push("Флак: прямое попадание — AP без удвоения");
    else if (damageSubtype && pfNote.doubleApVsSubtype?.[damageSubtype])
      propNotes.push(`AP брони ×2 против ${DAMAGE_SUBTYPES[damageSubtype]?.label || damageSubtype}`);
    if (damageSubtype && pfNote.tripleApVsSubtype?.[damageSubtype])
      propNotes.push(`AP брони ×3 против ${DAMAGE_SUBTYPES[damageSubtype]?.label || damageSubtype}`);
    if (pfNote.noRanged && !melee)                    propNotes.push("Стержни: без AP от стрелковой атаки");
    if (pfNote.noJointCalled && isJointLocation(hitLocation)) propNotes.push("Стержни: без AP в Сочленение");
    if (pfNote.noEyeCalled  && hitLocation === "Глаз (Голова)")     propNotes.push("Открытый шлем: без AP в Глаз");
    if (pfNote.noEyeCalled  && hitLocation === "Лицо (Голова)")     propNotes.push("Открытый шлем: без AP в лицо");
    if (!pfNote.noJointCalled && isJointLocation(hitLocation)) {
      // Подпись по тем же слоям, что расчёт resolveArmorAbsorptionAP: смесь
      // Мягкой с Жёсткой — не «полный AP», а лучшее из ÷3 и AP Мягкой
      // (Скрытые Сочленения; живая проверка 27.11.2026, Sahara task-36b1).
      const jl = absorption.layers?.[armorKey];
      const soft = Array.isArray(jl) ? jl.some(l => l.nullers?.isSoft) : !!pfNote.noJointReduction;
      const hard = Array.isArray(jl) && jl.some(l => !l.nullers?.isSoft);
      propNotes.push(soft && !hard ? "Мягкая: без сочленений, полный AP"
        : soft ? "Сочленение: лучшее из AP÷3 и AP Мягкой (Скрытые Сочленения)" : "Сочленение: AP÷3");
    }
    if (!pfNote.noEyeCalled && hitLocation === "Глаз (Голова)")
      propNotes.push(pfNote.isPowerArmor ? "Силовой шлем: 4 AP на глаза" : "Глаз: AP шлема проигнорирован");
    if (primitive && pfNote.blocksPrimitiveDouble)    propNotes.push("Примитивная броня: без бонуса AP примитивного оружия");
    if (runesBonus > 0) propNotes.push(`Защитные Руны: +${runesBonus} AP (см. бросок выше)`);
    if (coverBonus > 0) propNotes.push(`${coverFromRecoil ? "Отскок в Укрытие" : "Укрытие"}: +${coverBonus} AP${coverHunkered ? " (Залегание)" : ""}`);
    if (coverWearNote) propNotes.push(coverWearNote);
  }

  const reductionNote = (otherReduction > 0
    ? `<div class="dmg-tb-note">Доп. снижение входящего урона: <b>−${otherReduction}</b></div>`
    : "") + (realityRending < 0
    ? `<div class="dmg-tb-note">Рассечение Реальности: <b>+${-realityRending}</b> к входящему урону</div>`
    : "") + (slaaneshIcon
    ? `<div class="dmg-tb-note">Возвышенная Икона (Слаанеш): непоглощённый урон <b>−1</b> (не ниже 1)</div>`
    : "");
  const ablativeShieldNote = ablativeShieldBefore > 0
    ? `<div class="dmg-tb-note">Аблативный AP-щит: +${ablativeShieldBefore} (остаток после попадания: ${ablativeApAfterHit(ablativeShieldBefore)})</div>`
    : "";

  const armorBreakdown = warpSoak
    ? `<div class="dmg-absorption-detail">
        ${rollIcon("warp","#c98bff")}Варп-Оружие: игнор брони/T.b — поглощение = W.b <b>${totalAbsorption}</b>${hardenedSoulBonus > 0 ? ` (в т.ч. Укреплённая Душа / Эфирный Кокон +${hardenedSoulBonus})` : ""}
        ${reductionNote}
        ${ablativeShieldNote}
      </div>`
    : `<div class="dmg-absorption-detail">
        AP брони: <b>${armorAP}</b>
        ${penetration > 0
          ? `− Pen <b>${penetration}</b> = <b>${effArmorAP}</b>`
          : ""}
        + T.b: <b>${tb}</b>
        = Поглощение: <b>${totalAbsorption}</b>
        ${penetration > 0
          ? `<span class="dmg-tb-note">(T.b не игнорируется пробитием)</span>`
          : ""}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
        ${armorAP > 0 ? `<div class="dmg-tb-note">${breached
          ? "Броня пробита"
          : "Броня не пробита"} (AP ×${damageSubtype === "crushing" ? 3 : 2} без T.b: ${breachAbsorption})${radBreach ? ` · Rad без удвоения AP (Облучить): ${radBreach.breached ? "пробито" : "не пробито"} (AP без T.b: ${radBreach.breachAbsorption})` : ""}</div>` : ""}
        ${reductionNote}
        ${ablativeShieldNote}
      </div>`;

  const woundsLine = stunManeuver && stunRoundsApplied > 0
    ? `Приём Оглушить: урон проигнорирован — цель Оглушена на <b>${stunRoundsApplied}</b> Ход(ов)`
    : stunManeuver && statusNotes.length
    ? `Приём Оглушить: урон проигнорирован — Оглушение не наложено`
    : netDamage > 0
    ? `Раны: <b>${currentWounds}</b> → <b>${newWounds}</b>${
        ablated ? ` <span class="dmg-tb-note">(Аблативное Бронирование: ${rawNet} → 1)</span>` : ""}${
        trueGritReduced > 0 ? ` <span class="dmg-tb-note">(Настоящая Выдержка: −${trueGritReduced} урона)</span>` : ""}${
        negBonus > 0 ? ` <span class="dmg-tb-note">(Пробивной Удар: Раны в минус — +${negBonus} к урону)</span>` : ""}${
        extremeFloorApplied ? ` <span class="dmg-tb-note">(Экстремальный Урон: поглощено полностью, но ${
          opportunistFloorRoll ? `Оппортунист — 1d10−2: ${opportunistFloorRoll.total} (мин.1)` : "1 непоглощаемого урона всё равно проходит, стр. 34"
        })</span>` : ""}`
    : `Урон поглощён полностью`;

  // wdbc-xql6: типовые фразы крит-строки («Оглушена на NdX Раундов» и т.п.)
  // распознаются в кликабельные пилюли — актор цели уже известен здесь.
  // wdbc-1rno (09.09.2026): рядом — кнопка «Констатировать смерть», когда
  // сама книжная строка прямо утверждает смерть цели (не через
  // CONDITIONS_DEF — deathButtonHtml читает flags.warhammer-dbc.deceased).
  // Существо из Кошмаров (core-12-m п.9): «игнорирует Критические Эффекты, кроме смерти» —
  // пилюль, штрафов и прочих кнопок нет, остаются смерть и тест «или умереть».
  // Трескающиеся Кости (1–2 провала): «не может получить перелом костей и игнорирует
  // соответствующие критические эффекты» — крит-строка с переломом не действует.
  // Гасится только перелом: пилюли бесполезной конечности и штрафы «пока перелом не вылечен»;
  // прочее из строки (Оглушение, Кровотечение, Усталость) действует.
  const bonesIgnoreCrit = !!critEffect && BONE_BREAK_RE.test(critEffect) && diseaseUnbreakable(actor.items, isItemActive);
  // Эфирный Накопитель / Пентаграмматические Печати / Избранное Пламя: оружие игнорирует Stuff of Nightmares.
  const sonIgnoresCrit = !!critEffect && hasStuffOfNightmares(actor, isItemActive)
    && !(weaponUuid && bypassesStuffOfNightmares({ weapon: await fromUuid(weaponUuid).catch(() => null),
      attacker: attackerUuid ? await fromUuid(attackerUuid).then(d => d?.actor ?? d).catch(() => null) : null, target: actor }));
  const critPills = critEffect && !sonIgnoresCrit ? parseCritEffectPills(critEffect).filter(p => !(bonesIgnoreCrit && BONE_BREAK_PILLS.has(p.key))) : [];
  // Окрась Всё в Красный (Берсерк Кхорна): Критические Эффекты этого оружия всегда наносят Кровотечение.
  if (critEffect && paintItRedNeedsBleedPill(critPills) && await paintItRedBleeds(attackerUuid, weaponUuid)) {
    critPills.push({ key: "bleeding", formula: null });
  }
  const critLine = gotCritical ? `
    <div class="dmg-critical-block">
      <b>Критический урон</b> · отрицательные раны: <b>${newCritical}</b>
      ${critEffect ? `<div class="roll-crit-effect">${critEffect}</div>` : ""}
      ${bonelessCritNote}
      ${sonIgnoresCrit ? `<div class="roll-threshold">👁 Существо из Кошмаров: Критический Эффект игнорируется (кроме смерти).</div>` : ""}
      ${bonesIgnoreCrit && !sonIgnoresCrit ? `<div class="roll-threshold">🦴 Трескающиеся Кости: кости не ломаются — перелом и его последствия (бесполезная конечность, штрафы «пока перелом не вылечен») не действуют, остальное — действует.</div>` : ""}
      ${critPillsHtml(critPills, actor.uuid, netDamage, { side: LOCATION_TO_SIDE[hitLocation] || "" })}
      ${critEffect && !sonIgnoresCrit ? critCharDamageHtml(critEffect, actor.uuid) : ""}
      ${critEffect && !sonIgnoresCrit ? dropButtonHtml(critEffect, actor.uuid, LOCATION_TO_SIDE[hitLocation] || "") : ""}
      ${critEffect && !sonIgnoresCrit && !bonesIgnoreCrit ? critPenaltyButtonsHtml(critEffect, actor.uuid, LOCATION_TO_SIDE[hitLocation] || "") : ""}
      ${critEffect && !sonIgnoresCrit ? sweetSufferingHtml(actor, { pills: critPills, hasCharDamage: /урона\s+в\s+[A-Za-z]/u.test(critEffect),
          hasDrop: !!dropButtonHtml(critEffect, actor.uuid, LOCATION_TO_SIDE[hitLocation] || "") }) : ""}
      ${maggotParasiteHtml || kissOfMimicHtml || (castOutOfDeathBlocksDeath
        ? `<div class="wh-crit-pills roll-threshold">💀 Изгнанный из Смерти: не может умереть от этого — Раны сами вернутся к −7 в течение 7ч (Календарь).</div>`
        : (critEffect ? deathButtonHtml(critEffect, actor.uuid, weaponUuid) : ""))}
      ${critEffect ? shockDeathButtonHtml(critEffect, actor.uuid, { blocked: castOutOfDeathBlocksShockDeath }) : ""}
      ${critEffect ? critTalentsHtml(actor, { level: newCritical + critFlat, damageType, hitLocation, netDamage }) : ""}
      ${eaterOfPainButtons ? `<div class="wh-crit-pills">${eaterOfPainButtons}</div>` : ""}
    </div>` : "";

  // Пометка — щит не сработал (для информации в сообщении)
  const shieldFailNote = (shieldResult && !shieldResult.blocked) ? `
    <div class="roll-threshold" style="color:#c07000;">
      Щит не сработал — урон применён
    </div>` : "";

  // Выстрел Насквозь (wdbc-wlwf): AP+T.b цели < Pen×2 — пробило, кнопка ищет
  // геометрию «следующей цели по линии огня» (findThroughShotTarget,
  // hooks.mjs). Сам новый бросок урона (со снижением по throughShotReductionDie)
  // и продолжение цепочки — вручную, как и раньше. warpSoak не участвует:
  // варп-оружие уже обходит броню целиком, тест «AP+T.b» для него не имеет смысла.
  const throughShotBtn = (throughShot && !warpSoak && throughShotPierces(armorAP, tb, penetration)) ? `
    <button class="wh-through-shot-btn" type="button"
      data-attacker-uuid="${attackerUuid}" data-target-uuid="${actor.uuid}"
      data-weapon-name="${esc(weaponName || "")}">
      🎯 Пробило насквозь — найти следующую цель по линии огня (${throughShotReductionDie(1) ? `−${throughShotReductionDie(1)}` : "флэт −1"} к урону)
    </button>` : "";

  // Вырубание (Takedown, Рукопашные гл. 3): «При успешном Оглушении он может
  // выбрать также сбить цель с ног» — кнопка только если Оглушение реально
  // наложилось (stunRoundsApplied > 0: не иммунитет, не Стальная Челюсть) и у
  // атакующего есть Талант (combat/takedown.mjs).
  const takedownBtn = (stunManeuver && stunRoundsApplied > 0)
    ? await takedownSection(attackerUuid, actor) : "";

  // Разрубить (Талант «Рукопашных», rules/melee-talents.mjs::cleaveTriggered): 16+ непоглощённого и цель
  // выведена из строя (Раны были > 0, стали ≤ 0) → кнопка свободной атаки по соседу, −10.
  const cleaveBtn = await cleaveSection({
    attackerUuid, weaponUuid, melee, cleaveChild, net: netDamage,
    woundsBefore: currentWounds, woundsAfter: newWounds, targetName: actor.name,
    originTokenUuid: actor.getActiveTokens?.()?.[0]?.document?.uuid ?? ""
  });

  // Один Из Нас Падёт: удар вывел цель из строя (Раны были > 0, стали ≤ 0 — как у Разрубить) — цена Таланта 1 Усталости
  // засчитывается сама, если атакующего этот клиент может менять; иначе остаётся кнопка на карточке атаки.
  // Тяжёлый Хук: «если цель получила попадание» — урон применён; встречный тест S+0 vs S+0, иначе Ничком (цель уже лежит — нечего).
  const haymakerBtn = (haymaker && melee) ? haymakerSection({ attackerUuid, targetActor: actor, sourceMessageId }) : "";
  const owgdNote = (oneWillGoDown && attackerUuid && (Number(currentWounds) || 0) > 0 && (Number(newWounds) || 0) <= 0)
    ? await settleOneWillGoDownOnFelled({ attackerUuid, sourceMessageId }) : "";

  // Психический Вампир (Талант Псайканы, combat/psychic-vampire.mjs): психическая атака вывела цель из строя —
  // кнопка «поглотить душу» (W+0, лечение 1d5 Ран или вся Усталость, доза «наркотика»).
  const vampireBtn = await vampireSection({
    attackerUuid, weaponUuid, psychicPowerType: damageData?.psychicPowerType ?? null,
    net: netDamage, woundsAfter: newWounds, targetName: actor.name
  });

  // Упорство (combat/tenacity.mjs): рукопашная атака нанесла урон — повтор Упорства после этого закрыт.
  if (melee && netDamage > 0) await markMeleeDamageDealt(attackerUuid);

  // Подрезать Сухожилья (combat/hamstring.mjs): Избирательное попадание в Ногу с непоглощённым уроном →
  // кнопка встречного теста A+0 vs A+0 (сбить с ног; 5+ Успехов — потеря полудействия).
  const hamstringBtn = await hamstringSection({
    attackerUuid, targetUuid: actor.uuid, targetName: actor.name, armed: melee && hamstring, net: netDamage,
    targetProne: !!actor.system?.conditions?.prone
  });

  // Карточка УРОНА, а не теста — родня attack-card.mjs (своя большая разметка
  // поглощения, Ран, крита и пилюль Крит. Эффекта): от общего сборщика
  // (wdbc-kuun) взяты разметка и публикация. Говорит от лица «Системы», а не
  // от актора-цели, звука кубика нет.
  await postTestCard(null, {
    title: `Урон → ${esc(actor.name)}`,
    lines: [
      `<div class="roll-damage-meta">
          Источник: <b>${attackerName || "?"}</b>${weaponName ? ` (${weaponName})` : ""}
          · Место: <b>${hitLocation}</b> · Тип: <b>${dtLabel}${dSubLabel ? ` (${dSubLabel})` : ""}</b> · Урон: <b>${rawDamage}</b>
        </div>`,
      armorBreakdown,
      shieldFailNote,
      mockery.note,
      bloodGodNote,
      swarmDestroyedNote
    ],
    sections: [
      `<div class="roll-damage-section">
          <div class="roll-section-head">Итог</div>
          ${netDamage > 0
            ? `<div class="roll-hit-line">
                 <span class="roll-hit-idx">Непоглощённый урон</span>
                 <span class="roll-hit-dmg roll-hit-dmg-bad">${netDamage}</span>
               </div>`
            : `<div class="roll-outcome"><span class="roll-success">${throneTook ? "Урон поглощён щитом Трона Хаоса" : `Урон поглощён (${rawDamage} ≤ ${totalAbsorption + incomingReduction})`}</span></div>`
          }
          <div class="roll-damage-meta">${woundsLine}</div>
        </div>`,
      critLine,
      propEffectNotes.join(""),
      throughShotBtn,
      takedownBtn,
      cleaveBtn,
      owgdNote,
      haymakerBtn,
      vampireBtn,
      hamstringBtn,
      reaperSection,
      braveHeartSection,
      unrulySection
    ]
    // damageTo — чей портрет ставить в шапку: говорит карточку «Система» (helpers/chat-receipt.mjs).
  }, { speaker: { alias: "Система" }, sound: false, flags: { "warhammer-dbc": { damageTo: actor.uuid } } });

  // Ходячая Оспа (стр. 471): «получении раны от любой рукопашной атаки Оспоходца,
  // что нанесла непоглощённый урон… бросок Т+0 или заразиться» — кнопка теста.
  if (melee && netDamage > 0 && attackerUuid) {
    const { diseaseMeleeSpread } = await import("./disease-course.mjs");
    await diseaseMeleeSpread(actor, attackerUuid);
  }
  // Долорус (Цветение): «Каждый раз, когда больной получает непоглощённый урон, тест W+0,
  // или в течение 1+Провалы раундов он в ступоре».
  if (netDamage > 0 && strainPainStupor(actor, isItemActive)) {
    const { strainStuporTest } = await import("./disease-course.mjs");
    await strainStuporTest(actor);
  }
  // Иллюзия и щупальца психосил: погибший призыв ГМ удаляет сразу, поэтому последним.
  await psyCreatureHurt(actor, netDamage);
}

/**
 * Моносеть (Monofilament X, wdbc-tejb): после провала теста на освобождение
 * цель получает (X×3)+Провалы R урона с Pen X — ЧЕРЕЗ обычное поглощение
 * брони (в отличие от Bane/Vibro книга не называет этот урон непоглощаемым),
 * плюс −1 AP брони цели ВО ВСЕХ частях тела (тот же накопитель, что у
 * Corrosive/armorCorrosion, просто сразу по всем локациям одним update), и
 * до урона — бросок 1d5: ≤X означает попадание в Сочленение/Шею, иначе Торс
 * (тот же дефолт локации, что у промаха/безадресного урона в движке — книга
 * не называет исход при "не Сочленение"). Постит СВОЮ карточку через
 * applyDamageToActor — вызывающая сторона (hooks.mjs, _applyWeaponPropEffect)
 * не строит для этого удара отдельный dmgNote с числом урона.
 */
export async function applyMonofilamentHit(actor, { rating, damage, weaponName = "" }) {
  const corrosion = actor.system.armorCorrosion || {};
  const armorUpdate = {};
  for (const key of Object.keys(corrosion)) {
    armorUpdate[`system.armorCorrosion.${key}`] = (Number(corrosion[key]) || 0) + 1;
  }
  // Аблативное Укрепление (Талант Стойкости): −1 AP на всех участках — «эффект,
  // снижающий АР»; один заряд (любой надетой брони) гасит его целиком.
  const hardened = await offerHardeningSpend(actor, { reason: `Моносеть (${weaponName || "оружие"}) снимет по 1 AP брони на всех участках` });
  if (!hardened && Object.keys(armorUpdate).length) await actor.update(armorUpdate);

  const jointRoll = await new Roll("1d5").evaluate();
  const isJoint = jointRoll.total <= rating;
  const hitLocation = isJoint ? "Сочленение / Шея" : "Торс";

  await applyDamageToActor(actor, {
    rawDamage: damage, penetration: rating, damageType: "rending",
    hitLocation, weaponName, melee: false
  });

  return { jointRoll, isJoint, hitLocation };
}

/**
 * Cloak / Плащ (книга, «Броня»): «не защищает от атак с передней арки 90°,
 * кроме как если персонаж Лежит... или стоит в Защитной Стойке». Эти два
 * состояния читаются автоматически — та же пара, что уже используют
 * targetConditionAttackMods (sheets/attack-dialog.mjs, conditions.prone) и
 * MELEE_STANCES.defensive (constants/combat.mjs) в других местах боя.
 * Укрытие и «держит плащ одной рукой» остаются ручным решением ГМа — для них
 * в системе нет отслеживаемого флага. Чистая функция — тестируется напрямую.
 */
export function cloakKeepsProtecting(defenderActor) {
  return !!defenderActor?.system?.conditions?.prone || defenderActor?.system?.meleeStance === "defensive";
}

/**
 * Прямое ли это попадание (rules/flak.mjs) и что из него следует: Флак не удваивает AP, а Могучий Выстрел
 * прибавляет ½BS.b цели в центре шаблона Взрыва.
 */
function directHitData(damageData, defenderToken, defenderActor) {
  const direct = flakDirectHit({ tokenUuid: defenderToken.document?.uuid ?? "", actorUuid: defenderActor?.uuid ?? "",
    primaryTokens: damageData.primaryTokens, attackId: damageData.attackId,
    evaded: defenderActor?.getFlag?.("warhammer-dbc", EVADED_FLAG) });
  const add = direct ? Number(damageData.centerBonus) || 0 : 0;
  return { flakDirect: direct, ...(add ? { rawDamage: (Number(damageData.rawDamage) || 0) + add, centerBonusApplied: add } : {}) };
}

// ─── Диалог применения урона ──────────────────────────────────────────────────
/** `targetUuid` — цель названа игроком через ГМа (combat/damage-relay.mjs): выделение самого ГМа не читается. */
export async function showApplyDamageDialog(damageData, targetUuid = "") {
  const { applyCardDamage } = await import("./damage-relay.mjs");
  const named = targetUuid ? await fromUuid(targetUuid) : null;
  const targets  = targetUuid ? [named?.object ?? named].filter(Boolean) : [...(game.user.targets ?? [])];
  const selected = targetUuid ? [] : canvas.tokens?.controlled ?? [];

  // Собираем токены-кандидаты (сначала цели, потом выделенные)
  const candidates = targets.length > 0 ? targets : selected;

  if (candidates.length === 0) {
    ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");
    return;
  }

  // Геометрия передней дуги (Cloak/Плащ, wdbc-p5el) — атакующий один на всю
  // карточку, резолвится один раз; у каждого защищающегося своя дуга.
  const attackerToken = await resolveAttackerToken(damageData.attackerUuid);
  const withFacing = defenderToken => {
    const defenderActor = defenderToken.actor ?? defenderToken.document?.actor ?? defenderToken;
    // ГМ на другой сцене: у токена цели нет фигурки на холсте, дугу считать не по чему.
    const drawn = !targetUuid || !!named?.object;
    return {
      ...damageData,
      frontArcHit: (drawn && attackerToken && !cloakKeepsProtecting(defenderActor))
        ? isFrontArcHit(defenderToken, attackerToken) : false,
      // Флак: цель попавшего броска, не уклонившаяся, — прямое попадание (rules/flak.mjs).
      ...directHitData(damageData, defenderToken.document ? defenderToken : { document: defenderToken }, defenderActor)
    };
  };

  // Один токен — применяем без диалога
  if (candidates.length === 1) {
    await applyCardDamage(candidates[0], withFacing(candidates[0]));
    return;
  }

  // Несколько токенов — диалог выбора
  const options = candidates.map((t, i) => {
    const name = t.name ?? t.document?.name ?? `Токен ${i}`;
    return `<option value="${i}">${name}</option>`;
  }).join("");

  new Dialog({
    title: "Применить урон к...",
    content: `
      <form style="padding:8px;">
        <div style="margin-bottom:6px;font-size:0.9em;">
          Урон: <b>${damageData.rawDamage}</b> |
          Место: <b>${damageData.hitLocation}</b> |
          Тип: <b>${DAMAGE_TYPES[damageData.damageType] || damageData.damageType}</b>
        </div>
        <select id="dmg-target" style="width:100%;padding:4px;">
          ${options}
        </select>
      </form>`,
    buttons: {
      apply: {
        icon: '<i class="fas fa-heart-broken"></i>',
        label: "Применить",
        callback: async html => {
          const idx   = parseInt(html.find("#dmg-target").val()) || 0;
          const token = candidates[idx];
          await applyCardDamage(token, withFacing(token));
        }
      },
      all: {
        icon: '<i class="fas fa-users"></i>',
        label: "Всем",
        callback: async () => {
          for (const token of candidates) await applyCardDamage(token, withFacing(token));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "apply"
  }, { classes: ["dialog","wh-damage-dialog"], width: 340 }).render(true);
}