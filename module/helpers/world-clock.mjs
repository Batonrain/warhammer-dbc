// module/helpers/world-clock.mjs
// Кнопка, которая «занимает время» (смена работы, 8 часов ритуала, 5 минут
// готовки), двигает Календарь сама. game.time.advance доступен только ГМу
// (core.time — мировая настройка), поэтому у игрока карточка просит ГМа.
// Отдых и сон — отдельно (sheets/tabs/conditions.mjs::advanceRestClock): у
// них окно, чтобы отряд из пятерых не сдвинул время пять раз.

/** Стандартная смена работы — 8 часов (стр. 467, «Смены»). */
export const SHIFT_SECONDS = 8 * 3600;

/** «8 ч», «5 мин», «1 ч 30 мин». */
export function clockLabel(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return [h ? `${h} ч` : "", m ? `${m} мин` : ""].filter(Boolean).join(" ") || `${s} с`;
}

/**
 * Сдвинуть Календарь на `seconds` (ГМ) или попросить ГМа (игрок).
 * @returns {Promise<string>} строка для карточки
 */
export async function advanceWorldClock(seconds) {
  const time = globalThis.game?.time;
  const label = clockLabel(seconds);
  if (globalThis.game?.user?.isGM && typeof time?.advance === "function") {
    await time.advance(Math.round(Number(seconds) || 0));
    return `Календарь сдвинут на ${label}.`;
  }
  return `Время двигает ГМ — сдвиньте Календарь на ${label}.`;
}
