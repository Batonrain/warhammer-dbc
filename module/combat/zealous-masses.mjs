// module/combat/zealous-masses.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фанатичные Толпы (Иерофант, core стр. 114): «Пока эта Орда находится в Ярости,
//  она игнорирует весь урон в Магнитуду, полученный с конца своего предыдущего
//  Хода, и отображает его только в конце своего текущего Хода».
//  Метка Ярости — флаг zealousRage (combat/hierophant.mjs::useZealousMasses),
//  отложенное — zealousDeferred. Применяют конец Хода Орды и конец боя.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const ZEALOUS_RAGE = "zealousRage";
export const ZEALOUS_DEFERRED = "zealousDeferred";
const flagOf = (horde, key) => horde?.getFlag?.(NS, key) ?? horde?.flags?.[NS]?.[key];

/** Орда в Ярости Фанатичных Толп в этом бою. */
export const zealousRaging = (horde, combat = globalThis.game?.combat) =>
  !!combat?.started && flagOf(horde, ZEALOUS_RAGE) === combat.id;

/** Отложить потерю Магнитуды. */
export async function deferMagnitudeLoss(horde, loss, { psychological = false } = {}) {
  const cur = flagOf(horde, ZEALOUS_DEFERRED) ?? {};
  await horde.setFlag(NS, ZEALOUS_DEFERRED, {
    loss: (Number(cur.loss) || 0) + loss,
    psych: (Number(cur.psych) || 0) + (psychological ? loss : 0)
  });
}

/** Применить отложенное (конец Хода Орды, конец боя). */
export async function applyDeferredMagnitude(horde) {
  const d = flagOf(horde, ZEALOUS_DEFERRED);
  if (!d) return 0;
  await horde.unsetFlag(NS, ZEALOUS_DEFERRED);
  const loss = Number(d.loss) || 0;
  if (!loss) return 0;
  const before = Math.max(0, Number(horde.system?.magnitude?.value) || 0);
  const after = Math.max(0, before - loss);
  const update = { "system.magnitude.value": after };
  if (d.psych) update["system.psychDamage"] = (Number(horde.system?.psychDamage) || 0) + Number(d.psych);
  await horde.update(update);
  const { addRoundDamage } = await import("./horde-damage.mjs");
  await addRoundDamage(horde, loss);
  const { lockIfCrossedHalf } = await import("./horde-psych.mjs");
  await lockIfCrossedHalf(horde, before, after);
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(horde, {
    icon: "🔥", title: `Фанатичные Толпы — ${esc(horde.name)}`,
    lines: [`<div class="roll-threshold">Отложенный урон: Магнитуда <b>${before} → ${after}</b> (−${loss}).</div>`]
  }, { sound: false });
  return loss;
}

/** Конец боя: отложенное применяется, Ярость кончилась. */
export async function clearZealousMasses(combat) {
  for (const c of combat?.combatants ?? []) {
    const a = c?.actor;
    if (a?.type !== "horde") continue;
    await applyDeferredMagnitude(a);
    if (flagOf(a, ZEALOUS_RAGE) === combat.id) await a.unsetFlag(NS, ZEALOUS_RAGE);
  }
}
