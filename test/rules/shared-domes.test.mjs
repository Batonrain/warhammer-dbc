// test/rules/shared-domes.test.mjs — купола одной природы в одном пространстве (стр. 240, 3-core-0139).
import { describe, it, expect } from "vitest";
import { sharedDomeOverloads } from "../../module/rules/shared-domes.mjs";

const dome = (nature = "technological", over = { }) => ({ type: "forcefield", name: "Рефрактор",
  system: { status: "active", shieldType: "dome", shieldNature: nature, overloadThreshold: 10, ...over } });
const actor = (items, size = 4) => ({ items, system: { size, sizeTotal: size } });

describe("Взаимная перегрузка куполов в Борьбе и верхом", () => {
  it("два техно-купола, Размер 4 и 5 — гаснут оба", () => {
    const a = actor([dome()]), b = actor([dome()], 5);
    expect(sharedDomeOverloads(a, b).map(x => x.actor)).toEqual([a, b]);
  });
  it("разная природа, разница Размеров 2, дефлектор или неперегружаемый — нет", () => {
    expect(sharedDomeOverloads(actor([dome()]), actor([dome("warp")]))).toEqual([]);
    expect(sharedDomeOverloads(actor([dome()], 4), actor([dome()], 6))).toEqual([]);
    expect(sharedDomeOverloads(actor([dome()]), actor([dome("technological", { shieldType: "deflector" })]))).toEqual([]);
    expect(sharedDomeOverloads(actor([dome()]), actor([dome("technological", { overloadThreshold: 0 })]))).toEqual([]);
  });
});

describe("Встроенный Рефрактор в одном пространстве", () => {
  it("с ним взаимной перегрузки нет (core стр. 263)", () => {
    const refractor = { ...dome(), name: "Embedded Refractor Field (Comm.Q) / Поле Встроенного Рефрактора (Comm.Q)" };
    expect(sharedDomeOverloads(actor([refractor]), actor([dome()]))).toEqual([]);
  });
});
