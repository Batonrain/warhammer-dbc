// module/helpers/turn-lap.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Замер этапов обработчика смены Хода (QA лист 7: карточка «Начало Хода»
//  приходила через 1,5–3 минуты). lap("этап") отмечает конец этапа; на
//  lap(…, {report:true}) — если весь путь дольше порога, в консоль ГМа уходит
//  разбивка по этапам: видно, наш ли это обработчик и какой шаг тормозит.
//  Если разбивка короткая, а карточка всё равно опаздывает, — задержка вне
//  обработчика (очередь сервера, вкладка ГМа в фоне, где браузер душит таймеры).
// ════════════════════════════════════════════════════════════════════════════

export const TURN_LAP_THRESHOLD_MS = 3000;

/**
 * @param {{now?: () => number, log?: (msg: string) => void, thresholdMs?: number}} [o]
 * @returns {(stage: string, opts?: {report?: boolean, who?: string}) => (string|null)}
 *   при report — строка отчёта (если порог превышен) или null
 */
export function makeTurnLap({ now = () => globalThis.performance?.now?.() ?? Date.now(),
  log = m => globalThis.console?.warn?.(m), thresholdMs = TURN_LAP_THRESHOLD_MS } = {}) {
  const t0 = now();
  let last = t0;
  const parts = [];
  return (stage, { report = false, who = "" } = {}) => {
    const t = now();
    parts.push(`${stage} ${Math.round(t - last)} мс`);
    last = t;
    if (!report) return null;
    const total = Math.round(t - t0);
    if (total < thresholdMs) return null;
    const msg = `[warhammer-dbc] Начало Хода${who ? ` (${who})` : ""}: ${total} мс до карточки — ${parts.join(", ")}`;
    log(msg);
    return msg;
  };
}
