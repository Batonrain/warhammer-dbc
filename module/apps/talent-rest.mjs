// module/apps/talent-rest.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Действия кнопок Талантов (apps/talent-actions.mjs):
//   • Медитация / Meditation (core стр. 62): 10 минут — −1 Усталости; 20 минут —
//     восстановить 1 урона в Характеристику;
//   • Предатель / Betrayer (core стр. 62): убить своего Миньона ради +20/+10 к
//     следующему тесту Inf или 1 Очка Бесчестия.
// ════════════════════════════════════════════════════════════════════════════

import { postTestCard } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { CHAR_LOSS_KEYS, charDamageOutstanding, charHealFields } from "../rules/char-loss.mjs";
import { BETRAYER_FLAG } from "../rules/situational.mjs";
import { minionsOf } from "./minions.mjs";
import { esc } from "../helpers/utils.mjs";

const SYSTEM = "warhammer-dbc";
const card = (actor, title, text, icon = "heart") => postTestCard(actor, {
  icon: rollIcon(icon, "#8fd0ff"), title: `${title} — ${esc(actor.name)}`,
  threshold: `<div class="roll-threshold">${text}</div>`
}, { sound: false });

export async function meditateFatigue(actor) {
  if (!(Number(actor.system?.fatigue?.value) > 0)) { ui.notifications?.info("Медитация: Усталости нет."); return false; }
  const { removeFatigue } = await import("../sheets/tabs/conditions.mjs");
  await removeFatigue(actor, 1);
  await card(actor, "Медитация", "10 минут в трансе: Усталость <b>−1</b>.");
  return true;
}

/** Характеристики с уроном, который можно восстановить. */
export const damagedCharacteristics = actor => CHAR_LOSS_KEYS.filter(k => charDamageOutstanding(actor?.system, k) > 0);

export async function meditateChar(actor, choose = askCharacteristic) {
  const keys = damagedCharacteristics(actor);
  if (!keys.length) { ui.notifications?.info("Медитация: урона в Характеристики нет."); return false; }
  const key = keys.length === 1 ? keys[0] : await choose(actor, keys);
  if (!keys.includes(key)) return false;
  const { patch, healed } = charHealFields(actor.system, key, 1);
  if (!healed) { ui.notifications?.info("Медитация: этот урон так не восстанавливается."); return false; }
  await actor.update(patch);
  await card(actor, "Медитация", `20 минут в трансе: ${esc(CHARACTERISTICS[key]?.label || key)} — восстановлен <b>1</b> урона в Характеристику.`);
  return true;
}

async function askCharacteristic(actor, keys) {
  const opts = keys.map(k => `<option value="${k}">${esc(CHARACTERISTICS[k]?.label || k)} (урон ${charDamageOutstanding(actor.system, k)})</option>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title: "Медитация — какую Характеристику" },
    content: `<select name="key">${opts}</select>`,
    ok: { label: "Восстановить 1", callback: (_e, b) => b.form.elements.key.value }, rejectClose: false
  }).catch(() => null);
}

const isDead = a => !!a?.getFlag?.(SYSTEM, "deceased");

/** Живые Миньоны этого персонажа. */
export const livingMinions = (actor, actors) => minionsOf(actor, actors).filter(a => !isDead(a));

export async function betrayMinion(actor, ask = askBetrayal) {
  const list = livingMinions(actor, game.actors);
  if (!list.length) { ui.notifications?.warn("Предатель: у персонажа нет живых Миньонов."); return false; }
  const pick = await ask(list);
  const minion = list.find(a => a.id === pick?.id);
  if (!minion) return false;
  if (!minion.isOwner) { ui.notifications?.warn("Предатель: на листе этого Миньона нет прав — попросите ГМа."); return false; }
  const { setDeceased } = await import("../sheets/tabs/body.mjs");
  await setDeceased(minion, true);
  let got;
  if (pick.reward === "infamy") {
    const { changeActorInfamy } = await import("./infamy-points.mjs");
    const r = await changeActorInfamy(actor, 1);
    got = `Очки Бесчестия: <b>${r.before} → ${r.after}</b>`;
  } else {
    const bonus = pick.replaceable ? 10 : 20;
    await actor.setFlag(SYSTEM, BETRAYER_FLAG, bonus);
    got = `<b>+${bonus}</b> к следующему тесту Inf`;
  }
  await card(actor, "Предатель", `Верный слуга «${esc(minion.name)}» убит ради выгоды: ${got}.`, "skull");
  return true;
}

async function askBetrayal(list) {
  const opts = list.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title: "Предатель — кого убить" },
    content: `<p>Миньон погибнет. Раз в сессию.</p><select name="id">${opts}</select>
      <label style="display:block"><input type="radio" name="reward" value="inf" checked> +20 к следующему тесту Inf</label>
      <label style="display:block"><input type="radio" name="reward" value="infamy"> восстановить 1 Очко Бесчестия</label>
      <label style="display:block"><input type="checkbox" name="replaceable"> Миньон легко заменим (+10 вместо +20)</label>`,
    ok: { label: "Убить", callback: (_e, b) => ({
      id: b.form.elements.id.value, reward: b.form.elements.reward.value, replaceable: b.form.elements.replaceable.checked }) },
    rejectClose: false
  }).catch(() => null);
}
