import { describe, it, expect } from "vitest";
import {
  variantInputType, variantPlate, variantDisabled, cellularVariantOptions, cellularRow, CELLULAR_UI
} from "../../module/rules/psy-variant.mjs";
import { CELLULAR_OPTIONS, cellularChoiceLimit } from "../../module/rules/cellular-control.mjs";

const keys = ["poison", "fatigue", "temperature", "vacuum", "breath", "sprint"];

describe("окно выбора варианта психосилы", () => {
  it("лимит 1 — кружки, 2 — галочки", () => {
    expect(variantInputType(1)).toBe("radio");
    expect(variantInputType(2)).toBe("checkbox");
  });

  it("плашка называет Успехи и сколько можно выбрать", () => {
    expect(variantPlate(5, cellularChoiceLimit(5))).toBe("Манифестация успешна: 5 Успехов → можно выбрать два эффекта");
    expect(variantPlate(1, cellularChoiceLimit(1))).toBe("Манифестация успешна: 1 Успех → можно выбрать один эффект");
    expect(variantPlate(3, 1)).toBe("Манифестация успешна: 3 Успеха → можно выбрать один эффект");
  });

  it("набран лимит галочек — остальные гаснут; меньше лимита — ничего не гаснет", () => {
    expect([...variantDisabled(keys, ["poison"], 2)]).toEqual([]);
    expect([...variantDisabled(keys, ["poison", "vacuum"], 2)]).toEqual(["fatigue", "temperature", "breath", "sprint"]);
    // кружки не гасим — выбор просто переключается
    expect([...variantDisabled(keys, ["poison"], 1)]).toEqual([]);
  });

  it("у каждого варианта Клеточного Контроля есть подпись и подсказка", () => {
    const opts = cellularVariantOptions();
    expect(opts.map(o => o.key)).toEqual(Object.keys(CELLULAR_OPTIONS));
    for (const o of opts) { expect(o.label).toBeTruthy(); expect(o.hint).toBeTruthy(); expect(CELLULAR_UI[o.key].short).toBeTruthy(); }
  });
});

describe("строка Клеточного Контроля на листе", () => {
  const power = (flags, sustained = true) => ({
    type: "psychicPower", name: "Cellular Control / Клеточный Контроль", uuid: "Actor.a.Item.p",
    system: { isSustained: sustained }, flags: { "warhammer-dbc": { cellularChoice: flags } }
  });

  it("поддерживаемая сила — короткие подписи выбранного", () => {
    expect(cellularRow(power(["poison", "temperature"]))).toEqual({ uuid: "Actor.a.Item.p", picked: true, text: "яды, холод/жара" });
  });

  it("ничего не выбрано (отменили окно) — «эффект не выбран» и кнопка выбрать", () => {
    expect(cellularRow(power([]))).toMatchObject({ picked: false, text: "эффект не выбран" });
  });

  it("не поддерживается или другая сила — строки нет", () => {
    expect(cellularRow(power(["poison"], false))).toBeNull();
    expect(cellularRow({ type: "psychicPower", name: "Flesh Mould", system: { isSustained: true } })).toBeNull();
  });
});
