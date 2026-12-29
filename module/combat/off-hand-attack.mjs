// module/combat/off-hand-attack.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вторая рука отдельным окном (фидбек игроков 27.12 п. 4.3, макет UI —
//  «Верстай» Сергея 27.12). Талант «Два Оружия»: «атаки с обеих рук как одна
//  атака, занимающая наибольшее действие из двух; эти атаки получают −20».
//
//  Раньше вторую руку выбирали в окне первой и бросали тем же кликом — без
//  своего приёма, хвата, Талантов и прочих модификаторов, кулаком нельзя
//  вовсе. Теперь (по образцу второй атаки Сабли, combat/sabre-second-attack.mjs):
//    1. окно первой атаки — галочка «С двух рук» (−20 пары этой атаке);
//    2. атака состоялась — метка на акторе и кнопка «⚔ Вторая рука» на карточке;
//    3. кнопка открывает ОБЫЧНОЕ окно атаки второй рукой (techniqueOpts.offHandAttack):
//       все приёмы, своя цель, штраф пары и неосновной руки — сам; ОД не списываются
//       (то же действие), второе место в лимите Атак не занимает;
//    4. метка сгорает с концом Хода (hooks.mjs; страховка — rules/turn-flags.mjs).
//  Закрыли окно — ничего не потрачено, метка остаётся до конца Хода.
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollModeData } from "../helpers/test-card.mjs";
import { offHandCandidates } from "../rules/dual-wield.mjs";
import { handsOccupied } from "../rules/hands.mjs";
import { isIntegralAttack } from "./equipped-melee.mjs";
import { isOutOfOwnTurn } from "./sabre-second-attack.mjs";
import { haymakerBlocksSecondHand } from "../rules/pugilist-talents.mjs";

export const NS = "warhammer-dbc";
export const OFF_HAND_PENDING_FLAG = "offHandAttackPending";

const isFist = w => isIntegralAttack(w) && /fist|кулак/i.test(String(w?.name ?? ""));

/**
 * Чем можно ударить второй рукой: надетое оружие, кроме основного (rules/dual-wield.mjs),
 * и Голая рука (Кулак), если рука свободна. Кулак основной атаки — тот же предмет, но
 * второй кулак есть, только когда свободны обе руки.
 */
export function offHandWeapons(actor, main) {
  const list = offHandCandidates(actor, main);
  const fist = [...(actor?.items ?? [])].find(i => i?.type === "weapon" && isFist(i));
  const need = fist && fist.id === main?.id ? 2 : 1;
  if (fist && (handsOccupied(actor).free ?? 0) >= need) list.push(fist);
  return list;
}

/** Атака первой рукой с галочкой «С двух рук» состоялась — до конца Хода доступна вторая. */
export async function armOffHandAttack(actor, main, { pairId = "", offId = "", mainRof = "", mainMelee = false, mainAp = 0,
                                                     targetUuid = "", aiming = "none" } = {}) {
  // offId — оружие, с которым считали пару (его окно выбора ставит первым); mainAp — ОД первой руки (вторая
  // доплачивает разницу до большего действия); targetUuid — цель первой (Тирантикос: «в одну цель»);
  // aiming — Прицеливание первой руки (оно ею сброшено): Псалом Наставления даёт его и второй.
  // foreignTurn — пара начата в чужой Ход (Рипост, Свободная Атака): вторая рука бьёт до конца этого же Хода.
  await actor.setFlag(NS, OFF_HAND_PENDING_FLAG, { mainItemId: main.id, mainName: main.name, pairId, offId, mainRof, mainMelee,
    mainAp, targetUuid, aiming, foreignTurn: isOutOfOwnTurn(actor) ? turnKey() : "" });
}

const turnKey = () => `${game.combat?.id ?? ""}:${game.combat?.round ?? 0}:${game.combat?.turn ?? 0}`;

/** Карточка атаки не вышла (Клин, Перегрев, Критический Промах) — кнопка второй руки отдельной строкой. */
export async function postOffHandButtonCard(actor, main, pairId) {
  const name = offHandWeapons(actor, main)[0]?.name ?? "";
  await ChatMessage.create(rollModeData({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result"><div class="roll-wprop-effects wh-off-hand-attack">
      <button class="wh-off-hand-attack-btn" type="button" data-attacker-uuid="${esc(actor.uuid)}" data-pair-id="${esc(pairId)}">⚔ Вторая рука${name ? `: ${esc(name)}` : ""}…</button>
      <div class="roll-defense-note">Первая рука не ударила, но действие общее: вторая бьёт до конца Хода, ОД не списываются.</div></div></div>` }));
}

/** Почему вторую руку сейчас нельзя — "" если можно. */
export function offHandAttackBlockReason(actor) {
  const pending = actor?.getFlag?.(NS, OFF_HAND_PENDING_FLAG);
  if (!pending) return "вторая рука уже атаковала или Ход кончился";
  if (pending.foreignTurn) {
    if (pending.foreignTurn !== turnKey()) return "Ход, в который начата пара, кончился";
  } else if (isOutOfOwnTurn(actor)) return "вторая рука атакует только в свой Ход";
  // Тяжёлый Хук — отказ от второй руки в этот Ход (rules/pugilist-talents.mjs).
  const haymaker = haymakerBlocksSecondHand(actor, { dual: true });
  if (haymaker) return haymaker;
  return "";
}

/** Вторая рука ударила — метка снимается. */
export async function consumeOffHandAttack(actor) {
  if (actor?.getFlag?.(NS, OFF_HAND_PENDING_FLAG)) await actor.unsetFlag(NS, OFF_HAND_PENDING_FLAG);
}

/** Конец Хода — несделанная вторая атака сгорает. */
export const clearOffHandAttackAtTurnEnd = consumeOffHandAttack;

/** Окно выбора оружия второй руки; одно — без окна. Закрыли — null. */
export async function chooseOffHandWeapon(actor, main, preferId = "") {
  const list = offHandWeapons(actor, main);
  if (list.length <= 1) return list[0] ?? null;
  // Первым — оружие, с которым первая рука посчитала штраф пары (скидки Талантов зависят от пары).
  const pick = list.some(w => w.id === preferId) ? preferId : list[0].id;
  const options = list.map(w => `<option value="${esc(w.id)}"${w.id === pick ? " selected" : ""}>${esc(w.name)}${w.id === pick ? " (заявлено с первой атакой)" : ""}</option>`).join("");
  const id = await foundry.applications.api.DialogV2.wait({
    window: { title: `Вторая рука — ${actor.name}` },
    content: `<p>Чем бьёт вторая рука?</p><label>Оружие: <select name="weapon">${options}</select></label>`,
    buttons: [
      { action: "go", label: "Дальше", default: true, callback: (_ev, button) => button.form.querySelector('[name="weapon"]')?.value },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  });
  return id ? (list.find(w => w.id === id) ?? null) : null;
}

/** Кнопка карточки первой атаки «⚔ Вторая рука». */
export async function activateOffHandAttack(actorUuid) {
  const actor = await fromUuid(actorUuid).catch(() => null);
  if (!actor) return ui.notifications?.warn("Вторая рука: персонаж не найден.");
  const reason = offHandAttackBlockReason(actor);
  if (reason) return ui.notifications?.warn(`Вторая рука: ${reason}.`);
  const pending = actor.getFlag(NS, OFF_HAND_PENDING_FLAG);
  const main = actor.items?.get(pending.mainItemId) ?? null;
  if (!main) return ui.notifications?.warn("Вторая рука: оружие первой атаки не найдено.");
  if (!offHandWeapons(actor, main).length) return ui.notifications?.warn("Вторая рука: нечем ударить — нет второго оружия и свободной руки.");
  const off = await chooseOffHandWeapon(actor, main, pending.offId);
  if (!off) return null;
  const { showAttackDialog } = await import("../sheets/attack-dialog.mjs");
  return showAttackDialog(actor, off, { offHandAttack: true });
}
