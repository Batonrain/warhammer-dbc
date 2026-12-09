// test/apps/adaptation-creation-only.test.mjs
//
// Адаптация / Adaptation (Ветеран Долгой Войны, книга): «взятие Трейтов
// псайкеров возможно только при создании персонажа» (задача 4-d16e, макет
// одобрен Сергеем 27.11.2026): в окне выбора вне Мастера создания четыре
// Черты псайкеров видны серыми и не выбираются, с подсказкой; при создании
// (Мастер собирает выбор сам) доступны все 22.

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { mechChoiceRowsHtml, CREATION_ONLY_HINT } from "../../module/apps/mechanics.mjs";

const doc = packDocById("packs-src/traits/Элитные_архетипы/Ветеран_Долгой_Войны", "lM4lwQxLMWL6hWny");
const orGroup = doc.flags["warhammer-dbc"].mechanics.find(g => g.operator === "OR");
const PSYKER = ["Psyker / Псайкер", "Imperial Sanctioning / Имперское Санкционирование", "Chaos Psyker / Псайкер Хаоса", "Sorcerer / Чародей"];

describe("Адаптация: Черты псайкеров только при создании", () => {
  it("в данных помечены ровно четыре Черты псайкеров", () => {
    const marked = orGroup.entries.filter(e => e.creationOnly).map(e => e.sourceName).sort();
    expect(marked).toEqual([...PSYKER].sort());
    expect(orGroup.entries).toHaveLength(22);
  });

  it("окно вне создания: четыре серые и невыбираемые, с подсказкой; остальные 18 — как раньше", () => {
    const html = mechChoiceRowsHtml(orGroup.entries, { creation: false });
    const rows = html.split("</label>").filter(r => r.includes("mech-choice"));
    expect(rows).toHaveLength(22);
    const disabled = rows.filter(r => /\bdisabled\b/.test(r));
    expect(disabled).toHaveLength(4);
    for (const r of disabled) expect(r).toContain(CREATION_ONLY_HINT);
    expect(CREATION_ONLY_HINT).toMatch(/только при создании персонажа/);
    // Выбран по умолчанию — первый доступный, не серый.
    const checked = rows.find(r => /\bchecked\b/.test(r));
    expect(checked).not.toMatch(/\bdisabled\b/);
  });

  it("при создании персонажа доступны все 22", () => {
    const html = mechChoiceRowsHtml(orGroup.entries, { creation: true });
    expect(html).not.toMatch(/\bdisabled\b/);
  });
});
