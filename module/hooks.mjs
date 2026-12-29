import { crownOfSensationOnWounds } from "./combat/crown-of-sensation.mjs";
import { sizeOf } from "./rules/predicates.mjs";
import { swappedDamage } from "./rules/die-swap.mjs";
import { SALTS_FLAG, saltsWardedCorruption, saltsWardEnds } from "./rules/cleansing-salts.mjs";
import { NO_HEAL_FLAG, ASPHYX_FLAG, markActive, roundsMark, blockWoundRecovery, isAsphyxAmmoName, asphyxPiercesImmunity } from "./rules/ammo-hit.mjs";
import { coalesced, stepRunner, sweepEveryMinute } from "./helpers/serial-queue.mjs";
import { needsTimeSweep } from "./rules/time-sweep-gate.mjs";
import { _tokenRelationshipOf, _performDodge, _performParry, _performSprayCancel, _performCompression, _performExtendBodyPart, _performEtherealSwarm, _performPsychicParry, COUNTER_ATTACK_CAPABILITY } from "./combat/defense.mjs";
import { clearBloodOfHeroes } from "./combat/fate-abilities.mjs";
import { clearMomentum } from "./combat/momentum.mjs";
import { warpInstabilityTurnEnd } from "./combat/warp-instability.mjs";
import { clearBloodGodKills } from "./combat/demon-god-traits.mjs";
import { refreshParasiteHosts } from "./rules/parasite-trait.mjs";
import { repickBornForWar } from "./migrations/born-for-war-fix.mjs";
import { _performUnseenDetect, _performUnseenBypass } from "./combat/unseen-attack.mjs";
import { performNooscanDetect, performInfoParry } from "./combat/nooscan-detect.mjs";
import { logisTurnStart, logisFocus, registerLogisHooks } from "./combat/logis-data.mjs";
import { logisRerollOptions, registerLogisPhase2Hooks } from "./combat/logis-phase2.mjs";
import { LOGIS_CARD_SKIP } from "./rules/logis-phase2.mjs";
import { applyCancerousHealingFromButton, APPLY_BTN_CLASS as CH_APPLY_BTN_CLASS } from "./apps/cancerous-healing.mjs";
import { performPoolSpend, clearEvasionPools } from "./combat/evasion-pool.mjs";
import { showRecoilDialog, performRecoil, performPoolRecoil } from "./combat/recoil.mjs";
import { rollOverpenetration } from "./combat/overpenetration.mjs";
import { resolveCardRadiantPresence } from "./combat/radiant-presence.mjs";
import { _executeAttackRoll, replayAttackCard, rollGorget } from "./combat/attack.mjs";
import { attackWeapon, attackCardActor } from "./combat/attack-snapshot.mjs";
import { _executeFearRoll, FAITH_FLAG, rollShockRecovery, postShockRecoveryPrompt, revertFearFailure, fearCardActor, rollHeartAttack, revertCardFailure, failUndoLineHtml } from "./combat/fear.mjs";
import { failUndoOf, rerollFailUndoPlan, FAIL_UNDO_SETTLED_FLAG, cardFailUndo } from "./rules/fail-undo.mjs";
import { rerollFailConsequences } from "./rules/kind-outcome.mjs";
import { isRuleUsageUsed, markRuleUsageUsed,
         isRoundCapabilityAvailable, markRoundCapabilityUsed } from "./apps/game-session.mjs";
import { fatePoolLabel }                 from "./rules/fate-save.mjs";
import { hardenedSoulDice, hasResilienceTalent, snakeEaterHalve } from "./rules/resilience-talents.mjs";
import { hellishResilienceTurnEnd, clearHellishResilience } from "./combat/hellish-resilience.mjs";
import { painIsPleasureTurnEnd, clearPainIsPleasure } from "./combat/noise-marine.mjs";
import { processMiasmaTurnStart, resolvePlagueMarineCombatEnd, rollAbominableFear, processWastelandRequest } from "./combat/plague-marine.mjs";
import { syncNexusInitiatives, regenerationTurnStart, rollRegeneration, regenerationReplacedSuccess, usePsychicEcho, clearRebornStupor } from "./combat/rubric-sorcerer.mjs";
import { syncTraitShields, needsTraitShieldSync } from "./combat/trait-shield.mjs";
import { syncMechanicumImplants, releaseCellDemon, clearWhipOnCombatEnd, runDownTurnStart, refreshRunDownHelpless } from "./combat/warpsmith.mjs";
import { isCellDevice } from "./rules/warpsmith.mjs";
import { offerStatusResist } from "./combat/status-resist.mjs";
import { useFinalPush, useNeverDie, usePainIllusion, useUnstoppableWrath, finalPushTurnEnd, finalPushCombatEnd,
         applyDeferredEffects } from "./combat/crit-talents-actions.mjs";
import { rollNailsTest, giveInToNails, claimSkullOffering, khorneTurnEnd, clearKhorneCombat, temperedGuardDestroy } from "./combat/khorne-berserker.mjs";
import { harbingerRerollBonus } from "./rules/dark-apostle.mjs";
import { gmPickMartyrDemon, grantMortalShield, summonMortalDaemon, clearLitanyOnCombatEnd } from "./combat/dark-apostle.mjs";
import { rollMutationFromCard } from "./sheets/tabs/mutations.mjs";
import { isSocialSkill } from "./rules/resolve-test.mjs";
import { applyCritTalentState, collectCritEffects } from "./combat/crit-talents.mjs";
import { rollShockDeath, rollBleedingTest } from "./combat/shock-death.mjs";
import { resetEyeOfTheGodsWindow } from "./combat/eye-of-the-gods.mjs";
import { spendFromInfamyPool, spendPatronAbility, infamyResourceAvailable } from "./apps/infamy-points.mjs";
import { infamyTestContext } from "./rules/trophy-points.mjs";
import { dimIgnoredEffects } from "./combat/sweet-suffering.mjs";
import { spendInfamyForFailSuccess, spendResourceForFailSuccess } from "./apps/infamy-fail-success.mjs";
import { knowledgeOfAgesButtonHtml, rollKnowledgeOfAges } from "./apps/knowledge-of-ages.mjs";
import { onAdroitTraitCreated }          from "./apps/adroit.mjs";
import { onBeyondHumanCreated }          from "./apps/beyond-human-bind.mjs";
import { tempInfamyAmount }              from "./rules/temp-infamy.mjs";
import { inspiringChampionsFor, spendInspiringInfamy } from "./combat/inspiring-presence.mjs";
import { applyExplosiveActionTurnEnd } from "./combat/explosive-action.mjs";
import { applyWoundLoss, woundDeathThreshold, woundLossUpdates } from "./rules/wounds.mjs";
import { fateBonusOutcome, FATE_BONUS, withoutBoughtSuccess }  from "./rules/fate-bonus.mjs";
import { attackBoostFor, wrathRerollOpts } from "./rules/focused-wrath.mjs";
import { focusedWrathOnAttack }            from "./combat/focused-wrath.mjs";
import { twinFateApplies }                 from "./rules/twin-fate.mjs";
import { successTarget, spendSuccessOnCard } from "./apps/infamy-success.mjs";
import { vengeanceFailState, spendVengeanceFailSuccess } from "./combat/revenant.mjs";
import { momentumCardOptions, spendMomentumOnCard } from "./combat/momentum-card.mjs";
import { refillResourcePoolsOnCombatStart, spendResource } from "./apps/resource-pools.mjs";
import { resourceBoostOptions, resourcePoolValue } from "./rules/resource-pools.mjs";
import { showApplyDamageDialog, applyDamageToActor, extractPiercingWound, applyCripplingTrigger, applyMonofilamentHit, unrulySaddleKey } from "./combat/damage.mjs";
import { isFrontArcHit, resolveAttackerToken } from "./combat/facing.mjs";
import { rollPacifismTest } from "./combat/pacifism.mjs";
import { rollHordePsychTest, rollHordeFlameTest } from "./combat/horde-psych.mjs";
import { secondaryCritHtml } from "./combat/secondary-crit.mjs";
import { applyCharDamageButton } from "./combat/char-damage-button.mjs";
import { psyResistSide } from "./rules/psy-resist.mjs";
import { soulBurnUsedThisRound, markSoulBurn, SOUL_BURN_WEAPONS_FLAG } from "./rules/soul-burn.mjs";
import { roundTag as soulBurnRoundTag } from "./combat/kenetai-state.mjs";
import { resolveOpposed } from "./rules/test-kind.mjs";
import { hasUnnaturalCharacteristic } from "./rules/unnatural-characteristic.mjs";
import { hordeHitEvasionBlock }          from "./rules/horde-single-target.mjs";
import { inPariahVoid }                  from "./rules/null-zones.mjs";
import { ROUND_DAMAGE_FLAG }            from "./combat/horde-damage.mjs";
import { _performSwerve, applyStructureLoss } from "./combat/vehicle.mjs";
import { performWalkerParry, performWalkerDodge, standUpFromTipOver, showTipOverDialog } from "./combat/walker.mjs";
import { maybeGrantEnjoymentPain }       from "./combat/enjoyment.mjs";
import { saddleTest, applyFall, skilledRiderLeap, showMountedDodgeDialog, resolveHitAllocation, ironMountTest, clearDragonKnight, showMountDamageTest } from "./combat/mount.mjs";
import { resolveWeaponPropsList, aggregateAuto, hasWeaponPropertyImmunity, isDiceRating, resolveLingerRounds, levelFromDoP } from "./combat/weapon-properties.mjs";
import { conditionLevelField, CONDITIONS_DEF } from "./constants/conditions.mjs";
import { conditionApplyFields, setFatigue } from "./sheets/tabs/conditions.mjs";
import { rollHallucinogenicEffect } from "./combat/hallucinogenic.mjs";
import { rollSuppressionTest, rollSuppressionRecovery, postSuppressionRecoveryPrompt, applySuppressionProne } from "./combat/suppression.mjs";
import { clearFeintAtTurnEnd } from "./combat/feint-press.mjs";
import { resolveFreeAttackClick } from "./combat/free-attack.mjs";
import { resolvePaybackClick } from "./combat/payback.mjs";
import { resolveDelayInterruptClick } from "./combat/delay-action.mjs";
import { clearOverwatch, resolveOverwatchFireClick, resolveOverwatchHairTriggerClick } from "./combat/overwatch.mjs";
import { resolveAssassinStrikeClick } from "./combat/assassin-strike.mjs";
import { resolveTankHunterClick, clearTankHunterMemory } from "./combat/tank-hunter.mjs";
import { resolveHiddenJointsClick } from "./combat/hidden-joints.mjs";
import { resolveTerrorSniperClick, terrorSuppressOnCard, terrorSuppressKey } from "./combat/terror-sniper.mjs";
import { resolveClobberClick, CLOBBER_CARD_FLAG } from "./combat/clobber.mjs";
import { laserDotNoticeOnCard, laserSpotKey } from "./combat/laser-sight.mjs";
import { pyromaniacCoverPenalty, torrentPlacementProblem } from "./rules/flamer-talents.mjs";
import { coverApForToken } from "./combat/cover.mjs";
import { processPrismaTurnStart } from "./combat/prisma.mjs";
import { processRechargeTurnStart } from "./combat/recharge.mjs";
import { processMech1TurnStart, registerMech1Hooks } from "./combat/mech1-hooks.mjs";
import { processWitchsEdgeCombatStart } from "./combat/witchs-edge.mjs";
import { processSpiritTalkRoundStart } from "./combat/spirit-talk.mjs";
import { processLastActorCombatStart } from "./combat/last-actor.mjs";
import { processMiddleOfTheHuntRoundStart } from "./combat/middle-of-the-hunt.mjs";
import { snapshotStanceForRoundStart } from "./rules/determination-to-fight.mjs";
import { processSnapshotTurnEnd } from "./combat/snapshot.mjs";
import { processJustTheLightTurnEnd } from "./combat/just-the-light.mjs";
import { processTurnStateShieldsTurnEnd, clearTurnStateShields } from "./combat/turn-state-shield.mjs";
import { clearChapelShields } from "./combat/voltagheist.mjs";
import { clearUnseenDetection } from "./rules/unseen-attack.mjs";
import { clearBlindsideUse } from "./rules/unseen-talents.mjs";
import { clearBladeJuggler } from "./rules/rogue-talents.mjs";
import { processVultureTurnStart } from "./combat/vulture.mjs";
import { processIrradiatedTurnStart } from "./combat/irradiated.mjs";
import { getModEffects, mergeWeaponPropEntries } from "./combat/weapon-mods.mjs";
import { fatalismBlocksPower } from "./rules/fatalism.mjs";
import { handleCalmWarpClick } from "./combat/calm-warp.mjs";
import { processFastWeavingCombatStart, handleSignatureFreeClick, handlePsyRerollClick } from "./combat/psyker-pools.mjs";
import { VAMPIRE_CARD_FLAG, handleVampireClick } from "./combat/psychic-vampire.mjs";
import { WARP_LOCK_CARD_FLAG, handleWarpLockClick } from "./combat/warp-lock.mjs";
import { everYouthfulBlocksPower } from "./rules/ever-youthful.mjs";
import { mindImmunityBlocksPower } from "./rules/mind-immunity.mjs";
import { trueRotBypassesImmunity, trueRotDamage } from "./rules/plague-monk-talents.mjs";
import { lifeVirusOf, lifeVirusLossPatch } from "./rules/maester-talents.mjs";
import { cogitorStunnedByVoid } from "./rules/cogitor-accel.mjs";
import { wormUpkeepTurnStart, wormUpkeep } from "./combat/worm-master.mjs";
import { pactProtectionNote } from "./rules/pact-traits.mjs";
import { tryDivineProtection, tryShieldOfContempt, postWarpOffers, runWarpOffer } from "./combat/warp-guard.mjs";
import { eaterOfPainBenefitUpdate, eaterOfPainChoiceButtonsHtml } from "./rules/eater-of-pain.mjs";
import { fateTerm, esc, resolveCharFormula } from "./helpers/utils.mjs";
import { rollIcon }                      from "./constants/roll-icons.mjs";
import { postTestCard, rollStatLine }    from "./helpers/test-card.mjs";
import { injectSoulfireButtons, persistDamageBoost } from "./combat/soulfire.mjs";
import { registerActorSetupHook }        from "./apps/actor-setup.mjs";
import { resolvePendingSusAnHeals }      from "./apps/sus-an-heal.mjs";
import { decayAblativeApShieldOnNewRound } from "./apps/ablative-ap-shield.mjs";
import { resolveTrancesForCombat }       from "./apps/armour-history-trance.mjs";
import { resolveExpiredImperatives }     from "./rules/imperative.mjs";
import { syncDisabledArmourOverloadTimer, promptDisabledArmourForkTest } from "./combat/armor-mods.mjs";
import { syncInventoryOverloadTimer } from "./combat/encumbrance.mjs";
import { STOWABLE_TYPES } from "./constants/rig.mjs";
import { blastCircleShape, sprayConeShape, placeAttackTemplate, targetTokens, pxPerMeter, tokensInCircle } from "./combat/templates.mjs";
import { takeTimedExplosionPoint, injectPitatiButtons } from "./combat/pitati.mjs";
import { bindSecutorPinButtons } from "./combat/gladiator.mjs";
import { triggerBlastAnimation } from "./integrations/autoanimations.mjs";
import { gasProtectionBonus } from "./rules/gas.mjs";
import { placeLingerZone, processShooterTurnStart, clearAllLingerZones, naniteButtonsHtml, naniteButton, applyVortexDoom } from "./regions/linger-zone.mjs";
import { isEndlessLinger, LINGER_MODES } from "./regions/linger-special.mjs";
import { mechRollData } from "./rules/mech-formula.mjs";
import { processDelayedBlastsTurnStart } from "./combat/delayed-blast.mjs";
import { igniteCoversUnderTemplate, processBurningCoverTurnChange, clearAllBurningCovers } from "./combat/burning-cover.mjs";
import { placeGravitonZone, processGravitonShooterTurnStart, clearAllGravitonZones, gravitonBehaviors } from "./regions/graviton-zone.mjs";
import { placeHaywireZone, decayHaywireZones, clearAllHaywireZones, haywireFieldButtonHtml } from "./regions/haywire-zone.mjs";
import { gravVehicleEffect, GRAV_STOP_FLAG } from "./rules/grav-vehicle.mjs";
import { SECONDS_PER_COMBAT_ROUND } from "./rules/ogryn-regen.mjs";
import { placeVortexZone, processVortexTurnStart, clearAllVortexZones, reactToVortex, spendVortexSuccess } from "./regions/vortex-zone.mjs";
import { placeSmokeZone } from "./regions/difficult-terrain.mjs";
import { findArcTarget } from "./combat/arc.mjs";
import { parseArcHitIds, chainArcCount, arcUsedCount, arcUsedKey, arcButtonState, ARC_HITS_FLAG, arcHitsFor, arcHitsWith } from "./rules/arc-extra.mjs";
/** Дуга: поражённые с чужой карточки (флаг поставить нельзя) — на этом клиенте. */
const _arcHitsLocal = new Map();
import { findThroughShotTarget } from "./combat/through-shot.mjs";
import { resetActionEconomy, applyTurnEndStanceEffects, applyAimFocusTurnEnd, postTurnStartCard, spendReaction, isOwnTurn, isEncounterActive } from "./combat/action-economy.mjs";
import { makeTurnLap } from "./helpers/turn-lap.mjs";
import { UNTIL_TURN_END_FLAG, untilTurnEndAdd } from "./rules/until-turn-end.mjs";
import { ANOINTED_PARRY_CAPABILITY } from "./rules/terminator-talents.mjs";
import { MELEE_CONTESTS } from "./constants/combat.mjs";
import { _showContestDialog } from "./combat/techniques.mjs";
import { resolveKnockdownSuccess, knockdownForbidden, knockdownSizePenalty, knockdownResistMods } from "./combat/knockdown.mjs";
import { shouldOfferRapidReaction, postRapidReactionPrompt, rollRapidReactionTest } from "./combat/rapid-reaction.mjs";
import { isDevourerOfTimeExtraTurn, processDevourerOfTimeExtraTurn, processDevourerOfTimeRoundChange,
         clearDevourerOfTimeAtCombatEnd } from "./combat/devourer-of-time.mjs";
import { BLESSED_FITS_CAPABILITY, BLESSED_FITS_PENDING_FLAG } from "./rules/blessed-fits.mjs";
import { clearDreadWailWeaponBuff } from "./combat/dread-wail.mjs";
import { clearBowToAudienceMark } from "./combat/bow-to-audience.mjs";
import { clearAvatarOfSlaughterMarks } from "./combat/avatar-of-slaughter.mjs";
import { clearSongOfSwiftnessBuffs } from "./combat/song-of-swiftness.mjs";
import { clearReformationSongBuffs, clearExpiredGearMalfunction } from "./combat/reformation-song.mjs";
import { clearBlessingOfSteel } from "./combat/blessing-of-steel.mjs";
import { refillSarcophagusWarpWounds } from "./combat/damage.mjs";
import { clearMercuryMarks } from "./combat/mercury-reaction.mjs";
import { clearAdaptationBonuses } from "./combat/adaptation.mjs";
import { clearEyeOfEnvyOnCombatEnd } from "./rules/eye-of-envy.mjs";
import { clearExpiredTempGrants } from "./rules/temp-grant.mjs";
import { clearExpiredPsyTimed } from "./combat/psychic-sustain.mjs";
import { sweepMemoryThief, COGITOR_KNOWLEDGE_FLAG } from "./apps/omophagea.mjs";
import { sweepExpiredControl, releaseControlOnCombatEnd } from "./rules/actor-control.mjs";
import { controlDirty, syncControl, syncAvatarControl, controllerDied, controlSourceChanged, plateChanged, plateClock, controlInitiative, controlActorGone, controlReady, sweepCombatControl } from "./combat/actor-control-sync.mjs";
import { checkMimicWireSurgery, cutMimicWire, startMimicWireSurgery, confirmMimicWireExtraction, captureWithMimicWire } from "./apps/volunteer-actor.mjs";
import { checkAbandonedHostDeath } from "./apps/maggot-parasite.mjs";
import { beginParasiticContact, tearOffParasite } from "./apps/parasite-trait.mjs";
import { useVeilOfLiesProxy } from "./combat/cognitae.mjs";
import { processEyeOfChallengeDeadline } from "./combat/eye-of-challenge.mjs";
import { processDestabilizeTick } from "./combat/demon-destabilize.mjs";
import { processWarpEaterMonthCheck, WARP_EATER_FLAG } from "./rules/warp-eater.mjs";
import { planCastOutOfDeathRegen, CAST_OUT_OF_DEATH_CAPABILITY, CAST_OUT_OF_DEATH_FLAG } from "./rules/cast-out-of-death.mjs";
import { DEVOURER_OF_KNOWLEDGE_CAPABILITY, DEVOURER_THEFTS_FLAG, expiredTheftEntries } from "./rules/devourer-of-knowledge.mjs";
import { planFleshmetalRegen, FLESHMETAL_CAPABILITY, FLESHMETAL_FLAG }
  from "./rules/fleshmetal-regen.mjs";
import { hasRuleFlag as hasFleshmetalFlag, ruleFlags } from "./rules/flags.mjs";
import { hasRuleFlag, ruleFlagLabels, ruleFlagSources }   from "./rules/flags.mjs";
import { poisonImmunityOnlyDaemonic, isDaemonicTrait } from "./rules/daemonic-bypass.mjs";
import { usesInfamyBoostField }          from "./rules/infamy-boost.mjs";
import { ALCHEM_MONSTER, mustRerollSuccess } from "./rules/replicant.mjs";
import { poisonImmunitySource } from "./apps/naga-traits.mjs";
import { drugRoundTick } from "./combat/drug-expiry.mjs";
import { recalcAllAdvanceCosts } from "./sheets/tabs/advance.mjs";
import { absorbPainDamage } from "./sheets/tabs/pain.mjs";
import { liftDivineProtection, wakeDivineProtected } from "./sheets/tabs/death.mjs";
import { processConditionTurnStart, processConditionTurnEnd, sweepApplierTurnEnd } from "./combat/condition-ticks.mjs";
import { processVacuumTurnStart } from "./combat/vacuum.mjs";
import { sweepConditionDurations, conditionDurationEffects, onConditionEffectExpired, applyConditionWithDuration } from "./combat/condition-effects.mjs";
import { sweepTimedEffects, onTimedEffectExpired, clearDreadWailFear } from "./combat/timed-effects.mjs";
import { conditionExpiryLine, postConditionCard, setBurningDamageFormula, rollConditionCharTest } from "./combat/condition-ticks.mjs";
import { applyRadHit, resolveCombatRadiation } from "./combat/radiation.mjs";
import { processAblativeWoundsTurnStart } from "./combat/ablative-wounds.mjs";
import { processWildPsykerTurnStart } from "./combat/wild-psyker.mjs";
import { processWarlockTurnStart } from "./combat/warlock.mjs";
import { processInsorcistTurnStart, processInsorcismExpiry } from "./combat/insorcist.mjs";
import { injectOccultBladeButtons, kenetaiSoulBurnGate } from "./combat/kenetai.mjs";
import { processMedusaTurnStart } from "./combat/medusa.mjs";
import { hasAlienConsciousness } from "./rules/medusa-talents.mjs";
import { processSigilliteRunesTurnStart, processSigilliteRunesCombatStart,
         processPreparedRuneCombatStart } from "./rules/sigillite-runes-combat.mjs";
import { applyCritEffectPill } from "./combat/crit-effect-parser.mjs";
import { dropFromHand, syncLossOfLimbMutation, isLossOfLimbMutation } from "./combat/limb-loss.mjs";
import { setDeceased } from "./sheets/tabs/body.mjs";
import { clearBloodFlameBuffs } from "./combat/blood-flame.mjs";
import { clearLegacyKillerBuffs } from "./combat/legacy-weapon-killer.mjs";
import { clearLegacyPunisherStacks, markLegacyDeadlyTrapUsed } from "./rules/legacy-weapon.mjs";
import { activateLegacyRegroup, processLegacyRegroupRoundStart } from "./combat/legacy-weapon-regroup.mjs";
import { processPsychicSprintCombatStart, convertPsychicSprintPending } from "./combat/psychic-sprint.mjs";
import { activateSabreSecondAttack, clearSabreSecondAttackAtTurnEnd } from "./combat/sabre-second-attack.mjs";
import { activateOffHandAttack, clearOffHandAttackAtTurnEnd, OFF_HAND_PENDING_FLAG } from "./combat/off-hand-attack.mjs";
import { rollStunningLegacyCheck } from "./combat/legacy-weapon-stunning.mjs";
import { rollLegacyReaperTest } from "./combat/legacy-weapon-reaper.mjs";
import { clearTaintedBladeBuffs } from "./combat/wrapped-in-chaos.mjs";
import { huntReturnToWarpButtonHtml } from "./combat/the-hunter.mjs";
import { isHunterHoundActor } from "./rules/the-hunter.mjs";
import { applyHyperGrowthTick } from "./apps/hyper-growth.mjs";
import { showHerdSpiritsAllocationDialog } from "./apps/herd-spirits-summon.mjs";
import { clearBeastmanShamanTempEffects, clearHexMarkedPreyMarks } from "./combat/beastman-shaman.mjs";
import { endBattleFormsOnCombatEnd } from "./apps/battle-forms.mjs";
import { resolveShipProps } from "./combat/ship-attack.mjs";
import { resolveNodeDamage, applyHullDamage } from "./combat/ship-node-damage.mjs";
import { WC_CODE } from "./constants/ship.mjs";
import { registerDelegatedTestOpener, openDelegatedTest, activeOwnerOf, requestDelegatedTest, openDelegatedTestDirect } from "./rules/delegate-test.mjs";
import { skillTotal, resolveVaultContestClick, declareLegacyBraveHeartMove, resolveLegacyBraveDisengageContest, postRepositionCard, applySprintTurnEnd, clearStaleMovedFlags } from "./combat/movement-actions.mjs";
import { showHealingDialog } from "./sheets/tabs/healing.mjs";
import { rollInfoguard } from "./apps/infoguard.mjs";
import { CHARACTERISTICS } from "./constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "./constants/skills.mjs";
import { warnSkillBlockedUntrained } from "./rules/skill-untrained.mjs";
import { performUnarmedRiposte, UNARMED_RIPOSTE_USED_FLAG } from "./combat/unarmed-combat.mjs";
import { resolveResistClick, resolvePirouetteClick } from "./combat/opposed-contest.mjs";
import { flipTriggered, offerFlip, rollFlip } from "./combat/flip.mjs";
import { maybeAutoReleaseGrapple, grappleReleaseTriggered } from "./combat/grapple.mjs";
import { weaponProfiles, attackIsMelee } from "./combat/weapon-profiles.mjs";
// Огневая Точка (Хавок) и Хирургия Легиона (Апотекарий) — пункты меню Очков карточки.
import { firePointFreeReroll, firePointActivatesOnPaidReroll } from "./rules/fire-point.mjs";
import { firstHandHitNow, tyranthikosRecalcPlan, savageRerollOffered, SAVAGE_REROLL_TURN_FLAG } from "./rules/dual-wield-talents.mjs";
import { damageRerollHits, damageRerollOpts, DAMAGE_REROLL_ONCE } from "./rules/damage-reroll.mjs";
import { CLEAVE_CARD_FLAG, CLEAVE_PENALTY } from "./combat/cleave.mjs";
import { REAPER_CARD_FLAG, startReaperFollow } from "./combat/reaper-chain.mjs";
import { TROPHY_CARD_FLAG, JUDGEMENT_CARD_FLAG, awardTrophy, restoreJudgementTrophy } from "./combat/trophy-kill.mjs";
import { EXECUTION_CARD_FLAG, startExecutionFollow } from "./combat/execution.mjs";
import { FINAL_EXECUTION_FEAR_CARD_FLAG, grantFinalExecutionFear } from "./combat/final-execution.mjs";
import { SHOW_OFF_CARD_FLAG } from "./combat/show-off.mjs";
import { HAMSTRING_CARD_FLAG, startHamstring } from "./combat/hamstring.mjs";
import { TENACITY_CARD_FLAG, confirmTenacityRepeat } from "./combat/tenacity.mjs";
import { BLADE_BINDING_CARD_FLAG, startBladeBinding } from "./combat/blade-binding.mjs";
import { OVERPOWER_CARD_FLAG, startOverpower } from "./combat/overpower.mjs";
import { FURIOUS_ASSAULT_CARD_FLAG } from "./combat/furious-assault.mjs";
import { ONE_WILL_GO_DOWN_CARD_FLAG } from "./combat/one-will-go-down.mjs";
import { HAYMAKER_CARD_FLAG, GOADING_CARD_FLAG, KNEE_STRIKE_CARD_FLAG } from "./combat/pugilist-strikes.mjs";
import { twinDemonOf, sharedSlaughterOffered, sharedSlaughterThreshold, SHARED_SLAUGHTER_TURN_FLAG, symbiosisChange, symbiosisLimit } from "./rules/twin-spirit.mjs";
import { isCapabilityAvailable as isTurnCapAvailable, markCapabilityUsed as markTurnCapUsed } from "./rules/cooldown.mjs";
import { blademasterRerollOffered, BLADEMASTER_ROUND_FLAG, RIPOSTE_ROUND_FLAG, RIPOSTE_EVASION_PENALTY, HAMSTRING_ROUND_FLAG, tenacityAvailable, MELEE_DAMAGE_DEALT_FLAG, MELEE_DAMAGE_APPLIED_FLAG } from "./rules/melee-talents.mjs";
import { activateFirePoint } from "./combat/fire-point.mjs";
import { cardOnceUsed, markCardOnce, runCardOnce } from "./combat/card-once.mjs";
import { sendToGM } from "./helpers/gm-socket.mjs";
import { FIRE_DANCE_CARD_KEY, FIRE_DANCE_PANIC_FLAG, hasFireMaze } from "./rules/fire-dance.mjs";
import { pickFireMazeRounds } from "./combat/fire-maze.mjs";
import { offerAegisExclusion } from "./combat/aegis-of-will.mjs";
import { onDefenceRerollClick, rerollDefenceCard, defenceTestOf } from "./combat/defence-reroll.mjs";
import { resolveTipOfSpearClick } from "./combat/tip-of-spear.mjs";
import { DEFENCE_REROLLED_FLAG } from "./rules/defence-reroll.mjs";
import { processRageTurnStart, stampRageCombatEnd, rerollRageExit, clearRageStatePatch, rideTheBeast } from "./combat/rage-behavior.mjs";
import { markFrenzyExited } from "./combat/frenzy.mjs";
import { RAGE_EXIT_REROLL_CARD_FLAG, RIDING_BEAST_CARD_FLAG } from "./rules/rage-behavior.mjs";
import { takedownKnockdown, TAKEDOWN_CARD_FLAG } from "./combat/takedown.mjs";
import { clearCombatFormationOnCombatEnd } from "./combat/combat-formation.mjs";
import { masteryAutoSuccessOffer } from "./rules/mastery.mjs";
import { masteryAutoSuccessOnCard, masteryHasPoint } from "./combat/mastery.mjs";
import { beyondHumanRerollData, beyondHumanDataOf, keepFirstButtonHtml, keepFirstResult, rerolledTestChar,
         BEYOND_HUMAN_FLAG } from "./combat/beyond-human.mjs";
import { hasLegionSurgery, legionSurgeryTestEligible } from "./rules/legion-surgery.mjs";
import { legionSurgeryOnCard } from "./combat/legion-surgery.mjs";
import { patronBlocksInfamyAbility } from "./rules/patron-infamy.mjs";
import { isIntegralAttack } from "./combat/equipped-melee.mjs";
import { collectTestMods } from "./rules/roll-mods.mjs";
import { rollD100WithReroll } from "./rules/test-kind-widget.mjs";
import { poisonResistReroll } from "./rules/squat-traits.mjs";
import { psychicResistReroll } from "./rules/psychic-resist-reroll.mjs";
import { expireCommandsAtTurnStart, clearCommandsOnCombatEnd, commandMoraleOn, actorIdentityUuids, updateOrRelay } from "./combat/command-state.mjs";
import { duelistsTurnStart, duelistsTurnEnd, duelistsCombatEnd } from "./combat/duelists-hooks.mjs";
import { syncArmorFieldShields } from "./combat/armor-field-shield.mjs";
import { sparksSwap, igniterFollowUp } from "./rules/gunsmith-talents.mjs";
import { applyCardDamage } from "./combat/damage-relay.mjs";
import { applyDamageOverrides, recordDamageOverride, DMG_OVERRIDES_FLAG } from "./combat/damage-override.mjs";
import { applyScatterOverride, SCATTER_FLAG } from "./combat/grenadier.mjs";
import { ogrynRegenCombatRound } from "./combat/ogryn-regen.mjs";
import { shriekerCombatRound } from "./combat/sonic-shrieker.mjs";
import { decayHaywireFields, onDiscordantFieldEntered, onDiscordantFieldLeft } from "./combat/bone-head.mjs";
import { snareEscapeButtonsHtml, resolveSnareButton } from "./combat/snare.mjs";
import { loomRerolls } from "./rules/psy-fields.mjs";
import { psyTailEffectImmune } from "./rules/psy-tails.mjs";
import { psySnareApplied, releasePsyBound, infernalClawsButton } from "./combat/psy-tails.mjs";
import { bladesChanged } from "./combat/psy-arms.mjs";
import { checkAuras } from "./regions/auras.mjs";
import { creatureDied, creatureGone } from "./combat/psy-creatures.mjs";
import { psyTailsTurnStart, psyTailsTurnEnd, psyAuraOnMove } from "./combat/psy-tails-turn.mjs";
import { carapaceNullifies } from "./rules/glacial-carapace.mjs";
import { heartOfStoneGuards } from "./rules/pact-traits.mjs";
import { startVampireSustain, sweepVampireSustain } from "./combat/vampire-sustain.mjs";
import { loseCarapaceAp } from "./combat/glacial-carapace.mjs";
import { DIFFICULT_TERRAIN_TYPE } from "./regions/difficult-terrain.mjs";
import { pactStageOf, pactFloorUpdates } from "./rules/pact-disorder.mjs";
import { minionPatronUpdate } from "./rules/minion-patron.mjs";
import { dissolvesOnChange, orphanedSummons } from "./rules/summoned-weapon.mjs";
import { psyTimedRemoved } from "./rules/psy-variant-apply.mjs";
import { REAPER_KEY, REAPER_USES, RUNE_USES_FLAG, RUNE_BURNED_FLAG, SIP_OF_REALITY_KEY, weaveItemWithKey, weaveAfterUse, reaperTriggers, burnedWeavePatch } from "./rules/runic-weave.mjs";
import { jacksToDisconnect } from "./rules/autosense-jacks.mjs";
// Возвышенная Икона: регистрирует источник правил «exaltedIcon» и решатель дара при загрузке.
import { nurgleIconTurnStart } from "./combat/exalted-icon.mjs";
import { hasDarkArts } from "./rules/warlock-talents.mjs";
import { testOutcome } from "./rules/roll-outcome.mjs";
import { actorsInPlay } from "./rules/psy-casters.mjs";
import { rollModeData } from "./helpers/test-card.mjs";

// Последний обработанный ходящий на Combat.id — экономика действий (см. блок
// updateCombat ниже) сама отслеживает, чей Ход только что закончился.
const _lastTurnCombatant = new Map();

/**
 * Поток (rules/flamer-talents.mjs): шаблон не дальше удвоенной дальности огнемёта и в прямой видимости
 * стрелка. Размещение интерактивное (core), курсор ограничить нельзя — проверяем после и отказываем.
 * @returns {Promise<boolean>} true — отказано (предупреждение уже показано)
 */
async function _torrentPlacementRefused(region, ds, px) {
  const shooter = ds.attackerUuid ? await fromUuid(ds.attackerUuid).catch(() => null) : null;
  const from = shooter?.getActiveTokens?.(false)?.[0]?.center;
  const shape0 = region?.shapes?.[0] ?? region?.toObject?.().shapes?.[0];
  if (!from || !shape0) {
    ui.notifications.info("Поток: токен стрелка не найден на сцене — дальность и видимость шаблона проверьте сами.");
    return false;
  }
  const to = { x: shape0.x, y: shape0.y };
  const distanceM = Math.hypot(to.x - from.x, to.y - from.y) / px;
  const blocked = !!CONFIG.Canvas?.polygonBackends?.sight?.testCollision?.(from, to, { type: "sight", mode: "any" });
  const problem = torrentPlacementProblem({ distanceM, maxM: parseFloat(ds.torrentMax) || 0, blocked });
  if (!problem) return false;
  ui.notifications.warn(`⚠️ Поток: шаблон нельзя поставить туда — ${problem}. Нажмите кнопку и разместите заново.`);
  return true;
}

/** Актор выбранного на сцене токена, или предупреждение и null (нет выбора). */
function requireControlledActor(warnMsg) {
  const actor = canvas.tokens?.controlled?.[0]?.actor;
  if (!actor) ui.notifications.warn(warnMsg);
  return actor || null;
}

export function registerHooks() {
  // Логис-Данные: сброс при выходе Логис Ввода из Процессов (combat/logis-data.mjs).
  registerLogisHooks();
  registerLogisPhase2Hooks();
  // Архимагос, Лакрималлус, Малагра, Монарх (combat/mech1-hooks.mjs).
  registerMech1Hooks();

  // ── Вариации существ бестиария ───────────────────────────────────────────
  // Диалог выбора версии при создании актора В МИРЕ (см. apps/actor-setup.mjs).
  registerActorSetupHook();

  // ── Делегированный тест (wdbc-uez7) — реестр «kind → открыть диалог» ─────
  // Без этой регистрации кнопки «📨 Делегировать» и карточка запроса в чате
  // мертвы: delegate-test.mjs умеет только доставить запрос, а какой именно
  // диалог открыть у исполнителя — знает только этот реестр. Проверено дважды
  // за одну ночь (wdbc-86p9 и независимо ещё раз параллельной сессией) — эта
  // регистрация уже дважды терялась при неаккуратной изоляции чужого WIP в
  // этом файле, не удаляй без крайней необходимости.
  //
  // Лечение — первый потребитель: клик по кнопке карточки открывает Лечение
  // у исполнителя с уже нацеленным пациентом (delegate-test.mjs::openDelegatedTest).
  registerDelegatedTestOpener("healing", (executorActor, effectTargetActor) =>
    showHealingDialog(executorActor, { forcedPatient: effectTargetActor }));

  // Инфограждение (wdbc-uez7) — effectTargetActor тут ВЛАДЕЛЕЦ снаряжения, не
  // исполнитель: предмет ищем на нём же (payload.itemId), executorActor только
  // бросает своим Tech-Use, запись всё равно ложится на предмет владельца.
  registerDelegatedTestOpener("infoguard", (executorActor, effectTargetActor, payload) => {
    const item = effectTargetActor.items.get(payload.itemId);
    if (!item) return ui.notifications?.warn(`Предмет для Инфограждения не найден у «${effectTargetActor.name}» (удалён?).`);
    return rollInfoguard(item, { executorActor });
  });

  // Обычный тест Навыка/Характеристики (wdbc-uez7, кнопка «Делегировать» в
  // самом диалоге броска, actor-sheet.mjs::_showSkillRollDialog) — payload
  // несёт только примитивы (JSON через чат), поэтому executorActor.sheet
  // достаётся здесь, а не хранится заранее. actor.sheet — та же ActorSheet,
  // что открывает лист, лениво создаётся Foundry без рендера окна; но не
  // у ВСЕХ типов актора (Отряд/Техника/Корабль/Демон/Орда/Формирование/
  // Звёздная система — свои классы листов) есть _rollSkill/_rollCharacteristic
  // этого класса, отсюда явная проверка вместо слепого вызова.
  registerDelegatedTestOpener("genericTest", async (executorActor, effectTargetActor, payload) => {
    const sheet = executorActor.sheet;
    const { testKind, skillKey, charKey, label, hideCharSelect, presetModifier, onFailItemUuid, psychicThreat,
            casterUuid, psychicIndirect, opposedSide, casterName, discipline, plague } = payload;
    // Сопротивление психосиле — встречный тест против Успехов псайкера (core-5 п.1).
    const opposedRequest = opposedSide
      ? { initiatorName: casterName || "Псайкер", initiatorUuid: casterUuid || "", initiatorSide: opposedSide, safe: false,
          psychic: !!psychicThreat, plague: !!plague }
      : null;
    // Контекст Сопротивления психосиле (rules/resolve-test.mjs, область psychicThreat).
    // Кастер едет как ctx.targetActor — «против кого» этот тест: иначе диалог
    // сопротивляющегося подставил бы первую цель сцены, и условие «Ненавистный
    // враг» Неповиновения (rules/hatred.mjs) сверялось бы не с тем актором.
    // Кастер не найден (удалён с тех пор) — остаётся прежний контекст и цель сцены.
    // Волнолом (руническая вязь, core-9): владелец цели раз в Раунд развеивает силу Телекинеза
    // или отменяет её на себе — тогда тест Сопротивления не нужен.
    if (psychicThreat && discipline) {
      const { offerBreakwater } = await import("./combat/runic-weaves.mjs");
      if (await offerBreakwater(executorActor, { discipline, label: label || "Психосила", casterName: casterName || "" })) return;
    }
    let psyContext = null;
    if (psychicThreat) {
      psyContext = { psychicThreat: true };
      if (psychicIndirect) psyContext.psychicIndirect = true;
      // Колдовство Чумы (core, Нургл): тесты T против этих сил — тесты против болезни.
      if (plague) psyContext.diseaseTest = true;
      const caster = casterUuid ? await fromUuid(casterUuid).catch(() => null) : null;
      if (caster) psyContext.targetActor = caster;
    }
    if (testKind === "characteristic") {
      if (typeof sheet?._rollCharacteristic !== "function") {
        return ui.notifications?.warn(`У актора «${executorActor.name}» нет обычного листа персонажа — тест характеристики так не открыть.`);
      }
      const meta = CHARACTERISTICS[charKey];
      const total = executorActor.system.characteristics?.[charKey]?.total ?? 0;
      // presetModifier (wdbc-5vf4) — тест Сопротивления психосилы несёт свой
      // модификатор с самого предмета-источника (executePsychotest, psychic.mjs);
      // без него игроку пришлось бы держать число в уме и вписывать вручную.
      // onFailItemUuid (wdbc-tqfj) — тот же предмет, только для условного
      // наложения Состояния цели ПРИ ПРОВАЛЕ (Choir of Poxes), см. _runTest.
      return sheet._rollCharacteristic(label, meta?.abbr ?? charKey, total, charKey, !!hideCharSelect,
        { effectTargetActor, presetModifier: Number(presetModifier) || 0, onFailItemUuid: onFailItemUuid || null,
          rollContext: psyContext, opposedRequest });
    }
    if (typeof sheet?._rollSkill !== "function") {
      return ui.notifications?.warn(`У актора «${executorActor.name}» нет обычного листа персонажа — тест навыка так не открыть.`);
    }
    // Групповой навык — по рангам исполнителя; нет специализации — −20 к характеристике,
    // а без обучения нельзя (Запретные знания) — теста нет.
    if (testKind === "groupSkill" && payload.group) {
      const { skillTotalWith } = await import("./combat/mech1-rolls.mjs");
      const { group, specialty } = payload;
      const total = skillTotalWith(executorActor, { group, specialty: specialty || "" });
      if (total == null) return ui.notifications?.warn(`${executorActor.name}: ${label} нельзя использовать неизученным — тест не проводится.`);
      return sheet._rollSkill(label, total, GROUP_SKILLS_DEF[group]?.char ?? charKey ?? "int", { group, specialty },
        { effectTargetActor, presetModifier: Number(presetModifier) || 0 });
    }
    if (warnSkillBlockedUntrained(executorActor, skillKey)) return;
    const def = SKILLS_DEF[skillKey];
    const total = executorActor.system.skills?.[skillKey]?.total ?? -20;
    return sheet._rollSkill(label, total, def?.char ?? charKey ?? "ag", { skill: skillKey },
      { effectTargetActor, presetModifier: Number(presetModifier) || 0 });
  });

  // Ответ соперника во встречном тесте (wdbc-j814) — не «тест за другого»,
  // а собственный тест исполнителя: effectTargetActor намеренно не передаём.
  // opposedRequest несёт готовую сторону инициатора — сравнение и публичную
  // карточку победителя считает и публикует actor-sheet.mjs сразу после
  // этого броска (_maybePostOpposedComparison), без обратной связи инициатору.
  registerDelegatedTestOpener("opposedResponse", (executorActor, effectTargetActor, payload) => {
    const sheet = executorActor.sheet;
    const { testKind, skillKey, charKey, initiatorLabel, initiatorName, initiatorSide, safe, hideCharSelect,
             requesterActorUuid } = payload;
    // Personal Adaptation/Персональная Адаптация (Тзинч, wdbc-1rno):
    // ответчику нужен uuid ИНИЦИАТОРА (кто именно её встречный оппонент),
    // а не только имя/сторону — requesterActorUuid уже несёт общий конверт
    // rules/delegate-test.mjs, здесь только прокинут дальше в opposedRequest.
    const opts = { opposedRequest: { initiatorName, initiatorUuid: requesterActorUuid, initiatorLabel, initiatorSide, safe } };
    if (testKind === "characteristic") {
      if (typeof sheet?._rollCharacteristic !== "function") {
        return ui.notifications?.warn(`У актора «${executorActor.name}» нет обычного листа персонажа — встречный тест так не открыть.`);
      }
      const total = executorActor.system.characteristics?.[charKey]?.total ?? 0;
      return sheet._rollCharacteristic(CHARACTERISTICS[charKey]?.label ?? charKey, CHARACTERISTICS[charKey]?.abbr ?? charKey, total, charKey, !!hideCharSelect, opts);
    }
    if (typeof sheet?._rollSkill !== "function") {
      return ui.notifications?.warn(`У актора «${executorActor.name}» нет обычного листа персонажа — встречный тест так не открыть.`);
    }
    if (warnSkillBlockedUntrained(executorActor, skillKey)) return;
    const def = SKILLS_DEF[skillKey];
    return sheet._rollSkill(def?.label ?? skillKey, skillTotal(executorActor, skillKey), def?.char ?? charKey ?? "ag", { skill: skillKey }, opts);
  });

  // ── Обработчики кнопок в чате ────────────────────────────────────────────
  Hooks.on("renderChatMessageHTML", (message, html, data) => {

    // Правки урона попаданий (Кубик → Успехи, Искры) лежат во флаге сообщения, а не только в DOM нажавшего
    // клиента: накладываем их ДО привязки обработчиков, чтобы следующая правка считала от исправленного числа
    // и ГМ, применяющий урон со своей карточки, видел то же число (combat/damage-override.mjs).
    applyDamageOverrides(html, message?.flags?.["warhammer-dbc"]?.[DMG_OVERRIDES_FLAG]);
    // Смещение гранаты после Гренадера — тоже из флага сообщения (иначе отметка «раз на карточку» перерисует старое).
    applyScatterOverride(html, message?.flags?.["warhammer-dbc"]?.[SCATTER_FLAG]);

    // Огонь Души (module/combat/soulfire.mjs) — кнопка силы рядом с каждой
    // кнопкой урона E(Fl), если атакующий — свой псайкер с этой силой.
    injectSoulfireButtons(html);
    // Оккультный Клинок (Кенетаи, combat/kenetai.mjs) — кнопка на рукопашном попадании Психосиловым оружием.
    injectOccultBladeButtons(html, message);
    // Питати: Пуля Искатель (разворот после Избегания) и Выдержанный Взрыв — кнопки карточки рунного выстрела.
    injectPitatiButtons(html, message);
    // Секуторий (Гладиатор): «Прижать щитом» на карточке Парирования.
    bindSecutorPinButtons(html);

    // Состояние, наложенное Ритуалом (module/apps/ritual-cast.mjs) — пилюля
    // в карточке успешного проведения; ГМ тащит её на лист актора, которому
    // она принадлежит (module/sheets/actor-sheet.mjs, _onDrop).
    html.querySelectorAll(".wh-cond-drag").forEach(pill => {
      pill.addEventListener("dragstart", ev => {
        ev.dataTransfer.setData("text/plain", pill.dataset.payload);
        ev.dataTransfer.effectAllowed = "copy";
      });
    });

    // Компиляция Славословия (макет UI 27.12): «✓ Скомпилировано — отметить» в карточке
    // «Компиляция Славословия» — тот же путь, что «⚙ Компилировать» на вкладке ТЕХ.
    html.querySelectorAll(".tech-compile-card-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const { actorUuid, itemId } = ev.currentTarget.dataset;
        const actor = await fromUuid(actorUuid);
        const item = actor?.items?.get(itemId);
        if (!item) return ui.notifications?.warn("Техночудо не найдено — возможно, удалено.");
        if (!actor.isOwner) return ui.notifications?.warn("Отметить компиляцию может только владелец персонажа.");
        if (item.system?.compiled) return ui.notifications?.info(`«${item.name}» уже скомпилировано.`);
        const { compileSlavoslovie } = await import("./sheets/tabs/tech.mjs");
        await compileSlavoslovie(actor, item);
      });
    });

    // Делегированный тест (wdbc-uez7) — карточка запроса, отправленная
    // requestDelegatedTest (module/rules/delegate-test.mjs): кнопка несёт
    // весь payload в data-payload, никакого поиска по actorId не нужно.
    html.querySelectorAll(".delegated-test-open").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        let payload;
        try { payload = JSON.parse(ev.currentTarget.dataset.payload || "{}"); }
        catch { return ui.notifications?.warn("Испорченная карточка запроса теста."); }
        await openDelegatedTest(payload);
      });
    });

    // Тест Сопротивления цели манифестированной психосилы (wdbc-5vf4) —
    // кнопка карточки манифестации (module/sheets/tabs/psychic.mjs::
    // executePsychotest), не общий делегатор showDelegateTestPicker: тут
    // ИСПОЛНИТЕЛЬ теста заранее известен и совпадает с целью эффекта (цель
    // защищается своим же тестом), выбирать «кто бросает» (pickDelegateActor)
    // незачем — тот же двухветочный приём (владелец есть → шёпот с кнопкой,
    // NPC без владельца → открыть сразу), что и внутри showDelegateTestPicker.
    html.querySelectorAll(".psy-resist-request-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const d = ev.currentTarget.dataset;
        const targetActor = d.targetUuid ? await fromUuid(d.targetUuid).catch(() => null) : null;
        if (!targetActor) return ui.notifications?.warn("Цель психосилы не найдена (токен снят/удалён с этого момента?).");
        // Фатализм/Fatalism (wdbc-1rno, Дар Нургла) — «игнорируют эффекты»,
        // не «получают бонус на сопротивление»: если цель в ауре носителя и
        // дисциплина силы защищена (rules/fatalism.mjs), тест Сопротивления
        // не открывается вовсе, сила фиксируется как провалившаяся сразу.
        const targetToken = d.targetTokenUuid ? await fromUuid(d.targetTokenUuid).catch(() => null) : null;
        // Пустота Парии (rules/null-zones.mjs): цель в ауре — сила (кроме
        // Непрямой, data-psy-indirect от isIndirectPower) развеивается,
        // Сопротивляться нечему.
        if (inPariahVoid(targetActor) && d.psyIndirect !== "1") {
          await postTestCard(targetActor, `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Пустота Парии — ${esc(targetActor.name)}</div>
            <div class="roll-threshold">Цель в ауре Парии: психосила развеивается, тест Сопротивления не нужен.</div>
            </div>`,
            { sound: false });
          return;
        }
        if (targetToken && fatalismBlocksPower(targetToken, d.discipline)) {
          await postTestCard(targetActor, `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Фатализм — ${esc(targetActor.name)}</div>
            <div class="roll-threshold">В ауре Фатализма (Дар Нургла): эффекты психосилы Прорицания игнорируются, тест Сопротивления не нужен.</div>
            </div>`,
            { sound: false });
          return;
        }
        // Ever-Youthful/Вечно Юный (wdbc-1rno, Дар Слаанеш) — та же схема,
        // что Фатализм выше, но иммунитет ЛИЧНЫЙ (без ауры): гасит негативные
        // эффекты Биомантии на самом носителе, тест Сопротивления не нужен.
        if (everYouthfulBlocksPower(targetActor, d.discipline)) {
          await postTestCard(targetActor, `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Вечно Юный — ${esc(targetActor.name)}</div>
            <div class="roll-threshold">Иммунитет к негативным эффектам Биомантии (Дар Слаанеш): тест Сопротивления не нужен.</div>
            </div>`,
            { sound: false });
          return;
        }
        // Чуждое Сознание (Медуза): психосилы Телепатии на неё не действуют вовсе.
        if (hasAlienConsciousness(targetActor) && String(d.discipline || "").toLowerCase() === "telepathy") {
          await postTestCard(targetActor, `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Чуждое Сознание — ${esc(targetActor.name)}</div>
            <div class="roll-threshold">Медуза игнорирует психосилы Телепатии: эффект и урон не действуют, тест Сопротивления не нужен.</div>
            </div>`, { sound: false });
          return;
        }
        // Защита Пакта (Вампир/Когитор/Ревенант/Мейстер): телепатия «читает» ложь демона.
        const pactNote = pactProtectionNote(targetActor, d.discipline);
        if (pactNote) await postTestCard(targetActor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#c98bff")}Защита Пакта — ${esc(targetActor.name)}</div><div class="roll-threshold">${esc(pactNote)}</div></div>`, { sound: false });
        // Чуждые Силы (Медуза-заклинатель): «Извне» противника не учитывается.
        const alienCaster = d.casterUuid ? await fromUuid(d.casterUuid).catch(() => null) : null;
        // Не От Мира Сего (From Beyond): иммунитет к силам на разум (Телепатия:
        // Мезмеризм/Иллюзионизм), «если сам не пожелает» — спрашиваем, пустить ли.
        if (!hasAlienConsciousness(alienCaster) && mindImmunityBlocksPower(targetActor, d.discipline, d.subtype)) {
          const allow = await foundry.applications.api.DialogV2.confirm({
            window: { title: `Не От Мира Сего — ${targetActor.name}` },
            content: `<p>${esc(d.label || "Психосила")} влияет на разум. Иммунитет гасит её. Пожелает ли ${esc(targetActor.name)}, чтобы сила подействовала?</p>`,
            yes: { label: "Пустить силу" }, no: { label: "Игнорировать (иммунитет)" }, rejectClose: false
          });
          if (!allow) {
            await postTestCard(targetActor, `<div class="wh-roll-result">
              <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Не От Мира Сего — ${esc(targetActor.name)}</div>
              <div class="roll-threshold">Иммунитет к психосилам на разум: эффекты игнорируются, тест Сопротивления не нужен.</div>
              </div>`, { sound: false });
            return;
          }
        }
        // Колдовство Чумы: иммунный к болезням выигрывает встречный тест T автоматически.
        const plague = d.discipline === "nurgle" && d.charKey === "t";
        if (plague && (await import("./rules/disease-infection.mjs")).infectionBlockedBy(targetActor, (await import("./apps/effects.mjs")).isItemActive)) {
          await postTestCard(targetActor, `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#9fd13f")}Колдовство Чумы — ${esc(targetActor.name)}</div>
            <div class="roll-threshold">Иммунитет к болезням: встречный тест T выигран автоматически.</div>
            </div>`, { sound: false });
          return;
        }
        // Божественная Защита (wdbc-nzzgn): раз в Раунд d10, на 10 эффект игнорируется.
        const gateCaster = d.casterUuid ? await fromUuid(d.casterUuid).catch(() => null) : null;
        if (await tryShieldOfContempt(targetActor, gateCaster, { indirect: d.psyIndirect === "1" })) return;
        if (await tryDivineProtection(targetActor, d.label || "Эффект психосилы")) return;
        await postWarpOffers(targetActor, d.label || "Эффект психосилы");
        const requesterActor = d.casterUuid ? await fromUuid(d.casterUuid).catch(() => null) : null;
        // onFailItemUuid (wdbc-tqfj) — ТОЛЬКО psychic.mjs ставит это поле, у
        // остальных genericTest-запросов (showDelegateTestPicker, кнопка
        // «Делегировать» в обычном диалоге броска) его нет и не будет:
        // actor-sheet.mjs::_runTest безопасно не делает ничего лишнего без
        // него (см. module/rules/on-target-fail.mjs).
        const extra = {
          testKind: "characteristic", charKey: d.charKey, label: d.label,
          hideCharSelect: true, presetModifier: Number(d.mod) || 0,
          onFailItemUuid: d.itemUuid || "", plague,
          // Тег «тест против психической угрозы» (rules/resolve-test.mjs, scope
          // "psychicthreat") — Сопротивление (Psychic Powers) даёт на него +10.
          psychicThreat: true,
          // Кастер и Непрямая сила — для Неповиновения (rules/hatred.mjs):
          // «Ненавистный» ли кастер и не «непрямая» ли сила.
          casterUuid: d.casterUuid || "",
          psychicIndirect: d.psyIndirect === "1",
          // Встречный тест (книга стр. 25/289, core-5 п.1): Успехи и Порог псайкера
          // с карточки (rules/psy-resist.mjs); старая карточка без них — тест одиночный.
          opposedSide: psyResistSide(d),
          casterName: requesterActor?.name || "",
          // Волнолом (руническая вязь, core-9) решает цель — у её владельца, в открытии теста ниже.
          discipline: d.discipline || ""
        };
        if (activeOwnerOf(targetActor)) {
          await requestDelegatedTest({
            requesterActor, executorActor: targetActor, effectTargetActor: targetActor,
            kind: "genericTest", label: d.label, buttonLabel: "Открыть тест Сопротивления", extra
          });
        } else {
          await openDelegatedTestDirect("genericTest", targetActor, targetActor, extra);
        }
      });
    });

    // Вихрь Рока (wdbc-ufns, module/regions/vortex-zone.mjs) — размещение
    // персистентной зоны после успешной манифестации.
    html.querySelectorAll(".wh-vortex-place-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const xValue = parseInt(ds.xValue || "1") || 1;
        if (!game.combat) return ui.notifications.warn("⚠️ Вихрь Рока отсчитывает Ходы боя — начните бой.");
        const px = pxPerMeter();
        const shape = blastCircleShape(xValue, px);
        const region = await placeVortexZone(shape, xValue, ds.ownerUuid || "", ds.itemUuid || "", ds.itemName || "Вихрь Рока");
        if (!region) return; // ГМ отменил размещение (ПКМ)
      });
    });

    // Вихревая граната и Нанитовый Репликатор (regions/linger-zone.mjs, пачка 2 сверки core).
    html.querySelectorAll(".wh-vortex-doom-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await applyVortexDoom(ev.currentTarget.dataset.actorUuid || "");
      });
    });
    html.querySelectorAll(".wh-nanite-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await naniteButton({ ...ev.currentTarget.dataset });
      });
    });

    // Вихрь Рока — Реакция другого псайкера, пытающегося перехватить контроль.
    // Кнопки Талантов Пси-Стойкости (module/combat/warp-guard.mjs::postWarpOffers).
    html.querySelectorAll(".wh-warp-offer-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const actor = await fromUuid(ds.actorUuid).catch(() => null);
        if (!actor) return ui.notifications?.warn("Актор не найден (удалён?).");
        if (!actor.isOwner && !game.user?.isGM) return ui.notifications?.warn(`⚠️ Нет прав на «${actor.name}».`);
        await runWarpOffer(ds.action, actor);
      });
    });

    html.querySelectorAll(".wh-vortex-react-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        let payload;
        try { payload = JSON.parse(ds.payload || "{}"); }
        catch { return ui.notifications?.warn("Испорченная карточка Реакции."); }
        const actor = await fromUuid(ds.actorUuid).catch(() => null);
        if (!actor) return ui.notifications?.warn("Актор не найден (удалён?).");
        if (!actor.isOwner) return ui.notifications?.warn(`⚠️ Нет прав на «${actor.name}».`);
        await reactToVortex(actor, payload);
      });
    });

    // Вихрь Рока — победитель тратит Успех на ±1 Х или сдвиг зоны.
    html.querySelectorAll(".wh-vortex-spend-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        let payload;
        try { payload = JSON.parse(ds.payload || "{}"); }
        catch { return ui.notifications?.warn("Испорченная карточка траты Успехов."); }
        await spendVortexSuccess(payload, ds.action);
      });
    });

    // Уклонение
    html.querySelectorAll(".wh-dodge-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        // Императив Избегания/Крепости (wdbc-hdxj): декларация «планирую
        // Отскочить в укрытие?» — чекбокс рядом с кнопкой (attack-
        // card.mjs::defenseSection, рендерится только при активном
        // Императиве). Отмечен → берём recoil-специфичный знак ЗАРАНЕЕ, до
        // броска; не отмечен — обычный dodgeMod, как раньше.
        // ВЕСЬ dataset читается ДО первого await и только отсюда: браузер
        // обнуляет ev.currentTarget, как только обработчик отдаёт ход, и любое
        // обращение к нему ПОСЛЕ await падает с «Cannot read properties of
        // null». Кнопка при этом молчит: исключение уходит в необработанный
        // промис, на экране не появляется ничего — ни карточки, ни ошибки.
        // Именно так Уклонение и Парирование не работали вовсе (найдено живой
        // проверкой 06.09.2026).
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const recoilCheckbox = el.closest(".roll-defense-section")?.querySelector(".wh-recoil-plan-checkbox");
        const planningRecoil = recoilCheckbox?.checked === true;
        const extraMod = parseInt((planningRecoil ? ds.extraModRecoil : ds.extraMod) || "0");
        const hitsCount = parseInt(ds.hitsCount || "1");
        const attackerUuid = ds.attackerUuid || "";
        const itemUuid = ds.itemUuid || "";
        const burst = ds.burst === "1";
        const attackerIsHorde = ds.attackerIsHorde === "1";
        const attackId = ds.attackId || "";
        if (!await confirmHordeDefense(actor, "Уклонение")) return;
        if (!await confirmHordeHitEvasion(actor, ds.hordeHit === "1", "Уклонение")) return;
        // Верхом Уклонение устроено иначе: за скакуна оно комбинируется с
        // Навыком управления, за себя — идёт с −10 (стр. 478). Кнопка в
        // карточке одна, а знает о седле только сама цель, поэтому развилка
        // здесь: карточка на момент броска ещё не знает, в кого попадут.
        if (actor.system?.mount?.uuid) {
          const handled = await showMountedDodgeDialog(actor, extraMod, hitsCount, attackerUuid, attackId, parseInt(ds.evadeCost || "1"));
          if (handled !== null) return;
        }
        await _performDodge(actor, { extraMod, forcedReroll: ds.forceReroll || "", hitsCount, attackerUuid, isMelee: ds.melee === "1", burst, attackerIsHorde, attackId, itemUuid, grappleAttack: ds.grapple === "1", evadeCost: parseInt(ds.evadeCost || "1"), attackMessageId: message.id });
      });
    });

    // Отскок (стр. 12, wdbc-9wvm): кнопка приклеена к карточке успешного
    // Уклонения от стрелковой атаки (defense.mjs::_performDodge) — актор
    // берётся по uuid из data-actor-uuid (тот же приём, что у контратаки:
    // отскакивает тот, кто уклонился, а не выбранный сейчас токен).
    html.querySelectorAll(".wh-recoil-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actorUuid = ev.currentTarget.dataset.actorUuid
          || ev.currentTarget.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = actorUuid ? (await fromUuid(actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Уклонившийся персонаж карточки не найден.");
        const choice = await showRecoilDialog(actor);
        if (!choice) return;
        await performRecoil(actor, choice);
      });
    });

    // Снаряд летит дальше (стр. 12, wdbc-x1nz.2.39): та же кнопка на карточке
    // успешного дистанционного Уклонения, что и Отскок выше — оружия достаточно
    // резолвить по itemUuid, актор-стрелок карточке не нужен (вторую цель
    // выбирает ГМ на карточке применения урона).
    // «Ты рождён для войны» (wdbc-o28t): переспросить выбор вместо снятой
    // «+3 Стойкости» — патч предмета, диалог задаёт штатный applyItemMechanics.
    html.querySelectorAll(".wh-bfw-repick-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const b = ev.currentTarget;
        b.disabled = true;
        await repickBornForWar(b.dataset.itemUuid);
      });
    });

    html.querySelectorAll(".wh-overpenetration-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const itemUuid = ev.currentTarget.dataset.itemUuid;
        const item = itemUuid ? (await fromUuid(itemUuid).catch(() => null)) : null;
        await rollOverpenetration(item);
      });
    });

    // Тест на отмену попадания Распыления (wdbc-p06s, свойство Spray, стр.
    // 166-170) — по образцу wh-dodge-btn: актор берётся с выбранного на
    // сцене токена защищающегося, а не из карточки (шаблон может отметить
    // несколько токенов, кнопка одна на всех — жмётся по разу за токен).
    // Связывающее: «вырваться» (тест в свой Ход) и «перерезать путы» (союзник).
    // «Хвосты» психосил (combat/psy-tails.mjs).
    html.querySelectorAll(".wh-psy-tail-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const d = { ...ev.currentTarget.dataset };
        const { resolvePsyTailButton } = await import("./combat/psy-tails.mjs");
        await resolvePsyTailButton(d, message);
      });
    });
    html.querySelectorAll(".wh-snare-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const d = { ...ev.currentTarget.dataset };
        const actor = await fromUuid(d.actorUuid).catch(() => null);
        if (!actor) return ui.notifications.warn("⚠️ Связанный персонаж не найден.");
        if (!game.user.isGM && !actor.isOwner && d.kind === "escape") return ui.notifications.warn(`⚠️ Нет прав на «${actor.name}».`);
        await resolveSnareButton(actor, { kind: d.kind, char: d.char, rating: d.rating });
      });
    });

    html.querySelectorAll(".wh-spray-cancel-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const doubled = ev.currentTarget.dataset.doubled === "1";
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        // Sprayer / Распылитель (3-8318): штраф −20 зависит от стрелка, не от цели.
        const attackerUuid = ev.currentTarget.dataset.attackerUuid;
        const attacker = attackerUuid ? (await fromUuid(attackerUuid).catch(() => null)) : null;
        await _performSprayCancel(actor, { attacker, doubled });
      });
    });

    // Дестабилизация формы демона (wdbc-1rno) — кнопка на карточке, видной
    // только ГМу (module/combat/demon-destabilize.mjs::processDestabilizeTick),
    // подтверждение перед необратимым удалением актора.
    html.querySelectorAll(".wh-destabilize-delete-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        if (!game.user.isGM) return;
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Актор уже удалён или не найден."); return; }
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Изгнать демона в Варп" },
          content: `<p>Удалить актора <b>${esc(actor.name)}</b>? Действие необратимо.</p>`,
          yes: { label: "Удалить" }, no: { label: "Отмена" }
        });
        if (ok) await actor.delete();
      });
    });

    // Провал → Очко Бесчестия → Успех на 1 Успех (Змеиный Язык Отступника и
    // т.п., module/apps/infamy-fail-success.mjs). Актор — по uuid карточки:
    // тратит тот, кто провалил тест, а не тот, чей токен выбран. Раз на
    // карточку — combat/card-once.mjs (wdbc-6rjtc.3).
    html.querySelectorAll(".wh-infamy-fail-success-btn").forEach(btn => {
      if (cardOnceUsed(message, "infamyFailSuccessUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Персонаж не найден."); return; }
        if (!actor.isOwner) { ui.notifications?.warn("Тратить Очко Бесчестия может только владелец персонажа."); return; }
        const done = await spendInfamyForFailSuccess(actor, el.dataset.capability || "",
          { testLabel: el.dataset.testLabel || "", message });
        if (done) el.disabled = true;
      });
    });

    // То же за 1 очко пула ресурса архетипа (Очки Вдохновения Когитора,
    // apps/infamy-fail-success.mjs::spendResourceForFailSuccess). Замок карточки общий.
    html.querySelectorAll(".wh-resource-fail-success-btn").forEach(btn => {
      if (cardOnceUsed(message, "infamyFailSuccessUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Персонаж не найден."); return; }
        if (!actor.isOwner) { ui.notifications?.warn("Тратить очки пула может только владелец персонажа."); return; }
        const done = await spendResourceForFailSuccess(actor, el.dataset.pool || "",
          { testLabel: el.dataset.testLabel || "", message });
        if (done) el.disabled = true;
        // Провал теста T Регенерации заменён Успехом (Культивация Мейстера) — Раны лечатся как при успехе.
        if (done && el.dataset.regeneration === "1") await regenerationReplacedSuccess(actor);
      });
    });

    // За Гранью Человека (стр. 62, combat/beyond-human.mjs): карточка переброса
    // за Очко несёт данные в флагах (тест — свои, атака — в опциях атаки);
    // кнопка «оставить первый результат» дорисовывается здесь и тоже раз на
    // карточку. Данные кладутся только если у бросающего есть Талант на эту
    // Характеристику, поэтому у остальных карточек кнопки нет.
    {
      const bhData = beyondHumanDataOf(message);
      const card = html.querySelector(".wh-roll-result");
      if (bhData && card && !card.querySelector(".wh-beyond-human-keep-btn")) {
        card.insertAdjacentHTML("beforeend", keepFirstButtonHtml(bhData, { used: cardOnceUsed(message, "beyondHumanKept") }));
      }
      html.querySelectorAll(".wh-beyond-human-keep-btn").forEach(btn => {
        btn.addEventListener("click", async ev => {
          ev.preventDefault();
          const el = ev.currentTarget;
          if (await keepFirstResult(message)) el.disabled = true;
        });
      });
    }

    // Возвышенная Икона Тзинча (М2А): кнопка карточки начала боя — окно выбора носителя пламени.
    html.querySelectorAll(".wh-flame-pick-btn").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const doc = await fromUuid(ev.currentTarget.dataset.actorUuid).catch(() => null);
      const { pickTzeentchFlameBearer } = await import("./combat/exalted-icon.mjs");
      const err = await pickTzeentchFlameBearer(doc?.actor ?? doc);
      if (typeof err === "string") ui.notifications.warn(err);
    }));

    // Тест проклятья перед расстройством (М3В): одна попытка с карточки.
    html.querySelectorAll(".wh-curse-test-btn").forEach(b => {
      if (cardOnceUsed(message, "curseTestUsed")) b.disabled = true;
      b.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return;
        const { rollCurseTest } = await import("./combat/curse-test.mjs");
        if (await runCardOnce(message, "curseTestUsed", () => rollCurseTest(actor), "Тест проклятья с этой карточки уже брошен.")) el.disabled = true;
      });
    });

    // Заразное проклятье Вульфена (М3В): ГМ отмечает Волков, +1 Порчи.
    html.querySelectorAll(".wh-wulfen-infect-btn").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const el = ev.currentTarget;
      el.disabled = true;
      const { applyWulfenContagion } = await import("./combat/wulfen.mjs");
      await applyWulfenContagion(message, html);
    }));

    // Проклятье Земли (М3В): ГМ применяет Порчу или снимает месяцы («был дома / в Стазисе»).
    html.querySelectorAll(".wh-earth-apply, .wh-earth-skip").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const el = ev.currentTarget;
      el.disabled = true;
      const { resolveEarthCurseCard } = await import("./combat/earth-curse.mjs");
      await resolveEarthCurseCard(message, el);
    }));

    // Кадило (М6А): попадание газом из Химии — кнопка применяет яд к цели или к самому атакующему.
    html.querySelectorAll(".wh-censer-gas-btn").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const el = ev.currentTarget;
      const { applyCenserGas } = await import("./combat/censer.mjs");
      el.disabled = true;
      await applyCenserGas(el.dataset.modUuid, el.dataset.recipientUuid);
    }));

    // «Откатить урон (ГМ)» (combat/damage-undo.mjs, Sahara 596-r13): закрытая
    // карточка ГМу после аннулированной За Гранью Человека атаки.
    html.querySelectorAll(".wh-damage-undo-btn").forEach(btn => {
      btn.disabled = btn.disabled || cardOnceUsed(message, "damageUndone");
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { rollbackDamageFrom } = await import("./combat/damage-undo.mjs");
        if (await rollbackDamageFrom(el.dataset.sourceId, message)) el.disabled = true;
      });
    });

    // Знания Веков (wdbc-1rno.23, apps/knowledge-of-ages.mjs): 1d10 после
    // траты Очка на «Усиление»/«Успех»/«Переброс» добытого Навыка. Актор — по
    // uuid карточки (чьё Очко потрачено). Раз на карточку.
    // Перехват Миньона ГМом при провале Лояльности в бою (combat/minion-gm-control.mjs):
    // кнопка на карточке, если бросал игрок, — права меняет только ГМ.
    html.querySelectorAll(".wh-loyalty-seize-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user.isGM) { ui.notifications?.warn("Забрать Миньона под контроль может только МИ."); return; }
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Миньон не найден."); return; }
        const { seizeMinion } = await import("./combat/minion-gm-control.mjs");
        if (await seizeMinion(actor)) {
          el.disabled = true;
          ui.notifications?.info(`${actor.name}: под контролем МИ до конца боя.`);
        }
      });
    });

    html.querySelectorAll(".wh-knowledge-of-ages-btn").forEach(btn => {
      if (cardOnceUsed(message, "knowledgeOfAgesRolled")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Персонаж не найден."); return; }
        if (!actor.isOwner) { ui.notifications?.warn("Бросать за Знания Веков может только владелец персонажа."); return; }
        const done = await rollKnowledgeOfAges(actor, { message, temp: el.dataset.temp === "1",
          tempSource: el.dataset.tempSource || "", tempRestriction: el.dataset.tempRestriction || "" });
        if (done) el.disabled = true;
      });
    });

    // Вырубание (Takedown, combat/takedown.mjs): «сбить с ног» с карточки урона
    // после успешного Оглушения. Раз на карточку; носитель «Ещё Не Всё» заодно
    // ставит цели метку запрета Вскочить.
    html.querySelectorAll(".wh-takedown-btn").forEach(btn => {
      if (cardOnceUsed(message, TAKEDOWN_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const done = await takedownKnockdown(message, el.dataset.attackerUuid, el.dataset.targetUuid);
        if (done) el.disabled = true;
      });
    });

    // Разрубить (Талант «Рукопашных», combat/cleave.mjs): свободная базовая атака −10 тем же оружием
    // по ДРУГОМУ персонажу рядом с выведенной из строя целью. Раз на карточку (отметка — «Бросок!» окна,
    // payOnRoll; закрытое окно её не съедает); старые цели сбрасываются — игрок выцеливает соседа сам. cleave:true в опциях
    // атаки (→ data-cleave-child карточки урона) не даёт новой атаке породить ещё одну.
    html.querySelectorAll(".wh-cleave-btn").forEach(btn => {
      if (cardOnceUsed(message, CLEAVE_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Разрубить проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, CLEAVE_CARD_FLAG)) return ui.notifications.warn("Разрубить с этой карточки уже использовано.");
        game.user.targets.forEach(t => t.setTarget(false, { user: game.user, releaseOthers: false }));
        await attacker.sheet._showAttackDialog?.(weapon, { modifier: CLEAVE_PENALTY, forceBase: "standard", cleave: true,
          cleaveOrigin: el.dataset.originToken || "",
          payOnRoll: { label: "Разрубить", cardId: message.id, cardKey: CLEAVE_CARD_FLAG } });
      });
    });

    // Психический Вампир (Талант Псайканы, combat/psychic-vampire.mjs): с карточки урона, когда психическая атака
    // вывела цель из строя. Раз на карточку; отметка ставится в момент броска.
    html.querySelectorAll(".wh-vampire-btn").forEach(btn => {
      if (cardOnceUsed(message, VAMPIRE_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (await handleVampireClick(message, el)) el.disabled = true;
      });
    });

    // Сцепление Клинков (Талант «Рукопашных», combat/blade-binding.mjs): с карточки успешного Парирования —
    // встречный тест S+0 vs S+0, бросает АТАКОВАВШИЙ. Раз на карточку; отметка — в момент броска.
    html.querySelectorAll(".wh-blade-binding-btn").forEach(btn => {
      if (cardOnceUsed(message, BLADE_BINDING_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const defender = await fromUuid(el.dataset.defenderUuid || "").catch(() => null);
        const binderWeapon = await fromUuid(el.dataset.attackerWeaponUuid || "").catch(() => null);
        if (!attacker || !defender || !binderWeapon) return ui.notifications.warn("⚠️ Атакующий, парировавший или оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Сцепление проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, BLADE_BINDING_CARD_FLAG)) return ui.notifications.warn("Сцепление с этой карточки уже использовано.");
        await startBladeBinding(attacker, defender, {
          binderWeapon, parryWeaponId: el.dataset.parryWeaponId || "",
          pay: () => runCardOnce(message, BLADE_BINDING_CARD_FLAG, async () => true, "Сцепление с этой карточки уже использовано.")
        });
      });
    });

    // Жнец (Талант «Рукопашных», combat/reaper-chain.mjs): с карточки урона — к следующей цели Натиска. Замер по
    // токенам сцены (Полудвижение от начальной цели, дистанция Натиска), отметка карточки — только после
    // успешного замера; окно атаки с Базой «Натиск» без новых ОД, атака идёт в лимит Атак.
    html.querySelectorAll(".wh-reaper-btn").forEach(btn => {
      if (cardOnceUsed(message, REAPER_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Жнеца проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, REAPER_CARD_FLAG)) return ui.notifications.warn("Жнец с этой карточки уже использован.");
        const opened = await startReaperFollow(attacker, weapon, {
          killedTokenUuid: el.dataset.killedTokenUuid || "",
          combatId: el.dataset.combatId || "", round: Number(el.dataset.round) || 0,
          claim: () => runCardOnce(message, REAPER_CARD_FLAG, async () => true, "Жнец с этой карточки уже использован.")
        });
        if (opened) el.disabled = true;
      });
    });

    // Трофей (Мастер Казней, combat/trophy-kill.mjs): кнопка на карточке убийства. Решает ГМ — достойна ли цель
    // (офицер/чемпион/чудовище); сумму (+1, Трофеи Триумфа 2/3/4 по Inf) и зажим по P.b считает система.
    // Пишет ГМ прямо в убийцу (права есть, релей не нужен); раз на карточку — отметка только при засчитанном.
    html.querySelectorAll(".wh-trophy-btn").forEach(btn => {
      if (cardOnceUsed(message, TROPHY_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user.isGM) return ui.notifications.warn("⚠️ Трофей засчитывает МИ — достойна ли цель, решает он.");
        const killer = await fromUuid(el.dataset.killerUuid || "").catch(() => null);
        if (!killer) return ui.notifications.warn("⚠️ Убийца не найден.");
        let outcome = null;
        await runCardOnce(message, TROPHY_CARD_FLAG, async () => {
          outcome = await awardTrophy(killer, { inf: Number(el.dataset.victimInf) || 0, victimName: el.dataset.victimName || "" });
          return !!outcome.awarded;
        }, "Трофей с этой карточки уже засчитан.");
        if (outcome?.awarded) {
          el.disabled = true;
          await postTestCard(killer, {
            icon: rollIcon("skull", "#c9a24a"),
            title: `Трофей засчитан — ${esc(killer.name)}`,
            lines: [`<div class="roll-threshold">+${outcome.added} Очков Трофеев (${outcome.after}/${outcome.max}).</div>`]
          }, { sound: false });
        } else if (outcome?.reason === "full") ui.notifications.warn("⚠️ Пул Очков Трофеев уже полон (максимум P.b).");
        else if (outcome?.reason === "noPool") ui.notifications.warn("⚠️ У убийцы нет Очков Трофеев.");
      });
    });

    // Трофеи Приговора (Талант Мастера Казней, combat/trophy-kill.mjs): если убитый — член банды, казнённый по
    // приговору, ГМ возвращает убийце 1 Очко Трофеев. Только ГМ (вина и «не раб» — его суждение); раз на карточку.
    html.querySelectorAll(".wh-trophy-judgement-btn").forEach(btn => {
      if (cardOnceUsed(message, JUDGEMENT_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user.isGM) return ui.notifications.warn("⚠️ Трофеи Приговора возвращает МИ — приговор оценивает он.");
        const killer = await fromUuid(el.dataset.killerUuid || "").catch(() => null);
        if (!killer) return ui.notifications.warn("⚠️ Убийца не найден.");
        let outcome = null;
        await runCardOnce(message, JUDGEMENT_CARD_FLAG, async () => {
          outcome = await restoreJudgementTrophy(killer);
          return !!outcome.restored;
        }, "Приговор с этой карточки уже засчитан.");
        if (outcome?.restored) el.disabled = true;
        else if (outcome?.reason === "full") ui.notifications.warn("⚠️ Пул Очков Трофеев уже полон (максимум P.b).");
      });
    });

    // Казнь (Черта Мастера Казней, combat/execution.mjs): цель жива после атаки двуручным оружием — ещё атака той
    // же Базой и Обычной Атакой, свободное действие. На новой серии ГМ решает «достойна ли цель» (диалог), по Inf
    // цели считается число атак. Отметка карточки и шаг серии — «Бросок!» окна (payOnRoll): закрытое окно ничего не съедает.
    html.querySelectorAll(".wh-execution-btn").forEach(btn => {
      if (cardOnceUsed(message, EXECUTION_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Казнь проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, EXECUTION_CARD_FLAG)) return ui.notifications.warn("Казнь с этой карточки уже использована.");
        await startExecutionFollow(attacker, weapon, {
          targetUuid: el.dataset.targetUuid || "", targetTokenUuid: el.dataset.targetTokenUuid || "",
          baseKey: el.dataset.base || "", messageId: message.id
        });
      });
    });

    // Окончательная Казнь (combat/final-execution.mjs): убийство добычи дарит убийце Страх (2) на 1 Раунд. Обычно Трейт
    // выдаётся сам при констатации смерти; эта кнопка — когда констатировал тот, кто убийцей не владеет (не ГМ):
    // выдаёт ГМ или владелец убийцы, раз на карточку.
    // Замена Крови «Дым» (combat/blood-replacement.mjs): зона Дыма на носителе — раз на карточку.
    html.querySelectorAll(".wh-blood-smoke-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const { placeBloodSmoke } = await import("./combat/blood-replacement.mjs");
        if (!(await placeBloodSmoke(el.dataset.tokenUuid || ""))) el.disabled = false;
      });
    });
    // Замена Крови (597-r6): броски задетых (Алкоголь, Личинки, Кислота) — раз на карточку.
    html.querySelectorAll(".wh-blood-wound-roll-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const { resolveBloodWoundRolls } = await import("./combat/blood-replacement.mjs");
        await resolveBloodWoundRolls(el.dataset.carrierUuid || "", el.dataset.sub, String(el.dataset.victims || "").split(",").filter(Boolean));
      });
    });
    // Замена Крови «Варп»: задетый получил урон взрыва — −5 к тестам против психосил.
    html.querySelectorAll(".wh-blood-warp-hex-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const { markBloodWarpHex } = await import("./combat/blood-replacement.mjs");
        if (!(await markBloodWarpHex(el.dataset.actorUuid || ""))) el.disabled = false;
      });
    });

    html.querySelectorAll(".wh-pm-fear-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await fromUuid(el.dataset.targetUuid || "").then(d => d?.actor ?? d).catch(() => null);
        if (!target) return ui.notifications.warn("⚠️ Цель Страха не найдена.");
        if (!target.isOwner) return ui.notifications.warn("⚠️ Тест Страха бросает владелец цели (или МИ).");
        el.disabled = true;
        await rollAbominableFear(target, el.dataset.fearRating);
      });
    });

    // Повелитель Червей (combat/worm-master.mjs): цена Роя за Ход или рассеивание — раз на карточку.
    html.querySelectorAll(".wh-worm-upkeep-btn").forEach(btn => {
      if (cardOnceUsed(message, "wormUpkeepDone")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Решает владелец Повелителя Червей (или МИ).");
        const done = await runCardOnce(message, "wormUpkeepDone", () => wormUpkeep(actor, el.dataset.mode || ""),
          "Эта карточка поддержания Роя уже решена.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });

    // Монозависимый (combat/monodevotant.mjs, Sahara 582): исход ломки — решает ГМ, раз на карточку.
    html.querySelectorAll(".wh-monodevotant-btn").forEach(btn => {
      if (cardOnceUsed(message, "monodevotantDone")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user?.isGM) return ui.notifications.warn("Исход ломки решает МИ.");
        const actor = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const { resolveMonodevotantWithdrawal } = await import("./combat/monodevotant.mjs");
        const done = await runCardOnce(message, "monodevotantDone", () => resolveMonodevotantWithdrawal(actor, el.dataset.mode || ""),
          "Исход ломки уже решён.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });

    // Регенерация (Трейт Regeneration (X), Голем Рубрики и все с Трейтом): тест T+0 или пропуск действий — раз на карточку.
    html.querySelectorAll(".wh-regen-btn").forEach(btn => {
      if (cardOnceUsed(message, "regenerationDone")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target?.isOwner) return ui.notifications.warn("Регенерацию бросает владелец (или МИ).");
        const auto = el.dataset.auto === "1";
        const done = await runCardOnce(message, "regenerationDone", () => rollRegeneration(target, { auto }).then(() => true),
          "Эта карточка Регенерации уже решена.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });
    // Мученик (Тёмный Апостол): демона по карточке 1–3 Успехов выбирает ГМ.
    html.querySelectorAll(".wh-martyr-gm-btn").forEach(btn => {
      if (cardOnceUsed(message, "martyrDemonPicked")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user.isGM) return ui.notifications.warn("Демона по этой карточке выбирает МИ.");
        const done = await runCardOnce(message, "martyrDemonPicked", () => gmPickMartyrDemon(el.dataset.apostleUuid, el.dataset.faithfulUuid),
          "Демон по этой карточке уже выбран.");
        if (done) el.disabled = true;
      });
    });
    // Смертный Инструмент (Тёмный Апостол): ответ Богов выбирает ГМ — щит, мутация или демоны (один ответ на карточку).
    html.querySelectorAll(".wh-mortal-btn").forEach(btn => {
      if (cardOnceUsed(message, "mortalInstrumentUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (!game.user.isGM) return ui.notifications.warn("Ответ Богов выбирает МИ.");
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const apostle = doc?.actor ?? doc;
        if (!apostle) return ui.notifications.warn("Апостол не найден.");
        const run = async () => {
          if (el.dataset.kind === "shield") { await grantMortalShield(apostle); return true; }
          if (el.dataset.kind === "mutation") return rollMutationFromCard(apostle, message.id);
          return summonMortalDaemon(apostle);
        };
        const done = await runCardOnce(message, "mortalInstrumentUsed", run, "Боги уже ответили по этой карточке.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });
    // Психическое Эхо (Колдун Рубрики): одного Голема усилить на карточке успешной манифестации.
    html.querySelectorAll(".wh-psychic-echo-btn").forEach(btn => {
      if (cardOnceUsed(message, "psychicEchoUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const caster = doc?.actor ?? doc;
        if (!caster?.isOwner) return ui.notifications.warn("Эхо применяет владелец колдуна (или МИ).");
        const done = await runCardOnce(message, "psychicEchoUsed", () => usePsychicEcho(caster),
          "Эхо с этой карточки уже применено.");
        if (done) el.disabled = true;
      });
    });

    html.querySelectorAll(".wh-fe-fear-btn").forEach(btn => {
      if (cardOnceUsed(message, FINAL_EXECUTION_FEAR_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const killer = await fromUuid(el.dataset.killerUuid || "").catch(() => null);
        if (!killer) return ui.notifications.warn("⚠️ Убийца не найден.");
        if (!game.user.isGM && !killer.isOwner) return ui.notifications.warn("⚠️ Страх (2) выдаёт МИ или владелец убийцы.");
        const done = await runCardOnce(message, FINAL_EXECUTION_FEAR_CARD_FLAG, () => grantFinalExecutionFear(killer),
          "Страх (2) с этой карточки уже выдан.");
        if (done) el.disabled = true;
      });
    });

    // Рисовка (Талант «Рукопашных», combat/show-off.mjs): победа на 5+ Успехов — свободная базовая атака по этой
    // цели. Не считается атакой (ни ОД, ни лимита Атак — techniqueOpts.showOffFree); цель берётся на токен сцены,
    // старые цели сбрасываются. Раз на карточку — отметка «Бросок!» окна (payOnRoll).
    html.querySelectorAll(".wh-show-off-attack-btn").forEach(btn => {
      if (cardOnceUsed(message, SHOW_OFF_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        const target = await fromUuid(el.dataset.targetUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Свободную атаку Рисовки проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, SHOW_OFF_CARD_FLAG)) return ui.notifications.warn("Свободная атака с этой карточки уже использована.");
        const token = canvas.tokens?.placeables?.find(t => t.actor?.uuid === target?.uuid);
        game.user.targets.forEach(t => t.setTarget(false, { user: game.user, releaseOthers: false }));
        token?.setTarget(true, { user: game.user, releaseOthers: true });
        await attacker.sheet._showAttackDialog?.(weapon, { forceBase: "standard", showOffFree: true,
          payOnRoll: { label: "Рисовка", cardId: message.id, cardKey: SHOW_OFF_CARD_FLAG } });
      });
    });

    // Упорство (Талант «Рукопашных», combat/tenacity.mjs): повтор единственной одиночной рукопашной атаки Хода,
    // не нанёсшей урона — тем же оружием, с той же Базой и Приёмом, по той же цели (цели не сбрасываются).
    // Свободное действие: tenacityRepeat снимает ОД и Лимит Атак в окне, и не порождает нового повтора.
    // Острие Копья (Талант Герольда, combat/tip-of-spear.mjs): Charm+0 раз на карточку — перебросы соратникам.
    html.querySelectorAll(".wh-tip-of-spear-btn").forEach(btn => {
      if (cardOnceUsed(message, "tipOfSpearUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        await runCardOnce(message, "tipOfSpearUsed", () => resolveTipOfSpearClick(el.dataset.attackerUuid || ""),
          "Острие Копья по этой атаке уже применено.");
        el.disabled = cardOnceUsed(message, "tipOfSpearUsed");
      });
    });

    html.querySelectorAll(".wh-tenacity-btn").forEach(btn => {
      if (cardOnceUsed(message, TENACITY_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Упорство проводит владелец атакующего (или МИ).");
        const state = {
          attacksThisTurn: Number(attacker.getFlag("warhammer-dbc", "attackActionsThisTurn")) || 0,
          damageDealt: !!attacker.getFlag("warhammer-dbc", MELEE_DAMAGE_DEALT_FLAG)
        };
        if (!tenacityAvailable(attacker, state)) {
          return ui.notifications.warn(state.damageDealt
            ? "⚠️ Упорство: рукопашная атака этого Хода уже нанесла урон."
            : "⚠️ Упорство: в этом Ходу была не одна атака.");
        }
        // Попала, а урон по карточке ещё не применён — спросить (решение владельца 26.10.2026); «Отмена» — ничего.
        const proceed = await confirmTenacityRepeat({
          hit: el.dataset.hit === "1",
          damageApplied: attacker.getFlag("warhammer-dbc", MELEE_DAMAGE_APPLIED_FLAG) === message.id
        });
        if (!proceed) return;
        // Пока висел диалог, урон мог пройти (его применил ГМ) — условие перепроверяется после ответа.
        if (!tenacityAvailable(attacker, {
          attacksThisTurn: Number(attacker.getFlag("warhammer-dbc", "attackActionsThisTurn")) || 0,
          damageDealt: !!attacker.getFlag("warhammer-dbc", MELEE_DAMAGE_DEALT_FLAG)
        })) return ui.notifications.warn("⚠️ Упорство: пока вы решали, рукопашная атака нанесла урон — повтор закрыт.");
        if (cardOnceUsed(message, TENACITY_CARD_FLAG)) return ui.notifications.warn("Упорство с этой карточки уже использовано.");
        const base = el.dataset.base || "";
        const technique = el.dataset.technique || "";
        // Отметка карточки — «Бросок!» окна (payOnRoll): закрытое окно повтор не съедает.
        await attacker.sheet._showAttackDialog?.(weapon, {
          tenacityRepeat: true, ...(base ? { forceBase: base } : {}), ...(technique ? { technique } : {}),
          payOnRoll: { label: "Упорство", cardId: message.id, cardKey: TENACITY_CARD_FLAG }
        });
      });
    });

    // Подрезать Сухожилья (Талант «Рукопашных», combat/hamstring.mjs): встречный тест A+0 vs A+0 после
    // Избирательного попадания в Ногу с непоглощённым уроном. Отметки карточки и Раунда ставятся в момент
    // «Бросок!» окна (pay), «Отмена» их не съедает; цель — выцеленный токен окна встречного теста.
    html.querySelectorAll(".wh-hamstring-btn").forEach(btn => {
      if (cardOnceUsed(message, HAMSTRING_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const target = await fromUuid(el.dataset.targetUuid || "").catch(() => null);
        if (!attacker || !target) return ui.notifications.warn("⚠️ Атакующий или цель не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Подрезать Сухожилья проводит владелец атакующего (или МИ).");
        if (!isRoundCapabilityAvailable(attacker, HAMSTRING_ROUND_FLAG)) {
          return ui.notifications.warn("⚠️ Подрезать Сухожилья уже использовано в этом Раунде.");
        }
        await startHamstring(attacker, target, {
          pay: async () => {
            const claimed = await runCardOnce(message, HAMSTRING_CARD_FLAG, async () => true, "Подрезать Сухожилья с этой карточки уже использовано.");
            if (!claimed) return false;
            await markRoundCapabilityUsed(attacker, HAMSTRING_ROUND_FLAG);
            el.disabled = true;
            return true;
          }
        });
      });
    });

    // Яростный Штурм (Талант Берсерка, combat/furious-assault.mjs): с карточки успешной Полной Атаки —
    // ещё одна атака тем же оружием, Базой Полная Атака и Приёмом за свободное действие, ценой Реакции.
    // Реакция и отметка карточки — «Бросок!» окна (payOnRoll, sheets/attack/dialog.mjs): закрытое окно ничего не стоит.
    html.querySelectorAll(".wh-furious-assault-btn").forEach(btn => {
      if (cardOnceUsed(message, FURIOUS_ASSAULT_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const weapon = await fromUuid(el.dataset.weaponUuid || "").catch(() => null);
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Атакующий или его оружие не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Яростный Штурм проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, FURIOUS_ASSAULT_CARD_FLAG)) return ui.notifications.warn("Яростный Штурм с этой карточки уже использован.");
        const technique = el.dataset.technique || "";
        // Цель не сбрасывается: «еще одну атаку» книга ведёт по той же цели (игрок вправе выбрать другую).
        await attacker.sheet._showAttackDialog?.(weapon, {
          forceBase: "fullatk", furiousAssault: true, ...(technique ? { technique } : {}),
          payOnRoll: { label: "Яростный Штурм", cardId: message.id, cardKey: FURIOUS_ASSAULT_CARD_FLAG, reaction: true, furious: true }
        });
      });
    });

    // Тяжёлый Хук (Талант Пугилиста, combat/pugilist-strikes.mjs): кнопка карточки урона — встречный тест S+0 vs S+0,
    // проигравшая цель Ничком. Раз на ИСХОДНУЮ карточку атаки (несколько карточек урона одного удара — одна проверка);
    // отметка ставится в момент броска, «Отмена» диалога её не съедает.
    html.querySelectorAll(".wh-haymaker-btn").forEach(btn => {
      const srcId = btn.dataset.sourceMessageId || "";
      const source = srcId ? game.messages?.get(srcId) : null;
      const onceMsg = source ?? message;
      if (cardOnceUsed(onceMsg, HAYMAKER_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        if (!attacker) return ui.notifications.warn("⚠️ Боксёр карточки не найден.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Тяжёлый Хук проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(onceMsg, HAYMAKER_CARD_FLAG)) return ui.notifications.warn("Тяжёлый Хук с этой атаки уже проведён.");
        const { startHaymaker } = await import("./combat/pugilist-strikes.mjs");
        await startHaymaker(attacker, el.dataset.targetUuid || "", {
          claim: () => runCardOnce(onceMsg, HAYMAKER_CARD_FLAG, async () => true, "Тяжёлый Хук с этой атаки уже проведён.")
        });
      });
    });

    // Направляющий Удар (Талант Пугилиста): свободное Давление после Успеха удара кулаком. Раз на карточку.
    html.querySelectorAll(".wh-goading-btn").forEach(btn => {
      if (cardOnceUsed(message, GOADING_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        if (!actor) return ui.notifications.warn("⚠️ Боксёр карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Давление проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, GOADING_CARD_FLAG)) return ui.notifications.warn("Давление с этой карточки уже проведено.");
        const { startGoadingPress } = await import("./combat/pugilist-strikes.mjs");
        await startGoadingPress(actor, el.dataset.targetUuid || "", {
          claim: () => runCardOnce(message, GOADING_CARD_FLAG, async () => true, "Давление с этой карточки уже проведено.")
        });
      });
    });

    // Удар с Колена (Талант Пугилиста): авто-попадание пинком по захваченному; руки, нога и профиль — startKneeStrike.
    // Торс и голова — один удар на карточку (общая отметка снимается броском окна, payOnRoll).
    html.querySelectorAll(".wh-knee-strike-btn").forEach(btn => {
      if (cardOnceUsed(message, KNEE_STRIKE_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!actor) return ui.notifications.warn("⚠️ Борец карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Удар с Колена проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, KNEE_STRIKE_CARD_FLAG)) return ui.notifications.warn("Удар с Колена с этой карточки уже нанесён.");
        const { startKneeStrike } = await import("./combat/pugilist-strikes.mjs");
        await startKneeStrike(actor, { head: el.dataset.head === "1", messageId: message.id });
      });
    });

    // Один Из Нас Падёт (Талант Берсерка, combat/one-will-go-down.mjs): итог удара с карточки атаки — убил/вывел
    // из строя (1 Усталости) или нет (T.b+W.b и потеря сознания). Раз на карточку; если урон по цели уже применён и
    // вывел её из строя, карточка урона засчитала итог сама (damage.mjs) и кнопка погашена.
    html.querySelectorAll(".wh-owgd-btn").forEach(btn => {
      // Переброшенная карточка заменена новой со своей кнопкой — итог подводится на актуальной (иначе два итога).
      if (cardOnceUsed(message, ONE_WILL_GO_DOWN_CARD_FLAG) || cardOnceUsed(message, "attackRerolled")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const attacker = await fromUuid(ev.currentTarget.dataset.attackerUuid || "").catch(() => null);
        if (!attacker) return ui.notifications.warn("⚠️ Носитель Таланта не найден.");
        if (cardOnceUsed(message, "attackRerolled")) return ui.notifications.warn("Эта атака переброшена — подведите итог на новой карточке.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Итог Таланта подводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, ONE_WILL_GO_DOWN_CARD_FLAG)) return ui.notifications.warn("Итог Один Из Нас Падёт с этой карточки уже подведён.");
        const choice = await foundry.applications.api.DialogV2.wait({
          window: { title: "Один Из Нас Падёт — итог удара" },
          classes: ["warhammer-dbc", "wh-holo"],
          content: `<p style="margin:4px 6px;">Атака убила или вывела врага из строя?</p>`,
          rejectClose: false,
          buttons: [
            { action: "felled", label: "Да — 1 Усталости", default: true, callback: () => "felled" },
            { action: "failed", label: "Нет / промах — T.b+W.b Усталости", callback: () => "failed" }
          ]
        });
        if (!choice) return;
        const { settleOneWillGoDown } = await import("./combat/one-will-go-down.mjs");
        await runCardOnce(message, ONE_WILL_GO_DOWN_CARD_FLAG,
          async () => { await settleOneWillGoDown(attacker, { felled: choice === "felled" }); return true; },
          "Итог Один Из Нас Падёт с этой карточки уже подведён.");
      });
    });

    // Призыв Духов Стада (wdbc-xxb7) — кнопка карточки успешного проведения
    // Ритуала «Summon Herd Spirits» (module/apps/ritual-cast.mjs); сам диалог
    // распределения (module/apps/herd-spirits-summon.mjs) GM-only внутри себя.
    // Разделение Ужасов (combat/horror-split.mjs): спавн меньших Ужасов — раз на карточку.
    html.querySelectorAll(".wh-horror-split-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { requestHorrorSplit } = await import("./combat/horror-split.mjs");
        await runCardOnce(message, "horrorSplitDone", async () => {
          await requestHorrorSplit(el.dataset.actorUuid, parseInt(el.dataset.count) || 2, el.dataset.into);
          return true;
        }, "Этот Ужас уже разделился.");
      });
    });

    // Ритуал Связывания Души (combat/soul-binding.mjs): встречный тест и метка связи — раз на карточку.
    html.querySelectorAll(".wh-soul-binding-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Ритуалист не найден."); return; }
        const { bindSoulsFromCard } = await import("./combat/soul-binding.mjs");
        await runCardOnce(message, "soulBindingRolled", async () => { await bindSoulsFromCard(actor, parseInt(el.dataset.deg) || 1); return true; },
          "Связывание с этой карточки уже проведено.");
      });
    });

    html.querySelectorAll(".wh-herd-spirits-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Ритуалист не найден."); return; }
        const successes = parseInt(el.dataset.successes) || 0;
        await showHerdSpiritsAllocationDialog(actor, successes, { ritualistUuid: actor.uuid });
      });
    });

    // Сжатие (мутация Compression, wdbc-1rno) — реактивная альтернатива
    // Уклонению, не тест: втягивает часть тела в торс, нивелируя ЭТО
    // попадание. Доступность мутации у выбранного актора проверяется внутри
    // _performCompression (combat/defense.mjs), не здесь.
    // Пожиратель Пламени (Странная Неуязвимость, 8): Реакция выбранного токена (combat/flame-eater.mjs).
    html.querySelectorAll(".wh-flame-eater-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // currentTarget после await — null: атрибуты кнопки читаются до первого ожидания.
        const attackId = ev.currentTarget.dataset.attackId || "";
        const actor = requireControlledActor("⚠️ Выберите токен Пожирателя Пламени на сцене!");
        if (!actor) return;
        const { startFlameEating } = await import("./combat/flame-eater.mjs");
        await startFlameEating(actor, attackId);
      });
    });

    html.querySelectorAll(".wh-compress-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const location = ev.currentTarget.dataset.location || "";
        const attackerUuid = ev.currentTarget.dataset.attackerUuid || "";
        const attackId = ev.currentTarget.dataset.attackId || "";
        await _performCompression(actor, location, attackerUuid, attackId);
      });
    });

    // Посох/Крюк, Реакция «Повалить» (core.json, «Типы Рукопашного Оружия») —
    // это Реакция АТАКУЮЩЕГО, поэтому актор резолвится по data-attacker-uuid
    // карточки (тот же приём, что .wh-recoil-btn/.wh-soulburn-btn), а не через
    // requireControlledActor (тот выбирает ЗАЩИЩАЮЩЕГОСЯ). Обычный
    // spendReaction без forDefense/attackId — свой отдельный пул Реакций
    // атакующего, не гейт «одна Реакция на одно чужое Действие».
    html.querySelectorAll(".wh-reaction-knockdown-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const attackerUuid = ev.currentTarget.dataset.attackerUuid || "";
        const actor = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
        if (!actor) return ui.notifications.warn("⚠️ Атакующий персонаж карточки не найден.");
        const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
        if (target && knockdownForbidden(actor, target)) {
          return ui.notifications.warn(`⚠️ Повалить: нельзя проводить против ${target.name} — цель на 2+ Размера крупнее (стр. 14).`);
        }
        // Реакция списывается по «Бросок!» окна (techDef.pay): ни запрет по
        // Размеру, ни «Отмена» её не съедают (приёмка #516, wdbc-t3c3t.7).
        const sizePenalty = target ? knockdownSizePenalty(actor, target) : 0;
        await _showContestDialog(actor, { ...MELEE_CONTESTS.knockdown, onSuccess: resolveKnockdownSuccess,
          pay: async a => {
            // strange: бонусный «Повалить» крюком/посохом — «странная» атака Странной Техники
            // (combat/action-economy.mjs, system.reactions.strangeValue), тратится первой.
            if (await spendReaction(a, { strange: true })) return true;
            ui.notifications.warn("⚠️ Не хватает Реакций.");
            return false;
          },
          resistMods: (opp, me) => knockdownResistMods(me, opp),
          defaultMod: sizePenalty,
          note: sizePenalty ? `${MELEE_CONTESTS.knockdown.note} Подсказанный штраф за Размер: ${sizePenalty}.` : MELEE_CONTESTS.knockdown.note });
      });
    });

    // Эфирная Стая (Дар Тзинч, wdbc-1rno) — реактивное поглощение попадания
    // призрачным Крикуном: тест Cor+0, НЕ Реакция (см. rules/ethereal-
    // swarm.mjs). Кнопка рендерится, только если у выбранного на сцене
    // защищающегося уже есть непустой/неистёкший остаток (attack-card.mjs::
    // defenseSection), доступность самого призыва здесь не перепроверяется —
    // это уже сделано на этапе рендера карточки (attack.mjs).
    html.querySelectorAll(".wh-swarm-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const attackerUuid = ev.currentTarget.dataset.attackerUuid || "";
        await _performEtherealSwarm(actor, attackerUuid);
      });
    });

    // Ноосферное Сканирование чужого Техночуда и Инфо Парирование (справка
    // Аудита, часть 2; combat/nooscan-detect.mjs): засекает выбранный токен.
    html.querySelectorAll(".wh-nooscan-detect-btn, .wh-info-parry-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = { ...ev.currentTarget.dataset };
        const parry = ev.currentTarget.classList.contains("wh-info-parry-btn");
        const actor = requireControlledActor(parry ? "⚠️ Выберите токен парирующего техножреца на сцене!" : "⚠️ Выберите токен засекающего персонажа на сцене!");
        if (!actor) return;
        const d = { activatorUuid: ds.activatorUuid || "", itemId: ds.itemId || "", itemName: ds.itemName || "",
          discipline: ds.discipline || "", whisper: Number(ds.whisper) || 0, ghost: Number(ds.ghost) || 0,
          open: ds.open === "1", energy: Number(ds.energy) || 0, fatigue: Number(ds.fatigue) || 0,
          activationId: ds.activationId || "", detectorUuid: ds.detectorUuid || "" };
        if (parry) await performInfoParry(actor, d);
        else await performNooscanDetect(actor, d);
      });
    });

    // Логис: фокус на цели (карточка начала Хода жреца) — актор из карточки, не из токена.
    html.querySelectorAll(".wh-logis-focus-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const uuid = ev.currentTarget.dataset.actorUuid || "";
        const actor = uuid ? await fromUuid(uuid).catch(() => null) : null;
        if (!actor?.isOwner) return ui.notifications.warn("⚠️ Это не ваш техножрец.");
        await logisFocus(actor);
      });
    });

    // Незримое (стр. 32, wdbc-1rno.2) — реактивный тест на засечение
    // Незримой атаки, не Реакция. На Успехе снимает disabled с кнопок
    // Уклонения/Парирования ЭТОЙ ЖЕ карточки (wh-unseen-locked) — они уже
    // отрендерены с полными данными (attack-card.mjs), сервер здесь не
    // участвует, это чисто клиентский DOM-разблок.
    html.querySelectorAll(".wh-unseen-detect-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // ev.currentTarget обнуляется после await (test/hooks-current-target-
        // after-await.test.mjs) — снимаем всё нужное с него ДО первого await.
        const section = ev.currentTarget.closest(".roll-defense-section");
        const skillKey = ev.currentTarget.dataset.skill || "";
        const penalty = Number(ev.currentTarget.dataset.penalty) || 0;
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const { success } = await _performUnseenDetect(actor, skillKey, { penalty });
        if (success) {
          section?.querySelectorAll(".wh-unseen-locked").forEach(b => {
            b.disabled = false;
            b.classList.remove("wh-unseen-locked");
          });
        }
      });
    });

    // Sixth Sense/Music of Battle (wdbc-1rno.2, rules/unseen-talents.mjs) —
    // тратят 1 Очко Бесчестия вместо теста засечения, тот же клиентский
    // DOM-разблок, что и у успешного детекта выше.
    html.querySelectorAll(".wh-unseen-bypass-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const section = ev.currentTarget.closest(".roll-defense-section");
        const bypass = ev.currentTarget.dataset.bypass || "";
        const persistent = ev.currentTarget.dataset.persistent === "1";
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const label = bypass === "sixthSense" ? "Sixth Sense/Шестое Чувство" : "Music of Battle/Музыка Битвы";
        const { spent } = await _performUnseenBypass(actor, { persistent, label });
        if (spent) {
          section?.querySelectorAll(".wh-unseen-locked").forEach(b => {
            b.disabled = false;
            b.classList.remove("wh-unseen-locked");
          });
        }
      });
    });

    // Разложить втянутую часть тела обратно (кнопка в карточке Сжатия выше)
    // — актор из data-actor-uuid карточки, не из выбранного токена (тот же
    // приём, что у Контратаки: карточка может открыться спустя ходы).
    html.querySelectorAll(".wh-extend-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Персонаж карточки Сжатия не найден.");
        await _performExtendBodyPart(actor, el.dataset.location || "");
      });
    });

    // Парирование психосилы Талантом «Щит Клинков» (wdbc-bwf9). Право на
    // кнопку проверяется здесь, у защищающегося: карточку пишет КАСТЕР, и на
    // момент её сборки неизвестно, кто будет отбиваться (тот же приём, что у
    // Сжатия — см. attack-card.mjs::defenseSection).
    html.querySelectorAll(".psy-blade-shield-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const d = ev.currentTarget.dataset;
        await _performPsychicParry(actor, {
          powerName: d.powerName || "", ePR: Number(d.epr) || 0
        });
      });
    });

    // Парирование
    html.querySelectorAll(".wh-parry-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // dataset снимается ДО await — см. объяснение у кнопки Уклонения выше.
        const ds = { ...ev.currentTarget.dataset };
        // Телохранитель (глава 3): парирует тот, чья кнопка нажата, а не
        // выбранный токен — его Реакция и его оружие.
        let actor;
        if (ds.bodyguardUuid) {
          actor = await fromUuid(ds.bodyguardUuid).catch(() => null);
          if (!actor) return ui.notifications.warn("⚠️ Телохранитель не найден.");
          if (!game.user.isGM && !actor.isOwner) return ui.notifications.warn(`⚠️ Нет прав на «${actor.name}».`);
        } else {
          actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
          if (!actor) return;
        }
        const extraMod = parseInt(ds.extraMod || "0");
        const hitsCount = parseInt(ds.hitsCount || "1");
        const burst = ds.burst === "1";
        const attackerIsHorde = ds.attackerIsHorde === "1";
        // data-melee несёт КАРТОЧКА атаки: парировать стрельбу по книге может
        // только «Щит Клинков» (wdbc-3e2x), и решает это _performParry — на
        // момент отрисовки карточки защищающийся ещё не выбран.
        const isMelee = ds.melee !== "0";
        if (!await confirmHordeDefense(actor, "Парирование")) return;
        if (!await confirmHordeHitEvasion(actor, ds.hordeHit === "1", "Парирование")) return;
        // Помазанник (rules/terminator-talents.mjs): без Реакции, раз в Раунд — отметка до броска (попытка засчитана).
        const anointed = ds.anointed === "1";
        if (anointed) {
          if (!isRoundCapabilityAvailable(actor, ANOINTED_PARRY_CAPABILITY))
            return ui.notifications.warn(`⚠️ ${actor.name}: Помазанник — раз в Раунд, уже было.`);
          await markRoundCapabilityUsed(actor, ANOINTED_PARRY_CAPABILITY);
        }
        await _performParry(actor, { freeReaction: anointed ? "Помазанник" : "", extraMod, attackerUuid: ds.attackerUuid || "", hitsCount, burst, attackerIsHorde, isMelee, attackerWeaponUuid: ds.attackerWeaponUuid || "", attackId: ds.attackId || "", attackMessageId: message.id, evadeCost: parseInt(ds.evadeCost || "1"),
          chomper: ds.chomper === "1", forAlly: ds.bodyguardUuid ? (ds.forAlly || "") : "",
          // База атаки с этой карточки — для Пересилить (Берсерк): действует только против Полной Атаки.
          attackBaseKey: message.flags?.["warhammer-dbc"]?.attack?.opts?.baseKey || "" });
      });
    });

    // Пересилить (Талант Берсерка, combat/overpower.mjs): с карточки успешного Парирования — встречный
    // тест S+0 vs S+0, бросает АТАКОВАВШИЙ. Раз на карточку; отметка ставится в момент броска.
    html.querySelectorAll(".wh-overpower-btn").forEach(btn => {
      if (cardOnceUsed(message, OVERPOWER_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const defender = await fromUuid(el.dataset.defenderUuid || "").catch(() => null);
        if (!attacker || !defender) return ui.notifications.warn("⚠️ Атакующий или парировавший не найден.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Пересилить проводит владелец атакующего (или МИ).");
        if (cardOnceUsed(message, OVERPOWER_CARD_FLAG)) return ui.notifications.warn("Пересилить с этой карточки уже использовано.");
        await startOverpower(attacker, defender, {
          pay: () => runCardOnce(message, OVERPOWER_CARD_FLAG, async () => true, "Пересилить с этой карточки уже использовано.")
        });
      });
    });

    // Кувырок (Талант Избегания, глава 3): кнопка на карточке-предложении.
    html.querySelectorAll(".wh-flip-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const actor = el.dataset.actorUuid ? (await fromUuid(el.dataset.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Персонаж не найден.");
        if (!game.user.isGM && !actor.isOwner) return ui.notifications.warn(`⚠️ Нет прав на «${actor.name}».`);
        await rollFlip(actor);
      });
    });

    // Кусака: сразу после парирования укусом — Обезоруживание против атакующего
    // (глава 3). Актор — с карточки парирования, как у контратаки.
    html.querySelectorAll(".wh-chomper-disarm-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attackerUuid = el.dataset.attackerUuid;
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        const attacker = attackerUuid ? (await fromUuid(attackerUuid).catch(() => null)) : null;
        if (!actor || !attacker) return ui.notifications.warn("⚠️ Парировавший или атакующий не найден.");
        await _showContestDialog(actor, { ...MELEE_CONTESTS.disarm, opponents: () => [attacker] });
      });
    });

    // Контратака (стр. 12, Талант Counter Attack): успешное Парирование
    // предлагает тут же ударить в ответ тем же оружием — по выбору игрока.
    // Раз-в-Раунд метится в момент клика (не после броска): открывшийся
    // диалог всё равно можно отменить, но сама попытка уже потрачена — тот же
    // компромисс, что у кнопок Уклонения/Парирования, которые тоже не
    // «отменяются» после клика.
    html.querySelectorAll(".wh-counter-attack-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // Кнопка запоминается ДО первого await: currentTarget живёт только
        // пока событие обрабатывается синхронно (см. wh-saddle-btn ниже).
        const el = ev.currentTarget;
        // Актор — из data-actor-uuid карточки парирования (его кладёт
        // _performParry), а не из выбранного токена: контратакует тот, кто
        // парировал, и промах мышью по чужому токену тут ничего не решает.
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        if (!actor) {
          return ui.notifications.warn("⚠️ Парировавший персонаж карточки не найден.");
        }
        const weapon = actor.items.get(el.dataset.weaponId);
        if (!weapon) return ui.notifications.warn("⚠️ Оружие Контратаки не найдено на листе.");
        if (!isRoundCapabilityAvailable(actor, COUNTER_ATTACK_CAPABILITY)) {
          return ui.notifications.warn("⚠️ Контратака уже потрачена в этом Раунде.");
        }

        // Целимся в того, кого парировали, если его токен ещё на сцене —
        // без этого диалог атаки просто откроется без автоматического
        // расчёта защиты цели (как «Бросок без цели»). Старые цели сбрасываем
        // в любом случае: контратака не должна бить по цели прошлой атаки.
        const attackerUuid = el.dataset.attackerUuid;
        if (attackerUuid) {
          const attackerActor = (await fromUuid(attackerUuid).catch(() => null));
          const token = canvas.tokens?.placeables?.find(t => t.actor?.uuid === attackerActor?.uuid);
          game.user.targets.forEach(t => t.setTarget(false, { user: game.user, releaseOthers: false }));
          token?.setTarget(true, { user: game.user, releaseOthers: true });
        }
        // forceBase: Контратака — атака со штрафом −10 с нейтральной Базой,
        // персистентная «Полная Атака» (+30) сюда протекать не должна.
        // Дуэлянтское (+10 к таланту Counter Attack, стр. 73 Книги Аэльдари)
        // снимает этот штраф целиком.
        const cwProps    = resolveWeaponPropsList(mergeWeaponPropEntries(weapon, getModEffects(actor, weapon)));
        const counterMod = aggregateAuto(cwProps).duelingParry ? 0 : -10;
        // Парировал стрелковым как рукопашным (Безоружный Бой, wdbc-x1nz.2.71) —
        // контратакует им же «Ударить оружием», а не выстрелом.
        const improvisedIdx = el.dataset.improvised === "1"
          ? weaponProfiles(weapon, { isIntegralAttack }).findIndex(p => p.generated && p.melee) : -1;
        await actor.sheet._showAttackDialog?.(weapon, {
          modifier: counterMod, forceBase: "standard",
          ...(improvisedIdx >= 0 ? { profileIdx: improvisedIdx } : {}),
          // Раунд занимает «Бросок!» окна, закрытое окно Контратаку не съедает.
          payOnRoll: { label: "Контратака", roundFlag: COUNTER_ATTACK_CAPABILITY }
        });
      });
    });

    // Рипост (Талант «Рукопашных», rules/melee-talents.mjs): кнопка несёт ДРУГОЕ оружие.
    // Раз в Раунд занимается «Бросок!» окна (payOnRoll), закрытое окно его не съедает; открывается обычное окно
    // атаки с Базой Стандартная, +0 и штрафом −20 к Избеганию цели (riposte → sheets/attack/selection.mjs;
    // у пистолета — прямой targetDodgeMod, окно стрелкового выбора Приёма не имеет).
    html.querySelectorAll(".wh-riposte-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Парировавший персонаж карточки не найден.");
        const weapon = actor.items.get(el.dataset.weaponId);
        if (!weapon) return ui.notifications.warn("⚠️ Оружие Рипоста не найдено на листе.");
        if (!isRoundCapabilityAvailable(actor, RIPOSTE_ROUND_FLAG)) {
          return ui.notifications.warn("⚠️ Рипост уже потрачен в этом Раунде.");
        }
        const attackerUuid = el.dataset.attackerUuid;
        if (attackerUuid) {
          const attackerActor = (await fromUuid(attackerUuid).catch(() => null));
          const token = canvas.tokens?.placeables?.find(t => t.actor?.uuid === attackerActor?.uuid);
          game.user.targets.forEach(t => t.setTarget(false, { user: game.user, releaseOthers: false }));
          token?.setTarget(true, { user: game.user, releaseOthers: true });
        }
        const isMeleeWeapon = weapon.system?.weaponClass === "melee";
        await actor.sheet._showAttackDialog?.(weapon, {
          modifier: 0, forceBase: "standard", riposte: true,
          ...(isMeleeWeapon ? {} : { targetDodgeMod: RIPOSTE_EVASION_PENALTY }),
          payOnRoll: { label: "Рипост", roundFlag: RIPOSTE_ROUND_FLAG }
        });
      });
    });

    // Ответный удар по безоружной атаке (core.json, «Безоружный Бой»,
    // wdbc-x1nz.2.69): 2 Успеха Парирования → урон своего оружия с S.b
    // атакующего в его атакующую конечность. Бьёт тот, кто парировал.
    // Владелец и однократность — в самой performUnarmedRiposte (флаг на
    // карточке, wdbc-t3c3t.8); здесь кнопка лишь гаснет у всех после удара.
    html.querySelectorAll(".wh-unarmed-riposte-btn").forEach(btn => {
      if (message?.getFlag("warhammer-dbc", UNARMED_RIPOSTE_USED_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Парировавший персонаж карточки не найден.");
        el.disabled = true;
        const ds = el.dataset;
        await performUnarmedRiposte(actor, {
          weaponId: ds.weaponId, improvised: ds.improvised === "1",
          attackerUuid: ds.attackerUuid || "", attackerWeaponUuid: ds.attackerWeaponUuid || "",
          banked: ds.banked === "1", message
        });
      });
    });

    // Моды плазмы И-11 (combat/plasma-heatsink.mjs): Реакция на карточке Перегрева — Накопитель / Откладывающий Банк.
    // Потрачена — урон по стрелку с этой карточки больше не применяется.
    if (html.querySelector(".wh-heatsink-btn")) {
      const used = cardOnceUsed(message, "heatsinkUsed");
      html.querySelectorAll(".wh-heatsink-btn").forEach(btn => {
        if (used) btn.disabled = true;
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const el = ev.currentTarget;
          const actor = el.dataset.actorUuid ? await fromUuid(el.dataset.actorUuid).catch(() => null) : null;
          if (!actor) return ui.notifications.warn("⚠️ Стрелок не найден.");
          el.disabled = true;
          const { performHeatsinkReaction } = await import("./combat/plasma-heatsink.mjs");
          const done = await performHeatsinkReaction(actor, actor.items.get(el.dataset.weaponId), el.dataset.kind, message);
          if (!done) el.disabled = false;
          else html.querySelectorAll(".wh-heatsink-btn, .wh-apply-dmg-btn").forEach(b => { b.disabled = true; });
        });
      });
      if (used) html.querySelectorAll(".wh-apply-dmg-btn").forEach(b => { b.disabled = true; });
    }

    // Эфирный Накопитель (мод И-7, combat/aetheric-accumulator.mjs): разряд — раз на карточку атаки.
    html.querySelectorAll(".wh-aetheric-btn").forEach(btn => {
      if (cardOnceUsed(message, "aethericDischarged")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const { dischargeAetheric } = await import("./combat/aetheric-accumulator.mjs");
        const ds = el.dataset;
        const done = await runCardOnce(message, "aethericDischarged",
          () => dischargeAetheric({ weaponUuid: ds.weaponUuid, targetUuid: ds.targetUuid, hitLocation: ds.hitLocation }),
          "Накопитель с этой карточки уже разряжен.");
        if (!done) el.disabled = false;
      });
    });

    // Моды И-9 (combat/weapon-mod-guard.mjs): Клинколомы / Фонарь — 2 оставшихся Успеха Парирования, раз на карточку.
    html.querySelectorAll(".wh-guard-spend-btn").forEach(btn => {
      const key = btn.dataset.kind === "lantern" ? "lanternUsed" : "bladebreakersUsed";
      if (cardOnceUsed(message, key)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const cardUuid = el.closest(".wh-roll-result")?.dataset.actorUuid;
        const actor = cardUuid ? (await fromUuid(cardUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Парировавший персонаж карточки не найден.");
        el.disabled = true;
        const { performGuardSpend } = await import("./combat/weapon-mod-guard.mjs");
        const ds = el.dataset;
        const done = await performGuardSpend(actor, { kind: ds.kind, weaponId: ds.weaponId || "",
          attackerUuid: ds.attackerUuid || "", banked: ds.banked === "1", message });
        if (!done) el.disabled = false;
      });
    });

    // Пинок с Разворота (Талант Пугилиста, combat/roundhouse.mjs): кнопка на
    // карточке попавшего Пинка с Натиска открывает общее состязание
    // Athletics(S)+10 vs Athletics(S)+0. Цель — выцеленный токен, как у Повалить.
    // Раз на карточку (card-once): отметка ставится в момент броска, а не при открытии окна.
    // Цель — та, чей uuid несёт кнопка (data-target-uuid), а не текущий прицел.
    html.querySelectorAll(".wh-roundhouse-btn").forEach(btn => {
      if (cardOnceUsed(message, "roundhouseUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const attackerUuid = ev.currentTarget.dataset.attackerUuid;
        const targetUuid = ev.currentTarget.dataset.targetUuid || "";
        const actor = attackerUuid ? (await fromUuid(attackerUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Пинающий персонаж карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Пинок с Разворота проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, "roundhouseUsed")) return ui.notifications.warn("Пинок с Разворота с этой карточки уже проведён.");
        const { startRoundhouse } = await import("./combat/roundhouse.mjs");
        await startRoundhouse(actor, {
          targetUuid,
          claim: () => runCardOnce(message, "roundhouseUsed", async () => true, "Пинок с Разворота с этой карточки уже проведён.")
        });
      });
    });

    // Швырнуть (Талант Пугилиста, combat/grapple.mjs::slamAction): свободный
    // бросок/замах партнёром по Борьбе после победы в Захвате на 5+ Успехов.
    // Метнуть и Замахнуться — ОДНО свободное действие на карточку: ключ общий, оба гаснут вместе.
    html.querySelectorAll(".wh-slam-btn").forEach(btn => {
      if (cardOnceUsed(message, "slamUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = el.dataset.actorUuid ? (await fromUuid(el.dataset.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Борец карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Швырнуть проводит владелец персонажа (или МИ).");
        const { slamAction } = await import("./combat/grapple.mjs");
        await runCardOnce(message, "slamUsed", () => slamAction(actor, el.dataset.mode),
          "Швырнуть с этой карточки уже использован.");
      });
    });

    // Наскок (Талант Пугилиста, combat/grapple.mjs::pounceAction): свободный Повалить
    // после Захвата с Натиска и вторая часть (схватить, упасть, Сжать + Заломить).
    // Раз на карточку: у каждой части (Повалить / схватить и упасть) свой ключ, карточки разные.
    html.querySelectorAll(".wh-pounce-btn").forEach(btn => {
      const onceKey = btn.dataset.stage === "grab" ? "pounceGrabUsed" : "pounceKnockdownUsed";
      if (cardOnceUsed(message, onceKey)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = el.dataset.actorUuid ? (await fromUuid(el.dataset.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Борец карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Наскок проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, onceKey)) return ui.notifications.warn("Эта часть Наскока уже проведена.");
        const { pounceAction } = await import("./combat/grapple.mjs");
        await pounceAction(actor, el.dataset.stage, {
          claim: () => runCardOnce(message, onceKey, async () => true, "Эта часть Наскока уже проведена.")
        });
      });
    });

    // Саботаж (Талант Разбойника, combat/sabotage.mjs): кнопка на карточке попавшего удара по
    // оружию цели — Клин / отключение. Раз на карточку; чужому оружию пишет ГМ через relayItemUpdate.
    html.querySelectorAll(".wh-sabotage-btn").forEach(btn => {
      if (cardOnceUsed(message, "sabotageApplied")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attacker = el.dataset.attackerUuid ? (await fromUuid(el.dataset.attackerUuid).catch(() => null)) : null;
        const weapon = el.dataset.weaponUuid ? (await fromUuid(el.dataset.weaponUuid).catch(() => null)) : null;
        if (!attacker || !weapon) return ui.notifications.warn("⚠️ Оружие цели или нападавший карточки не найдены.");
        if (!attacker.isOwner) return ui.notifications.warn("⚠️ Саботаж применяет владелец нападавшего (или МИ).");
        const { applySabotage } = await import("./combat/sabotage.mjs");
        await runCardOnce(message, "sabotageApplied", () => applySabotage(attacker, weapon, { knife: attacker.items?.get(el.dataset.knifeId) ?? null }),
          "Саботаж с этой карточки уже применён.");
      });
    });

    // Жокей (combat/jockey.mjs): «Спешиться» с карточки победы — снять метку у обоих.
    html.querySelectorAll(".wh-jockey-dismount-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = el.dataset.jockeyUuid ? (await fromUuid(el.dataset.jockeyUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Жокей карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Спешивается владелец персонажа (или МИ).");
        el.disabled = true;
        const { endJockey } = await import("./combat/jockey.mjs");
        await endJockey(actor);
      });
    });

    // Вираж (реакция техники — как Уклонение, но Operate − Размер×10)
    // Ускользнуть (Талант Избегания): переброс проваленного Уклонения от Захвата после броска. Актор — из
    // карточки (кто уклонялся), не из выбранного токена; Реакция второй раз не тратится (slipReroll).
    html.querySelectorAll(".wh-slip-reroll-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
        if (!actor) return ui.notifications.warn("⚠️ Уклонявшийся персонаж не найден.");
        if (!game.user.isGM && !actor.isOwner) return ui.notifications.warn(`⚠️ Нет прав на «${actor.name}».`);
        // Кнопка живёт только в Раунде, где было Уклонение: на старой карточке из прошлого Раунда она не бросает.
        if (ds.round && game.combat && String(game.combat.round) !== ds.round) {
          return ui.notifications.warn("⚠️ Это Уклонение было в прошлом Раунде — Ускользнуть теперь не перебросит его.");
        }
        el.disabled = true;
        await _performDodge(actor, {
          extraMod: parseInt(ds.extraMod || "0"), forcedReroll: ds.forceReroll || "", hitsCount: parseInt(ds.hitsCount || "1"),
          attackerUuid: ds.attackerUuid || "", isMelee: ds.melee === "1", burst: ds.burst === "1",
          attackerIsHorde: ds.attackerIsHorde === "1", attackId: ds.attackId || "", itemUuid: ds.itemUuid || "",
          grappleAttack: true, evadeCost: parseInt(ds.evadeCost || "1"), slipReroll: true
        });
      });
    });

    // Переброс проваленного Уклонения/Парирования Чертой или Талантом (combat/defence-reroll.mjs).
    html.querySelectorAll(".wh-defence-reroll-btn").forEach(btn => {
      if (cardOnceUsed(message, DEFENCE_REROLLED_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const done = await onDefenceRerollClick(message, el.dataset.ruleId);
        if (!done) el.disabled = cardOnceUsed(message, DEFENCE_REROLLED_FLAG);
      });
    });

    // Пируэт против Тарана (Талант Избегания): цель — выбранный токен, таранящий — из карточки.
    html.querySelectorAll(".wh-ram-pirouette-btn").forEach(btn => {
      if (cardOnceUsed(message, "ramPirouetteUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attackerUuid = el.dataset.attackerUuid;
        const actor = requireControlledActor("⚠️ Выберите токен цели Тарана на сцене!");
        if (!actor) return;
        const rammer = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
        if (!rammer) return ui.notifications.warn("⚠️ Таранящая машина не найдена.");
        const { resolveRamPirouette } = await import("./combat/opposed-contest.mjs");
        // Один бросок на карточку Тарана (иначе провал можно было бы перебрасывать до успеха).
        const done = await runCardOnce(message, "ramPirouetteUsed", async () => !!(await resolveRamPirouette(actor, rammer)),
          "Пируэт против этого Тарана уже проходили.");
        if (done) el.disabled = true;
      });
    });

    // Мантия Пепла (Талант Дредноутов): Spray по кольцу 2 м — отметить цели.
    html.querySelectorAll(".wh-ash-mantle-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const uuid = ev.currentTarget.dataset.attackerUuid;
        const { targetAshMantleRing } = await import("./combat/dreadnought-talents.mjs");
        await targetAshMantleRing(uuid);
      });
    });

    // Пригоршня Грома (Талант Дредноутов): метка на выстрел встроенным без Избеганий.
    html.querySelectorAll(".wh-fistful-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { markFistful } = await import("./combat/dreadnought-talents.mjs");
        if (await markFistful(el.dataset.attackerUuid, el.dataset.targetUuid)) el.disabled = true;
      });
    });

    // Огромная Пасть (Дар Одержимого): Захват сразу после попадания укусом.
    html.querySelectorAll(".wh-maw-grapple-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { mawGrapple } = await import("./combat/possession-maw.mjs");
        if (await mawGrapple(el.dataset.attackerUuid, el.dataset.targetUuid)) el.disabled = true;
      });
    });

    // Мрачный Плач (Социальные): W+0 слушателя (combat/baleful-dirge.mjs).
    html.querySelectorAll(".wh-dirge-test-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const singerUuid = ev.currentTarget.dataset.singerUuid;
        const listener = requireControlledActor("⚠️ Выберите токен слушателя на сцене!");
        if (!listener) return;
        const { resistBalefulDirge } = await import("./combat/baleful-dirge.mjs");
        await resistBalefulDirge(listener, singerUuid);
      });
    });

    // Бастион (Талант Дредноутов): Parry Шагохода против Тарана (combat/dreadnought-talents.mjs).
    html.querySelectorAll(".wh-ram-bastion-btn").forEach(btn => {
      if (cardOnceUsed(message, "ramBastionUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const walker = requireControlledActor("⚠️ Выберите токен Дредноута, которого таранят!");
        if (!walker) return;
        const rammer = el.dataset.attackerUuid ? await fromUuid(el.dataset.attackerUuid).catch(() => null) : null;
        if (!rammer) return ui.notifications.warn("⚠️ Таранящая машина не найдена.");
        const { resolveBastion } = await import("./combat/dreadnought-talents.mjs");
        const done = await runCardOnce(message, "ramBastionUsed", async () => !!(await resolveBastion(walker, rammer)),
          "Бастион против этого Тарана уже проходили.");
        if (done) el.disabled = true;
      });
    });

    // Ускользнуть в Борьбе и Состязаниях: переброс проваленного теста инициатора (combat/techniques.mjs).
    html.querySelectorAll(".wh-slip-contest-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { slipAwayContestReroll } = await import("./combat/techniques.mjs");
        if (await slipAwayContestReroll(el.dataset.contestId)) el.disabled = true;
      });
    });

    html.querySelectorAll(".wh-swerve-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // dataset снимается ДО await (ev.currentTarget живёт только в синхронной части обработчика).
        const ds = { ...ev.currentTarget.dataset };
        const actor = requireControlledActor("⚠️ Выберите токен машины на сцене!");
        if (!actor) return;
        const extraMod = parseInt(ds.extraMod || "0");
        const hitsCount = parseInt(ds.hitsCount || "1");
        const attackerUuid = ds.attackerUuid || "";
        // data-ram: кнопка с карточки Тарана (combat/vehicle.mjs::_resolveRam) — Вираж встречный против Operate+0 таранящего.
        await _performSwerve(actor, { extraMod, hitsCount, attackerUuid, attackId: ds.attackId || "",
          ramContest: ds.ram === "1" });
      });
    });

    // Парирование и Уклонение ШАГОХОДА (wdbc-6wzt, п.5 книжного правила
    // Ходовой): в отличие от Виража считает не машина, а пилот — но выбирается
    // на сцене всё равно токен МАШИНЫ, она и защищается. Кто именно бросает,
    // находит combat/walker.mjs по местам экипажа. dataset снимается ДО await
    // по той же причине, что у Уклонения выше.
    html.querySelectorAll(".wh-walker-parry-btn, .wh-walker-dodge-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const isParry = el.classList.contains("wh-walker-parry-btn");
        const ds = { ...el.dataset };
        const actor = requireControlledActor("⚠️ Выберите токен Шагохода на сцене!");
        if (!actor) return;
        const opts = {
          extraMod: parseInt(ds.extraMod || "0"),
          hitsCount: parseInt(ds.hitsCount || "1"),
          attackerUuid: ds.attackerUuid || "",
          attackId: ds.attackId || ""
        };
        await (isParry ? performWalkerParry(actor, opts) : performWalkerDodge(actor, opts));
      });
    });

    // «Встать» после Опрокидывания — кнопка приклеена к карточке самого
    // Опрокидывания, поэтому машина берётся по uuid из карточки, а не с
    // выбранного токена (тот же приём, что у Контратаки и Отскока).
    html.querySelectorAll(".wh-walker-standup-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const uuid = ev.currentTarget.dataset.vehicleUuid;
        const vehicle = uuid ? (await fromUuid(uuid).catch(() => null)) : null;
        if (!vehicle) return ui.notifications.warn("⚠️ Машина карточки не найдена.");
        await standUpFromTipOver(vehicle);
      });
    });

    // Опрокидывание Шагохода после провала теста Трудного Ландшафта
    // (wdbc-0oe) — кнопка приклеена к карточке самого теста, машина берётся
    // по uuid из карточки, тот же приём, что у «Встать» выше.
    html.querySelectorAll(".wh-walker-tipover-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const uuid = ev.currentTarget.dataset.vehicleUuid;
        const vehicle = uuid ? (await fromUuid(uuid).catch(() => null)) : null;
        if (!vehicle) return ui.notifications.warn("⚠️ Машина карточки не найдена.");
        await showTipOverDialog(vehicle);
      });
    });

    // Пул Избегания (стр. 12): траты неизрасходованных Успехов с прошлой
    // успешной защиты того же противника в этом Ходу — без броска и без
    // Реакции, module/combat/evasion-pool.mjs.
    html.querySelectorAll(".wh-pool-spend-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        const el = ev.currentTarget;
        await performPoolSpend(actor, {
          attackerUuid: el.dataset.attackerUuid || "",
          hitsCount: parseInt(el.dataset.hitsCount || "1"),
          dodgeMod: parseInt(el.dataset.dodgeMod || "0"),
          // wdbc-hdxj: "" (нет Императива) → null, дальше как в attack.mjs.
          dodgeModRecoil: el.dataset.dodgeModRecoil ? parseInt(el.dataset.dodgeModRecoil) : null,
          parryMod: parseInt(el.dataset.parryMod || "0"),
          targetIsVehicle: el.dataset.targetVehicle === "1",
          flexible: el.dataset.flexible === "1",
          forcedDefenceReroll: el.dataset.forceReroll || "",
          isMelee: el.dataset.melee === "1",
          // Огневая Клеть: цена снятия из пула вдвое выше (attack-card.mjs кладёт data-evade-cost)
          evadeCost: parseInt(el.dataset.evadeCost || "1"),
          // Захват Парированием (wdbc-t3c3t.6): цена по parryMod, не dodgeMod.
          ...(el.dataset.costByParry === "1" ? { costPenalty: parseInt(el.dataset.parryMod || "0") } : {})
        });
      });
    });

    // Пул Избегания → Отскок (wdbc-16ss, Voltagheist Blast): те же банковые
    // Успехи, что снимают попадания (poolBtn выше), здесь вместо этого
    // покупают открытие диалога Отскока — defender берётся по выбранному
    // токену (тот же приём, что у wh-pool-spend-btn), а не по карточке.
    html.querySelectorAll(".wh-pool-recoil-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен защищающегося персонажа на сцене!");
        if (!actor) return;
        await performPoolRecoil(actor, ev.currentTarget.dataset.attackerUuid || "");
      });
    });

    // Верховые тесты: удержаться в седле, переброс «Опытного Всадника» и урон
    // падения. Актор берётся не по выбранному токену, а по uuid из карточки:
    // тест удержания всегда проходит тот же всадник, чей поворот или ландшафт
    // его вызвал, и промах мышью по чужому токену тут ничего не должен решать.
    html.querySelectorAll(".wh-saddle-btn, .wh-saddle-reroll-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // Кнопка запоминается ДО первого await: currentTarget живёт только пока
        // событие обрабатывается синхронно, а дальше он уже null.
        const el = ev.currentTarget;
        const ds = el.dataset;
        const actor = await fromUuid(ds.actorUuid).catch(() => null);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Тест проходит владелец всадника (или МИ).");
        }
        const reroll = el.classList.contains("wh-saddle-reroll-btn");
        if (reroll) el.disabled = true;
        await saddleTest(actor, {
          kind: ds.kind || "agility",
          mod: parseInt(ds.mod || "0"),
          reason: ds.reason || "",
          reroll
        });
      });
    });

    // Железный Скакун (Талант Всадника): перенос попадания на скакуна из карточки
    // «Попадание верхом» — тест Operate/Survival−10 от актора всадника по uuid.
    html.querySelectorAll(".wh-iron-mount-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Тест проходит владелец всадника (или МИ).");
        }
        // Кнопка стоит в карточке ДО Избеганий, а Талант работает после них и тратит
        // попытку из ½P.b за Раунд — нажатая рано, она сожгла бы попытку впустую.
        const sure = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Железный Скакун" },
          content: "<p>Железный Скакун работает ПОСЛЕ Избеганий и тратит одну попытку из ½P.b за Раунд. Избегание уже брошено и попадание всё же пришлось на всадника?</p>",
          rejectClose: false
        });
        if (!sure) return;
        await ironMountTest(actor, { attack: el.dataset.attack || "" });
      });
    });

    // Опытный Всадник: спрыгнуть на ноги вместо падения.
    html.querySelectorAll(".wh-saddle-leap-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Спрыгивает владелец всадника (или МИ).");
        el.disabled = true;
        await skilledRiderLeap(actor, { bike: el.dataset.bike === "1", formula: el.dataset.formula || "1d10" });
      });
    });

    html.querySelectorAll(".wh-saddle-fall-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const actor = await fromUuid(ds.actorUuid).catch(() => null);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Бросить урон падения может владелец всадника (или МИ).");
        }
        el.disabled = true;
        await applyFall(actor, ds.formula || "1d10");
      });
    });

    // Сдвиг места попадания (±A.b, Талант/Черта с flags.hitLocationShift) —
    // только владелец атакующего актора (или ГМ). Правит ЭТУ ЖЕ карточку
    // (replayAttackCard) — тот же d100 и тот же урон, Критический Эффект
    // берётся под новое место. Можно жать разные кнопки друг
    // за другом — не одноразово: кнопка текущего сдвига просто приходит уже
    // задизейбленной с сервера (см. locShiftHtml в attack.mjs).
    // У остальных игроков блок сразу прячем — не просто дизейблим по клику,
    // чтобы не выглядел кликабельным для чужой атаки.
    html.querySelectorAll(".roll-loc-shift").forEach(section => {
      const atkForVis = message.flags?.["warhammer-dbc"]?.attack;
      const owner = atkForVis && attackCardActor(atkForVis)?.isOwner;
      if (!owner) section.remove();
    });
    // Скрытые Сочленения (wdbc-x1nz.4): кнопку жмёт АТАКУЮЩИЙ (не защищающийся,
    // как у Горжета ниже) — тот же приём видимости, что у сдвига места попадания.
    html.querySelectorAll(".roll-hidden-joints").forEach(section => {
      const atkForVis = message.flags?.["warhammer-dbc"]?.attack;
      const owner = atkForVis && attackCardActor(atkForVis)?.isOwner;
      if (!owner) section.remove();
    });
    html.querySelectorAll(".wh-locshift-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const atk = message.flags?.["warhammer-dbc"]?.attack;
        if (!atk) return;
        const atkActor = attackCardActor(atk);
        if (!atkActor?.isOwner) {
          return ui.notifications.warn("Сдвинуть место попадания может только сам атакующий (или МИ).");
        }
        await replayAttackCard(message, { locationShift: parseInt(ev.currentTarget.dataset.shift) || 0 });
      });
    });

    // Тирантикос (rules/dual-wield-talents.mjs): первую руку пары перебросили (Очко Судьбы, +10, Огневая Точка)
    // уже после броска второй — «Пересчитать» сверяет карточку второй руки с ПОСЛЕДНЕЙ карточкой первой и, если
    // условие «попали обе» изменилось, переигрывает ЭТУ ЖЕ карточку (тот же rv): +2d10 появляются
    // или снимаются, урон первого попадания бросается заново, остальные — те же. Только владелец атакующего.
    html.querySelectorAll(".roll-tyranthikos").forEach(section => {
      const atkForVis = message.flags?.["warhammer-dbc"]?.attack;
      const owner = atkForVis && attackCardActor(atkForVis)?.isOwner;
      if (!owner) section.remove();
    });
    html.querySelectorAll(".wh-tyranthikos-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const atk = message.flags?.["warhammer-dbc"]?.attack;
        if (!atk) return;
        const atkActor = attackCardActor(atk);
        if (!atkActor?.isOwner) {
          return ui.notifications.warn("Пересчитать Тирантикос может только сам атакующий (или МИ).");
        }
        const firstHit = firstHandHitNow(game.messages?.contents ?? game.messages, atk.opts?.dualPairId);
        if (firstHit == null) {
          return ui.notifications.warn("Карточка первой руки этой пары не найдена в чате — Тирантикос не пересчитать, решите вручную.");
        }
        const plan = tyranthikosRecalcPlan({
          eligible: Number(atk.opts?.tyranthikosEligible) || 0,
          applied: Number(atk.tyranthikosApplied) || 0, firstHit });
        if (!plan.change) {
          return ui.notifications.info(firstHit
            ? "Тирантикос: первая рука попала — +2d10 уже на этой карточке, пересчёт не нужен."
            : "Тирантикос: первая рука не попала — +2d10 не положены, пересчёт не нужен.");
        }
        await replayAttackCard(message);
        ui.notifications.info(plan.dice
          ? `Тирантикос: первая рука попала — вторая получила +${plan.dice}d10 (урон первого попадания брошен заново).`
          : "Тирантикос: первая рука не попала — +2d10 сняты (урон первого попадания брошен заново).");
      });
    });

    // Горжет (стр. 228, wdbc-8b5): защищающийся (владелец цели карточки или ГМ)
    // может попытаться перенести случайное попадание в голову в Торс броском 1d10.
    // Правит ЭТУ ЖЕ карточку (combat/attack.mjs::rollGorget); карточка обычно чужая —
    // игрок просит ГМа (socket-handlers.mjs, действие «gorgetRoll»).
    html.querySelectorAll(".wh-gorget-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await fromUuid(message.flags?.["warhammer-dbc"]?.attack?.targetUuid || "").catch(() => null);
        const defActor = target?.actor ?? target;
        if (!defActor) return ui.notifications.warn("⚠️ Цель этой атаки не найдена.");
        if (!defActor.isOwner) return ui.notifications.warn("Бросить может только защищающийся (или МИ).");
        if (message.isOwner) { el.disabled = true; return rollGorget(message); }
        if (!game.users?.activeGM) return ui.notifications.warn("Карточка не ваша, а МИ нет в игре — поправить её некому.");
        el.disabled = true;
        sendToGM("gorgetRoll", { messageId: message.id });
      });
    });

    // Скрытые Сочленения (core.json, «Броня», wdbc-x1nz.4): атакующий может
    // бросить Common Lore (War)+0, «определяя сочленения по памяти», чтобы
    // снять штраф +10 постфактум. Правит эту же карточку тем же приёмом, что
    // Горжет/сдвиг места попадания выше, только меняет сам ПОРОГ (+10 на успех теста), а не
    // место/локацию попадания.
    html.querySelectorAll(".wh-hidden-joints-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const atk = message.flags?.["warhammer-dbc"]?.attack;
        if (!atk) return;
        const atkActor = attackCardActor(atk);
        if (!atkActor) return;
        if (!atkActor.isOwner) {
          return ui.notifications.warn("Определить сочленения по памяти может только сам атакующий (или МИ).");
        }
        el.disabled = true;
        const outcome = await resolveHiddenJointsClick(atkActor);
        await replayAttackCard(message, { hiddenJointsOutcome: outcome }, outcome.success ? 10 : 0);
      });
    });

    // Бесплатный переброс Теста Страха (Демон) — одна попытка на тест,
    // поэтому сразу дизейблим кнопку по клику (новая карточка сама
    // повторную кнопку уже не предложит — opts.free в fear.mjs).
    html.querySelectorAll(".wh-fear-reroll-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ctx = message.flags?.["warhammer-dbc"]?.fearTest;
        if (!ctx) return;
        const btnEl = ev.currentTarget;
        const actor = await fearCardActor(ctx);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Перебросить может только владелец персонажа (или МИ).");
        }
        if (cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG)) {
          return ui.notifications.warn("Провал этой карточки уже преодолён (командир поднял бойца) — перебрасывать нечего.");
        }
        btnEl.disabled = true;
        // Переброс заменяет проваленный тест целиком — вместе с Шоком и
        // потерей Командования, которые тот уже наложил. Новый провал наложит
        // их заново.
        await revertFearFailure(actor, ctx.failUndo);
        await markCardOnce(message, FAIL_UNDO_SETTLED_FLAG);
        await _executeFearRoll(actor, ctx.ratingKey, ctx.type, ctx.infamy, ctx.mod, ctx.properties, { free: true });
      });
    });

    // «Усмирение Варпа» / Имперское Санкционирование — переброс Феномена или
    // Прорыва с карточки манифестации (combat/calm-warp.mjs).
    html.querySelectorAll(".wh-calm-warp-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await handleCalmWarpClick(message, ev.currentTarget);
      });
    });

    // Варп-Замок (Талант Псайканы, combat/warp-lock.mjs): «игнорировать Феномен/Прорыв» с карточки манифестации.
    // Лабиринт Трещин и Чёрный Язык (core-9): заменить Феномен/Прорыв этой карточки.
    for (const [sel, key, fn] of [[".wh-labyrinth-btn", "phenReplaced", "handleLabyrinthClick"], [".wh-black-tongue-btn", "phenReplaced", "handleBlackTongueClick"]]) {
      html.querySelectorAll(sel).forEach(btn => {
        if (cardOnceUsed(message, key)) btn.disabled = true;
        btn.addEventListener("click", async ev => {
          ev.preventDefault();
          const el = ev.currentTarget;
          const mod = await import("./combat/runic-weaves.mjs");
          // Обе кнопки замены Феномена гаснут сразу (общий ключ phenReplaced, Sahara task-9b8e).
          if (await mod[fn](message, el)) html.querySelectorAll(".wh-labyrinth-btn, .wh-black-tongue-btn").forEach(b => { b.disabled = true; });
        });
      });
    }
    // Пороги Порчи и Cor 100 (core-10 п.5–7): кнопки карточек.
    for (const [sel, kind] of [[".wh-cor-mutation-btn", "mutation"], [".wh-pure-test-btn", "pure"], [".wh-cor-brink-btn", "brink"],
                               [".wh-cor-ascend-btn", "ascend"], [".wh-cor-turn-btn", "turn"], [".wh-cor-faith-btn", "faith"],
                               [".wh-cor-wulfen-btn", "wulfen"], [".wh-wulfen-undo-btn", "wulfenUndo"]]) {
      html.querySelectorAll(sel).forEach(b => {
        // Одно решение на карточку (ревью core-10): старая кнопка после F5 не срабатывает второй раз.
        if (cardOnceUsed(message, "corCardUsed")) b.disabled = true;
        b.addEventListener("click", async ev => {
          ev.preventDefault();
          const el = ev.currentTarget;
          const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
          const { handleCorruptionButton } = await import("./combat/corruption-thresholds.mjs");
          if (await runCardOnce(message, "corCardUsed", () => handleCorruptionButton(kind, actor, { ...el.dataset, messageId: message.id }),
            "С этой карточки решение уже принято.")) el.disabled = true;
        });
      });
    }
    // Тралл-Вирд (core-12-m п.8): принять Феномен/Прорыв хозяина на себя.
    html.querySelectorAll(".wh-thrall-wyrd-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const psyker = doc?.actor ?? doc;
        const { useThrallWyrd } = await import("./combat/thrall-wyrd.mjs");
        if (await useThrallWyrd(message, psyker)) el.disabled = true;
      });
    });
    // Отложенный призыв (core стр. 395): «Выпустить» — раз с карточки ритуала.
    html.querySelectorAll(".wh-delayed-summon-btn").forEach(btn => {
      if (message && cardOnceUsed(message, "delayedSummonReleased")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const { releaseDelayedSummon } = await import("./apps/delayed-summon.mjs");
        const run = () => releaseDelayedSummon(ds.actorUuid || "", ds.entryId || "");
        if (message) await runCardOnce(message, "delayedSummonReleased", run, "Этот призыв уже выпущен.");
        else await run();
      });
    });
    // Трон Хаоса (core стр. 260): игнорировать Феномен/Прорыв/Отвращение на себе за 10 Ран щита.
    html.querySelectorAll(".wh-throne-ignore-btn").forEach(btn => {
      if (cardOnceUsed(message, "throneIgnoreUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { handleThroneIgnoreClick } = await import("./combat/chaos-throne.mjs");
        if (await handleThroneIgnoreClick(message, el)) el.disabled = true;
      });
    });
    // Сердце Холодного Пламени (core стр. 243): заменить Феномен/Прорыв на «Могильный Холод».
    html.querySelectorAll(".wh-coldfire-btn").forEach(btn => {
      if (cardOnceUsed(message, "coldfireUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { handleColdfireClick } = await import("./combat/psychic-gear.mjs");
        if (await handleColdfireClick(message, el)) el.disabled = true;
      });
    });
    html.querySelectorAll(".wh-warplock-btn").forEach(btn => {
      if (cardOnceUsed(message, WARP_LOCK_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (await handleWarpLockClick(message, el)) el.disabled = true;
      });
    });

    // Ключевые Силы (Талант Псайканы, пачка I1): способность Очка Бесчестия с карточки СВОЕЙ
    // манифестации ключевой силы — без траты Очка, раз в Раунд (combat/psyker-pools.mjs).
    html.querySelectorAll(".wh-signature-free-btn").forEach(btn => {
      if (cardOnceUsed(message, "signatureFreeUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (await handleSignatureFreeClick(message, el)) el.disabled = true;
      });
    });

    // Переброс психотеста Ключевой Силой (пачка I3): кнопка на карточке своей ключевой силы; заменённая
    // карточка получает пометку и гасит все свои кнопки (урон и броски старого результата больше не действуют).
    html.querySelectorAll(".wh-psy-reroll-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        if (await handlePsyRerollClick(message, el)) el.disabled = true;
      });
    });
    if (cardOnceUsed(message, "psyRerolled")) {
      const card = html.querySelector(".wh-roll-result");
      if (card && !card.querySelector(".wh-psy-replaced")) {
        card.insertAdjacentHTML("afterbegin",
          `<div class="roll-threshold wh-psy-replaced" style="color:#a33;font-weight:700;">↻ Результат заменён переброском — действует новая карточка ниже</div>`);
      }
      card?.querySelectorAll("button").forEach(b => { b.disabled = true; });
    }

    // Блоки «только для владельца» в карточках чата: карточка одна на всех,
    // поэтому прячем их на клиенте по фактическим правам на актора.
    html.querySelectorAll(".wh-owner-only[data-actor-id]").forEach(el => {
      if (!game.actors?.get(el.dataset.actorId)?.isOwner) el.style.display = "none";
    });
    // То же по uuid — несвязанный токен id своего актора в game.actors не имеет.
    html.querySelectorAll(".wh-owner-only[data-actor-uuid]").forEach(el => {
      let a = null;
      try { a = fromUuidSync(el.dataset.actorUuid); } catch { a = null; }
      if (!a?.isOwner) el.style.display = "none";
    });

    // «Абсолютная вера в прошлое» (Мир-кладбище): тратит Очко Судьбы/Бесчестья,
    // чтобы считать проваленный Страх пройденным с 1 успехом, и даёт 1 Порчи.
    // Один раз за столкновение — метка на акторе (usageLimits), её сбрасывает
    // кнопка «Новая сцена» в apps/game-session.mjs.
    html.querySelectorAll(".wh-fear-faith-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ctx = message.flags?.["warhammer-dbc"]?.faithInThePast;
        if (!ctx) return;
        const btnEl = ev.currentTarget;
        const actor = await fearCardActor(ctx);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Использовать может только владелец персонажа (или МИ).");
        }
        if (isRuleUsageUsed(actor, FAITH_FLAG)) {
          return ui.notifications.warn(`«${ctx.label}» уже использована в этом столкновении.`);
        }
        if (cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG)) {
          return ui.notifications.warn("Провал этой карточки уже преодолён (командир поднял бойца).");
        }
        const fate = Number(actor.system.fate?.value) || 0;
        if (fate <= 0 && tempInfamyAmount(actor) < 1) return ui.notifications.warn("Нет Очков Судьбы/Бесчестья.");
        btnEl.disabled = true;

        // Трата помечена whSkipFateSave: иначе её перехватила бы «Пламенная
        // вера» (Мир-храм) и Очко могло бы «не потратиться». Здесь это
        // осознанная цена способности, а не обычный расход. Временный запас
        // (wdbc-e728, Voice of God и т.п.) уходит первым.
        const spend = await spendFromInfamyPool(actor, 1, "system.fate.value");
        if (!spend) { btnEl.disabled = false; return; }
        await actor.update({
          "system.fate.value": spend.poolValue,
          "system.corruption.value": (Number(actor.system.corruption?.value) || 0) + 1
        }, { whSkipFateSave: true });
        await markRuleUsageUsed(actor, FAITH_FLAG, "scene");
        // Тест пройден — ни Шока, ни потери Командования от провала больше нет.
        await revertFearFailure(actor, ctx.failUndo);
        await markCardOnce(message, FAIL_UNDO_SETTLED_FLAG);

        // Не карточка теста (wdbc-kuun): броска и Порога здесь нет — Очко
        // засчитывает уже проваленный тест Страха как пройденный. Уведомление
        // о трате, поэтому собирается по-прежнему на месте.
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: `<div class="wh-roll-result">
            <div class="roll-header">🕯️ ${esc(ctx.label)} — ${esc(actor.name)}</div>
            <div class="roll-outcome"><span class="roll-success">Тест Страха пройден с 1 степенью успеха</span></div>
            <div class="roll-threshold">Потрачено Очко ${fatePoolLabel(actor)} · Порча +1</div>
          </div>`
        });
      });
    });

    // Холодная Ярость: переброс неудачной попытки выйти из Ярости — раз на карточку (combat/rage-behavior.mjs).
    html.querySelectorAll(".wh-rage-exit-reroll-btn").forEach(btn => {
      if (cardOnceUsed(message, RAGE_EXIT_REROLL_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const done = await runCardOnce(message, RAGE_EXIT_REROLL_CARD_FLAG, () => rerollRageExit(message),
          "Переброс с этой карточки уже сделан.");
        if (done) btn.disabled = true;
      });
    });

    // Верхом на Звере: тест W+0 на свободный выбор цели — одна попытка на карточку-напоминание (combat/rage-behavior.mjs).
    html.querySelectorAll(".wh-riding-beast-btn").forEach(btn => {
      if (cardOnceUsed(message, RIDING_BEAST_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const uuid = btn.closest("[data-actor-uuid]")?.dataset.actorUuid ?? "";
        const done = await runCardOnce(message, RIDING_BEAST_CARD_FLAG, () => rideTheBeast(uuid),
          "Попытка с этой карточки уже была.");
        if (done) btn.disabled = true;
      });
    });

    // «Крайне миролюбив» (Серый Человек, wdbc-gzuf) — карточка-гейт на вход в
    // Ярость до первой атаки по себе: тест Воли−20 или явный отказ.
    html.querySelectorAll(".wh-pacifism-test-btn, .wh-pacifism-refuse-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ctx = message.flags?.["warhammer-dbc"]?.pacifismGate;
        if (!ctx) return;
        const actor = ctx.actorUuid ? await fromUuid(ctx.actorUuid).catch(() => null) : game.actors?.get(ctx.actorId);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Решить может только владелец персонажа (или МИ).");
        }
        btn.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
        if (btn.classList.contains("wh-pacifism-test-btn")) {
          await rollPacifismTest(actor);
        } else {
          ui.notifications.info(`${actor.name} отказывается входить в Ярость.`);
        }
      });
    });

    // Замена кубика на Успехи (стр. 34, wdbc-x1nz.2.49): правит data-damage
    // и подпись соседней .wh-apply-dmg-btn прямо в DOM, без нового броска —
    // combat/attack-card.mjs уже посчитал итог с учётом Экстремального/
    // Выгорания/доп. кубов, здесь только «кубик минус старое, плюс Успехи».
    html.querySelectorAll(".wh-dmg-swap-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const applyBtn = el.closest(".roll-dmg-hit-group")?.querySelector(".wh-apply-dmg-btn");
        if (!applyBtn) return;
        const current = parseInt(applyBtn.dataset.damage) || 0;
        // Лезвия Душ (½) / Беспомощная (×2): замена по сумме до масштаба (rules/die-swap.mjs).
        const next = swappedDamage({ current, pre: ds.pre != null ? Number(ds.pre) : null, die: parseInt(ds.baseDie) || 0,
          successes: parseInt(ds.successes) || 0, double: ds.double === "1", halve: ds.halve === "1" });
        applyBtn.dataset.damage = String(next);
        const b = applyBtn.querySelector("b");
        if (b) b.textContent = String(next);
        el.disabled = true;
        const text = `🎲 Кубик заменён — новый урон ${next}`;
        el.textContent = text;
        await recordDamageOverride(message, html, el, "wh-dmg-swap-btn", { damage: next, text });
      });
    });

    // Искры (Талант Оружейника, rules/gunsmith-talents.mjs::sparksSwap): бросает
    // 2d10 и правит data-damage соседней .wh-apply-dmg-btn в DOM — тем же
    // приёмом, что .wh-dmg-swap-btn выше. «Один раз за атаку»: после клика
    // гасит Искры на всех попаданиях этой карточки.
    html.querySelectorAll(".wh-sparks-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const applyBtn = el.closest(".roll-dmg-hit-group")?.querySelector(".wh-apply-dmg-btn");
        if (!applyBtn) return;
        const roll = await new Roll("2d10").evaluate();
        const rolled = roll.dice?.[0]?.results?.map(r => r.result) ?? [];
        const dice = (el.dataset.dice || "").split(",").map(Number).filter(Number.isFinite);
        const { delta, swaps } = sparksSwap(dice, rolled);
        const current = parseInt(applyBtn.dataset.damage) || 0;
        const next = Math.max(0, current + delta);
        applyBtn.dataset.damage = String(next);
        const b = applyBtn.querySelector("b");
        if (b) b.textContent = String(next);
        const text = swaps.length
          ? `⚡ Искры (2d10: ${rolled.join(", ")}): ${swaps.map(s => `${s.from}→${s.to}`).join(", ")} — новый урон ${next}`
          : `⚡ Искры (2d10: ${rolled.join(", ")}): заменять нечего — урон ${next}`;
        const card = el.closest(".wh-roll-result") ?? html;
        card.querySelectorAll(".wh-sparks-btn").forEach(s => { s.disabled = true; });
        el.textContent = text;
        await recordDamageOverride(message, html, el, "wh-sparks-btn", { damage: next, text, disableCardWide: ".wh-sparks-btn" });
        try {
          await roll.toMessage({ speaker: ChatMessage.getSpeaker?.() ?? {}, flavor: "Искры (Талант Оружейника): 2d10" });
        } catch { /* карточка уже обновлена в DOM; сообщение о броске — прозрачность, не механика */ }
      });
    });

    // Прикрывающий Огонь (Талант Стрелка): кнопка очереди по выбранному бывшему противнику (combat/covering-fire.mjs).
    html.querySelectorAll(".wh-covering-fire-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const d = ev.currentTarget.dataset;
        const { activateCoveringFire } = await import("./combat/covering-fire.mjs");
        await activateCoveringFire(d.actorUuid, d.tokenUuid);
      });
    });

    // Бросок на Бегу (Талант Метания, 3-8318): тест Acrobatics−10 → свободный бросок (combat/running-throw.mjs).
    html.querySelectorAll(".wh-running-throw-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { resolveRunningThrowClick } = await import("./combat/running-throw.mjs");
        if (await resolveRunningThrowClick(el.dataset.actorUuid)) el.disabled = true;
      });
    });

    // Бесплатные выстрелы Талантов Стрелка (Стрельба от Бедра, Огонь с Вытягиванием): кнопка в чате
    // открывает обычное окно атаки в режиме «без ОД» (combat/free-shot.mjs).
    html.querySelectorAll(".wh-free-shot-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const d = ev.currentTarget.dataset;
        const { activateFreeShot } = await import("./combat/free-shot.mjs");
        await activateFreeShot(d.actorUuid, d.kind, d.itemId || "");
      });
    });

    // Применение урона
    [...html.querySelectorAll(".wh-apply-dmg-btn"), ...html.querySelectorAll(".wh-fanatic-redirect-btn")].forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const own = ev.currentTarget.dataset;
        // «Перехват» Фанатиком (attack-card.mjs::fanaticRedirectButtons): число
        // и свойства урона — с главной кнопки «Применить урон» той же группы
        // попадания (там уже учтены Кубик→Успехи/Искры), цель — носитель.
        const mainBtn = own.mirrorHit === "1"
          ? ev.currentTarget.closest(".roll-dmg-hit-group")?.querySelector(".wh-apply-dmg-btn") : null;
        if (own.mirrorHit === "1" && !mainBtn) return ui.notifications.warn("⚠️ Не найдено попадание этой кнопки.");
        const ds = mainBtn ? { ...mainBtn.dataset, forceTarget: own.forceTarget } : own;
        // Щит вне арки (core.json, «Типы Рукопашного Оружия») — галочка
        // рядом с кнопкой (attack-card.mjs::shieldArcCheckbox), тот же приём
        // чтения соседнего DOM, что у .wh-dmg-swap-btn выше в этом файле.
        const shieldOutOfArc = !!ev.currentTarget.closest(".roll-dmg-hit-group")
          ?.querySelector(".wh-shield-out-of-arc-checkbox")?.checked;
        const damageData = {
          rawDamage:    parseInt(ds.damage      || "0"),
          shieldOutOfArc,
          penetration:  parseInt(ds.penetration || "0"),
          damageType:   ds.damageType  || "impact",
          damageSubtype: ds.damageSubtype || "",
          hitLocation:  ds.hitLocation || "Торс",
          side:         ds.vehicleSide || "",   // сторона брони техники (из окна атаки)
          // Кубики урона этого попадания — Почтенному (переброс одного броска урона, combat/venerable.mjs).
          dmgDice:      String(ds.dmgDice || "").split(",").filter(Boolean).map(Number),
          // Масштаб урона до Поглощения (×2/½) — переброс Почтенного считает от суммы до масштаба.
          dmgScale:     ds.dmgScale ? (([pre, dbl, hlv]) => ({ pre: Number(pre) || 0, double: dbl === "1", halve: hlv === "1" }))(String(ds.dmgScale).split(",")) : null,
          weaponName:   ds.weaponName  || "",
          // Урон психосилы — для Пустоты Парии (rules/null-zones.mjs); null — не психосила.
          psychicPowerType: ds.psychic === "1" ? (ds.psyPowerType || "") : null,
          psychicIndirect:  ds.psyIndirect === "1",
          // «Хвост» психосилы (rules/psy-tails.mjs): особое правило попадания и после Ран.
          ...(ds.psyTail ? { psyTail: ds.psyTail, psyPr: parseInt(ds.psyPr || "0"), psyDeg: parseInt(ds.psyDeg || "0"),
            psyItemUuid: ds.psyItemUuid || "", psyFormula: ds.psyFormula || "", psyHeal: ds.psyHeal || "" } : {}),
          // Кровавое Пламя (wdbc-1rno): «убил этим оружием» — deathButtonHtml
          // несёт weaponUuid дальше, module/combat/blood-flame.mjs читает его
          // по клику «Констатировать смерть».
          weaponUuid:   ds.weaponUuid  || "",
          // Моды с зарядом «за попадание» этой атаки (Прометеево Поле, Желоб) — combat/damage.mjs.
          chargeMods:   ds.chargeMods  || "",
          // Техночудо-источник урона (Люминен Вытягивание, combat/luminen-drain.mjs).
          techSource:   ds.techSource  || "",
          attackerName: ds.attacker    || "",
          attackerUuid: ds.attackerUuid || "",
          felling:      parseInt(ds.felling || "0"),
          primitive:    ds.primitive    === "1",
          ignoreShield: ds.ignoreShield === "1",
          // Flush/Spray (05-01): «игнорирует укрытия цели».
          ignoreCover:  ds.ignoreCover  === "1",
          ignoreHandShield: ds.ignoreHandShield === "1",
          // Урон падения (combat/fall-damage.mjs) — броня не учитывается.
          ignoreArmour: ds.ignoreArmour === "1",
          ignoreDomeShields: ds.ignoreDomeShield === "1",
          // Выпад сквозь Сквозной щит (стр. 240, пачка Г п.13).
          ignorePenetratingShields: ds.ignorePenShield === "1",
          // Огонь Души (combat/soulfire.mjs) ставит атрибут, усилив попадание.
          ignoreSubtypeImmunity: ds.ignoreSubtypeImmunity === "1",
          stunManeuver: ds.stunManeuver === "1",
          // Незримая атака (не засечена) — Скользить за Ударами не действует.
          unseen:       ds.unseen === "1",
          // Оппортунист (wdbc-1rno.35): data-opportunist-floor ставит attack-card.mjs,
          // без этой строки damage.mjs всегда брал флэт-1 (приёмка #516).
          opportunistFloor: ds.opportunistFloor === "1",
          warpSoak:     ds.warpSoak     === "1",
          lance:        ds.lance        === "1",
          meltaActive:  ds.melta        === "1",
          sanctified:   ds.sanctified   === "1",
          // Свойства, дающие Орде дополнительные попадания; на прочих целях
          // они не читаются и ни на что не влияют.
          blast:        parseInt(ds.blast || "0"),
          flame:        ds.flame      === "1",
          scatter:      ds.scatter    === "1",
          powerField:   ds.powerField === "1",
          spray:        ds.spray      === "1",
          devastating:  parseInt(ds.devastating || "0"),
          weaponRange:  parseInt(ds.weaponRange || "0"),
          melee:        ds.melee === "1",
          burst:        ds.burst === "1",
          // Corrosive/Crippling/Piercing/Haywire (wdbc-plsf) — применяются в
          // applyDamageToActor (combat/damage.mjs), где уже известны и актор,
          // и место попадания, и непоглощённый урон.
          corrosiveRating: parseInt(ds.corrosive || "0"),
          // Касание Энтропии (wdbc-1rno) — снимает AP ДО расчёта поглощения, в
          // отличие от Разъедающего выше, поэтому едет отдельным числом.
          entropyRating:   parseInt(ds.entropy || "0"),
          // Touch of Pain/Касание Боли (wdbc-1rno): T.b Поглощения этой атаки
          // игнорируется целиком (не только Сверхъест. часть, как у Разящего).
          touchOfPainIgnoreTb: ds.touchOfPain === "1",
          cripplingRating: parseInt(ds.crippling || "0"),
          piercing:        ds.piercing === "1",
          // Haywire(0) — валидный рейтинг («привязан к цели»), поэтому наличие
          // свойства метится пустым/непустым атрибутом, а не самим числом.
          haywireActive:   ds.haywire != null && ds.haywire !== "",
          haywireRating:   parseInt(ds.haywire || "0"),
          haywireDamage2:  ds.haywireDmg2 || "",
          // Мощность поля брошена один раз при атаке (стр. 168: одно поле на всех).
          haywirePower:    ds.haywirePower ? parseInt(ds.haywirePower) : null,
          // Выгорание (Deflagrate X): рейтинг и готовый бросок взрыва (1d10+X) —
          // что именно выгорит, решает applyDamageToActor по AP цели.
          deflagrateRating: parseInt(ds.deflagrate || "0"),
          deflagrateRoll:   parseInt(ds.deflagrateRoll || "0"),
          // Выстрел Насквозь (wdbc-wlwf): применяется в applyDamageToActor —
          // там уже известны AP цели и T.b, из которых и складывается тест
          // «пробило ли» (combat/through-shot.mjs::throughShotPierces).
          throughShot:     ds.throughShot === "1",
          // Куб(ы) Магнитуды Орды (wdbc-gzuf) — цель ещё не была известна на
          // момент броска (карточка Орды применяется позже, кнопкой), поэтому
          // эта часть урона едет отдельным числом: применяется в
          // applyDamageToActor (combat/damage.mjs), где актор-цель уже известен.
          magDiceBonus:    parseInt(ds.magDiceBonus || "0"),
          // Экстремальный Урон (стр. 34, wdbc-x1nz.2.50): «1 непоглощаемого
          // урона», если после Поглощения реального урона не осталось —
          // считается в applyDamageToActor/applyDamageToVehicle.
          hasExtreme:      ds.hasExtreme === "1",
          // Сварщик (rules/gunsmith-talents.mjs): Избирательное попадание Мельтой
          // по технике — доп. Критический Эффект 1d5+1, если дойдёт непоглощённый урон.
          welder:          ds.welder === "1",
          // Часть машины, в которую целился стрелок: туда ляжет Критический Эффект Сварщика.
          welderPart:      ds.welderPart || "",
          // Облучить (rules/gunsmith-talents.mjs): пробитие брони для Rad без удвоения AP цели.
          breachNoDouble:  ds.breachNoDouble === "1",
          // Пробивной Удар (Талант Стрелка): +N к урону, если попадание уводит Раны
          // в минус (rules/gunner-talents.mjs::negativeWoundsBonus).
          negWoundsBonus:  parseInt(ds.negWoundsBonus || "0"),
          // Разрубить (combat/cleave.mjs): это дополнительная атака Таланта — новых не порождает.
          cleaveChild:     ds.cleaveChild === "1",
          // Подрезать Сухожилья (combat/hamstring.mjs): Избирательная атака в Ногу — кнопка в карточке урона.
          hamstring:       ds.hamstring === "1",
          // Жнец (combat/reaper-chain.mjs): удар с Базой «Натиск» — карточка урона предложит продолжить к следующей цели.
          chargeBase:      ds.chargeBase === "1",
          // Окончательная Казнь (combat/final-execution.mjs): удар вооружённым Талантом — убийство даёт Страх (2) на 1 Раунд.
          finalExecution:  ds.finalExecution === "1",
          // Один Из Нас Падёт (combat/one-will-go-down.mjs): цель выведена из строя — карточка урона засчитает 1 Усталости.
          oneWillGoDown:   ds.owgd === "1",
          // Тяжёлый Хук (combat/pugilist-strikes.mjs): после применения урона — кнопка встречного теста S+0 vs S+0.
          haymaker:        ds.haymaker === "1",
          // Карточка, с которой пришёл урон: к ней привязывается итог
          // пробития брони для кнопок Rad/Toxic той же карточки (wdbc-x1nz.2.79).
          sourceMessageId: message?.id ?? "",
          // Номер кнопки на карточке — по нему ГМ применит урон за игрока (combat/damage-relay.mjs).
          cardButton:      [...html.querySelectorAll(".wh-apply-dmg-btn")].indexOf(mainBtn ?? ev.currentTarget),
          // Флак (rules/flak.mjs): цели попавшего броска и id атаки — прямое ли попадание.
          primaryTokens:   String(ds.primaryTokens || "").split(",").filter(Boolean),
          // Могучий Выстрел: прибавка цели в центре шаблона Взрыва (прямое попадание).
          centerBonus:     parseInt(ds.centerBonus || "0"),
          attackId:        ds.attackId || ""
        };
        // «Прячась в Орде»: попадание уже расписано в Орду — цель не выбирается.
        if (ds.forceHorde) {
          const horde = await fromUuid(ds.forceHorde);
          const actor = horde?.actor ?? horde ?? null;
          if (!actor) return ui.notifications.warn("⚠️ Орда, прикрывшая цель, не найдена.");
          return applyCardDamage(actor, damageData);
        }
        // Встречная атака (wdbc-2wy7, Шипы/Цепные Бандольеры, module/combat/
        // counter-attack.mjs): атакующий уже известен на 100% — это тот, кто
        // провёл ЭТУ атаку/промахнулся по владельцу, — не требуем от игрока
        // заново выцеливать его токен на сцене, как у обычного применения
        // урона (тот же приём, что forceHorde выше).
        if (ds.forceTarget) {
          const doc = await fromUuid(ds.forceTarget);
          const actor = doc?.actor ?? doc ?? null;
          if (!actor) return ui.notifications.warn("⚠️ Цель для применения урона не найдена (возможно, удалена).");
          // Цель — токен (атака Орды по нескольким целям): передняя дуга
          // (Плащ) считается так же, как в showApplyDamageDialog.
          if (doc?.documentName === "Token" && doc.object) {
            const attackerToken = await resolveAttackerToken(damageData.attackerUuid);
            damageData.frontArcHit = attackerToken ? isFrontArcHit(doc.object, attackerToken) : false;
          }
          // Перехват Фанатиком: плата (бесплатный раз в Раунд или Реакция) — до применения урона.
          if (own.fanaticUuid) {
            const named = await fromUuid(own.fanaticUuid).catch(() => null);
            if (!named) return ui.notifications.warn("⚠️ Носитель Fanatic не найден.");
            // Урон получает актор токена, и платить обязан он же: у несвязанного токена Реакции и «раз в Раунд»
            // лежат в его дельте, а карточка (особенно старая) могла назвать мирового актора.
            const fanatic = actor !== named && actorIdentityUuids(actor).has(named.uuid) ? actor : named;
            if (!fanatic.isOwner) return ui.notifications.warn("Перехватывает владелец носителя (или МИ).");
            const { payFanaticIntercept } = await import("./combat/fanatic-redirect.mjs");
            const paid = await payFanaticIntercept(fanatic, message);
            if (!paid.ok) return ui.notifications.warn(`${fanatic.name}: нет Реакции — перехват невозможен.`);
            if (!paid.already) ui.notifications.info(paid.free
              ? `Спиной к Спине: ${fanatic.name} перехватывает бесплатно (раз в Раунд).`
              : `${fanatic.name} тратит Реакцию на перехват.`);
          }
          return applyCardDamage(actor, damageData);
        }
        await showApplyDamageDialog(damageData, ds.relayTarget);
      });
    });

    // Раковое Исцеление (wdbc-w8ws): кнопка появляется в чат-карточке
    // безоружной атаки ТОЛЬКО при попадании (attack-dialog.mjs::
    // showAttackDialogNoWeapon, techDef.hitSectionHtml) — эффект не
    // накладывается автоматически сразу по попаданию, у цели должно быть
    // окно кликнуть Уклонение/Парирование первой (см. докстринг apps/
    // cancerous-healing.mjs). Клик может прийти с другого клиента (тот же
    // приём, что у wh-apply-dmg-btn) — резолвит актора/цель заново по uuid.
    html.querySelectorAll(`.${CH_APPLY_BTN_CLASS}`).forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        await applyCancerousHealingFromButton(ds.casterUuid, ds.targetUuid);
      });
    });

    // Кхорнгор Мясник (wdbc-gao07): добавить кубики запаса к урону этого попадания —
    // правится соседняя кнопка «Применить урон» в DOM и прибавка сохраняется в
    // сообщение (persistDamageBoost), как у Огня Души и Смертельной Ловушки.
    html.querySelectorAll(".wh-butcher-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // currentTarget живёт только до первого await — читаем до него.
        const el = ev.currentTarget;
        const attackerUuid = el.dataset.attackerUuid;
        const weaponUuid = el.dataset.weaponUuid;
        const group = el.closest(".roll-dmg-hit-group");
        const applyBtn = group?.querySelector(".wh-apply-dmg-btn");
        const doc = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
        const attacker = doc?.actor ?? doc ?? null;
        if (!attacker?.isOwner) return ui.notifications.warn("Мясник: потратить кубики может владелец атакующего (или МИ).");
        const weapon = weaponUuid ? await fromUuid(weaponUuid).catch(() => null) : null;
        const { addButcherDice } = await import("./combat/beastman-subrace.mjs");
        const res = await addButcherDice(attacker, weapon);
        if (!res) return;
        if (applyBtn) {
          const total = (parseInt(applyBtn.dataset.damage) || 0) + res.total;
          applyBtn.dataset.damage = String(total);
          if (res.extreme) applyBtn.dataset.hasExtreme = "1";
          const label = applyBtn.querySelector("b");
          if (label) label.textContent = String(total);
          // В сообщение: урон по чужому NPC применяет Мастер по своей копии карточки (combat/damage-relay.mjs).
          await persistDamageBoost(applyBtn, { damage: total, ...(res.extreme ? { hasExtreme: true } : {}) });
        }
        el.disabled = true;
        await postTestCard(attacker, {
          icon: "🩸", title: `Кхорнгор Мясник — ${esc(attacker.name)}`,
          lines: [`<div class="roll-dice">+${res.n}d${res.faces}: <b>${res.total}</b>${res.extreme ? " — Экстремальный урон" : ""}</div>`]
        }, { rolls: [res.roll], sound: false });
      });
    });

    // Хирургическая Точность (Медик, 3-dc87): тест Medicae−10 перед уроном
    // Избирательной атаки — прибавка в «Применить урон» и в само сообщение, тест раз на карточку.
    html.querySelectorAll(".wh-surgical-btn").forEach(btn => {
      if (cardOnceUsed(message, "surgicalPrecisionUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const attackerUuid = el.dataset.attackerUuid;
        const applyBtn = html.querySelector(".wh-apply-dmg-btn");
        const doc = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
        const attacker = doc?.actor ?? doc ?? null;
        const { runSurgicalPrecision } = await import("./combat/surgical-precision.mjs");
        await runSurgicalPrecision(attacker, { applyBtn, el, message });
      });
    });

    // Адаптивная Отрава Наги (wdbc-s4ql0): ввести дозу «(яд в клыках)» цели укуса.
    html.querySelectorAll(".wh-fang-venom-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // currentTarget живёт только до первого await — читаем до него.
        const attackerUuid = ev.currentTarget.dataset.attackerUuid;
        const { injectFangVenom } = await import("./apps/naga-traits.mjs");
        await injectFangVenom(attackerUuid);
      });
    });

    // Непослушный скакун: тест удержания в седле из карточки урона скакуна (19.11.2026)
    // Одна попытка на всадника с этой карточки (строка = номер, damage.mjs::unrulySaddleKey).
    html.querySelectorAll(".wh-unruly-saddle-btn").forEach(btn => {
      const key = unrulySaddleKey(Number(btn.dataset.row));
      if (key && cardOnceUsed(message, key)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const uuid = el.dataset.riderUuid;
        const rider = uuid ? (await fromUuid(uuid).catch(() => null)) : null;
        if (!rider) return ui.notifications.warn("⚠️ Всадник не найден (возможно, удалён).");
        if (!rider.isOwner) return ui.notifications.warn(`⚠️ Тест бросает владелец «${rider.name}».`);
        if (!key) return showMountDamageTest(rider);
        el.disabled = true;
        const done = await runCardOnce(message, key, () => showMountDamageTest(rider), "Этот всадник уже проходил тест удержания с этой карточки.");
        if (!done) el.disabled = cardOnceUsed(message, key);
      });
    });

    // Извлечение снаряда Проникающего (wdbc-plsf)
    html.querySelectorAll(".wh-piercing-extract-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const actor = ds.actorUuid ? (await fromUuid(ds.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Актор не найден (возможно, удалён).");
        await extractPiercingWound(actor, ds.armorKey);
      });
    });

    // Триггер раны Калечащего — «оба ОД в Ход на физ. действия» (wdbc-plsf)
    html.querySelectorAll(".wh-crippling-trigger-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const actor = ds.actorUuid ? (await fromUuid(ds.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Актор не найден (возможно, удалён).");
        await applyCripplingTrigger(actor, parseInt(ds.rating || "0"), ds.location || "", ds.damageType || "");
      });
    });

    // Поглощение варп-урона Болью (Друкхари, wdbc-7as8) — число уже в карточке
    // атаки (тот же data-damage, что у соседней «Применить урон»), не нужно
    // перепечатывать его в диалог openPainSoulBurnDialog руками.
    html.querySelectorAll(".wh-pain-absorb-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = requireControlledActor("⚠️ Выберите токен персонажа, поглощающего урон Болью!");
        if (!actor) return;
        if (!actor.system?.painActive) {
          return ui.notifications.warn("⚠️ У выбранного персонажа нет Очков Боли (Через Боль).");
        }
        await absorbPainDamage(actor, parseInt(ev.currentTarget.dataset.damage || "0"));
      });
    });

    // Верховое попадание (wdbc-7as8) — бросок атаки уже в карточке, кнопка
    // передаёт его в resolveHitAllocation вместо ручного «по коню/по всаднику».
    html.querySelectorAll(".wh-mount-hit-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const roll = ev.currentTarget.dataset.roll;
        const unseen = ev.currentTarget.dataset.unseen === "1";
        const attack = ev.currentTarget.dataset.attack || "";
        const actor = requireControlledActor("⚠️ Выберите токен цели верхом на сцене!");
        if (!actor) return;
        if (!actor.system?.mount?.uuid) {
          return ui.notifications.warn("⚠️ Выбранный персонаж не верхом.");
        }
        await resolveHitAllocation(actor, roll, { unseen, attack });
      });
    });

    // Шаблон зоны поражения (Взрывное/Распыление) — размещение мышью
    // (module/combat/templates.mjs). Без Linger — разовый эфемерный Region:
    // накрытые токены становятся целями, дальше «Применить урон» → «Всем»
    // как обычно. С Linger (data-linger) — персистентный Region с зоной
    // «Остаётся» (module/regions/linger-zone.mjs): попадание применяется
    // САМО, на каждого впервые-за-ход внутри, следующие N раундов — ничего
    // больше нажимать не нужно.
    html.querySelectorAll(".wh-place-template-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const meters = parseFloat(ds.meters) || 0;
        if (meters <= 0) return ui.notifications.warn("⚠️ У оружия не задан радиус/дальность зоны.");
        const px = pxPerMeter();
        const isCone = ds.shape === "cone";
        const shape = isCone ? sprayConeShape(meters, px) : blastCircleShape(meters, px);

        // Прометиевая Завеса (боеприпас, core стр. 171): «Smoke на весь шаблон огнемёта» — дымовая зона той же формы.
        // Зовётся и для зоны «Остаётся» (у всех огнемётов Linger), и для разового шаблона.
        const placePromethiumVeil = async region => {
          if (!(isCone || ds.torrentMax) || !ds.itemUuid) return;
          const w = await fromUuid(ds.itemUuid).catch(() => null);
          const veilAmmo = w?.system?.loadedAmmoId ? w.actor?.items?.get(w.system.loadedAmmoId) : null;
          if (veilAmmo?.flags?.["warhammer-dbc"]?.promethiumVeil) {
            const sh = region.shapes?.[0];
            const shapeData = typeof sh?.toObject === "function" ? sh.toObject() : { ...sh };
            const { createSmokeZone } = await import("./regions/difficult-terrain.mjs");
            await createSmokeZone(shapeData, `${veilAmmo.name}`.slice(0, 80), { sceneId: canvas.scene.id });
          }
        };

        // Linger (X) — X раундов числом либо кубиком («1d5», Дары Одержимого
        // «Демоническое Дыхание»/«Демоническая Артиллерия»): кубик бросается
        // один раз, здесь, и виден в чате — игроку не нужно помнить, сколько выпало.
        const lingerSpec = String(ds.linger || "").trim();
        // «?» — бессрочная зона Вихревой/нанитов (стр. 187–188); формула («Cor.b») — от стрелка.
        const lingerEndless = isEndlessLinger(lingerSpec);
        const lingerFormula = !lingerEndless && !isDiceRating(lingerSpec) && lingerSpec !== "" && !Number.isFinite(Number(lingerSpec));
        const lingerOn = lingerEndless || lingerFormula || isDiceRating(lingerSpec) || (parseInt(lingerSpec) || 0) > 0;
        // Лабиринт Пламени (rules/fire-dance.mjs): стрелок с Талантом бросает дважды и выбирает.
        const lingerShooter = ds.attackerUuid ? await fromUuid(ds.attackerUuid).catch(() => null) : null;
        const fireMaze = hasFireMaze(lingerShooter?.actor ?? lingerShooter);
        const rollLingerDice = async formula => {
          const lingerRoll = new Roll(formula);
          await lingerRoll.evaluate();
          const second = fireMaze ? await new Roll(formula).evaluate() : null;
          await lingerRoll.toMessage({
            speaker: ChatMessage.getSpeaker?.() ?? {},
            flavor: `☁️ Остаётся (${formula}) — сколько раундов держится зона «${ds.weaponName || "оружия"}»`
              + (second ? `<br>🔥 Лабиринт Пламени: второй бросок — <b>${second.total}</b>, стрелок выбирает` : "")
          });
          if (!second || second.total === lingerRoll.total) return lingerRoll.total;
          return pickFireMazeRounds(lingerRoll.total, second.total);
        };
        const lingerShooterActor = lingerShooter?.actor ?? lingerShooter;
        const rounds = (lingerOn && game.combat && !lingerEndless)
          ? await resolveLingerRounds(lingerSpec, rollLingerDice, mechRollData(lingerShooterActor)) : 0;
        if (lingerOn && !game.combat) return ui.notifications.warn("⚠️ Зона «Остаётся» отсчитывает раунды боя — начните бой.");
        // Формула стрелка вышла на 0 (Чёрный Дым при Cor.b 0): зона не остаётся, но выстрел есть — разовый шаблон ниже.
        if (lingerOn && !lingerEndless && rounds <= 0) ui.notifications.info(`Остаётся (${lingerSpec}) у стрелка — 0 ходов: шаблон разовый.`);
        if (lingerOn && (lingerEndless || rounds > 0)) {
          if (lingerFormula) await ChatMessage.create({ speaker: ChatMessage.getSpeaker?.() ?? {}, content: `<div class="wh-roll-result"><div class="roll-outcome">☁️ Остаётся (${lingerSpec}) — зона «${ds.weaponName || "оружия"}» держится <b>${rounds}</b> ход(а/ов) стрелка.</div></div>` });
          const damageData = {
            rawDamage:    parseInt(ds.damage      || "0"),
            penetration:  parseInt(ds.penetration || "0"),
            damageType:   ds.damageType  || "impact",
            damageSubtype: ds.damageSubtype || "",
            hitLocation:  ds.hitLocation || "Торс",
            weaponName:   ds.weaponName  || "",
            attackerName: ds.attacker    || "",
            attackerUuid: ds.attackerUuid || "",
            // itemUuid — не для applyDamageToActor (её не читает), а чтобы
            // LingerZoneBehaviorType мог звать Automated Animations на каждое
            // попадание зоны (module/regions/linger-zone.mjs).
            itemUuid:     ds.itemUuid || "",
            felling:      parseInt(ds.felling || "0"),
            primitive:    ds.primitive    === "1",
            ignoreShield: ds.ignoreShield === "1",
            ignoreCover:  ds.ignoreCover  === "1",
            ignoreHandShield: ds.ignoreHandShield === "1",
            ignoreDomeShields: ds.ignoreDomeShield === "1",
            ignorePenetratingShields: ds.ignorePenShield === "1",
            stunManeuver: ds.stunManeuver === "1",
            warpSoak:     ds.warpSoak     === "1",
            lance:        ds.lance        === "1",
            sanctified:   ds.sanctified   === "1",
            powerField:   ds.powerField   === "1",
            corrosiveRating: parseInt(ds.corrosive || "0"),
            entropyRating:   parseInt(ds.entropy || "0"),
            touchOfPainIgnoreTb: ds.touchOfPain === "1",
            cripplingRating: parseInt(ds.crippling || "0"),
            piercing:        ds.piercing === "1",
            haywireActive:   ds.haywire != null && ds.haywire !== "",
            haywireRating:   parseInt(ds.haywire   || "0"),
            haywirePower:    ds.haywirePower ? parseInt(ds.haywirePower) : null,
            haywireDamage2:  ds.haywireDmg2 || "",
            throughShot:     ds.throughShot === "1",
            // Облако газа (LINGER_MODES.gas): свойства «при пробитии» для кнопок по вошедшему.
            ...(ds.gasProps ? { gasProps: JSON.parse(ds.gasProps) } : {}),
            // Зона от психосилы — тоже психосила (Пустота Парии, иммунитеты Daemonic).
            ...(ds.psychic === "1" ? { psychicPowerType: ds.psyPowerType || "", psychicIndirect: ds.psyIndirect === "1" } : {})
          };
          // Y кубиком («1d10», «1d5») бросается на каждое смещение, а не один раз.
          const driftFormula = isDiceRating(String(ds.lingerDrift || "")) ? String(ds.lingerDrift).trim() : "";
          const drift = driftFormula ? 0 : (parseFloat(ds.lingerDrift || "0") || 0);
          const lingerMode = Object.values(LINGER_MODES).includes(ds.lingerMode) ? ds.lingerMode : "";
          // Гравитонное Ружьё (стр. 171): Linger И Graviton — та же зона ещё и тает
          // на 1 м за Ход стрелка и служит Трудным Ландшафтом−30 (regions/graviton-zone.mjs).
          const gravExtra = (ds.graviton === "1" && !isCone) ? gravitonBehaviors(ds.attackerUuid || "", meters) : [];
          // Борей: остающийся шаблон — Трудный Ландшафт.
          if (parseInt(ds.psyTerrain || "0")) gravExtra.push({ name: `Трудный ландшафт (${ds.psyTerrain})`, type: DIFFICULT_TERRAIN_TYPE, system: { extraMod: parseInt(ds.psyTerrain) } });
          // Поток на огнемёте с Linger (Assault Flamer, Dragon's Breath): дальность и видимость
          // сверяются до создания зоны — снести созданную игрок не может (её ставит ГМ).
          const region = await placeLingerZone(shape, damageData, rounds, drift,
            ds.weaponName || "Остаётся", isCone ? null : meters, gravExtra,
            { endless: lingerEndless, driftFormula, mode: lingerMode, radiusMeters: isCone ? 0 : meters,
              prepare: async full => !(ds.torrentMax && await _torrentPlacementRefused(full, ds, px)) });
          if (!region) return; // отменено (ПКМ, Поток) или ставить некому
          if (ds.pyromaniac === "1") await igniteCoversUnderTemplate(region, { attackerName: ds.attacker || "" });
          await placePromethiumVeil(region);
          if (lingerMode === LINGER_MODES.nanite) {
            await ChatMessage.create({ speaker: { alias: "Система" }, content: `<div class="wh-roll-result"><div class="roll-outcome">🦠 Наниты «${ds.weaponName || "Репликатор"}»:
              каждый ход стрелка смещаются на ${driftFormula || drift} м и растут на 1 м; на 5 м делятся надвое.</div>${naniteButtonsHtml(damageData, region.uuid)}</div>` });
          }
          ui.notifications.info(lingerEndless
            ? (lingerMode === LINGER_MODES.vortex
              ? "Портал Вихревой размещён: смещается 1d10 м каждый ход бросившего, пока кубики не совпадут."
              : `Зона «${ds.weaponName || "Остаётся"}» размещена без срока.`)
            : `Зона «Остаётся» размещена на ${rounds} ход(а/ов) стрелка`
              + `${(drift > 0 || driftFormula) ? ` — дрейфует на ${driftFormula || drift}м каждый ход` : ""} — попадание применяется автоматически.`);
          return;
        }

        // Гравитонное (wdbc-wlwf) — персистентная зона, что тает 1м/ход
        // стрелка + Трудный Ландшафт−30 (module/regions/graviton-zone.mjs).
        // Начальное попадание — как у обычного Взрывного: накрытые токены
        // становятся целями, дальше «Применить урон» → «Всем» вручную.
        if (ds.graviton === "1") {
          if (!game.combat) return ui.notifications.warn("⚠️ Гравитонная зона отсчитывает раунды боя — начните бой.");
          const result = await placeGravitonZone(shape, meters, ds.attackerUuid || "", ds.weaponName || "Гравитонное");
          if (!result) return; // ГМ отменил размещение (ПКМ)
          if (result.tokens.length) targetTokens(result.tokens);
          ui.notifications.info(result.tokens.length
            ? `Отмечено целей: ${result.tokens.length}. Дальше — «Применить урон» → «Всем».`
            : "В зоне шаблона никого нет.");
          triggerBlastAnimation({
            attackerUuid: ds.attackerUuid, itemUuid: ds.itemUuid,
            tokens: result.tokens, region: result.region
          });
          return;
        }

        // Выдержанный Взрыв (Питати, combat/pitati.mjs): точка разряда уже вычислена — «в 1 м позади цели»,
        // зона ставится туда сама, без мыши.
        const timedAt = isCone ? null : await takeTimedExplosionPoint(ds.attackerUuid, ds.itemUuid || "");
        if (timedAt) {
          const tokens = tokensInCircle(timedAt, shape.radius);
          if (!tokens.length) return ui.notifications.info("Выдержанный Взрыв: в зоне позади цели никого нет.");
          targetTokens(tokens);
          return ui.notifications.info(`Выдержанный Взрыв: отмечено целей ${tokens.length}. Дальше — «Применить урон» → «Всем».`);
        }

        // Взрывное (не Спрей) — сфера-приближение: вертикальный охват = тот же
        // радиус, что и горизонтальный (wdbc-x1nz.2). Спрей — конус, охват по
        // высоте не ограничиваем (см. комментарий у placeAttackTemplate).
        const result = await placeAttackTemplate(shape, ds.weaponName || "Зона поражения", isCone ? null : meters);
        if (!result) return; // ГМ отменил размещение (ПКМ)
        // Поток: шаблон не дальше удвоенной дальности огнемёта и в прямой видимости стрелка.
        // Размещение интерактивное (core), ограничить курсор нельзя — проверяем после и отказываем.
        if (ds.torrentMax && await _torrentPlacementRefused(result.region, ds, px)) return;
        // Пироман (Spray + Flame): укрытия под шаблоном загораются — раньше, чем
        // «никого нет» заканчивает обработку: пустое поле с бочками тоже горит.
        if (ds.pyromaniac === "1") await igniteCoversUnderTemplate(result.region, { attackerName: ds.attacker || "" });
        await placePromethiumVeil(result.region);
        // Шторм Перемен, Тяжесть Мира: область становится Трудным Ландшафтом.
        if (parseInt(ds.psyTerrain || "0")) {
          const sh = result.region.shapes?.[0];
          const { createTerrainZone } = await import("./regions/difficult-terrain.mjs");
          await createTerrainZone(typeof sh?.toObject === "function" ? sh.toObject() : { ...sh }, parseInt(ds.psyTerrain), ds.weaponName || "", { sceneId: canvas.scene.id });
        }
        // Эгида Воли (rules/aegis-of-will.mjs): псайкер снимает до ½PR накрытых с площадной психосилы.
        if (result.tokens.length) result.tokens = await offerAegisExclusion(ds.attackerUuid, ds.itemUuid, result.tokens);
        if (!result.tokens.length) {
          ui.notifications.info("В зоне шаблона никого нет.");
          return;
        }
        targetTokens(result.tokens);
        ui.notifications.info(`Отмечено целей: ${result.tokens.length}. Дальше — «Применить урон» → «Всем».`);
        triggerBlastAnimation({
          attackerUuid: ds.attackerUuid, itemUuid: ds.itemUuid,
          tokens: result.tokens, region: result.region
        });
      });
    });

    // Темпормортис (combat/tempormortis.mjs): цель тратит заряд — атакующий замедлен.
    html.querySelectorAll(".wh-tempormortis-btn").forEach(btn => {
      if (message && cardOnceUsed(message, "tempormortisUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const { useTempormortis } = await import("./combat/tempormortis.mjs");
        const run = async () => !!(await useTempormortis({ holderUuid: ds.holderUuid || "", attackerUuid: ds.attackerUuid || "" }));
        if (message) await runCardOnce(message, "tempormortisUsed", run, "Темпормортис на эту атаку уже потрачен.");
        else await run();
      });
    });

    // Огнетушитель (combat/extinguisher.mjs): конус струи гасит пламя в нём.
    html.querySelectorAll(".wh-extinguish-spray-btn").forEach(btn => {
      if (message && cardOnceUsed(message, "extinguisherSprayed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const { placeExtinguisherSpray } = await import("./combat/extinguisher.mjs");
        const run = async () => !!(await placeExtinguisherSpray({ meters: parseFloat(ds.meters) || 5, attackerUuid: ds.attackerUuid || "", weaponName: ds.weaponName || "Огнетушитель" }));
        // Одна струя на выстрел: повторное нажатие не тушит новое пламя без действия и заряда.
        if (message) await runCardOnce(message, "extinguisherSprayed", run, "Струя с этой атаки уже была.");
        else await run();
      });
    });

    // Дымовая завеса (свойство Smoke, wdbc-wlwf) — не накрывает целей, просто
    // включает готовую галочку «Дым» Трудного Ландшафта на новой зоне
    // (module/regions/difficult-terrain.mjs::placeSmokeZone).
    html.querySelectorAll(".wh-place-smoke-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const meters = parseFloat(ds.meters) || 0;
        if (meters <= 0) return ui.notifications.warn("⚠️ У оружия не задан радиус дымовой завесы.");
        const shape = blastCircleShape(meters, pxPerMeter());
        const region = await placeSmokeZone(shape, ds.weaponName || "Дым");
        if (!region) return; // ГМ отменил размещение (ПКМ)
      });
    });

    // Дуга (свойство Arc, wdbc-wlwf) — ГМ выбирает (control) уже поражённый
    // токен на сцене, скрипт ищет ближайшего ДРУГОГО в 5м (кроме самого
    // стрелка) и сразу применяет к нему Y(El) Dmg, Pen Y (module/combat/arc.mjs).
    // Остаток дуг из флагов сообщения (пачка Г п.12): «осталась 1 из 2» / «израсходованы».
    const arcTail = btn => btn.textContent.replace(/^\s*⚡ Дуга(?: ×\d+)?:\s*/, "").trim();
    const arcPaint = (btn, used) => {
      const st = arcButtonState(btn.dataset.arcTotal, used, btn.dataset.arcTail || "");
      btn.textContent = st.label;
      btn.dataset.arcLeft = String(st.left);
      btn.disabled = st.disabled;
    };
    // Поражённые дугами по исходной цели — во флаге сообщения (чужая карточка — локально).
    const arcHitMap = () => message?.getFlag?.("warhammer-dbc", ARC_HITS_FLAG) ?? _arcHitsLocal.get(message?.id) ?? {};
    html.querySelectorAll(".wh-arc-btn[data-arc-total]").forEach(btn => {
      btn.dataset.arcTail = arcTail(btn);
      const used = message ? arcUsedCount(k => cardOnceUsed(message, k)) : 0;
      if (used > 0) arcPaint(btn, used);
    });
    html.querySelectorAll(".wh-arc-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const button = ev.currentTarget;
        const ds = button.dataset;
        // Цепная дуга (wdbc-3hgd0) несёт свой исходный токен — поражённого
        // предыдущей дугой; первичная ждёт, что ГМ выберет поражённую цель.
        const primaryToken = ds.originTokenId
          ? canvas.tokens?.get(ds.originTokenId)
          : canvas.tokens?.controlled?.[0];
        if (!primaryToken?.actor) return ui.notifications.warn("⚠️ Выберите токен поражённой цели на сцене!");
        const attackerActor = ds.attackerUuid ? await fromUuid(ds.attackerUuid).catch(() => null) : null;
        const attackerToken = attackerActor?.getActiveTokens?.(false)?.[0] ?? null;
        // Книга (Arc (X/Y)): «исключая атакующего и персонажей, что уже
        // получали попадание от дуги с этой цели» — список поражённых дугами
        // этой атаки едет на кнопке и растёт с каждой дугой.
        // Основная кнопка: плюс поражённые прошлыми дугами с ЭТОЙ цели (флаг сообщения).
        const fromCard = ds.originTokenId ? [] : arcHitsFor(arcHitMap(), primaryToken.id);
        const hitIds = new Set([...parseArcHitIds(ds.arcHit), ...fromCard, primaryToken.id]);
        const candidates = canvas.tokens.placeables.filter(t =>
          t !== primaryToken && t !== attackerToken && !hitIds.has(t.id));
        const target = findArcTarget(primaryToken, candidates, 5);
        if (!target?.actor) return ui.notifications.info("⚡ В радиусе 5м от цели никого нет — Дуга не сработала.");
        // wdbc-wv8u: rating2 «Y» может быть дайс-формулой («2d10», книжное
        // «Arc(6/2d10)») — бросается по-честному; голое число — как раньше.
        // Бонус характеристики стрелка в Y (Электродуга: «Arc (7/2d10+T.b)»,
        // wdbc-rmrm9) — подставляется до броска, Roll() «T.b» не понимает.
        const arcFormula = resolveCharFormula(ds.arcDamage || "0",
          attackerActor?.system?.characteristics, attackerActor?.system?.corruptionBonus ?? 0);
        const isDiceArc  = !/^\s*\d+\s*$/.test(arcFormula);
        const arcRoll    = isDiceArc ? await new Roll(arcFormula).evaluate() : null;
        const arcDamage  = isDiceArc ? arcRoll.total : (parseInt(arcFormula) || 0);
        // Пробитие: по книге у Дуги Pen 0; своё — у свойства «Пробитие дуг» (data-arc-pen) и Электродуги Best.Q.
        const arcPen = ds.arcPen !== undefined && ds.arcPen !== "" ? Number(ds.arcPen) || 0 : 0;
        hitIds.add(target.id);
        button.dataset.arcHit = [...hitIds].join(",");
        if (!ds.originTokenId && message) {
          const nextHits = arcHitsWith(arcHitMap(), primaryToken.id, target.id);
          _arcHitsLocal.set(message.id, nextHits);
          if (message.isOwner) await message.setFlag("warhammer-dbc", ARC_HITS_FLAG, nextHits);
        }
        // Несколько дуг одной атаки (кубы X+): кнопка гаснет, когда отработаны все;
        // у основной кнопки остаток живёт во флагах сообщения (пачка Г п.12).
        if (ds.arcTotal !== undefined && message) {
          const used = arcUsedCount(k => cardOnceUsed(message, k));
          await markCardOnce(message, arcUsedKey(used));
          arcPaint(button, used + 1);
        } else if (ds.arcLeft !== undefined) {
          const left = Math.max(0, (Number(ds.arcLeft) || 1) - 1);
          button.dataset.arcLeft = String(left);
          if (left <= 0) button.disabled = true;
        }
        await applyDamageToActor(target.actor, {
          rawDamage: arcDamage, penetration: arcPen, damageType: "energy", damageSubtype: "electrical", hitLocation: "Торс",
          weaponName: ds.weaponName || "", attackerName: ds.attacker || "", attackerUuid: ds.attackerUuid || ""
        });
        // Цепная дуга (Электродуга Best.Q, wdbc-3hgd0): сами дуги несут Arc
        // (X/Y) — за каждый кубик X+ на уроне этой дуги новая дуга от
        // поражённого ею, не по уже поражённым дугами этой атаки.
        const chainN = arcRoll
          ? chainArcCount(arcRoll.dice.flatMap(d => d.results.map(r => r.result)), ds.arcChainRating) : 0;
        const chainBtns = Array.from({ length: chainN }, () => `
          <button class="wh-arc-btn" type="button"
            data-arc-damage="${esc(ds.arcChainDamage || "")}" data-weapon-name="${esc(ds.weaponName || "")}"
            data-attacker="${esc(ds.attacker || "")}" data-attacker-uuid="${esc(ds.attackerUuid || "")}"
            data-origin-token-id="${esc(target.id)}" data-arc-hit="${esc([...hitIds].join(","))}"
            ${ds.arcPen !== undefined ? `data-arc-pen="${esc(ds.arcPen)}"` : ""}
            data-arc-chain-rating="${esc(ds.arcChainRating || "")}" data-arc-chain-damage="${esc(ds.arcChainDamage || "")}">
            ⚡ Цепная дуга от ${esc(target.name)}
          </button>`).join("");
        if (isDiceArc || chainBtns) {
          await ChatMessage.create(ChatMessage.applyRollMode({
            speaker: ChatMessage.getSpeaker({ actor: target.actor }),
            content: `
              <div class="wh-roll-result">
                <div class="roll-header">${rollIcon("spark", "#c98bff")}⚡ Дуга (${esc(arcFormula)}) → ${esc(target.name)}</div>
                <div class="roll-outcome">Урон: <b>${arcDamage}</b>(El) Pen ${arcPen}</div>
                ${chainBtns}
              </div>`,
            rolls: arcRoll ? [arcRoll] : [],
            sound: CONFIG.sounds.dice
          }, game.settings.get("core", "rollMode")));
        }
        ui.notifications.info(`⚡ Дуга поразила ${target.name}.`);
      });
    });

    // Выстрел Насквозь (wdbc-wlwf) — пробитие уже определено (damage.mjs),
    // здесь только геометрия «следующей цели по линии огня»
    // (module/combat/through-shot.mjs::findThroughShotTarget): находит и
    // сразу отмечает целью, дальше новый бросок урона (со снижением) и
    // «Применить урон» — вручную, как и раньше.
    html.querySelectorAll(".wh-through-shot-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const attackerToken = ds.attackerUuid
          ? (await fromUuid(ds.attackerUuid).catch(() => null))?.getActiveTokens?.(false)?.[0] : null;
        const targetActor  = ds.targetUuid ? await fromUuid(ds.targetUuid).catch(() => null) : null;
        const targetToken  = targetActor?.getActiveTokens?.(false)?.[0];
        if (!attackerToken || !targetToken) {
          return ui.notifications.warn("⚠️ Нет токена стрелка или пробитой цели на сцене — геометрию посчитать не из чего.");
        }
        const candidates = canvas.tokens.placeables.filter(t => t.actor && t !== attackerToken && t !== targetToken);
        const next = findThroughShotTarget(attackerToken, targetToken, candidates);
        if (!next) return ui.notifications.info("🎯 Позади цели по линии огня никого нет.");
        canvas.tokens.setTargets([next.id]);
        ui.notifications.info(`🎯 Выстрел Насквозь: следующая цель — ${next.name}. Бросьте урон со снижением и примените обычной кнопкой.`);
      });
    });

    // Психологический тест Орды: массивные потери, Страх, Запугивание.
    html.querySelectorAll(".wh-horde-psych-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const horde = ds.hordeUuid ? await fromUuid(ds.hordeUuid).catch(() => null) : game.actors.get(ds.hordeId);
        if (!horde) return ui.notifications.warn("⚠️ Орда не найдена.");
        await rollHordePsychTest(horde, ds.kind || "massDamage",
          { mod: parseInt(ds.mod || "0") });
      });
    });

    // Применение эффектов особых свойств оружия к цели
    html.querySelectorAll(".wh-wprop-apply-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // Shift — ГМ накладывает эффект «при пробитии» вручную, минуя
        // проверку пробития (wdbc-x1nz.2.79): урон применён мимо системы и т.п.
        await _applyWeaponPropEffect(ev.currentTarget.dataset, { messageId: message?.id ?? "", force: ev.shiftKey });
      });
    });

    // Пилюли распознанных крит-эффектов/Шока (wdbc-xql6) — цель уже известна
    // по data-actor-uuid (та же, что несла карточку урона/теста Страха),
    // поэтому в отличие от wh-wprop-apply-btn выше не нужен выбор токена.
    // Урон в Характеристики (крит-строка — у цели карточки, психосила — у
    // выделенного токена): combat/char-damage-button.mjs, task-174e/task-5820.
    // Срок срочной активации с продлением (Боевая форма Вампира, #595):
    // «Вернуться» / «Потратить 3 Жажды» — apps/item-activation.mjs.
    html.querySelectorAll(".wh-activation-renew-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const item = await fromUuid(ds.itemUuid || "").catch(() => null);
        if (!item) return ui.notifications.warn("Предмет не найден.");
        if (!item.isOwner) return ui.notifications.warn("Выбор делает владелец персонажа или МИ.");
        const { resolveActivationRenew } = await import("./apps/item-activation.mjs");
        await resolveActivationRenew(item, ds.choice);
      });
    });

    // Эффекты Феноменов и Варп-Прорывов (core-5 п.6, combat/psy-phen-fx.mjs).
    html.querySelectorAll(".wh-psyfx-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // Номер кнопки — до первого await: ev.currentTarget после него уже null.
        const idx = [...html.querySelectorAll(".wh-psyfx-btn")].indexOf(ev.currentTarget);
        const ds = ev.currentTarget.dataset;
        let fx; try { fx = JSON.parse(ds.fx || "{}"); } catch { return; }
        const doc = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
        const psyker = doc?.actor ?? doc;
        if (!psyker) return ui.notifications.warn("Псайкер карточки не найден.");
        const selected = (canvas.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
        const { runPhenFx } = await import("./combat/psy-phen-fx.mjs");
        // Раз с карточки на тот же набор целей (Sahara 8-core п.6): Порча/урон ритуала
        // повторным кликом не начисляются дважды; на другую цель кнопка по-прежнему работает.
        const who = (selected.length ? selected : [psyker]).map(a => a.uuid ?? a.id).sort().join(",");
        await runCardOnce(message, `psyfx${idx}:${who}`, async () => { await runPhenFx(fx, psyker, selected); return true; },
          "Этот эффект с карточки уже применён к этим целям.");
      });
    });

    // Демоническое Владычество после Призыва (core-8 п.1.4): встречный W vs W
    // против отмеченных (T) демонов, модификаторы ритуала — в data-mods.
    html.querySelectorAll(".wh-dominion-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const doc = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
        const actor = doc?.actor ?? doc;
        if (!actor) return ui.notifications.warn("Ритуалист карточки не найден.");
        if (!actor.isOwner) return ui.notifications.warn("Владычество проводит сам Ритуалист (его владелец или МИ).");
        let mods = []; try { mods = JSON.parse(ds.mods || "[]"); } catch { mods = []; }
        const { rollDemonicDominion, targetedDemons } = await import("./apps/demonic-dominion.mjs");
        // «Сразу после призыва… за свободное действие» — один раз с карточки (повтор — уже без бонусов ритуала).
        await runCardOnce(message, "dominionRolled", async () => {
          const res = await rollDemonicDominion(actor, targetedDemons(), { mods: Array.isArray(mods) ? mods : [] });
          return res.results.length > 0;
        }, "Владычество с этой карточки уже проведено.");
      });
    });

    // Провал ритуала Проклятья (core-8 п.1.3, «Что Посеешь…»): Ритуалист
    // проходит Scholastic Lore (Occult) −20, чтобы перенаправить проклятье на
    // ассистента. Кнопка — apps/ritual-cast.mjs::ritualFailure.
    html.querySelectorAll(".wh-ritual-curse-redirect").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const doc = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
        const actor = doc?.actor ?? doc;
        if (!actor) return ui.notifications.warn("Ритуалист карточки не найден.");
        const { rollSkillCard } = await import("./combat/astartes-elite-ui.mjs");
        await rollSkillCard(actor, {
          group: "scholasticLore", spec: /^(occult|оккультизм)$/i, mod: -20,
          icon: "🎲", title: "Перенаправить проклятье",
          success: `Проклятье падает на ассистента по выбору Ритуалиста (${esc(ds.assistants || "ассистенты")})`,
          failure: "Проклятье остаётся на Ритуалисте"
        });
      });
    });

    html.querySelectorAll(".wh-char-dmg-btn").forEach(btn => {
      if (btn.closest(".wh-dance-of-pain") && cardOnceUsed(message, "danceOfPainUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        // Танец Боли (rules/dance-of-pain.mjs): кнопка внутри его блока — «раз в Ход» у атакующего.
        const danceAttackerUuid = el.closest(".wh-dance-of-pain")?.dataset.actorUuid || "";
        const doc = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
        const actor = ds.actorUuid ? (doc?.actor ?? doc) : requireControlledActor("⚠️ Выберите токен цели на сцене!");
        if (!actor) return;
        if (!actor.isOwner) {
          // Цель чужая (пленник ГМа на карточке Пытки и т.п., QA прогон 33): урон бросает и пишет ГМ.
          // Инициатор — свой персонаж игрока (его владение сверяет ГМ).
          if (danceAttackerUuid) return ui.notifications.warn("Нанести урон может владелец цели (или МИ).");
          const initiator = game.user?.character ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;
          if (!initiator?.isOwner) return ui.notifications.warn("Выберите своего персонажа (токен) — урон чужой цели записывает МИ.");
          const { writeToTarget } = await import("./combat/gm-relay.mjs");
          const sent = await writeToTarget(actor, { kind: "charDamage", keys: String(ds.keys || "").split(",").filter(Boolean),
            formula: ds.formula || "", amount: ds.amount === "" || ds.amount == null ? null : Number(ds.amount),
            permanent: ds.permanent === "1", source: String(ds.source || "").slice(0, 80),
            untilHours: Number(ds.untilHours) || 0, lock: ds.lock || "" }, initiator);
          if (sent) { el.disabled = true; ui.notifications.info(`Урон в Характеристику ${actor.name} записывает МИ.`); }
          return;
        }
        const apply = () => applyCharDamageButton(actor, {
          keys: String(ds.keys || "").split(",").filter(Boolean), formula: ds.formula || "",
          amount: ds.amount === "" ? null : Number(ds.amount), permanent: ds.permanent === "1", source: ds.source || "",
          untilHours: Number(ds.untilHours) || 0, lock: ds.lock || ""
        });
        if (!danceAttackerUuid) { el.disabled = true; return apply(); }
        // Танец Боли: один урон с карточки (флаг сообщения), метка «раз в Ход» — атакующему,
        // даже если жмёт владелец цели, а не атакующего (запись через ГМа).
        const done = await runCardOnce(message, "danceOfPainUsed", async () => {
          await apply();
          const atk = await fromUuid(danceAttackerUuid).catch(() => null);
          const atkActor = atk?.actor ?? atk;
          if (atkActor) await updateOrRelay(atkActor, { "flags.warhammer-dbc.danceOfPainThisTurn": true });
          return true;
        }, "Танец Боли с этой карточки уже применён.");
        if (done) el.disabled = true;
      });
    });

    html.querySelectorAll(".wh-crit-apply-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const actor = await fromUuid(ds.actorUuid).catch(() => null);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Наложить состояние может владелец цели (или МИ).");
        }
        el.disabled = true;
        await applyCritEffectPill(actor, {
          key: ds.condKey, formula: ds.formula || null, permanent: ds.permanent === "1",
          sourceDamage: ds.sourceDamage != null && ds.sourceDamage !== "" ? Number(ds.sourceDamage) : null,
          side: ds.side || "", healMod: Number(ds.healMod) || 0
        });
      });
    });

    // Таланты Стойкости на карточке Критического Эффекта (combat/crit-talents*.mjs):
    // сперва привести показанную карточку в соответствие с флагами сообщения (что уже
    // потрачено/отложено/заменено), затем навесить клики. Каждое действие — раз на карточку.
    applyCritTalentState(message, html);
    const talentActorOf = async el => {
      const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
      const target = doc?.actor ?? doc;
      if (!target?.isOwner) { ui.notifications.warn("Таланты Стойкости использует владелец цели (или МИ)."); return null; }
      return target;
    };
    html.querySelectorAll(".wh-final-push-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await talentActorOf(el);
        if (!target) return;
        el.disabled = true;
        if (!(await useFinalPush(target, { message, block: el.closest(".dmg-critical-block") }))) el.disabled = false;
      });
    });
    html.querySelectorAll(".wh-never-die-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await talentActorOf(el);
        if (!target) return;
        el.disabled = true;
        if (!(await useNeverDie(target, { message, block: el.closest(".dmg-critical-block") }))) el.disabled = false;
      });
    });
    html.querySelectorAll(".wh-unstoppable-wrath-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await talentActorOf(el);
        if (!target) return;
        el.disabled = true;
        if (!(await useUnstoppableWrath(target, { message, block: el.closest(".dmg-critical-block") }))) el.disabled = false;
      });
    });
    // Гвозди Мясника (Берсерк Кхорна, combat/khorne-berserker.mjs): карточка «тест W+10 или Ярость» — решает владелец, раз на карточку.
    html.querySelectorAll(".wh-nails-roll-btn, .wh-nails-give-btn").forEach(btn => {
      if (cardOnceUsed(message, "nailsGateResolved")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target?.isOwner) return ui.notifications.warn("Решить может только владелец персонажа (или МИ).");
        const give = el.classList.contains("wh-nails-give-btn");
        const done = await runCardOnce(message, "nailsGateResolved", async () => {
          if (give) await giveInToNails(target); else await rollNailsTest(target);
          return true;
        }, "Эта карточка Гвоздей Мясника уже решена.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });
    // Подношение Черепов (Талант Берсерка Кхорна): принять — Реакцией или без неё, если удар обезглавил.
    html.querySelectorAll(".wh-skull-offering-btn").forEach(btn => {
      if (cardOnceUsed(message, "skullOfferingClaimed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.killerUuid).catch(() => null);
        const killer = doc?.actor ?? doc;
        if (!killer?.isOwner) return ui.notifications.warn("Принять Подношение может владелец убийцы (или МИ).");
        const decapitated = el.dataset.decapitated === "1";
        const done = await runCardOnce(message, "skullOfferingClaimed", () => claimSkullOffering(killer, { decapitated }),
          "Подношение с этой карточки уже принято.");
        if (done) el.closest(".roll-defense-btns")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      });
    });
    html.querySelectorAll(".wh-pain-illusion-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await talentActorOf(el);
        if (!target) return;
        el.disabled = true;
        const ds = el.dataset;
        if (!(await usePainIllusion(target, {
          message, block: el.closest(".dmg-critical-block"), level: Number(ds.level) || 0,
          damageType: ds.damageType || "", hitLocation: ds.hitLocation || "", netDamage: Number(ds.netDamage) || 0
        }))) el.disabled = false;
      });
    });
    // «Применить отложенные эффекты» (Последний Рывок): напоминание в конце Хода носителя.
    html.querySelectorAll(".wh-final-push-apply-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const target = await talentActorOf(el);
        if (!target) return;
        el.disabled = true;
        const holder = el.closest(".wh-roll-result")?.querySelector(".wh-final-push-deferred");
        let n = 0;
        // Раз на карточку: флаг сообщения гасит кнопки у всех клиентов (applyCritTalentState).
        const ran = await runCardOnce(message, "finalPushApplied", async () => {
          n = await applyDeferredEffects(target, collectCritEffects(holder));
          for (const b of holder?.querySelectorAll(".wh-crit-apply-btn, .wh-char-dmg-btn, .wh-crit-drop-btn") ?? []) b.disabled = true;
          return true;
        }, "Отложенные эффекты с этой карточки уже применены.");
        if (!ran) return;
        ui.notifications.info(n ? `Последний Рывок: применено отложенных эффектов — ${n}.` : "Последний Рывок: применять нечего (смерть — отдельными кнопками).");
      });
    });
    // Тест «смерть от шока» (правило мира, любой персонаж): провал — смерть; Крепкий Орешек перебрасывает.
    html.querySelectorAll(".wh-shock-death-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target?.isOwner) return ui.notifications.warn("Тест на смерть от шока бросает владелец цели (или МИ).");
        el.disabled = true;
        const ds = el.dataset;
        if (!(await rollShockDeath(target, { char: ds.char || "t", mod: Number(ds.mod) || 0, cause: ds.cause || "шока", message }))) el.disabled = false;
      });
    });

    // Тест «иначе Кровотечение» Критического Эффекта (3-edc4 п.18): провал накладывает Кровотечение.
    html.querySelectorAll(".wh-crit-bleed-test-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target?.isOwner) return ui.notifications.warn("Тест Кровотечения бросает владелец цели (или МИ).");
        el.disabled = true;
        const ds = el.dataset;
        if (!(await rollBleedingTest(target, { char: ds.char || "t", mod: Number(ds.mod) || 0, message }))) el.disabled = false;
      });
    });

    // Сладкое Страдание (Покровительство Слаанеш, корбук 438): Очко Бесчестия
    // за игнорирование всех эффектов Критического Эффекта, кроме потери
    // конечностей, смерти и Оглушения (combat/sweet-suffering.mjs).
    html.querySelectorAll(".wh-sweet-suffering-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        const target = actor?.actor ?? actor;
        if (!target?.isOwner) {
          return ui.notifications.warn("Сладкое Страдание тратит владелец цели (или МИ).");
        }
        el.disabled = true;
        if (!(await spendPatronAbility(target, "slaaneshCrit"))) { el.disabled = false; return; }
        const n = dimIgnoredEffects(el.closest(".dmg-critical-block"));
        ui.notifications.info(n
          ? `Сладкое Страдание: проигнорировано эффектов — ${n}.`
          : "Сладкое Страдание: игнорировать нечего, кроме потери конечностей, смерти и Оглушения.");
      });
    });

    // Констатировать смерть по крит-строке, которая прямо это утверждает
    // (wdbc-1rno, 09.09.2026, deathButtonHtml) — тот же флаг
    // flags.warhammer-dbc.deceased, что и ручная галочка на вкладке Тело
    // (module/sheets/tabs/body.mjs::setDeceased), только по факту чтения
    // конкретной книжной строки, а не отдельного похода на другую вкладку.
    // «Цель роняет всё, что держит в этой руке» (wdbc-x1nz.2.100) — сторона
    // из места попадания, снятие без траты ОД (combat/limb-loss.mjs).
    // Временный штраф крита (core-14 п.1–2): бросок срока и запись на цель.
    html.querySelectorAll(".wh-crit-penalty-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target) return ui.notifications.warn("⚠️ Цель не найдена.");
        if (!target.isOwner) return ui.notifications.warn("⚠️ Штраф записывает владелец цели (или МИ).");
        el.disabled = true;
        const { applyCritPenalty } = await import("./combat/crit-penalties.mjs");
        const run = () => applyCritPenalty(target, JSON.parse(el.dataset.penalty || "{}")).then(r => !!r);
        // Раз на карточку (ревью core-14): иначе после перерисовки чата или у второго клиента штраф ложился дважды.
        const onceKey = el.dataset.once;
        // persist:false — как у Талантов на карточке крита: флаг перерисовал бы карточку и включил нажатые пилюли.
        if (onceKey) await runCardOnce(message, onceKey, run, "Этот штраф с карточки уже записан.", { persist: false });
        else await run();
      });
    });
    // ЭМИ без урона (ЭМИ-граната): одно поле — один бросок мощности на все отмеченные цели.
    html.querySelectorAll(".wh-apply-haywire-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const targets = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
        if (!targets.length) return ui.notifications.warn("⚠️ Отметьте цели (или разместите шаблон).");
        const blocked = targets.filter(a => !a.isOwner);
        if (blocked.length) return ui.notifications.warn(`⚠️ ЭМИ применяет МИ или владелец: ${blocked.map(a => a.name).join(", ")}.`);
        el.disabled = true;
        const { _applyHaywire } = await import("./combat/damage.mjs");
        const { hasWeaponPropertyImmunity } = await import("./combat/weapon-properties.mjs");
        // data-power — мощность задана чудом (Люминен Осквернение: «Мёртвая Зона» = 7), без броска.
        const fixedPower = el.dataset.power ? Number(el.dataset.power) : null;
        const roll = await new Roll(fixedPower != null ? String(fixedPower) : "1d10").evaluate();
        const notes = [];
        for (const a of targets) {
          notes.push(`<div class="roll-threshold"><b>${esc(a.name)}</b>: ${hasWeaponPropertyImmunity(a, "haywire")
            ? "иммунитет к ЭМИ" : await _applyHaywire(a, Number(el.dataset.rating) || 0, el.dataset.dmg2 || "", roll.total)}</div>`);
        }
        // Поле остаётся на карте (стр. 168: «каждый Ход затухает на 2») — кнопкой, ставит Мастер.
        const fieldBtn = haywireFieldButtonHtml({ power: roll.total, radius: Number(el.dataset.rating) || 0,
          damage2: el.dataset.dmg2 || "", weaponName: el.dataset.weaponName || "", affected: targets.map(a => a.uuid) });
        await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker(), rolls: [roll],
          content: `<div class="wh-roll-result"><div class="roll-header">📡 ${esc(el.dataset.weaponName || "ЭМИ")}: поле ${Number(el.dataset.rating) || 0} м, мощность <b>${roll.total}</b></div>${notes.join("")}${fieldBtn ? `<div class="roll-apply-dmg-section">${fieldBtn}</div>` : ""}</div>` }));
      });
    });
    // Износ укрытий (макет UI п.4, combat/cover-wear.mjs): выстрелы Насыщения по зоне Укрытия.
    html.querySelectorAll(".wh-cover-shots-btn").forEach(btn => {
      if (message && cardOnceUsed(message, "coverShotsFired")) { btn.disabled = true; btn.classList.add("is-done"); }
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        el.disabled = true;
        const { fireCoverShots } = await import("./combat/cover-wear.mjs");
        // Отмена выбора зоны или нет зон — кнопка остаётся живой (ревью 01.12).
        if (!await fireCoverShots(ds)) { el.disabled = false; return; }
        el.classList.add("is-done");
        if (message) await markCardOnce(message, "coverShotsFired").catch(() => {});
      });
    });
    // «Отключить Процесс» из карточки «Начало Хода: Процессы» (макет UI п.1, sheets/tabs/tech.mjs).
    html.querySelectorAll(".wh-tech-process-off-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const priest = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!priest?.isOwner) return ui.notifications.warn("⚠️ Процесс отключает владелец техножреца или МИ.");
        const { disableTechProcess } = await import("./sheets/tabs/tech.mjs");
        const name = await disableTechProcess(priest, el.dataset.itemId);
        el.disabled = true;
        el.classList.add("is-off");
        el.textContent = `${el.textContent} — отключено`;
        // Остаток нехватки — на этой карточке (макет UI п.1): 0 — «Процессы покрыты».
        const box = el.closest(".wh-process-shortfall");
        if (box) {
          const left = Math.max(0, (Number(box.dataset.left) || 0) - (Number(el.dataset.cost) || 0));
          box.dataset.left = String(left);
          const line = box.querySelector(".wh-process-left");
          if (left <= 0) { box.classList.add("is-covered"); if (line) line.textContent = "Процессы покрыты"; }
          else if (line) line.innerHTML = `Осталось покрыть: <b>${left}</b> ⚙`;
        }
        if (name) ui.notifications.info(`${priest.name}: «${name}» выведено из Процессов.`);
      });
    });
    // Варп-Чутьё (справка «Варп-зрение» п.10а, combat/psy-detect.mjs): Пси-чутьё вне Хода на чужую манифестацию.
    html.querySelectorAll(".wh-psy-warp-sense-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const det = await fromUuid(ds.actorUuid || "").catch(() => null);
        if (!det?.isOwner) return ui.notifications.warn("⚠️ Пси-чутьё бросает владелец персонажа или МИ.");
        el.disabled = true;
        const { warpSensePsySense } = await import("./combat/psy-detect.mjs");
        await warpSensePsySense(det, { casterName: ds.casterName || "", powerName: ds.powerName || "", discipline: ds.discipline || "",
          whisperX: Number(ds.whisper) || 0, whiteNoise: ds.noise === "1", bonus: Number(ds.bonus) || 0 });
      });
    });
    // Вор Духов Машины (Лорд-Дискордант): взрыв скрапкода — тесты W отмеченных техножрецов.
    html.querySelectorAll(".wh-scrapcode-btn").forEach(btn => btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const a = await fromUuid(ev.currentTarget.dataset.actorUuid || "").catch(() => null);
      if (a?.isOwner) await (await import("./combat/lord-discordant.mjs")).rollScrapcode(a);
    }));
    // Пси-капюшон из шёпота засечения (справка «Варп-зрение» п.4, combat/psy-detect.mjs).
    html.querySelectorAll(".wh-psy-hood-react-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const det = await fromUuid(ds.actorUuid || "").catch(() => null);
        if (!det?.isOwner) return ui.notifications.warn("⚠️ Пси-капюшон бросает владелец персонажа или МИ.");
        el.disabled = true;
        const { psyHoodReact } = await import("./combat/psy-detect.mjs");
        await psyHoodReact(det, { casterName: ds.casterName || "", powerName: ds.powerName || "" });
      });
    });
    // Вмешательство из шёпота о манифестации соседа (toad-psykers, task-53a7, combat/psy-detect.mjs).
    html.querySelectorAll(".wh-psy-interfere-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = await fromUuid(ds.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("⚠️ Вмешательство бросает владелец персонажа или МИ.");
        el.disabled = true;
        const { interfereReact } = await import("./combat/psy-detect.mjs");
        await interfereReact(actor, { casterName: ds.casterName || "", powerName: ds.powerName || "" });
      });
    });
    // Люминен Осквернение (пачка Ж): разряд батареи цели — +1 ⚡ жрецу, не выше максимума Катушки.
    html.querySelectorAll(".wh-tech-battery-drain-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const priest = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!priest?.isOwner) return ui.notifications.warn("⚠️ Энергию жрецу начисляет его владелец или МИ.");
        const en = priest.system?.energy ?? {};
        // Потолок — с имплантами и Катушками (maxTotal), как в остальном коде (ревью пачки Ж п.1).
        const max = Number(en.maxTotal ?? en.max) || 0, now = Number(en.value) || 0;
        if (now >= max) return ui.notifications.info(`${priest.name}: Катушка полна (${now}/${max} ⚡).`);
        await priest.update({ "system.energy.value": now + 1 });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: priest }),
          content: `<div class="wh-roll-result"><div class="roll-header">🔋 ${esc(el.dataset.itemName || "Техночудо")}: разряд батареи цели</div><div class="roll-threshold">${esc(priest.name)}: +1 ⚡ (${now + 1}/${max}).</div></div>` });
      });
    });
    // Поле ЭМИ на карте (module/regions/haywire-zone.mjs): Мастер ставит его мышью.
    html.querySelectorAll(".wh-haywire-field-btn").forEach(btn => {
      if (message && cardOnceUsed(message, "haywireFieldPlaced")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const button = ev.currentTarget;
        const ds = button.dataset;
        const place = async () => !!(await placeHaywireZone({ power: Number(ds.power) || 0, radius: Number(ds.radius) || 0,
          damage2: ds.dmg2 || "", weaponName: ds.weaponName || "",
          affected: String(ds.affected || "").split(",").filter(Boolean) }));
        // Одно поле с карточки (ревью 01.12 п.7): после F5 кнопка не ставит второе.
        const done = message ? await runCardOnce(message, "haywireFieldPlaced", place, "Поле ЭМИ с этой карточки уже стоит.") : await place();
        if (done) button.disabled = true;
      });
    });
    // Медитация (Хрупкая Кома): отменить потери двух последних дней, раз в сутки.
    html.querySelectorAll(".wh-disease-meditate-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const actor = doc?.actor ?? doc;
        const item = actor?.items?.get(el.dataset.itemId);
        if (!actor || !item) return ui.notifications.warn("⚠️ Больной или болезнь не найдены.");
        if (!actor.isOwner) return ui.notifications.warn("⚠️ Медитирует владелец (или МИ).");
        el.disabled = true;
        await (await import("./combat/disease-course.mjs")).diseaseMeditate(actor, item);
      });
    });
    // Кнопки болезней: тест заражения (волна Вздоха Смерти, рана Оспоходца) и призыв из трупа (Гниль Нургла).
    html.querySelectorAll(".wh-disease-infect-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const tdoc = await fromUuid(el.dataset.targetUuid || "").catch(() => null);
        const target = tdoc?.actor ?? tdoc;
        const src = await fromUuid(el.dataset.diseaseUuid || "").catch(() => null);
        if (!target || !src) return ui.notifications.warn("⚠️ Цель или болезнь не найдены.");
        if (!target.isOwner) return ui.notifications.warn("⚠️ Тест бросает владелец цели (или МИ).");
        el.disabled = true;
        // Тест заражения — раз на цель: повторный клик (ГМ и владелец) давал второй шанс провалиться (ревью).
        const onceKey = el.dataset.once;
        const run = async () => { await (await import("./combat/disease-course.mjs")).diseaseInfectFromButton(target, src,
          { char: el.dataset.char || "t", mod: Number(el.dataset.mod) || 0, label: el.dataset.label || src.name }); return true; };
        if (onceKey) await runCardOnce(message, onceKey, run, "Этот тест заражения с карточки уже брошен.", { persist: false });
        else await run();
      });
    });
    html.querySelectorAll(".wh-disease-summon-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const corpse = await fromUuid(el.dataset.corpseUuid || "").catch(() => null);
        el.disabled = true;
        // Раз на карточку: повторный клик после перерисовки чата импортировал бы второго Чумоноса (ревью).
        const run = async () => !!(await (await import("./combat/disease-course.mjs")).diseaseSummonFromButton(el.dataset.actorId, corpse?.actor ?? corpse));
        await runCardOnce(message, "diseaseSummoned", run, "С этой карточки уже призвано.", { persist: false });
      });
    });
    // Тест боли (Трескающиеся Кости, 5–6 провалов): перед каждым действием W+10.
    html.querySelectorAll(".wh-disease-pain-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target) return ui.notifications.warn("⚠️ Больной не найден.");
        if (!target.isOwner) return ui.notifications.warn("⚠️ Тест бросает владелец (или МИ).");
        await (await import("./combat/disease-course.mjs")).diseasePainTest(target, el.dataset.char || "wp", Number(el.dataset.mod) || 0);
      });
    });
    html.querySelectorAll(".wh-crit-extra-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const doc = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        const target = doc?.actor ?? doc;
        if (!target) return ui.notifications.warn("⚠️ Цель не найдена.");
        if (!target.isOwner) return ui.notifications.warn("⚠️ Применяет владелец цели (или МИ).");
        el.disabled = true;
        const { applyCritExtra } = await import("./combat/crit-penalties.mjs");
        const run = () => applyCritExtra(target, el.dataset.kind, JSON.parse(el.dataset.extra || "{}")).then(() => true);
        // Раз на карточку: тест T+0/T+10 нельзя перебрасывать повторным кликом.
        const onceKey = el.dataset.once;
        if (onceKey) await runCardOnce(message, onceKey, run, "С этой карточки это уже сделано.", { persist: false });
        else await run();
      });
    });
    html.querySelectorAll(".wh-crit-drop-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Выронить может владелец цели (или МИ).");
        el.disabled = true;
        const dropped = await dropFromHand(actor, el.dataset.side, { reason: "крит-эффект" });
        if (!dropped.length) ui.notifications.info(`${actor.name}: в этой руке ничего не было.`);
      });
    });

    // Божественная Защита (sheets/tabs/death.mjs): исключение «остался во
    // власти врагов без единого боеспособного союзника» решает ГМ — кнопка
    // снимает неуязвимость и ограничение полудвижениями досрочно.
    html.querySelectorAll(".wh-divine-protection-lift").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (!game.user.isGM) return ui.notifications.warn("Снять Божественную Защиту может только МИ.");
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) return;
        el.disabled = true;
        if (!await liftDivineProtection(actor)) ui.notifications.info(`${actor.name}: Защита уже снята.`);
      });
    });

    html.querySelectorAll(".wh-undying-check-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Решает владелец (или МИ).");
        el.disabled = true;
        await (await import("./combat/undying.mjs")).checkUndying(actor, { force: true });
      });
    });
    html.querySelectorAll(".wh-crit-death-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) {
          return ui.notifications.warn("Констатировать смерть может владелец цели (или МИ).");
        }
        el.disabled = true;
        // Неумирающий (Черта, core-12-m п.9): не умирает сразу — без сознания 1d5 Раундов.
        {
          const und = await import("./combat/undying.mjs");
          if (und.hasUndying(actor) && !actor.getFlag?.("warhammer-dbc", und.UNDYING_FLAG)) return und.startUndyingDeath(actor);
        }
        // Убийство Кровавому Пламени засчитывает сама setDeceased (sheets/
        // tabs/body.mjs) — единственная точка, где система признаёт смерть, и
        // только на переходе «был жив → мёртв». Раньше зачёт висел здесь, и
        // (а) обычная смерть его не давала вовсе, (б) второй клик по тому же
        // трупу давал ещё одно убийство: кнопку видят и ГМ, и владелец цели,
        // каждый на своём клиенте, а el.disabled живёт до перерисовки карточки.
        await setDeceased(actor, true);
        const weapon = el.dataset.weaponUuid ? await fromUuid(el.dataset.weaponUuid).catch(() => null) : null;
        // Загонщик/The Hunter (wdbc-1rno): weapon.parent — это АКТОР, чьим
        // естественным оружием (Когти/Укус/Хвост) нанесён удар. Если это
        // Гончая Плоти, призванная именно Загонщиком (HUNTER_HOUND_FLAG),
        // добыча книжно поймана — кнопка возврата в Варп появляется сама,
        // без отдельной ручной процедуры (см. разбор пробела, 09.09.2026).
        const killer = weapon?.parent ?? weapon?.actor ?? null;
        const warpBtn = isHunterHoundActor(killer) ? huntReturnToWarpButtonHtml(killer) : "";
        await postTestCard(actor, {
          icon: rollIcon("skull", "#ff6b6b"), title: `Смерть констатирована — ${esc(actor.name)}`,
          outcome: `<div class="roll-outcome"><span class="roll-failure">Кардиомонитор остановлен — доступно Спасение/Воскрешение на вкладке Тело.</span></div>`,
          lines: [warpBtn]
        }, { sound: false });
      });
    });

    // Volunteer Actor/Доброволец Актёр (wdbc-ux8a): «Поцелуй Мимика» вместо
    // смерти — клик спрашивает про доп. блок психосил/техночудес (книжная
    // доплата 10 сек/1м мононити), затем захватывает (1 Рана + mimicWire +
    // контроль). Владеть должен АТАКУЮЩИЙ (это его Талант/оружие), не цель.
    html.querySelectorAll(".wh-kiss-of-mimic-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const target = await fromUuid(ds.actorUuid).catch(() => null);
        const attackerActor = await fromUuid(ds.attackerUuid).catch(() => null);
        if (!attackerActor?.isOwner) {
          return ui.notifications.warn("Поцелуй Мимика доступен владельцу атакующего (или МИ).");
        }
        el.disabled = true;
        const blockPowers = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Поцелуй Мимика" },
          content: "<p>Потратить доп. 10 сек и 1м мононити, чтобы также блокировать психосилы/техночудеса цели?</p>"
        });
        await captureWithMimicWire(attackerActor, target, { blockPowers: !!blockPowers });
      });
    });

    html.querySelectorAll(".wh-mimic-wire-cut-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Оборвать нить может владелец цели (или МИ).");
        el.disabled = true;
        await cutMimicWire(actor);
      });
    });

    html.querySelectorAll(".wh-mimic-wire-surgery-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Начать операцию может владелец цели (или МИ).");
        el.disabled = true;
        await startMimicWireSurgery(actor);
      });
    });

    html.querySelectorAll(".wh-mimic-wire-extract-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Подтвердить извлечение может владелец цели (или МИ).");
        el.disabled = true;
        await confirmMimicWireExtraction(actor);
      });
    });

    // Maggot Parasite/Опарыш-Паразит (wdbc-ux8a): вместо смерти носителя —
    // начать контакт Трейта Parasite с текущей целью (game.user.targets),
    // не мгновенный захват (переоценка 15.09.2026 — полный книжный текст
    // Трейта: контакт/длительность/срыв, см. module/apps/parasite-trait.mjs).
    html.querySelectorAll(".wh-parasite-begin-contact-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Начать заражение может владелец паразита (или МИ).");
        el.disabled = true;
        await beginParasiticContact(actor);
      });
    });

    // Parasite/Паразит (Трейт — общий, wdbc-ux8a): кнопка на самом предмете-
    // Трейте (любой носитель, не только Опарыш) — та же beginParasiticContact.
    html.querySelectorAll(".parasite-begin-contact-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Начать заражение может владелец паразита (или МИ).");
        el.disabled = true;
        await beginParasiticContact(actor);
      });
    });

    // Сорвать паразита (Трейт Parasite, wdbc-ux8a) — доступна жертве/союзнику,
    // владеющему целью (не паразиту).
    html.querySelectorAll(".wh-parasite-tear-off-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Сорвать паразита может владелец жертвы (или МИ).");
        el.disabled = true;
        await tearOffParasite(actor);
      });
    });

    // Вуаль Лжи (Когнитэ, Sahara 581-7bb9): прокси-личность с карточки пытки —
    // тест Deceive(I)+0 жертвы против Успехов пытающего (apps/torture.mjs).
    // Одна попытка на карточку пытки — флаг сообщения, не только DOM.
    html.querySelectorAll(".wh-veil-proxy-btn").forEach(btn => {
      if (cardOnceUsed(message, "veilProxyUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Подсунуть прокси-личность может владелец Когнитэ (или МИ).");
        // Успехи атакующего — из кнопки, окна числа нет: отмены не бывает, тест брошен → true.
        const done = await runCardOnce(message, "veilProxyUsed", async () => {
          await useVeilOfLiesProxy(actor, { attackerSuccesses: Number(el.dataset.successes) || 0, attackerName: el.dataset.attackerName || "" });
          return true;
        }, "Прокси-личность с этой карточки уже подсовывали.");
        if (done) el.disabled = true;
      });
    });

    // Eater of Pain/Пожиратель Боли (Слаанеш, wdbc-1rno): бросок 1d10+1
    // против значения Крит.Эффекта, что накормил носителя (кнопка появляется
    // в самой карточке крита, combat/damage.mjs). При успехе (бросок НИЖЕ
    // крит-значения) — та же карточка получает три кнопки выбора преимущества.
    html.querySelectorAll(".wh-eater-of-pain-btn").forEach((btn, i) => {
      // Раз на карточку у каждого носителя (combat/card-once.mjs).
      const onceKey = `eaterOfPain${i}`;
      if (cardOnceUsed(message, onceKey)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const eater = await fromUuid(el.dataset.eaterUuid).catch(() => null);
        if (!eater?.isOwner) return ui.notifications.warn("Бросок доступен владельцу Пожирателя Боли (или МИ).");
        const critValue = Number(el.dataset.critValue) || 0;
        if (!await runCardOnce(message, onceKey, async () => true, "Пожиратель Боли с этой карточки уже бросал.")) return;
        el.disabled = true;
        const roll = await new Roll("1d10+1").evaluate();
        const success = roll.total < critValue;
        await postTestCard(eater, {
          icon: rollIcon("heart", "#ff6bd6"), title: `Пожиратель Боли — ${esc(eater.name)}`,
          outcome: `<div class="roll-outcome"><b>${roll.total}</b> vs крит <b>${critValue}</b> — ${success
            ? `<span class="roll-success">ниже — выберите преимущество</span>`
            : `<span class="roll-failure">не ниже крита — впустую</span>`}</div>`,
          lines: [success ? eaterOfPainChoiceButtonsHtml(eater.uuid, 1) : ""]
        }, { rolls: [roll], sound: false });
      });
    });

    // Выбор преимущества Пожирателя Боли — общий для обоих триггеров (крит
    // рядом выше, успешная Пытка — apps/torture.mjs). data-dice уже
    // несёт готовую формулу ("1d5"/"3d10" и т.п.) — считать множитель здесь
    // незачем, eaterOfPainChoiceButtonsHtml уже его подставила.
    html.querySelectorAll(".wh-eater-of-pain-choice-btn").forEach(btn => {
      if (cardOnceUsed(message, "eaterOfPainChosen")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const eater = await fromUuid(el.dataset.eaterUuid).catch(() => null);
        if (!eater?.isOwner) return ui.notifications.warn("Выбрать преимущество может владелец Пожирателя Боли (или МИ).");
        if (!await runCardOnce(message, "eaterOfPainChosen", async () => true, "Преимущество с этой карточки уже выбрано.")) return;
        html.querySelectorAll(".wh-eater-of-pain-choice-btn").forEach(b => { b.disabled = true; });
        const choice = el.dataset.choice;
        const roll = await new Roll(el.dataset.dice || "1d5").evaluate();
        let shown = roll.total, note = "";
        if (choice === "fatigue") {
          // Единый путь смены Усталости (wdbc-x1nz.2.95): setFatigue сам
          // выводит из обморока от Усталости и пишет карточку «приходит в
          // себя» — чистая eaterOfPainBenefitUpdate карточку дать не может.
          const cur = Number(eater.system?.fatigue?.value) || 0;
          await setFatigue(eater, Math.max(0, cur - (Number(roll.total) || 0)));
        } else if (choice === "wounds") {
          // Дар Слаанеш — Раны касания Парии не лечит (аудит 20).
          const { healActor } = await import("./combat/heal-target.mjs");
          const r = await healActor(eater, roll.total, { supernatural: true });
          shown = r.applied;
          if (r.pariahNote) note = `<div class="roll-threshold">${esc(r.pariahNote)}</div>`;
        } else {
          const update = eaterOfPainBenefitUpdate(eater.system, choice, roll.total);
          if (Object.keys(update).length) await eater.update(update);
        }
        const labels = { fatigue: "Усталость снята", wounds: "Раны исцелены", char: "Характеристики восстановлены" };
        await postTestCard(eater, {
          icon: rollIcon("heart", "#ff6bd6"), title: `Пожиратель Боли — ${esc(eater.name)}`,
          outcome: `<div class="roll-outcome">${labels[choice] || choice}: <b>${shown}</b></div>${note}`
        }, { rolls: [roll], sound: false });
      });
    });

    // Загонщик/The Hunter (wdbc-1rno) — «убив добычу, возвращается в Варп»:
    // кнопка появляется в карточке «Констатировать смерть» сама (см. выше),
    // удаление — тот же паттерн подтверждения, что у демона-дестабилизации.
    html.querySelectorAll(".wh-hunter-warp-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        if (!game.user.isGM) return;
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid).catch(() => null);
        if (!actor) { ui.notifications?.warn("Актор уже удалён или не найден."); return; }
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: "Гончая возвращается в Варп" },
          content: `<p>Удалить актора <b>${esc(actor.name)}</b>? Действие необратимо.</p>`,
          yes: { label: "Удалить" }, no: { label: "Отмена" }
        });
        if (ok) await actor.delete();
      });
    });

    // Блистательное Присутствие на карточке подавления (wdbc-051qb): галочка
    // стартует в «прочерке» — стол её не трогал, и при броске +10 решает
    // видимость союзного или нейтрального носителя для токена цели; отметил или снял — решает стол.
    html.querySelectorAll(".wh-radiant-presence-cb").forEach(cb => { cb.indeterminate = true; });
    // Тест на Подавление (Стрельба на подавление, стр. 32-33) — по выбранному
    // токену цели, штраф уже посчитан (RoF + Импульсное) в attack.mjs.
    //
    // sourceActor (wdbc-1rno, 12.09.2026) — кнопка несёт UUID стрелка
    // (data-attacker-uuid, тот же attackerUuid, что уже едет в карточку ради
    // Орды) специально ради cross-actor правил вроде Ненависти: карточка
    // рисуется в момент выстрела, когда стрелок известен, а тест катает
    // ПОЗЖЕ владелец токена цели — без UUID в самой кнопке связь стрелка с
    // тестом терялась бы между этими двумя моментами насовсем.
    html.querySelectorAll(".wh-suppression-test-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // wdbc-8zi: снято ДО await — ev.currentTarget обнуляется, как только
        // обработчик отдаёт ход (см. test/hooks-current-target-after-await.test.mjs).
        const el = ev.currentTarget;
        const actor = requireControlledActor("⚠️ Выберите токен цели на сцене!");
        if (!actor) return;
        const mod = parseInt(el.dataset.testMod || "0");
        // «Заведомо безопасно» (стр. 33, wdbc-x1nz.2.62) — галочка рядом с
        // кнопкой в этой же карточке, решает ГМ на глаз (см. title галочки).
        const safeOverride = !!el.closest(".roll-suppression")?.querySelector(".wh-suppression-safe-cb")?.checked;
        // Radiant Presence/Into the Jaws of Hell (Sahara 3-ac78, 19.10.2026) —
        // галочки той же карточки, решение стола (combat/attack-card.mjs).
        const radiantBox = el.closest(".roll-suppression")?.querySelector(".wh-radiant-presence-cb");
        const intoTheJawsOfHell = !!el.closest(".roll-suppression")?.querySelector(".wh-jaws-of-hell-cb")?.checked;
        const sourceActor = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const radiantPresence = resolveCardRadiantPresence(radiantBox, actor, sourceActor);
        await rollSuppressionTest(actor, { mod, sourceLabel: "Стрельба на подавление", sourceActor, safeOverride, radiantPresence, intoTheJawsOfHell });
      });
    });
    // Огонь из Всех Орудий (стр. 62, wdbc-pb60): обе очереди пары по одной
    // цели — та же механика теста Подавления, что и у Стрельбы на Подавление
    // выше, только модификатор и повод другие (module/rules/dual-wield-
    // talents.mjs::allGunsBlazingMod, посчитан заранее в attack.mjs).
    html.querySelectorAll(".wh-all-guns-blazing-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = requireControlledActor("⚠️ Выберите токен цели на сцене!");
        if (!actor) return;
        const mod = parseInt(el.dataset.testMod || "0");
        const safeOverride = !!el.closest(".roll-suppression")?.querySelector(".wh-suppression-safe-cb")?.checked;
        const radiantBox = el.closest(".roll-suppression")?.querySelector(".wh-radiant-presence-cb");
        const intoTheJawsOfHell = !!el.closest(".roll-suppression")?.querySelector(".wh-jaws-of-hell-cb")?.checked;
        const sourceActor = await fromUuid(el.dataset.attackerUuid || "").catch(() => null);
        const radiantPresence = resolveCardRadiantPresence(radiantBox, actor, sourceActor);
        await rollSuppressionTest(actor, { mod, sourceLabel: "Огонь из Всех Орудий", sourceActor, safeOverride, radiantPresence, intoTheJawsOfHell });
      });
    });
    html.querySelectorAll(".wh-suppression-recovery-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const actor = ds.actorUuid ? (await fromUuid(ds.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Подавленный персонаж не найден.");
        await rollSuppressionRecovery(actor, { bonus: parseInt(ds.bonus || "0") });
      });
    });
    // «Залечь» (стр. 33, wdbc-x1nz.2.62) — Подавлен(а) не в укрытии, стол
    // решил, что до укрытия не добраться в этот Ход.
    // Командир поднимает бойца Запугиванием (core-14 п.9).
    html.querySelectorAll(".wh-commander-rescue-btn").forEach(btn => {
      if (cardOnceUsed(message, "commanderRescueRolled")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { rollCommanderRescue } = await import("./combat/commander-rescue.mjs");
        if (await rollCommanderRescue(message)) el.disabled = true;
      });
    });
    html.querySelectorAll(".wh-flight-fall-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = await fromUuid(el.dataset.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Падение применяет владелец (или МИ).");
        el.disabled = true;
        await (await import("./combat/movement-actions.mjs")).applyFlightFall(actor);
      });
    });
    html.querySelectorAll(".wh-suppression-prone-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = await fromUuid(ev.currentTarget.dataset.actorUuid || "").catch(() => null);
        if (!actor) return ui.notifications.warn("⚠️ Актор не найден.");
        await applySuppressionProne(actor, message.id);
      });
    });
    html.querySelectorAll(".wh-shock-recovery-btn").forEach(btn => {
      if (cardOnceUsed(message, "shockRecoveryRolled")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        // Сама кнопка запоминается ДО await: ev.currentTarget после него null
        // (см. объяснение у кнопки Уклонения выше), и строка «погасить кнопку»
        // падала с TypeError, не дав дойти до самого броска.
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = ds.actorUuid ? (await fromUuid(ds.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Шокированный персонаж не найден.");
        if (!actor.isOwner) return ui.notifications.warn("Бросить может владелец персонажа (или МИ).");
        const done = await runCardOnce(message, "shockRecoveryRolled", async () => !(await rollShockRecovery(actor)).blocked,
          "Тест выхода из Шока с этой карточки уже брошен.");
        if (done) el.disabled = true;
      });
    });
    // Сердечный приступ (таблица Шока, 171+): тест T+0 или смерть.
    html.querySelectorAll(".wh-shock-heart-btn").forEach(btn => {
      if (cardOnceUsed(message, "heartAttackRolled")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const actor = el.dataset.actorUuid ? (await fromUuid(el.dataset.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Персонаж не найден.");
        if (!actor.isOwner) return ui.notifications.warn("Бросить может владелец персонажа (или МИ).");
        const done = await runCardOnce(message, "heartAttackRolled", async () => { await rollHeartAttack(actor); return true; },
          "Тест сердечного приступа с этой карточки уже брошен.");
        if (done) el.disabled = true;
      });
    });
    // «Командир дрогнул» (глава «Командование», wdbc-x1nz.2): Charm/Deceive(F)+0
    // скрыть трусость — успех возвращает снятые Команды.
    html.querySelectorAll(".wh-cmd-conceal").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const skill = el.dataset.skill;
        el.disabled = true;
        const { concealCowardice } = await import("./combat/command-state.mjs");
        await concealCowardice(message, skill);
      });
    });
    // Спиной к Спине (Талант Лидерства, Sahara 3-ac78, bd wdbc-3w7lo):
    // раздать Fanatic себе и подчинённым после успешной Команды.
    html.querySelectorAll(".wh-back-to-back-grant").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const commander = await fromUuid(el.dataset.commanderUuid || "").catch(() => null);
        if (!commander) return ui.notifications.warn("⚠️ Отдающий Команду не найден.");
        if (!commander.isOwner) return ui.notifications.warn("Раздать может владелец отдающего (или МИ).");
        el.disabled = true;
        const { grantFanaticTrait } = await import("./combat/fanatic-redirect.mjs");
        const given = await grantFanaticTrait(commander);
        ui.notifications.info(given.length ? `Fanatic получили: ${given.join(", ")}.` : "Fanatic: некому раздавать.");
      });
    });
    // Полевая Казнь (Талант Лидерства, Sahara 3-ac78, bd wdbc-3w7lo): «казнена»
    // жмёт сам игрок, увидев исход атаки — снимает Шок/Подавление у отряда
    // исполнителя (module/combat/field-execution.mjs::applyFieldExecutionClear).
    html.querySelectorAll(".wh-field-execution-clear").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const executioner = await fromUuid(el.dataset.executionerUuid || "").catch(() => null);
        if (!executioner) return ui.notifications.warn("⚠️ Исполнитель не найден.");
        if (!executioner.isOwner) return ui.notifications.warn("Снять статусы может владелец исполнителя (или МИ).");
        el.disabled = true;
        const { applyFieldExecutionClear } = await import("./combat/field-execution.mjs");
        // Подчинённые на несвязанных токенах — тоже (Sahara fanatic-back-to-back п.1).
        const { worldAndTokenActors } = await import("./migrations/unlinked-tokens.mjs");
        const freed = await applyFieldExecutionClear(executioner, worldAndTokenActors());
        ui.notifications.info(freed.length
          ? `Полевая Казнь: Шок/Подавление снято у ${freed.join(", ")}.`
          : "Полевая Казнь: снимать было не с кого.");
      });
    });
    // Спиной к Спине: отметить бесплатный (без Реакции) перехват Fanatic
    // потраченным этим Раундом (module/combat/fanatic-redirect.mjs). Сам
    // перенос урона — обычная кнопка «Применить урон» выше в этой же
    // карточке, выделением токена носителя; эта кнопка не трогает урон.
    html.querySelectorAll(".wh-back-to-back-mark-used").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const fanatic = await fromUuid(el.dataset.fanaticUuid || "").catch(() => null);
        if (!fanatic) return ui.notifications.warn("⚠️ Носитель Fanatic не найден.");
        if (!fanatic.isOwner) return ui.notifications.warn("Отметить может владелец носителя (или МИ).");
        el.disabled = true;
        const { markBackToBackFreeUseUsed } = await import("./combat/fanatic-redirect.mjs");
        await markBackToBackFreeUseUsed(fanatic);
        ui.notifications.info(`Спиной к Спине: бесплатный перехват ${fanatic.name} отмечен использованным в этом Раунде.`);
      });
    });
    // Спаситель Туманов (Мастер Казней, Sahara 1-54b9): носитель Fanatic, принявший удар, меняется местами с целью.
    html.querySelectorAll(".wh-mist-savior-swap").forEach(btn => {
      if (cardOnceUsed(message, "mistSaviorSwapped")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const fanatic = await fromUuid(el.dataset.fanaticUuid || "").catch(() => null);
        if (!fanatic) return ui.notifications.warn("⚠️ Носитель Fanatic не найден.");
        if (!fanatic.isOwner) return ui.notifications.warn("Обмен местами делает владелец носителя (или МИ).");
        const { fanaticSavior } = await import("./combat/master-of-executions.mjs");
        const done = await runCardOnce(message, "mistSaviorSwapped", () => fanaticSavior(fanatic, el.dataset.targetTokenUuid),
          "С этой карточки обмен местами уже сделан.");
        if (done) el.disabled = true;
      });
    });
    // Нечестивая Преданность: Миньон Хозяина пытается принять попадание — A+0
    // (+30 при ≤2 м), раз в Раунд на Миньона (module/combat/unholy-devotion.mjs).
    // Урон на Миньона переносит обычная кнопка «Применить урон» (выделить его токен).
    html.querySelectorAll(".wh-unholy-devotion-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const minion = await fromUuid(el.dataset.minionUuid || "").catch(() => null);
        if (!minion) return ui.notifications.warn("⚠️ Миньон не найден.");
        if (!minion.isOwner) return ui.notifications.warn("Бросает владелец Миньона (или МИ).");
        el.disabled = true;
        const master = await fromUuid(el.dataset.masterUuid || "").catch(() => null);
        const { rollUnholyDevotion } = await import("./combat/unholy-devotion.mjs");
        const res = await rollUnholyDevotion(minion, Number(el.dataset.distance), master?.name || "");
        if (!res) ui.notifications.info(`${minion.name}: в этом Раунде попытка принять удар уже была.`);
      });
    });
    // Синхронный Натиск: Давление свободным действием, +10 за соратника в контакте.
    html.querySelectorAll(".wh-cmd-sync-press").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = await fromUuid(ds.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Давление проводит владелец атаковавшего.");
        el.disabled = true;
        const { _showContestDialog } = await import("./combat/techniques.mjs");
        const { MELEE_CONTESTS } = await import("./constants/combat.mjs");
        const { resolvePressSuccess } = await import("./combat/feint-press.mjs");
        await _showContestDialog(actor, { ...MELEE_CONTESTS.press, onSuccess: resolvePressSuccess,
          extraBonus: (MELEE_CONTESTS.press.extraBonus ?? 0) + (parseInt(ds.bonus) || 0) });
      });
    });
    // Ложный Натиск (Талант «Рукопашных», movement-actions.mjs::falseAdvanceHtml): после Движения в контакте
    // с врагом — ОДИН Финт или Давление на карточку (общий ключ на обе кнопки). Отметка ставится в момент
    // броска (pay), «Отмена» диалога её не съедает; ОД не списываются — Состязания их и так не берут.
    html.querySelectorAll(".wh-false-advance-btn").forEach(btn => {
      if (cardOnceUsed(message, "falseAdvanceUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = { ...ev.currentTarget.dataset };
        const actor = await fromUuid(ds.actorUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Ложный Натиск проводит владелец персонажа (или МИ).");
        if (cardOnceUsed(message, "falseAdvanceUsed")) return ui.notifications.warn("Ложный Натиск с этого движения уже использован.");
        const { _showContestDialog } = await import("./combat/techniques.mjs");
        const { MELEE_CONTESTS } = await import("./constants/combat.mjs");
        const fp = await import("./combat/feint-press.mjs");
        const base = MELEE_CONTESTS[ds.kind === "press" ? "press" : "feint"];
        await _showContestDialog(actor, {
          ...base,
          onSuccess: ds.kind === "press" ? fp.resolvePressSuccess : fp.resolveFeintSuccess,
          pay: () => runCardOnce(message, "falseAdvanceUsed", async () => true, "Ложный Натиск с этого движения уже использован.")
        });
      });
    });
    // Контроль разума в отряде: тест W ± Слаженность (combat/command-state.mjs).
    html.querySelectorAll(".wh-cmd-mindcontrol").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = await fromUuid(ds.actorUuid || "").catch(() => null);
        const squad = await fromUuid(ds.squadUuid || "").catch(() => null);
        if (!actor?.isOwner) return ui.notifications.warn("Тест проходит владелец персонажа.");
        el.disabled = true;
        const { rollMindControlTest } = await import("./combat/command-state.mjs");
        await rollMindControlTest(actor, squad);
      });
    });
    // Быстрая Реакция (wdbc-1rno.3) — тот же приём, что Выход из Шока выше.
    html.querySelectorAll(".wh-rapid-reaction-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = { ...el.dataset };
        const actor = ds.actorUuid ? (await fromUuid(ds.actorUuid).catch(() => null)) : null;
        if (!actor) return ui.notifications.warn("⚠️ Персонаж не найден.");
        el.disabled = true;
        await rollRapidReactionTest(actor);
      });
    });

    // Свободная атака (wdbc-2xku) — уходящий из рукопашной без «Выхода из Боя».
    html.querySelectorAll(".wh-free-attack-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        await resolveFreeAttackClick(ds.reactorUuid, ds.moverUuid);
      });
    });

    // Расплата (Талант Дредноутов, combat/payback.mjs) — ответная атака по Ненавистному за Реакцию.
    html.querySelectorAll(".wh-payback-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const ok = await resolvePaybackClick(el.dataset.pilotUuid, el.dataset.attackerUuid);
        if (!ok) el.disabled = false;
      });
    });

    // Встречный тест приёма (wdbc-x1nz.2.73): противник бросает сам по
    // кнопке в карточке инициатора — combat/opposed-contest.mjs.
    html.querySelectorAll(".wh-contest-pirouette-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        await resolvePirouetteClick({ ...el.dataset });
      });
    });
    html.querySelectorAll(".wh-contest-resist-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        // Окно закрыто, участник не найден или сбой — кнопка возвращается (аудит 25.12).
        const res = await resolveResistClick({ ...el.dataset }).catch(e => { console.error(e); return null; });
        if (!res) el.disabled = false;
      });
    });

    // Вольт (стр. 30, wdbc-x1nz.2.37) — каждый враг проверяет WS+0 против уже
    // готового броска вольтующего своей кнопкой.
    html.querySelectorAll(".wh-vault-contest-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const ds = el.dataset;
        await resolveVaultContestClick(ds.moverUuid, Number(ds.moverScore) || 0, ds.enemyUuid);
      });
    });

    // Перегруппировка, Оружие Наследия (wdbc-1rno.35, стр. 427) — кнопка на
    // карточке атаки, тратит Очко Бесчестия сразу, сам переброс — на смене
    // Раунда (combat/legacy-weapon-regroup.mjs::processLegacyRegroupRoundStart).
    html.querySelectorAll(".wh-legacy-regroup-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await activateLegacyRegroup(ev.currentTarget.dataset.attackerUuid);
      });
    });

    // Сабля, вторая атака Верховой Атаки (wdbc-f6j9y) — кнопка на карточке
    // первой атаки; все условия (метка, свой Ход, другая цель) проверяет
    // combat/sabre-second-attack.mjs, окно атаки — обычное, в режиме второй.
    html.querySelectorAll(".wh-sabre-second-attack-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        await activateSabreSecondAttack(ds.attackerUuid, ds.itemId);
      });
    });

    // Обе руки (combat/off-hand-attack.mjs) — кнопка второй руки на карточке первой. Метка снята
    // (ударила, Ход кончился) или взведена уже другой парой — кнопка не рисуется.
    html.querySelectorAll(".wh-off-hand-attack-btn").forEach(btn => {
      const ds = btn.dataset;
      const attacker = globalThis.fromUuidSync?.(ds.attackerUuid);
      if (attacker && attacker.getFlag?.("warhammer-dbc", OFF_HAND_PENDING_FLAG)?.pairId !== ds.pairId) {
        btn.closest(".wh-off-hand-attack")?.remove();
        return;
      }
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await activateOffHandAttack(ds.attackerUuid);
      });
    });

    // Ошеломляющее, Оружие Наследия, стрелковая ветка (wdbc-1rno.35, стр.
    // 427) — кнопка на карточке успешного дистанционного Уклонения.
    html.querySelectorAll(".wh-legacy-stunning-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const item = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
        const defenderActor = ds.defenderUuid ? await fromUuid(ds.defenderUuid).catch(() => null) : null;
        await rollStunningLegacyCheck(item, defenderActor);
      });
    });

    // Жнец, Оружие Наследия (wdbc-1rno.35, стр. 428) — кнопка на карточке
    // непоглощённого урона от оружия с этой Мутацией.
    html.querySelectorAll(".wh-legacy-reaper-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const item = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
        const defenderActor = ds.defenderUuid ? await fromUuid(ds.defenderUuid).catch(() => null) : null;
        await rollLegacyReaperTest(item, defenderActor);
      });
    });

    // Лучшая Часть Отваги, Оружие Наследия, стрелковая ветка (wdbc-1rno.35,
    // стр. 427) — кнопка на карточке урона АТАКУЮЩЕЙ стороны: свободное
    // Полудвижение (module/combat/movement-actions.mjs).
    html.querySelectorAll(".wh-legacy-brave-heart-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const actor = await fromUuid(ev.currentTarget.dataset.actorUuid).catch(() => null);
        await declareLegacyBraveHeartMove(actor);
      });
    });

    // Лучшая Часть Отваги, рукопашная ветка — второй шаг встречного теста
    // (Charm/Inf vs Per), тот же двухшаговый приём, что Вольт выше.
    html.querySelectorAll(".wh-legacy-brave-contest-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        el.disabled = true;
        const ds = el.dataset;
        await resolveLegacyBraveDisengageContest(ds.actorUuid, ds.enemyUuid, ds.charKey, Number(ds.myRoll) || 0, Number(ds.myTotal) || 0);
      });
    });

    // Смертельная Ловушка, Оружие Наследия (wdbc-1rno.35, стр. 427) — правит
    // data-damage соседней .wh-apply-dmg-btn прямо в DOM, тем же приёмом,
    // что Кубик→Успехи (.wh-dmg-swap-btn) выше; раз-в-бой — сервер-флаг.
    html.querySelectorAll(".wh-legacy-deadly-trap-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const applyBtn = el.closest(".roll-dmg-hit-group")?.querySelector(".wh-apply-dmg-btn");
        if (applyBtn) {
          const current = parseInt(applyBtn.dataset.damage) || 0;
          const next = current + (parseInt(ds.delta) || 0);
          applyBtn.dataset.damage = String(next);
          const b = applyBtn.querySelector("b");
          if (b) b.textContent = String(next);
          // В сам ChatMessage — иначе «Применить урон» у ГМа видит старое число (wdbc-t3c3t.9).
          await persistDamageBoost(applyBtn, { damage: next, deadlyTrap: true });
        }
        el.disabled = true;
        el.textContent = "🪤 Смертельная Ловушка применена";
        const actor = ds.attackerUuid ? await fromUuid(ds.attackerUuid).catch(() => null) : null;
        if (actor) await markLegacyDeadlyTrapUsed(actor);
      });
    });

    // Задержка (стр. 12) — «Вмешаться: кто первый?» против того, чей сейчас Ход.
    html.querySelectorAll(".wh-delay-interrupt-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await resolveDelayInterruptClick(ev.currentTarget.dataset.actorUuid);
      });
    });

    // Караул (wdbc-1rno.27) — выбор режима очереди списывает бюджет,
    // назначает цель и катает Подавление+20 у обстрелянного.
    html.querySelectorAll(".wh-overwatch-fire-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        await resolveOverwatchFireClick(ds.shooterUuid, ds.moverUuid, ds.mode);
      });
    });
    // Hair Trigger/Палец на Спуске (wdbc-1rno.37) — победа во встречном
    // тесте разыгрывается за столом, кнопка только фиксирует её исход.
    html.querySelectorAll(".wh-overwatch-hair-trigger-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await resolveOverwatchHairTriggerClick(ev.currentTarget.dataset.shooterUuid);
      });
    });

    // Удар Ассасина (wdbc-qpcg) — раз в Раунд после рукопашной атаки: Acrobatics+0 → Полудвижение свободным действием
    html.querySelectorAll(".wh-assassin-strike-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await resolveAssassinStrikeClick(ev.currentTarget.dataset.attackerUuid);
      });
    });

    // Охотник на Танки (Талант Стрелка, 3-5fbf): опознать модель техники — Common Lore (War)−10.
    html.querySelectorAll(".wh-tank-hunter-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        await resolveTankHunterClick(ds.attackerUuid, ds.targetUuid);
      });
    });

    // Гренадер (Талант Метания, 3-8318): смещение промахнувшейся гранаты — уменьшить на BS.b / перебросить направление.
    const grenadierNote = el => {
      const root = el.closest(".roll-allout-note");
      return { distEl: root?.querySelector(".wh-scatter-dist"), dirEl: root?.querySelector(".wh-scatter-dir"), iconEl: root?.querySelector(".wh-scatter-dir-icon"), dirNEl: root?.querySelector(".wh-scatter-dir-n") };
    };
    // «Раз на карточку» держит флаг сообщения (runCardOnce), а не только погашенная кнопка: после F5 и у другого клиента
    // она остаётся серой (Sahara pyromaniac-20 п.2).
    html.querySelectorAll(".wh-grenadier-reduce-btn").forEach(btn => {
      if (cardOnceUsed(message, "grenadierReduceUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const done = await runCardOnce(message, "grenadierReduceUsed", async () => {
          el.disabled = true;
          const { grenadierReduceScatter, persistScatter } = await import("./combat/grenadier.mjs");
          const { to } = await grenadierReduceScatter(grenadierNote(el), parseInt(el.dataset.reduce || "0", 10) || 0);
          await persistScatter(message, { dist: to });
          return true;
        }, "Смещение гранаты с этой карточки уже уменьшали.");
        if (done) el.disabled = true;
      });
    });
    html.querySelectorAll(".wh-grenadier-reroll-btn").forEach(btn => {
      if (cardOnceUsed(message, "grenadierRerollUsed")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const done = await runCardOnce(message, "grenadierRerollUsed", async () => {
          el.disabled = true;
          const { grenadierRerollDirection, persistScatter } = await import("./combat/grenadier.mjs");
          const { dir } = await grenadierRerollDirection(grenadierNote(el));
          await persistScatter(message, { dirLabel: dir.label, dirIcon: dir.icon, dirN: dir.n });
          return true;
        }, "Направление смещения с этой карточки уже перебрасывали.");
        if (done) el.disabled = true;
      });
    });

    // Поколотить (Талант Метания, 3-8318): S+0 цели со штрафом по весу снаряда, Провал — Ничком (combat/clobber.mjs).
    html.querySelectorAll(".wh-clobber-btn").forEach(btn => {
      if (cardOnceUsed(message, CLOBBER_CARD_FLAG)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const done = await resolveClobberClick(ds.attackerUuid, ds.targetUuid, ds.mod, message);
        if (done) el.disabled = true;
      });
    });

    // Снайпер Ужаса (Талант Стрелка, 3-5fbf): Intimidate(BS)+0 → Подавление врагов в радиусе (combat/terror-sniper.mjs).
    html.querySelectorAll(".wh-terror-sniper-btn").forEach(btn => {
      if (cardOnceUsed(message, "terrorSniperRolled")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const ds = el.dataset;
        const done = await resolveTerrorSniperClick(ds.attackerUuid, ds.targetTokenUuid, message);
        if (done) el.disabled = true;
      });
    });
    html.querySelectorAll(".wh-terror-suppress-btn").forEach((btn, rowIndex) => {
      const rowKey = terrorSuppressKey(rowIndex);
      if (rowKey && cardOnceUsed(message, rowKey)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const knows = !!el.closest(".wh-terror-row")?.querySelector(".wh-terror-knows-cb")?.checked;
        el.disabled = true;
        const done = await terrorSuppressOnCard(message, rowIndex, el.dataset.actorUuid, el.dataset.attackerUuid, knows);
        if (!done) el.disabled = false;
      });
    });

    // Лазерный Прицел (Основная книга, «Прицелы»): точку лазера могут заметить — Awareness−10 каждого врага
    // (combat/laser-sight.mjs). Строки — на шёпоте ГМу, который уходит сам после атаки; жмёт ГМ.
    html.querySelectorAll(".wh-laser-notice-btn").forEach((btn, rowIndex) => {
      const rowKey = laserSpotKey(rowIndex);
      if (rowKey && cardOnceUsed(message, rowKey)) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const knows = !!el.closest(".wh-laser-row")?.querySelector(".wh-laser-knows-cb")?.checked;
        el.disabled = true;
        const done = await laserDotNoticeOnCard(message, rowIndex, el.dataset.actorUuid, el.dataset.attackerUuid, knows);
        if (!done) el.disabled = false;
      });
    });

    // Ас Оператор (combat/ace-operator.mjs): −A.b Провалов вождения за Очко Бесчестия, раз на карточку.
    html.querySelectorAll(".wh-ace-operator-btn").forEach(btn => {
      // Встречный Вираж против Тарана: метка у каждой стороны своя (combat/ace-operator.mjs::aceOperatorOnceKey).
      const onceKey = btn.dataset.kind !== "swerveRam" ? "aceOperatorUsed"
        : (btn.dataset.side === "ram" ? "aceOperatorUsedRam" : "aceOperatorUsedSwerve");
      if (cardOnceUsed(message, onceKey)) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { useAceOperator } = await import("./combat/ace-operator.mjs");
        if (await useAceOperator(message, el.dataset)) el.disabled = true;
      });
    });

    // Избавление Аркхана: +1 Усталость или −1 заряд Актуаторных Банков, бионика держится в поле Haywire 7+.
    html.querySelectorAll(".wh-arkhan-btn").forEach(btn => {
      if (cardOnceUsed(message, "arkhanUsed")) btn.disabled = true;
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;
        const { useDeliveranceOfArkhan } = await import("./combat/skitarii-modules.mjs");
        if (await useDeliveranceOfArkhan(message, el.dataset)) html.querySelectorAll(".wh-arkhan-btn").forEach(b => { b.disabled = true; });
      });
    });

    // Непоглощаемый урон в Ходовую техники (Трудный Ландшафт) → Структура
    html.querySelectorAll(".wh-vehicle-track-dmg-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const ds = ev.currentTarget.dataset;
        const actor = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : game.actors.get(ds.actorId);
        if (!actor) return ui.notifications.warn("⚠️ Машина не найдена.");
        if (!actor.isOwner) return ui.notifications.warn("Урон машине применяет её владелец (или МИ).");
        const dmg = parseInt(ds.dmg || "0") || 0;
        const { currentValue, newValue } = await applyStructureLoss(actor, dmg);
        ui.notifications.info(`${actor.name}: Ходовая повреждена — Структура ${currentValue} → ${newValue} (−${dmg}).`);
      });
    });

    // Применение урона Прочности к выбранному кораблю-цели
    html.querySelectorAll(".wh-ship-dmg-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await _applyShipHullDamage(parseInt(ev.currentTarget.dataset.hi || "0"));
      });
    });

    // Забирающее жизни (Lifetaker): урон CP кораблю-цели — жмёт тот, у кого
    // есть права на цель (обычно ГМ), сама карточка атаки прав не требует.
    html.querySelectorAll(".wh-ship-cp-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const cpDmg = parseInt(ev.currentTarget.dataset.cp || "0");
        if (!cpDmg) return;
        const targeted = [...(game.user?.targets ?? [])].map(t => t.actor ?? t.document?.actor).find(a => a?.type === "ship");
        const selected = (canvas.tokens?.controlled ?? []).map(t => t.actor).find(a => a?.type === "ship");
        const actor = targeted || selected;
        if (!actor) return ui.notifications.warn("⚠️ Отметьте или выберите токен корабля-цели!");
        const cpNow = Number(actor.system.crew?.population) || 0;
        await actor.update({ "system.crew.population": Math.max(0, cpNow - cpDmg) });
        ui.notifications.info(`${actor.name}: Забирающее жизни — CP ${cpNow} → ${Math.max(0, cpNow - cpDmg)}`);
      });
    });

    // Отметить пустотные щиты корабля-цели схлопнутыми (VS = 0)
    html.querySelectorAll(".wh-ship-vs-btn").forEach(btn => {
      if (cardOnceUsed(message, "shipShieldsSpent")) btn.disabled = true;
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const targeted = [...(game.user?.targets ?? [])].map(t => t.actor ?? t.document?.actor).find(a => a?.type === "ship");
        const selected = (canvas.tokens?.controlled ?? []).map(t => t.actor).find(a => a?.type === "ship");
        const actor = targeted || selected;
        if (!actor) return ui.notifications.warn("⚠️ Отметьте или выберите токен корабля-цели!");
        // Кнопка вычитает щиты, а не ставит галочку: второе нажатие сняло бы их ещё раз.
        if (cardOnceUsed(message, "shipShieldsSpent")) return ui.notifications.warn("Щиты по этой карточке уже сняты.");
        btn.disabled = true;
        await markCardOnce(message, "shipShieldsSpent");
        // Прочность щитов (rules/ship-power.mjs): погашенные попадания снимают щиты, на нуле — схлопнулись.
        const absorbed = Number(btn.dataset.absorbed);
        const { shieldsAfterAbsorb } = await import("./rules/ship-power.mjs");
        const upd = absorbed > 0 ? shieldsAfterAbsorb(actor.system, actor.system.derived?.voidShieldsBase, absorbed)
          : { "system.voidShieldsDown": true };
        await actor.update(upd);
        ui.notifications.info(upd["system.voidShieldsDown"]
          ? `${actor.name}: пустотные щиты схлопнулись — в начале его СХ поднимется половина VS.`
          : `${actor.name}: щитов осталось ${actor.system.derived?.chars?.voidShields ?? 0}.`);
      });
    });

    // Выжигание Души (с Психосилового оружия при попадании)
    html.querySelectorAll(".wh-soulburn-btn").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await _resolveSoulBurn(ev.currentTarget.dataset.attackerId, { weaponId: ev.currentTarget.dataset.weaponId || "", heart: ev.currentTarget.dataset.heart === "1" });
      });
    });

    // ── ПКМ по сообщению с броском — переброс / +10 за Очки Судьбы ────────
    _attachFateContextMenu(message, html);
  });
}

// ── Применение урона Прочности к кораблю-цели ────────────────────────────────
// Сначала берём отмеченную (target) цель-корабль, иначе выбранный токен.
// Сама формула (HI + пропорциональный CP/CM) — module/combat/ship-node-damage.mjs
// ::applyHullDamage, общая с авто-взрывом Explosive (wdbc-qhwb).
async function _applyShipHullDamage(dmg) {
  const targeted = [...(game.user?.targets ?? [])]
    .map(t => t.actor ?? t.document?.actor).find(a => a?.type === "ship");
  const selected = (canvas.tokens?.controlled ?? [])
    .map(t => t.actor).find(a => a?.type === "ship");
  const actor = targeted || selected;
  if (!actor) return ui.notifications.warn("⚠️ Отметьте (target) или выберите токен корабля-цели!");

  const { cur, next, lost } = await applyHullDamage(actor, dmg);
  const half = next === 0 ? " — ПОЛУРАЗРУШЕН!" : "";
  ui.notifications.info(`${actor.name}: Прочность ${cur} → ${next} (−${Number(dmg) || 0})${lost ? `, экипаж −${lost} CP/CM` : ""}${half}`);
  // Полуразрушенный корабль: урон сквозь броню — Критическое попадание по величине урона (гл. V).
  const { crippledCritIndex, getShipCrit } = await import("./constants/ship-combat.mjs");
  const idx = crippledCritIndex(cur, dmg);
  const ce = idx ? getShipCrit(idx) : null;
  if (ce) await postTestCard(actor, {
    icon: "💥", title: `${foundry.utils.escapeHTML(actor.name)}: Критическое попадание (полуразрушен)`,
    lines: [`<div class="roll-threshold">Урон сквозь броню ${Number(dmg) || 0} → строка ${idx}</div>`],
    sections: [`<div class="roll-damage-section"><div class="roll-damage-label"><b>${esc(ce.name)}</b></div><div class="roll-distort-desc">${ce.text}</div></div>`]
  });
}

// ── Применение эффекта свойства оружия (Оглушающее, Ослепляющее и т.п.) ──────
// Экспорт с подчёркиванием — тот же приём, что _resolveSoulBurn выше:
// внутренняя функция обработчика клика, но тестируемая напрямую (wdbc-5tz),
// без симуляции самого клика по карточке чата.
/**
 * Подсказка «сначала примените урон» для кнопок «при пробитии брони» (Rad/Toxic…).
 * Называет ЦЕЛЬ атаки с карточки, а не выделенный токен: выделен стрелок — игрок
 * видел его имя и думал, что урон надо применять к нему (wdbc-rad-button-msg).
 */
export function breachFirstWarning(label, actor, messageId) {
  const targetUuid = globalThis.game?.messages?.get?.(messageId)?.flags?.["warhammer-dbc"]?.attack?.targetUuid;
  const target = targetUuid ? globalThis.fromUuidSync?.(targetUuid) : null;
  const targetActor = target?.actor ?? target ?? null;
  const tail = "эффект срабатывает только при пробитии брони (Shift — наложить вручную).";
  if (targetActor && targetActor.uuid !== actor?.uuid) {
    return `⚠️ ${label}: выделен ${actor?.name ?? "не тот токен"}, а цель атаки — ${targetActor.name}. Выделите ${targetActor.name} и сначала примените к нему урон этой атаки — ${tail}`;
  }
  return `⚠️ ${label}: сначала примените урон этой атаки к ${targetActor?.name ?? actor?.name ?? "цели"} — ${tail}`;
}

/**
 * Grav (05-01): модификатор теста S — −(20×Размер)−(3×AP на торсе). AP торса —
 * без T.b (absorption.body хранит AP + T.b, documents/actor.mjs).
 */
export function gravTestMod(actor) {
  const size = Math.max(0, sizeOf(actor));
  const abs = actor?.system?.absorption ?? {};
  const torsoAP = Math.max(0, Number(abs.armorOnly?.body ?? ((Number(abs.body) || 0) - (Number(abs.toughnessBonus) || 0))) || 0);
  return 0 - (20 * size + 3 * torsoAP);
}

export async function _applyWeaponPropEffect(ds, { messageId = "", force = false } = {}) {
  // forceActorUuid (wdbc-z5mn) — цель уже известна на 100% (Встречная атака:
  // Shocking у Электродуги бьёт по нападающему, не по выбранному на сцене
  // токену) — тот же приём, что data-force-target у кнопки урона выше:
  // резолвим актора по uuid, не требуя от игрока целиться заново.
  let actor;
  if (ds.wpForceActorUuid) {
    const doc = await fromUuid(ds.wpForceActorUuid).catch(() => null);
    actor = doc?.actor ?? doc ?? null;
    if (!actor) return ui.notifications.warn("⚠️ Цель эффекта не найдена (возможно, удалена).");
    // Права на изменение актора (wdbc-5tz) — forceActor резолвит по uuid
    // без обычного requireControlledActor, поэтому кнопку физически может
    // нажать любой, кто видит карточку (например, защищающийся из
    // любопытства). Без этой проверки actor.update() ниже по коду упал бы
    // сырой ошибкой прав Foundry уже ПОСЛЕ броска — результат теста просто
    // пропадал бы, ничего не объясняя. Проверяем ДО броска и отказываем
    // понятным сообщением, не трогая кубики вовсе.
    if (!actor.isOwner) {
      return ui.notifications.warn(`⚠️ Нет прав менять ${actor.name} — эффект применит владелец или МИ.`);
    }
  } else {
    actor = requireControlledActor("⚠️ Выберите токен цели на сцене!");
    if (!actor) return;
  }
  const label     = ds.wpLabel    || "Эффект";
  const propKey   = ds.wpKey      || "";
  // Щит погасил все попадания этой карточки по цели — эффектов свойств нет (3-core-399d). Shift-клик — ГМ вручную.
  if (!force && messageId) {
    const { allHitsShielded } = await import("./rules/shielded-hit.mjs");
    if (allHitsShielded(actor.getFlag?.("warhammer-dbc", "lastBreach"), messageId)) {
      return ui.notifications.warn(`${label}: щит ${actor.name} погасил попадание — эффект не применяется.`);
    }
  }
  // Ледниковый Панцирь гасит Flame/Concussive/Snare ценой 1 AP; хвост силы делает цель невосприимчивой.
  const psyImmune = ds.wpPsyTail ? psyTailEffectImmune(ds.wpPsyTail, actor, propKey) : "";
  const iced = !psyImmune && carapaceNullifies(actor, propKey, ds.wpPsyItemUuid || "");
  if (psyImmune || iced) {
    const why = psyImmune || `Ледяной панцирь гасит свойство. ${await loseCarapaceAp(actor)}`;
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">${esc(why)}</span></div></div>`
    });
  }
  const kind      = ds.wpKind      || "";
  // Считается другим свойством для иммунитета (Monofilament → Snare, книга:
  // «Считается Snare в расчёте эффектов и иммунитетов»).
  const immunityAlias = ds.wpImmunityAlias || "";

  // Иммунитет к свойству оружия (wdbc-plsf) — Мутации/Дары вроде «Пылающее
  // Тело»/«Щит Чистоты» дают weaponPropertyImmunity.<key> через Механику.
  // Иммунитет ВИЗОРА к Blinding (Фото-Визор/Охотничий Визор Good.Q+) — отдельный ключ blindingVisor, чтобы
  // Поджигатель (Избирательный выстрел в голову, data-wp-igniter="head") мог пройти мимо визора, но не мимо
  // настоящего иммунитета (мутация «зеркальная кровь» и т.п.).
  const visorImmune = propKey === "blinding" && ds.wpIgniter !== "head" && ds.wpPsyTail !== "flash" && hasWeaponPropertyImmunity(actor, "blindingVisor");
  // Истинная Гниль (Чумной Монах): трупный яд бьёт демонов, машины и Существ из Кошмаров как плоть.
  const trueRotPierce = ds.wpTrueRot === "1" && ds.wpCondition === "poisoned" && trueRotBypassesImmunity(actor);
  if (!trueRotPierce && (visorImmune
    || (propKey && hasWeaponPropertyImmunity(actor, propKey))
    || (immunityAlias && hasWeaponPropertyImmunity(actor, immunityAlias)))) {
    // Не карточка теста (wdbc-kuun): иммунитет отменяет эффект ДО броска —
    // ни кубов, ни Порога, только уведомление.
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Иммунитет — эффект не применён</span></div>
      </div>`
    });
  }
  // wdbc-zlx7: порог Успехов, масштабируемый Размером ЦЕЛИ (Force Bolt:
  // «требование удваивается за каждый уровень Размера >0») — базовый порог
  // уже прошёл фильтр filterPropsBySuccesses (иначе кнопки бы не было),
  // здесь только пересчёт под РЕАЛЬНОГО кликнутого actor, известного только
  // сейчас. Свойства без requiredSuccessesScalesSize (все остальные) эту
  // ветку не задевают — reqSuccesses без scale уже отфильтрован строителем
  // кнопки, повторно проверять нечего.
  const reqSuccesses = parseInt(ds.wpRequiredSuccesses || "0") || 0;
  if (reqSuccesses > 0 && ds.wpRequiredSuccessesSize === "1") {
    const size = Math.max(0, sizeOf(actor));
    const effectiveReq = reqSuccesses * Math.pow(2, size);
    const deg = parseInt(ds.wpDeg || "0") || 0;
    if (deg < effectiveReq) {
      return ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${label} → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-success">Недостаточно Успехов для Размера ${size} цели (нужно ${effectiveReq}+, было ${deg}) — эффект не применён</span></div>
        </div>`
      });
    }
  }
  // Танец Пламени (rules/fire-dance.mjs): «одну цель» — кнопка срабатывает раз
  // на карточку; выбор сделан нажатием, независимо от исхода теста.
  const fireDance = ds.wpFireDance === "1";
  if (fireDance) {
    const fdMsg = game.messages?.get?.(messageId) ?? null;
    if (fdMsg && cardOnceUsed(fdMsg, FIRE_DANCE_CARD_KEY)) {
      return ui.notifications.warn("⚠️ Танец Пламени: цель с этой карточки уже выбрана.");
    }
    if (fdMsg) await markCardOnce(fdMsg, FIRE_DANCE_CARD_KEY);
  }
  const condition = ds.wpCondition || "";
  const testChar  = ds.wpTestChar  || "";
  const testMod   = parseInt(ds.wpTestMod || "0");
  const perDoP    = ds.wpLevelPerDop === "1" || ds.wpLevelPerDop === "odd";
  const useRounds = ds.wpRounds === "1";
  const fixedRnd  = parseInt(ds.wpFixedRounds || "0");
  // Истинная Гниль: цели, обычно не иммунные к яду, получают 2d10 вместо 1d10.
  const dmgFormula   = (ds.wpTrueRot === "1" && ds.wpCondition === "poisoned" && !trueRotBypassesImmunity(actor))
    ? trueRotDamage(ds.wpDamage || "") : (ds.wpDamage || "");
  const rating       = parseInt(ds.wpRating || "0");
  const isProvaly    = ds.wpProvaly === "1";
  const provalyMult  = parseInt(ds.wpProvalyMult || "1");
  const provalyAdd   = parseInt(ds.wpProvalyAdd  || "0");
  const minDoP       = parseInt(ds.wpMinDop || "1") || 1;
  const vehicleFlat  = ds.wpVehicleFlat === "1";
  const armorPen     = ds.wpArmorPen === "1";
  // Имя заряженного боеприпаса этого выстрела (wdbc-utaw) — нужно только
  // Гиперросту (module/apps/hyper-growth.mjs), чтобы отличить СВОЙ тик яда
  // от чужого Toxic; остальным свойствам не нужно и не используется.
  const ammoName     = ds.wpAmmoName || "";
  const rollMode  = game.settings.get("core", "rollMode");

  // Bane и т.п. (vehicleFlatDamage): против Техники тест/provalyDamage не
  // применяются вовсе — рейтинг X идёт в Структуру напрямую, без броска.
  if (vehicleFlat && actor.type === "vehicle") {
    const { currentValue, newValue, newCritical, gotCritical } = await applyStructureLoss(actor, rating);
    // Не карточка теста (wdbc-kuun): рейтинг уходит в Структуру напрямую,
    // «автоматически, без теста» — броска и Порога у этой ветки нет.
    return ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${label} → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-failure">Техника: ${rating} непоглощаемого урона (автоматически, без теста)</span></div>
          <div class="roll-threshold">Структура: <b>${currentValue}</b> → <b>${newValue}</b>${gotCritical ? ` (крит. ${newCritical})` : ""}</div>
        </div>`,
      rolls: [],
      sound: null
    }, rollMode));
  }

  // Газ (Газовая Бомба, стр. 188): «автоматически пробивает негерметичную броню» — герметичную не берёт.
  if (ds.wpGas && !force && actor.system?.sealedFullSuit) {
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Герметичная броня — газ не берёт</span></div></div>`
    });
  }

  // «При пробитии брони» (Rad/Toxic/Сновидение/Погибель; стр. 42,
  // wdbc-x1nz.2.79): эффект срабатывает, только если урон ЭТОЙ карточки,
  // применённый к цели, пробил её броню (combat/damage.mjs пишет итог во
  // flags.lastBreach). Технику и Орду не проверяем — у них свой учёт брони,
  // пробитие там не считается. Shift-клик — ГМ накладывает вручную.
  if (ds.wpOnBreach === "1" && !force && messageId && actor.type !== "vehicle" && actor.type !== "horde") {
    const rec = actor.getFlag?.("warhammer-dbc", "lastBreach");
    if (rec?.messageId !== messageId) {
      return ui.notifications.warn(breachFirstWarning(label, actor, messageId));
    }
    // Облучить: для свойства Rad пробитие считается без удвоения AP (radBreached пишет damage.mjs).
    const breachedForThis = (propKey === "rad" && rec.radBreached != null) ? rec.radBreached : rec.breached;
    if (!breachedForThis) {
      return ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${label} → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-success">Броня не пробита — эффект не применён</span></div>
        </div>`
      });
    }
  }

  // Rad (X) (wdbc-x1nz.10): X урона в T без теста и счёт «10+ за бой» —
  // combat/radiation.mjs. Ни теста сопротивления, ни Состояния, ни урона в
  // Раны ниже у этого свойства нет.
  if (ds.wpRadiation === "1") return applyRadHit(actor, { formula: dmgFormula, label, daemonBypass: ds.wpDaemonBypass === "1" });

  // Огонь по Орде («Орды», Психологический урон): Горения у толпы нет —
  // провал теста вместо него стоит психологического урона, равного урону в
  // Магнитуду от этого попадания. Раньше ветка ниже писала Орде несуществующие
  // Горение и Раны — кнопка молча ничего не делала.
  // Яд по Технике (Виды Урона, wdbc-x1nz.2.82): токсическое «действует только
  // на живых существ» — Отравление и его урон машине не накладываются.
  if (actor.type === "vehicle" && condition === "poisoned") {
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Яд действует только на живых — Технику не травит</span></div>
      </div>`
    });
  }
  if (actor.type === "horde" && condition === "burning") {
    return rollHordeFlameTest(actor, { testChar: testChar || "ag", testMod, messageId, force, label });
  }
  // Иммунитет к ядам (Изуверская Физиология Наги и т.п., wdbc naga): Toxic
  // не травит вовсе — ни теста, ни Отравления, ни доп. урона. Одного
  // иммунитета к Состоянию (kind:"condition") мало: урон ниже катится и без
  // наложенного Отравления.
  if (condition === "poisoned" && !trueRotPierce) {
    // Оружие-обходчик Daemonic: иммунитет к ядам, который даёт ТОЛЬКО Daemonic, не работает.
    const daemonPierce = (ds.wpDaemonBypass === "1" && poisonImmunityOnlyDaemonic(actor, ruleFlagSources(actor, "poison.immune")))
      // Асфикс (rules/ammo-hit.mjs): яд игнорирует Daemonic и Stuff of Nightmares.
      || (isAsphyxAmmoName(ammoName) && asphyxPiercesImmunity(ruleFlagSources(actor, "poison.immune")));
    const poisonImmune = daemonPierce ? "" : poisonImmunitySource(actor);
    if (poisonImmune) {
      return ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result">
          <div class="roll-header">${label} → ${esc(actor.name)}</div>
          <div class="roll-outcome"><span class="roll-success">${esc(poisonImmune)}: иммунитет к ядам — ни Отравления, ни урона</span></div>
        </div>`
      });
    }
  }

  const allRolls = [];

  // Grav (05-01): «Цели Размером 4+ иммунны»; тест S−(20×Размер)−(3×AP на торсе);
  // при провале — 1d10+Провалы I(Cr) в случайную ногу (в торс, если цель уже лежит).
  const gravSize = Math.max(0, sizeOf(actor));
  if (kind === "grav" && actor.type !== "vehicle" && gravSize >= 4) {
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-threshold">Размер ${gravSize}: цели Размером 4+ иммунны к Граву</div></div>`
    });
  }
  // Grav по технике (стр. 167, rules/grav-vehicle.mjs): вместо теста S — Размер×2
  // непоглощаемого урона в Шасси, SPD 0 на 1 Раунд, Шагоходу/Скиммеру/Самолёту —
  // тест пилота Operate(A)−10 с Манёвренностью. Размер 4+ иммунны.
  if (kind === "grav" && actor.type === "vehicle") {
    const gv = gravVehicleEffect(actor);
    if (gv.immune) {
      return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${label} → ${esc(actor.name)}</div>
          <div class="roll-threshold">Размер ${gv.size}: цели Размером 4+ иммунны к Граву</div></div>` });
    }
    const cur = Number(actor.system.structure?.value) || 0;
    const next = Math.max(0, cur - gv.damage);
    const overflow = Math.max(0, gv.damage - cur);
    const now = game.time?.worldTime ?? 0;
    await actor.update({
      "system.structure.value": next,
      "system.structure.critical": (Number(actor.system.structure?.critical) || 0) + overflow,
      [`flags.warhammer-dbc.${GRAV_STOP_FLAG}`]: now + SECONDS_PER_COMBAT_ROUND
    });
    const pilot = gv.pilotFail
      ? `<div class="roll-threshold">Пилот: тест Operate(A)${gv.pilotMod >= 0 ? "+" : ""}${gv.pilotMod} (−10 и Манёвренность ${gv.pilotMod + 10 >= 0 ? "+" : ""}${gv.pilotMod + 10}) — провал: машина ${gv.pilotFail}.</div>` : "";
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${label} → ${esc(actor.name)}</div>
        <div class="roll-threshold">Размер ${gv.size}: ${gv.damage} непоглощаемого урона в Шасси — Структура ${cur} → ${next}${overflow ? `, Крит. +${overflow}` : ""}. SPD 0 на 1 Раунд.</div>${pilot}</div>` });
  }
  const gravWasProne = !!actor.system?.conditions?.prone;
  const gravMod = (kind === "grav" && actor.type !== "vehicle") ? gravTestMod(actor) : 0;

  // Тест сопротивления цели (если задана характеристика)
  let resisted = false, deg = 1;
  let resistThreshold = "", resistOutcome = "";
  if (testChar) {
    const charTotal = actor.system.characteristics?.[testChar]?.total ?? 0;
    // Общий сбор модификаторов (wdbc-ct65.2): тест Сопротивления считался
    // мимо реестра правил — ни Усталость, ни Черты на эту характеристику
    // в него не попадали.
    // poisonTest (wdbc-1rno.1): единственная точка в системе, где реально
    // кидается «тест против яда» — только у condition==="poisoned" (Toxic),
    // остальные свойства оружия (Concussive/Flame/…) идут тем же кодом с
    // другим condition и этот флаг не несут.
    // stunTest (Талант Сопротивление, Stun): Оглушающее/Concussive и прочие
    // свойства, накладывающие Оглушение, — тот же единственный тест на Оглушение.
    const resistMods = collectTestMods(actor, { kind: "skill", char: testChar,
      poisonTest: condition === "poisoned", stunTest: condition === "stunned" });
    // Пироман (rules/flamer-talents.mjs): тест против загорания от Spray+Flame — цель в зоне Укрытия получает −20.
    const pyromaniac = ds.wpPyromaniac === "1" && condition === "burning";
    // −20 получают только ВРАГИ стрелка (книга: «враги в укрытиях»): союзник/нейтрал в укрытии
    // и цель, для которой стрелка не нашли (старая кнопка без uuid), штрафа не несут.
    let pyroEnemy = false;
    if (pyromaniac && ds.wpPyromaniacAttacker) {
      const shooter = await fromUuid(ds.wpPyromaniacAttacker).catch(() => null);
      pyroEnemy = _tokenRelationshipOf(shooter, actor) === "enemy";
    }
    const pyroCoverMod = pyroEnemy
      ? pyromaniacCoverPenalty(coverApForToken(actor.getActiveTokens?.()?.[0] ?? null)) : 0;
    // Противогаз/Респиратор/Затычки (rules/gas.mjs): вдыхаемый газ без окна теста — лучший из надетых, сам.
    const gasGuard = ds.wpGas === "breath" ? gasProtectionBonus(actor) : null;
    const threshold = charTotal + testMod + gravMod + resistMods.total + pyroCoverMod + (gasGuard?.value ?? 0);
    // Преимущество против яда (Крепкий как Камень, rules/squat-traits.mjs):
    // дважды, берётся лучший — тот же бросок, что у Кубика диалога.
    let { rv, rolls: resistRolls, rerollNote } =
      await rollD100WithReroll(poisonResistReroll(actor, condition));
    allRolls.push(...resistRolls);
    // Alchem Monster / Алхимическое Чудовище (Репликант): «должен
    // перебрасывать успешные тесты против ядов» — один раз, второй окончателен.
    // Идёт ПОСЛЕ Преимущества: оба правила у одного носителя складываются
    // в «лучший из двух, но успех всё равно перебрасывается».
    let alchemNote = "";
    // Отравитель (Талант Медика): тот же переброс успеха, если яд пришёл
    // Избирательным попаданием атакующего с Талантом (data-wp-poisoner).
    if (condition === "poisoned"
        && mustRerollSuccess(testOutcome(rv, threshold).success, hasFleshmetalFlag(actor, ALCHEM_MONSTER) || ds.wpPoisoner === "1")) {
      const first = rv;
      const roll = await new Roll("1d100").evaluate();
      allRolls.push(roll);
      rv = roll.total;
      const who = hasFleshmetalFlag(actor, ALCHEM_MONSTER) ? "Алхимическое Чудовище" : "Отравитель";
      alchemNote = `<div class="roll-threshold">⚗️ ${who}: успех против яда (${first}) обязательно перебрасывается → <b>${rv}</b></div>`;
    }
    // Пироман: УСПЕШНЫЙ тест против загорания перебрасывается (один раз, второй окончателен).
    // Поджигатель (торс): то же правило — «должна перебрасывать успешный тест A, чтобы не загореться».
    const igniterTorso = ds.wpIgniter === "torso" && condition === "burning";
    // Веретено в Огне (rules/psy-fields.mjs): то же — успех против свойства Flame перебрасывается.
    const loom = condition === "burning" && loomRerolls(actor);
    if ((pyromaniac || igniterTorso || loom) && mustRerollSuccess(testOutcome(rv, threshold).success, true)) {
      const first = rv;
      const roll = await new Roll("1d100").evaluate();
      allRolls.push(roll);
      rv = roll.total;
      alchemNote += `<div class="roll-threshold">🔥 ${pyromaniac ? "Пироман" : igniterTorso ? "Поджигатель" : "Веретено в Огне"}: успех против загорания (${first}) обязательно перебрасывается → <b>${rv}</b></div>`;
    }
    ({ success: resisted, deg } = testOutcome(rv, threshold));
    // Замена Крови «Алкоголь» (597-r6): облитый спиртом проваливает тест против Загорания сам.
    if (resisted && condition === "burning") {
      const { alcoholSoaked } = await import("./rules/blood-replacement.mjs");
      if (alcoholSoaked(actor, game.time?.worldTime ?? 0)) {
        resisted = false;
        alchemNote += `<div class="roll-threshold">🍶 Облит спиртом (Замена Крови): тест против Загорания проваливается автоматически</div>`;
      }
    }
    // Глоток Реальности (руническая вязь, стр. 434, core-9): провал против
    // Hallucinogenic — тест W+0, при Успехе считается, что тест пройден.
    if (!resisted && condition === "hallucinogenic" && hasRuleFlag(actor, SIP_OF_REALITY_KEY)) {
      const wt = await rollConditionCharTest(actor, "wp", 0);
      allRolls.push(wt.roll);
      alchemNote += `<div class="roll-threshold">${rollIcon("warp", "#c06fff")}Глоток Реальности: тест W+0 (<b>${wt.eff}</b>): <b>${wt.rv}</b> — ${wt.success ? "Успех, тест против галлюцинаций считается пройденным" : "Провал"}</div>`;
      if (wt.success) resisted = true;
    }
    // Скользить за Ударами (Талант Пугилиста, core-12 п.10): безоружная атака в
    // голову с Concussive — второй тест через A, Успех по любому из двух.
    if (!resisted && propKey === "concussive" && testChar === "t") {
      const { rollingWithPunchesDoubleTest } = await import("./rules/pugilist-talents.mjs");
      if (rollingWithPunchesDoubleTest(actor, { unarmed: ds.wpUnarmed === "1", unseen: ds.wpUnseen === "1", hitLocation: ds.wpHitLocation || "" })) {
        const agMods = collectTestMods(actor, { kind: "skill", char: "ag", stunTest: true });
        const agThr = (actor.system.characteristics?.ag?.total ?? 0) + testMod + agMods.total;
        const agRoll = await new Roll("1d100").evaluate();
        allRolls.push(agRoll);
        const agOk = testOutcome(agRoll.total, agThr).success;
        alchemNote += `<div class="roll-threshold">🥊 Скользить за Ударами: второй тест через A (<b>${agThr}</b>): <b>${agRoll.total}</b> — ${agOk ? "Успех, Оглушение не прошло" : "тоже провал"}</div>`;
        if (agOk) resisted = true;
      }
    }
    // Плашка Бросок/Режим/Порог — общим сборщиком (wdbc-fyvv): слагаемые
    // перечисляются в подсказке ячейки Порога, как в боевых карточках.
    resistThreshold = rollStatLine({
      label: testChar.toUpperCase(), base: charTotal,
      parts: [testMod !== 0 ? `${testMod >= 0 ? "+" : ""}${testMod}` : "", gravMod ? `Грав: Размер и AP торса ${gravMod}` : "", ...resistMods.parts, pyroCoverMod ? `Пироман: в укрытии ${pyroCoverMod}` : "", gasGuard ? `${gasGuard.label} +${gasGuard.value}` : ""],
      threshold, rv
    }) + alchemNote;
    resistOutcome = rerollNote + (resisted
      ? `<span class="roll-success">Цель сопротивилась — эффект не наложен</span>`
      : `<span class="roll-failure">Провал (${deg} ст.) — эффект наложен</span>`);
  }

  // Состояния, которые накладываем при провале. minDoP (Вибро — Ничком только
  // при 5+ Провалах, не при любом провале) отсекает состояние по degrees of
  // failure, не влияя на сам факт провала теста/доп. урон.
  const conditionsToApply = [];
  if (kind === "grav") conditionsToApply.push("prone", "pinned");
  else if (condition && deg >= minDoP) conditionsToApply.push(condition);
  // Concussive (05-01): «На S.b+ Провалов ее также Сбивает с ног» — S.b цели.
  if (propKey === "concussive" && condition === "stunned" && deg >= 1
      && deg >= (Number(actor.system?.characteristics?.s?.bonus) || 0)) conditionsToApply.push("prone");

  let appliedNote = "";
  let ignitedNow = false;   // Загорание реально наложено этим тестом (для второго шага Поджигателя)
  if (!resisted && conditionsToApply.length) {
    const update = {};
    const applied = [];
    // Иммунитет цели (запись Конструктора kind:"condition" режима «иммунитет»,
    // wdbc-tl0f) виден в карточке отдельной строкой, а не молчаливым
    // «состояние не наложилось»: единая точка (conditionApplyFields с актором)
    // отдаёт ПУСТОЙ патч, и об этом надо сказать вслух — иначе ГМ решит, что
    // свойство оружия сломалось.
    const immune = [];
    const resistedNotes = [];
    const resistedConds = [];
    const timedConds = [];
    for (const cond of conditionsToApply) {
      const levelField = conditionLevelField(cond);
      const lvl = levelField ? (perDoP ? levelFromDoP(ds.wpLevelPerDop, deg) : (fixedRnd || 1)) : null;
      const cur = levelField ? (actor.system.conditions?.[levelField] ?? 0) : 0;
      // Истинная Гниль: трупный яд травит и тех, у кого иммунитет к Отравлению
      // (Daemonic/Machine/Stuff of Nightmares) — иммунитеты предметов не спрашиваем.
      // Оружие-обходчик Daemonic (Sanctified/Force/Warp): «игнорирует иммунитеты
      // от этого Трейта» — иммунитет Черты Daemonic к Отравлению (и прочим
      // Состояниям) не замечается, остальные иммунитеты цели действуют (возврат QA 01.12).
      let ignoreImmunityFrom = (trueRotPierce && cond === "poisoned") ? () => true
        : (ds.wpDaemonBypass === "1" ? isDaemonicTrait : null);
      // Асфикс (rules/ammo-hit.mjs): яд не замечает иммунитет Daemonic и Stuff of Nightmares.
      if (!ignoreImmunityFrom && cond === "poisoned" && isAsphyxAmmoName(ammoName)) {
        ignoreImmunityFrom = i => isDaemonicTrait(i) || (i?.type === "trait" && /Stuff of Nightmares|Существо из Кошмаров/i.test(i.name ?? ""));
      }
      const fields = levelField
        ? conditionApplyFields(cond, Math.max(cur, lvl), actor, { ignoreImmunityFrom })
        : conditionApplyFields(cond, null, actor, { ignoreImmunityFrom });
      if (!Object.keys(fields).length) {
        immune.push(CONDITIONS_DEF[cond]?.label || label);
        resistedConds.push(cond);
        continue;
      }
      // Стальная Челюсть / Стена (Таланты Стойкости): Оглушение и «сбит с ног» носитель
      // вправе проигнорировать тестом (combat/status-resist.mjs); нападающий свойства
      // оружия карточке неизвестен — ответный сбив Стеной тут не предлагается.
      const resist = await offerStatusResist(actor, cond, { source: label });
      if (resist.resisted) { resistedNotes.push(resist.note); resistedConds.push(cond); continue; }
      // Состояние без счётчика, но со сроком в Раундах по Провалам (Toxic, 05-01:
      // «Отравление на 1 Раунд за каждый нечётный Провал») — срок ведёт эффект
      // (combat/condition-effects.mjs), снимается сам.
      if (!levelField && perDoP && useRounds && cond === condition) {
        const n = Math.max(1, levelFromDoP(ds.wpLevelPerDop, deg));
        timedConds.push({ cond, n, ignoreImmunityFrom });
        applied.push(`${CONDITIONS_DEF[cond]?.label || label} (раундов: ${n})`);
        continue;
      }
      Object.assign(update, fields);
      if (cond === "burning") ignitedNow = true;
      // Танец Пламени: первый тест Паники от Горения у этой цели — с −40.
      if (cond === "burning" && fireDance) update[`flags.warhammer-dbc.${FIRE_DANCE_PANIC_FLAG}`] = true;
      // Подпись — у накладываемого Состояния (Оглушение), а не у свойства оружия (Шоковое).
      const condLabel = CONDITIONS_DEF[cond]?.label || label;
      applied.push(levelField
        ? `${condLabel} (${useRounds ? "раундов" : "ур."}: ${lvl})`
        : (cond === "prone" ? "Сбита с ног" : cond === "pinned" ? "Прижата" : condLabel));
    }
    // «До конца своего следующего Хода» (data-wp-until-own-turn-end, Варп Вспышка): срок ведёт метка на цели,
    // снимает конец её Хода (rules/until-turn-end.mjs; Sahara 586-8aaf).
    if (ds.wpUntilOwnTurnEnd === "1" && Object.keys(update).length) {
      let flag = actor.getFlag?.("warhammer-dbc", UNTIL_TURN_END_FLAG) ?? null;
      for (const cond of conditionsToApply.filter(c => !resistedConds.includes(c)))
        flag = untilTurnEndAdd(flag, cond, { ownTurn: isEncounterActive() && isOwnTurn(actor) });
      if (flag) update[`flags.warhammer-dbc.${UNTIL_TURN_END_FLAG}`] = flag;
    }
    if (Object.keys(update).length) await actor.update(update);
    for (const { cond, n, ignoreImmunityFrom } of timedConds) await applyConditionWithDuration(actor, cond, { value: n, unit: "rounds", ignoreImmunityFrom });
    if (applied.length) appliedNote = `<div class="roll-threshold">Состояние: <b>${applied.join(", ")}</b>${ds.wpUntilOwnTurnEnd === "1" ? " — до конца своего следующего Хода" : ""}</div>`;
    // Связывающее: связанная цель выбирается тестом в свой Ход, союзник режет путы (combat/snare.mjs).
    if (propKey === "snare" && applied.length && actor.system?.conditions?.helpless) {
      const bound = ds.wpPsyTail ? await psySnareApplied(actor, ds, rating) : { sOnly: false, html: "" };
      appliedNote += (bound.free ? "" : snareEscapeButtonsHtml(actor.uuid, rating, { sOnly: bound.sOnly })) + bound.html;
    }
    if (immune.length) appliedNote += `<div class="roll-threshold">Иммунитет: <b>${immune.join(", ")}</b> — не накладывается</div>`;
    for (const n of resistedNotes) appliedNote += `<div class="roll-threshold">${esc(n)}</div>`;
    // Enjoyment/Наслаждение (wdbc-sk8s): Усталость/Отравление/Кровотечение/
    // Оглушение от противника — 1 Боли раз за бой, без траты Реакции.
    const ENJOYMENT_CONDITIONS = new Set(["fatigued", "poisoned", "bleeding", "stunned"]);
    // Отбитое Стальной Челюстью/Стеной или Иммунитетом не «получено» — Боль за него не начисляется.
    if (conditionsToApply.some(cond => ENJOYMENT_CONDITIONS.has(cond) && !resistedConds.includes(cond))) {
      await maybeGrantEnjoymentPain(actor);
    }
    // Галлюцинации (Hallucinogenic (X), стр. 168, wdbc-r5o7.8): книга требует
    // отдельный бросок 1d10 «природа галлюцинации» — тот же клик, что
    // наложил Состояние выше, сразу решает, какая именно из десяти граней
    // выпала (module/combat/hallucinogenic.mjs).
    if (conditionsToApply.includes("hallucinogenic") && !resistedConds.includes("hallucinogenic")) {
      const { roll: hRoll, entry: hEntry } = await rollHallucinogenicEffect(actor);
      allRolls.push(hRoll);
      appliedNote += `<div class="roll-threshold">${rollIcon("warp","#c06fff")}Природа галлюцинации (1d10 <b>${hRoll.total}</b>): <b>${hEntry.title}</b></div><div class="roll-wprop-note">${hEntry.text}</div>`;
    }
  }

  // Поджигатель (рука/нога): ВТОРОЙ шаг после теста на загорание — если цель загорелась, тест W+0;
  // провал: рука — роняет то, что держала, нога — сбита с ног (rules/gunsmith-talents.mjs::igniterFollowUp).
  if (condition === "burning" && igniterFollowUp(ds.wpIgniter, ignitedNow) === "willTest") {
    const wt = await rollConditionCharTest(actor, "wp", 0);
    allRolls.push(wt.roll);
    appliedNote += `<div class="roll-threshold">🔥 Поджигатель: тест W+0 (<b>${wt.eff}</b>): <b>${wt.rv}</b> — ${wt.success ? "устояла" : "провал"}</div>`;
    if (!wt.success) {
      if (ds.wpIgniter === "leg") {
        const prone = actor.system?.conditions?.prone ? {} : conditionApplyFields("prone", null, actor);
        if (Object.keys(prone).length) {
          await actor.update(prone);
          appliedNote += `<div class="roll-threshold">Нога подкосилась — <b>Сбита с ног</b> (встать — действие «Встать»).</div>`;
        } else {
          appliedNote += `<div class="roll-threshold">Нога подкосилась, но цель уже на земле или иммунна к падению.</div>`;
        }
      } else {
        // Сторону руки Избирательная атака не называет (AIM «Рука» без стороны) — игрок выбирает кнопкой.
        const btn = side => `<button type="button" class="wh-crit-drop-btn" data-actor-uuid="${esc(actor.uuid)}" data-side="${side}"
          title="Снять из этой руки всё, что в ней было (без траты ОД)">${rollIcon("warn", "#d9a066")} Выронить (${side === "right" ? "правая" : "левая"} рука)</button>`;
        appliedNote += `<div class="roll-threshold">Не удержала — роняет то, что держала в поражённой руке:</div><div class="wh-crit-pills">${btn("right")}${btn("left")}</div>`;
      }
    }
  }

  // Доп. урон (Токсичное и т.п.) — при провале теста, минуя броню
  let dmgNote = "";
  // Крит. Эффект от доп. урона свойства (wdbc-x1nz.2.85): вид — по природе
  // эффекта (яд — C, огонь — E), иначе вид урона самой атаки; место — место
  // попадания карточки, без него — Торс.
  const critCtx = {
    damageType: condition === "poisoned" ? "chemical" : condition === "burning" ? "energy" : (ds.wpDmgType || "impact"),
    hitLocation: ds.wpHitLocation || "Торс"
  };
  if (!resisted && dmgFormula) {
    let dmgRoll = await new Roll(dmgFormula).evaluate();
    allRolls.push(dmgRoll);
    // Отравитель: урон яда бросается дважды, берётся лучший.
    let poisonerNote = "";
    if ((ds.wpPoisoner === "1" || ds.wpBestOfTwo === "1") && condition === "poisoned") {
      const second = await new Roll(dmgFormula).evaluate();
      allRolls.push(second);
      poisonerNote = ` (${ds.wpPoisoner === "1" ? "Отравитель" : "Гнилостное Просвещение"}: ${dmgRoll.total} и ${second.total}, лучший)`;
      if (second.total > dmgRoll.total) dmgRoll = second;
    }
    // Пожиратель Змей (Талант Стойкости): «получаемый урон от ядов вдвое меньше (окр.▲)».
    const rolledDmg = dmgRoll.total;
    const dmg = condition === "poisoned" ? snakeEaterHalve(actor, rolledDmg) : rolledDmg;
    const snakeNote = dmg !== rolledDmg ? ` (Пожиратель Змей: ${rolledDmg} → ${dmg})` : "";
    if (condition === "burning") {
      // Flame (X), стр. 31 (решение Сергея 27.11.2026, вопрос 11): рейтинг —
      // только урон Горения за раунд, сразу при поджигании он не бьёт. Бросок
      // остаётся — по нему Cooler/Морозное Сердце сверяют порог «не больше 1d10».
      dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Горение: <b>${dmgFormula}</b> за раунд в конце Хода цели (сразу урона нет)</div>`;
    } else {
      const loss = await applyWoundLoss(actor, dmg);
      const { currentWounds, newWounds, newCritical, gotCritical } = loss;
      dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. урон (минуя броню): <b>${dmg}</b>${poisonerNote}${snakeNote} → Раны ${currentWounds} → ${newWounds}${gotCritical ? ` | Крит. раны: <b>${newCritical}</b>` : ""}</div>`
        + await secondaryCritHtml(actor, loss, critCtx);
    }
    // Горение (wdbc-3pv5): у Огня (Flame) этот же dmg — рейтинг-бросок
    // свойства (damageFromRating), ровно то число, с которым Cooler/Морозное
    // Сердце сравнивают книжный порог «пламя наносит не больше 1d10» —
    // отдельного броска заводить не нужно, читаем то, что и так посчитано.
    // actor.system.conditions?.burning проверяет, что Горение реально
    // наложилось (не погашено иммунитетом цели в блоке выше).
    if (condition === "burning" && actor.system.conditions?.burning) {
      await actor.update({ "system.conditions.burningSourceDamage": dmg });
      // «Некоторые источники пламени наносят больше урона» (Статусы, «Огонь»,
      // wdbc-x1nz.2.93): тик Горения бьёт формулой источника, а не 1d10.
      await setBurningDamageFormula(actor, dmgFormula);
    }
    // Гиперрост (wdbc-utaw): этот же тик яда, если он от боеприпаса
    // «Гиперрост» именно — цель получает столько же аблативных Ран.
    // isHyperGrowthAmmoName внутри отсеивает любой другой Toxic-боеприпас.
    dmgNote += await applyHyperGrowthTick(actor, { ammoName, dmg });
    // Асфикс: отравленный — −30 к ментальным действиям и встречным против Варпа до конца следующего Раунда.
    if (condition === "poisoned" && dmg > 0 && isAsphyxAmmoName(ammoName)) {
      await actor.setFlag("warhammer-dbc", ASPHYX_FLAG, roundsMark(1, { combatId: game.combat?.started ? game.combat.id : null, round: game.combat?.round ?? 0, worldTime: game.time?.worldTime ?? 0 }));
      dmgNote += `<div class="roll-threshold">${rollIcon("warp","#c070ff")}Асфикс: до конца следующего Раунда −30 к ментальным действиям и встречным тестам против психосил и Варпа.</div>`;
    }
  } else if (!resisted && isProvaly && armorPen) {
    // Monofilament: та же формула рейтинг×mult+add+Провалы, но урон идёт
    // ЧЕРЕЗ поглощение брони (Pen X) — applyMonofilamentHit постит свою
    // отдельную карточку с разбивкой AP/T.b, здесь только итог броска 1d5.
    const dmg = rating * provalyMult + provalyAdd + deg;
    const { jointRoll, isJoint, hitLocation } = await applyMonofilamentHit(actor, { rating, damage: dmg, weaponName: label });
    allRolls.push(jointRoll);
    dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}1d5 на Сочленение (≤${rating}): <b>${jointRoll.total}</b> → ${isJoint ? `попадание в ${hitLocation}` : "обычное попадание (Торс)"}; урон (${dmg}, Pen ${rating}) и AP брони (−1 везде) — отдельной карточкой ниже</div>`;
  } else if (!resisted && isProvaly) {
    // «X+Провалы» (Bane, Vibro и т.п.): не кубик, а рейтинг×mult + add + Провалы
    // проваленного теста сопротивления — уже посчитано выше как deg.
    const rolledDmg = rating * provalyMult + provalyAdd + deg;
    const dmg = condition === "poisoned" ? snakeEaterHalve(actor, rolledDmg) : rolledDmg;
    const snakeNote = dmg !== rolledDmg ? ` (Пожиратель Змей: ${rolledDmg} → ${dmg})` : "";
    const loss = await applyWoundLoss(actor, dmg);
    const { currentWounds, newWounds, newCritical, gotCritical } = loss;
    dmgNote = `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Доп. урон (минуя броню, ${rating}×${provalyMult}+${provalyAdd}+${deg} Провалы): <b>${dmg}</b>${snakeNote} → Раны ${currentWounds} → ${newWounds}${gotCritical ? ` | Крит. раны: <b>${newCritical}</b>` : ""}</div>`
      + await secondaryCritHtml(actor, loss, critCtx);
  }

  // Grav: урон 1d10+Провалы I(Cr) — обычным попаданием через броню, отдельной карточкой.
  if (kind === "grav" && !resisted && actor.type !== "vehicle") {
    const gRoll = await new Roll(`1d10 + ${deg}`).evaluate();
    allRolls.push(gRoll);
    let hitLocation = "Торс";
    if (!gravWasProne) {
      const legRoll = await new Roll("1d2").evaluate();
      allRolls.push(legRoll);
      hitLocation = legRoll.total === 1 ? "П. Нога" : "Л. Нога";
    }
    dmgNote += `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Грав: <b>${gRoll.total}</b> I(Cr) Dmg (1d10+${deg} Провалы) → ${hitLocation}; поглощение — карточкой ниже</div>`;
    await applyDamageToActor(actor, {
      rawDamage: gRoll.total, penetration: 0, damageType: "impact", damageSubtype: "crushing",
      hitLocation, weaponName: label, melee: false
    });
  }

  await postTestCard(actor, {
    title: `${label} → ${esc(actor.name)}`,
    threshold: resistThreshold,
    outcome: resistOutcome,
    sections: [appliedNote, dmgNote]
  }, { rolls: allRolls, sound: allRolls.length > 0 });
}

// ── Выжигание Души (с Психосилового оружия) ──────────────────────────────────
// Псайкер: тест W+PR×5. Цель сопротивляется тестом W. При успехе псайкера и
// провале/меньших СУ цели — урон 1d10+PR в выбранную характеристику (не в раны).
function _resolveActorById(id) {
  return game.actors?.get(id)
    ?? canvas.tokens?.placeables?.find(t => t.actor?.id === id)?.actor
    ?? null;
}

export async function _resolveSoulBurn(attackerId, { weaponId = "", heart = false } = {}) {
  const attacker = _resolveActorById(attackerId);
  if (!attacker) return ui.notifications.warn("⚠️ Не найден псайкер-источник.");

  const targets  = [...(game.user.targets ?? [])];
  const selected = canvas.tokens?.controlled ?? [];
  const target   = targets[0]?.actor
                 ?? selected.find(t => t.actor && t.actor.id !== attackerId)?.actor
                 ?? selected[0]?.actor;
  if (!target) return ui.notifications.warn("⚠️ Отметьте или выберите токен цели!");

  await _executeSoulBurn(attacker, target, { weaponId, heart });
}

// Опозный тест W+tPR×5 vs W+tPR×5. При победе псайкера — d10 непоглощаемого
// E Dmg за каждый чистый Успех, напрямую в Раны цели (минуя броню и T.b).
export async function _executeSoulBurn(attacker, target, { weaponId = "", heart = false } = {}) {
  // «каждым оружием не более 1 раза в Раунд (не Ход!)» (книга стр. 289, core-5 п.1).
  const sbTag = soulBurnRoundTag();
  const sbState = attacker.getFlag?.("warhammer-dbc", SOUL_BURN_WEAPONS_FLAG) ?? null;
  if (soulBurnUsedThisRound(sbState, sbTag, weaponId)) {
    return ui.notifications.warn(`⚠️ ${attacker.name}: Выжигание Души этим оружием — не больше 1 раза в Раунд.`);
  }
  // Марионетка (Странная Неуязвимость, субмутация 9, wdbc-1rno.24): «Выжигания
  // Души… бесполезны против него» — тест не бросается вовсе.
  if (hasFleshmetalFlag(target, "soulBurnImmunity")) {
    return ui.notifications.warn(`${target.name}: Выжигание Души бесполезно — душа спрятана в Варпе (Странная Неуязвимость).`);
  }
  if (heartOfStoneGuards(target, { heart })) {
    return ui.notifications.warn(`${target.name}: Выжигание Души бесполезно — душа спрятана (нужно попадание в сердце).`);
  }
  // Оккультный Клинок (Кенетаи): не в один Раунд с Выжиганием Души.
  const kenetaiBlock = await kenetaiSoulBurnGate(attacker);
  if (kenetaiBlock) return ui.notifications.warn(`⚠️ ${kenetaiBlock}`);
  if (sbTag) await attacker.setFlag?.("warhammer-dbc", SOUL_BURN_WEAPONS_FLAG, markSoulBurn(sbState, sbTag, weaponId));
  const progress = { dealt: false };
  try {
    await _soulBurnRolls(attacker, target, progress);
  } catch (e) {
    // Сбой посреди Выжигания до урона (фидбек 27.12) — «1 раз в Раунд» не тратится.
    if (sbTag && !progress.dealt) await (sbState ? attacker.setFlag?.("warhammer-dbc", SOUL_BURN_WEAPONS_FLAG, sbState)
      : attacker.unsetFlag?.("warhammer-dbc", SOUL_BURN_WEAPONS_FLAG));
    throw e;
  }
}

/** Броски, урон и карточка Выжигания Души — после всех запретов и метки Раунда. */
async function _soulBurnRolls(attacker, target, progress = {}) {
  // Божественная Защита цели (wdbc-nzzgn): на 10 по d10 эффект игнорируется.
  if (await tryDivineProtection(target, "Выжигание Души")) return;
  const allRolls = [];

  // Встречные тесты Воли обеих сторон — оба через общий сбор (wdbc-ct65.2):
  // раньше ни один из них не спрашивал реестр правил, и «+10 к тестам Воли»
  // не работал ни у нападающего псайкера, ни у сопротивляющейся цели.
  const pWp = attacker.system.characteristics?.wp?.total ?? 0;
  const pPr = attacker.system.psyker?.currentRating ?? 0;
  const pMods = collectTestMods(attacker, { kind: "skill", char: "wp" });
  const pEff = pWp + 5 * pPr + pMods.total;

  const tWp = target.system.characteristics?.wp?.total ?? 0;
  const tPr = target.system.psyker?.currentRating ?? 0;
  // Наследие Крови, Оружие Наследия (wdbc-1rno.35/.46, стр. 427): «+10 на
  // все встречные тесты против выжигания души» — только у ЦЕЛИ этого
  // конкретного встречного теста (эффекты target:"psychicThreat" в реестре
  // правил), не у самого псайкера — pMods выше нарочно без этого флага.
  // soulBurn — отличить от сопротивления психосиле: Бастион Железной Воли даёт
  // +тPR×5 «против психосил», а Выжигание Души и так бросается как W+5×тPR.
  const tMods = collectTestMods(target, { kind: "skill", char: "wp", psychicThreat: true, soulBurn: true });
  const tEff = tWp + 5 * tPr + tMods.total;

  // Бросок псайкера
  const pRoll = await new Roll("1d100").evaluate(); allRolls.push(pRoll);
  const pRv   = pRoll.total;
  const { success: pSucc, deg: pDeg } = testOutcome(pRv, pEff);
  const pDoS  = pSucc ? pDeg : 0;

  // Встречный бросок цели. Диалога с галочками у Выжигания Души нет, поэтому
  // Неповиновение (Defiance: Преимущество на встречные тесты против выжигания
  // души от Ненавистных врагов, 3-defiance) берётся само — «лучший из двух»
  // (rules/psychic-resist-reroll.mjs, тем же rollD100WithReroll, что и прочие
  // перебросы). Без Defiance или с не-Ненавистным псайкером — один бросок.
  const defianceReroll = psychicResistReroll(target, attacker);
  const { rolls: tRolls, rv: tRv, rerollNote } = await rollD100WithReroll(defianceReroll);
  allRolls.push(...tRolls);
  const { success: tSucc, deg: tDeg } = testOutcome(tRv, tEff);
  const tDoS  = tSucc ? tDeg : 0;

  // Встречный тест (стр. 25): больше Успехов (или меньше Провалов) побеждает с
  // разницей; ничья — по Порогу; Сверхъестественная W — общим resolveOpposed.
  const sbResult = resolveOpposed(
    { deg: pDeg, success: pSucc, threshold: pEff, unnatural: hasUnnaturalCharacteristic(attacker, "wp") },
    { deg: tDeg, success: tSucc, threshold: tEff, unnatural: hasUnnaturalCharacteristic(target, "wp") });
  const net = sbResult.winner === "mine" ? sbResult.margin : 0;
  const burned = net > 0;

  let dmgNote = "";
  if (burned) {
    // Укреплённая Душа (Талант Стойкости): проигравший тест уменьшает кубики
    // урона на ½ I.b (окр.▲), минимум 1 кубик.
    const dice  = hasResilienceTalent(target, "hardenedSoul")
      ? hardenedSoulDice(net, target.system.characteristics?.int?.bonus) : net;
    const dRoll = await new Roll(`${dice}d10`).evaluate(); allRolls.push(dRoll);
    // Рунная Броня Фенриса (руническая вязь, core-9): щит 1-65 и против Выжигания Души.
    const { rollFenrisWard } = await import("./combat/runic-weaves.mjs");
    const fenris = await rollFenrisWard(target, { soulBurn: true });
    const rolled = fenris?.blocked ? 0 : dRoll.total;
    // Ритуал Связывания Души: урон Выжигания делится поровну со связанными (combat/soul-binding.mjs).
    const { shareSoulBondDamage } = await import("./combat/soul-binding.mjs");
    const bond = await shareSoulBondDamage(target, rolled);
    // Власяницы Переноса (core стр. 243): урон Выжигания Души уходит второму носителю.
    const cilice = await (await import("./combat/body-gear.mjs")).ciliceTransfer(target, bond.net);
    const dmg   = cilice.own;
    // Непоглощаемый урон напрямую в Раны (затем в Критические)
    const { currentWounds, newWounds, newCritical, maxWounds, gotCritical, relayFailed } =
      await soulBurnWoundLoss(target, dmg, attacker);
    progress.dealt = !relayFailed;

    const soulDestroyed = newCritical >= woundDeathThreshold(maxWounds);
    dmgNote = `
      <div class="roll-damage-section">
        <div class="roll-damage-label">${rollIcon("fire","#ff8a3a")}Непоглощаемый E урон: <b>${rolled}</b> (${dice}d10 за ${net} Успех(ов)${dice !== net ? `, Укреплённая Душа: −${net - dice} куб.` : ""})</div>
        <div class="roll-threshold">Раны: <b>${currentWounds}</b> → <b>${newWounds}</b>${gotCritical ? ` | Крит. раны: <b>${newCritical}</b>` : ""}</div>
        ${bond.note ? `<div class="roll-threshold">${bond.note}</div>` : ""}
        ${infernalClawsButton(attacker, { destroyed: soulDestroyed, wb: target.system.characteristics?.wp?.bonus })}
        ${soulDestroyed ? `<div class="roll-threshold" style="color:#8b0000;"><b>${rollIcon("skull","#ff6b6b")}Душа разорвана на куски — цель уничтожена!</b></div>` : ""}
        ${cilice.note}
        ${await _reaperWeave(attacker, target, relayFailed ? 0 : dmg, maxWounds)}
      </div>`;
  }

  // Карточка — общим сборщиком (wdbc-kuun). Тест встречный: у каждой стороны
  // свой Порог и свой бросок — каждая сторона своей плашкой rollStatLine
  // (wdbc-fyvv), а не общей строкой Порога карточки.
  await postTestCard(attacker, {
    icon: rollIcon("fire","#ff8a3a"), title: `Выжигание Души → ${esc(target.name)}`,
    lines: [
      rollStatLine({ label: "Псайкер W+tPR×5", threshold: pEff, rv: pRv }) +
        (pSucc ? `<span class="roll-success">(успех, ${pDoS} ст.)</span>` : `<span class="roll-failure">(провал, ${pDeg} ст.)</span>`),
      rollStatLine({ label: "Цель W+tPR×5", threshold: tEff, rv: tRv }) +
        (tSucc ? `<span class="roll-success">(успех, ${tDoS} ст.)</span>` : `<span class="roll-failure">(провал, ${tDeg} ст.)</span>`)
    ],
    outcome: burned
      ? `<span class="roll-failure">Псайкер победил с ${net} Успех(ами) — душа выжжена!</span>`
      : `<span class="roll-success">Цель устояла</span>`,
    sections: [
      rerollNote,
      dmgNote,
      `<details class="roll-dice-details"><summary>Показать кубы</summary>${(await Promise.all(allRolls.map(r => r.render()))).join("")}</details>`
    ]
  }, { rolls: allRolls });
}

// Цель не своя (обычно NPC МИ): Раны пишет МИ через релей, карточка — по тому же расчёту.
async function soulBurnWoundLoss(target, dmg, attacker) {
  if (game.user?.isGM || target.isOwner !== false || !(dmg > 0)) return applyWoundLoss(target, dmg);
  const w = target.system?.wounds ?? {};
  const upd = woundLossUpdates(target.system, dmg);
  const { writeToTarget } = await import("./combat/gm-relay.mjs");
  const currentCritical = Number(w.critical) || 0;
  // МИ нет в игре — урон не записан: карточка показывает Раны без изменений.
  if (!await writeToTarget(target, { kind: "soulBurnDamage", amount: dmg }, attacker)) {
    return { currentWounds: Number(w.value) || 0, newWounds: Number(w.value) || 0, newCritical: currentCritical,
      maxWounds: Number(w.effectiveMax ?? w.max) || 0, gotCritical: false, relayFailed: true };
  }
  const newCritical = upd["system.wounds.critical"];
  return { currentWounds: Number(w.value) || 0, newWounds: upd["system.wounds.value"], newCritical,
    maxWounds: Number(w.effectiveMax ?? w.max) || 0, gotCritical: newCritical > (Number(w.critical) || 0) };
}

/**
 * Руническая Вязь «Жнец» (core стр. 434, Sahara runic-weaves-29): Выжигание Души нанесло вдвое
 * больше максимума Ран цели — псайкер восстанавливает W.b цели Ран; после трёх применений вязь
 * выгорает (rules/runic-weave.mjs). «Или урона в Характеристику по выбору» — строкой в карточке:
 * лечение Ран делается само, иной выбор ГМ отменяет правкой листа.
 * @returns {Promise<string>} строка карточки
 */
async function _reaperWeave(attacker, target, dmg, maxWounds) {
  if (!reaperTriggers(dmg, maxWounds) || !hasFleshmetalFlag(attacker, REAPER_KEY)) return "";
  const weave = weaveItemWithKey(attacker, REAPER_KEY);
  if (!weave) return "";
  const heal = Number(target.system?.characteristics?.wp?.bonus) || 0;
  const { healActor } = await import("./combat/heal-target.mjs");
  const res = await healActor(attacker, heal, { supernatural: true }).catch(() => ({ applied: 0 }));
  const { used, burnedOut, left } = weaveAfterUse(weave, REAPER_USES);
  await weave.update({ [`flags.warhammer-dbc.${RUNE_USES_FLAG}`]: used, ...(burnedOut ? burnedWeavePatch() : { [`flags.warhammer-dbc.${RUNE_BURNED_FLAG}`]: false }) });
  if (burnedOut) { const { syncItemEffectsDisabled } = await import("./apps/effects.mjs"); await syncItemEffectsDisabled(weave); }
  return `<div class="roll-threshold">Руническая Вязь «Жнец»: ${esc(attacker.name)} восстанавливает <b>${res.applied}</b> Ран (W.b цели ${heal}; вместо Ран можно вернуть урон Характеристики — поправьте лист). ${burnedOut ? "Вязь выгорела и больше не действует." : `Осталось применений: ${left}.`}</div>`;
}

// ── Контекстное меню судьбы ───────────────────────────────────────────────────
function _attachFateContextMenu(message, html) {
  // Проверяем — есть ли в сообщении бросок WH (класс .wh-roll-result)
  if (!html.querySelector(".wh-roll-result")) return;

  html.addEventListener("contextmenu", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();

    // Убираем старые меню
    document.querySelectorAll(".wh-fate-context-menu").forEach(m => m.remove());

    // Извлекаем данные броска из сообщения
    const rolls = message.rolls ?? [];
    if (rolls.length === 0) return;

    // Определяем актора — по speaker сообщения
    const speaker = message.speaker;
    let actor = null;
    if (speaker?.token) {
      const tokenDoc = canvas.tokens?.get(speaker.token)?.document
        ?? game.scenes?.active?.tokens?.get(speaker.token);
      actor = tokenDoc?.actor;
    }
    if (!actor && speaker?.actor) {
      actor = game.actors?.get(speaker.actor);
    }

    // Если актор не найден — пробуем по выделенному токену
    if (!actor) {
      actor = canvas.tokens?.controlled?.[0]?.actor;
    }
    // Защита машины (шагоход, Вираж — combat/defence-reroll.mjs): бросал пилот/водитель, его Очко и платит.
    const machineRoller = defenceTestOf(message)?.rerollActorUuid;
    if (machineRoller) {
      const rollerDoc = fromUuidSync?.(machineRoller);
      actor = rollerDoc?.actor ?? rollerDoc ?? actor;
    }

    // Очки судьбы (название зависит от персонажа: Судьба/Бесчестье/Боль)
    const fate     = actor?.system?.fate;
    const fateVal  = fate?.value ?? 0;
    // Пул ресурса «как Очки Бесчестия» (Жажда, Очки Мести — rules/resource-pools.mjs):
    // чем платить, спросит сама трата (apps/infamy-points.mjs::spendFromInfamyPool).
    // Тест карточки — для трат «как Бесчестие» с условием на вид теста (Очки
    // Трофеев: выслеживание/преследование/бой, rules/trophy-points.mjs).
    const infamyTest = infamyTestContext(message);
    const canSpend = actor && (fateVal > 0 || tempInfamyAmount(actor) > 0 || infamyResourceAvailable(actor, { test: infamyTest }));
    const ft       = fateTerm(actor?.system);

    // Строим меню
    const menu = document.createElement("div");
    menu.className = "wh-fate-context-menu";
    menu.style.cssText = `
      position: fixed;
      top: ${ev.clientY}px;
      left: ${ev.clientX}px;
      z-index: 10000;
      background: #0a1c12;
      border: 1px solid #2f9e6a;
      border-radius: 4px;
      box-shadow: 0 0 14px rgba(0,0,0,0.6), 0 0 7px rgba(47,158,106,0.3);
      min-width: 230px;
      font-family: inherit;
      overflow: hidden;
    `;

    // Заголовок
    const header = document.createElement("div");
    header.style.cssText = `
      background: linear-gradient(180deg, #0e3a26, #04100a);
      color: #c6ffe0;
      padding: 6px 10px;
      font-size: 0.74em;
      font-weight: bold;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      border-bottom: 1px solid #2f9e6a;
    `;
    header.textContent = `${ft.plural}${actor ? ` — ${actor.name}` : ""}`;
    menu.appendChild(header);

    // Покровительство (корбук 438): Нургл не может «Переброс», Тзинч — «Усиление».
    const rerollBan = patronBlocksInfamyAbility(actor, "reroll");
    const boostBan  = patronBlocksInfamyAbility(actor, "boost");

    // Один переброс на тест (core стр. 26, 438): исходная карточка помечена attackRerolled, переброшенная несёт
    // rerolled (атака — в opts, прочие тесты — во флаге). +10, Успех и сдвиг места переброс не тратят.
    const rerolled = cardOnceUsed(message, "attackRerolled") || !!message.flags?.["warhammer-dbc"]?.rerolled
      || !!message.flags?.["warhammer-dbc"]?.attack?.opts?.rerolled;
    // Кнопка: Потратить судьбу — переброс
    const btnReroll = _makeFateMenuItem(
      `Переброс (${ft.word}: ${fateVal})`,
      canSpend && !rerollBan && !rerolled,
      rerollBan || (rerolled && "Этот тест уже переброшен или переигран") || (!canSpend ? (actor ? `Нет ${ft.plural}` : "Актор не найден") : "")
    );
    menu.appendChild(btnReroll);

    // Кнопка: Потратить судьбу — +10
    const btnBonus = _makeFateMenuItem(
      `Добавить +10 (${ft.word}: ${fateVal})`,
      canSpend && !boostBan,
      boostBan || (!canSpend ? (actor ? `Нет ${ft.plural}` : "Актор не найден") : "")
    );
    // Усиление за Очко БЕСЧЕСТИЯ заявляется до броска — полем «Усиление» в окне теста
    // и атаки (стр. 438; core-10 п.3, решение Сергея 28.11). После броска «+10» остаётся
    // только у Очков Судьбы и Боли; пулы архетипов и Очко Чемпиона — ниже, как были.
    if (!usesInfamyBoostField(actor)) menu.appendChild(btnBonus);

    // Успех (корбук 438): «+1 Успех к успешному тесту» — пункт меню карточки, как «Переброс» и «+10»
    // (apps/infamy-success.mjs); только у успешного теста и раз на карточку. Пороги Порчи проверяет сама трата.
    const successTgt = successTarget(message);
    const btnSuccess = successTgt
      ? _makeFateMenuItem(`Успех: +1 Успех к тесту (${ft.word}: ${fateVal})`, canSpend, !canSpend ? `Нет ${ft.plural}` : "")
      : null;
    if (btnSuccess) menu.appendChild(btnSuccess);
    // Мстительный Дух Ревенанта (combat/revenant.mjs, 595-r9): провал атаки по Ненавистной → 1 Успех за Месть.
    const vengeance = vengeanceFailState(message, actor);
    const btnVengeance = vengeance.show
      ? _makeFateMenuItem("Месть: Провал → Успех (1 Очко Мести)", !vengeance.reason, vengeance.reason)
      : null;
    if (btnVengeance) menu.appendChild(btnVengeance);
    // Момент Гладиатора (combat/momentum-card.mjs): +3 Успеха к успешному WS/S/A или Провал → 1 Успех.
    const momentumBtns = momentumCardOptions(message, actor).map(o => {
      const b = _makeFateMenuItem(o.label, true);
      menu.appendChild(b);
      return { b, o };
    });

    // Вдохновляющее Присутствие (Чемпион, combat/inspiring-presence.mjs):
    // переброс за Очко союзного Чемпиона, в чьём поле зрения бросающий.
    // «Как если бы они имели Cor и Покровительство Чемпиона»: недостаток Бога
    // Чемпиона (Нургл — без Переброса, Тзинч — без Усиления) действует и на
    // одолженное Очко (rules/patron-infamy.mjs, wdbc-r3379).
    const inspireBtns = inspiringChampionsFor(actor).map(ch => {
      const rerollBanCh = patronBlocksInfamyAbility(ch.actor, "reroll");
      const boostBanCh  = patronBlocksInfamyAbility(ch.actor, "boost");
      const b = _makeFateMenuItem(
        `Переброс за Очко Бесчестия: ${ch.actor.name} (${ch.pool})`,
        !ch.reason && !rerollBanCh,
        rerollBanCh || ch.reason || "Вдохновляющее Присутствие Чемпиона — можно и после другого переброса"
      );
      menu.appendChild(b);
      const bBonus = _makeFateMenuItem(
        `Добавить +10 за Очко Бесчестия: ${ch.actor.name} (${ch.pool})`,
        !ch.reason && !boostBanCh,
        boostBanCh || ch.reason || "Вдохновляющее Присутствие Чемпиона"
      );
      menu.appendChild(bBonus);
      return { b, bBonus, ch, rerollBanCh, boostBanCh };
    });
    // Атака этой карточки: стрелковая ли (Огневая Точка — только стрелковые)
    // и не переброс ли уже (rerolled выше: переброс переброса книга не даёт).
    const atkCtx = message.flags?.["warhammer-dbc"]?.attack ?? null;
    const atkCtxActor = atkCtx ? (attackCardActor(atkCtx) ?? actor) : null;
    const atkCtxItem = atkCtx ? attackWeapon(atkCtxActor, atkCtx) : null;
    const atkIsMelee = atkCtxItem
      ? attackIsMelee(atkCtxItem.system, { forceMelee: atkCtx.opts?.forceMelee, profile: atkCtx.opts?.profile })
      : true;

    // Огневая Точка (Хавок): пока точка занята — переброс стрелковой атаки без траты Очка.
    const btnFirePoint = (atkCtxItem && firePointFreeReroll(atkCtxActor, { isMelee: atkIsMelee, rerolled }))
      ? _makeFateMenuItem("Переброс — Огневая Точка (без траты Очка)", true) : null;
    if (btnFirePoint) menu.appendChild(btnFirePoint);

    // Мастер Клинка (rules/melee-talents.mjs, Sahara 3-8dc5): раз в Раунд бесплатный
    // переброс проваленной рукопашной атаки клинком — тем же путём, что Огневая Точка.
    const btnBlademaster = (atkCtxItem && blademasterRerollOffered(atkCtxActor, {
      item: atkCtxItem, isMelee: atkIsMelee, rv: atkCtx.rv, threshold: atkCtx.threshold, rerolled,
      roundAvailable: isRoundCapabilityAvailable(atkCtxActor, BLADEMASTER_ROUND_FLAG)
    })) ? _makeFateMenuItem("Переброс — Мастер Клинка (раз в Раунд, без траты Очка)", true) : null;
    if (btnBlademaster) menu.appendChild(btnBlademaster);

    // Дикарь (rules/dual-wield-talents.mjs): раз в Ход переброс неудачной атаки парными когтями.
    const btnSavage = (atkCtxItem && savageRerollOffered(atkCtxActor, {
      item: atkCtxItem, isMelee: atkIsMelee, rv: atkCtx.rv, threshold: atkCtx.threshold, rerolled,
      turnAvailable: isTurnCapAvailable(atkCtxActor, SAVAGE_REROLL_TURN_FLAG, "turn")
    })) ? _makeFateMenuItem("Переброс — Дикарь (раз в Ход, без траты Очка)", true) : null;
    if (btnSavage) menu.appendChild(btnSavage);

    // Боец на Ножах (rules/damage-reroll.mjs): переброс броска урона ножом, каждое попадание — один раз.
    const dmgRerollBtns = (atkCtxItem && !cardOnceUsed(message, DAMAGE_REROLL_ONCE))
      ? damageRerollHits(atkCtx).map(h => {
          const b = _makeFateMenuItem(`Перебросить урон${h.many ? ` попадания ${h.index + 1}` : ""} (${h.total}) — Боец на Ножах`, true);
          menu.appendChild(b);
          return { b, h };
        }) : [];

    // Общая Бойня (Одержимый, rules/twin-spirit.mjs): раз в Ход промах в Проявлении
    // перебрасывается без Очка, но по меньшему WS/BS из хоста и демона (лист демона).
    const slaughterDemon = atkCtxItem ? twinDemonOf(atkCtxActor) : null;
    const slaughter = (atkCtxItem && sharedSlaughterOffered(atkCtxActor, {
      charKey: atkCtx.charKey, rv: atkCtx.rv, threshold: atkCtx.threshold, rerolled,
      turnAvailable: isTurnCapAvailable(atkCtxActor, SHARED_SLAUGHTER_TURN_FLAG, "turn"), demon: slaughterDemon
    })) ? sharedSlaughterThreshold(atkCtx.threshold, atkCtx.charKey, atkCtxActor, slaughterDemon) : null;
    const btnSlaughter = slaughter
      ? _makeFateMenuItem(`Переброс — Общая Бойня (раз в Ход, ${atkCtx.charKey.toUpperCase()} ${slaughter.lower}, Предел ${slaughter.threshold})`, true) : null;
    if (btnSlaughter) menu.appendChild(btnSlaughter);

    // Хирургия Легиона (Апотекарий): проваленный тест Medicae / For.Lore
    // (Astartes Implants), брошенный с листа, — за Очко засчитать с 1 Успехом.
    // Раз на карточку (wdbc-6rjtc.3).
    const skillTest = message.flags?.["warhammer-dbc"]?.skillTest ?? null;
    const btnLegionSurgery = (skillTest && !skillTest.success && hasLegionSurgery(actor)
      && legionSurgeryTestEligible(skillTest) && !cardOnceUsed(message, "legionSurgeryUsed"))
      ? _makeFateMenuItem("Хирургия Легиона — Успех с 1 Успехом", canSpend,
          !canSpend ? `Нет ${ft.plural}` : "")
      : null;
    if (btnLegionSurgery) menu.appendChild(btnLegionSurgery);

    // Мастерство (стр. 62, combat/mastery.mjs): автоуспех за Очко Бесчестия
    // на тест выбранного Навыка, если поправки не хуже +0. Раз на карточку.
    const masteryOffer = (actor && skillTest && !cardOnceUsed(message, "masteryAutoSuccessUsed"))
      ? masteryAutoSuccessOffer(actor, skillTest) : null;
    const btnMastery = masteryOffer
      ? _makeFateMenuItem(`Мастерство — автоуспех (${masteryOffer.deg} Успех., Очко Бесчестия)`,
          masteryHasPoint(actor), !masteryHasPoint(actor) ? "Нет Очков Бесчестия" : "")
      : null;
    if (btnMastery) menu.appendChild(btnMastery);

    // +10 за очко пула ресурса архетипа (Очки Вдохновения Когитора: «+10 на любой
    // тест I или W, складывается») — тест Характеристики из флага карточки.
    const boostPools = (actor && skillTest?.char) ? resourceBoostOptions(actor, skillTest.char) : [];
    const poolBonusBtns = boostPools.map(d => {
      const b = _makeFateMenuItem(`+10 за очко: ${d.label} (${resourcePoolValue(actor, d.key, d)})`, resourcePoolValue(actor, d.key, d) > 0,
        resourcePoolValue(actor, d.key, d) > 0 ? "" : `Нет: ${d.label}`);
      menu.appendChild(b);
      return { b, d };
    });

    // Логис Ясность и Пророчество (combat/logis-phase2.mjs): перебросы за Техночудо, не за Очко.
    const logisBtns = logisRerollOptions(message, actor, { rerolled: rerolled || !!atkCtx?.opts?.skipAmmo }).map(o => {
      const b = _makeFateMenuItem(o.label, true);
      menu.appendChild(b);
      return { b, o };
    });

    document.body.appendChild(menu);

    // Закрытие по клику вне меню
    const closeMenu = () => {
      menu.remove();
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("contextmenu", closeMenu);
    };
    setTimeout(() => {
      document.addEventListener("click", closeMenu);
      document.addEventListener("contextmenu", closeMenu);
    }, 50);

    // ── Переброс ──────────────────────────────────────────────────────────
    // champion — Чемпион с Вдохновляющим Присутствием, чьё Очко тратится
    // вместо своего (null — обычный переброс за своё).
    // free — переброс без Очка ({ label, forced, pay }): Логис (combat/logis-phase2.mjs).
    const doReroll = async (ev2, champion = null, free = null) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);

      if (!champion && !free && (!canSpend || rerollBan || rerolled)) return;

      // Тратим очко судьбы — временный запас (wdbc-e728) уходит первым.
      const spend = async () => {
        if (free) return (await free.pay()) ? { free: true } : null;
        const r = champion
          ? await spendInspiringInfamy(champion, actor)
          : await spendFromInfamyPool(actor, 1, "system.fate.value", { test: infamyTest });
        if (r && !champion) await actor.update({ "system.fate.value": r.poolValue });
        return r;
      };
      const payerNote = champion ? ` (Очко Чемпиона ${champion.name} — Вдохновляющее Присутствие)` : "";

      // Уклонение/Парирование кнопкой карточки атаки — повторяем ту же защиту
      // целиком (пересчёт снятых попаданий, без второй Реакции), а не голый d100.
      // Очко списывается внутри, только если переброс разрешён (провал, не
      // переброшено, тот же Раунд) — отказ Очко не тратит.
      if (defenceTestOf(message)) {
        let paid = null;
        if (await rerollDefenceCard(message, free ? free.label : `${ft.one}${payerNote}`, async () => (paid = await spend()), { point: !free, forced: !!free?.forced })) {
          if (paid && free) ui.notifications.info(`🧮 ${actor.name}: ${free.label}.`);
          else if (paid) ui.notifications.info(`✨ ${actor.name} тратит ${ft.one} на переброс защиты${payerNote}! Осталось: ${paid.poolValue}`);
          return;
        }
      }

      const reroll1 = await spend();
      if (!reroll1) return;

      // Если это была атака — повторяем атаку целиком (новый бросок d100,
      // место попадания, урон, кнопки защиты), а не «голый» переброс.
      const atk = message.flags?.["warhammer-dbc"]?.attack;
      if (atk) {
        const atkActor = attackCardActor(atk) ?? actor;
        const atkItem  = attackWeapon(atkActor, atk);
        if (atkItem) {
          // За Гранью Человека: данные о первом результате едут в опциях атаки
          // (они ложатся во флаги новой карточки). Старую метку убираем —
          // переброс переброшенной карточки считается от неё самой.
          // Двойная Судьба (Ворон, rules/twin-fate.mjs): исходный бросок едет в атаку — хуже переброс, остаётся он.
          const twinOk = !free && twinFateApplies(atkActor, { charKey: atk.charKey, champion: !!champion });
          const bhAtk = free ? null : beyondHumanRerollData(atkActor, {
            charKey: atk.charKey, firstRv: atk.rv, threshold: atk.threshold,
            spend: champion ? null : reroll1, champion, championSpend: champion ? reroll1 : null });
          // Сфокусированный Гнев: переброс рукопашной атаки по Ненавистной цели «также дает
          // Преимущество» — два броска d100, остаётся лучший (rules/focused-wrath.mjs::wrathRerollOpts).
          const wrathApplies = !free && await focusedWrathOnAttack(atkActor, atk, atkIsMelee);
          const atkOpts = wrathRerollOpts(withoutBoughtSuccess(atk.opts), wrathApplies);
          const wrathReroll = wrathApplies && !atk.opts?.reroll;
          delete atkOpts[BEYOND_HUMAN_FLAG];
          await _executeAttackRoll(atkActor, atkItem, atk.charKey, atk.threshold,
            atk.rofMode, atk.aimTarget, { ...atkOpts, skipAmmo: true, ...(free?.forced ? {} : { rerolled: true }), ...(bhAtk ? { [BEYOND_HUMAN_FLAG]: bhAtk } : {}),
              twinFate: (twinOk && !wrathReroll) ? { rv: atk.rv } : undefined });
          // Исходная карточка переброшена — бесплатный переброс Огневой Точки
          // с неё больше не предлагается (переброс переброса).
          await markCardOnce(message, "attackRerolled");
          if (free) return void ui.notifications.info(`🧮 ${actor.name}: ${free.label}.`);
          ui.notifications.info(
            `✨ ${actor.name} тратит ${ft.one} на переброс атаки${payerNote}${wrathReroll ? " (Сфокусированный Гнев: с Преимуществом)" : ""}! Осталось: ${reroll1.poolValue}`);
          // Огневая Точка (Хавок): «Когда Хавок тратит Очко Бесчестия на
          // переброс стрелковой атаки…» — точка занята с этого момента.
          if (firePointActivatesOnPaidReroll(atkActor, { isMelee: atkIsMelee })) {
            await activateFirePoint(atkActor, `Переброс стрелковой атаки за ${ft.one}`);
          }
          return;
        }
      }

      // Перебрасываем все кости из сообщения
      const roll = rolls[0];
      if (!roll) return;

      // Строим новый бросок с той же формулой
      const newRoll = new Roll(roll.formula);
      await newRoll.evaluate();

      // Читаем старый контент и строим новый
      const oldContent = html.querySelector(".wh-roll-result")?.innerHTML ?? "";

      // Извлекаем порог из старого сообщения
      const thresholdMatch = message.content.match(/Порог.*?<b>(-?\d+)<\/b>/);
      // Предвестник Ереси (Тёмный Апостол): переброс социального теста за своё Очко Бесчестия — с +10.
      const harbinger = (thresholdMatch && !champion && !free)
        ? harbingerRerollBonus(actor, { social: isSocialSkill(skillTest?.skill) || (!skillTest?.skill && skillTest?.char === "fel") }) : 0;
      const threshold = thresholdMatch ? parseInt(thresholdMatch[1]) + harbinger : null;

      // За Гранью Человека: первый результат этого теста (его Характеристика
      // известна по флагу карточки Навыка/Характеристики с листа).
      // Тест без листа (Страх, кнопки архетипов) несёт Характеристику во флаге testChar.
      const bhChar = rerolledTestChar(message.flags?.["warhammer-dbc"]);
      const bhTest = (bhChar && !free) ? beyondHumanRerollData(actor, {
        charKey: bhChar, firstRv: roll.total, threshold, spend: champion ? null : reroll1,
        champion, championSpend: champion ? reroll1 : null }) : null;

      const rv  = newRoll.total;
      const tOut = threshold !== null ? testOutcome(rv, threshold) : null;
      const hit = tOut?.success ?? null;
      const deg = tOut?.deg ?? null;

      const outcomeSpan = (threshold !== null && hit !== null)
        ? (hit
          ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
          : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`)
        : "";

      // Последствия провала исходной карточки (Шок Инфернальной Воли, Ступор Гипно-Шрамов; task-e30b): переброс
      // стал успехом — снимаются. Тест известен (skillTest с листа) — переброс заменяет бросок целиком: старые
      // последствия снимаются и при новом провале, а новые считаются по НОВОМУ броску (rerollFailConsequences,
      // Sahara failundo п.1). Тест не известен — по-старому: провал снова — откат переезжает на новую карточку
      // (исходную помечаем, чтобы не откатить дважды).
      const rederive = !!(skillTest && threshold !== null);
      const prevFailUndo = failUndoOf(message);
      let failUndoLine = "";
      let carriedFailUndo = null;
      const failPlan = rerollFailUndoPlan({ prevFailUndo, hit, settled: cardOnceUsed(message, FAIL_UNDO_SETTLED_FLAG), rederive });
      if (failPlan.revert) failUndoLine = failUndoLineHtml(await revertCardFailure(message));
      else if (failPlan.carry) {
        carriedFailUndo = prevFailUndo;
        await revertCardFailure(message, { keep: true });
      }
      if (rederive) {
        const fresh = await rerollFailConsequences(actor, { rv, threshold, ctx: {
          actor, kind: "skill", skill: skillTest.skill || undefined, group: skillTest.group || undefined,
          specialty: skillTest.specialty || undefined, char: skillTest.char } });
        failUndoLine += fresh.html;
        if (fresh.failUndo) carriedFailUndo = cardFailUndo(actor, fresh.failUndo);
      }

      // Blessed Fits/Благословенные Припадки (Общие Мутации, wdbc-1rno):
      // переброшенный тест ВСЁ РАВНО провален (hit===false, не null — тест
      // без распознанного Порога это условие не проверяет вовсе) — Оглушение
      // на 1 Раунд, метка на возврат Очка ждёт естественного декремента
      // (module/combat/condition-ticks.mjs).
      let blessedFitsLine = "";
      if (!free && hit === false && hasFleshmetalFlag(actor, BLESSED_FITS_CAPABILITY)) {
        await actor.update({
          ...conditionApplyFields("stunned", 1, actor),
          [`flags.warhammer-dbc.${BLESSED_FITS_PENDING_FLAG}`]: true
        });
        blessedFitsLine = `<div class="roll-threshold">🥴 Благословенные Припадки: Оглушён на 1 Раунд — ` +
          `если проведёт его в Оглушении полностью, ${ft.one} вернётся сама.</div>`;
      }

      // Знания Веков (wdbc-1rno.23): переброс теста добытого Навыка за своё
      // Очко — кнопка «бросить 1d10» (apps/knowledge-of-ages.mjs).
      const koaBtn = (champion || free) ? "" : knowledgeOfAgesButtonHtml(actor, {
        ability: "reroll", spend: reroll1, skillTest });

      // Карточка — общим сборщиком (wdbc-fyvv). Порядок строк сохранён: трата
      // Очка стоит выше плашки Броска/Порога (Режима тут нет — исходный тест
      // сюда не передаётся); плашка рисуется и без Порога, если его нет.
      await postTestCard(actor, {
        title: free ? free.label : `Переброс за ${ft.one}`,
        lines: [
          free ? "" : `<div class="roll-damage-meta">
            ${ft.word} потрачена${esc(payerNote)} (осталось: ${reroll1.poolValue})
          </div>`,
          rollStatLine({ threshold, rv }),
          harbinger ? `<div class="roll-threshold">Предвестник Ереси: +${harbinger} на переброс социального взаимодействия.</div>` : "",
          blessedFitsLine,
          failUndoLine,
          koaBtn
        ],
        outcome: outcomeSpan
        // Флаг skillTest исходного теста — переброшенной карточке: это тот же
        // тест того же Навыка, и «+10» с неё (меню Очков) должно его узнать
        // (Знания Веков, wdbc-1rno.23). Исход — уже переброшенный.
      }, { rolls: [newRoll], speaker: message.speaker,
        flags: { "warhammer-dbc": {
          [LOGIS_CARD_SKIP]: true, ...(free?.forced ? {} : { rerolled: true }),
          ...(skillTest ? { skillTest: { ...skillTest, success: hit ?? !!skillTest.success, deg: deg ?? skillTest.deg } } : {}),
          ...(bhTest ? { [BEYOND_HUMAN_FLAG]: bhTest } : {}),
          ...(carriedFailUndo ? { failUndo: carriedFailUndo } : {})
        } } });
      await markCardOnce(message, "attackRerolled");

      ui.notifications.info(free ? `🧮 ${actor.name}: ${free.label}.`
        : `✨ ${actor.name} тратит ${ft.one} на переброс${payerNote}! Осталось: ${reroll1.poolValue}`
      );
    };
    btnReroll.addEventListener("click", ev2 => doReroll(ev2));
    for (const { b, o } of logisBtns) b.addEventListener("click", ev2 => doReroll(ev2, null, o));
    for (const { b, bBonus, ch, rerollBanCh, boostBanCh } of inspireBtns) {
      if (!ch.reason && !rerollBanCh) b.addEventListener("click", ev2 => doReroll(ev2, ch.actor));
      if (!ch.reason && !boostBanCh) bBonus.addEventListener("click", ev2 => doBonus(ev2, ch.actor));
    }

    // ── Огневая Точка: переброс без траты Очка ────────────────────────────
    // Раз на атаку: исходная карточка помечается (combat/card-once.mjs).
    btnFirePoint?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      const done = await runCardOnce(message, "attackRerolled", async () => {
        await _executeAttackRoll(atkCtxActor, atkCtxItem, atkCtx.charKey, atkCtx.threshold,
          atkCtx.rofMode, atkCtx.aimTarget, { ...(atkCtx.opts || {}), skipAmmo: true, rerolled: true });
        return true;
      }, "Эта атака уже переброшена.");
      if (done) ui.notifications.info(`🎯 ${atkCtxActor.name}: Огневая Точка — переброс атаки без траты Очка.`);
    });

    // ── Мастер Клинка: бесплатный переброс провала клинком, раз в Раунд ──
    btnBlademaster?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      // Раунд занимается ДО броска: двойной клик по меню не даст второго переброса.
      if (!isRoundCapabilityAvailable(atkCtxActor, BLADEMASTER_ROUND_FLAG)) {
        ui.notifications.warn("Мастер Клинка уже использован в этом Раунде.");
        return;
      }
      const done = await runCardOnce(message, "attackRerolled", async () => {
        await markRoundCapabilityUsed(atkCtxActor, BLADEMASTER_ROUND_FLAG);
        await _executeAttackRoll(atkCtxActor, atkCtxItem, atkCtx.charKey, atkCtx.threshold,
          atkCtx.rofMode, atkCtx.aimTarget, { ...(atkCtx.opts || {}), skipAmmo: true, rerolled: true });
        return true;
      }, "Эта атака уже переброшена.");
      if (done) ui.notifications.info(`🗡️ ${atkCtxActor.name}: Мастер Клинка — переброс проваленной атаки без траты Очка.`);
    });

    // ── Дикарь: переброс промаха парными когтями, раз в Ход ──────────────
    btnSavage?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      if (!isTurnCapAvailable(atkCtxActor, SAVAGE_REROLL_TURN_FLAG, "turn")) {
        ui.notifications.warn("Дикарь уже использован в этом Ходу.");
        return;
      }
      const done = await runCardOnce(message, "attackRerolled", async () => {
        await markTurnCapUsed(atkCtxActor, SAVAGE_REROLL_TURN_FLAG, "turn");
        await _executeAttackRoll(atkCtxActor, atkCtxItem, atkCtx.charKey, atkCtx.threshold,
          atkCtx.rofMode, atkCtx.aimTarget, { ...(atkCtx.opts || {}), skipAmmo: true, rerolled: true });
        return true;
      }, "Эта атака уже переброшена.");
      if (done) ui.notifications.info(`🐾 ${atkCtxActor.name}: Дикарь — переброс неудачной атаки когтями.`);
    });

    // ── Боец на Ножах: переброс урона одного попадания (та же атака, новая карточка) ──
    for (const { b, h } of dmgRerollBtns) b.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      const done = await runCardOnce(message, DAMAGE_REROLL_ONCE, async () => {
        // Старая карточка переиграна: её переброс/Успех больше не предлагаются.
        await markCardOnce(message, "attackRerolled");
        await _executeAttackRoll(atkCtxActor, atkCtxItem, atkCtx.charKey, atkCtx.threshold,
          atkCtx.rofMode, atkCtx.aimTarget, damageRerollOpts(atkCtx, h.index));
        return true;
      }, "Урон этой карточки уже переброшен — смотрите новую карточку.");
      if (done) ui.notifications.info(`🔪 ${atkCtxActor.name}: Боец на Ножах — переброс урона.`);
    });

    // ── Общая Бойня: переброс промаха меньшим WS/BS, раз в Ход ───────────
    btnSlaughter?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      if (!isTurnCapAvailable(atkCtxActor, SHARED_SLAUGHTER_TURN_FLAG, "turn")) {
        ui.notifications.warn("Общая Бойня уже использована в этом Ходу.");
        return;
      }
      const done = await runCardOnce(message, "attackRerolled", async () => {
        await markTurnCapUsed(atkCtxActor, SHARED_SLAUGHTER_TURN_FLAG, "turn");
        await _executeAttackRoll(atkCtxActor, atkCtxItem, atkCtx.charKey, slaughter.threshold,
          atkCtx.rofMode, atkCtx.aimTarget, { ...(atkCtx.opts || {}), skipAmmo: true, rerolled: true });
        return true;
      }, "Эта атака уже переброшена.");
      if (done) ui.notifications.info(`⛧ ${atkCtxActor.name}: Общая Бойня — переброс промаха по меньшему ${atkCtx.charKey.toUpperCase()} (${slaughter.lower}).`);
    });

    // ── Хирургия Легиона: провал → Успех с 1 Успехом ─────────────────────
    btnLegionSurgery?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      if (!canSpend) return;
      await legionSurgeryOnCard(actor, skillTest.label || "Тест", message);
    });

    // ── Мастерство: автоуспех ─────────────────────────────────────────────
    btnMastery?.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      await masteryAutoSuccessOnCard(actor, skillTest, message);
    });

    // ── +10 к броску ──────────────────────────────────────────────────────
    // champion — Чемпион с Вдохновляющим Присутствием, чьё Очко тратится вместо
    // своего (null — обычное +10 за своё).
    const doBonus = async (ev2, champion = null, resDef = null) => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);

      if (!champion && !resDef && (!canSpend || boostBan)) return;

      // Списание одного Очка: чужое — у Чемпиона (combat/inspiring-presence.mjs),
      // своё — с временным запасом первым (wdbc-e728); resDef — очко пула ресурса.
      const spendBonusPoint = async () => {
        if (champion) return spendInspiringInfamy(champion, actor);
        if (resDef) {
          const r = await spendResource(actor, resDef.key, 1, { silent: true });
          return r ? { poolValue: r.after } : null;
        }
        const r = await spendFromInfamyPool(actor, 1, "system.fate.value", { test: infamyTest ? { ...infamyTest, ability: "boost" } : null });
        if (r) await actor.update({ "system.fate.value": r.poolValue });
        return r;
      };
      const payerNote = champion ? ` (Очко Чемпиона ${champion.name} — Вдохновляющее Присутствие)`
        : resDef ? ` (${resDef.label})` : "";
      // Подпись траты: Очко Бесчестия/Судьбы или очко пула ресурса архетипа.
      const ftb = resDef ? { one: `очко «${resDef.label}»`, word: resDef.label } : ft;

      const roll = rolls[0];
      if (!roll) return;

      const rv = roll.total;

      // Если это была атака — переигрываем её тем же кубом, но с порогом
      // выше на 10: место попадания и криты завязаны на выпавшее значение,
      // поэтому куб не трогаем (см. rules/fate-bonus.mjs).
      const atkB = message.flags?.["warhammer-dbc"]?.attack;
      if (atkB) {
        const atkActor = attackCardActor(atkB) ?? actor;
        const atkItem  = attackWeapon(atkActor, atkB);
        if (atkItem) {
          const bonus1 = await spendBonusPoint();
          if (!bonus1) return;
          // Сфокусированный Гнев: рукопашная атака по Ненавистной цели — Усиление +20 вместо +10.
          const boost = attackBoostFor(await focusedWrathOnAttack(atkActor, atkB, atkIsMelee));
          await _executeAttackRoll(atkActor, atkItem, atkB.charKey,
            (Number(atkB.threshold) || 0) + boost,
            atkB.rofMode, atkB.aimTarget,
            { ...(atkB.opts || {}), forcedRoll: rv, skipAmmo: true });
          // Атака живёт на новой карточке: иначе её перебросили бы и с этой, и с новой.
          await markCardOnce(message, "attackRerolled");
          ui.notifications.info(
            `➕ ${actor.name} тратит ${ftb.one}${payerNote}: +${boost} к атаке${boost > FATE_BONUS ? " (Сфокусированный Гнев)" : ""}! Осталось: ${bonus1.poolValue}`);
          return;
        }
      }

      // Извлекаем порог из сообщения
      const thresholdMatch = message.content.match(/Порог.*?<b>(-?\d+)<\/b>/);
      const outcome = thresholdMatch
        ? fateBonusOutcome({ rv, threshold: parseInt(thresholdMatch[1]) })
        : null;

      // Без порога надбавку применять не к чему — Очко не тратим.
      if (!outcome) {
        return ui.notifications.warn(
          "⚠️ В этом сообщении не виден Порог теста — +10 применить не к чему. Используйте переброс.");
      }

      const bonus1 = await spendBonusPoint();
      if (!bonus1) return;

      // +10 вытянуло провал в успех — снимаются последствия этого провала (Шок и т.п., task-e30b).
      const bonusUndoLine = (outcome.success && failUndoOf(message))
        ? failUndoLineHtml(await revertCardFailure(message)) : "";

      const outcomeSpan = outcome.success
        ? `<span class="roll-success">Успех — ${outcome.degrees} ${_degWord(outcome.degrees)}</span>`
        : `<span class="roll-failure">Провал — ${outcome.degrees} ${_degWord(outcome.degrees)}</span>`;

      // Знания Веков (wdbc-1rno.23): «Усиление» теста добытого Навыка за своё
      // Очко — кнопка «бросить 1d10» (apps/knowledge-of-ages.mjs).
      const koaBtn = champion || resDef ? "" : knowledgeOfAgesButtonHtml(actor, {
        ability: "boost", spend: bonus1, skillTest });

      // Карточка — общим сборщиком (wdbc-kuun). Строка Порога здесь своя
      // («было → стало»), и бросок подписан «тот же, куб не перебрасывается» —
      // обе идут своими строками, чтобы вид не поменялся.
      await postTestCard(actor, {
        title: `+10 за ${ftb.one}`,
        lines: [
          `<div class="roll-damage-meta">
            ${ftb.word} потрачена${esc(payerNote)} (осталось: ${bonus1.poolValue})
          </div>`,
          `<div class="roll-threshold">
            Порог: <b>${outcome.base}</b> → <b>${outcome.threshold}</b>
            <span style="font-size:0.82em;color:#3a7a3a;">(+${outcome.bonus})</span>
          </div>`,
          `<div class="roll-dice">Бросок: <b>${rv}</b> <span style="font-size:0.82em;opacity:.75;">— тот же, куб не перебрасывается</span></div>`,
          bonusUndoLine,
          koaBtn
        ],
        outcome: outcomeSpan
      }, { rolls: [roll], sound: false, speaker: message.speaker,
        flags: rerolled ? { "warhammer-dbc": { rerolled: true } } : {} });

      ui.notifications.info(
        `✨ ${actor.name} тратит ${ftb.one}${payerNote} на +10! Осталось: ${bonus1.poolValue}`
      );
    };
    btnBonus.addEventListener("click", ev2 => doBonus(ev2));
    for (const { b, d } of poolBonusBtns) b.addEventListener("click", ev2 => doBonus(ev2, null, d));
    btnVengeance?.addEventListener("click", async ev2 => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      if (!vengeance.reason) await spendVengeanceFailSuccess(actor, message);
    });
    for (const { b, o } of momentumBtns) b.addEventListener("click", async ev2 => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      await spendMomentumOnCard(actor, message, o.kind);
    });
    btnSuccess?.addEventListener("click", async ev2 => {
      ev2.stopPropagation();
      menu.remove();
      document.removeEventListener("click", closeMenu);
      if (canSpend) await spendSuccessOnCard(actor, message);
    });
  });
}

// Хуки ниже — ОДНОКРАТНЫЕ регистрации на весь клиент. Раньше они по ошибке
// жили внутри _attachFateContextMenu и вешались заново на КАЖДУЮ карточку
// чата с .wh-roll-result: старые обработчики были идемпотентны и это
// маскировали, а урон узла корабля катал детонацию по разу на карточку.

  // ── Новый Раунд обнуляет счётчики потерь Орд ─────────────────────────────
  // Тест W+Магнитуда требуется за массивный урон «в один Раунд», поэтому
  // накопитель живёт ровно один Раунд боя. Чистит только ГМ: флаги пишет
  // владелец документа, и дублировать запись с каждого клиента незачем.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf || changed?.round === undefined) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    const step = stepRunner({ tag: "новый Раунд: ", limitMs: 60_000 });
    for (const combatant of combat.combatants ?? []) {
      const actor = combatant.actor;
      if (actor?.type !== "horde") continue;
      if (actor.getFlag("warhammer-dbc", ROUND_DAMAGE_FLAG))
        await step("unsetFlag", () => actor.unsetFlag("warhammer-dbc", ROUND_DAMAGE_FLAG));
    }
    await step("resolvePendingSusAnHeals", () => resolvePendingSusAnHeals(combat));
    // Пожиратель Времени (wdbc-xzfp): доп. Ход — только «первый Ход в бою»,
    // отыгранный снимается сменой Раунда.
    await step("processDevourerOfTimeRoundChange", () => processDevourerOfTimeRoundChange(combat));
    // Spirit Talk/Духовный Разговор (wdbc-q30d): захваченный конструкт
    // держит инициативу сразу за кастером каждый Раунд, пока не истекут
    // F.b — та же смена Раунда, ГМ пишет.
    await step("processSpiritTalkRoundStart", () => processSpiritTalkRoundStart(combat));
    // Императив (wdbc-yu32): снимает истёкшие носители у комбатантов этого
    // боя (module/rules/imperative.mjs) — тот же такт смены Раунда.
    await step("resolveExpiredImperatives", () => resolveExpiredImperatives(combat));
    // Аблативный AP-щит (wdbc-bxw6, Роба Чемпиона): угасает на 1d5+1 в
    // начале каждого нового Раунда — тот же триггер, что счётчики Орд выше.
    await step("decayAblativeApShieldOnNewRound", () => decayAblativeApShieldOnNewRound(combat));
    // The Middle of the Hunt/Середина Охоты (wdbc-1rno): +10 Инициативы
    // владельцу Таланта на раундах 3-4 — та же смена Раунда, ГМ пишет.
    await step("processMiddleOfTheHuntRoundStart", () => processMiddleOfTheHuntRoundStart(combat));
    // Determination To Fight/Решительность Сражаться (wdbc-1rno): снимок
    // Стойки каждого комбатанта на смену Раунда — читает determination-to-
    // fight.mjs::determinationToFightWsReduction/ParryBonus до следующей
    // смены Раунда.
    await step("snapshotStanceForRoundStart", () => snapshotStanceForRoundStart(combat));
    // Перегруппировка, Оружие Наследия (wdbc-1rno.35, стр. 427): переброс
    // Инициативы, отложенный кнопкой карточки атаки до этой самой смены
    // Раунда (combat/legacy-weapon-regroup.mjs).
    await step("processLegacyRegroupRoundStart", () => processLegacyRegroupRoundStart(combat));
  });

  // Бой кончился раньше, чем подошёл отложенный Раунд Сус-ан Мембраны —
  // доносим исцеление немедленно, а не теряем его молча (module/apps/sus-an-heal.mjs).
  // Срок Состояния «до конца Хода наложившего» (wdbc-x1nz.2.84): ядро
  // помечает его истёкшим — снимаем уже после этой отметки, не наперегонки.
  Hooks.on("updateActiveEffect", (effect, changes) => { onConditionEffectExpired(effect, changes); onTimedEffectExpired(effect, changes); });

  Hooks.on("deleteCombat", async combat => {
    _lastTurnCombatant.delete(combat.id);
    // Один активный ГМ: при двух отложенное лечение и его карточка шли бы дважды.
    if (!game.users.activeGM?.isSelf) return;
    const step = stepRunner({ tag: "конец боя: ", limitMs: 60_000 });
    await step("resolvePendingSusAnHeals", () => resolvePendingSusAnHeals(combat, { force: true }));
    await step("clearBloodGodKills", () => clearBloodGodKills(combat));
    await step("clearMomentum", () => clearMomentum(combat));
    await step("clearBloodOfHeroes", () => clearBloodOfHeroes(combat));
    // Пачка «дуэлянты»: бонусные Очки боя, Провидец Войны (combat/duelists-hooks.mjs).
    await step("duelistsCombatEnd", () => duelistsCombatEnd(combat));
    // «На поле боя X ходов стрелка» вне боя не имеет смысла — считать больше не от чего.
    await step("clearAllLingerZones", () => clearAllLingerZones());
    await step("clearAllBurningCovers", () => clearAllBurningCovers(combat));
    await step("clearAllGravitonZones", () => clearAllGravitonZones());
    await step("clearAllHaywireZones", () => clearAllHaywireZones());
    await step("clearAllVortexZones", () => clearAllVortexZones());
    // Миньоны, перехваченные ГМом при провале Лояльности, — права обратно.
    const { releaseSeizedMinions } = await import("./combat/minion-gm-control.mjs");
    await step("releaseSeizedMinions", () => releaseSeizedMinions(combat));
    // Гниль Внутри: оружие, испорченное «до конца сцены», возвращается (combat/putrescence.mjs).
    const { restorePutrescentWeapons } = await import("./combat/putrescence.mjs");
    await step("restorePutrescentWeapons", () => restorePutrescentWeapons([...(combat.combatants ?? [])].map(c => c.actor).filter(Boolean)));
  });

  // Бой кончился — снять транс «Дух героя» у всех, кто в него впадал, и
  // разослать отложенную Порчу (module/apps/armour-history-trance.mjs).
  Hooks.on("deleteCombat", async combat => {
    // Один активный ГМ: при двух ГМах онлайн Порча и тесты конца боя шли бы дважды.
    if (!game.users.activeGM?.isSelf) return;
    const step = stepRunner({ tag: "конец боя: ", limitMs: 60_000 });
    // Контроль чужого токена (wdbc-ux8a): unit "battle"/"round" этого боя снимается
    // ЦЕЛИКОМ и ПЕРВЫМ (возврат QA 03.12): в конце цепочки ниже он ждал ~40 с.
    await step("releaseControlOnCombatEnd", () => releaseControlOnCombatEnd(combat));
    await step("resolveTrancesForCombat", () => resolveTrancesForCombat(combat));
    // Ярость, пережившая бой: от этого момента считаются «Ходы после боя» (+10 на выход из Ярости за каждый).
    await step("stampRageCombatEnd", () => stampRageCombatEnd(combat));
    // Rad (X) (wdbc-x1nz.10): «10+ урона в T от радиации за один бой — после
    // боя тест T+0 или лучевая болезнь» (combat/radiation.mjs).
    await step("resolveCombatRadiation", () => resolveCombatRadiation(combat));
    // Командное Присутствие — «до конца боя»; Команды и метки Морали тоже.
    await step("clearCommandsOnCombatEnd", () => clearCommandsOnCombatEnd(combat));
    // Боевое Построение, раздача соратникам (стр. 62) — отметка до конца боя.
    await step("clearCombatFormationOnCombatEnd", () => clearCombatFormationOnCombatEnd(combat));
    // Спиной к Спине: розданный Fanatic — тоже до конца боя.
    const { clearFanaticGrants } = await import("./combat/fanatic-redirect.mjs");
    await step("clearFanaticGrants", () => clearFanaticGrants());
    await step("clearAlbusElixir", async () => (await import("./combat/tech-miracle-fx.mjs")).clearAlbusElixirOnCombatEnd(combat));
    // Затрещина (Пугилист): память «кто видел приём» живёт до конца боя (combat/whack.mjs).
    const { clearWhackMemory } = await import("./combat/whack.mjs");
    await step("clearWhackMemory", () => clearWhackMemory(combat));
    // Жокей: метка «взобрался» не переживает бой (combat/jockey.mjs).
    const { clearJockeyOnCombatEnd } = await import("./combat/jockey.mjs");
    await step("clearJockeyOnCombatEnd", () => clearJockeyOnCombatEnd(combat));
    // Божественная Защита: без сознания «до конца сцены или боя».
    await step("wakeDivineProtected", () => wakeDivineProtected(combat.combatants?.map?.(c => c.actor) ?? []));
    // Метка Аватара Резни живёт «до конца боя» — снять со всех комбатантов.
    await step("clearAvatarOfSlaughterMarks", () => clearAvatarOfSlaughterMarks(combat));
    await step("clearRaimentMarks", async () => (await import("./combat/resplendent-raiment.mjs")).clearRaimentMarks());
    // Адская Живучесть (Талант Стойкости): бонус «до конца Хода» не переживает бой.
    await step("clearHellishResilience", () => clearHellishResilience(combat));
    await step("clearEndurance", async () => (await import("./combat/endurance.mjs")).clearEndurance(combat));
    await step("clearZealousMasses", async () => (await import("./combat/zealous-masses.mjs")).clearZealousMasses(combat));
    // Ревенант: временное Оружие Наследия — «до конца боя».
    await step("clearRevenantOnCombatEnd", async () => (await import("./combat/revenant-pact.mjs")).clearRevenantOnCombatEnd(combat));
    // Темпормортис: замедление не переживает бой.
    await step("clearTempormortis", async () => (await import("./combat/tempormortis.mjs")).clearTempormortis(combat));
    // Плацебо этого боя кончилось вместе с ним.
    for (const c of combat?.combatants ?? []) if (c?.actor?.isOwner) await step("placeboSweep", async () => (await import("./combat/medic-chemistry.mjs")).placeboSweep(c.actor, { combat: null }));
    // Боль Это Наслаждение: бонус «до конца Хода» не переживает бой.
    await step("clearPainIsPleasure", () => clearPainIsPleasure(combat));
    // Берсерк Кхорна: метки боя (Подношение Черепов, Кровавое Подношение, Закалённое в Крови).
    await step("clearKhorneCombat", () => clearKhorneCombat(combat));
    // Тёмный Апостол: Литания Хаоса действует «до конца боя» — снять метки и выданные подчинённым Таланты/Трейт.
    await step("clearLitanyOnCombatEnd", () => clearLitanyOnCombatEnd());
    await step("clearWhipOnCombatEnd", () => clearWhipOnCombatEnd());
    // Чумной Десантник: отложенные заражения «в конце боя» (Жёлчный Плевок, Благословенный Гноем), снятие меток боя.
    await step("resolvePlagueMarineCombatEnd", () => resolvePlagueMarineCombatEnd(combat));
    // Охотник на Танки: опознанные модели техники — «до конца боя».
    await step("clearTankHunterMemory", () => clearTankHunterMemory(combat));
    // Последний Рывок: отложенное, не дожившее до конца Хода, не пропадает молча.
    await step("finalPushCombatEnd", () => finalPushCombatEnd(combat));
    // Бонусы Песни Стремительности (wdbc-sk8s) — та же логика «до конца боя».
    await step("clearSongOfSwiftnessBuffs", () => clearSongOfSwiftnessBuffs(combat));
    // Пул неизрасходованных Успехов Избегания (wdbc-8zi) — валиден только
    // «в течение Хода этого же боя», но флаг на защищающемся до этого не
    // чистился и рос вечно — та же логика «до конца боя».
    await step("clearEvasionPools", () => clearEvasionPools(combat));
    // Reformation Song/Песня Изменений (wdbc-vwfk): моды AP брони, временный
    // Reinforced, временное качество Снаряжения — та же логика «до конца боя».
    await step("clearReformationSongBuffs", () => clearReformationSongBuffs(combat));
    // Благословение Стали (Sahara 3-cc96 п.3): +1 Качество «до конца следующего боя».
    await step("clearBlessingOfSteel", () => clearBlessingOfSteel(combat));
    // Грозный Вопль (Sahara dread-wail-2): эффект «рейтинг Страха 2 до конца боя» на целях.
    await step("clearDreadWailFear", () => clearDreadWailFear(combat));
    // Сроки Критических Эффектов в Раундах (core-14): с концом боя снимаются.
    {
      const { critPenaltyCombatEnd } = await import("./combat/crit-penalties.mjs");
      for (const c of combat.combatants ?? []) if (c.actor) await step("critPenaltyCombatEnd", () => critPenaltyCombatEnd(c.actor));
    }
    // Благородство Обязывает (core-13 п.4): Архетип Герольда возвращается с концом боя.
    {
      const { clearNoblesseOblige } = await import("./apps/mechanics.mjs");
      for (const c of combat.combatants ?? []) if (c.actor) await step("clearNoblesseOblige", () => clearNoblesseOblige(c.actor, combat.id));
    }
    // Метки «до следующего Хода/броска» без привязки к бою: Танец Пламени, «до конца Хода», Секуторий, Таран.
    await step("clearCombatEndMarks", async () => (await import("./combat/combat-end-marks.mjs")).clearCombatEndMarks(combat));
    // Терновое Сердце: «+6 к А … теряется по завершении боя».
    await (await import("./combat/body-gear.mjs")).clearThornHeart(combat).catch(e => console.error("warhammer-dbc | Терновое Сердце:", e));
    // Таланты, включённые за Очко Бесчестия «до конца боя или сцены» (apps/item-activation.mjs).
    const { clearActivationsOnCombatEnd } = await import("./apps/item-activation.mjs");
    await step("clearActivationsOnCombatEnd", () => clearActivationsOnCombatEnd(combat));
    // Кровавое Пламя (wdbc-1rno): в отличие от Reformation Song выше, книга
    // прямо ломает оружие по концу боя/сцены — clearBloodFlameBuffs это и
    // делает (не только снимает временные свойства).
    await step("clearBloodFlameBuffs", () => clearBloodFlameBuffs(combat));
    // Осквернённый Клинок/Wrapped in Chaos (wdbc-1rno): Tainted снимается,
    // оружие не ломается (в отличие от Кровавого Пламени выше) — та же
    // логика «до конца боя», округление книжных 12 Раундов (нет счётчика).
    await step("clearTaintedBladeBuffs", () => clearTaintedBladeBuffs(combat));
    await step("endTimedZones", async () => (await import("./combat/psy-fields.mjs")).endTimedZones({ combat }));
    // Метка Проклятой Метки (wdbc-xxb7) — та же логика «до конца боя».
    await step("clearHexMarkedPreyMarks", () => clearHexMarkedPreyMarks(combat));
    // Боевые формы субрас Зверолюда (apps/battle-forms.mjs) — «до конца боя или сцены».
    await step("endBattleFormsOnCombatEnd", () => endBattleFormsOnCombatEnd(combat));
    // Аблативные Раны Саркофага Дредноута против варп-оружия — полностью
    // восполняются к концу боя (стр. 57, wdbc-drn).
    await step("refillSarcophagusWarpWounds", () => refillSarcophagusWarpWounds(combat));
    // Взрыв Варпа Замены Крови (597-r6): −5 против психосил — «до конца боя».
    await step("clearBloodWarpHex", async () => (await import("./combat/blood-replacement.mjs")).clearBloodWarpHex(combat));
    // Ртуть (wdbc-q0q8, Замена Крови) — метки «электропроводных» частей тела
    // живут строго «до конца боя», та же логика, что у остальных меток здесь.
    await step("clearMercuryMarks", () => clearMercuryMarks(combat));
    // Адаптация (wdbc-q0q8, Панцирь) — накопленные за бой бонусы AP по видам
    // урона живут строго «до конца боя», та же логика, что у Ртути выше.
    await step("clearAdaptationBonuses", () => clearAdaptationBonuses(combat));
    // Пожиратель Времени (wdbc-xzfp): жертвы, отметка Раунда и неиспользованный
    // долг ОД — строго «до конца боя».
    await step("clearDevourerOfTimeAtCombatEnd", () => clearDevourerOfTimeAtCombatEnd(combat));
    // Очко «Ока Зависти» — та же уборка по концу боя, что у меток Ртути и
    // бонусов Адаптации: временный запас не должен переживать бой.
    await step("clearEyeOfEnvyOnCombatEnd", () => clearEyeOfEnvyOnCombatEnd(combat));
    // Убийца, Оружие Наследия (wdbc-1rno.35, стр. 427): временный Felling
    // возвращается к исходному рейтингу по концу боя (combat/legacy-weapon-
    // killer.mjs — сканирует предметы всех комбатантов сама).
    await step("clearLegacyKillerBuffs", () => clearLegacyKillerBuffs(combat));
    // Щит по состоянию Хода — предмет, а не флаг: «забытый» после боя
    // щит-дефлектор видно в инвентаре и он выглядел бы настоящим.
    for (const combatant of combat.combatants ?? []) {
      if (combatant.actor) await step("clearTurnStateShields", () => clearTurnStateShields(combatant.actor));
      // Вольтагейст Капелла (combat/voltagheist.mjs) — тоже до конца боя.
      if (combatant.actor) await step("clearChapelShields", () => clearChapelShields(combatant.actor));
      // Каратель, Оружие Наследия (wdbc-1rno.35, стр. 428): накопленный
      // штраф на цели — та же логика «до конца боя», что у щита выше.
      if (combatant.actor) await step("clearLegacyPunisherStacks", () => clearLegacyPunisherStacks(combatant.actor));
    }
  });

  // Огрин (сверка расы): 5 секунд боя за Раунд — время и для пассивного
  // восстановления Ран «Физиологии Громилы», и для затухания поля Haywire
  // вокруг BONE-Head. Раунд в этой системе worldTime не двигает (см. ниже),
  // поэтому часы Календаря этих секунд не видят.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf || changed?.round === undefined) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    await ogrynRegenCombatRound(combat, changed);
    await shriekerCombatRound(combat, changed);
    await decayHaywireFields(combat, changed);
    await decayHaywireZones(combat, changed);
  });
  // «Загнать»: срок Беспомощности машины меряется Ходами — пересчёт на каждом клиенте.
  Hooks.on("updateCombat", (combat, changed) => {
    if (changed?.round !== undefined || changed?.turn !== undefined) refreshRunDownHelpless(combat);
  });
  // Дар «Клешня» получен — окно выбора руки (ответ Сергея 26.12, 11А). Тот же клиент, что выдал Дар.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user?.id || item?.type !== "talent" || !item.parent || !/Дар: Клешня/.test(item.name ?? "")) return;
    await (await import("./sheets/tabs/possession.mjs")).chooseClawSide(item.parent);
  });
  // BONE-Head: вошёл в ауру Дискорданта (Haywire 7) — Ступор на 1 Раунд.
  // Только у клиента, выдавшего Черту-метку, — иначе Ступор наложил бы каждый.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId === game.user?.id) await onDiscordantFieldEntered(item);
  });
  // Варп-маршруты (V6-3): удалена система — освободить конец маршрута; удалён маршрут — Проводники его забывают.
  Hooks.on("deleteActor", async actor => {
    if (actor?.type === "starSystem") await (await import("./apps/route-sync.mjs")).onStarSystemDeleted(actor);
    if (actor?.type === "starSystem" || actor?.type === "planet") await (await import("./apps/planet-actor.mjs")).onPlanetLinksDeleted(actor);
  });
  // Планета-актор и её отметка в системе зеркалят друг друга (V6-1, главные данные — у актора).
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (actor?.type === "planet") await (await import("./apps/planet-actor.mjs")).onPlanetMirror(actor, changes, options, userId);
    if (actor?.type === "starSystem" && changes?.ownership && game.users.activeGM?.isSelf)
      await (await import("./apps/planet-actor.mjs")).onSystemOwnershipChanged(actor);
  });
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (item?.type === "celestialBody" && item.system?.planetUuid) await (await import("./apps/planet-actor.mjs")).onPlanetMirror(item, changes, options, userId);
  });
  Hooks.on("deleteItem", async item => {
    if (item?.type === "warpRoute") await (await import("./apps/route-sync.mjs")).onWarpRouteDeleted(item);
  });
  // Безумие (психосила): Черта-Ярость истекла — Ярость снята.
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId !== game.user?.id || item?.flags?.["warhammer-dbc"]?.psyInsanity !== "rage") return;
    await (await import("./combat/psy-tails-cast.mjs")).insanityEnded(item);
  });
  // BONE-Head: вышел из ауры Дискорданта — Ступор от поля снимается (wdbc-7bm4z).
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId === game.user?.id) await onDiscordantFieldLeft(item);
  });
  // Удалённая Древкопушка/Ствол-рукоятка возвращает встроенный ствол на лист (иначе он пропал бы
  // внутри профиля носителя без кнопки «Извлечь» — ревью 01.12). Тот же клиент, что удалил мод.
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId !== game.user?.id || item?.type !== "weaponMod" || !item.system?.effects?.integratesWeapon) return;
    if (!item.parent || !item.system?.installedOn) return;
    const { extractIntegratedGun } = await import("./combat/integrated-gun.mjs");
    await extractIntegratedGun(item.parent, item, { silent: true });
  });
  // Удалили, отдали или продали само оружие — встроенные штык, подствольник, ствол остаются на листе
  // (П25.3 вариант А Сергея 08.12); копия у нового владельца без мода встроенное теряет.
  // Его моды остаются на листе свободными (QA R4 08.12) — после возврата встроенного: у вернувшегося ствола свои моды.
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId !== game.user?.id || item?.type !== "weapon" || !item.parent) return;
    const { returnIntegratedGuests, freeDanglingMods, KEEP_INTEGRATED } = await import("./combat/integrated-gun.mjs");
    if (item.system?.profiles?.some?.(p => p?.integratedModId || p?.tandemSource)) await returnIntegratedGuests(item, options);
    if (!options?.[KEEP_INTEGRATED]) await freeDanglingMods(item.parent);
  });
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user?.id || item?.type !== "weapon" || !item.system?.profiles?.some?.(p => p?.integratedModId)) return;
    const { stripOrphanIntegrated } = await import("./combat/integrated-gun.mjs");
    await stripOrphanIntegrated(item, { returnGuests: !!options?.keepId });
  });
  // Поле Дискорданта, хвосты (combat/discordant-field.mjs, task-be12): вход —
  // бросок до заклинивания механики и отключение силовой брони, выход — сброс
  // счётчика и броня обратно. Тот же клиент, что выдал/снял Черту-метку.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user?.id) return;
    const { onFieldMarkCreated } = await import("./combat/discordant-field.mjs");
    await onFieldMarkCreated(item);
  });
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId !== game.user?.id) return;
    const { onFieldMarkDeleted } = await import("./combat/discordant-field.mjs");
    await onFieldMarkDeleted(item);
  });
  // Начало Хода в поле: счётчик до заклинивания механики.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (!combat.combatant?.actor) return;
    const { fieldTurnStart } = await import("./combat/discordant-field.mjs");
    await fieldTurnStart(combat.combatant.actor);
  });
  // Ход времени: биоорганы в поле (T+0 каждые 10 мин, убыль Провалов 1/час).
  Hooks.on("updateWorldTime", async worldTime => {
    if (!game.users.activeGM?.isSelf || !canvas?.scene) return;
    const { fieldBioTick } = await import("./combat/discordant-field.mjs");
    const seen = new Set();
    for (const tok of canvas.scene.tokens) {
      const a = tok.actor;
      if (!a || seen.has(a.uuid)) continue;
      seen.add(a.uuid);
      await fieldBioTick(a, worldTime);
    }
  });
  // Пылающее Тело (combat/burning-body.mjs, wdbc-1rno.16): противник в Борьбе
  // с носителем горит в начале своего Хода; подавленное пламя через час
  // возвращается само.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (!combat.combatant?.actor) return;
    const { burningGrappleTurnStart } = await import("./combat/burning-body.mjs");
    await burningGrappleTurnStart(combat.combatant.actor);
    // Подавитель Инерции (мод И-7): Баланс поднят «до начала своего следующего Хода».
    const { expireTurnMods } = await import("./combat/weapon-mods.mjs");
    await expireTurnMods(combat.combatant.actor);
    // Откладывающий Тепловой Банк (мод И-11): раскалённое оружие в руках жжёт в начале Хода.
    await (await import("./combat/plasma-heatsink.mjs")).heatsinkTurnStart(combat.combatant.actor, combat);
  });
  Hooks.on("updateWorldTime", async worldTime => {
    if (!game.users.activeGM?.isSelf) return;
    const { burningExpiryTick } = await import("./combat/burning-body.mjs");
    for (const a of game.actors ?? []) await burningExpiryTick(a, worldTime);
    for (const tok of canvas?.scene?.tokens ?? []) {
      if (tok.actor && !tok.actorLink) await burningExpiryTick(tok.actor, worldTime);
    }
  });

  // Временные выдачи Черт с ограниченным сроком (rules/temp-grant.mjs,
  // wdbc-1rno: «Cor.b минут»/«Cor.b Раундов» у активируемых Мутаций вроде
  // Трансформации Тумана/Пространственной Нестабильности) — в отличие от
  // Песни Стремительности выше это НЕ «до конца боя», а конкретный
  // worldTime-момент или номер Раунда, поэтому снимается на updateWorldTime
  // И на смену Раунда, не на конец боя. Сканирует только комбатантов —
  // temp-grant вне боя (истечение по worldTime у актора не в бою) отловит
  // updateWorldTime-хук ниже отдельно.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    // Контроль чужого токена (wdbc-ux8a): срок в Раундах этого боя.
    if (changed?.round !== undefined || changed?.turn !== undefined) await sweepCombatControl(combat);
    // Смена Хода без смены Раунда: только temp-grant со сроком до Хода (expiresAtTurn — Страх Окончательной
    // Казни, Sahara 2-3d54); прочие проходы ниже меряют Раунды и на каждый Ход не нужны.
    if (changed?.round === undefined) {
      if (changed?.turn === undefined) return;
      for (const combatant of combat.combatants ?? [])
        if (combatant.actor) { await clearExpiredTempGrants(combatant.actor, { worldTime: game.time.worldTime, combat }); await clearExpiredPsyTimed(combatant.actor, { worldTime: game.time.worldTime, combat }); }
      return;
    }
    const drugTicked = new Set();
    for (const combatant of combat.combatants ?? []) {
      if (combatant.actor) { await clearExpiredTempGrants(combatant.actor, { worldTime: game.time.worldTime, combat }); await clearExpiredPsyTimed(combatant.actor, { worldTime: game.time.worldTime, combat }); }
      // Око Вызова (wdbc-1rno): в бою срок меряется РАУНДАМИ — боевой Раунд
      // в этой системе игровое время не двигает (CONFIG.time.roundTime не
      // задан), и по одному worldTime срок в бою не истекал вовсе (wdbc-6dk).
      if (combatant.actor)
        await processEyeOfChallengeDeadline(combatant.actor, { worldTime: game.time.worldTime, combat });
      // Дестабилизация формы демона (wdbc-1rno, Рыцарь Бога) — по той же
      // причине: при Завесе ниже единицы книжный срок задан в РАУНДАХ, а
      // Раунд worldTime не двигает. dt здесь ноль — время и правда не шло,
      // сдвигать «паузой верхом» нечего.
      if (combatant.actor)
        await processDestabilizeTick(combatant.actor, game.time.worldTime, 0, combat);
      // Препараты со сроком в Раундах (сверка core, пачка 4): Раунд worldTime не
      // двигает, поэтому их срок в бою считает этот такт (combat/drug-expiry.mjs).
      // Один актор с двумя токенами в бою — один такт.
      if (combatant.actor && !drugTicked.has(combatant.actor.uuid)) {
        drugTicked.add(combatant.actor.uuid);
        await drugRoundTick(combatant.actor);
        // Плацебо (Талант Медика): срок в Раундах вышел — иммунитет снимается.
        await (await import("./combat/medic-chemistry.mjs")).placeboSweep(combatant.actor, { combat });
      }
    }
  });
  // Культивация (Мейстер): пациент теряет Аблативные Раны Вируса Жизни — +1 Культивации, вклад сжимается.
  // Деревенант (rules/ammo-hit.mjs): 2 Раунда Раны не восстанавливаются никаким путём — ловим саму запись.
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    const mark = actor?.flags?.["warhammer-dbc"]?.[NO_HEAL_FLAG];
    if (!mark || options?.whAllowHeal) return;
    const ctx = { combatId: game.combat?.started ? game.combat.id : null, round: game.combat?.round ?? 0, worldTime: game.time?.worldTime ?? 0 };
    if (!markActive(mark, ctx)) return;
    const get = k => changes?.[`system.wounds.${k}`] ?? changes?.system?.wounds?.[k];
    const fix = blockWoundRecovery(actor.system, { wounds: get("value"), critical: get("critical") });
    if (!fix) return;
    for (const [k, v] of [["value", fix.wounds], ["critical", fix.critical]]) {
      if (v === undefined) continue;
      if (changes?.[`system.wounds.${k}`] !== undefined) changes[`system.wounds.${k}`] = v;
      else foundry.utils.setProperty(changes, `system.wounds.${k}`, v);
    }
    ui.notifications?.warn(`${actor.name}: Деревенант — Раны не восстанавливаются ещё ${mark.untilRound ? `до Раунда ${mark.untilRound}` : "2 Раунда (12 секунд)"}.`);
  });
  // Чеснок (rules/caltrops.mjs): хромает «пока не вылечится» — любое восстановление Ран снимает метку.
  Hooks.on("preUpdateActor", (actor, changes) => {
    if (!actor?.flags?.["warhammer-dbc"]?.caltropsHobbled) return;
    const next = changes?.["system.wounds.value"] ?? changes?.system?.wounds?.value;
    if (next === undefined || !(Number(next) > (Number(actor.system?.wounds?.value) || 0))) return;
    foundry.utils.setProperty(changes, "flags.warhammer-dbc.-=caltropsHobbled", null);
  });
  // Очищающие Соли (rules/cleansing-salts.mjs): неделю после купания при Cor 0–19 новая Порча вдвое (окр. вниз).
  Hooks.on("preUpdateActor", (actor, changes) => {
    const until = actor?.flags?.["warhammer-dbc"]?.[SALTS_FLAG];
    if (!until) return;
    const next = changes?.system?.corruption?.value ?? changes?.["system.corruption.value"];
    if (next === undefined) return;
    const before = Number(actor.system?.corruption?.value) || 0;
    const warded = saltsWardedCorruption(before, next, until, game.time?.worldTime ?? 0);
    // «пока его Cor не увеличится до 20+» — дошла до 20, защита кончилась насовсем.
    if (saltsWardEnds(before, warded)) foundry.utils.setProperty(changes, `flags.warhammer-dbc.-=${SALTS_FLAG}`, null);
    if (warded === Number(next)) return;
    if (changes?.["system.corruption.value"] !== undefined) changes["system.corruption.value"] = warded;
    else foundry.utils.setProperty(changes, "system.corruption.value", warded);
    ui.notifications?.info(`${actor.name}: Очищающие Соли — Порча +${Number(next) - before} → +${warded - before}.`);
  });
  // Пороги Порчи, Cor 100 и «на грани» (core-10 п.5–7, combat/corruption-thresholds.mjs):
  // запомнить Порчу и Бесчестие ДО правки; обработать после — только у клиента,
  // внёсшего правку (одна карточка на правку, без дублей у других клиентов).
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!actor?.system?.corruption) return;
    const flat = Object.keys(foundry.utils.flattenObject(changes ?? {}));
    if (!flat.some(k => k.startsWith("system.corruption") || k.startsWith("system.characteristics.inf"))) return;
    options.whCorBefore = { cor: Number(actor.system.corruption?.value) || 0,
      inf: Number(actor.system.characteristics?.inf?.total) || 0 };
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (userId !== game.user?.id || !options?.whCorBefore) return;
    const { onCorruptionUpdate, CORRUPTION_FROM_FAILURE_OPTION } = await import("./combat/corruption-thresholds.mjs");
    await onCorruptionUpdate(actor, options.whCorBefore, { fromFailure: !!options[CORRUPTION_FROM_FAILURE_OPTION] });
  });
  // Симбиоз Одержимого (596-r3, rules/twin-spirit.mjs): 250 xp за пункт, не выше Inf/15 и Cor/15.
  Hooks.on("preUpdateActor", (actor, changes) => {
    const next = changes?.system?.possession?.symbiosis ?? changes?.["system.possession.symbiosis"];
    if (next === undefined) return;
    const s = actor.system ?? {};
    const res = symbiosisChange({ from: s.possession?.symbiosis, to: next,
      limit: symbiosisLimit(s.corruption?.value, s.characteristics?.inf?.total), isGM: !!game.user?.isGM });
    if (!res.ok) { ui.notifications?.warn(`⚠️ ${actor.name}: ${res.reason}.`); return false; }
    if (res.reason) ui.notifications?.warn(`⚠️ ${actor.name}: Симбиоз ${res.reason}.`);
    if (!res.xp) return;
    // Сама трата считается из Симбиоза (rules/character.mjs → spentElite); здесь — строка журнала опыта.
    const log = foundry.utils.deepClone(changes?.system?.experience?.log ?? s.experience?.log ?? []);
    log.push({ at: Date.now(), amount: -res.xp, kind: res.xp > 0 ? "spend" : "refund",
      reason: `Симбиоз ${Number(s.possession?.symbiosis) || 0} → ${next}` });
    foundry.utils.setProperty(changes, "system.experience.log", log);
  });
  // Венец Чувственности (Насильники III): потеря Ран — перебросы WS/A до конца следующего Хода.
  Hooks.on("preUpdateActor", (actor, changes) => {
    if (crownOfSensationOnWounds(actor, changes)) ui.notifications?.info(`${actor.name}: Венец Чувственности — перебросы WS и A до конца следующего Хода.`);
  });
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    const next = changes?.system?.wounds?.ablative ?? changes?.["system.wounds.ablative"];
    if (next === undefined || options?.lifeVirusSwap) return;
    const patch = lifeVirusLossPatch(actor.system, lifeVirusOf(actor), next, game.time?.worldTime);
    if (patch) foundry.utils.mergeObject(changes, foundry.utils.expandObject(patch));
  });
  Hooks.on("updateActor", async (actor, changes) => {
    if (!game.users.activeGM?.isSelf) return;
    if (!changes?.flags?.["warhammer-dbc"]?.wastelandRequest) return;
    await processWastelandRequest(actor);
  });
  // Такт времени мира (возврат QA 03.12). Время идёт само раз в 1–2 с, а обход
  // всех акторов дольше: у прежней очереди serialized(...) хвост рос без конца,
  // и вне боя сроки (контроль, Состояния) не снимались вовсе. Теперь:
  //  • coalesced — пока идёт такт, новые сливаются в ОДИН следующий (dt
  //    суммируется для Дестабилизации), по-прежнему без параллели (Sahara 13-5:
  //    «Срок вышел» Вампира приходил дважды);
  //  • сроки — первыми: контроль и Состояния снимаются, даже если дальше
  //    что-то медленное;
  //  • каждый шаг под stepRunner: ошибка или зависание одного шага (дольше 5 с)
  //    не держат остальные, медленный шаг (дольше 1 с) пишет в консоль своё имя;
  //    не дошедший шаг в следующем такте пропускается, а не запускается вторым;
  //  • ДВА независимых такта (возврат QA 03.12, п.24①): срочные сроки —
  //    контроль, Состояния, активации, зоны — свой короткий проход; длинный
  //    обход каждого актора (Латы, Инзорцизм, Дестабилизация…, в живом мире
  //    ~2 с на актора, 4–5 мин на такт) — свой. Иначе контроль «на 20 с»
  //    снимался только через 5 минут: его проверка ждала конца обхода.
  const worldTimeStep = stepRunner({ tag: "время мира: " });
  Hooks.on("updateWorldTime", coalesced(async () => {
    // Один активный ГМ: при двух ГМах в игре сроки снимались/карточки шли дважды.
    if (!game.users.activeGM?.isSelf) return;
    const now = game.time.worldTime, combat = game.combat;
    const { worldAndTokenActors } = await import("./migrations/unlinked-tokens.mjs");
    // Контроль чужого токена (wdbc-ux8a) — "worldTime"-длительность; несвязанные токены тоже.
    await worldTimeStep("контроль", async () => {
      for (const a of worldAndTokenActors()) await sweepExpiredControl(a, { worldTime: now, combat });
    });
    // Сроки Состояний в минутах/часах/сутках (wdbc-uqco): они привязаны к
    // worldTime, а не к Раунду, и вне боя Раундов не бывает вовсе — прокрутил
    // время в «Летоисчислении», Состояние снялось само.
    //
    // timeOnly обязателен (wdbc-tr02): без него сюда попадали и сроки в
    // РАУНДАХ. Вне боя ядро их остаток посчитать не может, но флаг
    // «истекло» на каждый тик времени поднимает — и «Оглушение на 2
    // раунда», выданное до объявления боя, снималось само в течение минуты,
    // ещё до первого удара. Раунды снимаются только на смену Хода
    // (condition-ticks.mjs, конец Хода).
    await worldTimeStep("сроки Состояний", async () => {
      for (const actor of worldAndTokenActors()) {
        const swept = await sweepConditionDurations(actor, { timeOnly: true });
        // Молча исчезнувшее Состояние ГМ считает багом, а не сроком — говорим.
        if (swept.expired.length) await postConditionCard(actor, swept.expired.map(conditionExpiryLine));
      }
    });
    // Срочные активации «на N минут» (Боевая форма Вампира: Cor.b×10 минут,
    // rules/item-activation.mjs::activationExpired) — срок вышел, форма снята.
    // Свой обход: несвязанные токены сцен тоже (worldAndTokenActors).
    await worldTimeStep("активации", async () => (await import("./apps/item-activation.mjs")).clearExpiredActivations(now));
    // Вирус Жизни Мейстера (595-r10): истёк или Культивация испортилась — обход пациентов сам.
    await worldTimeStep("Вирус Жизни", async () => (await import("./combat/maester.mjs")).lifeVirusClock(worldAndTokenActors(), now));
    // Unnatural за Жажду Вампира (595-r7): срок вышел — рейтинг снят.
    await worldTimeStep("Жажда Вампира", async () => (await import("./combat/vampire-thirst.mjs")).clearExpiredThirstUnnatural(worldAndTokenActors(), now));
    await worldTimeStep("зоны психосил", async () => (await import("./combat/psy-fields.mjs")).endTimedZones({ worldTime: now }));
  }));
  // Длинный такт: обход каждого актора. dt тактов, которые шаг актора пропустил
  // («busy»: прежний такт его ещё дорабатывает), копится и уходит в следующий
  // запуск, иначе срок Дестабилизации не сдвинулся бы на пропущенное время.
  const actorTimeStep = stepRunner({ tag: "время мира, обход: " });
  const carriedDt = new Map();
  // Не чаще раза в игровую минуту (Сергей 24.12 «да оба»): сроки здесь — минуты, часы, сутки, а обход
  // всех акторов на каждый сдвиг времени держал клиент ГМа. dt пропущенных сдвигов копится и уходит в обход.
  const minuteGate = sweepEveryMinute();
  Hooks.on("updateWorldTime", coalesced(async (worldTime, dt) => {
    if (!game.users.activeGM?.isSelf) return;
    const now = game.time.worldTime, combat = game.combat;
    const sweepDt = minuteGate(now, dt);
    if (sweepDt === null) return;
    // Мир и открытая сцена: обход дорогой (~2,4 с на актора, замер QA 24.12); сроки абсолютные (>=) — токен с другой карты догонит, когда карту откроют.
    for (const actor of actorsInPlay()) {
    // Без единого срока — мимо: ruleFlags() ниже дорогой (rules/time-sweep-gate.mjs, аудит 25.12).
    if (!needsTimeSweep(actor)) { carriedDt.delete(actor.uuid); continue; }
    const tickDt = sweepDt + (carriedDt.get(actor.uuid) ?? 0);
    carriedDt.delete(actor.uuid);
    const ran = await actorTimeStep(`актор «${actor.name}» ${actor.uuid}`, async () => {
      // Возможности — одним сбором на актора: каждый hasRuleFlag обходит все его
      // предметы заново, и такт раз в пару секунд занимал весь клиент ГМа.
      const flags = ruleFlags(actor);
      // Демонические Латы: сутки ношения — снова Владычество.
      await plateClock(actor, now);
      // Volunteer Actor/Доброволец Актёр (wdbc-ux8a): 16ч хирургического
      // извлечения мононити — тот же такт, что Cast Out of Death ниже.
      await checkMimicWireSurgery(actor, now);
      // Maggot Parasite/Опарыш-Паразит (wdbc-ux8a): 7ч смерти покинутого
      // живого хоста — тот же такт, что мононить/Cast Out of Death.
      await checkAbandonedHostDeath(actor, now);
      await clearExpiredTempGrants(actor, { worldTime: now, combat });
      await clearExpiredPsyTimed(actor, { worldTime: now, combat });
      // Инзорцизм (Sahara 586-w-b): призванный демон уходит в Варп через W.b суток.
      await processInsorcismExpiry(actor, now);
      // Монозависимый (Sahara 582): ломка выросла — карточка-развилка ГМу (держится / уходит / умирает).
      await (await import("./combat/monodevotant.mjs")).processMonodevotantWithdrawal(actor, now);
      // Око Вызова/Дар Кхорна (wdbc-1rno): не брошенный за минуту вызов —
      // 2d10+8 урона в Раны чемпиону. Тот же такт, что временные выдачи Черт
      // выше — оба живут по worldTime, а не по Раунду.
      await processEyeOfChallengeDeadline(actor, { worldTime: now, combat });
      // Пожиратель Варпа/Общая Мутация (wdbc-1rno): раз в календарный месяц
      // тест Cor+10 или 1 Порчи, если насыщений было меньше 4 — та же
      // worldTime-плоскость, что и temp-grant выше, просто месячный масштаб.
      if (flags.has(WARP_EATER_FLAG)) await processWarpEaterMonthCheck(actor, now);
      // Проклятье Земли (VI, М3В): месяцы вдали от Фенриса сверх 20 лет — карточка ГМу.
      await (await import("./combat/earth-curse.mjs")).processEarthCurse(actor, now, tickDt);
      // Вульфен (VI, М3В): раз в сутки — карточка ГМу, кого из Волков рядом заразить.
      await (await import("./combat/wulfen.mjs")).processWulfenContagion(actor, now);
      // Дестабилизация формы демона (wdbc-1rno, Рыцарь Бога): нужен именно
      // dt хука (не пересчитанный самим worldTime) — пока Хозяин верхом,
      // срок сдвигается на РОВНО прошедшее время, а не сбрасывается заново.
      // Слитые такты приносят сумму своих dt (coalesced выше), пропущенные — carriedDt.
      await processDestabilizeTick(actor, now, tickDt, combat ?? null);

      // «Укрепление Плотеметаллом» (wdbc-dnoj): +1 аблативная Рана и +1
      // Ablative-брони в час, до их максимума. Час это игровое время, а не
      // Раунд, и вне боя Раундов не бывает вовсе. План считает чистый модуль,
      // здесь только запись; null оттуда значит «часа ещё не прошло», и
      // никакого update на этого актора не будет.
      if (flags.has(FLESHMETAL_CAPABILITY)) {
        const lastAt = actor.getFlag("warhammer-dbc", FLESHMETAL_FLAG) ?? null;
        const plan = planFleshmetalRegen(actor.system, lastAt, now);
        if (plan) {
          if (Object.keys(plan.update).length) await actor.update(plan.update);
          await actor.setFlag("warhammer-dbc", FLESHMETAL_FLAG, plan.flagAt);
        }
      }

      // Cast Out of Death/Изгнанный из Смерти (Нургл, wdbc-1rno): дедлайн
      // ставится в момент Критического Эффекта (combat/damage.mjs), тикает
      // здесь — тот же такт, что у Укрепления Плотеметаллом выше, разница в
      // форме (одноразовый дедлайн, не трикл без потолка).
      if (flags.has(CAST_OUT_OF_DEATH_CAPABILITY)) {
        const deadline = actor.getFlag("warhammer-dbc", CAST_OUT_OF_DEATH_FLAG) ?? null;
        const plan = planCastOutOfDeathRegen(actor.system, deadline, now);
        if (plan) {
          if (Object.keys(plan.update).length) await actor.update(plan.update);
          await actor.unsetFlag("warhammer-dbc", CAST_OUT_OF_DEATH_FLAG);
        }
      }

      // Вор Памяти (Геносемя, 3-b530): краденые Навыки Омофагеи на I.b суток —
      // тем же тактом, что кража Пожирателя Знаний ниже.
      await sweepMemoryThief(actor, now);
      // Знание Когитора на 9 часов (Стадия Пакта 2) — та же запись и откат.
      await sweepMemoryThief(actor, now, { flag: COGITOR_KNOWLEDGE_FLAG, title: "Знание на 9 часов" });

      // Devourer of Knowledge/Пожиратель Знаний (Тзинч, wdbc-1rno): кража
      // Навыка на «1 день» — список активных краж лежит на НОСИТЕЛЕ (кто
      // украл), запись несёт UUID жертвы и исходные Ступени обеих сторон,
      // чтобы откатить их ровно к тому, что было. Перманентные кражи (9 дней
      // подряд) сюда не попадают вовсе — та кнопка сама чистит список и
      // больше не ставит дедлайн, см. packs-src Devourer_of_Knowledge.
      if (flags.has(DEVOURER_OF_KNOWLEDGE_CAPABILITY)) {
        const list = actor.getFlag("warhammer-dbc", DEVOURER_THEFTS_FLAG) ?? [];
        const expired = expiredTheftEntries(list, now);
        if (expired.length) {
          const bearerUpdate = {};
          for (const rec of expired) {
            const victim = await fromUuid(rec.victimUuid).catch(() => null);
            if (victim) await victim.update({ [`system.skills.${rec.skillKey}.rank`]: rec.victimPrevRank || "untrained" });
            bearerUpdate[`system.skills.${rec.skillKey}.rank`] = rec.bearerPrevRank || "untrained";
          }
          await actor.update(bearerUpdate);
          const expiredKeys = new Set(expired.map(r => r.key));
          await actor.setFlag("warhammer-dbc", DEVOURER_THEFTS_FLAG, list.filter(r => !expiredKeys.has(r.key)));
        }
      }
    });
    if (ran === "busy") carriedDt.set(actor.uuid, tickDt);
    }
  }, (prev, next) => [next[0], (Number(prev[1]) || 0) + (Number(next[1]) || 0)]));

  // Зоны «Остаётся» (Linger, module/regions/linger-zone.mjs) — И срок жизни
  // (X), И дрейф (Y) привязаны не к смене Раунда вообще, а именно к началу
  // Хода АКТОРА, породившего зону (см. заголовок linger-zone.mjs) —
  // поэтому своя отдельная пара Hooks.on, не переиспользует ни счётчики
  // Орд/Сус-ан выше (те резолвят по Раунду), ни _lastTurnCombatant
  // экономики действий ниже (тому «чей ход» нужен только для разницы
  // prev/next, здесь достаточно текущего combat.combatant).
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (combat.combatant) await processShooterTurnStart(combat.combatant);
    // «До начала следующего Хода» (Шумовой Редуктор и др., apps/item-activation.mjs).
    if (combat.combatant) await (await import("./apps/item-activation.mjs")).clearActivationsOnTurnStart(combat);
    // «Заворожён» Блистательных Одеяний — до начала следующего Хода носителя.
    const raimentCaster = combat.combatant?.actor?.uuid;
    if (raimentCaster) await (await import("./combat/resplendent-raiment.mjs")).clearRaimentMarks(raimentCaster);
  });

  // Перезарядка пустотных щитов (Книга Пустоты v4, гл. V; rules/ship-power.mjs): в начале СХ
  // корабля щиты поднимаются — до половины VS, если с прошлого СХ схлопнулись или были опущены.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    const ship = combat.combatant?.actor;
    if (ship?.type !== "ship") return;
    const s = ship.system;
    if (!s.voidShieldsDown && !s.shieldsHalf && !(Number(s.shieldsSpent) > 0)) return;
    const { shieldsTurnStart } = await import("./rules/ship-power.mjs");
    await ship.update(shieldsTurnStart(s));
  });

  // Педаль в Пол (combat/pedal-to-metal.mjs): истёкшая метка снимается в начале Хода, чтобы SPD машины пересчитался.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    const { expirePedalMarks } = await import("./combat/pedal-to-metal.mjs");
    await expirePedalMarks(combat);
  });

  // Гравитонные зоны (module/regions/graviton-zone.mjs, wdbc-wlwf) — тот же
  // триггер, что и у «Остаётся»: усыхание на 1м привязано к началу Хода
  // именно СТРЕЛКА, своя отдельная пара Hooks.on по тому же принципу.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (combat.combatant) await processGravitonShooterTurnStart(combat.combatant);
  });

  // Корона Красной Бронзы (regions/aura-ward.mjs, стр. 241): в начале Хода псайкера,
  // поддерживающего ауру, носители щита внутри бросают его заново.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    const caster = combat.combatant?.actor;
    const scene = combat.scene ?? canvas?.scene;
    if (!caster || !scene) return;
    // В общей очереди прогонов аур: параллельный прогон (смена зоны поля) иначе бросил бы щит дважды.
    const { enqueueAuraWardTurnStart } = await import("./regions/auras.mjs");
    await enqueueAuraWardTurnStart(scene, caster.uuid);
  });

  // Вихрь Рока (module/regions/vortex-zone.mjs, wdbc-ufns) — тот же триггер
  // «начало Хода», но привязан к ТЕКУЩЕМУ КОНТРОЛЁРУ (combatant.actor), а не
  // изначальному кастеру — контроль над Вихрем может переходить другому
  // псайкеру Реакцией.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (combat.combatant) await processVortexTurnStart(combat.combatant);
  });

  // Отложенные взрывы (Расплавление / Meltdown, combat/delayed-blast.mjs): срок записей актора убавляется
  // в начале ЕГО Хода — «через 1d5 Раундов (в начале Хода персонажа)»; дошедшие взрываются. Пишет
  // один активный ГМ: при двух ГМах онлайн заряд взрывался бы дважды.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    if (changed?.round === undefined && changed?.turn === undefined) return;
    if (combat.combatant) await processDelayedBlastsTurnStart(combat.combatant);
  });

  // ── Экономика действий (стр. 12): восполнить ОД/Реакции актору, чей Ход
  // начался, и применить конец Хода уходящего (потеря Реакции Агрессивной
  // Стойки) — module/combat/action-economy.mjs. Своя пара Hooks.on, а не
  // ветка в обработчике Орд/Сус-ан выше: тот резолвит только по смене
  // РАУНДА, экономика действий — по смене ХОДА (combatant) внутри раунда
  // тоже. combat.previous в разных версиях Foundry вёл себя по-разному
  // (wdbc, доступность combatantId «до» апдейта не гарантирована), поэтому
  // «кто ходил до этого» отслеживается своей мапой combat.id → combatantId,
  // а не встроенным геттером.
  // Колдовское Лезвие (стр. 74 Книги Аэльдари): выбор бонуса на весь
  // Encounter — спрашиваем ровно раз, в момент старта боя («Begin Combat»).
  Hooks.on("combatStart", async (combat, updateData) => {
    // Флаги «двигался» от расстановки токенов до боя (Скорость Сокола, Импульсное оружие) — снять первыми.
    if (game.user.isGM) await clearStaleMovedFlags(combat);
    // Быстрое Плетение (Талант Псайканы, пачка I1): «в начале боя сразу после бросков инициативы
    // получает 2 полудействия» — отдельный пул 2 ОД до первого Хода; сбрасывается началом Хода.
    // Первым в обработчике: ниже есть диалоги, и пул, выданный после них, обогнал бы начало
    // первого Хода (его сброс уже отработал бы, а метка осталась бы до второго Хода).
    if (game.user.isGM) await processFastWeavingCombatStart(combat, updateData);
    await processWitchsEdgeCombatStart(combat);
    // Last Actor/Последний Актёр (wdbc-1rno): «бросает трижды на
    // инициативу» — 2 доп. Combatant при старте боя, только GM пишет
    // разделяемое состояние боя (тот же принцип, что и у остальных
    // updateCombat/combatStart обработчиков выше).
    if (game.user.isGM) await processLastActorCombatStart(combat);
    // Руны Сигиллитов (wdbc-fsl9): «В начале боя персонаж стартует с бPR
    // рун» — установка пула, не прибавка. Пишет разделяемое состояние, значит
    // только ГМ, как и соседи по этому хуку. У актора без Черты «Магия
    // Сигиллитов» функция молча выходит.
    if (game.user.isGM) await processSigilliteRunesCombatStart(combat);
    // Пулы ресурсов архетипов (Очки Мести Ревенанта — «восстанавливаются в начале
    // каждого боя или сцены», rules/resource-pools.mjs): до максимума у бойцов.
    // isGM, а не activeGM: combatStart ядро зовёт только у того, кто нажал «Начать бой».
    if (game.user.isGM) await refillResourcePoolsOnCombatStart(combat);
    // Заготовленная Руна (wdbc-p2it): «в начале боя персонаж может выбрать
    // одну руну» — диалог выбора, тем же тактом и тем же GM-гейтом, что и
    // соседи по этому хуку (Колдовское Лезвие/Руны Сигиллитов выше).
    if (game.user.isGM) await processPreparedRuneCombatStart(combat);
    // Смена Позиции (Талант Скорости): карточка «кто может подвигаться на
    // Полудвижение сразу после Инициативы» — тем же GM-гейтом, что соседи.
    if (game.user.isGM) await postRepositionCard(combat);
    // Возвышенная Икона Тзинча (М2А): командир выбирает носителя варп-пламени — карточка с кнопкой.
    if (game.user.isGM) await (await import("./combat/exalted-icon.mjs")).offerTzeentchFlamePick(combat);
  });

  // Психический Рывок, брошенный вне боя, ждёт на акторе: хук combatStart звучит до обновления боя
  // (round ещё 0, ядро Foundry пометило бы срок эффекта от нулевого Раунда), поэтому ждущий результат
  // превращается в эффект первым обновлением боя в Раунд 1 — combat/psychic-sprint.mjs.
  Hooks.on("updateCombat", async (combat, changed, options) => {
    if (!game.users.activeGM?.isSelf || changed?.round !== 1 || !combat.started) return;
    if (options?.direction < 0) return;   // «Предыдущий Ход/Раунд» — не новый Ход/Раунд (аудит 25.12)
    await processPsychicSprintCombatStart(combat);
  });

  Hooks.on("createCombatant", async combatant => {
    const combat = combatant?.parent;
    if (!game.users.activeGM?.isSelf || !combat?.started || !(combat.round >= 1)) return;
    await convertPsychicSprintPending(combat, combatant, combat.round);
  });

  // После F5 ГМа карта пуста — первый конец Хода пропал бы (аудит 25.12): текущий боец и есть «прежний».
  Hooks.once("ready", () => {
    for (const c of game.combats ?? []) if (c.combatant) _lastTurnCombatant.set(c.id, c.combatant.id);
  });
  // Мастер удалил из трекера бойца, чей был Ход: ядро двигает Ход без updateCombat (только
  // combatTurnChange) — у следующего не начинался Ход. Отдаём системе тот же сигнал смены Хода.
  Hooks.on("combatTurnChange", (combat, previous, current) => {
    if (!game.users.activeGM?.isSelf || !previous?.combatantId) return;
    if (combat.combatants.has(previous.combatantId) || current?.combatantId === previous.combatantId) return;
    Hooks.callAll("updateCombat", combat, { turn: combat.turn }, { wdbcSynthetic: true, direction: 1 }, game.user.id);
  });

  Hooks.on("updateCombat", async (combat, changed, options) => {
    // Один активный ГМ: при двух ГМах онлайн начало Хода (вакуум, тест Ярости…) отрабатывало бы дважды.
    if (!game.users.activeGM?.isSelf) return;
    // «Предыдущий Ход/Раунд» (аудит 25.12) — откат, а не новый Ход: только запомнить, чей он теперь.
    if (options?.direction < 0) { if (combat.combatant) _lastTurnCombatant.set(combat.id, combat.combatant.id); return; }
    const step = stepRunner({ tag: "смена Хода: ", limitMs: 60_000 });
    if (changed?.round === undefined && changed?.turn === undefined) return;
    // Замер (QA лист 7: карточка «Начало Хода» приходила через 1,5–3 мин): этапы
    // обработчика у ГМа в консоль, если весь путь до карточки дольше 3 с.
    const turnLap = makeTurnLap();
    const nextCombatant = combat.combatant;
    const prevId = _lastTurnCombatant.get(combat.id) ?? combat.previous?.combatantId;
    // Сразу, а не в конце: сбой или новый переход Хода посреди обработчика не должен отдать
    // следующий «конец Хода» не тому бойцу.
    if (nextCombatant) _lastTurnCombatant.set(combat.id, nextCombatant.id);
    // Горящие укрытия (Пироман, combat/burning-cover.mjs): закончивший Ход в горящей
    // зоне загорается, вышедшие по сроку зоны гаснут — в этой точке, где известен «кто ходил».
    await step("processBurningCoverTurnChange", () => processBurningCoverTurnChange(combat, changed,
      (prevId && prevId !== nextCombatant?.id) ? (combat.combatants.get(prevId) ?? null) : null));
    turnLap("горящие укрытия");
    const prevTurnActor = (prevId && prevId !== nextCombatant?.id) ? (combat.combatants.get(prevId)?.actor ?? null) : null;
    // Быстрая Реакция (wdbc-1rno.3): снимок ДО сброса — resetActionEconomy
    // гасит conditions.surprised как часть своей работы, после вызова
    // проверять уже нечего (см. combat/rapid-reaction.mjs).
    const wasSurprised = !!nextCombatant?.actor?.system?.conditions?.surprised;
    // Свежий Ход: снять метки «до начала своего следующего Хода» и «раз в Ход», затем выдать ОД и Реакции.
    // Метки — ДО ОД: сделанное на новые ОД (Караул, Грозный Вопль) запоздалая очистка стёрла бы.
    const freshTurn = async actor => {
      await step("clearOverwatch", () => clearOverwatch(actor));
      await step("clearBlindsideUse", () => clearBlindsideUse(actor));
      await step("clearBladeJuggler", () => clearBladeJuggler(actor));
      await step("clearDreadWailWeaponBuff", () => clearDreadWailWeaponBuff(actor));
      await step("clearDragonKnight", () => clearDragonKnight(actor));
      await step("clearChapelShields", () => clearChapelShields(actor));
      await step("clearUnseenDetection", () => clearUnseenDetection(actor));
      await step("clearBeastmanShamanTempEffects", () => clearBeastmanShamanTempEffects(combat, actor));
      await step("clearBowToAudienceMark", () => clearBowToAudienceMark(actor));
      await step("resetActionEconomy", () => resetActionEconomy(actor));
      // Пачка «дуэлянты»: Клинки Судьбы, срок Провидца Войны (combat/duelists-hooks.mjs) — после сброса:
      // гасит вплетённые силы, а поддержание за этот Ход сброс уже посчитал.
      await step("duelistsTurnStart", () => duelistsTurnStart(actor));
    };
    // ОД — сразу, а не после трёх десятков шагов «конец Хода прежнего»: те ждут базу и окна, и игрок секундами
    // (замер QA 07.12: до 6 с) ходил со вчерашним нулём ОД. По-старому, после них, — когда это меняет итог:
    // тот же актор (Последний Актёр: сперва конец его Хода) и Состояние со сроком: Оглушение «до конца Хода
    // прежнего» снимается как раз этими шагами, ранний сброс дал бы 0 ОД на весь Ход.
    const freshEarly = !!nextCombatant?.actor && nextCombatant.actor !== prevTurnActor
      && !conditionDurationEffects(nextCombatant.actor).length;
    if (freshEarly) {
      await freshTurn(nextCombatant.actor);
      turnLap("сброс ОД");
    }
    if (prevId && prevId !== nextCombatant?.id) {
      const prevCombatant = combat.combatants.get(prevId);
      const prevActor = prevCombatant?.actor;
      if (prevActor) {
        await step("applyTurnEndStanceEffects", () => applyTurnEndStanceEffects(prevActor));
        // Aim Focus/Фокус на Прицеле (wdbc-1rno.5): «до конца его следующего
        // Хода» — тот же такт, что Стойка выше.
        await step("applyAimFocusTurnEnd", () => applyAimFocusTurnEnd(prevActor));
        // Взрывное Действие Сплайса (wdbc-tkeh1): расплата за бонусное полудействие.
        await step("applyExplosiveActionTurnEnd", () => applyExplosiveActionTurnEnd(prevActor));
        // Спринт (Талант Скорости): второй Ход подряд дальнего Бега — +1 Усталости.
        await step("applySprintTurnEnd", () => applySprintTurnEnd(prevActor));
        // Конец Хода Подавленного (стр. 33) — предложить тест на преодоление.
        if (prevActor.system.conditions?.pinned) await step("postSuppressionRecoveryPrompt", () => postSuppressionRecoveryPrompt(prevActor));
        // «Укрепление Морали» (глава «Командование»): сбросить Шок можно и в
        // конце Хода, не только в начале.
        // Конец Хода ещё и закрывает «первый Ход Шока» (стр. 53) — поэтому
        // зовётся всегда, а кнопку даёт только при Укреплении Морали.
        if (prevActor.system.conditions?.shocked) {
          await step("postShockRecoveryPrompt", () => postShockRecoveryPrompt(prevActor, { at: "end", prompt: commandMoraleOn(prevActor) }));
        }
        // Финт (стр. 31, wdbc-x1nz.2.65): «до конца ЕГО Хода» — снимается
        // здесь, на конце Хода атаковавшего, не цели.
        await step("clearFeintAtTurnEnd", () => clearFeintAtTurnEnd(prevActor));
        // Сабля (wdbc-f6j9y): несовершённая вторая атака Верховой Атаки
        // сгорает с концом Хода всадника.
        await step("clearSabreSecondAttackAtTurnEnd", () => clearSabreSecondAttackAtTurnEnd(prevActor));
        // Обе руки: несделанная атака второй рукой сгорает с концом Хода (combat/off-hand-attack.mjs).
        await step("clearOffHandAttackAtTurnEnd", () => clearOffHandAttackAtTurnEnd(prevActor));
        // Кровотечение/Горение (wdbc-j3yf) — книга бьёт ими «в конце своего
        // Хода», не в начале следующего.
        await step("processConditionTurnEnd", () => processConditionTurnEnd(prevActor));
        // Клеть бьёт связанных, пришпиленный Пронзанием пробует освободиться.
        await psyTailsTurnEnd(prevActor).catch(e => console.error("warhammer-dbc | психосилы, конец Хода:", e));
        // Варп-Нестабильность демона: тест W+0 в конце Хода, если получал урон и сам не наносил.
        await step("warpInstabilityTurnEnd", () => warpInstabilityTurnEnd(prevActor));
        // Сроки в Раундах, наложенные в ЭТОТ Ход, кончаются в его конце — у
        // кого бы они ни висели (книга, «Длительность Эффектов», wdbc-x1nz.2.84).
        await step("sweepApplierTurnEnd", () => sweepApplierTurnEnd(combat, prevId));
        // Штрафы Критических Эффектов в Раундах — тот же отсчёт по Ходу наложившего (core-14).
        await step("critPenaltyApplierSweep", async () => (await import("./combat/crit-penalties.mjs")).critPenaltyApplierSweep(combat, prevId));
        // Snapshot/Выстрел Навскидку (wdbc-1rno): +1 ОД в конце Хода, если
        // не подвигался больше Полудвижения — тот же такт, читает
        // movement-actions.mjs::moveDegreeThisTurn (сбрасывается позже, на
        // СЛЕДУЮЩЕМ Ходу этого же actor, resetActionEconomy).
        // Хворь Слабости (core-11) — ДО Выстрела навскидку: тот возвращает 1 ОД,
        // и потративший все ОД иначе ускользал бы от урона в Ловкость (ревью).
        await step("diseaseTurnEnd", async () => (await import("./combat/disease-course.mjs")).diseaseTurnEnd(prevActor));
        await step("processSnapshotTurnEnd", () => processSnapshotTurnEnd(prevActor));
        // Just the Light/Лишь Свет (wdbc-1rno): щит-дефлектор до начала
        // следующего Хода, если весь этот Ход ушёл на движение.
        await step("processJustTheLightTurnEnd", () => processJustTheLightTurnEnd(prevActor));
        // Щит Праздности/Дар Нургла и Кровопомазанник/Дар Кхорна (wdbc-1rno):
        // не перегружающийся щит-дефлектор до начала следующего своего Хода —
        // тот же такт, что и Лишь Свет выше. Кровопомазаннику нужен токен
        // (геометрия рукопашного контакта, combat/free-attack.mjs), Щиту
        // Праздности — нет, поэтому передаётся всегда, вторым необязательным.
        await step("processTurnStateShieldsTurnEnd", () => processTurnStateShieldsTurnEnd(prevActor, prevCombatant.token));
        // Адская Живучесть (Талант Стойкости): бонус «до конца своего следующего
        // Хода» — счётчик концов Хода носителя убывает, на нуле эффект снимается.
        await step("hellishResilienceTurnEnd", () => hellishResilienceTurnEnd(prevActor));
        // Превозмогание (Дредноут): счётчик ударов и Здравомыслие на конец Хода.
        await step("enduranceTurnEnd", async () => (await import("./combat/endurance.mjs")).enduranceTurnEnd(prevActor));
        // Когитор: неистраченное полудействие Ускорения мысли (Стадия 5).
        if (prevActor.flags?.["warhammer-dbc"]?.cogitorAccel) await step("cogitorTurnEnd", async () => (await import("./combat/cogitor.mjs")).cogitorTurnEnd(prevActor, combat));
        // Фанатичные Толпы (Иерофант): отложенный урон в Магнитуду — в конце Хода Орды.
        await step("applyDeferredMagnitude", async () => (await import("./combat/zealous-masses.mjs")).applyDeferredMagnitude(prevActor));
        // Темпормортис (core стр. 256): замедление атакующего — «до конца следующего Хода» держащего.
        await step("tempormortisTurnEnd", async () => (await import("./combat/tempormortis.mjs")).tempormortisTurnEnd(prevActor));
        // Боль Это Наслаждение (Талант Шумового Десантника): бонус «до конца своего следующего Хода».
        await step("painIsPleasureTurnEnd", () => painIsPleasureTurnEnd(prevActor));
        // Критический Накопитель (мод И-11): отложенный Перегрев не разрядился за 2 Раунда — взрыв в конце Хода.
        await step("heatsinkTurnEnd", async () => (await import("./combat/plasma-heatsink.mjs")).heatsinkTurnEnd(prevActor, combat));
        // Кровавое Подношение (Берсерк Кхорна): счётчик Ходов без попаданий убывает.
        await step("khorneTurnEnd", () => khorneTurnEnd(prevActor));
        // Неумирающий (core-12-m п.9): Раны подняты до −7 — приходит в себя, срок вышел — смерть.
        await step("checkUndying", async () => (await import("./combat/undying.mjs")).checkUndying(prevActor, { tick: true }));
        // Временные штрафы крита (core-14): счётчик Ходов −1.
        await step("critPenaltyTurnEnd", async () => (await import("./combat/crit-penalties.mjs")).critPenaltyTurnEnd(prevActor));
        // Кровавый Щит (Кузнец Крови, core-13 п.5): Ход без убийства — тест W.
        await step("bloodShieldTurnEnd", async () => (await import("./apps/blood-shield.mjs")).bloodShieldTurnEnd(prevActor, combat));
        // Последний Рывок (Талант Стойкости): отложенные Критические Эффекты — напоминанием
        // в конце Хода носителя.
        await step("finalPushTurnEnd", () => finalPushTurnEnd(prevActor));
        // Пачка «дуэлянты»: Кровавое Представление (combat/duelists-hooks.mjs).
        await step("duelistsTurnEnd", () => duelistsTurnEnd(prevActor, combat));
      }
    }
    turnLap("конец Хода прежнего");
    if (nextCombatant?.actor) {
      if (!freshEarly) await freshTurn(nextCombatant.actor);
      // Крит «только одно Полудействие» и запрет Бега/Натиска на этот Ход (core-14 п.4, п.6).
      await step("critTurnStart", async () => (await import("./combat/crit-penalties.mjs")).critTurnStart(nextCombatant.actor));
      // Болезни в начале Хода (Ходячая Оспа — урон; Вирус Облитератора — оружие прирастает).
      await step("diseaseTurnStart", async () => (await import("./combat/disease-course.mjs")).diseaseTurnStart(nextCombatant.actor));
      // Взор Богов (Талант Стойкости): окно «от начала своего Хода до начала
      // следующего» начинается заново — счёт потерянных Ран обнуляется.
      await step("resetEyeOfTheGodsWindow", () => resetEyeOfTheGodsWindow(nextCombatant.actor));
      // Короткая/Детальная Команда отдающего гаснут «до начала следующего
      // Хода Командира»; Брифинг — на новом Раунде (combat/command-state.mjs).
      await step("expireCommandsAtTurnStart", () => expireCommandsAtTurnStart(combat));
      // «Укрепление Морали»: Подавление сбрасывается и в начале Хода.
      if (nextCombatant.actor.system?.conditions?.pinned && commandMoraleOn(nextCombatant.actor))
        await step("postSuppressionRecoveryPrompt", () => postSuppressionRecoveryPrompt(nextCombatant.actor));
      // Карточка «сколько у меня ОД/Реакций» (wdbc-qjnk) — сразу после сброса,
      // пока значения свежие; сама решает, нести ли этому типу актора экономику.
      turnLap("начало Хода");
      await step("postTurnStartCard", () => postTurnStartCard(nextCombatant.actor));
      turnLap("карточка", { report: true, who: nextCombatant.actor.name });
      if (shouldOfferRapidReaction(nextCombatant.actor, wasSurprised))
        await step("postRapidReactionPrompt", () => postRapidReactionPrompt(nextCombatant.actor));
      await step("processPrismaTurnStart", () => processPrismaTurnStart(nextCombatant.actor));
      // Перезарядка (wdbc-ai0o): «нельзя стрелять в следующий Ход» — тот же
      // такт начала Хода носителя, что и заряд Призмы выше.
      await step("processRechargeTurnStart", () => processRechargeTurnStart(nextCombatant.actor));
      // Щит по состоянию Хода (combat/turn-state-shield.mjs) живёт ровно
      // «до начала своего следующего Хода» — снимается тем же тактом.
      await step("clearTurnStateShields", () => clearTurnStateShields(nextCombatant.actor));
      // Логис-Данные (core стр. 386, решение Сергея 01.12): в начале Хода жреца +1 ЛД видимым врагам.
      await logisTurnStart(nextCombatant.actor, nextCombatant.token, combat).catch(e => console.error("warhammer-dbc | Логис-Данные:", e));
      // Стервятник/Дар Нургла (wdbc-1rno): временное Очко Бесчестия за три
      // умирающих/трупа в 7 м — начисляется и сгорает тем же тактом, поэтому
      // нужен токен носителя, а не только актор.
      await step("processVultureTurnStart", () => processVultureTurnStart(nextCombatant.actor, nextCombatant.token));
      // Облучённый/Дар Нургла (wdbc-1rno): попадание Рад(1d10) от каждого
      // носителя Дара в 3 м — книга бьёт им «в начале своего Хода» жертвы,
      // тот же такт и та же геометрия, что у Стервятника выше.
      await step("processIrradiatedTurnStart", () => processIrradiatedTurnStart(nextCombatant.actor, nextCombatant.token));
      // Заразные Миазмы Чумного Десантника: «в начале его Хода» — урон всем не посвящённым Нурглу в 7 м,
      // по окончании — заражение (combat/plague-marine.mjs).
      await step("processMiasmaTurnStart", () => processMiasmaTurnStart(nextCombatant.actor, nextCombatant.token, combat));
      // Колдун Рубрики: Ступор поднятых Големов снимается в начале Хода колдуна; Регенерация (X) — тест T+0 / Эхо.
      await step("clearRebornStupor", () => clearRebornStupor(nextCombatant.actor));
      await step("regenerationTurnStart", () => regenerationTurnStart(nextCombatant.actor));
      // «Хвосты» психосил: Мыслеплеть, Корона, Бездна, Глаз Шторма, Клеть.
      await step("sweepVampireSustain", () => sweepVampireSustain(nextCombatant.actor, { turn: true }));
      await psyTailsTurnStart(nextCombatant, combat).catch(e => console.error("warhammer-dbc | психосилы, начало Хода:", e));
      // Пожиратель Пламени: после Раунда пожирания — «Выпущенное пламя»; выпущенное — убрать.
      await import("./combat/flame-eater.mjs").then(m => m.flameEaterTurnStart(nextCombatant.actor))
        .catch(e => console.error("warhammer-dbc | Пожиратель Пламени, начало Хода:", e));
      // Повелитель Червей: пока Рой под контролем — полудействие или 1d5 R за Ход (combat/worm-master.mjs).
      await step("wormUpkeepTurnStart", () => wormUpkeepTurnStart(nextCombatant.actor));
      await step("runDownTurnStart", () => runDownTurnStart(nextCombatant.actor));
      // Пожиратель Времени/Devourer of Time (Тзинч, wdbc-1rno): «застигнутые
      // Врасплох теряют полудействие в [обладателя дара] второй Ход» — такт
      // начала именно доп. Хода находки. Жертвы свой Ход к этому моменту
      // уже отыграли, поэтому это ДОЛГ на их следующий Ход, а не списание
      // сейчас (wdbc-xzfp, combat/devourer-of-time.mjs).
      if (isDevourerOfTimeExtraTurn(nextCombatant)) {
        await step("processDevourerOfTimeExtraTurn", () => processDevourerOfTimeExtraTurn(combat, nextCombatant));
      }
      // Боевой Клич (combat/timed-effects.mjs): рейтинг Страха +1 «до начала
      // следующего Хода» — страховка к отметке истечения ядра.
      await step("sweepTimedEffects", () => sweepTimedEffects(nextCombatant.actor, combat));
      // Декремент счётчиков длительности (Оглушение/Ослепление/Удушье,
      // wdbc-j3yf) — «в начале своего Хода», отдельно от Кровотечения/
      // Горения выше (у тех книга явно говорит «в конце»).
      await step("processConditionTurnStart", () => processConditionTurnStart(nextCombatant.actor));
      // Пробуждение за Очко Бесчестия (core-10 п.4): в начале следующего своего Хода — в сознании.
      { const { processAwakenTurnStart } = await import("./combat/infamy-speed-awaken.mjs");
        await step("processAwakenTurnStart", () => processAwakenTurnStart(nextCombatant.actor, combat)); }
      // Ярость (Frenzy): тест W+0 на сохранение поддержания психосил и напоминание «двигаться к
      // ближайшему видимому противнику» (combat/rage-behavior.mjs); после resetActionEconomy —
      // метка «попытка выхода была» уже снята.
      await step("processRageTurnStart", () => processRageTurnStart(nextCombatant.actor, nextCombatant.token));
      // Вакуум (стр. 483): начало Хода на сцене «без воздуха» без пустотной
      // брони — тест T+0 (Voidfarer T+10), провал — непоглощаемый урон; открытые
      // глаза — Blinding(0). Молча ничего не делает вне вакуумной сцены.
      await step("processVacuumTurnStart", () => processVacuumTurnStart(nextCombatant.actor, nextCombatant.token));
      // Падший Штандарт (core стр. 243): под штандартом — тест Т в начале Хода (нурглит снимает Усталость, прочие её получают).
      { const { processFallenBannerTurnStart } = await import("./combat/fallen-banner.mjs");
        await processFallenBannerTurnStart(nextCombatant.actor).catch(e => console.error("warhammer-dbc | Падший Штандарт:", e)); }
      // Возвышенная Икона Нургла (core стр. 262): тест T+0 — +1 Рана до ½ максимума.
      await nurgleIconTurnStart(nextCombatant.actor).catch(e => console.error("warhammer-dbc | Возвышенная Икона:", e));
      // Регенерация Аблативных Ран (wdbc-smy7) — «1 за Ход», тем же тактом.
      await step("processAblativeWoundsTurnStart", () => processAblativeWoundsTurnStart(nextCombatant.actor));
      // Ревенант Стадии 3: «столкнувшись с Заклятым Врагом, автоматически входит в Грозную Форму».
      if (nextCombatant.actor?.flags?.["warhammer-dbc"]?.swornEnemies?.length) {
        await step("autoDreadForm", async () => (await import("./combat/revenant-pact.mjs")).autoDreadForm(nextCombatant.actor, combat));
      }
      // Когитор в Пустоте Парии — Оглушён (Haywire 6).
      if (cogitorStunnedByVoid(nextCombatant.actor)) await step("cogitorTurnStart", async () => (await import("./combat/cogitor.mjs")).cogitorTurnStart(nextCombatant.actor));
      // Вирус Жизни (Мейстер): Сверхукрепление без Прожектора спадает на 3.
      if (lifeVirusOf(nextCombatant.actor)) await step("lifeVirusTurnStart", async () => (await import("./combat/maester.mjs")).lifeVirusTurnStart(nextCombatant.actor, combat));
      // Руны Сигиллитов (wdbc-fsl9) — «в начале своего хода псайкер получает
      // бPR рун» плюс разовый за бой бонус Таланта «Вычислитель Рун», тем же
      // тактом, что и регенерация Аблативных Ран выше.
      await step("processSigilliteRunesTurnStart", () => processSigilliteRunesTurnStart(nextCombatant.actor));
      // Техножрец (core-7 п.3, стр. 367–368): «в начале каждого своего Хода он
      // восстанавливает ½ I.b ⚙», затем платит Процессы (⚙; ⚡ — с Компенсатором
      // и Усталостью). То же, что кнопка «↻»; метка processCostPaidThisTurn уже
      // снята resetActionEconomy выше, а после списания не даст «↻» взять второй раз.
      await step("cognitionRest", async () => (await import("./sheets/tabs/tech.mjs")).cognitionRest(nextCombatant.actor, { auto: true }));
      // Эликсир Старца Альбуса: бонус к I слабеет каждый Ход (core стр. 380).
      await step("albusElixirTurnStart", async () => (await import("./combat/tech-miracle-fx.mjs")).albusElixirTurnStart(nextCombatant.actor));
      // Щит Цепей (Дикий Псайкер): регенерация тPR/бPR и метки Талантов «до следующего Хода».
      await step("processWildPsykerTurnStart", () => processWildPsykerTurnStart(nextCombatant.actor));
      // Тёмные Искусства (Чернокнижник): счётчик «как обычный псайкер» Мага-Каннибала / Последнего Эха.
      await step("processWarlockTurnStart", () => processWarlockTurnStart(nextCombatant.actor));
      // Инзорцист: ритуал Запечатывания и Мимолётная Одержимость — счёт Ходов.
      await step("processInsorcistTurnStart", () => processInsorcistTurnStart(nextCombatant.actor));
      // Медуза: ОД от Эмоционального Взрыва и Экстремальных Ощущений.
      await step("processMedusaTurnStart", () => processMedusaTurnStart(nextCombatant.actor));
      // Reformation Song/Песня Изменений (wdbc-vwfk): Снаряжение, «не
      // работает на раунд» от Разрушения — снимается в начале следующего
      // Хода владельца, тем же тактом, что и Грозный Вопль выше.
      await step("clearExpiredGearMalfunction", () => clearExpiredGearMalfunction(nextCombatant.actor));
      // Астральный Конвертер, Совершенная Катушка, Вэнефактор, вассалы Короны (combat/mech1-hooks.mjs).
      await step("processMech1TurnStart", () => processMech1TurnStart(nextCombatant.actor));
    }
  });

  // ── Таймер периодического теста перевеса выключенной силовой брони ──────
  // (combat/armor-mods.mjs, стр. 233) — тир перевеса производный, «было/стало»
  // хуку update* не видно, поэтому синхронизация идёт по текущему состоянию
  // на каждое релевантное изменение: вес брони меняется через её собственный
  // updateItem (active/equipped), Ношение/Подъём/Толкание — через updateActor
  // (характеристики, снаряжение).
  Hooks.on("updateActor", async actor => {
    // Поднятый Мейстером: Беспомощность снимается, когда Раны поднялись до −7.
    if (actor.flags?.["warhammer-dbc"]?.maesterRevived && game.users.activeGM?.isSelf) await (await import("./combat/maester.mjs")).revivedSweep(actor);
    await syncDisabledArmourOverloadTimer(actor);
    await syncInventoryOverloadTimer(actor);
  });

  // Слияние с Паразитом (wdbc-bjy1.14): хост берёт числа паразита в своём
  // prepareDerivedData — любое изменение паразита (сам актор, его предметы и
  // эффекты) пересчитывает хостов. На каждом клиенте: пересчёт локальный.
  Hooks.on("updateActor", actor => { refreshParasiteHosts(actor); });

  // Ярость кончилась любым путём (тумблер листа, HUD токена, кнопка выхода) — метки «провалил выход» и
  // «Ходы после боя» гаснут, а повторный вход в этом бою закрывается (module/combat/frenzy.mjs, wdbc-sh3qt).
  // Пишет тот, кто снял Ярость: у него есть права на актора (module/combat/rage-behavior.mjs).
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user?.id !== userId || changes?.system?.inRage !== false) return;
    await markFrenzyExited(actor);
    const patch = clearRageStatePatch(actor);
    if (Object.keys(patch).length) await actor.update(patch);
  });
  for (const hook of ["createItem", "updateItem", "deleteItem", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(hook, doc => {
      const owner = doc?.parent?.documentName === "Actor" ? doc.parent
        : doc?.parent?.parent?.documentName === "Actor" ? doc.parent.parent : null;
      if (owner) refreshParasiteHosts(owner);
    });
  }

  // ── Таймер периодического теста Перевеса инвентаря (стр. 27) ────────────
  // (combat/encumbrance.mjs) — в отличие от Перевеса ВЫКЛЮЧЕННОЙ силовой
  // брони выше (тот зависит только от веса самой брони и характеристик,
  // покрытых updateActor/её собственным updateItem), общий Перевес зависит
  // от суммарного веса ВСЕХ предметов актора (rules/character.mjs, «Вес») —
  // добавить/снять/переложить любой стоуемый предмет или броню меняет его
  // так же, как правка характеристики. STOWABLE_TYPES — тот же список, что
  // constants/rig.mjs держит для самой Разгрузки; armor — отдельно, он не
  // «стоуится», но его вес и influences итог наравне с прочим (кроме
  // включённой силовой/aspect/weightless — те несут вес сами, character.mjs).
  Hooks.on("createItem", async item => {
    if (item.actor && (STOWABLE_TYPES.includes(item.type) || item.type === "armor")) {
      await syncInventoryOverloadTimer(item.actor);
    }
  });
  Hooks.on("deleteItem", async item => {
    if (item.actor && (STOWABLE_TYPES.includes(item.type) || item.type === "armor")) {
      await syncInventoryOverloadTimer(item.actor);
    }
  });
  Hooks.on("updateItem", async item => {
    if (item.actor && (STOWABLE_TYPES.includes(item.type) || item.type === "armor")) {
      await syncInventoryOverloadTimer(item.actor);
    }
  });

  // Броня надета/снята, бионика поставлена/извлечена — пересобрать эффекты записей
  // с условием по снаряжению (Доктрина Лорентика). Только у того, кто правил.
  const gearGated = async (item, userId) => {
    if (userId !== game.user?.id || !item.actor || (item.type !== "armor" && item.type !== "implant")) return;
    const { syncGearGatedEffects } = await import("./apps/mechanics.mjs");
    await syncGearGatedEffects(item.actor);
  };
  Hooks.on("createItem", (item, options, userId) => gearGated(item, userId));
  Hooks.on("updateItem", (item, changes, options, userId) => gearGated(item, userId));
  Hooks.on("deleteItem", (item, options, userId) => gearGated(item, userId));

  // Мутация Loss of Limb/Потеря Конечности (wdbc-1rno.6.1): выпавшая строка
  // субмутации ставит потерю на своей стороне, смена строки/удаление мутации
  // возвращают часть тела. Только у того, кто правил, — иначе каждый клиент
  // повторил бы запись.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId === game.user?.id && isLossOfLimbMutation(item)) await syncLossOfLimbMutation(item);
  });
  // Искусный (Adroit, Ренегат): выбор Характеристики при получении Черты —
  // только у того, кто Черту положил (module/apps/adroit.mjs).
  Hooks.on("createItem", (item, options, userId) => onAdroitTraitCreated(item, userId));
  // За Гранью Человека: перетащенный или выданный Талант спрашивает Характеристику.
  Hooks.on("createItem", (item, options, userId) => onBeyondHumanCreated(item, userId));
  // Посвящение: божественный Трейт демонов ставит Миньону Покровителя, если тот
  // ещё не выбран (rules/minion-patron.mjs). Только у того, кто Трейт положил.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user?.id) return;
    const patch = minionPatronUpdate(item.actor, item);
    if (patch) await item.actor.update(patch);
  });
  // Стадия Пакта куплена — нижний предел Тяжести расстройства Пакта растёт на 1
  // за Стадию (Когитор, Мейстер, Ревенант; rules/pact-disorder.mjs). Только у
  // того, кто Талант положил.
  Hooks.on("createItem", async (item, options, userId) => {
    if (userId !== game.user?.id || !item.actor || !pactStageOf(item)) return;
    for (const { item: d, floor } of pactFloorUpdates(item.actor)) await d.update({ "system.severityMin": floor });
  });
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (userId === game.user?.id && changes?.system?.submutation && isLossOfLimbMutation(item)) await syncLossOfLimbMutation(item);
  });
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId === game.user?.id && isLossOfLimbMutation(item)) await syncLossOfLimbMutation(item, { removed: true });
  });

  // ── Пересчёт цены Продвижения при смене Покровителя/стереотипа/режима ───
  // Склонности уже пересчитывались сами (setAptitudes зовёт recalc напрямую
  // из своего же обработчика на «Развитии»); patronGod/patronStereotype/
  // pricingModeOverride правятся простыми полями формы в разных местах листа
  // (ЗАПИСИ, «Настройки листа»), поэтому единая точка — хук на updateActor,
  // а не обработчик на каждом месте. userId-гвард — иначе каждый подключённый
  // клиент запустил бы свой пересчёт и свою запись поверх других (см.
  // doombc-foundry-v13-gotchas, «Multi-client hook duplication»).
  // Борьба (стр. 12, wdbc-x1nz.2.74): Атакующий «автоматически выпускает, когда
  // он Оглушен, в Ступоре, или Беспомощен». Тот же userId-гвард: снимает
  // Захват только клиент, поставивший Состояние. Повод — grappleReleaseTriggered:
  // там же Без сознания, чья Беспомощность производная и в changes не приходит
  // (wdbc-x1nz.2.88 п.3).
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId) return;
    if (!grappleReleaseTriggered(changes)) return;
    await maybeAutoReleaseGrapple(actor);
  });
  // Психический Хор (стр. 291): потеря сознания рвёт связь — combat/psychic-choir.mjs (только активный ГМ).
  Hooks.on("updateActor", async (actor, changes) => {
    if (!changes?.system?.conditions) return;
    const { checkChoirsOf } = await import("./combat/psychic-choir.mjs");
    await checkChoirsOf(actor);
  });
  // Темпормортис: замедление обрывается сразу — контакт, часы убраны, поле Haywire (combat/tempormortis.mjs).
  Hooks.on("updateToken", async (tokenDoc, changes) => {
    if (changes?.x === undefined && changes?.y === undefined) return;
    await (await import("./combat/tempormortis.mjs")).tempormortisBreakSweep(tokenDoc, changes);
  });
  Hooks.on("updateItem", async item => {
    if (!item?.flags?.["warhammer-dbc"]?.tempormortis) return;
    await (await import("./combat/tempormortis.mjs")).tempormortisBreakSweep();
  });
  Hooks.on("updateActor", async (actor, changes) => {
    if (!("haywireField" in (changes?.flags?.["warhammer-dbc"] ?? {}))) return;
    await (await import("./combat/tempormortis.mjs")).tempormortisBreakSweep();
  });
  Hooks.on("updateToken", async (tokenDoc, changes) => {
    if (changes?.x === undefined && changes?.y === undefined) return;
    const { checkChoirsOf } = await import("./combat/psychic-choir.mjs");
    await checkChoirsOf(tokenDoc.actor);
  });
  // Купола одной природы в одном пространстве — Борьба или верхом (стр. 240, 3-core-0139):
  // взаимная перегрузка. Пишет активный ГМ — щиты могут быть чужими.
  Hooks.on("updateActor", async (actor, changes) => {
    if (!game.users.activeGM?.isSelf) return;
    const partnerUuid = changes?.flags?.["warhammer-dbc"]?.grapplePartnerUuid;
    const mountUuid = changes?.system?.mount?.uuid;
    const otherUuid = partnerUuid || mountUuid;
    if (!otherUuid) return;
    const doc = fromUuidSync(otherUuid);
    const other = doc?.actor ?? doc ?? null;
    const { sharedDomeOverloads } = await import("./rules/shared-domes.mjs");
    const hit = sharedDomeOverloads(actor, other);
    if (!hit.length) return;
    for (const { item } of hit) await item.update({ "system.status": "overloaded", "system.equipped": false, "system.currentRating": 0 });
    await ChatMessage.create({ speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-header">Взаимная перегрузка куполов</div><div class="roll-threshold">${hit.map(h => `${esc(h.item.name)} (${esc(h.actor.name)})`).join(", ")} — купола одной природы в одном пространстве (${partnerUuid ? "Борьба" : "верхом"}).</div></div>` });
  });
  // Уснул или потерял сознание — поддержание психосил прерывается (кроме силы Сна Разума).
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId) return;
    const { sleepDropTriggered, dropSustainOnSleep } = await import("./combat/psychic-sustain.mjs");
    if (sleepDropTriggered(changes)) await dropSustainOnSleep(actor);
    // Книга стр. 289 (core-5 п.7г): Медитация — развеивается при Оглушении; тPR < 0 — всё.
    const { stunDropTriggered, dropMeditationOnStun, dropSustainOnOverstretch } = await import("./combat/psychic-sustain.mjs");
    const { hasRuleFlag } = await import("./rules/flags.mjs");
    if (stunDropTriggered(changes, { actor, twins: hasRuleFlag(actor, "runicWeave.twins") })) await dropMeditationOnStun(actor);
    await dropSustainOnOverstretch(actor);
    // Тёмные Искусства (Чернокнижник): Оглушение развеивает всё поддерживаемое.
    if (changes?.system?.conditions?.stunned === true && hasDarkArts(actor))
      await (await import("./combat/psychic-sustain.mjs")).dispelAllSustained(actor);
    // Плеть Подчинения (пачка Ж): Оглушение или потеря сознания колдуна отпускает жертву.
    if (changes?.system?.conditions?.stunned === true || sleepDropTriggered(changes) || changes?.flags?.["warhammer-dbc"]?.deceased === true)
      await (await import("./combat/psychic-sustain.mjs")).dropLashOnIncapacity(actor);
  });
  // Поддержание: цель или псайкер сдвинулись — цель вне дальности поддержания → сила
  // снимается (книга стр. 289, core-5 п.7б). Пишет только активный ГМ: предметы чужие.
  Hooks.on("updateToken", async (tokenDoc, changes) => {
    if (!game.users.activeGM?.isSelf) return;
    if (!("x" in changes) && !("y" in changes)) return;
    const moved = tokenDoc?.actor;
    if (!moved) return;
    const { dropSustainOutOfRange } = await import("./combat/psychic-sustain.mjs");
    // По ДОКУМЕНТАМ токенов: у них уже конечные координаты, а токен холста ещё едет
    // анимацией — первый дальний прыжок цели не снимал поддержание (QA core-6 6d).
    const { tokenDocEdgeDistance } = await import("./rules/token-distance.mjs");
    // Живая проверка QA 28.11: в хуке документ движущегося токена ещё несёт старые
    // (или промежуточные) x/y — конечные лежат в changes, их и подставляем.
    const at = d => (d?.id === tokenDoc.id
      ? { x: changes.x ?? d.x, y: changes.y ?? d.y, width: d.width, height: d.height, elevation: changes.elevation ?? d.elevation }
      : d);
    const measure = (a, b) => {
      const ta = a?.getActiveTokens?.(false, true)?.[0], tb = b?.getActiveTokens?.(false, true)?.[0];
      return ta && tb ? tokenDocEdgeDistance(at(ta), at(tb), ta.parent?.grid ?? canvas?.scene?.grid) : null;
    };
    const resolve = uuid => fromUuid(uuid).then(d => d?.actor ?? d).catch(() => null);
    const casters = new Set([moved]);
    for (const a of actorsInPlay()) {
      if ([...(a.items ?? [])].some(i => i.type === "psychicPower" && i.system?.isSustained && i.system?.sustainedTargetUuid === moved.uuid)) casters.add(a);
    }
    for (const c of casters) await dropSustainOutOfRange(c, resolve, measure);
  });
  // Кувырок (Талант Избегания, глава 3): сбит с ног — предложить Acrobatics+0.
  // Тот же userId-гвард: карточку пишет только клиент, поставивший Состояние.
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId) return;
    if (!flipTriggered(changes, options)) return;
    await offerFlip(actor);
  });
  // Неумирающий (core-12-m п.9): отрицательные Раны подняты до −7 (Регенерация, Бесчестие,
  // лечение) — умирание прекращается сразу, не дожидаясь конца Хода.
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId || changes?.system?.wounds?.critical === undefined) return;
    if (!actor.getFlag?.("warhammer-dbc", "undyingDying")) return;
    const und = await import("./combat/undying.mjs");
    if (und.undyingVerdict({ critical: actor.system?.wounds?.critical, turnsLeft: 1 }) === "recover") await und.checkUndying(actor);
  });
  // Автопадение летящего (core-12-m п.11.2): Оглушён/без сознания/опутан/в Захвате в полёте.
  // Прежние Состояния запоминаются до правки — карточка только на НОВОЕ Состояние.
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (changes?.system?.conditions) options.whFlightPrevConditions = { ...(actor.system?.conditions ?? {}) };
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId || !changes?.system?.conditions) return;
    const mv = await import("./combat/movement-actions.mjs");
    const cond = mv.flightFallTrigger(actor, changes, options?.whFlightPrevConditions);
    if (cond) await mv.offerFlightFall(actor, cond);
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (game.user.id !== userId) return;
    if (actor.type !== "character") return;
    const sys = changes.system;
    if (!sys) return;
    if ("patronGod" in sys || "patronStereotype" in sys || "pricingModeOverride" in sys) {
      await recalcAllAdvanceCosts(actor);
    }
  });
  // ── Пересчёт цены Продвижения у ВСЕХ персонажей при смене МИРОВОЙ системы
  // цены (Настройки мира → «Система цен Продвижения», patronage.mjs,
  // advancePricingMode). Хук выше ловит только смену полей АКТОРА
  // (patronGod/patronStereotype/pricingModeOverride через actor.update) — смена
  // мировой настройки идёт через Setting-документ, а не через актора, и без
  // этого хука уже купленные Таланты/Навыки/Характеристики молча остаются со
  // старой ценой (wdbc: «Full Fire» у Нургл-персонажа продолжал стоить как
  // Враждебный после переключения мира на Покровительство, пока какое-то
  // другое поле того же актора не дёрнёт recalc). userId-гвард — тот же приём,
  // что и выше: настройка мировая, применить пересчёт должен только тот, кто
  // её сменил, а не каждый подключённый клиент разом.
  //
  // createSetting нужен отдельно (pricing-mode-createsetting): пока настройку в
  // мире ни разу не меняли, документа Setting нет вовсе, и ПЕРВОЕ сохранение —
  // это создание, а не обновление. Без него первое переключение системы цен
  // (новый мир → «Склонности») не пересчитывало купленное. Сигнатуры хуков
  // разные: update — (doc, changes, options, userId), create — (doc, options, userId).
  const _recalcOnPricingSetting = async (setting, userId) => {
    if (setting.key !== "warhammer-dbc.advancePricingMode") return;
    if (game.user.id !== userId) return;
    for (const actor of game.actors) {
      if (actor.type === "character") await recalcAllAdvanceCosts(actor);
    }
  };
  Hooks.on("updateSetting", (setting, changes, options, userId) => _recalcOnPricingSetting(setting, userId));
  Hooks.on("createSetting", (setting, options, userId) => _recalcOnPricingSetting(setting, userId));
  // Хук стреляет у всех, кто в игре, — авто-диалог теста-развилки (S+0/
  // Athletics(S)+10, стр. 233) должен всплыть только у того, кто саму броню
  // отключил (userId), иначе окно выбора получат все клиенты разом.
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (item.type !== "armor" || !item.actor) return;
    await syncDisabledArmourOverloadTimer(item.actor);
    if (userId === game.user?.id && changes?.system?.active === false) {
      await promptDisabledArmourForkTest(item.actor);
    }
  });

  // Порты Авточувств (rules/autosense-jacks.mjs): «при складывании оружия
  // провода отстреливаются… при каждом взятии в руки нужно вставлять заново» —
  // снятое «Снаряжено» или «Хранится» отключает порты этого оружия. Правит
  // только клиент, внёсший правку.
  Hooks.on("updateItem", (item, changes, options, userId) => {
    if (userId !== game.user?.id || item.type !== "weapon" || !item.actor) return;
    for (const m of jacksToDisconnect(item.actor, item, changes))
      m.update({ "system.active": false }).catch(() => {});
  });

  // Призванное оружие (rules/summoned-weapon.mjs): Демоническое Вооружение, Телекинетический
  // Клинок. «Роняет или выбивают из рук — растворяется»: снятая галочка «Снаряжено» (или
  // «Хранится») и есть «покинуло руку». Источник снят с листа или психосила больше не
  // поддерживается — призванное без источника растворяется тоже. Удаляет только клиент,
  // внёсший правку.
  const _dropOrphanSummons = (actor, userId) => {
    if (userId !== game.user?.id || !actor) return;
    const orphans = orphanedSummons(actor);
    if (orphans.length) actor.deleteEmbeddedDocuments("Item", orphans.map(i => i.id)).catch(() => {});
  };
  // «Хвосты» психосил: сила развеяна или удалена — пленники свободны; вход в движущуюся Корону.
  Hooks.on("updateItem", (item, changes) => {
    if (item.type === "psychicPower" && changes?.system?.isSustained === false && item.actor) releasePsyBound(item).catch(e => console.error("warhammer-dbc | пленники психосилы:", e));
  });
  // Вампир: предел поддержания психосил за Жажду.
  Hooks.on("updateItem", (item, changes, _o, userId) => {
    if (userId === game.user?.id && item.type === "psychicPower" && changes?.system?.isSustained === true && item.actor) startVampireSustain(item).catch(e => console.error("warhammer-dbc | поддержание вампира:", e));
  });
  Hooks.on("deleteItem", item => {
    if (item.type === "psychicPower" && item.actor) releasePsyBound(item, { ended: !!item.system?.isSustained }).catch(e => console.error("warhammer-dbc | пленники психосилы:", e));
  });
  // «Под контролем» (combat/actor-control-sync.mjs): флаг цели → права, сторона, Инициатива; снятие источника.
  const ctrlFail = e => console.error("warhammer-dbc | под контролем:", e);
  Hooks.on("updateActor", (actor, changes) => {
    if (controlDirty(actor, changes)) syncControl(actor).catch(ctrlFail);
    // Только когда тронута сама метка: снятый контроль не возвращается от посторонней правки флагов.
    const fl = changes?.flags?.["warhammer-dbc"];
    if (fl && ["avatarOfMetal", "-=avatarOfMetal"].some(k => k in fl)) syncAvatarControl(actor).catch(ctrlFail);
    controllerDied(actor, changes).catch(ctrlFail);
  });
  Hooks.on("updateItem", (item, changes) => {
    if (!item.actor) return;
    controlSourceChanged(item, changes).catch(ctrlFail);
    plateChanged(item, changes).catch(ctrlFail);
  });
  Hooks.on("deleteItem", item => {
    controlSourceChanged(item).catch(ctrlFail);
    plateChanged(item, { system: { equipped: false } }).catch(ctrlFail);
  });
  Hooks.on("deleteActor", actor => { controlActorGone(actor.uuid).catch(ctrlFail); });
  Hooks.on("deleteToken", token => { if (!token.actorLink) controlActorGone(token.actor?.uuid ?? `${token.uuid}.Actor.${token.actorId}`).catch(ctrlFail); });
  Hooks.on("createCombatant", combatant => { controlInitiative(combatant).catch(ctrlFail); });
  Hooks.on("updateCombatant", (combatant, changes) => { if (changes?.initiative !== undefined) controlInitiative(combatant).catch(ctrlFail); });
  Hooks.once("ready", () => { controlReady().catch(ctrlFail); });
  // Ухватился за опору (Гравитационное Поле): Невесомость снимает прогон аур, токен для этого не двигают.
  Hooks.on("updateActor", (actor, changes) => {
    if (changes?.flags?.["warhammer-dbc"]?.psyGravityGrip !== undefined) checkAuras((actor.token ?? actor.getActiveTokens?.(false, true)?.[0])?.parent);
  });
  // Существа психосил (combat/psy-creatures.mjs): погибло — исчезает; удалено — сила о нём забывает.
  Hooks.on("updateActor", (actor, changes) => { creatureDied(actor, changes).catch(e => console.error("warhammer-dbc | призыв психосилы:", e)); });
  Hooks.on("deleteActor", actor => { creatureGone(actor).catch(e => console.error("warhammer-dbc | призыв психосилы:", e)); });
  Hooks.on("updateToken", async (tokenDoc, changes) => {
    if (changes?.x === undefined && changes?.y === undefined) return;
    await psyAuraOnMove(tokenDoc, changes);
  });
  Hooks.on("updateItem", (item, changes, options, userId) => {
    if (userId !== game.user?.id || !item.actor) return;
    if (dissolvesOnChange(item, changes)) { item.delete().catch(() => {}); return; }
    bladesChanged(item, changes).catch(e => console.error("warhammer-dbc | Вихрь Клинков:", e));
    if (item.type === "psychicPower" && changes?.system?.isSustained === false) _dropOrphanSummons(item.actor, userId);
    // Срок силы «Длительное» вышел (метка psyTimed снята, combat/psychic-sustain.mjs): выданное
    // вариантом уходит; Веретено Судьбы — Очки Бесчестия сгорают, Раны до 0 (стр. 348).
    if (psyTimedRemoved(item, changes)) {
      _dropOrphanSummons(item.actor, userId);
      import("./combat/psy-variant-apply.mjs").then(m => m.fateLoomEnded(item.actor, item))
        .catch(e => console.error("warhammer-dbc | Веретено Судьбы:", e));
    }
  });
  Hooks.on("deleteItem", (item, options, userId) => _dropOrphanSummons(item.actor, userId));
  // Окно выбора варианта психосилы (UI, apps/psy-variant-choice.mjs; 6-core): выбор принят —
  // Трейты, броня, оружие, +20 ложатся на лист (combat/psy-variant-apply.mjs). Событие локальное:
  // его зовёт клиент, нажавший «Принять».
  Hooks.on("wdbcPsyVariantChosen", data => {
    import("./combat/psy-variant-apply.mjs").then(m => m.applyPsyVariant(data))
      .catch(e => console.error("warhammer-dbc | вариант психосилы:", e));
  });

  // Защитное поле друкхарийской брони (wdbc-j8cn, combat/armor-field-shield.mjs):
  // встроенный щит живёт, пока броня надета и режим включён. Сверку делает
  // только клиент, внёсший правку (userId) — иначе каждый подключённый клиент
  // создал бы свой экземпляр щита.
  const _armorFieldSync = (item, userId) => {
    if (item.type !== "armor" || !item.actor || userId !== game.user?.id) return;
    return syncArmorFieldShields(item.actor);
  };
  Hooks.on("updateItem", (item, changes, options, userId) => _armorFieldSync(item, userId));
  Hooks.on("createItem", (item, options, userId) => _armorFieldSync(item, userId));
  Hooks.on("deleteItem", (item, options, userId) => _armorFieldSync(item, userId));

  // Встроенные щиты Черт (combat/trait-shield.mjs): Щит Рубрики (Колдун Рубрики) и Тело Из Плотеметалла
  // (Облитератор) дают не перегружающийся щит-купол 1-50; снимается вместе с Чертой. Сверку делает только
  // клиент, внёсший правку.
  const _rubricShieldSync = (item, userId) => {
    if (item.type !== "trait" || !item.actor || userId !== game.user?.id) return;
    if (!needsTraitShieldSync(item.actor)) return;
    return syncTraitShields(item.actor);
  };
  Hooks.on("createItem", (item, options, userId) => _rubricShieldSync(item, userId));
  Hooks.on("deleteItem", (item, options, userId) => _rubricShieldSync(item, userId));

  Hooks.on("createItem", (item, options, userId) => {
    if (item.type !== "trait" || !item.actor || userId !== game.user?.id) return;
    return syncMechanicumImplants(item.actor);
  });
  Hooks.on("deleteItem", (item, options, userId) => {
    if (userId !== game.user?.id || !isCellDevice(item)) return;
    return releaseCellDemon(item);
  });
  // Фетиш сняли с персонажа (core-9): излишек Бесчестия Ока Богов пропадает.
  Hooks.on("deleteItem", async (item, options, userId) => {
    if (userId !== game.user?.id || !item.flags?.["warhammer-dbc"]?.fetish) return;
    const { onFetishDeleted } = await import("./combat/fetish.mjs");
    return onFetishDeleted(item);
  });

  // Узы Душ: Голем, связанный Талантом, ходит в Инициативу колдуна. Одним активным ГМ.
  const _nexusSync = combatant => {
    if (!game.users.activeGM?.isSelf) return;
    return syncNexusInitiatives(combatant?.parent ?? combatant?.combat ?? null);
  };
  Hooks.on("createCombatant", combatant => _nexusSync(combatant));
  // Провидец Войны (Виткис): цель вышла из боя — эффект по ней кончается.
  Hooks.on("deleteCombatant", async combatant => {
    if (!game.users.activeGM?.isSelf || !combatant?.actor) return;
    await (await import("./combat/vitkis.mjs")).dropWarSeerTarget(combatant.parent ?? combatant.combat, combatant.actor);
  });
  Hooks.on("updateCombatant", (combatant, changes) => {
    if (changes?.initiative === undefined) return;
    return _nexusSync(combatant);
  });

  // Узлы корабля (wdbc-qhwb): запоминаем старый system.status ДО применения
  // правки — preUpdate видит документ ещё нетронутым, а options — тот же
  // объект, что дойдёт до post-хука ниже (стандартный приём Foundry для
  // диффа old/new между pre/post update одной операции).
  Hooks.on("preUpdateItem", (item, changes, options) => {
    // Закалённое в Крови (core стр. 117): в этом бою оружие не уничтожить — «Уничтожено» снимается из правки.
    if (item.type === "weapon") temperedGuardDestroy(item, changes);
    if (item.type === "component" && "status" in (changes.system || {})) {
      options.whPrevNodeStatus = item.system.status;
    }
  });
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (game.user.id !== userId) return;
    if (item.type !== "component" || !item.actor) return;
    const sys = changes.system;
    if (!sys) return;

    // Требования к расположению (Location Requirements, wdbc-qhwb): предупредить,
    // если дуга узла не входит в разрешённый набор — не блокировать, тот же
    // стиль, что уже есть у предупреждения о перегрузке WC на вкладке «Узлы».
    if (sys.weapon && "arc" in sys.weapon) {
      const locReq = resolveShipProps(item).find(p => p.key === "locationReq");
      if (locReq?.rating) {
        const allowed = String(locReq.rating).split(",").map(s => s.trim()).filter(Boolean);
        const raw  = String(sys.weapon.arc || "").trim();
        const norm = WC_CODE[raw.toUpperCase()] || raw;   // принимает и «ПБ», и «star»
        if (norm && !allowed.includes(norm)) {
          ui.notifications.warn(`⚠️ «${item.name}»: Location Requirements не допускает дугу «${raw}» (разрешено: ${allowed.join(", ")}).`);
        }
      }
    }

    // Реакция на повреждение узла (explosive/fragileEngine/robustDesign).
    if (!("status" in sys) || options.whPrevNodeStatus === undefined) return;
    const oldStatus = options.whPrevNodeStatus;
    const newStatus = item.system.status;
    // Собственные "1d10" директив (robustDesign — спасбросок, explosive —
    // проверка детонации) раньше отдавали resolveNodeDamage только .total,
    // а сам Roll выбрасывался — Roll от них не долетал ни до одного
    // ChatMessage (wdbc-shr, находка 11): Dice So Nice/сворачивание броска
    // не срабатывали НИ РАЗУ для этих двух бросков, только для отдельного
    // броска урона explosionDamage ниже. gateRolls копит настоящие Roll той
    // же чистой функцией — сама resolveNodeDamage как была, так и осталась
    // чистой (rollFn всё ещё возвращает число, тесты не трогать).
    const gateRolls = [];
    const { forceStatus, explosionDamage, revertStatus, note } =
      await resolveNodeDamage(resolveShipProps(item), item.system.kind, oldStatus, newStatus,
        async formula => {
          const roll = await (new Roll(formula)).evaluate();
          gateRolls.push(roll);
          return roll.total;
        });
    if (!forceStatus && !revertStatus) return;

    if (revertStatus) {
      await item.update({ "system.status": revertStatus });
    } else if (forceStatus && forceStatus !== newStatus) {
      await item.update({ "system.status": forceStatus });
    }
    if (explosionDamage) {
      const roll = await (new Roll(explosionDamage)).evaluate();
      const { cur, next, lost } = await applyHullDamage(item.actor, roll.total);
      // Не карточка теста (wdbc-kuun): бросок тут есть, а Порога нет — это
      // урон Прочности по факту повреждённого узла, а не тест. rolls несёт
      // и gateRolls (детонация 1d10=10, которая и привела сюда), и сам
      // бросок урона — иначе карточка «💥 детонация!» показывала бы только
      // урон, без кубика, который решил саму детонацию.
      await ChatMessage.create(rollModeData({
        speaker: ChatMessage.getSpeaker({ actor: item.actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">💥 ${esc(item.name)} — ${note}</div>
          <div class="roll-threshold">Урон Прочности: <b>${roll.total}</b> (${explosionDamage}): ${cur} → ${next}${lost ? `, экипаж −${lost} CP/CM` : ""}</div></div>`,
        rolls: [...gateRolls, roll], sound: CONFIG.sounds.dice
      }));
    } else if (note) {
      // Карточка в чат, а не только ui.notifications (wdbc-shr, находка 11):
      // robustDesign — реальный спасбросок 1d10, который решает судьбу узла
      // корабля, и он обязан остаться в чате рядом с остальными бросками
      // (gateRolls), а не мелькнуть тостом только у того, кто менял статус.
      // fragileEngine (форс без броска) — gateRolls пуст, карточка чисто
      // информационная, тем же способом, что и остальные текстовые находки
      // проекта (wdbc-kuun).
      await ChatMessage.create(rollModeData({
        speaker: ChatMessage.getSpeaker({ actor: item.actor }),
        content: `<div class="wh-roll-result"><div class="roll-header">${esc(item.name)}</div>
          <div class="roll-threshold">${esc(note)}</div></div>`,
        rolls: gateRolls, sound: gateRolls.length ? CONFIG.sounds.dice : undefined
      }));
    }
  });

// ── Вспомогательные функции ───────────────────────────────────────────────────

/**
 * Попадание Орды Избегать нельзя (шквал / навал) — кроме «Быстрых и Мёртвых»
 * и Серого Человека Размером < 2 (rules/horde-single-target.mjs). Карточка
 * Орды не знает, чей токен выделят, поэтому проверка — на кнопке. Как и у
 * confirmHordeDefense ниже: предупредить и спросить, а не молча отказать —
 * у ГМа бывают домашние Черты.
 *
 * @returns {Promise<boolean>} продолжать ли бросок
 */
async function confirmHordeHitEvasion(actor, hordeHit, label) {
  const why = hordeHitEvasionBlock(actor, hordeHit);
  if (!why) return true;
  ui.notifications.warn(`⚠️ ${why}`);
  return foundry.applications.api.DialogV2.confirm({
    window: { title: `${label}: попадание Орды` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p>${esc(why)}</p><p>Бросить ${esc(label.toLowerCase())} за <b>${esc(actor.name)}</b> всё равно?</p>`,
    yes: { label: "Бросить" },
    no:  { label: "Отмена", default: true }
  }).catch(() => false);
}

/**
 * Орда не может совершать Избегания — но кнопки защиты в чате не знают, чей
 * токен выделен. Предупреждаем и спрашиваем подтверждение: домашние Черты и
 * особые случаи ГМа бывают, а молча катить бросок против правила нельзя.
 *
 * @returns {Promise<boolean>} продолжать ли бросок
 */
async function confirmHordeDefense(actor, label) {
  if (actor?.type !== "horde") return true;
  ui.notifications.warn("⚠️ Орда не может совершать Избегания (правила Орд).");
  return foundry.applications.api.DialogV2.confirm({
    window: { title: `${label} за Орду` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p><b>${esc(actor.name)}</b> — Орда, а Орды Избеганий не совершают:
      их площадь слишком велика, чтобы уклоняться.</p>
      <p>Бросить ${esc(label.toLowerCase())} всё равно?</p>`,
    yes: { label: "Бросить" },
    no:  { label: "Отмена", default: true }
  }).catch(() => false);
}

function _makeFateMenuItem(label, enabled, tooltip = "") {
  const item = document.createElement("div");
  item.style.cssText = `
    padding: 8px 12px;
    font-size: 0.9em;
    cursor: ${enabled ? "pointer" : "not-allowed"};
    color: ${enabled ? "#d8ffe8" : "#5a7a68"};
    border-top: 1px solid rgba(47,158,106,0.3);
    transition: background 0.1s;
    display: flex;
    align-items: center;
    gap: 6px;
  `;
  item.textContent = label;
  if (tooltip) item.title = tooltip;
  if (enabled) {
    item.addEventListener("mouseenter", () => {
      item.style.background = "rgba(77,255,166,0.1)";
    });
    item.addEventListener("mouseleave", () => {
      item.style.background = "";
    });
  }
  return item;
}

function _degWord(n) {
  if (n === 1) return "степень";
  if (n >= 2 && n <= 4) return "степени";
  return "степеней";
}

// ── Красивое сообщение инициативы ────────────────────────────────────────
  // 12А: смена Мастерской → окно МИ «Сдвинуть Календарь?» (apps/craft-workshop.mjs).
  Hooks.on("createChatMessage", (message) => {
    const shift = message.flags?.["warhammer-dbc"]?.workshopShift;
    if (shift && game.user?.isGM) import("./apps/craft-workshop.mjs").then(m => m.offerWorkshopTime(shift));
  });
  Hooks.on("createChatMessage", (message) => {
    // Foundry сам создаёт сообщение при броске инициативы
    // Нам не нужно дублировать — стандартное сообщение достаточно
  });