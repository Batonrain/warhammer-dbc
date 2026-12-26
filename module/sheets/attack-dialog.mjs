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
// Стойка/База/Приём/Хват/Профиль выбираются прямо в этом окне списками (HUD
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
import { DAMAGE_TYPES, WEAPON_CLASSES }       from "../constants/items.mjs";
import { MELEE_STANCES, parseGrips, meleeEffectiveRange } from "../constants/combat.mjs";
import { meleeBaseBonus } from "../rules/berserker-talents.mjs";
import { WEAPON_PROPERTIES }                  from "../constants/weapon-properties.mjs";
import { rollIcon }                           from "../constants/roll-icons.mjs";
import { openAttackDialog } from "./attack/dialog.mjs";
import { buildAttackContent } from "./attack/markup.mjs";
import { situationalMods } from "./attack/mods.mjs";
import { signed, plain, ruName, field, option, optionsHtml, effectTip, effectLine, partMarks, whyParts, chip } from "./attack/fields.mjs";
import { named, withCuts, menuItem } from "./attack/receipt.mjs";
import { attackFatigueApplies } from "../rules/situational.mjs";
import { buildSelection } from "./attack/selection.mjs";
import { AUTO_HIT_CAPABILITY, FULL_ATTACK_CAPABILITY } from "./attack/form.mjs";
import { qualityEffects, armorQualitySelectivePenalty } from "../constants/quality.mjs";
import { ironGardenQuality }                  from "../rules/iron-garden.mjs";
import { hasInfiniteMagazine }               from "../rules/ammo-free.mjs";
import { tracksMagazine }                    from "../rules/no-magazine.mjs";
import { _degWord, _buildAmmoModString, resolveCharFormula, esc } from "../helpers/utils.mjs";
import { attackThreshold, attackCharKey, bodyFitPenalties } from "../combat/attack-threshold.mjs";
import { resolveWeaponPropsList, aggregateAuto, visibleWeaponProps } from "../combat/weapon-properties.mjs";
import { mergeExtraProps } from "../combat/attack-weapon.mjs";
import { getModEffects, mergeWeaponPropEntries, getActiveMods, getInstalledMods, isSightMod,
         activeSightId, modWornRequirementMet } from "../combat/weapon-mods.mjs";
import { modRange, sysWithModRof, calledShotRelief } from "../rules/weapon-mod-mode.mjs";
import { precisionRelief } from "../rules/psy-arms.mjs";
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
import { canDualWield, offHandCandidates, dualWieldMods, PAIR_PENALTY }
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
import { selectiveAimCuts, reducedAimPenalty, doubleTapAvailable, onThisMarkAvailable } from "../rules/gunner-talents.mjs";
import { freeShotLocksAim, freeShotRofModes } from "../rules/run-and-gun.mjs";
import { fullFireOptions, FULL_FIRE_PENALTY } from "../rules/full-fire.mjs";
import { hasPowerSetting, powerModeOf, POWER_MODES } from "../rules/power-setting.mjs";
import { batpackAvailable, batpackRangePenalty } from "../rules/batpack-dump.mjs";
import { sabotageAimEntries } from "../rules/rogue-talents.mjs";
import { empathAttackPreset } from "../rules/medusa-talents.mjs";
import { livingArsenalOneHand } from "../rules/obliterator-talents.mjs";
import { seekerReady, seekerThresholdOffset, SEEKER_EFFECTS } from "../rules/runic-shot.mjs";
import { secutorPinRefusal } from "../combat/gladiator.mjs";
import { ordinatorGunRefusal } from "../rules/secutor-talents.mjs";
import { runicGauntletGrips } from "../rules/shield-gates.mjs";
import { heartOfStoneKnown, HEART_SHOT_PENALTY } from "../rules/pact-traits.mjs";
import { shieldBypassOptions, shieldBypassMod, targetOpenHelmet, FACE_AIM } from "../rules/attack-shield-ui.mjs";
import { hasPsalmOfGuidance, isCognisWeapon } from "../rules/psalm-of-guidance.mjs";
import { actorsInPlay } from "../rules/psy-casters.mjs";
import { dupletRecoil } from "../rules/duplet.mjs";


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
  const charKey = attackCharKey(actor, item, { isMelee, weaponClass: sys.weaponClass, anyChar: !!startProfile?.anyChar });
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
  const sightHtml = sightMods.length > 1 ? field("atk-sight", "Прицел", sightMods.map(m => {
    const need = m.system?.requiresWorn ?? [];
    const dead = modWornRequirementMet(actor, m) ? "" : ` — бесполезен без: ${need.join(" / ")}`;
    return option({ value: m.id, label: ruName(m) + dead, selected: m.id === sightIdNow, tip: { text: m.system?.description } });
  }).join(""), { size: "wide", title: "На оружии может стоять несколько прицелов, но для каждой атаки можно пользоваться только одним" }) : "";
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
  // ОДИН, а поле Хвата рисуется только при >1 варианте (gripBlockHtml ниже).
  const classDefaultGrip = ["pistol", "thrown"].includes(sys.weaponClass) ? "1р" : "2р";
  const baseGrips = (ownGrips.length || !extraGrips.length) ? ownGrips : [classDefaultGrip];
  // Рука Смерти (wdbc-hftn, стр. 46): сросшееся оружие — всегда «1р», никаких
  // альтернативных хватов (Об/Бл/Кл/Мх/Хв) и никакого «2р» даже у профильно
  // двуручного/тяжёлого — единственный пункт списка, поле Хвата не рисуется.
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
  // от Откатной Перчатки, источник возможности пропал — выбора в окне уже нет,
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
  // Неосновная рука (rules/off-hand.mjs): оружие не в основной руке — −20 на тест атаки,
  // если нет Амбидекстра и оружие не двуручное.
  const offHandFit = offHandAttackPenalty(actor, item);
  // Легион (стр. 179) и Огрины (wdbc-flai): оружие не по сложению, штрафы в обе стороны.
  const { legion: legionFit, ogryn: ogrynFit } = bodyFitPenalties(actor, item, { entries: _entries, isMelee, weaponType: sys.weaponType });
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
    ? vehicleCoverMod(attackCtx.targetActor, actorsInPlay()) : 0;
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
    ? actorsInPlay().find(a => a?.uuid === mountUuid) : null;
  const mountSpeedKey   = actor.system.mount?.speed in MOUNT_SPEEDS ? actor.system.mount.speed : "still";
  // Гиро-Стабилизированное (wdbc-z56a, стр. 168): «игнорирует штрафы... за
  // нестабильную платформу (в т.ч. верхом)» — тот же штраф, что и «стрельба с
  // седла» выше. Драгун правит эту же цифру на 10 (−20 → −10), Мастер-Драгун
  // обнуляет — для пистолетов, винтовок и длинных винтовок (rules/damage-talents.mjs,
  // Sahara 3-5fbf); Гиро-Стабилизированное идёт первым и не зависит от Таланта.
  const baseMountRangedMod = attackerMount
    ? (wp.gyroStabilized ? 0 : mountRangedPenalty(mountSpeedKey, attackerMount, { rider: actor, actors: actorsInPlay() }))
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
  const markedPrey = isMelee && markedPreyActive(actor, attackCtx.targetActor);

  // Стойка цели (стр. 15, Защитная/Прикрывающая) меняет ЧУЖИЕ атаки против
  // неё — читается с targetActor, а не с атакующего, и складывается прямо в
  // wpAttackMod (тот же слот, что Легион/Арсенал ниже).
  const targetStance    = (isMelee && attackCtx.targetActor) ? (attackCtx.targetActor.system?.meleeStance || "standard") : "";
  const targetStanceDef = targetStance ? MELEE_STANCES[targetStance] : null;
  const targetStanceMod = targetStanceDef?.attackerMod ?? 0;

  // Агрессивная Стойка (стр. 15): теряет 1 Реакцию в конце Хода, а если
  // терять было нечего — до начала следующего Хода все рукопашные атаки по
  // ней получают +20 (module/combat/action-economy.mjs, applyTurnEndStanceEffects
  // ставит flags.warhammer-dbc.exposedAggressive). Снимается там же —
  // resetActionEconomy в начале следующего Хода цели.
  const targetExposed = isMelee && !!attackCtx.targetActor?.getFlag?.("warhammer-dbc", "exposedAggressive");
  const exposedMod = targetExposed ? 20 : 0;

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

  // Трудная Цель (стр. 62, wdbc-1rno.30): Бег/Натиск/Верховая Атака цели с
  // этим Талантом — −10 стрельбе по ней; гасят те же «штрафы за скорость
  // цели», что и −20 Бега выше, плюс Зенитное (стр. 166 называет Hard Target
  // поимённо). rules/hard-target.mjs.
  const hardTargetMod = hardTargetPenalty(attackCtx.targetActor, {
    isMelee,
    speedPenaltyIgnored: !!wp.antiAir || trackingAimIgnoresRunning || motionPredictorIgnoresRunning
  });

  // Bow to the Audience/Поклон Публике (wdbc-1rno): метка живёт на
  // АТАКУЮЩЕМ (module/combat/bow-to-audience.mjs), не на цели — бонус/штраф
  // действует только пока бьёт именно отметивший, до начала его следующего
  // Хода (снимается hooks.mjs::updateCombat, тот же такт, что Dread Wail).
  const bowMark = actor.getFlag?.("warhammer-dbc", "bowToAudienceMark");
  const bowMarked = !!(bowMark?.targetIds?.includes(attackCtx.targetActor?.id));
  const bowMarkedMod = bowMarked ? (Number(bowMark.bonus) || 0) : 0;

  // Беспомощная цель: рукопашная (и выстрел в упор/в рукопашной, стр. ...) бьёт
  // автоматически и удваивает урон до Поглощения; прочая стрельба — только
  // +30. Рукопашный случай безусловен (badge), стрелковый «в упор/в рукопашной»
  // зависит от дистанции конкретного выстрела — это ситуативный факт, а не
  // хранимое состояние, поэтому решается галочкой рядом с прочими такими же
  // («Дистанция в упор» и т.п.) в specificMods ниже, не авточтением флага.
  const targetHelpless      = !!attackCtx.targetActor?.system?.conditions?.helpless;
  const helplessAutoMelee   = targetHelpless && isMelee;
  const helplessRangedMod   = (targetHelpless && !isMelee) ? 30 : 0;

  // Повален (стр. 30-31, wdbc-r5o7.2): «Стрельба по нему −20, рукопашная —
  // +20» — та же форма, что у Бега (runningMod) чуть выше, тем же приёмом,
  // что уже сделан для Беспомощной цели (badge, не «Спецправила»/rollBonus:
  // безусловное книжное правило, не галочка на усмотрение игрока).
  const { proneMod, stunnedMod } =
    targetConditionAttackMods(attackCtx.targetActor, isMelee);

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

  // Жар Гнева (Укутанный в Хаос "8", wdbc-1rno): штраф рукопашной атаке,
  // если цель сама держит "8" либо в 3м от держателя-союзника цели — тем
  // же приёмом, что Мухи выше, но не "по зрению" (isMelee только). Гейт
  // книги «в Ярости ИЛИ связан рукопашной» сведён к «действует всегда при
  // самой рукопашной атаке» (решение пользователя) — см. rules/wrapped-
  // in-chaos.mjs::wrathHeatAttackPenalty.
  const wrathHeatMod   = isMelee ? wrathHeatAttackPenalty(attackCtx.targetActor, true) : 0;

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

  // Прицеливание (wdbc-1rno.5) объявляется HUD-действием ДО открытия окна
  // (combat/aiming-action.mjs): здесь оно только строка чека, без выбора.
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
  function handsWarn(sel) {
    if (isMelee) return "";
    const need = gripList.length && (sel.gKey === "1р" || sel.gKey === "2р")
      ? (sel.gKey === "1р" ? 1 : 2)
      : weaponHandsRequired(item, actor);
    if (need <= 0) return "";
    const { free: freeBase, max } = handsOccupied(actor, { exclude: item.id });
    const free = Math.max(0, freeBase - mountHands);
    if (need <= free) return "";
    const mountNote = mountHands ? `, из них на поводьях/руле: ${mountHands}` : "";
    return warnHtml(`Не хватает рук: нужно ${need}, свободно ${free}`, `Свободно рук помимо этого оружия: ${free} из ${max}${mountNote}`);
  }
  const warnHtml = (text, title = "") =>
    `<p class="wa-warn"${title ? ` title="${esc(title)}"` : ""}>${rollIcon("warn", "#ffb84d")}<span>${text}</span></p>`;

  /** Строки под оружием: только то, чего не видно ни в чеке, ни в списках. */
  function warnsHtml(sel) {
    return [
      sel.blocked ? warnHtml("Защитная Стойка без щита: атака запрещена", "Защитная Стойка без щита запрещает атаки (стр. 15)") : "",
      computeLockNoteHtml(sel.pIdx),
      handsWarn(sel),
      helplessAutoMelee ? warnHtml("Цель Беспомощна: авто-успех, урон ×2", "Беспомощная цель: рукопашная бьёт автоматически") : "",
      (!isMelee && targetRunning && !runningMod) ? warnHtml("Цель Бежит: штраф −20 погашен", "Цель Бежит (стр. 32)") : "",
      oneVsHundred ? warnHtml("Один Против Сотни: Преимущество на атаку, цель — Орда") : "",
      markedPrey ? warnHtml("Отмеченная Добыча: Преимущество на атаки Казни по этой цели", "Двуручное оружие, двуручный хват") : "",
      drugCharMod ? warnHtml(`Препараты: ${signed(drugCharMod)}, уже в характеристике`) : ""
    ].join("");
  }

  // Списки Приёма, Базы, Стойки, Хвата, Длины и Профиля: у каждого варианта его
  // число и плюсы с минусами. Зависят друг от друга, поэтому окно
  // пересобирает их при каждой смене выбора (sheets/attack/dialog.mjs).
  const gripTip = def => ({
    plus:  def?.dmgFlat > 0 ? `Урон ${signed(def.dmgFlat)}` : "",
    minus: [def?.dmgFlat < 0 ? `Урон ${signed(def.dmgFlat)}` : "", def?.diceDrop ? "Кубик урона −1" : "", def?.sbHalf ? "½S.b в уроне" : ""].filter(Boolean).join("; "),
    text:  def?.note
  });
  function selectionOptions(sel) {
    const now = { stanceKey: sel.stanceKey, baseKey: sel.baseKey, maneuverKey: sel.maneuverKey,
                  gripKey: sel.gKey, profIdx: sel.pIdx, length: sel.length };
    const at = (key, value) => resolveSelectionSafe({ ...now, [key]: value });
    return {
      ...(isMelee ? {
        maneuver: optionsHtml(computeManeuverOptions(sel.baseKey, sel.pIdx, sel.gKey), sel.maneuverKey, key => {
          const s = at("maneuverKey", key);
          return { num: s.maneuverBon, ...effectTip(s.mDef, s.mDef.note, s.maneuverParts.slice(1)) };
        }),
        base: optionsHtml(computeBaseOptions(sel.stanceKey, sel.gKey), sel.baseKey, key => {
          const s = at("baseKey", key);
          return { num: s.baseBon, ...effectTip(s.bDef, s.bDef.note, s.baseParts.slice(1)) };
        }),
        stance: optionsHtml(computeStanceOptions(sel.pIdx), sel.stanceKey, key => {
          const s = at("stanceKey", key);
          return { num: s.stanceBon, ...effectTip(s.stDef, s.stDef.shortDesc) };
        })
      } : {}),
      ...(gripList.length > 1 ? { grip: optionsHtml(computeGripOptions(sel.pIdx), sel.gKey, key => {
        const s = at("gripKey", key);
        return { num: s.gWs || null, ...gripTip(s.gDef) };
      }) } : {}),
      ...(hasVariableLength ? { length: optionsHtml(computeLengthOptions(), String(sel.length)) } : {}),
      ...(profileOptions.length > 1 ? { profile: optionsHtml(profileOptions, sel.pIdx,
        idx => ({ text: profileOptions.find(o => o.idx === idx)?.dmg ? `Урон ${profileOptions.find(o => o.idx === idx).dmg}` : "" }), "idx") } : {})
    };
  }

  /** Что меняют выбранные Приём, База и Стойка помимо порога, и поправки связки. */
  const effectsHtml = (sel, f = {}) => [
    ...(isMelee ? [effectLine(sel.mDef), effectLine(sel.bDef), effectLine(sel.stDef)] : []),
    fullAttackForced ? "<li>Локус Сокрушения: База «Полная Атака»</li>" : "",
    sel.cheapShotActive ? "<li>Запрещённый Приём: тратит Реакцию</li>" : "",
    ...sel.extras.map(text => `<li>${text}</li>`),
    suppressionLine(f)
  ].join("");
  const suppressionLine = f => {
    const mode = rofModes.find(m => m.value === f.rofKey && m.plus);
    return mode ? `<li>${esc(mode.name)}: <span class="st-plus">${esc(mode.plus)}</span></li>` : "";
  };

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

  // parts — слагаемые режима для чека, их сумма равна bonus.
  const rofModes = [];
  const pushRof = (value, name, shots, parts, extra = {}) => rofModes.push({ value, name, shots, ...extra,
    parts: parts.filter(p => p.value), bonus: parts.reduce((n, p) => n + p.value, 0) });
  if (isMelee) {
    // Бонус Базы (Стандартная/Натиск/Полная/Осторожная) теперь персистентен
    // на акторе (system.meleeBase, панель «БАЗА») и уже вошёл в techBonus —
    // здесь только один вариант без своего бонуса, чтобы не задваивать.
    pushRof("melee", "Рукопашная атака", "", []);
  } else {
    // Модификации с бонусом к попаданию в своём режиме огня (wdbc-1rno.38,
    // Целеуказатель: +5 короткой / +10 длинной) — modFx уже отфильтрован по
    // действующим модам (требование «носит RD/глаз/MIU», combat/weapon-mods.mjs).
    const modParts = mode => modFx.hitParts[mode].map(p => ({ label: p.name, value: p.value }));
    if (sys.rof_single > 0 || grenadeSingleFallback(sys))
      pushRof("single", "Одиночный выстрел", "", [{ label: "Одиночный выстрел", value: 10 }, ...modParts("single")]);
    // Импульсное (стр. 73 Книги Аэльдари): +10 к очередям, вдвое (+20/+10),
    // если сам стрелок не двигался в этом Ходу — flags.warhammer-dbc.
    // movedThisTurn ставят Действия Движения и реальное перемещение токена
    // (module/combat/movement-actions.mjs), снимает resetActionEconomy в
    // начале следующего Хода (action-economy.mjs).
    const impulseStationary = !!wp.impulse && !actor.getFlag?.("warhammer-dbc", "movedThisTurn");
    const impulseBonus = wp.impulse ? (impulseStationary ? 20 : 10) : 0;
    const impulse = { label: impulseStationary ? "Импульсное, не двигались" : "Импульсное", value: impulseBonus };
    // Secondary Grip (wdbc-aj6t, стр. 166): стрельба от бедра без Прицеливания
    // — бонус только пока не Прицелились И не держат "1р" (мод сам этого не
    // даёт, стр. 166: «не работает при стрельбе одной рукой»).
    const hipFireOk   = !isMelee && currentAiming === "none" && gripKey !== "1р";
    const hipFire = key => hipFireOk
      ? installedMods.map(m => ({ label: `${ruName(m)}, от бедра`, value: Number(modFxOf(m)[key]) || 0 })) : [];
    // Double Grip (wdbc-mu6v): пистолет "2р" — те же +5/+10 короткой/длинной.
    const doubleGrip = value => ({ label: "Двойной Хват", value: doubleGripActive ? value : 0 });
    const shotsOf = n => `${n} выстр.`;
    if (sys.rof_semi > 0)
      pushRof("semi", "Короткая очередь", shotsOf(sys.rof_semi), [impulse, ...hipFire("hipFireSemiMod"), doubleGrip(5), ...modParts("semi")]);
    if (sys.rof_full > 0 || volleyActive) {
      // Fanning / Быстрый Курок (wdbc-fy33, стр. 39): револьвер "1р" со
      // свободной второй рукой — Длинная очередь БЕЗ обычного штрафа −10,
      // вместо обычного расчёта (RoF 2..BS.b по выбору не смоделирован).
      // Бонус модификации (Целеуказатель) — свойство самого оружия, а не
      // обычного расчёта очереди, поэтому остаётся и при Быстром Курке.
      const text = fanningActive ? "RoF по выбору, без бонуса Прицеливания" : "";
      if (volleyActive) pushRof("full", "Залповый Бросок", `${VOLLEY_ROF_MIN}–${VOLLEY_ROF_MAX} ножа`, modParts("full"), { text });
      else if (fanningActive) pushRof("full", "Быстрый Курок", `2–${fanningRofMax} выстр.`, modParts("full"), { text });
      else pushRof("full", "Длинная очередь", shotsOf(sys.rof_full), [{ label: "Длинная очередь", value: -10 }, impulse, ...hipFire("hipFireFullMod"), doubleGrip(10), ...modParts("full")]);
    }
    // Стрельба на Подавление (стр. 34): атака BS−20; RoF выбирает стрелок —
    // полуавтоматом (цели Подавление −10, до RoF полуавтомата попаданий) или
    // автоматом (Подавление −20, до RoF автомата).
    const suppression = (value, name, shots, targets) => pushRof(value, name, shotsOf(shots),
      [{ label: name, value: -20 }, ...hipFire("hipFireSuppressionMod")], { text: `Цели проходят тест на Подавление с ${signed(targets)}` });
    if (sys.rof_full > 0) suppression("suppression", "Подавление автоматом", sys.rof_full, -20);
    if (sys.rof_semi > 0) suppression("suppressionSemi", "Подавление полуавтоматом", sys.rof_semi, -10);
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
  const headCuts = [
    { label: "Локус Подношения", value: hasRuleFlag(actor, "penalty.calledShot.head.reduce20") ? 20 : 0 },
    { label: "Головолом", value: headcrackerHeadReduction(actor, item) }];
  const headPenalty = headCalledShotPenalty(headCuts[0].value + headCuts[1].value) + daemonHeadCalledShotBonus(item);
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
  // геометрия disabled+selected, что у списков Приёма/Стойки/Базы) — нужное
  // значение отмечается selected и весь select дисейблится, чтобы игрок не
  // мог выбрать другую часть тела; readAttackForm по-прежнему читает :value
  // независимо от disabled (тот же приём, что у списков). Live-переключение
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
  const aimCuts = selectiveAimCuts(actor, { isMelee });
  const aimTalentCut = aimCuts.reduce((n, c) => n + c.value, 0);
  // aimPens — число каждой цели и из чего оно сложилось (строки чека).
  const aimPens = aimTargets.map(t => {
    const pen = (t.precise && csMod) ? Math.min(0, t.penalty + csMod) : t.penalty;
    const name = t.label.replace(/,?\s*[−+-]?\d+\)$/, ")").replace(/\s*\(\)$/, "");
    const cuts = [...(t.value === "head" ? headCuts : []), ...(t.precise ? [{ label: "Точное", value: csMod }] : [])];
    const parts = withCuts([{ label: name, value: t.value === "head" ? -20 : t.penalty }], cuts);
    const skulls = t.value === "head" ? daemonHeadCalledShotBonus(item) : 0;
    if (skulls) parts.push({ label: "Жатва Черепов", value: skulls });
    return { value: t.value, name: t.value ? name : "Без прицела", parts: withCuts(parts, aimCuts),
             pen: (t.value && aimTalentCut) ? reducedAimPenalty(pen, aimTalentCut) : pen };
  });
  const aimHtml = aimPens.map(t => option({
    value: t.value, label: t.name, num: t.value ? t.pen : null, attrs: `data-penalty="${t.pen}"`,
    selected: aimLocked && t.value === forcedAimValue, tip: whyParts(t.name, t.parts)
  })).join("");

  // ── Цель верхом (стр. 478) ──────────────────────────────────────────────
  //  Книга делит попадания между двумя телами: не-Избирательная атака бьёт
  //  скакуна, и лишь дубль достаётся всаднику, а выцелить всадника можно
  //  Избирательной атакой с дополнительным штрафом (−10, а под «Укрытием»
  //  демона −30). Стрелок целится в один токен, поэтому пара ищется по нему —
  //  всё равно, кого он выбрал, всадника или скакуна.
  const mountPair = mountPairFor(attackCtx.targetActor, actorsInPlay());
  const mountRiderPen = mountPair ? mountSelectiveMod("rider", mountPair.mount) : 0;
  const mountHtml = mountPair ? field("atk-mount", "Цель верхом", [
    option({ value: "", label: "Не выцеливать, попадание делится", attrs: 'data-penalty="0"', tip: { text: "Не-Избирательная атака бьёт скакуна; попаданием по всаднику считается дубль на броске." } }),
    option({ value: "mount", label: `В скакуна: ${mountPair.mount.name}`, attrs: 'data-penalty="0"' }),
    option({ value: "rider", label: `Во всадника: ${mountPair.rider.name}`, attrs: `data-penalty="${mountRiderPen}"`, num: mountRiderPen,
      tip: { text: `Только Избирательной атакой, сверх штрафа зоны${mountRiderPen === SELECTIVE_MODS.riderCovered ? " (Укрытие)" : ""}.` } })
  ].join(""), { size: "wide" }) : "";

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
  const vehicleSideHtml = targetIsVehicle ? field("atk-vehicle-side", "Сторона брони цели",
    Object.entries(ARMOUR_SIDES).map(([value, label]) => option({ value, label, selected: value === "side" })).join("")) : "";
  const vehicleRearChip = targetIsVehicle ? chip({
    attrs: 'id="atk-vehicle-rear-called"', name: "Избирательно в Корму", num: signed(VEHICLE_REAR_CALLED_PENALTY),
    note: rearCalledShotBlockedByWalker ? "недоступно Шагоходу в рукопашной" : "с Лба или Борта",
    title: rearCalledShotBlockedByWalker ? "Шагоход, п.9 Ходовой (стр. Книга Машин): рукопашная не может Избирательной атакой заходить в Корму с Лба/Борта" : "",
    disabled: rearCalledShotBlockedByWalker
  }) : "";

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

  // Подпись списка «Дистанция»: RNG со всеми поправками и метры каждой полосы.
  // У метательного в паке range: 0 — дистанции всё равно нужны: Rng живой, S.b×3 (dbc-162).
  const hasRange = !isMelee && gripRange > 0;
  // У короткоствольного оружия (Rng ≤ 6) «короткая»/«боевая» вырождены упором
  // (см. rangeBandBoundaries) — их границы совпадают, такая полоса в список не идёт.
  const bandZones = rng => {
    const b = rangeBandBoundaries(rng);
    return { pointBlank: [0.5, b.pointBlank], short: [b.pointBlank, b.short], combat: [b.short, b.combat],
             long: [b.combat, b.long], extreme: [b.long, b.extreme] };
  };
  const rangeCaption = () => {
    // Снаряд техники с rangeOverride заменяет дальность орудия (rules/ammo-override.mjs).
    const over = ammoOverrides(ammoSys).range !== null;
    const mult = over ? 1 : (ammoSys?.rangeMultiplier ?? 1), plus = over ? 0 : (ammoSys?.rangeMod ?? 0);
    const steps = [gripRangeMult !== 1 ? `×${gripRangeMult} на этом Хвате` : "", mult !== 1 ? `×${mult}` : "", plus ? `${signed(plus)} м` : ""].filter(Boolean);
    const start = gripRangeMult !== 1 ? sys.range : gripRange;
    const rng = steps.length ? `RNG ${start} м ${steps.join(" ")} = ${bandRng} м` : `RNG ${bandRng} м`;
    // Максимальный режим: +10 Rng (rules/maximal-mode.mjs) — окно меняет подпись вместе с галочкой (attack/maximal-range.mjs).
    return `<span class="atk-range-normal">${rng}</span>${wantMaximal
      ? `<span class="atk-range-maximal" hidden>Максимальный режим: RNG ${signed(MAXIMAL_RNG_BONUS)} м = ${bandRng + MAXIMAL_RNG_BONUS} м</span>` : ""}${measured ? `, до цели ${measured.edgeM} м` : ""}`;
  };

  // Оружие под заголовком окна: вид, боеприпас, магазин, свойства, обвес.
  const kitParts = [];
  if (forceMelee) kitParts.push("в упор / приклад");
  else kitParts.push(esc((isMelee && sys.meleeCategory) || WEAPON_CLASSES[sys.weaponClass] || ""));
  if (!isMelee) {
    const magCur  = sys.magazineCur || 0, magMax = sys.magazineMax || 0;
    const magInf  = hasInfiniteMagazine(item);
    const magNone = !magInf && !tracksMagazine({ system: sys });
    const magCls  = magInf || magNone ? "" : magCur === 0 ? "ammo-empty" : magCur <= Math.ceil(magMax * 0.25) ? "ammo-low" : "";
    const ammoMods = loadedAmmo ? _buildAmmoModString(ammoSys) : "";
    if (loadedAmmo) kitParts.push(`${esc(loadedAmmo.name)}${ammoMods ? ` (${ammoMods})` : ""}`);
    if (!magNone) kitParts.push(`<span class="${magCls}">Магазин: <b>${magInf ? "∞" : `${magCur}/${magMax}`}</b></span>`);
  }
  // Обвес: действующие модификации, за ними установленные, но бесполезные сейчас, с причиной.
  const activeModIds = new Set(getActiveMods(actor, item, { profile: startProfile }).map(m => m.id));
  const gearHtml = getInstalledMods(actor, item).map(m => {
    const idle = activeModIds.has(m.id) ? ""
      : !modWornRequirementMet(actor, m) ? `не действует: нужен ${(m.system?.requiresWorn ?? []).join(" / ")}`
      : (m.system?.activatable && !m.system?.active) ? "выключен"
      : isSightMod(m) ? "выбран другой прицел" : "не для этого профиля";
    const text = plain(m.system?.description);
    return `<abbr class="${idle ? "wa-idle" : ""}" title="${esc([idle, text].filter(Boolean).join(". "))}">${esc(ruName(m))}${idle ? ` (${esc(idle)})` : ""}</abbr>`;
  }).join(", ");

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

  // Галочка меню и строка списка «Дистанция» несут одни и те же данные: форма
  // читает обе одним селектором .atk-mod-cb:checked (sheets/attack/form.mjs).
  const modAttrs = m => [
    'class="atk-mod-cb"', m.id ? `id="${m.id}"` : "", m.band ? `data-band="${m.band}"` : "",
    m.runicArtillery ? 'data-runic-artillery="1"' : "",
    (m.seeker || m.visionPenalty) ? `data-seeker="${m.seeker || "los"}"` : "",
    `data-value="${(m.autofail === true || m.autosuccess === true) ? 0 : m.value}"`,
    m.autofail === true ? 'data-autofail="true"' : "", m.autosuccess === true ? 'data-autosuccess="true"' : ""
  ].filter(Boolean).join(" ");
  const modItems = (arr, group) => arr.filter(m => !m.band).map((m, i) => menuItem({
    key: `${group}${i}`, attrs: modAttrs(m), name: plain(m.label), note: m.note,
    // Погашенный правилом цели модификатор не прячем: игрок должен видеть,
    // ПОЧЕМУ бонуса нет, а не гадать, куда делся пункт списка.
    num: m.immune ? "погашено" : m.autofail === true ? "провал" : m.autosuccess === true ? "успех ×2" : signed(m.value),
    // locked (wdbc-x1nz.2.89/.97): отмечено и не снимается — состояние
    // распознано системой (Ослеплён; «Цель лежит»/«Цель Оглушена» при
    // авто-бонусе). disabled-галочка всё равно видна селектору :checked
    // (sheets/attack/form.mjs), поэтому в сумму и автопровал она идёт.
    title: m.locked === true ? "Распознано автоматически — снять нельзя" : "",
    checked: m.autoCheck === true || m.locked === true, disabled: !!m.immune || m.locked === true
  }));

  const bands = specificMods.filter(m => m.band);
  const bandNow = bands.find(m => m.autoCheck);
  const BAND_NAMES = { pointBlank: "В упор", short: "Короткая", combat: "Боевая", long: "Дальняя", extreme: "Экстремальная" };
  const distanceHtml = bands.length ? (() => {
    const zones = hasRange ? bandZones(bandRng) : {}, far = wantMaximal && hasRange ? bandZones(bandRng + MAXIMAL_RNG_BONUS) : {};
    const text = (m, z) => BAND_NAMES[m.band] + (z?.[m.band] ? `, ${z[m.band][0]}–${z[m.band][1]} м` : "");
    const empty = ([lo, hi] = [0, 1]) => hi <= lo;
    return field("atk-distance", `Дистанция${hasRange ? ` <i>${rangeCaption()}</i>` : ""}`, [
      option({ value: "", label: "Не указана", selected: !bandNow, tip: measured ? {} : { text: "Отметьте цель на сцене: окно само измерит дистанцию." } }),
      ...bands.filter(m => m === bandNow || !empty(zones[m.band])).map(m => option({
        value: m.band, label: text(m, zones), selected: m === bandNow, num: m.value, tip: { text: m.note },
        attrs: `${modAttrs(m)} data-name="${esc(m.label)}"${far.short ? ` data-far="${esc(text(m, far))}"` : ""}`
      }))
    ].join(""), { size: "wide", title: "В ближнем бою — дистанция в упор, но модификатор ±0" })
    + (bandKey === "out" ? `<p class="wa-warn" id="atk-out-of-range">${rollIcon("warn", "#ff6b6b")}<span>Цель вне дальности: ${measured.edgeM} м при максимуме ${bandRng * 3} м (3×RNG)</span></p>` : "");
  })() : "";

  // ── Условные модификаторы боеприпаса (стр. 203) ──────────────────────────
  // «+10 против целей с душами», «+30 против псайкеров и демонов» и т.п.
  // Безусловно применять нельзя (зависит от цели), поэтому даём галочки —
  // и НЕ прячем в свёрнутый блок: их легко упустить, а они крупные.
  const ammoConds = (!isMelee && Array.isArray(ammoSys?.condMods)) ? ammoSys.condMods : [];
  const ammoCondHtml = ammoConds.map((c, i) => {
    const bits = [c.dmg ? `${signed(c.dmg)} урона` : "", ...(c.wp || []).map(k => WEAPON_PROPERTIES[k]?.label || k), c.note].filter(Boolean).join(", ");
    // Пункты без числовых эффектов — просто памятка, без галочки.
    return (!c.atk && !c.dmg && !(c.wp || []).length)
      ? `<p class="wa-note">${esc([c.label, c.note].filter(Boolean).join(": "))}</p>`
      : chip({ attrs: `class="atk-ammo-cond" data-idx="${i}" data-atk="${c.atk || 0}"`, name: c.label, num: c.atk ? signed(c.atk) : "", note: bits,
               title: `${loadedAmmo?.name ?? "Боеприпас"}${bits ? `: ${bits}` : ""}` });
  }).join("");
  // Бейдж препарата: показываем, если активные препараты меняют выбранную характеристику
  const drugCharMod  = actor.system.drugCharMods?.[charKey] ?? 0;

  // Свойства оружия — напоминание + чекбокс короткой дистанции + перезарядка
  const primitiveLost = unarmedLosesPrimitive(actor, item)
    || !!qualityEffects(item, ironGardenQuality(actor, item)).auto.losesPrimitive;
  const wpShown = visibleWeaponProps(wProps, { primitive: wp.primitive && !primitiveLost });
  const propsHtml = wpShown.map(p => {
    // wdbc-cy4z: показываем «/Y» только когда у ЭТОГО предмета реально задан
    // rating2 (p.rating2), а не когда свойство лишь СПОСОБНО его нести
    // (p.def.rating2) — Toxic/Haywire теперь тоже умеют rating2 (нестандартный
    // книжный урон), но у подавляющего большинства предметов он не задан, и
    // «Токсичное (1/0)» вместо «Токсичное (1)» было бы шумом для каждого из них.
    const r = p.def.rating ? ` (${p.rating ?? 0}${p.rating2 ? "/" + p.rating2 : ""})` : "";
    return `<abbr title="${esc(p.def.desc)}">${p.def.label}${r}</abbr>`;
  }).join(", ");
  // Тактическая карта (wdbc-8k0i): «Короткая дистанция» по половине Дальности
  // (устоявшееся правило Мельты/Рассеивания в WH40k-семействе систем) — авто-
  // галочка, но её всё ещё можно снять руками, если ситуация особая.
  const autoShortRange = !!(measured && !isMelee && gripRange > 0
    && measured.edgeM <= bandRng / 2);
  const shortRangeHtml = wantShortBox ? chip({
    attrs: `id="atk-shortrange" class="atk-mod-cb" data-value="${wp.scatter ? 10 : 0}"`, name: wp.scatter ? "Рассеивание вблизи" : "Мельта вблизи",
    num: wp.scatter ? "+10" : "", checked: autoShortRange,
    note: [wp.meltaShort ? "Мельта ×2 Проб." : "", wp.scatter ? "в упор +1d10, Избегание −20" : ""].filter(Boolean).join("; "),
    title: "Короткая дистанция / в упор: цель не дальше половины Дальности"
  }) : "";
  // Полосы дальности: у оружия свой список бонусов по дистанции (стр. 193-197).
  // Числовых порогов (min/max, м) у контента пока почти нигде нет — где их
  // авторы проставят, выбор подставится сам; иначе остаётся текстовая подсказка
  // с измеренной дистанцией ниже, а полосу игрок выбирает по описанию сам.
  const ownBands = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
  const autoBandIdx = measured
    ? ownBands.findIndex(b => b.min != null && b.max != null && measured.edgeM >= b.min && measured.edgeM <= b.max)
    : -1;
  const bandHtml = ownBands.length ? field("atk-band", "Бонус по дистанции", [
    option({ value: "-1", label: "Обычная — без бонусов", selected: autoBandIdx < 0 }),
    ...ownBands.map((b, i) => option({ value: String(i), label: b.label, selected: autoBandIdx === i, tip: { plus: [
      b.dice ? `+${b.dice}d10 урона` : "", b.dmg ? `+${b.dmg} урона` : "", b.pen ? `+${b.pen} Проб.` : ""].filter(Boolean).join("; ") } }))
  ].join(""), { size: "wide" }) : "";
  // Выключенное оружие (стр. 209-211): цепное/шоковое/силовое можно погасить
  // свободным действием, и полем Haywire — принудительно.
  const OFF_HINT = { chain: "−2 урона, −1 Проб., без Рвущего",
                     shock: "как примитивное, −2 урона",
                     power: sys.offProfile?.name ? `как «${sys.offProfile.name}»` : "как примитивное" };
  const canOff  = ["chain", "shock", "power"].includes(sys.weaponType);
  // В поле Дискорданта электрическое рукопашное выключено принудительно —
  // галочка стоит и не снимается (combat/attack.mjs держит то же самое).
  const fieldOff = fieldDisablesWeapon(actor, item);
  const offHtml = (isMelee && (canOff || fieldOff)) ? chip({
    attrs: 'id="atk-weaponoff"', name: "Оружие выключено", note: OFF_HINT[sys.weaponType] || "как примитивное",
    title: fieldOff ? "Поле Дискорданта" : "Погашено свободным действием или подавлено ЭМИ", checked: fieldOff, disabled: fieldOff
  }) : "";
  const maximalHtml = wantMaximal ? chip({
    attrs: 'id="atk-maximal"', name: "Максимальный режим", note: "RNG +10 м, +1d10 урона, +2 Проб., расход ×2, Перезарядка",
    title: "Максимальный режим: +10 RNG, +1d10 урона, +2 Проб., +2 к радиусу Взрыва, если он есть, ×2 расход, Перезарядка"
  }) + (masteryBlastChoice ? chip({
    attrs: 'id="atk-plasma-blast"', name: "Мастерство Плазмы", note: (Number(wp.blastRating) || 0) > 0 ? "+2 к радиусу Взрыва" : "Взрыв (2)",
    title: "Мастерство Плазмы: только в Максимальном режиме можно дать оружию ещё +2 к радиусу Взрыва; если Взрыва у оружия нет — оружие получает Взрыв (2), без надбавок Максимального режима и Таланта."
  }) : "") : "";
  // Спаренное (05-01): удвоить расход ради двух бросков — выбор стрелка, по умолчанию да.
  const twinVolleyHtml = (!isMelee && wp.extraHits === "twinLinked") ? chip({
    attrs: 'id="atk-twin-volley"', name: "Спаренный залп", note: "расход ×2, 2 броска, лучший", checked: true,
    title: "Книга: Спаренное может удвоить расход боеприпасов, чтобы сделать 2 броска атаки и выбрать один; если обе успешны — +1 попадание."
  }) : "";
  const rechargeWarnHtml = (!isMelee && sys.needsRecharge)
    ? warnHtml("Оружие на подзарядке — стрельба раз в 2 хода") : "";

  // Бесплатный выстрел Таланта (combat/free-shot.mjs): только Одиночный выстрел.
  // Прикрывающий Огонь — наоборот, только Короткая/Длинная очередь (combat/covering-fire.mjs).
  if (techniqueOpts.freeShot) {
    const keep = freeShotRofModes(techniqueOpts.freeShot);
    for (let i = rofModes.length - 1; i >= 0; i--) if (!keep.includes(rofModes[i].value)) rofModes.splice(i, 1);
  }
  const rofField = field("atk-rof", "Режим огня", rofModes.map((m, i) => option({
    value: m.value, label: [m.name, m.shots].filter(Boolean).join(", "), selected: !i, attrs: `data-bonus="${m.bonus}"`, num: isMelee ? null : m.bonus,
    tip: { ...whyParts(m.name, m.parts), text: m.text }
  })).join(""), { size: "wide", hidden: isMelee, attrs: rofModes.length > 1 ? "" : "disabled" });
  const fanningHtml = fanningActive ? `
    <label class="wa-field" title="${esc(fanningRofHint)}"><span class="wa-cap">${esc(fanningRofLabel)}</span>
      <input id="atk-fanning-rof" class="wa-val" type="number" min="2" max="${fanningRofMax}" value="${fanningRofMax}"/></label>` : "";
  // Широкая Очередь (стр. 35, wdbc-x1nz.2.53): «Короткой или Длинной Очередью
  // ...уменьшая RoF на 2 и накладывая −20 на Уклонение» — гейт мягкий (по
  // наличию ХОТЯ БЫ ОДНОЙ Очереди с базовым RoF ≥3, а не по выбранному режиму):
  // настоящая проверка «а её ли выбрали и хватает ли ей 3 RoF» — в
  // attack.mjs::_executeAttackRoll, там же, где читается rofMode.
  const wideBurstAvailable = !isMelee && ((sys.rof_semi || 0) >= 3 || (sys.rof_full || 0) >= 3);
  const wideBurstHtml = wideBurstAvailable ? chip({
    attrs: `id="atk-wide-burst" data-rof-semi="${Number(sys.rof_semi) || 0}" data-rof-full="${Number(sys.rof_full) || 0}"`, name: "Широкая Очередь",
    title: "Стр. 35: у выбранной Очереди (Короткой/Длинной, базовый RoF ≥3) RoF −2, расход патронов — по полному RoF, Уклонению цели от этой атаки −20."
  }) : "";
  // Двойной Выстрел (Талант Стрелка, rules/gunner-talents.mjs): галочка рядом с
  // Широкой Очередью — тот же блок «Режим атаки», отдельной проводки в разметку нет.
  // По Этим Координатам (Талант Стрелка): галочка запирает Избирательную атаку и обнуляет Прицеливание.
  const onThisMarkHtml = onThisMarkAvailable(actor, { isMelee }) ? chip({
    attrs: 'id="atk-on-this-mark"', name: "По Этим Координатам", note: "цель не видна: без прицела и Прицеливания",
    title: "По Этим Координатам: цель засечена только координатами (ауспекс, Mind Radiance) или по изображению союзника — стреляете без штрафов за невидимость, но выстрел не Избирательный и без бонуса Прицеливания."
  }) : "";
  const doubleTapHtml = doubleTapAvailable(actor, { isMelee, sys }) ? chip({
    attrs: 'id="atk-double-tap"', name: "Двойной Выстрел", note: "торс, потом голова; остальные — промахи",
    title: "Двойной Выстрел: у не-Избирательной Короткой/Длинной очереди 1-е попадание идёт в торс, 2-е — в голову, остальные — промахи. Порядок задан до Избеганий."
  }) : "";
  // Тесное помещение (стр. 36, wdbc-x1nz.2.63): комната ≤4×радиус взрыва —
  // решает ГМ на глаз (система не знает геометрии стен), тем же приёмом, что
  // «Заведомо безопасно» у Подавления. Показывается только Взрывному —
  // остальным оружиям книжный бонус не полагается.
  const confinedSpaceItem = wp.blastRating > 0 ? menuItem({
    key: "confined", attrs: 'id="atk-confined-space"', name: "Тесное помещение", note: "≤4×радиус взрыва",
    title: "Стр. 36: комната не больше 4×радиус взрыва. X Dmg — +1d10 урона и радиус ×1.5 (окр. вверх); E Dmg — Рвущее; Оглушающее — рейтинг +1. Решает МИ на глаз, геометрия стен системой не считается."
  }) : "";
  // Молот/Топор по лежащей или прижатой к стене цели (core.json, «Типы
  // Рукопашного Оружия»): «+1d10 Dmg и получает свойство Concussive(–1)/
  // Felling(2), или +1 к рейтингу, если оно уже имело это свойство».
  // «Лежащая» — статус Повержен цели, читается автоматически (см. proneMod
  // выше); «прижата к стене» система не отслеживает (нет геометрии стен, тот
  // же принцип, что у Тесного помещения выше) — решает ГМ галочкой.
  const meleeTypeBonusWeapon = isMelee && (sys.meleeCategory === "Молот" || sys.meleeCategory === "Топор");
  const targetAgainstWallItem = meleeTypeBonusWeapon ? menuItem({
    key: "wall", attrs: 'id="atk-target-against-wall"', name: "Цель прижата к стене", note: `+1d10 урона, ${sys.meleeCategory === "Молот" ? "Concussive" : "Felling"} +1`,
    title: "Типы Рукопашного Оружия: по лежащей или прижатой к стене цели Молот/Топор наносят +1d10 Dmg и получают Concussive/Felling (или +1 к рейтингу, если уже было). «Лежащая» цель определяется автоматически (Повержен); эта галочка — только для «прижата к стене», решает МИ на глаз."
  }) : "";
  // Упор Копья/Глефы (core.json, «Типы Рукопашного Оружия»): пеший персонаж
  // в стойке Частокол бьёт Свободной Атакой того, кто совершает по нему
  // Натиск, до его удара: +1d10 Dmg и T.b цели вместо своего S.b, если выше.
  // Сам момент Натиска система не ловит — Свободную Атаку игрок открывает сам,
  // а галочка считает урон.
  const braceAvailable = isMelee && (sys.meleeCategory === "Копьё" || sys.meleeCategory === "Глефа")
    && (actor.system.meleeStance === "rapidstrike") && !actor.system?.mount?.uuid;
  const braceItem = braceAvailable ? menuItem({
    key: "brace", attrs: 'id="atk-brace-charge"', name: "Упор против Натиска", note: "+1d10 урона, T.b цели вместо своего S.b",
    title: "Стойка Частокол: Свободная Атака по цели, которая совершает Натиск на персонажа, до её удара. +1d10 Dmg, урон от T.b цели вместо своего S.b, если он выше."
  }) : "";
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
  const rapierIgnoreRngHtml = rapierIgnoreRngAvailable ? chip({
    attrs: 'id="atk-rapier-ignore-rng"', name: "Рапира: без +1 RNG", note: "Избирательный Выпад +10",
    title: "Рапира, приём Выпад: игнорирует +1 к RNG этого приёма, вместо этого штраф Избирательной атаки этим Выпадом снижается на 10."
  }) : "";
  // Обход щита цели (стр. 240, пачка Г п.13, макет одобрен Сергеем 30.11):
  // «изнутри купола» — рукопашная Rng 0 или выстрел в рукопашной; «Выпад сквозь
  // Сквозной щит» — приём Выпад. −20 к попаданию считается ниже в thresholdParts,
  // +20 к Избеганию и пропуск щита — Код по ключу shieldBypass (rules/attack-shield-ui.mjs).
  // Функция: дальность рукопашной (meleeAttackerRange) считается ниже по файлу.
  const shieldBypassItems = () => {
    const bypass = shieldBypassOptions({ targetActor: attackCtx.targetActor, isMelee, meleeRange: meleeAttackerRange });
    const note = "цель +20 к Избеганию, щит не срабатывает";
    return [
      bypass.dome ? menuItem({ key: "bypass-dome", attrs: 'id="atk-bypass-dome"', name: "Изнутри купола", num: "−20", note,
        title: "Стр. 240: рукопашная атака с RNG 0 или выстрел в рукопашной. Атакующий знает о щите." }) : "",
      bypass.penetrating ? menuItem({ key: "bypass-pen", attrs: 'id="atk-bypass-pen"', name: "Выпад сквозь Сквозной щит", num: "−20", note,
        title: "Стр. 240: только приём Выпад. Атакующий знает о щите." }) : ""
    ];
  };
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
  const sabreSecondAttackHtml = sabreSecondAttackAvailable ? chip({
    attrs: 'id="atk-sabre-second-attack"', name: "Сабля: вторая атака", note: sabreSecondMode ? "без ОД, без +20" : "вместо +20 Верховой Атаки",
    checked: sabreSecondMode, disabled: sabreSecondMode,
    title: sabreSecondMode ? "Вторая атака Сабли после Верховой Атаки: без ОД и вне Лимита Атак, бонус +20 не действует, цель — другая."
      : "Сабля, Верховая Атака: отказаться от +20 этой Базы — взамен до конца Хода доступна вторая атака этой Саблей по другой цели, без ОД (кнопка на карточке атаки)."
  }) : "";
  // Кромсающее/fearsome 10-10, Оружие Наследия (wdbc-1rno.35, стр. 427),
  // второе предложение: «...может потратить Очко Бесчестия, чтобы бросить
  // ВМЕСТО ЭТОГО 1d10−2(мин.1)» вместо обычного 1d5+1 на Экстремальном Уроне.
  // Видна только при наличии Мутации и ≥1 Очка Бесчестия — трата случается
  // в attack.mjs, ОДНА на всю атаку, не за каждое попадание Очереди.
  const legacyCleavingHtml = (takenMutationNames(item).has("Кромсающее") && actorInfamyValue(actor) >= 1) ? chip({
    attrs: 'id="atk-legacy-cleaving"', name: "Кромсающее", note: "1d10−2 (мин.1) вместо 1d5+1, −1 Очко Бесчестия",
    title: "Кромсающее: при Экстремальном Уроне бросить 1d10−2(мин.1) вместо обычного 1d5+1, потратив 1 Очко Бесчестия."
  }) : "";
  // ── Стойка/База/Приём/Хват/Профиль — теперь выбираются прямо в диалоге ───
  // Тактическая карта (wdbc-8k0i): вид контакта — чисто информационно (нет
  // автоматических триггеров «Свободной Атаки», это ручная Реакция, стр. 12),
  // подсказывает игроку/ГМ, легален ли рукопашный Приём вообще.
  // Длина Оружия, правило 3 (wdbc-x1nz.2.67.1, стр. 39): Rng 8/9 создаёт
  // Базовый контакт «через клетку» — meleeAttackerRange здесь на основной
  // Хват + Приём «Стандартная» (не пересчитывается живьём при смене выбора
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
  const CONTACT = {
    deep:  ["Глубокий контакт", "Базы налагаются — как при переносе раненого"],
    reach: [`Контакт через оружие (${reachCells} кл.)`, `RNG ${meleeAttackerRange}: Базовый контакт через ${reachCells === 2 ? "две клетки" : "клетку"} (Длина Оружия, стр. 39)`],
    none:  ["Нет контакта с целью", "Базы не касаются — рукопашная может быть недоступна"]
  };
  const contactWarnHtml = CONTACT[contactDisplay] ? warnHtml(...CONTACT[contactDisplay]) : "";
  // Список из одного варианта выбирать не из чего: поле остаётся подписью.
  const CAPTIONS = { maneuver: "Приём", base: "База", stance: "Стойка", grip: "Хват", length: "Длина, RNG", profile: "Профиль" };
  const selectionHtml = Object.entries(selectionOptions(dyn0)).map(([key, options]) => field(`atk-${key}`, CAPTIONS[key], options, {
    size: key === "length" ? "short" : key === "profile" ? "wide" : "",
    title: key === "length" ? "Стр. 39: у оружия с диапазоном RNG длина атаки выбирается заново каждый раз" : ""
  })).join("");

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
  const rofOptions = list => list.map(o => option({ value: o.value, label: o.label })).join("");
  const rofData = list => `data-rof='${esc(JSON.stringify(list))}'`;
  const dualWieldHtml = dualCandidates.length ? field("atk-off-hand", "Вторая рука", [
      option({ value: "", label: "Не атакует" }),
      ...dualCandidates.map(it => {
        const { pair, reductions } = dualWieldMods(actor, item, it);
        return option({ value: it.id, label: it.name, attrs: rofData(offRofOptionsFor(it)), num: pair, tip: partMarks(reductions) });
      })
    ].join(""), { size: "wide", title: "Атаки с обеих рук — ОДНА атака, занимающая наибольшее действие из двух (стр. 62). Обе получают −20; Таланты ветки «Два оружия» этот штраф уменьшают." })
    + field("atk-off-rof", "Режим огня второй руки", rofOptions(offRofOptionsFor(dualCandidates[0])),
      { title: "Режим огня второй руки — по умолчанию Одиночный, первую руку не копирует (Огонь из Всех Орудий, стр. 62, wdbc-pb60)." })
    + (currentAiming !== "none" ? field("atk-aim-hand", "Прицеливание получает", [
      option({ value: "main", label: "Основная рука" }), option({ value: "off", label: "Вторая рука" }),
      hasPsalmOfGuidance(actor) && isCognisWeapon(item) ? option({ value: "both", label: `Обе, ${currentAiming === "full" ? 2 : 1} Когн.`,
        tip: { text: `Псалом Наставления: прицеливания можно совершать посреди атаки с нескольких рук — вторая рука (тоже Cognis) получает то же Прицеливание за ${currentAiming === "full" ? 2 : 1} Когниц. при броске.` } }) : ""
    ].join(""), { title: "Стр. 12, wdbc-x1nz.2.41: несколько атак одним действием — бонус Прицеливания получает только ОДНА из них, по выбору игрока." }) : "") : "";

  // Настройка Мощности (rules/power-setting.mjs): переключатель режима Усиление/Перегрузка. Режим лежит флагом
  // оружия, числа читает getModEffects при открытии окна — поэтому смена режима переоткрывает окно (как выбор прицела).
  // Паттерн Люций держит Перегрузку постоянно — переключателя нет (rules/power-setting.mjs).
  const hasPowerSettingNow = !isMelee && hasPowerSetting(item, installedMods) && !installedMods.some(m => m.system?.effects?.luciusTuning);
  const powerModeNow = powerModeOf(item);
  const powerModeHtml = hasPowerSettingNow ? field("atk-power-mode", "Настройка Мощности",
    Object.values(POWER_MODES).map(m => option({ value: m.key, label: m.label, selected: m.key === powerModeNow })).join(""),
    { size: "wide", title: "Настройка Мощности: режим переключается свободным действием. Усиление — Dmg+1, Pen+1, Надёжность−1, Surge (2); Перегрузка — Dmg+2, Pen+2, Надёжность−2, Surge (4)." }) : "";
  // Выпуск Батареи (Талант Оружейника, rules/batpack-dump.mjs): длинная очередь RoF 10, +1d10 Dmg, Storm(2),
  // −30 вне упора и рукопашной, после атаки оружие сломано.
  const batpackOn = batpackAvailable(actor, { item, isMelee, activeMods: installedMods });
  const batpackHtml = batpackOn ? chip({
    attrs: 'id="atk-batpack"', name: "Выпуск Батареи", note: "RoF 10, +1d10, Storm 2, −30 вне упора; оружие сломается",
    title: "Выпуск Батареи: длинная очередь RoF 10, +1d10 Dmg, Storm (2); −30 на всех дистанциях, кроме в упор и в рукопашной; расход зарядов не меньше 20 (умножается Surge, Twin-Linked, Maximal); после атаки оружие ломается — починка занимает смену работы."
  }) : "";
  // Полный Огонь (Талант Стрелка, rules/full-fire.mjs): два ствола одним нажатием. ОД платит основной выстрел,
  // Реакция — второй; оба −10. Не сочетается с «Обе руки» и с бесплатными выстрелами Талантов.
  const fullFireOpts = (techniqueOpts.freeShot || techniqueOpts.sabreSecondAttack)
    ? [] : fullFireOptions(actor, item, { startProfile, isMelee });
  const fullFireHtml = fullFireOpts.length ? field("atk-full-fire-with", "Полный Огонь", [
      option({ value: "", label: "Только этот ствол" }),
      ...fullFireOpts.map(o => option({ value: o.value, label: o.label, attrs: rofData(o.rof), num: FULL_FIRE_PENALTY, tip: { minus: "Тратит Реакцию; оба выстрела −10" } }))
    ].join(""), { size: "wide", title: "Полный Огонь: потратив Реакцию, стреляете сразу из двух стволов (винтовка и комби-подствольник; ладонь и запястье; тяжёлое и встроенное Тандемом). ОД идёт за основной выстрел, Реакция — за второй, оба выстрела −10." })
    + field("atk-full-fire-rof", "Режим огня второго ствола", rofOptions(fullFireOpts[0].rof),
      { title: "Режим огня второго ствола — по его собственной скорострельности." }) : "";

  // Мехадендриты в бою (rules/mechadendrites.mjs, Разобрать 2qtgp): сосредоточиться на дендритах
  // (Multiple Arms по их числу, весь Ход только они) или ударить одним за Реакцию сверх обычных атак.
  const dendriteModes = (techniqueOpts.freeShot || techniqueOpts.sabreSecondAttack) ? [] : dendriteAttackModes(actor, item);
  const focusOn = dendriteFocusActive(actor);
  const dendriteHtml = dendriteModes.length ? field("atk-dendrite-mode", "Мехадендрит", [
    option({ value: "", label: "Обычная атака", selected: !focusOn }),
    option({ value: "focus", label: `Сосредоточение (Multiple Arms ${mechadendriteCount(actor)})${focusOn ? " — уже в этот Ход" : ""}`, selected: focusOn,
      tip: { text: `Персонаж считается имеющим Multiple Arms (X), X = число мехадендритов (${mechadendriteCount(actor)}), и в этот Ход атакует только ими.` } }),
    option({ value: "reaction", label: "За Реакцию, сверх обычных атак", tip: { text: "Не тратит ОД и Лимит Атак, одним дендритом не чаще раза в Ход." } })
  ].join(""), { size: "wide" }) : "";

  // Не <form>: содержимое DialogV2 уже лежит внутри его собственной формы, а
  // вложенная форма недопустима — браузер её выбросит вместе с оформлением.
  // Сборка разметки вынесена в sheets/attack/markup.mjs (wdbc-uh56): второй
  // односторонний шов — значения только входят, наружу идёт одна строка.
  // Эмпат (Медуза): атаки медузы — тестом W, урон +бPR (rules/medusa-talents.mjs).
  const { presetChar, presetDmgBonus = 0 } = empathAttackPreset(actor, item);
  const content = buildAttackContent({
    actor,
    kit: { parts: kitParts.filter(Boolean), propsHtml, gearHtml },
    warnsHtml: warnsHtml(dyn0),
    staticWarnsHtml: rechargeWarnHtml + contactWarnHtml,
    fieldsHtml: selectionHtml + rofField + fanningHtml
      + field("atk-aim", "Избирательная атака", aimHtml, { size: isMelee ? "" : "wide", attrs: aimLocked ? "disabled" : "" })
      + mountHtml + vehicleSideHtml + distanceHtml + bandHtml + dualWieldHtml + fullFireHtml + dendriteHtml + sightHtml + powerModeHtml,
    wideBurst: wideBurstAvailable,
    duplet: !isMelee && dupletRecoil(sys) > 0 ? `Дуплет, оба ствола: Отдача (${dupletRecoil(sys)}) вместо (${Number(wp.recoilRating) || 0})` : "",
    chipsHtml: [offHtml, maximalHtml, twinVolleyHtml, shortRangeHtml, wideBurstHtml, doubleTapHtml, onThisMarkHtml, batpackHtml,
      rapierIgnoreRngHtml, sabreSecondAttackHtml, legacyCleavingHtml, vehicleRearChip, ammoCondHtml].join(""),
    talentsHtml: talentTogglesHtml(actor, item, { isMelee, wProps, sys }),
    effectsHtml: effectsHtml(dyn0),
    ruleMods: ruleMods.mods,
    rerolls: ruleRerolls.rerolls,
    charKey: presetChar || charKey,
    charSwapWhy,
    charVal,
    isMelee,
    menu: {
      common: modItems(commonMods, "common"),
      specific: modItems(specificMods, "specific"),
      special: [confinedSpaceItem, targetAgainstWallItem, braceItem, ...shieldBypassItems()].filter(Boolean)
    },
    autoHitAvailable,
    hateAttackAvailable,
    hateAttackSuccesses,
    changeRating: wp.changeRating,
    presetModifier,
    presetDmgBonus,
    autoCoverMod,
    saddle: attackerMount ? { value: autoMountRangedMod, note: mountRangedNote } : null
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
  // Fanning: «без бонусов от Прицеливания» — только в режиме Длинной
  // очереди, которую этот Талант и меняет (stanceKey/база и т.п. живут своей
  // жизнью, тут проверяется именно выбранный rofMode этого броска).
  // Меткое (Accurate, стр. 166): «Одиночные выстрелы этим оружием получают
  // удвоенный бонус от Прицеливания» — только rofMode==='single', не
  // задевает Длинную/Короткую очередь.
  // aiming — метка для Полного Огня: второй ствол Прицеливания не получает (attack/dialog.mjs).
  const aimingParts = f => {
    if (!aimingBonus || wp.noAim || (fanningActive && f.rofMode === "full")
      || techniqueOpts.freeShot === "hipShooting"   // Стрельба от Бедра: «не пользуясь прицелом»
      || f.onThisMark) return [];                   // По Этим Координатам: «не получают преимуществ Прицеливания»
    const plain = currentAiming === "half" ? 10 : 20;
    return [
      { label: currentAiming === "half" ? "Полу-прицеливание" : "Полное Прицеливание", value: plain },
      { label: "Двойной Хват", value: aimingBonus - plain },
      { label: "Меткое", value: (wp.accurate && f.rofMode === "single") ? aimingBonus : 0 }
    ].map(p => ({ ...p, aiming: true }));
  };
  // Выпуск Батареи всегда Длинная очередь: бонус режима — Длинной, даже если её варианта у оружия нет.
  const rofParts = f => {
    const dump = batpackOn && f.batpackDump;
    const mode = rofModes.find(m => m.value === (dump ? "full" : f.rofKey));
    return named("Режим огня", dump ? (mode?.bonus ?? -10) : f.rofBonus, mode?.parts);
  };
  // Парное оружие (wdbc-3jlm): −20 книги и скидки Талантов ветки по именам —
  // игрок видит, что это посчитала система и на сколько штраф убавили Таланты.
  const pairParts = off => {
    const { pair, reductions } = dualWieldMods(actor, item, off);
    return named("Парное оружие", pair, withCuts([{ label: "Обе руки", value: PAIR_PENALTY }], reductions));
  };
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
      { label: CHARACTERISTICS[f.char]?.abbr || f.char, row: "#atk-char-num", value: actor.system.characteristics[f.char]?.total ?? 0 },
      { label: "Бонус оружия",       value: sys.attackBonus || 0 },
      // «Все атаки стрелковым оружием, использующим эти профили, получают
      // штраф –10, который увеличивается до –20 для тяжелого оружия»
      // (core.json, «Безоружный Бой») — поле attackMod профиля «Ударить оружием».
      { label: "Стрелковое в рукопашной", value: Number(sel.prof?.attackMod) || 0 },
      { label: "Свойства оружия",    value: wp.attackMod || 0 },
      ...named("Модификации", modFx.attackMod, modFx.hitParts.any.map(p => ({ label: p.name, value: p.value }))),
      { label: "Качество",           value: qTestMod },
      ...named("Легион", legionFit.total, legionFit.parts),
      { label: "Неосновная рука",   value: offHandFit.value },
      ...named("Огрины", ogrynFit.total, ogrynFit.parts),
      ...named("Тренировка", weaponTraining.total, weaponTraining.parts),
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
      { label: "Обход щита цели", value: shieldBypassMod(f.shieldBypass, f.maneuverKey), off: f.shieldBypass === "dome" ? "bypass-dome" : "bypass-pen" },
      { label: "Рапира: игнорирует +1 RNG Выпада",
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
      { label: `Стойка цели: ${targetStanceDef?.label ?? ""}`, value: targetStanceMod },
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
      { label: "Усиление (Очки Бесчестия)", value: infamyBoostBonus(f.infamyBoost), row: "#infamy-boost-row" },
      ...sel.maneuverParts,
      ...sel.baseParts,
      { label: "Стойка",             value: sel.stanceBon },
      { label: "Боеприпас",          value: ammoAtkMod },
      { label: "Хват",               value: sel.gWs },
      ...aimingParts(f),
      // Прицелы с меткой «прицеливание» (weapon-mods, wdbc-1rno.5, находка
      // 12/12, стр. 198): «дают эффект только для атаки с использованием
      // Полу-/Полного Прицеливания» — только Коллиматорный Прицел реально
      // подключён (aimAttackMod), остальные упираются в отдельные пробелы
      // (wdbc-1rno.29/.31/.36/.37/.38).
      // Порты Авточувств (rules/autosense-jacks.mjs): прицел работает и без Прицеливания.
      ...((sightAiming(installedMods, currentAiming) === "none" || f.onThisMark) ? []
        : installedMods.map(m => ({ label: `${ruName(m)}, при Прицеливании`, value: Number(modFxOf(m).aimAttackMod) || 0 }))),
      // Команды и Шок (ruleAutoMods выше) — в базе, а не в modParts: как и в
      // диалоге броска навыка (actor-sheet.mjs), автоматические модификаторы
      // идут мимо ополовинивания штрафа галочек (halvePenalty).
      ...ruleAutoMods.autoMods.map(m => ({ label: m.label, value: m.value }))
    ];
    const modParts = [
      { label: "Доп. модификатор",     value: f.modifier, row: "#atk-modifier-row" },
      { label: "Укрытие",              value: f.coverMod, row: "#atk-cover-row" },
      ...named("Ситуативные", f.sitMods, f.sitParts),
      ...named("Боеприпас: условия", f.ammoMods, f.ammoSel.map(c => ({ label: c.label, value: Number(c.atk) || 0 }))),
      ...named("Спецправила", f.ruleMods, f.ruleParts),
      ...rofParts(f),
      { label: "Выпуск Батареи",       value: batpackOn
        ? batpackRangePenalty({ batpackOn: f.batpackDump, pointBlank: f.pointBlank, meleeShot: f.meleeShot }) : 0 },
      ...named("Избирательная атака", f.aimPenalty, aimPens.find(t => t.value === f.aimVal)?.parts),
      { label: "Верхом",               value: f.mountPenalty },
      // Штраф стрельбы с седла (wdbc-8nz6) — отдельная строка от "Верхом"
      // (f.mountPenalty — штраф Избирательной атаки по зоне пары): это два
      // разных мода одной верховой атаки, см. комментарий у readAttackForm.
      { label: "Штраф стрельбы с седла", value: f.mountRangedMod, row: "#atk-mount-ranged-row" },
      // Избирательная атака в Корму техники (wdbc-kp1o, стр. Ходовой п.9) —
      // отдельная строка от "Избирательная атака" выше (та зона тела/машины
      // тут не выбирается вовсе, это отдельный штраф за смену стороны брони).
      { label: "Избирательно в Корму", value: resolveVehicleSide(f).penalty },
      // Скрытые Сочленения (wdbc-x1nz.4) — см. targetHiddenJoints выше.
      // Можно снять постфактум кнопкой на карточке атаки (Common Lore(War)+0,
      // combat/hidden-joints.mjs) — тот же приём, что Горжет.
      { label: "Скрытые Сочленения цели", value: (isJointAim(f.aimVal) && targetHiddenJointsAt(JOINT_AIM_ARMOR_KEY[f.aimVal])) ? -10 : 0 },
      { label: "Атака всем телом",     value: f.extraBonus, off: "allout" },
      ...(f.dualWield ? pairParts(actor.items.get(f.offHandId)) : []),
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
    // wdbc-1rno.5: аттак-диалог больше не выбирает Прицеливание сам — attack/dialog.mjs использует их напрямую вместо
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
    warnsHtml,
    effectsHtml,
    selectionOptions,
    thresholdOf,
    thresholdParts,
    resolveSelectionSafe,
    resolveVehicleSide,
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
