// module/rules/cellular-control.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Клеточный Контроль / Cellular Control (стр. 332): «Псайкер получает один из
//  следующих эффектов (на 5+ Успехов он может выбрать два)»:
//    poison      — иммунитет к ядам и переброс неудачных тестов на заражение болезнью;
//    fatigue     — иммунитет к эффектам Усталости;
//    temperature — иммунитет к эффектам экстремального холода или жары;
//    vacuum      — иммунитет к высокому давлению или вакууму;
//    breath      — возможность обходиться без кислорода;
//    sprint      — Талант Sprint и иммунитет к получению Усталости от бега.
//
//  ТОЧКА ВХОДА ДЛЯ UI (окно выбора при касте — макет у Сергея): выбор хранится
//  флагом на САМОЙ силе — flags.warhammer-dbc.cellularChoice = ["poison", …]
//  (не больше cellularChoiceLimit(Успехи) ключей; setCellularChoice в
//  combat/cellular-control.mjs). Пока сила поддерживается, источник правил
//  «cellularControl» (rules/sources.mjs) выдаёт актору возможности ниже;
//  снято поддержание — возможности пропадают сами.
//
//  Чистый модуль.
// ════════════════════════════════════════════════════════════════════════════

export const CELLULAR_FLAG = "cellularChoice";

/** Возможности, которые читают системы (каждая — своим читателем, см. capabilities.mjs). */
export const CELLULAR_OPTIONS = {
  poison:      { label: "Иммунитет к ядам и переброс заражения болезнью", effects: [{ kind: "grantFlag", target: "poison.immune" }, { kind: "grantFlag", target: "disease.infectReroll" }] },
  fatigue:     { label: "Иммунитет к эффектам Усталости",                 effects: [{ kind: "grantFlag", target: "fatigue.immune" }] },
  temperature: { label: "Иммунитет к экстремальному холоду и жаре",       effects: [{ kind: "grantFlag", target: "env.temperatureImmune" }] },
  vacuum:      { label: "Иммунитет к высокому давлению и вакууму",        effects: [{ kind: "grantFlag", target: "env.vacuumImmune" }] },
  breath:      { label: "Обходится без кислорода",                        effects: [{ kind: "grantFlag", target: "env.noBreath" }] },
  sprint:      { label: "Талант Sprint и бег без Усталости",              effects: [{ kind: "grantFlag", target: "speed.core.sprint" }, { kind: "grantFlag", target: "fatigue.noRunFatigue" }] }
};

/** Сколько эффектов можно выбрать: 1, на 5+ Успехов — 2. */
export function cellularChoiceLimit(deg) {
  return Number(deg) >= 5 ? 2 : 1;
}

/** Чистит выбор: только известные ключи, без повторов, не больше лимита. */
export function normalizeCellularChoice(keys, deg) {
  const out = [];
  for (const k of keys ?? []) if (CELLULAR_OPTIONS[k] && !out.includes(k)) out.push(k);
  return out.slice(0, cellularChoiceLimit(deg));
}

const isCellular = i => i?.type === "psychicPower" && /cellular control|клеточный контроль/i.test(String(i?.name ?? ""));

/** Источник правил: возможности выбранных эффектов поддерживаемого Клеточного Контроля. */
export function cellularControlRules(actor) {
  const rules = [];
  for (const p of [...(actor?.items ?? [])]) {
    if (!isCellular(p) || !p.system?.isSustained) continue;
    const keys = p.flags?.["warhammer-dbc"]?.[CELLULAR_FLAG] ?? [];
    for (const k of Array.isArray(keys) ? keys : []) {
      const opt = CELLULAR_OPTIONS[k];
      if (!opt) continue;
      rules.push({ id: `cellularControl.${k}`, label: `Клеточный Контроль: ${opt.label}`,
        effects: opt.effects.map(e => ({ ...e })) });
    }
  }
  return rules;
}
