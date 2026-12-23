// test/sheets/aspirations-place.test.mjs
//
// Стремления выбираются на вкладке «Досье» — и только там: рядом с расой,
// архетипами и происхождением. До 23.08.2026 выбор жил в шапке листа, до
// 23.12.2026 на «Записях». Одно поле стоит на одной поверхности.
//
// Проверяется разметка, а не рендер: Foundry в тестах не запускается, но
// расползание этих двух шаблонов видно и по их содержимому.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

const HEADER = read("templates/actor/parts/header.hbs");
const NOTES  = read("templates/actor/parts/tab-notes.hbs");
const DOSSIER = read("templates/actor/parts/tab-dossier.hbs");

describe("место Стремлений на листе", () => {
  it("выбор, «Своё» и очистка живут на «Досье»", () => {
    expect(DOSSIER).toContain("dossier.aspirations");
    expect(DOSSIER).toContain("aspir-select");
    expect(DOSSIER).toContain("aspir-custom-name");
    expect(DOSSIER).toContain("aspir-custom-mods");
    expect(DOSSIER).toContain("aspir-remove");
    expect(DOSSIER).toContain("Стремления");
  });

  it("бросок d10 и «без модификаторов» есть и на листе, и в Мастере (стр. 22)", () => {
    const WIZARD = read("templates/apps/character-wizard.hbs");
    for (const tpl of [DOSSIER, WIZARD]) {
      expect(tpl).toContain("aspir-roll");
      expect(tpl).toContain("aspir-nomods");
    }
  });

  it("«Выбрать Характеристики» есть и на листе, и в Мастере", () => {
    for (const tpl of [DOSSIER, read("templates/apps/character-wizard.hbs")]) expect(tpl).toContain("aspir-repick");
  });

  it("в стойке и на «Записях» Стремлений нет", () => {
    expect(HEADER).not.toContain("aspir");
    expect(NOTES).not.toMatch(/aspir-|aspirationSlots/);
  });
});
