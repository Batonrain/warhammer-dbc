// module/rules/character.mjs
// ════════════════════════════════════════════════════════════════════════════
//  АГРЕГАЦИЯ ПЕРСОНАЖА/NPC (Персонаж/Демон/Принц Демона/Миньон) — Характеристики
//  (total/bonus/breakdown), Навыки, Броня (по локациям, свойства, поля), Вес/
//  Ношение, Опыт, Движение/Инициатива, Пси-Рейтинг, а также авто-эффекты от
//  Черт/Талантов/Имплантов/Наркотиков/Одержимости/Путей Аэльдари/Гемункула.
//  Вызывается напрямую из documents/actor.mjs (prepareDerivedData, ветка после
//  Корабля/Техники/Звёздной системы/Орды/Отряда/Формирования — не через
//  this._prepareXData, как те пять: часть тестов вызывает prepareDerivedData
//  через .call({ type, system, items, … }) на голом объекте без цепочки
//  прототипов). Вынесена из монолита prepareDerivedData (wdbc-yo4n продолжение:
//  пять структурных типов уже были вынесены, этот — самый крупный и последний).
// ════════════════════════════════════════════════════════════════════════════

import { carriageItemIds } from "./launcher-mods.mjs";
import { cycleFreeCost } from "./psy-cycle.mjs";
import { aetherVeinsSustainRelief } from "./psyker.mjs";
import { geneseedWoundsMods } from "./legion-geneseed.mjs";
import { infamyXpSpent } from "./infamy-purchase.mjs";
import { IMPROVEMENT_BONUS, IMPROVEMENTS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { AP_LOCATIONS } from "../constants/effect-keys.mjs";
import { naturalMachineOverlap } from "./natural-machine-armour.mjs";
import { HAEM_STAGES, isHaemonculus } from "../constants/haemonculus.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }   from "../constants/skills.mjs";
import { carryRow }                        from "../helpers/utils.mjs";
import { getArmorModEffects, armorModApForLocation, armorAgilityCap,
         disabledArmourOverloadTier, disabledArmourWeight } from "../combat/armor-mods.mjs";
import { inventoryOverloadTier } from "./encumbrance.mjs";
import { shieldCoverageByLocation } from "../combat/hand-shield.mjs";
import { resolveArmorProps, aggregateArmorAuto, mergeArmorLocFlags, emptyArmorLocFlags } from "../combat/armor-properties.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { fieldModeEffects } from "../constants/drukhari-armor-fields.mjs";
import { cloneFieldTier } from "../constants/drukhari-gear.mjs";
import { classifyImplant } from "../constants/body-map.mjs";
import { implantMech, ironModForQuality } from "../constants/implant-mechanics.mjs";
import { readEnvForScene } from "../constants/scene-nexus.mjs";
import { computePathPassives } from "../constants/aeldari-paths.mjs";
import { manifestProfile } from "../constants/possession.mjs";
import { vitalCharMods, vitalEffectiveStage, vitalStageTime, VITAL_TIME_FIELD } from "../constants/vitals.mjs";
import { fatigueLockTotal } from "./fatigue-locks.mjs";

/** Потолок Характеристики (кроме Inf), core-12-m п.2. */
export const CHAR_CAP = 100;
import { raceMatches } from "./race.mjs";
import { thresholdTable } from "./corruption-thresholds.mjs";
import { hasMechanicusImplants } from "./archmagos-talents.mjs";
import { subraceEntries } from "../apps/race-library.mjs";
import { isFeatureEnabled } from "../constants/features.mjs";
import { HOMEWORLD_BY_KEY } from "../constants/homeworlds.mjs";
import { readAllMirrors } from "./condition-mirrors.mjs";
import { zeroedKeys, ZERO_EFFECTS, charLossTotals } from "./char-loss.mjs";
import { placeboNow } from "./medic-chemistry.mjs";
import { derivedLimbLossConditions } from "./limb-loss.mjs";
import { PA_TABLES } from "../constants/power-armour-lore.mjs";
import { sanityMax, madnessLevels, sarcophagusCharDelta, DREADNOUGHT_PILOT_FLAG,
         SARCOPHAGUS, sarcophagusWarpWounds, sarcophagusHelplessNow } from "./dreadnought.mjs";
import { hasRuleFlag } from "./flags.mjs";
import { gracefulGiantPenaltyReduction } from "./terminator-armour.mjs";
import { MUTATIONS_AS_ASTARTES, sleepGraceDays } from "./squat-traits.mjs";
import { ORDER_REJECTS_BIONICS, rejectedImplants, bionicsRejection } from "./aversion-to-order.mjs";
import { invalidateRulesCacheFor } from "./collect.mjs";
import { runeMax } from "./sigillite-runes.mjs";
import { trophyMax } from "./trophy-points.mjs";
import { spliceExtraAdaptations, fastLearnerWithAdaptations } from "./splice-adaptations.mjs";
import { itemHasName, giftNamesOf, canManifestPossession } from "./predicates.mjs";
import { applyParasiteFusion, fusedParasite, fuseParasiteCharacteristic } from "./parasite-trait.mjs";
import { woundLevel } from "./wound-tier.mjs";
import { rageCharBonus, woundedBeastBonus } from "./rage.mjs";
import { woundsMaxMods as runtWoundsMaxMods } from "./runt.mjs";
import { frameWoundsMods, frameAbsorbTbMod } from "./frames.mjs";
import { soundConstitutionWoundsMods, hasResilienceTalent, armourMongerBonus } from "./resilience-talents.mjs";
import { prepareFinalPools } from "./character/final-pools.mjs";
import { prepareMovementDerived } from "./character/movement.mjs";
import { prepareArmourDerived } from "./character/armour.mjs";
import { armourTrainingPenaltyReduction } from "./armour-training.mjs";
import { sharedFormationInitBonus } from "./combat-formation.mjs";
import { isBeyondHuman, beyondHumanCharKey, BEYOND_HUMAN_UNNATURAL } from "./beyond-human.mjs";
import { eliteTalentUnnatural } from "./elite-talent-rewards.mjs";
import { LIMITED_LIFT_CAPABILITY, flightStrengthBonus, limitedLiftStatus } from "./limited-lift.mjs";
import { woundSustainSplit } from "./wound-in-reality.mjs";
import { applyAlacritySkills } from "./wild-psyker-talents.mjs";
import { mirrorSoulCost } from "./archmagus-talents.mjs";
import { brotherhoodSustainCost } from "./kenetai-talents.mjs";
import { creatureSustainExtra } from "./psy-creatures.mjs";
import { quadrupedMultiplier } from "./quadruped.mjs";
import { diseaseStageBonuses, diseaseStageCaps } from "./disease-escalation.mjs";
import { zombieHalfChars, zombieNoSkills, halfUp } from "./plague-zombie.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { daemonHeldCharBonus, daemonHeldFear } from "./daemon-weapon-props.mjs";
import { bonelessUnnaturalSCut } from "./boneless.mjs";
import { cogitorCarryMultiplier } from "./cogitor-accel.mjs";
import { THIRST_UNNATURAL_FLAG, THIRST_CHARS, thirstUnnaturalBonus, battleFormCharBonus } from "./vampire-thirst.mjs";
import { symbiosisXpSpent } from "./twin-spirit.mjs";
import { hypnoXpSpent } from "./cognitae-talents.mjs";
import { isCagedDaemon } from "./warpsmith.mjs";
import { pincerArmourByArm } from "./possession-weapon-gifts.mjs";

/**
 * Именованный вклад предметов-носителей Механики (Архетип/Раса/Субраса/
 * Элитный архетип/Предсказание/Происхождение и любой другой предмет со
 * вкладкой МЕХАНИКА) в ЗНАЧЕНИЕ характеристики — по предмету, а не общей
 * суммой totalFx: тултип ИТОГО (см. блок «Характеристики» ниже) обязан
 * показывать источник, а не только итоговую цифру. Читает то же самое поле
 * (fx.system.changes на embedded ActiveEffect предмета-носителя), что и
 * сводка вкладки «Эффекты» самого предмета (item-sheet.mjs, summarizeEffectChanges).
 * kind:"characteristic" пишет только "add"/"subtract" (см. OP_OPTIONS в
 * apps/mechanics.mjs — умножение там бессмысленно, надбавка копится с нуля).
 */
function characteristicMechContrib(actor, charKey) {
  const targetKey = `system.characteristics.${charKey}.totalFx`;
  const out = [];
  for (const item of actor.items) {
    let sum = 0;
    for (const fx of item.effects ?? []) {
      if (fx.disabled) continue;
      for (const c of fx.system?.changes ?? []) {
        if (c.key !== targetKey) continue;
        sum += c.type === "subtract" ? -(Number(c.value) || 0) : (Number(c.value) || 0);
      }
    }
    if (sum) out.push({ label: item.name, value: sum });
  }
  return out;
}

// Пороги Мутации (корбук, VII. БЕСЧЕСТИЕ И ПОРЧА, стр. 440-441): при
// достижении каждого порога персонаж бросает по таблице Мутаций/Даров.
// Таблицы — rules/corruption-thresholds.mjs: Люди 10/20/40/60/80, Механикум
// (с Имплантами Механикум — opts.mechanicus, rules/archmagos-talents.mjs::
// hasMechanicusImplants, core-10 п.5) 10/30/50/70/90, Астартес 10/30/60/90.
// Лоялисты-Астартес игнорируют первые 2 порога и начинают тестировать только
// с Cor 60 — учтено через system.alignment==="loyalist".

/**
 * Ближайший непройденный Порог Мутации, или null, если все уже пройдены (Cor 100 — не мутация, а Возвышение/Отродье).
 * opts.asAstartes — возможность mutations.asAstartes актора (Крепкий как Камень
 * Сквата, rules/squat-traits.mjs); спрашивает вызывающий: здесь только system.
 */
/**
 * Таблица порогов мутации этого персонажа — одна функция для панели ПОРЧА,
 * Тёмного Апостола и карточек порогов (combat/corruption-thresholds.mjs).
 * Лоялисты-Астартес — только пороги от Cor 60.
 */
export function mutationThresholdTable(system, { asAstartes: byCapability = false, mechanicus = false } = {}) {
  const astartes = raceMatches(system, "astartes");
  const asAstartes = astartes || byCapability || !!subraceEntries()[system?.subrace || ""]?.mutationsAsAstartes;
  const table = thresholdTable({ astartes: asAstartes, mechanicus });
  return astartes && system?.alignment === "loyalist" ? table.filter(t => t >= 60) : table;
}

export function nextMutationThreshold(system, { asAstartes: byCapability = false, mechanicus = false } = {}) {
  const cor = Number(system?.corruption?.value) || 0;
  return mutationThresholdTable(system, { asAstartes: byCapability, mechanicus }).find(t => t > cor) ?? null;
}

/**
 * Производные данные Персонажа/NPC. Мутирует system.* (характеристики,
 * навыки, броня, движение, опыт, пси и т.д.) по данным actor.items.
 *
 * @param {object} actor  сам актор (для actor.items/actor.type/actor.getFlag/actor.token)
 * @param {object} system system актора (мутируется)
 */
export function prepareCharacterDerived(actor, system) {
    const chars  = system.characteristics;

    // Астартес бывают только мужчинами — Телосложение у них принудительно
    // мужское (блок выбора на вкладке «Записи» для этой расы скрыт).
    if (actor.type === "character" && system.race === "astartes") system.bodyType = "male";

    // Защита: списки должны быть массивами (могли стать объектом из-за старого бага ввода)
    if (system.aptitudes && !Array.isArray(system.aptitudes)) {
      system.aptitudes = Object.values(system.aptitudes);
    }
    if (system.advanceTalents && !Array.isArray(system.advanceTalents)) {
      system.advanceTalents = Object.values(system.advanceTalents);
    }
    if (system.paths && !Array.isArray(system.paths)) {
      system.paths = Object.values(system.paths);
    }

    // ── Модификаторы от активных препаратов ────────────────────────────────
    // Пока препарат активен, его модификаторы характеристик применяются прямо
    // к total/bonus (а значит — и к навыкам, боевым порогам, защите).
    // Если запущен пост-эффект — вместо основных применяются модификаторы
    // пост-эффекта.
    const drugCharMods = {};
    for (const item of actor.items) {
      if (item.type !== "drug") continue;
      const ae = item.system.activeEffect;
      if (!ae?.isActive) continue;
      const mods = ae.isAfterEffect
        ? (item.system.afterEffectStatMods || {})
        : (item.system.statMods || {});
      for (const [k, v] of Object.entries(mods)) {
        if (typeof v === "number" && v !== 0) {
          drugCharMods[k] = (drugCharMods[k] || 0) + v;
        }
      }

      // Урон в характеристику пост-эффекта: брошен один раз при запуске
      // пост-эффекта (см. _triggerAfterEffect) и держится, пока он активен.
      if (ae.isAfterEffect && ae.charDamageStat && (ae.charDamageAmount || 0) > 0) {
        const stat = ae.charDamageStat;
        drugCharMods[stat] = (drugCharMods[stat] || 0) - ae.charDamageAmount;
      }

      // «Снижает урон попадания» (specialEffects.reduceDamageOnHit): пока
      // основной эффект активен, плюсуется к system.incomingDamageReduction —
      // тому же полю, что читает конвейер урона (combat/damage.mjs). У
      // пост-эффекта такого поля нет.
      if (!ae.isAfterEffect) {
        const red = Number(item.system.specialEffects?.reduceDamageOnHit) || 0;
        if (red > 0) {
          system.incomingDamageReduction =
            (Number(system.incomingDamageReduction) || 0) + red;
        }
      }
    }
    system.drugCharMods = drugCharMods;

    // Рассечение Реальности (Wrapped in Chaos, субмутация "9") сюда НЕ
    // пишется: зависит от позиций токенов и считается живьём в момент урона
    // (combat/damage.mjs, wdbc-bjy1.3).

    // ── Эффекты от черт (трейтов) ──────────────────────────────────────────
    // Ядро автоматизации: +X к бонусу характеристики (Unnatural), естественная
    // броня (+AP везде), рейтинг Страха, модификатор Размера.
    const traitCharBonus = {};
    const traitCharValueBonus = {}; // обычные плюсы к ЗНАЧЕНИЮ характеристики (не Unnatural)
    let traitArmourAll = 0;
    // Пер-локационная броня от имплантов/черт (напр. Боевые Латы Скитарии 6/7/7/5/5)
    const traitArmorLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
    // Броня-ЗАМЕНА (обобщено в wdbc-dg6 из хардкода под один только Чёрный
    // Панцирь): предмет не добавляет AP к надетой броне, а САМ ЕЙ является —
    // «лучшее из», как у брони/щита, а не складываемая надбавка (в отличие от
    // обычной Естественной Брони traitArmorLoc/fxArmor выше и ниже). Участвует
    // в best(k) ниже per-локационным Math.max, а не суммой.
    //  - Чёрный Панцирь (импланты Астартес): «БЕЗ БРОНИ считается как
    //    нагрудник с АР 4» — только торс. Раньше был заведён как складываемая
    //    запись Конструктора (kind:"armour") и давал +4 АР в торс ПОВЕРХ
    //    силовой брони (wdbc bug-report 2026-08-22).
    //  - Warpforged Plate/Закалённые Варпом Латы (Элитный архетип Варп-Кузнец):
    //    «не может снять доспех, но имеет AP 12/12/12/12» — все шесть локаций.
    //    Раньше предмет нёс запечённый ActiveEffect system.armorBonus.<loc>
    //    "add" +12, который так же складывался с надетой бронёй (wdbc-dg6).
    const armorFloorLoc = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
    let traitFearRating = 0;
    // Вопль (демоническое оружие, стр. 430): «рейтинг Страха 1 (или +1 к текущему)» — после всех источников.
    let daemonScream = 0;
    let traitSizeMod = 0;
    // Размер, который НЕ идёт в SPD (wdbc-w8ws, Absurdly Fat/Абсурдно Толстый:
    // «Размер +1, при этом не влияя на SPD») — отдельный аккумулятор от
    // traitSizeMod выше, который наоборот всегда сдвигает движение (см.
    // калькуляцию size/calcMovement ниже). Входит только в sizeTotal.
    let traitSizeModNoSpd = 0;
    let traitInitMod = 0;
    const beyondHumanSeen = new Set(); // две копии на одну Характеристику не складываются
    let traitSpeedMod = 0;
    // Навыки, у которых Черта/Талант/Имплант ополовинивает штрафы (Конструктор
    // МЕХАНИКА, kind:"testMod" + modValueMode:"halvePenalty") — сам штраф теста
    // остаётся галочкой в диалоге (item-rules.mjs), а вот штраф необученности
    // здесь же, derived-полем skill.total, отдельного диалога для него нет.
    const skillPenaltyHalved = new Set();
    // ── Кибернетика Механикум: авто-автоматизация Техночудес ────────────────
    let implantEnergyMax   = 0;   // +N к максимуму Катушки Потенции (Manipulus и т.п.)
    // Только сам имплант «Катушка Потенции» — база для Катушки Апокрифа (решение владельца 27.10.2026:
    // Мотивные Банки и прочие импланты, поднимающие Катушку, в её максимум не входят).
    let implantCoilEnergyMax = 0;
    let implantCompBonus   = 0;   // лучший бонус к тесту Компенсатора среди имплантов
    const techFocusInstalled = []; // Технофокусы (Железо): {name, quality, mod}
    // Черты, импланты и таланты дают авто-эффекты всегда; психосилы — пока
    // поддерживаются; техночудеса — пока поддерживаются либо пассивные.
    for (const item of actor.items) {
      const t = item.type;
      const isActivePower =
        (t === "psychicPower" && item.system.isSustained) ||
        (t === "techPower" && (item.system.sustained || item.system.miracleType === "passive"));
      // Модификация брони даёт бонусы, если установлена на надетую броню
      const isActiveArmorMod = t === "armorMod" && item.system.installedOn &&
        actor.items.get(item.system.installedOn)?.system?.equipped;
      // Демоническое оружие в руке (стр. 429–433, 8-core п.3): Unnatural A/F и Страх от свойств демона.
      if (t === "weapon") {
        for (const [k, v] of Object.entries(daemonHeldCharBonus(item))) traitCharBonus[k] = (traitCharBonus[k] || 0) + v;
        daemonScream += daemonHeldFear(item);
      }
      // Предмет-Родной мир несёт модификаторы Характеристик своего мира.
      if (t !== "trait" && t !== "implant" && t !== "talent" && t !== "homeworld"
          && !isActivePower && !isActiveArmorMod) continue;
      // Импланты дают эффекты ТОЛЬКО когда хирургически установлены (флаг из окна Хирургеона).
      if (t === "implant" && !item.getFlag("warhammer-dbc", "installed")) continue;
      // «Не работает» — орган на месте (виден на карте тела), но неисправен:
      // его эффекты не считаются, пока GM/игрок не переключит статус обратно.
      if (t === "implant" && item.getFlag("warhammer-dbc", "disabled")) continue;
      if (t === "implant" && (itemHasName(item, "Чёрный Панцирь") || itemHasName(item, "Black Carapace"))) {
        armorFloorLoc.body = Math.max(armorFloorLoc.body, 4);
      }
      // Warpforged Plate/Закалённые Варпом Латы (wdbc-dg6): та же «броня-
      // замена», что Чёрный Панцирь, но на все шесть локаций сразу.
      if (t === "trait" && (itemHasName(item, "Warpforged Plate") || itemHasName(item, "Закалённые Варпом Латы"))) {
        for (const k of Object.keys(armorFloorLoc)) armorFloorLoc[k] = Math.max(armorFloorLoc[k], 12);
      }
      // Бионические конечности: +2 к эффективному Поглощению этой частью тела.
      // Сторона не выбрана (флаг снят) — бонус никуда не начислять: раньше
      // невыбранная сторона молча уходила в "rightArm"/"rightLeg" через
      // тернарник по умолчанию, и снятие галочки Л/П не убирало бонус.
      // kind решает system.category ("bionic-arm"/"bionic-leg") — переименование
      // предмета его больше не сбивает (wdbc-hgua). classifyImplant по имени —
      // фоллбэк только для легаси-копий с общей category "bionic" без подвида.
      const bionicCat = item.system.category;
      if (t === "implant" && (bionicCat === "bionic" || bionicCat === "bionic-arm" || bionicCat === "bionic-leg")) {
        let k;
        if (bionicCat === "bionic-arm") k = "arm";
        else if (bionicCat === "bionic-leg") k = "leg";
        else k = classifyImplant(item.name, item.system.installed, bionicCat)?.kind;
        const side = item.getFlag("warhammer-dbc", "bodySide");
        if (side === "left" || side === "right") {
          if (k === "arm") traitArmorLoc[side === "left" ? "leftArm" : "rightArm"] += 2;
          else if (k === "leg") traitArmorLoc[side === "left" ? "leftLeg" : "rightLeg"] += 2;
        }
      }
      // Роспись механик Техночудес. Числовое (un/val/ap) отсюда ушло раньше
      // (wdbc-cy2): его складывали по ИМЕНИ предмета, мимо эффектов и
      // Конструктора, так что на листе импланта не было ни значения, ни
      // способа поправить. Теперь эти числа лежат в самом предмете (packs-src
      // → system.effects → эффект миграцией, см. migrations/item-effects.mjs)
      // и приходят сюда общей дорогой ниже. У трёх имплантов пака та же
      // надбавка лежала в обоих местах разом, и бонус выходил двойным: Крукс
      // Механикус давал S.b +4.
      // energyMax/compensator/ironFocus читаются в первую очередь со схемы
      // самого предмета (packs-src) — IMPLANT_MECH остаётся ТОЛЬКО фоллбэком
      // для ещё не мигрированных копий: раньше эти три директивы жили
      // единственно в таблице по имени, и переименование импланта в паке молча
      // обнуляло Энергию/Компенсатор/Технофокус (wdbc-9bzv).
      if (t === "implant") {
        const q = item.system.quality || "common";
        const sysEnergy = item.system.energyMax;
        const sysComp = item.system.compensator;
        const hasSchemaEnergy = sysEnergy && Object.values(sysEnergy).some(v => v);
        const hasSchemaComp = sysComp && Object.values(sysComp).some(v => v);
        const mech = implantMech(item.name);

        let itemEnergy = 0;
        if (hasSchemaEnergy) itemEnergy = sysEnergy[q] ?? 0;
        else if (mech?.energyMax) itemEnergy = typeof mech.energyMax === "object"
          ? (mech.energyMax[q] ?? 0) : mech.energyMax;
        implantEnergyMax += itemEnergy;
        if (itemHasName(item, "Potentia Coil") || itemHasName(item, "Катушка Потенции")) implantCoilEnergyMax += itemEnergy;

        const compBonus = hasSchemaComp ? (sysComp[q] ?? 0) : (mech?.compensator?.[q] ?? 0);
        if (compBonus > implantCompBonus) implantCompBonus = compBonus;

        if (item.system.ironFocus || mech?.ironFocus)
          techFocusInstalled.push({ name: item.name, quality: q, mod: ironModForQuality(q) });
      }
      // За Гранью Человека (стр. 62): Трейт Unnatural Characteristic (+1) для
      // той Характеристики, к которой Талант привязан при покупке.
      // Считается здесь, а не эффектом предмета: привязка выбирается в пикере
      // и лежит в aptSource, а не в записи пака.
      if (isBeyondHuman(item)) {
        const bhKey = beyondHumanCharKey(item);
        if (bhKey && !beyondHumanSeen.has(bhKey)) {
          beyondHumanSeen.add(bhKey);
          traitCharBonus[bhKey] = (traitCharBonus[bhKey] || 0) + BEYOND_HUMAN_UNNATURAL;
        }
      }
      // Мигрированные предметы несут ту же механику как embedded ActiveEffect
      // (см. migrations/item-effects.mjs) — читать старое поле тоже
      // означало бы посчитать бонус дважды.
      const e = item.getFlag("warhammer-dbc", "migratedEffect") ? {} : (item.system.effects || {});
      // Одиночный бонус (legacy)
      if (e.charBonusStat && (e.charBonusValue || 0) !== 0) {
        traitCharBonus[e.charBonusStat] = (traitCharBonus[e.charBonusStat] || 0) + e.charBonusValue;
      }
      // Множественные бонусы характеристик (к бонусу, Unnatural)
      if (Array.isArray(e.charBonuses)) {
        for (const cb of e.charBonuses) {
          if (cb?.stat && (cb.value || 0) !== 0) {
            traitCharBonus[cb.stat] = (traitCharBonus[cb.stat] || 0) + cb.value;
          }
        }
      }
      // Обычные бонусы к ЗНАЧЕНИЮ характеристики (как +S/+W от брони)
      if (Array.isArray(e.charValueBonuses)) {
        for (const cb of e.charValueBonuses) {
          if (cb?.stat && (cb.value || 0) !== 0) {
            traitCharValueBonus[cb.stat] = (traitCharValueBonus[cb.stat] || 0) + cb.value;
          }
        }
      }
      if (e.armourAll)  traitArmourAll  += e.armourAll;
      // Пер-локационная броня (apAll/apHead/apBody/apArms/apLegs) — как у Боевых Лат.
      // ВАЖНО: AP модификаций брони (armorMod) сюда НЕ добавляем — они уже учтены
      // в armorFromItems через getArmorModEffects (иначе AP считался бы дважды,
      // напр. «Гребень» +1 к шлему давал +2).
      if (t !== "armorMod") {
        if (e.apAll)  { for (const k of Object.keys(traitArmorLoc)) traitArmorLoc[k] += e.apAll; }
        if (e.apHead) traitArmorLoc.head += e.apHead;
        if (e.apBody) traitArmorLoc.body += e.apBody;
        if (e.apArms) { traitArmorLoc.leftArm += e.apArms; traitArmorLoc.rightArm += e.apArms; }
        if (e.apLegs) { traitArmorLoc.leftLeg += e.apLegs; traitArmorLoc.rightLeg += e.apLegs; }
      }
      if (e.fearRating) traitFearRating  = Math.max(traitFearRating, e.fearRating);
      if (e.sizeMod)    traitSizeMod    += e.sizeMod;
      if (e.initMod)    traitInitMod    += e.initMod;
      if (e.speedMod)   traitSpeedMod   += e.speedMod;
      // Ключ — как в SKILLS_DEF/GROUP_SKILLS_DEF (sleightOfHand, techUse…):
      // .toLowerCase() здесь ломал бы camelCase-навыки. Вложенные И-подгруппы
      // обходим тоже; ИЛИ-группы пропускаются — их выбор кладёт запись напрямую.
      const collectHalved = (list) => {
        for (const me of list ?? []) {
          if (!me) continue;
          if (me.kind === "group") {
            const sub = me.group ?? me;
            if ((sub.operator ?? "AND") !== "OR") collectHalved(sub.entries);
            continue;
          }
          if (me.kind === "testMod" && me.modScope === "skill" && me.modValueMode === "halvePenalty" && me.skillKey) {
            skillPenaltyHalved.add(String(me.skillKey));
          }
        }
      };
      for (const g of item.flags?.["warhammer-dbc"]?.mechanics ?? []) {
        if (g.operator === "OR") continue;
        collectHalved(g.entries);
      }
    }
    // Награда за набор Талантов Элитного Архетипа (Присягнувшие Клинки, Иерарх): Unnatural с плюсом.
    for (const [k, v] of Object.entries(eliteTalentUnnatural(actor.items))) traitCharBonus[k] = (traitCharBonus[k] || 0) + v;
    // ── Одержимый: авто-эффекты Проявления (DoomBC 129-132) ─────────────────
    // Пока демон проявлен, профиль (по Cor) даёт Unnatural S, Daemonic (→T.b),
    // Fear; активные Дары-предметы («Дар: …») добавляют свои числовые эффекты.
    // Всё вливается в общий конвейер трейтов — снимается автоматически при
    // заключении демона. Синхронизировано с Cor и составом Даров на акторе.
    system.possessionActive = null;
    // Дар «Гигант»: +10 к максимуму Ран (читает блок wounds.maxMods ниже).
    let possessionGiantWounds = 0;
    // Мировоззрение не проверяется: Архетип Одержимого — «Раса: Любая», книга
    // (DoomBC 129-132) Проявление «еретиком» не ограничивает.
    if (canManifestPossession(actor) && system.possession?.manifested) {
      const cor  = system.corruption?.value ?? 0;
      const corB = Math.floor(cor / 10);
      const prof = manifestProfile(cor);
      const applied = [];
      // База Проявления
      traitCharBonus.s = (traitCharBonus.s || 0) + prof.unnaturalS;   // Unnatural S
      traitCharBonus.t = (traitCharBonus.t || 0) + prof.daemonic;     // Daemonic → T.b (соглашение бестиария)
      traitFearRating  = Math.max(traitFearRating, prof.fear);        // Fear
      applied.push(`Unnatural S +${prof.unnaturalS}`, `Daemonic ${prof.daemonic} (T.b)`, `Fear ${prof.fear}`);
      // Активные Дары (предметы-таланты «… / Дар: X») с числовыми эффектами
      const giftNames = giftNamesOf(actor);
      if (giftNames.has("Панцирь"))               { traitArmourAll += corB; applied.push(`Панцирь: Natural Armour ${corB}`); }
      // Книга: «+1 к Размеру, +10 S и +10 к максимуму и текущему количеству Ран,
      // но это увеличение Размера не даёт обычный бонус +1 к SPD» — поэтому
      // Размер идёт в traitSizeModNoSpd, а не в traitSizeMod (тот двигает SPD).
      if (giftNames.has("Гигант"))                { traitSizeModNoSpd += 1; possessionGiantWounds = 10; traitCharValueBonus.s = (traitCharValueBonus.s || 0) + 10; applied.push("Гигант: +1 Размер (без +1 SPD), +10 S, +10 Ран"); }
      if (giftNames.has("Демоническая Скорость")) { const a = Math.floor(corB / 2); traitCharBonus.ag = (traitCharBonus.ag || 0) + a; applied.push(`Демон. Скорость: Unnatural A +${a}`); }
      system.possessionActive = { prof, corB, applied };
    }

    // ── Гемункул: прибавки открытых ступеней (0–5) ────────────────────────
    // Unnatural I и Fear даются самими ступенями и от I.b не зависят, поэтому
    // применяются здесь, до пересчёта характеристик.
    if (actor.type === "character" && isHaemonculus(actor)) {
      const hStage = Math.max(0, Math.min(5, Number(system.haemonculus?.stage) || 0));
      let hUnI = 0, hFear = 0;
      for (const st of HAEM_STAGES) {
        if (st.stage > hStage) break;
        hUnI  += st.grants.unnaturalI || 0;
        hFear += st.grants.fear       || 0;
      }
      traitCharBonus.int = (traitCharBonus.int || 0) + hUnI;
      traitFearRating    = Math.max(traitFearRating, hFear);
      system.haemActive  = { stage: hStage, unnaturalI: hUnI, fear: hFear, woundBonus: 0, regen: 0 };
    } else {
      system.haemActive = null;
    }

    // ── Клонирующее Поле: сила строго по редкости надетого поля ───────────
    // Голографическая защита, а не силовая: не поглощает попадания, а срывает
    // их. Носителю — бонус на избегание и Stealth, противнику — штраф на атаки.
    {
      const cf = actor.items.find(i => (itemHasName(i, "Clone Field") || itemHasName(i, "Клонирующее Поле"))
                                   && i.system?.worn !== false);
      system.cloneField = cf
        ? cloneFieldTier(cf.system?.availability ?? 2, cf.system?.quality)
        : null;
    }

    system.traitCharBonus      = traitCharBonus;
    system.traitCharValueBonus = traitCharValueBonus;
    // Бескостный в аморфной форме: Unnatural S −2 (стр. 442, 597-r5, rules/boneless.mjs).
    // Unnatural S Черты из пака приходит ActiveEffect-ом (s.bonusFx, migratedEffect), а не в
    // traitCharBonus — урезаем от суммы обоих (возврат QA 30.11: из пака S.b не падал).
    traitCharBonus.s = (traitCharBonus.s || 0) - bonelessUnnaturalSCut(actor.items,
      (traitCharBonus.s || 0) + (Number(chars?.s?.bonusFx) || 0));
    // Вампир: Unnatural S/T/A за Жажду, пока не истёк срок (rules/vampire-thirst.mjs, 595-r7).
    {
      const tf = actor.flags?.["warhammer-dbc"]?.[THIRST_UNNATURAL_FLAG];
      if (tf) {
        const now = Number(globalThis.game?.time?.worldTime) || 0;
        for (const c of THIRST_CHARS) {
          const n = thirstUnnaturalBonus(tf, c, now);
          const key = c === "a" ? "ag" : c;
          if (n) traitCharBonus[key] = (traitCharBonus[key] || 0) + n;
        }
      }
    }
    system.fearRating     = traitFearRating;
    // Вопль демонического оружия (стр. 429): «Страх 1 или +1 к текущему» — прибавляет documents/actor.mjs::prepareData
    // ПОСЛЕ финальных эффектов: Страх Черты из пака приходит эффектом upgrade (возврат QA 01.12, Fear (2) + Вопль = 3).
    system.heldFearBonus  = daemonScream;
    // Боевое Построение, раздача соратникам (стр. 62): +1 по отметке на листе.
    traitInitMod += sharedFormationInitBonus(actor);
    system.talentInitMod  = traitInitMod;
    system.traitSpeedMod  = traitSpeedMod;

    // ── Пассивные авто-бонусы от Путей Аэльдари ─────────────────────────────
    // Unnatural характеристики и лимит Порчи (кумулятивно по достигнутым
    // градациям, без двойного учёта). Ситуативные боевые эффекты не авто.
    const pathPassives = computePathPassives(system.paths);
    system.pathCharBonus = pathPassives.charBonus;

    // ── Саркофаг Дредноута: рейтинги Сверхъестественного (стр. 57, wdbc-drn) ──
    // «Уменьшает рейтинг Unnatural S на 4, T на 2» — не плоский модификатор
    // (пилот без Сверхъестественной Силы не должен уйти в минус), а срез уже
    // накопленного traitCharBonus/pathCharBonus этим же циклом; Unnatural W —
    // обычная прибавка. Флаг тот же, что раздаёт сама возможность (module/
    // rules/sources.mjs — источник "dreadnought"), других мест, где решается
    // «пилот ли это», нет.
    if (hasRuleFlag(actor, DREADNOUGHT_PILOT_FLAG)) {
      const haveS = (traitCharBonus.s || 0) + (pathPassives.charBonus.s || 0);
      const haveT = (traitCharBonus.t || 0) + (pathPassives.charBonus.t || 0);
      const delta = sarcophagusCharDelta({ s: haveS, t: haveT });
      traitCharBonus.s  = (traitCharBonus.s  || 0) + delta.s;
      traitCharBonus.t  = (traitCharBonus.t  || 0) + delta.t;
      traitCharBonus.wp = (traitCharBonus.wp || 0) + delta.wp;
    }

    // ── Бонусы от надетой брони к характеристикам ───────────────────────────
    // Силовая броня → +S; Аспектная броня Аэльдари → +S и +W (Сила Воли).
    // Прибавляются к значению характеристики (total), пока броня надета.
    // Штраф к A (armor.mjs::agilityPenalty, стр. 235 «Terminator Aegis», −15)
    // — отдельное от Max.A число, вычитается, Armour Training (wdbc-3-65ff)
    // уменьшает его на 5 за надетую единицу, но не ниже 0.
    const armorCharBonus = { s: 0, wp: 0, ag: 0 };
    for (const item of actor.items) {
      if (item.type !== "armor" || !item.system.equipped) continue;
      // Выключенная силовая броня (стр. 233): «не даёт три предыдущих бонуса»
      // (бонус S, нейтрализация веса, ретинальный дисплей) — нейтрализация
      // веса уже проверяла active (documents/actor.mjs), бонус S/WP раньше
      // начислялся всегда, пока броня надета, даже выключенной (wdbc-x1nz.4).
      const powerBonusActive = item.system.armorType !== "power" || item.system.active !== false;
      if (powerBonusActive) {
        armorCharBonus.s  += item.system.strengthBonus || 0;
        armorCharBonus.wp += item.system.wpBonus       || 0;
      }
      const penalty = Math.max(0, (item.system.agilityPenalty || 0)
        - armourTrainingPenaltyReduction(actor, item.system.armorType)
        // Изящный Гигант (Чемпион-Терминатор): −10 к штрафу Терминаторской брони.
        - gracefulGiantPenaltyReduction(actor, item));
      armorCharBonus.ag -= penalty;
    }
    system.armorCharBonus = armorCharBonus;

    // Потолок Ловкости надетой брони (корбук, Max Agility): терминаторский
    // доспех держит Ловкость не выше 25, Катафракт — 35. Считается ДО
    // характеристик, чтобы Бонус взялся уже от ограниченного значения.
    // null — потолка нет, и тогда ничего не ограничивается вовсе.
    const agilityCap = armorAgilityCap(actor);
    // На лист выносим только тот потолок, который что-то значит: у обычной
    // брони в данных стоит 100, и показывать его игроку незачем.
    system.maxAgilityCap = (agilityCap !== null && agilityCap < 100) ? agilityCap : null;

    // ── Характеристики ────────────────────────────────────────────────────
    const charDamage = system.charDamage || {};
    // Урон в Характеристики по книге (wdbc-x1nz.2.83, rules/char-loss.mjs) —
    // отдельно от ручного «Мод.»: вычитается и не опускает Итог ниже 0.
    // Плюс порции со своим темпом (руна Сигиллита, пытки, перманентный — task 1-8).
    // Плацебо (Талант Медика): иммунитет к урону в Характеристики, пока действует (снятие — combat/medic-chemistry.mjs::placeboSweep).
    const charLoss = placeboNow(actor) ? {} : charLossTotals(system);
    // Авто-дебафф от потребностей (Голод/Жажда) — отдельно от ручного charDamage.
    // Эффективная стадия каждого Виталa — max(сохранённая, естественная по
    // прошедшему worldTime) (wdbc-jnqj). Порог Голода — ½T.b суток, но
    // chars.t.bonus здесь ещё НЕ посчитан (это хранимое поле, считается циклом
    // ниже и на первом проходе после загрузки актора равно 0) — читать его
    // означало бы порог «0 суток» и вечный Голод 1-й стадии. Поэтому T.b
    // складывается тут же из тех же слагаемых, что и в цикле, за вычетом
    // самого дебаффа от Голода: голодание не должно занижать собственный порог.
    const vitalMods = (actor.type === "character" && system.vitals) ? vitalCharMods((() => {
      const t = chars.t || {};
      const tTotal = (t.base || 0) + (t.advance || 0) + (IMPROVEMENT_BONUS[t.improvement] || 0)
                   + (armorCharBonus.t || 0) + (traitCharValueBonus.t || 0) + (t.totalFx || 0)
                   + (charDamage.t || 0) - (charLoss.t || 0);
      // T выше 100 тоже упирается в потолок (core-12-m п.2): Бонус — от 100.
      const tb = Math.floor(Math.min(CHAR_CAP, tTotal) / 10) + (t.supernatural || 0) + (t.bonusFx || 0)
               + (traitCharBonus.t || 0) + (pathPassives.charBonus.t || 0);
      const worldTime  = game.time?.worldTime ?? 0;
      const vitalCtx    = { tb, isAstartes: raceMatches(system, "astartes"), sleepGraceDays: sleepGraceDays(actor) };
      const eff = {};
      // Настройка мира «Потребности по Календарю» выключена (К-11.1, Сергей):
      // стадия не растёт от прошедшего времени — только то, что выставлено руками.
      for (const key of Object.keys(VITAL_TIME_FIELD)) {
        const last = system.vitals[VITAL_TIME_FIELD[key]];
        eff[key] = vitalEffectiveStage(key, system.vitals[key], last, vitalStageTime(last, worldTime), vitalCtx);
      }
      // Саркофаг Дредноута (стр. 57, wdbc-drn): не нуждается в еде и воде
      // (Голод/Жажда), но Сон капабилити не упоминает — тот дебафф остаётся.
      // Переработчик Питательных Веществ (стр. 237) — то же для Голода/Жажды.
      if (hasRuleFlag(actor, "sarcophagus.noFoodWaterAir") || hasRuleFlag(actor, "body.noFoodWater")) { eff.hunger = 0; eff.thirst = 0; }
      return eff;
    })()) : {};
    // Слияние с Паразитом (wdbc-bjy1.4): его Характеристики — в этом же
    // проходе, до всего, что считается от .total/.bonus ниже.
    const parasiteChars = fusedParasite(actor)?.system?.characteristics ?? null;
    // Отвращение к Порядку (Зверолюд): каждая установленная бионика/
    // кибернетика — −5 T и −2 Раны (rules/aversion-to-order.mjs). Производное,
    // а не правка базы: снял имплант — штраф ушёл сам.
    const orderRejection = hasRuleFlag(actor, ORDER_REJECTS_BIONICS)
      ? bionicsRejection(rejectedImplants(actor.items).length) : bionicsRejection(0);
    system.orderRejection = orderRejection;
    // Стадии болезни (Трескающиеся Кости, 1–2 провала): «+2 T.b» — к бонусу, как Unnatural.
    const stageBonus = diseaseStageBonuses(actor.items, isItemActive);
    // Трескающиеся Кости, 5–6 провалов: «его S, T и A снижаются до 7».
    const stageCaps = diseaseStageCaps(actor.items, isItemActive).chars;
    // Чумной Зомби: «все его Характеристики уменьшаются вдвое (окр. ▲)».
    const zombieHalf = zombieHalfChars(actor);
    for (const [key, char] of Object.entries(chars)) {
      const impBonus  = IMPROVEMENT_BONUS[char.improvement] || 0;
      const drugMod   = drugCharMods[key]   || 0;
      const traitMod  = traitCharBonus[key] || 0; // Unnatural — добавляется к бонусу
      const pathMod   = pathPassives.charBonus[key] || 0; // Unnatural от Путей
      const armorMod  = armorCharBonus[key] || 0; // +S/+W от брони (к значению)
      const valueMod  = traitCharValueBonus[key] || 0; // импланты/черты — к значению
      const dmgMod    = charDamage[key]     || 0; // ручной Мод. к Итогу (знаковый: + прибавляет, − вычитает)
      const vitalMod  = vitalMods[key]      || 0; // Голод/Жажда — авто-дебафф
      const formMod   = battleFormCharBonus(actor, key); // Вампир, боевая форма Стадии 3: +10 к выбранной
      const rageMod   = rageCharBonus(actor, key); // Ярость: +10 WS/S/W (rules/rage.mjs)
      char.drugMod    = drugMod;
      char.charDamage = dmgMod;
      char.vitalMod   = vitalMod;
      // База не трогается; Мод. и потребности — отдельные временные модификаторы.
      // totalFx — надбавка к ЗНАЧЕНИЮ от эффектов, парная к bonusFx ниже:
      // хранимое поле, фаза "initial", входит в расчёт ДО вывода Бонуса,
      // потолка Ловкости и навыков.
      const lossMod   = Math.max(0, Number(charLoss[key]) || 0);
      char.charLoss   = lossMod;
      const orderMod  = key === "t" ? orderRejection.t : 0;
      char.total   = (char.base || 0) + (char.advance || 0) + impBonus + drugMod + armorMod + valueMod
                   + (char.totalFx || 0) + dmgMod - vitalMod + orderMod + rageMod + formMod;
      // «Характеристика не может опускаться ниже 0» — пол только для урона:
      // остальные слагаемые ведут себя как раньше.
      const beforeLoss = char.total;
      if (lossMod) char.total = Math.max(Math.min(0, beforeLoss), beforeLoss - lossMod);
      // Потолок брони режет готовое значение Ловкости — и Бонус ниже считается
      // уже от урезанного. Сверхъестественная Ловкость потолком не ограничена:
      // она прибавляется к Бонусу отдельным слагаемым, а не к значению.
      const cappedByArmor = key === "ag" && agilityCap !== null && char.total > agilityCap;
      if (cappedByArmor) char.total = Math.min(char.total, agilityCap);
      // Потолок 100 (core-12-m п.2, вопрос 31 — Сергей: «а»; книга,
      // «Характеристики»): «За исключением Inf, Характеристики не могут
      // превышать 100, независимо ни от каких бонусов, но «излишки» могут
      // сохраняться как буфер против урона в эту Характеристику». Урон
      // (charLoss) уже вычтен выше — поэтому он сначала съедает излишек, и
      // Характеристика остаётся 100, пока буфер не кончится. Бонус — от 100.
      char.overflow = 0;
      if (key !== "inf" && char.total > CHAR_CAP) {
        char.overflow = char.total - CHAR_CAP;
        char.total = CHAR_CAP;
      }

      // Разборка Итого для всплывашки на листе (вкладка ПРОДВИЖЕНИЕ): откуда
      // взялось число — по тем же слагаемым, что и формула выше. «Механика
      // предметов» — не общая цифра totalFx, а вклад каждого предмета-носителя
      // (Архетип/Раса/Субраса/Элитный архетип/Предсказание/Происхождение и
      // т.п.) по отдельности, см. characteristicMechContrib.
      const breakdown = [{ label: "База", value: char.base || 0 }];
      if (char.advance) breakdown.push({ label: "Продвижение", value: char.advance });
      if (impBonus) breakdown.push({ label: `Улучшение (${IMPROVEMENTS[char.improvement] || char.improvement})`, value: impBonus });
      if (armorMod) breakdown.push({ label: "Броня (надета)", value: armorMod });
      if (drugMod) breakdown.push({ label: "Наркотики/лекарства", value: drugMod });
      if (valueMod) breakdown.push({ label: "Черты/импланты", value: valueMod });
      breakdown.push(...characteristicMechContrib(actor, key));
      if (dmgMod) breakdown.push({ label: "Мод. (ручной)", value: dmgMod });
      if (lossMod) breakdown.push({ label: "Урон в Характеристику (отходит по 1 в час)", value: char.total - beforeLoss });
      if (vitalMod) breakdown.push({ label: "Голод/Жажда", value: -vitalMod });
      if (orderMod) breakdown.push({ label: `Отвращение к Порядку: бионика/кибернетика ×${orderRejection.count}`, value: orderMod });
      if (rageMod) breakdown.push({ label: "Ярость", value: rageMod });
      if (cappedByArmor) breakdown.push({ label: "Потолок Ловкости (броня)", value: null, cap: agilityCap });
      if (char.overflow) breakdown.push({ label: `Потолок 100 (буфер против урона: ${char.overflow})`, value: null, cap: CHAR_CAP });
      char.totalBreakdown = breakdown;

      // bonusFx — надбавка от эффектов (Конструктор, миграция легаси). Хранимое
      // поле, эффекты целятся в него в фазе "initial", то есть попадают сюда до
      // расчёта: иначе число меняло бы лист, но не доходило бы до брони, навыков
      // и перемещений, которые считаются ниже по этому же проходу.
      if (zombieHalf) {
        char.total = halfUp(char.total);
        char.totalBreakdown = [...(char.totalBreakdown ?? []), { label: "Чумной Зомби: вдвое (▲)", value: char.total }];
      }
      if (stageCaps[key] != null && char.total > stageCaps[key]) {
        char.total = stageCaps[key];
        char.totalBreakdown = [...(char.totalBreakdown ?? []), { label: "Болезнь: не выше", value: stageCaps[key] }];
      }
      char.bonus   = Math.floor(char.total / 10) + (char.supernatural || 0) + (char.bonusFx || 0)
                   + traitMod + pathMod + (stageBonus[key] || 0);
      if (parasiteChars && fuseParasiteCharacteristic(key, char, parasiteChars[key])) {
        char.totalBreakdown = [{ label: "Паразит (слияние)", value: char.total }];
      }
    }

    // Гемункул, Стадия 1 (Идеал Плоти): +I.b к максимуму Ран и Regeneration
    // (+½ I.b, окр. ▲). Считается уже по итоговому I.b — с Unnatural I ступеней.
    if (system.haemActive?.stage >= 1) {
      const ib = chars.int?.bonus || 0;
      system.haemActive.woundBonus = ib;
      system.haemActive.regen      = Math.ceil(ib / 2);
    }

    // Лимит Порчи: база 100 + бонус от Путей (Путь Проклятия и т.п.)
    if (system.corruption) {
      system.corruption.limit = 100 + (pathPassives.corLimit || 0);
      // Ближайший Порог Мутации — для панели ПОРЧА (wdbc-2l2x), не хранимое
      // поле, пересчитывается каждый раз, как limit чуть выше.
      const nextThr = nextMutationThreshold(system, { asAstartes: hasRuleFlag(actor, MUTATIONS_AS_ASTARTES),
        mechanicus: hasMechanicusImplants(actor) });
      system.corruption.nextThreshold = nextThr;
      system.corruption.thresholdRemaining = nextThr !== null ? Math.max(0, nextThr - (system.corruption.value || 0)) : null;
    }

    system.insanityBonus   = Math.floor((system.insanity?.value   || 0) / 10);
    system.corruptionBonus = Math.floor((system.corruption?.value || 0) / 10);

    // Порог Усталости = T.b + W.b (потеря сознания при превышении); у
    // Ментальной Стойкости T.b + 2×W.b (rules/resilience-talents.mjs — то же
    // число читают вкладка Состояний и контекст листа).
    if (system.fatigue) {
      system.fatigue.max = (chars.t?.bonus ?? 0) + (chars.wp?.bonus ?? 0)
        + (hasResilienceTalent(actor, "mentalFortitude") ? (chars.wp?.bonus ?? 0) : 0);
    }

    // Гангрена («Раны и Урон» → «Статусы», wdbc-x1nz.2.96): «получает 1
    // Усталости, которую нельзя снять, пока не вылечена Гангрена» — это +1
    // ПОВЕРХ хранимой, а не пол (было Math.max(1, value): Усталость 3 с
    // Гангреной оставалась 3, должна быть 4). fatigue.value не трогается —
    // его читают писатели (отдых, препараты, Пожиратель Боли…), и надбавка,
    // записанная в него, запеклась бы в хранимое при первой же записи.
    // Действующее число — fatigue.effective; по нему считаются штраф −10
    // (rules/situational.mjs::effectiveFatigue), порог обморока
    // (sheets/tabs/conditions.mjs) и тег СОСТОЯНИЙ ниже.
    if (system.fatigue) {
      system.fatigue.gangrene  = system.conditions?.gangrene ? 1 : 0;
      // Замки Усталости (core-11, rules/fatigue-locks.mjs) — жажда, голод, сон,
      // жара, холод, болезни; Гангрена — один из них.
      system.fatigue.locked    = fatigueLockTotal(actor);
      system.fatigue.effective = Math.max(0, Number(system.fatigue.value) || 0) + system.fatigue.locked;
    }

    // Тег «Усталость» в СОСТОЯНИЯХ — не отдельное поле, а зеркало настоящего
    // счётчика Усталости (вкладка ТЕЛО). Раньше их правили независимо (кнопки
    // ТЕЛА addFatigue/removeFatigue не трогали conditions.fatigued вовсе),
    // из-за чего тег мог показывать «Усталость 3», когда реальная Усталость
    // давно снята. Считаем здесь заново на каждый прогон — источник истины
    // один, отдельно писать в conditions.fatigued/-Level больше не нужно.
    if (system.conditions && system.fatigue) {
      const fatVal = Math.max(0, Number(system.fatigue.effective ?? system.fatigue.value) || 0);
      system.conditions.fatiguedLevel = fatVal;
      system.conditions.fatigued = fatVal > 0;
    }

    // Метки (wdbc-5uae) — тем же приёмом, что «Усталость» строкой выше, только
    // обобщённым: «в Ярости», «в Беге», «отмечен» и т.п. хранятся не своим
    // флагом Состояния, а там, где хранились всегда (system.inRage, флаги
    // актора, флаг на щите). Здесь они лишь ОТРАЖАЮТСЯ в system.conditions —
    // ради иконки на токене, тега на листе и предиката hasCondition. Источник
    // истины остаётся один, и метка продолжает ставиться/сниматься/истекать
    // своим кодом; см. rules/condition-mirrors.mjs.
    if (system.conditions) {
      Object.assign(system.conditions, readAllMirrors(actor));
      // Потеря конечностей (wdbc-x1nz.2.100): хранится по сторонам
      // (system.lostLimbs), флаг и *Count — отсюда, для всех прежних читателей.
      Object.assign(system.conditions, derivedLimbLossConditions(system));
    }

    // Без сознания (стр. 30-31, wdbc-r5o7.7): «Считается Беспомощным» — тем
    // же приёмом, что тег Усталости выше, а не ручным дублированием двух
    // флагов у каждого писателя (было — sheets/tabs/death.mjs выставлял оба
    // разом, и только там; остальные места, где встаёт «Без сознания»
    // (Усталость сверх порога — addFatigue), Беспомощность не ставили вовсе).
    // Здесь — единственная точка: Без сознания ⇒ Беспомощен для ЛЮБОГО кода,
    // читающего conditions.helpless (attack-dialog.mjs авто-попадание/×2
    // урона/+30 дальнобойным, skillful-torture.mjs, HUD-лампа, предикаты
    // hasCondition/targetLacksCondition) — без сознания это строго хуже
    // просто Беспомощности, так что переопределение (не «ИЛИ» с уже стоящим
    // значением) корректно в обе стороны.
    // Кома (wdbc-x1nz.2.105) — «без сознания, пока не выведут»: тот же
    // производный приём, чтобы все читатели «Без сознания» (ОД, Борьба,
    // Команды, HUD) видели её без своей ветки.
    // Нулевая Характеристика от урона (wdbc-x1nz.2.83, таблица книги —
    // rules/char-loss.mjs::ZERO_EFFECTS): следствия стоят, пока Итог 0.
    // Парализован/Немота — метки-зеркала (rules/condition-mirrors.mjs), здесь
    // только существующие Состояния. T = 0 — смерть в момент урона.
    if (system.conditions) {
      for (const key of zeroedKeys(system)) {
        for (const cond of ZERO_EFFECTS[key].conditions ?? []) system.conditions[cond] = true;
      }
    }
    // Железная Клеть (596-r8): парализованный в Клети демон Беспомощен — как Парализованный от Ловкости 0.
    if (system.conditions && isCagedDaemon(actor)) system.conditions.helpless = true;
    if (system.conditions?.coma) system.conditions.unconscious = true;
    if (system.conditions?.unconscious) system.conditions.helpless = true;

    // Кэш сборки правил (rules/collect.mjs) сложился ВЫШЕ — на первом же
    // hasRuleFlag(DREADNOUGHT_PILOT_FLAG), то есть до цикла характеристик и
    // до Object.assign(system.conditions, readAllMirrors(actor)) — по ещё не
    // обновлённым bonus/conditions. Правила, которые гейтятся charBonusMin/
    // hasCondition («нужен Бонус Силы 5», «в Ярости»), в этом кэше отобраны
    // неверно. Дальше по коду (Сарко́фаг Дредноута ниже, а главное — всё, что
    // спросит hasRuleFlag/ruleFlags за пределами этой функции, но внутри той
    // же обёртки withRulesCache — например, диалог атаки, открытый тем же
    // синхронным проходом) характеристики и Состояния уже верны — сбрасываем
    // кэш ИМЕННО ЭТОГО актора, чтобы следующий сбор пересчитал список заново
    // по актуальным данным (wdbc-2gn). Полный сброс withRulesCache() тут не
    // подходит — обёртка держит кэш других акторов, которых не хотим трогать.
    invalidateRulesCacheFor(actor);

    // Мёртвое Могущество (Иннари): максимум = W.b × 3
    if (system.deadMight) {
      system.deadMight.max = (chars.wp?.bonus ?? 0) * 3;
      if ((system.deadMight.value ?? 0) > system.deadMight.max)
        system.deadMight.value = system.deadMight.max;
    }

    // Руны Сигиллитов (wdbc-fsl9): 20 базово + за каждое взятие «Библиотеки
    // Рун» (до 3) «+I.b и ещё +1 за ступень Forbidden Lore (Archeotech)» —
    // формула, а не число, поэтому считается здесь, а не записью Конструктора
    // (kind:"poolMax" знает закрытый список из двух целей). Тот же приём, что
    // у «Бездонной Души» ниже: максимум растёт от ПОДСЧЁТА взятий Таланта.
    //
    // У актора без Черты «Магия Сигиллитов» runeMax отдаёт 0 — пул остаётся
    // нулевым и на листе не значит ничего.
    if (system.sigilliteRunes) {
      system.sigilliteRunes.max = runeMax(actor);
      if ((system.sigilliteRunes.value ?? 0) > system.sigilliteRunes.max)
        system.sigilliteRunes.value = system.sigilliteRunes.max;
    }

    // Очки Трофеев (Мастер Казней, rules/trophy-points.mjs): максимум = P.b у носителя, 0 у остальных.
    if (system.trophyPoints) {
      system.trophyPoints.max = trophyMax(actor);
      if ((system.trophyPoints.value ?? 0) > system.trophyPoints.max)
        system.trophyPoints.value = system.trophyPoints.max;
    }

    // ── Очки Боли (Друкхари) ───────────────────────────────────────────────
    // Друкхари вместо Судьбы/Бесчестья используют Очки Боли (расовые Трейты
    // «Через Боль» и «Безбожник»). Максимум = W.b × (1 + «Бездонная Душа», до 3 раз).
    // Пул «Судьба» на листе друкхари уже подписан «Очки Боли» (см. fateTerm).
    system.painActive  = false;
    system.fateMaxAuto = false;
    if (system.race === "drukhari" && system.fate) {
      const wb = chars.wp?.bonus ?? 0;
      const bottomless = Math.min(3, actor.items.filter(i =>
        i.type === "talent" && (itemHasName(i, "Bottomless Soul") || itemHasName(i, "Бездонная Душа"))).length);
      system.fate.max = wb * (1 + bottomless);
      if ((system.fate.value ?? 0) > system.fate.max) system.fate.value = system.fate.max;
      system.painActive  = true;
      system.fateMaxAuto = true;
    } else if (system.fate) {
      // У всех прочих рас system.fate.max нигде не пишется — целиком приходит
      // ActiveEffect'ом Конструктора (kind:"poolMax", final-фаза, wdbc-zzz2):
      // Actor#applyActiveEffects складывает "текущее значение + прибавка"
      // ПОВЕРХ того, что уже лежит в system.fate.max на момент финальной фазы.
      // Без явного сброса это неидемпотентно при повторном prepareData() в
      // обход полной пересборки actor._initialize() из _source (сегодня
      // недостижимо через обычную игру — Foundry пересобирает схему из
      // _source перед каждым update(), — но контракт "idempotent per
      // initialization" из client-document.mjs требует явного сброса, а не
      // молчаливой опоры на то, что снаружи всегда есть полная пересборка.
      //
      // Сброс идёт к ХРАНИМОМУ значению, а не к нулю (приёмка стопки
      // #482-#504): у не-друкхари fate.max — их собственная Судьба, которую
      // игрок вводит руками в шапке листа (templates/actor/parts/header.hbs,
      // ветка без fateMaxAuto; apps/infamy-points.mjs::actorInfamyMax). Лист
      // шлёт форму на каждое изменение поля (submitOnChange), поэтому
      // обнуление здесь не просто прятало число — оно записывало 0 в _source
      // первой же правкой любого поля листа.
      system.fate.max = Number(actor?._source?.system?.fate?.max) || 0;
    }

    // ── Здравомыслие пилота Дредноута (Книга Машин, стр. 57) ────────────────
    // Максимум зависит только от локальных данных (W.b и число взятых «Ядро
    // Воспоминаний» — тот же приём подсчёта повторяемого Таланта, что и у
    // «Бездонной Души» выше), поэтому считается для КАЖДОГО персонажа, не
    // только пилотов: дёшево, и не требует обращения к миру. Кто именно сейчас
    // пилот — знает только сам Дредноут (место экипажа с ролью pilot хранит его
    // uuid), и это спрашивается на уровне листа (sheets/tabs/dreadnought-panel.mjs),
    // а не здесь: prepareDerivedData обязан работать и без game.actors (см.
    // module/rules/dreadnought.mjs).
    if (system.sanity) {
      const coreMemories = actor.items.filter(i =>
        i.type === "talent" && (itemHasName(i, "Core Memories") || itemHasName(i, "Ядро Воспоминаний"))).length;
      system.sanity.max = sanityMax(chars.wp?.bonus ?? 0, coreMemories);
      system.sanity.value = Math.max(0, Math.min(system.sanity.max, Number(system.sanity.value) || 0));
      system.sanity.thresholds = madnessLevels(system.sanity.value);
    }

    const tb = chars.t?.bonus ?? 0;

    // Уровень Ранения (корбук, «Уровни Ранения» — стр. книги): определяет
    // скорость лечения (уже читал sheets/tabs/healing.mjs через woundLevel) и
    // теперь ещё подпись/цвет блока РАНЫ на листе (tab-combat.hbs). Кладём
    // прямо на system.wounds — тот же приём, что у corruption.limit/sanity.max
    // чуть выше: поле не объявлено в схеме, но prepareDerivedData бесплатно
    // добавляет производные свойства поверх схемных.
    if (system.wounds) {
      // Саркофаг Дредноута: максимум Ран −5 (стр. 57, wdbc-drn) — производное
      // поле, а НЕ перезапись system.wounds.max (это редактируемая база
      // персонажа — вычитание из неё же на каждый рендер дало бы спираль
      // вниз). module/rules/wounds.mjs и module/rules/wound-tier.mjs читают
      // effectiveMax, если оно есть, иначе .max — тот же приём, что tier/
      // tierLabel/tierLost ниже. Считается ДО woundLevel(system) — та читает
      // effectiveMax в этом же проходе prepareDerivedData.
      //
      // Тем же каналом — Runt / Коротышка Ратлинга, «−4 к максимуму Ран»
      // (rules/runt.mjs): разовая правка хранимого .max на Этапе 1 Мастера
      // упиралась в ноль (Раны ещё не брошены) и терялась. maxMods — список
      // поправок для строки «с учётом Черт» в блоке РАНЫ (tab-combat.hbs).
      const baseWoundsMax = Number(system.wounds.max) || 0;
      const woundsMods = [
        ...(hasRuleFlag(actor, DREADNOUGHT_PILOT_FLAG) ? [{ label: "Саркофаг Дредноута", value: SARCOPHAGUS.woundsMax }] : []),
        ...runtWoundsMaxMods(actor),
        // Крепкое Телосложение (глава 3, rules/resilience-talents.mjs): +1 Рана
        // за каждую копию Таланта, потолок T.b (+2 не-Космодесантнику).
        ...soundConstitutionWoundsMods(actor, tb),
        // Дар Одержимого «Гигант»: +10 к максимуму Ран, пока демон проявлен.
        ...(possessionGiantWounds ? [{ label: "Дар «Гигант» (Одержимый)", value: possessionGiantWounds }] : []),
        // Отвращение к Порядку (Зверолюд): −2 Раны за каждую бионику/кибернетику (выше).
        ...(system.orderRejection?.wounds ? [{ label: "Отвращение к Порядку", value: system.orderRejection.wounds }] : []),
        // Фреймы Механикум (rules/frames.mjs): Лексмеханик −3, Максимус +10.
        ...frameWoundsMods(actor),
        // Геносемя Легиона (rules/legion-geneseed.mjs): Бископея Имперских Кулаков +5.
        ...geneseedWoundsMods(actor)
      ];
      system.wounds.maxMods = woundsMods;
      system.wounds.effectiveMax = woundsMods.length
        ? Math.max(0, baseWoundsMax + woundsMods.reduce((sum, m) => sum + m.value, 0))
        : baseWoundsMax;
      // Текущие Раны не выше производного максимума — тот же клампинг на
      // производных, что у sanity.value/ablative ниже: Мастер кладёт
      // value = max одним броском, и без клампа Коротышка первые бои
      // ходил бы с Ранами сверх своего максимума. Только когда поправка есть
      // и база задана: у пустого листа (max 0) клампить не во что.
      if (woundsMods.length && baseWoundsMax > 0) {
        system.wounds.value = Math.min(Number(system.wounds.value) || 0, system.wounds.effectiveMax);
      }
      const wLvl = woundLevel(system);
      system.wounds.tier = wLvl.displayKey;
      system.wounds.tierLabel = wLvl.displayLabel;
      system.wounds.tierLost = wLvl.lost;
      // Раненный Зверь (Берсерк, стр. 62): +5/+10 к WS и S поверх +10 Ярости.
      // Зависит от Уровня Ранения, а он считается только здесь — после цикла
      // характеристик (ему нужен T.b), поэтому добавка идёт отдельным проходом:
      // значение и Бонус сдвигаются разницей, прочие слагаемые не пересчитываются.
      // WS и S до этого места никто не читает: навыки и перенос считаются ниже.
      let beastApplied = false;
      for (const key of ["ws", "s"]) {
        const extra = woundedBeastBonus(actor, key);
        const ch = chars[key];
        if (!extra || !ch) continue;
        const before = ch.total;
        ch.total = before + extra;
        // Потолок 100 (core-12-m п.2) и для этой добавки: излишек — в буфер.
        if (ch.total > CHAR_CAP) {
          ch.overflow = (Number(ch.overflow) || 0) + ch.total - CHAR_CAP;
          ch.total = CHAR_CAP;
        }
        ch.bonus += Math.floor(ch.total / 10) - Math.floor(before / 10);
        ch.totalBreakdown.push({ label: "Раненный Зверь", value: extra });
        beastApplied = true;
      }
      // Правила с условием «Бонус Силы не ниже N» (charBonusMin), собранные
      // выше по старому S.b, в кэше устарели — как после цикла характеристик.
      if (beastApplied) invalidateRulesCacheFor(actor);
      // Аблативный пул не переживает свой источник (wdbc-smy7): ablativeMax
      // приходит ActiveEffect'ом kind:"poolMax" и может пропасть/просесть в
      // любой момент, а накопленное .ablative само по себе не откатывается —
      // клампим на производных, тем же приёмом, что sanity.value выше.
      system.wounds.ablative = Math.max(0, Math.min(
        Number(system.wounds.ablativeMax) || 0, Number(system.wounds.ablative) || 0));
    }

    // ── Саркофаг Дредноута: аблативные Раны против варп-оружия (wdbc-drn) ────
    // Максимум = W.b, пересчитывается каждый рендер, пока актор пилот — тем
    // же приёмом, что sanity.max выше. Расходуется module/combat/damage.mjs
    // (гейт warpSoak), восполняется до максимума в конце боя (module/hooks.mjs).
    if (system.sarcophagusWarpWounds) {
      system.sarcophagusWarpWounds.max = hasRuleFlag(actor, DREADNOUGHT_PILOT_FLAG)
        ? sarcophagusWarpWounds(chars.wp?.bonus ?? 0) : 0;
      system.sarcophagusWarpWounds.value = Math.max(0,
        Math.min(system.sarcophagusWarpWounds.max, Number(system.sarcophagusWarpWounds.value) || 0));
    }

    // Саркофаг Дредноута: «Беспомощен, когда не подключён к машине» (wdbc-drn).
    // Производное «ИЛИ», как Без сознания и Железная Клеть выше (аудит 25.12, удобство п.2):
    // отключили — Беспомощен сам; подключили — производная метка уходит, а наложенная МИ
    // по другой причине (хранимое значение) остаётся.
    system.sarcophagusHelplessNow = sarcophagusHelplessNow(
      system.sarcophagusInterred, hasRuleFlag(actor, DREADNOUGHT_PILOT_FLAG));
    if (system.sarcophagusHelplessNow && system.conditions) system.conditions.helpless = true;

    // Броня вынесена в rules/character/armour.mjs (wdbc-neez). Накопителей
    // сверху ей не нужно — считает по надетым предметам сама, — но четыре
    // её величины читают разделы ниже, поэтому она их возвращает.
    const { armorFromItems, armorVsType, armorVsSubtype, propFlagsByLoc, sealedCoverage, layersByLoc } =
      prepareArmourDerived(actor, system);
    // ── Снятый шлем ────────────────────────────────────────────────────────
    // Показатель «сколько ОБ на голову даёт снаряжение» считается ДО снятия:
    // иначе галочка исчезла бы вместе с бронёй и шлем нельзя было бы надеть.
    system.gearHeadAP = armorFromItems.head;
    const helmetOff = !!system.helmetOff && isFeatureEnabled("helmetless");
    system.helmetlessActive = helmetOff && armorFromItems.head > 0;
    // Теряются все ОБ на голове от носимой брони (естественная броня остаётся).
    if (system.helmetlessActive) { armorFromItems.head = 0; layersByLoc.head = []; }

    const armorManual = system.armor || {};
    // Ручные щиты (стр. 215): прикрывают зоны своим AP. Щит держат ПОВЕРХ брони,
    // поэтому не суммируем, а берём лучшее по каждой зоне — как и прочие AP.
    const shieldCoverage = shieldCoverageByLocation(actor);
    const shieldAP = Object.fromEntries(Object.entries(shieldCoverage).map(([l, v]) => [l, v.ap]));
    system.shieldArmor = shieldAP;
    // bestNoShield/shieldIsSource (core.json, «Типы Рукопашного Оружия»):
    // «...от атак спереди и с того боку, который прикрывает рука со щитом
    // (в арке 180°)» — геометрия арки системой не считается (нет отслеживания
    // угла атаки), поэтому решает ГМ галочкой «Цель вне арки щита» на кнопке
    // применения урона (attack-card.mjs/hooks.mjs); чтобы эту галочку вообще
    // было чем подкрепить, здесь держим АП БЕЗ щита рядом с обычным —
    // без этого «выключить щит на одном попадании» было бы нечем считать
    // (АР щита уже слит с остальной бронёй через Math.max, отдельно недоступен).
    const bestNoShield = (k) => Math.max(armorFromItems[k], armorManual[k] || 0, armorFloorLoc[k] || 0);
    const best = (k) => Math.max(bestNoShield(k), shieldAP[k] || 0);
    // shieldSourceLoc: щит реально дал максимум этой локации (а не был
    // перебит обычной бронёй) — только тогда «вне арки» вообще что-то меняет.
    const shieldSourceLoc = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k =>
      [k, (shieldAP[k] || 0) > 0 && (shieldAP[k] || 0) >= bestNoShield(k)]));
    // shieldPrimitiveLoc: тот же победивший щит имеет свойство Primitive.
    const shieldPrimitiveLoc = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k =>
      [k, !!(shieldSourceLoc[k] && shieldCoverage[k]?.primitive)]));
    // Взрывное Экранирование (мод щита И-10, core стр. 226): против шаблона взрыва AP щита вдвое — сколько AP
    // это добавляет локации сверх обычного лучшего (combat/damage.mjs, только при Blast и щите в арке).
    const shieldBlastExtra = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k =>
      [k, Math.max(0, Math.max(bestNoShield(k), shieldCoverage[k]?.blastAp || 0) - best(k))]));
    // Складываемая надбавка AP от эффектов (естественная броня Черт, броня
    // имплантов, что угодно ещё). Хранимое поле схемы — эффекты целятся в него
    // в фазе "initial", то есть ДО этого расчёта, тем же приёмом, что и
    // encumbrance.indexBonus. Ложится рядом с traitArmourAll: после снятия
    // шлема, поэтому естественная броня головы вместе с ним не теряется.
    // Естественная Броня и Машина не складываются (книга, Natural Armour (X)):
    // из общей суммы канала снимается меньшая из двух на каждой локации.
    const naMachOverlap = naturalMachineOverlap(actor);
    const baseFxArmor = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k =>
      [k, (Number(system.armorBonus?.[k]) || 0) - (naMachOverlap[k] || 0)]));
    // Бронник (глава 3, rules/resilience-talents.mjs): пока отмечено «броня
    // обслужена сегодня» (флаг гаснет в полночь по Календарю), +2 AP на всех
    // участках — тем же складываемым каналом, что надбавка эффектов, без
    // отдельного читателя в расчёте поглощения.
    const mongerAP = armourMongerBonus(actor, globalThis.game?.time?.worldTime ?? null);
    // Дар «Клешня» (core стр. 131, ответ Сергея 26.12): +4 AP на руке-клешне в Проявлении — тем же каналом.
    const clawAP = pincerArmourByArm(actor);
    const fxArmor = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k =>
      [k, (Number(baseFxArmor[k]) || 0) + mongerAP + (clawAP[k] || 0)]));
    // Свойство оружия Corrosive (wdbc-plsf): стойкая потеря AP в месте
    // попадания, пока броню не починят (combat/damage.mjs пишет сюда).
    const corrosion = system.armorCorrosion || {};
    const corroded = (k) => Math.max(0, (Number(corrosion[k]) || 0));
    // Естественная броня (трейты) + пер-локационная от имплантов складываются
    // с носимой/ручной — одной формулой по всем 6 локациям (AP_LOCATIONS,
    // constants/effect-keys.mjs), а не 6 повторенными вручную строками
    // (wdbc-ye6): правка формулы раньше требовала помнить, что менять её надо
    // сразу в шести местах.
    const armorAP = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k,
      Math.max(0, best(k) + traitArmourAll + traitArmorLoc[k] + (fxArmor[k] || 0) - corroded(k))
    ]));
    // Та же формула, но без вклада щита (bestNoShield вместо best) — только
    // для локаций, где щит реально победил (shieldSourceLoc); нужна кнопке
    // «Цель вне арки щита» (см. комментарий у bestNoShield выше).
    const armorAPNoShield = Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k,
      Math.max(0, bestNoShield(k) + traitArmourAll + traitArmorLoc[k] + (fxArmor[k] || 0) - corroded(k))
    ]));

    // Только носимое/ручное/щит, без естественной брони Черт и имплантов:
    // попадание в Глаз игнорирует AP шлема, а не всей головы (стр. 34).
    // Минус коррозия: она разъедает носимое, и разность armorAP − wornOnly
    // (естественная броня для правила Глаза) не должна плыть от Corrosive.
    const wornOnly = Object.fromEntries(Object.keys(armorAP).map(k => [k, Math.max(0, best(k) - corroded(k))]));

    // Sealed «полным комплектом» (стр. 228, wdbc-8b5): читает damage.mjs при
    // урона типа chemical — иммунитет, пока закрыты все 6 локаций.
    system.sealedFullSuit = Object.values(sealedCoverage).every(Boolean);

    // Фрейм Лексмеханика: T.b в расчёте поглощения урона −2 (rules/frames.mjs).
    const absorbTb = Math.max(0, tb + frameAbsorbTbMod(actor));
    system.absorption = {
      ...Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k, armorAP[k] + absorbTb])),
      toughnessBonus: absorbTb,
      armorOnly:      armorAP,
      wornOnly,
      vsType:         armorVsType,
      vsSubtype:      armorVsSubtype,
      // AP против подвида в ОДНОЙ локации (Укреплённые Рога, wdbc-1rno.10) и
      // броня глаз (Зрящие Рога). Нули заводятся здесь: эффект фазы final
      // (constants/effect-keys.mjs) «add» к несуществующему полю не ложится.
      // Читает combat/damage.mjs.
      vsSubtypeAt:    Object.fromEntries(Object.keys(AP_LOCATIONS).map(loc =>
        [loc, Object.fromEntries(Object.keys(armorVsSubtype).map(st => [st, 0]))])),
      eyeBonus:       0,
      propFlags:      propFlagsByLoc,
      // Слои носимой брони и лучшее из прочего носимого AP (ручное поле, пол,
      // щит) — для обнуления по предмету, а не по локации (wdbc-x1nz.2.81).
      layers:         layersByLoc,
      otherWorn:      Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k, Math.max(armorManual[k] || 0, armorFloorLoc[k] || 0, shieldAP[k] || 0)])),
      otherWornNoShield: Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k, Math.max(armorManual[k] || 0, armorFloorLoc[k] || 0)])),
      // Щит: АР без него (для «вне арки»), какие локации он реально даёт, и
      // какие из них — от Primitive-щита (core.json, «Типы Рукопашного
      // Оружия», разд. «Щит») — читает module/combat/damage.mjs.
      noShield:         Object.fromEntries(Object.keys(AP_LOCATIONS).map(k => [k, armorAPNoShield[k] + tb])),
      shieldSourceLoc,
      shieldPrimitiveLoc,
      shieldBlastExtra
    };

    // ── Навыки ────────────────────────────────────────────────────────────
    const skills = system.skills || {};
    const zombieSkillsLost = zombieNoSkills(actor);
    for (const [key, sk] of Object.entries(skills)) {
      const def     = SKILLS_DEF[key];
      const charVal = def ? (chars[def.char]?.total ?? 0) : 0;
      // Чумной Зомби «теряет все Навыки» — все как неизученные.
      let rankBonus = zombieSkillsLost ? -20 : (SKILL_RANKS[sk.rank]?.bonus ?? -20);
      if (rankBonus < 0 && skillPenaltyHalved.has(key)) rankBonus = Math.ceil(rankBonus / 2);
      // Постоянный модификатор с листа (wdbc-q4wb) — после ополовинивания
      // штрафа нетренированного: половинится именно штраф ранга (Талант
      // вроде «Внимательный к деталям»), а не прибавка от снаряжения.
      sk.total = charVal + rankBonus + (Number(sk.mod) || 0);
    }
    // Цепи Стремительности (Дикий Псайкер): W вместо A в Acrobatics и Dodge.
    applyAlacritySkills(actor, skills, chars);

    // ── Групповые навыки ──────────────────────────────────────────────────
    const groupSkills = system.groupSkills || {};
    // Infused Knowledge / Вложенные Знания (sage.core.infusedKnowledge, пачка J, решение
    // владельца 24.10.2026): «считается имеющим все Common Lore и Scholastic Lore
    // изученными на +0» — только для ТЕСТОВ: итог записи не ниже +0. Ступень (entry.rank)
    // не трогаем: пороги Талантов и требования Lore (constants/talent-requirements.mjs) и
    // стоимость продвижения смотрят на неё, а не на итог. Опознаётся по имени — копия
    // на акторе до «Обновить мир» ещё без записи Конструктора.
    const infusedKnowledge = [...actor.items].some(i => i.type === "talent"
      && (itemHasName(i, "Infused Knowledge") || itemHasName(i, "Вложенные Знания")));
    for (const [groupKey, entries] of Object.entries(groupSkills)) {
      if (!Array.isArray(entries)) continue;
      const def     = GROUP_SKILLS_DEF[groupKey];
      const loreFloor = infusedKnowledge && (groupKey === "commonLore" || groupKey === "scholasticLore");
      for (const entry of entries) {
        // Спец-навык может иметь свою базовую характеристику (entry.char),
        // иначе берётся характеристика группы по умолчанию.
        const entryChar = entry.char || def?.char;
        const charVal   = entryChar ? (chars[entryChar]?.total ?? 0) : 0;
        let gRankBonus  = zombieSkillsLost ? -20 : (SKILL_RANKS[entry.rank]?.bonus ?? -20);
        if (gRankBonus < 0 && skillPenaltyHalved.has(groupKey)) gRankBonus = Math.ceil(gRankBonus / 2);
        if (loreFloor && gRankBonus < 0) gRankBonus = 0;
        // Постоянный модификатор специализации (wdbc-q4wb) — то же поле, что
        // у обычных Навыков, только хранится в записи списка, а не в схеме
        // (групповые Навыки — свободный список специализаций).
        entry.total = charVal + gRankBonus + (Number(entry.mod) || 0);
      }
    }
    // Штраф неизученной специализации по группе — тот же расчёт, что у записи с rank
    // «untrained»: список «бросить неизученным» (rules/skill-untrained.mjs::untrainedSpecChoices).
    system.groupSkillUntrainedBonus = {};
    for (const groupKey of Object.keys(GROUP_SKILLS_DEF)) {
      let b = zombieSkillsLost ? -20 : (SKILL_RANKS.untrained?.bonus ?? -20);
      if (b < 0 && skillPenaltyHalved.has(groupKey)) b = Math.ceil(b / 2);
      if (infusedKnowledge && (groupKey === "commonLore" || groupKey === "scholasticLore") && b < 0) b = 0;
      system.groupSkillUntrainedBonus[groupKey] = b;
    }

    // ── Вес ───────────────────────────────────────────────────────────────
    // «Нейтрализует собственный вес в расчёте переносимого веса» (стр. 233,
    // «СИЛОВАЯ БРОНЯ») — прочитано ещё раз по картинке страницы (текстовый
    // слой PDF был обманчив: двухколоночная вёрстка визуально ставит общий
    // список свойств рядом с ПЕРВОЙ таблицей модели — Лёгкой Силовой — из-за
    // чего предыдущее чтение приняло общее правило за особенность только этой
    // модели). На самом деле абзац «Вся силовая броня, имеет свойства Hard,
    // Heavy и Sealed…» и список ниже — общее описание ВСЕЙ силовой брони,
    // ДО таблиц конкретных моделей; ни в одном из блоков самих моделей (Light/
    // Sabbat/Power Armour/Dragon Scale/Vrantine) вес отдельно не оговаривается
    // — только отличия от этого общего правила. Аспектная броня Аэльдари
    // (armorType "aspect") к этой главе не относится, её не трогаем.
    // Книга также разделяет ВКЛЮЧЕННУЮ и ВЫКЛЮЧЕННУЮ силовую броню — «Она
    // более не подавляет свой вес» в выключенном состоянии. Учитываем через
    // system.active (те же имя/семантика, что у armorMod.activatable/active,
    // см. комментарий у поля в data/item/armor.mjs) — по умолчанию true, так
    // что существующие предметы паков ведут себя как раньше, пока игрок сам
    // не выключит броню тумблером на листе предмета. Другие последствия
    // выключенной брони (Max.A 35, штрафы −10/−40 на действия) книга
    // описывает тоже, но здесь не реализованы — отдельная, более крупная
    // задача, не часть этой правки.
    let totalWeight = 0;
    // Вес брони, которая «несёт себя сама», — отдельно: для полёта с Limited
    // Lift она его не гасит (rules/limited-lift.mjs).
    let selfCarriedArmourWeight = 0;
    // Лафет (мод И-12, core стр. 171): оружие на лафете и сам лафет «перемещают, используя вес Толкания вместо
    // Ношения» — в Нагрузку не идут; предел Толкания — за столом.
    const carriageIds = carriageItemIds(actor);
    for (const item of actor.items) {
      const s = item.system;
      if (carriageIds.has(item.id)) continue;
      // Хранится не при себе (wdbc-6rj, stored): склад/кузов/каюта — вне
      // Нагрузки целиком, не только «несёт себя сама» ниже. «Используется»/
      // «Носится» (equipped=true/false без stored) по-прежнему весят —
      // только само отсутствие рядом с телом снимает вес.
      if (s.stored) continue;
      const w = parseFloat(s.weight) || 0;
      if (item.type === "armor" && s.equipped && ((s.armorType === "power" && s.active) || s.weightless)) {
        selfCarriedArmourWeight += w;
        continue; // несёт свой вес сама
      }
      if (["gear","drug","tool","ammo","weapon"].includes(item.type)) {
        totalWeight += w * (parseInt(s.quantity) || 1);
      } else {
        totalWeight += w;
      }
    }
    system.encumbrance.current = Math.round(totalWeight * 100) / 100;

    // ── Гравитация сцены (виджет «Окружающая Среда») ────────────────────────
    // Вес снаряжения ×G (стр. 483-484) — берём сцену конкретного токена
    // (важно для несвязанных токенов одного актёра на разных сценах),
    // иначе текущую сцену канвы/её замену. Ёмкость (carry/lift/push ниже)
    // не трогаем — она посчитана как «ёмкость при 1G», штраф/бонус
    // гравитации применяется к текущему весу снаряжения, а не к ней.
    const envScene = actor.token?.parent ?? canvas?.scene ?? game.scenes?.current ?? null;
    // 0 G (невесомость) — честный ноль, не «нет данных»: прежнее `|| 1` превращало
    // его в 1 G, и вес снаряжения оставался полным (0-g-1-g-rules-character-mjs-992).
    // Подставляем 1 G только когда число не читается вовсе.
    const rawGravity = envScene ? Number(readEnvForScene(envScene).gravity) : 1;
    const gravity  = Number.isFinite(rawGravity) ? rawGravity : 1;
    system.encumbrance.gravity          = gravity;
    // Масса тела (core-11 п.1.4, стр. 484): при высокой G «персонаж считается
    // носящим дополнительный вес, равный его собственному весу ×(G–1)», при
    // низкой — «отнимает свой собственный вес ×(1–G) от веса носимого
    // снаряжения». Одна формула вес×(G−1) на оба случая, итог не ниже 0. Вес
    // тела — system.bio.weight (вкладка Внешность); пусто — 0, как раньше:
    // книга числа по умолчанию не даёт. В невесомости ограничений нет вовсе.
    const bodyWeight = Math.max(0, Number(system.bio?.weight) || 0);
    const bodyLoad = gravity > 0 ? bodyWeight * (gravity - 1) : 0;
    system.encumbrance.bodyLoad         = Math.round(bodyLoad * 100) / 100;
    system.encumbrance.effectiveCurrent = Math.max(0, Math.round((totalWeight * gravity + bodyLoad) * 100) / 100);

    const sb = chars.s?.bonus ?? 0;
    // Феодальный мир, «Житие тяжкое»: +1 к S.b именно для грузоподъёмности.
    const hwCarry = HOMEWORLD_BY_KEY[actor.items.find(i => i.type === "homeworld")?.system?.key]?.carryBonus || 0;
    // ── Ношение/Подъём/Толкание (стр. 27) ───────────────────────────────────
    // Все три числа берутся из ОДНОЙ строки таблицы Максимального Веса
    // (helpers/utils.mjs, carryRow): у книги это три отдельных столбца, и
    // прежний вывод Подъёма/Толкания сдвигом строки на +1/+2 совпадал с ней
    // только у слабых персонажей.
    // indexBonus.all сдвигает БАЗОВЫЙ индекс — значит влияет на все три сразу,
    // тогда как indexBonus.carry/.lift/.push бьёт только по своей категории
    // поверх базы: так Конструктор («Механика», запись kind:"weight")
    // реализует и «Общее», и точечные категории одним механизмом.
    // indexBonus.* — обычные ХРАНИМЫЕ поля, безопасные целью для ActiveEffect
    // в фазе "initial" (СТАВИТСЯ ДО этого расчёта, не после — в отличие от
    // .carry/.lift/.push/.max, которые сами производные и берут "final").
    const ib = system.encumbrance.indexBonus || {};
    const baseIdx = sb + tb + hwCarry + (ib.all || 0);
    const cogMult = cogitorCarryMultiplier(actor); // Когитор, Стадия 2: ношение, подъём и толкание ×2
    // Четвероногий (X): «удваивает… вес Ношения» (rules/quadruped.mjs); Подъём и
    // Толкание книга не упоминает — не трогаются.
    system.encumbrance.carry = carryRow(baseIdx + (ib.carry || 0)).carry * quadrupedMultiplier(actor) * cogMult;
    system.encumbrance.lift  = carryRow(baseIdx + (ib.lift  || 0)).lift * cogMult;
    system.encumbrance.push  = carryRow(baseIdx + (ib.push  || 0)).push * cogMult;
    system.encumbrance.max = system.encumbrance.carry;
    system.homeworldCarryBonus = hwCarry;
    // Limited Lift / Ограниченная Подъёмная Сила (Гарпия): своё Ношение для
    // полёта — без S от брони, а груз — с весом брони, что для ходьбы несёт
    // себя сама. Читает окно Полёта (combat/movement-actions.mjs).
    if (hasRuleFlag(actor, LIMITED_LIFT_CAPABILITY)) {
      const flightSb = flightStrengthBonus(chars.s, armorCharBonus.s);
      const flightCarry = carryRow(flightSb + tb + hwCarry + (ib.all || 0) + (ib.carry || 0)).carry;
      system.encumbrance.flight = limitedLiftStatus({
        load: (totalWeight + selfCarriedArmourWeight) * gravity, carry: flightCarry
      });
    } else system.encumbrance.flight = null;

        // ── Опыт ──────────────────────────────────────────────────────────────
    // Ловит на Лету / Fast Learner (X): +X% к стартовому опыту и опыту за
    // сессию (ГМ округляет вверх), X = рейтинг Черты, разный у рас (10/15/20/25).
    // Готового derived-поля под «+X% к прибавляемому опыту» нет — начисление
    // разовое (диалог module/apps/stat-log.mjs), а не пересчитываемое каждый
    // prepareData(), поэтому ActiveEffect тут не работает (некуда бить: сумма
    // не хранится, а вводится). Здесь только живой процент с Черты — читает его
    // тот же диалог в момент прибавления опыта.
    const fastLearner = actor.items.find(i => i.type === "trait"
                                           && (itemHasName(i, "Fast Learner") || itemHasName(i, "Ловит на Лету")));
    // Сплайс, Gene-Splice: каждая дополнительная адаптация (сверх трёх
    // обязательных) снимает 5% — rules/splice-adaptations.mjs.
    system.fastLearnerBonus = fastLearner
      ? fastLearnerWithAdaptations(Number(fastLearner.system?.rating) || 0, spliceExtraAdaptations(actor))
      : 0;

    // Автосумма цен характеристик
    let autoCharCost = 0;
    for (const char of Object.values(chars)) {
      autoCharCost += (char.cost || 0);
    }
    // Бесчестие, купленное за опыт (core-10 п.2): 100 xp за 1 Inf.
    autoCharCost += infamyXpSpent(actor);
    system.experience.spentChar = autoCharCost;

    let autoSkillCost = 0;
    for (const sk of Object.values(skills)) autoSkillCost += (sk.cost || 0);
    for (const group of Object.values(groupSkills)) {
      if (Array.isArray(group)) {
        for (const entry of group) autoSkillCost += (entry.cost || 0);
      }
    }
    // Гипно-Программирование (Когнитэ): ступени уникального Навыка лежат флагом на Черте.
    system.experience.spentSkills = autoSkillCost + hypnoXpSpent(actor);

    // Автосумма цен талантов: ручной список «Развития» + купленные таланты-предметы
    // (через пикер; стартовые с генерации имеют cost 0 и не учитываются, стр. 23-24).
    let autoTalentCost = 0;
    if (Array.isArray(system.advanceTalents)) {
      for (const t of system.advanceTalents) autoTalentCost += (parseInt(t?.cost) || 0);
    }
    // Психосилы/Техночудеса (item.system.cost) — синхронно с вкладками «ПСИ»/
    // «Техно», каждая идёт в свою строку Опыта. Элитные архетипы (стр. 114):
    // цена лежит на самом предмете и уже посчитана с множителем за предыдущие —
    // сумма по предметам, а не отдельный счётчик, снятый с листа архетип обязан
    // вернуть опыт сам, без ручной правки. Стоимость поддержания психосил
    // (sustainedCost, читается ниже в блоке system.psyker) — тот же
    // psychicPower, что и autoPsyCost, поэтому считается в том же проходе.
    // Независимые аккумуляторы, один проход по actor.items вместо четырёх.
    let autoPsyCost = 0, autoTechCost = 0, autoEliteCost = 0, sustainedCost = 0;
    for (const it of actor.items) {
      switch (it.type) {
        case "talent": autoTalentCost += (parseInt(it.system?.cost) || 0); break;
        case "psychicPower":
          // wdbc-exjp: runeLearnCost — отдельная трата опыта на Руну Сигиллитов
          // этой же психосилы (module/rules/sigillite-runes.mjs), складывается
          // с ценой изучения самой силы в ту же строку «На психосилы» — обе
          // траты психокера, книга не разводит их по разным бюджетам.
          autoPsyCost += (parseInt(it.system?.cost) || 0) + (parseInt(it.system?.runeLearnCost) || 0);
          if (it.system?.isSustained) sustainedCost += (it.system?.sustainCost ?? 1);
          break;
        case "techPower": autoTechCost += (parseInt(it.system?.cost) || 0); break;
        case "eliteArchetype": autoEliteCost += (parseInt(it.system?.paidCost) || 0); break;
      }
    }
    // Рана в Реальности (Талант Псайканы, пачка I2): психосилы, помеченные «бесплатными», не снижают
    // тPR — платится только то, что осталось (rules/wound-in-reality.mjs). Без Таланта — не меняет ничего.
    if (sustainedCost > 0) sustainedCost = woundSustainSplit(actor).paid;
    // Зеркальная Душа (Архимаг): силы на копии души тPR не снижают.
    if (sustainedCost > 0) sustainedCost = Math.max(0, sustainedCost - mirrorSoulCost(actor));
    // Цикл (X) (книга стр. 289, rules/psy-cycle.mjs): силы, поддержанные при эPR ≥ X, тPR не стоят.
    if (sustainedCost > 0) sustainedCost = Math.max(0, sustainedCost - cycleFreeCost(actor));
    // Эфирные Жилы (core стр. 268): одна поддерживаемая сила тPR не стоит.
    if (sustainedCost > 0) sustainedCost = Math.max(0, sustainedCost - aetherVeinsSustainRelief(actor));
    // Клинки Братства (Кенетаи): сила, разделённая с клинками союзников, держится как ещё одна сила.
    sustainedCost += brotherhoodSustainCost(actor);
    // Лесные Духи: поддержание каждого сверх первого — отдельно (rules/psy-creatures.mjs).
    sustainedCost += creatureSustainExtra(actor);
    system.experience.spentTalents = autoTalentCost;
    system.experience.spentPsy = autoPsyCost;
    system.experience.spentTech = autoTechCost;
    // Симбиоз Одержимого (596-r3): 250 xp за пункт — в тратах Элитного архетипа (rules/twin-spirit.mjs).
    system.experience.spentElite = autoEliteCost + symbiosisXpSpent(system.possession?.symbiosis);

    const spentTotal =
      (system.experience.spentChar    || 0) +
      (system.experience.spentSkills  || 0) +
      (system.experience.spentTalents || 0) +
      (system.experience.spentPsy     || 0) +
      (system.experience.spentTech    || 0) +
      (system.experience.spentElite   || 0) +
      (system.experience.spentOther   || 0);

    system.experience.spent   = spentTotal;
    system.experience.current = (system.experience.total || 0) - spentTotal;

    // Движение вынесено в rules/character/movement.mjs (wdbc-neez). Ему нужны
    // три накопителя, собранных проходами по предметам выше — это и есть
    // тот случай, где единый проход мешает разбиению (см. wdbc-uvap).
    const agBonus = chars.ag?.bonus ?? 0;
    prepareMovementDerived(actor, system, { chars, agBonus, traitSizeMod,
                                            traitSizeModNoSpd, traitSpeedMod });
    // Хвост пересчёта — Инициатива, Когниция, Энергия, Пси-Рейтинг — вынесен
    // в rules/character/final-pools.mjs (wdbc-neez): он последний в функции и
    // считается из уже готовых чисел, поэтому выносится без риска для порядка.
    prepareFinalPools(actor, system, { chars, agBonus, traitInitMod, implantEnergyMax, implantCoilEnergyMax,
                                       sustainedCost, implantCompBonus, techFocusInstalled });
    // Parasite/Паразит (Трейт — общий, wdbc-ux8a): Инициатива паразита —
    // после prepareFinalPools, иначе её перезапишут. Характеристики
    // подставлены раньше, в цикле характеристик (wdbc-bjy1.4).
    applyParasiteFusion(actor, system);
}
