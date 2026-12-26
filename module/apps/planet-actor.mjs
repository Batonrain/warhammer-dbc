import { ownershipReplacement } from "../helpers/ownership.mjs";
// module/apps/planet-actor.mjs
// Планета — отдельный актор (Книга Пустоты v4, ответ 6А на V6-1). Связь в обе
// стороны по UUID: у актора system.systemUuid → Звёздная система, у тела-отметки
// в системе system.planetUuid → актор. Главные данные — у актора (решение
// Сергея 24.12); тело остаётся в системе отметкой (ряд на листе системы, луны
// по parentId) и зеркалит актор: правка любого из двух уходит во второй, так
// что кнопки листа системы (заселить, уничтожить, доход) тоже правят актор.
// Команды: game.warhammerDBC.promoteToPlanet(тело) или (система) — все её
// планеты, луны и газовые гиганты разом.

const BODY_TYPES_FOR_ACTOR = ["planet", "moon", "gasGiant"];

/** Данные нового актора Планеты из тела системы (чистая функция). */
export function planetActorData(body, systemUuid, ownership = null) {
  const system = foundry.utils.deepClone(body.system?.toObject?.() ?? body.system ?? {});
  delete system.planetUuid;
  const data = { name: body.name, type: "planet", system: { ...system, systemUuid: systemUuid || "" } };
  // У тела без своей картинки — «мешок» предмета; тогда картинку ставит preCreateActor.
  if (body.img && !/item-bag\.svg$/.test(body.img)) data.img = body.img;
  // Права — как у Звёздной системы: кто видит систему, открывает и лист её планеты (QA 19:12).
  if (ownership) data.ownership = foundry.utils.deepClone(ownership);
  return data;
}

/** Права цели отличаются от прав источника (уровень, лишний или недостающий пользователь). */
export function ownershipDiffers(target = {}, source = {}) {
  const keys = new Set([...Object.keys(target), ...Object.keys(source)]);
  return [...keys].some(k => target[k] !== source[k]);
}

/** Сменились права Звёздной системы — те же права её Планетам-акторам. */
export async function onSystemOwnershipChanged(system) {
  for (const planet of game.actors.filter(a => a.type === "planet" && a.system.systemUuid === system.uuid)) {
    // Карта прав заменяется целиком: «-=id» ядро 14 отклоняет вместе со всей правкой (QA 19:56).
    if (ownershipDiffers(planet.ownership, system.ownership)) await planet.update({ ownership: ownershipReplacement(system.ownership) });
  }
}

export async function promoteToPlanet(body) {
  if (body?.type === "starSystem") {
    if (body.isToken) body = body.token?.baseActor ?? body;
    const out = [];
    let fresh = 0;
    for (const b of body.items.filter(i => i.type === "celestialBody" && BODY_TYPES_FOR_ACTOR.includes(i.system.bodyType))) {
      const had = !!b.system.planetUuid;
      out.push(await promoteOne(b, { render: false }));
      if (!had) fresh++;
    }
    ui.notifications.info(`«${body.name}»: вынесено в отдельные акторы — ${fresh}.`);
    return out;
  }
  return promoteOne(body);
}

async function promoteOne(body, { render = true } = {}) {
  // Лист открыт с несвязанного токена: связь ставится у самой системы, иначе она осталась бы в дельте токена.
  if (body?.parent?.isToken) body = body.parent.token?.baseActor?.items.get(body.id) ?? body;
  if (body?.type !== "celestialBody" || !BODY_TYPES_FOR_ACTOR.includes(body.system.bodyType))
    return ui.notifications.warn("Отдельным актором выносится планета, луна или газовый гигант из Звёздной системы.");
  const existing = body.system.planetUuid ? await fromUuid(body.system.planetUuid).catch(() => null) : null;
  if (existing) { if (render) existing.sheet.render(true); return existing; }
  const host = body.parent;
  const data = planetActorData(body, host?.type === "starSystem" ? host.uuid : "", host?.type === "starSystem" ? host.ownership : null);
  if (host?.folder) data.folder = host.folder.id;
  const actor = await Actor.create(data);
  await body.update({ "system.planetUuid": actor.uuid }, { [SYNC]: true });
  if (render) actor.sheet.render(true);
  return actor;
}

const SYNC = "wdbcPlanetSync";

/** Что из правки одного документа перенести во второй: имя и system, без ссылок друг на друга. */
export function mirroredChanges(changes) {
  const out = {};
  if (typeof changes?.name === "string") out.name = changes.name;
  if (changes?.img) out.img = changes.img;
  const flat = foundry.utils.flattenObject(changes?.system ?? {});
  for (const [k, v] of Object.entries(flat)) {
    if (k === "systemUuid" || k === "planetUuid" || k.startsWith("systemUuid.") || k.startsWith("planetUuid.")) continue;
    out[`system.${k}`] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Правка актора Планеты → тело-отметка в системе; правка отметки → актор. Пишет активный МИ
 * (у владельца одной планеты прав на систему нет), без него — тот клиент, что правил.
 */
export async function onPlanetMirror(doc, changes, options, userId) {
  if (options?.[SYNC]) return;
  const gm = game.users?.activeGM;
  if (gm ? !gm.isSelf : userId !== game.user?.id) return;
  const up = mirroredChanges(changes);
  if (!up) return;
  if (doc.documentName === "Actor" && doc.type === "planet" && doc.system.systemUuid) {
    const host = await fromUuid(doc.system.systemUuid).catch(() => null);
    const mark = host?.items?.find(i => i.system?.planetUuid === doc.uuid);
    if (mark) await mark.update(up, { [SYNC]: true });
  } else if (doc.documentName === "Item" && doc.type === "celestialBody" && doc.system.planetUuid) {
    const actor = await fromUuid(doc.system.planetUuid).catch(() => null);
    if (actor) await actor.update(up, { [SYNC]: true });
  }
}

/** Удалена планета — тело-отметка в системе снова хранит данные само. Удалена система — планета без системы. */
export async function onPlanetLinksDeleted(actor) {
  if (!game.users.activeGM?.isSelf) return;
  if (actor?.type === "planet" && actor.system.systemUuid) {
    const host = await fromUuid(actor.system.systemUuid).catch(() => null);
    const marks = host?.items?.filter(i => i.system?.planetUuid === actor.uuid) ?? [];
    if (marks.length) await host.updateEmbeddedDocuments("Item", marks.map(i => ({ _id: i.id, "system.planetUuid": "" })));
  }
  if (actor?.type === "starSystem") {
    const orphans = game.actors.filter(a => a.type === "planet" && a.system.systemUuid === actor.uuid);
    if (orphans.length) await Actor.updateDocuments(orphans.map(a => ({ _id: a.id, "system.systemUuid": "" })));
  }
}
