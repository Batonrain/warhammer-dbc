// module/combat/integrated-gun.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Встроить ствол» / «Извлечь» для модов Shaftgun / Древкопушка и Handlegun /
//  Ствол-рукоятка (core стр. 222, вариант Б Сергея 01.12). Правило и профиль —
//  rules/integrated-gun.mjs; образец потока — Тандем (combat/tandem.mjs).
//  Кнопка — .weapon-mod-integrate в подстроке мода на вкладке Снаряжение
//  (sheets/tabs/gear.mjs). Время работы считает стол.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { integrateGuestOk, buildIntegratedProfile, integratedProfileOf } from "../rules/integrated-gun.mjs";

const NS = "warhammer-dbc";

const modNamesOn = (actor, weapon) => [...(actor?.items ?? [])]
  .filter(i => i.type === "weaponMod" && i.system?.installedOn === weapon.id).map(i => i.name);

/** Стволы, которые этот мод может встроить (кроме самого носителя). */
export function integrateCandidates(actor, mod) {
  const kind = mod?.system?.effects?.integratesWeapon;
  if (!kind) return [];
  return [...(actor?.items ?? [])].filter(i => i.id !== mod.system?.installedOn
    && integrateGuestOk(kind, i, modNamesOn(actor, i)));
}

/** Встроить ствол `guest` модом `mod` в его носитель. */
export async function embedIntegratedGun(actor, mod, guest) {
  const kind = mod?.system?.effects?.integratesWeapon;
  const host = actor?.items?.get(mod?.system?.installedOn ?? "");
  if (!kind || !host) { ui.notifications?.warn(`«${mod?.name ?? "Мод"}»: сначала установите мод на оружие.`); return false; }
  if (integratedProfileOf(host, mod.id)) { ui.notifications?.warn(`«${host.name}»: ствол уже встроен — сначала извлеките его.`); return false; }
  if (!guest || !integrateGuestOk(kind, guest, modNamesOn(actor, guest))) {
    ui.notifications?.warn(kind === "blade" ? "В рукоять встраивается пистолет с модификацией Компактное." : "В древко встраивается винтовка или пистолет.");
    return false;
  }
  const profile = buildIntegratedProfile(kind, guest.system, guest.name, mod.id, guest.toObject());
  await host.update({
    "system.profiles": [...(Array.isArray(host.system?.profiles) ? host.system.profiles : []), profile],
    "system.weight": (Number(host.system?.weight) || 0) + profile.integratedWeight
  });
  await host.unsetFlag?.(NS, "hudProfile");
  await guest.delete();
  await postTestCard(actor, {
    icon: rollIcon("wrench", "#ffb84d"),
    title: `${esc(mod.name)} — ${esc(actor.name)}`,
    threshold: `<div class="roll-threshold"><b>${esc(guest.name)}</b> встроено в <b>${esc(host.name)}</b>: −Accurate, +Inaccurate, Rld ${esc(profile.reload)}`
      + `${kind === "blade" ? ", Clip 1, стреляет только в Обратном Хвате" : ""}${profile.integratedBalance ? `, Баланс ${host.name} ${profile.integratedBalance}` : ""}.`
      + ` Стрелять — профиль «${esc(profile.label)}» в окне атаки.</div>`
  }, { sound: false });
  return true;
}

/** Извлечь ствол, встроенный модом `mod`, обратно отдельным предметом. */
export async function extractIntegratedGun(actor, mod, { silent = false } = {}) {
  const host = actor?.items?.get(mod?.system?.installedOn ?? "");
  const entry = host ? integratedProfileOf(host, mod.id) : null;
  if (!entry) { if (!silent) ui.notifications?.warn(`«${mod?.name ?? "Мод"}»: встроенного ствола нет.`); return false; }
  const { profile, idx } = entry;
  const data = profile.integratedSource ? structuredClone(profile.integratedSource) : null;
  if (data) {
    // Ствол-рукоятка держит в стволе 1 патрон из магазина пистолета: остальные возвращаются с ним (ревью 01.12).
    const srcCur = Number(data.system?.magazineCur) || 0, profCur = Number(profile.magazineCur) || 0;
    const magazineCur = profile.integrated === "blade" ? Math.max(0, srcCur - (Math.min(1, srcCur) - profCur)) : profCur;
    data.system = { ...(data.system ?? {}), magazineCur, loadedAmmoId: profile.loadedAmmoId || "", equipped: false };
    // Прежний _id: моды ствола (Компактное) привязаны к нему и снова стоят на нём.
    await actor.createEmbeddedDocuments("Item", [data], { keepId: true });
  }
  await host.update({
    "system.profiles": (host.system?.profiles ?? []).filter((_, i) => i !== idx),
    "system.weight": Math.max(0, (Number(host.system?.weight) || 0) - (Number(profile.integratedWeight) || 0))
  });
  await host.unsetFlag?.(NS, "hudProfile");
  if (!silent) await postTestCard(actor, {
    icon: rollIcon("wrench", "#ffb84d"),
    title: `${esc(mod.name)} — ствол извлечён`,
    threshold: `<div class="roll-threshold"><b>${esc(profile.integratedName || "Ствол")}</b> извлечён из <b>${esc(host.name)}</b> и вернулся на лист отдельным предметом.</div>`
  }, { sound: false });
  return true;
}

/** Кнопка мода: ствол встроен — извлечь; нет — окно выбора ствола и встроить. */
export async function toggleIntegratedGun(actor, mod) {
  if (!mod?.system?.effects?.integratesWeapon) return false;
  const host = actor?.items?.get(mod.system.installedOn ?? "");
  if (host && integratedProfileOf(host, mod.id)) return extractIntegratedGun(actor, mod);
  const guests = integrateCandidates(actor, mod);
  if (!guests.length) {
    ui.notifications?.warn(mod.system.effects.integratesWeapon === "blade"
      ? "Нет пистолета с модификацией Компактное, который можно встроить в рукоять."
      : "Нет винтовки или пистолета, которые можно встроить в древко.");
    return false;
  }
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `${mod.name}: встроить ствол` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<div class="wh-holo-dialog"><p>Ствол (уйдёт с листа в «${esc(host?.name ?? "оружие")}», вернуть — кнопкой «Извлечь»):</p>
      <select class="integrate-guest" style="width:100%">${guests.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</select></div>`,
    buttons: [
      { action: "ok", label: "Встроить", default: true, callback: (event, button) => button.form.querySelector(".integrate-guest")?.value || false },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    rejectClose: false
  });
  if (!res || res === "cancel") return false;
  return embedIntegratedGun(actor, mod, actor.items.get(res));
}
