// module/combat/slave-collar.mjs
// Рабский Ошейник (core стр. 245): замок открывается вокс-сигналом пульта; взлом —
// Security(I)+0 или Tech-Use−20, Качество ошейника: Poor.Q +10, Good.Q −10,
// Best.Q −20. Провал — ошейник детонирует: носитель погибает, взломщик получает
// 2d10 X урона. Кнопка предмета (запись «Код»): взломщик — выбранный токен
// (если выбран не сам носитель), иначе носитель.

import { esc } from "../helpers/utils.mjs";
import { CANCEL, askChoice, rollCultTest, writeOrWarn } from "./cult-common.mjs";
import { applyDamageButton } from "./astartes-elite-ui.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

export const COLLAR_QUALITY_MOD = { poor: 10, common: 0, good: -10, best: -20 };
export const COLLAR_METHODS = {
  security: { label: "Security (I) +0", test: { skill: "security", charOverride: "int" } },
  techUse: { label: "Tech-Use −20", test: { skill: "techUse", mod: -20 } }
};
export const COLLAR_BLAST = "2d10";

/** Кнопка урона взрыва: тип X — «blast» (DAMAGE_TYPES), цель — взломщик. */
export const collarBlastButton = (total, item, hacker) => applyDamageButton({ damage: total, type: "blast", label: item?.name ?? "",
  forceTarget: hacker?.uuid ?? "", text: `Применить урон: <b>${total}</b> → ${esc(hacker?.name ?? "")}` });

export const collarQualityMod = item => COLLAR_QUALITY_MOD[item?.system?.quality] ?? 0;

/** Кто взламывает: выбранный токен, если это не носитель; иначе носитель. */
export function collarHacker(wearer, controlled = []) {
  const other = controlled.map(t => t?.actor).find(a => a && a !== wearer && a.uuid !== wearer?.uuid);
  return other ?? wearer;
}

export async function hackSlaveCollar(item) {
  const wearer = item?.actor;
  if (!wearer) return ui.notifications.warn("⚠️ Ошейник не на персонаже.");
  const hacker = collarHacker(wearer, globalThis.canvas?.tokens?.controlled ?? []);
  const key = await askChoice("Взлом Рабского Ошейника", `Взломщик: ${esc(hacker.name)}. Чем взламывать?`,
    Object.entries(COLLAR_METHODS).map(([value, m]) => ({ value, label: m.label })),
    { hint: "Провал — ошейник детонирует: носитель погибает, взломщик получает 2d10 X." });
  if (!key || !COLLAR_METHODS[key]) return CANCEL;
  const q = collarQualityMod(item);
  const t = await rollCultTest(hacker, {
    title: `Взлом: ${item.name}`, icon: "🔓", tests: [COLLAR_METHODS[key].test],
    extraMod: q, extraLabel: "Качество ошейника",
    success: `Замок открыт — ${esc(wearer.name)} снимает ошейник.`,
    failure: `Ошейник детонирует: ${esc(wearer.name)} погибает.`
  });
  if (t.success) {
    await writeOrWarn(item, { "system.equipped": false }, "снять ошейник");
    return undefined;
  }
  if (globalThis.game?.user?.isGM || wearer.isOwner) {
    const { setDeceased } = await import("../sheets/tabs/body.mjs");
    await setDeceased(wearer, true);
  } else ui.notifications.warn(`${esc(wearer.name)}: отметку «погиб» поставит МИ.`);
  if (hacker !== wearer) {
    const roll = await new Roll(COLLAR_BLAST).evaluate();
    await ChatMessage.create(rollModeData({
      speaker: ChatMessage.getSpeaker({ actor: hacker }),
      content: `<div class="wh-roll-result"><div class="roll-header">💥 Взрыв ошейника — ${esc(hacker.name)}</div>
        <div class="roll-threshold">2d10 X: <b>${roll.total}</b></div>
        ${collarBlastButton(roll.total, item, hacker)}</div>`,
      rolls: [roll], sound: CONFIG.sounds?.dice
    }));
  }
  return undefined;
}
