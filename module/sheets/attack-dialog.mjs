// module/sheets/attack-dialog.mjs
//
// Диалог атаки: собирает выбор игрока — режим огня, прицеливание, ситуативные
// модификаторы, условные эффекты боеприпаса и галочки правил — в один порог
// теста и отдаёт его конвейеру броска (module/combat/attack.mjs).
//
// Сам диалог ничего не решает про урон и попадание: он показывает, из чего
// сложился порог, и следит, чтобы показанное число совпадало с брошенным.
// Функции принимают актора, а не лист, поэтому проверяются без Foundry.
//
// Стойка/База/Приём/Хват/Профиль выбираются прямо в этом окне пилюлями (HUD
// хранит лишь стартовые значения, стр. 14-15, 39, 207-221) — Хват и Профиль
// пишутся во флаги предмета, Стойка/База персистентны на акторе, Приём живёт
// один бросок. Доступность каждой группы пересчитывается заново при смене
// любой другой (Приём зависит от Базы, Стойка/Приём/Хват — от Профиля через
// категорию оружия, categoryFor/trainingFor ниже).

import { isJointAim, JOINT_AIM_ARMOR_KEY } from "../rules/joint-hits.mjs";
import { attackDialogAutoMods } from "../rules/attack-auto-mods.mjs";
import { hateAttackDegrees } from "../rules/focused-wrath.mjs";
import { infamyBoostBonus } from "../rules/infamy-boost.mjs";
import { isPlagueHorn, hornRegrowLeft, regrowLabel } from "../rules/lodged-horn.mjs";
import { hardTargetPenalty } from "../rules/hard-target.mjs";
import { CHARACTERISTICS }                    from "../constants/characteristics.mjs";
import { DAMAGE_TYPES }                       from "../constants/items.mjs";
import { MELEE_STANCES, parseGrips, meleeEffectiveRange } from "../constants/combat.mjs";
import { meleeBaseBonus } from "../rules/berserker-talents.mjs";
import { WEAPON_PROPERTIES }                  from "../constants/weapon-properties.mjs";
import { rollIcon }                           from "../constants/roll-icons.mjs";
import { openAttackDialog } from "./attack/dialog.mjs";
import { buildAttackContent } from "./attack/markup.mjs";
import { situationalMods } from "./attack/mods.mjs";
import { attackFatigueApplies } from "../rules/situational.mjs";
import { buildSelection } from "./attack/selection.mjs";
import { AUTO_HIT_CAPABILITY, FULL_ATTACK_CAPABILITY } from "./attack/form.mjs";
import { qualityEffects, armorQualitySelectivePenalty } from "../constants/quality.mjs";
import { ironGardenQuality }                  from "../rules/iron-garden.mjs";
import { hasInfiniteMagazine }               from "../rules/ammo-free.mjs";
import { tracksMagazine }                    from "../rules/no-magazine.mjs";
import { _degWord, _buildAmmoModString, resolveCharFormula, esc } from "../helpers/utils.mjs";
import { attackThreshold }                    from "../combat/attack-threshold.mjs";
import { resolveWeaponPropsList, aggregateAuto, visibleWeaponProps } from "../combat/weapon-properties.mjs";
import { mergeExtraProps } from "../combat/attack-weapon.mjs";
import { getModEffects, mergeWeaponPropEntries, getActiveMods, getInstalledMods, isSightMod,
         activeSightId, modWornRequirementMet } from "../combat/weapon-mods.mjs";
import { modRange, sysWithModRof, calledShotRelief } from "../rules/weapon-mod-mode.mjs";
import { attackCharOf, attackCharBest, precisionRelief } from "../rules/psy-arms.mjs";
import { armAttackBlocked } from "../combat/psy-arms.mjs";
import { isBraced } from "../combat/brace-weapon.mjs";
import { hasRuleFlag }                        from "../rules/flags.mjs";
import { hasAbility }                         from "../rules/ability-by-key.mjs";
import { armStrengthBonus } from "../rules/power-harness.mjs";
import { daemonHeadCalledShotBonus } from "../rules/daemon-weapon-props.mjs";
import { volleyThrowApplies, VOLLEY_ROF_MIN, VOLLEY_ROF_MAX, balearicSbBonus, thrownRange, grenadeSingleFallback } from "../rules/throwing-talents.mjs";
import { sightEffectsOf }                     from "../rules/sight-effects.mjs";
import { sightAiming }                        from "../rules/autosense-jacks.mjs";
import { unstablePlatformPenalty, plasmaMasteryBlastChoice } from "../rules/damage-talents.mjs";
import { MAXIMAL_RNG_BONUS }                  from "../rules/maximal-mode.mjs";
import { RIPOSTE_EVASION_PENALTY, stockGripActive } from "../rules/melee-talents.mjs";
import { potenceGripActive } from "../rules/bronenosets-talents.mjs";
import { weaponIsBound } from "../combat/blade-binding.mjs";
import { khornePatron }                       from "../rules/patron-abilities.mjs";
import { isStunnedOrDazed, sizeOf } from "../rules/predicates.mjs";
import { suffersBlindness } from "../rules/blindness.mjs";
import { hasBlindFighting } from "../rules/unseen-talents.mjs";
import { halvePenalty } from "../rules/awareness-talents.mjs";
import { shieldRaisedToHead } from "../combat/hand-shield.mjs";
import { isHallucinatingCannotAttack }         from "../combat/hallucinogenic.mjs";
import { isRoundCapabilityAvailable, markRoundCapabilityUsed } from "../apps/game-session.mjs";
import { mountPairFor, mountSelectiveMod, SELECTIVE_MODS,
         mountRangedPenalty, MOUNT_SPEEDS, mountTraits, handsNeeded } from "../rules/mount.mjs";
import { vehicleCoverMod } from "../rules/vehicle.mjs";
import { ARMOUR_SIDES, VEHICLE_AIM_TARGETS } from "../constants/vehicle.mjs";
import { isWalkerVehicle } from "../rules/walker.mjs";
import { hasHiddenJoints } from "../combat/armor-properties.mjs";
import { legionAttackPenalty, LEGION_FIT_FLAG, OVERSIZED_FIT_FLAG, GIANTS_ARMS_FLAG, wearsPowerArmour } from "../rules/legion-fit.mjs";
import { ogrynAttackPenalty, OGRYN_FIT_FLAG } from "../rules/ogryn-fit.mjs";
import { meleeTrainingStatus, weaponTrainingPenalty } from "../rules/weapon-training.mjs";
import { isVengeanceWeapon } from "../rules/revenant.mjs";
import { isMechadendriteWeapon, dendriteAttackModes, dendriteFocusActive, mechadendriteCount } from "../rules/mechadendrites.mjs";
import { extendedReachCells, meleeContactDisplay } from "../rules/weapon-length.mjs";
import { MELEE_CATEGORIES, sameCategory } from "../constants/weapon-categories.mjs";
import { isHandShield } from "../combat/hand-shield.mjs";
import { weaponHandsRequired, handsOccupied } from "../rules/hands.mjs";
import { offHandAttackPenalty } from "../rules/off-hand.mjs";
import { isFusedToHand } from "../rules/hand-of-death.mjs";
import { collectTestMods, ruleRollModsHtml, ruleRerollsHtml, ruleAutoModsHtml } from "../rules/roll-mods.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { oneAgainstAHundredAdvantage } from "../rules/one-against-a-hundred.mjs";
import { markedPreyActive } from "../combat/marked-prey.mjs";
import { measureTokens }                      from "../combat/tactical-map.mjs";
import { rangeBandBoundaries }                from "../rules/tactical-map.mjs";
import { effectiveAmmoRange, ammoOverrides, shellDroppedProps } from "../rules/ammo-override.mjs";
import { coverBonusForShot }                  from "../combat/cover.mjs";
import { weaponProfiles, attackIsMelee, sysWithProfileFire, sysWithMeleeProfileReach } from "../combat/weapon-profiles.mjs";
import { conductiveMeleeOf } from "../rules/conductive.mjs";
import { isIntegralAttack }                    from "../combat/equipped-melee.mjs";
import { isPathOneHandedWeapon }               from "../rules/library/paths.mjs";
import { canDualWield, offHandCandidates, dualWieldMods }
  from "../rules/dual-wield.mjs";
import { targetHasActiveFlies, fliesAttackPenalty, wrathHeatAttackPenalty } from "../rules/wrapped-in-chaos.mjs";
import { MAGGOT_PARASITE_CAPABILITY } from "../rules/maggot-parasite.mjs";
import { legacyWrathEffectiveRof, takenMutationNames } from "../rules/legacy-weapon.mjs";
import { actorInfamyValue } from "../apps/infamy-points.mjs";
import { isSabre, NS as SABRE_NS, SABRE_PENDING_FLAG } from "../combat/sabre-second-attack.mjs";
import { isZeroedByLoss, ZERO_EFFECTS } from "../rules/char-loss.mjs";
import { fieldDisablesWeapon, fieldForbidsShot } from "../rules/null-zones.mjs";
import { runtForbidsOneHand } from "../rules/runt.mjs";
import { stunForcedAim } from "../rules/takedown.mjs";
import { fistBalanceBonus, headcrackerHeadReduction, headCalledShotPenalty, goadingStrikePenalty, unarmedLosesPrimitive } from "../rules/pugilist-talents.mjs";
import { talentTogglesHtml } from "./attack/talent-toggles.mjs";
import { lensTuningAvailable, LENS_CHARGES_FLAG } from "../rules/gunsmith-talents.mjs";
import { COVERING_FIRE_PENALTY } from "../rules/gunner-talents.mjs";
import { selectiveAimReduction, reducedAimPenalty, doubleTapAvailable, onThisMarkAvailable } from "../rules/gunner-talents.mjs";
import { freeShotLocksAim, freeShotRofModes } from "../rules/run-and-gun.mjs";
import { fullFireOptions, FULL_FIRE_PENALTY } from "../rules/full-fire.mjs";
import { hasPowerSetting, powerModeOf, POWER_MODES } from "../rules/power-setting.mjs";
import { batpackAvailable, batpackRangePenalty } from "../rules/batpack-dump.mjs";
import { sabotageAimEntries } from "../rules/rogue-talents.mjs";
import { empathAttackPreset } from "../rules/medusa-talents.mjs";
import { hasRetiarius } from "../rules/gladiator-arena.mjs";
import { livingArsenalOneHand } from "../rules/obliterator-talents.mjs";
import { seekerReady, seekerThresholdOffset, SEEKER_EFFECTS } from "../rules/runic-shot.mjs";
import { secutorPinRefusal } from "../combat/gladiator.mjs";
import { ordinatorGunRefusal } from "../rules/secutor-talents.mjs";
import { runicGauntletGrips } from "../rules/shield-gates.mjs";
import { heartOfStoneKnown, HEART_SHOT_PENALTY } from "../rules/pact-traits.mjs";
import { shieldBypassOptions, shieldBypassMod, targetOpenHelmet, FACE_AIM } from "../rules/attack-shield-ui.mjs";
import { hasPsalmOfGuidance, isCognisWeapon } from "../rules/psalm-of-guidance.mjs";


// Локус Сокрушения (стр. 31): раз в Раунд любая рукопашная атака (с оружием
// и голыми руками) считается имеющей Базу «Полная Атака» — см. meleeBaseKey
// в showAttackDialog/showAttackDialogNoWeapon ниже.

// Локус Неизбежности (стр. 30, wdbc-smc): раз в Раунд рукопашная атака может
// попасть автоматически с 1 Успехом (вместо броска) — штраф −10 до начала
// следующего Хода ставится флагом, читает module/rules/sources.mjs
// (daemonInevitability), снимает action-economy.mjs::resetActionEconomy.

/**
 * Всё, что игрок отметил в окне, — одним чтением формы.
 *
 * Читатель намеренно ровно один. Раньше пересчёт в открытом окне и сам бросок
 * складывали модификаторы порознь, и расхождение между ними означало бы, что
 * игрок видит одно число, а кидается другое. Теперь это верно по построению.
 *
 * @param {HTMLFormElement} form       форма окна (DialogV2 отдаёт её в button.form)
 * @param {object[]}        ammoConds  условные эффекты боеприпаса, стр. 203
 */

export async function showAttackDialog(actor, item, techniqueOpts = {}) {
  // Рог Чумоноса (Majestic Horns 7, wdbc-1rno.10): обломанный рог отрастает 3
  // игровых часа — все это время рогами бить нельзя (rules/lodged-horn.mjs).
  if (isPlagueHorn(item)) {
    const left = hornRegrowLeft(actor, game.time?.worldTime);
    if (left > 0) return ui.notifications.warn(`⚠️ ${item.name}: рог обломан, отрастёт через ${regrowLabel(left)}.`);
  }
  // Галлюцинации, грань «Я маленький...» (стр. 168, wdbc-r5o7.8): «не может
  // совершать Атаки» — жёсткий запрет, тот же приём, что Повален блокирует
  // Натиск/Бег (movement-actions.mjs).
  if (isHallucinatingCannotAttack(actor))
    return ui.notifications.warn("⚠️ Галлюцинации («Я маленький...») — не может совершать Атаки.");
  // Секуторий (Гладиатор, combat/gladiator.mjs): оружие, прижатое щитом, и сам занятый щит не бьют.
  const pinWhy = secutorPinRefusal(actor, item);
  if (pinWhy) return ui.notifications.warn(`⚠️ ${pinWhy}`);
  // Ординатор: главные орудия техники — не из корпуса и только с Серво-Рукой.
  const ordinatorWhy = ordinatorGunRefusal(actor, item);
  if (ordinatorWhy) return ui.notifications.warn(`⚠️ ${ordinatorWhy}`);
  // Поле Дискорданта (rules/null-zones.mjs, как Haywire (7)): электрическое
  // стрелковое оружие не стреляет; рукопашное бьёт выключенным (ниже).
  if (fieldForbidsShot(actor, item, item.system?.weaponClass === "melee"))
    return ui.notifications.warn(`⚠️ «${item.name}»: в поле Дискорданта электрическое оружие не стреляет.`);
  // Наследие Ярости/Rage, ranged-ветка (wdbc-1rno.35, стр. 427): «+1 к
  // наибольшей RoF, или S/2− вместо S/−/−» — клон sys с этой точки, реальный
  // предмет не трогаем (module/rules/legacy-weapon.mjs::legacyWrathEffectiveRof,
  // тот же приём, что combat/attack.mjs использует на самом броске).
  let   sys     = legacyWrathEffectiveRof(item.system, item);
  // Стартовое значение «Доп. мод» — напр. Контратака (стр. 12, требует Талант
  // Counter Attack): «−10» уже вписаны, когда открывается окно, а не молча
  // сидят в пороге — игрок видит и волен поправить/убрать.
  const presetModifier = Number(techniqueOpts.modifier) || 0;
  // forceMelee: стрелковое/метательное оружие используется как рукопашное
  // (приклад/в упор либо метательное — как рукопашное, стр. 40) — тест по WS,
  // рукопашные режимы/модификаторы. Метательное (Гранаты и т.п.) по умолчанию
  // бросается по BS — стр. 40: «В рукопашной оно МОЖЕТ использоваться как
  // рукопашное», это не значение по умолчанию.
  const forceMelee = !!techniqueOpts.forceMelee;

  // Профили считаются ДО isMelee, а не после (wdbc-bs0q): «Ударить оружием» —
  // рукопашный профиль у стрелкового оружия, и если о нём не знать заранее,
  // весь дальнейший расчёт уедет по BS вместо WS. Список общий с HUD
  // (combat/weapon-profiles.mjs), поэтому индексы выбора совпадают.
  const atkProfiles = weaponProfiles(item, { isIntegralAttack });
  let   profIdx   = techniqueOpts.profileIdx;
  if (profIdx === undefined || profIdx === null) profIdx = item.getFlag?.("warhammer-dbc", "hudProfile");
  profIdx = Number.isFinite(Number(profIdx)) ? Number(profIdx) : -1;
  const startProfile = profIdx >= 0 ? (atkProfiles[profIdx] || null) : null;
  // «Ударить оружием» (core.json, «Безоружный Бой»): Баланс приклада — из
  // таблицы книги (−1/−2), а не system.balance ствола. Стойки/Приёмы с
  // минимумом Баланса (attack/selection.mjs) читают sys.balance. Внутри окна
  // профиль меняется только на профиль того же вида (profileOptions), а у
  // стрелкового рукопашный профиль один — подмена на входе не разъедется.
  if (startProfile?.generated && startProfile.balance != null) sys = { ...sys, balance: startProfile.balance };
  // Безоружный Мастер (стр. 62): кулаки с Балансом ниже 0 получают +1 — на
  // минимальный Баланс Стоек и Приёмов (attack/selection.mjs).
  { const fb = fistBalanceBonus(actor, item); if (fb) sys = { ...sys, balance: (Number(sys.balance) || 0) + fb }; }
  // Свой ствол профиля (комби-оружие, wdbc-jho9): режимы огня, магазин и
  // боеприпас окна — второго ствола. Смена ствола внутри окна переоткрывает
  // окно (attack/dialog.mjs, reopenWithProfile) — вся сборка ниже считается
  // один раз от этих полей.
  sys = sysWithProfileFire(sys, startProfile);
  sys = sysWithMeleeProfileReach(sys, startProfile);

  // Вид теста фиксируется на ВХОДЕ в окно и внутри него не меняется: от него
  // зависит около восьмидесяти мест расчёта (см. wdbc-uh56 — окно атаки это
  // одна длинная последовательная сборка). Поэтому рукопашный профиль у
  // стрелкового выбирается ДО открытия окна — в HUD, — и приходит сюда уже
  // выбранным.
  //
  // Что список профилей внутри окна не предложит профиль ДРУГОГО вида — не
  // само собой разумеется, а отдельно обеспечено фильтром в
  // attack/selection.mjs (profileOptions). Без него игрок переключал бы вид
  // теста уже после того, как окно посчитало порог, и бросок расходился бы с
  // окном — там же разобрано, чем именно.
  const isMelee = attackIsMelee(sys, { forceMelee, profile: startProfile });
  // Ретиарий (Гладиатор): метательное на цепи — WS вместо BS (rules/gladiator-arena.mjs).
  // Модуль Ярнсрума (профиль combat/weapon-profiles.mjs::jarnthrumaThrowProfile): «как WS, так и BS по выбору» — лучшая.
  const chT = k => Number(actor.system?.characteristics?.[k]?.total) || 0;
  // Оружие психосил (Вихрь Клинков, джеты Верхом на Пламени, телекинетические руки): W вместо WS/BS.
  const charKey = attackCharOf(item) ? attackCharOf(item) : (isMelee || (sys.weaponClass === "thrown" && hasRetiarius(actor))) ? "ws"
    : ((startProfile?.anyChar || attackCharBest(item)) && chT("ws") > chT("bs")) ? "ws" : "bs";
  const armBlock = armAttackBlocked(actor, item);
  if (armBlock) return ui.notifications.warn(`⚠️ «${item.name}»: ${armBlock}.`);
  // Сцепление Клинков (Талант «Рукопашных»): сцепленным оружием атаковать нельзя (combat/blade-binding.mjs).
  if (weaponIsBound(actor, item.id))
    return ui.notifications.warn(`⚠️ «${item.name}» сцеплено клинком противника (Сцепление Клинков) — атаковать им нельзя до начала Хода цепляющего или пока не разойдутся.`);
  // Заманчивый Самоцвет на цели (снаряжение, core стр. 243): рукопашная атака по носителю — сперва тест W−10.
  if (isMelee) {
    const gemTarget = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    // Сначала дешёвая проверка по флагу — модули грузятся, только если самоцвет у цели вообще есть.
    if (gemTarget && gemTarget !== actor && [...(gemTarget.items ?? [])].some(i => i?.flags?.["warhammer-dbc"]?.beguilingGem)) {
      const [{ beguilingGemGate }, { isItemActive }] = await Promise.all([import("../combat/beguiling-gem.mjs"), import("../apps/effects.mjs")]);
      if (!await beguilingGemGate(actor, gemTarget, { isActive: isItemActive })) return;
    }
  }
  // Нулевая WS/BS от урона в Характеристики (wdbc-x1nz.2.83): «не может
  // совершать рукопашные атаки» / «не может стрелять».
  if (isZeroedByLoss(actor.system, charKey))
    return ui.notifications.warn(`⚠️ ${charKey === "ws" ? "WS" : charKey === "wp" ? "W" : "BS"} = 0 от урона — ${ZERO_EFFECTS[charKey].label.toLowerCase()}.`);

  // ── Правила из реестра (module/rules/) ───────────────────────────────────
  //   Атака — такой же тест конвейера, как бросок навыка: вид теста «attack»,
  //   область эффекта «attack» или «weapon:<класс>». Актор цели нужен
  //   правилам, чей отбор зависит от того, по кому бьют (targetHasTrait).
  //   Считается ЗДЕСЬ, раньше свойств оружия ниже: grantWeaponProp-эффекты
  //   (wdbc-w8z4 — доп. Особое Свойство от метки на цели/Дара и т.п.) обязаны
  //   попасть в _entries ДО resolveWeaponPropsList/aggregateAuto, иначе wp
  //   (урон/порог/памятки) не увидит их вовсе.
  const attackCtx = {
    kind: "attack",
    weaponClass: sys.weaponClass,
    isMelee,
    // Область «weapon:unarmed» (Свойство атаки Конструктора, wdbc-rmrm9).
    unarmed: isIntegralAttack(item),
    // Область «weapon:name:<Имя>» (Мясник → Нартеций, wdbc-x1nz.2.101).
    weapon: item,
    // Область «weapon:conductiveMelee» (Электродуга, wdbc-3hgd0).
    conductive: isMelee && conductiveMeleeOf(actor, item),
    char: charKey,
    targetActor: [...(game.user?.targets ?? [])][0]?.actor ?? null
  };
  const resolvedAttack = resolveTest({ actor, ...attackCtx });

  // ── Особые свойства оружия (+ модификации + боеприпас + правило) ─────────
  // Закрепление — условие Скорострельного Модуля (И-6): окно видит тот же RoF, что бросок.
  const modFx       = getModEffects(actor, item, { profile: startProfile, shot: isMelee ? {} : { braced: isBraced(actor, item) } });
  if (!isMelee) sys = sysWithModRof(sys, modFx);
  // Свойства профиля — как в броске (combat/attack.mjs, _propSource): у штыка и встроенного ствола свои.
  const _propSrc    = (startProfile && Array.isArray(startProfile.weaponProps)
    && (startProfile.weaponProps.length || startProfile.tandem || startProfile.integrated))
    ? { system: { weaponProps: startProfile.weaponProps } } : item;
  let _entries      = mergeWeaponPropEntries(_propSrc, modFx);
  // Свойства заряженного боеприпаса (стр. 203) — чтобы порог и памятки в
  // диалоге совпадали с тем, что реально применит бросок.
  {
    const _ammo = sys.loadedAmmoId ? actor.items.get(sys.loadedAmmoId) : null;
    // Боеприпас бывает и отнимает свойство (Инферно Тзинча гасит Tearing).
    const _drop = new Set([...(_ammo?.system?.removeProps || []),
      ...shellDroppedProps(_ammo?.system, item.system?.weaponProps)].map(k => String(k)));
    if (_drop.size) _entries = _entries.filter(e => !_drop.has(e.key));
    for (const p of (_ammo?.system?.properties || [])) {
      const key = typeof p === "string" ? p : p.key;
      if (!key || _entries.some(x => x.key === key)) continue;
      _entries.push({ key,
        rating:  typeof p === "string" ? 0 : (p.rating  || 0),
        rating2: typeof p === "string" ? 0 : (p.rating2 || 0) });
    }
  }
  // Свойства от правила (wdbc-w8z4): уже отобраны по `when` конвейером теста
  // выше — не галочка, применяются так же безусловно, как ammo/gripProps.
  _entries = mergeExtraProps(_entries, { ruleProps: resolvedAttack.weaponProps });
  const wProps      = resolveWeaponPropsList(_entries);
  const wp           = aggregateAuto(wProps);

  // ── Хват и профиль: значения по умолчанию (из HUD-флагов оружия или opts) ──
  //   Теперь выбираются прямо в этом окне (см. resolveSelection ниже) — эти
  //   переменные лишь стартовые значения, с которых открывается диалог.
  //   sys.grips — общее поле обоих классов оружия (module/data/item/weapon.mjs),
  //   parseGrips тот же для рукопашного и дальнобойного (wdbc-3hxg) — токены
  //   "1р"/"2р" валидны в обоих реестрах (GRIPS и RANGED_GRIPS).
  //   Доп. хваты сверх собственного sys.grips предмета (только дальнобойное):
  //   Pistol Grip (weaponMod.grantsGrip, wdbc-8vp1), Commando (карабин 1р как
  //   пистолет, wdbc-eduq) и Double Grip (пистолет 2р, wdbc-mu6v) — их самих
  //   на предмете нет, добавляются здесь.
  // Только ДЕЙСТВУЮЩИЕ моды (combat/weapon-mods.mjs::getActiveMods): «бесполезный
  // без X» мод (Целеуказатель без ретинального дисплея, wdbc-1rno.38) не даёт
  // ни Хвата, ни бонусов Прицеливания — тот же список, что у getModEffects.
  const installedMods   = isMelee ? [] : getActiveMods(actor, item, { profile: startProfile });
  // Один прицел за атаку (wdbc-1rno.40): при двух и больше установленных
  // прицелах — выпадающий список. Смена пишет флаг оружия и переоткрывает
  // окно (sheets/attack/dialog.mjs): от прицела зависят числа, посчитанные
  // при открытии (Коллиматорный +5, гасители бега/дистанции/света).
  const sightMods = isMelee ? [] : getInstalledMods(actor, item).filter(isSightMod);
  const sightIdNow = sightMods.length ? activeSightId(actor, item) : null;
  const sightHtml = sightMods.length > 1 ? `
    <div class="av-row" title="На оружии может стоять несколько прицелов, но для каждой атаки можно пользоваться только одним">
      <label>Прицел</label>
      <select id="atk-sight" class="av-input av-wide">${sightMods.map(m => {
        const need = m.system?.requiresWorn ?? [];
        const dead = modWornRequirementMet(actor, m) ? "" : ` — бесполезен без: ${need.join(" / ")}`;
        const name = String(m.name ?? "").split("/").pop().trim();
        return `<option value="${esc(m.id)}" ${m.id === sightIdNow ? "selected" : ""}>${esc(name + dead)}</option>`;
      }).join("")}</select>
    </div>` : "";
  // Эффекты модификации лежат во ВЛОЖЕННОМ system.effects (схема
  // module/data/item/weapon-mod.mjs), как их и читает getModEffects
  // (combat/weapon-mods.mjs:38). Здесь они раньше читались плоско из
  // system.*, из-за чего Pistol Grip и Secondary Grip не работали вовсе:
  // DataModel плоское поле отбрасывает, так что у реальных модов там всегда
  // undefined (wdbc-xwe0).
  // Омни-Прицел «комбинирует эффекты всех остальных прицелов» (rules/sight-effects.mjs):
  // для него поля дополнены, для прочих модов — собственные system.effects.
  const modFxOf = sightEffectsOf;
  const modGrantedGrips = installedMods.map(m => modFxOf(m).grantsGrip).filter(Boolean);
  const commandoGrip    = (!isMelee && wp.carbine && hasRuleFlag(actor, "weapon.commandoCarbine")) ? "1р" : null;
  const doubleGripGrip  = (!isMelee && sys.weaponClass === "pistol" && hasRuleFlag(actor, "weapon.doubleGripPistol")) ? "2р" : null;
  // Откатная Перчатка / Подавители Отдачи / Рука-Пушка (wdbc-f7iw, wdbc-6tzk):
  // винтовку и длинную винтовку (обе в классе basic, стр. 171) можно держать
  // одной рукой. Тот же список собирает rules/hands.mjs::availableRangedGrips —
  // иначе окно атаки разрешило бы хват, которого бюджет рук не знает.
  const oneHandRifleGrip = ((!isMelee && sys.weaponClass === "basic"
                         // Огневая Мощь — старая копия Таланта по имени (приёмка #597).
                         && hasAbility(actor, "weapon.oneHandedRifle", "Outgun", "talent"))
                         // Живой Арсенал (Облитератор): ассимилированные винтовки и тяжёлое (rules/hands.mjs — то же).
                         || (!isMelee && livingArsenalOneHand(actor, item))) ? "1р" : null;
  // Стрела Кхейна у адепта Пути Воина уровня Следующий (wdbc-4e60): книга
  // разрешает одну руку и отдельно оговаривает, что дальность при этом НЕ
  // режется — в отличие от модификации Pistol Grip. Список оружия именной, а
  // не по классу/свойству: во всех шестнадцати книгах такое правило одно.
  const pathOneHandGrip = (!isMelee && isPathOneHandedWeapon(item)
                        && hasRuleFlag(actor, "weapon.oneHandedWarriorPath")) ? "1р" : null;
  // Прикладный Хват (Sahara 3-8dc5): штык одной рукой — «1р» выдаёт Талант, WS −10 (selection.mjs).
  // sys, а не предмет: примкнутый к винтовке штык (профиль meleeBody) — тоже штык.
  const stockGripGrip = (isMelee && stockGripActive(actor, { system: sys })) ? "1р" : null;
  // Могущество (Броненосец): двуручное рукопашное — одной рукой.
  const potenceGrip = (isMelee && potenceGripActive(actor, item)) ? "1р" : null;
  const extraGrips = [...modGrantedGrips, ...(commandoGrip ? [commandoGrip] : []),
                      // Руническая Перчатка (стр. 242): силовой меч — Ближний Хват / Мордхау (rules/shield-gates.mjs).
                      ...(isMelee ? runicGauntletGrips(actor, item) : []),
                      ...(stockGripGrip ? [stockGripGrip] : []),
                      ...(potenceGrip ? [potenceGrip] : []),
                      ...(doubleGripGrip ? [doubleGripGrip] : []),
                      ...(oneHandRifleGrip ? [oneHandRifleGrip] : []),
                      ...(pathOneHandGrip ? [pathOneHandGrip] : [])];
  const ownGrips = parseGrips(sys.grips);
  // Предмет без собственного sys.grips (пак ещё не заполнен, стр. 171) —
  // добавляем природный Хват по классу, иначе доп. Хват окажется в списке
  // ОДИН, а пилюли Хвата рисуются только при >1 варианте (gripBlockHtml ниже).
  const classDefaultGrip = ["pistol", "thrown"].includes(sys.weaponClass) ? "1р" : "2р";
  const baseGrips = (ownGrips.length || !extraGrips.length) ? ownGrips : [classDefaultGrip];
  // Рука Смерти (wdbc-hftn, стр. 46): сросшееся оружие — всегда «1р», никаких
  // альтернативных хватов (Об/Бл/Кл/Мх/Хв) и никакого «2р» даже у профильно
  // двуручного/тяжёлого — единственный пункт списка, пилюли Хвата не рисуются.
  // Runt / Коротышка (Ратлинг): двуручное стрелковое без Compact — «1р» нет
  // ни собственного, ни выданного модификацией/Талантом (module/rules/runt.mjs);
  // тот же фильтр стоит в rules/hands.mjs::availableRangedGrips.
  const runtTwoHands = !isMelee && runtForbidsOneHand(actor, item);
  const gripList  = isFusedToHand(item) ? ["1р"]
                  : [...new Set([...baseGrips, ...extraGrips])].filter(k => !(runtTwoHands && k === "1р"));
  const primGrip  = gripList[0] || "";
  // S.b — нужен только для гейта Отдачи (стр. 166): персонаж с S.b меньше
  // рейтинга свойства не может выбрать "1р", должен стрелять "2р".
  const sBonus    = actor.system.characteristics?.s?.bonus ?? 0;
  // Рука Смерти форсирует "1р" безусловно — игнорирует и techniqueOpts, и
  // сохранённый hudGrip (тот же выбор, что currentMeleeGrip в hands.mjs).
  // Сохранённый hudGrip сверяется со списком РЕАЛЬНО доступных сейчас хватов —
  // ровно так же, как это делает бюджет рук (rules/hands.mjs::
  // effectiveRangedGripHands). Без сверки окно атаки показывало «Руки: 1» по
  // хвату, которого больше нет: игрок выбрал «одной рукой» от Пути Воина или
  // от Откатной Перчатки, источник возможности пропал — пилюль выбора уже нет,
  // а старое значение всё ещё читалось (найдено живой проверкой wdbc-4e60).
  const savedGrip = item.getFlag?.("warhammer-dbc", "hudGrip");
  const gripKey   = isFusedToHand(item) ? primGrip
                 : (techniqueOpts.gripKey
                 ?? (gripList.includes(savedGrip) ? savedGrip : null)
                 ?? primGrip);
  // Double Grip (wdbc-mu6v, стр. 62): держа пистолет "2р", Прицеливание
  // +15/+30 вместо +10/+20, Короткие/Длинные очереди +5/+10 сверх обычного.
  // Вычисляется один раз от СТАРТОВОГО Хвата (как qTestMod/legionFit ниже) —
  // если сменить Хват прямо в открытом окне, число не переоткроется само.
  const doubleGripActive = !!doubleGripGrip && gripKey === "2р";
  // Fanning / Быстрый Курок (wdbc-fy33, стр. 39): револьвер в одной руке +
  // свободная вторая — Длинная очередь без обычного штрафа −10, RoF 2..BS.b
  // по выбору игрока (вместо фиксированного sys.rof_full) и без бонуса
  // Прицеливания именно в этом режиме броска.
  // Без exclude: revolver сам уже сидит в handHeldItems (равно, если экипирован) —
  // нужна ЛИШНЯЯ свободная рука сверх той, что держит сам револьвер.
  const fanningRevolver = !isMelee && wp.revolver && gripKey === "1р"
    && hasRuleFlag(actor, "weapon.fanningRevolver")
    && handsOccupied(actor).free >= 1;
  // Залповый Бросок (rules/throwing-talents.mjs, Sahara 3-8318): метательный нож/флешета — тот же режим, что у Быстрого Курка:
  // Длинная очередь +0 вместо −10, RoF 2..4 по выбору, без бонуса Прицеливания. Механика выбора RoF и обнуления Прицеливания
  // общая, поэтому разделяет флаг fanningActive (подписи полей различаются — fanningRofLabel).
  const volleyActive = !isMelee && volleyThrowApplies(actor, sys);
  const fanningActive = fanningRevolver || volleyActive;
  const bsBonus = actor.system.characteristics?.bs?.bonus ?? 0;
  // Потолок выбора — не меньше 2 (текст Таланта), даже если BS.b мал; у Залпового Броска — 4.
  const fanningRofMax = fanningRevolver ? Math.max(2, bsBonus) : VOLLEY_ROF_MAX;
  const fanningRofLabel = fanningRevolver ? "Быстрый Курок: RoF Длинной очереди" : "Залповый Бросок: сколько метнуть";
  const fanningRofHint = fanningRevolver
    ? `2..BS.b (${fanningRofMax}) по выбору — заменяет фиксированный RoF револьвера в режиме Длинной очереди. Без бонуса Прицеливания.`
    : `2..${VOLLEY_ROF_MAX} по выбору — режим Длинной очереди для метательных ножей и флешет без штрафа −10. Без бонуса Прицеливания.`;

  // Качество: рукопашное даёт мод на тесты с оружием (Poor −10 / Good +5 / Best +10)
  // Железный Сад: группа одноимённых дендритов бьёт по наименьшему Качеству.
  const qTestMod     = isMelee ? (qualityEffects(item, ironGardenQuality(actor, item)).auto.testMod || 0) : 0;
  // Легион (стр. 179): своё оружие Астартес берут без штрафа, чужое — со
  // штрафом, и наоборот — не-Астартес не сладит с легионным хватом.
  // Неосновная рука (rules/off-hand.mjs): оружие не в основной руке — −20 на тест атаки,
  // если нет Амбидекстра и оружие не двуручное.
  const offHandFit = offHandAttackPenalty(actor, item);
  const legionFit = legionAttackPenalty({
    hasLegion:  _entries.some(e => e.key === "legion"),
    fitsLegion: hasRuleFlag(actor, LEGION_FIT_FLAG),
    size:       actor.system.size ?? 0,
    sBonus:     actor.system.characteristics?.s?.bonus ?? 0,
    isGrenade:  sys.weaponType === "grenade",
    // Best.Q Откатная Перчатка (wdbc-vsma): человек берёт легионное оружие без
    // штрафов за Размер и Силу, «неудобная форма» −10 остаётся.
    ignoresSizeStrength: hasRuleFlag(actor, OVERSIZED_FIT_FLAG),
    // Giant's Arms / Оружие Гигантов (wdbc-3-65ff): в НАДЕТОЙ силовой броне
    // снимает все три слагаемых разом, не только Размер/Силу — «неудобная
    // форма» тоже уходит.
    ignoresHandFit: hasRuleFlag(actor, GIANTS_ARMS_FLAG) && wearsPowerArmour(actor)
  });
  // Огрины (wdbc-flai): свойство Ogrynized устроено как Legion выше — чужак не
  // сладит с огринским хватом, а Огрин не пролезет пальцем в человеческую
  // скобу (−10, для стрелкового −20). Best.Q Откатная Перчатка снимает те же
  // два слагаемых, что и у Легиона: книга даёт её сразу для обоих.
  const ogrynFit = ogrynAttackPenalty({
    hasOgrynized: _entries.some(e => e.key === "ogryned"),
    fitsOgryn:    hasRuleFlag(actor, OGRYN_FIT_FLAG),
    size:         actor.system.size ?? 0,
    sBonus:       actor.system.characteristics?.s?.bonus ?? 0,
    isRanged:     !isMelee,
    // «кроме гранат» (Физиология Громилы); свой кулак — часть тела, не оружие.
    isGrenade:    sys.weaponType === "grenade",
    isNatural:    isIntegralAttack(item),
    ignoresSizeStrength: hasRuleFlag(actor, OVERSIZED_FIT_FLAG)
  });
  // Арсенал (стр. 62): без Weapon Training на класс оружия — штраф −20.
  const weaponTraining = weaponTrainingPenalty({
    actor, weaponType: sys.weaponType, weaponClass: sys.weaponClass,
    isGrenade: sys.weaponType === "grenade", weaponName: item.name,
    mechadendrite: isMechadendriteWeapon(item), pactWeapon: isVengeanceWeapon(item)
  });

  // ── Тактическая карта (wdbc-8k0i): дистанция/контакт/Укрытие по токенам ───
  // сцены. Меряется один раз при открытии окна (позиции не двигаются, пока
  // диалог открыт) — подсказка и автоподстановка, всё остаётся правимо рукой.
  // Именно placeable (второй аргумент false): coverBonusForShot меряет по
  // .center, которого у TokenDocument нет — с документом Укрытие молча даёт 0.
  // Первый аргумент — false (найдено live-тестом): getActiveTokens(true, …)
  // фильтрует по actorLink и возвращает пусто для токена без «Синхронизировать
  // с актором» (обычное состояние вручную перетащенного на карту персонажа) —
  // Укрытие/дистанция тогда молча не подставлялись даже с верно оттаргеченной
  // целью. false подхватывает токен независимо от привязки.
  const attackerToken = actor.getActiveTokens?.(false)?.[0] ?? null;
  const targetToken    = [...(game.user?.targets ?? [])][0] ?? null;
  const measured        = (attackerToken && targetToken) ? measureTokens(attackerToken, targetToken) : null;
  // Укрытие ВНУТРИ техники (Закрытая/Открытая(X), wdbc-y33b) — независимо от
  // Укрытия местности выше (можно быть и в машине, и в её укрытии сразу),
  // поэтому складываются, а не выбирается большее.
  const vehicleCover    = attackCtx.targetActor
    ? vehicleCoverMod(attackCtx.targetActor, [...(game.actors ?? [])]) : 0;
  const autoCoverMod    = ((attackerToken && targetToken) ? coverBonusForShot(attackerToken, targetToken) : 0)
    + vehicleCover;

  // Штраф стрельбы с седла (стр. 478, wdbc-8nz6) — до сих пор нигде не
  // применялся к настоящему броску атаки, только показывался в панели
  // «ВЕРХОМ» (см. doombc-mount-ranged-penalty-dead-parameters). Считается для
  // ОБЫЧНОГО личного оружия (integral/sidecarTurret не проверяются — нет
  // персистентной связи weapon→«это интегрированное орудие/турель этого
  // байка» в схеме предмета); для Интегрированного Оружия/турели Коляски
  // штраф ниже или отсутствует — поле правится руками, как #atk-cover.
  const mountUuid       = actor.system?.mount?.uuid || "";
  const attackerMount   = (!isMelee && mountUuid)
    ? [...(game.actors ?? [])].find(a => a?.uuid === mountUuid) : null;
  const mountSpeedKey   = actor.system.mount?.speed in MOUNT_SPEEDS ? actor.system.mount.speed : "still";
  // Гиро-Стабилизированное (wdbc-z56a, стр. 168): «игнорирует штрафы... за
  // нестабильную платформу (в т.ч. верхом)» — тот же штраф, что и «стрельба с
  // седла» выше. Драгун правит эту же цифру на 10 (−20 → −10), Мастер-Драгун
  // обнуляет — для пистолетов, винтовок и длинных винтовок (rules/damage-talents.mjs,
  // Sahara 3-5fbf); Гиро-Стабилизированное идёт первым и не зависит от Таланта.
  const baseMountRangedMod = attackerMount
    ? (wp.gyroStabilized ? 0 : mountRangedPenalty(mountSpeedKey, attackerMount, { rider: actor, actors: [...(game.actors ?? [])] }))
    : 0;
  const mountPlatform = (attackerMount && !wp.gyroStabilized)
    ? unstablePlatformPenalty(actor, { weaponClass: sys.weaponClass, base: baseMountRangedMod })
    : { value: baseMountRangedMod, note: "" };
  const autoMountRangedMod = mountPlatform.value;
  const mountRangedNote = mountPlatform.note;
  // Рука на поводьях/руле (стр. 477, wdbc-3xqh): пока едет со скоростью,
  // требующей управления руками (не Стойка/Связь/Боевая Тренировка вне
  // Натиска-Бега — handsNeeded уже учитывает все три исключения), одна рука
  // занята вне зависимости от того, что в ней держат — бюджет hands.mjs
  // об этом ничего не знает (он статичный, экипировка не привязана к Ходу),
  // поэтому вычитается только тут, в информационном бейдже.
  const mountHands = attackerMount
    ? handsNeeded(mountSpeedKey, attackerMount,
        { traits: mountTraits(attackerMount), linked: !!actor.system.mount?.linked }).hands
    : 0;

  // Один обход правил актора на диалог: mods/rerolls/crit/weaponProps из
  // одного результата, посчитанного выше (до сборки _entries/wp).
  const ruleMods = ruleRollModsHtml(actor, attackCtx, resolvedAttack);
  // Автоматические модификаторы конвейера (auto:true): в Порог атаки идёт всё,
  // что конвейер счёл подходящим к атаке, кроме того, что окно считает своей
  // строкой (Усталость — галочкой). Был белый список — три возврата QA подряд
  // (Артиллерия, Императивы, Тяжёлая болезнь), см. rules/attack-auto-mods.mjs.
  const ruleAutoMods = ruleAutoModsHtml(actor, attackCtx, {
    autoMods: attackDialogAutoMods(resolvedAttack.autoMods)
  });
  // Перебросы от правил (Локус Буйства — «перебросить любой тест атаки»).
  // Отдельным блоком: складывать их не с чем, выбирается один.
  const ruleRerolls = ruleRerollsHtml(actor, attackCtx, resolvedAttack);
  // Перебросы, навязанные ЦЕЛИ (Локус Кровопролития), в свой блок не идут:
  // бросает их защищающийся у себя. Они уезжают атрибутом на кнопки защиты в
  // карточке атаки — см. combat/attack-card.mjs.
  const forcedDefenceReroll = (resolvedAttack.rerolls || [])
    .find(r => r.who === "target")?.mode || "";

  // Один Против Сотни (wdbc-u0by): авто-обнаружение, не чекбокс — цель Орда
  // проверяется программно (game.user.targets), самоотчёт тут не нужен.
  const oneVsHundred = oneAgainstAHundredAdvantage(actor, attackCtx.targetActor?.type === "horde");
  // Та же строка-заметка служит и Отмеченной Добыче (combat/marked-prey.mjs): Преимущество на атаки Казни по
  // отмеченной цели; применимость к хвату/оружию проверяет бросок (sheets/attack/dialog.mjs), строка — только памятка.
  const markedPreyNote = (isMelee && markedPreyActive(actor, attackCtx.targetActor))
    ? `<div class="roll-defense-note">🎯 Отмеченная Добыча: Преимущество на атаки Казни по этой цели (двуручное оружие, двуручный хват)</div>`
    : "";
  const oneVsHundredHtml = (oneVsHundred
    ? `<div class="roll-defense-note">⚔️ Один Против Сотни: Преимущество на атаку (цель — Орда)</div>`
    : "") + markedPreyNote;

  // Стойка цели (стр. 15, Защитная/Прикрывающая) меняет ЧУЖИЕ атаки против
  // неё — читается с targetActor, а не с атакующего, и складывается прямо в
  // wpAttackMod (тот же слот, что Легион/Арсенал ниже).
  const targetStance    = (isMelee && attackCtx.targetActor) ? (attackCtx.targetActor.system?.meleeStance || "standard") : "";
  const targetStanceDef = targetStance ? MELEE_STANCES[targetStance] : null;
  const targetStanceMod = targetStanceDef?.attackerMod ?? 0;
  const targetStanceBadge = targetStanceMod
    ? `<span class="atk-training-warn" title="Стойка цели меняет порог атаки по ней">🎯 Цель: ${esc(targetStanceDef.label)} (${targetStanceMod >= 0 ? "+" : ""}${targetStanceMod})</span>`
    : "";

  // Агрессивная Стойка (стр. 15): теряет 1 Реакцию в конце Хода, а если
  // терять было нечего — до начала следующего Хода все рукопашные атаки по
  // ней получают +20 (module/combat/action-economy.mjs, applyTurnEndStanceEffects
  // ставит flags.warhammer-dbc.exposedAggressive). Снимается там же —
  // resetActionEconomy в начале следующего Хода цели.
  const targetExposed = isMelee && !!attackCtx.targetActor?.getFlag?.("warhammer-dbc", "exposedAggressive");
  const exposedMod = targetExposed ? 20 : 0;
  const exposedBadge = targetExposed
    ? `<span class="atk-training-warn" title="Агрессивная Стойка: цель уже потеряла все Реакции в конце своего Хода">⚔️ Цель раскрыта (+20)</span>`
    : "";

  // Бег (стр. 32): до начала следующего Хода бегущего вся Стрельба по нему
  // −20, вся Рукопашная +20 (module/combat/movement-actions.mjs, declareRun
  // ставит флаг; снимается resetActionEconomy — action-economy.mjs).
  const targetRunning = !!attackCtx.targetActor?.getFlag?.("warhammer-dbc", "running");
  // Tracking Aim/Прицел на Упреждение (wdbc-1rno.5, rules/tracking-aim.mjs):
  // успешный тест P+0 при объявлении Прицеливания гасит именно этот штраф на
  // следующем дальнобойном выстреле — рукопашный бонус +20 не задет (Талант
  // читается как чисто стрелковый по книге).
  const trackingAimIgnoresRunning = !isMelee && !!actor.getFlag?.("warhammer-dbc", "trackingAimActive");
  // Предсказатель Движения/Motion Predictor (weapon-mods, wdbc-1rno.5,
  // находка 12/12, стр. 198, метка «прицеливание»): «Оружие игнорирует
  // штрафы за скорость... цели» — только скоростная половина реализуема
  // (высотная блокирована wdbc-1rno.29, честный остаток), только пока
  // Прицеливание взято (installedMods/modFxOf уже в скоупе, строки 179-187).
  const motionPredictorIgnoresRunning = !isMelee && (actor.system.aiming || "none") !== "none"
    && installedMods.some(m => !!modFxOf(m).aimIgnoresRunning);
  const runningMod = targetRunning
    ? (isMelee ? 20 : ((trackingAimIgnoresRunning || motionPredictorIgnoresRunning) ? 0 : -20))
    : 0;
  const runningBadge = targetRunning
    ? ((trackingAimIgnoresRunning || motionPredictorIgnoresRunning)
        ? `<span class="atk-training-warn" title="Цель Бежит (стр. 32) — погашено">🏃 Цель Бежит (−20, погашено)</span>`
        : `<span class="atk-training-warn" title="Цель Бежит (стр. 32)">🏃 Цель Бежит (${isMelee ? "+20" : "−20"})</span>`)
    : "";

  // Трудная Цель (стр. 62, wdbc-1rno.30): Бег/Натиск/Верховая Атака цели с
  // этим Талантом — −10 стрельбе по ней; гасят те же «штрафы за скорость
  // цели», что и −20 Бега выше, плюс Зенитное (стр. 166 называет Hard Target
  // поимённо). rules/hard-target.mjs.
  const hardTargetMod = hardTargetPenalty(attackCtx.targetActor, {
    isMelee,
    speedPenaltyIgnored: !!wp.antiAir || trackingAimIgnoresRunning || motionPredictorIgnoresRunning
  });
  const hardTargetBadge = hardTargetMod
    ? `<span class="atk-training-warn" title="Трудная Цель (стр. 62): цель бежала или шла в Натиск в свой Ход">🎯 Трудная Цель (−10)</span>`
    : "";

  // Bow to the Audience/Поклон Публике (wdbc-1rno): метка живёт на
  // АТАКУЮЩЕМ (module/combat/bow-to-audience.mjs), не на цели — бонус/штраф
  // действует только пока бьёт именно отметивший, до начала его следующего
  // Хода (снимается hooks.mjs::updateCombat, тот же такт, что Dread Wail).
  const bowMark = actor.getFlag?.("warhammer-dbc", "bowToAudienceMark");
  const bowMarked = !!(bowMark?.targetIds?.includes(attackCtx.targetActor?.id));
  const bowMarkedMod = bowMarked ? (Number(bowMark.bonus) || 0) : 0;
  const bowMarkedBadge = bowMarkedMod
    ? `<span class="atk-training-warn" title="Поклон Публике: цель отмечена, действует до конца этого эффекта">🎭 Поклон Публике (+${bowMarkedMod})</span>`
    : "";

  // Беспомощная цель: рукопашная (и выстрел в упор/в рукопашной, стр. ...) бьёт
  // автоматически и удваивает урон до Поглощения; прочая стрельба — только
  // +30. Рукопашный случай безусловен (badge), стрелковый «в упор/в рукопашной»
  // зависит от дистанции конкретного выстрела — это ситуативный факт, а не
  // хранимое состояние, поэтому решается галочкой рядом с прочими такими же
  // («Дистанция в упор» и т.п.) в specificMods ниже, не авточтением флага.
  const targetHelpless      = !!attackCtx.targetActor?.system?.conditions?.helpless;
  const helplessAutoMelee   = targetHelpless && isMelee;
  const helplessRangedMod   = (targetHelpless && !isMelee) ? 30 : 0;
  const targetHelplessBadge = helplessAutoMelee
    ? `<span class="atk-training-warn" title="Беспомощная цель: рукопашная бьёт автоматически">🪢 Цель Беспомощна: авто-успех, урон ×2</span>`
    : helplessRangedMod
      ? `<span class="atk-training-warn" title="Беспомощная цель: бонус к стрельбе">🪢 Цель Беспомощна (+${helplessRangedMod})</span>`
      : "";

  // Повален (стр. 30-31, wdbc-r5o7.2): «Стрельба по нему −20, рукопашная —
  // +20» — та же форма, что у Бега (runningMod) чуть выше, тем же приёмом,
  // что уже сделан для Беспомощной цели (badge, не «Спецправила»/rollBonus:
  // безусловное книжное правило, не галочка на усмотрение игрока).
  const { targetProne, proneMod, targetStunned, stunnedMod } =
    targetConditionAttackMods(attackCtx.targetActor, isMelee);
  const proneBadge     = targetProne
    ? `<span class="atk-training-warn" title="Цель Повалена (стр. 30-31)">🧎 Цель Повалена (${isMelee ? "+20" : "−20"})</span>`
    : "";

  // Оглушение/Ступор цели (стр. 30-31, wdbc-r5o7.3): «все атаки по нему
  // получают +20» — безусловно, тем же приёмом, что Повален/Беспомощна
  // выше. isStunnedOrDazed — Ступор считается Оглушением «для прочих
  // эффектов» (rules/predicates.mjs). Название бейджа/строки НЕ «Цель
  // Оглушена» буквально — эта фраза уже занята независимым ручным
  // чекбоксом «Ситуативные» (commonMods ниже, для случаев, которые система
  // не отследит сама), тот же приём, что различают «Цель лежит»
  // (ручной)/«Цель Повалена» (авто) и «Цель бежит» (тот и другой). Когда
  // Состояние распознано, ручная галочка отмечена, заперта и стоит 0
  // (sheets/attack/mods.mjs, wdbc-x1nz.2.97 п.6) — бонус только отсюда.
  const stunnedBadge   = targetStunned
    ? `<span class="atk-training-warn" title="Цель Оглушена/в Ступоре (стр. 30-31)">💫 Цель Оглушена/в Ступоре (+20)</span>`
    : "";

  // Мухи, субмутация "7" Wrapped in Chaos/Укутанный в Хаос (wdbc-1rno, книга
  // стр. 440-452): «Все атаки по нему, полагающиеся на зрение, получают
  // штраф −5, поднимающийся до −10, если они Избирательные... растёт по
  // тиру Ран». Безусловная часть — тем же приёмом, что Повален/Оглушена
  // выше; эскалация при Избирательной атаке читает ЖИВОЙ чекбокс
  // (f.aimPenalty !== 0, sheets/attack/form.mjs) — не сюда, отдельной
  // строкой внутри thresholdParts ниже, тем же местом, где f.aimPenalty
  // сам уже участвует в пороге. «Полагающиеся на зрение» не сужается — в
  // системе нет классификатора «атака вслепую», применяется ко всем.
  const targetFlies    = targetHasActiveFlies(attackCtx.targetActor);
  const fliesTier      = attackCtx.targetActor?.system?.wounds?.tier;
  const fliesMod       = targetFlies ? fliesAttackPenalty(fliesTier, false) : 0;
  const fliesAimedMod  = targetFlies ? fliesAttackPenalty(fliesTier, true) : 0;
  const fliesBadge     = targetFlies
    ? `<span class="atk-training-warn" title="Мухи (Укутанный в Хаос, стр. 440-452): штраф атакам по зрению, растёт по тиру Ран цели">🪰 Мухи цели (${fliesMod})</span>`
    : "";

  // Жар Гнева (Укутанный в Хаос "8", wdbc-1rno): штраф рукопашной атаке,
  // если цель сама держит "8" либо в 3м от держателя-союзника цели — тем
  // же приёмом, что Мухи выше, но не "по зрению" (isMelee только). Гейт
  // книги «в Ярости ИЛИ связан рукопашной» сведён к «действует всегда при
  // самой рукопашной атаке» (решение пользователя) — см. rules/wrapped-
  // in-chaos.mjs::wrathHeatAttackPenalty.
  const wrathHeatMod   = isMelee ? wrathHeatAttackPenalty(attackCtx.targetActor, true) : 0;
  const wrathHeatBadge = wrathHeatMod
    ? `<span class="atk-training-warn" title="Жар Гнева (Укутанный в Хаос, стр. 440-452): штраф рукопашным атакам против держателя/союзников в 3м">🔥 Жар Гнева (${wrathHeatMod})</span>`
    : "";

  // Шаг За Шагом (стр. 73 Книги Аэльдари): +10, пока персонаж инициировал
  // рукопашный бой или продолжает в нём находиться — то есть практически
  // всегда, когда идёт рукопашная атака этим оружием; безусловно, без галочки.
  const stepByStepMod = (isMelee && wp.stepByStep) ? 10 : 0;
  // Булава (core.json, «Типы Рукопашного Оружия»): +10 на не-Избирательные
  // атаки. Здесь — «холодное» окно ОТКРЫТИЯ (аим ещё не выбран, по умолчанию
  // "" — не-Избирательная, см. attackForm/thresholdParts), поэтому применяется
  // безусловно; живой пересчёт при смене аима — своя строка в thresholdParts
  // ниже (та же схема, что уже развела proneMod/wpAttackMod от «Цель
  // Повалена»/baseParts, wdbc-r5o7.2).
  const meleeMaceMod = (isMelee && sys.meleeCategory === "Булава") ? 10 : 0;
  // Крюк (core.json, «Типы Рукопашного Оружия»): «Дает –10 на не-Избирательные
  // атаки и –15 на Избирательные» — зеркало Булавы выше, только штраф и с
  // двумя разными величинами по Избирательности вместо одной безусловной.
  // «Холодное» значение здесь тоже по умолчанию не-Избирательное (−10) — тем
  // же приёмом, что meleeMaceMod.
  const meleeHookMod = (isMelee && sys.meleeCategory === "Крюк") ? -10 : 0;
  const wpAttackMod  = (wp.attackMod || 0) + (modFx.attackMod || 0) + qTestMod + legionFit.total + offHandFit.value + ogrynFit.total + weaponTraining.total + targetStanceMod + exposedMod + helplessRangedMod + runningMod + hardTargetMod + stepByStepMod + bowMarkedMod + proneMod + stunnedMod + fliesMod + wrathHeatMod + meleeMaceMod + meleeHookMod;
  const meleeCategory = sys.meleeCategory || "";
  // Категория оружия по выбранному Профилю (стр. 14, «Композиция Рукопашной
  // Атаки»): у многопрофильного оружия каждый альт-профиль — фактически
  // другая «голова» («Крюк»/«Копьё»/«Посох» у «Психокостяной Алебарды» и
  // т.п.), со своей категорией для Приёма/Стойки/Тренировки — метка профиля
  // и есть эта категория. «Основной» профиль (idx -1) — категория предмета.
  // Хват/Баланс — свойства физического древка, от Профиля не зависят.
  // Метка профиля не всегда категория («Unarmed Warrior», «Подавительный»,
  // «Булава (нимб втянут)») — неизвестная списку MELEE_CATEGORIES метка
  // трактуется как пустая: тот же «мягкий» пропуск, что у предмета без
  // meleeCategory, а не ложный гейт «нет Тренировки (Подавительный)».
  function categoryFor(pIdx) {
    const p = isMelee && pIdx >= 0 ? atkProfiles[pIdx] : null;
    // Явная категория профиля важнее метки (wdbc-bs0q): у «Ударить оружием» метка
    // должна читаться игроком как «Ударить оружием», а категория при этом — та,
    // которой книга велит бить («как Булава», «как Посох»). Раньше категория
    // выводилась только из метки, и у выводимого профиля она выходила пустой,
    // то есть Тренировка молча не спрашивалась вовсе.
    const raw = p?.meleeCategory || p?.label || meleeCategory;
    return MELEE_CATEGORIES.some(c => sameCategory(c, raw)) ? raw : "";
  }
  // Melee Training (стр. 62) — используется ниже resolveSelection, чтобы
  // ограничить доступные Стойку/Хват/Приём. Категория неизвестна (данные
  // ещё не дошли из packs-src, см. память doombc-arsenal-weapon-training) —
  // meleeTrainingStatus сама трактует пустую категорию как «владеет».
  // Тренировка выдаётся по категории, а не по предмету — пересчитывается
  // заново на каждый выбранный Профиль (см. updateTotal ниже).
  function trainingFor(pIdx) {
    return isMelee ? meleeTrainingStatus(actor, categoryFor(pIdx)) : { trained: true, source: "" };
  }
  const wantShortBox = !isMelee && (wp.meltaShort || wp.scatter);
  const wantMaximal  = !isMelee && wp.maximal;
  // Мастерство Плазмы: радиус Взрыва в Максимальном режиме — выбор стрелка (rules/damage-talents.mjs).
  const masteryBlastChoice = plasmaMasteryBlastChoice(actor, { isMelee, sys, maximalAvailable: wp.maximal });

  // Стойка/База — персистентны на акторе, стартовые значения для resolveSelection
  // ниже (выбор в этом диалоге может их поменять — см. кнопку «Бросок!»).
  const stance = actor.system.meleeStance || "standard";

  // Локус Сокрушения подменяет Базу на «Полная Атака», пока способность не
  // потрачена в текущем Раунде (см. FULL_ATTACK_CAPABILITY выше) — расходуется
  // самим броском, а не открытием окна (см. кнопку «Бросок!» ниже).
  const fullAttackForced = isMelee
    && hasRuleFlag(actor, FULL_ATTACK_CAPABILITY)
    && isRoundCapabilityAvailable(actor, FULL_ATTACK_CAPABILITY);

  // Локус Неизбежности: галочка предлагается, только если ещё не потрачена
  // в этом Раунде — сама трата решается игроком (галочка), не молча.
  const autoHitAvailable = isMelee
    && hasRuleFlag(actor, AUTO_HIT_CAPABILITY)
    && isRoundCapabilityAvailable(actor, AUTO_HIT_CAPABILITY);
  // Атака Ненависти (Покровительство Кхорна, корбук 438): галочка нужна и в
  // рукопашной, и в стрелковой атаке; подходит ли выбранная Характеристика,
  // проверяет бросок — её можно сменить в самом окне.
  const hateAttackAvailable = khornePatron(actor);
  // С Сфокусированным Гневом по Ненавистной цели в рукопашной — Inf.b Успехов,
  // а не 1: подпись галочки говорит то же, что потом засчитает бросок (dbc-74).
  const hateAttackSuccesses = hateAttackAvailable
    ? hateAttackDegrees(actor, { isMelee, targetActor: attackCtx.targetActor }) : 1;
  // forceBase — нейтральная стартовая База вместо персистентной (Контратака,
  // стр. 12: это атака со штрафом −10, персистентная «Полная Атака» +30 сюда
  // протекать не должна). Игрок волен сменить её в окне, как обычно.
  const meleeBaseKey = fullAttackForced ? "fullatk"
    : (techniqueOpts.forceBase || actor.system.meleeBase || "standard");

  // Верховая Атака (стр. 12) — только персонажам верхом на байке/скакуне,
  // ссылку на него держит сам всадник (module/rules/mount.mjs, тот же
  // принцип, что у mountPairFor ниже). Защитная Стойка (стр. 15) без щита
  // запрещает атаки вовсе — щит определяется тем же полем, что и в HUD/
  // sheet-helpers (system.shieldAP != null, module/combat/hand-shield.mjs).
  const isMounted        = isMelee && !!actor.system?.mount?.uuid;
  const hasShieldEquipped = isMelee && actor.items.some(i => i.system?.equipped && isHandShield(i));

  const currentAiming = actor.system.aiming || "none";
  const halfAimBonus  = doubleGripActive ? 15 : 10;
  const fullAimBonus  = doubleGripActive ? 30 : 20;
  const aimingBonus   = currentAiming === "half" ? halfAimBonus : currentAiming === "full" ? fullAimBonus : 0;

  // Прицеливание (wdbc-1rno.5): раньше выбиралось радиокнопкой прямо тут
  // (без расхода ОД); теперь это HUD-действие (combat/aiming-action.mjs),
  // объявленное ДО открытия этого окна — здесь только читаем актора и
  // показываем итог, без возможности сменить выбор в этом окне.
  const aimingBadgeHtml = currentAiming === "none" ? "" : `
    <div class="av-section">
      <div class="av-sec-lbl">Прицеливание</div>
      <div class="av-pills"><span class="av-pill av-pill-static">${currentAiming === "half" ? "Полу-прицеливание" : "Полное Прицеливание"} +${aimingBonus}</span></div>
    </div>`;

  const loadedAmmo = sys.loadedAmmoId ? actor.items.get(sys.loadedAmmoId) : null;
  const ammoSys    = loadedAmmo?.system;
  const ammoAtkMod = ammoSys?.attackMod ?? 0;

  const maneuverKeyDefault = techniqueOpts.technique || "standard";
  // Что предложить в списках Профиля/Стойки/Хвата/Базы/Приёма и что даёт
  // выбранная связка — в sheets/attack/selection.mjs (wdbc-uh56).
  const {
    profileOptions, computeStanceOptions, computeGripOptions, computeBaseOptions,
    computeManeuverOptions, computeLockNoteHtml, computeLengthOptions, hasVariableLength,
    resolveSelectionSafe, dyn0
  } = buildSelection({
    actor,
    atkProfiles,
    bowMarkedMod,
    categoryFor,
    fullAttackForced,
    gripKey,
    gripList,
    hasShieldEquipped,
    isMelee,
    isMounted,
    item,
    maneuverKeyDefault,
    meleeBaseKey,
    primGrip,
    profIdx,
    sBonus,
    stance,
    sys,
    targetActor: attackCtx.targetActor,
    trainingFor,
    wp,
    // Вторая атака Сабли (wdbc-f6j9y): База зафиксирована «Верховая Атака».
    forcedBaseKey: techniqueOpts.sabreSecondAttack ? "mounted" : null,
    // Рипост (rules/melee-talents.mjs): «Броски на Избегание против этой атаки получают штраф –20».
    extraEvasionMod: (isMelee && techniqueOpts.riposte) ? RIPOSTE_EVASION_PENALTY : 0,
  });

  /**
   * Занятость рук (wdbc-3xqh) — только дальнобойное: сколько рук требует
   * ВЫБРАННЫЙ прямо в диалоге Хват (ещё не обязательно сохранённый во флаг)
   * против того, что реально свободно у актора помимо этого оружия
   * (module/rules/hands.mjs), минус рука на поводьях/руле (mountHands выше,
   * стр. 477) — она не входит в статичный бюджет hands.mjs (тот не знает про
   * скорость Хода), поэтому вычитается только здесь. Чисто информационно, не
   * блокирует бросок — легальность самой связки снаряжения уже проверяет
   * экипировка (sheets/tabs/gear.mjs).
   */
  function handsBadge(sel) {
    if (isMelee) return "";
    const need = gripList.length && (sel.gKey === "1р" || sel.gKey === "2р")
      ? (sel.gKey === "1р" ? 1 : 2)
      : weaponHandsRequired(item, actor);
    if (need <= 0) return "";
    const { free: freeBase, max } = handsOccupied(actor, { exclude: item.id });
    const free  = Math.max(0, freeBase - mountHands);
    const short = need > free;
    const mountNote = mountHands ? `, из них на поводьях/руле: ${mountHands}` : "";
    return `<span class="atk-hands-badge${short ? " atk-training-warn" : ""}" title="Свободно рук помимо этого оружия: ${free} из ${max}${mountNote}">🖐️ Руки: ${need}${short ? ` (не хватает, свободно ${free})` : ""}</span>`;
  }

  function badgesHtml(sel) {
    const stanceBadge = (isMelee && sel.stanceBon !== 0)
      ? `<span class="atk-stance-badge">${rollIcon("sword")}Стойка: ${sel.stanceBon >= 0 ? "+" : ""}${sel.stanceBon}</span>`
      : "";
    const baseBadge = isMelee
      ? `<span class="atk-base-badge">${rollIcon("sword")}База: ${sel.bDef?.label ?? "Стандартная Атака"} (${sel.baseBon >= 0 ? "+" : ""}${sel.baseBon})${fullAttackForced ? " — Локус Сокрушения" : (sel.cheapShotActive ? " — Запрещённый Приём: тратит Реакцию" : "")}</span>`
      : "";
    const blockedBadge = sel.blocked
      ? `<span class="atk-training-warn" title="Защитная Стойка без щита запрещает атаки (стр. 15)">🚫 Защитная Стойка — атака запрещена</span>`
      : "";
    return `${baseBadge}${stanceBadge}${blockedBadge}${computeLockNoteHtml(sel.pIdx)}${targetStanceBadge}${exposedBadge}${runningBadge}${hardTargetBadge}${bowMarkedBadge}${targetHelplessBadge}${proneBadge}${stunnedBadge}${fliesBadge}${wrathHeatBadge}${ammoBadge}${fatigueBadge}${drugAtkBadge}${handsBadge(sel)}`;
  }

  // Недоступные варианты (без Рукопашной Тренировки/не подходит категории) не
  // дизейблятся серым — совсем убираются из списка, чтобы не создавать шум
  // в диалоге. Исключение — уже выбранный ключ: если текущее (стартовое)
  // значение вдруг оказалось недоступным, пилюля остаётся видна (заблокирована),
  // иначе в группе не окажется ни одной отмеченной радиокнопки.
  function pillsHtml(name, options, currentKey, keyField = "key") {
    return options.filter(o => o.allowed || o[keyField] === currentKey).map(o => {
      const key      = o[keyField];
      const checked  = key === currentKey ? "checked" : "";
      const disabled = o.allowed ? "" : "disabled";
      const cls      = o.allowed ? "av-pill" : "av-pill av-pill-disabled";
      const title    = o.reason ? ` title="${esc(o.reason)}"` : "";
      return `<label class="${cls}"${title}><input type="radio" name="${name}" value="${key}" ${checked} ${disabled}/><span>${esc(o.label)}</span></label>`;
    }).join("");
  }

  const charVal = (actor.system.characteristics[charKey]?.total ?? 0) + (sys.attackBonus || 0)
    + wpAttackMod + dyn0.techBon + dyn0.stanceBon + dyn0.gWs + (wp.noAim ? 0 : aimingBonus) + ammoAtkMod
    + ruleAutoMods.total;

  // Штраф усталости (мод препаратов уже учтён в char.total)
  // fatigue.effective — с +1 неснимаемой от Гангрены (wdbc-x1nz.2.96).
  // Через attackFatigueApplies (fatiguePenalty), а не голым «Усталость ≥ 1»: порог
  // терпимости (Мент. Стойкость, Стойкий, Происхождение) и Неутомимый (нет штрафа
  // на WS/BS) гасят галочку «Усталость» так же, как строку в конвейере правил.
  const hasFatigue = attackFatigueApplies(actor, charKey);
  // Ослеплён (стр. 30-31, wdbc-r5o7.4): автопровал BS, −30 WS. При
  // реальном Ослеплении галочка отмечена и заперта (wdbc-x1nz.2.89, решение
  // владельца 4 — снять руками нельзя, sheets/attack/mods.mjs); без него
  // остаётся ручной для случаев, которые система не отследит сама, напр.
  // ослепление вспышкой без хранимого флага. Ослеплён — свой флаг ИЛИ
  // Потеря обоих глаз (rules/predicates.mjs::isBlindedActor).
  // Щит на голове (core.json, «Типы Рукопашного Оружия», разд. «Щит»):
  // «При прикрытии головы щитом, персонаж перекрывает себе обзор... персонаж
  // считается слепым с углов прикрытия щита» — упрощение: не различаем
  // «слеп только в направлении, что закрывает щит» (та же геометрия, которой
  // в системе нет, что у арки/«прижата к стене») — трактуем как обычное
  // Ослепление, пока щит поднят к голове (hand-shield.mjs::shieldRaisedToHead;
  // пассивное покрытие головы вроде «Все» не слепит, wdbc-t3c3t.1).
  const shieldBlindsSelf = shieldRaisedToHead(actor);
  // Sonar Sense / Unnatural Senses снимают «все штрафы Ослепления» — и от
  // Состояния, и от щита (wdbc-x1nz.2.89, rules/blindness.mjs).
  const isBlinded = suffersBlindness(actor, { extraBlind: shieldBlindsSelf });
  // Потеря глаз (частичная, book: «−10 на BS», независимо от полной
  // слепоты) — читает флаг напрямую, не через isBlindedActor: тут именно
  // «хоть один глаз потерян», а не производное «оба потеряны = Ослеплён».
  const hasLostEyes = !!actor.system.conditions?.lostEyes;

  const rofModes = [];
  if (isMelee) {
    // Бонус Базы (Стандартная/Натиск/Полная/Осторожная) теперь персистентен
    // на акторе (system.meleeBase, панель «БАЗА») и уже вошёл в techBonus —
    // здесь только один вариант без своего бонуса, чтобы не задваивать.
    rofModes.push({ value: "melee",  label: "Рукопашная атака",      bonus: 0  });
  } else {
    // Модификации с бонусом к попаданию в своём режиме огня (wdbc-1rno.38,
    // Целеуказатель: +5 короткой / +10 длинной) — modFx уже отфильтрован по
    // действующим модам (требование «носит RD/глаз/MIU», combat/weapon-mods.mjs).
    const modSingle = Number(modFx.rofSingleAttackMod) || 0;
    const modSemi   = Number(modFx.rofSemiAttackMod)   || 0;
    const modFull   = Number(modFx.rofFullAttackMod)   || 0;
    const modHint   = n => n ? `, модиф. ${n > 0 ? "+" : "−"}${Math.abs(n)}` : "";
    if (sys.rof_single > 0 || grenadeSingleFallback(sys))
      rofModes.push({ value: "single", label: `Одиночный выстрел (+${10 + modSingle}${modHint(modSingle)})`, bonus: 10 + modSingle });
    // Импульсное (стр. 73 Книги Аэльдари): +10 к очередям, вдвое (+20/+10),
    // если сам стрелок не двигался в этом Ходу — flags.warhammer-dbc.
    // movedThisTurn ставят Действия Движения и реальное перемещение токена
    // (module/combat/movement-actions.mjs), снимает resetActionEconomy в
    // начале следующего Хода (action-economy.mjs).
    const impulseStationary = !!wp.impulse && !actor.getFlag?.("warhammer-dbc", "movedThisTurn");
    const impulseBonus = wp.impulse ? (impulseStationary ? 20 : 10) : 0;
    const fmtMod = n => n === 0 ? "±0" : (n > 0 ? `+${n}` : `−${-n}`);
    const impulseHint = impulseStationary ? ", не двигался ×2" : "";
    // Secondary Grip (wdbc-aj6t, стр. 166): стрельба от бедра без Прицеливания
    // — бонус только пока не Прицелились И не держат "1р" (мод сам этого не
    // даёт, стр. 166: «не работает при стрельбе одной рукой»).
    const hipFireOk   = !isMelee && currentAiming === "none" && gripKey !== "1р";
    const hipFireSemi = hipFireOk ? installedMods.reduce((n, m) => n + (Number(modFxOf(m).hipFireSemiMod) || 0), 0) : 0;
    const hipFireFull = hipFireOk ? installedMods.reduce((n, m) => n + (Number(modFxOf(m).hipFireFullMod) || 0), 0) : 0;
    const hipFireSupp = hipFireOk ? installedMods.reduce((n, m) => n + (Number(modFxOf(m).hipFireSuppressionMod) || 0), 0) : 0;
    // Double Grip (wdbc-mu6v): пистолет "2р" — те же +5/+10 короткой/длинной.
    const dgSemi = doubleGripActive ? 5 : 0;
    const dgFull = doubleGripActive ? 10 : 0;
    const extraHint = (hip, dg) => [hip ? `от бедра ${fmtMod(hip)}` : "", dg ? `Double Grip ${fmtMod(dg)}` : ""]
      .filter(Boolean).map(s => `, ${s}`).join("");
    if (sys.rof_semi > 0) {
      const semiBonus = impulseBonus + hipFireSemi + dgSemi + modSemi;
      rofModes.push({ value: "semi", label: `Короткая очередь (${fmtMod(semiBonus)}${impulseHint}${extraHint(hipFireSemi, dgSemi)}${modHint(modSemi)}, ${sys.rof_semi} выстр.)`, bonus: semiBonus });
    }
    if (sys.rof_full > 0 || volleyActive) {
      // Fanning / Быстрый Курок (wdbc-fy33, стр. 39): револьвер "1р" со
      // свободной второй рукой — Длинная очередь БЕЗ обычного штрафа −10,
      // вместо обычного расчёта (RoF 2..BS.b по выбору не смоделирован).
      // Бонус модификации (Целеуказатель) — свойство самого оружия, а не
      // обычного расчёта очереди, поэтому остаётся и при Быстром Курке.
      const fullBonus = (fanningActive ? 0 : (impulseBonus - 10 + hipFireFull + dgFull)) + modFull;
      const label = volleyActive
        ? `Залповый Бросок (${fmtMod(fullBonus)}${modHint(modFull)}, ${VOLLEY_ROF_MIN}..${VOLLEY_ROF_MAX} ножей по выбору, без бонуса Прицеливания)`
        : fanningActive
        ? `Длинная очередь — Быстрый Курок (${fmtMod(fullBonus)}${modHint(modFull)}, RoF 2..BS.b по выбору, без бонуса Прицеливания)`
        : `Длинная очередь (${fmtMod(fullBonus)}${impulseHint}${extraHint(hipFireFull, dgFull)}${modHint(modFull)}, ${sys.rof_full} выстр.)`;
      rofModes.push({ value: "full", label, bonus: fullBonus });
    }
    // Стрельба на Подавление (стр. 34): атака BS−20; RoF выбирает стрелок —
    // полуавтоматом (цели Подавление −10, до RoF полуавтомата попаданий) или
    // автоматом (Подавление −20, до RoF автомата).
    const suppBonus = -20 + hipFireSupp;
    if (sys.rof_full > 0) {
      rofModes.push({ value: "suppression", label: `Подавление автоматом (${fmtMod(suppBonus)}${extraHint(hipFireSupp, 0)}, цели −20, ${sys.rof_full} выстр.)`, bonus: suppBonus });
    }
    if (sys.rof_semi > 0) {
      rofModes.push({ value: "suppressionSemi", label: `Подавление полуавтоматом (${fmtMod(suppBonus)}${extraHint(hipFireSupp, 0)}, цели −10, ${sys.rof_semi} выстр.)`, bonus: suppBonus });
    }
    // Книга: для режима огня нужен боезапас под его Скорострельность. Режим,
    // на который в магазине не хватает патронов, не предлагается (с одним
    // патроном Длинную очередь на 10 выстрелов не дать).
    if (!hasInfiniteMagazine(item) && tracksMagazine({ system: sys })) {
      const magLeft = Number(sys.magazineCur) || 0;
      const need = { semi: sys.rof_semi, full: sys.rof_full, suppression: sys.rof_full, suppressionSemi: sys.rof_semi };
      for (let i = rofModes.length - 1; i >= 0; i--) {
        const n = Number(need[rofModes[i].value]) || 0;
        if (n > 1 && magLeft > 0 && magLeft < n) rofModes.splice(i, 1);
      }
    }
  }


  // Скрытые Сочленения (core.json, «Броня», wdbc-x1nz.4): Избирательная атака
  // в Сочленение/Шею получает +10 к штрафу, если на этой локации ЦЕЛИ
  // одновременно надеты Мягкая и Жёсткая броня — приближённая автоматизация
  // (решение владельца): система не знает, что надето СВЕРХУ, только что оба
  // типа присутствуют одновременно. "Сочленение / Шея" всегда маппится на
  // armorKey "head" (module/combat/damage.mjs::LOCATION_TO_ARMOR) — считаем
  // один раз здесь, строка штрафа — ниже в modParts («Избирательно в Корму» —
  // тот же приём отдельной строки сверх списка aimTargets).
  // По каждому месту Сочленения своя броня (rules/joint-hits.mjs): шея — голова,
  // сочленение конечности — эта конечность.
  const targetHiddenJointsAt = key => attackCtx.targetActor?.type !== "vehicle"
    && hasHiddenJoints(attackCtx.targetActor, key);

  // Точное (Precise): −20 к штрафу Избирательных по сочленениям и глазам
  const csMod = wp.calledShotMod || 0;
  // Локус Подношения (стр. 31, wdbc-smc): штраф Избирательной в голову меньше на 20.
  // Головолом (Талант Пугилиста, стр. 62): удар головой (не рогами) — штраф на 20 меньше; скидки складываются, но выше 0 не поднимают.
  const headPenalty = headCalledShotPenalty(
    (hasRuleFlag(actor, "penalty.calledShot.head.reduce20") ? 20 : 0) + headcrackerHeadReduction(actor, item)) + daemonHeadCalledShotBonus(item);
  // Жатва Черепов (демоническое оружие Кхорна, стр. 431): +40 — штраф может стать бонусом.
  const headPenaltyLabel = headPenalty === 0 ? "0" : headPenalty > 0 ? `+${headPenalty}` : `−${-headPenalty}`;
  // Цель — техника: прицел идёт по ЧАСТЯМ МАШИНЫ (перечень VEHICLE_AIM_TARGETS, тот же, что в
  // стрельбе самой машины, sheets/vehicle-sheet.mjs), а не по частям тела. Выбранная часть едет в
  // атаку как aimTarget.vehiclePart: туда ложится попадание и доп. Критический Эффект Сварщика
  // (Welder, решение владельца 26.10.2026).
  let aimTargets = attackCtx.targetActor?.type === "vehicle"
    ? VEHICLE_AIM_TARGETS.map(t => ({ value: t.value, label: t.label, penalty: t.penalty, vehiclePart: t.part }))
    : [
    { value: "",       label: "— Без прицела —",      penalty:   0 },
    { value: "torso",  label: "Торс (−10)",            penalty: -10 },
    // Сторону конечности и место Сочленения выбирает атакующий (книга:
    // «попадание в сочленение — в конечность или шею на выбор»; rules/joint-hits.mjs).
    { value: "leg",    label: "Нога правая (−15)",      penalty: -15 },
    { value: "legL",   label: "Нога левая (−15)",       penalty: -15 },
    { value: "arm",    label: "Рука правая (−20)",      penalty: -20 },
    { value: "armL",   label: "Рука левая (−20)",       penalty: -20 },
    { value: "head",   label: `Голова (${headPenaltyLabel})`, penalty: headPenalty },
    { value: "joint",  label: "Сочленение: шея",        penalty: -40, precise: true },
    { value: "jointArmR", label: "Сочленение: правая рука", penalty: -40, precise: true },
    { value: "jointArmL", label: "Сочленение: левая рука",  penalty: -40, precise: true },
    { value: "jointLegR", label: "Сочленение: правая нога", penalty: -40, precise: true },
    { value: "jointLegL", label: "Сочленение: левая нога",  penalty: -40, precise: true },
    { value: "eye",    label: "Глаз",                   penalty: -50, precise: true }
  ];
  // Лицо (−30): у цели шлем без визора (Open) — «Избирательные атаки в лицо игнорируют AP» (пачка Г п.13).
  if (attackCtx.targetActor?.type !== "vehicle" && targetOpenHelmet(attackCtx.targetActor)) {
    const eyeIdx = aimTargets.findIndex(t => t.value === "eye");
    aimTargets.splice(eyeIdx < 0 ? aimTargets.length : eyeIdx, 0, { ...FACE_AIM });
  }
  // Каменное Сердце (Когитор): разгадавшему — Избирательная в сердце.
  if (heartOfStoneKnown(actor, attackCtx.targetActor)) aimTargets.push({ value: "heart", label: `Сердце (−${-HEART_SHOT_PENALTY})`, penalty: HEART_SHOT_PENALTY, precise: true });
  // Неточное / Взрывное (Imprecise): «не для прицельных атак в сочленения и
  // глаза» — то есть закрыты ровно эти две цели, а по конечностям, торсу и
  // голове бить прицельно можно.
  if (wp.noCalledShot) aimTargets = aimTargets.filter(t => !t.precise);
  // Взрывное: можно целиться не в цель, а ПОД неё — тогда промах не пропадает
  // бесследно, а смещает взрыв по розе (attack.mjs, module/combat/scatter.mjs).
  // Штраф и статус Избирательной — тот же механизм, что у обычного прицела в
  // зону; ничего сверх aimVal/aimPenalty не требуется.
  if (wp.blastRating > 0) {
    aimTargets.splice(1, 0, { value: "underfoot", label: "Под цель (Взрывное, −20)", penalty: -20 });
  }
  // Саботаж (Талант Разбойника, rules/rogue-talents.mjs, стр. 62): нож может бить по
  // ОРУЖИЮ цели — по строке на каждое её экипированное оружие, со штрафом по его классу.
  aimTargets.push(...sabotageAimEntries(actor, item, attackCtx.targetActor, { isMelee }));
  // Опарыш-Паразит (wdbc-ux8a): «более не может быть выцелен Избирательной
  // атакой» — жёсткий запрет (книга говорит «не может», не предупреждение),
  // по ЦЕЛИ, а не по оружию — первый такой гейт в этом файле.
  if (attackCtx.targetActor && hasRuleFlag(attackCtx.targetActor, MAGGOT_PARASITE_CAPABILITY)) {
    aimTargets = aimTargets.filter(t => !t.value);
  }
  // Приём Оглушить (стр. 14, wdbc-x1nz.2.66.3): «базовая рукопашная
  // Избирательная атака в голову» — не подсказка, форсированный выбор.
  // Широкий Взмах (стр. 14, wdbc-x1nz.2.66.1): «не может быть Избирательной
  // атакой» — форсирован на «— Без прицела —». Список целей не режем (та же
  // геометрия disabled+checked, что у пилюль Приёма/Стойки/Базы) — нужное
  // значение отмечается selected и весь select дисейблится, чтобы игрок не
  // мог выбрать другую часть тела; readAttackForm по-прежнему читает :value
  // независимо от disabled (тот же приём, что у пилюль). Live-переключение
  // Приёма ПОСЛЕ открытия окна — то же самое делает dialog.mjs::updateTotal
  // (aimEl.value/.disabled), этот select строится только при первом рендере.
  const forcedAimValue = dyn0.maneuverKey === "stun" ? stunForcedAim(actor)   // Вырубание снимает форс (rules/takedown.mjs)
    : dyn0.maneuverKey === "sweep" ? ""
    : freeShotLocksAim(techniqueOpts.freeShot) ? ""   // Стрельба от Бедра / Огонь с Вытягивания / на Бегу: не Избирательный (combat/free-shot.mjs)
    : null;
  const aimLocked = forcedAimValue !== null;
  // В Яблочко / Меткий Стрелок (rules/gunner-talents.mjs): штраф стрелковой
  // Избирательной атаки меньше на 10 / 20 (до нуля). Подпись в скобках у таких
  // пунктов пересчитывается: статичная «Торс (−10)» после скидки врала бы.
  const aimTalentCut = selectiveAimReduction(actor, { isMelee });
  const aimHtml = aimTargets.map(t => {
    let pen = (t.precise && csMod) ? Math.min(0, t.penalty + csMod) : t.penalty;
    const cutPen = (t.value && aimTalentCut) ? reducedAimPenalty(pen, aimTalentCut) : pen;
    const talentCut = cutPen !== pen;
    pen = cutPen;
    const lbl = talentCut
      ? `${t.label.replace(/\s*\([^)]*\)\s*$/, "")} (${pen === 0 ? "0" : pen})`
      : t.value && !t.label.includes("(")
        ? `${t.label} (${pen})`
        : t.label;
    const selected = (aimLocked && t.value === forcedAimValue) ? " selected" : "";
    return `<option value="${t.value}" data-penalty="${pen}"${selected}>${lbl}</option>`;
  }).join("");

  // ── Цель верхом (стр. 478) ──────────────────────────────────────────────
  //  Книга делит попадания между двумя телами: не-Избирательная атака бьёт
  //  скакуна, и лишь дубль достаётся всаднику, а выцелить всадника можно
  //  Избирательной атакой с дополнительным штрафом (−10, а под «Укрытием»
  //  демона −30). Стрелок целится в один токен, поэтому пара ищется по нему —
  //  всё равно, кого он выбрал, всадника или скакуна.
  const mountPair = mountPairFor(attackCtx.targetActor, [...(game.actors ?? [])]);
  const mountRiderPen = mountPair ? mountSelectiveMod("rider", mountPair.mount) : 0;
  const mountHtml = mountPair ? `
      <div class="av-row">
        <label>Цель верхом</label>
        <select id="atk-mount" class="av-input av-wide">
          <option value="" data-penalty="0">— не выцеливать: попадание делится —</option>
          <option value="mount" data-penalty="0">В скакуна: ${esc(mountPair.mount.name)} (±0)</option>
          <option value="rider" data-penalty="${mountRiderPen}">Во всадника: ${esc(mountPair.rider.name)} (${mountRiderPen})</option>
        </select>
      </div>
      <div class="atk-range-info av-mount-note" style="font-size:0.82em;">
        Не-Избирательная атака бьёт скакуна; попаданием по всаднику считается дубль на броске.
        Выцеливание всадника — только Избирательной атакой («Прицельно в…»), штраф
        <b>${mountRiderPen}</b>${mountRiderPen === SELECTIVE_MODS.riderCovered ? " (Укрытие)" : ""} сверх штрафа зоны.
      </div>` : "";

  // ── Сторона брони техники (wdbc-kp1o) ────────────────────────────────────
  //  До этой правки диалог атаки ПЕРСОНАЖА вообще не спрашивал сторону —
  //  combat/damage.mjs подставлял "side" (Бортовую) безусловно. Выбор
  //  Лоб/Борт/Корма уже существовал только в стрельбе САМОЙ машины по другой
  //  (sheets/vehicle-sheet.mjs, #vf-side) — тот же список ARMOUR_SIDES,
  //  тот же приём (выбирается в окне атаки, не при применении урона).
  const targetIsVehicle = attackCtx.targetActor?.type === "vehicle";
  // Шагоход, п.9 книжного правила Ходовой (wdbc-6wzt): «Рукопашные атаки по
  // Шагоходу не могут через Избирательную атаку −20 попадать в Кормовую
  // броню с любой другой стороны» — заперто только для рукопашной; дально-
  // бойная (и рукопашная по НЕ-Шагоходу) правилом не ограничена.
  const targetIsWalkerVehicle = targetIsVehicle && isWalkerVehicle(attackCtx.targetActor);
  const rearCalledShotBlockedByWalker = isMelee && targetIsWalkerVehicle;
  const VEHICLE_REAR_CALLED_PENALTY = -20;
  // Разрешён только «с Лба/Борта» (формулировка тикета) — уже выцеленная
  // Корма не нуждается в Избирательной атаке САМА В СЕБЯ, а Шагоходу в
  // рукопашной книга запрещает обходной манёвр целиком (см. выше).
  function resolveVehicleSide(f) {
    if (!targetIsVehicle) return { side: "", penalty: 0, calledRear: false };
    const picked = f.vehicleSide || "side";
    const canCallRear = picked !== "rear" && !rearCalledShotBlockedByWalker;
    const calledRear = canCallRear && !!f.vehicleRearCalled;
    return {
      side: calledRear ? "rear" : picked,
      penalty: calledRear ? VEHICLE_REAR_CALLED_PENALTY : 0,
      calledRear
    };
  }
  const vehicleSideHtml = targetIsVehicle ? `
      <div class="av-row">
        <label>Сторона брони цели</label>
        <select id="atk-vehicle-side" class="av-input av-wide">
          ${Object.entries(ARMOUR_SIDES).map(([key, label]) =>
            `<option value="${key}" ${key === "side" ? "selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <div class="av-row" id="atk-vehicle-rear-row">
        <label class="attack-mod-check" ${rearCalledShotBlockedByWalker ? `title="Шагоход, п.9 Ходовой (стр. Книга Машин): рукопашная не может Избирательной атакой заходить в Корму с Лба/Борта"` : ""}>
          <input type="checkbox" id="atk-vehicle-rear-called" ${rearCalledShotBlockedByWalker ? "disabled" : ""}/>
          <span>Избирательная атака в Корму (${VEHICLE_REAR_CALLED_PENALTY}) — с Лба/Борта${rearCalledShotBlockedByWalker ? " — недоступно Шагоходу в рукопашной" : ""}</span>
        </label>
      </div>` : "";

  // Pistol Grip (wdbc-8vp1, стр. 166): Дальность ×0.5 действует ТОЛЬКО пока
  // выбран Хват, который дал сам мод (в отличие от безусловного modFx.rangeMult
  // выше) — считается один раз от стартового gripKey, как doubleGripActive.
  const gripRangeMult = installedMods
    .filter(m => modFxOf(m).grantsGrip && modFxOf(m).grantsGrip === gripKey)
    .reduce((mult, m) => mult * (Number(modFxOf(m).gripRangeMult) || 1), 1);
  // Метательное/Граната (стр. 40, wdbc-x1nz.2.58): «Rng равна S.b×3м» — не
  // паковое число, а живой расчёт от броска атакующего; Pistol Grip и
  // подобные моды дальности метательному не полагаются (gripRangeMult не
  // умножает эту ветку).
  // Бросок на Бегу (Талант Метания, techniqueOpts.freeShot === "runningThrow"): Rng уменьшается до S.b×2.
  // Балеарец (dbc-162): «добавляет ½A.b к S.b в расчёте дальности и урона».
  // Силовая Сбруя (стр. 230): Unnatural S (4) в силе рук — и в дальности броска.
  // Модуль Ярнсрума (профиль с anyChar): Rng S.b×2 — как у Броска на Бегу.
  const gripRange = sys.weaponClass === "thrown"
    ? thrownRange(sBonus + balearicSbBonus(actor) + armStrengthBonus(actor), techniqueOpts.freeShot === "runningThrow" || !!startProfile?.anyChar)
    // Дальность с модами (Длинный Ствол, Бласт Модуль −50%, Распыление «Rng 10 м») — как на листе
    // (rules/weapon-mod-mode.mjs::modRange); раньше сетка дистанций окна моды дальности не видела.
    : Math.round(modRange(sys.range, modFx) * gripRangeMult);
  // Дальность с заряженным боеприпасом (×множитель, +прибавка, замена) — по ней и сетка
  // подсказки, и автоотметка полосы, и «вне дальности»: раньше сетка шла с боеприпасом,
  // а галочка — без него (аудит 29).
  const bandRng = isMelee ? gripRange : effectiveAmmoRange(gripRange, ammoSys);

  let rangeInfoHtml = "";
  // У метательного в паке range: 0 — сетка дистанций всё равно нужна: Rng живой, S.b×3 (dbc-162).
  if (!isMelee && gripRange > 0) {
    const rng     = gripRange;
    // Снаряд техники с rangeOverride заменяет дальность орудия (rules/ammo-override.mjs).
    const rngOver = ammoOverrides(ammoSys).range;
    const rngMult = rngOver !== null ? 1 : (ammoSys?.rangeMultiplier ?? 1);
    const rngAdd  = rngOver !== null ? 0 : (ammoSys?.rangeMod ?? 0);
    const effRng  = bandRng;
    // У короткоствольного оружия (Rng ≤ 6) «короткая»/«боевая» вырождены упором
    // (см. rangeBandBoundaries) — их границы совпадают, строку не показываем,
    // иначе игрок увидит бессмысленное "Короткая: 3–3м".
    const zonesFor = eff => {
      const bounds = rangeBandBoundaries(eff);
      return [
        { cls: "atr-pb", label: "В упор",   mod: "+30", lo: 0.5,            hi: bounds.pointBlank },
        { cls: "atr-sh", label: "Короткая", mod: "+10", lo: bounds.pointBlank, hi: bounds.short },
        { cls: "atr-cb", label: "Боевая",   mod: "±0",  lo: bounds.short,      hi: bounds.combat },
        { cls: "atr-lg", label: "Дальняя",  mod: "−10", lo: bounds.combat,     hi: bounds.long },
        { cls: "atr-ex", label: "Экстрем.", mod: "−30", lo: bounds.long,       hi: bounds.extreme }
      ].filter(z => z.hi > z.lo)
        .map(z => `<span class="atr-zone ${z.cls}">${z.label}: ${z.lo}–${z.hi}м → <b>${z.mod}</b></span>`)
        .join("\n          ");
    };
    const zonesHtml = zonesFor(effRng);
    // Максимальный режим: +10 Rng (rules/maximal-mode.mjs) — второй вариант сетки, окно переключает видимость
    // вместе с галочкой (attack/dialog.mjs::syncMaximalRange).
    const maximalRngHtml = wantMaximal ? `
        <div class="atk-range-maximal" hidden>
          <div class="atk-range-title">⚡ Максимальный режим: Rng +${MAXIMAL_RNG_BONUS}м = ${effRng + MAXIMAL_RNG_BONUS}м</div>
          <div class="atk-range-grid">
            ${zonesFor(effRng + MAXIMAL_RNG_BONUS)}
          </div>
        </div>` : "";
    rangeInfoHtml = `
      <div class="atk-range-info">
        <div class="atk-range-normal">
          <div class="atk-range-title">
            📏 Дистанции (Rng = ${rng}м${rngMult !== 1 ? ` ×${rngMult}` : ""}${rngAdd !== 0 ? ` ${rngAdd >= 0 ? "+" : ""}${rngAdd}м` : ""} = ${effRng}м)
          </div>
          <div class="atk-range-grid">
            ${zonesHtml}
          </div>
        </div>${maximalRngHtml}
        <div class="atk-range-note" style="font-size:0.82em;opacity:0.8;">В ближнем бою — дистанция в упор, но модификатор ±0.</div>
      </div>`;
  }

  let ammoDialogHtml = "";
  if (!isMelee) {
    const magCur   = sys.magazineCur || 0;
    const magMax   = sys.magazineMax || 0;
    const magInf   = hasInfiniteMagazine(item);
    const magNone  = !magInf && !tracksMagazine({ system: sys });
    const magCls   = magInf || magNone ? ""
      : magCur === 0 ? "ammo-empty"
      : magCur <= Math.ceil(magMax * 0.25) ? "ammo-low" : "";
    const ammoMods = loadedAmmo ? _buildAmmoModString(ammoSys) : "";
    ammoDialogHtml = `
      <div class="atk-ammo-block">
        <span class="atk-ammo-label">${rollIcon("spark","#8fd0ff")}Боеприпасы:</span>
        <span class="atk-ammo-name">${loadedAmmo ? esc(loadedAmmo.name) : "стандартные"}</span>
        ${ammoMods ? `<span class="atk-ammo-mods">(${ammoMods})</span>` : ""}
        <span class="atk-ammo-mag ${magCls}">Магазин: <b>${magInf ? "∞" : magNone ? "—" : `${magCur}/${magMax}`}</b></span>
      </div>`;
  }


  // Ситуативные модификаторы вынесены в sheets/attack/mods.mjs (wdbc-uh56):
  // данные без вёрстки, шов замерен (12 внутрь, 4 наружу).
  const { bandKey, charSwapWhy, commonMods, specificMods } = situationalMods({
    actor,
    attackCtx,
    attackerToken,
    gripRange: bandRng,
    hasFatigue,
    hasLostEyes,
    isBlinded,
    isMelee,
    measured,
    targetHelpless,
    targetToken,
    weapon: item,
    wProps,
    wp,
    // Штыковая Атака (книга: «как выстрел в упор, +30, несмотря на связанность»): +30 даже в контакте Баз.
    pointBlankForced: techniqueOpts.freeShot === "bayonetCharge",
    weaponProfile: startProfile,
    // Закрепление снимает штрафы ЧУЖОЙ стороны правила Огринов (оружие велико
    // и не по руке); обратную сторону — Огрин с человеческим оружием — оно не
    // трогает, там мешает не упор, а сама рукоять.
    ogrynBracePenalty: ogrynFit.parts.some(p => p.label.startsWith("Огрины:")) ? ogrynFit.total : 0,
  });

  const makeMods = arr => arr.map(m => {
    const isAF      = m.autofail === true;
    const isAS      = m.autosuccess === true;
    // locked (wdbc-x1nz.2.89/.97): отмечено и не снимается — состояние
    // распознано системой (Ослеплён; «Цель лежит»/«Цель Оглушена» при
    // авто-бонусе). disabled-галочка всё равно видна селектору :checked
    // (sheets/attack/form.mjs), поэтому в сумму и автопровал она идёт.
    const isLocked  = m.locked === true;
    const isChecked = m.autoCheck === true || isLocked;
    // Погашенный правилом цели модификатор не прячем: игрок должен видеть,
    // ПОЧЕМУ бонуса нет, а не гадать, куда делся пункт списка.
    const dispVal   = m.immune ? "иммунитет"
                    : (isAF ? "провал" : (isAS ? "авто-успех, ×2" : (m.value >= 0 ? `+${m.value}` : `${m.value}`)));
    const note      = m.note ? ` [${m.note}]` : "";
    return `<label class="attack-mod-check${isChecked ? " atk-mod-auto" : ""}${m.immune ? " atk-mod-immune" : ""}"${isLocked ? ' title="Распознано автоматически — снять нельзя"' : ""}>
      <input type="checkbox" class="atk-mod-cb"
             ${m.id ? `id="${m.id}"` : ""}
             ${m.band ? `data-band="${m.band}"` : ""}
             ${m.runicArtillery ? 'data-runic-artillery="1"' : ""}
             ${(m.seeker || m.visionPenalty) ? `data-seeker="${m.seeker || "los"}"` : ""}
             data-value="${(isAF || isAS) ? 0 : m.value}"
             ${isAF    ? 'data-autofail="true"' : ""}
             ${isAS    ? 'data-autosuccess="true"' : ""}
             ${(m.immune || isLocked) ? "disabled" : ""}
             ${isChecked ? "checked" : ""}/>
      <span>${m.label} (${dispVal})${note}${isChecked ? " 😓" : ""}</span>
    </label>`;
  }).join("");

  const ammoBadge = (!isMelee && ammoAtkMod !== 0)
    ? `<span class="atk-ammo-badge">${rollIcon("spark","#8fd0ff")}Боеприпасы: ${ammoAtkMod >= 0 ? "+" : ""}${ammoAtkMod}</span>`
    : "";

  // ── Условные модификаторы боеприпаса (стр. 203) ──────────────────────────
  // «+10 против целей с душами», «+30 против псайкеров и демонов» и т.п.
  // Безусловно применять нельзя (зависит от цели), поэтому даём галочки —
  // и НЕ прячем в свёрнутый блок: их легко упустить, а они крупные.
  const ammoConds = (!isMelee && Array.isArray(ammoSys?.condMods)) ? ammoSys.condMods : [];
  const ammoCondHtml = ammoConds.length ? `
      <div class="av-ammo-cond">
        <div class="av-sec-lbl">${rollIcon("spark","#8fd0ff")}Боеприпас: ${esc(loadedAmmo?.name || "")}</div>
        ${ammoConds.map((c, i) => {
          const parts = [];
          if (c.atk) parts.push(`${c.atk > 0 ? "+" : ""}${c.atk}`);
          if (c.dmg) parts.push(`${c.dmg > 0 ? "+" : ""}${c.dmg} урона`);
          for (const k of (c.wp || [])) parts.push(WEAPON_PROPERTIES[k]?.label || k);
          const val = parts.length ? `<span class="avc-val">${parts.join(", ")}</span>` : "";
          const note = c.note ? `<span class="avc-note">${esc(c.note)}</span>` : "";
          // Пункты без числовых эффектов — просто памятка, без галочки.
          const isNote = !c.atk && !c.dmg && !(c.wp || []).length;
          return isNote
            ? `<div class="avc-row avc-row-note">${esc(c.label)} ${note}</div>`
            : `<label class="avc-row"><input type="checkbox" class="atk-ammo-cond"
                 data-idx="${i}" data-atk="${c.atk || 0}"/>
                 <span class="avc-lbl">${esc(c.label)}</span> ${val} ${note}</label>`;
        }).join("")}
      </div>` : "";
  const fatigueBadge = hasFatigue
    ? `<span class="atk-fatigue-badge">${rollIcon("warn","#ffb84d")}−10</span>`
    : "";
  // Бейдж препарата: показываем, если активные препараты меняют выбранную характеристику
  const drugCharMod  = actor.system.drugCharMods?.[charKey] ?? 0;
  const drugAtkBadge = drugCharMod !== 0
    ? `<span class="atk-drug-badge" title="Уже учтено в пороге">💊 ${drugCharMod > 0 ? "+" : ""}${drugCharMod}</span>`
    : "";

  // Свойства оружия — напоминание + чекбокс короткой дистанции + перезарядка
  const primitiveLost = unarmedLosesPrimitive(actor, item)
    || !!qualityEffects(item, ironGardenQuality(actor, item)).auto.losesPrimitive;
  const wpShown = visibleWeaponProps(wProps, { primitive: wp.primitive && !primitiveLost });
  const wpDialogList = wpShown.map(p => {
    // wdbc-cy4z: показываем «/Y» только когда у ЭТОГО предмета реально задан
    // rating2 (p.rating2), а не когда свойство лишь СПОСОБНО его нести
    // (p.def.rating2) — Toxic/Haywire теперь тоже умеют rating2 (нестандартный
    // книжный урон), но у подавляющего большинства предметов он не задан, и
    // «Токсичное (1/0)» вместо «Токсичное (1)» было бы шумом для каждого из них.
    const r = p.def.rating ? ` (${p.rating ?? 0}${p.rating2 ? "/" + p.rating2 : ""})` : "";
    const tip = esc(p.def.desc);
    return `<span class="atk-wprop-badge" title="${tip}">${p.def.label}${r}</span>`;
  }).join("");
  // Штраф Легиона уже сидит в пороге — здесь показываем, из чего он сложился.
  const legionHtml = legionFit.parts.length ? `
    <div class="atk-dlg-modifiers atk-legion-note">
      <div class="atk-mods-title">${rollIcon("gear","#ffb84d")}Легион: ${legionFit.total} к тесту</div>
      <div class="atk-wprops-list">${legionFit.parts
        .map(p => `<span class="atk-wprop-badge">${esc(p.label)} (${p.value})</span>`).join("")}</div>
    </div>` : "";
  // Штраф Огринов — тот же приём и та же вёрстка, что у Легиона выше.
  const ogrynHtml = ogrynFit.parts.length ? `
    <div class="atk-dlg-modifiers atk-legion-note">
      <div class="atk-mods-title">${rollIcon("gear","#ffb84d")}Огрины: ${ogrynFit.total} к тесту</div>
      <div class="atk-wprops-list">${ogrynFit.parts
        .map(p => `<span class="atk-wprop-badge">${esc(p.label)} (${p.value})</span>`).join("")}</div>
    </div>` : "";
  // Штраф Арсенала (Weapon Training) — тот же приём, что у Легиона выше.
  const weaponTrainingHtml = weaponTraining.parts.length ? `
    <div class="atk-dlg-modifiers atk-legion-note">
      <div class="atk-mods-title">${rollIcon("gear","#ffb84d")}Арсенал: ${weaponTraining.total} к тесту</div>
      <div class="atk-wprops-list">${weaponTraining.parts
        .map(p => `<span class="atk-wprop-badge">${esc(p.label)} (${p.value})</span>`).join("")}</div>
    </div>` : "";
  const wpDialogHtml = (wpShown.length ? `
    <div class="atk-dlg-modifiers">
      <div class="atk-mods-title">${rollIcon("gear","#8fd0ff")}Свойства оружия</div>
      <div class="atk-wprops-list">${wpDialogList}</div>
    </div>` : "") + legionHtml + ogrynHtml + weaponTrainingHtml;
  // Тактическая карта (wdbc-8k0i): «Короткая дистанция» по половине Дальности
  // (устоявшееся правило Мельты/Рассеивания в WH40k-семействе систем) — авто-
  // галочка, но её всё ещё можно снять руками, если ситуация особая.
  const autoShortRange = !!(measured && !isMelee && gripRange > 0
    && measured.edgeM <= bandRng / 2);
  const shortRangeHtml = wantShortBox ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-shortrange" class="atk-mod-cb" data-value="${wp.scatter ? 10 : 0}" ${autoShortRange ? "checked" : ""}/>
      <span>${rollIcon("target","#4dffa6")}Короткая дистанция / в упор${wp.meltaShort ? " — Мельта ×2 Проб." : ""}${wp.scatter ? " — Разброс +10; в упор +1d10, Избегание −20" : ""}</span>
    </label>` : "";
  // Полосы дальности: у оружия свой список бонусов по дистанции (стр. 193-197).
  // Числовых порогов (min/max, м) у контента пока почти нигде нет — где их
  // авторы проставят, выбор подставится сам; иначе остаётся текстовая подсказка
  // с измеренной дистанцией ниже, а полосу игрок выбирает по описанию сам.
  const bands = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
  const autoBandIdx = measured
    ? bands.findIndex(b => b.min != null && b.max != null && measured.edgeM >= b.min && measured.edgeM <= b.max)
    : -1;
  const bandHtml = bands.length ? `
    <label class="attack-mod-check attack-mod-select">
      <span>${rollIcon("target", "#8fd0ff")}Дистанция</span>
      <select id="atk-band">
        <option value="-1" ${autoBandIdx < 0 ? "selected" : ""}>Обычная — без бонусов</option>
        ${bands.map((b, i) => {
          const bits = [];
          if (b.dice) bits.push(`+${b.dice}d10 урона`);
          if (b.dmg)  bits.push(`+${b.dmg} урона`);
          if (b.pen)  bits.push(`+${b.pen} Проб.`);
          return `<option value="${i}" ${autoBandIdx === i ? "selected" : ""}>${b.label}${bits.length ? " — " + bits.join(", ") : ""}</option>`;
        }).join("")}
      </select>
    </label>` : "";
  const distanceHintHtml = measured ? `
    <div class="atk-distance-hint">${rollIcon("target","#8fd0ff")}Измеренная дистанция: ${measured.edgeM} м${gripRange ? ` (Дальность оружия: ${gripRange} м${gripRangeMult !== 1 ? ` — ×${gripRangeMult} на этом Хвате, база ${sys.range} м` : ""})` : ""}</div>${bandKey === "out" ? `
    <div class="atk-recharge-warn" id="atk-out-of-range">${rollIcon("warn","#ff6b6b")}Цель вне дальности: ${measured.edgeM} м при максимуме ${bandRng * 3} м (3×Rng)</div>` : ""}` : "";
  // Выключенное оружие (стр. 209-211): цепное/шоковое/силовое можно погасить
  // свободным действием, и полем Haywire — принудительно.
  const OFF_HINT = { chain: "−2 урона, −1 Проб., без Рвущего",
                     shock: "как примитивное, −2 урона",
                     power: sys.offProfile?.name ? `как «${sys.offProfile.name}»` : "как примитивное" };
  const canOff  = ["chain", "shock", "power"].includes(sys.weaponType);
  // В поле Дискорданта электрическое рукопашное выключено принудительно —
  // галочка стоит и не снимается (combat/attack.mjs держит то же самое).
  const fieldOff = fieldDisablesWeapon(actor, item);
  const offHtml = (isMelee && (canOff || fieldOff)) ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-weaponoff" ${fieldOff ? "checked disabled title=\"Поле Дискорданта\"" : ""}/>
      <span>${rollIcon("bolt", "#ff9d4d")}Оружие выключено / подавлено ЭМИ — ${OFF_HINT[sys.weaponType] || "как примитивное"}${fieldOff ? " (поле Дискорданта)" : ""}</span>
    </label>` : "";
  const maximalHtml = wantMaximal ? `
    <label class="attack-mod-check">
      <input type="checkbox" id="atk-maximal"/>
      <span>${rollIcon("bolt","#ffb84d")}Максимальный режим (+10 Rng, +1d10 урона, +2 Проб., +2 к радиусу Взрыва, если он есть, ×2 расход, Перезарядка)</span>
    </label>${masteryBlastChoice ? `
    <label class="attack-mod-check" title="Мастерство Плазмы: в Максимальном режиме можно дать оружию ещё +2 к радиусу Взрыва; если Взрыва у оружия нет — оружие получает Взрыв (2), без надбавок Максимального режима и Таланта.">
      <input type="checkbox" id="atk-plasma-blast"/>
      <span>${rollIcon("bolt","#ffb84d")}Мастерство Плазмы: ${(Number(wp.blastRating) || 0) > 0 ? "+2 к радиусу Взрыва" : "Взрыв (2)"} (только в Максимальном режиме)</span>
    </label>` : ""}` : "";
  // Спаренное (05-01): удвоить расход ради двух бросков — выбор стрелка, по умолчанию да.
  const twinVolleyHtml = (!isMelee && wp.extraHits === "twinLinked") ? `
    <label class="attack-mod-check" title="Книга: Спаренное может удвоить расход боеприпасов, чтобы сделать 2 броска атаки и выбрать один; если обе успешны — +1 попадание.">
      <input type="checkbox" id="atk-twin-volley" checked/>
      <span>${rollIcon("bolt","#ffb84d")}Спаренный залп (×2 расход, 2 броска, лучший; +1 попадание, если оба успешны)</span>
    </label>` : "";
  const rechargeWarnHtml = (!isMelee && sys.needsRecharge)
    ? `<div class="atk-recharge-warn">${rollIcon("bolt","#6fe6ff")}Оружие на подзарядке — стрельба раз в 2 хода.</div>`
    : "";

  // Режим атаки и прицеливание — компактными пилюлями (радио под ними).
  // Бесплатный выстрел Таланта (combat/free-shot.mjs): только Одиночный выстрел.
  // Прикрывающий Огонь — наоборот, только Короткая/Длинная очередь (combat/covering-fire.mjs).
  if (techniqueOpts.freeShot) {
    const keep = freeShotRofModes(techniqueOpts.freeShot);
    for (let i = rofModes.length - 1; i >= 0; i--) if (!keep.includes(rofModes[i].value)) rofModes.splice(i, 1);
  }
  const rofPills = rofModes.map((mm, i) =>
    `<label class="av-pill"><input type="radio" name="atk-rof" value="${mm.value}" data-bonus="${mm.bonus}" ${i === 0 ? "checked" : ""}/><span>${mm.label}</span></label>`
  ).join("");
  // Широкая Очередь (стр. 35, wdbc-x1nz.2.53): «Короткой или Длинной Очередью
  // ...уменьшая RoF на 2 и накладывая −20 на Уклонение» — гейт мягкий (по
  // наличию ХОТЯ БЫ ОДНОЙ Очереди с базовым RoF ≥3, а не по текущей пилюле):
  // настоящая проверка «а её ли выбрали и хватает ли ей 3 RoF» — в
  // attack.mjs::_executeAttackRoll, там же, где читается rofMode.
  const wideBurstAvailable = !isMelee && ((sys.rof_semi || 0) >= 3 || (sys.rof_full || 0) >= 3);
  const wideBurstHtml = wideBurstAvailable ? `
    <label class="attack-mod-check" title="Стр. 35: у выбранной Очереди (Короткой/Длинной, базовый RoF ≥3) RoF −2, расход патронов — по полному RoF, Уклонению цели от этой атаки −20.">
      <input type="checkbox" id="atk-wide-burst" data-rof-semi="${Number(sys.rof_semi) || 0}" data-rof-full="${Number(sys.rof_full) || 0}"/> Широкая Очередь (RoF−2, Уклонение цели −20)
    </label>
    <div class="atk-wide-burst-text" id="atk-wide-burst-note" hidden></div>` : "";
  // Двойной Выстрел (Талант Стрелка, rules/gunner-talents.mjs): галочка рядом с
  // Широкой Очередью — тот же блок «Режим атаки», отдельной проводки в разметку нет.
  // По Этим Координатам (Талант Стрелка): галочка запирает Избирательную атаку и обнуляет Прицеливание.
  const onThisMarkHtml = onThisMarkAvailable(actor, { isMelee }) ? `
    <label class="attack-mod-check" title="По Этим Координатам: цель засечена только координатами (ауспекс, Mind Radiance) или по изображению союзника — стреляете без штрафов за невидимость, но выстрел не Избирательный и без бонуса Прицеливания.">
      <input type="checkbox" id="atk-on-this-mark"/> По Этим Координатам (цель не видна; без прицела и Прицеливания)
    </label>` : "";
  const doubleTapHtml = doubleTapAvailable(actor, { isMelee, sys }) ? `
    <label class="attack-mod-check" title="Двойной Выстрел: у не-Избирательной Короткой/Длинной очереди 1-е попадание идёт в торс, 2-е — в голову, остальные — промахи. Порядок задан до Избеганий.">
      <input type="checkbox" id="atk-double-tap"/> Двойной Выстрел (торс, потом голова; остальные — промахи; без прицела)
    </label>` : "";
  // Тесное помещение (стр. 36, wdbc-x1nz.2.63): комната ≤4×радиус взрыва —
  // решает ГМ на глаз (система не знает геометрии стен), тем же приёмом, что
  // «Заведомо безопасно» у Подавления. Показывается только Взрывному —
  // остальным оружиям книжный бонус не полагается.
  const confinedSpaceHtml = wp.blastRating > 0 ? `
    <label class="attack-mod-check" title="Стр. 36: комната не больше 4×радиус взрыва. X Dmg — +1d10 урона и радиус ×1.5 (окр. вверх); E Dmg — Рвущее; Оглушающее — рейтинг +1. Решает ГМ на глаз, геометрия стен системой не считается.">
      <input type="checkbox" id="atk-confined-space"/> Тесное помещение (≤4×радиус взрыва)
    </label>` : "";
  // Молот/Топор по лежащей или прижатой к стене цели (core.json, «Типы
  // Рукопашного Оружия»): «+1d10 Dmg и получает свойство Concussive(–1)/
  // Felling(2), или +1 к рейтингу, если оно уже имело это свойство».
  // «Лежащая» — статус Повержен цели, читается автоматически (см. proneMod
  // выше); «прижата к стене» система не отслеживает (нет геометрии стен, тот
  // же принцип, что у Тесного помещения выше) — решает ГМ галочкой.
  const meleeTypeBonusWeapon = isMelee && (sys.meleeCategory === "Молот" || sys.meleeCategory === "Топор");
  const targetAgainstWallHtml = meleeTypeBonusWeapon ? `
    <label class="attack-mod-check" title="Типы Рукопашного Оружия: по лежащей или прижатой к стене цели Молот/Топор наносят +1d10 Dmg и получают Concussive/Felling (или +1 к рейтингу, если уже было). «Лежащая» цель определяется автоматически (Повержен); эта галочка — только для «прижата к стене», решает ГМ на глаз.">
      <input type="checkbox" id="atk-target-against-wall"/> Цель прижата к стене (+1d10, ${sys.meleeCategory === "Молот" ? "Concussive" : "Felling"} +1)
    </label>` : "";
  // Упор Копья/Глефы (core.json, «Типы Рукопашного Оружия»): пеший персонаж
  // в стойке Частокол бьёт Свободной Атакой того, кто совершает по нему
  // Натиск, до его удара: +1d10 Dmg и T.b цели вместо своего S.b, если выше.
  // Сам момент Натиска система не ловит — Свободную Атаку игрок открывает сам,
  // а галочка считает урон.
  const braceAvailable = isMelee && (sys.meleeCategory === "Копьё" || sys.meleeCategory === "Глефа")
    && (actor.system.meleeStance === "rapidstrike") && !actor.system?.mount?.uuid;
  const braceHtml = braceAvailable ? `
    <label class="attack-mod-check" title="Стойка Частокол: Свободная Атака по цели, которая совершает Натиск на персонажа, до её удара. +1d10 Dmg, урон от T.b цели вместо своего S.b, если он выше.">
      <input type="checkbox" id="atk-brace-charge"/> Упор против Натиска (+1d10, T.b цели)
    </label>` : "";
  // Рапира (core.json, «Типы Рукопашного Оружия»): «при проведении Выпада
  // может проигнорировать +1 к Rng, чтобы уменьшить штраф на Избирательные
  // атаки на 10» — категория-гейт (не по текущему выбранному Приёму: тот
  // меняется живьём в этом же окне, а остальные категорийные галочки этой
  // сессии тоже не следят за живым Приёмом, см. targetAgainstWallHtml выше).
  // Эффект — своя строка в thresholdParts ниже, гейтится f.aimVal (есть ли
  // вообще штраф, который уменьшать) и живым выбором Приёма f.maneuverKey.
  // Побочный эффект на саму Длину (+1 Rng Выпада, весовое сравнение с
  // оружием цели) этой галочкой не тронут — отдельный, более глубокий пробел.
  const rapierIgnoreRngAvailable = isMelee && sys.meleeCategory === "Меч" && sys.meleeSubtype === "Рапира";
  const rapierIgnoreRngHtml = rapierIgnoreRngAvailable ? `
    <label class="attack-mod-check" title="Рапира, приём Выпад: игнорирует +1 к Rng этого приёма, вместо этого штраф Избирательной атаки этим Выпадом снижается на 10.">
      <input type="checkbox" id="atk-rapier-ignore-rng"/> Рапира: игнорировать +1 Rng Выпада (−10 к штрафу Избирательной атаки)
    </label>` : "";
  // Обход щита цели (стр. 240, пачка Г п.13, макет одобрен Сергеем 30.11):
  // «изнутри купола» — рукопашная Rng 0 или выстрел в рукопашной; «Выпад сквозь
  // Сквозной щит» — приём Выпад. −20 к попаданию считается ниже в thresholdParts,
  // +20 к Избеганию и пропуск щита — Код по ключу shieldBypass (rules/attack-shield-ui.mjs).
  // Функция: дальность рукопашной (meleeAttackerRange) считается ниже по файлу.
  const shieldBypassHtml = () => { const bypassOpts = shieldBypassOptions({ targetActor: attackCtx.targetActor, isMelee, meleeRange: meleeAttackerRange });
  return (bypassOpts.dome ? `
    <label class="attack-mod-check" title="Стр. 240: рукопашная атака с Rng 0 или выстрел в рукопашной. Атакующий знает о щите.">
      <input type="checkbox" id="atk-bypass-dome"/> 🛡 Изнутри купола: −20 к попаданию, цель +20 к Избеганию, щит не срабатывает
    </label>` : "") + (bypassOpts.penetrating ? `
    <label class="attack-mod-check" title="Стр. 240: только приём Выпад. Атакующий знает о щите.">
      <input type="checkbox" id="atk-bypass-pen"/> 🛡 Выпад сквозь Сквозной щит: −20, цель +20 к Избеганию, щит не срабатывает
    </label>` : ""); };
  // Сабля (core.json, «Типы Рукопашного Оружия»): «при совершении Верховой
  // Атаки может проигнорировать бонус +20, чтобы совершить две атаки вместо
  // одной, но по разным целям на пути». Геометрии «пути Натиска» и второго
  // НЕЗАВИСИМОГО броска попадания в системе нет (честный предел — тот же,
  // что у «Вторичных целей Очереди», attack.mjs::burstSecondaryTargets:
  // только подсказка, реальное распределение/вторая атака — за столом).
  // Здесь — галочка отменяет сам +20 (своя строка в thresholdParts, гейт по
  // живому f.baseKey==="mounted"), карточка отдельно напоминает про вторую
  // атаку (см. attack.mjs::sabreSecondAttackNote).
  //
  // wdbc-f6j9y: галочка первой атаки взводит вторую (combat/sabre-second-
  // attack.mjs) — кнопка на карточке открывает это же окно с
  // techniqueOpts.sabreSecondAttack: галочка там стоит намертво (без +20),
  // База зафиксирована «Верховая Атака», ОД и Лимит Атак не тратятся.
  // Пока вторая атака взведена, первую повторно не предлагаем.
  const sabreSecondMode = !!techniqueOpts.sabreSecondAttack;
  // Вторая атака ГУСАРА Саблей сохраняет +20 — галочку «без +20» ей не показываем.
  const hussarPending = !!actor.getFlag?.(SABRE_NS, SABRE_PENDING_FLAG)?.hussar;
  const sabreSecondAttackAvailable = isMounted && isSabre(sys) && !(sabreSecondMode && hussarPending)
    && (sabreSecondMode || !actor.getFlag?.(SABRE_NS, SABRE_PENDING_FLAG));
  const sabreSecondAttackHtml = !sabreSecondAttackAvailable ? ""
    : sabreSecondMode ? `
    <label class="attack-mod-check" title="Вторая атака Сабли после Верховой Атаки: без ОД и вне Лимита Атак, бонус +20 не действует, цель — другая.">
      <input type="checkbox" id="atk-sabre-second-attack" checked disabled/> Сабля: вторая атака (без ОД, без +20)
    </label>`
    : `
    <label class="attack-mod-check" title="Сабля, Верховая Атака: отказаться от +20 этой Базы — взамен до конца Хода доступна вторая атака этой Саблей по другой цели, без ОД (кнопка на карточке атаки).">
      <input type="checkbox" id="atk-sabre-second-attack"/> Сабля: вторая атака вместо +20 Верховой Атаки
    </label>`;
  // Кромсающее/fearsome 10-10, Оружие Наследия (wdbc-1rno.35, стр. 427),
  // второе предложение: «...может потратить Очко Бесчестия, чтобы бросить
  // ВМЕСТО ЭТОГО 1d10−2(мин.1)» вместо обычного 1d5+1 на Экстремальном Уроне.
  // Видна только при наличии Мутации и ≥1 Очка Бесчестия — трата случается
  // в attack.mjs, ОДНА на всю атаку, не за каждое попадание Очереди.
  const legacyCleavingHtml = (takenMutationNames(item).has("Кромсающее") && actorInfamyValue(actor) >= 1) ? `
    <label class="attack-mod-check" title="Кромсающее: при Экстремальном Уроне бросить 1d10−2(мин.1) вместо обычного 1d5+1, потратив 1 Очко Бесчестия.">
      <input type="checkbox" id="atk-legacy-cleaving"/> Кромсающее: 1d10−2(мин.1) вместо 1d5+1 (−1 Очко Бесчестия)
    </label>` : "";
  // ── Стойка/База/Приём/Хват/Профиль — теперь выбираются прямо в диалоге ───
  // Под пилюлями каждой группы — своя заметка с полным текстом эффекта
  // текущего выбора (id для updateTotal ниже), тем же приёмом, что раньше
  // был только у Хвата/Профиля (общий atk-gripnote).
  // Тактическая карта (wdbc-8k0i): вид контакта — чисто информационно (нет
  // автоматических триггеров «Свободной Атаки», это ручная Реакция, стр. 12),
  // подсказывает игроку/ГМ, легален ли рукопашный Приём вообще.
  // Длина Оружия, правило 3 (wdbc-x1nz.2.67.1, стр. 39): Rng 8/9 создаёт
  // Базовый контакт «через клетку» — meleeAttackerRange здесь на основной
  // Хват + Приём «Стандартная» (не пересчитывается живьём при смене пилюль
  // в этом же окне), та же оговорка неточности, что у автогалочек правил 1/4
  // (sheets/attack/mods.mjs) — подсказка, не гарантированное число после
  // смены Приёма/Хвата.
  const meleeAttackerRange = isMelee
    ? meleeEffectiveRange(sys.range, parseGrips(sys.grips)[0] ?? null, "standard", false,
        Math.max(0, sizeOf(actor)))
    : 0;
  const reachCells = isMelee ? extendedReachCells(meleeAttackerRange) : 0;
  const contactDisplay = (isMelee && measured)
    ? meleeContactDisplay(measured.contact, measured.edgeM, meleeAttackerRange) : null;
  const CONTACT_BADGE = {
    deep: `<span class="atk-training-warn" title="Базы налагаются — как при переносе раненого">🔶 Глубокий контакт</span>`,
    base: `<span class="atk-training-warn" title="Грани Баз соприкасаются">⚔ Базовый контакт</span>`,
    reach: `<span class="atk-training-warn" title="Rng ${meleeAttackerRange}: Базовый контакт через ${reachCells === 2 ? "две клетки" : "клетку"} (Длина Оружия, стр. 39)">🗡 Контакт через оружие (${reachCells} кл.)</span>`,
    none: `<span class="atk-training-warn" title="Базы не касаются — рукопашная может быть недоступна">⚠ Нет контакта</span>`
  };
  const contactBadgeHtml = contactDisplay ? CONTACT_BADGE[contactDisplay] : "";
  const maneuverBlockHtml = isMelee ? `
    <div class="av-section">
      ${contactBadgeHtml}
      <div class="av-sec-lbl">Приём</div>
      <div class="av-pills" id="atk-maneuver-pills">${pillsHtml("atk-maneuver", computeManeuverOptions(dyn0.baseKey, dyn0.pIdx, dyn0.gKey), dyn0.maneuverKey)}</div>
      <div class="av-opt-note" id="atk-maneuver-note">${dyn0.mDef.note}</div>
    </div>` : "";
  const stanceBlockHtml = isMelee ? `
    <div class="av-section">
      <div class="av-sec-lbl">Стойка</div>
      <div class="av-pills" id="atk-stance-pills">${pillsHtml("atk-stance", computeStanceOptions(dyn0.pIdx), dyn0.stanceKey)}</div>
      <div class="av-opt-note" id="atk-stance-note">${dyn0.stDef.note}</div>
    </div>` : "";
  // Пилюли Базы зависят от Стойки (Частокол запрещает Натиск) — контейнер с
  // id, чтобы updateTotal мог перерисовать их при смене Стойки, не открывая
  // окно заново (см. render ниже).
  const baseBlockHtml = isMelee ? `
    <div class="av-section">
      <div class="av-sec-lbl">База</div>
      <div class="av-pills" id="atk-base-pills">${pillsHtml("atk-base", computeBaseOptions(dyn0.stanceKey, dyn0.gKey), dyn0.baseKey)}</div>
      <div class="av-opt-note" id="atk-base-note">${dyn0.bDef.note}</div>
    </div>` : "";
  const gripBlockHtml = (gripList.length > 1) ? `
    <div class="av-section">
      <div class="av-sec-lbl">Хват</div>
      <div class="av-pills" id="atk-grip-pills">${pillsHtml("atk-grip", computeGripOptions(dyn0.pIdx), dyn0.gKey)}</div>
    </div>` : "";
  // Длина Оружия, правило 5 (стр. 39, wdbc-x1nz.2.67.2): у оружия с
  // диапазоном Rng (rangeMin>0, из книги — Гладий 1-3, Меч 2-4 и т.п.)
  // персонаж выбирает длину атаки на каждую атаку; у обычного оружия
  // (rangeMin=0 — большинство, пока не размечено content-проходом) пилюли
  // не показываются вовсе, effRange считается как раньше по range.
  const lengthBlockHtml = hasVariableLength ? `
    <div class="av-section" title="Стр. 39: у оружия с диапазоном Rng длина атаки выбирается заново каждый раз">
      <div class="av-sec-lbl">Длина</div>
      <div class="av-pills" id="atk-length-pills">${pillsHtml("atk-length", computeLengthOptions(), String(dyn0.length))}</div>
    </div>` : "";
  // "Основной" тоже вариант выбора — поэтому порог "больше одного" по общему
  // числу опций (главный + доп. профили), а не только по числу доп. профилей.
  const profileBlockHtml = profileOptions.length > 1 ? `
    <div class="av-section">
      <div class="av-sec-lbl">Профиль</div>
      <div class="av-pills">${pillsHtml("atk-profile", profileOptions, dyn0.pIdx, "idx")}</div>
    </div>` : "";
  const techSectionsHtml = `${maneuverBlockHtml}${stanceBlockHtml}${baseBlockHtml}${gripBlockHtml}${lengthBlockHtml}${profileBlockHtml}`;

  // ── Обе руки одним действием (wdbc-3jlm, Талант «Два Оружия») ───────────
  // Строка появляется только у того, кто это умеет И у кого есть что взять во
  // вторую руку: пустой выпадающий список хуже отсутствующего.
  const dualCandidates = canDualWield(actor) ? offHandCandidates(actor, item) : [];

  // Режим огня второй руки (wdbc-pb60, «Огонь из Всех Орудий»): раньше вторая
  // рука ВСЕГДА стреляла Одиночным — это жёстко стояло в коде (module/sheets/
  // attack/dialog.mjs), и условие книги «обе руки бьют очередью» не могло
  // выполниться в принципе. Вариант (а) — молча повторять режим первой руки —
  // отвергнут: он задним числом менял бы расход патронов и число попаданий у
  // всех, кто уже играет парой пистолетов Одиночными выстрелами. Вместо этого
  // — свой, независимый выпадающий список, по умолчанию «Одиночный» (то же
  // поведение, что и раньше, просто теперь явное и переключаемое).
  // Список опций — по данным САМОГО оружия во второй руке (rof_semi/rof_full),
  // тем же способом, каким выше считаются rofModes первой руки, но без бонусов
  // (та часть штрафов на вторую руку по-прежнему не переносится — см. sheets/
  // attack/dialog.mjs). Рукопашное оружие своего режима не выбирает вовсе —
  // execution всегда бьёт им как рукопашным.
  const offRofOptionsFor = w => {
    if (!w || w.system?.weaponClass === "melee") return [];
    // Наследие Ярости (wdbc-1rno.35): вторая рука — то же оружие может нести
    // Историю не хуже первой.
    const s = legacyWrathEffectiveRof(w.system || {}, w);
    // «Одиночный» — только если у оружия он есть: теперь он даёт +10 к порогу второй руки (task-f67c),
    // и оружию без одиночного режима (rof_single 0) этот бонус не положен. Пустой список — запасной «Одиночный».
    const opts = [];
    if ((Number(s.rof_single) || 0) > 0) opts.push({ value: "single", label: "Одиночный" });
    if ((Number(s.rof_semi) || 0) > 0) opts.push({ value: "semi", label: `Короткая очередь (${s.rof_semi})` });
    if ((Number(s.rof_full) || 0) > 0) opts.push({ value: "full", label: `Длинная очередь (${s.rof_full})` });
    return opts.length ? opts : [{ value: "single", label: "Одиночный" }];
  };
  const dualWieldHtml = dualCandidates.length ? `
    <div class="av-row" title="Атаки с обеих рук — ОДНА атака, занимающая наибольшее действие из двух (стр. 62). Обе получают −20; Таланты ветки «Два оружия» этот штраф уменьшают.">
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-dual-wield"/> Обе руки
      </label>
      <select id="atk-off-hand" class="av-input">
        ${dualCandidates.map(it => `<option value="${esc(it.id)}" data-rof='${esc(JSON.stringify(offRofOptionsFor(it)))}'>${esc(it.name)}</option>`).join("")}
      </select>
    </div>
    <div class="av-row" id="atk-off-rof-row" title="Режим огня второй руки — по умолчанию Одиночный, первую руку не копирует (Огонь из Всех Орудий, стр. 62, wdbc-pb60).">
      <span class="av-sec-lbl">Режим огня (2-я рука)</span>
      <select id="atk-off-rof" class="av-input">
        ${offRofOptionsFor(dualCandidates[0]).map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}
      </select>
    </div>
    ${currentAiming !== "none" ? `
    <div class="av-row" id="atk-aim-hand-row" title="Стр. 12, wdbc-x1nz.2.41: несколько атак одним действием — бонус Прицеливания получает только ОДНА из них, по выбору игрока.">
      <span class="av-sec-lbl">Прицеливание — какой руке</span>
      <label class="attack-mod-check"><input type="radio" name="atk-aim-hand" value="main" checked/> Основной</label>
      <label class="attack-mod-check"><input type="radio" name="atk-aim-hand" value="off"/> Второй</label>
      ${hasPsalmOfGuidance(actor) && isCognisWeapon(item) ? `<label class="attack-mod-check" title="Псалом Наставления: прицеливания можно совершать посреди атаки с нескольких рук — вторая рука (тоже Cognis) получает то же Прицеливание за ${currentAiming === "full" ? 2 : 1} Когниц. при броске."><input type="radio" name="atk-aim-hand" value="both"/> Обеим (Псалом, ${currentAiming === "full" ? 2 : 1} Когн.)</label>` : ""}
    </div>` : ""}
    <div class="av-opt-note" id="atk-dual-note"></div>` : "";

  // Настройка Мощности (rules/power-setting.mjs): переключатель режима Усиление/Перегрузка. Режим лежит флагом
  // оружия, числа читает getModEffects при открытии окна — поэтому смена режима переоткрывает окно (как выбор прицела).
  // Паттерн Люций держит Перегрузку постоянно — переключателя нет (rules/power-setting.mjs).
  const hasPowerSettingNow = !isMelee && hasPowerSetting(item, installedMods) && !installedMods.some(m => m.system?.effects?.luciusTuning);
  const powerModeNow = powerModeOf(item);
  const powerModeHtml = hasPowerSettingNow ? `
    <div class="av-row" title="Настройка Мощности: режим переключается свободным действием. Усиление — Dmg+1, Pen+1, Надёжность−1, Surge (2); Перегрузка — Dmg+2, Pen+2, Надёжность−2, Surge (4).">
      <label>Настройка Мощности</label>
      <select id="atk-power-mode" class="av-input av-wide">${Object.values(POWER_MODES).map(m =>
        `<option value="${m.key}" ${m.key === powerModeNow ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select>
    </div>` : "";
  // Выпуск Батареи (Талант Оружейника, rules/batpack-dump.mjs): длинная очередь RoF 10, +1d10 Dmg, Storm(2),
  // −30 вне упора и рукопашной, после атаки оружие сломано.
  const batpackOn = batpackAvailable(actor, { item, isMelee, activeMods: installedMods });
  const batpackHtml = batpackOn ? `
    <label class="attack-mod-check" title="Выпуск Батареи: длинная очередь RoF 10, +1d10 Dmg, Storm (2); −30 на всех дистанциях, кроме в упор и в рукопашной; расход зарядов не меньше 20 (умножается Surge, Twin-Linked, Maximal); после атаки оружие ломается — починка занимает смену работы.">
      <input type="checkbox" id="atk-batpack"/> Выпуск Батареи (RoF 10, +1d10, Storm 2, −30 вне упора; оружие сломается)
    </label>` : "";
  // Полный Огонь (Талант Стрелка, rules/full-fire.mjs): два ствола одним нажатием. ОД платит основной выстрел,
  // Реакция — второй; оба −10. Не сочетается с «Обе руки» и с бесплатными выстрелами Талантов.
  const fullFireOpts = (techniqueOpts.freeShot || techniqueOpts.sabreSecondAttack)
    ? [] : fullFireOptions(actor, item, { startProfile, isMelee });
  const fullFireHtml = fullFireOpts.length ? `
    <div class="av-row" title="Полный Огонь: потратив Реакцию, стреляете сразу из двух стволов (винтовка и комби-подствольник; ладонь и запястье; тяжёлое и встроенное Тандемом). ОД идёт за основной выстрел, Реакция — за второй, оба выстрела −10.">
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-full-fire"/> Полный Огонь (Реакция, оба −10)
      </label>
      <select id="atk-full-fire-with" class="av-input">
        ${fullFireOpts.map(o => `<option value="${esc(o.value)}" data-rof='${esc(JSON.stringify(o.rof))}'>${esc(o.label)}</option>`).join("")}
      </select>
    </div>
    <div class="av-row" id="atk-full-fire-rof-row" title="Режим огня второго ствола — по его собственной скорострельности.">
      <span class="av-sec-lbl">Режим огня (2-й ствол)</span>
      <select id="atk-full-fire-rof" class="av-input">
        ${fullFireOpts[0].rof.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}
      </select>
    </div>` : "";

  // Мехадендриты в бою (rules/mechadendrites.mjs, Разобрать 2qtgp): сосредоточиться на дендритах
  // (Multiple Arms по их числу, весь Ход только они) или ударить одним за Реакцию сверх обычных атак.
  const dendriteModes = (techniqueOpts.freeShot || techniqueOpts.sabreSecondAttack) ? [] : dendriteAttackModes(actor, item);
  const focusOn = dendriteFocusActive(actor);
  const dendriteHtml = dendriteModes.length ? `
    <div class="av-row" title="Мехадендриты в бою: 1) сосредоточение — персонаж считается имеющим Multiple Arms (X), X = число мехадендритов (${mechadendriteCount(actor)}), и в этот Ход атакует только ими; 2) атака одним мехадендритом за Реакцию сверх обычных атак — не тратит ОД и Лимит Атак, одним дендритом не чаще раза в Ход.">
      <label>Мехадендрит</label>
      <select id="atk-dendrite-mode" class="av-input av-wide">
        <option value="" ${focusOn ? "" : "selected"}>обычная атака</option>
        <option value="focus" ${focusOn ? "selected" : ""}>сосредоточение (Multiple Arms ${mechadendriteCount(actor)})${focusOn ? " — уже в этот Ход" : ""}</option>
        <option value="reaction">за Реакцию, сверх обычных атак</option>
      </select>
    </div>` : "";

  // Не <form>: содержимое DialogV2 уже лежит внутри его собственной формы, а
  // вложенная форма недопустима — браузер её выбросит вместе с оформлением.
  // Сборка разметки вынесена в sheets/attack/markup.mjs (wdbc-uh56): второй
  // односторонний шов — значения только входят, наружу идёт одна строка.
  const content = buildAttackContent({
    actor,
    dualWieldHtml: dualWieldHtml + fullFireHtml + dendriteHtml,
    aimHtml,
    aimLocked,
    aimingBadgeHtml,
    sightHtml: sightHtml + powerModeHtml,
    ammoCondHtml,
    ammoDialogHtml,
    attackerMount,
    autoCoverMod,
    autoHitAvailable,
    hateAttackAvailable,
    hateAttackSuccesses,
    autoMountRangedMod,
    mountRangedNote,
    badgesHtml,
    bandHtml,
    charKey,
    // Эмпат (Медуза): атаки медузы — тестом W, урон +бPR (rules/medusa-talents.mjs).
    ...empathAttackPreset(actor, item),
    charSwapWhy,
    charVal,
    commonMods,
    distanceHintHtml,
    dyn0,
    fanningActive,
    fanningRofMax,
    fanningRofLabel,
    fanningRofHint,
    forceMelee,
    isMelee,
    item,
    makeMods,
    maximalHtml: maximalHtml + twinVolleyHtml,
    mountHtml,
    offHtml,
    oneVsHundredHtml,
    presetModifier,
    rangeInfoHtml,
    rechargeWarnHtml,
    rofPills,
    ruleAutoMods,
    ruleMods,
    ruleRerolls,
    shortRangeHtml,
    specificMods,
    sys,
    techSectionsHtml,
    wideBurstHtml: wideBurstHtml + doubleTapHtml + onThisMarkHtml + batpackHtml + talentTogglesHtml(actor, item, { isMelee, wProps, sys }),
    confinedSpaceHtml,
    targetAgainstWallHtml: targetAgainstWallHtml + braceHtml,
    rapierIgnoreRngHtml: rapierIgnoreRngHtml + shieldBypassHtml(),
    sabreSecondAttackHtml,
    legacyCleavingHtml,
    vehicleSideHtml,
    wp,
    wpDialogHtml,
  });

  /**
   * Порог теста по прочитанной форме, построчно (wdbc-53lh): каждое
   * слагаемое, из которого складывался porog (раньше — одно число под
   * итогом), плюс поправка на ополовинивание штрафа (halvePenalty бьёт по
   * СУММЕ мод-слагаемых, не по каждому отдельно — attackThreshold считает её
   * ОДИН раз, здесь та же функция вызывается для total, чтобы округление не
   * разъехалось с диалогом броска навыка, см. attack-threshold.mjs). Мод
   * хвата и мод препаратов (в char.total) уже внутри базы; характеристику
   * игрок может сменить в окне, а Стойка/База/Приём/Хват — прямо в этом же
   * диалоге, поэтому база считается здесь заново из текущего выбора
   * (resolveSelection), а не берётся из charVal.
   *
   * @returns {{parts: {label:string, value:number}[], total: number}}
   */
  const seekerIdx = isMelee ? null : seekerReady(actor);
  const thresholdParts = f => {
    const sel = resolveSelectionSafe(f);
    // Настройка Линз (rules/gunsmith-talents.mjs): «потратить заряд» даёт Precise — скидка +20 к штрафу
    // Избирательной атаки по сочленению и глазу (если у оружия Precise уже есть, скидка в списке цели учтена).
    const lensRelief = (f.talentToggles?.lensUse && !csMod && (isJointAim(f.aimVal) || f.aimVal === "eye")
      && lensTuningAvailable(actor, { item, isMelee })
      && (f.talentToggles?.lensTune || (Number(item.getFlag?.("warhammer-dbc", LENS_CHARGES_FLAG)) || 0) > 0))
      ? Math.min(20, -(Number(f.aimPenalty) || 0)) : 0;
    // Вместе с Линзами — общий потолок: штраф снимается, в бонус не переходит (ревью 01.12).
    const oculusRelief = calledShotRelief({ reduce: modFx.calledShotReduce, reduceCover: modFx.calledShotReduceCover,
      aimPenalty: Math.min(0, (Number(f.aimPenalty) || 0) + lensRelief), inCover: (Number(f.coverMod) || 0) !== 0 });
    const baseParts = [
      { label: CHARACTERISTICS[f.char]?.abbr || f.char, value: actor.system.characteristics[f.char]?.total ?? 0 },
      { label: "Бонус оружия",       value: sys.attackBonus || 0 },
      // «Все атаки стрелковым оружием, использующим эти профили, получают
      // штраф –10, который увеличивается до –20 для тяжелого оружия»
      // (core.json, «Безоружный Бой») — поле attackMod профиля «Ударить оружием».
      { label: "Стрелковое в рукопашной", value: Number(sel.prof?.attackMod) || 0 },
      { label: "Свойства оружия",    value: wp.attackMod || 0 },
      { label: "Модификации",        value: modFx.attackMod || 0 },
      { label: "Качество",           value: qTestMod },
      { label: "Легион",             value: legionFit.total },
      { label: "Неосновная рука",   value: offHandFit.value },
      { label: "Огрины",             value: ogrynFit.total },
      { label: "Тренировка",         value: weaponTraining.total },
      // Булава (core.json, «Типы Рукопашного Оружия»): «Дает бонус +10 на
      // любые не-Избирательные атаки» — живой чекбокс f.aimVal (та же
      // «Избирательность», что ниже строкой modParts) определяет и это.
      { label: "Булава (не-Избирательная атака)",
        value: (isMelee && sys.meleeCategory === "Булава" && !f.aimVal) ? 10 : 0 },
      // Крюк (core.json, «Типы Рукопашного Оружия»): −10 не-Избирательная / −15
      // Избирательная — тот же живой f.aimVal, что у Булавы, только знак и
      // величина другие для двух исходов вместо одного.
      { label: "Крюк (Избирательная/не-Избирательная атака)",
        value: (isMelee && sys.meleeCategory === "Крюк") ? (f.aimVal ? -15 : -10) : 0 },
      // Рапира (core.json, «Типы Рукопашного Оружия»): «при проведении
      // Выпада может проигнорировать +1 к Rng, чтобы уменьшить штраф на
      // Избирательные атаки на 10» — только пока реально выбран Выпад И
      // отмечена галочка И есть сам штраф, который уменьшать (f.aimVal).
      // Обход щита цели (стр. 240): −20; Выпад — только пока выбран Выпад.
      { label: "Обход щита цели", value: shieldBypassMod(f.shieldBypass, f.maneuverKey) },
      { label: "Рапира: игнорирует +1 Rng Выпада",
        value: (isMelee && sys.meleeCategory === "Меч" && sys.meleeSubtype === "Рапира"
          && f.maneuverKey === "thrust" && f.rapierIgnoreRng && f.aimVal) ? 10 : 0 },
      // Сабля (core.json, «Типы Рукопашного Оружия»): отменяет +20 Верховой
      // Атаки (уже сидит в sel.baseBon этой Базы) взамен на вторую атаку —
      // своя строка компенсирует ровно тот бонус, а не жёстко «-20» (если
      // книжный бонус когда-то изменится, компенсация не разъедется).
      { label: "Сабля: вторая атака вместо +20",
        value: (isMelee && sys.meleeCategory === "Меч" && sys.meleeSubtype === "Сабля"
          && sel.baseKey === "mounted" && f.sabreSecondAttack) ? -sel.baseBon : 0 },
      { label: "Настройка Линз: Precise", value: lensRelief },
      // Прицел Окулюс (мод, core стр. 171): штраф Избирательной меньше на 10, на 20 — если цель в укрытии (поле «Укрытие» не 0).
      { label: "Прицел Окулюс", value: oculusRelief },
      // Точность (психосила): на то, что осталось после Линз и Окулюса.
      { label: "Точность (психосила)", value: calledShotRelief({ reduce: precisionRelief(actor),
          aimPenalty: Math.min(0, (Number(f.aimPenalty) || 0) + lensRelief + oculusRelief) }) },
      // Направляющий Удар (Пугилист, rules/pugilist-talents.mjs): атака кулаком со штрафом −20 ради свободного Давления по Успеху.
      { label: "Направляющий Удар",  value: goadingStrikePenalty(actor, { weapon: item, isMelee, toggles: f.talentToggles }) },
      { label: "Прикрывающий Огонь",  value: techniqueOpts.freeShot === "coveringFire" ? COVERING_FIRE_PENALTY : 0 },
      { label: "Стойка цели",        value: targetStanceMod },
      { label: "Цель раскрыта",      value: exposedMod },
      { label: "Беспомощная цель",   value: helplessRangedMod },
      { label: "Цель бежит",         value: runningMod },
      { label: "Трудная Цель",       value: hardTargetMod },
      // Качество брони цели (стр. 165): Good.Q/Best.Q — −10 на Избирательные атаки
      // по сочленениям и визорам (глазу) носителя.
      { label: "Качественная броня цели (сочленение/визор)",
        value: (isJointAim(f.aimVal) || f.aimVal === "eye")
          ? armorQualitySelectivePenalty(attackCtx.targetActor?.items) : 0 },
      // Gorget / Горжет цели (книга, «Броня»): «Избирательные атаки в
      // сочленения шеи этой брони увеличивают штраф на еще −20» — joint-цель
      // и есть попадание в «Сочленение / Шею» (LOCATION_TO_ARMOR → head), то
      // есть ровно шея. AP-подмена на торс при попадании — combat/damage.mjs.
      { label: "Горжет цели (сочленение/шея)",
        value: (f.aimVal === "joint"
          && Number(attackCtx.targetActor?.system?.absorption?.propFlags?.head?.gorgetRating) > 0) ? -20 : 0 },
      { label: "Цель Повалена",      value: proneMod },
      { label: "Оглушение/Ступор цели", value: stunnedMod },
      // Мухи (wdbc-1rno) — эскалация читает ЖИВОЙ f.aimPenalty (чекбокс
      // «Избирательная атака»), поэтому считается здесь, не в wpAttackMod
      // выше (тот же принцип, что уже разводит "Избирательная атака" саму
      // как отдельную живую строку f.aimPenalty ниже в modParts).
      { label: "Мухи цели",          value: targetFlies ? (f.aimPenalty ? fliesAimedMod : fliesMod) : 0 },
      { label: "Жар Гнева",          value: wrathHeatMod },
      { label: "Поклон Публике",     value: bowMarkedMod },
      { label: "Шаг за шагом",       value: stepByStepMod },
      // Усиление за Очки Бесчестия — до броска, не ополовинивается (core-10 п.3).
      { label: "Усиление (Очки Бесчестия)", value: infamyBoostBonus(f.infamyBoost) },
      { label: "База",               value: sel.baseBon },
      { label: "Приём",              value: sel.maneuverBon },
      { label: "Стойка",             value: sel.stanceBon },
      { label: "Боеприпас",          value: ammoAtkMod },
      { label: "Хват",               value: sel.gWs },
      // Fanning: «без бонусов от Прицеливания» — только в режиме Длинной
      // очереди, которую этот Талант и меняет (stanceKey/база и т.п. живут своей
      // жизнью, тут проверяется именно выбранный rofMode этого броска).
      // Меткое (Accurate, стр. 166): «Одиночные выстрелы этим оружием получают
      // удвоенный бонус от Прицеливания» — только rofMode==='single', не
      // задевает Длинную/Короткую очередь.
      { label: "Прицеливание",       value: (fanningActive && f.rofMode === "full") ? 0
        : techniqueOpts.freeShot === "hipShooting" ? 0   // Стрельба от Бедра: «не пользуясь прицелом»
        : f.onThisMark ? 0   // По Этим Координатам: «не получают преимуществ Прицеливания»
        : wp.noAim ? 0
        : (wp.accurate && f.rofMode === "single") ? aimingBonus * 2
        : aimingBonus },
      // Прицелы с меткой «прицеливание» (weapon-mods, wdbc-1rno.5, находка
      // 12/12, стр. 198): «дают эффект только для атаки с использованием
      // Полу-/Полного Прицеливания» — только Коллиматорный Прицел реально
      // подключён (aimAttackMod), остальные упираются в отдельные пробелы
      // (wdbc-1rno.29/.31/.36/.37/.38).
      // Порты Авточувств (rules/autosense-jacks.mjs): прицел работает и без Прицеливания.
      { label: "Прицел (пока Прицеливаюсь)", value: (sightAiming(installedMods, currentAiming) === "none" || f.onThisMark) ? 0
        : installedMods.reduce((n, m) => n + (Number(modFxOf(m).aimAttackMod) || 0), 0) },
      // Команды и Шок (ruleAutoMods выше) — в базе, а не в modParts: как и в
      // диалоге броска навыка (actor-sheet.mjs), автоматические модификаторы
      // идут мимо ополовинивания штрафа галочек (halvePenalty).
      ...ruleAutoMods.autoMods.map(m => ({ label: m.label, value: m.value }))
    ];
    const modParts = [
      { label: "Доп. модификатор",     value: f.modifier },
      { label: "Укрытие",              value: f.coverMod },
      { label: "Ситуативные",          value: f.sitMods },
      { label: "Боеприпас: условия",   value: f.ammoMods },
      { label: "Спецправила",          value: f.ruleMods },
      // Выпуск Батареи всегда Длинная очередь: бонус режима — Длинной, даже если её пилюли у оружия нет.
      { label: "Режим огня",           value: (batpackOn && f.batpackDump) ? (rofModes.find(m => m.value === "full")?.bonus ?? -10) : f.rofBonus },
      { label: "Выпуск Батареи",       value: batpackOn
        ? batpackRangePenalty({ batpackOn: f.batpackDump, pointBlank: f.pointBlank, meleeShot: f.meleeShot }) : 0 },
      { label: "Избирательная атака",  value: f.aimPenalty },
      { label: "Верхом",               value: f.mountPenalty },
      // Штраф стрельбы с седла (wdbc-8nz6) — отдельная строка от "Верхом"
      // (f.mountPenalty — штраф Избирательной атаки по зоне пары): это два
      // разных мода одной верховой атаки, см. комментарий у readAttackForm.
      { label: "Штраф стрельбы с седла", value: f.mountRangedMod },
      // Избирательная атака в Корму техники (wdbc-kp1o, стр. Ходовой п.9) —
      // отдельная строка от "Избирательная атака" выше (та зона тела/машины
      // тут не выбирается вовсе, это отдельный штраф за смену стороны брони).
      { label: "Избирательно в Корму", value: resolveVehicleSide(f).penalty },
      // Скрытые Сочленения (wdbc-x1nz.4) — см. targetHiddenJoints выше.
      // Можно снять постфактум кнопкой на карточке атаки (Common Lore(War)+0,
      // combat/hidden-joints.mjs) — тот же приём, что Горжет.
      { label: "Скрытые Сочленения цели", value: (isJointAim(f.aimVal) && targetHiddenJointsAt(JOINT_AIM_ARMOR_KEY[f.aimVal])) ? -10 : 0 },
      { label: "Атака всем телом",     value: f.extraBonus },
      // Парное оружие (wdbc-3jlm): −20 книги минус скидки Талантов ветки.
      // Отдельной строкой, а не в «Доп. мод»: игрок должен видеть, что это
      // посчитала система, и на сколько её убавили его Таланты.
      { label: "Парное оружие",        value: f.dualWield
        ? dualWieldMods(actor, item, actor.items.get(f.offHandId)).pair : 0 },
      // Полный Огонь (rules/full-fire.mjs): −10 каждому из двух выстрелов.
      { label: "Полный Огонь",         value: (f.fullFire && fullFireOpts.length) ? FULL_FIRE_PENALTY : 0 },
      // Пуля Искатель (Питати, rules/runic-shot.mjs): вплетённый Mind Over Matter гасит выбранные штрафы
      // одиночного выстрела рунной пулей.
      { label: `Пуля Искатель${seekerIdx != null ? `: ${SEEKER_EFFECTS[seekerIdx]}` : ""}`,
        value: (!isMelee && f.runicSingle && seekerIdx != null) ? seekerThresholdOffset(seekerIdx, f) : 0 }
    ];
    const base         = baseParts.reduce((n, p) => n + (Number(p.value) || 0), 0);
    const rawModsSum    = modParts.reduce((n, p) => n + (Number(p.value) || 0), 0);
    const total = attackThreshold({ base, mods: modParts.map(p => p.value), halvePenalty: f.halvePenalty });
    // Разница между «в лоб сложенным» и «ополовиненным Закалкой» штрафом —
    // единственная поправка, которая не раскладывается на отдельные галочки:
    // halvePenalty бьёт по итоговой сумме штрафов, а не по каждой отдельно.
    const halveAdjust = total - base - rawModsSum;
    const parts = [...baseParts, ...modParts];
    if (halveAdjust) parts.push({ label: "Ополовинено (округление в пользу игрока)", value: halveAdjust });
    return { parts: parts.filter(p => (Number(p.value) || 0) !== 0), total };
  };
  const thresholdOf = f => thresholdParts(f).total;

  /** Построчный список слагаемых порога под итогом — обновляется вместе с ним (updateTotal). */
  function breakdownHtml(parts) {
    return parts.map(p => {
      const v = Number(p.value) || 0;
      return `<span class="av-bd-item">${esc(p.label)} <b>${v >= 0 ? "+" : ""}${v}</b></span>`;
    }).join("");
  }

  // .then ниже: DialogV2 резолвит результат как `(await callback(...)) ?? action`
  // (scripts/foundry.mjs, #_onSubmit) — вернуть отсюда null нельзя, он подменится
  // на строку «roll»/«cancel». Кнопки возвращают false, а «отменой» его делает
  // этот же .then — контракт «null — отмена» остаётся прежним.
  // Подключение окна — кнопки, обработчики полей, пересчёт порога на лету —
  // вынесено в sheets/attack/dialog.mjs (wdbc-uh56). Это единственный
  // ОДНОСТОРОННИЙ шов функции: последний оператор, после него ничего нет, и
  // значения идут только внутрь. Замер ширины интерфейса по всей длине
  // функции дал 90–106 значений в середине и узкие места только по краям.
  return openAttackDialog({
    actor,
    item,
    content,
    // Eye of Envy/Око Зависти (wdbc-1rno, 12.09.2026): единственный
    // потребитель targetActor в самом ctx диалога — остальные места читают
    // его с attackCtx напрямую (тот же объект, просто ещё не был вынесен
    // наружу шва). rules/eye-of-envy.mjs оборачивает вызов _executeAttackRoll
    // в attack/dialog.mjs этим полем.
    targetActor: attackCtx.targetActor,
    // wdbc-1rno.5: аттак-диалог больше не выбирает Прицеливание сам (см.
    // aimingBadgeHtml выше) — attack/dialog.mjs использует их напрямую вместо
    // f.aiming/f.aimBonus (той радиокнопки в форме больше нет).
    currentAiming,
    aimingBonus,
    techniqueOpts,
    isMelee,
    forceMelee,
    wp,
    stance,
    gripKey,
    profIdx,
    meleeBaseKey,
    dyn0,
    resolvedAttack,
    rofModes,
    ammoConds,
    aimTargets,
    mountPair,
    oneVsHundred,
    fanningActive,
    autoHitAvailable,
    hateAttackAvailable,
    hateAttackSuccesses,
    fullAttackForced,
    forcedDefenceReroll,
    helplessAutoMelee,
    badgesHtml,
    breakdownHtml,
    pillsHtml,
    thresholdOf,
    thresholdParts,
    resolveSelectionSafe,
    resolveVehicleSide,
    computeBaseOptions,
    computeGripOptions,
    computeManeuverOptions,
    computeStanceOptions,
    fullFireOpts,
    batpackOn,
    // Максимальный режим сдвигает полосы дальности на +10 м (attack/dialog.mjs::syncMaximalRange): окну нужны
    // измеренная дистанция и Rng оружия, от которых посчитана автоотметка полосы.
    maximalRange: (wantMaximal && measured && gripRange > 0) ? { edgeM: measured.edgeM, gripRange: bandRng } : null,
    reopenWithProfile: (idx) => showAttackDialog(actor, item, { ...techniqueOpts, profileIdx: idx }),
  });
}

/**
 * Бонусы атаке от Состояния ЦЕЛИ, которые книга даёт безусловно: Повален
 * («Стрельба по нему −20, рукопашная +20») и Оглушён/Ступор («все атаки по
 * нему +20»), «Раны и Урон», «Статусы». Одна функция на оба пути атаки —
 * окно (showAttackDialog) и безусловный приём без оружия
 * (showAttackDialogNoWeapon), где этих бонусов раньше не было вовсе
 * (wdbc-x1nz.2.97 п.6).
 */
export function targetConditionAttackMods(targetActor, isMelee) {
  const targetProne   = !!targetActor?.system?.conditions?.prone;
  const targetStunned = isStunnedOrDazed(targetActor);
  return {
    targetProne, targetStunned,
    proneMod:   targetProne ? (isMelee ? 20 : -20) : 0,
    stunnedMod: targetStunned ? 20 : 0
  };
}

export async function showAttackDialogNoWeapon(actor, techDef) {
  if (isHallucinatingCannotAttack(actor))
    return ui.notifications.warn("⚠️ Галлюцинации («Я маленький...») — не может совершать Атаки.");
  if (isZeroedByLoss(actor.system, "ws"))
    return ui.notifications.warn(`⚠️ WS = 0 от урона — ${ZERO_EFFECTS.ws.label.toLowerCase()}.`);
  // Заманчивый Самоцвет на цели — и для безоружного удара (ревью 01.12).
  { const gemTarget = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    if (gemTarget && gemTarget !== actor && [...(gemTarget.items ?? [])].some(i => i?.flags?.["warhammer-dbc"]?.beguilingGem)) {
      const [{ beguilingGemGate }, { isItemActive }] = await Promise.all([import("../combat/beguiling-gem.mjs"), import("../apps/effects.mjs")]);
      if (!await beguilingGemGate(actor, gemTarget, { isActive: isItemActive })) return;
    } }
  const ws       = actor.system.characteristics.ws?.total ?? 0;
  const stance   = actor.system.meleeStance || "standard";
  const stBon    = MELEE_STANCES[stance]?.wsBonus ?? 0;
  // База (стр. 13) — та же логика, что в showAttackDialog: складывается с
  // бонусом Приёма, а не заменяет его. Локус Сокрушения подменяет её на
  // «Полная Атака», пока не потрачена в текущем Раунде (см. FULL_ATTACK_CAPABILITY
  // выше) — здесь бросок безусловный (нет кнопки/отмены), поэтому расходуется
  // сразу, вместе с чтением.
  const fullAttackForced = hasRuleFlag(actor, FULL_ATTACK_CAPABILITY)
    && isRoundCapabilityAvailable(actor, FULL_ATTACK_CAPABILITY);
  if (fullAttackForced) await markRoundCapabilityUsed(actor, FULL_ATTACK_CAPABILITY);
  const meleeBaseKey = fullAttackForced ? "fullatk" : (actor.system.meleeBase || "standard");
  const baseBon  = meleeBaseBonus(actor, meleeBaseKey);   // + Натиск Берсерка (rules/berserker-talents.mjs)
  // Штрафы состояния тела — из конвейера (wdbc-kuun): раньше считалась одна
  // Усталость, а выключенная силовая броня и Перевес инвентаря до приёма без
  // оружия не доезжали, хотя это физическое действие.
  //
  // collectTestMods, а НЕ autoTestMods: у ЭТОГО пути диалога с галочками нет
  // вовсе — бросок безусловный, по клику (см. комментарий про Локус
  // Сокрушения выше). Галочки правил показывает соседний showAttackDialog, а
  // здесь спрашивать негде, и autoTestMods молча терял бы всё, что реестр
  // даёт атаке: «+10 к любому удару» с Черты просто не доезжал (wdbc-t8dt,
  // найдено живой проверкой — синтетическое правило area:attack не попадало
  // ни в сумму, ни в карточку).
  // Цель — в контекст: правила «по цели» (Провидец Войны, Книга Битвы, Бестиарий) без неё молчат.
  const targetActor = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  // unarmed — область «weapon:unarmed» (Амулет Клыков): удар без оружия — безоружная атака (ревью 01.12).
  const bodyMods = collectTestMods(actor, { kind: "attack", isMelee: true, unarmed: true, char: "ws", targetActor });
  const fatigue  = bodyMods.total;
  // Повалена/Оглушена цель — +20, тем же кодом, что окно атаки
  // (wdbc-x1nz.2.97 п.6); Ослеплённый бьёт с −30 WS, как строка «Ослеплён»
  // окна (wdbc-x1nz.2.89) — здесь галочек нет, поэтому сразу в Порог.
  const { proneMod, stunnedMod } = targetConditionAttackMods(targetActor, true);
  // Бой Вслепую: штраф слепоты в рукопашной вдвое.
  const blindMod = suffersBlindness(actor) ? (hasBlindFighting(actor) ? halvePenalty(-30) : -30) : 0;
  // WS уже включает мод препаратов (см. prepareDerivedData)
  const final    = ws + techDef.wsBonus + baseBon + stBon + fatigue + proneMod + stunnedMod + blindMod;

  // Беспомощная цель, рукопашная (в т.ч. безоружная) — авто-успех и ×2 урона,
  // как и в showAttackDialog (см. helplessAutoMelee там же).
  const targetHelpless = !!targetActor?.system?.conditions?.helpless;

  const roll     = await new Roll("1d100").evaluate();
  const rv       = roll.total;
  const { success: hit, deg } = testOutcome(rv, final, { autoSuccess: targetHelpless });
  const outcome  = hit
    ? `<span class="roll-success">Попадание — ${deg} ${_degWord(deg)}</span>`
    : `<span class="roll-failure">Промах — ${deg} ${_degWord(deg)}</span>`;
  const helplessNote = targetHelpless
    ? `<div class="roll-allout-note">🪢 Цель Беспомощна: попадание автоматическое, урон ×2 (до Поглощения).</div>`
    : "";

  const defButtons = hit ? `
    <div class="roll-defense-section">
      <div class="roll-defense-title">${rollIcon("shield","#4dffa6")}Защита цели (выберите токен защищающегося):</div>
      <div class="roll-defense-btns">
        <button class="wh-dodge-btn" type="button" data-extra-mod="0">Уклонение</button>
        <button class="wh-parry-btn" type="button" data-extra-mod="0">Парирование</button>
      </div>
    </div>` : "";

  // Урон безоружного удара, стр. 40. Кулак/Пинок/Удар головой переехали в
  // обычные Item'ы (showAttackDialog выше, альт-профиль Unarmed Warrior), а
  // удар стрелковым в упор — в профиль оружия (wdbc-bs0q), так что ни один из
  // прежних поставщиков этой ветки в неё больше не заходит. Живой остаётся
  // из-за apps/cancerous-healing.mjs — он единственный зовёт
  // showAttackDialogNoWeapon.
  const allRolls = [roll];
  let unarmedDmgSection = "";
  if (hit && techDef.damage) {
    const dmgFormula = resolveCharFormula(techDef.damage, actor.system.characteristics, actor.system.corruptionBonus ?? 0);
    try {
      const dmgRoll = await new Roll(dmgFormula).evaluate();
      allRolls.push(dmgRoll);
      const dmgTotal = targetHelpless ? dmgRoll.total * 2 : dmgRoll.total;
      const dtLabel = DAMAGE_TYPES[techDef.damageType] || techDef.damageType || "Ударный";
      unarmedDmgSection = `
        <div class="roll-damage-section">
          <div class="roll-damage-label">Урон (${dtLabel}, Проб. ${techDef.pen || 0}): <b>${dmgTotal}</b>${techDef.props ? ` · ${techDef.props}` : ""}</div>
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${dmgTotal}" data-penetration="${techDef.pen || 0}"
            data-damage-type="${techDef.damageType || "impact"}" data-hit-location="Торс"
            data-primitive="1" data-weapon-name="${techDef.label}" data-attacker="${esc(actor.name)}">
            Применить урон: ${dmgTotal} → Торс
          </button>
        </div>`;
    } catch (e) { console.error("Безоружный урон:", e); }
  }

  // Доп. секция при попадании (wdbc-w8ws, Раковое Исцеление и подобные
  // безоружные касания с эффектом сверх урона) — сырой HTML от вызывающего
  // кода, обычно кнопка с data-*-uuid, обрабатываемая своим делегированным
  // слушателем в hooks.mjs (тот же приём, что у wh-apply-dmg-btn: клик может
  // прийти от другого клиента, после того как цель отыграет Уклонение/
  // Парирование выше). НЕ вызывается автоматически из этой функции — она
  // решает только «было ли попадание», прикладной эффект остаётся за кнопкой.
  const hitExtraSection = (hit && techDef.hitSectionHtml) ? techDef.hitSectionHtml : "";

  // Слагаемые Порога — подписями из самого сбора (wdbc-kuun). Раньше
  // вся сумма bodyMods показывалась одним числом с подписью «усталость» —
  // и выключенная броня, Перевес и «+10 к любому удару» с Черты приходили
  // игроку под чужим именем или сливались в одно непонятное число.
  const thresholdParts = [
    `база ${baseBon >= 0 ? "+" : ""}${baseBon}${fullAttackForced ? " (Локус Сокрушения)" : ""}`,
    stBon !== 0 ? `стойка ${stBon >= 0 ? "+" : ""}${stBon}` : "",
    techDef.wsBonus !== 0 ? `${techDef.wsBonus >= 0 ? "+" : ""}${techDef.wsBonus}` : "",
    proneMod   ? `Цель Повалена +${proneMod}` : "",
    stunnedMod ? `Цель Оглушена/в Ступоре +${stunnedMod}` : "",
    blindMod   ? `Ослеплён ${blindMod}` : "",
    ...bodyMods.parts
  ];

  await postTestCard(actor, {
    // Предисловие — блок выше шапки: название Приёма и его пометка.
    prelude: `<div class="roll-technique-block">${rollIcon("sword")}Приём: <b>${techDef.label}</b>
          ${techDef.chatNote
            ? `<div class="roll-technique-note">${techDef.chatNote}</div>` : ""}
        </div>`,
    icon: rollIcon("sword"),
    title: `${techDef.label} ${techDef.headerSuffix ? `— ${techDef.headerSuffix}` : "(без оружия)"}`,
    threshold: rollStatLine({ label: "WS", base: ws, parts: thresholdParts, threshold: final, rv }),
    outcome,
    sections: [helplessNote, unarmedDmgSection, defButtons, hitExtraSection]
  }, { rolls: allRolls });
}
