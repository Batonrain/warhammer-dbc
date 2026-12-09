/**
 * РУЧНЫЕ ЩИТЫ (корбук стр. 215).
 *
 * Щит — это рукопашное оружие со свойством Defensive, которое ДОПОЛНИТЕЛЬНО
 * даёт AP на прикрываемые им зоны. В данных это поля `system.shieldAP` и
 * `system.shieldZones` (см. билдер M() в aeldari-weapons.mjs).
 *
 * Запись зон из книги: «Т+Р1+Р2+Н1+Н2+(Г)»
 *   Г  — голова          Т — торс
 *   Р1 — рука со щитом   Р2 — вторая рука
 *   Н1/Н2 — ноги
 * В скобках — зона прикрывается лишь ЧАСТИЧНО: чтобы её защитить, нужно
 * пригнуться/поднять щит, поэтому такие зоны включаются только по явному
 * выбору игрока (флаг `shieldRaised` на предмете), а не постоянно.
 * Косая черта «(Г)/(Н1+Н2)» — «или то, или другое» (Каплевидный щит).
 *
 * Сторона щита (какая рука «Р1») берётся из флага руки, куда он взят; если
 * неизвестна — считаем левую (щит обычно в неосновной руке).
 */

import { getHeldHand } from "../rules/hands.mjs";
import { weaponDemonW } from "../rules/demonic-dominion.mjs";
import { resolveWeaponProps, aggregateAuto } from "./weapon-properties.mjs";
import { modWornRequirementMet } from "./weapon-mods.mjs";
import { itemHasName } from "../rules/predicates.mjs";
import { shieldModsOn, shieldApDelta, shieldFolded, paviseDeployed, shieldBlastMult, shieldArmKey, reactivePlateOn } from "../rules/shield-mods.mjs";

// Ключи локаций брони системы.
const LOC = {
  head: "head", body: "body",
  leftArm: "leftArm", rightArm: "rightArm",
  leftLeg: "leftLeg", rightLeg: "rightLeg"
};

/** Все зоны — для «Всё тело» (Эльдарский Силовой Щит). */
const ALL_LOCS = Object.values(LOC);

/**
 * Разбирает строку зон в списки локаций.
 * @param {string} zones строка вида «Т+Р1+Р2+Н1+Н2+(Г)»
 * @param {"left"|"right"} shieldHand рука, в которой щит (для Р1/Р2)
 * @returns {{full:string[], partial:string[], variants:string[][]}}
 *   full — прикрыто всегда, partial — только при поднятом щите,
 *   variants — взаимоисключающие наборы («(Г)/(Н1+Н2)»).
 */
export function parseShieldZones(zones, shieldHand = "left") {
  const out = { full: [], partial: [], variants: [] };
  const src = String(zones || "").trim();
  if (!src) return out;

  const armSelf  = shieldHand === "right" ? LOC.rightArm : LOC.leftArm;
  const armOther = shieldHand === "right" ? LOC.leftArm  : LOC.rightArm;
  if (/^вс[её]/i.test(src)) { out.full = [...ALL_LOCS]; return out; }
  // «Как у стандартного» — разбирает shieldZonesOf по форме щита; здесь пусто.
  if (/как у/i.test(src)) return out;

  const tokenToLoc = (t) => {
    const s = t.trim().toUpperCase();
    if (s === "Г") return LOC.head;
    if (s === "Т") return LOC.body;
    if (s === "Р1") return armSelf;
    if (s === "Р2") return armOther;
    if (s === "Н1") return LOC.leftLeg;
    if (s === "Н2") return LOC.rightLeg;
    return null;
  };

  // Вырезаем скобочные группы, попутно ловя «(A)/(B)» как варианты.
  const groups = [];
  const rest = src.replace(/\(([^)]*)\)(\s*\/\s*\((([^)]*))\))?/g, (_m, g1, _alt, g2) => {
    if (g2 != null) groups.push({ variant: [g1, g2] });
    else groups.push({ partial: g1 });
    return " ";
  });

  for (const t of rest.split(/[+\s/]+/)) {
    const l = tokenToLoc(t); if (l) out.full.push(l);
  }
  for (const g of groups) {
    if (g.partial != null) {
      for (const t of g.partial.split(/[+\s]+/)) { const l = tokenToLoc(t); if (l) out.partial.push(l); }
    } else {
      out.variants.push(g.variant.map(v =>
        v.split(/[+\s]+/).map(tokenToLoc).filter(Boolean)));
    }
  }
  // Дедупликация и очистка.
  out.full    = [...new Set(out.full)];
  out.partial = [...new Set(out.partial)].filter(l => !out.full.includes(l));
  return out;
}

/**
 * Зоны стандартных щитов по форме (стр. 215, «Стандартные»). Рунический Щит и
 * Президиум Протектива — Подтип «Любой», Защита «Как у стандартного»: зоны того
 * стандартного щита, форма которого записана в system.shieldForm.
 */
export const STANDARD_SHIELD_ZONES = Object.freeze({
  "Баклер": "", "Тарг": "Р1", "Экю": "Р1+Т+(Г)", "Круглый": "Т+Р1+Р2+(Г)",
  "Каплевидный": "Т+Р1+(Г)/(Н1+Н2)", "Л. Башенный": "Т+Р1+Н1+Н2+(Г+Р2)", "Башенный": "Т+Р1+Р2+Н1+Н2+(Г)"
});

/** Строка зон щита; «Как у стандартного» — по форме (форма «Любой», не выбранная, — зон нет). */
export function shieldZonesOf(item) {
  const z = item?.system?.shieldZones;
  return /как у/i.test(z ?? "") ? STANDARD_SHIELD_ZONES[item.system?.shieldForm] ?? "" : z;
}

/** Является ли предмет ручным щитом с механикой. */
export const isHandShield = (item) =>
  item?.type === "weapon" && item.system?.shieldAP != null;

/**
 * AP щитов по локациям + признак Primitive у ПОБЕДИВШЕГО (максимальный AP)
 * щита этой локации — общее ядро для shieldArmorByLocation (совместимость)
 * и Primitive-брони от щита (core.json, «Типы Рукопашного Оружия»: «Если щит
 * имеет свойство Primitive, АР от него считается примитивной бронёй, кроме
 * как от атак от примитивного стрелкового оружия» — «кроме… стрелкового»
 * разбирает уже потребитель, combat/damage.mjs, здесь только сырой флаг «АР
 * этой локации дал Primitive-щит»).
 * @returns {Object} { head:{ap,primitive}, body:{...}, ... }
 */
export function shieldCoverageByLocation(actor, { daemonOnly = false } = {}) {
  const acc = {
    head: { ap: 0, primitive: false, blastAp: 0 }, body: { ap: 0, primitive: false, blastAp: 0 },
    leftArm: { ap: 0, primitive: false, blastAp: 0 }, rightArm: { ap: 0, primitive: false, blastAp: 0 },
    leftLeg: { ap: 0, primitive: false, blastAp: 0 }, rightLeg: { ap: 0, primitive: false, blastAp: 0 }
  };
  for (const item of actor.items) {
    if (!isHandShield(item) || !item.system.equipped) continue;
    // Демонический Щит (стр. 429): «+W.b демона к АР щита, и его АР работает против варп-оружия».
    const dw = item.system?.daemonWeapon;
    const daemon = !!dw?.bound;
    if (daemonOnly && !daemon) continue;
    // Моды щита (И-10, rules/shield-mods.mjs): Павеза на земле в руке не прикрывает; Складной −1 AP.
    const mods = shieldModsOn(actor, item.id);
    if (paviseDeployed(mods)) continue;
    const ap = (Number(item.system.shieldAP) || 0) + (daemon ? Math.max(0, Number(dw.demonWb) || 0) : 0) + shieldApDelta(mods);
    if (ap <= 0) continue;
    const primitive = !!aggregateAuto(resolveWeaponProps(item)).primitive;
    // Взрывное Экранирование: против шаблона взрыва AP вдвое (combat/damage.mjs читает shieldBlastExtra).
    const blastAp = ap * shieldBlastMult(mods);
    for (const l of shieldLocations(item, mods)) {
      const cur = acc[l];
      if (ap > cur.ap) acc[l] = { ap, primitive, blastAp: Math.max(cur.blastAp, blastAp) };
      else {
        if (ap === cur.ap && primitive) cur.primitive = true;
        cur.blastAp = Math.max(cur.blastAp, blastAp);
      }
    }
  }
  return acc;
}

/** Локации, которые прикрывает экипированный ручной щит (с учётом поднятия; сложенный — только свою руку). */
function shieldLocations(item, mods = shieldModsOn(item?.parent, item?.id)) {
  const hand   = getHeldHand(item) || "left";
  if (shieldFolded(mods)) return [shieldArmKey(hand)];
  const raised = !!item.getFlag?.("warhammer-dbc", "shieldRaised");
  const z = parseShieldZones(shieldZonesOf(item), hand);
  const locs = [...z.full];
  if (raised) {
    locs.push(...z.partial);
    const pick = Number(item.getFlag?.("warhammer-dbc", "shieldVariant") ?? 0);
    for (const v of z.variants) locs.push(...(v[pick] || v[0] || []));
  }
  return locs;
}

/** Подчинён ли демон в оружии (поле «Усмирён» или флаг Подчинения). */
export function daemonWeaponSubdued(item) {
  const dw = item?.system?.daemonWeapon;
  if (!dw?.bound) return false;
  return !!dw.subdued || !!(item.getFlag?.("warhammer-dbc", "weaponDominion") ?? item.flags?.["warhammer-dbc"]?.weaponDominion)?.subdued;
}

/**
 * Реактивная Пластина (мод И-10) на надетом щите, прикрывающем эту локацию, — или null.
 * Павеза на земле не прикрывает как ручной щит — её пластины тоже молчат.
 */
export function reactivePlateCovering(actor, armorKey) {
  for (const item of actor?.items ?? []) {
    if (!isHandShield(item) || !item.system?.equipped) continue;
    const mods = shieldModsOn(actor, item.id);
    if (paviseDeployed(mods) || !shieldLocations(item, mods).includes(armorKey)) continue;
    const plate = reactivePlateOn(actor, item.id);
    if (plate) return plate;
  }
  return null;
}

/**
 * Купол Демонического Щита (стр. 429, 8-core п.2): «Если щит подчинён, он даёт
 * не перегружающийся чародейский щит-купол 1-(10+W демона) от атак с углов,
 * прикрываемых щитом». W демона — rules/demonic-dominion.mjs::weaponDemonW. Углы —
 * локации, которые щит прикрывает. Сильнейший из подходящих.
 * @param {object} actor
 * @param {string} armorKey  локация попадания (head/body/leftArm…)
 * @returns {{item:object, rating:number}|null}
 */
export function daemonShieldDome(actor, armorKey) {
  let best = null;
  for (const item of actor?.items ?? []) {
    if (!isHandShield(item) || !item.system?.equipped || !daemonWeaponSubdued(item)) continue;
    if (!shieldLocations(item).includes(armorKey)) continue;
    const rating = 10 + Math.max(0, weaponDemonW(item.system.daemonWeapon));
    if (!best || rating > best.rating) best = { item, rating };
  }
  return best;
}

/**
 * AP щитов по локациям для актора: берём ЭКИПИРОВАННЫЕ щиты.
 * Не складывается с бронёй, а берётся максимум по каждой локации (щит
 * прикрывает броню, а не суммируется с ней) — как и остальные источники AP.
 * @returns {Object} { head:0, body:0, ... }
 */
export function shieldArmorByLocation(actor) {
  const cov = shieldCoverageByLocation(actor);
  return Object.fromEntries(Object.entries(cov).map(([l, v]) => [l, v.ap]));
}

/**
 * Щит поднят к голове — носитель им себе перекрывает обзор (core.json, «Типы
 * Рукопашного Оружия», разд. «Щит»: «При прикрытии головы щитом, персонаж
 * перекрывает себе обзор»). Только явный подъём (shieldRaised) с головой в
 * скобочной зоне или выбранном варианте; голова в постоянных зонах («Все»,
 * «Г» без скобок) — пассивное покрытие, не слепит (wdbc-t3c3t.1).
 * Автосенсор на щите (мод, «Модификации → Щиты»): пикт-фидер передаёт картинку
 * на Авточувства силовой брони или Бионический Глаз — с ними поднятый щит не слепит
 * (условие — requiresWorn мода, combat/weapon-mods.mjs::modWornRequirementMet).
 */
export const shieldSeesThrough = (actor, shieldId) => shieldModsOn(actor, shieldId)
  .some(m => itemHasName(m, "Auto-sensor") && modWornRequirementMet(actor, m));

export function shieldRaisedToHead(actor) {
  return actor.items.some(item => {
    if (!isHandShield(item) || !item.system.equipped || !(Number(item.system.shieldAP) > 0)) return false;
    if (!item.getFlag?.("warhammer-dbc", "shieldRaised")) return false;
    if (shieldSeesThrough(actor, item.id)) return false;
    const z = parseShieldZones(shieldZonesOf(item), getHeldHand(item) || "left");
    const pick = Number(item.getFlag?.("warhammer-dbc", "shieldVariant") ?? 0);
    return z.partial.includes(LOC.head) || z.variants.some(v => (v[pick] || v[0] || []).includes(LOC.head));
  });
}

/** Человекочитаемая сводка «что прикрывает» — для листа и подсказок. */
export function shieldCoverageLabel(item) {
  if (!isHandShield(item)) return "";
  const hand = getHeldHand(item) || "left";
  const z = parseShieldZones(shieldZonesOf(item), hand);
  const RU = { head: "Голова", body: "Торс", leftArm: "Л.рука", rightArm: "П.рука",
               leftLeg: "Л.нога", rightLeg: "П.нога" };
  const f = z.full.map(l => RU[l]).join(", ");
  const p = z.partial.map(l => RU[l]).join(", ");
  const v = z.variants.map(pair => pair.map(set => set.map(l => RU[l]).join("+")).join(" / ")).join("; ");
  return [f, p ? `частично: ${p}` : "", v ? `на выбор: ${v}` : ""].filter(Boolean).join(" · ");
}
