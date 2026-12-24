// test/sheets/roll-window-lines.test.mjs
// Чек окна проверки: строки стоят поимённо, а их сумма обязана сойтись с Порогом,
// который уйдёт в бросок (sheets/roll-window/lines.mjs).

import { describe, it, expect } from "vitest";
import { rankParts, modifierOf, testSide } from "../../module/sheets/roll-window/lines.mjs";

const sum = lines => lines.reduce((n, l) => n + (typeof l.value === "number" ? l.value : 0), 0);

describe("rankParts: из чего Навык складывается сверх Характеристики", () => {
  it("необученный, обученный и «Знает» без нуля в чеке", () => {
    expect(rankParts({ rank: "untrained" }, -20)).toEqual([{ label: "Навык не обучен", value: -20 }]);
    expect(rankParts({ rank: "trained" }, 10)).toEqual([{ label: "Ранг «Тренированное»", value: 10 }]);
    expect(rankParts({ rank: "knows" }, 0)).toEqual([]);
  });

  it("поправка Навыка и остаток стоят отдельно, сумма равна разнице", () => {
    const parts = rankParts({ rank: "trained", mod: 5 }, 22);
    expect(parts.map(p => p.value)).toEqual([10, 5, 7]);
    expect(sum(parts)).toBe(22);
  });

  it("ополовиненный штраф необученного: −20 и возврат 10", () => {
    expect(sum(rankParts({ rank: "untrained" }, -10))).toBe(-10);
  });

  it("тест без Навыка: лишнего нет, а разница с Характеристикой названа", () => {
    expect(rankParts(null, 0)).toEqual([]);
    expect(rankParts(null, 15)).toEqual([{ label: "Поправка теста", value: 15 }]);
  });
});

describe("modifierOf: одно число, которое уходит в бросок", () => {
  it("ручная поправка, отмеченное, Ассистенты и Усиление складываются", () => {
    expect(modifierOf({ manual: 5, picked: [{ value: 20 }, { value: -10 }], assists: 2, infamy: 10 })).toBe(45);
  });

  it("«ополовинить штраф» округляет в пользу персонажа и не трогает Ассистентов", () => {
    expect(modifierOf({ manual: -25, picked: [{ value: 0, halve: true }] })).toBe(-12);
    expect(modifierOf({ manual: -20, picked: [{ value: 0, halve: true }], assists: 1 })).toBe(0);
    expect(modifierOf({ manual: 20, picked: [{ value: 0, halve: true }] })).toBe(20);
  });
});

describe("testSide: строки чека и Порог", () => {
  const side = over => testSide({ base: 44, rank: [{ label: "Ранг «Тренированное»", value: 10 }], ...over });

  it("Порог равен Характеристике, Сложности, полям и всем строкам", () => {
    const s = side({
      difficulty: -10, manual: 5, infamy: 10,
      auto: [{ label: "Усталость", value: -10 }],
      picked: [{ key: "rule:0", label: "Преомнор", value: 20 }],
      assistants: [{ uuid: "Actor.a", name: "Азуран" }]
    });
    expect(s.lines).toEqual([
      { label: "Ранг «Тренированное»", value: 10 },
      { label: "Усталость", value: -10 },
      { label: "Преомнор", value: 20, off: "rule:0" },
      { label: "Помогает Азуран", value: 10, off: "as:Actor.a" }
    ]);
    expect(s.total).toBe(44 - 10 + 5 + 10 + sum(s.lines));
    expect(s.total).toBe(79);
  });

  it("«ополовинить штраф» показан тем, что вернул", () => {
    const s = side({ manual: -25, picked: [{ key: "hw:0", label: "Закалка", value: 0, halve: true }] });
    expect(s.lines.at(-1)).toEqual({ label: "Закалка", value: 13, off: "hw:0" });
    expect(s.total).toBe(44 - 25 + sum(s.lines));
  });

  it("галочка без числа: исход словом, ноль без числа", () => {
    const s = side({ picked: [{ key: "rule:1", label: "Родной биом", value: 0, word: "успех" }, { key: "rule:2", label: "Памятка", value: 0 }] });
    expect(s.lines.slice(-2).map(l => l.value)).toEqual(["успех", null]);
    expect(s.total).toBe(54);
  });

  it("Ассистент сверх лимита подписан, ключи второго теста с приставкой", () => {
    const s = side({ assistants: [{ uuid: "Actor.b", name: "Сет-Ка", beyondCap: true }], prefix: "b:" });
    expect(s.lines.at(-1)).toEqual({ label: "Помогает Сет-Ка, сверх лимита", value: 10, off: "b:as:Actor.b" });
  });
});
