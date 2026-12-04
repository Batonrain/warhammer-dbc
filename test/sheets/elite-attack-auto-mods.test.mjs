// Порог атаки окна атаки получает auto-модификаторы правил (#586, QA прогоны 28–30).
// Был белый список — элитные Таланты, Артиллерия, Императивы, запись Конструктора
// болезни не доезжали, пока их id не вписывали руками. Теперь — всё, кроме того,
// что окно считает своей строкой (rules/attack-auto-mods.mjs).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { attackDialogAutoMods, ATTACK_DIALOG_OWN_AUTO } from "../../module/rules/attack-auto-mods.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const src = fs.readFileSync(path.join(ROOT, "module/sheets/attack-dialog.mjs"), "utf8");

describe("auto-модификаторы в Пороге атаки", () => {
  it("доходят элитные, Артиллерия, Императивы, Конструктор (болезнь), Ненависть, Момент, Крит", () => {
    const ids = ["vitkis.warSeer.hit", "gladiator.bestiarius", "weapon.ordnanceRecoil", "imperative.bs",
      "item.Тяжёлая болезнь.VQFgOOOvji34rxiI", "hatred.meleeBonus", "gladiator.momentum", "situational.crit", "situational.shock"];
    expect(attackDialogAutoMods(ids.map(ruleId => ({ ruleId, value: 1 }))).map(m => m.ruleId)).toEqual(ids);
  });
  it("Усталость — нет: окно считает её своей галочкой (иначе задвоение)", () => {
    expect(ATTACK_DIALOG_OWN_AUTO).toContain("situational.fatigue");
    expect(attackDialogAutoMods([{ ruleId: "situational.fatigue", value: -10 }])).toEqual([]);
    expect(src).toMatch(/attackFatigueApplies/);
  });
  it("окно атаки берёт autoMods через общий отбор, а не белый список", () => {
    expect(src).toContain("autoMods: attackDialogAutoMods(resolvedAttack.autoMods)");
  });
  it("окно атаки без оружия передаёт цель в контекст правил", () => {
    expect(src).toContain(`collectTestMods(actor, { kind: "attack", isMelee: true, unarmed: true, char: "ws", targetActor })`);
  });
});
