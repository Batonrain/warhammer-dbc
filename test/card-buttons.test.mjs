// П14.2/П19.2 (предложения сессий, 07.12.2026): кнопки карточек чата ↔ обработчики в hooks.mjs.
// Сторож в обе стороны: каждый класс, который hooks.mjs ищет в карточке, где-то рисуется, и каждая
// кнопка «wh-…-btn», которую код рисует, где-то слушается. Кнопки листов и окон с data-action/data-act
// живут в шаблонах (.hbs) и сюда не входят — смотрится только разметка, собранная в module/*.mjs.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const MODULE_FILES = fs.readdirSync(path.join(ROOT, "module"), { withFileTypes: true, recursive: true })
  .filter(e => !e.isDirectory() && e.name.endsWith(".mjs"))
  .map(e => fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
const ALL = MODULE_FILES.join("\n");
const HOOKS = fs.readFileSync(path.join(ROOT, "module/hooks.mjs"), "utf8");

/** Наборы классов из class="…" и className = "…"; хвост `${…}` (добавочный класс по условию) отбрасывается. */
const classGroups = [...ALL.matchAll(/class(?:Name)?\s*=\s*\\?["'`]([^"'`\\]*)/g)]
  .map(m => m[1].split(/\s+/).map(c => c.replace(/\$\{.*$/, "")).filter(c => /^[a-z][\w-]*$/.test(c)));
const heard = c => new RegExp(`\\.${c}(?![\\w-])`).test(ALL);

// Кнопка слушается по data-атрибуту, а не по классу.
const BY_ATTRIBUTE = new Set(["wh-cal-w-flow-btn"]); // imperial-calendar.mjs: [data-flow-toggle]

describe("кнопки карточек ↔ обработчики hooks.mjs", () => {
  it("каждый класс, который ищет hooks.mjs, где-то рисуется", () => {
    const listened = new Set();
    for (const m of HOOKS.matchAll(/querySelector(?:All)?\("([^"]+)"\)/g))
      for (const c of m[1].matchAll(/\.([a-z][\w-]*)/g)) listened.add(c[1]);
    const produced = new Set(classGroups.flat());
    expect(listened.size).toBeGreaterThan(200);
    expect([...listened].filter(c => !produced.has(c))).toEqual([]);
  });

  it("каждую нарисованную кнопку wh-…-btn кто-то слушает", () => {
    // Набор с общим классом (wh-parry-btn wh-bodyguard-btn) слушается по любому из своих классов.
    const orphans = classGroups
      .filter(g => g.some(c => /^wh-[\w-]+-btn$/.test(c)) && !g.some(c => heard(c) || BY_ATTRIBUTE.has(c)))
      .map(g => g.join(" "));
    expect(orphans).toEqual([]);
  });
});
