// module/rules/natural-machine-armour.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Естественная Броня (X) и Машина (X) не складываются (книга, Черта Natural
//  Armour: «Эти АР складываются с АР носимой брони, но не складываются с АР
//  от Трейта Machine»). Обе Черты кладут свой AP эффектом в общий
//  складываемый канал system.armorBonus.<локация>; здесь считается, сколько
//  из этой суммы лишнее — меньшая из двух на каждой локации. Остаётся большая.
//
//  Чистый модуль: читает предметы актора и их эффекты, Foundry не зовёт.
// ════════════════════════════════════════════════════════════════════════════

const LOCS = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];
const NATURAL = /^natural armou?r/i;
const MACHINE = /^machine\b/i;

const englishName = name => String(name ?? "").split("/")[0].trim();

/** AP по локациям, который предметы-Черты с этим именем кладут в system.armorBonus. */
function traitArmorBonus(items, pattern) {
  const out = Object.fromEntries(LOCS.map(k => [k, 0]));
  for (const item of items ?? []) {
    if (item?.type !== "trait" || !pattern.test(englishName(item.name))) continue;
    const effects = item.effects?.contents ?? item.effects ?? [];
    for (const e of effects) {
      if (e?.disabled) continue;
      const changes = e?.system?.changes ?? e?.changes ?? [];
      for (const c of changes) {
        const m = /^system\.armorBonus\.(\w+)$/.exec(String(c?.key ?? ""));
        if (!m || !LOCS.includes(m[1])) continue;
        if (c.type && c.type !== "add" && Number(c.mode ?? 2) !== 2) continue;
        out[m[1]] += Number(c.value) || 0;
      }
    }
  }
  return out;
}

/** Сколько AP снять с локации, чтобы Естественная Броня и Машина не складывались. */
export function naturalMachineOverlap(actor) {
  const items = actor?.items ?? [];
  const nat = traitArmorBonus(items, NATURAL);
  const mach = traitArmorBonus(items, MACHINE);
  return Object.fromEntries(LOCS.map(k => [k, Math.max(0, Math.min(nat[k], mach[k]))]));
}

/**
 * Адский Огонь (болт стр. 205, Экзитус стр. 188): «Против биологических существ
 * игнорирует Трейт Natural Armour». Сколько AP снять с локации: AP Естественной
 * Брони этого места. Биологическое — без Черты Machine: у носителя Машины AP и
 * так не складываются (см. выше), а сам он не «биологическое существо» — 0.
 */
export function naturalArmourIgnoredAt(actor, loc) {
  if (actor?.type === "vehicle") return 0;
  const items = actor?.items ?? [];
  const mach = traitArmorBonus(items, MACHINE);
  if (LOCS.some(k => mach[k] > 0) || [...items].some(i => i?.type === "trait" && MACHINE.test(englishName(i.name)))) return 0;
  return Math.max(0, traitArmorBonus(items, NATURAL)[loc] || 0);
}
