// module/rules/body-drug-immunity.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Иммунитет к стимуляторам и лекарствам (Machine (X), core стр. 108: «иммунен
//  к эффектам … болезней и ядов (а также стимуляторов и лекарств)»).
//
//  Возможность immunity.stimulantsMedicine: препарат категории «Медицина» или
//  «Наркотики» (стимуляторы) на такого получателя не действует — доза тратится,
//  как у иммунитета к ядам (sheets/tabs/drugs.mjs::applyDrug). Яды гасит своя
//  возможность poison.immune, Эликсиры книга здесь не называет.
// ════════════════════════════════════════════════════════════════════════════

import { hasRuleFlag, ruleFlagLabels } from "./flags.mjs";

export const BODY_DRUG_IMMUNE_CAPABILITY = "immunity.stimulantsMedicine";
export const BODY_DRUG_IMMUNE_CATEGORIES = Object.freeze(["medicine", "narcotic"]);

/**
 * Источник иммунитета получателя к этому препарату — подпись для карточки;
 * "" — препарат действует.
 */
export function bodyDrugImmunity(actor, drugSys) {
  if (!BODY_DRUG_IMMUNE_CATEGORIES.includes(drugSys?.drugCategory)) return "";
  if (!hasRuleFlag(actor, BODY_DRUG_IMMUNE_CAPABILITY)) return "";
  return ruleFlagLabels(actor, BODY_DRUG_IMMUNE_CAPABILITY)[0] || "Иммунитет к стимуляторам и лекарствам";
}
