// module/combat/command-state.mjs
// ════════════════════════════════════════════════════════════════════════════
//  КОМАНДОВАНИЕ В ЖИВОМ МИРЕ (wdbc-x1nz.2, глава «Командование»):
//
//   - у кого боец под командованием: Отряды, где он в составе, и командир
//     «Под моим Присутствием» (флаг commandedBy) → узлы для
//     rules/command-effects.mjs, источник правил «command»;
//   - срок: Короткая и Детальная Команды действуют «до начала следующего Хода
//     Командира», Брифинг — один Ход, Присутствие — до конца боя;
//   - Мораль: провал подчинённого снимает с него Командование (флаг
//     commandLost до конца следующего Раунда), провал Командира/Лидера —
//     снимает все его Команды, с кнопкой «Скрыть трусость» (Charm/Deceive(F)+0);
//   - «Храбрость» при покупке снимает Подавление и Шок, «Особая Тактика»
//     выдаёт Талант на срок Команды.
//
//  Писать чужие документы (Отряд, подчинённых) может не каждый клиент —
//  такие записи уходят активному ГМу по общему сокету (module/socket-handlers.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { registerRuleSource } from "../rules/source-registry.mjs";
import { commandRulesFor, braveryActive, moraleCommandActive, commandEffectNode,
         syncAssaultBonus, volleySuppressionMod } from "../rules/command-effects.mjs";
import { commandReachFor } from "../rules/command.mjs";
import { dominionLapsedFor } from "../rules/demonic-dominion.mjs";
import { commandCapacity, followerCapacity, warChantSinging, actorIdentityUuids } from "../rules/leadership-talents.mjs";
export { actorIdentityUuids };
import { hasRuleFlag } from "../rules/flags.mjs";
import { doctrinaReaches, isMachineServant, DOCTRINA_TALENT_KEYS } from "../rules/archmagos-talents.mjs";
import { doctrinaPresence } from "../rules/command-effects.mjs";
import { BLOOD_GOD_MAX, BLOOD_GOD_STEP } from "../rules/demon-god-traits.mjs";
import { hasPlagueShepherd, plagueShepherdGrant } from "../rules/plague-shepherd.mjs";
import { voiceOfGodAvailable, applyVoiceOfGod } from "./voice-of-god.mjs";
import { tempInfamyInfo, clearTempInfamy } from "../rules/temp-infamy.mjs";
import { esc } from "../helpers/utils.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { shortForRecipient } from "../rules/legion-culture.mjs";
import { NO_COMMAND_CAPABILITY } from "../rules/naga-traits.mjs";
import { COMMAND_SUPPRESSED_FLAG, commandSuppression, commandSuppressedNow, commandSuppressionExpired } from "../rules/command-suppression.mjs";
import { phantasmCoversNow, PHANTASM_COMMAND_SUCCESSES } from "../rules/phantasm-field.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

/**
 * Не принимает Командования (Безграничное Тщеславие, rules/naga-traits.mjs).
 * Прямой скан записей Конструктора, а не hasRuleFlag: commandNodesFor зовёт
 * сам источник правил «command», и спрашивать реестр правил отсюда — круг
 * (collectRules → «command» → commandNodesFor → collectRules…).
 */
export function refusesCommand(actor) {
  for (const item of actor?.items ?? []) {
    const groups = item?.flags?.["warhammer-dbc"]?.mechanics;
    if (!Array.isArray(groups)) continue;
    const grants = groups.some(g => (g.entries || []).some(
      e => e?.kind === "capability" && e.capabilityKey === NO_COMMAND_CAPABILITY));
    if (grants && isItemActive(item)) return true;
  }
  // «Ни Владыка, Ни Слуга» (Моритат) — и по имени: копия, взятая до записи в
  // паке, ключа не несёт (приёмка #581).
  return [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, "No Lord, Nor Servant"));
}

const NS = "warhammer-dbc";
export const COMMAND_LOST_FLAG = "commandLost";
const TACTIC_FLAG = "commandTactic";

/** Таланты «Особой Тактики» — ключ, подпись, документ в компендиуме talents. */
export const TACTIC_TALENTS = [
  { key: "bayonetCharge",   label: "Bayonet Charge / Штыковая Атака",          id: "HCQfzVw2s310Fn1H" },
  { key: "berserkCharge",   label: "Berserk Charge / Натиск Берсерка",         id: "a8nqCYrNqDHkyiOy" },
  { key: "coveringFire",    label: "Covering Fire / Прикрывающий Огонь",       id: "ocmHByUIN05RyPX1" },
  { key: "doubleTeam",      label: "Double Team / Гурьбой",                    id: "icosn3iRFLevn5hw" },
  { key: "friendlyFire",    label: "Friendly Fire / Дружественный Огонь",      id: "ovXPi8LjrZ2gXbew" },
  { key: "hipShooting",     label: "Hip Shooting / Стрельба от Бедра",         id: "toUoAIsEecSRpSIU" },
  { key: "leapUp",          label: "Leap Up / Вскочить",                       id: "pg3WkuWtZwFb1r0I" },
  { key: "onThisMark",      label: "On This Mark / По Этим Координатам",       id: "6dLsleG4A9dXXpda" },
  { key: "rapidReload",     label: "Rapid Reload / Быстрая Перезарядка",       id: "AeQ8R7RDHMGFtTfV" },
  { key: "targetSelection", label: "Target Selection / Выбор Целей",           id: "Y1f38xIjT8avx1iR" },
  { key: "takedown",        label: "Takedown / Вырубание",                     id: "wAnnAflzT7pZaafB" }
];

const resolve = uuid => {
  if (!uuid) return null;
  try { const d = fromUuidSync(uuid); return d?.actor ?? d ?? null; } catch { return null; }
};

const sameActor = (actor, uuid) => !!uuid && actorIdentityUuids(actor).has(uuid);

/**
 * Документы бойца под всеми его uuid — там, где могла лечь его Команда:
 * лист с боковой панели пишет в мирового актора, лист токена — в дельту.
 * Мировой первым: правка его доходит и до актора несвязанного токена, и
 * тот больше не активен — запись в дельту не нужна.
 */
function identityDocs(actor) {
  const docs = [...actorIdentityUuids(actor)].map(u => u === actor.uuid ? actor : resolve(u)).filter(Boolean);
  return [...new Set(docs)].sort((a, b) => Number(!!a.isToken) - Number(!!b.isToken));
}

/**
 * Живые документы записи списка: мировой актор НЕсвязанного токена
 * раскрывается в акторов его токенов на сцене — Состояния (Подавление, Шок)
 * и выданные Таланты живут там, а не на мировом.
 */
function liveDocsOf(uuid) {
  const doc = resolve(uuid);
  if (!doc) return [];
  if (doc.isToken || doc.prototypeToken?.actorLink !== false) return [doc];
  const tokenActors = (doc.getActiveTokens?.() ?? []).map(t => t.actor).filter(Boolean);
  return tokenActors.length ? tokenActors : [doc];
}

/** Отметка «когда отдано» — по ней Команда истекает на следующем Ходу отдающего. */
export function issueStamp(giverUuid = "") {
  const combat = game.combat;
  return { giverUuid, combatId: combat?.id ?? "", round: Number(combat?.round) || 0 };
}

/** Кто в Отряде фактически раздаёт Присутствие и чья W в эффекте 3. */
export function squadGiver(squad) {
  const posts = squad.system?.posts || {};
  const commander = resolve(posts.commander?.uuid);
  const leader = resolve(posts.leader?.uuid);
  const active = commander ?? leader;
  const willOf = (squad.system?.delegated && leader && commander) ? leader : active;
  return { active, willOf };
}

/** Лимит получателей Отряда: F.b×2 (×20 с Air of Authority) командующего; без командующего лимита нет. */
const squadCommandCap = active => active ? commandCapacity(active, "fel") : Infinity;

/** Лимит получателей источника: Отряд — squadCommandCap, командир сброда — followerCapacity (Дрессировка: P.b). */
function recipientCapacityOf(source) {
  return source?.type === "squad" ? squadCommandCap(squadGiver(source).active) : followerCapacity(source);
}

/**
 * Pack Consciousness / Сознание Стаи (Йигори): возможность на Черте.
 * hasRuleFlag здесь безопасен — он собирает правила с пустым контекстом, а
 * источник «command» ниже на пустом контексте ничего не отдаёт, так что круга
 * «сбор правил → узлы командования → сбор правил» нет.
 */
export const PACK_CAPABILITY = "command.packConsciousness";

/**
 * Стая: Отряд, где у ВСЕХ бойцов состава есть Сознание Стаи («сработавшиеся
 * друг с другом Йигори»). Командир на посту в счёт не идёт — книга прямо
 * говорит «даже без наличия Командира». W стаи — наибольшая среди бойцов.
 * @returns {?{wp:number}} null — не стая
 */
export function packOf(squad) {
  const members = Array.isArray(squad?.system?.members) ? squad.system.members : [];
  if (!members.length) return null;
  const docs = members.map(m => resolve(m.uuid));
  if (docs.some(d => !d || !hasRuleFlag(d, PACK_CAPABILITY))) return null;
  return { wp: Math.max(...docs.map(d => Number(d.system?.characteristics?.wp?.total) || 0)) };
}

/**
 * War Chant / Боевая Песнь: поёт ли командующий узла и достаёт ли песня бойца
 * на месте idx списка подчинённых («макс. W.b×2, ×20 с Air of Authority»;
 * кого брать сверх лимита — по порядку списка, как у F.b×2 Командования). Лимит
 * считается отдельно от overCapacity: это разные лимиты, и бойца сверх F.b×2
 * команды не слышат вовсе. «Слышит» (геометрию) решает стол — как у «подпевать».
 * Флаг мог лечь на мирового актора или на актора его токена — смотрим оба.
 * @returns {?{wp:number, cap:number, over:boolean}} null — не поёт
 */
function chantFor(singer, idx) {
  if (!singer) return null;
  const doc = identityDocs(singer).find(warChantSinging);
  if (!doc) return null;
  const cap = commandCapacity(doc, "wp");
  return { wp: Number(doc.system?.characteristics?.wp?.total) || 0, cap, over: idx >= cap };
}

/**
 * Боевая Песнь командующего Отряда (Командир, иначе Лидер — тот же, что раздаёт
 * Присутствие): для чипа «Песня» на листе Отряда и кнопки «Тройка» (песня даёт
 * все три эффекта, в том числе Концентрацию огня).
 * @returns {?{wp:number, cap:number, singer:string}} null — не поёт
 */
export function squadChantOf(squad) {
  const { active } = squadGiver(squad);
  const chant = chantFor(active, 0);
  return chant ? { wp: chant.wp, cap: chant.cap, singer: active.name ?? "" } : null;
}

/**
 * Лишён ли актор Командования Рисовкой (rules/command-suppression.mjs). Читает флаг прямо, без
 * реестра правил: его зовёт сам источник «command» (круга быть не должно).
 */
export function commandSuppressedActive(actor) {
  if (typeof game === "undefined") return false;
  return commandSuppressedNow(actor?.getFlag?.(NS, COMMAND_SUPPRESSED_FLAG), game.combat);
}

/** Наложить запрет Командования на цель Рисовки (метка на цели; чужую цель пишет ГМ через сокет). */
export async function suppressCommandOf(target, giver) {
  if (!target || !giver) return;
  // Уже объявленная Концентрация Огня тоже теряется: «теряют все преимущества», а не откладывают их до конца запрета.
  await updateOrRelay(target, {
    [`flags.${NS}.${COMMAND_SUPPRESSED_FLAG}`]: commandSuppression(giver.uuid, game.combat),
    [`flags.${NS}.-=focusFire`]: null
  });
}

/** Провалил ли актор тест Морали недавно: этот и следующий Раунд того же боя. */
export function commandLostActive(actor, combat = game.combat) {
  const f = actor?.getFlag?.(NS, COMMAND_LOST_FLAG);
  if (!f || !combat || f.combatId !== combat.id) return false;
  return Number(combat.round) <= Number(f.round) + 1;
}

/**
 * Узлы командования над актором: Отряды, где он в составе, и командир
 * сброда. overCapacity — боец сверх F.b×2 подчинённых командира (по порядку
 * списка — «он выбирает, кто получает»).
 */
export function commandNodesFor(actor) {
  if (!actor?.uuid || typeof game === "undefined") return [];
  // Рисовка (Талант «Рукопашных»): «цели до начала его следующего Хода теряют все преимущества
  // Командования и не могут получать новых» — пока метка цела, над целью нет ни одного узла.
  if (commandSuppressedActive(actor)) return [];
  // Безграничное Тщеславие Наги: «не может признавать ничьего авторитета и
  // получать преимущества Командования (даже от координатора)» — над ним
  // нет ни одного узла командования, значит не доходит ничего.
  if (refusesCommand(actor)) return [];
  const nodes = [];
  for (const squad of game.actors ?? []) {
    if (squad.type !== "squad") continue;
    const members = Array.isArray(squad.system?.members) ? squad.system.members : [];
    const idx = members.findIndex(m => sameActor(actor, m.uuid));
    if (idx < 0) continue;
    const { active, willOf } = squadGiver(squad);
    // F.b×2, с Air of Authority F.b×20 (rules/leadership-talents.mjs::commandCapacity).
    const cap = squadCommandCap(active);
    // Стая Йигори — только для бойца, у которого Черта есть сама (packOf
    // проверяет весь состав, включая его, но спросить дешевле с него).
    const pack = hasRuleFlag(actor, PACK_CAPABILITY) ? packOf(squad) : null;
    nodes.push({
      sourceUuid: squad.uuid,
      label: `Отряд «${squad.name}»`,
      presence: squad.system.presence ?? {},
      presenceWp: willOf?.system?.characteristics?.wp?.total ?? null,
      // Культура получателя меняет Успехи полученной Короткой Команды (rules/legion-culture.mjs).
      short: shortForRecipient(squad.system.shortCommand ?? {}, actor, { giver: active, cohesion: squad.system?.cohesion?.value }),
      detail: squad.system.detailCommand ?? {},
      moraleLost: !!members[idx].moraleLost,
      overCapacity: idx >= cap,
      pack,
      // Боевая Песнь поющего командующего (Командир, иначе Лидер) — тот же
      // «эффективный командующий», что у «подпевать» (rules/leadership-talents.mjs).
      chant: chantFor(active, idx),
      // Доктрина Императив раздающего Присутствие (task-c2d9) — машинному слуге.
      doctrina: doctrinaReaches(active, actor)
    });
  }
  const by = actor.getFlag?.(NS, "commandedBy");
  const boss = by?.uuid ? resolve(by.uuid) : null;
  const followers = Array.isArray(boss?.system?.followers) ? boss.system.followers : [];
  const fIdx = followers.findIndex(f => sameActor(actor, f.uuid));
  if (boss && fIdx >= 0) {
    const cmd = boss.system.command ?? {};
    // Дрессировка: P.b вместо F.b×2 (rules/leadership-talents.mjs::followerCapacity —
    // тот же хелпер даёт число на значке ⚑ вкладки Социум).
    const bossCap = followerCapacity(boss);
    nodes.push({
      sourceUuid: boss.uuid,
      label: boss.name,
      presence: cmd.presence ?? {},
      presenceWp: boss.system?.characteristics?.wp?.total ?? null,
      short: shortForRecipient(cmd.shortCommand ?? {}, actor, { giver: boss }),
      detail: cmd.detailCommand ?? {},
      overCapacity: fIdx >= bossCap,
      chant: chantFor(boss, fIdx),
      doctrina: doctrinaReaches(boss, actor)
    });
  }
  return nodes;
}

// Доктрина Императив (task-c2d9): Таланты Double Team и Target Selection машинному
// слуге под активным Присутствием Архимагоса — возможностями их читателей (hasAbility
// смотрит и Талант, и ключ). Без ctx: Таланты спрашиваются вне броска. Повторный
// вход (commandNodesFor сам спрашивает hasRuleFlag) — пусто, иначе круг.
let _doctrinaBusy = false;
registerRuleSource("doctrinaImperative", actor => {
  if (_doctrinaBusy || typeof game === "undefined" || !isMachineServant(actor, { infernax: true })) return [];
  _doctrinaBusy = true;
  try {
    const nodes = commandNodesFor(actor).filter(n => !n.overCapacity && doctrinaPresence(n));
    if (!nodes.length) return [];
    return [{ id: "command.doctrina.talents", label: `Доктрина Императив (${nodes[0].label}): Double Team, Target Selection`, when: {},
      effects: DOCTRINA_TALENT_KEYS.map(target => ({ kind: "grantFlag", target })) }];
  } finally { _doctrinaBusy = false; }
});

registerRuleSource("command", (actor, ctx) => {
  if (typeof game === "undefined" || !ctx || !Object.keys(ctx).length || !ctx.kind) return [];
  const nodes = commandNodesFor(actor);
  if (!nodes.length) return [];
  return commandRulesFor(actor, nodes, ctx, { commandLost: commandLostActive(actor), identityUuids: actorIdentityUuids(actor),
    extraSuccesses: phantasmCoversNow(actor, tokenDocDistance) ? PHANTASM_COMMAND_SUCCESSES : 0 });
});

/** «Храбрость» на акторе: Паника от Горения проходится сама. */
export function commandBraveryOn(actor) {
  return braveryActive(actor, commandNodesFor(actor), { commandLost: commandLostActive(actor) });
}

/** «Укрепление Морали» на акторе: сброс Подавления/Шока и в начале, и в конце Хода. */
export function commandMoraleOn(actor) {
  return moraleCommandActive(actor, commandNodesFor(actor), { commandLost: commandLostActive(actor) });
}

// ── Запись через ГМа ────────────────────────────────────────────────────────

/** Обновить документ сам, а без прав — попросить активного ГМа. */
export async function updateOrRelay(doc, update) {
  if (!doc) return;
  if (doc.isOwner) return doc.update(update);
  sendToGM("commandUpdate", { uuid: doc.uuid, update });
}

/**
 * Боевые отметки, которые игрок пишет в чужого NPC, применяя урон или атакуя: Момент
 * (momentum.mjs), Кровь Богу Крови (demon-god-traits.mjs), Варп-Нестабильность
 * (warp-instability.mjs), Ярость от проваленного Щита Презрения (warp-guard.mjs).
 * Каждое поле — только со своим видом значения; снятие флага ("-=") — только null.
 */
const isIntIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const RELAYED_COMBAT_MARKS = {
  "flags.warhammer-dbc.momentum": v => isIntIn(v, 0, 20),
  "flags.warhammer-dbc.momentumSeen": v => typeof v === "string" && v.length <= 64,
  "flags.warhammer-dbc.bloodGodKills": v => isIntIn(v, 0, BLOOD_GOD_MAX / BLOOD_GOD_STEP),
  "flags.warhammer-dbc.warpInstabHurt": v => v === true,
  "flags.warhammer-dbc.warpInstabDealt": v => v === true,
  // Волнолом (руническая вязь, core-9): метка Раунда «уже применён» на цели.
  "flags.warhammer-dbc.breakwaterRound": v => typeof v === "string" && v.length <= 64,
  // Фетиши (core-9): труп уже разобран (uuid Фетиша); откат Целебного Сала на цели (worldTime).
  "flags.warhammer-dbc.fetishHarvested": v => typeof v === "string" && v.length <= 128,
  "flags.warhammer-dbc.healingTallowUntil": v => Number.isFinite(v) && v >= 0,
  "flags.warhammer-dbc.-=momentum": v => v === null,
  "flags.warhammer-dbc.-=momentumSeen": v => v === null,
  "flags.warhammer-dbc.-=bloodGodKills": v => v === null,
  "flags.warhammer-dbc.-=warpInstabHurt": v => v === null,
  "flags.warhammer-dbc.-=warpInstabDealt": v => v === null,
  // Логис (combat/logis-phase2.mjs): Рутина и Логарифм жреца сгорели на чужом автоброске.
  "flags.warhammer-dbc.-=logisRoutine": v => v === null,
  "flags.warhammer-dbc.-=logisLogarithm": v => v === null,
  "system.inRage": v => v === true,
  // Танец Боли (hooks.mjs, .wh-char-dmg-btn в .wh-dance-of-pain): «раз в Ход» атакующему жмёт владелец цели.
  "flags.warhammer-dbc.danceOfPainThisTurn": v => v === true,
  // Острие Копья (combat/tip-of-spear.mjs): переброс, выданный Герольдом соратнику.
  "flags.warhammer-dbc.tipOfSpear": v => !!v && typeof v === "object" && typeof v.heraldUuid === "string"
    && typeof v.combatId === "string" && isIntIn(v.round, 0, 10000) && isIntIn(v.turn, 0, 1000)
};

/** Сокет: ГМ применяет правку командования (только поля Команд/флаги Морали) и боевые отметки. */
export async function applyRelayedCommandUpdate(data) {
  const doc = resolve(data.uuid);
  if (!doc) return;
  // Только поля Команд, метка Морали, СНЯТИЕ Подавления/Шока («Храбрость») и боевые
  // отметки RELAYED_COMBAT_MARKS: сокет открыт любому игроку, и шире ему давать нечего.
  const allowed = Object.entries(data.update ?? {}).every(([k, v]) =>
    /^system\.(presence|shortCommand|detailCommand|command|cohesion\.value|briefing)\b/.test(k)
    || (/^system\.conditions\.(pinned|shocked)$/.test(k) && v === false)
    || /^flags\.warhammer-dbc\.(-=)?(commandLost|commandSuppressed|focusFire|volleyFire|volleyAimUsed|combatFormation)\b/.test(k)
    || (Object.hasOwn(RELAYED_COMBAT_MARKS, k) && RELAYED_COMBAT_MARKS[k](v)));
  if (!allowed) return console.warn("Warhammer DBC | правка командования отклонена:", data.update);
  await doc.update(data.update);
}

// ── Срок Команд ─────────────────────────────────────────────────────────────

const OFF_SHORT  = p => ({ [`${p}shortCommand.active`]: false, [`${p}shortCommand.successes`]: 0 });
const OFF_DETAIL = p => ({ [`${p}detailCommand.active`]: false, [`${p}detailCommand.successes`]: 0,
                           [`${p}detailCommand.picks`]: [], [`${p}detailCommand.coverSuccesses`]: 0 });

/** Отдано этим боем и в раунде раньше текущего. */
const staleIn = (cmd, combat) => cmd?.active && cmd.combatId === combat.id && Number(cmd.round) < Number(combat.round);

/**
 * Начало Хода: Короткая/Детальная Команда того, чей Ход начался, истекают
 * («до начала следующего Хода Командира»). Брифинг (giverUuid "briefing")
 * — на смене Раунда. Зовёт ГМ из hooks.mjs.
 */
export async function expireCommandsAtTurnStart(combat) {
  const giver = combat?.combatant?.actor;
  await expireCommandSuppressions(combat, giver);
  for (const squad of game.actors ?? []) {
    if (squad.type !== "squad") continue;
    const s = squad.system.shortCommand, d = squad.system.detailCommand;
    const mine = cmd => giver && sameActor(giver, cmd?.giverUuid);
    const brief = cmd => cmd?.giverUuid === "briefing";
    const upd = {};
    if (staleIn(s, combat) && (mine(s) || brief(s))) Object.assign(upd, OFF_SHORT("system."));
    if (staleIn(d, combat) && mine(d)) Object.assign(upd, OFF_DETAIL("system."));
    if (Object.keys(upd).length) {
      if ("system.detailCommand.active" in upd) await removeTacticGrants(squad.uuid);
      await squad.update(upd);
    }
  }
  for (const doc of giver ? identityDocs(giver) : []) {
    const c = doc.system?.command;
    if (!c) continue;
    const upd = {};
    if (staleIn(c.shortCommand, combat)) Object.assign(upd, OFF_SHORT("system.command."));
    if (staleIn(c.detailCommand, combat)) Object.assign(upd, OFF_DETAIL("system.command."));
    if (Object.keys(upd).length) {
      if ("system.command.detailCommand.active" in upd) await removeTacticGrants(doc.uuid);
      await doc.update(upd);
    }
  }
}

/**
 * Запреты Командования от Рисовки гаснут «до начала его следующего Хода»: начался Ход Рисующегося
 * (и Раунд позже наложения) — метка снимается со всех участников боя и токенов его сцены.
 */
async function expireCommandSuppressions(combat, giver) {
  for (const a of suppressionHolders(combat)) {
    const flag = a.getFlag?.(NS, COMMAND_SUPPRESSED_FLAG);
    if (!flag) continue;
    if (commandSuppressionExpired(flag, { combat, isGiver: uuid => !!giver && sameActor(giver, uuid) })) {
      await updateOrRelay(a, { [`flags.${NS}.-=${COMMAND_SUPPRESSED_FLAG}`]: null });
    }
  }
}

/** Бойцы боя и актёры токенов его сцены: на любом из них могла лечь метка Рисовки. */
function suppressionHolders(combat) {
  const out = new Map();
  const add = a => { if (a?.uuid) out.set(a.uuid, a); };
  for (const c of combat?.combatants ?? []) add(c.actor);
  for (const t of combat?.scene?.tokens ?? []) add(t.actor);
  return [...out.values()];
}

/** Конец боя: Присутствие («до конца боя») и всё отданное гаснут, метки Морали снимаются. */
export async function clearCommandsOnCombatEnd(combat) {
  // Все uuid бойцов: в Отряде мировой актор, в бою — актор несвязанного токена.
  const inCombat = new Set([...(combat?.combatants ?? [])].flatMap(c => [...actorIdentityUuids(c.actor)]));
  const touches = squad => {
    const p = squad.system.posts || {};
    return [p.leader?.uuid, p.commander?.uuid, p.coordinator?.uuid, ...(squad.system.members || []).map(m => m.uuid)]
      .some(u => inCombat.has(u));
  };
  for (const squad of game.actors ?? []) {
    if (squad.type !== "squad" || !touches(squad)) continue;
    await removeTacticGrants(squad.uuid);
    await squad.update({ "system.presence.active": false, ...OFF_SHORT("system."), ...OFF_DETAIL("system.") });
  }
  for (const c of combat?.combatants ?? []) {
    const a = c.actor;
    if (!a) continue;
    for (const doc of identityDocs(a)) {
      if (!anyActive(doc.system?.command)) continue;
      await removeTacticGrants(doc.uuid);
      await doc.update({ "system.command.presence.active": false, ...OFF_SHORT("system.command."), ...OFF_DETAIL("system.command.") });
    }
    if (a.getFlag?.(NS, COMMAND_LOST_FLAG)) await a.unsetFlag(NS, COMMAND_LOST_FLAG);
  }
  // Запрет Командования от Рисовки живёт до начала Хода Рисующегося — с концом боя гаснет в любом случае.
  for (const a of suppressionHolders(combat)) {
    if (a.getFlag?.(NS, COMMAND_SUPPRESSED_FLAG)) await updateOrRelay(a, { [`flags.${NS}.-=${COMMAND_SUPPRESSED_FLAG}`]: null });
  }
}

// ── Командиры бойца ─────────────────────────────────────────────────────────

/**
 * Командиры над бойцом (core-14 п.9, Intimidate «поднять подчинённого»):
 * командующий каждого Отряда, где он в составе (Командир, иначе Лидер), и
 * командир сброда (flags.commandedBy). Сам себе — не командир.
 */
export function commandersOf(actor) {
  if (!actor?.uuid || typeof game === "undefined") return [];
  const out = [];
  const add = doc => { if (doc && !sameActor(doc, actor.uuid) && !out.some(d => d.uuid === doc.uuid)) out.push(doc); };
  for (const squad of game.actors ?? []) {
    if (squad.type !== "squad") continue;
    const members = Array.isArray(squad.system?.members) ? squad.system.members : [];
    if (members.some(m => sameActor(actor, m.uuid))) add(squadGiver(squad).active);
  }
  const by = actor.getFlag?.(NS, "commandedBy");
  const boss = by?.uuid ? resolve(by.uuid) : null;
  const followers = Array.isArray(boss?.system?.followers) ? boss.system.followers : [];
  if (boss && followers.some(f => sameActor(actor, f.uuid))) add(boss);
  return out;
}

// ── Подчинённые узла ────────────────────────────────────────────────────────

/**
 * Подчинённые-документы источника (Отряда или командира сброда), до кого доходят Команды.
 * capped — только внутри лимита получателей (первые F.b×2 по порядку списка,
 * тот же отсчёт, что у overCapacity узла): массовые побочки Команды («Храбрость»,
 * «Особая Тактика») достаются выбранным F.b×2, а не всему составу.
 */
export function subordinatesOf(source, { moraleOnly = false, capped = false } = {}) {
  const entries = source?.type === "squad"
    ? (source.system.members || []).map(m => ({ uuid: m.uuid, moraleLost: !!m.moraleLost }))
    : (source?.system?.followers || []).map(f => ({ uuid: f.uuid, moraleLost: false }));
  const list = capped ? entries.slice(0, recipientCapacityOf(source)) : entries;
  return list.flatMap(e => liveDocsOf(e.uuid).map(doc => ({ e, doc }))).filter(({ e, doc }) => {
    if (!doc) return false;
    // Демон под Владычеством этого командира — подчинённый, пока срок не вышел (стр. 394).
    if (dominionLapsedFor(doc, source?.uuid, globalThis.game?.time?.worldTime ?? 0)) return false;
    const reach = commandReachFor(doc.type, "", doc, { moraleLost: e.moraleLost || commandLostActive(doc) });
    if (reach.commands) return true;
    return moraleOnly && reach.moraleLost && !reach.blockedBy && doc.type !== "horde";
  }).map(({ doc }) => doc);
}

/**
 * «Храбрость»: подчинённые сразу выходят из Подавления и Шока — внутри лимита
 * получателей. capped:false — для Полевой Казни («все остальные подчинённые»,
 * лимита Командования у неё нет).
 */
export async function applyBraveryNow(source, { capped = true } = {}) {
  const freed = [];
  for (const doc of subordinatesOf(source, { moraleOnly: true, capped })) {
    const c = doc.system?.conditions ?? {};
    const upd = {};
    if (c.pinned)  upd["system.conditions.pinned"] = false;
    if (c.shocked) upd["system.conditions.shocked"] = false;
    if (!Object.keys(upd).length) continue;
    await updateOrRelay(doc, upd);
    freed.push(doc.name);
  }
  return freed;
}

/** «Особая Тактика»: выдать Талант подчинённым (внутри лимита получателей) на срок Команды. */
export async function grantTacticTalent(source, key, { onlyUuids = null } = {}) {
  const def = TACTIC_TALENTS.find(t => t.key === key);
  if (!def) return [];
  const talent = await fromUuid(`Compendium.warhammer-dbc.talents.Item.${def.id}`).catch(() => null);
  if (!talent) { ui.notifications?.warn(`Талант «${def.label}» не найден в компендиуме.`); return []; }
  const stamp = issueStamp();
  const given = [], foreign = [];
  for (const doc of subordinatesOf(source, { capped: true })) {
    if (onlyUuids && !onlyUuids.includes(doc.uuid)) continue;
    if (doc.items?.some(i => i.type === "talent" && i.name === talent.name)) continue;
    // Бойцом владеет другой игрок — Талант выдаёт ГМ (applySquadWriteRelay, QA 27.12).
    if (!doc.isOwner) { foreign.push(doc); continue; }
    const data = talent.toObject();
    delete data._id;
    data.flags = { ...(data.flags ?? {}), [NS]: { ...(data.flags?.[NS] ?? {}),
      [TACTIC_FLAG]: { source: source.uuid },
      ...(stamp.combatId ? { tempGrant: { unit: "round", combatId: stamp.combatId, expiresAtRound: stamp.round + 1, label: `${talent.name} (Особая Тактика)` } } : {})
    } };
    await doc.createEmbeddedDocuments("Item", [data]);
    given.push(doc.name);
  }
  if (foreign.length && await relaySquadWrite(source, "tacticGrant", { key, memberUuids: foreign.map(d => d.uuid) },
    `Особая Тактика «${def.label}» — ${foreign.map(d => d.name).join(", ")}`)) given.push(...foreign.map(d => d.name));
  return given;
}

/** Снять Таланты «Особой Тактики», выданные этим источником. */
export async function removeTacticGrants(sourceUuid, { onlyUuids = null } = {}) {
  const source = resolve(sourceUuid);
  const list = source?.type === "squad"
    ? (source.system.members || []).map(m => m.uuid)
    : (source?.system?.followers || []).map(f => f.uuid);
  const foreign = [];
  for (const doc of list.flatMap(liveDocsOf)) {
    if (!doc || (onlyUuids && !onlyUuids.includes(doc.uuid))) continue;
    const ids = (doc.items ?? []).filter(i => i.flags?.[NS]?.[TACTIC_FLAG]?.source === sourceUuid).map(i => i.id);
    if (!ids.length) continue;
    if (doc.isOwner) await doc.deleteEmbeddedDocuments("Item", ids);
    else foreign.push(doc);
  }
  if (foreign.length && source) await relaySquadWrite(source, "tacticRemove", { memberUuids: foreign.map(d => d.uuid) },
    `Особая Тактика снята не у всех — ${foreign.map(d => d.name).join(", ")}`);
}

/**
 * Чумной Пастырь: аблативные Раны одному подчинённому (Нургл), не складываясь с прошлой Командой.
 * @returns {Promise<boolean>} записано (своим клиентом или ушло ГМу)
 */
export async function applyPlagueShepherdTo(source, doc, sux, commanderUuid) {
  if (!doc.isOwner) return relaySquadWrite(source, "plague", { memberUuid: doc.uuid, sux, commanderUuid },
    `Чумной Пастырь — ${doc.name}`);
  const prev = Number(doc.getFlag(NS, "plagueShepherdAblative")) || 0;
  const { newAblative, newAblativeMax, contribution } = plagueShepherdGrant(doc.system, prev, sux);
  // ablativeMax двигается вместе с ablative — иначе клэмп prepareCharacterDerived стёр бы грант.
  await doc.update({ "system.wounds.ablative": newAblative, "system.wounds.ablativeMax": newAblativeMax,
    [`flags.${NS}.plagueShepherdAblative`]: contribution });
  return true;
}

// ── Запись за Отряд в бойцов другого игрока (QA 27.12) ─────────────────────

/**
 * Боец другого игрока: просьба к ГМу (сокет squadWrite → applySquadWriteRelay). Без ГМа в игре — строка в чат,
 * а не молчание. @returns {Promise<boolean>} ушло ГМу
 */
export async function relaySquadWrite(source, op, data, what) {
  if (!game.users?.activeGM) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: source }),
      content: `<div class="wh-roll-result sq-chat"><div class="roll-threshold">${esc(what)}: бойцом владеет другой игрок, а МИ нет в игре — записать некому, решает стол.</div></div>` });
    return false;
  }
  sendToGM("squadWrite", { ...data, op, sourceUuid: source.uuid });
  return true;
}

const isIntUpTo = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi;
const uuidList = v => Array.isArray(v) && v.length <= 100 && v.every(u => typeof u === "string") ? v : null;

/**
 * Сокет у ГМа: просящий владеет источником (Отряд или командующий); боец — подчинённый этого источника
 * (Лидер — для Сплотить); остальное ГМ проверяет и считает сам.
 */
export async function applySquadWriteRelay(data, requester) {
  const source = resolve(data?.sourceUuid);
  const deny = why => console.warn(`Warhammer DBC | запись за Отряд отклонена (${data?.op}): ${why}`);
  if (!source) return deny("нет источника");
  // Снятие Тактики безопасно (только Таланты с меткой этого источника) и приходит от командира или запугивающего
  // (handleMoraleFailure) — ему хватает входной проверки сокета «просящий играет».
  if (data.op !== "tacticRemove" && requester && !requester.isGM && !source.testUserPermission?.(requester, "OWNER"))
    return deny("просящий не владеет Отрядом");
  const subs = () => subordinatesOf(source);
  switch (data.op) {
    case "tacticGrant": {
      const only = uuidList(data.memberUuids);
      if (!only || !TACTIC_TALENTS.some(t => t.key === data.key)) return deny("неверная тактика");
      return grantTacticTalent(source, data.key, { onlyUuids: only });
    }
    case "tacticRemove": {
      const only = uuidList(data.memberUuids);
      return only ? removeTacticGrants(source.uuid, { onlyUuids: only }) : deny("неверный список");
    }
    case "rally": {
      const leader = resolve(data.memberUuid);
      if (source.type !== "squad" || !leader || !sameActor(leader, source.system.posts?.leader?.uuid)) return deny("не Лидер этого Отряда");
      const { canSpendReaction, spendReaction } = await import("./action-economy.mjs");
      if (!canSpendReaction(leader, { physical: false })) return deny("у Лидера нет Реакции");
      return spendReaction(leader, { physical: false });
    }
    case "plague": {
      const doc = subs().find(d => d.uuid === data.memberUuid);
      const commander = resolve(data.commanderUuid);
      const posted = source.type === "squad" && Object.values(source.system.posts ?? {}).some(p => sameActor(commander, p?.uuid));
      if (!doc || doc.system?.patronGod !== "nurgle") return deny("не подчинённый Нургла");
      if (!commander || !posted || !hasPlagueShepherd(commander) || !isIntUpTo(data.sux, 30)) return deny("нет Чумного Пастыря");
      return applyPlagueShepherdTo(source, doc, data.sux, data.commanderUuid);
    }
    case "voiceGrant":
    case "voiceClear": {
      // Глас Божий: получатель — структурный получатель Личной Команды этого Отряда.
      const doc = resolve(data.memberUuid);
      if (source.type !== "squad" || !doc || !sameActor(doc, source.system.shortCommand?.recipientUuid)) return deny("не получатель Личной Команды");
      if (data.op === "voiceClear")
        return tempInfamyInfo(doc)?.source === "Voice of God / Глас Божий" ? clearTempInfamy(doc) : undefined;
      const commander = resolve(data.commanderUuid);
      // Отдаёт Командир или Лидер (Координатор только советует — как на листе Отряда).
      const posts = source.system.posts ?? {};
      if (!commander || !(sameActor(commander, posts.commander?.uuid) || sameActor(commander, posts.leader?.uuid)))
        return deny("не Командир и не Лидер Отряда");
      if (!voiceOfGodAvailable(commander, source.system.risk)) return deny("Глас Божий исчерпан");
      return applyVoiceOfGod(commander, doc);
    }
    default: return deny("неизвестное действие");
  }
}

// ── Мораль ──────────────────────────────────────────────────────────────────

/** Отряды, где актор раздаёт Команды как Командир или Лидер (не Координатор). */
function squadsCommandedBy(actor) {
  return (game.actors ?? []).filter(sq => {
    if (sq.type !== "squad") return false;
    const p = sq.system.posts || {};
    if (sameActor(actor, p.commander?.uuid)) return true;
    // Лидер: сам командует без Командира или делегировал ему авторитет.
    return sameActor(actor, p.leader?.uuid) && (!p.commander?.uuid || sq.system.delegated);
  });
}

const anyActive = c => !!(c?.presence?.active || c?.shortCommand?.active || c?.detailCommand?.active);

/**
 * Провален тест Морали. Подчинённый теряет преимущества Командования на
 * этот и следующий Раунд; Командир/Лидер — теряет все отданные Команды у
 * всех своих подчинённых (Координатор — нет). Карточка с кнопкой «Скрыть
 * трусость» хранит снимок отданного, чтобы вернуть его при успехе.
 *
 * Возвращает «откат» (revertMoraleFailure): провал, который потом отменили
 * (бесплатный переброс Демона, «Вера в прошлое» у теста Страха), не должен
 * оставлять после себя потерянное Командование. null — терять было нечего.
 */
export async function handleMoraleFailure(actor) {
  if (!actor || typeof game === "undefined") return null;
  const undo = { actorUuid: actor.uuid, lostSet: false, prevLost: null, entries: [], messageId: "" };
  if (commandNodesFor(actor).length) {
    const combat = game.combat;
    undo.lostSet = true;
    undo.prevLost = actor.getFlag?.(NS, COMMAND_LOST_FLAG) ?? null;
    await updateOrRelay(actor, { [`flags.${NS}.${COMMAND_LOST_FLAG}`]: { combatId: combat?.id ?? "", round: Number(combat?.round) || 0 } });
  }

  const snapshot = [];
  for (const sq of squadsCommandedBy(actor)) {
    const s = sq.system;
    if (!anyActive({ presence: s.presence, shortCommand: s.shortCommand, detailCommand: s.detailCommand })) continue;
    snapshot.push({ uuid: sq.uuid, prefix: "system.", data: foundry.utils.deepClone({
      presence: s.presence, shortCommand: s.shortCommand, detailCommand: s.detailCommand }) });
    await removeTacticGrants(sq.uuid);
    await updateOrRelay(sq, { "system.presence.active": false, ...OFF_SHORT("system."), ...OFF_DETAIL("system.") });
  }
  for (const doc of identityDocs(actor)) {
    if (!anyActive(doc.system?.command)) continue;
    snapshot.push({ uuid: doc.uuid, prefix: "system.command.", data: foundry.utils.deepClone(doc.system.command) });
    await removeTacticGrants(doc.uuid);
    await updateOrRelay(doc, { "system.command.presence.active": false, ...OFF_SHORT("system.command."), ...OFF_DETAIL("system.command.") });
  }
  undo.entries = snapshot;
  if (!snapshot.length) return undo.lostSet ? undo : null;

  const msg = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: { [NS]: { commandSnapshot: { actorUuid: actor.uuid, entries: snapshot } } },
    content: `<div class="wh-roll-result sq-chat">
      <div class="roll-header">Командир дрогнул — ${esc(actor.name)}</div>
      <div class="roll-threshold">Провален тест Морали: подчинённые, заметившие это, теряют Присутствие и отданные Команды.</div>
      <div class="sq-chat-note">Скрыть трусость, выдав её за тактический манёвр (МИ может запретить или дать штраф, если трусость слишком явная):</div>
      <div class="roll-defense-btns">
        <button type="button" class="wh-cmd-conceal" data-skill="charm">Charm(F)+0</button>
        <button type="button" class="wh-cmd-conceal" data-skill="deceive">Deceive(F)+0</button>
      </div></div>`
  });
  undo.messageId = msg?.id ?? "";
  return undo;
}

/**
 * Вернуть отданное по снимку. Талант «Особой Тактики» провал снимал вместе с
 * Командой (removeTacticGrants) — возвращённая Детальная Команда выдаёт его
 * заново, иначе Команда числилась бы, а Таланта у подчинённых не было.
 */
async function restoreCommandSnapshot(entries) {
  for (const e of entries ?? []) {
    const doc = resolve(e.uuid);
    if (!doc) continue;
    const flat = foundry.utils.flattenObject({ presence: e.data.presence, shortCommand: e.data.shortCommand, detailCommand: e.data.detailCommand });
    const upd = Object.fromEntries(Object.entries(flat).map(([k, v]) => [`${e.prefix}${k}`, v]));
    await updateOrRelay(doc, upd);
    const tactic = e.data.detailCommand?.active ? e.data.detailCommand?.tactic : "";
    if (tactic) await grantTacticTalent(doc, tactic);
  }
}

/** Отменить последствия провала Морали, записанные handleMoraleFailure. */
export async function revertMoraleFailure(undo) {
  if (!undo || typeof game === "undefined") return;
  const actor = resolve(undo.actorUuid);
  if (actor && undo.lostSet) {
    await updateOrRelay(actor, undo.prevLost
      ? { [`flags.${NS}.${COMMAND_LOST_FLAG}`]: undo.prevLost }
      : { [`flags.${NS}.-=${COMMAND_LOST_FLAG}`]: null });
  }
  await restoreCommandSnapshot(undo.entries);
  // Карточка «Командир дрогнул» больше неправда — её кнопка «Скрыть
  // трусость» вернула бы Команды второй раз.
  const msg = undo.messageId ? game.messages?.get(undo.messageId) : null;
  if (msg?.isOwner) await msg.delete();
}

/** Кнопка «Скрыть трусость»: тест Charm/Deceive(F)+0, успех возвращает Команды. */
export async function concealCowardice(message, skill) {
  const snap = message?.getFlag?.(NS, "commandSnapshot");
  const actor = resolve(snap?.actorUuid);
  if (!actor) return;
  if (!actor.isOwner) return ui.notifications?.warn("Скрыть трусость может только владелец командира.");
  if (snap.used) return ui.notifications?.info("Попытка уже сделана.");
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const base = Number(actor.system?.skills?.[skill]?.total) || 0;
  const mods = collectTestMods(actor, { kind: "skill", skill, char: "fel" });
  const threshold = base + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, threshold).success;
  if (ok) await restoreCommandSnapshot(snap.entries);
  if (message.isOwner) await message.setFlag(NS, "commandSnapshot", { ...snap, used: true });
  const label = skill === "charm" ? "Charm" : "Deceive";
  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
    content: `<div class="wh-roll-result sq-chat">
      <div class="roll-header">Скрыть трусость — ${esc(actor.name)}</div>
      <div class="roll-threshold">${label}(F)+0: Порог <b>${threshold}</b>${mods.parts.length ? ` (${esc(mods.parts.join(", "))})` : ""} → бросок <b>${roll.total}</b></div>
      <div class="roll-outcome"><span class="${ok ? "roll-success" : "roll-failure"}">${ok
        ? "Успех — подчинённые приняли это за манёвр, Команды сохранены"
        : "Провал — трусость замечена, Командование потеряно"}</span></div></div>`
  }));
}

// ── Эффекты, которые нужно «пощупать» в бою ────────────────────────────────

/** Узел, давший актору эффект Детальной Команды или Присутствия (presence:<key>). */
export function commandEffectOn(actor, key) {
  return commandEffectNode(actor, commandNodesFor(actor), key, { commandLost: commandLostActive(actor) });
}

/**
 * Подчинённые-соседи по тому же узлу (Отряду/командиру) — документы. Только
 * внутри лимита получателей F.b×2 (×20 с Air of Authority): Синхронный Натиск
 * и Прикрытие работают между теми, до кого Команда реально дошла.
 */
export function nodeMatesOf(actor, node) {
  if (!node?.sourceUuid) return [];
  const source = resolve(node.sourceUuid);
  const me = actorIdentityUuids(actor);
  return subordinatesOf(source, { capped: true }).filter(d => !me.has(d.uuid));
}

const tokenOf = actor => actor?.getActiveTokens?.(false)?.[0]?.document ?? actor?.token ?? null;

/**
 * После атаки подчинённого (combat/attack.mjs):
 *  - Синхронный Натиск: рукопашная, в базовом контакте с соратником — кнопка
 *    Давления свободным действием, +10 за каждого соратника в контакте;
 *  - Залповый Огонь: стрелковая (не метательная) атака по цели считается;
 *    на третьем и каждом следующем третьем стрелке — тест Подавления цели
 *    +20, −5 за каждые дополнительные три.
 */
export async function afterSubordinateAttack(actor, { isMelee, isThrown, defenderActor } = {}) {
  if (typeof game === "undefined" || !actor) return;
  if (isMelee) {
    const node = commandEffectOn(actor, "assault");
    if (!node) return;
    const me = tokenOf(actor);
    const { friendlyContactTokenDocs } = await import("./free-attack.mjs");
    const mates = new Set(nodeMatesOf(actor, node).map(d => d.uuid));
    const allies = me ? friendlyContactTokenDocs(me).filter(t => mates.has(t.actor?.uuid)).length : 0;
    if (!allies) return;
    // Стая Йигори удваивает любые бонусы Командования (Сознание Стаи).
    const bonus = syncAssaultBonus(allies) * (node.pack ? 2 : 1);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result sq-chat"><div class="roll-header">Синхронный Натиск — ${esc(actor.name)}</div>
        <div class="roll-threshold">Соратников в базовом контакте: <b>${allies}</b> — Давление свободным действием, +${bonus}.</div>
        <div class="roll-defense-btns"><button type="button" class="wh-cmd-sync-press" data-actor-uuid="${actor.uuid}" data-bonus="${bonus}">Давление (+${bonus})</button></div></div>`
    });
    return;
  }
  if (isThrown || !defenderActor) return;
  const node = commandEffectOn(actor, "volley");
  if (!node) return;
  const combat = game.combat;
  const key = node.sourceUuid || node.label;
  const prev = defenderActor.getFlag?.(NS, "volleyFire");
  const same = prev && prev.combatId === (combat?.id ?? "") && prev.round === (Number(combat?.round) || 0) && prev.source === key;
  const shooters = new Set(same ? prev.shooters : []);
  shooters.add(actor.uuid);
  await updateOrRelay(defenderActor, { [`flags.${NS}.volleyFire`]: {
    combatId: combat?.id ?? "", round: Number(combat?.round) || 0, source: key, shooters: [...shooters] } });
  const n = shooters.size;
  if (n % 3 !== 0) return;
  const mod = volleySuppressionMod(n);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result sq-chat"><div class="roll-header">Залповый Огонь — ${esc(defenderActor.name)}</div>
      <div class="roll-threshold">По цели стреляли подчинённые: <b>${n}</b> — тест Подавления +${mod}.</div>
      <div class="roll-defense-btns"><button class="wh-suppression-test-btn" type="button" data-test-mod="${mod}">Тест Подавления (+${mod})</button></div></div>`
  });
}

/**
 * «Залповый Огонь»: доп. полудействие в Ход — только на Прицеливание из
 * стрелкового (не метательного) оружия. Раз в Ход подчинённого.
 * @returns {boolean} доступно ли сейчас (не тратит)
 */
export function volleyAimAvailable(actor) {
  if (!commandEffectOn(actor, "volley")) return false;
  const hasGun = (actor.items ?? []).some(i => i.type === "weapon"
    && !["melee", "thrown"].includes(String(i.system?.weaponClass ?? i.system?.class ?? "")));
  if (!hasGun) return false;
  const used = actor.getFlag?.(NS, "volleyAimUsed");
  const combat = game.combat;
  return !(used && used.combatId === combat?.id && used.round === combat?.round && used.turn === combat?.turn);
}

export async function markVolleyAimUsed(actor) {
  const combat = game.combat;
  await updateOrRelay(actor, { [`flags.${NS}.volleyAimUsed`]: {
    combatId: combat?.id ?? "", round: combat?.round ?? 0, turn: combat?.turn ?? 0 } });
}

/**
 * «Прикрытие»: нет своей Реакции на Избегание — берётся Реакция соратника по
 * тому же узлу в пределах 3 м («с их разрешения» — стол вправе отменить,
 * имя одолжившего пишется в чат). @returns {Promise<?Actor>} одолживший
 *
 * dodge:true — Уклонение: Сознание Стаи (Йигори) даёт ту же Реакцию члена
 * стаи в 3 м и без «Прикрытия» («могут использовать для Уклонений Реакции
 * других членов стаи в пределах 3м (с их разрешения), если исчерпали свои»).
 */
/** Узел «Прикрытия»/Сознания Стаи и соратники в 3 м с Реакцией на Избегание — общий отбор клиента и ГМа. */
async function coverReactionCandidates(actor, { dodge = false, unseen = false } = {}) {
  const node = commandEffectOn(actor, "cover")
    ?? (dodge ? commandNodesFor(actor).find(n => n.pack && !n.overCapacity) ?? null : null);
  const me = node ? tokenOf(actor) : null;
  if (!node || (!me && !unseen)) return { node: null, mates: [] };
  const { tokenDistance } = await import("./facing.mjs");
  const { canSpendReaction } = await import("./action-economy.mjs");
  const mates = nodeMatesOf(actor, node).filter(mate => {
    const t = tokenOf(mate);
    const d = me && t ? tokenDistance(me, t) : null;
    return (d != null ? d <= 3 : unseen) && canSpendReaction(mate, { forDefense: true });
  });
  return { node, mates };
}

export async function borrowCoverReaction(actor, { dodge = false } = {}) {
  const { node, mates } = await coverReactionCandidates(actor, { dodge });
  if (!node) return null;
  const { spendReaction } = await import("./action-economy.mjs");
  // Свои товарищи первыми: их Реакция списывается сразу и разойтись с ГМом не может.
  for (const mate of [...mates.filter(m => m.isOwner), ...mates.filter(m => !m.isOwner)]) {
    // Товарищем владеет другой игрок — Реакцию списывает ГМ (applyRelayedCoverReaction, QA 27.12):
    // прямая запись чужого актора отбивается «lacks permission». Без ГМа в игре списать некому — не берём.
    if (!mate.isOwner) {
      if (!game.users?.activeGM) continue;
      sendToGM("coverReaction", { actorUuid: actor.uuid, mateUuid: mate.uuid, dodge: !!dodge });
    } else if (!await spendReaction(mate, { forDefense: true })) continue;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result sq-chat"><div class="roll-threshold">${node.pack && !node.detail?.picks?.includes?.("cover") ? "Сознание Стаи" : "Прикрытие"}: <b>${esc(mate.name)}</b> отдаёт свою Реакцию — ${esc(actor.name)} избегает атаки.</div></div>`
    });
    return mate;
  }
  return null;
}

/**
 * Сокет у ГМа: Реакция товарища по «Прикрытию» (Уклонение/Парирование игрока, товарищем он не владеет).
 * Списывает только Реакцию на Избегание и только того, кого отбор (узел, 3 м, Реакция есть) даёт и у ГМа;
 * просящий должен владеть защищающимся.
 */
export async function applyRelayedCoverReaction(data, requester) {
  const actor = resolve(data?.actorUuid);
  if (!actor) return;
  if (requester && !requester.isGM && !actor.testUserPermission?.(requester, "OWNER"))
    return console.warn("Warhammer DBC | Прикрытие отклонено: просящий не владеет защищающимся");
  // МИ смотрит другую сцену: токенов бойцов у него нет, 3 м уже отмерил клиент игрока — верим названному товарищу.
  const unseen = !tokenOf(actor);
  const { mates } = await coverReactionCandidates(actor, { dodge: !!data.dodge, unseen });
  // Названный товарищ уже без Реакции (одновременные Уклонения) — другой подходящий; никого — стол узнаёт из чата.
  const named = resolve(data.mateUuid);
  const mate = mates.find(m => m.uuid === data.mateUuid) ?? (unseen ? undefined : mates[0]);
  const say = text => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result sq-chat"><div class="roll-threshold">${text}</div></div>` });
  if (!mate) return say(`Прикрытие не состоялось: у ${esc(named?.name ?? "товарища")} нет Реакции (или он дальше 3 м) — ${esc(actor.name)} Избегает без Реакции, решает стол.`);
  const { spendReaction } = await import("./action-economy.mjs");
  await spendReaction(mate, { forDefense: true });
  if (mate.uuid !== data.mateUuid) await say(`Прикрытие: Реакцию вместо ${esc(named?.name ?? "товарища")} отдаёт <b>${esc(mate.name)}</b>.`);
}

/** «Прикрытие»: Парирование против врага на 1 Размер крупнее, чем обычно. */
export function coverParrySizeSteps(actor) {
  return commandEffectOn(actor, "cover") ? 1 : 0;
}

/**
 * Концентрация огня (Присутствие, эффект 2): выделенные подчинённые тройками
 * по одинаковому оружию; атакует тот, у кого меньше BS/WS. Метка focusFire
 * на атакующем: следующая атака этим оружием — +2 куба урона, −20 Избеганию.
 */
export async function declareFocusFire() {
  const actors = (canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
  const ok = actors.filter(a => commandEffectOn(a, "presence:focus"));
  if (ok.length < 3)
    return ui.notifications?.warn("Концентрация огня: выделите на сцене трёх подчинённых под Присутствием «Концентрация огня».");
  const weaponsOf = a => (a.items ?? []).filter(i => i.type === "weapon").map(i => i.name);
  const trioBase = ok.slice(0, 3);
  const common = weaponsOf(trioBase[0]).filter(n => trioBase.slice(1).every(a => weaponsOf(a).includes(n)));
  if (!common.length) return ui.notifications?.warn("У троих нет одинакового оружия.");
  const weaponName = common[0];
  const item = trioBase[0].items.find(i => i.name === weaponName);
  const melee = String(item?.system?.weaponClass ?? item?.system?.class ?? "") === "melee";
  const skillOf = a => Number(a.system?.characteristics?.[melee ? "ws" : "bs"]?.total) || 0;
  const trio = [...trioBase].sort((a, b) => skillOf(a) - skillOf(b));
  const shooter = trio[0];
  await updateOrRelay(shooter, { [`flags.${NS}.focusFire`]: { weaponName, with: trio.map(a => a.name) } });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: shooter }),
    content: `<div class="wh-roll-result sq-chat"><div class="roll-header">Концентрация огня</div>
      <div class="roll-threshold">${esc(trio.map(a => a.name).join(", "))} — одна атака «${esc(weaponName)}» от <b>${esc(shooter.name)}</b> (наименьший ${melee ? "WS" : "BS"}) в самый поздний из их ходов Инициативы.</div>
      <div class="sq-chat-note">Попадания: −20 на все тесты Избегания и +2 куба урона — учтётся в атаке само. Двое других в этот Раунд этим оружием не атакуют.</div></div>`
  });
  return shooter;
}

/**
 * Контроль разума над бойцом Отряда (или его Командиром): и сам, и видевшие
 * сослуживцы — тест W+0 ± Слаженность, провал снимает преимущества
 * Командования (метка commandLost). Кнопки в чате — кто видел, решает стол.
 */
export async function offerMindControlTests(controlled) {
  if (typeof game === "undefined" || !controlled) return;
  const squads = (game.actors ?? []).filter(sq => sq.type === "squad" && (
    (sq.system.members || []).some(m => sameActor(controlled, m.uuid))
    || Object.values(sq.system.posts || {}).some(p => sameActor(controlled, p?.uuid))));
  for (const sq of squads) {
    const p = sq.system.posts || {};
    const uuids = [...new Set([controlled.uuid, p.leader?.uuid, p.commander?.uuid, p.coordinator?.uuid,
      ...(sq.system.members || []).map(m => m.uuid)].filter(Boolean))];
    const buttons = uuids.map(u => resolve(u)).filter(Boolean).map(a =>
      `<button type="button" class="wh-cmd-mindcontrol" data-actor-uuid="${a.uuid}" data-squad-uuid="${sq.uuid}">${esc(a.name)}</button>`).join("");
    const coh = Number(sq.system.cohesion?.value) || 0;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: controlled }),
      content: `<div class="wh-roll-result sq-chat"><div class="roll-header">Контроль разума в отряде «${esc(sq.name)}»</div>
        <div class="roll-threshold">${esc(controlled.name)} действует под чужим контролем. Сам он и видевшие это сослуживцы — тест W+0 ${coh >= 0 ? "+" : ""}${coh} (Слаженность), провал — потеря преимуществ Командования.</div>
        <div class="roll-defense-btns">${buttons}</div></div>`
    });
  }
}

/** Кнопка теста W ± Слаженность (контроль разума). */
export async function rollMindControlTest(actor, squad) {
  if (!actor) return;
  const { collectTestMods } = await import("../rules/roll-mods.mjs");
  const wp = Number(actor.system?.characteristics?.wp?.total) || 0;
  const coh = Number(squad?.system?.cohesion?.value) || 0;
  const mods = collectTestMods(actor, { kind: "skill", char: "wp" });
  const threshold = wp + coh + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, threshold).success;
  if (!ok) {
    const combat = game.combat;
    await updateOrRelay(actor, { [`flags.${NS}.${COMMAND_LOST_FLAG}`]: { combatId: combat?.id ?? "", round: Number(combat?.round) || 0 } });
  }
  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
    content: `<div class="wh-roll-result sq-chat"><div class="roll-header">Контроль разума — ${esc(actor.name)}</div>
      <div class="roll-threshold">W ${wp} ${coh >= 0 ? "+" : ""}${coh} (Слаженность)${mods.parts.length ? `, ${esc(mods.parts.join(", "))}` : ""} → Порог <b>${threshold}</b>, бросок <b>${roll.total}</b></div>
      <div class="roll-outcome"><span class="${ok ? "roll-success" : "roll-failure"}">${ok
        ? "Успех — доверие к отряду выдержало" : "Провал — преимущества Командования потеряны (этот и следующий Раунд)"}</span></div></div>`
  }));
  return ok;
}
