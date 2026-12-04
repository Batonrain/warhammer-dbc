// module/apps/demonic-dominion.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Демоническое Владычество встречным тестом W vs W (core-8 п.1.4, стр. 393).
//  Правила и сроки — rules/demonic-dominion.mjs. Здесь — броски, карточка и
//  запись флагов на демона (чужого демона пишет ГМ через gm-relay).
//
//  Ритуалист бросает один раз — против каждого отмеченного демона свой
//  встречный тест (массовое Владычество после Призыва Презреннейших/Воинства
//  Богов: «над всеми призванными сразу… штраф –5 за каждого после первого»).
//  Покоритель (Dominator) — Преимущество ритуалисту. Демон под чужим
//  Владычеством — Преимущество и +10×Успехи прежнего хозяина.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard, rollStatLine, outcomeHtml } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { pickReroll } from "../rules/reroll-pick.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { hasDominator } from "../rules/dominator.mjs";
import { veilIcon } from "../constants/veil-icons.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { bannerDominionBonus } from "../rules/runic-weave.mjs";
import { WEAPON_DOMINION_FLAG, weaponDemonThreshold, weaponDominionResult, weaponReleaseThreshold, weaponDemonW, weaponDemonWNote } from "../rules/demonic-dominion.mjs";
import { isDominionImmune } from "../rules/hell-bottle.mjs";
import { isEnslavedBy } from "../rules/blood-smith-talents.mjs";
import { DAY_SECONDS, dominionAutoFail, dominionBlockedUntil, foreignDominionBonus, massDominionPenalty,
         dominionWinUpdate, dominionLossUpdate } from "../rules/demonic-dominion.mjs";

const sgn = n => (n >= 0 ? "+" : "") + n;
const days = (until, now) => Math.max(0, Math.round((Number(until) - Number(now)) / DAY_SECONDS));

async function rollD100(advantage) {
  const rolls = [];
  for (let i = 0; i < (advantage ? 2 : 1); i++) rolls.push(await new Roll("1d100").evaluate());
  const picked = pickReroll(rolls.map(r => r.total), "keepBest");
  return { roll: rolls[picked.index], all: rolls, dropped: picked.dropped };
}

async function defaultWrite(demon, data, ritualist) {
  const { writeToTarget } = await import("../combat/gm-relay.mjs");
  return writeToTarget(demon, { kind: "update", data }, ritualist);
}

/**
 * Провести Демоническое Владычество.
 * @param {Actor} ritualist
 * @param {Actor[]} demons — отмеченные демоны (один или отряд)
 * @param {{mods?:{label:string,val:number}[], title?:string, now?:number, writeFn?:Function}} [opts]
 *   mods — модификаторы «как на ритуал призыва» (Модификаторы Призыва, жертвы
 *   ассистентов, PR псайкера…), уже посчитанные ritualThreshold.
 * @returns {Promise<{rv:number|null, threshold:number|null, results:object[]}>}
 */
export async function rollDemonicDominion(ritualist, demons, {
  mods = [], title = "Демоническое Владычество", now = globalThis.game?.time?.worldTime ?? 0, writeFn = defaultWrite
} = {}) {
  const list = (demons ?? []).filter(Boolean);
  if (!ritualist || !list.length) {
    ui.notifications?.warn("Владычество: отметьте (T) токен демона, которого подчиняете.");
    return { rv: null, threshold: null, results: [] };
  }
  const results = [];
  const contest = [];
  for (const demon of list) {
    // Свой демон-Оруженосец/Скакун Рыцаря Бога: «автоматически побеждает во
    // всех тестах Владычества против него» (rules/dominator.mjs::isOwnArmiger).
    if (demon.getFlag?.("warhammer-dbc", "armigerBound") && demon.system?.masterUuid === ritualist.uuid) {
      results.push({ demon, outcome: "own" });
      continue;
    }
    // Кольцо Крови (Кузнец Крови): порабощённый в круге — автоматический Успех.
    if (isEnslavedBy(ritualist, demon)) {
      await writeFn(demon, dominionWinUpdate(ritualist, 0, now), ritualist);
      await enlistDominated(ritualist, demon);
      results.push({ demon, outcome: "enslaved" });
      continue;
    }
    // Ад в Бутылке: вырвавшийся демон 5×Успехи Ходов иммунен к Владычеству.
    if (isDominionImmune(demon, { now, combat: globalThis.game?.combat ?? null })) { results.push({ demon, outcome: "immune" }); continue; }
    if (dominionAutoFail(ritualist, demon)) {
      results.push({ demon, outcome: "autofail" });
      continue;
    }
    const blocked = dominionBlockedUntil(ritualist, demon, now);
    if (blocked) { results.push({ demon, outcome: "blocked", until: blocked }); continue; }
    contest.push(demon);
  }

  let rv = null, threshold = null, mine = null, dropNote = "", parts = [];
  const allRolls = [];
  if (contest.length) {
    const wp = Number(ritualist.system?.characteristics?.wp?.total) || 0;
    const penalty = massDominionPenalty(contest);
    const ruleMods = collectTestMods(ritualist, { kind: "characteristic", char: "wp" });
    const modSum = mods.reduce((s, m) => s + (Number(m.val) || 0), 0);
    threshold = wp + modSum - penalty + ruleMods.total;
    const adv = hasDominator(ritualist);
    const r = await rollD100(adv);
    allRolls.push(...r.all);
    rv = r.roll.total;
    const out = testOutcome(rv, threshold);
    mine = { ...out, threshold };
    dropNote = r.dropped.length ? ` · Покоритель: Преимущество, отброшено ${r.dropped.join(", ")}` : "";
    parts = [...mods.filter(m => m.val).map(m => `${m.label} ${sgn(m.val)}`),
      ...(penalty ? [`Массовое Владычество −${penalty}`] : []), ...ruleMods.parts];
  }

  // Стяг Предводителя (core-9): +10 ритуалисту против низших демонов и зверей —
  // тот же бросок, Порог для этого демона выше.
  const hasCap = k => hasRuleFlag(ritualist, k);
  for (const demon of contest) {
    const foreign = foreignDominionBonus(ritualist, demon, now);
    const banner = bannerDominionBonus(hasCap, demon);
    const myOut = banner ? { ...testOutcome(rv, threshold + banner), threshold: threshold + banner } : mine;
    const dThreshold = (Number(demon.system?.characteristics?.wp?.total) || 0) + (foreign?.bonus || 0);
    const d = await rollD100(!!foreign);
    allRolls.push(...d.all);
    const dOut = testOutcome(d.roll.total, dThreshold);
    const res = resolveOpposed(myOut, { ...dOut, threshold: dThreshold });
    const entry = { demon, rv: d.roll.total, threshold: dThreshold, foreign, banner, winner: res.winner, margin: res.margin };
    if (res.winner === "mine") {
      const upd = dominionWinUpdate(ritualist, myOut.success ? myOut.deg : 0, now);
      await writeFn(demon, upd, ritualist);
      entry.outcome = "win"; entry.until = upd["flags.warhammer-dbc.dominionUntil"];
      entry.enlisted = await enlistDominated(ritualist, demon);
    } else if (res.winner === "theirs") {
      const upd = dominionLossUpdate(ritualist, demon, now);
      await writeFn(demon, upd, ritualist);
      entry.outcome = "loss"; entry.until = Object.values(upd)[0];
    } else entry.outcome = "tie";
    results.push(entry);
  }

  const lines = results.map(r => {
    const name = `<b>${esc(r.demon.name)}</b>${r.banner ? ` (Стяг Предводителя +${r.banner}: Порог ${threshold + r.banner})` : ""}`;
    switch (r.outcome) {
      case "own": return `${name}: ваш Оруженосец — Владычество без теста, победа гарантирована.`;
      case "enslaved": return `${name}: порабощён Кольцом Крови — тест Владычества пройден автоматически.`;
      case "immune": return `${name}: вырвался из сосуда (Ад в Бутылке) — пока иммунен к Владычеству.`;
      case "autofail": return `${name}: Герольд и выше с Inf выше вашего — Владычество проваливается автоматически.`;
      case "blocked": return `${name}: недавно победил вас во Владычестве — не поддаётся ещё ${days(r.until, now)} дн.`;
      case "win": return `${name} (W ${r.threshold}${r.foreign ? `, чужое Владычество ${esc(r.foreign.masterName)}: Преимущество +${r.foreign.bonus}` : ""}, бросок ${r.rv}): <span class="roll-success">подчинён</span> на ${days(r.until, now)} дн. (W.b Ритуалиста), разница ${r.margin}${r.enlisted ? "; внесён в ваше Командование" : ""}.`;
      case "loss": return `${name} (W ${r.threshold}${r.foreign ? `, чужое Владычество ${esc(r.foreign.masterName)}: Преимущество +${r.foreign.bonus}` : ""}, бросок ${r.rv}): <span class="roll-failure">не подчинился</span> — не поддастся вам ${days(r.until, now)} дн. (W.b+Inf.b демона).`;
      default: return `${name} (W ${r.threshold}, бросок ${r.rv}): полная ничья — решает Мастер.`;
    }
  });
  const anyWin = results.some(r => ["win", "own", "enslaved"].includes(r.outcome));
  await postTestCard(ritualist, {
    icon: `${veilIcon("ritual")} `,
    title: `${esc(title)} — ${esc(ritualist.name)}`,
    threshold: threshold === null ? "" : rollStatLine({
      label: "Сила Воли (W)", base: Number(ritualist.system?.characteristics?.wp?.total) || 0,
      parts, threshold, rv, rerollNote: dropNote
    }),
    lines: lines.map(l => `<div class="roll-threshold">${l}</div>`),
    outcome: outcomeHtml(anyWin, anyWin ? "Владычество установлено" : "Владычество не установлено")
  }, { rolls: allRolls });
  return { rv, threshold, results };
}

/**
 * Подчинённый демон — в сброд ритуалиста (вкладка СОЦИУМ, «Под моим Присутствием»):
 * «считается его подчинённым в расчёте Командования» (стр. 394, 8-core п.4).
 * Срок Владычества вышел — Команды до него не доходят (command-state.mjs::subordinatesOf).
 */
async function enlistDominated(ritualist, demon) {
  if (!ritualist?.isOwner || !demon?.uuid) return false;
  const list = Array.isArray(ritualist.system?.followers) ? [...ritualist.system.followers] : [];
  if (list.some(f => f?.uuid === demon.uuid)) return false;
  list.push({ uuid: demon.uuid, name: demon.name, img: demon.img, type: demon.type, note: "Владычество" });
  await ritualist.update({ "system.followers": list });
  if (demon.isOwner) await demon.setFlag("warhammer-dbc", "commandedBy", { uuid: ritualist.uuid, name: ritualist.name }).catch(() => {});
  return true;
}

/** Отмеченные (T) пользователем токены-демоны. */
export function targetedDemons() {
  return [...(globalThis.game?.user?.targets ?? [])].map(t => t.actor).filter(a => a && (a.type === "daemon" || a.type === "demonPrince" || a.system?.isDaemon));
}

/**
 * Подчинить демона в оружии (core-8 п.3.6–3.7): Владычество владельца (W,
 * Покоритель — Преимущество) против W демона −5×Связывание. Победа — Подчинён
 * на W владельца дней, а с Успехами больше 2×Inf.b демона — навсегда; поражение
 * — оружие Непокорно тот же срок. Пишет на само оружие (оно у владельца).
 */
export async function rollWeaponDominion(owner, weapon, { now = globalThis.game?.time?.worldTime ?? 0 } = {}) {
  const dw = weapon?.system?.daemonWeapon;
  if (!owner || !dw?.bound) return null;
  const prev = weapon.getFlag?.("warhammer-dbc", WEAPON_DOMINION_FLAG);
  if (prev?.ownerUuid === owner.uuid && !prev.subdued && Number(prev.until) > now) {
    ui.notifications?.warn(`«${weapon.name}» Непокорно ещё ${days(prev.until, now)} дн. — повторить Владычество нельзя.`);
    return null;
  }
  const ruleMods = collectTestMods(owner, { kind: "characteristic", char: "wp" });
  const wp = Number(owner.system?.characteristics?.wp?.total) || 0;
  const threshold = wp + ruleMods.total;
  const r = await rollD100(hasDominator(owner));
  const mine = { ...testOutcome(r.roll.total, threshold), threshold };
  const dThreshold = weaponDemonThreshold(dw);
  const d = await rollD100(false);
  const theirs = { ...testOutcome(d.roll.total, dThreshold), threshold: dThreshold };
  const opp = resolveOpposed(mine, theirs);
  if (opp.winner === null) {
    // Полная ничья — как у обычного Владычества: решает Мастер, оружие не блокируется.
    await postTestCard(owner, {
      icon: `${veilIcon("ritual")} `, title: `Владычество над демоном оружия — ${esc(weapon.name)}`,
      threshold: rollStatLine({ label: "Сила Воли (W)", base: wp, parts: ruleMods.parts, threshold, rv: r.roll.total }),
      lines: [`<div class="roll-threshold">Демон: порог ${dThreshold}, бросок ${d.roll.total}.</div>`],
      outcome: outcomeHtml(false, "Полная ничья — решает Мастер")
    }, { rolls: [...r.all, ...d.all] });
    return { tie: true };
  }
  const res = weaponDominionResult({ win: opp.winner === "mine", ownerDeg: mine.success ? mine.deg : 0, owner, dw, now });
  await weapon.update({
    "system.daemonWeapon.subdued": res.subdued,
    [`flags.warhammer-dbc.${WEAPON_DOMINION_FLAG}`]: res
  });
  const outcome = res.permanent ? "Демон Подчинён — пока оружие не попытается захватить кто-то другой."
    : res.subdued ? `Демон Подчинён на ${days(res.until, now)} дн. (W владельца).`
    : `Демон не покорился — оружие Непокорно ${days(res.until, now)} дн.`;
  await postTestCard(owner, {
    icon: `${veilIcon("ritual")} `,
    title: `Владычество над демоном оружия — ${esc(weapon.name)}`,
    threshold: rollStatLine({ label: "Сила Воли (W)", base: wp, parts: ruleMods.parts, threshold, rv: r.roll.total,
      rerollNote: r.dropped.length ? ` · Покоритель: Преимущество, отброшено ${r.dropped.join(", ")}` : "" }),
    lines: [`<div class="roll-threshold">Демон ${esc(dw.demonName || "")}: W ${weaponDemonW(dw)}${weaponDemonWNote(dw)} −5×Связывание ${dw.binding || 0} = ${dThreshold}, бросок ${d.roll.total}.</div>`],
    outcome: outcomeHtml(res.subdued, outcome)
  }, { rolls: [...r.all, ...d.all] });
  return res;
}

/**
 * Отпустить демона из оружия (core-8 п.3.11): тест владельца W−10×Связывание;
 * не желающий уходить демон — встречный W+0 (−5×Связывание против владельца).
 * @returns {Promise<boolean|null>} true — демон отпущен; null — нет владельца
 */
export async function rollWeaponRelease(owner, weapon, { demonResists = false } = {}) {
  const dw = weapon?.system?.daemonWeapon;
  if (!owner || !dw?.bound) return null;
  const ruleMods = collectTestMods(owner, { kind: "characteristic", char: "wp" });
  const threshold = weaponReleaseThreshold(owner, dw) + ruleMods.total;
  const r = await new Roll("1d100").evaluate();
  const mine = { ...testOutcome(r.total, threshold), threshold };
  const rolls = [r];
  let freed = mine.success;
  let line = "";
  if (demonResists) {
    const dT = weaponDemonThreshold(dw);
    const d = await new Roll("1d100").evaluate(); rolls.push(d);
    const opp = resolveOpposed(mine, { ...testOutcome(d.total, dT), threshold: dT });
    freed = opp.winner === "mine";
    line = `<div class="roll-threshold">Демон сопротивляется: W ${weaponDemonW(dw)}${weaponDemonWNote(dw)} −5×Связывание ${dw.binding || 0} = ${dT}, бросок ${d.total}.</div>`;
  }
  await postTestCard(owner, {
    icon: `${veilIcon("ritual")} `,
    title: `Отпустить демона — ${esc(weapon.name)}`,
    threshold: rollStatLine({ label: "W −10×Связывание", base: threshold - ruleMods.total, parts: ruleMods.parts, threshold, rv: r.total }),
    lines: line ? [line] : [],
    outcome: outcomeHtml(freed, freed ? "Демон покидает оружие" : "Демон остаётся в оружии")
  }, { rolls });
  return freed;
}
