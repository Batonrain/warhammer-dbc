// test/migrations/machine-immunities.test.mjs — ревью 01.12 п.3: группы иммунитетов
// Машины дописываются уже выданным копиям (настоящая Черта из пака).
import "../support/foundry-stub.mjs";
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { buildMachineContext, machineImmunitiesPatch, MACHINE_GROUP_IDS } from "../../module/migrations/machine-immunities.mjs";

const pack = packDocById("packs-src/traits", "a9uOuJE4oCOisx8d");
const ctx = buildMachineContext([pack]);
const flagMech = p => p["flags.warhammer-dbc.mechanics"];

describe("Иммунитеты Машины у старых копий", () => {
  it("образцы — две группы из пака", () => {
    expect(ctx.groups.map(g => g.id)).toEqual(MACHINE_GROUP_IDS);
  });
  it("старая копия (только AP) получает обе группы; повтор ничего не меняет", () => {
    const old = { type: "trait", name: "Machine / Машина (X)", flags: { "warhammer-dbc": { mechanics: [] } } };
    const patch = machineImmunitiesPatch(old, ctx);
    expect(flagMech(patch).map(g => g.id)).toEqual(MACHINE_GROUP_IDS);
    const again = { ...old, flags: { "warhammer-dbc": { mechanics: flagMech(patch) } } };
    expect(machineImmunitiesPatch(again, ctx)).toBeNull();
  });
  it("Бестиарий «Machine (4)» без ссылки — тоже; снятое ГМом через опору — не возвращается", () => {
    const b = { type: "trait", name: "Machine (4)", flags: { "warhammer-dbc": { mechanics: [],
      contentSync: { mechanicsBaseline: [{ id: "mchGrpBody5Kx8Wq" }] } } } };
    expect(flagMech(machineImmunitiesPatch(b, ctx)).map(g => g.id)).toEqual(["mchGrpPoison7Lq2"]);
  });
  it("Machine Spirit Thief и прочее — не трогается", () => {
    expect(machineImmunitiesPatch({ type: "trait", name: "Machine Spirit Thief / Вор Духов Машины", flags: {} }, ctx)).toBeNull();
  });
  it("миграция подключена на загрузке мира", () => {
    const src = fs.readFileSync("warhammer-dbc.mjs", "utf8");
    expect(src).toMatch(/key: "machineImmunitiesVersion"/);
    expect(src).toMatch(/game\.settings\.register\("warhammer-dbc", "machineImmunitiesVersion"/);
  });
});
