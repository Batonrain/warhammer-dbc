// test/apps/wizard-char-dice.test.mjs
//
// Аудит ponytail п.2: кубики комплектов Генерации жили только в окне Мастера —
// закрыл и открыл заново, и комплекты перебрасывались, обходя «перебросить может
// только ГМ». Теперь кубики лежат флагом на акторе.

import { describe, it, expect, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { CharacterWizard } from "../../module/apps/character-wizard.mjs";

vi.mock("../../module/apps/compendium-browser.mjs", () => ({ openCompendiumBrowser: vi.fn() }));

function actorWithFlags() {
  const flags = {};
  return {
    name: "Тест",
    system: { race: "human" },
    getFlag: (s, k) => flags[k],
    setFlag: vi.fn(async (s, k, v) => { flags[k] = structuredClone(v); })
  };
}

function wizard(actor) {
  // Object.create — как в character-wizard-v2.test.mjs: конструктор тянет Foundry.
  const app = Object.create(CharacterWizard.prototype);
  Object.defineProperty(app, "actor", { value: actor });
  app.rankAndFile = false;
  app._postCharDice = vi.fn();
  return app;
}

describe("Мастер: кубики Генерации переживают повторное открытие", () => {
  it("второе окно берёт те же кубики и ничего не бросает", () => {
    const actor = actorWithFlags();
    const first = wizard(actor);
    first._rollCharSets();
    expect(actor.setFlag).toHaveBeenCalledTimes(1);
    expect(first._postCharDice).toHaveBeenCalledTimes(1);

    const second = wizard(actor);
    second._rollCharSets();
    expect(second.charDice).toEqual(first.charDice);
    expect(second.charSets).toEqual(first.charSets);
    expect(second._postCharDice).not.toHaveBeenCalled();
    expect(actor.setFlag).toHaveBeenCalledTimes(1);
  });
});
