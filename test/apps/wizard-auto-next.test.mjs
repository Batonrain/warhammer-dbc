// test/apps/wizard-auto-next.test.mjs
//
// 19.12: после ответов на строки выбора Механики Мастер создания требовал ещё
// одного пустого «Далее». Теперь, когда применение Этапа закончилось, Мастер
// переходит на следующую страницу сам.

import { describe, it, expect, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { CharacterWizard } from "../../module/apps/character-wizard.mjs";

vi.mock("../../module/apps/compendium-browser.mjs", () => ({ openCompendiumBrowser: vi.fn() }));

// Этап ждёт четверть секунды тишины на листе (_settledSource).
const tick = () => new Promise(r => setTimeout(r, 400));

function wizard(apply) {
  const app = Object.create(CharacterWizard.prototype);
  const actor = { id: "a1", items: [], system: { race: "human", characteristics: {}, wounds: { max: 0 } } };
  actor.toObject = () => structuredClone({ items: actor.items, system: actor.system });
  Object.defineProperty(app, "actor", { get: () => actor });
  Object.defineProperty(app, "element", { value: null });
  app.stepIndex = 0;
  app.pendingMechChoices = [];
  app._stepChanges = [];
  app._isClosing = false;
  app.render = vi.fn();
  app._applyOriginItems = () => apply(app._mechCollector());
  app._finishOriginStep = vi.fn(async () => {});
  return app;
}

const entries = [{ id: "e1" }, { id: "e2" }];

describe("Мастер создания: переход на следующую страницу (19.12)", () => {
  it("вопросов нет — один клик «Далее» открывает следующую страницу", async () => {
    const app = wizard(async () => {});
    await app._onNext();
    await tick();
    expect(app._finishOriginStep).toHaveBeenCalledTimes(1);
    expect(app.step.id).toBe("characteristics");
  });

  it("две одинаковые строки («Ремесло, любые 2» у Экзодита) отвечаются по отдельности", async () => {
    const trades = [{ key: "a" }, { key: "b" }, { key: "c" }];
    const got = [];
    const app = wizard(async c => got.push(...await Promise.all([c.chooseSpec("Ремесло", trades, 2), c.chooseSpec("Ремесло", trades, 2)])));
    await app._onNext();
    await tick();
    const [first, second] = app.pendingMechChoices;
    app._setMechPick(second.key, { kind: "pick", value: [trades[1], trades[2]] });
    expect(first.pending).toBeUndefined();
    app._setMechPick(first.key, { kind: "pick", value: [trades[0], trades[1]] });
    await app._onNext();
    await tick();
    expect(got.map(v => v.map(t => t.key))).toEqual([["a", "b"], ["b", "c"]]);
    expect(app.step.id).toBe("characteristics");
  });

  it("есть вопросы — ждёт ответа, вторая партия тоже показывается, потом переход без лишнего клика", async () => {
    const app = wizard(async c => {
      await c.choose({ name: "Общие знания" }, entries);
      await c.choose({ name: "Язык" }, entries);
    });
    await app._onNext();
    await tick();
    for (const name of ["Общие знания", "Язык"]) {
      expect(app.step.id).toBe("origin");
      expect(app.pendingMechChoices.map(r => r.itemName)).toEqual([name]);
      app.pendingMechChoices[0].pending = { kind: "pick", value: entries[0] };
      await app._onNext();
      await tick();
    }
    expect(app._finishOriginStep).toHaveBeenCalledTimes(1);
    expect(app.step.id).toBe("characteristics");
  });

  it("окно закрыли посреди применения — Мастер никуда не переходит", async () => {
    let done;
    const app = wizard(() => new Promise(r => { done = r; }));
    await app._onNext();
    app._isClosing = true;
    done();
    await tick();
    expect(app._finishOriginStep).not.toHaveBeenCalled();
    expect(app.step.id).toBe("origin");
  });
});
