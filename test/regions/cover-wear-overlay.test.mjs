// test/regions/cover-wear-overlay.test.mjs
//
// Вид зоны Укрытия по износу (макет п.4): стили, пунктир по контуру, подпись.
// Отрисовка канвас-зависима и здесь не тестируется (прецедент — aura-rings).

import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import { WEAR_STYLES, dashPolygon, coverHoverLabel } from "../../module/regions/cover-wear-overlay.mjs";

describe("вид износа", () => {
  it("повреждено — жёлтый пунктир, разрушено — серая штриховка, целое — без отрисовки", () => {
    expect(WEAR_STYLES.damaged).toMatchObject({ color: 0xe0a030 });
    expect(WEAR_STYLES.damaged.dash).toBeTruthy();
    expect(WEAR_STYLES.destroyed.hatch).toBeGreaterThan(0);
    expect(WEAR_STYLES.intact).toBeUndefined();
  });
  it("пунктир обходит замкнутый квадрат 100×100 по всем четырём сторонам", () => {
    const segs = dashPolygon([0, 0, 100, 0, 100, 100, 0, 100], [12, 8]);
    expect(segs.length).toBe(20);
    expect(segs.at(-1)[3]).toBeLessThanOrEqual(100);
  });
  it("подпись: готовая от Кода или «🧱 Укрытие ap/max AP»", () => {
    expect(coverHoverLabel({ ap: 7, max: 16 })).toBe("🧱 Укрытие 7/16 AP");
    expect(coverHoverLabel({ ap: 8, max: 8, label: "🧱 Павеза: не изнашивается" })).toBe("🧱 Павеза: не изнашивается");
    expect(coverHoverLabel(null)).toBe("");
  });
});
