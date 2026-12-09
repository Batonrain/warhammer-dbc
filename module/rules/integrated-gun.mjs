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
//  Тот же приём — у модов винтовки (core стр. 199, решение Сергея 08.12 — вариант А):
//  Combi / Комби ставит подствольник (оружие со свойством Combi), Bayonet /
//  Штык, Saw Bayonet, Power Bayonet примыкают штык (рукопашное категории «Штык»).
//  Подствольник: «стрелять можно профилем любого из них… меняет свой тип на тип
//  основного оружия» — свой ствол, но класс НОСИТЕЛЯ и без правок Древкопушки
//  (Inaccurate, Rld ×2). На пистолет — только Компактный (стр. 188); легионный
//  подствольник — только на легионное оружие. Штык: «оружие можно использовать в
//  рукопашной с профилем соответствующего штыка» — рукопашный профиль, тело штыка
//  (класс, хват, Баланс, досягаемость, категория) — в meleeBody, его подставляет
//  combat/weapon-profiles.mjs::sysWithProfileFire. Вес штыка — +10% мода, не свой.
//  Профили самого штыка («Посох» прикладом) не переносятся: у винтовки есть свой
//  выводимый удар прикладом. Не сделано (кандидаты в «Разобрать»): Комби-Болтер
//  вместо ствола (стр. 171), два подствольника, Helical Magazine (стр. 200),
//  Combishield (стр. 226), штык под длинную винтовку отдельно от обычной.
//
//  Чистые функции без Foundry. Поток — combat/integrated-gun.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { doubleReload } from "./tandem.mjs";

/** Виды встраивания: в древко (Shaftgun), в рукоять клинка (Handlegun), подствольник (Combi), штык. */
export const INTEGRATE = Object.freeze({ POLEARM: "polearm", BLADE: "blade", COMBI: "combi", BAYONET: "bayonet" });

/** «Rld удваивается до максимума в 10». */
export const INTEGRATED_RELOAD_CAP = 10;

const keyOf = p => String(p?.key ?? p ?? "");
const hasRof = s => (Number(s?.rof_single) || 0) > 0 || (Number(s?.rof_semi) || 0) > 0 || (Number(s?.rof_full) || 0) > 0;
const COMPACT_RE = /compact|компактн/i;
const hasProp = (s, key) => (s?.weaponProps ?? []).some(p => keyOf(p) === key);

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
 * Combi — оружие со свойством Combi; на пистолет — только с Компактным; легионное — только на легионное.
 * Штык — рукопашное оружие категории «Штык».
 * @param {string[]} [installedModNames]  имена модов, установленных на кандидате
 * @param {object} [hostSys]  system носителя (нужен Комби)
 */
export function integrateGuestOk(kind, item, installedModNames = [], hostSys = null) {
  if (item?.type !== "weapon") return false;
  const s = item.system ?? {};
  if (kind === INTEGRATE.BAYONET) return s.weaponClass === "melee" && String(s.meleeCategory ?? "").trim() === "Штык";
  if (!hasRof(s)) return false;
  const cls = s.weaponClass;
  const compact = (installedModNames ?? []).some(n => COMPACT_RE.test(String(n)));
  if (kind === INTEGRATE.POLEARM) return cls === "pistol" || cls === "basic";
  if (kind === INTEGRATE.BLADE) return cls === "pistol" && compact;
  if (kind === INTEGRATE.COMBI) {
    if (!hasProp(s, "combi") || (hasProp(s, "legion") && !hasProp(hostSys, "legion"))) return false;
    const hostCls = hostSys?.weaponClass ?? "basic";
    return hostCls === "basic" || (hostCls === "pistol" && compact);
  }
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
 * @param {{hostClass?: string}} [opts]  класс носителя (подствольник стреляет им)
 */
export function buildIntegratedProfile(kind, guestSys, name, modId, source = null, { hostClass = "basic" } = {}) {
  const s = guestSys ?? {};
  const n = k => Number(s[k]) || 0;
  const common = { integrated: kind, integratedName: name, integratedModId: modId,
    damage: s.damage ?? "", damageType: s.damageType || "impact", damageSubtype: s.damageSubtype ?? "",
    penetration: n("penetration"), integratedBalance: 0, integratedSource: source ? structuredClone(source) : null };
  if (kind === INTEGRATE.BAYONET) {
    const range = n("rangeMin") > 0 ? `${n("rangeMin")}-${n("range")}` : String(n("range"));
    return { ...common, label: `Штык: ${name}`, melee: true, meleeCategory: s.meleeCategory || "Штык", range,
      weaponProps: (s.weaponProps ?? []).map(p => structuredClone(p)), integratedWeight: 0,
      meleeBody: { weaponClass: "melee", meleeCategory: s.meleeCategory || "Штык", meleeSubtype: s.meleeSubtype ?? "",
        grips: s.grips ?? "", balance: n("balance"), range: n("range"), rangeMin: n("rangeMin"),
        // Свои тип (выключение силового/цепного), второй профиль, техника и подвид — иначе берутся винтовки.
        weaponType: s.weaponType ?? "", offProfile: structuredClone(s.offProfile ?? {}), techClass: s.techClass ?? "",
        damageSubtype: s.damageSubtype ?? "" } };
  }
  if (kind === INTEGRATE.COMBI) {
    return { ...common, label: `Подствольник: ${name}`, ownFire: true, fireClass: hostClass || "basic", range: n("range"),
      weaponProps: (s.weaponProps ?? []).map(p => structuredClone(p)),
      rof_single: n("rof_single"), rof_semi: n("rof_semi"), rof_full: n("rof_full"),
      magazineMax: n("magazineMax"), magazineCur: n("magazineCur"), reload: s.reload ?? "",
      weaponType: s.weaponType ?? "", loadedAmmoId: s.loadedAmmoId ?? "", integratedWeight: n("weight") };
  }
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
