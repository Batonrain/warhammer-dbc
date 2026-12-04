// module/combat/psy-arms.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психосилы-облики (rules/psy-arms.mjs) — обвязка Foundry: предметы после успешной
//  манифестации, джеты Верхом на Пламени, тень Мрачной Формы, лезвия Вихря, Непобедимый.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { summonsOf, summonedBy, summonFlagData } from "../rules/summoned-weapon.mjs";
import { psyArmOf, psyArmItems, weaponArm, bladesAttackedMods, mergedWithShadow, powerArmouredLocations, psyFateOf, JETS_BUSY_FLAG } from "../rules/psy-arms.mjs";
import { conditionApplyFields } from "../sheets/tabs/conditions.mjs";
import { isRoundCapabilityAvailable, markRoundCapabilityUsed } from "../apps/game-session.mjs";
import { psyTailButton, canWrite, tokenDocOf, combatNow } from "./psy-tails.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const jetButtons = (actor, item, pr) => [
  psyTailButton("jetsEngine", `Джеты — двигатели: Flyer (${2 * pr})`, { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr }),
  psyTailButton("jetsArms", "Джеты — оружие: два огненных пистолета", { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr })
].join("");
const shadowButtons = (actor, item, pr) => [
  psyTailButton("shadowMerge", "Слиться с тенью (полудействие)", { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr }, "Тень предмета или существа, отличающегося не больше чем на 1 Размер."),
  psyTailButton("shadowJump", `Прыжок в другую тень (≤${5 * pr} м, полудействие)`, { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr }),
  psyTailButton("shadowLeave", "Материализоваться (свободное)", { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr })
].join("");

const NOTES = {
  phantomFlame: "Сфера — источник Открытого Пламени: силы Пиромантии этого типа из неё Незримы.",
  whiteFlame: "Сгусток — источник Открытого Пламени: силы Пиромантии этого типа получают Blinding (0) и Flame (2d10).",
  electricArc: "Две руки с открытой плотью (или «Вторая Кожа»); не в вакууме и не под водой.",
  bladestorm: "Атакующим псайкера −2 за лезвие. Стрельба тратит лезвия; одиночные в рукопашной — нет.",
  awareness: "Unnatural P и Инициатива +Успехи — сами, пока сила поддерживается.",
  precision: "Штрафы Избирательных и малого Размера цели меньше — сами, пока сила поддерживается."
};

/** Удавшаяся манифестация: предметы силы на псайкера. @returns {Promise<boolean>} */
export async function psyArmOnSuccess(actor, power, { epr = 0 } = {}) {
  const key = psyArmOf(power);
  if (!key || ["doom", "expertise", "invictus"].includes(key)) return false;
  const pr = Math.max(0, num(epr));
  if (!power.system?.isSustained) await power.update({ "system.isSustained": true });
  const old = summonsOf(actor, power.id);
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  const data = psyArmItems(key, power, { pr, tb: num(actor.system?.characteristics?.t?.bonus), wb: num(actor.system?.characteristics?.wp?.bonus) });
  if (data.length) await actor.createEmbeddedDocuments("Item", data);
  if (key === "bladestorm") await power.update({ [`flags.${NS}.attackedMods`]: bladesAttackedMods(pr) });
  if (key === "ridingFlame" && !actor.system?.conditions?.burning) {
    const fields = conditionApplyFields("burning", null, actor);
    if (Object.keys(fields).length) await actor.update(fields);
  }
  if (key === "tkHands") return true; // карточку пишет apps/telekinetic-blades.mjs
  await postTestCard(actor, { title: `${esc(power.name)} — ${esc(actor.name)}`,
    lines: [
      ...data.filter(d => d.type === "weapon").map(d => line(`<b>${esc(d.name)}</b>: ${esc(d.system.damage)}, Pen ${d.system.penetration}.`)),
      ...(key === "umbralForm" ? [line(`Сквозной чародейский щит 1-${data[0].system.ratingMax}, не перегружается; иммунитет к E(Ls).`)] : []),
      ...(key === "ridingFlame" ? [line(`Flyer (${pr}); псайкер горит, потушить нельзя, пока сила держится.`)] : []),
      ...(NOTES[key] ? [line(NOTES[key])] : [])
    ],
    sections: [key === "ridingFlame" ? jetButtons(actor, power, pr) : key === "umbralForm" ? shadowButtons(actor, power, pr) : ""].filter(Boolean)
  }, { sound: false });
  return true;
}

/** Начало своего Хода: напомнить выбор джетов и тени. Зовёт psyFieldsTurnStart (активный ГМ). */
export async function psyArmsTurnStart(actor) {
  for (const item of actor?.items ?? []) {
    const key = item.system?.isSustained ? psyArmOf(item) : "";
    if (key !== "ridingFlame" && !(key === "umbralForm" && mergedWithShadow(actor))) continue;
    const pr = num(item.system.sustainedEpr);
    await postTestCard(actor, { title: `${esc(item.name)} — ${esc(actor.name)}`,
      sections: [key === "ridingFlame" ? jetButtons(actor, item, pr) : shadowButtons(actor, item, pr)] }, { sound: false });
  }
}

/** Кнопки обликов; false — не наша. */
export async function resolveArmButton(ds, { caster, item, pr }) {
  if (!["jetsEngine", "jetsArms", "shadowMerge", "shadowJump", "shadowLeave"].includes(ds.kind)) return (await import("./psy-body.mjs")).resolveBodyButton(ds, { caster, item, pr });
  if (!caster || !item || !canWrite(caster)) return true;
  if (!item.system?.isSustained) { ui.notifications.warn(`⚠️ «${item.name}» больше не поддерживается.`); return true; }
  if (ds.kind.startsWith("jets")) await setJets(caster, item, pr, ds.kind === "jetsEngine");
  else await shadow(ds.kind, caster, item, pr);
  return true;
}

async function setJets(caster, item, pr, engine) {
  const mine = summonsOf(caster, item.id);
  await caster.updateEmbeddedDocuments("Item", mine.map(i => (i.type === "trait"
    ? { _id: i.id, "system.rating": engine ? 2 * pr : pr } : { _id: i.id, [`flags.${NS}.${JETS_BUSY_FLAG}`]: engine })));
  ui.notifications.info(engine ? `${caster.name}: джеты — двигатели, Flyer (${2 * pr}).` : `${caster.name}: джеты — оружие, Flyer (${pr}).`);
}

async function shadow(kind, caster, item, pr) {
  const merged = [...caster.items].filter(i => summonedBy(i)?.kind === "umbralMerged");
  if (kind === "shadowLeave") {
    if (merged.length) await caster.deleteEmbeddedDocuments("Item", merged.map(i => i.id));
    return;
  }
  if (kind === "shadowMerge" && merged.length) { ui.notifications.warn(`${caster.name}: уже слит с тенью.`); return; }
  if (kind === "shadowJump" && !merged.length) { ui.notifications.warn(`${caster.name}: прыжок — только из тени, сперва слейтесь с ней.`); return; }
  let point = null;
  const doc = tokenDocOf(caster);
  const { pickTeleportPoint, teleportToken } = await import("./token-teleport.mjs");
  if (kind === "shadowJump") {
    if (!doc) return;
    point = await pickTeleportPoint();
    if (!point) return;
  }
  const { spendActionPoints } = await import("./action-economy.mjs");
  if (combatNow() && !(await spendActionPoints(caster, 1))) { ui.notifications.warn("⚠️ Не хватает ОД (полудействие)."); return; }
  if (point) {
    const r = await teleportToken(doc, point, { maxMeters: 5 * pr, walls: false });
    if (!r?.ok) ui.notifications.warn(`Тень дальше ${5 * pr} м — прыжок не удался.`);
    return;
  }
  await caster.createEmbeddedDocuments("Item", [{ name: "Merged with Shadow / Слит с тенью", type: "trait", img: "icons/svg/mystery-man.svg",
    system: { benefit: "Неотличим от тени, движется вместе с ней; физических действий совершать не может. Атака по тени попадает по псайкеру." },
    flags: { [NS]: summonFlagData({ sourceId: item.id, kind: "umbralMerged", psychic: true }) } }]);
}

/** Лезвия Вихря истрачены или прибавились: очередь «все», штраф атакующим, развеивание. */
export async function bladesChanged(weapon, changes) {
  if (weaponArm(weapon) !== "bladestorm" || changes?.system?.magazineCur === undefined || !weapon.actor) return;
  const power = weapon.actor.items.get(summonedBy(weapon)?.sourceId);
  const left = num(weapon.system.magazineCur);
  if (!power) return;
  if (left <= 0) { await power.update((await import("./psychic-sustain.mjs")).sustainOffPatch(power)); return; }
  await weapon.update({ "system.rof_full": left });
  await power.update({ [`flags.${NS}.attackedMods`]: bladesAttackedMods(left) });
}

/** Стрелять джетом, занятым тягой, и бить из тени нельзя — текст отказа. */
export function armAttackBlocked(actor, weapon) {
  if (weapon?.flags?.[NS]?.[JETS_BUSY_FLAG]) return "джеты работают двигателями до следующего выбора";
  if (mergedWithShadow(actor)) return "слит с тенью — физических действий нет (материализуйтесь)";
  return "";
}

// ── Непобедимый ─────────────────────────────────────────────────────────────

const INVICTUS_ROUND = "psy.invictus";

/** Раз в Раунд цель Непобедимого переносит попадание на часть тела в силовой броне. */
export async function invictusOffer(actor, hitLocation) {
  const same = { hitLocation, note: "" };
  if (!actor || !psyFateOf(actor, "invictus") || !isRoundCapabilityAvailable(actor, INVICTUS_ROUND)) return same;
  const where = powerArmouredLocations(actor, hitLocation);
  if (!where.length) return same;
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Непобедимый" }, rejectClose: false,
    content: `<p>${esc(actor.name)}: попадание — ${esc(hitLocation)}. Раз в Раунд его можно принять на часть тела в силовой броне.</p>`,
    buttons: [...where.map(l => ({ action: l, label: l })), { action: "no", label: "Не менять", default: true }]
  }).catch(() => null);
  if (!where.includes(choice)) return same;
  await markRoundCapabilityUsed(actor, INVICTUS_ROUND);
  return { hitLocation: choice, note: `🛡 Непобедимый: попадание «${hitLocation}» принято на «${choice}» (раз в Раунд).` };
}
