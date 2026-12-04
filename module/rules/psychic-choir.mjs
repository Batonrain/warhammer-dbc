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

/**
 * Кто из Хористов выпадает из связи (стр. 291): «держится, пока Хормейстер или
 * Хорист не … потеряет сознание или расстояние от Хормейстера до Хориста не
 * превысит W.b (Хормейстера) ×5м». Хормейстер без сознания — рвётся вся связь.
 * @param {object} p
 * @param {boolean} p.masterDown  Хормейстер без сознания
 * @param {number}  p.masterWb    W.b Хормейстера
 * @param {Array<{uuid:string, down:boolean, distance:number|null}>} p.members
 * @returns {{keep:string[], broken:string[]}}
 */
export function choirBreaks({ masterDown = false, masterWb = 0, members = [] } = {}) {
  const limit = Math.max(0, Number(masterWb) || 0) * 5;
  const keep = [], broken = [];
  for (const m of members) {
    const far = m.distance != null && Number(m.distance) > limit;
    (masterDown || m.down || far ? broken : keep).push(m.uuid);
  }
  return { keep, broken };
}

/** Силы, манифестированные Хором на большем бPR, чем остался: «немедленно развеиваются». */
export function choirPowersToDispel(powers, newBonus) {
  const nb = Math.max(0, Number(newBonus) || 0);
  return (powers ?? []).filter(p => p?.system?.isSustained
    && Number(p?.flags?.["warhammer-dbc"]?.choirCastBonus) > nb);
}
