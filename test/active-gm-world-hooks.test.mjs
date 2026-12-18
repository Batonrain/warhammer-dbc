// Хуки, что пишут общее состояние, исполняет один активный ГМ (приёмка #597):
// при двух ГМах game.user.isGM пускал обоих — сроки и карточки шли дважды, миграции задваивали щиты.
import { describe, it, expect } from "vitest";
import fs from "node:fs";

const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("activeGM вместо isGM", () => {
  it("updateWorldTime со сроками активаций/Инзорцизма/Монозависимого", () => {
    const src = read("module/hooks.mjs");
    // Такт времени мира: «now» = game.time.worldTime (возврат QA 03.12).
    const at = src.indexOf("clearExpiredActivations(now)");
    expect(at).toBeGreaterThan(0);
    const head = src.slice(src.lastIndexOf('Hooks.on("updateWorldTime"', at), at);
    expect(head).toContain("game.users.activeGM?.isSelf");
    expect(head).not.toMatch(/!game\.user\.isGM\)/);
  });
  // combatStart ядро зовёт только на клиенте, начавшем бой (Combat#startCombat → Hooks.callAll):
  // с activeGM пулы не восполнялись вовсе, если бой начал второй ГМ.
  it("восполнение пулов в начале боя — у того ГМа, кто его начал", () => {
    expect(read("module/hooks.mjs")).toContain("if (game.user.isGM) await refillResourcePoolsOnCombatStart(combat);");
  });
  it("конец боя: оба обработчика deleteCombat — один активный ГМ", () => {
    const parts = read("module/hooks.mjs").split('Hooks.on("deleteCombat", async combat => {').slice(1);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.slice(0, 400)).toContain("if (!game.users.activeGM?.isSelf) return;");
  });
  it("одноразовые обновления мира: один активный ГМ, по очереди, ключи версий объявлены", () => {
    const src = read("warhammer-dbc.mjs");
    const table = src.slice(src.indexOf("const WORLD_MIGRATIONS = ["), src.indexOf("await runMigrationGate("));
    expect(table).toContain("if (!game.users.activeGM?.isSelf) return;");
    expect(src.match(/runMigrationGate\(/g)).toHaveLength(1);
    const rows = [...table.matchAll(/\{ key: "(\w+)Version".*\},/g)];
    expect(rows.length).toBeGreaterThan(40);
    // Необъявленный ключ Foundry встречает исключением: обновление молча не шло бы никогда.
    const before = src.slice(0, src.indexOf("const WORLD_MIGRATIONS"));
    for (const [row, k] of rows) {
      expect(before, k).toContain(`"${k}Version"`);
      if (row.includes("tokens:")) expect(before, k).toContain(`"${k}TokensVersion"`);
    }
  });
});
