// module/combat/psy-fields.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ауры и стоящие зоны психосил — Foundry-обвязка над rules/psy-fields.mjs: карточка
//  манифестации, выдача аурами (regions/auras.mjs зовёт psyFieldDescriptors), постановка
//  и сдвиг зон (Region ставит активный ГМ, игрок просит сокетом «psyZone»), такты Хода.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { isItemActive } from "../apps/effects.mjs";
import { mechItemRollData } from "../rules/mech-formula.mjs";
import { tokenDocEdgeDistance } from "../rules/token-distance.mjs";
import { conditionApplyFields, conditionRemoveFields } from "../sheets/tabs/conditions.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { runCardOnce } from "./card-once.mjs";
import { commandNodesFor, squadGiver } from "./command-state.mjs";
import { applyPsyHit, psyHitButton, psyTailButton, pickTarget, canWrite, tokenDocOf, combatNow, isMainGM, byUuid } from "./psy-tails.mjs";
import {
  psyFieldOf, PSY_AURAS, PSY_ZONES, psyAuraAccepts, psyZoneAccepts, psyFieldGrants, zoneRounds, GRAVITY_GRIP_FLAG,
  breathProtected, clampMove, segmentDistance, pullTo, inPsyField
} from "../rules/psy-fields.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const fieldOf = r => r?.flags?.[NS]?.psyField ?? null;
const scenePpm = scene => (num(scene?.grid?.size) || 100) / (num(scene?.grid?.distance) || 1);
const centerOf = (doc, scene = doc.parent) => { const s = num(scene?.grid?.size) || 100; return { x: num(doc.x) + num(doc.width || 1) * s / 2, y: num(doc.y) + num(doc.height || 1) * s / 2 }; };
const shapeOf = region => region?.toObject?.().shapes?.[0] ?? region?.shapes?.[0] ?? {};

// ── Выдача аурами и зонами ──────────────────────────────────────────────────

/** Под Командным Присутствием именно этого псайкера: сам раздаёт или командует Отрядом. */
function underPresence(target, caster) {
  return commandNodesFor(target).some(node => {
    if (!node.presence?.active) return false;
    if (node.sourceUuid === caster?.uuid) return true;
    const squad = (game.actors ?? []).find?.(a => a.uuid === node.sourceUuid && a.type === "squad");
    return !!squad && squadGiver(squad).active?.uuid === caster?.uuid;
  });
}

/** Дескрипторы аур психосил актора — в том же виде, что auraDescriptorsOf. */
export function psyAuraDescriptors(actor) {
  const out = [];
  for (const item of actor?.items ?? []) {
    const key = psyFieldOf(item), spec = PSY_AURAS[key], aura = item.flags?.[NS]?.psyAura;
    if (!spec || !aura?.field || !isItemActive(item)) continue;
    const pr = num(aura.pr), ctx = { caster: actor, now: num(globalThis.game?.time?.worldTime), exclude: aura.exclude ?? [], underPresence };
    // psychic/casterUuid/label — для щитов против психоаур (Корона, regions/aura-ward.mjs).
    out.push({ sourceItemUuid: item.uuid, radius: spec.radius(pr), affects: "all", includesSelf: true, grant: [], immuneTraitNames: [], quality: `pr${pr}`,
      psychic: true, casterUuid: actor.uuid, label: item.name,
      accepts: target => psyAuraAccepts(key, target, ctx), grantData: () => psyFieldGrants(key, { pr }) });
  }
  return out;
}

/** Зоны психосил сцены: [{ descriptor, tokens }]. */
export async function psyZoneDescriptors(scene) {
  const { tokenDocsInRegion } = await import("./templates.mjs");
  const out = [];
  for (const region of scene?.regions ?? []) {
    const f = fieldOf(region);
    if (!f || !PSY_ZONES[f.key]) continue;
    const caster = await byUuid(f.casterUuid);
    const wb = num(caster?.system?.characteristics?.wp?.bonus);
    out.push({
      tokens: tokenDocsInRegion(region).filter(t => psyZoneAccepts(f.key, t.actor, { casterUuid: f.casterUuid, regionUuid: region.uuid })),
      descriptor: { sourceItemUuid: region.uuid, quality: `pr${num(f.pr)}`, grant: [],
        psychic: true, casterUuid: f.casterUuid ?? "", label: region.name,
        grantData: target => psyFieldGrants(f.key, { pr: num(f.pr), wb, self: target?.uuid === f.casterUuid }) }
    });
  }
  return out;
}

// ── Карточка манифестации ───────────────────────────────────────────────────

/** Кнопки карточки успешной манифестации. */
export function psyFieldCardHtml(key, { actor, item, pr, deg }) {
  const base = { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr, deg };
  const b = [];
  if (PSY_ZONES[key]) b.push(psyTailButton("zonePlace", `Поставить: ${esc(item.name)} (${PSY_ZONES[key].radius(pr)} м)`, base));
  if (key === "vigilance") b.push(psyTailButton("vigilance", "Предупредить союзника (T) — Реакция", base));
  if (key === "howl") b.push(psyTailButton("howl", `Вопль: заглушить всех в ${5 * pr} м`, base, "До начала следующего Хода псайкера слышны лишь взрывы и выстрелы."));
  if (key === "gravityField") b.push(psyTailButton("gravityGrip", "Ухватиться за опору (Реакция, A+10)", base, "Выберите токен."));
  return b.length ? `<div class="roll-wprop-effects"><div class="roll-section-head">Особый эффект силы</div>${b.join("")}</div>` : "";
}

/** После успеха: метка ауры. Строки карточки. */
export async function psyFieldOnSuccess(key, { actor, item, pr }) {
  const spec = PSY_AURAS[key];
  const exclude = spec?.exclude || key === "darkness" ? [...(game.user?.targets ?? [])].map(t => t.actor?.uuid).filter(Boolean).slice(0, pr) : [];
  if (spec || PSY_ZONES[key]) await item.update({ [`flags.${NS}.psyAura`]: { field: true, pr, exclude } });
  if (!spec) return key === "darkness" && pr >= 3 ? [line(`Тьма: видят сквозь неё псайкер${exclude.length ? ` и выделенные (T): ${exclude.length}` : " (до PR выделенных целями (T) при манифестации)"}.`)] : [];
  const note = spec.exclude ? ` Исключены: ${exclude.length ? `выделенные (T) — ${exclude.length}` : "никто (до PR выделенных целями (T) при манифестации)"}.` : "";
  return [line(`Аура ${spec.radius(pr)} м действует, пока сила поддерживается.${note}`)];
}

// ── Зоны ────────────────────────────────────────────────────────────────────

/** Операция с зоной: сам, если активный ГМ, иначе — просьба ему. */
async function zoneOp(data) {
  if (game.user?.isGM) return applyPsyZone(data, game.user);
  if (!game.users?.activeGM) { ui.notifications?.warn("Зону ставит МИ — его нет в игре."); return null; }
  sendToGM("psyZone", data);
  return "relayed";
}

async function askPoint(name, radius) {
  const { blastCircleShape, pxPerMeter } = await import("./templates.mjs");
  const region = await canvas.regions.placeRegion({ name, shapes: [blastCircleShape(radius, pxPerMeter())], color: game.user.color.toString(),
    highlightMode: "coverage", displayMeasurements: true }, { create: false });
  return region ? shapeOf(region) : null;
}

async function placeZone(ds, caster, item, pr) {
  if (!caster || !item || !canWrite(caster)) return false;
  const key = psyFieldOf(item), spec = PSY_ZONES[key];
  if (!spec || !canvas?.ready) return false;
  const s = await askPoint(item.name, spec.radius(pr));
  if (!s) return false;
  if (spec.sustained && !item.system?.isSustained) await item.update({ "system.isSustained": true });
  return !!await zoneOp({ op: "place", sceneId: canvas.scene.id, itemUuid: item.uuid, pr, x: num(s.x), y: num(s.y) });
}

async function moveZone(ds, caster, item, pr) {
  if (!caster || !item || !canWrite(caster)) return false;
  const key = psyFieldOf(item), spec = PSY_ZONES[key];
  const region = [...(canvas?.scene?.regions ?? [])].find(r => r.flags?.[NS]?.psyZone === item.uuid);
  if (!spec?.move || !region) { ui.notifications.warn("⚠️ Зоны этой силы на сцене нет."); return false; }
  const s = await askPoint(`${item.name}: сдвинуть до ${spec.move(pr, caster)} м`, spec.radius(pr));
  if (!s) return false;
  await zoneOp({ op: "move", sceneId: canvas.scene.id, itemUuid: item.uuid, x: num(s.x), y: num(s.y) });
  return true;
}

/** Сторона ГМа: поставить или сдвинуть. Радиус, предел сдвига и PR сверяются здесь. */
export async function applyPsyZone({ op, sceneId, itemUuid, x, y, pr }, requester) {
  if (!game.user?.isGM) return null;
  const scene = game.scenes?.get(sceneId);
  const item = await fromUuid(itemUuid).catch(() => null);
  const key = psyFieldOf(item), spec = PSY_ZONES[key], caster = item?.actor;
  if (!scene || !spec || !caster) return null;
  const owner = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (requester && !requester.isGM && !caster.testUserPermission?.(requester, owner)) return null;
  const ppm = scenePpm(scene), mine = [...(scene.regions ?? [])].filter(r => r.flags?.[NS]?.psyZone === itemUuid);
  if (op === "move") {
    const region = mine[0];
    if (!region || !spec.move) return null;
    const f = fieldOf(region), from = shapeOf(region);
    const to = clampMove(from, { x: num(x), y: num(y) }, spec.move(num(f.pr), caster) * ppm);
    await region.update({ shapes: [{ ...from, x: to.x, y: to.y }] });
    if (key === "dancingSun") { await sunPath(region, caster, item, from, to); await sunHeat(region, caster, item); }
    return region;
  }
  const limit = Math.max(1, num(item.flags?.[NS]?.psyAura?.pr));
  const safePr = Math.max(1, Math.min(num(pr) || limit, limit));
  if (mine.length) await scene.deleteEmbeddedDocuments("Region", mine.map(r => r.id));
  const radius = spec.radius(safePr), rounds = zoneRounds(key, safePr);
  const { SECONDS_PER_ROUND } = await import("../rules/condition-duration.mjs");
  const [region] = await scene.createEmbeddedDocuments("Region", [{
    name: item.name, color: spec.color, shapes: [{ type: "circle", x: num(x), y: num(y), radius: radius * ppm }],
    highlightMode: "coverage", displayMeasurements: true, visibility: CONST.REGION_VISIBILITY.ALWAYS,
    flags: { [NS]: { psyZone: itemUuid, psyField: { key, pr: safePr, casterUuid: caster.uuid, sight: item.flags?.[NS]?.psyAura?.exclude ?? [],
      ...(spec.rounds ? { left: rounds } : {}), ...(spec.shrink ? { radius } : {}),
      ...(rounds ? { until: num(game.time?.worldTime) + rounds * SECONDS_PER_ROUND } : {}) } } }
  }]) ?? [];
  if (!region) return null;
  if (key === "warpVortex") await vortexPull(region, caster, item);
  if (key === "stasis") await stasisSync(region, caster, item);
  if (key === "dancingSun") await sunHeat(region, caster, item);
  if (key === "chronosphere") await chronoCard(region, caster, item, safePr);
  return region;
}

/** Зона исчезла (удалена, развеяна): отпустить удержанных ею. */
export async function psyZoneGone(region) {
  if (!isMainGM()) return;
  if (fieldOf(region)?.key === "darkness") for (const t of region.parent?.tokens ?? []) if (t.actor?.flags?.[NS]?.[SMOTHER_FLAG]) await smotherTick(t.actor, region.parent);
  if (fieldOf(region)?.key !== "stasis") return;
  for (const t of region.parent?.tokens ?? []) if (t.actor?.flags?.[NS]?.psyStasis === region.uuid) await freeStasis(t.actor);
}

/** Бой псайкера кончился или вышло время мира: зоны с собственным сроком исчезают. Поддерживаемая держится. Активный ГМ. */
export async function endTimedZones({ combat = null, worldTime = null } = {}) {
  if (!isMainGM()) return;
  const fighters = combat ? new Set([...(combat.combatants ?? [])].map(c => c.actor?.uuid)) : null;
  for (const scene of game.scenes ?? []) {
    const ids = [];
    for (const region of scene.regions ?? []) {
      const f = fieldOf(region);
      if (!f || !zoneRounds(f.key, num(f.pr))) continue;
      if (!(fighters ? fighters.has(f.casterUuid) : f.until != null && worldTime >= num(f.until))) continue;
      const item = await fromUuid(region.flags[NS].psyZone).catch(() => null);
      if (f.left == null || !item?.system?.isSustained) ids.push(region.id);
    }
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
}

const freeStasis = actor => actor.update({ ...conditionRemoveFields("stasis"), [`flags.${NS}.-=psyStasis`]: null });

/** Стазис: накрытые — заключены, вышедшие из усохшего шаблона — свободны. */
async function stasisSync(region, caster, item) {
  const { tokenDocsInRegion } = await import("./templates.mjs");
  const inside = new Set(tokenDocsInRegion(region).map(t => t.actor?.uuid));
  const bound = [], freed = [];
  for (const t of region.parent.tokens) {
    const a = t.actor;
    if (!a) continue;
    const held = a.flags?.[NS]?.psyStasis === region.uuid;
    if (held && !inside.has(a.uuid)) { await freeStasis(a); freed.push(a.name); }
    else if (!held && inside.has(a.uuid) && !a.system?.conditions?.stasis) {
      await a.update({ ...conditionApplyFields("stasis", 99, a), [`flags.${NS}.psyStasis`]: region.uuid });
      bound.push(a.name);
    }
  }
  if (bound.length || freed.length) await postTestCard(caster, { title: `${esc(item.name)} — ${esc(caster.name)}`,
    lines: [bound.length ? line(`В Стазисе: ${bound.map(esc).join(", ")}.`) : "", freed.length ? line(`Время вернулось: ${freed.map(esc).join(", ")}.`) : ""].filter(Boolean) }, { sound: false });
}

async function chronoCard(region, caster, item, pr) {
  const { tokenDocsInRegion } = await import("./templates.mjs");
  const names = tokenDocsInRegion(region).map(t => t.name);
  await postTestCard(caster, { title: `${esc(item.name)} — ${esc(caster.name)}`, lines: [
    line(`Заперты: ${names.length ? names.map(esc).join(", ") : "никто"}. Снаружи — 1 Раунд, внутри — <b>${1 + pr}</b>: доп. Раунды отыграйте перед развеиванием, по обычной Инициативе.`)] }, { sound: false });
}

/** Вихрь: T+0 или сбит с ног и затянут на 2 м; в центре — 2d10 I. */
async function vortexPull(region, caster, item) {
  const { tokenDocsInRegion } = await import("./templates.mjs");
  const scene = region.parent, ppm = scenePpm(scene), c = shapeOf(region), size = num(scene.grid?.size) || 100;
  const lines = [], rolls = [];
  for (const doc of tokenDocsInRegion(region)) {
    const a = doc.actor;
    const t = await rollConditionCharTest(a, "t", 0);
    rolls.push(t.roll);
    if (t.success) { lines.push(line(`${esc(doc.name)}: T+0 — ${t.rv} против ${t.eff}, устоял.`)); continue; }
    const at = centerOf(doc, scene), p = pullTo(at, c, 2 * ppm, num(doc.width || 1) * size / 2);
    const fields = conditionApplyFields("prone", null, a);
    if (Object.keys(fields).length) await a.update(fields);
    await doc.update({ x: Math.round(num(doc.x) + p.x - at.x), y: Math.round(num(doc.y) + p.y - at.y) });
    let dmg = "";
    if (p.inside) {
      const r = await applyPsyHit(a, { formula: "2d10", penetration: 0, damageType: "impact", damageSubtype: "", hitLocation: "Торс", weaponName: item.name,
        attackerName: caster.name, attackerUuid: caster.uuid, psychicPowerType: item.system?.powerType || "" });
      dmg = ` Затянут в центр: <b>${r.total}</b> I.`;
    }
    lines.push(line(`${esc(doc.name)}: T+0 — ${t.rv} против ${t.eff}, <b>сбит с ног и затянут на 2 м</b>.${dmg}`));
  }
  if (lines.length) await postTestCard(caster, { title: `${esc(item.name)} — ${esc(caster.name)}`, lines }, { rolls });
}

// ── Танцующее Солнце ────────────────────────────────────────────────────────

/** Кто уже обожжён с начала Хода псайкера: regionId → Set(tokenId). Только у ГМа. */
const heated = new Map();

const sunHit = (item, caster, pr, extra) => ({ hitLocation: "Торс", weaponName: item.name, attackerName: caster.name, attackerUuid: caster.uuid,
  psychicPowerType: item.system?.powerType || "", psyPr: pr, psyItemUuid: item.uuid, ...extra });

async function sunCard(title, hit, formula, docs, caster, note, props) {
  const lines = [line(note)], rolls = [];
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  for (const d of docs) {
    const r = await new Roll(formula).evaluate();
    rolls.push(r);
    lines.push(`<div class="roll-damage-hit">${psyHitButton(hit, r.total, d.actor, `${esc(d.name)}: урон <b>${r.total}</b>`)}${props ? buildTargetEffectButtons(resolveWeaponPropsList(props), { hit: true, forceActor: d.actor, daemonBypass: true }) : ""}</div>`);
  }
  await postTestCard(caster, { title, lines }, { rolls });
}

async function sunPath(region, caster, item, from, to) {
  const scene = region.parent, ppm = scenePpm(scene), size = num(scene.grid?.size) || 100, pr = num(fieldOf(region).pr);
  const docs = [...scene.tokens].filter(d => d.actor && d.actor.uuid !== caster.uuid
    && segmentDistance(centerOf(d, scene), from, to) <= ppm + Math.min(num(d.width || 1), num(d.height || 1)) * size / 2);
  if (!docs.length) return;
  await sunCard(`${esc(item.name)}: на пути — ${esc(caster.name)}`, sunHit(item, caster, pr, { penetration: 3 * pr, damageType: "energy", damageSubtype: "" }),
    `3d10+${3 * pr}`, docs, caster, `Стрелковое попадание, Избегание <b>+20</b>. Pen ${3 * pr}, Deflagrate (${pr}).`, [{ key: "deflagrate", rating: pr }]);
}

async function sunHeat(region, caster, item, only = null) {
  const scene = region.parent, ppm = scenePpm(scene), size = num(scene.grid?.size) || 100, pr = num(fieldOf(region).pr), c = shapeOf(region);
  const log = heated.get(region.id) ?? new Set();
  heated.set(region.id, log);
  const docs = [...(only ? [only] : scene.tokens)].filter(d => d.actor && d.actor.uuid !== caster.uuid && !log.has(d.id)
    && Math.hypot(centerOf(d, scene).x - c.x, centerOf(d, scene).y - c.y) <= pr * ppm + Math.min(num(d.width || 1), num(d.height || 1)) * size / 2);
  if (!docs.length) return;
  docs.forEach(d => log.add(d.id));
  await sunCard(`${esc(item.name)}: жар — ${esc(caster.name)}`, sunHit(item, caster, pr, { penetration: 0, damageType: "energy", damageSubtype: "flame" }),
    `1d10+${2 * pr}`, docs, caster, "Стрелковое попадание со свойством Blast, Pen 0 — раз за Ход псайкера.", null);
}

/** Токен сдвинулся: вошёл в жар Солнца. Координаты — конечные. */
export async function psyFieldOnMove(tokenDoc, changes = {}) {
  if (!combatNow() || !isMainGM() || !tokenDoc?.parent) return;
  for (const region of tokenDoc.parent.regions ?? []) {
    const f = fieldOf(region);
    if (f?.key !== "dancingSun") continue;
    const item = await fromUuid(region.flags[NS].psyZone).catch(() => null), caster = await byUuid(f.casterUuid);
    if (item && caster) await sunHeat(region, caster, item, { id: tokenDoc.id, name: tokenDoc.name, actor: tokenDoc.actor, parent: tokenDoc.parent, width: tokenDoc.width, height: tokenDoc.height,
      x: changes.x ?? tokenDoc.x, y: changes.y ?? tokenDoc.y });
  }
}

// ── Такты Хода ──────────────────────────────────────────────────────────────

const auraOn = actor => [...(actor?.items ?? [])].filter(i => i.type === "psychicPower" && i.system?.isSustained && i.flags?.[NS]?.psyAura?.field);

/** Начало Хода: зоны и ауры этого псайкера; дыхание во Тьме — у стоящего в ней. Только активный ГМ. */
export async function psyFieldsTurnStart(combatant) {
  const actor = combatant?.actor, doc = combatant?.token, scene = doc?.parent;
  if (!actor || !scene || !isMainGM()) return;
  await smotherTick(actor, scene);
  await (await import("./psy-arms.mjs")).psyArmsTurnStart(actor);
  await (await import("./psy-variant-apply.mjs")).fateLoomTurnStart(actor);
  await (await import("./psy-body.mjs")).psyBodyTurnStart(actor);
  await (await import("./psy-creatures.mjs")).psyCreatureTurnStart(actor, doc);
  await (await import("./actor-control-sync.mjs")).controlTurnStart(actor);
  for (const region of [...(scene.regions ?? [])].filter(r => fieldOf(r)?.casterUuid === actor.uuid)) {
    const f = fieldOf(region), spec = PSY_ZONES[f.key];
    const item = await fromUuid(region.flags[NS].psyZone).catch(() => null);
    if (!item || !spec) { await region.delete(); continue; }
    if (f.left != null && !item.system?.isSustained) {
      if (f.left <= 1) { await region.delete(); continue; }
      await region.update({ [`flags.${NS}.psyField.left`]: f.left - 1 });
    }
    if (spec.shrink) {
      const radius = num(f.radius) - spec.shrink;
      if (radius <= 0) { await region.delete(); continue; }
      const s = shapeOf(region);
      await region.update({ shapes: [{ ...s, radius: radius * scenePpm(scene) }], [`flags.${NS}.psyField.radius`]: radius });
      await stasisSync(region, actor, item);
    }
    if (f.key === "warpVortex") await vortexPull(region, actor, item);
    if (f.key === "dancingSun") { heated.delete(region.id); await sunHeat(region, actor, item); }
    if (spec.move && item.system?.isSustained) await postTestCard(actor, { title: `${esc(item.name)} — ${esc(actor.name)}`,
      sections: [psyTailButton("zoneMove", `Сдвинуть до ${spec.move(num(f.pr), actor)} м (раз в Ход)`, { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr: f.pr })] }, { sound: false });
  }
  for (const item of auraOn(actor)) {
    const key = psyFieldOf(item), { pr, exclude = [] } = item.flags[NS].psyAura;
    const attrs = { "caster-uuid": actor.uuid, "item-uuid": item.uuid, pr };
    if (key === "blizzard") await postTestCard(actor, { title: `${esc(item.name)} — ${esc(actor.name)}`,
      sections: [psyTailButton("hail", "Град: полное действие на поддержание", attrs)] }, { sound: false });
    if (key === "landquake") await quakeTick(item, actor, doc, num(pr), exclude);
  }
}

/** Сотрясение: объекты и Лежащие в ауре. */
async function quakeTick(item, caster, doc, pr, exclude) {
  const scene = doc.parent, lines = [], rolls = [];
  const obj = await new Roll(`${2 * pr}d10`).evaluate();
  rolls.push(obj);
  lines.push(line(`Объекты из земли, камня и кристалла в ауре: <b>${obj.total}</b> I(Cr), Pen 0.`));
  const { resolveWeaponPropsList, buildTargetEffectButtons } = await import("./weapon-properties.mjs");
  const props = resolveWeaponPropsList([{ key: "concussive", rating: 0 }]), sections = [];
  for (const t of scene.tokens) {
    const a = t.actor;
    if (!a?.system?.conditions?.prone || !psyAuraAccepts("landquake", a, { caster, exclude })) continue;
    if (t.id !== doc.id && tokenDocEdgeDistance(doc, t, scene.grid) > PSY_AURAS.landquake.radius(pr)) continue;
    const r = await applyPsyHit(a, { formula: `2d10+${2 * pr}`, penetration: 0, damageType: "impact", damageSubtype: "crushing", hitLocation: "Торс", weaponName: item.name,
      attackerName: caster.name, attackerUuid: caster.uuid, psychicPowerType: item.system?.powerType || "" });
    lines.push(line(`${esc(t.name)} лежит: <b>${r.total}</b> I(Cr), без Избегания.`));
    const b = buildTargetEffectButtons(props, { hit: true, forceActor: a, daemonBypass: true });
    if (b) sections.push(b);
  }
  await postTestCard(caster, { title: `${esc(item.name)} — ${esc(caster.name)}`, lines, sections }, { rolls });
}

const SMOTHER_FLAG = "psySmother";
/** Тьма PR 4+: начал Ход внутри без защиты — задыхается; вышел — отдышался. */
async function smotherTick(actor, scene) {
  const held = actor.flags?.[NS]?.[SMOTHER_FLAG];
  const inside = inPsyField(actor, "darkness") && [...(scene.regions ?? [])].some(r => fieldOf(r)?.key === "darkness" && num(fieldOf(r).pr) >= 4
    && [...actor.items].some(i => i.flags?.[NS]?.auraSource === r.uuid));
  if (inside && !held && !breathProtected(actor) && !actor.system?.conditions?.suffocating) {
    const fields = conditionApplyFields("suffocating", null, actor);
    if (Object.keys(fields).length) await actor.update({ ...fields, [`flags.${NS}.${SMOTHER_FLAG}`]: true });
  } else if (held && !inside) await actor.update({ ...conditionRemoveFields("suffocating"), [`flags.${NS}.-=${SMOTHER_FLAG}`]: null });
}

// ── Кнопки ──────────────────────────────────────────────────────────────────

/** Кнопки полей; false — не наша. */
export async function resolveFieldButton(ds, message, { caster, item, pr }) {
  switch (ds.kind) {
    case "zonePlace": return runCardOnce(message, "psyZonePlaced", () => placeZone(ds, caster, item, pr), "Зона этой манифестации уже поставлена.");
    case "zoneMove": return runCardOnce(message, "psyZoneMoved", () => moveZone(ds, caster, item, pr), "В этот Ход зона уже сдвинута.");
    case "hail": return runCardOnce(message, "psyHailUsed", () => hail(caster, item, pr), "Град в этот Ход уже был.");
    case "vigilance": return warnAlly(caster, pr);
    case "howl": return howl(caster, item, pr);
    case "gravityGrip": return gravityGrip(ds, item);
    default: return (await import("./psy-arms.mjs")).resolveArmButton(ds, { caster, item, pr });
  }
}

/** Град: A+10 или стрелковое попадание. Полудействие поддержания уже занято — доплата полудействием. */
async function hail(caster, item, pr) {
  const doc = tokenDocOf(caster);
  if (!caster || !item || !doc || !canWrite(caster)) return false;
  const { spendActionPoints } = await import("./action-economy.mjs");
  if (combatNow() && !(await spendActionPoints(caster, 1))) { ui.notifications.warn("⚠️ Не хватает ОД: град требует полного действия."); return false; }
  const exclude = item.flags?.[NS]?.psyAura?.exclude ?? [];
  const hit = { penetration: 0, damageType: "impact", damageSubtype: "crushing", weaponName: item.name, attackerName: caster.name, attackerUuid: caster.uuid,
    psychicPowerType: item.system?.powerType || "", psyPr: pr, psyItemUuid: item.uuid };
  const lines = [], rolls = [];
  for (const t of doc.parent.tokens) {
    if (!t.actor || !psyAuraAccepts("blizzard", t.actor, { caster, exclude }) || tokenDocEdgeDistance(doc, t, doc.parent.grid) > PSY_AURAS.blizzard.radius(pr)) continue;
    const test = await rollConditionCharTest(t.actor, "ag", 10);
    rolls.push(test.roll);
    if (test.success) { lines.push(line(`${esc(t.name)}: A+10 — ${test.rv} против ${test.eff}, укрылся.`)); continue; }
    const r = await new Roll(`1d10+${pr}`).evaluate();
    rolls.push(r);
    lines.push(`<div class="roll-damage-hit">${psyHitButton(hit, r.total, t.actor, `${esc(t.name)}: A+10 — ${test.rv} против ${test.eff} → <b>${r.total}</b> I(Cr)`)}</div>`);
  }
  await postTestCard(caster, { title: `${esc(item.name)}: град — ${esc(caster.name)}`, lines: lines.length ? lines : [line("Под градом никого.")] }, { rolls });
  return true;
}

/** Бдительность: Реакция псайкера, Command+5×PR — союзнику Реакция и +2×PR к Избеганию. */
async function warnAlly(caster, pr) {
  const target = [...(game.user?.targets ?? [])][0]?.actor;
  if (!caster || !canWrite(caster)) return;
  if (!target) return ui.notifications.warn("⚠️ Выделите союзника (T).");
  const a = tokenDocOf(caster), b = tokenDocOf(target);
  if (a && b && tokenDocEdgeDistance(a, b, a.parent.grid) > PSY_AURAS.vigilance.radius(pr)) return ui.notifications.warn(`${target.name}: вне ауры (${PSY_AURAS.vigilance.radius(pr)} м).`);
  if (target.system?.conditions?.deafened) return ui.notifications.warn(`${target.name}: не слышит предупреждения.`);
  const { spendReaction } = await import("./action-economy.mjs");
  if (combatNow() && !(await spendReaction(caster))) return ui.notifications.warn(`${caster.name}: Реакций не осталось.`);
  const mods = collectTestMods(caster, { kind: "skill", skill: "command", char: "fel" });
  const thr = num(caster.system?.skills?.command?.total) + 5 * pr + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, thr).success;
  const mine = ok && target.isOwner !== false;
  if (mine) {
    await target.update({ "system.reactions.value": num(target.system?.reactions?.value) + 1 });
    const { grantRoundTrait } = await import("./psy-tails-cast.mjs");
    await grantRoundTrait(target, { name: "Vigilance / Предупреждён", benefit: `+${2 * pr} к Избеганию доп. Реакцией.`, rounds: 1,
      flags: { psyField: "vigilanceWarned", psyFieldMods: ["skill:dodge", "skill:parry"].map(t => ({ target: t, value: 2 * pr, label: "Бдительность", auto: true })) } });
  }
  await postTestCard(caster, { title: `Бдительность → ${esc(target.name)}`, threshold: `Command+${5 * pr}: порог <b>${thr}</b>, бросок <b>${roll.total}</b>`,
    outcome: ok ? `<span class="roll-success">${mine ? "Союзник получил Реакцию" : "Владелец или МИ: дайте союзнику Реакцию"} и +${2 * pr} к Избеганию ею.</span>` : `<span class="roll-failure">Предупреждение пропало.</span>` }, { rolls: [roll] });
}

/** Вопль: оглохшие на Раунд. */
async function howl(caster, item, pr) {
  const doc = tokenDocOf(caster);
  if (!doc || !canWrite(caster)) return;
  const { applyConditionWithDuration } = await import("./condition-effects.mjs");
  const done = [], left = [];
  for (const t of doc.parent.tokens) {
    if (!t.actor || (t.id !== doc.id && tokenDocEdgeDistance(doc, t, doc.parent.grid) > 5 * pr)) continue;
    if (t.actor.isOwner === false) { left.push(t.name); continue; }
    if (!t.actor.system?.conditions?.deafened) await applyConditionWithDuration(t.actor, "deafened", { value: 1, unit: "rounds" });
    done.push(t.name);
  }
  await postTestCard(caster, { title: `${esc(item?.name ?? "Вопль")} — ${esc(caster.name)}`, lines: [
    line(`Какофония ${5 * pr} м до начала следующего Хода: слышны лишь взрывы и выстрелы. Оглохли: ${done.length ? done.map(esc).join(", ") : "никто"}.`),
    ...(left.length ? [line(`Нажмёт владелец или МИ: ${left.map(esc).join(", ")}.`)] : [])] }, { sound: false });
}

/** Гравитационное Поле: ухватиться за опору. */
async function gravityGrip(ds, item) {
  const t = await pickTarget({});
  if (!t || !item || !canWrite(t)) return;
  const mag = [...t.items].some(i => i.system?.equipped !== false && /mag-?boots|маг-?сапог|магнитн[а-яё]* (?:подошв|сапог|ботин)/i.test(i.name ?? ""));
  if (!mag && combatNow()) {
    const { spendReaction } = await import("./action-economy.mjs");
    if (!(await spendReaction(t))) return ui.notifications.warn(`${t.name}: Реакций не осталось.`);
  }
  const test = mag ? null : await rollConditionCharTest(t, "ag", 10);
  const scene = tokenDocOf(t)?.parent, zone = [...(scene?.regions ?? [])].find(r => r.flags?.[NS]?.psyZone === item.uuid);
  if (zone && (mag || test.success)) await t.setFlag(NS, GRAVITY_GRIP_FLAG, zone.uuid);
  await postTestCard(t, { title: `Ухватиться за опору — ${esc(t.name)}`, threshold: mag ? "" : `A+10: порог <b>${test.eff}</b>, бросок <b>${test.rv}</b>`,
    outcome: mag || test.success ? `<span class="roll-success">${mag ? "Маг-сапоги: удержался сам." : "Ухватился — не завис."}</span>` : `<span class="roll-failure">Завис в невесомости.</span>` }, { rolls: test ? [test.roll] : [] });
}

// ── Обзор и линия огня ──────────────────────────────────────────────────────

/** Пелены, мешающие этому наблюдателю: Тьма (кроме псайкера и допущенных) и Метель (глубже 2 м). [{contains, min}] */
export function psyVeils(observerDoc) {
  const scene = observerDoc?.parent ?? globalThis.canvas?.scene;
  const me = observerDoc?.actor?.uuid, out = [];
  for (const region of scene?.regions ?? []) {
    const f = fieldOf(region);
    if (f?.key !== "darkness" || f.casterUuid === me || (num(f.pr) >= 3 && (f.sight ?? []).includes(me))) continue;
    out.push({ contains: p => { try { return !!region.testPoint({ x: p.x, y: p.y, elevation: p.elevation ?? 0 }); } catch { return false; } }, min: 0 });
  }
  for (const t of scene?.tokens ?? []) {
    if (!t.actor || t.actor.uuid === me) continue;
    const item = auraOn(t.actor).find(i => psyFieldOf(i) === "blizzard");
    if (!item) continue;
    const c = centerOf(t, scene), r = PSY_AURAS.blizzard.radius(num(item.flags[NS].psyAura.pr)) * scenePpm(scene);
    out.push({ contains: p => Math.hypot(p.x - c.x, p.y - c.y) <= r, min: 2 * scenePpm(scene) });
  }
  return out;
}

/** Строки окна атаки: выстрел через Вихрь −20, лазер через Тьму исчезает. */
export function psyLineMods(attackerToken, targetToken, { isMelee = false, subtype = "" } = {}) {
  const a = attackerToken?.center, b = targetToken?.center, scene = globalThis.canvas?.scene;
  if (isMelee || !a || !b || !scene) return [];
  const crosses = region => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 25));
    for (let i = 0; i <= n; i++) {
      try { if (region.testPoint({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, elevation: 0 })) return true; } catch { return false; }
    }
    return false;
  };
  const out = [];
  for (const region of scene.regions ?? []) {
    const key = fieldOf(region)?.key;
    if (key === "warpVortex" && crosses(region)) out.push({ label: "Выстрел через Варп-Вихрь", value: -20, autoCheck: true });
    if (key === "darkness" && subtype === "laser" && crosses(region)) out.push({ label: "Лазер гаснет во Тьме", value: 0, autofail: true, autoCheck: true, note: "Тьма: атаки E(Ls) исчезают, проходя через облако." });
  }
  return out;
}
