// task-7d77: прокрутка листа актора переживает перерисовку после правки поля — у каждого
// листа с телом-шаблоном (PARTS.body) указан scrollable, иначе ApplicationV2 сбрасывает
// позицию наверх (орда, техника, корабль, отряд, формирование, звёздная система — до 06.12).
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const sheets = fs.readdirSync("module/sheets").filter(f => f.endsWith("-sheet.mjs") && f !== "item-sheet.mjs");

describe("листы акторов держат прокрутку", () => {
  it.each(sheets)("%s", file => {
    const text = fs.readFileSync(`module/sheets/${file}`, "utf8");
    const parts = text.match(/static PARTS = \{[\s\S]*?\n {2}\};/);
    if (!parts || !/body:/.test(parts[0])) return;   // лист без своего тела-шаблона (наследует)
    expect(parts[0]).toMatch(/scrollable: \[/);
  });

  // 17.12: на Развитии при прокачке навыка список Навыков прыгал наверх —
  // высота списка ставилась уже после возврата прокрутки.
  it("Развитие: высота Навыков до возврата прокрутки, панели верхнего ряда в списке", () => {
    const text = fs.readFileSync("module/sheets/actor-sheet.mjs", "utf8");
    expect(text).toMatch(/_syncPartState\([^)]*\) \{\s*syncAdvanceColumnHeight\(newElement\);\s*super\._syncPartState/);
    for (const f of ["daemon-sheet", "minion-sheet", "demon-prince-sheet"]) {
      const t = fs.readFileSync(`module/sheets/${f}.mjs`, "utf8");
      expect(t).toContain('".advance-aptitudes .panel-scroll", ".advance-talents .panel-scroll"');
    }
  });

  it("Персонаж: стойка, Таланты и Черты прокручиваются сами и держат место", () => {
    const text = fs.readFileSync("module/sheets/actor-sheet.mjs", "utf8");
    expect(text).toContain('scrollable: [".sheet-body", ".b-rail", ".talents-scroll", ".traits-scroll"]');
  });
});
