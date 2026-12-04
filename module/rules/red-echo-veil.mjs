// module/rules/red-echo-veil.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Красное Эхо (XV, «Заклание», Основная книга, «Легионы»; пачка 11, 04.12.2026):
//  «+5 на психотесты и тесты ритуалов за каждый уровень истончения Завесы от
//  массовых смертей». От массовых смертей в таблице Завесы — два фактора сцены:
//  «Место массовой смерти» и «Активная война (тысячи жертв ежедневно)»
//  (constants/veil.mjs). Источник значения для правила legion.culture.redEcho.veil.
//  Отдельным модулем: читает сцену, в граф источников правил не входит (AGENTS.md).
// ════════════════════════════════════════════════════════════════════════════

import { VEIL_FACTORS } from "../constants/veil.mjs";
import { currentScene, readVeilForScene } from "../constants/scene-nexus.mjs";
import { registerValueSource } from "./resolve-test.mjs";

export const MASS_DEATH_FACTORS = ["massDeath", "activeWar"];

/** Ступени Завесы от массовых смертей в состоянии Завесы. */
export function massDeathVeilSteps(veil) {
  return VEIL_FACTORS.filter(f => MASS_DEATH_FACTORS.includes(f.key) && veil?.factors?.[f.key])
    .reduce((s, f) => s + f.value, 0);
}

function sceneOf(actor) {
  return actor?.token?.parent ?? currentScene();
}

registerValueSource("massDeathVeil", ctx => {
  const scene = sceneOf(ctx?.actor);
  if (!scene) return null;
  let steps = 0;
  try { steps = massDeathVeilSteps(readVeilForScene(scene)); } catch { return null; }
  return steps > 0 ? steps : null;
});
