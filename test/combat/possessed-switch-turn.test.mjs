// «Подменить» раз в Ход — с настоящим rules/cooldown.mjs (QA 11.12: в живом
// бою второй клик в том же Ходу снова передавал тело).
import "../support/foundry-stub.mjs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { bodyController } from "../../module/rules/body-control.mjs";

vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: vi.fn(async () => null) }));
vi.mock("../../module/rules/twin-spirit.mjs", () => ({ twinDemonOf: () => null }));

const host = () => {
  const a = { type: "character", name: "Хост", uuid: "Actor.h", items: [{ type: "talent", name: "Switch / Подменить" }], flags: { "warhammer-dbc": {} } };
  const path = k => k.split(".");
  a.getFlag = (s, k) => path(k).reduce((o, p) => o?.[p], a.flags[s]);
  a.setFlag = vi.fn(async (s, k, v) => {
    const ks = path(k); let o = a.flags[s];
    for (const p of ks.slice(0, -1)) o = (o[p] ??= {});
    o[ks.at(-1)] = v;
  });
  a.unsetFlag = vi.fn(async (s, k) => { delete a.flags[s][k]; });
  // actor.update с путями через точку и «-=ключ» (как у Foundry).
  a.update = vi.fn(async upd => {
    for (const [k, v] of Object.entries(upd)) {
      const ks = path(k); let o = a;
      for (const p of ks.slice(0, -1)) o = (o[p] ??= {});
      const last = ks.at(-1);
      if (last.startsWith("-=")) delete o[last.slice(2)]; else o[last] = v;
    }
  });
  return a;
};

describe("Подменить: раз в Ход в бою", () => {
  beforeEach(() => { globalThis.ui = { notifications: { warn: vi.fn(() => "warn") } }; });

  it("второй клик в том же Ходу — отказ; новый Ход — снова можно", async () => {
    const { useSwitch } = await import("../../module/combat/body-control.mjs");
    const h = host();
    globalThis.game.combat = { id: "c1", started: true, round: 1, turn: 0, turns: [{ actor: h }] };
    await useSwitch(h);
    expect(bodyController(h)).toBe("demon");
    await useSwitch(h);
    expect(bodyController(h)).toBe("demon");
    expect(ui.notifications.warn).toHaveBeenCalled();
    game.combat.round = 2;
    await useSwitch(h);
    expect(bodyController(h)).toBe("host");
  });

  it("смена души и метка «раз в Ход» — одним обновлением (QA 12.12: отдельная метка затиралась)", async () => {
    const { useSwitch } = await import("../../module/combat/body-control.mjs");
    const h = host();
    globalThis.game.combat = { id: "c1", started: true, round: 1, turn: 0, turns: [{ actor: h }] };
    await useSwitch(h);
    expect(h.update).toHaveBeenCalledTimes(1);
    expect(Object.keys(h.update.mock.calls[0][0])).toEqual(
      ["flags.warhammer-dbc.bodyControl", "flags.warhammer-dbc.usageLimits.possessedSwitch"]);
    expect(h.setFlag).not.toHaveBeenCalled();
  });

  it("вне боя ограничения нет", async () => {
    const { useSwitch } = await import("../../module/combat/body-control.mjs");
    const h = host();
    globalThis.game.combat = null;
    await useSwitch(h);
    await useSwitch(h);
    expect(bodyController(h)).toBe("host");
  });
});
