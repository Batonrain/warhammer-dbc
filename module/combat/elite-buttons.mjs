// module/combat/elite-buttons.mjs
// Кнопки Талантов Элитных архетипов, которым хватает уже готовых пулов листа
// (Реакции, Очки Бесчестия) и нет своей системы. Каждая функция — одна книжная
// фраза; имена Талантов — литералами в hasItemNamed (их ищет
// tools/capability-reachability.mjs).

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { hasItemNamed } from "../rules/req-atom.mjs";
import { changeActorInfamy } from "../apps/infamy-points.mjs";
import { livingFoeTokens, tokensPerceivedBy } from "./perception-scene.mjs";

/**
 * Mortido / Мортидо (Моритат): «В начале своего Хода, если в его поле зрения
 * есть противники, может потратить все свои Реакции, чтобы восстановить одно
 * ранее потраченное Очко Бесчестия».
 */
export async function useMortido(actor) {
  if (!actor || !hasItemNamed(actor, "Mortido", ["talent"])) return ui.notifications.warn("⚠️ У актора нет Таланта Мортидо.");
  const r = actor.system?.reactions ?? {};
  const total = (Number(r.value) || 0) + (Number(r.defenseValue) || 0);
  if (total <= 0) return ui.notifications.warn("⚠️ Реакций не осталось — тратить нечего.");
  // shortcut: проверяется «сейчас его Ход», а не «самое начало Хода» — момент внутри Хода решает стол.
  const combat = globalThis.game?.combat;
  if (combat?.started && combat.combatant?.actor?.uuid !== actor.uuid) return ui.notifications.warn("⚠️ Мортидо — только в начале своего Хода.");
  const me = actor.getActiveTokens?.(false, true)?.[0];
  const sceneChecked = !!me && !!globalThis.canvas?.ready;
  if (sceneChecked && !tokensPerceivedBy(me, livingFoeTokens(me, actor)).length) return ui.notifications.warn("⚠️ В поле зрения нет противников.");
  const res = await changeActorInfamy(actor, 1);
  if (!res.changed) return ui.notifications.warn("⚠️ Очки Бесчестия и так полны.");
  await actor.update({ "system.reactions.value": 0, "system.reactions.defenseValue": 0 });
  await postTestCard(actor, {
    icon: "💀", title: `Мортидо — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Все Реакции (${total}) потрачены: восстановлено 1 Очко Бесчестия (${res.before} → ${res.after}).${sceneChecked ? "" : " Враги в поле зрения — за столом (нет токена на сцене)."}</div>`]
  }, { sound: false });
}
