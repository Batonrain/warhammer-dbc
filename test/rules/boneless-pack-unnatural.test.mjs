// test/rules/boneless-pack-unnatural.test.mjs
//
// Возврат QA 30.11 (597-r5): Бескостный с Чертой Unnatural S (4) ИЗ ПАКА — после
// провала «Устоять на ногах» (Amorphous) S.b не падал. Черта пака несёт бонус
// ActiveEffect-ом (s.bonusFx, migratedEffect), а урезание смотрело только
// traitCharBonus.s. Расчёт актора — настоящий prepareDerivedData, схема — из
// ACTOR_DATA_MODELS, Черта — данные пака (bonusFx выставлен так, как его кладёт AE).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { WarhammerActor } from "../../module/documents/actor.mjs";
import { ACTOR_DATA_MODELS } from "../../module/data/index.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const unnaturalS = packDocById("packs-src/traits", "jRAPHbIufYAu030e");
const asItem = d => ({ ...d, id: d._id, getFlag: (ns, k) => d.flags?.[ns]?.[k] });
const named = (type, name) => ({ id: name, type, name, system: {}, flags: {}, getFlag: () => undefined });

function sBonus({ amorphous }) {
  const system = new ACTOR_DATA_MODELS.character({}).toObject();
  system.characteristics.s.base = 40;
  // ActiveEffect Черты пака (changes: system.characteristics.s.bonusFx add 4) — Foundry кладёт его до prepareDerivedData.
  system.characteristics.s.bonusFx = unnaturalS.effects[0].system.changes[0].value;
  const items = [asItem(unnaturalS), named("mutation", "Boneless / Бескостный"),
    ...(amorphous ? [named("trait", "Amorphous / Аморфный")] : [])];
  items.get = () => null;
  WarhammerActor.prototype.prepareDerivedData.call({ type: "character", name: "Бескостный", system, items, getFlag: () => undefined, flags: {} });
  return system.characteristics.s.bonus;
}

describe("Бескостный + Unnatural S из пака", () => {
  it("в аморфной форме S.b на 2 меньше, встал — вернулся", () => {
    const up = sBonus({ amorphous: false });
    const down = sBonus({ amorphous: true });
    expect(up).toBe(8);
    expect(down).toBe(up - 2);
  });
});
