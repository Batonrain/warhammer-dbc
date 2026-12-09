// module/combat/maneuver-talents.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Таланты Пилота на манёвр (core стр. 62):
//   • Преодолеть Предел / Push the Limit — раз в Раунд +10 к тесту Operate на
//     манёвр; Провал — 1 непоглощаемого урона в Шасси за каждый Провал;
//   • Держитесь! / Hold Harder! — раз в Раунд +20; Провал — Критический Эффект
//     1d5 в Шасси.
//  Манёвр здесь — Вираж и Трудный Ландшафт (combat/vehicle.mjs): окно с галочками
//  открывается водителю перед броском, последствия провала пишутся сами.
//  «Шасси» на листе машины — Ходовая (constants/vehicle.mjs, ключ track).
//  Обе галочки сразу — книга не запрещает: два разных Таланта.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { getVehicleCrit } from "../constants/vehicle.mjs";
import { hasItemNamed } from "../rules/req-atom.mjs";
import { isCapabilityAvailable, markCapabilityUsed } from "../rules/cooldown.mjs";

export const MANEUVER_TALENTS = [
  { key: "pilot.pushTheLimit", name: "Push the Limit", label: "Преодолеть Предел", bonus: 10, risk: "провал — 1 урона в Ходовую за каждый Провал" },
  { key: "pilot.holdHarder",   name: "Hold Harder!",   label: "Держитесь!",        bonus: 20, risk: "провал — Критический Эффект 1d5 в Ходовую" }
];

/** Таланты водителя, которые можно применить сейчас (раз в Раунд каждый). */
export function maneuverTalentsReady(driver) {
  if (!driver) return [];
  return MANEUVER_TALENTS.filter(t => hasItemNamed(driver, t.name, ["talent"]) && isCapabilityAvailable(driver, t.key, "round"));
}

/**
 * Спросить водителя, что применить. Ничего не доступно — окна нет.
 * @returns {Promise<{bonus:number, used:object[]}>}
 */
export async function askManeuverTalents(driver, what) {
  const ready = maneuverTalentsReady(driver);
  if (!ready.length) return { bonus: 0, used: [] };
  const rows = ready.map(t =>
    `<label style="display:block"><input type="checkbox" name="maneuver" value="${t.key}"> ${esc(t.label)}: <b>+${t.bonus}</b> (${esc(t.risk)})</label>`).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    window: { title: `${what} — ${driver.name}` },
    content: `<p>Раз в Раунд к этому манёвру:</p>${rows}`,
    buttons: [
      { action: "ok", label: "Бросить", default: true,
        callback: (_ev, button) => [...button.form.querySelectorAll('input[name="maneuver"]:checked')].map(i => i.value) },
      { action: "none", label: "Без Талантов" }
    ],
    rejectClose: false
  }).catch(() => null);
  const used = ready.filter(t => Array.isArray(picked) && picked.includes(t.key));
  for (const t of used) await markCapabilityUsed(driver, t.key, "round");
  return { bonus: used.reduce((s, t) => s + t.bonus, 0), used };
}

/**
 * Последствия проваленного манёвра: урон в Ходовую и Критический Эффект.
 * @param {(vehicle:object, n:number)=>Promise<object>} applyLoss combat/vehicle.mjs::applyStructureLoss
 * @returns {Promise<string>} строки карточки
 */
export async function maneuverFailureHtml(vehicle, used, failures, applyLoss) {
  const out = [];
  if (used?.some(t => t.key === "pilot.pushTheLimit") && failures > 0) {
    const res = await applyLoss(vehicle, failures);
    const crit = res?.gotCritical ? getVehicleCrit("track", res.newCritical) : null;
    out.push(`<div class="roll-allout-note">Преодолеть Предел: Ходовая получила <b>${failures}</b> непоглощаемого урона (Структура ${res?.currentValue ?? "?"} → ${res?.newValue ?? "?"}).${
      crit ? ` Критический Эффект — ${crit.label} (${crit.level}): ${crit.text}` : ""}</div>`);
  }
  if (used?.some(t => t.key === "pilot.holdHarder")) {
    const roll = await new Roll("1d5").evaluate();
    const crit = getVehicleCrit("track", roll.total);
    out.push(`<div class="dmg-critical-block"><b>Держитесь! — Критический Эффект 1d5 (${roll.total}) — ${crit.label}</b><div class="roll-crit-effect">${crit.text}</div></div>`);
  }
  return out.join("");
}

/** Слагаемые порога для карточки. */
export const maneuverParts = used => (used ?? []).map(t => `${t.label} +${t.bonus}`);
