// module/sheets/armor-figure.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Блок «БРОНЯ И ПОГЛОЩЕНИЕ» на вкладке Бой — схема тела (макет UI 04.12,
//  задача task-1c72, одобрен Сергеем). Только подготовка данных для шаблона:
//  клетки по частям тела (броня, T.b, итог) и кнопки укрытия.
//
//  Укрытие (system.cover, wdbc-qkua): ap — ручное AP укрытия, шесть флагов —
//  какие части прикрыты; ни одна не отмечена — укрытие общее (прикрыто всё).
//  В Поглощение листа укрытие не входит (добавляется при попадании), поэтому
//  итог клетки с укрытием = Поглощение + AP укрытия — то же, что получит
//  попадание без зоны Укрытия на сцене.
// ════════════════════════════════════════════════════════════════════════════

/** Порядок и подписи: голова — ряд рук и корпуса — ноги. */
export const ARMOR_FIGURE_ROWS = Object.freeze([
  [["head", "Голова"]],
  [["leftArm", "Л. рука"], ["body", "Корпус"], ["rightArm", "П. рука"]],
  [["leftLeg", "Л. нога"], ["rightLeg", "П. нога"]]
]);

const n = v => Number(v) || 0;

/**
 * @param {object} system — system актора (absorption, cover)
 * @returns {{tb:number, coverAp:number, coverAll:boolean, rows:object[][], chips:object[]}}
 */
export function armorFigureView(system) {
  const abs = system?.absorption ?? {};
  const cover = system?.cover ?? {};
  const tb = n(abs.toughnessBonus);
  const coverAp = Math.max(0, n(cover.ap));
  const locs = ARMOR_FIGURE_ROWS.flat();
  const anyMarked = locs.some(([k]) => !!cover[k]);
  const isCovered = k => coverAp > 0 && (!anyMarked || !!cover[k]);
  const rows = ARMOR_FIGURE_ROWS.map(row => row.map(([key, label]) => {
    const covered = isCovered(key);
    const base = n(abs[key]);
    return {
      key, label, covered,
      armor: n(abs.armorOnly?.[key]),
      total: base + (covered ? coverAp : 0)
    };
  }));
  const chips = locs.map(([key, label]) => ({ key, label, on: !!cover[key], name: `system.cover.${key}` }));
  return { tb, coverAp, coverAll: coverAp > 0 && !anyMarked, rows, chips };
}
