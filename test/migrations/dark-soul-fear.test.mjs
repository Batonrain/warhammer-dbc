// Аудит 31: миграция Тёмной Души УДАЛЯЕТ Черты с листа — проверяем, что
// снимается ровно выданный ею «Страх (1)», а остальное (свои записи ГМа, чужой
// Страх, другие выдачи мутации) остаётся. Механика — из настоящего пака.
import { describe, it, expect } from "vitest";
import { darkSoulFearPlan } from "../../module/migrations/dark-soul-fear.mjs";
import { DARK_SOUL_FEAR_KEY } from "../../module/rules/fear-bonus.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const NS = "warhammer-dbc";
const PACK = packDocById("packs-src/mutations/Общие_мутации", "i6UYOvh8Vl1yFyuI");
const MECH = PACK.flags[NS].mechanics;
const FEAR_GRANT = { id: "old1", kind: "trait", sourceUuid: "Compendium.warhammer-dbc.traits.Item.ntYh2fH5Tv8GH4qA" };
const GM_ENTRY = { id: "gm1", kind: "testMod", value: 10 };

const oldSoul = (mechanics) => ({ id: "soul", type: "mutation", name: "Dark Soul / Тёмная Душа",
  flags: { [NS]: { mechanics } } });
const trait = (id, name, grantedByItem) => ({ id, type: "trait", name, flags: { [NS]: grantedByItem ? { grantedByItem } : {} } });

describe("darkSoulFearPlan", () => {
  it("в паке у Тёмной Души есть Возможность — миграции есть что подставить", () => {
    expect(MECH.flatMap(g => g.entries).some(e => e.capabilityKey === DARK_SOUL_FEAR_KEY)).toBe(true);
  });

  it("старая копия: выдача Страха → Возможность, свои записи ГМа остаются; удаляется только выданный ею Страх", () => {
    const items = [
      oldSoul([{ id: "g", operator: "AND", entries: [FEAR_GRANT, GM_ENTRY] }]),
      trait("fearSoul", "Fear / Страх (1)", "soul"),         // выдан мутацией — снять
      trait("fearOwn", "Fear / Страх (2)", null),             // свой Страх актора — оставить
      trait("otherGrant", "Dark Sight / Тёмное Зрение", "soul"), // другая выдача мутации — оставить
      trait("fearOther", "Fear / Страх (1)", "otherItem")     // Страх от другого предмета — оставить
    ];
    const { updates, deletes } = darkSoulFearPlan(items, MECH);
    expect(deletes).toEqual(["fearSoul"]);
    expect(updates).toHaveLength(1);
    const entries = updates[0][`flags.${NS}.mechanics`][0].entries;
    expect(entries[0].capabilityKey).toBe(DARK_SOUL_FEAR_KEY);
    expect(entries.map(e => e.id)).toContain("gm1");
    expect(entries.some(e => e.kind === "trait")).toBe(false);
  });

  it("копия без Механики получает группу с Возможностью", () => {
    const { updates } = darkSoulFearPlan([oldSoul(undefined)], MECH);
    expect(updates[0][`flags.${NS}.mechanics`][0].entries.map(e => e.capabilityKey)).toEqual([DARK_SOUL_FEAR_KEY]);
  });

  it("идемпотентна: уже переведённая копия и её Страх не трогаются", () => {
    const items = [{ ...oldSoul(MECH), id: "soul" }, trait("fearSoul", "Fear / Страх (1)", "soul")];
    expect(darkSoulFearPlan(items, MECH)).toEqual({ updates: [], deletes: [] });
  });

  it("исходник не портится: план работает на копии Механики", () => {
    const mech = [{ id: "g", operator: "AND", entries: [FEAR_GRANT] }];
    darkSoulFearPlan([oldSoul(mech)], MECH);
    expect(mech[0].entries).toEqual([FEAR_GRANT]);
  });
});
