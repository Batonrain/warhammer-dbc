// module/combat/psy-creatures.mjs — психосилы-призывы существ (rules/psy-creatures.mjs): Foundry-обвязка.
// Актора и токен создаёт ГМ (сам или по сокету psyCreature): Бестиарий и создание Акторов игроку закрыты.

import { esc } from "../helpers/utils.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { tokenRelationship, tokenDocEdgeDistance } from "../rules/token-distance.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { psyCreatureOf, creatureData, creatureList, creatureLimit, applyAspect, formulaCreature, nearestPrey, stagPicks, illusionMaxSize, tentacleCount,
  ASPECTS, STAG_TRAITS, CREATURE_BESTIARY, CREATURE_FLAG, CREATURE_LIST_FLAG, HOLD_FLAG } from "../rules/psy-creatures.mjs";
import { rollConditionCharTest } from "./condition-ticks.mjs";
import { psyTailButton, canWrite, isMainGM, tokenDocOf, byUuid, combatNow, sceneActors } from "./psy-tails.mjs";

const NS = "warhammer-dbc";
const num = v => Number(v) || 0;
const line = html => `<div class="roll-threshold" style="font-size:0.88em;">${html}</div>`;
const card = (actor, title, lines, sections = []) => postTestCard(actor, { title: `${esc(title)} — ${esc(actor.name)}`, lines: lines.map(line), sections }, { sound: false });
const dialog = (title, content, callback) => foundry.applications.api.DialogV2.wait({
  window: { title }, classes: ["warhammer-dbc", "wh-holo"], content, rejectClose: false,
  buttons: [{ action: "ok", label: "Призвать", default: true, callback: (_e, b) => callback(b.form) }, { action: "no", label: "Отмена", callback: () => null }] }).catch(() => null);
const alive = power => creatureList(power).filter(u => fromUuidSync(u));

/** Удавшаяся манифестация. @returns {Promise<boolean>} наша ли сила */
export async function psyCreatureOnSuccess(actor, power, { epr = 0, deg = 1 } = {}) {
  const key = psyCreatureOf(power);
  if (!key) return false;
  const pr = Math.max(0, num(epr));
  const have = alive(power).length, limit = creatureLimit(key, actor);
  if (CREATURE_BESTIARY[key] && power.system?.isSustained && have >= limit) {
    ui.notifications?.warn(`«${power.name}»: поддерживается уже ${have} из ${limit}.`);
    return true;
  }
  const spec = await askSpec(key, power, { pr, deg });
  if (!spec || typeof spec !== "object") return true;
  if (!power.system?.isSustained) await power.update({ "system.isSustained": true });
  await requestCreature(power, { ...spec, pr });
  return true;
}

async function askSpec(key, power, { pr, deg }) {
  if (key === "tentacles") return {};
  if (CREATURE_BESTIARY[key]) return dialog(power.name, `<p>Неосквернённая растительность даёт духу аспект:</p><select name="aspect">
    <option value="">Без аспекта (растительности нет или она осквернена)</option>${Object.entries(ASPECTS).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>`,
  form => ({ aspect: form.elements.aspect.value }));
  if (key === "stag") {
    const max = stagPicks(deg);
    if (!max) return {};
    return dialog(power.name, `<p>Трейтов на выбор: <b>${max}</b> (по одному за 3 Успеха). Только лесная местность.</p>${STAG_TRAITS.map(([t, r]) =>
      `<label style="display:block;"><input type="checkbox" name="pick" value="${esc(t)}"/> ${esc(t)}${r === 0 ? "" : ` (${r ?? pr})`}</label>`).join("")}`,
    form => ({ picks: [...form.querySelectorAll("input[name=pick]:checked")].map(i => i.value).slice(0, max) }));
  }
  const top = illusionMaxSize(pr);
  return dialog(power.name, `<p>Образ: <input type="text" name="image" value="Истинная Иллюзия"/></p><p>Размер: <select name="size">${
    Array.from({ length: top + 1 }, (_, i) => `<option value="${i}">${i}</option>`).join("")}</select> (до ⅓PR = ${top})</p>`,
  form => ({ name: form.elements.image.value, size: num(form.elements.size.value) }));
}

/** ГМ — напрямую, игрок — сокет-релей (action "psyCreature"). */
async function requestCreature(power, spec) {
  if (game.user?.isGM) {
    const res = await spawnPsyCreature(power.uuid, spec);
    if (!res.ok) ui.notifications?.warn(res.reason);
  } else if (!game.users?.activeGM) ui.notifications?.warn("Нет активного Мастера — существо не размещено.");
  else game.socket?.emit("system.warhammer-dbc", { action: "psyCreature", userId: game.user?.id, itemUuid: power.uuid, spec });
}

/** Черты/Таланты из пака по английскому имени: [имя, рейтинг, второй рейтинг]. */
async function packItems(pack, list) {
  const src = game.packs?.get(`warhammer-dbc.${pack}`);
  if (!src || !list.length) return [];
  const { rescaleTraitByRating } = await import("../apps/mechanics.mjs");
  const index = [...await src.getIndex()], out = [];
  for (const [name, rating = 0, rating2 = 0] of list) {
    const hit = index.find(e => itemHasName({ name: e.name }, name));
    const doc = hit ? await src.getDocument(hit._id) : null;
    if (!doc) continue;
    const { _id, folder, sort, ...data } = doc.toObject();
    if (rating) {
      rescaleTraitByRating(data, rating);
      data.system.rating = rating;
      data.name = data.name.replaceAll("(X)", `(${rating})`);
      // Запись «движение» Конструктора на Акторе, созданном целиком, сама не применяется.
      if (itemHasName({ name }, "Digitigrade")) {
        data.effects = [{ name: data.name, img: "icons/svg/aura.svg", transfer: true, system: { changes: [{ key: "system.movement.spdBonus", type: "add", value: rating, priority: 0, phase: "initial" }] } }];
        delete data.flags?.[NS]?.mechanics;
      }
    }
    if (rating2) data.system.rating2 = rating2;
    out.push(data);
  }
  return out;
}

/** Только ГМ: актор(ы) и токен(ы) рядом с псайкером, метка силы. */
export async function spawnPsyCreature(itemUuid, spec = {}) {
  const power = await fromUuid(itemUuid).catch(() => null);
  const caster = power?.actor, key = psyCreatureOf(power);
  if (!caster || !key) return { ok: false, reason: "Психосила призыва не найдена." };
  const pr = Math.min(40, Math.max(0, num(spec.pr)));
  const tok = tokenDocOf(caster), scene = tok?.parent ?? globalThis.canvas?.scene;
  if (!scene) return { ok: false, reason: "Нет сцены для призванного существа." };
  const aspect = ASPECTS[spec.aspect] ? spec.aspect : "";
  const previous = CREATURE_BESTIARY[key] ? [] : alive(power);
  let data, extra;
  if (CREATURE_BESTIARY[key]) {
    if (alive(power).length >= creatureLimit(key, caster)) return { ok: false, reason: `«${power.name}»: предел призванных достигнут.` };
    const { findBestiaryActor } = await import("../apps/demon-summon.mjs");
    const src = await findBestiaryActor(CREATURE_BESTIARY[key]);
    if (!src) return { ok: false, reason: `«${CREATURE_BESTIARY[key]}» не найден в Бестиарии.` };
    data = src.toObject();
    extra = await packItems("talents", applyAspect(data, key, aspect).map(name => [name]));
  } else {
    const picks = (Array.isArray(spec.picks) ? spec.picks.map(String) : []).slice(0, STAG_TRAITS.length);
    const made = formulaCreature(key, caster, { pr, picks, name: String(spec.name ?? "").slice(0, 80), size: Math.min(illusionMaxSize(pr), Math.max(0, num(spec.size))) });
    data = made.data;
    extra = await packItems("traits", made.pack);
  }
  delete data._id;
  data.items = [...(data.items ?? []), ...extra];
  data.ownership = { ...caster.ownership };
  data.system = { ...data.system, masterUuid: caster.uuid };
  data.flags = { ...(data.flags ?? {}), [NS]: { ...(data.flags?.[NS] ?? {}),
    [CREATURE_FLAG]: { key, itemUuid: power.uuid, casterUuid: caster.uuid, pr, basePr: num(caster.system?.psyker?.rating), aspect } } };
  const disposition = tok?.disposition ?? 1;
  data.prototypeToken = { ...(data.prototypeToken ?? {}), name: data.name, actorLink: true, disposition };
  const grid = scene.grid?.size || 100, created = [], count = key === "tentacles" ? tentacleCount(pr) : 1;
  for (let i = 0; i < count; i++) {
    const a = await Actor.create(structuredClone(data));
    if (!a) continue;
    const x = (tok?.x ?? 0) + (1 + (i % 4)) * grid, y = (tok?.y ?? 0) + (1 + Math.floor(i / 4)) * grid;
    const [t] = await scene.createEmbeddedDocuments("Token", [(await a.getTokenDocument({ x, y, disposition, hidden: false })).toObject()]);
    created.push({ actor: a, token: t });
  }
  if (!created.length) return { ok: false, reason: "Не удалось создать Актора призыва." };
  await power.setFlag(NS, CREATURE_LIST_FLAG, [...alive(power), ...created.map(c => c.actor.uuid)]);
  // Прежние — после новых: список силы не пустеет, поддержание не снимается.
  for (const old of previous) await dismissCreature(await byUuid(old));
  await joinCombat(key, caster, tok, scene, created);
  await card(caster, power.name, [`Призвано: <b>${esc(created[0].actor.name)}</b>${count > 1 ? ` ×${count}` : ""}${aspect ? ` (${ASPECTS[aspect]})` : ""}. Подчиняется псайкеру; исчезнет вместе с поддержанием.`,
    ...(key === "tentacles" ? ["Ходят сразу после псайкера; в свой Ход хватают ближайшего врага в 10 м."] : []),
    ...(key === "illusion" ? ["Действует действиями и Реакциями псайкера; одно движение (до двух полудействий) в Ход — бесплатно."] : [])]);
  return { ok: true, count: created.length };
}

/** Олень и щупальца действуют в Инициативу псайкера; духи бросают свою; иллюзией псайкер ходит сам. */
async function joinCombat(key, caster, tok, scene, created) {
  const combat = combatNow();
  if (!combat || key === "illusion") return;
  const own = combat.combatants?.find(c => c.actorId === caster.id || (tok && c.tokenId === tok.id));
  const initiative = ["stag", "tentacles"].includes(key) && own?.initiative != null ? own.initiative - 0.01 : null;
  await combat.createEmbeddedDocuments("Combatant", created.map(c => ({ actorId: c.actor.id, tokenId: c.token?.id ?? null, sceneId: scene.id, initiative })));
}

/** ГМ: существо исчезает (токены и актор). Счёт поддержания ведёт creatureGone (хук deleteActor). */
export async function dismissCreature(actor) {
  if (!actor || !creatureData(actor) || !isMainGM()) return;
  if (actor.system?.conditions?.grappling) await (await import("./grapple.mjs")).endGrapple(actor);
  for (const t of actor.getActiveTokens?.(false, true) ?? []) await t.delete?.();
  await actor.delete();
}

/** Актор-призыв удалён: сила забывает его; последний ушёл — поддерживать нечего; Великий Дух — тест T. */
export async function creatureGone(actor) {
  const c = creatureData(actor);
  if (!c || !isMainGM()) return;
  const power = await fromUuid(c.itemUuid).catch(() => null);
  const caster = power?.actor ?? await byUuid(c.casterUuid);
  if (power) {
    const left = alive(power).filter(u => u !== actor.uuid);
    await power.setFlag(NS, CREATURE_LIST_FLAG, left);
    if (!left.length && power.system?.isSustained) {
      const { sustainOffPatch } = await import("./psychic-sustain.mjs");
      await power.update(sustainOffPatch(power));
    }
  }
  if (c.key !== "greatSpirit" || !caster) return;
  const mod = -3 * num(c.basePr);
  const t = await rollConditionCharTest(caster, "t", mod);
  await postTestCard(caster, { title: `Великий Дух ушёл (T${mod < 0 ? `−${-mod}` : "+0"}) — ${esc(caster.name)}`,
    threshold: `порог <b>${t.eff}</b>, бросок <b>${t.rv}</b>`,
    outcome: t.success ? `<span class="roll-success">Псайкер выдержал.</span>` : `<span class="roll-failure">Провал.</span>`,
    lines: t.success ? [] : [line("Последствие провала книга не называет — решает Мастер.")] }, { rolls: [t.roll] });
}

/** Сила развеяна или удалена: её существа исчезают (активный ГМ). */
export async function releaseCreatures(item) {
  for (const a of [...(game.actors ?? [])].filter(x => creatureData(x)?.itemUuid === item.uuid)) await dismissCreature(a);
}

/** Урон по призыву: иллюзию рушит непоглощённый, щупальце — 0 Ран. Метка смерти — ГМ убирает (creatureDied). */
export async function psyCreatureHurt(actor, netDamage) {
  const c = creatureData(actor);
  if (!c || actor.flags?.[NS]?.deceased) return;
  if ((c.key === "illusion" && netDamage > 0) || (c.key === "tentacles" && num(actor.system?.wounds?.value) <= 0)) await actor.update({ [`flags.${NS}.deceased`]: true });
}
/** updateActor: призванное существо погибло. */
export async function creatureDied(actor, changes) {
  if (changes?.flags?.[NS]?.deceased !== true || !creatureData(actor) || !isMainGM()) return;
  await card(actor, "Призыв рассеян", [`<b>${esc(actor.name)}</b> исчезает.`]);
  await dismissCreature(actor);
}

// ── Щупальца ────────────────────────────────────────────────────────────────

/** Начало Хода щупальца (активный ГМ). */
export async function psyCreatureTurnStart(actor, tokenDoc) {
  const c = creatureData(actor);
  if (c?.key !== "tentacles") return;
  const { grapplePartner, isGrappleAttacker } = await import("./grapple.mjs");
  const partner = actor.system?.conditions?.grappling && isGrappleAttacker(actor) ? grapplePartner(actor) : null;
  const attrs = { "caster-uuid": c.casterUuid, "item-uuid": c.itemUuid, "actor-uuid": actor.uuid };
  if (partner) {
    const rounds = num(actor.flags?.[NS]?.[HOLD_FLAG]) + 1;
    await actor.setFlag(NS, HOLD_FLAG, rounds);
    await card(actor, "Живущие Внизу", [`Держит <b>${esc(partner.name)}</b>, Раунд удержания: <b>${rounds}</b>. Сначала Сжать (ещё −${10 * rounds}), затем Заломить (+${rounds * num(c.basePr)} к урону).`],
      [psyTailButton("rootCrush", "Сжать и Заломить", attrs), psyTailButton("rootBury", "Утащить под землю (5 м)", attrs, "Не работает там, где нет земли")]);
    return;
  }
  if (actor.flags?.[NS]?.[HOLD_FLAG]) await actor.unsetFlag(NS, HOLD_FLAG);
  const scene = tokenDoc?.parent;
  const heldBy = new Set(sceneActors().filter(a => creatureData(a)?.key === "tentacles" && a.system?.conditions?.grappling).map(a => grapplePartner(a)?.uuid).filter(Boolean));
  const prey = nearestPrey([...(scene?.tokens ?? [])].filter(t => t.actor && t !== tokenDoc && !t.hidden && !t.actor.flags?.[NS]?.deceased).map(t => ({ actor: t.actor,
    distance: tokenDocEdgeDistance(tokenDoc, t, scene.grid), enemy: tokenRelationship(tokenDoc.disposition, t.disposition) === "enemy", held: heldBy.has(t.actor.uuid) })));
  await card(actor, "Живущие Внизу", [prey ? `Хватает ближайшего врага: <b>${esc(prey.actor.name)}</b>.` : "Врагов в 10 м нет."],
    prey ? [psyTailButton("rootGrab", "Схватить", { ...attrs, "target-uuid": prey.actor.uuid })] : []);
}

/** Кнопки щупальца. @returns {Promise<boolean>} наша ли кнопка */
export async function resolveCreatureButton(ds) {
  if (!["rootGrab", "rootCrush", "rootBury"].includes(ds.kind)) return false;
  const actor = await byUuid(ds.actorUuid);
  if (!actor || !canWrite(actor)) return true;
  const grapple = await import("./grapple.mjs");
  if (ds.kind === "rootGrab") {
    const target = await byUuid(ds.targetUuid), weapon = [...actor.items].find(i => i.type === "weapon");
    const t = target?.getActiveTokens?.()?.[0];
    if (!t || !weapon) return true;
    t.setTarget?.(true, { releaseOthers: true });
    await actor.sheet?._showAttackDialog?.(weapon, { technique: "grapple" });
    return true;
  }
  const partner = grapple.grapplePartner(actor);
  if (!actor.system?.conditions?.grappling || !partner) { ui.notifications?.warn("Щупальце никого не держит."); return true; }
  if (ds.kind === "rootCrush") {
    await grapple._doSqueeze(actor);
    await grapple.startWrench(actor);
    return true;
  }
  if (!game.user?.isGM) { ui.notifications?.warn("Под землю утаскивает Мастер."); return true; }
  for (const a of [actor, partner]) await tokenDocOf(a)?.update({ elevation: -5 });
  await card(actor, "Живущие Внизу", [`<b>${esc(partner.name)}</b> утащен на 5 м под землю; щупальце держит и бьёт дальше.`]);
  return true;
}
