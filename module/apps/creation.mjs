// module/apps/creation.mjs
//
// Расчёты и выдачи Мастера создания (сам Мастер — character-wizard.mjs): броски
// «Генерации», стартовые навыки, импланты Механикум и Скитариев. Функции
// принимают актора, а не лист, поэтому проверяются без Foundry.

import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { raceDef, subraceEntries }        from "./race-library.mjs";
import { SKITARII_WAR_PLATE, MECHANICUM_IMPLANTS_TRAIT } from "../constants/implants.mjs";
import { mechanicusImplantData } from "./mechanicus-implant-grant.mjs";
import { archetypeEntries } from "./archetypes.mjs";
import { splitTopLevel, esc }           from "../helpers/utils.mjs";
import { skillGrantOutcome } from "../rules/duplicate-grants.mjs";
import { matchSpec } from "../constants/skill-specializations.mjs";
import { refundXP, skillStepsCost, skillReason } from "./duplicate-refund.mjs";
import { pickHighest } from "../rules/roll-advantage.mjs";
import { pastRaceKey } from "../rules/race.mjs";

// 9 основных характеристик, в которые Мастер создания кидает 2d10 (корник вахи).
// Влияние (inf) сюда не входит — оно от arch.infRoll.
// Экспортируется: тот же список нужен Этапу 2 нового мастера (character-wizard.mjs).
export const CREATION_ROLL_CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

// ── Склонности (стр. 23-24) ─────────────────────────────────────────────────
// Персонаж выбирает четыре Характеристики и четыре прочих. «Общее» есть у всех
// и в выбор не входит — charAptitudeSet добавляет его сам.
// ВНИМАНИЕ: деление 4+4 — решение владельца (сверка «Склонности», 04.10.2026),
// а не книга: книга говорит только «выбрать 8 Склонностей» (стр. 24) и не делит
// их на Характеристики и прочие. Общее число — APTITUDES_TOTAL (advancement.mjs).
// Влияние (inf) в выбор не входит: Склонности «Влияние» нет ни в книге, ни в
// APTITUDES (constants/characteristics.mjs), ни в CHAR_APTITUDES — фишка с
// таким ключом рисовалась с пустой подписью (APTITUDES.inf === undefined).
export const APT_CHAR_KEYS  = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
export const APT_OTHER_KEYS = ["offence", "defence", "finesse", "fieldcraft",
                               "knowledge", "social", "tech", "psyker"];
export const APT_PICK = { char: 4, other: 4 };

// Плейсхолдер невыбранной специализации группового навыка («любые N», стр. 5-21).
const WILD_SPEC = "— выбери —";
// Специализации, в названии которых ЕСТЬ запятая — их нельзя резать по запятой
// (стр. 58: «Warp, Daemons and Psykers» — одно комбинированное знание, которое
// «может использоваться вместо любого из троих и подвигается как одно»).
const COMBINED_SPECS = new Set([
  "warp, daemons and psykers",
  "варп, демоны и псайкеры"
]);

/**
 * Выдаёт навыки архетипа/расы БЕСПЛАТНО (стр. 5-21): проставляет grantedRank
 * (базовый уровень без траты опыта). Выборы «или» — диалог; групповые «(любое N)»
 * — плейсхолдеры для выбора игроком. Опыт тратится только за ступени сверх выданного.
 */
export async function grantCreationSkills(actor, { race, past, sub, arch }) {
  const SK = {
    "acrobatics":"acrobatics","athletics":"athletics","awareness":"awareness","charm":"charm",
    "command":"command","commerce":"commerce","deceive":"deceive","dodge":"dodge","inquiry":"inquiry",
    "interrogate":"interrogate","intimidate":"intimidate","logic":"logic","medicae":"medicae",
    "parry":"parry","psyniscience":"psyniscience","scrutiny":"scrutiny","security":"security",
    "sleight of hand":"sleightOfHand","stealth":"stealth","survival":"survival","tech-use":"techUse","tech use":"techUse"
  };
  // Префиксы групповых навыков. В корбуке они пишутся сокращённо и вразнобой
  // («For. Lore», «Com. Lore», «Schol. Lore», «Navigate»), поэтому здесь ВСЕ
  // варианты — иначе запись молча теряется при выдаче (баг: Техножрецу не
  // доставалось For. Lore (Mechanicum)+10).
  const GRP = {
    "common lore":"commonLore",   "com. lore":"commonLore",   "com lore":"commonLore",
    "forbidden lore":"forbiddenLore","for. lore":"forbiddenLore","for lore":"forbiddenLore",
    "scholastic lore":"scholasticLore","schol. lore":"scholasticLore","schol lore":"scholasticLore",
    "linguistics":"linguistics",
    "navigation":"navigation",    "navigate":"navigation",
    "operate":"operate","trade":"trade"
  };
  // Перевод специализаций групповых навыков (лор-ориентированный).
  const SPEC_RU = {
    "imperium":"Империум","war":"Война","chaos":"Хаос","astartes":"Астартес",
    "adeptus astartes":"Астартес","adeptus mechanicus":"Механикус",
    "daemons":"Демоны","warp":"Варп","heresy":"Ересь","horus heresy":"Ересь Хоруса",
    "long war":"Долгая Война","xenos":"Ксеносы","psykers":"Псайкеры","mutants":"Мутанты",
    "heraldry":"Геральдика","tactica imperialis":"Тактика Империалис","codex astartes":"Кодекс Астартес",
    "legend":"Легенды","legends":"Легенды","numerology":"Нумерология","occult":"Оккультизм",
    "cryptology":"Криптология","judgement":"Правосудие","archeotech":"Археотех","beasts":"Звери",
    "pirates":"Пираты","high gothic":"Высокий Готик","low gothic":"Низкий Готик",
    "chaos glyphs":"Глифы Хаоса","true tongue":"Истинный Язык","battle cant":"Боевой Язык",
    "battle kant":"Боевой Язык","xenobiology":"Ксенобиология","astartes implants":"Импланты Астартес",
    "horus heresy and long war":"Ересь Хоруса и Долгая Война","followers of chaos":"Последователи Хаоса",
    "inquisition":"Инквизиция","navigators":"Навигаторы","underworld":"Преступный мир",
    "warp, daemons and psykers":"Варп, Демоны и Псайкеры","xenos occult":"Ксено-Оккультизм",
    "adeptus arbites":"Адептус Арбитес","administratum":"Администратум","archenemy":"Архивраг",
    "ecclesiarchy":"Экклезиархия","imperial creed":"Имперский Культ","imperial guard":"Имперская Гвардия",
    "imperial fleet":"Имперский Флот","intrigue":"Интрига","tech":"Технология","toil":"Труд",
    // «Mechanicus» на стр.16 — опечатка книги: в списке специализаций (стр.58)
    // есть только «Mechanicum». Сводим к одной записи, иначе у персонажа
    // появятся два разных Запретных Знания об одном и том же.
    "binary cant":"Бинарный Кант","mechanicum":"Механикум","mechanicus":"Механикум",
    "chymistry":"Химия",
    "engineer":"Инженер",
    "crime":"Преступность","sump":"Свалки","astra telepathica":"Астра Телепатика",
    "adeptus astra telepathica":"Астра Телепатика","genestealer":"Генокрад",
    "druchii":"Друкхари","lameldannar":"ЛамЭлданнар","lameldannar druchii":"ЛамЭлданнар (Друкхари)",
    "aeldari":"Аэльдари","corsair":"Корсар","eldar":"Эльдар",
    "surface":"Поверхность","aeronautica":"Авиа","voidship":"Космос","stellar":"Звёздная",
    "armourer":"Бронник","weaponsmith":"Оружейник","chymist":"Химик",
    "voidfarer":"Космоход","mason":"Каменщик","technomat":"Техномат","shipwright":"Корабел"
  };
  const specRu = raw => { const k = String(raw).toLowerCase().replace(/\s+/g," ").trim(); return SPEC_RU[k] || raw; };
  const STEP = { untrained:0, knows:1, trained:2, veteran:3, expert:4 };
  const rankOf = n => n>=30?"expert":n>=20?"veteran":n>=10?"trained":"knows";
  const norm = s => String(s||"").toLowerCase().replace(/\s+/g," ").trim();

  const raw = [race?.skills, past?.skills, sub?.skills, arch?.skills].filter(Boolean).join(", ");
  if (!raw.trim()) return 0;
  // Разбиение варианта «или»/«/» ТОЛЬКО на верхнем уровне скобок (иначе ломается
  // «Linguistics (Battle Cant/High Gothic)» — «/» внутри скобок это варианты спец.).
  const splitChoice = (str) => {
    const out = []; let d = 0, cur = "", i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (ch === "(") d++;
      else if (ch === ")") d--;
      if (d === 0 && ch === "/") { out.push(cur); cur = ""; i++; continue; }
      const m = (d === 0) ? str.slice(i).match(/^\s+или\s+/) : null;
      if (m) { out.push(cur); cur = ""; i += m[0].length; continue; }
      cur += ch; i++;
    }
    if (cur.trim()) out.push(cur);
    return out.map(s => s.trim()).filter(Boolean);
  };
  // Русское имя опции навыка для диалога («Linguistics (Battle Cant) +10» → «Язык (Боевой Язык) +10»).
  const skillOptRu = (opt) => {
    const m = String(opt).match(/\+\d+/); const suf = m ? " " + m[0] : "";
    let s = String(opt).replace(/\+\d+/, "").trim();
    const gm = s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    if (gm) {
      const gk = GRP[norm(gm[1])];
      const gl = gk ? (GROUP_SKILLS_DEF[gk]?.label || gm[1].trim()) : (SK[norm(gm[1])] ? SKILLS_DEF[SK[norm(gm[1])]]?.label : gm[1].trim());
      return `${gl} (${specRu(gm[2].trim())})${suf}`;
    }
    const sk = SK[norm(s)];
    return (sk ? (SKILLS_DEF[sk]?.label || s) : s) + suf;
  };

  const entries = splitTopLevel(raw);
  const direct = [], choices = [];
  for (const e of entries) {
    const parts = splitChoice(e);
    if (parts.length > 1) { choices.push(parts.map(p => ({ value: p, label: skillOptRu(p) }))); continue; }
    // Выбор ВНУТРИ скобок: «For. Lore (Archeotech/Xenos/Warp)» — одна из трёх
    // специализаций, а не все три (стр. 20). Запятая внутри скобок при этом
    // означает «и обе»: «Trade (Armourer, Weaponsmith)».
    const im = e.match(/^(.*?)\s*\(([^)]*)\)\s*(\+\d+)?\s*$/);
    if (im && GRP[norm(im[1])] && /\s+или\s+|\//.test(im[2]) && !/люб/i.test(im[2])) {
      const head = im[1].trim(), suf = im[3] || "";
      const opts = im[2].split(/\s+или\s+|\s*\/\s*/).map(s => s.trim()).filter(Boolean)
        .map(sp => { const v = `${head} (${sp})${suf}`; return { value: v, label: skillOptRu(v) }; });
      if (opts.length > 1) { choices.push(opts); continue; }
    }
    direct.push(e);
  }
  const chosen = await promptSkillChoices(choices);
  const all = [...direct, ...chosen];

  const upd = {};
  const groupCache = {};   // key → рабочий массив записей
  const getGroup = k => (groupCache[k] ??= foundry.utils.deepClone(actor.system.groupSkills?.[k] || []));
  // Слоты «любые N» считаем за проход и сверяем с уже выданными генерацией
  // (wildSlot), иначе повторный прогон Мастера удваивает групповые навыки
  // (Человек: Common Lore ×4 → ×8). Выбранная игроком специализация занимает
  // свой слот и переживает пересчёт.
  const wildWant = {};   // gkey → сколько слотов даёт генерация
  const wildRank = {};   // gkey → лучший ранг среди источников
  const unknown  = [];   // нераспознанные записи (диагностика для ГМа)
  // Навыки, доросшие до потолка на повторной выдаче: за них возвращается опыт,
  // но не раньше, чем упадёт общий actor.update — иначе правки перебьют друг друга.
  const refunds  = [];

  for (let str of all) {
    str = String(str).trim(); if (!str) continue;
    const m = str.match(/\+(\d+)/); const rank = rankOf(m ? parseInt(m[1]) : 0);
    str = str.replace(/\+\d+/,"").trim();
    const gm = str.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    if (gm) {
      const gkey = GRP[norm(gm[1])];
      if (gkey) {
        const inside = gm[2].trim();
        const arr = getGroup(gkey);
        // Смешанный случай «(War, любое 1)» (Астартес, стр. 7): конкретная
        // специализация + N свободных слотов. Раньше вся запись уходила в
        // «любое», и War терялся — поэтому части разбираем по отдельности.
        const parts   = COMBINED_SPECS.has(norm(inside))
          ? [inside] : inside.split(/\s*,\s*/).map(s => s.trim()).filter(Boolean);
        const wildPs  = parts.filter(p => /люб/i.test(p));
        const namedPs = parts.filter(p => !/люб/i.test(p));
        if (wildPs.length) {
          for (const p of wildPs) {
            const cnt = parseInt((p.match(/\d+/)||["1"])[0]) || 1;
            wildWant[gkey] = (wildWant[gkey] || 0) + cnt;
            if ((STEP[rank]||0) >= (STEP[wildRank[gkey]]||0)) wildRank[gkey] = rank;
          }
          for (const raw of namedPs) {
            const ru = specRu(raw);
            const sd = matchSpec(gkey, raw);
            let ent = arr.find(e => norm(e.specialty)===norm(ru));
            if (ent) {
              ent.grantedRank = rank; if ((STEP[ent.rank]||0)<STEP[rank]) ent.rank = rank; ent.cost = 0;
              if (!ent.specKey && sd) ent.specKey = sd.key;
              if (!ent.char && sd?.char) ent.char = sd.char;
            } else arr.push({ specialty: ru, rank, grantedRank: rank, cost: 0,
                              ...(sd ? { specKey: sd.key } : {}), ...(sd?.char ? { char: sd.char } : {}) });
          }
        } else {
          // Несколько специализаций ТОЛЬКО через запятую (в названиях бывает «and»/«и»,
          // напр. «Horus Heresy and Long War» — это ОДНА специализация, стр. 58-61).
          // Исключение — комбинированные названия, где запятая ВНУТРИ имени
          // («Warp, Daemons and Psykers» — единый навык, стр. 58): их не режем.
          const specs = COMBINED_SPECS.has(norm(inside))
            ? [inside]
            : inside.split(/\s*,\s*/).map(s=>s.trim()).filter(Boolean);
          for (const raw of specs) {
            const ru = specRu(raw);
            const sd = matchSpec(gkey, raw);
            let ent = arr.find(e => norm(e.specialty)===norm(ru));
            if (ent) {
              ent.grantedRank = rank; if ((STEP[ent.rank]||0)<STEP[rank]) ent.rank = rank; ent.cost = 0;
              if (!ent.specKey && sd) ent.specKey = sd.key;
              if (!ent.char && sd?.char) ent.char = sd.char;
            } else arr.push({ specialty: ru, rank, grantedRank: rank, cost: 0,
                              ...(sd ? { specKey: sd.key } : {}), ...(sd?.char ? { char: sd.char } : {}) });
          }
        }
        continue;
      }
      // Скобки есть, но префикс не групповой навык — отметим как неизвестное,
      // если это и не обычный навык (проверка ниже).
    }
    const skey = SK[norm(str)];
    if (skey) {
      // Тот же Навык из второго источника поднимает ступень, а на потолке
      // возвращает опыт (rules/duplicate-grants.mjs). Источников при создании
      // несколько — раса, Прошлое, субраса, Родной мир, Архетип, — и совпадения
      // среди них обычное дело.
      const cur = upd[`system.skills.${skey}.grantedRank`] || actor.system.skills?.[skey]?.grantedRank || "untrained";
      const curRank = upd[`system.skills.${skey}.rank`] || actor.system.skills?.[skey]?.rank || "untrained";
      const curGrant = upd[`system.skills.${skey}.grantedRank`] || actor.system.skills?.[skey]?.grantedRank || "untrained";
      const out = skillGrantOutcome(curRank, rank);
      // grantedRank — сколько дали источники, а не сколько куплено за опыт:
      // купленный «+30» иначе стал бы бесплатным.
      upd[`system.skills.${skey}.grantedRank`] = (STEP[rank] >= (STEP[curGrant]||0)) ? rank : curGrant;
      if ((STEP[curRank]||0) < STEP[out.rank]) upd[`system.skills.${skey}.rank`] = out.rank;
      upd[`system.skills.${skey}.cost`] = 0;
      if (out.refundSteps.length) refunds.push({ skey, steps: out.refundSteps, granted: rank, had: curRank });
    } else {
      // Не распознали — раньше запись просто исчезала. Теперь копим и сообщаем
      // ГМу, чтобы опечатка в данных архетипа была видна сразу.
      unknown.push(str);
    }
  }
  // Сверка слотов «любые N»: доводим их число ровно до положенного. Лишние
  // снимаем только с невыбранных плейсхолдеров — выбранное игроком остаётся.
  for (const [gk, want] of Object.entries(wildWant)) {
    const arr   = getGroup(gk);
    const rank  = wildRank[gk] || "knows";
    const slots = arr.filter(e => e?.wildSlot);
    if (slots.length > want) {
      const free = slots.filter(e => e.wild || norm(e.specialty) === norm(WILD_SPEC));
      for (const e of free.slice(0, slots.length - want)) arr.splice(arr.indexOf(e), 1);
    } else {
      for (let i = slots.length; i < want; i++)
        arr.push({ specialty: WILD_SPEC, rank, grantedRank: rank, cost: 0, wild: true, wildSlot: true });
    }
    // Ранг слотов подтягиваем до лучшего среди источников.
    for (const e of arr) if (e?.wildSlot) {
      e.grantedRank = rank;
      if ((STEP[e.rank]||0) < STEP[rank]) e.rank = rank;
      e.cost = 0;
    }
  }
  for (const [gk, arr] of Object.entries(groupCache)) upd[`system.groupSkills.${gk}`] = arr;
  if (Object.keys(upd).length) await actor.update(upd);

  // Совпавшие Навыки на потолке: опыт за третью покупку — по одной строке в чат.
  for (const r of refunds) {
    await refundXP(actor, skillStepsCost(actor, r.skey, r.steps),
      skillReason(SKILLS_DEF[r.skey]?.label || r.skey, r.granted, r.had));
  }

  // Нераспознанное больше не теряется молча — говорим ГМу, что выдать руками.
  if (unknown.length) {
    console.warn("Warhammer DBC | Не распознаны стартовые навыки:", unknown);
    ui.notifications.warn(
      `Не распознано навыков: ${unknown.length} — выдайте вручную: ${unknown.join("; ")}`,
      { permanent: true });
  }

  const nSk = Object.keys(upd).filter(k => k.endsWith(".grantedRank")).length;
  const nGr = Object.values(groupCache).reduce((s,a)=>s+a.length,0);
  return nSk + nGr;
}

/** Диалог выбора «или»-навыков. choices — массивы {value,label}; возвращает value[]. */
function promptSkillChoices(choices) {
  if (!choices?.length) return Promise.resolve([]);
  const rows = choices.map((opts,i) =>
    `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Навык:</label><select class="wtc-sel" data-i="${i}">${opts.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select></div>`
  ).join("");
  return new Promise(resolve => {
    new Dialog({
      title: "Выбор стартовых навыков",
      content: `<form class="wh-talent-choices"><p class="wtc-hint">Архетип/раса даёт выбор — уточни:</p>${rows}</form>`,
      buttons: { ok: { label: "Применить", callback: html => {
        const res = []; html.find("select[data-i]").each((_,el)=>{ if(el.value) res.push(el.value); }); resolve(res);
      } } },
      default: "ok", close: () => resolve([])
    }, { classes:["dialog","warhammer-dbc","wh-holo","wh-talent-dialog"], width: 460 }).render(true);
  });
}

// ── Локализация специализаций (англ. данные → русский) ──
const _SPEC_RU = {
  // Чувства
  "sight":"Зрение","hearing":"Слух","smell":"Обоняние","taste":"Вкус","touch":"Осязание","all":"Все",
  // Типы оружия
  "bolt":"Болтерное","flame":"Зажигательное","grav":"Гравитонное","las":"Лазерное","launcher":"Пусковое",
  "melta":"Мельта","plasma":"Плазма","power":"Силовое","shock":"Шоковое","chain":"Цепное","bow":"Лук",
  "solid projectile":"Твердотельное","primary":"Основное","primitive":"Примитивное","exotic":"Экзотическое",
  "flechette":"Флешетты","needle":"Игольное","galvanic":"Гальваническое","rad":"Радиационное",
  // Сопротивления
  "cold":"Холод","blindness":"Слепота","deafness":"Глухота","disease":"Болезни","fear":"Страх",
  "heat":"Жар","poison":"Яды","poisons":"Яды","psychic powers":"Психосилы","stun":"Оглушение","radiation":"Радиация",
  // Знания/языки
  "imperium":"Империум","war":"Война","chaos":"Хаос","astartes":"Астартес","adeptus astartes":"Астартес",
  "adeptus mechanicus":"Механикус","mechanicus":"Механикус","daemons":"Демоны","warp":"Варп","heresy":"Ересь",
  "horus heresy and long war":"Ересь Хоруса и Долгая Война","xenos":"Ксеносы","psykers":"Псайкеры","mutants":"Мутанты",
  "heraldry":"Геральдика","codex astartes":"Кодекс Астартес","legend":"Легенды","legends":"Легенды",
  "numerology":"Нумерология","occult":"Оккультизм","beasts":"Звери","pirates":"Пираты",
  "high gothic":"Высокий Готик","low gothic":"Низкий Готик","battle cant":"Боевой Язык","battle kant":"Боевой Язык",
  "druchii":"Друкхари","lameldannar":"ЛамЭлданнар","lameldannar druchii":"ЛамЭлданнар (Друкхари)",
  "aeldari":"Аэльдари","corsair":"Корсар","eldar":"Эльдар","chaos glyphs":"Глифы Хаоса","true tongue":"Истинный Язык",
  "inquisition":"Инквизиция","navigators":"Навигаторы","xenobiology":"Ксенобиология","tactica imperialis":"Тактика Империалис"
};
const _norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/** Русское имя специализации таланта/навыка («Cold» → «Холод»). */
export function ruSpec(x) { return _SPEC_RU[_norm(x)] || String(x).trim(); }

/** Резолвит объекты расы/архетипа/субрасы/«Прошлого» по выбранным ключам мастера. */
export function resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast }) {
  const race = raceDef(raceKey);
  const arch = archetypeEntries()[archKey];
  const sub  = subraceEntries()[subraceKey] || null;
  const pastKey = pastRaceKey({ race: raceKey, ynnariPast, harlequinPast });
  const past = pastKey ? raceDef(pastKey) : null;
  return { race, arch, sub, past, pastKey };
}

/**
 * Плоская база характеристик до броска: раса (+ Прошлое) + архетип.
 *
 * Сдвиги СУБРАСЫ (charMods: Слаангор +5 A/+5 P, Мандрагора −10 I…) сюда НЕ
 * входят: предмет субрасы несёт те же числа записями Механики
 * kind:"characteristic" (ActiveEffect на Итог), и сложение ещё и в базу
 * давало +10 вместо +5 (сверка главы I, 28.09.2026). Поле charMods осталось
 * справкой для списка субрас (sheets/race-picker.mjs). `sub` в подписи
 * оставлен, чтобы не менять вызовы.
 */
// eslint-disable-next-line no-unused-vars
export function creationCharSum({ race, past, arch, sub }) {
  const sum = {};
  for (const [k, v] of Object.entries(race?.chars    || {})) sum[k] = (sum[k] || 0) + v;
  for (const [k, v] of Object.entries(past?.chars    || {})) sum[k] = (sum[k] || 0) + v;
  for (const [k, v] of Object.entries(arch?.charBonus || {})) sum[k] = (sum[k] || 0) + v;
  return sum;
}

/** Число бонусных бросков расы (по выбранным ключам мастера). */
export function creationBonusRolls(raceKey) {
  return Number(raceDef(raceKey)?.bonusRolls) || 0;
}

/** n бросков 2d10 по порядку (сырые кубики комплекта Генерации). */
export function rollCharDice(n) {
  const d = () => 1 + Math.floor(Math.random() * 10);
  return Array.from({ length: Math.max(0, Number(n) || 0) }, () => d() + d());
}

/**
 * Комплект Генерации из уже брошенных кубиков (книга, стр. 3: «бросает 2d10
 * 9+<Бонусные Броски> раз… 9 старших»): берутся первые 9+bonus бросков, из них
 * 9 старших. Тот же комплект при смене числа Бонусных Бросков («Рядовой»)
 * не перебрасывается, а пересчитывается из тех же кубиков.
 */
export function charSetFromDice(dice = [], bonusRolls = 0) {
  const vals = dice.slice(0, 9 + Math.max(0, Number(bonusRolls) || 0)).sort((a, b) => b - a).slice(0, 9);
  return { vals, sum: vals.reduce((s, v) => s + v, 0) };
}

/**
 * Бросает формулу вида «15+1d5» и кладёт бросок в чат. Стартовые Раны и
 * Бесчестие выпадают один раз на всю жизнь персонажа, и переспросить потом,
 * что там было, негде — карточка в чате показывает бросок и игроку, и столу.
 *
 * Готовое число (например, +2 при распределении Характеристик) в чат не идёт:
 * бросать нечего, а карточка «выпало 21» из ниоткуда только путала бы.
 */
export async function rollFormula(actor, formula, flavor) {
  if (formula === null || formula === undefined || formula === "") return 0;
  if (typeof formula === "number") return formula;

  try {
    const roll = await new Roll(String(formula)).evaluate();
    await roll.toMessage(
      { speaker: ChatMessage.getSpeaker({ actor }), flavor },
      { rollMode: game.settings.get("core", "rollMode") });
    return roll.total;
  } catch (e) {
    console.warn("Warhammer DBC | формула создания:", formula, e);
    return 0;
  }
}

/**
 * Как {@link rollFormula}, но «с Преимуществом»: бросает формулу N раз и
 * оставляет больший итог (module/rules/roll-advantage.mjs) — субраса вида
 * Эльданар (стр. 4, «бросает 3 раза на свой Inf и выбирает лучший»). Один
 * бросок (n≤1) ведёт себя как rollFormula. Отброшенные попытки видны в чате:
 * стол должен видеть, что было отброшено, не только итог.
 */
export async function rollFormulaAdvantage(actor, formula, n, flavor) {
  if (formula === null || formula === undefined || formula === "") return 0;
  if (typeof formula === "number") return formula;
  const rolls = Math.max(1, Number(n) || 1);
  if (rolls <= 1) return rollFormula(actor, formula, flavor);

  try {
    const evaluated = [];
    for (let i = 0; i < rolls; i++) evaluated.push(await new Roll(String(formula)).evaluate());
    const picked = pickHighest(evaluated.map(r => r.total));
    const full = `${flavor} (Преимущество ×${rolls}, отброшено: ${picked.dropped.join(", ")})`;
    await evaluated[picked.index].toMessage(
      { speaker: ChatMessage.getSpeaker({ actor }), flavor: full },
      { rollMode: game.settings.get("core", "rollMode") });
    return picked.value;
  } catch (e) {
    console.warn("Warhammer DBC | формула создания (с Преимуществом):", formula, e);
    return 0;
  }
}

/**
 * Обвязка над rollFormula/rollFormulaAdvantage для ОДНОЙ конкретной
 * характеристики: субраса может объявить `charRollAdvantage: {char, rolls}`
 * (module/data/item/subrace.mjs) — «этот бросок кидается N раз, берём
 * лучший». Без объявления или для другой характеристики — обычный одиночный
 * бросок, ничего не меняется.
 */
export async function rollFormulaForChar(actor, formula, charKey, sub, flavor) {
  const adv = sub?.charRollAdvantage;
  if (adv && adv.char === charKey && Number(adv.rolls) > 1) {
    return rollFormulaAdvantage(actor, formula, Number(adv.rolls), flavor);
  }
  return rollFormula(actor, formula, flavor);
}

/**
 * Выдаёт базовые импланты Механикум (пропуская уже имеющиеся) — из
 * компендиума, установленными (apps/mechanicus-implant-grant.mjs).
 */
export async function grantMechanicusImplants(actor) {
  const existing = actor.items.filter(i => i.type === "implant").map(i => i.name);
  const toAdd = await mechanicusImplantData(existing);
  if (toAdd.length) await actor.createEmbeddedDocuments("Item", toAdd);
  return toAdd.length;
}

/**
 * Выдаёт Черту-гейт «Mechanicum Implants / Импланты Механикум» — без неё
 * требование "Трейт Mechanicum Implants" у Элитных архетипов Механикус
 * (Архимагос, Секутор, Малагра и т.д., см. rules/elite-requirements.mjs)
 * никогда не проходит, хотя физические импланты уже выданы. Идемпотентно.
 */
export async function grantMechanicumImplantsTrait(actor) {
  const has = actor.items.some(i => i.type === "trait" && i.name === MECHANICUM_IMPLANTS_TRAIT.name);
  if (has) return 0;
  await actor.createEmbeddedDocuments("Item", [foundry.utils.deepClone(MECHANICUM_IMPLANTS_TRAIT)]);
  return 1;
}

/** Выдаёт Скитарию Боевые Латы Скитарии (броня + дефлектор) вместо имплантов Механикум. */
export async function grantSkitariiWarPlate(actor) {
  const existing = new Set(actor.items.filter(i => i.type === "implant").map(i => i.name));
  if (existing.has(SKITARII_WAR_PLATE.name)) return 0;
  await actor.createEmbeddedDocuments("Item", [foundry.utils.deepClone(SKITARII_WAR_PLATE)]);
  return 1;
}
