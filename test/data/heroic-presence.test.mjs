// test/data/heroic-presence.test.mjs
//
// 585-venerable, Машины стр. 9: «Присутствие героя на поле боя даёт его воинам
// Храбрость, Сплочение и Прикрытие на 3 успеха». Трейт машины несёт ауру на всё
// поле (союзникам), аура выдаёт служебную Черту «Воодушевление Героя»:
// переброс неудачных тестов Морали (Храбрость) и +9 к Избеганию (Прикрытие 3×3).

import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import { packDocById } from "../support/pack-doc.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";

const HP = packDocById("packs-src/vehicle-traits", "YxuavBAcaqji11sJ");
const MARK = packDocById("packs-src/traits", "HeroicPresAura01");
const entries = doc => doc.flags["warhammer-dbc"].mechanics.flatMap(g => g.entries);

describe("Героическое Присутствие", () => {
  it("аура на поле боя союзникам выдаёт «Воодушевление Героя»", () => {
    const [aura] = entries(HP).filter(e => e.kind === "aura");
    expect(aura).toMatchObject({ auraAffects: "allies", auraIncludesSelf: false,
      sourceUuid: "Compendium.warhammer-dbc.traits.Item.HeroicPresAura01" });
    expect(Number(aura.auraRadius)).toBeGreaterThanOrEqual(1000);
  });

  it("Воодушевление: переброс Морали и +9 к Избеганию сами", () => {
    const es = entries(MARK);
    expect(es.find(e => e.kind === "reroll")).toMatchObject({ rerollScope: "morale" });
    const actor = { name: "Боец", type: "character", items: [{ ...MARK, id: "m", getFlag: () => undefined }],
      system: { characteristics: {}, conditions: {} } };
    expect(collectTestMods(actor, { kind: "skill", char: "ag", evasion: true }).total).toBe(9);
    expect(collectTestMods(actor, { kind: "skill", char: "ws" }).total).toBe(0);
  });
});
