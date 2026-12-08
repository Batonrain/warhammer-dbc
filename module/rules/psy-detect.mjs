// module/rules/psy-detect.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Засекание чужой манифестации психосилы (справка Аудита «Варп-зрение»,
//  п.2, 3, 5, 6, 10а; core стр. 290, 110, 326, 392, 96, 95, 434).
//
//  Книга:
//   • Пси-чутьё (стр. 290): при Успехе «до начала своего следующего Хода он
//     может засекать манифестации … психосил другими псайкерами»; объём — по
//     Успехам; свои дисциплины с Фокусом и свои выученные силы понимает сам.
//   • Warp Sight (стр. 110): «автоматически засекает все психосилы»; смысл —
//     через Forbidden Lore.
//   • Warp Whisper (стр. 96): −X к эPR → −10×X к тестам Пси-чутья на засекание;
//     в Безопасном режиме успешные тесты засекания перебрасываются.
//   • Вязь Белый Шум (стр. 434): носитель засекается автоматически, но видно
//     только факт манифестации, не природу; поддерживаемые им силы не
//     засекаются вовсе.
//   • Runic Scan (стр. 392): Warp Sight, но «только источник, направление и
//     силу»; Runic Interrupt — без этого ограничения.
//   • Психосила Warp-Sight (стр. 326): успешные тесты Пси-чутья +PR Успехов,
//     неудачные — удачные с ½PR (окр.▲).
//   • Warp Sense (стр. 95): тест Пси-чутья вне своего Хода, «если происходит
//     что-то, что он мог бы засечь».
//  Чистые функции; Foundry-обвязка — combat/psy-detect.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { testOutcome } from "./roll-outcome.mjs";

const sustainedTech = (actor, name) => [...(actor?.items ?? [])].some(i =>
  i?.type === "techPower" && i.system?.sustained && itemHasName(i, name));

/**
 * Каким Варп-зрением видит актор: "full" — полноценно, "blurred" — Runic Scan
 * («источник, направление, сила»), "" — нет. hasWarpSight — предикат (rules/
 * predicates.mjs::hasWarpSightNow), снаружи: Черта, выданная самим Runic Scan,
 * полноценным зрением не считается.
 */
export function warpSightKind(actor, hasWarpSight) {
  if (sustainedTech(actor, "Runic Interrupt")) return "full";
  const scan = [...(actor?.items ?? [])].find(i => i?.type === "techPower" && i.system?.sustained && itemHasName(i, "Runic Scan"));
  const scanId = scan?.id ?? scan?._id;
  const other = [...(actor?.items ?? [])].filter(i => !(scanId && i?.flags?.["warhammer-dbc"]?.grantedByItem === scanId));
  if (hasWarpSight({ type: actor?.type, system: actor?.system, flags: actor?.flags, items: other })) return "full";
  return scan ? "blurred" : "";
}

/**
 * Засёк ли по сохранённому Пси-чутью (метка psySenseUntilNextTurn):
 * бросок пересчитывается против Порога со штрафом Warp Whisper (−10×X).
 * @returns {{ detected: boolean, deg: number, reroll: boolean }}
 *   reroll — Безопасный режим Шёпота: успех нужно перебросить (новый бросок).
 */
export function psySenseDetects(sense, { whisperX = 0, safe = false, bonus = 0 } = {}) {
  if (!sense) return { detected: false, deg: 0, reroll: false };
  const x = Math.max(0, Number(whisperX) || 0);
  if (sense.auto) return { detected: true, deg: Math.max(1, Number(sense.deg) || 1), reroll: false };
  const rv = Number(sense.rv), thr = Number(sense.threshold);
  if (!Number.isFinite(rv) || !Number.isFinite(thr)) {
    // Метка без броска (старый формат): верим сохранённым Успехам, Шёпот — не проверить.
    return { detected: !x, deg: Math.max(1, Number(sense.deg) || 1), reroll: false };
  }
  // bonus — прибавка ко всем тестам засекания этой силы (Тёмные Искусства Чернокнижника: +40).
  const eff = thr - 10 * x + (Number(bonus) || 0);
  const out = testOutcome(rv, eff);
  if (!out.success) return { detected: false, deg: 0, reroll: false };
  // Психосила Warp-Sight: к успешному Пси-чутью +PR Успехов (bonusDeg при метке).
  const deg = out.deg + Math.max(0, Number(sense.bonusDeg) || 0);
  return { detected: true, deg, reroll: x > 0 && !!safe };
}

/**
 * Психосила Warp-Sight (поддерживается): успех +PR Успехов; провал — успех с
 * ½PR (окр.▲) Успехов.
 */
export function warpSightPowerBoost({ success, deg }, pr) {
  const p = Math.max(0, Number(pr) || 0);
  if (success) return { success: true, deg: Math.max(1, Number(deg) || 1) + p };
  return { success: true, deg: Math.max(1, Math.ceil(p / 2)) };
}

/** Поддерживает ли актор психосилу Warp-Sight (стр. 326). */
export function sustainsWarpSightPower(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "psychicPower" && i.system?.isSustained
    // В паке психосила — «Warp-Sight» (через дефис), Черта — «Warp Sight»: принимаем оба написания.
    && (itemHasName(i, "Warp-Sight") || itemHasName(i, "Warp Sight")));
}

/** Есть ли Талант Warp Sense (стр. 95). */
export function hasWarpSense(actor) {
  return [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Warp Sense"));
}

/** Что понял засёкший: "full" — силу и эффект, "discipline" — только дисциплину, "blurred", "noise". */
export function psyUnderstanding(detector, { powerName = "", discipline = "", blurred = false, whiteNoise = false, focusDisciplines = [] } = {}) {
  if (whiteNoise) return "noise";
  if (blurred) return "blurred";
  const knows = [...(detector?.items ?? [])].some(i => i?.type === "psychicPower" && powerName && itemHasName(i, powerName.split(" / ")[0]));
  if (knows) return "full";
  if (discipline && focusDisciplines.includes(discipline)) return "full";
  return "discipline";
}

/** Строка «что засечено» для засёкшего. */
export function psyDetectLine(level, { casterName = "", powerName = "", disciplineLabel = "" } = {}) {
  if (level === "noise") return `${casterName}: манифестация психосилы — природа не ясна (Белый Шум).`;
  if (level === "blurred") return `Течение Варпа от ${casterName}: источник, направление и сила — что именно, не разобрать (Руническое Сканирование).`;
  if (level === "full") return `${casterName} манифестирует «${powerName}».`;
  return `${casterName} манифестирует психосилу${disciplineLabel ? ` (${disciplineLabel})` : ""} — подробности: Forbidden Lore (Psykers).`;
}
