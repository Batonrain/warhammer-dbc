// test/apps/character-wizard-v2.test.mjs
//
// CharacterWizard — последний (и самый крупный) файл эпика wdbc-x66t,
// переведённый на ApplicationV2. Рендера здесь нет — Foundry не запускается —
// проверяется договор класс/шаблон (общий describeV2Sheet, как у остальных
// девяти окон) и разводка кнопок шага/закрытия.

import { describe, it, expect, vi } from "vitest";
import "../support/foundry-stub.mjs";
import { listenerHtml, captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describeV2Sheet } from "../support/v2-sheet-contract.mjs";
import { CharacterWizard } from "../../module/apps/character-wizard.mjs";
import { openCompendiumBrowser } from "../../module/apps/compendium-browser.mjs";

vi.mock("../../module/apps/compendium-browser.mjs", () => ({ openCompendiumBrowser: vi.fn() }));

describeV2Sheet(CharacterWizard, {
  sheet: "module/apps/character-wizard.mjs",
  template: "templates/apps/character-wizard.hbs"
});

// _onRender целиком (не только клик, который проверяет конкретный тест) вяжет
// ещё и activateFactionFieldListeners/activateAspirationListeners — обе ждут
// jQuery-корень (ещё не сняты с jQuery, wdbc-z0z). listenerHtml() — тот же
// приём, что и в actor-sheet-подобных тестах: настраивает глобальный `$` так,
// чтобы $(app.element) отдавал jQuery-совместимую обёртку.
function appLike(actor, nodes = {}) {
  const html = listenerHtml(nodes);
  const app = Object.create(CharacterWizard.prototype);
  app.actorId = actor?.id ?? null;
  app.stepIndex = 0;
  app.pendingMechChoices = [];
  app._confirmingArchetype = false;
  app._confirmingGear = false;
  app._gearDone = true;
  app.gearPicks = {};
  app._equipBonusPoints = 0;
  app.startLevelKey = "veteran";
  app.startExtraXp = 0; app.startExtraInf = 0; app.startExtraCor = 0;
  app._pendingHomeworldKey = null;
  app._pendingDivinationKey = null;
  Object.defineProperty(app, "actor", { get: () => actor });
  app.element = html[0];
  app.render = () => {};
  app._homeworldChoiceContext = () => null;
  app._divinationChoiceContext = () => null;
  return app;
}

// _confirmGear: дедуп текстового снаряжения Этапа 5 с тем, что уже выдано
// (обычно Механикой Расы/Архетипа на более раннем Этапе — wdbc-sai,
// doombc-gear-dual-path-bugs). _gearLayout переопределён напрямую на объекте
// (тот же приём, что appLike() уже делает для _homeworldChoiceContext) — не
// тянем resolveCreation/реальные Расы через актора, это отдельный контракт.
function gearApp({ actorItems = [], gearText, packs = new Map() }) {
  globalThis.game.packs = packs;
  const created = [];
  const actor = {
    id: "a1", name: "Тест", items: actorItems,
    createEmbeddedDocuments: async (type, docs) => { created.push(...docs); return docs; }
  };
  const app = appLike(actor);
  app._gearDone = false;
  app._gearLayout = () => ({ layout: [{ fixed: gearText }], choiceDefs: [], isAstartes: false });
  app._matchStandardSystemsCount = () => null;
  app._matchLegionCategoryGear = () => null;
  app._matchGearBudget = () => null;
  app._matchLeadingCount = () => 1;
  app._guessGearPack = () => "gear";
  app._grantStartingAmmo = async () => {};
  return { app, actor, created };
}

describe("_confirmGear: дедуп с уже выданным Механикой (wdbc-sai)", () => {
  it("предмет уже на акторе (билингвально), точного пак-совпадения нет — Обозреватель НЕ открывается, ничего не создаётся заново", async () => {
    openCompendiumBrowser.mockClear();
    const { app, created } = gearApp({
      actorItems: [{ name: "Custom Weapon / Особое Оружие" }],
      gearText: "Custom Weapon"
    });
    await CharacterWizard.prototype._confirmGear.call(app);
    expect(openCompendiumBrowser).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);
  });

  it("предмета на акторе нет — Обозреватель открывается как раньше (ручной подбор)", async () => {
    openCompendiumBrowser.mockClear();
    openCompendiumBrowser.mockResolvedValueOnce(null); // игрок закрыл диалог — просто не создаём, поведение не проверяем
    const { app } = gearApp({ actorItems: [], gearText: "Custom Weapon" });
    await CharacterWizard.prototype._confirmGear.call(app);
    expect(openCompendiumBrowser).toHaveBeenCalledTimes(1);
  });
});

describe("_sacrificeEquip: интегральные атаки не предлагаются в кандидаты (wdbc-6ry7)", () => {
  it("оружие с flags.warhammer-dbc.integralAttack исключено из списка — жертвовать нечем", async () => {
    const integralFist = {
      id: "fist1", name: "Кулак", type: "weapon",
      getFlag: (scope, key) => (scope === "warhammer-dbc" && key === "integralAttack") ? true : undefined
    };
    const actor = { id: "a1", name: "Тест", items: [integralFist] };
    const app = appLike(actor);
    const warn = vi.fn();
    globalThis.ui = { ...(globalThis.ui || {}), notifications: { warn, info: vi.fn(), error: vi.fn() } };
    await CharacterWizard.prototype._sacrificeEquip.call(app);
    expect(warn).toHaveBeenCalledWith("На листе нет оружия/брони/кибернетики для жертвы.");
  });

  it("обычное купленное оружие рядом с интегральной атакой — в кандидатах только купленное", async () => {
    const integralFist = {
      id: "fist1", name: "Кулак", type: "weapon",
      getFlag: (scope, key) => (scope === "warhammer-dbc" && key === "integralAttack") ? true : undefined
    };
    const boughtSword = {
      id: "sword1", name: "Меч", type: "weapon",
      getFlag: () => undefined
    };
    const actor = { id: "a1", name: "Тест", items: [integralFist, boughtSword] };
    const app = appLike(actor);
    let capturedCandidates = null;
    app._pickOwnedItems = async (candidates) => { capturedCandidates = candidates; return []; };
    await CharacterWizard.prototype._sacrificeEquip.call(app);
    expect(capturedCandidates.map(c => c.id)).toEqual(["sword1"]);
  });
});

describe("_prepareContext", () => {
  it("сигнализирует отсутствие актора", async () => {
    const app = appLike(null);
    expect(await CharacterWizard.prototype._prepareContext.call(app, {})).toEqual({ missing: true });
  });
});

// wdbc-ye6 (пункт 4): раньше эти три кнопки жили на отдельном атрибуте
// data-wiz-action со своей ручной делегацией в _onRender — сейчас, как и все
// остальные v2-окна проекта (см. horde-v2.test.mjs), они объявлены через
// data-action + DEFAULT_OPTIONS.actions, и вызываются напрямую как action-
// функции с `this` = приложение.
describe("DEFAULT_OPTIONS.actions: кнопки шага", () => {
  const actions = CharacterWizard.DEFAULT_OPTIONS.actions;

  it("wizBack откатывает шаг назад, пока не идёт применение Архетипа", () => {
    const calls = [];
    const app = { stepIndex: 2, _confirmingArchetype: false, _goStep: i => calls.push(i) };
    actions.wizBack.call(app);
    expect(calls).toEqual([1]);
  });

  it("wizBack не срабатывает во время применения Архетипа", () => {
    const calls = [];
    const app = { stepIndex: 2, _confirmingArchetype: true, _goStep: i => calls.push(i) };
    actions.wizBack.call(app);
    expect(calls).toEqual([]);
  });

  it("wizNext зовёт _onNext", () => {
    const calls = [];
    const app = { _onNext: () => calls.push("next") };
    actions.wizNext.call(app);
    expect(calls).toEqual(["next"]);
  });
});

describe("close()", () => {
  it("резолвит зависшие выборы Конструктора и снимает faction-хуки", async () => {
    globalThis.Hooks.off = vi.fn();
    const app = appLike({ id: "a1" });
    const resolved = [];
    app.pendingMechChoices = [
      { type: "spec", need: 2, resolve: v => resolved.push(v) },
      { type: "or", resolve: v => resolved.push(v) }
    ];
    app._factionHookIds = [{ hook: "createItem", id: 11 }, { hook: "deleteItem", id: 22 }];
    await CharacterWizard.prototype.close.call(app, {});
    expect(resolved).toEqual([[], null]);
    expect(app._isClosing).toBe(true);
    expect(app._factionHookIds).toEqual([]);
    expect(globalThis.Hooks.off).toHaveBeenCalledWith("createItem", 11);
    expect(globalThis.Hooks.off).toHaveBeenCalledWith("deleteItem", 22);
    delete globalThis.Hooks.off;
  });
});

// wdbc-6rjtc.7: запись Конструктора kind:"wounds" Расы/Черты (+3 «Адаптация:
// Живучесть» Сплайса, +15 «Физиология Громилы» Огрина) пишет wounds.max ещё на
// Этапе 1 — проверка «max === 0» молча пропускала бросок Ран Архетипа, и
// персонаж оставался с 3 Ранами. Бросок прибавляется к расовой прибавке, от
// повтора («Назад» → «Далее») держит флаг сессии Мастера, как у Бесчестия.
describe("_finishArchetypeStep: стартовые Раны Архетипа (wdbc-6rjtc.7)", () => {
  function woundsApp(max) {
    const actor = { id: "a1", items: [], system: { archetype: "champion", wounds: { max, value: 0 } } };
    actor.update = async data => {
      if ("system.wounds.max" in data) actor.system.wounds.max = data["system.wounds.max"];
      if ("system.wounds.value" in data) actor.system.wounds.value = data["system.wounds.value"];
    };
    const app = appLike(actor);
    app._wasEmpty = { wounds: true };           // снимок до Расы: Ран ещё не было
    app._archTalentChoices = () => ({ fixed: [] });
    app._resolvedTalentChoices = () => [];
    return { app, actor };
  }

  it("Раса дала +3 — итог = 3 + бросок «15+1d5», текущие Раны полные", async () => {
    resetCaptured();
    captured.nextRoll = 17;
    const { app, actor } = woundsApp(3);

    await app._finishArchetypeStep("champion");

    expect(actor.system.wounds.max).toBe(20);
    expect(actor.system.wounds.value).toBe(20);
  });

  it("повторное подтверждение шага Раны не перебрасывает", async () => {
    resetCaptured();
    captured.nextRoll = 17;
    const { app, actor } = woundsApp(3);
    await app._finishArchetypeStep("champion");

    captured.nextRoll = 19;
    await app._finishArchetypeStep("champion");

    expect(actor.system.wounds.max).toBe(20);
  });
});

// Баг 05.12 (Сергей: «подвисает на первой фазе», Астартес / Блудные Сыны): строки
// «Общие знания» и «Язык» ждали выбора, а кнопка писала «Применяется…», и кружки
// выбора были почти не видны — игрок ждал игру, игра ждала игрока.
import { nextButtonApplying } from "../../module/apps/character-wizard.mjs";
import fs from "node:fs";

describe("«Далее» при строках выбора Механики (баг 05.12)", () => {
  it("«Применяется…» — только пока применение идёт без вопросов игроку", () => {
    expect(nextButtonApplying({ confirmingOrigin: true, pendingChoices: 0 })).toBe(true);
    expect(nextButtonApplying({ confirmingOrigin: true, pendingChoices: 2 })).toBe(false);
    expect(nextButtonApplying({ confirmingArchetype: true, pendingChoices: 1 })).toBe(false);
    expect(nextButtonApplying({ confirmingArchetype: true })).toBe(true);
    expect(nextButtonApplying({})).toBe(false);
  });
  it("шаблон берёт подпись из nextApplying, а не из флагов применения", () => {
    const hbs = fs.readFileSync("templates/apps/character-wizard.hbs", "utf8");
    const btn = hbs.match(/<button[^>]*data-action="wizNext"[^>]*>.*?<\/button>/s)[0];
    expect(btn).toContain("{{#if nextApplying}}Применяется…");
    expect(btn).not.toMatch(/confirmingOrigin|confirmingArchetype/);
  });
  it("кружки и галочки строк выбора — родной элемент браузера, не значок ядра", () => {
    const css = fs.readFileSync("styles/ui/character-wizard.css", "utf8");
    expect(css).toMatch(/\.wtc-inputs input:is\(\[type="radio"\], \[type="checkbox"\]\) \{[^}]*appearance: auto/);
    expect(css).toMatch(/\.wtc-inputs input:is\(\[type="radio"\], \[type="checkbox"\]\)::after \{ content: none; \}/);
  });
});
