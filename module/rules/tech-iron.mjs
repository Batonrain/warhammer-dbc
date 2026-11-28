// module/rules/tech-iron.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Железо Техночуда (книга стр. 368, core-7 п.2): «Многие Техночудеса требуют
//  определённых имплантов… Их можно изучить, даже не имея нужного Железа, но
//  нельзя использовать без него. Качество Железа даёт бонусы или штрафы на все
//  тесты Техночудес и модификатор к I персонажа в расчёте эффектов и
//  дальности… используется модификатор наименее качественного из Железа:
//  Poor.Q −10, Good.Q +5, Best.Q +10». В разделе Компенсатора: «Модификаторы
//  от Качества Железа не применимы к тестам Компенсатора».
//
//  Решение Сергея 23 (а): Железом годится ЛЮБОЙ предмет актора с таким именем
//  (имплант, оружие — Топор Омниссии, снаряжение), а Качество берётся только у
//  Технофокуса (имплант с ironFocus); у прочих предметов оно обычное (0).
//  Имя сверяется целиком по половинам «English / Русское» (itemHasName), а не
//  подстрокой: «Axe» не должен находить любой топор.
//
//  Строка Железа — как в книге: через запятую — всё нужно; «A или B» — одно
//  из; «2+ мехадендрита», «4+ мехадендрита (кроме Оптических)» — счёт
//  Мехадендритов. Книжные сокращения (MCD) и разночтения с паком — ALIASES.
//  Модуль чистый.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { ironModForQuality, leastQuality, implantMech } from "../constants/implant-mechanics.mjs";

/** Книжное имя → имя предмета в паке (сокращения и разночтения). */
const ALIASES = {
  "noospheric emitter": "Noospheric Emitters",
  "fabricator module":  "Fabrication Module",
  "medicae mcd":        "Medicae Mechadendrite",
  "technical mcd":      "Technical Mechadendrite",
  "optical mcd":        "Optical Mechadendrite"
};
const aliasOf = name => ALIASES[String(name).trim().toLowerCase()] ?? String(name).trim();

const isMechadendrite = item => item?.type === "implant" && /mechadendrite|мехадендрит/i.test(String(item?.name ?? ""));
const isOptical = item => /optical|оптическ/i.test(String(item?.name ?? ""));

/** Разбор строки Железа в список требований (все обязательны). */
export function parseIron(str) {
  const out = [];
  for (const part of String(str ?? "").split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)) {
    if (/^нет$/i.test(part)) continue;
    const m = part.match(/^(\d+)\+\s*мехадендрит\S*\s*(\(кроме оптическ\S*\))?$/i);
    if (m) { out.push({ label: part, mechadendrites: Number(m[1]), noOptical: !!m[2] }); continue; }
    out.push({ label: part, any: part.split(/\s+или\s+/i).map(aliasOf) });
  }
  return out;
}

/**
 * Качество предмета как Железа: у Технофокуса — своё, у прочих — обычное.
 * Технофокус — тот же признак, что у списка system.techFocus (rules/character.mjs):
 * поле ironFocus импланта или запись implantMech по имени.
 */
export function ironQuality(item) {
  const focus = item?.type === "implant" && (item.system?.ironFocus || implantMech(item.name)?.ironFocus);
  return focus ? (item.system?.quality || "common") : "common";
}

/**
 * Проверка Железа у актора.
 * @returns {{ok:boolean, missing:string[], matched:{label:string, name:string, quality:string}[],
 *            quality:string|null, mod:number}} mod — модификатор наихудшего Качества (0 без Железа)
 */
export function checkIron(actor, ironStr, { focusOf = ironQuality } = {}) {
  const items = [...(actor?.items ?? [])];
  const missing = [], matched = [];
  for (const req of parseIron(ironStr)) {
    if (req.mechadendrites) {
      const mcds = items.filter(i => isMechadendrite(i) && !(req.noOptical && isOptical(i)));
      if (mcds.length < req.mechadendrites) { missing.push(req.label); continue; }
      // Качество — наихудшее из Мехадендритов, если они Технофокусы.
      const q = leastQuality(mcds.map(focusOf)) || "common";
      matched.push({ label: req.label, name: `${mcds.length} мехадендр.`, quality: q });
      continue;
    }
    const hits = items.filter(i => req.any.some(n => itemHasName(i, n)));
    if (!hits.length) { missing.push(req.label); continue; }
    // Из нескольких подходящих — лучший (Технофокус раньше простого предмета).
    const best = hits.map(i => ({ i, q: focusOf(i) }))
      .sort((a, b) => ironModForQuality(b.q) - ironModForQuality(a.q))[0];
    matched.push({ label: req.label, name: best.i.name, quality: best.q });
  }
  const quality = matched.length ? (leastQuality(matched.map(m => m.quality)) || "common") : null;
  return { ok: !missing.length, missing, matched, quality, mod: quality ? ironModForQuality(quality) : 0 };
}

/**
 * Характеристики с поправкой Качества Железа: модификатор ложится на I
 * (Характеристику), I.b пересчитывается от новой I — «Good +5 при I 47 даёт
 * I 52 и I.b 5». Прочие прибавки к I.b (Unnatural и т.п.) сохраняются.
 */
export function ironAdjustedInt(int, mod) {
  const total = Number(int?.total) || 0;
  const bonus = Number(int?.bonus) || 0;
  if (!mod) return { ...int, total, bonus };
  const nt = total + mod;
  return { ...int, total: nt, bonus: bonus + Math.floor(nt / 10) - Math.floor(total / 10) };
}
