// module/combat/psy-tails.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Хвосты» психосил с профилем атаки (core, раздел «Психосилы») — Foundry-обвязка
//  над rules/psy-tails.mjs: кнопки карточки манифестации, поправки попадания,
//  эффекты после Ран, связь «пленник — поддержание». Такты Хода и ауры —
//  combat/psy-tails-turn.mjs.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { resolveOpposed } from "../rules/test-kind.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { itemHasName, sizeOf } from "../rules/predicates.mjs";
import { bodyWeightOrEstimate } from "../rules/improvised-weapon.mjs";
import { conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { runCardOnce } from "./card-once.mjs";
import { tokenDistance } from "./facing.mjs";
import {
  psyTailHit, psyTailOf, mindSliverSplit, isWarpUnstable, impaleMod, ramStopsAt, corruptionOf,
  PSY_BOUND_FLAG, psyBoundOf, PSY_SNARE_S_ONLY, jumpMeters, BANISHMENT_FLAG, MINDSCOURGE_FLAG, PSY_BLOCK_FLAG
} from "../rules/psy-tails.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const note = html => `<div class="dmg-tb-note">${html}</div>`;
export const combatNow = () => (globalThis.game?.combat?.started ? game.combat : null);
const docActor = d => d?.actor ?? d ?? null;
export const byUuid = async uuid => docActor(uuid ? await fromUuid(uuid).catch(() => null) : null);
export const tokenDocOf = actor => actor?.token ?? actor?.getActiveTokens?.(false, true)?.[0] ?? null;
/** Акторы токенов текущей сцены. */
export const sceneActors = () => [...(globalThis.canvas?.scene?.tokens ?? game.combat?.scene?.tokens ?? [])].map(t => t.actor).filter(Boolean);
export const isMainGM = () => game.users?.activeGM ? !!game.users.activeGM.isSelf : !!game.user?.isGM;

// ── Атрибуты кнопки урона психосилы ─────────────────────────────────────────

/** Свойства попадания для data-* — те же, что у оружия (attack-card.mjs), кроме дистанционных мелочей. */
export function psyHitAttrs(wp, { hasExtreme = false, haywire = null } = {}) {
  const hwRating = haywire ? Math.max(haywire.rating, wp.haywire ? num(wp.haywireRating) : 0) : (wp.haywire ? num(wp.haywireRating) : "");
  return ` data-felling="${wp.fellingRating ?? 0}"
                data-primitive="${wp.primitive ? 1 : 0}"
                data-ignore-shield="${wp.ignoreShield ? 1 : 0}" data-ignore-cover="${wp.ignoreCover ? 1 : 0}"
                data-ignore-dome-shield="${wp.ignoreDomeShields ? 1 : 0}" data-ignore-pen-shield="${wp.ignorePenetratingShields ? 1 : 0}"
                data-warp-soak="${wp.warpSoak ? 1 : 0}"
                data-lance="${wp.lance ? 1 : 0}"
                data-sanctified="${wp.sanctified ? 1 : 0}"
                data-blast="${wp.blastRating ?? 0}" data-flame="${wp.flame ? 1 : 0}" data-power-field="${wp.powerField ? 1 : 0}"
                data-spray="${wp.spray ? 1 : 0}" data-devastating="${wp.devastatingRating ?? 0}"
                data-corrosive="${wp.corrosiveRating ?? 0}" data-crippling="${wp.cripplingRating ?? 0}" data-piercing="${wp.piercing ? 1 : 0}"
                data-haywire="${hwRating}" data-haywire-power="${haywire ? haywire.power : (wp.haywirePower ?? "")}" data-haywire-dmg2="${wp.haywireDamage2 || ""}"
                data-has-extreme="${hasExtreme ? 1 : 0}"`;
}

/** Метка хвоста на кнопке. */
export function psyTailAttrs(tail, { pr = 0, deg = 0, itemUuid = "", formula = "", heal = "" } = {}) {
  return ` data-psy-tail="${tail}" data-psy-pr="${pr}" data-psy-deg="${deg}" data-psy-item-uuid="${esc(itemUuid)}" data-psy-formula="${esc(formula)}" data-psy-heal="${esc(heal)}"`;
}

/** Данные попадания, которое сила наносит позже сама (аура, Клеть, Бездна). */
export function psyHitData({ actor, item, atk, pen, wp, tail, pr, deg, formula }) {
  return {
    formula, penetration: num(pen), damageType: atk.damageType, damageSubtype: atk.damageSubtype || "", hitLocation: "Торс",
    weaponName: item.name, attackerName: actor.name, attackerUuid: actor.uuid,
    psychicPowerType: item.system?.powerType || "", warpSoak: !!wp.warpSoak, sanctified: !!wp.sanctified, lance: !!wp.lance,
    props: atk.props ?? [], felling: num(wp.fellingRating), cripplingRating: num(wp.cripplingRating), flame: !!wp.flame,
    devastating: num(wp.devastatingRating), psyTail: tail, psyPr: num(pr), psyDeg: num(deg), psyItemUuid: item.uuid
  };
}

/** Нанести сохранённое попадание цели: свой бросок урона на каждую. */
export async function applyPsyHit(target, hit, over = {}) {
  const { applyDamageToActor } = await import("./damage.mjs");
  const r = await new Roll(over.formula || hit.formula).evaluate();
  const { formula: _f, props: _p, ...data } = { ...hit, ...over };
  await applyDamageToActor(target, { ...data, rawDamage: r.total });
  return r;
}

// ── Карточка манифестации ───────────────────────────────────────────────────

/** Кнопка хвоста. */
export const psyTailButton = (kind, label, attrs = {}, title = "") =>
  `<button type="button" class="wh-psy-tail-btn" data-kind="${kind}" title="${esc(title)}"${Object.entries(attrs).map(([k, v]) => ` data-${k}="${esc(String(v ?? ""))}"`).join("")}>${label}</button>`;
const btn = psyTailButton;

/** Кнопки хвоста под карточкой успешной манифестации. ctx: { actor, item, pr, deg, rangePR, hit }. */
export function psyTailCardHtml(key, { actor, item, pr, deg, rangePR, hit }) {
  const base = { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr, deg };
  const hitJson = JSON.stringify(hit ?? {});
  const b = {
    rainOfFoulness: () => btn("suppress", "Подавление+0 (цель без Нургла)", { ...base, mod: 0 }),
    wrathOfAges: () => btn("suppress", "Подавление−20 (попало или Избежал)", { ...base, mod: -20 }),
    boreas: () => btn("hypothermia", "Борей: T−10 или Гипотермия (получил урон)", { ...base, mod: -10 }),
    impale: () => btn("impale", "Пронзание: S / Athletics или пика сдвигает", { ...base, range: rangePR }),
    batteringRam: () => btn("ram", "Таран: сбит с ног и отброшен", base),
    abyss: () => btn("abyss", "Бездна: цель полностью в шаблоне", { ...base, hit: hitJson }, "Выберите токен цели. Держится, пока сила поддерживается."),
    foulCage: () => btn("cage", `Поставить Клеть (Blast ${pr} м)`, { ...base, hit: hitJson }),
    eyeOfTheStorm: () => btn("eye", `Удар Глаза Шторма (до ${pr} целей, W+10)`, { ...base, hit: hitJson }, "Свободное действие раз в Ход. Выделите цели (T) в ауре."),
    electrosurge: () => btn("electrosurge", "Рукопашная: Стандартная за свободное действие", base),
    thundergod: () => btn("thunder", `Взрыв вокруг: 2d10+${pr} X, Blast (${pr}), Shocking`, base),
    corpseBurst: () => btn("corpse", "Взорвать труп", { ...base, hit: hitJson }, "Выберите токен трупа. Затем поставьте шаблон — накрытые станут целями.")
      + btn("corpseSplash", "Накрытым взрывом (T): A+0 или −10 WS/BS", base),
    jump: () => btn("jumpVault", "Прыжок из рукопашной (Вольт): WS врагов (T) против психотеста", base),
    flameEater: () => btn("eatFlame", `Потушить пламя (до ${pr}) и вылечиться`, base, "Горящих персонажей выделите целями (T)."),
    electrodrain: () => btn("drain", "Разрядить электричество вокруг", base),
    darknessWithin: () => btn("shadowFear", `Тень застыла: жертва — Страх (1) на ${pr} Раунд(ов)`, base, "Выберите токен убитой этой силой жертвы.")
  }[key];
  return b ? `<div class="roll-wprop-effects"><div class="roll-section-head">Особый эффект силы</div>${b()}</div>` : "";
}

/** Автоматика сразу после успеха: слепота Взора, иммунитет и аура Короны. Строки карточки. */
export async function psyTailOnSuccess(key, { actor, item, pr, hit, allRolls = [], wp = {} }) {
  if (key === "infernalGaze") {
    const daemonic = actor.type === "daemon" || actor.type === "demonPrince"
      || [...(actor.items ?? [])].some(i => i.type === "trait" && itemHasName(i, "Daemonic"));
    if (daemonic) return [];
    const thr = corruptionOf(actor) + 10;
    const r = await new Roll("1d100").evaluate();
    allRolls.push(r);
    if (testOutcome(r.total, thr).success) return [line(`Инфернальный Взор: Cor+10 — ${r.total} против ${thr}, глаза выдержали.`)];
    const { applyConditionWithDuration } = await import("./condition-effects.mjs");
    await applyConditionWithDuration(actor, "blinded", { value: 1, unit: "rounds" });
    return [line(`Инфернальный Взор: Cor+10 — ${r.total} против ${thr}, псайкер <b>Ослеп на 1 Раунд</b>.`)];
  }
  if (key === "corona") {
    const immune = [...(game.user?.targets ?? [])].map(t => t.actor?.uuid).filter(Boolean).slice(0, pr);
    const radius = num(wp.blastRating) || Math.ceil(pr / 2);
    await item.update({ [`flags.${NS}.psyAura`]: { hit: { ...hit, psyImmune: immune }, radius } });
    return [line(`Корона: ${radius} м вокруг псайкера — попадание при входе и в начале Хода. Иммунны: псайкер${immune.length ? ` и выделенные (T): ${immune.length}` : " (до PR выделенных целями (T) при манифестации)"}.`)];
  }
  if (key === "nurglesRot") {
    const radius = 5 * pr;
    await item.update({ [`flags.${NS}.psyAura`]: { hit, radius } });
    return [line(`Гниль Нургла: аура ${radius} м — попадание при входе и в начале Хода; слуги Нургла иммунны. После развеивания выжившие — T−30 или болезнь.`)];
  }
  if (key === "jump") {
    const j = jumpMeters(pr);
    return [line(`Прыжок: до <b>${j.length} м</b> в длину и <b>${j.height} м</b> в высоту, без разбега.`)];
  }
  if (key === "banishment" && combatNow()) await item.setFlag(NS, BANISHMENT_FLAG, { combatId: combatNow().id, round: combatNow().round });
  if (key === "eyeOfTheStorm") await item.update({ [`flags.${NS}.psyAura`]: { hit, pr } });
  return [];
}

// ── Попадание ───────────────────────────────────────────────────────────────

const STORM_MUTATION_FLAG = "stormOfChangeMutation";
const GIFT_MUTATION_FLAG = "giftOfChaosMutation";

/** До поглощения: skip — попадания нет; иначе новые данные урона и строки. */
export async function psyTailBeforeDamage(actor, data) {
  const key = data?.psyTail;
  if (!key) return { data, notes: [] };
  const notes = [];
  let d = data;
  if (key === "stormOfChange" && data.psyFormula) {
    const { rollExtremeDamage } = await import("./attack.mjs");
    const r = await new Roll(data.psyFormula).evaluate();
    const ext = await rollExtremeDamage(r, { wp: { extremeThreshold: 10 }, damageType: data.damageType, hitLocation: data.hitLocation, attacker: await byUuid(data.attackerUuid) });
    d = { ...d, rawDamage: r.total, hasExtreme: !!ext.hasExtreme };
    notes.push(note(`Шторм Перемен: свой бросок урона — ${r.total}${ext.hasExtreme ? ", Экстремальный" : ""}.`));
  }
  const res = psyTailHit(key, actor, d);
  if (res.skip) return { skip: res.skip };
  if (res.patch) d = { ...d, ...res.patch };
  if (res.note) notes.push(note(esc(res.note)));
  return { data: d, notes };
}

/** Осколок Разума: вместо Ран — W и I, отменяется вместе с поддержанием. */
export async function psyTailNet(actor, data, net) {
  if (data?.psyTail === "deathgrip" && /fatigue/i.test(data.psyFormula || "")) {
    const add = Math.floor(num(net) / 3);
    const { addFatigue } = await import("../sheets/tabs/conditions.mjs");
    if (add > 0) await addFatigue(actor, add, { external: true });
    return { net: 0, note: note(`Смертельная Хватка: вместо урона — ${add} Усталости (1 за каждые 3).`) };
  }
  if (data?.psyTail !== "mindSliver" || !(net > 0) || isWarpUnstable(actor)) return { net, note: "" };
  const { applyCharDamage } = await import("./char-damage.mjs");
  const part = mindSliverSplit(net);
  for (const [k, amount] of Object.entries(part)) {
    if (amount > 0) await applyCharDamage(actor, k, amount, { portion: { hours: 0, source: `psy:${data.psyItemUuid}`, noMagic: true } });
  }
  await bindTo(actor, { kind: "mindSliver", itemUuid: data.psyItemUuid, casterUuid: data.attackerUuid, name: data.weaponName });
  return { net: 0, note: note(`Осколок Разума: −${part.wp} W и −${part.int} I вместо Ран — пока сила поддерживается.`) };
}

/** После Ран: строки карточки урона. */
export async function psyTailAfterDamage(actor, data, { netDamage = 0 } = {}) {
  const key = data?.psyTail;
  if (!key) return [];
  const out = [];
  if (key === "mindscourge" && netDamage > 0) {
    const rounds = Math.max(1, num(data.psyDeg));
    await actor.setFlag(NS, MINDSCOURGE_FLAG, { rounds, name: data.weaponName });
    out.push(note(`Мыслеплеть: ${rounds} Ход(ов) в начале Хода — 1d5 урона в I, W и F.`));
  }
  if (key === "purgeSoul" && corruptionOf(actor) >= 60) {
    const r = await new Roll("1d5").evaluate();
    await actor.update({ "system.corruption.value": Math.max(0, corruptionOf(actor) - r.total) });
    out.push(note(`Очищение Души: −${r.total} Порчи. Избегать этого попадания нельзя.`));
  }
  if (key === "stormOfChange" && data.hasExtreme) out.push(note(await psyMutation(actor, STORM_MUTATION_FLAG, "Шторм Перемен")));
  if (key === "giftOfChaos" && netDamage > 0) out.push(note(await psyMutation(actor, GIFT_MUTATION_FLAG, "Дар Хаоса")));
  if (key === "nurglesRot" && netDamage > 0) await bindTo(actor, { kind: "nurglesRot", itemUuid: data.psyItemUuid, casterUuid: data.attackerUuid, name: data.weaponName });
  const b = (kind, label, extra = {}) => btn(kind, label, { "target-uuid": actor.uuid, "caster-uuid": data.attackerUuid, "item-uuid": data.psyItemUuid, pr: data.psyPr, ...extra });
  if (key === "psychicScourge" && netDamage > 0 && [...(actor.items ?? [])].some(i => i.type === "psychicPower")) {
    out.push(b("scourge", `Психический Бич: запереть силу цели на ${num(data.psyPr)} мин`));
  }
  if (key === "lifeLeech" && netDamage > 0 && data.psyHeal) out.push(b("leech", `Вытянуть жизнь: до ${esc(data.psyHeal)} Ран`, { heal: data.psyHeal, max: netDamage }));
  return out;
}

/** Случайная Мутация (Шторм Перемен, Дар Хаоса); прежняя от этой же силы заменяется. */
async function psyMutation(actor, flag, title) {
  if (hasRuleFlag(actor, "mutation.physicalImmune")) return `${title}: физические мутации на цель не действуют.`;
  const { mutationByRoll, mutationItemData } = await import("../constants/mutations.mjs");
  const r = await new Roll("1d100").evaluate();
  const name = mutationByRoll(r.total);
  const data = structuredClone(await mutationItemData(name, ""));
  delete data._id; delete data.folder; delete data.folderParent;
  data.flags = { ...(data.flags ?? {}), [NS]: { ...(data.flags?.[NS] ?? {}), [flag]: true } };
  const old = [...(actor.items ?? [])].filter(i => i.flags?.[NS]?.[flag]);
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  await actor.createEmbeddedDocuments("Item", [data]);
  return `${title}: Мутация (d100 = ${r.total}) — <b>${esc(name)}</b>${old.length ? ", прежняя от этой силы заменена" : ""}.`;
}

// ── Пленники поддержания ────────────────────────────────────────────────────

/** Записать пленника силы. */
export async function bindTo(actor, entry) {
  const rest = psyBoundOf(actor).filter(e => !(e.kind === entry.kind && e.itemUuid === entry.itemUuid));
  await actor.setFlag(NS, PSY_BOUND_FLAG, [...rest, entry]);
}

const SNARE_KINDS = ["cocytus", "graveyard", "foulCage", "rockmaw"];

/** Провален тест Snare от «хвостатой» силы: запись пленника. Возвращает { sOnly, free, html }. */
export async function psySnareApplied(actor, ds, rating) {
  const key = ds.wpPsyTail || "";
  if (!SNARE_KINDS.includes(key)) return { sOnly: false, html: "" };
  const item = ds.wpPsyItemUuid ? await fromUuid(ds.wpPsyItemUuid).catch(() => null) : null;
  const sOnly = PSY_SNARE_S_ONLY.includes(key);
  const entry = { kind: key, itemUuid: ds.wpPsyItemUuid || "", casterUuid: item?.actor?.uuid ?? "", name: item?.name ?? "", rating: num(rating) };
  if (key === "cocytus") {
    // Связывает глыбой, только если псайкер поддерживает силу.
    if (item && !item.system?.isSustained) {
      await actor.update(conditionRemoveFields("helpless"));
      return { sOnly, free: true, html: line("Коцит: псайкер не поддерживает силу — глыба не держится, цель свободна.") };
    }
    const { setCarapace } = await import("./glacial-carapace.mjs");
    const ap = 2 * Math.max(1, num(ds.wpPsyPr));
    await setCarapace(actor, { ap, itemUuid: entry.itemUuid, cocytus: true });
    const fields = conditionApplyFields("suffocating", null, actor);
    if (Object.keys(fields).length) await actor.update(fields);
    await bindTo(actor, entry);
    return { sOnly, html: line(`Коцит: ледяная глыба — ${ap} AP на всё тело, цель задыхается; вырваться только Силой.`) };
  }
  await bindTo(actor, entry);
  return { sOnly, html: line({
    graveyard: "Кладбище: цель распята на кровавом кресте в 1 м над землёй; развеивание силы её отпускает.",
    foulCage: "Проклятая Клеть: цель связана цепями; развеивание силы её отпускает.",
    rockmaw: "Каменная Пасть: цель под землёй (укрыта от атак); вырваться только Силой."
  }[key]) };
}

/** Снять путы одной силы с одного пленника. Возвращает снятые записи. */
export async function releasePsyBinding(actor, itemUuid, { kinds = null } = {}) {
  const all = psyBoundOf(actor);
  const gone = all.filter(e => e.itemUuid === itemUuid && e.kind !== "rockmaw" && (!kinds || kinds.includes(e.kind)));
  if (!gone.length) return [];
  const rest = all.filter(e => !gone.includes(e));
  const upd = { [`flags.${NS}.${PSY_BOUND_FLAG}`]: rest };
  const has = k => gone.some(e => e.kind === k);
  if (gone.some(e => SNARE_KINDS.includes(e.kind)) && !rest.some(e => SNARE_KINDS.includes(e.kind))) Object.assign(upd, conditionRemoveFields("helpless"));
  if (has("cocytus")) Object.assign(upd, conditionRemoveFields("suffocating"));
  if (has("mindSliver")) upd["system.charLossPortions"] = (actor.system?.charLossPortions ?? []).filter(p => p.source !== `psy:${itemUuid}`);
  await actor.update(upd);
  if (has("cocytus") && actor.getFlag?.(NS, "glacialCarapace")?.itemUuid === itemUuid) await actor.unsetFlag(NS, "glacialCarapace");
  return gone;
}

/** Путы разорваны или перерезаны: записи пленника от Snare больше не держат. */
export async function forgetSnareBindings(actor) {
  for (const e of psyBoundOf(actor).filter(x => SNARE_KINDS.includes(x.kind))) {
    if (e.kind === "rockmaw") await actor.setFlag(NS, PSY_BOUND_FLAG, psyBoundOf(actor).filter(x => x !== e && !(x.kind === e.kind && x.itemUuid === e.itemUuid)));
    else await releasePsyBinding(actor, e.itemUuid, { kinds: [e.kind] });
  }
}

/** Сила развеяна: все её пленники свободны, стоящие зоны исчезают (активный ГМ). ended — действовала до этого. */
export async function releasePsyBound(item, { ended = true } = {}) {
  if (!isMainGM() || !item?.uuid) return;
  if (ended) await (await import("./psy-body.mjs")).psyBodyEnded(item);
  await (await import("./psy-creatures.mjs")).releaseCreatures(item);
  const names = [], rotten = [];
  const seen = new Set();
  for (const actor of [...sceneActors(), ...(game.actors ?? [])]) {
    if (!actor || seen.has(actor.uuid)) continue;
    seen.add(actor.uuid);
    if (!psyBoundOf(actor).some(e => e.itemUuid === item.uuid)) continue;
    const gone = await releasePsyBinding(actor, item.uuid);
    if (gone.some(e => e.kind !== "nurglesRot")) names.push(actor.name);
    if (gone.some(e => e.kind === "nurglesRot") && !actor.flags?.[NS]?.deceased) rotten.push(actor);
  }
  for (const scene of game.scenes ?? []) {
    const ids = [...(scene.regions ?? [])].filter(r => r.flags?.[NS]?.psyZone === item.uuid && r.flags[NS].psyField?.left == null).map(r => r.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
  // Зоны со своим сроком (psyField.left: Веретено в Огне) доживают его сами (combat/psy-fields.mjs).
  if (item.flags?.[NS]?.psyAura && item.actor?.items?.get?.(item.id)) await item.update({ [`flags.${NS}.-=psyAura`]: null });
  if (rotten.length) {
    const { nurglesRotInfect } = await import("./psy-tails-cast.mjs");
    for (const actor of rotten) await nurglesRotInfect(actor);
  }
  if (names.length) await postTestCard(item.actor, { title: `${esc(item.name)} — развеяна`, lines: [line(`Свободны: ${names.map(esc).join(", ")}.`)] }, { sound: false });
}

// ── Кнопки ──────────────────────────────────────────────────────────────────

export const pickTarget = async ds => {
  if (ds.targetUuid) return byUuid(ds.targetUuid);
  const t = globalThis.canvas?.tokens?.controlled?.[0]?.actor ?? null;
  if (!t) ui.notifications?.warn("⚠️ Выберите токен цели на сцене!");
  return t;
};
export const canWrite = a => {
  if (a?.isOwner !== false) return true;
  ui.notifications?.warn(`⚠️ Нет прав менять ${a.name} — нажмёт владелец или ГМ.`);
  return false;
};
const parseHit = s => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

/** Клик по кнопке хвоста. */
export async function resolvePsyTailButton(ds, message = null) {
  if (String(ds.kind).startsWith("ctrl")) return (await import("./actor-control-cast.mjs")).resolveControlButton(ds, message);
  const pr = num(ds.pr);
  const caster = await byUuid(ds.casterUuid);
  const item = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
  switch (ds.kind) {
    case "suppress": {
      const t = await pickTarget(ds);
      if (!t) return;
      const { actorPatronKey } = await import("../rules/talent-targets.mjs");
      if (psyTailOf(item) === "rainOfFoulness" && actorPatronKey(t) === "nurgle") return ui.notifications.info(`${t.name}: слуга Нургла — тест не нужен.`);
      const { rollSuppressionTest } = await import("./suppression.mjs");
      return rollSuppressionTest(t, { mod: num(ds.mod), sourceLabel: item?.name ?? "Психосила", sourceActor: caster });
    }
    case "hypothermia": {
      const t = await pickTarget(ds);
      if (!t || !canWrite(t)) return;
      const { rollHypothermiaTest } = await import("./hypothermia.mjs");
      return rollHypothermiaTest(t, num(ds.mod), { source: item?.name ?? "Криомантия" });
    }
    case "impale": return impaleTest(ds, caster, pr);
    case "impalePin": return pinImpaled(ds, item);
    case "ram": {
      const t = await pickTarget(ds);
      if (!t || !canWrite(t)) return;
      const kg = num(bodyWeightOrEstimate(t));
      if (ramStopsAt(pr, kg)) return postTestCard(t, { title: `Таран → ${esc(t.name)}`, outcome: `<span class="roll-success">Вес ${kg} кг — устоял, снаряд остановлен.</span>` }, { sound: false });
      const fields = conditionApplyFields("prone", null, t);
      if (Object.keys(fields).length) await t.update(fields);
      return postTestCard(t, { title: `Таран → ${esc(t.name)}`, outcome: `<span class="roll-failure">Сбит с ног и отброшен в сторону с пути снаряда.</span>` }, { sound: false });
    }
    case "abyss": {
      const t = await pickTarget(ds);
      if (!t || !canWrite(t)) return;
      await bindTo(t, { kind: "abyss", itemUuid: ds.itemUuid, casterUuid: ds.casterUuid, name: item?.name ?? "Бездна", hit: parseHit(ds.hit) });
      return postTestCard(t, { title: `Бездна → ${esc(t.name)}`, lines: [line("Заперт в теневом измерении: ни света, ни звука, ни воздуха. Каждый Ход псайкера — ещё попадание без Избегания.")],
        sections: [abyssEscapeButton(t, ds.casterUuid, ds.itemUuid)] }, { sound: false });
    }
    case "abyssEscape": return abyssEscape(ds, caster);
    case "cage": return placeFoulCage(ds, caster, item, pr);
    case "cageSpare": return runCardOnce(message, "psyCageSpareUsed", () => spareCageAllies(ds), "Союзники в этот Ход уже защищены.");
    case "eye": return runCardOnce(message, "psyEyeUsed", () => eyeStrike(ds, caster, pr), "Глаз Шторма: в этот Ход удар уже был.");
    case "electrosurge": return runCardOnce(message, "psySurgeUsed", () => surgeMelee(caster), "Удар за свободное действие уже сделан.");
    case "thunder": return runCardOnce(message, "psyThunderUsed", () => thunderBlast(caster, item, pr), "Взрыв Громовержца уже брошен.");
    case "shadowFear": return shadowFear(ds, pr);
    case "leech": return runCardOnce(message, "psyLeechUsed", () => leechLife(ds, caster), "Жизнь этим попаданием уже вытянута.");
    case "scourge": return runCardOnce(message, "psyScourgeUsed", () => scourgeLock(ds, pr), "Сила этим попаданием уже заперта.");
    case "claws": return runCardOnce(message, "psyClawsUsed", () => infernalClaws(ds, caster, item), "Инфернальные Когти после этого Выжигания уже манифестированы.");
    default: return (await import("./psy-tails-cast.mjs")).resolveCastButton(ds, message, { caster, item, pr });
  }
}

/** Лучший из S и Athletics против пики: { thr, label, roll, ok }. */
export async function impaleRoll(actor, pr) {
  const mod = impaleMod(pr, sizeOf(actor));
  const s = num(actor.system?.characteristics?.s?.total), ath = num(actor.system?.skills?.athletics?.total);
  const skill = ath > s;
  const mods = collectTestMods(actor, skill ? { kind: "skill", key: "athletics", char: "s" } : { kind: "skill", char: "s" });
  const thr = Math.max(s, ath) + mod + mods.total;
  const roll = await new Roll("1d100").evaluate();
  return { thr, label: `${skill ? "Athletics" : "S"}${mod >= 0 ? "+" : ""}${mod}`, roll, ok: testOutcome(roll.total, thr).success };
}

async function impaleTest(ds, caster, pr) {
  const t = await pickTarget(ds);
  if (!t || !canWrite(t)) return;
  const r = await impaleRoll(t, pr);
  const a = tokenDocOf(caster), b = tokenDocOf(t);
  const dist = a && b ? tokenDistance(a, b) : null;
  const left = dist == null ? null : Math.max(0, Math.round((pr - dist) * 10) / 10);
  await postTestCard(t, {
    title: `Пронзание (${r.label}) — ${esc(t.name)}`,
    threshold: `порог <b>${r.thr}</b>, бросок <b>${r.roll.total}</b>`,
    outcome: r.ok ? `<span class="roll-success">Устоял — копьё не сдвинуло.</span>`
      : `<span class="roll-failure">Сдвинут в направлении атаки на ${left == null ? "остаток дальности" : `${left} м`}.</span>`,
    sections: r.ok ? [] : [btn("impalePin", "Сдвинут к стене/полу — пришпилить", { "target-uuid": t.uuid, "caster-uuid": ds.casterUuid, "item-uuid": ds.itemUuid, pr })]
  }, { rolls: [r.roll] });
}

/** Пришпилен к опоре: Движений нет, в конце каждого Хода тест сам (psy-tails-turn.mjs). */
async function pinImpaled(ds, item) {
  const t = await pickTarget(ds);
  if (!t || !canWrite(t)) return;
  if ([...t.items].some(i => i.flags?.[NS]?.psyImpaled)) return ui.notifications.info(`${t.name}: уже пришпилен.`);
  const changes = ["halfMove", "move", "charge", "run"].map(k => ({ key: `system.movement.${k}`, type: "override", value: 0, priority: 90, phase: "final" }));
  await t.createEmbeddedDocuments("Item", [{
    name: "Impaled / Пришпилен", type: "trait", img: "icons/svg/anchor.svg",
    system: { benefit: "Каменный шип держит у опоры: Движений нет. В конце каждого своего Хода — тест S или Athletics, чтобы освободиться." },
    effects: [{ name: "Пришпилен", img: "icons/svg/anchor.svg", transfer: true, system: { changes } }],
    flags: { [NS]: { psyImpaled: { pr: num(ds.pr), itemUuid: ds.itemUuid, name: item?.name ?? "Пронзание" } } }
  }]);
  ui.notifications.info(`${t.name} пришпилен: Движений нет, в конце Хода — тест на освобождение.`);
}

/** Кнопка «вырваться через тень». */
export const abyssEscapeButton = (t, casterUuid, itemUuid) =>
  btn("abyssEscape", "Вырваться через тень (полное действие, W+0 против W+0)", { "target-uuid": t.uuid, "caster-uuid": casterUuid, "item-uuid": itemUuid });

async function abyssEscape(ds, caster) {
  const t = await byUuid(ds.targetUuid);
  if (!t || !caster || !canWrite(t)) return;
  if (!psyBoundOf(t).some(e => e.kind === "abyss" && e.itemUuid === ds.itemUuid)) return ui.notifications.info(`${t.name}: уже не в Бездне.`);
  const mine = await rollConditionCharTest(t, "wp", 0), his = await rollConditionCharTest(caster, "wp", 0);
  const win = resolveOpposed({ ...testOutcome(mine.rv, mine.eff), threshold: mine.eff }, { ...testOutcome(his.rv, his.eff), threshold: his.eff }).winner === "mine";
  if (win) {
    await releasePsyBinding(t, ds.itemUuid, { kinds: ["abyss"] });
    const fields = conditionApplyFields("prone", null, t);
    if (Object.keys(fields).length) await t.update(fields);
  }
  await postTestCard(t, {
    title: `Вырваться из Бездны — ${esc(t.name)}`,
    threshold: `W <b>${mine.eff}</b>: ${mine.rv} против W псайкера <b>${his.eff}</b>: ${his.rv}`,
    outcome: win ? `<span class="roll-success">Вырвался — на месте своей тени, сбит с ног.</span>` : `<span class="roll-failure">Тьма не отпускает.</span>`
  }, { rolls: [mine.roll, his.roll] });
}

/** Клеть: стоящая зона; попадание — только Snare (2), урон связанным — концом Хода псайкера. */
async function placeFoulCage(ds, caster, item, pr) {
  if (!caster || !item) return;
  if (!combatNow()) return ui.notifications.warn("⚠️ Клеть отсчитывает Ходы боя — начните бой.");
  const { placeLingerZone } = await import("../regions/linger-zone.mjs");
  const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
  const region = await placeLingerZone(blastCircleShape(pr, pxPerMeter()), {
    rawDamage: 0, weaponName: item.name, attackerName: caster.name, attackerUuid: caster.uuid, itemUuid: item.uuid,
    psyZone: "foulCage", psyPr: pr
  }, 9999, 0, item.name, pr);
  if (!region) return;
  await region.update({ [`flags.${NS}.psyZone`]: item.uuid });
  await item.update({ "system.isSustained": true, [`flags.${NS}.psyAura`]: { hit: parseHit(ds.hit), cage: true } });
  ui.notifications.info("Проклятая Клеть стоит. Кто входит в неё или заканчивает Ход внутри — карточка попадания.");
}

/** Зона Клети задела токен: карточка попадания (Уклонение −20, Snare (2)). Щадящие союзников — мимо. */
export async function foulCageHit(target, data) {
  if (psyTailHit("foulCage", target, { attackerUuid: data.attackerUuid }).skip) return false;
  if (psyBoundOf(target).some(e => e.kind === "foulCage" && e.itemUuid === data.itemUuid)) return false;
  const item = await fromUuid(data.itemUuid).catch(() => null);
  if (item?.flags?.[NS]?.cageSpare) {
    const a = tokenDocOf(await byUuid(data.attackerUuid)), b = tokenDocOf(target);
    if (a && b && a.disposition === b.disposition) return false;
  }
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  const props = resolveWeaponPropsList([{ key: "snare", rating: 2 }]);
  await postTestCard(target, {
    title: `${esc(data.weaponName)} → ${esc(target.name)}`,
    lines: [line("Цепи Клети: попадание Snare (2). Уклонение — со штрафом <b>−20</b>; урона само попадание не наносит.")],
    sections: [buildTargetEffectButtons(props, { hit: true, forceActor: target, psy: { tail: "foulCage", itemUuid: data.itemUuid, pr: data.psyPr } })]
  }, { sound: false });
  return true;
}

/** Полудействие: Клеть щадит союзников до начала следующего Хода псайкера (снимает psy-tails-turn.mjs). */
async function spareCageAllies(ds) {
  const item = ds.itemUuid ? await fromUuid(ds.itemUuid).catch(() => null) : null;
  if (!item?.isOwner) return false;
  const { spendActionPoints } = await import("./action-economy.mjs");
  if (!(await spendActionPoints(item.actor, 1))) return false;
  await item.setFlag(NS, "cageSpare", true);
  ui.notifications.info("Клеть не атакует союзников до начала следующего Хода псайкера.");
  return true;
}

async function eyeStrike(ds, caster, pr) {
  if (!caster || !canWrite(caster)) return false;
  const hit = parseHit(ds.hit);
  if (!hit.formula) return false;
  const targets = [...(game.user?.targets ?? [])].filter(t => t.actor).slice(0, Math.max(1, pr));
  if (!targets.length) { ui.notifications.warn("⚠️ Выделите цели (T) в ауре."); return false; }
  const a = tokenDocOf(caster);
  const far = targets.filter(t => a && (tokenDistance(a, t) ?? 0) > 5 * pr);
  if (far.length) { ui.notifications.warn(`⚠️ Вне ауры (${5 * pr} м): ${far.map(t => t.name).join(", ")}.`); return false; }
  const lines = [], rolls = [];
  for (const t of targets) {
    const test = await rollConditionCharTest(caster, "wp", 10);
    rolls.push(test.roll);
    if (!test.success) { lines.push(line(`${esc(t.name)}: W+10 — ${test.rv} против ${test.eff}, мимо.`)); continue; }
    const r = await new Roll(hit.formula).evaluate();
    rolls.push(r);
    lines.push(`<div class="roll-damage-hit">${psyHitButton(hit, r.total, t.actor, `${esc(t.name)}: W+10 — ${test.rv} против ${test.eff} → урон <b>${r.total}</b>`)}</div>`);
  }
  await postTestCard(caster, { title: `Глаз Шторма — ${esc(caster.name)}`, lines }, { rolls });
  return true;
}

/** Кнопка урона сохранённого попадания (target — цель известна; Избегание — до нажатия). */
export function psyHitButton(hit, total, target, label) {
  return `<button class="wh-apply-dmg-btn" type="button" data-damage="${total}" data-penetration="${num(hit.penetration)}"
    data-damage-type="${esc(hit.damageType)}" data-damage-subtype="${esc(hit.damageSubtype)}" data-hit-location="Торс"
    data-weapon-name="${esc(hit.weaponName)}" data-attacker="${esc(hit.attackerName)}" data-attacker-uuid="${esc(hit.attackerUuid)}"
    data-psychic="1" data-psy-power-type="${esc(hit.psychicPowerType)}" data-warp-soak="${hit.warpSoak ? 1 : 0}" data-sanctified="${hit.sanctified ? 1 : 0}"
    data-devastating="${num(hit.devastating)}" data-felling="${num(hit.felling)}" data-flame="${hit.flame ? 1 : 0}" data-crippling="${num(hit.cripplingRating)}"
    data-has-extreme="${hit.hasExtreme ? 1 : 0}"${target ? ` data-force-target="${esc(target.uuid)}"` : ""}${psyTailAttrs(hit.psyTail || "", { pr: hit.psyPr, deg: hit.psyDeg, itemUuid: hit.psyItemUuid })}>${label}</button>`;
}

async function surgeMelee(caster) {
  if (!caster || !canWrite(caster)) return false;
  const { actorMeleeContactNow } = await import("./suppression.mjs");
  if (!actorMeleeContactNow(caster)) { ui.notifications.warn(`${caster.name}: не связан рукопашной.`); return false; }
  const { heldWeapons } = await import("../rules/dual-wield-talents.mjs");
  const weapon = heldWeapons(caster).find(w => w.system?.weaponClass === "melee");
  if (!weapon) { ui.notifications.warn(`${caster.name}: в руках нет рукопашного оружия.`); return false; }
  const { showAttackDialog } = await import("../sheets/attack-dialog.mjs");
  await showAttackDialog(caster, weapon, { forceBase: "standard", cleave: true });
  return true;
}

async function thunderBlast(caster, item, pr) {
  if (!caster || !item) return false;
  const r = await new Roll(`2d10+${pr}`).evaluate();
  const { resolveWeaponPropsList, buildTargetEffectButtons, aggregateAuto } = await import("./weapon-properties.mjs");
  const { rollExtremeDamage } = await import("./attack.mjs");
  const props = resolveWeaponPropsList([{ key: "shocking" }]);
  const ext = await rollExtremeDamage(r, { wp: aggregateAuto(props), damageType: "blast", hitLocation: "Торс", attacker: caster });
  const hit = { penetration: 0, damageType: "blast", damageSubtype: "", weaponName: item.name, attackerName: caster.name, attackerUuid: caster.uuid,
    psychicPowerType: "attack", psyTail: "thundergod", psyPr: pr, psyItemUuid: item.uuid, hasExtreme: ext.hasExtreme };
  await postTestCard(caster, {
    title: `Громовержец: взрыв — ${esc(caster.name)}`,
    lines: [line("По всем в шаблоне, кроме основной цели (её бьёт сама молния).")],
    sections: [
      `<button class="wh-place-template-btn" type="button" data-shape="circle" data-meters="${pr}" data-weapon-name="${esc(item.name)}" data-attacker-uuid="${esc(caster.uuid)}" data-item-uuid="${esc(item.uuid)}">🎯 Разместить шаблон Blast (${pr} м)</button>`,
      psyHitButton(hit, r.total, null, `Урон <b>${r.total}</b> X${ext.hasExtreme ? ` (Экстремальный: ${ext.extremeLevel})` : ""}`),
      buildTargetEffectButtons(props, { hit: true, daemonBypass: true })
    ]
  }, { rolls: [r] });
  return true;
}

async function shadowFear(ds, pr) {
  const t = await pickTarget(ds);
  if (!t || !canWrite(t)) return;
  const { FEAR_TRAIT_PACK_ID } = await import("./final-execution.mjs");
  const src = (await fromUuid(`Compendium.warhammer-dbc.traits.Item.${FEAR_TRAIT_PACK_ID}`).catch(() => null))?.toObject?.();
  if (!src) return ui.notifications.warn("⚠️ Трейт «Страх» не найден в компендиуме.");
  const data = structuredClone(src);
  delete data._id; delete data._key;
  data.name = "Fear / Страх (1) — Внутренняя Тьма";
  data.system = { ...data.system, rating: 1 };
  const combat = combatNow();
  const { SECONDS_PER_ROUND } = await import("../rules/condition-duration.mjs");
  data.flags = { ...data.flags, [NS]: { ...data.flags?.[NS], tempGrant: combat
    ? { unit: "round", combatId: combat.id, expiresAtRound: combat.round + pr, expiresAtTurn: num(combat.turn), label: data.name }
    : { unit: "worldTime", expiresAt: num(game.time?.worldTime) + pr * SECONDS_PER_ROUND, label: data.name } } };
  await t.createEmbeddedDocuments("Item", [data]);
  await postTestCard(t, { title: `Внутренняя Тьма — ${esc(t.name)}`, lines: [line(`Тень распяла жертву: источник Страха (1) для врагов псайкера на ${pr} Раунд(ов).`)] }, { sound: false });
}

async function leechLife(ds, caster) {
  if (!caster || !canWrite(caster)) return false;
  const r = await new Roll(String(ds.heal)).evaluate();
  const { healActor } = await import("./heal-target.mjs");
  const res = await healActor(caster, Math.min(r.total, num(ds.max)), { supernatural: true });
  await postTestCard(caster, { title: `Вытягивание Жизни — ${esc(caster.name)}`, outcome: `<span class="roll-success">Бросок ${r.total}, не больше урона ${num(ds.max)}: вылечено ${res.applied} Ран.</span>` }, { rolls: [r] });
  return true;
}

/** Психический Бич: атакующий выбирает известную ему силу цели. */
async function scourgeLock(ds, pr) {
  const t = await byUuid(ds.targetUuid);
  if (!t || !canWrite(t)) return false;
  const powers = [...t.items].filter(i => i.type === "psychicPower");
  const { askSelect } = await import("./psyker-elite-common.mjs");
  const id = await askSelect("Психический Бич", "Какую силу цели запереть (только известную атакующему)", powers.map(p => ({ value: p.id, label: `${p.name}${p.system?.isSustained ? " — поддерживается" : ""}` })));
  const power = id ? t.items.get(id) : null;
  if (!power) return false;
  const was = !!power.system?.isSustained;
  const { sustainOffPatch } = await import("./psychic-sustain.mjs");
  await power.update({ ...(was ? sustainOffPatch(power) : {}), [`flags.${NS}.${PSY_BLOCK_FLAG}`]: num(game.time?.worldTime) + pr * 60 });
  await postTestCard(t, { title: `Психический Бич → ${esc(t.name)}`, lines: [line(`«${esc(power.name)}» заперта на ${pr} мин${was ? ", поддержание снято" : ""}.`)] }, { sound: false });
  return true;
}

/** Ветер Хаоса: тип урона выбирается один раз при взятии (первой манифестацией). */
export async function windOfChaosType(item) {
  const cur = item.flags?.[NS]?.windOfChaosType;
  if (cur) return cur;
  const { askSelect } = await import("./psyker-elite-common.mjs");
  const pick = await askSelect("Ветер Хаоса", "Тип урона (выбирается один раз)", [["rending", "R — режущий"], ["impact", "I — ударный"], ["energy", "E — энергетический"]].map(([value, label]) => ({ value, label })));
  if (pick) await item.setFlag(NS, "windOfChaosType", pick);
  return pick || "rending";
}

/** Молния на 4+ Успеха: добавить ли Haywire (3) с готовым результатом. */
export async function askLightningHaywire(hw) {
  if (!hw) return null;
  const yes = await foundry.applications.api.DialogV2.confirm({ window: { title: "Молния" },
    content: `<p>Добавить попаданиям Haywire (3)? Результат таблицы — сразу <b>${hw.power}</b>, без броска.</p>`, rejectClose: false }).catch(() => false);
  return yes ? hw : null;
}

// ── Инфернальные Когти ──────────────────────────────────────────────────────

export const LAST_SOUL_BURN_FLAG = "lastSoulBurn";

/** Кнопка на карточке успешного Выжигания Души: W.b душа уничтожена — к урону когтей. */
export function infernalClawsButton(attacker, { destroyed = false, wb = 0 } = {}) {
  const item = [...(attacker?.items ?? [])].find(i => i.type === "psychicPower" && psyTailOf(i) === "infernalClaws");
  return item ? btn("claws", "Инфернальные Когти (свободное действие, W+20)", { "caster-uuid": attacker.uuid, "item-uuid": item.uuid, bonus: destroyed ? num(wb) : 0 }) : "";
}

async function infernalClaws(ds, caster, item) {
  if (!caster || !item || !canWrite(caster)) return false;
  await caster.setFlag(NS, LAST_SOUL_BURN_FLAG, { bonus: num(ds.bonus) });
  const { showManifestDialog } = await import("../sheets/tabs/psychic.mjs");
  await showManifestDialog(caster, item, { freeAction: true });
  return true;
}
