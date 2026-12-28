// module/socket-handlers.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Приём сокета system.warhammer-dbc — одна таблица на все действия (аудит п.7,
//  решение Сергея 06.12.2026; раньше — 49 веток if прямо в warhammer-dbc.mjs).
//
//  ALL_CLIENTS — сообщения, которые читает каждый клиент (баннер, Хор, ответы
//  конкретному игроку — сами смотрят, им ли адресовано).
//  GM_HANDLERS — просьбы игрока к Мастеру (отправка — helpers/gm-socket.mjs::sendToGM).
//  Исполняет ровно один, активный ГМ; `requester` — отправитель, которого подставляет
//  сервер Foundry вторым аргументом (подделать нельзя; data.userId клиента не читается).
//  Проверка прав — внутри каждого обработчика (своя у каждого действия).
//  summonDemon намеренно без проверки владения: Мученик Тёмного Апостола и
//  Рунные Плетения ставят демона у чужого токена.
// ════════════════════════════════════════════════════════════════════════════

import { SOCKET } from "./helpers/gm-socket.mjs";
import { showFateTurnBanner } from "./apps/game-session.mjs";
import { openStartedCharacter, NEW_CHARACTER_NAME } from "./apps/character-start.mjs";
import { applyRelayedCommandUpdate } from "./combat/command-state.mjs";
import { CARD_ONCE_FLAGS } from "./combat/card-once.mjs";
import { spawnDemonOnScene } from "./apps/demon-summon.mjs";
import { spawnHunterHound } from "./combat/the-hunter.mjs";
import { spawnGolem } from "./combat/rubric-sorcerer.mjs";
import { spawnSunderingCopies } from "./combat/sundering.mjs";
import { bindArmigerWeapon } from "./apps/armiger-weapon.mjs";
import { bindDemonMount } from "./apps/demon-mount.mjs";
import { grantControlOwnership, revokeControlOwnership } from "./apps/actor-control.mjs";
import { isFeatureEnabled } from "./constants/features.mjs";
import { saveItemMechanics, getItemMechanics, scriptEntriesChanged } from "./apps/mechanics.mjs";

const fromUuidSafe = uuid => fromUuid(String(uuid ?? "")).catch(() => null);
const ownedBy = (doc, requester) => !!doc && (requester?.isGM || !!(doc.actor ?? doc).testUserPermission?.(requester, "OWNER"));

/** Просящий — ГМ или владелец документа: сокет-сообщение может прислать любой клиент. */
async function requesterOwns(uuid, requester) {
  return ownedBy(await fromUuidSafe(uuid), requester);
}

/**
 * Риск 3 аудита 25.12: просьбы без актора в данных (зоны карты, чужие карточки, Команды) раньше
 * исполнялись от любого клиента. Минимум — просящий играет: владеет токеном на этой сцене…
 */
export function playsOnScene(sceneId, requester) {
  if (requester?.isGM) return true;
  const scene = game.scenes?.get(String(sceneId ?? ""));
  return !!scene && [...(scene.tokens ?? [])].some(t => !!t.actor?.testUserPermission?.(requester, "OWNER"));
}
/** …или хотя бы одним актором (Команды отряда, чужое оружие, чужая карточка). */
export function hasOwnActor(requester) {
  return !!requester?.isGM || [...(game.actors ?? [])].some(a => a.testUserPermission?.(requester, "OWNER"));
}
/** Карточка, которую просящий видит: открытая, шёпот ему или его собственная. */
export function seesMessage(message, requester) {
  if (!message || !requester) return false;
  if (requester.isGM) return true;
  const w = message.whisper ?? [];
  return !w.length || w.includes(requester.id) || (message.author?.id ?? message.author) === requester.id;
}

function ownsSync(uuid, requester) {
  try { const d = fromUuidSync(uuid); const a = d?.actor ?? d; return !!a?.testUserPermission(requester, "OWNER"); }
  catch { return false; }
}

/**
 * Посадка в технику/на корабль: набор мест не изменён, а любое изменение
 * занятости касается только персонажа, которым владеет запросивший игрок.
 */
export function validSeatChange(before, next, requester) {
  const ids = arr => arr.map(s => s.id).sort().join(",");
  if (ids(before) !== ids(next)) return false;
  const byId = new Map(before.map(s => [s.id, s]));
  const owns = u => !u || ownsSync(u, requester);
  for (const s of next) {
    const oldU = (byId.get(s.id)?.uuid) || "", newU = s.uuid || "";
    if (oldU === newU) continue;
    if (!owns(oldU) || !owns(newU)) return false;
  }
  return true;
}

/**
 * Отряд: в отличие от мест техники, состав можно пополнять и сокращать, но
 * только своими персонажами. Любая правка чужой строки состава или чужого
 * поста (Лидер/Командир/Координатор) — отказ.
 */
export function validSquadChange(before, next, requester) {
  const owns = u => !!u && ownsSync(u, requester);
  // Посты: изменившийся слот должен касаться только своего персонажа.
  for (const key of ["leader", "commander", "coordinator"]) {
    const oldU = before.posts?.[key]?.uuid || "", newU = next.posts?.[key]?.uuid || "";
    if (oldU === newU) continue;
    if (oldU && !owns(oldU)) return false;
    if (newU && !owns(newU)) return false;
  }
  // Состав: добавленные и удалённые строки — только свои акторы.
  const beforeById = new Map((before.members || []).map(m => [m.id, m]));
  const nextById   = new Map((next.members   || []).map(m => [m.id, m]));
  for (const [id, m] of beforeById) {
    if (!nextById.has(id) && !owns(m.uuid)) return false;          // чужого не выгнать
  }
  for (const [id, m] of nextById) {
    const old = beforeById.get(id);
    if (!old) { if (!owns(m.uuid)) return false; continue; }        // чужого не привести
    // Существующая строка: править её (uuid, заметку, отметку Морали) может
    // только владелец этого персонажа.
    if (JSON.stringify(old) !== JSON.stringify(m) && !owns(old.uuid)) return false;
  }
  return true;
}

/** Документ-актор по uuid (токен → его актор). */
async function actorAt(uuid) {
  const d = await fromUuidSafe(uuid);
  return d?.actor ?? d;
}

const warnIfFailed = (label, res) => { if (!res?.ok) console.warn(`Warhammer DBC | ${label}:`, res?.reason); };

/** Сообщения для каждого клиента. */
export const ALL_CLIENTS = {
  // Баннер Сессии/Сцены — у ВСЕХ клиентов (не только у активного ГМа).
  sessionSceneBanner: data => showFateTurnBanner(data.text, { fontFamily: data.fontFamily }),
  // Ответ Мастера на просьбу завести персонажа: лист и Мастер создания
  // открываются у того, кто просил, — остальные это сообщение пропускают.
  characterStarted: async data => {
    if (data.userId !== game.user.id) return;
    const actor = await fromUuidSafe(data.uuid);
    if (actor) await openStartedCharacter(actor);
  },
  // Встречный тест приёма (wdbc-x1nz.2.73): противник бросил — эффект
  // исполняет клиент того, кто бросал приём (там живёт его onSuccess).
  contestResolved: async data => {
    if (data.userId !== game.user.id) return;
    await (await import("./combat/opposed-contest.mjs")).runContestOutcome(data);
  },
  // Согласие Хориста (Психический Хор, вариант Б): вопрос владельцу и ответ Хормейстеру.
  choirConsentAsk: async data => (await import("./combat/choir-consent.mjs")).onChoirConsentAsk(data),
  choirConsentAnswer: async data => (await import("./combat/choir-consent.mjs")).onChoirConsentAnswer(data),
  choirConsentMirror: async data => (await import("./combat/choir-consent.mjs")).onChoirConsentMirror(data),
  choirConsentSkip: async data => (await import("./combat/choir-consent.mjs")).onChoirConsentSkip(data)
};

/** Просьбы игрока к активному ГМу: (data, requester). */
export const GM_HANDLERS = {
  // Правка командования чужого документа (Отряд, подчинённый) — с клиента
  // без прав; combat/command-state.mjs::updateOrRelay.
  commandUpdate: (data, requester) => hasOwnActor(requester) ? applyRelayedCommandUpdate(data) : undefined,
  // Лист Отряда за бойцов другого игрока (Сплотить, Особая Тактика, Чумной Пастырь): command-state.mjs сверяет
  // владение Отрядом, принадлежность бойца и пересчитывает сам.
  squadWrite: async (data, requester) => !hasOwnActor(requester) ? undefined :
    (await import("./combat/command-state.mjs")).applySquadWriteRelay(data, requester),
  // Прикрытие отряда: Реакцию товарища, которым игрок не владеет, списывает ГМ — сверяет узел, 3 м и владение.
  coverReaction: async (data, requester) =>
    (await import("./combat/command-state.mjs")).applyRelayedCoverReaction(data, requester),
  // Вырубание (Takedown): игрок сбивает с ног чужую цель — писать в неё может только ГМ.
  takedownKnockdown: async (data, requester) =>
    (await import("./combat/takedown.mjs")).applyTakedownRelay(data, requester),
  // Захват, Повал, Жокей, Удушение, Вдохновить Гнев…: запись в чужого актора-цель;
  // combat/gm-relay.mjs сверяет список полей и владение инициатором.
  targetActorWrite: async (data, requester) =>
    (await import("./combat/gm-relay.mjs")).applyTargetWriteRelay(data, requester),
  // Приём целиком у ГМа (Дыхание Жизни, Вой, Чистота Битвы…): combat/gm-run.mjs сверяет владение и приём.
  abilityRun: async (data, requester) =>
    (await import("./combat/gm-run.mjs")).applyGMRun(data, requester),
  // «Применить урон» по чужому токену: ГМ нажимает ту же кнопку на своей копии карточки.
  cardDamage: async (data, requester) =>
    (await import("./combat/damage-relay.mjs")).applyCardDamageRelay(data, requester),
  // Горжет: защищающийся просит бросить 1d10 и поправить чужую карточку атаки — только за свою цель.
  gorgetRoll: async (data, requester) => {
    const message = game.messages?.get(data.messageId);
    const targetUuid = message?.flags?.["warhammer-dbc"]?.attack?.targetUuid;
    if (!targetUuid || !ownsSync(targetUuid, requester)) return;
    await (await import("./combat/attack.mjs")).rollGorget(message);
  },
  // Засечение чужой психосилы и Ока Мщения: шёпоты пишет ГМ, сверяя владение.
  psyDetect: async (data, requester) =>
    (await import("./combat/psy-detect.mjs")).applyPsyDetectRelay(data, requester),
  // Стены: проём после «Сквозь стены» — дыра Ключа от Всех Дверей или дверь Псалма; сверяет ГМ.
  wallCut: async (data, requester) =>
    (await import("./combat/wall-pass.mjs")).applyWallCut(data, requester),
  // Дым на стрелке/носителе (Выхлопной Тормоз, Выгорающий Банк, Кадило) — Region с поведением ставит ГМ.
  smokeZonePlace: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined :
    (await import("./regions/difficult-terrain.mjs")).createSmokeZone(data.shape, String(data.name || "Дым").slice(0, 80), { sceneId: data.sceneId }),
  // Увядание: снять «Густой подлесок» у зон в ауре — правит ГМ.
  witherThicket: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined : (await import("./combat/wither.mjs")).clearWitherThicket(data),
  glimmerCloudClear: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined : (await import("./combat/glimmerstone.mjs")).clearGlimmerZone(data),
  // Стоящие зоны психосил.
  psyZone: async (data, requester) => (await import("./combat/psy-fields.mjs")).applyPsyZone(data, requester),
  terrainZonePlace: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined :
    (await import("./regions/difficult-terrain.mjs")).createTerrainZone(data.shape, data.extraMod, data.name, { sceneId: data.sceneId }),
  caltropsZonePlace: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined :
    (await import("./regions/difficult-terrain.mjs")).createCaltropsZone(data.shape, data.name, { sceneId: data.sceneId }),
  // Шаблон Техночуда: Region с поведением создаёт только ГМ — regions/tech-zone.mjs сверяет владение и I.b.
  // Стоячая зона (Остаётся, дым, Гравитонное, Вихрь, Клеть) — Region с поведением ставит ГМ.
  zoneRegionPlace: async (data, requester) => (await import("./regions/zone-place.mjs")).createZoneRegion(data, requester),
  techZonePlace: async (data, requester) => (await import("./regions/tech-zone.mjs")).createTechZone(data, requester),
  extinguishCovers: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined : (await import("./combat/extinguisher.mjs")).extinguishCoversRelay(data),
  // Наниты отключены оператором-игроком: зоны удаляет активный ГМ.
  removeLingerZones: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined : (await import("./regions/linger-zone.mjs")).removeLingerRegionsRelay(data),
  // Пироман: зоны сцены правит только ГМ; burning-cover.mjs сама проверяет, что это Укрытия.
  burnCovers: async (data, requester) => !playsOnScene(data.sceneId, requester) ? undefined : (await import("./combat/burning-cover.mjs")).applyBurningCovers(data),
  // Вдохновляющее Присутствие (Чемпион): союзник тратит Очко чужого Чемпиона —
  // combat/inspiring-presence.mjs сверяет Черту, Очко и владение перебрасывающим.
  inspiringPresenceSpend: async (data, requester) =>
    (await import("./combat/inspiring-presence.mjs")).applyInspiringSpendRelay(data, requester),
  // За Гранью Человека оставил первый результат переброса за Очко Чемпиона — Очко возвращается (Sahara 596-r13).
  inspiringPresenceRefund: async (data, requester) =>
    (await import("./combat/inspiring-presence.mjs")).applyInspiringRefundRelay(data, requester),
  // Возвышенная Икона Тзинча (М2А): чемпион-носитель израсходовал пламя — метка на командире.
  tzeentchFlameSpend: async (data, requester) =>
    (await import("./combat/exalted-icon.mjs")).applyTzeentchFlameSpendRelay(data, requester),
  // Охотники на Ангелов (Йигори): переброс стаи — сосед тратит чужой переброс; сверяет Черту и владение.
  angelHuntersSpend: async (data, requester) =>
    (await import("./combat/angel-hunters.mjs")).applyAngelHuntersSpendRelay(data, requester),
  // Токен призванного демона (apps/demon-summon.mjs): игрок не читает Бестиарий, создаёт ГМ.
  // Владение ritualistUuid не сверяется — см. шапку. asMinion (wdbc-1rno) — Миньон без слота.
  summonDemon: async data => warnIfFailed("Призыв демона", await spawnDemonOnScene(String(data.name ?? "").slice(0, 200), data.ritualistUuid || "",
    { asMinion: !!data.asMinion, veilThinner: !!data.veilThinner, startDestabilize: ["vessel", "cage"].includes(data.startDestabilize) ? data.startDestabilize : !!data.startDestabilize,
      budget: ["vilest", "host"].includes(data.budget) ? data.budget : "",
      successes: Math.max(0, Math.min(30, Number(data.successes) || 0)),
      demonUuid: String(data.demonUuid ?? ""), hostile: !!data.hostile,
      immuneSuccesses: Math.max(0, Math.min(30, Number(data.immuneSuccesses) || 0)) })),
  // Разделение Ужасов: Бестиарий скрыт от игрока — меньших Ужасов создаёт ГМ.
  horrorSplit: async (data, requester) => !await requesterOwns(data.actorUuid, requester) ? undefined : warnIfFailed("Разделение Ужасов", await (await import("./combat/horror-split.mjs"))
    .spawnHorrorSplit(String(data.actorUuid ?? ""), Math.min(3, Math.max(1, Number(data.count) || 2)), String(data.into ?? "").slice(0, 100))),
  // Существо психосилы: просящий обязан владеть псайкером.
  psyCreature: async (data, requester) => {
    const power = await fromUuidSafe(data.itemUuid);
    if (!power?.actor || !ownedBy(power.actor, requester)) return;
    warnIfFailed("Призыв психосилы", await (await import("./combat/psy-creatures.mjs")).spawnPsyCreature(power.uuid, data.spec ?? {}));
  },
  // Лист демона Двойного Духа: копию из скрытого Бестиария создаёт ГМ. Просящий обязан владеть хостом.
  createTwinDemon: async (data, requester) => {
    const host = await fromUuidSafe(data.hostUuid);
    if (!host || !ownedBy(host, requester)) return;
    warnIfFailed("Лист демона", await (await import("./apps/twin-spirit.mjs")).createTwinDemonSheet(host));
  },
  // Голем Рубрики (Повелитель Големов): актора-Миньона и токен создаёт ГМ по плану из диалога игрока.
  createGolem: async (data, requester) => warnIfFailed("Голем Рубрики", await spawnGolem(data.plan ?? {}, { requester })),
  // Загонщик/The Hunter (Кхорн): спавн, метка и синхронизация инициативы — у ГМа.
  summonHunterHound: async (data, requester) => {
    if (!await requesterOwns(data.championUuid, requester)) return;
    warnIfFailed("Загонщик", await spawnHunterHound(String(data.championUuid ?? ""), String(data.itemId ?? "")));
  },
  // Повелитель Червей: Рой из Бестиария ставит ГМ. Просящий обязан владеть Повелителем; предел Роёв и Раны ГМ сверяет сам.
  summonWormSwarm: async (data, requester) => {
    const master = await fromUuidSafe(data.masterUuid);
    if (!master || !ownedBy(master, requester)) return;
    warnIfFailed("Повелитель Червей", await (await import("./combat/worm-master.mjs")).spawnWormSwarm(master.uuid, data.bonusWounds));
  },
  // Повелитель Червей: рассеять Рои (удалить их токены и акторов) может только ГМ.
  dismissWormSwarms: async (data, requester) => {
    const master = await fromUuidSafe(data.masterUuid);
    if (!master || !ownedBy(master, requester)) return;
    await (await import("./combat/worm-master.mjs")).dismissWormSwarms(master);
  },
  // Sundering/Разделение (Тзинч): клон самого умирающего персонажа требует прав ГМа на Actor.create.
  spawnSundering: async (data, requester) => {
    if (!await requesterOwns(data.championUuid, requester)) return;
    warnIfFailed("Разделение", await spawnSunderingCopies(String(data.championUuid ?? "")));
  },
  // Демон-Оруженосец в оружие: Inf демона узнаётся из скрытого Бестиария, связывание пишет ГМ.
  bindArmigerWeapon: async (data, requester) => {
    if (!await requesterOwns(data.weaponUuid, requester)) return;
    warnIfFailed("Демон-Оруженосец в оружие", await bindArmigerWeapon(data.weaponUuid, String(data.demonName ?? "").slice(0, 200), data.god || "undivided"));
  },
  // Демон-скакун Рыцаря Бога в скакуна/технику: вселение пишет ГМ.
  bindDemonMount: async (data, requester) => {
    if (!await requesterOwns(data.riderUuid || data.mountUuid, requester)) return;
    const riderActor = data.riderUuid ? await fromUuidSafe(data.riderUuid) : null;
    warnIfFailed("Демон-скакун Рыцаря Бога в скакуна/технику",
      await bindDemonMount(data.mountUuid, riderActor, String(data.demonName ?? "").slice(0, 200), data.god || "undivided"));
  },
  // Контроль чужого токена (wdbc-ux8a): владение — GM-only поле на сервере.
  // Просящий уже владеет целью (Опарыш перенёс на неё Дар до этого вызова).
  grantActorControlOwnership: async (data, requester) => {
    if (!await requesterOwns(data.targetUuid, requester)) return;
    const target = await fromUuidSafe(data.targetUuid);
    if (target) await grantControlOwnership(target, data.controllerUserId);
  },
  revokeActorControlOwnership: async (data, requester) => {
    if (!await requesterOwns(data.targetUuid, requester)) return;
    const target = await fromUuidSafe(data.targetUuid);
    if (target) await revokeControlOwnership(target, data.controllerUserId);
  },
  vehicleStations: async (data, requester) => {
    const veh = await actorAt(data.vehicleUuid);
    if (veh?.type !== "vehicle") return;
    const before = Array.isArray(veh.system.stations) ? veh.system.stations : [];
    const next   = Array.isArray(data.stations) ? data.stations : [];
    if (!validSeatChange(before, next, requester)) return console.warn("Warhammer DBC | Посадка (техника) отклонена.");
    await veh.update({ "system.stations": next });
  },
  shipOfficers: async (data, requester) => {
    const ship = await actorAt(data.shipUuid);
    if (ship?.type !== "ship") return;
    const before = Array.isArray(ship.system.officers) ? ship.system.officers : [];
    const next   = Array.isArray(data.officers) ? data.officers : [];
    if (!validSeatChange(before, next, requester)) return console.warn("Warhammer DBC | Посадка (офицер) отклонена.");
    await ship.update({ "system.officers": next });
  },
  squadRoster: async (data, requester) => {
    const sq = await actorAt(data.squadUuid);
    if (sq?.type !== "squad") return;
    const before = { posts: sq.system.posts || {}, members: Array.isArray(sq.system.members) ? sq.system.members : [] };
    const next   = { posts: data.posts || {},      members: Array.isArray(data.members) ? data.members : [] };
    if (!validSquadChange(before, next, requester)) return console.warn("Warhammer DBC | Изменение состава отряда отклонено.");
    await sq.update({ "system.posts": next.posts, "system.members": next.members });
  },
  formationRoster: async (data, requester) => {
    if (!isFeatureEnabled("battleBook")) return;   // подсистема выключена — запросы не применяем
    const fm = await actorAt(data.formationUuid);
    if (fm?.type !== "formation") return;
    // Тот же контроль, что у отряда: пост командира — как один «слот», приданные герои — как список.
    const before = {
      posts:   { leader: fm.system.posts?.commander || {}, commander: {}, coordinator: {} },
      members: Array.isArray(fm.system.attached) ? fm.system.attached : []
    };
    const next = {
      posts:   { leader: data.posts?.commander || {}, commander: {}, coordinator: {} },
      members: Array.isArray(data.attached) ? data.attached : []
    };
    if (!validSquadChange(before, next, requester)) return console.warn("Warhammer DBC | Изменение состава формирования отклонено.");
    await fm.update({ "system.posts": data.posts, "system.attached": next.members });
  },
  // Механику предмета настраивают все за столом, но писать чужой предмет клиенту не дают.
  itemMechanics: async (data, requester) => {
    const item = await fromUuidSafe(data.uuid);
    if (!(item instanceof Item) || !Array.isArray(data.groups)) return;
    // Код записей «Код» исполняется у владельца — менять его может только ГМ или владелец предмета.
    if (!requester?.isGM && !item.testUserPermission(requester, "OWNER")
        && scriptEntriesChanged(getItemMechanics(item), data.groups))
      return console.warn("Warhammer DBC | itemMechanics отклонён: код записи «Код» меняет не владелец", data.uuid);
    await saveItemMechanics(item, data.groups);
  },
  // Общий релей (helpers/utils.mjs::relayItemUpdate) для блоков листа предмета, которые обязаны работать
  // не только у владельца. Клиент присылает произвольный object для item.update() — без сужения путей
  // любой клиент мог бы переписать ЛЮБОЕ поле ЛЮБОГО предмета; разрешены ровно пути ниже.
  itemUpdate: async (data, requester) => {
    if (!hasOwnActor(requester)) return;
    const item = await fromUuidSafe(data.uuid);
    if (!(item instanceof Item) || !data.data || typeof data.data !== "object") return;
    const allowed = Object.keys(data.data).every(k => k === "system.history"
      || k.startsWith("system.history.") || k === "system.infoguard"
      // Саботаж (Талант Разбойника, combat/sabotage.mjs): Клин оружия чужого NPC — ровно system.jammed = true.
      || (k === "system.jammed" && data.data[k] === true && item.type === "weapon")
      || (k === "flags.warhammer-dbc.sabotageKnife" && typeof data.data[k] === "string" && item.type === "weapon")
      || (k === "flags.warhammer-dbc.sabotageRefeed" && data.data[k] === true && item.type === "weapon")
      // Плоть от Плоти (руническая вязь, core-9): оружие запоминает последнюю раненую душу (uuid строкой).
      || (k === "flags.warhammer-dbc.fleshOfFleshTarget" && typeof data.data[k] === "string" && item.type === "weapon")
      // Заряды модов оружия, которые тратит НЕ владелец оружия (ревью 01.12): Трещотка, Эфирный Накопитель.
      // Только мод с таким свойством, заряды — только вниз.
      || (item.type === "weaponMod" && k === "system.charges.value" && Number.isInteger(data.data[k])
          && data.data[k] >= 0 && data.data[k] < (Number(item.system?.charges?.value) || 0)
          && (item.system?.effects?.rattle || item.system?.effects?.aethericAccumulator))
      || (item.type === "weaponMod" && item.system?.effects?.aethericAccumulator
          && ["system.bane.combatId", "system.bane.untilRound", "system.bane.untilTime", "system.rechargeAt"].includes(k)));
    if (!allowed) return console.warn("Warhammer DBC | itemUpdate отклонён: путь вне system.history.*/system.infoguard/system.jammed", data.data);
    await item.update(data.data);
  },
  // Прибавка к попаданию на чужой карточке чата (Огонь Души, Смертельная Ловушка — combat/soulfire.mjs).
  messageDamageBoost: async (data, requester) => {
    const message = game.messages.get(data.messageId);
    if (!seesMessage(message, requester) || !hasOwnActor(requester) || !data.data || typeof data.data !== "object") return;
    const allowed = Object.keys(data.data).every(k => k.startsWith("flags.warhammer-dbc.damageBoosts."));
    if (!allowed) return console.warn("Warhammer DBC | messageDamageBoost отклонён: путь вне damageBoosts", data.data);
    await message.update(data.data);
  },
  // Одноразовое действие с чужой карточки (combat/card-once.mjs): только флаг «использовано» из белого списка.
  messageUsedFlag: async (data, requester) => {
    const message = game.messages.get(data.messageId);
    if (!seesMessage(message, requester) || !hasOwnActor(requester) || !CARD_ONCE_FLAGS.includes(data.key)) return;
    await message.setFlag("warhammer-dbc", data.key, true);
  },
  // Игрок нажал «Начать создание персонажа», а права заводить Актёров у его роли нет.
  // Лист создаёт ГМ и сразу отдаёт его во владение просителю.
  startCharacter: async (data, requester) => {
    const actor = await Actor.create({
      name: NEW_CHARACTER_NAME, type: "character",
      ownership: { [requester.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }
    });
    if (!actor) return;
    game.socket.emit(SOCKET, { action: "characterStarted", userId: requester.id, uuid: actor.uuid });
  },
  // Игрок ведёт запись на странице-дневнике когитатора — пишет ГМ.
  cogitatorDiary: async (data, requester) => {
    const j = game.journal.get(data.journalId);
    const cog = j?.getFlag("warhammer-dbc", "cogitator");
    if (!j || !cog) return;
    if (!j.testUserPermission(requester, "OBSERVER")) return;   // нужен доступ к когитатору
    const pages = foundry.utils.deepClone(cog.pages || []);
    const page  = pages.find(p => p.id === data.pageId);
    if (!page || !page.input) return;
    const text = String(data.text ?? "").slice(0, 20000);
    if (data.shared) page.inputText = text;
    else { (page.entries ||= {})[requester.id] = text; }        // всегда под id отправителя
    await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
  }
};

const own = (table, key) => (typeof key === "string" && Object.hasOwn(table, key)) ? table[key] : null;

/** Обработчик game.socket.on(SOCKET): общий для всех действий. */
export async function onSocketMessage(data, senderId) {
  try {
    const all = own(ALL_CLIENTS, data?.action);
    if (all) return void await all(data);
    const gm = own(GM_HANDLERS, data?.action);
    if (!gm || game.user !== game.users.activeGM) return;      // применяет ровно один ГМ
    const requester = game.users.get(senderId);
    if (!requester) return;
    await gm(data, requester);
  } catch (e) { console.warn(`Warhammer DBC | сокет ${data?.action}:`, e); }
}
