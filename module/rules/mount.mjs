// module/rules/mount.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ВЕРХОВОЙ БОЙ (корбук, глава «Прочее», стр. 477-478): владение скакуном и
//  байком, маневрирование, выпадение из седла, попадания по всаднику и
//  скакуну, штрафы стрельбы на ходу.
//
//  Здесь только числа: ни Foundry, ни бросков, ни листа. Диалоги и карточки —
//  в combat/mount.mjs, панель на листе — в sheets/tabs/mount-panel.mjs; оба
//  берут пороги и модификаторы отсюда, и разъехаться им негде.
//
//  ── Три решения, которые стоит знать до чтения кода ────────────────────────
//
//  1. ССЫЛКУ ХРАНИТ ВСАДНИК, а не скакун — наоборот, чем у Миньонов
//     (apps/minions.mjs). Причина не в симметрии, а в том, что скакуном бывает
//     `vehicle`: общей схемы существа у техники нет, и поле «кто на мне едет»
//     пришлось бы заводить дважды, в двух несвязанных схемах. У всадника оно
//     одно и всегда одно: сидеть в двух сёдлах разом нельзя. Обратный список
//     («кто на этом скакуне») собирается перебором акторов, как minionsOf.
//
//  2. SURVIVAL ВЕРХОМ СЧИТАЕТСЯ ОТ A, А НЕ ОТ P. Книга оговаривает это прямо:
//     «Survival для тестов со скакуном использует А». Поэтому готовое
//     `system.skills.survival.total` (оно от P) здесь не годится — значение
//     собирается заново из характеристики и надбавки ранга.
//
//  3. МОДИФИКАТОР БЫВАЕТ РАЗНЫМ У СКАКУНА И БАЙКА. Повороты и Занос требуют
//     одинаковой поправки («Survival+20 или Operate+20»), а удержание в седле
//     после провала ландшафта и Уклонение верхом — разной («Survival+0 или
//     Operate−10»). Поэтому поправка теста записывается либо числом, либо
//     парой {beast, bike}, и `testMod()` разбирает оба вида.
// ════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { findGroupEntry, specChar, specDef } from "../constants/skill-specializations.mjs";
import { itemHasName } from "./predicates.mjs";

const num = v => Number(v) || 0;

/** Кто может ехать верхом и кто может быть скакуном. */
export const RIDER_ACTOR_TYPES = ["character", "daemon", "demonPrince", "minion"];
export const MOUNT_ACTOR_TYPES = ["character", "daemon", "vehicle", "minion"];

/** Место в седле. Пассажир едет за спиной всадника и не управляет. */
export const MOUNT_ROLES = {
  rider:     { label: "Всадник" },
  passenger: { label: "Пассажир" },
  sidecar:   { label: "Коляска" }
};

// ── Скорость скакуна в текущем Ходу ───────────────────────────────────────
//  `ranged` — штраф стрелковым атакам с седла; `fall` — с какой высоты
//  считается урон при выпадении (доля SPD); `stay` — поправка теста
//  Acrobatics на удержание, когда скакун получил Крит, упал или умер.
export const MOUNT_SPEEDS = {
  still:  { label: "Без движения",    ranged:   0, fall: 0,   stay:   0 },
  half:   { label: "Полудвижение",    ranged: -10, fall: 0,   stay:   0 },
  full:   { label: "Полное движение", ranged: -20, fall: 0,   stay:   0 },
  charge: { label: "Натиск",          ranged: -30, fall: 0.5, stay: -10 },
  run:    { label: "Бег",             ranged: -30, fall: 1,   stay: -20 }
};

// ── Повороты (стр. 477) ───────────────────────────────────────────────────
//  Поворот на угол сверх бесплатного требует теста навыка управления; при
//  неудаче скакун поворачивает только на бесплатный угол, а всадник проходит
//  тест A с той же поправкой, что была у навыка, — иначе вылетает из седла.
//
//  `mod: null` — поворот без теста вовсе. `action` у неподвижного скакуна —
//  цена в действиях, теста там нет ни при каком угле.
export const MOUNT_TURNS = {
  still: {
    free: 0,
    options: [
      { angle: 90,  mod: null, action: "free" },
      { angle: 180, mod: null, action: "half" }
    ]
  },
  half: {
    free: 90,
    options: [
      { angle: 90,  mod: null },
      { angle: 180, mod: 20, riderMod: 20 }
    ]
  },
  full: {
    free: 45,
    options: [
      { angle: 45,  mod: null },
      { angle: 90,  mod: 20, riderMod: 20 },
      { angle: 270, mod: 10, riderMod: 10 }
    ]
  },
  charge: {
    free: 45,
    options: [
      { angle: 45,  mod: null },
      { angle: 90,  mod: 10, riderMod: 10 },
      { angle: 135, mod: 0,  riderMod: 0 }
    ]
  },
  run: {
    free: 45,
    options: [
      { angle: 45,  mod: null },
      { angle: 90,  mod: 0,   riderMod: 0 },
      // Книга даёт всаднику «тест А+0» на обоих углах Бега, хотя сам поворот
      // на 135° идёт с −10: поправка теста навыка и поправка теста Ловкости
      // здесь расходятся, и riderMod записан отдельно не для симметрии.
      { angle: 135, mod: -10, riderMod: 0 }
    ]
  }
};

/** Занос — полудействие после Натиска или Бега. */
export const MOUNT_SKID = { mod: -10, angle: 90, penalty: -10, afterSpeeds: ["charge", "run"] };

// Лезвия (стр. 478): применений за посадку по рангу Навыка Выживания —
// одна таблица на диалог (combat/mount.mjs) и панель (mount-panel.mjs).
export const BLADES_TIER_USES = { trained: 1, veteran: 2, expert: 3 };

/** Штраф маневрирования за пассажира за спиной (Коляска его не даёт). */
export const PASSENGER_MANEUVER_MOD = -10;

/** Штрафы самому пассажиру на физические действия с седла. */
export const PASSENGER_ACTION_MOD = { base: -10, fast: -20 };

/** Верхом тесты трудного и опасного ландшафта получают −20 (стр. 477). */
export const MOUNT_TERRAIN_MOD = -20;

/** Избирательные атаки: по всаднику труднее, по скакуну — как обычно. */
export const SELECTIVE_MODS = { rider: -10, mount: 0, riderCovered: -30 };

/** Уклонение верхом комбинировано; удержание после провала ландшафта — тоже. */
export const STAY_MOD = { beast: 0, bike: -10 };

// ── Черты верхового боя ───────────────────────────────────────────────────
//  Черта скакуна — предмет `trait`, черта байка — `vehicleTrait`; ищутся они
//  одинаково, по двуязычному имени (predicates.itemHasName), потому что
//  `system.effects` у Черт существ — уходящий формат (см. шапку
//  data/item/trait.mjs), и вешать на него новую механику незачем.
export const MOUNT_TRAIT_DEFS = {
  ablativePlating: { names: ["Ablative Plating", "Аблативное Бронирование"] },
  allTerrain:      { names: ["All-Terrain", "Вездеход"] },
  aquatic:         { names: ["Aquatic", "Водный"] },
  blades:          { names: ["Blades", "Лезвия"], rated: true },
  flyer:           { names: ["Flyer", "Летун", "Летающий"], rated: true },
  hoverer:         { names: ["Hoverer", "Парящий"], rated: true },
  integralWeapon:  { names: ["Integral Weapon", "Интегрированное Оружие"] },
  legion:          { names: ["Legion", "Легион"] },
  machine:         { names: ["Machine", "Машина"], rated: true },
  maneuverable:    { names: ["Maneuverable", "Манёвренный", "Маневренный"] },
  sidecar:         { names: ["Sidecar", "Коляска"], rated: true },
  stand:           { names: ["Stand", "Стойка"] },
  unruly:          { names: ["Unruly", "Непослушный"] },
  warTrained:      { names: ["War-Trained", "Боевая Тренировка"] },
  daemonic:        { names: ["Daemonic", "Демонический"], rated: true }
};

const TRAIT_ITEM_TYPES = new Set(["trait", "vehicleTrait"]);

/**
 * Черты верхового боя скакуна: ключ → рейтинг (у нерейтинговых 0).
 * Рейтинг берётся из `system.rating`, как у всех Черт с (X).
 */
export function mountTraits(mount) {
  const found = {};
  for (const item of mount?.items ?? []) {
    if (!TRAIT_ITEM_TYPES.has(item?.type)) continue;
    for (const [key, def] of Object.entries(MOUNT_TRAIT_DEFS)) {
      if (key in found) continue;
      if (def.names.some(name => itemHasName(item, name))) found[key] = num(item?.system?.rating);
    }
  }
  return found;
}

/**
 * Профиль Лезвий скакуна («попадание с профилем Х»): «Blades (2d10+2 R, Pen 2, Tearing)» — из имени или текста
 * Черты, иначе из описания скакуна; не записан — плоское X типа R (rating).
 * @returns {{damage:string, type:string, pen:number, props:string[]}}
 */
export function bladesProfile(mount, rating = 0) {
  const trait = [...(mount?.items ?? [])].find(i => TRAIT_ITEM_TYPES.has(i?.type) && MOUNT_TRAIT_DEFS.blades.names.some(n => itemHasName(i, n)));
  const texts = [trait?.name, trait?.system?.benefit, trait?.system?.description, mount?.system?.description, mount?.system?.notes,
    mount?.system?.biography, mount?.system?.details?.biography];
  for (const t of texts) {
    const m = /(?:Blades|Лезвия)\s*\(\s*(\d+(?:d\d+)?(?:\s*[+-]\s*\d+)?)\s*([REIX])\b[^)]*?(?:Pen\s*(\d+))?\s*(?:,\s*([^)]*))?\)/i.exec(String(t ?? ""));
    if (!m) continue;
    const inner = /\(([^)]*)\)/.exec(m[0])?.[1] ?? "";
    const parts = inner.split(",").map(s => s.trim());
    return { damage: m[1].replace(/\s+/g, ""), type: m[2].toUpperCase(), pen: Number(/Pen\s*(\d+)/i.exec(inner)?.[1]) || 0,
      props: parts.slice(1).filter(p => p && !/^Pen/i.test(p)) };
  }
  return { damage: String(Math.max(0, num(rating))), type: "R", pen: 0, props: [] };
}

/** Байк ли это — то есть машина, а не живой скакун. */
export function isBike(mount) {
  return mount?.type === "vehicle";
}

/** Летает ли скакун: и Flyer, и Hoverer уводят тесты в Operate (Aeronautica). */
export function isAirborne(mount, traits = null) {
  const t = traits ?? mountTraits(mount);
  if ("flyer" in t || "hoverer" in t) return true;
  // У техники ходовая может быть «скиммер»/«самолёт» и без отдельной Черты.
  const chassis = String(mount?.system?.chassis?.type || mount?.system?.vehicleType || "");
  return chassis === "skimmer" || chassis === "flyer";
}

// ── Навык управления ──────────────────────────────────────────────────────

/**
 * Каким Навыком этот скакун управляется (стр. 477).
 *  • живой скакун — Survival, и считается он от A, а не от P;
 *  • байк — Operate (Surface);
 *  • всё летающее, включая джетбайк, — Operate (Aeronautica);
 *  • у скакуна с Чертой Machine есть замена: Tech-Use вместо Survival.
 * @returns {{scope:string,key:string,specKey?:string,char:string,label:string,
 *            alt:?object}}
 */
export function mountControlSkill(mount, traits = null) {
  const t = traits ?? mountTraits(mount);
  const air = isAirborne(mount, t);

  if (isBike(mount) || air) {
    const specKey = air ? "aeronautica" : "surface";
    return {
      scope: "group", key: "operate", specKey,
      char: specChar("operate", specKey, "ag"),
      label: air ? "Operate (Aeronautica)" : "Operate (Surface)",
      alt: null
    };
  }

  return {
    scope: "skill", key: "survival", char: "ag", label: "Survival",
    // Робоскакун: Черта Machine позволяет вести все верховые тесты через
    // Tech-Use (стр. 478). Это замена, а не бонус — берётся то, что выгоднее.
    alt: "machine" in t
      ? { scope: "skill", key: "techUse", char: "int", label: "Tech-Use" }
      : null
  };
}

/**
 * Контекст верхового теста для общего исхода (rules/kind-outcome.mjs::resolveKindOutcome, task-55d0).
 * Тест верхом — тест Навыка (Operate / Survival / Tech-Use / Акробатика), поэтому исход обязан знать, каким:
 * по ключу Навыка/группы работают правила областей `skill:operate`, `skill:survival`, `anyskill` (Крит. диапазон,
 * доп. Провалы, авто-скрипты по Криту, «N+ Провала» — Инфернальная Воля). Без `info` (тест Характеристики, как
 * «Удержаться в седле» по Ловкости) Навыка в контексте нет — только `char`.
 *
 * @param {object} rider  бросающий
 * @param {?{scope?:string,key?:string,specKey?:string,char?:string}} [info]  Навык: `mountControlSkill()` / `riderControl().info`
 *   либо `{scope:"skill", key, char}` для Навыка вне управления
 */
export function mountTestContext(rider, info = null) {
  // mountTest — область «mount» (resolve-test.mjs): верховой тест любого Навыка.
  const ctx = { actor: rider, kind: "skill", mountTest: true };
  if (!info) return ctx;
  if (info.char) ctx.char = info.char;
  if (info.scope === "group") {
    ctx.group = info.key;
    // Специализация — как её записал бы лист (onSkillRoll): подпись записи персонажа, иначе подпись каталога.
    const spec = findGroupEntry(rider, info.key, info.specKey)?.specialty || specDef(info.key, info.specKey)?.label;
    if (spec) ctx.specialty = spec;
  } else if (info.scope === "skill" && info.key) {
    ctx.skill = info.key;
  }
  return ctx;
}

/**
 * Значение Навыка у всадника: характеристика + надбавка ранга.
 * Готовое `system.skills.*.total` не годится — у Survival там P (см. шапку).
 * @returns {{value:number, rank:string, trained:boolean, label:string}}
 */
export function skillValue(rider, info) {
  const chars = rider?.system?.characteristics ?? {};
  const charVal = num(chars?.[info?.char]?.total);

  let rank = "untrained";
  if (info?.scope === "group") {
    const entry = findGroupEntry(rider, info.key, info.specKey);
    if (entry?.rank) rank = entry.rank;
  } else {
    const skill = rider?.system?.skills?.[info?.key];
    if (skill?.rank) rank = skill.rank;
  }

  const bonus = SKILL_RANKS[rank]?.bonus ?? SKILL_RANKS.untrained.bonus;
  return { value: charVal + bonus, rank, trained: rank !== "untrained", label: info?.label || "" };
}

/**
 * Легион (стр. 478): байк для Космодесантников — седок Размером меньше 1
 * ИЛИ с S.b меньше 8 получает −20 на все тесты управления этим байком.
 * Обратный случай («космодесантник не помещается на мелкий байк без Трейта»)
 * — не число, а поломка снаряжения, ГМ решает за столом, не автоматизируется.
 */
export function legionPenalty(rider, traits) {
  if (!("legion" in (traits ?? {}))) return 0;
  const riderSize = num(rider?.system?.sizeTotal ?? rider?.system?.size);
  const sb = num(rider?.system?.characteristics?.s?.bonus);
  return (riderSize < 1 || sb < 8) ? -20 : 0;
}

/**
 * Навык, которым всадник реально ведёт этот скакун: основной или замена
 * (Tech-Use у робоскакуна), смотря что выше. Ниже −20 не бывает: это и есть
 * бросок нетренированного.
 *
 * `combined` означает «не владеет» — тогда, по книге, каждое движение и атака
 * верхом становятся комбинированным тестом с этим Навыком. Комбинирование
 * ядро не считает: это свойство ЧУЖОГО теста, и решает его тот бросок, к
 * которому верховой тест пристёгнут.
 */
export function riderControl(rider, mount, traits = null) {
  const t = traits ?? mountTraits(mount);
  const main = mountControlSkill(mount, t);
  const legion = legionPenalty(rider, t);
  const best = { ...skillValue(rider, main), info: main };
  best.value += legion;

  if (main.alt) {
    const alt = { ...skillValue(rider, main.alt), info: main.alt };
    alt.value += legion;
    if (alt.value > best.value) return { ...alt, combined: !alt.trained, legionPenalty: legion };
  }
  return { ...best, combined: !best.trained, legionPenalty: legion };
}

// ── Поправки тестов ───────────────────────────────────────────────────────

/** Поправка, записанная числом либо парой {beast, bike}. */
export function testMod(mod, mount) {
  if (mod == null) return 0;
  if (typeof mod === "number") return mod;
  return num(isBike(mount) ? mod.bike : mod.beast);
}

/**
 * Модификаторы теста МАНЕВРИРОВАНИЯ (повороты, Занос): Черта Manoeuvrable
 * даёт +20, пассажир за спиной — −10 (Коляска и Талант «Оруженосец» его
 * снимают).
 * @returns {{mod:number, parts:{label:string,value:number}[]}}
 */
export function maneuverMods(rider, mount, { passengers = 0, traits = null } = {}) {
  const t = traits ?? mountTraits(mount);
  const parts = [];

  if ("maneuverable" in t) parts.push({ label: "Манёвренный", value: 20 });

  if (passengers > 0 && !hasTalent(rider, "Squire", "Оруженосец")) {
    parts.push({ label: `Пассажир ×${passengers}`, value: PASSENGER_MANEUVER_MOD * passengers });
  }

  return { mod: parts.reduce((s, p) => s + p.value, 0), parts };
}

/** Есть ли у всадника Талант с таким именем (двуязычным). */
export function hasTalent(actor, ...names) {
  return [...(actor?.items ?? [])].some(
    i => (i?.type === "talent" || i?.type === "trait") && names.some(n => itemHasName(i, n)));
}

/**
 * Варианты поворота на этой скорости: угол, поправка теста навыка и поправка
 * теста Ловкости, если тест провален. Поправка маневрирования уже вложена в
 * `mod`, чтобы диалогу не пришлось складывать её второй раз.
 */
export function turnOptions(speedKey, rider, mount, opts = {}) {
  const table = MOUNT_TURNS[speedKey] || MOUNT_TURNS.still;
  const { mod: manMod, parts } = maneuverMods(rider, mount, opts);
  return {
    free: table.free,
    fallbackAngle: table.free,
    manoeuvreParts: parts,
    options: table.options.map(o => ({
      angle: o.angle,
      action: o.action ?? null,
      needsTest: o.mod != null,
      mod: o.mod == null ? null : o.mod + manMod,
      baseMod: o.mod ?? null,
      riderMod: o.riderMod ?? null
    }))
  };
}

/** Занос: доступен только после Натиска и Бега, и никогда — с Коляской. */
export function skidInfo(speedKey, rider, mount, opts = {}) {
  const t = opts.traits ?? mountTraits(mount);
  const { mod: manMod, parts } = maneuverMods(rider, mount, { ...opts, traits: t });
  return {
    allowed: MOUNT_SKID.afterSpeeds.includes(speedKey) && !("sidecar" in t),
    blockedBySidecar: "sidecar" in t,
    mod: MOUNT_SKID.mod + manMod,
    angle: MOUNT_SKID.angle,
    penalty: MOUNT_SKID.penalty,
    manoeuvreParts: parts
  };
}

// ── Стрельба с седла ──────────────────────────────────────────────────────

/**
 * Штраф стрелковой атаки с седла по скорости в текущем Ходу (стр. 478).
 * Интегрированное оружие штрафа не получает вовсе; турель в Коляске срезает
 * его на 20; демоническое свойство «Стабилизированный» снимает целиком.
 * Рысь (`trot`, см. trotApplies) снимает штраф скорости на малом ходу.
 */
export function rangedPenalty(speedKey, { integral = false, sidecarTurret = false,
                                          stabilized = false, trot = false } = {}) {
  if (integral || stabilized || trot) return 0;
  const base = MOUNT_SPEEDS[speedKey]?.ranged ?? 0;
  return sidecarTurret ? Math.min(0, base + 20) : base;
}

/**
 * То же по конкретному скакуну: демоническое свойство «Стабилизированный»
 * снимает штраф скорости само, и спрашивать о нём диалоги не должны.
 */
export function mountRangedPenalty(speedKey, mount, opts = {}) {
  const { rider = null, actors = [], ...rest } = opts;
  return rangedPenalty(speedKey, {
    ...rest, stabilized: !!possessionOf(mount)?.stabilized,
    // Стреляет пассажир — Рысь берётся у ведущего всадника (leadRiderOf).
    trot: rest.trot || trotApplies(rider, speedKey, { lead: leadRiderOf(rider, mount, actors) })
  });
}

/**
 * Trot / Рысь (Талант Всадника, стр. 112): «Когда он двигается не более SPD в
 * Ход, скакун или байк игнорируют Трудный Ландшафт и не дают штрафов на
 * действия всадника или пассажира». SPD — дистанция полудвижения (таблица
 * «Движение в бою», стр. 29: Полудвижение = SPD, Полное = 2×SPD), поэтому
 * Рысь — это «без движения» и «полудвижение»; Полное, Натиск и Бег — нет.
 */
export const TROT_SPEEDS = ["still", "half"];

export function trotApplies(rider, speedKey, { lead = null } = {}) {
  return TROT_SPEEDS.includes(speedKey)
    && (hasTalent(rider, "Trot", "Рысь") || (!!lead && hasTalent(lead, "Trot", "Рысь")));
}

/**
 * Ведущий всадник скакуна для ПАССАЖИРА (Sahara trait-stand, п.1): у ведущего
 * Рысь, и она снимает штрафы «всадника или пассажира». Для самого ведущего и для
 * того, кто не пассажир, — null: его Рысь проверяется у него самого.
 */
export function leadRiderOf(actor, mount, actors = []) {
  if (actor?.system?.mount?.role !== "passenger") return null;
  return ridersOf(mount, actors).find(r => r?.system?.mount?.role !== "passenger") ?? null;
}

/** Iron Mount / Железный Скакун: «не более ½P.b (окр.▲) раз в Раунд». */
/**
 * Железный Скакун (core-12 п.10): успех теста кладёт на всадника метку
 * { mountUuid, ap, combatId, round, attack }. Перенос действует на попадания
 * ОДНОЙ атаки в том же Раунде: attack — ключ первой перенесённой атаки
 * (нападающий + оружие), пока он пуст, подходит любая. Чистая функция.
 * @returns {{ok:boolean, attack:string}}
 */
export function ironMountRedirectFor(mark, damage = {}, combat = null) {
  const attack = `${damage.attackerUuid || ""}|${damage.weaponUuid || ""}`;
  if (!mark?.mountUuid) return { ok: false, attack };
  if (!combat || mark.combatId !== combat.id || mark.round !== combat.round) return { ok: false, attack };
  if (mark.attack && mark.attack !== attack) return { ok: false, attack };
  return { ok: true, attack };
}

export function ironMountLimit(rider) {
  return Math.ceil(Math.max(0, num(rider?.system?.characteristics?.per?.bonus)) / 2);
}

/** Железный Скакун: «на 3+ Успеха также +АР (Успехи−2) скакуну/байку от этой атаки». */
export function ironMountArmor(successes) {
  const s = num(successes);
  return s >= 3 ? s - 2 : 0;
}

/**
 * Roadkill / Переехать (стр. 112): «вместо обычного урона получает 2d10+A.b R Dmg,
 * Pen P.b, Tearing». Tearing — лишний куб, худший отбрасывается: 3d10, два лучших.
 * A — Ловкость (ag), P — Восприятие (per).
 */
/**
 * Переехать: байк, на котором сидит всадник, — тот, что он дорабатывал ¼ смены
 * (system.mount.tunedBikeUuid совпадает с текущим скакуном; макет UI п.3, 01.12).
 */
export function roadkillBikeReady(rider) {
  const m = rider?.system?.mount ?? {};
  return !!m.uuid && m.tunedBikeUuid === m.uuid;
}

export function roadkillDamage(rider) {
  const ch = rider?.system?.characteristics ?? {};
  const bonus = num(ch.ag?.bonus);
  return {
    dice: 3, keep: 2, bonus, penetration: Math.max(0, num(ch.per?.bonus)),
    damageType: "rending", tearing: true,
    formula: `3d10kh2+${bonus}`
  };
}

/**
 * Mount Sense / Чувство Скакуна, второй абзац (стр. 112): «Скакун получает бонус
 * на тесты Трудного Ландшафта, равный уровню продвижения Survival персонажа».
 * Уровень продвижения — ранг Навыка; прибавляется его бонус (+10/+20/+30). Ранг
 * ниже «Знает» (нетренированное −20) бонуса не даёт, а не штраф.
 */
export function mountSenseTerrainBonus(rider) {
  if (!hasTalent(rider, "Mount Sense", "Чувство Скакуна")) return 0;
  const rank = rider?.system?.skills?.survival?.rank;
  return Math.max(0, Number(SKILL_RANKS[rank]?.bonus) || 0);
}

/** Избирательная атака по этому скакуну: «Укрытие» демона учитывается само. */
export function mountSelectiveMod(target, mount) {
  return selectiveMod(target, { covered: !!possessionOf(mount)?.covered });
}

/** Штраф пассажира на физические действия с седла (−20 на Натиске и Беге). */
export function passengerActionMod(speedKey, rider = null) {
  const fast = speedKey === "charge" || speedKey === "run";
  const base = fast ? PASSENGER_ACTION_MOD.fast : PASSENGER_ACTION_MOD.base;
  // Талант «Оруженосец» смягчает штраф пассажиру на 10.
  return hasTalent(rider, "Squire", "Оруженосец") ? Math.min(0, base + 10) : base;
}

/**
 * «Физический» ли тест для штрафа пассажира (стр. 477: «все физические
 * действия с байка»; решение владельца 26.10.2026, Sahara trait-stand).
 *
 * Список не ведётся по именам: атака (любая) — всегда; Навык — по
 * характеристике, которой его бросают (Ловкость, Сила, Стойкость и WS — из
 * constants/skills.mjs, когда в броске её нет; на WS бросается Парирование,
 * решение владельца 26.10.2026); тест самой Характеристики —
 * Ловкость и Сила. Стойкость без Навыка — не действие, а стойкость к яду,
 * болезни и спиртному, поэтому там штрафа нет.
 */
export function isPhysicalTest(ctx = {}) {
  if (ctx?.kind === "attack") return true;
  const key = ctx?.skill ?? ctx?.group;
  if (key) {
    const ch = String(ctx?.char ?? (SKILLS_DEF[key] ?? GROUP_SKILLS_DEF[key])?.char ?? "").toLowerCase();
    return ["ag", "s", "t", "ws"].includes(ch);
  }
  return ["ag", "s"].includes(String(ctx?.char ?? "").toLowerCase());
}

/**
 * Штраф пассажира на конкретный тест. Скорость — та, что поставлена у самого
 * пассажира (у каждого седока она своя, как у панели «ВЕРХОМ»). Ноль, если
 * актор не пассажир, скакун не найден среди `actors` (как на панели: нет
 * скакуна — не верхом), тест не физический или действует Рысь: у самого
 * пассажира либо у ведущего всадника на том же скакуне (trotApplies).
 *
 * @param {object} actor
 * @param {object} ctx     контекст теста (kind/skill/group/char)
 * @param {{actors?: object[]}} [opts]  акторы мира: скакун и ведущий ищутся среди них
 */
export function passengerTestMod(actor, ctx = {}, { actors = [] } = {}) {
  const st = actor?.system?.mount;
  if (!st?.uuid || st.role !== "passenger" || !isPhysicalTest(ctx)) return 0;
  const mount = [...actors].find(a => a?.uuid === st.uuid);
  if (!mount) return 0;
  const speedKey = st.speed in MOUNT_SPEEDS ? st.speed : "still";
  if (trotApplies(actor, speedKey, { lead: leadRiderOf(actor, mount, actors) })) return 0;
  return passengerActionMod(speedKey, actor);
}

// ── Попадания по всаднику и скакуну ───────────────────────────────────────

/** Дубль на d100: 11, 22, … 99. Сотня в успешный бросок не попадает. */
export function isDouble(roll) {
  const n = num(roll);
  return n >= 11 && n <= 99 && n % 11 === 0;
}

/**
 * Куда пришлось не-Избирательное попадание по всаднику (стр. 478).
 * Обычно по скакуну, и лишь дубль на успешном броске — по всаднику. С Чертой
 * Stand делят иначе: чётные — всадник, нечётные — скакун.
 *
 * `unseen` (wdbc-1rno.2) — Defensive Rider/Всадник-Защитник книжно НЕ
 * работает «против атак, от которых нельзя Избегать (незримые, из засады,
 * со спины)»: при unseen=true форсированный редирект на всадника не
 * применяется, атака разбирается обычной формулой (дубль/Stand). «Из
 * засады»/«со спины» сюда не попадают — не хранятся отдельными флагами
 * нигде в системе (Врасплох — ручная галочка ГМа, не состояние), честная
 * граница: исключается только та часть RAW, которую можно проверить.
 * @returns {"rider"|"mount"}
 */
export function hitTarget(roll, mount, { traits = null, rider = null, unseen = false } = {}) {
  // Талант «Всадник-Защитник» позволяет забирать все попадания на себя.
  if (!unseen && hasTalent(rider, "Defensive Rider", "Всадник-Защитник")) return "rider";
  const t = traits ?? mountTraits(mount);
  if ("stand" in t) return num(roll) % 2 === 0 ? "rider" : "mount";
  return isDouble(roll) ? "rider" : "mount";
}

/** Штраф Избирательной атаки по цели верхом. `covered` — «Укрытие» демона. */
export function selectiveMod(target, { covered = false } = {}) {
  if (target !== "rider") return SELECTIVE_MODS.mount;
  return covered ? SELECTIVE_MODS.riderCovered : SELECTIVE_MODS.rider;
}

// ── Выпадение из седла ────────────────────────────────────────────────────

/**
 * Урон при выпадении (стр. 477). На спокойном ходу это 1d10 «как от падения»,
 * на Натиске — как с высоты ½ SPD, на Бегу — с высоты SPD; полёт добавляет к
 * расчётной высоте 2 м.
 * @returns {{height:number, formula:string, prone:boolean, note:string}}
 */
export function fallFromSaddle(speedKey, mount, { traits = null } = {}) {
  const t = traits ?? mountTraits(mount);
  const spd = mountSpd(mount);
  const share = MOUNT_SPEEDS[speedKey]?.fall ?? 0;
  const airborne = isAirborne(mount, t);

  let height = share ? Math.floor(spd * share) : 0;
  if (airborne) height += 2;

  return {
    height,
    // Без разгона книга даёт ровно 1d10, а не расчёт по высоте.
    formula: height > 0 ? `${Math.max(1, Math.ceil(height / 2))}d10` : "1d10",
    prone: true,
    note: airborne ? "Полёт: +2 м к расчётной высоте (с Низкой и Высокой — по правилам полёта)." : ""
  };
}

/** SPD скакуна: у техники он в ходовой части, у существа — в перемещении. */
export function mountSpd(mount) {
  if (isBike(mount)) return num(mount?.system?.chassis?.spd);
  return num(mount?.system?.movement?.halfMove) || num(mount?.system?.spd);
}

/**
 * Поправка теста Acrobatics на удержание в седле, когда скакун получил
 * Критический Эффект, сбит с ног, умер или (с Чертой Unruly) просто получил
 * непоглощённый урон.
 */
export function acrobaticsStayMod(speedKey) {
  return MOUNT_SPEEDS[speedKey]?.stay ?? 0;
}

// ── Одержимость (стр. 478) ────────────────────────────────────────────────

/**
 * Демонические свойства этого скакуна, которые система считает сама. Кладёт их
 * туда ритуал осквернения (constants/mount-possession.mjs, possessionFlags);
 * свойства, которые ведёт стол, во флаг не попадают вовсе.
 */
export function possessionOf(mount) {
  return mount?.flags?.["warhammer-dbc"]?.mountPossession ?? null;
}

/** Одержим ли скакун: от этого зависит и очередь хода, и часть штрафов. */
export function isPossessed(mount) {
  return !!possessionOf(mount)?.demonWb;
}

/**
 * Бонус на тесты «не выпасть из седла» от демонического свойства «Сращивание»
 * (+5×W.b демона).
 */
export function spliceBonus(mount) {
  const wb = num(possessionOf(mount)?.spliceWb);
  return wb ? wb * 5 : 0;
}

/**
 * Рыцарь Кхорна (wdbc-1rno): вселение демона-скакуна в технику/скакуна даёт
 * +8 AP от СТРЕЛКОВЫХ атак — фиксированное число книги, не случайная таблица
 * Осквернения, поэтому отдельное поле mountPossession.apRanged, а не одно из
 * перечисленных в constants/mount-possession.mjs (та таблица — только для
 * ГМ-инструмента «Осквернение», rollMountProperty). Читается module/combat/
 * damage.mjs при !melee, до расчёта поглощения.
 */
export function mountRangedApBonus(mount) {
  return num(possessionOf(mount)?.apRanged);
}

/**
 * Рыцарь Кхорна (wdbc-1rno): «доп. кубик урона на рукопашные атаки и урон от
 * Тарана» одержимого скакуна/машины. Рукопашная часть бьёт по урону
 * embedded-оружия скакуна при вселении (module/apps/demon-mount.mjs), Таран —
 * читает этот же флаг (module/combat/vehicle.mjs::_resolveRam).
 */
export function mountRamExtraDie(mount) {
  return !!possessionOf(mount)?.ramExtraDie;
}

/**
 * Рыцарь Нургла (wdbc-1rno): вселение демона-скакуна даёт «автоматически
 * проходить тесты на Трудный Ландшафт» верхом — фиксированная книжная
 * гарантия, не число. Читается module/combat/mount.mjs::showMountTerrainDialog
 * ДО открытия диалога с броском: тест не нужен вовсе, не просто «дают
 * авто-Успех» — книга не даёт даже одного Успеха сверху, только «проходит».
 */
export function mountAutoTerrain(mount) {
  return !!possessionOf(mount)?.autoTerrain;
}

// ── Руки и действия ───────────────────────────────────────────────────────

/**
 * Занимает ли управление руку (стр. 477). Не занимает при MIU, телепатической
 * связи, у подчинённого демонического скакуна, с Чертой Stand, а с Чертой
 * War-Trained — на любой скорости, кроме Натиска и Бега.
 * @returns {{hands:number, reason:string}}
 */
export function handsNeeded(speedKey, mount, { traits = null, linked = false } = {}) {
  const t = traits ?? mountTraits(mount);
  if (linked)         return { hands: 0, reason: "Связь MIU / телепатия / подчинённый демон" };
  if ("stand" in t)   return { hands: 0, reason: "Стойка" };
  if ("warTrained" in t && speedKey !== "charge" && speedKey !== "run")
    return { hands: 0, reason: "Боевая Тренировка (кроме Натиска и Бега)" };
  return { hands: 1, reason: "Повод или руль" };
}

/**
 * Бонусное верховое полудействие: его получает только тот, кто своим скакуном
 * ВЛАДЕЕТ, и потратить его можно лишь на движение скакуна.
 */
export function bonusHalfAction(rider, mount, traits = null) {
  return !riderControl(rider, mount, traits).combined;
}

// ── Связь всадника и скакуна ──────────────────────────────────────────────

/** Акторы, которые едут на этом скакуне (ссылку хранит всадник). */
export function ridersOf(mount, actors = []) {
  if (!mount?.uuid) return [];
  return [...actors].filter(a => a?.system?.mount?.uuid === mount.uuid);
}

/**
 * Пара «всадник + скакун» по любой её половине. Нужна тому, кто целится: в
 * прицел попадает один токен, а книга делит попадания между двумя телами, и
 * какое из них выбрано — всадник или скакун — решает штраф.
 *
 * `mountUuid` у пассажира указывает на того же скакуна, поэтому всадником
 * считается тот, у кого роль не «пассажир»: иначе выцеливание «во всадника»
 * могло бы назвать всадником седока за спиной.
 * @returns {?{rider:object, mount:object, targetIs:"rider"|"mount"}}
 */
export function mountPairFor(actor, actors = []) {
  if (!actor) return null;

  const ridden = actor.system?.mount?.uuid;
  if (ridden) {
    const mount = [...actors].find(a => a?.uuid === ridden);
    return mount ? { rider: actor, mount, targetIs: "rider" } : null;
  }

  const riders = ridersOf(actor, actors);
  if (!riders.length) return null;
  const rider = riders.find(r => r?.system?.mount?.role !== "passenger") ?? riders[0];
  return { rider, mount: actor, targetIs: "mount" };
}

/** Сколько пассажиров за спиной — они и дают штраф маневрирования. */
export function passengerCount(mount, actors = []) {
  return ridersOf(mount, actors).filter(a => a?.system?.mount?.role === "passenger").length;
}

/**
 * Steed / Скакун (корбук стр. 112, Трейты Миньонов): «персонаж может ездить на
 * Миньоне верхом», только если у Миньона есть этот комплексный Трейт. Персонаж,
 * Демон и байк скакунами бывают по своим правилам — им Трейт не нужен.
 */
export function minionLacksSteed(mount) {
  if (mount?.type !== "minion") return false;
  return ![...(mount.items ?? [])].some(item => TRAIT_ITEM_TYPES.has(item?.type)
    && (itemHasName(item, "Steed") || itemHasName(item, "Скакун")));
}

/**
 * Непослушный скакун (Unruly, стр. 112): кто из седоков должен проходить тест
 * удержания, когда скакун получил непоглощённый урон. Пассажир тоже сидит в
 * седле и вылетает так же — книга не делит. Пусто, если Черты нет.
 * @param {object} mount
 * @param {object[]} actors — все акторы мира (обратная связь, как ridersOf)
 */
export function unrulyRiders(mount, actors = []) {
  if (!("unruly" in mountTraits(mount))) return [];
  return ridersOf(mount, actors);
}

/**
 * Может ли этот скакун нести этого седока по Размеру: седок должен быть хотя
 * бы на 1 Размер меньше (стр. 477).
 */
export function sizeFits(rider, mount) {
  const riderSize = num(rider?.system?.sizeTotal ?? rider?.system?.size);
  const mountSize = num(mount?.system?.sizeTotal ?? mount?.system?.size);
  return riderSize <= mountSize - 1;
}

/**
 * Инициатива пары. По умолчанию всадник действует в свой черёд, а атаки
 * скакуна не используются; «в ритм скакуна» (`sync`) — оба ходят в наименьшую
 * инициативу обоих, зато скакун тратит свои действия, бьёт и реагирует сам.
 * Талант «Чувство Скакуна» и одержимость демоном сводят пару к инициативе
 * всадника.
 * @returns {{value:number, mode:string, label:string}}
 */
export function pairInitiative(rider, mount, { sync = false, possessed = false } = {}) {
  const ri = num(rider?.system?.initiative);
  const mi = num(mount?.system?.initiative);

  if (possessed) return { value: ri, mode: "rider", label: "Одержимый — в Инициативу всадника" };
  if (!sync)     return { value: ri, mode: "rider", label: "Всадник действует в свой черёд" };
  if (hasTalent(rider, "Mount Sense", "Чувство Скакуна"))
    return { value: ri, mode: "rider", label: "Чувство Скакуна — в Инициативу всадника" };

  return { value: Math.min(ri, mi), mode: "sync", label: "В ритм скакуна — наименьшая из двух" };
}

// ── Ремонт байка (стр. 478) ───────────────────────────────────────────────
//  Смена работы плюс тест Tech-Use: −20 обычному байку, −40 сломанному, и
//  каждый Успех возвращает 1 Структуры. Провал ремонта СЛОМАННОГО байка —
//  остов на лом. Подходящие детали дают +40 сверх бонусов инструментов.
export const BIKE_REPAIR = {
  damaged: { mod: -20, perSuccess: 1, label: "Восстановление Структуры" },
  broken:  { mod: -40, perSuccess: 1, label: "Восстановление сломанного", failScraps: true },
  partsBonus: 40
};

/** Сломан ли байк: Структура ниже нуля — сразу поломка, без Крит. Эффектов. */
export function isBroken(mount) {
  if (!isBike(mount)) return false;
  return num(mount?.system?.structure?.value) <= 0 && num(mount?.system?.structure?.critical) > 0;
}

/** Полон ли запас: от этого зависит Аблативное Бронирование. */
export function atFullHealth(mount) {
  if (isBike(mount)) {
    const s = mount?.system?.structure ?? {};
    return num(s.max) > 0 && num(s.value) >= num(s.max);
  }
  const w = mount?.system?.wounds ?? {};
  return num(w.max) > 0 && num(w.value) >= num(w.max);
}

/**
 * Урон по скакуну после Аблативного Бронирования: пока запас полон, любой
 * непоглощённый урон срезается до 1.
 */
export function ablativeDamage(damage, mount, traits = null) {
  const t = traits ?? mountTraits(mount);
  if (!("ablativePlating" in t) || !atFullHealth(mount)) return num(damage);
  return num(damage) > 0 ? 1 : 0;
}
