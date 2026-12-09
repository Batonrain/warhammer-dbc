// module/combat/glacial-carapace.mjs — Ледниковый Панцирь на акторе. Правила — rules/glacial-carapace.mjs.
import { CARAPACE_FLAG, carapaceOf } from "../rules/glacial-carapace.mjs";

const NS = "warhammer-dbc";

export const setCarapace = (actor, data) => actor.setFlag(NS, CARAPACE_FLAG, data);

/** Панцирь теряет AP; при нуле рассыпается (глыба Коцита отпускает пленника). Строка для карточки. */
export async function loseCarapaceAp(actor, amount = 1) {
  const c = carapaceOf(actor);
  if (!c) return "";
  const ap = Math.max(0, Number(c.ap) - amount);
  if (ap > 0) { await actor.setFlag(NS, CARAPACE_FLAG, { ...c, ap }); return `Ледяной панцирь: осталось ${ap} AP.`; }
  await actor.unsetFlag(NS, CARAPACE_FLAG);
  if (c.cocytus) { const { releasePsyBinding } = await import("./psy-tails.mjs"); await releasePsyBinding(actor, c.itemUuid); }
  return c.cocytus ? "Ледяная глыба разбита — пленник свободен." : "Ледяной панцирь разбит.";
}
