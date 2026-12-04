// test/tools/no-control-bytes.test.mjs — в исходниках нет управляющих символов.
//
// В f655223d0 регулярка имени Таланта Эфирного Кокона получила байт Backspace
// (0x08) вместо «\b»: команда с heredoc превратила обратную черту с «b» в
// символ. Тесты и lint это не ловили, поглощение от варп-оружия было всегда 0,
// заметила только живая проверка (починено в 9db16eeb3). Допустимы только
// табуляция и переводы строки.

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { Buffer } from "node:buffer";

const ROOTS = ["module", "templates", "styles", "lang", "test", "tools"];
const FILES_AT_ROOT = ["warhammer-dbc.mjs", "system.json"];
const EXT = /\.(mjs|js|hbs|css|json|md)$/;

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (EXT.test(e.name)) out.push(f);
  }
  return out;
}

/** Первый управляющий байт файла (кроме \t \n \r): { line, code } или null. */
export function firstControlByte(buf) {
  let line = 1;
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (c === 10) line++;
    else if (c < 32 && c !== 9 && c !== 13) return { line, code: `0x${c.toString(16).padStart(2, "0")}` };
  }
  return null;
}

describe("управляющие символы в исходниках", () => {
  it("находит Backspace и пропускает табуляцию и переводы строки", () => {
    expect(firstControlByte(Buffer.from("a\tb\r\nc"))).toBeNull();
    expect(firstControlByte(Buffer.from("x\ny/\b(?:Кокон)/"))).toEqual({ line: 2, code: "0x08" });
  });

  it("нет ни в одном файле системы", () => {
    const files = [...ROOTS.flatMap(r => walk(r, [])), ...FILES_AT_ROOT.filter(f => fs.existsSync(f))];
    const bad = files.map(f => [f, firstControlByte(fs.readFileSync(f))])
      .filter(([, hit]) => hit).map(([f, hit]) => `${f.replaceAll("\\", "/")}:${hit.line} ${hit.code}`);
    expect(files.length).toBeGreaterThan(100);
    expect(bad, "управляющий символ — обычно «\\b» или «\\f», испорченный командой; вписать заново через редактор").toEqual([]);
  });
});
