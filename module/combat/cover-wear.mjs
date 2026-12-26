// module/combat/cover-wear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «🧱 Выстрелы в укрытие (N)» — Стрельба на Насыщение (core стр. 80): половина
//  непопавших выстрелов очереди (окр.▲) «попадает в укрытие цели или другое
//  укрытие в 2м от основной цели по выбору персонажа». Справка Аудита «Износ
//  укрытий» п.1, макет UI п.4 (одобрен Сергеем 01.12).
//
//  Кнопка в карточке атаки (combat/attack.mjs) несёт формулу урона одного
//  выстрела, Pen, Взрыв и тип урона. Нажатие: выбор зоны Укрытия (где стоит
//  цель или в 2 м от неё; ГМ — любая на сцене), на каждый выстрел — бросок
//  урона против AP зоны × множитель Взрыва − Pen; пробивающий снимает 1 AP
//  (Звёздные Фантомы — 2, Павеза — 0). Зону правит ГМ; игроку — строка
//  «ГМ — снимите N AP». Урон по укрытию не идёт через Поглощение актора.
//  Не сделано (Разобрать): огонь на подавление («каждый промах повреждает
//  укрытие в области подавления») — у подавления нет числа промахов.
// ════════════════════════════════════════════════════════════════════════════

import { COVER_TYPE } from "../regions/cover.mjs";
import { coverApMaxOf, coverBlastMult, coverShotPierces, coverWearLoss, isStarPhantomsCulture } from "../rules/cover-wear.mjs";
import { cultureKeyOf } from "../rules/legion-culture.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollModeData } from "../helpers/test-card.mjs";

const NEAR_M = 2;

/** Кнопка карточки атаки. */
export function coverShotsButtonHtml({ n = 0, formula = "", pen = 0, blast = 0, damageType = "", damageSubtype = "",
  attackerUuid = "", targetTokenUuid = "", weaponName = "" } = {}) {
  if (!(Number(n) > 0) || !formula) return "";
  return `<button class="wh-cover-shots-btn" type="button" data-n="${Number(n)}" data-formula="${esc(formula)}" data-pen="${Number(pen) || 0}"
    data-blast="${Number(blast) || 0}" data-damage-type="${esc(damageType)}" data-damage-subtype="${esc(damageSubtype)}"
    data-attacker-uuid="${esc(attackerUuid)}" data-target-token-uuid="${esc(targetTokenUuid)}" data-weapon-name="${esc(weaponName)}">🧱 Выстрелы в укрытие (${Number(n)})</button>`;
}

/**
 * Итог серии выстрелов по зоне (чистая функция): сколько AP снято и строки бросков.
 * @param {number[]} damages — урон каждого выстрела
 */
export function coverShotsResult(damages, { ap = 0, mult = 1, pen = 0, loss = 1, noWear = false } = {}) {
  let left = Math.max(0, Number(ap) || 0);
  const lines = [];
  for (const [i, d] of damages.entries()) {
    const pierces = left > 0 && coverShotPierces(d, left, { mult, pen });
    const lost = pierces && !noWear ? Math.min(left, loss) : 0;
    left -= lost;
    lines.push(`Выстрел ${i + 1}: ${d} против ${left + lost}×${mult}−${pen} — ${pierces ? (noWear ? "пробил, но Павеза не изнашивается" : `пробил, −${lost} AP`) : "не пробил"}`);
  }
  return { left, lost: Math.max(0, (Number(ap) || 0) - left), lines };
}

/** Зоны Укрытия, в которых стоит цель или до которых ≤ 2 м (ГМ — все на сцене). */
function candidateZones(targetToken) {
  const scene = targetToken?.parent ?? globalThis.canvas?.scene;
  const out = [];
  const ppm = (Number(scene?.grid?.size) || 100) / (Number(scene?.grid?.distance) || 1);
  const c = targetToken?.object?.center ?? { x: (targetToken?.x ?? 0), y: (targetToken?.y ?? 0) };
  for (const region of scene?.regions ?? []) for (const behavior of region.behaviors ?? []) {
    if (behavior.type !== COVER_TYPE || behavior.disabled) continue;
    const inside = targetToken?.regions?.has?.(region);
    let near = inside;
    if (!near) for (let a = 0; a < 16 && !near; a++) {
      const x = c.x + Math.cos(a * Math.PI / 8) * NEAR_M * ppm, y = c.y + Math.sin(a * Math.PI / 8) * NEAR_M * ppm;
      near = region.testPoint?.({ x, y, elevation: targetToken?.elevation ?? 0 });
    }
    if (near || globalThis.game?.user?.isGM) out.push({ region, behavior, inside: !!inside, near: !!near });
  }
  return out.sort((a, b) => (b.inside - a.inside) || (b.near - a.near));
}

/** Обработчик кнопки (module/hooks.mjs). @returns {Promise<boolean>} выстрелы сделаны (иначе кнопка не гаснет) */
export async function fireCoverShots(ds) {
  const targetToken = ds.targetTokenUuid ? await fromUuid(ds.targetTokenUuid).catch(() => null) : null;
  const zones = candidateZones(targetToken);
  if (!zones.length) { ui.notifications?.warn("Рядом с целью нет зоны Укрытия (в 2 м) — выстрелы ушли в никуда."); return false; }
  let pick = zones[0];
  if (zones.length > 1) {
    const idx = await foundry.applications.api.DialogV2.wait({
      window: { title: "Выстрелы в укрытие: какая зона" },
      content: `<select name="z">${zones.map((z, i) => `<option value="${i}">${esc(z.region.name || "Укрытие")} — AP ${Number(z.behavior.system?.coverAp) || 0}${z.inside ? " (цель в ней)" : z.near ? " (в 2 м)" : " (дальше — с разрешения МИ)"}</option>`).join("")}</select>`,
      buttons: [{ action: "ok", label: "Стрелять", default: true, callback: (_e, b) => b.form.querySelector('[name="z"]')?.value },
        { action: "cancel", label: "Отмена", callback: () => null }],
      rejectClose: false
    });
    if (idx == null) return false;
    pick = zones[Number(idx)] ?? zones[0];
  }
  const attackerRaw = ds.attackerUuid ? await fromUuid(ds.attackerUuid).catch(() => null) : null;
  const attacker = attackerRaw?.actor ?? attackerRaw;
  const n = Math.max(0, Number(ds.n) || 0);
  const rolls = [];
  for (let i = 0; i < n; i++) rolls.push(await new Roll(ds.formula || "0").evaluate());
  const sys = pick.behavior.system ?? {};
  const res = coverShotsResult(rolls.map(r => r.total), {
    ap: Number(sys.coverAp) || 0,
    mult: coverBlastMult({ blast: ds.blast, damageType: ds.damageType, damageSubtype: ds.damageSubtype }),
    pen: Number(ds.pen) || 0,
    loss: coverWearLoss({ starPhantoms: isStarPhantomsCulture(cultureKeyOf(attacker)) }),
    noWear: !!sys.noWear
  });
  const before = Number(sys.coverAp) || 0;
  let tail = "";
  if (res.lost > 0) {
    if (game.user?.isGM) {
      await pick.behavior.update({ "system.coverAp": res.left, "system.coverApMax": coverApMaxOf(sys) });
      tail = `Зона «${esc(pick.region.name || "Укрытие")}»: AP ${before} → <b>${res.left}</b>.`;
    } else tail = `Зона «${esc(pick.region.name || "Укрытие")}»: МИ — снимите ${res.lost} AP (${before} → ${res.left}).`;
  } else tail = `Зона «${esc(pick.region.name || "Укрытие")}» не пострадала (AP ${before}).`;
  await ChatMessage.create(rollModeData({
    speaker: ChatMessage.getSpeaker({ actor: attacker ?? undefined }), rolls,
    content: `<div class="wh-roll-result"><div class="roll-header">🧱 ${esc(ds.weaponName || "Выстрелы")}: в укрытие — ${n}</div>${res.lines.map(l => `<div class="roll-threshold" style="font-size:0.85em;">${esc(l)}</div>`).join("")}<div class="roll-threshold">${tail}</div></div>`
  }));
  return true;
}
