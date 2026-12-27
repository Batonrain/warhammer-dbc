// test/sheets/item-checkbox-size.test.mjs
//
// QA 27.12, фидбек п. 9: Foundry рисует галочку значком размера --checkbox-size (20px); поле уже значка —
// квадрат налезает на первую букву подписи («Включена» у силовой брони, «Включаемая» у снаряжения).

import { describe, it, expect } from "vitest";
import fs from "node:fs";

const css = fs.readFileSync(new URL("../../styles/sheets/item-sheet.css", import.meta.url), "utf8");
const rule = sel => css.slice(css.indexOf(`${sel} {`), css.indexOf("}", css.indexOf(`${sel} {`)));

describe("галочки в подписях листа предмета — ширина по значку", () => {
  for (const sel of ['.warhammer-dbc .drug-fx-cb-label input[type="checkbox"]', '.ammo-type-cb-label input[type="checkbox"]']) {
    it(sel, () => {
      const r = rule(sel);
      expect(r).toMatch(/width: var\(--checkbox-size/);
      expect(r).toMatch(/height: var\(--checkbox-size/);
      expect(r).not.toMatch(/width: 13px/);
    });
  }
});
