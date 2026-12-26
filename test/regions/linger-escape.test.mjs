// Зона «Остаётся» (core стр. 169): кто и когда получает попадание, выход из огня и химии.
import { describe, it, expect, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { lingerEscapeAllowed, baseAreaPoints, coveredShare, canStepOut } from "../../module/rules/linger-escape.mjs";

describe("выход из зоны «Остаётся»: правило", () => {
  it("только огонь E(Fl) и химия C", () => {
    expect(lingerEscapeAllowed({ damageType: "energy", damageSubtype: "flame" })).toBe(true);
    expect(lingerEscapeAllowed({ damageType: "chemical", damageSubtype: "toxic" })).toBe(true);
    expect(lingerEscapeAllowed({ damageType: "energy", damageSubtype: "electrical" })).toBe(false);
    expect(lingerEscapeAllowed({ damageType: "impact" })).toBe(false);
  });
  it("доля базы под шаблоном: половина и меньше — выйти можно", () => {
    const pts = baseAreaPoints({ x: 0, y: 0 }, 50);
    expect(pts).toHaveLength(21);
    expect(coveredShare(pts, () => true)).toBe(1);
    expect(canStepOut(coveredShare(pts, p => p.x > 1))).toBe(true);   // правая половина без центра
    expect(canStepOut(coveredShare(pts, p => p.x > -30))).toBe(false); // накрыта почти вся
  });
});

describe("зона «Остаётся»: когда бьёт", () => {
  const setup = async () => {
    const { LingerZoneBehaviorType } = await import("../../module/regions/linger-zone.mjs");
    globalThis.game = { ...globalThis.game, user: { isGM: true }, users: { activeGM: { isSelf: true } }, combat: { id: "c", round: 2, turn: 0 } };
    const sys = Object.create(LingerZoneBehaviorType.prototype);
    Object.defineProperty(sys, "region", { value: null });
    Object.defineProperty(sys, "behavior", { value: { update: vi.fn(async () => {}) } });
    Object.assign(sys, { mode: "", damageData: {}, hitLog: {} });
    sys._hitActor = vi.fn(async () => {});
    const actor = { name: "Гвардеец", uuid: "Actor.g", items: [], getFlag: () => null };
    const ev = (name, id = "tokA") => ({ name, data: { token: { id, actor } } });
    const fire = (name, id) => LingerZoneBehaviorType.events[name].call(sys, ev(name, id));
    return { sys, fire };
  };
  it("начало Хода не бьёт; конец Хода в зоне — бьёт", async () => {
    const { sys, fire } = await setup();
    await fire(CONST.REGION_EVENTS.TOKEN_TURN_START);
    expect(sys._hitActor).not.toHaveBeenCalled();
    await fire(CONST.REGION_EVENTS.TOKEN_TURN_END);
    expect(sys._hitActor).toHaveBeenCalledTimes(1);
  });
  it("вошёл и закончил Ход в зоне — одно попадание за Раунд, в следующем Раунде снова", async () => {
    const { sys, fire } = await setup();
    await fire(CONST.REGION_EVENTS.TOKEN_ENTER, "tokB");
    await fire(CONST.REGION_EVENTS.TOKEN_TURN_END, "tokB");
    expect(sys._hitActor).toHaveBeenCalledTimes(1);
    globalThis.game.combat = { id: "c", round: 3, turn: 1 };
    await fire(CONST.REGION_EVENTS.TOKEN_ENTER, "tokB");
    expect(sys._hitActor).toHaveBeenCalledTimes(2);
  });
});

describe("доля базы под зоной: документ токена из события региона", () => {
  it("принимает TokenDocument (без .document и .center) и считает по итоговой позиции", async () => {
    const { tokenBaseShare } = await import("../../module/combat/templates.mjs");
    globalThis.canvas = { ...(globalThis.canvas ?? {}), grid: { size: 100 } };
    const doc = { x: 0, y: 0, width: 1, height: 1, elevation: 0, _source: { x: 0, y: 0, width: 1, height: 1 } };
    const region = { testPoint: p => p.x > 50 };   // правая половина клетки
    const share = tokenBaseShare(doc, region);
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.6);
  });
});

describe("зона «Остаётся»: возврат QA 20:35", () => {
  it("доля базы — по концу движения, а не по точке, где токен пересёк границу", async () => {
    const { tokenBaseShare } = await import("../../module/combat/templates.mjs");
    globalThis.canvas = { ...(globalThis.canvas ?? {}), grid: { size: 100 } };
    const doc = { x: 0, y: 0, width: 1, height: 1, elevation: 0, _source: { x: 0, y: 0, width: 1, height: 1 } };
    const region = { testPoint: p => p.x < 100 };           // зона — первая клетка
    expect(tokenBaseShare(doc, region)).toBe(1);             // промежуточная точка: целиком внутри
    expect(tokenBaseShare(doc, region, { x: 300, y: 0 })).toBe(0); // прошёл насквозь — снаружи
  });
  it("конец Хода в последнем Раунде: зону уже сняли — попадание всё равно проходит", async () => {
    const { LingerZoneBehaviorType } = await import("../../module/regions/linger-zone.mjs");
    globalThis.game = { ...globalThis.game, user: { isGM: true }, users: { activeGM: { isSelf: true } }, combat: { id: "c", round: 4, turn: 0 } };
    const sys = Object.create(LingerZoneBehaviorType.prototype);
    const region = { id: "r1", name: "Огонь", parent: { regions: new Map() } }; // на сцене зоны уже нет
    Object.defineProperty(sys, "region", { value: region });
    Object.defineProperty(sys, "behavior", { value: { parent: region, update: vi.fn(async () => { throw new Error("undefined id [r1] does not exist"); }) } });
    Object.assign(sys, { mode: "", damageData: {}, hitLog: {} });
    sys._hitActor = vi.fn(async () => {});
    const actor = { name: "Гвардеец", uuid: "Actor.g", items: [], getFlag: () => null };
    await LingerZoneBehaviorType.events[CONST.REGION_EVENTS.TOKEN_TURN_END]
      .call(sys, { name: CONST.REGION_EVENTS.TOKEN_TURN_END, data: { token: { id: "tokZ", actor } } });
    expect(sys._hitActor).toHaveBeenCalledTimes(1);
  });
});

describe("конец пути движения (QA 21:24)", () => {
  it("последняя точка оставшегося пути, а не конец отрезка у границы", async () => {
    const { movementEnd } = await import("../../module/regions/linger-zone.mjs");
    expect(movementEnd({ destination: { x: 1822, y: 3089 }, pending: { waypoints: [{ x: 1900, y: 3050 }, { x: 2000, y: 3000 }] } }))
      .toEqual({ x: 2000, y: 3000 });
    expect(movementEnd({ destination: { x: 5, y: 6 }, pending: { waypoints: [] } })).toEqual({ x: 5, y: 6 });
    expect(movementEnd(null)).toBeNull();
  });
});
