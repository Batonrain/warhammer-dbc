// module/sheets/slate-context.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Контекст листа Персонажа в раскладке «Стойка»: досье в левой колонке,
//  вкладки «Таланты» и «Черты», режим развития (цены и покупка прямо на
//  вкладках, отдельной вкладки «Развитие» у Персонажа нет).
//
//  Третья часть сборки после buildGetData() и characterContext(): читает
//  готовый контекст и ничего не пересчитывает. Принимает актора, а не лист;
//  состояние окна приходит вторым объектом (win).
// ════════════════════════════════════════════════════════════════════════════

import { CHAR_IMP_STEPS, SKILL_RANK_STEPS, aptitudesOf, charImpCost, skillCumCost } from "./tabs/advance.mjs";
import { aptitudeLine } from "../apps/aptitude-picker.mjs";
import { talentCategory } from "./item-picker.mjs";
import { talentRowView, traitRowView } from "./sheet-helpers.mjs";
import { charAptitudeSet, fixedTalentCost, resolveTalentAptitudes, resolveTalentCat } from "../constants/advancement.mjs";
import { checkRequirement } from "../constants/talent-requirements.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { mainName, shortSpecialty, splitBiName } from "../helpers/bi-name.mjs";
import { PRICE_CATS, advanceTrack, nextStep, xpBar } from "../rules/advance-view.mjs";
import { giverOf, groupTraitRows, rootGiver, sourceChip } from "../rules/ability-sources.mjs";
import { itemSpecs, mergeAbilityItems } from "../rules/merge-abilities.mjs";
import { withRulesCache } from "../rules/collect.mjs";
import { psykerOnlyBlock } from "../rules/psyker-only.mjs";
import { searchKey } from "../rules/psy-schools.mjs";
import { toggleParentId } from "../rules/toggle-abilities.mjs";
import { consumeTrainingEarmark, trainingTargetKey, TRAINING_EARMARK_FLAG } from "../rules/training.mjs";

const NS = "warhammer-dbc";
const IMP_KEYS  = Object.keys(CHAR_IMP_STEPS);
const RANK_KEYS = Object.keys(SKILL_RANK_STEPS);
const IMP_LABELS  = ["Нет", "Простое", "Среднее", "Тренированное", "Значительное", "Экспертное"];
const RANK_LABELS = ["Нетренированное", "Знает", "Тренированное", "Опытный", "Ветеран"];

const catView = cat => ({ cat, letter: PRICE_CATS[cat]?.letter ?? "", catWord: PRICE_CATS[cat]?.word ?? "" });

/** Всё, что строке развития нужно знать о следующем шаге. */
function stepView(actor, { level, granted, max, paid, costOf, target, stepName, blockOf = () => "" }) {
  const log  = actor.getFlag?.(NS, TRAINING_EARMARK_FLAG) ?? [];
  const next = nextStep({
    level, max, paid, costOf, xp: Number(actor.system.experience?.current) || 0,
    discountOf: sum => consumeTrainingEarmark(log, target, sum).discount
  });
  const block = next.maxed ? "" : blockOf(level + 1);
  return {
    level, ...next, block,
    cant: next.cant || !!block,
    pips: advanceTrack(level, granted, max),
    canUndo: level > granted,
    buyTitle: next.maxed ? "" : block || (next.short
      ? `Не хватает ${next.short} опыта. Нажмите, если Мастер разрешил брать в долг`
      : `Купить: ${stepName(level + 1)}`)
  };
}

function charRow(actor, c) {
  return {
    ...c, ...catView(c.aptCat), row: `char:${c.key}`, scope: "char",
    ...stepView(actor, {
      level: CHAR_IMP_STEPS[c.improvement] ?? 0, granted: CHAR_IMP_STEPS[c.grantedImp] ?? 0, max: IMP_KEYS.length - 1,
      paid: Number(c.cost) || 0, costOf: n => charImpCost(actor, c.key, IMP_KEYS[n]),
      target: trainingTargetKey({ kind: "char", key: c.key }),
      stepName: n => `+5 к ${c.abbr}, улучшение «${IMP_LABELS[n]}»`
    })
  };
}

const rankSteps = o => ({
  level: SKILL_RANK_STEPS[o.rank] ?? 0, granted: SKILL_RANK_STEPS[o.grantedRank] ?? 0, max: RANK_KEYS.length - 1,
  paid: Number(o.cost) || 0, stepName: n => `«${RANK_LABELS[n]}»`
});

function skillRow(actor, sk) {
  return {
    ...sk, ...catView(sk.aptCat), row: `skill:${sk.key}`, scope: "skill", charAbbr: sk.char,
    ...stepView(actor, {
      ...rankSteps(sk),
      costOf: n => skillCumCost(actor, SKILLS_DEF[sk.key], RANK_KEYS[n], null, sk.grantedRank, null, "", sk.key),
      target: trainingTargetKey({ kind: "skill", key: sk.key }),
      blockOf: n => psykerOnlyBlock(actor, { skill: sk.key, rank: RANK_KEYS[n] })
    })
  };
}

function groupRow(actor, group, e) {
  const def = GROUP_SKILLS_DEF[group.groupKey];
  return {
    ...e, ...catView(e.aptCat), row: `group:${e.groupKey}.${e.index}`, scope: "group", key: e.groupKey,
    label: shortSpecialty(e.specialty), fullLabel: e.specialty,
    selectable: group.selectable, aptOverridden: e.aptEntryOverridden,
    ...stepView(actor, {
      ...rankSteps(e),
      costOf: n => skillCumCost(actor, def, RANK_KEYS[n], e.char, e.grantedRank, e.groupKey, e.specialty, null, e.aptitudes),
      target: trainingTargetKey({ kind: "group", key: e.groupKey, specialty: e.specialty }),
      blockOf: n => psykerOnlyBlock(actor, { group: e.groupKey, specKey: e.specKey, rank: RANK_KEYS[n] })
    })
  };
}

// ── Таланты и Черты ─────────────────────────────────────────────────────────

/** Выдан архетипом или расой: опыт за него не тратится (та же проверка, что у ★). */
const isGranted = i => !!i.system?.granted || ((parseInt(i.system?.cost) || 0) === 0 && !i.system?.purchased);

/** Категория цены взятого Таланта: та же, по которой её считает «Каталог». */
function talentCat(actor, item, apts) {
  const s = item.system ?? {};
  if (fixedTalentCost(item.name, actor.system.patronGod) !== null) return "book";
  const own = s.aptSource
    ? resolveTalentAptitudes(item.name, s.aptitudes || [], s.aptSource, { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF })
    : (s.aptitudes || []);
  return talentCategory(actor, item.name)
    || resolveTalentCat(item.name, own, charAptitudeSet(actor.system.aptitudes), actor, { specialization: s.specialization });
}

/**
 * Имя строки: главное, второе и всё, что уточняет (специализации, рейтинг).
 * У Таланта элитного архетипа вместо специализации записан сам архетип — это
 * пометка «откуда», а не уточнение, и в строке она лишняя.
 */
function nameParts(group) {
  const { main, alt } = splitBiName(group.baseName);
  const specs = group.items.flatMap(itemSpecs).filter(s => !/^Элитный архетип/i.test(s)).map(s => splitBiName(s).main);
  return { main, sub: [alt, [...new Set(specs)].join(", ")].filter(Boolean).join(" · "), rating: group.ratingText };
}

const REQ_MAX = 64;
const reqParts = (actor, str) => (str ? checkRequirement(actor, str).parts : []).map(p => ({
  state: p.state, full: p.raw, text: p.raw.length > REQ_MAX ? `${p.raw.slice(0, REQ_MAX - 2)}…` : p.raw
}));

function talentRows(actor, items, { merge, byId, traitRowOf }) {
  const all = [...byId.values()];
  const groups = merge ? mergeAbilityItems(items) : items.map(i => mergeAbilityItems([i])[0]);
  return groups.map(g => {
    const own = new Set(g.items.map(i => i.id));
    const cost = g.items.reduce((sum, i) => sum + (parseInt(i.system?.cost) || 0), 0);
    const free = isGranted(g.first);
    const view = talentRowView(g, all);
    const name = nameParts(g);
    return {
      ...view, ...name, row: `talent:${g.id}`, cost, isGranted: free, costManual: !!g.first.system?.costManual,
      ...catView(talentCat(actor, g.first)),
      chip: free ? sourceChip(g.items, byId) ?? { text: "выдан", title: "Источник не записан" } : null,
      reqParts: reqParts(actor, view.requirement),
      gives: all.filter(i => i.type === "trait" && own.has(giverOf(i, byId)?.id) && traitRowOf.has(i.id))
        .map(i => ({ row: traitRowOf.get(i.id), label: mainName(i.name) })),
      findText: searchKey(`${name.main} ${name.sub} ${view.typeGroup}`)
    };
  }).sort((a, b) => a.main.localeCompare(b.main, "ru"));
}

/** Короткая подпись под именем Черты: первая фраза её правила. */
function firstPhrase(html, max = 96) {
  const text = String(html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const line = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
  return line.length > max ? `${line.slice(0, max - 2).replace(/\s+\S*$/, "")}…` : line;
}

function talentsAndTraits(actor, { dev }) {
  const items = [...actor.items].filter(i => !toggleParentId(i));
  const byId  = new Map([...actor.items].map(i => [i.id, i]));
  const traitGroups = mergeAbilityItems(items.filter(i => i.type === "trait"));
  const traitRowOf  = new Map(traitGroups.flatMap(g => g.items.map(i => [i.id, `trait:${g.id}`])));

  const own  = items.filter(i => i.type === "talent");
  const free = talentRows(actor, own.filter(isGranted), { merge: !dev, byId, traitRowOf });
  const paid = talentRows(actor, own.filter(i => !isGranted(i)), { merge: !dev, byId, traitRowOf });
  const sum  = rows => rows.reduce((a, r) => a + r.cost, 0);
  const manual = Array.isArray(actor.system.advanceTalents) ? actor.system.advanceTalents : Object.values(actor.system.advanceTalents ?? {});
  const talentGroups = [
    { key: "free", label: "Выданы бесплатно", tier: 0, rows: free },
    ...[1, 2, 3].map(tier => ({ key: `t${tier}`, label: `${tier} уровень`, tier, rows: paid.filter(r => r.tier === tier) }))
  ].map(g => ({ ...g, count: g.rows.length, sum: sum(g.rows) })).filter(g => g.count || (dev && g.tier));

  // Талант, выдавший Черту: по ссылке открывается его строка, а в режиме игры
  // строки одноимённых Талантов склеены, поэтому ищем её по предмету.
  const talentRowOf = new Map();
  for (const r of [...free, ...paid]) talentRowOf.set(r.id, r.row);
  if (!dev) for (const list of [own.filter(isGranted), own.filter(i => !isGranted(i))])
    for (const g of mergeAbilityItems(list)) for (const i of g.items) talentRowOf.set(i.id, `talent:${g.id}`);

  const traitGroupsView = groupTraitRows(traitGroups.map(g => {
    const giver = rootGiver(g.first, byId);
    const name  = nameParts(g);
    const { benefit, ...view } = traitRowView(g, [...byId.values()]);
    return {
      ...view, ...name, benefit, items: g.items, row: `trait:${g.id}`,
      lead: firstPhrase(benefit), chip: sourceChip(g.items, byId), jump: giver?.type === "talent" ? talentRowOf.get(giver.id) ?? "" : "",
      findText: searchKey(`${name.main} ${name.sub}`)
    };
  }), byId).map(g => ({
    ...g,
    // Имя архетипа уже стоит в заголовке группы, у вложенной Черты — над ней.
    rows: g.rows.map(r => ({ ...r, chip: r.kid || ["elite", "archetype"].includes(g.key) ? null : r.chip }))
  }));

  return {
    slateTalents: { count: free.length + paid.length + manual.length, sum: sum(paid) + manual.reduce((a, t) => a + (Number(t?.cost) || 0), 0), groups: talentGroups, manual },
    slateTraits:  { count: traitGroups.length, groups: traitGroupsView }
  };
}

// ── Досье ───────────────────────────────────────────────────────────────────

function dossier(actor, ctx, dev) {
  const race = [ctx.raceSlot?.name, ctx.subraceSlot?.name].filter(Boolean).map(mainName).join(", ");
  const arch = (ctx.archetype?.groups ?? []).flatMap(g => g.opts ?? []).find(o => o.selected && o.key)?.name;
  const elite = [actor.system.eliteArchetype, ...(ctx.eliteArchetypesExtra ?? []).map(e => e.value)].filter(Boolean).map(mainName).join(", ");
  const legion = [...new Set([ctx.headerGeneSeedName, ctx.headerCultureName].filter(Boolean))].join(" / ");
  const god = ctx.chaosPatrons?.find(p => p.selected)?.label ?? "";
  // В режиме развития расу и архетипы показывают их поля, бога — кнопка под досье.
  const rows = dev
    ? [["Легион", legion], ["Бог", ctx.showPatronPicker ? "" : god, true]]
    : [["Раса", race], ["Легион", legion], ["Архетип", mainName(arch ?? "")], ["Элитный", elite], ["Бог", god, true]];
  return rows.filter(([, value]) => value).map(([label, value, isGod]) => ({ label, value, god: isGod }));
}

/**
 * @param {Actor}  actor
 * @param {object} ctx  контекст, собранный buildGetData() и characterContext()
 * @param {{dev?: boolean}} win  состояние окна листа
 */
export function slateContext(actor, ctx, { dev = false } = {}) {
  // Цена каждой строки спрашивает правила заново, без общего кэша режим развития открывался бы секундами.
  return withRulesCache(() => build(actor, ctx, dev));
}

function build(actor, ctx, dev) {
  const out = {
    devMode: dev,
    ...talentsAndTraits(actor, { dev }),
    dossier: dossier(actor, ctx, dev),
    xpBar: xpBar(actor.system.experience)
  };
  if (!dev) return out;

  out.aptLine   = aptitudeLine(aptitudesOf(actor));
  out.devChars  = ctx.chars.map(c => charRow(actor, c));
  out.devSkills = ctx.skillsAdvance.map(s => skillRow(actor, s));
  const groups  = ctx.groupSkillsAdvance.map(g => ({
    groupKey: g.groupKey, label: g.label, count: g.entries.length, aptOverridden: g.aptOverridden, aptBoundLabel: g.aptBoundLabel,
    ...catView(g.aptCat), rows: g.entries.map(e => groupRow(actor, g, e))
  }));
  out.devGroups      = groups.filter(g => g.count);
  out.devEmptyGroups = groups.filter(g => !g.count);
  out.priceChips = ["ally", "neutral", "enemy"].map(cat => ({
    ...catView(cat), many: PRICE_CATS[cat].many, chars: out.devChars.filter(c => c.cat === cat).map(c => c.abbr).join(", ")
  }));
  out.patronLabel = ctx.chaosPatrons?.find(p => p.selected)?.label ?? "";
  out.stereotypeLabel = ctx.patronStereotypes?.find(s => s.selected)?.label ?? "";
  return out;
}
