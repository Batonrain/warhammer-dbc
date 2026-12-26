// module/combat/weapon-profiles.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ПРОФИЛИ ОРУЖИЯ: авторские плюс выводимые (wdbc-bs0q).
//
//  «Профиль» в этой системе уже есть и работает: system.profiles — список
//  {label, range, damage, damageType, penetration, weaponProps}, из которого
//  окно атаки строит выпадающий список, а HUD — переключатель. Заполняется он
//  из текста оружия миграцией (module/migrations/weapon-grips.mjs).
//
//  ── Что здесь появилось и зачем ──────────────────────────────────────────
//  Удар стрелковым оружием в упор (корбук стр. 40) до этого профилем НЕ был.
//  Он жил отдельной кнопкой HUD и открывал СИНТЕТИЧЕСКУЮ безоружную атаку
//  (_showAttackDialogNoWeapon) — то есть формально это была не атака этим
//  оружием, а отдельный ход в обход всей оружейной машинерии: без выбора Хвата
//  и Стойки, без Тренировки по категории, без свойств самого предмета.
//
//  Теперь это обычный профиль, выводимый из класса оружия. Данных на 891
//  предмет паков не потребовалось: таблица книги короткая и целиком выражается
//  через weaponClass, поэтому профиль СЧИТАЕТСЯ, а не хранится.
//
//  ── Признак `melee` ──────────────────────────────────────────────────────
//  Профилю понадобилось новое поле: до этого «рукопашная это или стрельба»
//  решалось по предмету целиком (weaponClass === "melee"), и рукопашный
//  профиль у винтовки всё равно бросался бы по BS. Поле необязательное — все
//  авторские профили без него ведут себя ровно как раньше.
// ════════════════════════════════════════════════════════════════════════════

const SYSTEM = "warhammer-dbc";

// «Закреплено ли оружие» считает combat/brace-weapon.mjs по геометрии токена —
// а это цепочка импортов до Foundry (facing → regions), которую этот чистый
// модуль тянуть не должен: его грузят HUD, окно атаки и тесты без сцены.
// brace-weapon.mjs регистрирует свою проверку сам при загрузке; без неё
// (тесты) оружие считается незакреплённым.
// Всё – Оружие (Талант): так же регистрирует improvised-item.mjs — модуль правил тянет слишком много.
let noImprovisedPenalty = () => false;
export function registerNoImprovisedPenalty(fn) { noImprovisedPenalty = typeof fn === "function" ? fn : () => false; }

let braceCheck = () => false;
export function registerBraceCheck(fn) { braceCheck = typeof fn === "function" ? fn : () => false; }

/**
 * Импровизированная рукопашная по классу оружия (корбук стр. 40).
 *
 * Таблица книги (core.json, «Безоружный Бой»):
 *
 *   Пистолет      1р Булава 1   1d5–2  I(Cr) Bl −1
 *   Винтовка      2р Посох  2-3 1d10–2 I(Cr) Bl −1
 *   Дл. винтовка  2р Посох  2-4 1d10–2 I(Cr) Bl −1
 *   Тяж. оружие   2р Булава 3   2d10–4 I(Cr) Bl −2
 *
 * всем Pen 0, Imprecise + Primitive; «Все атаки стрелковым оружием, использующим
 * эти профили, получают штраф –10, который увеличивается до –20 для тяжелого
 * оружия» — поле attackMod (окно атаки читает его отдельной строкой порога).
 * Баланс — поле balance: у ствола свой system.balance про стрельбу не пишется
 * вовсе, а рукопашной нужен книжный (Парирование, Стойки/Приёмы с минимумом).
 *
 * «Дл. винтовка» — не класс, а свойство longRifle на предмете (тип «дл.
 * винтовка» в таблицах Арсенала), тот же признак, что запрещает из неё
 * стрелять в рукопашной.
 *
 * Числа сверены с книгой в wdbc-x1nz.2: до этого стояли −3/−3 и 3→2 м,
 * унаследованные из старой кнопки HUD, а не из книги.
 *
 * ── ПОЧЕМУ В СТРОКЕ НЕТ «+S.b» ──────────────────────────────────────────
 * Прежнее описание удара в упор писало ИТОГ («1d5-3+S.b»), а система записывает урон рукопашного БЕЗ
 * бонуса Силы и прибавляет его сама: combat/attack.mjs::flatBonus добавляет
 * sbEff каждой рукопашной атаке. Так записаны все рукопашные предметы и все
 * авторские рукопашные профили паков — у меча «1d10+2», у профиля «Посох»
 * «2d10+4», ни у одного нет «+S.b».
 *
 * Первая версия несла «+S.b» в строке, скопированный из прежнего описания
 * удара в упор, и живая проверка поймала следствие: Сила прибавлялась ДВАЖДЫ
 * (S.b=3 давало 1d10-3+3+3 вместо 1d10-3+3). Возвращать «+S.b» «чтобы было как
 * в книге» нельзя — это удвоение, а не точность.
 */
const HEAVY_ROW = { damage: "2d10-4", like: "Булава", range: "3 м", balance: -2, attackMod: -20, heavy: true };
const IMPROVISED_BY_CLASS = {
  pistol:     { damage: "1d5-2",  like: "Булава", range: "1 м",   balance: -1, attackMod: -10 },
  basic:      { damage: "1d10-2", like: "Посох",  range: "2–3 м", balance: -1, attackMod: -10 },
  heavy:      HEAVY_ROW,
  launcher:   HEAVY_ROW,
  stationary: HEAVY_ROW
};
const IMPROVISED_LONG_RIFLE =
              { damage: "1d10-2", like: "Посох",  range: "2–4 м", balance: -1, attackMod: -10 };

/** Класс, не названный в книге поимённо, бьёт как винтовка — прежнее умолчание. */
const IMPROVISED_FALLBACK = IMPROVISED_BY_CLASS.basic;

function hasLongRifleProp(sys) {
  return (sys?.weaponProps || []).some(p => (p?.key ?? p) === "longRifle");
}

/** Строка таблицы книги для этого ствола. */
function improvisedRow(sys) {
  if (sys?.weaponClass === "basic" && hasLongRifleProp(sys)) return IMPROVISED_LONG_RIFLE;
  return IMPROVISED_BY_CLASS[sys?.weaponClass] || IMPROVISED_FALLBACK;
}

/**
 * «Закрепленное тяжелое оружие нельзя использовать в рукопашной и персонаж с
 * таким оружием считается безоружным до начала своего следующего Хода, если он
 * стрелял из него» (core.json, «Безоружный Бой»). Метку «стрелял из
 * Закреплённого» ставит combat/attack.mjs, гасит начало своего Хода
 * (rules/turn-flags.mjs, firedBracedHeavy).
 */
export const FIRED_BRACED_FLAG = "firedBracedHeavy";

export function firedBracedHeavyIds(actor) {
  const v = actor?.getFlag?.(SYSTEM, FIRED_BRACED_FLAG) ?? actor?.flags?.[SYSTEM]?.[FIRED_BRACED_FLAG];
  return Array.isArray(v) ? v.map(String) : [];
}

/** Тяжёлое оружие сейчас Закреплено или из Закреплённого стреляли в этом Ходу. */
export function braceBlocksMelee(item) {
  if (!improvisedRow(item?.system).heavy) return false;
  const actor = item?.actor ?? item?.parent ?? null;
  if (!actor) return false;
  return !!braceCheck(actor, item) || firedBracedHeavyIds(actor).includes(String(item.id));
}

/**
 * Метка профиля удара оружием. По ней же его узнаёт HUD и окно атаки.
 * Была «Удар в упор» — переименована по просьбе владельца 06.09.2026:
 * «в упор» в этой системе уже занято дальностью стрельбы, и игроки читали
 * метку как условие дистанции, а не как «бей тем, что в руках».
 */
export const IMPROVISED_MELEE_LABEL = "Ударить оружием";

/** Всё – Оружие: Избирательная атака импровизированным оружием, кроме как в торс, теряет Primitive. */
export function everythingAWeaponStrips(actor, aimValue) {
  return !!aimValue && aimValue !== "torso" && noImprovisedPenalty(actor);
}

/**
 * Полагается ли этому предмету профиль удара в упор.
 *
 * Четыре условия; первые три — по просьбе владельца, четвёртое — книга:
 *
 * 1. ОРУЖИЕ НАДЕТО. Прикладом бьют тем, что в руках; ствол в рюкзаке такого
 *    профиля не даёт. Гейт стоит ЗДЕСЬ, а не у каждого читателя: HUD и так
 *    показывает только надетое, но окно атаки открывается и для снятого
 *    оружия, и без общего условия профиль там бы всплывал.
 * 2. Оружие СТРЕЛКОВОЕ — у рукопашного свой рукопашный профиль и так есть.
 * 3. Это не интегральная атака (кислотный плевок, вопль, демонические дары):
 *    у них нет физического приклада. Если он всё же нужен конкретному предмету
 *    (экзотическое оружие Дредноута и т.п.), включается точечно флагом
 *    allowGunMeleeStrike — тот же гейт, что стоял у кнопки HUD до переезда.
 *
 * Чего здесь НЕТ и быть не может: способа удалить этот профиль или сохранить
 * его в предмет. Он СЧИТАЕТСЯ на каждый вызов и нигде не хранится — редактор
 * профилей на листе предмета (sheets/item-sheet.mjs) читает system.profiles
 * напрямую и его не видит, поэтому у него нет ни строки, ни крестика. Вместе с
 * удалённым оружием он исчезает сам: считать станет не из чего.
 */
export function canStrikeWithGun(item, { isIntegralAttack } = {}) {
  const sys = item?.system || {};
  if (!sys.equipped) return false;
  if (sys.weaponClass === "melee") return false;
  // Метательное/Граната (стр. 40, wdbc-x1nz.2.58): «в рукопашной может
  // использоваться как рукопашное оружие» — своим ЖЕ профилем (нож остаётся
  // ножом), а не синтетическим «прикладом» IMPROVISED_BY_CLASS ниже (там нет
  // ключа "thrown", и без этого исключения оно ловило бы фолбэк «как Посох»,
  // теряя собственные Урон/Тип/Пробитие). Рукопашное использование включает
  // opts.forceMelee (см. attackIsMelee) — оно уже не трогает этот профиль.
  if (sys.weaponClass === "thrown") return false;
  // 4. Закреплённое тяжёлое (или стрелял из Закреплённого в этом Ходу) —
  //    рукопашной им нельзя, см. braceBlocksMelee.
  if (braceBlocksMelee(item)) return false;
  const integral = isIntegralAttack ? isIntegralAttack(item) : false;
  if (!integral) return true;
  return !!(item?.getFlag?.(SYSTEM, "allowGunMeleeStrike")
         ?? item?.flags?.[SYSTEM]?.allowGunMeleeStrike);
}

/**
 * Профиль удара в упор для этого оружия — или null, если не полагается.
 *
 * Форма — та же, что у авторского профиля из system.profiles, плюс `melee` и
 * `generated`. Второе поле нужно, чтобы такой профиль было видно отличить от
 * авторского: сохранять его в предмет нельзя, он выводится заново каждый раз.
 */
/**
 * Hefty (?) / Прикладистое (05-01): «При его использовании как рукопашного, оно
 * не получает обычные штрафы на атаку в рукопашной, теряет свойство Primitive,
 * и меняет тип урона на указанный в скобках». Тип — поле heftyType у свойства
 * на предмете ("rending" — Hefty (R)); без него — I(Cr), как у книжных Hefty (I(Cr)).
 * Огринизированное «получает свойство Hefty (I(Cr))».
 * @returns {?{damageType: string, damageSubtype: string}} null — свойства нет
 */
export function heftyStrike(sys) {
  const props = Array.isArray(sys?.weaponProps) ? sys.weaponProps : [];
  const p = props.find(e => e?.key === "hefty") ?? props.find(e => e?.key === "ogryned");
  if (!p) return null;
  const t = p.key === "hefty" ? String(p.heftyType || "") : "";
  if (t === "rending") return { damageType: "rending", damageSubtype: "" };
  if (t === "energy")  return { damageType: "energy",  damageSubtype: "" };
  return { damageType: "impact", damageSubtype: "crushing" };
}

export function improvisedMeleeProfile(item, opts = {}) {
  if (!canStrikeWithGun(item, opts)) return null;
  const p = improvisedRow(item?.system);
  const hefty = heftyStrike(item?.system);
  // Всё – Оружие (Талант): «не получает штрафы на попадание… (в т.ч. стрелкового оружия как рукопашного)».
  const noPenalty = !!item?.parent && noImprovisedPenalty(item.parent);
  if (hefty) {
    const typeLbl = hefty.damageType === "rending" ? "R" : hefty.damageType === "energy" ? "E" : "I(Cr)";
    return {
      label: IMPROVISED_MELEE_LABEL,
      melee: true,
      generated: true,
      meleeCategory: p.like,
      range: p.range,
      damage: p.damage,
      damageType: hefty.damageType,
      damageSubtype: hefty.damageSubtype,
      penetration: 0,
      weaponProps: [{ key: "imprecise" }],
      balance: p.balance,
      attackMod: 0,
      note: `Прикладистое — как ${p.like}, досягаемость ${p.range}, Баланс ${p.balance}, без штрафа атаки и без Primitive, урон ${typeLbl}.`
    };
  }
  return {
    label: IMPROVISED_MELEE_LABEL,
    melee: true,
    generated: true,
    // Категория рукопашного — та, которой книга велит бить: «как Булава»,
    // «как Посох» (решение владельца 06.09.2026, вариант «а»). Она отдельным
    // полем, а не меткой, потому что метку видит игрок в списке профилей и там
    // должно стоять «Ударить оружием», а не «Посох».
    //
    // Что это меняет: Melee Training по книге открывает АЛЬТЕРНАТИВНЫЕ приёмы
    // и хваты, а не саму атаку («Типы Рукопашного Оружия... отображает
    // специализацию Таланта Melee Training для использования альтернативных
    // приемов и хватов», корбук, «II. МЕХАНИКА → БОЙ»). Поэтому нетренированный
    // ударит прикладом всегда — просто Обычной Атакой, Стандартной Стойкой и
    // Базовым Хватом. Булава вдобавок освобождена от Таланта прямой цитатой
    // книги (constants/weapon-categories.mjs::MELEE_TRAINING_EXEMPT), так что
    // разница видна только у приклада ВИНТОВКИ, который бьёт как Посох.
    meleeCategory: p.like,
    range: p.range,
    damage: p.damage,
    damageType: "impact",
    // I(Cr) по таблице книги. Без явного поля attack-weapon.mjs взял бы
    // подтип самого ствола (напр. Взрывной у болтера) — прикладом не взрывают.
    damageSubtype: "crushing",
    penetration: 0,
    weaponProps: [{ key: "imprecise" }, { key: "primitive" }],
    balance: p.balance,
    attackMod: noPenalty ? 0 : p.attackMod,
    note: `Импровизированное рукопашное — как ${p.like}, досягаемость ${p.range}, Баланс ${p.balance}, атака ${noPenalty ? "без штрафа (Всё – Оружие)" : p.attackMod}.`
  };
}

/**
 * Все профили оружия: авторские из system.profiles плюс выводимые.
 *
 * Порядок важен и не случаен: авторские идут первыми и сохраняют свои индексы.
 * По индексу профиля хранится выбор игрока (флаг hudProfile на предмете) и
 * ходит techniqueOpts.profileIdx — вставь выводимый профиль в начало, и у всех
 * уже сделанных выборов молча съедет смысл.
 */
export function weaponProfiles(item, opts = {}) {
  const authored = Array.isArray(item?.system?.profiles) ? item.system.profiles : [];
  const improvised = improvisedMeleeProfile(item, opts);
  const gauntlet = safeguardGauntletProfile(item);
  const jarnthruma = jarnthrumaThrowProfile(item);
  return [...authored, ...(improvised ? [improvised] : []), ...(gauntlet ? [gauntlet] : []), ...(jarnthruma ? [jarnthruma] : [])];
}

/** Подпись выводимого профиля Безопасной Гарды. */
export const SAFEGUARD_GAUNTLET_LABEL = "Латная перчатка (Гарда)";

/**
 * Безопасная Гарда (мод И-9, core стр. 226): «позволяет атаковать оружием, используя профиль латной перчатки».
 * Профиль — Латная Перчатка книги (стр. 216): 1d5+1 I(Cr), Pen 0, Баланс −1, Imprecise, Primitive; категория
 * «Кулаки». Выводится, пока мод с gauntletProfile установлен на это оружие (моды — соседние предметы актора).
 */
export function safeguardGauntletProfile(item) {
  if (!item?.id || item?.system?.weaponClass !== "melee") return null;
  const has = [...(item.parent?.items ?? [])].some(m => m?.type === "weaponMod"
    && m.system?.installedOn === item.id && m.system?.effects?.gauntletProfile);
  if (!has) return null;
  return {
    label: SAFEGUARD_GAUNTLET_LABEL, melee: true, generated: true, meleeCategory: "Кулаки",
    range: 0, damage: "1d5+1", damageType: "impact", damageSubtype: "crushing", penetration: 0,
    weaponProps: [{ key: "imprecise" }, { key: "primitive" }], balance: -1, attackMod: 0,
    note: "Безопасная Гарда: удар гардой как Латной Перчаткой — 1d5+1 I(Cr), Pen 0, Баланс −1, Imprecise, Primitive."
  };
}

/** Подпись выводимого профиля Модуля Ярнсрума. */
export const JARNTHRUMA_THROW_LABEL = "Метнуть (Модуль Ярнсрума)";

/**
 * Модуль Ярнсрума (мод глефы, копья, молота или топора; core стр. 225): «Когда оружие держат одной рукой,
 * его можно метнуть как метательное оружие с Rng S.b×2, при этом можно использовать как WS, так и BS по
 * выбору персонажа». Профиль — выстрел классом «метательное» (fireClass, как у встроенного ствола): урон,
 * Пробитие и свойства самого оружия, +S.b к урону метательного (combat/attack.mjs); anyChar — окно атаки
 * берёт лучшую из WS и BS. «Раз в Ход вернуть в руку» — оружие из рук системой не уходит, отдельной кнопки нет.
 */
export function jarnthrumaThrowProfile(item) {
  if (!item?.id || item?.system?.weaponClass !== "melee") return null;
  const has = [...(item.parent?.items ?? [])].some(m => m?.type === "weaponMod"
    && m.system?.installedOn === item.id && m.system?.effects?.jarnthruma && !m.system?.spent);
  if (!has) return null;
  const s = item.system;
  const sb = Number(item.parent?.system?.characteristics?.s?.bonus) || 0;
  return {
    label: JARNTHRUMA_THROW_LABEL, generated: true, ownFire: true, fireClass: "thrown", anyChar: true,
    rof_single: 1, rof_semi: 0, rof_full: 0, magazineMax: 0, magazineCur: 0, reload: "",
    range: sb * 2, damage: s.damage, damageType: s.damageType, damageSubtype: s.damageSubtype ?? "",
    penetration: s.penetration, weaponProps: Array.isArray(s.weaponProps) ? s.weaponProps : [],
    note: `Модуль Ярнсрума: метнуть одной рукой — RNG ${sb * 2} м (S.b×2), тест по лучшей из WS и BS.`
  };
}

/** Рукопашный ли это профиль (у авторских поля нет — значит по предмету). */
export function isMeleeProfile(profile) {
  return !!profile?.melee;
}

/**
 * Рукопашная ли эта атака — ЕДИНОЕ решение для окна атаки и для самого броска
 * (wdbc-bs0q).
 *
 * Раньше формула «weaponClass === melee || forceMelee» была выписана в двух
 * местах: в окне (sheets/attack-dialog.mjs) и в исполнителе броска
 * (combat/attack.mjs). Пока рукопашность зависела только от предмета, копии
 * совпадали. Как только появился рукопашный ПРОФИЛЬ у стрелкового, они
 * разошлись — и разошлись молча: окно катило тест по WS и писало «Рукопашная
 * атака», а бросок считал ту же атаку стрельбой. Цена расхождения не
 * косметическая: S.b не прибавлялся к урону (flatBonus берёт его только у
 * рукопашной), а кнопки защиты в карточке уезжали в стрелковую ветку, где
 * Парирование требует Талант «Щит Клинков».
 *
 * Поэтому решение одно и живёт здесь. Профиль важен наравне с предметом:
 * «Ударить оружием» — рукопашная атака стрелковым оружием, и это её свойство, а
 * не свойство ствола.
 *
 * @param {object} sys     system оружия
 * @param {object} opts    { forceMelee, profile }
 */
export function attackIsMelee(sys, { forceMelee = false, profile = null } = {}) {
  return sys?.weaponClass === "melee" || !!forceMelee || isMeleeProfile(profile);
}

/**
 * system оружия для расчёта Длины Оружия рукопашным профилем стрелкового
 * оружия (rng-475): у приклада и у Крюка своя досягаемость (profile.range,
 * число или диапазон «2-4»), а system.range у ствола — дальность стрельбы.
 * Без этой подмены правило 4 («слишком длинное оружие вблизи») брало Rng
 * ствола и давало штраф в сотни пунктов. Рукопашному оружию и стрелковым
 * профилям возвращается тот же sys.
 */
export function sysWithMeleeProfileReach(sys, profile) {
  if (!profile?.melee || sys?.weaponClass === "melee") return sys;
  const m = String(profile.range ?? "").match(/(\d+)(?:\s*[-–]\s*(\d+))?/);
  const a = m ? Number(m[1]) : 0;
  const b = m && m[2] ? Number(m[2]) : a;
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  return { ...sys, range: max, rangeMin: min < max ? min : 0 };
}

// ════════════════════════════════════════════════════════════════════════════
//  СВОЙ СТВОЛ ПРОФИЛЯ — комби-оружие (wdbc-jho9).
//
//  Второй ствол комби-оружия (болтер + мелта-подствольник) — не просто другой
//  урон: у него своя скорострельность, свой магазин, своя перезарядка и свои
//  боеприпасы. Решение владельца 26.09.2026 — отдельный магазин, как в книге.
//  Профиль с `ownFire: true` несёт эти поля сам (rof_single/rof_semi/rof_full,
//  magazineMax/magazineCur, reload, range, weaponType для подбора боеприпаса,
//  loadedAmmoId), и на время атаки/перезарядки они подменяют поля оружия —
//  одной функцией, чтобы окно атаки, бросок и перезарядка видели одно и то же.
//  Профиль без `ownFire` ведёт себя ровно как раньше: стреляет магазином
//  самого оружия.
// ════════════════════════════════════════════════════════════════════════════

/** Есть ли у профиля свой ствол (магазин, скорострельность). */
export function profileHasOwnFire(profile) {
  return !!profile?.ownFire;
}

/**
 * Свой магазин у профиля: свой ствол без `sharedMagazine`. Режим с общим магазином (второй режим
 * Сейсмической Пушки, core стр. 171 — 60 выстрелов на оба) берёт дальность и очередь свои,
 * а патроны, перезарядку и боеприпас — оружия.
 */
export function profileHasOwnMagazine(profile) {
  return !!profile?.ownFire && !profile.sharedMagazine;
}

/** system оружия, каким его видит атака/перезарядка этим профилем. */
export function sysWithProfileFire(sys, profile) {
  // Примкнутый штык (rules/integrated-gun.mjs, core стр. 199): удар — рукопашная атака телом штыка
  // (класс, хват, Баланс, досягаемость, категория), магазин и режимы ствола в ней не участвуют.
  if (profile?.meleeBody) return { ...sys, ...profile.meleeBody };
  if (!profileHasOwnFire(profile)) return sys;
  const n = k => Number(profile[k]) || 0;
  const shared = !profileHasOwnMagazine(profile);
  return {
    ...sys,
    rof_single: n("rof_single"), rof_semi: n("rof_semi"), rof_full: n("rof_full"),
    ...(shared ? {} : { magazineMax: n("magazineMax"), magazineCur: n("magazineCur"), reload: profile.reload ?? sys.reload }),
    ...(n("range") > 0 ? { range: n("range") } : {}),
    weaponType: profile.weaponType || sys.weaponType,
    ...(shared ? {} : { loadedAmmoId: profile.loadedAmmoId || "" }),
    // Встроенный ствол — свой подвид урона, даже пустой (не лазерный подвид винтовки-носителя).
    ...(profile.integrated ? { damageSubtype: profile.damageSubtype ?? "" } : {}),
    // Встроенный ствол рукопашного оружия (Древкопушка/Ствол-рукоятка, rules/integrated-gun.mjs):
    // выстрел из него — стрелковая атака классом самого ствола (attackIsMelee читает weaponClass).
    ...(profile.fireClass ? { weaponClass: profile.fireClass } : {}),
    // Подствольник Комбищита: штраф как у атаки щитом (rules/integrated-gun.mjs).
    ...(Number(profile.attackMod) ? { attackBonus: (Number(sys.attackBonus) || 0) + Number(profile.attackMod) } : {})
  };
}

/** Индекс авторского профиля на предмете (явный, иначе поиск по ссылке/имени). */
export function authoredProfileIndex(item, profile, explicitIdx = null) {
  const list = Array.isArray(item?.system?.profiles) ? item.system.profiles : [];
  const i = explicitIdx == null || explicitIdx === "" ? NaN : Number(explicitIdx);
  if (Number.isInteger(i) && i >= 0 && i < list.length) return i;
  if (!profile) return -1;
  const byRef = list.indexOf(profile);
  if (byRef >= 0) return byRef;
  return list.findIndex(p => p?.ownFire && (p.label ?? "") === (profile.label ?? ""));
}

/** Патч предмета: поменять поля ствола профиля idx (магазин, боеприпас). */
export function profileFireUpdate(item, idx, fields) {
  const arr = (item?.system?.profiles || []).map(p => ({ ...p }));
  if (!arr[idx]) return {};
  Object.assign(arr[idx], fields);
  return { "system.profiles": arr };
}
