// module/rules/cover-wear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Износ укрытий (справка Аудита «Износ укрытий»; core стр. 36, 80, 123, 226, 492).
//
//  Книга:
//   • стр. 36: «Каждый раз, когда укрытие получает попадание, пробивающее его,
//     оно теряет 1 AP»; против взрывов AP ×2, X Dmg ×3, X(Fr) ×4;
//   • Tyranthikos (стр. 123): 1d10 AP вместо 1;
//   • Звёздные Фантомы, культура (стр. 492): «Попадания по укрытиям наносят
//     удвоенный урон в АР укрытий» — ×2 к потере (и к 1d10 Tyranthikos);
//   • Павеза (стр. 226): установленная — «не деградирующее от урона укрытие»;
//   • Saturation Fire (стр. 80): половина непопавших выстрелов очереди (окр.▲)
//     «попадает в укрытие цели или другое укрытие в 2м»; огонь на подавление —
//     «каждый промах повреждает укрытие в области подавления по его выбору».
//
//  Зона Укрытия (regions/cover.mjs): coverAp — текущий AP, coverApMax —
//  исходный (для вида «повреждено/разрушено» и сброса ГМом), noWear — не
//  изнашивается (Павеза). Чистые функции; бросок по зоне — combat/cover-wear.mjs.
// ════════════════════════════════════════════════════════════════════════════

/** Исходный AP зоны: coverApMax, а пока не записан (старая зона) — текущий AP. */
export function coverApMaxOf(system) {
  const ap = Math.max(0, Number(system?.coverAp) || 0);
  const max = Math.max(0, Number(system?.coverApMax) || 0);
  return Math.max(max, ap);
}

/**
 * Состояние зоны для оверлея (макет UI п.4, одобрен Сергеем 01.12): получает весь
 * system поведения зоны. destroyed — AP 0 при ненулевом исходном; damaged — ниже
 * половины исходного; label — готовая подпись только у Павезы.
 * @returns {{state:"intact"|"damaged"|"destroyed", ap:number, max:number, label?:string}}
 */
export function coverZoneState(system) {
  const ap = Math.max(0, Number(system?.coverAp) || 0);
  const max = coverApMaxOf(system);
  const out = { state: "intact", ap, max };
  if (system?.noWear) return { ...out, label: "🧱 Павеза: не изнашивается" };
  if (max > 0 && ap <= 0) out.state = "destroyed";
  else if (max > 0 && ap < max / 2) out.state = "damaged";
  return out;
}

/** Множитель AP укрытия против этого урона: Взрыв ×2, X Dmg ×3, X(Fr) ×4. */
export function coverBlastMult({ blast = 0, damageType = "", damageSubtype = "" } = {}) {
  if (!(Number(blast) > 0)) return 1;
  return damageSubtype === "fragmentation" ? 4 : damageType === "blast" ? 3 : 2;
}

/** Пробивает ли попадание укрытие: урон больше AP×множитель − Pen. */
export function coverShotPierces(damage, coverAp, { mult = 1, pen = 0 } = {}) {
  return (Number(damage) || 0) > Math.max(0, (Number(coverAp) || 0) * (Number(mult) || 1) - (Number(pen) || 0));
}

/** Потеря AP за пробивающее попадание: 1 (Tyranthikos — бросок 1d10), ×2 у Звёздных Фантомов. */
export function coverWearLoss({ tyranthikosRoll = null, starPhantoms = false } = {}) {
  const base = tyranthikosRoll != null ? Math.max(1, Number(tyranthikosRoll) || 1) : 1;
  return starPhantoms ? base * 2 : base;
}

/** Культура Звёздных Фантомов у атакующего (ключ культуры «…/starphantoms»). */
export function isStarPhantomsCulture(cultureKey) {
  return /(^|\/)starphantoms$/.test(String(cultureKey ?? ""));
}
