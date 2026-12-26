// Аудит 25.12, порция 3, п.13: иконки предметов паков ссылаются на существующие файлы
// системы (weapon-ranged.svg и ritual.svg не существовали — у 18 предметов пустая картинка).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []);

describe("иконки item-icons в паках существуют", () => {
  it("каждая ссылка systems/warhammer-dbc/assets/item-icons/… — на файл", () => {
    const missing = new Set();
    for (const f of walk(path.join(root, "packs-src"))) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/systems\/warhammer-dbc\/(assets\/item-icons\/[\w.-]+)/g)) {
        if (!fs.existsSync(path.join(root, m[1]))) missing.add(m[1]);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
