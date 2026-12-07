// Аудит 06.12 пачка 3: «видеть его глазами» — право Наблюдателя на токен фамильяра/связанного Миньона.
// Foundry ведёт зрение с токена, на актора которого у игрока есть Наблюдатель (token.mjs::_isVisionSource).
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { observerOwnershipPatch } from "../../module/rules/observer-vision.mjs";
import { checkTargetWrite, writeViaGM } from "../../module/combat/gm-relay.mjs";

const NS = "warhammer-dbc";
const users = [{ id: "gm", isGM: true }, { id: "p1", isGM: false }, { id: "p2", isGM: false }];
const viewer = (owners, flags = {}) => ({ uuid: "Actor.V", flags: { [NS]: flags },
  testUserPermission: (u, lvl) => lvl === "OWNER" && owners.includes(u.id),
  getFlag(ns, k) { return this.flags[ns]?.[k]; } });

describe("observerOwnershipPatch", () => {
  it("игроки-владельцы смотрящего получают Наблюдателя; ГМ и уже владеющие — нет", () => {
    expect(observerOwnershipPatch({ ownership: { p2: 3 } }, viewer(["gm", "p1", "p2"]), users)).toEqual({ "ownership.p1": 2 });
    expect(observerOwnershipPatch({ ownership: {} }, viewer([]), users)).toEqual({});
  });
});

describe("observerGrant через ГМа", () => {
  const target = { uuid: "Actor.F" };
  const ctx = initiator => ({ initiatorOwned: true, initiator, target });
  it("только на связанного душой или на своего псайбера", () => {
    expect(checkTargetWrite({ kind: "observerGrant" }, ctx(viewer([], { soulBondPartners: ["Actor.F"] }))).ok).toBe(true);
    expect(checkTargetWrite({ kind: "observerGrant" }, ctx(viewer([], { psychicVessel: { uuid: "Actor.F" } }))).ok).toBe(true);
    expect(checkTargetWrite({ kind: "observerGrant" }, ctx(viewer([]))).ok).toBe(false);
    expect(checkTargetWrite({ kind: "observerGrant", ownership: { p1: 3 } }, ctx(viewer([], { soulBondPartners: ["Actor.F"] }))).ok).toBe(false);
  });

  let prev; const emitted = [];
  beforeEach(() => {
    emitted.length = 0;
    prev = { socket: globalThis.game.socket, users: globalThis.game.users, user: globalThis.game.user };
    globalThis.game.socket = { emit: (_c, payload) => emitted.push(payload) };
    globalThis.game.users = { activeGM: { id: "gm" } };
    globalThis.game.user = { id: "p1", isGM: false };
  });
  afterEach(() => { Object.assign(globalThis.game, prev); });
  it("игрок-владелец цели всё равно шлёт ГМу: права пишет только ГМ", async () => {
    await writeViaGM({ uuid: "Actor.F", isOwner: true, update: async () => { throw new Error("не должен писать сам"); } },
      { kind: "observerGrant" }, viewer(["p1"]));
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({ targetUuid: "Actor.F", op: { kind: "observerGrant" } });
  });
});

describe("observerGrant: подключение", () => {
  it("связь Псайбера с хозяином и Связывание Души с Миньоном просят права", async () => {
    const fs = await import("node:fs");
    expect(fs.readFileSync("module/apps/psyber-link.mjs", "utf8")).toMatch(/writeViaGM\(psyber, \{ kind: "observerGrant" \}, master\)/);
    expect(fs.readFileSync("module/combat/soul-binding.mjs", "utf8")).toMatch(/writeViaGM\(target, \{ kind: "observerGrant" \}, actor\)/);
  });
});
