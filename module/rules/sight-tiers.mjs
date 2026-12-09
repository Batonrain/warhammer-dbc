// module/rules/sight-tiers.mjs
// ════════════════════════════════════════════════════════════════════════════
//  СТУПЕНИ ЗАМЕТНОСТИ для масок «Инфозрение» и «Варп-зрение» (вид, UI).
//
//  Инфозрение (core стр. 368): подключённые к Ноосфере — «конструкты кода»,
//  тем величественнее, чем выше Tech-Use и Forbidden Lore (Mechanicum);
//  подключённые к воксу машины (вокс-бусины, силовая броня) — «менее чёткие
//  образы». Очки (макет v2, одобрен Сергеем 29.11):
//    подключён к Ноосфере +2;
//    Tech-Use: изучен/+10/+20/+30 → +1/+2/+3/+4 (только у подключённого —
//      без подключения персонаж в Ноосфере не виден, виден лишь его металл);
//    Forbidden Lore (Mechanicum) — так же;
//    техника / силовая броня / бионика +1.
//  Сумма 0 → нет ореола, 1–2 → I, 3–5 → II, 6–8 → III, 9+ → IV.
//  Машина без подключения не выше I — «тусклее» любого подключённого.
//
//  Варп-зрение: ступень по силе в Варпе — ПР псайкера 1–2 → I, 3–4 → II,
//  5–6 → III, 7+ → IV; демон — не ниже III, Демон-Принц — IV.
//  Носитель вязи «Белый Шум» — серая рябь без ступени ("noise").
//
//  Чистый модуль: без Foundry, проверяется test/rules/sight-tiers.test.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName, isDaemonActor, hasWarpSightNow } from "./predicates.mjs";
import { wearsPowerArmour } from "./legion-fit.mjs";

// ── Кто может включить маску кнопкой ────────────────────────────────────────

/** «👁 Инфозрение» — только подключённым к Ноосфере (core стр. 368). */
export function canInfosight(actor) {
  return !!actor?.system?.noosphereConnected;
}

const sustainedTech = (actor, names) => [...(actor?.items ?? [])].some(i => i?.type === "techPower"
  && i?.system?.sustained && names.some(n => itemHasName(i, n)));
const RUNIC_SCAN = ["Runic Scan", "Руническое Сканирование"];
const RUNIC_INTERRUPT = ["Runic Interrupt", "Руническое Прерывание"];

/** «👁 Варп-зрение»: Черта/Талант/Дар Варп-Зрения или активный Рунический Скан/Прерывание (стр. 110, 392). */
export function canWarpSight(actor) {
  return hasWarpSightNow(actor) || sustainedTech(actor, RUNIC_SCAN) || sustainedTech(actor, RUNIC_INTERRUPT);
}

/** Варп-зрение только от Рунического Скана — «очень размытое» (core стр. 392). */
export function warpBlurred(actor) {
  return !hasWarpSightNow(actor) && !sustainedTech(actor, RUNIC_INTERRUPT) && sustainedTech(actor, RUNIC_SCAN);
}

/** Ступень навыка по рангу: изучен(+0) 1, +10 2, +20 3, +30 4, не изучен 0. */
export const RANK_STEP = Object.freeze({ knows: 1, trained: 2, veteran: 3, expert: 4 });

export const ROMAN = Object.freeze(["", "I", "II", "III", "IV"]);

const step = r => RANK_STEP[r] ?? 0;

/** Лучшая ступень Tech-Use (свой ранг или выданный источником). */
export function techUseStep(actor) {
  const s = actor?.system?.skills?.techUse ?? {};
  return Math.max(step(s.rank), step(s.grantedRank));
}

/** Лучшая ступень Forbidden Lore (Mechanicum) среди специализаций группы. */
export function mechanicumLoreStep(actor) {
  const list = actor?.system?.groupSkills?.forbiddenLore;
  if (!Array.isArray(list)) return 0;
  return list
    .filter(e => /mechanicum|механикум/i.test(`${e?.specKey || ""} ${e?.specialty || ""} ${e?.name || ""}`))
    .reduce((m, e) => Math.max(m, step(e?.rank)), 0);
}

/** «Металл» в Ноосфере: техника, силовая броня или бионика. */
export function hasMachinePresence(actor) {
  if (!actor) return false;
  if (actor.type === "vehicle" || actor.type === "ship") return true;
  if (wearsPowerArmour(actor)) return true;
  return [...(actor.items ?? [])].some(i => i?.type === "cybernetic" || i?.type === "implant");
}

/** Очки заметности Инфозрения с разбивкой (для подсказки). */
export function infoScoreParts(actor) {
  const parts = [];
  const connected = !!actor?.system?.noosphereConnected;
  if (connected) {
    parts.push({ label: "Подключён к Ноосфере", value: 2 });
    const tu = techUseStep(actor);
    if (tu) parts.push({ label: "Tech-Use", value: tu });
    const fl = mechanicumLoreStep(actor);
    if (fl) parts.push({ label: "Forbidden Lore (Mechanicum)", value: fl });
  }
  if (hasMachinePresence(actor)) parts.push({ label: "Техника / силовая броня / бионика", value: 1 });
  return { total: parts.reduce((s, p) => s + p.value, 0), parts };
}

/** Сумма очков → ступень 0–IV. */
export function infoTierFromScore(score) {
  const s = Number(score) || 0;
  if (s <= 0) return 0;
  if (s <= 2) return 1;
  if (s <= 5) return 2;
  if (s <= 8) return 3;
  return 4;
}

export function infoTier(actor) {
  return infoTierFromScore(infoScoreParts(actor).total);
}

/** ПР → ступень Варпа. */
export function warpTierFromPR(pr) {
  const p = Number(pr) || 0;
  if (p <= 0) return 0;
  if (p <= 2) return 1;
  if (p <= 4) return 2;
  if (p <= 6) return 3;
  return 4;
}

/** Носит вязь «Белый Шум» (core стр. 434). */
export function wearsWhiteNoise(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "runicWeave"
    && itemHasName(i, "Белый Шум"));
}

/** Ступень в Варп-зрении: 0–4 или "noise" (Белый Шум). */
export function warpTier(actor) {
  if (!actor) return 0;
  if (wearsWhiteNoise(actor)) return "noise";
  const byPR = warpTierFromPR(actor.system?.psyker?.rating);
  if (actor.type === "demonPrince") return 4;
  if (isDaemonActor(actor)) return Math.max(3, byPR);
  return byPR;
}

/** Ступень → вид ореола: колец, вращение, фон-свечение. */
export function haloSpec(tier) {
  const t = Number(tier) || 0;
  return {
    rings: t >= 4 ? 3 : (t >= 3 ? 2 : (t >= 1 ? 1 : 0)),
    animated: t >= 3,
    backGlow: t >= 4
  };
}
