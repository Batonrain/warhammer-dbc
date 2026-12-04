// module/rules/lernean.mjs
// Лернеец (Чемпион-Терминатор, core стр. 114): «не получает штрафов к Stealth от
// брони… Если он связан в Рукопашной с противниками меньше него Размером, он может
// стрелять, как если бы он не был связан, в том числе по целям вне рукопашной».

import { hasItemNamed } from "./req-atom.mjs";
import { sizeOf } from "./predicates.mjs";

export const hasLernean = actor => hasItemNamed(actor, "Lernean", ["talent"]);

/** Все, кто связывает, меньше Размером (и хоть один есть). */
export function lerneanUnbound(actor, lockers = []) {
  if (!lockers.length || !hasLernean(actor)) return false;
  return lockers.every(d => sizeOf(d?.actor ?? d) < sizeOf(actor));
}

/** Штраф брони к этому Навыку снят. */
export const lerneanIgnoresArmourPenalty = (actor, skill, value) => skill === "stealth" && value < 0 && hasLernean(actor);
