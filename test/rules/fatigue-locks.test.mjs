// test/rules/fatigue-locks.test.mjs
//
// Замок Усталости (core-11, книга «Опасности» стр. 483, «Болезни» стр. 470):
// Усталость, которую нельзя снять, пока не кончился её источник. Надбавка
// поверх хранимой (как у Гангрены), снятие источника переводит её в обычную.

import "../support/foundry-stub.mjs";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import {
  fatigueLocks, fatigueLockTotal, releaseFatigueLockFields, faintHeldByLock, lockFatigueFields
} from "../../module/rules/fatigue-locks.mjs";
import {
  fatigueChangeFields, addLockedFatigue, releaseFatigueLock, removeFatigue, fatiguePeriodRest, fatigueSleep
} from "../../module/sheets/tabs/conditions.mjs";
import { effectiveFatigue } from "../../module/rules/situational.mjs";
import { charLossPortionsStep, charLossPortionsHeal, charLossPortionsAddFields } from "../../module/rules/char-loss.mjs";

const NS = "warhammer-dbc";

function makeActor({ fatigue = 0, locks = {}, tb = 4, wb = 3, conditions = {}, items = [], portions = [] } = {}) {
  const flags = { [NS]: { fatigueLocks: { ...locks } } };
  const a = {
    name: "Путник", items, flags,
    system: {
      fatigue: { value: fatigue, max: tb + wb },
      characteristics: { t: { bonus: tb, total: tb * 10 }, wp: { bonus: wb } },
      conditions: { ...conditions },
      charLossPortions: portions
    },
    getFlag: (s, k) => flags[s]?.[k],
    update: async data => {
      for (const [path, v] of Object.entries(data)) {
        const parts = path.split(".");
        let node = a;
        for (const p of parts.slice(0, -1)) node = (node[p] ??= {});
        node[parts.at(-1)] = v;
      }
    }
  };
  return a;
}

beforeEach(resetCaptured);

describe("подсчёт замков", () => {
  it("хранимые и живые складываются, нули пропускаются", () => {
    const disease = { id: "d1", type: "disease", name: "Лёгкая", system: { active: true, fatigueLock: 1 } };
    const sleeping = { id: "d2", type: "disease", name: "Инкубация", system: { active: false, fatigueLock: 1 } };
    const a = makeActor({ locks: { thirst: 1, heat: 2, hunger: 0 }, conditions: { gangrene: true }, items: [disease, sleeping] });
    expect(fatigueLocks(a)).toEqual({ thirst: 1, heat: 2, gangrene: 1, "disease:d1": 1 });
    expect(fatigueLockTotal(a)).toBe(5);
  });

  it("действующая Усталость = хранимая + замки", () => {
    expect(effectiveFatigue(makeActor({ fatigue: 2, locks: { thirst: 1 } }))).toBe(3);
  });

  it("обморок держат только жара и холод", () => {
    expect(faintHeldByLock(makeActor({ locks: { thirst: 3 } }))).toBe(false);
    expect(faintHeldByLock(makeActor({ locks: { cold: 1 } }))).toBe(true);
  });
});

describe("отдых не снимает запертое", () => {
  it("−1 снимает только хранимую; замок остаётся", async () => {
    const a = makeActor({ fatigue: 1, locks: { thirst: 1 } });
    await removeFatigue(a, 1);
    expect(a.system.fatigue.value).toBe(0);
    expect(effectiveFatigue(a)).toBe(1);
  });

  it("Час отдыха при одной запертой — нечего снимать", async () => {
    const a = makeActor({ fatigue: 0, locks: { heat: 1 } });
    await fatiguePeriodRest(a);
    expect(effectiveFatigue(a)).toBe(1);
  });

  it("полноценный сон снимает обычную и замок сна, но не жажду", async () => {
    const a = makeActor({ fatigue: 3, locks: { sleep: 1, thirst: 1 } });
    await fatigueSleep(a);
    expect(a.system.fatigue.value).toBe(0);
    expect(fatigueLocks(a)).toEqual({ thirst: 1 });
  });
});

describe("рост замка", () => {
  it("addLockedFatigue растит замок источника, хранимая не меняется", async () => {
    const a = makeActor({ fatigue: 2 });
    await addLockedFatigue(a, "heat", 1);
    expect(a.system.fatigue.value).toBe(2);
    expect(fatigueLocks(a)).toEqual({ heat: 1 });
  });

  it("замок дотянул до порога T.b+W.b — обморок", () => {
    const a = makeActor({ fatigue: 6, tb: 4, wb: 3 });
    const res = fatigueChangeFields(a, 6, { lock: { key: "cold", add: 1 } });
    expect(res.effective).toBe(7);
    expect(res.fainted).toBeTruthy();
    expect(res.fields[`flags.${NS}.fatigueLocks.cold`]).toBe(1);
  });

  it("обморок от жары не проходит, пока замок стоит", () => {
    const a = makeActor({ fatigue: 2, locks: { heat: 5 }, conditions: { unconscious: true, fatigueFaintWakeAt: 100 } });
    const res = fatigueChangeFields(a, 1, { wake: true });
    expect(res.woke).toBe(false);
    expect(res.fields["system.conditions.unconscious"]).toBeUndefined();
  });

  it("без источника тот же обморок проходит", () => {
    const a = makeActor({ fatigue: 7, conditions: { unconscious: true, fatigueFaintWakeAt: 100 } });
    expect(fatigueChangeFields(a, 6, { wake: true }).woke).toBe(true);
  });
});

describe("источник кончился", () => {
  it("замок переходит в обычную Усталость (действующая та же)", async () => {
    const a = makeActor({ fatigue: 1, locks: { thirst: 1 } });
    const n = await releaseFatigueLock(a, "thirst");
    expect(n).toBe(1);
    expect(a.system.fatigue.value).toBe(2);
    expect(fatigueLockTotal(a)).toBe(0);
    expect(effectiveFatigue(a)).toBe(2);
  });

  it("запертые порции урона оттаивают, отсчёт — с момента снятия", () => {
    const a = makeActor({ locks: { thirst: 1 }, portions: [
      { key: "s", amount: 3, hours: 1, until: 0, at: 50, lock: "thirst" },
      { key: "t", amount: 2, hours: 1, until: 0, at: 50, lock: "cold" }
    ] });
    const { patch, portions } = releaseFatigueLockFields(a, "thirst", 10000);
    expect(portions).toBe(1);
    const list = patch["system.charLossPortions"];
    expect(list[0].lock).toBeUndefined();
    expect(list[0].at).toBe(10000 + 3600);
    expect(list[1].lock).toBe("cold");
  });

  it("нечего снимать — пустой патч", () => {
    expect(releaseFatigueLockFields(makeActor(), "heat").patch).toEqual({});
  });

  it("lockFatigueFields копит к тому, что уже есть", () => {
    expect(lockFatigueFields(makeActor({ locks: { cold: 2 } }), "cold", 1)).toEqual({ [`flags.${NS}.fatigueLocks.cold`]: 3 });
  });
});

describe("запертый урон в Характеристики", () => {
  const sys = (portions, total = 40) => ({ characteristics: { s: { total } }, charLossPortions: portions });

  it("порция с lock не восстанавливается по часам", () => {
    const p = [{ key: "s", amount: 2, hours: 1, until: 0, at: 0, lock: "thirst" }];
    expect(charLossPortionsStep(sys(p), {}, 99999)).toBeNull();
  });

  it("и не лечится", () => {
    const p = [{ key: "s", amount: 2, hours: 1, until: 0, at: 0, lock: "thirst" }];
    expect(charLossPortionsHeal(sys(p), "s", 5).healed).toBe(0);
  });

  it("добавление урона с lock его сохраняет", () => {
    const { patch } = charLossPortionsAddFields(sys([]), [{ key: "s", amount: 2, hours: 1, lock: "thirst" }], 0);
    expect(patch["system.charLossPortions"][0].lock).toBe("thirst");
  });
});
