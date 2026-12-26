// module/combat/trophy-kill.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОЧКИ ТРОФЕЕВ ЗА УБИТУЮ ЦЕЛЬ (Sahara task-bbe1, решение владельца 27.10.2026).
//
//  Книга (Мастер Казней): Собиратель Трофеев — убив вражеского офицера, чемпиона или чудовище
//  (по усмотрению ГМа), получает 1 очко Трофеев (максимум P.b); Трофеи Триумфа — убив достойную
//  трофея цель с Inf 30–59 получает 2 очка, 60–79 — 3, 80+ — 4. «Достойна ли цель» решает ГМ —
//  система спрашивает его диалогом; что можно посчитать (сумма по Inf, зажим по P.b) — считает сама.
//
//  Поток: смерть цели констатирована (sheets/tabs/body.mjs::setDeceased) → offerTrophyAfterKill
//  кладёт в чат карточку с кнопкой «Трофей» (образец — offerReaperAfterKill, combat/reaper-chain.mjs) →
//  клик ГМа (hooks.mjs, .wh-trophy-btn) → диалог → awardTrophy пишет очки в убийцу. Пишет ГМ, у него
//  есть права на любого актора, поэтому ГМ-релей (gm-relay.mjs) не нужен; игрок карточку не решает.
//  Раз на карточку — runCardOnce (card-once.mjs, флаг trophyAwarded).
//
//  Трофеи Приговора (Sahara fear-2, 30.10.2026): носителю Таланта на той же карточке — вторая кнопка «Приговор
//  исполнен» (restoreJudgementTrophy), она же — кнопкой ⚖ в шапке листа для перерывов между миссиями. Решает ГМ.
//  Для Казни и Отмеченной Добычи тут же живёт диалог «достойна ли цель» (trophyWorthyDecision).
// ════════════════════════════════════════════════════════════════════════════

import { hasTrophyPoints, hasTrophiesOfTriumph, hasTrophiesOfJudgement, trophyAwardAmount, trophyMax, trophyValue, actorInf } from "../rules/trophy-points.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

/** Ключ отметки на карточке (белый список сокета — card-once.mjs::CARD_ONCE_FLAGS). */
export const TROPHY_CARD_FLAG = "trophyAwarded";

const infOf = actorInf;

/** HTML кнопки «Трофей» на карточке. */
export function trophyButtonHtml({ killerUuid, victimName = "", victimInf = 0 }) {
  return `<div class="roll-defense-section">
    <button class="wh-trophy-btn" type="button"
      data-killer-uuid="${esc(killerUuid)}" data-victim-name="${esc(victimName)}" data-victim-inf="${Number(victimInf) || 0}"
      title="Трофей: решает МИ — достойна ли цель (офицер, чемпион, чудовище). Очки считаются по Inf цели (Трофеи Триумфа: 30–59 — 2, 60–79 — 3, 80+ — 4), максимум P.b.">
      ${rollIcon("skull")}Трофей: ${esc(victimName)}
    </button>
  </div>`;
}

/**
 * Смерть цели констатирована убийцей-носителем Очков Трофеев — карточка «Трофей» в чат.
 * @param {Actor} victim
 * @param {Item} weapon  оружие последнего ранения (LAST_DAMAGE_WEAPON_FLAG); его владелец — убийца
 * @returns {Promise<boolean>} карточка выпущена
 */
export async function offerTrophyAfterKill(victim, weapon) {
  const killer = weapon?.parent ?? weapon?.actor ?? null;
  if (!killer || killer === victim || !hasTrophyPoints(killer)) return false;
  await postTestCard(killer, {
    icon: rollIcon("skull", "#c9a24a"),
    title: `Трофей — ${esc(victim?.name ?? "цель")} убит(а)`,
    lines: [
      `<div class="roll-threshold">${esc(killer.name)}: достойна ли цель трофея (офицер, чемпион, чудовище) — решает МИ.</div>`,
      trophyButtonHtml({ killerUuid: killer.uuid, victimName: victim?.name ?? "", victimInf: infOf(victim) }),
      // Трофеи Приговора: если убитый — казнённый по приговору член банды, ГМ возвращает Очко второй кнопкой.
      ...(hasTrophiesOfJudgement(killer) ? [judgementButtonHtml({ killerUuid: killer.uuid })] : [])
    ]
  }, { sound: false });
  return true;
}

/**
 * Диалог ГМа: засчитать ли трофей. Показывает сумму и Inf цели.
 * @param {{amount:number, inf:number, victimName?:string, killerName?:string, triumph?:boolean}} info
 * @returns {Promise<boolean>}
 */
export async function trophyKillDecision({ amount = 1, inf = 0, victimName = "", killerName = "", triumph = false } = {}) {
  const how = triumph && inf >= 30 ? `Трофеи Триумфа: Inf цели ${inf} — ${amount}` : "Собиратель Трофеев — 1";
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Трофей" },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p style="margin:4px 6px;">Засчитать трофей за убитого офицера/чемпиона/чудовище?<br>`
      + `<b>${esc(victimName || "цель")}</b> → ${esc(killerName || "убийца")}: <b>+${amount}</b> (${esc(how)}).</p>`,
    rejectClose: false,
    buttons: [
      { action: "award", label: `Засчитать (+${amount})`, default: true, callback: () => "award" },
      { action: "decline", label: "Не достойна трофея", callback: () => "decline" }
    ]
  });
  return choice === "award";
}

/**
 * Диалог «достойна ли цель трофея» для Казни и Отмеченной Добычи (Мастер Казней). Решает ГМ — система не знает,
 * офицер ли это, чемпион или чудовище. Для Казни число дополнительных атак зависит от Inf цели, а у не-Хаоситов
 * берётся «аналог» (книга) — поэтому Inf в диалоге правится.
 * @param {{title?:string, intro?:string, victimName?:string, inf?:number, askInf?:boolean, okLabel?:string}} o
 * @returns {Promise<?{inf:number}>} null — не достойна / окно закрыто
 */
export async function trophyWorthyDecision({ title = "Достойна трофея?", intro = "", victimName = "", inf = 0, askInf = false, okLabel = "Достойна" } = {}) {
  const infField = askInf
    ? `<div class="form-group" style="margin:6px;"><label for="trophy-worthy-inf">Inf цели (или аналог для не-Хаоситов)</label>`
      + `<input id="trophy-worthy-inf" name="inf" type="number" min="0" value="${Number(inf) || 0}"/></div>`
    : "";
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p style="margin:4px 6px;">${intro ? `${esc(intro)}<br>` : ""}`
      + `<b>${esc(victimName || "цель")}</b> — достойна ли цель трофея (офицер, чемпион, чудовище)? Решает МИ.</p>${infField}`,
    rejectClose: false,
    buttons: [
      { action: "ok", label: okLabel, default: true,
        callback: (event, button) => ({ inf: Number(button.form?.querySelector?.("#trophy-worthy-inf")?.value ?? inf) || 0 }) },
      { action: "no", label: "Не достойна", callback: () => null }
    ]
  });
  return choice && typeof choice === "object" ? choice : null;
}

/**
 * Начислить убийце Очки Трофеев за убитую цель после решения ГМа.
 * @param {Actor} killer
 * @param {{inf?:number, victimName?:string, decide?:(info:object)=>Promise<boolean>}} o
 *   decide — решение ГМа (по умолчанию диалог trophyKillDecision)
 * @returns {Promise<{awarded:boolean, amount?:number, added?:number, reason?:string}>}
 */
export async function awardTrophy(killer, { inf = 0, victimName = "", decide = trophyKillDecision } = {}) {
  if (!killer || !hasTrophyPoints(killer)) return { awarded: false, reason: "noPool" };
  const max = trophyMax(killer);
  const cur = trophyValue(killer);
  if (cur >= max) return { awarded: false, reason: "full" };
  const triumph = hasTrophiesOfTriumph(killer);
  const amount = trophyAwardAmount({ triumph, inf });
  const ok = await decide({ amount, inf: Number(inf) || 0, victimName, killerName: killer.name, triumph });
  if (!ok) return { awarded: false, reason: "declined" };
  const next = Math.min(max, cur + amount);
  await killer.update({ "system.resourcePools.trophy": next });
  return { awarded: true, amount, added: next - cur, after: next, max };
}

// ── Трофеи Приговора (Талант): возврат Очка за исполненный приговор ─────────────

/** Ключ отметки на карточке (белый список сокета — card-once.mjs::CARD_ONCE_FLAGS). */
export const JUDGEMENT_CARD_FLAG = "trophyJudgementUsed";

/** HTML кнопки «Приговор исполнен» на карточке убийства (hooks.mjs, .wh-trophy-judgement-btn). */
export function judgementButtonHtml({ killerUuid }) {
  return `<div class="roll-defense-section">
    <button class="wh-trophy-judgement-btn" type="button" data-killer-uuid="${esc(killerUuid)}"
      title="Трофеи Приговора: если убитый — член банды (не раб и не слуга), нарушивший её законы, вина определена честно, приговор к смерти вынесен и исполнен — МИ возвращает 1 Очко Трофеев.">
      ${rollIcon("skull")}Приговор исполнен (+1 Очко)
    </button>
  </div>`;
}

/**
 * Диалог ГМа: честно ли определена вина, приговор вынесен и исполнен. Книга: «член своей банды (но не раб или слуга),
 * нарушивший ее законы и уставы» — это проверяет ГМ, система не знает ни банды, ни законов.
 * @returns {Promise<boolean>}
 */
export async function judgementDecision({ killerName = "" } = {}) {
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Трофеи Приговора" },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p style="margin:4px 6px;"><b>${esc(killerName || "Мастер Казней")}</b>: вернуть 1 Очко Трофеев за приговор?<br>`
      + `Вина члена банды (не раба и не слуги), нарушившего её законы и уставы, определена честно, приговор к смерти вынесен и приведён в исполнение.</p>`,
    rejectClose: false,
    buttons: [
      { action: "ok", label: "Вернуть Очко", default: true, callback: () => "ok" },
      { action: "no", label: "Нет", callback: () => "no" }
    ]
  });
  return choice === "ok";
}

/**
 * Вернуть носителю Трофеев Приговора одно Очко (решает ГМ: и сам приговор, и «перерыв между миссиями»).
 * @param {Actor} actor
 * @param {{decide?:(info:object)=>Promise<boolean>}} o  decide — решение ГМа (по умолчанию диалог judgementDecision)
 * @returns {Promise<{restored:boolean, added?:number, reason?:string}>}
 */
export async function restoreJudgementTrophy(actor, { decide = judgementDecision } = {}) {
  if (!actor || !hasTrophiesOfJudgement(actor)) return { restored: false, reason: "noTalent" };
  if (!globalThis.game?.user?.isGM) return { restored: false, reason: "notGM" };
  const max = trophyMax(actor);
  const cur = trophyValue(actor);
  if (cur >= max) return { restored: false, reason: "full" };
  if (!(await decide({ killerName: actor.name }))) return { restored: false, reason: "declined" };
  const next = cur + 1;
  await actor.update({ "system.resourcePools.trophy": next });
  await postTestCard(actor, {
    icon: rollIcon("skull", "#c9a24a"),
    title: `Трофеи Приговора — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Приговор исполнен: +1 Очко Трофеев (${next}/${max}).</div>`]
  }, { sound: false });
  return { restored: true, added: 1 };
}
