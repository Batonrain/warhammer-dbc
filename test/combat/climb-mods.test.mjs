// test/combat/climb-mods.test.mjs
// QA core-4 п.11: Альпинистская Разгрузка (+30, сама, область «Карабканье») доходит
// до теста; общий бонус Athletics не задваивается (его уже кладёт сбор теста).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { climbOnlyMods } from "../../module/combat/movement-actions.mjs";

const actorWith = entries => {
  const item = { id: "g", name: "Снаряжение", type: "gear", system: { equipped: true },
    flags: { "warhammer-dbc": { mechanics: [{ id: "g1", operator: "AND", entries }] } } };
  return { items: Object.assign([item], { contents: [item] }), system: { characteristics: {} } };
};

describe("climbOnlyMods", () => {
  it("+30 Разгрузки (modAuto, climbing) — есть; +10 Athletics — нет", () => {
    const a = actorWith([
      { id: "e1", kind: "testMod", modScope: "climbing", modValueMode: "flat", value: 30, modAuto: true, label: "Разгрузка" },
      { id: "e2", kind: "testMod", modScope: "skill", skillKey: "athletics", modValueMode: "flat", value: 10, label: "Атлет" }
    ]);
    const mods = climbOnlyMods(a);
    expect(mods.map(m => m.value)).toEqual([30]);
  });
});

// Возврат QA 07.12: «+20 Карабканье» Бионической Руки Best.Q (Магнитный захват) — где галочка?
// В окне Карабканья галочек нет: бонус встаёт в «Доп. мод» сам, если выбран этот эффект.
describe("Бионическая Рука Best.Q: Магнитный захват", async () => {
  const { packDocByFileHint } = await import("../support/pack-doc.mjs");
  const doc = packDocByFileHint("packs-src/implants/Бионика/Bionic_Arm__Standard____Бионическая_Рука_0k3GiXwu7JTS57ni.json");
  const arm = chosen => ({ ...doc, id: "arm", system: { ...doc.system, quality: "best", chosenEffects: chosen },
    getFlag: (_s, k) => (k === "installed" ? "rightArm" : undefined) });
  const actor = item => ({ items: Object.assign([item], { contents: [item] }), system: { characteristics: {} } });
  it("выбран захват — +20 в Карабканье само; другой эффект — нет", () => {
    expect(climbOnlyMods(actor(arm([{ label: "Магнитный захват" }]))).map(m => m.value)).toEqual([20]);
    expect(climbOnlyMods(actor(arm([{ label: "Полость" }])))).toEqual([]);
  });
});
