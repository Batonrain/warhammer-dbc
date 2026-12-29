// test/sheets/tech-compile.test.mjs
//
// Фидбек игроков 27.12, п. 3 (выбор Сергея — макет UI «⚙ Компилировать»): Славословие компилируется
// действием (core стр. 367: X×5 минут), а не только галочкой; та же логика с листа и из карточки чата.
// Славословие бывает и доп. типом (Canticle of the Craft) — тогда X свой, из extraTypes.

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { compileSlavoslovie, activateTechMiracle } from "../../module/sheets/tabs/tech.mjs";

function power(system) {
  const p = { id: "p1", name: "Canticle of the Craft", type: "techPower", system: { compiled: false, ...system } };
  p.update = async u => { for (const [k, v] of Object.entries(u)) if (k === "system.compiled") p.system.compiled = v; };
  return p;
}
const priest = items => ({ id: "a1", uuid: "Actor.a1", name: "Техножрец Вокс", type: "character", items,
  system: { noosphereConnected: true, cognition: { value: 0, max: 10 }, energy: { value: 0, max: 0 }, characteristics: {}, skills: {} },
  update: async () => {} });

const origGet = globalThis.game.settings.get;
beforeEach(() => { resetCaptured(); globalThis.game.combat = null; });
afterEach(() => { globalThis.game.settings.get = origGet; globalThis.game.combat = null; });

describe("compileSlavoslovie — действие «Компилировать»", () => {
  it("Славословие доп. типом: скомпилировано, в чате X×5 минут", async () => {
    const p = power({ miracleType: "imperative", rating: 3, extraTypes: [{ type: "slavoslovie", x: 2 }] });
    expect(await compileSlavoslovie(priest([p]), p)).toBe(true);
    expect(p.system.compiled).toBe(true);
    expect(captured.chat.at(-1).content).toMatch(/2×5 = 10<\/b> минут/);
  });

  it("уже скомпилировано или не Славословие — ничего не меняет", async () => {
    const done = power({ miracleType: "slavoslovie", rating: 1, compiled: true });
    expect(await compileSlavoslovie(priest([done]), done)).toBe(false);
    const imp = power({ miracleType: "imperative", rating: 1 });
    expect(await compileSlavoslovie(priest([imp]), imp)).toBe(false);
    expect(imp.system.compiled).toBe(false);
  });

  it("окно выбора (Вотивная Месса) закрыто крестиком — не скомпилировано, чат пуст; двойной клик — одно окно", async () => {
    const p = power({ miracleType: "slavoslovie", rating: 1 });
    const votive = { id: "t1", name: "Votive Mass", type: "talent", system: {} };
    const a = priest([p, votive]);
    a.system.cognition.value = 10;
    const first = compileSlavoslovie(a, p);
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog?.window?.title).toMatch(/Компиляция/);
    const dialogBefore = captured.dialog;
    expect(await compileSlavoslovie(a, p)).toBe(false); // второй клик, пока окно открыто
    expect(captured.dialog).toBe(dialogBefore);
    captured.dismiss();
    expect(await first).toBe(false);
    expect(p.system.compiled).toBe(false);
    expect(captured.chat.length).toBe(0);
  });

  it("«Активировать» у нескомпилированного — карточка с кнопкой «✓ Скомпилировано — отметить», без отметки", async () => {
    const p = power({ miracleType: "slavoslovie", rating: 1 });
    await activateTechMiracle(priest([p]), p);
    expect(p.system.compiled).toBe(false);
    expect(captured.chat.at(-1).content).toMatch(/class="tech-compile-card-btn" data-actor-uuid="Actor\.a1" data-item-id="p1"/);
  });
});
