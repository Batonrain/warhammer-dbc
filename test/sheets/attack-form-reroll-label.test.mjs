// Окно атаки: именной переброс несёт подпись — по ней Ветеран Долгой Войны
// узнаёт свой дубль (rules/veteran-doubles.mjs: Лорд Жнец, Убийца Чемпионов).
// Живая проверка QA 04.12: без подписи дубль Лорда Жнеца не срабатывал никогда.
import { describe, it, expect } from "vitest";
import { readAttackForm } from "../../module/sheets/attack/form.mjs";
import { lordReaperDouble, slayerDouble } from "../../module/rules/veteran-doubles.mjs";

function formWithReroll(text) {
  const opt = {
    checked: true,
    dataset: { idx: "0", mode: "reverse", rolls: "2" },
    parentElement: { textContent: `  ${text} (обратить цифры)  ` },
  };
  return {
    querySelector: sel => (sel === ".rule-reroll-opt:checked" ? opt : null),
    querySelectorAll: () => [],
  };
}

describe("readAttackForm — подпись именного переброса", () => {
  it("Лорд Жнец: подпись доходит до броска, дубль узнаётся", () => {
    const { reroll } = readAttackForm(formWithReroll("Лорд Жнец: против рядовых"), []);
    expect(reroll.mode).toBe("reverse");
    expect(reroll.label).toContain("Лорд Жнец");
    expect(lordReaperDouble(reroll, 33)).toBe(true);
    expect(lordReaperDouble(reroll, 34)).toBe(false);
  });

  it("Убийца Чемпионов: дубль узнаётся", () => {
    const { reroll } = readAttackForm(formWithReroll("Убийца Чемпионов"), []);
    expect(slayerDouble(reroll, 44)).toBe(true);
  });
});
