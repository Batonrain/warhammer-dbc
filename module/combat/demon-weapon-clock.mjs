// module/combat/demon-weapon-clock.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Часы демонического оружия (стр. 429, Sahara 8-core п.1), обработчик часов
//  Состояний (combat/condition-clock.mjs):
//   • срок Подчинения вышел — оружие снова Непокорно (system.daemonWeapon.subdued);
//   • Непокорное оружие в руках: раз в <20 + Связывание − W.b демона> часов
//     демон может действовать — ГМу шёпотом карточка с четырьмя вариантами книги
//     (что выбрать, решает ГМ за демона); метка demonActionAt на оружии.
// ════════════════════════════════════════════════════════════════════════════

import { WEAPON_DOMINION_FLAG, demonActionReady, demonActionIntervalHours, subjugationExpired } from "../rules/demonic-dominion.mjs";
import { esc } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const DEMON_ACTION_FLAG = "demonActionAt";

const OPTIONS = [
  "Атака Одержимостью по правилу Трейта Possession — оружие не выпустить, пока тест не разрешён",
  "W+0 vs W+0: на Успехи минут говорит устами владельца",
  "При атаке этим оружием: W+0 vs W+0 — меняет цель на другую доступную",
  "При любом тесте владельца: W+0, Успехи демона вычитаются из Успехов владельца"
];

export async function demonWeaponClock(actor, { to }) {
  for (const w of [...(actor?.items ?? [])]) {
    const dw = w?.type === "weapon" ? w.system?.daemonWeapon : null;
    if (!dw?.bound) continue;
    const flag = w.getFlag?.(NS, WEAPON_DOMINION_FLAG);
    if (subjugationExpired(flag, to)) {
      await w.update({ "system.daemonWeapon.subdued": false, [`flags.${NS}.${WEAPON_DOMINION_FLAG}.subdued`]: false });
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="wh-roll-result"><div class="roll-threshold">⛧ «${esc(w.name)}»: срок Подчинения вышел — демон снова Непокорен.</div></div>` });
      continue;
    }
    const subdued = !!dw.subdued;
    if (subdued || !w.system?.equipped) continue;
    const last = w.getFlag?.(NS, DEMON_ACTION_FLAG);
    if (last == null) { await w.setFlag(NS, DEMON_ACTION_FLAG, to); continue; }   // взят в руки — отсчёт пошёл
    if (!demonActionReady(last, to, dw)) continue;
    await w.setFlag(NS, DEMON_ACTION_FLAG, to);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      whisper: (game.users?.filter?.(u => u.isGM) ?? []).map(u => u.id),
      content: `<div class="wh-roll-result"><div class="roll-header">⛧ Демон в «${esc(w.name)}» (${esc(actor.name)}) может действовать</div>
        <div class="roll-threshold">Непокорное оружие в руках: раз в ${demonActionIntervalHours(dw)} ч (20 + Связывание − W.b демона). Варианты (стр. 429):</div>
        ${OPTIONS.map(o => `<div class="roll-threshold">• ${o}</div>`).join("")}</div>`
    });
  }
}
