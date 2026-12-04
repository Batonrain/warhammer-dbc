// module/combat/shock-death.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тест «смерть от шока» (Критический Эффект): «Цель должна пройти тест на T+0,
//  или умереть от шока» — 11 строк critical-tables.mjs, плюс C/Торс 9 «…или умирает
//  от остановки сердца». Правило МИРА, а не Таланта: кнопка (crit-effect-parser.mjs::
//  shockDeathButtonHtml) стоит под текстом эффекта у ЛЮБОГО персонажа.
//
//  Почему раньше его не было: textAssertsDeath намеренно не ловит условную смерть —
//  «Констатировать смерть» по такой строке была бы враньём (crit-effect-parser.mjs,
//  шапка textAssertsDeath). Теперь у условной смерти своя кнопка, и приговор выносит
//  бросок, а не строка текста.
//
//  Провал убивает тем же путём, каким система уже убивает от Состояний —
//  condition-death.mjs::killByCondition (флаг deceased, статус «Повержен», выбывание
//  из очереди Ходов; Божественная Защита смерть не допускает). Причина не пишется:
//  смерть от попадания — Чудесное Спасение откатывает урон (rules/death-save.mjs).
//
//  Крепкий Орешек («перебрасывает тесты на Кровотечение и смерть от шока»): два
//  броска d100, засчитывается лучший (меньший) — как Преимущество.
// ════════════════════════════════════════════════════════════════════════════

import { rollResilienceTest } from "./resilience-test.mjs";
import { killByCondition } from "./condition-death.mjs";
import { runCardOnce } from "./card-once.mjs";
import { conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { hasResilienceTalent } from "../rules/resilience-talents.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { CAST_OUT_OF_DEATH_CAPABILITY } from "../rules/cast-out-of-death.mjs";

/**
 * Тест «Кровотечение» Критического Эффекта (3-edc4 п.18): «Цель должна пройти
 * тест на T+0, или получить Кровотечение». Крепкий Орешек перебрасывает (лучший
 * из двух), провал накладывает Кровотечение через общую точку наложения
 * (иммунитет цели учитывается). Раз на карточку.
 */
export async function rollBleedingTest(actor, { char = "t", mod = 0, message = null } = {}) {
  if (!actor) return false;
  const run = async () => {
    const dieHard = hasResilienceTalent(actor, "dieHard");
    const test = await rollResilienceTest(actor, char, {
      title: "Критический Эффект: Кровотечение", mod, charLabel: char.toUpperCase(),
      reroll: dieHard ? DIE_HARD_REROLL : null,
      successText: "Успех — кровь удалось сдержать",
      failText: "Провал — Кровотечение"
    });
    if (!test.success) {
      const fields = conditionApplyFields("bleeding", null, actor);
      if (Object.keys(fields).length) await actor.update(fields);
    }
    return true;
  };
  return message
    ? runCardOnce(message, "bleedTestRolled", run, "Тест Кровотечения с этой карточки уже брошен.", { persist: false })
    : run();
}

/** Двойной бросок Крепкого Орешка: лучший (меньший) из двух. */
export const DIE_HARD_REROLL = { rolls: 2, mode: "keepBest", label: "Крепкий Орешек" };

/**
 * Бросить тест «смерть от шока».
 * @param {Actor} actor
 * @param {{char?:string, mod?:number, cause?:string, message?:ChatMessage}} o
 *   message — карточка Критического Эффекта: тест раз на карточку
 * @returns {Promise<boolean>} true — тест брошен
 */
export async function rollShockDeath(actor, { char = "t", mod = 0, cause = "шока", message = null } = {}) {
  if (!actor) return false;
  const run = async () => {
    // Изгнанный из Смерти: умереть от Критического Эффекта не может — тест ничего не решает.
    if (hasRuleFlag(actor, CAST_OUT_OF_DEATH_CAPABILITY)) {
      ui.notifications?.info(`${actor.name}: Изгнанный из Смерти — от Критического Эффекта не умирает.`);
      return false;
    }
    // Неумирающий (core-12-m п.9): смерть от Критического Эффекта — отсрочка, а не смерть сразу.
    const und = await import("./undying.mjs");
    const undying = und.hasUndying(actor);
    const dieHard = hasResilienceTalent(actor, "dieHard");
    const test = await rollResilienceTest(actor, char, {
      title: `Смерть от ${cause}`, mod, charLabel: char.toUpperCase(),
      reroll: dieHard ? DIE_HARD_REROLL : null,
      successText: "Успех — персонаж выжил",
      failText: undying && !actor.getFlag?.("warhammer-dbc", und.UNDYING_FLAG) ? `Провал — Неумирающий: без сознания на 1d5 Раундов` : `Провал — смерть от ${cause}`
    });
    if (!test.success) {
      // Уже умирает — повторный смертельный крит убивает, как «Констатировать смерть».
      if (undying && !actor.getFlag?.("warhammer-dbc", und.UNDYING_FLAG)) await und.startUndyingDeath(actor);
      else await killByCondition(actor, null);
    }
    return true;
  };
  return message
    ? runCardOnce(message, "shockDeathRolled", run, "Тест «смерть от шока» с этой карточки уже брошен.", { persist: false })
    : run();
}
