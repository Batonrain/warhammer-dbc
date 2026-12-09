// test/combat/dread-wail-fear.test.mjs
//
// Грозный Вопль (Dread Wail), ветка «Страх 2» (core-13 п.1): «считать
// персонажа имеющим рейтинг Страха 2 до конца боя» — страшный Шумовой, а не
// жертва. Жертве — метка «Устрашён» {casterUuid, combatId} и кнопка «Тест
// Страха (2)»; system.fearRating жертвы НЕ меняется (раньше менялся — баг).
// Метка снимается вместе с боем (deleteCombat → clearDreadWailFear).

import "../support/foundry-stub.mjs";
import { describe, it, expect, afterEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { applyDreadWailWave } from "../../module/combat/dread-wail.mjs";
import { checkTargetWrite, performTargetWrite } from "../../module/combat/gm-relay.mjs";
import {
  grantDreadWailFear, clearDreadWailFear, DREAD_WAIL_FEAR_FLAG,
  grantTimedEffect, sweepTimedEffects, timedEffectsOf, TIMED_EFFECT_FLAG, WAR_CRY_EFFECT_KEY, WAR_CRY_PRIORITY
} from "../../module/combat/timed-effects.mjs";

const NS = "warhammer-dbc";

/** Актор с настоящей семантикой effects: create/delete/flags по документам. */
function actorWithEffects({ name = "Жертва", uuid = "Actor.v1", traits = [], wp = 40 } = {}) {
  const flags = {};
  const effects = [];
  let seq = 0;
  const a = {
    name, uuid, items: traits.map(n => ({ type: "trait", name: n })),
    system: { characteristics: { wp: { total: wp } }, fatigue: { value: 0 }, conditions: {}, corruptionBonus: 4,
      fate: { value: 2, max: 5 } },
    effects,
    getFlag: (s, k) => flags[`${s}.${k}`],
    setFlag: async (s, k, v) => { flags[`${s}.${k}`] = v; },
    unsetFlag: async (s, k) => { delete flags[`${s}.${k}`]; },
    update: async patch => { if (patch["system.fate.value"] !== undefined) a.system.fate.value = patch["system.fate.value"]; },
    createEmbeddedDocuments: async (_t, list) => list.map(d => {
      const e = { ...structuredClone(d), id: `e${++seq}`,
        getFlag: (s, k) => e.flags?.[s]?.[k], parent: a };
      effects.push(e);
      return e;
    }),
    deleteEmbeddedDocuments: async (_t, ids) => {
      for (const id of ids) { const i = effects.findIndex(e => e.id === id); if (i >= 0) effects.splice(i, 1); }
    }
  };
  return a;
}
const fearEffects = a => a.effects.filter(e => e.flags?.[NS]?.[DREAD_WAIL_FEAR_FLAG]);

const fearCombatId = a => fearEffects(a)[0]?.flags?.[NS]?.[DREAD_WAIL_FEAR_FLAG]?.combatId;
const startedCombat = (id, actors = [], round = 1) => ({
  id, started: true, round, combatants: actors.map(actor => ({ actor }))
});

afterEach(() => {
  resetCaptured();
  globalThis.game.combat = undefined;
  globalThis.game.combats = undefined;
});

const mark = a => a.getFlag(NS, "dreadWailFeared");

describe("ГМ-релей: белый список", () => {
  const caster = actorWithEffects({ traits: ["Dread Wail / Грозный Вопль"] });
  it("op dreadWailFear принимается только от носителя Грозного Вопля, без лишних полей", () => {
    expect(checkTargetWrite({ kind: "dreadWailFear" }, { initiatorOwned: true, initiator: caster }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "dreadWailFear" }, { initiatorOwned: true, initiator: actorWithEffects() }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "dreadWailFear" }, { initiatorOwned: false, initiator: caster }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "dreadWailFear", value: 20 }, { initiatorOwned: true, initiator: caster }).ok).toBe(false);
  });
  it("performTargetWrite: метка на жертве, кнопка Теста Страха (2), Страх жертвы не меняется", async () => {
    resetCaptured();
    const victim = actorWithEffects({ uuid: "Actor.victim" });
    globalThis.game.combats = [startedCombat("c1", [victim])];
    await performTargetWrite(victim, { kind: "dreadWailFear" }, { ...caster, uuid: "Actor.noise", name: "Шумовой" });
    expect(fearEffects(victim)).toHaveLength(0);
    expect(mark(victim)).toEqual({ casterUuid: "Actor.noise", combatId: "c1" });
    const html = captured.chat.at(-1).content;
    expect(html).toContain("wh-pm-fear-btn");
    expect(html).toContain('data-fear-rating="2"');
    expect(html).toContain('data-target-uuid="Actor.victim"');
  });
  it("цель вне боя привязывается к бою заклинателя", async () => {
    const wailer = actorWithEffects({ uuid: "Actor.wailer", traits: ["Dread Wail / Грозный Вопль"] });
    const bystander = actorWithEffects({ uuid: "Actor.bystander" });
    globalThis.game.combats = [startedCombat("c9", [wailer])];
    await performTargetWrite(bystander, { kind: "dreadWailFear" }, wailer);
    expect(mark(bystander).combatId).toBe("c9");
  });
});

describe("grantDreadWailFear / clearDreadWailFear", () => {
  it("старый эффект «рейтинг Страха 2» при новом попадании удаляется", async () => {
    const victim = actorWithEffects();
    await victim.createEmbeddedDocuments("ActiveEffect", [{ name: "Грозный Вопль — рейтинг Страха 2",
      flags: { [NS]: { [DREAD_WAIL_FEAR_FLAG]: { combatId: "" } } } }]);
    await grantDreadWailFear(victim);
    expect(fearEffects(victim)).toHaveLength(0);
    expect(mark(victim)).toBeTruthy();
  });

  it("срок привязан к бою ЦЕЛИ, а не к бою, открытому в трекере у ГМа", async () => {
    const victim = actorWithEffects({ uuid: "Actor.victim" });
    globalThis.game.combat = startedCombat("gm-view", [], 4);
    globalThis.game.combats = [globalThis.game.combat, startedCombat("real", [victim])];
    await grantDreadWailFear(victim);
    expect(mark(victim).combatId).toBe("real");
    await clearDreadWailFear({ id: "real", combatants: [{ actor: victim }], scene: { tokens: [] } });
    expect(mark(victim)).toBeUndefined();
  });

  it("конец боя снимает метку у участников и у токенов сцены; чужие эффекты не трогаются", async () => {
    const inCombat = actorWithEffects({ uuid: "Actor.a" });
    const onScene = actorWithEffects({ uuid: "Actor.b" });
    globalThis.game.combats = [startedCombat("c1", [inCombat, onScene], 2)];
    await grantDreadWailFear(inCombat);
    await grantDreadWailFear(onScene);
    await inCombat.createEmbeddedDocuments("ActiveEffect", [{ name: "Боевой клич", flags: { [NS]: { timedEffect: { key: "warCry" } } } }]);
    await clearDreadWailFear({ id: "c1", combatants: [{ actor: inCombat }], scene: { tokens: [{ actor: onScene }] } });
    expect(mark(inCombat)).toBeUndefined();
    expect(mark(onScene)).toBeUndefined();
    expect(inCombat.effects).toHaveLength(1);   // Боевой клич остался
  });

  it("старая метка true и старый эффект уходят с концом боя", async () => {
    const victim = actorWithEffects();
    await victim.setFlag(NS, "dreadWailFeared", true);
    await victim.createEmbeddedDocuments("ActiveEffect", [{ name: "old", flags: { [NS]: { [DREAD_WAIL_FEAR_FLAG]: { combatId: "c1" } } } }]);
    await clearDreadWailFear({ id: "c1", combatants: [{ actor: victim }], scene: { tokens: [] } });
    expect(mark(victim)).toBeUndefined();
    expect(fearEffects(victim)).toHaveLength(0);
  });

  it("метка другого боя конец этого боя не снимает", async () => {
    const victim = actorWithEffects();
    globalThis.game.combats = [startedCombat("other", [victim])];
    await grantDreadWailFear(victim);
    await clearDreadWailFear({ id: "c1", combatants: [{ actor: victim }], scene: { tokens: [] } });
    expect(mark(victim).combatId).toBe("other");
  });
});

describe("Боевой Клич: срок привязан к бою носителя, а не к бою из трекера ГМа", () => {
  const warCry = { key: WAR_CRY_EFFECT_KEY, name: "Боевой клич", changes: [{ key: "system.fearRating", type: "add", value: 1, priority: WAR_CRY_PRIORITY }] };
  const cryFlag = a => timedEffectsOf(a, WAR_CRY_EFFECT_KEY)[0]?.flags?.[NS]?.[TIMED_EFFECT_FLAG];

  it("в трекере у ГМа открыт чужой бой, носитель в другом — эффект несёт id и Раунд боя носителя", async () => {
    const shouter = actorWithEffects({ uuid: "Actor.shouter" });
    globalThis.game.combat = startedCombat("gm-view", [], 4);
    globalThis.game.combats = [globalThis.game.combat, startedCombat("real", [shouter], 2)];
    await grantTimedEffect(shouter, warCry);
    expect(cryFlag(shouter)).toEqual({ key: WAR_CRY_EFFECT_KEY, combatId: "real", round: 2 });
  });

  it("эффект, выданный в своём бою, не сметается подметанием в начале Хода носителя в том же Раунде", async () => {
    const shouter = actorWithEffects({ uuid: "Actor.shouter" });
    globalThis.game.combat = startedCombat("gm-view", [], 4);
    const real = startedCombat("real", [shouter], 2);
    globalThis.game.combats = [globalThis.game.combat, real];
    await grantTimedEffect(shouter, warCry);
    expect(await sweepTimedEffects(shouter, real)).toBe(0);
    expect(timedEffectsOf(shouter, WAR_CRY_EFFECT_KEY)).toHaveLength(1);
    expect(await sweepTimedEffects(shouter, { ...real, round: 3 })).toBe(1);
  });

  it("носитель не в бою, а в трекере ГМа бой идёт — к чужому бою эффект не привязывается", async () => {
    const shouter = actorWithEffects({ uuid: "Actor.shouter" });
    globalThis.game.combat = startedCombat("gm-view", [], 4);
    globalThis.game.combats = [globalThis.game.combat];
    await grantTimedEffect(shouter, warCry);
    expect(cryFlag(shouter)).toEqual({ key: WAR_CRY_EFFECT_KEY, combatId: "", round: 0 });
  });

  it("несвязанный токен: бой найден по uuid токена, а не по мировому актору", async () => {
    const world = actorWithEffects({ uuid: "Actor.world" });
    const tokenActor = actorWithEffects({ uuid: "Scene.s.Token.t.Actor.world" });
    tokenActor.isToken = true;
    tokenActor.id = "world";
    tokenActor.token = { baseActor: world };
    globalThis.game.combats = [startedCombat("real", [tokenActor], 5)];
    await grantTimedEffect(world, warCry);
    expect(cryFlag(world)).toEqual({ key: WAR_CRY_EFFECT_KEY, combatId: "real", round: 5 });
  });
});

describe("звуковая волна: ветка «Страх 2»", () => {
  it("провалившая тест цель: метка «Устрашён», тест Страха (2) кнопкой, свой Страх не меняется", async () => {
    const caster = actorWithEffects({ name: "Шумовой", uuid: "Actor.caster", traits: ["Dread Wail / Грозный Вопль"] });
    const victim = actorWithEffects({ uuid: "Actor.victim", wp: 20 });
    globalThis.game.combats = [startedCombat("c1", [caster, victim])];
    const casterToken = { id: "c", x: 0, y: 0, width: 1, height: 1, hidden: false, actor: caster };
    const tokens = [casterToken, { id: "t", x: 100, y: 0, width: 1, height: 1, hidden: false, actor: victim }];
    casterToken.parent = { grid: { size: 100, distance: 2 }, tokens: { contents: tokens } };
    captured.nextRoll = 99;
    await applyDreadWailWave(caster, casterToken, "fear");
    expect(fearEffects(victim)).toHaveLength(0);
    expect(victim.getFlag(NS, "dreadWailFeared")).toMatchObject({ casterUuid: "Actor.caster" });
    expect(captured.chat.some(m => m.content.includes("wh-pm-fear-btn"))).toBe(true);
    expect(captured.chat.at(-1).content).toContain("Страхом 2");
    expect(captured.chat.at(-1).content).not.toContain("записать некому");
  });
});

describe("Выступление: эффект через grantTimedEffect (PR #568)", () => {
  it("эффект AP несёт метку timedEffect боя носителя и срок «до начала следующего Хода»", async () => {
    const { usePerformance } = await import("../../module/combat/fate-abilities.mjs");
    const fs = await import("node:fs");
    const dir = "packs-src/traits";
    const find = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? find(`${d}/${e.name}`)
      : e.name.startsWith("Performance_") ? [`${d}/${e.name}`] : []);
    const trait = JSON.parse(fs.readFileSync(find(dir)[0], "utf8"));
    const gladiator = actorWithEffects({ uuid: "Actor.glad" });
    gladiator.items.push({ ...trait, id: "tr1" });
    gladiator.system.characteristics.ag = { total: 40, bonus: 4 };
    globalThis.game.combats = [startedCombat("real", [gladiator], 3)];
    await usePerformance(gladiator);
    const [e] = timedEffectsOf(gladiator, "performance");
    expect(e?.flags?.[NS]?.[TIMED_EFFECT_FLAG]).toEqual({ key: "performance", combatId: "real", round: 3 });
    expect(e.duration).toEqual({ value: 1, units: "rounds", expiry: "turnStart" });
    expect(e.system.changes).toHaveLength(6);
  });
});
