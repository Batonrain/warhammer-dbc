// module/combat/sacrifice.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Путь «Жертва» — Foundry-обвязка к rules/sacrifice.mjs (книга стр. 291,
//  core-5 п.8). prepareSacrifice — тест подготовки Forbidden Lore (Warp)+0:
//  Успехи ложатся флагом актора и тратятся ОДНИМ кастом с этим Путём
//  (sheets/tabs/psychic.mjs::executePsychotest). Сколько Ходов жертва истекает
//  кровью (T.b жертвы) и было ли ритуальное убийство — сверяет стол.
// ════════════════════════════════════════════════════════════════════════════

import { SACRIFICE_FLAG, warpLoreRank, sacrificeEprBonus } from "../rules/sacrifice.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";

/** Подготовленная жертва: { deg } или null. */
export function sacrificePrep(actor) {
  const f = actor?.getFlag?.(NS, SACRIFICE_FLAG);
  return f && Number(f.deg) > 0 ? f : null;
}

/**
 * Тест подготовки жертвы (1d5 минут, Forbidden Lore (Warp)+0). Успех — флаг
 * с числом Успехов; провал — флага нет. Возвращает Успехи (0 — провал/нет Навыка).
 */
export async function prepareSacrifice(actor) {
  const rank = warpLoreRank(actor);
  if (!rank) { ui.notifications?.warn(`${actor.name}: нет Навыка Forbidden Lore (Warp) — подготовить жертву нельзя.`); return 0; }
  const int = Number(actor.system?.characteristics?.int?.total) || 0;
  const mods = collectTestMods(actor, { kind: "skill", skill: "forbiddenLore", char: "int" });
  const threshold = int + (SKILL_RANKS[rank]?.bonus ?? 0) + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const minutes = await new Roll("1d5").evaluate();
  const ok = roll.total <= threshold;
  const deg = ok ? Math.floor((threshold - roll.total) / 10) + 1 : 0;
  if (ok) await actor.setFlag(NS, SACRIFICE_FLAG, { deg });
  else await actor.unsetFlag?.(NS, SACRIFICE_FLAG);
  await postTestCard(actor, {
    title: `Подготовка жертвы — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Forbidden Lore (Warp)", base: int, parts: mods.parts.map(esc), threshold, rv: roll.total }),
    outcome: ok
      ? `<span class="roll-success">Успех — ${deg} ст.: жертва готова (${minutes.total} мин). После ритуального убийства (полное действие) в течение T.b жертвы Ходов — +${sacrificeEprBonus(actor, deg)} эPR одному касту с Путём «Жертва».</span>`
      : `<span class="roll-failure">Провал — подготовка не удалась (${minutes.total} мин).</span>`
  }, { rolls: [roll, minutes] });
  return deg;
}
