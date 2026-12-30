// module/sheets/sheet-helpers.mjs

import { CHARACTERISTICS, APTITUDES, SKILL_RANKS } from "../constants/characteristics.mjs";
import { isEnunciation, enunciationQualifies, enunciationRow, hasEnunciationTalent } from "../rules/enunciation.mjs";
import { disorderTestMod } from "../constants/fear-tables.mjs";
import { infamyBuyGate, infamyBought, INFAMY_XP_COST, INFAMY_BUY_LIMIT } from "../rules/infamy-purchase.mjs";
import { isDendriteShield, hasTestudo } from "../rules/testudo.mjs";
import { hasJuryRigging, juryRiggedOriginal } from "../rules/jury-rigging.mjs";
import { severityTestMod, severityNote } from "../rules/disorder-severity.mjs";
import { LIMB_LOSS_KEYS, lostSidesLabel } from "../rules/limb-loss.mjs";
import { getHeldHand } from "../rules/hands.mjs";
import { ironGardenQuality } from "../rules/iron-garden.mjs";
import { withRulesCache } from "../rules/collect.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }              from "../constants/skills.mjs";
import { untrainedSpecChoices }                    from "../rules/skill-untrained.mjs";
import { SKILL_DESCRIPTIONS }                        from "../constants/skill-descriptions.mjs";
import { SKILL_SPECIALIZATIONS }                     from "../constants/skill-specializations.mjs";
import { skillActionOf }                             from "../constants/skill-actions.mjs";
import { SKILL_SPECIALTY_DESCRIPTIONS }               from "../constants/skill-specialty-descriptions.mjs";
import { WEAPON_CLASSES, DAMAGE_TYPES, weaponTypeLabel,
         DRUG_CATEGORIES, DRUG_DELIVERY,
         DRUG_CHAR_KEYS, WEAPON_MOD_GROUPS,
         ARMOR_MOD_GROUPS }                          from "../constants/items.mjs";
import { PSY_POWER_TYPES, PSY_ACTIONS, PSY_NATURES } from "../constants/psyker.mjs";
import { isAeldariRace }                             from "../apps/race-library.mjs";
import { shieldCoverageLabel, STANDARD_SHIELD_ZONES, shieldZonesOf, parseShieldZones } from "../combat/hand-shield.mjs";
import { getLegion, getChapter, buildChapterOptions,
         buildCultureLegionOptions, resolveCulture } from "../constants/legions.mjs";
import { TECH_ACTIONS, NOOSPHERE_ACTIONS } from "../constants/tech.mjs";
import { techTypeLabel } from "../rules/tech-miracle-data.mjs";
import { frameLitanyRatingMod } from "../rules/frames.mjs";
import { COIL_FATIGUE_COST } from "../rules/potentia-coil.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES, canHaveFocusDiscipline } from "../constants/disciplines.mjs";
import { effectiveFocusDisciplines, ownFocusDisciplines, grantedFocusDisciplines,
         activeFocusItem, psyFocusCandidates } from "../rules/psy-focus.mjs";
import { hasWarpLock, warpLockActive, warpLockGate, warpLockUses, WARP_LOCK_PERIOD, warpLockHourLabel } from "../rules/warp-lock.mjs";
import { hasWoundInReality, woundSustainSplit, woundFreeLimit, woundFreeToggleGate, WOUND_FREE_FLAG } from "../rules/wound-in-reality.mjs";
import { fluidWeaveTalent, fluidWeaveMax, fluidWeaveLeft, fluidWeaveGate, isFluidWeavePower,
         signatureTalent, signatureNames, signatureLimit, isSignaturePower,
         hasFastWeaving, fastWeavingLeft, FAST_WEAVING_POOL } from "../rules/psyker-talents.mjs";
import { implantMech }                               from "../constants/implant-mechanics.mjs";
import { TALENT_LIBRARY }                            from "../constants/talents-library.mjs";
import { charAptitudeSet, APTITUDES_TOTAL } from "../constants/advancement.mjs";
import { canClearJam }                                from "../combat/weapon-properties.mjs";
import { openingThreshold }                           from "../combat/attack-threshold.mjs";
import { isBraced, hasHeavyFire }                     from "../combat/brace-weapon.mjs";
import { ASPIRATION_TABLES } from "../constants/aspirations.mjs";
import { aspirationOptions, aspirationByKey, aspirationPickState } from "../apps/aspirations.mjs";
import { supportsInfoguard } from "../apps/infoguard.mjs";
import { gearRequiresWearing, isItemActive } from "../apps/effects.mjs";
import { runicWeaveStatus } from "../rules/runic-weave-status.mjs";
import { weaveNeedsVisibility } from "../rules/runic-weave-visibility.mjs";
import { RUNIC_WEAVE_POSITIONS } from "../constants/runic-weaves.mjs";
import { skitariiModuleSummary } from "../rules/skitarii-modules.mjs";
import { xpLogEntries } from "../apps/xp-log.mjs";
import { extendedTestRows } from "../rules/extended-test.mjs";
import { testTargetList } from "../rules/test-kind.mjs";

// Карта «полное имя таланта → тип (папка корбука)» + порядок типов — строится один
// раз. Используется для группировки талантов на листе по типам (стр. 62-105).
const TALENT_TYPE = (() => {
  const byName = new Map(); const order = new Map(); let i = 0;
  for (const t of TALENT_LIBRARY) {
    const folder = t.folder || "Прочие";
    if (!order.has(folder)) order.set(folder, i++);
    byName.set(t.name, folder);
  }
  return { byName, order };
})();
import { getModEffects, effectiveClipMax, getInstalledMods } from "../combat/weapon-mods.mjs";
import { onGunCarriage } from "../rules/launcher-mods.mjs";
import { modRange, modePen, modeDamage, modBalance, modReloadApCost } from "../rules/weapon-mod-mode.mjs";
import { integratedProfileOf, INTEGRATE_UI, BARREL_SWAP, barrelSwapOk } from "../rules/integrated-gun.mjs";
import { qualityEffects, armorQualityView, wornArmorQuality } from "../constants/quality.mjs";
import { armorFigureView } from "./armor-figure.mjs";
import { hasTwinMagazines, twinMagView }            from "../rules/twin-magazine.mjs";
import { ammoFitsWeapon }                           from "../rules/ammo-override.mjs";
import { _buildAmmoModString, shortLabel }           from "../helpers/utils.mjs";
import { SHIELD_STATUS }                             from "../constants/shields.mjs";
import { CONDITIONS_DEF, conditionLabel }            from "../constants/conditions.mjs";
import { isMirroredCondition, isMirrorClearable, mirrorHint } from "../rules/condition-mirrors.mjs";
import { aptBindingContext, entryAptitudeOverride } from "../rules/aptitude-binding.mjs";
import { skillAdvanceCat, advanceCatSource } from "../rules/advance-category.mjs";
import { missingMarkForPower } from "./tabs/psychic.mjs";
import { hasRuneMagic, runeLearnInfo } from "../rules/sigillite-runes.mjs";
import { mechadendritePorts, mechPortsView } from "../rules/mechadendrites.mjs";
import { buildBodyState, buildEcg, buildImplantsSvg, buildBodyLayers,
         implantCatColor }                          from "../constants/body-map.mjs";
import { VITALS, VITAL_MAX_STAGE, VITAL_TIME_FIELD, vitalEffectiveStage, vitalStageTime } from "../constants/vitals.mjs";
import { addictionItems, isAddictionUnsatisfied, addictionStatusLabel,
         addictionSubstanceLabel }                    from "../rules/addiction.mjs";
import { raceMatches }                               from "../rules/race.mjs";
import { ritualsContext }                            from "./tabs/rituals.mjs";
import { hasNavigationWarp, warpRoutesTabContext }   from "./tabs/warp-routes.mjs";
import { mergeAbilityItems, mergeAbilityEffects,
         abilityLabel }                              from "../rules/merge-abilities.mjs";
import { toggleParentId, toggleRows }                from "../rules/toggle-abilities.mjs";
import { isItemActivated }                         from "../rules/item-activation.mjs";
import { ruleFlags, ruleFlagLabels, ruleFlagCost, scriptAbilities, hasRuleFlag } from "../rules/flags.mjs";
import { sleepGraceDays, sleepNeededHours } from "../rules/squat-traits.mjs";
import { ALCHEM_MONSTER, ENDURING, alchemDoseLimit } from "../rules/replicant.mjs";
import { replicantBodyContext }                      from "../combat/replicant.mjs";
import { CAPABILITIES }                              from "../constants/capabilities.mjs";
import { capabilityAutoHint }                        from "../constants/capability-forms.mjs";
import { capabilityCostLabel, capabilityCostGate }   from "../combat/capability-cost.mjs";
import { scriptAbilityRow }                          from "../apps/mechanics.mjs";
import { parseRangeMeters, rangeVerdict }            from "../rules/psy-range.mjs";
import { measureTokens }                             from "../combat/tactical-map.mjs";
import { psyRatingFromTalents, psyRatingParts }      from "../rules/psyker.mjs";
import { brokenChainsPrBonus }                       from "../rules/wild-psyker-talents.mjs";
import { psySchools, searchKey }                     from "../rules/psy-schools.mjs";
import { shortSpecialty } from "../helpers/bi-name.mjs";
import { tipAttrs } from "../helpers/mod-text.mjs";
import { mechFormulaTotalSafe }                      from "../rules/mech-formula.mjs";
import { grappleOnlyHidden, isBiteName } from "../rules/integral-rating.mjs";
import { hasResilienceTalent } from "../rules/resilience-talents.mjs";
import { fistBalanceBonus } from "../rules/pugilist-talents.mjs";
import { isHookedUp, hookUpMinDose } from "../rules/drug-doses.mjs";
import { addictionTestParts, parseFrequency, readWithdrawalEntries, addictionRecords, withdrawalStatusLabel } from "../rules/drug-withdrawal.mjs";
import { hasOverclock } from "../rules/technomystic-talents.mjs";
import { hasApocryphaCoil, hasCloudCognition, hasMotiveEucharist } from "../rules/technomystic-resources.mjs";
import { diseaseVectors, vectorLabel } from "../rules/disease-infection.mjs";
import { isExpendableOrdnance, tracksMagazine } from "../rules/no-magazine.mjs";
import { hasInfiniteMagazine } from "../rules/ammo-free.mjs";
import { critPenaltyRows }                           from "../combat/crit-penalties.mjs";
import { canInfosight, canWarpSight }                from "../rules/sight-tiers.mjs";
import { cellularRow }                              from "../rules/psy-variant.mjs";
import { psyVariantRow }                            from "../rules/psy-variant-specs.mjs";
import "../apps/psy-variant-choice.mjs"; // кнопка «выбрать эффект» на листе (делегированный клик)
import "../apps/choir-consent-card.mjs"; // карточка «Зов в Психический Хор» (подмена CHOIR_CONSENT.prompt)
import "../apps/choir-wait-window.mjs"; // окно «Хор: ждём согласия» у Хормейстера (сигналы Кода)
import { LOGIS_FLAG, hasLogisInput, logisCap, logisTargetLine, logisTotal } from "../rules/logis-data.mjs";

// Определение всех Состояний листа — реестр constants/conditions.mjs
// (wdbc-w88h): label/desc/иконка/счётчик собраны там, здесь только реэкспорт
// под привычным именем (много мест листа читают его как CONDITIONS_DEF).
export { CONDITIONS_DEF };

// ── Навык ─────────────────────────────────────────────────────────────────────

/**
 * Подсказка к Навыку для тултипа наведения на вкладке ПОКАЗАТЕЛИ.
 *
 * Механическая шапка (Бросок/Основа/Склонность) — то, что система УЖЕ
 * проверенно знает про Навык: та же пара Характеристика+Склонность, что
 * решает цену покупки на вкладке РАЗВИТИЕ (aptitudeCat ниже). Ниже неё —
 * краткое книжное описание из SKILL_DESCRIPTIONS (Основная книга, стр.
 * 57-61, «ОПИСАНИЯ НАВЫКОВ»), собранное вручную по заголовкам отдельно на
 * каждый Навык — см. комментарий в constants/skill-descriptions.mjs, откуда
 * оно берётся, и почему автоматический разбор книжного HTML для этого не
 * годился (doombc-book-text-extraction).
 *
 * `rollLabel` — то, что раньше несло атрибут `title` («Бросок: …»): оба текста
 * сведены в один data-tooltip, чтобы не показывать на одном элементе сразу
 * два всплывающих окна — нативное по title и своё, Foundry-шное (см. вывод
 * ниже, откуда взят сам паттерн data-tooltip: horde-sheet.hbs, tab-social.hbs).
 * data-tooltip рендерится Foundry как sanitized HTML (TooltipManager,
 * foundry.utils.cleanHTML), поэтому `<br>` для переноса строки допустим.
 *
 * `specialty` (только для строк группового Навыка, см. вызов в buildGetData
 * ниже) — сырое `entry.specialty` с листа («Chymist»). Если для НЕЁ САМОЙ
 * нашлось описание в SKILL_SPECIALTY_DESCRIPTIONS[key] (wdbc-c0yf — книга
 * описывает каждую специализацию отдельным предложением, не только группу
 * целиком), тултип показывает именно его; иначе — как раньше, общее
 * описание группы из SKILL_DESCRIPTIONS. Так тултип на «Ремесло: Химик»
 * подсказывает химика, а не пересказ всей группы «Ремесло», и никогда не
 * остаётся пустым, если под конкретную специализацию текста ещё не набрано.
 */
function skillTip(key, def, rollLabel, specialty, mod = 0, charKey = def?.char) {
  if (!def) return "";
  // charKey — своя Характеристика записи группы (entry.char: Вождение (Корабль) —
  // Интеллект, Ремесло (Каллиграф) — Ловкость), та же, что берёт бросок и расчёт
  // Итога; иначе строка Корабля заявила бы Основу группы — Ловкость.
  const ch   = CHARACTERISTICS[charKey];
  const base = ch ? `${ch.label} (${ch.abbr})` : charKey;
  const apt2 = APTITUDES[def.apt2] || def.apt2;
  // Постоянный модификатор (wdbc-q4wb) виден в Итоге, но по одному числу не
  // понять, откуда оно — поэтому названо в тултипе, и только когда не ноль.
  const modStr = mod ? ` · Модификатор: ${mod > 0 ? "+" : ""}${mod}` : "";
  const head = `Бросок: ${rollLabel} · Основа: ${base} · Склонность: ${apt2}${modStr}`;
  const desc = (specialty && SKILL_SPECIALTY_DESCRIPTIONS[key]?.[specialty])
    || SKILL_DESCRIPTIONS[key];
  // Строка книги «Действие:» (skill-actions.mjs) — последней, отдельным абзацем.
  const action = skillActionOf(key, specialty);
  const body = [desc, action].filter(Boolean).join("<br><br>");
  return body ? `${head}<br><br>${body}` : head;
}

/**
 * Подсказка на заголовок плитки группового Навыка («Общие знания», «Ремесло»…).
 * Это сама группа, а не строка со специализацией: броска у неё нет, поэтому
 * шапка без «Бросок:» — только Основа и Склонность, а ниже общее описание
 * группы из SKILL_DESCRIPTIONS БЕЗ списка специализаций (у каждой строки
 * плитки свой тултип, см. skillTip). Основа группы — не всегда основа её
 * специализации: у Вождения своя Характеристика у каждой (Корабль — Интеллект,
 * остальные — Ловкость), у Ремесла — у отдельных. Поэтому группа, где свои
 * Характеристики у всех специализаций, Основу не называет вовсе, а где у части —
 * называет с оговоркой; точная Основа видна в тултипе самой строки.
 */
function groupTip(key, def) {
  const ch   = CHARACTERISTICS[def.char];
  const specs = SKILL_SPECIALIZATIONS[key] || [];
  const ownChar = specs.filter(s => s.char).length;
  const base = ownChar && ownChar === specs.length
    ? "своя у каждой специализации"
    : `${ch ? `${ch.label} (${ch.abbr})` : def.char}${ownChar ? " (у отдельных специализаций своя)" : ""}`;
  const apt2 = APTITUDES[def.apt2] || def.apt2;
  const head = `Основа: ${base} · Склонность: ${apt2}`;
  const body = [SKILL_DESCRIPTIONS[key], skillActionOf(key)].filter(Boolean).join("<br><br>");
  return body ? `${head}<br><br>${body}` : head;
}

function magazineLabel(item, effectiveMax = null) {
  if (hasInfiniteMagazine(item)) return "∞";
  const tracked = effectiveMax == null ? tracksMagazine(item) : effectiveMax > 0 && !isExpendableOrdnance(item);
  return tracked ? "" : "—";
}

// Уровень Навыка точками, как продвижения у Характеристик (макет «Б», 11.12):
// четыре точки, по одной на ступень Знает → Тренированное → Опытный → Ветеран.
const RANK_STEP = { knows: 1, trained: 2, veteran: 3, expert: 4 };
export function skillRankView(rank) {
  const r = rank || "untrained";
  const step = RANK_STEP[r] || 0;
  return { rank: r, untrained: step === 0, rankLabel: SKILL_RANKS[r]?.label ?? "",
    rankPips: [1, 2, 3, 4].map(i => ({ on: i <= step })) };
}

export function buildSkillDisplay(key, system) {
  const def = SKILLS_DEF[key];
  const sk  = system.skills?.[key] || {};
  const mod = Number(sk.mod) || 0;
  return { key, label: def.label, total: sk.total ?? -20, ...skillRankView(sk.rank),
    mod, tip: skillTip(key, def, def.label, undefined, mod) };
}

// ── Данные щитов ──────────────────────────────────────────────────────────────

export function buildShieldData(actor) {
  // Собираем щиты из двух источников: предметы forcefield (state в system.*) и
  // импланты со встроенным дефлектором (state в system.shield.*, напр. Боевые Латы).
  const sources = [];
  for (const i of actor.items.contents) {
    if (i.type === "forcefield") sources.push({ item: i, s: i.system });
    else if (i.type === "implant" && i.system.shield?.enabled)
      sources.push({ item: i, s: i.system.shield });
  }
  const allShields = sources.map(({ item: i, s }) => {
    const status = SHIELD_STATUS[s.status] || SHIELD_STATUS.inactive;
    return {
      id:                i.id,
      name:              i.name,
      shieldNature:      s.shieldNature       || "technological",
      shieldType:        s.shieldType         || "dome",
      ratingMin:         s.ratingMin          ?? 0,
      ratingMax:         s.ratingMax          ?? 0,
      overloadThreshold: s.overloadThreshold  ?? 0,
      isSpecialRating:   s.isSpecialRating    || false,
      currentRating:     s.currentRating      ?? 0,
      equipped:          s.equipped           || false,
      status:            s.status             || "inactive",
      statusKey:         s.status             || "inactive",
      statusLabel:       status.label,
      statusIcon:        status.icon,
      statusCss:         status.css,
      needsRepair:       (s.status === "overloaded" || s.status === "damaged"),
      weight:            s.weight             ?? (i.system.weight ?? 0),
      quality:           s.quality            || i.system.quality || "common",
      stored:            !!i.system.stored,
      // Щит «в руку» (Руническая Перчатка, стр. 242): флаг shieldHand задан только у таких
      // щитов — по нему и показывается выбор руки (rules/shield-gates.mjs::handShieldCovers).
      hand:              i.flags?.["warhammer-dbc"]?.shieldHand ?? null
    };
  });

  const activeRaw    = allShields.find(s => s.equipped && s.status === "active");
  const activeShield = activeRaw
    // Перегрузка — бросок ≤ порога (damage.mjs), не Рейтинг+порог: «Бой» показывал 60 у поля 50/10 (отчёт игроков 25.12).
    ? { ...activeRaw, overloadMax: activeRaw.overloadThreshold }
    : null;

  const inactiveShields = allShields.filter(s => s.status === "inactive");

  return { gearForcefields: allShields, activeShield, inactiveShields };
}

// ── Сводка специальных эффектов препарата ─────────────────────────────────────

function _buildSpecialSummary(sys) {
  const fx    = sys.specialEffects || {};
  const lines = [];

  if (fx.removesBleedingLevels > 0)
    lines.push(`🩸 Снимает ${fx.removesBleedingLevels} ур. Кровотечения`);
  if (fx.removesFatigueLevels > 0)
    lines.push(`😓 Снимает ${fx.removesFatigueLevels} ур. Усталости`);
  if (fx.removesWounds > 0)
    lines.push(`❤️ Снимает ${fx.removesWounds} Ран`);
  if (fx.healsWoundsPerRound)
    lines.push(`❤️ Лечит ${fx.healsWoundsPerRound} Ран/раунд`);
  if (fx.removesCondition)
    lines.push(`Снимает: ${conditionLabel(fx.removesCondition)}`);
  if (fx.grantsCondition)
    lines.push(`🔴 Накладывает: ${conditionLabel(fx.grantsCondition)}`);
  if (fx.immuneToPoisons)
    lines.push(`🛡️ Иммунитет к ядам`);
  if (fx.bonusVsPoisons && fx.bonusVsPoisons !== 0)
    lines.push(`🛡️ Бонус против ядов: +${fx.bonusVsPoisons}`);
  if (fx.counteractsDrugs)
    lines.push(`🔄 Нейтрализует активные препараты`);
  if (fx.removesRadiation)
    lines.push(`☢️ Снимает радиацию`);
  if (fx.reduceDamageOnHit && fx.reduceDamageOnHit !== 0)
    lines.push(`🛡️ Уменьш. урон: −${fx.reduceDamageOnHit}`);
  if (fx.noSleepNeeded)
    lines.push(`💡 Не нужен сон`);
  if (fx.noFatigueFromMarch)
    lines.push(`🥾 Нет Усталости от марша`);
  if (fx.customEffect)
    lines.push(`📌 ${fx.customEffect}`);

  return lines;
}

// ── Сводка специальных эффектов ПОСТ-эффекта ─────────────────────────────────

function _buildAfterSpecialSummary(sys) {
  const fx    = sys.afterEffectSpecial || {};
  const lines = [];

  if (fx.removesBleedingLevels > 0)
    lines.push(`🩸 Снимает ${fx.removesBleedingLevels} ур. Кровотечения`);
  if (fx.removesFatigueLevels > 0)
    lines.push(`😓 Снимает ${fx.removesFatigueLevels} ур. Усталости`);
  if (fx.removesWounds > 0)
    lines.push(`❤️ Снимает ${fx.removesWounds} Ран`);
  if (fx.grantsCondition) {
    const lvl = fx.grantsConditionLevel ?? 1;
    lines.push(`🔴 Накладывает${lvl > 1 ? ` ${lvl} ур.` : ""}: ${conditionLabel(fx.grantsCondition)}`);
  }
  if (fx.customEffect)
    lines.push(`📌 ${fx.customEffect}`);

  return lines;
}

// ── Строка модификаторов характеристик ───────────────────────────────────────

function _buildStatModsDisplay(statMods) {
  const parts = [];
  for (const [k, v] of Object.entries(statMods || {})) {
    if (v && v !== 0) {
      parts.push(`${DRUG_CHAR_KEYS[k] ?? k} ${v > 0 ? "+" : ""}${v}`);
    }
  }
  return parts.join(", ");
}

// ── Данные одного препарата ───────────────────────────────────────────────────

function _buildDrugData(item) {
  const s = item.system;

  const isAfterEffect = (s.activeEffect?.isActive && s.activeEffect?.isAfterEffect) || false;

  // Модификаторы для текущего режима (основной или пост)
  const currentStatMods = isAfterEffect
    ? (s.afterEffectStatMods || {})
    : (s.statMods || {});

  return {
    id:              item.id,
    name:            item.name,
    drugCategory:    s.drugCategory     || "medicine",
    categoryLabel:   DRUG_CATEGORIES[s.drugCategory] ?? s.drugCategory,
    deliveryMethod:  s.deliveryMethod   || "injection",
    deliveryLabel:   DRUG_DELIVERY[s.deliveryMethod] ?? s.deliveryMethod,
    quantity:        s.quantity         ?? 0,
    weight:          s.weight           ?? 0,
    totalWeight:     Math.round((s.weight || 0) * (s.quantity || 0) * 100) / 100,
    stored:          !!s.stored,
    duration:        s.duration         || "",
    // Основной эффект
    effect:          s.effect           || "",
    statMods:        s.statMods         || {},
    statModsDisplay: _buildStatModsDisplay(currentStatMods),
    specialEffects:  s.specialEffects   || {},
    specialSummary:  isAfterEffect
      ? _buildAfterSpecialSummary(s)
      : _buildSpecialSummary(s),
    // Пост-эффект
    hasAfterEffect:         s.hasAfterEffect           || false,
    afterEffect:            s.afterEffect              || "",
    afterEffectDice:        s.afterEffectDice          || "",
    afterEffectStatMods:    s.afterEffectStatMods      || {},
    afterEffectSpecial:     s.afterEffectSpecial       || {},
    // Состояние активности
    isActive:        s.activeEffect?.isActive          || false,
    isAfterEffect:   isAfterEffect,
    isAfterActive:   isAfterEffect,
    roundsRemaining: s.activeEffect?.roundsRemaining   || 0,
    // Активный урон в характеристику (во время пост-эффекта)
    charDamageDisplay: (isAfterEffect && s.activeEffect?.charDamageStat && (s.activeEffect?.charDamageAmount || 0) > 0)
      ? `${CHARACTERISTICS[s.activeEffect.charDamageStat]?.abbr ?? s.activeEffect.charDamageStat.toUpperCase()} −${s.activeEffect.charDamageAmount}`
      : "",
    // Зависимость
    addiction:           s.addiction                       || {},
    hasAddiction:        s.addiction?.hasAddiction         || false,
    addictionTestChar:   (s.addiction?.testChar || "t").toLowerCase(),
    addictionTestMod:    s.addiction?.testMod ?? 0,
    // Яды
    poisonVector:    s.poisonVector     || [],
    poisonTestChar:  s.poisonTestChar   || "t",
    poisonTestMod:   s.poisonTestMod    || 0,
    poisonEffect:    s.poisonEffect     || ""
  };
}

// ── Активные состояния для отображения ───────────────────────────────────────

function _buildActiveConditions(system, actor = null) {
  const conds  = system.conditions || {};
  const result = [];

  for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
    if (!conds[key]) continue;
    result.push({
      key,
      label:    def.label,
      icon:     def.icon,
      svg:      def.svg,
      color:    def.color,
      css:      def.css,
      hasLevel: def.hasLevel,
      level:    def.hasLevel && def.levelField ? (conds[def.levelField] ?? 0) : null,
      // Подсказка тега = общее описание Состояния + то, ЧЕМ оно поднято прямо
      // сейчас (wdbc-5uae.2): «Аватар Резни — Кхарн», «Проклятая Метка
      // (Кхорн)», «вид: форсированный». Нагрузка при этом остаётся у своего
      // правила — сюда приходит только готовая строка (rules/condition-
      // mirrors.mjs::mirrorHint), второго места правды не заводится.
      // Потеря конечностей — какая сторона (wdbc-x1nz.2.100): «Стороны: П. и Л.».
      desc:     [def.desc || "", actor ? mirrorHint(actor, key) : "",
                 LIMB_LOSS_KEYS.includes(key) && lostSidesLabel(system, key) ? `Стороны: ${lostSidesLabel(system, key)}.` : ""]
                .filter(Boolean).join(" "),
      // Показывать ли крестик «снять» (wdbc-5uae). Раньше единственное
      // исключение — «Усталость» — было зашито прямо в шаблон условием по
      // ключу; теперь шаблон спрашивает данные, и исключений стало три класса:
      //  — «Усталость»: зеркало счётчика с вкладки ТЕЛО, крестик там бессилен;
      //  — метка, живущая на ПРЕДМЕТЕ («Щит поднят»): снимается своей кнопкой,
      //    патчем актора её не достать;
      //  — всё остальное снимается как снималось.
      // Крестик, который ничего не делает, хуже отсутствующего.
      removable: key !== "fatigued" && (!isMirroredCondition(key) || isMirrorClearable(key))
    });
  }

  return result;
}

// ── Зависимости: собираем список препаратов с зависимостью ───────────────────
// Показываем только те, у которых hasAddiction === true
// (независимо от того, активен ли сейчас препарат)

function _buildAddictions(allItems, alchem = false, actor = null) {
  const result = [];
  const now = (typeof game !== "undefined" ? game.time?.worldTime : null) ?? 0;
  const entries = readWithdrawalEntries(actor);

  // В панель «Зависимости» попадают только ФАКТИЧЕСКИЕ зависимости персонажа —
  // записи флага актора (task-9717): зависимость от уже удалённого препарата
  // остаётся в списке, кнопки работают по ключу, а не по id предмета.
  for (const { key, name, item, add } of addictionRecords(allItems, entries)) {
    const testCharKey   = (add.testChar || "t").toLowerCase();
    const testCharUpper = testCharKey.toUpperCase();
    const testMod       = add.testMod ?? 0;

    result.push({
      key,
      id:           item?.id ?? "",
      name,
      drugCategory: item?.system?.drugCategory || "medicine",
      testCharKey:  testCharKey,
      testChar:     testCharUpper,
      testMod:      testMod,
      // «Т+40 / W+50» — комбинированный тест Зависимости одним ярлыком (wdbc-gyqf2).
      testLabel:    addictionTestParts(add).map(p =>
        `${CHARACTERISTICS[p.charKey]?.abbr ?? p.charKey.toUpperCase()}${p.mod > 0 ? "+" : ""}${p.mod || ""}`).join(" / "),
      // Где сейчас зависимость: «до штрафа: 3ч» / «штраф идёт (2-й период); тест на срыв открыт: −50».
      withdrawal:   withdrawalStatusLabel(entries[key], parseFrequency(add.frequency), now, add.breakMod),
      frequency:    add.frequency || "",
      penalty:      add.penalty   || "",
      // Alchem Monster (Репликант): недельный лимит ×2 — rules/replicant.mjs.
      minDose:      alchemDoseLimit(isHookedUp(item) ? hookUpMinDose(add.minDose) : add.minDose, alchem),
      minDoseAlchem: alchem && (add.minDose || 0) > 0,
      isAddicted:   true
    });
  }

  return result;
}

// ── Основные данные листа персонажа ──────────────────────────────────────────

// Бог у Мутации — ключ, у Таланта — подпись, но у части Талантов Дредноутов тоже ключ.
const GOD_LABEL = { khorne: "Кхорн", slaanesh: "Слаанеш", nurgle: "Нургл", tzeentch: "Тзинч", undivided: "Неделимый" };

/** Строка Таланта по склейке одноимённых предметов (rules/merge-abilities.mjs). */
export function talentRowView(g, allItems) {
  const i  = g.first;
  const e  = mergeAbilityEffects(g.items);
  const fx = [];
  for (const [stat, value] of Object.entries(e.charBonus))
    fx.push(`💪 ${value > 0 ? "+" : ""}${value} к ${(CHARACTERISTICS[stat]?.abbr ?? stat)}`);
  if (e.initMod)    fx.push(`⚡ ${e.initMod > 0 ? "+" : ""}${e.initMod} Иниц.`);
  if (e.fearRating) fx.push(`😱 Страх ${e.fearRating}`);
  return {
    id:             g.id,
    // Рейтинг у Талантов своей колонки не имеет (в отличие от Черт), поэтому
    // и он, и специализации живут в подписи.
    name:           abilityLabel(g),
    tier:           i.system.tier || 1,
    god:            GOD_LABEL[i.system.god] || i.system.god || "",
    specialization: g.specs.join(", "),
    requirement:    i.system.requirement || "",
    aptitudes:      (i.system.aptitudes || []).map(k => APTITUDES[k] ?? k).join(", "),
    effectSummary:  fx.join(" · "),
    benefit:        i.system.benefit || i.system.description || "",
    // Тип (папка корбука) ищется по имени как его записал источник: в
    // библиотеке имя лежит целиком, вместе с «(X)».
    typeGroup:      TALENT_TYPE.byName.get(i.name) || "Прочие",
    toggles:        toggleRows(allItems, i),
    // Ручной тумблер Таланта (Солипсизм): флаг manualToggle в паке включает
    // кнопку в строке, manualOff — «Талант сейчас не действует» (effects.mjs).
    // Предмет у игрока — снимок: флаг из пака к нему мог не доехать («Обновить мир» флаги не
    // переносит), поэтому Солипсизм узнаётся ещё и по имени.
    manualToggle:   !!i.flags?.["warhammer-dbc"]?.manualToggle || /solipsism|солипсизм/i.test(String(i.name ?? "")),
    manualOff:      !!i.flags?.["warhammer-dbc"]?.manualOff,
    manualItemId:   i.id,
    // Включён «до конца боя или сцены» (rules/item-activation.mjs) — метка в
    // строке, нажатие выключает раньше срока.
    activated:      isItemActivated(i)
  };
}

/** Строка Черты, так же. */
export function traitRowView(g, allItems) {
  const e  = mergeAbilityEffects(g.items);
  const fx = [];
  for (const [stat, value] of Object.entries(e.charBonus))
    fx.push(`💪 ${value > 0 ? "+" : ""}${value} к ${(CHARACTERISTICS[stat]?.abbr ?? stat)}`);
  if (e.armourAll)  fx.push(`🛡️ +${e.armourAll} AP`);
  if (e.fearRating) fx.push(`😱 Страх ${e.fearRating}`);
  if (e.sizeMod)    fx.push(`📏 Размер ${e.sizeMod > 0 ? "+" : ""}${e.sizeMod}`);

  return {
    id:            g.id,
    // У Черты рейтинг показывает своя колонка, поэтому в подписи остаются
    // только имя и специализации (у Черт схемы их нет, но имя бывает общим).
    name:          g.specs.length ? `${g.baseName} (${g.specs.join(", ")})` : g.baseName,
    ratingDisplay: g.ratingText,
    effectSummary: fx.join(" · "),
    benefit:       g.first.system.benefit || "",
    toggles:       toggleRows(allItems, g.first)
  };
}

/**
 * Контекст листа. Одна сборка правил на весь рендер (wdbc-4a92): по ходу
 * сборки hasRuneMagic, Фокусы и прочие читатели спрашивают collectRules у
 * того же актора по нескольку раз — без кэша каждый раз заново (замер: 0,65
 * мс против 0,18 мс даже у пустого персонажа). Кэш живёт ровно этот вызов;
 * контекст листа актора не меняет, поэтому устареть ему не на чем.
 */
export function buildGetData(actor) {
  return withRulesCache(() => buildGetDataUncached(actor));
}

function buildGetDataUncached(actor) {
  const system   = actor.system;
  const allItems = actor.items.contents;

  const context = {};
  context.system          = system;
  context.characteristics = CHARACTERISTICS;

  // ── Навыки ────────────────────────────────────────────────────────────────
  // Четыре колонки вместо двух — базовые Навыки почти все умещаются в один
  // экран без прокрутки. Размер колонки почти ровный (21 Навык → 6/5/5/5),
  // остаток уходит в первые колонки.
  const skillKeys    = Object.keys(SKILLS_DEF);
  const SKILL_COLS    = 4;
  const skillColBase = Math.floor(skillKeys.length / SKILL_COLS);
  const skillColRem  = skillKeys.length % SKILL_COLS;
  const skillCols = [];
  for (let c = 0, idx = 0; c < SKILL_COLS; c++) {
    const size = skillColBase + (c < skillColRem ? 1 : 0);
    skillCols.push(skillKeys.slice(idx, idx + size).map(k => buildSkillDisplay(k, system)));
    idx += size;
  }
  [context.skillsCol1, context.skillsCol2, context.skillsCol3, context.skillsCol4] = skillCols;

  // Групповые навыки (Знания/Языки/Ремёсла и т.п.) — своя плитка на каждую
  // группу (заголовок + список специализаций), а не одна общая колонка со
  // сплошным перечнем: пустые группы вовсе не рисуются. Порядок плиток — по
  // GROUP_SKILLS_DEF, а не по порядку ключей в system.groupSkills (тот зависит
  // от того, в каком порядке специализации заводились на листе).
  context.skillGroupBoxes = [];
  for (const [groupKey, def] of Object.entries(GROUP_SKILLS_DEF)) {
    const entries = Array.isArray(system.groupSkills?.[groupKey]) ? system.groupSkills[groupKey] : [];
    // Пустая группа — плитка «Бросить неизученным…», если есть что бросить (Сергей 26.12, 6А).
    if (!entries.length && (def.cannotUntrained || !untrainedSpecChoices(actor, groupKey).length)) continue;
    context.skillGroupBoxes.push({
      groupKey,
      empty: !entries.length,
      label: def.label,
      tip:   groupTip(groupKey, def),
      // Список «бросить неизученным» под заголовком плитки (просьба Сергея 25.12).
      cannotUntrained: !!def.cannotUntrained,
      untrained: def.cannotUntrained ? [] : untrainedSpecChoices(actor, groupKey).map(c => ({
        specKey: c.specKey, name: c.label.slice(def.label.length + 2), total: c.total })),
      untrainedBonus: system.groupSkillUntrainedBonus?.[groupKey] ?? -20,
      entries: entries.map((entry, idx) => ({
        entryIndex: idx,
        specialty:  shortSpecialty(entry.specialty),   // полное имя — в подсказке строки
        total:      entry.total ?? -20,
        ...skillRankView(entry.rank),
        mod:        Number(entry.mod) || 0,
        tip:        skillTip(groupKey, def, `${def.label}: ${entry.specialty}`, entry.specialty, Number(entry.mod) || 0, entry.char || def.char)
      }))
    });
  }

  // Расширенные тесты (стр. 25, wdbc-nysl) — панель на вкладке ПОКАЗАТЕЛИ.
  // testTargets — общий список Навык/Характеристика для селекта КАЖДОЙ строки
  // (какой Навык/Характеристику подставить при «Переоткрыть» — его можно
  // сменить прямо тут, книга не требует одного и того же Навыка на все
  // броски Расширенного). Групповые (специализации) сюда намеренно не
  // входят — их выбор через dataset groupKey/index, отдельный от плоского
  // testKey "skill:<key>"/"char:<key>", усложнил бы селектор ради редкого
  // случая (расширенный тест почти всегда на базовом Навыке или Характеристике).
  const testTargets = testTargetList();
  // Банк, набитый ДО появления testKey (wdbc-nysl), своей цели не помнит.
  // Без плашки-заглушки браузер пометил бы первый <option> списка, и
  // «Переоткрыть» молча бросило бы чужой Навык; с пустым значением
  // onExtendedTestReroll честно выходит и ждёт выбора игрока.
  context.extendedTests = extendedTestRows(actor.getFlag("warhammer-dbc", "extendedTests")).map(row => ({
    ...row,
    targets: row.testKey
      ? testTargets.map(t => ({ ...t, selected: t.value === row.testKey }))
      : [{ value: "", label: "— выберите тест —", selected: true }, ...testTargets]
  }));

  const _skApts = charAptitudeSet(system.aptitudes);
  context.skillsAdvance = Object.entries(SKILLS_DEF).map(([key, def]) => {
    const sk = system.skills?.[key] || {};
    return {
      key, label: def.label,
      char:  CHARACTERISTICS[def.char]?.abbr ?? def.char,
      rank:  sk.rank  ?? "untrained",
      grantedRank: sk.grantedRank ?? "untrained",
      // Помечен ли текущий уровень как выданный архетипом/расой (кнопка ★).
      isGranted: (sk.grantedRank ?? "untrained") !== "untrained",
      total: sk.total ?? -20,
      cost:  sk.cost  ?? 0,
      // Цена вписана руками (wdbc-rcr9) — см. chars в character-context.mjs.
      costManual: !!sk.costManual,
      // Общая с ценой точка расчёта (wdbc-gafj) — см. chars в
      // character-context.mjs.
      aptCat: skillAdvanceCat(actor, def, { skillKey: key }, _skApts),
      aptSourceText: advanceCatSource(actor, "skill", key)?.text ?? "",
      // Привязка Склонностей (wdbc-1pvq): что показать в подсказке и надо ли
      // пометить строку как переопределённую. Кликом по значку Д/Н/В её
      // меняют — отдельной колонки под это нет намеренно, вкладка и так
      // плотная.
      ...aptBindingContext(actor, "skill", key, [def.char, def.apt2], a => APTITUDES[a] || a)
    };
  });

  const GS_CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
  context.groupSkillsAdvance = Object.entries(GROUP_SKILLS_DEF).map(([groupKey, def]) => {
    const entries = system.groupSkills?.[groupKey] ?? [];
    // Только Ремесло (trade) позволяет выбирать базовую характеристику у каждого спец-навыка.
    const selectable = groupKey === "trade";
    return {
      groupKey, label: def.label, selectable,
      char: CHARACTERISTICS[def.char]?.abbr ?? def.char,
      // Отношение группы к склонностям (стр. 24) — по [char группы, apt2].
      // Общие знания и Ремесло всегда Дружественные (стр. 58, 61).
      alwaysAlly: !!def.alwaysAlly,
      aptCat: skillAdvanceCat(actor, def, { group: groupKey }, _skApts),
      aptSourceText: advanceCatSource(actor, "group", groupKey)?.text ?? "",
      // Привязку Группы целиком тоже можно менять (wdbc-fzbu) — значок в
      // заголовке группы такая же кнопка, как у обычного Навыка.
      ...aptBindingContext(actor, "skill", groupKey, [def.char, def.apt2], a => APTITUDES[a] || a),
      entries: entries.map((e, i) => {
        const charKey  = e.char || def.char;
        // Своя привязка специализации сильнее записи по ключу Группы: у
        // «Навигация (Варп)» она Воля, а не Интеллект группы (wdbc-fzbu).
        const entryApts = entryAptitudeOverride(e);
        return {
          ...e, index: i, groupKey,
          charAbbr: CHARACTERISTICS[charKey]?.abbr ?? charKey,
          grantedRank: e.grantedRank ?? "untrained",
          isGranted: (e.grantedRank ?? "untrained") !== "untrained",
          aptCat: skillAdvanceCat(actor, def,
            { group: groupKey, specialty: e.specialty, entryChar: charKey, entryApts }, _skApts),
          aptSourceText: advanceCatSource(actor, "group", groupKey,
            { specialty: e.specialty })?.text ?? "",
          ...aptBindingContext(actor, "skill", groupKey, [charKey, def.apt2],
            a => APTITUDES[a] || a, entryApts),
          // Своя область у строки специализации: обработчик листа должен
          // писать привязку В ЗАПИСЬ, а не по ключу Группы (иначе правка одной
          // специализации накрыла бы все остальные — тот самый случай, из-за
          // которого тикет и заведён).
          aptScope: "groupEntry",
          charOptions: GS_CHAR_KEYS.map(k => ({
            key: k, abbr: CHARACTERISTICS[k]?.abbr ?? k.toUpperCase(), selected: k === charKey
          }))
        };
      })
    };
  });

  // ── Боевые оружия ─────────────────────────────────────────────────────────
  // Укус (X) — только приём Борьбы, пока нет второго укуса (wdbc-o368c).
  const equippedWeapons = allItems.filter(i => i.type === "weapon" && i.system.equipped
    && !grappleOnlyHidden(i, allItems, isBiteName));

  const makeCombatWeapon = (i) => {
    const s     = i.system;
    const melee = s.weaponClass === "melee" || s.weaponClass === "thrown";

    const compatAmmo = melee ? [] : allItems
      .filter(item => ammoFitsWeapon(item, i))
      .map(item => ({
        id:       item.id,
        name:     item.name,
        quantity: item.system.quantity || 0,
        loaded:   item.id === s.loadedAmmoId,
        modStr:   _buildAmmoModString(item.system)
      }));

    // ── Эффекты установленных модификаций ──────────────────────────────────
    // Закрепление — условие Скорострельного Модуля (И-6): строка RoF как в окне атаки.
    const modFx     = getModEffects(actor, i, { shot: melee ? {} : { braced: isBraced(actor, i) } });
    const hasMods   = modFx.names.length > 0;
    // Режим мода (И-6): «Rng 10 м», «½Pen», «1 Dmg» — те же функции, что у броска (rules/weapon-mod-mode.mjs).
    const effRange  = modRange(s.range, modFx);
    const effClipMax = effectiveClipMax(s.magazineMax, modFx);
    const effPen    = modePen(s.penetration || 0, modFx) + (modFx.penMod || 0);
    // Качество: рукопашное Best — +1 урон; рукопашное — мод теста (Poor −10/Good +5/Best +10)
    // Железный Сад: группа одноимённых дендритов бьёт по наименьшему Качеству — лист показывает те же числа.
    const qAuto     = qualityEffects(i, melee ? ironGardenQuality(actor, i) : null).auto;
    const qDmgMod   = melee ? (qAuto.damageMod || 0) : 0;
    const totalDmgMod = (modFx.damageMod || 0) + qDmgMod;
    const dmgSuffix = totalDmgMod ? ` ${totalDmgMod > 0 ? "+" : ""}${totalDmgMod}` : "";

    const magLow   = !melee && (s.magazineCur || 0) > 0
                     && (s.magazineCur || 0) <= Math.ceil((effClipMax || 1) * 0.25);
    const magEmpty = !melee && (s.magazineCur || 0) === 0 && (effClipMax || 0) > 0 && !isExpendableOrdnance(i);

    return {
      id: i.id, name: i.name,
      // Кулак, пинок, когти: стоят под взятым в руки оружием, одной строкой.
      isBody:          !!i.getFlag?.("warhammer-dbc", "integralAttack"),
      weaponClass:     WEAPON_CLASSES[s.weaponClass] ?? s.weaponClass,
      weaponType:      s.weaponType,
      range:           effRange,
      balance:         modBalance((s.balance || 0) + (modFx.balanceMod || 0) + fistBalanceBonus(actor, i), modFx),
      damage:          (modeDamage(s.damage || "", modFx) || "") + dmgSuffix,
      damageType:      DAMAGE_TYPES[s.damageType] ?? s.damageType,
      penetration:     effPen,
      rof:             modFx.rofSingleOnly ? `${s.rof_single}/0/0` : `${s.rof_single}/${s.rof_semi + (modFx.rofSemiMod || 0)}/${Math.max(s.rof_full + (modFx.rofFullMod || 0), modFx.rofFullSet || 0)}`,
      magazineCur:     s.magazineCur || 0,
      magazineMax:     effClipMax || 0,
      special:         s.special,
      // Ручной щит (стр. 215): AP, прикрываемые зоны и состояние «поднят».
      isShield:        s.shieldAP != null,
      shieldAP:        s.shieldAP ?? 0,
      // heldHand (setHeldHand) — старые shieldHand/weaponHand больше не пишутся;
      // подсветка по ним не видела новых назначений (wdbc-x1nz.2.100).
      shieldHand:      getHeldHand(i) || "left",
      shieldRaised:    !!i.getFlag?.("warhammer-dbc", "shieldRaised"),
      // Тестудо (rules/testudo.mjs): щит на мехадендрите; кнопка видна при Таланте или уже поставленном щите.
      shieldDendrite:  isDendriteShield(i),
      canDendriteShield: s.shieldAP != null && (isDendriteShield(i) || hasTestudo(actor)),
      shieldCoverage:  s.shieldAP != null ? shieldCoverageLabel(i) : "",
      // Щит «Как у стандартного» (Рунический, Президиум): форму выбирает игрок, без неё зон нет.
      shieldFormAny:   s.shieldAP != null && /как у/i.test(s.shieldZones ?? ""),
      // «Любой» из пака — не выбранная форма: подсказка видна, пока игрок не выберет настоящую.
      shieldForm:      STANDARD_SHIELD_ZONES[s.shieldForm] ? s.shieldForm : "",
      shieldForms:     Object.keys(STANDARD_SHIELD_ZONES),
      // Каплевидный: поднятый щит закрывает голову (0) или обе ноги (1), флаг shieldVariant.
      shieldHasVariant: s.shieldAP != null && parseShieldZones(shieldZonesOf(i)).variants.length > 0,
      shieldVariant:   Number(i.getFlag?.("warhammer-dbc", "shieldVariant") ?? 0),
      // В какой руке оружие (module/apps/hud.mjs, карточки правая/левая) — без
      // дефолта, в отличие от shieldHand: одиночное оружие руку не форсирует.
      hand:            getHeldHand(i) || "",
      hasMods,
      modNames:        modFx.names.join(", "),
      // Включаемые моды этого оружия (справка «Моды оружия» И-6: Морозное Поле, модули
      // огнемёта, Бласт Модуль…) — кнопка ВКЛ/выкл в строке оружия; обработчик общий с
      // вкладкой Снаряжение (.armormod-active-toggle → tabs/gear.mjs::toggleGearModActive).
      // wear — износ режима (Бласт Модуль; кнопка .weapon-mod-wear-repair «Починить», gear.mjs::repairModWear),
      // charges/chargesMax — бак/батарея (Вспышковый Модуль: включить с пустым — сменить бак).
      toggleMods:      getInstalledMods(actor, i).filter(m => m.system.activatable)
        .map(m => ({ id: m.id, name: m.name, active: !!m.system.active, icon: "⏻",
          wear: Number(m.system.wear) || 0,
          charges: Number(m.system.charges?.value) || 0, chargesMax: Number(m.system.charges?.max) || 0 })),
      // Износ у НЕ включаемого мода (Выгорающий Тепловой Банк, И-11: «−1 Надёжность до ремонта») — для «⚠ износ N 🔧 Починить»
      // (.weapon-mod-wear-repair, тот же обработчик gear.mjs::repairModWear). Вёрстка — роль UI.
      wornMods:        getInstalledMods(actor, i).filter(m => !m.system.activatable && (Number(m.system.wear) || 0) > 0)
        .map(m => ({ id: m.id, name: m.name, wear: Number(m.system.wear) || 0, spent: !!m.system.spent })),
      // Моды с зарядами (И-7: Прометеево Поле 12, Ядовитый Желоб 10, Подавитель Инерции 5…) — строка «заряды N/M»
      // и кнопка «Перезарядить» (.weapon-mod-recharge, data-item-id мода; reloadAp — цена в ОД).
      // Встроенный ствол рукопашного (Древкопушка/Ствол-рукоятка): блок «🔫 имя N/M», «Перезар.»
      // (.weapon-integrated-reload) и «Выстрел» (.weapon-integrated-attack), data-profile-idx = profileIdx.
      integratedGun:   (() => {
        // Примкнутый штык — без магазина: блок «🔫 N/M» только у встроенного ствола/подствольника.
        const idx = (s.profiles ?? []).findIndex(p => p?.integratedModId && p.ownFire);
        if (idx < 0) return null;
        const p = s.profiles[idx];
        return { profileIdx: idx, name: p.integratedName || "", magazineCur: Number(p.magazineCur) || 0,
          magazineMax: Number(p.magazineMax) || 0, reverseGripOnly: !!p.reverseGripOnly };
      })(),
      chargeMods:      getInstalledMods(actor, i).filter(m => (Number(m.system.charges?.max) || 0) > 0)
        .map(m => ({ id: m.id, name: m.name, charges: Number(m.system.charges?.value) || 0,
          chargesMax: Number(m.system.charges?.max) || 0, reloadAp: modReloadApCost(m) })),
      attackThreshold: openingThreshold(actor, i),
      compatAmmo, magLow, magEmpty,
      magLabel:     magazineLabel(i, effClipMax || 0),
      // Два магазина Комби-/Шторм-Болтера (core стр. 171): блоки «Л/П» и «⇄ Сменить» (.weapon-mag-switch).
      mags:         !melee && hasTwinMagazines(i) ? twinMagView(i, effClipMax || 0) : null,
      // Заклинило (wdbc-vwfk) — блокирует «Атака» тем же приёмом, что magEmpty;
      // «Расклинить» показывается только пока canClearJam не лжив (см.
      // combat/weapon-properties.mjs — блокировка Reformation Song на раунд).
      // Рукопашное тоже: Саботаж (Талант Разбойника) «отключает» высокотехнологичное
      // рукопашное тем же признаком — до Расклина (combat/sabotage.mjs).
      jammed:       !!s.jammed,
      canClearJam:  !!s.jammed && canClearJam(i),
      // Испорченные Клином патроны (стр. 41, wdbc-x1nz.2.61) — кнопка живёт
      // независимо от jammed выше: сам Клин можно уже снять, а патроны
      // остаются испорченными до отдельного теста Trade(Weaponsmith)+10.
      jammedAmmo:   !melee ? (Number(s.jammedAmmo) || 0) : 0,
      // Перезарядка (wdbc-ai0o): тот же гейт кнопки «Атака», что у jammed выше.
      needsRecharge: !melee && !!s.needsRecharge,
      // Уничтожено (wdbc-1rno, Кровавое Пламя — «бесполезно, пока не будет
      // починено»): тот же гейт кнопки «Атака», книга не делает исключения
      // по классу оружия, в отличие от jammed (только дальнобойное).
      destroyed:    !!s.destroyed,
      // На Честном Слове (rules/jury-rigging.mjs): кнопки быстрой починки и полного ремонта.
      canJuryRig:   !!s.destroyed && hasJuryRigging(actor),
      juryRigged:   juryRiggedOriginal(i) != null,
      // Закрепление (стр. 35, wdbc-x1nz.2.56) — только тяжёлое; canBrace не
      // проверяет isBraced (кнопка «Закрепить» доступна и повторно —
      // перезакрепление на новом развороте/позиции разрешено книгой без
      // явного «сперва снимите старое»).
      // Лафет (мод И-12): оружие всегда Закреплено — кнопка «Закрепить» не нужна (возврат QA 01.12).
      canBrace:     !melee && hasHeavyFire(i) && !onGunCarriage(actor, i),
      braced:       !melee && hasHeavyFire(i) && isBraced(actor, i)
    };
  };

  context.combatMeleeWeapons  = equippedWeapons
    .filter(i => i.system.weaponClass === "melee" || i.system.weaponClass === "thrown")
    .map(makeCombatWeapon)
    .sort((a, b) => a.isBody - b.isBody);
  context.combatRangedWeapons = equippedWeapons
    .filter(i => i.system.weaponClass !== "melee" && i.system.weaponClass !== "thrown")
    .map(makeCombatWeapon);

  // ── Снаряжение ────────────────────────────────────────────────────────────
  // Моды показываются вложенно под носителем (оружием/бронёй), на который они
  // установлены (installedOn); не установленные — в отдельном «свободном» списке
  // с выпадашкой целей для инлайн-установки прямо из окна снаряжения.
  const weaponItems = allItems.filter(i => i.type === "weapon");
  const armorItems  = allItems.filter(i => i.type === "armor");
  const armorIds    = new Set(armorItems.map(a => a.id));

  // Интегральные атаки (Кулак, Кислотный Плевок, Пинок Дредноута и т.п.) —
  // часть тела/машины, а не Снаряжение: живут только на вкладке БОЙ
  // (combatMeleeWeapons/combatRangedWeapons выше, уже включают их — equipped
  // всегда true), сюда — ни строкой в списке, ни целью для установки мода.
  const gearWeaponItems = weaponItems.filter(i => !i.getFlag?.("warhammer-dbc", "integralAttack"));
  // weaponIds — носители МОДОВ оружия (gearWeaponModsFree ниже): именно
  // gearWeaponItems, не все weaponItems. Иначе мод, установленный на
  // интегральную атаку, считался бы «носитель есть» (integralAttack всё ещё
  // в weaponItems) и не попадал бы в список свободных — а строки самого
  // носителя в таблице Снаряжения уже нет (gearWeaponItems выше), значит мод
  // пропадал бы с листа насовсем, снять его было бы нельзя.
  const weaponIds   = new Set(gearWeaponItems.map(w => w.id));

  const weaponModView = (i) => {
    const cat = i.system.category || "ranged";
    return {
      id: i.id, name: i.name,
      groupLabel:  WEAPON_MOD_GROUPS[cat]?.[i.system.modGroup] ?? "",
      weight:      i.system.weight ?? 0,
      quality:     i.system.quality || "common",
      // Включаемый мод (Порты Авточувств, rules/autosense-jacks.mjs) — тумблер в строке.
      activatable: !!i.system.activatable,
      active:      !!i.system.active,
      stored:      !!i.system.stored,
      benefit:     i.system.description || "",
      installedOn: i.system.installedOn || "",
      // Древкопушка / Ствол-рукоятка (вариант Б): кнопка «Встроить ствол / Извлечь» (.weapon-mod-integrate).
      integrable:  !!i.system.effects?.integratesWeapon && !!i.system.installedOn,
      integrateUi: INTEGRATE_UI[i.system.effects?.integratesWeapon] ?? INTEGRATE_UI.polearm,
      integratedName: i.system.effects?.integratesWeapon
        ? (integratedProfileOf(actor.items.get(i.system.installedOn ?? ""), i.id)?.profile?.integratedName ?? "") : ""
    };
  };
  const armorModView = (i) => {
    const cat = i.system.category || "armor";
    return {
      id: i.id, name: i.name,
      groupLabel:  ARMOR_MOD_GROUPS[cat]?.[i.system.modGroup] ?? "",
      weight:      i.system.weight ?? 0,
      powerSystem: cat === "powerSystem",
      activatable: !!i.system.activatable,
      active:      !!i.system.active,
      stored:      !!i.system.stored,
      benefit:     i.system.description || "",
      installedOn: i.system.installedOn || ""
    };
  };

  const allWeaponMods = allItems.filter(i => i.type === "weaponMod");
  const allArmorMods  = allItems.filter(i => i.type === "armorMod");

  // Цели установки (мемоизируем один раз): моды оружия → любое оружие;
  // моды брони → любая броня, а системы силовой брони — только «Силовая».
  const weaponTargets = gearWeaponItems.map(w => ({ id: w.id, name: w.name, equipped: w.system.equipped ?? false }));
  const armorTargetsAll   = armorItems.map(a => ({ id: a.id, name: a.name, equipped: a.system.equipped ?? false }));
  const armorTargetsPower = armorItems.filter(a => a.system.armorType === "power")
    .map(a => ({ id: a.id, name: a.name, equipped: a.system.equipped ?? false }));

  context.gearWeapons = gearWeaponItems.map(i => ({
    id: i.id, name: i.name, equipped: i.system.equipped ?? false, stored: !!i.system.stored,
    weaponClass: WEAPON_CLASSES[i.system.weaponClass] ?? i.system.weaponClass,
    weaponType:  i.system.weaponType,
    weaponTypeLabel: weaponTypeLabel(i.system.weaponType),
    damage:      i.system.damage,
    damageType:  DAMAGE_TYPES[i.system.damageType] ?? i.system.damageType,
    magazineCur: i.system.magazineCur,
    magazineMax: i.system.magazineMax,
    magLabel:    magazineLabel(i),
    weight:      i.system.weight,
    infoguard:   supportsInfoguard(i) ? (i.system.infoguard || 0) : null,
    mods:        allWeaponMods.filter(m => m.system.installedOn === i.id).map(weaponModView),
    // Комби-Болтер (core стр. 171): «Заменить ствол» подствольником без мода; подстрока «Подствольник: …» с «Извлечь».
    canReplaceBarrel: barrelSwapOk(i),
    replacedBarrel:   integratedProfileOf(i, BARREL_SWAP)?.profile?.integratedName ?? ""
  }));

  // Свободные моды оружия (не установлены или носитель удалён)
  context.gearWeaponModsFree = allWeaponMods
    .filter(m => !weaponIds.has(m.system.installedOn))
    .map(m => ({ ...weaponModView(m), targets: weaponTargets, noTargets: weaponTargets.length === 0 }));

  context.gearAmmo = allItems.filter(i => i.type === "ammo").map(i => ({
    id: i.id, name: i.name,
    weaponTypes: (i.system.weaponTypes || []).map(weaponTypeLabel).join(", "),
    quantity:    i.system.quantity,
    weight:      i.system.weight,
    totalWeight: Math.round((i.system.weight || 0) * (i.system.quantity || 0) * 100) / 100,
    stored:      !!i.system.stored
  }));

  context.gearArmor = armorItems.map(i => ({
    id:        i.id,
    name:      i.name,
    equipped:  i.system.equipped   ?? false,
    stored:    !!i.system.stored,
    armorType: i.system.armorType  ?? "simple",
    isPower:   ["power", "aspect"].includes(i.system.armorType),
    // Подпись качества после названия (Common не выводится).
    qualityTag: { poor: "Poor", good: "Good", best: "Best" }[i.system.quality] || "",
    // Макет UI «качество брони» (вариант Б): русская подпись, класс цвета, подсказка.
    ...(({ qualityLabel, qualityClass, qualityHint }) => ({ qualityLabel, qualityClass, qualityHint }))(armorQualityView(i)),
    head:      i.system.head       ?? 0,
    body:      i.system.body       ?? 0,
    leftArm:   i.system.leftArm    ?? 0,
    rightArm:  i.system.rightArm   ?? 0,
    leftLeg:   i.system.leftLeg    ?? 0,
    rightLeg:  i.system.rightLeg   ?? 0,
    weight:    i.system.weight     ?? 0,
    stacks:    i.system.stacks     ?? false,
    // Аблативное Укрепление (Талант Стойкости): заряды прочности и кнопка «Обслужить (1 ч)» — только носителю.
    hardeningCharges: i.system.hardeningCharges ?? 0,
    canHarden: hasResilienceTalent(actor, "ablativeHardening"),
    infoguard: supportsInfoguard(i) ? (i.system.infoguard || 0) : null,
    mods:      allArmorMods.filter(m => m.system.installedOn === i.id).map(armorModView)
  }));

  // Вкладка Бой: надетая броня не Обычного качества и что она даёт.
  context.wornArmorQuality = wornArmorQuality(armorItems);
  context.armorFigure = armorFigureView(actor.system);

  // Свободные моды/системы брони (не установлены или носитель удалён).
  // Системам силовой брони предлагаются только цели «Силовая»; если таких нет —
  // noTargets, и в шаблоне выводится подсказка.
  context.gearArmorModsFree = allArmorMods
    .filter(m => !armorIds.has(m.system.installedOn))
    .map(m => {
      const v = armorModView(m);
      const targets = v.powerSystem ? armorTargetsPower : armorTargetsAll;
      return { ...v, targets, noTargets: targets.length === 0 };
    });

  // ── Силовые поля ──────────────────────────────────────────────────────────
  const shieldData = buildShieldData(actor);
  context.gearForcefields = shieldData.gearForcefields;
  context.activeShield    = shieldData.activeShield;
  context.inactiveShields = shieldData.inactiveShields;

  // ── Препараты ─────────────────────────────────────────────────────────────
  const allDrugs         = allItems.filter(i => i.type === "drug").map(_buildDrugData);
  context.gearDrugs      = allDrugs;
  context.activeDrugs    = allDrugs.filter(d => d.isActive);

  // ── Последствия критов (core-14): штрафы и сроки, ✕ — у ГМа ───────────────
  context.critPenaltyRows = critPenaltyRows(actor);

  // ── Зависимости ───────────────────────────────────────────────────────────
  // Все препараты у которых hasAddiction === true — всегда показываем в блоке
  context.addictions = _buildAddictions(allItems, hasRuleFlag(actor, ALCHEM_MONSTER), actor);

  // ── Ментальные расстройства ─────────────────────────────────────────────────
  context.mentalDisorders = allItems.filter(i => i.type === "mentalDisorder").map(i => {
    const abbr = CHARACTERISTICS[i.system.testChar]?.abbr ?? "W";
    // Тест расстройства уже с −5×Тяжесть (rules/disorder-severity.mjs) —
    // то же число, что подставит бросок (sheets/tabs/disorders.mjs).
    // Иконокласт (core-10 п.10): ступень W+30 из библиотеки — и у копий, выданных с прежним 0.
    const mod  = disorderTestMod(i) + severityTestMod(i.system);
    return {
      id: i.id, name: i.name,
      desc: i.system.description || "",
      testLabel: `${abbr}${mod >= 0 ? "+" : ""}${mod}`,
      testCharKey: i.system.testChar || "wp",
      testMod: mod,
      sevNote: severityNote(i.system)
    };
  });

  // ── Ментальные травмы ───────────────────────────────────────────────────────
  // Форма записи та же, что у Расстройств, и тест им катает одна и та же
  // функция: «Подавление Травмы» и «Подавление Расстройства» различаются
  // только фильтром по типу предмета.
  context.mentalTraumas = allItems.filter(i => i.type === "mentalTrauma").map(i => {
    const abbr = CHARACTERISTICS[i.system.testChar]?.abbr ?? "W";
    const mod  = i.system.testMod || 0;
    return {
      id: i.id, name: i.name,
      desc: i.system.description || "",
      testLabel: `${abbr}${mod >= 0 ? "+" : ""}${mod}`,
      testCharKey: i.system.testChar || "wp",
      testMod: mod
    };
  });

  // ── Болезни ─────────────────────────────────────────────────────────────────
  const DIS_GODS = { "": "", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", khorne: "Кхорн", other: "Иное" };
  const DIS_SEV  = { light: "Лёгкая", severe: "Тяжёлая", deadly: "Смертельная" };
  context.diseases = allItems.filter(i => i.type === "disease").map(i => {
    const s = i.system;
    return {
      id: i.id, name: i.name,
      isWarp: s.diseaseType === "warp",
      typeLabel: s.diseaseType === "warp" ? "Варп" : "Обычная",
      severityLabel: DIS_SEV[s.severity] || "",
      godLabel: DIS_GODS[s.god] || "",
      symptoms: s.symptoms || "", vectors: s.vectors || "",
      incubation: s.incubation || "", cure: s.cure || "",
      active: !!s.active,
      // Кнопка «Заражение» (combat/disease-infection.mjs): есть, пока книга дала Порог.
      infectable: diseaseVectors(i).length > 0,
      infectTitle: diseaseVectors(i).map(vectorLabel).join("; ")
    };
  });

  // ── Состояния ─────────────────────────────────────────────────────────────
  context.activeConditions = _buildActiveConditions(system, actor);
  context.conditionsDef    = CONDITIONS_DEF;

  // ── Прочее снаряжение ─────────────────────────────────────────────────────
  context.gearGear = allItems.filter(i => i.type === "gear").map(i => ({
    id: i.id, name: i.name,
    quantity:    i.system.quantity,
    weight:      i.system.weight,
    totalWeight: Math.round((i.system.weight || 0) * (i.system.quantity || 0) * 100) / 100,
    stored:      !!i.system.stored,
    // Носимое (заполнено «Как носится») спрашивает «надето ли» — от этого
    // зависит, действует ли его Механика (wdbc-9h7g, gearRequiresWearing в
    // apps/effects.mjs). Прочему снаряжению тумблер не показывается вовсе.
    wearable:    gearRequiresWearing(i.system),
    equipped:    !!i.system.equipped,
    worn:        i.system.worn || "",
    // Включаемое (wdbc-x1nz.2, apps/effects.mjs::isItemActive) — тумблер на
    // бонус, требующий активного применения (Мучитель и подобные), отдельно
    // от ношения выше.
    activatable: !!i.system.activatable,
    active:      !!i.system.active,
    infoguard:   supportsInfoguard(i) ? (i.system.infoguard || 0) : null
  }));

  context.gearTools = allItems.filter(i => i.type === "tool").map(i => ({
    id: i.id, name: i.name,
    quantity: i.system.quantity,
    weight:   i.system.weight,
    stored:   !!i.system.stored,
    activatable: !!i.system.activatable,
    active:      !!i.system.active,
    // Гололит (стр. 256, wdbc-x1nz.2): «час подготовки → +10 Command» — тест
    // и флаг подготовки, отдельная кнопка (combat/hololith-briefing.mjs).
    // По имени, без своего поля схемы — тот же приём, что RECOIL_SUPPRESSOR_RE
    // (combat/armor-mods.mjs) для предметов без выделенного ключа/флага.
    isHololith: /hololith|гололит/i.test(i.name || ""),
    infoguard: supportsInfoguard(i) ? (i.system.infoguard || 0) : null
  }));

  // ── Рунические вязи (core стр. 433–434) ───────────────────────────────────
  // Носитель — броня/оружие этого актора или держатель (модификация брони со
  // слотами вязей, напр. Загадка Маата). Статус — rules/runic-weave-status.mjs.
  const weaveHosts = allItems
    .filter(i => i.type === "armor" || i.type === "weapon"
      || (i.type === "armorMod" && Number(i.system?.runicWeaveSlots) > 0))
    .map(i => ({ id: i.id, name: i.name, equipped: !!i.system?.equipped, isHolder: i.type === "armorMod" }));
  context.gearRunicWeaves = allItems.filter(i => i.type === "runicWeave").map(i => {
    const sys = i.system ?? {};
    const host = sys.installedOn ? actor.items?.get?.(sys.installedOn) : null;
    const onItem = !sys.installedOnType || sys.installedOnType === "carrier";
    return {
      id: i.id, name: i.name,
      onItem,
      hostId: sys.installedOn || "",
      hosts: weaveHosts,
      // Ссылка на носитель, которого больше нет на листе (удалён/отдан) — показать как есть.
      hostMissing: onItem && !!sys.installedOn && !host,
      isHolder: host?.type === "armorMod",
      position: sys.wornPosition || "",
      positions: Object.entries(RUNIC_WEAVE_POSITIONS).map(([key, label]) => ({ key, label: key ? label : "—" })),
      active: !!sys.active,
      needsVisibility: weaveNeedsVisibility(i),
      exposed: !!sys.exposed,
      status: runicWeaveStatus(i, { hostActive: isItemActive })
    };
  });

  context.gearCybernetics = allItems.filter(i => i.type === "cybernetic").map(i => ({
    id: i.id, name: i.name,
    installed: i.system.installed,
    quality:   i.system.quality,
    weight:    i.system.weight
  }));

  // ── Импланты (Механикус/Бионика/Кибернетика) ────────────────────────────────
  const IMPL_CAT = { mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус", mechOther: "Механикус", mechFrame: "Механикус", mechadendrite: "Механикус", bionic: "Бионика", "bionic-arm": "Бионика", "bionic-leg": "Бионика", cybernetic: "Кибернетика", psybernetic: "Псибернетика", archeotech: "Археотех", skitarii: "Скитарии", bioimplant: "Биоимплант", astartes: "Импланты Астартес" };
  const QUAL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
  // Органы Астартес (category "astartes") показаны отдельным блоком ГЕНОСЕМЯ
  // на вкладке ТЕЛО (context.geneSeedOrgans ниже) — здесь исключены, чтобы не
  // дублироваться в общей таблице Имплантов.
  // Модули Скитарии: лимит ½ T.b (окр.▲) и переключатель Смещающейся Мантии.
  const skMods = skitariiModuleSummary(actor);
  context.skitariiModules = skMods;
  context.gearImplants = allItems.filter(i => i.type === "implant" && i.system.category !== "astartes").map(i => ({
    id: i.id, name: i.name,
    category:  IMPL_CAT[i.system.category] ?? i.system.category ?? "",
    quality:   QUAL[i.system.quality] ?? i.system.quality ?? "",
    installed: i.system.installed || "",
    effect:    i.system.effect || "",
    // Лежит на листе без операции Хирургеона (wdbc-pqrh1): такой имплант не
    // даёт эффектов, не стоит на фигуре и не занимает порты — подсветка и
    // кнопка ГМа «Установлен» (персонажи, собранные до Хирургеона).
    notInstalled: !i.getFlag?.("warhammer-dbc", "installed"),
    // Модуль Скитарии: отключён ли (флаг disabled) и можно ли щёлкать Мантией.
    moduleOff: !!skMods?.ids.has(i.id) && !!i.getFlag?.("warhammer-dbc", "disabled"),
    moduleToggle: !!skMods?.mantle && skMods.ids.has(i.id)
  }));
  context.canMarkImplants = !!globalThis.game?.user?.isGM;

  // ── ТЕЛО (медицинский когитатор) ────────────────────────────────────────────
  {
    // На фигуре показываем ТОЛЬКО хирургически установленные импланты (флаг),
    // а не всё, что лежит в снаряжении. Установка — через окно хирургикона.
    const implItems = allItems.filter(i => i.type === "implant" && i.getFlag?.("warhammer-dbc", "installed"));
    const rawImplants = implItems.map(i => {
      const side = i.getFlag?.("warhammer-dbc", "bodySide");
      return {
        name: i.name, category: i.system.category || "cybernetic",
        installed: i.system.installed || "",
        side: side === "left" || side === "right" ? side : undefined
      };
    });
    const bodyState = buildBodyState(rawImplants);
    const legend = bodyState.cats.map(c => ({ label: IMPL_CAT[c] ?? c, color: implantCatColor(c) }));
    const deceased = !!actor.getFlag?.("warhammer-dbc", "deceased");
    const impl = buildImplantsSvg(bodyState, system.bodyType || "male", system.race);

    context.body = {
      layers:        buildBodyLayers(bodyState, system.bodyType || "male", system.race),
      implantsBack:  impl.back,
      implantsFront: impl.front,
      skinColor:     bodyState.overlays.skin ? implantCatColor(bodyState.overlays.skin) : "",
      mechMark:      rawImplants.some(i => /cyber-?mantle|кибер-?мантия/i.test(i.name)),
      ecg:      buildEcg(system, deceased),
      // Отдельно от ecg.dead: тот флагуется ещё и при wounds.value<=0 без
      // констатации («НЕТ СИГНАЛА»), а Спасение/Воскресить (стр. 232-233,
      // module/sheets/tabs/death.mjs) должны показываться ровно по флагу.
      deceased,
      legend,
      mechCount:    bodyState.mechadendrites,
      // Порты Кибер-Мантии под мехадендриты: занято/максимум и что не так
      // (rules/mechadendrites.mjs). Показывается, когда есть дендрит или порты.
      mechPorts:    mechPortsView(mechadendritePorts(actor)),
      conditionCount: context.activeConditions.length,
      diseaseCount:   context.diseases.length,
      disorderCount:  context.mentalDisorders.length,
      drugCount:      context.activeDrugs.length,
      // Жизненные потребности (корбук 483): Голод/Жажда/Сон — стадия двигается
      // сама по game.time.worldTime, см. vitalEffectiveStage (wdbc-jnqj).
      life: VITALS.map(v => {
        const graceDays = sleepGraceDays(actor);
        const vitalCtx = { tb: Number(system.characteristics?.t?.bonus) || 0, isAstartes: raceMatches(system, "astartes"),
                           sleepGraceDays: graceDays };
        const worldTime = game.time?.worldTime ?? 0;
        const last = system.vitals?.[VITAL_TIME_FIELD[v.key]];
        const val = vitalEffectiveStage(v.key, system.vitals?.[v.key], last, vitalStageTime(last, worldTime), vitalCtx);
        const st  = v.stages[val];
        // Крепкий как Камень (Скват): норма сна своя — подсказка считает её
        // сама, чтобы игрок не держал в голове «3 ч + 3 ч за бессонные сутки».
        let fx = st.fx;
        if (v.key === "sleep" && graceDays > 1) {
          const slept = system.vitals?.[VITAL_TIME_FIELD.sleep];
          // Бессонные сутки — полные сутки сверх обычного суточного цикла:
          // проснулся сутки назад — это ещё обычная ночь, не пропуск.
          const awake = slept == null ? 0 : Math.max(0, Math.floor(Math.max(0, worldTime - Number(slept)) / 86400) - 1);
          fx = `${val === 0 ? `Нет штрафов. Крепкий как Камень: без сна до ${graceDays} суток.` : st.fx} `
             + `Нужно сна сейчас: ${sleepNeededHours(awake)} ч (3 ч, +3 ч за бессонные сутки, до 9 ч).`;
        }
        return {
          key: v.key, label: v.label, icon: v.icon, tone: v.tone, action: v.action,
          stage: val, max: VITAL_MAX_STAGE, stageLabel: st.label,
          // Enduring / Стойкий (Репликант): «нуждается только в 4 часах сна в сутки».
          fx: v.key === "sleep" && hasRuleFlag(actor, ENDURING) ? `${fx} Стойкий: достаточно 4 ч сна в сутки.` : fx,
          pen: st.pen, scope: v.scope,
          pips: [1, 2, 3].map(n => ({ on: n <= val })),
          alert: val > 0, crit: val >= VITAL_MAX_STAGE
        };
      }),
      // Зависимость (мутация «Addiction», wdbc-5inv) — одна строка на каждый
      // предмет-носитель (обычно один). Пусто, если мутации нет вовсе — блок
      // на листе тогда не рисуется (см. tab-effects.hbs).
      dependencies: addictionItems(actor).map(item => {
        const worldTime = game.time?.worldTime ?? 0;
        const unsatisfied = isAddictionUnsatisfied(item, worldTime);
        return {
          itemId: item.id,
          substance: addictionSubstanceLabel(item) || "(не определено)",
          status: addictionStatusLabel(item, worldTime),
          unsatisfied
        };
      }),
      // Крючок Сывороток / Срок Годности / Генетическое Угасание (Репликант) —
      // null, если ни одной из этих Черт нет (combat/replicant.mjs).
      replicant: replicantBodyContext(actor)
    };
  }

  // ── Способности / Таланты ─────────────────────────────────────────────────
  // Одинаковые Таланты из разных источников идут ОДНОЙ строкой: с общим
  // рейтингом и со списком специализаций (rules/merge-abilities.mjs). Предметы
  // при этом остаются раздельными — строка ведёт к первому из них, и удаление
  // снимает источники по одному.
  // Подспособности переключаемой способности (Локус Герольда и подобные) в
  // общий список не идут: они рисуются вложенными под своим родителем, со
  // своей кнопкой вкл./выкл. Иначе шесть эффектов Локуса засорили бы таблицу
  // Талантов шестью самостоятельными строками, а склейка одноимённых
  // (mergeAbilityItems) ещё и слепила бы одинаковые Локусы разных Герольдов.
  context.abilityTalents = mergeAbilityItems(allItems.filter(i => i.type === "talent" && !toggleParentId(i))).map(g => talentRowView(g, allItems));
  // Группировка талантов по типам корбука (стр. 62-105) для читаемого списка.
  {
    const gm = new Map();
    for (const t of context.abilityTalents) {
      if (!gm.has(t.typeGroup)) gm.set(t.typeGroup, []);
      gm.get(t.typeGroup).push(t);
    }
    context.abilityTalentGroups = [...gm.entries()]
      .sort((a, b) => (TALENT_TYPE.order.get(a[0]) ?? 999) - (TALENT_TYPE.order.get(b[0]) ?? 999))
      .map(([label, items]) => ({ label, items: items.sort((x, y) => (x.tier - y.tier) || x.name.localeCompare(y.name, "ru")) }));
  }

  // Купленные за опыт Таланты-предметы (пикер «＋» на вкладке Способности) —
  // показываем их в «Развитии» рядом с ручным списком, чтобы трата опыта была
  // видна там же, где она считается (спис. цены суммирует actor.mjs).
  // Показываем ВСЕ таланты-предметы, а не только купленные: выданные при
  // генерации тоже должны быть видны, чтобы их можно было пометить/снять ★.
  // Здесь склейки НЕТ и быть не должно: считается опыт, а каждая
  // специализация — своя покупка со своей ценой. Чтобы строки не выглядели
  // тремя одинаковыми «Сопротивлениями», специализация видна в подписи.
  context.purchasedTalents = actor.items
    .filter(i => i.type === "talent")
    .map(i => {
      const cost = parseInt(i.system?.cost) || 0;
      return {
        id:   i.id,
        name: abilityLabel(mergeAbilityItems([i])[0]),
        cost,
        tier: i.system?.tier || 1,
        // ★ — «выдан архетипом/расой, опыт не тратится»
        isGranted: !!i.system?.granted || (cost === 0 && !i.system?.purchased),
        // Цена вписана ГМом руками (wdbc-cct) — держится, пока не сбросят
        // явно кнопкой ↺: авто-пересчёт по Склонностям такую цену не трогает.
        costManual: !!i.system?.costManual
      };
    })
    .sort((a, b) => (a.tier - b.tier) || a.name.localeCompare(b.name, "ru"));

  // Готовый список склонностей для выбора в «Развитии» (без «Общей» — она у всех).
  context.aptitudeChoices = Object.entries(APTITUDES)
    .filter(([k]) => k !== "general")
    .map(([key, label]) => ({ key, label }));
  // Книга: «выбрать 8 Склонностей» (стр. 24), потом их только МЕНЯЮТ — одну на
  // другую. ＋ виден всегда — девятую даёт раса или Путь (Аэльдари-Изгой), —
  // но сверх восьми предупреждает; ✕ нужен, лишь когда их больше восьми.
  const aptList  = (Array.isArray(system.aptitudes) ? system.aptitudes : Object.values(system.aptitudes || {})).filter(Boolean);
  const aptCount = new Set(aptList).size;
  context.aptitudeTotal     = APTITUDES_TOTAL;
  context.aptitudeCount     = aptCount;
  // Повтор в списке тоже лишний: он считается за одну Склонность.
  context.aptitudeCanRemove = aptList.length > APTITUDES_TOTAL || aptList.length > aptCount;

  // Стремления (стр. 22): ЖЁСТКО фиксированные 3 слота, по одному на таблицу
  // (Гордыня/Позор/Мотивация) — раньше был свободный список до 3 из любой
  // таблицы, но по месту решили закрепить по смыслу. Позиция = категория:
  // [0]=pride, [1]=disgrace, [2]=motivation.
  //
  // Лежат в system.aspirations.slots, а не в самом `aspirations`: то поле —
  // объект (там же Фактор Прибыли), и записанный в него массив схема молча
  // отбрасывала, то есть выбор не доживал до перерисовки листа.
  const aspirRaw = Array.isArray(system.aspirations?.slots) ? system.aspirations.slots : [];
  // Журнал опыта живёт в отдельном окне (apps/xp-log.mjs, wdbc-ng7q) — здесь
  // нужен только счётчик записей для кнопки, что открывает то окно.
  context.xpLog = xpLogEntries(system);

  context.aspirationSlots = ASPIRATION_TABLES.map((t, idx) => {
    const a = aspirRaw[idx];
    const options = aspirationOptions(t.key).map(e => ({ id: e.key, name: e.name, tip: tipAttrs({ mods: e.mods, text: e.description }) }));
    if (a && a.custom) return { idx, table: t.key, label: t.label, options, custom: true, id: "", name: a.name || "", mods: a.mods || "", desc: a.desc || "" };
    const e = aspirationByKey(a?.id || a);
    return { idx, table: t.key, label: t.label, options, custom: false, id: a?.id || a || "", noMods: !!a?.noMods, pickState: a?.noMods ? "none" : aspirationPickState(actor, idx, e), name: e?.name || "", mods: e?.mods || "", desc: e?.desc || "" };
  });

  // Доп. элитные архетипы (кнопка «+» в шапке, поверх основного eliteArchetype).
  context.eliteArchetypesExtra = (Array.isArray(system.eliteArchetypesExtra) ? system.eliteArchetypesExtra : [])
    .map((value, idx) => ({ idx, value }));

  context.abilityAbilities = allItems.filter(i => i.type === "ability").map(i => ({
    id:      i.id,
    name:    i.name,
    benefit: i.system.benefit || ""
  }));

  // ── Ритуалы (стр. 393-425) ──────────────────────────────────────────────
  context.rituals = ritualsContext(actor);

  // ── Варп-маршруты (Книга Пустоты v.2, wdbc-r0w9) ─────────────────────────
  context.hasNavigationWarp = hasNavigationWarp(actor);
  context.knownRoutes = warpRoutesTabContext(actor);

  // ── Черты (трейты) ──────────────────────────────────────────────────────
  // Как и Таланты, одинаковые Черты из разных источников склеиваются в одну
  // строку с общим рейтингом: «Nimble (5)» дважды — это Nimble (10).
  // Возможности, которые актор имеет прямо сейчас (записи Конструктора вида
  // «Возможность» с активных предметов — включённые Локусы и всё прочее).
  // Панель нужна затем, что часть возможностей пока не имеет читателя в
  // расчёте: за столом их применяет ГМ, и он должен видеть список, а не
  // вспоминать, какой Локус включён.
  {
    const flags = ruleFlags(actor, { kind: "skill" });
    const capabilityRows = [...flags]
      .map(key => {
        // Цена в пуле (wdbc-1dc8) — не у каждой записи; когда задана, на
        // строке появляется кнопка «Потратить» (тот же гейт ДО клика, что
        // wdbc-qjnk у ae-spend-btn — apSpendGate/capabilityCostGate).
        const cost = ruleFlagCost(actor, key, { kind: "skill" });
        // Подпись в реестре — текст книги целиком (медиана 120 символов, есть
        // и на 2266): в ячейке таблицы она ломает ровно то, ради чего панель
        // заведена — быстрый взгляд «что у меня сейчас есть». В ячейку идёт
        // шапка, полный текст — в подсказку (helpers/utils.mjs::shortLabel).
        const label = CAPABILITIES[key]?.label || key;
        return {
          key,
          label: shortLabel(label),
          labelFull: label,
          sources: ruleFlagLabels(actor, key, { kind: "skill" }).join(", "),
          // Есть ли код, который эту возможность читает. Ложь честнее молчания:
          // ГМ должен знать, что вот это система сама не посчитает.
          //
          // Одного слова «вручную» за столом мало: у иммунитета и у «раз за
          // бой потратить Очко» это две разные заботы, и первая ГМа не
          // касается, пока по персонажу не бьют. Поэтому рядом идёт форма —
          // что именно делать руками (constants/capability-forms.mjs).
          auto: !!CAPABILITIES[key]?.reader,
          autoHint: capabilityAutoHint(!!CAPABILITIES[key]?.reader, label),
          cost,
          costLabel: cost ? capabilityCostLabel(cost) : "",
          spendGate: cost ? capabilityCostGate(actor, cost) : null
        };
      });
    // kind:"script" записи с ценой/частотой (wdbc-suwp) — та же панель, но
    // кнопка «▶ Запустить» (запускает код) вместо «Потратить» (просто
    // списывает пул): раньше такая запись была видна только внутри листа
    // СВОЕГО предмета (Дара/Мутации), игроку приходилось помнить, у какого
    // именно предмета она лежит. scriptAbilityRow пересчитывает готовность
    // живьём на каждый рендер (троттлинг/пул могли смениться после прошлого
    // открытия листа) — та же логика, что уже строит кнопку на листе предмета.
    const scriptRows = scriptAbilities(actor, { kind: "skill" })
      .map(sa => {
        const item = actor.items.get(sa.itemId);
        const row = scriptAbilityRow(item, sa.groupId, sa.entryId);
        if (!row) return null; // предмет сняли/запись удалили между рендерами
        return {
          key: `script-${sa.itemId}-${sa.entryId}`,
          label: shortLabel(row.label),
          labelFull: row.label,
          sources: item?.name || sa.ruleLabel || "",
          auto: true,
          autoHint: capabilityAutoHint(true, row.label),
          isScript: true,
          itemId: sa.itemId, groupId: sa.groupId, entryId: sa.entryId,
          scriptReady: row.ready,
          scriptStatus: row.statusLabel,
          costLabel: row.costLabel
        };
      })
      .filter(Boolean);
    // Что система считает сама и нажимать там нечего, уходит в конец списка под
    // одну кнопку: за столом нужны строки, где решает человек.
    context.activeCapabilities = [...capabilityRows, ...scriptRows]
      .map(c => ({ ...c, quiet: c.auto && !c.cost && !c.isScript }))
      .sort((a, b) => (a.quiet - b.quiet) || a.label.localeCompare(b.label, "ru"));
    context.capabilitiesQuiet    = context.activeCapabilities.filter(c => c.quiet).length;
    context.capabilitiesAllQuiet = context.capabilitiesQuiet === context.activeCapabilities.length;
  }

  // Подспособности сюда тоже не идут — см. комментарий у Талантов выше.
  context.traits = mergeAbilityItems(allItems.filter(i => i.type === "trait" && !toggleParentId(i))).map(g => traitRowView(g, allItems));

  // Мутации и Дары Богов — один тип предмета, разделяются по полю system.god
  // (стр. 440 — общая таблица; стр. 453-460 — таблицы Даров четырёх Богов).
  // Один общий пул на листе (не два раздельных подраздела) — см. mutgift-*.
  const allMut = allItems.filter(i => i.type === "mutation");
  context.mutationsAndGifts = allMut.map(i => {
    // Выпавшая субмутация (стр. 440) показывается прямо в строке: у мутации с
    // таблицей значение имеет именно она, а не общее описание.
    const sub = i.system.submutation || {};
    return {
      id:       i.id,
      name:     i.name,
      subName:  sub.name || "",
      godLabel: i.system.god ? (GOD_LABEL[i.system.god] || i.system.god) : "",
      benefit:    i.system.benefit || i.system.description || "",
      subText:    sub.name ? `${sub.label} — ${sub.name}: ${sub.text}` : "",
      activatable: !!i.system.activatable,
      active:      !!i.system.active
    };
  });

  context.abilityPsychicPowers = allItems.filter(i => i.type === "psychicPower").map(i => ({
    id:   i.id,
    name: i.name,
    cost: i.system.cost || 0
  }));

  // ── Психосилы (для вкладки ПСИ) ─────────────────────────────────────────────
  // Превью порога психотеста: charVal + 5×тПР + мод (при эPR = тПР по умолчанию).
  const _psyTpr   = Number(actor.system.psyker?.currentRating) || 0;
  const _psyChars = actor.system.characteristics ?? {};
  const _psyAbbr  = { wp: "WP", int: "Int", per: "Per", fel: "Fel", cor: "Cor", psyniscience: "Псин" };
  // Дальность до цели (wdbc-iy0c): мерим один раз на весь список, не на силу —
  // тот же снимок «текущая цель на сцене», что у attackerToken/targetToken в
  // диалоге атаки (game.user.targets в момент рендера, не живой хук).
  const _psyAttackerToken = actor.getActiveTokens?.(false)?.[0] ?? null;
  const _psyTargetToken   = [...(game.user?.targets ?? [])][0] ?? null;
  const _psyMeasured = (_psyAttackerToken && _psyTargetToken)
    ? measureTokens(_psyAttackerToken, _psyTargetToken) : null;
  // wdbc-exjp: колонка «Руна» в таблице Психосил целиком под этим гейтом —
  // без Черты «Магия Сигиллитов» ни колонки, ни кнопки «Изучить» никто не
  // видит, тот же приём, что и у самого runeBlock окна манифестации
  // (tabs/psychic.mjs). Сам флаг context.hasSigilliteRunes на актор-листе
  // выставляет character-context.mjs (уже существовал до этого тикета — им
  // же кормится ячейка «Руны» в шапке, wdbc-fsl9); здесь читаем ту же
  // возможность напрямую, а не полагаемся на порядок Object.assign в
  // actor-sheet.mjs, потому что buildGetData может быть вызван и без
  // characterContext (см. test/sheets/psychic-sigillite-runes.test.mjs).
  const _sigilliteRunes = hasRuneMagic(actor);
  const _psyFocus = effectiveFocusDisciplines(actor);
  // Таланты с пулами (пачка I1): галочка «ключевая сила» и кнопка «переплести» — только у носителей.
  const _hasSignature = !!signatureTalent(actor);
  const _hasFluid = !!fluidWeaveTalent(actor);
  const _inCombat = !!game.combat?.started;
  // Рана в Реальности (пачка I2): «бесплатно» у поддерживаемой силы — только носителям Таланта.
  const _wound = hasWoundInReality(actor) ? woundSustainSplit(actor) : null;
  // Энунция (core-9, решение Сергея 28.11): свой раздел вкладки МИСТИКА —
  // шаблоны психосил с зафиксированными числами, в общий список сил не идут.
  const _enunGate = enunciationQualifies(actor, hasEnunciationTalent);
  context.enunciations = allItems.filter(isEnunciation).map(i => enunciationRow(actor, i, _enunGate));
  context.enunciationGate = { ok: !!_enunGate, label: _enunGate?.label ?? "" };
  // Бесчестие за опыт (стр. 437, core-10 п.2): строка вкладки «Развитие» (вёрстка — UI).
  { const g = infamyBuyGate(actor);
    context.infamyBuy = { bought: infamyBought(actor), cost: INFAMY_XP_COST, limit: INFAMY_BUY_LIMIT, can: g.ok, reason: g.reason }; }
  context.psyPowers = allItems.filter(i => i.type === "psychicPower" && !isEnunciation(i)).map(i => {
    const s = i.system;
    // Порог считаем только для тестов по характеристике (не Порча/Псинаука-навык).
    const stdChar = (s.testChar && s.testChar !== "cor" && s.testChar !== "psyniscience") ? s.testChar : null;
    const charVal = stdChar && _psyChars[stdChar] ? (_psyChars[stdChar].total || 0) : 0;
    const threshold = stdChar ? (charVal + 5 * _psyTpr + (Number(s.testMod) || 0)) : null;
    const _rangeM = _psyMeasured ? parseRangeMeters(s.range, _psyTpr) : null;
    const _verdict = _rangeM != null ? rangeVerdict(_psyMeasured.edgeM, _rangeM) : null;
    return {
      id:           i.id,
      name:         i.name,
      typeLabel:    PSY_POWER_TYPES[s.powerType] ?? s.powerType ?? "",
      testAbbr:     _psyAbbr[s.testChar] ?? (s.testChar || "").toUpperCase(),
      threshold,
      prRequired:   s.prRequired ?? 0,
      // Полное книжное требование и «а Метки-то нет» (wdbc-k1q4). Гейт на
      // манифестации был, но игрок узнавал о нём только нажав кнопку: причина
      // есть, а нащупать её надо. Здесь она видна в самой строке силы.
      requirement:  s.requirement || "",
      missingMark:  missingMarkForPower(actor, i)?.label ?? "",
      // Клеточный Контроль: выбранные эффекты и кнопка «выбрать» (apps/psy-variant-choice.mjs).
      cellular:     cellularRow(i),
      // Био-Пушка, Лепка Плоти, Живой Панцирь, Мантия, Веретено Судьбы (6-core, макет UI 04.12).
      variantPick:  psyVariantRow(i, { pr: actor.system?.psyker?.rating }),
      cost:         s.cost ?? 0,
      disciplineLabel: PSY_DISCIPLINES[s.discipline]?.label ?? s.discipline ?? "",
      hasFocus:     _psyFocus.includes(s.discipline),
      subtype:      s.subtype || "",
      actionLabel:  PSY_ACTIONS[s.action] ?? s.action ?? "",
      range:        s.range || "—",
      rangeVerdictText: _verdict
        ? `до цели: ${_verdict.edgeM} м — ${_verdict.inBounds ? "В ПРЕДЕЛАХ" : "ВНЕ"}`
        : null,
      rangeInBounds: _verdict ? _verdict.inBounds : null,
      sustainable:  s.sustainable || false,
      isSustained:  s.isSustained || false,
      sustainedDegree: s.sustainedDegree ?? null,
      sustainCost:  s.sustainCost ?? 1,
      sustainActionLabel: PSY_ACTIONS[s.sustainAction] ?? s.sustainAction ?? "Свободное",
      isSignature:  _hasSignature && isSignaturePower(actor, i),
      wound:        (_wound && s.isSustained) ? (() => {
        const on = !!i.getFlag?.("warhammer-dbc", WOUND_FREE_FLAG);
        const g = woundFreeToggleGate(actor, i, { off: on });
        const effective = on && _wound.freeIds.includes(i.id);
        return { on, effective, ok: g.ok,
          title: on
            ? (effective ? "Рана в Реальности: поддерживается бесплатно (тPR не снижается). Клик — вернуть платное поддержание"
                         : `Рана в Реальности: помечена, но не действует — платного поддержания меньше 3 PR или сверх Cor.b (${woundFreeLimit(actor)}). Клик — снять пометку`)
            : (g.ok ? "Рана в Реальности: поддерживать эту силу бесплатно (до Cor.b сил, пока на платное уходит 3+ PR)" : g.reason) };
      })() : null,
      findText:     searchKey(i.name),
      weave:        (_hasFluid && isFluidWeavePower(s))
        ? (() => { const g = fluidWeaveGate(actor, i, { inCombat: _inCombat });
            return { ok: g.ok, title: g.ok ? "Текучее Плетение: развеять и тут же наложить вновь с теми же эPR и Успехами, без психотеста — 1 очко Плетения, раз в Ход, свободное действие" : g.reason }; })()
        : null,
      damage:       s.damage || "",
      damageType:   DAMAGE_TYPES[s.damageType] ?? s.damageType ?? "",
      // wdbc-5kd: penetration теперь формула строкой («PR», «PR*3»…), как и
      // damage — но, в отличие от damage (дайсы, единого числа нет), Пробитие
      // без дайсов и его можно сразу посчитать для превью тем же тПР, что и
      // порог психотеста чуть выше. Считаем НАПЕРЁД в число: «Пб {{penetration}}»
      // в шаблоне (tab-combat.hbs) — {{#if}}, а строка "0" (в отличие от числа 0)
      // для Handlebars ИСТИННА и без этого показывала бы «(Пб 0)» у всех сил.
      penetration:  mechFormulaTotalSafe(String(s.penetration ?? "0").replace(/\bPR\b/gi, _psyTpr)),
      effect:       s.effect || s.description || "",
      // wdbc-exjp: «Изучить Руну» — только у Сигиллита и только пока не
      // изучена. runeForbidden — Божественная психосила/Либрариум без
      // Prometheus Fire: книга прямо запрещает, кнопка не появляется вовсе
      // (жёсткий гейт книги, не вопрос ГМу, как нехватка опыта/бPR ниже).
      runeLearned:    _sigilliteRunes ? !!s.runeLearned : false,
      runeForbidden:  (_sigilliteRunes && !s.runeLearned) ? !runeLearnInfo(actor, i).allowed : false,
      runeLearnCost:  (_sigilliteRunes && !s.runeLearned) ? runeLearnInfo(actor, i).cost : 0
    };
  });

  context.psySchools = psySchools(context.psyPowers);

  // ── Силы навигатора (вкладка НАВ) ───────────────────────────────────────────
  context.navigatorPowers = allItems.filter(i => i.type === "navigatorPower").map(i => {
    const s = i.system;
    const abbr = CHARACTERISTICS[s.testChar]?.abbr ?? s.testChar ?? "";
    const mod  = s.testMod || 0;
    return {
      id: i.id, name: i.name,
      testLabel:   `${abbr}${mod >= 0 ? "+" : ""}${mod}${s.opposed ? " встр." : ""}`,
      actionLabel: PSY_ACTIONS[s.action] ?? s.action ?? "",
      range:       s.range || "—",
      requirement: s.requirement || "",
      powerKind:   s.powerKind || "",
      sustainable: s.sustainable || false,
      isSustained: s.isSustained || false,
      sustainedDegree: s.sustainedDegree ?? null,
      effect:      s.effect || s.description || ""
    };
  });

  // ── Геносемя (для Астартес) ─────────────────────────────────────────────────
  context.isAstartes      = system.race === "astartes";
  context.geneSeedOrigin  = system.geneSeed?.origin || "";
  // Селекты панели «Происхождение и легион» ушли вместе с панелью — легион и
  // культура задаются мастером создания (character-wizard.mjs, у него свои
  // options-билдеры). Здесь остаётся только то, что читает шапка.
  context.selectedLegion  = getLegion(system.geneSeed?.legion || "");
  context.selectedChapter = getChapter(system.geneSeed?.legion || "", system.geneSeed?.chapter || "");
  // Культура — независимый выбор (можно перенять у другого легиона, стр. 489-506)
  context.cultureLegionOptions  = buildCultureLegionOptions(system.geneSeed?.cultureLegion || "");
  context.cultureChapterOptions = buildChapterOptions(system.geneSeed?.cultureLegion || "", system.geneSeed?.cultureChapter || "");
  context.hasCultureOverride    = !!system.geneSeed?.cultureLegion;
  context.resolvedCulture       = system.geneSeed?.cultureLegion
    ? resolveCulture(system.geneSeed.cultureLegion, system.geneSeed?.cultureChapter) : null;
  // Гайд по имплантам Геносемени на вкладке ТЕЛО — на него ссылается
  // описание Черты «Геносемя» ("см. гайд на вкладке ТЕЛО"). Органы
  // выдаёт Конструктор той Черты обычными предметами-имплантами категории
  // "astartes" (module/apps/mechanics.mjs, kind:"equipment"), поэтому гайд не
  // хранит свою копию текста, а читает то же поле system.effect, что и карточка
  // импланта на вкладке ТЕЛО — расхождения быть не может по построению.
  context.geneSeedOrgans = allItems
    .filter(i => i.type === "implant" && i.system.category === "astartes")
    .map(i => ({
      id: i.id, name: i.name,
      effect:      i.system.effect || "",
      description: i.system.description || "",
      installed:   i.system.installed || ""
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  // Имя источника Геносемя/Культуры для шапки — ЧИСТОЕ имя легиона/варбанды
  // (без номера легиона, который несёт resolvedCulture.name/legion-info-title
  // на «Заметках» — там уместен, в компактной шапке нет).
  context.headerGeneSeedName = context.selectedChapter?.name || context.selectedLegion?.name || "";
  if (context.hasCultureOverride) {
    const cultureLegion  = getLegion(system.geneSeed.cultureLegion);
    const cultureChapter = getChapter(system.geneSeed.cultureLegion, system.geneSeed?.cultureChapter || "");
    context.headerCultureName = cultureChapter?.name || cultureLegion?.name || "";
  } else {
    context.headerCultureName = context.headerGeneSeedName;
  }
  // Текст «что даёт» — для вкладки «Досье» (мутации Геносемени,
  // склонности/бонусы Культуры). Своя культура берётся из того же
  // легиона/ордена, что и Геносемя, если перенятой культуры нет.
  context.geneSeedText = context.selectedChapter?.geneseed || context.selectedLegion?.geneseed || "";
  context.cultureText  = context.hasCultureOverride
    ? (context.resolvedCulture?.culture || "")
    : (context.selectedChapter?.culture || context.selectedLegion?.culture || "");

  // ── Псайкер (сводка для вкладки) ────────────────────────────────────────────
  const isEldarPsyker = isAeldariRace(system.race);
  const psyBPR = system.psyker?.rating ?? 0;
  const psyTPR = system.psyker?.currentRating ?? 0;
  context.psyker = {
    class:         system.psyker?.class || "bound",
    isEldar:       isEldarPsyker,
    themeKey:      isEldarPsyker ? "eldar" : (system.psyker?.class || "bound"),
    natureLabel:   isEldarPsyker ? "Древнее Мастерство"
                                 : (PSY_NATURES[system.psyker?.class]?.label ?? "Связанный"),
    rating:        psyBPR,
    ratingParts:   psyRatingParts({
      talent: psyRatingFromTalents(actor.items), chains: brokenChainsPrBonus(actor), rating: psyBPR,
      effects: [...(actor.appliedEffects ?? [])].filter(e => (e.changes ?? []).some(c => c.key === "system.psyker.rating")).map(e => e.name)
    }),
    testBonus:     5 * psyTPR,
    currentRating: psyTPR,
    sustain:       system.psyker?.sustain ?? 0,
    // Проводник Варпа: пипсы 1..бPR — заряжённые (доступны, ≤тPR) / истощённые (на поддержание).
    prPips:        Array.from({ length: Math.min(12, Math.max(0, psyBPR)) },
                     (_, i) => ({ charged: (i + 1) <= psyTPR })),
    overload:      psyTPR < 0
  };

  // ── Фокус Дисциплины (wdbc-l6zg) ──────────────────────────────────────────
  // "own" — выбор игрока (снимаемый чипами ниже), "granted" — дарован
  // способностью (Perfect Sorcerer и т.п.), чип для него показан, но
  // заблокирован — снять можно только сняв саму способность.
  {
    const own = ownFocusDisciplines(actor);
    const granted = grantedFocusDisciplines(actor);
    // Пикер предлагает только группы, которыми психайкер реально «рождается»
    // (core.json стр.293: «одной из пяти фундаментальных... или изредка
    // одной из редких») — Регулярные и Аэльдари/Божественные дисциплины
    // Фокуса при обычном выборе не имеют (canHaveFocusDiscipline).
    const pickerGroups = ["Фундаментальные", "Редкие"];
    // Исключение — Ревенант (wdbc-4umq): «Персонаж, ставший Ревенантом,
    // получает Фокус Дисциплины Ревенанта» (constants/disciplines.mjs, desc).
    // Пробуждение — на усмотрение ГМа, предмета «Иннари-Ревенант» в системе
    // нет (элитный архетип «Ревенант» — другой, мстительный дух), поэтому
    // выбор в пикере, но только эльдарам: книга называет и бывших друкхари,
    // экзодитов, корсаров.
    const REVENANT_RACES = ["azuriane", "halfEldar", "harlequin", "exodite", "ynnari", "drukhari"];
    const pickerExtra = REVENANT_RACES.includes(actor.system?.race) ? ["revenant"] : [];
    const chips = Object.entries(PSY_DISCIPLINES)
      .filter(([key, d]) => granted.includes(key) || pickerExtra.includes(key)
        || (pickerGroups.includes(d.group) && canHaveFocusDiscipline(key)))
      .map(([key, d]) => ({
        key, label: d.label,
        active: own.includes(key) || granted.includes(key),
        forced: granted.includes(key) && !own.includes(key)
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru"));
    context.psyFocus = { chips, hasAny: chips.some(c => c.active), taken: chips.filter(c => c.active).map(c => c.label).join(", ") };
  }

  // ── Предмет-Психофокус (Psy Focus / Психофокус, стр.243) ──────────────────
  // Привязка выбирается явно: система не гадает, какой из предметов в руке.
  // Резонансная Дисциплина спрашивается только там, где она что-то даёт —
  // у Good.Q и Best.Q.
  {
    const QUALITY_LABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
    const chosen = activeFocusItem(actor);
    const resonance = actor.system?.psyker?.focusResonance || "";
    const showResonance = chosen?.system?.quality === "good" || chosen?.system?.quality === "best";
    context.psyFocusItem = {
      options: psyFocusCandidates(actor).map(i => ({
        id: i.id, name: i.name, selected: i === chosen,
        qualityLabel: QUALITY_LABEL[i.system?.quality] || ""
      })),
      selectedId: chosen?.id ?? "",
      showResonance,
      resonance,
      disciplines: Object.entries(PSY_DISCIPLINES)
        .map(([key, d]) => ({ key, label: d.label, selected: key === resonance }))
        .sort((a, b) => a.label.localeCompare(b.label, "ru"))
    };
  }

  // ── Пулы Талантов Псайканы (пачка I1) ────────────────────────────────────────
  {
    const fluid = fluidWeaveTalent(actor);
    const sig = signatureTalent(actor);
    const fast = hasFastWeaving(actor);
    // Пул существует только в бою: метка могла остаться от прошлого боя.
    const fastLeft = _inCombat ? fastWeavingLeft(actor) : 0;
    const pips = (left, max) => "●".repeat(Math.max(0, left)) + "○".repeat(Math.max(0, max - left));
    // Варп-Замок (пачка I2): панель только носителям Таланта (или пока висит метка «не псайкер»).
    const warp = (hasWarpLock(actor) || warpLockActive(actor)) ? (() => {
      const t = Number(game.time?.worldTime) || 0;
      const sup = warpLockGate(actor, "suppress", t), emg = warpLockGate(actor, "emergency", t);
      const uses = warpLockUses(actor);
      const usedHour = uses.suppressAt.filter(x => t - x < WARP_LOCK_PERIOD && t - x >= 0).length;
      const wb = Math.max(0, Number(actor.system?.characteristics?.wp?.bonus) || 0);
      return {
        active: warpLockActive(actor), hasTalent: hasWarpLock(actor),
        suppressOk: sup.ok, suppressTitle: sup.ok ? "Подавить психопотенциал в начале своего Хода без урона: развеять все поддерживаемые силы, до начала следующего Хода вы не псайкер" : sup.reason,
        suppressUsed: usedHour, suppressMax: wb,
        emergencyLabel: emg.ok ? "готов" : (emg.code === "cooldown" ? warpLockHourLabel(emg.remaining) : (emg.code === "active" ? "—" : "")),
        canReset: uses.emergencyAt != null || uses.suppressAt.length > 0
      };
    })() : null;
    context.psyPools = (fluid || sig || fast || warp) ? {
      warpLock: warp,
      fluid: fluid ? { left: fluidWeaveLeft(actor), max: fluidWeaveMax(actor),
        pips: pips(fluidWeaveLeft(actor), fluidWeaveMax(actor)), canRestore: fluidWeaveLeft(actor) < fluidWeaveMax(actor) } : null,
      signature: sig ? { count: signatureNames(actor).length, limit: signatureLimit(actor) } : null,
      fast: fast ? { left: fastLeft, max: FAST_WEAVING_POOL,
        pips: pips(fastLeft, FAST_WEAVING_POOL), surprised: !!actor.system?.conditions?.surprised } : null
    } : null;
  }

  context.abilityTechPowers = allItems.filter(i => i.type === "techPower").map(i => ({
    id:   i.id,
    name: i.name
  }));

  // ── Техночудеса (для вкладки ТЕХ) ───────────────────────────────────────────
  context.techMiracles = allItems.filter(i => i.type === "techPower").map(i => {
    const s = i.system;
    return {
      id:            i.id,
      name:          i.name,
      // «Императив (4), Славословие (1)»; без моделируемого типа — «—» (core-7 п.1).
      typeLabel:     techTypeLabel(actor, i),
      disciplineLabel: TECH_DISCIPLINES[s.discipline]?.label ?? "",
      subtype:       s.subtype || "",
      rating:        s.rating ?? 0,
      cognitionCost: s.cognitionCost ?? 0,
      energyCost:    s.energyCost ?? 0,
      cost:          s.cost ?? 0,
      sustainCost:   s.sustainCost ?? 0,
      sustainActionLabel: TECH_ACTIONS[s.sustainAction] ?? s.sustainAction ?? "Свободное",
      actionLabel:   TECH_ACTIONS[s.action] ?? s.action ?? "",
      range:         s.range || "—",
      damage:        s.damage || "",
      damageType:    DAMAGE_TYPES[s.damageType] ?? s.damageType ?? "",
      penetration:   s.penetration ?? 0,
      sustained:     s.sustained || false,
      effect:        s.effect || s.description || "",
      // Славословие (макет UI 27.12): пока не скомпилировано — «⚙ Компилировать · N мин»
      // вместо «Активировать», после — метка «✓ скомпилировано» (sheets/tabs/tech.mjs).
      ...slavoRowState(actor, i)
    };
  });
  const cogVal = system.cognition?.value ?? 0, cogMax = system.cognition?.max ?? 0;
  context.cognition = {
    value: cogVal, max: cogMax, regen: system.cognition?.regen ?? 0,
    // Разгон (Талант Техномистика, Sahara 3-2501): кнопка рядом с «↻».
    canOverclock: hasOverclock(actor),
    // Облачная Когниция (пачка J): кнопка «Облако» рядом с «Разгон».
    canCloud: hasCloudCognition(actor),
    pips: Array.from({ length: Math.min(14, Math.max(0, cogMax)) }, (_, i) => ({ on: (i + 1) <= cogVal }))
  };
  const enVal = system.energy?.value ?? 0;
  const enMaxTotal = system.energy?.maxTotal ?? (system.energy?.max ?? 0);
  context.energy = {
    value:    enVal,
    max:      system.energy?.max ?? 0,
    bonusMax: system.energy?.bonusMax ?? 0,
    maxTotal: enMaxTotal,
    pips: Array.from({ length: Math.min(16, Math.max(0, enMaxTotal)) }, (_, i) => ({ on: (i + 1) <= enVal })),
    // Импланты Механикум (книга): Катушка Потенции снимает Усталость 2⚡ за 1,
    // Электу-Индукторы заряжают её тестом Tech-Use (rules/potentia-coil.mjs,
    // кнопки — sheets/tabs/tech.mjs). Кнопки видны, когда есть чем действовать.
    fatigueCost: COIL_FATIGUE_COST,
    canRelieveFatigue: enMaxTotal > 0,
    canCharge: enMaxTotal > 0 && allItems.some(i => i.type === "implant"
      && i.getFlag?.("warhammer-dbc", "installed") && !i.getFlag?.("warhammer-dbc", "disabled")
      && /electoo|электу/i.test(i.name)),
    // Мотивное Причастие (пачка J): кнопка «Причастие ⚡» — свои ⚡ в Катушки цели.
    canMotive: hasMotiveEucharist(actor) && enVal > 0
  };
  // Катушка Апокрифа (пачка J): вторая полоса и две кнопки, только с Талантом. Максимум считает
  // расчёт актора (rules/character/final-pools.mjs); заряды напрямую не тратятся.
  const apVal = system.apocryphaEnergy?.value ?? 0, apMax = system.apocryphaEnergy?.max ?? 0;
  context.apocrypha = hasApocryphaCoil(actor) ? {
    value: apVal, max: apMax,
    pips: Array.from({ length: Math.min(16, Math.max(0, apMax)) }, (_, i) => ({ on: (i + 1) <= apVal })),
    canTransfer: apMax > 0 && (apVal > 0 || enVal > 0),
    canCharge: context.energy.canCharge
  } : null;
  context.noosphereActions = NOOSPHERE_ACTIONS;
  // Кнопки масок «👁 Инфозрение» (ТЕХ) и «👁 Варп-зрение» (ПСИ), apps/sight-overlay.mjs.
  context.canInfosight = canInfosight(actor);
  context.canWarpSight = canWarpSight(actor);

  // ── Инфограждение: сводка по высокотехнологичному снаряжению персонажа ────
  // (module/apps/infoguard.mjs) — та же кнопка «Наложить», что и на листе
  // предмета, но списком на вкладке Тех, где игрок и так работает с Tech-Use.
  context.infoguardItems = allItems
    .filter(i => supportsInfoguard(i))
    .map(i => ({ id: i.id, name: i.name, successes: i.system.infoguard || 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  // ── Кибернетика Механикум: кнопки генерации ⚙/⚡ и тумблеры от имплантов ──────
  // Только установленные (флаг) импланты с директивами gen/toggle в IMPLANT_MECH.
  const RES_LABEL = { cognition: "Когниция", energy: "Энергия" };
  const techGen = [], techToggles = [], techFocusList = [];
  for (const it of allItems) {
    if (it.type !== "implant" || !it.getFlag?.("warhammer-dbc", "installed")) continue;
    const mech = implantMech(it.name);
    if (!mech) continue;
    const q = it.system.quality || "common";
    // Имплант с тумблером (Солнечный Конвертер: «Пока активен: +1⚡ в начале Хода») даёт
    // ресурс, только пока тумблер включён — выключил Псалом Дыхания Смерти (ревью пачки Ж п.8).
    const genOn = !mech.toggle || !!it.getFlag?.("warhammer-dbc", "techActive");
    if (Array.isArray(mech.gen) && genOn) {
      mech.gen.forEach((g, gi) => {
        techGen.push({
          itemId: it.id, genIdx: gi,
          implant: it.name.split("/")[0].trim(),
          res: g.res, resLabel: RES_LABEL[g.res] || g.res,
          amount: g.amount, label: g.label,
          fromCognition: g.fromCognition ?? 0
        });
      });
    }
    if (mech.toggle) {
      techToggles.push({
        itemId: it.id,
        implant: it.name.split("/")[0].trim(),
        label: mech.toggle.label, note: mech.toggle.note || "",
        active: !!it.getFlag?.("warhammer-dbc", "techActive")
      });
    }
    if (mech.ironFocus) {
      const IRON = { poor: "−10", common: "0", good: "+5", best: "+10" };
      techFocusList.push({ implant: it.name.split("/")[0].trim(), quality: q, mod: IRON[q] ?? "0" });
    }
  }
  context.techGenActions = techGen;
  context.techToggles    = techToggles;
  context.techFocusList  = techFocusList;

  // Логис-Данные (core стр. 386; макет UI 01.12): строка «ЛД на выделенной цели» под табло
  // Когниции — цель из Foundry-таргета, лист перерисовывается на хук targetToken (combat/logis-data.mjs).
  context.logisShow = hasLogisInput(actor);
  const logisMap = actor.getFlag?.("warhammer-dbc", LOGIS_FLAG) ?? {};
  const logisTgt = [...(globalThis.game?.user?.targets ?? [])].map(t => t.actor).find(a => a && a.uuid !== actor.uuid) ?? null;
  context.logisTarget = context.logisShow ? logisTargetLine(logisMap, logisTgt, logisCap(actor), actor.uuid) : null;
  context.logisTotal = logisTotal(logisMap);

  return context;
}


/**
 * Состояние компиляции Славословия для строки таблицы ТЕХНОЧУДЕСА.
 * Ксанитские Врата компилируются только ритуалом призыва — кнопки нет, остаётся «Активировать» с подсказкой.
 * @returns {{slavo:boolean, compiled:boolean, canCompile:boolean, compileMin:number}}
 */
export function slavoRowState(actor, item) {
  const s = item.system ?? {};
  const extra = (s.extraTypes || []).find(e => e.type === "slavoslovie");
  const slavo = s.miracleType === "slavoslovie" || !!extra;
  if (!slavo) return { slavo: false, compiled: false, canCompile: false, compileMin: 0 };
  const x = (s.miracleType === "slavoslovie" ? (s.rating || 1) : (extra?.x || 1)) + (frameLitanyRatingMod(actor, item) || 0);
  const compiled = !!s.compiled;
  const xanite = /xanite gate|ксанитск/i.test(item.name ?? "");
  return { slavo: true, compiled, canCompile: !compiled && !xanite, compileMin: x * 5 };
}
