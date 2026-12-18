// module/apps/beyond-human-bind.mjs
// За Гранью Человека (стр. 62): выбор Характеристики для Таланта, который
// уже лежит на листе. Покупка спрашивает её сама (sheets/item-picker.mjs);
// перетащенный или выданный Талант приходит со списком «WS, BS, S…».

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { CHAR_APTITUDES, charAptitudeSet } from "../constants/advancement.mjs";
import { isBeyondHuman, beyondHumanCharKey, BEYOND_HUMAN_CHARS } from "../rules/beyond-human.mjs";
import { dynamicTalentOptions } from "../sheets/item-picker.mjs";
import { esc } from "../helpers/utils.mjs";

const optionsFor = item => dynamicTalentOptions(item.actor, item, "char",
  charAptitudeSet(item.actor?.system?.aptitudes || []));

/** Привязать Талант к Характеристике; пустой ключ снимает привязку. */
export async function bindBeyondHuman(item, key) {
  if (!BEYOND_HUMAN_CHARS.includes(key))
    return item.update({ "system.aptSource": "", "system.specialization": "" });
  const upd = {
    "system.aptSource": key,
    "system.specialization": CHARACTERISTICS[key].label,
    "system.aptitudes": [...CHAR_APTITUDES[key]]
  };
  // Цена купленного зависит от привязки; выданный и оценённый руками не трогаем.
  if (item.actor && item.system?.purchased && !item.system?.costManual)
    upd["system.cost"] = optionsFor(item).find(o => o.key === key).cost;
  return item.update(upd);
}

/** Хук createItem: спросить Характеристику, если она ещё не выбрана. */
export async function onBeyondHumanCreated(item, userId) {
  if (userId !== game.user?.id || !item?.actor || !isBeyondHuman(item) || beyondHumanCharKey(item)) return;
  const rows = optionsFor(item).map(o =>
    `<option value="${esc(o.key)}">${o.unmet ? "⚠ " : ""}${esc(o.label)} (${esc(CHARACTERISTICS[o.key].book)})${o.unmet ? `: ${esc(o.unmet)}` : ""}</option>`).join("");
  const key = await foundry.applications.api.DialogV2.wait({
    window: { title: `За Гранью Человека — ${item.actor.name}` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<p>Выберите Характеристику: её бонус вырастет на 1 (стр. 62). Требование книги — 70, ниже стоит ⚠, но выбрать можно.</p>
      <select name="beyondHumanChar">${rows}</select>`,
    rejectClose: false,
    buttons: [
      { action: "ok", label: "Выбрать", default: true,
        callback: (_ev, btn) => btn.form.elements.beyondHumanChar.value },
      { action: "later", label: "Позже" }
    ]
  });
  if (BEYOND_HUMAN_CHARS.includes(key)) await bindBeyondHuman(item, key);
}
