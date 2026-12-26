// module/apps/statblock/build.mjs
// ════════════════════════════════════════════════════════════════════════
//  Конвертер «текст → профиль врага», шаг 2: разобранный профиль → данные
//  актёра и его предметов. Без Foundry: компендиумы приходят снаружи
//  объектом lookup (окно строит его по game.packs, тесты — по списку).
//
//  lookup.find(kind, name, { rating }) → копия предмета из компендиума
//    (toObject() без _id) или null; kind — "talent" | "trait" | "weapon".
//  lookup.suggest(kind, name) → похожее имя из компендиума или null.
//
//  Что не нашлось:
//   · Черта — новая Черта с текстом из строки x того же имени (без автоматики);
//   · оружие — создаётся по строке m/g: урон, пробитие, свойства, баланс
//     работают в атаке;
//   · Талант — пустой Талант с этим именем (без автоматики), чтобы ГМ видел.
//  Урон рукопашного оружия в Книге Жертв записан С бонусом Силы (Ноб: S 45,
//  Рубило 1d10+2 → в книге 1d10+6). Лист прибавляет S.b сам, поэтому при
//  создании оружия по строке S.b (с Unnatural S) из урона вычитается.
// ════════════════════════════════════════════════════════════════════════

import { GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { meleeStrengthBonus } from "../../combat/attack-outcome.mjs";
import { esc } from "../../helpers/utils.mjs";
import { INTEGRAL_CHOSEN_FLAG } from "../../rules/integral-rating.mjs";

const NS = "warhammer-dbc";
const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// «Unnatural T (2)» в Книге Жертв ↔ «Unnatural Toughness» в компендиуме.
const UNNATURAL = {
  ws: "weapon skill", bs: "ballistic skill", s: "strength", t: "toughness", a: "agility", ag: "agility",
  i: "intelligence", int: "intelligence", p: "perception", per: "perception", w: "willpower", wp: "willpower",
  f: "fellowship", fel: "fellowship"
};

/** Ключ поиска: «Brutal Charge / Брутальный Натиск (X)» → ["brutal charge", "брутальный натиск"]. */
export function nameKeys(name) {
  // Скобки снимаются до деления по «/»: «Natural Armour (8/10/8/8)» — одно имя.
  return String(name ?? "").replace(/\([^()]*\)/g, " ").split("/").map(norm).filter(Boolean);
}

/** Уточнения в скобках, кроме шаблонного (X): «Болтер (Астартес)» → ["Астартес"]. */
export const qualifiers = name => [...String(name ?? "").matchAll(/\(([^()]*)\)/g)]
  .map(m => m[1].trim()).filter(q => q && !/^[XYХ]([/\\ ]*[XYХ])?$/.test(q));

/** Имя из текста профиля → ключи поиска, с развёрнутым Unnatural X. */
export function searchKeys(kind, name) {
  const keys = nameKeys(name);
  if (kind === "trait") {
    return keys.map(k => {
      const m = k.match(/^unnatural (\w+)$/);
      return m && UNNATURAL[m[1]] ? `unnatural ${UNNATURAL[m[1]]}` : k;
    });
  }
  return keys;
}

/**
 * Индекс компендиума для поиска: entries — [{ kind, id, pack, name, hasRating }].
 * Одно имя может стоять у нескольких записей («Brutal Charge (X)» и
 * «Brutal Charge (WS.b)»): храним список, выбор — в pickEntry.
 */
export function makeIndex(entries) {
  const index = { talent: new Map(), trait: new Map(), weapon: new Map() };
  for (const e of entries) {
    const map = index[e.kind];
    if (!map) continue;
    for (const k of nameKeys(e.name)) {
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(e);
    }
  }
  return index;
}

/**
 * Запись индекса под имя из профиля; при рейтинге предпочитаем «(X)»-шаблон.
 * raw — имя со скобками, если name уже без них: «Болтер» и «Болтер (Астартес)»,
 * «Daemonic Dread (−10 W)» и «(−20 W)» — разные записи.
 */
export function pickEntry(index, kind, name, { rating = null, raw = name } = {}) {
  const map = index[kind];
  const wanted = qualifiers(raw).map(norm);
  const plain = e => !qualifiers(e.name).length;
  const fits = e => { const own = qualifiers(e.name).map(norm); return wanted.length > 0 && wanted.every(q => own.includes(q)); };
  const keys = searchKeys(kind, name);
  for (const k of keys) {
    const all = map?.get(k);
    if (!all?.length) continue;
    // «Stinger / Жало» и «Stinger / Жалострел» — разное оружие: полное совпадение важнее.
    const exact = all.filter(e => { const own = nameKeys(e.name); return keys.every(x => own.includes(x)); });
    const list = exact.length ? exact : all;
    // Сначала то же уточнение в скобках, потом запись без уточнений, потом любая.
    const ranked = [list.filter(fits), list.filter(plain), list];
    if (rating != null) return ranked.flat().find(e => e.hasRating) ?? ranked.flat()[0];
    const pool = ranked.find(g => g.length);
    return pool.find(e => !e.hasRating) ?? pool[0];
  }
  return null;
}

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** «Iron Jaws» → «Iron Jaw / Стальная Челюсть»: ближайшее имя не дальше ~четверти длины. */
export function suggestEntry(index, kind, name) {
  const key = searchKeys(kind, name)[0];
  if (!key) return null;
  let best = null, bestD = Infinity;
  for (const [k, list] of index[kind] ?? []) {
    const d = distance(key, k);
    if (d < bestD) { bestD = d; best = list[0]; }
  }
  return best && bestD > 0 && bestD <= Math.max(2, Math.floor(key.length / 4)) ? best.name : null;
}

// ── Данные актёра ─────────────────────────────────────────────────────────

const bonus = v => Math.floor((Number(v) || 0) / 10);

/** Unnatural X (N) из Черт профиля → { s: 2, t: 4 } по ключам характеристик. */
export function unnaturalRatings(traits) {
  const out = {};
  const key = { strength: "s", toughness: "t", agility: "ag", intelligence: "int", perception: "per",
    willpower: "wp", fellowship: "fel", "weapon skill": "ws", "ballistic skill": "bs" };
  for (const t of traits) {
    const m = searchKeys("trait", t.name)[0]?.match(/^unnatural (.+)$/);
    if (m && key[m[1]] && t.rating != null) out[key[m[1]]] = t.rating;
  }
  return out;
}

/** «1d10+6» минус 4 → «1d10+2»; без плоской части — «1d10-4». */
export function subtractFlat(formula, n) {
  if (!n) return formula;
  const m = String(formula).match(/^(\d*d\d+)\s*([+-]\s*\d+)?$/i);
  if (!m) return formula;
  const flat = (m[2] ? Number(m[2].replace(/\s/g, "")) : 0) - n;
  return flat ? `${m[1]}${flat > 0 ? "+" : ""}${flat}` : m[1];
}

/**
 * AP, которое лист прибавит сам от Черт Natural Armour (X) и Machine (X); между собой они не складываются.
 * Строка ap в Книге Жертв — броня ИТОГОМ, вместе с ними (совпадает у 404 профилей из 470).
 */
export const traitArmour = items => Math.max(0, ...items
  .filter(i => i.type === "trait" && ["natural armour", "machine"].includes(nameKeys(i.name)[0]))
  .map(i => Number(i.system?.rating) || 0));

/** Сколько S.b в уроне строки m: Сдержанное — нисколько, Могучее — дважды (как считает атака). */
export const rowStrength = (props, sb) => meleeStrengthBonus({ sb, wp: {
  mightySB: (props ?? []).some(p => WEAPON_PROPERTIES[p.key]?.auto?.mightySB),
  containedSB: (props ?? []).some(p => WEAPON_PROPERTIES[p.key]?.auto?.containedSB)
} });

const WEAPON_TYPE_BY_PROP = { powerField: "power", flame: "flame", melta: "melta", shocking: "shock", graviton: "grav" };

/** Предмет-оружие по строке m/g (не нашёлся в компендиуме). */
export function weaponFromRow(w, { sb = 0 } = {}) {
  const melee = w.kind === "melee";
  const typeByProp = w.props.map(p => WEAPON_TYPE_BY_PROP[p.key]).find(Boolean);
  const special = [w.unknownProps.length ? `Свойства: ${w.unknownProps.join(", ")}` : "",
    w.hands ? `Хват: ${w.hands}` : "", w.typeText ? `Тип: ${w.typeText}` : "",
    w.rangeText && /sb/i.test(w.rangeText) ? `Дальность: ${w.rangeText}` : ""].filter(Boolean).join(". ");
  const system = {
    weaponClass: melee ? "melee" : w.cls,
    weaponType: typeByProp || (melee ? "lowtech" : w.cls === "thrown" ? "grenade" : "solid"),
    range: w.range,
    damage: melee ? subtractFlat(w.damage, rowStrength(w.props, sb)) : w.damage,
    damageType: w.damageType,
    penetration: w.pen,
    weaponProps: w.props,
    special,
    equipped: true
  };
  if (melee) system.balance = w.balance;
  else Object.assign(system, {
    rof_single: w.rof.single, rof_semi: w.rof.semi, rof_full: w.rof.full,
    magazineMax: w.clip, magazineCur: w.clip, reload: w.reload, weight: w.weight
  });
  return { name: w.name, type: "weapon", system };
}

/** Сколько Ран предмет сам прибавит актёру при получении (Механика kind:"wounds"): в профиле они уже в итоге. */
function grantedWounds(item) {
  const sum = entries => (entries ?? []).reduce((n, e) => n +
    (e.kind === "wounds" && (e.op ?? "add") === "add" ? Number(e.woundsValue) || 0 : 0), 0);
  return (item.flags?.["warhammer-dbc"]?.mechanics ?? []).reduce((n, g) => n + (g.operator === "OR" ? 0 : sum(g.entries)), 0);
}

function notesHtml(p, extra) {
  const para = (title, text) => text ? `<p>${title ? `<b>${esc(title)}:</b> ` : ""}${esc(text)}</p>` : "";
  return [
    ...p.notes.lore.map(t => para("", t)),
    ...p.rules.map(r => para(r.name, r.text)),
    p.variants.length ? "<p><b>Вариации:</b></p>" + p.variants.map(v => para(v.name, v.text)).join("") : "",
    para("Снаряжение", p.notes.e.join("; ")),
    para("Поведение", p.notes.b.join(" ")),
    ...p.notes.k.map(t => para("", t)),
    ...extra.map(t => para("", t))
  ].join("");
}

/** Демон, если среди Черт есть «Daemonic (X)» (не «Daemonic Armament» и пр.). */
export const isDaemonProfile = p => p.traits.some(t => searchKeys("trait", t.name)[0] === "daemonic");

/**
 * Атаки существа уже названы строками m/g: Черта («Укус (X)») не выдаёт то же оружие
 * второй раз, а Черта с атаками «по выбору» не открывает окно с галочками.
 */
function waiveListedAttacks(items, weapons) {
  if (!weapons.length) return;
  const listed = new Set(weapons.flatMap(w => [...nameKeys(w.name), ...nameKeys(w.nameRu)]));
  for (const item of items) {
    const entries = (item.flags?.[NS]?.mechanics ?? []).flatMap(g => g.entries ?? []).filter(e => e.kind === "integralAttack");
    if (!entries.length) continue;
    const flags = { ...item.flags[NS] };
    if (entries.some(e => e.equipOptional)) flags[INTEGRAL_CHOSEN_FLAG] = [];
    const twice = entries.filter(e => nameKeys(e.equipSourceName).some(k => listed.has(k))).map(e => e.id);
    if (twice.length) flags.equipWaived = twice;
    item.flags = { ...item.flags, [NS]: flags };
  }
}

/**
 * «Локус Кхорна» и его грани («Локус Гнева»…): включается не больше одной за раз
 * (rules/toggle-abilities.mjs). Без этой связки копия держала бы включёнными все шесть.
 * Связь идёт по id предмета, поэтому окно создаёт предметы с keepId.
 */
const LOCUS_ID = "locusGroup000001";
function linkLocus(items) {
  const parent = items.find(i => i.type === "talent" && /^Локус /.test(i.name));
  const facets = items.filter(i => i.type === "trait" && /(^|\/ )Локус /.test(i.name));
  if (!parent || !facets.length) return;
  const flag = (item, extra) => { item.flags = { ...item.flags, [NS]: { ...item.flags?.[NS], ...extra } }; };
  parent._id = LOCUS_ID;
  flag(parent, { toggleGroup: { label: "Локус", mode: "one" } });
  for (const f of facets) flag(f, { toggleOf: LOCUS_ID, toggleOn: false });
}

/**
 * Профиль → { actor, items, report }.
 *   actor  — { name, type, system } для Actor.create (без предметов);
 *   items  — данные предметов для createEmbeddedDocuments;
 *   report — { found: [{kind,name}], created: [{kind,name,why}], info: [текст] }.
 * type: "auto" | "character" | "daemon".
 */
export async function buildActorPlan(p, lookup, { type = "auto" } = {}) {
  const report = { found: [], created: [], info: [] };
  const items = [];
  const actorType = type === "auto" ? (isDaemonProfile(p) ? "daemon" : "character") : type;

  const system = { characteristics: {}, skills: {}, groupSkills: {} };
  for (const [k, v] of Object.entries(p.chars || {})) if (v != null) system.characteristics[k] = { base: v };
  if (p.wounds != null) system.wounds = { value: p.wounds, max: p.wounds };
  for (const sk of p.skills) {
    if (!sk.group) { system.skills[sk.key] = { rank: sk.rank }; continue; }
    const char = GROUP_SKILLS_DEF[sk.key]?.char || "int";
    const list = (system.groupSkills[sk.key] ??= []);
    for (const specialty of sk.specialties.length ? sk.specialties : ["любое"])
      list.push({ specialty, rank: sk.rank, char, cost: 0 });
  }

  // Таланты
  for (const t of p.talents) {
    const data = await lookup.find("talent", t.name, { raw: t.raw });
    if (data) {
      data.system = { ...(data.system || {}), granted: true, purchased: false, cost: 0 };
      // «Psy Rating (6)» — уровень Таланта, а не специализация.
      if (data.system.hasRating && /^\d+$/.test(t.specialization)) data.system.rating = Number(t.specialization);
      else if (t.specialization) data.system.specialization = t.specialization;
      items.push(data);
      report.found.push({ kind: "talent", name: t.raw });
    } else {
      items.push({ name: t.raw, type: "talent", system: { benefit: t.desc, specialization: t.specialization, granted: true, purchased: false, cost: 0 } });
      report.created.push({ kind: "talent", name: t.raw, why: "нет среди Талантов — пустой, без автоматики", suggest: lookup.suggest("talent", t.name) });
    }
  }

  // Черты и особые правила
  const ruleByKey = new Map(p.rules.map(r => [nameKeys(r.name)[0], r]));
  const usedRules = new Set();
  for (const t of p.traits) {
    const data = await lookup.find("trait", t.name, { rating: t.rating, raw: t.raw });
    const rule = nameKeys(t.name).map(k => ruleByKey.get(k)).find(Boolean);
    if (data) {
      // «Deadly Natural Weapons (когти)» — уточнение остаётся в имени.
      if (t.spec && !data.name.includes(`(${t.spec})`)) data.name = `${data.name} (${t.spec})`;
      if (t.rating != null && "rating" in (data.system || {})) {
        lookup.rescale?.(data, t.rating);
        data.system.rating = t.rating;
        // «Псайкер» в компендиуме без рейтинга: число из текста иначе не видно на листе.
        if (!qualifiers(data.name).length) data.system.hasRating = true;
        if (t.rating2 != null && "rating2" in data.system) data.system.rating2 = t.rating2;
      }
      items.push(data);
      report.found.push({ kind: "trait", name: t.raw });
      const fixed = qualifiers(data.name).find(q => /^[+-]?\d+$/.test(q));
      if (t.rating != null && fixed && Number(fixed) !== t.rating)
        report.info.push(`«${t.raw}»: в компендиуме есть только «${data.name}» — поправьте число на листе.`);
      if (rule) usedRules.add(rule);
      continue;
    }
    if (rule) usedRules.add(rule);
    items.push({ name: rule ? rule.name : t.raw, type: "trait",
      system: { benefit: rule?.text || "", hasRating: t.rating != null, rating: t.rating ?? 0 } });
    report.created.push({ kind: "trait", name: t.raw,
      why: rule ? "нет среди Черт — создана с текстом из строки x (без автоматики)" : "нет среди Черт и нет строки x — создана только с именем",
      suggest: lookup.suggest("trait", t.name) });
  }
  for (const r of p.rules) {
    if (usedRules.has(r)) continue;
    const data = await lookup.find("trait", r.name);
    if (data) { items.push(data); report.found.push({ kind: "trait", name: r.name }); continue; }
    items.push({ name: r.name, type: "trait", system: { benefit: r.text } });
    report.created.push({ kind: "trait", name: r.name, why: "особое правило — Черта с текстом (без автоматики)" });
  }

  // Оружие
  const sb = bonus(p.chars?.s) + (unnaturalRatings(p.traits).s || 0);
  let sbNoted = false;
  for (const w of p.weapons) {
    const data = w.mode ? null : await lookup.find("weapon", w.name);
    if (data) {
      data.system = { ...(data.system || {}), equipped: true };
      items.push(data);
      report.found.push({ kind: "weapon", name: w.name });
      const row = { damage: w.kind === "melee" ? subtractFlat(w.damage, rowStrength(w.props, sb)) : w.damage, pen: w.pen };
      const own = { damage: String(data.system.damage ?? "").replace(/\s/g, ""), pen: Number(data.system.penetration) || 0 };
      // «Когти 1d10+X» — заготовка без числа (атака считает её как 1d10): число есть только в строке.
      if (/\+X$/i.test(own.damage)) Object.assign(data.system, { damage: row.damage, penetration: row.pen, damageType: w.damageType });
      // Ответ Сергея 26.12 (1А): урон и пробитие — из текста врага, свойства и описание — из компендиума.
      else if (own.damage && (own.damage !== row.damage || own.pen !== row.pen)) {
        Object.assign(data.system, { damage: row.damage, penetration: row.pen });
        report.info.push(`«${w.name}»: урон ${row.damage} и пробитие ${row.pen} взяты из текста врага, в компендиуме ${own.damage} и ${own.pen}` +
          (w.kind === "melee" ? " (без бонуса Силы)." : "."));
      }
      continue;
    }
    items.push(weaponFromRow(w, { sb }));
    report.created.push({ kind: "weapon", name: w.name, why: "нет среди Оружия — создано по строке (урон, пробитие, свойства работают в атаке)" });
    if (w.unknownProps.length) report.info.push(`«${w.name}»: свойства ${w.unknownProps.join(", ")} не узнаны — записаны текстом`);
    if (w.kind === "melee" && sb && !sbNoted) {
      sbNoted = true;
      report.info.push(`Урон рукопашного оружия в строке m указан с бонусом Силы (${sb}) — в оружие записан без него, лист прибавит S.b сам.`);
    }
  }

  waiveListedAttacks(items, p.weapons);
  linkLocus(items);

  // Броня
  if (p.armour?.zones) {
    const own = traitArmour(items);
    const zones = Object.fromEntries(Object.entries(p.armour.zones).map(([z, ap]) => [z, Math.max(0, ap - own)]));
    const worn = Object.values(zones).some(ap => ap > 0);
    if (own) report.info.push(`Броня: ${own} AP в строке ap даёт Черта (Natural Armour или Machine), ` +
      (worn ? "в предмет записан остаток." : "отдельный предмет не нужен."));
    if (worn || !own) {
      items.push({ name: p.armour.name, type: "armor", system: { ...zones, equipped: true } });
      report.created.push({ kind: "armor", name: p.armour.name, why: "броня по строке ap" });
    }
  }

  // value остаётся итогом: Механика поднимает только максимум.
  if (system.wounds) system.wounds.max = Math.max(0, p.wounds - items.reduce((n, i) => n + grantedWounds(i), 0));

  system.notes = notesHtml(p, []);
  return { actor: { name: p.name, type: actorType, system }, items, report };
}
