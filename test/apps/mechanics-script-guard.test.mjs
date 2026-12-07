// test/apps/mechanics-script-guard.test.mjs
//
// Аудит 18 (05.12): правка Механики чужого предмета идёт к ГМу по сокету
// (warhammer-dbc.mjs, action "itemMechanics"). Код записи «Код» исполняется у
// владельца (при выдаче — scriptOnGrant, или его кнопкой), поэтому не-владелец
// не может его добавить, поменять или удалить; остальные записи правит как раньше.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { scriptEntriesChanged } from "../../module/apps/mechanics.mjs";

const script = (id, code, extra = {}) => ({ id, kind: "script", code, ...extra });
const groups = (...entries) => [{ id: "g", operator: "AND", entries }];
const nested = inner => groups({ id: "sub", kind: "group", group: { operator: "OR", entries: [inner] } });

describe("scriptEntriesChanged", () => {
  const base = groups(script("s1", "return 1;"), { id: "c", kind: "capability", capabilityKey: "a" });
  it("правка не-кодовых записей и полей «Код» вне исполняемого — пропускается", () => {
    const after = groups({ ...script("s1", "return 1;"), label: "новая подпись", capabilityCostAmount: 3 },
      { id: "c", kind: "capability", capabilityKey: "b" });
    expect(scriptEntriesChanged(base, after)).toBe(false);
  });
  it("код, запуск при выдаче, новая и удалённая запись — ловятся", () => {
    expect(scriptEntriesChanged(base, groups(script("s1", "game.users.contents")))).toBe(true);
    expect(scriptEntriesChanged(base, groups(script("s1", "return 1;", { scriptOnGrant: true }),
      { id: "c", kind: "capability" }))).toBe(true);
    expect(scriptEntriesChanged(base, groups(script("s1", "return 1;"), script("s2", "x")))).toBe(true);
    expect(scriptEntriesChanged(base, groups({ id: "c", kind: "capability" }))).toBe(true);
  });
  it("запись «Код» во вложенной подгруппе тоже проверяется", () => {
    expect(scriptEntriesChanged(nested(script("s", "a")), nested(script("s", "b")))).toBe(true);
    expect(scriptEntriesChanged(nested(script("s", "a")), nested(script("s", "a")))).toBe(false);
  });
});
