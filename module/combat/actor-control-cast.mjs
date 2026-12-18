// module/combat/actor-control-cast.mjs — «Под контролем»: силы и Техночудеса, которые его накладывают,
// и кнопки карточек. Правила — rules/actor-control.mjs, последствия флага — combat/actor-control-sync.mjs.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { techUseTotal } from "../rules/warpsmith.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { mechItemRollData } from "../rules/mech-formula.mjs";
import { supportsInfoguard } from "../apps/infoguard.mjs";
import { controlOf, controlledList, establishControl, releaseControl, confessionInfoguard, sourceHolds, CONTROL_POWERS } from "../rules/actor-control.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { runCardOnce } from "./card-once.mjs";
import { psyTailButton, canWrite, byUuid, combatNow } from "./psy-tails.mjs";
import { roundGrant } from "./psy-tails-cast.mjs";
import { techContestCard, controlPowerOf } from "./actor-control-sync.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const SHEEV_TRY_FLAG = "sheevTry";
const SHEEV_COST = 2;
const DAY = 86400;

// ── Психосилы ───────────────────────────────────────────────────────────────

/** Цель проиграла встречный Плети, Порабощению или Принуждению. Строка карточки теста или "". */
export async function controlResistLost(target, item, initiator) {
  const kind = controlPowerOf(item);
  if (!["lash", "enthrall", "compel"].includes(kind)) return "";
  const caster = item.actor, pr = num(mechItemRollData(caster, item).pr);
  const extra = { kind, deg: num(initiator?.deg), threshold: num(initiator?.threshold) };
  const opts = { sourceItemUuid: item.uuid };
  if (kind === "enthrall") await establishControl(target, caster?.uuid ?? "", { ...opts, permanent: true, extra });
  else await establishControl(target, caster?.uuid ?? "", { ...opts, extra: { ...extra, ...await roundGrant(kind === "lash" ? pr : 2, item.name, target) } });
  return line({
    lash: `Плеть: действия цели — у ${esc(caster?.name ?? "колдуна")} на ${pr} Раунд(ов): одно полудействие в Ход, без Реакций и Ментальных действий.`,
    enthrall: `Порабощение: цель действует в Ход ${esc(caster?.name ?? "псайкера")} и под его контролем, пока сила поддерживается.`,
    compel: "Принуждение: в свой следующий Ход цель выполняет одну простую команду."
  }[kind]);
}

/** Удавшаяся манифестация: Предвестник и Восстание Металла. @returns {Promise<string>} блок карточки */
export async function controlOnSuccess(actor, item, { pr = 0, deg = 1 } = {}) {
  const kind = controlPowerOf(item);
  if (kind === "harbinger") {
    await establishControl(actor, "", { sourceItemUuid: item.uuid, extra: { kind, pr, controllerName: "ГМ", ...await roundGrant(2 * pr, item.name, actor) } });
    return line(`Предвестник: до ${2 * pr} Ходов персонажем управляет ГМ; все броски — Успех (${pr}), +${Math.ceil(pr / 2)} Реакций на Избегание. Потом 1d5 Усталости.`);
  }
  if (kind === "uprising") return psyTailButton("ctrlUprising", `Машина восстаёт на ${2 * pr} Раунд(ов)`, { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr, deg },
    "Выберите токен машины. Нажимает её владелец или ГМ.");
  return "";
}

async function uprising(ds) {
  const machine = globalThis.canvas?.tokens?.controlled?.[0]?.actor;
  if (!machine) { ui.notifications?.warn("⚠️ Выберите токен машины."); return false; }
  if (!canWrite(machine)) return false;
  const pr = num(ds.pr);
  const r = await new Roll(`3d10+${20 + 3 * pr}`).evaluate();
  await establishControl(machine, "", { sourceItemUuid: ds.itemUuid, extra: { kind: "uprising", controllerName: `дух машины (${r.total})`, ...await roundGrant(2 * pr, "Восстание Металла", machine) } });
  await postTestCard(machine, { title: `Восстание Металла — ${esc(machine.name)}`,
    lines: [line(`Машина не слушает пилотов. Характеристики пилотирования нового духа — <b>${r.total}</b>. Враждебна всем, прежде всего бывшим пилотам; Инициатива брошена, действует со следующего Раунда.`)] }, { rolls: [r] });
  return true;
}

// ── Техночудеса ─────────────────────────────────────────────────────────────

/** Удавшаяся активация: карточка встречного теста каждой цели (T). */
export async function controlTechOnSuccess(actor, item, { deg = 1, threshold = 0 } = {}) {
  const kind = controlPowerOf(item);
  if (!["numerica", "phantasm", "sheev", "initiation", "confession"].includes(kind)) return;
  const limit = kind === "sheev" ? Math.max(1, num(actor.system?.characteristics?.int?.bonus)) : 1;
  const targets = [...new Set([...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a && a !== actor))].slice(0, limit);
  if (!targets.length) return ui.notifications?.warn(`«${item.name}»: выделите цель (T) и активируйте снова.`);
  if (kind === "confession") {
    const have = controlledList(actor).filter(x => x.kind === kind).length, max = num(actor.system?.corruptionBonus);
    if (have >= max) return ui.notifications?.warn(`«${item.name}»: машин под контролем уже ${have} из ${max} (Cor.b).`);
  }
  for (const t of targets) await techContestCard(t, { casterUuid: actor.uuid, itemUuid: item.uuid, kind, deg, threshold });
}

/** Сторона цели: наложенное Инфограждение (готовые Успехи) или бросок Tech-Use(I)+0. */
async function techSide(roller, target, { infoguard = false, attackerUuid = "" } = {}) {
  if (infoguard) {
    const best = Math.max(0, ...[...(target?.items ?? [])].filter(i => supportsInfoguard(i) && (i.system?.equipped ?? true)).map(i => num(i.system?.infoguard)));
    const bonus = confessionInfoguard(target, attackerUuid);
    if (best + bonus > 0) return { side: { success: true, deg: best + bonus, threshold: 0 }, text: `Инфограждение ${best}${bonus ? ` + ${bonus} (Исповедь)` : ""}`, rolls: [] };
  }
  const rm = collectTestMods(roller, { kind: "skill", skill: "techUse", char: "int" });
  const eff = techUseTotal(roller) + rm.total;
  const r = await new Roll("1d100").evaluate();
  const o = testOutcome(r.total, eff);
  return { side: { ...o, threshold: eff }, text: `${esc(roller.name)}: Tech-Use(I)+0 — ${r.total} против ${eff}, ${o.success ? "Успехов" : "Провалов"} ${o.deg}`, rolls: [r] };
}

async function ctrlResist(ds) {
  const target = await byUuid(ds.targetUuid), caster = await byUuid(ds.casterUuid);
  const item = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
  if (!target || !caster || !item || !canWrite(target)) return false;
  const kind = ds.control, again = !!ds.again;
  // Приказ Шива: машину отстаивает её техножрец — выбранный токен.
  const sel = kind === "sheev" ? globalThis.canvas?.tokens?.controlled?.[0]?.actor : null;
  const t = await techSide(sel && sel !== caster ? sel : target, target, { infoguard: !!CONTROL_POWERS[kind]?.infoguard, attackerUuid: caster.uuid });
  const res = resolveOpposed({ deg: num(ds.deg), success: true, threshold: num(ds.threshold) }, t.side);
  const sections = [];
  let text;
  if (again) {
    const held = controlOf(target)?.sourceItemUuid === item.uuid;
    if (res.winner === "theirs" && held) await releaseControl(target);
    text = res.winner === "theirs" ? "<span class=\"roll-success\">Вырвался.</span>" : "<span class=\"roll-failure\">Контроль держится.</span>";
  } else if (res.winner === "mine" && !sourceHolds(kind, item)) {
    text = "<span class=\"roll-success\">Процесс уже снят — контроль не наложен.</span>";
  } else if (res.winner === "mine") {
    const corb = kind === "confession" ? num(caster.system?.corruptionBonus) : 0;
    await establishControl(target, caster.uuid, { sourceItemUuid: item.uuid, permanent: true,
      extra: { kind, deg: num(ds.deg), threshold: num(ds.threshold), margin: num(res.margin), ...(corb ? { corb } : {}) } });
    text = `<span class="roll-failure">${CONTROL_POWERS[kind].won}</span>`;
    if (kind === "sheev") sections.push(psyTailButton("ctrlSheevBack", `Бывший хозяин: ${SHEEV_COST} ⚙ и Tech-Use(I)+0 (больше ${num(res.margin)} Успехов)`, { "target-uuid": target.uuid },
      "Выберите токен бывшего хозяина. Раз в Ход за машину."));
  } else text = "<span class=\"roll-success\">Устоял.</span>";
  await postTestCard(target, { title: `${esc(CONTROL_POWERS[kind]?.title ?? item.name)} — ${esc(target.name)}`,
    lines: [line(`${esc(caster.name)}: ${num(ds.deg)} Успех(ов). ${t.text}.`)], outcome: text, sections }, { rolls: t.rolls });
  return true;
}

async function sheevBack(ds) {
  const machine = await byUuid(ds.targetUuid), owner = globalThis.canvas?.tokens?.controlled?.[0]?.actor;
  const control = controlOf(machine);
  if (control?.kind !== "sheev") return ui.notifications?.info("Машина уже не под Приказом.");
  if (!owner || owner === machine) return ui.notifications?.warn("⚠️ Выберите токен бывшего хозяина.");
  if (!canWrite(owner) || !canWrite(machine)) return;
  const combat = combatNow(), now = combat ? `${combat.id}:${combat.round}:${combat.turn}:${machine.uuid}` : "";
  const tried = owner.getFlag(NS, SHEEV_TRY_FLAG) ?? [];
  if (now && tried.includes(now)) return ui.notifications?.warn("В этот Ход попытка за эту машину уже была.");
  const cog = num(owner.system?.cognition?.value);
  if (cog < SHEEV_COST) return ui.notifications?.warn(`⚠️ Не хватает Когниции: нужно ${SHEEV_COST}, есть ${cog}.`);
  await owner.update({ "system.cognition.value": cog - SHEEV_COST, ...(now ? { [`flags.${NS}.${SHEEV_TRY_FLAG}`]: [...tried.filter(x => x.startsWith(now.split(":").slice(0, 3).join(":"))), now] } : {}) });
  const t = await techSide(owner, machine);
  const ok = t.side.success && t.side.deg > num(control.margin);
  if (ok) await releaseControl(machine);
  await postTestCard(owner, { title: `Приказ Старца Шива: вернуть — ${esc(machine.name)}`, lines: [line(`−${SHEEV_COST} ⚙. ${t.text}; нужно больше ${num(control.margin)}.`)],
    outcome: ok ? "<span class=\"roll-success\">Машина снова своя.</span>" : "<span class=\"roll-failure\">Машина не слушается.</span>" }, { rolls: t.rolls });
}

// ── Порабощение: вырваться ──────────────────────────────────────────────────

async function enthrallBreak(ds, how) {
  const t = await byUuid(ds.targetUuid), control = controlOf(t);
  if (control?.kind !== "enthrall") { ui.notifications?.info("Порабощение уже снято."); return false; }
  if (!canWrite(t)) return false;
  let mod = 0, paid = "";
  if (how === "fate") {
    const { spendFromInfamyPool } = await import("../apps/infamy-points.mjs");
    const spend = await spendFromInfamyPool(t, 1, "system.fate.value");
    if (!spend) return false;
    await t.update({ "system.fate.value": spend.poolValue });
    paid = "Потрачено 1 Очко. ";
  } else if (how === "burn") {
    const have = num(t.system?.fate?.value);
    if (!have) { ui.notifications?.warn("Нет Очков Судьбы."); return false; }
    const { askSelect } = await import("./psyker-elite-common.mjs");
    const k = num(await askSelect("Порабощение", "Сжечь Очков Судьбы", Array.from({ length: have }, (_, i) => ({ value: String(i + 1), label: `${i + 1} (+${30 * (i + 1)})` }))));
    if (!k) return false;
    // База, а не итог: итог несёт прибавки эффектов (Эльданар +1), и запись
    // итога в базу удвоила бы их (helpers/effect-overrides-submit.mjs).
    await t.update({ "system.fate.value": have - k, "system.fate.max": Math.max(0, num(t._source?.system?.fate?.max ?? t.system?.fate?.max) - k) });
    mod = 30 * k;
    paid = `Сожжено Очков Судьбы: ${k}. `;
  }
  const test = await rollConditionCharTest(t, "wp", mod);
  const out = testOutcome(test.rv, test.eff);
  const free = how === "suicide" ? test.success
    : resolveOpposed({ deg: num(control.deg), success: true, threshold: num(control.threshold) }, { ...out, success: test.success, threshold: test.eff }).winner === "theirs";
  if (free) await releaseControl(t);
  await postTestCard(t, { title: `Порабощение — ${esc(t.name)}`, lines: [line(`${paid}W+${mod}: ${test.rv} против ${test.eff}${how === "suicide" ? "" : `, против ${num(control.deg)} Успехов псайкера`}.`)],
    outcome: free ? "<span class=\"roll-success\">Вырвался из-под контроля.</span>" : "<span class=\"roll-failure\">Контроль держится.</span>" }, { rolls: [test.roll] });
  return true;
}

// ── Демонические Латы ───────────────────────────────────────────────────────

async function plateTest(ds) {
  const actor = await byUuid(ds.actorUuid), armour = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
  const demon = armour?.flags?.[NS]?.daemonPlate;
  if (!actor || !demon || !canWrite(actor)) return false;
  const test = await rollConditionCharTest(actor, "wp", 0);
  const thr = 10 * num(demon.wb) + 40;
  const r = await new Roll("1d100").evaluate();
  const d = testOutcome(r.total, thr);
  const res = resolveOpposed({ ...testOutcome(test.rv, test.eff), success: test.success, threshold: test.eff }, { ...d, threshold: thr });
  const lost = res.winner !== "mine";
  if (lost) await establishControl(actor, "", { sourceItemUuid: armour.uuid, unit: "worldTime", durationValue: DAY, worldTime: num(game.time?.worldTime),
    extra: { kind: "daemonPlate", controllerName: demon.name || "демон доспеха" } });
  await postTestCard(actor, { title: `Демонические Латы: Владычество — ${esc(actor.name)}`,
    lines: [line(`W+0: ${test.rv} против ${test.eff}.`), line(`Демон ${esc(demon.name ?? "")}: ${r.total} против ${thr} (10×W.b +40).`)],
    outcome: lost ? "<span class=\"roll-failure\">Под контролем демона на сутки или пока доспех не снят.</span>" : "<span class=\"roll-success\">Демон покорён на сутки.</span>" }, { rolls: [test.roll, r] });
  return true;
}

// ── Кнопки ──────────────────────────────────────────────────────────────────

export async function resolveControlButton(ds, message) {
  const once = fn => runCardOnce(message, "controlCardUsed", fn, "С этой карточки уже брошено.");
  switch (ds.kind) {
    case "ctrlResist": return once(() => ctrlResist(ds));
    case "ctrlSheevBack": return sheevBack(ds);
    case "ctrlSuicide": return once(() => enthrallBreak(ds, "suicide"));
    case "ctrlFate": return once(() => enthrallBreak(ds, "fate"));
    case "ctrlBurn": return once(() => enthrallBreak(ds, "burn"));
    case "ctrlUprising": return once(() => uprising(ds));
    case "ctrlPlate": return once(() => plateTest(ds));
    default: return false;
  }
}

/** Порабощённый вышел из дальности — Ступор на 1 Раунд. */
export async function enthrallLostRange(item, target) {
  if (!target || !itemHasName(item, CONTROL_POWERS.enthrall.name) || controlOf(target)?.sourceItemUuid !== item.uuid) return;
  const { applyConditionWithDuration } = await import("./condition-effects.mjs");
  await applyConditionWithDuration(target, "dazed", { value: 1, unit: "rounds" });
}
