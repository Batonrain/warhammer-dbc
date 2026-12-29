// module/combat/token-night-vision.mjs
// ════════════════════════════════════════════════════════════════════════
//  Зрение токена в темноте (решение Сергея 28.12.2026, вопрос к справке
//  «Системы брони»): кто по правилам видит в темноте — Черта Ночное Зрение,
//  Авточувства, Охотничий Визор, Второе Зрение (rules/vision-penalty-immunity.mjs::
//  lightPenaltyImmunityReason), — тот и на карте видит тёмную сцену: токен
//  переходит в режим зрения Foundry «darkvision». Выключил Авточувства, снял
//  шлем или броню — прежний режим и дальность возвращаются.
//
//  Ручную настройку не трогаем: токен, уже стоящий в «darkvision» без нашей
//  метки, кто-то настроил сам. Прежние режим и дальность хранятся меткой на
//  токене и возвращаются ровно такими.
//
//  shortcut: дальность — прежняя дальность зрения токена, а если её нет — 30 м
//  (то же «обычное зрение», что rules/vision-target.mjs::sightRangeOf); книга
//  предела не называет. Если Сергей захочет иначе — менять NIGHT_RANGE_M.
// ════════════════════════════════════════════════════════════════════════

import { lightPenaltyImmunityReason } from "../rules/vision-penalty-immunity.mjs";

const NS = "warhammer-dbc";
const MARK = "nightVisionSight";
export const NIGHT_RANGE_M = 30;

/**
 * Правка зрения токена (TokenDocument или prototypeToken) или null, если менять нечего.
 * @param {object} tok  { sight:{visionMode, range}, flags }
 * @param {boolean} want  видит ли актор в темноте по правилам
 * @param {string} [prefix]  "prototypeToken." для прототипа актора
 */
export function nightVisionPatch(tok, want, prefix = "") {
  const saved = tok?.flags?.[NS]?.[MARK];
  const sight = tok?.sight ?? {};
  if (want && !saved) {
    if (sight.visionMode === "darkvision") return null;
    // Пустая дальность у Foundry — без предела; в живом документе это Infinity, а в базу она ложится только как null.
    const own = sight.range === undefined ? 0 : Number.isFinite(sight.range) ? sight.range : null;
    return { [`${prefix}sight.visionMode`]: "darkvision", [`${prefix}sight.range`]: own === 0 ? NIGHT_RANGE_M : own,
      [`${prefix}flags.${NS}.${MARK}`]: { visionMode: sight.visionMode || "basic", range: own } };
  }
  if (!want && saved) {
    return { [`${prefix}sight.visionMode`]: saved.visionMode || "basic", [`${prefix}sight.range`]: saved.range === undefined ? 0 : saved.range,
      [`${prefix}flags.${NS}.-=${MARK}`]: null };
  }
  return null;
}

/** Привести зрение прототипа и расставленных токенов актора к его правилам. */
export async function syncTokenNightVision(actor) {
  if (!actor) return;
  const want = !!lightPenaltyImmunityReason(actor);
  if (!actor.isToken) {
    const p = nightVisionPatch(actor.prototypeToken, want, "prototypeToken.");
    if (p) await actor.update(p);
  }
  for (const t of actor.getActiveTokens?.(false, true) ?? []) {
    const p = nightVisionPatch(t, want);
    if (p) await t.update(p);
  }
}

// Только у того, кто сделал правку: иначе каждый клиент писал бы своё.
const mine = userId => globalThis.game?.user?.id === userId;
const run = actor => syncTokenNightVision(actor).catch(e => console.error("Warhammer DBC | зрение токена:", e));
for (const kind of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(kind, (item, ...rest) => { if (mine(rest.at(-1)) && item.parent instanceof Actor) run(item.parent); });
}
// Шлем снят/надет; Второе Зрение и подобное идут через updateItem выше.
Hooks.on("updateActor", (actor, changed, options, userId) => {
  if (mine(userId) && changed?.system?.helmetOff !== undefined) run(actor);
});
// Сцену открыли: токены, стоявшие на ней заранее, пропустили правки предметов (getActiveTokens видит только открытую
// сцену). Только связанные: у несвязанного токена свой актор, и его предметы меняют на этой же сцене.
Hooks.on("canvasReady", () => {
  if (!globalThis.game?.users?.activeGM?.isSelf) return;
  const actors = new Set([...(globalThis.canvas?.scene?.tokens ?? [])].filter(t => t.actorLink).map(t => t.actor).filter(Boolean));
  for (const actor of actors) run(actor);
});
// Поставленный на сцену токен — по правилам своего актора (мир, где Черта была до этой правки).
Hooks.on("createToken", (doc, options, userId) => { if (mine(userId) && doc.actor) run(doc.actor); });
