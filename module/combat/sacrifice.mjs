// module/combat/sacrifice.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Путь «Жертва» — Foundry-обвязка к rules/sacrifice.mjs (книга стр. 291,
//  core-5 п.8). prepareSacrifice — тест подготовки Forbidden Lore (Warp)+0:
//  Успехи ложатся флагом актора и тратятся ОДНИМ кастом с этим Путём
//  (sheets/tabs/psychic.mjs::executePsychotest). Сколько Ходов жертва истекает
//  кровью (T.b жертвы) и было ли ритуальное убийство — сверяет стол.
// ════════════════════════════════════════════════════════════════════════════

import { SACRIFICE_FLAG, warpLoreRank, sacrificeEprBonus, sacrificeWindow, sacrificeExpired } from "../rules/sacrifice.mjs";
import { isEncounterActive, hasActionEconomy, isOwnTurn, spendActionPoints } from "./action-economy.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

const NS = "warhammer-dbc";

/** Подготовленная жертва: { deg } или null. */
export function sacrificePrep(actor) {
  const f = actor?.getFlag?.(NS, SACRIFICE_FLAG);
  return f && Number(f.deg) > 0 ? f : null;
}

/** Текущий момент для срока жертвы: Раунд боя или worldTime. */
function nowStamp() {
  const c = globalThis.game?.combat;
  return { round: c?.started ? Number(c.round) || 0 : null, worldTime: globalThis.game?.time?.worldTime ?? 0 };
}

/**
 * Ритуальное убийство подготовленной жертвы (стр. 291): «полное действие». Жертва —
 * выцеленная фишка (её T.b задаёт срок); в бою в свой Ход списывает 2 ОД.
 * @returns {Promise<boolean>} убита ли
 */
export async function ritualKill(actor) {
  const prep = sacrificePrep(actor);
  if (!prep) return false;
  const victim = [...(globalThis.game?.user?.targets ?? [])][0]?.actor ?? null;
  if (!victim) { ui.notifications?.warn("Выцельте жертву — по её T.b считается срок."); return false; }
  if (isEncounterActive() && hasActionEconomy(actor) && isOwnTurn(actor)
      && !(await spendActionPoints(actor, 2, { physical: true }))) {
    ui.notifications?.warn(`${actor.name}: ритуальное убийство — полное действие, ОД не хватает.`);
    return false;
  }
  const victimTb = Number(victim.system?.characteristics?.t?.bonus) || 0;
  const killed = sacrificeWindow({ victimTb, ...nowStamp() });
  await actor.setFlag(NS, SACRIFICE_FLAG, { ...prep, killed, victim: victim.name });
  await postTestCard(actor, {
    title: `Ритуальное убийство — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Жертва «${esc(victim.name)}» истекает кровью: ${victimTb} Ход(ов) (T.b) — один каст с Путём «Жертва» получит +${sacrificeEprBonus(actor, prep.deg)} эPR.</div>`]
  }, { sound: false });
  return true;
}

/** Убита и срок не вышел. Истёк — флаг снимается. */
export async function sacrificeReady(actor) {
  const prep = sacrificePrep(actor);
  if (!prep?.killed) return false;
  if (!sacrificeExpired(prep.killed, nowStamp())) return true;
  await actor.unsetFlag?.(NS, SACRIFICE_FLAG);
  ui.notifications?.warn(`${actor.name}: жертва «${prep.victim ?? ""}» истекла кровью — срок Пути «Жертва» вышел.`);
  return false;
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
  const tOut = testOutcome(roll.total, threshold);
  const ok = tOut.success;
  const deg = ok ? tOut.deg : 0;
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
