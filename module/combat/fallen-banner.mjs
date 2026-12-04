// module/combat/fallen-banner.mjs
// Падший Штандарт (core стр. 243): тест Т в начале Хода стоящего под штандартом —
// нурглит снимает 1 Усталости, прочие при провале получают 1 Усталости.
// Смысл и план броска — rules/fallen-banner.mjs; бросок и карточка — здесь.

import { fallenBannerTurnPlan } from "../rules/fallen-banner.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { addFatigue } from "../sheets/tabs/conditions.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

/** Начало Хода актора (hooks.mjs, тот же такт, что Вакуум). */
export async function processFallenBannerTurnStart(actor) {
  const plan = fallenBannerTurnPlan(actor);
  if (!plan) return;
  const t = await rollConditionCharTest(actor, "t", plan.mod);
  let text;
  if (plan.nurglite) {
    if (t.success) {
      const cur = Number(actor.system?.fatigue?.value) || 0;
      await actor.update({ "system.fatigue.value": Math.max(0, cur - 1) });
      text = outcomeHtml(true, "Успех — снята 1 Усталость");
    } else text = outcomeHtml(false, "Провал — Усталость не снята");
  } else if (t.success) text = outcomeHtml(true, "Успех — штандарт не сломил");
  else {
    await addFatigue(actor, 1, { external: true });
    text = outcomeHtml(false, "Провал — +1 Усталость");
  }
  const sign = plan.mod > 0 ? `+${plan.mod}` : plan.mod < 0 ? String(plan.mod) : "+0";
  await postTestCard(actor, {
    icon: rollIcon("warp", "#7a8f3a"),
    title: `Падший Штандарт — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: `T${sign}`, base: t.base, parts: t.parts, threshold: t.eff, rv: t.rv }),
    outcome: text
  }, { rolls: [t.roll] });
}
