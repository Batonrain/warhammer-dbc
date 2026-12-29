// module/combat/earth-curse.mjs
// Проклятье Земли (VI): такт по времени мира, карточка ГМу и кнопки (М3В, Сергей 26.12).
// Расчёт — rules/earth-curse.mjs; макет карточки — session-state/ui/voprosy-2612/maket-m.png.

import { esc } from "../helpers/utils.mjs";
import { dreadnoughtOf } from "../rules/dreadnought.mjs";
import { EARTH_CURSE_FLAG, hasEarthCurse, earthCurseSuppressed, earthCurseStep, earthCurseSkip, awayText } from "../rules/earth-curse.mjs";

const NS = "warhammer-dbc";

/** Такт (ГМ, hooks.mjs::updateWorldTime): новые месяцы сверх срока — карточка ГМу. */
export async function processEarthCurse(actor, now, dt) {
  if (!hasEarthCurse(actor)) return;
  const state = actor.getFlag(NS, EARTH_CURSE_FLAG) ?? null;
  const entombed = !!dreadnoughtOf(actor.uuid, game.actors);
  // Подавленное проклятье не копит месяцы: отсчёт стоит, как в саркофаге.
  const step = earthCurseStep(state, { now, dt, entombed: entombed || !!earthCurseSuppressed(actor) });
  if (!step) return;
  await actor.setFlag(NS, EARTH_CURSE_FLAG, step.state);
  if (step.pending > 0) await postEarthCurseCard(actor, step.pending, now - (Number(step.state.since) || 0));
}

function cardHtml(actor, months, away, footer) {
  return `<div class="wh-roll-result wh-earth-curse"><div class="roll-header">🐺 Проклятье Земли: ${esc(actor.name)}</div>
    <div class="roll-threshold">Вдали от родного мира (Фенрис) ${esc(awayText(away))} → +${months} Порчи</div>${footer}</div>`;
}

async function postEarthCurseCard(actor, months, away) {
  const d = `data-actor-uuid="${esc(actor.uuid)}" data-months="${months}"`;
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    whisper: game.users.filter(u => u.isGM).map(u => u.id),
    content: cardHtml(actor, months, away, `<div class="roll-threshold">Только МИ · Календарь: новый месяц</div>
      <button type="button" class="wh-earth-apply" ${d}>Применить</button>
      <button type="button" class="wh-earth-skip" ${d} title="Месяцы не считаются: персонаж был дома или в Стазисе — отсчёт сдвигается">Был дома / в Стазисе</button>`) });
}

/** Кнопки карточки (ГМ): «Применить» — +N Порчи; «Был дома / в Стазисе» — месяцы не в счёт, отсчёт сдвинут. */
export async function resolveEarthCurseCard(message, btn) {
  if (!game.user.isGM) return;
  const actor = await fromUuid(btn.dataset.actorUuid).catch(() => null);
  const months = Math.max(0, Number(btn.dataset.months) || 0);
  if (!actor || !months) return;
  const st = actor.getFlag(NS, EARTH_CURSE_FLAG) ?? { since: game.time.worldTime, notified: 0 };
  let result;
  if (btn.classList.contains("wh-earth-apply")) {
    const cor = Number(actor.system?.corruption?.value) || 0;
    await actor.update({ "system.corruption.value": cor + months });
    result = `Применено: Порча ${cor} → ${cor + months}.`;
  } else {
    await actor.setFlag(NS, EARTH_CURSE_FLAG, earthCurseSkip(st, months));
    result = "Не в счёт: был дома или в Стазисе — отсчёт сдвинут.";
  }
  const away = game.time.worldTime - (Number(actor.getFlag(NS, EARTH_CURSE_FLAG)?.since) || 0);
  await message.update({ content: cardHtml(actor, months, away, `<div class="roll-threshold"><b>${esc(result)}</b></div>`) });
}

/** Досье, «🏠 Побывал дома»: отсчёт заново с сегодняшней даты. */
export async function earthCurseHomeVisit(actor) {
  if (!actor?.isOwner) return;
  const paused = actor.getFlag(NS, EARTH_CURSE_FLAG)?.pausedAt != null;
  await actor.setFlag(NS, EARTH_CURSE_FLAG, { since: game.time.worldTime, notified: 0, pausedAt: paused ? game.time.worldTime : null });
}
