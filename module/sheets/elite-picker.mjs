// module/sheets/elite-picker.mjs
//
// Элитные архетипы (корбук 91): окно выбора и покупки за опыт, снятие с листа.
//
// Слева архетипы с ценой для этого персонажа, справа требования и то, что даёт
// выбранный. Правило отбора (rules/elite-requirements.mjs): основные требования
// — «кто ты есть», и архетип, которому персонаж по ним не подходит, в список не
// попадает вовсе. Прочие требования и требуемые Таланты только помечены
// красным: разрешить исключение вправе ГМ, поэтому покупка спрашивает
// (apps/elite-buy.mjs), а не запрещает.
//
// Своего архетипа в книге нет: последняя строка списка берёт имя и цену руками.

import { checkEliteRequirements, describeEliteReq, eliteWho } from "../rules/elite-requirements.mjs";
import { buyEliteArchetype, eliteCostFor } from "../apps/elite-buy.mjs";
import { cultureEliteDiscount } from "../rules/legion-culture.mjs";
import { hasFatedPath, fatedEliteName, fatedEliteTaken, FATED_FLAG } from "../rules/fated-path.mjs";
import { mainName, splitBiName } from "../helpers/bi-name.mjs";
import { esc } from "../helpers/utils.mjs";
import { AELDARI_RACES, RACES } from "../constants/races.mjs";
import { duoPicker, infoRows } from "./duo-picker.mjs";

/** Пак элитных архетипов: библиотека, которую ГМ правит прямо в игре. */
const ELITE_PACK = "warhammer-dbc.elite-archetypes";

// Метки рас из книги → ключи рас и субрас листа.
const RACE_LABELS = {
  "Космодесантник": ["astartes"],
  // «Человек» ключами не перечисляется — см. NOT_ASTARTES_LABEL ниже.
  // Метка «Друкхари» покрывает и субрасы — так сказано в книге.
  "Друкхари":       ["drukhari", "truebornDrukhari", "mandrake", "wrack"],
  "Друкхари Истиннорожденный": ["truebornDrukhari"],
  "Сслит":          ["sslyth"],
  "Мандрагора":     ["mandrake"],
  "Развалина":      ["wrack"]
};

/**
 * «Человек» в требованиях Элитного архетипа (книга, «Расы») — «все расы людей,
 * аблюдей, мутантов и т. п., т. е. не Космодесантник». Список рас здесь не
 * ведётся: подходит любая раса, кроме Астартес (решение владельца 03.11.2026;
 * раньше метка покрывала пять рас, и Зверолюд, Репликант, Йигори, Гарпия, Нага
 * и Сплайс не видели архетипы «Человека» вовсе).
 *
 * Исключены также эльдары (все расы AELDARI_RACES и их субрасы) и сслиты: у них
 * своя книга архетипов (решение владельца 03.11.2026). Полуэльдар: в «Книге
 * Аэльдари: Ответвления» сказано лишь «Выбор Архетипа остаётся за игроком и ГМом»
 * (обычный Архетип из эльдарского и людского), элитные «человеческие» прямо не
 * разрешены — поэтому они исключены вместе с остальными эльдарами.
 */
const NOT_ASTARTES_LABEL = "Человек";
const NOT_HUMAN_RACES = new Set(["astartes", "sslyth", ...AELDARI_RACES]);
const NOT_HUMAN_SUBRACES = new Set(AELDARI_RACES.flatMap(k => RACES[k]?.subraces ?? []));

/**
 * Подходит ли метка расы элитного архетипа расе персонажа.
 *
 * Метка расы из книги (текстовое поле system.race) — старый способ отбора, он
 * остаётся для архетипов, которым требования Конструктором ещё не заведены:
 * пустой блок основных требований пропускает всех, и без этой проверки список
 * стал бы одинаковым для человека и для Астартес.
 */
export function eliteRaceMatch(actor, entry) {
  const r = String(entry.race || "Любая");
  if (/люб/i.test(r)) return true;
  const race = actor.system.race || "";
  const sub  = actor.system.subrace || "";
  // Метка может перечислять несколько рас через запятую.
  return r.split(/[,/]/).some(part => {
    if (part.trim() === NOT_ASTARTES_LABEL) return !NOT_HUMAN_RACES.has(race) && !NOT_HUMAN_SUBRACES.has(sub);
    const keys = RACE_LABELS[part.trim()];
    if (!keys) return false;
    return keys.includes(race) || keys.includes(sub);
  });
}

/**
 * Годен ли архетип персонажу.
 *
 * Метка расы проверяется всегда, а требования Конструктора — сверх неё. Иначе
 * вышла бы ловушка: заведи Лорд-Дисcкорданту одну лишь требуемую Черту — и он
 * тут же открылся бы всем расам, потому что метка «Космодесантник» перестала бы
 * учитываться. Нужно расширить круг — метка расы правится там же, на вкладке
 * ИНФО архетипа.
 *
 * @returns {{check: object, available: boolean}}
 */
export function eliteAvailability(actor, doc) {
  const check = checkEliteRequirements(doc?.system?.requirements, eliteWho(actor));
  const raceOk = eliteRaceMatch(actor, { race: doc?.system?.race });
  // Культура Легиона «позволяет брать… даже при недостаточных требованиях»
  // (core-11 п.4: Гвардия Смерти — Чумной Десантник): в списке без оговорок.
  if (raceOk && cultureEliteDiscount(actor, doc)?.bypassReq) {
    return { check: { ...check, available: true, warn: false, primaryUnmet: [], secondaryUnmet: [], unmet: [] }, available: true };
  }
  return { check, available: raceOk && check.available };
}

// ── Окно ────────────────────────────────────────────────────────────────────

/**
 * Требования с отметками. Основные не показываются: у всех, кто попал в список,
 * они выполнены. Пока требования не заведены Конструктором, идёт строка из
 * книги: сверить её с листом нечем, но прочесть её надо.
 */
function reqsHtml({ doc, check, fated }) {
  const entries = doc.system?.requirements?.secondary || [];
  if (!entries.length) return doc.system?.req ? `${esc(doc.system.req)}<small>по книге, с листом не сверено</small>` : "";
  const bad = new Set(check.secondaryUnmet), manual = new Set(check.manual);
  return entries.map(e => describeEliteReq(e)).filter(Boolean).map(text => {
    const [tone, title] = bad.has(text) ? ["no", "Не выполнено"]
      : manual.has(text) && !fated ? ["ask", "Проверяет ГМ"]
      : ["ok", manual.has(text) ? "Предначертанный Путь: выполняется само" : "Выполнено"];
    return `<span class="duo-req ${tone}" title="${title}">${esc(text)}</span>`;
  }).join("");
}

function noteOf({ doc, check, fated }) {
  if (check.secondaryUnmet.length) return { note: `не хватает требований: ${check.secondaryUnmet.length}`, tone: "no" };
  if (fated) return { note: "★ предначертанный", tone: "ok" };
  if (check.manual.length || (doc.system?.req && !doc.system?.requirements?.secondary?.length)) return { note: "требования проверяет ГМ" };
  return { note: "подходит", tone: "ok" };
}

function moneyText(actor, cost) {
  const free = Number(actor.system.experience?.current) || 0;
  return cost > free ? `<span class="no">свободно ${free}, не хватает ${cost - free}</span>` : `свободно ${free}, останется ${free - cost}`;
}

function infoHtml(actor, row) {
  if (!row) return `<h2>Свой архетип</h2><p>Элитный архетип, которого нет в библиотеке: из другой книги или придуманный с Мастером. Он ляжет на лист предметом, Черты и бонусы заведёте на его листе.</p>
    <label>Название<input type="text" name="name" autocomplete="off"></label>
    <label>Цена по книге<input type="number" name="cost" min="0" step="50" value="0"></label>
    <p>За каждый уже взятый архетип цена удваивается, как у книжных.</p>`;
  const { doc, cost, note } = row, s = doc.system ?? {}, { main, alt } = splitBiName(doc.name);
  // description — HTMLField, ядро его чистит: экранирование показало бы теги текстом.
  return `<h2>${esc(main)}</h2><small>${esc(alt)}</small><div>${s.description || ""}</div>
    ${infoRows([
      ["Требования", reqsHtml(row)], ["Даёт", esc(s.charBonus)], ["Черты", esc([...(s.traits ?? [])].map(mainName).join(", "))],
      ["Таланты сразу", esc(s.freeTalents)], ["Снаряжение", esc(s.gear)], ["Становление", esc(s.becoming)],
      ["Цена", `<b>${cost}</b>${note ? ` (${esc(note)}, базовая ${s.cost || 0})` : ""}<small>${moneyText(actor, cost)}</small>`]
    ])}
    ${row.canChoose ? `<button type="button" class="duo-act" data-act="fated">☆ Сделать предначертанным</button><p>Черта «Предначертанный Путь»: избранный архетип на 1000 дешевле, цена не растёт от уже взятых.</p>` : ""}`;
}

/** Всё, что этому персонажу открыто и ещё не взято, с ценой на сейчас. */
function eliteOptions(actor, docs) {
  const have = new Set([...actor.items].filter(i => i.type === "eliteArchetype").map(i => i.name));
  const chosen = fatedEliteName(actor), canChoose = hasFatedPath(actor) && !fatedEliteTaken(actor);
  return docs.filter(d => !have.has(d.name)).map(doc => ({ doc, ...eliteAvailability(actor, doc) })).filter(r => r.available)
    .map(r => ({ ...r, ...eliteCostFor(actor, r.doc), canChoose: canChoose && r.doc.name !== chosen }));
}

/** Свой архетип покупается тем же путём, что и книжный: предметом с именем и ценой. */
const ownDoc = ({ name, cost }) => {
  const data = { name, type: "eliteArchetype", system: { cost: Math.max(0, Number(cost) || 0) } };
  return { ...data, toObject: () => foundry.utils.deepClone(data) };
};

/** Окно «Добавить элитный архетип». */
export async function openElitePicker(actor) {
  const pack = game.packs?.get(ELITE_PACK);
  if (!pack) ui.notifications.warn(`Компендиум не найден: ${ELITE_PACK}`);
  const docs = (pack ? await pack.getDocuments() : []).sort((a, b) => mainName(a.name).localeCompare(mainName(b.name), "ru"));
  let options = eliteOptions(actor, docs);
  const at = key => options.find(o => o.doc.id === key);

  const answer = await duoPicker(`elite:${actor.id}`, {
    title: `Элитный архетип: ${actor.name}`,
    rows: () => [
      ...options.map(o => ({ key: o.doc.id, name: mainName(o.doc.name), find: o.doc.name, side: String(o.cost), ...noteOf(o) })),
      { key: "", name: "Свой, не из книги", note: "вписать название и цену" }
    ],
    picked: options[0]?.doc.id ?? "",
    info: key => infoHtml(actor, at(key)),
    save: key => ({ label: at(key) ? `Взять за ${at(key).cost}` : "Взять" }),
    act: async (_action, key) => {
      await actor.setFlag("warhammer-dbc", FATED_FLAG, at(key).doc.name);
      options = eliteOptions(actor, docs);
    }
  });
  if (!answer) return null;
  const doc = at(answer.key)?.doc ?? (answer.form.name ? ownDoc(answer.form) : null);
  if (!doc) { ui.notifications.warn("Впишите название архетипа."); return null; }
  return buyEliteArchetype(actor, doc);
}

/** Снять архетип с листа. Опыт возвращает лист сам: он складывает уплаченное по предметам. */
export async function dropElite(actor, { itemId, name }) {
  const item = actor.items.get(itemId), paid = Number(item?.system?.paidCost) || 0;
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: `Снять архетип: ${mainName(name)}` },
    content: `<p>${item ? `Архетип уйдёт с листа вместе с тем, что выдал сам.${paid ? ` Вернётся опыта: <b>${paid}</b>.` : ""}` : "Имя вписано руками, предмета за ним нет. Убрать запись?"}</p>`,
    yes: { label: "Снять" },
    no: { label: "Отменить" },
    rejectClose: false
  });
  if (!ok) return;
  if (item) return item.delete();
  const upd = { "system.eliteArchetypesExtra": (actor.system.eliteArchetypesExtra ?? []).filter(n => n !== name) };
  if (actor.system.eliteArchetype === name) upd["system.eliteArchetype"] = "";
  await actor.update(upd);
}
