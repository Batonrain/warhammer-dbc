// ════════════════════════════════════════════════════════════════════════
//  Осквернение кораблей (Defilement Points, DP) — Warhammer DBC.
//  Пороги 10/30/50/70/90 дают Искажения. Бросок 1d100 по таблице, к нему
//  применяется модификатор порога С РЕВЕРСОМ знака (т.е. фактически
//  прибавляется −mod). На 100 DP корабль становится демоническим.
//  Лоялисты и ксеносы, не почитающие Богов, игнорируют первые два искажения.
// ════════════════════════════════════════════════════════════════════════

import { VOID_DISTORTIONS } from "./void-distortions.mjs";

// Пороги осквернения: dp — порог, mod — табличный модификатор (реверсируется
// при применении к броску искажения).
export const SHIP_DEFILEMENT_THRESHOLDS = [
  { dp: 10, level: 1, name: "Первое",    mod: -40 },
  { dp: 30, level: 2, name: "Второе",    mod: -20 },
  { dp: 50, level: 3, name: "Третье",    mod:   0 },
  { dp: 70, level: 4, name: "Четвёртое", mod:  20 },
  { dp: 90, level: 5, name: "Пятое",     mod:  40 }
];

export const DAEMON_SHIP_DP = 100;
// Таблица Искажений (1d100) — 50 записей Книги Пустоты v4 с субмутациями,
// генерируется из книги: tools/void-distortions-from-book.mjs. Записи, уже
// внесённые в журнал корабля, хранятся текстом и не перебрасываются.
export const SHIP_DISTORTIONS = VOID_DISTORTIONS;

// Пороги, пересечённые при данном DP.
export function crossedThresholds(dp) {
  const v = Number(dp) || 0;
  return SHIP_DEFILEMENT_THRESHOLDS.filter(t => v >= t.dp);
}

// Поиск искажения по итоговому броску (1..100; 100 = «00»).
export function findDistortion(total) {
  const v = Math.max(1, Math.min(100, Number(total) || 1));
  return SHIP_DISTORTIONS.find(d => v >= d.min && v <= d.max) || null;
}

export function findSubmutation(submut, roll) {
  if (!submut) return null;
  const v = Number(roll) || 1;
  return submut.table.find(s => v >= s.min && v <= s.max) || null;
}
