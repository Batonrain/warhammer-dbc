// module/combat/capability-cost.mjs
// ════════════════════════════════════════════════════════════════════════
//  Цена в пуле у записи Конструктора kind:"capability" (wdbc-1dc8, стр. 438
//  и далее — десятки способностей текста «стоит Очко Бесчестия/Судьбы/Боли»
//  без общего механизма списания). Кнопка — тот же образец, что .ae-spend-btn
//  (module/combat/action-economy.mjs, wdbc-qjnk): disabled+title ДО клика,
//  а не тост после.
//
//  Storage: «Бесчестие»/«Судьба»/«Боль» — ТРИ РАЗНЫХ ТЕРМИНА одного и того же
//  хранимого поля (module/helpers/utils.mjs::fateTerm выбирает подпись по расе/
//  мировоззрению актора, а не заводит три отдельных пула):
//    system.fate.{value,max}           — Судьба (Империум) / Бесчестие (Хаосит,
//                                         но НЕ Демон-Принц) / Боль (Друкхари,
//                                         module/sheets/tabs/pain.mjs).
//    system.dp.ip + Inf.b (расчётный максимум) — Демон-Принц (тот же путь,
//    что actor-sheet.mjs::_infamyPath/_infamyMax и apps/hud.mjs::fate).
//  cost.pool — для этих трёх не адрес хранения, а АВТОРСКАЯ подпись (что
//  говорит книга у конкретной способности): три ключа делят одно поле актора.
//
//  ЧЕТВЁРТЫЙ ПУЛ УСТРОЕН ИНАЧЕ (wdbc-m7we). "action" — Очки Действия, и это
//  настоящее другое хранилище (system.actionPoints.value), а не ещё одна
//  подпись к тому же полю. Заведён потому, что самая частая форма способности
//  без читателя — «Полудействие: сделать X» (113 таких подписей в реестре), и
//  сказать про эту цену ДАННЫМИ было нечем: автор писал её текстом, игрок
//  тратил действие по памяти. Счёт и гейт переиспользуют существующий API
//  экономики действий (combat/action-economy.mjs), а не заводят второй счёт —
//  в том числе его правило «вне Encounter экономика не проверяется вовсе».
//
//  ⚙ И ⚡ (за столом 05.12, кандидат №1 разведки Аудита) — тоже свои хранилища:
//  system.cognition.value (Когнитивность) и system.energy.value (Энергия,
//  Катушка). Импланты и Техночудеса пишут цену кнопки ими («за 1⚙ включить…»).
//  ⚙ — строго «хватает или нет». ⚡ — по правилу стр. 367 (rules/tech-process.mjs
//  ::energyShortfall): «вместо траты 1 ⚡ получить 1 Усталости» — нехватку игрок
//  может добрать Усталостью, с его согласия (окно «Да/Нет», как при активации
//  Техночуда в sheets/tabs/tech.mjs).
// ════════════════════════════════════════════════════════════════════════

import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { canSpendActionPoints, spendActionPoints } from "./action-economy.mjs";
import { actorInfamyMax } from "../apps/infamy-points.mjs";
import { KNOWN_RESOURCE_POOLS, RESOURCE_COST_PREFIX, resourceKeyOfCost, resourceAmountLabel } from "../rules/resource-pools.mjs";
import { resourceCostGate, spendResource } from "../apps/resource-pools.mjs";
import { inPariahVoid } from "../rules/null-zones.mjs";
import { cruelSunBlocksFate } from "../rules/cruel-sun.mjs";
import { energyShortfall } from "../rules/tech-process.mjs";

/** label — пункт выпадающего списка в Конструкторе; genitive — для «N Очков <genitive>» на листе. */
export const CAPABILITY_COST_POOLS = {
  infamy: { label: "Очки Бесчестия",  genitive: "Бесчестия" },
  fate:   { label: "Очки Судьбы",     genitive: "Судьбы" },
  pain:   { label: "Очки Боли",       genitive: "Боли" },
  // Единственный пул со своим хранилищем — см. шапку файла. Подпись «ОД», а не
  // «Очки Действия»: за столом их называют так, и в ячейку панели длинное имя
  // не влезает.
  action: { label: "Очки Действия (ОД)", genitive: "Действия", short: "ОД",
            storage: "system.actionPoints.value" },
  cognition: { label: "⚙ Когнитивность", genitive: "Когнитивности", short: "⚙",
               storage: "system.cognition.value" },
  energy:    { label: "⚡ Энергия", genitive: "Энергии", short: "⚡",
               storage: "system.energy.value" }
};
// ПЯТЫЙ ВИД — пулы ресурсов элитных архетипов (rules/resource-pools.mjs):
// «res:<ключ>» — у каждого своё хранилище system.resourcePools.<ключ>, свой
// максимум от Стадий Пакта и свой лимит траты за Раунд. В списке Конструктора —
// пулы книги; запись с другим ключом тоже работает, если у актора есть такой пул.
for (const [key, meta] of Object.entries(KNOWN_RESOURCE_POOLS)) {
  CAPABILITY_COST_POOLS[`${RESOURCE_COST_PREFIX}${key}`] = { label: `${meta.label} (пул архетипа)`, genitive: meta.genitive, resource: key };
}

/** Цена берётся из экономики действий, а не из общего поля Судьбы/Бесчестия. */
const isActionPool = cost => cost?.pool === "action";
/** ⚙/⚡ — свои поля актора (см. шапку). */
const techPoolOf = cost => (cost?.pool === "cognition" || cost?.pool === "energy") ? cost.pool : "";
const techPoolHave = (actor, pool) => Math.max(0, Number(actor?.system?.[pool]?.value) || 0);

/** «1 Очко Бесчестия» / «2 Очка Судьбы» / «5 Очков Боли» — родительный падеж числительного. */
function amountWord(n) {
  n = Math.abs(n) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return "Очков";
  if (n1 === 1) return "Очко";
  if (n1 >= 2 && n1 <= 4) return "Очка";
  return "Очков";
}

/** Человекочитаемая цена — для описания записи в Конструкторе и подсказки кнопки. */
export function capabilityCostLabel(cost) {
  if (!cost?.pool) return "";
  const amount = Math.max(1, Number(cost.amount) || 1);
  if (isActionPool(cost)) return `${amount} ${CAPABILITY_COST_POOLS.action.short}`;
  if (techPoolOf(cost)) return `${amount}${CAPABILITY_COST_POOLS[cost.pool].short}`;
  const resKey = resourceKeyOfCost(cost.pool);
  if (resKey) return resourceAmountLabel(resKey, amount);
  const genitive = CAPABILITY_COST_POOLS[cost.pool]?.genitive || cost.pool;
  return `${amount} ${amountWord(amount)} ${genitive}`;
}

/**
 * Текущее значение/максимум пула актора — тот же путь, что apps/hud.mjs::fate
 * и actor-sheet.mjs::_infamyPath/_infamyMax (Демон-Принц — dp.ip/Inf.b, все
 * остальные — fate.value/fate.max). Один общий пул на актора, cost.pool сам
 * по себе на выбор хранилища не влияет — см. заголовок файла.
 */
export function capabilityPoolValue(actor) {
  const sys = actor?.system ?? {};
  return Math.max(0, actor?.type === "demonPrince" ? (Number(sys.dp?.ip) || 0) : (Number(sys.fate?.value) || 0));
}
// Максимум берётся из того же геттера, что у листа/HUD/восполнения пула: у Хаосита
// он включает сдвиг system.infamyMaxMod (Наследник, Эльданар, Избранный Судьбой) —
// голый Inf.b занижал его в карточке траты (task-4e9e).
export function capabilityPoolMax(actor) {
  return actorInfamyMax(actor);
}

/** {disabled, title} для кнопки списания — гейт виден ДО клика (wdbc-qjnk, apSpendGate). */
export function capabilityCostGate(actor, cost) {
  if (!cost?.pool) return { disabled: false, title: "" };
  const amount = Math.max(1, Number(cost.amount) || 1);
  const resKey = resourceKeyOfCost(cost.pool);
  if (resKey) return resourceCostGate(actor, resKey, amount);
  const tech = techPoolOf(cost);
  if (tech) {
    const have = techPoolHave(actor, tech);
    if (have >= amount) return { disabled: false, title: "" };
    // ⚡: нехватка добирается Усталостью (стр. 367) — кнопка доступна, подсказка честная.
    if (tech === "energy") return { disabled: false, title: `Энергии ${have} из ${amount} — нехватку можно добрать Усталостью (+${amount - have})` };
    return { disabled: true, title: `Не хватает: нужно ${capabilityCostLabel(cost)}, есть ${have}⚙` };
  }
  if (isActionPool(cost)) {
    // Спрашиваем экономику действий, а не своё представление о ней: там же
    // живёт правило «вне Encounter не проверяем» и учёт Калечащего.
    const ok = canSpendActionPoints(actor, amount);
    const have = Number(actor?.system?.actionPoints?.value) || 0;
    return { disabled: !ok, title: ok ? "" : `Не хватает: нужно ${capabilityCostLabel(cost)}, есть ${have}` };
  }
  // Пустота Парии (rules/null-zones.mjs): «не могут использовать Очки Бесчестия
  // или Очки Судьбы» — тот же запрет, что у apps/infamy-points.mjs, и для цены
  // способности (597-r3). Боль Друкхари — не Судьба, её Пустота не гасит.
  if ((cost.pool === "infamy" || cost.pool === "fate") && inPariahVoid(actor))
    return { disabled: true, title: "В Пустоте Парии нельзя тратить Очки Бесчестия/Судьбы" };
  // Жестокое Солнце (core стр. 243): верящие в Императора, видящие его, «не могут использовать Очки Судьбы».
  if ((cost.pool === "infamy" || cost.pool === "fate") && cruelSunBlocksFate(actor))
    return { disabled: true, title: "Под Жестоким Солнцем нельзя тратить Очки Судьбы" };
  const have = capabilityPoolValue(actor);
  const ok = have >= amount;
  return {
    disabled: !ok,
    title: ok ? "" : `Не хватает: нужно ${capabilityCostLabel(cost)}, есть ${have}`
  };
}

/**
 * Списать цену возможности и запостить карточку в чат. Возвращает false, если
 * в пуле не хватило (ничего не списано) — тот же контракт, что spendActionPoints.
 */
export async function spendCapabilityCost(actor, cost, label) {
  if (!cost?.pool) return true;
  const gate = capabilityCostGate(actor, cost);
  if (gate.disabled) {
    ui.notifications.warn(`⚠️ ${gate.title}`);
    return false;
  }
  const amount = Math.max(1, Number(cost.amount) || 1);
  const resKey = resourceKeyOfCost(cost.pool);
  if (resKey) return !!(await spendResource(actor, resKey, amount, { label: label || "Возможность" }));
  const tech = techPoolOf(cost);
  if (tech) return spendTechPool(actor, tech, amount, cost, label);
  if (isActionPool(cost)) {
    // Списывает сама экономика действий — она же ведёт учёт физических
    // действий и Калечащего, дублировать её вычитанием поля нельзя.
    const before = Number(actor?.system?.actionPoints?.value) || 0;
    if (!(await spendActionPoints(actor, amount))) return false;
    await postTestCard(actor, {
      icon: rollIcon("bolt", "#c98bff"), title: `${esc(label || "Возможность")} — ${esc(actor.name)}`,
      lines: [`<div class="roll-threshold">Потрачено: <b>${capabilityCostLabel(cost)}</b>. Осталось: <b>${Math.max(0, before - amount)}</b>.</div>`]
    }, { sound: false });
    return true;
  }
  const path = actor.type === "demonPrince" ? "system.dp.ip" : "system.fate.value";
  const have = capabilityPoolValue(actor);
  await actor.update({ [path]: have - amount });
  await postTestCard(actor, {
    icon: rollIcon("bolt", "#c98bff"), title: `${esc(label || "Возможность")} — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Потрачено: <b>${capabilityCostLabel(cost)}</b>. Осталось: <b>${have - amount}</b> / ${capabilityPoolMax(actor)}.</div>`]
  }, { sound: false });
  return true;
}

/**
 * ⚙/⚡ за кнопку. ⚡ с нехваткой — окно «добрать Усталостью?» (стр. 367); отказ —
 * ничего не списано, false. Карточка в чат — как у остальных пулов.
 */
async function spendTechPool(actor, pool, amount, cost, label) {
  const have = techPoolHave(actor, pool);
  const upd = {};
  let fatigueRes = null;
  if (pool === "energy") {
    const pay = energyShortfall(have, amount);
    if (pay.fatigue > 0) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: `${label || "Возможность"}: не хватает Энергии` },
        content: `<p>Нужно <b>${amount}</b> ⚡, в Катушке <b>${have}</b>. Доплатить Усталостью: <b>+${pay.fatigue}</b>?</p>`,
        yes: { label: `Доплатить Усталостью (+${pay.fatigue})` }, no: { label: "Отмена" },
        rejectClose: false
      });
      if (!ok) return false;
      const { fatigueChangeFields } = await import("../sheets/tabs/conditions.mjs");
      fatigueRes = fatigueChangeFields(actor, (Number(actor.system.fatigue?.value) || 0) + pay.fatigue);
      Object.assign(upd, fatigueRes.fields);
    }
    upd["system.energy.value"] = pay.energyAfter;
  } else {
    if (have < amount) { ui.notifications.warn(`⚠️ Не хватает: нужно ${capabilityCostLabel(cost)}, есть ${have}⚙`); return false; }
    upd["system.cognition.value"] = have - amount;
  }
  await actor.update(upd);
  if (fatigueRes) {
    const { announceFatigueChange } = await import("../sheets/tabs/conditions.mjs");
    await announceFatigueChange(actor, fatigueRes);
  }
  const after = upd[`system.${pool}.value`];
  await postTestCard(actor, {
    icon: rollIcon("bolt", "#c98bff"), title: `${esc(label || "Возможность")} — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Потрачено: <b>${capabilityCostLabel(cost)}</b>${fatigueRes ? ` (нехватка — Усталостью)` : ""}. Осталось: <b>${after}</b>${CAPABILITY_COST_POOLS[pool].short}.</div>`]
  }, { sound: false });
  return true;
}
