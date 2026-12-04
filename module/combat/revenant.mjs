// module/combat/revenant.mjs
// Мстительный Дух Ревенанта (rules/revenant.mjs, 595-r9): пункт меню карточки
// атаки «Месть: Провал → Успех» — 1 Очко Мести, атака переигрывается тем же
// кубом ровно с 1 Успехом (opts.fixedSuccessDeg, как Локус Неизбежности).
import { runCardOnce, cardOnceUsed } from "./card-once.mjs";
import { spendResource } from "../apps/resource-pools.mjs";
import { resourcePoolValue } from "../rules/resource-pools.mjs";
import { attackWeapon } from "./attack-snapshot.mjs";
import { VENGEANCE_POOL, VENGEANCE_FAIL_FLAG, hasVengefulSpirit, isHatedOrSworn, vengeanceFailReason } from "../rules/revenant.mjs";

const NS = "warhammer-dbc";

/** Разбор карточки: {show, reason}. show — пункт меню вообще уместен (есть Дух, атака провалена). */
export function vengeanceFailState(message, actor) {
  const atk = message?.flags?.[NS]?.attack;
  if (!atk || !actor || !hasVengefulSpirit(actor) || atk.hit) return { show: false, reason: "" };
  const target = atk.targetUuid ? globalThis.fromUuidSync?.(atk.targetUuid) : null;
  const reason = vengeanceFailReason({
    spirit: true, hit: !!atk.hit, hated: isHatedOrSworn(actor, target?.actor ?? target),
    pool: resourcePoolValue(actor, VENGEANCE_POOL),
    used: cardOnceUsed(message, VENGEANCE_FAIL_FLAG) || cardOnceUsed(message, "attackRerolled")
  });
  return { show: true, reason };
}

export async function spendVengeanceFailSuccess(actor, message) {
  const atk = message?.flags?.[NS]?.attack;
  const st = vengeanceFailState(message, actor);
  if (!st.show || st.reason) return ui.notifications?.warn(`Месть: ${st.reason || "недоступно"}.`) && false;
  return runCardOnce(message, VENGEANCE_FAIL_FLAG, async () => {
    const item = attackWeapon(actor, atk);
    if (!item) { ui.notifications?.warn("Месть: оружие атаки не найдено."); return false; }
    if (!(await spendResource(actor, VENGEANCE_POOL, 1, { label: "Месть: Провал → Успех" }))) return false;
    const { _executeAttackRoll } = await import("./attack.mjs");
    await _executeAttackRoll(actor, item, atk.charKey, atk.threshold, atk.rofMode, atk.aimTarget,
      { ...(atk.opts || {}), forcedRoll: atk.rv, skipAmmo: true, fixedSuccessDeg: 1 });
    return true;
  }, "Этот провал уже заменён Местью.");
}
