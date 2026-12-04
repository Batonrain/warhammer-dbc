// Тизканский Якорь (core стр. 261) — rules/tizcan-anchor.mjs.
import { describe, it, expect } from "vitest";
import { anchorActive, anchorExempt, strongestAnchor, anchorSuppressesPhenomena } from "../../module/rules/tizcan-anchor.mjs";

const anchor = (on = true, quality = "common") => ({ system: { quality }, flags: { "warhammer-dbc": { tizcanAnchor: true, tizcanAnchorOn: on } } });
const trait = name => ({ type: "trait", name });

describe("Тизканский Якорь", () => {
  it("включён только с флагом", () => {
    expect(anchorActive(anchor())).toBe(true);
    expect(anchorActive(anchor(false))).toBe(false);
    expect(anchorActive({ flags: {} })).toBe(false);
  });
  it("Обычный режим: Феномены дублей гасит, Poor пропускает 99", () => {
    expect(anchorSuppressesPhenomena(anchor(), { mode: "normal", rv: 33 })).toBe(true);
    expect(anchorSuppressesPhenomena(anchor(), { mode: "normal", rv: 99 })).toBe(true);
    expect(anchorSuppressesPhenomena(anchor(true, "poor"), { mode: "normal", rv: 99 })).toBe(false);
    expect(anchorSuppressesPhenomena(anchor(true, "poor"), { mode: "normal", rv: 44 })).toBe(true);
    expect(anchorSuppressesPhenomena(anchor(), { mode: "push", rv: 44 })).toBe(false);
    expect(anchorSuppressesPhenomena(null, { mode: "normal", rv: 44 })).toBe(false);
  });
  it("лучший якорь — не Poor", () => {
    const poor = anchor(true, "poor"), good = anchor(true, "good");
    expect(strongestAnchor([poor, good])).toBe(good);
    expect(strongestAnchor([poor, anchor(false)])).toBe(poor);
    expect(strongestAnchor([anchor(false)])).toBe(null);
  });
  it("демонический псайкер и чернокнижник не затронуты", () => {
    expect(anchorExempt({ items: [trait("Daemonic (2) / Демонический (2)")] })).toBe(true);
    expect(anchorExempt({ items: [trait("Dark Arts / Тёмные Искусства")] })).toBe(true);
    expect(anchorExempt({ items: [trait("Daemonic Armament / Демоническое Вооружение")] })).toBe(false);
    expect(anchorExempt({ items: [] })).toBe(false);
    expect(anchorExempt({ items: [], system: { psyker: { class: "unbound" } } })).toBe(false);
    expect(anchorExempt({ items: [], system: { psyker: { class: "daemonic" } } })).toBe(true);
  });
});
