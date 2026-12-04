// test/rules/blunted-corruption.test.mjs
// Blunted (X) (core-12-m п.9): «При получении Порчи уменьшает её на X… Не
// может иметь Трейты Daemonic, Psyber, Psyker, Soul-Bound или Warp Instability».
import { describe, it, expect } from "vitest";
import { bluntedCorruption, bluntedRating } from "../../module/rules/blunted.mjs";

const trait = (name, rating) => ({ type: "trait", name, system: { hasRating: rating != null, rating } });
const who = (...items) => ({ system: {}, items });

describe("Затупленный и Порча", () => {
  it("Blunted (2) получает 5 — прибавилось 3", () => {
    expect(bluntedCorruption(who(trait("Blunted / Затупленный", 2)), 10, 15)).toBe(13);
  });
  it("получает 1 при X 2 — не прибавилось, но и не убавилось", () => {
    expect(bluntedCorruption(who(trait("Blunted / Затупленный", 2)), 10, 11)).toBe(10);
  });
  it("снижение Порчи не трогает", () => {
    expect(bluntedCorruption(who(trait("Blunted / Затупленный", 2)), 10, 4)).toBe(4);
  });
  it("с Трейтом Psyker Затупленность не действует", () => {
    const a = who(trait("Blunted / Затупленный", 2), trait("Psyker / Псайкер", 1));
    expect(bluntedRating(a)).toBe(null);
    expect(bluntedCorruption(a, 10, 15)).toBe(15);
  });
});
