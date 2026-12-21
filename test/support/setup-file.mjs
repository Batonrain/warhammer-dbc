// test/support/setup-file.mjs
//
// Выполняется перед каждым тестовым файлом (vitest.config.mjs → setupFiles).
// Прогон идёт без изоляции: модули системы грузятся в воркере один раз, и всё,
// что файл поменял в общем состоянии, увидел бы следующий. Здесь каждый файл
// получает то же начало, что при изоляции, но без повторной загрузки модулей.
// Изолированным файлам он тоже нужен: процесс воркера переиспользуется, кэш
// модулей сбрасывается, а глобали прежнего файла остаются.
import fs from "node:fs";
import path from "node:path";
import { expect } from "vitest";
import { installFoundryGlobals, removeFoundryGlobals } from "./foundry-stub.mjs";

const STUB = path.resolve(import.meta.dirname, "foundry-stub.mjs");
const TEST_ROOT = path.resolve(import.meta.dirname, "..");

/**
 * Подключает ли файл заглушку Foundry — сам или через вспомогательные модули
 * в test/ (combat-fixtures.mjs и т. п.). Ответы копятся на весь воркер.
 */
function importsStub(file, seen = new Set()) {
  const cache = (globalThis.__wdbcImportsStub ??= new Map());
  if (cache.has(file)) return cache.get(file);
  if (seen.has(file)) return false;
  seen.add(file);
  let src = "";
  try { src = fs.readFileSync(file, "utf8"); } catch { /* нет файла — нет и заглушки */ }
  let found = false;
  for (const [, spec] of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
    const dep = path.resolve(path.dirname(file), spec);
    if (dep === STUB || (dep.startsWith(TEST_ROOT) && importsStub(dep, seen))) { found = true; break; }
  }
  cache.set(file, found);
  return found;
}

// Глобали, которые тесты ставят сами (DOM в node нет). Оставленный чужим файлом
// document без addEventListener ронял загрузку module/apps/psy-variant-choice.mjs,
// а недогруженный модуль остаётся в кэше воркера и ломает всех следующих.
for (const key of ["document", "window", "HTMLElement", "__mode", "__testResult"]) delete globalThis[key];

// Глобали Foundry: файлу с заглушкой — свежие (тесты их правят и подменяют),
// файлу без неё — никаких, как при изоляции.
const testPath = path.resolve(expect.getState().testPath ?? "");
if (importsStub(testPath)) installFoundryGlobals();
else removeFoundryGlobals();

