// test/combat/blood-wound-victims.test.mjs
//
// 597-r6, Замена Крови (core стр. 442): броски задетых Ранением.
//   1 Алкоголь — метка на 1 Раунд: тест против Загорания проваливается, Горение +1 кубик;
//   3 Свет / 6 Феромоны — попадание свойством (кнопка на каждого задетого);
//   7 Личинки — враги A−20, провал — Crippling (3); 10 Кислота — A−10, провал — Corrosive (3);
//   8 Магма / 9 Варп — шаблон 1d10 и кнопка урона на каждого; Варп: −5 против психосил (копится).

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  alcoholSoaked, alcoholBurningFormula, bloodHitLocation, bloodWarpHexRules, bloodWarpHexCount,
  BLOOD_ALCOHOL_FLAG, BLOOD_WARP_HEX_FLAG
} from "../../module/rules/blood-replacement.mjs";
import { resolveBloodWoundRolls, markBloodWarpHex, maybePostBloodWound } from "../../module/combat/blood-replacement.mjs";
import { HIT_LOCATIONS } from "../../module/constants/combat.mjs";

function person(id, { ag = 40, owner = true, immune = [] } = {}) {
  const flags = {};
  const a = {
    id, uuid: `Actor.${id}`, name: id, type: "character", isOwner: owner,
    items: immune.map((k, i) => ({ id: `im${i}`, name: "Иммунитет", type: "trait", system: {},
      flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
        { id: "e", kind: "capability", capabilityKey: `weaponPropertyImmunity.${k}`, label: "" }] }] } } })),
    system: { characteristics: { ag: { total: ag, bonus: 4 } }, conditions: {}, crippledWounds: [],
      armorCorrosion: {}, absorption: { armorOnly: { body: 4, head: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 } },
      wounds: { value: 10, max: 10, critical: 0 } },
    getFlag: (_ns, k) => flags[k], setFlag: async (_ns, k, v) => { flags[k] = v; },
    unsetFlag: async (_ns, k) => { delete flags[k]; },
    update: async d => {
      for (const [path, v] of Object.entries(d)) {
        const keys = path.split(".");
        let n = a;
        for (const k of keys.slice(0, -1)) n = (n[k] ??= {});
        n[keys.at(-1)] = v;
      }
      return d;
    }
  };
  return a;
}

let actors = {};
const origFromUuid = globalThis.fromUuid;
beforeEach(() => {
  resetCaptured();
  game.time = { worldTime: 100 };
  actors = {};
  globalThis.fromUuid = async u => actors[u] ?? null;
});
afterEach(() => { globalThis.fromUuid = origFromUuid; });
const reg = (...list) => list.forEach(a => { actors[a.uuid] = a; });

describe("чистые части", () => {
  it("Алкоголь: метка до срока включительно, Горение +1 кубик", () => {
    const a = person("x");
    a.setFlag("warhammer-dbc", BLOOD_ALCOHOL_FLAG, 106);
    expect(alcoholSoaked(a, 106)).toBe(true);
    expect(alcoholSoaked(a, 107)).toBe(false);
    expect(alcoholSoaked(person("y"), 0)).toBe(false);
    expect(alcoholBurningFormula("1d10", true)).toBe("1d10+1d10");
    expect(alcoholBurningFormula("2d10", false)).toBe("2d10");
  });

  it("место попадания по d100", () => {
    expect(bloodHitLocation(5, HIT_LOCATIONS)).toBe("Голова");
    expect(bloodHitLocation(50, HIT_LOCATIONS)).toBe("Торс");
    expect(bloodHitLocation(99, HIT_LOCATIONS)).toBe("Л. Нога");
  });

  it("Варп: −5 за каждую метку к тестам против психосил", () => {
    const a = person("x");
    expect(bloodWarpHexRules(a)).toEqual([]);
    a.setFlag("warhammer-dbc", BLOOD_WARP_HEX_FLAG, 2);
    const [r] = bloodWarpHexRules(a);
    expect(r.effects[0]).toMatchObject({ kind: "rollBonus", target: "psychicthreat", value: -10, auto: true });
  });
});

describe("броски задетых", () => {
  it("Алкоголь: носитель и задетые облиты на Раунд; чужих отметит ГМ", async () => {
    const c = person("Мутант"), v = person("Сосед"), foreign = person("Чужой", { owner: false });
    reg(c, v, foreign);
    const lines = await resolveBloodWoundRolls(c.uuid, 1, [c.uuid, v.uuid, foreign.uuid]);
    expect(alcoholSoaked(c, 106)).toBe(true);
    expect(alcoholSoaked(v, 106)).toBe(true);
    expect(alcoholSoaked(foreign, 106)).toBe(false);
    expect(lines.join(" ")).toMatch(/Чужой.*ГМ/);
  });

  it("Личинки: провал A−20 — рана Crippling (3); успех — ничего", async () => {
    const c = person("Мутант"), fail = person("Враг1", { ag: 30 }), pass = person("Враг2", { ag: 60 });
    reg(c, fail, pass);
    // Враг1: тест 50 > 10 — провал, место 50 → Торс; Враг2: тест 5 ≤ 40 — успех.
    captured.dice = [50, 50, 5];
    await resolveBloodWoundRolls(c.uuid, 7, [fail.uuid, pass.uuid]);
    expect(fail.system.crippledWounds).toEqual([expect.objectContaining({ location: "body", rating: 3 })]);
    expect(pass.system.crippledWounds).toEqual([]);
  });

  it("Кислота: провал A−10 — Corrosive (3) снимает AP; иммунный — без эффекта", async () => {
    const c = person("Мутант"), v = person("Сосед", { ag: 30 }), imm = person("Иммунный", { ag: 30, immune: ["corrosive"] });
    reg(c, v, imm);
    captured.dice = [90, 50, 90];
    const lines = await resolveBloodWoundRolls(c.uuid, 10, [v.uuid, imm.uuid]);
    expect(v.system.armorCorrosion.body).toBe(3);
    expect(imm.system.armorCorrosion.body).toBeUndefined();
    expect(lines[1]).toMatch(/иммунитет/);
  });

  it("Варп: метка копится", async () => {
    const v = person("Враг");
    reg(v);
    await markBloodWarpHex(v.uuid);
    await markBloodWarpHex(v.uuid);
    expect(bloodWarpHexCount(v)).toBe(2);
  });
});

describe("карточка Ранения", () => {
  const carrier = sub => {
    const a = person("Мутант");
    a.items = [{ type: "mutation", name: "Blood Replacement / Замена Крови", system: { submutation: { label: String(sub) } }, getFlag: () => undefined }];
    a.getActiveTokens = () => [];
    return a;
  };

  it("Личинки без задетых на сцене — кнопки бросков нет", async () => {
    await maybePostBloodWound(carrier(7), { netDamage: 3, damageType: "rending" });
    expect(captured.chat.at(-1).content).not.toMatch(/wh-blood-wound-roll-btn/);
  });

  it("Алкоголь: носитель задет сам — кнопка «Облить спиртом» есть и без соседей", async () => {
    await maybePostBloodWound(carrier(1), { netDamage: 3, damageType: "rending" });
    expect(captured.chat.at(-1).content).toMatch(/wh-blood-wound-roll-btn[^>]*data-sub="1"/);
  });
});

// ── Пассивы субмутаций (597-r6): записи пака + читатели ──
import { packDocById } from "../support/pack-doc.mjs";
import { hasRuleFlag } from "../../module/rules/flags.mjs";
import { acidPurgeFields, larvaeQualityAfter } from "../../module/rules/blood-replacement.mjs";
import { larvaeCorrode } from "../../module/combat/blood-replacement.mjs";
import { collectTestMods } from "../../module/rules/roll-mods.mjs";

const PACK = packDocById("packs-src/mutations/Общие_мутации", "WkKMDdEdcnrcPaKB");
function mutant(sub, extra = {}) {
  const item = { ...structuredClone(PACK), id: "br", system: { ...structuredClone(PACK.system), submutation: { label: String(sub) } },
    getFlag: (ns, k) => PACK.flags?.[ns]?.[k] };
  return { ...person("Мутант"), items: [item], ...extra };
}

describe("пассивы Замены Крови из пака", () => {
  it("возможности только у своей субмутации", () => {
    expect(hasRuleFlag(mutant(8), "damageResistance.subtype.flame")).toBe(true);
    expect(hasRuleFlag(mutant(9), "damageResistance.subtype.flame")).toBe(false);
    expect(hasRuleFlag(mutant(9), "mutation.bloodReplacement.warpSuccess")).toBe(true);
    expect(hasRuleFlag(mutant(10), "mutation.bloodReplacement.acidPurge")).toBe(true);
    expect(hasRuleFlag(mutant(7), "mutation.bloodReplacement.larvae")).toBe(true);
  });

  it("Феромоны: +20 к социальным — галочкой, не сами", () => {
    const mods = collectTestMods(mutant(6), { kind: "skill", skillKey: "charm", social: true });
    expect(mods.total).toBe(0);
    const pher = PACK.flags["warhammer-dbc"].mechanics[0].entries.filter(e => e.kind === "testMod" && e.when?.submutations?.includes("6"));
    expect(pher.map(e => [e.modScope, e.value, e.modAuto])).toEqual([["social", 20, false], ["social", 20, false]]);
  });

  it("Кислота: снимает Crippling и Piercing; без них — ничего", () => {
    const a = mutant(10);
    a.system.crippledWounds = [{ location: "body", rating: 3 }];
    a.system.piercingWounds = { body: 1, head: 0 };
    expect(acidPurgeFields(a)).toEqual({ "system.crippledWounds": [], "system.piercingWounds.body": 0 });
    expect(acidPurgeFields(mutant(10))).toBeNull();
    const notAcid = mutant(9);
    notAcid.system.crippledWounds = [{ location: "body", rating: 3 }];
    expect(acidPurgeFields(notAcid)).toBeNull();
  });

  it("Личинки: ступень Качества ниже, Poor — бесполезно", async () => {
    expect(larvaeQualityAfter("good")).toBe("common");
    expect(larvaeQualityAfter("common")).toBe("poor");
    expect(larvaeQualityAfter("poor")).toBeNull();
    const w = { uuid: "Item.w", name: "Цепной меч", type: "weapon", isOwner: true, system: { quality: "common" },
      update: async d => { w.system.quality = d["system.quality"]; } };
    actors[w.uuid] = w;
    expect(await larvaeCorrode(w.uuid, person("Мутант"))).toBe("poor");
    expect(w.system.quality).toBe("poor");
  });
});
