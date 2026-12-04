// module/combat/dread-wail.mjs
// ════════════════════════════════════════════════════════════════════════
//  Dread Wail/Грозный Вопль (Черта, Шумовой Десантник, wdbc-sk8s): «Раз за
//  бой может потратить Очко Бесчестия, чтобы перегрузить динамики и
//  звуковые усилители брони: до начала следующего Хода усилить Dmg и Pen
//  звукового оружия на Per.b [«R.b» книги — решение пользователя], ЛИБО
//  испустить звуковую волну по всем в радиусе ½ Cor м (от самой Порчи), кто не посвящён
//  Слаанеш (тест W−20 или один из эффектов на выбор до активации: рейтинг
//  Страха 2 до конца боя; 1d5 Усталости; Оглушение на 2 Раунда).»
//
//  Sweet Cacophony/Сладкая Какофония (wdbc-sk8s) расширяет лимит с 1 до
//  Cor.b раз за бой — счётчик throttleCount(actor, FLAG, "battle") с
//  переменным max, тот же приём, что и везде в этой сессии.
//
//  «Звуковое оружие» — не формальный класс в системе (нет структурного
//  свойства), только имена конкретных предметов («Sonic Blaster» и т.п.,
//  constants/elite-archetypes.mjs) — определяется по regex на имя, тем же
//  приёмом, что constants/body-map.mjs::/sonic shrieker|звуков.../i.
//
//  «Рейтинг Страха 2 до конца боя» — настоящий ActiveEffect на system.fearRating
//  ЦЕЛИ (upgrade 2: с другими источниками Страха не складывается), который
//  пишет ГМ-релей (gm-relay.mjs, op dreadWailFear → timed-effects.mjs::
//  grantDreadWailFear) и снимает конец боя (hooks.mjs, deleteCombat →
//  clearDreadWailFear). Метка dreadWailFeared (Состояние-метка) ставится вместе.
// ════════════════════════════════════════════════════════════════════════

import { itemHasName } from "../rules/predicates.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { isThrottleCountAvailable, incrementThrottleCount } from "../rules/cooldown.mjs";
import { tokensWithinRadius } from "../rules/aoe-target.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { postTestCard } from "../helpers/test-card.mjs";
import { addFatigue } from "../sheets/tabs/conditions.mjs";
import { statusApplyFields } from "./status-resist.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { writeToTarget } from "./gm-relay.mjs";

const FLAG = "dreadWail";
const WEAPON_BUFF_FLAG = "dreadWailWeaponBuff";
const SONIC_RE = /sonic|звуков/i;

export const WAVE_EFFECTS = [
  { key: "fear",     label: "Рейтинг Страха 2 до конца боя" },
  { key: "fatigue",  label: "1d5 Усталости" },
  { key: "stunned",  label: "Оглушение на 2 Раунда" }
];

/** Владеет ли актор Чертой Dread Wail / Грозный Вопль. */
export function hasDreadWail(actor) {
  return hasAbility(actor, "ability.dreadWail", "Dread Wail", "trait");
}

function hasSweetCacophony(actor) {
  return hasAbility(actor, "ability.sweetCacophony", "Sweet Cacophony", "talent");
}

/** Лимит использований за бой — 1, либо Cor.b с Sweet Cacophony (мин. 1). */
export function dreadWailMax(actor) {
  if (!hasSweetCacophony(actor)) return 1;
  return Math.max(1, Number(actor?.system?.corruptionBonus) || 0);
}

/** Доступна ли способность (любая из веток) прямо сейчас. */
export function dreadWailAvailable(actor) {
  return hasDreadWail(actor) && isThrottleCountAvailable(actor, FLAG, "battle", dreadWailMax(actor));
}

/** Похоже ли оружие на «звуковое» — по имени, формального класса в системе нет. */
export function isSonicWeapon(item) {
  return SONIC_RE.test(item?.name || "");
}

/** Бонус к Dmg/Pen звукового оружия от активного усилителя — {dmg:0,pen:0}, если не активен/не звуковое. */
export function dreadWailWeaponBonus(actor, item) {
  const buff = actor?.getFlag?.("warhammer-dbc", WEAPON_BUFF_FLAG);
  if (!buff?.active || !isSonicWeapon(item)) return { dmg: 0, pen: 0 };
  return { dmg: Number(buff.bonus) || 0, pen: Number(buff.bonus) || 0 };
}

async function spendAndCount(actor) {
  // Очко Бесчестия — условие активации, а не побочный эффект: без него
  // способность не срабатывает и счётчик за бой не растёт.
  const fate = actor.system.fate?.value ?? 0;
  if (fate <= 0) { ui.notifications?.warn("Нет Очка Бесчестия — Грозный Вопль не активирован."); return false; }
  await actor.update({ "system.fate.value": fate - 1 });
  await incrementThrottleCount(actor, FLAG, "battle", dreadWailMax(actor));
  return true;
}

/** Ветка «усиление оружия»: +Per.b Dmg/Pen звуковому оружию до начала следующего Хода. */
export async function applyDreadWailWeaponBuff(actor) {
  await spendAndCount(actor);
  const perBonus = Number(actor.system?.characteristics?.per?.bonus) || 0;
  await actor.setFlag("warhammer-dbc", WEAPON_BUFF_FLAG, { active: true, bonus: perBonus });
  await postTestCard(actor, {
    icon: rollIcon("bolt", "#c98bff"), title: `Грозный Вопль — ${esc(actor.name)}`,
    lines: [`<div class="roll-threshold">Звуковое оружие получает <b>+${perBonus}</b> Dmg/Pen до начала следующего Хода.</div>`]
  }, { sound: false });
}

/** Снимает усилитель оружия — звать в начале Хода актора (hooks.mjs::updateCombat). */
export async function clearDreadWailWeaponBuff(actor) {
  if (actor?.getFlag?.("warhammer-dbc", WEAPON_BUFF_FLAG)?.active) {
    await actor.unsetFlag("warhammer-dbc", WEAPON_BUFF_FLAG);
  }
}

async function applyWaveEffect(targetActor, effectKey, caster) {
  if (effectKey === "fatigue") {
    const roll = await new Roll("1d5").evaluate();
    // Через addFatigue (wdbc-x1nz.2.95): 1d5 легко перекидывает порог T.b+W.b —
    // раньше прямой записью цель оставалась на ногах, а пилот Саркофага
    // получал Усталость, к которой иммунен.
    await addFatigue(targetActor, roll.total, { external: true });
    return `+${roll.total} Усталости`;
  }
  if (effectKey === "stunned") {
    const curRounds = Number(targetActor.system.conditions?.stunnedRounds) || 0;
    // Стальная Челюсть (Талант Стойкости): носитель вправе пройти T+0 и не получить Оглушение.
    const { fields, resisted, note } = await statusApplyFields(targetActor, "stunned", Math.max(curRounds, 2),
      { source: "Грозный Вопль" });
    if (Object.keys(fields).length) await targetActor.update(fields);
    return resisted ? note : "Оглушение на 2 Раунда";
  }
  // "fear" — жертва считает Шумового имеющим Страх 2 до конца боя (core-13 п.1):
  // метка «Устрашён» и тест Страха (2) кнопкой (timed-effects.mjs::grantDreadWailFear).
  // Цель обычно чужая — пишет ГМ-релей; нет ГМа в игре — записать некому.
  const ok = await writeToTarget(targetActor, { kind: "dreadWailFear" }, caster);
  return ok
    ? "считает Шумового Страхом 2 до конца боя — тест Страха (2) кнопкой"
    : "считает Шумового Страхом 2 до конца боя — записать некому (нет ГМа), тест Страха (2) вручную";
}

/** Ветка «звуковая волна»: AoE в радиусе ½ Cor м (от самой Порчи, не от её Бонуса — книга), тест W−20, провал → выбранный эффект (общий для всех провалившихся). */
export async function applyDreadWailWave(actor, casterToken, effectKey) {
  await spendAndCount(actor);
  const corValue = Number(actor.system?.corruption?.value) || 0;
  const radius = corValue / 2;
  const inRange = tokensWithinRadius(casterToken, radius)
    .filter(t => t.actor && !hasRuleFlag(t.actor, "dreadWail.immune"));

  const lines = [];
  for (const tokenDoc of inRange) {
    const targetActor = tokenDoc.actor;
    // Сопротивляется ЦЕЛЬ — значит и её состояние считается (wdbc-1xtl).
    const targetMods = collectTestMods(targetActor, { kind: "skill", char: "wp" });
    const threshold = (Number(targetActor.system?.characteristics?.wp?.total) || 0) - 20 + targetMods.total;
    const roll = await new Roll("1d100").evaluate();
    const { success } = testOutcome(roll.total, threshold);
    if (success) { lines.push(`${esc(targetActor.name)}: устоял(а) (${roll.total} vs ${threshold})`); continue; }
    const effectNote = await applyWaveEffect(targetActor, effectKey, actor);
    lines.push(`${esc(targetActor.name)}: провал (${roll.total} vs ${threshold}) — ${effectNote}`);
  }

  const effectLabel = WAVE_EFFECTS.find(e => e.key === effectKey)?.label || effectKey;
  await postTestCard(actor, {
    icon: rollIcon("bolt", "#c98bff"), title: `Грозный Вопль — звуковая волна (радиус ${radius} м)`,
    lines: [
      `<div class="roll-threshold">Тест W−20, при провале: <b>${esc(effectLabel)}</b></div>`,
      ...(lines.length ? lines.map(l => `<div>${l}</div>`) : ["<div><i>Никого в радиусе (кроме посвящённых Слаанеш)</i></div>"])
    ]
  }, { sound: false });
}
