// module/combat/opposed-contest.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ВСТРЕЧНЫЙ ТЕСТ ПРИЁМА: вторая сторона бросает сама (wdbc-x1nz.2.73).
//
//  Все Состязания (Финт, Давление, Повалить, Напролом, Обезоружить, Захват и
//  действия Борьбы) книга пишет встречным тестом: «Athletics(S)+0 vs
//  Athletics(S)+0», «WS vs WS». До этой правки techniques.mjs::
//  _showContestDialog бросал ОДИН кубик — за инициатора — и считал приём
//  удавшимся при его собственном Успехе: цель не сопротивлялась вовсе.
//
//  Теперь (решение владельца 23.09.2026, вариант «Б»): инициатор бросает, в
//  его карточке появляется кнопка «Сопротивляться» — по одной на каждого
//  противника. Её жмёт владелец противника (или ГМ): бросок его Навыка/
//  Характеристики, сравнение rules/test-kind.mjs::resolveOpposed (та же
//  арифметика, что у прочих встречных тестов системы).
//
//  ── Где применяется эффект ──────────────────────────────────────────────
//  Эффект приёма (onSuccess: Финт ставит метку, Заломить спрашивает «урон
//  и/или Усталость») — ВЫБОР инициатора и замыкание, которое сериализовать
//  нельзя. Поэтому он живёт в памяти клиента инициатора (PENDING ниже) и
//  исполняется там же: сопротивлявшийся клиент шлёт по сокету «contestResolved»
//  пользователю, бросавшему приём. Права и диалоги — ровно те же, что были до
//  правки, когда onSuccess звался сразу после броска. Перезагрузил страницу
//  между броском и ответом — ожидание пропало, карточка честно об этом скажет.
// ════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { hasDodgeTalent } from "../rules/dodge-talents.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { pickReroll } from "../rules/reroll-pick.mjs";
import { logisLogarithmSpend } from "../rules/logis-phase2.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { ravenResistOptions } from "../rules/raven-talents.mjs";
import { autocephalyResistOptions } from "../rules/maglev.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { warSeerUndeceivable } from "../rules/vitkis-talents.mjs";

const SOCKET = "system.warhammer-dbc";

/** contestId → { techDef, actorUuid, result, done:Set<opponentUuid> } — только у клиента инициатора. */
const PENDING = new Map();

/** Для тестов: сбросить ожидания. */
export function _resetPendingContests() { PENDING.clear(); }

/** Запись ожидающего приёма (только у клиента инициатора) — для переброса Ускользнуть (combat/techniques.mjs). */
export function contestEntry(id) { return PENDING.get(id) ?? null; }

/** Снять приём с ожидания: после переброса его заменяет новый (кнопки старой карточки больше ничего не решают). */
export function dropContest(id) { PENDING.delete(id); }

// ── Порог стороны ───────────────────────────────────────────────────────────

/**
 * Чем бросает сторона: {skill} — Навык (Ранг и мод Навыка внутри
 * system.skills.*.total: нетренированный −20, +10/+20/+30), {char} —
 * голая Характеристика (WS vs WS у Финта).
 */
export function sideValue(actor, { skill = "", char = "" } = {}) {
  if (skill) {
    const sk = actor?.system?.skills?.[skill];
    // «Навык(другая Характеристика)» — Deceive(WS) Ложного Клинка, Athletics(WS)
    // Рычага (rules/raven-talents.mjs): Характеристика стороны + Ранг Навыка.
    if (char && SKILLS_DEF[skill]?.char && char !== SKILLS_DEF[skill].char) {
      return (Number(actor?.system?.characteristics?.[char]?.total) || 0)
        + (SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20) + (Number(sk?.mod) || 0);
    }
    if (sk?.total != null) return Number(sk.total) || 0;
    const c = SKILLS_DEF[skill]?.char;
    // Навыка на листе нет вовсе (NPC-заглушка) — нетренированный: −20.
    return (Number(actor?.system?.characteristics?.[c]?.total) || 0) - 20;
  }
  return Number(actor?.system?.characteristics?.[char]?.total) || 0;
}

/** «Athletics(S)» / «WS» — подпись стороны, как пишет книга. */
export function sideLabel({ skill = "", char = "" } = {}) {
  if (skill) {
    const def = SKILLS_DEF[skill];
    const ck = char || def?.char;
    const c = CHARACTERISTICS[ck]?.abbr ?? ck ?? "";
    return `${def?.en ?? skill}(${c})`;
  }
  return CHARACTERISTICS[char]?.abbr ?? char;
}

/** Контекст для rules/roll-mods.mjs::collectTestMods. */
export function sideContext(side) {
  const char = side.skill ? (side.char || SKILLS_DEF[side.skill]?.char) : side.char;
  return side.skill ? { kind: "skill", char, skill: side.skill } : { kind: "skill", char };
}

/**
 * Чем сопротивляется противник. techDef.resist — список вариантов; без
 * него — тем же, чем бросал инициатор (WS vs WS, Athletics vs Athletics).
 */
export function resistOptions(techDef, initiatorSide) {
  const list = Array.isArray(techDef?.resist) && techDef.resist.length ? techDef.resist : [initiatorSide];
  return list.map(s => ({ skill: s.skill || "", char: s.char || "", mod: Number(s.mod) || 0 }));
}

/** Противники приёма: techDef.opponents(actor) или все цели под прицелом. */
export function contestOpponents(actor, techDef) {
  if (typeof techDef?.opponents === "function") return (techDef.opponents(actor) || []).filter(Boolean);
  return [...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a && a !== actor);
}

// ── Инициатор: регистрация и кнопки ─────────────────────────────────────────

/**
 * Запомнить бросок инициатора и собрать кнопки «Сопротивляться».
 * @param {Actor} actor
 * @param {object} techDef
 * @param {{success:boolean, deg:number, threshold:number, rv:number, side:object}} result
 * @param {Actor[]} opponents
 * @returns {string} HTML секции для карточки инициатора
 */
export function registerContest(actor, techDef, result, opponents) {
  const id = foundry.utils.randomID();
  PENDING.set(id, { techDef, actorUuid: actor.uuid, result, opponentUuids: opponents.map(o => o.uuid), done: new Set() });
  const opts = resistOptions(techDef, result.side);
  const how = opts.map(sideLabel).join(" или ");
  // Контрфинт (глава 3): против Финта защитник может сопротивляться
  // Awareness(P) вместо WS — вариант добавляется только ему.
  const optsFor0 = o => (techDef.label === "Финт" && hasDodgeTalent(o, "counterfeint"))
    ? [...opts, { skill: "awareness", char: "", mod: 0 }] : opts;
  // Ложный Клинок / Рычаг защищающегося Ворона — Deceive(WS), Athletics(WS)…
  // Маглев Автокефалия (стр. 374): I вместо S против Борьбы, сдвига и сбивания с ног.
  const optsFor = o => { const base = optsFor0(o); const more = [...base, ...ravenResistOptions(o, base)];
    return [...more, ...autocephalyResistOptions(o, more, hasRuleFlag)]; };
  const buttons = opponents.map(o => `
    <button type="button" class="wh-contest-resist-btn"
      data-contest-id="${id}" data-user-id="${game.user.id}"
      data-actor-uuid="${actor.uuid}" data-opponent-uuid="${o.uuid}"
      data-label="${esc(techDef.label)}"
      data-success="${result.success ? 1 : 0}" data-deg="${result.deg}" data-threshold="${result.threshold}"
      data-resist='${esc(JSON.stringify(optsFor(o)))}'
      data-resist-mods='${esc(JSON.stringify(result.resistMods?.[o.uuid] ?? []))}'
      data-rolls="${result.resistRolls?.[o.uuid] ?? 1}" data-resist-hindrance="${esc(result.resistHindrance?.[o.uuid] ?? "")}">
      ${rollIcon("shield")}${esc(o.name)}: Сопротивляться (${esc(optsFor(o).map(sideLabel).join(" или "))})
    </button>${(techDef.label === "Напролом" && hasDodgeTalent(o, "pirouette")) ? `
    <button type="button" class="wh-contest-pirouette-btn"
      data-contest-id="${id}" data-user-id="${game.user.id}"
      data-actor-uuid="${actor.uuid}" data-opponent-uuid="${o.uuid}" data-label="${esc(techDef.label)}">
      ${rollIcon("run")}${esc(o.name)}: Пируэт (Acrobatics+0, без Реакции)
    </button>` : ""}`).join("");
  // Ускользнуть (Талант Избегания): после провала своего броска инициатор может перебросить его раз в Раунд —
  // кнопка живёт у его клиента (ожидание PENDING — в его памяти), combat/techniques.mjs::slipAwayContestReroll.
  const slipBtn = result.slipReroll ? `
    <button type="button" class="wh-slip-contest-btn" data-contest-id="${id}"
      title="Ускользнуть: раз в Раунд перебросить проваленный тест A в Борьбе после броска. Кнопки «Сопротивляться» этой карточки перестанут работать — их заменит новая карточка.">
      ${rollIcon("run")}Ускользнуть: перебросить (раз в Раунд)
    </button>` : "";
  return `<div class="roll-defense-section">
    <div class="roll-threshold" style="font-size:0.85em;">Встречный тест: ${opponents.length > 1 ? "каждый противник бросает" : "противник бросает"} ${esc(how)}. Приём удаётся, только если бросок выше выигран.</div>
    ${buttons}${slipBtn}
  </div>`;
}

// ── Противник: бросок сопротивления ─────────────────────────────────────────

async function _pickResist(opponent, opts) {
  if (opts.length < 2) return opts[0];
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: `Сопротивление — ${opponent.name}` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p style="margin:4px 6px;">Чем сопротивляться?</p>`,
    rejectClose: false,
    buttons: opts.map((o, i) => ({
      action: String(i), label: `${sideLabel(o)} (${sideValue(opponent, o) + o.mod})`, default: i === 0,
      callback: () => i
    }))
  });
  return choice == null ? null : opts[choice];
}

/**
 * Клик «Сопротивляться»: бросок противника, исход, доставка эффекта
 * инициатору. Жмёт владелец противника или ГМ.
 */
export async function resolveResistClick(ds) {
  const opponent = ds.opponentUuid ? await fromUuid(ds.opponentUuid).catch(() => null) : null;
  const actor = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
  if (!opponent || !actor) return ui.notifications.warn("⚠️ Участник встречного теста не найден.");
  if (!game.user.isGM && !opponent.isOwner) return ui.notifications.warn(`⚠️ Сопротивляться за ${opponent.name} может только его владелец или МИ.`);

  // Провидец Войны «Не обмануть» (Виткис, rules/vitkis-talents.mjs): Финт против него проигран без броска.
  if (ds.label === "Финт" && warSeerUndeceivable(opponent, actor, game.combat?.started ? game.combat.id : "")) {
    await postTestCard(opponent, {
      icon: rollIcon("shield"), title: `Сопротивление: ${esc(ds.label)} — ${esc(opponent.name)}`, actorUuid: opponent.uuid,
      outcome: outcomeHtml(true, `Провидец Войны: ${esc(opponent.name)} не обмануть — «${esc(ds.label)}» ${esc(actor.name)} не удаётся.`)
    });
    await _deliver(ds, { initiatorWins: false, margin: 0 });
    return { initiatorWins: false, margin: 0 };
  }
  let opts = [];
  try { opts = JSON.parse(ds.resist || "[]"); } catch { opts = []; }
  let extra = [];
  try { extra = JSON.parse(ds.resistMods || "[]"); } catch { extra = []; }
  const side = await _pickResist(opponent, opts.length ? opts : [{ char: "ws", mod: 0 }]);
  if (!side) return;

  const base = sideValue(opponent, side);
  // Сопротивление «Обезоружить» — тест удержать оружие (Вирус Облитератора +20, область disarmresist).
  const ruleMods = collectTestMods(opponent, { ...sideContext(side), logisOpponent: actor, ...(ds.label === "Обезоружить" ? { disarmResist: true } : {}) });
  const extraTotal = extra.reduce((n, m) => n + (Number(m.value) || 0), 0);
  const threshold = base + (Number(side.mod) || 0) + ruleMods.total + extraTotal;
  // Помеха сопротивляющемуся (Благословенный Гноем у начавшего приём, combat/grapple.mjs::grappleTechDef): худший
  // из двух. Лишние руки в Захвате (лучший из N) и Помеха гасят друг друга — один бросок.
  const hindrance = ds.resistHindrance || "";
  const handsN = Math.max(1, Number(ds.rolls) || 1);
  const rollsN = hindrance ? (handsN > 1 ? 1 : 2) : handsN;
  const rolled = [];
  for (let i = 0; i < rollsN; i++) rolled.push(await new Roll("1d100").evaluate());
  const picked = pickReroll(rolled.map(r => r.total), hindrance && handsN === 1 ? "keepWorst" : "keepBest");
  const rv = picked.value;
  // Логарифм сопротивляющегося жреца по инициатору: автоуспех, 3 Успеха за ЛД (core стр. 387).
  const logisSpend = logisLogarithmSpend(opponent, actor.uuid);
  const theirs = logisSpend ? { success: true, deg: 3 * logisSpend } : testOutcome(rv, threshold);
  const mine = { success: ds.success === "1", deg: Number(ds.deg) || 0, threshold: Number(ds.threshold) || 0 };
  const { winner, margin } = resolveOpposed(mine, { ...theirs, threshold });
  const initiatorWins = winner === "mine";

  const parts = [
    side.mod ? `${side.mod >= 0 ? "+" : ""}${side.mod}` : "",
    ...ruleMods.parts,
    ...extra.filter(m => m.value).map(m => `${m.label} ${m.value >= 0 ? "+" : ""}${m.value}`),
    ...(logisSpend ? [`Логарифм Определённости: автоуспех, ${3 * logisSpend} Успех.`] : [])
  ];
  await postTestCard(opponent, {
    icon: rollIcon("shield"), title: `Сопротивление: ${esc(ds.label)} — ${esc(opponent.name)}`, actorUuid: opponent.uuid,
    threshold: rollStatLine({ label: sideLabel(side), base, parts, threshold, rv }),
    rerollNote: hindrance
      ? `<div class="roll-defense-note">${esc(hindrance)}${handsN > 1 ? " — гасит лишние руки в Захвате, один бросок" : `: худший из 2, отброшено ${picked.dropped.join(", ")}`}</div>`
      : picked.dropped.length ? `<div class="roll-defense-note">Лишние руки в Захвате: лучший из ${rollsN}, отброшено ${picked.dropped.join(", ")}</div>` : "",
    outcome: initiatorWins
      ? outcomeHtml(false, `${esc(actor.name)} побеждает во встречном тесте (${theirs.success ? "Успех" : "Провал"} ${theirs.deg} ${_degWord(theirs.deg)}) — «${esc(ds.label)}» удаётся.`)
      : outcomeHtml(true, `${esc(opponent.name)} отбивается (${theirs.success ? "Успех" : "Провал"} ${theirs.deg} ${_degWord(theirs.deg)}) — «${esc(ds.label)}» не удаётся.`)
  }, { rolls: rolled, flags: { "warhammer-dbc": { logisTarget: actor.uuid } } });

  // Чтец Клинков (глава 3): «может перебрасывать встречные тесты против
  // Финта, и переброс (но не начальный бросок) делается через Scrutiny(WS)».
  // Предлагается, когда Финт удался; второй результат заменяет первый.
  let finalWins = initiatorWins, finalMargin = margin;
  if (ds.label === "Финт" && initiatorWins && hasDodgeTalent(opponent, "bladeReader")) {
    const redo = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Чтец Клинков" },
      content: `<p>Перебросить встречный тест через <b>Scrutiny(WS)</b>?</p>
        <p style="font-size:0.9em;">Не работает, если Финт проведён экзотическим оружием, на которое у вас нет Таланта (Arms Master это ограничение снимает) — тогда откажитесь.</p>`,
      yes: { label: "Перебросить" }, no: { label: "Оставить" }
    }).catch(() => false);
    if (redo) {
      const ws = Number(opponent.system?.characteristics?.ws?.total) || 0;
      const rank = SKILL_RANKS[opponent.system?.skills?.scrutiny?.rank ?? "untrained"]?.bonus ?? -20;
      const reMods = collectTestMods(opponent, { kind: "skill", char: "ws", skill: "scrutiny" });
      const threshold2 = ws + rank + extraTotal + reMods.total;
      const roll2 = await new Roll("1d100").evaluate();
      const theirs2 = testOutcome(roll2.total, threshold2);
      const res2 = resolveOpposed(mine, { ...theirs2, threshold: threshold2 });
      finalWins = res2.winner === "mine";
      finalMargin = res2.margin;
      await postTestCard(opponent, {
        icon: rollIcon("shield"), title: `Чтец Клинков: переброс — ${esc(opponent.name)}`, actorUuid: opponent.uuid,
        threshold: rollStatLine({ label: "Scrutiny(WS)", base: ws + rank, parts: [...reMods.parts], threshold: threshold2, rv: roll2.total }),
        outcome: finalWins
          ? outcomeHtml(false, `И после переброса ${esc(actor.name)} побеждает (${theirs2.success ? "Успех" : "Провал"} ${theirs2.deg} ${_degWord(theirs2.deg)}) — «Финт» удаётся.`)
          : outcomeHtml(true, `Чтец Клинков: ${esc(opponent.name)} отбивается после переброса (${theirs2.success ? "Успех" : "Провал"} ${theirs2.deg} ${_degWord(theirs2.deg)}) — «Финт» не удаётся.`)
      }, { rolls: [roll2] });
    }
  }

  await _deliver(ds, { initiatorWins: finalWins, margin: finalMargin });
  return { initiatorWins: finalWins, margin: finalMargin };
}

/**
 * Пируэт (Талант Избегания, глава 3): «Когда он является целью Напролома …
 * он может пройти тест Acrobatics+0 и пропустить атакующего, не тратя
 * реакции, также смещаясь в сторону». Успех — Напролом против него не
 * удаётся; провал ничего не решает, остаётся обычное «Сопротивляться».
 */
export async function resolvePirouetteClick(ds) {
  const opponent = ds.opponentUuid ? await fromUuid(ds.opponentUuid).catch(() => null) : null;
  const actor = ds.actorUuid ? await fromUuid(ds.actorUuid).catch(() => null) : null;
  if (!opponent || !actor) return ui.notifications.warn("⚠️ Участник встречного теста не найден.");
  if (!game.user.isGM && !opponent.isOwner) return ui.notifications.warn(`⚠️ Пируэт за ${opponent.name} может только его владелец или МИ.`);
  const { success } = await _rollPirouette(opponent, actor, ds.label, "остаётся обычное сопротивление");
  if (success) await _deliver(ds, { initiatorWins: false, margin: 0 });
  return { success };
}

/** Общий бросок Пируэта: Acrobatics+0 цели, карточка с исходом. Эффект приёма/Тарана применяет вызывающий. */
async function _rollPirouette(opponent, attacker, label, failTail) {
  const side = { skill: "acrobatics" };
  const ruleMods = collectTestMods(opponent, sideContext(side));
  const base = sideValue(opponent, side);
  const threshold = base + ruleMods.total;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, threshold);
  await postTestCard(opponent, {
    icon: rollIcon("run"), title: `Пируэт — ${esc(opponent.name)}`, actorUuid: opponent.uuid,
    threshold: rollStatLine({ label: sideLabel(side), base, parts: ruleMods.parts, threshold, rv: roll.total }),
    outcome: success
      ? outcomeHtml(true, `Успех — ${deg} ${_degWord(deg)}. ${esc(opponent.name)} пропускает ${esc(attacker.name)} и смещается в сторону, не тратя Реакцию — «${esc(label)}» не удаётся.`)
      : outcomeHtml(false, `Провал — ${deg} ${_degWord(deg)}. Пируэт не удался; ${failTail}.`)
  }, { rolls: [roll] });
  return { success };
}

/**
 * Пируэт против Тарана (Талант Избегания): «Когда он является целью Напролома или Тарана, он может пройти тест
 * Acrobatics+0 и пропустить атакующего, не тратя реакции». Кнопка на карточке Тарана (combat/vehicle.mjs::_resolveRam);
 * успех — Таран цель не задел (урон со своей карточки не применять), провал — остаются Уклонение и Вираж.
 * @param {Actor} target   цель Тарана (выбранный токен)
 * @param {Actor} rammer   таранящая машина
 * @returns {Promise<{success:boolean}|null>} null — Таланта нет
 */
export async function resolveRamPirouette(target, rammer) {
  if (!hasDodgeTalent(target, "pirouette")) {
    ui.notifications?.warn(`⚠️ У «${target?.name ?? "?"}» нет Таланта «Пируэт».`);
    return null;
  }
  return _rollPirouette(target, rammer, "Таран", "остаются Уклонение и Вираж");
}

/** Эффект — у клиента инициатора: локально или по сокету. */
async function _deliver(ds, { initiatorWins, margin }) {
  const payload = {
    action: "contestResolved", userId: ds.userId, contestId: ds.contestId,
    opponentUuid: ds.opponentUuid, initiatorWins, margin
  };
  if (ds.userId === game.user.id) return runContestOutcome(payload);
  const initiatorUser = game.users?.get?.(ds.userId);
  if (!initiatorUser?.active) {
    if (initiatorWins) ui.notifications.warn("⚠️ Игрок, бросавший приём, сейчас не в игре — эффект приёма примените по тексту его карточки.");
    return;
  }
  game.socket.emit(SOCKET, payload);
}

/**
 * Исполнить эффект у клиента инициатора (из сокета или локально).
 * @returns {Promise<boolean>} был ли применён эффект
 */
export async function runContestOutcome({ contestId, opponentUuid, initiatorWins, margin }) {
  const entry = PENDING.get(contestId);
  if (!entry) {
    if (initiatorWins) ui.notifications.warn("⚠️ Ожидание приёма потеряно (страница перезагружалась) — эффект примените по тексту карточки.");
    return false;
  }
  if (entry.done.has(opponentUuid)) return false;
  // Метка до первого await — второй клик/сокет не применит эффект дважды. Сбой ДО начала эффекта
  // снимает метку (можно повторить); сбой внутри эффекта — нет: часть уже записана (аудит 25.12).
  entry.done.add(opponentUuid);
  const state = { started: false };
  try {
    return await _applyContestOutcome(entry, { opponentUuid, initiatorWins, margin }, state);
  } catch (e) {
    if (!state.started) entry.done.delete(opponentUuid);
    console.error("Warhammer DBC | эффект встречного теста:", e);
    ui.notifications.error(state.started
      ? `Эффект «${entry.techDef?.label ?? "приёма"}» применился не до конца — доведите по тексту карточки.`
      : `Эффект «${entry.techDef?.label ?? "приёма"}» не применился — можно бросить Сопротивление ещё раз.`);
    throw e;
  }
}

async function _applyContestOutcome(entry, { opponentUuid, initiatorWins, margin }, state) {
  if (!initiatorWins) {
    // Необязательный колбэк на проигрыш (Удушение: Заломить наносит Усталость и
    // при проигрыше, combat/grapple-talents.mjs). Остальные приёмы его не несут.
    if (typeof entry.techDef.onFail === "function") {
      const loser = await fromUuid(entry.actorUuid).catch(() => null);
      const foe = await fromUuid(opponentUuid).catch(() => null);
      state.started = true;
      if (loser) await entry.techDef.onFail(loser, { target: foe, margin });
    }
    return false;
  }
  const actor = await fromUuid(entry.actorUuid).catch(() => null);
  const target = await fromUuid(opponentUuid).catch(() => null);
  if (!actor) return false;
  state.started = true;
  if (typeof entry.techDef.onSuccess === "function") {
    // Победа меньшим провалом (оба провалили) — Успехов у инициатора нет:
    // deg провала не должен давать «сдвиг на deg м» / бонус 5+ (приёмка #516).
    const deg = entry.result.success ? entry.result.deg : 0;
    // side — чем бросал инициатор ({char:"bs"} и т.п.): Огневая Угроза различает BS и WS в Давлении.
    await entry.techDef.onSuccess(actor, { deg, target, margin, side: entry.result.side });
  } else if (entry.techDef.note) {
    await postTestCard(actor, {
      icon: rollIcon("sword"), title: `${esc(entry.techDef.label)}: победа над ${esc(target?.name ?? "?")}`,
      lines: [`<div class="roll-threshold" style="font-size:0.88em;">${entry.techDef.note}</div>`]
    }, { sound: false });
  }
  // Подножка (Ворон): перевес 5+ в атакующем встречном WS — цель Размером до 1 Ничком.
  const { tripAfterContest } = await import("./raven.mjs");
  await tripAfterContest(actor, target, { side: entry.result.side, margin });
  return true;
}
