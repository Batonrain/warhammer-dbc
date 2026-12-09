// module/rules/no-lord-nor-servant.mjs
// «Ни Владыка, Ни Слуга» (Моритат, 596-r6): «Не может использовать Короткие и
// Детальные Команды и Брифинг, но всё ещё может использовать Командное
// Присутствие». Чистая логика: отказ — строка причины, иначе "".
import { itemHasName } from "./predicates.mjs";

const isNoLord = i => i?.type === "trait" && itemHasName(i, "No Lord, Nor Servant");

/** Почему этот актор не может отдать Команду этого вида ("" — может). kind: presence|short|detail|briefing. */
export function noLordCommandBlock(actor, kind) {
  if (kind === "presence" || !actor) return "";
  if (![...(actor.items ?? [])].some(isNoLord)) return "";
  const what = kind === "briefing" ? "Брифинг" : kind === "detail" ? "Детальные Команды" : "Короткие Команды";
  return `${actor.name}: «Ни Владыка, Ни Слуга» — ${what} ${kind === "briefing" ? "недоступен" : "недоступны"} (Командное Присутствие — можно).`;
}
