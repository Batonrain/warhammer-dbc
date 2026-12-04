// test/constants/armor-quality-view.test.mjs — качество брони на листе (макет UI, вариант Б, 03.12):
// подпись, класс цвета, подсказка и строка для вкладки Бой строятся из qualityEffects (core стр. 165, 227).
import { describe, it, expect } from "vitest";
import { armorQualityView, armorQualityEffectText, wornArmorQuality } from "../../module/constants/quality.mjs";
import fs from "node:fs";
import path from "node:path";

const armor = (quality, extra = {}) => ({ type: "armor", name: "Панцирь", system: { quality, equipped: true, ...extra } });

describe("armorQualityView", () => {
  it("Обычная — пусто", () => {
    expect(armorQualityView(armor("common"))).toEqual({ qualityLabel: "", qualityClass: "", qualityHint: "", effectText: "" });
  });
  it("Хорошая — подпись, класс, строка из примера UI", () => {
    const v = armorQualityView(armor("good"));
    expect(v.qualityLabel).toBe("Хорошее");
    expect(v.qualityClass).toBe("q-good");
    expect(v.effectText).toBe("врагу −10 на Избирательную атаку по сочленениям и визору; потолок Ловкости +5");
    expect(v.qualityHint).toMatch(/^−10 на Избирательные атаки/);
  });
  it("Низкая и Высшая", () => {
    expect(armorQualityEffectText(armor("poor"))).toBe("−10 на все тесты Ловкости; потолок Ловкости −10");
    expect(armorQualityEffectText(armor("best")))
      .toBe("врагу −10 на Избирательную атаку по сочленениям и визору; Броня +1 на все части тела, +2 в сочленениях; потолок Ловкости +10");
    expect(armorQualityView(armor("best")).qualityLabel).toBe("Высшее");
    expect(armorQualityView(armor("poor")).qualityClass).toBe("q-poor");
  });
  it("друкхарийская — своя таблица, без штрафа по сочленениям", () => {
    expect(armorQualityEffectText(armor("good", { drukhari: true }))).toBe("Броня +1 на все части тела");
  });
});

describe("wornArmorQuality", () => {
  it("только надетая и не Обычная", () => {
    const items = [armor("good"), armor("common"), { ...armor("best"), system: { quality: "best", equipped: false } }, { type: "weapon", system: { quality: "best", equipped: true } }];
    expect(wornArmorQuality(items)).toEqual([{ name: "Панцирь", qualityLabel: "Хорошее", qualityClass: "q-good",
      effectText: "врагу −10 на Избирательную атаку по сочленениям и визору; потолок Ловкости +5" }]);
  });
  it("лист отдаёт поля в контекст (sheet-helpers.mjs)", () => {
    const src = fs.readFileSync(path.resolve(import.meta.dirname, "../../module/sheets/sheet-helpers.mjs"), "utf8");
    expect(src).toContain("context.wornArmorQuality = wornArmorQuality(armorItems);");
    expect(src).toMatch(/qualityLabel, qualityClass, qualityHint \}\)\)\(armorQualityView\(i\)\)/);
  });
});
