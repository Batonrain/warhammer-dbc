// module/rules/mech-formula.mjs
//
// Формула для полей «Значение»/«Рейтинг» Конструктора МЕХАНИКА — вместо
// голого числа можно вписать выражение над бонусами Характеристик персонажа,
// в точности как их даёт книга: «cor/2» (½Cor.b), «ag*2» (A.b×2),
// «ceil(cor/2)» (½Cor.b, окр.▲), «s+2». Простое число («5») по-прежнему
// работает без изменений — это тот же путь, просто с одним термом.
// «corv» — отдельный ключ для «сырого» значения Порчи (system.corruption.
// value), когда книга даёт формулу по голому «Cor», а не «Cor.b» (редко, но
// встречается — напр. радиус ауры Herald of Humility «½Cor (окр.▲)м»).
//
// НЕ через Foundry Roll: там нет умножения/деления и округления, а этим
// полям дайсы не нужны — считается один раз в момент применения записи
// (тем же путём, что applyItemMechanics/syncMechanicsEffects, apps/mechanics.mjs),
// mechRollData(actor) даёт актуальные бонусы. Дайсовые формулы (Порча, Раны,
// Слаженность) — отдельный, уже существующий путь через evalFormula/Roll,
// этот модуль их не трогает.
//
// Безопасность важна не потому, что это сетевой ввод (правит его тот же
// ГМ/игрок, что имеет право писать в предмет), а чтобы опечатка не роняла
// исполнение молча куда-то не туда: чужой JS сюда протащить нельзя — после
// подстановки ключей допустимы только цифры, точка, пробел, скобки, +-*/, и
// имена из FUNCS. Всё остальное — ошибка формулы, а не тихий 0.
//
// Чистая функция, Foundry не нужен — проверяется test/rules/mech-formula.test.mjs.

import { woundFreeCount } from "./wound-in-reality.mjs";

const CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
// «Сырые» значения характеристик — «<ключ>v», по образцу уже существовавшего
// «corv» (см. mechRollData ниже): книга местами задаёт дальности и радиусы
// ГОЛЫМ значением, а не Бонусом — «на дальность до P метров» у субмутации
// «Взор сквозь Преграды» (wdbc-kcw), «½Cor (окр.▲) м» у Herald of Humility.
// Раньше выразить это было нечем ни для одной характеристики, кроме Порчи, и
// авторы подставляли «P.b» — то есть урезали книжную дальность в ~10 раз.
const RAW_KEYS = CHAR_KEYS.map(k => `${k}v`);
// «subtier» — уровень купленной субрасы (system.subraceTier, Затупленный 1–4):
// рейтинг Blunted и штраф к максимуму Бесчестия задаются одной формулой.
// «rating» — рейтинг самой Черты-источника записи (Двусоставный (X): +X к SPD, wdbc-ird9n);
// подставляется в mechEffectData по предмету, в mechRollData(actor) его нет.
// «wound» — сколько психосил сейчас бесплатны по Ране в Реальности (rules/wound-in-reality.mjs):
// радиус её ауры «ceil(wound/(wound+1))*cor*2» равен нулю, пока бесплатных сил нет.
// «rating2» — второй рейтинг Черты-источника (Y у «Демоническое Присутствие X/Y»:
// X — штраф, Y — радиус); сейчас его подставляет только syncAuraFlag (радиус ауры).
// «x» — выбранный X цены Техночуда (system.xValue, «+3×X» Обряда Открытого Разума, пачка Ж);
// подставляет mechItemRollData у Техночуда, у прочих 0.
const KEYS = [...CHAR_KEYS, "cor", "pr", "corv", "subtier", "rating", "rating2", "wound", "deg", "x", ...RAW_KEYS];

// Каноническая нотация системы — «X.b» (resolveCharFormula, module/helpers/
// utils.mjs: WS.b, Cor.b, однобуквенные A/I/P/W/F как алиасы Ag/Int/Per/WP/Fel).
// Автор, привыкший писать «Cor.b» в формулах урона, здесь получал бы молчаливую
// ошибку — поэтому «X.b» принимается наравне с короткими ключами KEYS и
// сводится к ним ДО подстановки значений: «Cor.b» ≡ «cor», «A.b» ≡ «ag».
// «pr» не входит в эту нотацию (не бонус характеристики, у него нет своего
// «.b») — просто ещё один короткий ключ KEYS, подставляется как есть.
const DOTB_ALIASES = { a: "ag", i: "int", p: "per", w: "wp", f: "fel" };
const DOTB_RE = /(?<![a-z])(ws|bs|ag|int|per|wp|fel|inf|cor|s|t|a|i|p|w|f)\.b(?![a-z0-9])/g;
const FUNC_NAMES = ["ceil", "floor", "round", "abs"];
const SAFE_REST = /^[\d.\s()+\-*/,]*$/;

/**
 * Данные формул записи Конструктора ПРЕДМЕТА: mechRollData актора + rating предмета;
 * у психосилы «pr» — эPR каста (sustainedEpr), как у бонусов поддерживаемых сил
 * (rules/item-rules.mjs): «Burrower (PR)» Камнеходца — от мощи каста (core-6 6a);
 * «deg» — Успехи каста (sustainedDegree).
 */
export function mechItemRollData(actor, item) {
  const rd = { ...mechRollData(actor), rating: Number(item?.system?.rating) || 0 };
  if (item?.type === "psychicPower" && item.system?.sustainedEpr != null) rd.pr = Number(item.system.sustainedEpr) || 0;
  if (item?.type === "psychicPower") rd.deg = Math.max(0, Number(item.system?.sustainedDegree) || 0);
  if (item?.type === "techPower") rd.x = Math.max(0, Number(item.system?.xValue) || 0);
  return rd;
}

/**
 * Короткие алиасы книжной нотации «X.b» — бонусы характеристик + Cor.b, плюс
 * «pr» — текущий Пси-Рейтинг (system.psyker.rating, wdbc-173l: психосилы вроде
 * Godkin/Muscle Mass дают «+3×PR»/«PR» аблативных Ран). Не бонус характеристики
 * и не завязан на DOTB_RE — просто ещё один короткий ключ KEYS.
 */
export function mechRollData(actor) {
  const c = actor?.system?.characteristics || {};
  const bonus = k => Number(c[k]?.bonus) || 0;
  const data = {
    cor: Number(actor?.system?.corruptionBonus) || 0,
    pr: Number(actor?.system?.psyker?.rating) || 0,
    // «corv» — «сырое» значение Порчи (system.corruption.value), не Cor.b:
    // редкие книжные формулы радиуса/дистанции используют голое «Cor», не
    // «Cor.b» (напр. Herald of Humility «½Cor (окр.▲)м», не «Cor.b м»,
    // wdbc-1rno) — «cor» здесь исторически уже занят под Cor.b (см. шапку
    // файла), поэтому raw-значение получает отдельный ключ.
    corv: Number(actor?.system?.corruption?.value) || 0,
    subtier: Math.max(1, Number(actor?.system?.subraceTier) || 1),
    wound: woundFreeCount(actor),
    // «deg» — Успехи каста психосилы (mechItemRollData; у актора 0) — для формул вида «2 AP за Успех».
    deg: 0,
    x: 0,
    // Момент Гладиатора (rules/momentum.mjs): очки из флага актора; у остальных — 0.
    momentum: Math.max(0, Number(actor?.flags?.["warhammer-dbc"]?.momentum ?? actor?.getFlag?.("warhammer-dbc", "momentum")) || 0)
  };
  for (const k of CHAR_KEYS) {
    data[k] = bonus(k);
    // «<ключ>v» — то же, что corv, но для характеристик: книжное «P метров»
    // против «P.b метров». Берётся total (то, что игрок видит в клетке
    // характеристики), а не бонус.
    data[`${k}v`] = Number(c[k]?.total) || 0;
  }
  return data;
}

/**
 * Формула → число. Пустая строка — 0. Число без переменных — быстрый путь.
 * Бросает Error на недопустимое выражение (небезопасные символы, не число
 * в итоге) — вызывающий код решает, что делать (в Конструкторе — это
 * подсказка автору, не тихая порча данных).
 */
export function mechFormulaTotal(formula, rollData = {}) {
  const raw = String(formula ?? "").trim();
  if (raw === "") return 0;
  // Голое число проходит как есть, С дробью: «0.5» (кг Веса) — это 0.5, а не 0.
  // Усечение к целому — только у формульного пути ниже, там оно намеренное.
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);

  let expr = raw.toLowerCase();
  expr = expr.replace(DOTB_RE, (m, tok) => DOTB_ALIASES[tok] || tok);

  // Длинные ключи раньше коротких — иначе "int" срежется по "in", которого нет,
  // но, например, случайный "ins" словил бы "in" как часть себя без \b-границы.
  for (const k of [...KEYS].sort((a, b) => b.length - a.length)) {
    expr = expr.replace(new RegExp(`\\b${k}\\b`, "g"), String(Number(rollData[k]) || 0));
  }

  const withoutFuncs = expr.replace(new RegExp(FUNC_NAMES.join("|"), "g"), "");
  if (!SAFE_REST.test(withoutFuncs))
    throw new Error(`недопустимая формула Механики: «${raw}»`);

  let result;
  try {
    // eslint-disable-next-line no-new-func -- строка уже прошла проверку SAFE_REST выше
    result = new Function("ceil", "floor", "round", "abs", `"use strict"; return (${expr});`)
      (Math.ceil, Math.floor, Math.round, Math.abs);
  } catch (e) {
    throw new Error(`формула Механики не разбирается: «${raw}»`);
  }
  if (!Number.isFinite(result))
    throw new Error(`формула Механики не дала число: «${raw}»`);
  return Math.trunc(result);
}

/** То же, что mechFormulaTotal, но недопустимая формула отдаёт 0, а не бросает. */
export function mechFormulaTotalSafe(formula, rollData = {}) {
  try { return mechFormulaTotal(formula, rollData); }
  catch (e) { return 0; }
}
