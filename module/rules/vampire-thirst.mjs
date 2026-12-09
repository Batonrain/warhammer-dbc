// module/rules/vampire-thirst.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вампир: укус с Реакциями и Unnatural S/T/A за Жажду (595-r7; core,
//  «Элитные Архетипы → Вампир», стр. 157–158). Чистая часть; кнопки —
//  combat/vampire-thirst.mjs.
//
//  Укус (Черта Жажда): 2d10 в W, 1 Обескровливание, +1 Жажда; со Стадии 1 —
//  3d10/2/2. Стадия 2: «потратить 1 Реакцию — ещё 1d10 в W и 1 Обескровливания,
//  ещё 1 Жажды»; Стадия 3 — по 2d10/2/2 за Реакцию; Стадия 4 — до 2 Реакций.
//
//  Unnatural за Жажду (Стадия 1): «1 Жажды — Трейт Unnatural S, T или A (+1)
//  на 1 минуту (12 Раундов), складываясь до максимума +2 в каждом… На более
//  высоких Стадиях может поднимать рейтинг одного Unnatural S/T/A до максимума
//  из таблицы» (нет/2/2/3/3/4). Срок: Стадия 3 — ½Cor.b (окр.▲) минут,
//  Стадия 4+ — Cor.b минут (не меньше минуты). Метка THIRST_UNNATURAL_FLAG
//  { s|t|a: { n, until } } — until по «Летоисчислению» (секунды мира);
//  rules/character.mjs прибавляет действующие n к traitCharBonus.
// ════════════════════════════════════════════════════════════════════════════

import { hasItemNamed } from "./req-atom.mjs";
import { itemHasName } from "./predicates.mjs";
import { isItemActivated } from "./item-activation.mjs";

export const THIRST_UNNATURAL_FLAG = "thirstUnnatural";
export const THIRST_CHARS = Object.freeze(["s", "t", "a"]);
const STAGE_UNNATURAL_MAX = [0, 2, 2, 3, 3, 4];

export const hasThirst = a => hasItemNamed(a, "The Thirst", ["trait"]);

/** Стадия Пакта Вампира (0 — нет Стадий; нет Черты Жажда — 0). */
export function vampireStage(actor) {
  if (!hasThirst(actor)) return 0;
  let st = 0;
  for (const i of actor?.items ?? []) {
    if (i?.type !== "talent") continue;
    const m = String(i.name ?? "").match(/^Pact Stage (\d)/i);   // не «Cogitor/Maester Pact Stage N»
    if (m) st = Math.max(st, Number(m[1]));
  }
  return Math.min(5, st);
}

/** Укус: база и прибавка за каждую потраченную Реакцию. */
export function biteProfile(stage) {
  const s = Number(stage) || 0;
  const base = s >= 1 ? { dice: 3, bleed: 2, thirst: 2 } : { dice: 2, bleed: 1, thirst: 1 };
  const perReaction = s >= 3 ? { dice: 2, bleed: 2, thirst: 2 } : s >= 2 ? { dice: 1, bleed: 1, thirst: 1 } : null;
  const maxReactions = s >= 4 ? 2 : s >= 2 ? 1 : 0;
  return { base, perReaction, maxReactions };
}

/** Итог укуса при n потраченных Реакциях. */
export function biteTotals(stage, reactions = 0) {
  const p = biteProfile(stage);
  const n = Math.max(0, Math.min(p.maxReactions, Number(reactions) || 0));
  const add = k => p.base[k] + n * (p.perReaction?.[k] ?? 0);
  return { reactions: n, dice: add("dice"), bleed: add("bleed"), thirst: add("thirst") };
}

/** Срок Unnatural за Жажду в секундах мира. */
export function thirstUnnaturalSeconds(stage, corBonus) {
  const cb = Math.max(0, Number(corBonus) || 0);
  if (stage >= 4) return Math.max(1, cb) * 60;
  if (stage >= 3) return Math.max(1, Math.ceil(cb / 2)) * 60;
  return 60;
}

/** Действующий рейтинг Unnatural от Жажды по характеристике. */
export function thirstUnnaturalBonus(flag, char, now = 0) {
  const e = flag?.[char];
  return e && Number(e.until) > Number(now) ? Math.max(0, Number(e.n) || 0) : 0;
}

/** Потолок для характеристики: +2, и одна — до максимума Стадии (со Стадии 3). */
export function thirstUnnaturalCap(flag, char, stage, now = 0) {
  const top = STAGE_UNNATURAL_MAX[Math.min(5, Math.max(0, stage))] ?? 0;
  if (top <= 2) return top;
  const other = THIRST_CHARS.find(c => c !== char && thirstUnnaturalBonus(flag, c, now) > 2);
  return other ? 2 : top;
}

/** Поднять на +1 (1 Жажда). @returns {{ok, flag, n, reason}} */
export function thirstUnnaturalRaise(flag, char, { stage = 0, now = 0, seconds = 60 } = {}) {
  if (!THIRST_CHARS.includes(char)) return { ok: false, reason: "только S, T или A" };
  if (stage < 1) return { ok: false, reason: "нужна Стадия Пакта 1" };
  const cur = thirstUnnaturalBonus(flag, char, now);
  const cap = thirstUnnaturalCap(flag, char, stage, now);
  if (cur >= cap) return { ok: false, reason: `уже максимум +${cap}` };
  const n = cur + 1;
  return { ok: true, n, flag: { ...(flag ?? {}), [char]: { n, until: Number(now) + Number(seconds) } } };
}

/** Досрочно уменьшить на 1. */
export function thirstUnnaturalDrop(flag, char, now = 0) {
  const cur = thirstUnnaturalBonus(flag, char, now);
  if (cur <= 0) return flag ?? {};
  return { ...(flag ?? {}), [char]: { ...(flag[char]), n: cur - 1 } };
}

/** Метка без истёкших записей; null — снять целиком; та же ссылка — ничего не истекло. */
export function thirstUnnaturalPruned(flag, now = 0) {
  if (!flag) return flag;
  const live = Object.fromEntries(Object.entries(flag).filter(([, e]) => Number(e?.until) > Number(now) && Number(e?.n) > 0));
  const n = Object.keys(live).length;
  if (n === Object.keys(flag).length) return flag;
  return n ? live : null;
}

/** Со Стадии 1 жертва укуса проходит W+10 или впадает в Ступор (когти и клинки — нет). */
export const biteStupor = (stage, source = "bite") => (Number(stage) || 0) >= 1 && source === "bite";

/** Чем ещё можно пить кровь: Стадия 4 — когти боевой формы, Стадия 5 — любой клинок (без Реакций и Ступора). */
export const biteSources = stage => [
  "bite", ...(stage >= 4 ? ["claws"] : []), ...(stage >= 5 ? ["blade"] : [])
];

/** Боевая форма Стадии 3: ещё +10 к S, T или A по выбору — флаг на Таланте Стадии 2. */
export const BATTLE_FORM_FLAG = "vampireFormChar";
const battleFormItem = actor => [...(actor?.items ?? [])].find(i => i?.type === "talent" && itemHasName(i, "Pact Stage 2")) ?? null;
export function battleFormCharBonus(actor, key) {
  if (key !== "s" && key !== "t" && key !== "ag") return 0;
  if (vampireStage(actor) < 3) return 0;
  const i = battleFormItem(actor);
  return i && isItemActivated(i) && i.flags?.["warhammer-dbc"]?.[BATTLE_FORM_FLAG] === key ? 10 : 0;
}

// ── Психосилы Слаанеш за Жажду (Стадия 2+, стр. 157–158) ───────────────────
// «Как псайкер с бPR 3 (3/4/5/6 на Стадиях 2–5)… выбирает эPR до PR и тратит
// Жажду, равную эPR; не может использовать Пути Силы (со Стадии 4 — может) и
// поддерживать дольше Cor.b Раундов. Феномен заменяется на 2d10 E в торс с
// Warp Weapon». Псайкера с Талантом Psy Rating это не касается.
const VAMPIRE_PR = [0, 0, 3, 4, 5, 6];
export function vampirePsyRating(actor) {
  const st = vampireStage(actor);
  if (st < 2) return 0;
  if ([...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Psy Rating"))) return 0;
  return VAMPIRE_PR[st] ?? 0;
}
/** Фокусы Дисциплин Вампира. */
export function vampireFocusDisciplines(actor) {
  const st = vampirePsyRating(actor) ? vampireStage(actor) : 0;
  return st >= 3 ? ["slaanesh", "telekinesis", "telepathy", "divination"] : st >= 2 ? ["slaanesh"] : [];
}
/** Отказ манифестации за Жажду (строка) или "". */
export function vampirePsyGate(actor, { mPR = 0, path = "", thirst = 0 } = {}) {
  if (!vampirePsyRating(actor)) return "";
  if (path && vampireStage(actor) < 4) return "Вампир до Стадии 4 не использует Пути Силы.";
  if (Number(thirst) < Number(mPR)) return `Жажды ${Number(thirst) || 0}, а эPR ${mPR} стоит ${mPR}.`;
  return "";
}

// ── Рабы Крови и Твари Ночи (596-r5; стр. 158) ──────────────────────────────
// Стадия 3: высосав досуха, можно вместо Испивания попытаться обратить цель в
// Раба Крови — встречный W+0 vs W+0 (урон в W цели не учитывается); цель
// может проиграть добровольно. Победа — Раб Крови: преданный Миньон Вампира
// (system.masterUuid — та же связь, что у призванных демонов). Стадия 4 —
// ритуалом превратить Раба в Тварь Ночи; Стадия 5 — ментальным полным
// действием, свежая Тварь слушается ½Inf.b (окр.▲) Раундов даже не взятая
// Миньоном. Тварь берётся средним Миньоном (до 2 в слот высшего на Стадии 5).
export const BLOOD_SLAVE_FLAG = "bloodSlaveOf";

/** Можно ли обращать в Рабов Крови / в Тварей Ночи и каким действием. */
export function bloodSlaveAbilities(stage) {
  const s = Number(stage) || 0;
  return { enslave: s >= 3, fiend: s >= 4, fiendAction: s >= 5 ? "ментальное полное действие" : s >= 4 ? "1-часовой ритуал" : "" };
}

/** Раунды послушания свежей Твари Ночи (Стадия 5): ½Inf.b окр.▲. */
export const fiendObedienceRounds = infBonus => Math.ceil(Math.max(0, Number(infBonus) || 0) / 2);
