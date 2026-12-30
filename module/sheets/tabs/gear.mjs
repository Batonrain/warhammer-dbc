// module/sheets/tabs/gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Снаряжение на листе персонажа: экипировка, ручные щиты, ammo/reload.
//  Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { syncItemEffectsDisabled, syncOrphanedModEffects } from "../../apps/effects.mjs";
import { isDendriteShield, testudoMountBlock, DENDRITE_SHIELD_FLAG } from "../../rules/testudo.mjs";
import { _reloadWeapon } from "../../combat/reload.mjs";
import { _toggleShield, _rollShieldActivation, _repairShield } from "../../combat/shield.mjs";
import { on, esc } from "../../helpers/utils.mjs";
import { canEquipInHands, handsOccupied, getHeldHand, setHeldHand, isWristMounted, weaponHandsRequired } from "../../rules/hands.mjs";
import { terminatorWeaponBan } from "../../rules/terminator-armour.mjs";
import { heavyBodyArmourBan, heavyBodyGearBan } from "../../rules/heavy-body.mjs";
import { brokenChainsArmourBan } from "../../rules/wild-psyker-talents.mjs";
import { rollInfoguard as _rollInfoguard } from "../../apps/infoguard.mjs";
import { showDelegateTestPicker as _showDelegateTestPicker } from "../../rules/delegate-test.mjs";
import { useDetonateGrenadeInRig } from "../../combat/draw-action.mjs";
import { useHololithBriefing } from "../../combat/hololith-briefing.mjs";
import { useSwingItem, useThrowItem } from "../../combat/improvised-item.mjs";
import { actionPointsOn, spendActionPoints, isEncounterActive, effectiveActionPointsMax, hasActionEconomy } from "../../combat/action-economy.mjs";
import { modToggleApCost } from "../../rules/autosense-jacks.mjs";
import { modToggleGate, affordableBalanceTiers, modReloadApCost } from "../../rules/weapon-mod-mode.mjs";
import { aethericRechargeLeft } from "../../rules/daemon-bane-mods.mjs";
import { quickDrawFree } from "../../combat/quick-draw.mjs";
import { releaseRunAndGunLock } from "../../combat/free-shot.mjs";
import { drawFireOfferHtml } from "../../combat/free-shot.mjs";
import { maintainArmorForHardening } from "../../combat/ablative-hardening.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { postTestCard } from "../../helpers/test-card.mjs";
import { hasTwinMagazines, switchMagazinePatch } from "../../rules/twin-magazine.mjs";
import { effectiveClipMax, getModEffects } from "../../combat/weapon-mods.mjs";

const ARMOR_LOCS = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];

/**
 * Hard / Жёсткая (стр. 228, wdbc-8b5): «нельзя носить два жёстких элемента
 * брони на одной части тела». Проверяется по базовому AP предмета (head/body/…
 * > 0, без модов/качества — правило про сам элемент комплекта, не про
 * итоговое число), не по флагам поглощения (armor-properties.mjs) — та схема
 * читается только в бою, на попадание, а не при экипировке.
 */
function _conflictingHardArmor(actor, item) {
  const s = item.system;
  const myLocs = ARMOR_LOCS.filter(k => (s[k] || 0) > 0);
  if (!myLocs.length) return null;
  return (actor.items ?? []).find(other =>
    other.id !== item.id && other.type === "armor" && other.system.equipped
    && (other.system.properties || []).includes("hard")
    && myLocs.some(k => (other.system[k] || 0) > 0));
}

/**
 * Экипировка. Надевание оружия/щита (не брони — она рук не занимает)
 * блокируется, если рук не хватает (wdbc-3xqh) — только на ПРИРОСТ занятости,
 * старые «нелегальные» связки на существующих листах не трогает и не рвёт.
 *
 * «Взять»/«Сложить» (стр. 27, оба — Полудействие, Физическое действие): здесь
 * моделируются без отдельной кнопки — оружие СЧИТАЕТСЯ взятым/сложенным,
 * когда меняется system.equipped. Список инструментов на вкладке уже
 * показывает всё снаряжение и его состояние, отдельный диалог поверх него
 * был бы лишним. Книга отдельно разрешает «просто выпустить предмет из рук
 * за свободное действие» вместо формального Сложить — эта развилка не
 * моделируется (честная урезка): чекбокс всегда берёт дороже правильный
 * вариант (1 ОД), просто бросить оружие на пол отдельной кнопкой нельзя.
 * Нет ОД — экипировка откатывается (ранний return, update не происходит),
 * чекбокс возвращается в фактическое состояние ниже.
 */
export async function equipItem(item, equipped) {
  if (!item) return;
  if (equipped && item.type === "weapon" && item.parent && !canEquipInHands(item.parent, item)) {
    const { free, max, wrists, wristUsed } = handsOccupied(item.parent, { exclude: item.id });
    // wdbc-x1nz.2.97 п.2: наручному предмету нужна не ладонь, а запястье —
    // без руки его нет вовсе («Раны и Урон», стр. 43), и «не хватает рук
    // (свободно 1 из 1)» тогда звучало бы бессмыслицей.
    if (isWristMounted(item, item.parent)) {
      ui.notifications?.warn(wrists <= 0
        ? `${item.name}: крепится к запястью, а без руки запястья нет.`
        : `${item.name}: нет свободного запястья (занято ${wristUsed} из ${wrists}) — сначала снимите что-то с запястья.`);
      return;
    }
    ui.notifications?.warn(`${item.name}: не хватает рук (свободно ${free} из ${max}) — сначала снимите что-то с рук.`);
    return;
  }
  // Терминаторская броня (стр. 235): в руках — только совместимое оружие. Только НОВОЕ взятие
  // и только то, что занимает руки (встроенное/наплечное/наручное не ограничено).
  const weaponBan = equipped && item.type === "weapon" && item.parent && !item.system.equipped
    && weaponHandsRequired(item, item.parent) > 0 ? terminatorWeaponBan(item.parent, item) : "";
  if (weaponBan) { ui.notifications?.warn(`${item.name}: ${weaponBan}`); return; }
  // Тяжёлое тело (rules/heavy-body.mjs): Облитератор брони не носит — только НОВОЕ надевание.
  // Порванные Цепи (Дикий Псайкер, rules/wild-psyker-talents.mjs): без жёсткой и силовой брони.
  const armourBan = equipped && item.parent
    ? (heavyBodyArmourBan(item.parent, item) || heavyBodyGearBan(item.parent, item) || brokenChainsArmourBan(item.parent, item)) : "";
  if (armourBan) { ui.notifications?.warn(`${item.name}: ${armourBan}`); return; }
  // Hard (wdbc-8b5): блокируем только НОВОЕ надевание — существующие
  // «нелегальные» связки на старых листах не трогаем (тот же принцип, что
  // и у занятости рук выше).
  if (equipped && item.type === "armor" && item.parent
      && (item.system.properties || []).includes("hard")) {
    const conflict = _conflictingHardArmor(item.parent, item);
    if (conflict) {
      ui.notifications?.warn(`${item.name}: нельзя носить два жёстких элемента брони на одной части тела (конфликт с «${conflict.name}»).`);
      return;
    }
  }
  const isDraw = equipped && item.type === "weapon" && !item.system.equipped;
  // Сложить (wdbc-x1nz.2.44): та же цена и то же условие «оружие», что у
  // Взять выше — симметрично, раньше это направление было бесплатным.
  const isStow = !equipped && item.type === "weapon" && item.system.equipped;
  // Борьба (стр. 12, wdbc-x1nz.2.75): Взять/Сложить — Физическое действие;
  // удерживаемому оно недоступно (держащему — можно, «не используя руки,
  // которыми он держит цель», это считает handsOccupied).
  if ((isDraw || isStow) && item.parent?.system?.conditions?.grappling
      && (item.parent.getFlag?.("warhammer-dbc", "grappleRole") ?? "target") === "target") {
    ui.notifications?.warn(`⚠️ В Захвате: ${isDraw ? "Взять" : "Сложить"} недоступно — только действия Цели (стр. 12).`);
    return;
  }
  // Быстрое Выхватывание / Быстрое Складывание (Таланты Скорости): подходящее
  // оружие берётся/складывается свободным действием (combat/quick-draw.mjs).
  const quick = (isDraw || isStow) && item.parent && quickDrawFree(item.parent, item, isDraw ? "draw" : "stow");
  if (quick) ui.notifications?.info(`${item.name}: ${isDraw ? "Быстрое Выхватывание" : "Быстрое Складывание"} — свободное действие, 0 ОД.`);
  if ((isDraw || isStow) && item.parent && !quick && !await spendActionPoints(item.parent, 1, { physical: true })) {
    ui.notifications?.warn(`⚠️ Не хватает ОД, чтобы ${isDraw ? "Взять" : "Сложить"} оружие (Полудействие, стр. 27).`);
    return;
  }
  await item.update({ "system.equipped": equipped });
  // Стрельба на Бегу: сложенное оружие снова годится для стрельбы в рукопашной (combat/free-shot.mjs).
  if (isStow && item.parent) await releaseRunAndGunLock(item.parent, item);
  await syncItemEffectsDisabled(item, equipped);
  // Эффекты установленных модификаций гаснут вместе с носителем (isItemActive),
  // но update пришёл не им — пересчитываем сами.
  await syncOrphanedModEffects(item.parent, item.id);
  if ((isDraw || isStow) && item.parent) {
    await postTestCard(item.parent, {
      icon: rollIcon("run", "#b0a080"),
      title: `${esc(item.parent.name)} — ${isDraw ? "Взять" : "Сложить"}`,
      lines: [`<div class="roll-threshold">${isDraw ? "Берёт в руки" : "Складывает на разгрузку"}: <b>${esc(item.name)}</b> (Полудействие).</div>`,
        // Огонь с Вытягивания (Талант Стрелка): взятый пистолет предлагает бесплатный выстрел (combat/free-shot.mjs).
        ...(isDraw ? [drawFireOfferHtml(item.parent, item)].filter(Boolean) : [])]
    }, { sound: false });
  }
}

export async function setShieldHand(item, hand) {
  await setHeldHand(item, hand);
}

// В какой руке оружие (для карточек «правая/левая» на HUD, module/apps/hud.mjs) —
// без дефолта, в отличие от щита: большинство персонажей носят одно
// оружие, форсировать руку незачем. Повторный клик по уже активной руке снимает.
export async function setWeaponHand(item, hand) {
  if (!item) return;
  const current = getHeldHand(item);
  await setHeldHand(item, current === hand ? "" : hand);
}

export async function toggleShieldRaised(item) {
  if (!item) return;
  const on = !item.getFlag("warhammer-dbc", "shieldRaised");
  await item.setFlag("warhammer-dbc", "shieldRaised", on);
  ui.notifications.info(on
    ? `${item.name}: щит поднят — прикрыты дополнительные зоны.`
    : `${item.name}: щит опущен.`);
}

/** Тестудо (rules/testudo.mjs): поставить щит на мехадендрит или снять обратно в руку. */
export async function toggleDendriteShield(actor, item) {
  if (!item) return;
  const on = !isDendriteShield(item);
  const block = on ? testudoMountBlock(actor, item) : "";
  if (block) { ui.notifications.warn(`⚠️ ${item.name}: ${block}.`); return; }
  await item.setFlag("warhammer-dbc", DENDRITE_SHIELD_FLAG, on);
  ui.notifications.info(on
    ? `${item.name}: щит на мехадендрите — прикрывает, руку не занимает, атаковать и Парировать им нельзя.`
    : `${item.name}: щит снова в руке.`);
}

export async function setWeaponLoadedAmmo(item, ammoId) {
  if (!item) return;
  await item.update({ "system.loadedAmmoId": ammoId });
}

/** Установка модификации/системы на носителя (оружие или броню). */
export async function installGearMod(item, hostId) {
  if (!item || !hostId) return false;
  // Полевая Сборка: в бою штык/прицел на пистолете или ручном оружии — только с Талантом, полное действие.
  const { fieldAssemblyGate } = await import("../../combat/field-assembly.mjs");
  if (!await fieldAssemblyGate(item, item.parent?.items?.get(hostId) ?? null)) return false;
  await item.update({ "system.installedOn": hostId });
  await syncItemEffectsDisabled(item);
  return true;
}

/** Снятие с носителя: заодно выключает включаемую систему — бонусы не должны висеть. */
export async function uninstallGearMod(item) {
  if (!item) return;
  const { fieldAssemblyGate } = await import("../../combat/field-assembly.mjs");
  if (!await fieldAssemblyGate(item, item.parent?.items?.get(item.system?.installedOn) ?? null)) return;
  // Снятая Древкопушка/Ствол-рукоятка возвращает встроенный ствол на лист.
  if (item.type === "weaponMod" && item.system?.effects?.integratesWeapon && item.parent) {
    const { extractIntegratedGun } = await import("../../combat/integrated-gun.mjs");
    await extractIntegratedGun(item.parent, item, { silent: true });
  }
  await item.update({ "system.installedOn": "", "system.active": false });
  await syncItemEffectsDisabled(item, false);
}

/** Вкл/выкл включаемой системы: её бонусы учитываются только во включённом состоянии. */
export async function toggleGearModActive(item) {
  if (!item) return;
  // Порты Авточувств подключаются полным действием (595-r0); Угловой Ствол — полудействием в обе
  // стороны; включить Вспышковый Модуль с пустым баком — сменить бак (Rld 2). В бою без ОД — отказ.
  const turningOn = !item.system.active;
  // Подавитель Инерции (И-7): включение — свободное действие за заряды батареи, уровень Баланса на выбор.
  let tierUpd = {};
  if (turningOn && (item.system.effects?.balanceTiers ?? []).length) {
    const tier = await pickBalanceTier(item);
    if (!tier) return;
    tierUpd = { "system.charges.value": (Number(item.system.charges?.value) || 0) - tier.charges, "system.chosenBalance": tier.balance };
  }
  // Пентаграмматические Печати: ВКЛ = печати вписаны — Бог или Истинное Имя (core стр. 225; 1 час работы — за столом).
  if (turningOn && item.system.effects?.pentagrammicSeals) {
    const seal = await pickSeal(item);
    if (!seal) return;
    tierUpd = { "system.seal.god": seal.god, "system.seal.name": seal.name, "system.seal.actorId": seal.actorId };
  }
  const { cost, refill } = modToggleGate(item, turningOn, modToggleApCost(item, turningOn));
  // Смена бака дольше Хода (Вспышковый Модуль, Rld 2 = 4 ОД) — по частям, Длительное действие (возврат QA 01.12).
  if (cost && item.parent && !await payModAp(item, cost, refill ? "смена бака" : "переключение")) return;
  await item.update({ "system.active": turningOn, ...tierUpd,
    ...(refill ? { "system.charges.value": Number(item.system.charges?.max) || 0 } : {}) });
  if (refill) ui.notifications?.info(`«${item.name}»: заряд сменён (${cost} ОД), режим включён.`);
  await syncItemEffectsDisabled(item);
}

/**
 * Пентаграмматические Печати: что вписать — символику Бога или Истинное Имя демона. Имя — выделенный
 * токен (его актор из мира) или вписанное рукой. null — отмена.
 */
async function pickSeal(mod) {
  const { WARP_GODS } = await import("../../constants/veil.mjs");
  const tgt = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const baseId = tgt ? (tgt.token?.baseActor?.id ?? tgt.id) : "";
  const cur = mod.system?.seal ?? {};
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: `${mod.name}: что вписать` },
    content: `<p>Символика Бога — против его последователей; Истинное Имя — против этого демона (Sanctified, Преимущество, +1 кубик).</p>
      <div class="form-group"><label>Бог</label><select name="god"><option value="">— Истинное Имя —</option>${WARP_GODS.map(g =>
        `<option value="${g.key}"${cur.god === g.key ? " selected" : ""}>${g.label}</option>`).join("")}</select></div>
      <div class="form-group"><label>Истинное Имя (демон)</label><input type="text" name="name" value="${esc(tgt?.name ?? cur.name ?? "")}"/></div>
      ${tgt ? `<p class="hint">Выделен «${esc(tgt.name)}» — Имя будет привязано к нему.</p>` : ""}`,
    ok: { label: "Вписать", callback: (_ev, button) => ({ god: button.form.elements.god.value, name: button.form.elements.name.value.trim() }) },
    rejectClose: false
  }).catch(() => null);
  if (!res || (!res.god && !res.name)) return null;
  if (res.god) return { god: res.god, name: "", actorId: "" };
  return { god: "", name: res.name, actorId: tgt && res.name === tgt.name ? baseId : "" };
}

/** Подавитель Инерции: «1 заряд — Баланс до 0, 3 заряда — до 1» (core стр. 207). null — отмена/нет зарядов. */
async function pickBalanceTier(mod) {
  const tiers = affordableBalanceTiers(mod);
  if (!tiers.length) {
    ui.notifications?.warn(`«${mod.name}»: батарея пуста — перезарядите (Rld ${mod.system.charges?.reload ?? 2}).`);
    return null;
  }
  const pick = await foundry.applications.api.DialogV2.wait({
    window: { title: mod.name },
    content: `<p>Зарядов: <b>${Number(mod.system.charges?.value) || 0}</b>. Баланс поднимается до начала вашего следующего Хода.</p>`,
    rejectClose: false,
    buttons: [
      ...tiers.map((t, i) => ({ action: String(i), label: `${t.charges} заряд${t.charges === 1 ? "" : "а"} → Баланс ${t.balance}` })),
      { action: "cancel", label: "Отмена" }
    ]
  });
  return tiers[Number(pick)] ?? null;
}

/**
 * Оплата ОД действия с модом. Дороже, чем ОД за Ход в бою (Rld 2 = 4 ОД), — Длительное действие (стр. 12):
 * по ОД Хода за нажатие, сделанное копится флагом на моде, действие — на последнем шаге
 * (тот же приём, что перезарядка оружия, combat/reload.mjs::reloadStep). true — оплачено целиком.
 */
async function payModAp(mod, cost, what) {
  const actor = mod.parent;
  const perTurn = effectiveActionPointsMax(actor);
  if (!(actionPointsOn() && isEncounterActive() && hasActionEconomy(actor) && perTurn > 0 && cost > perTurn))
    return spendActionPoints(actor, cost, { physical: true });
  const { reloadStep } = await import("../../combat/reload.mjs");
  const prev = mod.getFlag?.("warhammer-dbc", "modApProgress");
  const progress = (prev && Number(prev.need) === cost) ? prev : { need: cost, paid: 0 };
  const avail = Number(actor.system?.actionPoints?.value) || 0;
  const step = reloadStep(progress, avail > 0 ? Math.min(perTurn, avail) : perTurn);
  if (!await spendActionPoints(actor, step.pay, { physical: true, sustained: true })) return false;
  if (!step.done) {
    await mod.setFlag("warhammer-dbc", "modApProgress", { need: cost, paid: step.paid });
    ui.notifications?.info(`«${mod.name}»: ${what} дольше Хода — сделано ${step.paid} из ${cost} ОД; в следующий Ход нажмите снова.`);
    return false;
  }
  if (prev) await mod.unsetFlag?.("warhammer-dbc", "modApProgress");
  return true;
}

/** Перезарядка мода с зарядами (бак Прометеева Поля Rld ½, Желоб Rld 1, батарея Подавителя Rld 2). */
export async function rechargeWeaponMod(mod) {
  const max = Number(mod?.system?.charges?.max) || 0;
  if (!mod || max <= 0) return;
  if ((Number(mod.system.charges?.value) || 0) >= max) return ui.notifications?.info(`«${mod.name}»: заряды полны (${max}/${max}).`);
  // Эфирный Накопитель: «перезарядиться 1 час в руках или на разгрузке» — по мировому времени после разряда.
  const left = aethericRechargeLeft(mod, Number(game.time?.worldTime) || 0);
  if (left > 0) return ui.notifications?.warn(`«${mod.name}» ещё заряжается: осталось ${Math.ceil(left / 60)} мин игрового времени.`);
  // Трещотка: «Замена зарядов требует 5 минут работы» — не в бою (ревью 01.12).
  if (mod.system?.effects?.rattle && isEncounterActive())
    return ui.notifications?.warn(`«${mod.name}»: замена зубьев — 5 минут работы, только вне боя.`);
  // Кадило (М6А): газ порциями из Химии, дым Дымовой Гранатой (combat/censer.mjs). Заправка
  // пишется и списывается после оплаты ОД.
  let fillUpd = {}, charges = max, consume = null, spentNote = "";
  if (mod.system?.effects?.censer) {
    const { pickCenserFill, censerRefillPlan, consumeCenserFill } = await import("../../combat/censer.mjs");
    const fill = await pickCenserFill(mod);
    if (!fill) return;
    const plan = censerRefillPlan({ ...fill, max, have: Number(mod.system.charges?.value) || 0,
      sameFill: mod.system?.censerFill?.uuid === fill.uuid });
    charges = plan.charges;
    fillUpd = { "system.censerFill.name": fill.name, "system.censerFill.uuid": fill.uuid };
    consume = () => consumeCenserFill(fill, plan.portions);
    spentNote = fill.kind === "gas" ? `, потрачено порций: ${plan.portions}` : ", граната потрачена";
  }
  const cost = modReloadApCost(mod);
  if (cost && mod.parent && !await payModAp(mod, cost, "перезарядка")) return;
  await mod.update({ "system.charges.value": charges, ...fillUpd });
  if (consume) await consume();
  ui.notifications?.info(`«${mod.name}»: перезаряжено (${charges}/${max}${cost ? `, ${cost} ОД` : ""}${spentNote}).`);
}

/** Починка износа режима мода (Бласт Модуль): смена работы, без теста — Надёжность оружия возвращается. */
export async function repairModWear(mod) {
  const wear = Number(mod?.system?.wear) || 0;
  if (!mod || wear <= 0) return;
  // «Смена работы» — часы, не действие в бою.
  if (isEncounterActive()) return ui.notifications?.warn(`«${mod.name}»: починка — смена работы, только вне боя.`);
  await mod.update({ "system.wear": 0 });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: mod.parent }),
    content: `<div class="roll-damage-meta">🔧 «${esc(mod.name)}»: починено сменой работы (без теста) — Надёжность оружия +${wear}.</div>` });
}

export function activateGearListeners(root, actor, {
  reloadWeapon = _reloadWeapon,
  toggleShield = _toggleShield,
  rollShieldActivation = _rollShieldActivation,
  repairShield = _repairShield,
  rollInfoguard = _rollInfoguard,
  showDelegateTestPicker = _showDelegateTestPicker
} = {}) {
  on(root, ".weapon-equip-cb", "change", async ev => {
    const cb       = ev.currentTarget;
    const item     = actor.items.get(cb.dataset.itemId);
    await equipItem(item, cb.checked);
    // Откат при отказе (руки заняты / не хватило ОД на Взять, см. equipItem
    // выше): update тогда не происходит, чекбокс должен вернуться к
    // фактическому system.equipped, а не остаться в кликнутом состоянии.
    if (item) cb.checked = !!item.system.equipped;
  });

  // ── Граната на разгрузке: сорвать чеку и детонировать на месте (стр. 27) ──
  on(root, ".weapon-grenade-pin-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) useDetonateGrenadeInRig(actor, item);
  });

  // ── Гололит: брифинг Tech-Use+0, час подготовки → +10 Command (стр. 256) ──
  on(root, ".hololith-briefing-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) useHololithBriefing(actor, item);
  });

  // ── Импровизированное Оружие / Метание обычным предметом (стр. 27-28) ────
  on(root, ".improvised-swing-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) useSwingItem(actor, item);
  });
  on(root, ".improvised-throw-btn", "click", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) useThrowItem(actor, item);
  });

  on(root, ".armor-equip-cb", "change", async ev => {
    const itemId   = ev.currentTarget.dataset.itemId;
    const equipped = ev.currentTarget.checked;
    await equipItem(actor.items.get(itemId), equipped);
  });

  // Носимое снаряжение (wdbc-9h7g) — тот же тумблер и тот же equipItem, что у
  // оружия и брони: противогаз, плащ, откатная перчатка дают свою механику
  // только надетыми. Проверки рук и жёсткой брони внутри equipItem снаряжения
  // не касаются — они смотрят на тип предмета.
  on(root, ".gear-equip-cb", "change", async ev => {
    const itemId   = ev.currentTarget.dataset.itemId;
    const equipped = ev.currentTarget.checked;
    await equipItem(actor.items.get(itemId), equipped);
  });

  // Три статуса снаряжения (wdbc-6rj): «Хранится» — отдельная ось от
  // Экипировано/Надето выше, не учитывается в Нагрузке (rules/character.mjs).
  // Оружие/Броня/Снаряжение/Препараты/Инструменты/Боеприпасы — общий тумблер,
  // без своих проверок рук/ОД, в отличие от equipItem.
  on(root, ".item-stored-cb", "change", async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "system.stored": ev.currentTarget.checked });
  });
  // Рука щита-перчатки (Руническая Перчатка, стр. 242): флаг shieldHand, «main» | «off».
  on(root, ".shield-hand-select", "change", async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "flags.warhammer-dbc.shieldHand": ev.currentTarget.value });
  });

  // ── Ручные щиты (стр. 215) ───────────────────────────────────────────
  // Рука определяет, какая «Р1» в зонах защиты; «поднять щит» включает зоны,
  // указанные в скобках (они прикрываются лишь осознанным движением).
  on(root, ".shield-hand-btn", "click", async ev => {
    ev.preventDefault();
    const el = ev.currentTarget;
    await setShieldHand(actor.items.get(el.dataset.itemId), el.dataset.hand);
  });
  // Рука оружия (module/apps/hud.mjs читает weaponHand для карточек правая/левая).
  on(root, ".weapon-hand-btn", "click", async ev => {
    ev.preventDefault();
    const el = ev.currentTarget;
    await setWeaponHand(actor.items.get(el.dataset.itemId), el.dataset.hand);
  });
  on(root, ".shield-raise-btn", "click", async ev => {
    ev.preventDefault();
    await toggleShieldRaised(actor.items.get(ev.currentTarget.dataset.itemId));
  });
  on(root, ".shield-form-select", "change", async ev => {
    ev.stopPropagation();
    await actor.items.get(ev.currentTarget.dataset.itemId)?.update({ "system.shieldForm": ev.currentTarget.value });
  });
  on(root, ".shield-variant-btn", "click", async ev => {
    ev.preventDefault();
    const el = ev.currentTarget;
    await actor.items.get(el.dataset.itemId)?.setFlag("warhammer-dbc", "shieldVariant", Number(el.dataset.variant));
  });
  on(root, ".shield-dendrite-btn", "click", async ev => {
    ev.preventDefault();
    await toggleDendriteShield(actor, actor.items.get(ev.currentTarget.dataset.itemId));
  });

  on(root, ".weapon-reload-btn", "click", async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await reloadWeapon(actor, item);
  });

  // Смена магазина Комби-/Шторм-Болтера — свободное действие, ОД не тратит (core стр. 171).
  on(root, ".weapon-mag-switch", "click", async ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!hasTwinMagazines(item)) return;
    await item.update(switchMagazinePatch(item, effectiveClipMax(item.system.magazineMax, getModEffects(actor, item)) || 0));
  });

  on(root, ".weapon-ammo-select", "change", async ev => {
    const itemId = ev.currentTarget.dataset.itemId;
    const ammoId = ev.currentTarget.value;
    await setWeaponLoadedAmmo(actor.items.get(itemId), ammoId);
  });

  on(root, ".shield-row", "dblclick", ev => {
    if (ev.target?.closest?.("button")) return;
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = actor.items.get(itemId);
    if (item) item.sheet.render(true);
  });

  on(root, ".shield-toggle-btn, .shield-roll-btn, .shield-repair-btn", "contextmenu", ev => {
    ev.stopPropagation();
  });

  on(root, ".shield-toggle-btn", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = actor.items.get(itemId);
    if (item) await toggleShield(actor, item);
  });

  on(root, ".shield-roll-btn", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = actor.items.get(itemId);
    if (item) await rollShieldActivation(actor, item);
  });

  on(root, ".shield-repair-btn", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const itemId = ev.currentTarget.dataset.itemId;
    const item   = actor.items.get(itemId);
    if (item) await repairShield(actor, item);
  });

  // ── Улучшения и системы на носителе (инлайн-выпадашка в строке носителя) ──
  on(root, ".gear-mod-install", "change", async ev => {
    ev.stopPropagation();
    const sel = ev.currentTarget;
    const mod = actor.items.get(sel.dataset.itemId);
    // Отказ (Полевая Сборка) — выпадашка возвращается к прежнему носителю.
    if (!await installGearMod(mod, sel.value) && mod) sel.value = mod.system?.installedOn ?? "";
  });

  on(root, ".gear-mod-uninstall", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await uninstallGearMod(actor.items.get(ev.currentTarget.dataset.itemId));
  });

  // ── Рунические вязи (core стр. 433–434): носитель, сторона, держатель, «на виду» ──
  // Смена у одной вязи меняет, какая из пары на предмете действует, — эффекты
  // пересобираются у всех вязей актора.
  const weaveUpdate = async (ev, patch) => {
    ev.stopPropagation();
    const weave = actor.items.get(ev.currentTarget.dataset.itemId);
    if (weave?.type !== "runicWeave") return;
    await weave.update(typeof patch === "function" ? patch(weave, ev.currentTarget) : patch);
    for (const w of actor.items.filter(i => i.type === "runicWeave")) await syncItemEffectsDisabled(w);
  };
  on(root, ".weave-host-select", "change", ev => weaveUpdate(ev, (w, sel) => sel.value
    ? { "system.installedOnType": "carrier", "system.installedOn": sel.value }
    : { "system.installedOn": "", "system.active": false }));
  on(root, ".weave-pos-select", "change", ev => weaveUpdate(ev, (w, sel) => ({ "system.wornPosition": sel.value })));
  on(root, ".weave-active-toggle", "click", ev => { ev.preventDefault(); return weaveUpdate(ev, w => ({ "system.active": !w.system.active })); });
  on(root, ".weave-exposed-cb", "change", ev => weaveUpdate(ev, (w, cb) => ({ "system.exposed": cb.checked })));

  // Аблативное Укрепление (Талант Стойкости): «Обслужить (1 ч)» — заряды прочности брони = I.b.
  on(root, ".armor-hardening-btn", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await maintainArmorForHardening(actor, actor.items.get(ev.currentTarget.dataset.itemId));
  });

  on(root, ".armormod-active-toggle", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await toggleGearModActive(actor.items.get(ev.currentTarget.dataset.itemId));
  });

  // Бласт Модуль (core стр. 171): износ режима «пока не будет починено сменой работы (без теста)».
  on(root, ".weapon-mod-wear-repair", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await repairModWear(actor.items.get(ev.currentTarget.dataset.itemId));
  });

  // Древкопушка / Ствол-рукоятка (core стр. 222, вариант Б): встроить ствол в носитель или извлечь.
  on(root, ".weapon-mod-integrate", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const mod = actor.items.get(ev.currentTarget.dataset.itemId); // до await: потом currentTarget — null (QA 08.12)
    const { toggleIntegratedGun } = await import("../../combat/integrated-gun.mjs");
    await toggleIntegratedGun(actor, mod);
  });

  // Комби-Болтер (core стр. 171): «Заменить ствол» / «⏏ Извлечь» подствольника без мода Комби.
  on(root, ".weapon-replace-barrel", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const host = actor.items.get(ev.currentTarget.dataset.itemId); // до await: потом currentTarget — null
    const { toggleBarrelSwap } = await import("../../combat/integrated-gun.mjs");
    await toggleBarrelSwap(actor, host);
  });

  // Заряды мода (И-7): бак Прометеева Поля, Ядовитый Желоб, батарея Подавителя Инерции.
  on(root, ".weapon-mod-recharge", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await rechargeWeaponMod(actor.items.get(ev.currentTarget.dataset.itemId));
  });

  // Инфограждение прямо из строки таблицы (wdbc-0rka) — та же пара кнопок,
  // что уже на вкладке ТЕХ (tabs/tech.mjs) и на листе предмета
  // (infoguard.hbs), просто третья точка входа к тем же функциям.
  on(root, ".gear-infoguard-roll-btn", "click", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) rollInfoguard(item);
  });
  on(root, ".gear-infoguard-delegate-btn", "click", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    showDelegateTestPicker(actor, {
      title: `Делегировать Инфограждение: ${item.name}`, kind: "infoguard",
      label: `Инфограждение: ${item.name}`, buttonLabel: "Наложить Инфограждение",
      extra: { itemId: item.id }
    });
  });
}
