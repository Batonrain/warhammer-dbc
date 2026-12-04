// module/apps/delayed-summon.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Отложенный призыв (core стр. 395) — обвязка Foundry. Правила — rules/delayed-summon.mjs.
//
//  • Успешный ритуал из четырёх разрешённых (apps/ritual-cast.mjs::castRitual):
//    вопрос «Выпустить сейчас / Отложить (до I.b часов)». Отложить — токен не
//    ставится, запись в копилку ритуалиста и карточка с кнопкой «Выпустить».
//  • «Выпустить» (карточка, раз): тот же spawnDemonFn с сохранёнными Успехами,
//    бюджетом и Дестабилизацией + кнопка Владычества с модификаторами ритуала.
//  • Срок вышел (updateWorldTime, ГМ): запись снимается, в чат — «ритуал
//    сорвался, демон ушёл в Варп» — без Порчи, Феноменов и Отвращения.
//  • Ксанитские Врата (стр. 391): участник с этим Техночудом запирает призыв у
//    себя — без срока, Славословие скомпилировано; активация выпускает.
//  • Ад в Бутылке (стр. 398, apps/hell-bottle.mjs): «Разбить сосуд» или истёкший
//    срок — демон на сцене, враждебен, 5×Успехи Ходов иммунен к Владычеству.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { worldAndTokenActors } from "../migrations/unlinked-tokens.mjs";
import {
  DELAYED_SUMMONS_FLAG, delayedSummonsOf, delayUntil, delayedSummonEntry, splitExpired, hoursLeft, xaniteGateOf, xaniteEntry
} from "../rules/delayed-summon.mjs";

const NS = "warhammer-dbc";
const now = () => Number(globalThis.game?.time?.worldTime) || 0;
const newId = () => globalThis.foundry?.utils?.randomID?.() ?? Math.random().toString(36).slice(2, 12);

/**
 * Вопрос после успеха: false — выпустить, true — отложить, { gate } — запереть во Вратах участника.
 * Без окна (тесты) — не откладывать.
 */
export async function askDelaySummon(actor, demonName, { delay = true, gates = [] } = {}) {
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.wait) return false;
  const ib = Number(actor?.system?.characteristics?.int?.bonus) || 0;
  const answer = await DialogV2.wait({
    window: { title: `Призыв: ${demonName}` },
    content: `<p>Ритуал удался.</p>${delay ? `<p>Главный Ритуалист может держать его незавершённым до <b>${ib}</b> ч (I.b) и выпустить демона в нужный момент.</p>` : ""}${
      gates.length ? "<p>Ксанитские Врата: эффект ритуала можно запереть в коде техножреца — без срока, до активации Техночуда.</p>" : ""}`,
    buttons: [
      { action: "now", label: "Выпустить сейчас", default: true, callback: () => "now" },
      ...(delay ? [{ action: "delay", label: `Отложить (до ${ib} ч)`, callback: () => "delay" }] : []),
      ...gates.map((g, i) => ({ action: `gate${i}`, label: `Запереть: ${g.name}`, callback: () => `gate${i}` }))
    ], rejectClose: false
  }).catch(() => null);
  if (answer === "delay") return true;
  const m = /^gate(\d+)$/.exec(String(answer ?? ""));
  return m ? { gate: gates[Number(m[1])] } : false;
}

/** Участники с Ксанитскими Вратами. */
export const xaniteParticipants = participants => (participants ?? []).filter(xaniteGateOf);

/** Запереть призыв во Вратах техножреца. "" — записать некому (Мастера нет). */
export async function lockInGate(ritualist, priest, data) {
  const { writeToTarget } = await import("../combat/gm-relay.mjs");
  if (!await writeToTarget(priest, { kind: "xaniteLock", ...data }, ritualist)) return "";
  return `<div class="roll-threshold" style="font-size:0.85em;">Ксанитские Врата: призыв «<b>${esc(data.demonName)}</b>» заперт в коде ${esc(priest.name)} без срока. Славословие скомпилировано — его активация выпустит демона.</div>`;
}

/** Запись во Врата (свой актор или ГМ по сокету). */
export async function performXaniteLock(priest, op) {
  const gate = xaniteGateOf(priest);
  if (!gate) return null;
  await priest.setFlag(NS, DELAYED_SUMMONS_FLAG, [...delayedSummonsOf(priest), xaniteEntry(newId(), op)]);
  return gate.update({ "system.compiled": true });
}

/** Активация Ксанитских Врат: выпустить первую запертую запись. Строка карточки. */
export async function releaseXanite(priest, item, opts = {}) {
  const entry = delayedSummonsOf(priest).find(e => e.kind === "xanite");
  if (!entry) return "Ксанитские Врата: в коде ничего не заперто.";
  if (await releaseDelayedSummon(priest.uuid, entry.id, opts)) return `Ксанитские Врата: выпущен призыв «${esc(entry.demonName)}».`;
  await item?.update?.({ "system.compiled": true });
  return `Ксанитские Врата: «${esc(entry.demonName)}» выпустить не удалось — призыв остаётся запертым, Славословие скомпилировано.`;
}

/** Положить призыв в копилку и вернуть секцию карточки ритуала с кнопкой «Выпустить». */
export async function delaySummon(actor, { demonName, successes, budget = "", startDestabilize = true, ritualName = "", dominionMods = [] }) {
  const entry = { ...delayedSummonEntry({ id: newId(), demonName, successes, budget, startDestabilize, ritualName, until: delayUntil(actor, now()) }), dominionMods };
  await actor.setFlag(NS, DELAYED_SUMMONS_FLAG, [...delayedSummonsOf(actor), entry]);
  return `<div class="roll-threshold" style="font-size:0.85em;">Призыв отложен: <b>${esc(demonName)}</b>, ${entry.successes} Усп. — до ${hoursLeft(entry, now())} ч игрового времени. Не выпущен в срок — ритуал срывается без последствий, демон уходит в Варп.
    <button type="button" class="wh-delayed-summon-btn" data-actor-uuid="${esc(actor.uuid)}" data-entry-id="${esc(entry.id)}">👹 Выпустить призыв: ${esc(demonName)}</button></div>`;
}

/** Кнопка «Выпустить». true — выпущен. */
export async function releaseDelayedSummon(actorUuid, entryId, { spawnDemonFn = null } = {}) {
  const doc = await fromUuid(actorUuid).catch(() => null);
  const actor = doc?.actor ?? doc;
  if (!actor?.isOwner) { ui.notifications?.warn("Выпустить призыв может Главный Ритуалист (или Мастер)."); return false; }
  const list = delayedSummonsOf(actor);
  const entry = list.find(e => e.id === entryId);
  if (!entry) { ui.notifications?.warn("Этого отложенного призыва больше нет (выпущен или сорвался)."); return false; }
  const bottle = entry.kind === "bottle";
  const { live } = splitExpired([entry], now());
  if (!live.length && !bottle) { await sweepActor(actor); return false; }
  const spawn = spawnDemonFn ?? (await import("./demon-summon.mjs")).defaultSpawnDemonFn;
  const res = await spawn(entry.demonName, actor.uuid, { startDestabilize: entry.startDestabilize, budget: entry.budget, successes: entry.successes,
    ...(bottle ? { demonUuid: entry.demonUuid ?? "", hostile: true, immuneSuccesses: entry.successes } : {}) });
  // Отказ (нет сцены, нет Мастера, не хватило Успехов) — призыв остаётся отложенным, кнопка живой.
  if (res?.ok === false) return false;
  await actor.setFlag(NS, DELAYED_SUMMONS_FLAG, delayedSummonsOf(actor).filter(e => e.id !== entryId));
  const { postTestCard } = await import("../helpers/test-card.mjs");
  if (bottle) {
    await postTestCard(actor, { icon: "🏺 ", title: `Сосуд разбит — ${esc(entry.demonName)}`,
      lines: [`<div class="roll-threshold">Демон является в Истинной Форме у растёкшейся крови${res?.relayed ? " (токен ставит клиент Мастера)" : ""}: враждебен ко всему живому и ${5 * entry.successes} Ходов иммунен к Владычеству.</div>`]
    }, { sound: false });
    return true;
  }
  await postTestCard(actor, { icon: "👹 ", title: `Призыв выпущен — ${esc(entry.demonName)}`,
    lines: [`<div class="roll-threshold">${esc(actor.name)} завершает отложенный ритуал${entry.ritualName ? ` «${esc(entry.ritualName)}»` : ""}: ${entry.successes} Усп.${res?.relayed ? " — запрошено у Мастера: токен ставит его клиент (не встал — причина в уведомлении у Мастера)." : entry.budget ? " — токены по Успехам размещены." : " — токен на сцене."}</div>`,
      `<div class="roll-threshold" style="font-size:0.85em;"><button type="button" class="wh-dominion-btn" data-actor-uuid="${esc(actor.uuid)}"
        data-mods="${esc(JSON.stringify(entry.dominionMods ?? []))}" title="Отметьте (T) призванных демонов и нажмите">👁 Демоническое Владычество (свободное действие)</button></div>`]
  }, { sound: false });
  return true;
}

/** Снять истёкшие записи актора, карточка «ритуал сорвался». */
async function sweepActor(actor) {
  // Сосуд: срок вышел — демон является сам (книга), а не уходит в Варп.
  let freed = 0;
  for (const e of delayedSummonsOf(actor).filter(x => x.kind === "bottle" && !splitExpired([x], now()).live.length)) {
    if (await releaseDelayedSummon(actor.uuid, e.id)) freed++;
  }
  const { live: alive, expired: gone } = splitExpired(delayedSummonsOf(actor), now());
  const expired = gone.filter(e => e.kind !== "bottle");
  const live = [...alive, ...gone.filter(e => e.kind === "bottle")];
  if (!expired.length) return freed;
  await actor.setFlag(NS, DELAYED_SUMMONS_FLAG, live);
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="wh-roll-result"><div class="roll-header">🌀 Отложенный призыв сорвался</div>
    <div class="roll-threshold">${expired.map(e => `«${esc(e.demonName)}»`).join(", ")}: срок (I.b часов) вышел — ритуал срывается без последствий, демон уходит в Варп. Ни Порчи, ни Феноменов, ни Отвращения Варпа.</div></div>` });
  return expired.length;
}

/** Активный ГМ, сдвиг мирового времени: сорвать все истёкшие отложенные призывы (и у несвязанных токенов). Прогоны — по очереди. */
let sweepQueue = Promise.resolve();
export function sweepDelayedSummons() {
  if (!game.users?.activeGM || game.users.activeGM !== game.user) return Promise.resolve(0);
  const run = async () => {
    let n = 0;
    for (const a of worldAndTokenActors()) if (delayedSummonsOf(a).length) n += await sweepActor(a);
    return n;
  };
  const next = sweepQueue.then(run, run);
  sweepQueue = next.catch(() => {});
  return next;
}
