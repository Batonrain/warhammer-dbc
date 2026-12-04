// module/combat/psy-detect.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кто засёк чужую манифестацию психосилы (справка Аудита «Варп-зрение»,
//  п.2, 3, 5, 6, 10а; правила — rules/psy-detect.mjs).
//
//   • После удачной манифестации (sheets/tabs/psychic.mjs::executePsychotest)
//     перебираются акторы токенов сцены, кроме самого псайкера: Варп-зрение
//     засекает всегда (Runic Scan — «размыто»), активное Пси-чутьё — по
//     сохранённому броску против Порога со штрафом Warp Whisper, носитель
//     Warp Sense без Пси-чутья — получает кнопку «🜏 Пси-чутьё (Варп-Чутьё)».
//   • Каждому засёкшему — шёпот ему и ГМу «что засечено» (сила целиком, если
//     знает её или дисциплина в Фокусе; иначе — дисциплина и Forbidden Lore);
//     ГМу — сводка «Засекли: …». Остальным игрокам чужая сила не раскрывается.
//   • Пси-чутьё с листа при поддерживаемой психосиле Warp-Sight: +PR Успехов,
//     провал — успех с ½PR (boostPsySense).
//   • Пси-капюшон (п.4, стр. 290, 392): в шёпоте засёкшего — кнопка, если он
//     псайкер в пределах W×1 м (или держит Runic Interrupt — I м, Tech-Use(I)+0,
//     сверх Реакции 1 ⚙); тест — W+тPR×5, Успехи вычесть из манифестации.
//   • Око Мщения (п.7, стр. 81): announceWarpAnomaly — засекают Варп-зрение и Пси-чутьё 3+.
//   • Шёпоты пишет активный ГМ (ревью 01.12): автор видит все свои шёпоты, и
//     клиент манифестирующего игрока узнал бы о засаде; игрок шлёт запрос
//     psyDetect по сокету (warhammer-dbc.mjs), ГМ сверяет владение и рассылает.
//     Спрятанные токены ГМа засекающими не считаются.
//  Не сделано (Разобрать): Warp-Whistle; наличие самого пси-капюшона не
//  проверяется (как и кнопка листа); вычет Успехов в карточке силы — строкой;
//  поддерживаемые силы носителя Белого Шума не засекаются — сводка о
//  поддержании не строится вовсе; демоны, ритуалы и прочие Варп-аномалии.
// ════════════════════════════════════════════════════════════════════════════

import {
  warpSightKind, psySenseDetects, psyUnderstanding, psyDetectLine, hasWarpSense, sustainsWarpSightPower, warpSightPowerBoost
} from "../rules/psy-detect.mjs";
import { hasWarpSightNow } from "../rules/predicates.mjs";
import { wearsWhiteNoise } from "../rules/sight-tiers.mjs";
import { PSY_SENSE_FLAG, markPsySenseUntilNextTurn } from "../rules/unseen-attack.mjs";
import { PSY_DISCIPLINES } from "../constants/disciplines.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { esc, _degWord } from "../helpers/utils.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { tokenDistance } from "./facing.mjs";
import { spendReaction } from "./action-economy.mjs";
import { darkArtsDetectBonus } from "../rules/warlock-talents.mjs";

const NS = "warhammer-dbc";
const ICON = "🜏";

function ownersOf(actor) {
  return (globalThis.game?.users ?? []).filter(u => u.isGM || actor?.testUserPermission?.(u, "OWNER")).map(u => u.id);
}

function sceneActors(exclude, scene = globalThis.canvas?.scene) {
  const out = new Set();
  for (const t of scene?.tokens ?? []) if (t.actor && t.actor !== exclude && !t.hidden) out.add(t.actor);
  return [...out];
}

/** Рассылку засечения делает ГМ: у игрока — запрос по сокету. @returns {boolean} ушло ГМу (самому не делать) */
function relayToGm(payload) {
  if (globalThis.game?.user?.isGM) return false;
  if (globalThis.game?.users?.activeGM) globalThis.game.socket?.emit("system.warhammer-dbc", { action: "psyDetect", userId: game.user.id, ...payload });
  return true;
}

/** ГМ: запрос игрока на рассылку засечения — сверить владение и разослать. */
export async function applyPsyDetectRelay(data, requester) {
  if (!globalThis.game?.user?.isGM) return;
  const caster = data?.casterUuid ? await fromUuid(data.casterUuid).catch(() => null) : null;
  if (!caster || (requester && !requester.isGM && !caster.testUserPermission?.(requester, "OWNER"))) return;
  if (data.kind === "anomaly") return announceWarpAnomaly(caster, { label: String(data.label ?? ""), minDeg: Number(data.minDeg) || 1 });
  const power = data?.powerUuid ? await fromUuid(data.powerUuid).catch(() => null) : null;
  if (!power || power.parent?.uuid !== caster.uuid) return;
  return announcePsyDetection(caster, power, { whisperX: Number(data.whisperX) || 0, safe: !!data.safe });
}

/** Что засёк этот актор: { level, deg, how } или null; button — предложить Warp Sense. */
export function detectionFor(detector, ev) {
  const kind = warpSightKind(detector, hasWarpSightNow);
  const common = { powerName: ev.powerName, discipline: ev.discipline, whiteNoise: ev.whiteNoise,
    focusDisciplines: detector.system?.psyker?.focusDisciplines ?? [] };
  if (kind) return { level: psyUnderstanding(detector, { ...common, blurred: kind === "blurred" }), deg: null, how: kind === "blurred" ? "Руническое Сканирование" : "Варп-зрение" };
  const sense = detector.getFlag?.(NS, PSY_SENSE_FLAG) ?? detector.flags?.[NS]?.[PSY_SENSE_FLAG];
  if (sense) {
    const d = psySenseDetects(sense, { whisperX: ev.whisperX, safe: ev.safe, bonus: ev.bonus });
    if (d.detected && !d.reroll) return { level: psyUnderstanding(detector, common), deg: d.deg, how: "Пси-чутьё" };
    if (d.reroll) return { level: null, deg: d.deg, how: "Пси-чутьё", reroll: true };
    return null;
  }
  return hasWarpSense(detector) ? { level: null, offerWarpSense: true } : null;
}

const interruptOn = a => [...(a?.items ?? [])].some(i => i?.type === "techPower" && i.system?.sustained && itemHasName(i, "Runic Interrupt"));

/** Чем и с какой дистанции засёкший может накрыть силу Пси-капюшоном: { mode, range } или null. */
export function psyHoodMode(detector) {
  if (interruptOn(detector)) return { mode: "tech", range: Number(detector.system?.characteristics?.int?.total) || 0 };
  const pr = Number(detector.system?.psyker?.currentRating ?? detector.system?.psyker?.rating) || 0;
  if (pr > 0) return { mode: "psy", range: Number(detector.system?.characteristics?.wp?.total) || 0 };
  return null;
}

function psyHoodButton(detector, caster, ev) {
  const hood = psyHoodMode(detector);
  if (!hood) return "";
  const a = caster?.getActiveTokens?.(false)?.[0], b = detector?.getActiveTokens?.(false)?.[0];
  const d = a && b ? tokenDistance(a, b) : null;
  if (d != null && d > hood.range) return `<div class="roll-threshold" style="font-size:0.85em;">Пси-капюшон: дальше ${hood.range} м — не достать.</div>`;
  return `<button class="wh-psy-hood-react-btn" type="button" data-actor-uuid="${esc(detector.uuid)}" data-caster-name="${esc(ev.casterName)}"
    data-power-name="${esc(ev.powerName)}">🛡️ Пси-капюшон (Реакция${hood.mode === "tech" ? ", Tech-Use(I), 1 ⚙" : ", W+тPR×5"})</button>`;
}

function warpSenseButton(detector, ev, label) {
  return `<button class="wh-psy-warp-sense-btn" type="button" data-actor-uuid="${esc(detector.uuid)}"
    data-caster-name="${esc(ev.casterName)}" data-power-name="${esc(ev.powerName)}" data-discipline="${esc(ev.discipline)}"
    data-whisper="${Number(ev.whisperX) || 0}" data-noise="${ev.whiteNoise ? 1 : 0}" data-bonus="${Number(ev.bonus) || 0}">${ICON} ${label}</button>`;
}

/**
 * После удачной манифестации: шёпоты засёкшим и ГМу.
 * @param {Actor} caster @param {Item} power @param {{whisperX?: number, safe?: boolean}} opts
 */
export async function announcePsyDetection(caster, power, { whisperX = 0, safe = false } = {}) {
  if (relayToGm({ casterUuid: caster?.uuid, powerUuid: power?.uuid, whisperX, safe })) return;
  const ev = {
    casterName: caster?.name ?? "", powerName: power?.name ?? "", discipline: power?.system?.discipline ?? "",
    whisperX: Number(whisperX) || 0, safe: !!safe, whiteNoise: wearsWhiteNoise(caster),
    // Тёмные Искусства (Чернокнижник): +40 к Пси-Чутью на его силы.
    bonus: darkArtsDetectBonus(caster)
  };
  const disciplineLabel = PSY_DISCIPLINES[ev.discipline]?.label ?? "";
  const summary = [];
  for (const det of sceneActors(caster)) {
    const r = detectionFor(det, ev);
    if (!r) continue;
    let body;
    if (r.offerWarpSense) body = `<div class="roll-threshold">${esc(det.name)}: рядом что-то происходит в Варпе (Варп-Чутьё) — можно пройти Пси-чутьё прямо сейчас.</div>${warpSenseButton(det, ev, "Пси-чутьё (Варп-Чутьё)")}`;
    else if (r.reroll) body = `<div class="roll-threshold">${esc(det.name)}: Варповый Шёпот в Безопасном режиме — успешное Пси-чутьё нужно перебросить.</div>${warpSenseButton(det, ev, "Перебросить Пси-чутьё")}`;
    else {
      body = `<div class="roll-threshold">${esc(det.name)} (${r.how}${r.deg ? `, ${r.deg} ${_degWord(r.deg)}` : ""}): ${esc(psyDetectLine(r.level, { ...ev, disciplineLabel }))}</div>`
        + (r.level !== "blurred" ? psyHoodButton(det, caster, ev) : "");
      summary.push(`${esc(det.name)} (${r.how}${r.deg ? ` ${r.deg}` : ""})`);
    }
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: det }), whisper: ownersOf(det),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON} Засечение в Варпе</div>${body}</div>` });
  }
  if (summary.length) {
    const gms = (globalThis.game?.users ?? []).filter(u => u.isGM).map(u => u.id);
    if (gms.length) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: caster }), whisper: gms,
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON} «${esc(ev.powerName)}» (${esc(ev.casterName)}) засекли</div><div class="roll-threshold">${summary.join(", ")}</div></div>` });
  }
}

/** Пси-чутьё с поддерживаемой психосилой Warp-Sight: данные метки и строка карточки. */
export function boostPsySense(actor, { success, deg, rv, threshold }) {
  if (!sustainsWarpSightPower(actor)) return null;
  const pr = Number(actor.system?.psyker?.currentRating ?? actor.system?.psyker?.rating) || 0;
  const b = warpSightPowerBoost({ success, deg }, pr);
  return {
    mark: success ? { deg: b.deg, rv, threshold, bonusDeg: pr } : { deg: b.deg, auto: true },
    line: success ? `Варп-Зрение (психосила): +${pr} Успехов → ${b.deg}.` : `Варп-Зрение (психосила): провал считается успехом с ${b.deg} ${_degWord(b.deg)}.`
  };
}

/**
 * Кнопка «Пси-чутьё (Варп-Чутьё)» в шёпоте: тест Psyniscience(P) сейчас, вне Хода;
 * успех — метка до начала следующего Хода и засечение этой силы.
 */
export async function warpSensePsySense(detector, ev) {
  const sk = detector.system?.skills?.psyniscience;
  if ((sk?.rank ?? "untrained") === "untrained") return ui.notifications?.warn("Пси-чутьё: нельзя использовать неизученным.");
  const base = Number(sk?.total) || 0;
  const mods = collectTestMods(detector, { kind: "skill", skill: "psyniscience", char: "per" });
  const threshold = base + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const out = testOutcome(roll.total, threshold);
  let { success, deg } = out;
  const boost = boostPsySense(detector, { success, deg, rv: roll.total, threshold });
  let mark = success ? { deg, rv: roll.total, threshold } : null;
  if (boost) { mark = boost.mark; success = true; deg = boost.mark.deg; }
  if (mark) await markPsySenseUntilNextTurn(detector, mark);
  const r = mark ? detectionFor(detector, { ...ev, safe: false }) : null;
  const disciplineLabel = PSY_DISCIPLINES[ev.discipline]?.label ?? "";
  const lines = [boost ? `<div class="roll-threshold">${boost.line}</div>` : ""];
  if (r?.level) lines.push(`<div class="roll-threshold">${esc(psyDetectLine(r.level, { ...ev, disciplineLabel }))}</div>`);
  else if (mark) lines.push(`<div class="roll-threshold">Пси-чутьё активно до начала следующего Хода, но эту силу не засёк (Варповый Шёпот).</div>`);
  await postTestCard(detector, {
    icon: ICON, title: "Пси-чутьё (Варп-Чутьё)",
    threshold: rollStatLine({ label: "Psyniscience", base, parts: mods.parts, threshold, rv: roll.total }),
    lines, outcome: outcomeHtml(success, `${success ? "Успех" : "Провал"} — ${deg} ${_degWord(deg)}`)
  }, { rolls: [roll], whisper: ownersOf(detector) });
}

/**
 * Кнопка «Пси-капюшон» в шёпоте засёкшего: Реакция; псайкер — W+тPR×5, Runic
 * Interrupt — Tech-Use(I)+0 и 1 ⚙ сверх Реакции. Успехи — вычесть из манифестации.
 */
export async function psyHoodReact(detector, { casterName = "", powerName = "" } = {}) {
  const hood = psyHoodMode(detector);
  if (!hood) return ui.notifications?.warn(`${detector.name}: Пси-капюшон — только псайкеру или при Руническом Прерывании.`);
  if (hood.mode === "tech" && (Number(detector.system?.cognition?.value) || 0) < 1) return ui.notifications?.warn("Руническое Прерывание: для Пси-капюшона нужна 1 ⚙.");
  if (!await spendReaction(detector, { physical: false })) return ui.notifications?.warn("⚠️ Реакций не осталось.");
  const pr = Number(detector.system?.psyker?.currentRating ?? detector.system?.psyker?.rating) || 0;
  const tech = hood.mode === "tech";
  const base = tech ? Number(detector.system?.skills?.techUse?.total) || 0 : Number(detector.system?.characteristics?.wp?.total) || 0;
  const threshold = tech ? base : base + 5 * pr;
  if (tech) await detector.update({ "system.cognition.value": (Number(detector.system?.cognition?.value) || 0) - 1 });
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, threshold);
  await postTestCard(detector, {
    icon: "🛡️", title: `Пси-капюшон против «${esc(powerName)}» (${esc(casterName)})`,
    threshold: rollStatLine({ label: tech ? "Tech-Use(I)" : "W", base, parts: tech ? [] : [`+5×${pr}`], threshold, rv: roll.total }),
    lines: [tech ? `<div class="roll-threshold" style="font-size:0.85em;">Руническое Прерывание: −1 ⚙.</div>` : ""],
    outcome: outcomeHtml(success, success ? `Вычтите ${deg} ${_degWord(deg)} из Успехов манифестации; не осталось — сила погашена.` : `Провал — сила не ослаблена.`)
  }, { rolls: [roll] });
}

/**
 * Не психосила, но течение Варпа, которое засекается Пси-чутьём с порогом Успехов
 * (Око Мщения, core стр. 81: «может быть засечено Пси-Чутьем на 3+ Успеха»).
 * Варп-зрение видит всегда; Пси-чутьё — если сохранённых Успехов не меньше minDeg.
 */
export async function announceWarpAnomaly(source, { label = "", minDeg = 1 } = {}) {
  if (relayToGm({ kind: "anomaly", casterUuid: source?.uuid, label, minDeg })) return [];
  const seen = [];
  for (const det of sceneActors(source)) {
    const kind = warpSightKind(det, hasWarpSightNow);
    const sense = det.getFlag?.(NS, PSY_SENSE_FLAG) ?? det.flags?.[NS]?.[PSY_SENSE_FLAG];
    const how = kind ? (kind === "blurred" ? "Руническое Сканирование" : "Варп-зрение")
      : (sense && (Number(sense.deg) || 0) >= minDeg ? `Пси-чутьё, ${Number(sense.deg)} ${_degWord(Number(sense.deg))}` : "");
    if (!how) continue;
    seen.push(det.name);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: det }), whisper: ownersOf(det),
      content: `<div class="wh-roll-result"><div class="roll-header">${ICON} Засечение в Варпе</div><div class="roll-threshold">${esc(det.name)} (${how}): ${esc(source.name)} — ${esc(label)}.</div></div>` });
  }
  return seen;
}
