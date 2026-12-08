// test/apps/hud.test.mjs
//
// wdbc-jpls: боевой HUD — единственное окно, которое игрок держит открытым
// весь бой — должен показывать ОД/Реакции и гейтить кнопку ОГОНЬ/УДАР по тому
// же предикату, что вкладка БОЙ листа (wdbc-qjnk, apSpendGate). Проверяются
// только данные (hudData) — сама отрисовка/клики нуждаются в живом Foundry,
// см. план теста тикета («живая проверка владельцем»).

import "../support/foundry-stub.mjs";

import { describe, it, expect, afterEach } from "vitest";
import { hudData } from "../../module/apps/hud.mjs";
import { movementMenuItems } from "../../module/combat/movement-actions.mjs";
import { weaponProfiles } from "../../module/combat/weapon-profiles.mjs";
import { isIntegralAttack } from "../../module/combat/equipped-melee.mjs";

/** Актор HUD-типа "character" — тип обязателен: hasActionEconomy смотрит именно на него. */
function hudActor({ type = "character", items = [], ...system } = {}) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  return {
    id: "actor-1", name: "Подставной", type,
    system: {
      characteristics: { ws: { total: 45, bonus: 4 }, ag: { total: 35, bonus: 3 }, t: { total: 40, bonus: 4 } },
      ...system
    },
    items: list,
    // wdbc-x1nz.2.19: movementMenuItems (Движение-таб боевого HUD) читает
    // flags.warhammer-dbc.deepContactCarry на каждом акторе — как у любого
    // настоящего Actor.
    getFlag: () => undefined
  };
}

/** Экипированное оружие в правой руке — минимум полей, которые читает hudData. */
function weaponItem({ id = "w1", weaponClass = "basic", hand = "right", hudProfile } = {}) {
  return {
    id, name: "Тестовое оружие", type: "weapon",
    system: { weaponClass, equipped: true, magazineCur: 10, magazineMax: 10 },
    getFlag: (scope, key) => {
      if (key === "weaponHand") return hand;
      if (key === "hudProfile") return hudProfile;
      return undefined;
    }
  };
}

afterEach(() => { globalThis.game.combat = undefined; });

describe("hudData: секция ОД/Реакции (wdbc-jpls)", () => {
  it("несущий экономику действий актор — ap/reactions из system, encounterActive по game.combat", () => {
    const actor = hudActor({
      actionPoints: { value: 1, max: 2 },
      reactions: { value: 0, max: 1 }
    });
    const data = hudData(actor);
    expect(data.actionEconomy).toEqual({
      ap: { value: 1, max: 2 },
      reactions: { value: 0, max: 1 },
      encounterActive: false
    });
  });

  it("в активном Encounter encounterActive: true", () => {
    globalThis.game.combat = { started: true };
    const actor = hudActor({ actionPoints: { value: 2, max: 2 }, reactions: { value: 1, max: 1 } });
    expect(hudData(actor).actionEconomy.encounterActive).toBe(true);
  });

  it("Техника — actionEconomy отсутствует (не несёт экономику действий)", () => {
    const actor = hudActor({ type: "vehicle" });
    expect(hudData(actor).actionEconomy).toBeNull();
  });
});

describe("hudData: гейт кнопки ОГОНЬ/УДАР (wdbc-jpls, тот же предикат, что wdbc-qjnk)", () => {
  it("рукопашное оружие при 0 ОД в бою — fireGate.disabled с причиной", () => {
    globalThis.game.combat = { started: true };
    const weapon = weaponItem({ weaponClass: "melee" });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 0, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.fireGate.disabled).toBe(true);
    expect(hand.fireGate.title).toContain("ОД");
  });

  it("рукопашное оружие при достаточных ОД — не гейтится", () => {
    globalThis.game.combat = { started: true };
    const weapon = weaponItem({ weaponClass: "melee" });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 2, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.fireGate.disabled).toBe(false);
  });

  it("дальнобойное оружие при 0 ОД — не гейтится (стрельба ОД не тратит)", () => {
    globalThis.game.combat = { started: true };
    const weapon = weaponItem({ weaponClass: "basic" });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 0, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.fireGate.disabled).toBe(false);
  });

  it("вне Encounter — рукопашное оружие не гейтится, даже при 0 ОД", () => {
    const weapon = weaponItem({ weaponClass: "melee" });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 0, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.fireGate.disabled).toBe(false);
  });
});

describe("hudData: выбранный профиль решает, рукопашная ли это атака (wdbc-vxs3)", () => {
  // Выбор профиля в HUD липкий (флаг hudProfile на предмете), и «Ударить оружием»
  // у ствола — рукопашная атака: окно атаки открывается рукопашное, S.b идёт в
  // урон, Приёмы стоят ОД. Значит и кнопка, и её гейт обязаны знать о профиле,
  // а не судить по одному классу оружия.
  const profileIdx = weapon => weaponProfiles(weapon, { isIntegralAttack }).findIndex(p => p.generated && p.melee);

  it("у ствола вообще есть выводимый рукопашный профиль (иначе тест ничего не проверяет)", () => {
    expect(profileIdx(weaponItem({ weaponClass: "basic" }))).toBeGreaterThanOrEqual(0);
  });

  it("выбран «Ударить оружием» — кнопка становится УДАР, а не ОГОНЬ", () => {
    const weapon = weaponItem({ weaponClass: "basic", hudProfile: profileIdx(weaponItem()) });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 2, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.isMelee).toBe(true);
  });

  it("выбран «Ударить оружием» при 0 ОД в бою — кнопка заблокирована с причиной", () => {
    globalThis.game.combat = { started: true };
    const weapon = weaponItem({ weaponClass: "basic", hudProfile: profileIdx(weaponItem()) });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 0, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.fireGate.disabled).toBe(true);
    expect(hand.fireGate.title).toContain("ОД");
  });

  it("тот же ствол на основном профиле при 0 ОД — не гейтится и остаётся ОГОНЬ", () => {
    globalThis.game.combat = { started: true };
    const weapon = weaponItem({ weaponClass: "basic" });
    const actor = hudActor({ items: [weapon], actionPoints: { value: 0, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.isMelee).toBe(false);
    expect(hand.fireGate.disabled).toBe(false);
  });

  it("выбор профиля не выдаёт стволу рукопашных Хватов и не гасит счётчик магазина", () => {
    const weapon = weaponItem({ weaponClass: "basic", hudProfile: profileIdx(weaponItem()) });
    weapon.system.grips = "1р/2р";
    weapon.system.magazineCur = 0;
    const actor = hudActor({ items: [weapon], actionPoints: { value: 2, max: 2 } });
    const hand = hudData(actor).hands.find(h => h.slot === "main");
    expect(hand.gripOpts).toEqual([]);
    expect(hand.empty2).toBe(true);
  });
});

describe("hudData: вкладка «Движение» (wdbc-zdu4) — те же пункты, что movementMenuItems, без функций action()", () => {
  it("список пунктов совпадает по ключам с movementMenuItems(actor), action не сериализуется в данные", () => {
    const actor = hudActor();
    const data = hudData(actor);
    const expected = movementMenuItems(actor).map(i => i.key);
    expect(data.movement.map(m => m.key)).toEqual(expected);
    for (const m of data.movement) {
      expect(m).not.toHaveProperty("action");
      expect(typeof m.label).toBe("string");
    }
  });

  it("в активном Encounter появляются боевые пункты (halfmove и т.п.)", () => {
    globalThis.game.combat = { started: true };
    const data = hudData(hudActor());
    expect(data.movement.map(m => m.key)).toContain("halfmove");
  });
});

describe("hudData: Прицеливание (wdbc-1rno.5) — всегда на виду, не вкладка", () => {
  it("вне Столкновения — пункты пусты", () => {
    const data = hudData(hudActor());
    expect(data.aiming.items).toEqual([]);
    expect(data.aiming.current).toBe("none");
  });

  it("в активном Encounter — две кнопки, action не сериализуется в данные", () => {
    globalThis.game.combat = { started: true };
    const data = hudData(hudActor({ actionPoints: { value: 2, max: 2 } }));
    expect(data.aiming.items.map(i => i.key)).toEqual(["aimHalf", "aimFull"]);
    for (const i of data.aiming.items) expect(i).not.toHaveProperty("action");
  });

  it("actor.system.aiming='half' — пункт aimHalf помечен active", () => {
    globalThis.game.combat = { started: true };
    const data = hudData(hudActor({ actionPoints: { value: 2, max: 2 }, aiming: "half" }));
    expect(data.aiming.current).toBe("half");
    expect(data.aiming.items.find(i => i.key === "aimHalf").active).toBe(true);
    expect(data.aiming.items.find(i => i.key === "aimFull").active).toBe(false);
  });
});

describe("hudData: вкладка «Химия» (wdbc-zdu4) — препараты актора для быстрого применения", () => {
  function drugItem({ id = "d1", name = "Стимм", quantity = 1, active = false, roundsRemaining = 0 } = {}) {
    return {
      id, name, type: "drug",
      system: {
        quantity, effect: "Тестовый эффект",
        activeEffect: { isActive: active, roundsRemaining }
      }
    };
  }

  it("препарат с количеством > 0 попадает в список, с полями для кнопки «Применить»", () => {
    const actor = hudActor({ items: [drugItem({ id: "d1", name: "Стимм", quantity: 2 })] });
    const data = hudData(actor);
    expect(data.chemistry).toHaveLength(1);
    expect(data.chemistry[0]).toMatchObject({ id: "d1", name: "Стимм", quantity: 2, active: false });
  });

  it("препарат с нулевым количеством, но активным эффектом — остаётся в списке (виден таймер)", () => {
    const actor = hudActor({ items: [drugItem({ id: "d2", quantity: 0, active: true, roundsRemaining: 4 })] });
    const data = hudData(actor);
    expect(data.chemistry).toHaveLength(1);
    expect(data.chemistry[0]).toMatchObject({ active: true, roundsRemaining: 4 });
  });

  it("препарат с нулевым количеством и без активного эффекта — не показывается (закончился)", () => {
    const actor = hudActor({ items: [drugItem({ id: "d3", quantity: 0, active: false })] });
    expect(hudData(actor).chemistry).toHaveLength(0);
  });

  it("предметы других типов (оружие, снаряжение) в список Химии не попадают", () => {
    const actor = hudActor({ items: [weaponItem(), drugItem({ id: "d4" })] });
    const ids = hudData(actor).chemistry.map(d => d.id);
    expect(ids).toEqual(["d4"]);
  });
});

describe("hudData: наручное/наплечное оружие (Independent/Wrist) — регрессия pr-reviewer перед пушем wdbc-mzno", () => {
  it("Болтшторм-перчатка (wrist, 0 занятости руки) остаётся в слоте руки с магазином, не в лотке «Безоружный бой»", () => {
    const gauntlet = {
      id: "gauntlet1", name: "Болтшторм Перчатка", type: "weapon",
      system: {
        weaponClass: "pistol", equipped: true,
        magazineCur: 48, magazineMax: 48,
        weaponProps: [{ key: "wrist" }]
      },
      getFlag: (scope, key) => (key === "weaponHand" ? "right" : undefined)
    };
    const actor = hudActor({ items: [gauntlet] });
    const data = hudData(actor);
    const main = data.hands.find(h => h.slot === "main");
    expect(main.empty).toBe(false);
    expect(main.id).toBe("gauntlet1");
    expect(main.clipMax).toBe(48);
    expect(data.zeroHand.find(z => z.id === "gauntlet1")).toBeUndefined();
  });

  it("интегральная атака с нулевым хватом (например, укус) — в лотке «Безоружный бой», не в слоте руки", () => {
    const bite = {
      id: "bite1", name: "Укус", type: "weapon",
      system: { weaponClass: "melee", equipped: true, grips: "Зуб", weaponProps: [] },
      getFlag: (scope, key) => (key === "integralAttack" ? true : undefined)
    };
    const actor = hudActor({ items: [bite] });
    const data = hudData(actor);
    expect(data.hands.find(h => h.slot === "main").empty).toBe(true);
    expect(data.zeroHand.map(z => z.id)).toContain("bite1");
  });

  it("1-ручная интегральная атака (Дар Одержимого — Клинок и т.п.) — в слоте руки, не пропадает из HUD (wdbc-alxr)", () => {
    const blade = {
      id: "blade1", name: "Blade / Клинок", type: "weapon",
      system: { weaponClass: "melee", equipped: true, grips: "1р", weaponProps: [] },
      getFlag: (scope, key) => (key === "integralAttack" ? true : (key === "weaponHand" ? "right" : undefined))
    };
    const actor = hudActor({ items: [blade] });
    const data = hudData(actor);
    const main = data.hands.find(h => h.slot === "main");
    expect(main.empty).toBe(false);
    expect(main.id).toBe("blade1");
    expect(data.zeroHand.map(z => z.id)).not.toContain("blade1");
  });
});

describe("initHUD: панель в body, а не в #ui-bottom (hud-1024-px)", () => {
  it("fixed-панель не вкладывается в трансформированный #ui-middle", async () => {
    const prevHooks = globalThis.Hooks, prevDoc = globalThis.document, prevUser = globalThis.game.user;
    const into = [];
    globalThis.Hooks = { on() {} };
    globalThis.document = {
      getElementById: id => (id === "ui-bottom" || id === "interface") ? { appendChild: () => into.push(id) } : null,
      createElement: () => ({}),
      body: { classList: { add() {} }, appendChild: () => into.push("body") }
    };
    globalThis.game.user = { isGM: false, character: null };
    try {
      const { initHUD } = await import("../../module/apps/hud.mjs");
      initHUD();
      expect(into).toEqual(["body"]);
    } finally {
      globalThis.Hooks = prevHooks; globalThis.document = prevDoc; globalThis.game.user = prevUser;
    }
  });
});

describe("initHUD: эффекты на акторе перерисовывают HUD (hud-activeeffect)", () => {
  it("create/update/deleteActiveEffect своего актора вызывает перерисовку, чужого — нет", async () => {
    const handlers = {};
    const lookups = [];
    const prevHooks = globalThis.Hooks;
    const prevDoc = globalThis.document;
    globalThis.Hooks = { on: (name, fn) => { (handlers[name] ??= []).push(fn); } };
    globalThis.document = {
      getElementById: id => { lookups.push(id); return null; },
      createElement: () => ({}),
      body: { classList: { add() {} }, appendChild() {} }
    };
    const prevUser = globalThis.game.user;
    globalThis.game.user = { isGM: false, character: { id: "actor-1", type: "character" } };
    try {
      const { initHUD } = await import("../../module/apps/hud.mjs");
      initHUD();
      const after = () => lookups.length;
      for (const name of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
        expect(handlers[name]?.length).toBe(1);
        const before = after();
        handlers[name][0]({ parent: { id: "actor-1", documentName: "Actor" } });
        expect(after()).toBeGreaterThan(before);
        const mid = after();
        handlers[name][0]({ parent: { id: "other", documentName: "Actor" } });
        expect(after()).toBe(mid);
      }
      const before = after();
      handlers.createActiveEffect[0]({ parent: { documentName: "Item", parent: { id: "actor-1" } } });
      expect(after()).toBeGreaterThan(before);
    } finally {
      globalThis.Hooks = prevHooks;
      globalThis.document = prevDoc;
      globalThis.game.user = prevUser;
    }
  });
});
