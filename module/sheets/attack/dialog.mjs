// module/sheets/attack/dialog.mjs
// ══════════════════════════════════════════════════════════════════════════
//  ПОДКЛЮЧЕНИЕ ОКНА АТАКИ: кнопки, обработчики полей, пересчёт порога на
//  лету (wdbc-uh56).
//
//  Вынесено из showAttackDialog (1733 строки). Это единственное место, где
//  функцию вообще можно разрезать: замер ширины интерфейса по всей её длине
//  показал 90–106 значений в середине и узкие места только по краям. Здесь
//  шов ОДНОСТОРОННИЙ — последний оператор функции, после него ничего нет, и
//  значения идут только внутрь.
//
//  Цена честная: внутрь идёт много значений, и они приняты одним объектом.
//  Это и есть тот «явный объект состояния диалога», без которого разрезать
//  остальное нельзя, — заведён там, где направление одностороннее.
// ══════════════════════════════════════════════════════════════════════════

import { NO_ENERGY_WEAPON_CAP, isEnergyWeapon } from "../../rules/mechanicus-monk-traits.mjs";
import { swiftWeaponBlock, markSwiftWeapon } from "../../rules/swift-weapon.mjs";
import { hasRuleFlag } from "../../rules/flags.mjs";
import { planeAttackBlockReason } from "../../rules/incorporeal.mjs";
import { veilPierceAllows, VEIL_PIERCE_FLAG } from "../../rules/spatial-instability.mjs";
import { FAST_MOVE_FLAG } from "../../rules/hard-target.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { esc } from "../../helpers/utils.mjs";
import { cleaveFarWarning } from "../../combat/cleave.mjs";
import { _executeAttackRoll } from "../../combat/attack.mjs";
import { spendActionPoints, apCostForActionType, spendReaction, canSpendReaction } from "../../combat/action-economy.mjs";
import { movementApCost } from "../../combat/psychic-sprint.mjs";
import { fullFireOptionByValue, fullFireSecondThreshold, fullFireSecondBlockReason, secondRofBonus } from "../../rules/full-fire.mjs";
import { weaponTrainingPenalty } from "../../rules/weapon-training.mjs";
import { isVengeanceWeapon } from "../../rules/revenant.mjs";
import { isMechadendriteWeapon, dendriteAttackBlock, DENDRITE_FOCUS_FLAG, DENDRITE_REACTION_FLAG } from "../../rules/mechadendrites.mjs";
import { hasIronWhirlwind, ironWhirlwindCost, IRON_WHIRLWIND_HALVES_FLAG } from "../../rules/iron-whirlwind.mjs";
import { attackedThisTurn } from "../../rules/turn-flags.mjs";
import { isDendriteShield } from "../../rules/testudo.mjs";
import { BATPACK_ROF } from "../../rules/batpack-dump.mjs";
import { POWER_MODE_FLAG } from "../../rules/power-setting.mjs";
import { canTakeAttackAction, takeAttackAction } from "../../combat/attack-limit.mjs";
import { isGrappled } from "../../rules/predicates.mjs";
import { grappleAttackBlockReason, blessedWithPusAttackReroll } from "../../combat/grapple.mjs";
import { jockeyAttackBlockReason } from "../../combat/jockey.mjs";
import { delayBlocksAttack } from "../../combat/delay-action.mjs";
import { deathDanceNextCost, markDeathDanceUsed } from "../../combat/death-dance.mjs";
import { finalExecutionGate, finalExecutionProps, commitFinalExecution, finalExecutionAutoArm } from "../../combat/final-execution.mjs";
import { executionPayProblem, commitExecutionStep } from "../../combat/execution.mjs";
import { isExecutionWeapon } from "../../rules/execution.mjs";
import { markedPreyAdvantage } from "../../combat/marked-prey.mjs";
import { markRoundCapabilityUsed, isRoundCapabilityAvailable } from "../../apps/game-session.mjs";
import { runCardOnce, cardOnceUsed } from "../../combat/card-once.mjs";
import { canPayFuriousReaction, payFuriousReaction } from "../../combat/khorne-berserker.mjs";
import { AUTO_HIT_CAPABILITY, FULL_ATTACK_CAPABILITY, readAttackForm } from "./form.mjs";
import { hateAttackApplies } from "../../rules/patron-abilities.mjs";
import { hateAttackDegrees } from "../../rules/focused-wrath.mjs";
import { logisLogarithmSpend } from "../../rules/logis-phase2.mjs";
import { actorHasInfamyPoint, spendPatronAbility, INFAMY_ATTACK_TEST } from "../../apps/infamy-points.mjs";
import { dualWieldMods, dualWieldActionType, missingSpecs, targetSpreadExceeded,
         SPEC_LABELS, TARGET_SPREAD_LIMIT_M } from "../../rules/dual-wield.mjs";
import { allGunsBlazingMod, tyranthikosSecondAttackDice, DUAL_HAND_MAIN, DUAL_HAND_OFF } from "../../rules/dual-wield-talents.mjs";
import { measureTokens } from "../../combat/tactical-map.mjs";
import { createMaximalRangeSync } from "./maximal-range.mjs";
import { wideBurstSummary } from "../../rules/wide-burst.mjs";
import { attackIsMelee, profileHasOwnFire, weaponProfiles as atkProfilesOf } from "../../combat/weapon-profiles.mjs";
import { weaponThresholdPart } from "../../combat/attack-threshold.mjs";
import { getModEffects } from "../../combat/weapon-mods.mjs";
import { withEyeOfEnvy } from "../../rules/eye-of-envy.mjs";
import { AIM_FOCUS_EXTENDED_FLAG } from "../../rules/aim-focus.mjs";
import { commitRerollUse } from "../../combat/angel-hunters.mjs";
import { CHAIN_SHOT_FLAG, chainShotCooldownReason } from "../../rules/moritat-talents.mjs";
import { acidSpitBlockReason } from "../../rules/plague-marine.mjs";
import { consumeFreeShot, freeShotBlockReason, runAndGunLockedNow, chargeAttackGate, chargeAttackStarted } from "../../combat/free-shot.mjs";
import { freeShotLocksAim, freeShotCountsAsAttack } from "../../rules/run-and-gun.mjs";
import { applyCoveringFireMarks } from "../../combat/covering-fire.mjs";
import { suppressionActionType } from "../../rules/gunsmith-talents.mjs";
import { isSabre, sabreSecondAttackBlockFor, armSabreSecondAttack, consumeSabreSecondAttack,
         hasHussar, armHussarSecondAttack, NS as SABRE_NS, SABRE_PENDING_FLAG } from "../../combat/sabre-second-attack.mjs";
import { ACTIVE_SIGHT_FLAG } from "../../combat/weapon-mods.mjs";
import { bringItDownStacksFor } from "../../rules/leadership-talents.mjs";
import { stunForcedAim } from "../../rules/takedown.mjs";
import { reverseStrikeSecondProfileIdx, freeMeleeFlags, freeAttackLockProblem } from "../../rules/melee-talents.mjs";
import { phoenicianMainProfile } from "../../rules/terminator-talents.mjs";
import { haymakerBlocksSecondHand } from "../../rules/pugilist-talents.mjs";
import { baseIsCharge } from "../../rules/melee-base.mjs";
import { psalmSecondHandAim, canSpendCognition, spendCognition } from "../../rules/psalm-of-guidance.mjs";

/**
 * Два условия книги на парную атаку (стр. 62, wdbc-3jlm), которые до этого
 * игрок держал в голове: своя сторона Таланта под эту пару и разлёт целей не
 * дальше 10 м. Обе строки — ПРЕДУПРЕЖДЕНИЕ, а не запрет: книга оставляет ГМу
 * право разрешить исключение, поэтому окно говорит вслух, но кнопку не
 * запирает (тот же выбор, что у Талантов-Миньонов).
 *
 * Цели читаются заново на каждый пересчёт: игрок переназначает их прямо при
 * открытом окне, и подсказка обязана меняться вместе с ними.
 */
function dualWieldNoteHtml(actor, main, off) {
  if (!off) return "";
  const out = [];

  const missing = missingSpecs(actor, main, off);
  if (missing.length) {
    out.push(`${rollIcon("warn", "#ffb347")}Талант «Два Оружия» на эту пару нужен со стороной: `
      + `${missing.map(s => SPEC_LABELS[s]).join(" и ")} — у персонажа её нет.`);
  }

  const targets = [...(game.user?.targets ?? [])];
  const spreadM = targets.length >= 2
    ? (measureTokens(targets[0], targets[1])?.edgeM ?? null) : null;
  if (targetSpreadExceeded(actor, spreadM)) {
    out.push(`${rollIcon("warn", "#ffb347")}Цели пары разнесены на ${spreadM} м `
      + `при пределе ${TARGET_SPREAD_LIMIT_M} м (снимает Независимое Прицеливание).`);
  }

  return out.join("<br/>");
}

/**
 * Цена свободной атаки Таланта, открытой кнопкой карточки (hooks.mjs: Яростный Штурм, Разрубить, Рисовка,
 * Упорство, Рипост) — платится «Бросок!», а не кликом: закрытое окно не съедает ни Реакцию, ни «раз на
 * карточку/Раунд». `pay` = { label, cardId?, cardKey?, roundFlag?, reaction? } — только строки: едет в techniqueOpts.
 * talentPayProblem — проверка ДО списания ОД (второе окно с той же карточки не должно их съесть),
 * payTalentAttack — сама плата после всех отказов окна; отказ в ней — только гонка двух окон.
 */
function talentPayProblem(actor, pay) {
  if (!pay) return "";
  if (pay.roundFlag && !isRoundCapabilityAvailable(actor, pay.roundFlag)) return "уже использовано в этом Раунде.";
  if (pay.cardKey && !game.messages?.get(pay.cardId)) return "карточка исходной атаки не найдена.";
  if (pay.cardKey && cardOnceUsed(game.messages.get(pay.cardId), pay.cardKey)) return "с этой карточки уже использовано.";
  // Яростный Штурм: дополнительная Реакция Ему Не Важно годится только сюда (combat/khorne-berserker.mjs).
  if (pay.reaction && !(pay.furious ? canPayFuriousReaction(actor) : canSpendReaction(actor))) return "нет Реакции.";
  // Казнь (combat/execution.mjs): серия Раунда — исчерпана ли, не сменилась ли цель, не прошёл ли Раунд.
  if (pay.execution) return executionPayProblem(actor, pay.execution);
  return "";
}

/** @returns {Promise<boolean>} заплачено (или платить нечего) */
async function payTalentAttack(actor, pay) {
  if (!pay) return true;
  const refuse = text => { ui.notifications.warn(`⚠️ ${pay.label}: ${text}`); return false; };
  if (pay.roundFlag && !isRoundCapabilityAvailable(actor, pay.roundFlag)) return refuse("уже использовано в этом Раунде.");
  const spend = async () => {
    if (pay.reaction && !(await (pay.furious ? payFuriousReaction(actor) : spendReaction(actor)))) return refuse("нет Реакции.");
    if (pay.roundFlag) await markRoundCapabilityUsed(actor, pay.roundFlag);
    // Казнь: шаг серии пишется вместе с отметкой карточки — только по факту броска.
    if (pay.execution && !(await commitExecutionStep(actor, pay.execution))) return refuse("серия Казни уже не позволяет эту атаку.");
    return true;
  };
  if (!pay.cardKey) return spend();
  const message = game.messages?.get(pay.cardId);
  if (!message) return refuse("карточка исходной атаки не найдена.");
  return runCardOnce(message, pay.cardKey, spend, `⚠️ ${pay.label}: с этой карточки уже использовано.`);
}

/**
 * Помеха Благословенного Гноем поверх выбранного игроком Кубика (Sahara task-234f): Преимущество гасит её — тогда
 * переброса нет вовсе (false — цепочка `||` идёт дальше); своя Помеха/переброс «худший» — остаётся он.
 */
function pusAttackReroll(chosen, pus) {
  if (!pus) return chosen;
  if (chosen?.mode === "keepBest") return false;
  return chosen?.mode === "keepWorst" ? chosen : pus;
}

export function openAttackDialog(ctx) {
  const {
    actor,
    item,
    content,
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
    targetActor,
    rofModes,
    ammoConds,
    aimTargets,
    mountPair,
    oneVsHundred,
    fanningActive,
    autoHitAvailable,
    hateAttackAvailable,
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
    fullFireOpts = [],
    batpackOn = false,
    maximalRange = null,
    reopenWithProfile
  } = ctx;
  // Death Dance / Смертельный Танец (wdbc-shr, находка 2): кнопка в render()
  // ниже только ВООРУЖАЕТ намерение — реальное списание ОС и счётчика
  // использований откладывается до подтверждения атаки (кнопка "Бросок!"),
  // тем же приёмом, что и остальные ресурсы диалога (ОД, Реакция — см. их
  // spendActionPoints/spendReaction прямо в колбэке "roll"). Раньше и
  // actor.update, и markDeathDanceUsed срабатывали ПРЯМО ПО КЛИКУ на кнопку
  // Танца — закрыть диалог кнопкой "Отмена" (или Esc) после этого клика
  // означало реально потратить Очко Судьбы и сжечь использование впустую,
  // не бросив ни одной атаки.
  let deathDancePending = null; // { cost, agBonus } — выставлено кликом, читается в колбэке "roll"
  // Окончательная Казнь (Мастер Казней, combat/final-execution.mjs): тот же приём — кнопка вооружает, Очко Трофеев
  // списывается только при подтверждении атаки. { n, cost } — номер атаки серии и цена.
  // Продолжение Казни в оплаченной серии — взведено сразу (finalExecutionAutoArm, Sahara 2-3d54).
  let finalExecutionPending = finalExecutionAutoArm(actor, techniqueOpts);
  return foundry.applications.api.DialogV2.wait({
    window: { title: `Атака: ${item.name}` },
    classes: ["warhammer-dbc", "wh-holo", "wh-attack-dialog", "wh-atk-dialog"],
    position: { width: 420 },
    content,
    // Закрыть окно — это отмена, а не ошибка: вызывающий ждёт null, а не бросок.
    rejectClose: false,
    buttons: [
      {
        action: "roll", label: "Бросок!", icon: "fas fa-dice-d10", class: "roll", default: true,
        callback: async (event, button) => {
          const f = readAttackForm(button.form, ammoConds);
          // «Раз в Раунд» (Охотники на Ангелов): выбранный переброс потрачен.
          await commitRerollUse(actor, button.form.querySelector(".rule-reroll-opt:checked")?.dataset);

          if (f.autoFail) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">Автоматический провал${f.autoFailLabel ? ` (${esc(f.autoFailLabel)})` : ""}</span>
                </div></div>`
            });
            return false;
          }

          // Сломанное оружие (system.destroyed — Выпуск Батареи, Расплавление, Огрин, Песнь Перерождения)
          // не стреляет и не бьёт, пока его не починят (смена работы).
          if (item.system?.destroyed) {
            ui.notifications.warn(`⚠️ «${item.name}» сломано — нужна починка (смена работы).`);
            return false;
          }
          // Выпуск Батареи: галочка окна, гейт — возможность оружия на момент открытия окна.
          const batpackUsed = !!(batpackOn && f.batpackDump);
          const sel = resolveSelectionSafe(f);
          // Сторона брони техники (wdbc-kp1o) — считается тем же правилом,
          // что и построчный штраф в окне (attack-dialog.mjs::resolveVehicleSide),
          // чтобы бросок никогда не разошёлся с тем, что показал диалог.
          const vsel = resolveVehicleSide(f);

          if (sel.blocked) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">Защитная Стойка без щита — атака запрещена (стр. 15)</span>
                </div></div>`
            });
            return false;
          }

          // Захват (стр. 12, wdbc-x1nz.2.31): «только действия Борьбы или
          // не-Физические» — обычная Атака (эта, стандартная, не действия
          // Борьбы из combat/grapple.mjs) недоступна, пока актор в Захвате.
          // С wdbc-x1nz.2.75 — по роли: держащий бьёт третьих свободно, цель —
          // ножом/пистолетом; удерживаемый — только свободными руками.
          // Бестелесный (dbc-114): атаковать и быть атакованным можно только на одном плане.
          // Отвергни Пламя (Чумной Монах): руки не слушаются при оружии с E Dmg.
          if (hasRuleFlag(actor, NO_ENERGY_WEAPON_CAP) && isEnergyWeapon(item)) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Отвергни Пламя: руки не слушаются — оружие с E Dmg использовать нельзя.</span>
                </div></div>`
            });
            return false;
          }
          let planeWhy = planeAttackBlockReason(actor, targetActor);
          // Ненависть сквозь Завесу (Пространственная Нестабильность, субм. 8,
          // wdbc-1rno.8): пройденный тест W−20 пускает ОДНУ рукопашную атаку
          // бесплотного по этой материальной цели — флаг гасится здесь же.
          // Снимается рядом с takeAttackAction ниже: отказ по ОД/Реакциям/лимиту пропуск не тратит.
          let veilPierceUsed = false;
          if (planeWhy && veilPierceAllows(actor.getFlag?.("warhammer-dbc", VEIL_PIERCE_FLAG), targetActor?.uuid, isMelee)) {
            planeWhy = "";
            veilPierceUsed = true;
          }
          if (planeWhy) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Разные планы: ${esc(planeWhy)}.</span>
                </div></div>`
            });
            return false;
          }
          const jockeyWhy = jockeyAttackBlockReason(actor, targetActor);
          if (jockeyWhy) { ui.notifications.warn(`⚠️ Жокей: ${jockeyWhy} (стр. 62).`); return false; }
          const grappleWhy = isGrappled(actor)
            ? grappleAttackBlockReason(actor, item, targetActor, { isMelee, baseKey: sel.baseKey })
            : "";
          if (grappleWhy) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Борьба: ${esc(grappleWhy)} (стр. 12).</span>
                </div></div>`
            });
            return false;
          }

          // Задержка (стр. 12, wdbc-x1nz.2.42): «если он атаковал в свой
          // Ход, действие Задержки не может быть Атакой» — банкованное ОД
          // нельзя потратить на эту атаку.
          if (delayBlocksAttack(actor)) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Задержанное ОД нельзя потратить на Атаку — уже атаковал в свой Ход (стр. 12).</span>
                </div></div>`
            });
            return false;
          }

          // Лимит Атак за Ход (стр. 12, wdbc-x1nz.2.30): «Персонаж может
          // совершать только одну Атаку в свой Ход» — проверяется ДО списания
          // ОД, чтобы заблокированная попытка не тратила ресурс впустую.
          // Вторая атака Сабли (wdbc-f6j9y, combat/sabre-second-attack.mjs):
          // входит в ту же Верховую Атаку — ни ОД, ни Лимита Атак за Ход не
          // тратит. Условия перепроверяются на броске, а не только на кнопке:
          // пока окно было открыто, Ход мог смениться, а цель — остаться той же.
          const sabreSecond = !!techniqueOpts?.sabreSecondAttack;
          // Упорство (combat/tenacity.mjs): повтор атаки — свободное действие, ни ОД, ни Лимит Атак не тратит.
          // Рисовка (свободная атака «не считается атакой») — то же; Жнец — продолжение Натиска, Яростный Штурм —
          // «еще одна атака за свободное действие»: ни ОД, ни лимита; Разрубить — то же (rules/melee-talents.mjs::freeMeleeFlags).
          const freeMelee = freeMeleeFlags(techniqueOpts);
          // Мехадендриты в бою (rules/mechadendrites.mjs, Разобрать 2qtgp): атака одним дендритом за
          // Реакцию идёт сверх обычных — ни ОД, ни Лимита Атак; сосредоточение даёт Multiple Arms (X).
          const dendriteMode = (!sabreSecond && !techniqueOpts?.freeShot) ? (f.dendriteMode || "") : "";
          const dendriteBlock = (sabreSecond || techniqueOpts?.freeShot) ? ""
            : dendriteAttackBlock(actor, item, dendriteMode, attackedThisTurn(actor));
          if (dendriteBlock) { ui.notifications.warn(`⚠️ Мехадендриты: ${dendriteBlock}.`); return false; }
          if (isDendriteShield(item)) { ui.notifications.warn("⚠️ Тестудо: щитом на мехадендрите нельзя атаковать."); return false; }
          const dendriteReaction = dendriteMode === "reaction";
          // Псалом Железного Вихря (пачка Ж, rules/iron-whirlwind.mjs): ⚙ вместо Реакции —
          // 1 ⚙, Дендрит-Лезвие/Мехатендрил ½ ⚙ (окр.▲ по всем атакам Хода). Спрашиваем.
          let whirlwind = null;
          if (dendriteReaction && hasIronWhirlwind(actor)) {
            const plan = ironWhirlwindCost(item, Number(actor.getFlag?.("warhammer-dbc", IRON_WHIRLWIND_HALVES_FLAG)) || 0);
            const cogNow = Number(actor.system?.cognition?.value) || 0;
            if (cogNow >= plan.cost) {
              const pay = await foundry.applications.api.DialogV2.confirm({
                window: { title: "Псалом Железного Вихря" },
                content: `<p>Атака мехадендритом: заплатить <b>${plan.cost} ⚙</b> (есть ${cogNow}) вместо Реакции?</p>`,
                yes: { label: `${plan.cost} ⚙` }, no: { label: "Реакция" }, rejectClose: false
              });
              // Закрыл окно крестиком — отмена атаки, а не «за Реакцию» (ревью пачки Ж п.6).
              if (pay === null) return false;
              if (pay) whirlwind = plan;
            }
          }
          if (dendriteReaction && !whirlwind && !canSpendReaction(actor, { physical: true })) {
            ui.notifications.warn("⚠️ Не хватает Реакций (атака мехадендритом).");
            return false;
          }
          // Сосредоточение объявлено этой атакой: Multiple Arms (X) уже действует на проверку Лимита
          // (canTakeAttackAction ниже), а метка ставится только после списания ОД — отказ её не оставляет.
          const dendriteFocusNew = dendriteMode === "focus" && !actor.getFlag?.("warhammer-dbc", DENDRITE_FOCUS_FLAG);
          const uncountedAttack = freeMelee.uncounted || dendriteReaction;
          // Метка до списания: вторая атака Гусара (не Сабли) — карточка называет её «Гусар».
          const sabrePendingHussar = !!actor.getFlag?.(SABRE_NS, SABRE_PENDING_FLAG)?.hussar;
          if (sabreSecond) {
            const reason = sabreSecondAttackBlockFor(actor, item);
            if (reason) {
              ui.notifications.warn(`⚠️ ${sabrePendingHussar ? "Гусар" : "Сабля"}: ${reason}.`);
              return false;
            }
          }
          // Бесплатные выстрелы Талантов (combat/free-shot.mjs): Огонь с Вытягивания «не считается атакой»
          // и лимит Атак не проверяет; Стрельба от Бедра — обычная Атака Хода, лимит действует.
          const freeShot = techniqueOpts?.freeShot ?? "";
          if (freeShot) {
            const blocked = freeShotBlockReason(actor, freeShot, item);
            if (blocked) { ui.notifications.warn(`⚠️ ${blocked}.`); return false; }
          }
          // Стрельба на Бегу: оружие, которым стреляли на Натиске и не сложили, в рукопашной этот Ход молчит
          // (в т.ч. выстрел Штыковой Атаки) — combat/free-shot.mjs.
          const runAndGunLock = runAndGunLockedNow(actor, item, { isMelee });
          if (runAndGunLock) { ui.notifications.warn(`⚠️ ${runAndGunLock}.`); return false; }
          // Кислотный Плевок через закрытый шлемом рот — нельзя (rules/plague-marine.mjs, 595-r6).
          const acidBlock = acidSpitBlockReason(actor, item);
          if (acidBlock) { ui.notifications.warn(`⚠️ ${acidBlock}.`); return false; }
          // Цепной Выстрел: оружие цепочки остывает до конца следующего Раунда (rules/moritat-talents.mjs).
          const chainCool = chainShotCooldownReason(actor.getFlag?.("warhammer-dbc", CHAIN_SHOT_FLAG), item.id,
            { combatId: game.combat?.started ? game.combat.id : "", round: game.combat?.round ?? 0, chainShot: freeShot === "chainShot" });
          if (chainCool) { ui.notifications.warn(`⚠️ ${chainCool}.`); return false; }
          if (!sabreSecond && !uncountedAttack && freeShotCountsAsAttack(freeShot) && !canTakeAttackAction(actor, { dendriteFocus: dendriteMode === "focus" })) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor: actor }),
              content: `<div class="wh-roll-result">
                <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
                <div class="roll-outcome">
                  <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Лимит Атак за этот Ход исчерпан (стр. 12).</span>
                </div></div>`
            });
            return false;
          }

          // Атака Ненависти (Кхорн): Очко проверяется ДО списания ОД, чтобы
          // отказ не стоил действия; само списание — перед броском ниже.
          const hateUsed = !!(hateAttackAvailable && f.hateAttack && hateAttackApplies(f.char));
          if (hateUsed && !actorHasInfamyPoint(actor, { test: INFAMY_ATTACK_TEST })) {
            ui.notifications.warn("⚠️ Нет Очков Бесчестия для Атаки Ненависти.");
            return false;
          }

          // Вторая рука (wdbc-3jlm): предмет, отмеченный в окне галочкой
          // «Обе руки». Берётся ДО списания ОД — от него зависит, каким
          // действием считать пару.
          const dualOff = f.dualWield ? (actor.items.get(f.offHandId) ?? null) : null;
          // Тяжёлый Хук — отказ от атаки второй рукой: «Обе руки» с ним не выбираются и после него в этом Ходу закрыты.
          const haymakerBlock = haymakerBlocksSecondHand(actor, { toggles: f.talentToggles, dual: !!dualOff });
          if (haymakerBlock) {
            ui.notifications.warn(`⚠️ ${haymakerBlock}.`);
            return false;
          }
          // Полный Огонь (rules/full-fire.mjs): второй ствол пары; Реакция проверяется ДО списания ОД,
          // чтобы отказ не стоил действия. Не сочетается с «Обе руки».
          const fullFireOpt = f.fullFire ? fullFireOptionByValue(fullFireOpts, f.fullFireWith) : null;
          if (fullFireOpt && dualOff) {
            ui.notifications.warn("⚠️ Полный Огонь и «Обе руки» одновременно не выбираются — оставьте одно.");
            return false;
          }
          const ffSecondItem = !fullFireOpt ? null : (fullFireOpt.kind === "item" ? actor.items.get(fullFireOpt.itemId) : item);
          const ffSecondProfile = fullFireOpt?.kind === "profile" ? (atkProfilesOf(item)[fullFireOpt.profileIdx] ?? null) : null;
          const ffBlock = fullFireOpt ? (ffSecondItem ? fullFireSecondBlockReason(ffSecondItem, ffSecondProfile) : "второй ствол не найден") : "";
          if (ffBlock) {
            ui.notifications.warn(`⚠️ Полный Огонь: ${ffBlock}.`);
            return false;
          }
          if (fullFireOpt && !canSpendReaction(actor, { physical: true })) {
            ui.notifications.warn("⚠️ Полный Огонь: нет Реакции для второго выстрела.");
            return false;
          }
          // Окончательная Казнь: шлюз заново ДО любых списаний (ОД, Реакции, лимит Атак) — за время открытого окна
          // Раунд мог смениться (серия началась заново, цена 1) или Очко уйти. Номер атаки серии берём свежий,
          // чтобы Extreme/Proven совпали с записью серии.
          if (finalExecutionPending) {
            const feGate = finalExecutionGate(actor);
            if (!feGate.ok) {
              ui.notifications.warn(`⚠️ Окончательная Казнь: ${feGate.reason}`);
              return false;
            }
            finalExecutionPending = { n: feGate.n, cost: feGate.cost };
          }
          // Прицеливание при «Обе руки» (стр. 12, wdbc-x1nz.2.41): «только
          // ОДНА атака получает бонус» — thresholdOf(f) несёт его в основной
          // руке по построению (thresholdParts включает aimingBonus), вторая
          // рука иначе наследовала бы его бесплатно из той же суммы. Гасим
          // его там, куда игрок НЕ выбрал положить бонус.
          // Псалом Наставления (wdbc-1rno.32): «Обеим» — вторая рука (тоже Cognis) получает
          // то же Прицеливание за Когницию; гасить бонус ни у одной руки не нужно.
          const psalmBothCost = (dualOff && f.aimHand === "both" && !wp.noAim)
            ? psalmSecondHandAim(actor, item, dualOff, currentAiming) : null;
          if (dualOff && f.aimHand === "both" && !wp.noAim) {
            if (psalmBothCost == null) {
              ui.notifications.warn("⚠️ Прицеливание обеим рукам: Псалом Наставления действует, только если оба оружия — Cognis.");
              return false;
            }
            if (!canSpendCognition(actor, psalmBothCost)) {
              ui.notifications.warn(`⚠️ Прицеливание обеим рукам: не хватает Когниции (нужно ${psalmBothCost}).`);
              return false;
            }
          }
          const aimAdjust = (dualOff && currentAiming !== "none" && !wp.noAim && psalmBothCost == null) ? aimingBonus : 0;
          // Вторая рука бьёт Стандартной Атакой / одиночным выстрелом, то есть
          // Полудействием: приём, база и режим огня из окна относятся к
          // основному оружию и на неё не переносятся.
          const offActionType = () => "Полудействие";

          // Экономика действий (стр. 12, wdbc-niv7): рукопашная атака тратит
          // ОД по actionType выбранной Базы (MELEE_BASES) — Натиск/Полная
          // Атака и т.п. уже несут это поле. Стрелковые режимы (стр. 32,
          // раздел «Стрельба»): Одиночный Выстрел/Короткая/Длинная/Широкая
          // Очередь — все Полудействие; Стрельба на Подавление — Полное
          // действие (Караул в этом диалоге не выбирается).
          // Запрещённый Приём (Cheap Shot, стр. 166, wdbc-hmcx): вместо ОД
          // тратит Реакцию — sel.cheapShotActive уже вынудил Базу быть
          // "standard" (resolveSelection), здесь остаётся только сменить
          // ресурс списания на тот же spendReaction, что у Уклонения/Парирования.
          // Натиск как База в окне атаки (не HUD-кнопка): те же два хода Талантов Стрелка, что у declareCharge —
          // тест Подавления Прикрывающего Огня ДО списания ОД (провал — атаки нет) и, после списания, Стрельба на Бегу.
          let chargeGate = { ok: true, first: false };
          // Жнец: другая База ломает смысл «продолжения Натиска» — до списания чего бы то ни было.
          // Рисовка/Упорство: Базу и Приём бесплатной атаки поднять нельзя (rules/melee-talents.mjs::freeAttackLockProblem).
          const lockProblem = isMelee ? freeAttackLockProblem(techniqueOpts, { baseKey: sel.baseKey, maneuverKey: sel.maneuverKey }) : "";
          if (lockProblem) {
            ui.notifications.warn(`⚠️ ${lockProblem}.`);
            return false;
          }
          // Быстрая/Молниеносная — «только одним оружием в Ход» (core-12-m п.10).
          const swiftTech = sel.maneuverKey === "swift" || sel.maneuverKey === "lightning";
          const swiftBlock = swiftTech ? swiftWeaponBlock(actor, item.id) : "";
          if (swiftBlock) {
            ui.notifications.warn(`⚠️ ${swiftBlock}`);
            return false;
          }
          // Казнь: «еще одну атаку ПО НЕЙ» — цель та же, что у первой атаки серии.
          const execTarget = techniqueOpts?.payOnRoll?.execution?.targetUuid;
          if (isMelee && techniqueOpts?.executionFollow && execTarget && targetActor?.uuid !== execTarget) {
            ui.notifications.warn("⚠️ Казнь: дополнительная атака идёт по той же цели, что и первая — выцельте её.");
            return false;
          }
          // Казнь: пока окно было открыто, ГМ мог констатировать смерть цели — «не убил» больше не выполнено.
          if (isMelee && techniqueOpts?.executionFollow && targetActor?.getFlag?.("warhammer-dbc", "deceased")) {
            ui.notifications.warn("⚠️ Казнь: цель уже убита — дополнительная атака не проводится.");
            return false;
          }
          // Разрубить: новая цель дальше «рядом» с выведенной из строя — спросить до броска и до списаний.
          if (isMelee && techniqueOpts?.cleave && techniqueOpts?.cleaveOrigin) {
            const tgt = [...(game.user?.targets ?? [])][0];
            const far = tgt ? cleaveFarWarning(globalThis.fromUuidSync?.(techniqueOpts.cleaveOrigin) ?? null,
              tgt.document ?? tgt, globalThis.canvas?.scene?.grid) : "";
            const go = !far || await foundry.applications.api.DialogV2.confirm({
              window: { title: "Разрубить" }, content: `<p>${esc(far)}</p><p>Атаковать всё равно?</p>`, rejectClose: false
            });
            if (!go) return false;
          }
          // Запреты модов — до списания ОД и лимита атак (возврат QA 01.12): Вторичные Триггеры (только одиночными),
          // Ствол-рукоятка (только в Обратном Хвате), Откладывающий Банк (раскалено). Бросок (combat/attack.mjs)
          // проверяет то же самое ещё раз — на случай вызова мимо окна.
          if (!isMelee) {
            const modGate = await import("../../combat/attack-mod-gates.mjs");
            const gateMsg = modGate.rangedModGate(actor, item, { profile: sel.prof, rofMode: f.rofMode });
            if (gateMsg) { ui.notifications.warn(`⚠️ ${gateMsg}`); return false; }
          }
          // Свободная атака Таланта с кнопки карточки: всё ли ещё можно заплатить — до списания ОД.
          const payProblem = talentPayProblem(actor, techniqueOpts?.payOnRoll);
          if (payProblem) {
            ui.notifications.warn(`⚠️ ${techniqueOpts.payOnRoll.label}: ${payProblem}`);
            return false;
          }
          if (isMelee && baseIsCharge(sel.baseKey) && !sabreSecond && !freeShot && !freeMelee.skipChargeGate) {
            chargeGate = await chargeAttackGate(actor);
            if (!chargeGate.ok) {
              ui.notifications.warn(chargeGate.reason ? `⚠️ ${actor.name}: ${chargeGate.reason}` : `⚠️ ${actor.name}: тест Подавления (Прикрывающий Огонь) провален — Натиск не удался.`);
              return false;
            }
          }
          if (dendriteReaction && whirlwind) {
            const cogNow = Number(actor.system?.cognition?.value) || 0;
            if (cogNow < whirlwind.cost) { ui.notifications.warn("⚠️ Псалом Железного Вихря: не хватает ⚙."); return false; }
            const usedDendrites = actor.getFlag?.("warhammer-dbc", DENDRITE_REACTION_FLAG) ?? [];
            await actor.update({ "system.cognition.value": cogNow - whirlwind.cost,
              [`flags.warhammer-dbc.${IRON_WHIRLWIND_HALVES_FLAG}`]: whirlwind.halves,
              [`flags.warhammer-dbc.${DENDRITE_REACTION_FLAG}`]: [...usedDendrites, item.id] });
          } else if (dendriteReaction) {
            if (!await spendReaction(actor, { physical: true })) {
              ui.notifications.warn("⚠️ Не хватает Реакций (атака мехадендритом).");
              return false;
            }
            const usedDendrites = actor.getFlag?.("warhammer-dbc", DENDRITE_REACTION_FLAG) ?? [];
            await actor.setFlag("warhammer-dbc", DENDRITE_REACTION_FLAG, [...usedDendrites, item.id]);
          } else if (sabreSecond || freeShot || freeMelee.noAp) {
            // ничего не списывается — см. выше (Сабля) и combat/free-shot.mjs (бесплатные выстрелы)
          } else if (isMelee && sel.cheapShotActive) {
            // strange: Запрещённый Приём (хвост, Cheap Shot) — «странная» атака Странной Техники.
            if (!await spendReaction(actor, { strange: true })) {
              ui.notifications.warn("⚠️ Не хватает Реакций (Запрещённый Приём).");
              return false;
            }
          } else {
            // Защитная Стойка + щит (стр. 15, wdbc-x1nz.2.66.6): атака доп.
            // оружием — Полное действие вместо Полудействия. Меняет только
            // цену в ОД здесь, НЕ sel.bDef (тот всё ещё несёт свой честный
            // wsBonus/note — Натиск/Верховая уже Полное действие сами по себе,
            // трогать нечего, noCharge выше исключил единственный конфликт).
            const ownActionType = isMelee
              ? (sel.stDef?.forcesFullAction && sel.bDef.actionType === "Полудействие"
                  ? "Полное действие" : sel.bDef.actionType)
              // Иглошторм (rules/gunsmith-talents.mjs): подавление Флешетным/Игловым — Полудействие.
              : (f.rofMode === "suppression" ? suppressionActionType(actor, item) : "Полудействие");
            // Обе руки одним действием (wdbc-3jlm): пара ударов занимает
            // НАИБОЛЬШЕЕ действие из двух, а не два своих. Ровно в этом смысл
            // Таланта «Два Оружия», и ровно этого не было: после Натиска
            // второй удар упирался в «не хватает ОД», хотя по книге входил в
            // то же действие.
            const baseApCost = apCostForActionType(dualOff
              ? dualWieldActionType(ownActionType, offActionType(dualOff))
              : ownActionType);
            const apCost = (isMelee && baseIsCharge(sel.baseKey)) ? movementApCost(actor, baseApCost) : baseApCost;
            if (!await spendActionPoints(actor, apCost, { physical: true, attack: true })) {
              ui.notifications.warn("⚠️ Не хватает ОД.");
              return false;
            }
          }
          // Полный Огонь: ОД списан за основной выстрел, Реакция — за второй (решение владельца 24.10.2026).
          if (fullFireOpt && !(await spendReaction(actor, { physical: true }))) {
            ui.notifications.warn("⚠️ Не хватает Реакций (Полный Огонь).");
            return false;
          }
          // Псалом Наставления: Прицеливание второй руки — Когниция, когда ОД уже списаны.
          if (psalmBothCost != null) await spendCognition(actor, psalmBothCost);
          // Ресурс (ОД или Реакция Запрещённого Приёма) списан — атака состоялась,
          // засчитываем её в лимит Хода (стр. 12, wdbc-x1nz.2.30).
          if (!sabreSecond && !uncountedAttack && freeShotCountsAsAttack(freeShot)) await takeAttackAction(actor);
          // Быстрая/Молниеносная этим оружием — метка ставится, только когда атака состоялась (ревью core-12).
          if (swiftTech) await markSwiftWeapon(actor, item.id);
          if (dendriteFocusNew) await actor.setFlag("warhammer-dbc", DENDRITE_FOCUS_FLAG, true);
          if (veilPierceUsed) await actor.unsetFlag("warhammer-dbc", VEIL_PIERCE_FLAG);
          if (freeShot) await consumeFreeShot(actor, freeShot, item);
          await chargeAttackStarted(actor, chargeGate.first);
          // Прикрывающий Огонь: очередь сделана — метки Подавления на ВСЕХ бывших противников (combat/covering-fire.mjs).
          if (freeShot === "coveringFire") await applyCoveringFireMarks(actor, f.rofMode);
          // Сабля: вторая атака расходуется, первая (Верховая с отказом от +20)
          // взводит её до конца Хода — ДО броска, чтобы карточка уже нашла метку.
          if (sabreSecond) await consumeSabreSecondAttack(actor);
          else if (isMelee && f.sabreSecondAttack && sel.baseKey === "mounted" && isSabre(item.system))
            await armSabreSecondAttack(actor, item);
          // Гусар (Талант Всадника): первая Верховая Атака любым рукопашным оружием взводит
          // вторую (+20 сохраняется), пока ничего не взведено — combat/sabre-second-attack.mjs.
          const hussarArmed = !sabreSecond && isMelee && sel.baseKey === "mounted" && hasHussar(actor)
            && !actor.getFlag?.(SABRE_NS, SABRE_PENDING_FLAG);
          if (hussarArmed) await armHussarSecondAttack(actor);

          // Death Dance / Смертельный Танец (wdbc-shr, находка 2): списание
          // ОС и отметка использования — только теперь, при подтверждённой
          // атаке, не по клику кнопки в форме (см. deathDancePending выше и
          // ddBtn в render() ниже). Проверяем Очки Судьбы ещё раз: между
          // вооружением кнопки и подтверждением актор мог их потратить
          // иначе (тот же принцип, что у ОД/Реакции чуть выше).
          if (deathDancePending) {
            if (deathDancePending.cost > 0) {
              const fateNow = actor.system.fate?.value ?? 0;
              if (fateNow < deathDancePending.cost) {
                ui.notifications.warn("⚠️ Не хватает Очков Судьбы для Смертельного Танца.");
                return false;
              }
              await actor.update({ "system.fate.value": fateNow - deathDancePending.cost });
            }
            await markDeathDanceUsed(actor);
          }

          // Окончательная Казнь: Очко Трофеев и шаг серии — только теперь, при подтверждённой атаке. Очко могли
          // потратить иначе между вооружением и подтверждением — commit проверяет заново и отказывает.
          if (finalExecutionPending && !await commitFinalExecution(actor)) {
            ui.notifications.warn("⚠️ Не хватает Очка Трофеев для Окончательной Казни.");
            return false;
          }
          // Свободная атака Таланта: отметка карточки/Раунда и Реакция — по факту броска, после отказов окна выше.
          if (!(await payTalentAttack(actor, techniqueOpts?.payOnRoll))) return false;

          // Прицеливание (wdbc-1rno.5): обычно сбрасывается любой Атакой —
          // Aim Focus/Фокус на Прицеле (rules/aim-focus.mjs), если активно
          // продление ("pending"/"armed") И атака дальнобойная («все его
          // стрелковые атаки» — рукопашную книга не продлевает), не тратит
          // его на этой атаке вовсе — переживает до конца следующего Хода
          // (снимается action-economy.mjs::applyAimFocusTurnEnd) или до
          // следующего объявления Прицеливания (aiming-action.mjs::declareAim
          // перезаписывает флаг заново).
          const aimFocusKeepsAiming = !isMelee && !!actor.getFlag?.("warhammer-dbc", AIM_FOCUS_EXTENDED_FLAG);

          // Стойка/База — персистентны на акторе (как радио на вкладке БОЙ),
          // Хват/Профиль — во флагах предмета (как раньше в HUD): выбор в этом
          // диалоге должен остаться в силе и после закрытия окна, а не сбрасываться.
          // Продление ВОССТАНАВЛИВАЕТ прицел, а не «не трогает»: ОД за саму
          // атаку списаны выше (spendActionPoints), а тот на любой ненулевой
          // расход зовёт _maybeClearAiming — к этой строке system.aiming уже
          // "none". Пустой патч оставлял бы Талант без эффекта со второго
          // выстрела: первая атака берёт бонус из захваченного currentAiming,
          // а дальше брать неоткуда (приёмка стопки #482-#504). Гасить
          // очистку внутри spendActionPoints нельзя — Движение/Уклонение/
          // Парирование прицел по-прежнему съедают (rules/aim-focus.mjs).
          const actorUpdates = aimFocusKeepsAiming
            ? { "system.aiming": currentAiming }
            : { "system.aiming": "none" };
          // Tracking Aim/Прицел на Упреждение (wdbc-1rno.5, rules/tracking-aim.mjs):
          // «его следующий выстрел» — тратится ПЕРВЫМ ЖЕ дальнобойным выстрелом
          // независимо от Aim Focus (тот продлевает сам бонус Прицеливания на
          // несколько атак, это — отдельный один раз использованный тест).
          if (!isMelee && actor.getFlag?.("warhammer-dbc", "trackingAimActive")) {
            actorUpdates["flags.warhammer-dbc.-=trackingAimActive"] = null;
          }
          if (isMelee && sel.stanceKey !== stance) actorUpdates["system.meleeStance"] = sel.stanceKey;
          if (isMelee && !fullAttackForced && !sabreSecond && sel.baseKey !== meleeBaseKey) actorUpdates["system.meleeBase"] = sel.baseKey;
          // Трудная Цель (wdbc-1rno.30): Натиск и Верховая Атака этого Хода —
          // метка до начала следующего своего Хода (rules/hard-target.mjs).
          if (isMelee && (baseIsCharge(sel.baseKey) || sel.baseKey === "mounted")) {
            actorUpdates[`flags.warhammer-dbc.${FAST_MOVE_FLAG}`] = true;
          }
          await actor.update(actorUpdates);
          if (sel.gKey !== gripKey) await item.setFlag?.("warhammer-dbc", "hudGrip", sel.gKey);
          if (sel.pIdx !== profIdx) await item.setFlag?.("warhammer-dbc", "hudProfile", sel.pIdx);
          // Локус Сокрушения тратится реальным броском — отменённая или
          // закрытая атака способность не расходует (см. meleeBaseKey выше).
          if (fullAttackForced) await markRoundCapabilityUsed(actor, FULL_ATTACK_CAPABILITY);

          // Локус Неизбежности — тем же приёмом: тратится реальным броском,
          // не открытием окна. Штраф −10 ставится сразу же (до начала
          // следующего Хода актора, снимает action-economy.mjs).
          const autoHitUsed = autoHitAvailable && f.autoHit;
          if (autoHitUsed) {
            await markRoundCapabilityUsed(actor, AUTO_HIT_CAPABILITY);
            await actor.setFlag("warhammer-dbc", "inevitabilityPenalty", true);
          }

          // Атака Ненависти тратится реальным броском, как и Локус выше.
          if (hateUsed && !(await spendPatronAbility(actor, "khorneHatred", { test: INFAMY_ATTACK_TEST }))) return false;
          // Усиление за Очки Бесчестия (core-10 п.3): списывается реальным броском; +10 каждое уже в Пороге.
          if (f.infamyBoost) {
            const { spendInfamyBoost } = await import("../../combat/infamy-boost.mjs");
            const paid = await spendInfamyBoost(actor, f.infamyBoost, { test: INFAMY_ATTACK_TEST });
            if (!paid) return false;
            // Та же строка, что у теста Навыка (actor-sheet.mjs): за столом видно, чем усилен бросок (Sahara task-9e62).
            await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result"><div class="roll-threshold">⚜ Усиление: ${f.infamyBoost} Очк. Бесчестия — +${paid.bonus} к атаке «${esc(item.name)}» (осталось ${paid.poolValue}).</div></div>` });
          }

          // Bring It Down!/Валите Это! (rules/leadership-talents.mjs): Отряд
          // атакующего мог срезать бонус Общей Команды на бонусные кубы урона
          // именно по ЭТОЙ цели — считается раз на оба хвата одной атаки.
          const bringItDownDice = bringItDownStacksFor(actor, targetActor, game.actors ?? []);

          // Приём выбран в этом же окне — свежий techniqueOpts под конкретный
          // выбор (targetDodgeMod/targetParryMod/chatNote и т.п. зависят от него).
          const finalTechniqueOpts = isMelee ? {
            ...techniqueOpts,
            technique:      sel.maneuverKey,
            techniqueLabel: sel.mDef.label,
            techniqueNote:  sel.mDef.note,
            chatNote:       sel.mDef.chatNote,
            targetDodgeMod: sel.targetDodgeMod,
            targetParryMod: sel.targetParryMod,
            extraBonus:     sel.mDef.wsBonus,
            stanceLabel:    sel.stDef.label
          } : techniqueOpts;

          // Беспомощная цель: рукопашная — всегда, стрелковая — только если
          // отмечена галочка «в упор / в рукопашной» (см. specificMods выше).
          const helplessAutoHit = helplessAutoMelee || f.autoSuccess;

          // Eye of Envy/Око Зависти (wdbc-1rno): оборачивает бросок снаружи,
          // не трогая _executeAttackRoll — выдаёт временное Очко Бесчестия ДО
          // броска, если базовая Характеристика цели для f.char выше моей, и
          // снимает его ПОСЛЕ, если персонаж не потратил (см. rules/eye-of-
          // envy.mjs). Без Дара/без совпадения — no-op, поведение то же, что
          // раньше.
          // Итог основной руки нужен второй (Тирантикос: «попадает из обоих»).
          // Опции броска держим в переменной: Обратный Удар (Талант «Рукопашных») бросает вторую атаку с теми же.
          let mainRollOpts;
          // Общий номер пары рук: по нему карточка второй руки находит ПОСЛЕДНЮЮ карточку первой, если ту
          // перебросили после (Тирантикос, rules/dual-wield-talents.mjs::firstHandHitNow). Опции едут на
          // карточку-перебросок сами (hooks.mjs копирует atk.opts).
          const dualPairId = dualOff ? foundry.utils.randomID() : undefined;
          // Логарифм Определённости (Логис): атака по цели с вложенными ЛД — автоуспех с 3 Успехами за ЛД.
          const logisSpend = targetActor ? logisLogarithmSpend(actor, targetActor.uuid) : 0;
          const mainResult = await withEyeOfEnvy(actor, targetActor, f.char, () => _executeAttackRoll(
            actor, item, f.char, thresholdOf(f) - (f.aimHand === "off" ? aimAdjust : 0),
            batpackUsed ? "full" : (f.rofMode || rofModes[0]?.value),
            // Удар с Колена (combat/pugilist-strikes.mjs): место задаёт Талант — торс или голова, не выбор окна.
            aimTargets.find(t => t.value === (techniqueOpts?.kneeStrike ? (techniqueOpts.kneeStrike.head ? "head" : "torso") : f.aimVal)),
            (mainRollOpts = {
              forceHit: helplessAutoHit, doubleDamage: helplessAutoHit,
              // Атака Ненависти — 1 Успех; с Сфокусированным Гневом по Ненавистной цели в рукопашной —
              // Inf.b Успехов (мин. 1, rules/focused-wrath.mjs).
              fixedSuccessDeg: logisSpend ? 3 * logisSpend
                : hateUsed ? hateAttackDegrees(actor, { isMelee, targetActor }) : ((autoHitUsed || techniqueOpts?.kneeStrike) ? 1 : undefined),
              ...(logisSpend ? { logisLogarithm: logisSpend } : {}),
              bringItDownDice,
              ...(dualPairId ? { dualPairId, dualHand: DUAL_HAND_MAIN } : {}),
              // Прицеливание (wdbc-1rno.5): actor.system.aiming уже сброшен в
              // "none" выше (actorUpdates), значение для Меткого/bonusDamageDice
              // нужно явным параметром, захваченным ДО сброса.
              aiming: currentAiming,
              // Обход щита цели (стр. 240): "dome" | "penetrating" (Выпад) | "" — +20 к Избеганию и пропуск щита читает Код.
              shieldBypass: (f.shieldBypass === "penetrating" && sel.maneuverKey !== "thrust") ? "" : (f.shieldBypass || ""),
              // Быстрая/Молниеносная — теперь Приём (стр. 14), а не отдельная
              // галочка: множитель попаданий включается выбором пилюли.
              isSwift: sel.maneuverKey === "swift", isLightning: sel.maneuverKey === "lightning",
              isDual: !!dualOff || sel.maneuverKey === "reverseStrike",
              isAllOut: f.allOut,
              // База рукопашной («Натиск» и т.п.): rofMode у рукопашной всегда
              // "melee", по нему Brutal Charge не отличить (wdbc-ревью стопки 3).
              baseKey: sel.baseKey ?? null,
              // Переброс от правила (Локус Буйства) или общий Кубик —
              // бросок катает несколько кубов и оставляет один — см.
              // combat/attack.mjs. crit — расширение диапазона Критического
              // Успеха/Провала тем же правилом (kind:"critRangeMod"); сам
              // натуральный диапазон 1-5/96-100 применяется уже в attack.mjs.
              // Переброс, НАВЯЗАННЫЙ атакующему целью (Уравнитель, Дар
              // Нургла — who:"opponent"), старше и выбора игрока, и общего
              // Кубика: он не предлагается, а применяется. Тот же приоритет
              // «внешнее навязывание важнее своего», что у защиты —
              // combat/defense.mjs::_performDodge, forcedReroll.
              reroll: (resolvedAttack.rerolls || []).find(r => r.who === "opponent" || r.who === "forced")
                      // Благословенный Гноем у цели: Захват по нему — с Помехой; выбранное Преимущество её гасит.
                      || pusAttackReroll(f.reroll, blessedWithPusAttackReroll(actor, targetActor, { isMelee, technique: sel.maneuverKey }))
                      || (oneVsHundred ? { mode: "keepBest", rolls: 2 } : undefined)
                      // Отмеченная Добыча (combat/marked-prey.mjs): Преимущество на атаки Казни по отмеченной цели.
                      || (isMelee ? markedPreyAdvantage(actor, targetActor, item, sel.gKey) : undefined),
              crit: resolvedAttack.crit,
              forcedDefenceReroll,
              techniqueOpts: finalTechniqueOpts,
              dmgBonus: f.dmgBonus, changeSoulless: f.changeSoulless, brotherhoodArm: f.brotherhoodArm,
              meleeShot: f.meleeShot,
              hiddenAttack: f.hiddenAttack,
              targetSurprised: f.targetSurprised,
              shortRange: f.shortRange || f.pointBlank, pointBlank: f.pointBlank, rangeBand: f.rangeBand, maximal: f.maximal, twinVolley: f.twinVolley, plasmaBlast: f.plasmaBlast, bandIdx: f.bandIdx,
              // forceMelee идёт в бросок вместе с профилем: окно считает вид
              // теста из ОБОИХ (attack-dialog.mjs: attackIsMelee(sys,
              // {forceMelee, profile})), и если сюда отдать только профиль,
              // бросок посчитает вид из половины тех же данных и разойдётся с
              // окном (wdbc-bs0q).
              forceMelee, profile: sel.prof, profileIdx: sel.pIdx,
              // Первая карточка пары тоже должна признаться, что она половина
              // одной атаки (wdbc-3jlm): без этой строки за столом ровно тот
              // спор, ради которого просили «одну карточку» — два сообщения
              // подряд читаются как две атаки и два потраченных ОД.
              attackNote: dualOff
                ? [sel.note, `Обе руки: основная рука, пара с «${dualOff.name}» — одно действие на две атаки`]
                    .filter(Boolean).join(" · ")
                : fullFireOpt
                  ? [sel.note, `Полный Огонь: основной ствол, пара — «${fullFireOpt.label}»; ОД за этот выстрел, Реакция за второй, оба −10`]
                      .filter(Boolean).join(" · ")
                  : sel.note,
              weaponOff: f.weaponOff, gripKey: sel.gKey,
              gripProps: sel.gDef ? sel.gDef.addProps : [],
              gripDmgFlat: sel.gDef ? sel.gDef.dmgFlat : 0,
              gripDiceDrop: sel.gDef ? (sel.gDef.diceDrop || 0) : 0,
              gripDiceDropLone: sel.gDef?.diceDropLone ?? 4,
              suppressionRof: f.suppressionRof || "",
              // Пила (стр. 14, wdbc-x1nz.2.66.2) — тот же слот, что у Обратного
              // Хвата: sbHalf сюда приходит true либо от Хвата, либо от Приёма.
              gripSbHalf: !!((sel.gDef && sel.gDef.sbHalf) || (sel.mDef && sel.mDef.sbHalf)),
              // Обратный Хват + Выпад Полной Атакой (стр. 39, module/sheets/
              // attack/selection.mjs): S.b не режется, но получает ещё
              // +½S.b (окр.▲) сверху — сам бонус считает attack.mjs, ему
              // нужен sbEff с учётом Могучего/Длани Кхорна.
              reverseThrustBonus: !!(sel.gDef && sel.gDef.reverseThrustBonus),
              // Fanning / Быстрый Курок (wdbc-fy33): RoF 2..BS.b по выбору
              // заменяет фиксированный sys.rof_full только в режиме "full".
              // Выпуск Батареи (rules/batpack-dump.mjs): длинная очередь RoF 10 вместо своей скорострельности.
              rofCapOverride: batpackUsed ? BATPACK_ROF : ((fanningActive && f.rofMode === "full") ? f.fanningRof : 0),
              batpackDump: batpackUsed,
              // Широкая Очередь (стр. 35, wdbc-x1nz.2.53) — галочка диалога;
              // применимость к текущему rofMode/RoF проверяет сам attack.mjs.
              wideBurst: f.wideBurst,
              // Двойной Выстрел (rules/gunner-talents.mjs) — галочка диалога; применимость
              // (Талант, Очередь, без прицела) проверяет сам attack.mjs.
              doubleTap: f.doubleTap,
              onThisMark: f.onThisMark,
              talentToggles: f.talentToggles,
              // Бесплатный выстрел Таланта (combat/free-shot.mjs): attack.mjs запирает Избирательную атаку.
              freeShot: techniqueOpts?.freeShot ?? "",
              // Тесное помещение (стр. 36, wdbc-x1nz.2.63) — галочка диалога,
              // видна только у Взрывного; применимость по damageType/Concussive
              // разбирает сам attack.mjs.
              confinedSpace: f.confinedSpace,
              // Молот/Топор по цели у стены (core.json, «Типы Рукопашного
              // Оружия») — галочка диалога, «лежащую» цель attack.mjs
              // определяет сам по статусу Повержен.
              targetAgainstWall: f.targetAgainstWall,
              braceCharge: f.braceCharge,
              // Сабля, Верховая Атака (core.json, «Типы Рукопашного Оружия») —
              // галочка диалога отменяет +20 Базы (уже в threshold), сюда
              // едет только чтобы attack.mjs мог напомнить про вторую атаку
              // в карточке (само распределение — за столом).
              sabreSecondAttack: f.sabreSecondAttack,
              sabreSecondAttackIsSecond: sabreSecond,
              // Гусар: первая атака, взведшая вторую, — карточка рисует кнопку (attack.mjs).
              hussarSecondAttack: hussarArmed || (sabreSecond && !!sabrePendingHussar),
              legacyCleavingRoll: f.legacyCleavingRoll,
              // Условные эффекты боеприпаса, отмеченные игроком (стр. 203).
              ammoCondProps:  f.ammoSel.flatMap(c => c.wp || []),
              ammoCondDmg:    f.ammoSel.reduce((n, c) => n + (c.dmg || 0), 0),
              ammoCondLabels: f.ammoSel.map(c => c.label),
              // Свойства оружия от правила (wdbc-w8z4) — уже отобраны по `when`
              // выше (resolvedAttack), attack.mjs только доливает их в _entries.
              ruleProps: finalExecutionPending
                ? [...(resolvedAttack.weaponProps || []), ...finalExecutionProps(finalExecutionPending.n)]
                : resolvedAttack.weaponProps,
              // Окончательная Казнь: убийство такой атакой дарит Страх (2) на 1 Раунд (метка едет на кнопку урона).
              finalExecution: !!finalExecutionPending,
              aimingLabel: (currentAiming !== "none" && !wp.noAim && f.aimHand !== "off" && !f.onThisMark)
                ? (currentAiming === "half" ? `Полу-прицеливание (+${aimingBonus})` : `Полное прицеливание (+${aimingBonus})`)
                : "",
              // Кого выцелили в паре: урон применяют к листу, а на сцене у пары
              // обычно один токен — без этой строки попадание во всадника ушло
              // бы скакуну просто потому, что кликнули по видимому токену.
              mountNote: mountPair && f.mountPick && f.aimVal
                ? (f.mountPick === "rider"
                    ? `Верхом: попадание во ВСАДНИКА — ${mountPair.rider.name}`
                    : `Верхом: попадание в скакуна — ${mountPair.mount.name}`)
                : (mountPair
                    ? `Верхом: не-Избирательная атака — попадание в скакуна (${mountPair.mount.name}), дубль на броске — во всадника (${mountPair.rider.name})`
                    : ""),
              // Сторона брони техники (wdbc-kp1o): "" у не-техники (damage.mjs
              // подставит "side" сам), иначе Лоб/Борт/Корма из окна — Избира-
              // тельная атака в Корму (−20) уже свела её к "rear" выше.
              vehicleSide: vsel.side
            })
          ));

          // Обратный Удар (Талант «Рукопашных», MELEE_MANEUVERS.reverseStrike): «сразу же делает еще одну атаку с теми же
          // модификаторами, используя профиль посоха» — ОТДЕЛЬНЫЙ бросок и своя карточка (Избегание и Парирование на каждую),
          // ОД уже списаны первой; Concussive(0) вторая получает в combat/attack.mjs (opts.reverseStrikeSecond).
          if (isMelee && sel.maneuverKey === "reverseStrike") {
            // -1 — Посох без профилей: вторая атака базовым профилем оружия (решение владельца 26.10.2026).
            // Фениксиец (Чемпион Терминатор, rules/terminator-talents.mjs): древковым — вторая атака основным профилем.
            const phoenician = phoenicianMainProfile(actor, item);
            const staffIdx = phoenician ? -1 : reverseStrikeSecondProfileIdx(item, atkProfilesOf(item));
            if (staffIdx != null) {
              await withEyeOfEnvy(actor, targetActor, f.char, () => _executeAttackRoll(
                actor, item, f.char, thresholdOf(f) - (f.aimHand === "off" ? aimAdjust : 0),
                batpackUsed ? "full" : (f.rofMode || rofModes[0]?.value),
                aimTargets.find(t => t.value === f.aimVal),
                {
                  ...mainRollOpts,
                  fixedSuccessDeg: undefined, logisLogarithm: undefined,   // автопопадание (Локус/Ненависть/Логарифм) куплено за одну атаку, не за обе
                  profile: staffIdx >= 0 ? atkProfilesOf(item)[staffIdx] : null, profileIdx: staffIdx,
                  reverseStrikeSecond: true,
                  dualPairId: undefined, dualHand: undefined,   // вторая атака посохом — не рука пары Тирантикоса
                  attackNote: phoenician
                    ? "Обратный Удар (Фениксиец): вторая атака основным профилем оружия — те же модификаторы, отдельный бросок; ОД уже списаны первой карточкой (Concussive 0)"
                    : `Обратный Удар: вторая атака профилем посоха — те же модификаторы, отдельный бросок; ОД уже списаны первой карточкой (Concussive 0)`,
                  aimingLabel: ""
                }
              ));
            } else {
              ui.notifications.warn("⚠️ Обратный Удар: у оружия нет профиля посоха — вторая атака не проведена.");
            }
          }

          // Вторая рука — тем же действием, отдельным броском (wdbc-3jlm).
          // Своих ОД не тратит: они уже списаны наибольшим действием выше.
          // Модификаторы окна к ней НЕ переносятся: режим огня, приём и хват
          // относятся к оружию основной руки. Прицеливание тоже не должно —
          // но thresholdOf(f) несёт его по построению (thresholdParts общий
          // на обе руки), поэтому гасим aimAdjust явно (wdbc-x1nz.2.41),
          // иначе бонус доставался бы обеим атакам сразу. Своё получает
          // только парный штраф и штраф неосновной руки.
          if (dualOff) {
            const dw = dualWieldMods(actor, item, dualOff);
            const offMelee = attackIsMelee(dualOff.system, {});
            // Режим огня второй руки (wdbc-pb60, «Огонь из Всех Орудий»): свой
            // контрол в окне («Режим огня (2-я рука)»), по умолчанию Одиночный
            // — раньше здесь стояло жёсткое "single" всегда, и условие Таланта
            // «обе руки бьют очередью» не могло выполниться в принципе.
            const offRofMode = offMelee ? "melee" : (f.offRofMode || "single");
            // Порог второй руки (wdbc-rhr): её собственная характеристика,
            // Бонус оружия, Свойства, Модификации, Качество и Тренировка — до
            // этого сюда уходил порог ПЕРВОГО оружия целиком, и меч в левой
            // руке катился по навыку стрельбы с бонусами пистолета. Обстановка
            // (укрытие, стойка цели, приём, прицеливание) считается на атаку
            // целиком и остаётся общей, поэтому меняется только оружейная
            // часть — разницей, а не пересчётом всего порога.
            const offChar = offMelee ? "ws" : "bs";
            const offPart = weaponThresholdPart(actor, dualOff, offChar)
                          - weaponThresholdPart(actor, item, f.char);
            // Бонус режима огня (task-f67c): thresholdOf(f) несёт бонус режима ОСНОВНОГО оружия (f.rofBonus, Выпуск
            // Батареи — тоже его). Второй руке нужен её собственный: режим из окна + «Попадание» её модификаций.
            // Порог пересчитывается целиком с подменой f.rofBonus, а не вычитанием, чтобы Закалка (ополовинивание
            // штрафа) считала сумму честно. Рукопашная вторая рука — режим "melee", бонус 0.
            const offRofBonus = secondRofBonus(offRofMode, getModEffects(actor, dualOff));
            const offBase = thresholdOf({ ...f, rofBonus: offRofBonus, batpackDump: false });
            // Модификатор теста Подавления цели — считается ДО броска: обе
            // атаки пары нужны для условия, а второй карточке они обе уже
            // известны (f.rofMode — первая рука, offRofMode — вторая).
            const agbMod = allGunsBlazingMod(actor, f.rofMode, offRofMode);
            // Тирантикос (Sahara 10-2d10-2): +2d10 первому попаданию второй
            // руки, если обе тяжёлые, цель Размера 2+ и первая рука попала;
            // «попала и вторая» досчитывает сам бросок (combat/attack.mjs).
            // «Стреляет из обоих»: удар тяжёлым оружием как дубиной (профиль
            // «Ударить оружием») выстрелом не считается.
            const tyranthikosDice = tyranthikosSecondAttackDice(
              actor, item, dualOff, targetActor, !!mainResult?.hit && !isMelee && !offMelee);
            // Всё, что книга требует, кроме попадания первой руки: по этому «праву» карточка второй руки
            // пересчитывает кубы, если первую перебросят (combat/attack.mjs, кнопка «Пересчитать»).
            const tyranthikosEligible = tyranthikosSecondAttackDice(
              actor, item, dualOff, targetActor, !isMelee && !offMelee);
            // Eye of Envy (wdbc-1rno) — вторая рука та же цель, своя
            // Характеристика (offChar), свой независимый бросок.
            await withEyeOfEnvy(actor, targetActor, offChar, () => _executeAttackRoll(
              actor, dualOff, offMelee ? "ws" : "bs",
              offBase + dw.offHand + offPart - (f.aimHand === "off" ? 0 : aimAdjust),
              offRofMode,
              undefined,
              {
                isDual: true,   // Упорство: вторая рука пары — не «одиночная» атака
                attackNote: `Обе руки: вторая рука, пара с «${item.name}» —`
                  + ` ОД уже списаны первой карточкой (${dw.pair} за пару`
                  + (dw.offHand ? `, ${dw.offHand} за неосновную руку` : ", неосновная рука без штрафа")
                  + (dw.reductions.length ? `; убавили: ${dw.reductions.map(r => r.label).join(", ")}` : "")
                  + ")",
                allGunsBlazingMod: agbMod,
                tyranthikosDice,
                tyranthikosEligible,
                dualPairId, dualHand: DUAL_HAND_OFF,
                bringItDownDice,
                // Прицеливание положено на вторую руку (wdbc-x1nz.2.41) — метка едет сюда, не основной.
                aimingLabel: (currentAiming !== "none" && !wp.noAim && (f.aimHand === "off" || psalmBothCost != null))
                  ? (currentAiming === "half" ? `Полу-прицеливание (+${aimingBonus})` : `Полное прицеливание (+${aimingBonus})`)
                  : ""
              }
            ));
          }
          // Полный Огонь: второй ствол — отдельным броском, Реакция уже потрачена выше. Порог — порог окна
          // (он несёт −10) с заменой режима огня, оружейной части и Прицеливания на свои: Прицеливание
          // получает только основной выстрел (стр. 12, «несколько атак одним действием», wdbc-x1nz.2.41).
          if (fullFireOpt) {
            const secondItem = ffSecondItem;
            const secondProfile = ffSecondProfile;
            if (secondItem) {
              const trainOf = s => weaponTrainingPenalty({ actor, weaponType: s?.weaponType, weaponClass: s?.weaponClass,
                isGrenade: s?.weaponType === "grenade", weaponName: item.name,
                mechadendrite: isMechadendriteWeapon(item), pactWeapon: isVengeanceWeapon(item) }).total;
              // Тот же предмет, другой ствол: от оружия отличается только Тренировка по типу ствола.
              const weaponDelta = secondProfile
                ? trainOf({ ...item.system, weaponType: secondProfile.weaponType || item.system.weaponType }) - trainOf(item.system)
                : weaponThresholdPart(actor, secondItem, "bs") - weaponThresholdPart(actor, item, f.char);
              // Избирательная атака (с ней штраф Верхом, Precise Настройки Линз, «Избирательно в Корму») и Выпуск
              // Батареи — только основного ствола: второй стреляет без места попадания, его порог — по форме без них.
              const secondForm = { ...f, aimVal: "", aimPenalty: 0, mountPenalty: 0, vehicleRearCalled: false, batpackDump: false };
              const aimPart = Number(thresholdParts(secondForm).parts.find(p => p.label === "Прицеливание")?.value) || 0;
              const secondRof = f.fullFireRof || "single";
              const secondThreshold = fullFireSecondThreshold({
                mainThreshold: thresholdOf(secondForm), mainRofBonus: f.rofBonus, secondRof, weaponDelta, aimAdjust: aimPart
              });
              await withEyeOfEnvy(actor, targetActor, "bs", () => _executeAttackRoll(
                actor, secondItem, "bs", secondThreshold, secondRof, undefined,
                {
                  ...(secondProfile ? { profile: secondProfile, profileIdx: fullFireOpt.profileIdx } : {}),
                  attackNote: `Полный Огонь: второй ствол — «${fullFireOpt.label}», пара с «${item.name}»; `
                    + `Реакция потрачена, ОД уже списаны первым выстрелом, −10 к обоим`,
                  bringItDownDice
                }
              ));
            }
          }
          return true;
        }
      },
      // `false`, а не `null`: `null` DialogV2 подменяет на сам action («cancel»)
      // — см. комментарий у pickFromList (sheets/item-sheet.mjs).
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    render: (event, dialog) => {
      const form      = dialog.element.querySelector("form");
      const display   = form.querySelector("#atk-total-display");
      const breakdown = form.querySelector("#atk-threshold-breakdown");
      const hint      = form.querySelector(".av-adv-hint");

      // DialogV2 закрывает окно после любого колбэка, даже вернувшего false, — отказ свободной атаки
      // (закреплённая База/Приём) ловим на клике, до отправки формы: окно остаётся открытым.
      form.querySelector("button[data-action='roll']")?.addEventListener("click", ev => {
        if (!isMelee) return;
        const picked = resolveSelectionSafe(readAttackForm(form, ammoConds));
        const problem = freeAttackLockProblem(techniqueOpts, { baseKey: picked.baseKey, maneuverKey: picked.maneuverKey });
        if (!problem) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        ui.notifications.warn(`⚠️ ${problem}.`);
      }, true);

      const badgesEl        = form.querySelector("#atk-badges");
      const noteEl          = form.querySelector("#atk-gripnote");
      const dualNoteEl      = form.querySelector("#atk-dual-note");
      const offHandEl       = form.querySelector("#atk-off-hand");
      const offRofEl        = form.querySelector("#atk-off-rof");
      const offRofRowEl     = form.querySelector("#atk-off-rof-row");
      const stanceNoteEl    = form.querySelector("#atk-stance-note");
      const baseNoteEl      = form.querySelector("#atk-base-note");
      const maneuverNoteEl  = form.querySelector("#atk-maneuver-note");
      const basePillsEl     = form.querySelector("#atk-base-pills");
      const stancePillsEl   = form.querySelector("#atk-stance-pills");
      const gripPillsEl     = form.querySelector("#atk-grip-pills");
      const maneuverPillsEl = form.querySelector("#atk-maneuver-pills");
      const aimEl            = form.querySelector("#atk-aim");
      let lastStanceKey = dyn0.stanceKey;
      let lastBaseKey   = dyn0.baseKey;
      let lastProfIdx   = dyn0.pIdx;
      let lastGKey      = dyn0.gKey;
      let lastManeuverGKey = dyn0.gKey;   // Хват, от которого посчитаны пилюли Приёма (Обратный Удар требует Хват на обе руки)

      // Максимальный режим: +10 Rng сдвигает полосы дальности (maximal-range.mjs) — до чтения формы,
      // чтобы порог сразу считался по новой автоотметке.
      const syncMaximalRange = createMaximalRangeSync(form, maximalRange);

      const wideBurstEl   = form.querySelector("#atk-wide-burst");
      const wideBurstNote = form.querySelector("#atk-wide-burst-note");
      const refreshWideBurst = () => {
        if (!wideBurstEl || !wideBurstNote) return;
        const on = wideBurstEl.checked;
        wideBurstEl.closest("label")?.classList.toggle("atk-wide-burst-on", on);
        wideBurstNote.hidden = !on;
        if (!on) return;
        const s = wideBurstSummary({
          mode: form.querySelector('input[name="atk-rof"]:checked')?.value,
          rofSemi: wideBurstEl.dataset.rofSemi,
          rofFull: wideBurstEl.dataset.rofFull,
          cageFiring: !!form.querySelector('.atk-talent-toggle[data-key="cageFiring"]')?.checked,
        });
        wideBurstNote.textContent = s.text;
        wideBurstNote.classList.toggle("atk-wide-burst-idle", !s.applies);
      };

      const updateTotal = () => {
        refreshWideBurst();
        syncMaximalRange(form.querySelector("#atk-maximal")?.checked);
        const f = readAttackForm(form, ammoConds);
        // Стойка/База/Приём/Хват/Профиль меняются прямо в форме — заголовок и
        // сводки эффектов должны обновляться вместе с порогом, иначе бейджи и
        // заметки показывают устаревший выбор до следующего открытия окна.
        const sel = resolveSelectionSafe(f);
        if (badgesEl)       badgesEl.innerHTML       = badgesHtml(sel);
        if (noteEl)         noteEl.innerHTML         = sel.note;
        // Условия парной атаки — только когда галочка «Обе руки» реально
        // стоит: без неё второго оружия нет и предупреждать не о чем.
        if (dualNoteEl) dualNoteEl.innerHTML = f.dualWield
          ? dualWieldNoteHtml(actor, item, actor.items.get(f.offHandId)) : "";
        if (stanceNoteEl)   stanceNoteEl.innerHTML   = sel.stDef.note;
        if (baseNoteEl)     baseNoteEl.innerHTML     = sel.bDef.note;
        if (maneuverNoteEl) maneuverNoteEl.innerHTML = sel.mDef.note;
        // Приём Оглушить (стр. 14, wdbc-x1nz.2.66.3) форсирует «Голову»,
        // Широкий Взмах (стр. 14, wdbc-x1nz.2.66.1) — «— Без прицела —»; тут
        // же, если игрок переключил Приём ПОСЛЕ открытия окна — тот же select,
        // что и при первом рендере (attack-dialog.mjs::aimLocked/forcedAimValue),
        // просто без перестройки списка опций (обе цели уже есть в нём).
        const forcedAim = sel.maneuverKey === "stun" ? stunForcedAim(actor)
          : (sel.maneuverKey === "sweep" || f.onThisMark) ? ""
          : freeShotLocksAim(techniqueOpts?.freeShot) ? ""   // Бедро / Вытягивание / Бег: не Избирательный
          : null;
        if (aimEl) {
          aimEl.disabled = forcedAim !== null;
          if (forcedAim !== null) aimEl.value = forcedAim;
        }
        // База зависит от выбранной Стойки (Частокол запрещает Натиск, стр. 15)
        // И от Хвата (Хвост временно даёт Cheap Shot, см. computeBaseOptions) —
        // перерисовываем пилюли только когда что-то из этого реально
        // поменялось, чтобы не сбрасывать фокус на каждый несвязанный ввод.
        if (basePillsEl && (sel.stanceKey !== lastStanceKey || sel.gKey !== lastGKey)) {
          lastStanceKey = sel.stanceKey;
          lastGKey      = sel.gKey;
          basePillsEl.innerHTML = pillsHtml("atk-base", computeBaseOptions(sel.stanceKey, sel.gKey), sel.baseKey);
        }
        // Смена Профиля меняет категорию оружия (у альт-профиля своя «голова»,
        // см. categoryFor выше) — вместе с ней и доступность Стойки/Хвата, а
        // через Тренировку — и Приёма. Приём вдобавок зависит от Базы (см. ниже).
        const profChanged = sel.pIdx !== lastProfIdx;
        // Другой ствол комби-оружия (wdbc-jho9): режимы огня и магазин окна
        // посчитаны от ствола, с которым окно открыто, — переоткрываем окно
        // на выбранном профиле, а не подменяем полокна.
        if (profChanged && reopenWithProfile) {
          const fireKey = i => (i >= 0 && profileHasOwnFire(atkProfilesOf(item)[i])) ? `p${i}` : "main";
          if (fireKey(sel.pIdx) !== fireKey(lastProfIdx)) {
            lastProfIdx = sel.pIdx;
            dialog.close();
            reopenWithProfile(sel.pIdx);
            return;
          }
        }
        if (stancePillsEl && profChanged) {
          stancePillsEl.innerHTML = pillsHtml("atk-stance", computeStanceOptions(sel.pIdx), sel.stanceKey);
        }
        if (gripPillsEl && profChanged) {
          gripPillsEl.innerHTML = pillsHtml("atk-grip", computeGripOptions(sel.pIdx), sel.gKey);
        }
        // Приём зависит от выбранной Базы (стр. 14, MELEE_MANEUVERS[*].bases) И
        // от категории по Профилю — перерисовываем при смене любого из них.
        if (maneuverPillsEl && (sel.baseKey !== lastBaseKey || profChanged || sel.gKey !== lastManeuverGKey)) {
          lastManeuverGKey = sel.gKey;
          maneuverPillsEl.innerHTML = pillsHtml("atk-maneuver", computeManeuverOptions(sel.baseKey, sel.pIdx, sel.gKey), sel.maneuverKey);
        }
        lastBaseKey = sel.baseKey;
        lastProfIdx = sel.pIdx;
        if (sel.blocked) {
          display.textContent = "ЗАБЛОКИРОВАНО";
          display.style.color = "#8b0000";
          if (breakdown) breakdown.innerHTML = "";
          return;
        }
        if (f.autoFail) {
          display.textContent = "ПРОВАЛ";
          display.style.color = "#8b0000";
          if (breakdown) breakdown.innerHTML = "";
          return;
        }
        if (helplessAutoMelee || f.autoSuccess) {
          display.textContent = "АВТО-УСПЕХ ×2";
          display.style.color = "#ff6b6b";
          if (breakdown) breakdown.innerHTML = "";
          return;
        }
        // wdbc-53lh: один вызов thresholdParts даёт и итог, и построчную
        // разбивку под ним — сумма списка равна показанному итогу по построению
        // (thresholdOf выше — тот же total, просто без списка).
        const { parts: bdParts, total } = thresholdParts(f);
        display.textContent = total;
        display.style.color = "";
        if (breakdown) breakdown.innerHTML = breakdownHtml(bdParts);
        // Блок ситуативных свёрнут по умолчанию, поэтому его сводка должна быть
        // видна в заголовке — иначе авто-отметки (Усталость, Ослеплён) молча
        // уходят в порог, и непонятно, откуда взялся модификатор.
        if (f.sitPicked.length) {
          const names = f.sitPicked.map(cb =>
            (cb.closest?.("label")?.textContent ?? "").trim().replace(/\s+/g, " "));
          const sign  = f.sitMods > 0 ? "+" : "";
          hint.classList.add("is-active");
          hint.textContent =
            `— активно ${f.sitPicked.length}${f.sitMods ? ` (${sign}${f.sitMods})` : ""}: ${names.join(", ")}`;
        } else {
          hint.classList.remove("is-active");
          hint.textContent = "— разверни, если нужны";
        }
      };

      // Death Dance / Смертельный Танец (wdbc-sk8s) — кнопка живёт своим
      // слушателем рядом с общим updateTotal: активна только при выбранной
      // Базе «Натиск» и хватающих Очках Судьбы на эскалирующую цену (см.
      // module/combat/death-dance.mjs). Добавляет +A.b в то же поле «Бонус
      // урона», что игрок и так может вписать руками — не отдельный путь
      // в attack.mjs.
      const ddBtn    = form.querySelector("#atk-death-dance-btn");
      const ddStatus = form.querySelector("#atk-death-dance-status");
      if (ddBtn) {
        const refreshDeathDance = () => {
          // Уже вооружено этим диалогом (wdbc-shr, находка 2) — реальный
          // расход ОС/счётчика произойдёт только в колбэке "roll", здесь
          // только не даём вооружить бонус второй раз до подтверждения.
          if (deathDancePending) {
            ddBtn.disabled = true;
            ddBtn.classList.add("av-pill-disabled");
            ddStatus.textContent = deathDancePending.cost > 0
              ? `— готово: спишет ${deathDancePending.cost} Очков Судьбы при подтверждении атаки`
              : "— готово (бесплатно): применится при подтверждении атаки";
            return;
          }
          const sel = resolveSelectionSafe(readAttackForm(form, ammoConds));
          const isCharge   = baseIsCharge(sel.baseKey);
          const cost       = deathDanceNextCost(actor);
          const fate       = actor.system.fate?.value ?? 0;
          const affordable = cost === 0 || fate >= cost;
          ddBtn.disabled   = !isCharge || !affordable;
          ddBtn.classList.toggle("av-pill-disabled", !isCharge || !affordable);
          ddStatus.textContent = !isCharge
            ? "— доступно только при Базе «Натиск»"
            : cost === 0
              ? "— бесплатно (первый раз в этом бою)"
              : `— цена ${cost} Очков Судьбы${affordable ? "" : " (не хватает)"}`;
        };
        ddBtn.addEventListener("click", ev => {
          ev.preventDefault();
          if (deathDancePending) return; // уже вооружено — повторный клик не удваивает бонус
          const sel = resolveSelectionSafe(readAttackForm(form, ammoConds));
          if (!baseIsCharge(sel.baseKey)) return;
          const cost = deathDanceNextCost(actor);
          const fate = actor.system.fate?.value ?? 0;
          if (cost > 0 && fate < cost) return ui.notifications.warn("Не хватает Очков Судьбы для повторного Смертельного Танца.");
          // Вооружаем намерение — actor.update/markDeathDanceUsed переехали
          // в колбэк "roll" (deathDancePending выше, wdbc-shr находка 2):
          // раньше оба списывались ПРЯМО ПО ЭТОМУ клику, и закрытие диалога
          // кнопкой «Отмена» после клика сжигало ОС и использование вхолостую,
          // не бросив атаки. Реальный расход — только если атака дойдёт до
          // подтверждения.
          const agBonus = Number(actor.system.characteristics?.ag?.bonus) || 0;
          deathDancePending = { cost, agBonus };
          const dmgInput = form.querySelector("#atk-dmg-bonus");
          dmgInput.value = (parseInt(dmgInput.value) || 0) + agBonus;
          ui.notifications.info(`Смертельный Танец: +${agBonus} к Бонусу урона (Brutal Charge) — спишется при подтверждении атаки.`);
          refreshDeathDance();
          updateTotal();
        });
        form.addEventListener("change", refreshDeathDance);
        form.addEventListener("input",  refreshDeathDance);
        refreshDeathDance();
      }

      // Окончательная Казнь (Талант Мастера Казней, combat/final-execution.mjs): кнопка вооружает свойства
      // Extreme/Proven этой атаки; цена и шаг серии — в колбэке "roll" (finalExecutionPending выше).
      const feBtn    = form.querySelector("#atk-final-execution-btn");
      const feStatus = form.querySelector("#atk-final-execution-status");
      if (feBtn) {
        // Талант применяется «совершая атаку Казнью»: Казнь — двуручное оружие в двуручном хвате (Черта «Казнь»).
        const twoHanded = () => isExecutionWeapon(item, resolveSelectionSafe(readAttackForm(form, ammoConds)).gKey);
        const refreshFinalExecution = () => {
          if (finalExecutionPending) {
            feBtn.disabled = true;
            feBtn.classList.add("av-pill-disabled");
            const [ex, pr] = finalExecutionProps(finalExecutionPending.n);
            feStatus.textContent = `— готово: Extreme(${ex.rating}) и Proven(${pr.rating})${finalExecutionPending.cost > 0 ? ", спишет Очко Трофеев при подтверждении" : " (продолжение серии, бесплатно)"}`;
            return;
          }
          const gate = finalExecutionGate(actor);
          const usable = gate.ok && twoHanded();
          feBtn.disabled = !usable;
          feBtn.classList.toggle("av-pill-disabled", !usable);
          if (!gate.ok) feStatus.textContent = `— ${gate.reason}`;
          else if (!usable) feStatus.textContent = "— Казнь: только двуручным оружием в двуручном хвате";
          else {
            const [ex, pr] = finalExecutionProps(gate.n);
            feStatus.textContent = gate.cost > 0
              ? `— 1 Очко Трофеев: Extreme(${ex.rating}), Proven(${pr.rating})`
              : `— продолжение серии (бесплатно): Extreme(${ex.rating}), Proven(${pr.rating})`;
          }
        };
        feBtn.addEventListener("click", ev => {
          ev.preventDefault();
          if (finalExecutionPending) return;
          const gate = finalExecutionGate(actor);
          if (!gate.ok) return ui.notifications.warn(`Окончательная Казнь: ${gate.reason}`);
          if (!twoHanded()) return ui.notifications.warn("Окончательная Казнь: Казнь — двуручное оружие в двуручном хвате.");
          finalExecutionPending = { n: gate.n, cost: gate.cost };
          ui.notifications.info("Окончательная Казнь: Extreme/Proven этой атаки — спишется при подтверждении атаки.");
          refreshFinalExecution();
        });
        form.addEventListener("change", refreshFinalExecution);
        refreshFinalExecution();
      }

      // Режим огня второй руки (wdbc-pb60): список вариантов зависит от того,
      // КАКОЕ оружие сейчас выбрано в «Обе руки» — у мечей своего режима нет
      // вовсе, у пистолета/винтовки набор зависит от rof_semi/rof_full именно
      // ЭТОГО предмета. Опции лежат заранее посчитанными в data-rof каждого
      // <option> #atk-off-hand (attack-dialog.mjs::offRofOptionsFor) — здесь
      // только пересборка #atk-off-rof при смене выбора, без похода в актора.
      const refreshOffRof = () => {
        if (!offHandEl || !offRofEl) return;
        let choices = [];
        try { choices = JSON.parse(offHandEl.selectedOptions[0]?.dataset?.rof || "[]"); }
        catch { choices = []; }
        if (offRofRowEl) offRofRowEl.style.display = choices.length ? "" : "none";
        const prevValue = offRofEl.value;
        offRofEl.innerHTML = choices.map(o => `<option value="${o.value}">${o.label}</option>`).join("");
        if (choices.some(o => o.value === prevValue)) offRofEl.value = prevValue;
      };
      if (offHandEl) {
        offHandEl.addEventListener("change", refreshOffRof);
        refreshOffRof();
      }
      // Полный Огонь: режимы огня второго ствола зависят от выбранного ствола (data-rof у <option>).
      const ffWithEl = form.querySelector("#atk-full-fire-with");
      const ffRofEl  = form.querySelector("#atk-full-fire-rof");
      const refreshFullFireRof = () => {
        if (!ffWithEl || !ffRofEl) return;
        let choices = [];
        try { choices = JSON.parse(ffWithEl.selectedOptions?.[0]?.dataset?.rof || "[]"); }
        catch { choices = []; }
        const prev = ffRofEl.value;
        ffRofEl.innerHTML = choices.map(o => `<option value="${o.value}">${o.label}</option>`).join("");
        if (choices.some(o => o.value === prev)) ffRofEl.value = prev;
      };
      if (ffWithEl) {
        ffWithEl.addEventListener("change", refreshFullFireRof);
        refreshFullFireRof();
      }

      // Сторона брони техники (wdbc-kp1o): Избирательная атака в Корму имеет
      // смысл только «с Лба/Борта» (уже выбранную Корму не в кого целиться
      // избирательно САМА В СЕБЯ) — при выборе Кормы галочка гасится и
      // блокируется, а не просто перестаёт что-то давать молча. Шагоходу в
      // рукопашной галочка уже пришла disabled из разметки (см. attack-
      // dialog.mjs::rearCalledShotBlockedByWalker) — этот слушатель тот
      // запрет не трогает (ранний return).
      const vehicleSideEl = form.querySelector("#atk-vehicle-side");
      const vehicleRearEl = form.querySelector("#atk-vehicle-rear-called");
      const refreshVehicleRear = () => {
        if (!vehicleSideEl || !vehicleRearEl || vehicleRearEl.dataset.lockedByWalker === "1") return;
        const blocked = vehicleSideEl.value === "rear";
        vehicleRearEl.disabled = blocked;
        if (blocked) vehicleRearEl.checked = false;
      };
      if (vehicleSideEl && vehicleRearEl) {
        if (vehicleRearEl.disabled) vehicleRearEl.dataset.lockedByWalker = "1";
        vehicleSideEl.addEventListener("change", refreshVehicleRear);
        refreshVehicleRear();
      }

      // Один прицел за атаку (wdbc-1rno.40): выбор пишется флагом ОРУЖИЯ
      // (combat/weapon-mods.mjs::ACTIVE_SIGHT_FLAG) — его же читают бросок и
      // лист — и окно переоткрывается тем же путём, что при смене ствола
      // комби-оружия: бонусы прицела посчитаны при открытии, а не на лету.
      const sightEl = form.querySelector("#atk-sight");
      sightEl?.addEventListener("change", async ev => {
        ev.stopPropagation();
        await item.setFlag?.("warhammer-dbc", ACTIVE_SIGHT_FLAG, sightEl.value);
        dialog.close();
        reopenWithProfile?.(lastProfIdx);
      });

      // Настройка Мощности (rules/power-setting.mjs): режим пишется флагом оружия и окно переоткрывается —
      // Dmg/Pen/Надёжность/Surge режима посчитаны getModEffects при открытии (тот же приём, что у выбора прицела).
      const powerModeEl = form.querySelector("#atk-power-mode");
      powerModeEl?.addEventListener("change", async ev => {
        ev.stopPropagation();
        await item.setFlag?.("warhammer-dbc", POWER_MODE_FLAG, powerModeEl.value);
        dialog.close();
        reopenWithProfile?.(lastProfIdx);
      });

      // Один слушатель на форму вместо списка селекторов: события всплывают,
      // и новая галочка в разметке не требует правки этого места.
      form.addEventListener("change", updateTotal);
      form.addEventListener("input",  updateTotal);
      // Сворачивание «Ситуативные модификаторы» — подгоняем высоту окна.
      form.querySelector(".av-adv")
          ?.addEventListener("toggle", () => dialog.setPosition({ height: "auto" }));
      updateTotal();
    }
  }).then(res => res === false ? null : res);
}
