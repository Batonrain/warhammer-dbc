// module/combat/pact-traits.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кнопки оставшихся Черт Пакта: Испивающий Души (Вампир), Каменное
//  Сердце (Когитор). Арифметика — rules/pact-traits.mjs.
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { gainResource } from "../apps/resource-pools.mjs";
import { setDeceased } from "../sheets/tabs/body.mjs";
import { fatigueChangeFields } from "../sheets/tabs/conditions.mjs";
import { healActor } from "./heal-target.mjs";
import { healCharDamage } from "./char-damage.mjs";
import { performCritHeal } from "./crit-penalties.mjs";
import { charLossTotal } from "../rules/char-loss.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { vampireStage } from "../rules/vampire-thirst.mjs";
import {
  SOUL_DRUNK_FLAG, HEART_SHOT_PENALTY, SOUL_DRINKER_OPTIONS, hasSoulDrinker, hasHeartOfStone, soulDrinkerGains
} from "../rules/pact-traits.mjs";
import { NS, CANCEL, firstTarget, writeOrWarn, askChoice, cultCard, rollCultTest } from "./cult-common.mjs";

/** «Восстановить до 4×W.b урона в Характеристики»: сначала самые пострадавшие. */
async function drinkCharHeal(actor, points) {
  let left = points;
  const done = [];
  const keys = Object.keys(actor.system?.characteristics ?? {})
    .map(k => [k, charLossTotal(actor.system, k)]).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
  for (const [k] of keys) {
    if (left <= 0) break;
    const n = await healCharDamage(actor, k, left);
    if (n) { left -= n; done.push(`${CHARACTERISTICS[k]?.abbr ?? k} +${n}`); }
  }
  return done.length ? `Восстановлен урон Характеристик: <b>${done.join(", ")}</b> (запас ${points}).` : "Урона в Характеристики нет.";
}

/** Испивающий Души: укус опустил W жертвы (T) до 0 — Жажда +½W.b и один эффект. */
export async function useSoulDrinker(actor) {
  if (!hasSoulDrinker(actor)) return ui.notifications.warn("⚠️ Нет Черты Испивающий Души.");
  const victim = firstTarget();
  if (!victim || victim === actor) return ui.notifications.warn("⚠️ Испивающий Души: выберите жертву укуса (T на токене).");
  const g = soulDrinkerGains(victim.system?.characteristics?.wp?.bonus);
  // Стадия 3: «2 эффекта Испивания Души или 1 эффект дважды».
  const picks = [];
  for (let i = 0, n = vampireStage(actor) >= 3 ? 2 : 1; i < n; i++) {
    const pick = await askChoice("Испивающий Души", n > 1 ? `Эффект ${i + 1} из ${n}:` : "Эффект:", SOUL_DRINKER_OPTIONS.map(o => ({ value: o.key, label: o.label })),
      { hint: `Укус опустил W «${esc(victim.name)}» до 0: жертва умирает, Жажда +${g.thirst} (½W.b, окр.▲).` });
    if (!pick) break;
    picks.push(pick);
  }
  if (!picks.length) return CANCEL;
  const lines = [`«${esc(victim.name)}» мёртв — часть его души слилась с Вампиром: воскресить нельзя, пока Вампир жив; демон изгоняется ослабленным.`];
  if (game.user?.isGM || victim.isOwner) {
    await setDeceased(victim, true);
    await victim.update({ [`flags.${NS}.${SOUL_DRUNK_FLAG}`]: actor.uuid });
  } else lines.push("Смерть жертвы отметит ГМ.");
  const t = await gainResource(actor, "thirst", g.thirst, { silent: true });
  lines.push(`Жажда +${g.thirst}${t ? `: ${t.after} / ${t.max}` : ""}.`);
  for (const pick of picks) switch (pick) {
    case "heal": {
      const res = await healActor(actor, g.heal, { healer: actor, supernatural: true });
      lines.push(`Восстановлено до <b>${g.heal}</b> Ран.${res.pariahNote ? ` ${res.pariahNote}` : ""}`);
      break;
    }
    case "crits": {
      const f = fatigueChangeFields(actor, 0);
      await actor.update({ ...f.fields, "system.wounds.critical": 0 });
      for (const scope of ["firstAid", "care"]) await performCritHeal(actor, scope);
      lines.push("Усталость и Критические Эффекты сняты (потерянные конечности — нет).");
      break;
    }
    case "chars": lines.push(await drinkCharHeal(actor, g.charHeal)); break;
    default: lines.push(`${esc(SOUL_DRINKER_OPTIONS.find(o => o.key === pick)?.label ?? "")} — W.b жертвы ${g.traits}.`);
  }
  await cultCard(actor, "Испивающий Души", lines, { icon: "🩸" });
  return false;
}

/**
 * Каменное Сердце: враг (T) пытается понять, куда бить — комбинированный
 * For.Lore(Heresy)−10 и For.Lore(Warp)−20. Успех — враг знает: Избирательная
 * атака в сердце −40.
 */
export async function heartOfStoneInsight(actor) {
  if (!hasHeartOfStone(actor)) return ui.notifications.warn("⚠️ Нет Черты Каменное Сердце.");
  const enemy = firstTarget();
  if (!enemy || enemy === actor) return ui.notifications.warn("⚠️ Каменное Сердце: выберите врага, который разгадывает (T на токене).");
  const r = await rollCultTest(enemy, {
    title: `Каменное Сердце — разгадать ${actor.name}`, icon: "🫀",
    tests: [{ group: "forbiddenLore", spec: "heresy", specLabel: "Heresy", mod: -10 }, { group: "forbiddenLore", spec: "warp", specLabel: "Warp", mod: -20 }],
    success: `душа в сердце — бить Избирательно в сердце (${HEART_SHOT_PENALTY})`, failure: "загадка не разгадана"
  });
  if (r.success) await writeOrWarn(enemy, { [`flags.${NS}.heartOfStoneKnown.${actor.id}`]: true }, "отметку «знает про сердце»");
  return false;
}
