// module/rules/frames.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ФРЕЙМЫ — Кибернетика Механикум, «Арсенал», стр. 273–274 корбука.
//
//  «Фреймы отображают целый комплекс имплантов, значительно, если не
//  полностью, изменяющий внешность и даже форму техножреца… Только один
//  имплант этой группы может быть установлен в персонажа, и при установке
//  другого фрейма, предыдущий нужно извлечь… Фреймы недоступны для
//  Космодесантников.» Исключение — Максимус: «устанавливается не вместо, а
//  поверх одного из других фреймов (кроме Фактор и Хоминис), сохраняя бонусы
//  оригинального фрейма, но нивелируя штрафы».
//
//  Фрейм — предмет type:"implant", category:"mechFrame" (пак implants, папка
//  Кибернетика Механикум → Фреймы). Действует, пока установлен Хирургиконом
//  (rules/item-gates.mjs::isImplantActive), как любой имплант.
//
//  Кто что читает (решение 27.11.2026: преимущества — данными Конструктора на
//  самом фрейме, штрафы — здесь, кодом, чтобы Максимус мог их снять):
//    • Когниция (максимум, восстановление) и максимум ⚡ — rules/character/
//      final-pools.mjs (frameCognitionMaxMod/frameCognitionRegenMod/frameEnergyMaxMod);
//    • SPD Ремесленника — rules/character/movement.mjs (frameSpeedMod);
//    • Компенсатор Эксплоратора и цена ⚙ Ноо/Аниматеургии Технопровидца —
//      sheets/tabs/tech.mjs (frameCompensatorMod/frameMiracleCognitionExtra);
//    • штрафы к тестам — источник правил eliteMech2 (frameRules,
//      rules/mech2-sources.mjs);
//    • Доминус: доп. полудействие (Прицеливание — combat/aiming-action.mjs,
//      Команда — sheets/squad-sheet.mjs) и бонусная ⚙ на Cognis-оружие
//      (combat/attack.mjs, Псалом Наставления в aiming-action.mjs);
//    • «только один фрейм» и «не для Космодесантников» — apps/surgeon.mjs
//      (frameInstallPlan);
//    • Сила Из Плоти Электрожреца — rules/electropriest.mjs (otherFrameInstalled).
//
//  Чистые функции; Foundry нужен только ради game.combat в счётчиках «раз в Ход».
// ════════════════════════════════════════════════════════════════════════════

import { isImplantActive } from "./item-gates.mjs";

const NS = "warhammer-dbc";

/** Категория импланта-фрейма (system.category). */
export const FRAME_CATEGORY = "mechFrame";

/**
 * Десять фреймов книги. re — по любой половине двуязычного имени предмета.
 * Порядок — как в книге.
 */
export const FRAMES = {
  hominis:     { en: "Hominis",     ru: "Хоминис",       rarity: 1, re: /hominis|хоминис/i },
  engineseer:  { en: "Engineseer",  ru: "Технопровидец", rarity: 2, re: /engineseer|технопровидец/i },
  explorator:  { en: "Explorator",  ru: "Эксплоратор",   rarity: 2, re: /explorator|эксплоратор/i },
  factor:      { en: "Factor",      ru: "Фактор",        rarity: 2, re: /factor|фактор/i },
  lexmechanic: { en: "Lexmechanic", ru: "Лексмеханик",   rarity: 2, re: /lexmechanic|лексмеханик/i },
  artisan:     { en: "Artisan",     ru: "Ремесленник",   rarity: 3, re: /artisan|ремесленник/i },
  dominus:     { en: "Dominus",     ru: "Доминус",       rarity: 3, re: /dominus|доминус/i },
  reductor:    { en: "Reductor",    ru: "Редуктор",      rarity: 3, re: /reductor|редуктор/i },
  xenarite:    { en: "Xenarite",    ru: "Ксенарит",      rarity: 3, re: /xenarite|ксенарит/i },
  maximus:     { en: "Maximus",     ru: "Максимус",      rarity: 4, re: /maximus|максимус/i }
};

/** Под Максимус нельзя: «кроме Фактор и Хоминис». */
export const MAXIMUS_FORBIDDEN_BASE = ["factor", "hominis"];

/** Имплант — фрейм? */
export const isFrameItem = item => item?.type === "implant" && item.system?.category === FRAME_CATEGORY;

/** Ключ фрейма по предмету (null — не фрейм или не опознан). */
export function frameKeyOf(item) {
  if (!isFrameItem(item)) return null;
  const name = String(item.name ?? "");
  for (const [key, def] of Object.entries(FRAMES)) if (def.re.test(name)) return key;
  return null;
}

/** Установленные (действующие) фреймы актора — ключи. */
export function installedFrames(actor) {
  const out = [];
  for (const i of actor?.items ?? []) {
    const key = frameKeyOf(i);
    if (key && isImplantActive(i)) out.push(key);
  }
  return out;
}

export const hasFrame = (actor, key) => installedFrames(actor).includes(key);
export const hasMaximus = actor => hasFrame(actor, "maximus");

/** Штрафы фрейма действуют — Максимус их снимает. */
const penalties = actor => !hasMaximus(actor);

/** Есть ли установленный фрейм, отличный от Хоминис (Сила Из Плоти Электрожреца). */
export const nonHominisFrameInstalled = actor => installedFrames(actor).some(k => k !== "hominis");

// ── Установка ───────────────────────────────────────────────────────────────

/**
 * Что делать при установке фрейма. Чистая функция для Хирургикона.
 * @param {string} key          ключ ставимого фрейма
 * @param {object} p
 * @param {string[]} p.installed ключи уже установленных фреймов
 * @param {boolean} p.astartes  актор — Космодесантник
 * @returns {{blocked:boolean, reason:string, replace:string[]}}
 *   replace — какие из установленных фреймов извлечь (заменить).
 */
export function frameInstallPlan(key, { installed = [], astartes = false } = {}) {
  if (!FRAMES[key]) return { blocked: false, reason: "", replace: [] };
  if (astartes) return { blocked: true, reason: "Фреймы недоступны для Космодесантников: их тела и разумы слишком отличаются от человеческих.", replace: [] };
  if (key === "maximus") {
    const base = installed.filter(k => k !== "maximus");
    if (!base.length) return { blocked: true, reason: "Максимус ставится только поверх другого фрейма (кроме Фактор и Хоминис) — сначала установите его.", replace: [] };
    if (base.every(k => MAXIMUS_FORBIDDEN_BASE.includes(k))) {
      return { blocked: true, reason: "Максимус нельзя поставить поверх Фактора или Хоминис.", replace: [] };
    }
    return { blocked: false, reason: "", replace: installed.filter(k => k === "maximus") };
  }
  // Обычный фрейм заменяет прежний обычный; Максимус остаётся, если новый ему подходит.
  const replace = installed.filter(k => k !== "maximus");
  if (MAXIMUS_FORBIDDEN_BASE.includes(key)) replace.push(...installed.filter(k => k === "maximus"));
  return { blocked: false, reason: "", replace };
}

// ── Пулы ────────────────────────────────────────────────────────────────────

/** Максимус: +5 к максимуму ⚙. */
export const frameCognitionMaxMod = actor => (hasMaximus(actor) ? 5 : 0);

/** Восстановление ⚙ в Ход: Лексмеханик +1, Эксплоратор −1 (штраф, пока не подавлен). */
export function frameCognitionRegenMod(actor) {
  const keys = installedFrames(actor);
  let mod = 0;
  if (keys.includes("lexmechanic")) mod += 1;
  if (keys.includes("explorator") && penalties(actor)) mod -= 1;
  return mod;
}

/** Максимум ⚡: Лексмеханик −2 (штраф), Максимус +5. */
export function frameEnergyMaxMod(actor) {
  const keys = installedFrames(actor);
  let mod = 0;
  if (keys.includes("lexmechanic") && penalties(actor)) mod -= 2;
  if (keys.includes("maximus")) mod += 5;
  return mod;
}

/** SPD: Ремесленник −1 всеми методами передвижения (штраф). */
export const frameSpeedMod = actor => (hasFrame(actor, "artisan") && penalties(actor) ? -1 : 0);

// ── Техночудеса ─────────────────────────────────────────────────────────────

/** Тест Компенсатора: Эксплоратор −20 (штраф). */
export const frameCompensatorMod = actor =>
  (hasFrame(actor, "explorator") && penalties(actor) ? -20 : 0);

/**
 * Технопровидец: «поднимает цену активации (но не Процессов) всех Техночудес
 * Ноотеургии и Аниматеургии на 1⚙» (штраф).
 */
export function frameMiracleCognitionExtra(actor, power) {
  if (!hasFrame(actor, "engineseer") || !penalties(actor)) return 0;
  const d = String(power?.system?.discipline ?? "");
  return d === "nootheurgy" || d === "animatheurgy" ? 1 : 0;
}

/** Технопровидец: +1 к рейтингу Славословий, кроме Кибертеургии (штраф). */
export function frameLitanyRatingMod(actor, power) {
  if (!hasFrame(actor, "engineseer") || !penalties(actor)) return 0;
  return String(power?.system?.discipline ?? "") === "cybertheurgy" ? 0 : 1;
}

// ── Доминус: раз в Ход ──────────────────────────────────────────────────────

export const DOMINUS_HALF_FLAG = "dominusHalfAction";
export const DOMINUS_COGNIS_FLAG = "dominusCognis";

function turnStamp() {
  const c = globalThis.game?.combat;
  return { combatId: c?.id ?? "", round: c?.round ?? 0, turn: c?.turn ?? 0 };
}
function usedThisTurn(actor, flag) {
  const used = actor?.flags?.[NS]?.[flag];
  const now = turnStamp();
  return !!(used && used.combatId === now.combatId && used.round === now.round && used.turn === now.turn);
}
async function markTurn(actor, flag) {
  await actor.update({ [`flags.${NS}.${flag}`]: turnStamp() });
}

/**
 * Доминус: «дополнительное полудействие в Ход, которое он может потратить
 * только на командование или прицеливание». Не тратит — только отвечает.
 */
export const dominusHalfActionAvailable = actor =>
  hasFrame(actor, "dominus") && !usedThisTurn(actor, DOMINUS_HALF_FLAG);
export const markDominusHalfActionUsed = actor => markTurn(actor, DOMINUS_HALF_FLAG);

/**
 * Скидка Доминуса на цену в ОД: сколько ОД списать вместо cost и тратится ли
 * доп. полудействие. cost в ОД (полудействие = 1).
 */
export function dominusDiscount(actor, cost) {
  if (!(cost > 0) || !dominusHalfActionAvailable(actor)) return { cost, used: false };
  return { cost: cost - 1, used: true };
}

/**
 * Доминус: «1 бонусная ⚙ в Ход, которую он может потратить только на оружие
 * со свойством Cognis». Значок книги — Когниция (сверено с .docx 27.11.2026).
 */
export const dominusCognisBonusAvailable = actor =>
  hasFrame(actor, "dominus") && !usedThisTurn(actor, DOMINUS_COGNIS_FLAG);

/**
 * План траты Когниции на Cognis-оружие: сначала бонусная ⚙ Доминуса, остаток —
 * из пула. @returns {{bonus:number, pool:number, ok:boolean}}
 */
export function cognisSpendPlan(actor, cost) {
  const need = Math.max(0, Number(cost) || 0);
  const bonus = need > 0 && dominusCognisBonusAvailable(actor) ? 1 : 0;
  const pool = need - bonus;
  const have = Number(actor?.system?.cognition?.value) || 0;
  return { bonus, pool, ok: have >= pool };
}

/** Списать Когницию на Cognis-оружие (бонус Доминуса первым). false — не хватило. */
export async function spendCognisCognition(actor, cost) {
  const plan = cognisSpendPlan(actor, cost);
  if (!plan.ok) return false;
  if (plan.bonus) await markTurn(actor, DOMINUS_COGNIS_FLAG);
  if (plan.pool) {
    const value = Number(actor.system.cognition?.value) || 0;
    await actor.update({ "system.cognition.value": value - plan.pool });
  }
  return true;
}

// ── Штрафы к тестам ─────────────────────────────────────────────────────────

/** Ноги, на которых Доминус ходит без штрафа к A. */
const DOMINUS_LEGS_RE = /tracked|arachnid|serpentine|гусениц|арахнид|серпентин/i;

function hasInstalledLegs(actor, re) {
  return [...(actor?.items ?? [])].some(i => i?.type === "implant" && isImplantActive(i)
    && (i.system?.category === "bionic-leg" || /leg|ног/i.test(String(i.name ?? ""))) && re.test(String(i.name ?? "")));
}

/**
 * Оружие не в естественных руках: на мехадендрите/турели (имплант ссылается на
 * него linkedWeapon) — «не дополнительных рук» Доминуса.
 */
function weaponOnImplant(actor, weapon) {
  if (!weapon?.id) return false;
  return [...(actor?.items ?? [])].some(i => i?.type === "implant" && i.system?.linkedWeapon === weapon.id);
}

/**
 * Штрафы фреймов к тестам — источник правил (rules/mech2-sources.mjs).
 * Максимус снимает их все.
 */
export function frameRules(actor, ctx = {}) {
  const keys = installedFrames(actor);
  if (!keys.length || !penalties(actor)) return [];
  const out = [];
  if (keys.includes("artisan")) out.push({
    id: "frame.artisan.dodge", label: "Фрейм Ремесленника: Уклонение", when: {},
    effects: [{ kind: "rollBonus", target: "skill:dodge", value: -10, auto: true, label: "Фрейм Ремесленника (громоздкий) −10" }]
  });
  if (keys.includes("dominus")) {
    if (!hasInstalledLegs(actor, DOMINUS_LEGS_RE)) out.push({
      id: "frame.dominus.agility", label: "Фрейм Доминус: пешком", when: {},
      effects: [{ kind: "rollBonus", target: "basedon:ag", value: -20, auto: true, label: "Фрейм Доминус: пешком −20" }]
    });
    if (!weaponOnImplant(actor, ctx.weapon)) out.push({
      id: "frame.dominus.bs", label: "Фрейм Доминус: естественные руки", when: {},
      effects: [{ kind: "rollBonus", target: ["basedon:bs", "weapon:ranged"], value: -20, auto: true, label: "Фрейм Доминус: естественные руки −20" }]
    });
  }
  if (keys.includes("xenarite")) {
    out.push({
      id: "frame.xenarite.social", label: "Фрейм Ксенарита: «механическая» речь", when: {},
      effects: [{ kind: "rollBonus", target: "social", value: -20, auto: true, label: "Фрейм Ксенарита: речь (кроме техножрецов и скитариев) −20" }]
    });
    out.push({
      id: "frame.xenarite.command", label: "Фрейм Ксенарита: Командование", when: {},
      effects: [{ kind: "rollBonus", target: "skill:command", value: -20, auto: true, label: "Фрейм Ксенарита: Командование ещё −20 (итого −40)" }]
    });
  }
  return out;
}

// ── Раны ────────────────────────────────────────────────────────────────────

/**
 * Поправки к максимуму Ран (rules/character.mjs, блок wounds.maxMods):
 * Лексмеханик −3 (штраф), Максимус +10. Производное поле, не хранимое
 * system.wounds.max — извлечение фрейма Хирургиконом снимает поправку само.
 */
export function frameWoundsMods(actor) {
  const keys = installedFrames(actor);
  const out = [];
  if (keys.includes("lexmechanic") && penalties(actor)) out.push({ label: "Фрейм Лексмеханика", value: -3 });
  if (keys.includes("maximus")) out.push({ label: "Фрейм Максимус", value: 10 });
  return out;
}

/** Лексмеханик: «T.b в расчёте поглощения урона −2» (штраф). */
export const frameAbsorbTbMod = actor => (hasFrame(actor, "lexmechanic") && penalties(actor) ? -2 : 0);
