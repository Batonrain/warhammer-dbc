// module/rules/weapon-mod-profile.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Фильтр профиля модификации оружия (справка Аудита «Моды оружия» И-1, core
//  стр. 207): «на всех профилях со свойством Tearing» (Зубья Кракена), «на всех
//  профилях лезвий» (Латейская Сталь/Зубья, Ядовитый Желоб — R), «на всех
//  профилях, наносящих I(Cr) урон и имеющих Primitive, кроме Посоха» (Усиленное),
//  «на всех профилях бойков и посоха» (Телдритовый Сердечник — I). Профиль — тот,
//  которым бьют: доп. профиль оружия (system.profiles) или основной (поля самого
//  оружия). Чистая функция; читает combat/weapon-mods.mjs::getModEffects.
// ════════════════════════════════════════════════════════════════════════════

const keyOf = p => String(p?.key ?? p ?? "");

// Бойки (кистень, молот, булава, кулак, перчатка) и посох — I(Cr); прочее (клинки) — R.
const HEAD_RE = /кистень|молот|булав|кулак|перчатк|посох|flail|hammer|maul|mace|fist|glove|staff/i;

/**
 * Стабилизатор Силового Поля (И-5, core стр. 207): «Оружие наносит R или I(Cr) Dmg
 * вместо E Dmg своими лезвиями или бойками соответственно». Возвращает новый тип и
 * подвид урона или null — менять нечего (урон не E).
 */
export function stabilizedDamage(weapon, profile, damageType) {
  if (damageType !== "energy") return null;
  const kind = `${profile?.label ?? ""} ${weapon?.system?.meleeCategory ?? ""} ${profile ? "" : weapon?.name ?? ""}`;
  return HEAD_RE.test(kind) ? { damageType: "impact", damageSubtype: "crushing" } : { damageType: "rending", damageSubtype: "" };
}

/** Подходит ли профиль под фильтр мода. Пустой фильтр — подходит всегда. */
export function modProfileMatches(filter, weapon, profile = null) {
  const f = filter ?? {};
  const props = f.props ?? [], types = f.damageTypes ?? [], subs = f.subtypes ?? [], excl = f.excludeLabels ?? [];
  if (!props.length && !types.length && !subs.length && !excl.length) return true;
  const ws = weapon?.system ?? {};
  const src = profile ?? ws;
  const have = new Set((Array.isArray(src.weaponProps) ? src.weaponProps : ws.weaponProps ?? []).map(keyOf));
  if (props.some(k => !have.has(k))) return false;
  const type = src.damageType ?? ws.damageType ?? "";
  if (types.length && !types.includes(type)) return false;
  const sub = src.damageSubtype ?? ws.damageSubtype ?? "";
  if (subs.length && !subs.includes(sub)) return false;
  // Основной профиль — по имени самого оружия («Staff / Посох»), доп. — по своей подписи.
  const label = String(profile ? profile.label ?? "" : weapon?.name ?? "").toLowerCase();
  if (label && excl.some(x => label.includes(String(x).toLowerCase()))) return false;
  return true;
}
