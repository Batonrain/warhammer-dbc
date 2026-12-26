// module/combat/ship-encounter.mjs
// Встреча в пути (Книга Пустоты v4, гл. VIII «Встречи»): вид 1d100, Признаки
// (игрокам), Суть и Осложнение (шёпотом ГМу). Кнопки нет (макет за UI):
//   game.warhammerDBC.shipEncounter(actor)

import { VOID_ENCOUNTERS } from "../constants/void-encounters.mjs";
import { rollTableRow } from "../rules/book-tables.mjs";
import { postTestCard } from "../helpers/test-card.mjs";

const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** Чистый разбор бросков встречи: {kind, signs, essence, complication}. */
export function resolveEncounter({ kindRoll, signsRoll, essenceRoll, complicationCheck, complicationRoll }, data = VOID_ENCOUNTERS) {
  const kind = rollTableRow(data.kinds, kindRoll)?.text || "";
  const det = data.details[kind];
  return {
    kind,
    signs: det ? rollTableRow(det.signs, signsRoll)?.text || "" : "",
    essence: det ? rollTableRow(det.essence, essenceRoll)?.text || "" : "",
    complication: complicationCheck <= 4 ? rollTableRow(data.complications, complicationRoll)?.text || "" : ""
  };
}

export async function shipEncounter(actor) {
  const ship = actor ?? canvas?.tokens?.controlled?.[0]?.actor ?? null;
  const rolls = await Promise.all(["1d100", "1d10", "1d10", "1d10", "1d10"].map(f => new Roll(f).evaluate()));
  const [kindRoll, signsRoll, essenceRoll, complicationCheck, complicationRoll] = rolls.map(r => r.total);
  const e = resolveEncounter({ kindRoll, signsRoll, essenceRoll, complicationCheck, complicationRoll });
  const who = ship?.name ? `${esc(ship.name)}: ` : "";
  if (!e.signs) {
    return postTestCard(ship, { icon: "📡", title: `${who}встреча в пути — ${esc(e.kind)}`,
      lines: [`<div class="roll-threshold">Встречу выбирает МИ (1d100 = ${kindRoll}).</div>`] }, { rolls: [rolls[0]] });
  }
  await postTestCard(ship, { icon: "📡", title: `${who}неопознанный сигнал`,
    lines: [`<div class="roll-threshold">${esc(e.signs)}</div>`] });
  return postTestCard(ship, { icon: "📡", title: `Встреча (для МИ): ${esc(e.kind)}`,
    lines: [`<div class="roll-threshold"><b>Суть:</b> ${esc(e.essence)}</div>`,
      e.complication ? `<div class="roll-threshold"><b>Осложнение:</b> ${esc(e.complication)}</div>` : `<div class="roll-threshold" style="font-size:0.82em;">Без осложнения.</div>`]
  }, { rolls, whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), ignoreRollMode: true });
}
