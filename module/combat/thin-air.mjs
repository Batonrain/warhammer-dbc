// module/combat/thin-air.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Удушье в разреженной атмосфере (core-11 п.1.3, Основная книга,
//  «Опасности» стр. 484): «В зависимости от нехватки кислорода или избытка
//  углекислого газа в атмосфере (по усмотрению ГМа) персонаж должен через
//  определенные периоды времени делать тесты Т с модификатором по усмотрению
//  ГМа, или получает Провалы урона во все Характеристики, который можно
//  снимать отдыхом, но не во время активных действий».
//
//  Не путать с Состоянием «Удушье» из главы «Раны» (combat/condition-ticks.mjs —
//  умирание без воздуха вовсе). Здесь воздух есть, но его мало: сцена с
//  отметкой «мало кислорода» (env.lowOxygen), модификатор и частоту вводит ГМ
//  (env.oxygenMod/oxygenFreq) — тот же приём, что Холод (combat/
//  temperature-hazard.mjs). Кнопку в виджете Окружения верстает роль UI.
//
//  Урон — обычный урон в Характеристики (восстанавливается отдыхом, 1 в час);
//  «не во время активных действий» — забота стола, отдельного счёта нет.
// ════════════════════════════════════════════════════════════════════════════

import { isWorldTimeCooldownReady } from "../rules/cooldown.mjs";
import { readEnvForScene, currentScene } from "../constants/scene-nexus.mjs";
import { tempHazardIntervalSeconds } from "../rules/temperature-hazard.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { applyCharDamage } from "./char-damage.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { isImmuneToCondition } from "../rules/condition-guards.mjs";
import { isItemActive } from "../apps/effects.mjs";

const FLAG = "warhammer-dbc";
const TEST_AT_FLAG = "thinAirTestAt";
/** «во все Характеристики» — все, кроме Бесчестия. */
export const THIN_AIR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

/** Не дышит — тест не нужен (иммунитет к Удушью: пузырь воздуха, Саркофаг…). */
export function breathesAir(actor) {
  return !isImmuneToCondition(actor, "suffocating", isItemActive);
}

/**
 * Тест T+модификатор ГМа; провал — Провалы урона во все Характеристики.
 * @returns {Promise<?{success:boolean, deg:number}>}
 */
export async function rollThinAirTest(actor) {
  if (!actor) return null;
  const env = readEnvForScene(currentScene());
  if (!env.lowOxygen) { ui.notifications?.info("На сцене не отмечено «мало кислорода» — тест не нужен."); return null; }
  if (!breathesAir(actor)) { ui.notifications?.info(`${actor.name}: не нуждается в воздухе — тест не нужен.`); return null; }
  const interval = env.oxygenFreq ? tempHazardIntervalSeconds(env.oxygenFreq) : 0;
  if (interval == null) { ui.notifications?.warn(`Удушье: неизвестная частота «${env.oxygenFreq}».`); return null; }
  if (interval > 0 && !isWorldTimeCooldownReady(actor, TEST_AT_FLAG, interval)) {
    ui.notifications?.warn("Удушье: ещё не время для следующего теста.");
    return null;
  }

  const gm = Math.round(Number(env.oxygenMod) || 0);
  const ruleMods = collectTestMods(actor, { kind: "skill", char: "t" });
  const t = Number(actor.system?.characteristics?.t?.total) || 0;
  const threshold = t + gm + ruleMods.total;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, threshold);
  await actor.update({ [`flags.${FLAG}.${TEST_AT_FLAG}`]: game.time?.worldTime ?? 0 });

  const lost = [];
  let died = false;
  if (!success) {
    for (const k of THIN_AIR_KEYS) {
      const r = await applyCharDamage(actor, k, deg, { cause: "suffocating" });
      if (r.applied) lost.push(`${CHARACTERISTICS[k]?.abbr ?? k} −${r.applied}`);
      if (r.died) { died = true; break; }
    }
  }
  await postTestCard(actor, {
    icon: rollIcon("warn", "#9fd8ff"),
    title: `Мало кислорода — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "T", base: t, parts: [`${gm >= 0 ? "+" : ""}${gm} модификатор ГМа`, ...ruleMods.parts].map(esc), threshold, rv: roll.total }),
    outcome: success
      ? `<span class="roll-success">Успех</span>`
      : `<span class="roll-failure">Провал (${deg}) — урон во все Характеристики: ${esc(lost.join(", ") || "—")}${died ? " — умирает" : ""}</span>
         <div class="roll-threshold" style="font-size:0.85em;">Снимается отдыхом, но не во время активных действий.</div>`
  }, { rolls: [roll] });
  return { success, deg };
}
