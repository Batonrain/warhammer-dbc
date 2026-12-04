// module/combat/tempormortis.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Темпормортис (core стр. 256) — обвязка Foundry. Правила и допущения —
//  rules/tempormortis.mjs.
//
//  • Карточка атаки (attack.mjs → attack-card.mjs::tempormortisSection): цель
//    держит Темпормортис с зарядом, атака рукопашная или стрелок в базовом
//    контакте — кнопка «⏳ Темпормортис». Жмёт держащий: −1 заряд, на держащем
//    удержание атакующего до конца своего следующего Хода.
//  • Пока удержание живо: атакующий не тратит ОД (action-economy.mjs::
//    canSpendActionPoints — «действия отложены»), не делает Свободных Атак
//    (free-attack.mjs), Избегания −10 (источник правил tempormortis, sources.mjs).
//    Реакции-Избегания ему остаются — книга штрафует их, а не запрещает.
//  • Конец Хода держащего (hooks.mjs, updateCombat): срок убывает; вышел или
//    оборвался (контакт, выпустил, Haywire) — карточка «доигрывает Ход».
//    Конец боя снимает всё.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import {
  heldTempormortis, tempormortisCharges, tempormortisMax, tempormortisSpendFlag, holdAdd, holdStep,
  holdBreakReason, slowingHold, TEMPORMORTIS_CHARGES_FLAG, TEMPORMORTIS_HOLD_FLAG, tokenDocRect
} from "../rules/tempormortis.mjs";
import { contactType } from "../rules/tactical-map.mjs";

const NS = "warhammer-dbc";
const now = () => Number(globalThis.game?.time?.worldTime) || 0;
const gridSize = () => Number(globalThis.canvas?.scene?.grid?.size) || 100;
const tokenDocOf = actor => actor?.getActiveTokens?.(false, true)?.[0] ?? null;
const actorOf = doc => doc?.actor ?? doc ?? null;

/** Акторы сцены с удержаниями (быстрый путь — пусто). */
function holdCandidates() {
  const out = [];
  for (const t of globalThis.canvas?.scene?.tokens ?? []) {
    const a = t?.actor;
    if (a?.flags?.[NS]?.[TEMPORMORTIS_HOLD_FLAG]?.holds?.length) out.push({ actor: a, token: t });
  }
  return out;
}

/** Кто сейчас замедляет этого актора (null — никто). */
export function tempormortisSlowing(actor) {
  if (!actor) return null;
  const candidates = holdCandidates();
  if (!candidates.length) return null;
  return slowingHold(actor, candidates, { attackerToken: tokenDocOf(actor), gridSize: gridSize(), combatId: globalThis.game?.combat?.id ?? null });
}

/**
 * Предложить кнопку на карточке атаки: цель держит Темпормортис с зарядом,
 * атака рукопашная или стрелок в базовом контакте. null — не предлагать.
 */
export function tempormortisOffer(defender, attacker, { isMelee = false } = {}) {
  const item = heldTempormortis(defender);
  if (!item || !attacker) return null;
  const charges = tempormortisCharges(item, now());
  if (charges < 1) return null;
  if (!isMelee) {
    const a = tokenDocRect(tokenDocOf(defender), gridSize()), b = tokenDocRect(tokenDocOf(attacker), gridSize());
    if (!a || !b || contactType(a, b) === "none") return null;
  }
  return { holderUuid: defender.uuid ?? "", charges, max: tempormortisMax(item) };
}

/** Кнопка карточки: потратить заряд и замедлить атакующего. */
export async function useTempormortis({ holderUuid = "", attackerUuid = "" } = {}) {
  const holder = actorOf(holderUuid ? await fromUuid(holderUuid).catch(() => null) : null);
  const attacker = actorOf(attackerUuid ? await fromUuid(attackerUuid).catch(() => null) : null);
  if (!holder || !attacker) { ui.notifications?.warn("Темпормортис: не найден держащий или атакующий."); return false; }
  if (!holder.isOwner) { ui.notifications?.warn(`Темпормортис ${holder.name} включает его владелец или Мастер.`); return false; }
  const item = heldTempormortis(holder);
  if (!item) { ui.notifications?.warn(`${holder.name}: Темпормортиса в руке нет.`); return false; }
  const flag = tempormortisSpendFlag(item, now());
  if (!flag) { ui.notifications?.warn(`${holder.name}: у Темпормортиса нет зарядов (+1 в час).`); return false; }
  await item.update({ [`flags.${NS}.${TEMPORMORTIS_CHARGES_FLAG}`]: flag });
  const { isEncounterActive, isOwnTurn } = await import("./action-economy.mjs");
  // Срок считают Ходы держащего: вне трекера их нет — удержание не ставится (срок за Мастером).
  const inCombat = isEncounterActive() && [...(game.combat?.combatants ?? [])].some(c => c?.actor === holder || (c?.actor?.uuid && c.actor.uuid === holder.uuid));
  if (inCombat) {
    const next = holdAdd(holder.getFlag(NS, TEMPORMORTIS_HOLD_FLAG), { attackerUuid: attacker.uuid, attackerName: attacker.name },
      { ownTurn: isOwnTurn(holder), combatId: game.combat?.id ?? "" });
    await holder.setFlag(NS, TEMPORMORTIS_HOLD_FLAG, next);
  }
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(holder, {
    icon: "⏳ ", title: `Темпормортис — ${esc(holder.name)}`,
    lines: [
      `<div class="roll-threshold">Время вокруг <b>${esc(attacker.name)}</b> замедлено (заряд ${flag.value}/${tempormortisMax(item)}, +1 в час).</div>`,
      `<div class="roll-threshold">Атака и все остальные действия ${esc(attacker.name)} отложены до конца следующего Хода ${esc(holder.name)} — эту атаку разрешите тогда же (Избегание и урон — кнопками её карточки). Потом ${esc(attacker.name)} доигрывает остаток своего Хода.</div>`,
      `<div class="roll-threshold" style="font-size:0.85em;">До тех пор: ОД не тратятся, Свободных Атак нет, Избегания −10; считается с Инициативой 1 и действует последним среди одновременных действий (за столом). Обрывается, если разорван базовый контакт (атака завершается до перемещения), Темпормортис выпущен из руки или держащий попал в поле Haywire.</div>`,
      inCombat ? "" : `<div class="roll-threshold" style="font-size:0.85em;">Вне боя (или держащего нет в трекере) Ходов нет — срок отслеживает Мастер.</div>`
    ]
  }, { sound: false });
  return true;
}

/** Конец Хода держащего: срок удержаний −1; вышедшие и оборванные — карточка «доигрывает Ход». */
export async function tempormortisTurnEnd(actor) {
  const flag = actor?.getFlag?.(NS, TEMPORMORTIS_HOLD_FLAG);
  if (!flag?.holds?.length) return;
  const lines = [];
  const kept = [];
  for (const h of flag.holds) {
    const atk = actorOf(await fromUuid(h.attackerUuid).catch(() => null));
    const why = holdBreakReason(actor, { holderToken: tokenDocOf(actor), attackerToken: tokenDocOf(atk), gridSize: gridSize() });
    if (why) lines.push(`${esc(h.attackerName || atk?.name || "Атакующий")}: замедление оборвалось (${why}) — доигрывает остаток своего Хода, отложенная атака разрешается сейчас.`);
    else kept.push(h);
  }
  const { next, expired } = holdStep({ holds: kept });
  for (const h of expired) lines.push(`${esc(h.attackerName || "Атакующий")}: конец Хода ${esc(actor.name)} — время идёт как обычно. Доигрывает остаток своего Хода; отложенная атака разрешается сейчас (Избегание и урон — кнопками её карточки).`);
  if (next) await actor.setFlag(NS, TEMPORMORTIS_HOLD_FLAG, next);
  else await actor.unsetFlag(NS, TEMPORMORTIS_HOLD_FLAG);
  if (!lines.length) return;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  await postTestCard(actor, { icon: "⏳ ", title: "Темпормортис",
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { sound: false });
}

/**
 * Обрыв сразу (книга: «эффект прекращается досрочно»): сдвиг токена, часы убраны, поле Haywire. Оборванное снимается
 * насовсем — вернувшийся контакт его не оживляет. changes — x/y сдвинутого токена (в хуке документ ещё со старыми). Активный ГМ.
 */
let breakQueue = Promise.resolve();
export function tempormortisBreakSweep(movedDoc = null, changes = {}) {
  if (!game.users?.activeGM || game.users.activeGM !== game.user) return Promise.resolve();
  if (!holdCandidates().length) return Promise.resolve();
  const at = d => (d && movedDoc && d.id === movedDoc.id
    ? { x: changes.x ?? d.x, y: changes.y ?? d.y, width: changes.width ?? d.width, height: changes.height ?? d.height } : d);
  const run = async () => {
    for (const { actor, token } of holdCandidates()) {
      const kept = [], lines = [];
      for (const h of actor.getFlag(NS, TEMPORMORTIS_HOLD_FLAG)?.holds ?? []) {
        const atk = actorOf(await fromUuid(h.attackerUuid).catch(() => null));
        const why = holdBreakReason(actor, { holderToken: at(token), attackerToken: at(tokenDocOf(atk)), gridSize: gridSize() });
        if (why) lines.push(`${esc(h.attackerName || atk?.name || "Атакующий")}: замедление оборвалось (${why}) — доигрывает остаток своего Хода, отложенная атака разрешается сейчас (до перемещения, если разорван контакт).`);
        else kept.push(h);
      }
      if (!lines.length) continue;
      if (kept.length) await actor.setFlag(NS, TEMPORMORTIS_HOLD_FLAG, { holds: kept });
      else await actor.unsetFlag(NS, TEMPORMORTIS_HOLD_FLAG);
      const { postTestCard } = await import("../helpers/test-card.mjs");
      await postTestCard(actor, { icon: "⏳ ", title: "Темпормортис", lines: lines.map(l => `<div class="roll-threshold">${l}</div>`) }, { sound: false });
    }
  };
  const next = breakQueue.then(run, run);
  breakQueue = next.catch(e => console.error("warhammer-dbc | Темпормортис:", e));
  return next;
}

/** Конец боя: удержания не переживают бой. */
export async function clearTempormortis(combat) {
  for (const c of combat?.combatants ?? []) {
    const a = c?.actor;
    if (a?.getFlag?.(NS, TEMPORMORTIS_HOLD_FLAG) && a.isOwner) await a.unsetFlag(NS, TEMPORMORTIS_HOLD_FLAG);
  }
}
