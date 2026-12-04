// module/rules/attacked-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Штрафы атакующему от защиты ЦЕЛИ (пачка Ж, Техночудеса стр. 376–392):
//   • Голографическая Вуаль (сам техножрец, пока в Процессах): стрелковые
//     атаки по нему −I.b×3, рукопашные −I.b×2; Избирательная — ×2;
//   • Саванпсалм (Императив на целях): стрелковые −20, рукопашные −10; Избирательная — ×2.
//  Источник «attackedMods» (sources.mjs): при атаке (ctx.kind "attack") по
//  ctx.targetActor собираются описания:
//   – flags.warhammer-dbc.attackedMods на активном Техночуде цели — формулы от I.b цели;
//   – attackedMods в бонусах активного Императива цели (rules/imperative.mjs) — числа.
//  Формат: { ranged, melee, label }. Основной штраф — сам (auto), удвоение за
//  Избирательную — галочкой. Модуль чистый: активность чуда и формулы — снаружи.
//  Не моделируется: «если атакующий не полагается на зрение» (Blind Fighting,
//  тепловое зрение) и «с упора — как рукопашная» у Вуали (решает ГМ).
// ════════════════════════════════════════════════════════════════════════════

/**
 * Правила атаки по цели с защитами descs.
 * @param {{ranged:number, melee:number, label:string}[]} descs
 */
export function attackedModRules(descs, who = "цель", { kind = "attack" } = {}) {
  const out = [];
  descs.forEach((d, i) => {
    // Психотест, основная цель которого — носитель (Аметист Искажения): своя область «power».
    const pairs = kind === "power" ? [["power", Number(d.power) || 0, "психотесты"]]
      : [["weapon:ranged", Number(d.ranged) || 0, "стрелковые"], ["weapon:melee", Number(d.melee) || 0, "рукопашные"]];
    for (const [target, value, what] of pairs) {
      if (!value) continue;
      const base = `${d.label} (${who}): ${what}${kind === "power" ? "" : " атаки"}`;
      // ask — штраф с условием, которого система не видит (Хамелеолиновый Плащ: «не совершал физических
      // действий с начала прошлого Хода») — галочкой с подписью условия, не сам.
      const cond = d.ask ? ` (${d.ask})` : "";
      out.push({ id: `attacked.${i}.${target}`, label: base + cond, when: {},
        effects: [{ kind: "rollBonus", target, value, ...(d.ask ? {} : { auto: true }), label: `${base} ${value}${cond}` }] });
      if (kind === "power" || d.calledDouble === false) continue;
      out.push({ id: `attacked.${i}.${target}.called`, label: `${base}: Избирательная ×2`, when: {},
        effects: [{ kind: "rollBonus", target, value, label: `${base}: Избирательная — ещё ${value}` }] });
    }
  });
  return out;
}

/**
 * Описания защит цели. evalFormula(item, formula) — число (снаружи: mechFormulaTotalSafe
 * от данных цели); isActive(item) — активно ли чудо (apps/effects.mjs::isItemActive).
 */
export function attackedModsOf(target, { isActive = () => true, evalFormula = (_i, f) => Number(f) || 0, imperative = null } = {}) {
  const out = [];
  for (const item of target?.items ?? []) {
    const m = item?.flags?.["warhammer-dbc"]?.attackedMods;
    if (!m || !isActive(item)) continue;
    // byQuality — числа по Качеству предмета (Аметист Искажения: Good −20, Best −25).
    const q = m.byQuality?.[item.system?.quality] ?? {};
    const v = k => evalFormula(item, q[k] ?? m[k]);
    const d = { label: m.label || item.name, ranged: v("ranged"), melee: v("melee") };
    if (m.power != null || q.power != null) d.power = v("power");
    if (q.ask ?? m.ask) d.ask = String(q.ask ?? m.ask);
    if (m.calledDouble === false) d.calledDouble = false;
    out.push(d);
  }
  const im = imperative?.attackedMods;
  if (im) out.push({ label: im.label || imperative.label || "Императив", ranged: Number(im.ranged) || 0, melee: Number(im.melee) || 0 });
  return out;
}
