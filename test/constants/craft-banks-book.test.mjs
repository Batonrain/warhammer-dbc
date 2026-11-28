import { describe, it, expect } from "vitest";
import { CRAFT_CATEGORIES } from "../../module/constants/craft.mjs";

// Книга 09-00 «Крафт», таблица «Банки Успехов»: <0, 0, 1, 2, 3, 4, 5; null = «—».
const BOOK = {
  flamer:     [10, 10, 20, 40, 80, 200, 600],
  mechWeapon: [null, 25, 50, 100, 300, 1000, 2300],
  weaponMod:  [5, 10, 15, 30, 70, 160, 350],
  armor:      [10, 20, 40, 80, 200, 700, 1500],
  gear:       [5, 10, 20, 40, 100, 300, 700],
  skimmer:    [null, null, null, null, 700, 1200, 2000],
  demonHull:  [15, 20, 30, 50, 100, 175, 350]
};

describe("банки Успехов Крафта совпадают с таблицей книги", () => {
  for (const [key, banks] of Object.entries(BOOK)) {
    it(key, () => {
      expect(CRAFT_CATEGORIES.find(c => c.key === key)?.banks).toEqual(banks);
    });
  }
});
