// test/apps/actor-control.test.mjs
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor } from "../support/combat-fixtures.mjs";
import {
  requestControlOwnership, grantControlOwnership,
  requestRevokeControlOwnership, revokeControlOwnership
} from "../../module/apps/actor-control.mjs";

beforeEach(() => { resetCaptured(); captured.dice = [10]; });

describe("requestControlOwnership / requestRevokeControlOwnership — relay через МИ", () => {
  const controllerUserId = "user-controller";

  function actorWithOwner(uuid) {
    const a = actorFor({});
    a.uuid = uuid;
    return a;
  }

  beforeEach(() => {
    globalThis.CONST = { ...globalThis.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } };
    globalThis.game.users = {
      find: fn => [{ id: controllerUserId, character: { uuid: "Actor.controller" }, isGM: false }].find(fn),
      get: () => undefined,
      activeGM: null
    };
  });
  afterEach(() => { delete globalThis.game.users; });

  it("нет игрока за контролёром — предупреждение, ничего не эмитит", async () => {
    const target = actorWithOwner("Actor.target");
    target.updates = [];
    target.update = async d => { target.updates.push(d); };
    const controller = actorWithOwner("Actor.unknown-controller");

    const res = await requestControlOwnership(target, controller);
    expect(res.ok).toBe(false);
    expect(captured.warnings.length).toBeGreaterThan(0);
    expect(target.updates.length).toBe(0);
  });

  it("МИ — правит напрямую, без сокета", async () => {
    globalThis.game.user = { id: "gm-1", isGM: true };
    const target = actorWithOwner("Actor.target");
    target.updates = [];
    target.update = async d => { target.updates.push(d); return d; };
    const controller = actorWithOwner("Actor.controller");

    const res = await requestControlOwnership(target, controller);
    expect(res.ok).toBe(true);
    expect(target.updates).toEqual([{ [`ownership.${controllerUserId}`]: 3 }]);
  });

  it("не МИ, активный МИ есть — эмитит сокет-запрос, актора не трогает", async () => {
    globalThis.game.user = { id: "player-1", isGM: false };
    globalThis.game.users.activeGM = { id: "gm-1" };
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };
    const target = actorWithOwner("Actor.target");
    target.update = async () => { throw new Error("не должно вызываться у не-МИ"); };
    const controller = actorWithOwner("Actor.controller");

    const res = await requestControlOwnership(target, controller);
    expect(res).toEqual({ ok: true, relayed: true });
    expect(emitted).toEqual([{ channel: "system.warhammer-dbc",
      data: { action: "grantActorControlOwnership", targetUuid: "Actor.target", controllerUserId } }]);
  });

  it("не МИ, нет активного МИ — предупреждение, не эмитит", async () => {
    globalThis.game.user = { id: "player-1", isGM: false };
    globalThis.game.users.activeGM = null;
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };
    const target = actorWithOwner("Actor.target");
    const controller = actorWithOwner("Actor.controller");

    const res = await requestControlOwnership(target, controller);
    expect(res.ok).toBe(false);
    expect(emitted.length).toBe(0);
    expect(captured.warnings.some(w => w.includes("МИ"))).toBe(true);
  });

  it("revoke — удаляет персональный override владения (карта целиком), не восстанавливает число", async () => {
    globalThis.game.user = { id: "gm-1", isGM: true };
    const target = actorWithOwner("Actor.target");
    target.updates = [];
    target.update = async d => { target.updates.push(d); return d; };
    const controller = actorWithOwner("Actor.controller");

    await requestRevokeControlOwnership(target, controller);
    expect(target.updates).toEqual([{ ownership: {} }]);
  });
});

describe("grantControlOwnership / revokeControlOwnership — исполняющая сторона (без relay-развилки)", () => {
  beforeEach(() => {
    globalThis.CONST = { ...globalThis.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } };
  });

  it("grantControlOwnership пишет OWNER на конкретного пользователя", async () => {
    const target = actorFor({});
    target.updates = [];
    target.update = async d => { target.updates.push(d); return d; };
    await grantControlOwnership(target, "user-x");
    expect(target.updates).toEqual([{ "ownership.user-x": 3 }]);
  });

  it("revokeControlOwnership удаляет override", async () => {
    const target = actorFor({});
    target.updates = [];
    target.update = async d => { target.updates.push(d); return d; };
    target.ownership = { default: 0, "user-x": 3, "user-y": 2 };
    await revokeControlOwnership(target, "user-x");
    expect(target.updates).toEqual([{ ownership: { default: 0, "user-y": 2 } }]);
  });
});
