// module/rules/gear-power-aura.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряжение с аурой на психотесты вокруг носителя (справка Аудита
//  «Снаряжение» С-3, core стр. 249): Ошейник Кхорна — «Даёт штраф –30 на
//  любые психотесты в радиусе 16 м» (Poor.Q: «Не имеет ауры –30»).
//
//  Данные — flags.warhammer-dbc.powerAura на предмете: { radius, value, label,
//  byQuality: { poor: { value: 0 } } }. Предмет должен быть активен (надет —
//  apps/effects.mjs::isItemActive). Источник правил «gearPowerAura»
//  (rules/sources.mjs) ищет носителей на сцене в радиусе от псайкера (сам
//  носитель — 0 м); несколько аур не складываются — берётся сильнейшая.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Аура предмета с учётом Качества (null — нет или нулевая). */
export function powerAuraOf(item) {
  const a = item?.flags?.[NS]?.powerAura;
  if (!a) return null;
  const q = a.byQuality?.[item.system?.quality] ?? {};
  const value = Number(q.value ?? a.value) || 0;
  const radius = Number(q.radius ?? a.radius) || 0;
  return value && radius > 0 ? { value, radius, label: a.label || item.name } : null;
}

/**
 * Правило на психотест: sources — [{ item, holder, distance }] (м). Действует сильнейшая аура,
 * в радиус которой попал псайкер.
 */
export function powerAuraRules(sources = []) {
  let best = null;
  for (const s of sources) {
    const a = powerAuraOf(s.item);
    if (!a || !(Number(s.distance) <= a.radius)) continue;
    if (!best || Math.abs(a.value) > Math.abs(best.value)) best = { ...a, holder: s.holder ?? "" };
  }
  if (!best) return [];
  const label = `${best.label}${best.holder ? ` (${best.holder})` : ""}: психотесты в ${best.radius} м`;
  return [{ id: "gear.powerAura", label, when: {}, effects: [{ kind: "rollBonus", target: "power", value: best.value, auto: true, label }] }];
}
