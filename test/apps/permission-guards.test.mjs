// Аудит 25.12, порция 3, п.11: мастер миньона без права на создание акторов отказывает сразу.
import "../support/foundry-stub.mjs";
import { describe, it, expect, afterEach, vi } from "vitest";
import { onMinionCreate } from "../../module/apps/minion-creator.mjs";

const prev = { game: globalThis.game, ui: globalThis.ui };
afterEach(() => { globalThis.game = prev.game; globalThis.ui = prev.ui; });

describe("мастер миньона без ACTOR_CREATE", () => {
  it("предупреждает до окна", async () => {
    const warn = vi.fn();
    globalThis.ui = { notifications: { warn, info: vi.fn() } };
    globalThis.game = { ...prev.game, actors: [], user: { can: () => false } };
    const talent = { type: "talent", name: "Миньон Хаоса", id: "t1", system: {}, flags: { "warhammer-dbc": { minionTalent: { group: "beast", tier: "lesser" } } } };
    await onMinionCreate.call({ actor: { items: [talent], uuid: "Actor.m" } }, null);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Создавать акторов вам не разрешено"));
  });
});
