// module/rules/gas.mjs — защита от вдыхаемого газа (справка Аудита spravka-gaz-0612, task-309e).
//
// Противогаз, Респиратор — +30 T, Фильтрационные Затычки — +20 (core стр. 243, 245), Респираторный
// Блок — по Качеству: Poor +20, Comm +30, Good/Best +40. Не складываются: берётся лучшая. Только
// против газа «Дыхание»; против «Контакт / Глаза» (Слезоточивый) не помогают. В окне теста те же
// предметы остаются галочкой (askOnly) — здесь бонус для бросков без окна (газовая бомба, облако, Кадило).
// Бионические Лёгкие Good/Best.Q — «как Best.Q респиратор» (+40, core стр. 263).

import { itemHasName } from "./predicates.mjs";

const GEAR = [["Gas Mask", 30], ["Respirator", 30], ["Filtration Plugs", 20]];
const UNIT_BY_QUALITY = { poor: 20, common: 30, good: 40, best: 40 };

/** Лучшая защита от вдыхаемого газа: { value, label } или null. */
export function gasProtectionBonus(actor) {
  let best = null;
  for (const i of actor?.items ?? []) {
    let value = 0;
    if (i?.type === "gear" && i.system?.equipped) value = GEAR.find(([n]) => itemHasName(i, n))?.[1] ?? 0;
    else if (i?.type === "implant" && i.system?.installed && itemHasName(i, "Respirator Unit")) value = UNIT_BY_QUALITY[i.system?.quality] ?? 30;
    else if (i?.type === "implant" && i.system?.installed && itemHasName(i, "Bionic Lungs") && ["good", "best"].includes(i.system?.quality)) value = 40;
    if (value > (best?.value ?? 0)) best = { value, label: String(i.name ?? "").split(" / ").pop() };
  }
  return best;
}
