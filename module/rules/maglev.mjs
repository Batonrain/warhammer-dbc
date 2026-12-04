// module/rules/maglev.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Маглев-Техночудеса (Мотивотеургия, core стр. 374, 7-core). Чистая логика.
//
//  Автокефалия: «Он может использовать I вместо S во встречных тестах против
//  Борьбы и попыток сдвинуть себя с места или сбить с ног» — вариант
//  сопротивления того же Навыка от Интеллекта в окне встречного теста
//  (combat/opposed-contest.mjs), где сопротивление идёт от Силы.
//
//  Доктрина Сераф: «Когда Доктрина активна одновременно с любым Маглев
//  Техночудом, дающим Трейты Flyer или Hoverer, техножрец может использовать I
//  вместо A во всех тестах движений (включая Уклонение и Вольт)» — разница
//  I−A (если I выше) прибавкой без галочки к Уклонению и Акробатике.
//  «Раз в Раунд 1⚡ — Уклонение без Реакции» — seraphFreeDodgeReady: окно
//  Уклонения (combat/defense.mjs) предлагает его до траты Реакции.
// ════════════════════════════════════════════════════════════════════════════

export const AUTOCEPHALY_KEY = "maglev.autocephaly";

const total = (a, k) => Number(a?.system?.characteristics?.[k]?.total) || 0;
const inProcess = i => i?.type === "techPower" && !!i.system?.sustained;
const nameHas = (i, s) => String(i?.name ?? "").toLowerCase().includes(s);

/**
 * Варианты сопротивления от I вместо S (Автокефалия).
 * @param {(actor:object, key:string)=>boolean} has
 */
export function autocephalyResistOptions(actor, opts = [], has) {
  if (!has?.(actor, AUTOCEPHALY_KEY)) return [];
  const out = [];
  for (const o of opts) {
    const sBased = o.char === "s" || (!o.char && o.skill === "athletics");
    if (!sBased) continue;
    const alt = { skill: o.skill || "", char: "int", mod: Number(o.mod) || 0 };
    if (![...opts, ...out].some(x => (x.skill || "") === alt.skill && x.char === "int")) out.push(alt);
  }
  return out;
}

/** Маглев-чудо в Процессах, дающее Flyer/Hoverer. */
function maglevFlight(actor) {
  return [...(actor?.items ?? [])].some(i => inProcess(i) && nameHas(i, "maglev")
    && (i.flags?.["warhammer-dbc"]?.mechanics ?? []).some(g => (g?.entries ?? [])
      .some(e => e?.kind === "trait" && /flyer|hoverer/i.test(String(e.sourceName ?? "")))));
}

/** Метка «раз в Раунд» для бесплатного Уклонения Серафа (rules/cooldown.mjs). */
export const SERAPH_DODGE_FLAG = "maglev.seraphFreeDodge";

/** Сераф может уклониться без Реакции за 1⚡ (Доктрина и Маглев-полёт в Процессах, ⚡ ≥ 1). Частоту проверяет вызывающий. */
export function seraphFreeDodgeReady(actor) {
  if (![...(actor?.items ?? [])].some(i => inProcess(i) && nameHas(i, "doctrina seraph"))) return false;
  return maglevFlight(actor) && (Number(actor?.system?.energy?.value) || 0) >= 1;
}

/** Правила Доктрины Сераф (источник «doctrinaSeraph», sources.mjs). */
export function seraphRules(actor) {
  if (![...(actor?.items ?? [])].some(i => inProcess(i) && nameHas(i, "doctrina seraph"))) return [];
  if (!maglevFlight(actor)) return [];
  const value = total(actor, "int") - total(actor, "ag");
  if (value <= 0) return [];
  const label = "Доктрина Сераф: I вместо A";
  return [{ id: "maglev.doctrinaSeraph", label, when: {},
    effects: [{ kind: "rollBonus", target: ["skill:dodge", "skill:acrobatics"], value, auto: true, label }] }];
}
