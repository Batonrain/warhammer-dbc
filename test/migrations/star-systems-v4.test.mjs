// Перевод Звёздных систем на Книгу Пустоты v4 (V6-9).
import { describe, it, expect } from "vitest";
import { convertBodyV4 } from "../../module/migrations/star-systems-v4.mjs";

const dice = (...seq) => () => seq.shift();

describe("перевод систем на v4", () => {
  it("газовый гигант: старый размер и гравитация — по шкале v4", () => {
    expect(convertBodyV4({ bodyType: "gasGiant", bodySize: "vast", gravity: "high" }))
      .toEqual({ "system.bodySize": "gasGiantStd", "system.gravity": "powerful" });
    expect(convertBodyV4({ bodyType: "gasGiant", bodySize: "gargantuan", gravity: "titanic" })).toBeNull();
  });
  it("планета с пустыми «Заметками» получает ориентиры; заполненные не трогаются", () => {
    // Маленький мёртвый мир: 1d5 = 1 ориентир, 50 → Гора
    expect(convertBodyV4({ bodyType: "planet", bodySize: "small", habitability: "inhospitable", notes: "" }, dice(1, 50)))
      .toEqual({ "system.notes": "<p><b>Ориентиры:</b> Гора</p>" });
    expect(convertBodyV4({ bodyType: "planet", bodySize: "small", notes: "<p>МИ писал</p>" })).toBeNull();
    expect(convertBodyV4({ bodyType: "star" })).toBeNull();
  });
});
