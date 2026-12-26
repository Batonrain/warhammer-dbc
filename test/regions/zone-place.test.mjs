// Аудит 25.12, порция 3, п.1: стоячую зону игрока ставит ГМ — проверка просьбы.
import { describe, it, expect } from "vitest";
import { checkZoneRequest, zoneOwnerUuids } from "../../module/regions/zone-place.mjs";

const linger = { type: "lingerZone", system: { damageData: { attackerUuid: "Actor.a" } } };

describe("checkZoneRequest", () => {
  it("зона системы проходит, радиус режется до 150 м", () => {
    const v = checkZoneRequest({ behaviors: [linger], shapes: [{ type: "circle", radius: 99999 }] }, { pxPerMeter: 100 });
    expect(v.ok).toBe(true);
    expect(v.shapes[0].radius).toBe(15000);
  });
  it("чужой вид поведения (телепорт, макрос) — отказ", () => {
    expect(checkZoneRequest({ behaviors: [{ type: "executeMacro" }], shapes: [{}] }, { pxPerMeter: 100 }).ok).toBe(false);
  });
  it("зона урона без стрелка — отказ: сверять владение не с кем", () => {
    const nobody = { type: "lingerZone", system: { damageData: { rawDamage: 999 } } };
    expect(checkZoneRequest({ behaviors: [nobody], shapes: [{}] }, { pxPerMeter: 1 }).ok).toBe(false);
    expect(checkZoneRequest({ behaviors: [linger, nobody], shapes: [{}] }, { pxPerMeter: 1 }).ok).toBe(false);
    expect(checkZoneRequest({ behaviors: [{ type: "difficultTerrain", system: { smoke: true } }], shapes: [{}] }, { pxPerMeter: 1 }).ok).toBe(true);
  });
  it("без поведения или фигуры — отказ", () => {
    expect(checkZoneRequest({ behaviors: [], shapes: [{}] }, { pxPerMeter: 1 }).ok).toBe(false);
    expect(checkZoneRequest({ behaviors: [linger], shapes: [] }, { pxPerMeter: 1 }).ok).toBe(false);
  });
  it("владельцы зоны: стрелок, атакующий, хозяин Вихря", () => {
    expect(zoneOwnerUuids([linger, { system: { attackerUuid: "Actor.b" } }, { system: { ownerUuid: "Actor.a" } }]))
      .toEqual(["Actor.a", "Actor.b"]);
  });
});
