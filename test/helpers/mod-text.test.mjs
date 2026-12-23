// test/helpers/mod-text.test.mjs
// Раскраска бонусов и штрафов: одна функция на карточку выбора и на «Досье».

import { describe, it, expect } from "vitest";
import { modsHtml, tipAttrs } from "../../module/helpers/mod-text.mjs";
import { DIVINATIONS } from "../../module/constants/divinations.mjs";
import { HOMEWORLDS } from "../../module/constants/homeworlds.mjs";

/** Раскрашенные куски строки: [["+", "+3 F"], ["-", "−3 W"]]. */
const marks = text => [...modsHtml(text).matchAll(/<b class="st-(plus|minus)">(.*?)<\/b>/g)].map(m => [m[1] === "plus" ? "+" : "-", m[2]]);
const divination = key => marks(DIVINATIONS.find(d => d.key === key).effect);
const feature = key => marks(HOMEWORLDS.find(h => h.key === key).feature.desc);

describe("modsHtml", () => {
  it("знак впереди: плюс зелёный, минус красный, любой из трёх минусов", () => {
    expect(marks("+3 F, +3 A, −3 W")).toEqual([["+", "+3 F"], ["+", "+3 A"], ["-", "−3 W"]]);
    expect(marks("+5 WS/BS, –3 I/P, -1 S")).toEqual([["+", "+5 WS/BS"], ["-", "–3 I/P"], ["-", "-1 S"]]);
    expect(marks("+3 FEL, +3 WP, −3 PER")).toEqual([["+", "+3 FEL"], ["+", "+3 WP"], ["-", "−3 PER"]]);
    expect(marks("+5 F или P, −2 Раны")).toEqual([["+", "+5 F или P"], ["-", "−2 Раны"]]);
  });

  it("знак позади: перечень характеристик красится вместе с числом", () => {
    expect(marks("WS, BS, A или S +3; I или F −3.")).toEqual([["+", "WS, BS, A или S +3"], ["-", "I или F −3"]]);
    expect(marks("I −3, W +3.")).toEqual([["-", "I −3"], ["+", "W +3"]]);
  });

  it("Порча и Безумие с плюсом это штраф", () => {
    expect(marks("+5 W, +10 Cor")).toEqual([["+", "+5 W"], ["-", "+10 Cor"]]);
    expect(divination("madthrive")).toEqual([["+", "W +3"], ["-", "+3 очка Порчи"]]);
    expect(feature("hellforge")).toEqual([["-", "1к5 очков Порчи"]]);
    expect(feature("daemonic")).toEqual([["-", "1d10 очков Порчи"]]);
  });

  it("у числа без характеристики красится само число", () => {
    expect(marks("+5 T, −10 на тесты Commerce")).toEqual([["+", "+5 T"], ["-", "−10"]]);
    expect(feature("agri")).toEqual([["+", "+2 Ранами"]]);
  });

  it("ноль, диапазон и чужой бонус не красятся", () => {
    expect(marks("Psyniscience +0, помощь 1–10 арлекинов")).toEqual([]);
    expect(feature("death")).toEqual([]);
  });

  it("разметка из текста экранируется", () => {
    expect(modsHtml('<img src=x> +1 S')).toBe('&lt;img src=x&gt; <b class="st-plus">+1 S</b>');
    expect(modsHtml(undefined)).toBe("");
  });
});

describe("tipAttrs", () => {
  it("пишет только заполненное, без тегов и с экранированием", () => {
    expect(tipAttrs({ mods: "+3 F", text: '<p>«Нега» "разума"</p>' })).toBe(' data-mods="+3 F" data-text="«Нега» &quot;разума&quot;"');
    expect(tipAttrs({})).toBe("");
  });

  it("число, плюсы и минусы варианта — отдельными полями", () => {
    expect(tipAttrs({ num: "−20", plus: "Точное +20", minus: "Глаз −50" }))
      .toBe(' data-num="−20" data-plus="Точное +20" data-minus="Глаз −50"');
  });
});
