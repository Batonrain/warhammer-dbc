// test/tools/mi.test.mjs — мастер игры в системе называется «МИ», слово «ГМ» не возвращается.
import { describe, it, expect } from "vitest";
import path from "node:path";
import { fix, leftovers, VISIBLE } from "../../tools/mi.mjs";

const mjs = s => fix("module/x.mjs", s), json = s => fix("packs-src/x.json", s);

describe("«МИ» вместо «ГМ»", () => {
  it("меняет все падежи и составные слова", () => {
    expect(json('"решает ГМ, у ГМа, с ГМом, ГМу, ГМ-надбавка, ЗАМЕТКИ ГМА"')).toBe('"решает МИ, у МИ, с МИ, МИ, МИ-надбавка, ЗАМЕТКИ МИ"');
  });
  it("в коде меняет строки, а комментарии не трогает", () => {
    expect(mjs('f("нет ГМа"); // решает ГМ\nf(`${x}Мастера нет в игре`);')).toBe('f("нет МИ"); // решает ГМ\nf(`${x}МИ нет в игре`);');
  });
  it("не трогает Таланты, звания и окно создания", () => {
    for (const s of ['"Blademaster / Мастер Клинка"', '"Мастер Казней"', '"Путь на уровне Мастер"', '"открыть Мастера создания"', '"Мастер-канонир"', '["Следующий", "Мастер"]'])
      expect(mjs(s)).toBe(s);
  });
  it("в видимом тексте системы «ГМ» не осталось", async () => {
    const left = await leftovers(VISIBLE);
    expect(left.slice(0, 20).map(l => `${path.relative(".", l.file)}:${l.line}`), "node tools/mi.mjs --write").toEqual([]);
  }, 180_000);
});
