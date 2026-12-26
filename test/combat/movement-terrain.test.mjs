// test/combat/movement-terrain.test.mjs
//
// wdbc-r5o7.4: Ослеплён считает «весь незнакомый ландшафт Трудным +0» (тест
// нужен даже вне настоящей зоны) и получает «−20 против настоящего Трудного
// Ландшафта» (доп. штраф ТОЛЬКО когда токен и так уже в зоне). Проверяется
// через showDifficultTerrainDialog — effectiveTerrainInfo не экспортирована.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured, fakeHtml } from "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { showDifficultTerrainDialog } from "../../module/combat/movement-terrain.mjs";
import { DIFFICULT_TERRAIN_TYPE } from "../../module/regions/difficult-terrain.mjs";
import { packDocById } from "../support/pack-doc.mjs";

function actorFor(overrides = {}) {
  return {
    name: "Подставной",
    items: [],
    system: { characteristics: { ag: { total: 35 } }, ...overrides },
    getActiveTokens: () => []
  };
}

/** Токен без регионов вовсе — «чистая земля». */
function cleanTokenDoc() {
  return { regions: null };
}

/** Токен в настоящей зоне Трудного Ландшафта (−10, метка «Грязь»). */
function terrainTokenDoc(mod = -10, label = "Грязь") {
  return {
    regions: new Set([{
      behaviors: [{
        type: DIFFICULT_TERRAIN_TYPE, disabled: false,
        system: { extraMod: 0, activeProps: [{ key: "mud", mod, label }] }
      }]
    }])
  };
}

beforeEach(resetCaptured);

async function rollTerrain(agVal = 35, mod = "0") {
  await captured.dialog.buttons.roll.callback(fakeHtml({ "#tr-ag": agVal, "#tr-mod": mod }));
}

describe("Ослеплён — Трудный Ландшафт вне настоящей зоны (wdbc-r5o7.4)", () => {
  it("чистая земля, не Ослеплён — диалог не нужен (кнопка не появилась бы), но сам вызов не падает при mod 0", async () => {
    const actor = actorFor();
    await showDifficultTerrainDialog(actor, cleanTokenDoc());
    expect(captured.dialog.content).toContain("+0");
    expect(captured.dialog.content).not.toContain("Ослеплён");
  });

  it("Ослеплён на чистой земле — тест A+0, без доп. штрафа, метка «Ослеплён» без числа", async () => {
    const actor = actorFor({ conditions: { blinded: true } });
    await showDifficultTerrainDialog(actor, cleanTokenDoc());

    expect(captured.dialog.content).toContain("+0");
    expect(captured.dialog.content).toContain("Ослеплён");
    expect(captured.dialog.content).not.toContain("Ослеплён (−20)");
    // Подсказка не врёт про «SPD уже уменьшена зоной» — зоны физически нет.
    expect(captured.dialog.content).toContain("даже когда сама зона не размечена");
  });

  it("Ослеплён В настоящем Трудном Ландшафте — доп. −20 поверх штрафа зоны", async () => {
    const actor = actorFor({ conditions: { blinded: true } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));

    // −10 (зона) + −20 (Ослеплён против настоящего Трудного Ландшафта) = −30
    expect(captured.dialog.content).toContain("-30");
    expect(captured.dialog.content).toContain("Ослеплён (−20)");
    expect(captured.dialog.content).toContain("Грязь");
    expect(captured.dialog.content).toContain("SPD уже уменьшена вдвое зоной");
  });

  it("не Ослеплён, настоящая зона — штраф только от зоны, без Ослепления", async () => {
    const actor = actorFor();
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));

    expect(captured.dialog.content).toContain("-10");
    expect(captured.dialog.content).not.toContain("Ослеплён");
  });

  it("Потеря ОБОИХ глаз — тот же эффект, что явный blinded (производное, wdbc-r5o7.4)", async () => {
    const actor = actorFor({ conditions: { lostEyesCount: 2 } });
    await showDifficultTerrainDialog(actor, cleanTokenDoc());
    expect(captured.dialog.content).toContain("Ослеплён");
  });

  it("Потеря ОДНОГО глаза — не считается Ослеплением для ландшафта", async () => {
    const actor = actorFor({ conditions: { lostEyesCount: 1 } });
    await showDifficultTerrainDialog(actor, cleanTokenDoc());
    expect(captured.dialog.content).not.toContain("Ослеплён");
  });

  // wdbc-x1nz.2.89: «альтернативными чувствами (Sonar Sense, Unnatural
  // Senses) все штрафы Ослепления игнорируются» — и ландшафтные тоже.
  it("Ослеплён, но с Sonar Sense — ни Трудного Ландшафта, ни −20", async () => {
    const actor = actorFor({ conditions: { blinded: true } });
    actor.items.push({ type: "trait", name: "Sonar Sense / Сонарное Чувство", system: {}, getFlag: () => undefined });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).toContain("-10");
    expect(captured.dialog.content).not.toContain("Ослеплён");
  });

  it("реальный тест: Ослеплён на чистой земле, порог Ag+0 доходит до карточки чата", async () => {
    const actor = actorFor({ conditions: { blinded: true } });
    await showDifficultTerrainDialog(actor, cleanTokenDoc());
    await rollTerrain(35, "0");

    const card = captured.chat.at(-1).content;
    expect(card).toContain("<label>Порог</label><b>35</b>");
  });

  it("реальный тест: Ослеплён в настоящей зоне — порог падает на 30 (10 зона + 20 Ослепление)", async () => {
    const actor = actorFor({ conditions: { blinded: true } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    await rollTerrain(35, "0");

    const card = captured.chat.at(-1).content;
    expect(card).toContain("<label>Порог</label><b>5</b>"); // 35 − 30
  });
});

describe("Полёт — Трудный Ландшафт игнорируется на любой высоте (стр. 30, wdbc-x1nz.2)", () => {
  it("Приземная — зона под токеном полностью снимается, кнопка не появилась бы (mod 0)", async () => {
    const actor = actorFor({ movement: { altitude: "ground" } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).toContain("+0");
    expect(captured.dialog.content).toContain("Игнорирует: Грязь, Полёт");
  });

  it("Низкая/Высокая — тоже снимается (не только буквально упомянутая Приземная)", async () => {
    const actor = actorFor({ movement: { altitude: "high" } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-20, "Обломки"));
    expect(captured.dialog.content).toContain("+0");
  });

  it("«landed» (не летит) — зона действует как обычно, несмотря на Черту Flyer", async () => {
    const actor = actorFor({ movement: { altitude: "landed" } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).toContain("-10");
    expect(captured.dialog.content).toContain("Грязь");
  });

  it("altitude не выставлена вовсе — то же, что «landed», зона действует", async () => {
    const actor = actorFor();
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).toContain("-10");
  });

  it("реальный тест: летит на Приземной — порог без штрафа зоны доходит до карточки", async () => {
    const actor = actorFor({ movement: { altitude: "ground" } });
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    await rollTerrain(35, "0");
    const card = captured.chat.at(-1).content;
    expect(card).toContain("<label>Порог</label><b>35</b>");
  });
});

// wdbc-6rjtc.4: бросок брал ПЕРВЫЙ свой переброс под контекст теста (Ловкость),
// и Скват получал «Пустоту в Венах» (область char:ag, по книге — только в
// невесомости) на каждом Ландшафте. Переброс здесь — только с областью terrain.
describe("Переброс на Трудном Ландшафте — только свой, ландшафтный", () => {
  const asItem = doc => ({ id: doc._id, name: doc.name, type: doc.type, system: doc.system, flags: doc.flags,
                           getFlag: (scope, key) => doc.flags?.[scope]?.[key] });
  const VOID_IN_VEINS = packDocById("packs-src/traits", "PIbpL2lzqGFcW0LY");
  const BAREFOOT      = packDocById("packs-src/traits", "3MsfNfn6Ihq7Q0zq");

  it("Скват с Пустотой в Венах — ни в окне, ни в броске переброса нет", async () => {
    const actor = actorFor();
    actor.items.push(asItem(VOID_IN_VEINS));
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).not.toContain("Пустота в Венах");
    await rollTerrain(35, "0");
    expect(captured.chat.at(-1).content).not.toContain("Пустота в Венах");
  });

  it("Ратлинг босиком — переброс Босоногого и в окне, и в броске", async () => {
    const actor = actorFor();
    actor.items.push(asItem(BAREFOOT));
    await showDifficultTerrainDialog(actor, terrainTokenDoc(-10, "Грязь"));
    expect(captured.dialog.content).toContain("Босоногий (Трудный Ландшафт): переброс");
    await rollTerrain(35, "0");
    expect(captured.chat.at(-1).content).toContain("Босоногий (Трудный Ландшафт): отброшено");
  });
});

// Аудит 25.12, «досчитать руками»: Гравитонное (core стр. 168) — провал на 5+ в аномалии подбрасывает на 1d10м.
describe("Гравитонная аномалия — подброс на 1d10м", () => {
  const gravTokenDoc = () => ({
    regions: new Set([{
      behaviors: [
        { type: "gravitonZone", disabled: false, system: { attackerUuid: "Actor.s", radiusMeters: 3 } },
        { type: DIFFICULT_TERRAIN_TYPE, disabled: false, system: { extraMod: -30, activeProps: [] } }
      ]
    }])
  });
  it("провал на 5+ — карточка падения с высоты 1d10", async () => {
    const actor = actorFor();
    await showDifficultTerrainDialog(actor, gravTokenDoc());
    captured.dice = [96, 4, 6];
    await rollTerrain(35, "0");
    const all = captured.chat.map(m => m.content).join("\n");
    expect(all).toContain("подбрасывает его вверх");
    expect(all).toContain("Высота <b>4</b>м");
  });
  it("провал меньше 5 — обычное падение, без подброса", async () => {
    const actor = actorFor();
    await showDifficultTerrainDialog(actor, gravTokenDoc());
    captured.dice = [30];
    await rollTerrain(35, "0");
    const all = captured.chat.map(m => m.content).join("\n");
    expect(all).toContain("Персонаж падает!");
    expect(all).not.toContain("Высота");
  });
});
