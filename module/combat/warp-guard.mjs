// module/combat/warp-guard.mjs
//
// Точка перехвата «эффект Варпа» (wdbc-nzzgn) для Талантов Пси-Стойкости. Зовётся
// ДО встречного теста цели — из гейта кнопки «Тест Сопротивления» психосилы и из
// Выжигания Души (hooks.mjs). Чистая часть (доступность, исход d10) —
// rules/warp-effect-guard.mjs.
//
//  • Божественная Защита — спрашивает игрока; попытка Раунда тратится на «да».
//  • Щит Презрения — флажок «Щит активен» = Талант включён тумблером строки.
//  • Нейральные Триггеры / Не Верь Глазам Своим / Психический Обвал — кнопки
//    карточки сопротивления (postWarpOffers → runWarpOffer); силы не размечены.

import { hasRuleFlag } from "../rules/flags.mjs";
import {
  DIVINE_PROTECTION_CAP, DIVINE_PROTECTION_ROUND_FLAG, divineProtectionKey,
  divineProtectionAvailable, attemptDivineProtection,
  WARP_OFFERS, SHIELD_CAP, PSYCHIC_COLLAPSE_CAP, collapseOwnPowers, foreignPowersOn, perceptionThreshold, shieldOfContemptPasses
} from "../rules/warp-effect-guard.mjs";
import { WOUND_FREE_FLAG } from "../rules/wound-in-reality.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { spendInfamyPoint } from "./noise-marine.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { writeToTarget } from "./gm-relay.mjs";
import { updateOrRelay } from "./command-state.mjs";
import { sustainOffPatch } from "./psychic-sustain.mjs";
import { syncItemEffectsDisabled } from "../apps/effects.mjs";
import { applyConditionWithDuration } from "./condition-effects.mjs";
import { getPhenomenon } from "../constants/psyker-tables.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

/**
 * Божественная Защита. Не автомат («может бросить»): игрока спрашивают, попытка
 * Раунда тратится только если он согласился.
 * @param {Actor} target  кто получает эффект
 * @param {string} what   что за эффект (подпись)
 * @returns {Promise<boolean>} true — эффект игнорируется, тест не нужен
 */
export async function tryDivineProtection(target, what) {
  if (!target || !hasRuleFlag(target, DIVINE_PROTECTION_CAP)) return false;
  const combat = game.combat ?? null;
  if (!divineProtectionAvailable(target, combat)) return false;
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Божественная Защита — ${target.name}` },
    content: `<p>${esc(what)}: бросить Божественную Защиту? 1d10, на 10 эффект игнорируется на 1 Раунд. Попытка — раз в Раунд.</p>`,
    yes: { label: "Бросить Защиту" }, no: { label: "Не бросать" },
    rejectClose: false
  });
  if (!yes) return false;
  const roll = await new Roll("1d10").evaluate();
  const { ignored } = attemptDivineProtection(roll.total);
  const key = divineProtectionKey(combat);
  if (key) await updateOrRelay(target, { [`flags.warhammer-dbc.${DIVINE_PROTECTION_ROUND_FLAG}`]: key });
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Божественная Защита — ${esc(target.name)}</div>
    <div class="roll-threshold">${esc(what)}: 1d10 = <b>${roll.total}</b> — ${ignored
      ? "<b>10: эффект игнорируется на 1 Раунд</b> (поддерживаемая сила не развеивается)."
      : "эффект действует (нужна 10). Попытка в этом Раунде потрачена."}</div>
    </div>`, { sound: false });
  return ignored;
}

/**
 * Щит Презрения: «каждый раз, когда на него нацелена психосила (полезная или
 * вредная), проходит W+0. Успех — полностью игнорирует эффекты, а псайкер
 * проходит W+0 или развеивает её. Провал — впадает в Ярость после применения
 * эффекта. Только против сил прямой силы Варпа (не Непрямых)».
 * «Развеять» бросает ПСАЙКЕР («псайкер проходит W+0»): провал его W+0 развеивает
 * силу. «Щит активен» — Талант включён тумблером в строке (после ритуала).
 * @returns {Promise<boolean>} true — эффект игнорируется (тест Сопротивления не нужен)
 */
export async function tryShieldOfContempt(target, caster, { indirect = false } = {}) {
  if (!target || indirect || !hasRuleFlag(target, SHIELD_CAP)) return false;
  // «пока он не… потеряет сознание или уснёт» — ритуал кончился, Щит надо разжигать заново.
  if (target.system?.conditions?.unconscious) {
    const talent = [...(target.items ?? [])].find(i => i?.type === "talent" && itemHasName(i, "Shield of Contempt"));
    if (talent?.isOwner) await talent.setFlag("warhammer-dbc", "manualOff", true);
    ui.notifications?.info(`${target.name}: без сознания — Щит Презрения погас.`);
    return false;
  }
  const tWp = Number(target.system?.characteristics?.wp?.total) || 0;
  const r1 = await new Roll("1d100").evaluate();
  if (!shieldOfContemptPasses(tWp, r1.total)) {
    await updateOrRelay(target, { "system.inRage": true });
    await postTestCard(target, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("shield", "#ff8a3a")}Щит Презрения — ${esc(target.name)}</div>
      <div class="roll-threshold">W+0: <b>${r1.total}</b> против <b>${tWp}</b> — провал. Эффект силы действует, носитель впадает в Ярость.</div>
      </div>`, { sound: false });
    return false;
  }
  let casterLine = "Кастера нет — W+0 за псайкера бросает ГМ.";
  if (caster) {
    const cWp = Number(caster.system?.characteristics?.wp?.total) || 0;
    const r2 = await new Roll("1d100").evaluate();
    casterLine = shieldOfContemptPasses(cWp, r2.total)
      ? `Псайкер: W+0 ${r2.total} против ${cWp} — успех, сила не развеяна, но на Щит не действует.`
      : `Псайкер: W+0 ${r2.total} против ${cWp} — провал, <b>сила развеяна</b>.`;
  }
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Щит Презрения — ${esc(target.name)}</div>
    <div class="roll-threshold">W+0: <b>${r1.total}</b> против <b>${tWp}</b> — успех: эффекты силы полностью игнорируются.</div>
    <div class="roll-threshold">${casterLine}</div>
    </div>`, { sound: false });
  return true;
}

/** Ритуал Щита Презрения: 1 Очко Бесчестия и 5 минут. false — Очка нет или игрок передумал. */
export async function startContemptRitual(actor) {
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Щит Презрения — ${actor.name}` },
    content: "<p>Разжечь ненависть к псайкерам: потратить 1 Очко Бесчестия и 5 минут?</p>",
    yes: { label: "Провести ритуал" }, no: { label: "Нет" }, rejectClose: false
  });
  if (!yes || !(await spendInfamyPoint(actor, "Щит Презрения"))) return false;
  await postTestCard(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#ff8a3a")}Щит Презрения — ${esc(actor.name)}</div>
    <div class="roll-threshold">Ритуал (5 минут, 1 Очко Бесчестия): на каждую прямую психосилу — тест W+0, пока не прекратит, не потеряет сознание или не уснёт.</div></div>`, { sound: false });
  return true;
}

/** Какие из предложений-кнопок доступны актору (Талант есть и включён). */
export function warpOffersFor(actor) {
  return WARP_OFFERS.filter(o => hasRuleFlag(actor, o.cap));
}

/** Карточка с кнопками Талантов Пси-Стойкости; нечего предложить — ничего не публикуем. */
export async function postWarpOffers(target, what) {
  const offers = warpOffersFor(target);
  if (!offers.length) return false;
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Пси-Стойкость — ${esc(target.name)}</div>
    <div class="roll-threshold">${esc(what)}. Доступно:</div>
    ${offers.map(o => `<button type="button" class="wh-warp-offer-btn" data-action="${o.action}" data-actor-uuid="${esc(target.uuid)}">${esc(o.label)}</button>`).join("")}
    </div>`, { sound: false });
  return true;
}

/** Исполнение кнопки предложения (hooks.mjs, .wh-warp-offer-btn). */
export async function runWarpOffer(action, actor) {
  if (!actor) return;
  if (action === "neural") {
    await applyConditionWithDuration(actor, "helpless", { value: 1, unit: "rounds" });
    return postTestCard(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("shield", "#8fd0ff")}Нейральные Триггеры — ${esc(actor.name)}</div>
      <div class="roll-threshold">Вместо того чтобы действовать против воли, персонаж парализует себя: Беспомощен 1 Раунд.</div></div>`, { sound: false });
  }
  if (action === "perception") {
    const thr = perceptionThreshold(actor.system?.skills?.awareness?.total);
    const roll = await new Roll("1d100").evaluate();
    const ok = testOutcome(roll.total, thr).success;
    return postTestCard(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("eye", "#8fd0ff")}Не Верь Глазам Своим — тайный бросок за ${esc(actor.name)}</div>
      <div class="roll-threshold">Awareness−10: <b>${roll.total}</b> против <b>${thr}</b> — <b>${ok ? "успех: персонаж узнаёт, что из его ощущений изменено (сквозь иллюзии не видит)" : "провал"}</b>.</div></div>`,
      { sound: false, whisper: ChatMessage.getWhisperRecipients?.("GM") || [], blind: true });
  }
  if (action === "collapse") return psychicCollapse(actor);
}

async function pickPower(title, text, powers, label = p => p.name) {
  if (powers.length < 2) return powers[0] ?? null;
  const id = await foundry.applications.api.DialogV2.prompt({
    window: { title }, content: `<p>${text}</p><select name="p">${powers.map(p => `<option value="${esc(p.uuid)}">${esc(label(p))}</option>`).join("")}</select>`,
    ok: { label: "Выбрать", callback: (_e, b) => b.form.elements.p.value }, rejectClose: false
  });
  return powers.find(p => p.uuid === id) ?? null;
}

/**
 * Психический Обвал (core стр. 62): за полудействие псайкер развеивает силу, что поддерживал на себе или своём
 * оружии, — и вместе с ней чужую силу на себе или побеждает в текущем тесте против Одержимости; сразу Феномен.
 * @returns {Promise<boolean>} применён ли
 */
async function psychicCollapse(actor, { againstPossession = null } = {}) {
  const own = collapseOwnPowers(actor, WOUND_FREE_FLAG);
  if (!own.length) {
    ui.notifications?.warn(`${actor.name}: нет своей силы на себе или оружии, которую можно развеять Обвалом.`);
    return false;
  }
  const casters = [...(game.actors ?? []), ...[...(globalThis.canvas?.scene?.tokens ?? [])].map(t => t.actor)];
  const foreign = againstPossession ? [] : foreignPowersOn(actor, casters);
  if (!againstPossession && !foreign.length) {
    ui.notifications?.warn(`${actor.name}: чужих поддерживаемых сил на нём нет — Обвалу нечего развеять.`);
    return false;
  }
  const item = await pickPower("Психический Обвал", "Какую свою силу развеять?", own);
  if (!item) return false;
  const enemy = againstPossession ? null : await pickPower("Психический Обвал", "Какую чужую силу развеять?", foreign, p => `${p.actor?.name ?? ""}: ${p.name}`);
  if (!againstPossession && !enemy) return false;
  if (!(await spendActionPoints(actor, 1, { physical: false }))) {
    ui.notifications?.warn(`${actor.name}: Психическому Обвалу нужно полудействие.`);
    return false;
  }
  await item.update(sustainOffPatch(item));
  await syncItemEffectsDisabled(item);
  if (enemy) await writeToTarget(enemy.actor, { kind: "collapseDispel", itemId: enemy.id }, actor);
  const roll = await new Roll("1d100").evaluate();
  const phen = getPhenomenon(roll.total);
  await postTestCard(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("fire", "#ff8a3a")}Психический Обвал — ${esc(actor.name)}</div>
    <div class="roll-threshold">Развеяна своя «${esc(item.name)}»${enemy ? ` и чужая «${esc(enemy.name)}» (${esc(enemy.actor?.name ?? "")})`
      : ` — победа в тесте против Одержимости (${esc(againstPossession.name)})`}.</div>
    <div class="roll-threshold">Феномен: d100 = <b>${roll.total}</b> — <b>${esc(phen.label)}</b>. ${esc(phen.text)}</div></div>`, { sound: false, rolls: [roll] });
  return true;
}

/** Жертва Атаки Одержимостью не победила в тесте — предложить ей Обвал. true — победа в этом тесте. */
export async function offerCollapseAgainstPossession(target, possessor) {
  if (!target?.isOwner || !hasRuleFlag(target, PSYCHIC_COLLAPSE_CAP) || !collapseOwnPowers(target, WOUND_FREE_FLAG).length) return false;
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Психический Обвал — ${target.name}` },
    content: `<p>${esc(target.name)} не побеждает в тесте против Одержимости (${esc(possessor.name)}). Развеять свою поддерживаемую силу и победить в этом тесте? Полудействие, сразу Феномен.</p>`,
    yes: { label: "Обвал" }, no: { label: "Нет" }, rejectClose: false
  });
  return yes ? psychicCollapse(target, { againstPossession: possessor }) : false;
}
