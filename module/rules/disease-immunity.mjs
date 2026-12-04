// module/rules/disease-immunity.mjs
// ════════════════════════════════════════════════════════════════════════
//  ИММУНИТЕТ К НЕГАТИВНЫМ ЭФФЕКТАМ БОЛЕЗНЕЙ (Метка Нургла, корбук, Метки) —
//  task-0469-c5ab.
//
//  Как собрано. Метка Нургла несёт возможность defence.diseaseEffectsImmune
//  (kind:"capability"). Болезнь (предмет типа disease) свою механику даёт
//  записями Конструктора — сейчас это kind:"charRecovery" («Гниль Нургла: T не
//  восстанавливается» и подобные, PR #524), которые собирает источник правил
//  «items» (rules/sources.mjs → item-rules.mjs::rulesFromItemMechanics) через
//  isItemActive. Значит иммунитет — это «болезнь у такого носителя не активна»:
//  isItemActive (apps/effects.mjs) отвечает false, и все её записи (и эффекты,
//  если ГМ добавит ActiveEffect вручную) гаснут тем же рубильником, что и у
//  снятой брони. Сам предмет-болезнь с листа не пропадает — его по-прежнему
//  видно, он просто «не действует».
//
//  Возможность читается НАПРЯМУЮ с предметов актора, а не через hasRuleFlag:
//  isItemActive зовёт сам сбор правил, и запрос правил изнутри него замкнул бы
//  круг (тот же довод и тот же приём, что в rules/vision-aids.mjs; см. раздел
//  про source-registry в AGENTS.md).
//
//  Активность носителя Метки спрашивается переданной функцией (isActive) — так
//  подавленная/выключенная мутация, выдающая иммунитет, его не даёт; сам этот
//  файл от apps/effects.mjs не зависит (effects.mjs его импортирует).
//  Предмет типа disease иммунитет выдавать не может: болезнь, гасящая сама себя
//  через isActive, дала бы бесконечный вопрос «активна ли я».
// ════════════════════════════════════════════════════════════════════════

import { itemHasKey } from "./item-marker.mjs";
import { itemHasName } from "./predicates.mjs";
import { isStuffOfNightmares } from "./stuff-of-nightmares.mjs";
import { lifeVirusHolds } from "./maester-talents.mjs";

export const DISEASE_IMMUNE_CAP = "defence.diseaseEffectsImmune";
export const DISEASE_CARRIER_CAP = "defence.diseaseCarrier";

/**
 * Хрупкая Кома: «Пока T существа 10 и ниже, оно теряет иммунитет ко всем
 * болезням, неважно какой у него был источник, кроме как от Stuff of
 * Nightmares». Болезнь — по system.active (без isItemActive: вопрос о
 * иммунитете не должен спрашивать сам себя).
 */
export function diseaseImmunityLost(actor) {
  const t = Number(actor?.system?.characteristics?.t?.total);
  if (!Number.isFinite(t)) return false;
  // Кома, которую носитель игнорирует (покровитель Нургла), иммунитета не снимает (ревью).
  return [...(actor?.items ?? [])].some(i => i?.type === "disease" && i.system?.active
    && Number(i.system?.immunityLossAtT) > 0 && t <= Number(i.system.immunityLossAtT)
    && !(i.system.immunePatron && String(actor?.system?.patronGod ?? "") === i.system.immunePatron));
}

function scanDiseaseProtection(actor, isActive, withCarrier) {
  const lost = diseaseImmunityLost(actor);
  // Вирус Жизни (Мейстер): пока держатся его Аблативные Раны — иммунитет к симптомам всех болезней (не к заражению).
  if (withCarrier && !lost && lifeVirusHolds(actor, Number(globalThis.game?.time?.worldTime) || 0)) return true;
  for (const it of actor?.items ?? []) {
    if (!it || it.type === "disease") continue;
    // Иммунитет потерян (Хрупкая Кома) — остаётся только Stuff of Nightmares.
    if (lost) { if (isStuffOfNightmares(it) && isActive(it)) return true; continue; }
    // Струп у копии без записи (до «Обновить мир») — по имени.
    const protects = itemHasKey(it, DISEASE_IMMUNE_CAP) || (it.type === "drug" && itemHasName(it, "Scab"))
      || (withCarrier && itemHasKey(it, DISEASE_CARRIER_CAP));
    if (protects && isActive(it)) return true;
    // Stuff of Nightmares: «иммунитет к … болезням» (rules/stuff-of-nightmares.mjs).
    if (isStuffOfNightmares(it) && isActive(it)) return true;
  }
  return false;
}

/**
 * Есть ли у актора действующий источник иммунитета к эффектам болезней.
 * Носитель болезней (defence.diseaseCarrier, Чумной Десантник) эффектов не чувствует, но заражаться может.
 * @param {object} actor
 * @param {(item: object) => boolean} [isActive] активность носителя (по умолчанию — любой активен)
 */
export function actorImmuneToDiseaseEffects(actor, isActive = () => true) {
  return scanDiseaseProtection(actor, isActive, true);
}

/** Иммунитет к самому заражению: носитель болезней (Чумной Десантник) сюда не входит. */
export function actorImmuneToInfection(actor, isActive = () => true) {
  return scanDiseaseProtection(actor, isActive, false);
}

/** Тело Астартес (Оолитическая Почка): раса или Черта «Astartes». */
function astartesBody(actor) {
  if (String(actor?.system?.race ?? "") === "astartes") return true;
  return [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, "Astartes"));
}

/**
 * Болезнь не действует на ЭТОГО носителя по её собственным данным:
 *  • immunePatron — «покровительство Нургла игнорирует все эффекты»;
 *  • immuneTraits — «…и орки» (Черта по имени);
 *  • Оолитическая Почка (Основная книга стр. 5): Астартес — «полный иммунитет к
 *    эффектам обычных болезней», пока на нём не действует болезнь, снимающая
 *    этот иммунитет (Проклятие Гнили, losesCommonImmunity) — та сама действует.
 * Активность снимающей болезни берётся по system.active, без isItemActive —
 * иначе вопрос «активна ли болезнь» замкнулся бы сам на себя.
 */
export function diseaseIgnoredBy(item, actor) {
  const s = item?.system ?? {};
  // Хрупкая Кома при низкой T снимает и эти иммунитеты (кроме своей «покровитель игнорирует»).
  if (!s.immunityLossAtT && diseaseImmunityLost(actor)) return false;
  if (s.immunePatron && String(actor?.system?.patronGod ?? "") === s.immunePatron) return true;
  const traits = String(s.immuneTraits ?? "").split(",").map(t => t.trim()).filter(Boolean);
  if (traits.length && [...(actor?.items ?? [])].some(i => i?.type === "trait" && traits.some(t => itemHasName(i, t)))) return true;
  if (s.diseaseType === "common" && !s.losesCommonImmunity && astartesBody(actor)
      && ![...(actor?.items ?? [])].some(i => i?.type === "disease" && i.system?.active && i.system?.losesCommonImmunity)) return true;
  return false;
}

/** Болезнь на акторе-носителе иммунитета: её эффекты сейчас не действуют. */
export function diseaseEffectsSuppressed(item, isActive) {
  return item?.type === "disease" && !!item.parent
    && (actorImmuneToDiseaseEffects(item.parent, isActive) || diseaseIgnoredBy(item, item.parent));
}

/** Проклятие Гнили: прибавка к C(Tx) урону по носителю — его T.b (0 — нет). */
export function diseaseToxicBonus(actor, isActive) {
  const on = [...(actor?.items ?? [])].some(i => i?.type === "disease" && i.system?.active && i.system?.toxicPlusTb
    && isActive(i));
  return on ? Math.max(0, Number(actor?.system?.characteristics?.t?.bonus) || 0) : 0;
}
