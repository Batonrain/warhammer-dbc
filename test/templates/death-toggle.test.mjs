// test/templates/death-toggle.test.mjs — галочка «смерть» на «Теле» отражает только констатацию
// (флаг deceased), а не «НЕТ СИГНАЛА» при 0 Ран (QA 26.12: первый клик не констатировал смерть).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const hbs = readFileSync(new URL("../../templates/actor/parts/tab-effects.hbs", import.meta.url), "utf8");

describe("галочка «смерть»", () => {
  it("отмечена по body.deceased, не по ecg.dead", () => {
    const input = hbs.match(/<input[^>]*bc-death-toggle[^>]*>/)?.[0] ?? "";
    expect(input).toMatch(/\{\{#if body\.deceased\}\}checked\{\{\/if\}\}/);
  });
});
