// test/combat/choir-consent.test.mjs — согласие Хориста чужого игрока, вариант Б:
// ожидание до 60 с, отказ по таймауту (Психический Хор, стр. 291).
import { describe, it, expect, vi } from "vitest";
import { createConsentWaiter, consentUserFor } from "../../module/combat/choir-consent.mjs";

describe("Ожидание согласия Хориста", () => {
  it("согласие до таймаута — true", async () => {
    const w = createConsentWaiter(60000);
    w.answer(true);
    await expect(w.promise).resolves.toBe(true);
  });
  it("молчание 60 с — false (таймаут)", async () => {
    vi.useFakeTimers();
    const w = createConsentWaiter(60000);
    vi.advanceTimersByTime(59999);
    expect(w.isDone()).toBe(false);
    vi.advanceTimersByTime(1);
    await expect(w.promise).resolves.toBe(false);
    vi.useRealTimers();
  });
  it("поздний ответ после таймаута не меняет итог", async () => {
    vi.useFakeTimers();
    const w = createConsentWaiter(1000);
    vi.advanceTimersByTime(1000);
    w.answer(true);
    await expect(w.promise).resolves.toBe(false);
    vi.useRealTimers();
  });
  it("спрашивают активного игрока-владельца, не ГМа; нет такого — null", () => {
    const ch = { uuid: "Actor.c" };
    const users = [{ id: "gm", active: true, isGM: true, character: ch }, { id: "p", active: true, isGM: false, character: ch }];
    expect(consentUserFor(ch, users).id).toBe("p");
    expect(consentUserFor(ch, [{ id: "p", active: false, isGM: false, character: ch }])).toBeNull();
  });
  it("NPC без игрока-владельца — спрашивают активного ГМа (QA лист 7, fl-0)", () => {
    const npc = { uuid: "Actor.npc", testUserPermission: () => false };
    const users = [{ id: "p", active: true, isGM: false, character: { uuid: "Actor.pc" } }, { id: "gm", active: true, isGM: true }];
    expect(consentUserFor(npc, users).id).toBe("gm");
    expect(consentUserFor(npc, [{ id: "gm", active: false, isGM: true }])).toBeNull();
  });
});

// «Не ждать»: неответившие — отказ, статус "skipped"; события статусов для окна Хормейстера.
import { requestChoirConsents, skipChoirConsent, CHOIR_STATUS_HOOK } from "../../module/combat/choir-consent.mjs";
describe("Окно Хормейстера: статусы и «Не ждать»", () => {
  it("статусы waiting → skipped, итог — отказ; без игрока — absent", async () => {
    const events = [];
    let groupId = "";
    globalThis.Hooks = { callAll: (name, d) => { events.push([name, d]); if (name === "wdbcChoirConsentStart") groupId = d.groupId; } };
    globalThis.game = { user: { id: "me" }, socket: { emit: () => {} },
      users: [{ id: "p", active: true, isGM: false, character: { uuid: "Actor.a" } }] };
    const p = requestChoirConsents([{ uuid: "Actor.a", name: "А" }, { uuid: "Actor.b", name: "Б" }], { name: "М" }, { name: "Сила" });
    await Promise.resolve();
    expect(skipChoirConsent(groupId)).toBe(1);
    await expect(p).resolves.toEqual([false, false]);
    const st = events.filter(e => e[0] === CHOIR_STATUS_HOOK).map(e => `${e[1].choristerName}:${e[1].status}`);
    expect(st).toEqual(["А:waiting", "Б:absent", "А:skipped"]);
    delete globalThis.Hooks;
  });
});

// Зеркало окна у ГМа/владельца Хормейстера (30.11, Сергей): события по сокету, «Не ждать» — хосту.
import { onChoirConsentSkip, shouldMirrorTo } from "../../module/combat/choir-consent.mjs";
describe("Окно ожидания Хора у ГМа", () => {
  const master = { uuid: "Actor.m", testUserPermission: (u) => u.id === "own" };
  it("зеркало видят ГМ и владелец Хормейстера, не хост и не посторонний", () => {
    expect(shouldMirrorTo({ id: "gm", isGM: true }, "host", master)).toBe(true);
    expect(shouldMirrorTo({ id: "own", isGM: false }, "host", master)).toBe(true);
    expect(shouldMirrorTo({ id: "x", isGM: false }, "host", master)).toBe(false);
    expect(shouldMirrorTo({ id: "host", isGM: true }, "host", master)).toBe(false);
  });
  it("хост рассылает старт и статусы; «Не ждать» у ГМа уходит хосту и завершает ожидание", async () => {
    const sent = [], gmEvents = [];
    let groupId = "";
    globalThis.Hooks = { callAll: (name, d) => { if (name === "wdbcChoirConsentStart") groupId = d.groupId; } };
    globalThis.game = { user: { id: "host", name: "Игрок" }, socket: { emit: (_c, d) => sent.push(d) },
      users: [{ id: "p", active: true, isGM: false, character: { uuid: "Actor.a" } }] };
    const p = requestChoirConsents([{ uuid: "Actor.a", name: "А" }], master, { name: "Сила" });
    await Promise.resolve();
    const mirrors = sent.filter(d => d.action === "choirConsentMirror");
    expect(mirrors.map(d => d.payload.status ?? "start")).toEqual(["start", "waiting"]);
    expect(mirrors.every(d => d.hostUserId === "host" && d.masterUuid === "Actor.m")).toBe(true);

    // Клиент ГМа: получает зеркала, жмёт «Не ждать».
    const hostGame = globalThis.game;
    globalThis.Hooks = { callAll: (name, d) => gmEvents.push([name, d]) };
    const gm = { id: "gm", isGM: true };
    globalThis.game = { user: gm, socket: { emit: (_c, d) => sent.push(d) } };
    vi.resetModules();   // клиент ГМа — свой экземпляр модуля, без ожиданий хоста
    const gmSide = await import("../../module/combat/choir-consent.mjs");
    for (const m of mirrors) expect(gmSide.onChoirConsentMirror(m, { master })).toBe(true);
    expect(gmEvents[0][1]).toMatchObject({ remote: true, hostUserId: "host", hostUserName: "Игрок" });
    expect(gmSide.skipChoirConsent(groupId)).toBe(1);
    const skip = sent.at(-1);
    expect(skip).toMatchObject({ action: "choirConsentSkip", id: groupId, toUserId: "host", fromUserId: "gm" });

    // Снова хост: посторонний не может, ГМ — может.
    globalThis.game = hostGame;
    globalThis.Hooks = { callAll: () => {} };
    expect(onChoirConsentSkip({ ...skip, fromUserId: "x" }, { users: [{ id: "x", isGM: false }], master })).toBe(0);
    expect(onChoirConsentSkip(skip, { users: [gm], master })).toBe(1);
    await expect(p).resolves.toEqual([false]);
    expect(sent.filter(d => d.action === "choirConsentMirror").at(-1).payload.status).toBe("skipped");
    delete globalThis.Hooks; delete globalThis.game;
  });
});
