// test/rules/psy-matrix.test.mjs — Матрица Тантал (стр. 224) и Телесная Конверсия (стр. 291).
import { describe, it, expect } from "vitest";
import { corpusConversionMode, corpusBonusSuccesses } from "../../module/rules/psy-matrix.mjs";

const sword = { id: "w", type: "weapon", name: "Force Sword", system: { equipped: true } };
const matrix = { id: "m", type: "weaponMod", name: "Tantalus Matrix / Матрица Тантал", system: { installedOn: "w" } };
const actor = (items, system = {}) => ({ items, system });

describe("Телесная Конверсия и Матрица Тантал", () => {
  it("обычный псайкер без матрицы — 1d10, полный T.b", () => {
    expect(corpusConversionMode(actor([sword]))).toMatchObject({ allowed: true, die: "1d10", half: false });
  });
  it("с матрицей в руках — 1d5", () => {
    expect(corpusConversionMode(actor([sword, matrix])).die).toBe("1d5");
  });
  it("Астартес без матрицы — нельзя", () => {
    expect(corpusConversionMode(actor([sword]), { astartes: true }).allowed).toBe(false);
  });
  it("Астартес с матрицей — можно, 1d10 и ½ Успехов", () => {
    expect(corpusConversionMode(actor([sword, matrix]), { astartes: true })).toMatchObject({ allowed: true, die: "1d10", half: true });
  });
  it("Демонхост с матрицей — можно; демон — нет", () => {
    expect(corpusConversionMode(actor([sword, matrix], { daemonhost: true }), { daemon: true }).allowed).toBe(true);
    expect(corpusConversionMode(actor([sword, matrix]), { daemon: true }).allowed).toBe(false);
  });
  it("матрица в неэкипированном оружии не работает", () => {
    expect(corpusConversionMode(actor([{ ...sword, system: { equipped: false } }, matrix])).die).toBe("1d10");
  });
  it("½ T.b окр.▲: 5 → 3", () => expect(corpusBonusSuccesses(5, true)).toBe(3));
});

// Психический Хор (стр. 291): распад связи и развеивание сил на хоровом бPR.
import { choirBreaks, choirPowersToDispel } from "../../module/rules/psychic-choir.mjs";
describe("Распад Психического Хора", () => {
  it("W.b 4: дальше 20 м и без сознания — выпадают", () => {
    const r = choirBreaks({ masterWb: 4, members: [
      { uuid: "a", down: false, distance: 10 }, { uuid: "b", down: false, distance: 21 }, { uuid: "c", down: true, distance: 2 }] });
    expect(r).toEqual({ keep: ["a"], broken: ["b", "c"] });
  });
  it("Хормейстер без сознания — рвутся все", () => {
    expect(choirBreaks({ masterDown: true, masterWb: 4, members: [{ uuid: "a", down: false, distance: 1 }] }).broken).toEqual(["a"]);
  });
  it("развеиваются только силы на большем бPR", () => {
    const p = (b) => ({ system: { isSustained: true }, flags: { "warhammer-dbc": { choirCastBonus: b } } });
    expect(choirPowersToDispel([p(3), p(1), { system: { isSustained: true }, flags: {} }], 2)).toHaveLength(1);
  });
});
