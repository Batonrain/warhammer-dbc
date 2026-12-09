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
         FLESH_OF_FLESH_FLAG, hasSoulForFleshOfFlesh, fleshOfFleshWeaveOn, BREAKWATER_KEY, BREAKWATER_FLAG, breakwaterAvailable,
         LABYRINTH_KEY, LABYRINTH_USES, labyrinthOutcome, weaveItemWithKey, RUNE_USES_FLAG, RUNE_BURNED_FLAG,
         SCAPEGOAT_KEY, SCAPEGOAT_FLAG, SCAPEGOAT_RANGE, scapegoatApplies, scapegoatPartnerUuid,
         MIRROR_KEY, MIRROR_USED_FLAG, mirrorReady, weaveOnItem, COBALT_FLAME_KEY, COBALT_IMMUNE_FLAG, COBALT_IMMUNE_SECONDS,
         COBALT_NURGLE_DAMAGE, cobaltThreshold, cobaltCures, HAZOFET_MOD, hazofetBinding } from "../rules/runic-weave.mjs";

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
  const token = actor?.token ?? actor?.getActiveTokens?.(false, true)?.[0] ?? null;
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
    content: `<p>«${esc(label)}» (Телекинез${casterName ? `, ${esc(casterName)}` : ""}) действует на ${esc(target.name)}. Вязь Волнолом — раз в Раунд.</p>
      <ul class="breakwater-hints"><li><b>Развеять силу</b> — сила снимается со всех целей и с поддержания.</li><li><b>Отменить на себе</b> — на тебе её нет, на других действует.</li><li><b>Не применять</b> — Волнолом остаётся на этот Раунд.</li></ul>`,
    buttons: [
      { action: "dispel", label: "Развеять силу" },
      { action: "self", label: "Отменить на себе" },
      { action: "none", label: "Не применять", default: true }
    ],
    rejectClose: false
  });
  if (choice !== "dispel" && choice !== "self") return false;
  // Цель может быть чужой (NPC Мастера, тест открыт у владельца псайкера) — запись через ГМа.
  if (tag) { const { updateOrRelay } = await import("./command-state.mjs");
    await updateOrRelay(target, { [`flags.warhammer-dbc.${BREAKWATER_FLAG}`]: tag }); }
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Волнолом — ${esc(target.name)}</div>
    <div class="roll-threshold">${choice === "dispel"
      ? `«${esc(label)}» развеяна${casterName ? ` — ${esc(casterName)} снимает её (и поддержание, если было)` : ""}.`
      : `Эффекты «${esc(label)}» на ${esc(target.name)} отменены; на прочих целях сила действует.`} Тест Сопротивления не нужен.</div>
    </div>`, { sound: false });
  return true;
}

// ── Лабиринт Трещин и Чёрный Язык: кнопки под Феноменом/Прорывом ─────────────

/** Одна метка карточки на обе кнопки: Феномен заменяют один раз — Лабиринтом ИЛИ Чёрным Языком. */
export const PHEN_REPLACED_KEY = "phenReplaced";

/** Случайный демон Бестиария этого ранга (и Бога, если задан). Имя или "". */
export async function randomBestiaryDemon(rank, god = "") {
  const pack = game.packs?.get("warhammer-dbc.bestiary");
  if (!pack) return "";
  const index = await pack.getIndex({ fields: ["system.rank", "system.allegiance", "system.isDaemon"] });
  const pool = [...index].filter(e => e.system?.rank === rank && (!god || e.system?.allegiance === god));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)].name : "";
}

async function spawnHostileDemon(rank, god, nearUuid) {
  const name = await randomBestiaryDemon(rank, god);
  if (!name) return "демона подходящего ранга нет в Бестиарии — Мастер выставляет вручную";
  const { defaultSpawnDemonFn } = await import("../apps/demon-summon.mjs");
  await defaultSpawnDemonFn(name, nearUuid);
  return `является <b>${esc(name)}</b> (враждебен; токен — рядом с выбранным токеном)`;
}

/** Кнопка Лабиринта Трещин под Феноменом/Прорывом ("" — вязи нет). */
export function labyrinthButtonsHtml(actor, { peril = false, ePR = 0 } = {}) {
  if (!hasRuleFlag(actor, LABYRINTH_KEY)) return "";
  return `<div class="roll-threshold wh-owner-only" data-actor-uuid="${esc(actor.uuid)}">
    <button type="button" class="wh-labyrinth-btn" data-actor-uuid="${esc(actor.uuid)}" data-peril="${peril ? 1 : 0}" data-epr="${Number(ePR) || 0}"
      title="Лабиринт Трещин: аннулировать ${peril ? "Прорыв (1d5 зарядов вязи)" : "Феномен (1 заряд)"} — 1d5+эPR непоглощаемого E в голову и враждебный демон">
      ${rollIcon("shield", "#9d7cd8")}Лабиринт Трещин: аннулировать ${peril ? "Прорыв" : "Феномен"}
    </button></div>`;
}

export async function handleLabyrinthClick(message, btn) {
  const actor = await fromUuid(btn.dataset.actorUuid).catch(() => null);
  if (!actor?.isOwner) { ui.notifications?.warn("Лабиринт Трещин применяет владелец псайкера (или ГМ)."); return false; }
  const weave = weaveItemWithKey(actor, LABYRINTH_KEY);
  if (!weave) { ui.notifications?.warn("Вязь «Лабиринт Трещин» выгорела или снята."); return false; }
  const peril = btn.dataset.peril === "1";
  const ePR = Number(btn.dataset.epr) || 0;
  const { runCardOnce } = await import("./card-once.mjs");
  return runCardOnce(message, PHEN_REPLACED_KEY, async () => {
    const rolls = [];
    let d5 = 1;
    if (peril) { const r = await new Roll("1d5").evaluate(); rolls.push(r); d5 = r.total; }
    const out = labyrinthOutcome({ peril, d5 });
    const dmgRoll = await new Roll(`1d5 + ${ePR}`).evaluate(); rolls.push(dmgRoll);
    const { applyWoundLoss } = await import("../rules/wounds.mjs");
    const res = await applyWoundLoss(actor, dmgRoll.total);
    const used = (Number(weave.flags?.["warhammer-dbc"]?.[RUNE_USES_FLAG]) || 0) + out.charges;
    const burned = used >= LABYRINTH_USES;
    await weave.update({ [`flags.warhammer-dbc.${RUNE_USES_FLAG}`]: used, ...(burned ? { [`flags.warhammer-dbc.${RUNE_BURNED_FLAG}`]: true } : {}) });
    const demon = await spawnHostileDemon(out.rank, "", actor.uuid);
    const { postTestCard } = await import("../helpers/test-card.mjs");
    await postTestCard(actor, { icon: `${rollIcon("shield", "#9d7cd8")} `, title: `Лабиринт Трещин — ${esc(actor.name)}`,
      lines: [
        `${peril ? "Прорыв" : "Феномен"} аннулирован${peril ? ` (1d5 = ${d5}: зарядов вязи ${out.charges})` : ""}.`,
        `<b>${dmgRoll.total}</b> (1d5+эPR) непоглощаемого E Dmg в голову (Раны ${res.currentWounds} → ${res.newWounds}${res.gotCritical ? `, крит. ${res.newCritical}` : ""}).`,
        `Призыв в 9 м: ${demon}.`,
        burned ? "Вязь выгорела и больше не действует." : `Заряды вязи: ${LABYRINTH_USES - used} из ${LABYRINTH_USES}.`
      ].map(l => `<div class="roll-threshold">${l}</div>`) }, { rolls });
    return true;   // runCardOnce ставит отметку карточки только на true (QA 28.11)
  }, "С этой карточки Лабиринт Трещин уже применён.");
}

/** Кнопка Чёрного Языка (Фетиш с Зарядами у псайкера) под Феноменом/Прорывом. */
export function blackTongueButtonsHtml(actor) {
  const f = [...(actor?.items ?? [])].find(i => i?.flags?.["warhammer-dbc"]?.fetish?.key === "blackTongue"
    && i.flags["warhammer-dbc"].fetish.source && Number(i.flags["warhammer-dbc"].fetish.charges) > 0);
  if (!f) return "";
  return `<div class="roll-threshold wh-owner-only" data-actor-uuid="${esc(actor.uuid)}">
    <button type="button" class="wh-black-tongue-btn" data-actor-uuid="${esc(actor.uuid)}" data-item-id="${esc(f.id)}"
      title="Фетиш Чёрный Язык: 1 Заряд — заменить выпавшее Прорывом «Тёмный Призыв»">
      ${rollIcon("skull", "#c9a35a")}Чёрный Язык: заменить на «Тёмный Призыв» (1 Заряд)
    </button></div>`;
}

export async function handleBlackTongueClick(message, btn) {
  const actor = await fromUuid(btn.dataset.actorUuid).catch(() => null);
  if (!actor?.isOwner) { ui.notifications?.warn("Чёрный Язык применяет владелец псайкера (или ГМ)."); return false; }
  const item = actor.items.get(btn.dataset.itemId);
  const d = item?.flags?.["warhammer-dbc"]?.fetish;
  if (!d || !(Number(d.charges) > 0)) { ui.notifications?.warn("У Чёрного Языка нет Зарядов."); return false; }
  const { runCardOnce } = await import("./card-once.mjs");
  return runCardOnce(message, PHEN_REPLACED_KEY, async () => {
    await item.setFlag("warhammer-dbc", "fetish", { ...d, charges: Number(d.charges) - 1 });
    const { OPPOSED_GODS } = await import("../constants/chaos-patron.mjs");
    const god = OPPOSED_GODS[d.source?.patron] || "";
    const demon = await spawnHostileDemon("lesser", god, actor.uuid);
    const { postTestCard } = await import("../helpers/test-card.mjs");
    await postTestCard(actor, { icon: `${rollIcon("skull", "#c9a35a")} `, title: `Чёрный Язык — ${esc(actor.name)}`,
      lines: [
        `Выпавшее заменено Прорывом «Тёмный Призыв»: ${demon}. Демон враждебен, но атаку вызвавшего не ставит в приоритет.`,
        `Заряды Фетиша: ${Number(d.charges) - 1}.`
      ].map(l => `<div class="roll-threshold">${l}</div>`) });
    return true;   // runCardOnce ставит отметку карточки только на true (QA 28.11)
  }, "С этой карточки Чёрный Язык уже применён.");
}

// ── Козёл Отпущения ─────────────────────────────────────────────────────────

/**
 * Кнопка вязи (запись kind:"script" на предмете): связать эту вязь с носителем
 * второй — единственным отмеченным (T) токеном. Строка — отказ.
 */
export async function linkScapegoatWeave(item) {
  const targets = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
  if (targets.length !== 1) return ui.notifications?.warn("Козёл Отпущения: отметьте (T) одного носителя второй вязи.") || "нет цели";
  const partner = targets[0];
  if (partner.uuid === item.parent?.uuid) return ui.notifications?.warn("Вторая вязь должна быть на другом персонаже.") || "сам на себя";
  await item.setFlag("warhammer-dbc", SCAPEGOAT_FLAG, partner.uuid);
  ui.notifications?.info(`Козёл Отпущения: урон от психосил и варп-оружия по ${item.parent?.name ?? "носителю"} уйдёт ${partner.name} (до 90 м).`);
  return undefined;
}

function tokenOf(actor) {
  return actor?.token ?? actor?.getActiveTokens?.(false, true)?.[0] ?? null;
}

/**
 * Перенаправить урон носителю второй вязи. Возвращает актора-получателя или
 * null (урон остаётся первому).
 */
export async function scapegoatRedirect(actor, damageData) {
  if (!scapegoatApplies(damageData) || !hasRuleFlag(actor, SCAPEGOAT_KEY)) return null;
  const uuid = scapegoatPartnerUuid(actor);
  const partner = uuid ? await fromUuid(uuid).catch(() => null) : null;
  if (!partner || !hasRuleFlag(partner, SCAPEGOAT_KEY)) return null;
  const a = tokenOf(actor), b = tokenOf(partner);
  if (!a || !b || a.parent !== b.parent) return null;
  const { tokenDocEdgeDistance } = await import("../rules/token-distance.mjs");
  if (tokenDocEdgeDistance(a, b, a.parent?.grid) > SCAPEGOAT_RANGE) return null;
  return partner;
}

// ── Зеркало Р'Сулейра ───────────────────────────────────────────────────────

/**
 * Окно Зеркала на кнопке Сопротивления цели. true — сила аннулирована
 * (тест Сопротивления не нужен).
 */
export async function offerMirror(target, { label = "Психосила", caster = null } = {}) {
  if (!hasRuleFlag(target, MIRROR_KEY)) return false;
  const weave = weaveItemWithKey(target, MIRROR_KEY);
  const now = Number(game.time?.worldTime) || 0;
  if (!weave || !mirrorReady(weave.flags?.["warhammer-dbc"]?.[MIRROR_USED_FLAG], now)) return false;
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Зеркало Р'Сулейра — ${target.name}` },
    content: `<p>«${esc(label)}» действует на ${esc(target.name)}. Раз в 9 дней вязь позволяет Реакцией аннулировать силу — и на других целях тоже. За Очко Бесчестия можно сразу поразить ею псайкера${caster ? ` (${esc(caster.name)})` : ""}.</p>`,
    buttons: [
      { action: "annul", label: "Аннулировать (Реакция)" },
      { action: "strike", label: "Аннулировать и поразить псайкера (+1 Очко Бесчестия)" },
      { action: "none", label: "Не применять", default: true }
    ],
    rejectClose: false
  });
  if (choice !== "annul" && choice !== "strike") return false;
  const { spendReaction } = await import("./action-economy.mjs");
  if (!await spendReaction(target)) { ui.notifications?.warn(`${target.name}: нет Реакции для Зеркала.`); return false; }
  let strike = false;
  if (choice === "strike") {
    const { spendCapabilityCost } = await import("./capability-cost.mjs");
    strike = await spendCapabilityCost(target, { pool: "infamy", amount: 1 }, "Зеркало Р'Сулейра");
  }
  await weave.update({ [`flags.warhammer-dbc.${MIRROR_USED_FLAG}`]: now });
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(target, `<div class="wh-roll-result">
    <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Зеркало Р'Сулейра — ${esc(target.name)}</div>
    <div class="roll-threshold">«${esc(label)}» аннулирована — и на прочих целях, получивших её вместе с ${esc(target.name)} или после. Тест Сопротивления не нужен.</div>
    ${strike ? `<div class="roll-threshold">Сила обращена против псайкера${caster ? ` <b>${esc(caster.name)}</b>` : ""}: её эффект применяется к нему (Мастер наносит по карточке силы).</div>` : ""}
    <div class="roll-threshold" style="font-size:0.85em;">Следующее применение — через 9 дней.</div>
  </div>`, { sound: false });
  return true;
}

// ── Кобальтовое Пламя ───────────────────────────────────────────────────────

/** Непоглощённый урон оружием с вязью по заражённому: тест T, исцеление болезней. */
export async function cobaltFlameOnDamage(weaponUuid, target, net) {
  if (!weaponUuid || !(Number(net) > 0)) return;
  const diseases = [...(target?.items ?? [])].filter(i => i?.type === "disease");
  if (!diseases.length) return;
  const weapon = await fromUuid(weaponUuid).catch(() => null);
  if (weapon?.type !== "weapon") return;
  const { isItemActive } = await import("../apps/effects.mjs");
  if (!weaveOnItem(weapon, COBALT_FLAME_KEY, isItemActive)) return;
  const now = Number(game.time?.worldTime) || 0;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const title = `Кобальтовое Пламя — ${esc(target.name)}`;
  if ((Number(target.getFlag?.("warhammer-dbc", COBALT_IMMUNE_FLAG)) || 0) > now) {
    await postTestCard(target, { title, lines: [`<div class="roll-threshold">Цель недавно прошла тест — иммунитет к вязи ещё действует.</div>`] }, { sound: false });
    return;
  }
  const thr = cobaltThreshold(target.system?.characteristics?.t?.total, net);
  const roll = await new Roll("1d100").evaluate();
  const { testOutcome } = await import("../rules/roll-outcome.mjs");
  const out = testOutcome(roll.total, thr);
  const lines = [`Тест T−${2 * net} (<b>${thr}</b>): <b>${roll.total}</b> — ${out.success ? `Успех: иммунитет к вязи на 7 дней` : `Провал (${out.deg})`}.`];
  if (out.success) {
    await target.setFlag("warhammer-dbc", COBALT_IMMUNE_FLAG, now + COBALT_IMMUNE_SECONDS);
  } else {
    const pool = [...diseases];
    const cured = [];
    for (let i = 0; i < cobaltCures(out.deg) && pool.length; i++) cured.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    if (cured.length) await target.deleteEmbeddedDocuments("Item", cured.map(d => d.id));
    lines.push(`Исцелено болезней: <b>${cured.map(d => esc(d.name)).join(", ") || "—"}</b>.`);
    const nurgle = String(target.system?.allegiance || target.system?.patronGod || "") === "nurgle";
    if (nurgle && cured.length) {
      const { applyWoundLoss } = await import("../rules/wounds.mjs");
      const dmg = COBALT_NURGLE_DAMAGE * cured.length;
      const res = await applyWoundLoss(target, dmg);
      lines.push(`Покровительство Нургла: <b>${dmg}</b> непоглощаемого E Dmg (Раны ${res.currentWounds} → ${res.newWounds}).`);
    }
  }
  await postTestCard(target, { title, lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { rolls: [roll] });
}

// ── Ловушка Хазофета ────────────────────────────────────────────────────────

/** Оружие персонажа, в которое вселяется демон (окно выбора; одно — без окна). */
async function pickHazofetWeapon(actor) {
  const list = [...(actor.items ?? [])].filter(i => i.type === "weapon" && !i.system?.daemonWeapon?.bound);
  if (list.length <= 1) return list[0] ?? null;
  const id = await foundry.applications.api.DialogV2.prompt({
    window: { title: `Ловушка Хазофета — ${actor.name}` },
    content: `<p>Демон вселяется в оружие по выбору персонажа:</p><select name="w">${list.map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join("")}</select>`,
    ok: { label: "Вселить", callback: (_e, btn) => btn.form.elements.w.value },
    rejectClose: false
  });
  return id ? actor.items.get(id) : null;
}

/**
 * Кнопка вязи: отмеченный (T) демон только что успешно провёл Одержимость против
 * носителя. Тест W−30; Провал — демон в оружии носителя. Вязь выгорает. Строка — отказ.
 */
export async function springHazofetTrap(item) {
  const wearer = item?.parent;
  const demons = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
  if (!wearer || demons.length !== 1) return ui.notifications?.warn("Ловушка Хазофета: отметьте (T) демона, который провёл Одержимость.") || "нет демона";
  const demon = demons[0];
  const thr = (Number(demon.system?.characteristics?.wp?.total) || 0) + HAZOFET_MOD;
  const roll = await new Roll("1d100").evaluate();
  const { testOutcome } = await import("../rules/roll-outcome.mjs");
  const out = testOutcome(roll.total, thr);
  const lines = [`${esc(demon.name)}: тест W−30 (<b>${thr}</b>): <b>${roll.total}</b> — ${out.success ? "Успех" : `Провал (${out.deg})`}.`];
  if (out.success) {
    lines.push("Демон считается проигравшим атаку Одержимостью.");
  } else {
    const binding = hazofetBinding(out.deg);
    const weapon = await pickHazofetWeapon(wearer);
    if (!weapon) lines.push(`Демон вселяется в оружие ${esc(wearer.name)} (Связывание ${binding}) — подходящего оружия нет, Мастер решает вручную.`);
    else {
      const { bindDemonIntoWeapon } = await import("../apps/demon-weapon-forge.mjs");
      const ch = demon.system?.characteristics ?? {};
      const done = await bindDemonIntoWeapon(weapon, { god: demon.system?.allegiance || "undivided", demonName: demon.name,
        demonWb: Number(ch.wp?.bonus) || Math.floor((Number(ch.wp?.total) || 0) / 10), demonInf: Number(ch.inf?.total) || 0, binding });
      lines.push(done ? `Демон заключён в «${esc(weapon.name)}» — Демоническое оружие, Связывание <b>${binding}</b>.`
        : `Выбор свойств отменён — «${esc(weapon.name)}» не осквернено; Мастер решает вручную.`);
    }
  }
  await item.update({ [`flags.warhammer-dbc.${RUNE_BURNED_FLAG}`]: true });
  lines.push("Вязь выгорела и разрушена.");
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(wearer, { icon: `${rollIcon("shield", "#9d7cd8")} `, title: `Ловушка Хазофета — ${esc(wearer.name)}`,
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { rolls: [roll] });
  return undefined;
}
