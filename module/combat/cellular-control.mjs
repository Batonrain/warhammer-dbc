// module/combat/cellular-control.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Клеточный Контроль (стр. 332) — запись выбора на силу. ТОЧКА ВХОДА ДЛЯ UI:
//  окно выбора эффекта после успешной манифестации зовёт
//      setCellularChoice(power, ["fatigue", "vacuum"], deg)
//  — ключи из rules/cellular-control.mjs::CELLULAR_OPTIONS, deg — Успехи каста
//  (на 5+ можно два). Дальше всё живое: источник правил выдаёт возможности,
//  пока сила поддерживается.
// ════════════════════════════════════════════════════════════════════════════

import { CELLULAR_FLAG, normalizeCellularChoice } from "../rules/cellular-control.mjs";

/** Записать выбор на силу. Возвращает сохранённые ключи (обрезанные по лимиту). */
export async function setCellularChoice(power, keys, deg) {
  const clean = normalizeCellularChoice(keys, deg);
  await power.setFlag("warhammer-dbc", CELLULAR_FLAG, clean);
  return clean;
}
