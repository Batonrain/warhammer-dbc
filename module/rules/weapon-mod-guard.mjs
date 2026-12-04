// module/rules/weapon-mod-guard.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Моды оружия — Парирование и защита (справка Аудита «Моды оружия» И-9,
//  core стр. 226, «Модификации рукопашного оружия» и «щитов»).
//
//  Клинколомы   — «после успешного Парирования вражеской атаки клинковым
//                 оружием потратить 2 оставшихся Успеха … свободным действием
//                 провести приём Обезоруживание (требует одноимённого Таланта)».
//                 Решение Сергея 01.12 (К-В6): против ЛЮБОГО оружия в руках, кроме
//                 встроенного (импланты, бионика) и естественного (кулак, когти, зубы).
//  Фонарь       — «фонарь выключен, персонаж парирует щитом рукопашную атаку —
//                 2 Успеха: включить и ослепить, попадание Blinding (−2)».
//  Безопасная Гарда — «+2 AP против рукопашных атак в руку с оружием; если оружие
//                 примитивное, то и броня тоже»; профиль латной перчатки — в
//                 combat/weapon-profiles.mjs.
//  Зеркало      — «с Талантом Blind Fighting — Избегать атак со спины без обычных
//                 штрафов».
//  Якоря        — Sturdy, пока якоря выпущены (запись Механики мода) — снятие
//                 движением и Парированием: combat/weapon-mod-guard.mjs.
//  Коготь Корвус — «профили меча, ножа, глефы или копья — приёмы Захват и
//                 Повалить; −10 на Выпад этими профилями и без Tearing».
//
//  Чистые функции, без Foundry: акторы и предметы — литералы с items/system.
// ════════════════════════════════════════════════════════════════════════════

/** Сколько оставшихся Успехов Парирования стоят Клинколомы и Фонарь. */
export const GUARD_SPEND_COST = 2;

/**
 * Предметы, выдавшие оружие «встроенным» (grantedByItem): Черта (Natural Weapons), имплант, бионика,
 * мутация, Талант, способность. Оружие от Расы/Архетипа (стартовый меч) — обычное, его выбить можно.
 */
export const BUILT_IN_SOURCE_TYPES = Object.freeze(["trait", "implant", "cybernetic", "mutation", "talent", "ability"]);

/** Коготь Корвус: профили, которым он открывает Захват и Повалить. */
export const CORVUS_CATEGORIES = Object.freeze(["Меч", "Нож", "Глефа", "Копьё"]);
/** Коготь Корвус: штраф Выпада этими профилями. */
export const CORVUS_THRUST_PENALTY = -10;

const NS = "warhammer-dbc";
const itemsOf = actor => [...(actor?.items ?? [])];
const fx = mod => mod?.system?.effects ?? {};
const flagOf = (item, key) => item?.getFlag?.(NS, key) ?? item?.flags?.[NS]?.[key];
/** Мод установлен на этот предмет и не выключен тумблером (если включаемый). */
const modOn = (mod, hostId) => mod?.type === "weaponMod" && !!hostId && mod.system?.installedOn === hostId;

/** Категория рукопашного профиля: явная у профиля, иначе подпись профиля, иначе у оружия. */
export function meleeCategoryOf(weapon, profile = null) {
  return String(profile?.meleeCategory || profile?.label || weapon?.system?.meleeCategory || "");
}

/**
 * Можно ли выбить это оружие Клинколомами: предмет-оружие в руках, не интегральная атака тела
 * (кулак, пинок, укус, когти — integralAttack) и не выданное встроенным (BUILT_IN_SOURCE_TYPES).
 * @param {object} owner   актор атакующего (по нему ищется выдавший предмет)
 */
export function isDisarmableWeapon(owner, weapon) {
  if (!weapon || weapon.type !== "weapon") return false;
  if (flagOf(weapon, "integralAttack")) return false;
  const src = flagOf(weapon, "grantedByItem");
  if (src) {
    const granter = itemsOf(owner).find(i => i?.id === src);
    if (granter && BUILT_IN_SOURCE_TYPES.includes(granter.type)) return false;
  }
  return true;
}

/** Есть ли у актора Талант Disarm / Обезоружить (по имени — пак не даёт ему записи Механики). */
export function hasDisarmTalent(actor) {
  return itemsOf(actor).some(i => i?.type === "talent"
    && /(^|\/\s*)(disarm|обезоружить)\s*($|\/)/i.test(String(i.name ?? "").trim()));
}

/**
 * Клинколомы: показать ли кнопку «Обезоружить» в карточке Парирования.
 * @param {object} o
 * @param {boolean} o.parried        Парирование успешно
 * @param {boolean} o.isMelee        атака рукопашная
 * @param {number}  o.leftover       Успехи сверх снятых попаданий
 * @param {object}  o.parryModFx     getModEffects парирующего оружия
 * @param {boolean} o.attackerDisarmable атакующее оружие можно выбить (isDisarmableWeapon)
 * @param {boolean} o.hasDisarm      у парирующего Талант Disarm
 */
export function bladebreakersOffered({ parried, isMelee, leftover, parryModFx, attackerDisarmable, hasDisarm }) {
  return !!(parried && isMelee && parryModFx?.bladebreakers && attackerDisarmable && hasDisarm
    && (Number(leftover) || 0) >= GUARD_SPEND_COST);
}

/**
 * Фонарь на щите, которым парируют: мод с lanternBlinding, установленный на этот щит и ВЫКЛЮЧЕННЫЙ
 * (включённый фонарь уже светит — вспышки нет). null — нечем ослепить.
 */
export function offLanternOn(actor, shield) {
  if (!shield?.id) return null;
  return itemsOf(actor).find(m => modOn(m, shield.id) && (Number(fx(m).lanternBlinding) || 0) !== 0
    && !(m.system?.activatable && m.system?.active)) ?? null;
}

/** Фонарь: показать ли кнопку вспышки (Парирование щитом рукопашной атаки, 2 Успеха в остатке). */
export function lanternOffered({ parried, isMelee, leftover, parryIsShield, lantern }) {
  return !!(parried && isMelee && parryIsShield && lantern && (Number(leftover) || 0) >= GUARD_SPEND_COST);
}

/** Рука, в которой держат предмет: "left"/"right" (без отметки — основная, правая). */
function heldHandOf(item) {
  const h = flagOf(item, "heldHand") ?? flagOf(item, "shieldHand") ?? flagOf(item, "weaponHand");
  return h === "left" ? "left" : "right";
}

const hasProp = (weapon, key) => (weapon?.system?.weaponProps ?? []).some(p => (p?.key ?? p) === key);

/**
 * Безопасная Гарда: AP руке, держащей оружие с Гардой, против рукопашной атаки.
 * @param {object} actor
 * @param {string} armorKey  "rightArm"/"leftArm"/… (damage.mjs::LOCATION_TO_ARMOR)
 * @returns {{ap:number, primitive:number}} ap — обычная броня (удваивается Primitive атакой как
 *          высокотех.), primitive — примитивная (если само оружие Primitive: не удваивается)
 */
export function safeguardApAt(actor, armorKey) {
  const out = { ap: 0, primitive: 0 };
  if (armorKey !== "rightArm" && armorKey !== "leftArm") return out;
  const items = itemsOf(actor);
  for (const w of items) {
    if (w?.type !== "weapon" || !w.system?.equipped) continue;
    if ((heldHandOf(w) === "left" ? "leftArm" : "rightArm") !== armorKey) continue;
    const bonus = items.filter(m => modOn(m, w.id)).reduce((s, m) => s + (Number(fx(m).safeguardAp) || 0), 0);
    if (!bonus) continue;
    if (hasProp(w, "primitive")) out.primitive += bonus; else out.ap += bonus;
  }
  return out;
}

/** Зеркало: на надетом щите установлен мод rearMirror. */
export function hasRearMirror(actor) {
  const items = itemsOf(actor);
  return items.some(m => m?.type === "weaponMod" && fx(m).rearMirror
    && items.some(w => w?.id === m.system?.installedOn && w.system?.equipped));
}

/**
 * Зеркало + Blind Fighting снимают Незримость атаки со спины (стр. 34, «Скрытная Атака»: вне обзора цели —
 * Незримое) без штрафа. Только если Незримой атаку сделала именно позиция за спиной — Незримое по свойству
 * (психосилы), невидимость, ослепление цели и т.п. зеркало не отменяет.
 */
export function mirrorBypass({ rearOnlyUnseen, detected, blindFighting, mirror }) {
  return !!(rearOnlyUnseen && !detected && blindFighting && mirror);
}

/** Якоря выпущены: включённые моды-якоря на этом щите (или на любом, если щит не указан). */
export function deployedAnchors(actor, shieldId = "") {
  return itemsOf(actor).filter(m => m?.type === "weaponMod" && fx(m).anchors && m.system?.active
    && (!shieldId || m.system?.installedOn === shieldId));
}

/** Коготь Корвус открывает этому профилю Захват/Повалить. */
export function corvusOpens(modFx, weapon, profile = null) {
  if (!modFx?.corvusTalon) return false;
  const cat = meleeCategoryOf(weapon, profile).toLowerCase();
  return !!cat && CORVUS_CATEGORIES.some(c => cat.includes(c.toLowerCase()));
}

/** Коготь Корвус: поправка Выпада (−10) этим профилем; 0 — не действует. */
export function corvusThrustMod(modFx, weapon, profile, maneuverKey) {
  return maneuverKey === "thrust" && corvusOpens(modFx, weapon, profile) ? CORVUS_THRUST_PENALTY : 0;
}

/**
 * Коготь Корвус в окне атаки и в Состязании: разрешает ли он приём, который категория оружия не пускает.
 * Захват — Приём атаки (MELEE_MANEUVERS.grapple), Повалить — Состязание (MELEE_CONTESTS.knockdown).
 */
export function corvusAllowsTechnique(modFx, weapon, profile, key) {
  return (key === "grapple" || key === "knockdown") && corvusOpens(modFx, weapon, profile);
}
