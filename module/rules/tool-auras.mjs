// module/rules/tool-auras.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Инструменты с аурой вокруг носителя (core стр. 261; справка Аудита
//  «Инструменты» раздел 2). Включаются кнопкой предмета (флаг <ключ>On).
//
//  Нуль Жезл (флаг nullRod, вкл. nullRodOn): «При активации дает всем псайкерам
//    в радиусе 10м (в т.ч. союзным) штраф –30 на психотесты и –10 на все
//    остальные тесты». «Персонаж, который держит в руках Нуль Жезл не может
//    манифестировать психосилы» — держит = включил или взял в руку (heldHand).
//    Пассивные +30 к встречным против психосил — запись Конструктора на предмете.
//  Стаммер (флаг stummer, вкл. stummerOn): «Все тесты на скрытное передвижение
//    в этом радиусе [30 м] получают бонус +20, а все тесты слуха – штраф –20».
//    Poor — слух −40, Good/Best — −10.
//  Хрустальный Шпиль (rules/crystal-spire.mjs): 20 м — психотест и тест ритуала
//    +20, каждый следующий шпиль +10 (складываются); Феномены — в psychic.mjs
//    и apps/ritual-cast.mjs.
//  Несколько одинаковых аур не складываются — берётся сильнейшая (кроме Шпиля).
// ════════════════════════════════════════════════════════════════════════════

import { activeSpiresOf, spireBonus, SPIRE_RADIUS } from "./crystal-spire.mjs";

const NS = "warhammer-dbc";
export const NULL_ROD_RADIUS = 10;
export const STUMMER_RADIUS = 30;

const on = (item, key) => !!item?.flags?.[NS]?.[key] && !!item?.flags?.[NS]?.[`${key}On`];
const isPsyker = a => !!a?.system?.isPsyker || (Number(a?.system?.psyker?.rating) || 0) >= 1;

/** Включённые инструменты key у актора. */
export function activeToolsOf(actor, key) {
  return [...(actor?.items ?? [])].filter(i => on(i, key));
}

/** Держит Нуль Жезл (включён или в руке) — манифестировать нельзя. */
export function nullRodHeld(actor) {
  return [...(actor?.items ?? [])].find(i => i?.flags?.[NS]?.nullRod
    && (i.flags[NS].nullRodOn || i.flags[NS].heldHand)) ?? null;
}

/** Стаммер: штраф слуху по Качеству. */
export function stummerHearing(item) {
  const q = item?.system?.quality;
  return q === "poor" ? -40 : q === "good" || q === "best" ? -10 : -20;
}

/**
 * Правила аур инструментов для актора. sources — [{ actor, distance }] (сам актор — 0 м).
 * ctx — контекст теста (kind: "power" — психотест).
 */
export function toolAuraRules(actor, sources = [], ctx = {}) {
  const rules = [];
  // Нуль Жезл — только псайкерам.
  if (isPsyker(actor)) {
    const rod = sources.find(s => s.distance <= NULL_ROD_RADIUS && activeToolsOf(s.actor, "nullRod").length);
    if (rod) {
      const who = rod.actor === actor ? "" : ` (${rod.actor?.name ?? ""})`;
      if (ctx?.kind === "power") {
        const label = `Нуль Жезл${who}: психотест −30`;
        rules.push({ id: "tool.nullRod.power", label, when: {}, effects: [{ kind: "rollBonus", target: "power", value: -30, auto: true, label }] });
      } else {
        const label = `Нуль Жезл${who}: −10 (варп-помехи)`;
        rules.push({ id: "tool.nullRod.other", label, when: {}, effects: [{ kind: "rollBonus", target: "all", value: -10, auto: true, label }] });
      }
    }
  }
  // Хрустальный Шпиль — психосилы и ритуалы всех в 20 м.
  if (ctx?.kind === "power" || ctx?.ritual) {
    const n = sources.filter(s => s.distance <= SPIRE_RADIUS).reduce((k, s) => k + activeSpiresOf(s.actor).length, 0);
    if (n) {
      const value = spireBonus(n);
      const label = `Хрустальный Шпиль${n > 1 ? ` ×${n}` : ""}: +${value}`;
      rules.push({ id: "tool.crystalSpire", label, when: {}, effects: [{ kind: "rollBonus", target: ctx?.kind === "power" ? "power" : "ritual", value, auto: true, label }] });
    }
  }
  // Стаммер — всем в радиусе.
  const stummers = sources.filter(s => s.distance <= STUMMER_RADIUS).flatMap(s => activeToolsOf(s.actor, "stummer"));
  if (stummers.length) {
    const pen = Math.min(...stummers.map(stummerHearing));
    rules.push({ id: "tool.stummer.stealth", label: "Стаммер: скрытное передвижение +20", when: {},
      effects: [{ kind: "rollBonus", target: "skill:stealth", value: 20, auto: true, label: "Стаммер: скрытное передвижение +20" }] });
    rules.push({ id: "tool.stummer.hearing", label: `Стаммер: слух ${pen}`, when: { testSense: ["hearing"] },
      effects: [{ kind: "rollBonus", target: "all", value: pen, auto: true, label: `Стаммер: слух ${pen}` }] });
  }
  return rules;
}
