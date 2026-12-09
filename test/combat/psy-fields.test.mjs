// Ауры и стоящие зоны психосил: кого задевают, что выдают, выдача прогоном аур, щит Святилища.
import "../support/foundry-stub.mjs";
import { afterEach, describe, it, expect } from "vitest";
import { allPackDocuments } from "../support/pack-docs.mjs";
import { PSY_FIELDS, PSY_AURAS, PSY_ZONES, psyFieldOf, psyAuraAccepts, psyZoneAccepts, psyFieldGrants, psyFieldRules, loomRerolls,
  psyQuakeTerrain, breathProtected, clampMove, segmentDistance, pullTo, GRAVITY_GRIP_FLAG } from "../../module/rules/psy-fields.mjs";
import { shieldGateOpen } from "../../module/rules/shield-gates.mjs";
import { auraAffects } from "../../module/regions/auras.mjs";
import { psyFieldCardHtml, endTimedZones, resolveFieldButton } from "../../module/combat/psy-fields.mjs";
import { releasePsyBound } from "../../module/combat/psy-tails.mjs";
import { resolveCastButton } from "../../module/combat/psy-tails-cast.mjs";

const NS = "warhammer-dbc";
const actor = (over = {}) => ({ uuid: "Actor.t", name: "Ц", type: "character", items: [], flags: {}, system: { conditions: {}, corruption: { value: 0 }, movement: { altitude: "landed" } }, ...over });

describe("сроки и повторные нажатия", () => {
  const before = { game: globalThis.game, fromUuid: globalThis.fromUuid, canvas: globalThis.canvas };
  afterEach(() => Object.assign(globalThis, before));
  const gm = over => { globalThis.game = { ...before.game, users: { activeGM: { isSelf: true } }, user: { isGM: true, id: "gm" }, scenes: [], actors: [], ...over }; };
  const zones = items => {
    const gone = [];
    const region = (id, key, field = {}) => ({ id, flags: { [NS]: { psyZone: `Item.${id}`, psyField: { key, pr: 4, casterUuid: "Actor.p", ...field } } } });
    const scene = { regions: [region("st", "stasis", { until: 10 }), region("loom", "loomAflame", { left: 3, until: 20 }), region("held", "loomAflame", { left: 3, until: 5 }),
      region("dark", "darkness"), region("other", "stasis", { casterUuid: "Actor.x", until: 99 })], deleteEmbeddedDocuments: async (_t, ids) => gone.push(...ids) };
    globalThis.fromUuid = async u => items[u] ?? { system: {} };
    gm({ scenes: [scene] });
    return gone;
  };
  it("конец боя псайкера убирает зоны со сроком, поддерживаемые и чужие остаются", async () => {
    const gone = zones({ "Item.held": { system: { isSustained: true } } });
    await endTimedZones({ combat: { combatants: [{ actor: { uuid: "Actor.p" } }] } });
    expect(gone).toEqual(["st", "loom"]);
  });
  it("вне боя — по времени мира", async () => {
    const gone = zones({ "Item.held": { system: { isSustained: true } } });
    await endTimedZones({ worldTime: 12 });
    expect(gone).toEqual(["st"]);
  });
  it("удалённая неподдерживаемая сила не платит за развеивание", async () => {
    const upd = [];
    const a = actor({ update: async u => { upd.push(u); }, setFlag: async () => {} });
    a.system.characteristics = { t: { bonus: 4 }, wp: { bonus: 4 } };
    gm();
    await releasePsyBound({ uuid: "Item.g", type: "psychicPower", name: "Godkin / Богорождённый", actor: a, system: {}, flags: {} }, { ended: false });
    expect(upd).toEqual([]);
  });
  it("отмена выбора точки кнопку «Поставить» не жжёт; поставленная — гаснет", async () => {
    gm({ user: { isGM: true, id: "gm", color: "#fff" } });
    let point = null;
    globalThis.canvas = { ready: true, scene: { id: "s", grid: { size: 100, distance: 1 } }, grid: { size: 100, distance: 1 }, dimensions: { distancePixels: 100 },
      regions: { placeRegion: async () => point } };
    const flags = {};
    const message = { id: "m1", isOwner: true, getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
    const item = { uuid: "Item.d", type: "psychicPower", name: "Darkness / Тьма", system: {}, flags: {}, update: async () => {} };
    const press = () => resolveFieldButton({ kind: "zonePlace" }, message, { caster: actor({ uuid: "Actor.p" }), item, pr: 2 });
    expect(await press()).toBe(false);
    expect(flags.psyZonePlaced).toBeUndefined();
    globalThis.game.scenes = { get: () => ({ grid: {}, regions: [], createEmbeddedDocuments: async () => [{}] }) };
    globalThis.fromUuid = async () => ({ ...item, actor: actor({ uuid: "Actor.p" }) });
    point = { shapes: [{ x: 1, y: 2 }] };
    expect(await press()).toBe(true);
    expect(flags.psyZonePlaced).toBeTruthy();
    expect(await press()).toBe(false);
  });
  it("«Взорвать труп» — один на карточку, зрителю недоступен", async () => {
    gm();
    const flags = {};
    const message = { id: "m2", isOwner: true, getFlag: (_s, k) => flags[k], setFlag: async (_s, k, v) => { flags[k] = v; } };
    const hidden = [];
    globalThis.canvas = { tokens: { controlled: [{ document: { name: "Труп", isOwner: true, disposition: -1, actor: { getFlag: () => true }, update: async u => hidden.push(u) } }] } };
    const item = { uuid: "Item.c", name: "Corpse Burst", system: {}, flags: {} };
    const press = caster => resolveCastButton({ kind: "corpse" }, message, { caster, item, pr: 3 });
    expect(await press(actor({ isOwner: false }))).toBe(false);
    expect(await press(actor())).toBe(true);
    expect(await press(actor())).toBe(false);
    expect(hidden).toEqual([{ hidden: true }]);
  });
});

describe("таблица", () => {
  it("каждая сила есть в паке ровно одна, заметка честная", () => {
    const powers = allPackDocuments("psychic-powers").map(d => d.doc ?? d).filter(d => d.type === "psychicPower");
    for (const [name, key] of Object.entries(PSY_FIELDS)) {
      const hits = powers.filter(p => psyFieldOf(p) === key);
      expect(hits.map(p => p.name), name).toHaveLength(1);
      expect(hits[0].system.notes, name).not.toMatch(/Не смоделировано/);
    }
    for (const key of Object.values(PSY_FIELDS)) expect(!!PSY_AURAS[key] || !!PSY_ZONES[key] || key === "howl", key).toBe(true);
  });
});

describe("кого задевает аура", () => {
  const caster = actor({ uuid: "Actor.p" });
  it("Демоническая Скорость: демон под Владычеством или Присутствием этого псайкера", () => {
    const demon = over => actor({ type: "daemon", ...over });
    expect(psyAuraAccepts("daemonSpeed", demon(), { caster })).toBe(false);
    expect(psyAuraAccepts("daemonSpeed", demon(), { caster, underPresence: () => true })).toBe(true);
    expect(psyAuraAccepts("daemonSpeed", actor(), { caster, underPresence: () => true })).toBe(false);
  });
  it("Ртуть и Святилище: Cor 0–29; Святилище — и сам псайкер", () => {
    const corrupt = actor({ system: { corruption: { value: 30 } } });
    expect(psyAuraAccepts("quicksilver", actor(), { caster, underPresence: () => true })).toBe(true);
    expect(psyAuraAccepts("quicksilver", corrupt, { caster, underPresence: () => true })).toBe(false);
    expect(psyAuraAccepts("sanctuary", caster, { caster })).toBe(true);
    expect(psyAuraAccepts("sanctuary", corrupt, { caster })).toBe(false);
  });
  it("Метель — не псайкер и не исключённые; Сотрясение — не летящие", () => {
    expect(psyAuraAccepts("blizzard", caster, { caster })).toBe(false);
    expect(psyAuraAccepts("blizzard", actor(), { caster, exclude: ["Actor.t"] })).toBe(false);
    expect(psyAuraAccepts("blizzard", actor(), { caster })).toBe(true);
    expect(psyAuraAccepts("landquake", caster, { caster })).toBe(true);
    expect(psyAuraAccepts("landquake", actor({ system: { movement: { altitude: "low" } } }), { caster })).toBe(false);
  });
  it("Невесомость: псайкер — да, схватившийся за опору этого поля — нет", () => {
    const ctx = { casterUuid: "Actor.p", regionUuid: "Region.g" };
    expect(psyZoneAccepts("gravityField", caster, ctx)).toBe(true);
    expect(psyZoneAccepts("gravityField", actor(), ctx)).toBe(true);
    expect(psyZoneAccepts("gravityField", actor({ flags: { [NS]: { [GRAVITY_GRIP_FLAG]: "Region.g" } } }), ctx)).toBe(false);
    expect(psyZoneAccepts("gravityField", actor({ flags: { [NS]: { [GRAVITY_GRIP_FLAG]: "Region.old" } } }), ctx)).toBe(true);
    expect(psyZoneAccepts("stasis", actor(), ctx)).toBe(false);
  });
  it("прогон аур спрашивает accepts и про самого носителя", () => {
    const d = { radius: 5, affects: "all", includesSelf: true, accepts: a => a === "да" };
    expect(auraAffects(d, { isSelf: true, distance: 0, targetActor: "нет" })).toBe(false);
    expect(auraAffects(d, { isSelf: false, distance: 3, targetActor: "да" })).toBe(true);
  });
});

describe("что выдаёт", () => {
  it("Скорость: SPD, Реакция Избегания и Инициатива на PR", () => {
    const [t] = psyFieldGrants("quicksilver", { pr: 4 });
    expect(t.effects[0].system.changes.map(c => [c.key, c.value])).toEqual([["system.movement.spdBonus", 4], ["system.reactions.defenseMax", 1]]);
    expect(psyFieldRules([t])).toMatchObject([{ effects: [{ target: "initiative", value: 4, auto: true }] }]);
  });
  it("Сотрясение: −20 и ландшафт −40; Веретено — переброс", () => {
    const quaked = actor({ items: psyFieldGrants("landquake", { pr: 6 }) });
    expect(psyQuakeTerrain(quaked)).toBe(-40);
    expect(psyQuakeTerrain(actor())).toBe(0);
    expect(psyFieldRules(quaked.items).every(r => r.effects[0].value === -20)).toBe(true);
    expect(loomRerolls(actor({ items: psyFieldGrants("loomAflame", { pr: 5 }) }))).toBe(true);
  });
  it("щит Святилища — только от демонов", () => {
    const [s] = psyFieldGrants("sanctuary", { pr: 5 });
    expect(s.system).toMatchObject({ shieldNature: "warp", shieldType: "penetrating", currentRating: 50, overloadThreshold: 0 });
    expect(shieldGateOpen(s, actor(), { daemonAttack: false })).toBe(false);
    expect(shieldGateOpen(s, actor(), { daemonAttack: true })).toBe(true);
  });
  it("дыхание во Тьме", () => {
    expect(breathProtected(actor())).toBe(false);
    expect(breathProtected(actor({ items: [{ type: "armor", system: { equipped: true, properties: ["sealed"] } }] }))).toBe(true);
    expect(breathProtected(actor({ items: [{ type: "gear", name: "Rebreather / Ребризер", system: {} }] }))).toBe(true);
  });
});

describe("геометрия и карточка", () => {
  it("сдвиг ограничен, путь, затягивание", () => {
    expect(clampMove({ x: 0, y: 0 }, { x: 10, y: 0 }, 4)).toEqual({ x: 4, y: 0 });
    expect(clampMove({ x: 0, y: 0 }, { x: 3, y: 0 }, 4)).toEqual({ x: 3, y: 0 });
    expect(segmentDistance({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(pullTo({ x: 0, y: 0 }, { x: 5, y: 0 }, 2)).toEqual({ x: 2, y: 0, inside: false });
    expect(pullTo({ x: 0, y: 0 }, { x: 2, y: 0 }, 2).inside).toBe(true);
  });
  it("кнопки: зона у зон, предупреждение у Бдительности, ничего у Ртути", () => {
    const ctx = { actor: { uuid: "Actor.p" }, item: { uuid: "Item.i", name: "С" }, pr: 4, deg: 2 };
    expect(psyFieldCardHtml("darkness", ctx)).toContain('data-kind="zonePlace"');
    expect(psyFieldCardHtml("vigilance", ctx)).toContain('data-kind="vigilance"');
    expect(psyFieldCardHtml("quicksilver", ctx)).toBe("");
  });
});
