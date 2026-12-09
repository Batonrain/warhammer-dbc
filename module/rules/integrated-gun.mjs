// module/rules/integrated-gun.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Встроенный ствол модов Shaftgun / Древкопушка и Handlegun / Ствол-рукоятка
//  (core стр. 222, «Рукопашное оружие» → модификации; решение Сергея 01.12 —
//  вариант Б «Встроить ствол»).
//
//  Книга, Shaftgun: «В древко и наконечник оружия интегрируется стрелковое
//  оружие… любую винтовку или пистолет. Стрелковое оружие теряет Accurate,
//  получает Inaccurate и его Rld удваивается до максимума в 10. Интеграция
//  винтовки без свойства Combi снижает Баланс оружия на 1. Оружие считается
//  штыком в расчёте Таланта Bayonet Charge».
//  Handlegun: «В рукоятке оружия спрятано однозарядное стрелковое оружие… любой
//  пистолет с модификацией Компактное. Пистолет теряет Accurate, получает
//  Inaccurate, его Rld удваивается до максимума в 10, а Clip уменьшается до 1.
//  Стрелять из него можно, только держа оружие в Обратном Хвате».
//
//  Как устроено: тот же «свой ствол профиля» (ownFire, combat/weapon-profiles.mjs),
//  что у комби-оружия и Тандема (rules/tandem.mjs): ствол становится ПРОФИЛЕМ
//  рукопашного оружия-носителя со своим магазином, скорострельностью, перезарядкой
//  и боеприпасом, сам предмет снимается с листа и хранится целиком в профиле
//  (integratedSource) — «Извлечь» возвращает его с тем же id. Профиль помнит мод
//  (integratedModId) и класс ствола (fireClass) — по нему атака идёт стрелковой.
//
//  Чистые функции без Foundry. Поток — combat/integrated-gun.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { doubleReload } from "./tandem.mjs";

/** Виды встраивания: в древко (Shaftgun) и в рукоять клинка (Handlegun). */
export const INTEGRATE = Object.freeze({ POLEARM: "polearm", BLADE: "blade" });

/** «Rld удваивается до максимума в 10». */
export const INTEGRATED_RELOAD_CAP = 10;

const keyOf = p => String(p?.key ?? p ?? "");
const hasRof = s => (Number(s?.rof_single) || 0) > 0 || (Number(s?.rof_semi) || 0) > 0 || (Number(s?.rof_full) || 0) > 0;
const COMPACT_RE = /compact|компактн/i;

/** Rld ×2 не дольше 10 (Полных действий): «½» → «1», «6» → «10». */
export function integratedReload(reload) {
  const d = doubleReload(reload);
  return /^\d+$/.test(d) ? String(Math.min(Number(d), INTEGRATED_RELOAD_CAP)) : d;
}

/** Свойства ствола: без Accurate, с Inaccurate. */
export function integratedProps(props) {
  const out = (Array.isArray(props) ? props : []).filter(p => keyOf(p) !== "accurate").map(p => structuredClone(p));
  if (!out.some(p => keyOf(p) === "inaccurate")) out.push({ key: "inaccurate", rating: 0, rating2: 0 });
  return out;
}

/**
 * Можно ли встроить этот предмет: Shaftgun — пистолет или винтовка, Handlegun —
 * пистолет с установленной модификацией Компактное. Ствол должен стрелять.
 * @param {string} kind  INTEGRATE.*
 * @param {object} item  кандидат
 * @param {string[]} [installedModNames]  имена модов, установленных на кандидате
 */
export function integrateGuestOk(kind, item, installedModNames = []) {
  if (item?.type !== "weapon" || !hasRof(item.system)) return false;
  const cls = item.system?.weaponClass;
  if (kind === INTEGRATE.POLEARM) return cls === "pistol" || cls === "basic";
  if (kind === INTEGRATE.BLADE) return cls === "pistol" && (installedModNames ?? []).some(n => COMPACT_RE.test(String(n)));
  return false;
}

/** «Интеграция винтовки без свойства Combi снижает Баланс оружия на 1» (только Shaftgun). */
export function integratedBalanceMod(kind, guestSys) {
  if (kind !== INTEGRATE.POLEARM || guestSys?.weaponClass !== "basic") return 0;
  return (guestSys.weaponProps ?? []).some(p => keyOf(p) === "combi") ? 0 : -1;
}

/**
 * Профиль встроенного ствола.
 * @param {string} kind  INTEGRATE.*
 * @param {object} guestSys  system ствола
 * @param {string} name  имя ствола
 * @param {string} modId  id мода-встраивателя
 * @param {object} [source]  полный снимок ствола (item.toObject()) — для «Извлечь»
 */
export function buildIntegratedProfile(kind, guestSys, name, modId, source = null) {
  const s = guestSys ?? {};
  const n = k => Number(s[k]) || 0;
  const blade = kind === INTEGRATE.BLADE;
  return {
    label: `Ствол: ${name}`,
    integrated: kind,
    integratedName: name,
    integratedModId: modId,
    // Ствол-рукоятка: «стрелять можно, только держа оружие в Обратном Хвате».
    reverseGripOnly: blade,
    ownFire: true,
    fireClass: s.weaponClass || "pistol",
    range: n("range"),
    damage: s.damage ?? "",
    damageType: s.damageType || "impact",
    damageSubtype: s.damageSubtype ?? "",
    penetration: n("penetration"),
    weaponProps: integratedProps(s.weaponProps),
    rof_single: n("rof_single"), rof_semi: n("rof_semi"), rof_full: n("rof_full"),
    magazineMax: blade ? 1 : n("magazineMax"),
    magazineCur: blade ? Math.min(1, n("magazineCur")) : n("magazineCur"),
    reload: integratedReload(s.reload),
    weaponType: s.weaponType ?? "",
    loadedAmmoId: s.loadedAmmoId ?? "",
    integratedWeight: n("weight"),
    integratedBalance: integratedBalanceMod(kind, s),
    integratedSource: source ? structuredClone(source) : null
  };
}

/** Профиль ствола, встроенного этим модом, на носителе: {profile, idx} или null. */
export function integratedProfileOf(host, modId) {
  const list = Array.isArray(host?.system?.profiles) ? host.system.profiles : [];
  const idx = list.findIndex(p => p?.integratedModId && p.integratedModId === modId);
  return idx >= 0 ? { profile: list[idx], idx } : null;
}

/** «Только в Обратном Хвате»: текст отказа или "" (хват носителя — rules/hands.mjs::currentMeleeGrip). */
export function integratedGripBlock(profile, grip) {
  if (!profile?.reverseGripOnly || grip === "Об") return "";
  return `«${profile.integratedName || "Ствол"}» в рукояти стреляет только в Обратном Хвате — смените хват клинка на «Об».`;
}
