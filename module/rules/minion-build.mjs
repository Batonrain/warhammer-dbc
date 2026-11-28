// module/rules/minion-build.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Счёт при создании Миньона (корбук стр. 111-113): бюджеты, потолки, слоты и
//  производные величины.
//
//  Здесь нет ни Foundry, ни листа — только числа. Генератор (apps/minion-
//  creator.mjs) показывает то, что насчитано тут, а панель СОЦИУМа берёт
//  отсюда же счётчик слотов: два места считают одно и то же, и разъехаться им
//  негде.
//
//  Правило книги о перерасходе мягкое: «Готово» не запирается, перерасход
//  только виден. Поэтому функции возвращают остаток со знаком, а не «можно
//  или нельзя»: решение принимает окно, а не расчёт.
// ════════════════════════════════════════════════════════════════════════════

import { MINION_GROUPS, MINION_TIERS, GROUP_CHAR_LIMITS, MINION_INFAMY_CAP,
         MINION_WOUNDS, FRAGILE_TRAITS, DAEMON_CORRUPTION, MINION_TALENT_FLAG,
         MINION_TALENT_NAMES, tierBudget } from "../constants/minions.mjs";
import { MINION_TRAITS, MANDATORY_BY_GROUP } from "../constants/minion-traits.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { hasRuleFlag } from "./flags.mjs";
import { hasTalentCapability, hasAbility } from "./ability-by-key.mjs";
import { hasInfernalMaster } from "./occultist-talents.mjs";
import { hasAirOfAuthority } from "./leadership-talents.mjs";
import { itemHasName } from "./predicates.mjs";
import { effectiveMinionGroup } from "./binary-dominion.mjs";
import { GOLEM_LOYALTY } from "./rubric-sorcerer.mjs";

const num = v => Number(v) || 0;

/** Бонус характеристики — её десятки, как везде в системе. */
const bonusOf = total => Math.floor(num(total) / 10);

/**
 * Adoring Crowds / Обожание Толпы (Черта Воина Ноты): «Может использовать A
 * вместо F и Trade(Dancer) вместо Command для своих Миньонов-Людей». Выбор
 * игрока — берётся лучшее из двух (как «Inf вместо F» у Тирана).
 */
export function hasAdoringCrowds(master) {
  return hasAbility(master, "", "Adoring Crowds", "trait");
}

/**
 * Характеристика Хозяина, от которой считаются Миньоны группы (стр. 111–113):
 * { key, total }. Обожание Толпы у людей — A, если она выше F.
 */
export function masterGroupChar(master, group) {
  const key = MINION_GROUPS[group]?.masterChar;
  if (!key) return { key: "", total: 0 };
  const chars = master?.system?.characteristics ?? {};
  const base = { key, total: num(chars[key]?.total) };
  if (group === "human" && hasAdoringCrowds(master)) {
    const ag = num(chars.ag?.total);
    if (ag > base.total) return { key: "ag", total: ag };
  }
  return base;
}

/** Подхалим (Sycophant) в компендиуме Черт — бесплатный Трейт слуг Обожания Толпы. */
export const SYCOPHANT_TRAIT_UUID = "Compendium.warhammer-dbc.traits.Item.z0ktCYeNDSOBiyeL";

/**
 * Обожание Толпы: «все они [Миньоны-Люди] получают Трейт Sycophant и Навык
 * Trade (Musician) бесплатно» (wdbc-ra2oc). Генератор Миньона кладёт их сам,
 * вне очков; уже выбранное игроком не задваивается.
 * @returns {{traitUuid:string, skill:{scope:"group", key:"trade", spec:string}}|null}
 */
export function adoringCrowdsFreebies(master, group) {
  if (group !== "human" || !hasAdoringCrowds(master)) return null;
  return { traitUuid: SYCOPHANT_TRAIT_UUID, skill: { scope: "group", key: "trade", spec: "Музыкант" } };
}

/** Навык в требовании Таланта группы: у Обожания Толпы для людей — Trade(Dancer) или Command. */
export function groupReqSkill(master, group) {
  const skill = MINION_GROUPS[group]?.reqSkill ?? "";
  return group === "human" && hasAdoringCrowds(master) ? `${skill} или Trade (Dancer)` : skill;
}

/**
 * Бесчестие. В системе это Характеристика `inf`, а не отдельное поле: и
 * требования Таланта, и доля Миньона, и Магнитуда Орды считаются от неё.
 */
const infamyOf = actor => num(actor?.system?.characteristics?.inf?.total);

// ── Слоты: сколько Миньонов куплено и сколько из них уже заведено ──────────

/** Талант ли это «Миньон Хаоса» — по машинному флагу, иначе по имени. */
export function isMinionTalent(item) {
  if (item?.type !== "talent") return false;
  const slot = item?.flags?.["warhammer-dbc"]?.[MINION_TALENT_FLAG];
  if (slot?.group || slot?.tier) return true;
  return MINION_TALENT_NAMES.some(n => String(item?.name || "").includes(n));
}

/** Пара «группа + сила» из Таланта. Невыбранное остаётся пустым. */
export function minionSlotOf(item) {
  const slot = item?.flags?.["warhammer-dbc"]?.[MINION_TALENT_FLAG] || {};
  return { group: slot.group || "", tier: slot.tier || "" };
}

/**
 * Купленные слоты Хозяина: по одному на каждый экземпляр Таланта. Талант
 * берётся несколько раз, и каждый раз — свой Миньон (стр. 111).
 */
export function minionSlots(items = []) {
  return [...items].filter(isMinionTalent).map((item, index) => ({
    id: item.id ?? `slot-${index}`,
    talentId: item.id ?? "",
    talentName: item.name || "",
    ...minionSlotOf(item)
  }));
}

/**
 * Раскладка слотов по занятости. Миньон занимает слот своей пары «группа +
 * сила»; если пары не совпали ни с одним слотом, он считается сверх плана —
 * такое бывает у миньонов, заведённых руками до покупки Таланта.
 */
export function slotUsage(items = [], minions = [], master = null) {
  const slots = minionSlots(items).map(slot => ({ ...slot, minion: null }));
  const extra = [];

  for (const minion of minions) {
    // Бинарная Паства: человек в латах Скитария занимает слот «Машина»
    // (rules/binary-dominion.mjs); master не передан — группа как записана.
    const group = master ? effectiveMinionGroup(master, minion) : (minion?.system?.minionGroup || minion?.system?.minionType || "");
    const tier  = minion?.system?.minionTier  || "";
    // Слуга, созданный из конкретного слота (system.slotTalentId), занимает его
    // независимо от группы счёта: человек, отмеченный Бинарной Паствой как
    // «машина» (isFlockMachineChoice), иначе не нашёл бы свой человеческий слот.
    const byId  = minion?.system?.slotTalentId
      && slots.find(s => !s.minion && s.talentId && s.talentId === minion.system.slotTalentId);
    const exact = byId || slots.find(s => !s.minion && s.group === group && s.tier === tier);
    // Слот без выбранной пары подходит любому: Талант куплен, но чей он —
    // хозяин ещё не решил.
    const any   = exact || slots.find(s => !s.minion && !s.group && !s.tier);
    if (any) any.minion = minion;
    else extra.push(minion);
  }

  return { slots, free: slots.filter(s => !s.minion), extra };
}

// ── Максимум Миньонов (стр. 111) ──────────────────────────────────────────

/**
 * Сколько Миньонов Хозяин может держать одновременно: бонус характеристики
 * своей группы, а при нескольких группах — наименьший из бонусов. Считаем по
 * группам, которые у него есть на руках: уйдёт человек — потолок поднимется.
 *
 * Lord of Chaos / Лорд Хаоса (minion.core.lordOfChaos, стр. 112): «увеличивает
 * максимум своих Миньонов на 50% (окр.▼)» — к ИТОГОВОМУ максимуму (наименьшему
 * из бонусов), округление вниз: 5 → 7, 3 → 4, 1 → 1. Копии Таланта не
 * накапливаются: книга даёт возможность, а не рейтинг.
 */
export function minionCapacity(master, groups = []) {
  const used = [...new Set(groups.filter(g => MINION_GROUPS[g]))];
  if (!used.length) return 0;
  const cap = Math.min(...used.map(g => bonusOf(masterGroupChar(master, g).total)));
  return hasTalentCapability(master, "minion.core.lordOfChaos") ? Math.floor(cap * 1.5) : cap;
}

/** Сколько Миньонов какой группы у Хозяина — для шапки блока СОЦИУМа. */
export function groupTally(minions = [], master = null) {
  const tally = {};
  for (const minion of minions) {
    // Бинарная Паства: человек в латах Скитария считается «Машиной» для максимума.
    const group = master ? effectiveMinionGroup(master, minion) : (minion?.system?.minionGroup || minion?.system?.minionType || "");
    if (!MINION_GROUPS[group]) continue;
    tally[group] = (tally[group] || 0) + 1;
  }
  return tally;
}

// ── Требования Таланта (стр. 111) ─────────────────────────────────────────

/**
 * Выполняет ли Хозяин требования Таланта выбранной пары: значение
 * характеристики группы, Бесчестие и надбавка Навыка группы. Возвращаем
 * список невыполненного, а не «да/нет»: игроку нужно знать, чего не хватило.
 *
 * `ignoreInfamy` — Черта Архетипа «игнорирует требования по Inf для
 * Миньонов-<группы>» (Survivor — звери, Master of Machines — машины и т.п.):
 * снимается только Бесчестие. Флаг решает вызывающий код по возможности
 * {@link minionInfamyWaiverFlag} — сама функция остаётся без реестра правил.
 */
export function talentRequirements(master, group, tier, { ignoreInfamy = false } = {}) {
  const groupDef = MINION_GROUPS[group];
  const tierDef  = MINION_TIERS[tier];
  if (!groupDef || !tierDef) return { ok: false, missing: ["Не выбраны группа и сила Миньона."] };

  const sys = master?.system ?? {};
  const { key: charKey, total: charTotal } = masterGroupChar(master, group);
  const infamy    = infamyOf(master);
  const missing = [];

  if (charTotal < tierDef.req.char) {
    missing.push(`${charKey.toUpperCase()} ${charTotal} — нужно ${tierDef.req.char}`);
  }
  // ignoreInfamy — Черта Архетипа «игнорирует требования по Inf для
  // Миньонов-<группы>» (Змеиный Язык — люди, Ведун Тьмы — демоны): решает
  // вызывающий по возможности minionInfamyWaiverFlag(group), см. ниже.
  if (!ignoreInfamy && tierDef.req.infamy && infamy < tierDef.req.infamy) {
    missing.push(`Бесчестие ${infamy} — нужно ${tierDef.req.infamy}`);
  }
  // Навык проверяем подсказкой: степень владения хранится по-разному у разных
  // Навыков (обычный, групповой, специализация), и загонять сюда её разбор
  // значило бы дублировать skills.mjs. Требование показываем всегда.
  const skillNote = `${groupReqSkill(master, group)} +${tierDef.req.skill}`;

  return { ok: !missing.length, missing, skillNote };
}

/**
 * «Персонаж может иметь только одного превосходящего Миньона» (core-12-m п.7):
 * сила с unique (MINION_TIERS.superior) уже куплена Талантом или такой Миньон
 * уже заведён. Для окна покупки нового Таланта — не для проверки уже купленного.
 */
export function uniqueTierTaken(master, tier, minions = []) {
  if (!MINION_TIERS[tier]?.unique) return false;
  if (minionSlots(master?.items ?? []).some(s => s.tier === tier)) return true;
  return [...minions].some(m => m?.system?.minionTier === tier);
}

/**
 * Возможность «игнорирует требования по Inf для Миньонов этой группы» —
 * одно имя на группу (`minion.ignoreInfamy.human`, `.daemon`, `.beast`, `.machine`), выдаётся
 * записью Конструктора на Черте Архетипа (module/constants/capabilities.mjs).
 */
export function minionInfamyWaiverFlag(group) {
  return `minion.ignoreInfamy.${group}`;
}

// Черты, получившие ключ записью пака 19.11.2026: копия, взятая раньше, ключа
// не несёт до «Обновить мир» — опознаём её по имени (приёмка #581).
const LEGACY_INFAMY_WAIVERS = { machine: "Cyberembrace", beast: "Beast Master" };

/** Снимает ли Черта Хозяина требование по Бесчестию для Миньонов группы. */
export function waivesMinionInfamy(master, group) {
  if (!group) return false;
  const legacy = LEGACY_INFAMY_WAIVERS[group];
  return legacy ? hasAbility(master, minionInfamyWaiverFlag(group), legacy, "trait")
                : hasRuleFlag(master, minionInfamyWaiverFlag(group));
}

// ── Бюджеты создания ──────────────────────────────────────────────────────

/** Пределы Характеристик выбранной пары: общий потолок уровня и рамки группы. */
export function charLimits(group, tier) {
  const budget = tierBudget(tier);
  const limits = GROUP_CHAR_LIMITS[group] || {};
  return { cap: budget?.chars?.cap ?? 0, max: limits.max || {}, min: limits.min || {} };
}

/**
 * Что не так с раскладкой Характеристик: перебор очков, выход за потолок
 * уровня, за рамки группы. Пустой список — всё по книге.
 */
export function charIssues(chars = {}, group, tier) {
  const { cap, max, min } = charLimits(group, tier);
  const issues = [];

  for (const [key, value] of Object.entries(chars)) {
    const v = num(value);
    if (cap && v > cap)               issues.push(`${key.toUpperCase()} ${v} — потолок ${cap}`);
    if (max[key] && v > max[key])     issues.push(`${key.toUpperCase()} ${v} — у этой группы не выше ${max[key]}`);
    if (min[key] && v < min[key])     issues.push(`${key.toUpperCase()} ${v} — у этой группы не ниже ${min[key]}`);
  }
  return issues;
}

/** Остаток очков Характеристик (для Человека их нет — он бросает кубы). */
export function charPointsLeft(chars = {}, group, tier) {
  const budget = tierBudget(tier);
  if (!budget || group === "human") return null;
  const spent = Object.values(chars).reduce((sum, v) => sum + num(v), 0);
  return budget.chars.points - spent;
}

/**
 * Бросок Характеристик Человека: `count` бросков `base+2d10`, наименьшие
 * отбрасываются, остаётся девять значений. Кубы приходят снаружи (roll2d10) —
 * так проверяется без случайности.
 */
export function rollHumanChars(tier, roll2d10) {
  const spec = tierBudget(tier)?.chars?.roll;
  if (!spec) return [];
  const rolls = Array.from({ length: spec.count }, () => spec.base + num(roll2d10()));
  rolls.sort((a, b) => b - a);
  return rolls.slice(0, rolls.length - spec.drop);
}

/**
 * Остаток Очков Навыков. Взятие Навыка на стартовом уровне стоит очко,
 * подъём на ступень выше — `upCost`. Больше `upLimit` подъёмов книга не даёт,
 * и перебор возвращается отдельно, а не молча вычитается.
 */
export function skillPointsLeft(entries = [], tier, converted = 0) {
  const spec = tierBudget(tier)?.skills;
  if (!spec) return { left: 0, ups: 0, upLimit: 0 };
  const ups = entries.filter(e => e?.upgraded).length;
  const spent = entries.length + ups * spec.upCost;
  return { left: spec.points + num(converted) - spent, ups, upLimit: spec.upLimit };
}

/**
 * Ранг взятого Навыка: Низший берёт на +0, Обычный сразу на +10, Высший на
 * +20, а подъём даёт следующую ступень (стр. 111). Ключ ищется по самой
 * таблице рангов — второго списка её ступеней система не держит.
 */
export function skillRankFor(tier, upgraded = false) {
  const spec = tierBudget(tier)?.skills;
  if (!spec) return "untrained";
  const bonus = upgraded ? spec.upTo : spec.at;
  const hit = Object.entries(SKILL_RANKS).find(([, def]) => def.bonus === bonus);
  return hit ? hit[0] : "untrained";
}

/** Остаток Очков Талантов с учётом того, что часть могли обменять на Навыки. */
export function talentPointsLeft(entries = [], tier, { toSkills = 0, fromTraits = 0 } = {}) {
  const spec = tierBudget(tier)?.talents;
  if (!spec) return { left: 0, maxTier: null, overTier: [] };
  // Пустая цена — 1 очко; 0 (Size) и −1 (недостатки) — как записаны.
  const costOf = e => (e?.cost === undefined || e?.cost === null || e?.cost === "") ? 1 : num(e.cost);
  const spent = entries.reduce((sum, e) => sum + costOf(e), 0);
  const overTier = spec.maxTier
    ? entries.filter(e => num(e?.tier) > spec.maxTier).map(e => e?.name || "?")
    : [];
  return { left: spec.points + num(fromTraits) - num(toSkills) - spent, maxTier: spec.maxTier, overTier };
}

/** Остаток Очков Трейтов: обмен идёт только наружу — в Таланты, и никогда обратно. */
export function traitPointsLeft(entries = [], tier, { toTalents = 0, fromGear = 0 } = {}) {
  const spec = tierBudget(tier)?.traits;
  if (!spec) return 0;
  // Пустая цена — 1 очко; 0 (Size) и −1 (недостатки) — как записаны.
  const costOf = e => (e?.cost === undefined || e?.cost === null || e?.cost === "") ? 1 : num(e.cost);
  const spent = entries.reduce((sum, e) => sum + costOf(e), 0);
  return spec.points + num(fromGear) - num(toTalents) - spent;
}

// ── Трейты: доступность по таблице книги (стр. 112) ────────────────────────

/**
 * Запись таблицы по имени предмета. Имена в компендиуме двуязычные («Bite /
 * Укус (X)»), поэтому ищем вхождение английской части — она и есть ключ
 * таблицы. Сначала точное совпадение, потом самое длинное вхождение: иначе
 * «Daemonic» перехватывал бы «Daemonic Presence».
 */
export function traitEntry(name) {
  const text = String(name || "");
  if (MINION_TRAITS[text]) return { key: text, ...MINION_TRAITS[text] };
  const hit = Object.keys(MINION_TRAITS)
    .filter(key => text.includes(key))
    .sort((a, b) => b.length - a.length)[0];
  return hit ? { key: hit, ...MINION_TRAITS[hit] } : null;
}

/**
 * Какой предмет компендиума Трейтов брать за строку таблицы книги. Имена в паке
 * двуязычные («Bite / Укус (X)»), а таблица знает только английский ключ.
 * Раньше брался первый документ, чьё имя ВКЛЮЧАЛО ключ: индекс пака идёт в
 * порядке _id, и Миньон-зверь вместо «Bite / Укус (X)» получал Черту Медузы
 * «Deadly Natural Weapon (2, Tentacles; 7, Bite)» с её Щупальцами и Укусом
 * Медузы (живая проверка 21.11.2026). Так же «Psyker» ловил «Chaos Psyker»,
 * «Machine» — «Machine Spirit Thief», «Fanatic» — «Locus of Fanaticism».
 *
 * Теперь имя должно НАЧИНАТЬСЯ с ключа, а из подходящих выигрывает:
 * «Ключ / … (X)» → «Ключ / …» → «Ключ (X…)» → «Ключ (…)»; при равенстве —
 * Трейт из корня пака, а не из папки архетипа/расы.
 * @param {Iterable<{name:string, folder?:string|null}>} index  индекс пака
 * @param {string} name  ключ таблицы MINION_TRAITS
 * @returns {object|null} запись индекса
 */
export function pickMinionTraitEntry(index, name) {
  const want = String(MINION_TRAITS[name]?.pack ?? name ?? "");
  if (!want) return null;
  const rank = n => {
    if (n.startsWith(`${want} /`)) return /\(X/.test(n) ? 0 : 1;
    if (n.startsWith(`${want} (X`)) return 2;
    if (n.startsWith(`${want} (`)) return 3;
    return -1;
  };
  let best = null, bestScore = Infinity;
  for (const entry of index ?? []) {
    const r = rank(String(entry?.name ?? ""));
    if (r < 0) continue;
    const score = r * 2 + (entry.folder ? 1 : 0);
    if (score < bestScore) { best = entry; bestScore = score; }
  }
  return best;
}

/**
 * Что говорит таблица о Трейте для этой пары «группа + сила»: можно ли его
 * взять, сколько стоит, каков базовый Рейтинг и на сколько его поднимает
 * лишнее очко. `reason` — почему нельзя, если нельзя.
 */
export function traitAvailability(name, group, tier, chosen = null) {
  const entry = traitEntry(name);
  if (!entry) return { known: false, allowed: true, cost: 1 };
  // Трейт скакуна без Steed (`requires`). chosen — имена уже выбранных
  // Трейтов; null — не проверять (вызов без списка, как раньше).
  if (entry.requires && Array.isArray(chosen)
      && !chosen.some(n => traitEntry(n)?.key === entry.requires)) {
    return { known: true, allowed: false, cost: entry.cost, key: entry.key,
             reason: `${entry.key} открывается только с Трейтом ${entry.requires}` };
  }

  const buildsAs = MINION_TIERS[tier]?.buildsAs || tier;
  const rating = entry.tiers?.[buildsAs] ?? null;
  const access = entry.groups?.[group];

  if (!access) {
    return { known: true, allowed: false, cost: entry.cost, key: entry.key,
             reason: `${entry.key} этой группе недоступен` };
  }
  if (rating === null || rating === undefined) {
    return { known: true, allowed: false, cost: entry.cost, key: entry.key,
             reason: `${entry.key} доступен только с более высокой силы` };
  }
  return {
    known: true, allowed: true, key: entry.key,
    cost: entry.cost,
    rating: rating === true ? null : rating,
    perPoint: entry.perPoint ?? null,
    mandatory: access === "required",
    complex: !!entry.complex,
    note: entry.note || ""
  };
}

/**
 * Всё, что этой паре доступно, — список для шага Трейтов в генераторе.
 * chosen — имена уже выбранных Трейтов: Трейты скакунов появляются только
 * после Steed. Без списка они не предлагаются вовсе.
 */
export function availableTraits(group, tier, chosen = []) {
  return Object.keys(MINION_TRAITS)
    .map(name => ({ name, ...traitAvailability(name, group, tier, chosen ?? []) }))
    .filter(t => t.allowed);
}

/** Трейты, обязательные для группы: Daemonic у демона, Machine у машины. */
export function mandatoryTraits(group) {
  return MANDATORY_BY_GROUP.filter(m => m.group === group).map(m => m.name);
}

// ── Производные величины готового Миньона ─────────────────────────────────

/** Раны: T.b × 2 + 2 × Уровень, а хрупкие Трейты дают +5 вместо смерти на нуле. */
export function minionWounds({ toughness = 0, tier, traits = [] } = {}) {
  const tierDef = MINION_TIERS[tier];
  if (!tierDef || tierDef.isHorde) return 0;
  const fragile = traits.some(t => FRAGILE_TRAITS.some(f => String(t).includes(f)));
  return bonusOf(toughness) * MINION_WOUNDS.toughnessMult
       + MINION_WOUNDS.perTier * tierDef.talentTier
       + (fragile ? MINION_WOUNDS.fragileBonus : 0);
}

/** Магнитуда Орды Миньонов: бонус Бесчестия Хозяина × 5. Ран у неё нет. */
export function hordeMagnitude(master) {
  return bonusOf(infamyOf(master)) * MINION_TIERS.horde.magnitudePerInfBonus;
}

/**
 * Бесчестие Миньона: половина хозяйского, не выше 30. У Превосходящего потолка
 * нет — его предел «две трети хозяйского», и он растёт сам, поэтому здесь это
 * стартовое значение, а не запрет.
 */
export function minionInfamy(master, tier) {
  const masterInf = infamyOf(master);
  if (MINION_TIERS[tier]?.infamyShare) return Math.floor(masterInf * MINION_TIERS[tier].infamyShare);
  return Math.min(MINION_INFAMY_CAP, Math.floor(masterInf / 2));
}

/** «Mutant / Мутант (X)»: стартовая Порча миньона не ниже X×20 (корбук стр. 112). */
export const MUTANT_CORRUPTION_PER_RATING = 20;

/** Рейтинг Черты из списка шага Трейтов: число или null (книга не дала числа). */
export function minionTraitRating(entry) {
  const r = Number(entry?.rating);
  return Number.isFinite(r) && r > 0 ? r : null;
}

/**
 * Порча: у демона она задана книгой, у прочих её назначает ГМ. Мутант (X)
 * поднимает нижнюю границу до X×20 — `traits` — список шага Трейтов
 * генератора ({name, rating}); без рейтинга у Мутанта берётся 1.
 */
export function minionCorruption(group, traits = []) {
  const base = group === "daemon" ? DAEMON_CORRUPTION : 0;
  let floor = 0;
  for (const t of traits ?? []) {
    if (traitEntry(t?.name)?.key !== "Mutant") continue;
    floor = Math.max(floor, (minionTraitRating(t) ?? 1) * MUTANT_CORRUPTION_PER_RATING);
  }
  return Math.max(base, floor);
}

/**
 * «Mutant (X) — имеет X мутаций» (wdbc-q5zrm): сколько мутаций бросить
 * генератору по таблице 1–100. Без рейтинга — 1; Мутанта нет — 0.
 */
export function minionMutationCount(traits = []) {
  let n = 0;
  for (const t of traits ?? []) {
    if (traitEntry(t?.name)?.key !== "Mutant") continue;
    n = Math.max(n, minionTraitRating(t) ?? 1);
  }
  return n;
}

/**
 * Базовая Лояльность — ЗНАЧЕНИЕ характеристики Хозяина, не бонус (стр. 113).
 * Tyrant / Тиран (minion.core.tyrant): «Стартовая Лояльность может
 * использовать Inf» — берётся большее из обычной характеристики и Inf.
 * Beloved Leader / Обожаемый Лидер (minion.core.belovedLeader): безусловное
 * +10 Лояльности.
 * Infernal Master / Инфернальный Владыка (occultist-talents.mjs, Sahara
 * 3-2a39): «Его Миньоны-демоны получают +10 Лояльности» — тем же
 * безусловным приёмом, что Beloved Leader, но только для группы "daemon".
 * Air of Authority / Аура Власти (leadership-talents.mjs, Sahara
 * air-of-authority-10): «Его Миньоны-люди также получают +10 Лояльности» —
 * тот же приём для группы "human".
 */
export function minionLoyalty(master, group, minion = null) {
  // Голем Рубрики (Повелитель Големов): «фиксированная Лояльность 30, которая не изменяется никакими Талантами».
  if (minion?.golem) return GOLEM_LOYALTY;
  if (!MINION_GROUPS[group]?.masterChar) return 0;
  // Обожание Толпы: у Миньонов-Людей — A вместо F, если выше (masterGroupChar).
  let value = masterGroupChar(master, group).total;
  if (hasRuleFlag(master, "minion.core.tyrant")) {
    value = Math.max(value, num(master?.system?.characteristics?.inf?.total));
  }
  if (hasRuleFlag(master, "minion.core.belovedLeader")) value += 10;
  if (group === "daemon" && hasInfernalMaster(master)) value += 10;
  if (group === "human" && hasAirOfAuthority(master)) value += 10;
  // Книга Аэльдари: Grand-Strategist / Гранд-Стратег (Черта Аутарха, имя в паке через дефис) — «Все
  // миньоны персонажа получают +20 Лояльности»; The Aura of Power / Аура
  // Могущества (Талант Барона Корсаров) — «Его миньоны-люди также получают
  // +20 Лояльности». Опознание по имени: ключей Возможности у них нет.
  if (hasAbility(master, "", "Grand-Strategist", "trait")) value += AELDARI_LOYALTY_BONUS;
  if (group === "human" && hasAbility(master, "", "The Aura of Power", "talent")) value += AELDARI_LOYALTY_BONUS;
  // Ancient Warrior / Древний Воин (arsenal.core.ancientWarrior): «+10 к
  // Лояльности Миньонов-Космодесантников» — признак на самом Миньоне
  // (system.isAstartes), у человека того же group:"human" его не отличить.
  if (minion?.astartes && hasTalentCapability(master, "arsenal.core.ancientWarrior")) {
    value += ANCIENT_WARRIOR_LOYALTY_BONUS;
  }
  // Cannon Fodder / Пушечное Мясо: −20 именно этому Миньону (minion — {uuid,
  // slotTalentId}; без него поправка не считается: старые вызовы не меняются).
  value -= cannonFodderPenalty(master, minion);
  return Math.max(0, value);
}

/** «+20 Лояльности» миньонам — Гранд Стратег (все) и Аура Могущества (люди), Книга Аэльдари. */
export const AELDARI_LOYALTY_BONUS = 20;

/** «+10 к Лояльности Миньонов-Космодесантников» (Ancient Warrior, корбук стр. 62). */
export const ANCIENT_WARRIOR_LOYALTY_BONUS = 10;

/** «Миньон теряет 20 Лояльности» (Cannon Fodder, корбук стр. 113). */
export const CANNON_FODDER_PENALTY = 20;

const CANNON_FODDER_NAME = "Cannon Fodder";

/**
 * Совпадает ли выбор Таланта (system.targetMinion) с этим Миньоном: uuid
 * актора-Миньона либо «slot:<id>» слота — Таланта «Миньон Хаоса», который его
 * купил (слот живёт и до того, как слугу создали, и переживает замену мёртвого).
 * @param {string} target
 * @param {?{uuid?:string, slotTalentId?:string}} minion
 */
export function minionMatchesTarget(target, minion) {
  const t = String(target ?? "");
  if (!t || !minion) return false;
  if (minion.uuid && t === minion.uuid) return true;
  return !!minion.slotTalentId && t === `slot:${minion.slotTalentId}`;
}

/**
 * Штраф Лояльности Миньона от Пушечного Мяса Хозяина: 20, если хоть одна копия
 * Таланта выбрала этого Миньона. Копии на одного и того же слугу не складываются
 * (книга: Талант берётся «для каждого из Миньонов» — по разу на слугу).
 * Опознание по имени Таланта, как Infernal Master выше: читатель Конструктора
 * не нужен, копия несёт выбор в своём поле.
 */
export function cannonFodderPenalty(master, minion) {
  if (!minion) return 0;
  const hit = [...(master?.items ?? [])].some(i =>
    i?.type === "talent" && itemHasName(i, CANNON_FODDER_NAME)
    && minionMatchesTarget(i.system?.targetMinion, minion));
  return hit ? CANNON_FODDER_PENALTY : 0;
}

/**
 * Речь Миньона (стр. 113): молчание при F ниже 10 и понимание одних команд при
 * I ниже 10. Возвращаем подпись для листа, а не запрет.
 */
export function speechNote(chars = {}) {
  if (num(chars.fel) < 10) return "Говорить не может, но речь понимает.";
  if (num(chars.int) < 10) return "Понимает только команды, которым обучен.";
  return "";
}
