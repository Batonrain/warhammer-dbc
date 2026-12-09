// test/combat/actor-control.test.mjs — «Под контролем»: виды, значки, сроки, влияние на бой.
import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { PACK_SCAN_TIMEOUT, allPackDocuments } from "../support/pack-docs.mjs";
import { CONTROL_POWERS, CONTROL_KINDS, buildControlFlag, controlLabel, skillChanges, sourceHolds, isLashed, controlBlocksMental, harbingerPr, confessionInfoguard, controlledList }
  from "../../module/rules/actor-control.mjs";
import { controlPowerOf, controlDirty } from "../../module/combat/actor-control-sync.mjs";
import { readMirror, mirrorHint } from "../../module/rules/condition-mirrors.mjs";
import { isMentalActionBlocked, itemHasName } from "../../module/rules/predicates.mjs";
import { otherFate, avoidFate } from "../../module/rules/psy-arms.mjs";

const NS = "warhammer-dbc";
const actor = (flags = {}, chars = {}) => ({ items: [], system: { conditions: {}, characteristics: Object.fromEntries(Object.entries(chars).map(([k, total]) => [k, { total }])) }, flags: { [NS]: flags } });
const under = (kind, extra = {}) => actor({ controlledBy: { controllerUuid: "Actor.c", kind, ...extra } });

describe("источники", () => {
  it("каждая сила и Техночудо есть в паке и опознаётся по имени", () => {
    const docs = ["psychic-powers", "tech-powers"].flatMap(p => allPackDocuments(p).map(({ doc }) => doc));
    for (const [key, { name }] of Object.entries(CONTROL_POWERS)) {
      const doc = docs.find(d => itemHasName(d, name));
      expect(doc, name).toBeTruthy();
      expect(controlPowerOf(doc), name).toBe(key);
      expect(CONTROL_KINDS[key]).toBeTruthy();
    }
    expect(controlPowerOf({ type: "talent", name: "Enthrall" })).toBe("");
  }, PACK_SCAN_TIMEOUT);
  it("держится: Плеть — срок, Порабощение — поддержание, Нумерика — Процесс", () => {
    expect(sourceHolds("lash", { flags: { [NS]: { psyTimed: { unit: "round" } } } })).toBe(true);
    expect(sourceHolds("lash", { flags: {} })).toBe(false);
    expect(sourceHolds("enthrall", { system: { isSustained: false } })).toBe(false);
    expect(sourceHolds("numerica", { system: { sustained: true } })).toBe(true);
    expect(sourceHolds("sheev", {})).toBe(true);
  });
});

describe("флаг и значки", () => {
  it("extra дополняет флаг и задаёт готовый срок", () => {
    expect(buildControlFlag("Actor.c", { sourceItemUuid: "Item.p", extra: { kind: "lash", unit: "round", combatId: "c1", expiresAtRound: 4 } }))
      .toEqual({ controllerUuid: "Actor.c", sourceItemUuid: "Item.p", permanent: false, unit: "round", kind: "lash", combatId: "c1", expiresAtRound: 4 });
  });
  it("«Под контролем» и «Контролирует» читают свои флаги", () => {
    const t = under("harbinger", { controllerUuid: "", controllerName: "ГМ" });
    expect(readMirror(t, "controlled")).toBe(true);
    expect(mirrorHint(t, "controlled")).toBe("Предвестник — ГМ");
    const c = actor({ controls: [{ uuid: "Actor.t", name: "Жертва", kind: "lash" }] });
    expect(readMirror(c, "controlling")).toBe(true);
    expect(mirrorHint(c, "controlling")).toBe("Плеть Подчинения — Жертва");
    expect(readMirror(actor(), "controlled") || readMirror(actor(), "controlling")).toBe(false);
    expect(controlledList(actor())).toEqual([]);
    expect(controlLabel({}, "Имя")).toBe("Имя");
  });
  it("без контроля чужие правки флагов ничего не запускают", () => {
    const changes = { flags: { [NS]: { x: 1 } } };
    expect(controlDirty({ ...actor(), getFlag: () => null }, changes)).toBe(false);
    expect(controlDirty(under("lash"), changes)).toBe(true);
    expect(controlDirty(under("lash"), { system: {} })).toBe(false);
  });
});

describe("влияние", () => {
  it("Плеть и Нумерика запрещают Ментальные действия, Плеть — ещё и режет экономику", () => {
    expect([isLashed(under("lash")), isLashed(under("enthrall"))]).toEqual([true, false]);
    expect([controlBlocksMental(under("numerica")), controlBlocksMental(under("compel"))]).toEqual([true, false]);
    expect([isMentalActionBlocked(under("lash")), isMentalActionBlocked(actor())]).toEqual([true, false]);
  });
  it("WS/BS контролёра — только если выше", () => {
    expect(skillChanges(actor({}, { ws: 30, bs: 50 }), actor({}, { ws: 45, bs: 40 })).map(c => [c.key, c.value])).toEqual([["system.characteristics.ws.totalFx", 15]]);
  });
  it("Предвестник: любой бросок — Успех с PR Успехов", () => {
    const h = under("harbinger", { pr: 8 });
    expect(harbingerPr(h)).toBe(8);
    expect(otherFate(h, { success: false, deg: 4 })).toMatchObject({ success: true, deg: 8 });
    expect(avoidFate(h, { success: false, deg: 1 })).toMatchObject({ success: true, deg: 8 });
    expect(otherFate(actor(), { success: false, deg: 4 })).toMatchObject({ success: false, deg: 4 });
  });
  it("Исповедь: +½Cor.b ▲ Инфограждению против всех, кроме хозяина", () => {
    const m = under("confession", { corb: 7 });
    expect([confessionInfoguard(m, "Actor.x"), confessionInfoguard(m, "Actor.c"), confessionInfoguard(actor(), "Actor.x")]).toEqual([4, 0, 0]);
  });
});
