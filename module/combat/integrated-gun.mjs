// module/combat/integrated-gun.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Встроить ствол» / «Извлечь» для модов Shaftgun / Древкопушка и Handlegun /
//  Ствол-рукоятка (core стр. 222, вариант Б Сергея 01.12). Правило и профиль —
//  rules/integrated-gun.mjs; образец потока — Тандем (combat/tandem.mjs).
//  Кнопка — .weapon-mod-integrate в подстроке мода на вкладке Снаряжение
//  (sheets/tabs/gear.mjs). Время работы считает стол. Те же кнопки у модов винтовки Комби
//  (подствольник) и Штык/Пилоштык/Силовой Штык (core стр. 199, вариант А Сергея 08.12); их замена
//  в бою — через шлюз Полевой Сборки (combat/field-assembly.mjs, core стр. 84).
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { integrateGuestOk, buildIntegratedProfile, integratedProfileOf, integratedGuestData, orphanIntegratedIdx, otherUnderbarrel, INTEGRATE_UI,
  BARREL_SWAP, barrelSwapOk, danglingModIds } from "../rules/integrated-gun.mjs";
import { tandemGuestData } from "../rules/tandem.mjs";

const NS = "warhammer-dbc";

/** Подписи по виду встраивания: что встраиваем, куда и отказы. */
const KIND_TEXT = {
  polearm: { verb: "встроить ствол", bad: "В древко встраивается винтовка или пистолет.",
    none: "Нет винтовки или пистолета, которые можно встроить в древко." },
  blade: { verb: "встроить ствол", bad: "В рукоять встраивается пистолет с модификацией Компактное.",
    none: "Нет пистолета с модификацией Компактное, который можно встроить в рукоять." },
  combi: { verb: "поставить подствольник",
    bad: "Подствольник — оружие со свойством Combi; на пистолет — только с модификацией Компактное, легионный — только на легионное оружие.",
    none: "Нет оружия со свойством Combi, которое можно поставить подствольником (на пистолет — только с Компактным, легионное — только на легионное)." },
  bayonet: { verb: "примкнуть штык", bad: "Примкнуть можно только штык под эту винтовку: «(Винтовка)» — на винтовку, «(Дл. Винтовка)» — на длинную.",
    none: "Нет штыка, который можно примкнуть к этой винтовке." }
};
const textOf = kind => ({ ...(INTEGRATE_UI[kind] ?? INTEGRATE_UI.polearm), ...(KIND_TEXT[kind] ?? KIND_TEXT.polearm) });

/** Крепление подствольника этого мода: Спиральный Магазин (core стр. 200) — "helical". */
const mountOf = mod => (mod?.system?.effects?.helicalMount ? "helical" : "");

const modNamesOn = (actor, weapon) => [...(actor?.items ?? [])]
  .filter(i => i.type === "weaponMod" && i.system?.installedOn === weapon.id).map(i => i.name);

/** Стволы, которые этот мод может встроить (кроме самого носителя). */
export function integrateCandidates(actor, mod) {
  const kind = mod?.system?.effects?.integratesWeapon;
  if (!kind) return [];
  const hostSys = actor?.items?.get?.(mod.system?.installedOn ?? "")?.system ?? null;
  return [...(actor?.items ?? [])].filter(i => i.id !== mod.system?.installedOn
    && integrateGuestOk(kind, i, modNamesOn(actor, i), hostSys, { mount: mountOf(mod) }));
}

const underbarrelTaken = (host, other) =>
  ui.notifications?.warn(`«${host.name}»: подствольник уже стоит («${other}») — ${host.system?.profiles?.length > 1 ? "больше не встанет" : "на оружии он один"}.`);

/** Встроить ствол `guest` модом `mod` в его носитель. */
export async function embedIntegratedGun(actor, mod, guest) {
  const kind = mod?.system?.effects?.integratesWeapon;
  const host = actor?.items?.get(mod?.system?.installedOn ?? "");
  if (!kind || !host) { ui.notifications?.warn(`«${mod?.name ?? "Мод"}»: сначала установите мод на оружие.`); return false; }
  const txt = textOf(kind);
  if (integratedProfileOf(host, mod.id)) { ui.notifications?.warn(`«${host.name}»: ${txt.what.toLowerCase()} уже стоит — сначала извлеките.`); return false; }
  const other = kind === "combi" ? otherUnderbarrel(host, mod.id, { mount: mountOf(mod) }) : "";
  if (other) { underbarrelTaken(host, other); return false; }
  if (!guest || !integrateGuestOk(kind, guest, modNamesOn(actor, guest), host.system, { mount: mountOf(mod) })) {
    ui.notifications?.warn(txt.bad);
    return false;
  }
  return embedInto(actor, host, kind, mod.id, mod.name, guest, mountOf(mod));
}

async function embedInto(actor, host, kind, modId, title, guest, mount = "") {
  const profile = buildIntegratedProfile(kind, guest.system, guest.name, modId, guest.toObject(),
    { hostClass: host.system?.weaponClass, hostSys: host.system, mount });
  await host.update({
    "system.profiles": [...(Array.isArray(host.system?.profiles) ? host.system.profiles : []), profile],
    "system.weight": (Number(host.system?.weight) || 0) + profile.integratedWeight
  });
  await host.unsetFlag?.(NS, "hudProfile");
  await guest.delete({ [KEEP_INTEGRATED]: true });
  await postTestCard(actor, {
    icon: rollIcon("wrench", "#ffb84d"),
    title: `${esc(title)} — ${esc(actor.name)}`,
    threshold: (kind === "combi" || kind === "bayonet")
      ? `<div class="roll-threshold"><b>${esc(guest.name)}</b> ${kind === "bayonet" ? "примкнут к" : "поставлен под"} <b>${esc(host.name)}</b>.`
        + (modId === BARREL_SWAP ? " Вместо ствола: Twin-Linked и второй магазин сняты, пока подствольник стоит (core стр. 171)." : "")
        + ` ${kind === "bayonet" ? "Бить" : "Стрелять"} — профиль «${esc(profile.label)}» в окне атаки или в HUD.</div>`
      : `<div class="roll-threshold"><b>${esc(guest.name)}</b> встроено в <b>${esc(host.name)}</b>: −Accurate, +Inaccurate, Rld ${esc(profile.reload)}`
      + `${kind === "blade" ? ", Clip 1, стреляет только в Обратном Хвате" : ""}${profile.integratedBalance ? `, Баланс ${host.name} ${profile.integratedBalance}` : ""}.`
      + ` Стрелять — профиль «${esc(profile.label)}» в окне атаки.</div>`
  }, { sound: false });
  return true;
}

/** Извлечь ствол, встроенный модом `mod`, обратно отдельным предметом. */
export async function extractIntegratedGun(actor, mod, { silent = false } = {}) {
  const host = actor?.items?.get(mod?.system?.installedOn ?? "");
  return extractFrom(actor, host, mod?.id, mod?.name ?? "Мод", { silent });
}

async function extractFrom(actor, host, modId, title, { silent = false } = {}) {
  const entry = host ? integratedProfileOf(host, modId) : null;
  if (!entry) { if (!silent) ui.notifications?.warn(`«${title}»: встроенного оружия нет.`); return false; }
  const { profile, idx } = entry;
  const data = integratedGuestData(profile);
  // Прежний _id: моды ствола (Компактное) привязаны к нему и снова стоят на нём.
  if (data) await actor.createEmbeddedDocuments("Item", [data], { keepId: true });
  await host.update({
    "system.profiles": (host.system?.profiles ?? []).filter((_, i) => i !== idx),
    "system.weight": Math.max(0, (Number(host.system?.weight) || 0) - (Number(profile.integratedWeight) || 0))
  });
  await host.unsetFlag?.(NS, "hudProfile");
  if (!silent) await postTestCard(actor, {
    icon: rollIcon("wrench", "#ffb84d"),
    title: `${esc(title)} — ${textOf(profile.integrated).what.toLowerCase()} снят`,
    threshold: `<div class="roll-threshold"><b>${esc(profile.integratedName || "Ствол")}</b> снят с <b>${esc(host.name)}</b> и вернулся на лист отдельным предметом.`
      + `${modId === BARREL_SWAP ? " Ствол на месте: Twin-Linked и второй магазин вернулись." : ""}</div>`
  }, { sound: false });
  return true;
}

/** Опция удаления «гость уходит внутрь другого оружия» — встроенное в нём не возвращать (оно едет внутри). */
export const KEEP_INTEGRATED = "wdbcKeepIntegrated";

/**
 * Носитель удалён (выбросили, отдали, продали, украли — П25.3 вариант А Сергея 08.12): встроенные
 * штык, подствольник, ствол и оружие из Тандема возвращаются на лист отдельными предметами с прежними id.
 */
export async function returnIntegratedGuests(host, options = {}) {
  const actor = host?.parent;
  if (!actor || host.type !== "weapon" || options?.[KEEP_INTEGRATED]) return [];
  const guests = (host.system?.profiles ?? []).map(p => (p?.integratedModId ? integratedGuestData(p) : tandemGuestData(p)))
    .filter(d => d && !actor.items.get(d._id));
  if (!guests.length) return [];
  await actor.createEmbeddedDocuments("Item", guests, { keepId: true });
  await postTestCard(actor, {
    icon: rollIcon("wrench", "#ffb84d"),
    title: `${esc(host.name)} — встроенное снято`,
    threshold: `<div class="roll-threshold">${guests.map(g => `<b>${esc(g.name)}</b>`).join(", ")}: снято с «${esc(host.name)}» и осталось на листе отдельным предметом.</div>`
  }, { sound: false });
  return guests;
}

/** Моды удалённого (отданного, проданного) оружия остаются на листе свободными (QA R4 08.12). */
export async function freeDanglingMods(actor) {
  const ids = danglingModIds(actor?.items);
  if (ids.length) await actor.updateEmbeddedDocuments("Item", ids.map(id => ({ _id: id, "system.installedOn": "" })));
  return ids;
}

/**
 * Копия носителя без своего мода (передача, продажа, дубликат) — без встроенного: оно осталось у прежнего владельца.
 * `returnGuests` — тот же предмет вернулся (keepId: извлекли из Тандема/Древкопушки, а мод за это время сняли):
 * встроенное больше нигде не лежит — оно возвращается на лист, а не пропадает.
 */
export async function stripOrphanIntegrated(host, { returnGuests = false } = {}) {
  const actor = host?.parent;
  if (!actor || host.type !== "weapon") return false;
  const drop = new Set(orphanIntegratedIdx(host, actor.items, { keepBarrel: returnGuests }));
  if (!drop.size) return false;
  const list = host.system.profiles;
  if (returnGuests) {
    const guests = [...drop].map(i => integratedGuestData(list[i])).filter(d => d && !actor.items.get(d._id));
    if (guests.length) await actor.createEmbeddedDocuments("Item", guests, { keepId: true });
  }
  const weight = list.reduce((w, p, i) => w - (drop.has(i) ? Number(p.integratedWeight) || 0 : 0), Number(host.system?.weight) || 0);
  await host.update({ "system.profiles": list.filter((_, i) => !drop.has(i)), "system.weight": Math.max(0, weight) });
  await host.unsetFlag?.(NS, "hudProfile");
  return true;
}

/** Кнопка мода: ствол встроен — извлечь; нет — окно выбора ствола и встроить. */
export async function toggleIntegratedGun(actor, mod) {
  const kind = mod?.system?.effects?.integratesWeapon;
  if (!kind) return false;
  const txt = textOf(kind);
  const host = actor?.items?.get(mod.system.installedOn ?? "");
  const embedded = !!(host && integratedProfileOf(host, mod.id));
  const other = !embedded && kind === "combi" ? otherUnderbarrel(host, mod.id, { mount: mountOf(mod) }) : "";
  if (other) { underbarrelTaken(host, other); return false; }
  const guests = embedded ? [] : integrateCandidates(actor, mod);
  if (!embedded && !guests.length) { ui.notifications?.warn(txt.none); return false; }
  // Полевая Сборка (core стр. 84): в бою штык и подствольник меняются только с Талантом, полное действие.
  const { fieldAssemblyGate } = await import("./field-assembly.mjs");
  if (embedded) return await fieldAssemblyGate(mod, host) ? extractIntegratedGun(actor, mod) : false;
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `${mod.name}: ${txt.verb}` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<div class="wh-holo-dialog"><p>${txt.what} (уйдёт с листа в «${esc(host?.name ?? "оружие")}», вернуть — кнопкой «Извлечь»):</p>
      <select class="integrate-guest" style="width:100%">${guests.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</select></div>`,
    buttons: [
      { action: "ok", label: kind === "bayonet" ? "Примкнуть" : "Встроить", default: true, callback: (event, button) => button.form.querySelector(".integrate-guest")?.value || false },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    rejectClose: false
  });
  if (!res || res === "cancel") return false;
  // Шлюз после выбора: «Отмена» полного действия не стоит.
  if (!await fieldAssemblyGate(mod, host ?? null)) return false;
  return embedIntegratedGun(actor, mod, actor.items.get(res));
}

// ── Комби-Болтер (core стр. 171, К-Р3 Сергея 08.12) ─────────────────────────────────────────────
// «Один из стволов комби-болтера может быть заменен комби-подствольником, как если бы у него была модификация
// Комби, но оружие при этом теряет свойство Twin-Linked и второй магазин». Мода нет: профиль помечен BARREL_SWAP,
// Twin-Linked снимает getModEffects (combat/weapon-mods.mjs). Кнопка — .weapon-replace-barrel (sheets/tabs/gear.mjs).

/** Ложный «мод Комби» для шлюза Полевой Сборки: замена ствола — та же пересборка подствольника. */
const barrelMod = (actor, host) => ({ type: "weaponMod", parent: actor, name: host.name, system: { effects: { integratesWeapon: "combi" } } });

/** Подствольники, которые можно поставить вместо ствола Комби-Болтера. */
export function barrelSwapCandidates(actor, host) {
  if (!barrelSwapOk(host) || otherUnderbarrel(host, BARREL_SWAP)) return [];
  return [...(actor?.items ?? [])].filter(i => i.id !== host.id && integrateGuestOk("combi", i, modNamesOn(actor, i), host.system));
}

/** Поставить `guest` вместо ствола Комби-Болтера. */
export async function embedBarrelSwap(actor, host, guest) {
  if (!barrelSwapOk(host)) { ui.notifications?.warn(`«${host?.name ?? "Оружие"}»: ствол заменяется только у Комби-Болтера, и только один.`); return false; }
  const other = otherUnderbarrel(host, BARREL_SWAP);
  if (other) { underbarrelTaken(host, other); return false; }
  if (!guest || !integrateGuestOk("combi", guest, modNamesOn(actor, guest), host.system)) { ui.notifications?.warn(textOf("combi").bad); return false; }
  return embedInto(actor, host, "combi", BARREL_SWAP, `${host.name}: замена ствола`, guest);
}

/** Вернуть ствол Комби-Болтера: подствольник — обратно на лист. */
export const extractBarrelSwap = (actor, host, opts) => extractFrom(actor, host, BARREL_SWAP, `${host?.name ?? "Оружие"}: замена ствола`, opts);

/** Кнопка «Заменить ствол» / «Извлечь» на строке Комби-Болтера. */
export async function toggleBarrelSwap(actor, host) {
  if (!host) return false;
  const { fieldAssemblyGate } = await import("./field-assembly.mjs");
  if (integratedProfileOf(host, BARREL_SWAP)) return await fieldAssemblyGate(barrelMod(actor, host), host) ? extractBarrelSwap(actor, host) : false;
  const other = otherUnderbarrel(host, BARREL_SWAP);
  if (other) { underbarrelTaken(host, other); return false; }
  const guests = barrelSwapCandidates(actor, host);
  if (!guests.length) { ui.notifications?.warn(textOf("combi").none); return false; }
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: `${host.name}: заменить ствол` },
    classes: ["warhammer-dbc", "wh-holo"],
    content: `<div class="wh-holo-dialog"><p>Подствольник встанет вместо одного ствола (уйдёт с листа, вернуть — «Извлечь»).
      Пока он стоит, <b>${esc(host.name)}</b> теряет Twin-Linked и второй магазин (core стр. 171).</p>
      <select class="integrate-guest" style="width:100%">${guests.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}</select></div>`,
    buttons: [
      { action: "ok", label: "Заменить", default: true, callback: (event, button) => button.form.querySelector(".integrate-guest")?.value || false },
      { action: "cancel", label: "Отмена", callback: () => false }
    ],
    rejectClose: false
  });
  if (!res || res === "cancel") return false;
  if (!await fieldAssemblyGate(barrelMod(actor, host), host)) return false;
  return embedBarrelSwap(actor, host, actor.items.get(res));
}
