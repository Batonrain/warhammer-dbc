// 3-dc87: общий диалог Пытки (apps/torture.mjs) и Талант «Мучитель» (rules/torture.mjs).
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { testSuccesses, torturerVictimPenalty, torturerThreshold } from "../../module/rules/torture.mjs";
import { resolveTorture, torturerHolders, isTortureImmune, performTortureWrite } from "../../module/apps/torture.mjs";
import { registerRuleSource, clearRuleSources, getRuleSources } from "../../module/rules/sources.mjs";

const DEFAULT_SOURCES = getRuleSources();

// Пытающий по умолчанию с Допросом «необучен» (−20): обычная Пытка — Допрос (W)
// (core-12-m п.1), и Предел W 40 −20 = 20 совпадает с прежним Int 40 −20.
function actor(id, { int = 40, wp = 40, medicae = 40, interrogate = "untrained" } = {}) {
  const flags = {};
  return {
    id, name: id, uuid: `Actor.${id}`, type: "character", items: [],
    system: {
      conditions: {},
      characteristics: { int: { total: int, bonus: Math.floor(int / 10) }, wp: { total: wp, bonus: Math.floor(wp / 10) } },
      skills: { interrogate: { rank: interrogate }, medicae: { total: medicae } }
    },
    getFlag: (ns, k) => flags[`${ns}.${k}`], setFlag: async (ns, k, v) => { flags[`${ns}.${k}`] = v; },
    update: async () => {}
  };
}

describe("rules/torture", () => {
  it("Успехи d100: провал → 0, иначе десятки запаса + 1", () => {
    expect(testSuccesses(60, 50)).toBe(0);
    expect(testSuccesses(50, 50)).toBe(1);
    expect(testSuccesses(21, 50)).toBe(3);
  });
  it("Мучитель: −3 за Успех", () => {
    expect(torturerVictimPenalty(0)).toBe(0);
    expect(torturerVictimPenalty(3)).toBe(-9);
  });
  it("Предел Medicae−10", () => {
    expect(torturerThreshold({ system: { skills: { medicae: { total: 45 } } } })).toBe(35);
    expect(torturerThreshold({ system: { characteristics: { int: { total: 40 } } } })).toBe(10);
  });
});

describe("resolveTorture", () => {
  beforeEach(() => { resetCaptured(); game.combat = undefined; });
  afterEach(() => { captured.dice = null; clearRuleSources(); for (const [k, f] of DEFAULT_SOURCES) registerRuleSource(k, f); });
  const grantTorturer = () => { clearRuleSources(); registerRuleSource("test", () => [{ id: "t.tor", when: {}, effects: [{ kind: "grantFlag", target: "medic.core.torturer" }] }]); };

  it("общий режим: пытающий Допрос(W) vs Воля; победа — карточка без выгод друкхари", async () => {
    const t = actor("t"), v = actor("v");
    captured.dice = [10, 90]; // пытающий 10 ≤ 20 (Int 40, нетренированный? knows → +0 −20 = 20), жертва 90 > 40
    const res = await resolveTorture(t, v, {});
    expect(res.winner).toBe("mine");
    expect(captured.chat.at(-1).content).toContain("Жертва сломлена");
    expect(captured.chat.at(-1).content).not.toContain("друкхари");
  });

  it("модификаторы сторон входят в Пределы", async () => {
    const t = actor("t"), v = actor("v");
    captured.dice = [50, 50];
    await resolveTorture(t, v, { torturerMod: 30, targetMod: -20 });
    const html = captured.chat.at(-1).content;
    expect(html).toContain("vs 50"); // 40−20+... : Допрос(Int)−20 (knows: 40+0−20=20... +30)
    expect(html).toContain("vs 20"); // Воля 40 −20
  });

  it("Ортопрокси: область interrogation даёт жертве +20 к встречному тесту Воли (и только ей)", async () => {
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "t.ortho", when: {},
      effects: [{ kind: "rollBonus", target: "interrogation", value: 20, auto: true }] }]);
    const t = actor("t"), v = actor("v");
    captured.dice = [90, 90, 4]; // провал пытающего на 3+ — ещё 1d10 жертве
    await resolveTorture(t, v, {});
    const html = captured.chat.at(-1).content;
    expect(html).toContain("vs 60"); // Воля 40 + 20 у жертвы
    expect(html).toContain("vs 20"); // пытающий: Допрос(Int)−20, без бонуса
  });

  it("обращение броска (Дьяболист) само не берётся и не вытесняет «лучший из 2»", async () => {
    clearRuleSources();
    registerRuleSource("test", () => [
      { id: "t.rev", label: "Обратить", when: {}, effects: [{ kind: "rollMode", target: "morale", mode: "reverse", rolls: 1 }] },
      { id: "t.best", label: "Лучший", when: {}, effects: [{ kind: "rollMode", target: "morale", mode: "keepBest", rolls: 2 }] }
    ]);
    const t = actor("t"), v = actor("v");
    captured.dice = [90, 10, 90, 30];
    await resolveTorture(t, v, {});
    const html = captured.chat.at(-1).content;
    expect(html).not.toContain("обращено");
    expect(html).toContain("Лучший: отброшено 90");
  });

  it("Мучитель: Успехи теста Medicae−10 снижают Порог жертвы на 3 за Успех", async () => {
    grantTorturer();
    const t = actor("t", { medicae: 50 }), v = actor("v", { wp: 60 });
    captured.dice = [11, 90, 90]; // Мучитель: Предел 40, бросок 11 → 3 Успеха; пытающий и жертва — провалы
    await resolveTorture(t, v, { holder: t });
    const html = captured.chat.at(-1).content;
    expect(html).toContain("3 Успех(ов)");
    expect(html).toContain("жертве -9 на встречный тест");
    expect(html).toContain("vs 51"); // Воля 60 − 9
  });

  it("Мучитель + неудача пытки: подсказка «без урона, остаётся пригодной»", async () => {
    grantTorturer();
    const t = actor("t"), v = actor("v");
    captured.dice = [90, 95, 5]; // Мучитель провалился; пытающий 95 — провал; жертва 5 — успех
    await resolveTorture(t, v, { holder: t });
    expect(captured.chat.at(-1).content).toContain("не получает урона и остаётся пригодной");
  });

  it("Искусная Пытка — тест I: флаг Предусмотрительности гаснет (review 24.10.2026)", async () => {
    const t = actor("t"), v = actor("v");
    await t.setFlag("warhammer-dbc", "foresightReady", true);
    t.unsetFlag = async (ns, k) => { await t.setFlag(ns, k, undefined); };
    captured.dice = [90, 5];
    await resolveTorture(t, v, { skillful: true });
    expect(t.getFlag("warhammer-dbc", "foresightReady")).toBeFalsy();
  });

  it("обычная Пытка — тест W: Предусмотрительность (тест I) не тратится", async () => {
    const t = actor("t"), v = actor("v");
    await t.setFlag("warhammer-dbc", "foresightReady", true);
    t.unsetFlag = async (ns, k) => { await t.setFlag(ns, k, undefined); };
    captured.dice = [15, 90];
    await resolveTorture(t, v, {});
    expect(t.getFlag("warhammer-dbc", "foresightReady")).toBe(true);
  });

  // Книга, Interrogate (W): «на 3+ Провала они наносят цели 1d10 непоглощаемого
  // R урона и делают ее непригодной для пыток на сутки».
  it("провал пытающего на 3+ Провала — 1d10 урона жертве и «непригодна сутки»", async () => {
    const t = actor("t"), v = actor("v");
    v.isOwner = true;
    v.system.wounds = { value: 12, max: 12, critical: 0 };
    v.update = async data => { for (const [p, x] of Object.entries(data)) if (p === "system.wounds.value") v.system.wounds.value = x; };
    game.time = { worldTime: 1000 };
    captured.dice = [90, 5, 7];
    await resolveTorture(t, v, {});
    expect(captured.chat.at(-1).content).toContain("непригодна для пыток сутки");
    expect(v.getFlag("warhammer-dbc", "tortureUnfitUntil")).toBe(1000 + 86400);
  });

  it("победа — кнопки «1d5 урона в W» по числу Успехов, урон в W держится сутки", async () => {
    const t = actor("t"), v = actor("v");
    captured.dice = [5, 90]; // 2 Успеха против провала
    const res = await resolveTorture(t, v, {});
    const html = captured.chat.at(-1).content;
    expect(res.winner).toBe("mine");
    expect((html.match(/wh-char-dmg-btn/g) || []).length).toBe(Math.max(1, res.margin));
    expect(html).toContain('data-until-hours="24"');
  });

  it("без Таланта holder игнорируется (мутация: проверка Таланта обязательна)", async () => {
    const t = actor("t"), v = actor("v");
    captured.dice = [90, 5, 3];
    await resolveTorture(t, v, { holder: t });
    expect(captured.chat.at(-1).content).not.toContain("Мучитель");
  });
});

describe("кандидаты в Мучители и иммунитет", () => {
  afterEach(() => { clearRuleSources(); for (const [k, f] of DEFAULT_SOURCES) registerRuleSource(k, f); });
  it("сам пытающий и ассистенты на сцене, но не жертва", () => {
    clearRuleSources(); registerRuleSource("test", () => [{ id: "t.tor", when: {}, effects: [{ kind: "grantFlag", target: "medic.core.torturer" }] }]);
    const t = actor("t"), a = actor("a"), v = actor("v");
    game.combat = { combatants: [{ actor: t }, { actor: a }, { actor: v }] };
    expect(torturerHolders(t, v).map(h => h.id)).toEqual(["t", "a"]);
    game.combat = undefined;
  });
  it("иммунитет к пыткам: Не Чувствует Боли / Метка Слаанеш", () => {
    clearRuleSources();
    expect(isTortureImmune(actor("v"))).toBe(false);
    registerRuleSource("test", () => [{ id: "t.imm", when: {}, effects: [{ kind: "grantFlag", target: "defence.tortureImmune" }] }]);
    expect(isTortureImmune(actor("v"))).toBe(true);
  });
});

describe("resolveTorture: Ярость жертвы (пытка — тест Морали, автоуспех)", () => {
  beforeEach(() => { resetCaptured(); game.combat = undefined; });
  afterEach(() => { captured.dice = null; });

  it("жертва в Ярости при проваленном броске получает успех: равная степень — выстояла по Порогу", async () => {
    const t = actor("t"), v = actor("v");
    v.system.inRage = true;
    captured.dice = [15, 90];
    const res = await resolveTorture(t, v, {});
    expect(res.winner).toBe("theirs");
    const html = captured.chat.at(-1).content;
    expect(html).toContain("Жертва выстояла");
    expect(html).toContain("Ярость: автоуспех");
  });

  it("тот же бросок без Ярости — жертва проиграла", async () => {
    const t = actor("t"), v = actor("v");
    captured.dice = [15, 90];
    const res = await resolveTorture(t, v, {});
    expect(res.winner).toBe("mine");
    expect(captured.chat.at(-1).content).not.toContain("автоуспех");
  });

  it("автоуспех не отменяет победу пытающего с большей степенью", async () => {
    const t = actor("t"), v = actor("v");
    v.system.inRage = true;
    captured.dice = [5, 90];
    const res = await resolveTorture(t, v, {});
    expect(res.winner).toBe("mine");
  });

  it("жертва с удачным броском в Ярости: подпись автоуспеха не добавляется", async () => {
    const t = actor("t"), v = actor("v");
    v.system.inRage = true;
    captured.dice = [90, 5, 3];
    await resolveTorture(t, v, {});
    expect(captured.chat.at(-1).content).not.toContain("автоуспех");
  });
});

// Sahara 581-7bb9: Вуаль Лжи — кнопка прокси-личности на карточке пытки с Успехами пытающего.
describe("Пытка: Вуаль Лжи", () => {
  afterEach(() => { captured.dice = null; });
  it("у жертвы с Вуалью Лжи — кнопка с Успехами пытающего", async () => {
    resetCaptured();
    const victim = actor("V");
    victim.items = [{ name: "Veil of Lies / Вуаль Лжи", type: "trait" }];
    captured.dice = [5, 90]; // пытающий: Предел 20, бросок 5 → 2 Успеха
    await resolveTorture(actor("T"), victim);
    const html = captured.chat.at(-1).content;
    expect(html).toContain("wh-veil-proxy-btn");
    expect(html).toContain('data-successes="2"');
  });
  it("без Черты кнопки нет", async () => {
    resetCaptured();
    captured.dice = [5, 90];
    await resolveTorture(actor("T"), actor("V"));
    expect(captured.chat.at(-1).content).not.toContain("wh-veil-proxy-btn");
  });
});

// core-12-m п.1: Индоктринация — встречный Допрос (W) против W раз в W.b дней,
// 1d5 урона в W за Успех, урон под замком до прекращения.
import { resolveIndoctrination, indoctrinationBlock, stopIndoctrination } from "../../module/apps/torture.mjs";
describe("Индоктринация", () => {
  beforeEach(() => { resetCaptured(); game.time = { worldTime: 10 * 86400 }; });
  afterEach(() => { captured.dice = null; });

  it("успех — кнопки урона в W с замком; следующий тест через W.b дней", async () => {
    const t = actor("t"), v = actor("v");
    v.isOwner = true;
    captured.dice = [5, 90];
    const res = await resolveIndoctrination(t, v);
    expect(res.winner).toBe("mine");
    const html = captured.chat.at(-1).content;
    expect(html).toContain('data-lock="indoctrination"');
    expect(indoctrinationBlock(v)).toMatch(/через 4 дн/);
  });

  it("сутки после пытки — нельзя", () => {
    const v = actor("v");
    v.setFlag("warhammer-dbc", "tortureLastAt", 10 * 86400 - 3600);
    expect(indoctrinationBlock(v)).toMatch(/пытали/);
  });

  it("прекращение снимает замок с урона в W", async () => {
    const v = actor("v");
    v.system.charLossPortions = [{ key: "wp", amount: 4, hours: 1, until: 0, at: 0, lock: "indoctrination" }];
    let patch = null;
    v.update = async d => { patch = d; };
    await stopIndoctrination(v);
    expect(patch["system.charLossPortions"][0].lock).toBeUndefined();
  });

  // Ревью core-12: пленник — NPC ГМа. Метки раньше молча не писались, когда
  // игрок не владел жертвой: перерыв W.b дней, «сутки после пытки» и кнопка
  // «Прекратить» не работали.
  describe("чужая жертва — метки пишет ГМ по сокету", () => {
    let prev;
    const emitted = [];
    beforeEach(() => {
      emitted.length = 0;
      prev = { socket: globalThis.game.socket, users: globalThis.game.users, user: globalThis.game.user };
      globalThis.game.socket = { emit: (_c, p) => emitted.push(p) };
      globalThis.game.users = { activeGM: { id: "gm" } };
      globalThis.game.user = { id: "u1", isGM: false };
    });
    afterEach(() => { Object.assign(globalThis.game, prev); });

    it("Индоктринация и «Прекратить» уходят ГМу с пленителем-инициатором", async () => {
      const me = actor("me", { wp: 60, interrogate: "trained" });
      const v = { ...actor("v"), isOwner: false };
      captured.dice = [10, 90];
      await resolveIndoctrination(me, v);
      expect(emitted.at(-1)).toMatchObject({ initiatorUuid: "Actor.me", targetUuid: "Actor.v", op: { kind: "torture", mark: "indoctrination" } });
      await stopIndoctrination(v, me);
      expect(emitted.at(-1).op).toEqual({ kind: "torture", mark: "stop" });
    });

    it("ГМ: сам ставит срок W.b дней и пленителя; клиент значений не задаёт", async () => {
      const v = actor("v", { wp: 40 });
      globalThis.game.time = { worldTime: 1000 };
      await performTortureWrite(v, { kind: "torture", mark: "indoctrination" }, { uuid: "Actor.me" });
      expect(v.getFlag("warhammer-dbc", "indoctrination")).toEqual({ at: 1000 + 4 * 86400, by: "Actor.me" });
      await performTortureWrite(v, { kind: "torture", mark: "last" });
      expect(v.getFlag("warhammer-dbc", "tortureLastAt")).toBe(1000);
    });
  });
});
