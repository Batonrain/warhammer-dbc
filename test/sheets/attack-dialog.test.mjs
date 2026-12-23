// test/sheets/attack-dialog.test.mjs
//
// Шаг 5.3: диалог атаки переезжает из листа в module/sheets/attack-dialog.mjs.
// Функции принимают актора, а не лист, поэтому проверяются без Foundry.
//
// Диалог сам ничего не считает про урон — он собирает выбор игрока (режим огня,
// прицел, ситуативные галочки, условные эффекты боеприпаса) в порог теста и
// отдаёт его конвейеру атаки. Проверяется ровно это: что попало в разметку, что
// вышло в порог и что дошло до карточки броска.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { captured, resetCaptured, fakeForm, checkbox } from "../support/foundry-stub.mjs";
import { atkField, atkOption, atkChoice, atkBox, atkReceipt } from "../support/attack-window.mjs";
import { actorFor, weaponFor, ammoFor, setTargets, char, traitFor } from "../support/combat-fixtures.mjs";
import { registerRuleSource, clearRuleSources, getRuleSources } from "../../module/rules/sources.mjs";
import { showAttackDialog, showAttackDialogNoWeapon } from "../../module/sheets/attack-dialog.mjs";

const DEFAULT_SOURCES = getRuleSources();

/** Актор-атакующий: диалог сбрасывает ему прицеливание, тест смотрит на запись. */
function attacker({ items = [], flags: initialFlags = {}, ...system } = {}) {
  const a = actorFor({ items, fatigue: { value: 0 }, aiming: "none", ...system });
  a.updates = [];
  a.update = async data => { a.updates.push(data); };
  // Флаги актора (wdbc-1rno.5, Aim Focus): не общий стенд для ВСЕХ флагов —
  // только то, что уже прочитано через actor.getFlag?.(...) (attack-dialog.mjs
  // всегда опционально цепочит именно из-за таких урезанных акторов).
  const flagStore = { ...initialFlags };
  a.getFlag = (scope, key) => flagStore[`${scope}.${key}`];
  a.setFlag = async (scope, key, value) => { flagStore[`${scope}.${key}`] = value; };
  a.unsetFlag = async (scope, key) => { delete flagStore[`${scope}.${key}`]; };
  return a;
}

/** Число, с которым окно открылось, — то самое, что видит игрок. */
function dialogThreshold() {
  const m = (captured.dialog?.content ?? "").match(/id="atk-total-display">(-?\d+)</);
  return m ? Number(m[1]) : null;
}

/** Порог, напечатанный в карточке броска. */
function thresholdInCard() {
  const m = (captured.chat.at(-1)?.content ?? "").match(/<label>Порог<\/label><b>(-?\d+)<\/b>/);
  return m ? Number(m[1]) : null;
}

/** Форма открытого окна с полями по умолчанию — то, что вернёт button.form. */
function attackForm(fields = {}, checks = {}) {
  return fakeForm({ "#atk-char": "bs", "#atk-modifier": "0", "#atk-aim": "", ...fields }, checks);
}

/** Нажать «Бросок!» с заданными полями и галочками. */
async function pressRoll(promise, fields = {}, checks = {}) {
  await captured.press("roll", attackForm(fields, checks));
  return promise;
}

/** Узел окна, который стрингует запись в textContent — как настоящий DOM. */
function textNode() {
  let text = "";
  return {
    get textContent() { return text; },
    set textContent(v) { text = String(v); },
    style: {}, classList: { add: () => {}, remove: () => {} }
  };
}

/** Тот же приём, но для innerHTML — построчная разбивка порога пишет в него. */
function htmlNode() {
  let html = "";
  return { get innerHTML() { return html; }, set innerHTML(v) { html = String(v); } };
}

/** Сумма всех <b>±N</b> в HTML построчной разбивки — должна равняться итогу. */
function sumBreakdown(html) {
  return [...html.matchAll(/<b>([+−±]\d+)<\/b>/g)].reduce((n, m) => n + Number(m[1].replace("−", "-").replace("±", "")), 0);
}

beforeEach(() => {
  resetCaptured();
  setTargets([]);
  captured.dice = [23, 6];
});

afterEach(() => {
  clearRuleSources();
  for (const [key, fn] of DEFAULT_SOURCES) registerRuleSource(key, fn);
});

describe("разметка диалога: стрелковое оружие", () => {
  it("режимы огня строятся по скорострельности оружия", () => {
    const weapon = weaponFor({ rof_single: 1, rof_semi: 2, rof_full: 0 });
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const html = captured.dialog.content;

    expect(atkChoice("atk-rof", "single")).toBe("Одиночный выстрел +10");
    expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. ±0");
    expect(atkOption("atk-rof", "full")).toBe("");            // rof_full = 0
    expect(atkChoice("atk-rof", "suppressionSemi")).toBe("Подавление полуавтоматом, 2 выстр. −20 | Цели проходят тест на Подавление с −10");
    expect(atkOption("atk-rof", "suppression")).toBe("");     // rof_full = 0

    expect(html).not.toContain("Натиск");                     // это рукопашная База
  });

  it("блок дистанций считает дальность с учётом боеприпаса", () => {
    const ammo   = ammoFor({ rangeMultiplier: 0.5, rangeMod: 10 });
    const weapon = weaponFor({ range: 100, loadedAmmoId: ammo.id });
    showAttackDialog(attacker({ items: [weapon, ammo] }), weapon);

    // 100 × 0,5 + 10 = 60м; половина боевой дистанции — 30м.
    expect(captured.dialog.content).toContain("RNG 100 м ×0.5 +10 м = 60 м");
    expect(atkChoice("atk-distance", "combat")).toBe("Боевая, 30–60 м ±0");
  });

  it("показывает заряженный боеприпас и магазин", () => {
    const ammo   = ammoFor({}, { name: "Разрывные" });
    const weapon = weaponFor({ magazineCur: 6, magazineMax: 24, loadedAmmoId: ammo.id });
    showAttackDialog(attacker({ items: [weapon, ammo] }), weapon);

    expect(captured.dialog.content).toContain("Разрывные");
    expect(captured.dialog.content).toContain("Магазин: <b>6/24</b>");
  });

  it("порог складывает характеристику, бонус оружия, боеприпас и прицеливание", () => {
    const ammo   = ammoFor({ attackMod: 5 });
    const weapon = weaponFor({ attackBonus: 10, loadedAmmoId: ammo.id });
    showAttackDialog(attacker({ items: [weapon, ammo], aiming: "full" }), weapon);

    expect(dialogThreshold()).toBe(80);        // BS 45 + 10 + 5 + прицел 20
  });

  it("Неточное оружие не даёт бонуса за прицеливание", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "inaccurate" }] });
    showAttackDialog(attacker({ items: [weapon], aiming: "full" }), weapon);

    expect(dialogThreshold()).toBe(45);
  });
});

describe("Импульсное: удвоение бонуса очереди, если стрелок не двигался в этом Ходу", () => {
  const impulseWeapon = () =>
    weaponFor({ rof_semi: 2, rof_full: 4, weaponProps: [{ key: "impulse", rating: 0, rating2: 0 }] });

  it("нет flags.warhammer-dbc.movedThisTurn (не двигался) — бонус удвоен: +20/+10", () => {
    showAttackDialog(attacker({ items: [impulseWeapon()] }), impulseWeapon());
    expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. +20 | Импульсное, не двигались +20");
    expect(atkChoice("atk-rof", "full")).toBe("Длинная очередь, 4 выстр. +10 | Импульсное, не двигались +20 | Длинная очередь −10");
  });

  it("movedThisTurn стоит (двигался) — обычный бонус: +10/±0", () => {
    const actor = attacker({ items: [impulseWeapon()] });
    actor.getFlag = (scope, key) => (key === "movedThisTurn" ? true : undefined);
    showAttackDialog(actor, impulseWeapon());
    const html = captured.dialog.content;
    expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. +10 | Импульсное +10");
    expect(atkChoice("atk-rof", "full")).toBe("Длинная очередь, 4 выстр. ±0 | Импульсное +10 | Длинная очередь −10");
    expect(html).not.toContain("не двигались");
  });

  it("без Импульсного — движение стрелка ни на что не влияет", () => {
    const weapon = weaponFor({ rof_semi: 2, rof_full: 4 });
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const html = captured.dialog.content;
    expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. ±0");
    expect(html).not.toContain("не двигались");
  });
});

describe("разметка диалога: рукопашное оружие", () => {
  const sword = (system = {}, opts = {}) =>
    weaponFor({ weaponClass: "melee", damage: "1d10+3", rof_single: 0, ...system },
              { name: "Цепной меч", ...opts });

  it("режимы рукопашной вместо очередей, без дистанций и магазина", () => {
    const weapon = sword();
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const html = captured.dialog.content;

    expect(html).toContain("Рукопашная атака");
    expect(atkField("atk-rof")).not.toContain("Натиск");      // это База, а не режим
    expect(atkField("atk-distance")).toBe("");
    expect(html).not.toContain("Магазин:");
  });

  it("стойка входит в порог и стоит строкой чека", () => {
    const weapon = sword();
    showAttackDialog(attacker({ items: [weapon], meleeStance: "aggressive" }), weapon);

    expect(dialogThreshold()).toBe(65);        // WS 45 + База «Стандартная» 10 + Агрессивная 10
    expect(atkReceipt({ "#atk-char": "ws" }).text).toContain("Стойка +10");
  });

  it("качество рукопашного оружия меняет порог", () => {
    const weapon = sword({ quality: "best" });
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(65);        // WS 45 + База «Стандартная» 10 + Лучшее +10
  });

  it("вторичный хват из HUD применяется молча и попадает в чек", () => {
    const weapon = sword({ grips: "1р (Об)" },
                         { flags: { "warhammer-dbc.hudGrip": "Об" } });
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(45);        // WS 45 + База «Стандартная» 10 − 10 за Обратный хват
    expect(atkReceipt({ "#atk-char": "ws" }).text).toContain("Хват −10");
  });

  // Обратный Хват + Выпад (стр. 39): «атаки с приемом Выпад просто не
  // получают штрафа» — в любой Базе, не только на Полной Атаке.
  it("Обратный хват + Выпад: штраф WS от хвата снят целиком (любая База)", () => {
    const weapon = sword({ grips: "1р (Об)" },
                         { flags: { "warhammer-dbc.hudGrip": "Об" } });
    showAttackDialog(attacker({ items: [weapon] }), weapon, { technique: "thrust" });
    const html = captured.dialog.content;

    expect(dialogThreshold()).toBe(55);        // WS 45 + База «Стандартная» 10 + Выпад 0, хват 0
    expect(atkReceipt({ "#atk-char": "ws" }).text).not.toContain("Хват");
    expect(html).toContain("Выпад в Обратном хвате: без штрафа WS");
  });

  // На Полной Атаке та же связка ещё и не режет S.b пополам (проверено в
  // test/combat/attack-card.test.mjs — числа зависят от sbEff, который тут
  // не считается), но окно уже обязано сказать об этом в сводке.
  it("Обратный хват + Выпад Полной Атакой: сводка называет обе льготы", () => {
    const weapon = sword({ grips: "1р (Об)" },
                         { flags: { "warhammer-dbc.hudGrip": "Об" } });
    showAttackDialog(attacker({ items: [weapon] }), weapon, { technique: "thrust", forceBase: "fullatk" });
    const html = captured.dialog.content;

    expect(dialogThreshold()).toBe(75);        // WS 45 + База «Полная Атака» 30 + Выпад 0, хват 0
    expect(html).not.toContain(", ½S.b");
    expect(html).toContain("Полная Атака — полный S.b + ещё ½S.b (окр.▲) урона сверху");
  });

  it("Рука Смерти (wdbc-hftn): двуручное слитое оружие форсирует Стандартный Хват (1р), выбирать не из чего", () => {
    // Профиль двуручный и hudGrip намеренно оставлен на «Об» с прошлого
    // выбора — слияние должно перекрыть ОБА источника, не только профиль.
    const weapon = sword({ grips: "2р (Об)" },
                         { flags: { "warhammer-dbc.hudGrip": "Об", "warhammer-dbc.handOfDeathSource": "mut1" } });
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const html = captured.dialog.content;

    expect(dialogThreshold()).toBe(55);        // WS 45 + База «Стандартная» 10, «1р» без штрафа
    expect(atkField("atk-grip")).toBe("");
    expect(html).not.toContain("Обратный (Об)");
  });

  it("цепное оружие можно погасить, стрелковое — нет", () => {
    const chain = sword({ weaponType: "chain" });
    showAttackDialog(attacker({ items: [chain] }), chain);
    expect(captured.dialog.content).toContain("Оружие выключено");

    const gun = weaponFor({ weaponType: "chain" });
    showAttackDialog(attacker({ items: [gun] }), gun);
    expect(captured.dialog.content).not.toContain("Оружие выключено");
  });
});

describe("избирательные попадания", () => {
  it("Точное оружие снимает часть штрафа за сочленение и глаз", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "precise" }] });
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(atkChoice("atk-aim", "joint")).toBe("Сочленение: шея −20 | Точное +20 | Сочленение: шея −40");
    expect(atkChoice("atk-aim", "jointLegL")).toContain("Сочленение: левая нога −20");
    expect(atkChoice("atk-aim", "eye")).toBe("Глаз −30 | Точное +20 | Глаз −50");
    expect(atkChoice("atk-aim", "head")).toBe("Голова −20");           // не Точное — как в книге
  });

  // «Не для прицельных атак в сочленения и глаза» — закрыты ровно эти две цели.
  // Раньше Неточное убирало из списка все Избирательные разом, включая руки,
  // ноги и голову, которых запрет не касается.
  it("Неточное закрывает сочленения и глаза, но не конечности", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "imprecise" }] });
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const html = captured.dialog.content;

    expect(atkChoice("atk-aim", "")).toBe("Без прицела");
    expect(atkChoice("atk-aim", "leg")).toBe("Нога правая −15");
    expect(atkChoice("atk-aim", "legL")).toBe("Нога левая −15");
    expect(atkChoice("atk-aim", "arm")).toBe("Рука правая −20");
    expect(atkChoice("atk-aim", "armL")).toBe("Рука левая −20");
    expect(atkChoice("atk-aim", "head")).toBe("Голова −20");
    expect(html).not.toContain("Сочленение");
    expect(html).not.toContain("Глаз");
  });

  // Взрывное: можно целиться под цель вместо неё самой (−20, Избирательная) —
  // тогда промах смещает взрыв по розе, а не пропадает бесследно (attack.mjs,
  // module/combat/scatter.mjs), а не только предупреждает как noCalledShot.
  it("Взрывное добавляет прицел «Под цель», обычное оружие — нет", () => {
    const blast = weaponFor({ weaponProps: [{ key: "blast", rating: 3 }] });
    showAttackDialog(attacker({ items: [blast] }), blast);
    expect(atkChoice("atk-aim", "underfoot")).toBe("Под цель (Взрывное) −20");

    const plain = weaponFor();
    showAttackDialog(attacker({ items: [plain] }), plain);
    expect(captured.dialog.content).not.toContain("underfoot");
  });

  // Опарыш-Паразит (wdbc-ux8a): «более не может быть выцелен Избирательной
  // атакой» — жёсткий запрет ПО ЦЕЛИ (книга говорит «не может»), первый такой
  // гейт в этом файле — все опции прицела убраны, кроме «Без прицела».
  it("Опарыш-Паразит у цели — все опции прицела убраны", () => {
    const weapon = weaponFor();
    const maggotHost = actorFor({
      items: [{ type: "mutation", name: "Maggot Parasite / Опарыш-Паразит", system: {},
        flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
          { id: "e", kind: "capability", capabilityKey: "gift.nurgle.maggotParasite", label: "" }
        ] }] } } }]
    });
    setTargets([maggotHost]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(atkChoice("atk-aim", "")).toBe("Без прицела");
    expect(atkField("atk-aim").match(/<option/g)).toHaveLength(1);
  });

  it("обычная цель — опции прицела на месте", () => {
    const weapon = weaponFor();
    setTargets([actorFor({})]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(atkChoice("atk-aim", "torso")).toBe("Торс −10");
  });
});

describe("свойства оружия и полосы дальности", () => {
  it("Мельта и Максимальное дают свои галочки", () => {
    const weapon = weaponFor({ weaponProps: [{ key: "melta" }, { key: "maximal" }] });
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(captured.dialog.content).toContain("Мельта ×2 Проб.");
    expect(captured.dialog.content).toContain("atk-maximal");
  });

  it("полосы дальности из профиля становятся списком", () => {
    const weapon = weaponFor({ rangeBands: [{ label: "Ближе 10м", dice: 1, pen: 2 }] });
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(atkChoice("atk-band", "0")).toBe("Ближе 10м | +1d10 урона; +2 Проб.");
  });

  it("без особых свойств лишних галочек нет", () => {
    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(captured.dialog.content).not.toContain("atk-maximal");
    expect(captured.dialog.content).not.toContain("atk-shortrange");
    expect(atkField("atk-band")).toBe("");
  });
});

describe("усталость и условные эффекты боеприпаса", () => {
  it("Усталость отмечена заранее — её штраф нельзя проглядеть", () => {
    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon], fatigue: { value: 2 } }), weapon);

    expect(atkBox("Усталость")).toMatch(/data-value="-10".* checked/);
  });

  // Ослеплён (стр. 30-31, wdbc-r5o7.4): та же схема, что Усталость выше —
  // галочка «Ситуативные» отмечена заранее, если актор ДЕЙСТВИТЕЛЬНО
  // Ослеплён (свой флаг или Потеря обоих глаз), но остаётся ручной для
  // случаев, которые система не отследит сама.
  it("Ослеплён отмечен заранее: рукопашная — штраф −30, стрелковая — автопровал", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword], conditions: { blinded: true } }), sword);
    expect(atkBox("Ослеплён")).toMatch(/data-value="-30".* checked/);

    resetCaptured();
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun], conditions: { blinded: true } }), gun);
    expect(atkBox("Ослеплён")).toMatch(/data-autofail="true".* checked/);
  });

  // wdbc-x1nz.2.89 (решение владельца 4): при реальном Ослеплении галочка
  // заперта — автопровал BS руками не снимается; Sonar Sense снимает её.
  it("Ослеплён — автопровал заперт (disabled), снять нельзя", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun], conditions: { blinded: true } }), gun);
    expect(atkBox("Ослеплён")).toMatch(/data-autofail="true".* checked disabled/);
  });

  it("Ослеплён, но с Sonar Sense — строка не отмечена", () => {
    const gun = weaponFor();
    const sonar = traitFor("Sonar Sense / Сонарное Чувство");
    showAttackDialog(attacker({ items: [gun, sonar], conditions: { blinded: true } }), gun);
    expect(atkBox("Ослеплён")).not.toContain(" checked");
  });

  it("Потеря ОБОИХ глаз — то же самое, что Ослеплён (производное, wdbc-r5o7.4)", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun], conditions: { lostEyesCount: 2 } }), gun);
    expect(atkBox("Ослеплён")).toMatch(/data-autofail="true".* checked/);
  });

  it("Потеря ОДНОГО глаза — не Ослеплён, галочка не отмечена", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun], conditions: { lostEyesCount: 1 } }), gun);
    expect(atkBox("Ослеплён")).not.toContain(" checked");
  });

  it("не Ослеплён — галочка «Ослеплён» присутствует, но не отмечена", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun] }), gun);
    expect(atkBox("Ослеплён")).not.toBe("");
    expect(atkBox("Ослеплён")).not.toContain(" checked");
  });

  it("Потеря глаз (частичная) — −10 к стрельбе отмечено заранее, в рукопашной строки нет вовсе", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun], conditions: { lostEyes: true, lostEyesCount: 1 } }), gun);
    expect(atkBox("Потеря глаз")).toMatch(/data-value="-10".* checked/);

    resetCaptured();
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword], conditions: { lostEyes: true, lostEyesCount: 1 } }), sword);
    expect(captured.dialog.content).not.toContain("Потеря глаз");
  });

  it("условные модификаторы боеприпаса даются галочками, а не молча", () => {
    const ammo = ammoFor({ condMods: [
      { label: "против псайкеров", atk: 30, dmg: 2 },
      { label: "только памятка" }
    ] }, { name: "Псионические" });
    const weapon = weaponFor({ loadedAmmoId: ammo.id });
    showAttackDialog(attacker({ items: [weapon, ammo] }), weapon);
    const html = captured.dialog.content;

    expect(html).toContain('class="atk-ammo-cond"');
    expect(html).toContain('data-atk="30"');
    expect(html).toContain("+2 урона");
    // Пункт без чисел — памятка: галочке нечего прибавлять.
    expect(html).toMatch(/<p class="wa-note">[^<]*только памятка/);
  });

  it("отмеченный условный эффект поднимает порог и попадает в карточку", async () => {
    const ammo = ammoFor({ condMods: [{ label: "против псайкеров", atk: 30 }] });
    const weapon = weaponFor({ loadedAmmoId: ammo.id });
    const actor  = attacker({ items: [weapon, ammo] });
    const p = showAttackDialog(actor, weapon);
    await pressRoll(p, {}, { ".atk-ammo-cond:checked": [{ dataset: { idx: "0", atk: "30" } }] });

    expect(thresholdInCard()).toBe(75);        // 45 + 30
    expect(captured.chat.at(-1).content).toContain("против псайкеров");
  });
});

describe("бросок из диалога", () => {
  it("ситуативные галочки и доп. мод складываются в порог броска", async () => {
    const weapon = weaponFor();
    const actor  = attacker({ items: [weapon] });
    const p = showAttackDialog(actor, weapon);
    await pressRoll(p,
      { "#atk-modifier": "-5", "#atk-rof option:checked": { dataset: { bonus: "10" } } },
      { ".atk-mod-cb:not([data-autofail]):checked": [checkbox(20), checkbox(-10)] });

    expect(thresholdInCard()).toBe(60);        // 45 − 5 + 10 + 20 − 10
  });

  it("особые атаки (Атака всем телом) прибавляются к порогу", async () => {
    const weapon = weaponFor();
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    await pressRoll(p, { "#atk-allout": true });

    expect(thresholdInCard()).toBe(65);        // 45 + 20
  });

  // Быстрая/Молниеносная Атака переехали в Приём (стр. 14) — доступны только
  // с соответствующим Талантом (requiresCapability), их штраф теперь идёт
  // через обычный bonus Приёма (mDef.wsBonus), не отдельной галочкой.
  it("Быстрая Атака — Приём с requiresCapability, штраф −10 входит в порог как обычный Приём", async () => {
    registerRuleSource("test", () => [{ id: "a", label: "Тест",
      effects: [{ kind: "grantFlag", target: "technique.swiftAttack" }] }]);
    const weapon = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(atkOption("atk-maneuver", "swift")).not.toBe("");

    // Промах намеренно (96 > порога): множитель попаданий Быстрой Атаки
    // потребовал бы своей очереди кубов урона на каждое попадание — здесь
    // важен только порог в карточке, не сам исход.
    captured.dice = [96];
    await pressRoll(p, { "#atk-maneuver option:checked": "swift", "#atk-allout": true });

    expect(thresholdInCard()).toBe(65);        // 45 WS + 10 База − 10 Быстрая Атака + 20 Атака всем телом
  });

  it("прицеливание тратится броском", async () => {
    const weapon = weaponFor();
    const actor  = attacker({ items: [weapon], aiming: "full" });
    const p = showAttackDialog(actor, weapon);
    await pressRoll(p);

    expect(actor.updates).toContainEqual({ "system.aiming": "none" });
  });

  it("закрытие окна равнозначно отмене, а не ошибке", async () => {
    const weapon = weaponFor();
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    // rejectClose по умолчанию true: без этой строки закрытое окно роняло бы
    // необработанным отказом каждого, кто ждёт результата атаки.
    expect(captured.dialog.rejectClose).toBe(false);
    expect(captured.dialog.buttons.map(b => b.action)).toEqual(["roll"]);   // «Отмены» нет: есть ✕ и Esc
    captured.dismiss();

    await expect(p).resolves.toBeNull();
    expect(captured.chat).toHaveLength(0);
    expect(captured.rolls).toHaveLength(0);
  });
});

describe("пересчёт порога в открытом окне", () => {
  it("показанное число — ровно то, что уйдёт в бросок", async () => {
    const weapon = weaponFor();
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);

    // Одна и та же форма: сперва её читает живой пересчёт, потом — сам бросок.
    // Разъедься эти два чтения, игрок увидел бы одно число, а кинул другое.
    const display = textNode();
    const form = attackForm(
      { "#atk-modifier": "-5",
        "#atk-rof option:checked": { dataset: { bonus: "10" } },
        "#atk-total-display": display },
      { ".atk-mod-cb:not([data-autofail]):checked": [checkbox(20)],
        ".atk-mod-cb:checked": [checkbox(20)] });

    captured.rerender(form);
    expect(display.textContent).toBe("70");                 // 45 − 5 + 10 + 20

    await captured.press("roll", form);
    expect(thresholdInCard()).toBe(Number(display.textContent));
    await p;
  });

  it("Ослеплён у стрелкового — автоматический провал вместо броска", async () => {
    const weapon = weaponFor();
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(captured.dialog.content).toContain('data-autofail="true"');

    const display = textNode();
    const form = attackForm({ "#atk-total-display": display },
      { ".atk-mod-cb[data-autofail]:checked": [{
        ...checkbox(0), dataset: { value: "0", autofail: "true", name: "Ослеплён — тест BS" }
      }] });
    captured.rerender(form);
    expect(display.textContent).toBe("Провал");

    await captured.press("roll", form);
    expect(captured.chat.at(-1).content).toContain("Автоматический провал (Ослеплён — тест BS)");
    expect(captured.rolls).toHaveLength(0);
    await expect(p).resolves.toBeNull();
  });

  it("в рукопашной Ослеплён — это штраф, а не провал", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);

    // Скоуп на саму строку «Ослеплён»: рукопашная теперь легитимно несёт
    // СВОЙ, не связанный с Ослеплением autofail (цель на Низкой/Высокой
    // высоте полёта — «рукопашная недосягаема», wdbc-x1nz.2) — проверка на
    // весь диалог целиком больше не годится, узнаём именно строку Ослепления.
    expect(atkBox("Ослеплён")).not.toContain("data-autofail");
    expect(atkBox("Ослеплён")).toContain('data-value="-30"');
  });
});

// wdbc-53lh: под итоговым порогом — список слагаемых, а не одно непрозрачное
// число. Сумма списка должна ровно совпадать с показанным итогом (та же
// арифметика, что thresholdOf), нулевые слагаемые в списке не показываются.
describe("построчная разбивка порога (wdbc-53lh)", () => {
  it("сумма слагаемых равна показанному итогу, нулевые слагаемые скрыты", () => {
    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    const display   = textNode();
    const breakdown = htmlNode();
    const form = attackForm(
      { "#atk-modifier": "-5",
        "#atk-rof option:checked": { dataset: { bonus: "10" } },
        "#atk-total-display": display, "#atk-threshold-breakdown": breakdown },
      { ".atk-mod-cb:not([data-autofail]):checked": [checkbox(20)],
        ".atk-mod-cb:checked": [checkbox(20)] });

    captured.rerender(form);
    expect(display.textContent).toBe("70");                    // 45 − 5 + 10 + 20
    expect(sumBreakdown(breakdown.innerHTML)).toBe(70);

    expect(breakdown.innerHTML).toContain("<span>BS</span> <b>+45</b>");
    expect(breakdown.innerHTML).toContain("<span>Режим огня</span> <b>+10</b>");
    expect(breakdown.innerHTML).toContain("<span>Доп. модификатор</span> <b>−5</b>");
    expect(breakdown.innerHTML).toContain("<span>Ситуативные</span> <b>+20</b>");
    // Легион/Тренировка/Боеприпас и т.п. у этой заготовки все нулевые — не в списке.
    expect(breakdown.innerHTML).not.toContain("Легион");
    expect(breakdown.innerHTML).not.toContain("Боеприпас");
  });

  it("ополовиненный правилом штраф даёт отдельную поправочную строку, сумма всё равно сходится", () => {
    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    const display   = textNode();
    const breakdown = htmlNode();
    const form = attackForm(
      { "#atk-total-display": display, "#atk-threshold-breakdown": breakdown },
      { ".rule-mod:checked": [{ dataset: { value: "-30", halve: "1" } }] });

    captured.rerender(form);
    // 45 база − 30 правило, ополовинено (округление в пользу игрока) → −15.
    expect(display.textContent).toBe("30");
    expect(sumBreakdown(breakdown.innerHTML)).toBe(30);
    expect(breakdown.innerHTML).toContain("<span>Спецправила</span> <b>−30</b>");
    expect(breakdown.innerHTML).toContain("Ополовинено");
  });

  it("исход решён без броска — в чеке слово, а строки пересобраны и оставляют причину на виду", () => {
    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    const display   = textNode();
    const breakdown = htmlNode();
    breakdown.innerHTML = "стухший список";
    const form = attackForm(
      { "#atk-total-display": display, "#atk-threshold-breakdown": breakdown },
      { ".atk-mod-cb[data-autofail]:checked": [checkbox(0)] });

    captured.rerender(form);
    expect(display.textContent).toBe("Провал");
    expect(breakdown.innerHTML).not.toContain("стухший список");
    expect(breakdown.innerHTML).toContain("<span>BS</span>");
  });
});

// Дуэлянтское (стр. 73 Книги Аэльдари): +5 на все тесты в дуэли 1-на-1 —
// галочка в специфичных модах рукопашной атаки, видна только когда у оружия
// есть свойство duelingWeapon.
describe("Дуэлянтское: галочка «бой 1-на-1»", () => {
  it("оружие без Дуэлянтского — галочки в диалоге нет", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(captured.dialog.content).not.toContain("бой 1-на-1");
  });

  it("Дуэлянтское оружие показывает галочку +5", () => {
    const sword = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "duelingWeapon", rating: 0, rating2: 0 }] });
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(captured.dialog.content).toContain("Дуэлянтское: бой 1-на-1 (никто не мешает)");
    // Нет токена атакующего в тестовом сборе — не пытаемся угадать число
    // контактов, честно просим отметить руками.
    expect(captured.dialog.content).toContain("отметьте вручную");
  });

  it("отмеченная галочка добавляет ровно +5 к порогу", async () => {
    // Промах намеренно (96): интересен только порог в карточке, не урон —
    // тот же приём, что у теста Быстрой Атаки выше (не нужна очередь кубов урона).
    const sword = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "duelingWeapon", rating: 0, rating2: 0 }] });

    captured.dice = [96];
    await pressRoll(showAttackDialog(attacker({ items: [sword] }), sword));
    const baseline = thresholdInCard();

    resetCaptured();
    captured.dice = [96];
    await pressRoll(
      showAttackDialog(attacker({ items: [sword] }), sword),
      {}, { ".atk-mod-cb:not([data-autofail]):checked": [checkbox(5)] });

    expect(thresholdInCard()).toBe(baseline + 5);
  });
});

// Шаг За Шагом (стр. 73 Книги Аэльдари): +10 к рукопашной атаке безусловно.
describe("Шаг За Шагом: +10 к рукопашной атаке", () => {
  it("рукопашное оружие со Шаг За Шагом поднимает порог на 10", async () => {
    const plain = weaponFor({ weaponClass: "melee" });
    captured.dice = [96];
    await pressRoll(showAttackDialog(attacker({ items: [plain] }), plain));
    const baseline = thresholdInCard();

    resetCaptured();
    captured.dice = [96];
    const sword = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "stepByStep", rating: 0, rating2: 0 }] });
    await pressRoll(showAttackDialog(attacker({ items: [sword] }), sword));

    expect(thresholdInCard()).toBe(baseline + 10);
  });

  it("на стрелковое оружие бонус не действует (свойство cat:melee, но проверим прямым путём)", async () => {
    const plain = weaponFor();
    captured.dice = [96];
    await pressRoll(showAttackDialog(attacker({ items: [plain] }), plain));
    const baseline = thresholdInCard();

    resetCaptured();
    captured.dice = [96];
    const gun = weaponFor({ weaponProps: [{ key: "stepByStep", rating: 0, rating2: 0 }] });
    await pressRoll(showAttackDialog(attacker({ items: [gun] }), gun));

    expect(thresholdInCard()).toBe(baseline);
  });
});

// Перемены (Change, стр. 74 Книги Аэльдари): +X Pen против бездушных/техники —
// галочка в диалоге (не к попаданию, к Pen), видна только при этом свойстве.
describe("Перемены: галочка «цель бездушна»", () => {
  it("оружие без Перемен — галочки нет", () => {
    const gun = weaponFor();
    showAttackDialog(attacker({ items: [gun] }), gun);
    expect(captured.dialog.content).not.toContain("atk-change-soulless");
  });

  it("оружие с Перемены (X) показывает галочку с рейтингом в подписи", () => {
    const gun = weaponFor({ weaponProps: [{ key: "change", rating: 3, rating2: 0 }] });
    showAttackDialog(attacker({ items: [gun] }), gun);
    expect(captured.dialog.content).toContain("atk-change-soulless");
    expect(captured.dialog.content).toContain("+3 Pen");
  });
});

// Кромсающее, Оружие Наследия (wdbc-1rno.35, стр. 427): «...может потратить
// Очко Бесчестия, чтобы бросить 1d10−2(мин.1) вместо 1d5+1» — галочка видна,
// только если есть и Мутация, и хотя бы 1 Очко Бесчестия (иначе бесполезна).
describe("Кромсающее: галочка «1d10−2 вместо 1d5+1»", () => {
  it("нет Мутации — галочки нет, даже если Очки Бесчестия есть", () => {
    const gun = weaponFor({ legacy: { active: true, mutations: [] } });
    showAttackDialog(attacker({ items: [gun], fate: { value: 2 } }), gun);
    expect(captured.dialog.content).not.toContain("atk-legacy-cleaving");
  });

  it("есть Мутация, но нет Очков Бесчестия — галочки нет", () => {
    const gun = weaponFor({ legacy: { active: true, mutations: [{ name: "Кромсающее" }] } });
    showAttackDialog(attacker({ items: [gun], fate: { value: 0 } }), gun);
    expect(captured.dialog.content).not.toContain("atk-legacy-cleaving");
  });

  it("есть и Мутация, и Очко Бесчестия — галочка показана", () => {
    const gun = weaponFor({ legacy: { active: true, mutations: [{ name: "Кромсающее" }] } });
    showAttackDialog(attacker({ items: [gun], fate: { value: 1 } }), gun);
    expect(captured.dialog.content).toContain("atk-legacy-cleaving");
  });
});

// Отвлекающее, Оружие Наследия (wdbc-1rno.35, skilled 3-4, стр. 427),
// рукопашная ветка: «Charm(F) или Int вместо WS при Финте». Финт идёт через
// окно Состязания (test/combat/techniques-contest.test.mjs), в окне обычной
// атаки подписи быть не должно — там это не Финт (wdbc-t3c3t.3).
describe("Отвлекающее: в окне обычной атаки подмены WS на Fel/Int нет", () => {
  it("рукопашное оружие с Мутацией — подписи «Финт» нет", () => {
    const sword = weaponFor({ weaponClass: "melee", equipped: true, legacy: { active: true, mutations: [{ name: "Отвлекающее" }] } });
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(captured.dialog.content).not.toContain("вместо WS (Финт)");
  });
});

// Без Предупреждения, Оружие Наследия (wdbc-1rno.35, versatile 9-9, стр.
// 428), второе предложение: авто-отметка «Цель Врасплох» в 1-м Раунде,
// когда Инициатива цели вдвое ниже (или меньше) Инициативы атакующего.
describe("Без Предупреждения: авто-Врасплох по сравнению Инициатив (1-й Раунд)", () => {
  const forewarnedWeapon = () => weaponFor({ equipped: true, legacy: { active: true, mutations: [{ name: "Без Предупреждения" }] } });

  function setup({ round = 1, attackerInit = 20, targetInit = 10, targetId = "target-1" } = {}) {
    const weapon = forewarnedWeapon();
    const a = attacker({ items: [weapon] }); // actor.id по умолчанию "actor-1" (actorFor)
    const target = { id: targetId, name: "Цель", system: {} };
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: target }]) };
    globalThis.game.combat = {
      round,
      combatants: [
        { actorId: a.id, initiative: attackerInit },
        { actorId: targetId, initiative: targetInit }
      ]
    };
    return { a, weapon };
  }

  afterEach(() => { globalThis.game.combat = undefined; });

  it("1-й Раунд, Инициатива цели ровно вдвое ниже — автоотметка («вдвое ниже ИЛИ меньше»)", () => {
    const { a, weapon } = setup({ round: 1, attackerInit: 20, targetInit: 10 });
    showAttackDialog(a, weapon);
    expect(captured.dialog.content).toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });

  it("Инициатива цели МЕНЬШЕ, чем вдвое ниже — тоже считается", () => {
    const { a, weapon } = setup({ round: 1, attackerInit: 30, targetInit: 10 });
    showAttackDialog(a, weapon);
    expect(captured.dialog.content).toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });

  it("2-й Раунд — не срабатывает", () => {
    const { a, weapon } = setup({ round: 2, attackerInit: 20, targetInit: 10 });
    showAttackDialog(a, weapon);
    expect(captured.dialog.content).not.toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });

  it("Инициатива цели НЕ вдвое ниже — не срабатывает", () => {
    const { a, weapon } = setup({ round: 1, attackerInit: 15, targetInit: 10 });
    showAttackDialog(a, weapon);
    expect(captured.dialog.content).not.toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });

  it("вне боя (нет game.combat) — не срабатывает, не падает", () => {
    const weapon = forewarnedWeapon();
    const a = attacker({ items: [weapon] });
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: { id: "t1", name: "Цель", system: {} } }]) };
    globalThis.game.combat = undefined;
    expect(() => showAttackDialog(a, weapon)).not.toThrow();
    expect(captured.dialog.content).not.toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });

  it("оружие без Мутации — не срабатывает, даже при подходящих Инициативах", () => {
    const weapon = weaponFor({ equipped: true, legacy: { active: true, mutations: [] } });
    const a = attacker({ items: [weapon] });
    const target = { id: "target-1", name: "Цель", system: {} };
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([{ actor: target }]) };
    globalThis.game.combat = { round: 1, combatants: [{ actorId: a.id, initiative: 20 }, { actorId: "target-1", initiative: 10 }] };
    showAttackDialog(a, weapon);
    expect(captured.dialog.content).not.toContain("Без Предупреждения: Инициатива цели вдвое ниже");
  });
});

describe("правила реестра в диалоге", () => {
  it("галочка правила меняет порог броска", async () => {
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "r", label: "Проверочное правило",
      effects: [{ kind: "rollBonus", target: "attack", value: 15 }] }]);

    const weapon = weaponFor();
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(captured.dialog.content).toContain("Проверочное правило");

    await pressRoll(p, {}, { ".rule-mod:checked": [checkbox(15)] });
    expect(thresholdInCard()).toBe(60);
  });

  // wdbc-w8z4: движок сборки Особых Свойств Оружия (attack.mjs/weapon-properties.mjs)
  // раньше читал только оружие/хват/боеприпас — не было пути для «атака получает
  // доп. свойство из-за состояния ЦЕЛИ» (напр. Hex-Marked Prey: цель помечена →
  // Proven(3)/Toxic(1) на атаках союзников по ней). grantWeaponProp — общий
  // эффект реестра правил для этого, читает ctx.targetActor тем же путём, что
  // rollBonus/targetHasTrait.
  it("grantWeaponProp безусловно доливает свойство в _entries — видно в блоке «Свойства оружия»", () => {
    clearRuleSources();
    registerRuleSource("test", () => [{ id: "r", label: "Проверочное правило",
      effects: [{ kind: "grantWeaponProp", target: "attack", propKey: "proven", rating: 3 }] }]);

    const weapon = weaponFor();
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(captured.dialog.content).toContain("Проверенное (3)");
  });

  it("cross-actor: свойство приходит, только когда у выделенной цели есть нужная Черта/метка", () => {
    clearRuleSources();
    registerRuleSource("test", () => [{
      id: "hexMarkedPrey", label: "Проклятая Метка",
      when: { targetHasTrait: "Hex-Marked Prey" },
      effects: [{ kind: "grantWeaponProp", target: "attack", propKey: "toxic", rating: 1 }]
    }]);
    const weapon = weaponFor();

    // Без цели — правило не отбирается (targetHasTrait не проходит).
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(captured.dialog.content).not.toContain("Токсичное (1)");

    // Цель помечена (Черта на ней) — правило проходит отбор, свойство доливается.
    const markedTarget = actorFor({ items: [traitFor("Hex-Marked Prey")] });
    setTargets([markedTarget]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    expect(captured.dialog.content).toContain("Токсичное (1)");
  });
});

describe("приём с оружием", () => {
  it("бонус приёма входит в порог, а Приём и Стойка — выбираемые пилюли в окне", () => {
    // Предустановленный Приём — просто techniqueOpts.technique у showAttackDialog
    // (отдельной showAttackDialogWithTechnique больше нет: с БОЙ-панели её
    // некому звать — обычные Приёмы теперь выбираются только в этом окне).
    const sword = weaponFor({ weaponClass: "melee" }, { name: "Цепной меч" });
    showAttackDialog(attacker({ items: [sword] }), sword, { technique: "saw" });

    expect(dialogThreshold()).toBe(45);        // WS 45 + База «Стандартная» 10 − 10 Пила
    // Приём открыт с предустановленным ключом "saw" — пилюля отмечена, а не
    // застывшая надпись: игрок волен выбрать другой Приём прямо в этом окне.
    expect(atkOption("atk-maneuver", "saw")).toContain(" selected");
    expect(captured.dialog.content).toContain("Пила");
    // Стойка читается из актора (по умолчанию Стандартная).
    expect(atkOption("atk-stance", "standard")).toContain(" selected");
  });
});

/** Талант со специализацией — как его резолвит item-picker.mjs при покупке. */
const talentFor = (name, specialization) => ({ type: "talent", name, system: { specialization } });

describe("Арсенал: доступность Стойки/Хвата/Базы/Приёма в окне", () => {
  it("без Рукопашной Тренировки — только Обычная Атака/Стандартная Стойка/1-й Хват, остальное скрыто из разметки", () => {
    const sword = weaponFor({ weaponClass: "melee", meleeCategory: "Меч", grips: "1р (2р)" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    const html = captured.dialog.content;

    expect(atkOption("atk-maneuver", "standard")).toContain(" selected");
    // Недоступные варианты не дизейблятся серым, а совсем убираются из
    // разметки — не текущий выбор, поэтому пилюли нет вовсе.
    expect(atkOption("atk-maneuver", "sweep")).toBe("");
    expect(atkOption("atk-stance", "aggressive")).toBe("");
    expect(atkOption("atk-grip", "2р")).toBe("");
    // База книгой не ограничена Талантом — Стандартная/Натиск/Полная/Осторожная
    // доступны и без Тренировки; Верховая Атака недоступна отдельно (не верхом).
    expect(atkOption("atk-base", "standard")).not.toBe("");
    expect(atkOption("atk-base", "charge")).not.toBe("");
    expect(atkOption("atk-base", "fullatk")).not.toBe("");
    expect(atkOption("atk-base", "careful")).not.toBe("");
    expect(atkOption("atk-base", "mounted")).toBe("");
    expect(html).toContain("Без Тренировки (Меч)");
  });

  it("с подходящей Рукопашной Тренировкой — всё разрешено (кроме Приёмов другой категории)", () => {
    const sword = weaponFor({ weaponClass: "melee", meleeCategory: "Меч", grips: "1р (2р)" });
    const training = talentFor("Melee Training / Рукопашная Тренировка", "Меч");
    showAttackDialog(attacker({ items: [sword, training] }), sword);
    const html = captured.dialog.content;

    expect(html).not.toContain("Без Тренировки");
    expect(atkOption("atk-stance", "aggressive")).not.toBe("");
    expect(atkOption("atk-stance", "aggressive")).not.toContain(" disabled");
    expect(atkOption("atk-grip", "2р")).not.toBe("");
    expect(atkOption("atk-grip", "2р")).not.toContain(" disabled");
    // «Захват» — категории Когти/Кулаки/Крюк/Укус, «Меч» туда не входит —
    // не текущий выбор, поэтому пилюля скрыта.
    expect(atkOption("atk-maneuver", "grapple")).toBe("");
    expect(atkOption("atk-maneuver", "sweep")).not.toContain(" disabled");
  });

  it("без meleeCategory на предмете — фильтр не применяется (данные ещё не пришли из пака)", () => {
    const sword = weaponFor({ weaponClass: "melee" });   // meleeCategory не задан
    showAttackDialog(attacker({ items: [sword] }), sword);
    const html = captured.dialog.content;

    expect(html).not.toContain("Без Тренировки");
    expect(html).not.toMatch(/name="atk-maneuver"[^>]*disabled/);
  });

  it("Свободная Атака доступна без Тренировки, как Обычная Атака", () => {
    const sword = weaponFor({ weaponClass: "melee", meleeCategory: "Меч" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(atkOption("atk-maneuver", "freeattack")).not.toContain(" disabled");
  });

  it("Верховая Атака доступна только персонажу верхом на байке/скакуне", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    // Не верхом и не текущий выбор — пилюля Верховой Атаки скрыта совсем.
    expect(atkOption("atk-base", "mounted")).toBe("");

    resetCaptured();
    showAttackDialog(attacker({ items: [sword], mount: { uuid: "Actor.mount-1" } }), sword);
    expect(atkOption("atk-base", "mounted")).not.toBe("");
    expect(atkOption("atk-base", "mounted")).not.toContain(" disabled");
  });

  it("Пружинящая Стойка требует Баланс не ниже 0", () => {
    const knife = weaponFor({ weaponClass: "melee", balance: -1 });
    showAttackDialog(attacker({ items: [knife] }), knife);
    expect(atkOption("atk-stance", "springing")).toBe("");

    resetCaptured();
    const sword = weaponFor({ weaponClass: "melee", balance: 0 });
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(atkOption("atk-stance", "springing")).not.toBe("");
    expect(atkOption("atk-stance", "springing")).not.toContain(" disabled");
  });

  it("Частокол доступен только Глефе/Копью/Штыку и запрещает Натиск, пока выбран", () => {
    const mace = weaponFor({ weaponClass: "melee", meleeCategory: "Булава" });
    showAttackDialog(attacker({ items: [mace] }), mace);
    expect(atkOption("atk-stance", "rapidstrike")).toBe("");

    resetCaptured();
    const spear = weaponFor({ weaponClass: "melee", meleeCategory: "Копьё" });
    const training = talentFor("Melee Training / Рукопашная Тренировка", "Копьё");
    showAttackDialog(attacker({ items: [spear, training], meleeStance: "rapidstrike" }), spear);
    expect(atkOption("atk-stance", "rapidstrike")).not.toBe("");
    expect(atkOption("atk-stance", "rapidstrike")).not.toContain(" disabled");
    // Актор уже в Частоколе при открытии окна — Натиск недоступен и не текущий
    // выбор (текущая База — Стандартная), поэтому пилюля скрыта совсем.
    expect(atkOption("atk-base", "charge")).toBe("");
  });

  it("Частокол — исключение из «мягкого» пропуска: без meleeCategory всё равно скрыт", () => {
    // В отличие от Приёмов (categoryOk = ... || !meleeCategory), Частокол
    // требует реальную геометрию древкового оружия — неизвестная категория
    // (данные ещё не пришли из пака) не должна предлагать его как попало.
    const sword = weaponFor({ weaponClass: "melee" });   // meleeCategory не задан
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(atkOption("atk-stance", "rapidstrike")).toBe("");
  });

  it("Профиль меняет категорию оружия (стр. 14) — Приём/Стойка пересчитываются под альт-профиль", () => {
    // «Психокостяная Алебарда»-подобное оружие: основная категория «Глефа»,
    // альт-профиль «Посох» (метка профиля и есть категория этой «головы»).
    const halberd = weaponFor({
      weaponClass: "melee", meleeCategory: "Глефа", grips: "2р (Бл)",
      profiles: [{ label: "Посох", damage: "1d10+1" }]
    }, { name: "Психокостяная Алебарда" });
    const trainGlefa = talentFor("Melee Training / Рукопашная Тренировка", "Глефа");
    const trainPosoh = talentFor("Melee Training / Рукопашная Тренировка", "Посох");
    const actor = attacker({ items: [halberd, trainGlefa, trainPosoh] });

    // Основной профиль — категория «Глефа»: Оглушить (Булава/Кистень/Кулаки/
    // Молот/Посох/Щит) недоступен, Частокол (Глефа/Копьё/Штык) — доступен.
    showAttackDialog(actor, halberd);
    expect(atkOption("atk-maneuver", "stun")).toBe("");
    expect(atkOption("atk-stance", "rapidstrike")).not.toBe("");

    // Профиль «Посох» (idx 0) — категория меняется на «Посох»: наоборот,
    // Оглушить доступен, а Частокол больше не подходит категории.
    resetCaptured();
    showAttackDialog(actor, halberd, { profileIdx: 0 });
    expect(atkOption("atk-maneuver", "stun")).not.toBe("");
    expect(atkOption("atk-stance", "rapidstrike")).toBe("");
  });

  it("Профиль с requiresCapability (Unarmed Warrior, стр. 40) скрыт без нужной способности", () => {
    const fist = weaponFor({
      weaponClass: "melee", meleeCategory: "Кулаки", grips: "1р",
      profiles: [{ label: "Unarmed Warrior", damage: "1d10", requiresCapability: "unarmed.warriorProfile" }]
    }, { name: "Fist / Удар кулаком" });
    showAttackDialog(attacker({ items: [fist] }), fist);
    expect(atkOption("atk-profile", "0")).toBe("");

    resetCaptured();
    registerRuleSource("test", () => [{ id: "a", label: "Тест",
      effects: [{ kind: "grantFlag", target: "unarmed.warriorProfile" }] }]);
    showAttackDialog(attacker({ items: [fist] }), fist);
    expect(atkOption("atk-profile", "0")).not.toBe("");
    expect(atkOption("atk-profile", "0")).not.toContain(" disabled");
  });

  it("requiresCapability «a+b» — профиль виден только при ОБЕИХ способностях (Укреплённые Рога + Воин, wdbc-1rno.10)", () => {
    const head = weaponFor({
      weaponClass: "melee", meleeCategory: "Природное", grips: "Гол",
      profiles: [{ label: "Воин + Рога", damage: "1d10+2",
        requiresCapability: "unarmed.warriorProfile+mutation.majesticHorns.reinforced" }]
    }, { name: "Headbutt / Удар головой" });
    const flags = keys => registerRuleSource("test", () => [{ id: "a", label: "Тест",
      effects: keys.map(k => ({ kind: "grantFlag", target: k })) }]);

    flags(["unarmed.warriorProfile"]);
    showAttackDialog(attacker({ items: [head] }), head);
    expect(atkOption("atk-profile", "0")).toBe("");

    resetCaptured();
    flags(["mutation.majesticHorns.reinforced"]);
    showAttackDialog(attacker({ items: [head] }), head);
    expect(atkOption("atk-profile", "0")).toBe("");

    resetCaptured();
    flags(["unarmed.warriorProfile", "mutation.majesticHorns.reinforced"]);
    showAttackDialog(attacker({ items: [head] }), head);
    expect(atkOption("atk-profile", "0")).not.toBe("");
  });

  it("Приём завязан на текущую Базу (стр. 14) — Оглушить доступен только с совместимой Базой", () => {
    // Оглушить: «База: Стандартная Атака, Натиск, Полная Атака» (MELEE_MANEUVERS.stun.bases).
    const hammer = weaponFor({ weaponClass: "melee", meleeCategory: "Молот" });
    const training = talentFor("Melee Training / Рукопашная Тренировка", "Молот");
    showAttackDialog(attacker({ items: [hammer, training], meleeBase: "careful" }), hammer);
    expect(atkOption("atk-maneuver", "stun")).toBe("");

    resetCaptured();
    showAttackDialog(attacker({ items: [hammer, training], meleeBase: "standard" }), hammer);
    expect(atkOption("atk-maneuver", "stun")).not.toBe("");
    expect(atkOption("atk-maneuver", "stun")).not.toContain(" disabled");
  });

  it("Приём без bases (Захват) доступен при любой Базе", () => {
    const claws = weaponFor({ weaponClass: "melee", meleeCategory: "Когти" });
    const training = talentFor("Melee Training / Рукопашная Тренировка", "Когти");
    showAttackDialog(attacker({ items: [claws, training], meleeBase: "careful" }), claws);
    expect(atkOption("atk-maneuver", "grapple")).not.toBe("");
  });

  it("Стойка — только в пешем бою (стр. 15): верхом доступна только Стандартная", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword], mount: { uuid: "Actor.mount-1" } }), sword);
    expect(atkOption("atk-stance", "aggressive")).toBe("");

    resetCaptured();
    showAttackDialog(attacker({ items: [sword] }), sword);   // не верхом
    expect(atkOption("atk-stance", "aggressive")).not.toBe("");
    expect(atkOption("atk-stance", "aggressive")).not.toContain(" disabled");
  });

  it("Защитная Стойка без щита блокирует бросок; со щитом — нет", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [sword], meleeStance: "defensive" }), sword);

    const display = textNode();
    captured.rerender(attackForm({ "#atk-total-display": display }));
    expect(display.textContent).toBe("Нельзя");

    await pressRoll(p, {});
    expect(captured.chat.at(-1).content).toContain("атака запрещена");
    expect(captured.rolls).toHaveLength(0);
    await expect(p).resolves.toBeNull();

    resetCaptured();
    const shield = { id: "shield-1", type: "weapon",
      system: { weaponClass: "melee", equipped: true, shieldAP: 5 }, getFlag: () => undefined };
    const sword2 = weaponFor({ weaponClass: "melee" });
    const p2 = showAttackDialog(attacker({ items: [sword2, shield], meleeStance: "defensive" }), sword2);
    const display2 = textNode();
    captured.rerender(attackForm({ "#atk-total-display": display2 }));
    expect(display2.textContent).not.toBe("Нельзя");
    captured.dismiss();
    await p2;
  });

  // Задержка (стр. 12, wdbc-x1nz.2.42): банкованное ОД нельзя тратить на
  // Атаку, если персонаж уже атаковал в тот Ход, когда объявил Задержку.
  it("delayNoAttack — Атака блокируется без броска", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [sword], flags: { "warhammer-dbc.delayNoAttack": true } }), sword);
    await pressRoll(p, {});
    expect(captured.chat.at(-1).content).toContain("Задержанное ОД");
    expect(captured.rolls).toHaveLength(0);
    await expect(p).resolves.toBeNull();
  });

  it("без delayNoAttack — Атака проходит как обычно", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [sword] }), sword);
    await pressRoll(p, {});
    expect(captured.rolls.length).toBeGreaterThan(0);
  });

  // Захват (стр. 12, wdbc-x1nz.2.31): «только действия Борьбы или
  // не-Физические» — обычная Атака недоступна, пока актор в Захвате.
  it("В Захвате обычная Атака блокируется без броска", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [sword], conditions: { grappling: true } }), sword);
    await pressRoll(p, {});
    expect(captured.chat.at(-1).content).toContain("Борьбы");
    expect(captured.rolls).toHaveLength(0);
    await expect(p).resolves.toBeNull();
  });

  it("Без Захвата — та же атака проходит как обычно", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const p = showAttackDialog(attacker({ items: [sword] }), sword);
    await pressRoll(p, {});
    expect(captured.chat.at(-1).content).not.toContain("Борьбы");
    expect(captured.rolls.length).toBeGreaterThan(0);
  });

  it("Стойка цели (Защитная/Прикрывающая) меняет порог атакующего", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const target = attacker({ meleeStance: "defensive" });
    setTargets([target]);
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(atkReceipt().text).toContain("Стойка цели: Защитная −20");
    expect(dialogThreshold()).toBe(35);   // WS 45 + База «Стандартная» 10 − 20 (цель в Защитной Стойке)
  });
});

describe("Хват дальнобойного оружия и Отдача (wdbc-3hxg, стр. 166)", () => {
  it("Отдача(X), S.b < X — '1р' виден, но заблокирован (текущий выбор, не убирается), '2р' свободен", () => {
    const gun = weaponFor({
      weaponClass: "pistol", grips: "1р (2р)",
      weaponProps: [{ key: "recoil", rating: 6 }]
    });
    showAttackDialog(attacker({ items: [gun], characteristics: { bs: char(45), s: char(40) } }), gun);
    const html = captured.dialog.content;

    // S.b 4 < рейтинг 6 — primGrip "1р" остаётся стартовым выбором (тот же
    // приём, что у рукопашного: пилюля не пропадает, раз она текущая), но
    // помечена disabled и не уходит в бросок без явной смены (см. ниже).
    expect(atkOption("atk-grip", "1р")).toContain(" disabled");
    expect(html).toContain("Отдача: нужен S.b ≥ 6 для стрельбы одной рукой (сейчас 4)");
    expect(atkOption("atk-grip", "2р")).not.toBe("");
    expect(atkOption("atk-grip", "2р")).not.toContain(" disabled");
    // Хват — не WS/урон-модификатор у дальнобойного: в порог BS не подмешан.
    expect(dialogThreshold()).toBe(45);
  });

  it("Отдача(X), S.b ≥ X — '1р' свободен", () => {
    const gun = weaponFor({
      weaponClass: "pistol", grips: "1р (2р)",
      weaponProps: [{ key: "recoil", rating: 6 }]
    });
    showAttackDialog(attacker({ items: [gun], characteristics: { bs: char(45), s: char(60) } }), gun);
    const html = captured.dialog.content;

    expect(atkOption("atk-grip", "1р")).not.toBe("");
    expect(atkOption("atk-grip", "1р")).not.toContain(" disabled");
    expect(html).not.toContain("Отдача: нужен");
  });

  it("бросок с заблокированным '1р' уходит с Хватом '2р', не '1р' (resolveSelectionSafe)", async () => {
    const gun = weaponFor({
      weaponClass: "pistol", grips: "1р (2р)",
      weaponProps: [{ key: "recoil", rating: 6 }]
    });
    const savedGrips = [];
    gun.setFlag = async (scope, key, value) => { savedGrips.push(value); };
    const p = showAttackDialog(attacker({ items: [gun], characteristics: { bs: char(45), s: char(40) } }), gun);

    await pressRoll(p, { "#atk-grip option:checked": "1р" });
    // Заблокированная пилюля "1р" всё равно приходит :checked (readAttackForm
    // читает форму независимо от disabled) — resolveSelectionSafe должен
    // подменить её на "2р" ДО броска, как и у рукопашного (стр. 847 выше).
    expect(savedGrips).toEqual(["2р"]);
  });

  it("винтовка/тяжёлое без Отдачи — оба Хвата доступны без гейта", () => {
    const rifle = weaponFor({ weaponClass: "basic", grips: "2р (1р)" });
    showAttackDialog(attacker({ items: [rifle] }), rifle);
    const html = captured.dialog.content;

    expect(atkOption("atk-grip", "2р")).not.toBe("");
    expect(atkOption("atk-grip", "1р")).not.toBe("");
    // Уточнено под wdbc-x1nz.2.57: «disabled» где-то в диалоге теперь законно
    // (галочка «Тяжёлое/Длинная Винтовка: нельзя стрелять в рукопашную»
    // иммунна для обычной Винтовки) — тест здесь именно про пилюли Хвата.
    expect(html).not.toMatch(/name="atk-grip" value="(1р|2р)"[^>]*disabled/);
  });

  it("оружие без второго Хвата (grips пуст) — пилюль Хвата нет вовсе", () => {
    const rifle = weaponFor({ weaponClass: "basic" });   // grips не задан
    showAttackDialog(attacker({ items: [rifle] }), rifle);
    expect(atkField("atk-grip")).toBe("");
  });
});

describe("Занятость рук (wdbc-3xqh) — предупреждение в окне атаки", () => {
  // weaponFor() не проставляет .type (не нужен было до сих пор) —
  // module/rules/hands.mjs требует item.type==="weapon", как настоящий
  // документ Foundry; здесь задаём его явно, не трогая общую фикстуру.
  const gunItem = system => {
    const w = weaponFor(system);
    return { ...w, type: "weapon", system: { equipped: true, ...w.system } };
  };

  it("тяжёлое оружие в одиночку — рук хватает, предупреждать не о чем", () => {
    const heavy = gunItem({ weaponClass: "heavy" });
    showAttackDialog(attacker({ items: [heavy] }), heavy);
    const html = captured.dialog.content;

    expect(html).not.toContain("Не хватает рук");
  });

  it("тяжёлое оружие + уже надетый щит — рук не хватает, предупреждение", () => {
    const heavy  = gunItem({ weaponClass: "heavy" });
    const shield = { id: "shield-1", type: "weapon",
      system: { weaponClass: "melee", equipped: true, shieldAP: 5 }, getFlag: () => undefined };
    showAttackDialog(attacker({ items: [heavy, shield] }), heavy);
    const html = captured.dialog.content;

    expect(html).toContain("Не хватает рук: нужно 2, свободно 1");
  });

  it("пистолет с Independent — предупреждения нет (0 рук)", () => {
    const gun = gunItem({ weaponClass: "pistol", weaponProps: [{ key: "independent" }] });
    showAttackDialog(attacker({ items: [gun] }), gun);
    expect(captured.dialog.content).not.toContain("Не хватает рук");
  });

  it("рукопашное — предупреждения нет вовсе (только дальнобойное)", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(captured.dialog.content).not.toContain("Не хватает рук");
  });

  // Рука на поводьях/руле (стр. 477) — не входит в статичный бюджет
  // hands.mjs (он не знает про скорость Хода), учитывается только тут.
  describe("верхом — рука на поводьях/руле (module/rules/mount.mjs handsNeeded)", () => {
    beforeEach(() => {
      globalThis.game.actors = [{ uuid: "Actor.bike", type: "vehicle", system: {} }];
    });

    it("пистолет (1 рука) верхом на скакуне без Черт — как раз впритык (1 в руке + 1 на поводьях = 2)", () => {
      const gun = gunItem({ weaponClass: "pistol" });
      showAttackDialog(attacker({ items: [gun], mount: { uuid: "Actor.bike", speed: "still" } }), gun);
      const html = captured.dialog.content;
      expect(html).not.toContain("Не хватает рук");
    });

    it("тяжёлое оружие (2 руки) верхом — рук не хватает: одна занята поводьями", () => {
      const heavy = gunItem({ weaponClass: "heavy" });
      showAttackDialog(attacker({ items: [heavy], mount: { uuid: "Actor.bike", speed: "still" } }), heavy);
      expect(captured.dialog.content).toContain("Не хватает рук: нужно 2, свободно 1");
      expect(captured.dialog.content).toContain("из них на поводьях/руле: 1");
    });

    it("не верхом (mount.uuid не задан) — та же связка (пистолет) не тревожная", () => {
      const gun = gunItem({ weaponClass: "pistol" });
      showAttackDialog(attacker({ items: [gun] }), gun);
      const html = captured.dialog.content;
      expect(html).not.toContain("Не хватает рук");
    });
  });
});

describe("Хват дальнобойного: 6 отложенных потребителей (wdbc-8vp1/aj6t/mu6v/eduq/cnju/fy33)", () => {
  // Форма как у настоящих документов пака: installedOn лежит в system, а все
  // числовые/строковые эффекты мода — во ВЛОЖЕННОМ system.effects (схема
  // module/data/item/weapon-mod.mjs — там effects это SchemaField). Раньше
  // хелпер клал эффекты плоско в system, и тесты зеленели на форме, которой у
  // реальных модов не бывает: DataModel такое поле просто отбрасывает (wdbc-xwe0).
  const modOn = (weaponId, effects, over = {}) => ({
    id: over.id ?? "mod-1", type: "weaponMod", name: over.name ?? "Мод",
    system: { installedOn: weaponId, effects: { ...effects } }
  });
  const talentWithCapability = (name, capabilityKey) => ({
    type: "talent", name, system: {}, getFlag: () => undefined,
    flags: { "warhammer-dbc": { mechanics: [
      { id: "g1", operator: "AND", entries: [{ id: "e1", kind: "capability", capabilityKey, label: "" }] }
    ] } }
  });

  describe("Pistol Grip (wdbc-8vp1)", () => {
    it("даёт винтовке Хват «1р», которого нет в её sys.grips", () => {
      const rifle = weaponFor({ weaponClass: "basic", grips: "2р", range: 100 });
      const mod = modOn(rifle.id, { grantsGrip: "1р", gripRangeMult: 0.5 });
      showAttackDialog(attacker({ items: [rifle, mod] }), rifle);
      expect(atkOption("atk-grip", "1р")).not.toBe("");
    });

    it("Rng ×0.5 применяется только пока выбран именно этот Хват", () => {
      const rifle = weaponFor({ weaponClass: "basic", grips: "1р (2р)", range: 100 });
      const mod = modOn(rifle.id, { grantsGrip: "1р", gripRangeMult: 0.5 });
      showAttackDialog(attacker({ items: [rifle, mod] }), rifle);
      // Хват "1р" — стартовый (первый в grips), значит уже применён (полосы
      // дальности "Дистанции" считаются от gripRange, не голого sys.range).
      expect(captured.dialog.content).toContain("RNG 100 м ×0.5 на этом Хвате = 50 м");

      resetCaptured();
      const rifle2р = weaponFor({ weaponClass: "basic", grips: "1р (2р)", range: 100 },
        { flags: { "warhammer-dbc.hudGrip": "2р" } });
      const mod2р = modOn(rifle2р.id, { grantsGrip: "1р", gripRangeMult: 0.5 });
      showAttackDialog(attacker({ items: [rifle2р, mod2р] }), rifle2р);
      expect(captured.dialog.content).toContain("RNG 100 м<");
    });
  });

  describe("Secondary Grip (wdbc-aj6t)", () => {
    it("бонус от бедра — без Прицеливания и НЕ хватом «1р»", () => {
      const rifle = weaponFor({ weaponClass: "basic", rof_semi: 2, rof_full: 4, grips: "2р" });
      const mod = modOn(rifle.id, { hipFireSemiMod: 5, hipFireFullMod: 10, hipFireSuppressionMod: 15 });
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "none" }), rifle);
      expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. +5 | Мод, от бедра +5");
      expect(atkChoice("atk-rof", "full")).toBe("Длинная очередь, 4 выстр. ±0 | Мод, от бедра +10 | Длинная очередь −10");
      expect(atkChoice("atk-rof", "suppression"))
        .toBe("Подавление автоматом, 4 выстр. −5 | Мод, от бедра +15 | Подавление автоматом −20 | Цели проходят тест на Подавление с −20");
    });

    it("не работает хватом «1р» (Pistol Grip на той же винтовке)", () => {
      const rifle = weaponFor({ weaponClass: "basic", rof_semi: 2, grips: "1р (2р)" });
      const secGrip = modOn(rifle.id, { hipFireSemiMod: 5 }, { id: "m1" });
      showAttackDialog(attacker({ items: [rifle, secGrip], aiming: "none" }), rifle);
      // gripKey стартует с "1р" (первый в grips) — бонус от бедра не должен примешаться.
      expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. ±0");
    });

    it("не работает во время Прицеливания", () => {
      const rifle = weaponFor({ weaponClass: "basic", rof_semi: 2, grips: "2р" });
      const mod = modOn(rifle.id, { hipFireSemiMod: 5 });
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "half" }), rifle);
      expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. ±0");
    });
  });

  describe("Double Grip (wdbc-mu6v)", () => {
    it("без Таланта — пистолет только «1р», выбирать не из чего", () => {
      const pistol = weaponFor({ weaponClass: "pistol" });
      showAttackDialog(attacker({ items: [pistol] }), pistol);
      expect(atkField("atk-grip")).toBe("");
    });

    it("с Талантом — пистолет получает «2р», Прицеливание +15/+30, очереди +5/+10", () => {
      const pistol = weaponFor({ weaponClass: "pistol", rof_semi: 2, rof_full: 4 });
      const talent = talentWithCapability("Double Grip / Двойной Хват", "weapon.doubleGripPistol");
      pistol.getFlag = (ns, key) => (key === "hudGrip" ? "2р" : undefined);
      showAttackDialog(attacker({ items: [pistol, talent], aiming: "half" }), pistol);
      expect(atkOption("atk-grip", "2р")).not.toBe("");
      expect(atkReceipt().text).toContain("Полу-прицеливание +10\nДвойной Хват +5");
      expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 2 выстр. +5 | Двойной Хват +5");
      expect(atkChoice("atk-rof", "full")).toContain("Двойной Хват +10");

      showAttackDialog(attacker({ items: [pistol, talent], aiming: "full" }), pistol);
      expect(atkReceipt().text).toContain("Полное Прицеливание +20\nДвойной Хват +10");
    });
  });

  describe("Accurate / Меткое (wdbc-1rno.5): удвоение бонуса Прицеливания на одиночном выстреле", () => {
    it("одиночный выстрел Метким оружием с Прицеливанием — бонус ×2 в итоговом пороге", async () => {
      // reliable (wdbc-x1nz.2.61): без него rv=96 клинит вместо обычного
      // промаха — здесь важен только Порог в карточке, не сам Клин.
      const rifle = weaponFor({ weaponProps: [{ key: "accurate" }, { key: "reliable" }] });
      const p = showAttackDialog(attacker({ items: [rifle], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p, {
        "#atk-rof option:checked": { value: "single", dataset: { bonus: "10" } }
      });
      // 45 BS + 10 (Одиночный выстрел) + 20 (Прицеливание ×2, было бы 10) = 75.
      expect(thresholdInCard()).toBe(75);
    });

    it("та же связка, но режим Короткой очереди — бонус обычный, без удвоения", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "accurate" }, { key: "reliable" }], rof_semi: 2 });
      const p = showAttackDialog(attacker({ items: [rifle], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p, {
        "#atk-rof option:checked": { value: "semi", dataset: { bonus: "0" } }
      });
      // 45 BS + 0 (Короткая очередь) + 10 (Прицеливание, без удвоения) = 55.
      expect(thresholdInCard()).toBe(55);
    });

    it("без Меткого — обычный бонус Прицеливания на одиночном выстреле, без удвоения", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] });
      const p = showAttackDialog(attacker({ items: [rifle], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p, {
        "#atk-rof option:checked": { value: "single", dataset: { bonus: "10" } }
      });
      // 45 BS + 10 (Одиночный выстрел) + 10 (Прицеливание, без Меткого) = 65.
      expect(thresholdInCard()).toBe(65);
    });
  });

  describe("Aim Focus/Фокус на Прицеле (wdbc-1rno.5): продление не тратится дальнобойной атакой", () => {
    // Проверяем ВОССТАНОВЛЕНИЕ, а не «отсутствие записи»: прежний assert
    // («ни одного update с system.aiming») проходил только потому, что в
    // стенде нет активного Encounter — в бою ОД за саму атаку списывает
    // spendActionPoints, а он зовёт _maybeClearAiming и уже сбросил прицел в
    // "none" до этой строки. Пустой патч оставлял Талант без эффекта со
    // второго выстрела (приёмка стопки #482-#504).
    it("продление активно (\"pending\"), дальнобойная атака — system.aiming остаётся прежним", async () => {
      const rifle = weaponFor();
      const actor = attacker({ items: [rifle], aiming: "half",
        flags: { "warhammer-dbc.aimFocusExtended": "pending" } });
      const p = showAttackDialog(actor, rifle);
      captured.dice = [96];
      await pressRoll(p);
      expect(actor.updates).toContainEqual({ "system.aiming": "half" });
      expect(actor.updates.some(u => u["system.aiming"] === "none")).toBe(false);
    });

    it("продление активно (\"armed\"), рукопашная атака — всё равно сбрасывается (только «все его стрелковые атаки»)", async () => {
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = attacker({ items: [sword], aiming: "full",
        flags: { "warhammer-dbc.aimFocusExtended": "armed" } });
      const p = showAttackDialog(actor, sword);
      captured.dice = [96];
      await pressRoll(p);
      expect(actor.updates).toContainEqual({ "system.aiming": "none" });
    });

    it("нет продления — обычный сброс на дальнобойной атаке (регресс находки 1)", async () => {
      const rifle = weaponFor();
      const actor = attacker({ items: [rifle], aiming: "half" });
      const p = showAttackDialog(actor, rifle);
      captured.dice = [96];
      await pressRoll(p);
      expect(actor.updates).toContainEqual({ "system.aiming": "none" });
    });
  });

  describe("Sniper Assassin/Снайпер-Убийца (wdbc-1rno.2): Полное Прицеливание + Меткое + Одиночный", () => {
    // Прицеливание читается из снимка, переданного в бросок (opts.aiming), а
    // не из actor.system.aiming: к моменту броска диалог уже записал туда
    // "none" (а в бою это делает ещё и списание ОД). По живому полю условие
    // не выполнялось никогда, и Талант не срабатывал вовсе — атака не
    // становилась Незримой (приёмка стопки #482-#504).
    function sniper(items) {
      const talent = { id: "t-sa", type: "talent", name: "Sniper Assassin / Снайпер-Убийца",
        system: {}, getFlag: () => undefined };
      const a = attacker({ items: [...items, talent], aiming: "full" });
      // Живой Foundry ПРИМЕНЯЕТ патч к актору, а базовый стенд только копит
      // его в a.updates — именно поэтому «читаем actor.system.aiming» и
      // выглядело рабочим на стенде, не работая за столом. Здесь применяем,
      // чтобы тест ловил мутацию «вернуть чтение живого поля».
      const push = a.update;
      a.update = async data => {
        await push(data);
        if ("system.aiming" in data) a.system.aiming = data["system.aiming"];
      };
      return a;
    }

    it("Талант есть, Полное Прицеливание — атака Незримая (Уклонение заблокировано)", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "accurate" }] });
      setTargets([actorFor({})]);
      const actor = sniper([rifle]);
      const p = showAttackDialog(actor, rifle);
      captured.dice = Array(32).fill(5);
      await pressRoll(p, { "#atk-rof option:checked": { value: "single", dataset: { bonus: "10" } } });
      expect(captured.chat.at(-1).content).toContain("wh-unseen-locked");
    });

    it("того же Таланта нет — атака обычная, Уклонение доступно", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "accurate" }] });
      setTargets([actorFor({})]);
      const actor = attacker({ items: [rifle], aiming: "full" });
      const p = showAttackDialog(actor, rifle);
      captured.dice = Array(32).fill(5);
      await pressRoll(p, { "#atk-rof option:checked": { value: "single", dataset: { bonus: "10" } } });
      expect(captured.chat.at(-1).content).not.toContain("wh-unseen-locked");
    });
  });

  describe("Tracking Aim/Прицел на Упреждение (wdbc-1rno.5): гасит штраф «Цель Бежит»", () => {
    function runningTarget() {
      const t = actorFor({});
      t.getFlag = (ns, key) => (key === "running" ? true : undefined);
      return t;
    }

    it("trackingAimActive активен, дальнобойная атака по бегущей цели — штраф погашен", () => {
      const rifle = weaponFor();
      setTargets([runningTarget()]);
      const actor = attacker({ items: [rifle], flags: { "warhammer-dbc.trackingAimActive": true } });
      showAttackDialog(actor, rifle);
      expect(captured.dialog.content).toContain("Цель Бежит: штраф −20 погашен");
      expect(atkReceipt().text).not.toContain("Цель бежит");
    });

    it("без trackingAimActive — обычный штраф −20", () => {
      const rifle = weaponFor();
      setTargets([runningTarget()]);
      const actor = attacker({ items: [rifle] });
      showAttackDialog(actor, rifle);
      expect(atkReceipt().text).toContain("Цель бежит −20");
      expect(captured.dialog.content).not.toContain("штраф −20 погашен");
    });

    it("trackingAimActive активен, но рукопашная — бонус +20 не задет (Талант чисто стрелковый)", () => {
      const sword = weaponFor({ weaponClass: "melee" });
      setTargets([runningTarget()]);
      const actor = attacker({ items: [sword], flags: { "warhammer-dbc.trackingAimActive": true } });
      showAttackDialog(actor, sword);
      expect(atkReceipt().text).toContain("Цель бежит +20");
    });

    it("дальнобойная атака по бегущей цели с активным trackingAimActive — снимает флаг после атаки", async () => {
      const rifle = weaponFor();
      setTargets([runningTarget()]);
      const actor = attacker({ items: [rifle], flags: { "warhammer-dbc.trackingAimActive": true } });
      const p = showAttackDialog(actor, rifle);
      captured.dice = [96];
      await pressRoll(p);
      expect(actor.updates.some(u => u["flags.warhammer-dbc.-=trackingAimActive"] === null)).toBe(true);
    });

    it("рукопашная атака — trackingAimActive не трогает (гейт !isMelee)", async () => {
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = attacker({ items: [sword], flags: { "warhammer-dbc.trackingAimActive": true } });
      const p = showAttackDialog(actor, sword);
      captured.dice = [96];
      await pressRoll(p);
      expect(actor.updates.some(u => "flags.warhammer-dbc.-=trackingAimActive" in u)).toBe(false);
    });
  });

  describe("Прицелы (wdbc-1rno.5, находка 12/12)", () => {
    it("Коллиматорный Прицел: +5 к порогу, только пока Прицеливание взято", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] });
      const mod = modOn(rifle.id, { aimAttackMod: 5 });
      const p = showAttackDialog(attacker({ items: [rifle, mod], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p);
      // 45 BS + 10 (Прицеливание) + 5 (Коллиматорный) = 60.
      expect(thresholdInCard()).toBe(60);
    });

    it("Коллиматорный Прицел: без Прицеливания бонуса нет", () => {
      const rifle = weaponFor();
      const mod = modOn(rifle.id, { aimAttackMod: 5 });
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "none" }), rifle);
      expect(atkReceipt().text).not.toContain("при Прицеливании");
    });

    it("Предсказатель Движения: гасит −20 «Цель Бежит» на дальнобойной, пока Прицеливание взято", () => {
      const rifle = weaponFor();
      const mod = modOn(rifle.id, { aimIgnoresRunning: true });
      const runner = actorFor({});
      runner.getFlag = (ns, key) => (key === "running" ? true : undefined);
      setTargets([runner]);
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "half" }), rifle);
      expect(captured.dialog.content).toContain("Цель Бежит: штраф −20 погашен");
      expect(atkReceipt().text).not.toContain("Цель бежит");
    });

    it("Предсказатель Движения: без Прицеливания штраф остаётся", () => {
      const rifle = weaponFor();
      const mod = modOn(rifle.id, { aimIgnoresRunning: true });
      const runner = actorFor({});
      runner.getFlag = (ns, key) => (key === "running" ? true : undefined);
      setTargets([runner]);
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "none" }), rifle);
      const html = captured.dialog.content;
      expect(atkReceipt().text).toContain("Цель бежит −20");
      expect(html).not.toContain("штраф −20 погашен");
    });

    // Целеуказатель (wdbc-1rno.38): «+5 на короткие очереди и +10 на длинные» —
    // к попаданию в пилюле режима, не к числу выстрелов. Требование RD/глаза/MIU
    // здесь снято (пустой requiresWorn) — его проверяет weapon-mod-worn-requirement.
    it("Целеуказатель: +5 в пилюле Короткой очереди, +10 в Длинной (−10 + 10 = ±0)", () => {
      const rifle = weaponFor({ rof_semi: 3, rof_full: 6 });
      const mod = modOn(rifle.id, { rofSemiAttackMod: 5, rofFullAttackMod: 10 });
      showAttackDialog(attacker({ items: [rifle, mod] }), rifle);
      const html = captured.dialog.content;
      expect(atkOption("atk-rof", "semi")).toContain('data-bonus="5"');
      expect(atkOption("atk-rof", "full")).toContain('data-bonus="0"');
      expect(html).toMatch(/value="single" data-bonus="10"/);
    });

    it("Целеуказатель: требование не выполнено — пилюли без бонуса", () => {
      const rifle = weaponFor({ rof_semi: 3, rof_full: 6 });
      const mod = modOn(rifle.id, { rofSemiAttackMod: 5, rofFullAttackMod: 10 });
      mod.system.requiresWorn = ["Retinal Display"];
      showAttackDialog(attacker({ items: [rifle, mod] }), rifle);
      const html = captured.dialog.content;
      expect(html).toMatch(/value="semi" data-bonus="0"/);
      expect(html).toMatch(/value="full" data-bonus="-10"/);
    });

    it("мод с невыполненным requiresWorn не даёт и «прицельных» бонусов окна (один список с getModEffects)", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] });
      const mod = modOn(rifle.id, { aimAttackMod: 5 });
      mod.system.requiresWorn = ["Bionic Eye"];
      const p = showAttackDialog(attacker({ items: [rifle, mod], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p);
      // 45 BS + 10 (Прицеливание), без +5 «бесполезного» прицела.
      expect(thresholdInCard()).toBe(55);
    });

    // «Для каждой атаки можно пользоваться только одним» прицелом (wdbc-1rno.40).
    const sightOn = (weaponId, id, name, effects) => {
      const m = modOn(weaponId, effects, { id, name });
      m.system.modGroup = "sights";
      return m;
    };
    const runnerTarget = () => {
      const runner = actorFor({});
      runner.getFlag = (ns, key) => (key === "running" ? true : undefined);
      return runner;
    };

    it("два прицела: в окне выбор прицела, по умолчанию первый — бонусы второго не складываются", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] });
      const coll = sightOn(rifle.id, "s1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 });
      const mp   = sightOn(rifle.id, "s2", "Motion Predictor / Предсказатель Движения", { aimIgnoresRunning: true });
      setTargets([runnerTarget()]);
      const p = showAttackDialog(attacker({ items: [rifle, coll, mp], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      const html = captured.dialog.content;
      expect(atkOption("atk-sight", "s1")).toContain(" selected>Коллиматорный Прицел");
      expect(atkChoice("atk-sight", "s2")).toBe("Предсказатель Движения");
      // Оба названы под оружием, у невыбранного сказано, почему он молчит.
      expect(html).toContain("Предсказатель Движения (выбран другой прицел)");
      expect(atkReceipt().text).toContain("Коллиматорный Прицел, при Прицеливании +5");
      // Предсказатель не выбран — бег цели не гасится.
      expect(atkReceipt().text).toContain("Цель бежит −20");
      captured.dice = [96];
      await pressRoll(p);
      // 45 BS + 10 Прицеливание + 5 Коллиматорный − 20 Цель Бежит = 40.
      expect(thresholdInCard()).toBe(40);
    });

    it("два прицела, на оружии выбран второй — действует только он", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] }, { flags: { "warhammer-dbc.hudSight": "s2" } });
      const coll = sightOn(rifle.id, "s1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 });
      const mp   = sightOn(rifle.id, "s2", "Motion Predictor / Предсказатель Движения", { aimIgnoresRunning: true });
      setTargets([runnerTarget()]);
      const p = showAttackDialog(attacker({ items: [rifle, coll, mp], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      expect(captured.dialog.content).toContain("Цель Бежит: штраф −20 погашен");
      expect(atkReceipt().text).not.toContain("Цель бежит");
      expect(atkOption("atk-sight", "s2")).toContain(" selected");
      captured.dice = [96];
      await pressRoll(p);
      // 45 + 10, без +5 Коллиматорного и без −20 бега.
      expect(thresholdInCard()).toBe(55);
    });

    it("один прицел — выбора в окне нет", () => {
      const rifle = weaponFor();
      const coll = sightOn(rifle.id, "s1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 });
      showAttackDialog(attacker({ items: [rifle, coll], aiming: "half" }), rifle);
      expect(atkField("atk-sight")).toBe("");
    });

    // Лазерный Прицел (Sahara 10, п.1): «+10 на одиночные выстрелы» — к попаданию в пилюле режима.
    it("Лазерный Прицел: пилюля Одиночного выстрела +10 сверх обычных +10, без Прицеливания тоже", () => {
      const rifle = weaponFor({ rof_single: 1, rof_semi: 3, rof_full: 6 });
      const mod = sightOn(rifle.id, "s1", "Laser Sight / Лазерный Прицел", { rofSingleAttackMod: 10 });
      showAttackDialog(attacker({ items: [rifle, mod], aiming: "none" }), rifle);
      const html = captured.dialog.content;
      expect(atkOption("atk-rof", "single")).toContain('data-bonus="20"');
      expect(html).toMatch(/value="semi" data-bonus="0"/);
    });

    // Омни-Прицел (task-e683): «комбинирует эффекты всех остальных прицелов» — своих чисел в моде нет,
    // они приходят из module/rules/sight-effects.mjs.
    it("Омни-Прицел: +5 Коллиматорного при Прицеливании, без Прицеливания — нет", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] });
      const omni = sightOn(rifle.id, "s1", "Omni-Sight / Омни-Прицел", {});
      const p = showAttackDialog(attacker({ items: [rifle, omni], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p);
      // 45 BS + 10 (Прицеливание) + 5 (Коллиматорный через Омни) = 60.
      expect(thresholdInCard()).toBe(60);
      resetCaptured();
      showAttackDialog(attacker({ items: [rifle, omni], aiming: "none" }), rifle);
      expect(atkReceipt().text).not.toContain("при Прицеливании");
    });

    it("Омни-Прицел: гасит −20 «Цель Бежит» при Прицеливании (как Предсказатель Движения), без него — нет", () => {
      const rifle = weaponFor();
      const omni = sightOn(rifle.id, "s1", "Omni-Sight / Омни-Прицел", {});
      setTargets([runnerTarget()]);
      showAttackDialog(attacker({ items: [rifle, omni], aiming: "half" }), rifle);
      expect(captured.dialog.content).toContain("Цель Бежит: штраф −20 погашен");
      expect(atkReceipt().text).not.toContain("Цель бежит");
      resetCaptured();
      setTargets([runnerTarget()]);
      showAttackDialog(attacker({ items: [rifle, omni], aiming: "none" }), rifle);
      expect(atkReceipt().text).toContain("Цель бежит −20");
    });

    it("Омни-Прицел: режимы огня получают +10 одиночному, +5 короткой, +10 длинной и называют прицел", () => {
      const rifle = weaponFor({ rof_single: 1, rof_semi: 3, rof_full: 6 });
      const omni = sightOn(rifle.id, "s1", "Omni-Sight / Омни-Прицел", {});
      showAttackDialog(attacker({ items: [rifle, omni] }), rifle);
      expect(atkOption("atk-rof", "single")).toContain('data-bonus="20"');
      expect(atkOption("atk-rof", "semi")).toContain('data-bonus="5"');
      expect(atkOption("atk-rof", "full")).toContain('data-bonus="0"');
    });

    it("Омни-Прицел вместе с Коллиматорным: бонусы не складываются (+5, а не +10)", async () => {
      const rifle = weaponFor({ weaponProps: [{ key: "reliable" }] }, { flags: { "warhammer-dbc.hudSight": "s2" } });
      const coll = sightOn(rifle.id, "s1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 });
      const omni = sightOn(rifle.id, "s2", "Omni-Sight / Омни-Прицел", {});
      const p = showAttackDialog(attacker({ items: [rifle, coll, omni], aiming: "half",
        characteristics: { bs: char(45) } }), rifle);
      captured.dice = [96];
      await pressRoll(p);
      expect(thresholdInCard()).toBe(60);   // 45 + 10 + 5, а не +10
    });

    it("Предсказатель Движения: рукопашная — бонус +20 цели-бегуна не задет", () => {
      const sword = weaponFor({ weaponClass: "melee" });
      const mod = modOn(sword.id, { aimIgnoresRunning: true });
      const runner = actorFor({});
      runner.getFlag = (ns, key) => (key === "running" ? true : undefined);
      setTargets([runner]);
      showAttackDialog(attacker({ items: [sword, mod], aiming: "half" }), sword);
      expect(atkReceipt().text).toContain("Цель бежит +20");
    });
  });

  describe("Commando (wdbc-eduq)", () => {
    it("без Таланта — карабин (Carbine) не получает «1р» сверх своего grips", () => {
      const carbine = weaponFor({ weaponClass: "basic", grips: "2р", weaponProps: [{ key: "carbine" }] });
      showAttackDialog(attacker({ items: [carbine] }), carbine);
      expect(atkOption("atk-grip", "1р")).toBe("");
    });

    it("с Талантом — карабин получает «1р» без гейта Отдачи", () => {
      const carbine = weaponFor({ weaponClass: "basic", grips: "2р", weaponProps: [{ key: "carbine" }] });
      const talent = talentWithCapability("Commando / Командо", "weapon.commandoCarbine");
      showAttackDialog(attacker({ items: [carbine, talent] }), carbine);
      expect(atkOption("atk-grip", "1р")).not.toBe("");
      expect(atkOption("atk-grip", "1р")).not.toContain(" disabled");
    });
  });

  describe("Recoil Suppressors (wdbc-cnju)", () => {
    const armorWith = mod => ({ id: "armor-1", type: "armor",
      system: { equipped: true, armorType: "flak" }, __mod: mod });

    it("без брони — Отдача блокирует «1р» как обычно", () => {
      const rifle = weaponFor({ weaponClass: "basic", grips: "1р (2р)",
        weaponProps: [{ key: "recoil", rating: 6 }] });
      showAttackDialog(attacker({ items: [rifle], characteristics: { bs: char(45), s: char(40) } }), rifle);
      expect(atkOption("atk-grip", "1р")).toContain(" disabled");
    });

    it("с надетой бронёй + активным модом «Подавители Отдачи» — гейт снят целиком", () => {
      const rifle = weaponFor({ weaponClass: "basic", grips: "1р (2р)",
        weaponProps: [{ key: "recoil", rating: 6 }] });
      const armor = { id: "armor-1", type: "armor", name: "Силовая броня",
        system: { equipped: true, armorType: "power" } };
      const suppressor = { id: "sup-1", type: "armorMod", name: "Подавители Отдачи",
        system: { installedOn: "armor-1", category: "powerSystem", activatable: false, active: false } };
      showAttackDialog(attacker({ items: [rifle, armor, suppressor],
        characteristics: { bs: char(45), s: char(40) } }), rifle);
      expect(atkOption("atk-grip", "1р")).not.toBe("");
      expect(atkOption("atk-grip", "1р")).not.toContain(" disabled");
    });
  });

  describe("Fanning / Быстрый Курок (wdbc-fy33)", () => {
    it("без Таланта — револьвер «1р» несёт обычный штраф −10 на Длинную очередь", () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      showAttackDialog(attacker({ items: [revolver] }), revolver);
      expect(atkChoice("atk-rof", "full")).toBe("Длинная очередь, 4 выстр. −10");
    });

    it("с Талантом, револьвер «1р» и свободная вторая рука — Длинная очередь без штрафа", () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      const talent = talentWithCapability("Fanning / Быстрый Курок", "weapon.fanningRevolver");
      showAttackDialog(attacker({ items: [revolver, talent] }), revolver);
      expect(atkChoice("atk-rof", "full")).toBe("Быстрый Курок, 2–4 выстр. ±0 | RoF по выбору, без бонуса Прицеливания");
    });

    it("та же связка, но вторая рука занята вторым пистолетом — штраф остаётся обычным", () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] }, { id: "rev-1" });
      revolver.type = "weapon";
      revolver.system.equipped = true;
      const other = { id: "p2", type: "weapon", name: "Второй пистолет",
        system: { weaponClass: "pistol", equipped: true, grips: "" }, getFlag: () => undefined };
      const talent = talentWithCapability("Fanning / Быстрый Курок", "weapon.fanningRevolver");
      showAttackDialog(attacker({ items: [revolver, other, talent] }), revolver);
      expect(atkChoice("atk-rof", "full")).toBe("Длинная очередь, 4 выстр. −10");
      expect(captured.dialog.content).not.toContain("Быстрый Курок");
    });

    it("с Талантом — поле выбора RoF (2..BS.b) появляется в разметке", () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      const talent = talentWithCapability("Fanning / Быстрый Курок", "weapon.fanningRevolver");
      showAttackDialog(attacker({ items: [revolver, talent],
        characteristics: { bs: char(47) } }), revolver);
      // BS.b от 47 = 4 — потолок max="4".
      expect(captured.dialog.content).toMatch(/id="atk-fanning-rof"[^>]*min="2"[^>]*max="4"/);
    });

    it("без Таланта — поля выбора RoF нет вовсе", () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      showAttackDialog(attacker({ items: [revolver] }), revolver);
      expect(captured.dialog.content).not.toMatch(/id="atk-fanning-rof"/);
    });

    it("Прицеливание не даёт бонуса в самом броске Длинной очереди с Быстрым Курком", async () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      const talent = talentWithCapability("Fanning / Быстрый Курок", "weapon.fanningRevolver");
      const p = showAttackDialog(attacker({ items: [revolver, talent], aiming: "half",
        characteristics: { bs: char(45) } }), revolver);

      captured.dice = [23, 6, 6, 6];   // атака + до 3 попаданий (длинная очередь: 1 за Успех, deg 3)
      await pressRoll(p, {
        "#atk-rof option:checked": { value: "full", dataset: { bonus: "0" } },
        "#atk-fanning-rof": "6"
      });
      // BS 45, без +10 Прицеливания (тот же rofCapOverride:6 уходит в бросок).
      expect(thresholdInCard()).toBe(45);
    });

    it("та же Прицеливание, но режим Короткой очереди — бонус применяется как обычно", async () => {
      const revolver = weaponFor({ weaponClass: "pistol", rof_semi: 2, rof_full: 4, grips: "1р",
        weaponProps: [{ key: "revolver" }] });
      const talent = talentWithCapability("Fanning / Быстрый Курок", "weapon.fanningRevolver");
      const p = showAttackDialog(attacker({ items: [revolver, talent], aiming: "half",
        characteristics: { bs: char(45) } }), revolver);

      captured.dice = [23, 6, 6];
      await pressRoll(p, {
        "#atk-rof option:checked": { value: "semi", dataset: { bonus: "0" } }
      });
      expect(thresholdInCard()).toBe(55);
    });
  });
});

describe("метка профиля — не категория (стр. 14)", () => {
  // «Unarmed Warrior», «Подавительный», «Булава (нимб втянут)» — метки
  // профилей, которых нет в MELEE_CATEGORIES: они не «другая голова» оружия
  // и не должны давать trained:false с ложным замком на Приёмы/Стойки.
  // Неизвестная метка трактуется как пустая категория — мягкий пропуск.
  it("профиль с неизвестной меткой не запирает тренировку", () => {
    const sword = weaponFor({ weaponClass: "melee", meleeCategory: "Меч",
      profiles: [{ label: "Подавительный", damage: "1d10" }] });
    // Без Melee Training (Меч): основной профиль честно заперт…
    showAttackDialog(attacker({ items: [sword] }), sword);
    expect(captured.dialog.content).toContain("Без Тренировки (Меч)");

    // …а альт-профиль с меткой-не-категорией — нет: категория неизвестна,
    // фильтр не применяется (тот же приём, что у предмета без meleeCategory).
    resetCaptured();
    showAttackDialog(attacker({ items: [sword] }), sword, { profileIdx: 0 });
    const html = captured.dialog.content;
    expect(html).not.toContain("Без Тренировки");
    expect(atkOption("atk-stance", "aggressive")).not.toBe("");
  });
});

describe("недоступный, но отмеченный вариант не уходит в бросок", () => {
  // readAttackForm читает :checked независимо от disabled — если смена Базы
  // сделала выбранный Приём недоступным, он сбрасывается на standard и в
  // пересобранном списке, и в самом броске (resolveSelectionSafe).
  it("смена Базы делает выбранный Приём недоступным — в форме standard", async () => {
    // Оглушить: «База: Стандартная/Натиск/Полная» — с Осторожной несовместим.
    const hammer   = weaponFor({ weaponClass: "melee", meleeCategory: "Молот" });
    // getFlag нужен конвейеру броска (поиск «сдвинуть место попадания»).
    const training = { ...talentFor("Melee Training / Рукопашная Тренировка", "Молот"),
      getFlag: () => undefined };
    const p = showAttackDialog(attacker({ items: [hammer, training], meleeBase: "standard" }), hammer);

    const maneuverEl = { innerHTML: "" };
    const form = attackForm({
      "#atk-char": "ws",
      "#atk-base option:checked": "careful",
      "#atk-maneuver option:checked": "stun",
      "#atk-maneuver": maneuverEl,
      "#atk-total-display": textNode()
    });
    captured.rerender(form);

    // Пересобранный список Приёмов: Оглушить исчез, выбрана Обычная Атака.
    expect(maneuverEl.innerHTML).toMatch(/value="standard"[^>]* selected/);
    expect(maneuverEl.innerHTML).not.toContain('value="stun"');

    // И бросок с той же формой уходит с Приёмом «Обычная Атака», не «Оглушить».
    await captured.press("roll", form);
    expect(captured.chat.at(-1).content).not.toContain("Оглушить");
    await p;
  });
});

describe("приём без оружия", () => {
  const kick = { label: "Пинок", wsBonus: -10, damage: "1d5-1+S.b",
                 damageType: "impact", pen: 0 };

  it("порог собирается из WS, приёма, стойки и усталости", async () => {
    captured.dice = [30, 4];
    const actor = attacker({ meleeStance: "aggressive", fatigue: { value: 1 } });
    await showAttackDialogNoWeapon(actor, kick);

    // WS 45 + 10 база − 10 приём + 10 стойка − 10 усталость = 45; бросок 30 → попадание.
    const card = captured.chat.at(-1).content;
    expect(card).toContain("<label>Порог</label><b>45</b>");
    expect(card).toContain("Попадание");
    expect(card).toContain("wh-dodge-btn");
  });

  // wdbc-x1nz.2.97 п.6: по Поваленной/Оглушённой цели +20 — тем же кодом,
  // что окно атаки (targetConditionAttackMods); раньше этот путь их терял.
  it.each([["Повалена", { prone: true }], ["Оглушена", { stunned: true }]])(
    "цель %s — +20 к порогу", async (_, conditions) => {
      captured.dice = [96];
      setTargets([actorFor({ conditions })]);
      await showAttackDialogNoWeapon(attacker(), kick);
      // WS 45 + 10 база − 10 приём + 20 = 65.
      expect(captured.chat.at(-1).content).toContain("<label>Порог</label><b>65</b>");
    });

  it("Ослеплённый бьёт без оружия с −30 WS (wdbc-x1nz.2.89)", async () => {
    captured.dice = [96];
    await showAttackDialogNoWeapon(attacker({ conditions: { blinded: true } }), kick);
    // WS 45 + 10 база − 10 приём − 30 = 15.
    expect(captured.chat.at(-1).content).toContain("<label>Порог</label><b>15</b>");
  });

  it("промах не предлагает защищаться", async () => {
    captured.dice = [96];
    await showAttackDialogNoWeapon(attacker(), kick);

    const card = captured.chat.at(-1).content;
    expect(card).toContain("Промах");
    expect(card).not.toContain("wh-dodge-btn");
    expect(card).not.toContain("wh-apply-dmg-btn");
  });

  it("урон кидается и вешается кнопкой применения", async () => {
    captured.dice = [10, 3];
    await showAttackDialogNoWeapon(attacker(), kick);

    // 1d5−1+S.b при S 40 (бонус 4): 3 − 1 + 4 = 6.
    const card = captured.chat.at(-1).content;
    expect(card).toContain('data-damage="6"');
    expect(card).toContain("Применить урон: 6 → Торс");
  });

  // wdbc-w8ws (Раковое Исцеление): доп. секция вызывающего кода при попадании
  // (не полагается на defButtons/unarmedDmgSection — своя произвольная кнопка).
  describe("techDef.hitSectionHtml", () => {
    const touch = { label: "Касание", wsBonus: 0, hitSectionHtml: "<button class=\"ch-apply-touch-btn\">Применить</button>" };

    it("попадание — секция вставлена в карточку", async () => {
      captured.dice = [30];
      await showAttackDialogNoWeapon(attacker(), touch);
      expect(captured.chat.at(-1).content).toContain("ch-apply-touch-btn");
    });

    it("промах — секции нет вовсе, хотя techDef её задаёт", async () => {
      captured.dice = [96];
      await showAttackDialogNoWeapon(attacker(), touch);
      expect(captured.chat.at(-1).content).not.toContain("ch-apply-touch-btn");
    });

    it("techDef без hitSectionHtml — не роняет, секции просто нет", async () => {
      captured.dice = [30, 3]; // второй куб — урон Пинка (techDef.damage)
      await showAttackDialogNoWeapon(attacker(), kick);
      expect(captured.chat.at(-1).content).not.toContain("ch-apply-touch-btn");
    });
  });
});

// Локус Сокрушения (стр. 31, module/constants/capabilities.mjs —
// "technique.baseFullAttack"): раз в Раунд любая рукопашная атака считается
// имеющей Базу «Полная Атака» (+30 вместо персистентного system.meleeBase).
describe("Локус Сокрушения: раз в Раунд База «Полная Атака»", () => {
  /** Актор с getFlag/setFlag — «раз-в-Раунд» метка хранится флагом на акторе. */
  function actorWithFlags(overrides = {}) {
    const a = attacker(overrides);
    const store = {};
    a.getFlag = (scope, key) => store[`${scope}.${key}`];
    a.setFlag = async (scope, key, value) => { store[`${scope}.${key}`] = value; };
    return a;
  }

  function grantCapability() {
    registerRuleSource("test", () => [{ id: "loc-sokrusheniya", label: "Локус Сокрушения",
      effects: [{ kind: "grantFlag", target: "technique.baseFullAttack" }] }]);
  }

  afterEach(() => { globalThis.game.combat = undefined; });

  describe("оружие (showAttackDialog)", () => {
    it("порог и бейдж отражают Базу «Полная Атака», пока способность не потрачена", () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      showAttackDialog(actorWithFlags({ items: [sword] }), sword);

      expect(dialogThreshold()).toBe(75);        // WS 45 + База «Полная Атака» +30
      expect(captured.dialog.content).toContain("Локус Сокрушения");
    });

    it("уже потраченная в этом Раунде — обычная персистентная База", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = actorWithFlags({ items: [sword] });
      await actor.setFlag("warhammer-dbc", "usageLimits.technique-baseFullAttack",
        { scope: "round", used: true, round: 1 });

      showAttackDialog(actor, sword);
      expect(dialogThreshold()).toBe(55);        // WS 45 + База «Стандартная» +10
      expect(captured.dialog.content).not.toContain("Локус Сокрушения");
    });

    it("бросок расходует способность до конца текущего Раунда", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = actorWithFlags({ items: [sword] });

      const p1 = showAttackDialog(actor, sword);
      await pressRoll(p1);
      expect(actor.getFlag("warhammer-dbc", "usageLimits.technique-baseFullAttack"))
        .toMatchObject({ round: 1 });

      const p2 = showAttackDialog(actor, sword);
      expect(dialogThreshold()).toBe(55);        // способность уже потрачена
      captured.dismiss();
      await p2;
    });

    it("закрытое окно не тратит способность", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = actorWithFlags({ items: [sword] });

      const p = showAttackDialog(actor, sword);
      captured.dismiss();
      await p;

      expect(actor.getFlag("warhammer-dbc", "usageLimits.technique-baseFullAttack")).toBeUndefined();
    });

    it("новый Раунд возвращает способность", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      const actor = actorWithFlags({ items: [sword] });
      const p1 = showAttackDialog(actor, sword);
      await pressRoll(p1);

      globalThis.game.combat = { round: 2 };
      showAttackDialog(actor, sword);
      expect(dialogThreshold()).toBe(75);
    });

    it("без активного Combat способность доступна всегда — раунд отследить нечем", () => {
      grantCapability();
      const sword = weaponFor({ weaponClass: "melee" });
      showAttackDialog(actorWithFlags({ items: [sword] }), sword);

      expect(dialogThreshold()).toBe(75);
    });

    it("на стрелковое оружие не действует", () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const weapon = weaponFor();
      showAttackDialog(actorWithFlags({ items: [weapon] }), weapon);

      expect(captured.dialog.content).not.toContain("Локус Сокрушения");
    });
  });

  describe("голыми руками (showAttackDialogNoWeapon)", () => {
    const kick = { label: "Пинок", wsBonus: -10, damage: "1d5-1+S.b",
                   damageType: "impact", pen: 0 };

    it("подменяет Базу на «Полная Атака» (+30 вместо +10)", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      captured.dice = [30, 4];
      await showAttackDialogNoWeapon(actorWithFlags(), kick);

      // WS 45 + 30 (Полная Атака) − 10 (Пинок) = 65.
      const card = captured.chat.at(-1).content;
      expect(card).toContain("<label>Порог</label><b>65</b>");
      expect(card).toContain("Локус Сокрушения");
    });

    it("расходуется за Раунд: вторая безоружная атака — обычная База", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const actor = actorWithFlags();
      captured.dice = [30, 4];
      await showAttackDialogNoWeapon(actor, kick);

      captured.dice = [30, 4];
      await showAttackDialogNoWeapon(actor, kick);

      // WS 45 + 10 (обычная База) − 10 (Пинок) = 45 — способность уже потрачена.
      const card = captured.chat.at(-1).content;
      expect(card).toContain("<label>Порог</label><b>45</b>");
      expect(card).not.toContain("Локус Сокрушения");
    });

    it("новый Раунд возвращает способность", async () => {
      globalThis.game.combat = { round: 1 };
      grantCapability();
      const actor = actorWithFlags();
      captured.dice = [30, 4];
      await showAttackDialogNoWeapon(actor, kick);

      globalThis.game.combat = { round: 2 };
      captured.dice = [30, 4];
      await showAttackDialogNoWeapon(actor, kick);

      const card = captured.chat.at(-1).content;
      expect(card).toContain("<label>Порог</label><b>65</b>");
    });
  });
});

describe("Запрещённый Приём (Cheap Shot): атака Реакцией, а не действием (wdbc-hmcx)", () => {
  afterEach(() => { globalThis.game.combat = undefined; });

  /**
   * Актор с экономикой действий (character несёт ОД/Реакции): actorFor
   * заворачивает всё, кроме items, в system — actor.type ставим отдельно,
   * это его читает ACTION_ECONOMY_ACTOR_TYPES (module/combat/action-economy.mjs).
   */
  function actorWithEconomy(overrides = {}) {
    const a = attacker({
      actionPoints: { value: 2, max: 2 },
      reactions:    { value: 1, max: 1, defenseValue: 0, defenseMax: 0 },
      ...overrides
    });
    a.type = "character";
    a.getFlag = () => undefined;   // canSpendReaction проверяет флаг "running"
    return a;
  }

  it("бейдж предупреждает, а другие Базы принудительно недоступны — персистентный Натиск игнорируется", () => {
    const dagger = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "cheapShot" }] },
      { name: "Скрытый клинок" });
    showAttackDialog(actorWithEconomy({ items: [dagger], meleeBase: "charge" }), dagger);
    const html = captured.dialog.content;

    expect(html).toContain("Запрещённый Приём: тратит Реакцию");
    expect(atkOption("atk-base", "standard")).toContain(" selected");
    // Charge/Полная Атака — не текущий выбор и не allowed, поэтому пилюли
    // совсем убраны из разметки (тот же приём, что у fullAttackForced/Тренировки).
    expect(atkOption("atk-base", "charge")).toBe("");
    expect(atkOption("atk-base", "fullatk")).toBe("");
    expect(dialogThreshold()).toBe(55);    // WS 45 + База «Стандартная» +10, не +20 Натиска
  });

  it("бросок тратит Реакцию, а не ОД", async () => {
    globalThis.game.combat = { started: true };
    const dagger = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "cheapShot" }] });
    const actor = actorWithEconomy({ items: [dagger] });

    await pressRoll(showAttackDialog(actor, dagger));

    expect(actor.updates).toContainEqual({ "system.reactions.value": 0 });
    expect(actor.updates.some(u => "system.actionPoints.value" in u)).toBe(false);
  });

  it("без запасных Реакций — атака не проводится, ОД тоже не списываются", async () => {
    globalThis.game.combat = { started: true };
    const dagger = weaponFor({ weaponClass: "melee", weaponProps: [{ key: "cheapShot" }] });
    const actor = actorWithEconomy({ items: [dagger], reactions: { value: 0, max: 1, defenseValue: 0, defenseMax: 0 } });

    await pressRoll(showAttackDialog(actor, dagger));

    expect(captured.warnings.some(w => w.includes("Реакци"))).toBe(true);
    expect(actor.updates.length).toBe(0);
  });

  it("обычное оружие без свойства — как раньше, тратит ОД, а не Реакцию", async () => {
    globalThis.game.combat = { started: true };
    const sword = weaponFor({ weaponClass: "melee" });
    const actor = actorWithEconomy({ items: [sword] });

    await pressRoll(showAttackDialog(actor, sword));

    expect(actor.updates).toContainEqual({ "system.actionPoints.value": 1 });
    expect(actor.updates.some(u => "system.reactions.value" in u)).toBe(false);
  });

  it("Хват «Хвост» временно даёт Cheap Shot: выбор запирает Базу и бейдж появляется", async () => {
    globalThis.game.combat = { started: true };
    // Оружие без своего Cheap Shot, но с альтернативным Хватом «Хвост» (стр.
    // 39, GRIPS.Хв.addProp) — тот же флаг, только ситуативный, не постоянный.
    const tail = weaponFor({ weaponClass: "melee", grips: "1р (Хв)" });
    const actor = actorWithEconomy({ items: [tail] });

    const p = showAttackDialog(actor, tail);
    // Хват по умолчанию — основной («1р»), Cheap Shot ещё не активен.
    expect(captured.dialog.content).not.toContain("Запрещённый Приём: тратит Реакцию");

    await pressRoll(p, { "#atk-grip option:checked": "Хв", "#atk-base option:checked": "charge" });

    // База принудительно standard даже при попытке форсировать Натиск в форме.
    expect(actor.updates).toContainEqual({ "system.reactions.value": 0 });
    expect(actor.updates.some(u => "system.actionPoints.value" in u)).toBe(false);
  });
});

// Числовой перевес 2к1/3к1 (wdbc-5il7, п.5): meleeContactCount с ОБРАТНЫМ
// обходом — считаем не врагов у атакующего, а «врагов цели» (т.е. атакующего
// и его союзников) в контакте с целью.
describe("Числ. перевес: автоотметка 2к1/3к1 по контактам у цели", () => {
  const prevCanvas = globalThis.canvas;

  beforeEach(() => {
    // grid.size 1 — doc.x/y читаются как метры напрямую (см. test/combat/
    // tactical-map.test.mjs), без пересчёта клетка↔пиксель↔метр.
    globalThis.canvas = { grid: { size: 1 }, tokens: { placeables: [] } };
  });

  afterEach(() => { globalThis.canvas = prevCanvas; });

  function contactToken({ x, y, disposition }) {
    return { document: { x, y, width: 1, height: 1, disposition } };
  }

  function setTargetToken(tt) {
    globalThis.game.user = { ...globalThis.game.user, targets: new Set([tt]) };
  }

  it("без цели на сцене — нет автоотметки, галочки снимаемы вручную", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    const html = captured.dialog.content;
    expect(html).toContain("Числ. перевес 2к1");
    expect(html).not.toMatch(/data-value="10"[^>]*checked/);
    expect(html).not.toMatch(/data-value="20"[^>]*checked/);
  });

  it("двое в контакте с целью — автоотмечена «2к1», «3к1» — нет", () => {
    const target = contactToken({ x: 0, y: 0, disposition: -1 });
    const ally1  = contactToken({ x: 1, y: 0, disposition: 1 });
    const ally2  = contactToken({ x: 0, y: 1, disposition: 1 });
    canvas.tokens.placeables = [target, ally1, ally2];
    setTargetToken(target);

    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    const html = captured.dialog.content;
    expect(html).toMatch(/data-value="10"[^>]*checked/);
    expect(html).not.toMatch(/data-value="20"[^>]*checked/);
    expect(html).toContain("в контакте с целью: 2");
  });

  it("трое и больше в контакте с целью — автоотмечена «3к1»", () => {
    const target = contactToken({ x: 0, y: 0, disposition: -1 });
    const allies = [
      contactToken({ x: 1, y: 0, disposition: 1 }),
      contactToken({ x: 0, y: 1, disposition: 1 }),
      contactToken({ x: -1, y: 0, disposition: 1 })
    ];
    canvas.tokens.placeables = [target, ...allies];
    setTargetToken(target);

    const sword = weaponFor({ weaponClass: "melee" });
    showAttackDialog(attacker({ items: [sword] }), sword);
    const html = captured.dialog.content;
    expect(html).toMatch(/data-value="20"[^>]*checked/);
    expect(html).not.toMatch(/data-value="10"[^>]*checked/);
  });
});

// Повален (стр. 30-31, wdbc-r5o7.2): «Стрельба по нему −20, рукопашная —
// +20» — тем же приёмом, что уже есть у Беспомощной цели (badge, безусловно,
// не через «Спецправила»).
describe("Повален (цель): wdbc-r5o7.2", () => {
  it("рукопашная атака по Поваленной цели получает +20 строкой чека", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor({ conditions: { prone: true } })]);
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(75); // WS 45 + База «Стандартная» 10 + Повален 20
    expect(atkReceipt().text).toContain("Цель Повалена +20");
  });

  it("стрелковая атака по Поваленной цели получает −20 строкой чека", () => {
    const weapon = weaponFor();
    setTargets([]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const baseline = dialogThreshold();

    setTargets([actorFor({ conditions: { prone: true } })]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(baseline - 20);
    expect(atkReceipt().text).toContain("Цель Повалена −20");
  });

  it("цель не Повалена — ни бейджа, ни модификатора", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor()]);
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(55); // WS 45 + База «Стандартная» 10, Повален не сработал
    expect(atkReceipt().text).not.toContain("Цель Повалена");
  });

  it("без цели вовсе — правило не срабатывает, не падает", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([]);
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(55);
    expect(atkReceipt().text).not.toContain("Цель Повалена");
  });

  // wdbc-r5o7.2 живая проверка (live-tester) нашла реальный баг: бейдж и
  // «холодный» charVal видели proneMod, а реальный бросок шёл через
  // thresholdParts/thresholdOf (updateTotal, кнопка «Бросок!») — там строки
  // для proneMod не было вовсе, и порог броска не менялся. Эти два теста
  // жмут «Бросок!» и читают порог ИЗ КАРТОЧКИ (thresholdInCard) — тем самым
  // путём, где баг жил, а не только «холодный» dialogThreshold() выше,
  // который бага не ловил (wpAttackMod уже включал proneMod с самого начала).
  it("реальный бросок рукопашной по Поваленной цели — порог в карточке тоже +20", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor({ conditions: { prone: true } })]);
    const p = showAttackDialog(attacker({ items: [sword] }), sword);
    await pressRoll(p);

    expect(thresholdInCard()).toBe(75); // WS 45 + База 10 + Повален 20
  });

  it("реальный бросок стрелковой по Поваленной цели — порог в карточке тоже −20", async () => {
    const weapon = weaponFor();
    setTargets([]);
    const baselineP = showAttackDialog(attacker({ items: [weapon] }), weapon);
    captured.dice = [23, 6];
    await pressRoll(baselineP);
    const baseline = thresholdInCard();

    setTargets([actorFor({ conditions: { prone: true } })]);
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    captured.dice = [23, 6];
    await pressRoll(p);

    expect(thresholdInCard()).toBe(baseline - 20);
  });
});

// Оглушение/Ступор (цель): wdbc-r5o7.3 — «все атаки по нему получают +20»,
// безусловно. Проверяется сразу реальным броском (thresholdInCard), не
// только «холодным» dialogThreshold — тот путь уже подвёл один раз у
// Поваленного (wdbc-r5o7.2, см. описание теста выше).
describe("Оглушение/Ступор (цель): wdbc-r5o7.3", () => {
  it("рукопашная атака по Оглушённой цели получает +20 — превью и реальный бросок", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor({ conditions: { stunned: true } })]);
    const p = showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(75); // WS 45 + База 10 + Оглушена 20
    expect(atkReceipt().text).toContain("Оглушение/Ступор цели +20");

    await pressRoll(p);
    expect(thresholdInCard()).toBe(75);
  });

  it("цель в Ступоре — тот же +20 (Ступор = Оглушение «для прочих эффектов»)", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor({ conditions: { dazed: true } })]);
    const p = showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(75);
    await pressRoll(p);
    expect(thresholdInCard()).toBe(75);
  });

  it("стрелковая атака по Оглушённой цели тоже +20 — превью и реальный бросок", async () => {
    const weapon = weaponFor();
    setTargets([]);
    const baselineP = showAttackDialog(attacker({ items: [weapon] }), weapon);
    captured.dice = [23, 6];
    await pressRoll(baselineP);
    const baseline = thresholdInCard();

    setTargets([actorFor({ conditions: { stunned: true } })]);
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    captured.dice = [23, 6];
    await pressRoll(p);

    expect(thresholdInCard()).toBe(baseline + 20);
  });

  it("цель не Оглушена и не в Ступоре — ни бейджа, ни модификатора", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([actorFor()]);
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(55);
    expect(atkReceipt().text).not.toContain("Оглушение/Ступор цели");
  });
});

// Мухи, субмутация "7" Wrapped in Chaos/Укутанный в Хаос (стр. 440-452,
// wdbc-1rno): «Все атаки по нему, полагающиеся на зрение, получают штраф
// −5... растёт по тиру Ран». Тот же приём проверки, что у Повален/Оглушена
// (dialogThreshold превью + thresholdInCard реального броска, wdbc-r5o7.2
// нашёл ровно такой баг расхождения между ними).
describe("Мухи (цель): wdbc-1rno", () => {
  function fliesTarget(label, tier) {
    return actorFor({
      items: [{ type: "mutation", name: "Wrapped in Chaos / Укутанный в Хаос", system: { submutation: { label } } }],
      wounds: { tier }
    });
  }

  it("здоровая цель с Мухами — −5 к стрелковой, бейдж, реальный бросок", async () => {
    const weapon = weaponFor();
    setTargets([fliesTarget("7", "healthy")]);
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);

    const baseline = dialogThreshold();
    expect(atkReceipt().text).toContain("Мухи цели −5");

    await pressRoll(p);
    expect(thresholdInCard()).toBe(baseline);
  });

  it("тяжело ранена — −15 вместо −5", () => {
    const weapon = weaponFor();
    setTargets([]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const baseline = dialogThreshold();

    setTargets([fliesTarget("7", "heavy")]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(baseline - 15);
    expect(atkReceipt().text).toContain("Мухи цели −15");
  });

  it("критически ранена (displayKey \"dying\") — −20", () => {
    const weapon = weaponFor();
    setTargets([]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const baseline = dialogThreshold();

    setTargets([fliesTarget("7", "dying")]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(baseline - 20);
  });

  it("другая субмутация той же Мутации (не «7») — не срабатывает", () => {
    const weapon = weaponFor();
    setTargets([]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);
    const baseline = dialogThreshold();

    setTargets([fliesTarget("4-5", "healthy")]);
    showAttackDialog(attacker({ items: [weapon] }), weapon);

    expect(dialogThreshold()).toBe(baseline);
    expect(atkReceipt().text).not.toContain("Мухи цели");
  });

  it("реальный бросок с Избирательной атакой по здоровой цели с Мухами — эскалация −10 в карточке", async () => {
    const weapon = weaponFor();
    setTargets([fliesTarget("7", "healthy")]);
    const p = showAttackDialog(attacker({ items: [weapon] }), weapon);
    const baselineNoAim = dialogThreshold(); // без прицела, −5 уже внутри

    await captured.press("roll", attackForm({ "#atk-aim option:checked": { dataset: { penalty: "-20" } } }));
    await p;

    // Порог в карточке: базовый (с −5 Мух) минус доп. −5 за эскалацию до −10,
    // минус −20 самой Избирательной атаки за место попадания.
    expect(thresholdInCard()).toBe(baselineNoAim - 5 - 20);
  });
});

// Жар Гнева, субмутация "8" Wrapped in Chaos/Укутанный в Хаос (стр. 440-452,
// wdbc-1rno): «...даёт штраф −10 на атаки в рукопашной против него и его
// союзников в радиусе 3м». Гейт книги «в Ярости ИЛИ связан рукопашной»
// сведён к «действует всегда при самой рукопашной атаке» (решение
// пользователя) — тот же приём проверки, что у Мух выше; радиус-скан до
// союзника-держателя уже покрыт unit-тестами module/rules/wrapped-in-
// chaos.mjs::wrathHeatAttackPenalty, здесь — только проводка в диалог.
describe("Жар Гнева (цель): wdbc-1rno", () => {
  function wrathHeatTarget(label) {
    return actorFor({
      items: [{ type: "mutation", name: "Wrapped in Chaos / Укутанный в Хаос", system: { submutation: { label } } }]
    });
  }

  it("держатель «8», рукопашная атака — штраф −10, бейдж, реальный бросок", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([wrathHeatTarget("8")]);
    const p = showAttackDialog(attacker({ items: [sword] }), sword);

    const baseline = dialogThreshold();
    expect(atkReceipt().text).toContain("Жар Гнева −10");

    await pressRoll(p);
    expect(thresholdInCard()).toBe(baseline);
  });

  it("та же цель, но стрелковая атака — штрафа нет", () => {
    const gun = weaponFor();
    setTargets([]);
    showAttackDialog(attacker({ items: [gun] }), gun);
    const baseline = dialogThreshold();

    setTargets([wrathHeatTarget("8")]);
    showAttackDialog(attacker({ items: [gun] }), gun);

    expect(dialogThreshold()).toBe(baseline);
    expect(atkReceipt().text).not.toContain("Жар Гнева");
  });

  it("другая субмутация той же Мутации (не «8») — не срабатывает", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    setTargets([]);
    showAttackDialog(attacker({ items: [sword] }), sword);
    const baseline = dialogThreshold();

    setTargets([wrathHeatTarget("2-3")]);
    showAttackDialog(attacker({ items: [sword] }), sword);

    expect(dialogThreshold()).toBe(baseline);
    expect(atkReceipt().text).not.toContain("Жар Гнева");
  });
});

// Галлюцинации, грань «Я маленький...» (стр. 168, wdbc-r5o7.8): «не может
// совершать Атаки» — жёсткий запрет, тот же приём, что Повален блокирует
// Натиск/Бег (movement-actions.mjs) — окно атаки не открывается вовсе.
describe("Галлюцинации («Я маленький...») блокируют Атаку", () => {
  const hallucinating9 = actor => { actor.getFlag = (_s, k) => k === "hallucinationEffect" ? 9 : undefined; return actor; };

  it("showAttackDialog — предупреждение, окно не открывается", async () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const a = hallucinating9(attacker({ items: [sword], conditions: { hallucinogenic: true } }));
    await showAttackDialog(a, sword);

    expect(captured.dialog).toBeNull();
    expect(captured.warnings.some(w => w.includes("Атак"))).toBe(true);
  });

  it("showAttackDialogNoWeapon — та же блокировка", async () => {
    const a = hallucinating9(attacker({ conditions: { hallucinogenic: true } }));
    await showAttackDialogNoWeapon(a, { label: "Пинок", wsBonus: -10, damage: "1d5-1+S.b", damageType: "impact", pen: 0 });

    expect(captured.dialog).toBeNull();
    expect(captured.warnings.some(w => w.includes("Атак"))).toBe(true);
  });

  it("грань 9 выпала, но Состояние уже снято — атака проходит как обычно", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const a = hallucinating9(attacker({ items: [sword], conditions: { hallucinogenic: false } }));
    showAttackDialog(a, sword);

    expect(captured.dialog).not.toBeNull();
    expect(captured.warnings.some(w => w.includes("Атак"))).toBe(false);
  });

  it("Состояние стоит, но выпала другая грань — атака проходит как обычно", () => {
    const sword = weaponFor({ weaponClass: "melee" });
    const a = attacker({ items: [sword], conditions: { hallucinogenic: true } });
    a.getFlag = (_s, k) => k === "hallucinationEffect" ? 1 : undefined;
    showAttackDialog(a, sword);

    expect(captured.dialog).not.toBeNull();
  });
});
