// module/rules/glacial-carapace.mjs — Ледниковый Панцирь (core стр. 353–354), чистые правила.
// +PR AP на всё тело; пробившая панцирь атака R/I/X снимает 1 AP; Flame, Crippling, Concussive и Snare
// гасятся ценой 1 AP каждое. Глыба Коцита — тот же панцирь с удвоенным AP, но свои Snare/Crippling держит.

const NS = "warhammer-dbc";
export const CARAPACE_FLAG = "glacialCarapace";
export const CARAPACE_NULLIFIES = Object.freeze(["flame", "crippling", "concussive", "snare"]);
const CHIPS = Object.freeze(["rending", "impact", "blast"]);

/** { ap, itemUuid, cocytus } или null. */
export function carapaceOf(actor) {
  const f = actor?.flags?.[NS]?.[CARAPACE_FLAG];
  return f && Number(f.ap) > 0 ? f : null;
}

/** Снимает ли это пробитие 1 AP панциря. */
export const carapaceChipped = (actor, { damageType, breached }) => !!carapaceOf(actor) && !!breached && CHIPS.includes(damageType);

/** Гасит ли панцирь свойство; itemUuid — сила-источник (свои Snare/Crippling Коцита не гасит). */
export function carapaceNullifies(actor, propKey, itemUuid = "") {
  const c = carapaceOf(actor);
  if (!c || !CARAPACE_NULLIFIES.includes(propKey)) return false;
  return !(c.cocytus && itemUuid && c.itemUuid === itemUuid);
}
