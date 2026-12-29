// module/combat/exalted-icon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Возвышенная Икона (core стр. 262) — обвязка Foundry. Правила и допущения —
//  rules/exalted-icon.mjs.
//
//  Кто получает дар — exaltedIconGiftNow(actor): несущие иконы в руке на сцене,
//  поле зрения несущего (rules/vision-target.mjs::isTokenInSight) и Командное
//  Присутствие (тот же состав, что у Охотников на Ангелов: Отряд, общий командир,
//  «один командует другим»). Источник правил «exaltedIcon» регистрируется здесь
//  (а не в rules/sources.mjs): ему нужна геометрия видимости, а она тянет
//  regions/auras.mjs, которого источники правил не импортируют.
//
//  Потребители: перебросы — источник правил; Слаанеш −1 непоглощённого —
//  combat/damage.mjs; Нургл — начало Хода (hooks.mjs); Кхорн — Ярость
//  (combat/frenzy.mjs) и +1 урона (combat/attack.mjs); Тзинч — добавочное
//  попадание в карточке атаки (combat/attack.mjs → attack-card.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { registerRuleSource } from "../rules/source-registry.mjs";
import { findMemberSquad } from "../rules/squad-roles.mjs";
import { isTokenInSight } from "../rules/vision-target.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import {
  heldExaltedIcon, exaltedIconGiftGod, exaltedIconRules, nurgleIconHealNeeded, nurgleIconHealCap,
  tzeentchFlameEligible, tzeentchFlameBearers, ICON_GODS, ICON_GOD_LABELS, EXALTED_ICON_GOD_FLAG, TZEENTCH_FLAME_DIE, TZEENTCH_USED_FLAG,
  TZEENTCH_BEARER_FLAG,
  setExaltedIconGiftResolver
} from "../rules/exalted-icon.mjs";

const NS = "warhammer-dbc";
const docOf = actor => actor?.getActiveTokens?.(false, true)?.[0] ?? null;

function presenceInfo(actor) {
  if (!actor) return { uuid: "", squadId: "", commandedBy: "" };
  const squad = findMemberSquad(actor.uuid) ?? (actor.id ? findMemberSquad(`Actor.${actor.id}`) : null);
  return { uuid: actor.uuid, squadId: squad?.uuid ?? "", commandedBy: actor.getFlag?.(NS, "commandedBy")?.uuid ?? "" };
}

/** Дар какого Бога сейчас у актора ("" — нет). */
export function exaltedIconGiftNow(actor) {
  const scene = globalThis.canvas?.scene;
  if (!actor || !scene) return "";
  const bearersTokens = [...(scene.tokens ?? [])].filter(t => t.actor && heldExaltedIcon(t.actor));
  if (!bearersTokens.length) return "";
  const mine = docOf(actor);
  const grid = scene.grid ?? { size: 100, distance: 1 };
  const bearers = bearersTokens.map(t => {
    const cUuid = t.actor.getFlag?.(NS, "commandedBy")?.uuid;
    const cDoc = cUuid ? globalThis.fromUuidSync?.(cUuid) : null;
    const cActor = cDoc?.actor ?? cDoc ?? null;
    return { actor: t.actor, info: presenceInfo(t.actor), sees: !!mine && isTokenInSight(t, mine, grid),
      commander: cActor ? { actor: cActor, info: presenceInfo(cActor) } : null };
  });
  return exaltedIconGiftGod({ actor, info: presenceInfo(actor) }, bearers);
}

registerRuleSource("exaltedIcon", a => exaltedIconRules(exaltedIconGiftNow(a)));
setExaltedIconGiftResolver(exaltedIconGiftNow);

/** Подчинённые командира на сцене (их Присутствие указывает на него). */
export function subordinatesOnScene(commander) {
  if (!commander?.uuid) return 0;
  return [...(globalThis.canvas?.scene?.tokens ?? [])].filter(t => t.actor && t.actor !== commander
    && t.actor.getFlag?.(NS, "commandedBy")?.uuid === commander.uuid).length;
}

/** Командир группы для пламени Тзинча: сам актор, если у него есть подчинённые, иначе его командир. null — группы нет. */
export function flameCommanderOf(actor) {
  if (!actor) return null;
  if (subordinatesOnScene(actor) > 0) return actor;
  return commanderAbove(actor);
}

/** Командир, в чьём Присутствии стоит актор, или null. */
function commanderAbove(actor) {
  const cUuid = actor?.getFlag?.(NS, "commandedBy")?.uuid;
  const cDoc = cUuid ? globalThis.fromUuidSync?.(cUuid) : null;
  return cDoc?.actor ?? cDoc ?? null;
}

/** Подчинённые командира на сцене — актёры (для окна выбора носителя). */
function subordinateActors(commander) {
  return [...(globalThis.canvas?.scene?.tokens ?? [])].map(t => t.actor)
    .filter(a => a && a !== commander && a.getFlag?.(NS, "commandedBy")?.uuid === commander.uuid);
}

/**
 * Тзинч: варп-пламя к первой попавшей атаке носителя (М2А: одно за бой на группу, носителя выбирает
 * командир, по умолчанию он сам). null — не положено.
 * @returns {Promise<{total:number, roll:Roll, subordinates:number}|null>}
 */
export async function rollTzeentchFlame(attacker) {
  const god = exaltedIconGiftNow(attacker);
  if (god !== "tzeentch") return null;
  // Чемпион со своими подчинёнными сам командир, но пламя старшего, если тот назначил его носителем, идёт первым.
  const above = commanderAbove(attacker);
  const named = above?.getFlag?.(NS, TZEENTCH_BEARER_FLAG)?.uuid === attacker.uuid && isCapabilityAvailable(above, TZEENTCH_USED_FLAG, "battle");
  const commander = named ? above : flameCommanderOf(attacker);
  if (!commander) return null;
  // Метка живёт между боями: носителя уже нет в группе — пламя у командира, как и показывает окно выбора.
  const bearerUuid = tzeentchFlameBearers(commander, subordinateActors(commander), commander.getFlag?.(NS, TZEENTCH_BEARER_FLAG)?.uuid ?? "")
    .find(b => b.checked).uuid;
  const firstAvailable = isCapabilityAvailable(commander, TZEENTCH_USED_FLAG, "battle");
  if (!tzeentchFlameEligible(god, attacker, { commanderUuid: commander.uuid, bearerUuid, firstAvailable })) return null;
  const subordinates = subordinatesOnScene(commander);
  const roll = await new Roll(`${TZEENTCH_FLAME_DIE} + ${subordinates}`).evaluate();
  // Метка «израсходовано» — на командире (одно пламя на группу); чемпион без прав на командира просит ГМа.
  if (commander.isOwner) await markCapabilityUsed(commander, TZEENTCH_USED_FLAG, "battle");
  else sendToGM("tzeentchFlameSpend", { commanderUuid: commander.uuid, attackerUuid: attacker.uuid });
  return { total: roll.total, roll, subordinates };
}

/** У ГМа: пламя чемпиона израсходовано — метка на командире. Сверяет носителя и владение атакующим. */
export async function applyTzeentchFlameSpendRelay(data, requester) {
  const cDoc = await fromUuid(String(data?.commanderUuid ?? "")).catch(() => null);
  const aDoc = await fromUuid(String(data?.attackerUuid ?? "")).catch(() => null);
  const commander = cDoc?.actor ?? cDoc, attacker = aDoc?.actor ?? aDoc;
  if (!commander || !attacker) return;
  if (commander.getFlag?.(NS, TZEENTCH_BEARER_FLAG)?.uuid !== attacker.uuid)
    return console.warn("Warhammer DBC | tzeentchFlameSpend отклонён: атакующий не носитель пламени");
  if (requester && !requester.isGM && !attacker.testUserPermission?.(requester, "OWNER"))
    return console.warn("Warhammer DBC | tzeentchFlameSpend отклонён: просящий не владеет атакующим");
  await markCapabilityUsed(commander, TZEENTCH_USED_FLAG, "battle");
}

/** Окно «кто несёт варп-пламя» (М2А): командир выбирает себя или своего чемпиона. */
export async function pickTzeentchFlameBearer(actor) {
  const commander = flameCommanderOf(actor);
  if (!commander) return "Пламя Тзинча выбирает командир — у этого персонажа нет ни подчинённых, ни командира на сцене.";
  if (!commander.isOwner) return `Носителя пламени выбирает командир (${commander.name}) или МИ.`;
  const bearers = tzeentchFlameBearers(commander, subordinateActors(commander), commander.getFlag?.(NS, TZEENTCH_BEARER_FLAG)?.uuid ?? "");
  const spent = !isCapabilityAvailable(commander, TZEENTCH_USED_FLAG, "battle");
  const content = await foundry.applications.handlebars.renderTemplate("systems/warhammer-dbc/templates/apps/icon-flame-pick.hbs",
    { bearers, spent, flame: `${TZEENTCH_FLAME_DIE} + ${subordinatesOnScene(commander)} (подчинённых в Командном Присутствии)` });
  const pick = await foundry.applications.api.DialogV2.wait({
    window: { title: "Возвышенная Икона Тзинча — кто несёт варп-пламя" }, content, rejectClose: false,
    buttons: spent ? [{ action: "close", label: "Закрыть", default: true }]
      : [{ action: "ok", label: "Выбрать", default: true, callback: (_ev, button) => button.form.elements.bearer?.value ?? "" }]
  }).catch(() => null);
  if (spent || !pick || pick === "close") return null;
  await commander.setFlag(NS, TZEENTCH_BEARER_FLAG, { uuid: pick });
  const who = bearers.find(b => b.uuid === pick);
  ui.notifications?.info(`Варп-пламя Тзинча несёт: ${who?.name ?? "—"}.`);
  return null;
}

/** Начало боя (ГМ): командирам с даром Тзинча и чемпионами — карточка с кнопкой выбора носителя. */
export async function offerTzeentchFlamePick(combat) {
  for (const c of combat?.combatants ?? []) {
    const a = c.actor;
    if (!a || subordinatesOnScene(a) <= 0 || exaltedIconGiftNow(a) !== "tzeentch") continue;
    if (!subordinateActors(a).some(s => !s.system?.rankAndFile)) continue;
    const owners = game.users.filter(u => u.isGM || a.testUserPermission?.(u, "OWNER")).map(u => u.id);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }), whisper: owners,
      content: `<div class="wh-roll-result"><div class="roll-header">🔥 Возвышенная Икона Тзинча — ${esc(a.name)}</div>
        <div class="roll-threshold">Одно варп-пламя за бой: командир выбирает, кто его несёт (он сам или чемпион).</div>
        <button type="button" class="wh-flame-pick-btn" data-actor-uuid="${esc(a.uuid)}">Выбрать носителя пламени</button></div>` });
  }
}

/** Нургл, начало Хода: тест T+0 (без переброса) — +1 Рана, не выше ½ максимума (окр.▼). */
export async function nurgleIconTurnStart(actor) {
  if (!actor?.isOwner || !nurgleIconHealNeeded(actor)) return;
  if (exaltedIconGiftNow(actor) !== "nurgle") return;
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const t = await rollConditionCharTest(actor, "t", 0);
  const cur = Number(actor.system?.wounds?.value) || 0;
  const cap = nurgleIconHealCap(actor);
  const { healActor } = await import("./heal-target.mjs");
  const r = t.success && cur < cap ? await healActor(actor, 1, { supernatural: true }) : { applied: 0, pariahNote: "" };
  const after = Number(actor.system?.wounds?.value) || 0;   // Рана могла уйти в Отрицательные, а не в value
  const { postTestCard, rollStatLine, outcomeHtml } = await import("../helpers/test-card.mjs");
  await postTestCard(actor, {
    icon: "🪰 ", title: `Возвышенная Икона (Нургл) — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "T+0", base: t.base, parts: t.parts, threshold: t.eff, rv: t.rv }),
    outcome: t.success ? outcomeHtml(true, `Успех — +${r.applied} Рана (${cur} → ${after}, не выше ${cap})${r.pariahNote ? ` ${esc(r.pariahNote)}` : ""}`) : outcomeHtml(false, "Провал — Раны не восстановлены")
  }, { rolls: t.roll ? [t.roll] : [] });
}

/** Кнопка предмета: посвятить икону Богу. */
export async function dedicateExaltedIcon(item) {
  if (!item?.isOwner) return "Посвятить икону может её владелец или МИ.";
  const cur = item.flags?.[NS]?.[EXALTED_ICON_GOD_FLAG] ?? "";
  const options = [`<option value="">— Бог Покровительства несущего —</option>`,
    ...ICON_GODS.map(g => `<option value="${g}" ${g === cur ? "selected" : ""}>${ICON_GOD_LABELS[g]}</option>`)].join("");
  const god = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${item.name}: посвящение` },
    content: `<div class="atk-dlg-row"><label>Бог иконы:</label><select name="god">${options}</select></div>`,
    ok: { label: "Посвятить", callback: (event, button) => button.form.elements.god.value }
  }).catch(() => null);
  if (god === null || god === undefined) return true;
  await item.setFlag(NS, EXALTED_ICON_GOD_FLAG, god);
  ui.notifications?.info(`${item.name}: ${god ? `посвящена — ${ICON_GOD_LABELS[god]}` : "Бог — по Покровительству несущего"}.`);
  return null;
}
