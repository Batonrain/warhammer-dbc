// module/rules/daemon-weapon-props.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Демонические Свойства оружия без машинного свойства (стр. 429–433, 8-core
//  п.3). Свойство хранится строкой таблицы в system.daemonWeapon.properties
//  ({god, name, text, roll}); здесь — что из них считает система:
//
//   «Пока в руках» (оружие в руке — флаг руки, тот же, что rules/hands.mjs):
//     Стремительность — Unnatural A (½W.b демона, окр.▲);
//     Сладкоуст       — Unnatural F (½W.b демона, окр.▲);
//     Вопль           — рейтинг Страха 1;
//     Живая Магия     — +2×W.b демона к психотестам и Пси-чутью.
//   «Нанося непоглощённый урон» (combat/daemon-weapon-props.mjs):
//     Хлад Пустоты — 1d10 урона в T; Ослабление — 1d10 в S;
//     Дегенерация — 1d10 в A; Жажда — 1 Усталость.
//
//  Остальное — за столом или ждёт своей системы (список в журнале Кода, 8-core).
//  Модуль чистый: rules/character.mjs и источник правил читают его без Foundry.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Имена свойств связанного демона (без регистра). */
export function daemonPropNames(item) {
  const dw = item?.system?.daemonWeapon;
  if (!dw?.bound) return [];
  return (dw.properties ?? []).map(p => String(p?.name ?? p ?? "").trim().toLowerCase()).filter(Boolean);
}

/** W.b демона в оружии. */
export const daemonWb = item => Math.max(0, Number(item?.system?.daemonWeapon?.demonWb) || 0);

/** Оружие в руке (тот же флаг, что rules/hands.mjs::getHeldHand). */
export function weaponHeld(item) {
  const f = k => item?.getFlag?.(NS, k) ?? item?.flags?.[NS]?.[k];
  return !!(f("heldHand") ?? f("shieldHand") ?? f("weaponHand"));
}

const has = (item, name) => daemonPropNames(item).includes(name);

/** Unnatural от свойств демона в руке: {ag, fel}. */
export function daemonHeldCharBonus(item) {
  if (item?.type !== "weapon" || !weaponHeld(item)) return {};
  const half = Math.ceil(daemonWb(item) / 2);
  const out = {};
  if (half && has(item, "стремительность")) out.ag = half;
  if (half && has(item, "сладкоуст")) out.fel = half;
  return out;
}

/** Рейтинг Страха от «Вопля» в руке (0 — нет). */
export function daemonHeldFear(item) {
  return item?.type === "weapon" && weaponHeld(item) && has(item, "вопль") ? 1 : 0;
}

/** Правила «в руках» для конвейера бросков (источник «daemonWeaponHeld», sources.mjs). */
export function daemonHeldRules(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    if (item?.type !== "weapon" || !weaponHeld(item) || !has(item, "живая магия")) continue;
    const value = 2 * daemonWb(item);
    if (!value) continue;
    const label = `Живая Магия (${item.name})`;
    out.push({ id: `daemonWeapon.livingMagic.${item.id}`, label, when: {},
      effects: [{ kind: "rollBonus", target: ["power", "skill:psyniscience"], value, label, auto: true }] });
  }
  return out;
}

/** Последствия непоглощённого урона оружием: [{char, formula}|{fatigue}]. */
export const DAEMON_ON_DAMAGE = {
  "хлад пустоты": { char: "t", formula: "1d10" },
  "ослабление":   { char: "s", formula: "1d10" },
  "дегенерация":  { char: "ag", formula: "1d10" },
  "жажда":        { fatigue: 1 },
  // Мутаген (Тзинч, стр. 432): тест T−10 цели, провал — случайная мутация.
  "мутаген":      { special: "mutagen" },
  // Желчная Закалка (Нургл, стр. 431): цель теряет полудействие или выходит из Караула; «яд».
  "желчная закалка": { special: "bile" }
};

/** Что делает оружие при непоглощённом уроне (по свойствам связанного демона). */
export function daemonOnDamageEffects(item) {
  return daemonPropNames(item).filter(n => DAEMON_ON_DAMAGE[n]).map(n => ({ name: n, ...DAEMON_ON_DAMAGE[n] }));
}

// ── Ауры «пока в руках» (8-core п.3, стр. 430–431) ─────────────────────────
// «Все без Покровительства <бога> в W.b демона метрах»: Снотворный Мукус
// (Слаанеш, −20 A и P), Воплощение Распада (Нургл, −20 T; −1 к T.b — не
// смоделировано), Губительный Смрад (Нургл, −10 WS/BS/A/I/P «при дыхании» —
// кто не дышит, не задет). Источник «daemonWeaponAuras» (sources.mjs) находит
// держащих на сцене; здесь — перевод в правила.
export const DAEMON_AURAS = {
  "снотворный мукус":   { mods: { ag: -20, per: -20 } },
  "воплощение распада": { mods: { t: -20 } },
  "губительный смрад":  { mods: { ws: -10, bs: -10, ag: -10, int: -10, per: -10 }, breath: true }
};

/** Свойства-ауры оружия в руке: [{ name, mods, breath }] (пусто — не держит или нет аур). */
export function daemonAurasOf(item) {
  if (item?.type !== "weapon" || !weaponHeld(item)) return [];
  return daemonPropNames(item).filter(n => DAEMON_AURAS[n]).map(n => ({ name: n, ...DAEMON_AURAS[n] }));
}

/** Не дышит (Машина, Клеточный Контроль…) — прямой просмотр записей, без сбора правил (иначе рекурсия). */
function noBreath(actor) {
  for (const item of actor?.items ?? []) {
    for (const g of item?.flags?.[NS]?.mechanics ?? []) for (const e of g?.entries ?? [])
      if (e?.kind === "capability" && e.capabilityKey === "env.noBreath") return true;
  }
  return false;
}

/**
 * Правила задетому. sources — [{ weapon, god, holder, distance }] (distance в метрах).
 * Покровитель того же бога (rules/talent-targets.mjs::actorPatronKey) не задет.
 */
export function daemonAuraRules(actor, sources = [], patronOf = a => {
  const sys = a?.system ?? {};
  return String(sys.allegiance ?? (sys.alignment === "heretic" ? sys.patronGod : "") ?? "").trim();
}) {
  const out = [];
  const patron = patronOf(actor);
  for (const s of sources) {
    if (!(Number(s.distance) <= daemonWb(s.weapon)) || (s.god && patron === s.god)) continue;
    for (const aura of daemonAurasOf(s.weapon)) {
      if (aura.breath && noBreath(actor)) continue;
      const title = aura.name.charAt(0).toUpperCase() + aura.name.slice(1);
      const label = `${title} (${s.weapon.name}, ${s.holder})`;
      out.push({ id: `daemonWeapon.aura.${aura.name}.${s.weapon.id}`, label, when: {},
        effects: Object.entries(aura.mods).map(([k, v]) => ({ kind: "rollBonus", target: `basedon:${k}`, value: v, auto: true, label })) });
    }
  }
  return out;
}

// ── Питаемый Бойней (Кхорн, стр. 431) ─────────────────────────────────────
// «Убив живое существо, владелец немедленно восстанавливает 1d10 Ран или 1d5
// Усталости». Живое — не демон, не Машина, не техника. Такт — «смерть
// констатирована» (sheets/tabs/body.mjs), исполнитель — combat/daemon-weapon-props.mjs.
const NOT_LIVING_TYPES = new Set(["vehicle", "ship", "starSystem", "planet", "formation", "daemon", "demonPrince"]);
export function slaughterFedApplies(weapon, victim) {
  if (!daemonPropNames(weapon).includes("питаемый бойней") || !victim) return false;
  if (NOT_LIVING_TYPES.has(victim.type)) return false;
  for (const i of victim.items ?? []) {
    if (i?.type !== "trait") continue;
    const n = String(i.name ?? "");
    if (/^(daemonic|machine)\b/i.test(n) || /(?<![А-Яа-яЁё])(Демонический|Машина)(?![А-Яа-яЁё])/.test(n)) return false;
  }
  return true;
}

/** Блеск (Слаанеш, стр. 430): «Тесты Избегания от этого оружия −10». */
export const daemonEvasionPenalty = item => (daemonPropNames(item).includes("блеск") ? -10 : 0);

/**
 * Жатва Черепов (Кхорн, стр. 431): «Избирательные атаки этим оружием в голову
 * (но не в глаза) получают бонус +40 и не считаются Ментальными» — +40 к
 * пункту «Голова» в списке целей. «Не Ментальные» гейтить нечего (см.
 * capabilities.mjs, calledShot.notMental).
 */
export const daemonHeadCalledShotBonus = item => (daemonPropNames(item).includes("жатва черепов") ? 40 : 0);

/** Пронзатель (Неделимый, стр. 430): «При Экстремальном Уроне оружие получает +W.b демона к Dmg». */
export const daemonExtremeDamageBonus = (item, hasExtreme) =>
  (hasExtreme && daemonPropNames(item).includes("пронзатель") ? daemonWb(item) : 0);
