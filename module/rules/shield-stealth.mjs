// module/rules/shield-stealth.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Штрафы Скрытности от включённых силовых щитов (core стр. 241, пачка Г
//  stealth-3-core). Чистая логика; источник «shieldStealth» (sources.mjs).
//   • Рефрактор — «слабое синее свечение … штраф −10 на тесты Stealth»;
//   • Мерцающие Робы — «−20 на тесты Stealth, если поверх них не носить
//     плащ, сюрко или табард» (надетый предмет с таким именем снимает штраф);
//   • Генератор Силового Щита — «−10, который поднимается до −30 в полутьме и
//     темноте»: −10 без галочки, ещё −20 галочкой «в темноте».
// ════════════════════════════════════════════════════════════════════════════

const nameOf = i => String(i?.name ?? "").toLowerCase();
const isOn = i => i?.type === "forcefield" && !!i.system?.equipped && (i.system?.status ?? "active") === "active";

const COVER_RE = /cloak|surcoat|tabard|плащ|сюрко|табард/;

/** Надет ли плащ/сюрко/табард поверх роб. */
function wearsCover(actor) {
  return [...(actor?.items ?? [])].some(i => (i.type === "armor" || i.type === "gear") && !!i.system?.equipped && COVER_RE.test(nameOf(i)));
}

/** Правила Скрытности от щитов актора. */
export function shieldStealthRules(actor) {
  const out = [];
  const push = (id, label, value, auto = true) => out.push({ id: `shieldStealth.${id}`, label, when: {},
    effects: [{ kind: "rollBonus", target: "skill:stealth", value, label, ...(auto ? { auto: true } : {}) }] });
  for (const i of actor?.items ?? []) {
    if (!isOn(i)) continue;
    const n = nameOf(i);
    if (/^refractor|рефрактор/.test(n) && !/archeotech|археотех/.test(n)) push(`refractor.${i.id}`, `${i.name}: свечение`, -10);
    else if (/shimmering robes|мерцающие робы/.test(n) && !wearsCover(actor)) push(`robes.${i.id}`, `${i.name}: без плаща`, -20);
    else if (/power field generator|генератор силового щита/.test(n)) {
      push(`pfg.${i.id}`, `${i.name}: свечение`, -10);
      push(`pfgDark.${i.id}`, `${i.name}: в полутьме и темноте`, -20, false);
    }
  }
  return out;
}
