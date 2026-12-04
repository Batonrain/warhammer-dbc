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

// Ритуальное убийство и срок T.b Ходов жертвы (стр. 291).
import { sacrificeWindow, sacrificeExpired } from "../../module/rules/sacrifice.mjs";
describe("Срок жертвы", () => {
  it("в бою: убита в Раунде 3, T.b 4 — Путь доступен до Раунда 7 включительно", () => {
    const k = sacrificeWindow({ victimTb: 4, round: 3 });
    expect(sacrificeExpired(k, { round: 7 })).toBe(false);
    expect(sacrificeExpired(k, { round: 8 })).toBe(true);
  });
  it("вне боя: T.b 3 → 15 секунд", () => {
    const k = sacrificeWindow({ victimTb: 3, worldTime: 100 });
    expect(sacrificeExpired(k, { worldTime: 115 })).toBe(false);
    expect(sacrificeExpired(k, { worldTime: 116 })).toBe(true);
  });
});

// Возврат QA 30.11 (crb-b п.3): убийство съедало ОД, каст не оплачивался, а
// подготовка Жертвы уже была стёрта. Стыковка по исходнику: снятие флага
// подготовки — только после успешной оплаты действия каста.
import fs from "node:fs";
describe("Жертва: подготовка снимается после оплаты каста (psychic.mjs)", () => {
  const src = fs.readFileSync("module/sheets/tabs/psychic.mjs", "utf8");
  it("unsetFlag подготовки — после payManifestAction и только при sacrificeConsume", () => {
    const pay = src.indexOf("const paidAction = await payManifestAction(actor, item, actionPlan);");
    const unset = src.indexOf(`if (sacrificeConsume) await actor.unsetFlag?.("warhammer-dbc", SACRIFICE_FLAG);`);
    expect(pay).toBeGreaterThan(0);
    expect(unset).toBeGreaterThan(pay);
    expect(src.match(/unsetFlag\?\.\("warhammer-dbc", SACRIFICE_FLAG\)/g)).toHaveLength(1);
  });
});
