// module/combat/psy-tails-cast.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Хвосты» психосил, часть 2 (core, раздел «Психосилы»): эффекты по проигравшему
//  встречный тест (Хор Хворей, Дар Хаоса, Самовозгорание, Безумие), Трупный Взрыв,
//  Гниль Нургла, Баллиста, Прыжок, Пожиратель Пламени, Электропоглощение.
//  Правила и числа — rules/psy-tails.mjs, остальные хвосты — combat/psy-tails.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { isSoullessActor } from "../rules/predicates.mjs";
import { mechItemRollData } from "../rules/mech-formula.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
import { isLasWeapon } from "../rules/batpack-dump.mjs";
import { parseGrips } from "../constants/combat.mjs";
import { conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { runCardOnce } from "./card-once.mjs";
import { applyPsyHit, psyHitButton, psyTailButton, pickTarget, canWrite, tokenDocOf, combatNow } from "./psy-tails.mjs";
import { psyTailOf, choirTarget, oddSuccesses, combustionBlast, INSANITY_TABLE, isBioelectric, FULMINATION_FREE_FLAG } from "../rules/psy-tails.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const templateButton = (meters, item, caster) => `<button class="wh-place-template-btn" type="button" data-shape="circle" data-meters="${num(meters)}"
  data-weapon-name="${esc(item.name)}" data-attacker-uuid="${esc(caster?.uuid ?? "")}" data-item-uuid="${esc(item.uuid)}">🎯 Разместить шаблон Blast (${num(meters)} м)</button>`;

/** Срок временной Черты: Раунды боя (где стоит actor) или время мира. */
export async function roundGrant(rounds, label, actor = null) {
  const { SECONDS_PER_ROUND } = await import("../rules/condition-duration.mjs");
  const { combatOfCaster } = await import("../rules/psy-duration.mjs");
  const combat = actor ? combatOfCaster(actor) : combatNow(), n = Math.max(1, num(rounds));
  return combat
    ? { unit: "round", combatId: combat.id, expiresAtRound: combat.round + n, expiresAtTurn: num(combat.turn), label }
    : { unit: "worldTime", expiresAt: num(game.time?.worldTime) + n * SECONDS_PER_ROUND, label };
}

/** Временная Черта на цель. changes — [{key, value}] (сложение, после расчёта). */
export async function grantRoundTrait(actor, { name, benefit, rounds, changes = [], flags = {}, img = "icons/svg/daze.svg" }) {
  const [made] = await actor.createEmbeddedDocuments("Item", [{
    name, type: "trait", img, system: { benefit },
    effects: changes.length ? [{ name, img, transfer: true, system: { changes: changes.map(c => ({ type: "add", priority: 60, phase: "final", ...c })) } }] : [],
    flags: { [NS]: { ...flags, tempGrant: await roundGrant(rounds, name, actor) } }
  }]) ?? [];
  return made ?? null;
}

// ── Проигран встречный тест ─────────────────────────────────────────────────

/** Цель проиграла тест сопротивления «хвостатой» силе: урон/эффект. Строка карточки теста. margin — на сколько Успехов. */
export async function psyResistLost(target, itemUuid, margin, initiator = null) {
  const item = itemUuid ? await fromUuid(itemUuid).catch(() => null) : null;
  const key = psyTailOf(item);
  if (item && !key) return (await import("./actor-control-cast.mjs")).controlResistLost(target, item, initiator);
  if (!["choirOfPoxes", "giftOfChaos", "combustion", "insanity"].includes(key)) return "";
  const caster = item.actor ?? null;
  const n = Math.max(1, Math.abs(num(margin))), pr = num(mechItemRollData(caster, item).pr);
  const hit = { penetration: 0, damageType: "chemical", damageSubtype: "", hitLocation: "Торс", weaponName: item.name, attackerName: caster?.name ?? "",
    attackerUuid: caster?.uuid ?? "", psychicPowerType: item.system?.powerType || "", psyTail: key, psyPr: pr, psyDeg: n, psyItemUuid: item.uuid };
  if (key === "choirOfPoxes") {
    if (!choirTarget(target)) return line("Хор Хворей: на эту цель не действует.");
    const r = await applyPsyHit(target, { ...hit, formula: `1d10+${pr}` });
    return line(`Хор Хворей: <b>${r.total}</b> C, Pen 0.`);
  }
  if (key === "giftOfChaos") {
    const r = await applyPsyHit(target, { ...hit, damageType: "rending", warpSoak: true, formula: `1d10+${2 * n}` });
    return line(`Дар Хаоса: <b>${r.total}</b> R, Warp Weapon; получил урон — случайная Мутация.`);
  }
  if (key === "combustion") return combust(target, item, caster, n);
  return insanity(target, item, n);
}

/** Самовозгорание: 1d5 непоглощаемого за нечётный Успех; погибшего — взрыв с кнопки. */
async function combust(target, item, caster, n) {
  if (isSoullessActor(target)) return line("Самовозгорание: у цели нет души — эффекта нет.");
  const r = await new Roll(`${oddSuccesses(n)}d5`).evaluate();
  const { applyWoundLoss } = await import("../rules/wounds.mjs");
  await applyWoundLoss(target, r.total);
  return line(`Самовозгорание: <b>${r.total}</b> непоглощаемого E(Fl).`)
    + psyTailButton("combustBlast", "Цель погибла — взрыв тела", { "target-uuid": target.uuid, "caster-uuid": caster?.uuid ?? "", "item-uuid": item.uuid, pr: combustionBlast(target).size });
}

async function combustBlast(ds, caster, item) {
  if (caster && !canWrite(caster)) return false;
  const t = await pickTarget(ds);
  if (!t || !item) return false;
  const x = Math.max(0, num(ds.pr));
  const r = await new Roll(`2d10+${x}`).evaluate();
  const { resolveWeaponPropsList, buildTargetEffectButtons, aggregateAuto } = await import("./weapon-properties.mjs");
  const { rollExtremeDamage } = await import("./attack.mjs");
  const props = resolveWeaponPropsList([{ key: "flame" }]);
  const ext = await rollExtremeDamage(r, { wp: aggregateAuto(props), damageType: "energy", hitLocation: "Торс", attacker: caster });
  const hit = { penetration: x, damageType: "energy", damageSubtype: "flame", weaponName: item.name, attackerName: caster?.name ?? "", attackerUuid: caster?.uuid ?? "",
    psychicPowerType: "attack", flame: true, psyItemUuid: item.uuid, hasExtreme: ext.hasExtreme };
  await postTestCard(t, {
    title: `Самовозгорание: взрыв — ${esc(t.name)}`,
    lines: [line(`Тело и всё снаряжение уничтожены. Шаблон — на месте цели, Pen ${x}.`)],
    sections: [templateButton(x, item, caster), psyHitButton(hit, r.total, null, `Урон <b>${r.total}</b> E(Fl)${ext.hasExtreme ? ` (Экстремальный: ${ext.extremeLevel})` : ""}`),
      buildTargetEffectButtons(props, { hit: true, daemonBypass: true })]
  }, { rolls: [r] });
  return true;
}

/** Безумие: 1d5 на Успехи Раундов. Ярость снимается вместе с Чертой (hooks.mjs). */
async function insanity(target, item, n) {
  const r = await new Roll("1d5").evaluate();
  const e = INSANITY_TABLE[r.total - 1];
  // Уже в своей Ярости — её Безумие не снимает.
  const own = e.key === "rage" && !!target.system?.inRage;
  if (e.key === "rage" && !own) await target.update({ "system.inRage": true });
  await grantRoundTrait(target, { name: `Insanity / Безумие: ${e.label}`, benefit: e.text, rounds: n, flags: { psyInsanity: own ? "ownRage" : e.key } });
  return line(`Безумие (1d5 = ${r.total}): <b>${e.label}</b> на ${n} Раунд(ов). ${e.text}`);
}

/** Черта Безумия-Ярости снята: Ярость кончилась. */
export async function insanityEnded(item) {
  const actor = item?.parent;
  if (item?.flags?.[NS]?.psyInsanity === "rage" && actor?.system?.inRage) await actor.update({ "system.inRage": false });
}

// ── Гниль Нургла ────────────────────────────────────────────────────────────

const ROT_UUID = "Compendium.warhammer-dbc.diseases.Item.hfck3ePSodX4RmUD";

/** Аура развеяна: выжившему — тест T−30 против болезни. */
export async function nurglesRotInfect(actor) {
  await postTestCard(actor, {
    title: `Гниль Нургла развеяна — ${esc(actor.name)}`,
    lines: [line("Получил урон от силы и выжил: T−30, провал — болезнь Гниль Нургла.")],
    sections: [`<button type="button" class="wh-disease-infect-btn" data-once="diseaseInfect0" data-target-uuid="${esc(actor.uuid)}" data-disease-uuid="${ROT_UUID}"
      data-char="t" data-mod="-30" data-label="Гниль Нургла">${esc(actor.name)}: тест T−30</button>`]
  }, { sound: false });
}

// ── Баллиста ────────────────────────────────────────────────────────────────

/** Штрафы Избирательного попадания. */
const AIM = Object.freeze({ "Торс": -10, "П. Нога": -15, "Л. Нога": -15, "П. Рука": -20, "Л. Рука": -20, "Голова": -20 });

/** Рукопашные профили одноручного оружия: [{ value, label, atk }]. */
export function ballistaProfiles(actor, pr) {
  const out = [];
  for (const w of [...(actor?.items ?? [])]) {
    const s = w?.system;
    if (w?.type !== "weapon" || s?.weaponClass !== "melee" || s.destroyed || s.stored) continue;
    const grips = parseGrips(s.grips);
    if (grips.length && !grips.includes("1р")) continue;
    const add = (p, i, label) => p?.damage && out.push({ value: `${w.id}:${i}`, label: `${w.name}${label ? ` — ${label}` : ""}`,
      atk: { damage: `${p.damage}+${2 * num(pr)}`, damageType: p.damageType || "impact", damageSubtype: p.damageSubtype || "", pen: p.penetration ?? 0, props: p.weaponProps ?? [] } });
    add(s, 0, s.profileLabel);
    (s.profiles ?? []).forEach((p, i) => add(p, i + 1, p.label));
  }
  return out;
}

/** Выбор оружия и Избирательности. null — оружия нет или окно закрыто. */
export async function askBallista(actor, pr) {
  const list = ballistaProfiles(actor, pr);
  if (!list.length) { ui.notifications?.warn(`${actor.name}: нет одноручного рукопашного оружия для Баллисты.`); return null; }
  const { askSelect } = await import("./psyker-elite-common.mjs");
  const value = await askSelect("Баллиста", "Оружие и профиль", list.map(({ value: v, label }) => ({ value: v, label })));
  const weapon = list.find(x => x.value === value);
  if (!weapon) return null;
  const loc = await askSelect("Баллиста", "Избирательные попадания", [{ value: "", label: "Нет — место по кубику" },
    ...Object.entries(AIM).map(([l, m]) => ({ value: l, label: `${l} (W${m}, провал — в Торс)` }))]);
  const aim = loc ? async rolls => {
    const t = await rollConditionCharTest(actor, "wp", AIM[loc]);
    rolls.push(t.roll);
    return t.success ? loc : "Торс";
  } : null;
  return { atk: weapon.atk, aim };
}

// ── Кнопки карточки ─────────────────────────────────────────────────────────

export async function resolveCastButton(ds, message, { caster, item, pr }) {
  switch (ds.kind) {
    case "corpse": return runCardOnce(message, "psyCorpseUsed", () => explodeCorpse(ds, caster, item, pr), "Труп этой манифестацией уже взорван.");
    case "corpseSplash": return corpseSplash(ds, caster);
    case "combustBlast": return runCardOnce(message, "psyCombustUsed", () => combustBlast(ds, caster, item), "Тело уже взорвано.");
    case "jumpVault": return jumpVault(caster, ds);
    case "eatFlame": return runCardOnce(message, "psyFlameUsed", () => eatFlame(caster, pr), "Пламя этой манифестацией уже поглощено.");
    case "drain": return runCardOnce(message, "psyDrainUsed", () => electrodrain(caster, pr), "Электричество этой манифестацией уже поглощено.");
    default: return (await import("./psy-fields.mjs")).resolveFieldButton(ds, message, { caster, item, pr });
  }
}

/** Трупный Взрыв: тело исчезает, на его месте — шаблон; кнопка «накрытым». */
async function explodeCorpse(ds, caster, item, pr) {
  const tok = globalThis.canvas?.tokens?.controlled?.[0]?.document ?? null;
  const no = text => { ui.notifications.warn(text); return false; };
  if (!caster || !canWrite(caster)) return false;
  if (!tok?.actor) return no("⚠️ Выберите токен трупа!");
  if (!tok.actor.getFlag?.(NS, "deceased")) return no(`⚠️ ${tok.name}: не труп.`);
  if (!tok.isOwner) return no("⚠️ Нет прав на токен трупа — нажмёт владелец или ГМ.");
  const disposition = num(tok.disposition);
  await tok.update({ hidden: true });
  await postTestCard(caster, {
    title: `Трупный Взрыв — ${esc(tok.name)}`,
    lines: [line("Тело уничтожено (токен скрыт). Шаблон — на его месте, урон — кнопкой карточки манифестации.")],
    sections: [templateButton(pr, item, caster), psyTailButton("corpseSplash", "Накрытым (T): A+0 или −10 WS/BS, товарищам — Страх (2)", { "caster-uuid": ds.casterUuid, "item-uuid": ds.itemUuid, pr, disposition })]
  }, { sound: false });
  return true;
}

/** Накрытые взрывом: A+0 или −10 WS/BS на Раунд; противникам псайкера, чей товарищ взорван, — Страх (2). */
async function corpseSplash(ds, caster) {
  const targets = [...(game.user?.targets ?? [])].filter(t => t.actor);
  if (!targets.length) return ui.notifications.warn("⚠️ Выделите накрытых (T).");
  if (!caster || !canWrite(caster)) return;
  const mine = tokenDocOf(caster), lines = [], rolls = [], sections = [];
  for (const t of targets) {
    const a = t.actor, doc = t.document ?? t;
    const test = await rollConditionCharTest(a, "ag", 0);
    rolls.push(test.roll);
    lines.push(line(`${esc(t.name)}: A+0 — ${test.rv} против ${test.eff}, ${test.success ? "уберёг глаза" : "<b>−10 WS и BS на 1 Раунд</b>"}.`));
    const blind = [...(a.items ?? [])].some(i => i.flags?.[NS]?.corpseBurst);
    if (!test.success && !blind && canWrite(a)) await grantRoundTrait(a, { name: "Corpse Burst / Кровь в глазах", benefit: "−10 WS и BS.", rounds: 1, flags: { corpseBurst: true },
      changes: ["ws", "bs"].map(k => ({ key: `system.characteristics.${k}.total`, value: -10 })) });
    if (mine && num(doc.disposition) !== num(mine.disposition) && num(doc.disposition) === num(ds.disposition)) {
      sections.push(`<button class="wh-pm-fear-btn" type="button" data-target-uuid="${esc(a.uuid)}" data-fear-rating="2" data-source-name="${esc(caster?.name ?? "")}">Тест Страха (2): ${esc(t.name)}</button>`);
    }
  }
  return postTestCard(caster, { title: "Трупный Взрыв: накрытые", lines, sections }, { rolls });
}

/** Прыжок из рукопашной: WS врагов (T) против психотеста. */
async function jumpVault(caster, ds) {
  const targets = [...(game.user?.targets ?? [])].filter(t => t.actor);
  if (!caster || !targets.length) return ui.notifications.warn("⚠️ Выделите врагов (T), что могут ударить вслед.");
  if (!canWrite(caster)) return;
  const mine = { deg: num(ds.deg), success: true, threshold: num(caster.system?.characteristics?.wp?.total) };
  const lines = [], rolls = [];
  for (const t of targets) {
    const test = await rollConditionCharTest(t.actor, "ws", 0);
    rolls.push(test.roll);
    const hit = resolveOpposed(mine, { ...testOutcome(test.rv, test.eff), threshold: test.eff }).winner === "theirs";
    lines.push(line(`${esc(t.name)}: WS ${test.rv} против ${test.eff} — ${hit ? "<b>попадает</b> Свободной Атакой" : "промах"}.`));
  }
  return postTestCard(caster, { title: `Прыжок из рукопашной — ${esc(caster.name)}`, lines: [line(`Психотест: ${num(ds.deg)} Успех(ов).`), ...lines] }, { rolls });
}

/** Пожиратель Пламени: до PR источников, лечит 1d5 + их число. */
async function eatFlame(caster, pr) {
  if (!caster || !canWrite(caster)) return false;
  const burning = [...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a?.system?.conditions?.burning).slice(0, pr);
  const room = Math.max(0, pr - burning.length);
  const { askSelect } = await import("./psyker-elite-common.mjs");
  const extra = room ? num(await askSelect("Пожиратель Пламени", "Костров и крупных огней рядом (кроме выделенных горящих)",
    Array.from({ length: room + 1 }, (_, i) => ({ value: String(i), label: String(i) })))) : 0;
  const count = burning.length + extra;
  if (!count) { ui.notifications.warn("⚠️ Нет ни одного источника пламени."); return false; }
  const left = [];
  for (const a of burning) {
    if (a.isOwner) await a.update(conditionRemoveFields("burning"));
    else left.push(a.name);
  }
  const r = await new Roll(`1d5+${count}`).evaluate();
  const { healActor } = await import("./heal-target.mjs");
  const res = await healActor(caster, r.total, { supernatural: true });
  await postTestCard(caster, { title: `Пожиратель Пламени — ${esc(caster.name)}`,
    lines: left.length ? [line(`Снять Горение (владелец или ГМ): ${left.map(esc).join(", ")}.`)] : [],
    outcome: `<span class="roll-success">Потушено ${count}: вылечено ${res.applied} Ран.</span>` }, { rolls: [r] });
  return true;
}

/** Электропоглощение: взрыв (PR) вокруг псайкера — лазерные батареи, Биоэлектричество, поля Haywire. */
async function electrodrain(caster, pr) {
  const tok = tokenDocOf(caster);
  if (!caster || !tok || !canWrite(caster)) return false;
  const lines = [];
  let done = false;
  for (const t of tokensWithinRadius(tok, pr)) {
    const a = t.actor;
    const las = [...a.items].filter(i => i.type === "weapon" && isLasWeapon(i) && num(i.system?.magazineCur) > 0);
    const bio = [...a.items].filter(i => isBioelectric(i) && i.system?.isSustained);
    if (!las.length && !bio.length) continue;
    done = true;
    if (!a.isOwner) { lines.push(line(`${esc(t.name)}: владелец или ГМ — разрядить ${[...las, ...bio].map(i => esc(i.name)).join(", ")}.`)); continue; }
    const { sustainOffPatch } = await import("./psychic-sustain.mjs");
    for (const w of las) await w.update({ "system.magazineCur": 0 });
    for (const p of bio) await p.update(sustainOffPatch(p));
    lines.push(line(`${esc(t.name)}: ${[...las.map(w => `${esc(w.name)} разряжено`), ...bio.map(p => `«${esc(p.name)}» развеяна`)].join(", ")}.`));
  }
  const { HAYWIRE_ZONE_TYPE } = await import("../regions/haywire-zone.mjs");
  const { tokenDocsInRegion } = await import("./templates.mjs");
  const near = new Set([tok.id, ...tokensWithinRadius(tok, pr, { includeHidden: true }).map(t => t.id)]);
  const fields = [...(tok.parent?.regions ?? [])].filter(r => [...(r.behaviors ?? [])].some(b => b.type === HAYWIRE_ZONE_TYPE)
    && tokenDocsInRegion(r).some(t => near.has(t.id)));
  if (fields.length) {
    done = true;
    if (game.user?.isGM) await tok.parent.deleteEmbeddedDocuments("Region", fields.map(r => r.id));
    lines.push(line(`Поля Haywire под взрывом: ${fields.length} — ${game.user?.isGM ? "прекращены" : "снимает ГМ"}.`));
  }
  const { askConfirm } = await import("./psyker-elite-common.mjs");
  if (!done) done = !!(await askConfirm("Электропоглощение", "Автоматически разряжать нечего. Попали ли под взрыв другие батареи или генераторы?"));
  if (done) {
    const { removeFatigue } = await import("../sheets/tabs/conditions.mjs");
    await removeFatigue(caster, 1);
    const { SECONDS_PER_ROUND } = await import("../rules/condition-duration.mjs");
    const combat = combatNow();
    await caster.setFlag(NS, FULMINATION_FREE_FLAG, combat
      ? { combatId: combat.id, untilRound: combat.round + pr }
      : { untilTime: num(game.time?.worldTime) + pr * SECONDS_PER_ROUND });
    lines.push(line(`Псайкер: −1 Усталости; ${pr} Раунд(ов) поддержание Фульминации не снижает тPR.`));
  }
  await postTestCard(caster, { title: `Электропоглощение (${pr} м) — ${esc(caster.name)}`, lines: lines.length ? lines : [line("Разряжать было нечего.")] }, { sound: false });
  return true;
}
