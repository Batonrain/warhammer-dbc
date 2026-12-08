// test/rules/integrated-gun.test.mjs — встроенный ствол Древкопушки / Ствола-рукоятки (core стр. 222, вариант Б Сергея 01.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { integratedReload, integratedProps, integrateGuestOk, integratedBalanceMod, buildIntegratedProfile,
  integratedProfileOf, integratedGripBlock, integratedGuestData, orphanIntegratedIdx, INTEGRATE_UI, helicalReloadFloorAp, helicalReloadAp, otherUnderbarrel, INTEGRATE,
  BARREL_SWAP, isCombiBolter, barrelSwapOk, danglingModIds } from "../../module/rules/integrated-gun.mjs";
import { sysWithProfileFire, attackIsMelee } from "../../module/combat/weapon-profiles.mjs";
import { getModEffects } from "../../module/combat/weapon-mods.mjs";

const gun = (cls, extra = {}) => ({ type: "weapon", id: "g1", name: "Автопистолет", system: {
  weaponClass: cls, rof_single: 1, rof_semi: 3, rof_full: 6, magazineMax: 18, magazineCur: 18, reload: "1",
  damage: "1d10+2", damageType: "impact", penetration: 0, range: 30, weight: 1.5, weaponType: "solid",
  weaponProps: [{ key: "accurate" }, { key: "reliable" }], ...extra } });

describe("правило встроенного ствола", () => {
  it("Rld ×2 не дольше 10", () => {
    expect(integratedReload("½")).toBe("1");
    expect(integratedReload("2")).toBe("4");
    expect(integratedReload("6")).toBe("10");
  });
  it("−Accurate, +Inaccurate", () => {
    expect(integratedProps([{ key: "accurate" }, { key: "reliable" }]).map(p => p.key)).toEqual(["reliable", "inaccurate"]);
  });
  it("Древкопушка: пистолет или винтовка; Ствол-рукоятка: только пистолет с Компактным", () => {
    expect(integrateGuestOk(INTEGRATE.POLEARM, gun("basic"))).toBe(true);
    expect(integrateGuestOk(INTEGRATE.POLEARM, gun("heavy"))).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("pistol"))).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("pistol"), ["Compact / Компактное"])).toBe(true);
    expect(integrateGuestOk(INTEGRATE.BLADE, gun("basic"), ["Compact / Компактное"])).toBe(false);
  });
  it("винтовка без Combi в древке — Баланс −1; пистолет и Combi — 0", () => {
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("basic").system)).toBe(-1);
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("basic", { weaponProps: [{ key: "combi" }] }).system)).toBe(0);
    expect(integratedBalanceMod(INTEGRATE.POLEARM, gun("pistol").system)).toBe(0);
    expect(integratedBalanceMod(INTEGRATE.BLADE, gun("basic").system)).toBe(0);
  });
  it("профиль Ствола-рукоятки: Clip 1, Rld 2, свой ствол, только Обратный Хват", () => {
    const p = buildIntegratedProfile(INTEGRATE.BLADE, gun("pistol").system, "Автопистолет", "mod1", { _id: "g1" });
    expect(p).toMatchObject({ ownFire: true, fireClass: "pistol", magazineMax: 1, magazineCur: 1, reload: "2",
      reverseGripOnly: true, integratedModId: "mod1", label: "Ствол: Автопистолет" });
    expect(p.weaponProps.map(x => x.key)).toEqual(["reliable", "inaccurate"]);
    expect(integratedGripBlock(p, "1р")).toMatch(/Обратном Хвате/);
    expect(integratedGripBlock(p, "Об")).toBe("");
    const host = { system: { profiles: [{ label: "Посох" }, p] } };
    expect(integratedProfileOf(host, "mod1")?.idx).toBe(1);
    expect(integratedProfileOf(host, "other")).toBeNull();
  });
  it("выстрел из профиля — стрелковая атака классом ствола", () => {
    const p = buildIntegratedProfile(INTEGRATE.POLEARM, gun("basic").system, "Лазган", "mod1", { _id: "g1" });
    const sys = sysWithProfileFire({ weaponClass: "melee", damage: "1d10+4" }, p);
    expect(sys.weaponClass).toBe("basic");
    expect(attackIsMelee(sys, { profile: p })).toBe(false);
    expect(attackIsMelee({ weaponClass: "melee" }, { profile: null })).toBe(true);
  });
  it("Комби (стр. 199): гость со свойством Combi на винтовку; на пистолет — только Компактный; Легион — только на Легион", () => {
    const melta = gun("basic", { weaponProps: [{ key: "combi" }] });
    const lasgun = gun("basic").system, pistol = gun("pistol").system;
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], lasgun)).toBe(true);
    expect(integrateGuestOk(INTEGRATE.COMBI, gun("basic"), [], lasgun)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], pistol)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, ["Compact / Компактное"], pistol)).toBe(true);
    const legionMelta = gun("basic", { weaponProps: [{ key: "combi" }, { key: "legion" }] });
    expect(integrateGuestOk(INTEGRATE.COMBI, legionMelta, [], lasgun)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.COMBI, legionMelta, [], { ...lasgun, weaponProps: [{ key: "legion" }] })).toBe(true);
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], { ...lasgun, weaponProps: [{ key: "legion" }] })).toBe(true);
  });
  it("профиль подствольника: свой ствол, класс НОСИТЕЛЯ, свойства и Rld без правок Древкопушки", () => {
    const melta = gun("pistol", { weaponProps: [{ key: "accurate" }, { key: "combi" }], reload: "2", weight: 3 }).system;
    const p = buildIntegratedProfile(INTEGRATE.COMBI, melta, "Комби-Мельта", "mod2", { _id: "g2" }, { hostClass: "basic" });
    expect(p).toMatchObject({ ownFire: true, fireClass: "basic", reload: "2", magazineMax: 18, integratedModId: "mod2",
      integratedWeight: 3, integratedBalance: 0, label: "Подствольник: Комби-Мельта" });
    expect(p.weaponProps.map(x => x.key)).toEqual(["accurate", "combi"]);
    expect(p.melee).toBeFalsy();
  });
  it("Штык (стр. 199): гость — рукопашное категории «Штык»; профиль — рукопашная атака телом штыка", () => {
    const bay = { type: "weapon", id: "b1", name: "Штык (Винтовка)", system: { weaponClass: "melee", meleeCategory: "Штык",
      grips: "2р (Бл)", balance: -1, range: 4, rangeMin: 3, damage: "1d10", damageType: "rending", penetration: 0,
      weaponProps: [{ key: "primitive" }], weight: 0 } };
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay)).toBe(true);
    expect(integrateGuestOk(INTEGRATE.BAYONET, { ...bay, system: { ...bay.system, meleeCategory: "Нож" } })).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BAYONET, gun("basic"))).toBe(false);
    const p = buildIntegratedProfile(INTEGRATE.BAYONET, bay.system, bay.name, "mod3", { _id: "b1" });
    expect(p).toMatchObject({ melee: true, meleeCategory: "Штык", damage: "1d10", damageType: "rending", integratedWeight: 0,
      label: "Штык: Штык (Винтовка)" });
    expect(p.ownFire).toBeFalsy();
    // Окно атаки и бросок видят лазган телом штыка: рукопашный класс, хват, Баланс, досягаемость.
    const sys = sysWithProfileFire({ weaponClass: "basic", grips: "2р", range: 100, balance: 0, rof_single: 1 }, p);
    expect(sys).toMatchObject({ weaponClass: "melee", meleeCategory: "Штык", grips: "2р (Бл)", balance: -1, range: 4, rangeMin: 3 });
    expect(attackIsMelee(sys, { profile: p })).toBe(true);
  });
  it("моды клинка на выстрел ствола не действуют, Баланс носителя −1 от винтовки", () => {
    const lathe = { id: "lathe", type: "weaponMod", name: "Латейская Сталь", system: { installedOn: "h1", requiresWorn: [], effects: { damageMod: 2 } } };
    const actor = { id: "a", items: Object.assign([lathe], { filter: f => [lathe].filter(f) }) };
    const p = buildIntegratedProfile(INTEGRATE.POLEARM, gun("basic").system, "Лазган", "mod1", { _id: "g1" });
    const host = { id: "h1", system: { profiles: [p] } };
    expect(getModEffects(actor, host).damageMod).toBe(2);
    expect(getModEffects(actor, host).balanceMod).toBe(-1);
    expect(getModEffects(actor, host, { profile: p }).damageMod).toBe(0);
    expect(getModEffects(actor, host, { profile: p }).balanceMod).toBe(0);
  });
});

// П25.3 вариант А (Сергей 08.12): удалили, отдали или продали носитель — встроенное возвращается на лист.
describe("встроенное при удалении и передаче носителя", () => {
  it("снимок гостя: свой магазин из профиля, снят с рук; Ствол-рукоятка возвращает остаток магазина", () => {
    const p = buildIntegratedProfile(INTEGRATE.COMBI, gun("basic", { weaponProps: [{ key: "combi" }] }).system, "Комби-Мельта", "m1",
      { _id: "g1", name: "Комби-Мельта", system: { magazineCur: 18, equipped: true } });
    p.magazineCur = 5;
    expect(integratedGuestData(p)).toMatchObject({ _id: "g1", system: { magazineCur: 5, equipped: false } });
    const b = buildIntegratedProfile(INTEGRATE.BLADE, gun("pistol").system, "Автопистолет", "m2", { _id: "g2", system: { magazineCur: 18 } });
    expect(integratedGuestData(b).system.magazineCur).toBe(18);
    b.magazineCur = 0; // выстрелил единственный патрон рукояти
    expect(integratedGuestData(b).system.magazineCur).toBe(17);
    expect(integratedGuestData({ integratedModId: "m3" })).toBe(null);
  });
  it("копия носителя без своего мода (передача, продажа, дубликат) теряет встроенный профиль", () => {
    const p = buildIntegratedProfile(INTEGRATE.BAYONET, { weaponClass: "melee", meleeCategory: "Штык" }, "Штык", "mod1", { _id: "b1" });
    const host = { id: "h1", system: { profiles: [{ label: "Одиночный" }, p] } };
    const mod = { id: "mod1", type: "weaponMod", system: { installedOn: "h1" } };
    expect(orphanIntegratedIdx(host, [host, mod])).toEqual([]);
    expect(orphanIntegratedIdx(host, [host])).toEqual([1]);
    expect(orphanIntegratedIdx(host, [host, { ...mod, system: { installedOn: "другое" } }])).toEqual([1]);
  });
});

it("кнопка мода подписана по виду: штык — «Встроить штык», подствольник и ствол — «Встроить ствол» (QA 08.12)", () => {
  expect(INTEGRATE_UI.bayonet).toMatchObject({ btn: "🗡 Встроить штык", what: "Штык" });
  expect(INTEGRATE_UI.combi.btn).toBe("🔫 Встроить ствол");
  expect(INTEGRATE_UI.combi.what).toBe("Подствольник");
});

// task-f144 (Разобрать 08.12): остальные крепления подствольника и штык длинной винтовки — по книге.
describe("крепления подствольника и штыки по книге", () => {
  const melta = gun("basic", { weaponProps: [{ key: "combi" }], reload: "2" });
  it("Штык (Винтовка) — на винтовку, Штык (Дл. Винтовка) — на длинную (core стр. 207)", () => {
    const bay = name => ({ type: "weapon", id: "b", name, system: { weaponClass: "melee", meleeCategory: "Штык" } });
    const rifle = { weaponClass: "basic", weaponProps: [] }, longRifle = { weaponClass: "basic", weaponProps: [{ key: "longRifle" }] };
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay("Bayonet (Rifle) / Штык (Винтовка)"), [], rifle)).toBe(true);
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay("Bayonet (Rifle) / Штык (Винтовка)"), [], longRifle)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay("Bayonet (L. Rifle) / Штык (Дл. Винтовка)"), [], longRifle)).toBe(true);
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay("Power Bayonet (L. Rifle) / Силовой Штык (Дл. Винтовка)"), [], rifle)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.BAYONET, bay("Bayonet / Штык"), [], longRifle)).toBe(true);
  });
  it("Комбищит (стр. 226): подствольник на любой щит, стреляет винтовкой, −10 как атака щитом (Защитное)", () => {
    const shield = { weaponClass: "melee", shieldAP: 2, weaponProps: [{ key: "defensive" }] };
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], shield)).toBe(true);
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], { weaponClass: "melee", weaponProps: [] })).toBe(false);
    const p = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Мельта", "cs", null, { hostSys: shield });
    expect(p).toMatchObject({ fireClass: "basic", attackMod: -10 });
    expect(sysWithProfileFire({ weaponClass: "melee", attackBonus: 5 }, p)).toMatchObject({ weaponClass: "basic", attackBonus: -5 });
    expect(buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "М", "cs", null, { hostSys: { ...shield, weaponProps: [] } }).attackMod).toBe(0);
  });
  it("Спиральный Магазин (стр. 200): подствольник на магазин; Rld магазина не меньше ½ Rld подствольника", () => {
    const heavy = { weaponClass: "heavy", weaponProps: [] };
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], heavy)).toBe(false);
    expect(integrateGuestOk(INTEGRATE.COMBI, melta, [], heavy, { mount: "helical" })).toBe(true);
    const p = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Мельта", "hm", null, { hostSys: heavy, mount: "helical" });
    expect(p.helicalMount).toBe(true);
    expect(helicalReloadFloorAp({ system: { profiles: [p] } })).toBe(2);          // Rld 2 → ½ = 1 Полное = 2 ОД
    expect(helicalReloadFloorAp({ system: { profiles: [{ ...p, reload: "½" }] } })).toBe(1);
    expect(helicalReloadFloorAp({ system: { profiles: [{ ...p, helicalMount: false }] } })).toBe(0);
  });
  it("Спиральный Магазин, решение Сергея 08.12: Rld оружия = ½ Rld подствольника, но не ниже своего", () => {
    const host = r => ({ system: { profiles: [{ integrated: INTEGRATE.COMBI, helicalMount: true, reload: r }] } });
    expect(helicalReloadAp(host("4"), 6)).toBe(6);                 // винтовка Rld 3, подствольник Rld 4 → 3
    expect(helicalReloadAp(host("4"), 2)).toBe(4);                 // винтовка Rld 1, подствольник Rld 4 → 2
    expect(helicalReloadAp(host("3"), 1)).toBe(3);                 // Rld ½, подствольник Rld 3 → 1½
    expect(helicalReloadAp({ system: { profiles: [] } }, 2)).toBe(2); // без подствольника — своя Rld
  });
  it("подствольник на оружии один: второй (Комби + Спиральный Магазин) не ставится", () => {
    const p = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Мельта", "hm", null, { mount: "helical" });
    const host = { system: { profiles: [p] } };
    expect(otherUnderbarrel(host, "combiMod")).toBe("Комби-Мельта");
    expect(otherUnderbarrel(host, "hm")).toBe("");
  });
});

// К-Р3, Сергей 08.12 «Да, как в книге» (core стр. 171): «Один из стволов комби-болтера может быть заменен
// комби-подствольником, как если бы у него была модификация Комби, но оружие при этом теряет свойство Twin-Linked и
// второй магазин, а с настоящей модификацией Комби на него можно установить 2 комби-подствольника».
describe("Комби-Болтер: замена ствола и два подствольника (core стр. 171)", () => {
  const melta = gun("basic", { weaponProps: [{ key: "combi" }], reload: "2" });
  const bolter = (profiles = []) => ({ type: "weapon", id: "cb", name: "Combi-Bolter / Комби-Болтер",
    system: { weaponClass: "basic", weaponProps: [{ key: "tearing" }, { key: "twinLinked" }], profiles } });
  const swap = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Мельта", BARREL_SWAP, null, { hostSys: bolter().system });
  const viaMod = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Огнемёт", "combiMod", null, { hostSys: bolter().system });
  const helical = buildIntegratedProfile(INTEGRATE.COMBI, melta.system, "Комби-Плазма", "hm", null, { mount: "helical" });

  it("ствол меняется без мода — только у Комби-Болтера и один раз", () => {
    expect(isCombiBolter(bolter())).toBe(true);
    expect(isCombiBolter({ name: "Combi-Bolter / Комби-Болтер (Астартес)" })).toBe(true);
    expect(isCombiBolter({ name: "Storm Bolter / Шторм Болтер" })).toBe(false);
    expect(barrelSwapOk(bolter())).toBe(true);
    expect(barrelSwapOk(bolter([swap]))).toBe(false);
    expect(barrelSwapOk({ ...gun("basic"), name: "Лазган" })).toBe(false);
  });
  it("второй подствольник — только Комби-Болтеру: замена ствола + настоящий мод Комби", () => {
    expect(otherUnderbarrel(bolter([swap]), "combiMod")).toBe("");
    expect(otherUnderbarrel(bolter([viaMod]), BARREL_SWAP)).toBe("");
    expect(otherUnderbarrel(bolter([swap, viaMod]), "combi2")).toBe("Комби-Мельта");   // третьего нет
    expect(otherUnderbarrel(bolter([swap]), "hm", { mount: "helical" })).toBe("Комби-Мельта"); // Спиральный — не с подствольником
    expect(otherUnderbarrel(bolter([helical]), BARREL_SWAP)).toBe("Комби-Плазма");
    expect(otherUnderbarrel({ ...gun("basic"), name: "Лазган", system: { profiles: [viaMod] } }, "combi2")).toBe("Комби-Огнемёт");
  });
  it("со встроенным вместо ствола подствольником Twin-Linked снят (и второй магазин с ним); выстрел подствольником — без правки", () => {
    const actor = { id: "a", items: Object.assign([], { filter: () => [] }) };
    expect(getModEffects(actor, bolter([swap])).removeProps).toContain("twinLinked");
    expect(getModEffects(actor, bolter([viaMod])).removeProps).not.toContain("twinLinked");
    expect(getModEffects(actor, bolter([swap]), { profile: swap }).removeProps).not.toContain("twinLinked");
  });
  it("копия у нового владельца теряет заменённый ствол; тот же предмет (keepId) — нет", () => {
    expect(orphanIntegratedIdx(bolter([swap]), [])).toEqual([0]);
    expect(orphanIntegratedIdx(bolter([swap]), [], { keepBarrel: true })).toEqual([]);
  });
});

// QA R4 08.12: удалили лазган — моды «Штык» и «Комби» висели с installedOn на несуществующее оружие.
describe("моды на удалённом оружии", () => {
  it("висячие — только на оружии, которого нет нигде; ствол внутри Тандема/Древкопушки свои моды держит", () => {
    const items = [
      { id: "las", type: "weapon", system: { profiles: [{ integratedSource: { _id: "pis", system: { profiles: [{ tandemSource: { _id: "deep" } }] } } }] } },
      { id: "m1", type: "weaponMod", system: { installedOn: "gone" } },
      { id: "m2", type: "weaponMod", system: { installedOn: "las" } },
      { id: "m3", type: "weaponMod", system: { installedOn: "pis" } },
      { id: "m4", type: "weaponMod", system: { installedOn: "" } },
      { id: "m5", type: "weaponMod", system: { installedOn: "deep" } }];
    expect(danglingModIds(items)).toEqual(["m1"]);
  });
});
