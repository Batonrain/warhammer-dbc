// test/combat/superior-minion.test.mjs
// Превосходящий Миньон (core-12-m п.7): один на Хозяина; потеря — карточка
// Хозяину «−1d5 Бесчестия».
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { offerSuperiorMinionLoss, isSuperiorMinion } from "../../module/combat/superior-minion.mjs";
import { uniqueTierTaken } from "../../module/rules/minion-build.mjs";

const master = { uuid: "Actor.m", name: "Хозяин", items: [] };
beforeEach(() => { resetCaptured(); globalThis.fromUuid = async u => (u === "Actor.m" ? master : null); });

describe("Превосходящий Миньон", () => {
  it("гибель — карточка Хозяину с кнопкой перманентного урона 1d5 в Inf", async () => {
    const minion = { name: "Правая Рука", system: { minionTier: "superior", masterUuid: "Actor.m" } };
    expect(await offerSuperiorMinionLoss(minion)).toBe(true);
    const html = captured.chat[0].content;
    expect(html).toContain('data-keys="inf"');
    expect(html).toContain('data-permanent="1"');
    expect(html).toContain('data-actor-uuid="Actor.m"');
  });
  it("обычный Миньон — карточки нет", async () => {
    expect(isSuperiorMinion({ system: { minionTier: "greater", masterUuid: "Actor.m" } })).toBe(false);
    expect(await offerSuperiorMinionLoss({ system: { minionTier: "greater", masterUuid: "Actor.m" } })).toBe(false);
  });
  it("второй Превосходящий — занято", () => {
    const talent = { type: "talent", name: "Minion of Chaos", id: "t1", flags: { "warhammer-dbc": { minionSlot: { group: "human", tier: "superior" } } } };
    expect(uniqueTierTaken({ items: [] }, "superior")).toBe(false);
    expect(uniqueTierTaken({ items: [] }, "superior", [{ system: { minionTier: "superior" } }])).toBe(true);
    expect(uniqueTierTaken({ items: [] }, "greater", [{ system: { minionTier: "greater" } }])).toBe(false);
    expect(uniqueTierTaken({ items: [talent] }, "superior")).toBe(true);
  });
});
