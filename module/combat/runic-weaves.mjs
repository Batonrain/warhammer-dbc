// module/combat/runic-weaves.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Рунические вязи, срабатывающие в бою (core-9, книга «VI. Мистика», стр. 433–434).
//  Правила — rules/runic-weave.mjs; здесь броски и запись в чужого актора
//  (через ГМа, combat/gm-relay.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { CROWN_OF_THORNS_KEY, CROWN_OF_THORNS_DAMAGE, crownOfThornsTriggers, FENRIS_KEY, FENRIS_RATING, fenrisApplies,
         BLOOD_SCRIPT_KEY, CHURNING_STREAM_KEY, CHURNING_STREAM_RADIUS,
         FLESH_OF_FLESH_FLAG, hasSoulForFleshOfFlesh, fleshOfFleshWeaveOn, BREAKWATER_KEY, BREAKWATER_FLAG, breakwaterAvailable } from "../rules/runic-weave.mjs";

/**
 * Корона Шипов: псайкер проиграл встречный тест на W носителю вязи —
 * 1d10 непоглощаемого X Dmg ему в голову. Возвращает строку для карточки
 * сравнения ("" — не сработала).
 * @param {Actor} wearer  носитель вязи (отвечающая сторона)
 * @param {Actor|null} caster  псайкер (инициатор)
 * @param {{psychic:boolean, charKey:string, winner:string|null}} ctx
 */
export async function crownOfThornsRetaliation(wearer, caster, ctx) {
  if (!caster || !crownOfThornsTriggers(ctx) || !hasRuleFlag(wearer, CROWN_OF_THORNS_KEY)) return "";
  const roll = await new Roll(CROWN_OF_THORNS_DAMAGE).evaluate();
  const { writeToTarget } = await import("./gm-relay.mjs");
  const ok = await writeToTarget(caster, { kind: "crownOfThorns", amount: roll.total }, wearer);
  return `<div class="roll-threshold">${rollIcon("burst", "#ff6b6b")}Корона Шипов: <b>${esc(caster.name)}</b> получает `
    + `<b>${roll.total}</b> (${CROWN_OF_THORNS_DAMAGE}) непоглощаемого X Dmg в голову`
    + `${ok ? "" : " — записать некому (нет Мастера), спишите вручную"}.</div>`;
}

/**
 * Рунная Броня Фенриса: d100 ≤ 65 — попадание аннулировано, щит не перегружается.
 * null — вязи нет или попадание не того рода (тогда катится обычный щит).
 * @param {Actor} actor  цель
 * @param {{warpWeapon?:boolean, psychicPower?:boolean, psychicIndirect?:boolean, soulBurn?:boolean, sanctified?:boolean}} ctx
 * @returns {Promise<{blocked:boolean, overloaded:false}|null>}
 */
export async function rollFenrisWard(actor, ctx = {}) {
  if (!fenrisApplies(ctx) || !hasRuleFlag(actor, FENRIS_KEY)) return null;
  const roll = await new Roll("1d100").evaluate();
  const blocked = roll.total <= FENRIS_RATING;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(null, {
    title: blocked ? "Щит поглотил удар" : "Бросок щита",
    threshold: `<div class="roll-threshold">Рунная Броня Фенриса — ${esc(actor.name)}</div>`,
    outcome: blocked
      ? `<span class="roll-success">Бросок <b>${roll.total}</b> ≤ Рейтинг <b>${FENRIS_RATING}</b> — попадание аннулировано</span>`
      : `<span class="roll-failure">Бросок <b>${roll.total}</b> > Рейтинг <b>${FENRIS_RATING}</b> — щит не сработал</span>`,
    sections: [`<div class="roll-threshold" style="font-size:0.85em; opacity:0.8;">Рейтинг: <b>${FENRIS_RATING}</b> | Тип: <b>Дефлект.</b> | Природа: <b>Чародейский</b> | не перегружается</div>`]
  }, { rolls: [roll], speaker: { alias: "Система" } });
  return { blocked, overloaded: false };
}

/**
 * Письмена Крови: манифестирующий в исписанном помещении получает эPR
 * непоглощаемого R Dmg в голову и Кровотечение. "" — вязи нет.
 */
export async function applyBloodScript(actor, ePR) {
  if (!hasRuleFlag(actor, BLOOD_SCRIPT_KEY)) return "";
  const { applyWoundLoss } = await import("../rules/wounds.mjs");
  const { conditionApplyFields } = await import("../sheets/tabs/conditions.mjs");
  const { conditionLevelField } = await import("../constants/conditions.mjs");
  const dmg = Math.max(0, Number(ePR) || 0);
  const res = dmg ? await applyWoundLoss(actor, dmg) : null;
  const field = conditionLevelField("bleeding");
  const cur = field ? Number(actor.system?.conditions?.[field]) || 0 : 0;
  const bleed = conditionApplyFields("bleeding", field ? Math.max(cur, 1) : null, actor);
  if (Object.keys(bleed).length) await actor.update(bleed);
  return `<div class="roll-threshold" style="color:#a33;">${rollIcon("burst", "#ff6b6b")}Письмена Крови: <b>${dmg}</b> (эPR) непоглощаемого R Dmg в голову`
    + `${res ? ` (Раны ${res.currentWounds} → ${res.newWounds}${res.gotCritical ? `, крит. ${res.newCritical}` : ""})` : ""}`
    + `${Object.keys(bleed).length ? " и Кровотечение" : " (Кровотечение не наложено — иммунитет)"}.</div>`;
}

/** Носитель Бурлящего Потока в 4 м от токена манифестирующего (сам он тоже считается). */
export async function churningStreamNear(actor) {
  const token = actor?.token ?? actor?.getActiveTokens?.(false, true)?.[0]?.document ?? null;
  if (!token) return hasRuleFlag(actor, CHURNING_STREAM_KEY);
  const { tokensWithinRadius } = await import("../rules/aoe-target.mjs");
  return tokensWithinRadius(token, CHURNING_STREAM_RADIUS, { includeSelf: true, includeHidden: true })
    .some(t => hasRuleFlag(t.actor, CHURNING_STREAM_KEY));
}

/**
 * Плоть от Плоти: непоглощённый урон оружием с действующей вязью — оружие
 * запоминает раненого (живое существо с душой). Оружие чужое — через ГМа.
 */
export async function markFleshOfFlesh(weaponUuid, target) {
  if (!weaponUuid || !hasSoulForFleshOfFlesh(target)) return;
  const weapon = await fromUuid(weaponUuid).catch(() => null);
  if (weapon?.type !== "weapon") return;
  const { isItemActive } = await import("../apps/effects.mjs");
  if (!fleshOfFleshWeaveOn(weapon, isItemActive)) return;
  if (weapon.flags?.["warhammer-dbc"]?.[FLESH_OF_FLESH_FLAG] === target.uuid) return;
  const { relayItemUpdate } = await import("../helpers/utils.mjs");
  await relayItemUpdate(weapon, { [`flags.warhammer-dbc.${FLESH_OF_FLESH_FLAG}`]: target.uuid });
}

/**
 * Волнолом: цель силы Телекинеза решает — развеять силу или отменить её на себе.
 * @returns {Promise<boolean>} true — эффект на цель отменён, тест Сопротивления не нужен
 */
export async function offerBreakwater(target, { discipline = "", label = "Психосила", casterName = "" } = {}) {
  if (!hasRuleFlag(target, BREAKWATER_KEY)) return false;
  const { roundTag } = await import("./kenetai-state.mjs");
  const tag = roundTag();
  if (!breakwaterAvailable({ discipline, usedTag: target.getFlag?.("warhammer-dbc", BREAKWATER_FLAG), tag })) return false;
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Волнолом — ${target.name}` },
    content: `<p>«${esc(label)}» (Телекинез) действует на ${esc(target.name)}. Руническая вязь Волнолом позволяет раз в Раунд заставить псайкера развеять силу или отменить её эффекты только на себе.</p>`,
    buttons: [
      { action: "dispel", label: "Развеять силу" },
      { action: "self", label: "Отменить на себе" },
      { action: "none", label: "Не применять", default: true }
    ],
    rejectClose: false
  });
  if (choice !== "dispel" && choice !== "self") return false;
  if (tag) await target.setFlag("warhammer-dbc", BREAKWATER_FLAG, tag);
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Волнолом — ${esc(target.name)}</div>
    <div class="roll-threshold">${choice === "dispel"
      ? `«${esc(label)}» развеяна${casterName ? ` — ${esc(casterName)} снимает её (и поддержание, если было)` : ""}.`
      : `Эффекты «${esc(label)}» на ${esc(target.name)} отменены; на прочих целях сила действует.`} Тест Сопротивления не нужен.</div>
    </div>`, { sound: false });
  return true;
}
