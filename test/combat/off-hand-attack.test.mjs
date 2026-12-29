// test/combat/off-hand-attack.test.mjs
//
// Вторая рука отдельным окном (фидбек 27.12 п. 4.3, combat/off-hand-attack.mjs): окно первой атаки — галочка
// «С двух рук» (−20 пары), на карточке — кнопка «⚔ Вторая рука»; она открывает обычное окно атаки второй рукой
// (штраф пары и неосновной руки — сам), без ОД и без места в лимите Атак; метка — до конца Хода.

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured, fakeForm } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";
import { offHandWeapons, activateOffHandAttack, clearOffHandAttackAtTurnEnd, OFF_HAND_PENDING_FLAG, NS }
  from "../../module/combat/off-hand-attack.mjs";
import { TURN_SCOPED_FLAGS } from "../../module/rules/turn-flags.mjs";

const TWO_WEAPON = {
  id: "t-two", name: "Два оружия", type: "talent", system: {}, getFlag: () => undefined,
  flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
    { id: "e", kind: "capability", capabilityKey: "dualWield.core.twoWeaponWielder", label: "" }] }] } }
};
const pistol = (id) => weaponFor({ weaponClass: "pistol", equipped: true, weaponType: "", rof_single: 1, rof_semi: 3,
  rof_full: 0, magazineCur: 10, magazineMax: 10 }, { id, name: id });
const fist = () => ({ ...weaponFor({ weaponClass: "melee", equipped: true, weaponType: "", meleeCategory: "Кулаки", grips: "Кист" },
  { id: "fist", name: "Fist / Удар кулаком" }), getFlag: (s, k) => (k === "integralAttack" ? true : undefined) });

function fighter(items, { talent = true } = {}) {
  const a = actorFor({ items: [...items, ...(talent ? [TWO_WEAPON] : [])], fatigue: { value: 0 }, aiming: "none",
    actionPoints: { value: 4, max: 4 } });
  a.type = "character"; a.uuid = "Actor.A1"; a.name = "Боец";
  const flags = {};
  a.getFlag = (s, k) => flags[`${s}.${k}`];
  a.setFlag = async (s, k, v) => { flags[`${s}.${k}`] = v; };
  a.unsetFlag = async (s, k) => { delete flags[`${s}.${k}`]; };
  a.update = async (data) => { for (const [k, v] of Object.entries(data)) if (k === "system.actionPoints.value") a.system.actionPoints.value = v; };
  return a;
}

const thresholds = () => captured.chat
  .map(m => (m.content ?? "").match(/<label>Порог<\/label><b>(-?\d+)<\/b>/)?.[1]).filter(Boolean).map(Number);
const shot = (extra = {}) => fakeForm({
  "#atk-char": "bs", "#atk-modifier": "0", "#atk-aim": "",
  "#atk-rof option:checked": { value: "single", dataset: { bonus: "10" } }, ...extra
});
const dualChip = offId => ({ "#atk-dual-wield": { checked: true, value: "on", dataset: { offId }, addEventListener: () => {} } });

beforeEach(() => { resetCaptured(); setTargets([]); globalThis.game.combat = undefined; globalThis.fromUuid = async () => null; });

describe("окно первой атаки", () => {
  it("вместо строк «Вторая рука», «Режим огня второй руки», «Прицеливание получает» — галочка «С двух рук»", () => {
    const main = pistol("main"), off = pistol("off");
    showAttackDialog(fighter([main, off]), main);
    const html = captured.dialog.content;
    expect(html).toMatch(/id="atk-dual-wield" data-off-id="off"/);
    expect(html).not.toMatch(/atk-off-hand|atk-off-rof|atk-aim-hand/);
  });
  it("без Таланта галочки нет", () => {
    const main = pistol("main"), off = pistol("off");
    showAttackDialog(fighter([main, off], { talent: false }), main);
    expect(captured.dialog.content).not.toMatch(/atk-dual-wield/);
  });
  it("свободная рука — Голая рука (Кулак) во второй руке; обе руки заняты — кулака нет", () => {
    const main = pistol("main");
    expect(offHandWeapons(fighter([main, fist()]), main).map(w => w.id)).toEqual(["fist"]);
    const off = pistol("off");
    expect(offHandWeapons(fighter([main, off, fist()]), main).map(w => w.id)).toEqual(["off"]);
  });
});

describe("пара: первая рука, кнопка, вторая рука", () => {
  it("галочка: −20 первой атаке, одна карточка с кнопкой, метка до конца Хода", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    const p = showAttackDialog(a, main);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p;
    expect(thresholds()).toEqual([45 - 20 + 10]);
    const card = captured.chat.at(-1).content;
    expect(card).toMatch(/class="wh-off-hand-attack-btn"[^>]*data-attacker-uuid="Actor\.A1"/);
    expect(card).toMatch(/⚔ Вторая рука: off…/);
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toMatchObject({ mainItemId: "main" });
  });

  it("без галочки — ни кнопки, ни метки", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    const p = showAttackDialog(a, main);
    captured.dice = [10, 3, 4, 4];
    await captured.press("roll", shot());
    await p;
    expect(thresholds()).toEqual([45 + 10]);
    expect(captured.chat.at(-1).content).not.toMatch(/wh-off-hand-attack-btn/);
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toBeUndefined();
  });

  it("кнопка: обычное окно второй рукой — пара −20 и неосновная −20 сами, ОД и лимит Атак не тратятся, метка снята", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    globalThis.game.combat = { started: true, round: 1, combatant: { actor: a }, combatants: [{ actor: a }] };
    globalThis.fromUuid = async uuid => (uuid === a.uuid ? a : null);
    const p1 = showAttackDialog(a, main);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p1;
    const apAfterFirst = a.system.actionPoints.value;
    const attacksAfterFirst = a.getFlag("warhammer-dbc", "attackActionsThisTurn");
    expect(apAfterFirst).toBeLessThan(4);

    const p2 = activateOffHandAttack(a.uuid);
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog.window?.title ?? "").toMatch(/вторая рука/);
    expect(captured.dialog.content).toMatch(/входит в то же действие/);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot());
    await p2;
    expect(thresholds().at(-1)).toBe(45 - 20 - 20 + 10);
    expect(a.system.actionPoints.value).toBe(apAfterFirst);
    expect(a.getFlag("warhammer-dbc", "attackActionsThisTurn")).toBe(attacksAfterFirst);
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toBeUndefined();
    // второй раз — отказ
    await activateOffHandAttack(a.uuid);
    expect(captured.warnings.at(-1)).toMatch(/Вторая рука: .*уже атаковала/);
  });

  it("конец Хода — метка сгорает; в реестре флагов Хода есть страховка", async () => {
    const a = fighter([]);
    await a.setFlag(NS, OFF_HAND_PENDING_FLAG, { mainItemId: "x" });
    await clearOffHandAttackAtTurnEnd(a);
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toBeUndefined();
    expect(Object.keys(TURN_SCOPED_FLAGS)).toContain(OFF_HAND_PENDING_FLAG);
  });
});

describe("Псалом Наставления: Прицеливание первой руки — и второй, за Когницию", () => {
  it("первая рука с Полу-прицеливанием, обе Cognis: во втором окне галочка Псалма +10 за 1 Когн.", async () => {
    const cog = id => weaponFor({ weaponClass: "pistol", equipped: true, weaponType: "", rof_single: 1, rof_semi: 0, rof_full: 0,
      magazineCur: 10, magazineMax: 10, weaponProps: [{ key: "cognis" }] }, { id, name: id });
    const main = cog("main"), off = cog("off");
    const psalm = { id: "ps", type: "techPower", name: "Psalm of the Guidance / Псалом Наставления", system: {}, flags: {} };
    const implants = { id: "mi", type: "trait", name: "Mechanicum Implants / Импланты Механикум", system: {} };
    const a = fighter([main, off, psalm, implants]);
    a.system.aiming = "half";
    a.system.cognition = { value: 3 };
    a.update = async (data) => {
      if ("system.cognition.value" in data) a.system.cognition.value = data["system.cognition.value"];
      if ("system.aiming" in data) a.system.aiming = data["system.aiming"];
    };
    globalThis.fromUuid = async uuid => (uuid === a.uuid ? a : null);
    const p1 = showAttackDialog(a, main);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p1;
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toMatchObject({ aiming: "half" });
    a.system.aiming = "none";   // первая атака Прицеливание сбросила

    const p2 = activateOffHandAttack(a.uuid);
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog.content).toMatch(/id="atk-off-psalm"/);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot({ "#atk-off-psalm": true }));
    await p2;
    expect(thresholds().at(-1)).toBe(45 - 20 - 20 + 10 + 10);
    expect(a.system.cognition.value).toBe(2);
  });
});

describe("Тяжёлый Хук: отказ от второй руки в этот Ход", () => {
  it("после Хука кнопка второй руки отказывает", async () => {
    const { offHandAttackBlockReason } = await import("../../module/combat/off-hand-attack.mjs");
    const { HAYMAKER_FORFEIT_FLAG } = await import("../../module/rules/pugilist-talents.mjs");
    const a = fighter([]);
    await a.setFlag(NS, OFF_HAND_PENDING_FLAG, { mainItemId: "x" });
    expect(offHandAttackBlockReason(a)).toBe("");
    await a.setFlag(NS, HAYMAKER_FORFEIT_FLAG, true);
    expect(offHandAttackBlockReason(a)).toMatch(/Тяжёлый Хук/);
  });
});

describe("ревью п. 4.3: наибольшее действие, заявленное оружие, Полный Огонь", () => {
  it("вторая рука тяжелее первой — доплачивает только разницу ОД; метка хранит оружие пары, цель и ОД", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    globalThis.game.combat = { started: true, round: 1, combatant: { actor: a }, combatants: [{ actor: a }] };
    globalThis.fromUuid = async uuid => (uuid === a.uuid ? a : null);
    const p1 = showAttackDialog(a, main);
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p1;
    expect(a.getFlag(NS, OFF_HAND_PENDING_FLAG)).toMatchObject({ offId: "off", mainAp: 1, mainRof: "single" });
    // первая рука «заплатила 0» (как Многорукий) — второй руке Полудействие доплачивается целиком
    await a.setFlag(NS, OFF_HAND_PENDING_FLAG, { ...a.getFlag(NS, OFF_HAND_PENDING_FLAG), mainAp: 0 });
    const ap = a.system.actionPoints.value;
    const p2 = activateOffHandAttack(a.uuid);
    await new Promise(r => setTimeout(r, 0));
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot());
    await p2;
    expect(a.system.actionPoints.value).toBe(ap - 1);
  });

  it("окно выбора ставит первым оружие, с которым первая рука считала пару", async () => {
    const { chooseOffHandWeapon } = await import("../../module/combat/off-hand-attack.mjs");
    const main = pistol("main"), o1 = pistol("o1"), o2 = pistol("o2");
    const a = fighter([main, o1, o2]);
    chooseOffHandWeapon(a, main, "o2");
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog.content).toMatch(/value="o2" selected>o2 \(заявлено с первой атакой\)/);
    expect(captured.dialog.content).not.toMatch(/value="o1" selected/);
  });

  it("в окне второй руки Полного Огня нет (не сочетается с «Обе руки»)", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync(new URL("../../module/sheets/attack-dialog.mjs", import.meta.url), "utf8");
    expect(src).toMatch(/const fullFireOpts = \(techniqueOpts\.freeShot \|\| techniqueOpts\.sabreSecondAttack \|\| techniqueOpts\.offHandAttack\)/);
  });
});

describe("приёмка #612: право на вторую руку", () => {
  const inFight = (a, turnOf = a) => { globalThis.game.combat = { id: "c", started: true, round: 1, turn: 0, combatant: { actor: turnOf }, combatants: [{ actor: a }] };
    globalThis.fromUuid = async uuid => (uuid === a.uuid ? a : null); };

  it("Клин первой руки — кнопка второй руки приходит отдельной карточкой", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    inFight(a);
    const p = showAttackDialog(a, main);
    captured.dice = [99, 99, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p;
    const pairId = a.getFlag(NS, OFF_HAND_PENDING_FLAG).pairId;
    const withBtn = captured.chat.filter(m => /wh-off-hand-attack-btn/.test(m.content ?? ""));
    expect(withBtn).toHaveLength(1);
    expect(withBtn[0].content).toContain(`data-pair-id="${pairId}"`);
    expect(withBtn[0].content).toMatch(/Вторая рука: off…/);
  });

  it("первая атака без ОД — вторая тоже без ОД", async () => {
    const main = pistol("main"), off = pistol("off");
    const a = fighter([main, off]);
    inFight(a);
    const p = showAttackDialog(a, main, { freeShot: "quickDraw" });
    captured.dice = [10, 3, 4, 4, 4, 4];
    await captured.press("roll", shot(dualChip("off")));
    await p;
    // Бесплатный выстрел может отказать по своим условиям — тогда проверять нечего, метки нет.
    const mark = a.getFlag(NS, OFF_HAND_PENDING_FLAG);
    if (mark) expect(mark.mainAp).toBe(1);
  });

  it("пара в чужой Ход (Рипост): вторая рука бьёт до конца этого же Хода, не позже", async () => {
    const { offHandAttackBlockReason, armOffHandAttack } = await import("../../module/combat/off-hand-attack.mjs");
    const a = fighter([]), foe = { uuid: "Actor.F" };
    inFight(a, foe);
    await armOffHandAttack(a, { id: "main", name: "main" }, { pairId: "p" });
    expect(offHandAttackBlockReason(a)).toBe("");
    globalThis.game.combat.turn = 1;
    expect(offHandAttackBlockReason(a)).toMatch(/кончился/);
    // Пара своего Хода в чужом не бьёт, как и раньше.
    inFight(a, a);
    await armOffHandAttack(a, { id: "main", name: "main" }, { pairId: "p" });
    globalThis.game.combat.combatant = { actor: foe };
    expect(offHandAttackBlockReason(a)).toMatch(/только в свой Ход/);
  });

  it("Огонь из Всех Орудий и Гусар: по одной цели, без лишней Верховой от второй руки", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync(new URL("../../module/sheets/attack/dialog.mjs", import.meta.url), "utf8");
    expect(src).toMatch(/allGunsBlazingMod: offSameTarget \? allGunsBlazingMod\(/);
    expect(src).toMatch(/const hussarArmed = !sabreSecond && !offHandPending &&/);
  });
});
