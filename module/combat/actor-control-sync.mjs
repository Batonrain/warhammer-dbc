// module/combat/actor-control-sync.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Под контролем» — последствия флага controlledBy (rules/actor-control.mjs).
//  Всё делает активный ГМ по updateActor: права на лист и токен контролёру,
//  сторона токена, Инициатива, WS/BS, пометка «Контролирует» у контролёра.
//  Что выдано — в флаге controlGrants цели; снят контроль — вернуто как было.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { serialized } from "../helpers/serial-queue.mjs";
import { restoreOwnership } from "../helpers/ownership.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { combatOfCaster } from "../rules/psy-duration.mjs";
import { controlOf, controlLabel, controlledList, controlSpec, skillChanges, releaseControl, establishControl, sourceHolds, sweepExpiredControl,
  CONTROLS_FLAG, CONTROL_GRANTS_FLAG, CONTROL_EFFECT_FLAG, CONTROL_POWERS } from "../rules/actor-control.mjs";
import { psyTailButton, isMainGM, byUuid, tokenDocOf } from "./psy-tails.mjs";

const NS = "warhammer-dbc";
const AVATAR_POINT = "Аватар Металла";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const card = (actor, title, lines, sections = []) => postTestCard(actor, { title: `${esc(title)} — ${esc(actor.name)}`, lines: lines.map(line), sections }, { sound: false });

/** Ключ силы или Техночуда контроля, "" — не оно. */
export function controlPowerOf(item) {
  if (item?.type !== "psychicPower" && item?.type !== "techPower") return "";
  return Object.keys(CONTROL_POWERS).find(k => itemHasName(item, CONTROL_POWERS[k].name)) ?? "";
}
const allActors = async () => (await import("../migrations/unlinked-tokens.mjs")).worldAndTokenActors();
const combatantOf = (combat, actor) => [...(combat?.combatants ?? [])].find(c => c.actor?.uuid === actor?.uuid) ?? null;
const STEP = 0.01;

/** Порядок в бою: Восставшая машина бросает свою Инициативу, марионетка ходит сразу за контролёром. */
async function enterCombat(target, control, controller, grants) {
  const combat = combatOfCaster(controller ?? target);
  if (!combat) return;
  const mine = combatantOf(combat, target);
  if (control.kind === "uprising") {
    const t = tokenDocOf(target);
    const id = mine?.id ?? (t ? (await combat.createEmbeddedDocuments("Combatant", [{ tokenId: t.id, sceneId: t.parent?.id, actorId: t.actorId ?? target.id }]))?.[0]?.id : null);
    if (id) await combat.rollInitiative([id]);
    return;
  }
  const his = controller ? combatantOf(combat, controller) : null;
  if (!controlSpec(control.kind).initiative || !mine || his?.initiative == null) return;
  grants.init = { combatId: combat.id, id: mine.id, value: mine.initiative };
  await mine.update({ initiative: his.initiative - STEP });
}

/** Инициатива брошена или участник добавлен: марионетка снова встаёт за контролёром. Только активный ГМ. */
export const controlInitiative = serialized(async combatant => {
  if (!isMainGM() || !combatant?.actor) return;
  const combat = combatant.parent ?? combatant.combat, actor = combatant.actor;
  const puppets = controlOf(actor) ? [actor] : [];
  for (const { uuid } of controlledList(actor)) puppets.push(await byUuid(uuid));
  for (const p of puppets) {
    const control = controlOf(p), grants = p?.getFlag?.(NS, CONTROL_GRANTS_FLAG);
    if (!grants || !controlSpec(control?.kind).initiative || grants.controllerUuid !== control.controllerUuid) continue;
    const mine = combatantOf(combat, p), his = combatantOf(combat, await byUuid(control.controllerUuid));
    if (!mine || his?.initiative == null || mine.initiative === his.initiative - STEP) continue;
    // Своё значение марионетки: первое в этом бою или переброшенное ею самой.
    if (grants.init?.id !== mine.id || p === actor) await p.setFlag(NS, CONTROL_GRANTS_FLAG, { ...grants, init: { combatId: combat.id, id: mine.id, value: mine.initiative } });
    await mine.update({ initiative: his.initiative - STEP });
  }
});

/** Источник без единой марионетки больше не поддерживается. */
async function dropSource(kind, uuid, exceptUuid) {
  const hold = CONTROL_POWERS[kind]?.hold;
  if (!uuid || (hold !== "sustain" && hold !== "process")) return;
  for (const a of await allActors()) if (a.uuid !== exceptUuid && controlOf(a)?.sourceItemUuid === uuid) return;
  const item = await fromUuid(uuid).catch(() => null);
  if (!item || !sourceHolds(kind, item)) return;
  if (hold === "sustain") await item.update((await import("./psychic-sustain.mjs")).sustainOffPatch(item));
  else if (item.actor) await (await import("../sheets/tabs/tech.mjs")).disableTechProcess(item.actor, item.id);
}

// ── Выдать и вернуть ────────────────────────────────────────────────────────

/** Привести выданное контролёру в соответствие с флагом. Зовётся по updateActor (hooks.mjs). */
export const syncControl = serialized(async actor => {
  if (!isMainGM() || !actor?.getFlag) return;
  const control = controlOf(actor), grants = actor.getFlag(NS, CONTROL_GRANTS_FLAG);
  const same = !!control && !!grants && grants.controllerUuid === control.controllerUuid && grants.kind === (control.kind ?? "") && grants.sourceItemUuid === control.sourceItemUuid;
  if (same) return;
  if (grants) await undoControl(actor, grants);
  if (control) await applyControl(actor, control);
});

/** Обычный щелчок по чужому флагу не считает: есть что приводить. */
export const controlDirty = (actor, changes) => !!changes?.flags?.[NS] && !!(controlOf(actor) || actor?.getFlag?.(NS, CONTROL_GRANTS_FLAG));

async function applyControl(target, control) {
  const spec = controlSpec(control.kind);
  const controller = await byUuid(control.controllerUuid);
  const grants = { controllerUuid: control.controllerUuid, kind: control.kind ?? "", sourceItemUuid: control.sourceItemUuid, users: [], tokens: [], init: null, noosphere: null };
  const upd = {};
  if (spec.share && controller) {
    for (const u of game.users ?? []) {
      if (u.isGM || !controller.testUserPermission(u, "OWNER") || target.testUserPermission(u, "OWNER")) continue;
      grants.users.push({ id: u.id, level: target.ownership?.[u.id] ?? null });
      upd[`ownership.${u.id}`] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    }
  }
  if (spec.cutNoosphere && target.system?.noosphereConnected) { grants.noosphere = true; upd["system.noosphereConnected"] = false; }
  if (spec.lash && num(target.system?.reactions?.value)) upd["system.reactions.value"] = 0;
  const tok = tokenDocOf(target);
  const side = spec.side === "hostile" ? CONST.TOKEN_DISPOSITIONS.HOSTILE
    : spec.side === "caster" && controller ? tokenDocOf(controller)?.disposition ?? controller.prototypeToken?.disposition : null;
  if (tok && side != null && tok.disposition !== side) {
    grants.tokens.push({ uuid: tok.uuid, disposition: tok.disposition });
    await tok.update({ disposition: side });
  }
  await enterCombat(target, control, controller, grants);
  if (spec.skills && controller) {
    const changes = skillChanges(target, controller);
    if (changes.length) await target.createEmbeddedDocuments("ActiveEffect", [{ name: `Под контролем: WS/BS ${controller.name}`, img: "icons/svg/aura.svg",
      system: { changes }, flags: { [NS]: { [CONTROL_EFFECT_FLAG]: true } } }]);
  }
  if (control.kind === "avatar" && controller) await avatarEffect(target, controller);
  await target.update({ ...upd, [`flags.${NS}.${CONTROL_GRANTS_FLAG}`]: grants });
  if (controller) {
    const list = controlledList(controller).filter(x => x.uuid !== target.uuid);
    await controller.setFlag(NS, CONTROLS_FLAG, [...list, { uuid: target.uuid, name: target.name, kind: control.kind ?? "" }]);
  }
  // Порабощение поддерживается с победы: дальность и развеивание считаются по цели.
  const item = control.sourceItemUuid ? await fromUuid(control.sourceItemUuid).catch(() => null) : null;
  const on = control.kind === "harbinger" ? "" : target.uuid;
  if (item && CONTROL_POWERS[control.kind]?.sustain && (!item.system?.isSustained || (item.system.sustainedTargetUuid ?? "") !== on)) {
    await item.update({ "system.isSustained": true, "system.sustainedTargetUuid": on });
  }
}

async function undoControl(target, grants) {
  const upd = { [`flags.${NS}.-=${CONTROL_GRANTS_FLAG}`]: null };
  if (!await restoreOwnership(target, grants.users)) throw new Error(`права на «${target.name}» не вернулись`);
  if (grants.noosphere) upd["system.noosphereConnected"] = true;
  for (const t of grants.tokens ?? []) await (await fromUuid(t.uuid).catch(() => null))?.update({ disposition: t.disposition });
  const combat = grants.init ? game.combats?.get(grants.init.combatId) : null;
  if (combat?.combatants?.get(grants.init.id)) await combat.combatants.get(grants.init.id).update({ initiative: grants.init.value });
  const { AVATAR_EFFECT_FLAG } = await import("./archmagos.mjs");
  const fx = [...(target.effects ?? [])].filter(e => e.flags?.[NS]?.[CONTROL_EFFECT_FLAG] || (grants.kind === "avatar" && e.flags?.[NS]?.[AVATAR_EFFECT_FLAG])).map(e => e.id);
  if (fx.length) await target.deleteEmbeddedDocuments("ActiveEffect", fx);
  await target.update(upd);
  const controller = await byUuid(grants.controllerUuid);
  if (controller) {
    const left = controlledList(controller).filter(x => x.uuid !== target.uuid);
    if (left.length) await controller.setFlag(NS, CONTROLS_FLAG, left);
    else await controller.unsetFlag(NS, CONTROLS_FLAG);
  }
  const lines = [`Контроль снят: ${esc(controlLabel({ kind: grants.kind, controllerUuid: grants.controllerUuid }, controller?.name))}.`];
  if (grants.kind === "harbinger") {
    const r = await new Roll("1d5").evaluate();
    await (await import("../sheets/tabs/conditions.mjs")).addFatigue(target, r.total);
    lines.push(`Предвестник закончился: +${r.total} Усталости.`);
  }
  await dropSource(grants.kind, grants.sourceItemUuid, null);
  if (grants.kind === "avatar") {
    const { AVATAR_FLAG } = await import("../rules/archmagos-talents.mjs");
    if (controller?.getFlag?.(NS, AVATAR_FLAG)?.uuid === target.uuid) await controller.unsetFlag(NS, AVATAR_FLAG);
    const { tempInfamyInfo, clearTempInfamy } = await import("../rules/temp-infamy.mjs");
    if (tempInfamyInfo(target)?.source === AVATAR_POINT) await clearTempInfamy(target);
  }
  await card(target, "Под контролем", lines);
}

/** Аватар Металла на чужом слуге: WS и BS = I Архимагоса пишет ГМ. */
async function avatarEffect(servant, arch) {
  const { AVATAR_EFFECT_FLAG, avatarChanges } = await import("./archmagos.mjs");
  if ([...(servant.effects ?? [])].some(e => e.flags?.[NS]?.[AVATAR_EFFECT_FLAG])) return;
  await servant.createEmbeddedDocuments("ActiveEffect", [{ name: `Аватар Металла: I ${arch.name} вместо WS/BS`, img: "icons/svg/aura.svg",
    system: { changes: avatarChanges(servant, num(arch.system?.characteristics?.int?.total)) }, flags: { [NS]: { [AVATAR_EFFECT_FLAG]: arch.uuid } } }]);
}

// ── Что снимает контроль ────────────────────────────────────────────────────

/** Правка предмета — именно снятие силы, а не любая запись до того, как ГМ поставил поддержание. */
const sourceDropped = (kind, changes, item) => ({
  timed: !!changes.flags?.[NS] && !sourceHolds(kind, item),
  sustain: changes.system?.isSustained === false,
  process: changes.system?.sustained === false
})[CONTROL_POWERS[kind].hold] ?? false;

/** Сила или Техночудо больше не держится (или удалена: changes = null) — её марионетки свободны. Только активный ГМ. */
export async function controlSourceChanged(item, changes = null) {
  if (!isMainGM() || !item?.uuid || !["psychicPower", "techPower"].includes(item.type)) return;
  const kind = controlPowerOf(item);
  if (!kind || (changes && !sourceDropped(kind, changes, item))) return;
  for (const a of await allActors()) if (controlOf(a)?.sourceItemUuid === item.uuid && CONTROL_POWERS[controlOf(a).kind]?.hold) await releaseControl(a);
}

/** Контролёр погиб: Плеть, Порабощение, Нумерика и Аватар отпускают. */
export async function controllerDied(actor, changes) {
  if (!isMainGM() || changes?.flags?.[NS]?.deceased !== true || !controlledList(actor).length) return;
  for (const { uuid } of controlledList(actor)) {
    const t = await byUuid(uuid);
    if (t && controlOf(t)?.controllerUuid === actor.uuid && controlSpec(controlOf(t).kind).dies) await releaseControl(t);
  }
}

/** Срок контроля в Раундах этого боя — у всех, кто под ним, в трекере они или нет. Только активный ГМ. */
export async function sweepCombatControl(combat) {
  if (!isMainGM()) return;
  for (const a of await allActors()) if (controlOf(a)?.combatId === combat?.id) await sweepExpiredControl(a, { worldTime: game.time?.worldTime, combat });
}

/** Актор удалён (или несвязанный токен с ним): его марионетки свободны, контролёры о нём забывают. */
export async function controlActorGone(uuid) {
  if (!isMainGM() || !uuid) return;
  const { AVATAR_FLAG } = await import("../rules/archmagos-talents.mjs");
  for (const a of await allActors()) {
    if (a.uuid === uuid) continue;
    if (controlOf(a)?.controllerUuid === uuid) await releaseControl(a);
    const gone = controlledList(a).filter(x => x.uuid === uuid);
    if (!gone.length) continue;
    const left = controlledList(a).filter(x => x.uuid !== uuid);
    if (left.length) await a.setFlag(NS, CONTROLS_FLAG, left);
    else await a.unsetFlag(NS, CONTROLS_FLAG);
    if (a.getFlag?.(NS, AVATAR_FLAG)?.uuid === uuid) await a.unsetFlag(NS, AVATAR_FLAG);
    for (const i of [...(a.items ?? [])]) if (gone.some(x => controlPowerOf(i) === x.kind)) await dropSource(controlPowerOf(i), i.uuid, uuid);
  }
}

/** Мир открыт: снять контроль, чей источник, контролёр или срок пропали без ГМа, и привести выданное. */
export async function controlReady() {
  if (!isMainGM()) return;
  for (const a of await allActors()) {
    const control = controlOf(a);
    if (control) {
      const hold = CONTROL_POWERS[control.kind]?.hold;
      const item = hold && control.sourceItemUuid ? await fromUuid(control.sourceItemUuid).catch(() => null) : null;
      if ((control.controllerUuid && !await byUuid(control.controllerUuid)) || (hold && control.sourceItemUuid && !(item && sourceHolds(control.kind, item)))) await releaseControl(a);
      else await sweepExpiredControl(a, { worldTime: game.time?.worldTime, combat: game.combat });
    }
    if (controlOf(a) || a.getFlag?.(NS, CONTROL_GRANTS_FLAG)) await syncControl(a);
    const list = controlledList(a), left = [];
    for (const x of list) if (controlOf(await byUuid(x.uuid))?.controllerUuid === a.uuid) left.push(x);
    if (left.length === list.length) continue;
    if (left.length) await a.setFlag(NS, CONTROLS_FLAG, left);
    else await a.unsetFlag(NS, CONTROLS_FLAG);
  }
}

/** Метка Аватара Металла на Архимагосе поставлена или снята — контроль слуги следом. */
export const syncAvatarControl = serialized(async arch => {
  if (!isMainGM()) return;
  const { AVATAR_FLAG } = await import("../rules/archmagos-talents.mjs");
  const uuid = arch.getFlag?.(NS, AVATAR_FLAG)?.uuid ?? "";
  for (const x of controlledList(arch).filter(c => c.kind === "avatar" && c.uuid !== uuid)) {
    const old = await byUuid(x.uuid);
    if (old && controlOf(old)?.kind === "avatar") await releaseControl(old);
  }
  const servant = uuid ? await byUuid(uuid) : null;
  if (servant && controlOf(servant)?.controllerUuid !== arch.uuid) await establishControl(servant, arch.uuid, { permanent: true, extra: { kind: "avatar" } });
});

// ── Демонические Латы ───────────────────────────────────────────────────────

const DAY = 86400;
const PLATE_NEXT = "daemonPlateNext";
const plateOf = item => (item?.type === "armor" ? item.flags?.[NS]?.daemonPlate : null);

async function platePrompt(actor, armour) {
  const { hasItemNamed } = await import("../rules/req-atom.mjs");
  if (hasItemNamed(actor, "Daemon Plate", ["talent"])) return;
  await armour.setFlag(NS, PLATE_NEXT, num(game.time?.worldTime) + DAY);
  await card(actor, "Демонические Латы", [`Доспех «${esc(armour.name)}»: Владычество W+0 против демона (+40). Провал — под контролем демона на сутки или пока доспех не снимут.`],
    [psyTailButton("ctrlPlate", "Тест Демонического Владычества", { "actor-uuid": actor.uuid, "item-uuid": armour.uuid })]);
}

/** Доспех с демоном надет — тест; снят — контроль снят. */
export async function plateChanged(item, changes) {
  if (!isMainGM() || !plateOf(item) || !item.actor || changes?.system?.equipped === undefined) return;
  if (changes.system.equipped) return platePrompt(item.actor, item);
  if (controlOf(item.actor)?.sourceItemUuid === item.uuid) await releaseControl(item.actor);
}

/** Сутки ношения прошли — снова тест. */
export async function plateClock(actor, worldTime) {
  for (const a of [...(actor?.items ?? [])]) {
    if (plateOf(a) && a.system?.equipped && num(a.flags[NS][PLATE_NEXT]) && worldTime >= num(a.flags[NS][PLATE_NEXT])) await platePrompt(actor, a);
  }
}

// ── Такты Хода ──────────────────────────────────────────────────────────────

/** Начало Хода: Порабощённому — вырваться за Очко; Аватару — Очко Бесчестия. Только активный ГМ. */
export async function controlTurnStart(actor) {
  const control = controlOf(actor);
  if (!control || !isMainGM()) return;
  if (control.kind === "avatar") {
    const { tempInfamyInfo, grantTempInfamy } = await import("../rules/temp-infamy.mjs");
    if (!tempInfamyInfo(actor)) await grantTempInfamy(actor, 1, { source: AVATAR_POINT, restriction: "Восстанавливается в начале каждого Хода" });
    return;
  }
  if (control.kind !== "enthrall") return;
  const a = { "target-uuid": actor.uuid }, points = num(actor.system?.fate?.value);
  await card(actor, "Порабощение", ["Приказ — явное самоубийство: W+0, Успех вырывает из-под контроля."],
    [psyTailButton("ctrlSuicide", "Самоубийственный приказ: W+0", a),
      points ? psyTailButton("ctrlFate", "Очко Судьбы/Бесчестия: повторить встречный W+0", a) : "",
      points && !(await import("../rules/daemon-bane-mods.mjs")).isChaosAligned(actor) ? psyTailButton("ctrlBurn", "Немыслимый приказ: сжечь Очки Судьбы (+30 за каждое)", a) : ""].filter(Boolean));
}

/** Конец Хода: Принуждение кончилось; жертва Нумерики и Фантазма повторяет встречный. */
export async function controlTurnEnd(actor) {
  const control = controlOf(actor);
  if (!control || !isMainGM()) return;
  if (control.kind === "compel") return releaseControl(actor);
  if (!["numerica", "phantasm"].includes(control.kind)) return;
  await techContestCard(actor, { casterUuid: control.controllerUuid, itemUuid: control.sourceItemUuid, kind: control.kind, deg: control.deg, threshold: control.threshold, again: true });
}

/** Карточка встречного Tech-Use цели против Успехов техножреца. */
export async function techContestCard(target, { casterUuid, itemUuid, kind, deg, threshold, again = false }) {
  const title = CONTROL_POWERS[kind]?.title ?? "Встречный тест";
  await card(target, title, [again ? (kind === "phantasm" ? "Заподозрил обман — повторяет встречный тест в конце своего Хода." : "Свободное действие в конце своего Хода: повторить встречный тест.")
    : `Встречный тест против ${num(deg)} Успехов техножреца.`],
  [psyTailButton("ctrlResist", CONTROL_POWERS[kind]?.infoguard ? "Инфограждение или Tech-Use(I)+0" : "Tech-Use(I)+0",
    { "target-uuid": target.uuid, "caster-uuid": casterUuid, "item-uuid": itemUuid, control: kind, deg, threshold, again: again ? 1 : "" })]);
}
