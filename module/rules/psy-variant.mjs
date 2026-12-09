// module/rules/psy-variant.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ВЫБОР ВАРИАНТА ПСИХОСИЛЫ (UI, макет Псайканы вариант А, одобрен Сергеем
//  30.11). Общее окно «один эффект, на 5+ Успехов — два» — первым его берёт
//  Клеточный Контроль (стр. 332), дальше Усиленные Чувства, Лепка Плоти и др.
//  Здесь чистая часть: тип отметки, текст плашки, какие пункты гаснут, и
//  подписи Клеточного Контроля для окна и строки на листе. Окно —
//  apps/psy-variant-choice.mjs; правила выбора — rules/cellular-control.mjs (Код).
// ════════════════════════════════════════════════════════════════════════════

import { CELLULAR_OPTIONS, CELLULAR_FLAG } from "./cellular-control.mjs";

/** Лимит 1 — кружки (радио), больше — галочки. */
export function variantInputType(limit) {
  return Number(limit) > 1 ? "checkbox" : "radio";
}

const plural = n => (n === 1 ? "один эффект" : (n === 2 ? "два эффекта" : `${n} эффекта`));
const succ = n => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "Успех";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "Успеха";
  return "Успехов";
};

/** Плашка сверху окна. */
export function variantPlate(deg, limit) {
  const d = Math.max(0, Number(deg) || 0);
  return `Манифестация успешна: ${d} ${succ(d)} → можно выбрать ${plural(Number(limit) || 1)}`;
}

/** Ключи, которые гаснут: лимит галочек набран — остальные недоступны. */
export function variantDisabled(keys, selected, limit) {
  const sel = new Set(selected ?? []);
  if (Number(limit) <= 1 || sel.size < Number(limit)) return new Set();
  return new Set((keys ?? []).filter(k => !sel.has(k)));
}

/** Короткие подписи (строка на листе) и подсказки (мелко под пунктом в окне). */
export const CELLULAR_UI = Object.freeze({
  poison:      { short: "яды",             hint: "Иммунитет к ядам; неудачные тесты на заражение болезнью перебрасываются — даже проваленные до манифестации." },
  fatigue:     { short: "Усталость",       hint: "Эффекты Усталости не действуют." },
  temperature: { short: "холод/жара",      hint: "Экстремальный холод и жар не требуют тестов и не вредят." },
  vacuum:      { short: "давление/вакуум", hint: "Высокое давление и вакуум не вредят." },
  breath:      { short: "без кислорода",   hint: "Можно обходиться без кислорода (удушье, отравленный воздух)." },
  sprint:      { short: "Sprint",          hint: "Талант Sprint; бег не даёт Усталости." }
});

/** Варианты Клеточного Контроля для окна: {key, label, hint}. */
export function cellularVariantOptions() {
  return Object.entries(CELLULAR_OPTIONS).map(([key, o]) => ({ key, label: o.label, hint: CELLULAR_UI[key]?.hint ?? "" }));
}

export function isCellularPower(item) {
  return item?.type === "psychicPower" && /cellular control|клеточный контроль/i.test(String(item?.name ?? ""));
}

/** Строка на листе у поддерживаемого Клеточного Контроля: что выбрано и можно ли выбрать. */
export function cellularRow(item) {
  if (!isCellularPower(item) || !item.system?.isSustained) return null;
  const raw = item.flags?.["warhammer-dbc"]?.[CELLULAR_FLAG];
  const keys = (Array.isArray(raw) ? raw : []).filter(k => CELLULAR_UI[k]);
  return { uuid: item.uuid ?? "", picked: keys.length > 0, text: keys.length ? keys.map(k => CELLULAR_UI[k].short).join(", ") : "эффект не выбран" };
}
