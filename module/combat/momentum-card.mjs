// module/combat/momentum-card.mjs — Момент Гладиатора на карточке теста (правила — rules/momentum.mjs).
//
//  «Может тратить очки, чтобы добавлять +3 Успеха на успешные тесты по этим Характеристикам (WS, S, A), или
//  обращать неудачные броски по ним (но не Критические Провалы) в Успехи с 1 уровнем Успеха» — пункты меню
//  карточки (правый клик), как «Успех» за Очко Бесчестия: атака переигрывается тем же кубом, прочий тест
//  получает новую карточку. По разу на карточку.
import { hasRuleFlag } from "../rules/flags.mjs";
import { MOMENTUM_CAP, MOMENTUM_CHARS } from "../rules/momentum.mjs";
import { criticalOutcome } from "../rules/roll-outcome.mjs";
import { addMomentum, momentumOf } from "./momentum.mjs";
import { cardOnceUsed, markCardOnce, runCardOnce } from "./card-once.mjs";
import { successTarget } from "../apps/infamy-success.mjs";
import { attackWeapon } from "./attack-snapshot.mjs";
import { revertCardFailure, failUndoLineHtml } from "./fear.mjs";
import { postTestCard, testCardHtml, outcomeHtml, rollStatLine } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { _degWord } from "../helpers/utils.mjs";

const NS = "warhammer-dbc";
export const MOMENTUM_SUCCESS_FLAG = "momentumSuccess3";
export const MOMENTUM_FLIP_FLAG = "momentumFlip";
const EXTRA = 3;

/** Характеристика теста карточки ("" — не узнать). */
function cardChar(message) {
  const f = message?.flags?.[NS] ?? {};
  return String(f.attack?.charKey ?? f.skillTest?.char ?? "").toLowerCase();
}

/** Провален ли тест карточки и не Критический ли это Провал. */
function flippableFail(message) {
  const f = message?.flags?.[NS] ?? {};
  const rv = Number(f.attack ? f.attack.rv : message?.rolls?.[0]?.total);
  if (!Number.isFinite(rv) || criticalOutcome(rv).failure) return false;
  if (f.attack) return f.attack.hit === false && !cardOnceUsed(message, "attackRerolled");
  return f.skillTest?.success === false;
}

/** Пункты меню карточки: [{ kind, label }]. */
export function momentumCardOptions(message, actor) {
  if (!actor || !hasRuleFlag(actor, MOMENTUM_CAP) || momentumOf(actor) < 1) return [];
  if (!MOMENTUM_CHARS.includes(cardChar(message))) return [];
  const left = `(Момент: ${momentumOf(actor)})`;
  if (successTarget(message) && !cardOnceUsed(message, MOMENTUM_SUCCESS_FLAG)) return [{ kind: "success3", label: `Момент: +${EXTRA} Успеха ${left}` }];
  if (flippableFail(message) && !cardOnceUsed(message, MOMENTUM_FLIP_FLAG)) return [{ kind: "flip", label: `Момент: Провал → 1 Успех ${left}` }];
  return [];
}

/** Потратить очко Момента на карточку теста. */
export async function spendMomentumOnCard(actor, message, kind) {
  if (!momentumCardOptions(message, actor).some(o => o.kind === kind)) return false;
  const flip = kind === "flip";
  const spend = async () => {
    const atk = message.flags?.[NS]?.attack ?? null;
    if (atk) {
      const item = attackWeapon(actor, atk);
      if (!item) { ui.notifications?.warn("Момент: оружие атаки не найдено."); return false; }
      await addMomentum(actor, -1);
      const { _executeAttackRoll } = await import("./attack.mjs");
      await markCardOnce(message, "attackRerolled");
      await _executeAttackRoll(actor, item, atk.charKey, atk.threshold, atk.rofMode, atk.aimTarget,
        { ...(atk.opts || {}), forcedRoll: atk.rv, skipAmmo: true,
          ...(flip ? { fixedSuccessDeg: 1 } : { extraDeg: (Number(atk.opts?.extraDeg) || 0) + EXTRA }) });
      return true;
    }
    await addMomentum(actor, -1);
    const target = flip ? null : successTarget(message);
    const deg = flip ? 1 : target.deg + EXTRA;
    const undo = flip ? failUndoLineHtml(await revertCardFailure(message)) : "";
    const skillTest = message.flags?.[NS]?.skillTest ?? null;
    await postTestCard(actor, testCardHtml({
      icon: rollIcon("sword", "#e08a3a"), title: flip ? "Момент: Провал → Успех" : `Момент: +${EXTRA} Успеха`,
      lines: [flip ? "" : rollStatLine({ threshold: target.threshold, rv: target.rv }), undo,
        `<div class="roll-threshold" style="font-size:0.85em;">Потрачено 1 очко Момента, осталось ${momentumOf(actor)}.</div>`],
      outcome: outcomeHtml(true, `Успех — ${deg} ${_degWord(deg)}`)
    }), { rolls: message.rolls ?? [], speaker: message.speaker, sound: false,
      flags: { [NS]: { ...(flip ? {} : { successCard: { rv: target.rv, threshold: target.threshold, deg } }),
        ...(skillTest ? { skillTest: { ...skillTest, success: true, deg } } : {}) } } });
    return true;
  };
  const USED = "Момент на эту карточку уже потрачен.";
  return flip ? runCardOnce(message, MOMENTUM_FLIP_FLAG, spend, USED) : runCardOnce(message, MOMENTUM_SUCCESS_FLAG, spend, USED);
}
