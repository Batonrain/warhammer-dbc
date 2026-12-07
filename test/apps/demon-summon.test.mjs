// test/apps/demon-summon.test.mjs
//
// module/apps/demon-summon.mjs — токен призванного демона на успехе ритуала
// (module/apps/ritual-cast.mjs, type:"summon"). Бестиарий скрыт от игрока
// (system.json, ownership.PLAYER:"NONE"), поэтому поиск по имени и создание
// Актора/Токена — привилегированное действие: ГМ напрямую, иначе сокет-релей
// (тот же приём, что у veilShift/startCharacter, warhammer-dbc.mjs).

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, afterEach, describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { packDocuments, PACK_SCAN_TIMEOUT } from "../support/pack-docs.mjs";
import { WOUND_FREE_FLAG } from "../../module/rules/wound-in-reality.mjs";
import { spawnDemonOnScene, defaultSpawnDemonFn, ruName } from "../../module/apps/demon-summon.mjs";

function bestiaryPack(entries) {
  return {
    getIndex: async () => entries,
    getDocument: async id => {
      const e = entries.find(x => x._id === id);
      return e ? { ...e, toObject: () => ({ ...e }) } : null;
    }
  };
}

function stubScene({ createdTokens = [], veil } = {}) {
  return {
    id: "scene-1",
    // Завеса сцены — легаси-флаг (constants/scene-nexus.mjs::resolveVeilContainer), когда сцена не в группе.
    getFlag: (s, k) => (s === "warhammer-dbc" && k === "veil" ? veil : undefined),
    dimensions: { width: 2000, height: 2000 },
    grid: { size: 100 },
    createEmbeddedDocuments: async (type, docs) => { createdTokens.push(...docs); return docs; }
  };
}

let createdActors;

beforeEach(() => {
  resetCaptured();
  globalThis.game.user = {};
  globalThis.game.users = { activeGM: null };
  globalThis.game.packs = new Map();
  globalThis.canvas = { scene: null, tokens: { placeables: [] } };
  globalThis.game.scenes = { current: null };
  createdActors = [];
  globalThis.Actor.create = async data => {
    const flags = {};
    const actor = {
      ...data, name: data.name, uuid: `Actor.${data.name}`,
      getTokenDocument: async ({ x, y }) => ({ toObject: () => ({ name: data.name, x, y }) }),
      // wdbc-1rno, Рыцарь Бога: startDestabilizeCountdown читает/пишет флаги
      // на только что созданном Акторе — нужны и остальным существующим
      // тестам этого файла не мешают (методы просто не вызываются без опции).
      getFlag: (scope, key) => flags[`${scope}.${key}`],
      setFlag: async (scope, key, value) => { flags[`${scope}.${key}`] = value; },
      unsetFlag: async (scope, key) => { delete flags[`${scope}.${key}`]; },
      _flags: flags
    };
    createdActors.push(actor);
    return actor;
  };
  globalThis.fromUuid = async () => null;
});

// Ритуал с готовым демоном (Инфернальный Оруженосец, Рыцарь Бога, Духи Стада…)
// ищет его в Бестиарии по имени. Опечатка или переименование в Бестиарии —
// и призыв за столом молча говорит «не найден». Проверяются все такие Ритуалы
// пака разом, тем же сравнением, что findBestiaryActor.
describe("демон каждого Ритуала с готовым демоном есть в Бестиарии", () => {
  it("system.demonName находится в packs-src/bestiary целиком или русской половиной", () => {
    const rituals = packDocuments("rituals", "ritual").map(r => r.doc).filter(d => d.system?.demonName);
    expect(rituals.length).toBeGreaterThanOrEqual(16);
    const names = packDocuments("bestiary", "daemon").map(b => b.doc.name.toLowerCase())
      .flatMap(n => [n, ruName(n)]);
    const missing = rituals.filter(r => !names.includes(r.system.demonName.trim().toLowerCase()))
      .map(r => `${r.name}: «${r.system.demonName}»`);
    expect(missing, "демона с таким именем нет в Бестиарии — призыв его не найдёт").toEqual([]);
  }, PACK_SCAN_TIMEOUT);
});

describe("поиск и создание демона на сцене (spawnDemonOnScene)", () => {
  it("демон найден в Бестиарии по русской части имени — Актор и токен создаются", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary",
      bestiaryPack([{ _id: "d1", name: "Bloodthirster / Кровожад" }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });

    const res = await spawnDemonOnScene("Кровожад");

    expect(res).toEqual({ ok: true, actorName: "Bloodthirster / Кровожад", actorUuid: "Actor.Bloodthirster / Кровожад", count: 1 });
    expect(created.length).toBe(1);
  });

  it("совпадение без учёта регистра", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary",
      bestiaryPack([{ _id: "d1", name: "Bloodthirster / Кровожад" }]));
    globalThis.canvas.scene = stubScene();

    const res = await spawnDemonOnScene("кровожад");
    expect(res.ok).toBe(true);
  });

  it("демон не найден — ok:false с причиной, ничего не создаётся", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Bloodthirster / Кровожад" }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });

    const res = await spawnDemonOnScene("Нет такого демона");

    expect(res.ok).toBe(false);
    expect(res.reason).toContain("не найден");
    expect(created.length).toBe(0);
  });

  it("нет активной сцены — ok:false, Актор не создаётся", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Bloodthirster / Кровожад" }]));
    globalThis.canvas.scene = null;
    globalThis.game.scenes.current = null;

    const res = await spawnDemonOnScene("Кровожад");
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("сцен");
  });

  it("токен ставится рядом с токеном ритуалиста, если тот выбран на холсте", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровожад" }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });
    globalThis.canvas.tokens.placeables = [
      { actor: { uuid: "Actor.rit-1" }, document: { x: 500, y: 600 } }
    ];
    globalThis.fromUuid = async uuid => (uuid === "Actor.rit-1" ? { uuid: "Actor.rit-1" } : null);

    await spawnDemonOnScene("Кровожад", "Actor.rit-1");

    expect(created[0]).toMatchObject({ x: 600, y: 700 }); // +grid (100) от ритуалиста
  });

  // wdbc-1rno: Инфернальный Оруженосец/Рыцарь Бога — «контролировать как
  // Миньона без траты слотов Миньонов».
  describe("asMinion — призванный демон привязывается Миньоном без слота", () => {
    it("ritualistUuid проставляется в system.masterUuid созданного Актора", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      const res = await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true });

      expect(res.ok).toBe(true);
      expect(createdActors[0].system?.masterUuid).toBe("Actor.champion-1");
    });

    it("без asMinion (по умолчанию) masterUuid не проставляется", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Кровопускатель", "Actor.champion-1");

      expect(createdActors[0].system?.masterUuid).toBeUndefined();
    });

    it("asMinion без ritualistUuid — не ставит masterUuid (некому)", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      const res = await spawnDemonOnScene("Кровопускатель", "", { asMinion: true });

      expect(res.ok).toBe(true);
      expect(createdActors[0].system?.masterUuid).toBeUndefined();
    });

    // wdbc-1rno, шаг E: тот же флаг, что у демон-оружия (module/apps/
    // armiger-weapon.mjs) — module/rules/dominator.mjs::isOwnArmiger по нему
    // отличает СВОЕГО Оруженосца от любого другого купленного Миньона.
    it("asMinion+ritualistUuid — актор получает флаг armigerBound", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true });

      expect(createdActors[0].flags?.["warhammer-dbc"]?.armigerBound).toBe(true);
    });

    it("без asMinion — флаг armigerBound не проставляется", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Кровопускатель", "Actor.champion-1");

      expect(createdActors[0].flags?.["warhammer-dbc"]?.armigerBound).toBeUndefined();
    });

    // wdbc-1rno, шаг F: «...считает Завесу на Cor.b персонажа тоньше» —
    // выдаётся Чертой (packs-src/traits/Thinner_Veil...), а не готовым
    // эффектом, ровно как остальные выдачи Конструктора.
    it("asMinion — актор получает Черту «Тоньше Завесы» из пака traits", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.game.packs.set("warhammer-dbc.traits", {
        getDocument: async id => (id === "ArmigerVeilThin1"
          ? { toObject: () => ({ _id: "ArmigerVeilThin1", type: "trait", name: "Thinner Veil" }) } : null)
      });
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true, veilThinner: true });

      expect(createdActors[0].items).toEqual([{ type: "trait", name: "Thinner Veil" }]);
    });

    // wdbc-1rno: Черта «Тоньше Завесы» — ТОЛЬКО Инфернальный Оруженосец
    // (veilThinner:true передан явно), не любой asMinion (Рыцарь Бога тем же
    // путём НЕ должен её получать).
    it("asMinion:true БЕЗ veilThinner — Черта НЕ выдаётся, хотя пак traits доступен", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Джаггернаут" }]));
      globalThis.game.packs.set("warhammer-dbc.traits", {
        getDocument: async id => (id === "ArmigerVeilThin1"
          ? { toObject: () => ({ _id: "ArmigerVeilThin1", type: "trait", name: "Thinner Veil" }) } : null)
      });
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Джаггернаут", "Actor.champion-1", { asMinion: true });

      expect(createdActors[0].items ?? []).toEqual([]);
      expect(createdActors[0].flags?.["warhammer-dbc"]?.armigerBound).toBe(true); // это остаётся общим
    });

    it("нет пака traits или Черта не найдена — призыв не падает, просто без Черты", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
      globalThis.canvas.scene = stubScene();

      const res = await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true, veilThinner: true });

      expect(res.ok).toBe(true);
      expect(createdActors[0].items ?? []).toEqual([]);
    });

    it("Бестиарный демон с УЖЕ имеющимися предметами не теряет их — Черта дописывается", async () => {
      globalThis.game.packs.set("warhammer-dbc.bestiary",
        bestiaryPack([{ _id: "d1", name: "Кровопускатель", items: [{ type: "weapon", name: "Адский Клинок" }] }]));
      globalThis.game.packs.set("warhammer-dbc.traits", {
        getDocument: async id => (id === "ArmigerVeilThin1"
          ? { toObject: () => ({ _id: "ArmigerVeilThin1", type: "trait", name: "Thinner Veil" }) } : null)
      });
      globalThis.canvas.scene = stubScene();

      await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true, veilThinner: true });

      expect(createdActors[0].items).toEqual([
        { type: "weapon", name: "Адский Клинок" }, { type: "trait", name: "Thinner Veil" }
      ]);
    });
  });
});

// wdbc-1rno, Рыцарь Бога: демон, призванный в Истинную Форму, получает
// реальный тикающий срок дестабилизации (module/rules/demon-destabilize.mjs,
// module/combat/demon-destabilize.mjs) — Оруженосец тем же путём (asMinion
// без startDestabilize) его НЕ получает вовсе (см. соседний describe выше).
describe("startDestabilize — Рыцарь Бога запускает срок дестабилизации", () => {
  it("startDestabilize:true — актор получает флаг destabilize с дедлайном", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Джаггернаут",
      system: { characteristics: { wp: { bonus: 4 }, inf: { bonus: 2 } } }
    }]));
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 5; // 1d10 = 5 → 5 + 2×4 − 2 = 11 Раундов (Завеса 0 → 5с/ед., core стр. 32)

    await spawnDemonOnScene("Джаггернаут", "Actor.champion-1", { asMinion: true, startDestabilize: true });

    expect(createdActors[0]._flags["warhammer-dbc.destabilize"])
      .toEqual({ deadlineAt: 1000 + 11 * 5, combatId: null, deadlineRound: null });
  });

  it("Вселение в труп (\"vessel\") — срок в Днях, не в Раундах (стр. 394, справка core-9)", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Джаггернаут",
      system: { characteristics: { wp: { bonus: 4 }, inf: { bonus: 2 } } }
    }]));
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 3; // 1d5 = 3 → 3 + 2×4 − 2 = 9 Дней (Завеса 0 → ступень «Дни»)
    await spawnDemonOnScene("Джаггернаут", "Actor.champion-1", { startDestabilize: "vessel" });
    expect(createdActors[0]._flags["warhammer-dbc.destabilize"])
      .toEqual({ deadlineAt: 1000 + 9 * 86400, combatId: null, deadlineRound: null });
  });

  it("Клеть Нерождённых (\"cage\") — ровно 1d5+3 Ходов, без W.b/Inf.b и Завесы (core стр. 251)", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Джаггернаут",
      system: { characteristics: { wp: { bonus: 4 }, inf: { bonus: 2 } } }
    }]));
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 6; // 1d5+3 = 6 Ходов, 5 с каждый
    await spawnDemonOnScene("Джаггернаут", "Actor.champion-1", { startDestabilize: "cage", hostile: true });
    expect(createdActors[0]._flags["warhammer-dbc.destabilize"])
      .toEqual({ deadlineAt: 1000 + 6 * 5, combatId: null, deadlineRound: null });
  });

  it("без startDestabilize (по умолчанию, Оруженосец) — флаг destabilize не ставится", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Кровопускатель",
      system: { characteristics: { wp: { bonus: 4 }, inf: { bonus: 0 } } }
    }]));
    globalThis.canvas.scene = stubScene();

    await spawnDemonOnScene("Кровопускатель", "Actor.champion-1", { asMinion: true });

    expect(createdActors[0]._flags["warhammer-dbc.destabilize"]).toBeUndefined();
  });

  it("минимум брошенного применяется (книга «мин. 2») — низкий бросок не даёт срок короче минимума", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Джаггернаут",
      system: { characteristics: { wp: { bonus: 0 }, inf: { bonus: 10 } } }
    }]));
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 0 };
    captured.nextRoll = 1; // 1 + 0 − 10 = −9 → минимум 2

    await spawnDemonOnScene("Джаггернаут", "Actor.champion-1", { startDestabilize: true });

    expect(createdActors[0]._flags["warhammer-dbc.destabilize"])
      .toEqual({ deadlineAt: 2 * 5, combatId: null, deadlineRound: null });
  });

  it("defaultSpawnDemonFn доносит startDestabilize и до прямого вызова, и до сокет-релея", async () => {
    globalThis.game.user = { isGM: true };
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
      _id: "d1", name: "Джаггернаут", system: { characteristics: { wp: { bonus: 2 }, inf: { bonus: 0 } } }
    }]));
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 0 };
    captured.nextRoll = 3;

    await defaultSpawnDemonFn("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(createdActors[0]?._flags["warhammer-dbc.destabilize"]).toBeTruthy();

    globalThis.game.user = { isGM: false, id: "user-1" };
    globalThis.game.users.activeGM = { id: "gm-1" };
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };
    await defaultSpawnDemonFn("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(emitted[0].data.startDestabilize).toBe(true);
  });
});

// Пачка I4 (Псайкана, Sahara 3-28, решение владельца 27.10.2026): «Истончение Завесы в ауре Раны в
// Реальности +1 за каждые три бесплатные силы» видит и Призыв демона — срок дестабилизации Рыцаря Бога
// растёт по ступеням Завесы ТОГО места, где стоит призывающий (Раунды > Минуты > Часы…).
describe("startDestabilize — аура Раны в Реальности истончает Завесу призывающего", () => {
  const woundTalent = () => { const d = packDocById("packs-src/talents/Псайкана", "HlOOH4XLJ1Oilfjn"); return { type: "talent", name: d.name, system: { ...d.system }, flags: {} }; };
  const sustained = (name, free) => ({
    type: "psychicPower", name, id: name, system: { isSustained: true, sustainCost: 1 },
    flags: { "warhammer-dbc": free ? { [WOUND_FREE_FLAG]: true } : {} }, getFlag(s, k) { return this.flags[s]?.[k]; }
  });
  /** Псайкер-источник ауры с n бесплатными силами (платных три — порог «3 PR» книги). */
  const source = n => ({ type: "character", system: { corruptionBonus: 9 },
    items: [woundTalent(), sustained("A"), sustained("B"), sustained("C"), ...Array.from({ length: n }, (_, i) => sustained(`F${i}`, true))] });
  /** Призывающий, накрытый аурой источника SRC (настоящая служебная Черта-метка пака). */
  const ritualist = withAura => {
    const d = packDocById("packs-src/traits", "WoundRealityAura");
    return { uuid: "Actor.rit-1", type: "character", system: {},
      items: withAura ? [{ type: "trait", name: d.name, flags: { "warhammer-dbc": { auraSource: "SRC" } }, getFlag(s, k) { return this.flags[s]?.[k]; } }] : [] };
  };
  const knight = () => globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{
    _id: "d1", name: "Джаггернаут", system: { characteristics: { wp: { bonus: 4 }, inf: { bonus: 2 } } }
  }]));
  let prevSync;
  beforeEach(() => { prevSync = globalThis.fromUuidSync; });
  afterEach(() => { globalThis.fromUuidSync = prevSync; });
  const wire = (rit, src) => {
    globalThis.fromUuid = async uuid => (uuid === "Actor.rit-1" ? rit : null);
    globalThis.fromUuidSync = uuid => (uuid === "SRC" ? { parent: src } : null);
  };
  const deadline = () => createdActors[0]._flags["warhammer-dbc.destabilize"];

  it("три бесплатные силы в ауре: Завеса сцены 0 + 1 — срок в Минутах, а не в Раундах", async () => {
    knight();
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 5;                                          // 5 + 2×4 − 2 = 11
    wire(ritualist(true), source(3));
    await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(deadline().deadlineAt).toBe(1000 + 11 * 60);             // ступень «Минуты»
  });

  it("аура складывается с Завесой сцены: сцена +1 и аура +1 — уже Часы", async () => {
    knight();
    globalThis.canvas.scene = stubScene({ veil: { base: 1 } });
    globalThis.game.time = { worldTime: 0 };
    captured.nextRoll = 5;
    wire(ritualist(true), source(3));
    await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(deadline().deadlineAt).toBe(11 * 3600);
  });

  it("две бесплатные силы Завесу не двигают — срок прежний, в Раундах", async () => {
    knight();
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 5;
    wire(ritualist(true), source(2));
    await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(deadline().deadlineAt).toBe(1000 + 11 * 5);
  });

  it("призывающий вне ауры — срок прежний; в Раундах срок по бою тоже без ауры", async () => {
    knight();
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 1000 };
    captured.nextRoll = 5;
    wire(ritualist(false), source(3));
    await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
    expect(deadline().deadlineAt).toBe(1000 + 11 * 5);
  });

  it("ступень Раундов в бою держит и боевой срок; с аурой ступень уже Минуты — боевого срока нет", async () => {
    knight();
    globalThis.canvas.scene = stubScene();
    globalThis.game.time = { worldTime: 0 };
    globalThis.game.combat = { id: "c1", round: 3 };
    captured.nextRoll = 5;
    try {
      wire(ritualist(false), source(3));
      await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
      expect(deadline()).toMatchObject({ combatId: "c1", deadlineRound: 3 + 11 });

      createdActors.length = 0;
      wire(ritualist(true), source(3));
      await spawnDemonOnScene("Джаггернаут", "Actor.rit-1", { startDestabilize: true });
      expect(deadline()).toMatchObject({ combatId: null, deadlineRound: null });
    } finally { globalThis.game.combat = undefined; }
  });

  it("без ритуалиста (uuid пуст) — Завеса только сцены", async () => {
    knight();
    globalThis.canvas.scene = stubScene({ veil: { base: 1 } });
    globalThis.game.time = { worldTime: 0 };
    captured.nextRoll = 5;
    await spawnDemonOnScene("Джаггернаут", "", { startDestabilize: true });
    expect(deadline().deadlineAt).toBe(11 * 60);
  });
});

describe("маршрутизация вызова (defaultSpawnDemonFn)", () => {
  it("ГМ — вызывает напрямую (Актор/токен создаются на его клиенте)", async () => {
    globalThis.game.user = { isGM: true };
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровожад" }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });

    await defaultSpawnDemonFn("Кровожад", "Actor.rit-1");

    expect(created.length).toBe(1);
    expect(captured.warnings).toEqual([]);
  });

  it("не ГМ, есть активный ГМ — шлёт сокет-релей, ничего не создаёт сам", async () => {
    globalThis.game.user = { isGM: false, id: "user-1" };
    globalThis.game.users.activeGM = { id: "gm-1" };
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };

    await defaultSpawnDemonFn("Кровожад", "Actor.rit-1");

    expect(emitted).toEqual([{
      channel: "system.warhammer-dbc",
      data: { action: "summonDemon", name: "Кровожад", ritualistUuid: "Actor.rit-1", asMinion: false, veilThinner: false, startDestabilize: false, budget: "", successes: 1, demonUuid: "", hostile: false, immuneSuccesses: 0 }
    }]);
  });

  it("asMinion:true доезжает и до прямого вызова, и до сокет-релея", async () => {
    globalThis.game.user = { isGM: true };
    globalThis.game.packs.set("warhammer-dbc.bestiary", bestiaryPack([{ _id: "d1", name: "Кровопускатель" }]));
    globalThis.canvas.scene = stubScene();

    await defaultSpawnDemonFn("Кровопускатель", "Actor.rit-1", { asMinion: true });
    expect(createdActors[0]?.system?.masterUuid).toBe("Actor.rit-1");

    globalThis.game.user = { isGM: false, id: "user-1" };
    globalThis.game.users.activeGM = { id: "gm-1" };
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };
    await defaultSpawnDemonFn("Кровопускатель", "Actor.rit-1", { asMinion: true });
    expect(emitted[0].data.asMinion).toBe(true);
  });

  it("не ГМ, нет активного ГМа — предупреждает, не бросает и не шлёт сокет", async () => {
    globalThis.game.user = { isGM: false, id: "user-1" };
    globalThis.game.users.activeGM = null;
    const emitted = [];
    globalThis.game.socket = { emit: (channel, data) => emitted.push({ channel, data }) };

    await defaultSpawnDemonFn("Кровожад", "Actor.rit-1");

    expect(emitted).toEqual([]);
    expect(captured.warnings.some(w => /активного Мастера/.test(w))).toBe(true);
  });

  it("пустое имя демона — ничего не делает", async () => {
    globalThis.game.user = { isGM: true };
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });

    await defaultSpawnDemonFn("", "Actor.rit-1");
    expect(created.length).toBe(0);
  });
});

// core-8 п.1.6: Презреннейшие — до Успехи токенов, Воинство — по рангу (1/2/5 Успехов за демона).
describe("число призванных по бюджету Успехов", () => {
  it("Призыв Презреннейших, 3 Успеха — три несвязанных токена одного Актора", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary",
      bestiaryPack([{ _id: "d1", name: "Bloodletter / Кровопускатель", system: { rank: "lesser" } }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });
    const res = await spawnDemonOnScene("Кровопускатель", "", { budget: "vilest", successes: 3 });
    expect(res.count).toBe(3);
    expect(createdActors.length).toBe(1);
    expect(created).toHaveLength(3);
    expect(created.every(t => t.actorLink === false)).toBe(true);
  });
  it("Воинство Богов: высший зверь — за каждые полные 2 Успеха; 1 Успеха не хватает", async () => {
    globalThis.game.packs.set("warhammer-dbc.bestiary",
      bestiaryPack([{ _id: "d1", name: "Juggernaut / Джаггернаут", system: { rank: "greaterBeast" } }]));
    const created = [];
    globalThis.canvas.scene = stubScene({ createdTokens: created });
    expect((await spawnDemonOnScene("Джаггернаут", "", { budget: "host", successes: 5 })).count).toBe(2);
    const res = await spawnDemonOnScene("Джаггернаут", "", { budget: "host", successes: 1 });
    expect(res.ok).toBe(false);
    expect(created).toHaveLength(2);
    expect(createdActors).toHaveLength(1); // на нехватку Успехов Актор не создаётся
  });
});
