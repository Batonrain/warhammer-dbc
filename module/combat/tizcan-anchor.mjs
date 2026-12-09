// module/combat/tizcan-anchor.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тизканский Якорь (core стр. 261) — Foundry-обвязка. Правила —
//  rules/tizcan-anchor.mjs. Здесь: какой якорь держит Варп над псайкером
//  (включённый у любого токена сцены в 1 км, свой — всегда) и гейт Усиленного
//  режима — тест W−30 и выбор при Провале (sheets/tabs/psychic.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { anchorExempt, strongestAnchor, ANCHOR_RADIUS, ANCHOR_PUSH_MOD } from "../rules/tizcan-anchor.mjs";

/** Якорь, под которым манифестирует актор, или null (нет / демонический псайкер / чернокнижник). */
export function anchorOver(actor) {
  if (!actor || anchorExempt(actor)) return null;
  const items = [...(actor.items ?? [])];
  const scene = globalThis.canvas?.scene;
  const mine = actor.getActiveTokens?.(false, true)?.[0];
  if (scene && mine) for (const t of scene.tokens ?? []) {
    if (!t.actor || t.actor === actor || t === mine) continue;
    if (tokenDocDistance(mine, t, scene.grid) > ANCHOR_RADIUS) continue;
    items.push(...(t.actor.items ?? []));
  }
  return strongestAnchor(items);
}

/**
 * Гейт Усиленного режима под Якорем: тест W−30. Провал — окно: Обычный режим
 * или отказ от манифестации (действие потрачено — платит вызывающий).
 * @returns {Promise<"push"|"normal"|"cancel">}
 */
export async function anchorPushGate(actor, anchor) {
  const { rollConditionCharTest } = await import("./condition-ticks.mjs");
  const { postTestCard, rollStatLine, outcomeHtml } = await import("../helpers/test-card.mjs");
  const t = await rollConditionCharTest(actor, "wp", ANCHOR_PUSH_MOD);
  await postTestCard(actor, {
    icon: rollIcon("warp", "#8fd0ff"),
    title: `Тизканский Якорь: Усиленный режим — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "W−30", base: t.base, parts: [`Якорь ${ANCHOR_PUSH_MOD}`, ...t.parts], threshold: t.eff, rv: t.rv }),
    outcome: outcomeHtml(t.success, t.success ? "Варп поддаётся — Усиленный режим разрешён." : "Якорь держит Варп — Усиленный режим не выходит.")
  }, { rolls: [t.roll] });
  if (t.success) return "push";
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Тизканский Якорь — ${anchor?.name ?? ""}` },
    content: `<p>Тест W−30 провален. Сменить режим на <b>Обычный</b> или не манифестировать силу вовсе (потраченное действие пропадёт)?</p>`,
    buttons: [
      { action: "normal", label: "Обычный режим", default: true },
      { action: "cancel", label: "Не манифестировать" }
    ],
    rejectClose: false
  });
  return choice === "normal" ? "normal" : "cancel";
}
