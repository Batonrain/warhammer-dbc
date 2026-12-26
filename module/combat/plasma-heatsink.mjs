// module/combat/plasma-heatsink.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды плазмы при Перегреве (справка Аудита «Моды оружия» И-11, core стр. 171).
//
//  Выгорающий Тепловой Банк — «Когда оружие перегревается, оно не наносит урон по
//    персонажу, а центрирует на нём шаблон Smoke (4), и эта модификация
//    уничтожается, уменьшая Надёжность оружия на 1 до ремонта». Сам, без выбора.
//  Критический Накопитель — «Реакция, чтобы отложить Перегрев до следующего
//    выстрела: +1d10 Dmg, автоматически перегревается сразу после него и ломается
//    до ремонта. Не выстрелил за 2 Раунда — взрыв в конце Хода стрелка, Blast (3/+2)
//    и +1d10 Dmg».
//  Откладывающий Тепловой Банк — «Реакция — выпустить оружие из рук и не получить
//    урона; 1d5+1 Раундов оно не стреляет; взявший в руки или на разгрузку получает
//    2d10 E(Fl) в касающуюся часть тела (в момент взятия или в начале Хода)».
//
//  Не сделано: «у комби-подствольника Откладывающий Банк клинит основное оружие» —
//  за столом. Расчёт сроков — чистые функции ниже (тесты без Foundry).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
export const BURNOUT_SMOKE = 4;
export const DEFERRED_FLAG = "deferredOverheat";
export const HOT_FLAG = "heatsinkHot";
export const CAPACITOR_ROUNDS = 2;
export const HOT_ROUNDS_FORMULA = "1d5+1";
export const HOT_TOUCH_FORMULA = "2d10";

const fx = m => m?.system?.effects ?? {};

/** Моды плазмы на оружии (установлены, не сгорели). */
export function heatsinkMods(actor, weapon) {
  return [...(actor?.items ?? [])].filter(m => m?.type === "weaponMod" && m.system?.installedOn === weapon?.id
    && !m.system?.spent && (fx(m).burnoutHeatsink || fx(m).criticalCapacitor || fx(m).delayerHeatsink));
}

/** Раскалено ли оружие Откладывающим Банком сейчас (тот же бой, Раунд не позже срока). */
export function weaponHot(flag, combat) {
  return !!(flag && combat && flag.combatId === combat.id && (Number(combat.round) || 0) <= (Number(flag.untilRound) || 0));
}

/** Взрывается ли отложенный Перегрев в конце этого Хода (2 Раунда без выстрела). */
export function capacitorExpired(flag, combat) {
  return !!(flag && combat && flag.combatId === combat.id
    && (Number(combat.round) || 0) >= (Number(flag.round) || 0) + CAPACITOR_ROUNDS);
}

const flagOf = (item, key) => item?.getFlag?.(NS, key) ?? item?.flags?.[NS]?.[key];

/**
 * Перегрев с модами (зовёт combat/overheats.mjs::resolveOverheat до урона по стрелку).
 * @returns {Promise<{handled:boolean, buttons:string}>} handled — урона по стрелку нет (Выгорающий Банк);
 *          buttons — кнопки Реакций для карточки Перегрева
 */
export async function overheatWithHeatsinks(actor, weapon) {
  const mods = heatsinkMods(actor, weapon);
  const burnout = mods.find(m => fx(m).burnoutHeatsink);
  if (burnout) {
    await burnout.update({ "system.spent": true, "system.wear": 1 });
    await placeShooterSmoke(actor, weapon);
    const { postTestCard } = await import("../helpers/test-card.mjs");
    await postTestCard(actor, {
      title: `${esc(actor.name)} — Перегрев: ${esc(weapon.name)}`,
      lines: [`<div class="roll-threshold">♨️ «${esc(burnout.name)}» сгорел: урона по стрелку нет, на нём облако пара Smoke (${BURNOUT_SMOKE}); Надёжность оружия −1 до ремонта (½ смены, без теста).</div>`]
    });
    return { handled: true, buttons: "" };
  }
  const btn = (kind, label) => `<button class="wh-heatsink-btn" type="button" data-kind="${kind}"
      data-weapon-id="${weapon.id}" data-actor-uuid="${actor.uuid}">${label}</button>`;
  const buttons = [
    mods.some(m => fx(m).criticalCapacitor) ? btn("capacitor", "Критический Накопитель: отложить Перегрев (Реакция)") : "",
    mods.some(m => fx(m).delayerHeatsink) ? btn("delayer", "Откладывающий Банк: бросить оружие без урона (Реакция)") : ""
  ].filter(Boolean).join(" ");
  return { handled: false, buttons };
}

async function placeShooterSmoke(actor, weapon) {
  try {
    const tok = actor.getActiveTokens?.()[0];
    if (!tok || !canvas?.ready) return;
    const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
    const { createSmokeZone } = await import("../regions/difficult-terrain.mjs");
    const c = tok.center ?? { x: tok.x, y: tok.y };
    await createSmokeZone({ ...blastCircleShape(BURNOUT_SMOKE, pxPerMeter()), x: c.x, y: c.y }, `Пар: ${weapon.name}`);
  } catch (e) { console.warn("Warhammer DBC | Пар Выгорающего Банка:", e); }
}

/** Клик Реакции на карточке Перегрева: раз на карточку, урон по стрелку с карточки гаснет. */
export async function performHeatsinkReaction(actor, weapon, kind, message) {
  if (!actor?.isOwner) return ui.notifications.warn("⚠️ Реакцию тратит владелец стрелка (или МИ).");
  if (!weapon) return ui.notifications.warn("⚠️ Оружие не найдено.");
  const { runCardOnce } = await import("./card-once.mjs");
  return runCardOnce(message, "heatsinkUsed", async () => {
    const { spendReaction } = await import("./action-economy.mjs");
    if (!await spendReaction(actor, { physical: true })) return false;
    const combat = game.combat;
    if (kind === "capacitor") {
      await weapon.setFlag(NS, DEFERRED_FLAG, { combatId: combat?.id ?? "", round: Number(combat?.round) || 0 });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content:
        `<div class="roll-allout-note">⚡ «${esc(weapon.name)}»: Перегрев отложен. Следующий выстрел +1d10 Dmg, сразу после него — Перегрев и поломка. Не выстрелит за ${CAPACITOR_ROUNDS} Раунда — взрыв в конце Хода.</div>` });
      return true;
    }
    const r = await new Roll(HOT_ROUNDS_FORMULA).evaluate();
    await weapon.update({ "system.equipped": false });
    await weapon.setFlag(NS, HOT_FLAG, { combatId: combat?.id ?? "", untilRound: (Number(combat?.round) || 0) + r.total });
    await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], content:
      `<div class="roll-allout-note">♨️ «${esc(weapon.name)}» брошено — урона нет. Раскалено: не стреляет ${r.total} Раунд(ов); взявший в руки получит ${HOT_TOUCH_FORMULA} E(Fl) Dmg.</div>` }));
    return true;
  }, "Реакция на этот Перегрев уже потрачена.");
}

/** Карточка ожога: взял раскалённое оружие (или держит в начале Хода). */
export async function postHotTouch(actor, weapon) {
  const { getHeldHand } = await import("../rules/hands.mjs");
  const loc = getHeldHand(weapon) === "left" ? "Л. Рука" : "П. Рука";
  const r = await new Roll(HOT_TOUCH_FORMULA).evaluate();
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], content:
    `<div class="roll-allout-note">♨️ «${esc(weapon.name)}» ещё раскалено (Откладывающий Тепловой Банк): ${HOT_TOUCH_FORMULA} E(Fl) = <b>${r.total}</b> в ${loc}.</div>
     <button class="wh-apply-dmg-btn" type="button" data-force-target="${esc(actor.uuid)}" data-damage="${r.total}" data-penetration="0"
       data-damage-type="energy" data-damage-subtype="flame" data-hit-location="${loc}" data-weapon-name="${esc(weapon.name)}"
       data-attacker="${esc(actor.name)}" data-attacker-uuid="${esc(actor.uuid)}">Применить урон: ${r.total} → ${esc(actor.name)}, ${loc}</button>` }));
}

/**
 * Атака отложенным Перегревом (Критический Накопитель): +1d10 к формуле урона, после выстрела — Перегрев.
 * @returns {boolean} отложен ли Перегрев у этого оружия
 */
export function hasDeferredOverheat(weapon) {
  return !!flagOf(weapon, DEFERRED_FLAG);
}

/** После выстрела с отложенным Перегревом: метка снята, оружие сломано, урон Перегрева по стрелку. */
export async function releaseDeferredOverheat(actor, weapon, { damage, penetration, wp, rv }) {
  await weapon.unsetFlag(NS, DEFERRED_FLAG);
  await weapon.update({ "system.destroyed": true });
  const { resolveOverheat } = await import("./overheats.mjs");
  await resolveOverheat(actor, weapon, { damage, penetration, wp, rv, skipHeatsinks: true,
    note: "Критический Накопитель: отложенный Перегрев сработал сразу после выстрела, оружие сломано до ремонта (½ смены, без теста)." });
}

/**
 * Конец Хода стрелка: Накопитель, не выстреливший за 2 Раунда, взрывается (Blast (3/+2), урон оружия +1d10).
 * Начало Хода: раскалённое оружие в руках жжёт.
 */
export async function heatsinkTurnEnd(actor, combat) {
  for (const w of actor?.items ?? []) {
    if (w?.type !== "weapon") continue;
    const flag = flagOf(w, DEFERRED_FLAG);
    if (!capacitorExpired(flag, combat)) continue;
    await w.unsetFlag(NS, DEFERRED_FLAG);
    await w.update({ "system.destroyed": true });
    let r = null;
    try { r = await new Roll(`${w.system?.damage || "1d10"}+1d10`).evaluate(); } catch { r = null; }
    await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: r ? [r] : [], content:
      `<div class="roll-allout-note">💥 «${esc(w.name)}»: отложенный Перегрев не разрядился за ${CAPACITOR_ROUNDS} Раунда — оружие взрывается шаблоном Blast (3/+2) на стрелке, урон оружия +1d10 = <b>${r?.total ?? "?"}</b>. Оружие уничтожено.</div>
       ${r ? `<button class="wh-apply-dmg-btn" type="button" data-damage="${r.total}" data-penetration="${Number(w.system?.penetration) || 0}"
         data-damage-type="${w.system?.damageType || "energy"}" data-damage-subtype="${w.system?.damageSubtype || ""}" data-blast="3"
         data-weapon-name="${esc(w.name)}" data-attacker="${esc(actor.name)}" data-attacker-uuid="${esc(actor.uuid)}">Урон ${r.total} по выделенным в шаблоне</button>` : ""}` }));
  }
}

export async function heatsinkTurnStart(actor, combat) {
  for (const w of actor?.items ?? []) {
    if (w?.type === "weapon" && w.system?.equipped && weaponHot(flagOf(w, HOT_FLAG), combat)) await postHotTouch(actor, w);
  }
}

/** Взял раскалённое оружие — ожог (updateItem у того, кто снаряжал). */
export function initHeatsinkHooks() {
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if (userId !== game.user.id || item?.type !== "weapon") return;
    if (changes?.system?.equipped !== true) return;
    if (weaponHot(flagOf(item, HOT_FLAG), game.combat) && item.parent) await postHotTouch(item.parent, item);
  });
}
