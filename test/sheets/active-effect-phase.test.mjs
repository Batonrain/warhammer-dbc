// test/sheets/active-effect-phase.test.mjs
//
// Окно эффекта: поле, которое само входит в расчёт (бPR, Размер), с «Финальной»
// фазой ложилось поверх готовых чисел — бPR рос, а тPR нет. Окно ставит верную.

import { describe, it, expect } from "vitest";
import "../support/foundry-stub.mjs";
import { WarhammerActiveEffectConfig } from "../../module/sheets/active-effect-config.mjs";

Object.getPrototypeOf(WarhammerActiveEffectConfig.prototype)._processChangeSubmission = () => {};

const saved = (key, phase) => {
  const change = { key, phase, type: "add", value: 1 };
  WarhammerActiveEffectConfig.prototype._processChangeSubmission(change, 0);
  return change.phase;
};

describe("фаза при сохранении эффекта", () => {
  it.each([
    ["system.psyker.rating", "final", "initial"],
    ["system.sizeMod", "final", "initial"],
    ["system.psyker.rating", "initial", "initial"],
    ["system.characteristics.ws.total", "final", "final"],
    ["system.wounds.max", "initial", "initial"],     // выбор Мастера в эту сторону не трогаем
    ["", "final", "final"]
  ])("%s, %s → %s", (key, phase, want) => expect(saved(key, phase)).toBe(want));
});
