// module/sheets/tabs/advance.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вкладка РАЗВИТИЕ: склонности персонажа, записи Групп Навыков и список
//  Талантов в Развитии. Здесь же накопительные цены продвижения (стр. 23-24),
//  которыми пользуются и соседние секции листа.
//  Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { APTITUDES, CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { psykerOnlyBlock } from "../../rules/psyker-only.mjs";
import { confirmXpSpend } from "../../apps/xp-afford.mjs";
import { infamyBuyGate, infamyBuyUpdate, infamyRefundUpdate, INFAMY_XP_COST } from "../../rules/infamy-purchase.mjs";
import { charAptitudeSet, charCostXP, skillCostXP, talentCostXP, APTITUDES_TOTAL,
         resolveTalentAptitudes } from "../../constants/advancement.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { charAdvanceCat, skillAdvanceCat } from "../../rules/advance-category.mjs";
import { withRulesCache } from "../../rules/collect.mjs";
import { carapacePriceStep } from "../../rules/carapace-rollback.mjs";
import { OUTCAST_FLAG, aptitudesForStep, outcastAfter, stepId, withOutcast } from "../../rules/outcast-aptitude.mjs";
import { talentCategory } from "../item-picker.mjs";
import { openContextMenu, closeContextMenus } from "../context-menu.mjs";
import { esc } from "../../helpers/utils.mjs";
import { costFromCompendium } from "../../migrations/tech-power-costs.mjs";
import { trainingTargetKey, consumeTrainingEarmark, TRAINING_EARMARK_FLAG } from "../../rules/training.mjs";

/**
 * Целевой запас xp от курсов Обучения (книга, стр. 22; module/rules/
 * training.mjs) — списывается ЗДЕСЬ, в момент самой покупки, а не когда
 * курс завершился: xp «только на то, чему учили» — до этой покупки его
 * вообще некуда было потратить. Списывается ВЕСЬ запас цели сразу (книга:
 * «лишние xp теряются» — излишек сверх цены НЕ откладывается на будущее,
 * даже если сейчас потратить его больше не на что). Возвращает финальную
 * (уже со скидкой) цену при подтверждении игроком, иначе null — запас,
 * как и раньше, не трогаем (отказ не должен его расходовать).
 */
async function confirmXpSpendTrained(actor, targetKey, rawCost, priorCost, label) {
  const log = actor.getFlag?.("warhammer-dbc", TRAINING_EARMARK_FLAG) ?? [];
  const { discount, nextLog } = consumeTrainingEarmark(log, targetKey, rawCost);
  const finalCost = Math.max(0, rawCost - discount);
  if (!(await confirmXpSpend(actor, finalCost - priorCost, label))) return null;
  if (discount > 0) await actor.setFlag("warhammer-dbc", TRAINING_EARMARK_FLAG, nextLog);
  return finalCost;
}

// Шаги продвижения характеристики (+5..+25) и ранги навыка — индексы в таблицах цен.
// CHAR_IMP_STEPS экспортирован — им же на вкладке ПОКАЗАТЕЛИ считается ряд из
// 5 меток «сколько раз куплено» под ячейкой Характеристики (character-context.mjs).
export const CHAR_IMP_STEPS = { none: 0, simple: 1, average: 2, trained: 3, significant: 4, expert: 5 };
export const SKILL_RANK_STEPS = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };

/**
 * Цена уровня улучшения характеристики (стр. 23-24): сумма шагов +5..+25 до
 * выбранного уровня, категория — по совпадению склонностей.
 * grantedImp — бесплатный уровень от архетипа/расы (кнопка ★): опыт считается
 * только за ступени ВЫШЕ выданного. Не передан — берётся с листа.
 * aptitudes — набор Склонностей, по которому считать: окно «Склонности»
 * спрашивает цену ещё не сохранённого набора.
 */
export function charImpCost(actor, charKey, improvement, grantedImp, aptitudes = actor.system.aptitudes) {
  const apts  = charAptitudeSet(aptitudes);
  const steps = CHAR_IMP_STEPS[improvement] ?? 0;
  const floor = CHAR_IMP_STEPS[grantedImp ?? actor.system.characteristics?.[charKey]?.grantedImp] ?? 0;
  // Категория считается общей точкой (rules/advance-category.mjs) — той же,
  // которой лист рисует значок Д/Н/В. Раньше значок считал по-своему, без
  // расового override, и противоречил цене в соседней ячейке (wdbc-gafj).
  const catOf = set => charAdvanceCat(actor, charKey, set);
  return sumSteps(actor, stepId("char", charKey), { floor, steps, apts, catOf },
    (i, set, cat) => charCostXP(carapacePriceStep(actor, charKey, i), charKey, set, cat, { actor }));
}

/**
 * Сумма ступеней floor…steps. Ступени, купленные на Пути Изгоя, считаются с его
 * Склонностью и после ухода с Пути (rules/outcast-aptitude.mjs), остальные — по apts.
 */
function sumSteps(actor, id, { floor, steps, apts, catOf }, price) {
  const cat = catOf(apts);
  let sum = 0;
  for (let i = Math.max(floor, 0); i < steps; i++) {
    const own = aptitudesForStep(actor, apts, id, i);
    sum += price(i, own, own === apts ? cat : catOf(own));
  }
  return sum;
}

/**
 * Цена ранга навыка (стр. 23-24, 57): сумма ступеней выше выданного архетипом.
 * entryChar — своя Характеристика записи Группы Навыков (Operate (Voidship) —
 * Интеллект), она же меняет склонности, а значит и категорию цены.
 */
export function skillCumCost(actor, def, rank, entryChar, grantedRank, group, specialty, skillKey, entryApts = null, aptitudes = actor.system.aptitudes) {
  const apts     = charAptitudeSet(aptitudes);
  const itemApts = [entryChar || def?.char, def?.apt2].filter(Boolean);
  const steps    = SKILL_RANK_STEPS[rank] ?? 0;
  const floor    = SKILL_RANK_STEPS[grantedRank] ?? 0;
  // Общие знания и Ремесло всегда Дружественные — это перебивает и Склонности,
  // и культуру легиона (стр. 58, 61). То же самое — специализация, отмеченная
  // как Дружественная на Родном мире (Исследовательская станция), и расовый/
  // субрасовый override (Африэль/Эльданар/Серый Человек, wdbc-zk69) — тот
  // встаёт ПЕРЕД культурой легиона, см. resolveAptitudeOverride.
  const catOf = set => skillAdvanceCat(actor, def, { group, specialty, skillKey, entryChar, entryApts }, set);
  // Ключ для Бога Навыка (patronage.mjs, skillGodOf) — у группового ключ группы
  // (forbiddenLore и т.п.), у обычного — его собственный (dodge и т.п.).
  const opts = { actor, skillKey: group || skillKey, specialty, entryApts };
  return sumSteps(actor, group ? stepId("group", group, specialty) : stepId("skill", skillKey), { floor, steps, apts, catOf },
    (i, set, cat) => skillCostXP(i, itemApts, set, cat, opts));
}

/**
 * Поставить Характеристике уровень улучшения и его авто-цену (её можно потом
 * поправить руками). Один вход для выпадающего списка и для кнопок шага на
 * листе. false — опыта не хватило, и игрок отказался (стр. 23).
 */
export async function setCharImprovement(actor, charKey, improvement) {
  const cur = actor.system.characteristics?.[charKey] || {};
  // Нехватка опыта — вопрос, а не запрет (стр. 23, rules/xp-shortfall.mjs).
  // Спрашиваем про ПРИРОСТ цены: на листе лежит накопленная сумма уровней.
  const finalCost = await confirmXpSpendTrained(actor, trainingTargetKey({ kind: "char", key: charKey }),
    charImpCost(actor, charKey, improvement), Number(cur.cost) || 0, CHARACTERISTICS[charKey]?.label || charKey);
  if (finalCost === null) return false;
  await actor.update({
    [`system.characteristics.${charKey}.improvement`]: improvement,
    [`system.characteristics.${charKey}.cost`]: finalCost,
    // Цену ставит сама эта ветка — оставить пометку «вписано руками» значило
    // бы навсегда исключить строку из пересчёта с чужим числом (wdbc-rcr9).
    [`system.characteristics.${charKey}.costManual`]: false
  });
  return true;
}

/** То же для обычного Навыка. false — отказ: нет опыта или Навык только для псайкера. */
export async function setSkillRank(actor, key, rank) {
  const cur = actor.system.skills?.[key] || {};
  // Психочутьё — только псайкеру (core-12-m п.4).
  const psy = psykerOnlyBlock(actor, { skill: key, rank });
  if (psy) { ui.notifications.warn(psy); return false; }
  const newCost = skillCumCost(actor, SKILLS_DEF[key], rank, null, cur.grantedRank || "untrained", null, "", key);
  const finalCost = await confirmXpSpendTrained(actor, trainingTargetKey({ kind: "skill", key }),
    newCost, Number(cur.cost) || 0, SKILLS_DEF[key]?.label || key);
  if (finalCost === null) return false;
  await actor.update({
    [`system.skills.${key}.rank`]: rank,
    [`system.skills.${key}.cost`]: finalCost,
    [`system.skills.${key}.costManual`]: false
  });
  return true;
}

// ── Склонности персонажа ────────────────────────────────────────────────────

/** Текущий список как массив (защита от случая, когда значение стало объектом). */
export function aptitudesOf(actor) {
  const v = actor.system.aptitudes;
  if (Array.isArray(v)) return [...v];
  if (v && typeof v === "object") return Object.values(v);
  return [];
}

export async function addAptitude(actor) {
  const arr = aptitudesOf(actor);
  // Первая незанятая склонность из списка (чтобы не плодить дубли/пустышки).
  if (new Set(arr).size >= APTITUDES_TOTAL)
    ui.notifications?.warn(`По книге Склонностей ${APTITUDES_TOTAL}; больше — только от расы или Пути (стр. 24).`);
  const used = new Set(arr);
  const free = Object.keys(APTITUDES).find(k => k !== "general" && !used.has(k)) || "ws";
  arr.push(free);
  // Через setAptitudes, а не голым update: новая Склонность меняет категорию
  // цены у уже купленного, и книга (стр. 24) требует пересчёта.
  await setAptitudes(actor, arr);
}

export async function removeAptitude(actor, index) {
  const arr = aptitudesOf(actor);
  arr.splice(index, 1);
  await setAptitudes(actor, arr);
}

/**
 * Цены ВСЕХ уже купленных продвижений (Характеристики, Навыки, Групповые
 * Навыки, Таланты-предметы) при данном наборе Склонностей. Ничего не пишет:
 * { system, items } — готовые правки актора и его предметов.
 * Стартовые/выданные продвижения с ценой 0 не трогаем — за них не платили.
 */
function advanceCostUpdates(actor, aptitudes = actor.system.aptitudes) {
  const system = {};
  // costManual — цена вписана ГМом руками (поле «Цена» на вкладке «Развитие»
  // прямо это предлагает). Пересчёт её не трогает, иначе правка терялась бы на
  // ближайшую смену Склонностей/Покровителя или щелчок по Д/Н/В (wdbc-rcr9).
  for (const [k, c] of Object.entries(actor.system.characteristics || {}))
    if (c?.improvement && c.improvement !== "none" && !c.costManual)
      system[`system.characteristics.${k}.cost`] = charImpCost(actor, k, c.improvement, c.grantedImp || "none", aptitudes);
  for (const [k, s] of Object.entries(actor.system.skills || {}))
    if (s?.rank && s.rank !== "untrained" && !s.costManual)
      system[`system.skills.${k}.cost`] = skillCumCost(actor, SKILLS_DEF[k], s.rank, null, s.grantedRank || "untrained", null, "", k, null, aptitudes);
  for (const [gk, entries] of Object.entries(actor.system.groupSkills || {})) {
    if (!Array.isArray(entries) || !entries.length) continue;
    const def = GROUP_SKILLS_DEF[gk];
    system[`system.groupSkills.${gk}`] = entries.map(e => ({
      ...e,
      cost: (e?.rank && e.rank !== "untrained" && !e.costManual)
        ? skillCumCost(actor, def, e.rank, e.char, e.grantedRank || "untrained", gk, e.specialty, null, e.aptitudes, aptitudes)
        : (e.cost || 0)
    }));
  }

  const apts = charAptitudeSet(aptitudes);
  const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
  const items = actor.items
    // costManual — ГМ вписал цену руками (вкладка «Развитие»): пересчёт по
    // Склонностям/Покровительству её не трогает, иначе правка терялась бы на
    // следующую же смену (wdbc-cct).
    .filter(it => it.type === "talent" && it.system?.purchased && !it.system?.costManual)
    .map(it => {
      // Mastery / Beyond Human считаем по склонностям привязанной Х-ки/Навыка
      // (aptSource), а не по записи компендиума (стр. 62).
      const a = it.system.aptSource
        ? resolveTalentAptitudes(it.name, it.system.aptitudes || [], it.system.aptSource, defs)
        : (it.system.aptitudes || []);
      return { _id: it.id, "system.cost": talentCostXP(it.system.tier, a, aptitudesForStep(actor, apts, stepId("talent", it.id)),
        talentCategory(actor, it.name), { name: it.name, patron: actor.system.patronGod, actor,
          specialization: it.system.specialization }) };
    });
  return { system, items };
}

/**
 * Полный пересчёт цен всех купленных продвижений при текущей категории — Склонности,
 * Покровительство или Смешанная (constants/patronage.mjs, effectivePricingMode).
 * Книга требует его при смене Склонности (стр. 24) И при смене Покровителя
 * (стр. 23) — «стоимость всех ранее купленных Продвижений пересчитывается» —
 * поэтому один общий проход, а не отдельная логика на каждый триггер. Может
 * увести «потрачено» выше «всего» — это штатно (книга блокирует НОВЫЕ покупки,
 * не откатывает старые), здесь ничего дополнительно не чинится.
 */
export async function recalcAllAdvanceCosts(actor) {
  const { system, items } = advanceCostUpdates(actor);
  if (Object.keys(system).length) await actor.update(system);
  if (items.length) await actor.updateEmbeddedDocuments("Item", items);
}

/**
 * Сколько опыта вернёт смена набора Склонностей (минус — сколько придётся
 * доплатить). Считает тем же проходом, что и сам пересчёт, ничего не записывая.
 * outcastKey — какую Склонность даёт Путь Изгоя (не передан — прежняя).
 */
export function aptitudeRefund(actor, aptitudes, outcastKey) {
  const { flag, keepsPrices } = outcastAfter(actor, aptitudes, outcastKey);
  return keepsPrices ? 0 : refundOf(actor, withRulesCache(() => advanceCostUpdates(withOutcast(actor, flag), aptitudes)));
}

/** Тот же персонаж с другим богом и Стереотипом: только чтобы спросить цены, сам актор не меняется. */
export function withPatron(actor, { god, stereotype }) {
  const system = Object.create(actor.system, { patronGod: { value: god }, patronStereotype: { value: stereotype } });
  return Object.create(actor, { system: { value: system } });
}

/** Сколько опыта вернёт смена бога и Стереотипа (стр. 23), минус — сколько придётся доплатить. */
export const patronRefund = (actor, pick, as = withPatron(actor, pick)) => refundOf(actor, withRulesCache(() => advanceCostUpdates(as)));

/** Разница между ценами на листе и пересчитанными. */
function refundOf(actor, { system, items }) {
  const num = v => Number(v) || 0;
  let refund = 0;
  for (const [path, next] of Object.entries(system)) {
    const [, scope, key] = path.split(".");
    const old = actor.system[scope][key];
    refund += scope === "groupSkills"
      ? old.reduce((sum, e, i) => sum + num(e.cost) - num(next[i].cost), 0)
      : num(old.cost) - num(next);
  }
  for (const u of items) refund += num(actor.items.find(i => i.id === u._id).system.cost) - num(u["system.cost"]);
  return refund;
}

/**
 * Смена склонностей → полный пересчёт цен (recalcAllAdvanceCosts, стр. 24). Ушла
 * только Склонность Пути Изгоя — цены остаются: книга пересчёт отменяет.
 */
export async function setAptitudes(actor, list, outcastKey) {
  const { flag, keepsPrices } = outcastAfter(actor, list, outcastKey);
  await actor.update({ "system.aptitudes": list, ...(flag && { [`flags.warhammer-dbc.${OUTCAST_FLAG}`]: flag }) });
  if (!keepsPrices) await recalcAllAdvanceCosts(actor);
}

// ── Записи Групп Навыков ────────────────────────────────────────────────────

async function writeEntries(actor, group, entries) {
  await actor.update({ [`system.groupSkills.${group}`]: entries });
}

/** Правка одной записи. Ранг тянет за собой авто-цену, остальные поля — нет. */
export async function setGroupEntryField(actor, group, index, field, value) {
  const entries = foundry.utils.deepClone(actor.system.groupSkills?.[group] ?? []);
  const entry   = entries[index];
  if (entry) {
    if (field === "rank") {
      // Только для псайкеров (core-12-m п.4): FL (Warp, Daemons and Psykers).
      const psy = psykerOnlyBlock(actor, { group, specKey: entry.specKey, rank: value });
      if (psy) { ui.notifications?.warn(psy); return false; }
      const newCost = skillCumCost(actor, GROUP_SKILLS_DEF[group], value, entry.char, entry.grantedRank || "untrained", group, entry.specialty, null, entry.aptitudes);
      // Нехватка опыта — вопрос (стр. 23); отказ оставляет запись как была.
      const targetKey = trainingTargetKey({ kind: "group", key: group, specialty: entry.specialty });
      const finalCost = await confirmXpSpendTrained(actor, targetKey, newCost, Number(entry.cost) || 0,
        entry.specialty || GROUP_SKILLS_DEF[group]?.label || group);
      if (finalCost === null) return false;
      entry.rank = value;
      entry.cost = finalCost;
      // Цену поставила эта ветка, а не ГМ (wdbc-rcr9) — см. recalcAllAdvanceCosts.
      entry.costManual = false;
    } else if (field === "cost") {
      entry.cost = parseInt(value) || 0;
      entry.costManual = true;
    } else if (field === "mod") {
      // Постоянный модификатор специализации (wdbc-q4wb): число, а не строка —
      // иначе Итог склеился бы текстом при пересчёте (rules/character.mjs).
      entry.mod = parseInt(value) || 0;
    } else {
      entry[field] = value;
    }
  }
  await writeEntries(actor, group, entries);
  return true;
}

export async function renameGroupEntry(actor, group, index, name) {
  await setGroupEntryField(actor, group, index, "specialty", name);
}

export async function removeGroupEntry(actor, group, index) {
  const entries = foundry.utils.deepClone(actor.system.groupSkills?.[group] ?? []);
  entries.splice(index, 1);
  await writeEntries(actor, group, entries);
}

/** Переименование специализации: свободный ввод, пустая строка = отмена. */
export function showRenameDialog(currentName) {
  return new Promise(resolve => {
    let resolved = false;
    const d = new Dialog({
      title: "Переименовать специализацию",
      content: `<form style="padding:8px 4px;">
        <input type="text" id="rename-input" value="${currentName}"
          style="width:100%;padding:4px 6px;background:var(--wh-input-bg,#ccc8bc);
                 border:1px solid var(--wh-border,#7a5c2e);font-family:inherit;
                 font-size:1em;box-sizing:border-box;" autocomplete="off"/>
      </form>`,
      buttons: {
        ok: {
          icon: '<i class="fas fa-check"></i>', label: "Сохранить",
          callback: html => {
            if (!resolved) {
              resolved = true;
              resolve(html.find("#rename-input").val().trim() || null);
            }
          }
        },
        cancel: {
          icon: '<i class="fas fa-times"></i>', label: "Отмена",
          callback: () => { if (!resolved) { resolved = true; resolve(null); } }
        }
      },
      default: "ok",
      render: html => {
        setTimeout(() => {
          const inp = html.find("#rename-input")[0];
          if (inp) { inp.focus(); inp.select(); }
        }, 50);
        html.find("#rename-input").on("keydown", ev => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            if (!resolved) {
              resolved = true;
              const val = html.find("#rename-input").val().trim();
              d.close(); resolve(val || null);
            }
          }
        });
      },
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["dialog","wh-rename-dialog"], width: 360 });
    d.render(true);
  });
}

// ── Таланты в Развитии ──────────────────────────────────────────────────────

function advTalentsOf(actor) {
  const v = actor.system.advanceTalents;
  if (Array.isArray(v)) return foundry.utils.deepClone(v);
  if (v && typeof v === "object") return Object.values(v);
  return [];
}

export async function addAdvTalent(actor) {
  const arr = advTalentsOf(actor);
  arr.push({ name: "", cost: 0 });
  await actor.update({ "system.advanceTalents": arr });
}

export async function removeAdvTalent(actor, index) {
  const arr = advTalentsOf(actor);
  arr.splice(index, 1);
  await actor.update({ "system.advanceTalents": arr });
}

/**
 * Удаление КУПЛЕННОГО таланта-предмета прямо из «Развития» (возврат опыта
 * происходит сам: actor.mjs суммирует system.cost предметов-талантов).
 */
export async function removePurchasedTalent(actor, itemId) {
  const item = actor.items.get(itemId);
  if (!item) return;
  const ok = await Dialog.confirm({
    title: "Удалить талант",
    content: `<p>Удалить <b>${esc(item.name)}</b> с листа? Потраченный опыт (${parseInt(item.system?.cost) || 0}) вернётся.</p>`
  });
  if (ok) await item.delete();
}

/**
 * Панель Навыков должна быть высотой строго как соседняя панель Характеристик
 * (стр. 24), со своим скроллбаром внутри — CSS Grid тут бессилен: авто-высота
 * строки берёт БОЛЬШИЙ max-content среди колонок, а `overflow: auto` на
 * скроллящемся потомке этот вклад не срезает (сам список навыков всегда
 * длиннее списка характеристик, и грид под него растягивает всю строку).
 * Единственный надёжный способ — измерить реальную высоту Характеристик и
 * проставить её Навыкам инлайн-стилем; при 0 (вкладка ещё display:none)
 * не трогаем — измерять нечего, пересчитается при следующем показе вкладки.
 *
 * Инлайн-высота ставится на ВНУТРЕННИЙ .skills-advance-scroll, не на саму
 * .advance-skills-edit (wdbc-inos): та несёт data-collapse-key и должна уметь
 * сжаться до заголовка универсальным механизмом сворачивания (wdbc-bk4f,
 * actor-sheet.mjs::onPanelCollapse — прячет всё ПОСЛЕ .panel-title через
 * display:none!important, styles/base/common.css). Высота на самой панели
 * это display:none у детей игнорировала — заголовок сжимался, а под ним
 * оставалась пустая область прежней высоты. У соседней .advance-chars-edit
 * инлайн-высоты на себе никогда не было — оттого её сворачивание всегда
 * работало как надо.
 */
export function syncAdvanceColumnHeight(root) {
  const chars  = root?.querySelector?.(".advance-chars-edit");
  const scroll = root?.querySelector?.(".advance-skills-edit .skills-advance-scroll");
  if (!chars || !scroll) return;
  const h = chars.getBoundingClientRect().height;
  if (h > 0) scroll.style.height = `${h}px`;
}

export function activateAdvanceListeners(html, actor, { addGroupSkill, pickTalent, jq = globalThis.$ } = {}) {
  // ── Бесчестие за опыт (стр. 437, core-10 п.2; вёрстка строки — роль UI) ───
  // Контракт шаблона: [data-action="infamy-buy"] и [data-action="infamy-refund"].
  html.find('[data-action="infamy-buy"]').click(async ev => {
    ev.preventDefault();
    await buyInfamy(actor);
  });
  html.find('[data-action="infamy-refund"]').click(async ev => {
    ev.preventDefault();
    await refundInfamy(actor);
  });

  // ── Характеристики: значение, уровень улучшения и цена ────────────────────
  html.find(".char-input").change(ev => {
    const el = ev.currentTarget;
    actor.update({
      [`system.characteristics.${el.dataset.char}.${el.dataset.field}`]: parseInt(el.value) || 0
    });
  });
  html.find(".char-improvement-select").change(async ev => {
    const el = ev.currentTarget;
    const charKey = el.dataset.char;
    if (!(await setCharImprovement(actor, charKey, el.value)))
      el.value = actor.system.characteristics?.[charKey]?.improvement || "none";
  });
  html.find(".char-cost-input").change(ev => {
    const el = ev.currentTarget;
    actor.update({
      [`system.characteristics.${el.dataset.char}.cost`]: parseInt(el.value) || 0,
      [`system.characteristics.${el.dataset.char}.costManual`]: true
    });
  });

  // Цена психосилы и техночуда: поле есть и здесь, и на вкладках «ПСИ»/«ТЕХНО»,
  // а сумма из них уходит в «Потрачено» на этой вкладке — потому обработчик один.
  html.find(".psy-cost-input, .tech-cost-input").on("change", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) item.update({ "system.cost": parseInt(ev.currentTarget.value) || 0 });
  });

  // Вернуть книжную цену психосилы/техночуда из компендиума (wdbc-2b61) — та же
  // логика поиска источника, что у пакетной миграции (migrations/tech-power-
  // costs.mjs::costFromCompendium: сперва по _stats.compendiumSource, потом по
  // имени), только по клику на один предмет, а не оптом на всех акторов.
  html.find(".psy-cost-reset, .tech-cost-reset").on("click", async ev => {
    ev.preventDefault();
    const el   = ev.currentTarget;
    const item = actor.items.get(el.dataset.itemId);
    if (!item) return;
    const packKey = item.type === "techPower"
      ? "warhammer-dbc.tech-powers" : "warhammer-dbc.psychic-powers";
    const pack = game.packs?.get(packKey);
    const docs = pack ? await pack.getDocuments() : [];
    const byUuid = new Map(docs.map(d => [d.uuid, d]));
    const byName = new Map(docs.map(d => [d.name, d]));
    const cost = costFromCompendium(item, byUuid, byName);
    if (cost === null) {
      ui.notifications.warn(`«${item.name}»: книжная цена не найдена в компендиуме.`);
      return;
    }
    await item.update({ "system.cost": cost });
  });

  // ── Навыки: ранг и цена ───────────────────────────────────────────────────
  html.find(".skill-rank-select").change(async ev => {
    const el = ev.currentTarget;
    const key = el.dataset.skill;
    if (!(await setSkillRank(actor, key, el.value)))
      el.value = actor.system.skills?.[key]?.rank || "untrained";
  });
  html.find(".skill-cost-input").change(ev => {
    const el = ev.currentTarget;
    actor.update({
      [`system.skills.${el.dataset.skill}.cost`]: parseInt(el.value) || 0,
      [`system.skills.${el.dataset.skill}.costManual`]: true
    });
  });

  // Вернуть авто-цену Характеристике / Навыку / записи Группового Навыка
  // (wdbc-rcr9). Без этой кнопки ручная правка была бы ловушкой: снять
  // пометку «вписано руками» иначе нечем, и строка навсегда выпадала бы из
  // пересчёта по Склонностям. Как у Талантов (.advtal-cost-reset), кнопка не
  // просто снимает флаг, а сразу же ставит посчитанное число — иначе игрок
  // видел бы старую цену до ближайшей смены Склонности.
  html.find(".adv-cost-reset").click(async ev => {
    ev.preventDefault();
    const { scope, key, index } = ev.currentTarget.dataset;
    if (scope === "char") {
      const c = actor.system.characteristics?.[key] || {};
      await actor.update({
        [`system.characteristics.${key}.costManual`]: false,
        [`system.characteristics.${key}.cost`]:
          charImpCost(actor, key, c.improvement || "none", c.grantedImp || "none")
      });
    } else if (scope === "skill") {
      const sk = actor.system.skills?.[key] || {};
      await actor.update({
        [`system.skills.${key}.costManual`]: false,
        [`system.skills.${key}.cost`]: (sk.rank && sk.rank !== "untrained")
          ? skillCumCost(actor, SKILLS_DEF[key], sk.rank, null, sk.grantedRank || "untrained", null, "", key)
          : 0
      });
    } else if (scope === "group") {
      const entries = foundry.utils.deepClone(actor.system.groupSkills?.[key] ?? []);
      const e = entries[parseInt(index)];
      if (!e) return;
      e.costManual = false;
      e.cost = (e.rank && e.rank !== "untrained")
        ? skillCumCost(actor, GROUP_SKILLS_DEF[key], e.rank, e.char, e.grantedRank || "untrained", key, e.specialty, null, e.aptitudes)
        : 0;
      await actor.update({ [`system.groupSkills.${key}`]: entries });
    }
  });

  // ── Ручная пометка «выдано архетипом» (★) ────────────────────────────────
  // Мастер выдаёт бесплатное автоматически (grantedRank/grantedImp), но то,
  // что вписано руками, считалось купленным: обнулённая цена возвращалась при
  // следующей смене ранга. Кнопка ★ фиксирует текущий уровень как бесплатный.
  html.find(".grant-toggle[data-char]").click(ev => {
    ev.preventDefault();
    const charKey = ev.currentTarget.dataset.char;
    const c   = actor.system.characteristics?.[charKey] || {};
    const imp = c.improvement || "none";
    const on  = (c.grantedImp || "none") !== "none";
    const nextGranted = on ? "none" : imp;
    if (!on && imp === "none")
      return ui.notifications.warn("Сначала выберите уровень улучшения, потом помечайте его как выданный.");
    actor.update({
      [`system.characteristics.${charKey}.grantedImp`]: nextGranted,
      [`system.characteristics.${charKey}.cost`]: charImpCost(actor, charKey, imp, nextGranted),
      [`system.characteristics.${charKey}.costManual`]: false
    });
  });

  html.find(".grant-toggle[data-skill]").click(ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.skill;
    const sk  = actor.system.skills?.[key] || {};
    const rank = sk.rank || "untrained";
    const on   = (sk.grantedRank || "untrained") !== "untrained";
    const nextGranted = on ? "untrained" : rank;
    if (!on && rank === "untrained")
      return ui.notifications.warn("Сначала выберите ранг навыка, потом помечайте его как выданный.");
    actor.update({
      [`system.skills.${key}.grantedRank`]: nextGranted,
      [`system.skills.${key}.cost`]: skillCumCost(actor, SKILLS_DEF[key], rank, null, nextGranted, null, "", key),
      [`system.skills.${key}.costManual`]: false
    });
  });

  // ★ у таланта-предмета: «выдан архетипом» ↔ «куплен за опыт».
  html.find(".grant-toggle[data-talent]").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.talent);
    if (!item) return;
    const cost = parseInt(item.system?.cost) || 0;
    const on   = !!item.system?.granted || (cost === 0 && !item.system?.purchased);
    if (on) {
      // Снимаем ★ → талант считается купленным, цена по склонностям (стр. 23-24).
      const apts = charAptitudeSet(actor.system.aptitudes);
      const a = item.system.aptSource
        ? resolveTalentAptitudes(item.name, item.system.aptitudes || [], item.system.aptSource,
            { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF })
        : (item.system.aptitudes || []);
      // costManual снимается вместе с ★: обе ветки ставят цену сами, и оставить
      // талант помеченным «цена вручную» значило бы навсегда исключить его из
      // пересчёта по Склонностям — с числом, которое ГМ руками не вписывал.
      const boughtCost = talentCostXP(item.system.tier, a, apts, talentCategory(actor, item.name),
        { name: item.name, patron: actor.system.patronGod, actor, specialization: item.system.specialization });
      const finalCost = await confirmXpSpendTrained(actor, trainingTargetKey({ kind: "talent", key: item.name }),
        boughtCost, 0, item.name);
      if (finalCost === null) return;
      await item.update({
        "system.granted": false, "system.purchased": true, "system.costManual": false,
        "system.cost": finalCost
      });
    } else {
      await item.update({ "system.granted": true, "system.purchased": false,
                          "system.costManual": false, "system.cost": 0 });
    }
  });

  // Ручная цена таланта-предмета (wdbc-cct): не все Таланты редактируются на
  // «Способностях» (там только выданные генерацией отмечаются ★, число не
  // тронуть), а старый ручной список advanceTalents — отдельные строки без
  // связи с реальным предметом. Здесь — то же поле system.cost, что считает
  // авто-цена, просто со взведённым costManual, чтобы setAptitudes его
  // больше не перезаписывал при смене Склонностей.
  html.find(".advtal-cost-input").on("change", async ev => {
    const id = ev.currentTarget.dataset.talent;
    const item = actor.items.get(id);
    if (!item) return;
    const value = Math.max(0, parseInt(ev.currentTarget.value) || 0);
    await item.update({ "system.cost": value, "system.costManual": true });
  });

  // Вернуть авто-цену по Склонностям — снимает ручную правку и сразу же
  // пересчитывает, а не просто снимает флаг до следующей смены Склонности.
  html.find(".advtal-cost-reset").click(async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.talent);
    if (!item) return;
    const apts = aptitudesForStep(actor, charAptitudeSet(actor.system.aptitudes), stepId("talent", item.id));
    const a = item.system.aptSource
      ? resolveTalentAptitudes(item.name, item.system.aptitudes || [], item.system.aptSource,
          { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF })
      : (item.system.aptitudes || []);
    await item.update({
      "system.costManual": false,
      "system.cost": talentCostXP(item.system.tier, a, apts, talentCategory(actor, item.name),
        { name: item.name, patron: actor.system.patronGod, actor, specialization: item.system.specialization })
    });
  });

  html.find(".grant-toggle[data-group]").click(ev => {
    ev.preventDefault();
    const el      = ev.currentTarget;
    const gk      = el.dataset.group;
    const idx     = parseInt(el.dataset.index);
    const entries = foundry.utils.deepClone(actor.system.groupSkills?.[gk] ?? []);
    const e = entries[idx]; if (!e) return;
    const rank = e.rank || "untrained";
    const on   = (e.grantedRank || "untrained") !== "untrained";
    if (!on && rank === "untrained")
      return ui.notifications.warn("Сначала выберите ранг навыка, потом помечайте его как выданный.");
    e.grantedRank = on ? "untrained" : rank;
    e.cost = skillCumCost(actor, GROUP_SKILLS_DEF[gk], rank, e.char, e.grantedRank, gk, e.specialty, null, e.aptitudes);
    e.costManual = false;
    actor.update({ [`system.groupSkills.${gk}`]: entries });
  });

  html.find(".add-group-skill").click(ev => {
    ev.preventDefault(); ev.stopPropagation();
    addGroupSkill(ev.currentTarget.dataset.group);
  });

  const entryField = field => async ev => {
    const el = ev.currentTarget;
    const done = await setGroupEntryField(actor, el.dataset.group, parseInt(el.dataset.index), field, el.value);
    // Отказ при нехватке опыта: возвращаем в списке прежний ранг.
    if (done === false && field === "rank") {
      el.value = actor.system.groupSkills?.[el.dataset.group]?.[parseInt(el.dataset.index)]?.rank || "untrained";
    }
  };
  html.find(".group-skill-rank-select").change(entryField("rank"));
  html.find(".group-skill-cost-input").change(entryField("cost"));
  html.find(".group-skill-char-select").change(entryField("char"));
  // Поле «Модификатор» у специализации живёт на вкладке ПОКАЗАТЕЛИ, а не на
  // РАЗВИТИИ, — но пишется тем же путём (групповые Навыки хранятся списком, и
  // обычная отправка формы по name их не берёт), поэтому слушатель здесь же.
  // html — корень всего листа, не одной вкладки, так что find его находит.
  html.find(".group-skill-mod-input").change(entryField("mod"));

  html.find(".group-skill-entry-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const group = ev.currentTarget.dataset.group;
    const idx   = parseInt(ev.currentTarget.dataset.index);
    openContextMenu(ev, [
      {
        cls: "wh-ctx-rename",
        label: "✏️ Переименовать",
        onClick: () => {
          const current = (actor.system.groupSkills?.[group] ?? [])[idx]?.specialty ?? "";
          showRenameDialog(current).then(newName => {
            if (!newName || newName === current) return;
            renameGroupEntry(actor, group, idx, newName);
          });
        }
      },
      {
        cls: "wh-ctx-delete",
        label: "🗑️ Удалить",
        onClick: () => removeGroupEntry(actor, group, idx)
      }
    ], jq);
  });
  html.find(".skills-advance-scroll").on("scroll", () => closeContextMenus(jq));

  html.find(".apt-char-add-btn").click(async ev => {
    ev.preventDefault();
    await addAptitude(actor);
  });
  html.find(".apt-char-remove").click(async ev => {
    ev.preventDefault();
    await removeAptitude(actor, parseInt(ev.currentTarget.dataset.index));
  });
  html.find(".apt-char-select").on("change", async () => {
    const arr = [];
    html.find(".apt-char-select").each((_, el) => arr.push(el.value));
    // Склонности не повторяются: повтор тихо сжал бы набор. Старый повтор,
    // уже лежащий в списке, смене других строк не мешает — отказ только если
    // число РАЗНЫХ Склонностей уменьшилось.
    if (new Set(arr).size < new Set(aptitudesOf(actor)).size) {
      ui.notifications?.warn("Эта Склонность у персонажа уже есть — выбери другую.");
      actor.sheet?.render?.(false);
      return;
    }
    await setAptitudes(actor, arr);
  });

  // ＋ — покупка из списка, как на «Способностях»; ПКМ — своя строка с ценой.
  html.find(".advtal-add-btn").click(ev => {
    ev.preventDefault();
    return pickTalent();
  });
  html.find(".advtal-add-btn").on("contextmenu", async ev => {
    ev.preventDefault();
    await addAdvTalent(actor);
  });
  html.find(".advtal-remove").click(async ev => {
    ev.preventDefault();
    await removeAdvTalent(actor, parseInt(ev.currentTarget.dataset.index));
  });
  html.find(".advtal-item-remove").click(async ev => {
    ev.preventDefault();
    await removePurchasedTalent(actor, ev.currentTarget.dataset.itemId);
  });
  html.find(".advtal-input").on("change", async () => {
    const arr = [];
    html.find(".advtal-input").each((_, el) => {
      const i = parseInt(el.dataset.index);
      if (!arr[i]) arr[i] = { name: "", cost: 0 };
      if (el.dataset.field === "cost") arr[i].cost = parseInt(el.value) || 0;
      else                             arr[i].name = el.value;
    });
    await actor.update({ "system.advanceTalents": arr });
  });

  syncAdvanceColumnHeight(html[0] ?? html);
}

/** Купить 1 Бесчестие за 100 xp (стр. 437). false — отказ. */
export async function buyInfamy(actor) {
  const gate = infamyBuyGate(actor);
  if (!gate.ok) { ui.notifications?.warn(`${actor.name}: Бесчестие за опыт — ${gate.reason}.`); return false; }
  await actor.update(infamyBuyUpdate(actor));
  return true;
}

/** Вернуть последнюю покупку Бесчестия (ошибся кнопкой). false — возвращать нечего. */
export async function refundInfamy(actor) {
  const upd = infamyRefundUpdate(actor);
  if (!upd) return false;
  await actor.update(upd);
  return true;
}
