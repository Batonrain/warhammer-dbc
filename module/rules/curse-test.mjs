// module/rules/curse-test.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Тест проклятья перед броском на расстройство (М3В, Сергей 26.12; Основная
//  книга, «Черты Легионов»): «в психологически травмирующей ситуации, что обычно
//  требовала бы бросок на ментальное расстройство, … МИ может потребовать тест».
//  Данные — поле curseTest { name, mod, fail } у легиона/ордена (constants/legions.mjs):
//    XV «Изменение Плоти» W+20 — провал: Лоялист → Отродье Хаоса, Хаосит → мутация
//      (Покровительство кроме Нургла — бросок как обычный); Колдун Рубрики подавляет;
//    Воины Богомолы «Боевая Дымка» W+10 — провал: Черта «Боевая Дымка» навсегда.
//  Проклятье — по геносемени (орден своё, иначе легиона). Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

import { getLegion } from "../constants/legions.mjs";
import { hasEliteArchetype } from "./predicates.mjs";

export const BATTLE_HAZE_TRAIT_ID = "BattleHazeTrt001";

/** Тест проклятья актора: { name, mod, fail, suppressed } или null. */
export function curseTestOf(actor) {
  const gs = actor?.system?.geneSeed;
  const legion = gs?.legion ? getLegion(gs.legion) : null;
  if (!legion || actor?.system?.race !== "astartes") return null;
  const chapter = gs.chapter ? legion.chapters.find(c => c.id === gs.chapter) : null;
  const t = chapter?.curseTest ?? legion.curseTest;
  if (!t) return null;
  const suppressed = t.fail === "fleshChange" && hasEliteArchetype(actor, "Rubric Sorcerer") ? "Колдун Рубрики" : "";
  return { ...t, suppressed };
}

/**
 * Провал «Изменения Плоти»: что дальше.
 * @returns {{kind:"spawn"}|{kind:"mutation", failed:boolean}}
 */
export function fleshChangeOutcome(actor) {
  if (actor?.system?.alignment === "loyalist") return { kind: "spawn" };
  const god = String(actor?.system?.patronGod ?? "").trim().toLowerCase();
  return { kind: "mutation", failed: !god || god === "nurgle" };
}
