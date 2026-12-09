// module/regions/aura-ward.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Щит против психической ауры — Корона Красной Бронзы (стр. 241; сверка
//  Основной книги, пачка 3, хвост 04.12.2026, 3-core-6b3c).
//
//  «Срабатывает только от варп-оружия и психосил, даже тех, что не наносят
//  урон, включая также эффекты аур… Если персонаж находится в психической
//  ауре, он бросает на щит когда в неё входит и в начале Хода псайкера, что
//  поддерживает её».
//
//  Как это ложится на ауры (regions/auras.mjs::sweepAurasOnScene):
//  • «вошёл» — источник психоауры впервые попал в want носителя (не был выдан
//    и не погашен). Тогда бросок щита: успех — эффект не выдаётся и запоминается
//    в флаге «погашено» до начала Хода псайкера; провал — выдаётся как обычно.
//  • «начало Хода псайкера» — для носителей щита снимаем погашенное этим
//    псайкером и его уже выданные эффекты, и прогон аур бросает заново.
//  • вышел из ауры — отметка «погашено» стирается: новый вход — новый бросок.
//  Пересчёт аур идёт на каждый шаг токена, поэтому бросок — только на смену
//  «не задет → задет», не на каждый прогон.
// ═══════════════════════════════════════════════════════════════════════════

import { psyAuraWardShield } from "../rules/shield-gates.mjs";

const NS = "warhammer-dbc";
/** [{src, caster}] — психоауры, эффект которых щит погасил до Хода псайкера. */
export const AURA_WARD_FLAG = "auraWardBlocked";
/** Метка выданного аурой предмета: чья психосила его дала. */
export const AURA_CASTER_FLAG = "auraCaster";

/** Записи «погашено» актора (массив; ключи-uuid с точками во флаге не держим). */
export function auraWardBlocks(actor) {
  const v = actor?.getFlag?.(NS, AURA_WARD_FLAG) ?? actor?.flags?.[NS]?.[AURA_WARD_FLAG];
  return Array.isArray(v) ? v.filter(b => b?.src) : [];
}

/** Оставить только записи источников, которые ещё в want (вышел — забыли). */
export function pruneWardBlocks(blocks, want) {
  return blocks.filter(b => want.has(b.src));
}

/** Снять записи погашенного этим псайкером (начало его Хода). */
export function dropWardBlocksOf(blocks, casterUuid) {
  return blocks.filter(b => b.caster !== casterUuid);
}

/**
 * Решить для носителя, какие НОВЫЕ психоисточники щит гасит. Вызывается из
 * прогона аур один раз на актора. `fresh` — дескрипторы источников из want,
 * которых у актора нет среди выданных.
 * @param {Actor} actor
 * @param {object[]} fresh   дескрипторы (psychic:true учитываются, прочие — нет)
 * @param {Set<string>} want
 * @param {(actor, shield, label) => Promise<boolean>} roll  бросок щита
 * @returns {Promise<Set<string>>} источники, эффект которых не выдавать
 */
export async function auraWardSweep(actor, fresh, want, roll) {
  const before = auraWardBlocks(actor);
  let blocks = pruneWardBlocks(before, want);
  const stopped = new Set(blocks.map(b => b.src));
  const shield = psyAuraWardShield(actor);
  if (shield) {
    for (const d of fresh) {
      if (!d?.psychic || stopped.has(d.sourceItemUuid)) continue;
      if (await roll(actor, shield, d.label ?? "")) {
        stopped.add(d.sourceItemUuid);
        blocks = [...blocks, { src: d.sourceItemUuid, caster: d.casterUuid ?? "" }];
      }
    }
  }
  if (blocks.length !== before.length || blocks.some((b, i) => b.src !== before[i]?.src)) {
    await actor.setFlag?.(NS, AURA_WARD_FLAG, blocks);
  }
  return stopped;
}

/**
 * Начало Хода псайкера: у носителей щита на сцене снять погашенное им и
 * выданное его аурами — следующий прогон аур бросит щит заново.
 * @returns {Promise<boolean>} true — что-то снято, нужен прогон аур.
 */
export async function auraWardTurnStart(scene, casterUuid) {
  if (!scene || !casterUuid) return false;
  let touched = false;
  const seen = new Set();
  for (const t of scene.tokens?.contents ?? []) {
    const actor = t.actor;
    if (!actor || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    if (!psyAuraWardShield(actor)) continue;
    const blocks = auraWardBlocks(actor);
    const kept = dropWardBlocksOf(blocks, casterUuid);
    if (kept.length !== blocks.length) { await actor.setFlag(NS, AURA_WARD_FLAG, kept); touched = true; }
    const granted = [...(actor.items ?? [])].filter(i => i.getFlag?.(NS, AURA_CASTER_FLAG) === casterUuid).map(i => i.id);
    if (granted.length) { await actor.deleteEmbeddedDocuments("Item", granted); touched = true; }
  }
  return touched;
}
