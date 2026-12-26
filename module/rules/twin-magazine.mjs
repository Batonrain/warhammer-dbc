// module/rules/twin-magazine.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Два магазина Комби- и Шторм-Болтера (core стр. 171): «имеет два магазина и
//  позволяет переключаться между ними за свободное действие. Rld указана для
//  замены одного из магазинов». Макет карточки одобрен Сергеем 25.12.
//
//  Активный магазин — обычный system.magazineCur: атака и «Перезар.» работают с
//  ним как с любым оружием. Второй хранится во флаге twinMag {active, other};
//  смена — обмен значений. Ствол, заменённый подствольником, второго магазина
//  не имеет; орудия техники (Дредноут и др.) — одна лента, не трогаем.
// ════════════════════════════════════════════════════════════════════════════

import { isCombiBolter, BARREL_SWAP } from "./integrated-gun.mjs";

const NS = "warhammer-dbc";
export const TWIN_MAG_FLAG = "twinMag";
const STORM_BOLTER_RE = /Storm\s*Bolter|Шторм-?\s*Болтер/i;
const LABELS = { L: "Л", R: "П" };

/** У оружия два магазина: ручной Комби-/Шторм-Болтер без заменённого ствола. */
export function hasTwinMagazines(weapon) {
  if (weapon?.type !== "weapon" || weapon.system?.vehicleMount?.isMounted) return false;
  if (!isCombiBolter(weapon) && !STORM_BOLTER_RE.test(String(weapon.name ?? ""))) return false;
  return !(weapon.system?.profiles ?? []).some(p => p?.integratedModId === BARREL_SWAP);
}

function state(weapon, max) {
  const f = weapon.flags?.[NS]?.[TWIN_MAG_FLAG] ?? {};
  return { active: f.active === "R" ? "R" : "L", other: Number.isFinite(Number(f.other)) && f.other !== undefined ? Number(f.other) : max };
}

/** Строки карточки: [{key, label, cur, max, active}] — Л и П, активный тот, что стреляет. */
export function twinMagView(weapon, max = Number(weapon?.system?.magazineMax) || 0) {
  const { active, other } = state(weapon, max);
  const cur = Number(weapon.system?.magazineCur) || 0;
  return ["L", "R"].map(key => ({ key, label: LABELS[key], max, active: key === active,
    cur: Math.min(max, key === active ? cur : other) }));
}

/** Правка для смены магазина (свободное действие): обмен активного и второго. */
export function switchMagazinePatch(weapon, max = Number(weapon?.system?.magazineMax) || 0) {
  const { active, other } = state(weapon, max);
  return {
    "system.magazineCur": Math.min(max, other),
    [`flags.${NS}.${TWIN_MAG_FLAG}`]: { active: active === "L" ? "R" : "L", other: Number(weapon.system?.magazineCur) || 0 }
  };
}
