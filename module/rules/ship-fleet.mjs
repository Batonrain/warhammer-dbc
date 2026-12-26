// module/rules/ship-fleet.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Флотилии (Книга Пустоты v4, гл. VII): эскадры, массированный огонь, приказы
//  союзников и вассалов, «допустимые потери» и упрощённые криты кораблей-НИП.
// ════════════════════════════════════════════════════════════════════════════

// Уровни Выучки (CR) по книге: навык 20…60, бонус — десятки.
const CR_LEVELS = [20, 30, 40, 50, 60];

/** Навык экипажа из поля crew.rating («Умелый (30)», «40», «Ветераны»). */
export function crewSkill(rating) {
  const s = String(rating ?? "");
  const n = Number(s.match(/\d+/)?.[0]);
  if (Number.isFinite(n) && n > 0) return n;
  const words = [/неумел/i, /умел/i, /искус/i, /ветеран/i, /отбор/i];
  const i = words.findIndex(r => r.test(s));
  return i >= 0 ? CR_LEVELS[i] : 30;
}

/** Индекс строки таблиц приказов (0 Неумелый … 4 Отборный). */
export function crLevelIndex(skill) {
  const v = Number(skill) || 0;
  let idx = 0;
  CR_LEVELS.forEach((t, i) => { if (v >= t) idx = i; });
  return idx;
}

/** Шесть приказов кораблям-НИП: эффект по пяти уровням CR (Неумелый … Отборный). */
export const SHIP_ORDERS = {
  launchCraft: { name: "Авиация, на взлёт!", desc: "Взлётные палубы выпускают готовые к вылету эскадрильи.",
    byCr: ["один вылет", "один вылет", "два вылета", "три вылета", "четыре вылета"] },
  damageControl: { name: "Борьба за живучесть", desc: "Вернуть в строй узлов (повреждённых, выведенных из строя, разгерметизированных, обесточенных) или потушить пожаров — по бонусу CR. Начав, корабль может исполнять другие приказы.",
    byCr: ["4 хода", "4 хода", "3 хода", "2 хода", "1 ход"] },
  targetLock: { name: "Навести орудия", desc: "В этом СХ бонус к DT и броскам на попадание.",
    byCr: ["+5 к DT, +5 на попадание", "+5 к DT, +10 на попадание", "+10 к DT, +15 на попадание", "+10 к DT, +20 на попадание", "+15 к DT, +20 на попадание"] },
  reloadOrdnance: { name: "Переоснастить ордонанс", desc: "Торпедные аппараты заряжены; к вылету готово эскадрилий по общей S ангарных отсеков.",
    byCr: null },
  allAhead: { name: "Полный ход!", desc: "В этом СХ SPD больше, но двигаться только по прямой.",
    byCr: ["+1 ПЕ", "+1d5 ПЕ", "+1d5+1 ПЕ", "+1d5+2 ПЕ", "+2d5 ПЕ"] },
  prepareManoeuvre: { name: "Приготовиться к манёвру!", desc: "В этом СХ прибавка к MN.",
    byCr: ["+5 к MN", "+5 к MN", "+10 к MN", "+10 к MN", "+15 к MN"] }
};

/** Эффект приказа для данного навыка экипажа. */
export function orderEffect(key, skill) {
  const o = SHIP_ORDERS[key];
  if (!o) return null;
  const idx = crLevelIndex(skill);
  const crBonus = Math.floor((Number(skill) || 0) / 10);
  const extra = key === "damageControl" ? ` Узлов/пожаров: ${crBonus}.` : "";
  return { name: o.name, text: `${o.desc}${o.byCr ? ` ${o.byCr[idx]}.` : ""}${extra}`, idx, crBonus };
}

/** Эскадра: общий CR — наименьший; инициатива 1d10 + наивысший бонус DT. */
export function squadronProfile(ships) {
  const list = (ships || []).filter(Boolean);
  if (!list.length) return { crSkill: 0, initBonus: 0, mn: 0 };
  return {
    crSkill: Math.min(...list.map(s => crewSkill(s.crewRating))),
    initBonus: Math.max(...list.map(s => Math.floor((Number(s.detection) || 0) / 10))),
    mn: Math.min(...list.map(s => Number(s.manoeuvrability) || 0))
  };
}

/** Массированный огонь: каждый узел сверх первого — +10 на попадание и +1 к S. */
export function massedFireBonus(nodeCount) {
  const extra = Math.max(0, (Number(nodeCount) || 0) - 1);
  return { hit: extra * 10, strength: extra };
}

/**
 * Строй эскадры: цепь без прорех длиннее maxGap (3 ПЕ). Точки — {x, y} в ПЕ.
 * Возвращает true, если все корабли связаны.
 */
export function squadronChainOk(points, maxGap = 3) {
  const pts = (points || []).filter(Boolean);
  if (pts.length < 2) return true;
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const i = queue.shift();
    pts.forEach((p, j) => {
      if (seen.has(j)) return;
      if (Math.hypot(p.x - pts[i].x, p.y - pts[i].y) <= maxGap) { seen.add(j); queue.push(j); }
    });
  }
  return seen.size === pts.length;
}

/** «Допустимые потери» корабля-НИП: HI + бонус CR, не больше предела CP/CM. */
export function npcLossLimit(hi, skill, max = 100) {
  return Math.min(Number(max) || 100, (Number(hi) || 0) + Math.floor((Number(skill) || 0) / 10));
}

/** Упрощённая таблица критов кораблей-НИП (1d5; 6+ — только с бонусами вроде Havoc). */
export const NPC_CRIT_TABLE = [
  "Переборки ломаются, корпус трескается: +2 урона HI (+4, если орудие бьёт сразу по нескольким узлам).",
  "Удачное попадание: один орудийный узел по выбору атакующего выходит из строя.",
  "Повреждены датчики: −10 на тесты Стрельбы до ремонта.",
  "Повреждены маневровые двигатели: −20 к MN до ремонта.",
  "Пожар: каждый СХ CP и CM −1d10; сразу один узел (по выбору МИ) выходит из строя.",
  "Мощный взрыв выводит из строя пустотные щиты до ремонта."
];

/** Строка таблицы по броску (с бонусами); всё выше 6 — строка 6. */
export function npcCritResult(roll) {
  const i = Math.max(1, Math.min(6, Math.floor(Number(roll) || 1)));
  return { index: i, text: NPC_CRIT_TABLE[i - 1] };
}
