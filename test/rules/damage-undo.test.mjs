// test/rules/damage-undo.test.mjs
//
// «Откатить урон (ГМ)» (Sahara 596-r13, 62-6d8b п.4): снимок цели до первого
// попадания с карточки атаки и откат к нему, когда За Гранью Человека
// аннулирует карточку.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  damageUndoSnapshot, withDamageUndo, damageUndoUpdate, damageUndoPlan, effectsSinceSnapshot, damageUndoSummary,
  damageUndoHasWork, DAMAGE_UNDO_KEEP
} from "../../module/rules/damage-undo.mjs";
import { recordDamageUndo, damagedActorsFor, postDamageUndoOffer, rollbackDamageFrom } from "../../module/combat/damage-undo.mjs";

const NS = "warhammer-dbc";
const sys = (value, critical = 0, fatigue = 0) => ({ wounds: { value, critical, ablative: 0, firstAidUsed: false }, fatigue: { value: fatigue } });

describe("снимок, план и запись флага", () => {
  it("снимок помнит Раны, Усталость, счётчик Первой Помощи, смерть и эффекты", () => {
    const s = damageUndoSnapshot({ ...sys(12, 0, 1), wounds: { value: 12, critical: 0, ablative: 0, firstAidUsed: true, lostSinceFirstAid: 2 } },
      { effectIds: ["e1", "e1", "e2"], deceased: false, at: 5 });
    expect(s).toEqual({ wounds: { value: 12, critical: 0, ablative: 0, firstAidUsed: true, lostSinceFirstAid: 2 },
      fatigue: 1, deceased: false, effects: ["e1", "e2"], at: 5 });
  });
  it("Орда/Техника без Ран — отметка «вручную»", () => {
    const s = damageUndoSnapshot({ magnitude: { value: 30 } }, { at: 1 });
    expect(s.manual).toBe(true);
    const plan = damageUndoPlan({ magnitude: { value: 20 } }, s, []);
    expect(plan.manual).toBe(true);
    expect(damageUndoHasWork(plan)).toBe(true);
    expect(damageUndoSummary(plan)).toContain("вручную");
  });
  it("второе попадание той же карточки снимок не сдвигает", () => {
    const first = withDamageUndo({}, "m1", { at: 1 });
    expect(first).toEqual({ m1: { at: 1 } });
    expect(withDamageUndo(first, "m1", { at: 2 })).toBeNull();
  });
  it("старые карточки забываются, свежие остаются", () => {
    let map = {};
    for (let i = 0; i < DAMAGE_UNDO_KEEP + 2; i++) map = withDamageUndo(map, `m${i}`, { at: i });
    expect(Object.keys(map)).toHaveLength(DAMAGE_UNDO_KEEP);
    expect(map.m0).toBeUndefined();
    expect(map[`m${DAMAGE_UNDO_KEEP + 1}`]).toBeDefined();
  });
  it("план — разница «до → сейчас»; применяется поверх более позднего урона, не стирая его", () => {
    const snap = damageUndoSnapshot(sys(10, 0, 0), { effectIds: ["old"] });
    const plan = damageUndoPlan(sys(2, 0, 1), snap, [{ id: "n", name: "Оглушён" }], { deceased: false });
    expect(plan.delta).toMatchObject({ value: 8, critical: 0, fatigue: -1 });
    expect(plan.effectIds).toEqual(["n"]);
    expect(damageUndoSummary(plan)).toBe("Раны +8; Усталость -1; снять: Оглушён");
    // Потом другая атака сняла ещё 3 Раны: откат возвращает только 8.
    const upd = damageUndoUpdate(sys(-1, 0, 1), plan);
    expect(upd).toMatchObject({ "system.wounds.value": 7, "system.fatigue.value": 0, "system.wounds.firstAidUsed": false });
  });
  it("метка смерти снимается, только если её поставила эта атака", () => {
    const snap = damageUndoSnapshot(sys(1));
    expect(damageUndoUpdate(sys(0, 5), damageUndoPlan(sys(0, 5), snap, [], { deceased: true })))
      .toHaveProperty("flags.warhammer-dbc.-=deceased", null);
    const dead = damageUndoSnapshot(sys(0, 5), { deceased: true });
    expect(damageUndoPlan(sys(0, 7), dead, [], { deceased: true }).unsetDeceased).toBe(false);
  });
  it("счётчик «потеряно после Первой Помощи» откатывается вместе с Ранами", () => {
    const before = { wounds: { value: 10, critical: 0, ablative: 0, firstAidUsed: true, lostSinceFirstAid: 1 }, fatigue: { value: 0 } };
    const after = { wounds: { value: 6, critical: 0, ablative: 0, firstAidUsed: false, lostSinceFirstAid: 5 }, fatigue: { value: 0 } };
    const plan = damageUndoPlan(after, damageUndoSnapshot(before), []);
    expect(damageUndoUpdate(after, plan)).toMatchObject({
      "system.wounds.value": 10, "system.wounds.lostSinceFirstAid": 1, "system.wounds.firstAidUsed": true });
  });
  it("новые эффекты — те, которых не было в снимке", () => {
    const snap = damageUndoSnapshot(sys(10), { effectIds: ["old"] });
    expect(effectsSinceSnapshot([{ id: "old" }, { id: "n" }], snap).map(e => e.id)).toEqual(["n"]);
  });
});

function fakeActor(id, system, effects = []) {
  const a = {
    id, uuid: `Actor.${id}`, name: id, isOwner: true, system, flags: { [NS]: {} },
    effects, updates: [], deleted: [],
    getFlag(ns, k) { return this.flags[ns]?.[k]; },
    async update(u) {
      this.updates.push(u);
      for (const [k, v] of Object.entries(u)) {
        const m = k.match(/^flags\.warhammer-dbc\.damageUndo\.(-=)?(.+)$/);
        if (m) { const map = (this.flags[NS].damageUndo ??= {}); if (m[1]) delete map[m[2]]; else map[m[2]] = v; }
        if (k === "system.wounds.value") this.system.wounds.value = v;
      }
    },
    async deleteEmbeddedDocuments(_t, ids) { this.deleted.push(...ids); }
  };
  return a;
}

let prev;
beforeEach(() => {
  resetCaptured();
  prev = { actors: game.actors, scenes: game.scenes, user: game.user, users: game.users, fromUuid: globalThis.fromUuid };
});
afterEach(() => { const { fromUuid, ...g } = prev; Object.assign(game, g); globalThis.fromUuid = fromUuid; });

describe("обвязка: снимок → карточка ГМу → откат", () => {
  it("снимок пишется один раз на карточку, урон откатывается и эффекты снимаются", async () => {
    const t = fakeActor("t", sys(12, 0, 0), [{ id: "e0", name: "Старое" }]);
    game.actors = [t];
    game.scenes = [];
    game.users = Object.assign([{ id: "gm", isGM: true }], { activeGM: { id: "gm" } });
    await recordDamageUndo(t, "atk1");
    t.system.wounds.value = 3;
    t.effects.push({ id: "e1", name: "Оглушён" });
    await recordDamageUndo(t, "atk1");
    expect(t.updates).toHaveLength(1);
    expect(damagedActorsFor("atk1")).toEqual([t]);

    const offer = await postDamageUndoOffer({ id: "atk1", speaker: {} });
    expect(offer).toBeTruthy();
    const card = captured.chat.at(-1);
    expect(card.content).toContain("wh-damage-undo-btn");
    expect(card.content).toContain("Раны +9");
    expect(card.whisper).toEqual(["gm"]);

    // После карточки: ещё один эффект от другого источника — откат его не трогает.
    t.effects.push({ id: "e2", name: "Благословение" });
    globalThis.fromUuid = async u => (u === t.uuid ? t : null);
    game.user = { id: "gm", isGM: true };
    const msg = { id: "c1", isOwner: true, flags: { [NS]: { ...card.flags[NS] } },
      getFlag(ns, k) { return this.flags[ns]?.[k]; }, async setFlag(ns, k, v) { this.flags[ns][k] = v; } };
    expect(await rollbackDamageFrom("atk1", msg)).toBe(true);
    expect(t.system.wounds.value).toBe(12);
    expect(t.deleted).toEqual(["e1"]);
    expect(t.flags[NS].damageUndo.atk1).toBeUndefined();
    expect(await rollbackDamageFrom("atk1", msg)).toBe(false);
  });

  it("откатывать может только Мастер", async () => {
    game.user = { id: "u1", isGM: false };
    expect(await rollbackDamageFrom("atk1", { id: "c2", flags: {}, getFlag: () => undefined })).toBe(false);
  });

  it("урона по карточке не было — карточки ГМу нет", async () => {
    game.actors = [fakeActor("x", sys(5))];
    game.scenes = [];
    expect(await postDamageUndoOffer({ id: "nope" })).toBeNull();
  });
});

const ROOT = path.resolve(import.meta.dirname, "../..");
describe("стыковка", () => {
  it("applyDamageToActor пишет снимок первым делом", () => {
    const src = fs.readFileSync(path.join(ROOT, "module/combat/damage.mjs"), "utf8");
    const at = src.indexOf("export async function applyDamageToActor(actor, damageData) {");
    expect(src.slice(at, at + 400)).toMatch(/recordDamageUndo\(actor, damageData\.sourceMessageId\)/);
  });
  it("За Гранью Человека предлагает откат после гашения карточки атаки; кнопка подключена", () => {
    const bh = fs.readFileSync(path.join(ROOT, "module/combat/beyond-human.mjs"), "utf8");
    expect(bh).toMatch(/postDamageUndoOffer\(message\)/);
    const hooks = fs.readFileSync(path.join(ROOT, "module/hooks.mjs"), "utf8");
    expect(hooks).toMatch(/rollbackDamageFrom\(el\.dataset\.sourceId, message\)/);
  });
});
