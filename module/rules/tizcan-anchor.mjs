// module/rules/tizcan-anchor.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тизканский Якорь (core стр. 261, «Инструменты») — чистые правила.
//  «В радиусе 1 км от якоря связанные и несвязанные псайкеры не вызывают
//  Феномены на дублях при манифестации в обычном режиме, но если они пытаются
//  манифестировать психосилу в усиленном режиме, они должны сначала пройти тест
//  W–30: при Провале они должны либо поменять режим на обычный, либо не
//  манифестировать силу вовсе, потеряв потраченные на нее действия впустую.
//  Якорь никак не действует на демонических псайкеров и чернокнижников.
//  Poor.Q: дубль «99» все еще вызывает Феномены.»
//
//  Якорь — предмет-инструмент с флагом tizcanAnchor, включён — tizcanAnchorOn
//  (кнопка предмета; Good/Best — кто вправе переключать, решает стол). Стоит у
//  носителя [допущение, как у Хрустального Шпиля]. Best.Q «настроить на
//  существо» — за ГМом.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";

export const ANCHOR_FLAG = "tizcanAnchor";
export const ANCHOR_ON_FLAG = "tizcanAnchorOn";
export const ANCHOR_RADIUS = 1000;
export const ANCHOR_PUSH_MOD = -30;

const NS = "warhammer-dbc";

/** Якорь включён. */
export function anchorActive(item) {
  return !!item?.flags?.[NS]?.[ANCHOR_FLAG] && !!item?.flags?.[NS]?.[ANCHOR_ON_FLAG];
}

/**
 * Якорь на псайкера не действует: «связанные и несвязанные» — только эти Природы
 * Дара (Демонический дар и прочие — мимо), а также демоны (Черта Daemonic) и
 * чернокнижники (Dark Arts).
 */
export function anchorExempt(actor) {
  const cls = String(actor?.system?.psyker?.class || "bound");
  if (cls !== "bound" && cls !== "unbound") return true;
  return [...(actor?.items ?? [])].some(i => i?.type === "trait"
    && (itemHasName(i, "Daemonic") || itemHasName(i, "Dark Arts")));
}

/** Из нескольких якорей в силе — лучший (не Poor, если такой есть). */
export function strongestAnchor(items) {
  const list = [...(items ?? [])].filter(anchorActive);
  return list.find(i => i.system?.quality !== "poor") ?? list[0] ?? null;
}

/**
 * Гасит ли якорь Феномен этого броска. Только Обычный режим: Феномены «на
 * дублях» (и 99) не случаются; у Poor 99 всё ещё вызывает.
 */
export function anchorSuppressesPhenomena(anchor, { mode, rv }) {
  if (!anchor || mode !== "normal") return false;
  return !(anchor.system?.quality === "poor" && Number(rv) === 99);
}
