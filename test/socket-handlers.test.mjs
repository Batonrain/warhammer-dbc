// Аудит п.7 (06.12.2026): просьбы игрока к ГМу — один способ (helpers/gm-socket.mjs::sendToGM),
// приём — одна таблица (module/socket-handlers.mjs). Сторож: у каждой отправки есть обработчик.
import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "./support/foundry-stub.mjs";
import { sendToGM, SOCKET } from "../module/helpers/gm-socket.mjs";

const { ALL_CLIENTS, GM_HANDLERS, onSocketMessage } = await import("../module/socket-handlers.mjs");
const ROOT = path.resolve(import.meta.dirname, "..");

function moduleTexts() {
  return fs.readdirSync(path.join(ROOT, "module"), { withFileTypes: true, recursive: true })
    .filter(e => !e.isDirectory() && e.name.endsWith(".mjs"))
    .map(e => ({ file: path.join(e.parentPath ?? e.path, e.name), text: fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8") }));
}

describe("отправка ГМу", () => {
  it("sendToGM — канал системы и действие; кто просит, подставляет сервер", () => {
    const sent = [];
    const prev = { socket: game.socket, user: game.user };
    game.socket = { emit: (ch, d) => sent.push([ch, d]) };
    game.user = { id: "u1" };
    try { sendToGM("burnCovers", { sceneId: "s" }); sendToGM("burnCovers", { action: "x" }); } finally { Object.assign(game, prev); }
    expect(sent).toEqual([[SOCKET, { action: "burnCovers", sceneId: "s" }], [SOCKET, { action: "burnCovers" }]]);
  });

  it("у каждого действия, что код шлёт ГМу, есть обработчик в таблице", () => {
    const sent = new Set();
    for (const { text } of moduleTexts()) {
      for (const m of text.matchAll(/sendToGM\("(\w+)"/g)) sent.add(m[1]);
      // Листы техники/корабля/отряда/формирования шлют событие целиком (structural-sheet.mjs::_persistOrRelay).
      for (const m of text.matchAll(/action: "(vehicleStations|shipOfficers|squadRoster|formationRoster)"/g)) sent.add(m[1]);
    }
    sent.add("targetActorWrite"); // gm-relay.mjs::TARGET_WRITE_ACTION
    expect(sent.size).toBeGreaterThan(35);
    expect([...sent].filter(a => !Object.hasOwn(GM_HANDLERS, a))).toEqual([]);
    // И обратно: обработчик без отправителя — мёртвая просьба (был veilShift после решения 20 о Завесе).
    expect(Object.keys(GM_HANDLERS).filter(a => !a.startsWith("__") && !sent.has(a))).toEqual([]);
  });

  it("напрямую в сокет пишут только сообщения для всех клиентов", () => {
    const raw = new Set();
    for (const { file, text } of moduleTexts()) {
      if (file.endsWith("gm-socket.mjs")) continue;
      for (const m of text.matchAll(/socket\??\.emit\([^,]+,\s*\{\s*action:\s*"(\w+)"/g)) raw.add(m[1]);
    }
    expect([...raw].filter(a => !Object.hasOwn(ALL_CLIENTS, a))).toEqual([]);
    // И обратно (П14.2, 07.12.2026): сообщение для всех без отправителя — мёртвый приёмник.
    raw.add("contestResolved"); // opposed-contest.mjs::_deliver — payload собирается до emit
    expect(Object.keys(ALL_CLIENTS).filter(a => !raw.has(a))).toEqual([]);
  });
});

describe("приём: onSocketMessage", () => {
  const gm = { id: "gm", isGM: true };
  const player = { id: "p1", isGM: false };
  let spy;
  beforeEach(() => {
    spy = vi.fn();
    GM_HANDLERS.__testAction = spy;
    game.users = Object.assign([gm, player], { activeGM: gm, get: id => [gm, player].find(u => u.id === id) });
  });

  it("просьбу исполняет только активный ГМ, с тем, кто просил", async () => {
    game.user = player;
    await onSocketMessage({ action: "__testAction" }, "p1");
    expect(spy).not.toHaveBeenCalled();
    game.user = gm;
    // Просящий — от сервера (второй аргумент); userId в данных — подделка, не читается.
    await onSocketMessage({ action: "__testAction", userId: "gm" }, "p1");
    expect(spy).toHaveBeenCalledWith({ action: "__testAction", userId: "gm" }, player);
    delete GM_HANDLERS.__testAction;
  });

  it("неизвестный пользователь, неизвестное действие и ключи прототипа — ничего", async () => {
    game.user = gm;
    await onSocketMessage({ action: "__testAction" }, "nobody");
    await onSocketMessage({ action: "__testAction", userId: "p1" });   // без отправителя от сервера
    for (const action of ["нет-такого", "constructor", "__proto__", "toString", undefined]) {
      await expect(onSocketMessage({ action }, "p1")).resolves.toBeUndefined();
    }
    expect(spy).not.toHaveBeenCalled();
    delete GM_HANDLERS.__testAction;
  });

  it("сообщение для всех клиентов читает и игрок", async () => {
    const all = vi.fn();
    ALL_CLIENTS.__testAll = all;
    game.user = player;
    await onSocketMessage({ action: "__testAll" });
    expect(all).toHaveBeenCalled();
    delete ALL_CLIENTS.__testAll;
  });

  it("messageUsedFlag: флаг только из белого списка", async () => {
    const setFlag = vi.fn();
    const prev = game.messages;
    game.messages = { get: () => ({ setFlag }) };
    game.user = gm;
    try {
      await onSocketMessage({ action: "messageUsedFlag", messageId: "m", key: "любой-ключ" }, "p1");
      expect(setFlag).not.toHaveBeenCalled();
      const { CARD_ONCE_FLAGS } = await import("../module/combat/card-once.mjs");
      await onSocketMessage({ action: "messageUsedFlag", messageId: "m", key: CARD_ONCE_FLAGS[0] }, "p1");
      expect(setFlag).toHaveBeenCalledWith("warhammer-dbc", CARD_ONCE_FLAGS[0], true);
    } finally { game.messages = prev; }
  });
});
