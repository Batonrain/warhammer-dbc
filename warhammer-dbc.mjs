console.log("Warhammer DBC | Загрузка системы...");

import { getCriticalEffect }          from "./critical-tables.mjs";
import { VITAL_HAZARDS_SETTING } from "./module/combat/vital-hazards.mjs";
import { bluntedCorruption } from "./module/rules/blunted.mjs";
import { releaseFatigueLockFields } from "./module/rules/fatigue-locks.mjs";
// Источник правил «Адъютант» регистрирует себя сам при загрузке — он
// единственный, кого rules/sources.mjs не импортирует (цикл импортов,
// wdbc-795h). Без этой строки Талант просто не даст Командиру переброс.
import "./module/rules/adjutant.mjs";
// Красное Эхо: источник значения «Завеса от массовых смертей» читает сцену — саморегистрация, как Адъютант.
import "./module/rules/red-echo-veil.mjs";
// Источник правил «command» (бонусы Команд к броскам подчинённых, глава
// «Командование») — тоже саморегистрация, по той же причине, что Адъютант.
import { applyRelayedCommandUpdate } from "./module/combat/command-state.mjs";
import { CARD_ONCE_FLAGS } from "./module/combat/card-once.mjs";
import { RACES, SUBRACES }            from "./module/constants/races.mjs";
import { CHARACTERISTICS, IMPROVEMENTS,
         IMPROVEMENT_BONUS,
         SKILL_RANKS }                from "./module/constants/characteristics.mjs";
import { SKILLS_DEF,
         GROUP_SKILLS_DEF }           from "./module/constants/skills.mjs";
import { HIT_LOCATIONS, MELEE_STANCES,
         BALANCE_PARRY_MOD,
         MELEE_BASES, MELEE_MANEUVERS, MELEE_CONTESTS } from "./module/constants/combat.mjs";
import { ITEM_TYPES, WEAPON_CLASSES,
         DAMAGE_TYPES,
         AVAILABILITY }               from "./module/constants/items.mjs";
import { AMMO_CATEGORIES }            from "./module/constants/ammo.mjs";
import { WEAPON_PROPERTIES }          from "./module/constants/weapon-properties.mjs";

import { WarhammerActor }             from "./module/documents/actor.mjs";
import { WarhammerItem }              from "./module/documents/item.mjs";
import { WarhammerCombatant }         from "./module/documents/combatant.mjs";
import { WarhammerCombat }            from "./module/documents/combat.mjs";
import { ITEM_DATA_MODELS,
         ACTOR_DATA_MODELS }          from "./module/data/index.mjs";

import { WarhammerCharacterSheet }    from "./module/sheets/actor-sheet.mjs";
import { WarhammerShipSheet }         from "./module/sheets/ship-sheet.mjs";
import { WarhammerStarSystemSheet }   from "./module/sheets/star-system-sheet.mjs";
import { WarhammerHordeSheet }        from "./module/sheets/horde-sheet.mjs";
import { WarhammerVehicleSheet }      from "./module/sheets/vehicle-sheet.mjs";
import { WarhammerDaemonSheet }       from "./module/sheets/daemon-sheet.mjs";
import { WarhammerMinionSheet }       from "./module/sheets/minion-sheet.mjs";
import { WarhammerDemonPrinceSheet }  from "./module/sheets/demon-prince-sheet.mjs";
import { WarhammerSquadSheet }        from "./module/sheets/squad-sheet.mjs";
import { WarhammerFormationSheet }    from "./module/sheets/formation-sheet.mjs";
import { WarhammerItemSheet }         from "./module/sheets/item-sheet.mjs";
import { WarhammerActiveEffectConfig } from "./module/sheets/active-effect-config.mjs";
import { refreshCalendarWidget, initTimeFlow, checkCalendarWatchTriggers } from "./module/apps/imperial-calendar.mjs";
import { sweepStaleArmourMonger } from "./module/combat/armour-monger.mjs";
import { sweepSweetMistExpiry } from "./module/apps/wrapped-in-chaos.mjs";
import { sweepLimbLossGangrene } from "./module/combat/limb-loss.mjs";
import { sweepAllConditionClocks } from "./module/combat/condition-clock.mjs";
import { showFateTurnBanner } from "./module/apps/game-session.mjs";
import { runAutoScripts }             from "./module/apps/item-script.mjs";
import { applyItemMechanics, syncMechanicsEffects, reconcileCohesionForActor, initEquipmentIndex,
         saveItemMechanics, mechanicsRelevantChange, syncGrantedEquipment, syncIntegralAttacksOnEquip, onItemQualityChanged,
         syncNullZoneSuppression, syncArchetypeSuppression, syncGrantedAbilities, hasWhenGatedAbilityGrant,
         getItemMechanics, findMechEntryById, hasPendingWhenEntries, syncAuraFlag,
         syncPsyPowerMechanics } from "./module/apps/mechanics.mjs";
import { psyMechanicsChange } from "./module/rules/psy-grants.mjs";
import { entryWhenOk } from "./module/rules/mech-when.mjs";
import { isItemActive, syncOrphanedModEffects, syncWhenGatedEffects } from "./module/apps/effects.mjs";
import { raceKeyOf } from "./module/apps/race-library.mjs"; // + хуки кэша рас (пак читается по готовности мира)
import { applyRace, applySubrace, SKIP_MECHANICS_HOOK } from "./module/apps/races.mjs";
import { isIroncladArchetypeItem } from "./module/rules/armour-of-the-gods.mjs";
import { ensureDivinePlateArmour } from "./module/apps/armour-of-the-gods.mjs";
import { backfillAspirationGrants } from "./module/apps/aspirations.mjs";
import { backfillMinionAptSource } from "./module/apps/minion-talent.mjs";
import { syncCyberneticExcellenceArms } from "./module/apps/cybernetic-excellence.mjs";
import { isCyberneticExcellence } from "./module/rules/cybernetic-excellence.mjs";
import { syncFleshIsWeak, syncMachineCopies } from "./module/apps/flesh-is-weak.mjs";
import { isFleshIsWeak, isMachineTrait } from "./module/rules/flesh-is-weak.mjs";
import { enforceLockedPatron, grantLockedPatron, checkDarkPrinceMilestones, itemGrantsCapability }
  from "./module/apps/naga-traits.mjs";
import { LOCKED_SLAANESH_CAPABILITY, DARK_PRINCE_MILESTONE_CAPABILITY } from "./module/rules/naga-traits.mjs";
import { cleanupHandOfDeath } from "./module/apps/hand-of-death.mjs";
import { cleanupGunArm } from "./module/apps/gun-arm.mjs";
import { isGunArmGift } from "./module/rules/gun-arm.mjs";
import { isHandOfDeathItem } from "./module/rules/hand-of-death.mjs";
import { cleanupBloodFlame } from "./module/combat/blood-flame.mjs";
import { isBloodFlameItem } from "./module/rules/blood-flame.mjs";
import { syncCancerousHealingPenalty, reconcileCancerousHealingAfterHeal, reconcileCancerousHealingToFit }
  from "./module/apps/cancerous-healing.mjs";
import { reconcileFlayedToFit } from "./module/apps/flayed.mjs";
import { reconcilePlagueShepherdToFit } from "./module/rules/plague-shepherd.mjs";
import { reconcileDaemonbloodToFit } from "./module/apps/daemonblood.mjs";
import { reconcileKingsPlateToFit } from "./module/apps/kings-plate.mjs";
import { reconcileBloodShieldToFit } from "./module/apps/blood-shield.mjs";
import { reconcileEternalWarToFit } from "./module/apps/eternal-war.mjs";
import { reconcilePsalmUnseenFortressToFit } from "./module/apps/psalm-unseen-fortress.mjs";
import { reconcileHyperGrowthToFit } from "./module/apps/hyper-growth.mjs";
import { openCompendiumBrowser } from "./module/apps/compendium-browser.mjs";
import { hasRuleFlag, ruleFlags, ruleFlagLabels }     from "./module/rules/flags.mjs";
import { hasAbility }                                  from "./module/rules/ability-by-key.mjs";
import { lockedPatron, enforcedPatron, patronLockMessage, PATRON_LOCK_PREFIX } from "./module/rules/patron-lock.mjs";
import { optionalIntegralEntries, integralEntrySelected, INTEGRAL_CHOSEN_FLAG } from "./module/rules/integral-rating.mjs";
import { redirectCorruptionToMadness } from "./module/rules/corruption-madness.mjs";
import { corruptionInVoid, pariahScarAfterWoundsChange, PARIAH_SCAR_FLAG } from "./module/rules/null-zones.mjs";
import { CORRUPTION_IMMUNE_CAP, RUBRICAE, corruptionWithImmunity } from "./module/rules/rubricae.mjs";
import { FATE_SAVE_FLAG, FATE_SAVE_DIE, fateSpent, fateSaved, fatePoolLabel }
  from "./module/rules/fate-save.mjs";
import { DEFAULT_CALENDAR_CONFIG }    from "./module/constants/imperial-calendar.mjs";
import { openSystemsOverview, refreshSystemsOverview } from "./module/apps/systems-overview.mjs";
import { openCraftWorkshop } from "./module/apps/craft-workshop.mjs";
import { openCogitatorManager, registerCogitatorAutoOpen } from "./module/apps/cogitator.mjs";
import { openTarotReader } from "./module/apps/veil.mjs";
import { openRigManager } from "./module/apps/rig-manager.mjs";
import { openSurgeon } from "./module/apps/surgeon.mjs";
import { openVeilMystic, veilShift, refreshVeilWindow } from "./module/apps/veil.mjs";
import { refreshVeilOverlay } from "./module/apps/veil-overlay.mjs";
import { openSceneNexus, refreshSceneNexus, execSceneTeleport } from "./module/apps/scene-nexus.mjs";
import { openSceneSettings, refreshSceneSettings } from "./module/apps/scene-settings.mjs";
import { initSceneControlsGuard, registerHubOpener } from "./module/apps/scene-controls-guard.mjs";
import { spawnDemonOnScene } from "./module/apps/demon-summon.mjs";
import { spawnHunterHound } from "./module/combat/the-hunter.mjs";
import { spawnGolem, syncRubricShield } from "./module/combat/rubric-sorcerer.mjs";
import { hasShieldOfRubric } from "./module/rules/rubric-sorcerer.mjs";
import { spawnSunderingCopies } from "./module/combat/sundering.mjs";
import { bindArmigerWeapon } from "./module/apps/armiger-weapon.mjs";
import { bindDemonMount } from "./module/apps/demon-mount.mjs";
import { grantControlOwnership, revokeControlOwnership } from "./module/apps/actor-control.mjs";
import { refreshEnvWidget } from "./module/apps/environment.mjs";
import { initHUD, refreshHUD } from "./module/apps/hud.mjs";
import { initConditionStatusEffects } from "./module/apps/token-conditions.mjs";
import { addCallout, clearAllCallouts, registerCalloutHooks } from "./module/apps/callouts.mjs";
import { initTokenVariants } from "./module/apps/token-variants.mjs";
import { DifficultTerrainBehaviorType, DIFFICULT_TERRAIN_TYPE } from "./module/regions/difficult-terrain.mjs";
import { initDifficultTerrainHud } from "./module/combat/movement-terrain.mjs";
import { initMovementActionsHud, initMovedFlagTracking } from "./module/combat/movement-actions.mjs";
import { initRigStealHud } from "./module/combat/rig-steal.mjs";
import { initForceMoveHud } from "./module/combat/force-move-menu.mjs";
import { registerDevourerMovementAction } from "./module/combat/devourer.mjs";
import { initWallPass } from "./module/combat/wall-pass.mjs";
import { initWallBarrierOverlay } from "./module/regions/wall-barrier-overlay.mjs";
import { initCoverWearOverlay } from "./module/regions/cover-wear-overlay.mjs";
import { valourOnEquip } from "./module/combat/valourous-accord.mjs";
import { suppressibleArchetypeOf, TERMINATOR_CHAMPION, isArchetypeDoc } from "./module/rules/archetype-suppression.mjs";
import { isFrameItem } from "./module/rules/frames.mjs";
import { initTearOpenHud } from "./module/combat/tear-open.mjs";
import { initFreeAttackHooks } from "./module/combat/free-attack.mjs";
import { initPathLimitHooks } from "./module/combat/path-limit.mjs";
import { PATH_LIMIT_SETTING, PATH_LIMIT_DEFAULT } from "./module/rules/movement-path.mjs";
import { initSqueezeHooks } from "./module/combat/squeeze.mjs";
import { initBoneHeadHooks } from "./module/combat/bone-head.mjs";
import { initWarpsmithHooks } from "./module/combat/warpsmith.mjs";
import { initOverwatchHooks } from "./module/combat/overwatch.mjs";
import { initFirePointHooks } from "./module/combat/fire-point.mjs";
import { initShieldAnchorHooks } from "./module/combat/weapon-mod-guard.mjs";
import { initHeatsinkHooks } from "./module/combat/plasma-heatsink.mjs";
import { checkAuras, clearAuraGrants } from "./module/regions/auras.mjs";
import { onWoundRelevantItemChange, onWoundRelevantActorChange } from "./module/combat/wound-in-reality.mjs";
import { onPsyPowerPreUpdate } from "./module/combat/wild-psyker.mjs";
import { redrawAuraRings } from "./module/regions/aura-rings.mjs";
import { LingerZoneBehaviorType, LINGER_ZONE_TYPE } from "./module/regions/linger-zone.mjs";
import { GravitonZoneBehaviorType, GRAVITON_ZONE_TYPE } from "./module/regions/graviton-zone.mjs";
import { HaywireZoneBehaviorType, HAYWIRE_ZONE_TYPE, checkHaywireZones } from "./module/regions/haywire-zone.mjs";
import { WastelandZoneBehaviorType, WASTELAND_ZONE_TYPE } from "./module/regions/wasteland-zone.mjs";
import { VortexZoneBehaviorType, VORTEX_ZONE_TYPE } from "./module/regions/vortex-zone.mjs";
import { CoverBehaviorType, COVER_TYPE } from "./module/regions/cover.mjs";
import { TechZoneBehaviorType, TECH_ZONE_TYPE, checkTechZones } from "./module/regions/tech-zone.mjs";
import { RunicWeaveZoneBehaviorType, RUNIC_WEAVE_ZONE_TYPE,
         checkRunicWeaveZones }        from "./module/regions/runic-weave-zone.mjs";
import { registerSceneLiveRecalc } from "./module/regions/scene-live-recalc.mjs";
import { syncTokenBaseSize, registerDiagonalDefaultSetting, applyBookDiagonalDefaultOnce }
  from "./module/combat/tactical-map.mjs";
import { migrateWeaponGrips } from "./module/migrations/weapon-grips.mjs";
import { migrateRemoveGeneSeed } from "./module/migrations/gene-seed-cleanup.mjs";
import { migrateDuplicateOrigins } from "./module/migrations/duplicate-origin-cleanup.mjs";
import { migrateShipHulls } from "./module/migrations/ship-hulls.mjs";
import { migrateVehicleTraitEffects } from "./module/migrations/vehicle-trait-effects.mjs";
import { migrateCharDamageSign } from "./module/migrations/char-damage-sign.mjs";
import { migrateTechPowerCosts } from "./module/migrations/tech-power-costs.mjs";
import { migrateGearEquipped } from "./module/migrations/gear-equipped.mjs";
import { migrateGunArmSource } from "./module/migrations/gun-arm-source.mjs";
import { migrateImplantAvailability } from "./module/migrations/implant-availability.mjs";
import { migrateLegionGeneSeedSize } from "./module/migrations/legion-geneseed-size-fix.mjs";
import { migrateBornForWarDivination, announceBornForWarRepicks } from "./module/migrations/born-for-war-fix.mjs";
import { migrateWarpforgedPlate } from "./module/migrations/warpforged-plate-fix.mjs";
import { migrateNimbleRating } from "./module/migrations/nimble-rating.mjs";
import { migrateSightAngle } from "./module/migrations/sight-angle.mjs";
import { migrateStringListRestore } from "./module/migrations/string-list-restore.mjs";
import { migrateLimbLossSides } from "./module/migrations/limb-loss-sides.mjs";
import { migrateRadRating } from "./module/migrations/rad-rating.mjs";
import { migrateDaemonicRadiation } from "./module/migrations/daemonic-radiation.mjs";
import { migrateMachineImmunities } from "./module/migrations/machine-immunities.mjs";
import { migrateAdvancePricing } from "./module/migrations/advance-pricing-baseline.mjs";
import { migrateRetinalDisplayMark } from "./module/migrations/retinal-display-mark.mjs";
import { migrateDrugAddictionFields } from "./module/migrations/drug-addiction-fields.mjs";
import { migrateDiseaseActive } from "./module/migrations/disease-active.mjs";
import { migrateDiseaseActiveAll } from "./module/migrations/disease-active-all.mjs";
import { migratePlagueMarineRot } from "./module/migrations/plague-marine-rot.mjs";
import { migrateHominisFrame } from "./module/migrations/hominis-frame.mjs";
import { migrateTraitShields } from "./module/migrations/trait-shields.mjs";
import { migratePactDisorderGrant } from "./module/migrations/pact-disorder-grant.mjs";
import { migrateValourOwn } from "./module/migrations/valour-own.mjs";
import { migrateNoosphereConnect } from "./module/migrations/noosphere-connect.mjs";
import { migrateTechPackFlags } from "./module/migrations/tech-pack-flags.mjs";
import { migrateGearPackFlags } from "./module/migrations/gear-pack-flags.mjs";
import { migrateIntegralWeaponMods } from "./module/migrations/integral-weapon-mods.mjs";
import { migrateLegacyDynamicBonus } from "./module/migrations/legacy-dynamic-bonus.mjs";
import { migrateRitualFailureKind } from "./module/migrations/ritual-failure-kind.mjs";
import { migrateVehicleWeaponRange } from "./module/migrations/vehicle-weapon-range.mjs";
import { migrateDarkSoulFear } from "./module/migrations/dark-soul-fear.mjs";
import { initTraitRatingRescale } from "./module/rules/trait-rating-rescale.mjs";
import { isNoosphereConnector, hasNoosphereConnector } from "./module/rules/noosphere.mjs";
import { migrateWarpGiftedRating } from "./module/migrations/warp-gifted-rating.mjs";
import { migrateStrangeTechniqueEffect } from "./module/migrations/strange-technique-effect.mjs";
import { migrateDrugAddictionFlag } from "./module/migrations/drug-addiction-flag.mjs";
import { stampContentSyncBaseline } from "./module/migrations/content-sync-baseline.mjs";
import { runMigrationGate } from "./module/migrations/unlinked-tokens.mjs";
import { ContentSyncApp, openContentSync } from "./module/apps/content-sync-app.mjs";
import { SessionRewardsApp, openSessionRewards } from "./module/apps/session-rewards-app.mjs";
import { runActorSetup } from "./module/apps/actor-setup.mjs";

import { registerFeatureSettings, registerSettingsSections,
         isFeatureEnabled }           from "./module/constants/features.mjs";
import { registerDuplicateGrantSettings, initTalentGroupIndex } from "./module/rules/duplicate-grants.mjs";
import { registerAdvancePricingSettings, initTalentGodIndex } from "./module/constants/patronage.mjs";
import { registerCreationMethodSetting } from "./module/constants/creation-method.mjs";
import { registerSystemFonts, registerFontSettings, applySystemFont } from "./module/constants/fonts.mjs";
import { initPackCaches }             from "./module/apps/origin-shared.mjs";
import { initFactionIndex }           from "./module/apps/faction-cache.mjs";
import { initVehicleWeaponIndex }     from "./module/constants/vehicle-weapons-library.mjs";
import { initBioImplantCatalog }      from "./module/constants/drukhari-bio.mjs";
import { setSystemPackLocks,
         warnEmptySystemPacks }      from "./module/apps/pack-locks.mjs";
import { importBooks }                from "./module/apps/books.mjs";
import { registerHandlebarsHelpers }  from "./module/helpers/handlebars.mjs";
import { registerHooks }              from "./module/hooks.mjs";
import { registerCharacterStartButton, openStartedCharacter, NEW_CHARACTER_NAME } from "./module/apps/character-start.mjs";
import { showApplyDamageDialog }      from "./module/combat/damage.mjs";
import { PACIFISM_CAPABILITY, PACIFISM_ATTACKED_FLAG, postPacifismGateCard } from "./module/combat/pacifism.mjs";
import { blockRageReentry } from "./module/combat/frenzy.mjs";
import { migrateAllItemEffects }       from "./module/migrations/item-effects.mjs";
import { itemIconFor, isGenericImg }  from "./module/constants/item-icons.mjs";
import { computeShipIdentity }        from "./module/combat/ship-tokens.mjs";
import { applySymbolOfPowerGrant, hasSymbolOfPower } from "./module/combat/beastman-shaman.mjs";
import { regenOnPreUpdate } from "./module/combat/limb-regen.mjs";
import { needsBestQChoice, runBestQChoice } from "./module/apps/implant-bestq-choice.mjs";
import { diseaseCreateBlocked } from "./module/rules/new-men.mjs";
import { syncVoltagheistShield, syncAllVoltagheistShields } from "./module/combat/voltagheist.mjs";
import { isVoltagheistShieldMiracle } from "./module/rules/voltagheist.mjs";
import { ammoScarPatch } from "./module/rules/ammo-scar.mjs";

// ─── Инициализация ────────────────────────────────────────────────────────────

Hooks.once("init", () => {
  console.log("Warhammer DBC | Инициализация");

  // ── Флажки подключаемых подсистем ─────────────────────────────────────────
  // Регистрируем первыми: ниже по коду их значения уже могут читаться.
  registerFeatureSettings();
  registerDuplicateGrantSettings();
  registerDiagonalDefaultSetting();
  registerTokenAutoRotateDefaultSetting();
  registerAdvancePricingSettings();
  registerCreationMethodSetting(); // Генерация / Сборка / оба (стр. 3)
  registerFontSettings();       // выбор шрифта интерфейса (мир + личный, wdbc-9m83)
  registerSettingsSections();   // подразделы в окне настроек

  // Тематические шрифты сеттинга (wdbc-9m83) — ДО FontConfig._loadFonts()
  // (вызывается позже, при инициализации канваса), см. module/constants/fonts.mjs.
  registerSystemFonts();

  // ── Загрузка партиалов ────────────────────────────────────────────────────
  foundry.applications.handlebars.loadTemplates([
    // Актор
    "systems/warhammer-dbc/templates/actor/parts/header.hbs",
    "systems/warhammer-dbc/templates/actor/parts/minion-header.hbs",
    "systems/warhammer-dbc/templates/actor/parts/faction-field.hbs",
    "systems/warhammer-dbc/templates/apps/nexus-card.hbs",
    "systems/warhammer-dbc/templates/actor/parts/infamy-strip.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-stats.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-combat.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-active-effects.hbs", // ← НОВОЕ, wdbc-xrsh
    "systems/warhammer-dbc/templates/actor/parts/tab-abilities.hbs",
    "systems/warhammer-dbc/templates/actor/parts/toggle-rows.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-social.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-psy.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-gear.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-craft.hbs", // ← НОВОЕ, wdbc-42a6
    "systems/warhammer-dbc/templates/actor/parts/tab-advance.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-notes.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-effects.hbs",  // ← НОВОЕ
    "systems/warhammer-dbc/templates/actor/parts/sanity-corruption-panels.hbs",
    "systems/warhammer-dbc/templates/actor/parts/sanity-panel.hbs",
    "systems/warhammer-dbc/templates/actor/parts/corruption-panel.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-possession.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-haemonculus.hbs",
    "systems/warhammer-dbc/templates/apps/surgeon-slot.hbs",        // ← хирургикон (партиал слота)
    "systems/warhammer-dbc/templates/apps/hud.hbs",                 // ← боевой HUD
    "systems/warhammer-dbc/templates/apps/ship-hud.hbs",            // ← HUD корабля
    "systems/warhammer-dbc/templates/apps/wizard-mech-choices.hbs", // ← Мастер создания
    // Предмет
    "systems/warhammer-dbc/templates/item/parts/weapon.hbs",
    "systems/warhammer-dbc/templates/item/parts/ammo.hbs",
    "systems/warhammer-dbc/templates/item/parts/armor.hbs",
    "systems/warhammer-dbc/templates/item/parts/gear.hbs",
    "systems/warhammer-dbc/templates/item/parts/talent.hbs",
    "systems/warhammer-dbc/templates/item/parts/ritual.hbs",
    "systems/warhammer-dbc/templates/item/parts/shield.hbs",
    "systems/warhammer-dbc/templates/item/parts/drug.hbs",          // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/trait.hbs",         // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/mutation.hbs",      // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/psychic-power.hbs", // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/implant.hbs",       // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/tech-power.hbs",    // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/infoguard.hbs",     // ← НОВОЕ
    "systems/warhammer-dbc/templates/actor/parts/tab-tech.hbs",     // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/navigator-power.hbs",
    "systems/warhammer-dbc/templates/actor/parts/tab-nav.hbs",
    // Корабль
    "systems/warhammer-dbc/templates/item/parts/component.hbs",
    "systems/warhammer-dbc/templates/item/parts/ship-hull.hbs",
    "systems/warhammer-dbc/templates/item/parts/cargo.hbs",
    "systems/warhammer-dbc/templates/item/parts/torpedo.hbs",
    "systems/warhammer-dbc/templates/item/parts/disease.hbs",
    "systems/warhammer-dbc/templates/item/parts/vehicle-gear.hbs",
    "systems/warhammer-dbc/templates/item/parts/vehicle-trait.hbs",
    "systems/warhammer-dbc/templates/item/parts/small-craft.hbs",
    "systems/warhammer-dbc/templates/actor/ship-sheet.hbs",
    "systems/warhammer-dbc/templates/item/parts/weapon-property.hbs",      // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/armour-history-entry.hbs", // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/aspiration.hbs",           // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/archetype.hbs",            // ← НОВОЕ
    "systems/warhammer-dbc/templates/item/parts/faction.hbs",
    "systems/warhammer-dbc/templates/item/parts/elite-archetype.hbs",
    "systems/warhammer-dbc/templates/item/parts/faction-roster.hbs",
    "systems/warhammer-dbc/templates/item/parts/race.hbs",
    "systems/warhammer-dbc/templates/item/parts/subrace.hbs",
    "systems/warhammer-dbc/templates/item/parts/runic-weave.hbs",
    // Звёздная система
    "systems/warhammer-dbc/templates/item/parts/celestial-body.hbs",
    "systems/warhammer-dbc/templates/item/parts/warp-route.hbs",
    "systems/warhammer-dbc/templates/actor/star-system-sheet.hbs",
    // Техника
    "systems/warhammer-dbc/templates/actor/vehicle-sheet.hbs",
    // Отряд
    "systems/warhammer-dbc/templates/actor/squad-sheet.hbs",
    // Формирование («Книга Битв»)
    "systems/warhammer-dbc/templates/actor/formation-sheet.hbs",
    // Сцена: Окружение + Завеса как партиалы объединённого окна (wdbc-paif)
    "systems/warhammer-dbc/templates/apps/environment.hbs",
    "systems/warhammer-dbc/templates/apps/veil.hbs",
  ]);

  registerHandlebarsHelpers();

  CONFIG.Actor.documentClass = WarhammerActor;
  CONFIG.Item.documentClass  = WarhammerItem;

  // Типы данных документов — template.json в системе больше нет вовсе.
  // Перечень имён типов задаёт documentTypes в system.json; поля каждого
  // типа описаны в module/data/ и регистрируются здесь (см. index.mjs).
  Object.assign(CONFIG.Item.dataModels, ITEM_DATA_MODELS);
  Object.assign(CONFIG.Actor.dataModels, ACTOR_DATA_MODELS);

  // СОСТОЯНИЯ листа ↔ статус-иконки токена (module/apps/token-conditions.mjs):
  // общий набор CONFIG.statusEffects + хуки двусторонней синхронизации.
  initConditionStatusEffects();

  CONFIG.Combat.initiative = {
    formula: "1d10 + @initiative + @initiativeMod",
    decimals: 0
  };
  // Серый Человек/Oteshii (wdbc-0tzr, capability combat.initiativeAdvantage) —
  // Инициатива кидается трижды, берётся лучший результат.
  CONFIG.Combatant.documentClass = WarhammerCombatant;
  // Тай-брейк равной Инициативы по Ловкости (стр. 12, wdbc-x1nz.2).
  CONFIG.Combat.documentClass = WarhammerCombat;

  CONFIG.WARHAMMER = {
    RACES, SUBRACES, CHARACTERISTICS, IMPROVEMENTS,
    IMPROVEMENT_BONUS, SKILL_RANKS, SKILLS_DEF, GROUP_SKILLS_DEF,
    ITEM_TYPES, WEAPON_CLASSES, DAMAGE_TYPES, AVAILABILITY,
    HIT_LOCATIONS, MELEE_BASES, MELEE_MANEUVERS, MELEE_CONTESTS, MELEE_STANCES,
    BALANCE_PARRY_MOD, AMMO_CATEGORIES, WEAPON_PROPERTIES
  };

  // Зона «Трудный ландшафт» — нативный Region Behavior (стр. 29 корбука).
  CONFIG.RegionBehavior.dataModels[DIFFICULT_TERRAIN_TYPE] = DifficultTerrainBehaviorType;
  CONFIG.RegionBehavior.typeLabels[DIFFICULT_TERRAIN_TYPE] = "Трудный ландшафт";
  CONFIG.RegionBehavior.typeIcons[DIFFICULT_TERRAIN_TYPE]  = "fa-solid fa-person-hiking";

  // Зона «Остаётся» (свойство Linger) — программно создаётся при атаке,
  // не рисуется ГМом вручную (module/regions/linger-zone.mjs).
  CONFIG.RegionBehavior.dataModels[LINGER_ZONE_TYPE] = LingerZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[LINGER_ZONE_TYPE] = "Остаётся (Linger)";
  CONFIG.RegionBehavior.typeIcons[LINGER_ZONE_TYPE]  = "fa-solid fa-cloud";

  // Зона «Гравитонное» (Graviton) — программно создаётся при атаке, тает
  // 1м/ход стрелка (module/regions/graviton-zone.mjs).
  CONFIG.RegionBehavior.dataModels[GRAVITON_ZONE_TYPE] = GravitonZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[GRAVITON_ZONE_TYPE] = "Гравитонное (усыхание)";
  CONFIG.RegionBehavior.typeIcons[GRAVITON_ZONE_TYPE]  = "fa-solid fa-circle-notch";

  // Поле ЭМИ (Haywire (X), стр. 168) — остаётся на карте, мощность −2 за Раунд,
  // вошедшим позже — текущая мощность (module/regions/haywire-zone.mjs).
  CONFIG.RegionBehavior.dataModels[HAYWIRE_ZONE_TYPE] = HaywireZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[HAYWIRE_ZONE_TYPE] = "Поле ЭМИ (Haywire)";
  CONFIG.RegionBehavior.typeIcons[HAYWIRE_ZONE_TYPE]  = "fa-solid fa-bolt";

  CONFIG.RegionBehavior.dataModels[WASTELAND_ZONE_TYPE] = WastelandZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[WASTELAND_ZONE_TYPE] = "Заражённая местность (Ходячая Пустошь)";
  CONFIG.RegionBehavior.typeIcons[WASTELAND_ZONE_TYPE]  = "fa-solid fa-biohazard";

  // Зона «Укрытие» (wdbc-8k0i, стр. 30-31) — нативный Region Behavior,
  // тот же паттерн, что у Трудного ландшафта.
  CONFIG.RegionBehavior.dataModels[COVER_TYPE] = CoverBehaviorType;
  CONFIG.RegionBehavior.typeLabels[COVER_TYPE] = "Укрытие";
  CONFIG.RegionBehavior.typeIcons[COVER_TYPE]  = "fa-solid fa-shield-halved";

  // Зона «Руническая Вязь» (корбук стр. 433-434) на помещение/стены — ГМ
  // размечает комнату Region и указывает вязь-источник (module/regions/runic-weave-zone.mjs).
  CONFIG.RegionBehavior.dataModels[RUNIC_WEAVE_ZONE_TYPE] = RunicWeaveZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[RUNIC_WEAVE_ZONE_TYPE] = "Руническая Вязь (помещение)";
  CONFIG.RegionBehavior.typeIcons[RUNIC_WEAVE_ZONE_TYPE]  = "fa-solid fa-rug";

  // Незримый шаблон Техночуда (пачка Ж, module/regions/tech-zone.mjs): ставится
  // при активации, держится, пока чудо в Процессах.
  CONFIG.RegionBehavior.dataModels[TECH_ZONE_TYPE] = TechZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[TECH_ZONE_TYPE] = "Шаблон Техночуда";
  CONFIG.RegionBehavior.typeIcons[TECH_ZONE_TYPE]  = "fa-solid fa-gears";

  // Зона «Вихрь Рока» (Vortex of Doom, wdbc-ufns, стр. 313) — программно
  // создаётся при манифестации, персистентная, с раундовым тестом
  // поддержания и Реакциями других псайкеров (module/regions/vortex-zone.mjs).
  CONFIG.RegionBehavior.dataModels[VORTEX_ZONE_TYPE] = VortexZoneBehaviorType;
  CONFIG.RegionBehavior.typeLabels[VORTEX_ZONE_TYPE] = "Вихрь Рока (Vortex of Doom)";
  CONFIG.RegionBehavior.typeIcons[VORTEX_ZONE_TYPE]  = "fa-solid fa-hurricane";

  // ── Регистрация листов (только новый API v13) ─────────────────────────────

  foundry.documents.collections.Actors.unregisterSheet("core",
    foundry.appv1.sheets.ActorSheet
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerCharacterSheet, {
      types: ["character"], makeDefault: true, label: "Лист персонажа WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerShipSheet, {
      types: ["ship"], makeDefault: true, label: "Лист корабля WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerStarSystemSheet, {
      types: ["starSystem"], makeDefault: true, label: "Лист звёздной системы WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerHordeSheet, {
      types: ["horde"], makeDefault: true, label: "Лист орды WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerVehicleSheet, {
      types: ["vehicle"], makeDefault: true, label: "Лист техники WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerDaemonSheet, {
      types: ["daemon"], makeDefault: true, label: "Лист демона WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerMinionSheet, {
      types: ["minion"], makeDefault: true, label: "Лист миньона WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerDemonPrinceSheet, {
      types: ["demonPrince"], makeDefault: true, label: "Лист Демон-Принца WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerSquadSheet, {
      types: ["squad"], makeDefault: true, label: "Лист отряда WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerFormationSheet, {
      types: ["formation"], makeDefault: true, label: "Лист формирования WH"
    }
  );

  foundry.documents.collections.Items.unregisterSheet("core",
    foundry.appv1.sheets.ItemSheet
  );
  foundry.documents.collections.Items.registerSheet("warhammer-dbc",
    WarhammerItemSheet, {
      makeDefault: true, label: "Лист предмета WH"
    }
  );

  // Редактор Active Effect: ядро рисует "phase" скрытым полем — GM не может
  // выставить его через UI (см. module/sheets/active-effect-config.mjs).
  foundry.applications.apps.DocumentSheetConfig.registerSheet(
    ActiveEffect, "warhammer-dbc", WarhammerActiveEffectConfig,
    { makeDefault: true, types: ["base"], label: "Эффект WH (с полем «Фаза»)" }
  );

  // Ручное редактирование библиотек: разблокировать все компендиумы системы.
  // Переписывать правки при запуске больше нечему — содержимое компендиумов
  // приезжает готовым из packs-src/ (этап 4 плана), а не заполняется кодом.
  // Ключ настройки остался прежним, чтобы у существующих миров не сбросился
  // выбор.
  game.settings.register("warhammer-dbc", "protectCompendiumEdits", {
    name: "Разблокировать библиотеки для правки",
    hint: "Включите, чтобы редактировать компендиумы системы (Таланты, Черты, "
      + "Импланты и остальные) вручную: все компендиумы системы будут "
      + "разблокированы при запуске мира. Выключите — замки вернутся, включая "
      + "снятые вручную. Правки останутся в вашем мире; чтобы они попали в "
      + "систему, их нужно снять в исходники командой npm run packs:unpack.",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: async (on) => { if (game.user.isGM) await setSystemPackLocks(!on); }
  });

  // «Обновить мир» — превью и выборочное применение расхождений предметов
  // актёров с текущим паком (module/apps/content-sync-app.mjs).
  game.settings.registerMenu("warhammer-dbc", "contentSyncMenu", {
    name: "Обновить мир",
    label: "Обновить мир",
    hint: "Сверяет предметы актёров с текущими данными компендиумов и позволяет выборочно подтянуть изменившиеся поля.",
    icon: "fa-solid fa-rotate",
    type: ContentSyncApp,
    restricted: true
  });

  // «Итоги Сессии» — раздача опыта по книжной таблице корбука, плюс
  // необязательные Порча и Бесчестие (wdbc-ce8e,
  // module/apps/session-rewards-app.mjs).
  game.settings.registerMenu("warhammer-dbc", "sessionRewardsMenu", {
    name: "Итоги Сессии",
    label: "Итоги Сессии",
    hint: "Раздать опыт за сессию по таблице корбука — каждому персонажу своё число, а не одну сумму на всех. Отдельно и по желанию — Порча и Бесчестие, числом или броском.",
    icon: "fa-solid fa-award",
    type: SessionRewardsApp,
    restricted: true
  });

  // Версия бутстрапа опоры «Обновить мир» (одноразовая, см. миграцию)
  game.settings.register("warhammer-dbc", "contentSyncBaselineVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версии прохода миграций по несвязанным токенам — отдельно от версий самих
  // миграций: в мирах, где миграция уже прошла, повторять её целиком нельзя
  // (wdbc-gbd3, module/migrations/unlinked-tokens.mjs).
  for (const key of [
    "geneSeedCleanupTokensVersion",
    "shipHullsTokensVersion",
    "vehicleTraitEffectsTokensVersion",
    "charDamageSignTokensVersion",
    "techPowerCostsTokensVersion",
    "gearEquippedTokensVersion",
    "gunArmSourceTokensVersion",
    "legionGeneSeedSizeTokensVersion",
    "implantAvailabilityTokensVersion",
    "contentSyncBaselineTokensVersion",
    "radRatingTokensVersion",
    "daemonicRadiationTokensVersion",
    "machineImmunitiesTokensVersion",
    "retinalDisplayMarkTokensVersion",
    "drugAddictionFieldsTokensVersion",
    "diseaseActiveTokensVersion",
    "diseaseActiveAllTokensVersion",
    "plagueMarineRotTokensVersion",
    "hominisFrameTokensVersion",
    "traitShieldsTokensVersion",
    "pactDisorderGrantTokensVersion",
    "valourOwnTokensVersion",
    "noosphereConnectTokensVersion",
    "techPackFlagsTokensVersion",
    "gearPackFlagsTokensVersion",
    "integralWeaponModsTokensVersion",
    "legacyDynamicBonusTokensVersion",
    "ritualFailureKindTokensVersion",
    "vehicleWeaponRangeTokensVersion",
    "darkSoulFearTokensVersion",
    "warpGiftedRatingTokensVersion",
    "strangeTechniqueEffectTokensVersion",
    "drugAddictionFlagTokensVersion"
  ]) {
    game.settings.register("warhammer-dbc", key, { scope: "world", config: false, type: Number, default: 0 });
  }

  // Лимит пути токена за Ход (wdbc-l2urs, решение владельца 24.10.2026:
  // блокировать, не предупреждать). Действует только в начатом бою на Ходу
  // самого токена и только для перетаскивания/клавиш игрока; ГМа, принудительные
  // сдвиги, телепорт, вне боя — не трогает (module/combat/path-limit.mjs).
  game.settings.register("warhammer-dbc", PATH_LIMIT_SETTING, {
    name: "Лимит пути за Ход в бою",
    hint: "Токен не уйдёт дальше, чем позволяют объявленные Действия Движения за Ход "
      + "(Полудвижение SPD×1, Полное ×2, Натиск ×3, Бег ×6…), а у Сквата с Надёжной Поступью — "
      + "не дальше 3×SPD пешком. «Мягкий»: пока Движение не объявлено, доступно Полудвижение. "
      + "«Строгий»: без объявленного Движения ходить нельзя. ГМ не блокируется; принудительные "
      + "сдвиги и телепорт проходят всегда. Снять лимит одному персонажу — пункт «Лимит пути» "
      + "в меню Движения токена (только ГМ).",
    scope: "world", config: true, type: String, default: PATH_LIMIT_DEFAULT,
    choices: {
      off:    "Выключен",
      soft:   "Мягкий: без объявления — Полудвижение",
      strict: "Строгий: без объявления ходить нельзя"
    }
  });

  // Настройка: голод, жажда и сон по Календарю (core-11 п.1.1; Сергей, К-11.1:
  // «включаются настройкой мира, чтобы Мастер мог их отключать»). Умолчание —
  // включено, как в книге. Выключено — часы потребностей молчат
  // (combat/vital-hazards.mjs::vitalHazardsClock), кнопки «Поесть/Попить/Поспать»
  // и стадии на листе работают как раньше.
  game.settings.register("warhammer-dbc", VITAL_HAZARDS_SETTING, {
    name: "Голод, жажда и сон по Календарю",
    hint: "Сутки без еды, воды и сна сами дают тест T по книге: провал — урон в Характеристики, "
      + "Усталость, которую не снять, пока персонаж не поест, не попьёт или не выспится. "
      + "Выключите, если ведёте потребности сами.",
    scope: "world", config: true, type: Boolean, default: true
  });

  // Настройка: убрать серую рамку у заметок-пинов на сцене.
  game.settings.register("warhammer-dbc", "hideNoteFrame", {
    name: "Заметки сцены без рамки",
    hint: "Убирает серую подложку-рамку у иконок заметок (журнал-пинов) на карте.",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => { try { canvas?.notes?.placeables?.forEach(n => n.draw()); } catch (e) {} }
  });

  // Настройка: личный вид листов — с обшивкой «Инфопланшет» или без неё
  // (wdbc-3wwe). Тема (когитатор/пергамент) и содержимое листа не меняются —
  // снимается только декоративный корпус, см. applyHousingMode ниже.
  game.settings.register("warhammer-dbc", "sheetHousing", {
    name: "Вид листов",
    hint: "«Инфопланшет» — металлический корпус когитатора вокруг листа: заклёпки по углам, шильдик с лампами, ободок экрана, нижняя решётка. «Классический» — тот же лист без этого оформления. Настройка личная: у каждого игрока своя, чужие листы она не меняет.",
    scope: "client", config: true, type: String, default: "cog",
    choices: { cog: "Инфопланшет", classic: "Классический" },
    onChange: () => applyHousingMode()
  });

  // Версия разложенных по папкам компендиумов (одноразовая миграция раскладки)
  game.settings.register("warhammer-dbc", "packFoldersVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия проставленных хватов рукопашному оружию (одноразовая миграция)
  game.settings.register("warhammer-dbc", "weaponGripsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия чистки остатков старой системы Органов Геносемени (одноразовая)
  game.settings.register("warhammer-dbc", "geneSeedCleanupVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия чистки задвоенных носителей Родного мира/Предсказания (wdbc-gbpe, одноразовая)
  game.settings.register("warhammer-dbc", "duplicateOriginCleanupVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия перевода Корпусов кораблей на тип shipHull (одноразовая)
  game.settings.register("warhammer-dbc", "shipHullsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия дополнения effects встроенных Черт техники (одноразовая)
  game.settings.register("warhammer-dbc", "vehicleTraitEffectsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия инверсии знака Мод. характеристик (было «Урон», вычиталось; одноразовая)
  game.settings.register("warhammer-dbc", "charDamageSignVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия довыдачи цен Техночудес вложенным копиям у существующих акторов (одноразовая)
  game.settings.register("warhammer-dbc", "techPowerCostsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия простановки «надето» носимому снаряжению существующих акторов (одноразовая, wdbc-9h7g)
  game.settings.register("warhammer-dbc", "gearEquippedVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия простановки вросшего оружия Дару «Рука-Пушка» (одноразовая, wdbc-vkt)
  game.settings.register("warhammer-dbc", "gunArmSourceVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия правки Размера Геносемени легиона у уже созданных Черт (одноразовая, wdbc-nesq)
  game.settings.register("warhammer-dbc", "legionGeneSeedSizeVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия доливки книжных Доступности/вариантов Best.Q биоимплантам, выданным
  // до PR #452 (одноразовая, wdbc-wc3)
  game.settings.register("warhammer-dbc", "implantAvailabilityVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия довыдачи носителей Механики Стремлениям, выбранным до автоматизации (одноразовая)
  game.settings.register("warhammer-dbc", "aspirationGrantsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия довыдачи aptSource Миньонам Хаоса, купленным до привязки цены к Характеристике группы (одноразовая)
  game.settings.register("warhammer-dbc", "minionAptSourceVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия правки ActiveEffect Предсказания «Ты рождён для войны» у уже
  // применённых копий — снятая альтернатива «Т» и знак Int/Fel (одноразовая, wdbc-7ba)
  game.settings.register("warhammer-dbc", "bornForWarFixVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия снятия запечённой надбавки брони у уже выданных копий Черты
  // «Закалённые Варпом Латы» — теперь это броня-замена, пол держит код
  // (одноразовая, приём стопки #478-#481)
  game.settings.register("warhammer-dbc", "warpforgedPlateFixVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия проставления Рейтинга у уже выданных копий Черты «Проворный» —
  // штраф атакующим теперь считается от Рейтинга Черты, а не от Ag.b цели
  // (одноразовая, приёмка стопки #482-#504, wdbc-b079)
  game.settings.register("warhammer-dbc", "nimbleRatingVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия проставления угла обзора 210° старым акторам и токенам сцен —
  // хук preCreateActor ставит его только новым (одноразовая, wdbc-bjy1.6)
  game.settings.register("warhammer-dbc", "sightAngleVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия восстановления строк-ключей (свойства брони и т.п.), потерянных
  // схемой ArrayField(ObjectField) (одноразовая, wdbc-x1nz.2.81)
  game.settings.register("warhammer-dbc", "stringListRestoreVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия записи потери конечностей по сторонам (system.lostLimbs) у уже
  // покалеченных — прежние conditions.lostX схема вычищает (приёмка #518-#526)
  game.settings.register("warhammer-dbc", "limbLossSidesVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия простановки рейтинга Рад (X) радиевому оружию, выданному до
  // правки пака 02.10.2026 (одноразовая, rad-x-956a)
  game.settings.register("warhammer-dbc", "radRatingVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия дописывания иммунитетов к радиации, ядам и болезням копиям Черты
  // Daemonic на акторах (одноразовая, daemonic-46e0; сейчас 2 — яды и болезни)
  game.settings.register("warhammer-dbc", "daemonicRadiationVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия дописывания иммунитетов тела (яды, болезни, вакуум, удушье,
  // температура, лекарства) копиям Черты Машина на акторах (ревью 01.12).
  game.settings.register("warhammer-dbc", "machineImmunitiesVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия закрепления режима цен мира и пересчёта цен Продвижения после
  // сверки «Склонности» 04.10.2026 (одноразовая, migrations/advance-pricing-baseline.mjs)
  game.settings.register("warhammer-dbc", "advancePricingBaselineVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия простановки метки встроенного ретинального дисплея броне, маскам и
  // имплантам, выданным до правки пака 02.10.2026 (одноразовая, task-9b5f)
  game.settings.register("warhammer-dbc", "retinalDisplayMarkVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия доливки полей Зависимости наркотикам, выданным до правки пака
  // 25.10.2026 (комбинированный тест, штраф без дозы; одноразовая, wdbc-gyqf2)
  game.settings.register("warhammer-dbc", "drugAddictionFieldsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия включения («действует») уже выданных болезней с записями Конструктора:
  // с 25.10.2026 болезнь действует только когда включена (одноразовая, wdbc-dbveg)
  game.settings.register("warhammer-dbc", "diseaseActiveVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия включения ВСЕХ уже выданных болезней (в т.ч. без механики): Чумной
  // Пастырь считает заражёнными только действующие (одноразовая, task-3ab7)
  game.settings.register("warhammer-dbc", "diseaseActiveAllVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия выдачи Гнили Нургла уже созданным Чумным Десантникам (одноразовая, wdbc-jb0zt)
  game.settings.register("warhammer-dbc", "plagueMarineRotVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия сверки встроенных щитов Черт (щит-купол Облитератора, Sahara 576-51a6)
  game.settings.register("warhammer-dbc", "traitShieldsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия выдачи «Фрейма Хоминис» уже созданным Электрожрецам (Sahara 588-551f)
  game.settings.register("warhammer-dbc", "hominisFrameVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия выдачи расстройств Пактов уже взявшим Черту Пакта (одноразовая, ревью #581)
  game.settings.register("warhammer-dbc", "pactDisorderGrantVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия отметки «своё снаряжение» у уже играющих Кузнецов Крови (приёмка #597)
  game.settings.register("warhammer-dbc", "valourOwnVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия включения тумблера Ноосферы у техножрецов (core-7 п.4)
  game.settings.register("warhammer-dbc", "noosphereConnectVersion", {
    scope: "world", config: false, type: Number, default: 0
  });
  // Версия переноса автоматики Техночудес (пачка Ж) на выданные копии
  game.settings.register("warhammer-dbc", "techPackFlagsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });
  // Версия переноса флагов автоматики снаряжения/инструментов/боеприпасов на выданные копии (тред Кода #24)
  game.settings.register("warhammer-dbc", "gearPackFlagsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });
  // Версия возврата встроенных модов купленному оружию (595-r0, возврат QA 01.12)
  game.settings.register("warhammer-dbc", "integralWeaponModsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия переноса бонуса Оружия Наследия из профиля в атаку (core-8 п.2.1)
  game.settings.register("warhammer-dbc", "legacyDynamicBonusVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия проставления вида Цены Ошибки ритуалам на листах (core-8 п.1.1)
  game.settings.register("warhammer-dbc", "ritualFailureKindVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия исправления вдвое заниженной дальности орудий техники (Sahara «30»)
  game.settings.register("warhammer-dbc", "vehicleWeaponRangeVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия замены Черты «Страх (1)» Тёмной Души на +1 к Страху (core-10 п.9)
  game.settings.register("warhammer-dbc", "darkSoulFearVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия включения Рейтинга у выданных копий «Одарённого Варпом» (приёмка #597)
  game.settings.register("warhammer-dbc", "warpGiftedRatingVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия снятия общего ActiveEffect «+1 Реакция» у Странной Техники (одноразовая, Sahara 3-8dc5):
  // теперь отдельный пул «странных» атак
  game.settings.register("warhammer-dbc", "strangeTechniqueEffectVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия переноса зависимости от наркотиков из поля предмета в флаг актора
  // (одноразовая, task-9717)
  game.settings.register("warhammer-dbc", "drugAddictionFlagVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Столица протектората Вольного Торговца (id актёра-системы)
  game.settings.register("warhammer-dbc", "protectorateCapital", {
    scope: "world", config: false, type: String, default: ""
  });
  // Династия игрока-ВТ (отображается на его планетах как владение)
  game.settings.register("warhammer-dbc", "playerDynasty", {
    scope: "world", config: false, type: String, default: ""
  });
  game.settings.register("warhammer-dbc", "dynastyCrest", {  // путь к картинке герба
    scope: "world", config: false, type: String, default: ""
  });
  game.settings.register("warhammer-dbc", "dynastyMotto", {  // девиз
    scope: "world", config: false, type: String, default: ""
  });
  // Список известных династий Вольных Торговцев (для выбора при генерации)
  game.settings.register("warhammer-dbc", "dynasties", {
    scope: "world", config: false, type: Array, default: []
  });
  // Дефолтный сектор и список регионов для систем
  game.settings.register("warhammer-dbc", "defaultSector", {
    scope: "world", config: false, type: String, default: ""
  });
  game.settings.register("warhammer-dbc", "regions", {
    scope: "world", config: false, type: Array, default: []
  });
  // Прочие траты протектората (ручные): { resKey: amount }
  game.settings.register("warhammer-dbc", "protectorateOtherCosts", {
    scope: "world", config: false, type: Object, default: {}
  });
  // Контракты протектората: [{ id, name, cost: {resKey: amount}, gain: "услуги/текст" }]
  game.settings.register("warhammer-dbc", "protectorateContracts", {
    scope: "world", config: false, type: Array, default: []
  });
  // Имперская дата: эпоха/деления суток/контрольный номер. Своя форма через
  // Dialog (openCalendarSettings) — не через generic-меню настроек.
  game.settings.register("warhammer-dbc", "imperialCalendar", {
    scope: "world", config: false, type: Object, default: DEFAULT_CALENDAR_CONFIG,
    onChange: () => { try { refreshCalendarWidget(); } catch (e) {} }
  });
  // Авто-течение времени (Старт/Пауза + множитель скорости) — тикает в
  // клиенте ГМа, см. initTimeFlow()/timeFlowState() в imperial-calendar.mjs.
  game.settings.register("warhammer-dbc", "timeFlow", {
    scope: "world", config: false, type: Object, default: { running: false, speed: 1 },
    onChange: () => { try { refreshCalendarWidget(); } catch (e) {} }
  });

  // Нексус Сцен: именованные группы сцен + общая Завеса группы.
  // [{ id, name, color, order, sceneIds:[], veil:{...} }]
  game.settings.register("warhammer-dbc", "sceneGroups", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => {
      try { refreshSceneNexus(); } catch (e) {}
      try { refreshVeilOverlay(); } catch (e) {}
      try { refreshVeilWindow(); } catch (e) {}
      try { refreshEnvWidget(); } catch (e) {}
      try { refreshSceneSettings(); } catch (e) {}
    }
  });

  // Голографические зелёные иконки заметок (для звёздных карт).
  try {
    const base = "systems/warhammer-dbc/assets/map-icons/";
    foundry.utils.mergeObject(CONFIG.JournalEntry.noteIcons, {
      "Голо · Система":    base + "system.svg",
      "Голо · Звезда":     base + "star.svg",
      "Голо · Планета":    base + "planet.svg",
      "Голо · Станция":    base + "station.svg",
      "Голо · Аномалия":   base + "anomaly.svg",
      "Голо · Флот":       base + "fleet.svg",
      "Голо · Точка":      base + "waypoint.svg",
      "Игроки · Золото":   base + "player-gold.svg",
      "Игроки · Красный":  base + "player-red.svg",
      "Игроки · Синий":    base + "player-blue.svg",
      "Игроки · Зелёный":  base + "player-green.svg"
    });
  } catch (e) { console.warn("warhammer-dbc | noteIcons", e); }
});

/* Личная настройка «Вид листов» (wdbc-3wwe): «Классический» снимает с листов
   декоративную обшивку «Инфопланшет» — металлический корпус, заклёпки-черепа,
   шильдик с лампами, ободок экрана и нижнюю решётку. Класс вешается на <body>,
   а не на корень каждого листа: обшивку показывают семь разных классов листов
   (character/minion/daemon/demonPrince через общий .cog-frame + squad/wh-horde/
   vehicle/ship/formation/star-system напрямую), и один выключатель снаружи
   дешевле, чем маркер в каждом из них. Стили — styles/sheets/actor-housing.css,
   блок «Классический вид». */
function applyHousingMode() {
  try {
    const classic = game.settings.get("warhammer-dbc", "sheetHousing") === "classic";
    document.body.classList.toggle("wh-classic-ui", classic);
  } catch (e) { /* до ready настройки может ещё не быть */ }
}
Hooks.once("ready", applyHousingMode);

// Диагональ на тактической карте (wdbc-x1nz.2, стр. 31): «2 клетки по
// диагонали = 3м» — один раз, только ГМ, чинит настройку мира core.
// gridDiagonals на книжный APPROXIMATE, если она ещё нигде не трогалась и
// осталась на старом дефолте ядра EQUIDISTANT. Дальше настройку не трогает
// никогда, см. module/combat/tactical-map.mjs::applyBookDiagonalDefaultOnce.
Hooks.once("ready", () => applyBookDiagonalDefaultOnce());

// core.tokenAutoRotate — см. warhammer-dbc.mjs::applyTokenAutoRotateDefaultOnce
// чуть ниже по файлу (тот же once-только-ГМ принцип, что и у диагонали выше).
Hooks.once("ready", () => applyTokenAutoRotateDefaultOnce());

// Прямой переход с заметки-пина звёздной системы на лист актёра (минуя журнал).
// Срабатывает ТОЛЬКО если у журнала заметки выставлен наш флаг systemActorUuid —
// обычные журналы открываются как прежде.
Hooks.once("setup", () => {
  try {
    const NoteCls = foundry.canvas?.placeables?.Note ?? globalThis.Note;
    if (!NoteCls?.prototype?._onClickLeft2) return;
    const orig = NoteCls.prototype._onClickLeft2;
    NoteCls.prototype._onClickLeft2 = function (event) {
      try {
        const uuid = this.document?.entry?.getFlag?.("warhammer-dbc", "systemActorUuid");
        if (uuid) {
          fromUuid(uuid).then(a => a?.sheet?.render(true)).catch(() => {});
          return;
        }
      } catch (e) { /* падаем к обычному поведению журнала */ }
      return orig.call(this, event);
    };
  } catch (e) { console.warn("warhammer-dbc | note→actor patch", e); }
});

// Заметки сцены: убираем серую подложку (по настройке) и держим название всегда видимым (по флагу).
function _whNoteAlways(note) {
  try { return !!note?.document?.getFlag?.("warhammer-dbc", "alwaysShowLabel"); } catch (e) { return false; }
}
// Включает постоянный показ названия и убирает обводку (stroke) у текста ярлыка.
function _whStyleLabel(note) {
  const t = note?.tooltip;
  if (!t) return;
  t.visible = true; t.renderable = true;
  if (t.style && t.style.strokeThickness !== 0) {
    t.style.strokeThickness = 0; t.style.stroke = null;
    if (t.style.dropShadow !== undefined) t.style.dropShadow = false;
    try { t.updateText?.(false); } catch (e) {}   // принудительно перерисовать текст без обводки
  }
}
Hooks.on("drawNote", (note) => {
  try {
    if (game.settings.get("warhammer-dbc", "hideNoteFrame")) {
      const ci = note.controlIcon;
      if (ci) {
        if (ci.bg) { try { ci.bg.clear(); } catch (e) {} ci.bg.visible = false; }
        if (ci.border) ci.border.visible = false;
      }
    }
    if (_whNoteAlways(note)) _whStyleLabel(note);
  } catch (e) {}
});
// Не прятать название при уводе курсора, если включено «всегда показывать».
Hooks.on("hoverNote", (note, hovered) => {
  try { if (!hovered && _whNoteAlways(note)) _whStyleLabel(note); } catch (e) {}
});
// Главное: после каждой перерисовки заметки заново включаем видимость названия и убираем обводку,
// иначе Foundry прячет ярлык (показ только при наведении) и возвращает stroke.
Hooks.on("refreshNote", (note) => {
  try { if (_whNoteAlways(note)) _whStyleLabel(note); } catch (e) {}
});
// При обновлении заметки перерисовываем её (чтобы галочка применилась сразу).
Hooks.on("updateNote", (doc) => {
  try { doc.object?.draw?.(); } catch (e) {}
});

// Добавляем в окно настройки заметки галочку «Всегда показывать название».
Hooks.on("renderNoteConfig", (app, html) => {
  try {
    const root = (html instanceof HTMLElement) ? html : (html?.[0] || html);
    if (!root || !root.querySelector) return;
    if (root.querySelector('[name="flags.warhammer-dbc.alwaysShowLabel"]')) return;
    const checked = app?.document?.getFlag?.("warhammer-dbc", "alwaysShowLabel") ? "checked" : "";
    const grp = document.createElement("div");
    grp.className = "form-group";
    grp.innerHTML = `<label>Всегда показывать название</label>
      <div class="form-fields"><input type="checkbox" name="flags.warhammer-dbc.alwaysShowLabel" ${checked}/></div>`;
    const form = root.querySelector("form") || root;
    const anchor = form.querySelector('[name="textAnchor"]')?.closest(".form-group");
    if (anchor) anchor.after(grp); else form.appendChild(grp);
    app.setPosition?.({ height: "auto" });
  } catch (e) { console.warn("warhammer-dbc | renderNoteConfig", e); }
});

// Регистрируем hooks
registerHooks();

// Кнопка «Начать создание персонажа» в панели «Актёры» (apps/character-start.mjs):
// с неё начинается новый персонаж — с выбора Уровня стартовой игры.
registerCharacterStartButton();

// ── Сокет: посадка игрока в чужую технику через активного ГМа ─────────────────
// Игрок не может обновлять актора-технику, которым не владеет. Клиент игрока
// шлёт запрос, активный ГМ применяет его — но только если игрок сажает/высаживает
// персонажа, которым владеет, и не добавляет/не удаляет сами места.

Hooks.once("ready", () => {
  // Проверка: набор мест не изменён, а любое изменение занятости касается
  // только персонажа, которым владеет запросивший игрок.
  const _validSeatChange = (before, next, requester) => {
    const ids = arr => arr.map(s => s.id).sort().join(",");
    if (ids(before) !== ids(next)) return false;
    const byId = new Map(before.map(s => [s.id, s]));
    const owns = (u) => {
      if (!u) return true;
      try { const d = fromUuidSync(u); const a = d?.actor ?? d; return !!a?.testUserPermission(requester, "OWNER"); }
      catch (e) { return false; }
    };
    for (const s of next) {
      const oldU = (byId.get(s.id)?.uuid) || "", newU = s.uuid || "";
      if (oldU === newU) continue;
      if (!owns(oldU) || !owns(newU)) return false;
    }
    return true;
  };

  // Отряд: в отличие от мест техники, состав можно пополнять и сокращать, но
  // только своими персонажами. Любая правка чужой строки состава или чужого
  // поста (Лидер/Командир/Координатор) — отказ.
  const _validSquadChange = (before, next, requester) => {
    const owns = (u) => {
      if (!u) return false;
      try { const d = fromUuidSync(u); const a = d?.actor ?? d; return !!a?.testUserPermission(requester, "OWNER"); }
      catch (e) { return false; }
    };

    // Посты: изменившийся слот должен касаться только своего персонажа.
    for (const key of ["leader", "commander", "coordinator"]) {
      const oldU = before.posts?.[key]?.uuid || "", newU = next.posts?.[key]?.uuid || "";
      if (oldU === newU) continue;
      if (oldU && !owns(oldU)) return false;
      if (newU && !owns(newU)) return false;
    }

    // Состав: добавленные и удалённые строки — только свои акторы.
    const beforeById = new Map((before.members || []).map(m => [m.id, m]));
    const nextById   = new Map((next.members   || []).map(m => [m.id, m]));
    for (const [id, m] of beforeById) {
      if (!nextById.has(id) && !owns(m.uuid)) return false;          // чужого не выгнать
    }
    for (const [id, m] of nextById) {
      const old = beforeById.get(id);
      if (!old) { if (!owns(m.uuid)) return false; continue; }        // чужого не привести
      // Существующая строка: править её (uuid, заметку, отметку Морали) может
      // только владелец этого персонажа.
      if (JSON.stringify(old) !== JSON.stringify(m) && !owns(old.uuid)) return false;
    }
    return true;
  };

  game.socket.on("system.warhammer-dbc", async (data) => {
    try {
      // Баннер Сессии/Сцены — у ВСЕХ клиентов (не только у активного ГМа).
      if (data.action === "sessionSceneBanner") { showFateTurnBanner(data.text, { fontFamily: data.fontFamily }); return; }
      // Ответ Мастера на просьбу завести персонажа: лист и Мастер создания
      // открываются у того, кто просил, — остальные это сообщение пропускают.
      if (data.action === "characterStarted") {
        if (data.userId !== game.user.id) return;
        const actor = await fromUuid(data.uuid).catch(() => null);
        if (actor) await openStartedCharacter(actor);
        return;
      }
      // Встречный тест приёма (wdbc-x1nz.2.73): противник бросил — эффект
      // исполняет клиент того, кто бросал приём (там живёт его onSuccess).
      if (data.action === "contestResolved") {
        if (data.userId !== game.user.id) return;
        const { runContestOutcome } = await import("./module/combat/opposed-contest.mjs");
        await runContestOutcome(data);
        return;
      }
      // Согласие Хориста (Психический Хор, вариант Б): вопрос владельцу и ответ Хормейстеру.
      if (data.action === "choirConsentAsk") { (await import("./module/combat/choir-consent.mjs")).onChoirConsentAsk(data); return; }
      if (data.action === "choirConsentAnswer") { (await import("./module/combat/choir-consent.mjs")).onChoirConsentAnswer(data); return; }
      if (data.action === "choirConsentMirror") { (await import("./module/combat/choir-consent.mjs")).onChoirConsentMirror(data); return; }
      if (data.action === "choirConsentSkip") { (await import("./module/combat/choir-consent.mjs")).onChoirConsentSkip(data); return; }
      if (game.user !== game.users.activeGM) return;      // применяет ровно один ГМ
      const requester = game.users.get(data?.userId);
      if (!requester) return;

      // Правка командования чужого документа (Отряд, подчинённый) — с клиента
      // без прав; module/combat/command-state.mjs::updateOrRelay.
      if (data.action === "commandUpdate") {
        await applyRelayedCommandUpdate(data);
        return;
      }
      // Вырубание (Takedown): игрок сбивает с ног чужую цель — писать в неё
      // может только ГМ; module/combat/takedown.mjs::applyTakedownRelay.
      if (data.action === "takedownKnockdown") {
        const { applyTakedownRelay } = await import("./module/combat/takedown.mjs");
        await applyTakedownRelay(data, requester);
        return;
      }
      // Захват, Повал, Жокей, Удушение, Вдохновить Гнев: запись в чужого
      // актора-цель; combat/gm-relay.mjs сверяет список полей и владение
      // инициатором (Sahara riding-the-momentum).
      if (data.action === "targetActorWrite") {
        const { applyTargetWriteRelay } = await import("./module/combat/gm-relay.mjs");
        await applyTargetWriteRelay(data, requester);
        return;
      }
      // Пироман: игрок поджёг укрытия под шаблоном огнемёта — зоны сцены правит
      // только ГМ; combat/burning-cover.mjs::applyBurningCovers сама проверяет, что это Укрытия.
      // Шаблон Техночуда (пачка Ж): Region с поведением создаёт только ГМ — regions/tech-zone.mjs сверяет владение и I.b.
      // Стены (combat/wall-pass.mjs): проём после «Сквозь стены» — дыра Ключа от Всех Дверей или дверь Псалма; сверяет ГМ.
      // Засечение чужой психосилы и Ока Мщения (combat/psy-detect.mjs): шёпоты пишет ГМ, сверяя владение.
      if (data.action === "psyDetect") {
        const { applyPsyDetectRelay } = await import("./module/combat/psy-detect.mjs");
        await applyPsyDetectRelay(data, requester);
        return;
      }
      if (data.action === "wallCut") {
        const { applyWallCut } = await import("./module/combat/wall-pass.mjs");
        await applyWallCut(data, requester);
        return;
      }
      // Дым на стрелке/носителе (Выхлопной Тормоз, Выгорающий Банк, Кадило) — Region с поведением ставит ГМ.
      if (data.action === "smokeZonePlace") {
        const { createSmokeZone } = await import("./module/regions/difficult-terrain.mjs");
        await createSmokeZone(data.shape, String(data.name || "Дым").slice(0, 80), { sceneId: data.sceneId });
        return;
      }
      if (data.action === "glimmerCloudClear") {
        const { clearGlimmerZone } = await import("./module/combat/glimmerstone.mjs");
        await clearGlimmerZone(data);
        return;
      }
      // Стоящие зоны психосил (combat/psy-fields.mjs).
      if (data.action === "psyZone") {
        await (await import("./module/combat/psy-fields.mjs")).applyPsyZone(data, requester);
        return;
      }
      if (data.action === "terrainZonePlace") {
        const { createTerrainZone } = await import("./module/regions/difficult-terrain.mjs");
        await createTerrainZone(data.shape, data.extraMod, data.name, { sceneId: data.sceneId });
        return;
      }
      if (data.action === "caltropsZonePlace") {
        const { createCaltropsZone } = await import("./module/regions/difficult-terrain.mjs");
        await createCaltropsZone(data.shape, data.name, { sceneId: data.sceneId });
        return;
      }
      if (data.action === "techZonePlace") {
        const { createTechZone } = await import("./module/regions/tech-zone.mjs");
        await createTechZone(data, requester);
        return;
      }
      if (data.action === "extinguishCovers") {
        const { extinguishCoversRelay } = await import("./module/combat/extinguisher.mjs");
        await extinguishCoversRelay(data);
        return;
      }
      if (data.action === "removeLingerZones") {
        // Наниты отключены оператором-игроком: зоны удаляет активный ГМ.
        const { removeLingerRegionsRelay } = await import("./module/regions/linger-zone.mjs");
        await removeLingerRegionsRelay(data);
        return;
      }
      if (data.action === "burnCovers") {
        const { applyBurningCovers } = await import("./module/combat/burning-cover.mjs");
        await applyBurningCovers(data);
        return;
      }
      if (data.action === "inspiringPresenceSpend") {
        // Вдохновляющее Присутствие (Чемпион): союзник тратит Очко чужого
        // Чемпиона — module/combat/inspiring-presence.mjs сверяет Черту,
        // Очко и владение перебрасывающим.
        const { applyInspiringSpendRelay } = await import("./module/combat/inspiring-presence.mjs");
        await applyInspiringSpendRelay(data, requester);
        return;
      }
      if (data.action === "inspiringPresenceRefund") {
        // За Гранью Человека оставил первый результат переброса за Очко Чемпиона —
        // Очко возвращается Чемпиону (Sahara 596-r13); проверки — combat/inspiring-presence.mjs.
        const { applyInspiringRefundRelay } = await import("./module/combat/inspiring-presence.mjs");
        await applyInspiringRefundRelay(data, requester);
        return;
      }
      if (data.action === "angelHuntersSpend") {
        // Охотники на Ангелов (Йигори): переброс стаи — сосед тратит чужой
        // переброс; combat/angel-hunters.mjs сверяет Черту и владение.
        const { applyAngelHuntersSpendRelay } = await import("./module/combat/angel-hunters.mjs");
        await applyAngelHuntersSpendRelay(data, requester);
        return;
      }
      if (data.action === "veilShift") {
        // Отвращение Варпа от игрока (module/apps/ritual-cast.mjs,
        // defaultVeilShiftFn) — у не-ГМ veilShift() тихо не срабатывает,
        // сдвиг сцены применяет активный ГМ.
        const delta = Number(data.delta);
        if (!Number.isFinite(delta) || !delta) return;
        await veilShift(delta, String(data.note ?? "").slice(0, 200));
        return;
      }
      if (data.action === "summonDemon") {
        // Токен призванного демона (module/apps/demon-summon.mjs) — игрок не
        // читает Бестиарий (ownership.PLAYER:"NONE"), поиск по имени и
        // создание Актора/Токена делает активный ГМ. asMinion (wdbc-1rno) —
        // призванный сразу привязывается Миньоном без слота к ритуалисту.
        const res = await spawnDemonOnScene(String(data.name ?? "").slice(0, 200), data.ritualistUuid || "",
          { asMinion: !!data.asMinion, veilThinner: !!data.veilThinner, startDestabilize: data.startDestabilize === "vessel" ? "vessel" : !!data.startDestabilize,
            budget: ["vilest", "host"].includes(data.budget) ? data.budget : "",
            successes: Math.max(0, Math.min(30, Number(data.successes) || 0)),
            demonUuid: String(data.demonUuid ?? ""), hostile: !!data.hostile,
            immuneSuccesses: Math.max(0, Math.min(30, Number(data.immuneSuccesses) || 0)) });
        if (!res.ok) console.warn("Warhammer DBC | Призыв демона:", res.reason);
        return;
      }
      if (data.action === "horrorSplit") {
        // Разделение Ужасов (module/combat/horror-split.mjs): Бестиарий скрыт от
        // игрока — меньших Ужасов создаёт ГМ.
        const { spawnHorrorSplit } = await import("./module/combat/horror-split.mjs");
        const res = await spawnHorrorSplit(String(data.actorUuid ?? ""), Math.min(3, Math.max(1, Number(data.count) || 2)), String(data.into ?? "").slice(0, 100));
        if (!res.ok) console.warn("Warhammer DBC | Разделение Ужасов:", res.reason);
        return;
      }
      if (data.action === "psyCreature") {
        // Существо психосилы (combat/psy-creatures.mjs): просящий обязан владеть псайкером.
        const { spawnPsyCreature } = await import("./module/combat/psy-creatures.mjs");
        const power = await fromUuid(String(data.itemUuid ?? "")).catch(() => null);
        if (!power?.actor || !(requester?.isGM || power.actor.testUserPermission?.(requester, "OWNER"))) return;
        const res = await spawnPsyCreature(power.uuid, data.spec ?? {});
        if (!res.ok) console.warn("Warhammer DBC | Призыв психосилы:", res.reason);
        return;
      }
      if (data.action === "createTwinDemon") {
        // Лист демона Двойного Духа (module/apps/twin-spirit.mjs) — тот же приём,
        // что summonDemon: копию из скрытого Бестиария создаёт ГМ. Просящий
        // обязан владеть хостом.
        const { createTwinDemonSheet } = await import("./module/apps/twin-spirit.mjs");
        const host = await fromUuid(String(data.hostUuid ?? "")).catch(() => null);
        if (!host || !(requester?.isGM || host.testUserPermission?.(requester, "OWNER"))) return;
        const res = await createTwinDemonSheet(host);
        if (!res.ok) console.warn("Warhammer DBC | Лист демона:", res.reason);
        return;
      }
      if (data.action === "createGolem") {
        // Голем Рубрики (Повелитель Големов, module/combat/rubric-sorcerer.mjs) — тот же приём, что summonDemon:
        // Бестиарий скрыт от игрока, актора-Миньона и токен создаёт активный ГМ по плану из диалога игрока.
        const res = await spawnGolem(data.plan ?? {}, { requester });
        if (!res.ok) console.warn("Warhammer DBC | Голем Рубрики:", res.reason);
        return;
      }
      if (data.action === "summonHunterHound") {
        // Загонщик/The Hunter (wdbc-1rno, Кхорн) — тот же приём, что
        // summonDemon выше: Бестиарий скрыт от игрока, спавн+метка+синк
        // инициативы делает активный ГМ (module/combat/the-hunter.mjs).
        const res = await spawnHunterHound(String(data.championUuid ?? ""), String(data.itemId ?? ""));
        if (!res.ok) console.warn("Warhammer DBC | Загонщик:", res.reason);
        return;
      }
      if (data.action === "summonWormSwarm") {
        // Повелитель Червей (combat/worm-master.mjs): Рой из Бестиария ставит ГМ. Просящий
        // обязан владеть Повелителем; предел Роёв и Раны ГМ сверяет сам.
        const { spawnWormSwarm } = await import("./module/combat/worm-master.mjs");
        const master = await fromUuid(String(data.masterUuid ?? "")).catch(() => null);
        if (!master || !(requester?.isGM || master.testUserPermission?.(requester, "OWNER"))) return;
        const res = await spawnWormSwarm(master.uuid, data.bonusWounds);
        if (!res.ok) console.warn("Warhammer DBC | Повелитель Червей:", res.reason);
        return;
      }
      if (data.action === "dismissWormSwarms") {
        // Повелитель Червей: рассеять Рои (удалить их токены и акторов) может только ГМ.
        const { dismissWormSwarms } = await import("./module/combat/worm-master.mjs");
        const master = await fromUuid(String(data.masterUuid ?? "")).catch(() => null);
        if (!master || !(requester?.isGM || master.testUserPermission?.(requester, "OWNER"))) return;
        await dismissWormSwarms(master);
        return;
      }
      if (data.action === "spawnSundering") {
        // Sundering/Разделение (wdbc-1rno, Тзинч) — тот же приём: клон САМОГО
        // умирающего персонажа требует прав ГМа на Actor.create, спавн+метки+
        // синхронизацию инициативы делает активный ГМ (module/combat/sundering.mjs).
        const res = await spawnSunderingCopies(String(data.championUuid ?? ""));
        if (!res.ok) console.warn("Warhammer DBC | Разделение:", res.reason);
        return;
      }
      if (data.action === "bindArmigerWeapon") {
        // Демон-Оруженосец в оружие (module/apps/armiger-weapon.mjs, wdbc-1rno
        // шаг D) — тот же приём: реальный Inf демона узнаётся из скрытого от
        // игрока Бестиария, связывание пишет активный ГМ.
        const res = await bindArmigerWeapon(data.weaponUuid, String(data.demonName ?? "").slice(0, 200), data.god || "undivided");
        if (!res.ok) console.warn("Warhammer DBC | Демон-Оруженосец в оружие:", res.reason);
        return;
      }
      if (data.action === "bindDemonMount") {
        // Демон-скакун Рыцаря Бога в скакуна/технику (module/apps/demon-mount.mjs,
        // wdbc-1rno) — тот же приём: Inf демона узнаётся из скрытого от игрока
        // Бестиария, вселение пишет активный ГМ.
        const riderActor = data.riderUuid ? await fromUuid(data.riderUuid).catch(() => null) : null;
        const res = await bindDemonMount(data.mountUuid, riderActor, String(data.demonName ?? "").slice(0, 200), data.god || "undivided");
        if (!res.ok) console.warn("Warhammer DBC | Демон-скакун Рыцаря Бога в скакуна/технику:", res.reason);
        return;
      }
      if (data.action === "grantActorControlOwnership") {
        // Контроль чужого токена (wdbc-ux8a) — реальная передача Foundry-
        // владения, тот же relay-приём, что bindDemonMount выше. Владение —
        // GM-only поле на сервере, поэтому исполняет только активный ГМ.
        const target = await fromUuid(data.targetUuid).catch(() => null);
        if (target) await grantControlOwnership(target, data.controllerUserId);
        return;
      }
      if (data.action === "revokeActorControlOwnership") {
        const target = await fromUuid(data.targetUuid).catch(() => null);
        if (target) await revokeControlOwnership(target, data.controllerUserId);
        return;
      }
      if (data.action === "vehicleStations") {
        const veh = (await fromUuid(data.vehicleUuid))?.actor ?? await fromUuid(data.vehicleUuid);
        if (veh?.type !== "vehicle") return;
        const before = Array.isArray(veh.system.stations) ? veh.system.stations : [];
        const next   = Array.isArray(data.stations) ? data.stations : [];
        if (!_validSeatChange(before, next, requester))
          return console.warn("Warhammer DBC | Посадка (техника) отклонена.");
        await veh.update({ "system.stations": next });
      }
      else if (data.action === "shipOfficers") {
        const ship = (await fromUuid(data.shipUuid))?.actor ?? await fromUuid(data.shipUuid);
        if (ship?.type !== "ship") return;
        const before = Array.isArray(ship.system.officers) ? ship.system.officers : [];
        const next   = Array.isArray(data.officers) ? data.officers : [];
        if (!_validSeatChange(before, next, requester))
          return console.warn("Warhammer DBC | Посадка (офицер) отклонена.");
        await ship.update({ "system.officers": next });
      }
      else if (data.action === "squadRoster") {
        const sq = (await fromUuid(data.squadUuid))?.actor ?? await fromUuid(data.squadUuid);
        if (sq?.type !== "squad") return;
        const before = { posts: sq.system.posts || {}, members: Array.isArray(sq.system.members) ? sq.system.members : [] };
        const next   = { posts: data.posts || {},      members: Array.isArray(data.members) ? data.members : [] };
        if (!_validSquadChange(before, next, requester))
          return console.warn("Warhammer DBC | Изменение состава отряда отклонено.");
        await sq.update({ "system.posts": next.posts, "system.members": next.members });
      }
      else if (data.action === "formationRoster") {
        if (!isFeatureEnabled("battleBook")) return;   // подсистема выключена — запросы не применяем
        const fm = (await fromUuid(data.formationUuid))?.actor ?? await fromUuid(data.formationUuid);
        if (fm?.type !== "formation") return;
        // Тот же контроль, что у отряда: пост командира — как один «слот»,
        // приданные герои — как список, и трогать можно только своих.
        const before = {
          posts:   { leader: fm.system.posts?.commander || {}, commander: {}, coordinator: {} },
          members: Array.isArray(fm.system.attached) ? fm.system.attached : []
        };
        const next = {
          posts:   { leader: data.posts?.commander || {}, commander: {}, coordinator: {} },
          members: Array.isArray(data.attached) ? data.attached : []
        };
        if (!_validSquadChange(before, next, requester))
          return console.warn("Warhammer DBC | Изменение состава формирования отклонено.");
        await fm.update({ "system.posts": data.posts, "system.attached": next.members });
      }
      else if (data.action === "itemMechanics") {
        // Механику предмета настраивают все за столом, но писать чужой предмет
        // клиенту не дают — правка приходит сюда и ложится нашей рукой.
        const item = await fromUuid(data.uuid).catch(() => null);
        if (!(item instanceof Item) || !Array.isArray(data.groups)) return;
        await saveItemMechanics(item, data.groups);
      }
      else if (data.action === "itemUpdate") {
        // Общий релей (relayItemUpdate, module/helpers/utils.mjs) для блоков листа
        // предмета, которые обязаны работать не только у владельца — напр.
        // «Особенность комплекта» силовой брони (module/apps/armour-history.mjs).
        // В отличие от itemMechanics (пишет только через доверенный
        // saveItemMechanics), здесь клиент присылает произвольный object для
        // item.update() — без сужения путей любой подключённый клиент мог бы
        // socket-сообщением переписать ЛЮБОЕ поле ЛЮБОГО предмета в игре, а не
        // только «Особенность брони» и «Инфограждение». Сейчас все настоящие
        // вызыватели пишут только под system.history.* (armour-history.mjs,
        // item-sheet.mjs) или system.infoguard (module/apps/infoguard.mjs) —
        // разрешаем ровно эти два пути, остальное отклоняем.
        const item = await fromUuid(data.uuid).catch(() => null);
        if (!(item instanceof Item) || !data.data || typeof data.data !== "object") return;
        // + Саботаж (Талант Разбойника, combat/sabotage.mjs): игрок Клинит оружие чужого NPC —
        // ровно system.jammed = true на оружии (снять Клин тем же путём нельзя).
        const allowed = Object.keys(data.data).every(k => k === "system.history"
          || k.startsWith("system.history.") || k === "system.infoguard"
          || (k === "system.jammed" && data.data[k] === true && item.type === "weapon")
          || (k === "flags.warhammer-dbc.sabotageKnife" && typeof data.data[k] === "string" && item.type === "weapon")
          || (k === "flags.warhammer-dbc.sabotageRefeed" && data.data[k] === true && item.type === "weapon")
          // + Плоть от Плоти (руническая вязь, core-9): оружие запоминает последнюю раненую душу (uuid строкой).
          || (k === "flags.warhammer-dbc.fleshOfFleshTarget" && typeof data.data[k] === "string" && item.type === "weapon")
          // + Заряды модов оружия, которые тратит НЕ владелец оружия (ревью 01.12): Трещотка списывает заряд, когда
          // парирует игрок; разряд Эфирного Накопителя жмёт владелец цели — заряд, срок «12 Раундов» и перезарядка.
          // Только мод с таким свойством, заряды — только вниз.
          || (item.type === "weaponMod" && k === "system.charges.value" && Number.isInteger(data.data[k])
              && data.data[k] >= 0 && data.data[k] < (Number(item.system?.charges?.value) || 0)
              && (item.system?.effects?.rattle || item.system?.effects?.aethericAccumulator))
          || (item.type === "weaponMod" && item.system?.effects?.aethericAccumulator
              && ["system.bane.combatId", "system.bane.untilRound", "system.bane.untilTime", "system.rechargeAt"].includes(k)));
        if (!allowed) return console.warn("Warhammer DBC | itemUpdate отклонён: путь вне system.history.*/system.infoguard/system.jammed", data.data);
        await item.update(data.data);
      }
      else if (data.action === "messageDamageBoost") {
        // Прибавка к попаданию на чужой карточке чата (Огонь Души, Смертельная
        // Ловушка — persistDamageBoost, module/combat/soulfire.mjs,
        // wdbc-t3c3t.9). Путь сужен до флага прибавок, как у itemUpdate выше.
        const message = game.messages.get(data.messageId);
        if (!message || !data.data || typeof data.data !== "object") return;
        const allowed = Object.keys(data.data).every(k => k.startsWith("flags.warhammer-dbc.damageBoosts."));
        if (!allowed) return console.warn("Warhammer DBC | messageDamageBoost отклонён: путь вне damageBoosts", data.data);
        await message.update(data.data);
      }
      else if (data.action === "messageUsedFlag") {
        // Одноразовое действие с чужой карточки (Огневая Точка, Хирургия
        // Легиона, «провал → успех» — module/combat/card-once.mjs,
        // wdbc-6rjtc.2/.3): ставим только флаг «использовано» из белого списка.
        const message = game.messages.get(data.messageId);
        if (!message || !CARD_ONCE_FLAGS.includes(data.key)) return;
        await message.setFlag("warhammer-dbc", data.key, true);
      }
      else if (data.action === "startCharacter") {
        // Игрок нажал «Начать создание персонажа», а права заводить Актёров у
        // его роли нет. Лист создаём мы и сразу отдаём его во владение
        // просителю — дальше он сам работает Мастером создания.
        const actor = await Actor.create({
          name: NEW_CHARACTER_NAME,
          type: "character",
          ownership: { [requester.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }
        });
        if (!actor) return;
        game.socket.emit("system.warhammer-dbc",
          { action: "characterStarted", userId: requester.id, uuid: actor.uuid });
      }
      else if (data.action === "cogitatorDiary") {
        // Игрок ведёт запись на странице-дневнике когитатора — пишет ГМ.
        const j = game.journal.get(data.journalId);
        const cog = j?.getFlag("warhammer-dbc", "cogitator");
        if (!j || !cog) return;
        if (!j.testUserPermission(requester, "OBSERVER")) return;   // нужен доступ к когитатору
        const pages = foundry.utils.deepClone(cog.pages || []);
        const page  = pages.find(p => p.id === data.pageId);
        if (!page || !page.input) return;
        const text = String(data.text ?? "").slice(0, 20000);
        if (data.shared) page.inputText = text;
        else { (page.entries ||= {})[requester.id] = text; }        // всегда под id отправителя
        await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
      }
    } catch (e) { console.warn("Warhammer DBC | seat socket:", e); }
  });
});

// ── Щит Рубрики у уже существующих Колдунов (идемпотентно, module/combat/rubric-sorcerer.mjs) ──
Hooks.once("ready", async () => {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  for (const actor of game.actors ?? []) {
    if (!actor.items?.some(i => i.type === "trait" && hasShieldOfRubric({ items: [i] }))) continue;
    try { await syncRubricShield(actor); } catch (e) { console.warn("Warhammer DBC | Щит Рубрики:", actor.name, e); }
  }
});

// ── Кнопка «Обзор звёздных систем» в меню управления сценой ───────────────────
// Доступ-фолбэк (на случай иной версии API контролов): game.warhammerDBC.openSystemsOverview()
Hooks.once("ready", () => {
  game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, { importBooks, openSystemsOverview, openCraftWorkshop, openCogitatorManager, openTarotReader, openRigManager, openSurgeon, openVeilMystic, veilShift, openSceneNexus, openSceneSettings, migrateWeaponGrips, migrateRemoveGeneSeed, migrateDuplicateOrigins, migrateShipHulls, migrateCharDamageSign, migrateTechPowerCosts, migrateGearEquipped, migrateGunArmSource, migrateLegionGeneSeedSize, migrateImplantAvailability, migrateBornForWarDivination, migrateWarpforgedPlate, migrateNimbleRating, migrateSightAngle, migrateStringListRestore, migrateLimbLossSides, migrateRadRating, migrateDaemonicRadiation, migrateMachineImmunities, migrateRetinalDisplayMark, migrateDrugAddictionFields, migrateDrugAddictionFlag, migrateDiseaseActive, migrateDiseaseActiveAll, migratePlagueMarineRot, migrateHominisFrame, migrateTraitShields, migratePactDisorderGrant, migrateValourOwn, migrateNoosphereConnect, migrateTechPackFlags, migrateGearPackFlags, migrateIntegralWeaponMods, migrateLegacyDynamicBonus, migrateRitualFailureKind, migrateVehicleWeaponRange, migrateDarkSoulFear, migrateWarpGiftedRating, migrateStrangeTechniqueEffect, migrateAdvancePricing, runActorSetup, backfillAspirationGrants, backfillMinionAptSource, stampContentSyncBaseline, openContentSync });
});

// ── Одноразовая миграция: хваты + профили ББ из канон-текста (стр. 39, 207-221) ─
// Ручной перезапуск (в т.ч. с перезаписью): game.warhammerDBC.migrateWeaponGrips({force:true})
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 2;
  if ((game.settings.get("warhammer-dbc", "weaponGripsVersion") || 0) >= VERSION) return;
  try {
    await migrateWeaponGrips();
    await game.settings.set("warhammer-dbc", "weaponGripsVersion", VERSION);
  } catch (e) { console.error("Warhammer DBC | Авто-миграция хватов:", e); }
});

// ── Одноразовая чистка: остатки снятой системы Органов Геносемени ─────────────
// Ручной перезапуск: game.warhammerDBC.migrateRemoveGeneSeed()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "geneSeedCleanupVersion", tokensKey: "geneSeedCleanupTokensVersion", label: "Чистка Геносемени",
    full: () => migrateRemoveGeneSeed(), tokensOnly: () => migrateRemoveGeneSeed({ tokensOnly: true })
  });
});

// ── Одноразовая чистка: задвоенные носители Родного мира/Предсказания (wdbc-gbpe) ──
// Ручной перезапуск: game.warhammerDBC.migrateDuplicateOrigins()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "duplicateOriginCleanupVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateDuplicateOrigins();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "duplicateOriginCleanupVersion", VERSION);
    else console.warn("Warhammer DBC | Чистка дублей Происхождения: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | Чистка дублей Происхождения:", e); }
});

// ── Одноразовый перевод: Корпуса кораблей со старых узлов на тип shipHull ─────
// Ручной перезапуск: game.warhammerDBC.migrateShipHulls()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "shipHullsVersion", tokensKey: "shipHullsTokensVersion", label: "Корпуса кораблей",
    full: () => migrateShipHulls(), tokensOnly: () => migrateShipHulls({ tokensOnly: true })
  });
});

// Черты техники: дополнить effects встроенных копий из компендиума (wdbc-y33b)
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "vehicleTraitEffectsVersion", tokensKey: "vehicleTraitEffectsTokensVersion", label: "Черты техники",
    full: () => migrateVehicleTraitEffects(), tokensOnly: () => migrateVehicleTraitEffects({ tokensOnly: true })
  });
});

// ── Одноразовая инверсия: знак Мод. характеристик (бывший «Урон в характеристику»)
// Ручной перезапуск: game.warhammerDBC.migrateCharDamageSign()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "charDamageSignVersion", tokensKey: "charDamageSignTokensVersion", label: "Знак Мод. характеристик",
    // Догоночный проход по токенам НЕ гоняем (приёмка #516): инверсия знака не
    // переживает повтора, а в дельте старый знак от нового не отличить — у
    // миров, где полный прогон уже шёл с токенами (с 11.09) или в дельту с тех
    // пор писали по новой конвенции (тик Радиации, Гангрена), штраф стал бы
    // бонусом. Токены инвертируются только в составе первого полного прогона.
    full: () => migrateCharDamageSign(), tokensOnly: async () => ({})
  });
});

// ── Одноразовая довыдача: цены Техночудес вложенным копиям старых актёров ─────
// Ручной перезапуск: game.warhammerDBC.migrateTechPowerCosts()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "techPowerCostsVersion", tokensKey: "techPowerCostsTokensVersion", label: "Цены Техночудес",
    full: () => migrateTechPowerCosts(), tokensOnly: () => migrateTechPowerCosts({ tokensOnly: true })
  });
});

// ── Одноразовая простановка: «надето» носимому снаряжению (wdbc-9h7g) ────────
// Ручной перезапуск («надеть всё носимое заново»): game.warhammerDBC.migrateGearEquipped()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "gearEquippedVersion", tokensKey: "gearEquippedTokensVersion", label: "Надетое снаряжение",
    // Догоночный проход по токенам НЕ гоняем (приёмка #516): в delta.items лежат
    // и унаследованные предметы, правленные на токене — снятая на токене броня
    // оказалась бы надетой заново. Токены — только в составе полного прогона.
    full: () => migrateGearEquipped(), tokensOnly: async () => ({})
  });
});

// ── Одноразовая простановка: вросшее оружие Дара «Рука-Пушка» (wdbc-vkt) ─────
// Ручной перезапуск: game.warhammerDBC.migrateGunArmSource()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "gunArmSourceVersion", tokensKey: "gunArmSourceTokensVersion", label: "Рука-Пушка",
    full: () => migrateGunArmSource(), tokensOnly: () => migrateGunArmSource({ tokensOnly: true })
  });
});

// ── Одноразовая правка: Размер Геносемени легиона у уже созданных Черт (wdbc-nesq) ──
// Ручной перезапуск: game.warhammerDBC.migrateLegionGeneSeedSize()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "legionGeneSeedSizeVersion", tokensKey: "legionGeneSeedSizeTokensVersion", label: "Размер Геносемени легиона",
    full: () => migrateLegionGeneSeedSize(), tokensOnly: () => migrateLegionGeneSeedSize({ tokensOnly: true })
  });
});

// ── Одноразовая правка: ActiveEffect Предсказания «Ты рождён для войны» у
// уже применённых копий — снятая альтернатива «Т» и знак Int/Fel (wdbc-7ba) ──
// Ручной перезапуск: game.warhammerDBC.migrateBornForWarDivination()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "bornForWarFixVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateBornForWarDivination();
    // wdbc-059h: версия штампуется, только когда ВСЕ акторы/токены прошли без
    // ошибок — иначе недомигрированные молча остались бы такими навсегда:
    // повторный запуск больше не подхватил бы их, гейт по версии уже пройден.
    if (!result?.failed) await game.settings.set("warhammer-dbc", "bornForWarFixVersion", VERSION);
    else console.warn("Warhammer DBC | «Ты рождён для войны»: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | «Ты рождён для войны»:", e); }
});

// ── «Ты рождён для войны», второй проход (wdbc-o28t): кто выбирал снятую «Т» —
// назвать и дать ГМу кнопку «Выбрать замену». Каждую загрузку, пока такие
// есть: список пустеет сам по мере выбора, вопрос не теряется. Ничего не
// меняет без клика. ──
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  try { await announceBornForWarRepicks(); }
  catch (e) { console.error("Warhammer DBC | «Ты рождён для войны», переспрос:", e); }
});

// ── Одноразовая правка: снятие запечённого ActiveEffect у уже выданных копий
// Черты «Закалённые Варпом Латы» — иначе пол в коде складывается со старой
// надбавкой и даёт 24 AP вместо книжных 12 ──
// Ручной перезапуск: game.warhammerDBC.migrateWarpforgedPlate()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "warpforgedPlateFixVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateWarpforgedPlate();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "warpforgedPlateFixVersion", VERSION);
    else console.warn("Warhammer DBC | «Закалённые Варпом Латы»: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | «Закалённые Варпом Латы»:", e); }
});

// ── Одноразовая правка: Рейтинг у уже выданных копий Черты «Проворный» —
// правило теперь берёт штраф из system.rating, а снимки на живых акторах
// пришли без него и давали молчаливый −0 (wdbc-b079) ──
// Ручной перезапуск: game.warhammerDBC.migrateNimbleRating()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "nimbleRatingVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateNimbleRating();
    // wdbc-059h: версия штампуется только при полном успехе — иначе
    // недомигрированные акторы остались бы с −0 навсегда.
    if (!result?.failed) await game.settings.set("warhammer-dbc", "nimbleRatingVersion", VERSION);
    else console.warn("Warhammer DBC | «Проворный»: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | «Проворный»:", e); }
});

// ── Одноразовая правка: угол обзора 210° у акторов и токенов, созданных до
// хука preCreateActor — иначе атака со слепой стороны по ним не срабатывает
// (wdbc-bjy1.6) ──
// Ручной перезапуск: game.warhammerDBC.migrateSightAngle()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "sightAngleVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateSightAngle();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "sightAngleVersion", VERSION);
    else console.warn("Warhammer DBC | Угол обзора: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | Угол обзора:", e); }
});

// ── Одноразовая правка: свойства брони, пути отравления и снимаемые
// модификацией свойства, потерянные схемой ArrayField(ObjectField) — ключи
// берутся из компендиума-источника (wdbc-x1nz.2.81) ──
// Ручной перезапуск: game.warhammerDBC.migrateStringListRestore()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "stringListRestoreVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateStringListRestore();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "stringListRestoreVersion", VERSION);
    else console.warn("Warhammer DBC | Свойства брони: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | Свойства брони:", e); }
});

// ── Одноразовая запись: потеря конечностей по сторонам у уже покалеченных
// (module/migrations/limb-loss-sides.mjs) ──
// Ручной перезапуск: game.warhammerDBC.migrateLimbLossSides()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "limbLossSidesVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateLimbLossSides();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "limbLossSidesVersion", VERSION);
    else console.warn("Warhammer DBC | Потеря конечностей: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | Потеря конечностей:", e); }
});

// ── Одноразовая простановка: рейтинг Рад (X) у радиевого оружия, выданного до
// правки пака — без него кнопка Рад не бьёт в T (rad-x-956a) ──
// Ручной перезапуск: game.warhammerDBC.migrateRadRating()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Идемпотентна (проставляет только пустой рейтинг), так что и проход по
  // несвязанным токенам повторять безопасно.
  await runMigrationGate({
    key: "radRatingVersion", tokensKey: "radRatingTokensVersion", label: "Рейтинг Рад (X)",
    full: () => migrateRadRating(), tokensOnly: () => migrateRadRating({ tokensOnly: true })
  });
});

// ── Одноразовое дописывание: иммунитеты к радиации, ядам и болезням у копий
// Черты Машина на акторах (снимки до правки пака, Бестиарий) — иммунитеты тела
// по книге (core стр. 108). Ручной перезапуск: game.warhammerDBC.migrateMachineImmunities()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  await runMigrationGate({
    key: "machineImmunitiesVersion", tokensKey: "machineImmunitiesTokensVersion", version: 1, tokensVersion: 1,
    label: "Иммунитеты тела Черты Машина",
    full: () => migrateMachineImmunities(), tokensOnly: () => migrateMachineImmunities({ tokensOnly: true })
  });
});

// Черты Daemonic на акторах (демоны Бестиария и снимки Черты до правки пака) —
// книга: «иммунен к ядам, болезням и радиации» (daemonic-46e0,
// daemonic-force-sanctified-warp-weapon) ──
// Ручной перезапуск: game.warhammerDBC.migrateDaemonicRadiation()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Идемпотентна (дописывает группу только при отсутствии иммунитета), проход
  // по несвязанным токенам повторять безопасно.
  await runMigrationGate({
    // Версия 2: к радиации (v1) добавлены яды и болезни (daemonic-force-sanctified-warp-weapon
    // п.1–2) — миры, где v1 уже отработала, догоняют недостающие группы.
    key: "daemonicRadiationVersion", tokensKey: "daemonicRadiationTokensVersion", version: 2, tokensVersion: 2,
    label: "Иммунитеты Daemonic к радиации, ядам и болезням",
    full: () => migrateDaemonicRadiation(), tokensOnly: () => migrateDaemonicRadiation({ tokensOnly: true })
  });
});

// ── Одноразово: режим цен мира закрепляется на «Склонностях», если ГМ его ни
// разу не сохранял (умолчание сменили на Покровительство), и пересчитываются
// цены купленного — Таланты Элитных Архетипов стали Нейтральными, цена покупки
// считается по режиму персонажа. Идемпотентна. Версия — только при полном
// успехе, как у соседних миграций.
// Ручной перезапуск: game.warhammerDBC.migrateAdvancePricing()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "advancePricingBaselineVersion") || 0) >= VERSION) return;
  try {
    const result = await migrateAdvancePricing();
    if (!result?.failed) await game.settings.set("warhammer-dbc", "advancePricingBaselineVersion", VERSION);
    else console.warn("Warhammer DBC | Цены Продвижения: версия не проставлена из-за частичных ошибок, миграция повторится при следующей загрузке.");
  } catch (e) { console.error("Warhammer DBC | Цены Продвижения:", e); }
});

// ── Одноразовая простановка: метка встроенного ретинального дисплея у брони,
// масок и имплантов, выданных до правки пака — без неё Целеуказатель и
// Омни-Прицел «бесполезны» (task-9b5f) ──
// Ручной перезапуск: game.warhammerDBC.migrateRetinalDisplayMark()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Идемпотентна (метку, которая уже есть, не дописывает), проход по
  // несвязанным токенам повторять безопасно. Версия 2 (task-1a59): метку
  // получила ещё силовая броня смертных (4 записи) — в мирах, где версия 1
  // уже стоит, без подъёма их копии на акторах остались бы без метки.
  await runMigrationGate({
    key: "retinalDisplayMarkVersion", tokensKey: "retinalDisplayMarkTokensVersion", label: "Встроенный ретинальный дисплей",
    version: 2, tokensVersion: 2,
    full: () => migrateRetinalDisplayMark(), tokensOnly: () => migrateRetinalDisplayMark({ tokensOnly: true })
  });
});

// ── Одноразовая доливка: поля Зависимости наркотиков (комбинированный тест,
// штраф без дозы, урон за период) и книжные числа у выданных до правки пака
// 25.10.2026 копий (wdbc-gyqf2) ──
// Ручной перезапуск: game.warhammerDBC.migrateDrugAddictionFields()
// ── затем одноразово: зависимость от наркотиков переносится из поля предмета
// (system.addiction.isAddicted) в флаг актора drugWithdrawal — иначе удалённый
// флакон снимает штраф, а доза от другого персонажа пишется не получателю
// (task-9717) ──
// Ручной перезапуск: game.warhammerDBC.migrateDrugAddictionFlag()
// Один обработчик, строго по очереди: Foundry не ждёт async-обработчики
// «ready», и перенос успевал снять снимок настроек во флаг актора со старой,
// ещё не долитой копии (доливка сперва долго грузит паки).
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Идемпотентна (заполняет только пустые поля и исправляет только прежние
  // неверные числа), проход по несвязанным токенам повторять безопасно.
  await runMigrationGate({
    key: "drugAddictionFieldsVersion", tokensKey: "drugAddictionFieldsTokensVersion", label: "Зависимость наркотиков",
    full: () => migrateDrugAddictionFields(), tokensOnly: () => migrateDrugAddictionFields({ tokensOnly: true })
  });
  // Идемпотентна (копия со сброшенным isAddicted не трогается, метки дозы
  // существующей записи сохраняются); отдельный ключ — миграция
  // drug-addiction-fields уже выпущена (wdbc-gbd3).
  await runMigrationGate({
    key: "drugAddictionFlagVersion", tokensKey: "drugAddictionFlagTokensVersion", label: "Зависимость наркотиков (флаг актора)",
    full: () => migrateDrugAddictionFlag(), tokensOnly: () => migrateDrugAddictionFlag({ tokensOnly: true })
  });
});

// ── Одноразово: выданные болезни с записями Конструктора включаются (active:true) —
// с 25.10.2026 болезнь действует только когда включена, а выдавались они
// выключенными; без прохода текущие больные потеряли бы эффект (wdbc-dbveg) ──
// Ручной перезапуск: game.warhammerDBC.migrateDiseaseActive()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Повтор безопасен: включённая копия несёт метку diseaseActiveMigrated и больше
  // не трогается, даже если ГМ её потом выключил (migrations/disease-active.mjs).
  await runMigrationGate({
    key: "diseaseActiveVersion", tokensKey: "diseaseActiveTokensVersion", label: "Болезни (действует)",
    full: () => migrateDiseaseActive(), tokensOnly: () => migrateDiseaseActive({ tokensOnly: true })
  });
});

// ── Одноразово: ВСЕ выданные болезни (и без механики) включаются — Чумной
// Пастырь считает заражёнными только действующие, а выдавались болезни
// выключенными; без прохода «свободная Короткая Команда» у отрядов Нурглитов
// пропала бы (task-3ab7) ──
// Ручной перезапуск: game.warhammerDBC.migrateDiseaseActiveAll()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Отдельный ключ версии: проход disease-active уже выпущен, его VERSION не
  // поднимается. Копия с меткой diseaseActiveMigrated не трогается — повтор
  // безопасен (migrations/disease-active-all.mjs).
  await runMigrationGate({
    key: "diseaseActiveAllVersion", tokensKey: "diseaseActiveAllTokensVersion", label: "Болезни (все выданные)",
    full: () => migrateDiseaseActiveAll(), tokensOnly: () => migrateDiseaseActiveAll({ tokensOnly: true })
  });
});

// ── Одноразово: Гниль Нургла — выдать уже созданным Чумным Десантникам (wdbc-jb0zt) ──
// Ручной перезапуск: game.warhammerDBC.migratePlagueMarineRot()
// ── затем: неизлечимые расстройства Пактов — выдать уже взявшим Черту Пакта
// (ревью #581: scriptOnGrant добавлен старой записи, её id уже применён) ──
// Ручной перезапуск: game.warhammerDBC.migratePactDisorderGrant()
// Один обработчик, строго по очереди (см. «Зависимость наркотиков» выше).
Hooks.once("ready", async () => {
  // Один активный ГМ: два ГМа одновременно гоняли бы миграции и задваивали щиты/Черты.
  if (!game.users.activeGM?.isSelf) return;
  // Идемпотентна: болезнь уже на акторе — ничего не создаётся (migrations/plague-marine-rot.mjs).
  await runMigrationGate({
    key: "plagueMarineRotVersion", tokensKey: "plagueMarineRotTokensVersion", label: "Гниль Нургла у Чумных Десантников",
    full: () => migratePlagueMarineRot(), tokensOnly: () => migratePlagueMarineRot({ tokensOnly: true })
  });
  // Идемпотентна: Черта уже на листе — ничего (migrations/hominis-frame.mjs, Sahara 588-551f).
  // Ручной перезапуск: game.warhammerDBC.migrateHominisFrame()
  await runMigrationGate({
    key: "hominisFrameVersion", tokensKey: "hominisFrameTokensVersion", label: "Фрейм Хоминис у Электрожрецов",
    full: () => migrateHominisFrame(), tokensOnly: () => migrateHominisFrame({ tokensOnly: true })
  });
  // Идемпотентна: щит уже на листе — ничего (migrations/trait-shields.mjs, Sahara 576-51a6).
  // Ручной перезапуск: game.warhammerDBC.migrateTraitShields()
  await runMigrationGate({
    key: "traitShieldsVersion", tokensKey: "traitShieldsTokensVersion", label: "Встроенные щиты Черт",
    full: () => migrateTraitShields(), tokensOnly: () => migrateTraitShields({ tokensOnly: true })
  });
  // Идемпотентна: расстройство уже на листе — ничего (migrations/pact-disorder-grant.mjs).
  await runMigrationGate({
    key: "pactDisorderGrantVersion", tokensKey: "pactDisorderGrantTokensVersion", label: "Расстройства Пактов",
    full: () => migratePactDisorderGrant(), tokensOnly: () => migratePactDisorderGrant({ tokensOnly: true })
  });
  // Приёмка #597 (ровно один ГМ — проверка в начале обработчика).
  // Идемпотентна: отмеченное своим не трогается (migrations/valour-own.mjs).
  // Ручной перезапуск: game.warhammerDBC.migrateValourOwn()
  await runMigrationGate({
    key: "valourOwnVersion", tokensKey: "valourOwnTokensVersion", label: "Соглашение Доблести (своё снаряжение)",
    full: () => migrateValourOwn(), tokensOnly: () => migrateValourOwn({ tokensOnly: true })
  });
  // core-7 п.4: техночудеса требуют Ноосферы — включить тумблер всем, у кого есть
  // чем подключаться. Идемпотентна (migrations/noosphere-connect.mjs).
  // Ручной перезапуск: game.warhammerDBC.migrateNoosphereConnect()
  await runMigrationGate({
    key: "noosphereConnectVersion", tokensKey: "noosphereConnectTokensVersion", label: "Подключение к Ноосфере",
    full: () => migrateNoosphereConnect(), tokensOnly: () => migrateNoosphereConnect({ tokensOnly: true })
  });
  // Пачка Ж: шаблон, штраф атакующему, очередь, «Тест: Автоматически» и срок — уже
  // выданным копиям Техночудес из пака (migrations/tech-pack-flags.mjs). Идемпотентна;
  // новая пачка автоматики — поднять version. Ручной перезапуск: game.warhammerDBC.migrateTechPackFlags()
  await runMigrationGate({
    // v2 (01.12): срок «до конца Хода» Псалма Открытых Врат. v3: флаг techAttack (Люминен). v4: techRequires.
    key: "techPackFlagsVersion", tokensKey: "techPackFlagsTokensVersion", label: "Автоматика Техночудес (пачка Ж)", version: 4, tokensVersion: 4,
    full: () => migrateTechPackFlags(), tokensOnly: () => migrateTechPackFlags({ tokensOnly: true })
  });
  // Снаряжение С-3/С-3б, инструменты, боеприпасы: флаги автоматики уже выданным копиям
  // (migrations/gear-pack-flags.mjs). Идемпотентна; новые флаги — дописать в GEAR_FLAG_KEYS и поднять version.
  // Ручной перезапуск: game.warhammerDBC.migrateGearPackFlags()
  await runMigrationGate({
    key: "gearPackFlagsVersion", tokensKey: "gearPackFlagsTokensVersion", label: "Автоматика снаряжения (С-3б)", version: 3, tokensVersion: 3,
    full: () => migrateGearPackFlags(), tokensOnly: () => migrateGearPackFlags({ tokensOnly: true })
  });
  // 595-r0: встроенные моды (Прицел Игловинтовки) у оружия, купленного не надетым, —
  // вернуть потерянные (migrations/integral-weapon-mods.mjs). Идемпотентна.
  // Ручной перезапуск: game.warhammerDBC.migrateIntegralWeaponMods()
  await runMigrationGate({
    key: "integralWeaponModsVersion", tokensKey: "integralWeaponModsTokensVersion", label: "Встроенные моды оружия",
    full: () => migrateIntegralWeaponMods(), tokensOnly: () => migrateIntegralWeaponMods({ tokensOnly: true })
  });
  // core-8 п.2.1: бонус Оружия Наследия считает атака — снять записанный в профиль
  // при Возвышении, иначе сложится дважды. Идемпотентна (migrations/legacy-dynamic-bonus.mjs).
  // Ручной перезапуск: game.warhammerDBC.migrateLegacyDynamicBonus()
  await runMigrationGate({
    key: "legacyDynamicBonusVersion", tokensKey: "legacyDynamicBonusTokensVersion", label: "Бонус Оружия Наследия",
    full: () => migrateLegacyDynamicBonus(), tokensOnly: () => migrateLegacyDynamicBonus({ tokensOnly: true })
  });
  // core-8 п.1.1: вид Цены Ошибки по книге — копиям ритуалов на листах (из компендиума).
  // Идемпотентна (migrations/ritual-failure-kind.mjs). Ручной перезапуск:
  // game.warhammerDBC.migrateRitualFailureKind()
  await runMigrationGate({
    key: "ritualFailureKindVersion", tokensKey: "ritualFailureKindTokensVersion", label: "Цена Ошибки ритуалов",
    full: () => migrateRitualFailureKind(), tokensOnly: () => migrateRitualFailureKind({ tokensOnly: true })
  });
  // Sahara «30»: дальность встроенных орудий техники была вдвое меньше книжной —
  // машинам в мире по библиотеке vehicle-weapons. Идемпотентна
  // (migrations/vehicle-weapon-range.mjs). Ручной перезапуск: game.warhammerDBC.migrateVehicleWeaponRange()
  await runMigrationGate({
    key: "vehicleWeaponRangeVersion", tokensKey: "vehicleWeaponRangeTokensVersion", label: "Дальность орудий техники",
    full: () => migrateVehicleWeaponRange(), tokensOnly: () => migrateVehicleWeaponRange({ tokensOnly: true })
  });
  // core-10 п.9: Тёмная Душа — +1 к Страху вместо выданной Черты «Страх (1)» у копий на листах.
  // Идемпотентна (migrations/dark-soul-fear.mjs). Ручной перезапуск: game.warhammerDBC.migrateDarkSoulFear()
  await runMigrationGate({
    key: "darkSoulFearVersion", tokensKey: "darkSoulFearTokensVersion", label: "Тёмная Душа",
    full: () => migrateDarkSoulFear(), tokensOnly: () => migrateDarkSoulFear({ tokensOnly: true })
  });
  // Идемпотентна: копия с hasRating не трогается (migrations/warp-gifted-rating.mjs).
  // Ручной перезапуск: game.warhammerDBC.migrateWarpGiftedRating()
  await runMigrationGate({
    key: "warpGiftedRatingVersion", tokensKey: "warpGiftedRatingTokensVersion", label: "Рейтинг «Одарённого Варпом»",
    full: () => migrateWarpGiftedRating(), tokensOnly: () => migrateWarpGiftedRating({ tokensOnly: true })
  });
});

// ── Одноразово: Странная Техника — снять общий ActiveEffect «+1 Реакция» у выданных копий;
// Реакция теперь отдельный пул «странных» атак (Sahara 3-8dc5) ──
// Ручной перезапуск: game.warhammerDBC.migrateStrangeTechniqueEffect()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // Идемпотентна: нечего снимать — нет записей (migrations/strange-technique-effect.mjs).
  await runMigrationGate({
    key: "strangeTechniqueEffectVersion", tokensKey: "strangeTechniqueEffectTokensVersion", label: "Странная Техника (общая Реакция)",
    full: () => migrateStrangeTechniqueEffect(), tokensOnly: () => migrateStrangeTechniqueEffect({ tokensOnly: true })
  });
});

// ── Одноразовая доливка: биоимпланты, выданные до появления Доступности ──────
// Ручной перезапуск: game.warhammerDBC.migrateImplantAvailability()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "implantAvailabilityVersion", tokensKey: "implantAvailabilityTokensVersion", label: "Доливка полей биоимплантов",
    full: () => migrateImplantAvailability(), tokensOnly: () => migrateImplantAvailability({ tokensOnly: true })
  });
});

// ── Одноразовая довыдача: Стремления, выбранные до автоматизации бонусов ──────
// Ручной перезапуск: game.warhammerDBC.backfillAspirationGrants()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "aspirationGrantsVersion") || 0) >= VERSION) return;
  try {
    await backfillAspirationGrants();
    await game.settings.set("warhammer-dbc", "aspirationGrantsVersion", VERSION);
  } catch (e) { console.error("Warhammer DBC | Довыдача Стремлений:", e); }
});

// ── Одноразовый бутстрап: опора для «Обновить мир» у существующих предметов ───
// Ручной перезапуск: game.warhammerDBC.stampContentSyncBaseline()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  // wdbc-059h + wdbc-gbd3: версии ставятся только при полном успехе; проход
  // по несвязанным токенам — под своим ключом (module/migrations/unlinked-tokens.mjs).
  await runMigrationGate({
    key: "contentSyncBaselineVersion", tokensKey: "contentSyncBaselineTokensVersion", label: "Опора синхронизации контента",
    full: () => stampContentSyncBaseline(), tokensOnly: () => stampContentSyncBaseline({ tokensOnly: true })
  });
});

// ── Одноразовая довыдача: aptSource Миньонам Хаоса, купленным до фикса цены ───
// Ручной перезапуск: game.warhammerDBC.backfillMinionAptSource()
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 1;
  if ((game.settings.get("warhammer-dbc", "minionAptSourceVersion") || 0) >= VERSION) return;
  try {
    await backfillMinionAptSource();
    await game.settings.set("warhammer-dbc", "minionAptSourceVersion", VERSION);
  } catch (e) { console.error("Warhammer DBC | Довыдача aptSource Миньонам:", e); }
});

// ── Шрифт интерфейса (мир + личный оверрайд, wdbc-9m83) ────────────────────
// onChange у самих настроек (module/constants/fonts.mjs) ловит смену уже
// после старта — этот вызов только про самый первый рендер после загрузки.
Hooks.once("ready", () => applySystemFont());

// ── Боевой HUD (панель внизу вместо хотбара) ──────────────────────────────────
Hooks.once("ready", () => initHUD());
// Варианты облика токена: кнопка в меню токена (игрок выбирает сам).
Hooks.once("init", () => initTokenVariants());
Hooks.once("init", () => initDifficultTerrainHud());
Hooks.once("init", () => initMovementActionsHud());
Hooks.once("init", () => initRigStealHud());
Hooks.once("init", () => initForceMoveHud());
Hooks.once("init", () => registerDevourerMovementAction());
// Стены (решение Сергея 01.12): движение «Сквозь стены», зрение сквозь стены, освящённые преграды.
Hooks.once("init", () => initWallPass());
// Вид Золотых и освящённых стен (ГМу в слое Стен, игроку в режиме «Сквозь стены») — regions/wall-barrier-overlay.mjs.
Hooks.once("init", () => initWallBarrierOverlay());
// Вид зоны Укрытия по износу (повреждено/разрушено, подпись AP) — regions/cover-wear-overlay.mjs.
Hooks.once("init", () => initCoverWearOverlay());
Hooks.once("init", () => initTearOpenHud());
Hooks.once("init", () => initMovedFlagTracking());
Hooks.once("init", () => initFreeAttackHooks());
// Лимит пути токена за Ход (wdbc-l2urs): блок перемещения сверх объявленного
// Движения (preMoveToken) и категория Хода для Выстрела Навскидку (moveToken).
Hooks.once("init", () => initPathLimitHooks());
Hooks.once("init", () => initSqueezeHooks());
// BONE-Head (Огрин): вышел из поля Haywire — сбой импланта и Ступор от поля снимаются сами.
Hooks.once("init", () => initBoneHeadHooks());
Hooks.once("init", () => initWarpsmithHooks());
// core-12 п.3: смена рейтинга выданной Черты «(X)» двигает её эффекты (rules/trait-rating-rescale.mjs).
Hooks.once("init", () => initTraitRatingRescale());
Hooks.once("init", () => initOverwatchHooks());
// Огневая Точка (Хавок): сдвиг токена / Повален гасят точку (combat/fire-point.mjs).
Hooks.once("init", () => initFirePointHooks());
// Якоря щита (мод И-9): сдвиг токена убирает якоря (combat/weapon-mod-guard.mjs).
Hooks.once("init", () => initShieldAnchorHooks());
// Откладывающий Тепловой Банк (мод И-11): взял раскалённое оружие — ожог (combat/plasma-heatsink.mjs).
Hooks.once("init", () => initHeatsinkHooks());
Hooks.once("init", () => initEquipmentIndex());
Hooks.once("init", () => registerCalloutHooks());
Hooks.once("init", () => initSceneControlsGuard());

// ── Виджет «Окружающая Среда» (левый-нижний угол, видят все) ──────────────────
Hooks.once("ready",     () => refreshEnvWidget());
Hooks.on("canvasReady", () => refreshEnvWidget());
Hooks.on("updateScene", (scene) => {
  refreshEnvWidget();                                   // виджет — у всех
  // Окно ГМа — теперь единственное: объединённая страница «Сцена» (wdbc-59if).
  if (scene?.id === (canvas?.scene?.id)) refreshSceneSettings();
});

// ── Виджет «Имперская дата» (видят все; источник времени — game.time.worldTime,
//    поэтому Duration (Seconds) у эффектов синхронна с прокруткой без доп. кода) ──
Hooks.once("ready", () => refreshCalendarWidget());
Hooks.once("ready", () => initTimeFlow());
// Бронник (Талант Стойкости, глава 3): метка «броня обслужена сегодня» с прошлых суток снимается на загрузке.
Hooks.once("ready", () => sweepStaleArmourMonger());
Hooks.on("updateWorldTime", (worldTime, dt) => {
  checkCalendarWatchTriggers(worldTime);
  refreshCalendarWidget();
  // Сладкий Туман/Wrapped in Chaos (wdbc-1rno): «3 часа после вдыхания» —
  // та же точка входа, что уже двигает виджет Календаря выше, по прямому
  // указанию пользователя, не отдельный новый хук.
  sweepSweetMistExpiry(worldTime);
  // Потеря Конечностей (wdbc-1rno.6): «обрубок нуждается в мед. обработке,
  // иначе через T.b дней с шансом 80% загноится» — та же точка входа, что
  // уже двигает виджет Календаря выше, по прямому указанию пользователя.
  sweepLimbLossGangrene(worldTime);
  // Часы Состояний (wdbc-x1nz.2.95/.96): пробуждение из обморока от
  // Усталости, урон Гангрены T.b×2 часов — и место для остальных часовых
  // правил Состояний (combat/condition-clock.mjs, CONDITION_CLOCK_HANDLERS).
  // dt — сколько секунд прошло этим сдвигом (Foundry: helpers/time.mjs).
  sweepAllConditionClocks(worldTime, dt);
  // Отложенный призыв (core стр. 395): за I.b часов не выпустили — ритуал сорвался без последствий (у ГМа).
  import("./module/apps/delayed-summon.mjs").then(m => m.sweepDelayedSummons())
    .catch(e => console.error("Warhammer DBC | Отложенный призыв:", e));
  // Вампир: предел поддержания психосил (у ГМа).
  import("./module/combat/vampire-sustain.mjs").then(m => m.sweepVampireSustainAll())
    .catch(e => console.error("Warhammer DBC | Поддержание вампира:", e));
  // Соглашение Доблести: истёкший срок покаяния возвращает Архетип (у ГМа).
  import("./module/combat/valourous-accord.mjs").then(m => m.sweepValourExpiry())
    .catch(e => console.error("Warhammer DBC | Соглашение Доблести:", e));
});

// ── Нексус Сцен: держать открытое окно в актуальном состоянии ─────────────────
// Сцены (имя/превью/флаг-переход/активна) и выбор токенов влияют на галерею.
Hooks.on("createScene", () => refreshSceneNexus());
Hooks.on("deleteScene", () => refreshSceneNexus());
Hooks.on("updateScene", () => refreshSceneNexus());
Hooks.on("controlToken", () => refreshSceneNexus());
Hooks.on("canvasReady",  () => refreshSceneNexus());
Hooks.on("updateUser",   () => refreshSceneNexus());
// Список игроков перерисовывается при активности/подключении — обновляем присутствие.
Hooks.on("renderPlayerList", () => refreshSceneNexus());

// ── Нексус: перенос через флаги User-документа (надёжный канал вместо сокета) ──
// Игрок пишет запрос в flags.warhammer-dbc.nexusReq своего user → активный ГМ
// выполняет перенос. ГМ пишет ответ в flags.warhammer-dbc.nexusGoto user'а игрока
// → тот показывает целевую сцену / получает сообщение.
Hooks.on("updateUser", async (user, changes) => {
  try {
    const req = foundry.utils.getProperty(changes, "flags.warhammer-dbc.nexusReq");
    if (req && game.user === game.users.activeGM) {
      await user.unsetFlag("warhammer-dbc", "nexusReq");   // очистить до выполнения (без циклов)
      await execSceneTeleport({ fromSceneId: req.fromSceneId, toSceneId: req.toSceneId, tokenIds: req.tokenIds }, user);
    }
    const goto = foundry.utils.getProperty(changes, "flags.warhammer-dbc.nexusGoto");
    if (goto && user.id === game.user.id) {
      await game.user.unsetFlag("warhammer-dbc", "nexusGoto");
      if (goto.toSceneId) { try { await game.scenes.get(goto.toSceneId)?.view(); } catch (e) {} }
      if (goto.msg) ui.notifications?.[goto.msg.kind === "error" ? "error" : goto.msg.kind === "info" ? "info" : "warn"](goto.msg.text);
    }
  } catch (e) { console.error("Warhammer DBC | Нексус updateUser:", e); }
});

// ── Одноразовая раскладка компендиумов по папкам ─────────────────────────────
// packFolders из манифеста не переприменяется к уже созданному миру, поэтому
// раскладываем программно один раз (по версии-флагу; ручную перестановку не трогаем).
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const VERSION = 6;
  if ((game.settings.get("warhammer-dbc", "packFoldersVersion") || 0) >= VERSION) return;
  const STRUCT = [
    ["Арсенал", ["weapons", "ammunition", "armor", "shields", "armour-systems", "armor-mods", "weapon-mods", "gear", "tools", "chemistry", "implants"]],
    ["Продвижение", ["traits", "talents"]],
    ["Псайкана и Мистика", ["psychic-powers", "tech-powers"]],
    ["Порча и Хаос", ["diseases"]],
    ["Корабли и техника", ["ship-components", "vehicle-equipment", "vehicle-traits", "vehicle-weapons", "vehicles"]],
    ["Другое", ["bestiary"]]
  ];
  try {
    let parent = game.folders.find(f => f.type === "Compendium" && f.name === "Warhammer DBC");
    if (!parent) parent = await Folder.create({ name: "Warhammer DBC", type: "Compendium" });
    for (const [name, packs] of STRUCT) {
      let folder = game.folders.find(f => f.type === "Compendium" && f.name === name && ((f.folder?.id ?? null) === parent.id));
      if (!folder) folder = await Folder.create({ name, type: "Compendium", folder: parent.id });
      for (const p of packs) {
        const pack = game.packs.get(`warhammer-dbc.${p}`);
        if (pack && (pack.folder?.id ?? null) !== folder.id) {
          try { await pack.setFolder(folder); } catch (e) { console.warn("Warhammer DBC | setFolder", p, e); }
        }
      }
    }
    await game.settings.set("warhammer-dbc", "packFoldersVersion", VERSION);
    console.log("Warhammer DBC | Компендиумы разложены по папкам.");
    ui.notifications?.info("Warhammer DBC: компендиумы разложены по папкам.");
  } catch (e) { console.error("Warhammer DBC | Раскладка компендиумов:", e); }
});
// Авто-обновление окна обзора при изменении систем/планет (экстракциумы, улучшения и т.п.)
Hooks.on("updateItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
// Снаряжение С-2: надели/сняли, включили/выключили — Черты предмета следуют живьём (apps/mechanics.mjs::syncLiveGrants).
Hooks.on("updateItem", async (item, changes, options, userId) => {
  if (userId !== game.user.id || (item?.type !== "gear" && item?.type !== "tool")) return;
  const s = changes?.system ?? {};
  if (!("equipped" in s) && !("active" in s) && !("activatable" in s)) return;
  const { syncLiveGrants } = await import("./module/apps/mechanics.mjs");
  await syncLiveGrants(item);
});
Hooks.on("createItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("deleteItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
// Остаточное Поглощение (Дикий Псайкер): снимается поддержание — эPR силы в Щит Цепей рядом.
// preUpdate, а не update: снятие стирает sustainedEpr тем же патчем.
Hooks.on("preUpdateItem", (item, changes) => { onPsyPowerPreUpdate(item, changes); });
// Рана в Реальности (пачка I2): удалили поддерживаемую силу — радиус ауры пересчитать.
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id === userId) await onWoundRelevantItemChange(item, null);
});
Hooks.on("updateActor", (actor) => { if (actor?.type === "starSystem") refreshSystemsOverview(); });

Hooks.on("getSceneControlButtons", (controls) => {
  try {
    const ICON = "fa-solid fa-circle-nodes";
    // Открыть окно и сразу вернуть активным контролом «tokens», иначе группа
    // «залипает» активной и повторный клик не вызывает onChange (окно не открыть).
    const CRAFT_ICON = "fa-solid fa-hammer";
    const COG_ICON = "fa-solid fa-terminal";
    const TAROT_ICON = "fa-solid fa-wand-sparkles";
    const VEIL_ICON = "fa-solid fa-hand-sparkles";
    const NEXUS_ICON = "fa-solid fa-diagram-project";
    // ГМу — объединённое окно «Сцена» (Окружение + Завеса одной страницей,
    // wdbc-paif/wdbc-59if). Игроку — та же Завеса отдельным окном: страница
    // «Сцена» целиком мастерская (openSceneSettings отшивает не-ГМа), а доступ
    // к Завесе и Таро игрокам нужен. Одно окно на роль, а не две правды.
    const triggerVeil = () => {
      if (game.user.isGM) openSceneSettings("veil");
      else openVeilMystic();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerNexus = () => {
      openSceneNexus();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const ENV_ICON = "fa-solid fa-cloud-sun-rain";
    const triggerEnv = () => {
      openSceneSettings("env");
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const CALLOUT_ICON = "fa-solid fa-map-pin";
    const CALLOUT_CLEAR_ICON = "fa-solid fa-trash";
    const triggerCallout = () => {
      // Не тот же приём, что у остальных триггеров: там открывается окно и
      // канвас можно сразу вернуть на «tokens». Здесь мы создаём Drawing/Tile
      // на СЦЕНЕ, и без слоя «Инструменты рисования» их не выделить и не
      // подвинуть после клика — ждём конца добавления и остаёмся на нём.
      addCallout().finally(() => {
        try { ui.controls?.activate?.({ control: "drawings" }); } catch (e) {}
      });
    };
    // 23.08.2026: «Очистить» больше не отдельная scene-control группа — все
    // 8 пунктов (см. openWhHub ниже) собраны в одно меню-диалог за
    // единственной иконкой «Doom BC». Бэкап до этой правки:
    // warhammer-dbc.mjs.bak-20260823-scenecontrols.
    const triggerClearCallouts = () => { clearAllCallouts(); };
    const trigger = () => {
      openSystemsOverview();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerCraft = () => {
      openCraftWorkshop();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerCog = () => {
      openCogitatorManager();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerTarot = () => {
      openTarotReader();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    // Единственная точка входа в панели Doom BC — окно-меню со всеми 5(+3
    // для ГМ) пунктами кнопками, вместо отдельной scene-control группы на
    // каждый. Опробованный до этого нативный flyout Foundry (несколько tools
    // в одной группе) не раскрывался без настоящего canvas-слоя — клик по
    // группе сразу исполнял activeTool, остальные tools были недостижимы
    // (проверено вживую 23.08.2026, панель при этом не ломалась).
    const openWhHub = () => {
      const buttons = [
        { action: "systems", icon: "fa-solid fa-table-list", label: "Звёздные системы", callback: () => trigger() },
        { action: "craft", icon: "fa-solid fa-flask", label: "Мастерская", callback: () => triggerCraft() },
        { action: "cog", icon: COG_ICON, label: "Когитаторы", callback: () => triggerCog() },
        { action: "veil", icon: VEIL_ICON, label: "Завеса и Мистика", callback: () => triggerVeil() },
        { action: "nexus", icon: NEXUS_ICON, label: "Нексус Сцен", callback: () => triggerNexus() }
      ];
      // Коллауты рисуются НА сцене (Drawing/Tile) — без открытой карты их
      // некуда класть. Остальные разделы канваса не требуют и остаются
      // доступны, когда меню открыто в обход молчащей панели (wdbc-3w94,
      // module/apps/scene-controls-guard.mjs).
      const canvasUp = (() => { try { return !!canvas?.ready; } catch (e) { return false; } })();
      if (game.user.isGM) {
        buttons.push({ action: "env", icon: ENV_ICON, label: "Окружающая Среда", callback: () => triggerEnv() });
        if (canvasUp) buttons.push(
          { action: "calloutAdd", icon: CALLOUT_ICON, label: "Добавить коллаут", callback: () => triggerCallout() },
          { action: "calloutClear", icon: CALLOUT_CLEAR_ICON, label: "Очистить коллауты", callback: () => triggerClearCallouts() }
        );
      }
      foundry.applications.api.DialogV2.wait({
        window: { title: "Doom BC" },
        classes: ["warhammer-dbc", "wh-holo"],
        position: { width: 320 },
        content: canvasUp
          ? "<p>Выберите раздел:</p>"
          : "<p>Выберите раздел:</p><p style=\"opacity:.75\">Сцена не открыта — работа с коллаутами и остальная панель инструментов Foundry недоступны, пока карта не открыта.</p>",
        buttons,
        rejectClose: false
      }).catch(e => console.error("warhammer-dbc | wh-hub", e));
    };
    // Без открытой сцены панель Foundry молчит и до onChange дело не доходит —
    // guard в этом случае откроет то же самое меню сам (wdbc-3w94).
    registerHubOpener(openWhHub);
    const triggerHub = () => {
      openWhHub();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    // v13+ — объект-словарь групп (onChange, без устаревшего onClick); ветка
    // v12 с массивом групп удалена — system.json требует минимум v14.
    // Одна группа с одним tool, открывающим меню-диалог openWhHub —
    // было 8 однокнопочных групп, стало 1 иконка (см. openWhHub выше).
    // onChange только у tool'а: при смене контрола Foundry зовёт и групповой,
    // и инструментный колбэк (#postActivate), двойная подписка открывала два
    // одинаковых диалога друг на друге.
    // onChange(event, active) зовётся Foundry и на активацию, и на деактивацию
    // tool'а (SceneControls#postActivate/#preActivate) — наш собственный
    // triggerHub через 60мс сам переключает контрол обратно на "tokens", это
    // и есть деактивация «open», без проверки active второй вызов открывал
    // тот же диалог ещё раз (подтверждено вживую 25.08.2026).
    if (controls && typeof controls === "object" && !Array.isArray(controls)) {
      controls["wh-hub"] = {
        name: "wh-hub", title: "Doom BC", icon: ICON, order: 90, visible: true,
        tools: {
          open: { name: "open", title: "Doom BC", icon: ICON,
                  order: 1, button: true, onChange: (event, active) => { if (active) triggerHub(); } }
        },
        activeTool: "open"
      };
    }
  } catch (e) { console.warn("warhammer-dbc | scene control", e); }
});

// ── Встроенный трей костей (замена модулю Dice Tray) ───────────────────────────
const WH_DICE = [4, 6, 8, 10, 12, 20, 100];
const _dt = { pool: {}, qty: 1, mod: 0, keep: null };
function _whDTFormula() {
  const parts = [];
  for (const d of WH_DICE) { const n = _dt.pool[d] || 0; if (n) parts.push(`${n}d${d}${_dt.keep || ""}`); }
  let f = parts.join(" + ");
  if (_dt.mod) f += (_dt.mod > 0 ? ` + ${_dt.mod}` : ` - ${Math.abs(_dt.mod)}`);
  return f;
}
function _whRenderTray(tray) {
  const formula = _whDTFormula();
  const fEl = tray.querySelector(".wh-dt-formula");
  if (fEl) fEl.textContent = formula || "— выберите кубы —";
  // Дубль формулы в заголовке — чтобы набранное было видно и в свёрнутом виде.
  const hEl = tray.querySelector(".wh-dt-head-formula");
  if (hEl) hEl.textContent = formula || "";
  const q = tray.querySelector(".wh-dt-qty"); if (q) q.textContent = "×" + _dt.qty;
  const m = tray.querySelector(".wh-dt-mod"); if (m) m.textContent = (_dt.mod >= 0 ? "+" : "") + _dt.mod;
  tray.querySelectorAll(".wh-dt-keep").forEach(b => b.classList.toggle("on", b.dataset.act === _dt.keep));
}
async function _whRollTray(tray) {
  const f = _whDTFormula(); if (!f) return;
  try {
    const roll = new Roll(f);
    await roll.toMessage({ speaker: ChatMessage.getSpeaker(), flavor: "🎲 Бросок костей" });
  } catch (e) { ui.notifications.warn("Не удалось бросить: " + e.message); }
  _dt.pool = {}; _whRenderTray(tray);
}
function _whBindTray(tray) {
  tray.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (b.dataset.d) { _dt.pool[b.dataset.d] = (_dt.pool[b.dataset.d] || 0) + _dt.qty; }
    else switch (b.dataset.act) {
      case "qu": _dt.qty = Math.min(20, _dt.qty + 1); break;
      case "qd": _dt.qty = Math.max(1, _dt.qty - 1); break;
      case "mu": _dt.mod++; break;
      case "md": _dt.mod--; break;
      case "kh": _dt.keep = _dt.keep === "kh" ? null : "kh"; break;
      case "kl": _dt.keep = _dt.keep === "kl" ? null : "kl"; break;
      case "clear": _dt.pool = {}; _dt.mod = 0; _dt.keep = null; break;
      case "roll": _whRollTray(tray); return;
    }
    _whRenderTray(tray);
  });
}
function _whBuildTray() {
  const dice = WH_DICE.map(d => `<button class="wh-dt-die" data-d="${d}">d${d}</button>`).join("");
  const tray = document.createElement("div");
  // Лоток занимает много места над полем ввода, поэтому по умолчанию свёрнут:
  // видна только узкая полоска-заголовок. Состояние помним в localStorage.
  const collapsed = localStorage.getItem("wh-dice-tray-collapsed") !== "0";
  tray.className = "wh-dice-tray" + (collapsed ? " is-collapsed" : "");
  tray.innerHTML = `
    <div class="wh-dt-head" title="Свернуть/развернуть лоток кубов">
      <span class="wh-dt-caret">${collapsed ? "▸" : "▾"}</span>
      <span class="wh-dt-title">Кубы</span>
      <span class="wh-dt-head-formula"></span>
    </div>
    <div class="wh-dt-body">
    <div class="wh-dt-formula">— выберите кубы —</div>
    <div class="wh-dt-dice">${dice}</div>
    <div class="wh-dt-row">
      <span class="wh-dt-grp" title="кубов за клик">
        <button class="wh-dt-step" data-act="qd">−</button>
        <span class="wh-dt-qty">×1</span>
        <button class="wh-dt-step" data-act="qu">+</button>
      </span>
      <button class="wh-dt-keep" data-act="kh" title="оставить высший">KH</button>
      <button class="wh-dt-keep" data-act="kl" title="оставить низший">KL</button>
      <span class="wh-dt-grp" title="модификатор броска">
        <button class="wh-dt-step" data-act="md">−</button>
        <span class="wh-dt-mod">+0</span>
        <button class="wh-dt-step" data-act="mu">+</button>
      </span>
    </div>
    <div class="wh-dt-row wh-dt-row-actions">
      <button class="wh-dt-clear" data-act="clear" title="очистить">✕ Сброс</button>
      <button class="wh-dt-roll" data-act="roll">Бросок</button>
    </div>
    </div>`;
  // Сворачивание по клику на заголовок.
  tray.querySelector(".wh-dt-head")?.addEventListener("click", () => {
    const now = tray.classList.toggle("is-collapsed");
    tray.querySelector(".wh-dt-caret").textContent = now ? "▸" : "▾";
    localStorage.setItem("wh-dice-tray-collapsed", now ? "1" : "0");
  });
  _whBindTray(tray);
  _whRenderTray(tray);
  return tray;
}
// Идемпотентный монтаж: трей должен жить ВНУТРИ панели чата в сайдбаре, над
// полем ввода. НЕ цепляемся к плавающему полю в #chat-notifications (оно висит
// над хотбаром/кнопками режима броска и перекрывает их).
function _whMountTray() {
  try {
    if (document.querySelector(".wh-dice-tray")) return;
    // Все поля ввода чата; выбираем то, что в сайдбаре и НЕ во всплывающих
    // уведомлениях (#chat-notifications висит над хотбаром и перекрывает UI).
    const tas = [...document.querySelectorAll(
      "#chat-message, textarea[name='chatmessage'], .chat-input textarea, textarea[name='content']"
    )].filter(t => !t.closest("#chat-notifications, #chat-popout"));
    const ta = tas.find(t => t.closest("#sidebar")) || tas[0];
    if (!ta) return;
    const anchor = ta.closest("#chat-form, form, .chat-input, .chat-form") || ta;
    if (!anchor.parentElement) return;
    anchor.parentElement.insertBefore(_whBuildTray(), anchor);
  } catch (e) { console.warn("warhammer-dbc | dice tray", e); }
}
Hooks.on("renderChatLog", _whMountTray);
Hooks.on("renderChatInput", _whMountTray);
Hooks.on("renderSidebarTab", _whMountTray);
Hooks.on("renderSidebar", _whMountTray);
Hooks.on("collapseSidebar", () => setTimeout(_whMountTray, 50));
Hooks.once("ready", () => setTimeout(_whMountTray, 200));

// ── Обозреватель компендиумов: кнопка в шапке вкладки «Компендиумы» ───────────
Hooks.on("renderCompendiumDirectory", (app, html) => {
  const actions = html.querySelector(".header-actions.action-buttons") || html.querySelector(".header-actions");
  if (!actions || actions.querySelector(".wh-compendium-browser-btn")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "wh-compendium-browser-btn";
  btn.innerHTML = '<i class="fa-solid fa-atlas"></i><span>Обозреватель компендиумов</span>';
  btn.addEventListener("click", ev => { ev.preventDefault(); openCompendiumBrowser(); });
  actions.appendChild(btn);
});

// ── Токен корабля: по умолчанию вписывание текстуры = «Покрытие» (cover) ──────
// Тематическая иконка для нового предмета (если стоит дефолтная Foundry).
Hooks.on("preCreateItem", (doc, data) => {
  try {
    if (!isGenericImg(doc.img)) return;
    const icon = itemIconFor(data?.type ?? doc.type, doc.system ?? {});
    if (icon) doc.updateSource({ img: icon });
  } catch (e) { /* не мешаем созданию предмета */ }
});

// Иммунитет ко всем болезням (New Men / Новые Люди — Йигори, возможность
// immunity.disease): броска на заражение в системе нет, болезнь ГМ кладёт на
// лист предметом — ровно это и перехватывается. Отказ виден, а не молчалив.
Hooks.on("preCreateItem", (doc) => {
  const actor = doc.parent;
  if (!actor || actor.documentName !== "Actor") return;
  if (!diseaseCreateBlocked(actor, doc.type)) return;
  ui.notifications?.info(`${actor.name}: иммунитет к болезням — «${doc.name}» не ложится на лист.`);
  return false;
});

Hooks.on("preCreateActor", (doc, data) => {
  // По умолчанию у всех акторов: отображаемое имя «При наведении всеми»,
  // а имя токена = имени актора.
  const dm = CONST.TOKEN_DISPLAY_MODES.HOVER;
  const ptUpd = {};
  if ((doc.prototypeToken?.displayName ?? null) !== dm) ptUpd.displayName = dm;
  if (!doc.prototypeToken?.name && doc.name) ptUpd.name = doc.name;
  if (Object.keys(ptUpd).length) doc.updateSource({ prototypeToken: ptUpd });

  // Иконки по умолчанию для типов системы (вместо дефолтной mystery-man Foundry).
  const ICONS = {
    starSystem: "systems/warhammer-dbc/assets/map-icons/system.svg",
    character:  "systems/warhammer-dbc/assets/actor-icons/character.svg",
    ship:       "systems/warhammer-dbc/assets/actor-icons/ship.svg",
    horde:      "systems/warhammer-dbc/assets/actor-icons/horde.svg",
    vehicle:    "systems/warhammer-dbc/assets/actor-icons/vehicle.svg"
  };
  const icon = ICONS[data?.type];
  const isDefault = !doc.img || /mystery-man\.svg$/.test(doc.img);
  if (icon && isDefault) {
    const upd = { img: icon };
    // Текстуру токена тоже ставим, если она дефолтная.
    const tImg = doc.prototypeToken?.texture?.src;
    if (!tImg || /mystery-man\.svg$/.test(tImg)) {
      upd.prototypeToken = { texture: { src: icon } };
    }
    doc.updateSource(upd);
  }

  // Новые звёздные системы НЕ входят в протекторат (только ручное добавление).
  if (data?.type === "starSystem") {
    const upd = { "system.inProtectorate": false, "system.discovered": false };
    const defSec = game.settings.get("warhammer-dbc", "defaultSector");
    if (defSec && !doc.system.sector) upd["system.sector"] = defSec;
    doc.updateSource(upd);
  }

  if (data?.type !== "ship") return;
  doc.updateSource({
    prototypeToken: {
      texture: { fit: "cover" },
      sight:   { enabled: false },
      actorLink: false     // корабли — непривязанные токены по умолчанию
    }
  });
});

// ── Иконка/размер/цвет токена корабля по классу корпуса и отношению ──────────
// Применяется при установке корпуса (component kind=hull) и смене отношения/типа.
async function applyShipIdentity(actor) {
  if (!actor || actor.type !== "ship") return;
  if (game.users.activeGM !== game.user) return;   // применяет ровно один ГМ
  const id = computeShipIdentity(actor);
  if (!id) return;
  try {
    await actor.update({
      img: id.icon,
      "prototypeToken.texture.src":  id.icon,
      "prototypeToken.texture.tint": id.tint,
      "prototypeToken.texture.fit":  "cover",
      "prototypeToken.width":  id.width,
      "prototypeToken.height": id.height,
      "prototypeToken.disposition": id.disposition
    });
    for (const scene of game.scenes) {
      // Все токены этого корабля (в т.ч. непривязанные) — токен-поля применяются напрямую.
      const toks = scene.tokens.filter(t => t.actorId === actor.id);
      if (!toks.length) continue;
      await scene.updateEmbeddedDocuments("Token", toks.map(t => ({
        _id: t.id,
        "texture.src":  id.icon,
        "texture.tint": id.tint,
        "texture.fit":  "cover",
        width: id.width, height: id.height,
        disposition: id.disposition
      })));
    }
  } catch (e) { console.warn("Warhammer DBC | applyShipIdentity:", e); }
}

// Корпус: новый тип shipHull; component[kind=hull] — легаси до миграции.
const _isHullComp = (item) => item?.type === "shipHull"
  || (item?.type === "component" && item.system?.kind === "hull");
Hooks.on("createItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item)) applyShipIdentity(item.parent); });
Hooks.on("deleteItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item)) applyShipIdentity(item.parent); });
Hooks.on("updateItem", (item, ch) => { if (item.parent?.type === "ship" && _isHullComp(item) && ch.name !== undefined) applyShipIdentity(item.parent); });
Hooks.on("updateActor", (doc, ch) => {
  if (doc.type === "ship" && (ch.system?.shipRelation !== undefined || ch.system?.shipType !== undefined)) applyShipIdentity(doc);
});

// ── Корабль/Техника не доворачивают «перед» от простого перетаскивания токена ─
// Foundry v13 (core.tokenAutoRotate, мировая настройка, по умолчанию включена)
// сам разворачивает ЛЮБОЙ токен по направлению перемещения при обычном drag/
// клавиатурном движении. Для этих двух типов «перед» несёт игровой смысл:
//   - ship    — сектора орудий/щитов корабля, меняются манёвром Поворота
//               (часть Скорости хода), не простым перетаскиванием по карте;
//   - vehicle — vehicleMount.hArc/vArc (module/rules/facing.mjs::isWithinMountArc,
//               живой код — sheets/vehicle-sheet.mjs таргетинг орудий техники)
//               считаются от rotation токена; случайный доворот молча меняет,
//               какие цели фронтальное/бортовое орудие вообще может достать.
// preMoveToken — единственная точка, где Foundry разрешает системе погасить
// автоповорот ДО того, как он посчитает и запишет новый rotation (см.
// TokenDocument#_preUpdateMovement/#rotateInMovementDirection): movement —
// заморожен, но autoRotate/showRuler остаются перезаписываемыми полями.
const FIXED_FACING_ACTOR_TYPES = new Set(["ship", "vehicle"]);
export function disableFixedFacingAutoRotate(tokenDoc, movement) {
  if (FIXED_FACING_ACTOR_TYPES.has(tokenDoc?.actor?.type)) movement.autoRotate = false;
}
Hooks.on("preMoveToken", disableFixedFacingAutoRotate);

// ── core.tokenAutoRotate — системный дефолт: выключен ─────────────────────────
// Хук выше защищает ship/vehicle НЕЗАВИСИМО от этой настройки — но она же
// касается и остальных типов: Cloak (combat/facing.mjs::isFrontArcHit) и
// Скрытная Атака (isOutsideDefenderView) тоже читают rotation защищающегося.
// В системе, где «перед» персонажа — явный сектор обзора/защиты (не просто
// картинка), автоповорот от простого перетаскивания — тот же класс бага,
// что был у Корабля, только шире. Пишем дефолт ОДИН раз, только ГМ, и только
// если настройка мира ещё нигде не трогалась осознанно — тот же принцип, что
// у applyBookDiagonalDefaultOnce (module/combat/tactical-map.mjs, стр. 31):
// once — значит once, вернул ГМ настройку обратно руками (в т.ч. на true) —
// это уже не наше дело.
export function shouldApplyTokenAutoRotateDefault({ alreadyApplied, currentAutoRotate }) {
  if (alreadyApplied) return false;
  return currentAutoRotate === true;   // всё ещё нетронутый дефолт ядра Foundry
}

export function registerTokenAutoRotateDefaultSetting() {
  game.settings.register("warhammer-dbc", "tokenAutoRotateDefaultApplied", {
    scope: "world", config: false, type: Boolean, default: false
  });
}

export async function applyTokenAutoRotateDefaultOnce() {
  if (!game.user?.isGM) return;
  const alreadyApplied = !!game.settings.get("warhammer-dbc", "tokenAutoRotateDefaultApplied");
  const currentAutoRotate = game.settings.get("core", "tokenAutoRotate");
  if (shouldApplyTokenAutoRotateDefault({ alreadyApplied, currentAutoRotate })) {
    await game.settings.set("core", "tokenAutoRotate", false);
  }
  await game.settings.set("warhammer-dbc", "tokenAutoRotateDefaultApplied", true);
}

// ── Имя актора → имя токена; арт актора → текстура токена ────────────────────
// В preUpdate дописываем изменения в прототип-токен той же операции.
Hooks.on("preUpdateActor", (doc, changes) => {
  // Регенерация Йигори: потеря части тела получает таймер отрастания (wdbc-yffxj).
  regenOnPreUpdate(doc, changes);
  if (typeof changes.name === "string") {
    foundry.utils.setProperty(changes, "prototypeToken.name", changes.name);
  }
  // Арт → токен для всех, кроме кораблей (у кораблей токен-иконка управляется классом корпуса).
  if (typeof changes.img === "string" && doc.type !== "ship") {
    foundry.utils.setProperty(changes, "prototypeToken.texture.src", changes.img);
  }
});

// Размещённые (привязанные) токены тоже подхватывают новое имя/арт актора.
Hooks.on("updateActor", async (doc, changes) => {
  if (!game.user.isGM) return;
  const nameChanged = typeof changes.name === "string";
  const imgChanged  = typeof changes.img === "string" && doc.type !== "ship";
  if (!nameChanged && !imgChanged) return;
  for (const scene of game.scenes) {
    const toks = scene.tokens.filter(t => t.actorId === doc.id && t.actorLink);
    if (!toks.length) continue;
    const upd = toks.map(t => {
      const u = { _id: t.id };
      if (nameChanged) u.name = changes.name;
      if (imgChanged)  u["texture.src"] = changes.img;
      return u;
    });
    try { await scene.updateEmbeddedDocuments("Token", upd); }
    catch (e) { console.warn("Warhammer DBC | sync token name/art:", e); }
  }
});

// ── Тактическая карта (wdbc-8k0i): живой ресинк размера токена ────────────────
// Раса (Огрин и т.п.) или надетая/снятая крупная броня (Терминаторская)
// меняют Базу актора — prototypeToken.width/height И уже стоящие на сцене
// токены обновляются сразу, без пересоздания токена (см. combat/tactical-map.mjs).
Hooks.on("updateActor", (doc, changes) => {
  if (!game.user.isGM) return;
  if (changes.system?.race === undefined && changes.system?.subrace === undefined) return;
  syncTokenBaseSize(doc);
});
// Гейт на largeBase: обычная броня Базу не меняет никогда, а без фильтра
// массовый импорт снаряжения гонял бы ресинк на каждый предмет.
Hooks.on("createItem", (item) => {
  if (game.user.isGM && item.type === "armor" && item.system?.largeBase && item.parent) syncTokenBaseSize(item.parent);
});
Hooks.on("deleteItem", (item) => {
  if (game.user.isGM && item.type === "armor" && item.system?.largeBase && item.parent) syncTokenBaseSize(item.parent);
});
// Символ Власти (wdbc-xxb7) — одноразовая перестройка Черт при получении
// (Natural Weapons → Deadly Natural Weapons, снятие Stepchildren of the
// Gods) — module/combat/beastman-shaman.mjs::applySymbolOfPowerGrant,
// сама функция идемпотентна флагом (может сработать на каждом клиенте).
Hooks.on("createItem", (item) => {
  if (item.type === "trait" && item.parent && hasSymbolOfPower(item.parent)) applySymbolOfPowerGrant(item.parent);
});
Hooks.on("updateItem", (item, changes) => {
  if (!game.user.isGM || item.type !== "armor" || !item.parent) return;
  if (changes.system?.equipped === undefined && changes.system?.largeBase === undefined) return;
  syncTokenBaseSize(item.parent);
});

// Эффекты записей Конструктора с условием «Когда» от брони (Чемпион-Терминатор:
// +5 к WS/BS только в Терминаторской броне, sahara 5-5134) включаются и гаснут
// вместе с бронёй: надели, сняли, выдали, убрали — пересверяем disabled.
Hooks.on("updateItem", async (item, changes, options, userId) => {
  if (game.user.id !== userId || item.type !== "armor" || !(item.parent instanceof Actor)) return;
  if (changes.system?.equipped === undefined) return;
  await syncWhenGatedEffects(item.parent);
  await applyPendingWhenEntries(item.parent);
});
for (const hook of ["createItem", "deleteItem"]) {
  Hooks.on(hook, async (item, options, userId) => {
    if (game.user.id !== userId || item.type !== "armor" || !(item.parent instanceof Actor)) return;
    await syncWhenGatedEffects(item.parent);
    await applyPendingWhenEntries(item.parent);
  });
}

// Разовые записи с «Когда» от брони (Черты, ИЛИ-выбор +5 к Характеристике
// Чемпиона-Терминатора), пропущенные при выдаче, пока броня лежала в рюкзаке:
// надели броню — доигрываем (5-c24e).
async function applyPendingWhenEntries(actor) {
  for (const it of actor.items.contents ?? [...actor.items]) {
    if (it.type !== "armor" && hasPendingWhenEntries(it)) await applyItemMechanics(it);
  }
}

// Best.Q-биоимплант Друкхари (wdbc-ukpu, шаг 3): выбор бонусного эффекта при
// получении — module/apps/implant-bestq-choice.mjs. Два случая создания
// одного и того же результата (Качество уже "best" в момент попадания на
// актора, или его выставили дропдауном ПОСЛЕ), поэтому два хука, тем же
// приёмом, что и Кибернетическое Превосходство ниже (createItem+updateItem
// на одну проверку). needsBestQChoice сам гейтует «выбор уже сделан» через
// system.chosenEffects — второй показ диалога не грозит ни одному из хуков.
Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!(item.parent instanceof Actor) || !needsBestQChoice(item)) return;
  await runBestQChoice(item);
});
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId) return;
  // Рана в Реальности (Талант Псайканы, пачка I2): поддержание/пометка «бесплатно» меняют радиус её ауры.
  await onWoundRelevantItemChange(item, changed);
  if (changed?.system?.quality === undefined) return;
  if (!(item.parent instanceof Actor) || !needsBestQChoice(item)) return;
  await runBestQChoice(item);
});

// Вольтагейст Щит (core-7 п.6, combat/voltagheist.mjs): щит-купол на акторе,
// пока чудо в Процессах — встал/снят Процесс, чудо пришло или ушло; на ready ГМ
// досинхронизирует мир (Щит, вставший в Процессы до этой версии, купола не имел).
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId || !(item.parent instanceof Actor) || !isVoltagheistShieldMiracle(item)) return;
  if (changed?.system?.sustained === undefined) return;
  await syncVoltagheistShield(item.parent);
});
for (const hook of ["createItem", "deleteItem"]) {
  Hooks.on(hook, async (item, options, userId) => {
    if (game.user.id !== userId || !(item.parent instanceof Actor) || !isVoltagheistShieldMiracle(item)) return;
    await syncVoltagheistShield(item.parent);
  });
}
Hooks.once("ready", async () => {
  if (game.user?.isActiveGM ?? game.user?.isGM) await syncAllVoltagheistShields();
});

// Кэш библиотек Происхождения и Предсказаний для дропдаунов в шапке листа.
initPackCaches();

// Дерево фракций для предикатов правил: каталог лежит в компендиуме, а разбор
// цепочки предков обязан быть чистыми функциями — см. module/rules/factions.mjs.
initFactionIndex();

// Пак первичен, константа — запасной путь: Бог Таланта (Покровительство),
// профиль Орудия техники (свап на разъёме) и каталог биоимплантов Друкхари
// (Мастерская) — три места, где раньше только константа, теперь сперва
// компендиум. initTalentGodIndex() существовал в patronage.mjs, но не был
// здесь зарегистрирован — кэш никогда не строился, и код молча всегда падал
// в запасной путь константы (найдено 30.08.2026 при переносе того же приёма
// на vehicle-weapons-library.mjs и drukhari-bio.mjs).
initTalentGodIndex();
initVehicleWeaponIndex();
initBioImplantCatalog();

// Группа (папка) и Ступень Таланта для альтернативы при дубле (wdbc-91b) —
// тот же приём «пак первичен», что и три строки выше: кэш из обоих паков
// Талантов, константа — запасной путь до его построения.
initTalentGroupIndex();

/** Просил ли ГМ открыть библиотеки (настройка protectCompendiumEdits выше). */
function _libsUnlocked() {
  try { return game.settings.get("warhammer-dbc", "protectCompendiumEdits") === true; }
  catch (e) { return false; }
}

// ─── Типы изменений ActiveEffect "divideUp"/"divideDown" (Конструктор эффектов) ──
// У ядра Foundry нет деления как типа change (только add/subtract/multiply/
// override/upgrade/downgrade) — а «Конструктор эффектов» (effect-builder.mjs)
// позволяет собрать «÷ с округлением вверх/вниз» без кода. Любой change.type,
// не входящий в штатный список, идёт через ActiveEffect._applyChangeCustom(),
// который по умолчанию просто вызывает хук "applyActiveEffect" — штатная точка
// расширения (client/documents/active-effect.mjs), а не патч ядра. Хук должен
// сам прочитать/записать значение через foundry.utils.get/setProperty —
// фреймворк сам сравнит "до/после" и оформит правку.
Hooks.on("applyActiveEffect", (targetDoc, change) => {
  if (change.type !== "divideUp" && change.type !== "divideDown") return;
  const divisor = Number(change.value);
  if (!divisor) return;
  const current = Number(foundry.utils.getProperty(targetDoc, change.key)) || 0;
  const raw = current / divisor;
  const rounded = change.type === "divideUp" ? Math.ceil(raw) : Math.floor(raw);
  foundry.utils.setProperty(targetDoc, change.key, rounded);
});

// ─── Миграция: system.effects.* существующих предметов → embedded ActiveEffect ──
// Сама миграция — в module/migrations/item-effects.mjs (проверяется без Foundry).
//
// Замки библиотек приводятся к настройке здесь же и строго до миграции:
// миграция снимает замок с пака и возвращает его, каким взяла, а Foundry
// соседние ready-хуки не дожидается — в разных хуках она читала бы замок
// посреди чужой правки и закрывала паки, которые ГМ просил открыть.
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  await setSystemPackLocks(!_libsUnlocked());
  // Пустой компендиум системы = база под него не собрана. Молча это выглядит
  // как «контент забыли», поэтому ГМу говорится сразу и с командой починки.
  warnEmptySystemPacks(game.packs);
  // wdbc-059h: сама migrateAllItemEffects уже изолирует сбой ОДНОГО предмета
  // (try/catch внутри неё, не здесь) — этот try защищает только на случай,
  // если что-то упадёт СНАРУЖИ обоих её циклов (например, game.packs.get
  // бросит на самой настройке компендиумов); у этой миграции нет версии-
  // гейта, она идёт заново на каждой загрузке, поэтому здесь нечего штамповать.
  try { await migrateAllItemEffects(); }
  catch (e) { console.error("Warhammer DBC | Миграция эффектов:", e); }
});

/* ═══════════════ ДВУПРОФИЛЬНЫЕ ПРЕДМЕТЫ (снаряжение + оружие) ═══════════════
 * Часть снаряжения и инструментов имеет собственный боевой профиль
 * (Нартеций, Нуль Жезл, Икона Хаоса…). Он лежит отдельным предметом в
 * компендиуме оружия, а исходный предмет ссылается на него полем
 * system.linkedWeapon. Здесь эта пара живёт как одно целое: добавили один —
 * появился второй, удалили любой — ушли оба.
 *
 * Связь держится на флагах:
 *   twinId — у носителя (снаряжение/инструмент): id его боевого профиля;
 *   twinOf — у боевого профиля: id носителя.
 * Хуки, а не обработчик кнопки, — чтобы работали ВСЕ пути добавления:
 * библиотека, перетаскивание из компендиума, копирование листа.
 */
const TWIN_FLAG = "warhammer-dbc";
// id, чьё удаление мы инициировали сами: их хук должен промолчать, иначе
// пара начнёт удалять друг друга по кругу.
const _twinDeleting = new Set();

/** Ищет предмет оружия в компендиуме по точному имени. */
async function _twinLookup(name) {
  const pack = game.packs.get("warhammer-dbc.weapons");
  if (!pack) return null;
  const idx = await pack.getIndex();
  const hit = idx.find(e => e.name === name);
  return hit ? await pack.getDocument(hit._id) : null;
}

// Автоматика при получении предмета — единый Конструктор (вкладка
// «Механика», module/apps/mechanics.mjs: ± Характеристика/Черта/Талант/
// Навык/Код, группы И/ИЛИ) плюс runAutoScripts() для предметов в СТАРОМ
// плоском/массивном формате скриптов (до объединения — см. item-script.mjs),
// которые ещё могут где-то остаться. game.user.id !== userId — тот же приём,
// что и у пары боевых профилей ниже: createItem рассылается всем клиентам,
// а выполнить/применить должен только клиент того, кто реально создал
// документ (иначе выполнится у каждого).
/**
 * Раса/субраса, попавшая на актора мимо листа — макросом, скриптом,
 * копированием. Флаг originGrant ставит сам applyRace, поэтому его
 * собственная выдача сюда не возвращается и цикла не образует.
 *
 * Ключ — тем же правилом, что и кэш библиотеки (raceKeyOf: system.key или id
 * документа), а не «system.key || ''»: пустая строка на пути применения
 * означает «снять расу», и раса без заполненного ключа стирала бы персонажа
 * тем же способом, что чинит Находка C1 у дропа на лист (wdbc-n1k). Если
 * ключ не определился вовсе (документ без id — на практике не бывает, но
 * отказ явный, а не тихое снятие) — предмет всё равно убираем с актора, но
 * применение не зовём.
 */
export async function handleStrayRaceItem(item, actor) {
  const key = raceKeyOf(item);
  await item.delete();
  if (!key) {
    ui.notifications?.error(
      `Не удалось определить ключ ${item.type === "race" ? "расы" : "субрасы"} у «${item.name}» — предмет снят с актора без применения.`);
    return;
  }
  if (item.type === "race") await applyRace(actor, key);
  else await applySubrace(actor, key);
}

/**
 * Основной обработчик создания предмета — вынесен в именованную функцию,
 * чтобы ветку SKIP_MECHANICS_HOOK можно было проверить тестом напрямую:
 * Hooks.on в тестовом стенде — пустышка (foundry-stub.mjs), сама подписка
 * не срабатывает никогда.
 */
export async function handleItemCreated(item, options, userId) {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;

  // Свой clientId-фильтр выше уже не даёт каждому подключённому клиенту
  // повторить удаление и применение самому.
  if (["race", "subrace"].includes(item.type) && !item.getFlag("warhammer-dbc", "originGrant")) {
    return handleStrayRaceItem(item, actor);
  }

  await runAutoScripts(item);
  // Броненосец: Божественные Латы (АР 8/10/8/8) — отдельная броня, выдаётся при
  // любом появлении архетипа на акторе (покупка, Мутация «Доспехи Богов»,
  // перетаскивание) — независимо от Механики и её SKIP_MECHANICS_HOOK.
  if (isIroncladArchetypeItem(item)) await ensureDivinePlateArmour(actor);
  // Носитель расы/субрасы (originGrant стоит — страховка выше его не трогает)
  // уже получил свою Механику СИНХРОННО внутри applyRace/applySubrace
  // (module/apps/races.mjs) — опция SKIP_MECHANICS_HOOK в контексте создания
  // говорит этому хуку не применять её ещё раз.
  //
  // Идемпотентность applyItemMechanics (флаг mechanicsApplied) здесь НЕ
  // спасает, хотя раньше в комментарии на этом месте было обратное
  // утверждение — оно было ошибкой, которую поймало ревью. appliedEntryIds
  // читает флаг в САМОМ НАЧАЛЕ applyItemMechanics, а пишется он в конце.
  // Прямой вызов из applyRace и этот вызов из хука — два НЕЗАВИСИМЫХ старта:
  // если прямой вызов успевает уйти в реальные createEmbeddedDocuments по
  // каждой выдаваемой Черте (сетевые round-trip'ы в живом Foundry) дольше,
  // чем этот хук доходит до своего applyItemMechanics, оба читают один и тот
  // же ПУСТОЙ флаг и оба выдают Черты целиком — Астартес получил бы их
  // дважды. Раньше это не ловилось тестами: Hooks.on в стенде — пустышка,
  // поэтому в тестах отрабатывал только прямой вызов, и «зелёный» прогон
  // ничего про эту гонку не доказывал.
  if (options?.[SKIP_MECHANICS_HOOK]) return;
  await applyItemMechanics(item);
}

Hooks.on("createItem", handleItemCreated);

// Механику правят и на предмете, который УЖЕ лежит у актора: Черта из
// библиотеки приезжает пикером пустой, и настраивают её прямо на листе. Это
// ЕДИНСТВЕННАЯ точка, реагирующая на правку Механики, — лист предмета сам
// пересборку не зовёт: ядро зовёт хук синхронно, ещё до того как setFlag на
// листе вернёт управление, и два прогона успели бы завести по эффекту на одну
// запись.
//
// У предмета на акторе идёт полное применение: долговечные записи
// пересобираются, РАЗОВЫЕ (Порча, Раны, выдача Черты/снаряжения, Код)
// отыгрываются по одной, каждая свой первый раз. Предмету в списке мира актора
// нет — там только пересборка эффектов, чтобы вкладка «Эффекты» показывала то,
// что настроено, ещё до броска на лист.
//
// Что именно считается «правкой Механики» — mechanicsRelevantChange
// (module/apps/mechanics.mjs): сами группы Конструктора (flags.mechanics) И
// бросок/реролл субмутации (system.submutation.* из apps/submutations.mjs) —
// он меняет гейт when.submutations, без пересборки гейтованные записи не
// выдались бы никогда. Собственные записи Конструктора (mechanicsApplied,
// rollMods, system.effects от weaponProp) под предикат не попадают — рекурсии
// нет.
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId) return;
  // Качество сменили — записи с гейтом «Когда Качество» (эффекты, Таланты
  // импланта: Модуль Агрессии) пересобираются сразу; поле system.quality под
  // «правку Механики» ниже не попадает.
  await onItemQualityChanged(item, changed);
  // Рейтинг Черты сменили (Укус (1) → (3)) — пересчитать урон выданных ею
  // интегральных атак (wdbc-o368c); полное применение Механики тут не нужно.
  // Долговечные записи со значением «rating» (+X Бонуса шаблона Unnatural,
  // +X SPD Двусоставного) тоже пересобираются: сверка идемпотентна и без
  // формулы от рейтинга ничего не пишет (19.11.2026).
  if (changed?.system?.rating !== undefined && item.parent instanceof Actor
      && !mechanicsRelevantChange(changed)) {
    await syncMechanicsEffects(item);
    return syncGrantedEquipment(item);
  }
  // Интегральная атака надеваемого предмета — пока он надет.
  if (changed?.system?.equipped !== undefined && !mechanicsRelevantChange(changed)) await syncIntegralAttacksOnEquip(item);
  // Аура психосилы: радиус от эPR каста (core-6 п.3) — новый каст пересчитывает радиус.
  if (item.type === "psychicPower" && changed?.system?.sustainedEpr !== undefined && item.parent instanceof Actor
      && !mechanicsRelevantChange(changed)) return syncAuraFlag(item);
  if (!mechanicsRelevantChange(changed)) return;
  if (item.parent instanceof Actor) await applyItemMechanics(item);
  else await syncMechanicsEffects(item);
});

// Психосила включилась/погасла (поддержание, срок) или сменила эPR каста — её
// Черты, Таланты, снаряжение и формулы «pr» пересобираются (core-6 6a,
// rules/psy-grants.mjs). Раньше включение поддержания гасило/зажигало только
// ActiveEffect: Камнеходец не получал Burrower. userId-гвард — одна копия выдачи.
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId || item.type !== "psychicPower" || !(item.parent instanceof Actor)) return;
  const ch = psyMechanicsChange(changed);
  if (ch.sync) await syncPsyPowerMechanics(item, { epr: ch.epr });
});
// Техночудо встало в Процессы или вышло (или Славословие скомпилировано): его
// выдачи Черт/Талантов/снаряжения следуют за активностью так же, как у психосил
// (core-7 п.6, Маглев: Flyer/Hoverer, пока чудо в Процессах).
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId || item.type !== "techPower" || !(item.parent instanceof Actor)) return;
  // Срок без Процесса (пачка Ж) — та же метка psyTimed, что у психосил.
  if (changed?.system?.sustained === undefined && changed?.system?.compiled === undefined
      && !psyMechanicsChange(changed).sync) return;
  await syncPsyPowerMechanics(item);
});

// Выдача Черт/Талантов с условием «Когда Ярость/Тир Ран/Состояние/Покровитель» (wdbc-0diqq)
// зависит от состояния АКТОРА, а не предмета: на смену этого состояния
// пересверяем такие выдачи (снять — условие пропало, выдать — вернулось).
// userId-гвард — иначе каждый клиент создал бы свою копию Черты.
Hooks.on("updateActor", async (actor, changed, options, userId) => {
  if (game.user.id !== userId) return;
  // Рана в Реальности: Порча меняет Cor.b, а с ним радиус ауры (Cor.b×2 м).
  await onWoundRelevantActorChange(actor, changed);
  const sys = changed?.system;
  if (!sys || (sys.inRage === undefined && sys.wounds === undefined
      && sys.conditions === undefined && sys.patronGod === undefined)) return;
  for (const item of actor.items.contents ?? [...actor.items]) {
    if (hasWhenGatedAbilityGrant(item)) await syncGrantedAbilities(item);
  }
});

// ── Cybernetic Excellence / Кибернетическое Превосходство (стр. книги,
// Механикум) — повторяемый Талант (hasRating), каждая покупка ставит бионич.
// руку и должна поднять Трейт Multiple Arms на 1 (module/apps/cybernetic-
// excellence.mjs держит сам Трейт в согласии с числом покупок). Три хука —
// заводят/обновляют/убирают его на создании, правке рейтинга и удалении
// самого Таланта; userId-гвард, иначе каждый подключённый клиент писал бы
// свою копию поверх других (см. doombc-foundry-v13-gotchas).
// ── Ноосфера (core-7 п.4, rules/noosphere.mjs): получил Импланты Механикум,
// Ноосферное Подключение или Латы Скитарии — тумблер подключения включается сам
// (умолчание false, а без подключения техночудеса не работают). Выключить —
// руками на вкладке ТЕХ. Создание актора с такими предметами — preCreateActor.
Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor) || actor.system?.noosphereConnected !== false) return;
  if (isNoosphereConnector(item)) await actor.update({ "system.noosphereConnected": true });
});
Hooks.on("preCreateActor", (doc, data) => {
  if (doc.system?.noosphereConnected !== false) return;
  if (hasNoosphereConnector(data?.items ?? [])) doc.updateSource({ "system.noosphereConnected": true });
});

Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!isCyberneticExcellence(item) || !(item.parent instanceof Actor)) return;
  await syncCyberneticExcellenceArms(item.parent);
});
Hooks.on("updateItem", async (item, changed, options, userId) => {
  if (game.user.id !== userId) return;
  if (changed?.system?.rating === undefined) return;
  if (!isCyberneticExcellence(item) || !(item.parent instanceof Actor)) return;
  await syncCyberneticExcellenceArms(item.parent);
});
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!isCyberneticExcellence(item) || !(item.parent instanceof Actor)) return;
  await syncCyberneticExcellenceArms(item.parent);
});

// ── Болезнь снята с листа руками (ревью core-11, В2) — запертый ею урон в
// Характеристики («не восстанавливается, пока болезнь не излечена») снова
// восстанавливается. Излечение кнопкой (combat/disease-course.mjs::cureDisease)
// уже отпирает его до удаления — повторный проход ничего не находит.
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (item?.type !== "disease" || !(item.parent instanceof Actor)) return;
  const { patch } = releaseFatigueLockFields(item.parent, `disease:${item.id}`, game.time?.worldTime ?? 0);
  if (Object.keys(patch).length) await item.parent.update(patch);
});

// ── Flesh is Weak / Плоть Слаба (Механикум, Sahara 3-cc96 п.7) — каждая копия
// Таланта поднимает рейтинг Трейта Machine на 1 (module/apps/flesh-is-weak.mjs
// держит рейтинг и броню Трейта в согласии с числом копий). Образец — хуки
// Кибернетического Превосходства выше; userId-гвард тот же. Появилась Machine
// после Таланта (Перерождение, Раса) — createItem Черты тоже запускает синхронизацию.
Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!(item.parent instanceof Actor) || !(isFleshIsWeak(item) || isMachineTrait(item))) return;
  await syncFleshIsWeak(item.parent);
  await syncMachineCopies(item.parent);
});
// Machine из двух источников (Кибернетическое Перерождение при Machine Архетипа): действует больший рейтинг.
for (const hook of ["updateItem", "deleteItem"]) {
  Hooks.on(hook, async (item, ...args) => {
    if (game.user.id !== args.at(-1) || !(item.parent instanceof Actor) || !isMachineTrait(item)) return;
    await syncMachineCopies(item.parent);
  });
}
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!(item.parent instanceof Actor) || !isFleshIsWeak(item)) return;
  await syncFleshIsWeak(item.parent);
});

// ── Дитя Тёмного Принца (Нага, module/apps/naga-traits.mjs) ────────────────
// «Начинает игру с покровительством Слаанеш, и не может потерять его»:
// Черта попала на лист — Покровитель ставится сам; смена Покровителя
// откатывается до записи. «Впервые набирая 30, 60, и 90 Inf» — выбор при
// росте Inf (и сразу при получении Черты, если порог уже пройден).
// userId-гвард — диалог и запись у того, кто правил, а не у всех клиентов.
Hooks.on("preUpdateActor", (doc, changes) => { enforceLockedPatron(doc, changes); });
Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId || !(item.parent instanceof Actor)) return;
  if (itemGrantsCapability(item, LOCKED_SLAANESH_CAPABILITY)) await grantLockedPatron(item.parent);
  if (itemGrantsCapability(item, DARK_PRINCE_MILESTONE_CAPABILITY)) await checkDarkPrinceMilestones(item.parent);
});
Hooks.on("updateActor", async (actor, changed, options, userId) => {
  if (game.user.id !== userId) return;
  if (changed?.system?.characteristics?.inf === undefined) return;
  await checkDarkPrinceMilestones(actor);
});

// Модификация пережила своего носителя (wdbc-z6em). Удалили оружие или броню,
// в которую вставлена модификация, — сама модификация остаётся на листе
// сиротой, и её бонусы обязаны погаснуть вместе с вещью. isItemActive это уже
// считает, но сохранённый флаг ActiveEffect.disabled сам не пересчитывается:
// update пришёл удалённому носителю, а не моду. Тот же вызов, что при снятии
// носителя (sheets/tabs/gear.mjs::setEquipped).
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!(item.parent instanceof Actor)) return;
  await syncOrphanedModEffects(item.parent, item.id);
});

// Мутация «Рука Смерти» (wdbc-hftn): удаление ЛЮБОЙ из двух сторон слияния
// должно снять свойства/пометки со ВТОРОЙ. Удалили саму Мутацию — снимаем
// метки weaponProps с оружия (cleanupHandOfDeath). Удалили оружие — Foundry
// его уже унёс само, чистить нечего физически, но флаги на Мутации
// (fusedWeaponId/fusedHand) остаются устаревшими — сбрасываем, иначе кнопка
// на её листе продолжит показывать несуществующее оружие как «слитое».
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  if (isHandOfDeathItem(item)) { await cleanupHandOfDeath(actor, item.id); return; }
  // Дар «Рука-Пушка» (wdbc-spsd): та же беда с обратной стороны — метка
  // «вросло» остаётся на оружии, и вернувшийся другим предметом Дар начал бы
  // действовать на него сам собой, без выбора ГМа.
  if (isGunArmGift(item)) { await cleanupGunArm(actor, item.id); return; }
  // Дар «Кровавое Пламя» (wdbc-t4m): флаги горения и добавленные Power Field/
  // Flame лежат на ОРУЖИИ, а Дар — отдельный предмет. Без уборки снятие Дара
  // оставляло оружие силовым, пламенным и с накопленным бонусом урона
  // навсегда — снять это было нечем, кроме ручной правки предмета.
  if (isBloodFlameItem(item)) { await cleanupBloodFlame(actor, item.id); return; }
  if (item.type === "weapon" && item.getFlag("warhammer-dbc", "handOfDeathSource")) {
    const source = actor.items.get(item.getFlag("warhammer-dbc", "handOfDeathSource"));
    if (source) await source.update({ [`flags.warhammer-dbc.-=fusedWeaponId`]: null, [`flags.warhammer-dbc.-=fusedHand`]: null });
  }
});

// Динамические источники аблативных Ран (wdbc-w8ws: Раковое Исцеление,
// Освежёванный, Чумной Пастырь; wdbc-utaw: Гиперрост — единственный случай,
// где получатель доли не владелец источника, а цель, в которую он попал)
// держат СВОЮ долю общего пула флагом на акторе-получателе и двигают её
// ablativeMax вместе с ablative — без этого
// клэмп rules/character.mjs::prepareCharacterDerived («осиротевший пул без
// источника должен затухать», #291) стёр бы грант на первом же такте
// расчёта. Как только общий пул уменьшается по ЛЮБОЙ причине (поглощение
// урона боевым уроном), каждая доля сжимается вслед за ним — иначе
// ablativeMax источника завис бы на историческом пике и подпитывал бы
// лишний пассивный реген (module/combat/ablative-wounds.mjs, +1/Ход).
Hooks.on("updateActor", async (actor, changed, options, userId) => {
  if (game.user.id !== userId) return;
  if (changed?.system?.wounds?.ablative === undefined) return;
  await reconcileCancerousHealingToFit(actor);
  await reconcileFlayedToFit(actor);
  await reconcilePlagueShepherdToFit(actor);
  await reconcileDaemonbloodToFit(actor);
  await reconcileKingsPlateToFit(actor);
  await reconcileBloodShieldToFit(actor);
  await reconcileEternalWarToFit(actor);
  await reconcilePsalmUnseenFortressToFit(actor);
  await reconcileHyperGrowthToFit(actor);
  if (actor.effects?.some(e => e.getFlag?.("warhammer-dbc", "cancerousHealingPenalty")))
    await syncCancerousHealingPenalty(actor);
});

// Раковое Исцеление (wdbc-w8ws): «если восстанавливает Раны лечением, лишние
// аблативные Раны теряются» — доля цели пересчитывается от текущих
// недостающих Ран при КАЖДОМ изменении её Ран/максимума (лечение, урон —
// формула сама только сжимает, никогда не растит, см.
// cancerousHealingShrinkAfterHeal). Отдельный хук от аблатив-реконсиляции
// выше: этот следит за system.wounds.value/.max, не за .ablative.
Hooks.on("updateActor", async (actor, changed, options, userId) => {
  if (game.user.id !== userId) return;
  const w = changed?.system?.wounds;
  if (!w || (w.value === undefined && w.max === undefined)) return;
  await reconcileCancerousHealingAfterHeal(actor);
});

// Откат перманентных правок характеристик/пулов, выданных шаблонами старого
// компендиума warhammer-dbc.script-library («± Значение характеристики»,
// «± Бонус характеристики», «± Очки пула») при снятии предмета с актора.
// Компендиум удалён (заменён Конструктором), но у уже выданных предметов на
// акторах эти флаги/эффекты остаются — хук держим ради обратной
// совместимости с тем, что уже роздано на живых мирах.
// {charValueApplied,charBonusApplied,poolApplied} = {stat|pool, amount} —
// не просто true именно затем, чтобы здесь было что откатывать без
// повторного разбора текста скрипта. Статус и ситуативный модификатор
// отката так и не имели.
//
// Плюс — откат Черты/Таланта, выданных записью kind:"trait"/"talent"
// Конструктора (module/apps/mechanics.mjs): при создании выданный предмет
// получает flags.warhammer-dbc.grantedByItem = <id предмета-источника>;
// здесь при удалении источника ищем на акторе всё, что он выдал, и удаляем.
Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;

  const valueApplied = item.getFlag("warhammer-dbc", "charValueApplied");
  if (valueApplied?.stat && valueApplied.amount) {
    const cur = actor.system.characteristics[valueApplied.stat]?.advance || 0;
    await actor.update({ [`system.characteristics.${valueApplied.stat}.advance`]: cur - valueApplied.amount });
  }

  const bonusApplied = item.getFlag("warhammer-dbc", "charBonusApplied");
  if (bonusApplied?.stat && bonusApplied.amount) {
    const cur = actor.system.characteristics[bonusApplied.stat]?.supernatural || 0;
    await actor.update({ [`system.characteristics.${bonusApplied.stat}.supernatural`]: cur - bonusApplied.amount });
  }

  const poolApplied = item.getFlag("warhammer-dbc", "poolApplied");
  if (poolApplied?.pool && poolApplied.amount) {
    const cur = actor.system[poolApplied.pool]?.value || 0;
    const upd = { [`system.${poolApplied.pool}.value`]: cur - poolApplied.amount };
    // max:true — Черта подняла и максимум пула (Подхалим: Лояльность Миньона), откатываем и его.
    if (poolApplied.max) upd[`system.${poolApplied.pool}.max`] = (actor.system[poolApplied.pool]?.max || 0) - poolApplied.amount;
    await actor.update(upd);
  }

  // {amount} — kind:"wounds" Конструктора (module/apps/mechanics.mjs): разовая
  // правка system.wounds.max, откат симметричен poolApplied выше.
  const woundsApplied = item.getFlag("warhammer-dbc", "woundsApplied");
  if (woundsApplied?.amount) {
    const cur = Number(actor.system.wounds?.max) || 0;
    await actor.update({ "system.wounds.max": Math.max(0, cur - woundsApplied.amount) });
  }

  // {squadUuid, amount} — kind:"cohesion" Конструктора: правка НЕ у этого
  // актора, а у отряда, в котором он состоял на момент применения. reconcile
  // здесь не подходит — предмет через миг исчезнет, а его записи kind:
  // "cohesion" — единственный источник знания, к какому отряду и на сколько
  // приложено.
  const cohesionApplied = item.getFlag("warhammer-dbc", "cohesionApplied");
  if (cohesionApplied?.squadUuid && cohesionApplied.amount) {
    const squad = await fromUuid(cohesionApplied.squadUuid).catch(() => null);
    if (squad) {
      const cur = Number(squad.system.cohesion?.base) || 0;
      await squad.update({ "system.cohesion.base": cur - cohesionApplied.amount });
    }
  }

  const granted = actor.items.filter(i => i.getFlag("warhammer-dbc", "grantedByItem") === item.id);
  if (granted.length) await actor.deleteEmbeddedDocuments("Item", granted.map(i => i.id));
});

// ── Слаженность отряда (kind:"cohesion" Конструктора) — реагирует на вход/
// выход/смену поста ─────────────────────────────────────────────────────
// Состав (system.members) и посты (system.posts) отряда меняются на ЛИСТЕ
// САМОГО ОТРЯДА, а не через предмет на персонаже — значит, createItem/
// deleteItem-хуки этого не увидят. Ловим здесь: preUpdateActor снимает
// снимок ДО изменения (только для type:"squad" и только когда трогают
// members/posts — иначе снимка нет, и updateActor ниже сразу выходит,
// в т.ч. предохраняет от зацикливания на собственных cohesion.base-правках
// reconcileCohesionForActor() ниже, которые members/posts не трогают).
// Пересчитываем ВСЕХ, кто был затронут — и старый состав/посты, и новый:
// один и тот же путь для входа, выхода и смены поста без поста.
// Массив, не Set: options проходит через сокет (сериализация в JSON и
// обратно) между preUpdate и update для персистентных апдейтов — Set
// после такого round-trip превращается в "{}" и ловит "not iterable".
function _squadMemberUuids(system) {
  return [...new Set([
    ...(system?.members || []).map(m => m.uuid),
    system?.posts?.leader?.uuid, system?.posts?.commander?.uuid, system?.posts?.coordinator?.uuid
  ].filter(Boolean))];
}
Hooks.on("preUpdateActor", (doc, changes, options) => {
  if (doc.type !== "squad") return;
  if (!("members" in (changes.system || {})) && !("posts" in (changes.system || {}))) return;
  options._cohesionOldUuids = _squadMemberUuids(doc.system);
});
Hooks.on("updateActor", async (doc, changes, options, userId) => {
  if (doc.type !== "squad") return;
  if (game.user.id !== userId) return;
  const oldUuids = options._cohesionOldUuids;
  if (!Array.isArray(oldUuids)) return;
  const affected = new Set([...oldUuids, ..._squadMemberUuids(doc.system)]);
  for (const uuid of affected) {
    const found = await fromUuid(uuid).catch(() => null);
    const a = found?.actor ?? found; // на случай, если uuid указывал на Token
    if (a instanceof Actor) await reconcileCohesionForActor(a);
  }
});

// ── Ауры (wdbc-1pa) — живой пересчёт «кто задет», module/regions/auras.mjs ──
// Триггеры: движение/появление/исчезновение токена на сцене и изменения
// предметов актора, которые могли поменять набор/активность аур-источников
// (сам флаг, экипировка, включение мода/поддержания). checkAuras — debounce
// 150мс, лишние вызовы дёшевы. Регистратор общий с Рунич.Вязями ниже — см.
// module/regions/scene-live-recalc.mjs.
registerSceneLiveRecalc({
  recalc: checkAuras,
  tokenFields: ["x", "y", "elevation", "hidden", "disposition"],
  onDeleteToken: doc => {
    // Связанный актор уходит со сцены вместе с токеном — зачистка прогона его
    // больше не увидит, выданная аура осталась бы на листе навсегда.
    if (game.user.isGM && doc.actorLink && doc.actor) clearAuraGrants(doc.actor, doc.parent?.id);
  },
  itemWatch: {
    fields: ["flags", "system.equipped", "system.activatable", "system.active", "system.isSustained"],
    // Предметы, выданные самим прогоном (auraSource), пересчёт не планируют:
    // иначе каждый sweep порождал бы второй, холостой.
    filter: item => !item.getFlag("warhammer-dbc", "auraSource"),
  },
});

// Зоны психосил (combat/psy-fields.mjs): поставлена, сдвинута, исчезла — пересчёт выданного.
for (const hook of ["createRegion", "updateRegion", "deleteRegion"]) Hooks.on(hook, region => {
  if (!game.user.isGM || !region.flags?.["warhammer-dbc"]?.psyField) return;
  checkAuras(region.parent);
  if (hook === "deleteRegion") import("./module/combat/psy-fields.mjs").then(m => m.psyZoneGone(region)).catch(e => console.error("warhammer-dbc | зона психосилы:", e));
});

// ── Двойной Дух (module/apps/twin-spirit.mjs): Проявление, лист демона,
// Высший Одержимый меняют то, что хосту положено (щит Ауры Хаоса, Черты
// Текучего/Наслоения, Локус Симбиоза). Сверяет клиент, внёсший правку; ГМ
// заодно пересчитывает ауры — Локус Симбиоза задевает только Проявленных.
// Правка Характеристик листа демона — пересверка его хоста (рейтинг щита 1-W).
Hooks.on("updateActor", async (doc, changes, options, userId) => {
  const poss = changes.system?.possession;
  const touchesPoss = poss && ("manifested" in poss || "demonUuid" in poss || "greaterPossessed" in poss || "demon" in poss);
  const hostUuid = doc.getFlag?.("warhammer-dbc", "twinSpiritHost");
  const touchesDemon = hostUuid && (changes.system?.characteristics || changes.items);
  if (!touchesPoss && !touchesDemon) return;
  if (game.user.isGM && touchesPoss) checkAuras();
  if (game.user.id !== userId) return;
  const { syncTwinSpirit } = await import("./module/apps/twin-spirit.mjs");
  const host = touchesPoss ? doc : await fromUuid(hostUuid).catch(() => null);
  if (host) await syncTwinSpirit(host);
});
// Ритуал Связывания Души (module/combat/soul-binding.mjs): умерла связанная
// цель — её Ритуалисту тест W−30, провал — −2d10 W навсегда. Только на
// переходе «жив → мёртв» и только у клиента, отметившего смерть.
Hooks.on("updateActor", async (doc, changes, options, userId) => {
  if (game.user.id !== userId || changes.flags?.["warhammer-dbc"]?.deceased !== true) return;
  if (!doc.getFlag?.("warhammer-dbc", "soulBondPartners")?.length) return;
  const { onSoulBondDeath } = await import("./module/combat/soul-binding.mjs");
  await onSoulBondDeath(doc);
});
// Дар взяли или сняли посреди Проявления — та же сверка.
for (const hook of ["createItem", "deleteItem"]) {
  Hooks.on(hook, async (item, options, userId) => {
    const host = item.parent;
    if (game.user.id !== userId || !host?.system?.possession?.manifested) return;
    if (item.type !== "talent" || !String(item.name ?? "").includes("Дар:")) return;
    const { syncTwinSpirit } = await import("./module/apps/twin-spirit.mjs");
    await syncTwinSpirit(host);
  });
}

// ── Поле ЭМИ на карте (module/regions/haywire-zone.mjs): вошедшему — эффект
// текущей мощности, раз на актора. Тот же живой пересчёт по движению токенов.
registerSceneLiveRecalc({
  recalc: checkHaywireZones,
  tokenFields: ["x", "y", "elevation", "hidden"],
  regionBehavior: true,
});

// ── Круги ауры на канвасе (wdbc-7t0z, хвост wdbc-995w) — тот же живой
// пересчёт, что у выдачи эффектов выше, но БЕЗ isGM-гейта: чисто визуальный
// оверлей (module/regions/aura-rings.mjs), каждый клиент рисует его сам из
// уже синхронных документов.
registerSceneLiveRecalc({
  recalc: redrawAuraRings,
  tokenFields: ["x", "y", "elevation", "hidden"],
  itemWatch: {
    fields: ["flags", "system.equipped", "system.activatable", "system.active"],
    filter: item => !item.getFlag("warhammer-dbc", "auraSource"),
  },
});

// ── Рунические Вязи на помещение (стены) — тот же живой пересчёт, что у Аур,
// см. module/regions/runic-weave-zone.mjs. Отличие — ещё и правка самого
// Region/поведения на сцене (regionBehavior: true), полей Токена меньше
// (без disposition — вязь не зависит от команды).
registerSceneLiveRecalc({
  recalc: checkRunicWeaveZones,
  tokenFields: ["x", "y", "elevation", "hidden"],
  regionBehavior: true,
});

// ── Шаблоны Техночудес (пачка Ж) — тот же пересчёт; плюс Процесс чуда
// погас — шаблон снимается (itemWatch по system.sustained Техночуда).
registerSceneLiveRecalc({
  recalc: checkTechZones,
  tokenFields: ["x", "y", "elevation", "hidden"],
  regionBehavior: true,
  itemWatch: { fields: ["system.sustained"], filter: item => item.type === "techPower" },
});
Hooks.on("createRegion", region => checkTechZones(region.parent));
Hooks.on("updateRegion", region => checkTechZones(region.parent));
Hooks.on("deleteRegion", region => checkTechZones(region.parent));

// ── Когитаторы (wdbc-4hyt): автооткрытие консоли при входе на привязанную
// сцену, см. module/apps/cogitator.mjs → registerCogitatorAutoOpen. Привязка
// сцена→когитатор — флаг Scene, выставляется из CogitatorManager.
registerCogitatorAutoOpen();

// ── «Пламенная вера» (Мир-храм): шанс не потратить Очко ──────────────────────
// Ловим ЛЮБОЕ уменьшение system.fate.value одним хуком, а не правим каждое из
// мест списания (лист, hooks.mjs, Боль/Душа): так правило достанет и то место
// траты, которое появится завтра. Счётная часть — rules/fate-save.mjs.
//
// Прежнее значение снимается в preUpdateActor: updateActor видит уже новое.
Hooks.on("preUpdateActor", (doc, changes, options) => {
  if (typeof changes.system?.fate?.value === "number") {
    options.whFatePrev = doc.system.fate?.value ?? 0;
  }
});

Hooks.on("updateActor", async (doc, changes, options, userId) => {
  // Только у того клиента, кто сделал правку, иначе бросок случится у каждого.
  if (game.user.id !== userId) return;
  // Наш собственный возврат и осознанная цена способности («Вера в прошлое»)
  // сюда не заходят: иначе зацикливание и бесплатные чудеса.
  if (options?.whSkipFateSave) return;
  if (typeof changes.system?.fate?.value !== "number") return;
  const spent = fateSpent(options?.whFatePrev, changes.system.fate.value);
  if (!spent || !hasRuleFlag(doc, FATE_SAVE_FLAG)) return;

  const rolls = [];
  for (let i = 0; i < spent; i++) {
    rolls.push((await new Roll(FATE_SAVE_DIE).evaluate()).total);
  }
  const saved = fateSaved(rolls);
  if (!saved) return;

  await doc.update({ "system.fate.value": (doc.system.fate?.value ?? 0) + saved },
    { whSkipFateSave: true });
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: doc }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🔥 Пламенная вера — ${doc.name}</div>
      <div class="roll-dice">${FATE_SAVE_DIE}: <b>${rolls.join(", ")}</b></div>
      <div class="roll-outcome"><span class="roll-success">Очко ${fatePoolLabel(doc)} не потрачено${saved > 1 ? ` (×${saved})` : ""}</span></div>
    </div>`
  }, game.settings.get("core", "rollMode")));
});

// ── «Считает Cor как Безумие» (Серый Человек, wdbc-gzuf) ─────────────────────
// Любое изменение system.corruption.value перенаправляется в system.insanity.value
// той же величиной — и рост, и снижение (снижающие Cor бонусы работают и против
// Безумия — та же строка правила). Одна точка перехвата вместо правки ~10 мест,
// что пишут Cor напрямую (mechanics.mjs/psychic.mjs/homeworlds.mjs/creation.mjs/...) —
// preUpdateActor мутирует changes синхронно, отдельного updateActor не нужно.
// Арифметика — module/rules/corruption-madness.mjs (тестируется без стенда).
// Пустота Парии (rules/null-zones.mjs): «не могут получать Порчу» — прирост
// отменяется ДО перенаправления в Безумие ниже (регистрация раньше).
Hooks.on("preUpdateActor", (doc, changes) => {
  const newCor = foundry.utils.getProperty(changes, "system.corruption.value");
  if (typeof newCor !== "number") return;
  const keep = corruptionInVoid(doc, doc.system?.corruption?.value, newCor);
  if (keep !== newCor) {
    foundry.utils.setProperty(changes, "system.corruption.value", keep);
    ui.notifications?.info(`${doc.name}: в Пустоте Парии Порча не прибавляется.`);
    return;
  }
  // Затупленный (X) (core-12-m п.9): «При получении Порчи уменьшает её на X».
  const blunted = bluntedCorruption(doc, doc.system?.corruption?.value, newCor);
  if (blunted !== newCor) {
    foundry.utils.setProperty(changes, "system.corruption.value", blunted);
    ui.notifications?.info(`${doc.name}: Затупленный — Порча меньше на ${newCor - blunted}.`);
  }
  // Рубрикант (rules/rubricae.mjs): «не получает Порчу» — прирост отменяется, снижение проходит.
  if (!hasAbility(doc, CORRUPTION_IMMUNE_CAP, RUBRICAE, "trait")) return;
  const immune = corruptionWithImmunity(doc.system?.corruption?.value, newCor);
  if (immune !== newCor) {
    foundry.utils.setProperty(changes, "system.corruption.value", immune);
    ui.notifications?.info(`${doc.name}: не получает Порчу.`);
  }
});

// Раны касания Парии (597-r3, rules/null-zones.mjs::PARIAH_SCAR_FLAG): счётчик
// ужимается до недостающих Ран при любом лечении — одна точка вместо всех
// писателей Ран. Полностью вылеченный актор счётчик теряет.
Hooks.on("preUpdateActor", (doc, changes) => {
  const value = foundry.utils.getProperty(changes, "system.wounds.value");
  const critical = foundry.utils.getProperty(changes, "system.wounds.critical");
  if (value === undefined && critical === undefined) return;
  const next = pariahScarAfterWoundsChange(doc.system, doc.getFlag?.("warhammer-dbc", PARIAH_SCAR_FLAG), { value, critical });
  if (next === null) return;
  foundry.utils.setProperty(changes, `flags.warhammer-dbc.${PARIAH_SCAR_FLAG}`, next);
});

// «Не может потерять покровительство <Бога>» (субрасы Зверолюда, rules/
// patron-lock.mjs): смена Покровителя на другого возвращается к закреплённому.
Hooks.on("preUpdateActor", (doc, changes) => {
  const next = foundry.utils.getProperty(changes, "system.patronGod");
  if (next === undefined) return;
  const locked = lockedPatron(ruleFlags(doc));
  const keep = enforcedPatron(next, locked);
  if (keep === next) return;
  foundry.utils.setProperty(changes, "system.patronGod", keep);
  ui.notifications?.warn(patronLockMessage(doc.name, ruleFlagLabels(doc, PATRON_LOCK_PREFIX + locked)));
});

Hooks.on("preUpdateActor", (doc, changes) => {
  const newCor = foundry.utils.getProperty(changes, "system.corruption.value");
  if (typeof newCor !== "number") return;
  if (!hasRuleFlag(doc, "corruption.redirectsToMadness")) return;
  const result = redirectCorruptionToMadness(
    Number(doc.system?.corruption?.value) || 0, newCor, Number(doc.system?.insanity?.value) || 0);
  if (!result) return;
  foundry.utils.setProperty(changes, "system.corruption.value", result.corruption);
  foundry.utils.setProperty(changes, "system.insanity.value", result.insanity);
});

// ── Повторный вход в Ярость (wdbc-sh3qt) ──────────────────────────────────────
// Книга: «Однажды выйдя из Ярости, персонаж не может снова войти в нее до конца боя, кроме как с помощью
// наркотиков или психосил». Все источники Ярости пишут system.inRage, поэтому гейт один — здесь
// (module/combat/frenzy.mjs::blockRageReentry); наркотики и психосилы помечают update options.whRageSource.
Hooks.on("preUpdateActor", (doc, changes, options) => { blockRageReentry(doc, changes, options); });

// ── «Крайне миролюбив» (Серый Человек, wdbc-gzuf) ─────────────────────────────
// Вход в Ярость (system.inRage) до первой атаки по себе в этом бою гейтится
// тестом Воли−20/отказом (module/combat/pacifism.mjs). preUpdateActor снимает
// попытку и метит options, updateActor следом показывает карточку выбора —
// тот же приём, что у «Пламенной веры» (whFatePrev/whSkipFateSave выше).
Hooks.on("preUpdateActor", (doc, changes, options) => {
  if (changes.system?.inRage !== true) return;
  if (options.whSkipPacifismGate) return;
  if (doc.system?.inRage === true) return; // уже в Ярости — тумблер выключения не гейтим
  if (!hasRuleFlag(doc, PACIFISM_CAPABILITY)) return;
  if (doc.getFlag("warhammer-dbc", PACIFISM_ATTACKED_FLAG)) return; // уже атакован — обычный вход
  delete changes.system.inRage;
  options.whPacifismGateTriggered = true;
});
Hooks.on("updateActor", async (doc, changes, options, userId) => {
  if (game.user.id !== userId) return;
  if (!options.whPacifismGateTriggered) return;
  await postPacifismGateCard(doc);
});

// Новый бой сбрасывает «атакован в этом бою» — миролюбие возвращается на
// старте каждого столкновения, не только один раз в жизни персонажа.
Hooks.on("combatStart", async (combat) => {
  // Хук стреляет у всех клиентов: пишет один ГМ, иначе игрок без прав на
  // чужого актора ловит отказ Foundry, а владельцы дублируют запись.
  if (!game.user.isGM) return;
  for (const combatant of combat.combatants ?? []) {
    const actor = combatant.actor;
    if (actor?.getFlag("warhammer-dbc", PACIFISM_ATTACKED_FLAG)) {
      await actor.unsetFlag("warhammer-dbc", PACIFISM_ATTACKED_FLAG);
    }
  }
});

Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  // Ссылка живёт на самом предмете. Раньше рядом стояла запасная дорожка —
  // поиск по имени в библиотеках констант, на случай компендиума, засеянного
  // до появления поля. Поле теперь есть у всех носителей в packs-src
  // (wdbc-ff4.8), и запасная дорожка снята вместе с тремя импортами.
  const link = item.system?.linkedWeapon;
  if (!link) return;
  // Сам боевой профиль второго профиля не порождает.
  if (item.getFlag(TWIN_FLAG, "twinOf")) return;
  // Уже есть пара (перетащили лист целиком / повторный хук) — не плодим.
  if (actor.items.some(i => i.getFlag(TWIN_FLAG, "twinOf") === item.id)) return;
  if (actor.items.some(i => i.name === link && i.id !== item.id)) return;

  const doc = await _twinLookup(link);
  if (!doc) {
    return ui.notifications?.warn(
      `«${item.name}»: боевой профиль «${link}» не найден в компендиуме оружия.`);
  }
  const obj = doc.toObject();
  delete obj._id;
  foundry.utils.setProperty(obj, `flags.${TWIN_FLAG}.twinOf`, item.id);
  const [made] = await actor.createEmbeddedDocuments("Item", [obj]);
  if (made) await item.setFlag(TWIN_FLAG, "twinId", made.id);
});

Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  // Это удаление затеяли мы сами — второй раз по кругу не идём.
  if (_twinDeleting.delete(item.id)) return;
  const partnerId = item.getFlag(TWIN_FLAG, "twinId")
                 || item.getFlag(TWIN_FLAG, "twinOf");
  if (!partnerId) return;
  const partner = actor.items.get(partnerId);
  if (!partner) return;
  _twinDeleting.add(partnerId);
  try {
    await actor.deleteEmbeddedDocuments("Item", [partnerId]);
  } catch (err) {
    _twinDeleting.delete(partnerId);
    console.error("Warhammer DBC | не удалось удалить парный предмет", err);
  }
});

/* ═══════════════════════ ИНТЕГРАЛЬНЫЕ АТАКИ ═══════════════════════════════
 * Оружие с флагом warhammer-dbc.integralAttack — это не снаряжение, а часть
 * тела или машины: Кислотный Плевок Железы Бетчера, Пинок Дредноута. Его
 * нельзя ни снять, ни выбросить, пока источник на месте и работает.
 *
 * Два происхождения, и правило для них одно:
 *   • выдано записью kind:"integralAttack" Конструктора — на оружии стоит
 *     grantedByItem, и оно живёт ровно пока источник активен (isItemActive:
 *     имплант — installed и не disabled). Снятие источника убирает атаку само
 *     — через syncGrantedEquipment и общий откат deleteItem выше;
 *   • вложено в актора инлайн, источника-предмета нет вовсе (Пинок в шасси
 *     Дредноута). Такую атаку убирает только ГМ — правкой самого шасси.
 *
 * Почему хуки, а не блокировка кнопок на листе: удаление идёт через
 * item.delete() из контекстного меню (sheets/context-menu.mjs), снятие — через
 * equipItem() (sheets/tabs/gear.mjs), и есть ещё макросы и перетаскивание.
 * Хук закрывает все пути разом, как и у пары боевых профилей выше.
 */
const INTEGRAL_FLAG = "integralAttack";

/**
 * Защищена ли эта интегральная атака прямо сейчас.
 * Источник уже удалён или выключен — не защищена: именно так её и убирают
 * штатные откаты, и мешать им нельзя, иначе снятый имплант оставит за собой
 * неудаляемое оружие.
 */
function _integralProtected(item) {
  if (!item.getFlag("warhammer-dbc", INTEGRAL_FLAG)) return false;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return false;
  const sourceId = item.getFlag("warhammer-dbc", "grantedByItem");
  if (!sourceId) return !game.user.isGM;   // инлайн в шасси — только ГМ вправе
  const source = actor.items.get(sourceId);
  if (!source) return false;               // источник ушёл — идёт штатный откат
  // Атака «по выбору», вычеркнутая из выбора источника (Тзаангор теряет Рога
  // и Когти Естественного Оружия, apps/races.mjs::applySubrace), — тоже
  // штатный откат, а не попытка выбросить часть тела.
  const entryId = item.getFlag("warhammer-dbc", "equipEntryId");
  const optional = optionalIntegralEntries(source.getFlag?.("warhammer-dbc", "mechanics") || [])
    .find(e => e.id === entryId);
  if (optional && !integralEntrySelected(optional, source.getFlag("warhammer-dbc", INTEGRAL_CHOSEN_FLAG))) return false;
  // Условие «Когда» самой записи (смена субмутации и подобное) перестало
  // проходить — это тоже штатный откат (syncGrantedEquipment,
  // removeStaleAbilityGrants), источник при этом остаётся активен как целая
  // Мутация/Имплант: без этой проверки хук считал бы атаку защищённой вечно,
  // пока жив сам источник, и блокировал её законное снятие (task-8cfb,
  // живая проверка 22.10.2026 — субмутация 10→8 не снимала Crown of Horns).
  const entry = entryId ? findMechEntryById(getItemMechanics(source), entryId) : null;
  if (entry && !entryWhenOk(actor, entry, source)) return false;
  return isItemActive(source);
}

Hooks.on("preDeleteItem", (item) => {
  if (!_integralProtected(item)) return true;
  ui.notifications?.warn(
    `«${item.name}» — интегральная атака: она есть, пока работает то, что её даёт. Убрать можно только источник.`);
  return false;
});

Hooks.on("preUpdateItem", (item, changed) => {
  // Ловим только попытку СНЯТЬ: надеть её обратно никто не мешает, а прочие
  // правки оружия (боезапас, модификации, переименование) не запрещены вовсе.
  if (changed?.system?.equipped !== false) return true;
  if (!_integralProtected(item)) return true;
  ui.notifications?.warn(`«${item.name}» — интегральная атака: снять её нельзя.`);
  return false;
});

// Токс Спрэй (стр. 206, rules/ammo-scar.mjs): первая зарядка боеприпаса с
// постоянным штрафом Надёжности оставляет метку на оружии — общая точка для
// всех путей зарядки (лист, перезарядка, Облитератор).
Hooks.on("preUpdateItem", (item, changed) => {
  const id = changed?.system?.loadedAmmoId;
  if (!id || item.type !== "weapon" || !item.actor) return;
  const patch = ammoScarPatch(item, item.actor.items.get(id));
  if (patch) foundry.utils.setProperty(changed, `flags.warhammer-dbc.ammoScars.${patch.key}`, patch.value);
});

// ── Подавление Элитного Архетипа (rules/archetype-suppression.mjs) ────────────
// Сила Из Плоти: Черта Machine, Талант Fleshmetal, мутация Механоид, чужой Фрейм
// и сами Таланты/Черты Архетипа — появление или снятие любого из них пересчитывает,
// погашен ли Электрожрец. Соглашение Доблести: надетая чужая броня — нарушение.
const ARCH_SUPPRESS_TRIGGERS = /^(machine|fleshmetal|mechanoid|механоид|hominis frame|assassin frame|paladin frame|masterpiece frame|power from flesh)\b/i;
function _archSuppressRelevant(item) {
  if (item?.type === "eliteArchetype") return true;
  // Чемпион-Терминатор (core-13 п.2): броня снята/надета — Архетип гаснет/включается.
  if (item?.type === "armor" && item.parent?.items?.some?.(i => isArchetypeDoc(i, TERMINATOR_CHAMPION))) return true;
  // Имплант-фрейм Кибернетики Механикум (rules/frames.mjs): любой, кроме Хоминис, гасит Электрожреца.
  if (isFrameItem(item)) return true;
  if (!["trait", "talent", "mutation"].includes(item?.type)) return false;
  return ARCH_SUPPRESS_TRIGGERS.test(String(item.name || "").trim()) || !!suppressibleArchetypeOf(item);
}
for (const hook of ["createItem", "deleteItem"]) {
  Hooks.on(hook, item => {
    if (game.users.activeGM !== game.user) return;
    if (!(item?.parent instanceof Actor) || !_archSuppressRelevant(item)) return;
    syncArchetypeSuppression(item.parent).catch(e => console.error("Warhammer DBC | подавление Архетипа:", e));
  });
}
Hooks.on("updateItem", (item, changes, _o, userId) => {
  if (userId !== game.user.id || !(item?.parent instanceof Actor)) return;
  valourOnEquip(item, changes).catch(e => console.error("Warhammer DBC | Соглашение Доблести:", e));
  // «Очень неудобная» разгрузка (core-12-m п.11.3): достал или убрал — в этот Ход не перемещается.
  if (foundry.utils.hasProperty(changes ?? {}, "system.equipped") && game.combat?.started) {
    import("./module/constants/rig.mjs").then(async rig => {
      if (!rig.inVeryAwkwardRigLocation(item.parent, item)) return;
      const c = game.combat;
      await item.parent.setFlag("warhammer-dbc", rig.RIG_NO_MOVE_FLAG, { combatId: c.id, round: c.round, turn: c.turn });
      ui.notifications?.info(`${item.parent.name}: ${item.name} — очень неудобное место разгрузки, в этот Ход перемещаться нельзя.`);
    }).catch(e => console.error("Warhammer DBC | разгрузка:", e));
  }
  // Фрейм установлен/извлечён/повреждён (флаги installed/disabled) — пересчёт подавления.
  // Броня Чемпиона-Терминатора надета/снята (core-13 п.2) — то же.
  const armourToggle = item.type === "armor" && foundry.utils.hasProperty(changes ?? {}, "system.equipped") && _archSuppressRelevant(item);
  if (armourToggle || (isFrameItem(item) && changes?.flags?.["warhammer-dbc"])) {
    syncArchetypeSuppression(item.parent).catch(e => console.error("Warhammer DBC | подавление Архетипа:", e));
  }
});
// Благородство Обязывает вне боя (core-13 п.4): «до конца… сцены» — снять при смене сцены.
Hooks.on("canvasReady", async () => {
  if (game.users.activeGM !== game.user) return;
  const { clearNoblesseOblige } = await import("./module/apps/mechanics.mjs");
  // Сцена СМЕНИЛАСЬ (перезагрузка страницы на той же сцене — не конец сцены):
  // метка помнит сцену провала. Несвязанные токены — свои акторы на сценах.
  const sceneId = canvas.scene?.id ?? "";
  const synthetic = [...(game.scenes ?? [])].flatMap(s => [...(s.tokens ?? [])])
    .filter(t => !t.actorLink && t.actor).map(t => t.actor);
  for (const actor of [...(game.actors ?? []), ...synthetic]) {
    const v = actor.getFlag?.("warhammer-dbc", "archetypeSuppression")?.["Герольд"];
    if (v && v.until == null && !v.combatId && v.sceneId !== sceneId) await clearNoblesseOblige(actor);
  }
});
// Загрузка мира: условия подавления могли смениться без события предмета —
// новая версия системы (Фрейм Хоминис стал обязательным, PR #588), истёкший
// срок Соглашения Доблести. Пересчёт идемпотентен: без смены — ни одной записи.
Hooks.once("ready", async () => {
  if (game.users.activeGM !== game.user) return;
  const { worldAndTokenActors } = await import("./module/migrations/unlinked-tokens.mjs");
  for (const actor of worldAndTokenActors()) {
    if (!actor?.items?.some?.(i => i.type === "eliteArchetype" || _archSuppressRelevant(i))) continue;
    await syncArchetypeSuppression(actor).catch(e => console.error("Warhammer DBC | подавление Архетипа:", e));
  }
});

// ── Пустота Парии / поле Дискорданта (rules/null-zones.mjs) ───────────────────
// Черту-метку зоны выдаёт и снимает аура носителя (regions/auras.mjs, у ГМа).
// По её появлению/снятию — и по новой мутации/импланту у того, кто уже в
// зоне, — гасим/возвращаем сверхъестественные мутации и электронные импланты.
// Применяет ровно один ГМ, как и сама аура.
const NULL_ZONE_TRAITS = ["In the Pariah's Void", "In the Discordant's Field"];
function _nullZoneRelevant(item) {
  if (item?.type === "mutation" || item?.type === "implant") return true;
  return item?.type === "trait" && NULL_ZONE_TRAITS.some(n => String(item.name || "").startsWith(n));
}
for (const hook of ["createItem", "deleteItem"]) {
  Hooks.on(hook, item => {
    if (game.users.activeGM !== game.user) return;
    if (!(item?.parent instanceof Actor) || !_nullZoneRelevant(item)) return;
    syncNullZoneSuppression(item.parent).catch(e => console.error("Warhammer DBC | зона Парии/Дискорданта:", e));
  });
}
