// test/rules/body-control.test.mjs
//
// Одержимый (core стр. 130). Switch / Подменить: раз в Ход за свободное действие тело переходит другой душе.
// Shared Defense / Общая Защита: доп. Реакция, тратит её неконтролирующая душа — своими A/WS и Навыком,
// без Проявления и Даров.

import "../support/foundry-stub.mjs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  bodyController, otherSoul, secondSoulDefence, withoutPossessionMods, hasSwitch, hasSharedDefense, BODY_CONTROL_FLAG
} from "../../module/rules/body-control.mjs";

vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: vi.fn(async () => null) }));
const used = new Set();
vi.mock("../../module/rules/cooldown.mjs", () => ({
  isThrottleReady: vi.fn((doc, flag) => !used.has(flag)),
  markThrottleUsed: vi.fn(async (doc, flag) => { used.add(flag); }),
  capabilityUsedPatch: vi.fn((doc, flag) => { used.add(flag); return {}; })
}));
vi.mock("../../module/combat/action-economy.mjs", () => ({
  isEncounterActive: () => true, hasActionEconomy: () => true, canSpendReaction: () => true,
  hasReactedToAttack: (a, id) => (a.reacted ?? []).includes(id),
  markReactedToAttack: vi.fn(async (a, id) => { a.reacted = [...(a.reacted ?? []), id]; }),
  actionBlockReason: a => a.blocked ?? null,
  _maybeClearAiming: vi.fn(async () => {})
}));
vi.mock("../../module/rules/twin-spirit.mjs", () => ({ twinDemonOf: a => a.demon ?? null }));

const talent = name => ({ type: "talent", name });
const creature = ({ ag = 30, ws = 35, dodge = "untrained", parry = "untrained", name = "x" } = {}) => ({
  name, system: { characteristics: { ag: { total: ag }, ws: { total: ws } }, skills: { dodge: { rank: dodge }, parry: { rank: parry } } }
});
const host = (talents, control = null, demon = null) => {
  const a = {
    ...creature({ ag: 30, ws: 40, dodge: "trained", name: "Хост" }), items: talents.map(talent), demon,
    flags: { "warhammer-dbc": control ? { [BODY_CONTROL_FLAG]: control } : {} }
  };
  a.setFlag = vi.fn(async (s, k, v) => { a.flags[s][k] = v; });
  a.unsetFlag = vi.fn(async (s, k) => { delete a.flags[s][k]; });
  a.update = vi.fn(async upd => {
    for (const [k, v] of Object.entries(upd)) {
      const key = k.replace("flags.warhammer-dbc.", "");
      if (key.startsWith("-=")) delete a.flags["warhammer-dbc"][key.slice(2)]; else a.flags["warhammer-dbc"][key] = v;
    }
  });
  return a;
};

describe("Одержимый: кто ведёт тело", () => {
  it("по умолчанию — хост; метка demon — демон", () => {
    expect(bodyController(host([]))).toBe("host");
    expect(bodyController(host([], "demon"))).toBe("demon");
    expect(otherSoul("host")).toBe("demon");
  });

  it("Таланты по английскому и русскому имени", () => {
    expect(hasSwitch(host(["Switch / Подменить"]))).toBe(true);
    expect(hasSharedDefense(host(["Shared Defense / Общая Защита"]))).toBe(true);
    expect(hasSharedDefense(host(["Shared Pain"]))).toBe(false);
  });
});

describe("Общая Защита: профиль второй души", () => {
  const demon = creature({ ag: 50, ws: 45, dodge: "veteran", name: "Демонетка" });

  it("тело ведёт хост — бросает демон своими A и Уклонением", () => {
    const s = secondSoulDefence(host([], null, demon), "dodge", demon);
    expect(s).toMatchObject({ soul: "demon", stat: "Ag", total: 50 + 20, secondSoul: true });
    expect(s.label).toContain("Демонетка");
  });

  it("тело ведёт демон — бросает хост своими WS и Парированием", () => {
    const h = host([], "demon", demon);
    const s = secondSoulDefence(h, "parry", demon);
    expect(s).toMatchObject({ soul: "host", stat: "WS", total: 40 - 20, rank: -20 });
  });

  it("листа демона нет — второй души для защиты нет", () => {
    expect(secondSoulDefence(host([]), "dodge", null)).toBeNull();
  });

  it("снимает поправки Даров и подмены WS/BS, остальное оставляет", () => {
    const r = withoutPossessionMods({ list: [
      { ruleId: "item.Clawed / Дар: Когти.e1", label: "Когти", value: 10 },
      { ruleId: "possession.swap.ws", label: "Подмена WS", value: 15 },
      { ruleId: "stance.defensive", label: "Стойка", value: 10 },
      { ruleId: "fatigue", label: "Усталость", value: -10 }
    ] });
    expect(r.total).toBe(0);
    expect(r.parts).toEqual(["Стойка +10", "Усталость -10"]);
  });
});

describe("Обвязка", () => {
  beforeEach(() => used.clear());

  it("Подменить: передаёт тело и закрыт до следующего Хода", async () => {
    const { useSwitch } = await import("../../module/combat/body-control.mjs");
    const h = host(["Switch / Подменить"]);
    await useSwitch(h);
    expect(bodyController(h)).toBe("demon");
    await useSwitch(h);
    expect(bodyController(h)).toBe("demon");
    used.clear();
    await useSwitch(h);
    expect(bodyController(h)).toBe("host");
  });

  it("Подменить без Таланта — ничего", async () => {
    const { useSwitch } = await import("../../module/combat/body-control.mjs");
    const h = host([]);
    await useSwitch(h);
    expect(bodyController(h)).toBe("host");
  });

  it("Общая Защита: выбор второй души, раз в Раунд, атака закрыта для повторной Реакции", async () => {
    const { chooseSharedDefense, spendSharedDefense } = await import("../../module/combat/body-control.mjs");
    const demon = creature({ ag: 50, dodge: "trained", name: "Демонетка" });
    const h = host(["Shared Defense / Общая Защита"], null, demon);
    const wait = vi.spyOn(foundry.applications.api.DialogV2, "wait").mockResolvedValue("soul");
    const soul = await chooseSharedDefense(h, "dodge", { attackId: "a1" });
    expect(soul).toMatchObject({ soul: "demon", total: 60 });
    await spendSharedDefense(h, "a1");
    expect(h.reacted).toEqual(["a1"]);
    expect(await chooseSharedDefense(h, "dodge", { attackId: "a2" })).toBeNull();
    used.clear();
    expect(await chooseSharedDefense(h, "dodge", { attackId: "a1" })).toBeNull();
    wait.mockResolvedValue("body");
    expect(await chooseSharedDefense(h, "dodge", { attackId: "a3" })).toBeNull();
    wait.mockResolvedValue("cancel");
    expect(await chooseSharedDefense(h, "dodge", { attackId: "a3" })).toBe(false);
    expect(await chooseSharedDefense(host([], null, demon), "dodge", { attackId: "a4" })).toBeNull();
    // Тело Оглушено — Реакции нет ни у одной души: окно выбора не открывается.
    wait.mockClear();
    const stunned = host(["Shared Defense / Общая Защита"], null, demon);
    stunned.blocked = "Оглушён";
    expect(await chooseSharedDefense(stunned, "dodge", { attackId: "a5" })).toBeNull();
    expect(wait).not.toHaveBeenCalled();
    wait.mockRestore();
  });
});
