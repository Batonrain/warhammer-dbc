// module/combat/logis-phase2.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чудеса Логис в игре (core стр. 386–388; правила — rules/logis-phase2.mjs).
//
//  - registerLogisPhase2Hooks: брошенный тест тратит метки Рутины и Логарифма
//    по своему объекту (карточка теста — на клиенте её автора);
//  - logisRerollOptions: пункты меню карточки (hooks.mjs) — Ясность на своём
//    тесте, Пророчество на своём тесте против цели и на тесте цели против жреца;
//  - clairvoyanceDefence: Ясновидение — Уклонение/Парирование тестом
//    Logic(I)+10×ЛД по последней карточке атаки этой цели.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "../rules/predicates.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";
import { DEFENCE_TEST_FLAG } from "../rules/defence-reroll.mjs";
import { LOGIS_CARD_SKIP, LOGIS_KEEP_LOGARITHM, logisCardTarget, logisCountFor, logisProphecyOf, logisSpentFlags } from "../rules/logis-phase2.mjs";
import { cardOnceUsed, runCardOnce } from "./card-once.mjs";
import { esc } from "../helpers/utils.mjs";
import { updateOrRelay } from "./command-state.mjs";

const NS = "warhammer-dbc";
export const LOGIS_PROPHECY_ROUND = "tech.logisProphecy.reroll";
export const LOGIS_CLARITY_ONCE = "logisClarityTried";

const techPower = (actor, en, ru) =>
  [...(actor?.items ?? [])].find(i => i?.type === "techPower" && (itemHasName(i, en) || itemHasName(i, ru)));

/** Снять метки, сработавшие на тест по объекту. */
export async function spendLogisMarks(actor, uuid, { defence = false } = {}) {
  if (!actor || !uuid) return;
  const keys = logisSpentFlags(actor, uuid, { defence });
  if (!keys.length) return;
  if (actor.isOwner) for (const k of keys) await actor.unsetFlag(NS, k);
  else await updateOrRelay(actor, Object.fromEntries(keys.map(k => [`flags.${NS}.-=${k}`, null])));
}

/** Карточка теста: Порог и бросок d100. */
export function isLogisTestCard(message) {
  return /wh-roll-result/.test(message?.content ?? "") && /Порог/.test(message?.content ?? "")
    && (message?.rolls ?? []).some(r => /d100/i.test(r?.formula ?? ""));
}

export function registerLogisPhase2Hooks() {
  Hooks.on("createChatMessage", (message, _opts, userId) => {
    if (userId !== game.user?.id) return;
    const flags = message.flags?.[NS] ?? {};
    if (flags[LOGIS_CARD_SKIP] || !isLogisTestCard(message)) return;
    const actor = ChatMessage.getSpeakerActor?.(message.speaker);
    if (!actor) return;
    const uuid = logisCardTarget(flags) || [...(game.user?.targets ?? [])][0]?.actor?.uuid || actor.uuid;
    spendLogisMarks(actor, uuid, { defence: !!(flags[DEFENCE_TEST_FLAG] || flags[LOGIS_KEEP_LOGARITHM]) });
  });
}

/** Жрецы пользователя, чьё Пророчество держит фокус на actor. */
function prophetsOver(actor) {
  const all = new Map();
  for (const a of [...(game.actors ?? []), ...(globalThis.canvas?.tokens?.placeables ?? []).map(t => t.actor)]) if (a) all.set(a.uuid, a);
  return [...all.values()].filter(a => a.isOwner && logisProphecyOf(a)?.targetUuid === actor.uuid);
}

/**
 * Пункты «переброс Логис» для карточки теста actor.
 * rerolled — атака этой карточки уже переброшена.
 * @returns {Array<{label:string, forced?:boolean, pay:() => Promise<boolean>}>}
 */
export function logisRerollOptions(message, actor, { rerolled = false } = {}) {
  const flags = message?.flags?.[NS] ?? {};
  if (!actor || rerolled || flags[LOGIS_CARD_SKIP] || !isLogisTestCard(message)) return [];
  // Карточка чужого броска (выделенный токен как «бросавший») меню Логис не получает.
  if (ChatMessage.getSpeakerActor?.(message.speaker)?.uuid !== actor.uuid || !actor.isOwner) return [];
  const out = [];
  const target = logisCardTarget(flags);
  const defence = flags[DEFENCE_TEST_FLAG];

  // Ясность: «после любого теста… одна попытка на тест», нужны ЛД объекта теста.
  const clarity = techPower(actor, "Logis Clarity", "Логис Ясность");
  const object = target || actor.uuid;
  if (clarity && !cardOnceUsed(message, LOGIS_CLARITY_ONCE) && logisCountFor(actor, object) > 0 && !(defence && (defence.passed || defence.rerolled))) {
    out.push({ label: "Переброс — Логис Ясность (−1 ЛД, тест Logic)", pay: async () => {
      let res = null;
      const { activateTechMiracle } = await import("../sheets/tabs/tech.mjs");
      await runCardOnce(message, LOGIS_CLARITY_ONCE, async () => {
        res = await activateTechMiracle(actor, clarity, { logisTargetUuid: object });
        return !!res;
      }, "Ясность на этот тест уже пробовали.");
      return !!res?.success;
    } });
  }

  // Пророчество: «раз в Раунд перебросить один тест, совершенный против цели, или заставить цель перебросить тест против себя».
  const throttled = priest => async () => {
    if (!isThrottleReady(priest, LOGIS_PROPHECY_ROUND, "round")) { ui.notifications?.warn("Логис Пророчество в этом Раунде уже использовано."); return false; }
    await markThrottleUsed(priest, LOGIS_PROPHECY_ROUND, "round");
    return true;
  };
  if (defence?.rerolled) return out;
  const own = logisProphecyOf(actor);
  if (own && target === own.targetUuid && !defence?.passed && isThrottleReady(actor, LOGIS_PROPHECY_ROUND, "round"))
    out.push({ label: "Переброс — Логис Пророчество (раз в Раунд)", pay: throttled(actor) });
  for (const p of target ? prophetsOver(actor) : []) {
    if (p.uuid !== target || !isThrottleReady(p, LOGIS_PROPHECY_ROUND, "round")) continue;
    if (defence?.passed && defence.kind !== "dodge") continue;
    out.push({ label: `Заставить перебросить — Логис Пророчество: ${p.name} (раз в Раунд)`, forced: true, pay: throttled(p) });
  }
  return out;
}

/** Последняя карточка атаки attackerUuid с живыми кнопками защиты: { dodge, parry, baseKey } (dataset) или null. */
export function lastAttackCard(attackerUuid, messages = game.messages?.contents ?? []) {
  for (const m of [...messages].reverse().slice(0, 40)) {
    const html = m?.content ?? "";
    if (!html.includes("wh-dodge-btn") && !html.includes("wh-parry-btn")) continue;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const find = sel => [...doc.querySelectorAll(sel)].find(b => !b.disabled && b.dataset.attackerUuid === attackerUuid);
    const dodge = find(".wh-dodge-btn"), parry = find(".wh-parry-btn:not([data-bodyguard-uuid]):not([data-anointed]):not([data-chomper])");
    if (dodge || parry) return { dodge: dodge ? { ...dodge.dataset } : null, parry: parry ? { ...parry.dataset } : null,
      baseKey: m.flags?.[NS]?.attack?.opts?.baseKey || "" };
  }
  return null;
}

/**
 * Ясновидение: «считается Уклонением или Парированием (по выбору) со всеми бонусами и штрафами».
 * @returns {Promise<?boolean>} null — карточки атаки нет (чудо идёт обычным тестом), false — отмена, true — защита брошена
 */
export async function clairvoyanceDefence(actor, item, { attacker, total, n, pay }) {
  const card = lastAttackCard(attacker.uuid);
  if (!card) return null;
  const kind = await foundry.applications.api.DialogV2.wait({
    window: { title: `${item.name} — ${actor.name}` },
    content: `<p>Атака «${esc(attacker.name)}»: тест Logic(I)+10×${n} ЛД = <b>${total}</b> считается…</p>`,
    buttons: [
      ...(card.dodge ? [{ action: "dodge", label: "Уклонением", default: true }] : []),
      ...(card.parry ? [{ action: "parry", label: "Парированием", default: !card.dodge }] : []),
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  }).catch(() => null);
  if (kind !== "dodge" && kind !== "parry") return false;
  // Реакции нет — ⚙ не тратим.
  const { canSpendReaction } = await import("./action-economy.mjs");
  if (!canSpendReaction(actor, { forDefense: true, attackId: card[kind].attackId || "", against: attacker })) {
    ui.notifications?.warn(`«${item.name}»: нет Реакции.`);
    return false;
  }
  await pay();
  const { _performDodge, _performParry } = await import("./defense.mjs");
  const ds = card[kind];
  const clairvoyance = { total, label: `Ясновидение: ЛД ${n}×10` };
  const common = { extraMod: parseInt(ds.extraMod || "0"), hitsCount: parseInt(ds.hitsCount || "1"), attackerUuid: ds.attackerUuid || "",
    burst: ds.burst === "1", attackerIsHorde: ds.attackerIsHorde === "1", attackId: ds.attackId || "",
    evadeCost: parseInt(ds.evadeCost || "1"), clairvoyance };
  if (kind === "dodge") await _performDodge(actor, { ...common, forcedReroll: ds.forceReroll || "", isMelee: ds.melee === "1", itemUuid: ds.itemUuid || "", grappleAttack: ds.grapple === "1" });
  else await _performParry(actor, { ...common, isMelee: ds.melee !== "0", attackerWeaponUuid: ds.attackerWeaponUuid || "", attackBaseKey: card.baseKey });
  return true;
}
