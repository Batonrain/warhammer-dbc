// module/rules/psychic-choir.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Путь «Психический Хор» (книга стр. 291, core-5 п.8). Хормейстер за
//  ментальное полудействие связывает согласных псайкеров-Хористов в радиусе
//  W.b м; за каждого — +1 к бPR, но суммарный бPR не выше P.b +1 за каждый
//  уровень Forbidden Lore (Warp) выше +0. Хористы не манифестируют и не
//  поддерживают, пока связаны. Связь — флаг Хормейстера { members: [uuid] }
//  (ставит sheets/tabs/psychic.mjs при касте с Путём, снимает каст без него).
//  Разрыв связи по потере сознания/дистанции W.b×5 и развеивание сил на
//  «хоровом» бPR — сверяет стол. Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { warpLoreRank } from "./sacrifice.mjs";

export const CHOIR_FLAG = "psychicChoir";
const ABOVE = { knows: 0, trained: 1, veteran: 2, expert: 3 };

/** Потолок бPR Хормейстера: P.b + уровни Forbidden Lore (Warp) выше +0. */
export function choirCap(actor) {
  const pb = Number(actor?.system?.characteristics?.per?.bonus) || 0;
  return pb + (ABOVE[warpLoreRank(actor)] ?? 0);
}

/** Сколько бPR даёт Хор из n Хористов (не выше потолка). */
export function choirBonus(actor, n) {
  const bpr = Number(actor?.system?.psyker?.rating) || 0;
  return Math.max(0, Math.min(Math.max(0, Number(n) || 0), choirCap(actor) - bpr));
}

/** Хормейстер, с которым связан актор (тогда ему манифестировать нельзя), или null. */
export function choirBlocksManifest(actor, masters) {
  if (!actor?.uuid) return null;
  return (masters ?? []).find(m => m !== actor && (m?.getFlag?.("warhammer-dbc", CHOIR_FLAG)?.members ?? []).includes(actor.uuid)) ?? null;
}
