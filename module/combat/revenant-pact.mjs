// module/combat/revenant-pact.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Кнопки Ревенанта (core стр. 160–162; правила — rules/revenant.mjs): Заклятые
//  Враги, Оружие Отмщения, временное Наследие, вселение Духа в оружие, Грозная
//  Форма, Чудесное Спасение за Месть, воплощённый Дух, финальная Стадия.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";
import { spendResource, gainResource } from "../apps/resource-pools.mjs";
import { activateItemUntil } from "../apps/item-activation.mjs";
import { activationState } from "../rules/item-activation.mjs";
import { isThrottleReady, markThrottleUsed } from "../rules/cooldown.mjs";
import { replaceAblativeContribution } from "../rules/wounds.mjs";
import { writeToTarget } from "./gm-relay.mjs";
import { inPariahVoid } from "../rules/null-zones.mjs";
import { FATE_SAVE_FAILED_FLAG } from "../rules/death-save.mjs";
import { weaponHandsRequired } from "../rules/hands.mjs";
import { propsAfterLegacy, legacyMutationGrants } from "../rules/legacy-weapon.mjs";
import { DEMON_WEAPON_TABLES, DW_GODS_MAP, demonWeaponProps } from "../constants/demon-weapon.mjs";
import { chooseOne, infoCard, rollSkillCard, targetedActors, actorToken } from "./astartes-elite-ui.mjs";
import {
  VENGEANCE_POOL, SWORN_ENEMIES_FLAG, SWORN_MAX, VENGEANCE_WEAPON_FLAG, SPIRIT_WEAPON_FLAG, SPIRIT_LEGACY_FLAG,
  DREAD_ABLATIVE_FLAG, DREAD_FORM_ABLATIVE, SPIRIT_TABLE, revenantStage, revenantStageItem, swornEnemies, isSwornEnemy,
  swornInCombat, isHatedOrSworn, isVengeanceWeapon, spiritWb
} from "../rules/revenant.mjs";

const NS = "warhammer-dbc";
const line = t => `${t}`;
const combatOf = actor => (game.combat?.started && game.combat.combatants?.some?.(c => c.actor?.uuid === actor.uuid)) ? game.combat : null;
const warn = t => ui.notifications.warn(`⚠️ ${t}`) && t;

/** Отметить/снять выбранную цель Заклятым Врагом (не больше 8). */
export async function useSwornEnemy(actor) {
  const target = targetedActors()[0];
  const list = swornEnemies(actor);
  if (!target) return warn(`Заклятые Враги: ${list.map(e => e.name).join(", ") || "никого"}. Чтобы отметить или снять — выделите цель (T).`);
  const has = list.some(e => e.uuid === target.uuid);
  if (!has && list.length >= SWORN_MAX) return warn(`Заклятых Врагов не больше ${SWORN_MAX}.`);
  const next = has ? list.filter(e => e.uuid !== target.uuid) : [...list, { uuid: target.uuid, name: target.name }];
  await actor.setFlag(NS, SWORN_ENEMIES_FLAG, next);
  await infoCard(actor, "🩸", "Заклятые Враги", [line(`${esc(target.name)} — ${has ? "снят(а)" : "Заклятый Враг"}. Список: ${next.map(e => esc(e.name)).join(", ") || "пусто"}.`)]);
  return undefined;
}

const weaponsOf = actor => [...(actor.items ?? [])].filter(i => i.type === "weapon");
const pickWeapon = async (actor, title, list = weaponsOf(actor)) => {
  const pick = await chooseOne(title, list.map(w => ({ id: w.id, label: `${w.name}${isVengeanceWeapon(w) ? " (Оружие Отмщения)" : ""}` })));
  return pick ? list.find(w => w.id === pick.id) : null;
};

/** Назначить Оружие Отмщения. */
export async function useVengeanceWeapon(actor) {
  const w = await pickWeapon(actor, "Оружие Отмщения");
  if (!w) return "отмена";
  const on = !isVengeanceWeapon(w);
  if (on) await w.setFlag(NS, VENGEANCE_WEAPON_FLAG, true);
  else await w.unsetFlag(NS, VENGEANCE_WEAPON_FLAG);
  await infoCard(actor, "🗡", "Оружие Отмщения", [line(`«${esc(w.name)}» — ${on
    ? "Оружие Отмщения: +10 к атакам, владение без Талантов, двойная Ненависть (и в стрельбе), +30 к Расклину"
    : "больше не Оружие Отмщения"}.`)]);
  return undefined;
}

/** Оружие — Оружием Наследия до конца боя/сцены: Наследие Гнева и Мутации на выбор. */
export async function useSpiritLegacy(actor) {
  const list = weaponsOf(actor).filter(w => !w.system?.legacy?.active);
  if (!list.length) return warn("Нет оружия, которое ещё не Наследие.");
  const weapon = await pickWeapon(actor, "Мстительный Дух: Оружие Наследия", list);
  if (!weapon) return "отмена";
  const { LEGACY_CHARACTERS, CHARACTER_ORDER, LEGACY_HISTORIES } = await import("../constants/legacy-weapon.mjs");
  const char = await chooseOne("Характер оружия", CHARACTER_ORDER.map(k => ({ id: k, label: LEGACY_CHARACTERS[k].label })));
  if (!char) return "отмена";
  const count = SPIRIT_TABLE.mutations[revenantStage(actor)];
  const picked = [];
  for (let i = 0; i < count; i++) {
    const left = LEGACY_CHARACTERS[char.id].entries.filter(e => !picked.includes(e));
    const pick = await chooseOne(`Мутация ${i + 1} из ${count}`, left.map(e => ({ id: e.name, label: e.name })));
    if (!pick) return "отмена";
    picked.push(left.find(e => e.name === pick.id));
  }
  // «Одно оружие или пару одноручных оружий» (core стр. 160).
  const weapons = [weapon];
  const mates = weaponHandsRequired(weapon) === 1 ? list.filter(w => w !== weapon && weaponHandsRequired(w) === 1) : [];
  if (mates.length) {
    const second = await chooseOne("Второе оружие пары", [{ id: "", label: "— без пары —" }, ...mates.map(w => ({ id: w.id, label: w.name }))]);
    if (!second) return "отмена";
    if (second.id) weapons.push(mates.find(w => w.id === second.id));
  }
  const cost = weapons.every(isVengeanceWeapon) ? 1 : 2;
  if (!(await spendResource(actor, VENGEANCE_POOL, cost, { label: "Временное Оружие Наследия" }))) return "нет Мести";
  const { applyLegacy, setHistory, rollMutation } = await import("../apps/legacy-weapon.mjs");
  for (const w of weapons) {
    const pre = foundry.utils.deepClone(w.system?.legacy ?? {});
    await w.setFlag(NS, SPIRIT_LEGACY_FLAG, { combatId: combatOf(actor)?.id ?? "", pre, overSpirit: !!w.getFlag?.(NS, SPIRIT_WEAPON_FLAG) });
    await applyLegacy(w);
    await setHistory(w, LEGACY_HISTORIES.find(h => h.name === "Наследие Гнева")?.roll ?? 2);
    await w.update({ "system.legacy.mutations": [] });
    const penBefore = Number(w.system?.penetration) || 0;
    for (const entry of picked) await rollMutation(w, char.id, { entry });
    const penDelta = (Number(w.system?.penetration) || 0) - penBefore;
    if (penDelta) await w.setFlag(NS, `${SPIRIT_LEGACY_FLAG}.penDelta`, penDelta);
  }
  await infoCard(actor, "🗡", "Мстительный Дух", [line(`«${weapons.map(w => esc(w.name)).join("» и «")}» до конца боя или сцены — Оружие Наследия: Наследие Гнева, ${picked.map(e => esc(e.name)).join(", ")}.`)]);
  return undefined;
}

/** Снять временное Наследие с оружия (профиль и прежняя История — по снимку). */
export async function endSpiritLegacy(weapon) {
  const st = weapon.getFlag?.(NS, SPIRIT_LEGACY_FLAG);
  if (!st) return false;
  const L = weapon.system?.legacy ?? {};
  const pre = st.pre ?? {};
  const dw = weapon.system?.daemonWeapon ?? {};
  const base = L.preProps ?? weapon.system.weaponProps;
  const penDelta = Number(st.penDelta) || 0;
  // Дух вселился ПОВЕРХ Наследия: снимок без Наследия становится его снимком, свойства Духа — заново от него.
  const spiritOnTop = !!weapon.getFlag?.(NS, SPIRIT_WEAPON_FLAG) && !st.overSpirit;
  await weapon.update({
    "system.legacyWeapon": false,
    // Урон Наследие не меняет; Пробитие — лишь прибавка Мутации («Разбивающее»), её и снимаем: снимок спутал бы порядок с Духом.
    ...(penDelta ? { "system.penetration": (Number(weapon.system.penetration) || 0) - penDelta } : {}),
    "system.weaponProps": spiritOnTop ? demonWeaponProps(base, spiritRows(dw), Number(dw.demonWb) || 1) : base,
    ...(spiritOnTop ? { "system.daemonWeapon.preProps": base, "system.daemonWeapon.prePen": (Number(dw.prePen) || 0) - penDelta } : {}),
    "system.quality": L.preQuality || weapon.system.quality,
    "system.legacy.active": false,
    "system.legacy.historyKey": pre.historyKey ?? 0, "system.legacy.historyName": pre.historyName ?? "",
    "system.legacy.historyText": pre.historyText ?? "", "system.legacy.character": pre.character ?? "",
    "system.legacy.mutations": pre.mutations ?? []
  });
  await weapon.unsetFlag(NS, SPIRIT_LEGACY_FLAG);
  return true;
}

/** Конец боя: временное Наследие и воплощённый Дух кончаются. */
export async function clearRevenantOnCombatEnd(combat) {
  for (const c of combat?.combatants ?? []) await clearRevenantActor(c?.actor);
}
export async function clearRevenantOnSceneEnd() {
  const seen = new Set();
  const tokenActors = [...(game.scenes ?? [])].flatMap(s => [...(s.tokens?.contents ?? s.tokens ?? [])].map(t => t.actor));
  for (const a of [...(game.actors ?? []), ...tokenActors]) {
    if (!a || seen.has(a.uuid)) continue;
    seen.add(a.uuid);
    await clearRevenantActor(a);
  }
}
/** Строки таблиц свойств вселённого Духа (свойство профиля на предмете не хранится). */
const spiritRows = dw => (dw.properties ?? []).map(p => DEMON_WEAPON_TABLES[p.god]?.find(r => r.name === p.name)).filter(Boolean);

async function clearRevenantActor(actor) {
  for (const w of weaponsOf(actor ?? {})) if (w.getFlag?.(NS, SPIRIT_LEGACY_FLAG)) await endSpiritLegacy(w);
}

/** Вселить Духа в оружие (первый раз — свободно, дальше Очко Мести) или сменить свойства. */
export async function useSpiritWeapon(actor, { soul = false } = {}) {
  const stage = revenantStage(actor);
  if (stage < 1) return warn("Нужна Стадия Пакта 1.");
  const held = weaponsOf(actor).find(w => w.getFlag?.(NS, SPIRIT_WEAPON_FLAG));
  // «В одно из своих Оружий Возмездия» (core стр. 161).
  const list = weaponsOf(actor).filter(w => w === held || (isVengeanceWeapon(w) && !w.system?.daemonWeapon?.bound));
  if (!list.length) return warn("Дух вселяется в Оружие Отмщения — сначала назначьте его.");
  const weapon = await pickWeapon(actor, held ? "Переселить Духа или сменить свойства (1 Месть)" : "Вселить Мстительного Духа", list);
  if (!weapon) return "отмена";
  const rows = ["khorne", "undivided"].flatMap(god => DEMON_WEAPON_TABLES[god].map(r => ({ ...r, god })));
  const picked = [];
  for (let i = 0; i < SPIRIT_TABLE.props[stage]; i++) {
    const left = rows.filter(r => !picked.some(p => p.name === r.name));
    const pick = await chooseOne("Демоническое свойство", left.map(r => ({ id: r.name, label: `${DW_GODS_MAP[r.god]?.label}: ${r.name}` })));
    if (!pick) return "отмена";
    picked.push(left.find(r => r.name === pick.id));
  }
  if ((held || soul) && !(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Дух в оружии" }))) return "нет Мести";
  if (held) await releaseSpiritWeapon(held);
  const { bindDemonIntoWeapon } = await import("../apps/demon-weapon-forge.mjs");
  const ok = await bindDemonIntoWeapon(weapon, {
    god: "khorne", demonName: soul ? `${actor.name} (душа)` : "Мстительный Дух", demonWb: spiritWb(stage), subdued: true, properties: picked
  });
  if (!ok) return "отмена";
  await weapon.setFlag(NS, SPIRIT_WEAPON_FLAG, { soul });
  if (soul) await infoCard(actor, "⛧", "Душа в оружии", ["Иммунитет к Варп-Оружию и Выжиганию Души, пока душа в оружии; если тело убито — душа остаётся в оружии (иммунна к Владычеству)."]);
  return undefined;
}

/** Душа Ревенанта в оружии (Стадия 4). */
export const useSoulWeapon = actor => revenantStage(actor) < 4 ? warn("Нужна Стадия Пакта 4.") : useSpiritWeapon(actor, { soul: true });

async function releaseSpiritWeapon(w) {
  const dw = w.system?.daemonWeapon ?? {};
  const base = dw.preProps ?? w.system.weaponProps;
  let props = base, pen = Number(dw.prePen) || 0;
  // Временное Наследие легло ПОВЕРХ Духа: его снимок — уже без Духа, свойства Наследия — заново.
  if (w.getFlag?.(NS, SPIRIT_LEGACY_FLAG)?.overSpirit) {
    const g = legacyMutationGrants((w.system.legacy?.mutations ?? []).map(m => m.name), { props: propsAfterLegacy(base),
      weaponClass: w.system.weaponClass, infBonus: Number(w.actor?.system?.characteristics?.inf?.bonus) || 0 });
    props = g.props;
    pen += g.penDelta;
    await w.update({ "system.legacy.preProps": base, [`flags.${NS}.${SPIRIT_LEGACY_FLAG}.overSpirit`]: false,
      [`flags.${NS}.${SPIRIT_LEGACY_FLAG}.penDelta`]: g.penDelta });
  }
  await w.update({
    "system.weaponProps": props,
    "system.damage": dw.preDamage || w.system.damage, "system.penetration": pen,
    "system.daemonWeapon.bound": false, "system.daemonWeapon.subdued": false, "system.daemonWeapon.demonName": "",
    "system.daemonWeapon.demonWb": 0, "system.daemonWeapon.demonW": 0, "system.daemonWeapon.properties": [], "system.daemonWeapon.preProps": [],
    "system.daemonWeapon.preDamage": "", "system.daemonWeapon.prePen": 0
  });
  await w.unsetFlag(NS, SPIRIT_WEAPON_FLAG);
}

/** Дух уходит из оружия обратно (свободное действие). */
export async function useSpiritReturn(actor) {
  const held = weaponsOf(actor).find(w => w.getFlag?.(NS, SPIRIT_WEAPON_FLAG));
  if (!held) return warn("Дух не в оружии.");
  await releaseSpiritWeapon(held);
  await infoCard(actor, "⛧", "Мстительный Дух", [line(`Дух покинул «${esc(held.name)}».`)]);
  return undefined;
}

/** Грозная Форма: 1 Месть (даром — при Заклятом Враге на Стадии 3+); Стадия 4 — воплощённый Дух, 10 Аблативных Ран. */
export async function useDreadForm(actor, { auto = false } = {}) {
  const item = revenantStageItem(actor, 2);
  if (!item) return warn("Нужна Стадия Пакта 2.");
  if (activationState(item)) return auto ? undefined : warn("Грозная Форма уже принята.");
  const free = revenantStage(actor) >= 3 && swornInCombat(actor, game.combat);
  if (!free && !(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Грозная Форма" }))) return "нет Мести";
  const res = await activateItemUntil(item, { label: "Грозная Форма",
    text: `${free ? "В бою Заклятый Враг — без траты Мести. " : ""}Преимущество на Interrogate и Intimidate; переброс атак по Ненавистным, Преимущество по Заклятым Врагам (считает окно).` });
  if (res) return res;
  const inWeapon = weaponsOf(actor).some(w => w.getFlag?.(NS, SPIRIT_WEAPON_FLAG) && !w.getFlag(NS, SPIRIT_WEAPON_FLAG).soul);
  if (revenantStage(actor) >= 4 && !inWeapon) {
    const r = replaceAblativeContribution(actor.system, 0, DREAD_FORM_ABLATIVE);
    await actor.update({ "system.wounds.ablative": r.ablative, "system.wounds.ablativeMax": r.ablativeMax, [`flags.${NS}.${DREAD_ABLATIVE_FLAG}`]: r.contribution });
    await infoCard(actor, "👁", "Дух воплощён", [`+${DREAD_FORM_ABLATIVE} Аблативных Ран; раз в Ход — кнопка «Воплощённый Дух» на Стадии 4.`]);
  }
  return undefined;
}

/** Форма кончилась — снять Аблативные Раны воплощённого Духа (apps/item-activation.mjs::deactivateItem). */
export async function endDreadForm(actor) {
  const prev = Number(actor?.getFlag?.(NS, DREAD_ABLATIVE_FLAG)) || 0;
  if (!prev) return;
  const r = replaceAblativeContribution(actor.system, prev, 0);
  await actor.update({ "system.wounds.ablative": r.ablative, "system.wounds.ablativeMax": r.ablativeMax, [`flags.${NS}.-=${DREAD_ABLATIVE_FLAG}`]: null });
}

/** Начало Хода: столкнулся с Заклятым Врагом — Грозная Форма сама (Стадия 3+). */
export async function autoDreadForm(actor, combat = game.combat) {
  if (revenantStage(actor) < 3 || !swornInCombat(actor, combat)) return;
  await useDreadForm(actor, { auto: true });
}

/** Стадия 3: Чудесное Спасение за Месть — раз за бой/сцену; против Заклятого Врага дважды, первое даром. */
export async function useVengeanceSave(actor) {
  if (revenantStage(actor) < 3) return warn("Нужна Стадия Пакта 3.");
  // Спасения не будет — Месть и попытку не тратим (те же отказы, что у sheets/tabs/death.mjs).
  if (inPariahVoid(actor)) return warn("В Пустоте Парии нельзя избежать смерти.");
  if (actor.getFlag?.(NS, FATE_SAVE_FAILED_FLAG)) return warn("Спасение на эту смерть уже провалено.");
  const unit = combatOf(actor) ? "battle" : "scene";
  const sworn = swornInCombat(actor, game.combat);
  const first = isThrottleReady(actor, "revenantSave1", unit);
  if (!first && !(sworn && isThrottleReady(actor, "revenantSave2", unit))) return warn("Чудесное Спасение за Месть уже было в этом бою/сцене.");
  if (!(first && sworn) && !(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Чудесное Спасение" }))) return "нет Мести";
  await markThrottleUsed(actor, first ? "revenantSave1" : "revenantSave2", unit);
  const { doMiraculousSave } = await import("../sheets/tabs/death.mjs");
  await doMiraculousSave(actor, { eternalWarrior: "vengeance" });
  return undefined;
}

/** Стадия 4, воплощённый Дух: раз в Ход одно из трёх. */
export async function useEmbodiedSpirit(actor) {
  const s2 = revenantStageItem(actor, 2);
  if (revenantStage(actor) < 4 || !s2 || !activationState(s2)) return warn("Нужна Стадия 4 и принятая Грозная Форма.");
  if (!isThrottleReady(actor, "revenantSpirit", "turn")) return warn("Воплощённый Дух уже действовал в этот Ход.");
  const pick = await chooseOne("Воплощённый Дух", [
    { id: "teleport", label: "Телепорт до 8 м (в т.ч. из Борьбы и пут)" },
    { id: "attack", label: "Атака по Ненавистной цели или Заклятому Врагу вне лимита атак" },
    { id: "hide", label: "На Раунд неощутим для всех, кроме Ненавистных и Заклятых Врагов" }
  ]);
  if (!pick) return "отмена";
  if (pick.id === "teleport") {
    const tok = actorToken(actor);
    if (!tok) return warn("Нет токена на сцене.");
    const { pickTeleportPoint, teleportToken } = await import("./token-teleport.mjs");
    const point = await pickTeleportPoint();
    if (!point) return "отмена";
    const r = await teleportToken(tok.document ?? tok, point, { maxMeters: 8, walls: false });
    if (!r.ok) return warn(r.reason === "farther" ? "Дальше 8 м." : "Туда не встать.");
  }
  await markThrottleUsed(actor, "revenantSpirit", "turn");
  await infoCard(actor, "👁", "Воплощённый Дух", [pick.id === "teleport" ? "Телепортация до 8 м." : pick.id === "attack"
    ? "Одна атака по Ненавистной цели или Заклятому Врагу — в счёт атак Хода не идёт."
    : "До своего следующего Хода неощутим для всех, кроме Ненавистных и Заклятых Врагов; атаковать в этот Ход можно только их."]);
  return undefined;
}

/** Стадия 5: Ненавистная цель убита — W+0, +1 Месть. */
export async function useHatedKill(actor) {
  if (revenantStage(actor) < 5) return warn("Нужна Стадия Пакта 5.");
  const res = await rollSkillCard(actor, { char: "wp", icon: "🩸", title: "Ненавистная цель убита: W+0", success: "+1 Очко Мести" });
  if (res.success) await gainResource(actor, VENGEANCE_POOL, 1, { label: "Ненавистная цель убита" });
  return undefined;
}

/** Стадия 5: пожрать душу убитого Заклятого Врага — W+0 против W+0; победа — спасения от этой смерти нет. */
export async function useDevourSoul(actor) {
  if (revenantStage(actor) < 5) return warn("Нужна Стадия Пакта 5.");
  const target = targetedActors().find(t => isSwornEnemy(actor, t));
  if (!target) return warn("Выделите (T) убитого Заклятого Врага.");
  const mine = await rollSkillCard(actor, { char: "wp", icon: "🩸", title: "Пожрать душу: W+0" });
  const his = await rollSkillCard(target, { char: "wp", icon: "🛡", title: "Удержать душу: W+0" });
  const degree = r => r.success ? r.deg : -r.deg;
  const won = mine.success && (degree(mine) > degree(his) || (degree(mine) === degree(his) && mine.rv <= his.rv));
  if (won) await writeToTarget(target, { kind: "soulDevoured" }, actor);
  await infoCard(actor, "🩸", "Пожрать душу", [won
    ? `Душа ${esc(target.name)} пожрана покровителем: ни Чудесного Спасения, ни Божественной Защиты, ни воскрешения.`
    : `${esc(target.name)} удержал(а) душу.`]);
  return undefined;
}

/** Месть: попадания этой атаки по Ненавистной/Заклятому не перенести на другую цель. */
export async function useNoRedirect(actor) {
  const target = targetedActors().find(t => isHatedOrSworn(actor, t));
  if (!target) return warn("Выделите (T) Ненавистную цель или Заклятого Врага.");
  if (!(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Попадания не перенести" }))) return "нет Мести";
  await infoCard(actor, "🩸", "Мстительный Дух", [`Попадания следующей атаки по ${esc(target.name)} нельзя перенести на другую цель (Нечестивая Преданность, Фанатик, Орда).`]);
  return undefined;
}

/** Месть: проигранный Stealth/Awareness против Ненавистного — победа. */
export async function useVengeanceStealth(actor) {
  if (!(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Победа в Stealth/Awareness" }))) return "нет Мести";
  await infoCard(actor, "🩸", "Мстительный Дух", ["Проигранный тест Stealth против Awareness (или Awareness против Stealth) с Ненавистной целью, Заклятым Врагом или их охраной — вместо этого победа."]);
  return undefined;
}
