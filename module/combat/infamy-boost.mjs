// module/combat/infamy-boost.mjs
// ════════════════════════════════════════════════════════════════════════════
//  УСИЛЕНИЕ ДО БРОСКА — Foundry-сторона rules/infamy-boost.mjs (core-10 п.3).
//  infamyBoostRowHtml(actor) — строка «Усиление» для окон теста и атаки
//  (макет одобрен Сергеем 28.11.2026); spendInfamyBoost(actor, n) — списание
//  в момент броска: сначала временный запас, потом пул (spendFromInfamyPool).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { patronBlocksInfamyAbility } from "../rules/patron-infamy.mjs";
import { infamyBoostNotes } from "../rules/infamy-fail-success.mjs";
import { tempInfamyAmount } from "../rules/temp-infamy.mjs";
import { usesInfamyBoostField, infamyBoostBonus, infamyBoostOptions, INFAMY_BOOST_STEP } from "../rules/infamy-boost.mjs";

/** Доступно Очков на Усиление: пул + временный запас. */
export function infamyBoostPool(actor) {
  return Math.max(0, Number(actor?.system?.fate?.value) || 0) + tempInfamyAmount(actor);
}

/** Что окно предлагает: запрет покровителя, варианты числа Очков, пояснения. null — персонаж платит не Бесчестием. */
export function infamyBoostOffer(actor) {
  if (!usesInfamyBoostField(actor)) return null;
  const ban = patronBlocksInfamyAbility(actor, "boost");
  return { ban, counts: infamyBoostOptions(ban ? 0 : infamyBoostPool(actor)),
    notes: ban ? [] : infamyBoostNotes(flag => hasRuleFlag(actor, flag)) };
}

/** Строка окна. "" — персонаж платит не Бесчестием. */
export function infamyBoostRowHtml(actor) {
  const offer = infamyBoostOffer(actor);
  if (!offer) return "";
  const { ban, counts, notes } = offer;
  const opts = counts.map(n => `<option value="${n}">${n ? `${n} (+${n * INFAMY_BOOST_STEP})` : "—"}</option>`).join("");
  return `<div class="roll-dlg-row infamy-boost-row">
      <label>Усиление: Очки Бесчестия (+${INFAMY_BOOST_STEP} за каждое)</label>
      <select id="infamy-boost" name="infamyBoost" ${ban ? `disabled title="${esc(ban)}"` : ""}>${opts}</select>
    </div>${notes.length ? `<div class="roll-dlg-note infamy-boost-notes">${notes.map(esc).join("<br>")}</div>` : ""}`;
}

/** Сколько выбрано в форме окна. */
export const readInfamyBoost = form => Math.max(0, parseInt(form?.querySelector?.("#infamy-boost")?.value) || 0);

/** Надбавка к модификатору окна (для живого Порога). */
export const infamyBoostModOf = form => infamyBoostBonus(readInfamyBoost(form));

/**
 * Списать n Очков на Усиление. null — не хватило (бросок не идёт).
 * @returns {Promise<{bonus:number, poolValue:number}|null>}
 */
export async function spendInfamyBoost(actor, n, { test = null } = {}) {
  const count = Math.max(0, Math.trunc(Number(n) || 0));
  if (!count) return { bonus: 0, poolValue: Number(actor?.system?.fate?.value) || 0 };
  const ban = patronBlocksInfamyAbility(actor, "boost");
  if (ban) { ui.notifications?.warn(ban); return null; }
  const { spendFromInfamyPool } = await import("../apps/infamy-points.mjs");
  const r = await spendFromInfamyPool(actor, count, "system.fate.value", { test });
  if (!r) return null;
  await actor.update({ "system.fate.value": r.poolValue });
  return { bonus: infamyBoostBonus(count), poolValue: r.poolValue };
}
