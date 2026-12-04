// module/combat/electro-corona.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Литания Электроманта (core стр. 389, пачка Ж): «выбирает до I.b целей … и
//  окружает их видимыми коронами статического электричества на Успехи Раундов,
//  или пока они не развеются. Когда окруженная короной цель подвергается
//  рукопашной атаке или выстрелу в упор (до броска атаки), эта корона
//  развеивается и запускает в атакующего автоматическое попадание молнией:
//  1d10+I.b E(El), Pen ½I.b (окр.▲), Extreme (7), Shocking».
//
//  Как считается:
//   • активация — цели из Foundry-таргета (до I.b); корона пишется флагом на
//     ТЕХНОЖРЕЦА (electroCorona): цели, урон и Pen по I.b этой активации, Раунд
//     наложения и срок «Успехи Раундов» (вне боя — пока чудо в Процессах);
//   • карточка атаки (combat/attack.mjs, рядом с Пылающим Телом): рукопашная
//     или выстрел в упор по цели под короной — блок «⚡ Корона Электроманта» с
//     брошенным уроном и кнопкой на атакующего; корона снимается (владелец
//     жреца пишет сам, иначе — ГМ через gm-relay, операция electroCoronaSpent);
//   • чудо вышло из Процессов — коронам конец (проверяется при чтении).
//  Не сделано (Разобрать): «до броска атаки» — блок появляется в карточке уже
//  брошенной атаки (Оглушён Shocking — атаку отменяет стол); Уклонение от
//  разряда «не меньше Успехов жреца» — строкой; разряд в саму цель при конце
//  Процесса или выходе из дальности; «АР не удваивается для Shocking» — строкой.
// ════════════════════════════════════════════════════════════════════════════

import { coronaAlive, coronaTriggers } from "../rules/tech-attack-extras.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const CORONA_FLAG = "electroCorona";

/** Нормализованная запись короны с флага жреца или null. */
export function coronaEntry(caster) {
  const e = caster?.getFlag?.(NS, CORONA_FLAG) ?? caster?.flags?.[NS]?.[CORONA_FLAG];
  return e && Array.isArray(e.targets) ? e : null;
}

/** Держит ли жрец корону на этой цели сейчас (чудо в Процессах, срок не вышел). */
export function coronaCovers(caster, defender, now = {}) {
  const e = coronaEntry(caster);
  if (!e || !defender?.uuid || !e.targets.includes(defender.uuid)) return false;
  const item = caster.items?.get?.(e.itemId) ?? [...(caster.items ?? [])].find(i => i?.id === e.itemId);
  if (!item?.system?.sustained) return false;
  return coronaAlive(e, now);
}

/** Флаг короны после разряда по одной цели (null — целей не осталось). */
export function coronaAfterSpent(entry, defenderUuid) {
  if (!entry) return null;
  const targets = entry.targets.filter(u => u !== defenderUuid);
  return targets.length ? { ...entry, targets } : null;
}

function nowCtx() {
  const c = globalThis.game?.combat;
  return { combatId: c?.started ? c.id : "", round: Number(c?.round) || 0 };
}

/**
 * Наложить короны при активации. targets — акторы (уже обрезанные до I.b).
 * @returns {Promise<string>} строка карточки
 */
export async function layElectroCorona(caster, item, { targets = [], deg = 1, formula = "", pen = 0, combat = null } = {}) {
  if (!targets.length) return `${rollIcon("warn", "#ffb84d")}Литания Электроманта: цели не выбраны — наведите Foundry-таргет на союзников и активируйте снова.`;
  const started = combat?.started ? combat : null;
  await caster.setFlag(NS, CORONA_FLAG, {
    // actId — эта активация: разряд помнится локально, пока ГМ снимает корону (ревью пачки Ж п.3).
    actId: globalThis.foundry?.utils?.randomID?.() ?? String(Date.now()),
    itemId: item.id, formula: String(formula), pen: Math.max(0, Number(pen) || 0), evade: Math.max(1, Number(deg) || 1),
    targets: targets.map(t => t.uuid), combatId: started?.id ?? "", round: Number(started?.round) || 0, rounds: Math.max(1, Number(deg) || 1)
  });
  const term = started ? `на ${deg} Раунд(ов)` : "пока Литания в Процессах";
  return `⚡ Корона Электроманта → ${targets.map(t => esc(t.name)).join(", ")} ${term}: рукопашная атака или выстрел в упор по ним — разряд ${esc(formula)} E(El), Pen ${pen} в атакующего.`;
}

// Разряды, уже показанные на этом клиенте: ГМ снимает корону асинхронно, и вторая
// атака того же Хода (вторая рука, Обратный Удар) иначе нашла бы её снова.
const _spentHere = new Set();
const spentKey = (caster, defender) => `${caster?.uuid}|${coronaEntry(caster)?.actId ?? ""}|${defender?.uuid}`;

/** Жрецы, чья корона сейчас на защитнике: актёры сцены и мира (и сам жрец — «до I.b целей»). */
export function coronaHoldersFor(defender, candidates, spent = _spentHere) {
  return [...new Set(candidates ?? [])].filter(a => a && coronaCovers(a, defender, nowCtx()) && !spent.has(spentKey(a, defender)));
}

function candidatesNow() {
  const fromScene = [...(globalThis.canvas?.scene?.tokens ?? [])].map(t => t.actor).filter(Boolean);
  return [...fromScene, ...(globalThis.game?.actors ?? [])].filter(a => coronaEntry(a));
}

/** Снять корону с цели: владелец жреца пишет сам, иначе — ГМ (electroCoronaSpent). */
async function spendCorona(caster, defender, attacker) {
  const next = coronaAfterSpent(coronaEntry(caster), defender.uuid);
  if (caster.isOwner) {
    if (next) await caster.setFlag(NS, CORONA_FLAG, next);
    else await caster.unsetFlag(NS, CORONA_FLAG);
    return true;
  }
  const { writeToTarget } = await import("./gm-relay.mjs");
  return writeToTarget(caster, { kind: "electroCoronaSpent", defenderUuid: defender.uuid }, attacker);
}

/** ГМ: снять корону с цели (операция gm-relay electroCoronaSpent). */
export async function performCoronaSpent(caster, defenderUuid) {
  const next = coronaAfterSpent(coronaEntry(caster), defenderUuid);
  if (next) return caster.setFlag(NS, CORONA_FLAG, next);
  return caster.unsetFlag(NS, CORONA_FLAG);
}

/**
 * Блок карточки атаки: defender — цель атаки, attacker — атакующий.
 * @returns {Promise<{html:string, rolls:Roll[]}>}
 */
export async function electroCoronaRetaliationHtml(defender, attacker, opts = {}) {
  if (!defender || !attacker || !coronaTriggers(opts)) return { html: "", rolls: [] };
  const [caster] = coronaHoldersFor(defender, candidatesNow());
  if (!caster) return { html: "", rolls: [] };
  const e = coronaEntry(caster);
  const roll = await new Roll(e.formula || "1d10").evaluate();
  const rolls = [roll];
  let extreme = "", hasExtreme = false;
  try {
    const { rollExtremeDamage } = await import("./attack.mjs");
    // Extreme (7) — свойство разряда: действует и в руках маловажных (extremeProp).
    const ext = await rollExtremeDamage(roll, { wp: { extremeThreshold: 7, extremeProp: true }, damageType: "energy", hitLocation: "Торс", attacker: caster });
    hasExtreme = !!ext.hasExtreme;
    if (ext.exRoll) rolls.push(ext.exRoll);
    if (ext.hasExtreme) extreme = `<div class="roll-extreme-block"><b>Экстремальный урон</b> · d5: ${ext.extremeLevel}${ext.critEffect ? `<div class="roll-crit-effect">${ext.critEffect}</div>` : ""}</div>`;
  } catch (err) { console.error(err); }
  _spentHere.add(spentKey(caster, defender));
  await spendCorona(caster, defender, attacker).catch(err => console.error(err));
  const label = "Корона Электроманта";
  return { rolls, html: `
    <div class="roll-damage-section roll-counter-attack">
      <div class="roll-damage-label">⚡ ${label} (${esc(caster.name)}) на ${esc(defender.name)} развеялась — молния в ${esc(attacker.name)}: ${esc(e.formula)} E(El), Pen ${e.pen}, Extreme (7), Shocking: <b>${roll.total}</b></div>
      <button class="wh-apply-dmg-btn" type="button"
        data-force-target="${attacker.uuid ?? ""}"
        data-damage="${roll.total}" data-penetration="${e.pen}"
        data-damage-type="energy" data-damage-subtype="electrical"
        data-hit-location="Торс"
        data-weapon-name="${label}" data-attacker="${esc(caster.name)}" data-attacker-uuid="${caster.uuid ?? ""}" data-has-extreme="${hasExtreme ? 1 : 0}">
        Применить урон: ${roll.total} → ${esc(attacker.name)}
      </button>${extreme}
      <div class="roll-defense-note">Уклониться можно, только потратив не меньше ${e.evade} Успех(ов). Shocking: АР цели не удваивается; Оглушён — его атака отменяется.</div>
    </div>` };
}
