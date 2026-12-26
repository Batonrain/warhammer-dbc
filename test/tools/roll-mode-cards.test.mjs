// Решение Сергея 25.12 (аудит, вопрос 5А): карточки с бросками слушаются режима броска.
// Сторож: каждое ChatMessage.create с rolls либо адресное (whisper), либо через
// rollModeData / applyRollMode. Открытые нарочно — в OPEN с причиной.
import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { rollModeData } from "../../module/helpers/test-card.mjs";

const M = path.resolve("module");
const OPEN = {
  // Итоги Сессии — награда, а не бросок: скрывать её от игроков незачем.
  "apps/session-rewards-app.mjs": "награда сессии"
};
const walk = d => fs.readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".mjs") ? [path.join(d, e.name)] : []);

function unmoded() {
  const out = [];
  for (const f of walk(M)) {
    const t = fs.readFileSync(f, "utf8");
    const r = path.relative(M, f).replaceAll("\\", "/");
    if (OPEN[r]) continue;
    for (const m of t.matchAll(/ChatMessage(?:\.implementation)?\.create\(/g)) {
      let i = m.index + m[0].length, d = 1;
      while (d && i < t.length) { if (t[i] === "(") d++; else if (t[i] === ")") d--; i++; }
      const b = t.slice(m.index, i);
      if (!/\brolls\s*[:,}]/.test(b)) continue;
      if (/rollMode|messageMode|whisper|applyRollMode|rollModeData/i.test(b)) continue;
      if (/applyRollMode|applyMode|rollModeData/.test(t.slice(Math.max(0, m.index - 700), i))) continue;
      out.push(`${r}:${t.slice(0, m.index).split("\n").length}`);
    }
  }
  return out;
}

describe("Карточки с бросками и режим броска", () => {
  it("нет карточек с бросками мимо режима броска", () => {
    expect(unmoded()).toEqual([]);
  });

  it("rollModeData применяет текущий режим", () => {
    const apply = vi.fn((data, mode) => ({ ...data, mode }));
    const prev = { game: globalThis.game, ChatMessage: globalThis.ChatMessage };
    globalThis.game = { settings: { get: () => "gmroll" } };
    globalThis.ChatMessage = { applyRollMode: apply };
    try {
      expect(rollModeData({ content: "x" })).toEqual({ content: "x", mode: "gmroll" });
      expect(apply).toHaveBeenCalledOnce();
    } finally {
      globalThis.game = prev.game; globalThis.ChatMessage = prev.ChatMessage;
    }
  });

  // QA 25.12: в v14 core.rollMode без сохранённого значения = null, режим живёт в
  // core.messageMode — прежняя проверка «mode &&» отдавала карточку всем.
  it("v14: режим из core.messageMode, rollMode пустой", () => {
    const applyMode = vi.fn((data, mode) => ({ ...data, mode }));
    const prev = { game: globalThis.game, ChatMessage: globalThis.ChatMessage };
    globalThis.game = { settings: { get: (_ns, key) => (key === "messageMode" ? "blind" : null) } };
    globalThis.ChatMessage = { applyMode, applyRollMode: vi.fn() };
    try {
      expect(rollModeData({ content: "x" })).toEqual({ content: "x", mode: "blind" });
      expect(applyMode).toHaveBeenCalledOnce();
    } finally {
      globalThis.game = prev.game; globalThis.ChatMessage = prev.ChatMessage;
    }
  });
});
