// module/apps/elite-buy.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Покупка Элитного архетипа — так же, как покупка Таланта: за опыт, с
//  проверкой требований и записью в журнал.
//
//  Цена берётся у самого архетипа и удваивается за каждый уже взятый: ×2 за
//  второй, ×4 за третий (rules/elite-requirements.mjs). Уплаченное пишется на
//  сам предмет (system.paidCost), а лист складывает его по предметам — так
//  снятый с листа архетип возвращает опыт сам, как это делают Таланты.
//
//  Требования проверяются перед покупкой. Основные («кто ты есть») до этого
//  места не доходят — архетип с ними не попадает в список вовсе. Прочие
//  спрашиваются: ГМ вправе разрешить исключение, поэтому окно предлагает
//  «Добавить» и «Отменить», а не запрещает.
// ════════════════════════════════════════════════════════════════════════════

import { checkEliteRequirements, eliteWho, eliteCost, eliteCostNote }
  from "../rules/elite-requirements.mjs";
import { isFatedElite, fatedEliteCost, eliteTakenForPrice, FATED_DISCOUNT } from "../rules/fated-path.mjs";
import { hasEliteDiscount, consumeEliteDiscount, TRAINING_ELITE_DISCOUNT_FLAG } from "../rules/training.mjs";
import { isAstartes } from "../rules/legacy-weapon.mjs";
import { esc } from "../helpers/utils.mjs";
import { grantEliteGear, START_ONLY_RE } from "./gear-grant.mjs";
import { cultureEliteDiscount } from "../rules/legion-culture.mjs";

/**
 * Базовая цена архетипа для этого персонажа, ещё без множителя за взятые.
 * Книга иногда называет две цены — Облитератор «4500 xp для Космодесантника,
 * 5500 xp для Человека»: тогда цена не-Космодесантника лежит в
 * system.costNonAstartes, а в system.cost — цена Космодесантника.
 */
export function eliteBaseCost(actor, doc) {
  const other = Number(doc?.system?.costNonAstartes) || 0;
  if (other > 0 && !isAstartes(actor)) return other;
  return doc?.system?.cost;
}

/**
 * Цена архетипа именно для этого персонажа, с множителем за уже взятые.
 * Предначертанный Путь (Черта Нумена, rules/fated-path.mjs): избранный —
 * базовая цена минус 1000 без множителя, и сам в множитель прочих не входит.
 *
 * Klaivex (training.mjs — курс «Искусство Инкубов», wdbc-5yafq): скидка
 * вдвое на архетип Инкуб, если курс уже завершён успешно. Только читает флаг
 * (превью цены в elite-picker.mjs вызывается многократно без покупки) — сам
 * флаг снимается в buyEliteArchetype при реальной покупке.
 */
export function eliteCostFor(actor, doc) {
  const taken = eliteTakenForPrice(actor);
  if (isFatedElite(actor, doc)) {
    return { cost: fatedEliteCost(doc?.system?.cost), taken, fated: true,
             note: `Предначертанный Путь: −${FATED_DISCOUNT}, всегда базовая цена` };
  }
  // Культура Легиона (core-11 п.4, rules/legion-culture.mjs): «–500 XP к
  // стоимости этого Элитного Архетипа» — от цены с множителем, не ниже 0.
  const culture = cultureEliteDiscount(actor, doc);
  const base = Math.max(0, eliteCost(eliteBaseCost(actor, doc), taken) - (culture?.amount || 0));
  const cultureNote = culture?.amount ? `${culture.label}: −${culture.amount} xp` : "";
  const discountLog = actor?.getFlag?.("warhammer-dbc", TRAINING_ELITE_DISCOUNT_FLAG) ?? [];
  if (hasEliteDiscount(discountLog, doc?.name)) {
    return { cost: Math.ceil(base / 2), taken, fated: false, klaivex: true,
             note: [eliteCostNote(taken), cultureNote, "Клэйвекс: курс отходил, цена вдвое дешевле"].filter(Boolean).join("; ") };
  }
  return { cost: base, taken, fated: false, culture: !!culture,
           note: [eliteCostNote(taken), cultureNote].filter(Boolean).join("; ") };
}

/** Есть ли у архетипа снаряжение «только при старте» (текст или запись Конструктора startOnly). */
export function hasStartOnlyGear(doc) {
  if (START_ONLY_RE.test(String(doc?.system?.gear ?? ""))) return true;
  const groups = doc?.flags?.["warhammer-dbc"]?.mechanics ?? [];
  return groups.some(g => (g?.entries ?? []).some(e => e?.kind === "equipment" && e.startOnly));
}

/** «Персонаж начинает игру с этим Архетипом?» — true/false; null — окно закрыли. */
async function askStartsWithArchetype(doc) {
  const res = await foundry.applications.api.DialogV2.wait({
    window: { title: doc.name },
    content: `<p>Часть снаряжения «${esc(doc.name)}» книга выдаёт только при старте с Архетипом.</p><p>Персонаж начинает игру с этим Архетипом?</p>`,
    buttons: [
      { action: "yes", label: "Да, со старта", default: true, callback: () => true },
      { action: "no", label: "Нет, берёт позже", callback: () => false }
    ],
    rejectClose: false
  });
  return res === true ? true : res === false ? false : null;
}

/**
 * Спросить, брать ли архетип с невыполненными требованиями. Возвращает true,
 * если решили брать.
 */
function confirmUnmet(doc, check) {
  const list = check.secondaryUnmet;
  return new Promise(resolve => {
    new Dialog({
      title: `${doc.name}: требования не выполнены`,
      content: `<form class="wh-elite-warn">
        <p>Персонаж не отвечает требованиям Элитного архетипа:</p>
        <ul class="elite-warn-list">${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
        ${check.manual.length
          ? `<p class="elite-warn-manual">Проверяется ГМом: ${check.manual.map(esc).join("; ")}</p>` : ""}
        <p>Взять всё равно?</p>
      </form>`,
      buttons: {
        add:    { label: "Добавить", callback: () => resolve(true) },
        cancel: { label: "Отменить", callback: () => resolve(false) }
      },
      default: "cancel",
      close: () => resolve(false)
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 460 }).render(true);
  });
}

/**
 * Взять Элитный архетип: проверить требования, списать опыт, положить предмет
 * на лист и записать трату в журнал опыта.
 *
 * @returns {Promise<Item|null>} созданный предмет либо null, если отменили
 */
export async function buyEliteArchetype(actor, doc, { force = false, reason = "" } = {}) {
  if (!actor || !doc) return null;

  const check = checkEliteRequirements(doc.system?.requirements, eliteWho(actor));
  const { cost, note, fated, klaivex } = eliteCostFor(actor, doc);
  // Избранному Предначертанного Пути сюжетные условия («проверяет ГМ»)
  // выполняются сами — окно о них не спрашивает (rules/fated-path.mjs).
  if (fated) check.manual = [];
  // «Позволяет брать… даже при недостаточных требованиях» (Гвардия Смерти и
  // её ордена — Чумной Десантник): требования не спрашиваются.
  if (cultureEliteDiscount(actor, doc)?.bypassReq) { check.warn = false; check.manual = []; }
  // force — архетип даёт сама игра (Вирус Облитератора, стадия 6): требования
  // не спрашиваются, опыт уходит в долг без вопроса («не может прокачивать
  // ничего, пока не погасит долг»).
  if (!force && check.warn && !(await confirmUnmet(doc, check))) return null;

  const s = actor.system ?? {};
  const exp = s.experience ?? {};
  const current = Number(exp.current) || 0;

  // Опыта не хватает — тоже вопрос, а не запрет: за столом бывает «в долг».
  if (!force && cost > current) {
    const ok = await Dialog.confirm({
      title: `${doc.name}: не хватает опыта`,
      content: `<p>Нужно <b>${cost}</b>${note ? ` (${esc(note)})` : ""}, свободно <b>${current}</b>. Взять всё равно?</p>`
    });
    if (!ok) return null;
  }

  // Снаряжение «только при старте с Архетипом» (core-13 п.3, вопрос 34 —
  // Сергей: «спрашивать»): Чемпион-Терминатор (броня Мк I–IV), Моритат (Power
  // Pack). Закрыли окно — покупка отменена, опыт не списан.
  let startDeclined = false;
  if (!force && hasStartOnlyGear(doc)) {
    const starts = await askStartsWithArchetype(doc);
    if (starts === null) return null;
    startDeclined = !starts;
  }

  const data = doc.toObject();
  delete data._id;
  data.system = data.system || {};
  data.system.paidCost = cost;
  if (startDeclined) foundry.utils.setProperty(data, "flags.warhammer-dbc.startGearDeclined", true);

  const [item] = await actor.createEmbeddedDocuments("Item", [data]);

  // Имя дублируется в шапку листа: по строкам смотрят и доступ к папкам
  // Талантов элитного архетипа, и Гемункул, и перевод в Орду. Первый архетип
  // идёт в основное поле, следующие — в дополнительные.
  const upd = {};
  if (!String(s.eliteArchetype || "").trim()) upd["system.eliteArchetype"] = doc.name;
  else {
    const extra = [...(actor.system?.eliteArchetypesExtra || [])];
    if (!extra.includes(doc.name)) { extra.push(doc.name); upd["system.eliteArchetypesExtra"] = extra; }
  }

  if (cost) {
    const log = Array.isArray(exp.log) ? foundry.utils.deepClone(exp.log) : [];
    log.push({ at: Date.now(), amount: -cost, kind: "spend",
               reason: `Элитный архетип «${doc.name}»${note ? ` (${note})` : ""}${reason ? ` — ${reason}` : ""}` });
    upd["system.experience.log"] = log;
  }
  if (Object.keys(upd).length) await actor.update(upd);

  // Скидка Клэйвекса — одноразовая: снять ровно ОДНУ запись за эту покупку,
  // даже если по какой-то причине их накопилось больше.
  if (klaivex) {
    try {
      const discountLog = actor.getFlag?.("warhammer-dbc", TRAINING_ELITE_DISCOUNT_FLAG) ?? [];
      const { nextList } = consumeEliteDiscount(discountLog, doc.name);
      await actor.setFlag("warhammer-dbc", TRAINING_ELITE_DISCOUNT_FLAG, nextList);
    } catch (e) { console.warn("warhammer-dbc | klaivex elite discount consume", e); }
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<p><b>Элитный архетип:</b> ${esc(doc.name)}${cost ? ` — потрачено <b>${cost}</b> опыта${note ? ` (${esc(note)})` : ""}` : ""}.</p>`
  });

  // Снаряжение архетипа — часть стартового (стр. 24): что найдётся в
  // компендиумах по имени, ложится на лист, остальное — шёпотом ГМу. Сбой
  // выдачи не отменяет уже оплаченную покупку.
  try { await grantEliteGear(actor, doc, { startDeclined }); }
  catch (err) { console.error("Warhammer DBC | снаряжение Элитного Архетипа не выдано", err); }

  return item;
}

// Снятый архетип обязан уйти и из шапки: опыт вернётся сам (лист складывает
// paidCost по предметам), а вот имя осталось бы висеть строкой и держать
// открытыми папки Талантов этого архетипа.
// Хук срабатывает у всех, кто в игре, — чистит тот, кто удалял: у него на
// актора точно есть права, а лишних одновременных правок не будет.
Hooks.on("deleteItem", async (item, _opts, userId) => {
  const actor = item?.parent;
  if (item?.type !== "eliteArchetype" || !actor?.system || userId !== game.user?.id) return;
  const upd = {};
  if (actor.system.eliteArchetype === item.name) upd["system.eliteArchetype"] = "";
  const extra = actor.system.eliteArchetypesExtra || [];
  if (extra.includes(item.name)) upd["system.eliteArchetypesExtra"] = extra.filter(n => n !== item.name);
  if (Object.keys(upd).length) await actor.update(upd);
});
