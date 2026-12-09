// module/combat/logis-data.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Логис-Данные в игре (core стр. 386; правила — rules/logis-data.mjs).
//
//  - logisTurnStart: начало Хода техножреца с Логис Вводом в Процессах — +1 ЛД
//    каждому видимому врагу (решение Сергея 01.12), раз в Раунд на врага;
//    карточка владельцу и ГМу со списком ЛД и кнопкой «🎯 Фокус».
//  - logisFocus: «за свободное действие потратить 1 ⚙, сконцентрироваться на
//    одном динамическом объекте … тест Logic (I)+0, +1 ЛД за 1-й, 4-й, 7-й и
//    10-й Успехи» — объект = Foundry-таргет.
//  - registerLogisHooks: «Все ЛД теряются, когда это Техночудо выходит из
//    Процессов» — снятие Процесса или удаление Логис Ввода стирает словарь.
// ════════════════════════════════════════════════════════════════════════════

import { postTestCard } from "../helpers/test-card.mjs";
import { esc } from "../helpers/utils.mjs";
import { LOGIS_FLAG, logisCap, hasLogisInput, isLogisInput, logisGainPlan, logisAddPlan, logisCount, logisFocusGain, logisDropSelf, logisIsSelf }
  from "../rules/logis-data.mjs";
import { isEnemyDisposition } from "../rules/plague-marine.mjs";
import { tokensPerceivedBy } from "./perception-scene.mjs";
import { rollMech1Test } from "./mech1-rolls.mjs";
import { LOGIS_REACTION_FLAG, logisProphecyOf } from "../rules/logis-phase2.mjs";

const NS = "warhammer-dbc";
export const LOGIS_FOCUS_COST = 1;

/** Кому показывать карточку ЛД: владельцам жреца и ГМу. */
const ownersAndGM = actor => (game.users ?? []).filter(u => u.isGM || actor.testUserPermission?.(u, "OWNER")).map(u => u.id);

/** Строки словаря ЛД для карточки. */
function logisListHtml(map, cap) {
  const rows = Object.values(map ?? {}).filter(e => !logisIsSelf(e) && (Number(e?.n) || 0) > 0)
    .map(e => `${esc(e.name || "?")}: <b>${e.n}</b>/${cap}`);
  return rows.length ? rows.join(" · ") : "нет накопленных ЛД";
}

/** Начало Хода жреца (hooks.mjs, такт начала Хода; исполняет активный ГМ). */
export async function logisTurnStart(actor, tokenDoc, combat) {
  if (!actor || !hasLogisInput(actor)) return;
  // Пророчество: «дополнительная Реакция» против цели фокуса восполняется с Ходом.
  const focus = logisProphecyOf(actor);
  if (focus) await actor.setFlag(NS, LOGIS_REACTION_FLAG, { targetUuid: focus.targetUuid, value: 1 });
  // ЛД на самого себя снова максимальны.
  const mapNow = logisDropSelf(actor.getFlag?.(NS, LOGIS_FLAG) ?? {});
  // unsetFlag: setFlag сливает объекты, запись о себе иначе осталась бы.
  if (Object.values(actor.getFlag?.(NS, LOGIS_FLAG) ?? {}).some(logisIsSelf)) {
    await actor.unsetFlag(NS, LOGIS_FLAG);
    await actor.setFlag(NS, LOGIS_FLAG, mapNow);
  }
  const cap = logisCap(actor);
  if (!cap) return;
  const me = tokenDoc ?? actor.getActiveTokens?.()?.[0]?.document;
  if (!me) return;
  // Зрение считается по холсту — а ГМ может смотреть другую сцену (ревью 01.12 п.9): тогда не начисляем.
  if (canvas?.scene?.id !== me.parent?.id) {
    return postTestCard(actor, { icon: "🧮", title: `Логис-Данные — ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold">Мастер смотрит другую сцену — ЛД в этот Ход не начислены.</div>`] }, { whisper: ownersAndGM(actor), sound: false });
  }
  const candidates = (canvas?.tokens?.placeables ?? []).map(t => t.document)
    .filter(d => d && d.id !== me.id && d.actor && !d.hidden && d.actor.uuid !== actor.uuid
      && isEnemyDisposition(me.disposition, d.disposition));
  const seen = tokensPerceivedBy(me, candidates);
  const { map, gained } = logisGainPlan(mapNow, seen.map(d => ({ uuid: d.actor.uuid, name: d.name })),
    cap, `${combat?.id ?? ""}:${Number(combat?.round) || 0}`);
  await actor.setFlag(NS, LOGIS_FLAG, map);
  await postTestCard(actor, {
    icon: "🧮", title: `Логис-Данные — ${esc(actor.name)}`,
    lines: [
      `<div class="roll-threshold">${gained.length ? `+1 ЛД: ${gained.map(g => esc(g.name)).join(", ")}.` : "Новых ЛД нет (врагов в зрении нет или потолок)."}</div>`,
      `<div class="roll-threshold" style="font-size:0.85em;">${logisListHtml(map, cap)}</div>`
    ],
    sections: [`<div class="roll-threshold"><button class="wh-logis-focus-btn" type="button" data-actor-uuid="${esc(actor.uuid)}"
      title="Свободное действие, ${LOGIS_FOCUS_COST} ⚙: тест Logic(I)+0 по цели (Foundry-таргет), +1 ЛД за 1-й, 4-й, 7-й и 10-й Успехи">🎯 Фокус на цели (${LOGIS_FOCUS_COST} ⚙)</button></div>`]
  }, { whisper: ownersAndGM(actor), sound: false });
}

/** Фокус на цели: 1 ⚙, Logic(I)+0, ЛД по Успехам. */
export async function logisFocus(actor) {
  if (!actor) return null;
  if (!hasLogisInput(actor)) return ui.notifications?.warn(`${actor.name}: Логис Ввод не в Процессах — ЛД не копятся.`);
  const target = [...(game.user?.targets ?? [])][0];
  const tActor = target?.actor;
  if (!tActor || tActor.uuid === actor.uuid) return ui.notifications?.warn("Логис: наведите Foundry-таргет на объект фокуса.");
  const cog = Number(actor.system?.cognition?.value) || 0;
  if (cog < LOGIS_FOCUS_COST) return ui.notifications?.warn(`Логис: нужно ${LOGIS_FOCUS_COST} ⚙, есть ${cog}.`);
  await actor.update({ "system.cognition.value": cog - LOGIS_FOCUS_COST });
  const cap = logisCap(actor);
  const out = await rollMech1Test(actor, {
    title: `Логис: фокус на «${target.name}»`, icon: "🎯", skill: "logic",
    lines: [`<div class="roll-threshold" style="font-size:0.85em;">−${LOGIS_FOCUS_COST} ⚙. +1 ЛД за 1-й, 4-й, 7-й и 10-й Успехи (потолок ${cap}).</div>`]
  });
  if (!out) return null;
  const gain = logisFocusGain(out);
  if (gain) {
    const map = logisAddPlan(actor.getFlag?.(NS, LOGIS_FLAG) ?? {}, { uuid: tActor.uuid, name: target.name }, gain, cap);
    await actor.setFlag(NS, LOGIS_FLAG, map);
    ui.notifications?.info(`Логис-Данные по ${target.name}: ${logisCount(map, tActor.uuid)}/${cap}.`);
  }
  return gain;
}

/** «Все ЛД теряются, когда это Техночудо выходит из Процессов». */
export function registerLogisHooks() {
  // Строка «ЛД на выделенной цели» (вкладка ТЕХ): сменил цель — перерисовать открытые листы жрецов с Логис Вводом.
  Hooks.on("targetToken", user => {
    if (user?.id !== game.user?.id) return;
    for (const a of game.actors ?? []) if (a.isOwner && a.sheet?.rendered && hasLogisInput(a)) a.sheet.render(false);
  });
  const wipe = async item => {
    const actor = item?.parent;
    if (actor?.getFlag?.(NS, LOGIS_FLAG)) await actor.unsetFlag(NS, LOGIS_FLAG);
  };
  Hooks.on("updateItem", (item, changes, _opts, userId) => {
    if (userId !== game.user?.id || item?.type !== "techPower" || !isLogisInput(item)) return;
    if (changes?.system?.sustained === false) wipe(item);
  });
  Hooks.on("deleteItem", (item, _opts, userId) => {
    if (userId !== game.user?.id || item?.type !== "techPower" || !isLogisInput(item)) return;
    wipe(item);
  });
}
