// test/combat/runic-weaves-card-once.test.mjs
//
// Живая проверка QA 28.11 (core-9): кнопки Лабиринта Трещин и Чёрного Языка под
// одним Феноменом жмутся многократно и обе — колбэк runCardOnce не возвращал
// true, отметка карточки (PHEN_REPLACED_KEY) не ставилась
// (combat/card-once.mjs: done = !!(await run())).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../module/combat/runic-weaves.mjs", import.meta.url), "utf8");
const body = name => {
  const i = src.indexOf(`export async function ${name}`);
  const j = src.indexOf("\nexport ", i + 10);
  return src.slice(i, j === -1 ? undefined : j);
};

describe("Лабиринт Трещин и Чёрный Язык: одна замена Феномена на карточку", () => {
  for (const fn of ["handleLabyrinthClick", "handleBlackTongueClick"]) {
    it(`${fn}: колбэк runCardOnce возвращает true`, () => {
      const b = body(fn);
      expect(b).toMatch(/runCardOnce\(message, PHEN_REPLACED_KEY/);
      expect(b).toMatch(/return true;[^\n]*\n\s*\}, "С этой карточки/);
    });
  }
});
