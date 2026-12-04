// module/apps/torture.mjs
// ════════════════════════════════════════════════════════════════════════
//  Общий диалог ПЫТКИ для всех персонажей (3-dc87, решение владельца
//  24.10.2026: «один общий диалог пыток для всех, на основе
//  apps/skillful-torture.mjs, который был только у Друкхари; Мучитель
//  подвесить к нему»).
//
//  Тест пытки — тот же, что у Искусной Пытки (книга, Друкхари): встречный
//  Interrogate(Int)−20 пытающего против W+0 жертвы, оба бросают. У диалога
//  есть модификаторы обеим сторонам (поля «Мод. пытающего»/«Мод. жертвы»).
//
//  • Режим «Искусная Пытка» (skillful) — всё как раньше: при победе Боль и
//    лечение Характеристик всем друкхари рядом, дневной лимит W.b, Пожиратель
//    Боли. Доступен только владельцу Таланта (кнопка в sheets/tabs/combat.mjs).
//  • Мучитель (Медик, medic.core.torturer): «проводя пытки или ассистируя в
//    них» — тест Medicae−10 владельца Таланта (сам пытающий или ассистент),
//    −3×Успехи на встречный тест жертвы; при неудачном тесте пыток — без урона
//    жертве и она пригодна для дальнейших пыток.
//
//  Обычная Пытка — по книге (core-12-m п.1, вопрос 30 — Сергей: «а»; Навык
//  Interrogate (W)): «Тесты на Interrogate всегда встречные (vs W), являются
//  тестами Морали… на 3+ Провала они наносят цели 1d10 непоглощаемого R урона
//  и делают ее непригодной для пыток на сутки… За каждый Успех… либо
//  выудить… правдивый ответ…, либо нанести жертве 1d5 урона в W. Цель пыток не
//  может восстанавливать урон в W, пока не пройдут сутки». Ответ — забота
//  стола; урон в W — кнопками по числу Успехов (восстанавливается не раньше
//  суток), «непригодна сутки» — флаг на жертве (TORTURE_UNFIT_FLAG). Мучитель
//  отменяет урон и непригодность при неудаче. Int−20 — только Искусной Пытке.
//  Арифметика Мучителя — rules/torture.mjs; помощники Искусной Пытки —
//  apps/skillful-torture.mjs (оттуда они и взяты).
// ════════════════════════════════════════════════════════════════════════

import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { resolveTest } from "../rules/resolve-test.mjs";
import { moraleAutoPass } from "../rules/morale-auto.mjs";
import { rollD100WithReroll } from "../rules/test-kind-widget.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { EATER_OF_PAIN_CAPABILITY, eaterOfPainChoiceButtonsHtml } from "../rules/eater-of-pain.mjs";
import { TORTURER_CAP } from "../rules/medic-talents.mjs";
import { clearForesight } from "./talent-actions.mjs";
import { testSuccesses, torturerVictimPenalty, torturerThreshold, tortureToolsOf, tortureToolsEffect,
  deprivationChamberOf, fitsDeprivationChamber, tortureBlocked } from "../rules/torture.mjs";
import { sizeOf } from "../rules/predicates.mjs";
import { isItemActive } from "./effects.mjs";
import { hasVeilOfLies } from "../rules/cognitae-talents.mjs";
import { charDamageButtonHtml } from "../combat/char-damage-button.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { releaseFatigueLockFields } from "../rules/fatigue-locks.mjs";
import { writeToTarget } from "../combat/gm-relay.mjs";
import {
  interrogateIntTotal, interrogateWpTotal, extraTiers, drukhariNearby, grantTortureBenefit,
  tortureBenefitAvailable, markTortureBenefitUsed
} from "./skillful-torture.mjs";

/**
 * Модификаторы и переброс стороны — тем же приёмом, что combat/intimidate.mjs
 * ::_sideModsAndReroll: оба бросают здесь без промежуточного диалога-галочки,
 * так что переброс области "morale" (Unshakeable Will и подобные) применяется
 * автоматически, не чекбоксом (task-284f, живая проверка 22.10.2026).
 */
function _sideModsAndReroll(resolved) {
  const list = [...resolved.autoMods, ...resolved.mods.filter(m => !m.askOnly)];
  const total = list.reduce((sum, m) => sum + (Number(m.value) || 0), 0);
  const parts = list.map(m => `${m.label} ${Number(m.value) >= 0 ? "+" : ""}${m.value}`);
  const reroll = resolved.rerolls.find(r => r.who !== "target" && r.mode !== "reverse");
  // Запись Конструктора «автоуспех» с областью «сопротивление допросу» (Вуаль
  // Лжи): у жертвы нет своего окна с галочкой — условие и так выполнено.
  const auto = list.find(m => m.autoSuccess) ?? null;
  return { total, parts, auto, reroll: reroll ? { mode: reroll.mode, rolls: reroll.rolls, label: reroll.label } : null };
}

/**
 * Вуаль Лжи (Когнитэ, Sahara 581-7bb9): кнопка «подсунуть прокси-личность» —
 * тест Deceive(I)+0 жертвы против Успехов пытающего (обработчик — hooks.mjs,
 * бросок — combat/cognitae.mjs::useVeilOfLiesProxy). Пустая строка — Черты нет.
 */
export function veilProxyButtonHtml(target, torturer, torturerSuccesses) {
  if (!hasVeilOfLies(target)) return "";
  const n = Math.max(0, Number(torturerSuccesses) || 0);
  return `<div class="roll-threshold"><button type="button" class="wh-veil-proxy-btn"
    data-actor-uuid="${esc(target.uuid)}" data-successes="${n}" data-attacker-name="${esc(torturer?.name ?? "")}"
    >🎭 Вуаль Лжи: подсунуть прокси-личность (Deceive(I)+0 против ${n} Успехов)</button></div>`;
}

/** «Непригодна для пыток на сутки» — worldTime, до которого пытку не начать (core-12-m п.1). */
export const TORTURE_UNFIT_FLAG = "tortureUnfitUntil";
/** «на 3+ Провала» пытающего. */
export const TORTURE_BOTCH_DEG = 3;

/** Сколько секунд жертва ещё непригодна (0 — можно пытать). */
export function tortureUnfitSeconds(target, now = Number(globalThis.game?.time?.worldTime) || 0) {
  const until = Number(target?.getFlag?.("warhammer-dbc", TORTURE_UNFIT_FLAG)) || 0;
  return Math.max(0, until - now);
}

/** Когда жертву пытали в последний раз (worldTime) — Индоктринация не раньше суток. */
export const TORTURE_LAST_FLAG = "tortureLastAt";
/** Метка «идёт Индоктринация» на жертве: { at — следующий тест не раньше, by — uuid пленителя }. */
export const INDOCTRINATION_FLAG = "indoctrination";
/** Замок урона в W от Индоктринации (rules/fatigue-locks.mjs снимает его с порций). */
export const INDOCTRINATION_LOCK = "indoctrination";

/**
 * Почему Индоктринацию сейчас нельзя: строка или "" (core-12-m п.1). Книга:
 * «Тесты на индоктринацию проводятся каждые W.b жертвы дней… Если жертва
 * подверглась пыткам, ее нельзя подвергать индоктринации, пока не пройдут
 * сутки, или пока она не восстановит весь урон в W (что позже)».
 */
export function indoctrinationBlock(target, now = Number(globalThis.game?.time?.worldTime) || 0) {
  const next = Number(target?.getFlag?.("warhammer-dbc", INDOCTRINATION_FLAG)?.at) || 0;
  if (next > now) return `следующий тест Индоктринации — через ${Math.ceil((next - now) / 86400)} дн.`;
  const tortured = Number(target?.getFlag?.("warhammer-dbc", TORTURE_LAST_FLAG)) || 0;
  if (tortured) {
    const wDamage = (Number(target?.system?.charLoss?.wp) || 0)
      + (target?.system?.charLossPortions ?? []).filter(p => p?.key === "wp" && !p.lock).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (now < tortured + 86400 || wDamage > 0) return "жертву пытали: Индоктринация — через сутки после пытки и когда восстановлен весь урон в W.";
  }
  return "";
}

/**
 * Индоктринация (core-12-m п.1): встречный Допрос (W) против W; за каждый
 * Успех — 1d5 урона в W, который «не восстанавливается, пока индоктринация не
 * будет прекращена, или жертву не освободят» (кнопки урона с замком,
 * stopIndoctrination его снимает). «Когда W цели опустится до нуля, та…
 * сламливается и покоряется воле пленителя» — пишет карточка, решает стол.
 */
export async function resolveIndoctrination(captor, target, { captorMod = 0, targetMod = 0 } = {}) {
  const block = indoctrinationBlock(target);
  if (block) { ui.notifications?.warn(`${target.name}: ${block}`); return null; }
  const captorMods = _sideModsAndReroll(resolveTest({ actor: captor, kind: "skill", skill: "interrogate", char: "wp", morale: true, targetActor: target }));
  const targetMods = _sideModsAndReroll(resolveTest({ actor: target, kind: "skill", char: "wp", morale: true, interrogation: true, targetActor: captor }));
  const mineThr = interrogateWpTotal(captor) + captorMods.total + (Number(captorMod) || 0);
  const theirThr = (target.system.characteristics?.wp?.total ?? 0) + targetMods.total + (Number(targetMod) || 0);
  const { rv: mRv } = await rollD100WithReroll(captorMods.reroll);
  const { rv: tRv } = await rollD100WithReroll(targetMods.reroll);
  const mine = { ...testOutcome(mRv, mineThr), threshold: mineThr };
  const autoPass = moraleAutoPass(target);
  const theirs = { ...testOutcome(tRv, theirThr, { autoSuccess: !!autoPass }), threshold: theirThr };
  const { winner, margin } = resolveOpposed(mine, theirs);
  const wb = Math.max(1, Number(target.system.characteristics?.wp?.bonus) || 1);
  // Пленник почти всегда — NPC ГМа: метку пишет владелец или ГМ по сокету.
  await writeToTarget(target, { kind: "torture", mark: "indoctrination" }, captor);
  const lines = [
    `${rollIcon("target","#c98bff")}${esc(captor.name)}: Допрос(W) <b>${mRv}</b> vs ${mineThr} ${mine.success ? "(успех)" : "(провал)"}`,
    `${rollIcon("target","#8a8a8a")}${esc(target.name)}: Воля <b>${tRv}</b> vs ${theirThr} ${theirs.success ? "(успех)" : "(провал)"}`,
    `Следующий тест — через ${wb} дн. (W.b жертвы).`
  ];
  let buttons = "";
  if (winner === "mine") {
    const n = Math.max(1, Number(margin) || 0);
    lines.push(`<b>Воля надламывается</b> — Успехов: ${n}, по 1d5 урона в W за каждый; урон не восстанавливается, пока Индоктринация идёт. W 0 — жертва покоряется воле пленителя.`);
    buttons = `<div class="wh-crit-pills">${Array.from({ length: n }, () => charDamageButtonHtml(
      { formula: "1d5", keys: ["wp"], lock: INDOCTRINATION_LOCK }, { actorUuid: target.uuid, source: "Индоктринация" })).join("")}</div>`;
  } else {
    lines.push(`<b>Жертва держится</b> — в этот раз без урона.`);
  }
  await postTestCard(captor, { title: "Индоктринация", lines: [lines.join("<br/>"), buttons] }, { sound: false });
  return { winner, margin };
}

/** Прекратить Индоктринацию / освободить жертву: урон в W снова восстанавливается. */
export async function stopIndoctrination(target, captor = null) {
  if (!target) return false;
  return writeToTarget(target, { kind: "torture", mark: "stop" }, captor ?? target);
}

/**
 * Запись меток Пытки в жертву (владелец/ГМ; по сокету — ГМ, gm-relay.mjs).
 * Время, W.b и пленитель считаются здесь, у пишущего, — клиент их не задаёт.
 * Возвращает строку итога (для «unfit» — Раны до/после) или null.
 */
export async function performTortureWrite(target, op, initiator = null) {
  const now = Number(game.time?.worldTime) || 0;
  if (op.mark === "indoctrination") {
    const wb = Math.max(1, Number(target.system?.characteristics?.wp?.bonus) || 1);
    return target.setFlag("warhammer-dbc", INDOCTRINATION_FLAG, { at: now + wb * 86400, by: initiator?.uuid ?? "" });
  }
  if (op.mark === "last") return target.setFlag("warhammer-dbc", TORTURE_LAST_FLAG, now);
  if (op.mark === "unfit") {
    const loss = await applyWoundLoss(target, Number(op.amount) || 0);
    await target.setFlag("warhammer-dbc", TORTURE_UNFIT_FLAG, now + 24 * 3600);
    return loss;
  }
  if (op.mark === "stop") {
    const { patch } = releaseFatigueLockFields(target, INDOCTRINATION_LOCK, now);
    return target.update({ ...patch, [`flags.warhammer-dbc.${INDOCTRINATION_FLAG}`]: null });
  }
  return null;
}

/** Провал пытки на 3+ Провала: 1d10 непоглощаемого урона и «непригодна сутки». */
async function tortureBotch(target, deg, torturer = null, formula = "1d10") {
  // Пыточные Инструменты (core стр. 261): «уменьшает урон от проваленного теста до 1d5–1».
  const roll = await new Roll(formula).evaluate();
  const amount = Math.max(0, roll.total);
  if (target.isOwner === false && !game.user?.isGM) {
    // Чужая жертва — урон и «непригодна сутки» пишет ГМ по сокету.
    const sent = await writeToTarget(target, { kind: "torture", mark: "unfit", amount: amount }, torturer ?? target);
    return `${rollIcon("skull","#ff6b6b")}<b>${deg} Провала</b>: жертве ${amount} непоглощаемого урона и непригодна для пыток сутки${sent ? " (записывает ГМ)" : " — ГМа нет в игре, применить некому"}.`;
  }
  const loss = await performTortureWrite(target, { kind: "torture", mark: "unfit", amount: amount });
  return `${rollIcon("skull","#ff6b6b")}<b>${deg} Провала</b>: жертве <b>${amount}</b> непоглощаемого урона (Раны ${loss.currentWounds} → ${loss.newWounds}${loss.gotCritical ? `, крит. ${loss.newCritical}` : ""}); непригодна для пыток сутки.`;
}

/** Иммунитет к пыткам: Не Чувствует Боли (мутация) и Метка Слаанеш (defence.tortureImmune); Камера Депривации снимает второе. */
export function isTortureImmune(target, { chamber = false } = {}) {
  return tortureBlocked({ feelsNoPain: hasRuleFlag(target, "mutation.feelsNoPain"), tortureImmune: hasRuleFlag(target, "defence.tortureImmune") }, { chamber });
}

/** Актёры боя (или сцены вне боя) — кандидаты в ассистенты-Мучители. */
function sceneActors() {
  const actors = game.combat?.combatants
    ? [...game.combat.combatants].map(c => c.actor)
    : (canvas?.scene?.tokens?.contents ?? []).map(t => t.actor);
  const seen = new Set();
  return actors.filter(a => a && !seen.has(a.id) && seen.add(a.id));
}

/** Кто может дать Мучителя этой пытке: сам пытающий (если Талант есть) и ассистенты на сцене. */
export function torturerHolders(torturer, target) {
  const out = [];
  if (hasTalentCapability(torturer, TORTURER_CAP)) out.push(torturer);
  for (const a of sceneActors()) {
    if (a.id === torturer.id || a.id === target?.id) continue;
    if (hasTalentCapability(a, TORTURER_CAP)) out.push(a);
  }
  return out;
}

/**
 * Провести пытку без диалога (диалог только собирает параметры).
 * @param {Actor} torturer
 * @param {Actor} target
 * @param {{skillful?:boolean, torturerMod?:number, targetMod?:number, holder?:Actor|null}} opts
 * @returns {Promise<{winner:string, margin:number, torturerSuccesses:number}>}
 */
export async function resolveTorture(torturer, target, { skillful = false, torturerMod = 0, targetMod = 0, holder = null, chamber = false } = {}) {
  const title = skillful ? "Искусная Пытка" : "Пытка";
  const tChar = skillful ? "int" : "wp";
  const torturerMods = _sideModsAndReroll(resolveTest({ actor: torturer, kind: "skill", skill: "interrogate", char: tChar, morale: true, targetActor: target }));
  // interrogation — тест СОПРОТИВЛЕНИЯ допросу жертвы (Ортопрокси, Sahara 3-defiance).
  const targetMods   = _sideModsAndReroll(resolveTest({ actor: target, kind: "skill", char: "wp", morale: true, interrogation: true, targetActor: torturer }));
  const lines = [];

  // Мучитель: тест Medicae−10 владельца Таланта до встречного теста; Успехи
  // дают жертве −3 на её встречный тест.
  let torturerSuccesses = 0, victimPenalty = 0;
  if (holder && hasTalentCapability(holder, TORTURER_CAP)) {
    const thr = torturerThreshold(holder);
    const { rv: hRv } = await rollD100WithReroll(null);
    torturerSuccesses = testSuccesses(hRv, thr);
    victimPenalty = torturerVictimPenalty(torturerSuccesses);
    lines.push(`${rollIcon("heart","#c98bff")}Мучитель (${esc(holder.name)}): Medicae−10 → Предел <b>${thr}</b>, бросок <b>${hRv}</b> — ${
      torturerSuccesses ? `<span class="roll-success">${torturerSuccesses} Успех(ов): жертве ${victimPenalty} на встречный тест</span>` : `<span class="roll-failure">Провал</span>`}`);
  }

  const torturerBase = skillful ? interrogateIntTotal(torturer) - 20 : interrogateWpTotal(torturer);
  // Пыточные Инструменты (core стр. 261): +20 к тесту пыток (Poor +10), урон провала 1d5−1, Good/Best +1d5 Успехов.
  const toolsItem = tortureToolsOf(torturer, isItemActive);
  const tools = tortureToolsEffect(toolsItem);
  if (toolsItem) lines.push(`${rollIcon("wrench","#c98bff")}${esc(toolsItem.name)}: +${tools.bonus} к тесту пытки${tools.botch !== "1d10" ? ", урон провала 1d5−1" : ""}.`);
  // Камера Депривации (core стр. 261): в 10 раз дольше, неудача урона не наносит.
  if (chamber) lines.push(`${rollIcon("wrench","#8fd0ff")}Камера Депривации: жертва Беспомощна и без чувств; пытка в 10 раз дольше (${10 * Math.max(1, Number(target.system?.characteristics?.wp?.bonus) || 1)} ч.), неудача урона не наносит.`);
  const torturerThresholdVal = torturerBase + torturerMods.total + (Number(torturerMod) || 0) + tools.bonus;
  const targetThreshold = (target.system.characteristics?.wp?.total ?? 0) + targetMods.total + (Number(targetMod) || 0) + victimPenalty;

  const { rv: torturerRv, rerollNote: torturerRerollNote } = await rollD100WithReroll(torturerMods.reroll);
  const { rv: targetRv, rerollNote: targetRerollNote } = await rollD100WithReroll(targetMods.reroll);
  const mine   = { ...testOutcome(torturerRv, torturerThresholdVal), threshold: torturerThresholdVal };
  // Тесты Запугивания и Пыток — тесты Морали (книга, «Командование»): Ярость
  // жертвы (Frenzy) «автоматически проходит тесты Морали» — тем же приёмом, что
  // у combat/intimidate.mjs: встречный тест жертвы засчитан успешным, но
  // пытающий всё ещё может победить большей степенью.
  const autoPass = moraleAutoPass(target)
    ?? (targetMods.auto ? { by: "rule", label: `${targetMods.auto.label}`, short: targetMods.auto.label } : null);
  const theirs = { ...testOutcome(targetRv, targetThreshold, { autoSuccess: !!autoPass }), threshold: targetThreshold };
  const { winner, margin } = resolveOpposed(mine, theirs);
  const veilBtn = veilProxyButtonHtml(target, torturer, mine.success ? mine.deg : 0);
  if (!skillful) await writeToTarget(target, { kind: "torture", mark: "last" }, torturer);
  // Предусмотрительность (+10 к тесту I) тратит только Искусная Пытка — тест
  // Int; обычная Пытка — тест W (core-12-m п.1).
  if (skillful) await clearForesight(torturer);

  const tMods = [...torturerMods.parts, torturerMod ? `мод. ${torturerMod >= 0 ? "+" : ""}${torturerMod}` : ""].filter(Boolean);
  const vMods = [...targetMods.parts, targetMod ? `мод. ${targetMod >= 0 ? "+" : ""}${targetMod}` : "", victimPenalty ? `Мучитель ${victimPenalty}` : "", autoPass && targetRv > targetThreshold ? autoPass.label : ""].filter(Boolean);
  lines.push(
    `${rollIcon("target","#c98bff")}${esc(torturer.name)}: <b>${torturerRv}</b> vs ${torturerThresholdVal}${tMods.length ? ` (${esc(tMods.join(", "))})` : ""} ${mine.success ? "(успех)" : "(провал)"}`,
    torturerRerollNote,
    `${rollIcon("target","#8a8a8a")}${esc(target.name)}: <b>${targetRv}</b> vs ${targetThreshold}${vMods.length ? ` (${esc(vMods.join(", "))})` : ""} ${theirs.success ? "(успех)" : "(провал)"}`,
    targetRerollNote
  );

  if (winner !== "mine") {
    lines.push(`<b>Жертва выстояла</b> — пытка не принесла пользы.`);
    // Мучитель: «при неудачном тесте пыток не наносит урон жертве и не делает
    // её непригодной для дальнейших пыток». Урон общий диалог не считает —
    // подсказка стола, что на этот раз его нет.
    const torturerGuard = holder && hasTalentCapability(holder, TORTURER_CAP);
    if (chamber) {
      lines.push(`${rollIcon("wrench","#8fd0ff")}Камера Депривации: неудача только потратила время — жертва без урона.`);
    } else if (torturerGuard) {
      lines.push(`${rollIcon("heart","#c98bff")}Мучитель: неудача пытки — жертва не получает урона и остаётся пригодной для дальнейших пыток.`);
    } else if (!skillful && !mine.success && mine.deg >= TORTURE_BOTCH_DEG) {
      // Книга: «на 3+ Провала они наносят цели 1d10 непоглощаемого R урона и
      // делают ее непригодной для пыток на сутки».
      lines.push(await tortureBotch(target, mine.deg, torturer, tools.botch));
    }
    // Встречный тест: Порогов два, они расписаны построчно с подписями
    // модификаторов — общей строки Порога/броска у такой карточки быть не может.
    await postTestCard(torturer, { title, lines: [lines.filter(Boolean).join("<br/>"), veilBtn] }, { sound: false });
    return { winner, margin, torturerSuccesses };
  }

  if (!skillful) {
    let n = Math.max(1, Number(margin) || 0);
    if (tools.extraSuccesses) {
      const extra = await new Roll(tools.extraSuccesses).evaluate();
      n += extra.total;
      lines.push(`${rollIcon("wrench","#c98bff")}${esc(toolsItem.name)}: +${extra.total} Успех(ов) (${tools.extraSuccesses}); жертва −50 к Deceive, если выдумывает ответ, которого не знает.`);
    }
    lines.push(`<b>Жертва сломлена</b> — Успехов: ${n}. За каждый — правдивый ответ (ложь проверяет встречный Deceive против Scrutiny) или 1d5 урона в W; урон в W не восстанавливается сутки.`);
    lines.push(`<div class="wh-crit-pills">${Array.from({ length: n }, () => charDamageButtonHtml(
      { formula: "1d5", keys: ["wp"], untilHours: 24 }, { actorUuid: target.uuid, source: "Пытка" })).join("")}</div>`);
    // Пожиратель Боли: «успешно проведя Пытку» — теперь триггер и у общей пытки.
    const eater = margin > 0 && hasRuleFlag(torturer, EATER_OF_PAIN_CAPABILITY)
      ? eaterOfPainChoiceButtonsHtml(torturer.uuid, margin) : "";
    if (eater) lines.push(`${rollIcon("heart","#ff6bd6")}Пожиратель Боли (${margin} Успехов):`);
    await postTestCard(torturer, { title: `${title} — успех`, lines: [lines.filter(Boolean).join("<br/>"), eater, veilBtn] }, { sound: false });
    return { winner, margin, torturerSuccesses };
  }

  const tiers = extraTiers(margin);
  const healRolls = [];
  for (let i = 0; i < 1 + tiers; i++) {
    const r = await new Roll("1d5").evaluate();
    healRolls.push(r.total);
  }
  lines.push(`Победа с margin <b>${margin}</b> — доп. тиров: <b>${tiers}</b>, броски лечения: ${healRolls.join(", ")}`);

  const recipients = drukhariNearby();
  const benefited = [], capped = [];
  for (const actor of recipients) {
    if (!tortureBenefitAvailable(actor)) { capped.push(actor.name); continue; }
    const { totalHeal, pain } = await grantTortureBenefit(actor, healRolls);
    await markTortureBenefitUsed(actor);
    benefited.push(`${esc(actor.name)} (+${pain} Боли, +${totalHeal} лечения)`);
  }
  if (benefited.length) lines.push(`<b>Получили пользу:</b> ${benefited.join(", ")}`);
  if (capped.length) lines.push(`<span style="color:#a33;">Дневной лимит исчерпан:</span> ${capped.map(esc).join(", ")}`);
  if (!recipients.length) lines.push(`<i>Рядом нет друкхари, способных насытиться.</i>`);

  // Eater of Pain/Пожиратель Боли (Слаанеш, wdbc-1rno): «успешно проведя
  // Пытку... преимущества за каждый Успех». margin — та же мера «Успехов», что
  // extraTiers() даёт тирам друкхари; одна кнопка на margin кубов разом.
  const eaterOfPainButtons = margin > 0 && hasRuleFlag(torturer, EATER_OF_PAIN_CAPABILITY)
    ? eaterOfPainChoiceButtonsHtml(torturer.uuid, margin) : "";
  if (eaterOfPainButtons) lines.push(`${rollIcon("heart","#ff6bd6")}Пожиратель Боли (${margin} Успехов):`);

  await postTestCard(torturer, {
    title: `${title} — успех`,
    lines: [lines.filter(Boolean).join("<br/>"), eaterOfPainButtons, veilBtn]
  }, { sound: false });
  return { winner, margin, torturerSuccesses };
}

/**
 * Диалог пытки: цель — таргет (T), параметры — модификаторы сторон и
 * ассистент-Мучитель. skillful: Искусная Пытка (требует Беспомощную жертву).
 */
export async function showTortureDialog(torturer, { skillful = false } = {}) {
  const target = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  if (!target) return ui.notifications.warn("Наведите таргет (T) на жертву.");
  if (skillful && !target.system?.conditions?.helpless) {
    return ui.notifications.warn(`«${target.name}» не отмечен(а) как Беспомощный — пытка требует беспомощную жертву.`);
  }
  // Feels No Pain / Не Чувствует Боли (wdbc-1rno) и Метка Слаанеш (wdbc-f7fn):
  // «иммунен к пыткам» — общее имя defence.tortureImmune заведено ради второго.
  // Камера Депривации пытающего (core стр. 261): жертва Размером до 1, снимает иммунитет Метки Слаанеш.
  const chamberItem = skillful ? null : deprivationChamberOf(torturer, isItemActive);
  const chamberFits = !!chamberItem && fitsDeprivationChamber(sizeOf(target));
  if (isTortureImmune(target, { chamber: chamberFits })) {
    return ui.notifications.warn(`«${target.name}» не чувствует боли — пытка на неё не действует.`);
  }
  const chamberNeeded = chamberFits && isTortureImmune(target);
  const unfit = skillful ? 0 : tortureUnfitSeconds(target);
  if (unfit > 0) {
    return ui.notifications.warn(`«${target.name}» непригодна для пыток ещё ${Math.ceil(unfit / 3600)} ч. (провал прошлой пытки на 3+ Провала).`);
  }

  const holders = torturerHolders(torturer, target);
  const title = skillful ? "Искусная Пытка" : "Пытка";
  const torturerPreview = skillful ? interrogateIntTotal(torturer) - 20 : interrogateWpTotal(torturer);
  const targetPreview = target.system.characteristics?.wp?.total ?? 0;
  const holderOptions = holders.length
    ? `<option value="">— без Мучителя —</option>` + holders.map((h, i) => `<option value="${esc(h.id)}" ${i === 0 ? "selected" : ""}>${esc(h.name)}${h.id === torturer.id ? " (сам)" : " (ассистент)"}</option>`).join("")
    : "";
  const content = `
    <div class="wh-wizard-form" style="padding:6px;">
      <div class="atk-dlg-header"><span class="atk-weapon-name">${rollIcon("skull","#c98bff")}${title}</span></div>
      <div class="roll-threshold">Пытающий: ${esc(torturer.name)} — ${skillful ? "Допрос(Int)−20" : "Допрос(W)"}: <b>${torturerPreview}</b> (без Черт и модификаторов)</div>
      <div class="roll-threshold">Жертва: ${esc(target.name)} — Воля: <b>${targetPreview}</b></div>
      <div class="atk-dlg-row"><label>Мод. пытающего:</label><input type="number" id="torture-mod-self" value="0" style="width:60px;"/></div>
      <div class="atk-dlg-row"><label>Мод. жертвы:</label><input type="number" id="torture-mod-target" value="0" style="width:60px;"/></div>
      ${chamberFits ? `<div class="atk-dlg-row"><label title="Камера Депривации: жертва Беспомощна, пытка в 10 раз дольше, неудача не наносит урона; снимает иммунитет Метки Слаанеш"><input type="checkbox" id="torture-chamber" checked ${chamberNeeded ? "disabled" : ""}/> В Камере Депривации</label></div>` : ""}
      ${holders.length ? `<div class="atk-dlg-row"><label title="Талант «Мучитель»: тест Medicae−10, −3 жертве за каждый Успех; при неудаче пытки — без урона жертве">Мучитель:</label><select id="torture-holder">${holderOptions}</select></div>` : ""}
      <div style="font-size:0.85em;color:#8a8a8a;margin-top:6px;">${skillful
        ? "5 минут пытки. При успехе — Боль и лечение Характеристик всем друкхари рядом (в бою — комбатанты, иначе — на сцене), с учётом их личного дневного лимита (W.b раз в сутки)."
        : "Встречный тест Допрос(W) против Воли жертвы. Пытка длится W.b жертвы часов. Провал на 3+ Провала — 1d10 непоглощаемого урона и жертва непригодна сутки; за каждый Успех — ответ или 1d5 урона в W."}</div>
    </div>`;

  return foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ["wh-attack-dialog", "warhammer-dbc"],
    position: { width: 420 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "go", label: "Пытать", icon: "fas fa-skull", default: true,
        callback: async (event, button) => {
          const form = button.form;
          const num = sel => parseInt(form.querySelector(sel)?.value) || 0;
          const holderId = form.querySelector("#torture-holder")?.value || "";
          await resolveTorture(torturer, target, {
            skillful, torturerMod: num("#torture-mod-self"), targetMod: num("#torture-mod-target"),
            holder: holders.find(h => h.id === holderId) ?? null,
            chamber: chamberFits && (chamberNeeded || !!form.querySelector("#torture-chamber")?.checked)
          });
        }
      },
      // Индоктринация (core-12-m п.1, макет maket-core11 п.3 — одобрен Сергеем 28.11).
      ...(skillful ? [] : [{
        action: "indoctrinate", label: "Индоктринация",
        callback: async (event, button) => {
          const form = button.form;
          const num = sel => parseInt(form.querySelector(sel)?.value) || 0;
          await resolveIndoctrination(torturer, target, { captorMod: num("#torture-mod-self"), targetMod: num("#torture-mod-target") });
        }
      }]),
      ...(!skillful && target.getFlag?.("warhammer-dbc", INDOCTRINATION_FLAG) ? [{
        action: "stopIndoctrination", label: "Прекратить индоктринацию",
        callback: async () => {
          await stopIndoctrination(target, torturer);
          ui.notifications?.info(`${target.name}: индоктринация прекращена — урон в W снова восстанавливается.`);
        }
      }] : [])
    ]
  }).then(res => res === false ? null : res);
}
