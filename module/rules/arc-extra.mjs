// module/rules/arc-extra.mjs
//
// Дополнения свойства Дуга для Электродуги Best.Q (wdbc-3hgd0): Пробитие дуг
// и цепная дуга. Отдельно от combat/arc.mjs — тот тянет геометрию сцены
// (facing → регионы), а эти помощники нужны и карточке атаки, и тестам без
// Foundry. Чистая логика.

/**
 * Доп. атрибуты кнопки Дуги (wdbc-3hgd0, Электродуга Best.Q): Пробитие дуг и
 * цепная дуга. Пусто, если у атаки их нет — кнопка как раньше.
 */
export function arcExtraAttrs(wp) {
  let out = "";
  if (wp?.arcPen != null) out += ` data-arc-pen="${Number(wp.arcPen) || 0}"`;
  if (wp?.arcChainRating > 0) out += ` data-arc-chain-rating="${wp.arcChainRating}" data-arc-chain-damage="${wp.arcChainDamage}"`;
  return out;
}

/**
 * Сколько новых дуг выпускает бросок урона дуги с цепной Дугой (X/…): по одной
 * на каждый кубик, выбросивший X+ (книга, «Arc (X/Y)»: «если несколько кубиков
 * выбрасывают X+, дуга выпускается за каждый»).
 * @param {number[]} dieResults результаты кубиков броска урона дуги
 */
export function chainArcCount(dieResults, chainRating) {
  const x = Number(chainRating) || 0;
  if (x <= 0) return 0;
  return (dieResults ?? []).filter(v => Number(v) >= x).length;
}

/**
 * Arc (X/Y), 05-01: «Если несколько кубиков выбрасывают X+, дуга выпускается
 * за каждый» — по кубам урона всех попаданий атаки (hit.dmgDice). Попадание без
 * записанных кубов (старые пути) считается по итогу урона, как раньше: одна дуга.
 */
export function arcCountFromHits(hits, rating) {
  const x = Number(rating) || 0;
  if (x <= 0) return 0;
  let n = 0;
  for (const h of hits ?? []) {
    if (Array.isArray(h?.dmgDice)) n += chainArcCount(h.dmgDice, x);
    else if ((Number(h?.total) || 0) >= x) n += 1;
  }
  return n;
}

/** Список id уже поражённых дугами этой атаки (из data-атрибута кнопки). */
export function parseArcHitIds(raw) {
  return String(raw ?? "").split(",").map(s => s.trim()).filter(Boolean);
}

// ── Кто уже поражён дугами с какой цели (возврат QA 01.12, 2-06dd) ──
// Книга, Arc: «исключая атакующего и персонажей, что уже получали попадание от
// дуги с этой цели». Флаг сообщения: { [id исходного токена]: [id поражённых] } —
// переживает перерисовку карточки (на кнопке список стирался).
export const ARC_HITS_FLAG = "arcHits";

/** Поражённые дугами с этой исходной цели. */
export function arcHitsFor(map, sourceId) {
  return [...(map?.[sourceId] ?? [])];
}

/** Новая карта после дуги source → target (без повтора). */
export function arcHitsWith(map, sourceId, targetId) {
  const cur = arcHitsFor(map, sourceId);
  if (cur.includes(targetId)) return map;
  return { ...(map ?? {}), [sourceId]: [...cur, targetId] };
}

// ── Кнопка Дуги: остаток на карточке (пачка Г п.12, макет одобрен Сергеем 30.11) ──
// Остаток хранится флагами сообщения arcUsed0…arcUsed19 (combat/card-once.mjs) —
// после перерисовки карточки кнопка помнит, сколько дуг уже отработано.
export const ARC_USED_MAX = 20;
export const arcUsedKey = i => `arcUsed${i}`;

/** Сколько дуг этой карточки уже отработано (по флагам сообщения). */
export function arcUsedCount(isUsed) {
  let n = 0;
  while (n < ARC_USED_MAX && isUsed(arcUsedKey(n))) n++;
  return n;
}

/** Состояние кнопки: подпись и погашена ли. total — дуг у атаки, used — отработано. */
export function arcButtonState(total, used, tail = "") {
  const t = Math.max(0, Number(total) || 0), u = Math.min(t, Math.max(0, Number(used) || 0));
  if (u >= t) return { disabled: true, left: 0, label: `⚡ Дуги израсходованы (${t} из ${t})` };
  if (u === 0) return { disabled: false, left: t, label: `⚡ Дуга${t > 1 ? ` ×${t}` : ""}: ${tail}` };
  return { disabled: false, left: t - u, label: `⚡ Дуга: осталась ${t - u} из ${t} — выберите цель` };
}
