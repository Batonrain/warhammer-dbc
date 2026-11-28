// test/rules/sacrifice-path.test.mjs
//
// Путь «Жертва» (книга стр. 291, core-5 п.8): +1 эPR за каждый нечётный Успех
// теста подготовки (Forbidden Lore (Warp)+0), не больше уровня продвижения
// Навыка: +0 — 2, +10 — 3, +20 — 4, +30 — 5, Mastery — 6. Феномен/Прорыв не в
// Усиленном режиме игнорируется — тело жертвы рассыпается пеплом.

import { describe, it, expect } from "vitest";
import { sacrificeCap, sacrificeEprBonus, sacrificeIgnoresPhenomena, warpLoreRank } from "../../module/rules/sacrifice.mjs";

const actor = (rank, mastery = false) => ({
  items: mastery ? [{ type: "talent", name: "Mastery / Мастерство", system: { specialization: "Forbidden Lore (Warp)" } }] : [],
  system: { groupSkills: { forbiddenLore: rank ? [{ specialty: "Warp", rank }] : [] } }
});

describe("Путь «Жертва»", () => {
  it("потолок по уровню Forbidden Lore (Warp)", () => {
    expect(sacrificeCap(actor("knows"))).toBe(2);
    expect(sacrificeCap(actor("trained"))).toBe(3);
    expect(sacrificeCap(actor("veteran"))).toBe(4);
    expect(sacrificeCap(actor("expert"))).toBe(5);
    expect(sacrificeCap(actor("expert", true))).toBe(6);
    expect(sacrificeCap(actor(""))).toBe(0);                 // Навыка нет — Пути нет
    expect(warpLoreRank(actor("veteran"))).toBe("veteran");
  });
  it("+1 за каждый нечётный Успех: 1→1, 2→1, 3→2, 5→3; потолок", () => {
    const a = actor("expert", true);
    expect([1, 2, 3, 4, 5].map(d => sacrificeEprBonus(a, d))).toEqual([1, 1, 2, 2, 3]);
    expect(sacrificeEprBonus(actor("knows"), 9)).toBe(2);
    expect(sacrificeEprBonus(a, 0)).toBe(0);
  });
  it("Феномен игнорируется вне Усиленного режима", () => {
    expect(sacrificeIgnoresPhenomena("normal")).toBe(true);
    expect(sacrificeIgnoresPhenomena("safe")).toBe(true);
    expect(sacrificeIgnoresPhenomena("push")).toBe(false);
  });
});
