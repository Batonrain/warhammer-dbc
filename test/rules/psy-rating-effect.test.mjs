// test/rules/psy-rating-effect.test.mjs
//
// Эффект на бPR (`system.psyker.rating`) у псайкера с Талантом Psy Rating:
// сумма Таланта раньше ложилась ПОВЕРХ уже применённого эффекта, и «+1 к
// Пси-Рейтингу» от Мастера пропадал (warhammer-dbc-jj2e).
//
// Порядок пересчёта здесь тот же, что у Foundry v14 (Actor#prepareData):
// prepareBaseData → эффекты фазы "initial" → prepareDerivedData → эффекты
// фазы "final". Эффект применяется к текущему подготовленному значению.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { expectedPhase, effectKeyLabel } from "../../module/constants/effect-keys.mjs";
import { stripEffectOverrides } from "../../module/helpers/effect-overrides-submit.mjs";
import { activatePsychicListeners } from "../../module/sheets/tabs/psychic.mjs";

const KEY = "system.psyker.rating";
const PSY_RATING = packDocById("packs-src/talents/Псайкана", "566Szi6nouVtPtCb");
const CHAINS = packDocById("packs-src/traits/Элитные_архетипы/Дикий_Псайкер", "EEOk1eZQiJi2VRdY");

const talent = rating => ({ ...PSY_RATING, system: { ...PSY_RATING.system, rating } });
const named = (type, name, system = {}) => ({ type, name, system });

/** Операции эффектов ядра, которыми пользуется Мастер. */
const OPS = {
  add: (cur, v) => cur + v, override: (_cur, v) => v,
  upgrade: (cur, v) => Math.max(cur, v), multiply: (cur, v) => cur * v
};

/** Полный цикл Actor#prepareData на настоящей схеме. source — то, что лежит в базе. */
function prepare({ docs = [], stored = 0, effects = [], source: src, mutate = () => {} } = {}) {
  const source = src ?? new ACTOR_DATA_MODELS.character({}).toObject();
  if (!src) { source.isPsyker = true; source.psyker.rating = stored; mutate(source); }
  const items = docs.map((d, i) => ({ id: `i${i}`, name: d.name, type: d.type, system: d.system,
    flags: d.flags ?? {}, getFlag: () => undefined }));
  items.get = () => null;
  const actor = { id: "a1", name: "Псайкер", type: "character", items, overrides: {}, updates: [],
    _source: { system: source }, system: structuredClone(source), getFlag: () => undefined,
    update: async data => { actor.updates.push(data); } };
  const apply = phase => {
    for (const { type = "add", value, phase: own = "initial" } of effects) {
      if (own !== phase) continue;
      actor.system.psyker.rating = OPS[type](actor.system.psyker.rating, value);
      actor.overrides = { system: { psyker: { rating: actor.system.psyker.rating } } };
    }
  };
  Object.setPrototypeOf(actor, WarhammerActor.prototype);
  actor.prepareBaseData();
  apply("initial");
  actor.prepareDerivedData();
  apply("final");
  return actor;
}
const bPR = opts => prepare(opts).system.psyker.rating;
const plus1 = [{ value: 1 }];

describe("эффект на бPR и Талант Psy Rating", () => {
  it("Талант 5 и эффект +1 — бPR 6, и тPR считается от него", () => {
    const { psyker } = prepare({ docs: [talent(5)], effects: plus1 }).system;
    expect(psyker.rating).toBe(6);
    expect(psyker.currentRating).toBe(6);
    expect(psyker.rawRating).toBe(6);
    expect(psyker.ratingFromTalent).toBe(true);
  });

  it("эффект предмета: фаза, которую ему выставит мир, доводит прибавку до тPR", () => {
    // repairEffectPhases (migrations/item-effects.mjs) переписывает фазу по expectedPhase на каждой загрузке.
    expect(expectedPhase(KEY)).toBe("initial");
    expect(effectKeyLabel(KEY)).not.toBe("psyker.rating");
    const { psyker } = prepare({ docs: [talent(5)], effects: [{ value: 1, phase: expectedPhase(KEY) }] }).system;
    expect([psyker.rating, psyker.currentRating]).toEqual([6, 6]);
  });

  it("без эффекта — сумма Талантов, хранимое число не участвует", () => {
    expect(bPR({ docs: [talent(5)] })).toBe(5);
    expect(bPR({ docs: [talent(5)], stored: 4 })).toBe(5);
    expect(bPR({ docs: [talent(5)], stored: 4, effects: plus1 })).toBe(6);
  });

  it("«сделать равным» и «не меньше» берут своё число, а не складываются с Талантом", () => {
    expect(bPR({ docs: [talent(5)], effects: [{ type: "override", value: 8 }] })).toBe(8);
    expect(bPR({ docs: [talent(5)], effects: [{ type: "upgrade", value: 7 }] })).toBe(7);
    expect(bPR({ docs: [talent(5)], effects: [{ type: "upgrade", value: 3 }] })).toBe(5);
    expect(bPR({ docs: [talent(5)], effects: [{ type: "multiply", value: 2 }] })).toBe(10);
  });

  it("без Таланта всё как раньше: число с листа плюс эффект", () => {
    expect(bPR({ stored: 4 })).toBe(4);
    expect(bPR({ stored: 4, effects: plus1 })).toBe(5);
    expect(prepare({ stored: 4, effects: plus1 }).system.psyker.ratingFromTalent).toBe(false);
  });
});

describe("прочие источники бPR и потолки", () => {
  it("Порванные Цепи: +3 к Таланту, эффект сверху; без Таланта Цепи не прибавляют", () => {
    expect(bPR({ docs: [talent(2), CHAINS] })).toBe(5);
    expect(bPR({ docs: [talent(2), CHAINS], effects: plus1 })).toBe(6);
    expect(bPR({ docs: [CHAINS], stored: 2 })).toBe(2);
  });

  it("вампир: рейтинг Стадии — нижняя граница, с Талантом не участвует", () => {
    const vampire = [named("trait", "The Thirst / Жажда"),
      ...[1, 2, 3].map(n => named("talent", `Pact Stage ${n} / Стадия Пакта ${n}`))];
    expect(bPR({ docs: vampire })).toBe(4);
    expect(bPR({ docs: vampire, stored: 6 })).toBe(6);
    expect(bPR({ docs: [...vampire, talent(1)] })).toBe(1);
    expect(bPR({ docs: [...vampire, talent(1)], effects: plus1 })).toBe(2);
  });

  it("Тёмные Искусства: потолок Cor.b режет и прибавку", () => {
    const dark = [talent(4), named("trait", "Dark Arts / Тёмные Искусства")];
    const cor = value => s => { s.corruption.value = value; };
    expect(bPR({ docs: dark, effects: plus1, mutate: cor(47) })).toBe(4);
    expect(bPR({ docs: dark, effects: plus1, mutate: cor(57) })).toBe(5);
  });

  it("Поксус: бPR и тPR не выше 7 и с прибавкой", () => {
    const pox = named("disease", "Poxus / Поксус", { active: true, strain: "poxus" });
    const { psyker } = prepare({ docs: [talent(7), pox], effects: plus1 }).system;
    expect([psyker.rating, psyker.currentRating]).toEqual([7, 7]);
    expect(bPR({ docs: [talent(5), pox], effects: plus1 })).toBe(6);
  });
});

describe("прибавка не копится при сохранении листа", () => {
  const save = (actor, value) => {
    actor._source.system.psyker.rating = value;
    return prepare({ source: actor._source.system, effects: plus1 });
  };

  it("форма листа: пять сохранений подряд — то же число", () => {
    let a = prepare({ stored: 4, effects: plus1 });
    for (let i = 0; i < 5; i++) a = save(a, stripEffectOverrides({ [KEY]: a.system.psyker.rating }, a)[KEY]);
    expect(a._source.system.psyker.rating).toBe(4);
    expect(a.system.psyker.rating).toBe(5);
  });

  it("поле бPR на «Мистике»: вписали 6 — на листе 6, в базе 5", () => {
    const handlers = {};
    const html = { find: sel => ({ click: () => {}, change: fn => { handlers[sel] = fn; } }) };
    const a = prepare({ stored: 4, effects: plus1 });
    activatePsychicListeners(html, a, {});
    handlers[".psy-rating-input"]({ currentTarget: { value: "6" } });
    expect(a.updates.at(-1)).toEqual({ [KEY]: 5 });
    expect(save(a, a.updates.at(-1)[KEY]).system.psyker.rating).toBe(6);
  });

  it("эффект в базу не пишется и повторный пересчёт даёт то же", () => {
    const a = prepare({ docs: [talent(5)], effects: plus1 });
    expect(a._source.system.psyker.rating).toBe(0);
    a.prepareBaseData();
    a.system.psyker.rating += 1;
    a.prepareDerivedData();
    expect(a.system.psyker.rating).toBe(6);
  });
});
