// module/rules/disease-escalation.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Нарастающая болезнь (Основная книга, «Болезни» стр. 472; Чума Разрушения):
//  «7 дней внутренности разлагаются, формируя мух. Каждый день +20 штрафа
//  (накопительно) на все действия; штраф > T → Беспомощен. Через 7 дней живот
//  взрывается роем мух — человек гибнет; десантник падает до 0 Ран и
//  регенерирует за день, цикл повторяется (7 циклов → смерть от истощения или
//  становится Чумным Десантником)».
//
//  Поля предмета disease (module/data/item/disease.mjs, escalation):
//   perDay — штраф за день (накопительно, ко всем тестам);
//   helplessAboveT — штраф больше T → Беспомощен;
//   burstDay — день «взрыва» (смерть или, у Астартес, 0 Ран и новый цикл);
//   astartesCycles — сколько циклов выдерживает Астартес;
//   cycle / cycleAt — пишет система (номер цикла и его начало).
//  Отсчёт — от начала течения (infectedAt) или текущего цикла. Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

import { SECONDS_PER_DAY } from "../constants/imperial-calendar.mjs";

/** День болезни в текущем цикле (1…burstDay) или 0 — не началась/не нарастающая. */
export function escalationDay(sys, now) {
  const e = sys?.escalation;
  if (!(Number(e?.perDay) > 0)) return 0;
  const start = Number(e.cycleAt) || Number(sys.infectedAt) || 0;
  if (!start || now < start) return 0;
  const day = Math.floor((now - start) / SECONDS_PER_DAY) + 1;
  const cap = Number(e.burstDay) || day;
  return Math.min(day, cap);
}

/** Накопленный штраф ко всем тестам (≤ 0). */
export function escalationPenalty(sys, now) {
  return -(Number(sys?.escalation?.perDay) || 0) * escalationDay(sys, now);
}

/** Пора ли «взрыв» (дни цикла прошли). */
export function escalationBurstDue(sys, now) {
  const e = sys?.escalation;
  if (!(Number(e?.perDay) > 0) || !(Number(e?.burstDay) > 0)) return false;
  const start = Number(e.cycleAt) || Number(sys.infectedAt) || 0;
  return !!start && now - start >= Number(e.burstDay) * SECONDS_PER_DAY;
}

/** Беспомощен ли от штрафа: |штраф| > T. */
export function escalationHelpless(sys, now, tTotal) {
  return !!sys?.escalation?.helplessAboveT && -escalationPenalty(sys, now) > (Number(tTotal) || 0);
}

// ── Стадии по числу провалов (Трескающиеся Кости, стр. 471) ────────────────
/** Тик теста идёт на текущей стадии? (minCount/maxCount, 0 — без предела) */
export function stageTickOn(test, count) {
  const c = Number(count) || 0;
  const min = Number(test?.minCount) || 0, max = Number(test?.maxCount) || 0;
  return (!min || c >= min) && (!max || c <= max);
}
/** Прибавки к бонусам Характеристик от стадий болезней: { t: 2 }. */
export function diseaseStageBonuses(items, isActive = () => true) {
  const out = {};
  for (const i of items ?? []) {
    // isActive — общий рубильник (Метка Нургла гасит болезнь, ревью).
    if (i?.type !== "disease" || !i.system?.active || !isActive(i)) continue;
    const s = i.system.failStage ?? {};
    const c = Number(s.count) || 0;
    if (!s.bonusChar || !Number(s.bonusValue) || c < (Number(s.bonusFrom) || 1) || c > (Number(s.bonusTo) || Infinity)) continue;
    out[s.bonusChar] = (out[s.bonusChar] || 0) + Number(s.bonusValue);
  }
  return out;
}

const inRange = (c, from, to) => c >= (Number(from) || 1) && c <= (Number(to) || Infinity);
const stagedDiseases = (items, isActive) => [...(items ?? [])].filter(i => i?.type === "disease" && i.system?.active && isActive(i));

/** Строка крит-таблицы описывает перелом («перелом», «ломает/ломается/сломана», «дробит», «трещины в кости»). */
export const BONE_BREAK_RE = /перелом|слома|ломает|ломается|ломая|дробит|трещин/iu;
/** Пилюли перелома: «рука/нога бесполезна, пока перелом не будет вылечен». */
export const BONE_BREAK_PILLS = new Set(["uselessArm", "uselessLeg"]);

/** На стадии бонуса: кости не ломаются (Трескающиеся Кости, 1–2 провала). */
export function diseaseUnbreakable(items, isActive = () => true) {
  return stagedDiseases(items, isActive).some(i => { const s = i.system.failStage ?? {};
    return s.unbreakable && inRange(Number(s.count) || 0, s.bonusFrom, s.bonusTo); });
}
/** Доп. Поглощение против I урона на стадии бонуса («+4 T.b против I» = +2 сверх +2). */
export function diseaseImpactBonus(items, isActive = () => true) {
  return stagedDiseases(items, isActive).reduce((n, i) => { const s = i.system.failStage ?? {};
    return n + (Number(s.impactBonus) && inRange(Number(s.count) || 0, s.bonusFrom, s.bonusTo) ? Number(s.impactBonus) : 0); }, 0);
}
/**
 * Потолки стадии (Трескающиеся Кости, 5–6 провалов): { chars: {s:7,…}, ap, reactions, pain }.
 * ap/reactions — null, если потолка нет; pain — {char, mod} или null.
 */
export function diseaseStageCaps(items, isActive = () => true) {
  const out = { chars: {}, ap: null, reactions: null, pain: null };
  for (const i of stagedDiseases(items, isActive)) {
    const s = i.system.failStage ?? {};
    if (!(Number(s.capFrom) > 0) || !inRange(Number(s.count) || 0, s.capFrom, s.capTo)) continue;
    for (const k of String(s.capChars ?? "").split(",").map(x => x.trim()).filter(Boolean))
      out.chars[k] = Math.min(out.chars[k] ?? Infinity, Number(s.capValue) || 0);
    if (Number(s.apCap) >= 0) out.ap = Math.min(out.ap ?? Infinity, Number(s.apCap));
    if (Number(s.reactionsCap) >= 0) out.reactions = Math.min(out.reactions ?? Infinity, Number(s.reactionsCap));
    if (s.painChar) out.pain = { char: s.painChar, mod: Number(s.painMod) || 0, source: i.name };
  }
  return out;
}

// ── Хворь Слабости: «потратил все ОД за Ход → 1d5 урона А» ──────────────────
/** Ключи Характеристик урона за все ОД ("ag,t" → ["ag","t"]). */
export function allApDamageKeys(sys) {
  return String(sys?.allApDamage?.keys ?? "").split(",").map(s => s.trim()).filter(Boolean);
}
/** Срабатывает ли в конце Хода: все ОД потрачены (было что тратить). */
export function allApSpent(actor) {
  const ap = actor?.system?.actionPoints;
  // 0 ОД от Оглушения/Без сознания/Врасплох — не «потратил», а не имел.
  const c = actor?.system?.conditions ?? {};
  if (c.stunned || c.unconscious || c.dazed || c.surprised || c.helpless) return false;
  return !!ap && (Number(ap.max) || 0) > 0 && (Number(ap.value) || 0) <= 0;
}
/** Излечение Хвори: урон в её Характеристики сошёл в 0 (и он был). */
export function allApDamageHealed(actorSys, sys) {
  const keys = allApDamageKeys(sys);
  return keys.length > 0 && keys.every(k => !(Number(actorSys?.charLoss?.[k]) > 0));
}
