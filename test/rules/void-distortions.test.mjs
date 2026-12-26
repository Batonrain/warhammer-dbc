// Искажения кораблей (Книга Пустоты v4, гл. XI, V5-25): данные равны книге, 50 записей покрывают 1–100.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { VOID_DISTORTIONS } from "../../module/constants/void-distortions.mjs";
import { buildVoidDistortions } from "../../tools/void-distortions-from-book.mjs";
import { findDistortion, findSubmutation } from "../../module/constants/ship-corruption.mjs";

describe("искажения кораблей", () => {
  it("данные совпадают с книгой (перегенерировать: node tools/void-distortions-from-book.mjs)", () => {
    const book = JSON.parse(fs.readFileSync("packs-src/books/void.json", "utf8"));
    expect(VOID_DISTORTIONS).toEqual(JSON.parse(JSON.stringify(buildVoidDistortions(book))));
  });
  it("50 записей без дыр, субмутации покрывают 1d10", () => {
    expect(VOID_DISTORTIONS).toHaveLength(50);
    for (let n = 1; n <= 100; n++) expect(findDistortion(n), String(n)).toBeTruthy();
    for (const d of VOID_DISTORTIONS.filter(x => x.submut))
      for (let n = 1; n <= 10; n++) expect(findSubmutation(d.submut, n), `${d.name} ${n}`).toBeTruthy();
  });
  it("бросок находит запись v4", () => {
    expect([findDistortion(1).name, findDistortion(35).name, findDistortion(100).name]).toEqual(["Яростное изящество", "Одержимый узел", "Варп-охотник"]);
    expect(findSubmutation(findDistortion(47).submut, 5).name).toBe("Крепкий");
  });
});
