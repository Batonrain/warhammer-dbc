// module/rules/carapace-rollback.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чёрный Панцирь и цена Характеристик (корбук, ГЕНОСЕМЯ, pdf 485): «После
//  имплантации этого органа десантник «откатывает» уровень продвижения всех
//  Характеристик на 1 шаг назад в расчете дальнейшей цены в Опыте».
//
//  Уровни на момент операции запоминаются на самом импланте: купленное до неё
//  стоит как стоило, каждый следующий шаг — по цене предыдущего. Ушёл или снят
//  имплант — ушёл и откат, новая установка запоминает уровни заново.
//  Орган, выданный Геносемени при создании Астартес (grantedByItem), отката не
//  даёт: в списке органов расы (корбук, РАСЫ) его нет, он только у операции.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { CHAR_IMP_STEPS_ORDER } from "./legion-culture-grants.mjs";

const NS = "warhammer-dbc";
/** Флаг импланта: { ws: 2, bs: 0, … } — уровни продвижения на момент операции. */
export const CARAPACE_LEVELS_FLAG = "implantedAtLevels";

const isCarapace = item => item?.type === "implant" && itemHasName(item, "Black Carapace");

function levelsOf(actor) {
  return Object.fromEntries(Object.entries(actor?.system?.characteristics ?? {})
    .map(([key, c]) => [key, Math.max(0, CHAR_IMP_STEPS_ORDER.indexOf(c?.improvement))]));
}

/** Какой шаг таблицы цен берётся для шага step (0 — первый): после операции — предыдущий. */
export function carapacePriceStep(actor, charKey, step) {
  const organ = [...(actor?.items ?? [])].find(i => isCarapace(i) && i.flags?.[NS]?.installed);
  const level = Number(organ?.flags?.[NS]?.[CARAPACE_LEVELS_FLAG]?.[charKey]) || 0;
  return level > 0 && step >= level ? step - 1 : step;
}

/** Хуки: орган встал на место — запомнить уровни Характеристик той же записью. */
export function initCarapaceRollback() {
  const path = `flags.${NS}.${CARAPACE_LEVELS_FLAG}`;
  Hooks.on("preCreateItem", doc => {
    if (doc.parent?.documentName !== "Actor" || !isCarapace(doc)) return;
    const flags = doc.flags?.[NS] ?? {};
    if (flags.installed && !flags.grantedByItem) doc.updateSource({ [path]: levelsOf(doc.parent) });
  });
  Hooks.on("preUpdateItem", (item, changes) => {
    if (item.parent?.documentName !== "Actor" || !isCarapace(item) || item.flags?.[NS]?.installed) return;
    if (foundry.utils.getProperty(changes, `flags.${NS}.installed`)) foundry.utils.setProperty(changes, path, levelsOf(item.parent));
  });
}
