// module/combat/gm-run.mjs
// ════════════════════════════════════════════════════════════════════════
//  ПРИЁМ ЦЕЛИКОМ У ГМа (аудит 25.12, порция 2).
//
//  Приёмы, которые пишут сразу в нескольких чужих акторов (волна Чистоты Битвы,
//  Первобытный Вой) или делают с чужой целью много разнородного (Дыхание Жизни,
//  Раковое Исцеление, вселение демона), с клиента игрока падали на проверке прав
//  Foundry посередине — своя цена уже взята, цель не тронута. Узкие виды записи
//  (combat/gm-relay.mjs) на каждый такой приём раздули бы список; вместо этого
//  ГМ исполняет ТУ ЖЕ функцию приёма у себя, а клиент присылает только uuid и
//  простые параметры. Функция приёма сама проверяет предмет/Талант и готовность —
//  у ГМа эти проверки идут по живым документам. Где функция их не делает (кнопка есть
//  только у носителя), сверка стоит здесь: сообщение сокета шлётся и мимо кнопки.
//  Просящий обязан владеть инициатором.
//
//  Порядок у вызывающего: в начале приёма, до любой своей цены —
//    if (handOffToGM(actor, "имя", { …uuid… }, целиАкторы)) return;
//  true — приём ушёл ГМу (или ГМа нет и показано предупреждение), дальше не идти.
// ════════════════════════════════════════════════════════════════════════

import { sendToGM } from "../helpers/gm-socket.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { isCancerousHealingItem } from "../rules/cancerous-healing.mjs";
import { PARASITE_TRAIT_CAPABILITY } from "../rules/parasite-trait.mjs";
import { MAGGOT_PARASITE_CAPABILITY } from "../rules/maggot-parasite.mjs";

export const GM_RUN_ACTION = "abilityRun";

const load = async uuid => (typeof uuid === "string" && uuid ? globalThis.fromUuid?.(uuid).catch(() => null) ?? null : null);
const actorOf = doc => doc?.actor ?? doc ?? null;
const actorsOf = async uuids => (await Promise.all((Array.isArray(uuids) ? uuids.slice(0, 50) : []).map(load))).map(actorOf).filter(Boolean);
const itemOf = (actor, id) => (typeof id === "string" ? actor?.items?.get?.(id) ?? null : null);
const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));

/** Все акторы сцены токена — для волн: хоть один чужой → приём у ГМа. */
export function sceneActors(tokenDoc) {
  return (tokenDoc?.parent?.tokens?.contents ?? []).map(t => t.actor).filter(Boolean);
}

/** Приёмы, которые ГМ исполняет за игрока: имя → вызов той же функции по разрешённым uuid. */
const RUNS = {
  iconOfBlasphemy: async (a, p) => (await import("../apps/icon-of-blasphemy.mjs"))
    .activateIconOfBlasphemy(itemOf(a, p.itemId), a, { targets: await actorsOf(p.targetUuids) }),
  parasiticContact: async (a, p) => {
    if (!hasAbility(a, PARASITE_TRAIT_CAPABILITY, "Parasite", "trait") && !hasRuleFlag(a, MAGGOT_PARASITE_CAPABILITY)) return null;
    return (await import("../apps/parasite-trait.mjs"))
      .beginParasiticContact(a, { armorRounds: num(p.armorRounds, 0, 20), target: actorOf(await load(p.targetUuid)) });
  },
  breathOfLife: async (a, p) => (await import("../apps/breath-of-life.mjs"))
    .useBreathOfLife(a, itemOf(a, p.itemId), { target: actorOf(await load(p.targetUuid)) }),
  kingsPlate: async (a, p) => (await import("../apps/kings-plate.mjs"))
    .useKingsPlate(a, itemOf(a, p.itemId), { target: actorOf(await load(p.targetUuid)) }),
  cancerousHealing: async (a, p) => ([...(a.items ?? [])].some(isCancerousHealingItem)
    ? (await import("../apps/cancerous-healing.mjs"))
      .applyCancerousHealingEffect(a, actorOf(await load(p.targetUuid)), { forced: p.forced === true }) : null),
  primalHowl: async (a, p) => {
    const m = await import("./beastman-shaman.mjs");
    return m.primalHowlAvailable(a) ? m.applyPrimalHowl(a, await load(p.tokenUuid)) : null;
  },
  warpTaintedAura: async (a, p) => {
    const m = await import("./beastman-shaman.mjs");
    return m.warpTaintedAuraAvailable(a) ? m.applyWarpTaintedAura(a, await load(p.tokenUuid)) : null;
  },
  fruitOfFlesh: async (a, p) => (await import("../apps/fruit-of-flesh.mjs"))
    .runFruitKind(a, itemOf(a, p.itemId), p.kind, await load(p.tokenUuid)),
  sweetMist: async (a, p) => (await import("../apps/wrapped-in-chaos.mjs"))
    .runSweetMist(a, itemOf(a, p.itemId), await load(p.tokenUuid)),
  purityOfBattle: async (a, p) => {
    const tokenDoc = await load(p.tokenUuid);
    if (actorOf(tokenDoc) !== a) return null;   // волна только от своего токена
    if (!hasAbility(a, "gift.khorne.purityOfBattle", "Purity of Battle", "mutation")) return null;
    const m = await import("./purity-of-battle.mjs");
    const radius = num(p.radius, 0, Number(a.system?.corruptionBonus) || 0);   // Cor.b м — не больше, что бы ни прислали
    return m.purityOfBattleCard(a, radius, await m.purityOfBattleWave(tokenDoc, radius));
  },
  // Вихрь Рока: перехват контроля и трата Успехов правят поведение зоны (regions/vortex-zone.mjs).
  vortexReact: async (a, p) => (await import("../regions/vortex-zone.mjs"))
    .reactToVortex(a, { regionId: String(p.regionId), sceneId: String(p.sceneId), behaviorId: String(p.behaviorId) }),
  vortexSpend: async (a, p) => {
    const m = await import("../regions/vortex-zone.mjs");
    const b = globalThis.game?.scenes?.get(String(p.sceneId))?.regions?.get(String(p.regionId))?.behaviors?.get(String(p.behaviorId));
    if (b?.system?.controllerUuid !== a.uuid) return null;   // тратит только контролёр
    return m.spendVortexSuccess({ regionId: String(p.regionId), sceneId: String(p.sceneId), behaviorId: String(p.behaviorId) }, String(p.action));
  },
  possessHost: async (a, p) => {
    const host = actorOf(await load(p.targetUuid));
    const m = await import("../apps/possession-attack.mjs");
    return host && m.hasPossession(a) ? m.possessHost(host, a) : null;
  }
};

/**
 * Отдать приём ГМу, если он трогает чужих акторов, а этот клиент — не ГМ.
 * @returns {boolean} true — приём ушёл ГМу или записать некому; вызывающий выходит.
 */
export function handOffToGM(initiator, name, params, targets) {
  if (!(targets ?? []).some(t => t?.isOwner === false)) return false;
  return runOnGM(initiator, name, params);
}

/** То же без проверки целей: приём, который у игрока не пройдёт в любом случае (правка зоны сцены). */
export function runOnGM(initiator, name, params) {
  const g = globalThis.game;
  if (g?.user?.isGM) return false;
  if (!g?.users?.activeGM) {
    globalThis.ui?.notifications?.warn("⚠️ Приём задевает чужих персонажей, а МИ нет в игре — записать некому, ничего не потрачено.");
    return true;
  }
  sendToGM("abilityRun", { name, initiatorUuid: initiator?.uuid ?? "", params: params ?? {} });
  return true;
}

/** Сокет (ГМ): исполнить приём за игрока. */
export async function applyGMRun(data, requester) {
  const run = Object.hasOwn(RUNS, data?.name) ? RUNS[data.name] : null;
  if (!run) return false;
  const initiator = actorOf(await load(data.initiatorUuid));
  if (!initiator) return false;
  if (!requester?.isGM && !initiator.testUserPermission?.(requester, "OWNER")) return false;
  const params = data.params && typeof data.params === "object" && !Array.isArray(data.params) ? data.params : {};
  await run(initiator, params);
  return true;
}

export const GM_RUN_NAMES = Object.freeze(Object.keys(RUNS));
