// test/rules/runic-weave-status.test.mjs — строка вязи на вкладке «Снаряжение» (core стр. 433–434).
import { describe, it, expect } from "vitest";
import { runicWeaveStatus } from "../../module/rules/runic-weave-status.mjs";

function actorWith(items, system = {}) {
  const actor = { system, items: null };
  const list = items.map(i => ({ ...i, parent: actor }));
  list.get = id => list.find(i => i.id === id) ?? null;
  actor.items = list;
  return list;
}
const weave = (id, sys = {}, extra = {}) => ({ id, type: "runicWeave", name: extra.name ?? "Белый Шум", system: { installedOnType: "carrier", installedOn: "", wornPosition: "", active: false, exposed: false, ...sys }, flags: extra.flags ?? {} });
const armor = { id: "arm", type: "armor", name: "Флак", system: { equipped: true, body: 4 } };
const holder = { id: "hold", type: "armorMod", name: "Загадка Маата", system: { runicWeaveSlots: 2 } };
const on = () => true, off = () => false;

describe("статус рунической вязи на листе", () => {
  it("не нанесена — подсказывает выбрать носитель", () => {
    const [w] = actorWith([weave("w1")]);
    expect(runicWeaveStatus(w)).toMatchObject({ ok: false, key: "none" });
  });
  it("на надетой броне — действует; броня снята — нет", () => {
    const [w] = actorWith([weave("w1", { installedOn: "arm" }), armor]);
    expect(runicWeaveStatus(w, { hostActive: on })).toMatchObject({ ok: true, key: "ok" });
    expect(runicWeaveStatus(w, { hostActive: off })).toMatchObject({ ok: false, key: "host-off" });
  });
  it("две вязи на одном предмете — внешняя перекрыта внутренней", () => {
    const [outer, inner] = actorWith([
      weave("w1", { installedOn: "arm", wornPosition: "outer" }),
      weave("w2", { installedOn: "arm", wornPosition: "inner" }), armor]);
    expect(runicWeaveStatus(outer, { hostActive: on }).key).toBe("overridden");
    expect(runicWeaveStatus(inner, { hostActive: on }).ok).toBe(true);
  });
  it("внешняя вязь на броне с потерей AP повреждена", () => {
    const [w] = actorWith([weave("w1", { installedOn: "arm", wornPosition: "outer" }), armor], { armorCorrosion: { body: 1 } });
    expect(runicWeaveStatus(w, { hostActive: on }).key).toBe("damaged");
  });
  it("в держателе — по тумблеру", () => {
    const [w] = actorWith([weave("w1", { installedOn: "hold" }), holder]);
    expect(runicWeaveStatus(w, { hostActive: on }).key).toBe("holder-off");
    const [w2] = actorWith([weave("w1", { installedOn: "hold", active: true }), holder]);
    expect(runicWeaveStatus(w2, { hostActive: on }).ok).toBe(true);
  });
  it("Водная Гладь на виду не действует, Белый Шум галочку не читает", () => {
    const [g] = actorWith([weave("w1", { installedOn: "arm", exposed: true }, { name: "Водная Гладь" }), armor]);
    expect(runicWeaveStatus(g, { hostActive: on }).key).toBe("exposed");
    const [n] = actorWith([weave("w1", { installedOn: "arm", exposed: true }), armor]);
    expect(runicWeaveStatus(n, { hostActive: on }).ok).toBe(true);
  });
  it("выгоревшая, на технике, на помещении", () => {
    const [b] = actorWith([weave("w1", { installedOn: "arm" }, { flags: { "warhammer-dbc": { runeBurnedOut: true } } }), armor]);
    expect(runicWeaveStatus(b).key).toBe("burned");
    const [v] = actorWith([weave("w1", { installedOnType: "vehicle" })]);
    expect(runicWeaveStatus(v)).toMatchObject({ ok: true, key: "vehicle" });
    const [r] = actorWith([weave("w1", { installedOnType: "region" })]);
    expect(runicWeaveStatus(r)).toMatchObject({ ok: true, key: "region" });
  });
});
