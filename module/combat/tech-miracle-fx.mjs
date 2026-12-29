// module/combat/tech-miracle-fx.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Разовые эффекты Техночудес после успешной активации (пачка Ж, стр. 376–392):
//  лечение и восстановление ресурсов. Зовёт sheets/tabs/tech.mjs::activateTechMiracle;
//  отдаёт строки для карточки. Чистая часть — techMiracleHeal (тестируется).
//
//   • Санктус Обновление — себе 1 Рана за каждый нечётный Успех (1, 3, 5…);
//   • Просангвина — себе I.b Ран;
//   • Молитва Компенсации — цели с Machine / Mechanicum Implants / Латами
//     Скитарии (или себе) Успехи Ран;
//   • Псалом Чудесного Исцеления — цели (или себе) по Ране за Успех, всего не
//     больше I.b техножреца;
//   • Эликсир Старца Альбуса — вся ⚙;
//   • ЭФМ Стремительность — +1 ОД в этот Ход;
//   • Псалом Дыхания Смерти — Солнечный Конвертер выключается (не даёт ⚡ в начале Хода);
//   • Псалом Недостающей Мозаики — Расклинить оружие цели (или своё).
//  Не сделано (Разобрать): затухающие бонусы Эликсира (+30 I, Unnatural I) и
//  Просангвины (+30 к двум Характеристикам, +2 полудействия); «не повторно до
//  полного лечения» Компенсации и общий потолок с Первой Помощью у Псалма.
// ════════════════════════════════════════════════════════════════════════════

import { itemHasName } from "../rules/predicates.mjs";
import { unjamPatch } from "../rules/rogue-talents.mjs";
import { healActor } from "./heal-target.mjs";
import { esc } from "../helpers/utils.mjs";
import { isEncounterActive } from "./action-economy.mjs";

const NS = "warhammer-dbc";

const MACHINE_NAMES = ["Machine", "Mechanicum Implants", "Skitarii War Plate"];

/** Кто лечится и сколько: { who: "self"|"target", amount, machineOnly } или null — не это чудо. */
export function techMiracleHeal(item, { deg = 1, ib = 0 } = {}) {
  const n = name => itemHasName(item, name);
  const d = Math.max(0, Number(deg) || 0);
  if (n("Sanctus Renewal")) return { who: "self", amount: Math.ceil(d / 2) };
  if (n("Prosanguine")) return { who: "self", amount: Math.max(0, Number(ib) || 0) };
  if (n("Prayer of Compensation")) return { who: "target", amount: d, machineOnly: true };
  if (n("Psalm of Miraculous Healing")) return { who: "target", amount: Math.min(d, Math.max(0, Number(ib) || 0)) };
  return null;
}

const LOC_LABEL = { head: "Голова", body: "Торс", leftArm: "Л.рука", rightArm: "П.рука", leftLeg: "Л.нога", rightLeg: "П.нога" };

/**
 * Псалом Бдительного Ока: «узнаёт текущий и максимальный запас Ран или Структуры
 * одной цели, АР её брони, тип и рейтинг технологичного щита» — строка карточки.
 */
export function vigilantEyeLine(target) {
  if (!target) return "Псалом Бдительного Ока: цель не выбрана — наведите Foundry-таргет.";
  const w = target.system?.wounds ?? {};
  // Итоговый AP брони (тот же, что читает урон, combat/damage.mjs) — не ручное поле system.armor (ревью пачки Ж).
  const ap = Object.entries(target.system?.absorption?.armorOnly ?? {}).filter(([k]) => LOC_LABEL[k])
    .map(([k, v]) => `${LOC_LABEL[k]} ${Number(v) || 0}`).join(", ");
  // Щиты-предметы и встроенные поля имплантов (system.shield.enabled).
  const shields = [...(target.items ?? [])].flatMap(i => {
    if (i?.type === "forcefield" && i.system?.equipped !== false) return [[i.name, i.system]];
    if (i?.type === "implant" && i.system?.shield?.enabled) return [[i.name, i.system.shield]];
    return [];
  }).map(([n, sh]) => `${n} (${sh?.shieldType ?? "?"} ${Number(sh?.currentRating) || 0})`);
  return `Псалом Бдительного Ока — ${target.name}: Раны ${Number(w.value) || 0}/${Number(w.effectiveMax ?? w.max) || 0}; AP: ${ap || "нет"}; щит: ${shields.join(", ") || "нет"}.`;
}

/** Солнечные Конвертеры актора (импланты). */
export function solarConverters(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "implant" && /solar converter|солнечн[а-яё]* конвертер/i.test(String(i.name ?? "")));
}

/** Заклинившее оружие персонажа. */
export function jammedWeapons(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.type === "weapon" && i.system?.jammed);
}

/** Потраченные Реактивные Пластины персонажа (моды щита с system.spent). */
export function spentReactivePlates(actor) {
  return [...(actor?.items ?? [])].filter(i => i?.system?.spent === true && /reactive plate|реактивн/i.test(String(i.name ?? "")));
}

/**
 * Псалом Недостающей Мозаики (core стр. 377), «выберите только одно»: Расклинить оружие, восстановить
 * Аблативную Броню, потраченные Реактивные Пластины или АР, съеденный Corrosive. Починка поломки
 * до 1 смены работы — по тексту чуда (поломки в данных нет).
 */
async function mosaicUnjam(patient) {
  const sys = patient.system ?? {};
  const ablative = sys.ablativeApShield ?? {};
  const corroded = Object.values(sys.armorCorrosion ?? {}).some(v => Number(v) > 0);
  const plates = spentReactivePlates(patient);
  const options = [
    ...jammedWeapons(patient).map(w => ({ value: `jam:${w.id}`, label: `Расклинить: ${esc(w.name)}` })),
    ...((Number(ablative.value) || 0) < (Number(ablative.max) || 0) ? [{ value: "ablative", label: `Аблативная Броня: ${Number(ablative.value) || 0} → ${Number(ablative.max) || 0}` }] : []),
    ...(plates.length ? [{ value: "plates", label: `Реактивные Пластины: вернуть ${plates.length}` }] : []),
    ...(corroded ? [{ value: "corrosion", label: "АР брони, съеденный Corrosive — восстановить" }] : [])
  ];
  const repair = "Починка поломки брони или оружия (до 1 смены работы) — по тексту чуда.";
  if (!options.length) return `${esc(patient.name)}: чинить нечего (нет заклинившего оружия, пустой Аблативной Брони, пластин и разъеденного АР). ${repair}`;
  if (patient.isOwner === false) return `${esc(patient.name)}: снаряжение чужое — применить Мозаику может владелец или МИ. ${repair}`;
  // Книга: «выберите только одно»; спрашиваем всегда (ревью пачки Ж п.4).
  const pick = await foundry.applications.api.DialogV2.wait({
    window: { title: "Псалом Недостающей Мозаики" },
    content: `<p>Что делает Мозаика (только одно):</p><select name="w">${options.map(o => `<option value="${o.value}">${o.label}</option>`).join("")}<option value="other">Другое — починка поломки (вручную)</option></select>`,
    buttons: [{ action: "ok", label: "Выбрать", default: true, callback: (_e, b) => b.form.querySelector('[name="w"]')?.value },
      { action: "cancel", label: "Отмена", callback: () => null }],
    rejectClose: false
  });
  if (pick === "ablative") {
    await patient.update({ "system.ablativeApShield.value": Number(ablative.max) || 0 });
    return `${esc(patient.name)}: Аблативная Броня восстановлена до ${Number(ablative.max) || 0}.`;
  }
  if (pick === "plates") {
    await patient.updateEmbeddedDocuments("Item", plates.map(p => ({ _id: p.id, "system.spent": false })));
    return `${esc(patient.name)}: Реактивные Пластины восстановлены (${plates.length}).`;
  }
  if (pick === "corrosion") {
    await patient.update(Object.fromEntries(Object.keys(sys.armorCorrosion).map(k => [`system.armorCorrosion.${k}`, 0])));
    return `${esc(patient.name)}: АР брони, съеденный Corrosive, восстановлен.`;
  }
  const weapon = String(pick ?? "").startsWith("jam:") ? patient.items.get(pick.slice(4)) : null;
  if (!weapon) return `${esc(patient.name)}: ${pick === "other" ? "выбрана починка поломки" : "Мозаика отменена"}. ${repair}`;
  await weapon.update({ ...unjamPatch(weapon), ...(weapon.flags?.["warhammer-dbc"]?.sabotageKnife ? { "flags.warhammer-dbc.-=sabotageKnife": null } : {}) });
  return `${esc(patient.name)}: «${esc(weapon.name)}» Расклинено.`;
}

// Эликсир Старца Альбуса (core стр. 380): +30 к I и Unnatural I (6); в начале каждого Хода
// бонус −5, рейтинг −1 — через 6 Ходов эффект кончается. Шаг убывания — во флаге эффекта.
// shortcut: «не складывается с Кортикальным Имплантом» не проверяется — МИ снимает лишнее вручную.
const ALBUS_KEY = "albusElixir";
const albusChanges = step => [
  { key: "system.characteristics.int.totalFx", type: "add", value: 30 - 5 * step, phase: "initial", priority: 0 },
  { key: "system.characteristics.int.bonusFx", type: "add", value: 6 - step, phase: "initial", priority: 0 }
];
const albusEffect = actor => [...(actor?.effects ?? [])].find(e => e.getFlag?.(NS, ALBUS_KEY) != null) ?? null;

async function grantAlbusElixir(actor) {
  const old = albusEffect(actor);
  if (old) await actor.deleteEmbeddedDocuments("ActiveEffect", [old.id]);
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: "Эликсир Старца Альбуса: +30 I, Unnatural I (6)", img: "icons/svg/pill.svg",
    system: { changes: albusChanges(0) }, flags: { [NS]: { [ALBUS_KEY]: 0 } },
    // Вне боя Ходов нет, и слабеть Эликсиру не от чего: шесть Ходов — 30 секунд по Календарю.
    ...(isEncounterActive() ? {} : { duration: { value: 30, units: "seconds" } })
  }]);
}

/** Бой кончился: Ходов больше не будет — Эликсир спадает у всех участников. */
export async function clearAlbusElixirOnCombatEnd(combat) {
  for (const actor of new Set([...(combat?.combatants ?? [])].map(c => c.actor).filter(Boolean))) {
    const effect = albusEffect(actor);
    if (effect) await actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
  }
}

/** Начало Хода носителя: Эликсир слабеет на шаг (I −5, Unnatural I −1), на шестом — снят. */
export async function albusElixirTurnStart(actor) {
  const effect = albusEffect(actor);
  if (!effect) return;
  const step = (Number(effect.getFlag(NS, ALBUS_KEY)) || 0) + 1;
  if (step >= 6) return actor.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
  await actor.updateEmbeddedDocuments("ActiveEffect", [{ _id: effect.id, "system.changes": albusChanges(step),
    name: `Эликсир Старца Альбуса: +${30 - 5 * step} I, Unnatural I (${6 - step})`, [`flags.${NS}.${ALBUS_KEY}`]: step }]);
}

/** Может ли цель получить Молитву Компенсации. */
export function isCompensationTarget(actor) {
  return [...(actor?.items ?? [])].some(i => MACHINE_NAMES.some(nm => itemHasName(i, nm)));
}

/**
 * Применить разовый эффект. targets — актёры из Foundry-таргета.
 * @returns {Promise<string[]>} строки карточки
 */
export async function applyTechMiracleFx(actor, item, { deg = 1, ib = 0, targets = [] } = {}) {
  const lines = [];
  if (itemHasName(item, "Elixir of Elder Albus")) {
    const cog = actor.system?.cognition ?? {};
    await actor.update({ "system.cognition.value": Number(cog.max) || 0 });
    await grantAlbusElixir(actor);
    lines.push(`Эликсир Старца Альбуса: Когниция восстановлена до ${Number(cog.max) || 0} ⚙; +30 I и Unnatural I (6) уже в листе, каждый Ход −5 и −1.`);
  }
  // ЭФМ Стремительность: +1 полудействие (1 ОД) в этот Ход; можно активировать несколько раз.
  if (itemHasName(item, "EFM Celerity")) {
    const ap = actor.system?.actionPoints ?? {};
    await actor.update({ "system.actionPoints.value": (Number(ap.value) || 0) + 1 });
    // «…даже если он уже совершал атаки в Ход» — лишняя Атака сверх лимита (combat/attack-limit.mjs).
    await actor.setFlag("warhammer-dbc", "celerityAttacks", (Number(actor.getFlag?.("warhammer-dbc", "celerityAttacks")) || 0) + 1);
    lines.push("ЭФМ Стремительность: +1 ОД (полудействие) и +1 Атака в этот Ход — только на движение, физическую рукопашную или метательную атаку, даже после атак в этот Ход. Не потратили — Реакция на физическое действие (вручную).");
  }
  // Ксанитские Врата (стр. 391): высвободить запертый ритуал призыва (apps/delayed-summon.mjs).
  if (itemHasName(item, "Xanite Gate")) lines.push(await (await import("../apps/delayed-summon.mjs")).releaseXanite(actor, item));
  if (itemHasName(item, "Psalm of the Vigilant Eye")) lines.push(esc(vigilantEyeLine(targets[0] ?? null)));
  // Псалом Дыхания Смерти: «Солнечный Конвертер отключается и не восстанавливает ⚡ в начале
  // следующего Хода» — тумблер энергосистемы (флаг techActive), включить обратно — на листе.
  if (itemHasName(item, "Psalm of the Death's Breath")) {
    const conv = solarConverters(actor).filter(i => i.getFlag?.("warhammer-dbc", "techActive"));
    for (const c of conv) await c.setFlag("warhammer-dbc", "techActive", false);
    lines.push(conv.length ? "Солнечный Конвертер выключен: в начале следующего Хода ⚡ не восстановит. Включить снова — тумблером на вкладке ТЕХ." : "Солнечный Конвертер и так не активен.");
  }
  // Псалом Недостающей Мозаики: из вариантов книги система умеет Расклинить оружие.
  if (itemHasName(item, "Psalm of the Missing Mosaic")) lines.push(await mosaicUnjam(targets[0] ?? actor));
  const heal = techMiracleHeal(item, { deg, ib });
  if (!heal || heal.amount <= 0) return lines;
  const patient = heal.who === "self" ? actor : (targets[0] ?? actor);
  if (heal.machineOnly && !isCompensationTarget(patient)) {
    lines.push(`${esc(patient.name)}: нет Machine, Mechanicum Implants или Лат Скитарии — Молитва Компенсации не действует.`);
    return lines;
  }
  // Чужая цель (сопартиец, сервитор ГМа) — лечение пишет ГМ (gm-relay, op techHeal).
  if (patient.isOwner === false && !globalThis.game?.user?.isGM) {
    const { writeToTarget } = await import("./gm-relay.mjs");
    const sent = await writeToTarget(patient, { kind: "techHeal", amount: Math.min(20, Math.floor(heal.amount)) }, actor);
    lines.push(sent ? `${esc(patient.name)}: восстановление ${heal.amount} Ран — передано МИ.` : `${esc(patient.name)}: лечить некому — МИ нет в игре.`);
    return lines;
  }
  const res = await healActor(patient, heal.amount, { healer: actor });
  lines.push(`${esc(patient.name)}: восстановлено Ран ${res.applied} из ${heal.amount}.${res.pariahNote ? ` ${res.pariahNote}` : ""}`);
  return lines;
}
