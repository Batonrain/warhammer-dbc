// module/rules/psy-tails.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Хвосты» психосил с профилем атаки (core стр. 289, 311, 341, 351 — раздел
//  «Психосилы»): то, что профиль в цифрах не выражает. Одна таблица «сила →
//  что делает её хвост», чистые функции; Foundry-обвязка — combat/psy-tails.mjs.
//
//  Как едет: карточка манифестации (sheets/tabs/psychic.mjs) знает ключ хвоста
//  (psyTailOf) и кладёт его на кнопку урона (data-psy-tail) вместе с эPR и
//  Успехами; combat/damage.mjs спрашивает psyTailHit ДО поглощения и
//  combat/psy-tails.mjs::psyTailAfterDamage — после Ран.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "./predicates.mjs";
import { actorPatronKey } from "./talent-targets.mjs";
import { isChaosAligned } from "./daemon-bane-mods.mjs";
import { isLoyalist } from "./icon-of-blasphemy.mjs";
import { isMachineTrait } from "./flesh-is-weak.mjs";

/** Английское имя силы → ключ хвоста. */
export const PSY_TAILS = Object.freeze({
  "Rain of Foulness": "rainOfFoulness",
  "Hellshriek": "hellshriek",
  "Mindscourge": "mindscourge",
  "Storm of Change": "stormOfChange",
  "Primordial Annihilation": "primordialAnnihilation",
  "Infernal Gaze": "infernalGaze",
  "Cleansing Flame": "cleansingFlame",
  "Purge Soul": "purgeSoul",
  "Eruption": "eruption",
  "Infernal Claws": "infernalClaws",
  "Wind of Chaos": "windOfChaos",
  "Foul Cage": "foulCage",
  "Smite": "smite",
  "Impale": "impale",
  "Rockmaw": "rockmaw",
  "Boreas": "boreas",
  "Cocytus": "cocytus",
  "Heroic Smite": "heroicSmite",
  "Psychic Scourge": "psychicScourge",
  "Wrath of Ages": "wrathOfAges",
  "Blood Shards": "bloodShards",
  "Graveyard": "graveyard",
  "Abyss": "abyss",
  "Darkness Within": "darknessWithin",
  "Electrosurge": "electrosurge",
  "Lightning Bolt": "lightningBolt",
  "Thundergod": "thundergod",
  "Life Leech": "lifeLeech",
  "Corona": "corona",
  "Weight of the World": "weightOfTheWorld",
  "Battering Ram": "batteringRam",
  "Eye of the Storm": "eyeOfTheStorm",
  "Banshee Howl": "bansheeHowl",
  "Mind Sliver": "mindSliver",
  "Psychic Scream": "psychicScream",
  "Neural Storm": "neuralStorm",
  "Choir of Poxes": "choirOfPoxes",
  "Corpse Burst": "corpseBurst",
  "Nurgle's Rot": "nurglesRot",
  "Gift of Chaos": "giftOfChaos",
  "Spontaneous Combustion": "combustion",
  "Deathgrip": "deathgrip",
  "Insanity": "insanity",
  "Ballista": "ballista",
  "Jump": "jump",
  "Flame Eater": "flameEater",
  "Electrodrain": "electrodrain",
  "Flash": "flash",
  "Banishment": "banishment",
  "Sun God": "sunGod",
  "Demolition": "demolition",
  "Sunburst": "sunburst",
  "Shockwave": "shockwave"
});

/** Ключ хвоста психосилы или пустая строка. */
export function psyTailOf(item) {
  if (item?.type !== "psychicPower") return "";
  for (const [name, key] of Object.entries(PSY_TAILS)) if (itemHasName(item, name)) return key;
  return "";
}

const n = v => Number(v) || 0;

// ── До манифестации ─────────────────────────────────────────────────────────

/** Силы, требующие уже поддерживать другую («на себе»). */
export const PSY_NEEDS_SUSTAINED = Object.freeze({ sunGod: "Fiery Form", flameEater: "Fiery Form" });
/** Раунд последней манифестации Изгнания. */
export const BANISHMENT_FLAG = "banishmentRound";

/** Причина, по которой силу сейчас не манифестировать, или "". */
export function psyTailGate(key, actor, item, combat = null) {
  const need = PSY_NEEDS_SUSTAINED[key];
  if (need && !(actor?.items ?? []).some(i => i?.type === "psychicPower" && i.system?.isSustained && itemHasName(i, need))) {
    return "нужно поддерживать на себе Огненную Форму.";
  }
  if (key === "banishment" && combat?.started) {
    const m = item?.flags?.["warhammer-dbc"]?.[BANISHMENT_FLAG];
    if (m?.combatId === combat.id && m.round === combat.round) return "Изгнание — не более одного раза в Раунд.";
  }
  return "";
}

/** Урон наносится не сразу по психотесту: аура, стоящая зона или проигранный целью встречный тест. */
export const PSY_INDIRECT_DAMAGE = Object.freeze(["foulCage", "eyeOfTheStorm", "nurglesRot", "choirOfPoxes", "giftOfChaos", "combustion"]);
/** Карточка показывает свойства попадания, хотя тип силы — не атака. */
export const PSY_HIT_EFFECTS = Object.freeze(["flash"]);

/** Смертельная Хватка: бонус к психотесту = уровень продвижения Medicae. */
export function deathgripBonus(actor, ranks) {
  return Math.max(0, n(ranks?.[actor?.system?.skills?.medicae?.rank]?.bonus));
}
/** Режимы Смертельной Хватки. inside — видит внутренности (+1d10). */
export const DEATHGRIP_MODES = Object.freeze([
  { value: "", label: "Урон" },
  { value: "inside", label: "Урон, видит внутренности (+1d10)" },
  { value: "half", label: "Урон, физиология незнакома (половина)" },
  { value: "insideHalf", label: "Незнакомая физиология, видит внутренности (половина от +1d10)" },
  { value: "fatigue", label: "Без урона: Shocking и 1 Усталости за каждые 3 урона" },
  { value: "insideFatigue", label: "Без урона, видит внутренности (+1d10): Shocking и Усталость" }
]);

/** Глухой, нурглит, сам псайкер, мертвец — Хор Хворей не действует; слышащий лучше других — −10. */
export function choirTarget(actor) {
  if (!actor || actor.flags?.["warhammer-dbc"]?.deceased) return null;
  if (actorPatronKey(actor) === "nurgle" || actor.system?.conditions?.deafened) return null;
  const keen = (actor.items ?? []).some(i => i?.type === "talent" && itemHasName(i, "Heightened Senses")
    && /hearing|слух|\ball\b|все/i.test(`${i.system?.specialization ?? ""} ${i.name}`));
  return { mod: keen ? -10 : 0 };
}

/** «За каждый нечётный Успех»: 1-й, 3-й, 5-й… */
export const oddSuccesses = margin => Math.ceil(Math.max(0, n(margin)) / 2);

/** Взрыв тела от Самовозгорания. */
export function combustionBlast(target) {
  const wb = n(target?.system?.characteristics?.wp?.bonus);
  const pr = (target?.items ?? []).some(i => i?.type === "psychicPower") ? n(target?.system?.psyker?.rating) : 0;
  return { size: wb + pr };
}

/** Безумие: 1d5. */
export const INSANITY_TABLE = Object.freeze([
  { key: "rage", label: "Ярость", text: "Впадает в Ярость (Талантами группы Берсерк не меняется): все вокруг — враги." },
  { key: "apathy", label: "Апатия", text: "Не совершает Атак; больше одного полудействия в Ход — только чтобы спасти свою жизнь." },
  { key: "greed", label: "Жажда обладания", text: "Тратит все действия, чтобы заполучить случайный предмет в поле зрения (выбирает ГМ), затем — чтобы защитить добычу." },
  { key: "hunger", label: "Голод", text: "Тратит все действия на то, чтобы есть или добыть еду." },
  { key: "lust", label: "Похоть", text: "Тратит все действия, чтобы удовлетворить похоть с самым привлекательным персонажем в поле зрения." }
]);

/** Прыжок: метры в длину и высоту. */
export const jumpMeters = pr => ({ length: 3 * n(pr), height: 1.5 * n(pr) });

/** Психосилы Биоэлектричества (Биомантия) — их развеивает Электропоглощение. */
export const BIOELECTRIC_POWERS = Object.freeze(["Electric Arc", "Lightning Rod", "Neural Storm", "Static Charge"]);
export const isBioelectric = item => item?.type === "psychicPower" && BIOELECTRIC_POWERS.some(x => itemHasName(item, x));
/** Метка «игнорирует штраф к тPR от поддержания Фульминации» (срок — как у rules/ammo-hit.mjs::markActive). */
export const FULMINATION_FREE_FLAG = "fulminationFree";
/** Сколько тPR съедает поддержание Фульминации. */
export function fulminationSustain(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "psychicPower" && i.system?.isSustained && i.system?.discipline === "fulmination")
    .reduce((s, i) => s + (i.system?.sustainCost ?? 1), 0);
}

/** Герметичная надетая броня (та же проверка, что у предиката wearsSealedArmour). */
const sealedArmour = actor => (actor?.items ?? []).some(i => i?.type === "armor" && i.system?.equipped && (i.system?.properties ?? []).includes("sealed"));
const isDaemonic = actor => actor?.type === "daemon" || actor?.type === "demonPrince"
  || (actor?.items ?? []).some(i => i?.type === "trait" && itemHasName(i, "Daemonic"));
/** Не органика: техника или машина. */
export const isInorganic = actor => actor?.type === "vehicle" || (actor?.items ?? []).some(isMachineTrait);
/** Порча цели: значение и бонус. */
export const corruptionOf = actor => n(actor?.system?.corruption?.value);
const corBonusOf = actor => actor?.system?.corruptionBonus != null ? n(actor.system.corruptionBonus) : Math.floor(corruptionOf(actor) / 10);

// ── До броска урона ─────────────────────────────────────────────────────────

/** Феномен вместо обычного правила: "only99" | "doublePeril" | "". */
export function psyTailPhenomena(key, mode) {
  if (key === "smite" && mode === "normal") return "only99";
  if (key === "primordialAnnihilation") return "doublePeril";
  return "";
}

/** Вид урона Ветра Хаоса: тип выбирается один раз при взятии. */
export const WIND_OF_CHAOS_TYPES = Object.freeze(["impact", "rending", "energy"]);
/** Свойство Покровителя у Ветра Хаоса. */
const WIND_OF_CHAOS_PATRON = Object.freeze({
  slaanesh: { key: "shocking" }, nurgle: { key: "toxic", rating: 0 }, tzeentch: { key: "flame" }
});

/** Профиль Вытягивания Жизни по состоянию САМОГО псайкера: { damage, heal, label }. */
export function lifeLeechProfile(state) {
  return {
    // ключи — displayKey rules/wound-tier.mjs::woundLevel
    light:    { damage: "1d10+PR",   heal: "2",     label: "Легко ранен" },
    heavy:    { damage: "2d10+PR",   heal: "1d5+1", label: "Тяжело ранен" },
    dying:    { damage: "2d10+2*PR", heal: "2d5+1", label: "Критически ранен" }
  }[state] ?? { damage: "1d5+ceil(PR/2)", heal: "", label: "Здоров" };
}

/**
 * Сырые свойства атаки с поправкой хвоста (до resolveWeaponPropsList).
 * @param {object} ctx { patron, target, caster }
 */
export function psyTailRawProps(key, props, { patron = "", target = null, caster = null } = {}) {
  const list = [...(props ?? [])];
  if (key === "windOfChaos" && WIND_OF_CHAOS_PATRON[patron]) list.push({ ...WIND_OF_CHAOS_PATRON[patron] });
  if (key === "heroicSmite" && heroicSmiteFoe(caster, target)) {
    return list.map(p => p?.key === "extreme" ? { ...p, rating: 6 } : p);
  }
  return list;
}

/** Героическое Сокрушение: Лоялист против Хаосита или наоборот. */
export function heroicSmiteFoe(caster, target) {
  if (!caster || !target) return false;
  const chaos = a => isChaosAligned(a) || a?.type === "daemon" || a?.type === "demonPrince";
  return (isLoyalist(caster) && chaos(target)) || (chaos(caster) && isLoyalist(target));
}

/** Штраф к тесту против Shocking у этой силы (0 — нет): −5×PR у воплей. */
export function psyTailShockingMod(key, pr) {
  return key === "bansheeHowl" || key === "psychicScream" ? -5 * n(pr) : 0;
}

/** Свойство с другим штрафом теста цели (копия, реестр не трогаем). */
export function withTestMod(prop, add) {
  const te = prop?.def?.auto?.targetEffect;
  if (!te || !add) return prop;
  const bump = x => ({ ...x, testMod: n(x.testMod) + add });
  return { ...prop, def: { ...prop.def, auto: { ...prop.def.auto, targetEffect: Array.isArray(te) ? te.map(bump) : bump(te) } } };
}

/** Псевдо-свойства «тест после попадания» — их кнопки строит buildTargetEffectButtons. */
export function psyTailEffectProps(key, props, { pr = 0 } = {}) {
  const mk = (id, label, targetEffect) => ({ key: id, rating: 0, def: { key: id, label, auto: { targetEffect } } });
  if (key === "bloodShards") {
    return [mk("psyBloodShards", "Осколки Крови — Кровотечение (за каждое пробившее попадание)",
      { condition: "bleeding", testChar: "t", testMod: 10, onBreach: true })];
  }
  if (key === "thundergod") {
    const shock = (props ?? []).find(p => p?.def?.key === "shocking");
    const main = shock ? withTestMod(shock, -5 * n(pr)) : null;
    return [
      ...(main ? [{ ...main, def: { ...main.def, label: `${main.def.label} — основная цель (−${5 * n(pr)})` } }] : []),
      mk("psyThundergod", "Громовержец — Оглохнуть", { condition: "deafened", testChar: "per", testMod: 0, levelPerDoP: "odd", rounds: true })
    ];
  }
  return [];
}

/** Молния: на 4+ Успеха — Haywire (3) с готовым результатом «Успехи−2». null — нельзя. */
export function lightningBoltHaywire(deg) {
  return n(deg) >= 4 ? { rating: 3, power: n(deg) - 2 } : null;
}

// ── По цели, до поглощения ──────────────────────────────────────────────────

/** Лишён слуха: Состояние «Оглох» (и постоянная глухота ставит его же). */
const isDeaf = actor => !!actor?.system?.conditions?.deafened;

const uuids = a => [a?.uuid, a?.isToken ? `Actor.${a.token?.actorId}` : ""].filter(Boolean);

/**
 * Что хвост делает с попаданием по этой цели ДО поглощения.
 * @param {string} key
 * @param {Actor} target
 * @param {{rawDamage?:number, corrosiveRating?:number, attackerUuid?:string, psyPr?:number, psyImmune?:string[]}} data
 * @returns {{skip?:string, patch?:object, note?:string}}
 */
export function psyTailHit(key, target, data = {}) {
  const raw = n(data.rawDamage);
  switch (key) {
    case "rainOfFoulness":
      return actorPatronKey(target) === "nurgle" && n(data.corrosiveRating)
        ? { patch: { corrosiveRating: 0 }, note: "Отвратный Дождь: слуга Нургла игнорирует Corrosive." } : {};
    case "hellshriek":
      if (actorPatronKey(target) === "slaanesh") return { skip: "Адский Вопль: слуга Слаанеш игнорирует попадание." };
      return isDeaf(target) ? { skip: "Адский Вопль: цель лишена слуха — попадания нет." } : {};
    case "cleansingFlame": {
      const cor = corruptionOf(target);
      if (cor < 30) return { skip: `Очищающее Пламя: Порча ${cor} (0–29) — попадания нет.` };
      return cor < 60 ? { patch: { rawDamage: Math.ceil(raw / 2) }, note: `Очищающее Пламя: Порча ${cor} (30–59) — половина урона до поглощения.` } : {};
    }
    case "purgeSoul": {
      const cor = corruptionOf(target);
      if (cor < 60) return {};
      const add = 3 * corBonusOf(target);
      return { patch: { rawDamage: raw + add }, note: `Очищение Души: Порча ${cor} — +${add} урона (3×Cor.b).` };
    }
    case "darknessWithin":
      return target?.type === "vehicle" ? { patch: { ignoreCover: true } } : { patch: { ignoreArmour: true, ignoreCover: true }, note: "Внутренняя Тьма: броня и укрытия не действуют." };
    case "corona":
    case "foulCage":
      return uuids(target).some(u => u === data.attackerUuid || (data.psyImmune ?? []).includes(u))
        ? { skip: key === "corona" ? "Корона: псайкер и выбранные им иммунны." : "Проклятая Клеть: псайкера и защищённых союзников не трогает." }
        : (key === "foulCage" && target?.system?.conditions?.helpless ? { skip: "Проклятая Клеть: цель уже связана." } : {});
    case "nurglesRot":
      if (actorPatronKey(target) === "nurgle") return { skip: "Гниль Нургла: слуга Нургла иммунен." };
      return target?.type === "vehicle" ? { skip: "Гниль Нургла: машине болезнь не страшна." }
        : sealedArmour(target) ? {} : { patch: { ignoreArmour: true }, note: "Гниль Нургла: негерметичная броня не спасает." };
    case "banishment":
      return isDaemonic(target) ? {} : { skip: "Изгнание действует только на демонов." };
    case "demolition":
      return target?.type === "vehicle" ? { note: "Снос: только если объект из камня, земли или кристалла." }
        : { skip: "Снос действует только на объекты из камня, земли и кристалла." };
    case "deathgrip":
      if (isInorganic(target)) return { skip: "Смертельная Хватка действует только на органических врагов." };
      return /half/i.test(data.psyFormula || "") ? { patch: { rawDamage: Math.ceil(raw / 2) }, note: "Незнакомая физиология — половина урона." } : {};
    case "electrosurge":
    case "sunburst":
    case "shockwave":
    case "primordialAnnihilation":
      return uuids(target).includes(data.attackerUuid) ? { skip: "Взрыв на самом псайкере — его эта сила не бьёт." } : {};
    default:
      return {};
  }
}

/** Эффект свойства этой силы цели не страшен: строка-причина или "". */
export function psyTailEffectImmune(key, target, propKey) {
  if (key === "cleansingFlame") {
    const cor = corruptionOf(target);
    if (cor < 30) return "Очищающее Пламя: попадания не было";
    if (propKey === "blinding" && cor < 60) return "Очищающее Пламя: тест против Blinding пройден автоматически";
  }
  if (key === "hellshriek" && psyTailHit(key, target).skip) return "Адский Вопль: попадания не было";
  return "";
}

// ── После ───────────────────────────────────────────────────────────────────

/** Осколок Разума: урон поровну в W и I, нечётный — в W. Warp Instability — в Раны. */
export function mindSliverSplit(net) {
  const total = Math.max(0, n(net));
  return { wp: Math.ceil(total / 2), int: Math.floor(total / 2) };
}
export const isWarpUnstable = actor => [...(actor?.items ?? [])].some(i => i?.type === "trait" && itemHasName(i, "Warp Instability"));

/** Порог теста Пронзания: −3×PR+5×Размер. */
export const impaleMod = (pr, size) => -3 * n(pr) + 5 * n(size);

/** Таран: цель 750×PR кг и тяжелее не сбивается и останавливает снаряд. */
export const ramStopsAt = (pr, kg) => n(kg) >= 750 * Math.max(1, n(pr));

/** Ландшафт, который сила оставляет в зоне своего шаблона (0 — не оставляет). */
export function psyTailTerrain(key) {
  return { stormOfChange: -20, weightOfTheWorld: -10, boreas: -10 }[key] ?? 0;
}

/** Метка заблокированной силы (Психический Бич): до какого worldTime. */
export const PSY_BLOCK_FLAG = "psyBlockedUntil";
export function psyBlockedLeft(item, now) {
  const until = n(item?.flags?.["warhammer-dbc"]?.[PSY_BLOCK_FLAG] ?? item?.getFlag?.("warhammer-dbc", PSY_BLOCK_FLAG));
  return until > n(now) ? until - n(now) : 0;
}

// ── Связь с поддержанием: запись на цели, снимается при развеивании ─────────

/** Флаг на цели: [{ itemUuid, casterUuid, kind, name, … }]. */
export const PSY_BOUND_FLAG = "psyBound";
/** Силы, чья Snare держится только поддержанием псайкера. */
export const PSY_BIND_KINDS = Object.freeze({ cocytus: "cocytus", graveyard: "graveyard", foulCage: "foulCage", abyss: "abyss", mindSliver: "mindSliver", rockmaw: "rockmaw" });
/** Путы, из которых можно вырваться только Силой. */
export const PSY_SNARE_S_ONLY = Object.freeze(["cocytus", "rockmaw"]);

export function psyBoundOf(actor) {
  const v = actor?.flags?.["warhammer-dbc"]?.[PSY_BOUND_FLAG];
  return Array.isArray(v) ? v : [];
}

/** Мыслеплеть: метка { rounds, label } на цели. */
export const MINDSCOURGE_FLAG = "mindscourge";
