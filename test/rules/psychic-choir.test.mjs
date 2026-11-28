// test/rules/psychic-choir.test.mjs
//
// Путь «Психический Хор» (книга стр. 291, core-5 п.8): +1 бPR Хормейстеру за
// каждого Хориста (псайкеры в радиусе W.b м); суммарный бPR не выше P.b +1 за
// каждый уровень Forbidden Lore (Warp) выше +0. Хористы не манифестируют и не
// поддерживают, пока связаны.

import { describe, it, expect } from "vitest";
import { choirCap, choirBonus, choirBlocksManifest, CHOIR_FLAG } from "../../module/rules/psychic-choir.mjs";

const master = (rank, { pb = 4, bpr = 2 } = {}) => ({
  uuid: "Actor.m", system: { psyker: { rating: bpr }, characteristics: { per: { bonus: pb } },
    groupSkills: { forbiddenLore: rank ? [{ specialty: "Warp", rank }] : [] } }
});

describe("Психический Хор", () => {
  it("потолок бPR: P.b + уровни выше +0", () => {
    expect(choirCap(master("knows"))).toBe(4);
    expect(choirCap(master("trained"))).toBe(5);
    expect(choirCap(master("expert"))).toBe(7);
  });
  it("+1 за Хориста, но не выше потолка", () => {
    expect(choirBonus(master("knows", { bpr: 2 }), 1)).toBe(1);
    expect(choirBonus(master("knows", { bpr: 2 }), 5)).toBe(2);   // 2 + 2 = P.b 4
    expect(choirBonus(master("knows", { bpr: 4 }), 3)).toBe(0);   // уже на потолке
  });
  it("Хорист, связанный с Хормейстером, не манифестирует", () => {
    const m = { uuid: "Actor.m", getFlag: (_s, k) => (k === CHOIR_FLAG ? { members: ["Actor.c1"] } : undefined) };
    expect(choirBlocksManifest({ uuid: "Actor.c1" }, [m])).toBe(m);
    expect(choirBlocksManifest({ uuid: "Actor.c2" }, [m])).toBeNull();
  });
});
