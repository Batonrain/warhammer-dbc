// test/data/severe-disease-attack.test.mjs — Тяжёлая болезнь: «−20 к физическим
// действиям» доходит и до атаки, и до Избегания (QA прогон 27: запись char:ws
// атаку не ловила — у атаки своя область). С 08.12.2026 область «char» Конструктора
// = basedon: (тест и навыки на ней) — Уклонение/Парирование ловятся через A/WS,
// отдельная запись «Избегание» дала бы −40 и снята.
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";

const j = packDocById("packs-src/diseases/Обычные_болезни", "9XCer8mditLr2Iw3"); // Тяжёлая болезнь
const entries = j.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries).filter(e => e.kind === "testMod");
describe("Тяжёлая болезнь", () => {
  it("−20 у тестов WS/BS/S/T/A (и навыков на них), атак — без второй записи на Избегание", () => {
    const scopes = entries.map(e => e.modScope === "char" ? `char:${e.rerollChar}` : e.modScope).sort();
    expect(scopes).toEqual(["attack", "char:ag", "char:bs", "char:s", "char:t", "char:ws"]);
    expect(entries.every(e => Number(e.value) === -20)).toBe(true);
    expect(entries.every(e => /^[A-Za-z0-9]{16}$/.test(e.id))).toBe(true);
  });
});
