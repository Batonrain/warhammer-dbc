// test/combat/integrated-gun-return.test.mjs — П25.3 вариант А (Сергей 08.12): удалили, отдали или продали
// винтовку — встроенные штык и подствольник остаются на листе; копия у нового владельца их теряет.
import "../support/foundry-stub.mjs";
import { describe, it, expect, vi } from "vitest";
vi.mock("../../module/helpers/test-card.mjs", () => ({ postTestCard: async () => {} }));
import { returnIntegratedGuests, stripOrphanIntegrated, KEEP_INTEGRATED, embedBarrelSwap, extractBarrelSwap, barrelSwapCandidates, freeDanglingMods } from "../../module/combat/integrated-gun.mjs";
import { buildIntegratedProfile, INTEGRATE, BARREL_SWAP } from "../../module/rules/integrated-gun.mjs";

const bayonet = buildIntegratedProfile(INTEGRATE.BAYONET, { weaponClass: "melee", meleeCategory: "Штык" }, "Штык (Винтовка)", "modB",
  { _id: "bay1", name: "Штык (Винтовка)", type: "weapon", system: { equipped: true } });
const combi = buildIntegratedProfile(INTEGRATE.COMBI, { weaponClass: "basic", magazineCur: 5, weight: 4 }, "Комби-Мельта", "modC",
  { _id: "mel1", name: "Комби-Мельта", type: "weapon", system: { magazineCur: 5 } });

function makeActor(items) {
  const created = [];
  const actor = {
    items: Object.assign(items, { get: id => items.find(i => i.id === id) }),
    createEmbeddedDocuments: async (_t, data) => { created.push(...data); return data; },
    created
  };
  for (const i of items) i.parent = actor;
  return actor;
}
const lasgun = () => {
  const host = { id: "las1", type: "weapon", name: "Лазган", system: { weight: 9, profiles: [{ label: "Одиночный" }, bayonet, combi] } };
  host.update = async upd => { host.system.profiles = upd["system.profiles"]; host.system.weight = upd["system.weight"]; };
  return host;
};

describe("носитель встроенного удалён или скопирован", () => {
  it("удалили лазган — штык и мельта вернулись на лист с прежними id, сняты с рук", async () => {
    const host = lasgun();
    const actor = makeActor([host]);
    await returnIntegratedGuests(host);
    expect(actor.created.map(d => d._id)).toEqual(["bay1", "mel1"]);
    expect(actor.created[0].system.equipped).toBe(false);
    expect(actor.created[1].system.magazineCur).toBe(5);
  });
  it("лазган ушёл внутрь другого оружия (Тандем, Древкопушка) — встроенное едет с ним", async () => {
    const host = lasgun();
    const actor = makeActor([host]);
    await returnIntegratedGuests(host, { [KEEP_INTEGRATED]: true });
    expect(actor.created).toEqual([]);
  });
  it("копия у нового владельца без модов — встроенного нет, вес без мельты", async () => {
    const host = lasgun();
    makeActor([host]);
    expect(await stripOrphanIntegrated(host)).toBe(true);
    expect(host.system.profiles).toEqual([{ label: "Одиночный" }]);
    expect(host.system.weight).toBe(5);
  });
  it("копия вместе с модами (Миньон из персонажа) — встроенное на месте", async () => {
    const host = lasgun();
    makeActor([host, { id: "modB", type: "weaponMod", system: { installedOn: "las1" } },
      { id: "modC", type: "weaponMod", system: { installedOn: "las1" } }]);
    expect(await stripOrphanIntegrated(host)).toBe(false);
    expect(host.system.profiles).toHaveLength(3);
  });
});

describe("ревью 08.12: Тандем и возврат того же предмета", () => {
  it("удалили тяжёлое с Тандемом — встроенный лазган вернулся со своим магазином", async () => {
    const heavy = { id: "hv1", type: "weapon", name: "Тяжёлый болтер", system: { profiles: [
      { label: "Тандем: Лазган", tandem: true, magazineCur: 7, tandemSource: { _id: "las9", name: "Лазган", type: "weapon", system: { magazineCur: 60 } } }] } };
    const actor = makeActor([heavy]);
    await returnIntegratedGuests(heavy);
    expect(actor.created).toMatchObject([{ _id: "las9", system: { magazineCur: 7, equipped: false } }]);
  });
  it("тот же лазган вернулся из Древкопушки (keepId), а мод штыка уже сняли — штык на листе, не пропал", async () => {
    const host = lasgun();
    const actor = makeActor([host]);
    expect(await stripOrphanIntegrated(host, { returnGuests: true })).toBe(true);
    expect(actor.created.map(d => d._id)).toEqual(["bay1", "mel1"]);
    expect(host.system.profiles).toEqual([{ label: "Одиночный" }]);
  });
});

describe("Комби-Болтер: замена ствола подствольником (core стр. 171, К-Р3 Сергея 08.12)", () => {
  it("подствольник встаёт вместо ствола без мода, «Извлечь» возвращает его с тем же id", async () => {
    const guest = { id: "mel1", type: "weapon", name: "Комби-Мельта",
      system: { weaponClass: "basic", rof_single: 1, weaponProps: [{ key: "combi" }], magazineCur: 3, reload: "2", weight: 4 },
      toObject() { return { _id: "mel1", name: this.name, type: "weapon", system: { ...this.system } }; },
      delete: vi.fn(async () => {}) };
    const host = { id: "cb", type: "weapon", name: "Combi-Bolter / Комби-Болтер",
      system: { weaponClass: "basic", weight: 6, weaponProps: [{ key: "twinLinked" }], profiles: [] } };
    host.update = async upd => { host.system.profiles = upd["system.profiles"]; host.system.weight = upd["system.weight"]; };
    const actor = makeActor([host, guest]);
    expect(barrelSwapCandidates(actor, host).map(i => i.id)).toEqual(["mel1"]);
    expect(await embedBarrelSwap(actor, host, guest)).toBe(true);
    expect(host.system.profiles[0]).toMatchObject({ integratedModId: BARREL_SWAP, label: "Подствольник: Комби-Мельта" });
    expect(host.system.weight).toBe(10);
    expect(guest.delete).toHaveBeenCalledWith({ [KEEP_INTEGRATED]: true });
    expect(await embedBarrelSwap(actor, host, guest)).toBe(false);          // ствол уже заменён
    expect(await extractBarrelSwap(actor, host)).toBe(true);
    expect(actor.created.map(d => d._id)).toEqual(["mel1"]);
    expect(host.system).toMatchObject({ profiles: [], weight: 6 });
  });
});

describe("QA R4 08.12: моды удалённого оружия освобождаются", () => {
  it("удалили лазган со Штыком и Комби — моды остались на листе без оружия; штык и мельта вернулись", async () => {
    const host = lasgun();
    const updated = [];
    const actor = makeActor([{ id: "modB", type: "weaponMod", system: { installedOn: "las1" } },
      { id: "modC", type: "weaponMod", system: { installedOn: "las1" } },
      { id: "modX", type: "weaponMod", system: { installedOn: "inside" } },
      { id: "gun2", type: "weapon", system: { profiles: [{ tandemSource: { _id: "inside" } }] } }]);
    actor.updateEmbeddedDocuments = async (_t, data) => { updated.push(...data); return data; };
    host.parent = actor;                                   // уже удалён: в коллекции его нет
    await returnIntegratedGuests(host);
    await freeDanglingMods(actor);
    expect(actor.created.map(d => d._id)).toEqual(["bay1", "mel1"]);
    expect(updated).toEqual([{ _id: "modB", "system.installedOn": "" }, { _id: "modC", "system.installedOn": "" }]);
  });
});

describe("миграция «Моды без оружия» (QA R4 08.12)", () => {
  it("висячий мод освобождается один раз; повтор ничего не трогает", async () => {
    const { migrateDanglingWeaponMods } = await import("../../module/migrations/dangling-weapon-mods.mjs");
    const mod = { id: "m1", type: "weaponMod", system: { installedOn: "gone" } };
    const actor = makeActor([mod]);
    actor.updateEmbeddedDocuments = async (_t, data) => { for (const d of data) mod.system.installedOn = d["system.installedOn"]; return data; };
    const saved = { actors: game.actors, scenes: game.scenes, user: game.user };
    Object.assign(globalThis.game, { actors: [actor], scenes: [], user: { ...game.user, isGM: true } });
    try {
      expect(await migrateDanglingWeaponMods()).toEqual({ fixed: 1, failed: 0 });
      expect(mod.system.installedOn).toBe("");
      expect((await migrateDanglingWeaponMods()).fixed).toBe(0);
    } finally { Object.assign(globalThis.game, saved); }
  });
});
