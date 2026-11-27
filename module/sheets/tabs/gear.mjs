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
import { heavyBodyArmourBan } from "../../rules/heavy-body.mjs";
import { brokenChainsArmourBan } from "../../rules/wild-psyker-talents.mjs";
import { rollInfoguard as _rollInfoguard } from "../../apps/infoguard.mjs";
import { showDelegateTestPicker as _showDelegateTestPicker } from "../../rules/delegate-test.mjs";
import { useDetonateGrenadeInRig } from "../../combat/draw-action.mjs";
import { useHololithBriefing } from "../../combat/hololith-briefing.mjs";
import { useSwingItem, useThrowItem } from "../../combat/improvised-item.mjs";
import { spendActionPoints } from "../../combat/action-economy.mjs";
import { quickDrawFree } from "../../combat/quick-draw.mjs";
import { releaseRunAndGunLock } from "../../combat/free-shot.mjs";
import { drawFireOfferHtml } from "../../combat/free-shot.mjs";
import { maintainArmorForHardening } from "../../combat/ablative-hardening.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { postTestCard } from "../../helpers/test-card.mjs";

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
    ? (heavyBodyArmourBan(item.parent, item) || brokenChainsArmourBan(item.parent, item)) : "";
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
  if (!item || !hostId) return;
  await item.update({ "system.installedOn": hostId });
  await syncItemEffectsDisabled(item);
}

/** Снятие с носителя: заодно выключает включаемую систему — бонусы не должны висеть. */
export async function uninstallGearMod(item) {
  if (!item) return;
  await item.update({ "system.installedOn": "", "system.active": false });
  await syncItemEffectsDisabled(item, false);
}

/** Вкл/выкл включаемой системы: её бонусы учитываются только во включённом состоянии. */
export async function toggleGearModActive(item) {
  if (!item) return;
  await item.update({ "system.active": !item.system.active });
  await syncItemEffectsDisabled(item);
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
  on(root, ".shield-dendrite-btn", "click", async ev => {
    ev.preventDefault();
    await toggleDendriteShield(actor, actor.items.get(ev.currentTarget.dataset.itemId));
  });

  on(root, ".weapon-reload-btn", "click", async ev => {
    const item = actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await reloadWeapon(actor, item);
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
    await installGearMod(actor.items.get(ev.currentTarget.dataset.itemId), ev.currentTarget.value);
  });

  on(root, ".gear-mod-uninstall", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await uninstallGearMod(actor.items.get(ev.currentTarget.dataset.itemId));
  });

  // Аблативное Укрепление (Талант Стойкости): «Обслужить (1 ч)» — заряды прочности брони = I.b.
  on(root, ".armor-hardening-btn", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await maintainArmorForHardening(actor, actor.items.get(ev.currentTarget.dataset.itemId));
  });

  on(root, ".armormod-active-toggle", "click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    await toggleGearModActive(actor.items.get(ev.currentTarget.dataset.itemId));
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
