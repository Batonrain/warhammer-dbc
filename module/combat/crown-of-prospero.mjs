// module/combat/crown-of-prospero.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Корона Просперо (снаряжение, core стр. 251; справка Аудита «Снаряжение» С-3):
//  «Если её носит персонаж, что имеет Покровительство Тзинча, при вызове
//  Феномена или Прорыва он может бросить 1d100, и на 1-81 он игнорирует его
//  эффекты, но все остальные персонажи получают их сполна, но на 99 он вызывает
//  ещё один Феномен».
//
//  Бросок идёт сам — книга даёт его без цены, и игроку он всегда выгоден, кроме
//  99 (книга так и задумала риск). Строка — на карточке манифестации
//  (sheets/tabs/psychic.mjs) и провала ритуала (apps/ritual-cast.mjs), сразу
//  под Феноменом/Прорывом. Корона — надетый
//  предмет с flags.warhammer-dbc.crownOfProspero.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { actorPatronKey } from "../rules/talent-targets.mjs";
import { getPhenomenon, getPeril } from "../constants/psyker-tables.mjs";
import { phenCardFx } from "./psy-phen-fx.mjs";
import { rollPeril } from "./rubric-sorcerer.mjs";

export const CROWN_IGNORE_MAX = 81;
export const CROWN_EXTRA_ON = 99;

/** Исход броска Короны: «ignore» (1–81), «extra» (99), иначе «none». */
export function crownOutcome(d100) {
  const v = Number(d100) || 0;
  if (v >= 1 && v <= CROWN_IGNORE_MAX) return "ignore";
  return v === CROWN_EXTRA_ON ? "extra" : "none";
}

/** Надета Корона и Покровитель — Тзинч. */
export function crownApplies(actor, isActive = () => true) {
  if (actorPatronKey(actor) !== "tzeentch") return null;
  return [...(actor?.items ?? [])].find(i => i?.flags?.["warhammer-dbc"]?.crownOfProspero && isActive(i)) ?? null;
}

/**
 * Строка Короны для карточки манифестации или ритуала (пусто — Короны нет).
 * @param {object[]} allRolls  броски карточки (сюда же кладутся броски Короны)
 * @param {number} [options.phenMod]  модификатор ещё одного Феномена — тот же, что у первого
 */
export async function crownOfProsperoHtml(actor, allRolls = [], { isActive = () => true, phenMod = 0, daemonicNature = false } = {}) {
  const crown = crownApplies(actor, isActive);
  if (!crown) return "";
  const roll = await new Roll("1d100").evaluate();
  allRolls.push(roll);
  const out = crownOutcome(roll.total);
  let text = `👑 ${esc(crown.name)}: 1d100 = <b>${roll.total}</b> — `;
  if (out === "ignore") text += `${esc(actor.name)} игнорирует эффекты Феномена/Прорыва; все остальные получают их сполна.`;
  else if (out === "none") text += "эффекты действуют и на носителя.";
  else {
    const extra = await new Roll(phenMod ? `1d100 + ${phenMod}` : "1d100").evaluate();
    allRolls.push(extra);
    const phen = getPhenomenon(extra.total);
    text += `ещё один Феномен (бросок ${extra.total}): <b>${esc(phen.label)}</b> — ${phen.text}${phenCardFx(actor, phen, { daemonicNature })}`;
    if (phen.peril) {
      const { total, note } = await rollPeril(actor, allRolls);
      const peril = getPeril(total);
      text += ` Прорыв (бросок ${total})${note}: <b>${esc(peril.label)}</b> — ${peril.text}${phenCardFx(actor, peril, { peril: true })}`;
    }
  }
  return `<div class="roll-threshold" style="font-size:0.9em;">${text}</div>`;
}
