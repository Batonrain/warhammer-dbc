import { _buildAmmoModString, _buildAmmoModDetails, _getAmmoSpent, esc } from "../helpers/utils.mjs";
import { postTestCard, outcomeHtml } from "../helpers/test-card.mjs";
import { actionPointsOn, spendActionPoints, effectiveActionPointsMax, isEncounterActive, hasActionEconomy } from "./action-economy.mjs";
import { hasSpeedTalent, rapidReloadApCost } from "../rules/speed-talents.mjs";
import { fullyArmedReloadApCost } from "./fully-armed.mjs";
import { profileHasOwnMagazine, sysWithProfileFire, profileFireUpdate } from "./weapon-profiles.mjs";
import { chamberInAvailable, chamberInBlockReason, CHAMBER_IN_FLAG } from "../rules/gunner-talents.mjs";
import { ammoFitsWeapon } from "../rules/ammo-override.mjs";
import { weaponHandsRequired, handsOccupied } from "../rules/hands.mjs";
import { ordinatorLoader, ordinatorLoaderCost } from "../rules/secutor-talents.mjs";
import { getModEffects, effectiveClipMax } from "./weapon-mods.mjs";
import { helicalReloadAp } from "../rules/integrated-gun.mjs";
import { modReloadAp, magazineAfterReload, rapidReloadAllowed } from "../rules/weapon-mod-reload.mjs";
import { roundKeyOf } from "../rules/resource-pools.mjs";

/** Флаг оружия: Раунд, в котором Rapid Reload уже ускорил Перезарядку (Ракетный Барабан). */
const RAPID_RELOAD_ROUND_FLAG = "rapidReloadRound";

/**
 * Полный магазин ствола: у основного — с модификациями (Барабанный Магазин ×2),
 * как на листе; у второго ствола комби-оружия (свой магазин в профиле) — как
 * записан: модификации стоят на основном стволе.
 */
function clipMaxOf(actor, weapon, sys, ownIdx) {
  return ownIdx >= 0 ? (Number(sys.magazineMax) || 0) : effectiveClipMax(sys.magazineMax, getModEffects(actor, weapon));
}

/**
 * Стоимость Перезарядки в ОД по книжному полю system.reload (стр. 35,
 * wdbc-x1nz.2.54, «Действие: Зависит от оружия»): «½» → Полудействие (1 ОД),
 * целое N → N Полных действий (2×N ОД). Не влезает в один Ход (Барабанный
 * Магазин: Rld 2 = 4 ОД при 2 ОД за Ход) — идёт Длительным действием (стр. 12)
 * по частям, см. reloadStep и _reloadWeapon (возврат QA 30.11; раньше такая
 * перезарядка блокировалась целиком и в бою была невозможна вовсе).
 *
 * Прочие форматы этого поля в паках («–»/пусто — не перезаряжается вовсе,
 * «¼», «N×M» — почти исключительно у оружия техники, «†» — сноска на
 * особое правило конкретного оружия без числа вовсе) не имеют однозначного
 * числового смысла для одиночного ОД-бюджета персонажа — перезарядка таким
 * оружием остаётся бесплатной, как было до этой правки (честный остаток, не
 * гадаем число за книгу).
 * @returns {number} 0 — бесплатно
 */
export function reloadApCost(reloadField, modFullActions = 0) {
  const raw = String(reloadField ?? "").trim();
  // Модификация «Rld +N» (Барабанный Магазин, стр. 200) — N Полных действий
  // сверху; к нечисловому полю (бесплатная перезарядка) не прибавляется.
  const add = 2 * (Number(modFullActions) || 0);
  if (raw === "½") return Math.max(0, 1 + add);
  if (/^\d+$/.test(raw)) return Math.max(0, Number(raw) * 2 + add);
  return 0;
}

/** Флаг оружия: перезарядка дольше Хода идёт по частям (возврат QA 30.11, Барабанный Магазин). */
/** Питание отсоединено Саботажем: сколько патронов вернётся при подсоединении. */
export const FEED_DISCONNECTED_FLAG = "feedDisconnected";
export const RELOAD_PROGRESS_FLAG = "reloadProgress";

/**
 * Шаг перезарядки, которая не влезает в один Ход (Длительное действие, стр. 12):
 * за Ход вносится не больше perTurn ОД, сделанное копится до need.
 * @param {{need:number, paid?:number}} progress
 * @param {number} perTurn ОД за Ход
 * @returns {{pay:number, paid:number, done:boolean, left:number}}
 */
export function reloadStep({ need, paid = 0 }, perTurn) {
  const total = Math.max(0, Number(need) || 0);
  const before = Math.max(0, Number(paid) || 0);
  const pay = Math.max(0, Math.min(total - before, Math.max(1, Number(perTurn) || 0)));
  const after = before + pay;
  return { pay, paid: after, done: after >= total, left: Math.max(0, total - after) };
}

export function _getCompatibleAmmo(actor, weapon, sysOverride = null) {
  // Правило отбора (тип оружия + тег орудия у снарядов техники) — одно на лист и перезарядку.
  return actor.items.filter(i => ammoFitsWeapon(i, weapon, sysOverride));
}

/** Чем можно сменить боеприпас при полном магазине: подходящие, кроме заряженного, и с запасом. */
export function swapAmmoCandidates(compatAmmo, loadedAmmoId) {
  return (compatAmmo || []).filter(a => a.id !== loadedAmmoId && (Number(a.system?.quantity) || 0) > 0);
}

export async function _showAmmoSelectDialog(weapon, compatAmmo) {
  return new Promise(resolve => {
    let resolved = false;

    const options = compatAmmo.map(a => {
      const qty  = a.system.quantity || 0;
      const mods = _buildAmmoModString(a.system);
      return `<option value="${a.id}" ${qty <= 0 ? "disabled" : ""}>
        ${esc(a.name)} (${qty} маг.)${mods ? " — " + mods : ""}
      </option>`;
    }).join("");

    new Dialog({
      title: `Перезарядка: ${weapon.name}`,
      content: `
        <form style="padding:8px;">
          <div style="font-size:0.88em;font-weight:bold;color:var(--wh-text-mid);
                      margin-bottom:6px;">Выберите боеприпасы:</div>
          <select id="ammo-choice" style="width:100%;padding:4px;
            background:var(--wh-input-bg);border:1px solid var(--wh-border);
            font-family:inherit;font-size:0.88em;">${options}</select>
          <div id="ammo-preview" style="margin-top:6px;font-size:0.82em;
            color:#5a4a30;padding:4px 6px;background:rgba(0,0,0,0.05);
            border-left:3px solid var(--wh-border);min-height:20px;"></div>
        </form>`,
      buttons: {
        reload: {
          icon:  '<i class="fas fa-redo"></i>',
          label: "Зарядить",
          callback: html => {
            if (!resolved) {
              resolved = true;
              const id = html.find("#ammo-choice").val();
              resolve(compatAmmo.find(a => a.id === id) || null);
            }
          }
        },
        cancel: {
          label: "Отмена",
          callback: () => { if (!resolved) { resolved = true; resolve(null); } }
        }
      },
      default: "reload",
      render: html => {
        const preview   = html.find("#ammo-preview");
        const doPreview = () => {
          const id   = html.find("#ammo-choice").val();
          const ammo = compatAmmo.find(a => a.id === id);
          if (!ammo) { preview.html(""); return; }
          preview.html(_buildAmmoModDetails(ammo.system) || "<em>Нет описания.</em>");
        };
        html.find("#ammo-choice").on("change", doPreview);
        doPreview();
      },
      close: () => { if (!resolved) { resolved = true; resolve(null); } }
    }, { classes: ["dialog","wh-ammo-dialog"], width: 380 }).render(true);
  });
}

/** Руки, метка «раз в Ход» и запрещающий мод (Буллпап: «Chamber In… не работают») для chamberInBlockReason. */
function chamberInContext(actor, weapon) {
  return {
    handsNeeded: weaponHandsRequired(weapon, actor),
    freeHands: handsOccupied(actor, { exclude: weapon.id }).free,
    usedThisTurn: !!actor.getFlag?.("warhammer-dbc", CHAMBER_IN_FLAG),
    modBlocked: [...(actor.items ?? [])].some(i => i.type === "weaponMod" && i.system?.installedOn === weapon.id
      && /bullpup|буллпап/i.test(String(i.name ?? "")))
  };
}

/**
 * Досылание (Талант Стрелка «Chamber In», rules/gunner-talents.mjs): +1 патрон в
 * магазин свободным действием, раз в Ход; запас магазинов НЕ уменьшается
 * (решение владельца 24.10.2026). Условия рук и типа оружия — chamberInBlockReason.
 * @returns {Promise<boolean>} досыл состоялся
 */
export async function chamberInRound(actor, weapon, { profileIdx = null } = {}) {
  const pIdx   = Number(profileIdx ?? weapon.getFlag?.("warhammer-dbc", "hudProfile") ?? -1);
  const prof   = pIdx >= 0 ? weapon.system.profiles?.[pIdx] : null;
  const ownIdx = profileHasOwnMagazine(prof) ? pIdx : -1;
  const sys    = ownIdx >= 0 ? sysWithProfileFire(weapon.system, prof) : weapon.system;
  const barrel = ownIdx >= 0 ? `${weapon.name} (${prof.label || "второй ствол"})` : weapon.name;
  if (!chamberInAvailable(actor, weapon)) {
    ui.notifications.warn(`Досылание: ${barrel} не подходит (нужен Талант и оружие на отдельных патронах).`);
    return false;
  }
  const maxMag = clipMaxOf(actor, weapon, sys, ownIdx);
  const reason = chamberInBlockReason(weapon, {
    ...chamberInContext(actor, weapon),
    magazineCur: sys.magazineCur, magazineMax: maxMag
  });
  if (reason) {
    ui.notifications.warn(`Досылание: ${reason}.`);
    return false;
  }
  const newMag = (Number(sys.magazineCur) || 0) + 1;
  await weapon.update(ownIdx >= 0
    ? profileFireUpdate(weapon, ownIdx, { magazineCur: newMag })
    : { "system.magazineCur": newMag });
  await actor.setFlag("warhammer-dbc", CHAMBER_IN_FLAG, true);
  await postTestCard(actor, {
    title: `Досылание — ${esc(barrel)}`,
    lines: [`<div class="roll-damage-meta">Свободное действие, раз в Ход: патрон с бандольера или пояса; запас магазинов не уменьшается.</div>`],
    outcome: outcomeHtml(true, `Заряд <b>${newMag}/${maxMag}</b>`)
  }, { sound: false });
  return true;
}

/** Предложить Досылание вместо полной перезарядки (Dialog v1, как выбор боеприпасов выше). */
function _askChamberIn(barrel, cur, max) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    new Dialog({
      title: `Досылание: ${barrel}`,
      content: `<div style="padding:8px;font-size:0.9em;">Магазин ${cur}/${max}. Дослать один патрон свободным действием (Талант «Досылание», раз в Ход; запас магазинов не тратится) или перезарядить целиком?</div>`,
      buttons: {
        chamber: { icon: '<i class="fas fa-bullseye"></i>', label: "Дослать 1 патрон", callback: () => finish("chamber") },
        reload:  { icon: '<i class="fas fa-redo"></i>', label: "Перезарядить", callback: () => finish("reload") }
      },
      default: "chamber",
      close: () => finish(null)
    }, { classes: ["dialog"], width: 380 }).render(true);
  });
}

/** Пальцевое оружие (core): «Перезарядка: тест Tech-Use−10 и ½ смены работы» — текстом в «Особом». */
export const isDigitalRecharge = sys => /Перезарядка:\s*тест Tech-Use\s*[−-]\s*10 и ½ смены работы/i.test(String(sys?.special ?? ""));
export const DIGITAL_RECHARGE_SECONDS = 4 * 3600;

/** Перезарядка пальцевого оружия: вне боя, Tech-Use−10; успех — полный заряд; ½ смены (4 ч) в любом случае. */
async function rechargeDigital(actor, weapon, barrel, curMag, maxMag) {
  if (curMag >= maxMag) return ui.notifications.info(`${barrel}: заряд уже полон (${curMag}/${maxMag}).`);
  if (isEncounterActive()) return ui.notifications.warn(`${barrel}: перезарядка занимает ½ смены работы (4 ч) — только вне боя.`);
  const { rollTestCard } = await import("./duelist-tests.mjs");
  const { skillTotalWith } = await import("./mech1-rolls.mjs");
  const { advanceWorldClock } = await import("../helpers/world-clock.mjs");
  const clock = await advanceWorldClock(DIGITAL_RECHARGE_SECONDS);
  const res = await rollTestCard(actor, {
    icon: "🔧", title: `Перезарядка «${esc(weapon.name)}»`, label: "Tech-Use",
    base: skillTotalWith(actor, { skill: "techUse" }) ?? 0, mod: -10, modLabel: "пальцевое оружие",
    ctx: { kind: "skill", char: "int", skill: "techUse" },
    lines: r => [r.success ? `Заряжено: ${maxMag}/${maxMag}.` : "Не вышло — заряд прежний.", clock]
  });
  if (res?.success) await weapon.update({ "system.magazineCur": maxMag });
  return res;
}

/**
 * Перезарядка. У комби-оружия (wdbc-jho9) заряжается ствол, выбранный сейчас
 * профилем в HUD (флаг hudProfile), если у этого профиля свой ствол: свой
 * магазин, свои боеприпасы (weaponType профиля), свой срок перезарядки.
 */
export async function _reloadWeapon(actor, weapon, { profileIdx = null } = {}) {
  const pIdx   = Number(profileIdx ?? weapon.getFlag?.("warhammer-dbc", "hudProfile") ?? -1);
  const prof   = pIdx >= 0 ? weapon.system.profiles?.[pIdx] : null;
  const ownIdx = profileHasOwnMagazine(prof) ? pIdx : -1;
  const sys    = ownIdx >= 0 ? sysWithProfileFire(weapon.system, prof) : weapon.system;
  const barrel = ownIdx >= 0 ? `${weapon.name} (${prof.label || "второй ствол"})` : weapon.name;
  const maxMag = clipMaxOf(actor, weapon, sys, ownIdx);
  const curMag = sys.magazineCur || 0;
  const needed = maxMag - curMag;

  // Саботаж: лента/кабель отсоединены (combat/clear-jam.mjs) — перезарядка подсоединяет тот же запас, боеприпас не тратится.
  const reconnect = ownIdx < 0 ? weapon.getFlag?.("warhammer-dbc", FEED_DISCONNECTED_FLAG) : null;
  const reconnecting = reconnect != null;

  if (ownIdx < 0 && !reconnecting && isDigitalRecharge(sys)) return rechargeDigital(actor, weapon, barrel, curMag, maxMag);

  // Полный магазин — перезарядка только сменой боеприпаса (новое оружие из пака всегда полное:
  // без этого первое заряжание Фторированным/спецпатронами молча не происходило, QA L7 12.12).
  const swapAmmo = needed <= 0 && maxMag > 0 && !reconnecting ? swapAmmoCandidates(_getCompatibleAmmo(actor, weapon, sys), sys.loadedAmmoId) : [];
  if (needed <= 0 && !swapAmmo.length) {
    ui.notifications.info(`${barrel}: магазин уже полон (${curMag}/${maxMag}).`);
    return;
  }

  // Досылание: у носителя Таланта и при выполненных условиях (руки, раз в Ход, тип оружия) —
  // сначала предлагаем дослать один патрон; отказ — обычная перезарядка.
  if (!swapAmmo.length && !reconnecting && chamberInAvailable(actor, weapon) && !chamberInBlockReason(weapon, {
        ...chamberInContext(actor, weapon),
        magazineCur: curMag, magazineMax: maxMag })) {
    const choice = await _askChamberIn(barrel, curMag, maxMag);
    if (choice === null) return;
    if (choice === "chamber") { await chamberInRound(actor, weapon, { profileIdx: pIdx }); return; }
  }

  const compatAmmo = _getCompatibleAmmo(actor, weapon, sys);
  if (!reconnecting && !compatAmmo.length) {
    ui.notifications.warn(`Нет подходящих боеприпасов для ${barrel}!`);
    return;
  }

  const loadedAmmoId = sys.loadedAmmoId;
  let preferredAmmo  = loadedAmmoId
    ? compatAmmo.find(a => a.id === loadedAmmoId)
    : null;

  // Смена боеприпаса при полном магазине — всегда через окно выбора: отмена ничего не стоит.
  if (swapAmmo.length) {
    preferredAmmo = await _showAmmoSelectDialog(weapon, swapAmmo);
    if (!preferredAmmo) return;
  }

  if (!reconnecting && !preferredAmmo && compatAmmo.length === 1) {
    preferredAmmo = compatAmmo[0];
  }

  if (!reconnecting && !preferredAmmo) {
    preferredAmmo = await _showAmmoSelectDialog(weapon, compatAmmo);
    if (!preferredAmmo) return;
  }

  const ammoQty = preferredAmmo?.system?.quantity || 0;
  const ammoKey = preferredAmmo?.id ?? "reconnect";

  if (!reconnecting && ammoQty <= 0) {
    ui.notifications.warn(`${preferredAmmo.name}: нет боеприпасов!`);
    return;
  }

  // Стр. 35, wdbc-x1nz.2.54: ОД списываются ПОСЛЕ выбора боеприпаса — отмена
  // диалога выбора выше ничего не стоит, только реально начатая перезарядка.
  // Быстрая Перезарядка: время перезарядки вдвое (окр.▼) — в ОД, ½ → свободно.
  // Во Всеоружии (−1 ОД вплоть до ½) и Быстрая Перезарядка (вдвое) НЕ
  // складываются — берётся лучшая из двух (решение владельца 24.10.2026, 62-0252 Q3).
  // Моды (И-3): Rld ×2 до 10 (Древкопушка, Ствол-рукоятка), Дуплюс — переворот связки вдвое быстрее,
  // Ракетный Барабан — по одной ракете и Rapid Reload раз в Раунд (rules/weapon-mod-reload.mjs). Тандем и
  // встроенный ствол — моды самого ствола (getActiveMods по профилю); второй ствол комби-оружия — как
  // раньше, только «Rld +N» модов основного (ревью 01.12).
  const ownGuest = !!(prof?.tandem || prof?.integrated);
  const modFx = (ownIdx >= 0 && !ownGuest)
    ? { reloadMod: getModEffects(actor, weapon).reloadMod }
    : getModEffects(actor, weapon, { profile: ownIdx >= 0 ? prof : null }); // штык: магазин и моды винтовки
  const duplusMod = modFx.duplusModId ? actor.items.get(modFx.duplusModId) : null;
  const duplusFlip = !!duplusMod && !duplusMod.system?.duplusFlipped;
  // Спиральный Магазин с подствольником (core стр. 200, решение Сергея 08.12): Rld магазина = ½ Rld подствольника,
  // но не ниже своей.
  const ownCost = modReloadAp(reloadApCost(sys.reload, modFx.reloadMod), modFx, { duplusFlip });
  const baseCost = ownIdx < 0 ? helicalReloadAp(weapon, ownCost) : ownCost;
  // Ординатор: технический + манипулирующий мехадендриты работают Заряжающим (Rld −1).
  // Складывается с прочими ускорениями (решение Сергея 21.11.2026): сперва Rld −1,
  // потом лучшее из Быстрой Перезарядки и Во Всеоружии (те двое между собой не складываются).
  const loaderCost = baseCost > 0 && ordinatorLoader(actor) ? ordinatorLoaderCost(baseCost) : baseCost;
  const loader = loaderCost < baseCost;
  const rKey = roundKeyOf(game.combat);
  const rapidOk = rapidReloadAllowed(modFx, weapon.getFlag?.("warhammer-dbc", RAPID_RELOAD_ROUND_FLAG), rKey);
  const rapidCost = loaderCost > 0 && rapidOk && hasSpeedTalent(actor, "rapidReload") ? rapidReloadApCost(loaderCost) : loaderCost;
  const armedCost = fullyArmedReloadApCost(actor, weapon, loaderCost);
  const apCost = Math.min(rapidCost, armedCost, loaderCost);
  const rapid = rapidCost < loaderCost && rapidCost === apCost;
  const armed = armedCost < loaderCost && armedCost === apCost && !rapid;
  // Дольше Хода (Барабанный Магазин: Rld 2 = 4 ОД при 2 ОД за Ход) — Длительное действие
  // (стр. 12): по 2 ОД за Ход, сделанное копится на оружии, магазин встаёт на последнем шаге.
  const perTurn = effectiveActionPointsMax(actor);
  const progKey = `${RELOAD_PROGRESS_FLAG}${ownIdx >= 0 ? ownIdx : ""}`;
  const prev = weapon.getFlag?.("warhammer-dbc", progKey);
  const multiTurn = apCost > 0 && actionPointsOn() && isEncounterActive() && hasActionEconomy(actor) && perTurn > 0 && apCost > perTurn;
  if (multiTurn) {
    const progress = (prev && prev.ammoId === ammoKey && Number(prev.need) === apCost) ? prev : { need: apCost, paid: 0, ammoId: ammoKey };
    // Вносится то, что есть в этом Ходу (не больше ОД за Ход): полудействие уже потрачено — шаг меньше.
    const avail = Number(actor.system?.actionPoints?.value) || 0;
    const step = reloadStep(progress, avail > 0 ? Math.min(perTurn, avail) : perTurn);
    if (!await spendActionPoints(actor, step.pay, { physical: true, sustained: true })) {
      return ui.notifications.warn(`⚠️ ${barrel}: не хватает ОД на шаг перезарядки (нужно ${step.pay}).`);
    }
    if (!step.done) {
      await weapon.setFlag("warhammer-dbc", progKey, { need: apCost, paid: step.paid, ammoId: ammoKey });
      return postTestCard(actor, {
        title: `Перезарядка — ${esc(barrel)}`,
        lines: [`<div class="roll-damage-meta">Перезарядка дольше Хода (${apCost} ОД) — Длительное действие: сделано ${step.paid} из ${apCost} ОД. В следующий Ход нажмите «Перезарядить» снова — осталось ${step.left} ОД.</div>`],
        outcome: outcomeHtml(true, "Перезарядка идёт")
      }, { sound: false });
    }
    await weapon.unsetFlag?.("warhammer-dbc", progKey);
  } else if (apCost > 0 && !await spendActionPoints(actor, apCost, { physical: true })) {
    return ui.notifications.warn(`⚠️ ${barrel}: не хватает ОД на перезарядку (нужно ${apCost}).`);
  } else if (prev) {
    await weapon.unsetFlag?.("warhammer-dbc", progKey);
  }

  if (reconnecting) {
    const back = Math.min(maxMag, Number(reconnect) || 0);
    await weapon.update({ "system.magazineCur": back, [`flags.warhammer-dbc.-=${FEED_DISCONNECTED_FLAG}`]: null });
    return postTestCard(actor, {
      title: `Перезарядка — ${esc(barrel)}`,
      lines: [`<div class="roll-damage-meta">Питание подсоединено заново: ${back}/${maxMag}, боеприпас не потрачен.</div>`],
      outcome: outcomeHtml(true, "Питание подсоединено")
    }, { sound: false });
  }

  // По правилам системы: 1 предмет-боеприпас = 1 полный магазин. Перезарядка
  // вставляет свежий магазин (заполняет до максимума) и тратит 1 единицу запаса.
  // Ракетный Барабан: «Перезарядка заряжает только одну ракету» (1 предмет = 1 ракета).
  const newMag = magazineAfterReload(curMag, maxMag, modFx);
  const newQty = ammoQty - 1;

  await weapon.update(ownIdx >= 0
    ? profileFireUpdate(weapon, ownIdx, { magazineCur: newMag, loadedAmmoId: preferredAmmo.id })
    : { "system.magazineCur": newMag, "system.loadedAmmoId": preferredAmmo.id,
        ...(rapid && modFx.rapidReloadOncePerRound && rKey ? { [`flags.warhammer-dbc.${RAPID_RELOAD_ROUND_FLAG}`]: rKey } : {}) });
  await preferredAmmo.update({ "system.quantity": newQty });
  // Смена боеприпаса при полном магазине: вынутый полный магазин — снова 1 предмет запаса.
  const swappedOut = swapAmmo.length && !modFx.reloadOneRound && loadedAmmoId ? actor.items.get(loadedAmmoId) : null;
  if (swappedOut) await swappedOut.update({ "system.quantity": (Number(swappedOut.system?.quantity) || 0) + 1 });
  // Дуплюс: перевёрнута связка — следующая смена обычная; вставлена новая связка — снова можно перевернуть.
  if (duplusMod) await duplusMod.update({ "system.duplusFlipped": duplusFlip });
  // Фторированное топливо (core стр. 206): при Перезарядке — облако газа на операторе (новое или вынутое топливо).
  { const { fluorinatedCloud } = await import("./chem-ammo.mjs");
    const { isFluorinated } = await import("../rules/chem-ammo.mjs");
    const old = loadedAmmoId ? actor.items.get(loadedAmmoId) : null;
    const fuel = isFluorinated(preferredAmmo) ? preferredAmmo : (isFluorinated(old) ? old : null);
    if (fuel) await fluorinatedCloud(actor, weapon, "Перезарядка", fuel); }

  await postTestCard(actor, {
    title: `Перезарядка — ${esc(barrel)}`,
    lines: [`<div class="roll-damage-meta">
          Боеприпасы: <b>${esc(preferredAmmo.name)}</b>
        </div>`,
        ...(duplusFlip ? [`<div class="roll-damage-meta">Дуплюс: связка перевёрнута — Rld вдвое (окр.▼).</div>`] : []),
        ...(modFx.reloadOneRound ? [`<div class="roll-damage-meta">Ракетный Барабан: заряжена одна ракета.</div>`] : []),
        ...(loader ? [`<div class="roll-damage-meta">Ординатор: мехадендриты-Заряжающий, Rld −1: ${baseCost} → ${loaderCost} ОД.</div>`] : []),
        ...(rapid ? [`<div class="roll-damage-meta">Быстрая Перезарядка: ${loaderCost} → ${apCost} ОД. Пустой магазин выброшен под ноги.</div>`] : []),
        ...(armed ? [`<div class="roll-damage-meta">Во Всеоружии (Custom Grip): ${loaderCost} → ${apCost} ОД.</div>`] : [])],
    outcome: outcomeHtml(true, `
            Вставлен магазин · Заряд <b>${newMag}/${maxMag}</b> · В запасе: <b>${newQty}</b> маг.
          `),
    sections: [newQty === 0
      ? `<div class="roll-allout-note">Боеприпасы <b>${esc(preferredAmmo.name)}</b> закончились!</div>`
      : ""]
  }, { sound: false });
}