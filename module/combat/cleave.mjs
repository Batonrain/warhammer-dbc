// module/combat/cleave.mjs
// ════════════════════════════════════════════════════════════════════════════
//  CLEAVE / РАЗРУБИТЬ — Foundry-обвязка к rules/melee-talents.mjs::cleaveTriggered
//  (Таланты «Рукопашные», Sahara 3-8dc5).
//
//  Кнопка рисуется в карточке урона (combat/damage.mjs), когда удар нанёс 16+
//  непоглощённого и вывел цель из строя, а у атакующего есть Талант. Клик (hooks.mjs,
//  .wh-cleave-btn) открывает обычное окно атаки той же рукопашной рукой с Базой
//  Стандартная и −10; сама эта атака помечена cleave:true и карточку-порождение
//  не даёт (data-cleave-child → damageData.cleaveChild → cleaveTriggered).
//
//  Свободное действие: cleave:true снимает с окна атаки и ОД, и счёт в Лимите Атак Хода
//  (rules/melee-talents.mjs::freeMeleeFlags); База закреплена Стандартной
//  (freeAttackLockProblem). Цель дополнительной атаки —
//  «ещё один персонаж рядом с изначальной»: игрок выцеливает сам (прежние цели
//  сбрасываются), а если новая цель дальше CLEAVE_NEAR_M от выведенной из строя —
//  окно атаки до броска спрашивает «атаковать всё равно?» (sheets/attack/dialog.mjs,
//  cleaveFarWarning).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { cleaveTriggered, cleaveTooFar, CLEAVE_PENALTY, CLEAVE_NEAR_M } from "../rules/melee-talents.mjs";
import { tokenDocEdgeDistance } from "../rules/token-distance.mjs";

/** Ключ отметки на карточке (белый список сокета — card-once.mjs::CARD_ONCE_FLAGS). */
export const CLEAVE_CARD_FLAG = "cleaveUsed";

/** Разметка кнопки (класс .wh-cleave-btn слушает hooks.mjs). */
export function cleaveButtonHtml({ attackerUuid, weaponUuid, targetName = "", originTokenUuid = "" }) {
  return `<div class="roll-defense-section">
    <button class="wh-cleave-btn" type="button"
      data-attacker-uuid="${esc(attackerUuid)}" data-weapon-uuid="${esc(weaponUuid)}" data-origin-token="${esc(originTokenUuid)}"
      title="Разрубить: свободная базовая атака по другому персонажу рядом с целью, −10; сама новых атак не порождает">
      ${rollIcon("sword")}Разрубить: атаковать ещё одного рядом с ${esc(targetName)} (−10)
    </button>
  </div>`;
}

/**
 * Секция карточки урона. Пустая строка — Талант не сработал.
 * @param {object} p  attackerUuid, weaponUuid, melee, cleaveChild, net, woundsBefore, woundsAfter, targetName
 */
export async function cleaveSection(p) {
  if (!p.attackerUuid || !p.weaponUuid) return "";
  const attacker = await fromUuid(p.attackerUuid).catch(() => null);
  if (!attacker || !cleaveTriggered(attacker, p)) return "";
  return cleaveButtonHtml(p);
}

/**
 * Новая цель Разрубить далеко от выведенной из строя — текст предупреждения, иначе "".
 * @param {object} origin  документ токена изначальной цели
 * @param {object} target  документ токена новой цели
 */
export function cleaveFarWarning(origin, target, grid) {
  if (!origin || !target || origin === target) return "";
  const m = tokenDocEdgeDistance(origin, target, grid);
  return cleaveTooFar(m)
    ? `Разрубить: ${target.name ?? "цель"} в ${Math.round(m * 10) / 10} м от выведенной из строя — дальше ${CLEAVE_NEAR_M} м, «рядом» ли это, решает ГМ.`
    : "";
}

export { CLEAVE_PENALTY };
