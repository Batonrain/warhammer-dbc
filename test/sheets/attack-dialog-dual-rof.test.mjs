// test/sheets/attack-dialog-dual-rof.test.mjs
//
// Sahara task-f67c: «Обе руки» — бонус режима огня второй руки — её собственный, от режима основной не наследуется.
// С 27.12 (фидбек п. 4.3) вторая рука бьёт своим окном (combat/off-hand-attack.mjs): режим огня, Целеуказатель
// и прочее у неё свои по построению; тесты держат, что первая рука своё не передаёт.

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured, fakeForm } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";
import { activateOffHandAttack } from "../../module/combat/off-hand-attack.mjs";

const TWO_WEAPON = {
  id: "t-two", name: "Два оружия", type: "talent", system: {}, getFlag: () => undefined,
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
    { id: "e", kind: "capability", capabilityKey: "dualWield.core.twoWeaponWielder", label: "" }] }] } }
};

const pistol = (id, extra = {}) => weaponFor(
  { weaponClass: "pistol", equipped: true, weaponType: "", rof_single: 1, rof_semi: 3, rof_full: 0,
    magazineCur: 10, magazineMax: 10, ...extra }, { id, name: id });

const designator = (weaponId, effects) => ({
  id: `mod-${weaponId}`, type: "weaponMod", name: "Целеуказатель",
  system: { installedOn: weaponId, effects: { ...effects } }
});

function shooter(items) {
  const a = actorFor({ items: [...items, TWO_WEAPON], fatigue: { value: 0 }, aiming: "none",
    actionPoints: { value: 4, max: 4 } });
  a.type = "character";
  a.uuid = "Actor.A1"; a.name = "Стрелок";
  const flags = {};
  a.getFlag = (s, k) => flags[`${s}.${k}`];
  a.setFlag = async (s, k, v) => { flags[`${s}.${k}`] = v; };
  a.unsetFlag = async (s, k) => { delete flags[`${s}.${k}`]; };
  a.update = async () => {};
  return a;
}

const thresholds = () => captured.chat
  .map(m => (m.content ?? "").match(/<label>Порог<\/label><b>(-?\d+)<\/b>/)?.[1])
  .filter(Boolean).map(Number);
const form = (rof, bonus, extra = {}) => fakeForm({
  "#atk-char": "bs", "#atk-modifier": "0", "#atk-aim": "",
  "#atk-rof option:checked": { value: rof, dataset: { bonus: String(bonus) } }, ...extra
});

/** Первая рука с галочкой «С двух рук», затем вторая — кнопкой. Вернуть [основная, вторая]. */
async function pair(main, off, items, { mainRof, mainBonus, offRof, offBonus }) {
  const a = shooter(items);
  globalThis.fromUuid = async u => (u === a.uuid ? a : null);
  const p = showAttackDialog(a, main);
  captured.dice = [10, 3, 4, 4, 10, 3, 4, 4, 4, 4, 4, 4];
  await captured.press("roll", form(mainRof, mainBonus,
    { "#atk-dual-wield": { checked: true, value: "on", dataset: { offId: off.id }, addEventListener: () => {} } }));
  await p;
  const p2 = activateOffHandAttack(a.uuid);
  await new Promise(r => setTimeout(r, 0));
  captured.dice = [10, 3, 4, 4, 4, 4];
  await captured.press("roll", form(offRof, offBonus));
  await p2;
  return thresholds();
}

beforeEach(() => { resetCaptured(); setTargets([]); globalThis.game.combat = undefined; });

describe("«Обе руки»: режим огня второй руки — её собственный", () => {
  it("основная Короткая (0), вторая Одиночный (+10): по своему режиму каждая", async () => {
    const main = pistol("main"), off = pistol("off");
    const [m, o] = await pair(main, off, [main, off], { mainRof: "semi", mainBonus: 0, offRof: "single", offBonus: 10 });
    // BS 45 − 20 пара; вторая ещё −20 неосновная рука
    expect(m).toBe(45 - 20 + 0);
    expect(o).toBe(45 - 20 - 20 + 10);
  });

  it("Целеуказатель только на основном: его +5 короткой очереди второй руке не достаётся", async () => {
    const main = pistol("main"), off = pistol("off");
    const mod = designator("main", { rofSemiAttackMod: 5 });
    const [m, o] = await pair(main, off, [main, off, mod], { mainRof: "semi", mainBonus: 5, offRof: "semi", offBonus: 0 });
    expect(m).toBe(45 - 20 + 5);
    expect(o).toBe(45 - 20 - 20 + 0);
  });
});
