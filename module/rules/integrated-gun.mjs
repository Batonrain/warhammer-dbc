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
//  выводимый удар прикладом. Штык «(Винтовка)» — на винтовку, «(Дл. Винтовка)» — на
//  длинную (стр. 207). Тот же «Комби» у Спирального Магазина (стр. 200: подствольник на
//  магазине, Rld магазина ≥ ½ Rld подствольника) и Комбищита (стр. 226: на любом щите,
//  стреляет винтовкой, штраф атаки щитом); подствольник на оружии один. Комби-Болтер (стр. 171,
//  К-Р3 Сергея 08.12): один ствол меняется на подствольник без мода (профиль с integratedModId
//  BARREL_SWAP; Twin-Linked снят, пока стоит — combat/weapon-mods.mjs::getModEffects), с настоящим
//  модом Комби — второй подствольник. Кнопка на строке оружия — за UI (session-state/ui-zamenit-stvol-0812.md).
//
//  Чистые функции без Foundry. Поток — combat/integrated-gun.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { doubleReload } from "./tandem.mjs";

/** Виды встраивания: в древко (Shaftgun), в рукоять клинка (Handlegun), подствольник (Combi), штык. */
export const INTEGRATE = Object.freeze({ POLEARM: "polearm", BLADE: "blade", COMBI: "combi", BAYONET: "bayonet" });

/** Подписи кнопки мода на вкладке Снаряжение по виду встраивания (QA 08.12: у штыка было «Встроить ствол»). */
export const INTEGRATE_UI = Object.freeze({
  polearm: { what: "Ствол", btn: "🔫 Встроить ствол", title: "Выбрать винтовку или пистолет и встроить в древко (core стр. 222)" },
  blade:   { what: "Ствол", btn: "🔫 Встроить ствол", title: "Выбрать пистолет с модификацией Компактное и встроить в рукоять (core стр. 222)" },
  combi:   { what: "Подствольник", btn: "🔫 Встроить ствол", title: "Выбрать оружие со свойством Combi и поставить подствольником (core стр. 199)" },
  bayonet: { what: "Штык", btn: "🗡 Встроить штык", title: "Выбрать штык и примкнуть к винтовке (core стр. 199)" }
});

/** integratedModId подствольника, вставшего вместо ствола Комби-Болтера (мода нет, core стр. 171). */
export const BARREL_SWAP = "barrelSwap";
const COMBI_BOLTER_RE = /Combi-?\s*Bolter|Комби-?\s*Болтер/i;
/** Комби-Болтер (Имперский и Астартес) — по имени: отдельного свойства у него нет. */
export const isCombiBolter = weapon => COMBI_BOLTER_RE.test(String(weapon?.name ?? ""));
/** Можно ли заменить ствол подствольником: Комби-Болтер, ствол ещё не заменён. */
export const barrelSwapOk = host => isCombiBolter(host)
  && !(host.system?.profiles ?? []).some(p => p?.integratedModId === BARREL_SWAP);

/** «Rld удваивается до максимума в 10». */
export const INTEGRATED_RELOAD_CAP = 10;

const keyOf = p => String(p?.key ?? p ?? "");
const hasRof = s => (Number(s?.rof_single) || 0) > 0 || (Number(s?.rof_semi) || 0) > 0 || (Number(s?.rof_full) || 0) > 0;
const COMPACT_RE = /compact|компактн/i;
const LONG_BAYONET_RE = /L\.\s*Rifle|Дл\.\s*Винтовк/i;
const RIFLE_BAYONET_RE = /\((Rifle|Винтовка)\)/i;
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
 * @param {object} [hostSys]  system носителя (нужен Комби и штыку)
 * @param {{mount?: string}} [opts]  mount "helical" — подствольник на Спиральном Магазине (носитель любого класса)
 */
export function integrateGuestOk(kind, item, installedModNames = [], hostSys = null, { mount = "" } = {}) {
  if (item?.type !== "weapon") return false;
  const s = item.system ?? {};
  if (kind === INTEGRATE.BAYONET) {
    if (s.weaponClass !== "melee" || String(s.meleeCategory ?? "").trim() !== "Штык") return false;
    // core стр. 207: «Штык (Винтовка)» и «Штык (Дл. Винтовка)» — под свою винтовку (досягаемость разная).
    if (!hostSys) return true;
    const name = String(item.name ?? ""), longHost = hasProp(hostSys, "longRifle");
    if (LONG_BAYONET_RE.test(name)) return longHost;
    return !(RIFLE_BAYONET_RE.test(name) && longHost);
  }
  if (!hasRof(s)) return false;
  const cls = s.weaponClass;
  const compact = (installedModNames ?? []).some(n => COMPACT_RE.test(String(n)));
  if (kind === INTEGRATE.POLEARM) return cls === "pistol" || cls === "basic";
  if (kind === INTEGRATE.BLADE) return cls === "pistol" && compact;
  if (kind === INTEGRATE.COMBI) {
    if (!hasProp(s, "combi") || (hasProp(s, "legion") && !hasProp(hostSys, "legion"))) return false;
    // Спиральный Магазин (стр. 200): подствольник на самом магазине; Комбищит (стр. 226): на любом щите.
    if (mount === "helical" || hostSys?.shieldAP != null) return true;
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
 * @param {{hostClass?: string, hostSys?: object, mount?: string}} [opts]  класс носителя (подствольник стреляет им),
 *   его system (щит — Комбищит) и крепление ("helical" — Спиральный Магазин)
 */
export function buildIntegratedProfile(kind, guestSys, name, modId, source = null, { hostClass, hostSys = null, mount = "" } = {}) {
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
    // Комбищит: «считается винтовкой при стрельбе в рукопашной», штраф как у атаки щитом (Защитное −10).
    const shield = hostSys?.shieldAP != null;
    return { ...common, label: `Подствольник: ${name}`, ownFire: true,
      fireClass: shield ? "basic" : (hostClass || hostSys?.weaponClass || "basic"), range: n("range"),
      attackMod: shield && hasProp(hostSys, "defensive") ? -10 : 0, helicalMount: mount === "helical",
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

/**
 * Спиральный Магазин (core стр. 200): подствольник на магазине «увеличивает его Rld до ½ Rld подствольника,
 * если он выше» — нижняя граница перезарядки основного магазина в ОД (0 — нет такого подствольника).
 */
export function helicalReloadFloorAp(host) {
  const p = (host?.system?.profiles ?? []).find(x => x?.helicalMount);
  if (!p) return 0;
  const r = String(p.reload ?? "").trim();
  const ap = r === "½" ? 1 : /^\d+$/.test(r) ? Number(r) * 2 : 0;
  return Math.ceil(ap / 2);
}

/** Перезарядка магазина в ОД со Спиральным подствольником — решение Сергея 08.12: «Rld оружия становится
 *  половиной Rld подствольника, но не ниже своего» (своя — уже с модами). */
export const helicalReloadAp = (host, ownAp) => Math.max(ownAp, helicalReloadFloorAp(host));

/**
 * Подствольник носителя от ДРУГОГО мода (Комби, Спиральный Магазин, Комбищит), мешающий поставить этот: имя или "".
 * На оружии он один; Комби-Болтеру — два: вместо ствола (BARREL_SWAP) и настоящим модом Комби (не Спиральным, стр. 200).
 * @param {{mount?: string}} [opts]  крепление ставящегося ("helical")
 */
export function otherUnderbarrel(host, modId, { mount = "" } = {}) {
  const others = (host?.system?.profiles ?? []).filter(x => x?.integrated === INTEGRATE.COMBI && x.integratedModId !== modId);
  if (!others.length) return "";
  const pair = others.length === 1 && isCombiBolter(host) && !mount && !others[0].helicalMount
    && (modId === BARREL_SWAP) !== (others[0].integratedModId === BARREL_SWAP);
  return pair ? "" : (others[0].integratedName || "подствольник");
}

/** Данные встроенного предмета для возврата на лист (тот же _id, снят с рук) или null. */
export function integratedGuestData(profile) {
  if (!profile?.integratedSource) return null;
  const data = structuredClone(profile.integratedSource);
  // Ствол-рукоятка держит в стволе 1 патрон из магазина пистолета: остальные возвращаются с ним (ревью 01.12).
  const srcCur = Number(data.system?.magazineCur) || 0, profCur = Number(profile.magazineCur) || 0;
  const magazineCur = profile.integrated === "blade" ? Math.max(0, srcCur - (Math.min(1, srcCur) - profCur)) : profCur;
  // Штык без ствола: магазин и боеприпас у него свои (пустые), не из профиля.
  data.system = { ...(data.system ?? {}), ...(profile.ownFire ? { magazineCur, loadedAmmoId: profile.loadedAmmoId || "" } : {}), equipped: false };
  return data;
}

/**
 * Встроенные профили носителя, чей мод не стоит на нём среди `items` (копия при передаче,
 * продаже, дубликате: мод остался у прежнего владельца, предмет вернулся к нему же).
 * Подствольник вместо ствола Комби-Болтера мода не имеет: на копии он лишний всегда, кроме того же
 * предмета (keepBarrel — пересоздан с keepId, подствольник больше нигде не лежит).
 */
export function orphanIntegratedIdx(host, items, { keepBarrel = false } = {}) {
  const mods = new Set([...(items ?? [])].filter(i => i?.type === "weaponMod" && i.system?.installedOn === host?.id).map(i => i.id));
  const list = Array.isArray(host?.system?.profiles) ? host.system.profiles : [];
  const orphan = id => (id === BARREL_SWAP ? !keepBarrel : !mods.has(id));
  return list.flatMap((p, i) => (p?.integratedModId && orphan(p.integratedModId) ? [i] : []));
}

/** id оружия, лежащего внутри других (Тандем, Древкопушка, подствольник, штык) — на любой глубине. */
const guestIdsOf = sys => (sys?.profiles ?? []).flatMap(p => {
  const s = p?.integratedSource ?? p?.tandemSource;
  return s?._id ? [s._id, ...guestIdsOf(s.system)] : [];
});

/**
 * Моды оружия, стоящие на оружии, которого нет (удалили, отдали, продали — QA R4 08.12): id модов.
 * Ствол внутри другого оружия хранит прежний _id — его моды ждут «Извлечь» и висячими не считаются.
 */
export function danglingModIds(items) {
  const list = [...(items ?? [])];
  const known = new Set([...list.map(i => i?.id), ...list.flatMap(i => (i?.type === "weapon" ? guestIdsOf(i.system) : []))]);
  return list.filter(i => i?.type === "weaponMod" && i.system?.installedOn && !known.has(i.system.installedOn)).map(i => i.id);
}

/** «Только в Обратном Хвате»: текст отказа или "" (хват носителя — rules/hands.mjs::currentMeleeGrip). */
export function integratedGripBlock(profile, grip) {
  if (!profile?.reverseGripOnly || grip === "Об") return "";
  return `«${profile.integratedName || "Ствол"}» в рукояти стреляет только в Обратном Хвате — смените хват клинка на «Об».`;
}
