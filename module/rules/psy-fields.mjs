// module/rules/psy-fields.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Ауры и стоящие зоны психосил (core, раздел «Психосилы»): Демоническая Скорость,
//  Ртуть, Святилище, Бдительность, Метель, Сотрясение — ауры; Веретено в Огне,
//  Гравитационное Поле, Тьма, Варп-Вихрь, Танцующее Солнце, Стазис, Хроносфера — зоны.
//  Одна таблица «сила → радиус, кого задевает, что даёт», чистые функции;
//  Foundry-обвязка — combat/psy-fields.mjs, выдача — regions/auras.mjs.
//
//  На силе: flags.psyAura = { pr, exclude:[uuid], field:true } (пишет манифестация, снимает
//  releasePsyBound). На зоне: flags.psyZone = uuid силы, flags.psyField = { key, pr, casterUuid, … }.
//  Выданная Черта несёт flags.psyField = ключ и flags.psyFieldMods — правила ниже.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName, isDaemonActor } from "./predicates.mjs";
import { activeDominion } from "./demonic-dominion.mjs";
import { SHIELD_ONLY_VS_DAEMONS_FLAG } from "./shield-gates.mjs";

const NS = "warhammer-dbc";
const n = v => Number(v) || 0;

/** Английское имя силы → ключ поля. */
export const PSY_FIELDS = Object.freeze({
  "Daemon Speed": "daemonSpeed", "Quicksilver": "quicksilver", "Sanctuary": "sanctuary", "Vigilance": "vigilance",
  "Blizzard": "blizzard", "Landquake": "landquake", "Howl": "howl", "Loom Aflame": "loomAflame", "Gravity Field": "gravityField",
  "Darkness": "darkness", "Warp Vortex": "warpVortex", "Dancing Sun": "dancingSun", "Stasis": "stasis", "Chronosphere": "chronosphere"
});

/** Ключ поля психосилы или пустая строка. */
export function psyFieldOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_FIELDS)) if (itemHasName(item, name)) return key;
  return "";
}

/** Ауры: радиус (м); exclude — до PR выделенных (T) при манифестации не задеваются. */
export const PSY_AURAS = Object.freeze({
  daemonSpeed: { radius: pr => 15 * pr }, quicksilver: { radius: pr => 15 * pr }, sanctuary: { radius: pr => 10 * pr },
  vigilance: { radius: pr => 5 * pr }, blizzard: { radius: pr => 5 * pr, exclude: true }, landquake: { radius: pr => 10 * pr, exclude: true }
});

/** Зоны: радиус (м), сдвиг за Ход (м), срок в Ходах псайкера, держится ли поддержанием, усадка за Ход. */
export const PSY_ZONES = Object.freeze({
  loomAflame: { radius: pr => 2 * pr, rounds: pr => pr, color: "#ff7a2a" },
  gravityField: { radius: pr => 3 * pr, move: (pr, a) => n(a?.system?.characteristics?.wp?.bonus), sustained: true, color: "#8fa8ff" },
  darkness: { radius: pr => 2 * pr, move: pr => pr / 2, sustained: true, color: "#101018" },
  warpVortex: { radius: pr => pr, sustained: true, color: "#9b4dff" },
  dancingSun: { radius: () => 1, move: pr => 2 * pr, sustained: true, color: "#ffd23a" },
  stasis: { radius: pr => pr, shrink: 2, color: "#8fd0ff" },
  chronosphere: { radius: pr => pr, rounds: () => 1, color: "#000000" }
});

/** Сколько Ходов стоит зона с собственным сроком (0 — держится поддержанием). */
export const zoneRounds = (key, pr) => {
  const z = PSY_ZONES[key];
  return z?.rounds ? n(z.rounds(pr)) : z?.shrink ? Math.ceil(n(z.radius(pr)) / z.shrink) : 0;
};

const cor = a => n(a?.system?.corruption?.value);
/** Сейчас в воздухе (не Заземлён). */
export const isAloft = a => { const alt = a?.system?.movement?.altitude ?? a?.system?.altitude ?? "landed"; return !!alt && alt !== "landed"; };
const canFly = a => [...(a?.items ?? [])].some(i => ["Flyer", "Hoverer"].some(x => itemHasName(i, x)));

/** Задевает ли аура цель. ctx: { caster, now, exclude, underPresence(target, caster) }. */
export function psyAuraAccepts(key, target, { caster = null, now = 0, exclude = [], underPresence = () => false } = {}) {
  if (!target) return false;
  const self = target.uuid === caster?.uuid;
  switch (key) {
    case "daemonSpeed": return isDaemonActor(target) && (activeDominion(target, now)?.masterUuid === caster?.uuid || underPresence(target, caster));
    case "quicksilver": return cor(target) < 30 && underPresence(target, caster);
    case "sanctuary": return cor(target) < 30 && !isDaemonActor(target);
    case "vigilance": return self;
    case "blizzard": return !self && !exclude.includes(target.uuid);
    case "landquake": return !exclude.includes(target.uuid) && !isAloft(target);
    default: return false;
  }
}

/** Ухватился за опору в этом Гравитационном Поле (uuid зоны). */
export const GRAVITY_GRIP_FLAG = "psyGravityGrip";

/** Получает ли стоящий в зоне её Черту. */
export function psyZoneAccepts(key, target, { casterUuid = "", regionUuid = "" } = {}) {
  if (!target) return false;
  const self = target.uuid === casterUuid;
  if (key === "gravityField") return self || !(canFly(target) || target.flags?.[NS]?.[GRAVITY_GRIP_FLAG] === regionUuid);
  return ["loomAflame", "darkness", "warpVortex", "chronosphere"].includes(key);
}

const trait = (key, name, benefit, { mods = [], changes = [], extra = {} } = {}) => ({
  name, type: "trait", img: "icons/svg/aura.svg", system: { benefit, ...extra },
  effects: changes.length ? [{ name, img: "icons/svg/aura.svg", transfer: true, system: { changes } }] : [],
  flags: { [NS]: { psyField: key, ...(mods.length ? { psyFieldMods: mods } : {}) } }
});
const add = (key, value) => ({ key, type: "add", value, priority: 20, phase: "initial" });
const autoMods = (targets, value, label) => targets.map(target => ({ target, value, label, auto: true }));
const PHYSICAL = ["attack", "basedon:ag", "basedon:s", "basedon:ws", "basedon:bs"];
const speedy = (key, name, label, pr, what) => trait(key, name, `+${pr} к SPD и Инициативе; +1 Реакция только на Избегание ${what}.`,
  { changes: [add("system.movement.spdBonus", pr), add("system.reactions.defenseMax", 1)], mods: autoMods(["initiative"], pr, label) });

/** Что выдаёт поле цели: данные предметов. self — сам псайкер, wb — его W.b. */
export function psyFieldGrants(key, { pr = 0, self = false, wb = 0 } = {}) {
  switch (key) {
    case "daemonSpeed": return [speedy(key, "Daemon Speed / Демоническая Скорость", "Демоническая Скорость", pr, "физических атак без Warp Weapon/Force и не от демонов")];
    case "quicksilver": return [speedy(key, "Quicksilver / Ртуть", "Ртуть", pr, "атак демонов и попаданий психосил")];
    case "sanctuary": return [{ name: "Sanctuary / Святилище", type: "forcefield", img: "icons/svg/holy-shield.svg",
      system: { description: "Чародейский сквозной щит 1-50, только против атак демонов; не перегружается.", shieldNature: "warp", shieldType: "penetrating",
        ratingMin: 1, ratingMax: 50, currentRating: 50, overloadThreshold: 0, equipped: true, status: "active", weight: 0 },
      effects: [], flags: { [NS]: { psyField: key, [SHIELD_ONLY_VS_DAEMONS_FLAG]: true } } }];
    case "vigilance": return [trait(key, "Vigilance / Бдительность", "+1 Реакция в Раунд: потратить самому или предупредить союзника в ауре (кнопка карточки силы).", { changes: [add("system.reactions.max", 1)] })];
    case "blizzard": return [trait(key, "Blizzard / Метель", "−20 на физические действия, требующие распознавания цели; обзор не дальше 2 м.", { mods: autoMods(["attack"], -20, "Метель") })];
    case "landquake": return [trait(key, "Landquake / Сотрясение", "Землетрясение: −20 на Физические действия; земля и камень — Трудный Ландшафт −40 при любом Движении.", { mods: autoMods(PHYSICAL, -20, "Сотрясение") })];
    case "loomAflame": return [trait(key, "Loom Aflame / Веретено в Огне", "Переброс успешных тестов против E(Fl) атак, свойства Flame и тушения; переброс Провалов на поджог.")];
    case "gravityField": return self
      ? [trait(key, "Flyer / Летун (X)", `Гравитационное Поле: летает со SPD ${wb}, пока внутри.`, { extra: { hasRating: true, rating: wb } })]
      : [trait(key, "Weightless / Невесомость", "Завис: −20 на тесты координации; оружие с отдачей — −40 (галочка окна атаки).", { mods: [
        ...autoMods(["attack", "basedon:ag", "basedon:ws", "basedon:bs"], -20, "Невесомость"),
        { target: "weapon:ranged", value: -20, label: "Невесомость: оружие с отдачей (ещё −20)", auto: false }] })];
    case "darkness": return [trait(key, "Darkness / Во Тьме", [self ? "Псайкер видит сквозь свою тьму." : "Непроглядная тьма: ни Dark Sight, ни визоры не помогают; лазерные атаки гаснут.",
      pr >= 2 ? "Звуки глушатся: речь — Awareness −20, выстрелы как с глушителем." : "", pr >= 4 ? "Нечем дышать без герметичной брони или ребризера." : "",
      pr >= 6 ? "Вокс и Ноосфера подавлены." : "", pr >= 7 ? "Телепатия через облако не действует." : ""].filter(Boolean).join(" "))];
    case "warpVortex": return [trait(key, "Warp Vortex / Варп-Вихрь", "Двигаться прочь от центра — сначала A+0, при провале удаляться нельзя.")];
    case "chronosphere": return [trait(key, "Chronosphere / В Хроносфере", `Отрезан от мира на Раунд; внутри проходит ${1 + pr} Раундов.`)];
    default: return [];
  }
}

/** Правила выданных полями Черт (источник правил rules/sources.mjs). */
export function psyFieldRules(items) {
  const out = [];
  for (const i of items ?? []) {
    const f = i?.flags?.[NS];
    if (!Array.isArray(f?.psyFieldMods)) continue;
    f.psyFieldMods.forEach((m, k) => out.push({ id: `psyfield.${f.psyField}.${k}`.toLowerCase(), label: m.label, when: {},
      effects: [{ kind: "rollBonus", target: m.target, value: n(m.value), ...(m.auto ? { auto: true } : {}) }] }));
  }
  return out;
}

/** Стоит ли в поле с этим ключом. */
export const inPsyField = (actor, key) => [...(actor?.items ?? [])].some(i => i?.flags?.[NS]?.psyField === key);

/** Веретено в Огне: успешный тест против пламени перебрасывается. */
export const loomRerolls = actor => inPsyField(actor, "loomAflame");

/** Землетрясение под ногами: поправка Трудного Ландшафта. */
export const psyQuakeTerrain = actor => (inPsyField(actor, "landquake") ? -40 : 0);

/** Не задыхается во Тьме (PR 4+): герметичная броня, ребризер, не дышит вовсе. */
export function breathProtected(actor) {
  return actor?.type === "vehicle" || isDaemonActor(actor) || [...(actor?.items ?? [])].some(i =>
    (i?.type === "armor" && i.system?.equipped && (i.system?.properties ?? []).includes("sealed"))
    || (i?.system?.equipped !== false && /rebreather|ребризер/i.test(i?.name ?? ""))
    || (i?.type === "trait" && itemHasName(i, "Machine")));
}

// ── Геометрия ───────────────────────────────────────────────────────────────

/** Точка to, но не дальше limit от from. */
export function clampMove(from, to, limit) {
  const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy);
  if (d <= limit || !d) return { x: to.x, y: to.y };
  return { x: from.x + dx * limit / d, y: from.y + dy * limit / d };
}

/** Расстояние точки до отрезка. */
export function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Затягивание к центру на step: новая точка; inside — дотянуло до центра. */
export function pullTo(p, c, step, reach = 0.5) {
  const d = Math.hypot(c.x - p.x, c.y - p.y), left = Math.max(0, d - step), k = d ? (d - left) / d : 0;
  return { x: p.x + (c.x - p.x) * k, y: p.y + (c.y - p.y) * k, inside: left <= reach };
}
