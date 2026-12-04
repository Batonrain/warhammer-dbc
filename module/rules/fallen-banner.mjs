// module/rules/fallen-banner.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Падший Штандарт (снаряжение, core стр. 243; справка Аудита «Снаряжение» С-3б):
//  «Если его носит персонаж, что имеет Покровительство Нургла, он и все остальные
//  Нурглиты в радиусе W.b м получают +1 SPD и могут в начале Хода пройти тест на
//  Т+0, чтобы снять 1 Усталости. Все остальные персонажи в этом радиусе получают
//  –1 SPD и должны в начале Хода пройти тест на Т+0, или получить 1 Усталости».
//  Poor.Q — не-нурглиты −2 SPD и −10 к тесту Т; Good.Q — нурглиты +2 SPD и +10;
//  Best.Q — и то, и другое.
//
//  Радиус — аура носителя (запись kind:"aura" штандарта, «wp» = W.b, только при
//  Покровительстве Нургла носителя): всем в радиусе, и ему самому, выдаётся
//  Черта-метка «Под Падшим Штандартом» (packs-src/traits). Метка наследует
//  Качество штандарта (regions/auras.mjs → flags.auraQuality); её записи
//  «Движение» с условиями «Покровитель»/«Качество» дают ±SPD. Тест в начале
//  Хода — combat/fallen-banner.mjs по плану отсюда.
// ════════════════════════════════════════════════════════════════════════════

import { actorPatronKey } from "./talent-targets.mjs";

const NS = "warhammer-dbc";
export const FALLEN_BANNER_MARK_FLAG = "fallenBannerMark";

/** Метки штандарта на акторе (по одной на каждый штандарт, в чьём радиусе он стоит). */
export function fallenBannerMarksOf(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.flags?.[NS]?.[FALLEN_BANNER_MARK_FLAG]);
}

const qualityOf = mark => mark?.flags?.[NS]?.auraQuality || "common";

/**
 * Тест Т в начале Хода (null — нечего бросать). Нурглит бросает, только если есть
 * Усталость (тест «может» и без провала ничего не стоит); прочие — всегда.
 * Несколько штандартов: модификатор лучший для нурглита и худший для прочих
 * (книга сложение не описывает; второй штандарт не даёт второго теста).
 * @returns {{nurglite:boolean, mod:number}|null}
 */
export function fallenBannerTurnPlan(actor) {
  const marks = fallenBannerMarksOf(actor);
  if (!marks.length) return null;
  const nurglite = actorPatronKey(actor) === "nurgle";
  if (nurglite) {
    if (!((Number(actor?.system?.fatigue?.value) || 0) > 0)) return null;
    const mod = Math.max(...marks.map(m => ["good", "best"].includes(qualityOf(m)) ? 10 : 0));
    return { nurglite, mod };
  }
  const mod = Math.min(...marks.map(m => ["poor", "best"].includes(qualityOf(m)) ? -10 : 0));
  return { nurglite, mod };
}
