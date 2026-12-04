// test/combat/runic-weaves-core9.test.mjs
//
// core-9 (книга «VI. Мистика», стр. 433–434): рунические вязи, срабатывающие
// в бою и при манифестации.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";

const { _applyWeaponPropEffect } = await import("../../module/hooks.mjs");

/** Вязь, нанесённая «на технику» — активна самим фактом владения (носитель не нужен тесту). */
export const weaveWith = key => ({
  id: "w-" + key, name: key, type: "runicWeave", system: { installedOnType: "vehicle" },
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND",
    entries: [{ id: "e", kind: "capability", capabilityKey: key, when: {} }] }] } }
});

beforeEach(() => resetCaptured());

describe("Глоток Реальности: провал против Hallucinogenic — второй шанс тестом W+0", () => {
  const target = items => {
    const system = { characteristics: { t: { total: 40 }, wp: { total: 50 } }, conditions: {}, wounds: { value: 20, max: 20, critical: 0 } };
    return {
      uuid: "Actor.h1", name: "Цель", isOwner: true, type: "character", system, items, flags: {},
      getFlag: () => undefined, getActiveTokens: () => [],
      update: async changes => {
        captured.updates.push(changes);
        for (const [k, v] of Object.entries(changes)) if (k.startsWith("system.conditions.")) system.conditions[k.slice(18)] = v;
      }
    };
  };
  const ds = { wpForceActorUuid: "Actor.h1", wpLabel: "Галлюциногенное", wpKey: "hallucinogenic",
    wpCondition: "hallucinogenic", wpTestChar: "t", wpTestMod: "-10" };

  it("с вязью: T провален (90), W+0 пройден (20 ≤ 50) — считается, что прошёл, галлюцинаций нет", async () => {
    const a = target([weaveWith("runicWeave.sipOfReality")]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 20];
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeFalsy();
    expect(captured.chat.at(-1).content).toContain("Глоток Реальности");
  });

  it("с вязью: W+0 тоже провален — галлюцинации наложены", async () => {
    const a = target([weaveWith("runicWeave.sipOfReality")]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 80, 5];
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeTruthy();
  });

  it("без вязи второго шанса нет", async () => {
    const a = target([]);
    globalThis.fromUuid = async () => a;
    captured.dice = [90, 5];   // T провален, сразу 1d10 природы галлюцинации
    await _applyWeaponPropEffect(ds);
    expect(a.system.conditions.hallucinogenic).toBeTruthy();
    expect(captured.chat.at(-1).content).not.toContain("Глоток Реальности");
  });
});

const { crownOfThornsRetaliation } = await import("../../module/combat/runic-weaves.mjs");
const { checkTargetWrite } = await import("../../module/combat/gm-relay.mjs");

describe("Корона Шипов: псайкер проиграл встречный W носителю — 1d10 X в голову", () => {
  const caster = () => {
    const system = { wounds: { value: 12, max: 12, critical: 0 } };
    return { uuid: "Actor.psy", name: "Псайкер", system, getFlag: () => undefined,
      update: async ch => { captured.updates.push(ch); if ("system.wounds.value" in ch) system.wounds.value = ch["system.wounds.value"]; } };
  };
  const wearer = items => ({ uuid: "Actor.w", name: "Носитель", type: "character", system: {}, items });
  const crown = weaveWith("runicWeave.crownOfThorns");

  it("носитель победил встречный W против психосилы — урон псайкеру", async () => {
    const c = caster();
    captured.dice = [7];
    const line = await crownOfThornsRetaliation(wearer([crown]), c, { psychic: true, charKey: "wp", winner: "theirs" });
    expect(line).toContain("Корона Шипов");
    expect(c.system.wounds.value).toBe(5);
  });
  it("не срабатывает: псайкер победил, тест не на W, не психосила, нет вязи", async () => {
    for (const [items, ctx] of [
      [[crown], { psychic: true, charKey: "wp", winner: "mine" }],
      [[crown], { psychic: true, charKey: "t", winner: "theirs" }],
      [[crown], { psychic: false, charKey: "wp", winner: "theirs" }],
      [[], { psychic: true, charKey: "wp", winner: "theirs" }]
    ]) {
      const c = caster();
      expect(await crownOfThornsRetaliation(wearer(items), c, ctx)).toBe("");
      expect(c.system.wounds.value).toBe(12);
    }
  });
  it("ГМ пропускает запись только от носителя вязи и в пределах 1…10", () => {
    const ok = { initiatorOwned: true, initiator: wearer([crown]) };
    expect(checkTargetWrite({ kind: "crownOfThorns", amount: 7 }, ok).ok).toBe(true);
    expect(checkTargetWrite({ kind: "crownOfThorns", amount: 11 }, ok).ok).toBe(false);
    expect(checkTargetWrite({ kind: "crownOfThorns", amount: 7 }, { initiatorOwned: true, initiator: wearer([]) }).ok).toBe(false);
  });
});

const { applyDamageToActor } = await import("../../module/combat/damage.mjs");
const { fenrisApplies } = await import("../../module/rules/runic-weave.mjs");

describe("Рунная Броня Фенриса: щит 1-65 против психосил, Варп-оружия и Выжигания Души", () => {
  const target = items => ({
    id: "f1", uuid: "Actor.f1", name: "Волк", type: "character",
    system: { absorption: { body: 0, toughnessBonus: 0, propFlags: {}, wornOnly: {} },
      characteristics: { wp: { bonus: 4 }, t: { bonus: 4 } }, fatigue: { value: 0, max: 10 },
      wounds: { value: 20, critical: 0, max: 20 } },
    items: Object.assign([...items], { contents: items }),
    getFlag: () => undefined,
    async update(d) { if (d["system.wounds.value"] !== undefined) this.system.wounds.value = d["system.wounds.value"]; },
    async updateEmbeddedDocuments() { return []; }
  });
  const hit = over => ({ rawDamage: 15, penetration: 0, damageType: "energy", hitLocation: "Торс", attackerName: "Колдун", weaponName: "Сила", ...over });
  const fenris = weaveWith("runicWeave.runicArmourOfFenris");

  it("правило: психосила (не непрямая), Варп-оружие, Выжигание — да; непрямая, обычное, Освящённое — нет", () => {
    expect(fenrisApplies({ psychicPower: true })).toBe(true);
    expect(fenrisApplies({ warpWeapon: true })).toBe(true);
    expect(fenrisApplies({ soulBurn: true })).toBe(true);
    expect(fenrisApplies({ psychicPower: true, psychicIndirect: true })).toBe(false);
    expect(fenrisApplies({})).toBe(false);
    expect(fenrisApplies({ warpWeapon: true, sanctified: true })).toBe(false);
  });

  it("психосила: бросок 40 ≤ 65 — попадание аннулировано, Раны целы", async () => {
    const a = target([fenris]);
    captured.dice = [40];
    await applyDamageToActor(a, hit({ psychicPowerType: "attack" }));
    expect(a.system.wounds.value).toBe(20);
    expect(captured.chat.some(m => m.content.includes("Рунная Броня Фенриса"))).toBe(true);
  });

  const field = rating => ({ id: "ff" + rating, type: "forcefield", name: "Поле " + rating,
    system: { equipped: true, status: "active", currentRating: rating, overloadThreshold: 0, shieldType: "deflector", shieldNature: "technological" },
    flags: {}, getFlag() { return undefined; }, async update() {} });
  it("щит-предмет сильнее (1-80) — катится он, а не Фенрис; слабее (1-50) — Фенрис", async () => {
    let a = target([fenris, field(80)]);
    captured.dice = [40];
    await applyDamageToActor(a, hit({ psychicPowerType: "attack" }));
    expect(captured.chat.some(m => m.content.includes("Рунная Броня Фенриса"))).toBe(false);
    expect(a.system.wounds.value).toBe(20);
    resetCaptured();
    a = target([fenris, field(50)]);
    captured.dice = [60];
    await applyDamageToActor(a, hit({ psychicPowerType: "attack" }));
    expect(captured.chat.some(m => m.content.includes("Рунная Броня Фенриса"))).toBe(true);
    expect(a.system.wounds.value).toBe(20);
  });
  it("обычный болтер — щит Фенриса не бросается", async () => {
    const a = target([fenris]);
    captured.dice = [40];
    await applyDamageToActor(a, hit({ damageType: "explosive" }));
    expect(captured.chat.some(m => m.content.includes("Рунная Броня Фенриса"))).toBe(false);
    expect(a.system.wounds.value).toBeLessThan(20);
  });
});

const { markFleshOfFlesh } = await import("../../module/combat/runic-weaves.mjs");

describe("Плоть от Плоти: оружие запоминает последнюю раненую душу", () => {
  const setup = (withWeave = true) => {
    const ups = [];
    const blade = { id: "blade", uuid: "Item.blade", type: "weapon", isOwner: true, system: { equipped: true }, flags: {},
      update: async d => ups.push(d) };
    const fof = { id: "wv", type: "runicWeave", system: { installedOnType: "carrier", installedOn: "blade" },
      flags: { "warhammer-dbc": { mechanics: [{ entries: [{ kind: "capability", capabilityKey: "runicWeave.fleshOfFlesh" }] }] } } };
    const list = withWeave ? [blade, fof] : [blade];
    list.get = id => list.find(i => i.id === id) ?? null;
    const owner = { items: list };
    for (const i of list) i.parent = owner;
    globalThis.fromUuid = async () => blade;
    return ups;
  };
  it("живая цель — флаг на оружии", async () => {
    const ups = setup();
    await markFleshOfFlesh("Item.blade", { uuid: "Actor.v", type: "character", system: {} });
    expect(ups).toEqual([{ "flags.warhammer-dbc.fleshOfFleshTarget": "Actor.v" }]);
  });
  it("демон, техника или оружие без вязи — не запоминает", async () => {
    let ups = setup();
    await markFleshOfFlesh("Item.blade", { uuid: "Actor.d", type: "daemon", system: {} });
    await markFleshOfFlesh("Item.blade", { uuid: "Actor.t", type: "vehicle", system: {} });
    expect(ups).toEqual([]);
    ups = setup(false);
    await markFleshOfFlesh("Item.blade", { uuid: "Actor.v", type: "character", system: {} });
    expect(ups).toEqual([]);
  });
});

const { breakwaterAvailable } = await import("../../module/rules/runic-weave.mjs");
const { offerBreakwater } = await import("../../module/combat/runic-weaves.mjs");

describe("Волнолом: раз в Раунд отменить силу Телекинеза", () => {
  it("правило: только Телекинез, раз в Раунд; вне боя без ограничения", () => {
    expect(breakwaterAvailable({ discipline: "telekinesis", usedTag: null, tag: "c:1" })).toBe(true);
    expect(breakwaterAvailable({ discipline: "telekinesis", usedTag: "c:1", tag: "c:1" })).toBe(false);
    expect(breakwaterAvailable({ discipline: "telekinesis", usedTag: "c:1", tag: "c:2" })).toBe(true);
    expect(breakwaterAvailable({ discipline: "telekinesis", usedTag: "c:1", tag: null })).toBe(true);
    expect(breakwaterAvailable({ discipline: "telepathy", usedTag: null, tag: null })).toBe(false);
  });
  it("носитель выбрал «Отменить на себе» — тест Сопротивления не нужен", async () => {
    const flags = {};
    const t = { uuid: "Actor.b", name: "Стена", type: "character", system: {}, items: [weaveWith("runicWeave.breakwater")],
      getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
    const prev = foundry.applications.api.DialogV2.wait;
    foundry.applications.api.DialogV2.wait = async () => "self";
    try {
      expect(await offerBreakwater(t, { discipline: "telekinesis", label: "Толчок" })).toBe(true);
      expect(captured.chat.at(-1).content).toContain("Волнолом");
      expect(await offerBreakwater({ ...t, items: [] }, { discipline: "telekinesis" })).toBe(false);
    } finally { foundry.applications.api.DialogV2.wait = prev; }
  });
});

const { labyrinthOutcome } = await import("../../module/rules/runic-weave.mjs");
const { labyrinthButtonsHtml, handleLabyrinthClick, blackTongueButtonsHtml } = await import("../../module/combat/runic-weaves.mjs");

describe("Лабиринт Трещин: аннулировать Феномен/Прорыв", () => {
  it("правило: Феномен — 1 заряд и низший; Прорыв — d5 зарядов, 3-4 высший зверь, 5 герольд", () => {
    expect(labyrinthOutcome({})).toEqual({ charges: 1, rank: "lesser" });
    expect(labyrinthOutcome({ peril: true, d5: 2 })).toEqual({ charges: 2, rank: "lesser" });
    expect(labyrinthOutcome({ peril: true, d5: 4 })).toEqual({ charges: 4, rank: "greaterBeast" });
    expect(labyrinthOutcome({ peril: true, d5: 5 })).toEqual({ charges: 5, rank: "herald" });
  });
  it("кнопка: урон 1d5+эPR, заряд вязи, выгорание на 9", async () => {
    const weave = weaveWith("runicWeave.labyrinthOfCracks");
    weave.flags["warhammer-dbc"].runeUses = 8;
    weave.update = async d => { for (const [k, v] of Object.entries(d)) weave.flags["warhammer-dbc"][k.split(".").pop()] = v; };
    const system = { wounds: { value: 15, max: 15, critical: 0 } };
    const actor = { uuid: "Actor.l", name: "Псайкер", type: "character", isOwner: true, system, items: [weave], getFlag: () => undefined,
      update: async d => { if ("system.wounds.value" in d) system.wounds.value = d["system.wounds.value"]; } };
    expect(labyrinthButtonsHtml(actor, { ePR: 3 })).toContain("wh-labyrinth-btn");
    expect(labyrinthButtonsHtml({ ...actor, items: [] }, {})).toBe("");
    globalThis.fromUuid = async () => actor;
    const message = { id: "m1", isOwner: true, flags: {}, getFlag: () => undefined, setFlag: async () => {} };
    captured.dice = [2];
    await handleLabyrinthClick(message, { dataset: { actorUuid: "Actor.l", peril: "0", epr: "3" } });
    expect(system.wounds.value).toBe(10);
    expect(weave.flags["warhammer-dbc"].runeBurnedOut).toBe(true);
    expect(captured.chat.at(-1).content).toContain("Лабиринт Трещин");
  });
  it("Чёрный Язык: кнопка только при Фетише с Зарядами и снимком", () => {
    const f = c => ({ id: "bt", flags: { "warhammer-dbc": { fetish: { key: "blackTongue", charges: c, source: { patron: "khorne" } } } } });
    expect(blackTongueButtonsHtml({ uuid: "A", items: [f(2)] })).toContain("wh-black-tongue-btn");
    expect(blackTongueButtonsHtml({ uuid: "A", items: [f(0)] })).toBe("");
  });
});

const { scapegoatRedirect, linkScapegoatWeave } = await import("../../module/combat/runic-weaves.mjs");
const { scapegoatApplies } = await import("../../module/rules/runic-weave.mjs");

describe("Козёл Отпущения: урон психосил и варп-оружия уходит носителю второй вязи в 90 м", () => {
  const scene = { grid: { size: 100, distance: 1 } };
  const tok = m => ({ x: m * 100, y: 0, width: 1, height: 1, parent: scene });   // m — метры (сетка 100 px = 1 м)
  const goatWeave = partner => { const w = weaveWith("runicWeave.scapegoat"); if (partner) w.flags["warhammer-dbc"].scapegoatPartnerUuid = partner; return w; };
  // Связанный актор ИП: actor.token = null, токен — из getActiveTokens(false, true) (уже TokenDocument).
  const mk = (uuid, items, x) => { const a = { uuid, name: uuid, type: "character", system: {}, items, token: null, _t: tok(x) };
    a.getActiveTokens = () => [a._t]; return a; };
  it("правило: только психосила или варп-оружие, и не повторно", () => {
    expect(scapegoatApplies({ psychicPowerType: "attack" })).toBe(true);
    expect(scapegoatApplies({ warpSoak: true })).toBe(true);
    expect(scapegoatApplies({})).toBe(false);
    expect(scapegoatApplies({ warpSoak: true, scapegoatRedirected: true })).toBe(false);
  });
  it("второй носитель в 50 м — урон уходит ему; в 200 м или без вязи — остаётся", async () => {
    const second = mk("Actor.second", [goatWeave()], 50);
    globalThis.fromUuid = async () => second;
    const first = mk("Actor.first", [goatWeave("Actor.second")], 0);
    expect(await scapegoatRedirect(first, { psychicPowerType: "attack" })).toBe(second);
    second._t = tok(200);
    expect(await scapegoatRedirect(first, { psychicPowerType: "attack" })).toBeNull();
    second._t = tok(50); second.items = [];
    expect(await scapegoatRedirect(first, { psychicPowerType: "attack" })).toBeNull();
    expect(await scapegoatRedirect(first, {})).toBeNull();
  });
  it("кнопка вязи связывает с отмеченным носителем", async () => {
    const w = goatWeave();
    w.parent = { uuid: "Actor.first", name: "Первый" };
    w.setFlag = async (_s, k, v) => { w.flags["warhammer-dbc"][k] = v; };
    globalThis.game.user = { targets: new Set([{ actor: { uuid: "Actor.second", name: "Второй" } }]) };
    await linkScapegoatWeave(w);
    expect(w.flags["warhammer-dbc"].scapegoatPartnerUuid).toBe("Actor.second");
    globalThis.game.user = {};
  });
});

const { mirrorReady } = await import("../../module/rules/runic-weave.mjs");
const { offerMirror } = await import("../../module/combat/runic-weaves.mjs");

describe("Зеркало Р'Сулейра: раз в 9 дней Реакцией аннулировать подействовавшую силу", () => {
  it("откат 9 дней", () => {
    expect(mirrorReady(undefined, 0)).toBe(true);
    expect(mirrorReady(0, 8 * 86400)).toBe(false);
    expect(mirrorReady(0, 9 * 86400)).toBe(true);
  });
  it("аннулирует, ставит откат на вязи; второй раз в те же дни не предлагается", async () => {
    const w = weaveWith("runicWeave.mirrorOfRsuleira");
    w.update = async d => { for (const [k, v] of Object.entries(d)) w.flags["warhammer-dbc"][k.split(".").pop()] = v; };
    const t = { uuid: "Actor.m", name: "Носитель", type: "character", system: { reactions: { value: 1 } }, items: [w],
      getFlag: () => undefined };
    const prev = foundry.applications.api.DialogV2.wait;
    let asked = 0;
    foundry.applications.api.DialogV2.wait = async () => { asked++; return "annul"; };
    globalThis.game.time = { worldTime: 1000 };
    try {
      expect(await offerMirror(t, { label: "Молния" })).toBe(true);
      expect(w.flags["warhammer-dbc"].mirrorUsedAt).toBe(1000);
      expect(await offerMirror(t, { label: "Молния" })).toBe(false);
      expect(asked).toBe(1);
    } finally { foundry.applications.api.DialogV2.wait = prev; }
  });
});

const { cobaltCures, cobaltThreshold } = await import("../../module/rules/runic-weave.mjs");
const { cobaltFlameOnDamage } = await import("../../module/combat/runic-weaves.mjs");

describe("Кобальтовое Пламя: непоглощённый урон по заражённому — тест T и исцеление болезней", () => {
  const setup = ({ nurgle = false, flags = {} } = {}) => {
    const blade = { id: "cb", type: "weapon", system: { equipped: true } };
    const weave = { id: "cw", type: "runicWeave", system: { installedOnType: "carrier", installedOn: "cb" },
      flags: { "warhammer-dbc": { mechanics: [{ entries: [{ kind: "capability", capabilityKey: "runicWeave.cobaltFlame" }] }] } } };
    const own = [blade, weave]; own.get = id => own.find(i => i.id === id);
    for (const i of own) i.parent = { items: own };
    globalThis.fromUuid = async () => blade;
    const deleted = [];
    const system = { characteristics: { t: { total: 40 } }, wounds: { value: 20, max: 20, critical: 0 }, allegiance: nurgle ? "nurgle" : "" };
    const target = { uuid: "Actor.sick", name: "Больной", system, flags: { "warhammer-dbc": flags },
      items: [{ id: "d1", type: "disease", name: "Гниль" }, { id: "d2", type: "disease", name: "Чума" }, { id: "d3", type: "disease", name: "Кашель" }],
      getFlag: (_s, k) => target.flags["warhammer-dbc"][k], setFlag: async (_s, k, v) => { target.flags["warhammer-dbc"][k] = v; },
      deleteEmbeddedDocuments: async (_t, ids) => deleted.push(...ids),
      update: async d => { if ("system.wounds.value" in d) system.wounds.value = d["system.wounds.value"]; } };
    return { target, deleted };
  };
  it("правило: Порог T−2×урон, исцеляется ⌈Провалы/2⌉", () => {
    expect(cobaltThreshold(40, 5)).toBe(30);
    expect([1, 2, 3, 4, 5].map(cobaltCures)).toEqual([1, 1, 2, 2, 3]);
  });
  it("провал на 3 — исцелены 2 болезни; Нургл — 6 непоглощаемых", async () => {
    const { target, deleted } = setup({ nurgle: true });
    globalThis.game.time = { worldTime: 0 };
    captured.dice = [55];   // Порог 40−10=30, 55 → Провал 3
    await cobaltFlameOnDamage("Item.cb", target, 5);
    expect(deleted).toHaveLength(2);
    expect(target.system.wounds.value).toBe(14);
  });
  it("успех — иммунитет 7 дней, ничего не исцелено", async () => {
    const { target, deleted } = setup();
    captured.dice = [10];
    await cobaltFlameOnDamage("Item.cb", target, 5);
    expect(deleted).toEqual([]);
    expect(target.flags["warhammer-dbc"].cobaltImmuneUntil).toBe(7 * 86400);
  });
});

const { hazofetBinding } = await import("../../module/rules/runic-weave.mjs");
const { springHazofetTrap } = await import("../../module/combat/runic-weaves.mjs");

describe("Ловушка Хазофета: демон после успешной Одержимости тестирует W−30", () => {
  it("Связывание: +1 за каждый нечётный Провал после 1-го", () => {
    expect([1, 2, 3, 4, 5, 7].map(hazofetBinding)).toEqual([0, 0, 1, 1, 2, 3]);
  });
  it("Успех демона — Одержимость проиграна; вязь выгорает в любом случае", async () => {
    const ups = [];
    const weave = { name: "Ловушка", update: async d => ups.push(d), parent: { name: "Носитель", items: [] } };
    globalThis.game.user = { targets: new Set([{ actor: { name: "Демон", system: { characteristics: { wp: { total: 60, bonus: 6 } } } } }]) };
    captured.dice = [10];   // Порог 30
    await springHazofetTrap(weave);
    expect(captured.chat.at(-1).content).toContain("проигравшим");
    expect(ups).toEqual([{ "flags.warhammer-dbc.runeBurnedOut": true, "system.installedOn": "" }]);   // выгорела и разрушена — место свободно (task-45d3)
    globalThis.game.user = {};
  });
});
