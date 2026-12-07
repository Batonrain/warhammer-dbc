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
import {
  heldExaltedIcon, exaltedIconGiftGod, exaltedIconRules, nurgleIconHealNeeded, nurgleIconHealCap,
  tzeentchFlameEligible, ICON_GODS, ICON_GOD_LABELS, EXALTED_ICON_GOD_FLAG, TZEENTCH_FLAME_DIE, TZEENTCH_USED_FLAG,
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

/**
 * Тзинч: варп-пламя к первой попавшей атаке (раз за бой). null — не положено.
 * @returns {Promise<{total:number, roll:Roll, subordinates:number}|null>}
 */
export async function rollTzeentchFlame(attacker) {
  const god = exaltedIconGiftNow(attacker);
  if (god !== "tzeentch") return null;
  const own = subordinatesOnScene(attacker);
  const firstAvailable = isCapabilityAvailable(attacker, TZEENTCH_USED_FLAG, "battle");
  if (!tzeentchFlameEligible(god, attacker, { subordinates: own, firstAvailable })) return null;
  // Чемпион — подчинённые его командира; командир — свои.
  const cUuid = attacker.getFlag?.(NS, "commandedBy")?.uuid;
  const cDoc = !own && cUuid ? globalThis.fromUuidSync?.(cUuid) : null;
  const subordinates = own || subordinatesOnScene(cDoc?.actor ?? cDoc);
  const roll = await new Roll(`${TZEENTCH_FLAME_DIE} + ${subordinates}`).evaluate();
  if (attacker.isOwner) await markCapabilityUsed(attacker, TZEENTCH_USED_FLAG, "battle");
  return { total: roll.total, roll, subordinates };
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
  if (!item?.isOwner) return "Посвятить икону может её владелец или Мастер.";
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
