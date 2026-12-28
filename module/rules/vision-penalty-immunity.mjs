// module/rules/vision-penalty-immunity.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кто со стороны АТАКУЮЩЕГО снимает штрафы плохой видимости (wdbc-1rno.36).
//  Сами штрафы — галочки окна атаки «Слабый свет / Дым / Тьма» (sheets/
//  attack/mods.mjs, стр. 32); образец гасителя — Чёрные Глаза (там же).
//  По книге:
//   • Dark Sight / Ночное Зрение (стр. 107): «не получает штрафов за низкое
//     освещение и полную тьму» — Слабый свет и Тьма;
//   • Preysense Visor / Охотничий Визор (стр. 243): «игнорируя штрафы за
//     плохое освещение» — надетый;
//   • Thermal Sight / Термальный Прицел (стр. 171, «(Прицеливание)»): то же,
//     только прицелившись и если прицел стоит на этом стволе;
//   • Djinn Sight / Джинн-Прицел (стр. 171, «(Прицеливание)»): «подсвечивает
//     силуэты целей в облаках дыма и тумана… позволяя стрелять в них как
//     обычно» — Дым/туман. Оговорку «кроме Завесовой Бомбы» стол снимает
//     галочкой сам: зона дыма не помнит, чем её поставили;
//   • Omni-Sight / Омни-Прицел — «комбинирует эффекты всех остальных»
//     (Sahara task-e683): гасит и свет, и дым — rules/sight-effects.mjs.
//  Чистая логика без Foundry.
// ════════════════════════════════════════════════════════════════════════

import { itemIs } from "./item-marker.mjs";
import { sightGrants, SIGHT_EFFECT } from "./sight-effects.mjs";
import { visionAidBlocked } from "./vision-aids.mjs";
import { bloodSmokeSight } from "./blood-replacement.mjs";
import { hasRuleFlag, ruleFlagLabels } from "./flags.mjs";

/** Ночное зрение от предмета (Авточувства, стр. 237) — Возможность на записи Конструктора. */
export const NIGHT_VISION_CAP = "vision.nightVision";
/** Тепловое зрение от предмета (Шлем Диагностор, Целеуказатель Фаэтон, стр. 237). */
export const THERMAL_VISION_CAP = "vision.thermal";

const aimed = aiming => !!aiming && aiming !== "none";
const shortName = item => String(item?.name ?? "").split("/").pop().trim();

/** Почему не действуют штрафы Слабого света и Тьмы, либо null. */
export function lightPenaltyImmunityReason(actor, installedMods = [], { aiming = "" } = {}) {
  const items = [...(actor?.items ?? [])];
  const darkSight = items.find(i => itemIs(i, "trait", "trait.darkSight", "Dark Sight"));
  if (darkSight) return "Ночное Зрение";
  // Второе Зрение (стр. 289, пачка Ж): пока сила поддерживается — «видят в темноте как на свету».
  const secondSight = items.find(i => i?.type === "psychicPower" && i.system?.isSustained && /second sight|второе зрение/i.test(String(i.name ?? "")));
  if (secondSight) return "Второе Зрение";
  const visor = items.find(i => itemIs(i, "gear", null, "Preysense Visor") && i.system?.equipped && !visionAidBlocked(i));
  if (visor) return shortName(visor);
  // Авточувства и подобное (справка «Системы брони» 28.12): гаснет вместе с предметом (isItemActive).
  if (hasRuleFlag(actor, NIGHT_VISION_CAP)) return ruleFlagLabels(actor, NIGHT_VISION_CAP)[0] || "Ночное зрение";
  if (aimed(aiming)) {
    const scope = sightGrants(installedMods, SIGHT_EFFECT.lowLight);
    if (scope) return `${shortName(scope)} (Прицеливание)`;
  }
  return null;
}

/** Почему не действует штраф Дыма/тумана, либо null. */
export function smokePenaltyImmunityReason(actor, installedMods = [], { aiming = "" } = {}) {
  // Замена Крови «Дым» (wdbc-1rno.15): «Дым не мешает его зрению и атакам».
  if (bloodSmokeSight(actor)) return "Замена Крови (Дым)";
  if (!aimed(aiming)) return null;
  const scope = sightGrants(installedMods, SIGHT_EFFECT.smoke);
  return scope ? `${shortName(scope)} (Прицеливание)` : null;
}
