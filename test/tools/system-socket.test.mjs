// test/tools/system-socket.test.mjs
//
// Живая проверка QA 29.11 (два клиента): в system.json не было "socket": true —
// Foundry не пересылает события system.warhammer-dbc между клиентами, весь gm-relay
// (combat/gm-relay.mjs) и прочие сокеты системы молча не доходили до ГМа.
import { describe, it, expect } from "vitest";
import fs from "node:fs";

describe("манифест системы", () => {
  it("socket: true — иначе игрок не может попросить ГМа записать в чужого актора", () => {
    const manifest = JSON.parse(fs.readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
    expect(manifest.socket).toBe(true);
  });
});
