// module/combat/luminen-drain.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Люминен Вытягивание (Luminen Drain, Мотивотеургия «Люминен», пассивное;
//  core-7 п.6):
//
//    «Если его Люминен Шок наносит противнику непоглощенный урон, техножрец
//     автоматически проходит тест Компенсатора и восстанавливает себе 1 ⚡,
//     а его цель получает 1 Усталости.»
//
//  Как считается:
//   • кнопка урона Техночуда несёт data-tech-source = «uuid чуда;id активации;
//     ⚡ уплачено» (sheets/tabs/tech.mjs) → damageData.techSource (hooks.mjs) →
//     combat/damage.mjs зовёт luminenDrainOnDamage, когда непоглощённый урон > 0;
//   • «автоматически проходит тест Компенсатора» — цена Шока в ⚡ (Компенсатор (0),
//     1 ⚡) возвращается целиком: сколько ⚡ ушло на эту активацию, столько и
//     вернулось; доплата Усталостью не возвращается;
//   • «+1 ⚡ себе» — один раз за активацию Шока, сколько бы целей он ни задел
//     (метка luminenDrainAct = id активации на техножреце); каждая цель с
//     непоглощённым уроном — +1 Усталости. Умолчание, вопрос Сергею.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "../rules/predicates.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const LUMINEN_DRAIN_ACT_FLAG = "luminenDrainAct";

/** Значение data-tech-source для кнопки урона Техночуда. */
export function techSourceAttr(item, actId, enPaid) {
  return `${item?.uuid ?? ""};${actId ?? ""};${Math.max(0, Number(enPaid) || 0)}`;
}

/** Разбор data-tech-source. */
export function parseTechSource(s) {
  const [uuid = "", act = "", paid = "0"] = String(s ?? "").split(";");
  return { uuid, act, enPaid: Math.max(0, Number(paid) || 0) };
}

const isShock = i => i?.type === "techPower" && itemHasName(i, "Luminen Shock");
export const hasLuminenDrain = actor => [...(actor?.items ?? [])].some(i => i?.type === "techPower" && itemHasName(i, "Luminen Drain"));

/**
 * Сколько ⚡ вернуть техножрецу за эту активацию: цена Шока + 1, но не выше
 * максимума Катушки; 0 — эта активация уже вытягивала.
 */
export function luminenDrainGain(caster, src) {
  if (caster?.flags?.[NS]?.[LUMINEN_DRAIN_ACT_FLAG] === src.act && src.act) return 0;
  const en = caster?.system?.energy ?? {};
  const value = Number(en.value) || 0;
  const max = Number(en.maxTotal ?? en.max) || 0;
  const want = src.enPaid + 1;
  return max > 0 ? Math.max(0, Math.min(want, max - value)) : want;
}

/** После непоглощённого урона от Техночуда — Вытягивание, если это Шок жреца с Вытягиванием. */
export async function luminenDrainOnDamage(target, { techSource }) {
  const src = parseTechSource(techSource);
  if (!src.uuid) return;
  const tech = await fromUuid(src.uuid).catch(() => null);
  if (!isShock(tech)) return;
  const caster = tech.parent;
  if (!caster || !hasLuminenDrain(caster)) return;

  const lines = [];
  const { fatigueChangeFields, announceFatigueChange } = await import("../sheets/tabs/conditions.mjs");
  const res = fatigueChangeFields(target, (Number(target.system?.fatigue?.value) || 0) + 1);
  await target.update(res.fields);
  await announceFatigueChange(target, res);
  lines.push(`${esc(target.name)}: +1 Усталости.`);

  const gain = luminenDrainGain(caster, src);
  const firstForAct = caster.flags?.[NS]?.[LUMINEN_DRAIN_ACT_FLAG] !== src.act;
  if (firstForAct) {
    if (gain > 0) await caster.update({ "system.energy.value": (Number(caster.system?.energy?.value) || 0) + gain });
    await caster.setFlag(NS, LUMINEN_DRAIN_ACT_FLAG, src.act);
    lines.push(`${esc(caster.name)}: Компенсатор пройден автоматически, +${gain} ⚡${src.enPaid ? ` (возврат цены Шока ${src.enPaid} и +1)` : ""}.`);
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: caster }),
    content: `<div class="wh-roll-result"><div class="roll-header">Люминен Вытягивание</div>${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}</div>`
  });
}
