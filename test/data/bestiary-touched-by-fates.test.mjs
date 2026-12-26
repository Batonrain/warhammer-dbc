// Дополнение аудита к порции 3: «Избранный Судьбой (X)» (Основная, стр. 110) — у существа X Очков Судьбы.
// Огневик и Возвышенный Огневик выходили с 0.
import { describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";

describe("Черта «Избранный Судьбой (X)» даёт X Очков Судьбы", () => {
  const rows = allPackDocuments("bestiary").flatMap(({ doc }) => (doc.items ?? [])
    .map(i => String(i.name).match(/Touched by the Fates \((\d+)\)/)).filter(Boolean)
    .map(m => ({ who: doc.name, x: Number(m[1]), fate: doc.system?.fate })));
  it("найдены Катарт и оба Огневика", () => expect(rows.length).toBeGreaterThanOrEqual(3));
  it.each(rows.map(r => [r.who, r]))("%s", (_who, r) => {
    expect(r.fate?.max).toBe(r.x);
    expect(r.fate?.value).toBe(r.x);
  });
});
