// За Гранью Человека (стр. 62): Характеристику можно выбрать и у Таланта,
// который перетащили или выдали, — раньше её спрашивала только покупка.
import { describe, it, expect, beforeEach } from "vitest";
import { captured } from "../support/foundry-stub.mjs";
import { bindBeyondHuman, onBeyondHumanCreated } from "../../module/apps/beyond-human-bind.mjs";
import { beyondHumanRating } from "../../module/rules/beyond-human.mjs";

function talent(system = {}) {
  const chars = Object.fromEntries(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]
    .map(k => [k, { total: k === "s" ? 72 : 40, bonus: 4 }]));
  const actor = { name: "Кхарн", type: "character", system: { aptitudes: ["s", "offence"], characteristics: chars },
    items: [], getFlag: () => undefined };
  const item = { type: "talent", name: "Beyond Human / За Гранью Человека", actor,
    system: { tier: 3, aptSource: "", specialization: "WS, BS, S, T, A, I, P, W, F", aptitudes: [], cost: 0, ...system },
    getFlag: () => undefined,
    update: async upd => { for (const [k, v] of Object.entries(upd)) item.system[k.replace("system.", "")] = v; } };
  actor.items.push(item);
  return item;
}
const form = value => ({ elements: { beyondHumanChar: { value } } });

beforeEach(() => { captured.dialog = null; globalThis.game.user.id = "u1"; });

describe("привязка Таланта на листе", () => {
  it("выданный Талант спрашивает Характеристику, и +1 начинает считаться", async () => {
    const item = talent({ granted: true });
    expect(beyondHumanRating(item.actor, "s")).toBe(0);

    const done = onBeyondHumanCreated(item, "u1");
    expect(captured.dialog.content).toContain("⚠ Стойкость (T)");
    expect(captured.dialog.content).not.toContain("⚠ Сила");
    await captured.press("ok", form("s"));
    await done;

    expect(item.system).toMatchObject({ aptSource: "s", specialization: "Сила", cost: 0 });
    expect(beyondHumanRating(item.actor, "s")).toBe(1);
  });

  it("«Позже» ничего не меняет; уже привязанный и чужой не спрашивают", async () => {
    const item = talent();
    const done = onBeyondHumanCreated(item, "u1");
    await captured.press("later", form("s"));
    await done;
    expect(item.system.aptSource).toBe("");

    captured.dialog = null;
    await onBeyondHumanCreated(talent(), "u2");
    await onBeyondHumanCreated(talent({ aptSource: "s" }), "u1");
    expect(captured.dialog).toBeNull();
  });

  it("у купленного смена Характеристики пересчитывает цену, пустой выбор снимает +1", async () => {
    const item = talent({ purchased: true, cost: 1 });
    await bindBeyondHuman(item, "s");
    const friendly = item.system.cost;
    await bindBeyondHuman(item, "fel");
    expect(friendly).toBeGreaterThan(1);
    expect(item.system.cost).toBeGreaterThan(friendly);

    await bindBeyondHuman(item, "");
    expect(beyondHumanRating(item.actor, "fel")).toBe(0);
  });
});
