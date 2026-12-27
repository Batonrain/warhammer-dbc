// module/regions/auras.mjs
// ════════════════════════════════════════════════════════════════════════
//  Аура — «X метров» рядом с актором, живой пересчёт того, кто сейчас
//  задет, и автоматическая выдача/снятие эффекта (wdbc-1pa). НЕ шаблон
//  зоны поражения (конус/круг/линия при разовом применении) — это отдельный,
//  ещё не реализованный механизм, см. тикет.
//
//  Формат: item.flags["warhammer-dbc"].aura = {
//    radius: <метры>, affects: "allies"|"enemies"|"all",
//    includesSelf: <bool>, grant: [{uuid: <uuid>, rating: <number|null>}, ...],
//    immuneTraitNames: [<имя Черты/Таланта>, ...]   // wdbc-995w, необязательно
//  }
//  immuneTraitNames — цель с любой из перечисленных Черт/Талантов этой аурой
//  не задевается вовсе (Daemonic Presence: «Daemonic, From Beyond, Machine,
//  Stuff of Nightmares» — существа-иммуны к собственному ужасу демонов).
//  Проверяется на ЦЕЛИ через targetIsAuraImmune(), не на источнике.
//  rating — не голый uuid: «Черта-шаблон (X)» (Regeneration и т.п.) хранит
//  в паке свой базовый рейтинг, а выдача Ауры может требовать другой —
//  rescaleTraitByRating() пересчитывает эффект под него, как и путь
//  kind:"trait" в Конструкторе (module/apps/mechanics.mjs). null — рейтинг
//  не задан записью, клонируем как есть.
//  Флаг ведёт module/apps/mechanics.mjs::syncAuraFlag() по записям
//  kind:"aura" — этот модуль только исполняет уже проставленный флаг.
//
//  Два слоя: чистые функции (tokenRelationship/auraDescriptorsOf/
//  auraAffects) без обращения к canvas — тестируются напрямую; и
//  Foundry-обвязка (sweepAurasOnScene/checkAuras), которая читает canvas и
//  создаёт/удаляет выданные предметы. Тот же принцип, что у mutationPool()
//  в module/sheets/tabs/mutations.mjs.
// ════════════════════════════════════════════════════════════════════════

import { isItemActive } from "../apps/effects.mjs";
import { rescaleTraitByRating } from "../apps/mechanics.mjs";
import { itemHasName } from "../rules/predicates.mjs";
// Чистый предикат без импортов правил — круга через sources.mjs не даёт.
const isManifestedPossessed = actor => !!actor?.system?.possessed && !!actor?.system?.possession?.manifested;
import { hasTalentCapability } from "../rules/ability-by-key.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { radProtectionOf } from "../rules/radiation-scene.mjs";
import { gasProtectionBonus } from "../rules/gas.mjs";
import { isImmuneToCondition } from "../rules/condition-guards.mjs";
import { psychicPowersActingOn } from "../rules/warp-effect-guard.mjs";
import {
  INFERNAL_FAMILIARITY_CAP, dreadReductionTotal, isDaemonicDread, reduceDaemonicDread
} from "../rules/defiance-talents.mjs";

const FLAG = "warhammer-dbc";

// Отношение и дистанции токенов — чистый модуль rules/token-distance.mjs (нужен и
// правилам целей психосил, core-6 6b); здесь — реэкспорт для прежних потребителей.
import { tokenPositionNow } from "../helpers/token-after-update.mjs";
import { auraWardSweep, auraWardBlocks, auraWardTurnStart, AURA_CASTER_FLAG } from "./aura-ward.mjs";
import { tokenRelationship, tokenDocDistance, tokenDocEdgeDistance } from "../rules/token-distance.mjs";
export { tokenRelationship, tokenDocDistance, tokenDocEdgeDistance };

/** Бросок щита против психоауры (combat/damage.mjs грузится лениво: тяжёлый модуль). */
async function rollWardShield(actor, shield, label) {
  const { rollShieldVsPsyAura } = await import("../combat/damage.mjs");
  return rollShieldVsPsyAura(actor, shield, label);
}

/* ---------------------------------------- Чистая логика ---------------------------------------- */

/** Подпись выдачи ауры — что именно и с каким рейтингом выдано цели. */
const grantKey = g => `${g.uuid}|${g.rating ?? ""}`;

/**
 * Нормализованные дескрипторы ауры со всех активных предметов актора
 * (isItemActive — та же проверка, что решает включённость эффектов).
 * @param {Actor} actor
 * @returns {{sourceItemUuid:string, radius:number, affects:string, includesSelf:boolean, grant:string[]}[]}
 */
export function auraDescriptorsOf(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    const aura = item.getFlag(FLAG, "aura");
    if (!aura || !(Number(aura.radius) > 0)) continue;
    if (!isItemActive(item)) continue;
    if (aura.requireManifested && !isManifestedPossessed(actor)) continue;
    out.push({
      sourceItemUuid: item.uuid,
      radius: Number(aura.radius),
      affects: aura.affects === "enemies" || aura.affects === "all" ? aura.affects : "allies",
      includesSelf: !!aura.includesSelf,
      // Голый uuid — старый ручной формат флага: нормализуется, не теряется.
      grant: (Array.isArray(aura.grant) ? aura.grant : [])
        .map(g => typeof g === "string" ? { uuid: g, rating: null } : g)
        .filter(g => g?.uuid),
      // Имена Черт/Талантов, дающие иммунитет к ЭТОЙ ауре (Daemonic Presence,
      // wdbc-995w: «Персонажи с Daemonic/From Beyond/Machine/Stuff of
      // Nightmares иммунны») — проверяется на ЦЕЛИ, не на источнике.
      immuneTraitNames: (Array.isArray(aura.immuneTraitNames) ? aura.immuneTraitNames : []).filter(Boolean),
      // Только Одержимые в Проявлении (Дар «Локус Симбиоза», apps/twin-spirit.mjs) — и источник, и цели.
      requireManifested: !!aura.requireManifested,
      // Качество источника — выданная метка наследует его (rules/item-gates.mjs::entryQualityOk).
      quality: item.system?.quality || "common"
    });
  }
  return out;
}

/**
 * Задета ли цель конкретной аурой — чистое решение по уже посчитанным
 * входным данным (никакого canvas здесь).
 * @param {{radius:number, affects:string, includesSelf:boolean}} descriptor
 * @param {{isSelf:boolean, relationship:"ally"|"enemy"|"neutral", distance:number, immune?:boolean}} ctx
 */
export function auraAffects(descriptor, { isSelf, relationship, distance, immune = false, targetActor = null }) {
  if (immune) return false;
  if (descriptor.requireManifested && !isManifestedPossessed(targetActor)) return false;
  if (descriptor.accepts && !descriptor.accepts(targetActor)) return false;
  if (isSelf) return !!descriptor.includesSelf;
  if (distance > descriptor.radius) return false;
  if (descriptor.affects === "all") return true; // независимо от отношения, включая нейтральных
  return descriptor.affects === "enemies" ? relationship === "enemy" : relationship === "ally";
}

/**
 * Есть ли у цели Черта/Талант из списка иммунитета данной ауры — чистая
 * проверка по уже загруженным items цели, переиспользует itemHasName
 * (совпадение по имени, терпит суффикс «(X)» и «/»-разделённые языки).
 * @param {{items: Iterable<Item>}|null} targetActor
 * @param {string[]} immuneTraitNames
 */
export function targetIsAuraImmune(targetActor, immuneTraitNames) {
  if (!immuneTraitNames?.length || !targetActor) return false;
  const items = [...(targetActor.items ?? [])];
  return immuneTraitNames.some(name => {
    // «@radiation» — иммунные к радиации (Рад Печь: «все без иммунитета»): та же
    // проверка, что у радиации сцены (броня, Черты, Омнионный Щит, Прогулочное Поле).
    if (name === AURA_IMMUNE_RADIATION) return radProtectionOf(targetActor).immune
      || isImmuneToCondition(targetActor, "radiation", isItemActive);
    // «@gasGuard» — «не используя никаких средств защиты от газов» (Генератор Феромонов, core стр. 267):
    // противогаз, респиратор, затычки, Респираторный Блок, Лёгкие Good/Best.Q. Герметичную броню
    // проверяет сама запись ауры (условие «Закрытая броня»).
    if (name === AURA_IMMUNE_GAS_GUARD) return !!gasProtectionBonus(targetActor);
    // Броня иммунитет даёт надетой (Боевые Латы Скитарии у Инфразвуковых Горнов), не в рюкзаке.
    return items.some(it => itemHasName(it, name) && (it?.type !== "armor" || !!it.system?.equipped));
  });
}
export const AURA_IMMUNE_RADIATION = "@radiation";
export const AURA_IMMUNE_GAS_GUARD = "@gasGuard";

/**
 * На сколько цель смягчает выданный аурой штраф Daemonic Dread: Инфернальное
 * Знакомство — «уменьшает штраф к W от Трейта Daemonic Presence на 5». 0 — не
 * смягчает. Выданная копия помнит применённое смягчение (флаг auraReduce), чтобы
 * прогон мог заметить, что Талант взяли или потеряли, и выдать штраф заново.
 */
export function dreadReductionFor(targetActor) {
  // Вязи-щиты (Отвращения/Безмятежности/Неизбежности) — ключом Возможности установленной вязи.
  const familiarity = hasTalentCapability(targetActor, INFERNAL_FAMILIARITY_CAP);
  // Эфирный Кокон: −2 за каждую действующую психосилу.
  const cocoon = [...(targetActor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Aether Cocoon"))
    ? 2 * psychicPowersActingOn(targetActor) : 0;
  return dreadReductionTotal(key => key === INFERNAL_FAMILIARITY_CAP ? familiarity : hasRuleFlag(targetActor, key)) + cocoon;
}

/* ---------------------------------------- Foundry-обвязка ---------------------------------------- */

/**
 * Полный прогон по сцене: для каждого источника ауры и каждого другого
 * токена сцены решает, задет ли он, и приводит выданные маркеры
 * (flags.warhammer-dbc.auraSource = sourceItemUuid) в соответствие.
 * Один ГМ в игре (см. память «Вход как ГМ») — без pf2e-style
 * primaryUpdater-разделения между клиентами.
 * @param {Scene} scene
 */
/** Токен для замера: позиция из хука, пока документ посреди анимации (возврат QA 01.12). */
function placedNow(doc) {
  const p = tokenPositionNow(doc);
  return p.pending ? { x: p.x, y: p.y, width: p.width, height: p.height, elevation: doc.elevation } : doc;
}

/** Ауры и зоны психосил (combat/psy-fields.mjs) — модуль боя грузится, только когда на сцене есть что считать. */
async function psyFieldsOf(scene, visible) {
  const on = visible.some(t => [...(t.actor.items ?? [])].some(i => i.flags?.[FLAG]?.psyAura?.field))
    || [...(scene.regions ?? [])].some(r => r.flags?.[FLAG]?.psyField);
  if (!on) return { auras: () => [], zones: [] };
  const { psyAuraDescriptors, psyZoneDescriptors } = await import("../combat/psy-fields.mjs");
  return { auras: psyAuraDescriptors, zones: await psyZoneDescriptors(scene) };
}

export async function sweepAurasOnScene(scene) {
  if (!game.user.isGM || !scene) return;
  // Зачистка идёт по ВСЕМ токенам сцены с актором (включая скрытых — иначе
  // hidden уносил бы выданную ауру навсегда), а источниками и целями выдачи
  // служат только видимые.
  const allTokens = scene.tokens.contents.filter(t => t.actor);
  if (!allTokens.length) return;
  const visible = allTokens.filter(t => !t.hidden);

  /** @type {Map<string, Set<string>>} actorUuid -> Set(sourceItemUuid), кто должен быть задет */
  const desired = new Map();
  for (const t of allTokens) desired.set(t.actor.uuid, new Set());

  const psy = await psyFieldsOf(scene, visible);
  for (const source of visible) {
    const descriptors = [...auraDescriptorsOf(source.actor), ...psy.auras(source.actor)];
    if (!descriptors.length) continue;
    for (const target of visible) {
      const isSelf = target === source;
      const distance = isSelf ? 0 : tokenDocEdgeDistance(placedNow(source), placedNow(target), scene.grid);
      const relationship = tokenRelationship(source.disposition, target.disposition);
      for (const d of descriptors) {
        const immune = !isSelf && d.immuneTraitNames.length > 0
          && targetIsAuraImmune(target.actor, d.immuneTraitNames);
        if (auraAffects(d, { isSelf, relationship, distance, immune, targetActor: target.actor })) {
          desired.get(target.actor.uuid).add(d.sourceItemUuid);
        }
      }
    }
  }

  const bySourceUuid = new Map();
  for (const t of visible) for (const d of [...auraDescriptorsOf(t.actor), ...psy.auras(t.actor)]) bySourceUuid.set(d.sourceItemUuid, d);
  for (const { descriptor, tokens } of psy.zones) {
    bySourceUuid.set(descriptor.sourceItemUuid, descriptor);
    for (const t of tokens) desired.get(t.actor?.uuid)?.add(descriptor.sourceItemUuid);
  }

  const seenActors = new Set();
  for (const t of allTokens) {
    const actor = t.actor;
    if (seenActors.has(actor.uuid)) continue;   // связанный актор двумя токенами — один проход
    seenActors.add(actor.uuid);
    // Связанный актор общий для всех сцен: пока он стоит на активной, эта (МИ её только смотрит)
    // ему ауры не выдаёт и свои прежние метки снимает — иначе метка действует везде (фидбек 27.12).
    const elsewhere = t.actorLink && !scene.active
      && !!game.scenes?.active?.tokens?.some(x => x.actorLink && x.actorId === actor.id);
    const want = elsewhere ? new Set() : (desired.get(actor.uuid) ?? new Set());
    // Смягчение считается лениво и один раз на актора: проверка Таланта вне пересчёта листа
    // собирает правила актора целиком, а нужна она только при Daemonic Dread.
    let dreadCutCache = null;
    const dreadCut = () => (dreadCutCache ??= dreadReductionFor(actor));
    const have = new Map(); // sourceItemUuid -> [itemId,...]
    const staleSources = new Set();
    for (const item of actor.items) {
      const src = item.getFlag(FLAG, "auraSource");
      if (!src) continue;
      // Маркер чужой сцены не трогаем: связанный актор может стоять на двух
      // сценах, и прогон одной не должен стирать выданное другой. Маркеры без
      // сцены (легаси) считаем своими.
      const markScene = item.getFlag(FLAG, "auraScene");
      if (markScene && markScene !== scene.id) continue;
      // Штраф Daemonic Dread, выданный при другом смягчении (Инфернальное
      // Знакомство взяли или потеряли после выдачи), — устарел: убираем, и ниже
      // он выдаётся заново уже с нынешним значением.
      if (isDaemonicDread(item) && (Number(item.getFlag(FLAG, "auraReduce")) || 0) !== dreadCut()) staleSources.add(src);
      // Источнику сменили Качество — метка с прежним Качеством выдаётся заново.
      const srcQ = bySourceUuid.get(src)?.quality;
      if (srcQ && (item.getFlag(FLAG, "auraQuality") ?? srcQ) !== srcQ) staleSources.add(src);
      // Источнику сменили рейтинг (Daemonic Presence 5/5 → 15/20: другая ступень Ужаса) —
      // метка прежней выдачи устарела (QA 07.12). Метки без auraGrant (до правки) не трогаем.
      const gk = item.getFlag(FLAG, "auraGrant");
      const desc = bySourceUuid.get(src);
      if (gk && desc?.grant && !desc.grant.some(g => grantKey(g) === gk)) staleSources.add(src);
      if (!have.has(src)) have.set(src, []);
      have.get(src).push(item.id);
    }

    // Источник с устаревшим штрафом выдаётся заново целиком (все его гранты).
    const toDelete = [];
    for (const src of staleSources) { toDelete.push(...(have.get(src) ?? [])); have.delete(src); }
    for (const [src, ids] of have) if (!want.has(src)) toDelete.push(...ids);
    if (toDelete.length) await actor.deleteEmbeddedDocuments("Item", toDelete);

    // Корона Красной Бронзы (regions/aura-ward.mjs): вход в психоауру — бросок щита;
    // погашенное не выдаётся до начала Хода псайкера.
    const fresh = [...want].filter(src => !have.has(src)).map(src => bySourceUuid.get(src)).filter(Boolean);
    const warded = (fresh.some(d => d.psychic) || auraWardBlocks(actor).length)
      ? await auraWardSweep(actor, fresh, want, rollWardShield) : new Set();

    const toCreate = [];
    for (const src of want) {
      if (have.has(src) || warded.has(src)) continue;
      const descriptor = bySourceUuid.get(src);
      for (const g of descriptor?.grant ?? []) {
        const source = await fromUuid(g.uuid).catch(() => null);
        if (!source) continue;
        let data = source.toObject();
        delete data._id;
        // Инфернальное Знакомство: штраф Daemonic Dread на 5 меньше, а если он
        // сошёл на нет — не выдаётся вовсе.
        if (isDaemonicDread(data)) {
          data = reduceDaemonicDread(data, dreadCut());
          if (!data) continue;
        }
        // Тот же пересчёт, что у kind:"trait" в Конструкторе (wdbc-1pa.2) —
        // шаблонная Черта «(X)» несёт эффект, равный своему базовому рейтингу.
        if (g.rating != null && data.system) {
          rescaleTraitByRating(data, g.rating);
          data.system.hasRating = true;
          data.system.rating = g.rating;
        }
        data.flags = foundry.utils.mergeObject(data.flags || {}, { [FLAG]: { auraSource: src, auraScene: scene.id,
          auraQuality: descriptor.quality ?? "common", auraGrant: grantKey(g) } });
        if (isDaemonicDread(data)) data.flags[FLAG].auraReduce = dreadCut();
        toCreate.push(data);
      }
    }
    for (const src of want) {
      const d = (have.has(src) || warded.has(src)) ? null : bySourceUuid.get(src);
      for (const data of d?.grantData?.(actor) ?? []) {
        data.flags = foundry.utils.mergeObject(data.flags || {}, { [FLAG]: { auraSource: src, auraScene: scene.id, auraQuality: d.quality ?? "common",
          ...(d.psychic && d.casterUuid ? { [AURA_CASTER_FLAG]: d.casterUuid } : {}) } });
        toCreate.push(data);
      }
    }
    if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  }
}

/**
 * Снять с актора всё, что выдано аурами сцены (или любыми, без sceneId) —
 * для токена, покинувшего сцену: зачистка прогона его больше не увидит.
 */
export async function clearAuraGrants(actor, sceneId = null) {
  if (!actor) return;
  const ids = [...actor.items]
    .filter(i => i.getFlag(FLAG, "auraSource")
      && (!sceneId || !i.getFlag(FLAG, "auraScene") || i.getFlag(FLAG, "auraScene") === sceneId))
    .map(i => i.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}

// Прогоны строго по одному: sweep — длинный async, его собственные
// createItem/deleteItem планируют следующий прогон через debounce, и без
// очереди второй прогон читал бы состояние до записей первого — дубли выдач.
let _sweepChain = Promise.resolve();
export function enqueueSweep(scene) {
  _sweepChain = _sweepChain
    .then(() => sweepAurasOnScene(scene))
    .catch(e => console.error("warhammer-dbc | ауры:", e));
  return _sweepChain;
}

/** Начало Хода псайкера (Корона): снять погашенное им и прогнать ауры — в той же очереди. */
export function enqueueAuraWardTurnStart(scene, casterUuid) {
  _sweepChain = _sweepChain
    .then(async () => { if (await auraWardTurnStart(scene, casterUuid)) await sweepAurasOnScene(scene); })
    .catch(e => console.error("warhammer-dbc | ауры (Корона):", e));
  return _sweepChain;
}

export const checkAuras = foundry.utils.debounce(
  scene => enqueueSweep(scene ?? canvas.scene),
  150
);
