// test/rules/fail-undo-writers.test.mjs
//
// failundo п.2 (task-e30b): тесты Демона (Нестабильность, Против Экзорцизма),
// Командования Отряда и Расстройств кладут откат последствий провала во флаг
// карточки — тогда переброс за Очко и «Провал → Успех» снимают наложенный Шок.
// Сторож по исходнику: на каждый resolveKindOutcome файла — свой флаг отката.

import { describe, it, expect } from "vitest";
import fs from "node:fs";

const FILES = ["module/sheets/daemon-sheet.mjs", "module/sheets/squad-sheet.mjs", "module/sheets/tabs/disorders.mjs"];
const count = (s, re) => (s.match(re) ?? []).length;

describe("откат последствий провала пишут все тесты с общим исходом", () => {
  for (const f of FILES) {
    it(f, () => {
      const s = fs.readFileSync(f, "utf8");
      const tests = count(s, /await resolveKindOutcome\(/g);
      expect(tests).toBeGreaterThan(0);
      expect(count(s, /failUndo: cardFailUndo\(/g)).toBe(tests);
    });
  }
});
