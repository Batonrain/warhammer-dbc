// module/rules/revenant.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ревенант, Мстительный Дух (Черта; 595-r9): Очки Мести (пул "vengeance") —
//  «при Провале любой атаки по Ненавистной цели или Заклятому Врагу заменить
//  его 1 Успехом». Ненавистная цель — по Талантам Ненависти Ревенанта
//  (predicates.mjs::hatredTargetsOf, как у Злопамятности). Заклятые Враги —
//  поимённый список ГМа, в системе его нет — эти цели стол отмечает сам.
//  Вето Духа (ГМ может запретить трату) — за столом.
// ════════════════════════════════════════════════════════════════════════════

import { hatredTargetsOf, itemHasName } from "./predicates.mjs";
import { anyTargetMatches } from "./talent-targets.mjs";
import { isItemActivated } from "./item-activation.mjs";

export const VENGEANCE_POOL = "vengeance";
export const VENGEANCE_FAIL_FLAG = "vengeanceFailSuccess";

export const hasVengefulSpirit = actor => [...(actor?.items ?? [])]
  .some(i => i?.type === "trait" && itemHasName(i, "Vengeful Spirit"));

/** Цель — Ненавистная для Ревенанта. */
export function isHatedTarget(actor, targetActor) {
  const targets = hatredTargetsOf(actor);
  return !!targetActor && targets.length > 0 && anyTargetMatches(targets, { targetActor });
}

/* ── Заклятые Враги, Оружие Отмщения, Стадии ──────────────────────────────── */
const NS = "warhammer-dbc";
export const SWORN_ENEMIES_FLAG = "swornEnemies";
export const SWORN_MAX = 8;
export const VENGEANCE_WEAPON_FLAG = "vengeanceWeapon";
export const SPIRIT_WEAPON_FLAG = "vengeanceSpirit";
export const SPIRIT_LEGACY_FLAG = "vengeanceLegacy";
export const DREAD_ABLATIVE_FLAG = "dreadFormAblative";
export const DREAD_FORM_ABLATIVE = 10;
/** Таблица Стадий Пакта (Стадии 0–5): Характеристики Духа, свойства Демонического Оружия, Мутации Наследия. */
export const SPIRIT_TABLE = { chars: [30, 34, 38, 42, 46, 50], props: [0, 1, 1, 2, 2, 3], mutations: [1, 1, 2, 2, 3, 3] };
const flagOf = (doc, key) => doc?.getFlag?.(NS, key) ?? doc?.flags?.[NS]?.[key];

/** Талант Стадии n (или null). */
export const revenantStageItem = (actor, n) => [...(actor?.items ?? [])]
  .find(i => i?.type === "talent" && itemHasName(i, `Revenant Pact Stage ${n}`)) ?? null;

/** Высшая взятая Стадия Пакта Ревенанта (0 — нет). */
export function revenantStage(actor) {
  for (let n = 5; n >= 1; n--) if (revenantStageItem(actor, n)) return n;
  return 0;
}
/** W.b Духа на Стадии. */
export const spiritWb = stage => Math.floor((SPIRIT_TABLE.chars[stage] ?? 30) / 10);

/** Заклятые Враги: [{uuid, name}]. */
export const swornEnemies = actor => { const l = flagOf(actor, SWORN_ENEMIES_FLAG); return Array.isArray(l) ? l : []; };
export const isSwornEnemy = (actor, target) => !!target?.uuid && swornEnemies(actor).some(e => e?.uuid === target.uuid);
export const isHatedOrSworn = (actor, target) => isSwornEnemy(actor, target) || isHatedTarget(actor, target);

/** В бою есть Заклятый Враг этого Ревенанта. */
export function swornInCombat(actor, combat) {
  if (!combat?.started || !swornEnemies(actor).length) return false;
  return [...(combat.combatants ?? [])].some(c => isSwornEnemy(actor, c?.actor));
}

/** Оружие Отмщения (кнопка Черты). */
export const isVengeanceWeapon = item => item?.type === "weapon" && flagOf(item, VENGEANCE_WEAPON_FLAG) === true;

/** Стадия 5: Оружие Отмщения-Наследие в его руках не тратит патроны и не отключается Haywire. */
export const vengeanceLegacyUnstoppable = (actor, item) =>
  isVengeanceWeapon(item) && !!item.system?.legacy?.active && revenantStage(actor) >= 5;

/** Свои правила атаки: Оружие Отмщения +10; Грозная Форма — переброс по Ненавистным, Преимущество по Заклятым. */
export function revenantOwnRules(actor, ctx = {}) {
  if (ctx?.kind !== "attack") return [];
  const out = [];
  if (isVengeanceWeapon(ctx.weapon) && hasVengeanceWeaponTrait(actor)) {
    out.push({ id: "revenant.vengeanceWeapon", label: "Оружие Отмщения", when: {},
      effects: [{ kind: "rollBonus", target: "attack", value: 10, auto: true, label: "Оружие Отмщения" }] });
  }
  const s2 = revenantStageItem(actor, 2);
  const target = ctx.targetActor;
  if (target && s2 && isItemActivated(s2)) {
    if (isSwornEnemy(actor, target)) {
      out.push({ id: "revenant.dreadForm.advantage", label: "Грозная Форма: Заклятый Враг", when: {},
        effects: [{ kind: "rollMode", target: "attack", mode: "keepBest", rolls: 2, label: "Грозная Форма: Преимущество по Заклятому Врагу" }] });
    } else if (isHatedTarget(actor, target)) {
      out.push({ id: "revenant.dreadForm.reroll", label: "Грозная Форма: Ненавистная цель", when: {},
        effects: [{ kind: "rollMode", target: "attack", mode: "rerollFail", rolls: 2, label: "Грозная Форма: переброс по Ненавистной цели" }] });
    }
  }
  return out;
}

/** Черта «Оружие Отмщения» у владельца. */
export const hasVengeanceWeaponTrait = actor => [...(actor?.items ?? [])]
  .some(i => i?.type === "trait" && itemHasName(i, "Vengeance Weapon"));

/** Можно ли заменить провал атаки Успехом за Месть. "" — можно, иначе причина. */
export function vengeanceFailReason({ spirit = false, hit = true, hated = false, pool = 0, used = false } = {}) {
  if (!spirit) return "нет Мстительного Духа";
  if (hit) return "атака и так попала";
  if (used) return "этот провал уже заменён";
  if (!hated) return "цель не Ненавистная";
  if ((Number(pool) || 0) < 1) return "нет Очков Мести";
  return "";
}

/* ── Грозная Форма Стадии 3 (core стр. 162, допы 20:40) ─────────────────────
 * «Грозная Форма также размывает его форму ..., что даёт штраф −10 на все атаки
 * по нему, если они полагаются на зрение, поднимающиеся до −20 на Избирательные
 * атаки. Если в бою участвует его Заклятый Враг, эти штрафы удваиваются для
 * всех, кроме его Заклятых Врагов». Грозная Форма включена — активация Таланта
 * Стадии 2 (apps/item-activation.mjs, кнопка «Грозная Форма (1 Месть)»);
 * размытие — со Стадии 3. Заклятых Врагов в системе нет: удвоение и
 * Избирательная — галочки в окне атаки, базовые −10 — сами; при отмеченных Заклятых
 * Врагах (флаг swornEnemies) удвоение считается само по участникам боя.
 */

export const DREAD_FORM_ATTACK_MOD = -10;

/** Ревенант в размытой Грозной Форме (Стадия 2 включена, Стадия 3 взята). */
export function dreadFormBlurs(target) {
  const items = [...(target?.items ?? [])];
  const stage = n => items.find(i => i?.type === "talent" && itemHasName(i, `Revenant Pact Stage ${n}`));
  const s2 = stage(2);
  return !!s2 && isItemActivated(s2) && !!stage(3);
}

/** Правила атаки по Ревенанту в Грозной Форме (источник «revenantDreadForm», sources.mjs). */
export function dreadFormAttackRules(actor, ctx = {}) {
  const target = ctx?.targetActor;
  if (ctx?.kind !== "attack" || !target || target === actor || !dreadFormBlurs(target)) return [];
  const who = target.name ?? "Ревенант";
  const marked = swornEnemies(target).length > 0;
  const doubled = marked && swornInCombat(target, globalThis.game?.combat) && !isSwornEnemy(target, actor);
  const mod = doubled ? 2 * DREAD_FORM_ATTACK_MOD : DREAD_FORM_ATTACK_MOD;
  const opt = (id, value, label) => ({ id: `revenant.dreadForm.${id}`, label, when: {},
    effects: [{ kind: "rollBonus", target: "attack", value, label }] });
  return [
    { id: "revenant.dreadForm.blur", label: `Грозная Форма (${who})`, when: {},
      effects: [{ kind: "rollBonus", target: "attack", value: mod, auto: true,
        label: `👁 Грозная Форма ${who}: −${-mod} к атакам по нему (полагаются на зрение)` }] },
    opt("called", mod, `👁 Грозная Форма ${who}: Избирательная атака — ещё −${-mod}`),
    ...(marked ? [] : [
    opt("sworn", DREAD_FORM_ATTACK_MOD, `👁 Грозная Форма ${who}: в бою его Заклятый Враг, а вы — не он (×2) — ещё −10`),
    opt("swornCalled", 2 * DREAD_FORM_ATTACK_MOD, `👁 Грозная Форма ${who}: ×2 и Избирательная — ещё −20`)])
  ];
}
