// module/sheets/tabs/tech.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Техночудеса и ресурсы Механикум. Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF } from "../../constants/skills.mjs";
import { NOOSCAN_CHAR, NOOSCAN_ROUND_FLAG, nooscanRoundKey, nooscanBlockReason, nooscanSkillTotal,
         INFO_WHISPER_FLAG, isInfoWhisper, isOpenChannelMiracle } from "../../rules/noosphere-scan.mjs";
import { nooscanCardSection, rollDigitalGhostForMiracle } from "../../combat/nooscan-detect.mjs";
import { LOGIS_FLAG, logisMiracleSpec, logisCap, logisCount, logisSeedSelf, logisSpendPlan } from "../../rules/logis-data.mjs";
import { LOGIS_CARD_SKIP, LOGIS_KEEP_LOGARITHM, LOGIS_LOGARITHM_FLAG, LOGIS_PROPHECY_FLAG, LOGIS_REACTION_FLAG, LOGIS_ROUTINE_FLAG, logisCountFor } from "../../rules/logis-phase2.mjs";
import { itemHasName } from "../../rules/predicates.mjs";

/** Хор Непросвещённых: метка числа целей до начала следующего Хода жреца. */
export const CHOIR_FLAG = "choirPending";
const isChoirOfUnenlightened = item => itemHasName(item, "Choir of the Unenlightened") || itemHasName(item, "Хор Непросвещённых");
import { COIL_FATIGUE_COST, coilFatigueRelief, electooChargeGain } from "../../rules/potentia-coil.mjs";
import { fatigueChangeFields, announceFatigueChange } from "./conditions.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { implantMech } from "../../constants/implant-mechanics.mjs";
import { spendCapabilityCost } from "../../combat/capability-cost.mjs";
import { checkIron, ironAdjustedInt } from "../../rules/tech-iron.mjs";
import { _degWord, resolveCharFormula, esc } from "../../helpers/utils.mjs";
import { syncItemEffectsDisabled } from "../../apps/effects.mjs";
import { collectTestMods } from "../../rules/roll-mods.mjs";
import { frameMiracleCognitionExtra, frameCompensatorMod, frameLitanyRatingMod } from "../../rules/frames.mjs";
import { postTestCard, rollStatLine } from "../../helpers/test-card.mjs";
import { resolveWeaponPropsList, buildTargetEffectButtons, buildPropertyChatBlock,
         aggregateAuto, applyDamageDiceMods } from "../../combat/weapon-properties.mjs";
import { rollExtremeDamage } from "../../combat/attack.mjs";
import { rollInfoguard, infoguardInteractionSection } from "../../apps/infoguard.mjs";
import { showDelegateTestPicker } from "../../rules/delegate-test.mjs";
import { triggerAttackAnimation } from "../../integrations/autoanimations.mjs";
import { findTechImperative } from "../../constants/tech-imperatives.mjs";
import { imposeImperative, canWriteImperative } from "../../combat/imperative-write.mjs";
import { isPsalmUnseenFortressItem, psalmUnseenFortressGrant } from "../../rules/psalm-unseen-fortress.mjs";
import { hasElectrovigour } from "../../rules/electrovigour.mjs";
import { sanctusBatteryBonus, hasSanctusBattery, compensatorTestMark, COMPENSATOR_TESTS_FLAG } from "../../rules/sanctus-battery.mjs";
import { voltagheistActivationBlock, isVoltagheistChapel, isVoltagheistRetribution } from "../../rules/voltagheist.mjs";
import { grantChapelShields, spendRetributionCharges } from "../../combat/voltagheist.mjs";
import { techSourceAttr } from "../../combat/luminen-drain.mjs";
// Малагра: Совершенная Катушка, Йовекс (rules/malagra-talents.mjs).
import { malagraMiracleMods } from "../../rules/malagra-talents.mjs";
import { pickReroll } from "../../rules/reroll-pick.mjs";
import { markUnseenDetectedUntilNextTurn } from "../../rules/unseen-attack.mjs";
import { testOutcome } from "../../rules/roll-outcome.mjs";
import { fieldFailsTechPower } from "../../rules/null-zones.mjs";
import { techActivationCost } from "../../rules/digital-hatred.mjs";
import { hasGlimpseOfOmniscience, hasOmnimnesis, hasDecompile, hasOverclock, hasRecompile, hasVotiveMass,
         COGNITION_REROLL_COST, DECOMPILE_COST, RECOMPILE_COST, OVERCLOCK_ENERGY_COST,
         OVERCLOCK_SELF_DAMAGE_PER_COG, OVERCLOCK_FLAG, overclockMax, votiveMassCost,
         recompileSources, processCostTotal, processCostOf, settleProcessCost, PROCESS_PAID_FLAG } from "../../rules/technomystic-talents.mjs";
import { applyCharDamage } from "../../combat/char-damage.mjs";
import { isEncounterActive, spendActionPoints } from "../../combat/action-economy.mjs";
import { tokenDistance } from "../../combat/facing.mjs";
import { inMeleeContact } from "../../combat/rig-steal.mjs";
import { writeToTarget } from "../../combat/gm-relay.mjs";
import { hasApocryphaCoil, hasCloudCognition, hasMotiveEucharist, planCoilTransfer, planCloudCognition,
         planMotiveEucharist, cloudCognitionCap, receivedNow, CLOUD_COGNITION_MAX, MOTIVE_EUCHARIST_MAX,
         CLOUD_COGNITION_TURN_FLAG, MOTIVE_EUCHARIST_TURN_FLAG, CLOUD_COGNITION_RECEIVED_FLAG }
  from "../../rules/technomystic-resources.mjs";
import { coilsTechBonus } from "../../rules/electropriest.mjs";
import { techPowerPenetration, techPenFormulaValue } from "../../rules/tech-power-pen.mjs";
import { techRating, techPropRatings, techTestIsAuto, techDurationFor, techHitsFor, techDurationHasDice, techDurationDiceExpr } from "../../rules/tech-miracle-data.mjs";
import { mechItemRollData } from "../../rules/mech-formula.mjs";
import { techZoneConfig, placeTechZone } from "../../regions/tech-zone.mjs";
import { applyTechMiracleFx } from "../../combat/tech-miracle-fx.mjs";
import { techAttackSpec, evadeMinDegLine, techBoltCount, techDamageDeferred, coronaTargetMax, maxDieOf, techRequiresBlock } from "../../rules/tech-attack-extras.mjs";
import { layElectroCorona } from "../../combat/electro-corona.mjs";
import { doctrineAttackMods, doctrineDropsCompensator, negavoltSpendMax, negavoltHated } from "../../rules/tech-doctrines.mjs";
import { psyTimedState, PSY_TIMED_FLAG, combatOfCaster } from "../../rules/psy-duration.mjs";
import { manipulaHands, uniqueProcessBlock, doctrinesToDrop, energyShortfall, sustainedTechPowers } from "../../rules/tech-process.mjs";
import { handsOccupied } from "../../rules/hands.mjs";
import { voltaicConfluenceReroll } from "../../combat/electropriest.mjs";
import { corruptedNoosphereLord, corruptedNoosphereDrain, CORRUPTED_NOOSPHERE_PROCESS } from "../../combat/lord-discordant.mjs";
import { toggleSightMask, isSightMaskOn } from "../../apps/sight-overlay.mjs";

/** Карточка-уведомление Техножреца (компиляция, Разгон, Процессы, Декомпиляция) — ни броска, ни Порога. */
async function techNote(actor, title, line, extra = "") {
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("chart", "#8fd0ff")}${esc(title)}</div><div class="roll-threshold">${line}</div>${extra}</div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * «Отключить Процесс» — то же, что снятая галочка Процесса на листе (макет UI п.1,
 * одобрен Сергеем 01.12): чудо выходит из Процессов, его эффекты гаснут.
 * @returns {Promise<string>} имя отключённого чуда или "" — нечего отключать
 */
export async function disableTechProcess(actor, itemId) {
  const item = actor?.items?.get?.(itemId);
  if (!item || item.type !== "techPower" || !item.system?.sustained) return "";
  await item.update({ "system.sustained": false });
  await syncItemEffectsDisabled(item);
  return item.name;
}

/**
 * Блок «Отключить Процесс» карточки «Начало Хода: Процессы» (макет UI п.1, разметка
 * под styles/ui/tech-process-card.css): «Осталось покрыть: N ⚙» и кнопка на каждое
 * чудо в Процессах с его ценой (data-cost — кнопка вычитает её из остатка).
 */
export function processOffButtons(actor, powers, shortfall = 0, costOf = processCostOf) {
  if (!powers?.length) return "";
  const left = Math.max(0, Number(shortfall) || 0);
  return `<div class="wh-process-shortfall" data-left="${left}"><div class="wh-process-left">Осталось покрыть: <b>${left}</b> ⚙</div><div class="wh-process-off-list">${powers.map(p => {
    const c = Math.max(0, Number(costOf(p)) || 0);
    return `<button class="wh-tech-process-off-btn" type="button" data-actor-uuid="${esc(actor.uuid)}" data-item-id="${esc(p.id)}" data-cost="${c}">⏻ Отключить «${esc(p.name)}» (${c} ⚙)</button>`;
  }).join("")}</div></div>`;
}

/** Славословие — основным типом или в «Доп. типах» (wdbc-lp7r). Тот же признак читает isItemActive (apps/effects.mjs). */
export function isSlavoslovieItem(item) {
  const sys = item?.system ?? {};
  return sys.miracleType === "slavoslovie" || (sys.extraTypes || []).some(e => e.type === "slavoslovie");
}

/** X Славословия для компиляции (X×5 минут): свой X типа + Фрейм Технопровидца (rules/frames.mjs). */
export function slavoCompileX(actor, item) {
  const sys = item.system ?? {};
  const extra = (sys.extraTypes || []).find(e => e.type === "slavoslovie");
  return (sys.miracleType === "slavoslovie" ? (sys.rating || 1) : (extra?.x || 1)) + frameLitanyRatingMod(actor, item);
}

/**
 * Кнопка «⚙ Компилировать» на вкладке ТЕХ и в карточке компиляции (макет UI 27.12, п. 3 фидбека; core стр. 367).
 * Есть Вотивная Месса / Рекомпиляция и хватает ⚙ — то же окно выбора, что при активации; иначе (или «Обычная
 * компиляция») — Славословие сразу помечается, X×5 минут ведёт стол (как и галочка на листе чуда — в бою тоже).
 * Метку снимает успешная активация (activateTechMiracle).
 * @returns {Promise<boolean>} true — скомпилировано
 */
export async function compileSlavoslovie(actor, item) {
  if (!actor || !item || !isSlavoslovieItem(item) || item.system?.compiled) return false;
  if (itemHasName(item, "Xanite Gate")) {
    ui.notifications.warn(`«${item.name}»: компилируется в ритуале призыва, где вы Ритуалист или ассистент, — после Успеха выберите «Запереть».`);
    return false;
  }
  const key = item.uuid ?? item.id;
  if (compiling.has(key)) return false; // двойной клик — одно окно и одна строка в чате
  compiling.add(key);
  try {
    const x = slavoCompileX(actor, item);
    const fast = await offerFastCompile(actor, item, x);
    if (fast) return true;
    if (fast === null) return false; // окно выбора закрыто крестиком — передумал
    await item.update({ "system.compiled": true });
    await techNote(actor, `Скомпилировано: ${item.name}`,
      `Компиляция Славословия: <b>${x}×5 = ${x * 5}</b> минут. Держится как Процесс с Ценой ½X = <b>${Math.ceil(x / 2)}</b> Когниции; снимается после успешной активации.`);
    return true;
  } finally {
    compiling.delete(key);
  }
}
const compiling = new Set();

/**
 * Быстрая компиляция Славословия за ⚙ (Sahara 3-2501).
 *
 *  - Вотивная Месса: «скомпилировать Славословие за полное ментальное действие,
 *    вместо <Рейтинг>×5 Минут, потратив <Рейтинг>×4 ⚙»;
 *  - Рекомпиляция: «за ментальное полудействие потратить 1 ⚙, чтобы заменить
 *    одно скомпилированное Славословие другим равного или меньшего рейтинга».
 *
 * Показывается только если Талант есть и ⚙ хватает. Время действия (полное/
 * полудействие) система не списывает — Ментальное действие ведёт стол.
 * @returns {Promise<boolean|null>} true — Славословие скомпилировано здесь; null — окно закрыто крестиком
 */
async function offerFastCompile(actor, item, x) {
  const have = Number(actor.system.cognition?.value) || 0;
  const votiveCost = votiveMassCost(x);
  const votive = hasVotiveMass(actor) && have >= votiveCost;
  const swaps = (hasRecompile(actor) && have >= RECOMPILE_COST) ? recompileSources([...(actor.items ?? [])], item) : [];
  if (!votive && !swaps.length) return false;

  const buttons = [];
  if (votive) buttons.push({ action: "votive", label: `Вотивная Месса: −${votiveCost} ⚙, скомпилировать сразу` });
  for (const p of swaps) buttons.push({ action: `recompile:${p.id}`, label: `Рекомпиляция: заменить «${p.name}» (−${RECOMPILE_COST} ⚙)` });
  buttons.push({ action: "manual", label: `Обычная компиляция (${x}×5 минут)`, default: true });

  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Компиляция: ${item.name}` },
    content: `<p>«${esc(item.name)}» не скомпилировано. Когниции: <b>${have}</b>.</p>`,
    buttons: buttons.map(b => ({ ...b, callback: () => b.action })),
    rejectClose: false
  });
  if (choice == null) return null;

  if (choice === "votive") {
    await actor.update({ "system.cognition.value": Math.max(0, have - votiveCost) });
    await item.update({ "system.compiled": true });
    await techNote(actor, `Вотивная Месса: ${item.name}`,
      `Скомпилировано за полное ментальное действие: ${techIcon("cognition")} Когниция −<b>${votiveCost}</b> (${x}×4) вместо ${x * 5} минут.`);
    return true;
  }
  const m = /^recompile:(.+)$/.exec(String(choice ?? ""));
  if (m) {
    const old = swaps.find(p => p.id === m[1]);
    if (!old) return false;
    await actor.update({ "system.cognition.value": Math.max(0, have - RECOMPILE_COST) });
    await old.update({ "system.compiled": false });
    await item.update({ "system.compiled": true });
    await techNote(actor, `Рекомпиляция: ${item.name}`,
      `Вместо «${esc(old.name)}» скомпилировано «${esc(item.name)}» за ментальное полудействие: ${techIcon("cognition")} Когниция −<b>${RECOMPILE_COST}</b>.`);
    return true;
  }
  return false;
}

/**
 * Поставить Техночудо в Процессы (стр. 368): только чудо с Процессом; Уникальный
 * — не второй одноимённый; новая Доктрина выключает прежнюю. Возвращает строку
 * для карточки ("" — ничего не поменялось). Тем же путём идёт галочка на листе.
 */
export async function startTechProcess(actor, item) {
  if (!item?.system?.process || item.system.sustained) return "";
  const block = uniqueProcessBlock(actor, item);
  if (block) return `${block} — не встало в Процессы.`;
  const dropped = doctrinesToDrop(actor, item);
  for (const d of dropped) {
    await d.update({ "system.sustained": false });
    await syncItemEffectsDisabled(d);
  }
  await item.update({ "system.sustained": true });
  await syncItemEffectsDisabled(item);
  const cost = [item.system.sustainCostX ? `${item.system.xValue} ${techIcon("cognition")}` : (item.system.sustainCost ? `${item.system.sustainCost === 0.5 ? "½" : item.system.sustainCost} ${techIcon("cognition")}` : ""),
    item.system.sustainEnergy ? `${item.system.sustainEnergy} ${techIcon("energy")}` : ""].filter(Boolean).join(" + ");
  return `Процесс: держится${cost ? ` (${cost} в начале Хода)` : " бесплатно"}`
    + (dropped.length ? `; Доктрина «${dropped.map(d => esc(d.name)).join("», «")}» выключена — активна только одна.` : ".");
}

/** Компенсатор ли чудо и его X (основной или доп. тип; X = 0 — законный рейтинг). */
function compensatorOf(item) {
  const sys = item?.system ?? {};
  const compExtra = (sys.extraTypes || []).find(e => e.type === "compensator");
  const hasComp = sys.miracleType === "compensator" || !!compExtra;
  let compX = sys.miracleType === "compensator" ? (sys.rating || 0) : 0;
  if (compExtra) compX = Math.max(compX, compExtra.x || 0);
  return { hasComp, compX };
}

/**
 * Тест Компенсатора (X): T−(10×X), каждый Успех снижает цену в ⚡ на 1 —
 * «как на активацию, так и на Процесс» (стр. 368). Модификатор Качества
 * Железа сюда НЕ идёт; бонус имплантов (Печь/Инферния/Solar), Фрейм
 * Эксплоратора, Электрорвение (Преимущество) — идут.
 * @returns {Promise<{enCost:number, line:string, rolls:Roll[]}>}
 */
/** «Сейчас» для счётчика тестов Компенсатора за Ход (rules/sanctus-battery.mjs). */
function compensatorNow() {
  const c = game.combat;
  return c?.started ? { combatId: c.id, round: c.round, turn: c.turn } : { worldTime: game.time?.worldTime ?? 0 };
}

export async function rollCompensator(actor, item, enCost, { extraBonus = 0 } = {}) {
  const { compX } = compensatorOf(item);
  // Санктус Батарея (стр. 380): +5×I.b, −10 за каждый предыдущий тест Компенсатора этого Хода.
  const turnNow = compensatorNow();
  const battery = sanctusBatteryBonus(actor, turnNow);
  // Фрейм Эксплоратора: −20 на тесты Компенсатора (rules/frames.mjs).
  const compBonus = (actor.system.techCompBonus || 0) + extraBonus + frameCompensatorMod(actor) + battery;
  const tTot   = actor.system.characteristics?.t?.total ?? 0;
  const compTh = tTot - 10 * compX + compBonus;
  // Electrovigour (wdbc-u0by): «Преимущество на тесты Т на Техночудеса с
  // типом Компенсатор» — безусловно, авто (кнопка активации без диалога).
  const electro = hasElectrovigour(actor);
  const rolls = [];
  for (let i = 0; i < (electro ? 2 : 1); i++) rolls.push(await new Roll("1d100").evaluate());
  const cPicked = pickReroll(rolls.map(r => r.total), "keepBest");
  const cRoll  = rolls[cPicked.index];
  const { success: cSucc, deg: cDeg } = testOutcome(cRoll.total, compTh);
  if (hasSanctusBattery(actor)) await actor.update({ [`flags.warhammer-dbc.${COMPENSATOR_TESTS_FLAG}`]: compensatorTestMark(actor, turnNow) });
  const reduce = cSucc ? Math.min(enCost, cDeg) : 0;
  const after = Math.max(0, enCost - reduce);
  const electroNote = cPicked.dropped.length ? `, Электрорвение: Преимущество, отброшено ${cPicked.dropped.join(", ")}` : "";
  const line = rollStatLine({
    label: `Компенсатор (X${compX})`, base: tTot,
    parts: [`T−${10 * compX}`, ...(compBonus ? [`${compBonus >= 0 ? "+" : ""}${compBonus}`] : []),
      ...(battery ? [`(в т.ч. Санктус Батарея +${battery})`] : [])],
    threshold: compTh, rv: cRoll.total, rerollNote: electroNote
  }) + `<div class="roll-threshold" style="font-size:0.85em;">${cSucc ? `−${reduce} ⚡ (${enCost}→${after})` : `Провал, цена ${after} ⚡`}</div>`;
  return { enCost: after, line, rolls };
}

/** Выбор X для цены «X ⚙» (1…свободная Когниция). null — отказ. */
async function askTechX(actor, item, free) {
  if (free < 1) {
    ui.notifications.warn(`«${item.name}»: цена X ⚙, а свободной Когниции нет.`);
    return null;
  }
  const def = Math.min(free, Math.max(1, Number(item.system.xValue) || 1));
  const raw = await foundry.applications.api.DialogV2.wait({
    window: { title: `${item.name}: цена X ⚙` },
    content: `<p>Сколько ${techIcon("cognition")} вложить в «${esc(item.name)}»? Свободно: <b>${free}</b>.</p>
      <label>X: <input type="number" name="x" value="${def}" min="1" max="${free}" autofocus/></label>`,
    buttons: [
      { action: "go", label: "Активировать", default: true, callback: (_ev, button) => button.form.querySelector('[name="x"]')?.value },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (raw === null || raw === undefined || raw === "cancel") return null;
  return Math.max(1, Math.min(free, parseInt(raw) || 1));
}

/** Активация Техночуда: Когниция + Энергия + тест Tech-Use (Ментальное) + урон. */
/**
 * Доктрина Негавольт (пачка Ж): сколько ⚙ потратить на доп. кубики урона Люминен.
 * @returns {Promise<{dice:number, line:string}>}
 */
async function askNegavoltDice(actor, item, { hated = false } = {}) {
  const max = negavoltSpendMax(actor, item, { hated });
  if (!max) return { dice: 0, line: "" };
  const have = Math.max(0, Number(actor.system?.cognition?.value) || 0);
  const can = Math.min(max, have);
  let spend = 0;
  if (can > 0) {
    const raw = await foundry.applications.api.DialogV2.wait({
      window: { title: "Доктрина Негавольт" },
      content: `<p>Потратить ⚙ на доп. кубики урона (по одной цели)? Есть ${have} ⚙, можно до ${can}.${hated ? " Цель Ненавистная — один кубик даром." : ""}</p>
        <label>⚙: <input type="number" name="n" value="0" min="0" max="${can}" autofocus/></label>`,
      buttons: [{ action: "ok", label: "Бросить", default: true, callback: (_e, b) => b.form.querySelector('[name="n"]')?.value },
        { action: "no", label: "Без траты", callback: () => 0 }],
      rejectClose: false
    });
    spend = Math.max(0, Math.min(can, Math.floor(Number(raw) || 0)));
    if (spend) await actor.update({ "system.cognition.value": have - spend });
  }
  const dice = spend + (hated ? 1 : 0);
  return { dice, line: dice ? `Доктрина Негавольт: +${dice}d10 урона${spend ? ` (−${spend} ⚙)` : ""}${hated ? ", Ненавистная цель" : ""}` : "" };
}

/**
 * Активация Техночуда. logisTargetUuid — объект чуда Логис с карточки теста (Ясность), вместо Foundry-таргета.
 * @returns {Promise<?{success:boolean, deg:number}>} null/undefined — не активировано
 */
export async function activateTechMiracle(actor, item, { logisTargetUuid = "" } = {}) {
  const sys      = item.system;
  // Цифровая Ненависть (rules/digital-hatred.mjs, Sahara 3-2501): −1 ⚙ к цене
  // активации (не Процессов) вредящего Техночуда, если ВСЕ цели — Ненавистные.
  // Цели — Foundry-таргет, тот же источник, что у Императива ниже.
  const hatredTargets = [...(game.user?.targets ?? [])].map(t => t.actor ?? null);
  const { cost: baseCogCost, discount: hatredDiscount } = techActivationCost(actor, item, hatredTargets);
  // Порченная Ноосфера (Лорд Дискордант): во вражеской ауре цена активации ×2 (combat/lord-discordant.mjs).
  const noosphereLord = corruptedNoosphereLord(actor);
  // Катушки Электрожреца без одежды: Компенсатор и Люминен (rules/electropriest.mjs).
  const coilsTech = coilsTechBonus(actor, item);
  // Омнимнезис добавляет к цене ⚙ переброса (ниже) — поэтому let.
  // Фрейм Технопровидца: +1 ⚙ к цене активации Ноо-/Аниматеургии (rules/frames.mjs).
  let   cogCost  = (baseCogCost + frameMiracleCognitionExtra(actor, item)) * (noosphereLord ? 2 : 1);
  // Цена активации Техночуда — Когниция И Энергия («2К+3Э»): Ноосфера удваивает обе.
  let   enCost   = (sys.energyCost || 0) * (noosphereLord ? 2 : 1);
  const cog      = actor.system.cognition || { value: 0, max: 0 };
  const en       = actor.system.energy || { value: 0, max: 0 };

  // Мононить «Поцелуй Мимика» (Volunteer Actor/Доброволец Актёр, wdbc-ux8a):
  // за доп. 10 сек/1м мононити персонаж лишается возможности творить
  // техночудеса — тот же гейт, что module/sheets/tabs/psychic.mjs у психосил.
  if (actor.system.conditions?.mimicWireBlocksPowers) {
    ui.notifications.warn(`«${item.name}»: мононить блокирует техночудеса.`);
    return;
  }
  // Императив на чужих союзников накладывает ГМ — нет его в игре, ⚙ не тратим.
  if (findTechImperative(item) && !canWriteImperative(hatredTargets.filter(Boolean))) {
    ui.notifications.warn(`«${item.name}»: цели Императива не ваши, а МИ нет в игре — наложить некому, ⚙ не списана.`);
    return;
  }

  // Ноосфера (книга стр. 369, core-7 п.4): «без подключения Техночудо не
  // сработает». Тумблер включается сам у владельцев Имплантов Механикум и Лат
  // Скитарии (rules/noosphere.mjs); выключен — значит, ГМ отметил глушение.
  if (!actor.system.noosphereConnected) {
    ui.notifications.warn(`«${item.name}»: ${actor.name} не подключён к Ноосфере — тумблер на вкладке ТЕХ.`);
    return;
  }

  // Вольтагейст: Капелла — только с Щитом в Процессах; Воздаяние — от 1 заряда (rules/voltagheist.mjs).
  const vgBlock = voltagheistActivationBlock(actor, item);
  if (vgBlock) { ui.notifications.warn(`${vgBlock}.`); return; }
  // «Можно активировать только с … в Процессах» (пачка Ж, флаг techRequires).
  const reqBlock = techRequiresBlock(actor, item, itemHasName);
  if (reqBlock) { ui.notifications.warn(`${reqBlock}.`); return; }

  // Манипула (Х): «требует хотя бы Х свободных рук» (стр. 368, core-7 п.3) —
  // занятость рук считает общий агрегатор rules/hands.mjs.
  const needHands = manipulaHands(item);
  if (needHands > 0) {
    const free = handsOccupied(actor).free;
    if (free < needHands) {
      ui.notifications.warn(`«${item.name}» — Манипула (${needHands}): нужно ${needHands} свободн. рук, свободно ${free}.`);
      return;
    }
  }

  // Логис-Данные (core стр. 386): чудеса Логис читают ЛД объекта, связанного с
  // тестом, — цель берём из Foundry-таргета. Ясность/Ясновидение/Пророчество/
  // Логарифм без ЛД на цели не активируются; Логарифм — сколько ЛД потратить.
  const logisSpec = logisMiracleSpec(item);
  let logis = null;
  if (logisSpec) {
    const ltDoc = logisTargetUuid ? await fromUuid(logisTargetUuid).catch(() => null) : null;
    const lt = logisTargetUuid ? ltDoc : [...(game.user?.targets ?? [])][0];
    const picked = lt?.actor ?? (logisTargetUuid ? lt : null);
    // Рутина и Ясность годятся на любой тест: без цели объект — сам жрец или статичный предмет (максимум ЛД).
    const selfOk = logisSpec.key === "routine" || logisSpec.key === "clarity";
    const isSelf = selfOk && (!picked || picked.uuid === actor.uuid);
    const ltActor = isSelf ? actor : (picked && picked.uuid !== actor.uuid ? picked : null);
    const lmapRaw = actor.getFlag?.("warhammer-dbc", LOGIS_FLAG) ?? {};
    const lmap = isSelf ? logisSeedSelf(lmapRaw, actor.uuid, logisCap(actor)) : lmapRaw;
    const ln = isSelf ? logisCountFor(actor, actor.uuid) : (ltActor ? logisCount(lmap, ltActor.uuid) : 0);
    // Рутина: «одна попытка на тест» — прошлая ещё ждёт своего теста.
    if (logisSpec.key === "routine" && actor.getFlag?.("warhammer-dbc", LOGIS_ROUTINE_FLAG)?.targetUuid === ltActor?.uuid) {
      const again = await foundry.applications.api.DialogV2.confirm({
        window: { title: item.name },
        content: `<p>Рутина по этому объекту уже пробовалась, а теста ещё не было: на один тест — одна попытка. Пробовать всё равно?</p>`,
        rejectClose: false
      });
      if (!again) return;
    }
    if (logisSpec.needs && ln < 1) {
      ui.notifications.warn(`«${item.name}»: нужна цель (Foundry-таргет) с накопленными Логис-Данными${ltActor ? ` — на ${ltActor.name} их нет` : ""}.`);
      return;
    }
    let spend = logisSpec.spend === "choose" ? 0 : logisSpec.spend;
    if (logisSpec.spend === "choose") {
      const raw = await foundry.applications.api.DialogV2.wait({
        window: { title: `${item.name}: сколько ЛД потратить` },
        content: `<p>ЛД на ${esc(ltActor.name)}: <b>${ln}</b>. Каждый — 3 Успеха теста и −5 цели к Избеганиям и встречным.</p>
          <label>ЛД: <input type="number" name="k" value="${ln}" min="1" max="${ln}" autofocus/></label>`,
        buttons: [
          { action: "go", label: "Потратить", default: true, callback: (_ev, button) => button.form.querySelector('[name="k"]')?.value },
          { action: "cancel", label: "Отмена", callback: () => null }
        ],
        rejectClose: false
      });
      if (raw === null || raw === undefined || raw === "cancel") return;
      spend = Math.max(1, Math.min(ln, parseInt(raw) || 1));
    }
    logis = { spec: logisSpec, target: ltActor, name: isSelf ? (lt?.name ?? "себе") : (lt?.name ?? ltActor?.name ?? ""), self: isSelf, n: ln, spend, mod: logisSpec.per * ln, map: lmap };
  }

  // Цена «X ⚙» (core-7 п.1): X выбирает техножрец при активации; выбор
  // хранится в xValue — им же платится Процесс «X ⚙» (processCostOf).
  if (sys.costX) {
    const free = Math.max(0, (cog.value || 0) - cogCost);
    const x = await askTechX(actor, item, free);
    if (x == null) return;
    cogCost += x * (noosphereLord ? 2 : 1);
    if (x !== Number(sys.xValue)) await item.update({ "system.xValue": x });
  }

  if (cogCost > (cog.value || 0)) {
    ui.notifications.warn(`Недостаточно Когниции: нужно ${cogCost}, есть ${cog.value || 0}.`);
    return;
  }

  // ── Железо (core-7 п.2, rules/tech-iron.mjs) ─────────────────────────────
  // Любой предмет актора с нужным именем (решение 23); Качество — только у
  // Технофокуса, наихудшее из найденного: Poor −10 / Good +5 / Best +10 к тесту
  // и к I (I.b пересчитывается) в формулах. Нет Железа — нельзя использовать.
  // Проверяется ДО компиляции Славословия: без Железа сначала говорим о нём,
  // а не отправляем компилировать (заметка QA, прогон 15).
  const QLABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
  let ironMod = 0, ironLine = "";
  if (String(sys.iron || "").trim()) {
    const iron = checkIron(actor, sys.iron);
    if (!iron.ok) {
      ui.notifications.warn(`«${item.name}»: нет нужного Железа — ${iron.missing.join(", ")}. Без него Техночудо не работает.`);
      return;
    }
    ironMod  = iron.mod;
    ironLine = `Железо (${iron.matched.map(m => `${String(m.name).split("/")[0].trim()} ${QLABEL[m.quality] ?? ""}`).join(", ")})`
      + (ironMod ? ` → тест ${ironMod >= 0 ? "+" : ""}${ironMod}, I ${ironMod >= 0 ? "+" : ""}${ironMod} в формулах` : "");
  }

  // ── Славословие: требует предварительной компиляции (X×5 минут) ──────────
  // Может быть primary-типом (X = sys.rating) ИЛИ элементом extraTypes на
  // предмете другого primary-типа (напр. «Императив (I.b×2), Славословие(1)»
  // — wdbc-lp7r) — тогда X свой, из самого extraType, а sys.rating занят под
  // основной тип. isItemActive (module/apps/effects.mjs) уже читает оба
  // случая тем же способом — держим гейт активации в согласии с ним.
  const isSlavo = isSlavoslovieItem(item);
  if (isSlavo && !sys.compiled) {
    // Ксанитские Врата: компилируются только в конце успешного ритуала призыва (apps/delayed-summon.mjs).
    if (itemHasName(item, "Xanite Gate")) {
      ui.notifications.warn(`«${item.name}»: компилируется в ритуале призыва, где вы Ритуалист или ассистент, — после Успеха выберите «Запереть».`);
      return;
    }
    const x = slavoCompileX(actor, item);
    // Вотивная Месса и Рекомпиляция (rules/technomystic-talents.mjs, Sahara 3-2501):
    // быстрые способы компиляции за ⚙ вместо X×5 минут. Предлагаются, только если
    // Талант есть и ⚙ хватает; отказ — обычная компиляция ниже.
    const compiledNow = await offerFastCompile(actor, item, x);
    if (compiledNow) return;
    // Уведомление «идёт компиляция», а не карточка теста: ни броска, ни Порога
    // — на общий сборщик helpers/test-card.mjs не переводится (wdbc-kuun).
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
          <div class="wh-roll-result">
            <div class="roll-header">${rollIcon("chart","#8fd0ff")}Компиляция Славословия: ${esc(item.name)}</div>
            <div class="roll-threshold">Требуется компиляция <b>${x}×5 = ${x * 5}</b> минут. Держится как Процесс с Ценой ½X = <b>${Math.ceil(x / 2)}</b> Когниции.</div>
            <div class="roll-outcome"><span class="roll-success">Отметьте «Скомпилировано» (кнопка ниже или «⚙ Компилировать» на вкладке ТЕХ), затем активируйте.</span></div>
            <button type="button" class="tech-compile-card-btn" data-actor-uuid="${esc(actor.uuid)}" data-item-id="${esc(item.id)}">✓ Скомпилировано — отметить</button>
          </div>`
    }, game.settings.get("core", "rollMode")));
    return;
  }

  // «Тест: Автоматически» (пачка Ж): без броска, 1 Успех; навык для подписи — Tech-Use.
  const autoTest  = techTestIsAuto(sys);
  const skKey     = (!autoTest && sys.testSkill) || "techUse";
  const skillDef   = SKILLS_DEF[skKey];
  const skillLabel = skillDef?.label ?? "Tech-Use";
  const sk         = actor.system.skills?.[skKey];
  const base       = sk?.total ?? -20;
  // Общий сбор модификаторов (wdbc-ct65.2): раньше здесь стояла одна
  // Усталость, а «+10 к тестам Технопользования» с Черты или импланта в
  // активацию Техночуда не попадало — путь шёл мимо реестра правил.
  const ruleMods   = collectTestMods(actor, { kind: "skill", skill: skKey, char: skillDef?.char ?? "int",
    ...(logis ? { logisActivation: true } : {}) });
  const testMod    = sys.testMod || 0;
  const eff        = base + ruleMods.total + testMod + ironMod + (logis?.mod ?? 0);
  const allRolls   = [];

  // Логис Ясновидение: тест чуда — сам тест Уклонения/Парирования по последней карточке атаки этой цели.
  if (logis?.spec.key === "clairvoyance" && !fieldFailsTechPower(actor, logis.target)) {
    const { clairvoyanceDefence } = await import("../../combat/logis-phase2.mjs");
    const done = await clairvoyanceDefence(actor, item, {
      attacker: logis.target, total: eff - ruleMods.total, n: logis.n,
      pay: async () => { if (cogCost > 0) await actor.update({ "system.cognition.value": Math.max(0, (cog.value || 0) - cogCost) }); }
    });
    if (done !== null) return done ? { success: true, deg: 1 } : undefined;
  }

  // ── Компенсатор (X): тест Т−(10×X) снижает цену в ⚡ на 1 за Успех ─────────
  // Мод. Качества Железа НЕ применяется. Бонус имплантов (Печь/Инферния/Solar).
  let compLine = "";
  // X = 0 — законный рейтинг (тест T−0, у 10 чудес книги), поэтому признак
  // Компенсатора — сам тип, а не X > 0.
  // Доктрина Корпускарии снимает тип Компенсатор у Люминен Всплеска (пачка Ж).
  const compInfo = compensatorOf(item);
  const hasComp = compInfo.hasComp && !doctrineDropsCompensator(actor, item);
  const compX = compInfo.compX;
  // Малагра: снимок до траты зарядов — Катушка активна, пока заряды есть.
  let malagra = malagraMiracleMods(actor, item);
  // Йовекс — «может»: при Компенсаторе спрашиваем, стоит ли +1d10 потери снижения цены.
  if (malagra.autoFailComp && hasComp && enCost > 0) {
    const take = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Йовекс — ${actor.name}` },
      content: `<p>Усилить «${esc(item.name)}»: урон +1d10, Pen +${malagra.pen}? Тогда тест Компенсатора проваливается сам (цена ${enCost} ⚡).</p>`,
      rejectClose: false
    });
    if (!take) malagra = malagraMiracleMods(actor, item, { iovex: false });
  }
  if (hasComp && enCost > 0 && malagra.autoFailComp) {
    compLine = `<div class="roll-threshold" style="font-size:0.85em;">Компенсатор (X${compX}): Йовекс — провал без броска, цена ${enCost} ⚡</div>`;
  } else if (hasComp && enCost > 0) {
    const comp = await rollCompensator(actor, item, enCost, { extraBonus: coilsTech.test });
    allRolls.push(...comp.rolls);
    enCost = comp.enCost;
    compLine = comp.line;
  }

  // Проверка Энергии — после снижения Компенсатором, до основного теста.
  // «Вместо траты 1 ⚡ получить 1 Усталости» (стр. 367, core-7 п.3): не хватает —
  // предлагаем добрать Усталостью; списывается только при Успехе (как ⚡).
  const enShort = energyShortfall(en.value, enCost);
  if (enShort.fatigue > 0) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: `${item.name}: не хватает Энергии` },
      content: `<p>Нужно <b>${enCost}</b> ⚡, в Катушке <b>${en.value || 0}</b>. Доплатить Усталостью: <b>+${enShort.fatigue}</b>? (Катушка опустеет; платится, только если чудо сработает.)</p>`,
      yes: { label: `Доплатить Усталостью (+${enShort.fatigue})` }, no: { label: "Отмена" },
      rejectClose: false
    });
    if (!ok) return;
  }

  // ── Основной тест активации ──────────────────────────────────────────────
  const roll    = autoTest ? null : await new Roll("1d100").evaluate();
  if (roll) allRolls.push(roll);
  // Поле Дискорданта (rules/null-zones.mjs): цель — или сам техножрец, если
  // цели нет, — в поле: «автоматически проваливаются… считается как
  // Критический Провал». Куб брошен для истории, в зачёт идёт 100.
  const fieldTarget = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const fieldFail = fieldFailsTechPower(actor, fieldTarget);
  // Провал — и при пороге ≥ 100, где «100 ≤ порога» иначе прошло бы Успехом.
  let rv      = fieldFail ? 100 : (autoTest ? null : roll.total);
  const out   = autoTest ? null : testOutcome(rv, eff);
  let success = !fieldFail && (autoTest || out.success);
  let deg     = autoTest ? 1 : out.deg;

  // Омнимнезис: «потратить 1 ⚙, чтобы перебросить тест I на активацию Техночуда».
  // Спрашиваем только после провала (по успеху переброс обычно не нужен) и если
  // ⚙ хватает на переброс сверх цены активации. Поле Дискорданта перебросом не
  // обходится — оно не бросок, а автопровал. Переброс заменяет результат.
  let omnimnesisLine = "";
  if (!success && !fieldFail && hasOmnimnesis(actor)
      && (cog.value || 0) - cogCost >= COGNITION_REROLL_COST) {
    const again = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Омнимнезис — ${actor.name}` },
      content: `<p>Активация «${esc(item.name)}» провалена (бросок <b>${rv}</b> при Пороге <b>${eff}</b>). Потратить <b>${COGNITION_REROLL_COST} ⚙</b> и перебросить?</p>`,
      yes: { label: `Перебросить (−${COGNITION_REROLL_COST} ⚙)` }, no: { label: "Нет" },
      rejectClose: false
    });
    if (again) {
      const roll2 = await new Roll("1d100").evaluate();
      allRolls.push(roll2);
      cogCost += COGNITION_REROLL_COST;
      omnimnesisLine = `Омнимнезис: −${COGNITION_REROLL_COST} ⚙, переброс ${rv} → ${roll2.total}`;
      rv = roll2.total;
      ({ success, deg } = testOutcome(rv, eff));
    }
  }
  // Вольтаическое Слияние (Электрожрец): переброс активации Люминен за 1 аблативную Рану щита.
  let confluenceLine = "";
  if (!success && !fieldFail && await voltaicConfluenceReroll(actor, item, `Активация «${item.name}» провалена (бросок ${rv} при Пороге ${eff}).`)) {
    const roll3 = await new Roll("1d100").evaluate();
    allRolls.push(roll3);
    confluenceLine = `Вольтаическое Слияние: −1 аблативная Рана, переброс ${rv} → ${roll3.total}`;
    rv = roll3.total;
    ({ success, deg } = testOutcome(rv, eff));
  }

  // Трата ресурсов: Когниция ⚙ — всегда (до теста), Энергия ⚡ — только при Успехе.
  const resUpd = {};
  if (cogCost > 0)            resUpd["system.cognition.value"] = Math.max(0, (cog.value || 0) - cogCost);
  if (enCost  > 0 && success) resUpd["system.energy.value"]    = enShort.energyAfter;
  // Недостача ⚡ — Усталостью (общий путь: обморок/иммунитет, conditions.mjs).
  const fatigueRes = (success && enShort.fatigue > 0)
    ? fatigueChangeFields(actor, (Number(actor.system.fatigue?.value) || 0) + enShort.fatigue) : null;
  if (fatigueRes) Object.assign(resUpd, fatigueRes.fields);

  // Псалом Незримой Крепости (wdbc-173l): +2 аблативные Раны за Успех этой
  // активации — переоформляет прошлый Купол, не складывает между активациями
  // (module/rules/psalm-unseen-fortress.mjs).
  let psalmSection = "";
  const FLAG = "warhammer-dbc", PSALM_FLAG = "psalmUnseenFortressAblative";
  if (success && isPsalmUnseenFortressItem(item)) {
    const prevContribution = Number(actor.getFlag(FLAG, PSALM_FLAG)) || 0;
    const result = psalmUnseenFortressGrant(actor.system, prevContribution, deg);
    resUpd["system.wounds.ablative"] = result.ablative;
    resUpd["system.wounds.ablativeMax"] = result.ablativeMax;
    resUpd[`flags.${FLAG}.${PSALM_FLAG}`] = result.contribution;
    psalmSection = `<div class="roll-threshold">Купол Рефрактора: <b>${result.contribution}</b> аблативных Ран (2×${deg} Успех${deg === 1 ? "" : "а"})</div>`;
  }

  if (Object.keys(resUpd).length) await actor.update(resUpd);
  if (fatigueRes) await announceFatigueChange(actor, fatigueRes);
  // Порченная Ноосфера: опустил Когницию до 0 во вражеской ауре — Лорд получает 1 Когницию.
  if (noosphereLord && cogCost > 0) await corruptedNoosphereDrain(actor, noosphereLord, cog.value || 0, resUpd["system.cognition.value"]);

  // Славословие: при успехе компиляция расходуется (одноразово)
  if (isSlavo && success) await item.update({ "system.compiled": false });

  // Процесс (стр. 368, core-7 п.3): «после активации остаётся активным, пока
  // персонаж не отключит его» — встаёт в Процессы сам. Уникальный — не второй
  // одноимённый; Доктрина — выключает прежнюю Доктрину.
  const processLine = success ? await startTechProcess(actor, item) : "";

  // Срок без Процесса (пачка Ж): «до начала следующего Хода» и т.п. — записи
  // Конструктора чуда действуют этот срок (метка psyTimed, как у психосил).
  let timedLine = "";
  const durRd = mechItemRollData(actor, item);
  let techDur = success ? techDurationFor(item, durRd) : null;
  // Срок кубиком («1d5 Раундов»): бросается один раз в момент наложения, бросок — в карточку.
  let durRollNote = "";
  if (success && !techDur && techDurationHasDice(item)) {
    try {
      const durRoll = await new Roll(techDurationDiceExpr(item, durRd)).evaluate();
      allRolls.push(durRoll);
      const amount = Math.max(0, Math.floor(Number(durRoll.total) || 0));
      durRollNote = ` (бросок срока ${sys.activeDuration}: ${amount})`;
      techDur = amount > 0 ? { amount, unit: sys.activeUnit || "round" } : null;
    } catch (e) { console.error(e); ui.notifications.warn(`«${item.name}»: не удалось бросить срок «${sys.activeDuration}».`); }
  }
  if (techDur) {
    await item.setFlag?.("warhammer-dbc", PSY_TIMED_FLAG, psyTimedState(techDur, { worldTime: game.time?.worldTime ?? 0, combat: combatOfCaster(actor) }));
    await syncItemEffectsDisabled(item);
    timedLine = techDur.unit === "turnEnd" ? "Действует до конца этого Хода — снимется само."
      : techDur.unit === "round" && techDur.amount === 1
      ? "Действует до начала следующего Хода — снимется само."
      : `Действует ${techDur.amount} ${{ round: "Раунд(ов)", minute: "мин.", hour: "ч.", day: "сут." }[techDur.unit] ?? techDur.unit}${durRollNote} — снимется само.`;
  }

  // Свойства атаки Техночуда — тот же движок, что у оружия и психосил (стр.
  // 166-170): раньше поля для них не было вовсе, и Экстремальный урон/Рвущее/
  // Проверенное для техночудес не считались — только текстом в «Эффекте».
  // Качество Железа модифицирует I.b в формулах эффектов/дальности (best +1, poor −1).
  let chars = actor.system.characteristics;
  if ((ironMod || malagra.ib || malagra.i) && chars?.int) {
    chars = foundry.utils.deepClone(chars);
    chars.int = ironAdjustedInt(chars.int, ironMod);
    chars.int.bonus = (chars.int.bonus || 0) + malagra.ib;
    chars.int.total = (chars.int.total || 0) + malagra.i;
  }
  // X основного типа — числом или формулой профиля («Императив (I.b×2)»).
  // Вольтагейст Воздаяние: X — потраченные заряды щита (тратятся все, при любом исходе).
  const xRating = isVoltagheistRetribution(item) ? await spendRetributionCharges(actor) : techRating(actor, item, chars);
  // Незримый шаблон радиусом I.b м (пачка Ж, regions/tech-zone.mjs): ставится мышью,
  // держится, пока чудо в Процессах; задетым — записи шаблона (I.b этой активации).
  if (success && techZoneConfig(item)) {
    const ib = Number(chars?.int?.bonus) || 0;
    // Сбой размещения не должен обрывать карточку: ⚙/⚡ уже списаны (ревью пачки Ж).
    const region = await placeTechZone(actor, item, ib).catch(e => { console.error(e); return false; });
    // Запрос ушёл ГМу — «размещён» писать рано (мелочь ревью пачки Ж).
    timedLine += region === "relayed" ? `${timedLine ? " " : ""}Шаблон ${Math.max(1, ib)} м передан МИ: появится на карте после его подтверждения и будет действовать, пока чудо в Процессах.`
      : region ? `${timedLine ? " " : ""}Шаблон ${Math.max(1, ib)} м размещён: действует на задетых, пока чудо в Процессах.`
      : `${timedLine ? " " : ""}Шаблон не размещён — эффект не действует (ПКМ/нет сцены).`;
  }
  // Рейтинги свойств — формулами книги («Blast (I.b)», «Arc (7/1d10+½I.b)»): rules/tech-miracle-data.mjs.
  // Доктрины Люминен правят профиль (пачка Ж, rules/tech-doctrines.mjs).
  const docMods = success ? doctrineAttackMods(actor, item, { ib: Number(chars?.int?.bonus) || 0, deg }) : { props: [], pen: 0, lines: [] };
  const atkProps = resolveWeaponPropsList(techPropRatings([...(sys.weaponProps ?? []), ...docMods.props], { actor, chars, x: xRating }));
  const wp       = aggregateAuto(atkProps);

  // Урон (если задан и активация удалась)
  let dmgSection = "";
  // Добавки атаки (пачка Ж, rules/tech-attack-extras.mjs): Уклонение по Успехам,
  // второй профиль, молнии Осквернения, корона Электроманта (урон — у атакующего).
  const atkSpec = techAttackSpec(item);
  if (success && sys.damage && !techDamageDeferred(atkSpec)) {
    const baseF = resolveCharFormula(String(sys.damage).replace(/(?<![A-Za-z])X(?=d\d|[^A-Za-z]|$)/g, String(xRating)), chars, actor.system.corruptionBonus ?? 0) + (coilsTech.dmg ? ` + ${coilsTech.dmg}` : "");
    // Доктрина Негавольт: до 3 ⚙ за доп. кубик урона Люминен (по Ненавистной — кубик даром, до 2 ⚙).
    const negaDice = await askNegavoltDice(actor, item, { hated: negavoltHated(actor, hatredTargets) });
    if (negaDice.line) docMods.lines.push(negaDice.line);
    const extraDice = [malagra.extraDice, negaDice.dice ? `${negaDice.dice}d10` : ""].filter(Boolean).join(" + ");
    const f = applyDamageDiceMods(extraDice ? `${baseF} + ${extraDice}` : baseF, wp);
    // «Как очередь: 1 попадание за каждый Успех» (Глаза Моравека, пачка Ж) — по кнопке урона на попадание.
    const hits = techHitsFor(item, deg);
    for (let hit = 1; hit <= hits; hit++) try {
      let dmgRoll = await new Roll(f).evaluate();
      allRolls.push(dmgRoll);
      // Вольтаическое Слияние: переброс урона Люминен за 1 аблативную Рану щита.
      if (await voltaicConfluenceReroll(actor, item, `Урон «${item.name}»: ${dmgRoll.total}.`)) {
        dmgRoll = await new Roll(f).evaluate();
        allRolls.push(dmgRoll);
      }
      // Экстремальный урон (стр. 166-170) — тот же расчёт, что у оружия/психосил.
      const ext = await rollExtremeDamage(dmgRoll, { wp, damageType: sys.damageType, hitLocation: "Торс", attacker: actor });
      if (ext.exRoll) allRolls.push(ext.exRoll);
      const dt  = DAMAGE_TYPES[sys.damageType] || sys.damageType;
      // Пробитие числом и формулой («Pen ½I.b»), с той же поправкой I.b, что у урона (Железо, Совершенная Катушка).
      const pen = techPowerPenetration(sys, chars, actor.system.corruptionBonus ?? 0) + coilsTech.pen + malagra.pen + docMods.pen;
      const extStr = ext.hasExtreme ? `
          <div class="roll-extreme-block">
            <b>Экстремальный урон</b> · d5: ${ext.extremeLevel}
            ${ext.critEffect ? `<div class="roll-crit-effect">${ext.critEffect}</div>` : ""}
          </div>` : "";
      dmgSection += `
          <div class="roll-damage-section">
            <div class="roll-damage-label">${hits > 1 ? `Попадание ${hit}/${hits}. ` : ""}Урон (${dt}, Проб. ${pen}): <b>${dmgRoll.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${sys.damageType}" data-damage-subtype="${sys.damageSubtype || ""}"
              data-hit-location="Торс"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}" data-attacker-uuid="${actor.uuid}"
              data-tech-source="${techSourceAttr(item, foundry.utils.randomID(), (enCost || 0) - (enShort.fatigue || 0))}"
              data-felling="${wp.fellingRating ?? 0}"
              data-primitive="${wp.primitive ? 1 : 0}"
              data-ignore-shield="${wp.ignoreShield ? 1 : 0}"
              data-warp-soak="${wp.warpSoak ? 1 : 0}"
              data-lance="${wp.lance ? 1 : 0}"
              data-sanctified="${wp.sanctified ? 1 : 0}"
              data-corrosive="${wp.corrosiveRating ?? 0}" data-crippling="${wp.cripplingRating ?? 0}"
              data-piercing="${wp.piercing ? 1 : 0}" data-ignore-armour="${atkSpec.ignoreArmour ? 1 : 0}"
              data-haywire="${wp.haywire ? (wp.haywireRating ?? 0) : ""}" data-haywire-power="${wp.haywirePower ?? ""}" data-haywire-dmg2="${wp.haywireDamage2 || ""}"
              data-has-extreme="${ext.hasExtreme ? 1 : 0}">
              Применить урон: ${dmgRoll.total} → Торс
            </button>
            ${atkSpec.teleportMaxDie ? `<div class="roll-defense-note">🌀 Цели полностью в шаблоне (даже без урона) телепортируются на до <b>${maxDieOf(dmgRoll)}</b> м (больший кубик урона) в незанятое место по выбору жреца.</div>` : ""}
          </div>${extStr}`;
    } catch(e) { ui.notifications.warn(`Не удалось бросить урон: ${sys.damage}`); console.error(e); }
  }

  if (success) dmgSection += await techAttackExtrasSection(actor, item, atkSpec, { deg, chars, xRating, allRolls });

  // Свойства атаки: памятки + кнопки эффектов на цель — то же, что у оружия/психосил.
  let attackPropsSection = "";
  if (success && atkProps.length) {
    const propBlock  = buildPropertyChatBlock(atkProps);
    const effectBtns = buildTargetEffectButtons(atkProps, { hit: true });
    attackPropsSection = (propBlock || "") + (effectBtns || "");
  }

  const cogIco = techIcon("cognition");
  const enIco  = techIcon("energy");
  const costLine = [
    cogCost ? `${cogIco} Когниция −<b>${cogCost}</b>${hatredDiscount ? ` <span title="Цифровая Ненависть: все цели — Ненавистные">(Цифровая Ненависть −${hatredDiscount})</span>` : ""}` : "",
    // Цена дошла до 0 только благодаря скидке — без подсказки игрок не поймёт, куда делась Когниция.
    (!cogCost && hatredDiscount) ? `${cogIco} Когниция −<b>0</b> <span title="Цифровая Ненависть: все цели — Ненавистные">(Цифровая Ненависть −${hatredDiscount})</span>` : "",
    enCost  ? `${enIco} Энергия −<b>${enCost}</b>${(success && enShort.fatigue) ? ` (из них <b>${enShort.fatigue}</b> Усталостью)` : ""}`    : "",
    (sys.sustained && sys.sustainCost) ? `Поддержание ${sys.sustainCost} ${cogIco}/Ход` : ""
  ].filter(Boolean).join(" | ");

  // Автоматизация «vs Инфограждение» (Numerica Curse/Delving, Scrapcode
  // Injection, Techsorcism Purge) и усиливающих чудес (Techsorcism Ward,
  // Vox Warding) — module/apps/infoguard.mjs.
  const infoguardSection = await infoguardInteractionSection(actor, item, { success });
  // Нумерика, Фантазм, Приказ Шива, Скрапкод: встречный тест цели — своей карточкой («Под контролем»).
  if (success) await (await import("../../combat/actor-control-cast.mjs")).controlTechOnSuccess(actor, item, { deg, threshold: eff });

  // ── Императив (wdbc-yu32): раздача временного баффа целям, взятым из
  // Foundry-таргета (game.user.targets) — тот же приём, что у Bone Song/
  // Песни Стремительности (combat/bone-song.mjs, combat/song-of-swiftness.mjs).
  // Бонус остаётся редактируемым числом (диалог), «до конца следующего Хода
  // или до замены» гейтит module/rules/imperative.mjs.
  let imperativeSection = "";
  const imperativeConfig = success ? findTechImperative(item) : null;
  if (imperativeConfig) {
    // Два токена одного актора — одна цель (носитель один на актора).
    const targets = [...new Set([...(game.user.targets ?? [])].map(t => t.actor).filter(Boolean))];
    // Императив (Х): «воздействует на до Х согласных целей» — лишние отсекаются.
    const maxTargets = xRating > 0 ? xRating : targets.length;
    const cut = targets.length > maxTargets ? targets.splice(maxTargets) : [];
    const noGmImperative = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("warn","#ffb84d")}Императив: цели не ваши, а МИ нет в игре — наложить некому.</div>`;
    const cutNote = cut.length ? `<div class="roll-threshold" style="font-size:0.85em;">Императив (${maxTargets}): лишние цели не затронуты — ${cut.map(t => esc(t.name)).join(", ")}.</div>` : "";
    if (!targets.length) {
      imperativeSection = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("warn","#ffb84d")}Императив: цели не выбраны — наведите Foundry-таргет на согласных целей и активируйте снова.</div>`;
    } else if (imperativeConfig.evasionBonus == null) {
      // Простые Императивы (core-7 п.6): числа книжные, без диалога —
      // тесты BS/WS правилом, AP/SPD эффектом носителя (rules/imperative-effects.mjs).
      // Чужому союзнику Императив пишет ГМ (combat/imperative-write.mjs, gm-relay).
      if (!canWriteImperative(targets)) {
        imperativeSection = noGmImperative;
      } else {
        for (const targetActor of targets) await imposeImperative(targetActor, { item, caster: actor });
        imperativeSection = `<div class="roll-threshold">${rollIcon("bolt","#ffd24d")}${esc(imperativeConfig.label)} → ${targets.map(t => esc(t.name)).join(", ")}. До конца следующего Хода или до замены.</div>${cutNote}`;
      }
    } else {
      const raw = await foundry.applications.api.DialogV2.wait({
        window: { title: imperativeConfig.label },
        content: `<label>Бонус/штраф на Избегания: <input type="number" name="bonus" value="${imperativeConfig.evasionBonus}" autofocus/></label>
          <p style="font-size:0.85em;opacity:.8;">${esc(imperativeConfig.evasionRecoilNote)}</p>`,
        buttons: [
          { action: "apply", label: "Наложить", default: true,
            callback: (_ev, button) => button.form.querySelector('[name="bonus"]')?.value },
          { action: "cancel", label: "Отмена", callback: () => null }
        ],
        rejectClose: false
      });
      if (raw === null || raw === undefined) {
        imperativeSection = `<div class="roll-threshold" style="font-size:0.85em;">Императив: наложение отменено.</div>`;
      } else {
        // Бонус — целое в пределах ±100 (столько же пропускает ГМ по сокету).
        const chosen = Math.max(-100, Math.min(100, Math.trunc(Number(raw) || 0)));
        // Знак «кроме Отскока в укрытие» (wdbc-hdxj) фиксирован книгой и не следует
        // за chosen — бонусы собирает combat/imperative-write.mjs::imperativeBonuses.
        if (!canWriteImperative(targets)) imperativeSection = noGmImperative;
        else {
          for (const targetActor of targets) await imposeImperative(targetActor, { item, caster: actor, evasionBonus: chosen });
          imperativeSection = `<div class="roll-threshold">${rollIcon("bolt","#ffd24d")}${esc(imperativeConfig.label)}: ${chosen >= 0 ? "+" : ""}${chosen} на Избегания → ${targets.map(t => esc(t.name)).join(", ")}. До конца следующего Хода или до замены.</div>
          <div class="roll-threshold" style="font-size:0.85em;opacity:.8;">${esc(imperativeConfig.evasionRecoilNote)}</div>${cutNote}`;
        }
      }
    }
  }

  // Разовые эффекты (пачка Ж): лечение Санктуса/Компенсации/Псалма, ⚙ Эликсира — combat/tech-miracle-fx.mjs.
  if (success) {
    const fxTargets = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
    const fxLines = await applyTechMiracleFx(actor, item, { deg, ib: Number(chars?.int?.bonus) || 0, targets: fxTargets })
      .catch(e => { console.error(e); return [`Эффект «${esc(item.name)}» не применился — см. консоль.`]; });
    imperativeSection += fxLines.map(l => `<div class="roll-threshold">${l}</div>`).join("");
  }

  // Вольтагейст Капелла (core-7 п.6): союзникам-целям — купол до начала следующего Хода техножреца.
  if (success && isVoltagheistChapel(item)) {
    const allies = [...(game.user.targets ?? [])].map(t => t.actor).filter(a => a && a !== actor);
    const got = allies.length ? await grantChapelShields(actor, allies) : [];
    imperativeSection += got.length
      ? `<div class="roll-threshold">${rollIcon("shield","#8fd0ff")}Вольтагейст Капелла → ${got.map(esc).join(", ")}: щит-купол до начала следующего Хода ${esc(actor.name)}; первое отражение бесплатно.</div>`
      : `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("warn","#ffb84d")}Капелла: союзник не выбран — наведите Foundry-таргет на союзника.</div>`;
  }

  // Ноосферное Сканирование чужими (справка Аудита, часть 2): Инфо Шёпот ждёт
  // следующего чуда; у остальных — кнопка «📡 Засечь» с Шёпотом, Призраком,
  // открытым каналом Вокс Печати и потраченной ⚡ (её возвращает Инфо Парирование).
  let nooscanSection = "";
  if (isInfoWhisper(item)) {
    if (success) {
      const wx = Math.max(1, Number(item.system?.xValue) || 1);
      await actor.setFlag("warhammer-dbc", INFO_WHISPER_FLAG, wx);
      nooscanSection = `<div class="roll-threshold">🤫 Следующее Техночудо засечь труднее: нужно на <b>${wx}</b> Успех(а) больше.</div>`;
    }
  } else {
    const whisper = Number(actor.getFlag?.("warhammer-dbc", INFO_WHISPER_FLAG)) || 0;
    if (whisper) await actor.unsetFlag("warhammer-dbc", INFO_WHISPER_FLAG);
    if (success && !fieldFail) {
      const open = isOpenChannelMiracle(item);
      const ghost = open ? { ghost: 0, roll: null, line: "" } : await rollDigitalGhostForMiracle(actor);
      if (ghost.roll) allRolls.push(ghost.roll);
      nooscanSection = (ghost.line ? `<div class="roll-threshold" style="font-size:0.85em;">${ghost.line}</div>` : "")
        + nooscanCardSection({
          activatorUuid: actor.uuid, itemId: (sys.process || techDur) ? item.id : "", itemName: item.name, discipline: sys.discipline,
          whisper, ghost: ghost.ghost, open, energySpent: Math.max(0, enCost - enShort.fatigue), fatigueSpent: enShort.fatigue,
          activationId: foundry.utils.randomID()
        });
    }
  }

  // Хор Непросвещённых (стр. 384): «в начале следующего Хода техножреца, после
  // оплаты Процессов, за каждые полные 2 цели … восстанавливает 1 ⚙» — цели из
  // Foundry-таргета (до рейтинга Императива), ⚙ отдаёт cognitionRest.
  if (success && isChoirOfUnenlightened(item)) {
    const allies = [...new Set([...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a && a !== actor))];
    const n = xRating > 0 ? Math.min(allies.length, xRating) : allies.length;
    await actor.setFlag("warhammer-dbc", CHOIR_FLAG, n);
    imperativeSection += `<div class="roll-threshold">🎶 Хор Непросвещённых: целей <b>${n}</b> — в начале следующего Хода +<b>${Math.floor(n / 2)}</b> ⚙ после оплаты Процессов.</div>`;
  }

  // Логис-Данные: траты и итог (rules/logis-data.mjs). Ясность теряет 1 ЛД при любой
  // попытке («может потерять 1 ЛД … и попытаться»), Логарифм — выбранные при Успехе.
  let logisSection = "";
  if (logis) {
    const who = esc(logis.name || "цель");
    const lines = [];
    const spendNow = logis.spec.key === "clarity" ? 1 : (success && logis.spec.key === "logarithm" ? logis.spend : 0);
    if (spendNow) {
      const nextMap = logisSpendPlan(logis.map, logis.target.uuid, spendNow);
      if (nextMap) await actor.setFlag("warhammer-dbc", LOGIS_FLAG, nextMap);
      lines.push(`−${spendNow} ЛД на ${who} (осталось ${logis.n - spendNow}).`);
    }
    const NSF = "warhammer-dbc";
    // Провал Рутины тоже метится (bonus 0): «одна попытка на тест».
    if (logis.spec.key === "routine" && logis.target) await actor.setFlag(NSF, LOGIS_ROUTINE_FLAG,
      { targetUuid: logis.target.uuid, bonus: success ? logis.spec.bonusPer * logis.n : 0 });
    if (success) {
      if (logis.spec.key === "routine") lines.push(`Бонус <b>+${logis.spec.bonusPer * logis.n}</b> (+10×${logis.n} ЛД) к следующему тесту, связанному с ${who}, — встанет в Порог сам.`);
      if (logis.spec.key === "clarity") lines.push(logisTargetUuid ? "Тест перебрасывается." : `Можно перебросить тест, связанный с ${who} (правый клик по его карточке).`);
      if (logis.spec.key === "clairvoyance") lines.push(`Считается Уклонением или Парированием против атаки ${who}: ${deg} ${_degWord(deg)} — урон по этому попаданию не бросать, если Избегание удалось.`);
      if (logis.spec.key === "logarithm") {
        await actor.setFlag(NSF, LOGIS_LOGARITHM_FLAG, { targetUuid: logis.target.uuid, spend: logis.spend });
        lines.push(`Следующий тест против ${who}: автоматически Успех с <b>${3 * logis.spend}</b> Успехами; у цели <b>−${5 * logis.spend}</b> к Избеганиям и встречным против этого действия.`);
      }
      if (logis.spec.key === "prophecy") {
        await actor.setFlag(NSF, LOGIS_PROPHECY_FLAG, { targetUuid: logis.target.uuid, name: logis.name });
        await actor.setFlag(NSF, LOGIS_REACTION_FLAG, { targetUuid: logis.target.uuid, value: 1 });
        lines.push(`Фокус на ${who}: доп. Реакция только против её действий; <b>+${5 * logis.n}</b> к встречным и Избеганиям против её физических действий, у неё такой же штраф против ваших; раз в Раунд — переброс теста против неё или заставить её перебросить (правый клик по карточке теста).`);
      }
    }
    logisSection = lines.map(l => `<div class="roll-threshold">🧮 ${l}</div>`).join("");
  }

  const techDice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  await postTestCard(actor, {
    icon: rollIcon("gear", "#8fd0ff"), title: `Техночудо: ${esc(item.name)}`,
    threshold: autoTest
      ? `<div class="roll-threshold">Тест: <b>Автоматически</b> — без броска</div>`
      : rollStatLine({
        label: skillLabel, base,
        parts: [...(testMod !== 0 ? [`${testMod >= 0 ? "+" : ""}${testMod}`] : []), ...ruleMods.parts,
          ...(logis?.mod ? [`ЛД ${logis.n}×${logis.spec.per} +${logis.mod}`] : [])],
        threshold: eff, rv
      }),
    lines: [
      ironLine ? `<div class="roll-threshold" style="font-size:0.85em;">${ironLine}</div>` : "",
      compLine,
      ...malagra.lines.map(l => `<div class="roll-threshold" style="font-size:0.85em;">${l}</div>`),
      omnimnesisLine ? `<div class="roll-threshold" style="font-size:0.85em;">${omnimnesisLine}</div>` : "",
      confluenceLine ? `<div class="roll-threshold" style="font-size:0.85em;">${confluenceLine}</div>` : "",
      coilsTech.note ? `<div class="roll-threshold" style="font-size:0.85em;">⚡ ${coilsTech.note}</div>` : "",
      noosphereLord ? `<div class="roll-threshold" style="font-size:0.85em;">☠️ Порченная Ноосфера (${esc(noosphereLord.name)}): цена активации ×2.</div>` : "",
      costLine ? `<div class="roll-threshold">${costLine}</div>` : "",
      processLine ? `<div class="roll-threshold" style="font-size:0.85em;">${processLine}</div>` : "",
      timedLine ? `<div class="roll-threshold" style="font-size:0.85em;">${timedLine}</div>` : "",
      ...(docMods?.lines ?? []).map(l => `<div class="roll-threshold" style="font-size:0.85em;">${esc(l)}</div>`),
      sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${sys.range}</b></div>` : ""
    ],
    outcome: fieldFail
      ? `<span class="roll-failure">Поле Дискорданта: Критический Провал — техночудо сорвано, импланты сбоят.</span>`
      : success
      ? `<span class="roll-success">Активировано — ${deg} ${_degWord(deg)}</span>`
      : `<span class="roll-failure">Сбой — ${deg} ${_degWord(deg)}</span>`,
    sections: [
      dmgSection, psalmSection, attackPropsSection, infoguardSection, imperativeSection, nooscanSection, logisSection,
      sys.effect ? `<div class="roll-threshold">${sys.effect}</div>` : "",
      `<details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${techDice}</details>`
    ]
  }, { rolls: allRolls, flags: { "warhammer-dbc": { [logis ? LOGIS_CARD_SKIP : LOGIS_KEEP_LOGARITHM]: true } } });
  // Automated Animations (если установлен и включён) — module/integrations/autoanimations.mjs.
  triggerAttackAnimation({ actor, item, hit: success });
  return { success, deg };
}

/**
 * Добавки атаки Техночуда (пачка Ж, rules/tech-attack-extras.mjs): строка
 * Уклонения по Успехам, второй профиль (ударная волна Сокрушения), молнии
 * Осквернения (Мёртвая Зона + разряд батарей), корона Электроманта.
 * Броски кладёт в allRolls; возвращает HTML секций карточки.
 */
async function techAttackExtrasSection(actor, item, spec, { deg, chars, xRating, allRolls }) {
  const out = [];
  const corB = actor.system.corruptionBonus ?? 0;
  const ib = Number(chars?.int?.bonus) || 0;
  const evade = evadeMinDegLine(spec, deg);
  if (evade && !spec.corona) out.push(`<div class="roll-threshold">🛡 ${evade}</div>`);
  const sec = spec.secondary;
  if (sec?.damage) try {
    const props2 = resolveWeaponPropsList(techPropRatings(sec.weaponProps ?? [], { actor, chars, x: xRating }));
    const wp2 = aggregateAuto(props2);
    const f2 = applyDamageDiceMods(resolveCharFormula(String(sec.damage), chars, corB), wp2);
    const r2 = await new Roll(f2).evaluate();
    allRolls.push(r2);
    const pen2 = (Number(sec.penetration) || 0) + techPenFormulaValue(sec.penetrationFormula, chars, corB);
    const dt2 = sec.damageType || "blast";
    out.push(`
          <div class="roll-damage-section">
            <div class="roll-damage-label">${esc(sec.label || "Второй профиль")} (${DAMAGE_TYPES[dt2] || dt2}, Проб. ${pen2}): <b>${r2.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${r2.total}" data-penetration="${pen2}"
              data-damage-type="${dt2}" data-damage-subtype="${sec.damageSubtype || ""}"
              data-hit-location="Торс"
              data-weapon-name="${esc(item.name)}: ${esc(sec.label || "второй профиль")}" data-attacker="${esc(actor.name)}" data-attacker-uuid="${actor.uuid}"
              data-felling="${wp2.fellingRating ?? 0}" data-primitive="${wp2.primitive ? 1 : 0}">
              Применить урон: ${r2.total} → Торс
            </button>
            ${sec.note ? `<div class="roll-defense-note">${esc(sec.note)}</div>` : ""}
          </div>${buildPropertyChatBlock(props2) || ""}${buildTargetEffectButtons(props2, { hit: true }) || ""}`);
  } catch (e) { console.error(e); ui.notifications.warn(`«${item.name}»: не удалось бросить второй профиль.`); }
  const bolts = techBoltCount(spec, deg);
  if (bolts > 0) {
    const b = spec.bolts;
    const lines = [];
    for (let i = 1; i <= bolts; i++) {
      let dur = "";
      if (b.haywireRounds) try {
        const r = await new Roll(String(b.haywireRounds)).evaluate();
        allRolls.push(r);
        dur = ` на <b>${Math.max(0, r.total)}</b> Раунд(ов)`;
      } catch (e) { console.error(e); }
      lines.push(`Молния ${i}: Мёртвая Зона${dur}`);
    }
    out.push(`
          <div class="roll-apply-dmg-section">
            <div class="roll-threshold">⚡ Молний: <b>${bolts}</b> (по одной за нечётный Успех; от каждой можно Избегать как от стрелкового попадания). Урона нет.</div>
            ${lines.map(l => `<div class="roll-threshold" style="font-size:0.85em;">${l}</div>`).join("")}
            ${b.haywirePower ? `<button class="wh-apply-haywire-btn" type="button" data-rating="0" data-power="${Number(b.haywirePower) || 0}" data-weapon-name="${esc(item.name)}">📡 Мёртвая Зона — по отмеченным целям</button>` : ""}
            ${b.batteryDrain ? `<button class="wh-tech-battery-drain-btn" type="button" data-actor-uuid="${actor.uuid}" data-item-name="${esc(item.name)}">🔋 Разряжена батарея цели: +1 ⚡ жрецу</button>
            <div class="roll-defense-note">Каждая батарея или источник питания цели — по разу на попадание, не больше 1 ⚡ с каждого.</div>` : ""}
          </div>`);
  }
  if (spec.corona) {
    const max = coronaTargetMax(spec, ib);
    const targets = [...new Set([...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean))].slice(0, max);
    const formula = resolveCharFormula(String(item.system.damage || "1d10"), chars, corB);
    const pen = techPowerPenetration(item.system, chars, corB);
    const line = await layElectroCorona(actor, item, { targets, deg, formula, pen, combat: combatOfCaster(actor) });
    out.push(`<div class="roll-threshold">${line}</div>`);
  }
  return out.join("");
}

// ── Генерация Когниции/Энергии от имплантов Кибернетики Механикум ──────────
/**
 * Двигатель Холодного Синтеза (core стр. 271): за полудействие 1⚡ за каждые 3⚙;
 * Poor.Q — 1 за 4; Good.Q — свободным действием 1 за 4 (или полудействием 1 за 3);
 * Best.Q — свободным действием 1 за 3 или полудействием 1 за 2.
 * @returns {{key:"free"|"half", ratio:number, label:string}[]}
 */
export function coldFusionModes(quality) {
  const half = ratio => ({ key: "half", ratio, label: `Полудействие: ${ratio}⚙ за 1⚡` });
  const free = ratio => ({ key: "free", ratio, label: `Свободное действие: ${ratio}⚙ за 1⚡` });
  if (quality === "poor") return [half(4)];
  if (quality === "good") return [free(4), half(3)];
  if (quality === "best") return [free(3), half(2)];
  return [half(3)];
}

export async function techGenResource(actor, item, { res, amount, fromCognition }) {
  if (!item) return;
  const QL   = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
  const q    = item.system.quality || "common";
  // Пулы читаются функцией: окно выбора режима ниже ждёт игрока, и за это время
  // ⚙/⚡ мог потратить другой расчёт — после await берутся свежие значения.
  const pools = () => {
    const cog = actor.system.cognition || { value: 0, max: 0 };
    const en  = actor.system.energy    || { value: 0, max: 0, maxTotal: 0 };
    return { cog, en, enMax: en.maxTotal ?? en.max ?? 0 };
  };
  let { cog, en, enMax } = pools();
  const src  = item.name.split("/")[0].trim();
  const upd  = {};
  let msg = "";

  if (fromCognition > 0) {
    // Конверсия ⚙→⚡ (Двигатель Холодного Синтеза). Цена и действие — по Качеству.
    const modes = coldFusionModes(q);
    let mode = modes[0];
    if (modes.length > 1) {
      const key = await foundry.applications.api.DialogV2.wait({
        window: { title: src }, classes: ["warhammer-dbc", "wh-holo"],
        content: `<p>Конверсия ⚙→⚡ (${QL[q]}): каким действием?</p>`,
        buttons: modes.map((m, i) => ({ action: m.key, label: m.label, default: i === 0 })),
        rejectClose: false
      }).catch(() => null);
      mode = modes.find(m => m.key === key);
      if (!mode) return;
      ({ cog, en, enMax } = pools());
    }
    const ratio  = mode.ratio; // ⚙ за 1⚡
    const gained = Math.floor((cog.value || 0) / ratio);
    const room   = Math.max(0, enMax - (en.value || 0));
    const gain   = Math.min(gained, room);
    if (gain <= 0) {
      ui.notifications.warn(room <= 0 ? "Катушка Потенции уже заполнена." : `Недостаточно Когниции (нужно ${ratio}⚙ на 1⚡).`);
      return;
    }
    const spend = gain * ratio;
    if (mode.key === "half" && isEncounterActive() && !(await spendActionPoints(actor, 1))) return;
    upd["system.cognition.value"] = Math.max(0, (cog.value || 0) - spend);
    upd["system.energy.value"]    = Math.min(enMax, (en.value || 0) + gain);
    msg = `${src}: −${spend} ⚙ → +${gain} ⚡ (${ratio}⚙/1⚡, ${QL[q]}, ${mode.key === "free" ? "свободное действие" : "полудействие"})`;
  } else if (res === "energy") {
    const room = Math.max(0, enMax - (en.value || 0));
    const gain = Math.min(amount, room);
    if (gain <= 0) { ui.notifications.warn("Катушка Потенции уже заполнена."); return; }
    upd["system.energy.value"] = (en.value || 0) + gain;
    msg = `${src}: +${gain} ⚡`;
  } else {
    const gain = Math.min(amount, Math.max(0, (cog.max || 0) - (cog.value || 0)));
    if (gain <= 0) { ui.notifications.warn("Когниция уже на максимуме."); return; }
    upd["system.cognition.value"] = (cog.value || 0) + gain;
    msg = `${src}: +${gain} ⚙`;
  }
  await actor.update(upd);
  const pretty = msg.replace(/⚙/g, techIcon("cognition")).replace(/⚡/g, techIcon("energy"));
  // Сводка по энергосистеме — уведомление, не карточка теста (ни броска, ни
  // Порога): на общий сборщик не переводится (wdbc-kuun).
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${techIcon("energy")} Энергосистема Механикум</div><div class="roll-threshold">${pretty}</div></div>`
  }, game.settings.get("core", "rollMode")));
}

/** Сводка энергосистемы в чат — уведомление, не карточка теста. */
async function energyNote(actor, text) {
  const pretty = text.replace(/⚡/g, techIcon("energy"));
  await ChatMessage.create(ChatMessage.applyRollMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">${techIcon("energy")} Катушка Потенции</div><div class="roll-threshold">${pretty}</div></div>`
  }, game.settings.get("core", "rollMode")));
}

/**
 * Катушка Потенции (книга): «Персонаж может тратить заряды, снимая Усталость
 * по цене 2к1, но не убирая потребность во сне (в т.ч. вне своего Хода)».
 * Смена Усталости — общим путём fatigueChangeFields (обморок/пробуждение).
 */
export async function coilRelieveFatigue(actor) {
  const en = actor.system.energy || { value: 0 };
  const res = coilFatigueRelief({ energy: en.value, fatigue: actor.system.fatigue?.value });
  if (!res.ok) {
    ui.notifications.warn(res.reason === "fatigue" ? "Усталости нет — снимать нечего."
      : `Мало зарядов: нужно ${COIL_FATIGUE_COST}⚡.`);
    return;
  }
  const fat = fatigueChangeFields(actor, res.fatigue);
  await actor.update({ "system.energy.value": res.energy, ...fat.fields });
  await announceFatigueChange(actor, fat);
  await energyNote(actor, `−${COIL_FATIGUE_COST} ⚡ → −1 Усталости (осталось ⚡ ${res.energy}, Усталость ${res.fatigue}). Потребность во сне не снимается.`);
}

/**
 * Электу-Индукторы (книга): «за полное действие заряжать Катушки Потенции от
 * электросети или от батарей тестом Tech-Use+0, восстанавливая 1 заряд за
 * каждый Успех до максимума». Модификатор по Качеству Индукторов — запись
 * Конструктора с областью coilCharge (Poor.Q — сам в Пороге, Good/Best —
 * галочкой в диалоге); мощность источника
 * и разряд батареи — решение ГМа.
 */
export async function coilCharge(actor, rollSkill, { apocrypha = false } = {}) {
  // Катушка Апокрифа (Талант Техномистика, пачка J): «заряжать саму Катушку Апокрифу
  // через Электу-Индукторы за полное действие как обычно, вместо основной».
  if (apocrypha && !hasApocryphaCoil(actor)) return;
  const def = SKILLS_DEF.techUse;
  const sk  = actor.system.skills?.techUse;
  const r = await rollSkill(apocrypha ? "⚡ Зарядка Катушки Апокрифа (Tech-Use)" : "⚡ Зарядка Катушки Потенции (Tech-Use)",
    sk?.total ?? -20, def?.char ?? "int", { skill: "techUse", coilCharge: true });
  if (!r) return;
  const en = (apocrypha ? actor.system.apocryphaEnergy : actor.system.energy) || { value: 0 };
  const max = apocrypha ? (en.max ?? 0) : (en.maxTotal ?? en.max ?? 0);
  const gain = electooChargeGain({ success: r.success, deg: r.deg, energy: en.value, max });
  if (gain <= 0) {
    if (r.success) ui.notifications.info(apocrypha ? "Катушка Апокрифа уже заполнена." : "Катушка Потенции уже заполнена.");
    return;
  }
  await actor.update({ [apocrypha ? "system.apocryphaEnergy.value" : "system.energy.value"]: (Number(en.value) || 0) + gain });
  await energyNote(actor, `Электу-Индукторы${apocrypha ? " → Катушка Апокрифа" : ""}: +${gain} ⚡ (${r.deg} ${_degWord(r.deg)}, максимум ${max}).`);
}

// ── Таланты Техномистика, перекладывающие ресурсы (пачка J, Sahara 3-2501) ───

/** Одна цель Foundry-таргета: { token, actor } либо null (нет цели / целей несколько). */
function singleTargetOf() {
  const targets = [...(game.user?.targets ?? [])];
  if (targets.length !== 1) return null;
  const token = targets[0];
  const tActor = token.actor ?? token.document?.actor ?? null;
  return tActor ? { token, actor: tActor } : null;
}

/** Диалог «сколько?» с одной кнопкой «go» и числом n (1…max). Возвращает число либо null. */
async function askAmount(actor, title, text, max) {
  const raw = await foundry.applications.api.DialogV2.wait({
    window: { title: `${title} — ${actor.name}` },
    content: `<p>${text}</p><label>Сколько (1–${max}): <input type="number" name="n" value="${max}" min="1" max="${max}" autofocus/></label>`,
    buttons: [
      { action: "go", label: "Передать", default: true, callback: (_ev, button) => button.form.querySelector('[name="n"]')?.value },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (raw === null || raw === undefined || raw === "cancel") return null;
  return Math.max(1, Math.min(max, parseInt(raw) || 1));
}

/**
 * Катушка Апокрифа: перенос ⚡ между основной Катушкой и Апокрифой «за полудействие
 * без всяких тестов». Направление и число выбирает игрок; ОД списываются только
 * когда есть что переносить. Заряды Апокрифы напрямую не тратятся: Усталость,
 * Техночудеса и Разгон берут только из основной Катушки.
 */
export async function apocryphaTransfer(actor) {
  if (!hasApocryphaCoil(actor)) return;
  const en = actor.system.energy || { value: 0, max: 0 };
  const ap = actor.system.apocryphaEnergy || { value: 0, max: 0 };
  const mainMax = en.maxTotal ?? en.max ?? 0;
  const cap = Math.max(1, Math.max(Number(en.value) || 0, Number(ap.value) || 0, Number(ap.max) || 0));
  const pick = await foundry.applications.api.DialogV2.wait({
    window: { title: `Перенос ⚡ — ${actor.name}` },
    content: `<p>Полудействие, без теста. Основная Катушка: <b>${en.value ?? 0}</b> / ${mainMax}; Апокрифа: <b>${ap.value ?? 0}</b> / ${ap.max ?? 0}.</p>
      <label>⚡: <input type="number" name="n" value="1" min="1" max="${cap}" autofocus/></label>`,
    buttons: [
      { action: "toApocrypha", label: "→ в Апокрифу", default: true,
        callback: (_ev, button) => ({ direction: "toApocrypha", n: button.form.querySelector('[name="n"]')?.value }) },
      { action: "fromApocrypha", label: "← в основную",
        callback: (_ev, button) => ({ direction: "fromApocrypha", n: button.form.querySelector('[name="n"]')?.value }) },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (!pick || typeof pick !== "object") return;
  const plan = planCoilTransfer({ direction: pick.direction, amount: parseInt(pick.n) || 1,
    main: { value: en.value, max: mainMax }, apoc: { value: ap.value, max: ap.max } });
  if (!plan.ok) {
    ui.notifications.warn(plan.reason === "source" ? "Перенос: в Катушке-источнике нет зарядов."
      : plan.reason === "full" ? "Перенос: в приёмной Катушке нет свободного места (она полна)."
      : "Перенос: укажите число ⚡ от 1.");
    return;
  }
  if (!await spendActionPoints(actor, 1)) { ui.notifications.warn("Перенос ⚡ — полудействие: не хватает ОД."); return; }
  await actor.update({ "system.energy.value": plan.main, "system.apocryphaEnergy.value": plan.apoc });
  const dirText = pick.direction === "toApocrypha" ? "основная → Апокрифа" : "Апокрифа → основная";
  await energyNote(actor, `Катушка Апокрифа, перенос (${dirText}): <b>${plan.moved}</b> ⚡. Основная ${plan.main} / ${mainMax}, Апокрифа ${plan.apoc} / ${ap.max ?? 0}.`);
}

/** Цель вне досягаемости / в Ноосфере? Возвращает текст отказа либо "". */
function transferBlock(actor, tgt, { radius = null, contact = false } = {}) {
  if (!tgt) return "Отметьте ровно одну цель (Foundry-таргет).";
  if (tgt.actor === actor || tgt.actor?.uuid === actor.uuid) return "Цель — не вы сами.";
  const mine = actor.getActiveTokens?.()[0] ?? null;
  if (mine) {
    if (contact && !inMeleeContact(mine, tgt.token)) return "Цель не в базовом контакте.";
    if (radius != null) {
      const d = tokenDistance(mine, tgt.token);
      if (d != null && d > radius) return `Цель вне радиуса ${radius} м (до неё ≈ ${Math.round(d)} м).`;
    }
  }
  return "";
}

/**
 * Облачная Когниция: «Если он подключен к Ноосфере, раз в Ход за свободное действие
 * пройти тест Tech-Use(I)+0, чтобы передать до 2 своей ⚙ любому согласному
 * подключенному к Ноосфере существу в радиусе I×2м. Цель не может восстановить
 * так более ½I.b (окр.▲) ⚙ в Раунд». Запись в цель — через ГМ-релей
 * (combat/gm-relay.mjs); «раз в Ход» следим только в бою (как Разгон).
 */
export async function cloudCognition(actor, rollSkill) {
  if (!hasCloudCognition(actor)) return;
  const warn = text => ui.notifications.warn(`Облачная Когниция: ${text}`);
  if (!actor.system.noosphereConnected) return warn("вы не подключены к Ноосфере (тумблер на вкладке ТЕХ).");
  if (isEncounterActive() && actor.getFlag?.("warhammer-dbc", CLOUD_COGNITION_TURN_FLAG)) return warn("уже использована в этом Ходу.");
  const tgt = singleTargetOf();
  const radius = Math.max(0, Number(actor.system.characteristics?.int?.total) || 0) * 2;
  const block = transferBlock(actor, tgt, { radius });
  if (block) return warn(block);
  if (!tgt.actor.system?.noosphereConnected) return warn(`${tgt.actor.name} не подключён к Ноосфере.`);
  const cap = cloudCognitionCap(tgt.actor);
  const inCombat = isEncounterActive();
  const receivedOf = () => inCombat ? receivedNow(tgt.actor.getFlag?.("warhammer-dbc", CLOUD_COGNITION_RECEIVED_FLAG), game.combat?.id) : 0;
  const planNow = amount => planCloudCognition({ amount, giverCognition: actor.system.cognition?.value,
    receiver: tgt.actor.system.cognition, received: receivedOf(), cap });
  const pre = planNow(CLOUD_COGNITION_MAX);
  if (!pre.ok) {
    return warn(pre.reason === "giver" ? "у вас нет Когниции для передачи."
      : pre.reason === "full" ? `у ${tgt.actor.name} Когниция уже полна.`
      : `${tgt.actor.name} уже получил(а) потолок ½I.b (${cap}) ⚙ в этом Раунде.`);
  }
  const n = await askAmount(actor, "Облачная Когниция",
    `Передать ⚙ → <b>${esc(tgt.actor.name)}</b> (Tech-Use+0; цель получит не больше ${pre.moved} ⚙).`, pre.moved);
  if (n == null) return;
  const def = SKILLS_DEF.techUse;
  const sk  = actor.system.skills?.techUse;
  const r = await rollSkill("☁ Облачная Когниция (Tech-Use)", sk?.total ?? -20, def?.char ?? "int",
    { skill: "techUse", noosphere: true });
  if (!r) return;
  // Попытка потрачена, даже если тест провален («раз в Ход» — на каждую попытку).
  if (inCombat) await actor.setFlag("warhammer-dbc", CLOUD_COGNITION_TURN_FLAG, true);
  if (!r.success) {
    await techNote(actor, "Облачная Когниция", `Tech-Use+0 провален (${r.deg} ${_degWord(r.deg)}) — ${techIcon("cognition")} ${esc(tgt.actor.name)} ничего не получил(а).`);
    return;
  }
  const plan = planNow(n);   // свежие числа: пока шёл тест, кто-то мог и поменять
  if (!plan.ok) return warn("передать уже нечего (цель заполнилась или потолок Раунда исчерпан).");
  if (!await writeToTarget(tgt.actor, { kind: "grantCognition", amount: plan.moved }, actor)) return;
  await actor.update({ "system.cognition.value": (Number(actor.system.cognition.value) || 0) - plan.moved });
  await techNote(actor, "Облачная Когниция",
    `${techIcon("cognition")} −<b>${plan.moved}</b> у ${esc(actor.name)}, +<b>${plan.moved}</b> у ${esc(tgt.actor.name)} (потолок Раунда цели ${cap}).`);
}

/**
 * Мотивное Причастие: «раз в Ход за свободное действие передать до 3 своей ⚡
 * любому согласному персонажу в базовом контакте» — подпитывая его Катушки
 * Потенции. Основная Катушка цели заполняется первой, излишек — в Апокрифу.
 */
export async function motiveEucharist(actor) {
  if (!hasMotiveEucharist(actor)) return;
  const warn = text => ui.notifications.warn(`Мотивное Причастие: ${text}`);
  if (isEncounterActive() && actor.getFlag?.("warhammer-dbc", MOTIVE_EUCHARIST_TURN_FLAG)) return warn("уже использовано в этом Ходу.");
  const tgt = singleTargetOf();
  const block = transferBlock(actor, tgt, { contact: true });
  if (block) return warn(block);
  const tEn = tgt.actor.system?.energy;
  const receiver = () => ({
    main: { value: tgt.actor.system.energy?.value, max: tgt.actor.system.energy?.maxTotal ?? tgt.actor.system.energy?.max },
    apoc: hasApocryphaCoil(tgt.actor) && (Number(tgt.actor.system.apocryphaEnergy?.max) || 0) > 0
      ? { value: tgt.actor.system.apocryphaEnergy.value, max: tgt.actor.system.apocryphaEnergy.max } : null
  });
  if (!tEn) return warn(`у ${tgt.actor.name} нет Катушки Потенции.`);
  const planNow = amount => planMotiveEucharist({ amount, giverEnergy: actor.system.energy?.value, receiver: receiver() });
  const pre = planNow(MOTIVE_EUCHARIST_MAX);
  if (!pre.ok) {
    return warn(pre.reason === "giver" ? "в вашей Катушке нет ⚡ для передачи."
      : `Катушки ${tgt.actor.name} полны — подпитывать нечего (или Катушка не установлена).`);
  }
  const n = await askAmount(actor, "Мотивное Причастие",
    `Передать ⚡ → <b>${esc(tgt.actor.name)}</b> (свободное действие; цель примет не больше ${pre.moved} ⚡).`, pre.moved);
  if (n == null) return;
  const plan = planNow(n);
  if (!plan.ok) return warn("передать уже нечего.");
  if (!await writeToTarget(tgt.actor, { kind: "grantEnergy", amount: plan.moved }, actor)) return;
  await actor.update({ "system.energy.value": (Number(actor.system.energy.value) || 0) - plan.moved });
  if (isEncounterActive()) await actor.setFlag("warhammer-dbc", MOTIVE_EUCHARIST_TURN_FLAG, true);
  await energyNote(actor, `Мотивное Причастие: −<b>${plan.moved}</b> ⚡ у ${esc(actor.name)}, +<b>${plan.moved}</b> ⚡ у ${esc(tgt.actor.name)}`
    + `${plan.toApoc ? ` (из них ${plan.toApoc} — в его Катушку Апокрифа)` : ""}.`);
}

/**
 * Ноосферное Сканирование (стр. 367, wdbc-1rno.2): «При Успехе засечь это
 * Техночудо, в т.ч. позволяя Избегать от него, если это Незримая атака.
 * Успешное Ноосферное Сканирование остаётся активным до начала следующего
 * Хода персонажа». Успех — persistent-флаг rules/unseen-attack.mjs,
 * читаемый ЛЮБОЙ Незримой атакой против этого актора до начала его
 * следующего Хода (снимается тем же тактом, что и другие временные
 * состояния — module/hooks.mjs::updateCombat), не только техночудесной:
 * система не различает источник детекта той же ценой, что уже принята для
 * реактивного теста (module/combat/unseen-attack.mjs — обе Психочутьё и
 * Технология предлагаются против ЛЮБОЙ Незримой атаки, не только
 * своего типа источника).
 */
export async function rollTechScan(actor, rollSkill) {
  const sk  = actor.system.skills?.techUse;
  // Книга (стр. 368): «Раз в Раунд… тест Tech-Use(P)+0», только подключённым к Ноосфере.
  const combat = isEncounterActive() ? game.combat : null;
  const blocked = nooscanBlockReason(actor, combat);
  if (blocked) return ui.notifications.warn(`Ноосферное Сканирование: ${blocked}`);
  // noosphere — «тесты работы с Ноосферой» (Ноосферное Подключение даёт по
  // Качеству −10/+5/+10 записью Конструктора с этой областью).
  const scan = () => rollSkill("📡 Ноосферное Сканирование (Tech-Use(P))", sk ? nooscanSkillTotal(actor) : -20, NOOSCAN_CHAR, { skill: "techUse", noosphere: true, nooscan: true });
  let r = await scan();
  if (combat && r) await actor.setFlag("warhammer-dbc", NOOSCAN_ROUND_FLAG, nooscanRoundKey(combat));

  // Проблеск Всеведенья (Sahara 3-2501): «потратить 1 ⚙, чтобы перебросить тест
  // Ноосферного Сканирования». Предлагаем после провала — по успеху переброс
  // нужен редко. Переброс — новое Сканирование (новое окно теста), результат
  // заменяет прежний.
  const cog = Number(actor.system.cognition?.value) || 0;
  if (r && !r.success && hasGlimpseOfOmniscience(actor) && cog >= COGNITION_REROLL_COST) {
    const again = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Проблеск Всеведенья — ${actor.name}` },
      content: `<p>Ноосферное Сканирование провалено. Потратить <b>${COGNITION_REROLL_COST} ⚙</b> (есть ${cog}) и перебросить?</p>`,
      yes: { label: `Перебросить (−${COGNITION_REROLL_COST} ⚙)` }, no: { label: "Нет" },
      rejectClose: false
    });
    if (again) {
      await actor.update({ "system.cognition.value": cog - COGNITION_REROLL_COST });
      r = await scan();
    }
  }

  // Кольцо-волна Сканирования (apps/sight-overlay.mjs, VFX — если стоит Sequencer).
  try { (await import("../../apps/sight-overlay.mjs")).playScanPulse(actor); } catch (e) { console.warn("warhammer-dbc | VFX Сканирования:", e); }
  if (r?.success) {
    await markUnseenDetectedUntilNextTurn(actor, r.deg, { nooscan: true });
    // Декомпиляция: «засекая неизвестное Техночудо, потратить 1 ⚙, чтобы распознать
    // его, как если бы знал сам». Какое чудо засечено — решает ГМ, поэтому спрашиваем
    // при каждом успешном Сканировании и пишем в чат, что расшифровано.
    const cogNow = Number(actor.system.cognition?.value) || 0;
    if (hasDecompile(actor) && cogNow >= DECOMPILE_COST) {
      const decompile = await foundry.applications.api.DialogV2.confirm({
        window: { title: `Декомпиляция — ${actor.name}` },
        content: `<p>Сканирование успешно. Если засечено <b>неизвестное</b> вам Техночудо — потратить <b>${DECOMPILE_COST} ⚙</b> (есть ${cogNow}), чтобы распознать его, как будто вы знаете его сами?</p>`,
        yes: { label: `Распознать (−${DECOMPILE_COST} ⚙)` }, no: { label: "Нет" },
        rejectClose: false
      });
      if (decompile) {
        await actor.update({ "system.cognition.value": cogNow - DECOMPILE_COST });
        await techNote(actor, "Декомпиляция",
          `${techIcon("cognition")} Когниция −<b>${DECOMPILE_COST}</b>: засечённое неизвестное Техночудо распознано, как если бы ${esc(actor.name)} знал(а) его сам(а) — МИ раскрывает его название и действие.`);
      }
    }
  }
  return r;
}

/**
 * Разгон (Sahara 3-2501): «Раз в Ход за свободное действие потратить 1 ⚡, чтобы
 * восстановить себе до I.b ⚙, но за каждую восстановленную ⚙ нанести себе 2
 * урона в I». Количество ⚙ выбирает игрок; урон ложится в Интеллект сразу
 * (combat/char-damage.mjs::applyCharDamage, не поглощается). «Раз в Ход» — метка
 * overclockThisTurn, которую гасит начало следующего Хода (rules/turn-flags.mjs).
 */
export async function overclock(actor) {
  if (!hasOverclock(actor)) return;
  // «Раз в Ход» следим только в бою: вне Encounter Хода нет, а метку некому погасить.
  if (isEncounterActive() && actor.getFlag?.("warhammer-dbc", OVERCLOCK_FLAG)) {
    return ui.notifications.warn("Разгон уже использован в этом Ходу.");
  }
  const max = overclockMax(actor);
  if (max <= 0) {
    const energy = Number(actor.system.energy?.value) || 0;
    return ui.notifications.warn(energy < OVERCLOCK_ENERGY_COST
      ? `Разгон: нужно ${OVERCLOCK_ENERGY_COST} ⚡, в Катушке ${energy}.`
      : "Разгон: Когниция уже на максимуме (или I.b = 0) — восстанавливать нечего.");
  }
  const raw = await foundry.applications.api.DialogV2.wait({
    window: { title: `Разгон — ${actor.name}` },
    content: `<p>−${OVERCLOCK_ENERGY_COST} ⚡. Сколько ⚙ восстановить (1–${max})? Каждая стоит ${OVERCLOCK_SELF_DAMAGE_PER_COG} урона в Интеллект.</p>
      <label>⚙: <input type="number" name="n" value="${max}" min="1" max="${max}" autofocus/></label>`,
    buttons: [
      { action: "go", label: "Разогнать", default: true, callback: (_ev, button) => button.form.querySelector('[name="n"]')?.value },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  if (raw === null || raw === undefined) return;
  const n = Math.max(1, Math.min(max, parseInt(raw) || 1));
  const cog = actor.system.cognition;
  const damage = n * OVERCLOCK_SELF_DAMAGE_PER_COG;
  await actor.update({
    "system.energy.value": Math.max(0, (Number(actor.system.energy.value) || 0) - OVERCLOCK_ENERGY_COST),
    "system.cognition.value": Math.min(Number(cog.max) || 0, (Number(cog.value) || 0) + n)
  });
  if (isEncounterActive()) await actor.setFlag("warhammer-dbc", OVERCLOCK_FLAG, true);
  const hit = await applyCharDamage(actor, "int", damage);
  await techNote(actor, "Разгон",
    `${techIcon("energy")} −${OVERCLOCK_ENERGY_COST}, ${techIcon("cognition")} +<b>${n}</b>; самоповреждение: <b>${hit.applied}</b> урона в Интеллект (${hit.before} → ${hit.after}).`);
}

/**
 * Начало Хода (кнопка «↻»): +½ I.b ⚙ — и сводка цены Процессов, которую книга
 * списывает сразу после восстановления («в начале каждого своего Хода, после
 * восстановления ⚙, персонаж тратит цену Процессов»). С Цифровым Откровением и
 * Ноосферной Набожностью сумма меньше (rules/technomystic-talents.mjs::
 * processCostTotal). Решение владельца 25.10.2026: система списывает сумму САМА,
 * один раз за Ход — в бою это держит метка processCostPaidThisTurn (гаснет с
 * началом следующего Хода, rules/turn-flags.mjs). Вне боя Хода нет, метки тоже:
 * каждое «↻» считается началом нового Хода. Не хватило ⚙ — списывается всё, что
 * есть, остаток назван в карточке: какие Процессы отключить, решает игрок (книга).
 */
export async function cognitionRest(actor, { auto = false } = {}) {
  const cog = actor.system.cognition || { value: 0, max: 0, regen: 0 };
  const pc = processCostTotal(actor);
  // Процессы в ⚡ (core-7 п.3): Корона Николы, Маглев и т.п. — все Компенсаторы.
  const enProcs = sustainedTechPowers(actor).filter(p => (Number(p.system?.sustainEnergy) || 0) > 0);
  // Начало Хода в бою (хук updateCombat) — только у тех, кому есть что
  // восстанавливать или платить: не техножрецы молча пропускаются.
  if (auto && !(Number(cog.max) > 0) && !(pc.base > 0) && !enProcs.length) return;
  // Порченная Ноосфера (Лорд Дискордант): во вражеской ауре суммарная цена Процессов +2 ⚙.
  const noosphereLord = pc.base > 0 ? corruptedNoosphereLord(actor) : null;
  if (noosphereLord) pc.total += CORRUPTED_NOOSPHERE_PROCESS;
  const inCombat = isEncounterActive();
  const alreadyPaid = inCombat && !!actor.getFlag?.("warhammer-dbc", PROCESS_PAID_FLAG);
  // Повторное «↻» в том же Ходу ничего не восстанавливает: начало Хода уже было (ревью 25.10.2026).
  const nv  = alreadyPaid ? (cog.value || 0) : Math.min(cog.max || 0, (cog.value || 0) + (cog.regen || 0));
  const settle = alreadyPaid ? { pay: 0, after: nv, shortfall: 0 } : settleProcessCost(nv, pc.total);
  // ⚡ Процессов: тест Компенсатора по каждому, нехватку — Усталостью (стр. 368:
  // «если не хватает ⚡, он может получать Усталость как обычно»).
  const enLines = [], enRolls = [];
  let enNeed = 0;
  if (!alreadyPaid) {
    for (const p of enProcs) {
      let cost = Number(p.system.sustainEnergy) || 0;
      if (compensatorOf(p).hasComp) {
        const comp = await rollCompensator(actor, p, cost);
        enRolls.push(...comp.rolls);
        enLines.push(`<div class="roll-threshold" style="font-size:0.85em;">«${esc(p.name)}»:</div>${comp.line}`);
        cost = comp.enCost;
      }
      enNeed += cost;
    }
  }
  const enPay = energyShortfall(actor.system.energy?.value, enNeed);
  const upd = { "system.cognition.value": settle.after };
  if (enNeed > 0) upd["system.energy.value"] = enPay.energyAfter;
  const fatigueRes = enPay.fatigue > 0
    ? fatigueChangeFields(actor, (Number(actor.system.fatigue?.value) || 0) + enPay.fatigue) : null;
  if (fatigueRes) Object.assign(upd, fatigueRes.fields);
  // Хор Непросвещённых: +1 ⚙ за каждые 2 цели — после оплаты Процессов.
  const choirN = alreadyPaid ? 0 : Number(actor.getFlag?.("warhammer-dbc", CHOIR_FLAG)) || 0;
  const choirGain = choirN ? Math.min(Math.floor(choirN / 2), Math.max(0, (Number(cog.max) || 0) - settle.after)) : 0;
  if (choirGain) upd["system.cognition.value"] = settle.after + choirGain;
  if (!auto || settle.after !== (cog.value || 0) || Object.keys(upd).length > 1 || choirGain) await actor.update(upd);
  if (choirN) {
    await actor.unsetFlag("warhammer-dbc", CHOIR_FLAG);
    await techNote(actor, "Хор Непросвещённых", `${techIcon("cognition")} +<b>${choirGain}</b> (целей ${choirN}).`);
  }
  if (fatigueRes) await announceFatigueChange(actor, fatigueRes);
  if (noosphereLord && !alreadyPaid) await corruptedNoosphereDrain(actor, noosphereLord, nv, settle.after);
  // Метка «↻ уже был в этом Ходу» — и без Процессов: иначе «↻» восстанавливал бы Когницию сколько угодно раз за Ход.
  if (!alreadyPaid && inCombat) await actor.setFlag("warhammer-dbc", PROCESS_PAID_FLAG, true);
  if (alreadyPaid && !(pc.base > 0 || pc.revelation || pc.piety)) {
    ui.notifications?.warn("«↻» уже был в этом Ходу: Когниция восстанавливается раз за Ход.");
  }
  if (pc.base > 0 || pc.revelation || pc.piety || enProcs.length) {
    const parts = [`Цена Процессов в этот Ход: ${techIcon("cognition")} <b>${pc.total}</b>`];
    if (pc.revelation) parts.push(`Цифровое Откровение −${pc.revelation}`);
    if (pc.piety) parts.push(`Ноосферная Набожность −${pc.piety}`);
    if (noosphereLord) parts.push(`Порченная Ноосфера (${esc(noosphereLord.name)}) +${CORRUPTED_NOOSPHERE_PROCESS}`);
    const tail = alreadyPaid
      ? `Цена в этом Ходу уже списана ранее — Когниция сейчас ${settle.after}.`
      : `Списано: ${techIcon("cognition")} <b>${settle.pay}</b> (было ${nv}, стало ${settle.after}).`
        + (settle.shortfall > 0 ? ` Не хватило <b>${settle.shortfall}</b> ⚙ — отключите лишние Процессы кнопками ниже.` : "");
    // Нехватка ⚙ или ⚡ — кнопки «Отключить Процесс» (обработчик — module/hooks.mjs).
    const offBtns = (!alreadyPaid && (settle.shortfall > 0 || enPay.fatigue > 0)) ? processOffButtons(actor, sustainedTechPowers(actor), settle.shortfall) : "";
    const enTail = (!alreadyPaid && enNeed > 0)
      ? ` ${techIcon("energy")} Процессы в Энергии: <b>${enNeed}</b>` + (enPay.fatigue ? ` — Катушка пуста, недостача <b>${enPay.fatigue}</b> взята Усталостью (или отключите Процессы).` : `, Катушка ${enPay.energyAfter}.`)
      : "";
    if (enRolls.length) {
      const dice = (await Promise.all(enRolls.map(r => r.render()))).join("");
      await ChatMessage.create(ChatMessage.applyRollMode({
        speaker: ChatMessage.getSpeaker({ actor }), rolls: enRolls,
        content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("chart", "#8fd0ff")}Начало Хода: Процессы</div><div class="roll-threshold">${parts.join(", ")}${pc.base !== pc.total ? ` (без Талантов ${pc.base})` : ""}. ${tail}${enTail}</div>${offBtns}${enLines.join("")}<details class="roll-dice-details"><summary>Показать кубы</summary>${dice}</details></div>`
      }, game.settings.get("core", "rollMode")));
    } else {
      await techNote(actor, "Начало Хода: Процессы",
        `${parts.join(", ")}${pc.base !== pc.total ? ` (без Талантов ${pc.base})` : ""}. ${tail}${enTail}`, offBtns);
    }
  }
}

export function activateTechListeners(html, actor, { rollSkill } = {}) {
  html.find(".tech-add-btn").click(async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новое Техночудо", type: "techPower" }, { parent: actor });
    item?.sheet?.render(true);
  });
  html.find(".tech-sustain-cb").change(async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    // Включение — по правилам Процесса (Уникальный, одна Доктрина); выключение — всегда.
    if (ev.currentTarget.checked) {
      const block = uniqueProcessBlock(actor, item);
      if (block) { ev.currentTarget.checked = false; ui.notifications.warn(`${block}.`); return; }
      for (const d of doctrinesToDrop(actor, item)) {
        await d.update({ "system.sustained": false }); await syncItemEffectsDisabled(d);
        ui.notifications.info(`Доктрина «${d.name}» выключена — активна только одна.`);
      }
    }
    await item.update({ "system.sustained": ev.currentTarget.checked }); await syncItemEffectsDisabled(item);
  });
  // Строка ЛД на вкладке ТЕХ: «🎯 Фокус» — та же Логис-фокусировка, что кнопка начала Хода (combat/logis-data.mjs).
  html.find(".tech-logis-focus-btn").click(async ev => {
    ev.preventDefault();
    const { logisFocus } = await import("../../combat/logis-data.mjs");
    await logisFocus(actor);
  });
  html.find(".tech-activate-btn").click(ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) activateTechMiracle(actor, item);
  });
  // Славословие: «⚙ Компилировать» вместо «Активировать», пока не скомпилировано; клик по «✓ скомпилировано» снимает метку.
  html.find(".tech-compile-btn").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await compileSlavoslovie(actor, item);
  });
  html.find(".tech-compiled-chip").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item?.system?.compiled) await item.update({ "system.compiled": false });
  });
  html.find(".cognition-input").change(ev => {
    actor.update({ "system.cognition.value": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".energy-input").change(ev => {
    actor.update({ "system.energy.value": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".energy-max-input").change(ev => {
    actor.update({ "system.energy.max": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".cognition-rest-btn").click(async ev => {
    ev.preventDefault();
    await cognitionRest(actor);
  });
  html.find(".cognition-overclock-btn").click(async ev => {
    ev.preventDefault();
    await overclock(actor);
  });
  html.find(".tech-scan-btn").click(() => {
    if (rollSkill) rollTechScan(actor, rollSkill);
  });
  // Маска «👁 Инфозрение» (apps/sight-overlay.mjs): кнопка горит, пока маска включена.
  html[0]?.querySelectorAll?.('.sight-toggle-btn[data-sight="info"]').forEach(b => b.classList?.toggle("active", isSightMaskOn("info")));
  html.find('.sight-toggle-btn[data-sight="info"]').click(ev => { ev.preventDefault(); toggleSightMask("info", actor); });
  // Импланты Механикум: Катушка Потенции снимает Усталость 2⚡ за 1,
  // Электу-Индукторы заряжают её тестом Tech-Use (rules/potentia-coil.mjs).
  html.find(".coil-fatigue-btn").click(ev => { ev.preventDefault(); coilRelieveFatigue(actor); });
  html.find(".coil-charge-btn").click(ev => { ev.preventDefault(); if (rollSkill) coilCharge(actor, rollSkill); });
  // Таланты Техномистика, перекладывающие ресурсы (пачка J): Катушка Апокрифа, Облачная Когниция, Мотивное Причастие.
  html.find(".coil-apoc-transfer-btn").click(ev => { ev.preventDefault(); apocryphaTransfer(actor); });
  html.find(".coil-apoc-charge-btn").click(ev => { ev.preventDefault(); if (rollSkill) coilCharge(actor, rollSkill, { apocrypha: true }); });
  html.find(".cognition-cloud-btn").click(ev => { ev.preventDefault(); if (rollSkill) cloudCognition(actor, rollSkill); });
  html.find(".coil-motive-btn").click(ev => { ev.preventDefault(); motiveEucharist(actor); });
  html.find(".tech-infoguard-roll-btn").click(ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) rollInfoguard(item);
  });
  // Делегирование (wdbc-uez7): цель эффекта — владелец предмета (сам actor
  // этой вкладки), исполнителя выбирает пикер.
  html.find(".tech-infoguard-delegate-btn").click(ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    showDelegateTestPicker(actor, {
      title: `Делегировать Инфограждение: ${item.name}`, kind: "infoguard",
      label: `Инфограждение: ${item.name}`, buttonLabel: "Наложить Инфограждение",
      extra: { itemId: item.id }
    });
  });
  // Кнопки генерации ⚙/⚡ от имплантов Кибернетики Механикум
  html.find(".tech-gen-btn").click(ev => {
    const d = ev.currentTarget.dataset;
    const item = actor.items.get(d.itemId);
    techGenResource(actor, item, {
      res: d.res, amount: parseInt(d.amount) || 0,
      fromCognition: parseInt(d.fromCog) || 0
    });
  });
  // Тумблеры энергосистем (Печь Плоти / Солнечный Конвертер)
  html.find(".tech-toggle-cb").change(async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const on = ev.currentTarget.checked;
    // Цена включения (Прогулочное Поле: 2⚙, Best.Q даром) — не хватило, тумблер не включается.
    const t = on ? implantMech(item.name)?.toggle : null;
    if (t?.cost && (item.system?.quality || "common") !== t.freeQuality
        && !await spendCapabilityCost(actor, { pool: "cognition", amount: t.cost }, item.name)) {
      ev.currentTarget.checked = false;
      return;
    }
    await item.setFlag("warhammer-dbc", "techActive", on);
  });
}
