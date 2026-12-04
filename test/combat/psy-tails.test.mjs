// «Хвосты» психосил: кнопки, связь «пленник — поддержание», панцирь, Гипотермия.
import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import { beforeEach, describe, it, expect } from "vitest";
import { psyTailCardHtml, psyTailAttrs, psyTailBeforeDamage, psySnareApplied, releasePsyBinding, forgetSnareBindings, infernalClawsButton } from "../../module/combat/psy-tails.mjs";
import { loseCarapaceAp } from "../../module/combat/glacial-carapace.mjs";
import { hypothermiaItemData } from "../../module/combat/hypothermia.mjs";
import { psyAuraOnMove } from "../../module/combat/psy-tails-turn.mjs";

const NS = "warhammer-dbc";
beforeEach(() => { resetCaptured(); });

function person(name = "Цель") {
  const a = { uuid: `Actor.${name}`, name, type: "character", items: [], flags: { [NS]: {} }, isOwner: true, updates: [],
    system: { conditions: {}, characteristics: { wp: { total: 40, bonus: 4 } }, corruption: { value: 0 } } };
  a.getFlag = (_s, k) => a.flags[NS][k];
  a.setFlag = async (_s, k, v) => { a.flags[NS][k] = v; };
  a.unsetFlag = async (_s, k) => { delete a.flags[NS][k]; };
  a.update = async u => { a.updates.push(u); for (const [k, v] of Object.entries(u)) if (k.startsWith(`flags.${NS}.`)) a.flags[NS][k.split(".").pop()] = v; };
  return a;
}
const withUuid = async (map, fn) => {
  const before = globalThis.fromUuid; globalThis.fromUuid = async u => map[u] ?? null;
  try { return await fn(); } finally { globalThis.fromUuid = before; }
};

describe("карточка", () => {
  const actor = { uuid: "Actor.p", name: "П" }, item = { uuid: "Item.i", name: "С" };
  it("кнопка несёт псайкера, силу и PR; у силы без хвоста блока нет", () => {
    const html = psyTailCardHtml("wrathOfAges", { actor, item, pr: 5, deg: 2 });
    expect(html).toMatch(/wh-psy-tail-btn" data-kind="suppress"[^>]*data-caster-uuid="Actor\.p"[^>]*data-pr="5"[^>]*data-mod="-20"/);
    expect(psyTailCardHtml("smite", { actor, item, pr: 5, deg: 2 })).toBe("");
  });
  it("метка хвоста на кнопке урона — её же читает hooks.mjs", () => {
    expect(psyTailAttrs("mindSliver", { pr: 3, deg: 2, itemUuid: "Item.i" })).toContain('data-psy-tail="mindSliver" data-psy-pr="3" data-psy-deg="2" data-psy-item-uuid="Item.i"');
  });
  it("Инфернальные Когти — только у знающего силу; бонус W.b лишь за уничтоженную душу", () => {
    const caster = { uuid: "Actor.p", items: [{ type: "psychicPower", name: "Infernal Claws / Инфернальные Когти", uuid: "Item.c" }] };
    expect(infernalClawsButton(caster, { destroyed: true, wb: 4 })).toContain('data-bonus="4"');
    expect(infernalClawsButton(caster, { destroyed: false, wb: 4 })).toContain('data-bonus="0"');
    expect(infernalClawsButton({ items: [] }, { destroyed: true, wb: 4 })).toBe("");
  });
});

describe("попадание", () => {
  it("без хвоста — данные те же; пропуск и правка — по правилам", async () => {
    const d = { rawDamage: 10 };
    expect((await psyTailBeforeDamage(person(), d)).data).toBe(d);
    expect((await psyTailBeforeDamage(person(), { ...d, psyTail: "cleansingFlame" })).skip).toBeTruthy();
    const t = person(); t.system.corruption.value = 40;
    expect((await psyTailBeforeDamage(t, { ...d, psyTail: "cleansingFlame" })).data.rawDamage).toBe(5);
  });
});

describe("пленники", () => {
  it("Коцит: глыба 2×PR AP, только при поддержании; крошится — отпускает", async () => {
    const item = { uuid: "Item.c", name: "Коцит", system: { isSustained: true }, actor: { uuid: "Actor.p" } };
    const t = person();
    await withUuid({ "Item.c": item }, async () => {
      const r = await psySnareApplied(t, { wpPsyTail: "cocytus", wpPsyItemUuid: "Item.c", wpPsyPr: "2" }, 1);
      expect(r.sOnly).toBe(true);
      expect(t.flags[NS].glacialCarapace).toMatchObject({ ap: 4, cocytus: true });
      expect(t.flags[NS].psyBound).toHaveLength(1);
      expect(await loseCarapaceAp(t, 1)).toContain("3 AP");
      expect(await loseCarapaceAp(t, 3)).toContain("свободен");
      expect(t.flags[NS].psyBound).toHaveLength(0);
      item.system.isSustained = false;
      const t2 = person("Вторая");
      expect((await psySnareApplied(t2, { wpPsyTail: "cocytus", wpPsyItemUuid: "Item.c", wpPsyPr: "2" }, 1)).free).toBe(true);
      expect(t2.flags[NS].glacialCarapace).toBeUndefined();
    });
  });
  it("развеивание отпускает Кладбище, но не Каменную Пасть; перерезанные путы забываются", async () => {
    const t = person();
    t.flags[NS].psyBound = [{ kind: "graveyard", itemUuid: "A" }, { kind: "rockmaw", itemUuid: "A" }];
    expect(await releasePsyBinding(t, "A")).toHaveLength(1);
    expect(t.flags[NS].psyBound.map(e => e.kind)).toEqual(["rockmaw"]);
    expect(t.updates[0]["system.conditions.helpless"]).toBeUndefined();
    await forgetSnareBindings(t);
    expect(t.flags[NS].psyBound).toEqual([]);
  });
  it("Осколок Разума: развеивание снимает свои потери Характеристик, чужие остаются", async () => {
    const t = person();
    t.system.charLossPortions = [{ source: "psy:A", amount: 3 }, { source: "другое", amount: 1 }];
    t.flags[NS].psyBound = [{ kind: "mindSliver", itemUuid: "A" }];
    await releasePsyBinding(t, "A");
    expect(t.updates[0]["system.charLossPortions"]).toEqual([{ source: "другое", amount: 1 }]);
  });
});

describe("Гипотермия и Корона", () => {
  it("временная Черта: S.b/A.b пополам, предел движения, срок в Раундах", () => {
    const d = hypothermiaItemData({ rounds: 3, combat: { id: "c", round: 2, turn: 1 }, move: 8 });
    expect(d.flags[NS].tempGrant).toMatchObject({ unit: "round", combatId: "c", expiresAtRound: 5 });
    expect(d.effects[0].system.changes.map(c => c.key)).toEqual(expect.arrayContaining(["system.characteristics.s.bonus", "system.characteristics.ag.bonus", "system.movement.run"]));
  });
  it("вне боя ауры молчат", async () => {
    await psyAuraOnMove({ id: "t", parent: { tokens: [] } }, { x: 1 });
    expect(captured.chat).toHaveLength(0);
  });
});
