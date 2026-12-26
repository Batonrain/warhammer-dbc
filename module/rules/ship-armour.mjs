// module/rules/ship-armour.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Броня корабля по сторонам (Книга Пустоты v4, гл. V «Броня по сторонам»).
//  ARM профиля — броня Бортов, остальные стороны считаются от неё:
//    Нос    ARM +2 у имперских лёгких крейсеров и крупнее, орки +3, прочие +0;
//    Корма  ARM −3 (у некронов ARM);  Хребет ARM;  Киль ARM −1.
//  Armored (±X) без стороны уже в ARM; Armored (±X; сторона) — только своей
//  стороне (mods). Сторона попадания — сектор глазами цели, спорное — Борта.
// ════════════════════════════════════════════════════════════════════════════

import { facingBearing, bearingDegrees, relativeBearing } from "./facing.mjs";

const IMPERIAL_PROW_TYPES = ["lightCruiser", "cruiser", "grandCruiser", "battleship"];

/**
 * Фракция для таблицы брони — по «Происхождению» (свободный текст) и плашкам «Фракция» листа.
 * shortcut: угадываем по слову; нужно точнее (Адептус Механикус и т.п.) — заводить поле выбора.
 */
export function shipFaction(names) {
  const o = [names].flat().map(n => String(n ?? "")).join(" ").toLowerCase();
  if (o.includes("импер")) return "imperial";
  if (o.includes("орк")) return "ork";
  if (o.includes("некрон")) return "necron";
  return "other";
}

/** Броня пяти сторон: { prow, sides, stern, dorsal, keel }. */
export function armourBySide(arm, { faction = "other", shipType = "", mods = {} } = {}) {
  const a = Number(arm) || 0;
  const prowBonus = faction === "ork" ? 3 : (faction === "imperial" && IMPERIAL_PROW_TYPES.includes(shipType) ? 2 : 0);
  const base = { prow: a + prowBonus, sides: a, stern: faction === "necron" ? a : a - 3, dorsal: a, keel: a - 1 };
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Math.max(0, v + (Number(mods[k]) || 0))]));
}

/**
 * Сторона цели, в которую бьёт атакующий (Нос / Борта / Корма) — по взгляду
 * цели (rotation токена) и положению атакующего. Ровно на границе — Борта.
 */
export function hitSide(targetPos, targetRotation, attackerPos) {
  const rel = Math.abs(relativeBearing(facingBearing(targetRotation), bearingDegrees(targetPos, attackerPos)));
  if (rel < 45) return "prow";
  if (rel > 135) return "stern";
  return "sides";
}

/**
 * Броня цели для диалога атаки: сторона по токенам (или Борта, если токенов
 * нет) и её значение. choose — стороны, которые атакующий выбирает сам
 * (торпеды: Хребет/Киль; эскадрильи: любая) — берётся слабейшая.
 * @returns {{side:string, arm:number}}
 */
export function sideArmourFor(tgt, tgtTok, atkTok, { choose = [] } = {}) {
  const sides = tgt?.system?.derived?.armourSides;
  if (!sides) return { side: "sides", arm: Number(tgt?.system?.derived?.chars?.armour) || 0 };
  const facing = tgtTok?.center && atkTok?.center
    ? hitSide(tgtTok.center, tgtTok.document?.rotation, atkTok.center) : "sides";
  return [facing, ...choose].reduce((best, side) =>
    (sides[side] < best.arm ? { side, arm: sides[side] } : best), { side: facing, arm: sides[facing] });
}
