// Telekine Mantle (core, Телекинез/Тонкость): «Псайкер получает +3×PR к WS, S и A» —
// к ХАРАКТЕРИСТИКАМ, а не модификатор тестов: S/A меняют и урон (S.b), и движение (A.b).
// Прежде было три testMod — бонус жил только галочкой в окне броска и пропал из окна атаки.
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";

describe("Telekine Mantle", () => {
  it("три записи «Характеристика»: WS, S, A итоговые +3×эPR", () => {
    const doc = packDocById("packs-src/psychic-powers/ФУНДАМЕНТАЛЬНЫЕ_ДИСЦИПЛИНЫ/ТЕЛЕКИНЕЗ/Тонкость", "gQDwXa8JrvPZ3SRi");
    const entries = doc.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);
    expect(entries.map(e => [e.kind, e.charKey, e.field, e.op, e.value])).toEqual([
      ["characteristic", "ws", "total", "add", "3*pr"],
      ["characteristic", "s", "total", "add", "3*pr"],
      ["characteristic", "ag", "total", "add", "3*pr"]
    ]);
  });

  it("Маска Повелителя Зверей: «бонус +10 к P» — тоже характеристика, а не тесты", () => {
    const doc = packDocById("packs-src/gear/Головное", "J6Uht2b1niYuqSkX");
    const e = doc.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).find(x => x.id === "EEEtE90COujGTq8Q");
    expect([e.kind, e.charKey, e.field, e.op, e.value]).toEqual(["characteristic", "per", "total", "add", 10]);
  });
});
