// module/apps/races.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Применение расы, Прошлого (Иннари/Арлекин) и легиона/ордена: характеристики
//  в пустые поля, расовые Черты, стартовые таланты и Черты «Геносемя/Культура/
//  Проклятье». Соседи по папке — homeworlds.mjs, archetypes.mjs,
//  divinations.mjs: то же самое для остальных источников бонусов.
//
//  Функции принимают актора, а не лист. Создание Черт и стартовых талантов
//  приходит колбэками: они разбирают строки книг и остаются на листе — их
//  зовёт и Мастер создания персонажа (apps/creation.mjs).
// ════════════════════════════════════════════════════════════════════════════

import { RACES } from "../constants/races.mjs";
import { curseChoicesOf, getLegion, getChapter, resolveCulture } from "../constants/legions.mjs";
import { cultureFxOf } from "../rules/legion-culture.mjs";
import { geneseedTraitGrants } from "../rules/legion-geneseed.mjs";
import { cultureCharGrantPatch, CULTURE_CHAR_GRANT_FLAG } from "../rules/legion-culture-grants.mjs";
import { esc } from "../helpers/utils.mjs";
import { raceDef, subraceEntries } from "./race-library.mjs";
import { clearGrantedBy, withOriginLock } from "./origin-shared.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { ruleFlags } from "../rules/flags.mjs";
import { lockedPatron } from "../rules/patron-lock.mjs";
import { INTEGRAL_CHOSEN_FLAG, partialRemoval, integralEntriesNamed } from "../rules/integral-rating.mjs";
import { applyItemMechanics } from "./mechanics.mjs";
import { needsAptitudeChoice, promptSubraceAptitudeChoice, applySubraceAptitudeChoice } from "./subrace-choice.mjs";

const FLAG  = "warhammer-dbc";
const GRANT = "originGrant";

/**
 * Опция create-контекста (третий аргумент createEmbeddedDocuments), а НЕ
 * флаг документа: Foundry прокидывает такие опции в третий параметр хука
 * createItem как есть. Носитель расы/субрасы несёт `originGrant`, поэтому
 * страховочная ветка хука (warhammer-dbc.mjs, находка C1/handleStrayRaceItem)
 * его не трогает — предмет доходит до общей ветки `applyItemMechanics(item)`.
 * Без этой опции хук применил бы Механику ВТОРОЙ раз поверх нашего прямого
 * вызова ниже (см. applyItemMechanics в applyRace/applySubrace) — и это НЕ
 * лечится идемпотентностью applyItemMechanics: appliedEntryIds читает флаг
 * mechanicsApplied в начале функции, а пишет его только в конце. Прямой
 * вызов здесь и вызов из хука независимы и оба успевают стартовать с пустым
 * флагом, если наш вызов уходит в реальные createEmbeddedDocuments (по Черте)
 * дольше, чем хук доходит до своего applyItemMechanics — в сетевом Foundry
 * так и есть. Экспортируется, чтобы warhammer-dbc.mjs проверял тот же ключ.
 */
export const SKIP_MECHANICS_HOOK = "raceMechanicsInline";

/**
 * Предмет-носитель по флагу originGrant, а не по типу: Прошлое Иннари и
 * Арлекина кладёт документ той же расы (тип "race"), что и сама раса, —
 * различить их можно только по тегу. Поиск первого предмета типа "race" без
 * тега путал носитель расы с носителем Прошлого (см. Находку 1, wdbc-n1k,
 * раунд правок 1): смена расы могла снести не тот предмет.
 */
function grantedItem(actor, type, tag) {
  return actor?.items?.find(i => i.type === type && i.getFlag(FLAG, GRANT) === tag) || null;
}

/** Предмет-носитель расы на акторе (или null). */
export function actorRaceItem(actor) { return grantedItem(actor, "race", "race"); }
/** Предмет-носитель Прошлого (Иннари/Арлекин) — тот же тип "race", тег racePast. */
export function actorRacePastItem(actor) { return grantedItem(actor, "race", "racePast"); }
export function actorSubraceItem(actor) { return grantedItem(actor, "subrace", "subrace"); }

/** На персонаже носитель именно выбранной расы (предмет без ключа — старые данные — считается совпавшим). */
export function raceItemCurrent(actor) {
  const item = actorRaceItem(actor);
  return !!item && (!item.system?.key || item.system.key === actor.system?.race);
}

/**
 * На персонаже лежит ровно та субраса и тот её уровень, что выбраны в
 * system.subrace/subraceTier. Нет — Мастер переприменяет (applySubrace
 * сперва снимает старую). Предмет без ключа (старые данные) считается
 * совпавшим: сверять его не с чем.
 */
export function subraceItemCurrent(actor) {
  const item = actorSubraceItem(actor);
  if (!item) return false;
  const key = item.system?.key;
  if (key && key !== actor.system?.subrace) return false;
  const tier = Number(item.flags?.[FLAG]?.subraceTier) || 1;
  return tier === Math.max(1, Number(actor.system?.subraceTier) || 1);
}

/**
 * Стартовые характеристики расы — ТОЛЬКО в пустые поля. Заполненное значение
 * это уже выбор игрока или бросок Мастера, и раса его не переписывает.
 */
export function raceCharsUpdate(actor, chars) {
  const cur = actor?.system?.characteristics || {};
  const upd = {};
  for (const [k, v] of Object.entries(chars || {}))
    if ((cur[k]?.base || 0) === 0) upd[`system.characteristics.${k}.base`] = v;
  return upd;
}

/**
 * Стартовая Порча расы (столбец Cor таблицы) — по тому же правилу, что и
 * Характеристики: только в пустой счётчик. Уже набранную Порчу раса не
 * трогает — это игра персонажа, а не его происхождение.
 */
export function raceCorruptionUpdate(actor, startCorruption) {
  const v = Number(startCorruption) || 0;
  if (v <= 0) return {};
  if ((Number(actor?.system?.corruption?.value) || 0) !== 0) return {};
  return { "system.corruption.value": v };
}

/**
 * Снимает расу, всё ею выданное, субрасу и Прошлое: оба относились к прежней
 * расе и без неё теряют смысл (Прошлое существует только у Иннари/Арлекина,
 * которые сами и есть раса — см. Находку 2, wdbc-n1k, раунд правок 1).
 *
 * Обнуляет и ключ-зеркало (system.race/system.subrace): раньше крестик
 * «Снять расу» удалял носителя, но ключ оставался, и всё, что читает ключ
 * напрямую (предикаты правил, CSS-тема wh-race-*, подбор элитных архетипов,
 * reqRace, вкладка Навигатора) продолжало считать персонажа этой расой —
 * опустошить слот с листа было нельзя вообще (Находка C2 общего ревью,
 * wdbc-n1k). Когда clearRace зовётся ПЕРЕД применением новой расы
 * (applyRace), ключ всё равно перезаписывается следом её собственным
 * update — двойная запись безвредна.
 *
 * sameRace/sameSubrace — переприменяется ТОТ ЖЕ ключ: его не обнуляем. Выдача
 * ждёт ответов игрока (строки выбора Механики), и всё это время Мастер
 * создания показывал пустую расу и прятал субрасу с легионом (19.12).
 */
export async function clearRace(actor, { sameRace = false } = {}) {
  if (!sameRace) await clearSubrace(actor);
  await clearRacePast(actor);
  await clearGrantedBy(actor, "race", actorRaceItem(actor));
  if (!sameRace) await actor.update({ "system.race": "" });
}
export async function clearSubrace(actor, { sameSubrace = false } = {}) {
  await clearGrantedBy(actor, "subrace", actorSubraceItem(actor));
  if (!sameSubrace) await actor.update({ "system.subrace": "" });
}
export async function clearRacePast(actor) {
  await clearGrantedBy(actor, "racePast", actorRacePastItem(actor));
}

/**
 * Раса персонажа: снимает прежнюю, кладёт носитель (штатный createItem →
 * applyItemMechanics выдаёт Черты, таланты и навыки), пишет ключ-зеркало и
 * стартовые характеристики.
 *
 * Пустой ключ означает «снять расу», а не «ошибка».
 *
 * Прошлое Иннари и Арлекина — та же выдача под своим тегом `racePast`: оно
 * снимается отдельно от самой расы, иначе смена Прошлого уносила бы расу.
 *
 * @param {Actor} actor
 * @param {string} key
 * @param {{tag?: string, mirror?: boolean}} [opts]  tag — под каким тегом
 *   помечать выданное; mirror:false — не трогать system.race (так кладётся
 *   Прошлое: ключ расы остаётся «ynnari»)
 */
export async function applyRace(actor, key, { tag = "race", mirror = true } = {}) {
  if (!actor) return;
  // Своя раса тянет за собой субрасу и Прошлое, ТОЛЬКО когда раса реально
  // меняется. Кнопка «Применить» в шапке листа (onRaceApply) всегда зовёт
  // applyRace с УЖЕ стоящим ключом — это «обновить/переприменить эту же
  // расу» (миграция старых персонажей, синхронизация после правки Механики
  // в библиотеке), не «сменить расу». Раньше clearRace срабатывала
  // безусловно, и повторный клик по той же расе молча сносил уже выбранную
  // субрасу и все её бонусы (wdbc-f8lk) — теперь субраса снимается только
  // при настоящей смене ключа (пикер расы — sheets/race-picker.mjs — либо
  // отличный ключ, либо явное снятие расы пустым key).
  const raceUnchanged = tag === "race" && !!key && key === (actor.system.race || "");
  if (tag === "race") await clearRace(actor, { sameRace: raceUnchanged });
  else await clearRacePast(actor);
  if (!key) {
    if (mirror) await actor.update({ "system.race": "", "system.subrace": "" });
    return;
  }

  const def = raceDef(key);
  // Пака в мире может не быть (свежий мир, отключённая библиотека): тогда
  // носителя не будет, но ключ и стартовые характеристики персонаж получит —
  // лист продолжит работать по ключу, как до переезда. Раньше это происходило
  // молча (Находка I2, wdbc-n1k): без пака откат на константы даёт ключ и
  // характеристики, но НОЛЬ расовых Черт, и игрок об этом не узнавал.
  const src = def?.uuid ? await fromUuid(def.uuid).catch(() => null) : null;
  if (src) {
    const data = src.toObject();
    delete data._id;
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}), [GRANT]: tag } };
    // Хук createItem применит Механику носителя асинхронно и Foundry его
    // промис не ждёт — код, идущий следом (в Мастере создания это applySubrace
    // с фильтром removesTraits), может пробежать по актору раньше, чем хук
    // успел выдать расовые Черты (Находка I3, wdbc-n1k). Применяем Механику
    // сами и синхронно ждём — а SKIP_MECHANICS_HOOK в опциях создания
    // говорит хуку не применять её ещё раз следом (см. константу выше: одной
    // идемпотентности applyItemMechanics тут НЕ хватает — оба вызова успевают
    // стартовать с одинаковым пустым флагом mechanicsApplied, и Черты
    // выдались бы дважды).
    const [created] = await actor.createEmbeddedDocuments("Item", [data], { [SKIP_MECHANICS_HOOK]: true });
    if (created) await applyItemMechanics(created);
  } else {
    ui.notifications?.warn(
      `⚠️ Библиотека рас не загружена — Черты расы «${def?.label || key}» не выданы. `
      + `Дождитесь полной загрузки мира и примените расу ещё раз.`);
  }

  await actor.update({
    ...(mirror ? { "system.race": key, ...(raceUnchanged ? {} : { "system.subrace": "" }) } : {}),
    ...raceCharsUpdate(actor, def?.chars || {}),
    ...raceCorruptionUpdate(actor, def?.startCorruption)
  });

  ui.notifications?.info(`🧬 ${mirror ? "Раса" : "Прошлое"}: ${def?.label || key}.`);
}

/**
 * Субраса: только своей расе. Чужая — отказ с пояснением, лист не меняется:
 * молчаливое применение чужой субрасы испортило бы персонажа незаметно.
 *
 * Проверки идут ДО clearSubrace: clearSubrace теперь обнуляет и ключ
 * (Находка C2, wdbc-n1k), а отказ обязан оставить лист как есть — иначе
 * безобидная попытка кинуть чужую субрасу молча снимала бы уже стоящую.
 */
export async function applySubrace(actor, key) {
  if (!actor) return;
  if (!key) return clearSubrace(actor);

  const def  = subraceEntries()[key];
  const race = actor.system.race || "";
  if (!race) return ui.notifications?.warn("Сначала выберите расу.");
  // Субрасу без записи в библиотеке сверять не с чем: у неё нет parent, и
  // проверка ниже её пропускала — ключ уезжал в system.subrace, а Черты не
  // выдавались. Отказ громкий: это путь «перетащили субрасу из чужого мира».
  if (!def) return ui.notifications?.warn(
    `Субраса «${key}» не найдена в библиотеке — применение отменено.`);
  if (def.parent && def.parent !== race) {
    const raceLabel = raceDef(race)?.label || race;
    const parentLabel = raceDef(def.parent)?.label || def.parent;
    return ui.notifications?.warn(
      `${def.label} — субраса расы «${parentLabel}», а у персонажа «${raceLabel}».`);
  }

  await clearSubrace(actor, { sameSubrace: key === actor.system.subrace });

  // Субрасы отменяют часть расовых Черт (друкхари, Тзаангор) — ДО выдачи
  // своих: Слаангор заменяет Digitigrade (1) расы на свой Digitigrade (3), и
  // снятие после выдачи смело бы обе копии. Имена в `removesTraits` и на
  // Черте почти никогда не совпадают посимвольно: данные книги называют Черту
  // одной половиной («Natural Weapons»), а предмет в паке — двуязычно
  // («Natural Weapons / Естественное Оружие»). Сверка идёт через itemHasName
  // (rules/predicates.mjs) — тем же способом, что и предикат `hasTrait`: по
  // РАВЕНСТВУ половины двуязычного имени, а не по вхождению подстроки, иначе
  // «Natural Weapons» снёс бы заодно другую Черту — «Deadly Natural Weapons».
  //
  // Запись со скобками — «Natural Weapons (Рога, Когти)» у Тзаангора — снимает
  // не Черту целиком, а только названные естественные атаки: их оружие
  // удаляется, а из выбора Черты (INTEGRAL_CHOSEN_FLAG) они вычёркиваются,
  // чтобы пересинхронизация не выдала их обратно. Укус и Копыта остаются.
  const drop = (def?.removesTraits || []).map(partialRemoval);
  if (drop.length) {
    const whole = drop.filter(d => !d.parts.length);
    const ids = actor.items
      .filter(i => i.type === "trait" && whole.some(d => itemHasName(i, d.name)))
      .map(i => i.id);
    for (const d of drop.filter(x => x.parts.length)) {
      for (const trait of actor.items.filter(i => i.type === "trait" && itemHasName(i, d.name))) {
        const gone = new Set(integralEntriesNamed(trait.getFlag(FLAG, "mechanics") || [], d.parts).map(e => e.id));
        const chosen = trait.getFlag(FLAG, INTEGRAL_CHOSEN_FLAG);
        if (Array.isArray(chosen)) await trait.setFlag(FLAG, INTEGRAL_CHOSEN_FLAG, chosen.filter(id => !gone.has(id)));
        for (const w of actor.items) {
          if (w.type === "weapon" && w.getFlag(FLAG, "grantedByItem") === trait.id
              && gone.has(w.getFlag(FLAG, "equipEntryId"))) ids.push(w.id);
        }
      }
    }
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  }

  const src = def?.uuid ? await fromUuid(def.uuid).catch(() => null) : null;
  if (src) {
    const data = src.toObject();
    delete data._id;
    // subraceTier — уровень, с которым субраса выдана (Затупленный 1–4): смена
    // уровня в Мастере переприменяет субрасу (subraceItemCurrent ниже).
    data.flags = { ...(data.flags || {}), [FLAG]: { ...(data.flags?.[FLAG] || {}), [GRANT]: "subrace",
      subraceTier: Math.max(1, Number(actor.system.subraceTier) || 1) } };
    // Хук createItem применит Механику носителя асинхронно и Foundry его
    // промис не ждёт (Hooks.callAll не await'ит колбэки) — код ниже (замок
    // Покровителя, Мастер создания следом) читает actor.items СРАЗУ и может
    // пробежать раньше хука, не увидев ещё не выданные субрасовые Черты
    // (Находка I3, wdbc-n1k — тогда это был фильтр removesTraits). Применяем
    // Механику сами и синхронно ждём — а SKIP_MECHANICS_HOOK в опциях
    // создания говорит хуку не применять её ещё раз следом (см. константу
    // выше: идемпотентности applyItemMechanics тут НЕ хватает — оба вызова
    // успевают стартовать с одинаковым пустым флагом mechanicsApplied).
    const [created] = await actor.createEmbeddedDocuments("Item", [data], { [SKIP_MECHANICS_HOOK]: true });
    if (created) await applyItemMechanics(created);

    // Африэль/Эльданар (wdbc-iu53) — выбор Дружественных Характеристик/
    // Навыков при получении субрасы, тот же принцип «диалог сразу после
    // выдачи», что и Родной мир/Предсказание. Пропустить (крестик/Esc) не
    // ломает субрасу — override просто не применяется, доступно повторить
    // позже правкой Механики предмета вручную.
    if (created && needsAptitudeChoice(key)) {
      const picks = await promptSubraceAptitudeChoice(key, def.label || key);
      if (picks) await applySubraceAptitudeChoice(created, picks);
    }
  }

  await actor.update({ "system.subrace": key });

  // «Не может потерять покровительство <Бога>» (субрасы Зверолюда):
  // закреплённый Бог ставится сам, если Покровитель был другим или пустым.
  const locked = lockedPatron(ruleFlags(actor));
  if (locked && actor.system?.patronGod !== locked) {
    await actor.update({ "system.patronGod": locked });
    ui.notifications?.info(`${actor.name}: ${def.label} — Покровитель выставлен по субрасе.`);
  }
}

/** Иннари: бонусы Прошлого (бывшей расы) + Черты Иннари. */
export async function applyYnnari(actor, callbacks) {
  const past = actor.system.ynnariPast;
  // Прошлое — бонусы бывшей расы, но раса персонажа остаётся своей, поэтому
  // mirror:false, а свой тег даёт снять Прошлое, не трогая саму расу.
  if (past) await applyRace(actor, past, { tag: "racePast", mirror: false });
  const n = await callbacks.createTraits(RACES.ynnari.traits || [], "Иннари");
  ui.notifications.info(`Иннари: применены Черты Иннари (${n})${past ? ` и бонусы Прошлого (${RACES[past]?.label})` : ""}.`);
}

/** Арлекин: бонусы Прошлого (изначальной расы) + Черты Арлекина. */
export async function applyHarlequin(actor, callbacks) {
  const past = actor.system.harlequinPast;
  if (past) await applyRace(actor, past, { tag: "racePast", mirror: false });
  const n = await callbacks.createTraits(RACES.harlequin.traits || [], "Арлекин");
  ui.notifications.info(`Арлекин: применены Черты Арлекина (${n})${past ? ` и бонусы Прошлого (${RACES[past]?.label})` : ""}.`);
}

/**
 * Черты из библиотеки по Культуре (Гвозди Мясника у XII): с пометкой источника
 * «Легион» — повторный applyLegion их снимет и выдаст заново. Уже есть такая
 * Черта (Берсерк Кхорна выдал свою) — не дублируется.
 * @returns {Promise<number>} сколько создано
 */
async function grantCultureTraits(actor, names = []) {
  if (!names?.length) return 0;
  const pack = game.packs?.get("warhammer-dbc.traits");
  const index = pack ? await pack.getIndex() : [];
  const out = [];
  for (const name of names) {
    if (actor.items.some(i => i.type === "trait" && itemHasName(i, name))) continue;
    const hit = [...index].find(e => itemHasName(e, name));
    const doc = hit ? await pack.getDocument(hit._id) : null;
    const data = doc ? doc.toObject() : { name, type: "trait", system: {} };
    delete data._id;
    data.system = { ...(data.system || {}), source: "Легион" };
    out.push(data);
  }
  if (out.length) await actor.createEmbeddedDocuments("Item", out);
  return out.length;
}

/**
 * Применяет легион/орден: создаёт Черты «Геносемя/Культура/Проклятье» с текстом
 * (и авто-эффектами, где есть числовые бонусы — Unnatural и т.п.). Повторный
 * запуск обновляет: старые легион-Черты (source «Легион») удаляются.
 * curse — имя уже выбранного Проклятья («» — без него); не передано — спросит сама.
 */
export async function applyLegion(actor, { createTraits, curse: picked }) {
  const gs = actor.system.geneSeed || {};
  const legion  = getLegion(gs.legion || "");
  if (!legion) return ui.notifications.warn("Сначала выберите Легион на вкладке «Досье».");
  const chapter = getChapter(gs.legion || "", gs.chapter || "");
  const effName = chapter ? `${legion.num} ${chapter.name}` : `${legion.num} ${legion.name}`;
  const geneseed = chapter ? chapter.geneseed : legion.geneseed;
  const curse    = chapter ? chapter.curse    : legion.curse;
  const effects  = (chapter && chapter.effects) || legion.effects || null;
  const choices  = curseChoicesOf(gs.legion, gs.chapter);
  const noCurse  = !curse || /^(нет проклятья|—)/i.test(curse.trim());

  // Культура может быть перенята у другого легиона/банды (геносемя сохраняется).
  const cul = (gs.cultureLegion && resolveCulture(gs.cultureLegion, gs.cultureChapter))
            || { name: effName, culture: (chapter ? chapter.culture : legion.culture) };

  const baseList = [
    { name: `Геносемя: ${effName}`, benefit: geneseed, effects: effects ? { charBonuses: effects.charBonuses || [], charValueBonuses: effects.charValueBonuses || [], armourAll: effects.armourAll || 0, fearRating: effects.fearRating || 0, sizeMod: effects.sizeMod || 0, initMod: effects.initMod || 0 } : undefined },
    { name: `Культура: ${cul.name}`, benefit: cul.culture }
  ];

  // wdbc-gbpe: тот же замок actor+тег, что homeworlds.mjs/divinations.mjs —
  // без него два параллельных applyLegion (двойной клик, медленная сеть)
  // оба читают «старых Черт Легиона нет» до того, как первый успевает
  // создать свои, и оба создают свой набор — Неестественная Сила/Стойкость
  // и прочие числовые бонусы Геносемени задваиваются молча (видно только на
  // вкладке ЭФФЕКТЫ, не на самом листе).
  const apply = async (curseEntry) => withOriginLock(actor, "legion", async () => {
    // Удаляем прежние легион-Черты (source «Легион»), чтобы переприменить.
    const old = actor.items.filter(i => i.type === "trait" && i.system?.source === "Легион").map(i => i.id);
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
    const list = [...baseList];
    if (curseEntry) list.push({ name: `Проклятье: ${curseEntry.name}`, benefit: curseEntry.text });
    const n = await createTraits(list, "Легион");
    // Культура сверх текста (core-11 п.4, rules/legion-culture.mjs): Черта из
    // библиотеки (Гвозди Мясника у XII) и бесплатное улучшение Характеристики
    // («продвижение Т до +10» у XIV — как кнопка ★, grantedImp).
    const fx = cultureFxOf(actor);
    // Черты геносемени (Оккулоб VIII — Dark Sight) — тем же путём, source «Легион».
    const extra = await grantCultureTraits(actor, [...(fx.grantTraits ?? []), ...geneseedTraitGrants(actor)]);
    const prevGrant = actor.getFlag?.("warhammer-dbc", CULTURE_CHAR_GRANT_FLAG) ?? {};
    const { patch: charPatch, record, keys } = cultureCharGrantPatch(actor.system, fx.charGrant, prevGrant);
    if (Object.keys(charPatch).length || Object.keys(prevGrant).length || Object.keys(record).length) {
      // Снятая выдача — null по ключу: update сливает объекты, пустой {} старое не стёр бы.
      const flagRec = { ...Object.fromEntries(Object.keys(prevGrant).map(k => [k, null])), ...record };
      await actor.update({ ...charPatch, [`flags.warhammer-dbc.${CULTURE_CHAR_GRANT_FLAG}`]: flagRec });
    }
    // Цена улучшения — заново: выданный уровень опыта не стоит (ревью core-11, В4).
    if (keys.length) {
      const { charImpCost } = await import("../sheets/tabs/advance.mjs");
      const costs = {};
      for (const k of keys) {
        const c = actor.system.characteristics?.[k];
        if (c && !c.costManual) costs[`system.characteristics.${k}.cost`] = charImpCost(actor, k, c.improvement || "none", c.grantedImp || "none");
      }
      if (Object.keys(costs).length) await actor.update(costs);
    }
    ui.notifications.info(`Легион применён: ${effName}. Создано Черт: ${n + extra}${effects ? " (числовые бонусы Геносемени применены)" : ""}.`);
  });

  // Если у проклятья есть варианты — даём выбрать.
  if (choices.length) {
    if (picked !== undefined) return apply(choices.find(c => c.name === picked) ?? null);
    const buttons = {};
    choices.forEach((ch, i) => {
      buttons[`c${i}`] = { label: ch.name, callback: () => apply(ch) };
    });
    buttons.none = { label: "Без проклятья", callback: () => apply(null) };
    new Dialog({
      title: `Проклятье: ${effName}`,
      content: `<div style="padding:6px;font-size:0.9em;">Выберите проклятье:<ul style="margin:6px 0 0;padding-left:16px;">${choices.map(ch => `<li><b>${esc(ch.name)}</b> — ${ch.text}</li>`).join("")}</ul></div>`,
      buttons, default: "c0"
    }, { width: 460 }).render(true);
    return;
  }

  await apply(noCurse ? null : { name: effName, text: curse });
}
