// test/rules/ammo-scar.test.mjs — Токс Спрэй (стр. 206): «перманентно уменьшает
// Надежность оружия на 1, даже после зарядки другого топлива»; Алхим-Укрепление
// (стр. 202) игнорирует это уменьшение.
import { describe, it, expect } from "vitest";
import { ammoScarKey, ammoScarPatch, ammoScarReliability } from "../../module/rules/ammo-scar.mjs";

const tox = { name: "Tox Spray / Токс спрей", system: { permReliabilityMod: -1 } };
const fuel = { name: "Promethium / Прометий", system: {} };
const gun = (scars) => ({ flags: scars ? { "warhammer-dbc": { ammoScars: scars } } : {} });

describe("Токс Спрэй оставляет метку на оружии", () => {
  it("ключ — английское имя без точек", () => {
    expect(ammoScarKey(tox)).toBe("tox_spray");
  });
  it("первая зарядка — метка −1", () => {
    expect(ammoScarPatch(gun(), tox)).toEqual({ key: "tox_spray", value: -1 });
  });
  it("повторная зарядка не копит", () => {
    expect(ammoScarPatch(gun({ tox_spray: -1 }), tox)).toBeNull();
  });
  it("обычное топливо меток не ставит", () => {
    expect(ammoScarPatch(gun(), fuel)).toBeNull();
  });
  it("метка читается и после смены топлива", () => {
    expect(ammoScarReliability(gun({ tox_spray: -1 }), [])).toBe(-1);
  });
  it("Алхим-Укрепление гасит метку", () => {
    expect(ammoScarReliability(gun({ tox_spray: -1 }), ["Alchem Reinforcement / Алхим-Укрепление"])).toBe(0);
  });
});
