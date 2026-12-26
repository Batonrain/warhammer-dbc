// module/combat/body-gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряжение «тело и урон» (core стр. 243) — Foundry-сторона rules/body-gear.mjs
//  (там — книга и решения). Встроено в конвейер урона combat/damage.mjs:
//    bodyGearBeforeWounds — до записи Ран: Власяницы Переноса (Варп-Оружие),
//      уменьшение Тернового Сердца слаанешиту;
//    bodyGearAfterWounds — после: +6 А Тернового Сердца, Реакция (Best),
//      укус Серебряных Клыков (лечение кусающему, W+0 жертвы).
//  Выжигание Души (hooks.mjs::_executeSoulBurn) зовёт ciliceTransfer сама.
// ════════════════════════════════════════════════════════════════════════════

import {
  cilicePartner, ciliceShare, ciliceReceived, thornHeartOf, thornHeartWeight, thornHeartReduce,
  THORN_HEART_A, THORN_HEART_EFFECT_FLAG, isSilverFangsBite, SILVER_FANGS_HEAL,
  choirOf, choirSouls, choirSoulGain, CHOIR_MAX_SOULS, CHOIR_SOULS_FLAG
} from "../rules/body-gear.mjs";
import { isKillingBlow } from "../rules/demon-god-traits.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { isSoullessActor } from "../rules/predicates.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { expectedPhase } from "../constants/effect-keys.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { applyConditionWithDuration } from "./condition-effects.mjs";
import { esc } from "../helpers/utils.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NS = "warhammer-dbc";
const note = html => `<div class="dmg-tb-note">${html}</div>`;
const AG_KEY = "system.characteristics.ag.totalFx";
const THORN_COUNT_FLAG = "thornHeartCount";

const aliveSouled = a => !a?.flags?.[NS]?.deceased && !isSoullessActor(a);
/**
 * Кандидаты во второго носителя: связанные акторы мира (персонажи) и акторы токенов сцены.
 * Шаблоны несвязанных токенов из боковой панели — не носители (ревью #24: иначе урон NPC
 * уходил в шаблон «Культист» и каждый следующий токен рождался раненым).
 */
function candidates() {
  const out = new Map();
  for (const a of globalThis.game?.actors ?? []) if (a.prototypeToken?.actorLink) out.set(a.uuid, a);
  for (const t of globalThis.canvas?.scene?.tokens ?? []) if (t.actor) out.set(t.actor.uuid, t.actor);
  return [...out.values()];
}

/**
 * Власяницы: перенести непоглощённый урон на второго носителя.
 * @returns {Promise<{own:number, note:string}>}
 */
export async function ciliceTransfer(actor, net) {
  if (!(net > 0)) return { own: net, note: "" };
  const pair = cilicePartner(actor, candidates(), { isActive: isItemActive, isAliveSouled: aliveSouled });
  if (!pair) return { own: net, note: "" };
  const share = ciliceShare(net, pair.mine);
  const wb = Number(pair.actor.system?.characteristics?.wp?.bonus) || 0;
  const got = ciliceReceived(share.partner, pair.item, wb);
  let tail = "";
  if (got > 0 && (globalThis.game?.user?.isGM || pair.actor.isOwner)) {
    const loss = await applyWoundLoss(pair.actor, got);
    tail = ` (Раны ${loss.currentWounds} → ${loss.newWounds}${loss.gotCritical ? `, крит. ${loss.newCritical}` : ""})`;
  } else if (got > 0) {
    // Чужой носитель — Раны пишет ГМ по сокету (ревью #24: иначе урон пропадал целиком).
    const { writeToTarget } = await import("./gm-relay.mjs");
    const sent = await writeToTarget(pair.actor, { kind: "ciliceDamage", amount: Math.min(80, got) }, actor);
    tail = sent ? " (записывает МИ)" : "";
    if (!sent) return { own: net, note: "" }; // ГМа нет — урон остаётся на цели, не пропадает
  }
  const text = `🧵 ${esc(pair.mine.name)}: ${share.own ? `${esc(actor.name)} получает ${share.own}, ` : ""}${got} непоглощённого урона переходит на ${esc(pair.actor.name)}${tail}.`;
  return { own: share.own, note: note(text) };
}

/** До записи Ран: Власяницы (только Варп-Оружие) и Терновое Сердце слаанешита. */
export async function bodyGearBeforeWounds(actor, netDamage, { warpWeapon = false } = {}) {
  const notes = [];
  let net = netDamage;
  if (warpWeapon && net > 0) {
    const c = await ciliceTransfer(actor, net);
    net = c.own;
    if (c.note) notes.push(c.note);
  }
  const heart = net > 0 && globalThis.game?.combat?.started ? thornHeartOf(actor, isItemActive) : null;
  if (heart) {
    const reduced = thornHeartReduce(net, thornCount(heart), actor);
    if (reduced !== net) notes.push(note(`🐍 ${esc(heart.name)}: урон ${net} → ${reduced} (уже было ${thornCount(heart)}).`));
    net = reduced;
  }
  return { net, notes };
}

function thornCount(heart) {
  const f = heart?.flags?.[NS]?.[THORN_COUNT_FLAG];
  const cid = globalThis.game?.combat?.id ?? "";
  return f && f.combatId === cid ? Number(f.n) || 0 : 0;
}

/** После записи Ран: +6 А (Терновое Сердце), Реакция (Best), укус Серебряных Клыков. */
export async function bodyGearAfterWounds(actor, net, { attackerUuid = "", weaponUuid = "", woundsBefore = 0, woundsAfter = 0 } = {}) {
  const notes = [];
  if (!(net > 0)) return notes;
  const attacker = attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null;
  // Кошмарный Хор (core стр. 243): убийство персонажа с душой — осколок (до 6), Good — 2 за жертву в Шоке/Подавлении/Горящую.
  if (attacker && isKillingBlow(woundsBefore, woundsAfter) && !isSoullessActor(actor)) {
    const choir = choirOf(attacker, isItemActive);
    if (choir) {
      const cond = actor.system?.conditions ?? {};
      const gain = choirSoulGain(choir, { shocked: !!cond.shocked, pinned: !!cond.pinned, burning: !!cond.burning });
      const souls = Math.min(CHOIR_MAX_SOULS, choirSouls(choir) + gain);
      if (globalThis.game?.user?.isGM || attacker.isOwner) {
        await choir.setFlag(NS, CHOIR_SOULS_FLAG, souls);
        notes.push(note(`🎶 ${esc(choir.name)}: осколок души ${esc(actor.name)} пойман — ${souls}/${CHOIR_MAX_SOULS}.`));
      } else notes.push(note(`🎶 ${esc(choir.name)}: +${gain} осколок души (запишите — нет прав).`));
    }
  }
  // «+6 к А … теряется по завершении боя или сцены» — вне боя счёт не ведётся (ревью #24: иначе навсегда).
  const heart = globalThis.game?.combat?.started ? thornHeartOf(actor, isItemActive) : null;
  if (heart) {
    const w = thornHeartWeight(heart, attacker);
    const n = thornCount(heart) + w;
    await heart.setFlag(NS, THORN_COUNT_FLAG, { combatId: globalThis.game?.combat?.id ?? "", n });
    const bonus = await bumpThornA(actor, THORN_HEART_A * w);
    let line = `🐍 ${esc(heart.name)}: +${THORN_HEART_A * w} к А до конца боя (всего +${bonus}).`;
    if (heart.system?.quality === "best") {
      const r = actor.system?.reactions ?? {};
      const max = Number(r.max) || 0, cur = Number(r.value) || 0;
      if (cur < max) { await actor.update({ "system.reactions.value": cur + 1 }); line += " Восстановлена 1 Реакция."; }
    }
    notes.push(note(line));
  }
  const weapon = weaponUuid ? await fromUuid(weaponUuid).catch(() => null) : null;
  if (attacker && isSilverFangsBite(weapon)) notes.push(...await silverFangsBite(attacker, actor));
  return notes;
}

/** +N к А эффектом на акторе (метка thornHeartA); вернёт итоговую прибавку. */
async function bumpThornA(actor, add) {
  const fx = [...(actor.effects ?? [])].find(e => e.getFlag?.(NS, THORN_HEART_EFFECT_FLAG));
  const cur = Number(fx?.getFlag?.(NS, THORN_HEART_EFFECT_FLAG)) || 0;
  const total = cur + add;
  const changes = [{ key: AG_KEY, type: "add", value: total, phase: expectedPhase(AG_KEY), priority: 0 }];
  if (fx) await fx.update({ "system.changes": changes, name: `Терновое Сердце: +${total} А`, [`flags.${NS}.${THORN_HEART_EFFECT_FLAG}`]: total });
  else await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: `Терновое Сердце: +${total} А`, img: "icons/svg/heal.svg",
    system: { changes }, flags: { [NS]: { [THORN_HEART_EFFECT_FLAG]: total } }
  }]);
  return total;
}

/** Конец боя: прибавка А Тернового Сердца теряется (участники боя). */
export async function clearThornHeart(combat) {
  for (const c of combat?.combatants ?? []) {
    const a = c?.actor;
    const ids = [...(a?.effects ?? [])].filter(e => e.getFlag?.(NS, THORN_HEART_EFFECT_FLAG)).map(e => e.id);
    if (ids.length && (globalThis.game?.user?.isGM || a.isOwner)) await a.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** Укус Серебряных Клыков нанёс урон: кусающий +1d5+1 Ран, жертва W+0 или Беспомощна на Провалы Раундов. */
async function silverFangsBite(attacker, victim) {
  const out = [];
  const heal = await new Roll(SILVER_FANGS_HEAL).evaluate();
  if (globalThis.game?.user?.isGM || attacker.isOwner) {
    const { healActor } = await import("./heal-target.mjs");
    const r = await healActor(attacker, heal.total, { supernatural: true });
    out.push(note(`🦷 Серебряные Клыки: ${esc(attacker.name)} съедает плоть — восстановлено ${r.applied} из ${heal.total} Ран.${r.pariahNote ? ` ${esc(r.pariahNote)}` : ""}`));
  } else out.push(note(`🦷 Серебряные Клыки: ${esc(attacker.name)} восстанавливает ${heal.total} Ран (запишите — нет прав).`));
  const t = await rollConditionCharTest(victim, "wp", 0);
  if (t.success) out.push(note(`🦷 ${esc(victim.name)}: W+0 (${t.eff}): ${t.rv} — воля держится.`));
  else {
    const rounds = testOutcome(t.rv, t.eff).deg;
    const ok = await applyConditionWithDuration(victim, "helpless", { value: rounds, unit: "rounds" });
    out.push(note(`🦷 ${esc(victim.name)}: W+0 (${t.eff}): ${t.rv} — ${ok ? `Беспомощен на ${rounds} Раунд(а)` : "иммунитет к Беспомощности"}.`));
  }
  return out;
}

/**
 * Гравишют при падении (combat/movement-actions.mjs::_resolveFallDamage):
 * { safe, height, line, rolls } — safe: приземлился без урона.
 */
export async function gravchuteLanding(actor, height) {
  const { gravchuteOf, gravchuteMod, gravchuteFailHeight } = await import("../rules/body-gear.mjs");
  const chute = gravchuteOf(actor, isItemActive);
  if (!chute) return null;
  const rolls = [];
  if (chute.system?.quality === "poor") {
    const misfire = await new Roll("1d10").evaluate();
    rolls.push(misfire);
    if (misfire.total === 1) return { safe: false, height, rolls,
      line: `<div class="roll-threshold">🪂 ${esc(chute.name)} (Poor.Q): 1d10 = 1 — не сработал.</div>` };
  }
  const { skillTotalWith } = await import("./mech1-rolls.mjs");
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const mod = gravchuteMod(chute);
  const base = Number(skillTotalWith(actor, { group: "operate", specialty: "aeronautica" })) || 0;
  const rm = collectTestMods(actor, { kind: "skill", skill: "operate", char: "ag" });
  const eff = base + mod + rm.total;
  const roll = await new Roll("1d100").evaluate();
  rolls.push(roll);
  const { success, deg } = testOutcome(roll.total, eff);
  if (success) return { safe: true, height, rolls,
    line: `<div class="roll-threshold">🪂 ${esc(chute.name)}: Operate (Aeronautica)+${mod} (${eff}): ${roll.total} — безопасная посадка.</div>` };
  const h = gravchuteFailHeight(height, deg);
  return { safe: false, height: h, rolls,
    line: `<div class="roll-threshold">🪂 ${esc(chute.name)}: Operate (Aeronautica)+${mod} (${eff}): ${roll.total} — провал (${deg}), высота падения ${height} → ${h} м.</div>` };
}

/** Кнопка Кошмарного Хора: свободным действием выпустить осколок — +1d5+1 Ран, Усталость снята. */
export async function useNightmareChoir(item) {
  const actor = item?.actor;
  if (!actor) return "Кошмарный Хор: предмет не у персонажа.";
  if (!choirOf(actor, isItemActive)) return "Кошмарный Хор звучит только для слаанешита и только надетый.";
  const souls = choirSouls(item);
  if (souls <= 0) return "Кошмарный Хор: осколков душ нет.";
  const heal = await new Roll(SILVER_FANGS_HEAL).evaluate();
  await item.setFlag(NS, CHOIR_SOULS_FLAG, souls - 1);
  const { healActor } = await import("./heal-target.mjs");
  const r = await healActor(actor, heal.total, { supernatural: true, extra: { "system.fatigue.value": 0 } });
  const best = item.system?.quality === "best" ? " Best.Q: рейтинг Страха 1 до начала следующего Хода." : "";
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [heal],
    content: `<div class="wh-roll-result"><div class="roll-header">🎶 Кошмарный Хор — ${esc(actor.name)}</div>
      <div class="roll-threshold">Осколок выпущен (осталось ${souls - 1}): восстановлено ${r.applied} из ${heal.total} Ран, вся Усталость снята.
      Слаанешиты, слышащие рёв, до начала следующего Хода ${esc(actor.name)} — без штрафа Усталости, Оглушения и Критических Эффектов (кроме смерти и потери органов).${best}</div></div>` }));
}
