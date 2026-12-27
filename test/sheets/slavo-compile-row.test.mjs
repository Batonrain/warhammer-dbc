// Славословие на вкладке ТЕХ (макет UI 27.12, п.3 фидбека игроков): пока не
// скомпилировано — «⚙ Компилировать · N мин» вместо «Активировать», после — метка.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const { slavoRowState } = await import("../../module/sheets/sheet-helpers.mjs");

const actor = { items: [] };
const power = (system, name = "Литания") => ({ name, system: { extraTypes: [], ...system } });

describe("slavoRowState", () => {
  it("не Славословие — без кнопки и метки", () => {
    expect(slavoRowState(actor, power({ miracleType: "manipula", rating: 1 }))).toMatchObject({ slavo: false, canCompile: false });
  });
  it("нескомпилированное Славословие (2) — кнопка на 10 минут", () => {
    expect(slavoRowState(actor, power({ miracleType: "slavoslovie", rating: 2 })))
      .toEqual({ slavo: true, compiled: false, canCompile: true, compileMin: 10 });
  });
  it("скомпилированное — метка, без кнопки", () => {
    expect(slavoRowState(actor, power({ miracleType: "slavoslovie", rating: 2, compiled: true })))
      .toMatchObject({ slavo: true, compiled: true, canCompile: false });
  });
  it("Славословие в «Доп. типах» берёт свой X", () => {
    expect(slavoRowState(actor, power({ miracleType: "imperative", rating: 4, extraTypes: [{ type: "slavoslovie", x: 3 }] })))
      .toMatchObject({ slavo: true, canCompile: true, compileMin: 15 });
  });
  it("Ксанитские Врата — компилируются только ритуалом, кнопки нет", () => {
    expect(slavoRowState(actor, power({ miracleType: "slavoslovie", rating: 1 }, "Xanite Gate / Ксанитские Врата")))
      .toMatchObject({ slavo: true, canCompile: false });
  });
});

describe("шаблон tab-tech.hbs", () => {
  const hbs = readFileSync(new URL("../../templates/actor/parts/tab-tech.hbs", import.meta.url), "utf8");
  it("кнопка «Компилировать» стоит вместо «Активировать» по m.canCompile", () => {
    expect(hbs).toMatch(/\{\{#if m\.canCompile\}\}<button type="button" class="tech-compile-btn"[\s\S]*?\{\{else\}\}<button type="button" class="tech-activate-btn"/);
  });
  it("метка «✓ скомпилировано» — кнопка снятия", () => {
    expect(hbs).toContain('class="tech-compiled-chip" data-item-id="{{m.id}}"');
  });
});
