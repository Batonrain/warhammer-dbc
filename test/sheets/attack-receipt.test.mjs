// test/sheets/attack-receipt.test.mjs
// Чек окна атаки: порог разложен поимённо — модификации оружия, Таланты,
// режим огня, — и сумма строк обязана сойтись с показанным порогом.

import { describe, it, expect, beforeEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { atkChoice, atkReceipt } from "../support/attack-window.mjs";
import { actorFor, weaponFor, setTargets } from "../support/combat-fixtures.mjs";
import { named, withCuts, linesHtml } from "../../module/sheets/attack/receipt.mjs";
import { showAttackDialog } from "../../module/sheets/attack-dialog.mjs";

beforeEach(() => { resetCaptured(); setTargets([]); });

describe("строки чека", () => {
  it("имена сошлись с числом — стоят имена, не сошлись — одна общая строка", () => {
    const parts = [{ label: "Лазерный Прицел", value: 10 }, { label: "Утяжелённое", value: -10 }];
    expect(named("Модификации", 0, parts)).toBe(parts);
    expect(named("Модификации", 5, parts)).toEqual([{ label: "Модификации", value: 5 }]);
    expect(named("Модификации", 5)).toEqual([{ label: "Модификации", value: 5 }]);
  });

  it("скидка снимает штраф до нуля и в бонус не переходит", () => {
    const pen = [{ label: "Нога", value: -15 }];
    expect(withCuts(pen, [{ label: "А", value: 10 }, { label: "Б", value: 10 }]))
      .toEqual([...pen, { label: "А", value: 10 }, { label: "Б", value: 5 }]);
    expect(withCuts(pen, [{ label: "А", value: 0 }])).toEqual(pen);
  });

  it("число со знаком и цветом, слово вместо числа, крестик только у снимаемого", () => {
    expect(linesHtml([{ label: "Дым", value: -10, off: "common3" }])).toMatch(/^<div class="wa-line st-minus"><span>Дым<\/span> <b>−10<\/b><button[^>]*data-off="common3"/);
    expect(linesHtml([{ label: "Ослеплён", value: "провал" }])).toBe('<div class="wa-line st-minus"><span>Ослеплён</span> <b>провал</b></div>');
    expect(linesHtml([{ label: "Памятка", value: null }])).toBe('<div class="wa-line"><span>Памятка</span></div>');
  });
});

describe("порог поимённо: обвес и Таланты", () => {
  const mod = (id, name, effects, system = {}) => ({ id, name, type: "weaponMod", system: { installedOn: "w1", effects, ...system } });
  const rifle = () => weaponFor({ rof_single: 1, rof_semi: 3, rof_full: 0, grips: "2р" }, { id: "w1" });
  const semi = { "#atk-rof option:checked": { value: "semi", dataset: { bonus: "5" } } };
  const lines = text => text.split("\n");
  const total = text => lines(text).reduce((n, l) => n + Number(l.match(/[+−±]\d+$/)[0].replace("−", "-").replace("±", "")), 0);

  it("прицел, целеуказатель, насадка и Талант стоят своими строками, сумма равна порогу", () => {
    const w = rifle();
    showAttackDialog(actorFor({ aiming: "half", items: [w,
      mod("m1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 }, { modGroup: "sights" }),
      mod("m2", "Target Designator / Целеуказатель", { rofSemiAttackMod: 5 }),
      mod("m3", "Weighted / Утяжелённое", { attackMod: -10 }),
      { id: "t1", type: "talent", name: "Deadeye Shot / В Яблочко", system: {}, getFlag: () => undefined }
    ] }), w);

    expect(atkChoice("atk-rof", "semi")).toBe("Короткая очередь, 3 выстр. +5 | Целеуказатель +5");
    expect(atkChoice("atk-aim", "arm")).toBe("Рука правая −10 | В Яблочко +10 | Рука правая −20");

    const check = atkReceipt({ ...semi, "#atk-aim": "arm", "#atk-aim option:checked": { value: "arm", dataset: { penalty: "-10" } } });
    expect(lines(check.text)).toEqual([
      "BS +45", "Утяжелённое −10", "Полу-прицеливание +10", "Коллиматорный Прицел, при Прицеливании +5",
      "Целеуказатель +5", "Рука правая −20", "В Яблочко +10"
    ]);
    expect(total(check.text)).toBe(Number(check.total));
    expect(check.total).toBe("45");
  });

  it("без Прицеливания прицел молчит и в чеке его нет", () => {
    const w = rifle();
    showAttackDialog(actorFor({ aiming: "none", items: [w,
      mod("m1", "Collimator Sight / Коллиматорный Прицел", { aimAttackMod: 5 }, { modGroup: "sights" })] }), w);
    expect(atkReceipt().text).toBe("BS +45");
  });
});
