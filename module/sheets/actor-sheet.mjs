import { activateEliteListeners } from "./elite-picker.mjs";
import { stripEffectOverrides, dropStaleCombatCounters } from "../helpers/effect-overrides-submit.mjs";
import { buyEliteArchetype } from "../apps/elite-buy.mjs";
import { activateHaemonculusListeners } from "./tabs/haemonculus.mjs";
import { openItemPicker, talentCategory } from "./item-picker.mjs";
import { openGearPicker } from "./gear-picker.mjs";
// module/sheets/actor-sheet.mjs

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { BODY_TYPES } from "../constants/body-map.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }    from "../constants/skills.mjs";
import { ITEM_TYPES, GEAR_ITEM_TYPES } from "../constants/items.mjs";
import { _degWord, splitTopLevel, esc } from "../helpers/utils.mjs";
import { ruSpec } from "../apps/creation.mjs";
import { openCharacterWizard } from "../apps/character-wizard.mjs";
import { onConvertToHorde, convertActorToHorde } from "../apps/horde-convert.mjs";
import { buildGetData } from "./sheet-helpers.mjs";
import { characterContext, charLabel } from "./character-context.mjs";
import { showAttackDialog } from "./attack-dialog.mjs";
import { rollMutationOrGift, openMutationPicker } from "./tabs/mutations.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { spendLogisMarks } from "../combat/logis-phase2.mjs";
import { LOGIS_CARD_SKIP, LOGIS_ROUTINE_RULE, isPhysicalChar, logisDefenceMods, logisLogarithmSpend, logisPenalty, logisTestTarget } from "../rules/logis-phase2.mjs";
import { payIntTestAction } from "../combat/bone-head.mjs";
import { rageSocialRefusal } from "../combat/rage-behavior.mjs";
import { rageSocialAutoFail, RAGE_AUTOFAIL_SIDE } from "../rules/rage-behavior.mjs";
import { applyOnTargetFailConditions } from "../rules/on-target-fail.mjs";
import { createDisorderItem, activateDisorderListeners,
         openFearDialog, openTraumaDialog, rollDisorder } from "./tabs/disorders.mjs";
import { activateDiseaseListeners } from "./tabs/diseases.mjs";
import { fatiguePenalty, marchPenalty, activateConditionsListeners, addCondition } from "./tabs/conditions.mjs";
import { helmetlessBonus } from "../rules/situational.mjs";
import { painChatMsg } from "./tabs/pain.mjs";
import { applyHealing } from "./tabs/healing.mjs";
import { activateDrugListeners } from "./tabs/drugs.mjs";
import { activatePsychicListeners, activateNavigatorPower, executePsychotest,
         resolvePsyCastAttr, rollPsyWpTest, rollPsyniscience, showManifestDialog,
         wirePsyManifestPreview } from "./tabs/psychic.mjs";
import { activateTechListeners, activateTechMiracle, techGenResource } from "./tabs/tech.mjs";
import { activateGearListeners, toggleGearModActive } from "./tabs/gear.mjs";
import { betterThanPoorEquipped, UNSEEN_BEGGAR } from "../rules/unseen-beggar.mjs";
import { QUALITY_LABELS } from "../constants/ship-quality.mjs";
import { craftTabContext, activateCraftListeners } from "./tabs/craft.mjs";
import { activateRitualListeners } from "./tabs/rituals.mjs";
import { activateWarpRoutesListeners } from "./tabs/warp-routes.mjs";
import { activateAspirationListeners } from "./tabs/aspirations.mjs";
import { socialContext, activateSocialListeners } from "./tabs/social.mjs";
import { activeEffectsTabContext } from "../apps/effects-summary.mjs";
import { showTempModifierDialog, removeTempModifier } from "../apps/temp-modifier.mjs";
import { showAptitudeBindingDialog } from "../apps/aptitude-binding-dialog.mjs";
import { CHAR_APTITUDES } from "../constants/advancement.mjs";

import { minionsPanelContext, activateMinionPanelListeners } from "./tabs/minions-panel.mjs";
import { onMinionCreate } from "../apps/minion-creator.mjs";
import { isMinionTalent, minionSlotOf } from "../rules/minion-build.mjs";
import { promptMinionSlot, applyMinionSlot } from "../apps/minion-talent.mjs";
import { isCannonFodder, promptCannonFodderMinion, applyCannonFodderPick } from "../apps/cannon-fodder.mjs";
import { refundXP, talentCost, talentReason } from "../apps/duplicate-refund.mjs";
import { activatePathListeners } from "./tabs/paths.mjs";
import { activateCombatListeners } from "./tabs/combat.mjs";
import { mountPanelContext, activateMountPanelListeners } from "./tabs/mount-panel.mjs";
import { patronPanelContext, activatePatronPanelListeners } from "./tabs/patron-panel.mjs";
import { coverUpPanelContext, activateCoverUpPanelListeners } from "./tabs/cover-up-panel.mjs";
import { dreadnoughtPanelContext } from "./tabs/dreadnought-panel.mjs";
import { SANITY_RECOVERY_TALENTS, sanityRecoveryTalentsOf, dailyWillTestOutcome,
         electrostimulatorBoost, ferumInfernusActive } from "../rules/dreadnought.mjs";
import { woundLossUpdates } from "../rules/wounds.mjs";
import { activateBodyListeners } from "./tabs/body.mjs";
import { activatePossessionListeners } from "./tabs/possession.mjs";
import { activateAdvanceListeners, syncAdvanceColumnHeight } from "./tabs/advance.mjs";
import { SHARED_ACTIONS, SLATE_ACTIONS, applySlateState, enableViewControls, newSlateState } from "./tabs/slate.mjs";
import { slateContext } from "./slate-context.mjs";
import { activateItemContextMenu, openContextMenu } from "./context-menu.mjs";
import { _resolveSoulBurn }                 from "../hooks.mjs";
import { openRigManager }                   from "../apps/rig-manager.mjs";
import { openXpLog }                        from "../apps/xp-log.mjs";
import { openRequisition }                 from "../apps/requisition.mjs";
import { infamyContext, changeInfamy, restoreInfamy, spendInfamy, actorInfamyMaxForSheet } from "../apps/infamy-points.mjs";
import { tempInfamyInfo } from "../rules/temp-infamy.mjs";
import { ruleFlagCost } from "../rules/flags.mjs";
import { spendCapabilityCost } from "../combat/capability-cost.mjs";
import { gainResource } from "../apps/resource-pools.mjs";
import { runMechScriptEntry } from "../apps/mechanics.mjs";
import { applyTouchedByFates } from "../rules/daemon-locus.mjs";
import { promptStatAdd } from "../apps/stat-log.mjs";
import { CHAOS_PATRONS, chaosPatronMeta, godAttentionTip } from "../constants/chaos-patron.mjs";
import { charStereotypesFor, effectivePricingMode, worldAdvancePricingMode, PRICING_MODES } from "../constants/patronage.mjs";
import { applyArchetype } from "../apps/archetypes.mjs";
import { homeworldRollMods, matchesContext } from "../constants/homeworlds.mjs";
import { gearQualityRollMod } from "../constants/quality.mjs";
import { ruleRollModsHtml, ruleRerollsHtml, ruleAutoModsHtml, autoModsTotal, autoSuccessChecked, autoFailChecked, successMulChecked, successAddChecked } from "../rules/roll-mods.mjs";
import { socialFactionPickerShown, socialFactionOptions, withSocialFaction } from "../rules/social-faction.mjs";
import { sensePickerShown, senseSelectHtml, withSense } from "../rules/awareness-talents.mjs";
import { WITCHFINDER_CAP, witchfinderTestKind } from "../rules/defiance-talents.mjs";
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { getFactionIndex } from "../rules/factions.mjs";
import { EXCESS_LEGACY_RULE_ID } from "../rules/legacy-weapon.mjs";
import { rollExcessLegacyRiskTest } from "../combat/legacy-weapon-excess.mjs";
import { commitRerollUse } from "../combat/angel-hunters.mjs";
import { aceOperatorSkillButtonHtml } from "../combat/ace-operator.mjs";
import { enduranceReady, enduranceHits, enduranceOutcome, isOwnTurn, ENDURANCE_HITS, ENDURANCE_TRACK, ENDURANCE_IMMUNE } from "../combat/endurance.mjs";
import { resolveKindOutcome, applyAssistedMasteryCrit } from "../rules/kind-outcome.mjs";
import { cardFailUndo } from "../rules/fail-undo.mjs";
import { awarenessTalentDegrees } from "../rules/awareness-talents.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { infamyFailSuccessButtonsHtml } from "../apps/infamy-fail-success.mjs";
import { isMoraleOpposedSkill, resolveTest, isSocialSkill } from "../rules/resolve-test.mjs";
import { faithfulResistBonus } from "../rules/dark-apostle.mjs";
import { brokenAutoFail } from "../rules/warpsmith.mjs";
import { actorIdentityUuids } from "../combat/command-state.mjs";
import { hunterHindranceApplies } from "../rules/master-of-executions.mjs";
import { fullMoveHindranceActive } from "../combat/action-economy.mjs";
import { applyLordOfExoditesFailPenalty } from "../combat/lord-of-exodites.mjs";
import { showDelegateTestPicker, activeOwnerOf, requestDelegatedTest } from "../rules/delegate-test.mjs";
import { testKindHtml, diceModeHtml, difficultyHtml, readTestKind, readDiceChoice, mergeReroll,
         wireTestKindLive, rollD100WithReroll, opposedComparisonHtml } from "../rules/test-kind-widget.mjs";
import { resolveOpposed, testTargetList, parseTestTarget } from "../rules/test-kind.mjs";
import { applyGain } from "../rules/extended-test.mjs";
import { hasUnnaturalCharacteristic } from "../rules/unnatural-characteristic.mjs";
import { singleCombatNoUnnaturalTie } from "../combat/single-combat.mjs";
import { egomaniaOverrideResult } from "../rules/egomania.mjs";
import { PERSONAL_ADAPTATION_CAPABILITY, PERSONAL_ADAPTATION_FLAG,
         personalAdaptationCap, personalAdaptationBonusFor, nextPersonalAdaptationBonuses, personalAdaptationKey }
  from "../rules/personal-adaptation.mjs";
import { skillTotal } from "../combat/movement-actions.mjs";
import { opposedSide, COMMERCE_COUNTER_CHARS } from "../rules/opposed-skill.mjs";
import { assistRejection, assistThresholdBonus, assistDegrees, DEFAULT_ASSIST_MAX,
         assistsBeyondCap, countedAssists }
  from "../rules/assists.mjs";
import { specOptions, specDef } from "../constants/skill-specializations.mjs";
import { applyHomeworld, actorHomeworldKey } from "../apps/homeworlds.mjs";
import { applyDivination } from "../apps/divinations.mjs";
import { applyRace, applySubrace, clearRace, clearSubrace,
         actorRaceItem, actorSubraceItem,
         applyYnnari, applyHarlequin } from "../apps/races.mjs";
import { raceDef } from "../apps/race-library.mjs";
import { raceKeyOf, isAeldariRace } from "../apps/race-library.mjs";
import { openRacePicker } from "./race-picker.mjs";
import { isFeatureEnabled } from "../constants/features.mjs";
import { whenEditable, onTab, onPortrait } from "./v2-helpers.mjs";
import { actorFactionsContext, activateFactionFieldListeners } from "../apps/actor-factions.mjs";
import { toggleAbility } from "../apps/toggle-abilities.mjs";
import { armorSkillModsFor } from "../combat/armor-properties.mjs";
import { lerneanIgnoresArmourPenalty } from "../rules/lernean.mjs";
import { socialDouble } from "../rules/veteran-doubles.mjs";
import { actorHasAspectPath } from "../constants/aeldari-paths.mjs";
import { zeroBlankNumbers } from "../helpers/blank-zero.mjs";
import { clearHololithBriefing } from "../combat/hololith-briefing.mjs";
import { restoreJudgementTrophy } from "../combat/trophy-kill.mjs";
import { markPreyFromTarget } from "../combat/marked-prey.mjs";
import { clearForesight, clearBetrayerBonus } from "../apps/talent-actions.mjs";
import { ignoresWeight, IGNORE_WEIGHT_FLAG } from "../rules/encumbrance.mjs";
import { isNotableCharacter, NOTABLE_FLAG } from "../rules/resilience-talents.mjs";
import { LEADER_OR_CHAMPION_FLAG, LORD_MIGHT_FLAG } from "../rules/berserker-talents.mjs";
import { hasWarChant, warChantSinging, WAR_CHANT_FLAG,
         WAR_CHANT_SING_ALONG_FLAG, commandersOf } from "../rules/leadership-talents.mjs";
import { convertActorToMinion } from "../apps/minion-convert.mjs";
import { infamyBoostRowHtml, infamyBoostModOf, readInfamyBoost, spendInfamyBoost } from "../combat/infamy-boost.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

/** Книжная пара Склонностей Навыка — [char, apt2] его определения. */
const bookSkillPair = (key) => {
  const def = SKILLS_DEF[key] || GROUP_SKILLS_DEF[key];
  return def ? [def.char, def.apt2].filter(Boolean) : [];
};
/** Как объект называется на листе — для заголовка диалога. */
const labelOfObject = (scope, key) => (scope === "char"
  ? CHARACTERISTICS[key]?.label
  : (SKILLS_DEF[key] || GROUP_SKILLS_DEF[key])?.label) || "";

// Псевдонимы коротких имён талантов из данных рас/архетипов → имена в библиотеке
// (по англ. части, в нижнем регистре). Покрывает расхождения «Minion» →
// «Minion of Chaos», дефисы, мн.ч. и опечатки.
// Экспортируются: та же таблица и регулярка нужны Этапу 3 нового мастера
// (character-wizard.mjs) — там разбор списка талантов на «выбор» продублирован
// без диалога, но по тем же правилам.
export const TALENT_ALIAS = {
  "minion":               "minion of chaos",
  "erudite infernal":     "erudite-infernal",
  "clues from the crowd": "clues from the crowds",
  "sure stitch":          "sure strike"
};
// Разделители вариантов выбора в данных: « или » и «/».
export const TALENT_CHOICE_SEP = /\s+или\s+|\s*\/\s*/i;

// ── Действия листа ───────────────────────────────────────────────────────────
// ApplicationV2 зовёт обработчик [data-action] с this = лист и элементом-
// источником вторым аргументом. Здесь только СВОИ кнопки листа: всё, что уже
// вынесено во вкладки (module/sheets/tabs/), навешивают их модули, и в карту
// действий оно не попадает. Общая обвязка — в v2-helpers.mjs.

// ── Очки Бесчестия (общая полоса infamy-strip) ──
function onInfamyMinus()   { return this._ipChange(-1); }
function onInfamyPlus()    { return this._ipChange(+1); }
function onInfamyRestore() { return this._ipRestore(); }
function onInfamySpend(event, target) { return this._ipSpend(target.dataset.ability); }

// ── Очки Трофеев (Мастер Казней): кнопки ячейки «Трофеи» в шапке ──
// ⚖ Трофеи Приговора — возврат Очка по решению ГМа (combat/trophy-kill.mjs::restoreJudgementTrophy); не-ГМу — отказ.
// 🎯 Отмеченная Добыча — отметить выцеленную цель за Очко (combat/marked-prey.mjs).
async function onTrophyJudgement() {
  const res = await restoreJudgementTrophy(this.actor);
  if (res.reason === "notGM") ui.notifications.warn("⚠️ Трофеи Приговора возвращает ГМ — приговор оценивает он.");
  else if (res.reason === "full") ui.notifications.warn("⚠️ Пул Очков Трофеев уже полон (максимум P.b).");
}
function onTrophyMarkPrey() { return markPreyFromTarget(this.actor); }
// «+» у пула ресурса архетипа (Испить кровь, Медитация…) — apps/resource-pools.mjs.
function onResourcePoolGain(event, target) { return gainResource(this.actor, target.dataset.pool); }

// ── Возможности сейчас: кнопка «Потратить» у записей с ценой (wdbc-1dc8) ──
// Цена не сериализуется в DOM — пересчитывается свежей ruleFlagCost на клик,
// тем же путём, что и context.activeCapabilities (sheet-helpers.mjs), чтобы
// не разъехаться со списком, отрисованным на момент рендера.
async function onCapabilitySpend(event, target) {
  const key = target.dataset.key;
  const cost = ruleFlagCost(this.actor, key, { kind: "skill" });
  // Локус Фанатизма (wdbc-smc): в отличие от остальных ценовых возможностей
  // (которые списывают цену и постят только флейвор-карточку), эта реально
  // что-то делает — cross-actor выдача Трейта демонам в радиусе Локуса.
  // Цена списывается, только если эффект нашёл хотя бы одну цель (иначе
  // список пуст, и applyTouchedByFates сама предупредила игрока — списывать
  // Очко Бесчестия «в пустоту» не должно).
  if (key === "aura.touchedByFates") {
    const applied = await applyTouchedByFates(this.actor);
    if (!applied) return false;
  }
  // Незримый Нищий (wdbc-1rno): книга разрешает наложить чары, ТОЛЬКО пока
  // надето одно Poor.Q. Полудействие цены уже лежит в данных записи, а вот
  // это условие игрок иначе проверяет глазами по всему инвентарю и ошибается
  // ровно на том предмете, о котором забыл. Тот же приём, что у Локуса
  // Фанатизма выше: предусловие ДО списания — иначе полудействие сгорело бы
  // впустую.
  if (key === UNSEEN_BEGGAR) {
    const blockers = betterThanPoorEquipped(this.actor.items);
    if (blockers.length) {
      ui.notifications.warn(`Незримый Нищий: чары требуют только снаряжения Poor.Q. Мешают: ${
        blockers.map(b => `${b.name} (${QUALITY_LABELS[b.quality] || b.quality})`).join(", ")}.`);
      return false;
    }
  }
  return spendCapabilityCost(this.actor, cost, target.dataset.label);
}

// kind:"script" запись с ценой/частотой (wdbc-suwp) — та же панель, кнопка
// «▶ Запустить» вместо «Потратить»: гейт (троттлинг+цена) и списание живут
// внутри runMechScriptEntry (module/apps/mechanics.mjs), эта функция лишь
// находит сам предмет по id, полученному из data-атрибута строки.
function onCapabilityScriptRun(event, target) {
  const item = this.actor.items.get(target.dataset.itemId);
  return runMechScriptEntry(item, target.dataset.groupId, target.dataset.entryId);
}

// ── Свёртки: состояние ОКНА, а не актора — без ре-рендера ──
function onCombatCollapse(event, target) {
  const key = target.dataset.collapse;
  this._combatCollapse[key] = !this._combatCollapse[key];
  target.closest(".combat-collapsible")?.classList.toggle("collapsed", this._combatCollapse[key]);
}

// Свёртки: универсальный механизм для ЛЮБОГО блока листа (wdbc-bk4f), не
// только «Импланты»/СОСТЯЗАНИЯ, которые уже сворачивались каждый своим
// способом. Блок помечается атрибутом data-collapse-key="<уникальный ключ>"
// на СЕБЕ (любой уже существующий класс панели, новую обёртку заводить не
// нужно), а на его .panel-title — data-action="panelCollapse"; больше в
// разметке ничего менять не нужно, CSS прячет всё после .panel-title сам
// (styles/base/common.css). Состояние окна, не актора — без ре-рендера/
// actor.update, восстанавливается после ре-рендера в _onRender (см. ниже),
// тем же приёмом, что _gearHostCollapse.
export function onPanelCollapse(event, target) {
  if (event.target.closest("button, select, input, a, label")) return;   // не по контролам внутри заголовка
  const panel = target.closest("[data-collapse-key]");
  const key = panel?.dataset.collapseKey;
  if (!key) return;
  if (this._panelCollapse.has(key)) this._panelCollapse.delete(key);
  else this._panelCollapse.add(key);
  panel.classList.toggle("collapsed", this._panelCollapse.has(key));
}

// Субвкладки вкладки ТЕЛО (wdbc-ycgk, полный редизайн — Плоть/Разум/Скверна):
// состояние окна, тем же приёмом, что onPanelCollapse выше — не actor.update,
// восстанавливается после ре-рендера в _onRender. Один активный ключ, а не
// Set: субвкладки взаимоисключающие, не сворачиваемые независимо друг от друга.
export function onBodySubtab(event, target) {
  const key = target.dataset.subtab;
  const root = target.closest(".body-cogitator");
  if (!key || !root) return;
  this._bodySubtab = key;
  root.querySelectorAll(".bc-subtab").forEach(t => t.classList?.toggle("active", t.dataset.subtab === key));
  root.querySelectorAll(".bc-subpanel").forEach(p => p.classList?.toggle("active", p.dataset.subpanel === key));
}

function onGearCat(event, target) {
  if (event.target.closest("button, select, input, a")) return;   // не по контролам внутри
  const key = target.dataset.gearCat;
  this._gearCollapse[key] = !this._gearCollapse[key];
  target.closest(".gear-cat")?.classList.toggle("collapsed", this._gearCollapse[key]);
}

function onGearModsToggle(event, target) {
  event.preventDefault(); event.stopPropagation();
  const hid = target.dataset.hostId;
  if (this._gearHostCollapse.has(hid)) this._gearHostCollapse.delete(hid);
  else this._gearHostCollapse.add(hid);
  this._applyGearHostCollapse(hid);
}

function onPathsToggle(event, target) {
  event.preventDefault();
  const nowOpen = this._pathsOpen === false;             // был свёрнут → разворачиваем
  this._pathsOpen = nowOpen;
  this.element?.querySelectorAll(".paths-collapse")
    .forEach(n => n.classList.toggle("collapsed", !nowOpen));
  target.textContent = (nowOpen ? "▾" : "▸") + " Пути";
}

// Раскрытие описания таланта/черты/мутации в выпадающей строке под основной.
// Строка описания всегда идёт СЛЕДУЮЩИМ <tr> сразу за строкой с кнопкой — берём
// её так, а не поиском по data-item-id: на одном листе таблицы талантов, черт,
// имплантов и органов Геносемени независимы, и если бы где-то совпал id,
// раскрытие по атрибуту открыло бы сразу все совпадения.
function onAbilityDetail(event, target) {
  event.preventDefault(); event.stopPropagation();
  const tr  = target.closest("tr");
  const row = tr?.nextElementSibling;
  if (!row?.classList.contains("ability-detail-row")) return;
  const shown = row.style.display === "none";
  row.style.display = shown ? "" : "none";
  target.textContent = shown ? "▾" : "▸";
  tr.classList.toggle("ability-row-open", shown);
}

// Кнопка «вкл./выкл.» у подспособности переключаемой способности (Локус
// Герольда и подобные «раз в Ход выбери один из N»). Что именно станет
// включённым — считает module/rules/toggle-abilities.mjs, применяет
// module/apps/toggle-abilities.mjs; лист перерисуется сам по updateItem.
async function onToggleAbility(event, target) {
  event.preventDefault(); event.stopPropagation();
  await toggleAbility(this.actor, target.dataset.parentId, target.dataset.itemId);
}



// ── Кнопки «+» показателей: Безумие/Порча (число или XdY+Z), Опыт,
//    Благосклонность Бога-покровителя (ЗАПИСИ) — общий диалог+лог в чат ──
async function onStatAdd(event, target) {
  event.preventDefault();
  event.stopPropagation();
  const stat = target.dataset.stat;
  if (stat === "insanity") {
    await promptStatAdd(this.actor, { label: "Безумие", path: "system.insanity.value", allowDice: true });
  } else if (stat === "corruption") {
    const isEldanar = actorSubraceItem(this.actor)?.system?.key === "eldanar";
    await promptStatAdd(this.actor, {
      label: "Порча", path: "system.corruption.value", allowDice: true,
      note: isEldanar
        ? "Эльданар не получает дополнительный Cor от расы, путей и иных источников — только за то, что взято сознательно."
        : ""
    });
  } else if (stat === "xpTotal") {
    // Ловит на Лету (X) / Fast Learner: +X% к прибавляемому опыту, читаем
    // живой процент с актора (module/documents/actor.mjs, system.fastLearnerBonus).
    await promptStatAdd(this.actor, {
      label: "Опыт (Всего)", path: "system.experience.total",
      bonusPercent: this.actor.system?.fastLearnerBonus || 0,
      xpLog: true
    });
  } else if (stat === "patronFavor") {
    const god = target.dataset.god;
    const meta = chaosPatronMeta(god);
    await promptStatAdd(this.actor, { label: `Благосклонность — ${meta.label}`, path: `system.patronFavor.${god}` });
  } else if (stat === "sanity") {
    // Единственная кнопка покрывает и потерю (урон Дредноуту, провал теста
    // Воли — отрицательное число), и все способы восстановления книги
    // (Гибернация — 1dX за неделю, Электростимуляторы, Таланты на кубах):
    // они разные по РИТУАЛУ, но одинаковы по РЕЗУЛЬТАТУ — число с причиной.
    // Максимум читается заново при каждом клике: он производный и меняется
    // вместе с W.b и количеством «Ядро Воспоминаний».
    const max = this.actor.system.sanity?.max ?? null;
    await promptStatAdd(this.actor, {
      label: "Здравомыслие", path: "system.sanity.value", allowDice: true, clampMax: max
    });
  }
}

// Четыре Таланта пилота Дредноута (стр. 58): исполненное условие — на
// усмотрение стола, кнопка лишь считает результат — трату 1 Очка Бесчестия
// и бросок 2d10 в Здравомыслие. Путь/максимум ОБ — те же геттеры, что и у
// общей траты Хаосита (_infamyPath/_infamyMax/_ipChange), Талант просто
// открывает доступ к ним ещё с одной стороны.
async function onSanityTalentRecover(event, target) {
  event.preventDefault();
  const talent = SANITY_RECOVERY_TALENTS.find(t => t.key === target.dataset.talent);
  if (!talent) return;
  if (!sanityRecoveryTalentsOf(this.actor.items).some(t => t.key === talent.key)) return;

  const ip = Math.max(0, Number(foundry.utils.getProperty(this.actor, this._infamyPath)) || 0);
  if (!this._infamyEnabled || ip < 1)
    return ui.notifications.warn("Нет Очков Бесчестия для восстановления Здравомыслия.");
  const endurance = talent.key === "endurance" && !!game.combat?.started;
  if (endurance && !enduranceReady(this.actor))
    return ui.notifications.warn(`Превозмогание: непоглощённых попаданий с конца прошлого Хода ${enduranceHits(this.actor)} из ${ENDURANCE_HITS}.`);

  await this._ipChange(-1);
  const roll = await new Roll("2d10").evaluate();
  const max = this.actor.system.sanity?.max ?? null;
  const cur = Number(this.actor.system.sanity?.value) || 0;
  let next = max != null ? Math.min(max, cur + roll.total) : cur + roll.total;
  let extra = "";
  if (endurance) {
    const res = enduranceOutcome({ current: cur, max, roll: roll.total, ownTurn: isOwnTurn(this.actor),
      sanityAt: this.actor.getFlag("warhammer-dbc", ENDURANCE_TRACK)?.sanityAt });
    next = res.value;
    await this.actor.setFlag("warhammer-dbc", ENDURANCE_IMMUNE, res.turns);
    extra = ` Возвращено потерянное с конца прошлого Хода: ${res.restored}. Иммунитет к потере Здравомыслия до конца следующего Хода.`;
  }
  await this.actor.update({ "system.sanity.value": next });

  // Не карточка теста, а строка о трате и прибавке: ни Порога, ни исхода —
  // общий сборщик нарисовал бы вокруг неё пустую рамку карточки.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `<b>${esc(talent.label)}</b>: −1 Очко Бесчестия, +<b>${roll.total}</b> Здравомыслия `
      + `(${cur} → ${next}).${extra}`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, rollMode));
}

// Суточный тест бодрствования пилота Дредноута (стр. 57): фиксированный
// W+0 без модификаторов (саркофаг), Провал сразу списывает Здравомыслие на
// число Провалов — книга не оставляет тут выбора, поэтому в отличие от
// общей кнопки «±» причина не спрашивается.
async function onDreadnoughtDailyTest(event) {
  event.preventDefault();
  const wp = Number(this.actor.system.characteristics?.wp?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  const { success, degrees, sanityLoss } = dailyWillTestOutcome(roll.total, wp);

  let next = null;
  if (sanityLoss > 0) {
    const cur = Number(this.actor.system.sanity?.value) || 0;
    next = Math.max(0, cur - sanityLoss);
    await this.actor.update({ "system.sanity.value": next });
  }

  await postTestCard(this.actor, {
    title: "Тест бодрствования — W+0",
    // Порог без слагаемых: тест фиксированный W+0 (см. комментарий выше),
    // поэтому скобок с подписями здесь нет — их нечем наполнить.
    threshold: rollStatLine({ label: "W", threshold: wp, rv: roll.total }),
    outcome: success
      ? `<span class="roll-success">Успех — ${degrees} ${_degWord(degrees)}</span>`
      : `<span class="roll-failure">Провал — ${degrees} ${_degWord(degrees)}, `
        + `−${sanityLoss} Здравомыслия (${next})</span>`
  }, { rolls: [roll] });
}

// Электростимуляторы Дредноута (стр. 58): разовый буст Здравомыслия, откат —
// вручную (тикающего таймера в системе нет, тот же случай, что и Пост-эффект
// Препаратов в drugs.mjs). Сумму буста храним на пилоте (system.electrostim),
// чтобы «Откат» знал, сколько снимать, даже после перерисовки листа.
async function onElectrostimActivate(event) {
  event.preventDefault();
  if (this.actor.system.electrostim?.active) return;
  const wpBonus = Number(this.actor.system.characteristics?.wp?.bonus) || 0;
  const { amount, delayMinutes } = electrostimulatorBoost(wpBonus);
  const max = this.actor.system.sanity?.max ?? null;
  const cur = Number(this.actor.system.sanity?.value) || 0;
  const next = max != null ? Math.min(max, cur + amount) : cur + amount;

  await this.actor.update({
    "system.sanity.value": next,
    "system.electrostim.active": true,
    "system.electrostim.amount": amount
  });

  // Не карточка теста, а уведомление (Буст включён): ни броска, ни Порога —
  // переводить на общий сборщик нечего.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Электростимуляторы</div>
        <div class="roll-outcome"><span class="roll-success">+${amount} Здравомыслия (${cur} → ${next})</span></div>
        <div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">
          Через ~${delayMinutes} мин. нажмите «Откат»: буст снимется, придёт 1d5 непоглощаемого урона.
        </div>
      </div>`
  }, rollMode));
}

async function onElectrostimRollback(event) {
  event.preventDefault();
  const es = this.actor.system.electrostim;
  if (!es?.active) return;
  const amount = Number(es.amount) || 0;
  const cur = Number(this.actor.system.sanity?.value) || 0;
  const next = Math.max(0, cur - amount);

  const roll = await new Roll("1d5").evaluate();
  const woundUpdates = woundLossUpdates(this.actor.system, roll.total);

  await this.actor.update({
    "system.sanity.value": next,
    "system.electrostim.active": false,
    "system.electrostim.amount": 0,
    ...woundUpdates
  });

  await postTestCard(this.actor, {
    title: "Электростимуляторы — откат",
    outcome: `<span class="roll-failure">−${amount} Здравомыслия (${cur} → ${next})</span>`,
    // Урон отката идёт ПОСЛЕ исхода и своей подписью («Непоглощаемый урон»,
    // а не «Бросок») — поэтому он свой блок, а не общая строка броска: тут не
    // тест, а последствие, и порядок строк сложился обратный.
    sections: [`<div class="roll-dice">Непоглощаемый урон: <b>${roll.total}</b></div>`]
  }, { rolls: [roll] });
}

// «Ферум Инфернус» (стр. 58): пока Здравомыслие ниже ½Inf+5, раз в игровой
// час +1. В системе нет тикающего хука по игровому времени (нашёлся только
// updateWorldTime, который лишь перерисовывает виджет календаря), поэтому
// кнопка — ручной «тик», который игрок жмёт сам по прошествии часа.
async function onFerumInfernusTick(event) {
  event.preventDefault();
  const infTotal = Number(this.actor.system.characteristics?.inf?.total) || 0;
  const cur = Number(this.actor.system.sanity?.value) || 0;
  if (!ferumInfernusActive(cur, infTotal)) {
    return ui.notifications.info("Ферум Инфернус: Здравомыслие уже не ниже порога — восстановления нет.");
  }
  const max = this.actor.system.sanity?.max ?? null;
  const next = max != null ? Math.min(max, cur + 1) : cur + 1;
  await this.actor.update({ "system.sanity.value": next });

  // Не карточка теста, а уведомление (Часовой тик): ни броска, ни Порога —
  // переводить на общий сборщик нечего.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Ферум Инфернус</div>
        <div class="roll-outcome"><span class="roll-success">+1 Здравомыслия (${cur} → ${next})</span></div>
      </div>`
  }, rollMode));
}

// Гибернация (стр. 57) — основной способ восстановить Здравомыслие: часовой
// техноритуал (комбинированный тест Tech-Use-40 + Medicae-40, 2-8
// ассистентов — тесты кидают обычными кнопками Навыков, отдельного диалога
// для комбинированного теста в системе нет) переводит пилота в кому, и раз в
// полную неделю в ней восстанавливается 1d10. Выход — тот же ритуал. Кнопки
// листа только держат флаг и напоминают условие входа/выхода в чате.
async function onHibernationEnter(event) {
  event.preventDefault();
  if (this.actor.system.hibernation?.active) return;
  await this.actor.update({ "system.hibernation.active": true });
  // Не карточка теста, а уведомление (Вход в Гибернацию): ни броска, ни Порога —
  // переводить на общий сборщик нечего.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Гибернация — вход</div>
        <div class="roll-outcome"><span class="roll-success">Пилот погружён в Гибернацию.</span></div>
        <div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">
          Ритуал: часовой техноритуал, комбинированный тест Tech-Use−40 + Medicae−40 (2-8 ассистентов).
          Раз в полную неделю — «Тик недели» на панели.
        </div>
      </div>`
  }, rollMode));
}

async function onHibernationExit(event) {
  event.preventDefault();
  if (!this.actor.system.hibernation?.active) return;
  await this.actor.update({ "system.hibernation.active": false });
  // Не карточка теста, а уведомление (Выход из Гибернации): ни броска, ни Порога —
  // переводить на общий сборщик нечего.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Гибернация — выход</div>
        <div class="roll-outcome"><span class="roll-success">Пилот выведен из Гибернации.</span></div>
        <div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">
          Ритуал: тот же порядок, что и вход (часовой техноритуал, Tech-Use−40 + Medicae−40).
        </div>
      </div>`
  }, rollMode));
}

async function onHibernationWeekTick(event) {
  event.preventDefault();
  if (!this.actor.system.hibernation?.active) return;
  const roll = await new Roll("1d10").evaluate();
  const max = this.actor.system.sanity?.max ?? null;
  const cur = Number(this.actor.system.sanity?.value) || 0;
  const next = max != null ? Math.min(max, cur + roll.total) : cur + roll.total;
  await this.actor.update({ "system.sanity.value": next });

  await postTestCard(this.actor, {
    title: "Гибернация — полная неделя",
    rv: roll.total,
    outcome: `<span class="roll-success">+${roll.total} Здравомыслия (${cur} → ${next})</span>`
  }, { rolls: [roll] });
}

/**
 * Лечение Саркофага (стр. 57, wdbc-drn): 1 Рана каждые 10 минут игрового
 * времени. Таймера в системе нет (тот же принцип, что Электростимуляторы/
 * Ферум Инфернус выше) — кнопка просто лечит 1 Рану до effectiveMax
 * (module/rules/character.mjs), тикать нужно вручную по факту прошедшего
 * времени.
 */
async function onSarcophagusHealTick(event) {
  event.preventDefault();
  const w = this.actor.system.wounds ?? {};
  const max = Number(w.effectiveMax ?? w.max) || 0;
  const cur = Number(w.value) || 0;
  if (cur >= max) return ui.notifications.info("Саркофаг: Раны уже на максимуме.");
  const next = Math.min(max, cur + 1);
  await this.actor.update({ "system.wounds.value": next });

  // Не карточка теста, а уведомление (Тик лечения): ни броска, ни Порога —
  // переводить на общий сборщик нечего.
  const rollMode = game.settings.get("core", "rollMode");
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor: this.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Лечение Саркофага (10 мин)</div>
        <div class="roll-outcome"><span class="roll-success">+1 Рана (${cur} → ${next})</span></div>
      </div>`
  }, rollMode));
}

// ── Инициатива ──
// Бросок идёт в трекер, поэтому вне боя он невозможен: без комбатанта результат
// некуда положить. initiativeMod уже учтён формулой через @initiativeMod
// (см. CONFIG.Combat.initiative).
async function onInitiativeRoll() {
  if (!this.actor.inCombat) {
    ui.notifications.warn(`${this.actor.name} не участвует в бою — добавьте токен в трекер инициативы.`);
    return;
  }
  await this.actor.rollInitiative({ createCombatants: false, rerollInitiative: true });
}

// ── Броски характеристики и навыка ──
function onCharRoll(event, target) {
  const key = target.dataset.char;
  if (key === "pf") {                       // Фактор Прибыли — не характеристика
    const pf = Number(this.actor.system.aspirations?.profitFactor) || 0;
    return this._rollCharacteristic("Фактор Прибыли", "PF", pf, "pf", true);
  }
  if (key === "cor") {                      // Порча — чистый бросок значения, не тест Воли
    const cor = Number(this.actor.system.corruption?.value) || 0;
    return this._rollCharacteristic("Порча", "COR", cor, "cor", true);
  }
  const meta  = CHARACTERISTICS[key];
  const total = this.actor.system.characteristics[key]?.total ?? 0;
  return this._rollCharacteristic(charLabel(key, this.actor.system.alignment), meta.abbr, total, key);
}

/**
 * Клик по INS (Безумие) в табличке Характеристик — своего единого броска у
 * Безумия нет (Страх/Травма/Расстройство — разные тесты), поэтому меню, а не
 * прямой бросок. По просьбе пользователя добавлен ещё и «голый» бросок
 * значения Безумия — мало ли зачем ГМ захочет именно его.
 */
function onInsanityMenu(event) {
  event.preventDefault();
  const actor  = this.actor;
  const insVal = Number(actor.system.insanity?.value) || 0;
  const entries = [
    { cls: "wh-ctx-ins-fear",     label: "😱 Страх",               onClick: () => openFearDialog(actor) },
    { cls: "wh-ctx-ins-trauma",   label: "💥 Травма",              onClick: () => openTraumaDialog(actor) },
    { cls: "wh-ctx-ins-disorder", label: "🎲 Расстройство (d100)", onClick: () => rollDisorder(actor) },
    { sep: true },
    { cls: "wh-ctx-ins-raw",      label: "🧠 Безумие (напрямую)",  onClick: () => this._rollCharacteristic("Безумие", "INS", insVal, "ins", true) }
  ];
  openContextMenu(event, entries);
}

// Экспортирован: вкладка СОЦИУМ подключается частью и к Демону, и к
// Демону-Принцу (tab-social.hbs), а карта действий ApplicationV2 у каждого
// класса своя — обработчику нужно быть доступным для их собственных actions.
export function onSkillRoll(event, target) {
  if (target.dataset.group === "true") {
    const groupKey = target.dataset.groupkey;
    const idx      = parseInt(target.dataset.index);
    const entry    = this.actor.system.groupSkills?.[groupKey]?.[idx];
    const def      = GROUP_SKILLS_DEF[groupKey];
    if (!entry || !def) return;
    const spec = entry.specKey ? specDef(groupKey, entry.specKey) : null;
    if (blockedUntrained(def.cannotUntrained || spec?.cannotUntrained, entry.rank, `${def.label}: ${entry.specialty}`)) return;
    return this._rollSkill(`${def.label}: ${entry.specialty}`, entry.total ?? -20, entry.char || def.char,
      { group: groupKey, specialty: entry.specialty });
  }
  const key = target.dataset.skill;
  const def = SKILLS_DEF[key];
  const sk  = this.actor.system.skills?.[key];
  if (blockedUntrained(def?.cannotUntrained, sk?.rank, def?.label ?? key)) return;
  return this._rollSkill(def?.label ?? key, sk?.total ?? -20, def?.char ?? "ag", { skill: key });
}

// Сноска ² (книга, стр. 57): у некоторых Навыков/специализаций (Forbidden
// Lore, Psyniscience, Operate — Aeronautica/Voidship) тест вообще
// недоступен без изучения — не просто −20, как у обычного неизученного
// Навыка. rank по умолчанию "untrained", если поле ещё не выставлено.
function blockedUntrained(cannotUntrained, rank, label) {
  if (!cannotUntrained || (rank ?? "untrained") !== "untrained") return false;
  ui.notifications.warn(`${label}: нельзя использовать неизученным.`);
  return true;
}

// ── Расширенные тесты (стр. 25, wdbc-nysl): панель на вкладке ПОКАЗАТЕЛИ ──
// «Переоткрыть» — тот же путь, что клик по строке Навыка/Характеристики
// (onSkillRoll/onCharRoll выше), только с Видом теста, предзаполненным на
// «Расширенный» с сохранённым названием/целью (extendedPreset). Навык/
// Характеристику при этом берём из <select> строки, а не из dataset кнопки —
// пользователь мог поменять его прямо в панели перед нажатием.
export function onExtendedTestReroll(event, target) {
  const row = target.closest(".extended-test-row");
  const key = target.dataset.key;
  const testKey = row?.querySelector(".extended-test-target")?.value;
  const bank = this.actor.getFlag("warhammer-dbc", `extendedTests.${key}`);
  if (!bank || !testKey) return;
  const [refKind, refKey] = testKey.split(":");
  const extendedPreset = { label: bank.label ?? key, goal: bank.target ?? 0 };
  if (refKind === "skill") {
    const def = SKILLS_DEF[refKey];
    const sk  = this.actor.system.skills?.[refKey];
    if (blockedUntrained(def?.cannotUntrained, sk?.rank, def?.label ?? refKey)) return;
    return this._rollSkill(def?.label ?? refKey, sk?.total ?? -20, def?.char ?? "ag", { skill: refKey },
      { defaultKind: "extended", extendedPreset });
  }
  const meta  = CHARACTERISTICS[refKey];
  const total = this.actor.system.characteristics[refKey]?.total ?? 0;
  return this._rollCharacteristic(charLabel(refKey, this.actor.system.alignment), meta?.abbr ?? refKey, total, refKey,
    false, { defaultKind: "extended", extendedPreset });
}

/**
 * Ручная правка банка — свободное число, не +1/-1: книга (стр. 25) отдаёт
 * величину штрафа Критического Провала на откуп ГМу («от 5 до 15»), а не
 * фиксирует её, так что диапазон ввода не автоматизирован намеренно (см.
 * тот же комментарий у applyGain в module/rules/extended-test.mjs).
 */
export async function onExtendedTestAdjust(event, target) {
  const row   = target.closest(".extended-test-row");
  const key   = target.dataset.key;
  const input = row?.querySelector(".extended-test-delta");
  const delta = parseInt(input?.value) || 0;
  if (!delta || !key) return;
  const flagPath = `extendedTests.${key}`;
  const prev = this.actor.getFlag("warhammer-dbc", flagPath) || { accumulated: 0 };
  const { accumulated } = applyGain(prev.accumulated, delta, prev.target);
  await this.actor.setFlag("warhammer-dbc", flagPath, { ...prev, accumulated });
  if (input) input.value = "";
}

/** Убрать банк из панели — тот же unsetFlag, что уже был у «Сбросить» в диалоге. */
export function onExtendedTestDelete(event, target) {
  const key = target.dataset.key;
  if (!key) return;
  return this.actor.unsetFlag("warhammer-dbc", `extendedTests.${key}`);
}

// ── Снаряжение и пикеры ──
function onItemAdd() { return this._showAddItemDialog(); }
function onRigOpen()  { return openRigManager(this.actor); }
// Журнал опыта — read-only лента (wdbc-ng7q), доступна и без прав на правку листа.
function onXpLogOpen() { return openXpLog(this.actor); }
function onGearLib(event) { event.preventDefault(); return this._openGearPicker(); }
// «Достать снаряжение» — тест Реквизиции Inf (apps/requisition.mjs, стр. 165).
function onRequisition(event) { event.preventDefault(); return openRequisition(this.actor, this); }

// Добавление Черт/Талантов — через пикер с листа (группировка по типам, поиск,
// описание по стрелке). ПКМ — создать пустую (для своих/книжных), см. _onRender.
function onTraitAdd(event)  { event.preventDefault(); return this._openItemPicker("trait"); }
function onTalentAdd(event, target) {
  event.preventDefault();
  return this._openItemPicker("talent", { tier: Number(target?.dataset?.tier) || 0 });   // лупа у раздела — каталог его уровня
}

// ＋ Мутация/Дар — общий пул (см. tabs/mutations.mjs): выбор ЛЮБОЙ записи из
// Общих Мутаций ИЛИ Даров любого Бога, не только покровителя.
async function onMutgiftAdd(event) {
  event.preventDefault();
  if (event.shiftKey) {   // Shift — пустая мутация с нуля
    // «Не получает физических мутаций» (Серый Человек, wdbc-gzuf) — этот путь
    // всегда создаёт type:"mutation" в обход общего пикера, где иммунитет уже
    // фильтрует таблицу; закрыть его тем же флагом.
    if (hasRuleFlag(this.actor, "mutation.physicalImmune")) {
      return ui.notifications.warn(`${this.actor.name} не получает физических мутаций.`);
    }
    const item = await Item.create({ name: "Новая мутация", type: "mutation" }, { parent: this.actor });
    return item?.sheet?.render(true);
  }
  return openMutationPicker(this.actor);
}

// 🎲 Бросок по общему пулу (Общие Мутации ИЛИ Дар Бога — тип выбирается в
// диалоге). Бросок можно сдвинуть на ±Inf.b (если результат не от Провала).
function onMutgiftRoll(event) {
  event.preventDefault();
  return rollMutationOrGift(this.actor);
}

// Вкл./выкл. у Мутации/Дара с activatable:true (wdbc-egll, напр. Живое
// Оружие — полудействие+1 Бесчестия, до конца боя/сцены). Переиспользует
// тот же тумблер, что и включаемые системы брони (module/sheets/tabs/
// gear.mjs::toggleGearModActive) — реализация не завязана на тип предмета,
// только на общее поле system.active + isItemActive().
async function onMutgiftToggleActive(event, target) {
  event.preventDefault(); event.stopPropagation();
  await toggleGearModActive(this.actor.items.get(target.dataset.itemId));
}

// Ручной тумблер Таланта (Солипсизм: «проиграв социальное взаимодействие…
// Талант перестаёт работать, пока не победит…»): флаг manualOff на предмете,
// общий рубильник isItemActive (apps/effects.mjs) гасит его правила.
async function onTalentManualToggle(event, target) {
  event.preventDefault(); event.stopPropagation();
  const item = this.actor.items.get(target.dataset.itemId);
  if (!item) return;
  const off = !!item.flags?.["warhammer-dbc"]?.manualOff;
  // Щит Презрения: включить — ритуал за 1 Очко Бесчестия (combat/warp-guard.mjs).
  if (off && /(^|\/\s*)Shield of Contempt(\s*\/|$)/i.test(item.name)) {
    const { startContemptRitual } = await import("../combat/warp-guard.mjs");
    if (!(await startContemptRitual(this.actor))) return;
  }
  await item.setFlag("warhammer-dbc", "manualOff", !off);
}

// Досрочно выключить Талант, включённый «до конца боя или сцены»
// (apps/item-activation.mjs). Потраченное Очко не возвращается — как в книге.
async function onTalentDeactivate(event, target) {
  event.preventDefault(); event.stopPropagation();
  const item = this.actor.items.get(target.dataset.itemId);
  if (!item) return;
  const { deactivateItem } = await import("../apps/item-activation.mjs");
  await deactivateItem(item);
}

// ── Раса, Прошлое и легион ── (apps/races.mjs держит применение, лист даёт
// только разбор текстовых списков колбэком createTraits — его зовёт и Мастер
// создания персонажа)
//
function onYnnariApply()    { return applyYnnari(this.actor, { createTraits: (l, s) => this._createTraitsFromList(l, s) }); }
function onHarlequinApply() { return applyHarlequin(this.actor, { createTraits: (l, s) => this._createTraitsFromList(l, s) }); }

// ── Слоты Расы и Субрасы в шапке: пикер из библиотеки, открытие носителя,
//    снятие. onRaceApply/onSubraceApply — единственный путь ручного переезда
//    персонажей, созданных до этой работы: у них system.race/system.subrace
//    заполнены, а предмета-носителя ещё нет (см. брифа задачи 7, уточнение 1;
//    раунд правок 1, находка 2 — та же дыра была и у субрасы).
function onRacePick()    { return openRacePicker(this.actor, { subrace: false }); }
function onSubracePick() { return openRacePicker(this.actor, { subrace: true }); }
function onRaceOpen()    { return actorRaceItem(this.actor)?.sheet?.render(true); }
function onSubraceOpen() { return actorSubraceItem(this.actor)?.sheet?.render(true); }
function onRaceClear()   { return clearRace(this.actor); }
function onSubraceClear(){ return clearSubrace(this.actor); }
// Кроме Черт (их выдаёт Механика носителя расы) — и стартовые таланты по
// констанам расы: раньше их выдавала только кнопка Геносемени (geneApply,
// снята по просьбе пользователя) и Мастер создания; для уже существующих
// персонажей ручной путь остался только здесь.
async function onRaceApply() {
  const key = this.actor.system.race || "";
  await applyRace(this.actor, key);
  const def = raceDef(key);
  if (key && def?.talents?.length) await this._applyStartingTalents([def.talents].flat(), def?.label || key);
}
function onSubraceApply(){ return applySubrace(this.actor, this.actor.system.subrace || ""); }

export class WarhammerCharacterSheet
  extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "sheet", "actor", "character", "character-sheet", "wh-holo"],
    position: { width: 1000, height: 940 },
    window: {
      resizable: true
      // «Перезапустить мастера создания» и «В Орду» раньше жили здесь
      // (window.controls) и в блоке ПРЕОБРАЗОВАНИЕ на вкладке ЗАПИСИ
      // соответственно — переехали в кастомную кнопку-меню у шапки листа
      // (см. _attachFrameListeners ниже, иконка Механикум).
    },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      // Вкладки и свёртки доступны и тому, кто лист только смотрит.
      tab: onTab,
      combatCollapse: onCombatCollapse,
      gearCat: onGearCat,
      panelCollapse: onPanelCollapse,
      bodySubtab: onBodySubtab,
      ...SHARED_ACTIONS,
      ...SLATE_ACTIONS,
      gearModsToggle: onGearModsToggle,
      abilityDetail: onAbilityDetail,
      // Ниже — то, что в V1 стояло после общей проверки isEditable.
      portrait: whenEditable(onPortrait),
      trophyJudgement: whenEditable(onTrophyJudgement),
      trophyMarkPrey: whenEditable(onTrophyMarkPrey),
      resourcePoolGain: whenEditable(onResourcePoolGain),
      infamyMinus: whenEditable(onInfamyMinus),
      infamyPlus: whenEditable(onInfamyPlus),
      infamyRestore: whenEditable(onInfamyRestore),
      infamySpend: whenEditable(onInfamySpend),
      capabilitySpend: whenEditable(onCapabilitySpend),
      capabilityScriptRun: whenEditable(onCapabilityScriptRun),
      // «Перезапустить мастера создания» больше не data-action: кнопка-меню
      // Механикум (_attachFrameListeners) зовёт this.openCreationWizard()
      // напрямую, минуя карту действий.
      convertToHorde: whenEditable(onConvertToHorde),
      // «+» в блоке МИНЬОНЫ на вкладке СОЦИУМ — генератор слуги (стр. 111-113).
      minionCreate:   whenEditable(onMinionCreate),
      toggleAbility: whenEditable(onToggleAbility),
      pathsToggle: whenEditable(onPathsToggle),
      statAdd: whenEditable(onStatAdd),
      sanityTalentRecover: whenEditable(onSanityTalentRecover),
      dreadnoughtDailyTest: whenEditable(onDreadnoughtDailyTest),
      electrostimActivate: whenEditable(onElectrostimActivate),
      electrostimRollback: whenEditable(onElectrostimRollback),
      ferumInfernusTick: whenEditable(onFerumInfernusTick),
      hibernationEnter: whenEditable(onHibernationEnter),
      hibernationExit: whenEditable(onHibernationExit),
      hibernationWeekTick: whenEditable(onHibernationWeekTick),
      sarcophagusHealTick: whenEditable(onSarcophagusHealTick),
      initiativeRoll: whenEditable(onInitiativeRoll),
      charRoll: whenEditable(onCharRoll),
      insanityMenu: whenEditable(onInsanityMenu),
      skillRoll: whenEditable(onSkillRoll),
      extendedTestReroll: whenEditable(onExtendedTestReroll),
      extendedTestAdjust: whenEditable(onExtendedTestAdjust),
      extendedTestDelete: whenEditable(onExtendedTestDelete),
      itemAdd: whenEditable(onItemAdd),
      rigOpen: whenEditable(onRigOpen),
      xpLogOpen: onXpLogOpen,
      gearLib: whenEditable(onGearLib),
      requisition: whenEditable(onRequisition),
      traitAdd: whenEditable(onTraitAdd),
      talentAdd: whenEditable(onTalentAdd),
      mutgiftAdd: whenEditable(onMutgiftAdd),
      mutgiftRoll: whenEditable(onMutgiftRoll),
      mutgiftToggleActive: whenEditable(onMutgiftToggleActive),
      talentManualToggle: whenEditable(onTalentManualToggle),
      talentDeactivate: whenEditable(onTalentDeactivate),
      ynnariApply:    whenEditable(onYnnariApply),
      harlequinApply: whenEditable(onHarlequinApply),
      racePick:     whenEditable(onRacePick),
      raceOpen:     onRaceOpen,
      raceClear:    whenEditable(onRaceClear),
      raceApply:    whenEditable(onRaceApply),
      subracePick:  whenEditable(onSubracePick),
      subraceOpen:  onSubraceOpen,
      subraceClear: whenEditable(onSubraceClear),
      subraceApply: whenEditable(onSubraceApply)
    }
  };

  // Прокрутку вкладок и панелей между перерисовками держит сам
  // ApplicationV2 (scrollable) — этим и заменена ручная пара
  // _saveScrollPositions/_restoreScrollPositions. Селектор берёт ПЕРВОЕ
  // совпадение, поэтому списки Талантов и Черт названы по одному.
  static PARTS = {
    body: {
      template: "systems/warhammer-dbc/templates/actor/character-sheet.hbs",
      root: true,
      scrollable: [".sheet-body", ".b-rail", ".talents-scroll", ".traits-scroll"]
    }
  };

  // Высоту списка Навыков ставит JS; без неё на момент возврата прокрутки
  // список во всю длину, и браузер срезает scrollTop в 0 — список прыгал наверх.
  _syncPartState(partId, newElement, priorElement, state) {
    syncAdvanceColumnHeight(newElement);
    super._syncPartState(partId, newElement, priorElement, state);
  }

  static TABS = {
    primary: {
      initial: "stats",
      tabs: [
        { id: "stats",       label: "ПОКАЗАТЕЛИ" },
        { id: "combat",      label: "БОЙ" },
        { id: "activeEffects", label: "ЭФФЕКТЫ" },
        { id: "effects",     label: "ТЕЛО" },
        { id: "possession",  label: "ОДЕРЖИМОСТЬ" },
        { id: "haemonculus", label: "ГЕМУНКУЛ" },
        { id: "talents",     label: "ТАЛАНТЫ" },
        { id: "traits",      label: "ЧЕРТЫ" },
        { id: "social",      label: "СОЦИУМ" },
        { id: "psy",         label: "МИСТИКА" },
        { id: "tech",        label: "ТЕХ" },
        { id: "nav",         label: "НАВ" },
        { id: "gear",        label: "СНАРЯЖЕНИЕ" },
        { id: "craft",       label: "КРАФТ" },
        { id: "notes",       label: "ЗАПИСИ" }
      ]
    }
  };

  _savedScrollTops = {};
  _combatCollapse = { tech: false };
  // Свёрнутые категории вкладки снаряжения (ключ категории → свёрнута?).
  _gearCollapse = {};
  // Носители (оружие/броня), у которых свёрнут список установленных улучшений.
  _gearHostCollapse = new Set();
  // Свёрнутые блоки листа по data-collapse-key (wdbc-bk4f) — универсальный
  // механизм, см. onPanelCollapse выше.
  _panelCollapse = new Set();
  // Субвкладка ТЕЛА, открытая сейчас (wdbc-ycgk) — окно, не актор, см. onBodySubtab.
  _bodySubtab = "flesh";
  // Режим развития, раскрытые строки, поиск, свёрнутые школы (tabs/slate.mjs).
  _slate = newSlateState();
  _wizardPrompted = false;
  // Вкладка КРАФТ (wdbc-42a6) — модель проектов Крафта/Исследований живёт на
  // самом листе, не на акторе (см. заголовок module/sheets/tabs/craft.mjs).
  _craftModel = null;

  // Показать/скрыть под-строки установленных улучшений конкретного носителя
  // (оружия/брони) на вкладке снаряжения. Строки-описания при сворачивании
  // прячутся; при разворачивании остаются скрытыми (раскрываются кнопкой ▸).
  _applyGearHostCollapse(hid) {
    const el = this.element;
    if (!el) return;
    const collapsed = !!this._gearHostCollapse?.has(hid);
    el.querySelectorAll(`.gear-modsub-row[data-host-id="${hid}"]`)
      .forEach(n => { n.style.display = collapsed ? "none" : ""; });
    if (collapsed) el.querySelectorAll(`.ability-detail-row[data-host-id="${hid}"]`)
      .forEach(n => { n.style.display = "none"; });
    el.querySelectorAll(`.gear-mods-toggle[data-host-id="${hid}"]`)
      .forEach(n => n.classList.toggle("collapsed", collapsed));
  }

  // Переключение вкладки — чистый CSS-класс-тоггл (без повторного _onRender),
  // поэтому высоту панели Навыков (wdbc-10sy) надо досчитать именно тут: при
  // первом открытии листа вкладка Развитие обычно display:none и её высота
  // Характеристик мерилась нулём (activateAdvanceListeners в _onRender).
  changeTab(tab, group, options) {
    super.changeTab(tab, group, options);
    if (group === "primary" && tab === "advance") syncAdvanceColumnHeight(this.element);
  }

  // Foundry титулует окно как «<тип документа>: <имя>», где тип берётся из
  // ключа перевода TYPES.Actor.<type>. В мире на английском ключ остаётся
  // непереведённым и стоит в заголовке как есть. Тип и так виден по самому
  // листу — в заголовке нужно имя.
  get title() { return this.actor.name; }

  /**
   * Поля-модификаторы (Мод. к Итогу Характеристики, Модификатор Навыка,
   * модификатор Инициативы) рисуются пустыми, пока модификатора нет: ноль в
   * поле прилипал к набранному числу и вместо 12 выходило 120 (wdbc-mgh6).
   * Пустое числовое поле приходит сюда как null, а схема ждёт число —
   * возвращаем ноль явно, не полагаясь на откат Foundry к initial.
   * Метка полей — data-blank-zero, см. module/helpers/blank-zero.mjs.
   *
   * @override
   */
  _processFormData(event, form, formData) {
    const names = [...form.querySelectorAll("input[type=number][data-blank-zero]")]
      .map(el => el.name)
      .filter(Boolean);
    zeroBlankNumbers(formData.object, names);
    // Прибавки эффектов не уходят в базу (Эльданар/Эльдарское Тело копили
    // Судьбу и Реакции на каждую правку листа) — helpers/effect-overrides-submit.mjs.
    stripEffectOverrides(formData.object, this.actor);
    dropStaleCombatCounters(formData.object, event?.target?.name);
    return super._processFormData(event, form, formData);
  }

  // ── Контекст шаблона ──────────────────────────────────────────────────────

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.actor = this.actor;
    // this.constructor, а не свой класс: у Демона и Демон-Принца вкладки свои.
    context.tab   = this.tabGroups?.primary ?? this.constructor.TABS.primary.initial;
    // Поле «Фракция» в шапке — общее для всех листов (apps/actor-factions.mjs).
    Object.assign(context, actorFactionsContext(this.actor));

    // Контекст шаблона собирают два модуля: sheet-helpers.mjs — списки вкладок,
    // character-context.mjs — самого персонажа. Здесь остаётся только то, что
    // знает окно, а не актор.
    Object.assign(context, buildGetData(this.actor), characterContext(this.actor));

    // Вкладка СОЦИУМ: Навыки, Таланты, Особенности, Модификаторы, Назначения,
    // Фракции, Миньоны и Отношения. Назначения ищутся по миру — привязка живёт
    // у той стороны, к которой персонажа прицепили, а не у него самого.
    Object.assign(context, socialContext(this.actor, [...(game.actors ?? [])]));

    // Вкладка ЭФФЕКТЫ (wdbc-xrsh): сводка активных Foundry ActiveEffect —
    // баф/дебаф × характеристика/иной показатель. Только чтение уже
    // применённых change (module/apps/effects-summary.mjs), без пересчёта.
    Object.assign(context, activeEffectsTabContext(this.actor));

    // Блок «МИНЬОНЫ» там же: слоты купленных Талантов, счётчик по группам и
    // максимум, а при свободном Таланте — кнопка «+» в генератор.
    Object.assign(context, minionsPanelContext(this.actor, [...(game.actors ?? [])]));

    // Вкладка КРАФТ (wdbc-42a6): тот же движок, что у отдельного окна
    // «Мастерская» (module/apps/craft-workshop.mjs, оно тоже осталось — см.
    // его заголовок), но проекты свои у этого листа.
    Object.assign(context, await craftTabContext(this));

    // Блок «ВЕРХОМ» на вкладке БОЙ: скакун ищется по списку акторов мира —
    // ссылку на него хранит сам всадник (rules/mount.mjs).
    Object.assign(context, mountPanelContext(this.actor, [...(game.actors ?? [])]));

    // Блок «ПАТРОН» / «ПРОТЕЖЕ» на СОЦИУМ (субраса «Наследник», Трейт
    // Помазанник(X)): смертный хранит ссылку на Демона-Принца, сам Принц
    // строит свою сторону по оформленным дарам «Помазанник» (wdbc-yo6r).
    Object.assign(context, patronPanelContext(this.actor, [...(game.actors ?? [])]));

    // Блок «ЯЧЕЙКИ АГЕНТОВ» там же — ведомость Таланта Cover Up (флаг актора,
    // rules/cover-up.mjs); только у носителя Таланта.
    Object.assign(context, coverUpPanelContext(this.actor));

    // Блок «ЗДРАВОМЫСЛИЕ» там же: видим, только если какой-то Дредноут в мире
    // держит этого персонажа своим пилотом (rules/dreadnought.mjs, стр. 57-58).
    Object.assign(context, dreadnoughtPanelContext(this.actor, [...(game.actors ?? [])]));

    // ── ЗАПИСИ: prose-mirror с переключаемым режимом (как у Journal Entries) —
    // пока не открыт на правку, показывается обогащённый HTML (ссылки/секреты).
    context.notesEnriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      this.actor.system.notes, { relativeTo: this.actor, secrets: this.actor.isOwner });

    // ── ДАННЫЕ (Limited Vision): отдельное поле для ГМ — текст, который видит
    // владелец Ограниченного зрения. Заполняет и правит только ГМ; игроку
    // блок на Записях не показывается вовсе (см. limitedVisionData ниже).
    context.isGM = game.user.isGM;
    if (context.isGM) {
      context.limitedVisionDataEnriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        this.actor.system.limitedVisionData, { relativeTo: this.actor, secrets: true });
    }

    // ── Сворачивание секций: состояние окна, переживает перерисовку ─────────
    context.combatTechCollapsed   = !!this._combatCollapse?.tech;
    context.gearCollapse = this._gearCollapse || {};

    // ── Режим цены Продвижения (constants/patronage.mjs) — НЕ только для
    // Хаоситов: Лоялист/Ксенос тоже может получить personal-оверрайд «Смешанная»
    // или (реже) «Покровительство» от ГМа, поэтому считается безусловно для
    // любого Персонажа, до блока Очков Бесчестия ниже — тот читает
    // usesPatronStereotype, вычисленный здесь.
    if (this.actor.type === "character") {
      const mode = effectivePricingMode(this.actor);
      const patronChosen = this.actor.system.patronGod || "";
      context.advancePricingMode = mode;
      // "undivided" (Неделимый) не имеет записей в CHAR_STEREOTYPES — у него
      // стереотипов Покровительства не бывает, блок должен скрываться целиком.
      context.usesPatronStereotype = (mode === "patronage" || mode === "mixed") &&
        !!patronChosen && patronChosen !== "undivided";
      // Блок 8 Склонностей на «Развитии» не нужен, когда цена персонажа
      // считается строго по Покровительству — Смешанная всё ещё их читает.
      context.usesAptitudes = mode !== "patronage";
    }

    // ── Покровитель Хаоса: выбор Бога — либо ради Очков Бесчестия (Хаосит,
    // как раньше), либо ради цены Продвижения по Покровительству/Смешанной
    // системе, которую ГМ может включить и НЕ-Хаоситу через per-actor
    // оверрайд (см. advancePricingMode выше). Раньше весь этот блок жил
    // строго внутри `isHeretic`, и Лоялист/Ренегат с таким оверрайдом не мог
    // выбрать Бога вовсе — цена молча садилась на «Нейтрально» везде.
    const needsPatronPicker = context.isHeretic ||
      context.advancePricingMode === "patronage" || context.advancePricingMode === "mixed";
    if (needsPatronPicker) {
      // Отметка радиокнопки — по ХРАНИМОМУ полю, а не по _infamyKey: тот
      // подставляет Неделимого, когда Бог не выбран, и селектор показывал бы
      // выбранным то, чего в акторе нет (wdbc-osz).
      const patronChosen = this.actor.system.patronGod || "";
      context.chaosPatrons = CHAOS_PATRONS.map(p => ({ ...p, selected: p.key === patronChosen, tip: godAttentionTip(p.key) || p.label,
        favor: Number(foundry.utils.getProperty(this.actor, `system.patronFavor.${p.key}`)) || 0 }));
      // Селектор Бога в ЗАПИСЯХ — только там, где патрон не выбирается иначе.
      // У Демон-Принца патрон = «Патрон» в шапке (allegiance) → селектор скрыт.
      context.showPatronPicker = this._showPatronPicker;

      // Стереотип Покровительства (constants/patronage.mjs) — только у
      // Персонажа (поле есть только в его схеме) и только пока режим цены
      // реально его читает (Покровительство/Смешанная), и Бог уже выбран.
      if (this.actor.type === "character" && context.usesPatronStereotype) {
        const cur = this.actor.system.patronStereotype || "";
        context.patronStereotypes = charStereotypesFor(patronChosen)
          .map(s => ({ key: s.key, label: s.label, selected: s.key === cur }));
      }
    }

    // ── Очки Бесчестия (корбук 438): доступны только Хаоситам — отдельно от
    // выбора Бога выше, Инфейми не связано с ценой Продвижения.
    // Путь к счётчику и его максимум задают геттеры листа: у Демон-Принца это
    // не Судьба, а собственные ОБ, поэтому расчёт остаётся здесь.
    if (context.isHeretic && this._infamyEnabled) {
      const ip = Math.max(0, Number(foundry.utils.getProperty(this.actor, this._infamyPath)) || 0);
      context.infamy = infamyContext(this.actor, this._infamyKey,
        { ip, ipMax: this._infamyMax, showCounter: this._infamyShowCounter });
    }

    // Временное Бесчестие (wdbc-a23: Глас Божий/Стервятник и т.п.,
    // module/rules/temp-infamy.mjs) книжно НЕ привязано к Мировоззрению —
    // получатель Личной Команды может быть кем угодно, не только Хаоситом.
    // Полная полоса Бесчестия (infamy-strip.hbs) выше остаётся строго
    // Хаоситской (корбук 438 — это другая, обычная валюта), поэтому не-Хаосит
    // без context.infamy иначе не увидел бы временный запас вовсе: значок
    // всплывает в ячейке Судьбы шапки (header.hbs, fate-cell) вместо неё.
    if (!context.infamy) {
      const temp = tempInfamyInfo(this.actor);
      if (temp) context.tempInfamy = temp;
    }

    // Раскладка «Стойка» есть только у Персонажа и читает уже собранное, поэтому последней.
    if (this.actor.type === "character") Object.assign(context, slateContext(this.actor, context, this._slate));

    return context;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── ВСПОМОГАТЕЛЬНЫЕ МЕТОДЫ
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Штраф усталости для броска.
   * Освобождены: T, Inf, Cog
   */
  /**
   * Категория таланта для расчёта цены: раса может делать талант всегда
   * Дружественным (Total Recall у Астартес), иначе решает культура легиона.
   */
  _talentCat(name, folder = "") {
    return talentCategory(this.actor, name, folder);
  }

  /**
   * Снятый шлем силовой брони: +5 ко всем тестам на основе Товарищества.
   * Правило безусловное, поэтому применяется само, а не галочкой в диалоге.
   */
  _getHelmetlessBonus(charKey) {
    return helmetlessBonus(this.actor, charKey);
  }

  _getFatiguePenalty(charKey) {
    return fatiguePenalty(this.actor, charKey);
  }

  /** Марш/Бег/Форсированный марш (стр. 29): штраф на Восприятие, пока активен. */
  _getMarchPenalty(charKey) {
    return marchPenalty(this.actor, charKey);
  }

  /**
   * Определяет актора-цель для «Применить на другом».
   * Приоритет: нацеленные токены (target), иначе выделенные (controlled).
   * Токены самого применяющего исключаются. Требуется ровно одна цель.
   */
  _resolveOtherTargetActor() {
    const targets = [...(game.user.targets ?? [])];
    let candidates = targets.length ? targets : [...(canvas.tokens?.controlled ?? [])];
    candidates = candidates.filter(t => {
      const a = t.actor ?? t.document?.actor;
      return a && a.id !== this.actor.id;
    });

    if (candidates.length === 0) {
      ui.notifications.warn("🎯 Нацельтесь на токен цели (или выделите его), чтобы применить препарат на другом.");
      return null;
    }
    if (candidates.length > 1) {
      ui.notifications.warn("🎯 Выберите ровно одну цель (один нацеленный/выделенный токен).");
      return null;
    }
    const actor = candidates[0].actor ?? candidates[0].document?.actor;
    if (!actor) {
      ui.notifications.warn("Не удалось определить актора цели.");
      return null;
    }
    return actor;
  }

  // Модификаторы характеристик от препаратов теперь применяются централизованно
  // в WarhammerActor.prepareDerivedData() — они уже входят в char.total, поэтому
  // отдельно в бросках их прибавлять НЕ нужно (иначе двойной учёт).

  /**
   * Навешивает на корень листа классы темы: раса / мировоззрение / класс.
   * Используется CSS для акцентов и баннера (wh-align-*, wh-race-*, wh-class-*).
   */
  _applyThemeClasses() {
    const root = this.element;
    if (!root) return;
    // Обшивка «инфопланшет» (wdbc-m6as Персонаж, wdbc-ri8b Миньон,
    // wdbc-nzn7 Демон, wdbc-xzvt Принц Демона) — PARTS.body.root=true
    // отбрасывает классы, написанные прямо в шаблоне (см. комментарий в
    // шапке character-sheet.hbs/minion-sheet.hbs/daemon-sheet.hbs/
    // demon-prince-sheet.hbs), поэтому cog-frame навешивается здесь же, где
    // и wh-align-*/wh-race-*.
    root.classList.toggle("cog-frame", ["character", "minion", "daemon", "demonPrince"].includes(this.actor.type));
    // Раскладка «Стойка» (styles/sheets/actor-slate.css): только Персонаж, а
    // класс character-sheet общий у всех четырёх.
    root.classList.toggle("wh-slate", this.actor.type === "character");
    const sys = this.actor.system;
    const cls = sys.isTechpriest ? "techpriest" : (sys.isPsyker ? "psyker" : "adept");
    root.classList.remove(...[...root.classList].filter(c => /^wh-(align|race|class)-/.test(c)));
    root.classList.add(`wh-align-${sys.alignment || "loyalist"}`,
      `wh-race-${sys.race || "none"}`, `wh-class-${cls}`);
  }

  /** CSS-переменные, которые чинит патрон, — держим в одном месте, чтобы
   *  выставлять/снимать их симметрично. */
  static #CHAOS_PATRON_VARS = ["--gc", "--gc2", "--glow", "--dp-hue", "--dp-sat",
    "--dp-bright", "--patron-star", "--patron-sigil", "--patron-sigil-size"];

  /**
   * Навешивает на корень листа тему Бога-покровителя: класс chaos-heretic/
   * chaos-god-<key> и CSS-переменные --gc/--glow/сигил и т.п. Раньше эти
   * данные шли инлайн-стилем на корневой <div> шаблона, но ApplicationV2
   * с PARTS.body.root=true (см. _applyThemeClasses выше) отбрасывает
   * корневой элемент шаблона целиком — навешиваем сюда явно, тем же
   * источником (chaosPatronMeta по _infamyKey), что раньше шёл в шаблон.
   */
  _applyChaosPatronTheme() {
    // Только лист Персонажа: Демон и Принц Демона наследуют этот класс и тоже
    // ходят alignment="heretic" по умолчанию — без гейта их листы красились бы
    // в тему патрона поверх собственной (hue-rotate шапки и вкладок).
    if (this.actor.type !== "character") return;
    const root = this.element;
    if (!root) return;
    root.classList.remove(...[...root.classList].filter(c => /^chaos-(heretic|god-)/.test(c)));
    if (this.actor.system.alignment !== "heretic") {
      for (const v of WarhammerCharacterSheet.#CHAOS_PATRON_VARS) root.style.removeProperty(v);
      return;
    }
    const meta = chaosPatronMeta(this._infamyKey);
    root.classList.add("chaos-heretic", `chaos-god-${meta.key}`);
    root.style.setProperty("--gc", meta.color);
    root.style.setProperty("--gc2", meta.gc2);
    root.style.setProperty("--glow", meta.glow);
    root.style.setProperty("--dp-hue", meta.hue);
    root.style.setProperty("--dp-sat", meta.sat);
    root.style.setProperty("--dp-bright", meta.bright);
    root.style.setProperty("--patron-star", meta.star);
    root.style.setProperty("--patron-sigil", `url('/${meta.sigil}')`);
    root.style.setProperty("--patron-sigil-size", meta.sigilSize);
  }

  /**
   * Мастер создания персонажа (module/apps/character-wizard.mjs) — пять
   * этапов в одном окне. Зовётся из панели «Актёры» (apps/character-start.mjs
   * — для нового персонажа) и из пункта «Перезапустить мастера создания» в
   * window.controls этого листа (для уже существующего). Коллбеки Черт/
   * стартовых Талантов новому мастеру не нужны — он читает их с
   * `actor.sheet` сам (`_createTraitsFromList`/`_applyStartingTalents`,
   * методы ниже); тема листа обновляется сама через обычный ре-рендер
   * (`_applyThemeClasses()` в `activateListeners`, вызывается на каждом
   * рендере), явный вызов не нужен.
   */
  openCreationWizard() {
    return openCharacterWizard(this.actor);
  }

  /**
   * Переключатели в меню «Настройки листа» — те же поля, что раньше жили в
   * блоке СТАТУС на вкладке ЗАПИСИ (блок оттуда убран для типов, у которых
   * есть эта кнопка — дублировать было незачем). Каждый — ручной оверрайд
   * поверх автоопределения: Одержимость/Пси-Пробуждение/Техножрец открывают
   * свои вкладки и без подходящей Черты/Архетипа, «Ремёсла» нужны в первую
   * очередь НПС (у персонажей с игроком-владельцем крафт и так доступен),
   * «Фактор Прибыли» просто зеркалит system.isRogueTrader.
   *
   * @param {string[]} keys  какие из пяти показать и в каком порядке — состав
   *                         отличается по типу актора (см. _sheetSettingsEntries).
   */
  /**
   * «Не считать вес снаряжения» (wdbc-zy93) — флаг актора, а не поле схемы
   * (см. rules/encumbrance.mjs::ignoresWeight): для НПС-заглушек, которым
   * незачем считать перевес по каждому предмету. Во всех меню, где есть
   * снаряжение.
   */
  _ignoreWeightEntry() {
    const on = ignoresWeight(this.actor);
    return {
      cls: "wh-ctx-tog-noweight", label: "Не считать вес снаряжения", checkbox: true, checked: on,
      onClick: () => (on
        ? this.actor.unsetFlag("warhammer-dbc", IGNORE_WEIGHT_FLAG)
        : this.actor.setFlag("warhammer-dbc", IGNORE_WEIGHT_FLAG, true))
    };
  }

  /**
   * «Значимый персонаж» (Взор Богов, Талант Стойкости): ГМ отмечает, что этот актор —
   * не рядовой враг, а значимая фигура, у которой свой лимит 10 Ран за Раунд против
   * носителя Таланта (combat/eye-of-the-gods.mjs). Флаг актора, а не поле схемы:
   * нужен только ГМу и только этому правилу. Пункт видит только ГМ.
   */
  _notableEntries() {
    if (!game.user?.isGM) return [];
    const on = isNotableCharacter(this.actor);
    // Месть (Талант Берсерка, rules/berserker-talents.mjs): ГМ отмечает лидера/чемпиона и лорда — убийца-
    // носитель Таланта получает Очки Бесчестия, убив такого Ненавистного врага в рукопашной.
    const flagToggle = (cls, label, key) => {
      const checked = !!this.actor.getFlag?.("warhammer-dbc", key);
      return { cls, label, checkbox: true, checked,
        onClick: () => (checked ? this.actor.unsetFlag("warhammer-dbc", key) : this.actor.setFlag("warhammer-dbc", key, true)) };
    };
    return [{
      cls: "wh-ctx-tog-notable", label: "★ Значимый персонаж (Взор Богов)", checkbox: true, checked: on,
      onClick: () => (on
        ? this.actor.unsetFlag("warhammer-dbc", NOTABLE_FLAG)
        : this.actor.setFlag("warhammer-dbc", NOTABLE_FLAG, true))
    },
    flagToggle("wh-ctx-tog-leader", "⚔ Лидер или чемпион (Месть)", LEADER_OR_CHAMPION_FLAG),
    flagToggle("wh-ctx-tog-lord", "👑 Лорд сравнимого или выше могущества (Месть: 1d5)", LORD_MIGHT_FLAG)];
  }

  /**
   * War Chant/Боевая Песнь (Талант Лидерства, Sahara 3-ac78, 19.10.2026):
   * «распевает» — ручной переключатель (флаг актора), книжное «в начале
   * Хода» не превращено в авто-тик (см. заголовок rules/leadership-talents.mjs).
   * Пункт виден только носителю Таланта.
   */
  _warChantEntry() {
    if (!hasWarChant(this.actor)) return [];
    const on = warChantSinging(this.actor);
    return [{
      cls: "wh-ctx-tog-warchant", label: "🎵 Распевает (Боевая Песнь)", checkbox: true, checked: on,
      onClick: () => (on
        ? this.actor.unsetFlag("warhammer-dbc", WAR_CHANT_FLAG)
        : this.actor.setFlag("warhammer-dbc", WAR_CHANT_FLAG, true))
    }];
  }

  /**
   * War Chant/Боевая Песнь — «подпевать» (книга: доступно любому
   * подчинённому, получающему Присутствие от песни, не только носителю
   * Таланта). Пункт виден, пока у actor есть командующий с этим Талантом —
   * не только пока тот ПРЯМО СЕЙЧАС поёт, чтобы галочка не исчезала с листа
   * между Ходами; механический эффект (переброс Морали, +1 Успех Команде
   * против него, +3 Intimidate Лидеру) включается только когда командующий
   * реально поёт — warChantSingAlongActive в rules/leadership-talents.mjs.
   */
  _warChantSingAlongEntry() {
    const allActors = game.actors ?? [];
    if (!commandersOf(this.actor, allActors).some(hasWarChant)) return [];
    const on = !!(this.actor.getFlag?.("warhammer-dbc", WAR_CHANT_SING_ALONG_FLAG)
      ?? this.actor.flags?.["warhammer-dbc"]?.[WAR_CHANT_SING_ALONG_FLAG]);
    return [{
      cls: "wh-ctx-tog-warchant-singalong", label: "🎶 Подпевает Боевой Песне", checkbox: true, checked: on,
      onClick: () => (on
        ? this.actor.unsetFlag("warhammer-dbc", WAR_CHANT_SING_ALONG_FLAG)
        : this.actor.setFlag("warhammer-dbc", WAR_CHANT_SING_ALONG_FLAG, true))
    }];
  }

  _sheetToggleEntries(keys) {
    const sys = this.actor.system;
    const toggle = (key) => this.actor.update({ [`system.${key}`]: !sys[key] });
    const all = {
      possessed:      { cls: "wh-ctx-tog-possessed", label: "Одержимость" },
      isPsyker:       { cls: "wh-ctx-tog-psyker", label: "Пси-Пробуждение" },
      isTechpriest:   { cls: "wh-ctx-tog-techpriest", label: "Техножрец" },
      craftAvailable: { cls: "wh-ctx-tog-craft", label: "Доступен для ремёсел" },
      isRogueTrader:  { cls: "wh-ctx-tog-rogue", label: "Фактор Прибыли" }
    };
    return keys.map(key => ({
      ...all[key], checkbox: true, checked: !!sys[key], onClick: () => toggle(key)
    }));
  }

  /**
   * Мировоззрение (Лоялист/Ренегат/Хаосит) — переехало из <select> в шапке
   * (wdbc, 23.08.2026) в три взаимоисключающих пункта меню «Настройки листа»:
   * галочка отмечает текущее значение, клик по любому пункту ставит его.
   * Только для Персонажа — у Аэльдари (и ветвей) Мировоззрения нет вовсе,
   * как и раньше не было select'а в шапке.
   */
  _alignmentEntries() {
    const cur = this.actor.system.alignment || "loyalist";
    const set = (value) => this.actor.update({ "system.alignment": value });
    return [
      ["loyalist", "Лоялист"], ["renegade", "Ренегат"], ["heretic", "Хаосит"]
    ].map(([key, label]) => ({
      cls: `wh-ctx-align-${key}`, label,
      checkbox: true, checked: cur === key, onClick: () => set(key)
    }));
  }

  /** Мировоззрение как один каскадный пункт (вместо трёх плоских). */
  _alignmentSubmenu() {
    return { cls: "wh-ctx-align", label: "🎭 Мировоззрение", submenu: this._alignmentEntries() };
  }

  /**
   * Телосложение (Мужское/Женское/Другое) — каскадный пункт вместо кнопки,
   * открывавшей отдельный Dialog. Общий для Персонажа и Миньона (оба
   * показывают его в _sheetSettingsEntries).
   */
  _bodyTypeSubmenu() {
    if (this.actor.system.race === "astartes") return null;   // Астартес всегда мужчины
    const cur = this.actor.system.bodyType || "male";
    return {
      cls: "wh-ctx-bodytype", label: "🧍 Телосложение",
      submenu: Object.entries(BODY_TYPES).map(([key, label]) => ({
        cls: `wh-ctx-bodytype-${key}`, label,
        checkbox: true, checked: cur === key,
        onClick: () => this.actor.update({ "system.bodyType": key })
      }))
    };
  }

  /** Одержимость/Техножрец/Пси-Пробуждение — под одним каскадным пунктом
   * «Открыть доступ»: все три открывают вкладку листа вручную, минуя
   * автоопределение по Черте/Архетипу, и логически принадлежат вместе. */
  _accessSubmenu(keys) {
    const entries = this._sheetToggleEntries(keys);
    if (!entries.length) return null;
    return { cls: "wh-ctx-access", label: "🔓 Открыть доступ", submenu: entries };
  }

  /**
   * Своя система цены Продвижения для ЭТОГО персонажа (constants/patronage.mjs,
   * pricingModeOverride) — на случай, если ГМ разрешает конкретному игроку
   * систему, отличную от мировой настройки. Пустая строка (первый пункт) —
   * наследовать от мира. Мьютекс-пункты, тот же паттерн, что _alignmentEntries().
   */
  _advancePricingEntries() {
    const cur = this.actor.system.pricingModeOverride || "";
    const world = worldAdvancePricingMode();
    const set = (value) => this.actor.update({ "system.pricingModeOverride": value });
    return [
      ["", `Как у мира (${PRICING_MODES[world]})`],
      ...Object.entries(PRICING_MODES)
    ].map(([key, label]) => ({
      cls: `wh-ctx-pricing-${key || "world"}`, label,
      checkbox: true, checked: cur === key, onClick: () => set(key)
    }));
  }

  /** Система продвижения как один каскадный пункт (wdbc-unpb), тот же приём,
   * что _alignmentSubmenu() — вместо плоского списка мьютекс-пунктов в общем меню. */
  _advancePricingSubmenu() {
    return { cls: "wh-ctx-pricing", label: "📈 Система продвижения", submenu: this._advancePricingEntries() };
  }

  /** Создаёт Черты из списка {name,benefit,rating,hasRating,effects}, пропуская существующие по имени. */
  async _createTraitsFromList(list, source = "") {
    if (!Array.isArray(list) || !list.length) return 0;
    const existing = new Set(this.actor.items.filter(i => i.type === "trait").map(i => i.name));
    const toCreate = list.filter(t => t?.name && !existing.has(t.name)).map(t => ({
      name: t.name,
      type: "trait",
      system: {
        benefit:   t.benefit || "",
        source,
        hasRating: t.hasRating || false,
        rating:    t.rating || 0,
        effects: { charBonusStat:"", charBonusValue:0, armourAll:0, fearRating:0, sizeMod:0, ...(t.effects || {}) }
      }
    }));
    if (toCreate.length) await this.actor.createEmbeddedDocuments("Item", toCreate);
    return toCreate.length;
  }

  /**
   * Создаёт Таланты по списку имён. Полное описание/уровень/Бог подтягивается из
   * библиотеки талантов по совпадению английской части имени; скобочная часть
   * («Resistance (Cold, Heat)») идёт в Специализацию. Дубликаты — по имени+спец.
   */
  async _createTalentsFromList(list, source = "") {
    if (!Array.isArray(list) || !list.length) return 0;
    const keyOf    = (n, s) => `${n}|${s || ""}`;
    const existing = new Set(this.actor.items.filter(i => i.type === "talent")
      .map(i => keyOf(i.name, i.system?.specialization)));
    let lib = [];
    try {
      const pack = game.packs.get("warhammer-dbc.talents");
      if (pack) lib = await pack.getDocuments();
    } catch(e) { /* библиотека недоступна — создадим заглушки */ }
    const norm  = s => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const byEng = new Map();
    for (const d of lib) byEng.set(norm(d.name.split("/")[0]), d);
    const toCreate = [];
    const seen = new Set();
    // Таланты, которые у персонажа уже есть: за каждый вернётся его цена.
    const refunds = [];
    for (const raw of list) {
      if (!raw) continue;
      const m        = String(raw).match(/^([^(]+?)\s*(?:\(([^)]*)\))?\s*$/);
      const baseName = (m ? m[1] : raw).trim();
      const spec     = (m && m[2]) ? m[2].trim() : "";
      const hit      = byEng.get(norm(baseName)) || byEng.get(TALENT_ALIAS[norm(baseName)] || "\0");
      const fullName = hit ? hit.name : String(raw);
      const key      = keyOf(fullName, spec);
      // Повтор внутри одного списка — просто описка источника, за него ничего
      // не полагается. А вот Талант, который у персонажа уже есть от другого
      // источника, повторить нечем: вместо копии возвращается его цена
      // (rules/duplicate-grants.mjs).
      if (seen.has(key)) continue;
      if (existing.has(key)) {
        const same = this.actor.items.find(i => i.type === "talent" && keyOf(i.name, i.system?.specialization) === key);
        if (same) refunds.push(same);
        seen.add(key);
        continue;
      }
      seen.add(key);
      if (hit) {
        const sys = foundry.utils.deepClone(hit.system);
        if (spec) sys.specialization = spec;
        if (source) sys.notes = `Стартовый талант: ${source}`;
        toCreate.push({ name: fullName, type: "talent", img: hit.img, system: sys });
      } else {
        toCreate.push({ name: String(raw), type: "talent", system: {
          tier: 1, specialization: spec,
          benefit: source ? `Стартовый талант (${source}) — уточните выбор вручную.` : ""
        }});
      }
    }
    if (toCreate.length) await this.actor.createEmbeddedDocuments("Item", toCreate);

    // Возврат — после создания: цена Таланта считается по Склонностям
    // персонажа, а их мог поднять Талант, выданный этим же списком.
    for (const same of refunds) {
      await refundXP(this.actor, talentCost(this.actor, same),
        talentReason(same.name, same.system?.specialization));
    }

    return toCreate.length;
  }

  /**
   * Применяет стартовые таланты (список строк/строк-через-запятую). Записи-выборы
   * «X или Y» и «(любые N)» собираются в один диалог выбора; всё остальное
   * создаётся сразу. Возвращает число созданных талантов.
   */
  async _applyStartingTalents(rawList, source = "") {
    const entries = [];
    for (const r of (rawList || [])) for (const e of splitTopLevel(String(r))) entries.push(e);
    // Отсев «строительных» записей (не таланты): ассигнования опыта и счётчики
    // вида «1000 xp на Психосилы», «12 Талантов 1 уровня».
    const real = entries.filter(e => !/\d\s*(xp|хр)/i.test(e) && !/талант/i.test(e));
    if (!real.length) return 0;

    // Опции специализаций берём из библиотеки талантов.
    let lib = [];
    try { const p = game.packs.get("warhammer-dbc.talents"); if (p) lib = await p.getDocuments(); } catch(e) {}
    const norm   = s => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const byEng  = new Map(); for (const d of lib) byEng.set(norm(d.name.split("/")[0]), d);
    const find   = base => byEng.get(norm(base)) || byEng.get(TALENT_ALIAS[norm(base)] || "\0");
    // Перевод часто-английских специализаций (чувства, типы оружия, сопротивления…),
    // если компендиум ещё засеян по-английски.
    const optsOf = base => {
      const s = find(base)?.system?.specialization || "";
      if (!s || /люб|кажд|для каждого|организац/i.test(s)) return null;
      return s.split(",").map(x => ruSpec(x.trim())).filter(Boolean);
    };

    const fixed = [], choices = [];
    for (const e of real) {
      if (TALENT_CHOICE_SEP.test(e)) {
        choices.push({ type: "or", raw: e, options: e.split(TALENT_CHOICE_SEP).map(s => s.trim()).filter(Boolean) });
      } else {
        const m = e.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        if (m && /люб/i.test(m[2])) {
          const count = parseInt((m[2].match(/\d+/) || ["1"])[0], 10) || 1;
          choices.push({ type: "wild", raw: e, base: m[1].trim(), count, opts: optsOf(m[1].trim()) });
        } else fixed.push(e);
      }
    }

    // Локализатор: «English (спец.) — Русское» по данным компендиума талантов.
    const nameOf = raw => {
      const m = String(raw).match(/^(.*?)\s*(\([^)]*\))?\s*$/);
      const base = (m ? m[1] : raw).trim();
      const spec = m && m[2] ? " " + m[2] : "";
      const d = find(base);
      if (!d) return String(raw);
      const parts = String(d.name).split("/");
      const ru = parts.length > 1 ? parts[1].trim() : "";
      return ru ? `${base}${spec} — ${ru}` : `${base}${spec}`;
    };

    const chosen = await this._promptTalentChoices(choices, nameOf);
    return await this._createTalentsFromList([...fixed, ...chosen], source);
  }

  _openItemPicker(kind, options) {
    return openItemPicker(this.actor, kind, options);
  }

  /** Диалог выбора для «или»/«любые N». Резолвится массивом строк-имён талантов. */
  _promptTalentChoices(choices, nameOf = (s => String(s))) {
    if (!choices || !choices.length) return Promise.resolve([]);
    const rows = choices.map((c, i) => {
      if (c.type === "or") {
        const opts = c.options.map(o => `<option value="${esc(o)}">${esc(nameOf(o))}</option>`).join("");
        return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Выбор:</label><select class="wtc-sel" data-ci="${i}" data-cj="0">${opts}</select></div>`;
      }
      // wild
      let inputs = "";
      for (let j = 0; j < c.count; j++) {
        if (c.opts) {
          const opts = c.opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
          inputs += `<select class="wtc-sel wtc-mini" data-ci="${i}" data-cj="${j}">${opts}</select>`;
        } else {
          inputs += `<input type="text" class="wtc-inp" data-ci="${i}" data-cj="${j}" placeholder="специализация"/>`;
        }
      }
      return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">${nameOf(c.base)} <span class="wtc-x">×${c.count}</span></label><div class="wtc-inputs">${inputs}</div></div>`;
    }).join("");

    return foundry.applications.api.DialogV2.wait({
      window: { title: "Выбор стартовых талантов" },
      classes: ["warhammer-dbc", "wh-holo", "wh-talent-dialog"],
      position: { width: 480 },
      content: `<div class="wh-talent-choices"><p class="wtc-hint">Уточните таланты-выборы:</p>${rows}</div>`,
      buttons: [{
        action: "ok", label: "Применить", default: true,
        callback: (event, button) => {
          const result = [];
          for (const el of button.form.querySelectorAll("[data-ci]")) {
            const c = choices[Number(el.dataset.ci)];
            const v = String(el.value || "").trim();
            if (!v) continue;
            result.push(c.type === "wild" ? `${c.base} (${v})` : v);
          }
          return result;
        }
      }],
      // Закрыли окно, не выбрав, — считаем, что таланты-выборы пропущены.
      rejectClose: false
    }).then(res => res ?? []);
  }


  _openGearPicker() {
    return openGearPicker(this.actor);
  }

  /** Создаёт предмет-расстройство на акторе из записи библиотеки (без дублей по имени). */
  async _createDisorderItem(entry) {
    return createDisorderItem(this.actor, entry);
  }

  // ── Очки Бесчестия (корбук 438) — переопределяется листом Демон-Принца ────
  // Хаосит: текущее значение хранится в том же поле, что и Судьба
  // (system.fate.value — то же самое поле, реально видит его только полоса
  // «ОЧКИ БЕСЧЕСТИЯ», в шапке ячейка Судьбы скрыта {{#unless infamy}}), а
  // максимум — Inf.b (Влияние), а не system.fate.max: тот у обычного
  // Персонажа просто ручное число Судьбы (роллится при создании, для
  // Хаосита к делу отношения не имеет), максимум ОБ Демон-Принца точно так
  // же считается от Inf.b — расхождение с system.fate.max было багом, а не
  // альтернативной механикой. Тема/сигил — по выбранному Богу-покровителю
  // (system.patronGod).
  get _infamyEnabled() { return true; }
  get _showPatronPicker() { return true; }   // Демон-Принц переопределяет на false (патрон в шапке)
  get _infamyPath() { return "system.fate.value"; }
  // Inf.b со сдвигом субрасы и нулём у Рядового — тот же расчёт, что у
  // actorInfamyMax (apps/infamy-points.mjs), чтобы лист, HUD и восполнение
  // пула не расходились. Демон-Принц переопределяет геттер своим.
  get _infamyMax()  { return actorInfamyMaxForSheet(this.actor); }
  // Счётчик Очков Бесчестия переехал из шапки листа в саму полосу
  // «ОЧКИ БЕСЧЕСТИЯ» (infamy-strip.hbs, showCounter) — как у Демон-Принца.
  get _infamyShowCounter() { return true; }
  get _infamyKey()  { return this.actor.system.patronGod || "undivided"; }
  _infamyMeta()     { const p = chaosPatronMeta(this._infamyKey); return { gc: p.color, gc2: p.gc2, sigil: p.sigil }; }
  _ipChange(delta)  { return changeInfamy(this.actor, this._infamyPath, this._infamyMax, delta); }
  _ipRestore()      { return restoreInfamy(this.actor, this._infamyPath, this._infamyMax, this._infamyMeta()); }
  _ipSpend(key)     { return spendInfamy(this.actor, key, { godKey: this._infamyKey, ipFullPath: this._infamyPath, ipMax: this._infamyMax, meta: this._infamyMeta() }); }

  // ── Слушатели ─────────────────────────────────────────────────────────────
  //
  // Кнопки листа переехали в карту действий выше. Здесь осталось то, что
  // действием не выражается:
  //
  // 1. Вызовы `activate*Listeners` модулей вкладок. Те, что уже сняты с jQuery
  //    (wdbc-z0z), получают корень DOM; остальным по-прежнему нужна обёртка —
  //    её и делаем одну на весь метод.
  // 2. Изменение полей (`change`) и ПКМ: у ApplicationV2 действие — это клик.
  // 3. Состояние ОКНА, а не актора: тема листа, восстановление свёрток,
  //    зрачок Третьего Глаза, драг предметов с листа.

  /**
   * Пилюля состояния из карточки успешного Ритуала (module/apps/ritual-cast.mjs,
   * module/hooks.mjs dragstart) — перехватываем свой payload type:"wh-condition"
   * до штатных _onDropItem/_onDropActor: это не Item и не Actor, а просто ключ
   * CONDITIONS_DEF. Неизвестный ключ и не-JSON payload молча уходят к super —
   * штатному дропу Item/Actor/Folder.
   */
  async _onDrop(event) {
    let payload;
    try {
      payload = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch { payload = null; }

    if (payload?.type === "wh-condition") {
      event.preventDefault();
      return addCondition(this.actor, payload.key, { level: payload.level || null });
    }

    return super._onDrop(event);
  }

  /**
   * Раса и субраса на листе — не предмет в списке, а происхождение персонажа:
   * дроп уходит в применение, а обычное создание предмета не выполняется.
   * Бросить можно в любое место листа, слот лишь подсказывает куда целиться.
   */
  async _onDropItem(event, data) {
    const src = await Item.implementation.fromDropData(data);
    if (src?.type === "race" || src?.type === "subrace") {
      // Ключ — тем же правилом, что и кэш библиотеки (raceKeyOf): пустой
      // system.key нельзя молча читать как «снять расу» (Находка C1, wdbc-n1k) —
      // на этом пути пустой ключ означает ошибку данных, а не команду игрока.
      // «Снять» остаётся доступным только крестиком слота (raceClear/subraceClear).
      const key = raceKeyOf(src);
      if (!key) {
        ui.notifications?.error(
          `Не удалось определить ключ ${src.type === "race" ? "расы" : "субрасы"} у «${src.name}» — перетаскивание отменено.`);
        return;
      }
      return src.type === "race" ? applyRace(this.actor, key) : applySubrace(this.actor, key);
    }

    // Элитный архетип брошенный прямо на лист (в обход своего пикера, elite-
    // picker.mjs) обязан пройти ту же покупку, что и кнопка: иначе предмет
    // создаётся обычным дропом с paidCost по умолчанию 0 — множитель за уже
    // взятые архетипы не считается, требования не проверяются, опыт не
    // списывается и не попадает в блок «Опыт» (system.experience.spentElite
    // складывает paidCost по предметам, а у голого дропа он пуст).
    if (src?.type === "eliteArchetype") {
      return buyEliteArchetype(this.actor, src);
    }

    // Стадия Пакта — один раз (5-fedc): вторая копия удваивала бы Раны и Черты. ГМ с Shift — без проверки.
    if (src?.parent !== this.actor && !(game.user?.isGM && event?.shiftKey)) {
      const { duplicatePactStage } = await import("../rules/pact-stage-unique.mjs");
      if (duplicatePactStage(this.actor, src)) {
        ui.notifications?.warn(`«${src.name}» уже есть — Стадия Пакта берётся один раз. (ГМ: Shift при переносе — без проверки.)`);
        return;
      }
    }

    // «Миньон Хаоса» — Талант на двадцать разных слуг (стр. 111). Перетащенный
    // без пары «группа + сила» он оставался бы слотом «непонятно чей», поэтому
    // спрашиваем то же самое, что спрашивает покупка на вкладке «Развитие».
    if (isMinionTalent(src) && !minionSlotOf(src).group) {
      const pick = await promptMinionSlot(this.actor, src);
      if (!pick) return;                        // отменили — предмет не создаём
      const obj = applyMinionSlot(src.toObject(), pick);
      return this.actor.createEmbeddedDocuments("Item", [obj]);
    }

    // «Пушечное Мясо» — Талант на хозяине, штраф у выбранного слуги (стр. 113):
    // перетащенный без выбора он не знал бы, кому резать Лояльность.
    if (isCannonFodder(src) && !src.system?.targetMinion) {
      const pick = await promptCannonFodderMinion(this.actor, src);
      if (!pick) return;
      return this.actor.createEmbeddedDocuments("Item", [applyCannonFodderPick(src.toObject(), pick)]);
    }

    // Изучение психосил (книга стр. 293, core-5 п.9): бPR, Фокус, Колдовство/Тауматургия/
    // Демонология, Высшее Колдовство и божественные дисциплины — rules/psy-learn.mjs.
    // ГМ с зажатым Shift кладёт силу без проверок (стартовые силы, NPC); перенос
    // внутри своего листа — не изучение.
    if (src?.type === "psychicPower" && this.actor.type === "character" && src.parent !== this.actor
        && !(game.user?.isGM && event?.shiftKey)) {
      const { psyLearnVerdict } = await import("../rules/psy-learn.mjs");
      const { PSY_DISCIPLINES } = await import("../constants/disciplines.mjs");
      const discLabel = PSY_DISCIPLINES[src.system?.discipline]?.label || src.system?.discipline || "";
      const v = psyLearnVerdict(this.actor, src);
      if (v.block) {
        ui.notifications?.warn(`«${src.name}»: нельзя изучить — ${v.block}. (ГМ: Shift при переносе — без проверок.)`);
        return;
      }
      if (v.needMentor) {
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: `Изучение: ${src.name}` },
          content: `<p>Дисциплина «${esc(discLabel)}» не изучается Фокусом персонажа. По книге нужен наставник, владеющий этой силой, или литература.</p><p>Есть наставник или литература? (решает ГМ)</p>`,
          rejectClose: false
        });
        if (!ok) return;
      }
      const created = await super._onDropItem(event, data);
      if (v.corruption) {
        const cor = Number(this.actor.system.corruption?.value) || 0;
        await this.actor.update({ "system.corruption.value": Math.min(100, cor + v.corruption) });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<div class="wh-roll-result"><div class="roll-header">${esc(src.name)} — ${esc(this.actor.name)}</div><div class="roll-threshold">Изучено Колдовство: не-Хаосит — +${v.corruption} Порчи (${cor} → ${Math.min(100, cor + v.corruption)}).</div></div>` });
      }
      return created;
    }

    // Изучение Техночуда (core-7 п.5): требования профиля книги — rules/tech-learn.mjs.
    // Не выполнены — решает ГМ; Shift у ГМа — без проверок; перенос внутри листа — не изучение.
    if (src?.type === "techPower" && this.actor.type === "character" && src.parent !== this.actor
        && !(game.user?.isGM && event?.shiftKey)) {
      const { techLearnVerdict } = await import("../rules/tech-learn.mjs");
      const v = techLearnVerdict(this.actor, src);
      if (!v.ok) {
        const ok = await foundry.applications.api.DialogV2.confirm({
          window: { title: `Изучение: ${src.name}` },
          content: `<p>Требования Техночуда не выполнены:</p><ul>${v.failed.map(f => `<li>${esc(f)}</li>`).join("")}</ul><p>Изучить всё равно? (решает ГМ)</p>`,
          rejectClose: false
        });
        if (!ok) return;
      }
    }

    return super._onDropItem(event, data);
  }

  /**
   * Кнопка-меню «Настройки листа» в шапке — рядом со штатным «Toggle Controls»
   * (this.window.close.insertAdjacentElement("beforebegin", …) ставит её
   * между ним и крестиком закрытия). У всех типов, что проходят через этот
   * класс (Персонаж, Демон, Принц Демона, Миньон) — но состав пунктов у
   * каждого свой (_sheetSettingsEntries), и если для типа пунктов нет вовсе,
   * кнопка не рисуется — незачем открывать пустое меню. У Формирования,
   * Отряда, Корабля, Техники и Звёздной системы этот класс не используется
   * вовсе (свои классы листов) — там пунктов и не просили.
   *
   * Once, не на каждый рендер: вызывается ядром только при isFirstRender
   * (см. ApplicationV2._render), как и родная привязка ContextMenu к
   * «Toggle Controls» в том же месте.
   */
  _attachFrameListeners() {
    super._attachFrameListeners();
    if (!this.hasFrame) return;
    if (this.actor.type === "character") this._mountPlate();
    if (!this._sheetSettingsEntries().length) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "header-control icon wh-mechanicus-control";
    btn.dataset.tooltip = "Настройки листа";
    btn.setAttribute("aria-label", "Настройки листа");
    btn.innerHTML = `<img src="systems/warhammer-dbc/assets/ui-icons/adeptus-mechanicus.webp" alt=""/>`;
    this.window.close.insertAdjacentElement("beforebegin", btn);
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.isEditable) return;
      const entries = this._sheetSettingsEntries();
      if (entries.length) openContextMenu(event, entries);
    });
  }

  /**
   * Шильдик и три светодиода корпуса стоят в заголовке окна: отдельная строка
   * под ними съедала высоту листа. Имя персонажа читается в стойке, поэтому
   * заголовок с ним виден только у свёрнутого окна (styles/sheets/actor-slate.css).
   */
  _mountPlate() {
    const header = this.window?.header;
    if (!header) return;
    header.insertAdjacentHTML("afterbegin", `<span class="cog-plate">Инфопланшет модели XIL</span>
      <span class="cog-leds"><i class="cog-led cog-led-green on"></i><i class="cog-led cog-led-amber"></i><i class="cog-led cog-led-red"></i></span>`);
  }

  /** Жёлтый — тяжёлые Раны, красный — при смерти. */
  _syncLeds() {
    const { tier } = this.actor.system.wounds ?? {}, header = this.window?.header;
    header?.querySelector(".cog-led-amber")?.classList.toggle("on", tier === "heavy");
    header?.querySelector(".cog-led-red")?.classList.toggle("on", tier === "dying");
  }

  /**
   * Состав меню «Настройки листа» по типу актора (таблица от пользователя).
   * Мировоззрение, Телосложение и «Одержимость/Пси-Пробуждение/Техножрец» —
   * каскадные подпункты (submenu, раскрываются кликом по себе — работает и
   * без мыши на тач-экране, wdbc-0cgo — см. _alignmentSubmenu/
   * _bodyTypeSubmenu/_accessSubmenu), а не плоский список, как раньше:
   *  - Персонаж — Мастер, Телосложение▸, [разделитель], Мировоззрение▸ (кроме
   *    Аэльдари), [разделитель], Система продвижения, [разделитель], Открыть
   *    доступ▸ (Одержимость/Пси-Пробуждение/Техножрец), Доступен для ремёсел,
   *    Фактор Прибыли (кроме Аэльдари), Не считать вес, В Орду, В Миньона.
   *  - Демон — Пси-Пробуждение, Доступен для ремёсел, Не считать вес, В Орду,
   *    В Миньона. Нет ни Мастера, ни поля system.bodyType, ни подменю
   *    «Открыть доступ».
   *  - Принц Демона — Фактор Прибыли, Пси-Пробуждение, Доступен для ремёсел,
   *    Не считать вес, В Миньона. Без «В Орду»: своя кнопка уже есть на
   *    вкладке ЗАПИСИ, дублировать не просили.
   *  - Миньон — Открыть доступ▸ (Пси-Пробуждение/Одержимость/Техножрец), В
   *    Орду, Телосложение▸, Доступен для ремёсел, Не считать вес. Без Мастера
   *    и Фактора Прибыли.
   * «Не считать вес» — wdbc-zy93, «В Миньона» — wdbc-v99a.
   * Пустой массив ⇒ кнопка в шапке вообще не рисуется (см. _attachFrameListeners) —
   * у Формирования/Отряда/Корабля/Техники/Звёздной системы этот класс не
   * используется (свои классы листов), там пунктов и не просили.
   */
  _sheetSettingsEntries() {
    const type = this.actor.type;
    const wizard = {
      cls: "wh-ctx-charwizard", label: "🧙 Перезапустить мастера создания",
      onClick: () => this.openCreationWizard()
    };
    const horde = {
      cls: "wh-ctx-tohorde", label: "☠ Превратить в Орду",
      onClick: () => convertActorToHorde(this.actor)
    };
    // wdbc-v99a: дубль актора Миньоном (apps/minion-convert.mjs).
    const minion = {
      cls: "wh-ctx-tominion", label: "⛓ Превратить в Миньона",
      onClick: () => convertActorToMinion(this.actor)
    };

    if (type === "character") {
      // Техножрец/Фактор Прибыли — имперские понятия; у Аэльдари (и ветвей)
      // их не показывали и в старом блоке СТАТУС (там же — Мировоззрение).
      const aeldari = isAeldariRace(this.actor.system.race);
      const accessKeys = ["possessed", "isPsyker", ...(aeldari ? [] : ["isTechpriest"])];
      return [
        wizard, this._bodyTypeSubmenu(), { sep: true },
        ...(aeldari ? [] : [this._alignmentSubmenu(), { sep: true }]),
        this._advancePricingSubmenu(), { sep: true },
        this._accessSubmenu(accessKeys),
        ...this._sheetToggleEntries(["craftAvailable", ...(aeldari ? [] : ["isRogueTrader"])]),
        this._ignoreWeightEntry(), ...this._notableEntries(), ...this._warChantEntry(),
        ...this._warChantSingAlongEntry(),
        horde, minion
      ].filter(Boolean);
    }
    if (type === "daemon") {
      return [...this._sheetToggleEntries(["isPsyker", "craftAvailable"]), this._ignoreWeightEntry(), ...this._notableEntries(), horde, minion];
    }
    if (type === "demonPrince") {
      return [...this._sheetToggleEntries(["isRogueTrader", "isPsyker", "craftAvailable"]), this._ignoreWeightEntry(), ...this._notableEntries(), minion];
    }
    if (type === "minion") {
      return [
        this._accessSubmenu(["isPsyker", "possessed", "isTechpriest"]),
        horde, this._bodyTypeSubmenu(),
        ...this._sheetToggleEntries(["craftAvailable"]),
        this._ignoreWeightEntry(), ...this._notableEntries()
      ].filter(Boolean);
    }
    return [];
  }

  _toggleDisabled(disabled) {
    super._toggleDisabled?.(disabled);
    enableViewControls(this.element);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    if (!el) return;

    // Модулям вкладок, ещё не снятым с jQuery (wdbc-z0z), нужна обёртка; тем,
    // что уже сняты, — корень DOM. Одна обёртка на весь метод, а не на модуль.
    const html = globalThis.$(el);
    const root = el;

    /** Слушатель на все узлы по селектору — замена jQuery-обхода из V1. */
    const on = (sel, ev, fn) => el.querySelectorAll(sel).forEach(n => n.addEventListener(ev, fn));
    // Поле «Фракция» в шапке — общее для всех листов.
    activateFactionFieldListeners(el, this.actor);

    // ── Элитный архетип в шапке ───────────────────────────────────────────
    activateEliteListeners(html, this.actor);

    // ── Происхождение (Родные миры) ───────────────────────────────────────
    // Смена мира снимает всё, что дал прежний, и выдаёт новое (с диалогом
    // выбора, если мир его требует). Сам <select> не привязан к system.*.
    on(".hw-select", "change", ev => applyHomeworld(this.actor, ev.currentTarget.value));
    on(".arch-select", "change", ev => applyArchetype(this.actor, ev.currentTarget.value));
    on(".dv-select", "change", ev => applyDivination(this.actor, ev.currentTarget.value));

    // ── Вкладка ГЕМУНКУЛ ──────────────────────────────────────────────────
    activateHaemonculusListeners(html, this.actor);

    // ── Визуальная темизация листа по расе / мировоззрению / классу ─────────
    this._applyThemeClasses();
    this._applyChaosPatronTheme();

    // ── Третий Глаз навигатора: зрачок следит за курсором ──────────────────
    const eyeMove = el.querySelector(".nav-eye-move");
    const eyeSvg  = el.querySelector(".nav-eye");
    if (eyeMove && eyeSvg) {
      const MAX = 11; // user-units (svg)
      el.addEventListener("mousemove", ev => {
        const r = eyeSvg.getBoundingClientRect();
        if (!r.width) return;
        let dx = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
        let dy = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        eyeMove.style.transform = `translate(${(dx * MAX).toFixed(2)}px, ${(dy * MAX).toFixed(2)}px)`;
      });
    }

    // ── Восстановление свёрток после ре-рендера ────────────────────────────
    for (const hid of this._gearHostCollapse) this._applyGearHostCollapse(hid);
    for (const key of this._panelCollapse) {
      el.querySelector(`[data-collapse-key="${CSS.escape(key)}"]`)?.classList.add("collapsed");
    }
    // Субвкладка ТЕЛА (wdbc-ycgk) — синхронизируем DOM с this._bodySubtab на
    // каждый ре-рендер: toggle, а не только add, потому что шаблон всегда
    // рисует «Плоть» активной по умолчанию (для первого открытия).
    el.querySelectorAll(".bc-subtab").forEach(t => t.classList?.toggle("active", t.dataset.subtab === this._bodySubtab));
    el.querySelectorAll(".bc-subpanel").forEach(p => p.classList?.toggle("active", p.dataset.subpanel === this._bodySubtab));
    if (this._pathsOpen === false) {
      el.querySelectorAll(".paths-collapse").forEach(n => n.classList.add("collapsed"));
      el.querySelectorAll(".paths-toggle-btn").forEach(n => { n.textContent = "▸ Пути"; });
    }

    // ── Режим развития, раскрытые строки, поиск, школы, светодиоды корпуса ──
    applySlateState(this);
    this._syncLeds();

    // ── Драг предметов из листа (напр. оружие → «Осквернение» в Завесе) ─────
    el.querySelectorAll(".item-row[data-item-id]").forEach(n => {
      const item = this.actor.items.get(n.dataset.itemId);
      if (!item) return;
      n.setAttribute("draggable", "true");
      n.addEventListener("dragstart", ev => {
        ev.stopPropagation();
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid }));
        ev.dataTransfer.effectAllowed = "copy";
      });
    });

    // ── Подсветка слотов Расы/Субрасы при перетаскивании ────────────────────
    for (const slot of el.querySelectorAll(".wh-slot")) {
      slot.addEventListener("dragenter", () => slot.classList.add("drop-hint"));
      slot.addEventListener("dragleave", () => slot.classList.remove("drop-hint"));
      slot.addEventListener("drop",      () => slot.classList.remove("drop-hint"));
    }

    if (!this.isEditable) return;

    // Длительность теперь бросается автоматически при применении препарата.

    // ── Страх / Безумие / Порча и Болезни ──────────────────────────────────
    activateDisorderListeners(html, this.actor, {
      rollCharacteristic: (label, abbr, threshold, charKey) =>
        this._rollCharacteristic(label, abbr, threshold, charKey)
    });
    activateDiseaseListeners(html, this.actor);

    // ── Вкладка РАЗВИТИЕ ──────────────────────────────────────────────────
    // Выбор специализации остаётся тут: пикер — часть листа, а не вкладки.
    activateAdvanceListeners(html, this.actor, {
      addGroupSkill: groupKey => this._addGroupSkill(groupKey),
      pickTalent: () => this._openItemPicker("talent")
    });

    // ПКМ на «＋» Черты/Таланта — создать пустую (для своих/книжных).
    on(".trait-add-btn", "contextmenu", async ev => {
      ev.preventDefault();
      const item = await Item.create({ name: "Новая черта", type: "trait" }, { parent: this.actor });
      item?.sheet?.render(true);
    });
    on(".talent-add-btn", "contextmenu", async ev => {
      ev.preventDefault();
      const item = await Item.create({ name: "Новый талант", type: "talent" }, { parent: this.actor });
      item?.sheet?.render(true);
    });

    // ── Стремления и Пути Аэльдари ─────────────────────────────────────────
    activateAspirationListeners(html, this.actor);
    activatePathListeners(html, this.actor);

    // ── Миньоны (стр. 111-113) ─────────────────────────────────────────────
    // Карточки слуг в блоке «МИНЬОНЫ» на вкладке СОЦИУМ: клик открывает лист;
    // зона дропа назначает перетащенного актора слугой без слота (wdbc-1rno).
    activateMinionPanelListeners(html, this.actor);

    // ── СОЦИУМ: Отношения (правка и дроп), переходы на предметы и акторов ──
    activateSocialListeners(html, this.actor, {
      editable: this.isEditable,
      resolveOtherTargetActor: () => this._resolveOtherTargetActor()
    });

    activatePsychicListeners(html, this.actor, {
      rollSkill: (label, target, charKey, opts) => this._rollSkill(label, target, charKey, opts),
      resolveSoulBurn: _resolveSoulBurn
    });

    activateTechListeners(html, this.actor, {
      rollSkill: (label, target, charKey, opts) => this._rollSkill(label, target, charKey, opts)
    });

    // ── Ритуалы (стр. 393-425): добавление предмета + «Провести ритуал» ────
    activateRitualListeners(html, this.actor);

    // ── Варп-маршруты (wdbc-r0w9): Знание Проводника у себя на листе ───────
    activateWarpRoutesListeners(html, this.actor);

    activateGearListeners(root, this.actor);

    // ── Вкладка КРАФТ (wdbc-42a6) ───────────────────────────────────────────
    activateCraftListeners(root, this);

    // ── Вкладка БОЙ ───────────────────────────────────────────────────────
    activateCombatListeners(root, this.actor);

    // ── Блок «ВЕРХОМ» там же (стр. 477-478) ───────────────────────────────
    activateMountPanelListeners(root, this.actor, { editable: this.isEditable });

    // ── Блок «ПАТРОН» / «ПРОТЕЖЕ» на СОЦИУМ (wdbc-yo6r) ────────────────────
    activatePatronPanelListeners(root, this.actor, { editable: this.isEditable });

    // ── Блок «ЯЧЕЙКИ АГЕНТОВ» (Cover Up) на СОЦИУМ ─────────────────────────
    activateCoverUpPanelListeners(root, this.actor, { editable: this.isEditable });

    // ── Контекстное меню предметов ────────────────────────────────────────
    activateItemContextMenu(html, this.actor);

    // ── Препараты ─────────────────────────────────────────────────────────────
    activateDrugListeners(html, this.actor, {
      resolveOtherTargetActor: () => this._resolveOtherTargetActor()
    });
    // ── Состояния и Усталость ─────────────────────────────────────────────
    activateConditionsListeners(root, this.actor);

    // ── Привязка Склонностей объекта (wdbc-1pvq) ──────────────────────────
    // Щелчок по значку Д/Н/В у Характеристики или Навыка на вкладке
    // ПРОДВИЖЕНИЕ. Значок стоит там же, где видно последствие — цену, поэтому
    // отдельной колонки под смену привязки не заводится.
    root.querySelectorAll("[data-apt-scope]").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const el = ev.currentTarget;                       // до await, см. wdbc-odgs
        const scope = el.dataset.aptScope;
        const key   = el.dataset.aptKey;
        // Специализация Группового Навыка (wdbc-fzbu): привязка пишется В
        // ЗАПИСЬ, а не по ключу Группы, — иначе правка одной специализации
        // накрыла бы все остальные, притом что у специализации привязка своя
        // («Навигация (Варп) — это Воля, а не Интеллект группы»).
        if (scope === "groupEntry") {
          const index = parseInt(el.dataset.aptIndex);
          const data  = (this.actor.system?.groupSkills?.[key] ?? [])[index];
          if (!data) return;
          const def   = GROUP_SKILLS_DEF[key];
          // Книжная привязка специализации считается от ЕЁ Характеристики,
          // если она своя (Ремесло), иначе от Характеристики группы.
          const book  = [data.char || def?.char, def?.apt2].filter(Boolean);
          const title = `${def?.label || key}: ${data.specialty || "(без названия)"}`;
          await showAptitudeBindingDialog(this.actor, "skill", key, title, book,
            { group: key, index, data });
          return;
        }
        // Запасной вариант — сам ключ, а НЕ атрибут title: там лежит целая
        // подсказка («Склонности: … — нажмите, чтобы поменять привязку»), и в
        // заголовок окна она попадала бы мусором. Срабатывает только на
        // незнакомом ключе, то есть практически никогда.
        const book  = scope === "char"
          ? (CHAR_APTITUDES[key] || [])
          : bookSkillPair(key);
        await showAptitudeBindingDialog(this.actor, scope, key, labelOfObject(scope, key) || key, book);
      });
    });

    // ── Временный модификатор характеристики (wdbc-5qvo) ──────────────────
    // Кнопка и крестики живут на вкладке ЭФФЕКТЫ: там же, где видно всё
    // остальное, что сейчас правит показатели, — чтобы разовый штраф не
    // оказался единственным, чей источник и срок нигде не написаны.
    root.querySelectorAll(".fx-temp-add-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        await showTempModifierDialog(this.actor);
      });
    });
    root.querySelectorAll(".fx-temp-remove-btn").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.preventDefault();
        ev.stopPropagation();
        await removeTempModifier(this.actor, ev.currentTarget.dataset.effectId);
      });
    });

    // ── Вкладка ТЕЛО ──────────────────────────────────────────────────────
    activateBodyListeners(root, this.actor);

    // ── Вкладка ОДЕРЖИМОСТЬ ───────────────────────────────────────────────
    activatePossessionListeners(html, this.actor);
  }

  // ── Диалог атаки ─────────────────────────────────────────────────────────

  // Сам диалог живёт в attack-dialog.mjs. Точка входа остаётся здесь: её зовут
  // кнопки листа и HUD (module/apps/hud.mjs) — через actor.sheet.
  // Второй обёртки (безоружная атака) тут нет намеренно: после переезда кнопки
  // «в упор» в профиль оружия её никто не звал, а сама
  // showAttackDialogNoWeapon жива и вызывается напрямую из
  // apps/cancerous-healing.mjs.
  _showAttackDialog(item, techniqueOpts = {}) {
    return showAttackDialog(this.actor, item, techniqueOpts);
  }

  // ── Добавление предмета ───────────────────────────────────────────────────

  _showAddItemDialog() {
    // Только снаряжение — без талантов/черт/психосил/расстройств и пр.
    const options = GEAR_ITEM_TYPES
      .map(type => `<option value="${type}">${ITEM_TYPES[type]}</option>`).join("");
    return foundry.applications.api.DialogV2.wait({
      window: { title: "Добавить предмет" },
      classes: ["wh-add-item-dialog", "warhammer-dbc", "wh-holo"],
      position: { width: 320 },
      content: `<div style="padding:8px;">
        <select id="new-item-type" class="wh-add-item-select" style="width:100%;padding:5px 6px;
          background:#0c2418;color:#d8ffe8;border:1px solid #2f9e6a;
          font-family:inherit;font-size:1em;">${options}</select>
      </div>`,
      buttons: [
        {
          action: "create", icon: "fas fa-plus", label: "Создать", default: true,
          callback: async (event, button) => {
            const type  = button.form.querySelector("#new-item-type").value;
            const label = ITEM_TYPES[type] || "Новый предмет";
            await Item.create({ name: `New ${label}`, type }, { parent: this.actor });
          }
        },
        { action: "cancel", label: "Отмена" }
      ],
      rejectClose: false
    });
  }

  // ── Диалоги броска ────────────────────────────────────────────────────────

  async _addGroupSkill(groupKey) {
    const def = GROUP_SKILLS_DEF[groupKey];
    if (!def) return;
    const picked = await this._showSpecPicker(groupKey, def);
    if (!picked?.specialty) return;

    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
    const entry = { specialty: picked.specialty, rank: "untrained", cost: 0, total: -20 };
    // Ключ каталога — на него ссылаются механики; своя специализация без ключа.
    if (picked.specKey) entry.specKey = picked.specKey;
    // Своя Характеристика специализации (Operate(Voidship) — Интеллект).
    const sd = picked.specKey ? specDef(groupKey, picked.specKey) : null;
    if (sd?.char) entry.char = sd.char;
    entries.push(entry);
    this.actor.update({ [`system.groupSkills.${groupKey}`]: entries });
  }

  /**
   * Выбор специализации Группы Навыков: список из книги (стр. 58-61) плюс
   * своя. У специализаций с подстановкой (<Регион>, <Раса>) спрашиваем,
   * чем её заполнить.
   */
  _showSpecPicker(groupKey, def) {
    const opts = specOptions(groupKey);
    const rows = opts.map(o =>
      `<option value="${esc(o.key)}" data-free="${o.free ? 1 : 0}">${esc(o.display)}</option>`).join("");

    return foundry.applications.api.DialogV2.wait({
      window: { title: `${def.label}: специализация` },
      classes: ["warhammer-dbc", "wh-holo", "wh-spec-dialog"],
      position: { width: 460 },
      content: `<div class="wh-spec-picker">
          <div class="spec-row"><label>Из книги</label>
            <select id="spec-key"><option value="">— своя —</option>${rows}</select></div>
          <div class="spec-row" id="spec-fill-row" style="display:none;">
            <label id="spec-fill-label">Уточнение</label>
            <input type="text" id="spec-fill" placeholder="Например: Коронус"/></div>
          <div class="spec-row" id="spec-own-row"><label>Своя</label>
            <input type="text" id="spec-own" placeholder="Название специализации"/></div>
          <div class="spec-hint" id="spec-hint"></div>
        </div>`,
      buttons: [
        { action: "ok", icon: "fas fa-check", label: "Добавить", default: true, callback: (event, button) => {
          const val = sel => String(button.form.querySelector(sel)?.value || "");
          const key = val("#spec-key");
          if (!key) return { specialty: val("#spec-own").trim() };
          const sd = specDef(groupKey, key);
          let specialty = sd?.label || key;
          if (sd?.free) {
            const fill = val("#spec-fill").trim();
            // «Xenos (<Раса>)» + «Eldar» → «Xenos (Eldar)»
            specialty = fill ? specialty.replace(/<[^>]*>/, fill) : specialty.replace(/\s*\(<[^>]*>\)/, "");
          }
          return { specialty, specKey: key };
        }},
        { action: "cancel", label: "Отмена" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        const sel  = root.querySelector("#spec-key");
        const upd = () => {
          const key  = String(sel.value || "");
          const free = sel.selectedOptions[0]?.dataset.free === "1";
          root.querySelector("#spec-fill-row").style.display = free ? "" : "none";
          root.querySelector("#spec-own-row").style.display  = key ? "none" : "";
          const sd = key ? specDef(groupKey, key) : null;
          const bits = [];
          if (sd?.char)  bits.push(`Характеристика: ${CHARACTERISTICS[sd.char]?.abbr || sd.char}`);
          if (sd?.chars) bits.push(`Часто используемые: ${sd.chars.map(c => CHARACTERISTICS[c]?.abbr || c).join(", ")}`);
          if (sd?.psykerOnly) bits.push("Только для псайкеров");
          if (sd?.combines)   bits.push("Заменяет каждое из входящих знаний и двигается как одно");
          root.querySelector("#spec-hint").textContent = bits.join(" · ");
        };
        sel.addEventListener("change", upd); upd();
      },
      rejectClose: false
    });
  }

  /**
   * Галочки Особенности Происхождения для диалога броска.
   * Модификатор не применяется молча: игрок сам решает, уместен ли он здесь.
   *
   * Выключенная подсистема убирает Происхождение и отсюда: иначе выбор пропадал
   * из шапки листа (homeworldSheetContext), а галочки Особенности у персонажа с
   * уже применённым Происхождением оставались в диалоге броска.
   */
  _homeworldModsHtml(context) {
    if (!isFeatureEnabled("homeworlds")) return { html: "", mods: [] };
    const mods = homeworldRollMods(actorHomeworldKey(this.actor), context);
    if (!mods.length) return { html: "", mods };
    const rows = mods.map((m, i) => {
      const sign = m.value > 0 ? `+${m.value}` : (m.value < 0 ? `${m.value}` : "");
      return `<label class="attack-mod-check hw-roll-mod">
        <input type="checkbox" class="hw-mod" data-idx="${i}" data-value="${m.value || 0}"
               ${m.halvePenalty ? 'data-halve="1"' : ""}/>
        <span>${m.label}${sign ? ` <b>(${sign})</b>` : ""}</span></label>`;
    }).join("");
    return {
      mods,
      html: `<div class="atk-dlg-modifiers hw-mods">
        <div class="atk-mods-title">Родной мир — ${mods[0].world}</div>
        <div class="atk-mods-list">${rows}</div></div>`
    };
  }

  /**
   * Галочки ситуативных модификаторов, объявленных прямо на предметах актора
   * (flags.warhammer-dbc.rollMods — тот же формат записей, что и у
   * HOMEWORLDS[].rollMods: {when, value, label, halvePenalty}). Заполняется
   * записью kind:"rollmod" Конструктора (module/apps/mechanics.mjs) при
   * получении предмета. Один блок на предмет-источник, чтобы игрок видел,
   * откуда галочка.
   */
  _itemRollModsHtml(context) {
    const groups = [];
    let resolved = null;
    for (const it of this.actor.items) {
      const mods = it.getFlag("warhammer-dbc", "rollMods");
      if (!Array.isArray(mods) || !mods.length) continue;
      const hits = mods.filter(m => matchesContext(m.when, context));
      if (!hits.length) continue;
      // Качество снаряжения (стр. 165): ±тесты «с этим снаряжением» — строка
      // в тот же блок, уже отмеченная: снаряжение применимо к этому тесту.
      // Но если у предмета есть и запись «Модификатор теста», строку качества уже
      // дал конвейер правил (rules/resolve-test.mjs, ruleId quality.<id>) — второй не нужно.
      const q = gearQualityRollMod(it);
      if (q) {
        resolved ??= resolveTest({ actor: this.actor, ...context });
        const dupId = `quality.${it.id ?? it.name}`;
        const viaRules = [...resolved.mods, ...resolved.autoMods].some(m => m.ruleId === dupId);
        if (!viaRules) hits.push({ ...q, preChecked: true });
      }
      groups.push({ item: it, mods: hits });
    }
    if (!groups.length) return { html: "", mods: [] };
    const allMods = [];
    let idx = 0;
    const blocks = groups.map(g => {
      const rows = g.mods.map(m => {
        const gi = idx++;
        allMods.push(m);
        const sign = m.value > 0 ? `+${m.value}` : (m.value < 0 ? `${m.value}` : "");
        return `<label class="attack-mod-check item-roll-mod">
          <input type="checkbox" class="item-mod" data-idx="${gi}" data-value="${m.value || 0}"
                 ${m.halvePenalty ? 'data-halve="1"' : ""}${m.preChecked ? " checked" : ""}/>
          <span>${m.label}${sign ? ` <b>(${sign})</b>` : ""}</span></label>`;
      }).join("");
      return `<div class="atk-dlg-modifiers item-mods">
        <div class="atk-mods-title">${esc(g.item.name)}</div>
        <div class="atk-mods-list">${rows}</div></div>`;
    }).join("");
    return { mods: allMods, html: blocks };
  }

  // Галочки от реестра правил: разметку читает и диалог атаки, поэтому она
  // живёт в rules/roll-mods.mjs.
  _ruleRollModsHtml(context) {
    return ruleRollModsHtml(this.actor, context);
  }

  /**
   * Галочки модификаторов Навыка от НАДЕТОЙ брони (Heavy/Stealthed и подобные
   * свойства из закрытого реестра ARMOR_PROPERTIES, wdbc-vzyi) — вычисляются
   * на лету из system.properties[] каждого предмета, авторства на предмете не
   * требуют: одна правка реестра (constants/items.mjs) действует сразу на всю
   * текущую и будущую броню с этим свойством. Отдельно от _itemRollModsHtml
   * (та читает ЯВНО записанный flags.rollMods, этот источник — вычисляемый).
   */
  _armorSkillModsHtml(context) {
    if (context.kind !== "skill" || !context.skill) return { html: "", mods: [] };
    const groups = [];
    const armors = [...this.actor.items];
    for (const it of armors) {
      if (it.type !== "armor" || !it.system.equipped) continue;
      // Stealthed молчит, если поверх надета другая броня (combat/armor-properties.mjs::armorWornOver).
      const value = armorSkillModsFor(it, armors).mods[context.skill];
      // Лернеец (Чемпион-Терминатор): «не получает штрафов к Stealth от брони».
      if (value && lerneanIgnoresArmourPenalty(this.actor, context.skill, value)) continue;
      if (value) groups.push({ item: it, value });
    }
    if (!groups.length) return { html: "", mods: [] };
    const mods = groups.map(g => ({ value: g.value, label: g.item.name }));
    const rows = groups.map((g, i) => {
      const sign = g.value > 0 ? `+${g.value}` : `${g.value}`;
      return `<label class="attack-mod-check armor-roll-mod">
        <input type="checkbox" class="armor-mod" data-idx="${i}" data-value="${g.value}"/>
        <span>${esc(g.item.name)} <b>(${sign})</b></span></label>`;
    }).join("");
    return {
      mods,
      html: `<div class="atk-dlg-modifiers armor-mods">
        <div class="atk-mods-title">Броня</div>
        <div class="atk-mods-list">${rows}</div></div>`
    };
  }

  /**
   * Aspect (wdbc-8b5/wdbc-28ld, стр. 228): «−20 на ВСЕ тесты, пока носишь
   * броню без соответствующего Пути». Тот же общий диалог (_showSkillRollDialog
   * обслуживает и Навыки, и Характеристики — единственная точка входа
   * «любой тест», см. _rollCharacteristic ниже), поэтому не гейтится по
   * context.kind, в отличие от _armorSkillModsHtml (та — только Навыки).
   * R3-модификация брони снимает штраф не-Асуриан/Иннари — та же оговорка,
   * что у оружейного Aspect (attack-dialog.mjs): галочка, снимается вручную.
   */
  _armorAspectModHtml() {
    const groups = [];
    for (const it of this.actor.items) {
      if (it.type !== "armor" || !it.system.equipped) continue;
      if (!(it.system.properties || []).includes("aspect")) continue;
      const ratingText = it.system.propRatings?.aspect;
      if (!ratingText) continue;
      if (actorHasAspectPath(this.actor.system, ratingText)) continue;
      groups.push({ item: it, ratingText });
    }
    if (!groups.length) return { html: "", mods: [] };
    const mods = groups.map(g => ({ value: -20, label: g.item.name }));
    const rows = groups.map((g, i) => `<label class="attack-mod-check armor-roll-mod">
        <input type="checkbox" class="armor-aspect-mod" data-idx="${i}" data-value="-20"/>
        <span>${esc(g.item.name)}: нет Пути «${esc(g.ratingText)}» <b>(-20)</b></span></label>`).join("");
    return {
      mods,
      html: `<div class="atk-dlg-modifiers armor-mods">
        <div class="atk-mods-title">Броня (Aspect)</div>
        <div class="atk-mods-list">${rows}</div></div>`
    };
  }

  _showSkillRollDialog(label, baseTotal, defaultChar, hideCharSelect = false, rollContext = null, defaultKind = "base", { effectTargetActor = null, opposedRequest = null, presetModifier = 0, extendedPreset = null } = {}) {
    // targetActor (wdbc-1rno): раньше был только у атак (attack-dialog.mjs) —
    // обычный тест Навыка/Характеристики цель не нёс вовсе, и правила вида
    // «противник ПРОТИВ персонажа получает штраф» (targetHasTrait,
    // rules/predicates.mjs — уже существовал, но был мёртв за пределами
    // атак) не могли сработать. Тот же приём: первый выбранный таргет сцены.
    const targetActor = [...(game.user?.targets ?? [])][0]?.actor ?? null;

    // Делегированный тест (wdbc-uez7): effectTargetActor задан и отличается
    // от бросающего — this.actor тут ИСПОЛНИТЕЛЬ (его лист/модификаторы уже
    // во всём остальном диалоге), а effectTargetActor — тот, за кого просили
    // (его Таланты/Черты с областью ":recipient" поднимают/снижают Порог,
    // тот же механизм, что healing.mjs::patientHealingMod). Не делегированный
    // вызов effectTargetActor не передаёт вовсе — считаем, что тест «для себя».
    const delegating = !!effectTargetActor && effectTargetActor.id !== this.actor.id;
    const recipientMods = delegating
      ? resolveTest({ actor: effectTargetActor, kind: "skill", skill: rollContext?.skill, char: defaultChar, asRecipient: true }).mods
      : [];
    const recipientTotal = recipientMods.reduce((s, m) => s + (Number(m.value) || 0), 0);
    const recipientNote = recipientMods.length
      ? `<div class="roll-dlg-note">${recipientMods.map(m => `${esc(m.label)} (${esc(effectTargetActor.name)}): ${m.value >= 0 ? "+" : ""}${m.value}`).join("<br/>")}</div>`
      : "";
    baseTotal += recipientTotal;
    // presetModifier (wdbc-5vf4, тест Сопротивления психосилы) — предзаполняет
    // поле «Модификатор» готовым числом, но им же и остаётся: обычный input,
    // игрок волен стереть/поменять. Отличается от recipientMods выше:
    // recipientMods читает ЖИВЫЕ правила effectTargetActor (Черты/Таланты),
    // presetModifier приходит ИЗВНЕ, с предмета-источника события (сама
    // психосила), через плоский примитив в payload делегирования
    // (delegate-test.mjs — extra несёт только числа/строки), поэтому не может
    // быть завязан на живой реестр правил актора.
    const rollCtx = { kind: "skill", char: defaultChar, targetActor, ...(rollContext || {}) };
    // Встречные Запугивание/Пытки — тесты Морали по книге (wdbc-zepq).
    if (isMoraleOpposedSkill(rollCtx.skill)) rollCtx.morale = true;
    const hw = this._homeworldModsHtml(rollCtx);
    const im = this._itemRollModsHtml(rollCtx);
    const rl = this._ruleRollModsHtml(rollCtx);
    // Ситуативные штрафы состояния тела и снаряжения (wdbc-n17t): Усталость,
    // Марш, снятый шлем, выключенная броня, Перевес инвентаря. Раньше все пять
    // дописывались слагаемыми в Порог здесь же и в _rollSkill/_rollCharacteristic
    // — теперь приходят из реестра правил одним списком (источник
    // «situational», rules/situational.mjs) и показаны игроку строками.
    //
    // Кэш по характеристике: пока диалог открыт, состояние актора не меняется,
    // а «Бросок с:» игрок может переключать сколько угодно — пересобирать
    // правила на каждое нажатие клавиши незачем.
    const autoModsCache = new Map();
    const autoModsFor = key => {
      if (!autoModsCache.has(key)) autoModsCache.set(key, ruleAutoModsHtml(this.actor, { ...rollCtx, char: key }));
      return autoModsCache.get(key);
    };
    const au = autoModsFor(defaultChar);
    const am = this._armorSkillModsHtml(rollCtx);
    const aa = this._armorAspectModHtml();
    // Перебросы (Локусы Герольдов и прочие «перебросить тест X») — отдельным
    // блоком, а не галочкой среди модификаторов: их не с чем складывать.
    const rr = ruleRerollsHtml(this.actor, rollCtx);
    // Целеустремлённый Охотник (Мастер Казней, Sahara 1-54b9): Помеха на Command, Charm, Deceive и Inquiry —
    // в окне стоит заранее (rules/master-of-executions.mjs).
    const hunterHindrance = hunterHindranceApplies(this.actor, rollCtx.skill);
    // Полудействие после Полного Движения (Sahara task-5003): его тесты — с Помехой.
    const fullMoveHindrance = fullMoveHindranceActive(this.actor);
    // Фракция собеседника без токена-цели (Sahara task-240a): Связи, Хорошая
    // Репутация, Враг и переброс Ненависти работают от rollCtx.socialFaction.
    // Выбор меняет ctx на лету — строки «Состояние» и переброс пересобираются.
    const socialPick = socialFactionPickerShown(this.actor, rollCtx)
      ? socialFactionOptions(this.actor, getFactionIndex()) : null;
    let socialFaction = "";
    // Необязательный выбор одного из пяти чувств (Слух, Зрение…) на тестах Внимательности/Восприятия: нужен
    // правилам, что различают чувства (Оглох — автопровал слуха, Резонанс — штраф Слуха, Усиленные Чувства).
    let sense = "";
    const senseRowHtml = sensePickerShown(rollCtx) ? `<div class="roll-dlg-row" title="Необязательно: какое чувство проверяет этот тест. Без выбора тест общий на все чувства; с выбором работают модификаторы именно этого чувства (Оглох, Резонанс и т.п.).">
        <label>Чувство:</label>${senseSelectHtml()}</div>` : "";
    const socialFactionRowHtml = socialPick ? `<div class="roll-dlg-row" title="Собеседника нет на сцене токеном — укажите, из какой он группы: Связи, Репутация, Враг и Ненависть сработают по ней.">
        <label>Собеседник:</label>
        <select id="social-faction-select">
          <option value="">— не из ваших групп —</option>
          ${socialPick.own.length ? `<optgroup label="Группы ваших Талантов">${socialPick.own.map(o => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join("")}</optgroup>` : ""}
          <optgroup label="Все фракции">${socialPick.all.map(o => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join("")}</optgroup>
        </select>
      </div>` : "";
    // Ведьмоискатель (Sahara 3-defiance): переброс Awareness на засекание
    // проявления психосилы и Forbidden Lore (Psykers) на распознание. Для чего
    // игрок бросает навык, система не знает — носителю Таланта на этих двух
    // тестах показана галочка; отмеченная, она включает ctx.psychicDetect и
    // с ним переброс в блоке ниже (тот же приём, что у выбора фракции собеседника).
    const witchKind = witchfinderTestKind(rollCtx) && hasTalentCapability(this.actor, WITCHFINDER_CAP)
      ? witchfinderTestKind(rollCtx) : null;
    const witchfinderRowHtml = witchKind ? `<div class="roll-dlg-row" title="Ведьмоискатель: при отметке в окне предлагается переброс «лучший из двух»">
        <label><input type="checkbox" id="witchfinder-psychic"/> ${witchKind === "detect"
          ? "Засекаю проявление психосилы (Ведьмоискатель — переброс)"
          : "Распознаю психосилу (Ведьмоискатель — переброс)"}</label>
      </div>` : "";
    const defaultCharTotal = this.actor.system.characteristics[defaultChar]?.total ?? 0;
    const rankBonus        = baseTotal - defaultCharTotal;

    // Ассистенты (стр. 25). Список держится в замыкании диалога, а не на
    // акторе: это выбор на ОДИН бросок, а не постоянное состояние. Правила
    // «кто вправе помогать» и «во что это превращается в числах» лежат в
    // module/rules/assists.mjs и проверяются без Foundry.
    const assistMax = DEFAULT_ASSIST_MAX;
    const assistants = [];   // { uuid, name, beyondCap }

    const charOptions = Object.entries(CHARACTERISTICS).map(([key, meta]) => {
      const v = this.actor.system.characteristics[key]?.total ?? 0;
      return `<option value="${key}" ${key === defaultChar ? "selected" : ""}>${meta.abbr} — ${meta.label} (${v})</option>`;
    }).join("");

    // Сумма модификатора: галочки Происхождения/предмета/правила + «ополовинить
    // штраф» + ассистенты. Отдельной функцией, а не только в callback кнопки —
    // её же использует живое предупреждение Автоуспеха/Автопровала ниже, и
    // расходиться этим двум местам нельзя.
    const modifierSumOf = formEl => {
      let modifier = parseInt(formEl.querySelector("#skill-modifier")?.value) || 0;
      let halve = false;
      for (const sel of [".hw-mod:checked", ".item-mod:checked", ".rule-mod:checked", ".armor-mod:checked", ".armor-aspect-mod:checked"]) {
        for (const cb of formEl.querySelectorAll(sel)) {
          modifier += parseInt(cb.dataset.value) || 0;
          if (cb.dataset.halve === "1") halve = true;
        }
      }
      if (halve && modifier < 0) modifier = -Math.floor(Math.abs(modifier) / 2);
      modifier += assistThresholdBonus(assistants.length);
      // Усиление за Очки Бесчестия — до броска (core-10 п.3): +10 за каждое.
      modifier += infamyBoostModOf(formEl);
      return modifier;
    };

    // Наследие Излишеств (wdbc-1rno.35): какие ИМЕННО галочки-правила были
    // отмечены на ЭТОМ броске — обычно это неважно (все складываются в одно
    // число), но эта находка каскадит W+0/Порчу ТОЛЬКО если риск реально
    // взят, и без ruleId после броска не с чем сравнивать.
    const checkedRuleIds = formEl =>
      [...formEl.querySelectorAll(".rule-mod:checked")].map(cb => cb.dataset.ruleId).filter(Boolean);

    // ── Комбинированный: два столбца (стр. 25, wdbc-y9i8) ──────────────────
    // Столбец А фиксирован тем Навыком/Характеристикой, на который кликнули
    // (решение пользователя: смена Навыка мидовым диалогом потянула бы за
    // собой смену заголовка карточки и побочных завязок — тест Морали, банк
    // Расширенного, — а книга такой гибкости от ПЕРВОЙ половины не требует).
    // Показан статичной подписью для симметрии со столбцом Б, не селектом.
    // Столбец Б — независимый выбор Навыка/Характеристики (testTargetList —
    // тот же список, что у панели «Расширенные тесты», wdbc-nysl) со своим
    // полным стеком модификаторов и своими Ассистентами: правило пользователя
    // — «свой пул на каждую колонку», а не общий на весь тест.
    const targetOptions = testTargetList().map(t =>
      `<option value="${esc(t.value)}">${esc(t.label)}</option>`).join("");
    const assistantsB = [];   // { uuid, name, beyondCap } — независимо от assistants (столбец А)

    /** Сумма модификатора столбца Б — тот же приём, что modifierSumOf выше,
     *  но читает #cmb-b-* и чекбоксы из #cmb-b-mods-slot (перестраивается при
     *  смене Навыка), и свой пул Ассистентов. */
    const modifierSumOfB = formEl => {
      let modifier = parseInt(formEl.querySelector("#cmb-b-modifier")?.value) || 0;
      let halve = false;
      for (const cb of formEl.querySelectorAll("#cmb-b-mods-slot input[type=checkbox]:checked")) {
        modifier += parseInt(cb.dataset.value) || 0;
        if (cb.dataset.halve === "1") halve = true;
      }
      if (halve && modifier < 0) modifier = -Math.floor(Math.abs(modifier) / 2);
      modifier += assistThresholdBonus(assistantsB.length);
      return modifier;
    };

    const combinedBlockHtml = `
      <div class="cmb-columns">
        <div class="cmb-col cmb-col-a">
          <div class="cmb-col-title">${esc(label)}</div>
          <div class="cmb-col-a-slot"></div>
          <div class="cmb-col-threshold" id="cmb-a-threshold">Порог: —</div>
        </div>
        <div class="cmb-col cmb-col-b">
          <div class="roll-dlg-row roll-dlg-subrow">
            <label>Второй тест:</label>
            <select id="cmb-b-target-select"><option value="">— выберите —</option>${targetOptions}</select>
          </div>
          ${difficultyHtml({ id: "cmb-b-difficulty" })}
          <div class="roll-dlg-row roll-dlg-subrow">
            <label>Бросок с:</label>
            <select id="cmb-b-char-select">${charOptions}</select>
          </div>
          <div class="roll-dlg-row roll-dlg-subrow">
            <label>Цель:</label>
            <input id="cmb-b-target" type="number" value="0"/>
          </div>
          <div class="roll-dlg-row roll-dlg-subrow">
            <label>Модификатор:</label>
            <input id="cmb-b-modifier" type="number" value="0"/>
          </div>
          <div class="roll-dlg-row assist-row roll-dlg-subrow">
            <label>Ассистенты:</label>
            <span id="cmb-b-assist-count">0/${assistMax}</span>
          </div>
          <div id="cmb-b-assist-dropzone" class="assist-dropzone">Перетащите актора-помощника сюда</div>
          <div id="cmb-b-assist-list" class="assist-list"></div>
          <div id="cmb-b-mods-slot"></div>
          <div class="cmb-col-threshold" id="cmb-b-threshold">Порог: —</div>
        </div>
      </div>`;

    return foundry.applications.api.DialogV2.wait({
      window: { title: `Проверка: ${label}` },
      classes: ["wh-roll-dialog-window"],
      position: { width: 340 },
      content: `
          <div class="wh-skill-roll-form">
            <div class="roll-dlg-header"><span>${label}</span></div>
            ${delegating ? `<div class="roll-dlg-note">📨 За <b>${esc(effectTargetActor.name)}</b> — бросаете листом <b>${esc(this.actor.name)}</b>.</div>` : ""}
            ${recipientNote}
            ${testKindHtml({ defaultKinds: defaultKind !== "base" ? [defaultKind] : [], label, defaultCombinedTarget: defaultCharTotal,
              extendedDefaultLabel: extendedPreset?.label, extendedDefaultGoal: extendedPreset?.goal, combinedBlockHtml })}
            <div id="normal-test-block-anchor"></div>
            <div id="normal-test-block">
              ${hideCharSelect ? "" : `<div class="roll-dlg-row">
                <label>Бросок с:</label>
                <select id="skill-char-select">${charOptions}</select>
              </div>`}
              <div class="roll-dlg-row">
                <label>Цель:</label>
                <input id="skill-target" type="number" value="${baseTotal}"/>
              </div>
              <div class="roll-dlg-row">
                <label>Модификатор:</label>
                <input id="skill-modifier" type="number" value="${presetModifier}"/>
              </div>
              ${infamyBoostRowHtml(this.actor)}
              <div class="roll-dlg-row assist-row">
                <label>Ассистенты:</label>
                <span id="assist-count">0/${assistMax}</span>
              </div>
              <div id="assist-dropzone" class="assist-dropzone">Перетащите актора-помощника сюда</div>
              <div id="assist-list" class="assist-list"></div>
              ${socialFactionRowHtml}
              ${senseRowHtml}
              ${witchfinderRowHtml}
              ${hw.html}
              ${im.html}
              ${rl.html}
              <div id="rule-auto-mods-slot">${au.html}</div>
              ${am.html}
              ${aa.html}
            </div>
            <div id="rule-rerolls-slot">${rr.html}</div>
            ${hunterHindrance ? `<div class="roll-dlg-note">Целеустремлённый Охотник: на тесты Command, Charm, Deceive и Inquiry — Помеха (выбрана ниже).</div>` : ""}
            ${fullMoveHindrance ? `<div class="roll-dlg-note">Полное Движение: полудействие после него — тесты с Помехой (выбрана ниже).</div>` : ""}
            ${diceModeHtml({ preset: hunterHindrance || fullMoveHindrance ? "disadvantage" : "normal" })}
            <div class="roll-dlg-row roll-dlg-subrow">
              <label><input type="checkbox" id="confirm-pick"/> Спросить, если Преимущество/Помеха/Переброс дадут выбор (стр. 26)</label>
            </div>
            <div id="auto-outcome-note" class="roll-dlg-note"></div>
          </div>`,
      buttons: [
        {
          action: "roll", icon: "fas fa-dice-d10", label: "Бросок", default: true,
          callback: (event, button) => {
            const form = button.form;
            const val  = sel => form.querySelector(sel)?.value ?? null;
            const modifier = modifierSumOf(form);

            // Именной переброс (выдан правилом) важнее общего выбора Кубика —
            // если он есть, он и расходуется; иначе действует Преимущество/Помеха.
            const rerollEl = form.querySelector(".rule-reroll-opt:checked");
            const rerollIdx = parseInt(rerollEl?.dataset.idx ?? "-1");
            const namedReroll = rerollIdx >= 0
              ? { mode: rerollEl.dataset.mode, rolls: parseInt(rerollEl.dataset.rolls) || 2,
                  label: rerollEl.parentElement?.textContent?.trim() || "Переброс" }
              : null;
            if (namedReroll) commitRerollUse(this.actor, rerollEl.dataset);
            // Помеха Полного Движения — на один тест полудействия, как и у Карабканья (movement-actions.mjs::_d100).
            if (fullMoveHindrance) this.actor.unsetFlag("warhammer-dbc", "fullMoveDisadvantage");
            const reroll = mergeReroll(namedReroll, readDiceChoice(val));
            // Виды теста — независимые галочки (стр. 25-26, wdbc-y9i8): любое
            // подмножение Расширенный/Комбинированный/Встречный(+vss) может
            // быть отмечено разом, поэтому checked — своя функция, отдельная
            // от val (чекбокс отдаёт статичный value="on", не текущий checked).
            // combined отсюда не читаем (readTestKind знает только общий
            // формат #combined-char-select/#combined-target — этот диалог его
            // не рисует, свой полный столбец Б собран ниже из #cmb-b-*).
            const checked = sel => !!form.querySelector(sel)?.checked;
            const { difficulty, extended, opposed } = readTestKind(val, checked, { label });
            const isCombined = checked("#kind-combined");
            const isOpposed  = checked("#kind-opposed");
            // Авто-встречный (wdbc-j814): галочка читается напрямую, тем же
            // приёмом, что и чекбоксы модификаторов в modifierSumOf — val()
            // рассчитан на текстовые поля/select, не на checked.
            const opposedAutoChecked = !!form.querySelector("#opposed-auto")?.checked;
            const opposedAuto = (opposedAutoChecked && isOpposed && targetActor)
              ? { targetActorUuid: targetActor.uuid,
                  // Торговля: чем отвечает соперник — выбор ГМа (rules/opposed-skill.mjs).
                  counterChar: form.querySelector("#opposed-counter-char")?.value || null } : null;
            // Сверхъестественная Характеристика соперника (стр. 26, wdbc-y9i8)
            // — при РУЧНОМ вводе Порога/Броска соперника его документ неизвестен
            // системе вовсе, тай-брейк неоткуда взять автоматически, поэтому
            // галочка. При авто-встречном (opposedAuto) opposed здесь null —
            // соответствующий тай-брейк посчитает _resolveOpposedAuto сама.
            if (opposed) opposed.unnatural = !!form.querySelector("#opposed-their-unnatural")?.checked;

            // Столбец Б Комбинированного (стр. 25, wdbc-y9i8): «сырые» слагаемые
            // (Цель/Модификатор/Сложность), ещё БЕЗ ситуативных авто-штрафов
            // состояния тела/снаряжения — их (как и у столбца А) досчитывает
            // _runTest после закрытия диалога через resolveTest(bCtx), одним
            // и тем же путём для обоих столбцов.
            let combined = null;
            if (isCombined) {
              const bVal = form.querySelector("#cmb-b-target-select")?.value ?? "";
              const bLabel = testTargetList().find(t => t.value === bVal)?.label || "";
              const { skillKey: bSkillKey } = parseTestTarget(bVal, defaultChar);
              combined = {
                label: bLabel,
                charKey: form.querySelector("#cmb-b-char-select")?.value ?? null,
                skillKey: bSkillKey,
                target: parseInt(form.querySelector("#cmb-b-target")?.value) || 0,
                modifier: modifierSumOfB(form),
                difficulty: parseInt(form.querySelector("#cmb-b-difficulty")?.value) || 0,
                assistCount: assistantsB.length
              };
            }

            return {
              charKey:  form.querySelector("#skill-char-select")?.value,
              target:   parseInt(form.querySelector("#skill-target").value) || 0,
              modifier, difficulty, combined, extended, opposed, opposedAuto,
              checkedRuleIds: checkedRuleIds(form),
              // Фракция собеседника без токена (Sahara task-240a) — _runTest досчитывает по ней авто-модификаторы.
              socialFaction: socialFaction || undefined,
              sense: sense || undefined,
              // isOpposed/isSafe — сама галочка «Встречный», отдельно от opposed
              // (которое null, пока Порог/Бросок соперника не введены вручную и
              // авто-резолв ещё не отработал): полтеста без соперника — всё равно
              // Встречный тест (RAW, «после КАЖДОГО встречного»/Уравнитель), карточка
              // и принудительный переброс соперника должны это видеть.
              opposedSelected: isOpposed, opposedSafeSelected: checked("#kind-opposed-safe"),
              assistCount: assistants.length,
              // Усиление (core-10 п.3): сколько Очков Бесчестия списать при броске (+10 каждое уже в modifier).
              infamyBoost: readInfamyBoost(form),
              reroll, confirmPick: !!form.querySelector("#confirm-pick")?.checked
            };
          }
        },
        // Делегирование (wdbc-uez7) — альтернатива «Бросок», не второй шаг
        // после него: запрос уходит СРАЗУ из этого колбэка, сам диалог просто
        // закрывается (false), ничего не бросая на этом клиенте. Не показан,
        // если этот диалог УЖЕ открыт делегированием (delegating), и не показан
        // ответчику встречного теста (opposedRequest, wdbc-j814) — цепочку
        // «делегировать делегированное/встречный ответ дальше» не поддерживаем.
        ...(delegating || opposedRequest ? [] : [{
          action: "delegate", icon: "fas fa-paper-plane", label: "📨 Делегировать",
          callback: async () => {
            await showDelegateTestPicker(this.actor, {
              title: `Делегировать: ${label}`, kind: "genericTest", label,
              buttonLabel: "Открыть тест",
              extra: {
                testKind: rollContext?.skill ? "skill" : "characteristic",
                skillKey: rollContext?.skill ?? null, charKey: defaultChar,
                label, hideCharSelect
              }
            });
            return false;
          }
        }]),
        // Без callback DialogV2 вернул бы строку "cancel" вместо null — она
        // непустая, проходит проверку `if (!result) return` у вызывающих
        // (_rollSkill/_rollCharacteristic), и деструктуризация полей из строки
        // молча даёт undefined всюду: бросок всё равно уходит, с порогом NaN.
        // callback обязан вернуть именно false, не null/undefined: DialogV2
        // резолвит результат как `(await callback(...)) ?? button.action`
        // (scripts/foundry.mjs, DialogV2#_onSubmit) — null/undefined там же
        // подменяются на action и возвращают ровно ту же строку "cancel".
        { action: "cancel", label: "Отмена", callback: () => false }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        const charSelectEl = root.querySelector("#skill-char-select");

        // ── Автоуспех/Автопровал по итоговому Порогу — сам порог у этого
        // диалога свой (Цель/Модификатор/Сложность/усталость/шлем/броня),
        // остальное (показ подблоков Вида, прогресс банка Расширенного) —
        // общее для любого диалога броска, см. rules/test-kind-widget.mjs.
        const currentCharKey = () => hideCharSelect ? defaultChar : (charSelectEl?.value || defaultChar);
        const { updateAutoOutcomeNote } = wireTestKindLive(root, {
          actor: this.actor, label,
          getBaseEff: () => {
            // Комбинированный (wdbc-y9i8) считает Порог по ДВУМ столбцам —
            // совет «можно засчитать Автоуспехом» по одному только столбцу А
            // был бы неверен, если реальный min(А,Б) ниже 70 (или наоборот).
            // Своей подсказки на два Предела сразу нет — проще промолчать.
            if (root.querySelector("#kind-combined")?.checked) return 35;
            const target     = parseInt(root.querySelector("#skill-target")?.value) || 0;
            const modifier    = modifierSumOf(root);
            const difficulty = parseInt(root.querySelector("#test-difficulty")?.value) || 0;
            return target + modifier + difficulty + autoModsFor(currentCharKey()).total;
          }
        });

        // Список «Состояние» пересобирается вместе с выбором характеристики:
        // Усталость не трогает Стойкость, снятый шлем помогает только
        // Товариществу — переключил «Бросок с:», и строки обязаны стать
        // другими, иначе игрок видит Порог, не сходящийся с показанным.
        const refreshAutoMods = () => {
          const slot = root.querySelector("#rule-auto-mods-slot");
          if (slot) slot.innerHTML = autoModsFor(currentCharKey()).html;
        };

        charSelectEl?.addEventListener("change", ev => {
          root.querySelector("#skill-target").value =
            (this.actor.system.characteristics[ev.currentTarget.value]?.total ?? 0) + rankBonus;
          refreshAutoMods();
          updateAutoOutcomeNote();
        });

        // Фракция собеседника (Sahara task-240a): смена выбора пересобирает ctx,
        // строки «Состояние» (Связи/Репутация/Враг — auto) и блок перебросов
        // (Ненависть) — те же функции, что рисовали их при открытии окна.
        root.querySelector("#social-faction-select")?.addEventListener("change", ev => {
          socialFaction = ev.currentTarget.value;
          if (socialFaction) rollCtx.socialFaction = socialFaction;
          else delete rollCtx.socialFaction;
          autoModsCache.clear();
          refreshAutoMods();
          const rerollSlot = root.querySelector("#rule-rerolls-slot");
          if (rerollSlot) rerollSlot.innerHTML = ruleRerollsHtml(this.actor, rollCtx).html;
          updateAutoOutcomeNote();
        });

        root.querySelector("#sense-select")?.addEventListener("change", ev => {
          sense = ev.currentTarget.value;
          delete rollCtx.sense;
          if (sense) rollCtx.sense = sense;
          autoModsCache.clear();
          refreshAutoMods();
          updateAutoOutcomeNote();
        });

        // Ведьмоискатель: галочка включает/снимает ctx.psychicDetect и пересобирает
        // блок перебросов — радиокнопка переброса появляется только с ней.
        root.querySelector("#witchfinder-psychic")?.addEventListener("change", ev => {
          if (ev.currentTarget.checked) rollCtx.psychicDetect = true;
          else delete rollCtx.psychicDetect;
          const rerollSlot = root.querySelector("#rule-rerolls-slot");
          if (rerollSlot) rerollSlot.innerHTML = ruleRerollsHtml(this.actor, rollCtx).html;
        });

        // Авто-встречный тест (wdbc-j814): галочка видна, только когда есть
        // таргет сцены — таргет не меняется, пока диалог открыт, поэтому
        // подпись достаточно выставить один раз при рендере, без слушателя.
        if (targetActor) {
          const autoRow = root.querySelector("#opposed-auto-row");
          const autoLabel = root.querySelector("#opposed-auto-label");
          if (autoRow && autoLabel) {
            const owner = activeOwnerOf(targetActor);
            autoLabel.textContent = owner
              ? `📨 Запросить бросок у «${owner.name}» (${targetActor.name})`
              : `🎲 Бросить за «${targetActor.name}» автоматически`;
            autoRow.hidden = false;
            // Торговля (wdbc-5abej): соперник отвечает I, P, W или F «в
            // зависимости от аргументов» — выбирает ГМ, тут же в окне.
            if (rollContext?.skill === "commerce") {
              const opts = COMMERCE_COUNTER_CHARS.map(c =>
                `<option value="${c}">${esc(CHARACTERISTICS[c]?.label ?? c)}</option>`).join("");
              autoRow.insertAdjacentHTML("afterend", `<div class="roll-dlg-row roll-dlg-subrow">
                <label>Соперник отвечает (выбор ГМа):</label>
                <select id="opposed-counter-char">${opts}</select></div>`);
            }
          }
        }
        // Галочка с data-set-char (Аналитический Взгляд: I вместо P) переключает
        // «Бросок с:» на эту Характеристику, а при снятии возвращает прежнюю.
        if (charSelectEl) {
          let charBeforeTick = null;
          root.querySelectorAll(".rule-mod[data-set-char]").forEach(cb => cb.addEventListener("change", () => {
            if (cb.checked) {
              charBeforeTick = charSelectEl.value;
              charSelectEl.value = cb.dataset.setChar;
            } else if (charBeforeTick != null) {
              charSelectEl.value = charBeforeTick;
              charBeforeTick = null;
            }
            charSelectEl.dispatchEvent(new Event("change"));
          }));
        }
        root.querySelector("#skill-target")?.addEventListener("input", updateAutoOutcomeNote);
        root.querySelector("#skill-modifier")?.addEventListener("input", updateAutoOutcomeNote);
        root.querySelector("#infamy-boost")?.addEventListener("change", updateAutoOutcomeNote);
        root.querySelectorAll(".hw-mod, .item-mod, .rule-mod, .armor-mod, .armor-aspect-mod").forEach(cb =>
          cb.addEventListener("change", updateAutoOutcomeNote));

        // ── Комбинированный: два столбца (стр. 25, wdbc-y9i8) ────────────────
        // Столбец А — не новая разметка, а ФИЗИЧЕСКИЙ ПЕРЕНОС уже созданных
        // #test-difficulty/#normal-test-block в слот столбца А и обратно при
        // смене Вида теста: слушатели на них уже навешаны выше (charSelectEl,
        // updateAutoOutcomeNote и т.п.), пересоздавать их для второй копии
        // разметки не нужно и рискованно разъехаться с оригиналом.
        const cmbColA = root.querySelector(".cmb-col-a");
        const cmbColB = root.querySelector(".cmb-col-b");
        if (cmbColA && cmbColB) {
          const anchor         = root.querySelector("#normal-test-block-anchor");
          const normalBlockEl  = root.querySelector("#normal-test-block");
          const difficultyRow  = root.querySelector("#test-difficulty")?.closest(".roll-dlg-row");
          const colASlot       = cmbColA.querySelector(".cmb-col-a-slot");
          const thresholdA     = root.querySelector("#cmb-a-threshold");
          const thresholdB     = root.querySelector("#cmb-b-threshold");
          const bTargetSelect  = root.querySelector("#cmb-b-target-select");
          const bCharSelect    = root.querySelector("#cmb-b-char-select");
          const bDifficulty    = root.querySelector("#cmb-b-difficulty");
          const bTargetInput   = root.querySelector("#cmb-b-target");
          const bModifierInput = root.querySelector("#cmb-b-modifier");
          const bModsSlot      = root.querySelector("#cmb-b-mods-slot");
          const zoneB  = root.querySelector("#cmb-b-assist-dropzone");
          const listB  = root.querySelector("#cmb-b-assist-list");
          const countB = root.querySelector("#cmb-b-assist-count");

          // Порог, реально используемый (min из двух), подсвечивается —
          // «Тут: итоговый Порог» из макета пользователя. Пока столбец Б не
          // выбран (пустой Навык), используется только столбец А.
          const highlightLower = () => {
            const aVal = Number(thresholdA?.dataset.eff);
            const bReady = !!thresholdB?.dataset.eff;
            const bVal = Number(thresholdB?.dataset.eff);
            thresholdA?.classList.toggle("cmb-threshold-used", !bReady || aVal <= bVal);
            thresholdB?.classList.toggle("cmb-threshold-used", bReady && bVal < aVal);
          };
          const recomputeA = () => {
            if (!thresholdA) return;
            const target     = parseInt(root.querySelector("#skill-target")?.value) || 0;
            const modifier    = modifierSumOf(root);
            const difficulty = parseInt(root.querySelector("#test-difficulty")?.value) || 0;
            const eff = target + modifier + difficulty + autoModsFor(currentCharKey()).total;
            thresholdA.textContent = `Порог: ${eff}`;
            thresholdA.dataset.eff = eff;
            highlightLower();
          };
          const bRollCtx = () => {
            const parsed = parseTestTarget(bTargetSelect?.value, defaultChar);
            const charKey = bCharSelect?.value || parsed.charKey;
            return withSense(withSocialFaction({ kind: "skill", char: charKey, skill: parsed.skillKey ?? undefined, targetActor }, socialFaction), sense);
          };
          const refreshBMods = () => {
            if (!bModsSlot) return;
            const ctx = bRollCtx();
            const hwB = this._homeworldModsHtml(ctx);
            const imB = this._itemRollModsHtml(ctx);
            const rlB = this._ruleRollModsHtml(ctx);
            const auB = ruleAutoModsHtml(this.actor, ctx);
            const amB = this._armorSkillModsHtml(ctx);
            const aaB = this._armorAspectModHtml();
            bModsSlot.innerHTML = hwB.html + imB.html + rlB.html + auB.html + amB.html + aaB.html;
            bModsSlot.querySelectorAll("input[type=checkbox]").forEach(cb => cb.addEventListener("change", recomputeB));
          };
          const recomputeB = () => {
            if (!thresholdB) return;
            if (!bTargetSelect?.value) {
              thresholdB.textContent = "Порог: —";
              delete thresholdB.dataset.eff;
              highlightLower();
              return;
            }
            const target     = parseInt(bTargetInput?.value) || 0;
            const modifier    = modifierSumOfB(root);
            const difficulty = parseInt(bDifficulty?.value) || 0;
            const eff = target + modifier + difficulty + ruleAutoModsHtml(this.actor, bRollCtx()).total;
            thresholdB.textContent = `Порог: ${eff}`;
            thresholdB.dataset.eff = eff;
            highlightLower();
          };

          // ── Ассистенты столбца Б — свой пул, тот же приём, что у столбца А
          // ниже, только на своих #cmb-b-* узлах и своём массиве assistantsB.
          const renderAssistsB = () => {
            if (!zoneB || !listB || !countB) return;
            const beyond = assistantsB.length - countedAssists(assistantsB);
            countB.textContent = `${countedAssists(assistantsB)}/${assistMax}${beyond ? ` +${beyond} сверх лимита` : ""}`;
            listB.innerHTML = assistantsB.map(a => `
              <div class="assist-chip" data-uuid="${esc(a.uuid)}">
                <span>${esc(a.name)}${a.beyondCap ? ' <em class="assist-chip-beyond">сверх лимита</em>' : ""}</span>
                <button type="button" class="assist-chip-remove" title="Убрать">✕</button>
              </div>`).join("");
            zoneB.classList.toggle("assist-dropzone-full", countedAssists(assistantsB) >= assistMax);
            listB.querySelectorAll(".assist-chip-remove").forEach(btn => {
              btn.addEventListener("click", () => {
                const uuid = btn.closest(".assist-chip").dataset.uuid;
                const i = assistantsB.findIndex(a => a.uuid === uuid);
                if (i >= 0) assistantsB.splice(i, 1);
                renderAssistsB();
                recomputeB();
              });
            });
            recomputeB();
          };
          zoneB?.addEventListener("dragover", ev => { ev.preventDefault(); zoneB.classList.add("assist-dropzone-over"); });
          zoneB?.addEventListener("dragleave", () => zoneB.classList.remove("assist-dropzone-over"));
          zoneB?.addEventListener("drop", async ev => {
            ev.preventDefault();
            zoneB.classList.remove("assist-dropzone-over");
            let data = null;
            try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { /* не наш дроп */ }
            if (!data || (data.type !== "Actor" && data.type !== "Token")) return;
            const uuid = data.uuid
              || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
              || (data.type === "Token" && data.sceneId && data.tokenId
                    ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
            if (!uuid) return;
            const doc = await fromUuid(uuid).catch(() => null);
            const candidate = doc?.actor ?? doc;
            const why = assistRejection(candidate, { actor: this.actor, assistants: assistantsB, max: assistMax, ctx: bRollCtx() });
            if (why) return ui.notifications.warn(why);
            assistantsB.push({ uuid: candidate.uuid, name: candidate.name, beyondCap: assistsBeyondCap(candidate) });
            renderAssistsB();
          });

          bTargetSelect?.addEventListener("change", () => {
            const parsed = parseTestTarget(bTargetSelect.value, defaultChar);
            if (bCharSelect) bCharSelect.value = parsed.charKey;
            const total = parsed.skillKey
              ? (this.actor.system.skills?.[parsed.skillKey]?.total ?? -20)
              : (this.actor.system.characteristics?.[parsed.charKey]?.total ?? 0);
            if (bTargetInput) bTargetInput.value = total;
            // Ассистенты столбца Б завязаны на конкретный Навык (assistRejection
            // проверяет, что помощник владеет ИМЕННО им) — смена Навыка делает
            // прежних помощников неприменимыми, список чистим.
            assistantsB.length = 0;
            renderAssistsB();
            refreshBMods();
            recomputeB();
          });
          bCharSelect?.addEventListener("change", () => { refreshBMods(); recomputeB(); });
          root.querySelector("#social-faction-select")?.addEventListener("change", () => { recomputeA(); refreshBMods(); recomputeB(); });
          root.querySelector("#sense-select")?.addEventListener("change", () => { recomputeA(); refreshBMods(); recomputeB(); });
          bDifficulty?.addEventListener("change", recomputeB);
          bTargetInput?.addEventListener("input", recomputeB);
          bModifierInput?.addEventListener("input", recomputeB);

          // ── Перенос столбца А туда/обратно при смене Вида теста ────────────
          const moveToColumnA = () => {
            if (difficultyRow) colASlot.appendChild(difficultyRow);
            if (normalBlockEl) { normalBlockEl.hidden = false; colASlot.appendChild(normalBlockEl); }
            recomputeA();
          };
          const restoreFromColumnA = () => {
            if (!anchor?.parentNode) return;
            if (difficultyRow) anchor.parentNode.insertBefore(difficultyRow, anchor);
            if (normalBlockEl) anchor.parentNode.insertBefore(normalBlockEl, anchor);
          };
          // Ширина окна (стр. 25, wdbc-y9i8) — два столбца в 340px нечитаемы;
          // диалог остаётся узким для всех остальных Видов теста (это
          // подавляющее большинство бросков) и раздвигается только на время
          // Комбинированного.
          root.querySelector("#kind-combined")?.addEventListener("change", ev => {
            if (ev.currentTarget.checked) { moveToColumnA(); dialog.setPosition?.({ width: 620 }); }
            else { restoreFromColumnA(); dialog.setPosition?.({ width: 340 }); }
          });
          if (defaultKind === "combined") { moveToColumnA(); dialog.setPosition?.({ width: 620 }); }

          // Пересчёт столбца А — те же события, что уже двигают
          // updateAutoOutcomeNote (пересоздавать их не нужно, просто вешаем ещё
          // один слушатель на те же узлы).
          root.querySelector("#skill-target")?.addEventListener("input", recomputeA);
          root.querySelector("#skill-modifier")?.addEventListener("input", recomputeA);
          root.querySelector("#test-difficulty")?.addEventListener("change", recomputeA);
          charSelectEl?.addEventListener("change", recomputeA);
          root.querySelectorAll(".hw-mod, .item-mod, .rule-mod, .armor-mod, .armor-aspect-mod").forEach(cb =>
            cb.addEventListener("change", recomputeA));
        }

        // ── Ассистенты: зона дропа, чипы, счётчик ──────────────────────────
        const zone  = root.querySelector("#assist-dropzone");
        const list  = root.querySelector("#assist-list");
        const count = root.querySelector("#assist-count");
        if (!zone || !list || !count) return;

        const renderAssists = () => {
          // Помощник «сверх лимита» (Промышленный мир) слот не занимает —
          // счётчик показывает его отдельной прибавкой, а не внутри X/Y.
          const beyond = assistants.length - countedAssists(assistants);
          count.textContent = `${countedAssists(assistants)}/${assistMax}${beyond ? ` +${beyond} сверх лимита` : ""}`;
          list.innerHTML = assistants.map(a => `
            <div class="assist-chip" data-uuid="${esc(a.uuid)}">
              <span>${esc(a.name)}${a.beyondCap ? ' <em class="assist-chip-beyond">сверх лимита</em>' : ""}</span>
              <button type="button" class="assist-chip-remove" title="Убрать">✕</button>
            </div>`).join("");
          zone.classList.toggle("assist-dropzone-full", countedAssists(assistants) >= assistMax);
          list.querySelectorAll(".assist-chip-remove").forEach(btn => {
            btn.addEventListener("click", () => {
              const uuid = btn.closest(".assist-chip").dataset.uuid;
              const i = assistants.findIndex(a => a.uuid === uuid);
              if (i >= 0) assistants.splice(i, 1);
              renderAssists();
            });
          });
          updateAutoOutcomeNote();
        };

        zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("assist-dropzone-over"); });
        zone.addEventListener("dragleave", () => zone.classList.remove("assist-dropzone-over"));
        zone.addEventListener("drop", async ev => {
          ev.preventDefault();
          zone.classList.remove("assist-dropzone-over");
          let data = null;
          try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { /* не наш дроп */ }
          if (!data || (data.type !== "Actor" && data.type !== "Token")) return;
          const uuid = data.uuid
            || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
            || (data.type === "Token" && data.sceneId && data.tokenId
                  ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
          if (!uuid) return;
          const doc = await fromUuid(uuid).catch(() => null);
          const candidate = doc?.actor ?? doc;
          // Почему нельзя — решают правила, диалог только показывает ответ.
          const why = assistRejection(candidate, {
            actor: this.actor, assistants, max: assistMax, ctx: rollCtx
          });
          if (why) return ui.notifications.warn(why);
          assistants.push({
            uuid: candidate.uuid, name: candidate.name,
            beyondCap: assistsBeyondCap(candidate)
          });
          renderAssists();
        });
      },
      rejectClose: false
    });
  }

  /**
   * Встречный тест — соперник (wdbc-j814). Соперник — NPC без активного
   * игрока: бросаем за него тут же и отдаём готовый {threshold, roll}, дальше
   * всё как при ручном вводе. Соперник с активным владельцем: opposed
   * оставляем пустым (сравнение придёт отдельным сообщением позже) и отдаём
   * opponentActor — вызывающий метод после отправки СВОЕГО сообщения попросит
   * его сделать встречный бросок (_sendOpposedRequest).
   */
  async _resolveOpposedAuto(opposedAuto, { skillKey = null, charKey, logisMod = 0 } = {}) {
    if (!opposedAuto?.targetActorUuid) return { opposed: null, opponentActor: null };
    const opponentActor = await fromUuid(opposedAuto.targetActorUuid).catch(() => null);
    if (!opponentActor) {
      ui.notifications?.warn("Цель встречного теста не найдена (удалена/сцена сменилась) — впишите Порог/Бросок соперника вручную.");
      return { opposed: null, opponentActor: null };
    }
    if (activeOwnerOf(opponentActor)) return { opposed: null, opponentActor };
    // Ярость соперника-NPC: социальный ответ — автопровал (Порог 0, бросок 1 = минимальный провал, без кубика).
    if (rageSocialAutoFail(opponentActor, { skill: skillKey, char: charKey }))
      return { opposed: { threshold: 0, roll: 1, rageAutoFail: true }, opponentActor: null };
    if (brokenAutoFail(opponentActor, this.actor, charKey, a => actorIdentityUuids(a)))
      return { opposed: { threshold: 0, roll: 1, brokenAutoFail: true }, opponentActor: null };
    // Соперник отвечает тем, что велит книга (Скрытность — Внимательностью,
    // Очарование — Силой Воли…, rules/opposed-skill.mjs), а не тем же Навыком.
    const side = opposedSide(skillKey, charKey, { counterChar: opposedAuto.counterChar });
    // Правоверный Тёмного Апостола: +30 на сопротивление убеждению (rules/dark-apostle.mjs).
    const threshold = (side.skillKey ? skillTotal(opponentActor, side.skillKey) : (opponentActor.system.characteristics?.[side.charKey]?.total ?? 0))
      + faithfulResistBonus(opponentActor, { social: isSocialSkill(skillKey) })
      // Логис: Пророчество и Рутина соперника, Пророчество и Логарифм мои (rules/logis-phase2.mjs).
      + logisDefenceMods(opponentActor, this.actor, { physical: isPhysicalChar(charKey), penalty: logisMod }).reduce((n, m) => n + m.value, 0);
    const roll = await new Roll("1d100").evaluate();
    // Рутина соперника-жреца сработала на этот бросок — карточки у него нет, метку снимаем здесь.
    await spendLogisMarks(opponentActor, this.actor.uuid, { defence: true });
    // unnatural (стр. 26, wdbc-y9i8) — соперник известен по документу здесь,
    // поэтому тай-брейк Сверхъестественной Характеристики можно проверить
    // автоматически, а не оставлять на ручную галочку. Характеристика — та,
    // которой бросал СОПЕРНИК.
    return { opposed: { threshold, roll: roll.total, unnatural: hasUnnaturalCharacteristic(opponentActor, side.charKey) }, opponentActor: null };
  }

  /** Запрос встречного броска сопернику-игроку — payload несёт УЖЕ готовую
   *  сторону инициатора, опенер "opposedResponse" (hooks.mjs) считает
   *  сравнение сам, сразу после своего броска, без обратной связи. */
  async _sendOpposedRequest(opponentActor, { label, safe, testKind, skillKey, charKey, initiatorCharKey = charKey, hideCharSelect, baseEff, rv, outcome, logisMod = 0 }) {
    await requestDelegatedTest({
      requesterActor: this.actor, executorActor: opponentActor, effectTargetActor: opponentActor,
      kind: "opposedResponse", label, buttonLabel: "Бросить встречный",
      extra: {
        testKind, skillKey, charKey, hideCharSelect: !!hideCharSelect,
        initiatorName: this.actor.name, initiatorLabel: label,
        // unnatural (стр. 26, wdbc-y9i8) — я инициатор, свой документ и свою
        // Характеристику знаю сразу; ответчик прочтёт это поле, когда будет
        // считать сравнение своей стороной (_maybePostOpposedComparison).
        initiatorSide: { threshold: baseEff, roll: rv, success: outcome.success, deg: outcome.deg,
                          unnatural: hasUnnaturalCharacteristic(this.actor, initiatorCharKey),
                          noUnnaturalTie: singleCombatNoUnnaturalTie(this.actor, initiatorCharKey),
                          // Логис: физическое ли действие (Пророчество ответчика) и штраф Логарифма.
                          physical: isPhysicalChar(initiatorCharKey), logisPenalty: logisMod },
        safe: !!safe
      }
    });
  }

  /** Ответ соперника (opposedRequest пришёл через опенер "opposedResponse") —
   *  публикует готовую карточку сравнения, видимую обеим сторонам. */
  async _maybePostOpposedComparison(opposedRequest, { label, baseEff, rv, outcome, skillKey = null, charKey = null, rageAutoFail = false }) {
    if (!opposedRequest) return;
    // Ответчик в Ярости: социальный ответ — автопровал без броска (sheets/actor-sheet.mjs::_runTest). Сравнение
    // публикуется всё равно: ответчик — минимальный провал (RAGE_AUTOFAIL_SIDE), инициатор выигрывает по обычным правилам.
    if (rageAutoFail) {
      const result = resolveOpposed(opposedRequest.initiatorSide, RAGE_AUTOFAIL_SIDE, { safe: opposedRequest.safe });
      const content = opposedComparisonHtml({
        label, mineName: opposedRequest.initiatorName, mine: opposedRequest.initiatorSide,
        theirsName: this.actor.name, theirs: { threshold: RAGE_AUTOFAIL_SIDE.threshold, roll: "автопровал (Ярость)" }, result
      });
      await ChatMessage.create({ content, speaker: ChatMessage.getSpeaker({ actor: this.actor }), sound: CONFIG.sounds.dice });
      return;
    }
    // Personal Adaptation/Персональная Адаптация (Тзинч, wdbc-1rno): здесь
    // this.actor — ОТВЕЧАЮЩАЯ сторона, initiatorUuid (module/hooks.mjs::
    // "opposedResponse") — её оппонент. Тот же приём, что kind-outcome.mjs
    // у стороны-инициатора: бонус к своему Порогу нельзя показать галочкой
    // (вид теста выбирается уже после сбора модификаторов диалога), поэтому
    // прибавляется здесь же, своей строкой в карточке.
    const initiatorActor = opposedRequest.initiatorUuid
      ? await fromUuid(opposedRequest.initiatorUuid).catch(() => null) : null;
    let theirsEff = baseEff;
    let personalAdaptationLine = "";
    if (initiatorActor && hasRuleFlag(this.actor, PERSONAL_ADAPTATION_CAPABILITY)) {
      const bonus = personalAdaptationBonusFor(
        this.actor.getFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG) ?? [], personalAdaptationKey(initiatorActor), game.time?.worldTime ?? 0);
      if (bonus > 0) {
        theirsEff += bonus;
        personalAdaptationLine = `<div class="roll-threshold">🧠 Персональная Адаптация: +${bonus} против ` +
          `${esc(initiatorActor.name)}</div>` + rollStatLine({ threshold: theirsEff });
      }
    }
    // unnatural (стр. 26, wdbc-y9i8) — this.actor здесь ОТВЕЧАЮЩАЯ сторона,
    // её документ известен напрямую; charKey — Характеристика, которой она
    // реально бросала (пробрасывается вызывающим _runTest).
    const theirs = { deg: outcome.deg, success: outcome.success, threshold: theirsEff,
                      unnatural: !opposedRequest.plague && hasUnnaturalCharacteristic(this.actor, charKey),
                      noUnnaturalTie: singleCombatNoUnnaturalTie(this.actor, charKey) };
    // Egomania/Эгомания (Слаанеш, wdbc-1rno): та же автопобеда, что уже даёт
    // rules/kind-outcome.mjs NPC-автоброску — здесь this.actor всегда
    // ОТВЕЧАЮЩАЯ сторона («theirs» в терминах этого сравнения), инициатора
    // не видно документом (только его initiatorSide/initiatorName), его
    // собственную Эгоманию проверить неоткуда — тот же честный предел.
    const result = egomaniaOverrideResult(this.actor, skillKey, "theirs",
      resolveOpposed(opposedRequest.initiatorSide, theirs, { safe: opposedRequest.safe }));
    // «После КАЖДОГО встречного теста» — растёт независимо от исхода выше.
    if (initiatorActor && hasRuleFlag(this.actor, PERSONAL_ADAPTATION_CAPABILITY)) {
      const cap = personalAdaptationCap(this.actor.system?.corruptionBonus);
      const nextList = nextPersonalAdaptationBonuses(
        this.actor.getFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG) ?? [], personalAdaptationKey(initiatorActor),
        game.time?.worldTime ?? 0, cap);
      await this.actor.setFlag("warhammer-dbc", PERSONAL_ADAPTATION_FLAG, nextList);
    }
    // Корона Шипов (руническая вязь, core-9): псайкер проиграл встречный W носителю — 1d10 X в голову.
    const { crownOfThornsRetaliation } = await import("../combat/runic-weaves.mjs");
    const crownLine = await crownOfThornsRetaliation(this.actor, initiatorActor,
      { psychic: !!opposedRequest.psychic, charKey, winner: result.winner });
    // Зеркало Р'Сулейра (руническая вязь, core-9): сила подействовала (псайкер победил) — раз в 9 дней
    // Реакцией аннулировать её «после встречных тестов».
    if (opposedRequest.psychic && result.winner === "mine") {
      const { offerMirror } = await import("../combat/runic-weaves.mjs");
      await offerMirror(this.actor, { label, caster: initiatorActor });
    }
    const content = opposedComparisonHtml({
      label, mineName: opposedRequest.initiatorName, mine: opposedRequest.initiatorSide,
      theirsName: this.actor.name, theirs: { threshold: theirsEff, roll: rv }, result,
      theirsNote: personalAdaptationLine, afterNote: crownLine
    });
    // Не карточка теста, а готовое сравнение двух уже сделанных бросков
    // (своя разметка в rules/test-kind-widget.mjs) — и намеренно мимо режима
    // броска: результат встречного теста должен видеть и соперник.
    await ChatMessage.create({ content, speaker: ChatMessage.getSpeaker({ actor: this.actor }), sound: CONFIG.sounds.dice });
  }

  // -- Тест: общее тело Навыка и Характеристики ------------------------------

  /**
   * Один тест от диалога до карточки (wdbc-n17t). Раньше это были два
   * близнеца по ~110 строк — `_rollSkill` и `_rollCharacteristic`, — у
   * которых совпадало всё: диалог, сложение Порога, бросок с перебросом,
   * авто-встречный тест, разбор исхода, карточка в чат. Пока их было два,
   * любая правка расчёта Порога делалась дважды и один раз из двух
   * забывалась — так и разъехались пять ситуативных штрафов.
   *
   * Различия остались параметрами, а не ветками «если это навык»:
   *  - `headerAbbr`/`targetLabel` — шапка карточки и подпись Цели;
   *  - навык теста берётся из `rollContext.skill` (у Характеристики его нет),
   *    и от него же зависят тест Морали и Владыка Исходников;
   *  - `withSceneTarget` — см. комментарий у `_rollCharacteristic`.
   */
  async _runTest(label, baseTotal, defaultChar, {
    rollContext = null, hideCharSelect = false, effectTargetActor = null,
    opposedRequest = null, presetModifier = 0,
    // onFailItemUuid (wdbc-tqfj) — предмет-источник делегированного теста
    // Сопротивления психосилы (Choir of Poxes и подобные); кладёт ТОЛЬКО
    // psychic.mjs через genericTest-запрос, см. module/rules/on-target-fail.mjs.
    // Для ЛЮБОГО обычного теста (не делегированного, или делегированного не
    // психосилой) это null — applyOnTargetFailConditions тогда не звана вовсе.
    onFailItemUuid = null,
    headerAbbr = null, targetLabel = null, withSceneTarget = true,
    // defaultKind/extendedPreset (wdbc-nysl) — панель «Расширенные тесты»
    // открывает этот же диалог сразу на Виде «Расширенный» с сохранённым
    // названием/целью, а не «Обычный», как при обычном клике по Навыку.
    defaultKind = "base", extendedPreset = null
  } = {}) {
    // Немота — Общительность 0 от урона (wdbc-x1nz.2.83): «теряет способность
    // общаться», тесты на Общительности недоступны.
    if (defaultChar === "fel" && this.actor.system?.conditions?.mute)
      return ui.notifications.warn(`${this.actor.name}: Немота (Общительность 0 от урона) — не может общаться.`);
    // Ярость (Frenzy): «автоматически проваливая все тесты на социальные взаимодействия, кроме
    // Запугивания» — карточка вместо диалога и броска; Холодная Ярость говорить разрешает.
    // Общительность без Навыка считается социальной, кроме групповых Навыков (там char — не признак).
    // Проверка синхронная: лишний await на обычном пути сдвинул бы открытие диалога на тик.
    const rageSocial = { skill: rollContext?.skill ?? null, char: rollContext?.group ? null : defaultChar, label };
    if (rageSocialAutoFail(this.actor, rageSocial)) {
      await rageSocialRefusal(this.actor, rageSocial);
      await this._maybePostOpposedComparison(opposedRequest, { label, skillKey: rageSocial.skill, charKey: defaultChar, rageAutoFail: true });
      return;
    }
    // Логис: ответ на чужой тест — соперник известен, его поправки видны и в окне, и в броске (rules/logis-phase2.mjs).
    const logisInitiator = opposedRequest?.initiatorUuid ? (globalThis.fromUuidSync?.(opposedRequest.initiatorUuid) ?? null) : null;
    if (logisInitiator) rollContext = { ...(rollContext ?? {}), logisOpponent: logisInitiator.actor ?? logisInitiator,
      logisPhysical: opposedRequest.psychic ? false : opposedRequest.initiatorSide?.physical !== false,
      logisPenalty: Number(opposedRequest.initiatorSide?.logisPenalty) || 0 };
    const result = await this._showSkillRollDialog(label, baseTotal, defaultChar, hideCharSelect,
      rollContext, defaultKind, { effectTargetActor, opposedRequest, presetModifier, extendedPreset });
    if (!result) return;
    const { target, modifier, difficulty = 0, combined, extended, opposed, opposedAuto,
             opposedSelected = false, opposedSafeSelected = false,
             assistCount = 0, reroll = null, confirmPick = false, checkedRuleIds = [] } = result;
    // Делегированный тест (wdbc-uez7): эффект/последствия — на effectTargetActor
    // (тот, за кого просили), сам бросок и его штрафы за состояние тела/снаряжения
    // (Усталость/Марш/Броня/Перевес) — на this.actor (кто физически бросает).
    const effectActor = effectTargetActor ?? this.actor;
    const skillKey = rollContext?.skill ?? null;
    // Усиление (core-10 п.3): Очки списываются в момент броска; не хватило — броска нет.
    if (result.infamyBoost) {
      const paid = await spendInfamyBoost(this.actor, result.infamyBoost, { test: { label, skillKey: rollContext?.skill ?? null } });
      if (!paid) return;
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<div class="wh-roll-result"><div class="roll-threshold">⚜ Усиление: ${result.infamyBoost} Очк. Бесчестия — +${paid.bonus} к тесту «${esc(label)}» (осталось ${paid.poolValue}).</div></div>` });
    }
    // Характеристика броска — та, что стоит в «Бросок с:» на момент нажатия
    // кнопки. Тест Характеристики раньше читал её из параметра и переключатель
    // игнорировал: Цель менялась, а Усталость и снятый шлем считались по
    // прежней характеристике.
    const charKey = hideCharSelect ? defaultChar : (result.charKey ?? defaultChar);
    const sceneTarget = withSceneTarget ? ([...(game.user?.targets ?? [])][0]?.actor ?? null) : null;

    // Ситуативные штрафы состояния тела и снаряжения (Усталость, Марш, снятый
    // шлем, выключенная броня, Перевес) — из реестра правил, тем же списком,
    // что диалог показал строками. Контекст собирается так же, как в диалоге
    // (_showSkillRollDialog выше): разойдись эти два места, показанный Порог не
    // сошёлся бы с брошенным.
    // Фракция собеседника, выбранная в окне (Sahara task-240a): тот же ctx.socialFaction, что видел диалог.
    const autoCtxBase = { kind: "skill", targetActor: sceneTarget, ...(rollContext || {}), char: charKey };
    const autoCtx = withSense(result.socialFaction ? withSocialFaction(autoCtxBase, result.socialFaction) : autoCtxBase, result.sense);
    if (isMoraleOpposedSkill(skillKey)) autoCtx.morale = true;
    const autoResolved = resolveTest({ actor: this.actor, ...autoCtx });
    // Логис Рутина — «перед любым тестом, кроме Расширенных».
    const autoMods = extended ? autoResolved.autoMods.filter(m => m.ruleId !== LOGIS_ROUTINE_RULE) : autoResolved.autoMods;
    if (autoMods.length < autoResolved.autoMods.length) ui.notifications?.info("Логис Рутина не действует на Расширенный тест — бонус остаётся на следующий.");
    // Логарифм Определённости: автоуспех с 3 Успехами за вложенный ЛД, цели −5 за ЛД.
    const logisTarget = logisTestTarget(this.actor, autoCtx);
    const logisSpend = extended ? 0 : logisLogarithmSpend(this.actor, logisTarget);
    const logisMod = logisPenalty(logisSpend);

    // Мод препаратов уже входит в target (через char.total -> итог навыка)
    const baseEff = target + modifier + difficulty + autoModsTotal(autoMods);
    // Уравнитель / The Equalizer (wdbc-1rno.1, вторая половина Дара,
    // rules/item-rules.mjs::opposedTargetRerollRules): «противник выступает
    // атакующим во встречном тесте, и его базовая Характеристика выше» —
    // если это Я атакую/оппонирую носителя Дара (targetActor на сцене) и
    // МОЯ базовая Характеристика этого теста выше его, ОН навязывает МНЕ
    // переброс на МОЁМ броске, без спроса, старше и выбора игрока, и общего
    // Кубика. Тот же приоритет «внешнее навязывание важнее своего», что уже
    // есть в sheets/attack/dialog.mjs — там же лежит единственный прежде
    // существовавший путь принудительного применения who:"opponent" (общий
    // ruleRerollsHtml нарочно фильтрует его из галочек диалога, см.
    // rules/roll-mods.mjs — наказанный сам такую галочку не поставил бы).
    // Гейт по Виду (Встречный, галочка) — RAW ограничивает именно встречным
    // тестом, не любым тестом с целью на сцене. opposedAuto тоже считается
    // Встречным — там просто opposed ещё не заполнен (заполнится ниже,
    // авто-резолвом), но галочка уже стоит.
    const opposedKind = opposedSelected || !!opposedAuto;
    const forcedOpponentReroll = (opposedKind
      ? (autoResolved.rerolls || []).find(r => r.who === "opponent")
      : null) || (autoResolved.rerolls || []).find(r => r.who === "forced");
    // Переброс: бросаем сколько сказано и оставляем один. Какой именно —
    // решает rules/reroll-pick.mjs: на d100 «лучший» это МЕНЬШИЙ, и это знание
    // держится в одном месте, а не переписывается на каждом месте броска.
    // BONE-Head / Костеголов: тест I в свой Ход в бою — Полное действие
    // (combat/bone-head.mjs); ОД не хватает — теста нет. Платит бросающий.
    if (!await payIntTestAction(this.actor, charKey)) return;
    const { roll, rv, rerollNote } = await rollD100WithReroll(forcedOpponentReroll || reroll, { confirmPick, isSuccess: v => v <= baseEff });
    const charAbbr = CHARACTERISTICS[charKey]?.abbr ?? charKey;

    // Авто-встречный тест (wdbc-j814): ручные поля (opposed) в приоритете —
    // галочка их не перезаписывает, если что-то уже вписано вручную.
    let finalOpposed = opposed;
    let opposedOpponent = null;
    if (!finalOpposed && opposedAuto) {
      const auto = await this._resolveOpposedAuto(opposedAuto, { skillKey, charKey, logisMod });
      finalOpposed = auto.opposed;
      opposedOpponent = auto.opponentActor;
    }
    const opponentSide = opposedSide(skillKey, charKey, { counterChar: opposedAuto?.counterChar });
    const opponentVsNote = (opposedAuto && opponentSide.paired)
      ? `<div class="roll-dlg-note">Соперник отвечает: ${esc(opponentSide.label)}</div>` : "";
    const pendingOpponentNote = (opposedOpponent
      ? `<div class="roll-dlg-note">⏳ Ждём встречный бросок игрока «${esc(opposedOpponent.name)}»…</div>` : "") + opponentVsNote;

    // Столбец Б Комбинированного (стр. 25, wdbc-y9i8): диалог отдаёт «сырые»
    // Цель/Модификатор/Сложность второго Навыка — ситуативные авто-штрафы
    // состояния тела/снаряжения (Усталость/Марш/шлем/броня/Перевес) досчитываем
    // здесь ЖЕ, тем же resolveTest, каким выше посчитан autoMods столбца А:
    // разойдись эти два пути, показанный «второй Предел» не сошёлся бы с тем,
    // что реально ушло бы в сравнение min(А,Б).
    let combinedForOutcome = combined;
    if (combined) {
      const bCtx = { kind: "skill", targetActor: sceneTarget, char: combined.charKey || defaultChar,
                     skill: combined.skillKey ?? undefined,
                     ...(result.socialFaction ? { socialFaction: result.socialFaction } : {}),
                     ...(result.sense ? { sense: result.sense } : {}) };
      if (isMoraleOpposedSkill(combined.skillKey)) bCtx.morale = true;
      const bAutoResolved = resolveTest({ actor: this.actor, ...bCtx });
      const bEff = combined.target + combined.modifier + combined.difficulty + autoModsTotal(bAutoResolved.autoMods);
      combinedForOutcome = { target: bEff, label: combined.label, charKey: combined.charKey, assistCount: combined.assistCount };
    }
    // Acrobatics в полёте (стр. 30, core-12-m п.11.1): Комбинированный с Operate
    // (Aeronautica)(A) теми же модификаторами — сам, если игрок не выбрал свой.
    if (!combinedForOutcome && skillKey === "acrobatics") {
      const { flightCombinedDodge } = await import("../rules/flight-combined.mjs");
      const ag = Number(this.actor.system?.characteristics?.ag?.total) || 0;
      const acroRank = (Number(this.actor.system?.skills?.acrobatics?.total) || ag) - ag;
      const fc = flightCombinedDodge(this.actor, { threshold: baseEff, rankBonus: acroRank });
      if (fc) combinedForOutcome = { target: fc.aero, label: "Operate (Aeronautica) — в полёте", charKey: "ag" };
    }

    // Галочка «автоуспех» (эффект autoSuccess — Зверь: Survival в родном
    // биоме, 19.11.2026): условие подтвердил игрок, бросок засчитан успешным.
    const autoSuccess = autoSuccessChecked(autoResolved.mods, checkedRuleIds);
    // Галочка «Успехи ×N» (эффект successMul — Кортекс Малагры, 20.11.2026).
    const successMul = successMulChecked(autoResolved.mods, checkedRuleIds);
    // Галочка «+N Успехов» (эффект successAdd — Тактика Террора, 29.11.2026).
    const successAddPick = successAddChecked(autoResolved.mods, checkedRuleIds);
    // Строитель Мостов / Прозелит (Ветеран): дубль при обращении — Успехи ×2 или Провал → 1 Успех.
    const vetDouble = socialDouble(reroll, rv, { success: testOutcome(rv, baseEff).success });
    const outcome = await resolveKindOutcome(effectActor, {
      baseEff, rv, combined: combinedForOutcome, extended, opposed: finalOpposed,
      opposedSelected: opposedKind, opposedSafeSelected, autoSuccess: autoSuccess || !!vetDouble?.autoSuccess || !!logisSpend,
      autoFail: autoFailChecked(autoResolved.mods, checkedRuleIds),
      fixedDeg: logisSpend ? 3 * logisSpend : null,
      successMul: successMul * (vetDouble?.mul ?? 1), successAdd: successAddPick.add,
      // group/specialty (wdbc-1rno.22): групповой Навык приходит без skill
      // (onSkillRoll) — без них исход теста принимал бросок Навигации/Ремесла
      // за тест Характеристики (Инфернальная Воля: «любой тест Навыка»).
      // sense: выбранное в окне Чувство — без него Оглохший + Слух не получал автопровал.
      ctx: withSense({ actor: effectActor, kind: "skill", char: charKey, skill: skillKey ?? undefined,
             group: rollContext?.group || undefined, specialty: rollContext?.specialty || undefined,
             morale: isMoraleOpposedSkill(skillKey),
             // Латы Чародея (rules/bronenosets-talents.mjs): исходу нужен тег «против психосилы».
             ...(rollContext?.psychicThreat ? { psychicThreat: true } : {}),
             ...(withSceneTarget ? { targetActor: sceneTarget } : {}) }, result.sense)
    });
    if (isMoraleOpposedSkill(skillKey)) {
      await applyLordOfExoditesFailPenalty(this.actor, {
        dof: outcome.success ? 0 : outcome.deg, usedReroll: !!reroll
      });
    }
    // Ассистенты добавляют степень только к успеху — см. rules/assists.mjs.
    // combinedAssistCount (wdbc-y9i8) — на Комбинированном у второго столбца
    // свой пул Ассистентов; степень получает бонус от того столбца, чей
    // Предел реально используется (см. kind-outcome.mjs), не обоих сразу.
    const effectiveAssistCount = (combined && outcome.combinedAssistCount != null)
      ? outcome.combinedAssistCount : assistCount;
    // Потолок Успехов (BONE-Head Огрина, successDegMax) режет ИТОГ — в т.ч.
    // степень от Ассистентов: книга «не больше 1 Успеха» не делает исключений.
    // Таланты Внимательности (rules/awareness-talents.mjs): отмеченные галочки
    // Аналитического Взгляда (×2), Воролова и Службы Безопасности меняют Успехи
    // теста ДО Ассистентов.
    const awarenessDeg = skillKey === "awareness"
      ? awarenessTalentDegrees(effectActor, { checkedRuleIds, success: outcome.success, deg: outcome.deg, charKey })
      : { deg: outcome.deg, lines: [] };
    const assisted = assistDegrees(awarenessDeg.deg, effectiveAssistCount, outcome.success);
    const deg      = outcome.degCap != null ? Math.min(outcome.degCap, assisted) : assisted;
    // Мастерство: Ассистенты дотянули степень до 5+ уже после расчёта исхода —
    // строку крита дорисовываем здесь (сам исход её не видел) и запускаем
    // скрипты «по Крит. Успеху» (62-3093 п.3) — всё в applyAssistedMasteryCrit.
    const masteryAssistCrit = await applyAssistedMasteryCrit(effectActor, outcome,
      { skill: skillKey ?? "", group: rollContext?.group ?? "", specialty: rollContext?.specialty ?? "" }, deg);
    const outcomeHtml = outcome.success
      ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
      : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`;
    // Метки после успеха (successAdd.markFlag): «Храм Ужаса» Братства Ночи —
    // ужасающая местность держится столько дней, сколько Успехов (rules/terror-ground.mjs).
    if (outcome.success && successAddPick.marks.length) {
      const { terrorGroundFlag } = await import("../rules/terror-ground.mjs");
      for (const mark of successAddPick.marks) {
        if (mark === "terrorGround") await effectActor.setFlag("warhammer-dbc", "terrorGround",
          terrorGroundFlag(deg, Number(game.time?.worldTime) || 0, canvas?.scene?.id ?? ""));
      }
    }

    // onTargetFail (wdbc-tqfj): цель ПРОВАЛИЛА делегированный тест
    // Сопротивления психосилы — наложить её же Состояние(я), если предмет-
    // источник несёт такую запись (живьём, см. rules/on-target-fail.mjs).
    // На успехе цели — не звать вовсе, книга ничего не накладывает.
    let onFailNote = "";
    // Встречный тест сопротивления психосиле (core-5 п.1): Состояние ложится,
    // когда цель ПРОИГРАЛА сравнение с Успехами псайкера, а не только провалила свой тест.
    const lostBy = opposedRequest && onFailItemUuid
      ? resolveOpposed(opposedRequest.initiatorSide, { deg: outcome.deg, success: outcome.success, threshold: baseEff,
          unnatural: !opposedRequest.plague && hasUnnaturalCharacteristic(this.actor, charKey) }) : null;
    const targetLost = lostBy ? lostBy.winner === "mine" : !outcome.success;
    if (targetLost && onFailItemUuid) {
      const applied = await applyOnTargetFailConditions(onFailItemUuid, effectActor);
      if (applied.length) {
        onFailNote = `<div class="roll-threshold">${applied.map(a =>
          a.applied ? `Состояние наложено: <b>${esc(a.label)}</b>`
            : a.resisted ? esc(a.note) : `Иммунитет — <b>${esc(a.label)}</b> не наложено`
        ).join("<br/>")}</div>`;
      }
      // «Хвост» силы по проигравшему (Хор Хворей, Дар Хаоса, Самовозгорание, Безумие).
      const { psyResistLost } = await import("../combat/psy-tails-cast.mjs");
      onFailNote += await psyResistLost(effectActor, onFailItemUuid, lostBy ? lostBy.margin : outcome.deg, opposedRequest?.initiatorSide);
    }
    const modStr   = modifier !== 0 ? ` ${modifier >= 0 ? "+" : ""}${modifier}` : "";
    // Подпись характеристики в шапке: если игрок переключил «Бросок с:»,
    // показываем ту, которой бросили, а не ту, с которой открывали диалог.
    const shownAbbr = headerAbbr == null ? null : (charKey === defaultChar ? headerAbbr : charAbbr);

    // Карточка — общим сборщиком (wdbc-kuun). Порядок строк у неё тот же, что
    // был здесь руками: шапка, Порог, свои строки, бросок, переброс, крит,
    // исход, свои блоки.
    //
    // Порог — общей плашкой rollStatLine (wdbc-fyvv): это самый частый бросок
    // за столом, и он же переходит на тот же вид Бросок/Режим/Порог, что и
    // остальные тесты. Слагаемые (модификатор, Сложность, ситуативные штрафы
    // состояния тела/снаряжения из autoMods) уходят в подсказку ячейки Порога.
    await postTestCard(this.actor, {
      title: `${shownAbbr ? `${shownAbbr} — ` : ""}${label}${outcome.kindLabel ? ` · ${outcome.kindLabel}` : ""}${effectTargetActor ? ` — за ${esc(effectTargetActor.name)}` : ""}`,
      threshold: rollStatLine({
        label: targetLabel ?? charAbbr, base: target,
        parts: [
          modStr.trim(),
          difficulty !== 0 ? `${difficulty >= 0 ? "+" : ""}${difficulty} (📊 Сложность)` : "",
          ...autoMods.map(m => `${m.value >= 0 ? "+" : "−"} ${Math.abs(m.value)} (${m.label})`)
        ].filter(Boolean),
        threshold: baseEff, rv
      }),
      lines: [
        outcome.combinedLine,
        outcome.unnaturalLine,
        ...awarenessDeg.lines.map(l => `<div class="roll-threshold">${esc(l)}</div>`),
        outcome.personalAdaptationLine,
        logisSpend ? `<div class="roll-threshold">🧮 Логарифм Определённости: автоуспех, 3×${logisSpend} ЛД = ${3 * logisSpend} Успех.; цели ${logisMod} на Избегания и встречные.</div>` : "",
        assistCount ? `<div class="roll-threshold">🤝 Ассистенты: <b>${assistCount}</b> (+${assistThresholdBonus(assistCount)} к порогу${(outcome.success && effectiveAssistCount === assistCount) ? `, +${assistCount} к степени` : ""})</div>` : ""
      ],
      rerollNote, critLine: outcome.critLine + masteryAssistCrit, outcome: outcomeHtml,
      sections: [outcome.extendedLine, outcome.opposedLine, pendingOpponentNote, onFailNote,
        // Провал → Очко Бесчестия → Успех на 1 Успех (Змеиный Язык и т.п.,
        // rules/infamy-fail-success.mjs) — кнопка только у Черт, покрывающих
        // ЭТОТ тест; на успехе пусто.
        infamyFailSuccessButtonsHtml(effectActor, { skill: skillKey ?? undefined, char: charKey, success: outcome.success, testLabel: label }),
        // Ас Оператор: −A.b Провалов на тесте Вождения за Очко Бесчестия.
        aceOperatorSkillButtonHtml(effectActor, { skill: skillKey ?? "", group: rollContext?.group ?? "", success: outcome.success, deg, label })]
    }, {
      rolls: [roll],
      // Что за тест и чем кончился — меню Очков на карточке (hooks.mjs)
      // предлагает по нему трату после броска (Хирургия Легиона: провал
      // Medicae / For.Lore (Astartes Implants) → успех с 1 Успехом).
      flags: { "warhammer-dbc": { skillTest: {
        skill: skillKey ?? "", group: rollContext?.group ?? "", specialty: rollContext?.specialty ?? "",
        label, success: !!outcome.success,
        // Для меню Очков: Мастерство (автоуспех: Характеристика, поправки не
        // хуже +0, уже набранные Успехи) и За Гранью Человека (Характеристика).
        char: charKey, mod: baseEff - target, deg
      },
      // Объект теста для чудес Логис (combat/logis-phase2.mjs); Расширенный тест меток не тратит.
      logisTarget, ...(extended ? { [LOGIS_CARD_SKIP]: true } : {}),
      // Откат последствий провала (Шок Инфернальной Воли, Ступор Гипно-Шрамов): если провал позже засчитают
      // успехом — переброс за Очко, «+10», Бесчестие, Хирургия Легиона, Мастерство, — hooks.mjs снимает их
      // (rules/fail-undo.mjs, task-e30b).
      ...(outcome.failUndo ? { failUndo: cardFailUndo(effectActor, outcome.failUndo) } : {}) } }
    });

    // Гололит (rules/situational.mjs::hololithBriefingBonus): подготовленный
    // брифинг тратится на СЛЕДУЮЩИЙ тест Command, каким бы он ни вышел —
    // успех тоже расходует подготовку (тот же принцип, что у прочих
    // «тратится по факту теста» состояний этого файла).
    if (skillKey === "command") await clearHololithBriefing(this.actor);
    // Предусмотрительность (rules/situational.mjs::foresightBonus): +10 уходит в
    // СЛЕДУЮЩИЙ тест I и тратится им, каким бы он ни вышел.
    if (String(charKey ?? "").toLowerCase() === "int") await clearForesight(this.actor);
    // Предатель (apps/talent-actions.mjs): +20/+10 уходит в следующий тест Inf.
    if (String(charKey ?? "").toLowerCase() === "inf") await clearBetrayerBonus(this.actor);

    if (opposedOpponent) {
      await this._sendOpposedRequest(opposedOpponent, {
        label, safe: finalOpposed?.safe, testKind: opponentSide.testKind,
        skillKey: opponentSide.skillKey, charKey: opponentSide.charKey, initiatorCharKey: charKey,
        hideCharSelect: opponentSide.paired ? true : hideCharSelect,
        baseEff, rv, outcome, logisMod
      });
    }
    await this._maybePostOpposedComparison(opposedRequest, { label, baseEff, rv, outcome, skillKey, charKey });
    // Наследие Излишеств, Оружие Наследия (wdbc-1rno.35, стр. 427): риск был
    // взят ИМЕННО на этом броске (галочка legacyExcess.charBonus среди
    // отмеченных, см. checkedRuleIds выше) И тест провален → каскад W+0/Порча
    // (combat/legacy-weapon-excess.mjs). Эффект — на actor'а, что бросал
    // (effectActor), не обязательно на владельца листа при делегированном тесте.
    if (!outcome.success && checkedRuleIds.includes(EXCESS_LEGACY_RULE_ID)) {
      await rollExcessLegacyRiskTest(effectActor);
    }
    // Возврат исхода (wdbc-1rno.2): раньше _runTest ничего не возвращал —
    // ни один существующий вызывающий код это значение не читал (проверено
    // grep'ом), поэтому добавление return здесь ничего не ломает. Нужен
    // Ноосферному Сканированию (module/sheets/tabs/tech.mjs::rollTechScan) —
    // единственному текущему потребителю, который должен узнать про Успех,
    // чтобы отметить персистентное засечение Незримых атак.
    // rv/threshold — Пси-чутьё сохраняет бросок для засечения манифестаций (rules/unseen-attack.mjs).
    return { success: outcome.success, deg, rv, threshold: outcome.eff };
  }

  // -- Бросок навыка ---------------------------------------------------------

  async _rollSkill(label, baseTotal, defaultChar, rollContext = null, {
    effectTargetActor = null, opposedRequest = null, defaultKind = "base", extendedPreset = null
  } = {}) {
    return this._runTest(label, baseTotal, defaultChar, { rollContext, effectTargetActor, opposedRequest, defaultKind, extendedPreset });
  }

  /** Расчёт и применение лечения к пациенту + сообщение в чат. */
  async _applyHealing(patient, { mode, care, mod, bonus }) {
    return applyHealing(this.actor, patient, { mode, care, mod, bonus });
  }

  /** Краткое сообщение о Боли в чат. */
  async _painChatMsg(text) {
    return painChatMsg(this.actor, text);
  }

  // -- Бросок характеристики -------------------------------------------------

  /**
   * `abbr` — подпись характеристики в шапке карточки. Если игрок переключил
   * «Бросок с:», подпись берётся у фактической характеристики броска, а не у
   * той, с которой диалог открывали.
   */
  async _rollCharacteristic(label, abbr, threshold, charKey, hideCharSelect = false, {
    effectTargetActor = null, opposedRequest = null, presetModifier = 0, onFailItemUuid = null,
    defaultKind = "base", extendedPreset = null, rollContext = null
  } = {}) {
    return this._runTest(label, threshold, charKey, {
      hideCharSelect, effectTargetActor, opposedRequest, presetModifier, onFailItemUuid, defaultKind, extendedPreset,
      // rollContext — теги теста для сбора правил (psychicThreat у сопротивления психосиле).
      rollContext,
      headerAbbr: abbr, targetLabel: "Цель",
      // Тест Характеристики не клал цель сцены в контекст исхода, тест Навыка
      // клал. Не выравниваем заодно с объединением: правила с условием по цели
      // начали бы срабатывать на тестах характеристик, а это другое число за
      // столом и отдельное решение (заведено отдельной задачей).
      withSceneTarget: false
    });
  }

  _degWord(n) { return _degWord(n); }

  // ══════════════════════════════════════════════════════════════════════════
  // ── ПСАЙКАНА
  // ══════════════════════════════════════════════════════════════════════════

  _resolvePsyCastAttr(sys) {
    return resolvePsyCastAttr(this.actor, sys);
  }

  _showManifestDialog(item) {
    return showManifestDialog(this.actor, item);
  }

  _wirePsyManifestPreview(html, meta) {
    return wirePsyManifestPreview(html, meta);
  }

  async _executePsychotest(item, opts) {
    return executePsychotest(this.actor, item, opts);
  }

  _rollPsyniscience() {
    return rollPsyniscience(this.actor, (label, target, charKey, opts) => this._rollSkill(label, target, charKey, opts));
  }

  /** Тест W + PR×5 (для Пси-капюшона и Выжигания Души). */
  async _rollPsyWpTest(label, note) {
    return rollPsyWpTest(this.actor, label, note);
  }

  /** Применение Силы навигатора: простой тест характеристики (без Феноменов/Прорывов). */
  async _activateNavigatorPower(item) {
    return activateNavigatorPower(this.actor, item);
  }

  /** Активация Техночуда: Когниция + Энергия + тест Tech-Use (Ментальное) + урон. */
  async _activateTechMiracle(item) {
    return activateTechMiracle(this.actor, item);
  }

  // ── Генерация Когниции/Энергии от имплантов Кибернетики Механикум ──────────
  async _techGenResource(item, opts) {
    return techGenResource(this.actor, item, opts);
  }

}

