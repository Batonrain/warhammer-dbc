// module/combat/runic-weaves.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Рунические вязи, срабатывающие в бою (core-9, книга «VI. Мистика», стр. 433–434).
//  Правила — rules/runic-weave.mjs; здесь броски и запись в чужого актора
//  (через ГМа, combat/gm-relay.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { CROWN_OF_THORNS_KEY, CROWN_OF_THORNS_DAMAGE, crownOfThornsTriggers } from "../rules/runic-weave.mjs";

/**
 * Корона Шипов: псайкер проиграл встречный тест на W носителю вязи —
 * 1d10 непоглощаемого X Dmg ему в голову. Возвращает строку для карточки
 * сравнения ("" — не сработала).
 * @param {Actor} wearer  носитель вязи (отвечающая сторона)
 * @param {Actor|null} caster  псайкер (инициатор)
 * @param {{psychic:boolean, charKey:string, winner:string|null}} ctx
 */
export async function crownOfThornsRetaliation(wearer, caster, ctx) {
  if (!caster || !crownOfThornsTriggers(ctx) || !hasRuleFlag(wearer, CROWN_OF_THORNS_KEY)) return "";
  const roll = await new Roll(CROWN_OF_THORNS_DAMAGE).evaluate();
  const { writeToTarget } = await import("./gm-relay.mjs");
  const ok = await writeToTarget(caster, { kind: "crownOfThorns", amount: roll.total }, wearer);
  return `<div class="roll-threshold">${rollIcon("burst", "#ff6b6b")}Корона Шипов: <b>${esc(caster.name)}</b> получает `
    + `<b>${roll.total}</b> (${CROWN_OF_THORNS_DAMAGE}) непоглощаемого X Dmg в голову`
    + `${ok ? "" : " — записать некому (нет Мастера), спишите вручную"}.</div>`;
}
