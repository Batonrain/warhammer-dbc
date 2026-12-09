// test/combat/nooscan-detect.test.mjs
//
// Справка Аудита «Ноосферное Сканирование», часть 2 (core стр. 368, 384, 148):
// кнопка «📡 Засечь» в карточке чужого Техночуда, Инфо Парирование через ГМа.

import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { nooscanCardSection } from "../../module/combat/nooscan-detect.mjs";
import { checkTargetWrite } from "../../module/combat/gm-relay.mjs";

describe("блок «Засечь» в карточке активации", () => {
  it("несёт активатора, чудо, Шёпот, Призрак и потраченную ⚡ — их читает обработчик", () => {
    const html = nooscanCardSection({ activatorUuid: "Actor.a", itemId: "abcdefghijklmnop", itemName: "Numerica Curse",
      discipline: "nootheurgy", whisper: 2, ghost: 1, energySpent: 3 });
    const btn = html.match(/<button class="wh-nooscan-detect-btn"[^>]*>/s)[0];
    expect(btn).toMatch(/data-activator-uuid="Actor\.a"/);
    expect(btn).toMatch(/data-item-id="abcdefghijklmnop"/);
    expect(btn).toMatch(/data-whisper="2"/);
    expect(btn).toMatch(/data-ghost="1"/);
    expect(btn).toMatch(/data-open="0"/);
    expect(btn).toMatch(/data-energy="3"/);
    expect(html).toMatch(/Инфо Шёпот/);
    expect(html).toMatch(/Цифровой Призрак/);
  });
  it("Вокс Печать — открытый канал: засекается без теста, Шёпот не показывается", () => {
    const html = nooscanCardSection({ itemName: "Vox Seal", open: true, whisper: 2 });
    expect(html).toMatch(/data-open="1"/);
    expect(html).toMatch(/автоматически/);
    expect(html).not.toMatch(/Инфо Шёпот/);
  });
  it("активация чуда кладёт блок в карточку, Шёпот ставит и снимает метку", () => {
    const src = fs.readFileSync("module/sheets/tabs/tech.mjs", "utf8");
    expect(src).toMatch(/nooscanCardSection\(\{/);
    expect(src).toMatch(/setFlag\("warhammer-dbc", INFO_WHISPER_FLAG/);
    expect(src).toMatch(/unsetFlag\("warhammer-dbc", INFO_WHISPER_FLAG\)/);
    expect(src).toMatch(/imperativeSection, nooscanSection,/);
    // Сканирование с листа — область nooscan (Преимущество Инфо Бдения) и Успехи в метку.
    expect(src).toMatch(/noosphere: true, nooscan: true/);
    expect(src).toMatch(/markUnseenDetectedUntilNextTurn\(actor, r\.deg, \{ nooscan: true \}\)/);
    expect(fs.readFileSync("module/hooks.mjs", "utf8")).toMatch(/\.wh-nooscan-detect-btn, \.wh-info-parry-btn/);
  });
});

describe("Инфо Парирование через ГМа (infoParryCancel)", () => {
  const parrier = (...names) => ({ uuid: "Actor.p", items: names.map(n => ({ type: "techPower", name: n, system: {} })) });
  const ctx = initiator => ({ initiatorOwned: true, initiator });
  const op = (o = {}) => ({ kind: "infoParryCancel", refundEnergy: 2, leech: 0, itemId: "", ...o });
  it("пропускает парирующего; Пиявку — только с Инфо Пиявкой", () => {
    expect(checkTargetWrite(op(), ctx(parrier("Info Parry / Инфо Парирование"))).ok).toBe(true);
    expect(checkTargetWrite(op({ leech: 1 }), ctx(parrier("Info Parry / Инфо Парирование"))).ok).toBe(false);
    expect(checkTargetWrite(op({ leech: 2 }), ctx(parrier("Info Parry / Инфо Парирование", "Info Leech / Инфо Пиявка"))).ok).toBe(true);
  });
  it("отказ: нет Парирования, ⚡ вне 0…30, ⚙ больше 2, кривой id, лишние поля", () => {
    const p = parrier("Info Parry / Инфо Парирование", "Info Leech / Инфо Пиявка");
    expect(checkTargetWrite(op(), ctx(parrier())).ok).toBe(false);
    expect(checkTargetWrite(op({ refundEnergy: 31 }), ctx(p)).ok).toBe(false);
    expect(checkTargetWrite(op({ leech: 3 }), ctx(p)).ok).toBe(false);
    expect(checkTargetWrite(op({ itemId: "short" }), ctx(p)).ok).toBe(false);
    expect(checkTargetWrite(op({ extra: 1 }), ctx(p)).ok).toBe(false);
  });
});

import { performTargetWrite } from "../../module/combat/gm-relay.mjs";

describe("Инфо Парирование: запись на активатора (ревью 01.12 п.3–5, 8)", () => {
  const activator = ({ energy = 2, max = 5, cog = 1, fatigue = 0, item = null, parried = [] } = {}) => {
    const flags = { "warhammer-dbc": { parriedActivations: parried } };
    const a = {
      uuid: "Actor.act", flags,
      system: { energy: { value: energy, max }, cognition: { value: cog, max: 10 }, fatigue: { value: fatigue } },
      items: { get: id => (item && item.id === id ? item : null) },
      getFlag: (s, k) => flags[s]?.[k],
      updates: [],
      async update(u) {
        this.updates.push(u);
        for (const [k, v] of Object.entries(u)) {
          if (k.startsWith("flags.warhammer-dbc.")) flags["warhammer-dbc"][k.slice(20)] = v;
          else { const p = k.split("."); let o = this; for (const s of p.slice(0, -1)) o = o[s]; o[p.at(-1)] = v; }
        }
      }
    };
    return a;
  };
  const timedItem = () => {
    const it = { id: "abcdefghijklmnop", type: "techPower", system: { sustained: false }, flags: { "warhammer-dbc": { psyTimed: { unit: "round" } } },
      unset: [], async unsetFlag(s, k) { this.unset.push(k); delete this.flags[s][k]; }, async update() {}, effects: [] };
    return it;
  };
  const op = (o = {}) => ({ kind: "infoParryCancel", refundEnergy: 3, refundFatigue: 0, leech: 0, itemId: "", activationId: "act1", ...o });

  it("⚡ назад не выше потолка, ⚙ Пиявки не ниже 0, Усталость снимается", async () => {
    const a = activator({ energy: 4, max: 5, cog: 1, fatigue: 3 });
    await performTargetWrite(a, op({ leech: 2, refundFatigue: 2 }));
    expect(a.system.energy.value).toBe(5);
    expect(a.system.cognition.value).toBe(0);
    expect(a.system.fatigue.value).toBe(1);
  });
  it("чудо со сроком без Процесса гаснет", async () => {
    const it = timedItem();
    await performTargetWrite(activator({ item: it }), op({ itemId: it.id }));
    expect(it.unset).toContain("psyTimed");
  });
  it("одна активация — одна отмена: вторая запись ничего не делает, ГМ-проверка отказывает", async () => {
    const a = activator({ energy: 0, max: 10 });
    await performTargetWrite(a, op());
    expect(a.system.energy.value).toBe(3);
    await performTargetWrite(a, op());
    expect(a.system.energy.value).toBe(3);
    const parrier = { uuid: "Actor.p", items: [{ type: "techPower", name: "Info Parry / Инфо Парирование", system: {} }] };
    expect(checkTargetWrite(op(), { initiatorOwned: true, initiator: parrier, target: a }).ok).toBe(false);
  });
});
