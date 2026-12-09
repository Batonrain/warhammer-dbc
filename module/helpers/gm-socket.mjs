// module/helpers/gm-socket.mjs
// Просьба игрока к активному Мастеру — один способ на всю систему (аудит п.7, решение Сергея 06.12.2026).
// Клиент без прав шлёт действие сюда; у ГМа его исполняет обработчик из таблицы
// module/socket-handlers.mjs (GM_HANDLERS), там же — проверки прав по каждому действию.

export const SOCKET = "system.warhammer-dbc";

/** Отправить действие `action` активному ГМу. Кто просит, ГМ узнаёт от сервера (socket-handlers.mjs::onSocketMessage). */
export function sendToGM(action, payload = {}) {
  globalThis.game?.socket?.emit(SOCKET, { ...payload, action });
}
