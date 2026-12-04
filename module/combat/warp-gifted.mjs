// module/combat/warp-gifted.mjs
// Одарённый Варпом (rules/warp-gifted.mjs): кнопка Черты — выбрать свою
// психосилу и Характеристику теста (W по книге, другая — по решению ГМа) и
// манифестировать её тестом Характеристика+5×X с PR X, без Феноменов.
// Без Daemonic Черта не положена (книга: «Только персонажи с Трейтом Daemonic
// могут иметь этот Трейт») — кнопка отказывает, без «всё равно» (#595/#596).

import { esc } from "../helpers/utils.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { warpGiftedRating, warpGiftedPowers, warpGiftedCastOpts, warpGiftedAllowed,
         WARP_GIFTED_MAX_POWER_PR, WARP_GIFTED_CAST_CHARS } from "../rules/warp-gifted.mjs";

export async function useWarpGifted(actor) {
  if (!actor) return false;
  if (!warpGiftedAllowed(actor)) {
    ui.notifications.warn(`${actor.name}: «Одарённый Варпом» работает только у персонажа с Трейтом Daemonic — по книге без него этой Черты быть не может.`);
    return false;
  }
  const x = warpGiftedRating(actor);
  if (!x) {
    ui.notifications.warn(`${actor.name}: у Черты «Одарённый Варпом» не задан рейтинг X — впишите его на листе Черты.`);
    return false;
  }
  const powers = warpGiftedPowers(actor);
  if (!powers.length) {
    ui.notifications.warn(`${actor.name}: нет психосилы до PR${WARP_GIFTED_MAX_POWER_PR} — перетащите её на лист.`);
    return false;
  }
  const powerOpts = powers.map((p, i) => `<option value="${esc(p.id)}"${i === 0 ? " selected" : ""}>${esc(p.name)}</option>`).join("");
  const charOpts = WARP_GIFTED_CAST_CHARS.map(k =>
    `<option value="${k}"${k === "wp" ? " selected" : ""}>${esc(CHARACTERISTICS[k]?.label ?? k)}${k === "wp" ? " (по книге)" : ""}</option>`).join("")
    + Object.entries(SKILLS_DEF).filter(([k]) => (actor.system?.skills?.[k]?.rank ?? "untrained") !== "untrained")
      .map(([k, d]) => `<option value="skill:${k}">Навык: ${esc(d.label ?? k)}</option>`).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: "Одарённый Варпом" },
    content: `<p>Психотест: Характеристика + ${5 * x}, PR ${x}, без Феноменов.</p>
      <div class="form-group"><label>Психосила</label><select name="power">${powerOpts}</select></div>
      <div class="form-group"><label title="По книге — W; другую Характеристику или Навык, если лучше подходит, назначает ГМ">Чем тест</label><select name="castChar">${charOpts}</select></div>`,
    buttons: [
      { action: "ok", label: "Манифестировать", default: true,
        callback: (event, button) => {
          const form = button.form;
          return { power: form?.querySelector("[name=power]")?.value ?? "", castChar: form?.querySelector("[name=castChar]")?.value ?? "wp" };
        } },
      { action: "cancel", label: "Отмена", callback: () => null }
    ],
    rejectClose: false
  }).catch(() => null);
  if (!picked || typeof picked !== "object") return false;
  const power = powers.find(p => p.id === picked.power) ?? powers[0];
  const { executePsychotest } = await import("../sheets/tabs/psychic.mjs");
  await executePsychotest(actor, power, {
    ...warpGiftedCastOpts(x, picked.castChar),
    modifier: 0, eldar: false, pushChoice: 1, damagePR: 0, rangePR: 0, profileIdx: -1, variantIdx: -1
  });
  return true;
}
