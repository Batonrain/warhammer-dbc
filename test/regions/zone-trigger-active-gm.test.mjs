// Аудит 25.12, порция 3, п.15: срабатывания зон — у одного активного ГМа, не у каждого ГМа в сети.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = f => fs.readFileSync(path.resolve(import.meta.dirname, "../../module/regions", f), "utf8");

describe("триггеры зон под activeGM", () => {
  it("Остаётся (#onTrigger) и Пустошь (#onEnter)", () => {
    expect(read("linger-zone.mjs")).toMatch(/static async #onTrigger\(event\) \{\s+if \(!game\.users\.activeGM\?\.isSelf\) return;/);
    expect(read("wasteland-zone.mjs")).toMatch(/static async #onEnter\(event\) \{\s+if \(!game\.users\.activeGM\?\.isSelf\) return;/);
  });
});
