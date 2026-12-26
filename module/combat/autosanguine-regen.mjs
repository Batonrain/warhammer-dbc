// module/combat/autosanguine-regen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Автосангвина (core стр. 264): «регенерирует 1 Рану раз в 8 часов»;
//  Poor.Q — 24 ч, Good.Q — 1 ч, Best.Q — 10 минут (Аудит 06.12, пачка 2).
//  Тот же банк секунд, что у Физиологии Громилы (rules/ogryn-regen.mjs), но
//  срок на Рану один при любом уровне ранения. Время — часы Состояний
//  (combat/condition-clock.mjs, прокрутка Календаря).
//  shortcut: боевые Раунды банк не пополняют (Best.Q — 120 Раундов на Рану);
//  добавить в hooks.mjs::updateCombat рядом с ogrynRegenCombatRound, если попросят.
// ════════════════════════════════════════════════════════════════════════════

import { ogrynRegenStep } from "../rules/ogryn-regen.mjs";
import { isImplantActive } from "../rules/item-gates.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { withWoundLock } from "../rules/wounds.mjs";

const NS = "warhammer-dbc";
export const AUTOSANGUINE_BANK_FLAG = "autosanguineBank";
export const AUTOSANGUINE_PERIOD = Object.freeze({ poor: 86400, common: 28800, good: 3600, best: 600 });

/** Работающая Автосангвина актора, или null. */
export function autosanguineOf(actor) {
  return [...(actor?.items ?? [])].find(i => i?.type === "implant" && itemHasName(i, "Autosanguine") && isImplantActive(i)) ?? null;
}

/** Обработчик часов Состояний: отрезок (from, to] Календаря. @returns сколько Ран восстановлено */
export function autosanguineRegenClock(actor, range) {
  // Чтение Ран и запись — в очереди Ран (аудит 25.12, порция 3, п.7).
  return withWoundLock(actor, () => autosanguineRegenClockNow(actor, range));
}

async function autosanguineRegenClockNow(actor, range) {
  const implant = autosanguineOf(actor);
  if (!implant) return 0;
  const period = AUTOSANGUINE_PERIOD[implant.system?.quality] ?? AUTOSANGUINE_PERIOD.common;
  return bankRegenNow(actor, range, { period, flag: AUTOSANGUINE_BANK_FLAG, title: "Автосангвина" });
}

/**
 * Банк секунд «1 Рана за period» по Календарю: остаток копится во флаге flag, карточка — title.
 * Общий для Автосангвины и Саркофага Дредноута. Вызывать внутри withWoundLock.
 */
export async function bankRegenNow(actor, { from, to }, { period, flag, title }) {
  const seconds = Number(to) - Number(from);
  if (!actor?.system?.wounds || !(seconds > 0)) return 0;
  const bank = Number(actor.getFlag?.(NS, flag)) || 0;
  const res = ogrynRegenStep(actor.system, bank, seconds, () => period);
  const patch = {};
  if (res.bank !== bank) patch[`flags.${NS}.${flag}`] = res.bank;
  if (res.healed > 0) {
    patch["system.wounds.value"] = res.wounds.value;
    patch["system.wounds.critical"] = res.wounds.critical;
  }
  if (!Object.keys(patch).length) return 0;
  await actor.update(patch);
  if (res.healed > 0) {
    const rollMode = actor.hasPlayerOwner ? game.settings.get("core", "rollMode") : "gmroll";
    await ChatMessage.create(ChatMessage.applyRollMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("heart", "#ff8a8a")}${esc(actor.name)} — ${esc(title)}</div>
        <div class="roll-threshold">Регенерация за прошедшее время: <b>+${res.healed}</b> ${res.healed === 1 ? "Рана" : "Ран"}.</div>
      </div>`
    }, rollMode));
  }
  return res.healed;
}

export const SARCOPHAGUS_BANK_FLAG = "sarcophagusRegenBank";
/** Книга Машин стр. 57: «Восстанавливает 1 Рану каждые 10 минут» — системой жизнеобеспечения саркофага. */
export const SARCOPHAGUS_REGEN_PERIOD = 600;

/** Обработчик часов Состояний: заключённый в Саркофаг лечится и вне машины — система жизнеобеспечения при нём. */
export function sarcophagusRegenClock(actor, range) {
  if (!actor?.system?.sarcophagusInterred) return 0;
  return withWoundLock(actor, () => bankRegenNow(actor, range,
    { period: SARCOPHAGUS_REGEN_PERIOD, flag: SARCOPHAGUS_BANK_FLAG, title: "Саркофаг Дредноута" }));
}
