// module/combat/timed-effects.mjs
// ════════════════════════════════════════════════════════════════════════
//  ВРЕМЕННЫЙ ЭФФЕКТ «ДО НАЧАЛА СЛЕДУЮЩЕГО СВОЕГО ХОДА» (Sahara
//  inspire-wrath-cannon-fodder, п. 2: Боевой Клич).
//
//  Книга (War Cry, стр. 91): «получить рейтинг Страха 1 или +1 к текущему
//  уровню Страха персонажа до начала своего следующего Хода». Раньше кнопка
//  лишь писала карточку, а рейтинг в расчёт не попадал. Теперь это настоящий
//  ActiveEffect на `system.fearRating` (type "add": «рейтинг 1» при нуле и
//  «+1 к текущему» при ненулевом — одна и та же прибавка).
//
//  Срок — штатная Duration Foundry v14 (сверено по common/documents/
//  active-effect.mjs установленного Foundry): { value, units, expiry }, момент
//  начала ядро пишет само в effect.start. «Если не сказано обратного» эффекты
//  по Раундам кончаются в КОНЦЕ Хода (CORE «Длительность Эффектов»,
//  condition-duration.mjs::durationDataFor) — но War Cry говорит обратное:
//  «до НАЧАЛА следующего Хода», поэтому expiry здесь "turnStart", не "turnEnd".
//
//  Ядро помечает истёкший эффект (duration.expired) и перестаёт применять его
//  изменения; удаляем мы — чтобы он не копился на листе, — по той же отметке
//  (onTimedEffectExpired) и страховкой в начале Хода хозяина (sweepTimedEffects):
//  вне боя ядро Раундов не считает, а эффект без боя жить «до Хода» не может.
// ════════════════════════════════════════════════════════════════════════

import { expectedPhase } from "../constants/effect-keys.mjs";
import { combatOfActor } from "./actor-combat.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
/** Метка на эффекте: { key, combatId, round }. key — какая способность его выдала. */
export const TIMED_EFFECT_FLAG = "timedEffect";
export const WAR_CRY_EFFECT_KEY = "warCry";
/** Приоритет прибавки Клича: после «upgrade»-источников рейтинга (Fear (X), priority 0) — «+1 к текущему». */
export const WAR_CRY_PRIORITY = 100;

/**
 * Данные эффекта на один Раунд «до начала следующего Хода» (чистая функция); `duration` задаёт другой срок,
 * `span` — на сколько Раундов после выдачи эффект переживает подметание (Психический Рывок: срок до конца Хода в следующем Раунде).
 *
 * @param {{key:string, name:string, img?:string, changes:object[], combat?:{id:string, round:number}|null, duration?:object|null, span?:number}} spec
 */
export function timedEffectData({ key, name, img, changes, combat = null, duration = null, span = 0, start = null }) {
  const round = Number(combat?.round) || 0;
  return {
    name,
    img: img || "icons/svg/upgrade.svg",
    // type "add" и фаза — по ключу (constants/effect-keys.mjs), как у всех эффектов системы.
    system: { changes: changes.map(c => ({ priority: 0, type: "add", ...c, phase: c.phase ?? expectedPhase(c.key) })) },
    duration: duration ?? { value: 1, units: "rounds", expiry: "turnStart" },
    // Явный старт: без него ядро берёт game.combat (бой из трекера ГМа, не бой носителя) и Ход «текущий»,
    // а не Ход носителя — эффект гас сразу или не в тот Ход (живая проверка 13.11, Боевой Клич и Психический Рывок).
    ...(start ? { start } : {}),
    flags: { [NS]: { [TIMED_EFFECT_FLAG]: { key, combatId: combat?.id ?? "", round, ...(span ? { lastRound: round + span } : {}) } } }
  };
}

/** Срок эффекта, выданного вне боя: без срока (value null), ядро его не гасит. */
export const OUT_OF_COMBAT_DURATION = Object.freeze({ value: null, units: "seconds", expiry: null });

/** Эффекты актора, выданные способностью `key`. */
export function timedEffectsOf(actor, key) {
  return [...(actor?.effects ?? [])].filter(e => {
    const f = e.getFlag?.(NS, TIMED_EFFECT_FLAG) ?? e.flags?.[NS]?.[TIMED_EFFECT_FLAG];
    return f && (!key || f.key === key);
  });
}

/**
 * Пора ли снять эффект в начале Хода хозяина (чистая функция): он выдан в
 * другом бою или его последний Раунд (выдача + span) раньше текущего. Вне боя (combat нет) «до следующего
 * Хода» наступить не может — эффект живёт, пока не начнётся бой.
 */
export function timedEffectStale(flag, combat) {
  if (!flag || !combat) return false;
  if (flag.combatId && flag.combatId !== combat.id) return true;
  return Number(combat.round) > Number(flag.lastRound ?? flag.round);
}

/**
 * Выдать эффект актору; повторная выдача той же способности заменяет прежний
 * эффект (рейтинг Страха от двух кличей подряд не складывается).
 * Бой — начатый бой самого актора, а не game.combat (бой из трекера того, кто пишет, у ГМа он
 * может быть чужим); актор вне боя — бой `caster`, если он передан (game-combat-dread-wail).
 * `spec.combat` ({id, round}) — явный бой: Психический Рывок, ждавший начала боя, выдаётся в миг старта.
 * `spec.keepOutOfCombat` — вне боя эффект бессрочный до Хода в бою (Боевой Клич); без него вне боя срок
 * «1 Раунд» ядро считает по мировому времени (≈ 6 с), как до dbc-78.
 * @returns {Promise<object|null>} созданный эффект
 */
export async function grantTimedEffect(actor, spec, caster = null) {
  const combat = spec.combat ?? combatOfActor(actor) ?? (caster ? combatOfActor(caster) : null);
  const old = timedEffectsOf(actor, spec.key).map(e => e.id).filter(Boolean);
  if (old.length) await actor.deleteEmbeddedDocuments("ActiveEffect", old);
  const start = effectStartOf(actor, combat);
  const data = timedEffectData({ ...spec, combat, start });
  // Вне начатого боя срок в Раундах ядро считает по Календарю и гасит эффект
  // через секунды (Боевой Клич вне боя: Страх +1 пропадал за 3–4 с, dbc-78 /
  // wdbc-p95ph). «До следующего Хода» вне боя наступить не может: эффект
  // бессрочный, снимает его подметание в начале Хода носителя (sweepTimedEffects).
  // Только по флагу: Калибровке, Горячечной Скорости, Выступлению вне боя бессрочность не положена.
  if (!combat && spec.keepOutOfCombat) data.duration = { ...OUT_OF_COMBAT_DURATION }; // копия: Foundry правит duration при создании, замороженный объект роняет «Cannot assign to read only property»
  const [effect] = (await actor.createEmbeddedDocuments("ActiveEffect", [data])) ?? [];
  return effect ?? null;
}

/**
 * Старт эффекта в бою носителя: бой, участник-носитель и его Ход в очереди. null — боя нет или он не начат
 * (тогда ядро заполнит старт само, как для обычного эффекта вне боя).
 */
export function effectStartOf(actor, combatRef) {
  const doc = combatRef?.id ? globalThis.game?.combats?.get?.(combatRef.id) : null;
  if (!doc?.started) return null;
  const combatant = doc.getCombatantsByActor?.(actor)?.[0] ?? null;
  const turn = combatant ? doc.turns?.findIndex(t => t.id === combatant.id) : -1;
  return {
    time: globalThis.game?.time?.worldTime ?? 0,
    combat: doc.id,
    combatant: combatant?.id ?? null,
    initiative: combatant?.initiative ?? null,
    round: doc.round ?? null,
    turn: turn >= 0 ? turn : null
  };
}

/**
 * Ядро пометило эффект истёкшим (hook updateActiveEffect) — удаляем его.
 * Только активный ГМ: отметку ставит он же, и снимать дважды незачем.
 */
export async function onTimedEffectExpired(effect, changes) {
  if (changes?.duration?.expired !== true) return false;
  if (!globalThis.game?.users?.activeGM?.isSelf) return false;
  const flag = effect?.getFlag?.(NS, TIMED_EFFECT_FLAG) ?? effect?.flags?.[NS]?.[TIMED_EFFECT_FLAG];
  if (!flag) return false;
  // Вне боя ядро отмечает любой эффект истёкшим на каждом тике Календаря — это не «Ход настал».
  if (!globalThis.game?.combat?.started) return false;
  await effect.delete();
  return true;
}

// ── Грозный Вопль: «рейтинг Страха 2 до конца боя» (Sahara dread-wail-2) ─────
//
// Грозный Вопль, ветка «Страх 2» (core-13 п.1, книга, Шумовой Десантник):
// «…они должны пройти тест на W–20, или… 1) считать персонажа имеющим
// рейтинг Страха 2 до конца боя». Страшный — сам Шумовой, бояться должна
// жертва. Раньше жертве вешался эффект system.fearRating 2 — её СОБСТВЕННЫЙ
// Страх: жертва становилась страшной и начинала игнорировать чужой Страх 2.
// Теперь жертве — метка dreadWailFeared { casterUuid, combatId } (Состояние
// «Устрашён» её зеркалит, rules/condition-mirrors.mjs) и сразу карточка с
// кнопкой «Тест Страха (2)» против Шумового (как Отвратная Физиология,
// combat/plague-marine.mjs). Метка снимается с концом боя (clearDreadWailFear ←
// deleteCombat). Старые эффекты «рейтинг Страха 2» удаляются при новом
// попадании и с концом боя.
export const DREAD_WAIL_FEAR_FLAG = "dreadWailFear";
const FEARED_FLAG = "dreadWailFeared";
export const DREAD_WAIL_FEAR_RATING = 2;

const dreadWailFearEffectsOf = actor => [...(actor?.effects ?? [])].filter(e =>
  (e.getFlag?.(NS, DREAD_WAIL_FEAR_FLAG) ?? e.flags?.[NS]?.[DREAD_WAIL_FEAR_FLAG]));

/** Метка «Устрашён Воплем» на жертве (true — старая, до core-13). */
export function dreadWailFearedMark(actor) {
  return actor?.getFlag?.(NS, FEARED_FLAG) ?? null;
}

/**
 * Жертва провалила W−20: метка до конца боя и тест Страха (2) против Шумового.
 * Бой — начатый бой цели, а не game.combat (у ГМа в трекере может быть чужой);
 * цели вне боя — бой заклинателя `caster`.
 */
export async function grantDreadWailFear(actor, caster = null) {
  const combat = combatOfActor(actor) ?? (caster ? combatOfActor(caster) : null);
  const legacy = dreadWailFearEffectsOf(actor).map(e => e.id).filter(Boolean);
  if (legacy.length) await actor.deleteEmbeddedDocuments("ActiveEffect", legacy);
  await actor.setFlag(NS, FEARED_FLAG, { casterUuid: caster?.uuid ?? "", combatId: combat?.id ?? "" });
  const who = caster?.name ?? "Шумовой Десантник";
  await globalThis.ChatMessage?.create?.({
    speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) ?? {},
    content: `<div class="wh-roll-result">
      <div class="roll-header">Грозный Вопль — ${esc(actor.name)}</div>
      <div class="roll-threshold">${esc(actor.name)} считает ${esc(who)} имеющим рейтинг Страха ${DREAD_WAIL_FEAR_RATING} до конца боя.</div>
      <button class="wh-pm-fear-btn" type="button" data-target-uuid="${esc(actor.uuid ?? "")}" data-fear-rating="${DREAD_WAIL_FEAR_RATING}" data-source-name="${esc(who)}">Тест Страха (${DREAD_WAIL_FEAR_RATING}): ${esc(actor.name)}</button>
    </div>`
  });
}

/**
 * Конец боя: снять метку Грозного Вопля у участников и у всех токенов сцены
 * этого боя (волна бьёт и тех, кто в бой не вписан). Метка другого боя не
 * трогается; выданная вне боя (combatId "") и старая (true) уходят с первым
 * же концом боя. Старые эффекты «рейтинг Страха 2» удаляются тут же.
 */
export async function clearDreadWailFear(combat) {
  const actors = new Set();
  for (const c of combat?.combatants ?? []) if (c?.actor) actors.add(c.actor);
  for (const t of combat?.scene?.tokens ?? []) if (t?.actor) actors.add(t.actor);
  for (const actor of actors) {
    const legacy = dreadWailFearEffectsOf(actor).filter(e => {
      const f = e.getFlag?.(NS, DREAD_WAIL_FEAR_FLAG) ?? e.flags?.[NS]?.[DREAD_WAIL_FEAR_FLAG];
      return !f?.combatId || f.combatId === combat.id;
    });
    if (legacy.length) await actor.deleteEmbeddedDocuments("ActiveEffect", legacy.map(e => e.id).filter(Boolean));
    const mark = dreadWailFearedMark(actor);
    if (!mark) continue;
    const mine = mark === true || !mark.combatId || mark.combatId === combat?.id;
    if (mine && !dreadWailFearEffectsOf(actor).length) await actor.unsetFlag(NS, FEARED_FLAG);
  }
}

/** Начало Хода актора: снять его устаревшие временные эффекты (страховка к onTimedEffectExpired). */
export async function sweepTimedEffects(actor, combat) {
  const stale = timedEffectsOf(actor).filter(e => {
    const f = e.getFlag?.(NS, TIMED_EFFECT_FLAG) ?? e.flags?.[NS]?.[TIMED_EFFECT_FLAG];
    return timedEffectStale(f, combat);
  }).map(e => e.id);
  if (stale.length) await actor.deleteEmbeddedDocuments("ActiveEffect", stale);
  return stale.length;
}
