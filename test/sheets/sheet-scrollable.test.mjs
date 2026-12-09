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
});
