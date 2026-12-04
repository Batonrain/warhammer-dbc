// test/rules/corruption-thresholds.test.mjs
// core-10 п.5–8 (стр. 439–441): пороги мутации, Чистые, Cor 100, «на грани», Насыщение.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import {
  thresholdTable, newlyCrossed, passedAfter, corruptionSaturated, cor100Outcome, brinkUpdate, pureResisted, MUTATION_THRESHOLDS
} from "../../module/rules/corruption-thresholds.mjs";
import { onCorruptionUpdate, actorThresholdTable, handleCorruptionButton } from "../../module/combat/corruption-thresholds.mjs";

describe("пороги мутации", () => {
  it("таблицы книги: Человек, Механикум, Десантник", () => {
    expect(thresholdTable({})).toEqual([10, 20, 40, 60, 80]);
    expect(thresholdTable({ mechanicus: true })).toEqual([10, 30, 50, 70, 90]);
    expect(thresholdTable({ astartes: true, mechanicus: true })).toEqual(MUTATION_THRESHOLDS.astartes);
  });
  it("18 → 22 пересекает 20; падение и повторный рост — уже пройден", () => {
    const t = thresholdTable({});
    expect(newlyCrossed(18, 22, t, null)).toEqual([20]);
    const passed = passedAfter(18, t, null, [20]);
    expect(passed).toEqual([10, 20]);
    expect(newlyCrossed(18, 22, t, passed)).toEqual([]);
    expect(newlyCrossed(5, 45, t, [])).toEqual([10, 20, 40]);
    expect(newlyCrossed(30, 25, t, [])).toEqual([]);
  });
  it("Механикум: 20 — не порог, 30 — порог", () => {
    const t = thresholdTable({ mechanicus: true });
    expect(newlyCrossed(15, 20, t, null)).toEqual([]);
    expect(newlyCrossed(25, 30, t, null)).toEqual([30]);
  });
});

describe("Насыщение, Cor 100, Чистые", () => {
  it("Cor 92: Феномен, Прорыв, Отвращение, Одержимость — без Порчи; лоялисту и прочим источникам — есть", () => {
    for (const source of ["phenomenon", "peril", "aversion", "possession"]) expect(corruptionSaturated({ cor: 92, source })).toBe(true);
    expect(corruptionSaturated({ cor: 89, source: "peril" })).toBe(false);
    expect(corruptionSaturated({ cor: 95, source: "ritualCost" })).toBe(false);
    expect(corruptionSaturated({ cor: 95, source: "peril", alignment: "loyalist" })).toBe(false);
  });
  it("Cor 100: Inf 80 — Отродье, Inf 100 — на усмотрение Мастера, лоялист — отдельно", () => {
    expect(cor100Outcome({ inf: 80 })).toBe("spawn");
    expect(cor100Outcome({ inf: 100 })).toBe("brink");
    expect(cor100Outcome({ alignment: "loyalist", inf: 120 })).toBe("loyalist");
  });
  it("на грани: Cor ниже 100 — спасён (даже если Inf упал), Inf ниже 100 — Отродье", () => {
    expect(brinkUpdate({ cor: 98, inf: 95 })).toBe("saved");
    expect(brinkUpdate({ cor: 100, inf: 95 })).toBe("spawn");
    expect(brinkUpdate({ cor: 100, inf: 110 })).toBeNull();
  });
  it("Чистые: хотя бы один Успех из двух — мутации нет", () => {
    expect(pureResisted([{ success: false }, { success: true }])).toBe(true);
    expect(pureResisted([{ success: false }, { success: false }])).toBe(false);
  });
});

describe("правка Порчи → карточки", () => {
  beforeEach(() => resetCaptured());
  const actor = ({ cor, inf = 30, alignment = "heretic", race = "human", flags = {}, items = [] }) => {
    const a = { uuid: "Actor.c", name: "Культист", type: "character", isOwner: true, items, flags: { "warhammer-dbc": { ...flags } },
      system: { race, alignment, corruption: { value: cor }, characteristics: { inf: { total: inf } } },
      getFlag: (_s, k) => a.flags["warhammer-dbc"][k], setFlag: async (_s, k, v) => { a.flags["warhammer-dbc"][k] = v; },
      unsetFlag: async (_s, k) => { delete a.flags["warhammer-dbc"][k]; } };
    return a;
  };
  it("порог 20 пройден — кнопка «Бросить мутацию»; от Провала — с меткой", async () => {
    const a = actor({ cor: 22 });
    await onCorruptionUpdate(a, { cor: 18, inf: 30 }, { fromFailure: true });
    const c = captured.chat.at(-1).content;
    expect(c).toContain("wh-cor-mutation-btn");
    expect(c).toContain('data-failed="1"');
    expect(a.flags["warhammer-dbc"].mutationThresholdsPassed).toEqual([10, 20]);
    resetCaptured();
    a.system.corruption.value = 22;
    await onCorruptionUpdate(a, { cor: 18, inf: 30 });
    expect(captured.chat).toEqual([]);
  });
  it("лоялист — кнопка тестов Чистых, а не мутации", async () => {
    await onCorruptionUpdate(actor({ cor: 12, alignment: "loyalist" }), { cor: 8, inf: 30 });
    expect(captured.chat.at(-1).content).toContain("wh-pure-test-btn");
  });
  it("Cor 100 при Inf 80 — Отродье; при Inf 110 — кнопки «Возвысить» и «на грани»", async () => {
    await onCorruptionUpdate(actor({ cor: 100, inf: 80, flags: { mutationThresholdsPassed: [10, 20, 40, 60, 80] } }), { cor: 95, inf: 80 });
    expect(captured.chat.at(-1).content).toContain("Отродье");
    resetCaptured();
    await onCorruptionUpdate(actor({ cor: 100, inf: 110, flags: { mutationThresholdsPassed: [10, 20, 40, 60, 80] } }), { cor: 95, inf: 110 });
    expect(captured.chat.at(-1).content).toContain("wh-cor-brink-btn");
  });
  it("на грани: Inf упал до 95 — карточка Отродья и флаг снят", async () => {
    const a = actor({ cor: 100, inf: 95, flags: { ascensionPending: true } });
    await onCorruptionUpdate(a, { cor: 100, inf: 110 });
    expect(captured.chat.at(-1).content).toContain("Отродье");
    expect(a.flags["warhammer-dbc"].ascensionPending).toBeUndefined();
  });
  it("снижение у старого персонажа без флага запоминает пройденные — повторный рост мутации не даёт", async () => {
    const a = actor({ cor: 18 });
    await onCorruptionUpdate(a, { cor: 25, inf: 30 });
    expect(a.flags["warhammer-dbc"].mutationThresholdsPassed).toEqual([10, 20]);
    a.system.corruption.value = 22;
    await onCorruptionUpdate(a, { cor: 18, inf: 30 });
    expect(captured.chat).toEqual([]);
  });
  it("таблица актора: Механикум с имплантом", () => {
    const a = actor({ cor: 0, items: [{ type: "implant", system: { category: "mechanicus" } }] });
    expect(actorThresholdTable(a)).toEqual([10, 30, 50, 70, 90]);
  });
});

describe("Насыщение в кнопках Порчи Феномена/Прорыва/Отвращения", () => {
  beforeEach(() => resetCaptured());
  it("Cor 92: кнопка Порчи Феномена ничего не прибавляет и говорит об этом", async () => {
    const { runPhenFx, phenFxFor } = await import("../../module/combat/psy-phen-fx.mjs");
    const ups = [];
    const psy = { uuid: "Actor.p", name: "Псайкер", system: { alignment: "heretic", corruption: { value: 92 } }, update: async d => ups.push(d) };
    const [fx] = phenFxFor("Демоническая Маска");
    expect(fx.satSource).toBe("phenomenon");
    await runPhenFx(fx, psy);
    expect(ups).toEqual([]);
    expect(captured.chat.at(-1).content).toContain("Насыщение");
  });
});

// ── Чистые: одна мутация (стр. 439; пачка 10, хвост 04.12.2026) ───────────────
import { pureReplaceTarget, ownCommonMutations } from "../../module/rules/corruption-thresholds.mjs";

describe("Чистые: новая мутация заменяет старую", () => {
  const mut = (id, extra = {}) => ({ id, type: "mutation", name: id, system: {}, flags: {}, ...extra });
  it("одна прежняя мутация — заменяется", () => {
    const r = pureReplaceTarget([mut("old"), mut("new")], "new");
    expect(r.replace?.id).toBe("old");
    expect(r.ambiguous).toBe(false);
  });
  it("прежней нет — заменять нечего", () => {
    expect(pureReplaceTarget([mut("new")], "new")).toEqual({ replace: null, ambiguous: false });
  });
  it("несколько прежних — не угадываем, решает Мастер", () => {
    expect(pureReplaceTarget([mut("a"), mut("b"), mut("new")], "new")).toEqual({ replace: null, ambiguous: true });
  });
  it("Дары Богов, выданные предметом мутации и не-мутации не считаются", () => {
    const items = [
      mut("gift", { system: { god: "khorne" } }),
      mut("granted", { flags: { "warhammer-dbc": { grantedByItem: "x" } } }),
      { id: "t", type: "trait", system: {}, flags: {} },
      mut("new")
    ];
    expect(ownCommonMutations(items, "new")).toEqual([]);
    expect(pureReplaceTarget(items, "new").replace).toBeNull();
  });
});

describe("Чудеса Веры и обращение Чистого (стр. 439)", () => {
  beforeEach(() => resetCaptured());
  const faithItem = () => ({ id: "f1", type: "talent", name: "Чудеса Веры", system: {},
    flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND",
      entries: [{ id: "e", kind: "capability", capabilityKey: "faith.miracles", when: {} }] }] } } });
  const actor = ({ cor, inf = 30, alignment = "loyalist", items = [] }) => {
    const a = { uuid: "Actor.s", name: "Сестра", type: "character", isOwner: true, items, flags: { "warhammer-dbc": {} },
      system: { race: "human", alignment, corruption: { value: cor }, characteristics: { inf: { total: inf } } },
      getFlag: (_s, k) => a.flags["warhammer-dbc"][k], setFlag: async (_s, k, v) => { a.flags["warhammer-dbc"][k] = v; },
      unsetFlag: async (_s, k) => { delete a.flags["warhammer-dbc"][k]; },
      update: async d => { for (const [k, v] of Object.entries(d)) {
        const path = k.split("."); let o = a; for (const q of path.slice(0, -1)) o = o[q] ??= {}; o[path.at(-1)] = v;
      } } };
    return a;
  };
  it("порог: с Чудесами Веры — иммунитет, ни тестов Чистых, ни мутации", async () => {
    await onCorruptionUpdate(actor({ cor: 12, items: [faithItem()] }), { cor: 8, inf: 30 });
    const c = captured.chat.at(-1).content;
    expect(c).toContain("иммунен к мутациям");
    expect(c).not.toContain("wh-pure-test-btn");
    expect(c).not.toContain("wh-cor-mutation-btn");
  });
  it("Cor 100: с Чудесами Веры — тест W+0 вместо обращения; без них — обращение", async () => {
    await onCorruptionUpdate(actor({ cor: 100, items: [faithItem()] }), { cor: 95, inf: 30 });
    expect(captured.chat.at(-1).content).toContain("wh-cor-faith-btn");
    expect(captured.chat.at(-1).content).not.toContain("wh-cor-turn-btn");
    resetCaptured();
    await onCorruptionUpdate(actor({ cor: 100 }), { cor: 95, inf: 30 });
    expect(captured.chat.at(-1).content).toContain("wh-cor-turn-btn");
  });
  it("обращение: Cor 10, Хаосит; есть мутация — кнопка «Перебросить» с заменой, нет — «Получить»", async () => {
    globalThis.game.user = { ...globalThis.game.user, isGM: true };
    const withMut = actor({ cor: 100, items: [{ id: "m", type: "mutation", name: "Рога", system: {}, flags: {} }] });
    expect(await handleCorruptionButton("turn", withMut)).toBe(true);
    expect(withMut.system.alignment).toBe("heretic");
    expect(withMut.system.corruption.value).toBe(10);
    let c = captured.chat.at(-1).content;
    expect(c).toContain("Перебросить мутацию");
    expect(c).toContain('data-replace="1"');
    expect(c).toContain('data-failed="0"');
    resetCaptured();
    await handleCorruptionButton("turn", actor({ cor: 100 }));
    c = captured.chat.at(-1).content;
    expect(c).toContain("Получить мутацию");
    expect(c).toContain('data-replace="0"');
  });
});
