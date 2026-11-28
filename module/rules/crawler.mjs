// module/rules/crawler.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Crawler / Ползун (Трейт, core-12-m п.9): «Бег или Натиск можно совершать
//  только раз в 2 Раунда». Метка на акторе — бой и Раунд последнего Бега или
//  Натиска (flags.warhammer-dbc.crawlerMoveAt = { combatId, round }). Вне боя
//  Раунды не считаются — ограничения нет. Тот же запрет нужен Дыханию Нургла
//  (core-11, «не чаще раза в 2 Хода») — у болезни это пока текст.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

export const CRAWLER_FLAG = "crawlerMoveAt";

/** Есть ли у актора Трейт Crawler. */
export function isCrawler(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, "Crawler"));
}

/**
 * Почему Бег/Натиск сейчас нельзя: строка или "".
 * @param {{id?:string, round?:number, started?:boolean}|null} combat
 */
export function crawlerMoveBan(actor, combat = globalThis.game?.combat) {
  if (!isCrawler(actor) || !combat?.started) return "";
  const last = actor?.getFlag?.("warhammer-dbc", CRAWLER_FLAG);
  if (!last || last.combatId !== combat.id) return "";
  if ((Number(combat.round) || 0) - (Number(last.round) || 0) < 2) return "Ползун: Бег или Натиск — только раз в 2 Раунда.";
  return "";
}

/** Отметить Бег/Натиск Ползуна в текущем Раунде. */
export async function markCrawlerMove(actor, combat = globalThis.game?.combat) {
  if (!isCrawler(actor) || !combat?.started || !actor?.setFlag) return;
  await actor.setFlag("warhammer-dbc", CRAWLER_FLAG, { combatId: combat.id, round: Number(combat.round) || 0 });
}
