// test/combat/crown-of-prospero.test.mjs — Корона Просперо (core стр. 251).
import { describe, it, expect } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { crownOfProsperoHtml, crownOutcome, crownApplies } from "../../module/combat/crown-of-prospero.mjs";

describe("Корона Просперо", () => {
  it("1–81 — игнор, 99 — ещё Феномен, прочее — ничего", () => {
    expect(crownOutcome(1)).toBe("ignore");
    expect(crownOutcome(81)).toBe("ignore");
    expect(crownOutcome(82)).toBe("none");
    expect(crownOutcome(99)).toBe("extra");
    expect(crownOutcome(100)).toBe("none");
  });
  it("только Покровительство Тзинча и надетая Корона", () => {
    const crown = { flags: { "warhammer-dbc": { crownOfProspero: true } } };
    const tz = { system: { alignment: "heretic", patronGod: "tzeentch" }, items: [crown] };
    expect(crownApplies(tz)).toBe(crown);
    expect(crownApplies(tz, () => false)).toBe(null);
    expect(crownApplies({ system: { alignment: "heretic", patronGod: "nurgle" }, items: [crown] })).toBe(null);
  });
});

describe("ещё один Феномен на 99", () => {
  const bearer = { uuid: "Actor.t", name: "Колдун", getFlag: () => undefined, system: { alignment: "heretic", patronGod: "tzeentch" },
    items: [{ name: "Корона Просперо", flags: { "warhammer-dbc": { crownOfProspero: true } } }] };
  const html = async (dice, options) => { resetCaptured(); captured.dice = dice; return crownOfProsperoHtml(bearer, [], options); };

  it("идёт с тем же модификатором, что Феномен манифестации, и с кнопками эффектов", async () => {
    const out = await html([99, 32], { phenMod: 5 });          // 32+5 = 37 — Демоническая Маска
    expect(out).toContain("бросок 37");
    expect(out).toContain("Демоническая Маска");
    expect(out).toContain("wh-psyfx-btn");
  });
  it("75 и выше — сразу бросается Прорыв", async () => {
    const out = await html([99, 80, 3]);
    expect(out).toContain("Прорыв (бросок 3)");
    expect(out).toContain("Бормотание");
  });
});
