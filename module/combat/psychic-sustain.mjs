// module/combat/psychic-sustain.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снятие поддержания психосилы — один набор правок на все пути (пачка I2).
//
//  Раньше эти поля сбрасывал только обработчик галочки «Подд.» на вкладке МИСТИКА
//  (sheets/tabs/psychic.mjs). Теперь поддержание снимает и Варп-Замок («все поддерживаемые
//  психосилы развеиваются»), и список сбросов обязан быть один: забытое поле — это висящая
//  «степень успеха», чужая цель или оружие с купленными свойствами у уже развеянной силы.
// ════════════════════════════════════════════════════════════════════════════

import { forceBladeShopClear } from "../apps/force-blade-choice.mjs";
import { syncItemEffectsDisabled } from "../apps/effects.mjs";
import { WOUND_FREE_FLAG } from "../rules/wound-in-reality.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { leftSustainRange } from "../rules/psy-range.mjs";
import { psyTimedActive, PSY_TIMED_FLAG } from "../rules/psy-duration.mjs";

const NS = "warhammer-dbc";

/**
 * Патч предмета-силы «поддержание снято».
 * - wdbc-8m0x/1wvn: сохранённые степень успеха и эPR — иначе на листе висело бы число прошлого каста;
 * - wdbc-vxgd: купленные Force Blade свойства оружия (читаются только пока isSustained);
 * - wdbc-lmd2: цель поддержания (источник cross-actor правил);
 * - Заточение Силы: флаг замка плода;
 * - Рана в Реальности: «бесплатной» сила бывает, только пока поддерживается.
 */
export function sustainOffPatch(item) {
  const upd = {
    "system.isSustained": false,
    "system.sustainedDegree": null,
    "system.sustainedEpr": null,
    "system.sustainedTargetUuid": ""
  };
  // Телекинетическое Лезвие пишет усиление тем же каналом (apps/telekinetic-blades.mjs).
  if (item?.system?.hasWeaponShop || (item?.type === "psychicPower" && itemHasName(item, "Telekinetic Edge")))
    upd["system.effects.weaponBuff"] = forceBladeShopClear();
  if (item?.getFlag?.(NS, "fruitOfFleshLockUuid")) upd[`flags.${NS}.-=fruitOfFleshLockUuid`] = null;
  if (item?.getFlag?.(NS, WOUND_FREE_FLAG)) upd[`flags.${NS}.-=${WOUND_FREE_FLAG}`] = null;
  if (item?.getFlag?.(NS, "sustainMeditation")) upd[`flags.${NS}.-=sustainMeditation`] = null;
  if (item?.getFlag?.(NS, "sustainPersonal")) upd[`flags.${NS}.-=sustainPersonal`] = null;
  // Зеркальная Душа: сила на копии души — снятие поддержания снимает и метку.
  if (item?.getFlag?.(NS, "mirrorSoul")) upd[`flags.${NS}.-=mirrorSoul`] = null;
  // Клинки Братства: сила снята — и с клинков союзников.
  if (item?.getFlag?.(NS, "bladesOfBrotherhood")) upd[`flags.${NS}.-=bladesOfBrotherhood`] = null;
  return upd;
}

/**
 * Развеять ВСЕ поддерживаемые психосилы актора (Варп-Замок).
 * @returns {Promise<string[]>} имена развеянных сил
 */
export async function dispelAllSustained(actor) {
  const names = [];
  for (const item of [...(actor?.items ?? [])]) {
    if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
    await item.update(sustainOffPatch(item));
    await syncItemEffectsDisabled(item);
    names.push(item.name);
  }
  return names;
}

// ── Сон и потеря сознания (остаток Талантов, 20.11.2026) ────────────────────
// Книга: «если псайкер … теряет сознание, или засыпает, все поддерживаемые психосилы прекращаются».
// Сон Разума: «позволяет поддерживать одну выбранную при его взятии психосилу даже когда он спит
// или без сознания» — её id лежит флагом актора (кнопка Таланта chooseDreamingPower).

export const DREAMING_FLAG = "dreamingOfMindPower";

/** Встал ли в этой правке Спит/Без сознания/Кома. */
export function sleepDropTriggered(changes) {
  const c = changes?.system?.conditions ?? {};
  return c.asleep === true || c.unconscious === true || c.coma === true;
}

/** Какую силу Сон Разума держит (id предмета) — только при Таланте. */
export function dreamingKeepId(actor) {
  const has = [...(actor?.items ?? [])].some(i => i?.type === "talent" && itemHasName(i, "Dreaming of Mind"));
  return has ? (actor?.flags?.[NS]?.[DREAMING_FLAG] ?? null) : null;
}

/** Уснул/потерял сознание: снять поддержание всех сил, кроме силы Сна Разума. */
export async function dropSustainOnSleep(actor) {
  const keep = dreamingKeepId(actor);
  const names = [];
  let kept = "";
  for (const item of [...(actor?.items ?? [])]) {
    if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
    if (keep && item.id === keep) { kept = item.name; continue; }
    await item.update(sustainOffPatch(item));
    await syncItemEffectsDisabled(item);
    names.push(item.name);
  }
  if (!names.length && !kept) return names;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(actor, {
    icon: "🌙", title: `Поддержание прервано — ${esc(actor.name)}`,
    lines: [
      names.length ? `<div class="roll-threshold">Псайкер уснул или потерял сознание: прекращены ${names.map(esc).join(", ")}.</div>` : "",
      kept ? `<div class="roll-threshold">Сон Разума: «${esc(kept)}» продолжает поддерживаться.</div>` : ""
    ].filter(Boolean)
  }, { sound: false });
  return names;
}

/** Кнопка Сна Разума: выбрать психосилу, которую держит подсознание. */
export async function chooseDreamingPower(actor) {
  const powers = [...(actor?.items ?? [])].filter(i => i.type === "psychicPower");
  if (!powers.length) return ui.notifications.warn("⚠️ На листе нет психосил.");
  const { esc } = await import("../helpers/utils.mjs");
  const id = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Сон Разума" }, rejectClose: false,
    content: `<div class="form-group"><label>Какую психосилу поддерживать во сне и без сознания?</label><select name="pick">${
      powers.map(p => `<option value="${p.id}" ${p.id === actor.getFlag(NS, DREAMING_FLAG) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div>`,
    ok: { label: "Выбрать", callback: (_e, b) => b.form.elements.pick.value }
  }).catch(() => null);
  if (!id) return;
  await actor.setFlag(NS, DREAMING_FLAG, id);
  ui.notifications.info(`Сон Разума: «${actor.items.get(id)?.name}» будет поддерживаться во сне.`);
}

// ── Перенапряжение и Медитация (книга стр. 289, core-5 п.7г) ────────────────
// «Если тPR псайкера опускается ниже 0, все поддерживаемые им психосилы
// развеиваются». Силы, манифестированные через Медитацию, «развеиваются при
// Оглушении» — метка ставится при касте (sheets/tabs/psychic.mjs).

export const MEDITATION_SUSTAIN_FLAG = "sustainMeditation";

const sustainedPowers = actor => [...(actor?.items ?? [])].filter(i => i?.type === "psychicPower" && i.system?.isSustained);

/** тPR ниже нуля, а что-то ещё поддерживается. */
export function overstretchedTriggered(actor) {
  const ps = actor?.system?.psyker ?? {};
  const raw = ps.rawRating ?? ps.currentRating;   // currentRating на листе зажат в 0
  // Только у псайкера (бPR > 0): Одарённый Варпом и подобные держат силу не тPR.
  if (!(Number(ps.rating) > 0)) return false;
  return (Number(raw) || 0) < 0 && sustainedPowers(actor).length > 0;
}

export const TWINS_KEY = "runicWeave.twins";

/**
 * Встало ли в этой правке Оглушение (Ступор — нет). Вязь «Близнецы» (стр. 433,
 * 9-core): «Оглушается только на один Раунд — не развеивает силы Медитации» —
 * тогда срыв только если Раундов больше одного (или срок продлили).
 * @param {object} changes  правка актора
 * @param {{actor?:object, twins?:boolean}} [o]  актор после правки; есть ли действующие Близнецы
 */
export function stunDropTriggered(changes, { actor = null, twins = false } = {}) {
  const c = changes?.system?.conditions ?? {};
  if (!twins) return c.stunned === true;
  if (c.stunned !== true && c.stunnedRounds === undefined) return false;
  const cur = actor?.system?.conditions ?? {};
  if (!(c.stunned ?? cur.stunned)) return false;
  return (Number(c.stunnedRounds ?? cur.stunnedRounds) || 0) !== 1;
}

async function dropWithCard(actor, items, title, text) {
  const names = [];
  for (const item of items) {
    await item.update(sustainOffPatch(item));
    await syncItemEffectsDisabled(item);
    names.push(item.name);
  }
  if (!names.length) return names;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(actor, {
    icon: "🌀", title: `${title} — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">${text}: развеяны ${names.map(esc).join(", ")}.</div>`]
  }, { sound: false });
  return names;
}

// Галочка «Подд.» и хук updateActor зовут это одновременно — без замка карточек две.
const overstretchBusy = new Set();

/** тPR < 0 — развеять всё поддерживаемое. */
export async function dropSustainOnOverstretch(actor) {
  if (!overstretchedTriggered(actor)) return [];
  const key = actor.uuid ?? actor.id ?? actor;
  if (overstretchBusy.has(key)) return [];
  overstretchBusy.add(key);
  try { return await dropWithCard(actor, sustainedPowers(actor), "Поддержание сорвано", "тPR ниже нуля"); }
  finally { overstretchBusy.delete(key); }
}

/** Оглушение — развеять силы, манифестированные через Медитацию. */
export async function dropMeditationOnStun(actor) {
  const items = sustainedPowers(actor).filter(i => i.getFlag?.(NS, MEDITATION_SUSTAIN_FLAG));
  return dropWithCard(actor, items, "Медитация прервана", "Оглушение");
}

// ── Плеть Подчинения (стр. 341, пачка Ж): «до развеивания, Оглушения или потери
// сознания колдуна» — срок силы (метка psyTimed) снимается, когда колдун Оглушён
// или без сознания. Сила не поддерживается — снимаем её срок, а не поддержание.
export const LASH_DROP_NAMES = ["Lash of Submission"];

/** Психосилы актора со сроком, которые гаснут от Оглушения/потери сознания колдуна. */
export function lashPowersToDrop(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "psychicPower" && i.flags?.[NS]?.[PSY_TIMED_FLAG]
    && LASH_DROP_NAMES.some(n => itemHasName(i, n)));
}

/** Колдун Оглушён или потерял сознание — Плеть отпускает жертву. */
export async function dropLashOnIncapacity(actor) {
  const names = [];
  for (const item of lashPowersToDrop(actor)) {
    await item.unsetFlag(NS, PSY_TIMED_FLAG);
    await syncItemEffectsDisabled(item);
    names.push(item.name);
  }
  if (!names.length) return names;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(actor, { icon: "🌀", title: `Контроль прерван — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Оглушение или потеря сознания: ${names.map(esc).join(", ")} больше не держит жертву.</div>`] }, { sound: false });
  return names;
}

// ── Одноимённые силы на одной цели не складываются (книга стр. 289, core-5 п.7д) ──
/**
 * Поддерживаемые силы с тем же именем на той же цели (кроме самой `item`).
 * `powers` — все психосилы, которые стоит проверить (свои и чужие акторы).
 */
export function sameNameSustainOnTarget(powers, item, targetUuid) {
  if (!targetUuid) return [];
  const base = String(item?.name ?? "").split(" / ")[0].trim().toLowerCase();
  return (powers ?? []).filter(p => p && p !== item && p.type === "psychicPower" && p.system?.isSustained
    && p.system?.sustainedTargetUuid === targetUuid
    && String(p.name ?? "").split(" / ")[0].trim().toLowerCase() === base);
}

// ── Выход цели из дальности (книга стр. 289, core-5 п.7б) ────────────────────
// «Эффект прекращается, если цель покидает дальность психосилы» (вторая дальность —
// поддержания (П), rules/psy-range.mjs::sustainRangeText). Не для «сам», аур с центром
// на псайкере, «Длительное (X)» и Личного Фокуса (метка sustainPersonal при касте).
// Нет токенов или числовой дальности — не снимаем (не доказано, что вышла).


export const PERSONAL_SUSTAIN_FLAG = "sustainPersonal";

/** Не снимается выходом цели из дальности. */
export function sustainRangeExempt(power) {
  const s = power?.system ?? {};
  const range = String(s.sustainRange || s.range || "").toLowerCase();
  if (!range || /^\s*сам/.test(range) || range.includes("аура")) return true;
  // В паках тип — ключ "duration", доп. типы — объекты {type, x}; строки — старый вид.
  const isDuration = t => t === "duration" || /длительн/i.test(String(t ?? ""));
  if ((s.extraTypes ?? []).some(t => isDuration(t?.type ?? t))) return true;
  if (isDuration(s.powerType)) return true;
  return !!power?.getFlag?.(NS, PERSONAL_SUSTAIN_FLAG);
}

/** Цель на дистанции edgeM (м) вне дальности поддержания силы. */
export function sustainOutOfRange(power, edgeM) {
  if (sustainRangeExempt(power)) return false;
  const pr = Number(power.system?.sustainedEpr) || 0;
  return leftSustainRange(power.system, pr, edgeM);
}

/**
 * После движения токена: снять поддержание сил, чья цель вышла за дальность.
 * measure(casterActor, targetActor) → метры или null. Пишет карточку.
 */
export async function dropSustainOutOfRange(casterActor, resolveTarget, measure) {
  const out = [];
  for (const p of sustainedPowers(casterActor)) {
    const uuid = p.system?.sustainedTargetUuid;
    if (!uuid) continue;
    const target = await resolveTarget(uuid);
    if (!target || target === casterActor) continue;
    if (!sustainOutOfRange(p, measure(casterActor, target))) continue;
    out.push(p);
    // Порабощение: цель, покинувшая дальность, входит в Ступор на 1 Раунд.
    await (await import("./actor-control-cast.mjs")).enthrallLostRange(p, target);
  }
  return dropWithCard(casterActor, out, "Цель вне дальности", "Цель покинула дальность поддержания");
}

// ── Срок психосилы без поддержания истёк (core-6 п.1, rules/psy-duration.mjs) ──

/** Снять истёкшие сроки психосил актора и погасить их эффекты. ctx — { worldTime, combat }. */
export async function clearExpiredPsyTimed(actor, ctx) {
  // Техночудо со сроком без Процесса (пачка Ж) носит ту же метку.
  const items = [...(actor?.items ?? [])].filter(i => (i?.type === "psychicPower" || i?.type === "techPower")
    && i.flags?.[NS]?.[PSY_TIMED_FLAG] && !psyTimedActive(i, ctx));
  const names = [];
  for (const item of items) {
    await item.unsetFlag(NS, PSY_TIMED_FLAG);
    await syncItemEffectsDisabled(item);
    names.push(item.name);
  }
  if (!names.length) return names;
  const { postTestCard } = await import("../helpers/test-card.mjs");
  const { esc } = await import("../helpers/utils.mjs");
  await postTestCard(actor, { icon: "⌛", title: `Срок силы истёк — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Эффект закончился: ${names.map(esc).join(", ")}.</div>`] }, { sound: false });
  return names;
}
