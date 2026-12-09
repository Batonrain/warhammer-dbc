// module/rules/psy-variant-specs.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОКНА ВЫБОРА ВАРИАНТА ПСИХОСИЛЫ — пять сил с вариантами при касте (6-core,
//  решение Сергея 29.11, макет UI 04.12 одобрен 04.12). Чистая часть: какие
//  разделы в окне, какие пункты, лимиты, проверка выбора и короткая подпись
//  для листа. Окно — apps/psy-variant-choice.mjs::openPsyVariantSpec; что
//  выбранное делает с листом (Трейты, AP, оружие, Характеристика) — Код,
//  по событию wdbcPsyVariantChosen и флагу PSY_VARIANT_FLAG на силе.
//
//  Книга (core): Био-Пушка, Лепка Плоти, Живой Панцирь — стр. 332;
//  Мантия Демон-Принца — стр. 308; Веретено Судьбы — стр. 348.
//
//  Формат выбора (picks): { <id раздела>: "ключ" | ["ключ", …] | {ряд: число} }.
// ════════════════════════════════════════════════════════════════════════════

export const PSY_VARIANT_FLAG = "psyVariantChoice";

const NAME_RE = {
  bioCannon:      /bio-?cannon|био-?пушка/i,
  fleshMould:     /flesh mou?ld|лепка плоти/i,
  livingCarapace: /living carapace|живой панцирь/i,
  daemonMantle:   /mantle of the daemon prince|мантия демон-принца/i,
  fateLoom:       /fate loom|веретено судьбы/i
};

/** Ключ спецификации окна по имени психосилы; "" — у силы окна нет. */
export function psyVariantKind(item) {
  if (item?.type && item.type !== "psychicPower") return "";
  const name = String(item?.name ?? "");
  for (const [k, re] of Object.entries(NAME_RE)) if (re.test(name)) return k;
  return "";
}

const half = pr => Math.ceil((Number(pr) || 0) / 2);
const fmt = n => String(n).replace(".", ",");

/** Профили Био-Пушки при данном PR (стр. 332). */
export function bioCannonProfiles(pr) {
  const p = Math.max(0, Number(pr) || 0);
  return [
    { key: "needle", label: "Иглострел", hint: `${fmt(p * 5)}м · S/3/6 · 1d10+${p} R · Pen ${p} · Crippling (2), Scatter` },
    { key: "acid",   label: "Кислота",   hint: `${fmt(p * 2.5)}м · S/–/– · 1d10+${2 * p} C · Pen ${p} · Corrosive (2), Spray` },
    { key: "lance",  label: "Копьемёт",  hint: `${fmt(p * 10)}м · S/–/– · 1d10+${2 * p} R · Pen ${2 * p} · Accurate, Piercing · только рука`, armOnly: true },
    { key: "whip",   label: "Хлыст",     hint: `${fmt(p * 5)}м · S/–/– · 1d10+${2 * p} R · Pen ${p} · Precise, Tearing · WS вместо BS, Контакт Плоти · только рука`, armOnly: true }
  ];
}

const FLESH_TRAITS = [
  ["amphibious", "Amphibious"], ["amorphous", "Amorphous"], ["burrower", "Burrower (3)"], ["crawler", "Crawler"],
  ["digitigrade", "Digitigrade (3)"], ["flyer", "Flyer (A.b)"], ["multipleArms", "Multiple Arms"],
  ["naturalArmour", "Natural Armour (2)"], ["deadlyNaturalWeapons", "Deadly Natural Weapons (2)"], ["quadruped", "Quadruped (1)"]
];
const MANTLE_FORTITUDE = [
  ["naturalArmour", "Natural Armour (+3)"], ["regeneration", "Regeneration (+4)"], ["sturdy", "Sturdy"],
  ["stuffOfNightmares", "Stuff of Nightmares"], ["unnaturalT", "Unnatural T (+2)"]
];
const MANTLE_BEAST = [
  ["amphibious", "Amphibious"], ["amorphous", "Amorphous"], ["darkSight", "Dark-Sight"], ["digitigrade", "Digitigrade (3)"],
  ["flyer", "Flyer (A.b)"], ["multipleArms", "Multiple Arms (+2)"], ["quadruped", "Quadruped (2)"], ["toxic", "Toxic (2)"],
  ["unnaturalSenses", "Unnatural Senses (5)"]
];
const MANTLE_CLAWS = [
  ["", "— без свойства —"], ["crippling", "Crippling (3)"], ["felling", "Felling (3)"], ["flame", "Flame"],
  ["flexible", "Flexible"], ["tearing", "Tearing"], ["toxic", "Toxic (2)"], ["tainted", "Tainted"]
];
const FATE_CHARS = [["ws", "WS"], ["bs", "BS"], ["s", "S"], ["a", "A"], ["p", "P"], ["int", "Int"], ["fel", "Fel"]];
const CARAPACE_ROWS = [["head", "Голова (2 AP)"], ["body", "Торс (2 AP)"], ["arms", "Обе руки (2 AP)"], ["legs", "Обе ноги (2 AP)"], ["plus", "+1 AP всем выращенным"]];

const opts = list => list.map(([key, label]) => ({ key, label }));
const sel = (picks, id) => picks?.[id];
const arr = v => (Array.isArray(v) ? v : (v ? [v] : []));

/**
 * Разделы окна. section: {id, label, kind: "radio"|"check"|"points"|"select",
 * options, limit?, budget?, showIf?(picks), note?}.
 * @param {string} kind
 * @param {{pr?:number, deg?:number}} ctx
 */
export function psyVariantSpec(kind, { pr = 0, deg = 1 } = {}) {
  const d = Math.max(0, Number(deg) || 0);
  switch (kind) {
    case "bioCannon": return {
      title: "Био-Пушка — выбор оружия",
      plate: `Манифестация успешна → один профиль (PR ${pr})`,
      sections: [
        { id: "profile", label: `Профиль (PR ${pr})`, kind: "radio", options: bioCannonProfiles(pr) },
        { id: "part", label: "Откуда растёт", kind: "radio", options: [
          { key: "arm", label: "Рука", hint: "ладонь и предплечье непригодны для другого" },
          { key: "torso", label: "Торс", hint: "Independent, +1d10 Dmg, Recharge" },
          { key: "head", label: "Голова", hint: "Independent, говорить нельзя; открытый шлем не мешает" }
        ] }
      ],
      note: "Часть тела не должна быть под бронёй (кроме «Второй Кожи»)."
    };
    case "fleshMould": return {
      title: "Лепка Плоти — режим",
      plate: "Манифестация успешна",
      sections: [
        { id: "mode", label: "Режим", kind: "radio", options: [
          { key: "trait", label: "1) Новый Трейт" }, { key: "guise", label: "2) Чужая внешность" }] },
        { id: "trait", label: "Трейт", kind: "radio", options: opts(FLESH_TRAITS), showIf: p => sel(p, "mode") === "trait" },
        { id: "sample", label: "Внешность", kind: "check", limit: 1, optional: true, showIf: p => sel(p, "mode") === "guise",
          options: [{ key: "sample", label: "Держу образец плоти/крови цели", hint: `иначе тест Deceive +${5 * d}` }] }
      ],
      note: "Броня без «Второй Кожи» может мешать — решает ГМ. Ещё одна копия силы — ещё один Трейт."
    };
    case "livingCarapace": return {
      title: "Живой Панцирь — куда нарастить",
      plate: `Манифестация успешна: ${d} → ${d} очк.`,
      sections: [{ id: "points", label: "Очки", kind: "points", budget: d, options: opts(CARAPACE_ROWS) }],
      note: "Conductive. С носимой бронёй не складывается (кроме «Второй Кожи»)."
    };
    case "daemonMantle": return {
      title: "Мантия Демон-Принца — наборы",
      plate: `Всегда: Daemonic (${half(pr)}), Fear (3), Warp Instability. Выберите 2 набора из 3`,
      sections: [
        { id: "sets", label: "Наборы", kind: "check", limit: 2, exact: true, options: [
          { key: "fortitude", label: "Демоническая Стойкость", hint: "3 Трейта из 5" },
          { key: "beast", label: "Звериная Форма", hint: "3 Трейта из 9" },
          { key: "predator", label: "Хищнические Дары", hint: "Deadly Natural Weapons (2), Unnatural S (+3), Warp Weapon" }] },
        { id: "fortitude", label: "Демоническая Стойкость — 3 из 5", kind: "check", limit: 3, exact: true, options: opts(MANTLE_FORTITUDE), showIf: p => arr(sel(p, "sets")).includes("fortitude") },
        { id: "beast", label: "Звериная Форма — 3 из 9", kind: "check", limit: 3, exact: true, options: opts(MANTLE_BEAST), showIf: p => arr(sel(p, "sets")).includes("beast") },
        { id: "claws", label: "Свойство когтей", kind: "select", optional: true, options: opts(MANTLE_CLAWS), showIf: p => arr(sel(p, "sets")).includes("predator") }
      ],
      note: `Длится ${(Number(pr) || 0) + 1} Раундов (PR+1). Раны 0 — Мантия спадает, Оглушение на 1 Раунд.`
    };
    case "fateLoom": return {
      title: "Веретено Судьбы — третья Характеристика",
      plate: "Всегда +20 к W и T. Ещё +20 к одной на выбор",
      sections: [{ id: "char", label: "Характеристика", kind: "radio", options: opts(FATE_CHARS) }],
      note: "Сразу: Раны до 1d5 (если ниже), все Очки Бесчестия назад. Каждый Ход +1 Очко. По окончании — Очки сгорают, Раны до 0."
    };
    default: return null;
  }
}

/** Видимые разделы при данном выборе. */
export const visibleSections = (spec, picks) => (spec?.sections ?? []).filter(s => !s.showIf || s.showIf(picks ?? {}));

/** Пункты, которые сейчас нельзя выбрать: {sectionId: Set(ключей)}. */
export function disabledOptions(kind, spec, picks) {
  const out = {};
  for (const s of visibleSections(spec, picks)) {
    const off = new Set();
    if (s.kind === "check" && s.limit) {
      const chosen = arr(sel(picks, s.id));
      if (chosen.length >= s.limit) s.options.forEach(o => { if (!chosen.includes(o.key)) off.add(o.key); });
    }
    if (kind === "bioCannon" && s.id === "part") {
      const prof = bioCannonProfiles(0).find(o => o.key === sel(picks, "profile"));
      if (prof?.armOnly) { off.add("torso"); off.add("head"); }
    }
    out[s.id] = off;
  }
  return out;
}

/** Сумма очков раздела points. */
export const pointsSpent = v => Object.values(v ?? {}).reduce((a, n) => a + Math.max(0, Number(n) || 0), 0);

/** Итог Живого Панциря: AP по группам (2 за очко + plus к каждой выращенной). */
export function carapaceAp(points) {
  const p = points ?? {};
  const plus = Math.max(0, Number(p.plus) || 0);
  const out = {};
  for (const k of ["head", "body", "arms", "legs"]) {
    const n = Math.max(0, Number(p[k]) || 0);
    out[k] = n > 0 ? 2 * n + plus : 0;
  }
  return out;
}

/**
 * Можно ли принять выбор.
 * @returns {{ok:boolean, reason:string}}
 */
export function validatePsyVariant(kind, spec, picks) {
  const off = disabledOptions(kind, spec, picks);
  for (const s of visibleSections(spec, picks)) {
    const v = sel(picks, s.id);
    if (s.kind === "radio" && !v) return { ok: false, reason: `Выберите: ${s.label}` };
    if (s.kind === "radio" && off[s.id]?.has(v)) return { ok: false, reason: `${s.label}: этот вариант недоступен` };
    if (s.kind === "check") {
      const n = arr(v).length;
      if (!s.optional && n === 0) return { ok: false, reason: `Выберите: ${s.label}` };
      if (s.exact && n !== s.limit) return { ok: false, reason: `${s.label}: нужно ровно ${s.limit}` };
      if (s.limit && n > s.limit) return { ok: false, reason: `${s.label}: не больше ${s.limit}` };
    }
    if (s.kind === "points") {
      const spent = pointsSpent(v);
      if (spent !== s.budget) return { ok: false, reason: `Потратьте все очки: ${spent} / ${s.budget}` };
      if (kind === "livingCarapace" && (Number(v?.plus) || 0) > 0 && pointsSpent({ ...v, plus: 0 }) === 0)
        return { ok: false, reason: "«+1 AP» — только к уже выращенным частям" };
    }
  }
  return { ok: true, reason: "" };
}

const labelOf = (list, key) => (list.find(([k]) => k === key)?.[1] ?? key);

/** Короткая подпись выбранного для строки на листе. */
export function psyVariantSummary(kind, picks, { pr = 0 } = {}) {
  const p = picks ?? {};
  switch (kind) {
    case "bioCannon": {
      const prof = bioCannonProfiles(pr).find(o => o.key === p.profile);
      const part = { arm: "рука", torso: "торс", head: "голова" }[p.part] ?? "";
      return prof ? `${prof.label}${part ? ` (${part})` : ""}` : "";
    }
    case "fleshMould":
      if (p.mode === "trait") return p.trait ? labelOf(FLESH_TRAITS, p.trait) : "";
      if (p.mode === "guise") return arr(p.sample).length ? "чужая внешность (по образцу)" : "чужая внешность";
      return "";
    case "livingCarapace": {
      const ap = carapaceAp(p.points);
      const names = { head: "Голова", body: "Торс", arms: "Руки", legs: "Ноги" };
      return Object.entries(ap).filter(([, v]) => v > 0).map(([k, v]) => `${names[k]} ${v}`).join(", ");
    }
    case "daemonMantle": {
      const parts = [];
      const sets = arr(p.sets);
      if (sets.includes("fortitude")) parts.push(`Стойкость (${arr(p.fortitude).map(k => labelOf(MANTLE_FORTITUDE, k)).join(", ")})`);
      if (sets.includes("beast")) parts.push(`Звериная Форма (${arr(p.beast).map(k => labelOf(MANTLE_BEAST, k)).join(", ")})`);
      if (sets.includes("predator")) parts.push(`Дары${p.claws ? ` (${labelOf(MANTLE_CLAWS, p.claws)})` : ""}`);
      return parts.join(" + ");
    }
    case "fateLoom": return p.char ? `+20 к ${labelOf(FATE_CHARS, p.char)}` : "";
    default: return "";
  }
}

/** Строка на листе: что выбрано у силы с окном варианта. */
export function psyVariantRow(item, { pr = 0 } = {}) {
  const kind = psyVariantKind(item);
  if (!kind) return null;
  const saved = item.flags?.["warhammer-dbc"]?.[PSY_VARIANT_FLAG];
  const text = saved?.kind === kind ? psyVariantSummary(kind, saved.picks, { pr: saved.pr ?? pr }) : "";
  return { uuid: item.uuid ?? "", kind, picked: !!text, text: text || "вариант не выбран" };
}
