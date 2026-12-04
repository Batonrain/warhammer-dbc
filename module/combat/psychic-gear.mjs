// module/combat/psychic-gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Психическое снаряжение (core стр. 243) — Foundry-сторона rules/psychic-gear.mjs:
//  что именно делает каждый предмет и почему — там.
//
//  В карточку манифестации (sheets/tabs/psychic.mjs::executePsychotest):
//    • coldfireDisruption — Сердце Холодного Пламени тзинчитов в 50 м: W+0 псайкера,
//      провал снимает эPR (0 — сила аннулирована);
//    • sparkPrepare / sparkAfter — Искра Ненависти: Flame (2d10)/(3d10) и цена;
//    • coldfireButtonHtml — кнопка «заменить на Могильный Холод» под Феноменом.
//  Кнопки предметов (kind:"script", combat/elite-api/gear.mjs):
//    useVortexPendant, useGoldenEye, useNamtharThorn, useNightmarescope.
// ════════════════════════════════════════════════════════════════════════════

import {
  coldfireHeartOf, coldfireReplaceMax, coldfireDisruptors, coldfireEpr, COLDFIRE_RADIUS, GRAVE_CHILL,
  sparkFor, sparkFlameProps, sparkCost, vortexPlan, namtharDamage, cooldownClearPatch,
  nightmarescopeMod, nightmarescopeMarksAdd, NIGHTMARESCOPE_FLAG
} from "../rules/psychic-gear.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { PSY_DISCIPLINES } from "../constants/disciplines.mjs";
import { tokenDocDistance } from "../rules/token-distance.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { applyWoundLoss } from "../rules/wounds.mjs";
import { spendActionPoints } from "./action-economy.mjs";
import { addFatigue } from "../sheets/tabs/conditions.mjs";
import { isThrottleCountAvailable, incrementThrottleCount } from "../rules/cooldown.mjs";
import { getPhenomenon } from "../constants/psyker-tables.mjs";
import { runCardOnce } from "./card-once.mjs";
import { writeToTarget } from "./gm-relay.mjs";
import { postTestCard, outcomeHtml } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/utils.mjs";
import { skillTotalWith } from "./mech1-rolls.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";

const NS = "warhammer-dbc";
const line = html => `<div class="roll-threshold" style="font-size:0.85em;">${html}</div>`;
const tokenOf = actor => actor?.getActiveTokens?.(false, true)?.[0] ?? null;
const sceneTokens = () => [...(globalThis.canvas?.scene?.tokens ?? [])];

/** Тест Характеристики с броском: «W+0 (Порог): бросок». */
const testText = (label, t) => `тест ${label} (<b>${t.eff}</b>): <b>${t.rv}</b>`;
const failures = t => Math.floor(Math.abs(t.rv - t.eff) / 10) + 1;

/** Тест Навыка: итог Навыка + модификаторы правил + mod; { eff, rv, roll, success, deg }. */
async function rollSkillQuick(actor, skill, mod = 0, char = "") {
  const base = Number(skillTotalWith(actor, { skill, char })) || 0;
  const rm = collectTestMods(actor, { kind: "skill", skill, char: char || undefined });
  const eff = base + (Number(mod) || 0) + rm.total;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = testOutcome(roll.total, eff);
  return { eff, rv: roll.total, roll, success, deg };
}

// ── Сердце Холодного Пламени ───────────────────────────────────────────────

/**
 * Тзинчиты с Сердцем в 50 м: за каждое — W+0 псайкера, провал снимает эPR на Провалы.
 * @returns {Promise<number>} эPR после всех тестов (0 — сила аннулирована)
 */
export function coldfireNear(actor) {
  const mine = tokenOf(actor)?.document ?? tokenOf(actor);
  const scene = globalThis.canvas?.scene;
  if (!mine || !scene) return [];
  const sources = sceneTokens().filter(t => t.actor && t.actor !== actor)
    .map(t => ({ actor: t.actor, distance: tokenDocDistance(mine, t, scene.grid) }));
  return coldfireDisruptors(actor, sources, isItemActive);
}

/** Тесты W+0 против Сердец (near — coldfireNear). */
export async function coldfireDisruption(actor, ePR, talentLines, allRolls, near = coldfireNear(actor)) {
  let out = ePR;
  for (const s of near) {
    if (out <= 0) break;
    const t = await rollConditionCharTest(actor, "wp", 0);
    allRolls.push(t.roll);
    if (t.success) {
      talentLines.push(line(`❄ Сердце Холодного Пламени (${esc(s.actor.name)}, ${COLDFIRE_RADIUS} м): ${testText("W+0", t)} — успех, эPR не тронут.`));
      continue;
    }
    const f = failures(t);
    out = coldfireEpr(out, f);
    talentLines.push(line(`❄ Сердце Холодного Пламени (${esc(s.actor.name)}, ${COLDFIRE_RADIUS} м): ${testText("W+0", t)} — <span class="roll-failure">${f} Пров.</span>, эPR −${f}${out <= 0 ? " — <b>сила аннулирована</b>" : ` (теперь ${out})`}.`));
  }
  return out;
}

/** Кнопка замены Феномена (пусто — Сердца нет). */
export function coldfireButtonHtml(actor) {
  const heart = coldfireHeartOf(actor, isItemActive);
  if (!heart) return "";
  return `<div class="roll-threshold wh-owner-only">
    <button type="button" class="wh-coldfire-btn" data-actor-uuid="${esc(actor.uuid)}"
      title="${esc(heart.name)}: раз за бой или сцену (Good/Best — до 3) заменить выпавший Феномен или Прорыв на «${GRAVE_CHILL}»${heart.system?.quality === "poor" ? "; Poor — 1 Усталость" : ""}">
      ${rollIcon("shield", "#7fc8ff")}Сердце Холодного Пламени: заменить на «${GRAVE_CHILL}»
    </button></div>`;
}

// «раз за бой или сцену»; Good/Best — «до 3 раз за сцену» (ревью #24: счёт за бой давал 6 за два боя одной сцены).
const coldfireKey = heart => !["good", "best"].includes(heart?.system?.quality) && game.combat?.started
  ? ["coldfireHeart-battle", "battle"] : ["coldfireHeart-scene", "scene"];

/** Клик по кнопке карточки. */
export async function handleColdfireClick(message, btn) {
  const doc = await fromUuid(btn.dataset.actorUuid || "").catch(() => null);
  const actor = doc?.actor ?? doc;
  if (!actor?.isOwner) { ui.notifications?.warn("Сердце Холодного Пламени применяет владелец псайкера (или ГМ)."); return false; }
  const heart = coldfireHeartOf(actor, isItemActive);
  if (!heart) { ui.notifications?.warn("Сердца Холодного Пламени нет или оно не действует."); return false; }
  const [flag, unit] = coldfireKey(heart);
  const max = coldfireReplaceMax(heart);
  if (!isThrottleCountAvailable(heart, flag, unit, max)) {
    ui.notifications?.warn(`${heart.name}: замен ${unit === "battle" ? "в этом бою" : "в этой сцене"} больше нет (${max}).`);
    return false;
  }
  return runCardOnce(message, "coldfireUsed", async () => {
    await incrementThrottleCount(heart, flag, unit, max);
    const phen = getPhenomenon(12);
    const lines = [line(`Выпавший Феномен/Прорыв заменён: <b>${GRAVE_CHILL}</b> — ${phen.text}`)];
    if (heart.system?.quality === "poor") { await addFatigue(actor, 1); lines.push(line("Poor.Q: +1 Усталость.")); }
    await postTestCard(actor, { icon: rollIcon("shield", "#7fc8ff"), title: `Сердце Холодного Пламени — ${esc(actor.name)}`, lines }, { sound: false });
    return true;
  }, "С этой карточки замена уже сделана.");
}

// ── Искра Ненависти ────────────────────────────────────────────────────────

/** Улучшить Flame силы Пиромантии (меняет atk.props); вернёт Искру или null. */
export function sparkPrepare(actor, power, atk, targetActor) {
  const spark = sparkFor(actor, power, isItemActive);
  if (!spark || !(atk?.props ?? []).some(p => p?.key === "flame")) return spark;
  const psykerTarget = !!targetActor && (!!targetActor.system?.isPsyker || (Number(targetActor.system?.psyker?.rating) || 0) >= 1);
  atk.props = sparkFlameProps(atk.props, { psykerTarget });
  return spark;
}

/** Цена Искры за применение и Poor-Феномен. */
export async function sparkAfter(actor, spark, { phenomena = false } = {}, talentLines, allRolls) {
  if (!spark) return;
  const cost = sparkCost(spark);
  if (cost === "test") {
    const t = await rollConditionCharTest(actor, "cor", 10);
    allRolls.push(t.roll);
    if (t.success) { talentLines.push(line(`🔥 Искра Ненависти: ${testText("Cor+10", t)} — ярость Кхорна не обожгла.`)); return poorLine(); }
  }
  if (cost !== "none") {
    const res = await applyWoundLoss(actor, 1);
    talentLines.push(line(`🔥 Искра Ненависти: 1 непоглощаемый E Dmg в голову (Раны ${res.currentWounds} → ${res.newWounds}).`));
  }
  return poorLine();
  function poorLine() {
    if (phenomena && spark.system?.quality === "poor")
      talentLines.push(line(`🔥 Искра Ненависти (Poor.Q): Феномен вызывает и Прорыв <b>Тёмный Призыв</b> — враждебный Кровопускатель.`));
  }
}

// ── Вихревая Подвеска ──────────────────────────────────────────────────────

/** Кнопка: полное действие, W−20 (Good −15, Best −10) — прервать поддержание одной силы в ½W м (Good/Best W м). */
export async function useVortexPendant(item) {
  const actor = item?.actor;
  const mine = tokenOf(actor)?.document ?? tokenOf(actor);
  const scene = globalThis.canvas?.scene;
  if (!actor || !mine || !scene) return "Вихревая Подвеска: нужен токен на сцене.";
  const { mod, radius } = vortexPlan(item, actor.system?.characteristics?.wp?.total);
  const near = new Map();
  const dist = t => tokenDocDistance(mine, t, scene.grid);
  for (const t of sceneTokens()) {
    if (!t.actor) continue;
    for (const p of t.actor.items ?? []) {
      if (p.type !== "psychicPower" || !p.system?.isSustained || near.has(p.uuid)) continue;
      const tgt = p.system.sustainedTargetUuid ? sceneTokens().find(x => x.actor?.uuid === p.system.sustainedTargetUuid) : null;
      if (dist(t) <= radius || (tgt && dist(tgt) <= radius)) near.set(p.uuid, p);
    }
  }
  if (!near.size) return `Вихревая Подвеска: в ${radius} м нет поддерживаемых психосил.`;
  const opts = [...near.values()].map(p => `<option value="${esc(p.uuid)}">${esc(p.actor?.name ?? "")}: ${esc(p.name)}</option>`).join("");
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Вихревая Подвеска" },
    content: `<p>Прервать поддержание (W${mod}, ${radius} м):</p><select name="power">${opts}</select>`,
    ok: { label: "Развеять", callback: (_e, b) => b.form.elements.power.value }, rejectClose: false
  });
  if (!pick) return "Вихревая Подвеска: отменено.";
  if (!(await spendActionPoints(actor, 2, { physical: false }))) return "Вихревая Подвеска: нужно полное действие.";
  const power = near.get(pick);
  const t = await rollConditionCharTest(actor, "wp", mod);
  let outcome;
  if (t.success) {
    await writeToTarget(power.actor, { kind: "vortexDispel", itemId: power.id }, actor);
    outcome = outcomeHtml(true, `Успех — поддержание «${esc(power.name)}» прервано.`);
  } else outcome = outcomeHtml(false, item.system?.quality === "poor"
    ? "Провал — Poor.Q: развейте одну из своих поддерживаемых сил." : "Провал — сила держится.");
  await postTestCard(actor, { icon: rollIcon("spark", "#c98bff"), title: `Вихревая Подвеска — ${esc(actor.name)}`,
    lines: [line(`${testText(`W${mod}`, t)}`)], outcome }, { rolls: [t.roll] });
}

// ── Золотой Глаз ───────────────────────────────────────────────────────────

/** Кнопка: полудействие, Пси-Чутьё — псайкеры в поле зрения, их бPR и Фокусы Дисциплины (тзинчит). */
export async function useGoldenEye(item) {
  const actor = item?.actor;
  if (!actor) return "Золотой Глаз: предмет не у персонажа.";
  const { actorPatronKey } = await import("../rules/talent-targets.mjs");
  if (actorPatronKey(actor) !== "tzeentch") return "Золотой Глаз работает только с Покровительством Тзинча.";
  if (!(await spendActionPoints(actor, 1, { physical: false }))) return "Золотой Глаз: нужно полудействие.";
  const t = await rollSkillQuick(actor, "psyniscience", 0);
  const lines = [line(`Пси-Чутьё: ${testText("+0", t)}`)];
  let outcome;
  if (t.success) {
    // Поле зрения не проверяется: все видимые (не скрытые) токены сцены.
    const seen = sceneTokens().filter(tk => tk.actor && tk.actor !== actor && !tk.hidden);
    const psykers = seen.filter(tk => (Number(tk.actor.system?.psyker?.rating) || 0) >= 1 || tk.actor.system?.isPsyker);
    const poor = item.system?.quality === "poor";
    const rows = psykers.map(tk => {
      const pr = Number(tk.actor.system?.psyker?.rating) || 0;
      const wb = Number(tk.actor.system?.characteristics?.wp?.bonus) || 0;
      const disc = (tk.actor.system?.psyker?.focusDisciplines ?? []).map(k => PSY_DISCIPLINES[k]?.label ?? k).join(", ") || "—";
      return `<li><b>${esc(tk.actor.name)}</b>: бPR ${poor ? `${Math.max(0, pr - wb)}–${pr + wb}` : pr}; Фокус: ${esc(poor ? "(Poor.Q — дисциплина случайной известной силы, решает ГМ)" : disc)}</li>`;
    });
    outcome = outcomeHtml(true, psykers.length ? "Псайкеры в поле зрения:" : "Псайкеров в поле зрения нет.");
    if (rows.length) lines.push(`<ul>${rows.join("")}</ul>`);
  } else outcome = outcomeHtml(false, "Провал — прорехи в Пелене не видны.");
  await postTestCard(actor, { icon: rollIcon("crown", "#e0c060"), title: `Золотой Глаз — ${esc(actor.name)}`, lines, outcome },
    { rolls: [t.roll], whisper: [game.user.id, ...(game.users?.filter?.(u => u.isGM).map(u => u.id) ?? [])] });
}

// ── Шип Намтар ─────────────────────────────────────────────────────────────

/** Снять «счётчики» с актора и его предметов (зовёт и ГМ по запросу gm-relay «namtharThorn»). */
export async function clearCooldowns(victim) {
  for (const d of [victim, ...(victim?.items ?? [])]) {
    const patch = cooldownClearPatch(d);
    if (Object.keys(patch).length) await d.update(patch);
  }
}

/** Кнопка: полудействие — снять «счётчики» с цели (или себя, без цели); урон в Т обоим. */
export async function useNamtharThorn(item) {
  const actor = item?.actor;
  if (!actor) return "Шип Намтар: предмет не у персонажа.";
  const targets = [...(game.user?.targets ?? [])].map(t => t.actor).filter(Boolean);
  if (targets.length > 1) return "Шип Намтар: выберите одну цель (или ни одной — уколоть себя).";
  const target = targets[0] && targets[0] !== actor ? targets[0] : null;
  if (!(await spendActionPoints(actor, 1, { physical: true }))) return "Шип Намтар: нужно полудействие.";
  const dmg = namtharDamage(item, { self: !target });
  const victim = target ?? actor;
  const cleared = [victim, ...(victim.items ?? [])].filter(d => Object.keys(cooldownClearPatch(d)).length)
    .map(d => d === victim ? "персонаж" : d.name);
  if (cleared.length) {
    if (victim.isOwner) await clearCooldowns(victim);
    else await writeToTarget(victim, { kind: "namtharThorn" }, actor);
  }
  const lines = [line(`Сняты «счётчики»: ${cleared.length ? esc(cleared.join(", ")) : "нечего снимать"}.`)];
  const hit = async (who, formula, label) => {
    if (!formula) return;
    const flat = /^d+$/.test(formula) ? Number(formula) : null;
    await writeToTarget(who, { kind: "charDamage", keys: ["t"], ...(flat != null ? { amount: flat } : { formula }),
      permanent: false, source: String(item.name).slice(0, 80), untilHours: 0, lock: "" }, actor);
    lines.push(line(`${label}: урон в Т <b>${formula}</b>.`));
  };
  if (target) await hit(target, dmg.target, esc(target.name));
  await hit(actor, dmg.self, esc(actor.name));
  await postTestCard(actor, { icon: rollIcon("spark", "#9d7cd8"), title: `Шип Намтар — ${esc(actor.name)} → ${esc(victim.name)}`, lines }, { sound: false });
}

// ── Кошмароскоп ────────────────────────────────────────────────────────────

/** Кнопка: полудействие, Scrutiny(P)+0 (Good +5, Best +10) по выбранной цели — метка −3×Успехи. */
export async function useNightmarescope(item) {
  const actor = item?.actor;
  const targets = [...(game.user?.targets ?? [])];
  if (!actor) return "Кошмароскоп: предмет не у персонажа.";
  if (targets.length !== 1 || !targets[0]?.actor || targets[0].actor === actor) return "Кошмароскоп: выберите одну цель (T).";
  const target = targets[0].actor;
  if (!(await spendActionPoints(actor, 1, { physical: false }))) return "Кошмароскоп: нужно полудействие.";
  const mod = nightmarescopeMod(item);
  const t = await rollSkillQuick(actor, "scrutiny", mod, "per");
  let outcome;
  if (t.success) {
    const deg = t.deg;
    const marks = nightmarescopeMarksAdd(actor.flags?.[NS]?.[NIGHTMARESCOPE_FLAG], target.uuid, 3 * deg);
    await actor.update({ [`flags.${NS}.${NIGHTMARESCOPE_FLAG}`]: marks });
    outcome = outcomeHtml(true, `Успех (${deg}) — ${esc(target.name)} получает −${3 * deg} на сопротивление социальным тестам и психосилам на разум от ${esc(actor.name)}.`);
  } else outcome = outcomeHtml(false, item.system?.quality === "poor"
    ? `Провал — Poor.Q: до начала следующего Раунда ${esc(actor.name)} считает ${esc(target.name)} имеющим Страх 2.` : "Провал — загадка не разгадана.");
  await postTestCard(actor, { icon: rollIcon("skull", "#c0c0d8"), title: `Кошмароскоп — ${esc(actor.name)} → ${esc(target.name)}`,
    lines: [line(`Scrutiny(P)${mod ? `+${mod}` : "+0"}: ${testText("", t)}`)], outcome }, { rolls: [t.roll] });
}
