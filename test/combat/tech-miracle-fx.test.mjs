// test/combat/tech-miracle-fx.test.mjs — разовые эффекты Техночудес (пачка Ж).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { techMiracleHeal, isCompensationTarget } from "../../module/combat/tech-miracle-fx.mjs";

const item = name => ({ name, type: "techPower" });
describe("лечение Техночудес", () => {
  it("Санктус Обновление: Рана за нечётный Успех — 1→1, 2→1, 3→2, 5→3", () => {
    expect([1, 2, 3, 5].map(deg => techMiracleHeal(item("Sanctus Renewal / Санктус Обновление"), { deg }).amount)).toEqual([1, 1, 2, 3]);
  });
  it("Просангвина — I.b; Компенсация — Успехи, только машинам; Псалм — не больше I.b", () => {
    expect(techMiracleHeal(item("Prosanguine / Просангвина"), { deg: 3, ib: 4 })).toEqual({ who: "self", amount: 4 });
    expect(techMiracleHeal(item("Prayer of Compensation"), { deg: 3 })).toEqual({ who: "target", amount: 3, machineOnly: true });
    expect(techMiracleHeal(item("Psalm of Miraculous Healing"), { deg: 7, ib: 5 }).amount).toBe(5);
    expect(techMiracleHeal(item("EFM Speed"), { deg: 3 })).toBe(null);
  });
  it("цель Компенсации — с Machine, Mechanicum Implants или Латами Скитарии", () => {
    expect(isCompensationTarget({ items: [{ name: "Mechanicum Implants / Импланты Механикум" }] })).toBe(true);
    expect(isCompensationTarget({ items: [{ name: "Lasgun" }] })).toBe(false);
  });
});

import { vigilantEyeLine } from "../../module/combat/tech-miracle-fx.mjs";
describe("Псалом Бдительного Ока", () => {
  it("Раны, AP по локациям и щит цели", () => {
    // Форма настоящего актора: итоговый AP — system.absorption.armorOnly; system.armor — ручное поле (0).
    const t = { name: "Цель", system: { wounds: { value: 7, max: 12 }, armor: { head: 0, body: 0 },
      absorption: { armorOnly: { head: 4, body: 6 } } },
      items: [{ type: "forcefield", name: "Refractor", system: { shieldType: "dome", currentRating: 30 } },
        { type: "implant", name: "Рефрактор Механикум", system: { shield: { enabled: true, shieldType: "deflector", currentRating: 20 } } }] };
    const line = vigilantEyeLine(t);
    expect(line).toMatch(/Раны 7\/12/);
    expect(line).toMatch(/Торс 6/);
    expect(line).toMatch(/Refractor \(dome 30\)/);
    expect(line).toMatch(/Рефрактор Механикум \(deflector 20\)/);
    expect(vigilantEyeLine(null)).toMatch(/цель не выбрана/);
  });
});

import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";
describe("лечение Техночудом чужой цели через МИ (ревью пачки Ж)", () => {
  it("op techHeal: Раны 1…20, без лишних полей", () => {
    expect(checkTargetWrite({ kind: "techHeal", amount: 3 }, { initiatorOwned: true }).ok).toBe(true);
    expect(checkTargetWrite({ kind: "techHeal", amount: 0 }, { initiatorOwned: true }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "techHeal", amount: 3, extra: 1 }, { initiatorOwned: true }).ok).toBe(false);
    expect(checkTargetWrite({ kind: "techHeal", amount: 3 }, { initiatorOwned: false }).ok).toBe(false);
  });
});

// Аудит 25.12, «досчитать руками»: Эликсир Старца Альбуса (core стр. 380) — +30 I и Unnatural I (6),
// в начале каждого Хода −5 и −1.
import { applyTechMiracleFx, albusElixirTurnStart } from "../../module/combat/tech-miracle-fx.mjs";
describe("Эликсир Старца Альбуса", () => {
  const techpriest = () => {
    const effects = [];
    const mk = d => ({ ...d, id: `e${effects.length}`, getFlag: (s, k) => d.flags?.[s]?.[k] });
    const a = { name: "Техножрец", items: [], effects, system: { cognition: { value: 1, max: 9 } },
      update: async () => {},
      createEmbeddedDocuments: async (_t, list) => list.map(d => { const e = mk(d); effects.push(e); return e; }),
      deleteEmbeddedDocuments: async (_t, ids) => { for (const id of ids) effects.splice(effects.findIndex(e => e.id === id), 1); },
      updateEmbeddedDocuments: async (_t, list) => { for (const u of list) {
        const e = effects.find(x => x.id === u._id);
        e.system.changes = u["system.changes"]; e.flags["warhammer-dbc"].albusElixir = u["flags.warhammer-dbc.albusElixir"];
      } } };
    return a;
  };
  const vals = a => a.effects[0]?.system.changes.map(c => c.value);
  it("+30 I и +6 к I.b, каждый Ход −5/−1, на шестом снят", async () => {
    const a = techpriest();
    const lines = await applyTechMiracleFx(a, { name: "Elixir of Elder Albus / Эликсир", type: "techPower" });
    expect(lines[0]).toContain("уже в листе");
    expect(vals(a)).toEqual([30, 6]);
    await albusElixirTurnStart(a);
    expect(vals(a)).toEqual([25, 5]);
    for (let i = 0; i < 4; i++) await albusElixirTurnStart(a);
    expect(vals(a)).toEqual([5, 1]);
    await albusElixirTurnStart(a);
    expect(a.effects).toHaveLength(0);
  });
});

// Аудит 25.12, «досчитать руками»: Мозаика (core стр. 377) — кроме Расклинивания, Аблативная Броня,
// Реактивные Пластины и АР от Corrosive.
import { captured, fakeForm } from "../support/foundry-stub.mjs";
import { spentReactivePlates } from "../../module/combat/tech-miracle-fx.mjs";
describe("Псалом Недостающей Мозаики", () => {
  const patient = () => {
    const plate = { id: "p1", name: "Reactive Plates / Реактивные Пластины", system: { spent: true } };
    const a = { name: "Скитарий", isOwner: true, items: Object.assign([plate], { get: () => null }),
      system: { ablativeApShield: { value: 1, max: 4 }, armorCorrosion: { head: 0, body: 2 } }, upd: [], itemUpd: [],
      update: async p => { a.upd.push(p); }, updateEmbeddedDocuments: async (_t, l) => { a.itemUpd.push(...l); } };
    return a;
  };
  const run = async (a, pick) => {
    const p = applyTechMiracleFx(a, { name: "Psalm of the Missing Mosaic", type: "techPower" }, { targets: [a] });
    await new Promise(r => setTimeout(r, 0));
    const labels = captured.dialog.content;
    await captured.press("ok", fakeForm({ '[name="w"]': pick }));
    return { lines: await p, labels };
  };
  it("предлагает Аблативную Броню, пластины и АР; выбранное записывается", async () => {
    expect(spentReactivePlates(patient()).map(i => i.id)).toEqual(["p1"]);
    let a = patient();
    const { lines, labels } = await run(a, "ablative");
    expect(labels).toContain("Аблативная Броня: 1 → 4");
    expect(labels).toContain("Реактивные Пластины: вернуть 1");
    expect(labels).toContain("Corrosive");
    expect(a.upd).toEqual([{ "system.ablativeApShield.value": 4 }]);
    expect(lines[0]).toContain("восстановлена до 4");
    a = patient(); await run(a, "plates");
    expect(a.itemUpd).toEqual([{ _id: "p1", "system.spent": false }]);
    a = patient(); await run(a, "corrosion");
    expect(a.upd).toEqual([{ "system.armorCorrosion.head": 0, "system.armorCorrosion.body": 0 }]);
  });
});

// ЭФМ Стремительность (core стр. 379): полудействие на рукопашную/метательную атаку «даже если уже атаковал в Ход».
import { attackActionLimit } from "../../module/combat/attack-limit.mjs";
describe("ЭФМ Стремительность", () => {
  it("каждая активация — +1 ОД и +1 к лимиту Атак, только рукопашной и метательной", async () => {
    const flags = {};
    const a = { system: { actionPoints: { value: 0 }, wounds: {} }, items: [],
      getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; },
      update: async d => { a.system.actionPoints.value = d["system.actionPoints.value"] ?? a.system.actionPoints.value; } };
    const efm = item("EFM Celerity / ЭФМ Стремительность");
    await applyTechMiracleFx(a, efm);
    await applyTechMiracleFx(a, efm);
    expect(a.system.actionPoints.value).toBe(2);
    expect(attackActionLimit(a)).toBe(3);
    expect(attackActionLimit(a, { celerity: false })).toBe(1);
  });
});
