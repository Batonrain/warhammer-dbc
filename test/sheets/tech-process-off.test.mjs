// test/sheets/tech-process-off.test.mjs — «Отключить Процесс» из карточки начала Хода (макет UI п.1, 01.12).
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { disableTechProcess, processOffButtons } from "../../module/sheets/tabs/tech.mjs";

const power = (id, sustained, type = "techPower") => {
  const p = { id, name: `Чудо ${id}`, type, system: { sustained }, effects: [], updates: [],
    async update(d) { this.updates.push(d); if ("system.sustained" in d) this.system.sustained = d["system.sustained"]; },
    async updateEmbeddedDocuments() {} };
  return p;
};
const actorWith = items => ({ uuid: "Actor.p", items: { get: id => items.find(i => i.id === id) } });

describe("Отключить Процесс", () => {
  it("снимает Процесс у чуда в Процессах, как галочка листа", async () => {
    const p = power("a", true);
    expect(await disableTechProcess(actorWith([p]), "a")).toBe("Чудо a");
    expect(p.system.sustained).toBe(false);
  });
  it("не в Процессах, не Техночудо, нет такого — ничего", async () => {
    expect(await disableTechProcess(actorWith([power("b", false)]), "b")).toBe("");
    expect(await disableTechProcess(actorWith([power("c", true, "talent")]), "c")).toBe("");
    expect(await disableTechProcess(actorWith([]), "x")).toBe("");
  });
  it("по кнопке на каждое чудо в Процессах", () => {
    const html = processOffButtons({ uuid: "Actor.p" }, [power("a", true), power("b", true)], 3, p => (p.id === "a" ? 2 : 1));
    expect(html.match(/wh-tech-process-off-btn/g)).toHaveLength(2);
    expect(html).toContain('data-item-id="b"');
    expect(html).toContain('class="wh-process-shortfall" data-left="3"');
    expect(html).toContain("Осталось покрыть: <b>3</b>");
    expect(html).toContain('data-cost="2">⏻ Отключить «Чудо a» (2 ⚙)');
    expect(processOffButtons({ uuid: "Actor.p" }, [])).toBe("");
  });
});
