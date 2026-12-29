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

describe("отправка МИ", () => {
  it("sendToGM — канал системы и действие; кто просит, подставляет сервер", () => {
    const sent = [];
    const prev = { socket: game.socket, user: game.user };
    game.socket = { emit: (ch, d) => sent.push([ch, d]) };
    game.user = { id: "u1" };
    try { sendToGM("burnCovers", { sceneId: "s" }); sendToGM("burnCovers", { action: "x" }); } finally { Object.assign(game, prev); }
    expect(sent).toEqual([[SOCKET, { action: "burnCovers", sceneId: "s" }], [SOCKET, { action: "burnCovers" }]]);
  });

  it("у каждого действия, что код шлёт МИ, есть обработчик в таблице", () => {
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

  it("просьбу исполняет только активный МИ, с тем, кто просил", async () => {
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
    const prev = { messages: game.messages, actors: game.actors };
    game.messages = { get: () => ({ setFlag }) };
    game.actors = [{ testUserPermission: u => u === player }];
    game.user = gm;
    try {
      await onSocketMessage({ action: "messageUsedFlag", messageId: "m", key: "любой-ключ" }, "p1");
      expect(setFlag).not.toHaveBeenCalled();
      const { CARD_ONCE_FLAGS } = await import("../module/combat/card-once.mjs");
      await onSocketMessage({ action: "messageUsedFlag", messageId: "m", key: CARD_ONCE_FLAGS[0] }, "p1");
      expect(setFlag).toHaveBeenCalledWith("warhammer-dbc", CARD_ONCE_FLAGS[0], true);
      // Шёпот не ему — не трогает.
      setFlag.mockClear();
      game.messages = { get: () => ({ setFlag, whisper: ["gm"], author: { id: "gm" } }) };
      await onSocketMessage({ action: "messageUsedFlag", messageId: "m", key: CARD_ONCE_FLAGS[0] }, "p1");
      expect(setFlag).not.toHaveBeenCalled();
    } finally { Object.assign(game, prev); }
  });

  // Приёмка #612: Ужаса сразил игрок, а владеет им МИ — кнопка «Разделение» обязана дойти до спавна.
  it("Разделение Ужасов: от играющего — и не за своего; Ужаса и его Раны сверяет МИ", async () => {
    const prev = { actors: game.actors, packs: game.packs }, prevUuid = globalThis.fromUuid;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const horror = critical => ({ uuid: "Actor.h", name: "Blue Horror / Синий Ужас", items: [{ type: "talent", name: "Разделение" }],
      system: { wounds: { critical } }, testUserPermission: () => false });
    game.user = gm; game.packs = { get: () => null };
    const ask = async (critical, own = true) => {
      warn.mockClear();
      game.actors = own ? [{ testUserPermission: u => u === player }] : [];
      globalThis.fromUuid = async () => horror(critical);
      await onSocketMessage({ action: "horrorSplit", actorUuid: "Actor.h" }, "p1");
      return warn.mock.calls.flat().join(" ");
    };
    try {
      expect(await ask(2)).toContain("«Серный Ужас» не найден в Бестиарии");   // дошло до спавна
      expect(await ask(0)).toContain("не Ужас с Ранами ниже 0");
      expect(await ask(2, false)).toBe("");
    } finally { Object.assign(game, prev); globalThis.fromUuid = prevUuid; warn.mockRestore(); }
  });

  // Риск 3 аудита 25.12: просьбы без актора в данных — только от играющего.
  it("зона на карте: просящий без своего токена на сцене — ничего", async () => {
    const { playsOnScene, hasOwnActor, seesMessage } = await import("../module/socket-handlers.mjs");
    const prev = { scenes: game.scenes, actors: game.actors };
    const tok = { actor: { testUserPermission: u => u === player } };
    game.scenes = { get: id => (id === "s1" ? { tokens: [tok] } : id === "s2" ? { tokens: [{ actor: { testUserPermission: () => false } }] } : null) };
    try {
      expect(playsOnScene("s1", player)).toBe(true);
      expect(playsOnScene("s2", player)).toBe(false);
      expect(playsOnScene("нет", player)).toBe(false);
      expect(playsOnScene("нет", gm)).toBe(true);
      game.actors = [];
      expect(hasOwnActor(player)).toBe(false);
      expect(hasOwnActor(gm)).toBe(true);
      expect(seesMessage({ whisper: [] }, player)).toBe(true);
      expect(seesMessage({ whisper: ["p1"] }, player)).toBe(true);
      expect(seesMessage({ whisper: ["gm"], author: { id: "gm" } }, player)).toBe(false);
      game.user = gm;
      // Через таблицу: чужая сцена — burnCovers не доходит до модуля (иначе упал бы на импорте canvas).
      await expect(onSocketMessage({ action: "burnCovers", sceneId: "s2", regionIds: ["r"] }, "p1")).resolves.toBeUndefined();
    } finally { Object.assign(game, prev); }
  });
});
