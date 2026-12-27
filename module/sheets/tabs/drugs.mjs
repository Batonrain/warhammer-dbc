// module/sheets/tabs/drugs.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Препараты: тест зависимости. Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, charBookAbbr } from "../../constants/characteristics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { _degWord, resolveCharFormula, esc } from "../../helpers/utils.mjs";
import { conditionAdjustFields, conditionApplyFields, conditionRemoveFields,
         fatigueChangeFields, announceFatigueChange } from "./conditions.mjs";
import { collectTestMods } from "../../rules/roll-mods.mjs";
import { antivenomImmune } from "../../rules/medic-chemistry.mjs";
import { stunTaintFor, STUN_TAINT_ACTOR_FLAG } from "../../rules/stun-taint.mjs";
import { expiryAtFor } from "../../rules/drug-expiry.mjs";
import { isTimedUnit, drugExpiryAt, roundsCounterFor, charDamageStats, drugDurationLabel, testModsLabel, drugAblativeGrant } from "../../rules/drug-effects.mjs";
import { mechRollData } from "../../rules/mech-formula.mjs";
import { applyCharDamage } from "../../combat/char-damage.mjs";
import { computeWoundHealing } from "./wounds.mjs";
import { woundLossUpdates } from "../../rules/wounds.mjs";
import { conditionLevelField, conditionLabel, CONDITIONS } from "../../constants/conditions.mjs";
import { maybeGrantEnjoymentPain } from "../../combat/enjoyment.mjs";
import { isAlcoholItem, applyAlcoholDrink } from "../../combat/alcohol.mjs";
import { noteWoundsRestored, woundsRestored } from "../../combat/heal-target.mjs";
import { postTestCard, rollStatLine } from "../../helpers/test-card.mjs";
import { hasRuleFlag, ruleFlagLabels } from "../../rules/flags.mjs";
import { DRUG_AFTERMATH_IMMUNE_CAPABILITY, POISON_IMMUNE_CAPABILITY } from "../../rules/naga-traits.mjs";
import { bodyDrugImmunity } from "../../rules/body-drug-immunity.mjs";
import { ALCHEM_MONSTER, alchemDurationFactor, mustRerollSuccess } from "../../rules/replicant.mjs";
import { isReplicantSerum, takeSerum } from "../../combat/replicant.mjs";
// Спасбросок цели против яда (книга «Яды», wdbc-x1nz.4): характеристика +
// модификатор яда с предмета + модификатор его Качества — своя таблица,
// отдельная от общей module/constants/quality.mjs (та — для владельца).
import { poisonResistPart, isIngestedPoison } from "../../rules/poison-resist.mjs";
import { poisonResistReroll } from "../../rules/squat-traits.mjs";
import { rollD100WithReroll } from "../../rules/test-kind-widget.mjs";
// «Иммунных к психосилам (вроде Парий)» (книга «Эликсиры») — книжный пример
// буквально совпадает с уже реализованной расой: Пария несёт capabilityKey
// "pariah.self" прямо на расовой Черте (не аура, не сцена — простой флаг
// «это Пария», rules/null-zones.mjs), это и есть читаемый примитив под
// книжный пример. Другие источники «иммунитета к психосилам целиком» (From
// Beyond и т.п.) им не покрываются — см. отчёт/задачу Sahara.
import { PARIAH_SELF, PARIAH_SCAR_FLAG, supernaturalHealAllowed } from "../../rules/null-zones.mjs";

/** Чародейский эликсир не лечит Раны касания Парии (аудит 20); прочие препараты — лечат. @returns {{allowed:number, blocked:number}} */
const drugHealable = (actor, n, elixir) => elixir
  ? supernaturalHealAllowed(actor.system, actor.getFlag?.("warhammer-dbc", PARIAH_SCAR_FLAG), n) : { allowed: n, blocked: 0 };
const pariahLine = blocked => `${blocked} Ран от касания Парии эликсир не лечит — только обычное лечение.`;
// Иммунитет/бонус цели против психосил для Эликсиров (книга «Эликсиры»,
// wdbc-x1nz.4): опознание Таланта «Bastion of Iron Will» по имени предмета
// (module/rules/ability-by-key.mjs::hasAbility) — НЕ hasTalentCapability:
// у Таланта в паке только запись testMod (область psychicPower), без
// отдельной записи kind:"capability" под ключ psyResist.core.
// bastionOfIronWill (test/rules/talent-capability-stale-copy.test.mjs
// проверяет именно её — заводить дубль ради одной этой проверки не нужно).
import { hasAbility } from "../../rules/ability-by-key.mjs";

/** «Bastion of Iron Will» (английская половина — как в CAPABILITIES[key].source). */
const BASTION_OF_IRON_WILL_NAME = "Bastion of Iron Will";
const hasBastionOfIronWill = actor => hasAbility(actor, "psyResist.core.bastionOfIronWill", BASTION_OF_IRON_WILL_NAME, "talent");
// Snake Eater / Пожиратель Змей (Талант Стойкости, глава 3): урон ядов и
// длительность ядов/пост-эффектов вдвое меньше (окр.▲).
import { snakeEaterHalve, hasResilienceTalent } from "../../rules/resilience-talents.mjs";
import { DRUG_DOSES_FLAG, doseKey, logDose, dosesThisWeek, weeklyDoseLimit, addictionCheckFor, isHookedUp, hookUpMinDose } from "../../rules/drug-doses.mjs";
// Зависимость: комбинированный тест, частота приёма, штраф без дозы, срыв (wdbc-gyqf2).
import { addictionTestParts, lowestPart, parseFrequency, readWithdrawalEntries, drugKey, breakTestState, breakTestMod, addictionRecords,
         isAddictedTo, withdrawalStatusLabel } from "../../rules/drug-withdrawal.mjs";
import { startWithdrawal, endWithdrawal, markBreakTested } from "../../combat/drug-withdrawal.mjs";
// Шумовой Десантник (Sahara 1-54b9): Нектар Богов и Дистиллированная Мука читают каждую принятую дозу.
import { nectarOfTheGodsOnDose, hasNectarOfTheGods } from "../../combat/noise-marine.mjs";
import { noteDrugTaken } from "../../combat/distilled-torment.mjs";
import { testOutcome } from "../../rules/roll-outcome.mjs";
// New Men / Новые Люди (Йигори): срок вдвое, без пост-эффекта, разовый эффект
// медикамента вдвое (module/rules/new-men.mjs).
import { newMenDrugDuration, newMenInstantMedicine, halvesInstantMedicine,
         ignoresDrugSideEffects, halveDown } from "../../rules/new-men.mjs";

// wdbc-1rno (кластер Дары Богов — Слаанеш): «Владыка Праздности» — «Персонаж
// приобретает иммунитет к любым пост-эффектам и зависимостям от употребления
// наркотиков». Тест Зависимости (rollAddictionTest ниже) — единственное место
// движка, где вообще возникает зависимость (запись флага актора
// drugWithdrawal, раньше — system.addiction.isAddicted)/состояние
// "addicted" — им и гасим: обладатель Дара никогда не проваливает и никогда
// не остаётся зависимым, каким бы ни был бросок. «Никаких негативных
// эффектов от еды (включая яды в пище)» и «не набирает вес от обжорства» —
// не смоделированы: в системе нет ни механики яда именно ЧЕРЕЗ еду (Toxic —
// общее свойство оружия/укуса, не пищи), ни трекера веса тела персонажа
// (rig.mjs весит только снаряжение) — читать/гасить нечего, честно остаётся
// текстом Дара (capabilities.mjs).
export const LORD_OF_SLOTH_CAPABILITY = "gift.slaanesh.lordOfSloth";

/**
 * Откуда у актора иммунитет к пост-эффектам и зависимости от наркотиков —
 * подпись для карточки, или "" (иммунитета нет). Два источника с одним и тем
 * же книжным текстом: Дар Слаанеш «Владыка Праздности» и Изуверская
 * Физиология Наги (rules/naga-traits.mjs, та же фраза у Сслита).
 */
export function drugAftermathImmunity(actor) {
  if (hasRuleFlag(actor, LORD_OF_SLOTH_CAPABILITY)) return "Дар Слаанеш «Владыка Праздности»";
  if (hasRuleFlag(actor, DRUG_AFTERMATH_IMMUNE_CAPABILITY)) {
    return ruleFlagLabels(actor, DRUG_AFTERMATH_IMMUNE_CAPABILITY)[0] || "Иммунитет к пост-эффектам";
  }
  return "";
}

const DELIVERY_RU = {
  injection: "Инъекция",
  gas: "Газ/Аэрозоль",
  liquid: "Жидкость",
  smoke: "Курение",
  patch: "Припарка",
  pill: "Таблетка",
  food: "Еда",
  wound: "Рана",
  contact: "Контакт",
  gas_contact: "Газ-Контакт",
  gas_eye: "Газ-Глаза"
};

const DRUG_CATEGORY_ICON = {
  medicine: "💊",
  narcotic: "💉",
  poison: "☠️",
  elixir: "⚗️"
};

function rollTermsExpression(roll, fallback = "") {
  if (!roll.terms) return fallback;
  const parts = [];
  for (const term of roll.terms) {
    if (term.results) {
      const sum = term.results
        .filter(r => r.active)
        .reduce((acc, r) => acc + r.result, 0);
      parts.push(`[${sum}]`);
    } else if (term.operator !== undefined) {
      parts.push(term.operator);
    } else if (term.number !== undefined) {
      parts.push(String(term.number));
    }
  }
  return parts.join("");
}

function rollTermsText(roll, total) {
  const expression = rollTermsExpression(roll);
  return expression ? `${expression} = ${total}` : String(total);
}

/**
 * Применяет «доп.» (мульти-) эффекты блока к цели: снятие Обескровливания,
 * лечение по формуле, доп. Усталость, непоглощаемый урон в Раны.
 */
export async function applyEffectExtras(target, fx, { halveHeal = false, poisonSource = false, elixir = false } = {}) {
  const updates = {};
  const lines = [];
  const rolls = [];
  if (!fx) return { updates, lines, rolls };
  const chars = target.system.characteristics;

  if (fx.removesHaemorrhagingLevels > 0) {
    Object.assign(updates, conditionAdjustFields(target, "haemorrhaging", -fx.removesHaemorrhagingLevels));
    lines.push(`${rollIcon("blood","#ff6b6b")}Снято ур. Обескровливания: <b>${fx.removesHaemorrhagingLevels}</b>`);
  }

  if (fx.healFormula) {
    try {
      const r = await new Roll(resolveCharFormula(fx.healFormula, chars)).evaluate();
      rolls.push(r);
      // Разовый эффект медикамента у Нового Человека — вдвое (окр.▼).
      const healed = halveHeal ? halveDown(r.total) : r.total;
      const heal = drugHealable(target, healed, elixir);
      Object.assign(updates, computeWoundHealing(target.system, heal.allowed));
      lines.push(`${rollIcon("heart","#ff8a8a")}Лечение: <b>${fx.healFormula}</b> = <b>${r.total}</b>${halveHeal ? ` → Новые Люди: вдвое = <b>${healed}</b>` : ""}`);
      if (heal.blocked > 0) lines.push(pariahLine(heal.blocked));
    } catch(e) {
      console.error("healFormula:", e);
    }
  }

  // Доп. Усталость НЕ пишется в updates, а отдаётся дельтой (wdbc-x1nz.2.95):
  // applyDrug/triggerAfterEffect складывают её со своими изменениями
  // Усталости и пишут ОДИН патч через fatigueChangeFields (порог обморока,
  // Саркофаг). Раньше каждая ветка писала fatigue.value поверх соседней.
  let fatigueDelta = 0;
  if (fx.grantsFatigue > 0) {
    fatigueDelta = Number(fx.grantsFatigue) || 0;
    lines.push(`${rollIcon("warn","#ffb84d")}Усталость +<b>${fx.grantsFatigue}</b>`);
  }

  if (fx.woundDamage) {
    try {
      const r = await new Roll(resolveCharFormula(fx.woundDamage, chars)).evaluate();
      rolls.push(r);
      // Пожиратель Змей: «получаемый урон от ядов вдвое меньше (окр.▲)» — урон яда (категория poison).
      const dealt = poisonSource ? snakeEaterHalve(target, r.total) : r.total;
      Object.assign(updates, woundLossUpdates(target.system, dealt));
      lines.push(`${rollIcon("burst","#ff6b6b")}Непоглощаемый урон в Раны: <b>${fx.woundDamage}</b> = <b style="color:#8b0000;">${r.total}</b>${dealt !== r.total ? ` → Пожиратель Змей: <b style="color:#8b0000;">${dealt}</b>` : ""}`);
    } catch(e) {
      console.error("woundDamage:", e);
    }
  }

  return { updates, lines, rolls, fatigueDelta };
}

/**
 * Все изменения Усталости одного препарата — одним патчем через
 * fatigueChangeFields (wdbc-x1nz.2.95): снятие уровней, «снять Усталость
 * целиком», наложение и доп. Усталость из applyEffectExtras. Раньше каждая
 * ветка читала старое значение и писала своё поверх соседней, и ни одна не
 * проверяла порог обморока.
 * @returns {object|null} итог fatigueChangeFields (для announceFatigueChange) или null — Усталость не трогается
 */
function drugFatigueChange(actor, { delta = 0, zero = false, touched = false } = {}) {
  if (!touched) return null;
  const base = zero ? 0 : (Number(actor.system.fatigue?.value) || 0);
  return fatigueChangeFields(actor, base + delta);
}

export async function applyDrug(owner, item, recipient = null) {
  const sys = item.system;
  const actor = recipient || owner;
  const applyToOther = actor !== owner;
  const qty = (sys.quantity || 0) - 1;

  if (qty < 0) {
    ui.notifications.warn(`Препарат «${item.name}» закончился!`);
    return;
  }

  // Иммунитет к ядам (Изуверская Физиология Наги и т.п., rules/naga-traits.mjs):
  // доза яда потрачена, но на этого получателя не действует вовсе.
  if (sys.drugCategory === "poison" && hasRuleFlag(actor, POISON_IMMUNE_CAPABILITY)) {
    await item.update({ "system.quantity": qty });
    const src = ruleFlagLabels(actor, POISON_IMMUNE_CAPABILITY)[0] || "Иммунитет к ядам";
    await postTestCard(owner, {
      icon: rollIcon("shield", "#4dffa6"), title: `${esc(item.name)} → ${esc(actor.name)}`,
      threshold: `<div class="roll-threshold">${esc(src)} — иммунитет к ядам.</div>`,
      rv: "—", outcome: `<span class="roll-success">Яд не действует (доза потрачена, осталось: ${qty}).</span>`
    }, { sound: false });
    return;
  }

  // Машина (core, стр. 108): «иммунен к … стимуляторам и лекарствам» — тот же исход, что у ядов.
  const bodyImmune = bodyDrugImmunity(actor, sys);
  if (bodyImmune) {
    await item.update({ "system.quantity": qty });
    await postTestCard(owner, {
      icon: rollIcon("shield", "#4dffa6"), title: `${esc(item.name)} → ${esc(actor.name)}`,
      threshold: `<div class="roll-threshold">${esc(bodyImmune)}.</div>`,
      rv: "—", outcome: `<span class="roll-success">Препарат не действует (доза потрачена, осталось: ${qty}).</span>`
    }, { sound: false });
    return;
  }

  // Противоядие (Талант Медика, rules/medic-chemistry.mjs): 24 часа иммунитета к этому яду.
  if (sys.drugCategory === "poison" && antivenomImmune(actor, item.name, game.time?.worldTime ?? 0)) {
    await item.update({ "system.quantity": qty });
    await postTestCard(owner, {
      icon: rollIcon("shield", "#4dffa6"), title: `${esc(item.name)} → ${esc(actor.name)}`,
      threshold: `<div class="roll-threshold">Противоядие — иммунитет к этому яду на 24 часа.</div>`,
      rv: "—", outcome: `<span class="roll-success">Яд не действует (доза потрачена, осталось: ${qty}).</span>`
    }, { sound: false });
    return;
  }

  // Спасбросок цели против яда (книга «Яды»: «пройти тест … или получить …»;
  // Sahara wdbc-x1nz-4-56cd): бросается ДО эффекта, и прошедший тест эффект
  // отменяет — доза потрачена, яд не подействовал. Провал — эффект как раньше.
  if (sys.drugCategory === "poison") {
    const resist = await rollPoisonResistTest(actor, item);
    if (resist?.success) {
      await item.update({ "system.quantity": qty });
      await postTestCard(owner, {
        icon: rollIcon("shield", "#4dffa6"), title: `${esc(item.name)} → ${esc(actor.name)}`,
        threshold: `<div class="roll-threshold">${esc(actor.name)} выдержал яд (спасбросок выше).</div>`,
        rv: "—", outcome: `<span class="roll-success">Яд не подействовал (доза потрачена, осталось: ${qty}).</span>`
      }, { sound: false });
      return;
    }
  }

  // Эликсиры не действуют на цель, иммунную к психосилам целиком, или имеющую
  // суммарный встречный бонус ≥ +20 против психосил (книга «Эликсиры»), кроме
  // как от самого Таланта Bastion of Iron Will — его носитель обходит ОБА
  // условия целиком (решение по этой задаче, wdbc-x1nz.4).
  //
  // Иммунитет к психосилам «целиком» — книжный пример «вроде Парий» читается
  // буквально: Пария несёт capabilityKey "pariah.self" прямо на расовой Черте
  // (rules/null-zones.mjs), это и есть примитив под книжный пример. ОСТАЛЬНЫЕ
  // источники иммунитета к психосилам целиком (трейт From Beyond и т.п.) этим
  // НЕ покрываются — capabilities.mjs несёт ключ trait.fromBeyond с пустым
  // reader (не читается нигде), и ни один предмет packs-src не заводит под
  // него grantFlag. Заведена задача Sahara (см. отчёт) — не изобретаем здесь
  // новый общий реестр «иммунитета к психосилам» под одну эту проверку.
  //
  // Суммарный бонус читается тем же общим сборщиком правил, что уже считает
  // «Бастион Железной Воли»/«Защитный Щит»/«Непреклонный» (rules/roll-mods.mjs
  // collectTestMods, тег psychicThreat — rules/resolve-test.mjs::effectAppliesTo,
  // scope psychicdirect/psychicmind/psychicpower). char:"wp" — встречный тест
  // против психосилы в этой системе идёт по Воле (как и у «Непреклонного»).
  if (sys.drugCategory === "elixir" && !hasBastionOfIronWill(actor)) {
    const isPariah = hasRuleFlag(actor, PARIAH_SELF);
    const psyBonus = collectTestMods(actor, { kind: "skill", char: "wp", psychicThreat: true }).total;
    if (isPariah || psyBonus >= 20) {
      await item.update({ "system.quantity": qty });
      const why = isPariah
        ? `<div class="roll-threshold">Пария — иммунитет к психосилам целиком.</div>`
        : `<div class="roll-threshold">Встречный бонус против психосил: <b>+${psyBonus}</b> (≥ +20).</div>`;
      await postTestCard(owner, {
        icon: rollIcon("shield", "#9d7cd8"), title: `${esc(item.name)} → ${esc(actor.name)}`,
        threshold: why,
        rv: "—", outcome: `<span class="roll-success">Эликсир не действует (доза потрачена, осталось: ${qty}).</span>`
      }, { sound: false });
      return;
    }
  }

  let resolvedRounds = 0;
  let rolledRounds = 0;   // срок до поправок получателя — по нему масштабируется срок по часам
  let durationRollStr = "";
  let durationRoll = null;

  if (sys.duration) {
    const chars = actor.system.characteristics;
    const resolvedFormula = resolveCharFormula(sys.duration, chars, actor.system.corruptionBonus ?? 0);

    try {
      durationRoll = await new Roll(resolvedFormula).evaluate();
      resolvedRounds = durationRoll.total;
      rolledRounds = resolvedRounds;
      durationRollStr = rollTermsText(durationRoll, resolvedRounds);
      // Новые Люди: «время действия любого яда, наркотика или медикамента
      // вдвое (окр.▼)» — срок режется у ПОЛУЧАТЕЛЯ, а не у применившего.
      const halved = newMenDrugDuration(actor, resolvedRounds);
      if (halved !== resolvedRounds) {
        durationRollStr += ` → Новые Люди: вдвое = ${halved}`;
        resolvedRounds = halved;
      }
    } catch(e) {
      console.warn(`Не удалось бросить формулу длительности: ${sys.duration}`, e);
      durationRollStr = sys.duration;
    }
  }

  // Пожиратель Змей: «длительность Отравления, эффектов ядов … вдвое меньше
  // (окр.▲)» — срок яда режется у ПОЛУЧАТЕЛЯ.
  if (sys.drugCategory === "poison" && resolvedRounds && hasResilienceTalent(actor, "snakeEater")) {
    const halvedSnake = snakeEaterHalve(actor, resolvedRounds);
    if (halvedSnake !== resolvedRounds) {
      durationRollStr += ` → Пожиратель Змей: вдвое (окр.▲) = ${halvedSnake}`;
      resolvedRounds = halvedSnake;
    }
  }

  // Alchem Monster / Алхимическое Чудовище (Репликант): «удваивает
  // длительность всех наркотиков и ядов на себя» — на ПОЛУЧАТЕЛЕ, не на том,
  // кто вколол (rules/replicant.mjs).
  const durationFactor = alchemDurationFactor(sys.drugCategory, hasRuleFlag(actor, ALCHEM_MONSTER));
  if (durationFactor !== 1 && resolvedRounds) {
    resolvedRounds *= durationFactor;
    durationRollStr = `${durationRollStr} ×${durationFactor} (Алхимическое Чудовище) = ${resolvedRounds}`;
  }

  // Срок по игровому времени (поле gameMinutes, rules/drug-expiry.mjs): те же
  // поправки получателя, что у срока выше (Новые Люди вдвое, Пожиратель Змей,
  // Алхимическое Чудовище), — пропорционально ему. null — вручную.
  // Срок в единицах книги (durationUnit, rules/drug-effects.mjs) — бросок срока
  // уже с поправками получателя; без единицы — прежнее поле gameMinutes.
  const unit = sys.durationUnit || "";
  const gameMinutes = (Number(sys.gameMinutes) || 0) * (rolledRounds > 0 ? resolvedRounds / rolledRounds : 1);
  const expiresAt = isTimedUnit(unit)
    ? drugExpiryAt(resolvedRounds, unit, game.time.worldTime)
    : expiryAtFor({ gameMinutes }, game.time.worldTime);
  // Счётчик Раундов боя — только у срока в Раундах («60 ход.» у часового
  // Потрошителя вводил в заблуждение); без единицы — как раньше.
  const roundsLeft = unit ? roundsCounterFor(resolvedRounds, unit) : resolvedRounds;

  const itemUpdates = {
    "system.quantity": qty,
    "system.activeEffect.isActive": true,
    "system.activeEffect.isAfterEffect": false,
    "system.activeEffect.appliedAt": game.time.worldTime,
    "system.activeEffect.expiresAt": expiresAt,
    "system.activeEffect.roundsRemaining": roundsLeft,
    "system.activeEffect.charDamageStat": "",
    "system.activeEffect.charDamageAmount": 0
  };

  const actorUpdates = {};
  // Новые Люди: мгновенный/разовый эффект МЕДИКАМЕНТА вдвое (окр.▼) — числа
  // в карточке ниже берутся уже из урезанного набора.
  const fx = newMenInstantMedicine(actor, sys.drugCategory, sys.specialEffects || {});
  const halveHeal = halvesInstantMedicine(actor, sys.drugCategory);

  if (fx.removesBleedingLevels > 0) {
    Object.assign(actorUpdates, conditionAdjustFields(actor, "bleeding", -fx.removesBleedingLevels));
  }

  // Усталость копится здесь и пишется одним патчем ниже (drugFatigueChange).
  const fat = { delta: 0, zero: false, touched: false };
  if (fx.removesFatigueLevels > 0) {
    // «Усталость» — зеркало system.fatigue.value (rules/character.mjs), тег
    // сам пересчитается из него; conditionAdjustFields на "fatigued" — no-op.
    fat.delta -= fx.removesFatigueLevels;
    fat.touched = true;
  }

  const woundsHeal = fx.removesWounds > 0 ? drugHealable(actor, fx.removesWounds, sys.drugCategory === "elixir") : null;
  if (woundsHeal) Object.assign(actorUpdates, computeWoundHealing(actor.system, woundsHeal.allowed));

  if (fx.removesCondition) {
    const lvlToRemove = fx.removesConditionLevel || 0;
    Object.assign(actorUpdates, lvlToRemove > 0
      ? conditionAdjustFields(actor, fx.removesCondition, -lvlToRemove)
      : conditionRemoveFields(fx.removesCondition));
    if (fx.removesCondition === "fatigued") {
      if (lvlToRemove > 0) fat.delta -= lvlToRemove; else fat.zero = true;
      fat.touched = true;
    }
  }

  if (fx.removesRadiation) {
    Object.assign(actorUpdates, conditionRemoveFields("radiation"));
  }

  if (fx.grantsCondition) {
    const lvlToGrant  = fx.grantsConditionLevel ?? 1;
    const levelField  = conditionLevelField(fx.grantsCondition);
    const curLvl      = levelField ? (actor.system.conditions?.[levelField] || 0) : 0;
    Object.assign(actorUpdates, conditionApplyFields(fx.grantsCondition, levelField ? curLvl + lvlToGrant : null, actor));
    if (fx.grantsCondition === "fatigued") {
      fat.delta += lvlToGrant;
      fat.touched = true;
    }
  }

  if (fx.counteractsDrugs) {
    for (const drugItem of actor.items.filter(
      i => i.type === "drug" && i.id !== item.id && i.system.activeEffect?.isActive
    )) {
      await drugItem.update({
        "system.activeEffect.isActive": false,
        "system.activeEffect.isAfterEffect": false,
        "system.activeEffect.roundsRemaining": 0,
        "system.activeEffect.charDamageStat": "",
        "system.activeEffect.charDamageAmount": 0
      });
    }
  }

  const extras = await applyEffectExtras(actor, fx, { halveHeal, poisonSource: sys.drugCategory === "poison", elixir: sys.drugCategory === "elixir" });
  Object.assign(actorUpdates, extras.updates);
  // Аблатив препарата (Шквал): запись poolMax поднимает максимум, приём наполняет пул.
  const ablative = drugAblativeGrant(item, mechRollData(actor));
  if (ablative > 0) actorUpdates["system.wounds.ablative"] =
    (Number(actorUpdates["system.wounds.ablative"] ?? actor.system.wounds?.ablative) || 0) + ablative;
  if (extras.fatigueDelta) { fat.delta += extras.fatigueDelta; fat.touched = true; }
  const fatRes = drugFatigueChange(actor, fat);
  if (fatRes) Object.assign(actorUpdates, fatRes.fields);

  // Раны до/после (Критические — Раны в минусе): вылечил ли препарат.
  const woundsBefore = { value: actor.system.wounds?.value, critical: actor.system.wounds?.critical };
  if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);
  if (fatRes) await announceFatigueChange(actor, fatRes);

  // Затронутый Варпом, «Недоверие к Лечению» (wdbc-1rno.26): Раны вылечил
  // препарат, вколотый ДРУГИМ, — штраф на час. Общая точка лечения Ран
  // (combat/heal-target.mjs) сама сверяет «не себе» и восстановление Ран.
  const mistrustNote = await noteWoundsRestored(actor, owner, woundsRestored(woundsBefore, actor.system.wounds));

  // Сыворотка Репликанта — отметка приёма у Крючка Сывороток получателя.
  if (isReplicantSerum(item)) await takeSerum(actor);

  // Enjoyment/Наслаждение (wdbc-sk8s): Наркотик триггерит, ТОЛЬКО когда его
  // применил кто-то другой (applyToOther) — не сам персонаж себе.
  if (applyToOther) await maybeGrantEnjoymentPain(actor);

  if (applyToOther) {
    await item.update({ "system.quantity": qty });

    const hasOngoing =
      sys.hasAfterEffect ||
      Object.values(sys.statMods || {}).some(v => typeof v === "number" && v !== 0);

    if (hasOngoing) {
      const drugData = item.toObject();
      delete drugData._id;
      drugData.system.quantity = 0;
      drugData.system.activeEffect = {
        isActive: true,
        isAfterEffect: false,
        appliedAt: game.time.worldTime,
        expiresAt,
        roundsRemaining: roundsLeft,
        charDamageStat: "",
        charDamageAmount: 0
      };
      try {
        await Item.create(drugData, { parent: actor });
      } catch(e) {
        ui.notifications.error(`Не удалось применить «${item.name}» на ${actor.name} (нет прав на изменение цели?).`);
        console.error(e);
      }
    }
  } else {
    await item.update(itemUpdates);
  }

  const categoryIcon = DRUG_CATEGORY_ICON[sys.drugCategory] || "💊";
  const statModParts = [];
  for (const [key, value] of Object.entries(sys.statMods || {})) {
    if (value && value !== 0) statModParts.push(`${key.toUpperCase()} ${value > 0 ? "+" : ""}${value}`);
  }

  let chatContent = `<div class="wh-roll-result">
    <div class="roll-header">${categoryIcon} ${esc(item.name)}</div>`;

  if (applyToOther) {
    chatContent += `<div class="roll-threshold">${rollIcon("target","#4dffa6")}Применил: <b>${esc(owner.name)}</b> → <b>${esc(actor.name)}</b></div>`;
  }
  if (sys.deliveryMethod) {
    chatContent += `<div class="roll-threshold">Приём: <b>${DELIVERY_RU[sys.deliveryMethod] ?? sys.deliveryMethod}</b></div>`;
  }
  if (sys.duration) {
    chatContent += durationRollStr
      ? `<div class="roll-threshold">⏱ Длительность: <b>${sys.duration}</b> → <b>${durationRollStr}</b> ${isTimedUnit(sys.durationUnit) ? `(${drugDurationLabel(resolvedRounds, sys.durationUnit)}, кончится само)` : "раундов/минут"}</div>`
      : `<div class="roll-threshold">⏱ Длительность: <b>${sys.duration}</b></div>`;
  }
  if (sys.effect) {
    chatContent += `<div class="roll-outcome"><span class="roll-success">${rollIcon("bolt","#ffb84d")}Эффект: ${sys.effect}</span></div>`;
  }
  if (statModParts.length > 0) {
    chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${statModParts.join(", ")}</b></div>`;
  }
  if (sys.testMods) {
    chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}К тестам (не к Характеристикам): <b>${esc(testModsLabel(sys.testMods))}</b></div>`;
  }

  if (fx.removesBleedingLevels > 0)
    chatContent += `<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
  if (fx.removesFatigueLevels > 0)
    chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
  if (woundsHeal)
    chatContent += `<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Восстановлено Ран: <b>${woundsHeal.allowed}</b>${woundsHeal.blocked > 0 ? ` ${pariahLine(woundsHeal.blocked)}` : ""}</div>`;
  for (const line of extras.lines)
    chatContent += `<div class="roll-threshold">${line}</div>`;
  if (fx.removesCondition) {
    const lvl = fx.removesConditionLevel || 0;
    chatContent += `<div class="roll-threshold">Снято${lvl > 0 ? ` ${lvl} ур.` : ""}: <b>${conditionLabel(fx.removesCondition)}</b></div>`;
  }
  if (fx.removesRadiation)
    chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Радиация снята</div>`;
  if (fx.grantsCondition) {
    const lvl = fx.grantsConditionLevel ?? 1;
    chatContent += `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${conditionLabel(fx.grantsCondition)}</b></div>`;
  }
  if (fx.counteractsDrugs)
    chatContent += `<div class="roll-threshold">${rollIcon("spark","#6fe6ff")}Нейтрализует все активные препараты</div>`;
  if (fx.immuneToPoisons)
    chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Иммунитет к ядам активен</div>`;
  if (fx.bonusVsPoisons && fx.bonusVsPoisons !== 0)
    chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Бонус против ядов: <b>+${fx.bonusVsPoisons}</b></div>`;
  if (fx.customEffect)
    chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;
  if (mistrustNote)
    chatContent += `<div class="roll-threshold">${esc(mistrustNote)}</div>`;

  if (sys.hasAfterEffect && ignoresDrugSideEffects(actor)) {
    chatContent += `<div class="roll-threshold">${rollIcon("shield","#4dffa6")}Новые Люди: пост-эффект «${sys.afterEffect || "—"}» не наступит</div>`;
  } else if (sys.hasAfterEffect) {
    chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}Пост-эффект: ${sys.afterEffect || "—"}`;
    if (sys.afterEffectDice) chatContent += ` [${sys.afterEffectDice}]`;
    chatContent += "</span></div>";
  }

  chatContent += `<div class="roll-threshold" style="font-size:0.85em;color:#5a4a30;">
    Осталось: ${qty}
  </div></div>`;

  // Карточка собрана выше построчно (набор строк зависит от того, что именно
  // препарат делает) — общий helpers/test-card.mjs берёт на себя публикацию:
  // говорящего, режим броска и звук (wdbc-kuun).
  const allRolls = [...(durationRoll ? [durationRoll] : []), ...extras.rolls];
  await postTestCard(owner, chatContent, { rolls: allRolls });
  // Алкоголь: счётчик Провалов опьянения (3-edc4 п.8, Декаданс удваивает пороги).
  if (isAlcoholItem(item)) await applyAlcoholDrink(actor, item);
  await weeklyDoseCheck(actor, item);
}

/**
 * Спасбросок ЦЕЛИ против яда-препарата (drugCategory:"poison", книга «Яды»):
 * характеристика/модификатор берутся с самого предмета (poisonTestChar/
 * poisonTestMod — были в схеме DrugData, но до этой правки их не читал ни
 * один кусок кода), плюс модификатор Качества яда (rules/poison-resist.mjs —
 * своя таблица, НЕ общая Качества снаряжения: та модифицирует тест владельца
 * «с этим снаряжением», здесь — тест цели против эффекта яда).
 *
 * Бросается ДО эффекта (applyDrug): каждый яд книги написан как «пройти тест
 * … или получить …», поэтому успех отменяет эффект, провал — эффект как есть
 * (Sahara wdbc-x1nz-4-56cd).
 * @returns {Promise<{success:boolean, deg:number}>}
 */
export async function rollPoisonResistTest(actor, item) {
  const sys = item?.system ?? {};
  const { charKey, mod } = poisonResistPart(sys, item);
  const charTotal = actor.system.characteristics?.[charKey]?.total ?? 0;
  // Тот же тег "poisonTest", что у единственного другого места в системе,
  // реально кидающего тест против яда (свойство оружия Toxic, hooks.mjs) —
  // Преимущество Крепкого как Камень/Живучести Сплайса (squat-traits.mjs)
  // подключается ниже этим же тегом, а не второй отдельной проверкой.
  const ruleMods = collectTestMods(actor, { kind: "skill", char: charKey, poisonTest: true, poisonIngested: isIngestedPoison(item) });
  const eff = charTotal + mod + ruleMods.total;
  const abbr = charBookAbbr(charKey);

  let { rv, rolls, rerollNote } = await rollD100WithReroll(poisonResistReroll(actor, "poisoned"));
  // Алхимическое Чудовище (Репликант): «должен перебрасывать успешные тесты
  // против ядов» — тот же приём, что у Toxic (hooks.mjs) и теста Зависимости.
  let alchemNote = "";
  if (mustRerollSuccess(testOutcome(rv, eff).success, hasRuleFlag(actor, ALCHEM_MONSTER))) {
    const first = rv;
    const second = await new Roll("1d100").evaluate();
    rolls.push(second);
    rv = second.total;
    alchemNote = `<div class="roll-threshold">⚗️ Алхимическое Чудовище: успех против яда (${first}) обязательно перебрасывается → <b>${rv}</b></div>`;
  }

  const { success, deg } = testOutcome(rv, eff);

  await postTestCard(actor, {
    icon: rollIcon("skull", "#8b0000"), title: `Спасбросок против яда — ${esc(item?.name ?? "Яд")}`,
    threshold: rollStatLine({
      label: abbr, base: charTotal,
      parts: [...(mod !== 0 ? [`${mod >= 0 ? "+" : ""}${mod}`] : []), ...ruleMods.parts],
      threshold: eff, rv
    }) + alchemNote,
    outcome: rerollNote + (success
      ? `<span class="roll-success">Сопротивление успешно — ${deg} ${_degWord(deg)}</span>`
      : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`)
  }, { rolls });
  return { success, deg };
}

/**
 * Недельный счётчик доз (wdbc-gyqf2, rules/drug-doses.mjs): доза записывается в
 * журнал получателя, и если за скользящую неделю набрано минимальное опасное
 * число применений этого наркотика — тест Зависимости со штрафом −10 за каждое
 * применение сверх числа. Уже зависимого тест не нужен: он решает, сорвётся ли
 * (кнопка в панели Зависимостей). Лимит: Репликант ×2, Толерантность +1.
 */
export async function weeklyDoseCheck(actor, item) {
  if (actor && item) {
    await nectarOfTheGodsOnDose(actor, item);
    await noteDrugTaken(actor, item);
  }
  const add = item?.system?.addiction;
  if (!actor || !add?.hasAddiction) return;
  const now = game.time?.worldTime ?? 0;
  // Доза — это и есть «удовлетворить зависимость» (книга, поле 3): штраф без
  // дозы снят, отсчёт частоты приёма идёт заново (rules/drug-withdrawal.mjs).
  // Зависим ли ПОЛУЧАТЕЛЬ от этого наркотика — по флагу самого получателя
  // (ключ — название препарата, task-9717), а не по предмету `item`: колет,
  // возможно, другой персонаж, или доза взята из второй стопки того же препарата.
  const recipientAddicted = isAddictedTo(readWithdrawalEntries(actor), item);
  if (recipientAddicted) await startWithdrawal(actor, item, now);
  if (!(Number(add.minDose) > 0)) return;
  const key = doseKey(item);
  const log = logDose(actor.getFlag?.("warhammer-dbc", DRUG_DOSES_FLAG), key, now);
  try { await actor.setFlag("warhammer-dbc", DRUG_DOSES_FLAG, log); } catch { /* нет прав на лист получателя */ }
  if (recipientAddicted) return;
  // «Крючок»: приготовленный с ним препарат — лимит вдвое ниже (окр.▼).
  const limit = weeklyDoseLimit(actor, isHookedUp(item) ? hookUpMinDose(add.minDose) : add.minDose);
  const check = addictionCheckFor(dosesThisWeek(log, key, now), limit);
  if (!check) return;
  // Комбинированный тест (Рекаф «Т+40/W+50»): штраф за сверхлимит ложится на оба Предела.
  const [a, b] = addictionTestParts(add);
  await rollAddictionTest(actor, item, a.charKey, a.mod + check.penalty,
    b ? { second: { charKey: b.charKey, testMod: b.mod + check.penalty } } : {});
}

export async function triggerAfterEffect(actor, item) {
  const sys = item.system;
  if (!sys.hasAfterEffect) return;

  // Иммунитет к пост-эффектам (Владыка Праздности, Изуверская Физиология):
  // действие препарата просто кончается, пост-эффект не наступает — раньше
  // Дар гасил только тест Зависимости, а пост-эффект приходил как обычно.
  // Новые Люди (Йигори): «игнорирует побочные эффекты» — тот же исход.
  // Иммунитет к ядам (книга, стр. 276: «Иммунитет к ядам также дает иммунитет к
  // пост-эффектам Химии») — только здесь: от зависимости он не спасает
  // («Иммунитет к ядам не дает иммунитета к эффектам зависимости»), поэтому в
  // drugAftermathImmunity (её читает и тест Зависимости) его нет.
  const poisonImmune = hasRuleFlag(actor, POISON_IMMUNE_CAPABILITY)
    ? (ruleFlagLabels(actor, POISON_IMMUNE_CAPABILITY)[0] || "Иммунитет к ядам") : "";
  const aftermathImmune = drugAftermathImmunity(actor) || poisonImmune
    || (ignoresDrugSideEffects(actor) ? "Новые Люди" : "")
    || (hasNectarOfTheGods(actor) ? "Талант «Нектар Богов»" : "");
  if (aftermathImmune) {
    await deactivateDrugEffect(item);
    await postTestCard(actor, {
      icon: rollIcon("shield", "#9d7cd8"), title: `Пост-эффект — ${esc(item.name)}`,
      threshold: `<div class="roll-threshold">${esc(aftermathImmune)} — иммунитет к пост-эффектам наркотиков.</div>`,
      rv: "—", outcome: `<span class="roll-success">Пост-эффект не наступает.</span>`
    }, { sound: false });
    return;
  }

  const fx = sys.afterEffectSpecial || {};
  const actorUpdates = {};

  // Кубы пост-эффекта у препарата, накладывающего Состояние со счётчиком
  // «Раунды» (Оглушение Струпа: «Оглушая персонажа на 1d10 Раундов», стр. 284),
  // и есть срок этого Состояния — бросок делается ДО наложения и потом
  // показывается в карточке тем же результатом (не второй бросок). Для
  // Состояний с уровнем и препаратов без кубов остаётся grantsConditionLevel.
  let afterRoll = null, afterRollTotal = 0;
  if (sys.afterEffectDice && fx.grantsCondition && CONDITIONS[fx.grantsCondition]?.counter === "rounds") {
    try {
      const resolved = resolveCharFormula(sys.afterEffectDice, actor.system.characteristics, actor.system.corruptionBonus ?? 0);
      afterRoll = await new Roll(resolved).evaluate();
      afterRollTotal = snakeEaterHalve(actor, afterRoll.total);
    } catch (e) {
      ui.notifications.warn(`Не удалось бросить формулу пост-эффекта: ${sys.afterEffectDice}`);
      console.error(e);
    }
  }

  if (fx.removesBleedingLevels > 0) {
    Object.assign(actorUpdates, conditionAdjustFields(actor, "bleeding", -fx.removesBleedingLevels));
  }

  const fat = { delta: 0, zero: false, touched: false };
  if (fx.removesFatigueLevels > 0) {
    fat.delta -= fx.removesFatigueLevels;
    fat.touched = true;
  }

  const woundsHeal = fx.removesWounds > 0 ? drugHealable(actor, fx.removesWounds, sys.drugCategory === "elixir") : null;
  if (woundsHeal) Object.assign(actorUpdates, computeWoundHealing(actor.system, woundsHeal.allowed));

  if (fx.grantsCondition) {
    const lvlToGrant = afterRoll ? Math.max(0, afterRollTotal) : (fx.grantsConditionLevel ?? 1);
    const levelField = conditionLevelField(fx.grantsCondition);
    const curLvl     = levelField ? (actor.system.conditions?.[levelField] || 0) : 0;
    Object.assign(actorUpdates, conditionApplyFields(fx.grantsCondition, levelField ? curLvl + lvlToGrant : null, actor));
    if (fx.grantsCondition === "fatigued") {
      fat.delta += lvlToGrant;
      fat.touched = true;
    }
    // Порча за Ходы Оглушения (Струп): метка на акторе, начисляет тик Хода
    // (combat/condition-ticks.mjs), пока идёт это Оглушение.
    const stunTaint = stunTaintFor(item, fx);
    if (stunTaint) actorUpdates[`flags.warhammer-dbc.${STUN_TAINT_ACTOR_FLAG}`] = stunTaint;
  }

  const extras = await applyEffectExtras(actor, fx, { poisonSource: sys.drugCategory === "poison", elixir: sys.drugCategory === "elixir" });
  Object.assign(actorUpdates, extras.updates);
  if (extras.fatigueDelta) { fat.delta += extras.fatigueDelta; fat.touched = true; }
  const fatRes = drugFatigueChange(actor, fat);
  if (fatRes) Object.assign(actorUpdates, fatRes.fields);

  if (Object.keys(actorUpdates).length > 0) await actor.update(actorUpdates);
  if (fatRes) await announceFatigueChange(actor, fatRes);

  // Урон в Характеристики пост-эффекта — обычный урон (книга: «Наносит 3d10
  // урона в P»): единой точкой combat/char-damage.mjs, в system.charLoss —
  // держится после конца пост-эффекта и лечится как любой урон (1 в час).
  // Раньше он вычитался, только пока препарат отмечен активным, и пропадал по
  // кнопке «Эффект завершён». Несколько Характеристик («s,t» — Шквал) — бросок
  // один на все («бросать один раз для обоих», Стимул).
  const cd = sys.afterEffectCharDamage || {};
  const charDamageKeys = charDamageStats(cd.stat);
  let charDamageAmount = 0;
  let charDamageRoll = null;
  let charDamageDiceStr = "";
  const charDamageApplied = [];

  if (charDamageKeys.length && cd.formula) {
    const chars = actor.system.characteristics;
    const resolved = resolveCharFormula(cd.formula, chars, actor.system.corruptionBonus ?? 0);
    try {
      charDamageRoll = await new Roll(resolved).evaluate();
      charDamageAmount = Math.max(0, charDamageRoll.total);
      charDamageDiceStr = rollTermsExpression(charDamageRoll);
    } catch(e) {
      ui.notifications.warn(`Не удалось бросить формулу урона в характеристику: ${cd.formula}`);
      console.error(e);
    }
    if (charDamageAmount > 0) {
      for (const key of charDamageKeys) {
        const res = await applyCharDamage(actor, key, charDamageAmount, { cause: "toughness" });
        charDamageApplied.push({ key, ...res });
      }
    }
  }

  // Срок самого пост-эффекта (afterEffectDuration + единица): «штраф –20 на все
  // тесты W в течение 1 часа» (Мортис) кончается сам, как основной эффект.
  let afterLeft = 0, afterExpiresAt = null, afterDurationLine = "";
  const afterUnit = sys.afterEffectDurationUnit || "";
  if (sys.afterEffectDuration && isTimedUnit(afterUnit)) {
    try {
      const resolved = resolveCharFormula(sys.afterEffectDuration, actor.system.characteristics, actor.system.corruptionBonus ?? 0);
      const r = await new Roll(resolved).evaluate();
      const n = snakeEaterHalve(actor, Math.max(0, r.total));
      afterExpiresAt = drugExpiryAt(n, afterUnit, globalThis.game?.time?.worldTime ?? 0);
      afterLeft = roundsCounterFor(n, afterUnit);
      afterDurationLine = `${rollIcon("dice","#6fe6ff")}Срок пост-эффекта: <b>${esc(sys.afterEffectDuration)}</b> → <b>${drugDurationLabel(n, afterUnit)}</b>, кончится сам`;
    } catch (e) {
      console.warn(`Не удалось бросить срок пост-эффекта: ${sys.afterEffectDuration}`, e);
    }
  }

  await item.update({
    "system.activeEffect.isActive": true,
    "system.activeEffect.isAfterEffect": true,
    "system.activeEffect.appliedAt": globalThis.game?.time?.worldTime ?? 0,
    "system.activeEffect.expiresAt": afterExpiresAt,
    "system.activeEffect.roundsRemaining": afterLeft,
    "system.activeEffect.charDamageStat": "",
    "system.activeEffect.charDamageAmount": 0
  });

  const categoryIcon = DRUG_CATEGORY_ICON[sys.drugCategory] || "💊";
  let chatContent = `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("warn","#ffb84d")}Пост-эффект: ${categoryIcon} ${esc(item.name)}</div>`;

  const afterStatMods = sys.afterEffectStatMods || {};
  const afterModParts = [];
  for (const [key, value] of Object.entries(afterStatMods)) {
    if (value && value !== 0) afterModParts.push(`${key.toUpperCase()} ${value > 0 ? "+" : ""}${value}`);
  }
  if (afterModParts.length > 0) {
    chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}Модификаторы: <b>${afterModParts.join(", ")}</b></div>`;
  }

  if (charDamageApplied.length) {
    const label = charDamageApplied.map(d => charBookAbbr(d.key)).join(" и ");
    const extra = charDamageApplied.filter(d => d.applied !== charDamageAmount)
      .map(d => `${charBookAbbr(d.key)} −${d.applied}`);
    const died = charDamageApplied.some(d => d.died);
    chatContent += `<div class="roll-threshold">${rollIcon("burst","#ffb84d")}Урон в характеристику <b>${label}</b>: ${charDamageDiceStr ? `${charDamageDiceStr} = ` : ""}<b style="color:#8b0000;">−${charDamageAmount}</b>${extra.length ? ` (фактически: ${extra.join(", ")})` : ""} <span style="font-size:0.85em;color:#5a4a30;">(обычный урон: восстанавливается по 1 в час)</span>${died ? ` <b style="color:#8b0000;">— T упала до 0: смерть</b>` : ""}</div>`;
  }
  if (sys.afterEffectTestMods) {
    chatContent += `<div class="roll-threshold">${rollIcon("chart","#8fd0ff")}К тестам (не к Характеристикам): <b>${esc(testModsLabel(sys.afterEffectTestMods))}</b></div>`;
  }
  if (afterDurationLine) chatContent += `<div class="roll-threshold">${afterDurationLine}</div>`;

  for (const line of extras.lines)
    chatContent += `<div class="roll-threshold">${line}</div>`;

  if (sys.afterEffect) {
    chatContent += `<div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}${sys.afterEffect}</span></div>`;
  }

  if (sys.afterEffectDice) {
    try {
      const chars = actor.system.characteristics;
      const resolvedFormula = resolveCharFormula(sys.afterEffectDice, chars, actor.system.corruptionBonus ?? 0);
      // Бросок уже сделан выше, если он задаёт срок Состояния (Оглушение Струпа).
      const roll = afterRoll ?? await new Roll(resolvedFormula).evaluate();
      const diceStr = rollTermsExpression(roll, resolvedFormula);
      // Пожиратель Змей: «пост-эффектов стимуляторов … вдвое меньше (окр.▲)» —
      // длительность пост-эффекта (бросок «Кубы пост-эффекта») режется вдвое.
      const afterTotal = snakeEaterHalve(actor, roll.total);

      chatContent += `<div class="roll-threshold">
        ${rollIcon("dice","#6fe6ff")}Формула: <b>${sys.afterEffectDice}</b> → ${diceStr} =
        <b style="color:#8b0000;">${roll.total}</b>${afterTotal !== roll.total ? ` → Пожиратель Змей: вдвое (окр.▲) = <b style="color:#8b0000;">${afterTotal}</b>` : ""}
      </div>`;

      if (fx.removesBleedingLevels > 0)
        chatContent += `<div class="roll-threshold">${rollIcon("blood","#ff6b6b")}Снято ур. Кровотечения: <b>${fx.removesBleedingLevels}</b></div>`;
      if (fx.removesFatigueLevels > 0)
        chatContent += `<div class="roll-threshold">${rollIcon("warn","#ffb84d")}Снято ур. Усталости: <b>${fx.removesFatigueLevels}</b></div>`;
      if (woundsHeal)
        chatContent += `<div class="roll-threshold">${rollIcon("heart","#ff8a8a")}Снято Ран: <b>${woundsHeal.allowed}</b>${woundsHeal.blocked > 0 ? ` ${pariahLine(woundsHeal.blocked)}` : ""}</div>`;
      if (fx.grantsCondition) {
        const lvl = fx.grantsConditionLevel ?? 1;
        chatContent += afterRoll
          ? `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено на <b>${afterTotal}</b> Раунд.: <b>${conditionLabel(fx.grantsCondition)}</b></div>`
          : `<div class="roll-threshold">${rollIcon("warn","#ff6b6b")}Наложено${lvl > 1 ? ` ${lvl} ур.` : ""}: <b>${conditionLabel(fx.grantsCondition)}</b></div>`;
      }
      if (fx.customEffect)
        chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;

      chatContent += "</div>";

      await postTestCard(actor, chatContent,
        { rolls: [roll, ...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls] });
    } catch(e) {
      chatContent += "</div>";
      // Формула не сработала — кубика нет, поэтому без звука.
      await postTestCard(actor, chatContent, { sound: false });
      ui.notifications.warn(`Не удалось бросить формулу пост-эффекта: ${sys.afterEffectDice}`);
      console.error(e);
    }
  } else {
    if (fx.customEffect)
      chatContent += `<div class="roll-threshold">${rollIcon("target","#8fd0ff")}${fx.customEffect}</div>`;
    chatContent += "</div>";
    const postRolls = [...(charDamageRoll ? [charDamageRoll] : []), ...extras.rolls];
    await postTestCard(actor, chatContent, { rolls: postRolls, sound: postRolls.length > 0 });
  }

  ui.notifications.info(`${item.name}: пост-эффект активирован.`);
}

export async function deactivateDrugEffect(item) {
  if (!item) return;
  await item.update({
    "system.activeEffect.isActive": false,
    "system.activeEffect.isAfterEffect": false,
    "system.activeEffect.expiresAt": null,
    "system.activeEffect.roundsRemaining": 0,
    "system.activeEffect.charDamageStat": "",
    "system.activeEffect.charDamageAmount": 0
  });
  ui.notifications.info(`Эффект «${item.name}» завершён.`);
}

/** Осталась ли у актора хоть одна зависимость от препарата (флаг актора, task-9717). */
const stillAddicted = actor => addictionRecords(actor.items, readWithdrawalEntries(actor)).length > 0;

/**
 * Предмет-препарат для зависимости по ключу: живой предмет листа, а если препарат
 * кончился и предмет удалён — «призрак» из записи актора с теми же настройками.
 * Нужен кнопкам панели ЗАВИСИМОСТИ: зависимость от удалённого препарата остаётся.
 */
export function resolveDrug(actor, key) {
  const live = actor.items.find(i => i.type === "drug" && drugKey(i) === key && i.system?.addiction?.hasAddiction)
    ?? actor.items.find(i => i.type === "drug" && drugKey(i) === key);
  if (live) return live;
  const rec = addictionRecords(actor.items, readWithdrawalEntries(actor)).find(r => r.key === key);
  return rec ? { id: null, name: rec.name, type: "drug", system: { addiction: rec.add }, flags: {} } : null;
}

export async function removeDrugAddiction(actor, drug) {
  if (drug) await endWithdrawal(actor, drug);
  if (!stillAddicted(actor)) await actor.update(conditionRemoveFields("addicted"));
}

export function activateDrugListeners(html, actor, { resolveOtherTargetActor } = {}) {
  html.find(".drug-apply-btn").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await applyDrug(actor, item);
  });

  html.find(".drug-apply-other-btn").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const target = resolveOtherTargetActor?.();
    if (!target) return;
    await applyDrug(actor, item, target);
  });

  html.find(".drug-name-link").click(ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) item.sheet.render(true);
  });

  // Имплант без операции (wdbc-pqrh1): ГМ отмечает его установленным —
  // тот же флаг, что ставит Хирургеон.
  html.find(".implant-mark-installed").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!game.user.isGM) return;
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.setFlag("warhammer-dbc", "installed", true);
  });

  // Смещающаяся Мантия: включить/выключить Модуль Скитарии (раз в Ход).
  html.find(".skitarii-module-toggle").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    const { toggleSkitariiModule } = await import("../../combat/skitarii-modules.mjs");
    await toggleSkitariiModule(actor, item);
  });

  html.find(".effect-deactivate-btn").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    await deactivateDrugEffect(item);
  });

  html.find(".effect-trigger-after-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    await triggerAfterEffect(actor, item);
  });

  html.find(".addiction-test-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    // Кнопка панели ЗАВИСИМОСТИ несёт ключ препарата (предмета может уже не быть),
    // кнопка «Зав.» в списке препаратов — id предмета.
    const drugKeyAttr = ev.currentTarget.dataset.drugKey;
    const item = drugKeyAttr ? resolveDrug(actor, drugKeyAttr) : actor.items.get(ev.currentTarget.dataset.itemId);
    // Уже зависим — это тест на срыв (книга: –50, +10 за каждый предыдущий период
    // под штрафом, один раз за период): модификатор считает rollBreakTest, а не кнопка.
    if (item && isAddictedTo(readWithdrawalEntries(actor), item)) { await rollBreakTest(actor, item); return; }
    const charKey = ev.currentTarget.dataset.char || "t";
    const mod = parseInt(ev.currentTarget.dataset.mod) || 0;
    // Комбинированный тест (Рекаф): вторая Характеристика берётся с самого препарата.
    const b = item ? addictionTestParts(item.system.addiction)[1] : null;
    await rollAddictionTest(actor, item, charKey, mod, b ? { second: { charKey: b.charKey, testMod: b.mod } } : {});
  });

  html.find(".addiction-remove-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const key = ev.currentTarget.dataset.drugKey;
    await removeDrugAddiction(actor, key ? resolveDrug(actor, key) ?? key : actor.items.get(ev.currentTarget.dataset.itemId));
  });
}

/**
 * Тест Зависимости. Обычно один Предел; комбинированный (Рекаф «Комб.Т+40/W+50»,
 * стр. 25) — ОДИН бросок против наименьшего из двух Пределов, второе слагаемое
 * приходит в `second` ({charKey, testMod} — модификатор уже со штрафами).
 * @returns {Promise<?{success:boolean, cured:boolean}>} null — иммунитет, теста не было
 */
export async function rollAddictionTest(actor, item, charKey = "t", testMod = 0, { second = null } = {}) {
  const aftermathImmune = drugAftermathImmunity(actor);
  if (aftermathImmune) {
    await postTestCard(actor, {
      icon: rollIcon("shield", "#9d7cd8"), title: `Тест Зависимости — ${esc(item?.name ?? "Наркотик")}`,
      threshold: `<div class="roll-threshold">${esc(aftermathImmune)} — иммунитет к пост-эффектам и зависимости от наркотиков.</div>`,
      rv: "—", outcome: `<span class="roll-success">Зависимость невозможна — тест не требуется.</span>`
    }, { sound: false });
    return null;
  }
  // Слагаемые теста: у каждого свой Предел (Характеристика + модификатор препарата
  // + модификаторы правил именно по этой Характеристике). Общий сбор модификаторов
  // (wdbc-ct65.2) — см. tabs/tech.mjs, тот же перевод. addictionTest — тег теста
  // Зависимости: на него даёт +10 Декаданс (Талант Стойкости).
  const partOf = (key, mod) => {
    const total = actor.system.characteristics[key]?.total ?? 0;
    const mods = collectTestMods(actor, { kind: "skill", char: key, addictionTest: true });
    return { charKey: key, mod, total, ruleMods: mods, eff: total + mod + mods.total,
             abbr: CHARACTERISTICS[key]?.abbr ?? key.toUpperCase() };
  };
  const candidates = [partOf(charKey, testMod), ...(second ? [partOf(second.charKey, second.testMod)] : [])];
  const used = candidates[lowestPart(candidates)];
  const { total: charTotal, ruleMods, eff, abbr } = used;
  testMod = used.mod;
  const combinedNote = second
    ? `<div class="roll-threshold">🔗 Комбинированный тест: ${candidates.map(c => `${c.abbr} <b>${c.eff}</b>`).join(" · ")} → Порог <b>${eff}</b> (наименьший)</div>`
    : "";
  // Зависимость — запись на ПОЛУЧАТЕЛЕ (флаг актора), а не поле предмета: колет,
  // возможно, другой персонаж, и предмет мог быть удалён (task-9717).
  const wasAddicted = !!item && isAddictedTo(readWithdrawalEntries(actor), item);

  let roll = await new Roll("1d100").evaluate();
  const rolls = [roll];
  // Alchem Monster / Алхимическое Чудовище (Репликант): «должен перебрасывать
  // успешные тесты Зависимости» — один раз, второй бросок окончателен.
  let rerollNote = "";
  // «Крючок» (Талант Медика): принимающие препарат, приготовленный с ним,
  // перебрасывают тест Зависимости — прочтено как «успех перебрасывается»,
  // по образцу Алхимического Чудовища и Отравителя (книга уточнения не даёт).
  const hooked = isHookedUp(item);
  if (mustRerollSuccess(testOutcome(roll.total, eff).success, hasRuleFlag(actor, ALCHEM_MONSTER) || hooked)) {
    const first = roll.total;
    roll = await new Roll("1d100").evaluate();
    rolls.push(roll);
    const who = hasRuleFlag(actor, ALCHEM_MONSTER) ? "Алхимическое Чудовище" : "Крючок";
    rerollNote = `<div class="roll-threshold">⚗️ ${who}: успех (${first}) обязательно перебрасывается → <b>${roll.total}</b></div>`;
  }
  const rv = roll.total;
  const { success, deg } = testOutcome(rv, eff);
  const name = item?.name ?? "Наркотик";

  let outcome;
  let cured = false;
  if (success) {
    if (wasAddicted) {
      // Срыв зависимости — избавление.
      cured = true;
      await endWithdrawal(actor, item);
      if (!stillAddicted(actor)) await actor.update(conditionRemoveFields("addicted"));
      outcome = `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Зависимость преодолена!</span>`;
    } else {
      outcome = `<span class="roll-success">Сопротивление успешно — ${deg} ${_degWord(deg)}</span>`;
    }
  } else {
    // Провал → получатель зависим от ЭТОГО препарата. Запись — на нём самом
    // (флаг актора), а не в предмете: доза могла прийти от другого персонажа.
    await actor.update(conditionApplyFields("addicted", null, actor));
    // Только что стал зависим — отсчёт частоты приёма с этого момента (запись,
    // оставшаяся от прошлой зависимости, дала бы мгновенный штраф).
    if (item && !wasAddicted) await startWithdrawal(actor, item);
    outcome = wasAddicted
      ? `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Зависимость сохраняется.</span>`
      : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}. Персонаж стал зависим!</span>`;
  }

  await postTestCard(actor, {
    icon: rollIcon("warn", "#ffb84d"), title: `Тест Зависимости — ${esc(name)}`,
    threshold: rollStatLine({
      label: abbr, base: charTotal,
      parts: [...(testMod !== 0 ? [`${testMod >= 0 ? "+" : ""}${testMod}`] : []), ...ruleMods.parts],
      threshold: eff, rv
    }) + combinedNote + rerollNote,
    outcome
  }, { rolls });
  return { success, cured };
}

/**
 * Тест на срыв зависимости (книга, «Эффект зависимости»): за каждый период
 * частоты приёма, проведённый под штрафом, — один тест Зависимости со штрафом
 * –50 и бонусом +10 за каждый предыдущий последовательный период; успех снимает
 * зависимость. Открывается, когда период закончился (rules/drug-withdrawal.mjs),
 * и один раз на период. Доп. модификатор препарата (Смах: –20) — breakMod.
 */
export async function rollBreakTest(actor, item) {
  const add = item?.system?.addiction;
  if (!actor || !add) return null;
  const now = game.time?.worldTime ?? 0;
  const period = parseFrequency(add.frequency);
  const entry = readWithdrawalEntries(actor)[drugKey(item)];
  const state = breakTestState(entry, period, now);
  if (!state.available) {
    const why = !period ? "у препарата не задана частота приёма"
      : (withdrawalStatusLabel(entry, period, now, add.breakMod) || "отсчёт частоты приёма ещё не начат — сдвиньте Календарь");
    ui.notifications.warn(`«${item.name}»: тест на срыв сейчас недоступен — ${why}.`);
    return null;
  }
  const mod = breakTestMod(state.completed, add.breakMod);
  const [a, b] = addictionTestParts(add);
  const res = await rollAddictionTest(actor, item, a.charKey, a.mod + mod,
    b ? { second: { charKey: b.charKey, testMod: b.mod + mod } } : {});
  if (res && !res.cured) await markBreakTested(actor, item, state.completed);
  return res;
}
