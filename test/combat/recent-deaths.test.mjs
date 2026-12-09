// test/combat/recent-deaths.test.mjs
//
// Разведка п.3 «кто умер, когда, кто видел»: возраст смерти по метке
// deceasedAt, умершие рядом, и потребители — Маг-Каннибал (труп не старше
// суток), Вампир (знает о смерти Раба), Экземптус (псайкер умер на глазах).

import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { deathAgeRounds, recentDeathsNear, DAY_ROUNDS } from "../../module/combat/recent-deaths.mjs";
import { useCannibalMage } from "../../module/combat/warlock.mjs";
import { offerBloodSlaveDeath } from "../../module/combat/blood-slaves.mjs";
import { offerExemptusOnDeath } from "../../module/combat/archmagus.mjs";

const NS = "warhammer-dbc";
const talent = name => ({ type: "talent", name, system: {} });

function actor(name, { flags = {}, items = [], system = {} } = {}) {
  const a = {
    id: name, uuid: `Actor.${name}`, name, type: "character", items, system: { characteristics: { t: { total: 40, bonus: 4 } }, ...system },
    flags: { [NS]: { ...flags } },
    getFlag: (_s, k) => a.flags[NS][k],
    setFlag: async (_s, k, v) => { a.flags[NS][k] = v; },
    unsetFlag: async (_s, k) => { delete a.flags[NS][k]; },
    testUserPermission: (u) => u.id === "owner"
  };
  return a;
}
const dead = (name, diedAt, opts = {}) => actor(name, { ...opts, flags: { deceased: true, deceasedAt: diedAt, ...(opts.flags ?? {}) } });

/** Сцена с токенами: документ знает parent (сцену) — так его ищет tokensWithinRadius. */
function scene(list) {
  const toks = []; toks.contents = toks;   // как EmbeddedCollection: перебирается и знает contents
  const sc = { grid: { size: 100, distance: 1 }, tokens: toks, tokenVision: false };   // без учёта света
  const placeables = list.map(([a, x, extra = {}]) => {
    const document = { id: `tok-${a.id}`, name: a.name, x, y: 0, width: 1, height: 1, elevation: 0, actor: a, parent: sc, hidden: false, sight: { range: 0, angle: 360 }, ...extra };
    a.getActiveTokens = () => [document];
    sc.tokens.contents.push(document);
    return { actor: a, document };
  });
  globalThis.canvas = { ready: true, scene: sc, tokens: { placeables } };
  return placeables;
}

let saved;
beforeEach(() => {
  resetCaptured();
  saved = { canvas: globalThis.canvas, combat: game.combat, time: game.time, targets: game.user.targets, users: game.users };
  game.combat = { id: "c1", round: 5, started: true };
  game.time = { worldTime: 100000 };
});
afterEach(() => {
  globalThis.canvas = saved.canvas; game.combat = saved.combat; game.time = saved.time;
  game.user.targets = saved.targets; game.users = saved.users;
});

describe("возраст смерти и умершие рядом", () => {
  it("в том же бою — по Раундам; жив или без метки — null", () => {
    expect(deathAgeRounds(dead("A", { combatId: "c1", round: 4 }))).toBe(1);
    expect(deathAgeRounds(actor("Живой"))).toBeNull();
    expect(deathAgeRounds(actor("Без метки", { flags: { deceased: true } }))).toBeNull();
  });

  it("recentDeathsNear: в радиусе и не старше порога; живые и давние — нет", () => {
    const me = actor("Я");
    scene([
      [me, 0],
      [dead("Свежий", { combatId: "c1", round: 5 }), 300],
      [dead("Прошлый Раунд", { combatId: "c1", round: 4 }), 300],
      [dead("Давний", { combatId: "c1", round: 2 }), 300],
      [dead("Далеко", { combatId: "c1", round: 5 }), 5000],
      [actor("Живой"), 300]
    ]);
    expect(recentDeathsNear(me, 10, 1).map(t => t.name)).toEqual(["Свежий", "Прошлый Раунд"]);
  });
});

describe("Маг-Каннибал: выцеленный труп", () => {
  const mage = () => actor("Маг", { items: [talent("Cannibal Mage / Маг-Каннибал")] });
  const target = a => { game.user.targets = new Set([{ actor: a }]); };

  it("живая цель — отказ, Тёмные Искусства не освобождены", async () => {
    const m = mage(); target(actor("Пленник"));
    await useCannibalMage(m);
    expect(captured.warnings.at(-1)).toContain("жив");
    expect(captured.chat).toEqual([]);
  });

  it("труп старше суток — отказ", async () => {
    const m = mage(); game.combat = null;
    target(dead("Старый", { worldTime: 100000 - (DAY_ROUNDS + 1) * 6 }));
    await useCannibalMage(m);
    expect(captured.warnings.at(-1)).toContain("больше суток");
    expect(captured.chat).toEqual([]);
  });

  it("свежий труп — эффект как раньше", async () => {
    const m = mage(); game.combat = null;
    target(dead("Свежий", { worldTime: 100000 - 600 }));
    await useCannibalMage(m);
    expect(captured.chat.at(-1).content).toContain("Маг-Каннибал");
  });
});

describe("Вампир знает, когда умер его Раб", () => {
  it("шёпот хозяину и ГМу, чужим — нет", async () => {
    const master = actor("Вампир");
    globalThis.fromUuid = async uuid => (uuid === master.uuid ? master : null);
    game.users = [{ id: "gm", isGM: true }, { id: "owner" }, { id: "other" }];
    const slave = actor("Раб", { flags: { bloodSlaveOf: master.uuid } });
    expect(await offerBloodSlaveDeath(slave)).toBe(true);
    const msg = captured.chat.at(-1);
    expect(msg.content).toContain("Раб");
    expect(msg.whisper).toEqual(["gm", "owner"]);
    globalThis.fromUuid = async () => null;
  });

  it("не Раб — ничего", async () => {
    expect(await offerBloodSlaveDeath(actor("Простой"))).toBe(false);
    expect(captured.chat).toEqual([]);
  });
});

describe("Экземптус: псайкер умер на глазах у Архимага", () => {
  const arch = () => actor("Архимаг", { items: [talent("Exemptus / Экземптус")] });

  it("видящий Архимаг получает карточку, не видящий — нет", async () => {
    const a1 = arch(), a2 = actor("Слепец", { items: [talent("Exemptus / Экземптус")] });
    const psy = dead("Псайкер", {}, { system: { psyker: { rating: 3 } } });
    scene([[a1, 300], [a2, 300, { sight: { range: 0, angle: 90 }, rotation: 0 }], [psy, 0]]);
    expect(await offerExemptusOnDeath(psy)).toBe(1);
    expect(captured.chat.at(-1).content).toContain("Псайкер");
  });

  it("не псайкер или спрятанный токен — ничего", async () => {
    const a1 = arch();
    const plain = dead("Солдат", {});
    scene([[a1, 300], [plain, 0]]);
    expect(await offerExemptusOnDeath(plain)).toBe(0);
    const psy = dead("Тайный", {}, { system: { psyker: { rating: 3 } } });
    scene([[a1, 300], [psy, 0, { hidden: true }]]);
    expect(await offerExemptusOnDeath(psy)).toBe(0);
    expect(captured.chat).toEqual([]);
  });
});
