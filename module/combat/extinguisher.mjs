// module/combat/extinguisher.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Огнетушитель и Тушитель (core стр. 261) — Foundry-обвязка. Правила —
//  rules/extinguisher.mjs.
//
//  Огнетушитель — оружие «Огнетушитель (струя)» (пак weapons, Spray 5 м, 10
//  зарядов, урона нет) с флагом extinguisher. Атака тратит полудействие и заряд
//  как обычная стрельба; в карточке вместо «Применить урон» — кнопка
//  .wh-extinguish-spray-btn: разместить конус, и в нём гаснет пламя —
//  Горение персонажей (каждого по книжному правилу силы пламени) и горящие
//  укрытия Пиромана (их пламя — обычное Горение 1d10, гаснут всегда).
//  Тушитель — расходник с флагом extinguisherCharge: кнопка-скрипт предмета
//  (useExtinguisherCharge), себя или выбранную цель в пределах S.b м.
//
//  Запись в чужого горящего — через ГМа (gm-relay op «extinguish»), в зону
//  Укрытия — сокетом «extinguishCovers» (сцену правит ГМ).
//  Зоны «Остаётся» (Linger) огнемётов струя не гасит — их урон не «стандартное
//  пламя» персонажа; это в «Разобрать».
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { burningTickFormula } from "./condition-ticks.mjs";
import { writeToTarget } from "./gm-relay.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { extinguisherOutcome, isStandardFlame } from "../rules/extinguisher.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";

/**
 * Потушить одного горящего струёй: строка для карточки и бросок (если был).
 * @returns {Promise<{line:string, roll:?Roll}|null>} null — не горит
 */
async function sprayOne(target, initiator) {
  if (!target?.system?.conditions?.burning) return null;
  const formula = burningTickFormula(target);
  let roll = null;
  if (!isStandardFlame(formula)) roll = await new Roll(formula).evaluate();
  const mode = extinguisherOutcome(formula, roll?.total);
  const ok = await writeToTarget(target, { kind: "extinguish", mode }, initiator);
  const who = `<b>${esc(target.name)}</b>`;
  if (!ok) return { line: `<div class="roll-threshold">${who}: записать некому (нет МИ)</div>`, roll };
  const line = mode === "out"
    ? `<div class="roll-threshold">${rollIcon("fire", "#8fd0ff")}${who}: пламя погасло${roll ? ` (${esc(formula)} = <b>${roll.total}</b> ≤ 10)` : " (стандартное 1d10)"}</div>`
    : `<div class="roll-threshold">${rollIcon("fire", "#ff8a3a")}${who}: ${esc(formula)} = <b>${roll.total}</b> > 10 — горит дальше, но ближайший тик на кубик меньше</div>`;
  return { line, roll };
}

/** Погасить горящие укрытия под шаблоном (ГМ сам, игрок — сокетом). */
async function extinguishCoversUnder(region) {
  const { coverRegionsUnderTemplate, isCoverBurningNow } = await import("./burning-cover.mjs");
  const covers = coverRegionsUnderTemplate(region).filter(r => isCoverBurningNow(r));
  if (!covers.length) return [];
  const payload = { sceneId: canvas.scene.id, regionIds: covers.map(r => r.id) };
  if (game.user.isGM) await extinguishCoversRelay(payload);
  else if (game.users?.activeGM) sendToGM("extinguishCovers", payload);
  else return [];
  return covers;
}

/** ГМ: погасить перечисленные горящие укрытия (сокет extinguishCovers). */
export async function extinguishCoversRelay({ sceneId, regionIds }) {
  if (!game.user?.isGM) return 0;
  const { extinguishCoverRegion, isCoverBurningNow } = await import("./burning-cover.mjs");
  const scene = game.scenes?.get(sceneId);
  if (!scene || !Array.isArray(regionIds)) return 0;
  let n = 0;
  for (const id of regionIds.slice(0, 50)) {
    const region = scene.regions?.get(String(id));
    if (!region || !isCoverBurningNow(region)) continue;
    await extinguishCoverRegion(region);
    n++;
  }
  return n;
}

/**
 * Кнопка карточки атаки Огнетушителем: конус Spray, гашение всего пламени в нём.
 * @param {{meters:number, attackerUuid:string, weaponName?:string}} ds
 */
export async function placeExtinguisherSpray({ meters, attackerUuid, weaponName = "Огнетушитель" }) {
  const { pxPerMeter, sprayConeShape, placeAttackTemplate } = await import("./templates.mjs");
  const initiator = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  const actor = initiator?.actor ?? initiator;
  const result = await placeAttackTemplate(sprayConeShape(Number(meters) || 5, pxPerMeter()), weaponName);
  if (!result) return null; // отменено (ПКМ)
  const lines = [];
  const rolls = [];
  for (const t of result.tokens ?? []) {
    const r = await sprayOne(t.actor, actor);
    if (!r) continue;
    lines.push(r.line);
    if (r.roll) rolls.push(r.roll);
  }
  const covers = await extinguishCoversUnder(result.region);
  if (covers.length) lines.push(`<div class="roll-threshold">${rollIcon("fire", "#8fd0ff")}Горящие укрытия погасли: ${covers.map(r => esc(r.name)).join(", ")}</div>`);
  if (!lines.length) lines.push(`<div class="roll-threshold">В шаблоне ничего не горит.</div>`);
  await ChatMessage.create(rollModeData({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
    content: `<div class="wh-roll-result"><div class="roll-header">🧯 ${esc(weaponName)}: струя</div>${lines.join("")}</div>`,
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }));
  return lines;
}

/** Огнеупорный (Облитератор): «За полудействие… обдать струёй огнетушителя другого персонажа до 3 м, мгновенно потушив его». */
export async function useFireproof(actor) {
  const target = [...(game.user?.targets ?? [])].map(t => t).find(t => t.actor && t.actor !== actor);
  if (!target?.actor?.system?.conditions?.burning) return ui.notifications.warn("⚠️ Выберите горящего персонажа (T).");
  const own = actor.getActiveTokens?.()?.[0];
  if (own && tokenDocDistance(own.document, target.document, canvas.scene?.grid) > 3) return ui.notifications.warn("⚠️ Дальше 3 м.");
  if (!(await spendActionPoints(actor, 1))) return "нет ОД";
  const ok = await writeToTarget(target.actor, { kind: "extinguish", mode: "out" }, actor);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">🧯 Огнеупорный — ${esc(actor.name)}</div><div class="roll-threshold">${ok ? `<b>${esc(target.actor.name)}</b>: пламя погасло.` : "Записать некому (нет МИ)."}</div></div>`
  });
  return undefined;
}

/**
 * Тушитель: полудействие, разбить баллон о себя или о выбранную цель в
 * пределах S.b м — Горение снимается без броска; баллон расходуется.
 */
export async function useExtinguisherCharge(item) {
  const actor = item?.actor;
  if (!actor) return null;
  const tgt = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const target = tgt && tgt !== actor ? tgt : actor;
  if (!target.system?.conditions?.burning) {
    ui.notifications.warn(`${target.name}: не горит.`);
    return null;
  }
  if (target !== actor) {
    const mine = actor.getActiveTokens?.(false, true)?.[0];
    const theirs = target.getActiveTokens?.(false, true)?.[0];
    const sb = Number(actor.system?.characteristics?.s?.bonus) || 0;
    if (mine && theirs && canvas?.scene && tokenDocDistance(mine, theirs, canvas.scene.grid) > sb) {
      ui.notifications.warn(`${target.name} дальше S.b = ${sb} м — баллон не долетит.`);
      return null;
    }
  }
  if (!await spendActionPoints(actor, 1, { physical: true })) return null;
  // Баллон расходует тот же, кто тушит (ГМ при чужой цели) — после тушения, иначе проверка ГМа не найдёт Тушитель.
  if (!await writeToTarget(target, { kind: "extinguish", mode: "out", chargeItemId: item.id }, actor)) return null;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-header">🧯 Тушитель</div>
      <div class="roll-threshold">${rollIcon("fire", "#8fd0ff")}${esc(actor.name)} разбивает баллон о ${target === actor ? "себя" : `<b>${esc(target.name)}</b>`} — Горение потушено (полудействие, баллон израсходован).</div></div>`
  });
  return true;
}

/** Израсходовать один Тушитель. */
async function spendCharge(initiator, itemId) {
  const item = initiator?.items?.get?.(itemId);
  if (!item?.flags?.[NS]?.extinguisherCharge) return;
  const qty = Number(item.system?.quantity) || 1;
  if (qty > 1) await item.update({ "system.quantity": qty - 1 });
  else await item.delete();
}

/** ГМ / владелец: исполнить op «extinguish» на горящем (chargeItemId — израсходовать Тушитель инициатора). */
export async function applyExtinguish(target, mode, initiator = null, chargeItemId = null) {
  if (chargeItemId) await spendCharge(initiator, chargeItemId);
  const { conditionRemoveFields } = await import("../sheets/tabs/conditions.mjs");
  const { BURNING_FORMULA_FLAG } = await import("./condition-ticks.mjs");
  const { BURNING_WEAKENED_FLAG } = await import("../rules/extinguisher.mjs");
  if (!target?.system?.conditions?.burning) return null;
  if (mode === "weaken") return target.update({ [`flags.${NS}.${BURNING_WEAKENED_FLAG}`]: true });
  return target.update({
    ...conditionRemoveFields("burning"),
    ...(target.getFlag?.(NS, BURNING_FORMULA_FLAG) ? { [`flags.${NS}.-=${BURNING_FORMULA_FLAG}`]: null } : {}),
    ...(target.getFlag?.(NS, BURNING_WEAKENED_FLAG) ? { [`flags.${NS}.-=${BURNING_WEAKENED_FLAG}`]: null } : {})
  });
}
