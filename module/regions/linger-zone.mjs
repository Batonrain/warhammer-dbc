// module/regions/linger-zone.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Свойство оружия «Остаётся» (Linger, корбук). Пользователь уточнил правило
//  дословно (сессия 24.08.2026) поверх краткой сводки из книги:
//
//  «Если у этого свойства есть только один рейтинг, то это X. Второй
//  рейтинг — Y — значит, что шаблон каждый Раунд в начале Хода стрелка
//  смещается на Y м (в случайном направлении согласно кубику смещения как
//  для взрыва, если не сказано иначе), нанося попадания по всем целям на
//  его пути.» + «Х — это сколько Раундов Encounter существует шаблон,
//  после чего в начале хода породившего этот лингер актора исчезает.»
//
//  Т.е. ОБА эффекта — и истечение срока, и дрейф — привязаны к одному и
//  тому же событию: началу Хода именно СТРЕЛКА (не любой смены Раунда и не
//  «начала хода токена внутри зоны» — тот отдельный, региональный триггер
//  ниже). Поэтому здесь два независимых механизма:
//    1. Region-события TOKEN_ENTER/TOKEN_TURN_START — «кто попал под зону
//       прямо сейчас» (любой токен, впервые за ход).
//    2. processShooterTurnStart(combatant), дёргается из hooks.mjs по
//       смене хода в бою — «жив ли ещё сам шаблон» и «пора ли дрейфовать»,
//       привязано именно к ходу СОЗДАТЕЛЯ зоны, а не к региону.
//
//  Родственный, но ДРУГОЙ механизм по сравнению с разовым Шаблоном
//  (module/combat/templates.mjs, wdbc-1pa.2): там Region эфемерный
//  (create:false, тестируется и сразу выбрасывается), здесь — настоящий,
//  ПЕРСИСТЕНТНЫЙ Region + RegionBehaviorType, по образцу уже готового
//  difficult-terrain.mjs — только зона не рисуется ГМом заранее, а
//  создаётся программно в момент атаки (та же геометрия из templates.mjs).
// ═══════════════════════════════════════════════════════════════════════════

import { tokensInRegion, pxPerMeter, tokenBaseShare } from "../combat/templates.mjs";
import { lingerEscapeAllowed, canStepOut, LINGER_ESCAPE_BONUS } from "../rules/linger-escape.mjs";
import { applyDamageToActor } from "../combat/damage.mjs";
import { SCATTER_ROSE } from "../combat/scatter.mjs";
import { esc } from "../helpers/utils.mjs";
import { triggerBlastAnimation } from "../integrations/autoanimations.mjs";
import { hasRuleFlag } from "../rules/flags.mjs";
import { hasAbility } from "../rules/ability-by-key.mjs";
import { collectTestMods } from "../rules/roll-mods.mjs";
import { testOutcome } from "../rules/roll-outcome.mjs";
import { postTestCard, rollStatLine } from "../helpers/test-card.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { killByCondition } from "../combat/condition-death.mjs";
import { spendActionPoints, hasActionEconomy, isEncounterActive, canSpendReaction, spendReaction } from "../combat/action-economy.mjs";
import { LINGER_MODES, vortexStep, naniteGrowth, NANITE_DEACTIVATE_MOD } from "./linger-special.mjs";
import { sendToGM } from "../helpers/gm-socket.mjs";
import { placeZoneRegion } from "./zone-place.mjs";

// Локус Упорства (стр. 30, wdbc-smc): актор с этой Возможностью полностью
// игнорирует шаблоны со свойством Linger — не задевается ни немедленным
// попаданием (TOKEN_ENTER/TOKEN_TURN_START), ни дрейфом зоны.
const IGNORE_LINGER_CAPABILITY = "ignore.lingerTemplates";

// Foundry v14: системные (не модульные) типы RegionBehavior регистрируются
// БЕЗ префикса пакета — "lingerZone", не "warhammer-dbc.lingerZone" (тот
// формат Foundry ожидает только от типов, объявленных МОДУЛЕМ, и падает на
// точке в ключе от системы — см. system.json → documentTypes.RegionBehavior).
export const LINGER_ZONE_TYPE = "lingerZone";

// Кого зона уже задела в этот Ход — синхронно, до записи hitLog в базу: смещение зоны бьёт
// токены само и тут же вызывает у Foundry «вошёл в регион» — без метки карточка приходила дважды
// (возврат QA 07.12, Вихревая). Ключ — сама зона (её поведение), внутри — tokenId → "раунд-ход".
const _hitNow = new WeakMap();
function claimHit(zone, tokenId, key) {
  const owner = zone.behavior ?? zone;
  let m = _hitNow.get(owner);
  if (!m) _hitNow.set(owner, (m = new Map()));
  if (m.get(tokenId) === key || zone.hitLog?.[tokenId] === key) return false;
  m.set(tokenId, key);
  return true;
}

export class LingerZoneBehaviorType extends foundry.data.regionBehaviors.RegionBehaviorType {

  /** @override */
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      // X — сколько «начал хода стрелка» шаблон переживает, прежде чем
      // исчезнуть на очередном начале его хода (см. заголовок файла).
      roundsTotal: new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      // Сколько раз уже сработало начало хода стрелка с момента создания.
      turnsPassed: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      // Y — на сколько метров дрейфует за одно срабатывание; 0 — не дрейфует.
      driftMeters: new fields.NumberField({ required: true, initial: 0, min: 0 }),
      // «Вперёд» (deg:0 розы смещения) для дрейфа — направление стрелок→точка
      // первого размещения, зафиксированное один раз при создании зоны
      // (после первого размещения «линии огня» уже нет, дальше — только
      // фиксированная система отсчёта).
      facingDeg: new fields.NumberField({ required: true, initial: 0 }),
      // Тот же damageData, что и «Применить урон» (module/combat/damage.mjs,
      // applyDamageToActor) — переиспользуется на каждого, кто впервые за ход
      // оказался в зоне («один бросок урона на всех», как и у самого Взрывного).
      damageData: new fields.ObjectField({ required: true, initial: {} }),
      // {[tokenId]: "round-turn"} — последний ход, когда токен уже получил
      // попадание от этой зоны; дедуп «впервые за ход».
      hitLog: new fields.ObjectField({ required: true, initial: {} }),
      // Linger «?» (Вихревая граната, наниты, стр. 187–188): зона без срока —
      // убирает её только собственное правило оружия.
      endless: new fields.BooleanField({ initial: false }),
      // Y кубиком («1d10», «1d5») — бросается на каждое смещение; пусто — driftMeters.
      driftFormula: new fields.StringField({ initial: "" }),
      // Особая зона: "vortex" — портал Вихревой, "nanite" — наниты Репликатора.
      mode: new fields.StringField({ initial: "" }),
      // Текущий радиус круга в метрах (наниты растут на 1 м после смещения).
      radiusMeters: new fields.NumberField({ initial: 0, min: 0 })
    };
  }

  /* ---------------------------------------- */
  //  Кто физически в зоне прямо сейчас — независимо от того, чей это ход.

  static async #onTrigger(event) {
    if (!game.users.activeGM?.isSelf) return; // один активный ГМ: два ГМа в сети дали бы две записи (аудит 25.12, п.15)
    const combat = game.combat;
    if (!combat) return; // «на поле боя» — вне боя зона не действует

    const { token } = event.data;
    const actor = token.actor;
    if (!actor) return;
    if (hasRuleFlag(actor, IGNORE_LINGER_CAPABILITY)) return;

    // Стр. 169: бьёт впервые за Ход вошедшего и закончившего в зоне свой Ход, но не чаще раза в Раунд.
    if (event.name === CONST.REGION_EVENTS.TOKEN_TURN_START) return;
    const key = `${event.data.round ?? combat.round}`;
    if (this.hitLog[token.id] === key) return; // уже задело в этот Раунд
    // Проклятая Клеть (combat/psy-tails.mjs): те же события — карточкой Snare (2), без урона.
    const cage = this.damageData.psyZone === "foulCage";
    if (!claimHit(this, token.id, key)) return; // уже задело смещением зоны
    if (cage) {
      await logHit(this, token.id, key);
      const { foulCageHit } = await import("../combat/psy-tails.mjs");
      await foulCageHit(actor, this.damageData);
      return;
    }

    await logHit(this, token.id, key);
    const zoneName = this.region?.name ?? "";
    const turnKey = `${combat.id}:${key}-${combat.turn}`;
    // Огонь и химия: вышел из зоны больше чем наполовину — тест отмены (+20), при Провале — Уклонение.
    if (lingerEscapeAllowed(this.damageData) && this.region && canStepOut(tokenBaseShare(token, this.region, movementEnd(event.data.movement)))) {
      if (await stepOutOfZone(actor, this.damageData, zoneName, turnKey)) return;
    } else if (await saltoEvades(actor, zoneName, turnKey)) return;
    await this._hitActor(actor);
    if (!this.behavior?.parent?.parent?.regions?.has?.(this.region?.id)) return; // зона уже снята — без анимации
    triggerBlastAnimation({
      attackerUuid: this.damageData.attackerUuid, itemUuid: this.damageData.itemUuid,
      tokens: [token], region: this.region
    });
  }

  /** Попадание зоны по актору: урон профиля; у портала Вихревой — карточка ГМу. */
  async _hitActor(actor) {
    if (this.mode === LINGER_MODES.vortex) return postVortexDoomCard(actor, this.region?.name ?? "Вихревая");
    if (this.mode === LINGER_MODES.gas) return postGasCloudCard(actor, this.region?.name ?? "Газ", this.damageData.gasProps);
    return applyDamageToActor(actor, this.damageData);
  }

  /** @override */
  static events = {
    [CONST.REGION_EVENTS.TOKEN_ENTER]:      this.#onTrigger,
    [CONST.REGION_EVENTS.TOKEN_TURN_START]: this.#onTrigger,
    [CONST.REGION_EVENTS.TOKEN_TURN_END]:   this.#onTrigger
  };

  /* ---------------------------------------- */
  //  Дрейф — вызывается извне (processShooterTurnStart), не Region-событие:
  //  срабатывает от хода стрелка, а не от присутствия кого-либо в зоне.

  /**
   * Сместить зону по розе смещения и задеть всех на пути. Метры: заданные
   * (шаг Вихря), иначе бросок driftFormula («1d5» нанитов), иначе driftMeters.
   * @param {number|null} [meters]
   * @param {number|null} [roseIndex]  0..7 — направление уже брошено (Вихрь).
   * @param {string} [rollNote]  уже брошенные кубики для чата (Вихрь: d8 и d10).
   */
  async _drift(meters = null, roseIndex = null, rollNote = "") {
    const region = this.region;
    if (!region) return;
    const px = pxPerMeter();

    let dist = meters;
    let distNote = rollNote;
    if (dist == null && this.driftFormula) {
      const dr = await new Roll(this.driftFormula).evaluate();
      dist = dr.total;
      distNote = ` (${esc(this.driftFormula)} = ${dr.total})`;
    }
    if (dist == null) dist = this.driftMeters;
    let roseIdx = roseIndex;
    if (roseIdx == null) roseIdx = (await new Roll("1d8").evaluate()).total - 1;
    const rose = SCATTER_ROSE[roseIdx];
    const angleDeg = (this.facingDeg + rose.deg) % 360;
    const rad = Math.toRadians(angleDeg);
    const dx = Math.cos(rad) * dist * px;
    const dy = Math.sin(rad) * dist * px;

    const before = new Map(tokensInRegion(region).map(t => [t.id, t]));

    const shapeData = region.toObject().shapes[0];
    await region.update({ shapes: [{ ...shapeData, x: shapeData.x + dx, y: shapeData.y + dy }] });

    for (const t of tokensInRegion(region)) before.set(t.id, t); // объединение «было ∪ стало» — путь дрейфа
    const driftedHits = [];
    const combat = game.combat;
    const key = combat ? `${combat.round}` : null;
    for (const token of before.values()) {
      if (!token.actor || hasRuleFlag(token.actor, IGNORE_LINGER_CAPABILITY)) continue;
      if (key && !claimHit(this, token.id, key)) continue; // «вошёл в регион» успел раньше
      if (key) await this.behavior.update({ [`system.hitLog.${token.id}`]: key });
      await this._hitActor(token.actor);
      driftedHits.push(token);
    }
    if (driftedHits.length) {
      triggerBlastAnimation({
        attackerUuid: this.damageData.attackerUuid, itemUuid: this.damageData.itemUuid,
        tokens: driftedHits, region
      });
    }

    await ChatMessage.create({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result">
        <div class="roll-outcome">☁️ Зона «${esc(region.name)}» сместилась на <b>${dist}м</b>${distNote}
        ${rose.icon} <b>${rose.label}</b> (роза, направление ${rose.n}/8).</div>
      </div>`
    });
  }

  /**
   * Вихревая граната (стр. 187), начало Хода бросившего: d8 — направление,
   * d10 — метры; числа совпали — портал схлопывается.
   * @returns {Promise<boolean>} true — схлопнулся, зону удалить.
   */
  async _vortexTurn() {
    const d8 = await new Roll("1d8").evaluate();
    const d10 = await new Roll("1d10").evaluate();
    const step = vortexStep(d8.total, d10.total);
    if (step.collapse) {
      await ChatMessage.create({
        speaker: { alias: "Система" },
        content: `<div class="wh-roll-result"><div class="roll-outcome">🌀 Портал «${esc(this.region?.name ?? "Вихревая")}»
          схлопнулся: на кубиках смещения выпало <b>${d8.total}</b> и <b>${d10.total}</b> — шаблон убран.</div></div>`
      });
      return true;
    }
    await this._drift(step.meters, step.roseIndex, ` (d8 = ${d8.total}, d10 = ${d10.total})`);
    return false;
  }

  /**
   * Нанитовый Репликатор (стр. 188), после смещения: радиус +1; дошёл до 5 —
   * два шаблона по 2 м, второй сразу смещается ещё раз.
   */
  async _naniteGrow() {
    const region = this.region;
    if (!region) return;
    const { radius, split } = naniteGrowth(this.radiusMeters);
    const px = pxPerMeter();
    const shapeData = region.toObject().shapes[0];
    await region.update({ shapes: [{ ...shapeData, radius: radius * px }], elevation: { bottom: 0, top: radius } });
    await this.behavior.update({ "system.radiusMeters": radius });
    if (!split) {
      await ChatMessage.create({
        speaker: { alias: "Система" },
        content: `<div class="wh-roll-result"><div class="roll-outcome">🦠 Наниты «${esc(region.name)}» разрослись до радиуса <b>${radius} м</b>.</div></div>`
      });
      return;
    }
    const data = region.toObject();
    delete data._id;
    const turnKey = game.combat ? `${game.combat.round}` : "";   // тот же ключ, что в #onTrigger: раз в Раунд
    const inside = Object.fromEntries(tokensInRegion(region).map(t => [t.id, turnKey]));
    data.behaviors = data.behaviors.map(b => {
      const copy = { ...b };
      delete copy._id;
      // Стоящих в зоне деления двойник при создании не бьёт ещё раз (Foundry шлёт «вошёл» всем внутри):
      // они уже под нанитами в этот ход; дальше двойник бьёт по своему смещению.
      if (copy.type === LINGER_ZONE_TYPE) copy.system = { ...copy.system, hitLog: inside, radiusMeters: radius };
      return copy;
    });
    const [twin] = await region.parent.createEmbeddedDocuments("Region", [data]);
    await ChatMessage.create({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-outcome">🦠 Наниты «${esc(region.name)}» дошли до 5 м
        и разделились на два шаблона по <b>${radius} м</b>; второй смещается ещё раз.</div>
        ${naniteButtonsHtml(this.damageData, twin?.uuid ?? "")}</div>`
    });
    const twinBehavior = twin?.behaviors?.find(b => b.type === LINGER_ZONE_TYPE);
    if (twinBehavior) await twinBehavior.system._drift();
  }
}

/* ---------------------------------------- */
//  Облако газа (Газовая Бомба, стр. 188): «автоматически пробивает негерметичную броню».

/** Карточка: вошедший в облако — кнопки свойств газа (Toxic…) по нему, пробитие не нужно. */
export async function postGasCloudCard(actor, zoneName, gasProps = []) {
  if (!actor || !gasProps?.length) return;
  const { buildTargetEffectButtons, resolveWeaponPropsList } = await import("../combat/weapon-properties.mjs");
  await ChatMessage.create({
    speaker: { alias: "Система" },
    content: `<div class="wh-roll-result"><div class="roll-header">☁️ ${esc(actor.name)} в облаке «${esc(zoneName)}»</div>
      ${buildTargetEffectButtons(resolveWeaponPropsList(gasProps), { hit: true, forceActor: actor, gas: "breath" })}</div>`
  });
}

/* ---------------------------------------- */
//  Вихревая граната — «уничтожен и выброшен в Варп» решает ГМ (крупные цели).

/** Карточка ГМу: цель под порталом Вихревой. Сама не убивает. */
export async function postVortexDoomCard(actor, zoneName) {
  if (!actor) return;
  await ChatMessage.create({
    speaker: { alias: "Система" },
    content: `<div class="wh-roll-result">
      <div class="roll-outcome">🌀 <b>${esc(actor.name)}</b> под порталом «${esc(zoneName)}»: уничтожен и выброшен в Варп.
      Особо крупные существа, машины и здания получают урон по решению МИ (стр. 187).</div>
      <div class="roll-apply-dmg-section"><button class="wh-vortex-doom-btn" type="button" data-actor-uuid="${actor.uuid}">💀 Уничтожить (МИ)</button></div>
    </div>`
  });
}

/** Кнопка ГМа «Уничтожить» под карточкой Вихревой. */
export async function applyVortexDoom(actorUuid) {
  if (!game.user.isGM) return ui.notifications?.warn("⚠️ Уничтожение Вихрем подтверждает МИ.");
  const actor = await fromUuid(actorUuid).catch(() => null);
  if (!actor) return ui.notifications?.warn("Актор не найден (удалён?).");
  const died = await killByCondition(actor, "vortex");
  if (died) await ChatMessage.create({ speaker: { alias: "Система" }, content: `<div class="wh-roll-result"><div class="roll-outcome">🌀 ${esc(actor.name)} исчезает в Варпе.</div></div>` });
}

/* ---------------------------------------- */
//  Нанитовый Репликатор — кнопки «Отключить» (оператор) и «Выжечь» (ГМ).

/** Кнопки под карточкой зоны нанитов. regionUuid — зона для «Выжечь». */
export function naniteButtonsHtml(damageData, regionUuid) {
  const a = esc(damageData?.attackerUuid ?? "");
  const i = esc(damageData?.itemUuid ?? "");
  return `<div class="roll-apply-dmg-section">
    <button class="wh-nanite-btn" type="button" data-action="deactivate" data-attacker-uuid="${a}" data-item-uuid="${i}"
      title="Полное действие: тест Технологии −30. Успех убирает все шаблоны этого оружия.">🔧 Отключить наниты (Технология −30, полное действие)</button>
    ${regionUuid ? `<button class="wh-nanite-btn" type="button" data-action="burn" data-region-uuid="${esc(regionUuid)}"
      title="Шаблон получил урон E(Fl) — выгорает и убирается (МИ).">🔥 Выжечь этот шаблон (МИ)</button>` : ""}
  </div>`;
}

/** Все зоны нанитов этого оружия на сцене: [{scene, ids}]. */
function naniteRegionsOf(itemUuid, attackerUuid) {
  const out = [];
  for (const scene of game.scenes ?? []) {
    const ids = [];
    for (const region of scene.regions) {
      const b = [...region.behaviors].find(x => x.type === LINGER_ZONE_TYPE);
      const dd = b?.system?.damageData ?? {};
      if (b?.system?.mode === LINGER_MODES.nanite && dd.attackerUuid === attackerUuid
        && (!itemUuid || dd.itemUuid === itemUuid)) ids.push(region.id);
    }
    if (ids.length) out.push({ sceneId: scene.id, ids });
  }
  return out;
}

/** Удалить зоны (ГМ сам, игрок — просьбой активному ГМу через сокет). */
async function removeRegions(batches) {
  for (const { sceneId, ids } of batches) {
    if (game.user.isGM) await removeLingerRegionsRelay({ sceneId, regionIds: ids });
    else sendToGM("removeLingerZones", { sceneId, regionIds: ids });
  }
}

/** Сторона ГМа: удалить перечисленные зоны «Остаётся» (только зоны этого типа). */
export async function removeLingerRegionsRelay({ sceneId, regionIds }) {
  const scene = game.scenes?.get(sceneId);
  if (!scene) return;
  const ids = (regionIds ?? []).filter(id => {
    const r = scene.regions.get(id);
    return r && [...r.behaviors].some(b => b.type === LINGER_ZONE_TYPE);
  });
  if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
}

/** Обработчик кнопок нанитов. */
export async function naniteButton(ds) {
  if (ds.action === "burn") {
    if (!game.user.isGM) return ui.notifications?.warn("⚠️ Выжигание шаблона подтверждает МИ.");
    const region = await fromUuid(ds.regionUuid).catch(() => null);
    if (!region) return ui.notifications?.info("Этого шаблона уже нет.");
    const name = region.name;
    await region.delete();
    await ChatMessage.create({ speaker: { alias: "Система" }, content: `<div class="wh-roll-result"><div class="roll-outcome">🔥 Шаблон нанитов «${esc(name)}» выгорел.</div></div>` });
    return;
  }
  if (ds.action !== "deactivate") return;
  const actor = await fromUuid(ds.attackerUuid).catch(() => null);
  if (!actor) return ui.notifications?.warn("Оператор не найден (удалён?).");
  if (!actor.isOwner) return ui.notifications?.warn(`⚠️ Нет прав на «${actor.name}».`);
  if (isEncounterActive() && hasActionEconomy(actor) && !(await spendActionPoints(actor, 2, { physical: true }))) return;
  const base = Number(actor.system?.skills?.techUse?.total) || 0;
  const mods = collectTestMods(actor, { kind: "skill", key: "techUse", char: "int" });
  const threshold = base + (mods.total ?? 0) + NANITE_DEACTIVATE_MOD;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, threshold).success;
  const batches = ok ? naniteRegionsOf(ds.itemUuid, actor.uuid) : [];
  const count = batches.reduce((n, b) => n + b.ids.length, 0);
  await postTestCard(actor, {
    icon: rollIcon("gear", "#9fd36b"), title: `Отключить наниты — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Технология", base, parts: [...(mods.parts ?? []), { label: "Наниты", value: NANITE_DEACTIVATE_MOD }], threshold, rv: roll.total }),
    lines: [`<div class="roll-threshold">${ok ? `Наниты отключены: убрано шаблонов — ${count}.` : "Наниты не отключились."}</div>`]
  }, { rolls: [roll] });
  if (ok) await removeRegions(batches);
}

/* ---------------------------------------- */

/** Флаг Сальто на акторе: «бой:раунд-ход», в котором бесплатное Уклонение уже было. */
export const SALTO_FLAG = "saltoTurn";

/**
 * Сальто (core стр. 62): раз в Ход без траты Реакции Уклониться от шаблона Linger, который персонаж пересекает.
 * Тест Уклонения бросается сам. true — попадания нет.
 */
export async function saltoEvades(actor, zoneName, turnKey) {
  if (!hasAbility(actor, "ability.salto", "Salto", "talent")) return false;
  if (actor.getFlag?.("warhammer-dbc", SALTO_FLAG) === turnKey) return false;
  await actor.update({ [`flags.warhammer-dbc.${SALTO_FLAG}`]: turnKey });
  const base = Number(actor.system?.skills?.dodge?.total) || 0;
  const mods = collectTestMods(actor, { kind: "skill", key: "dodge", char: "ag" });
  const threshold = base + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, threshold).success;
  await postTestCard(actor, {
    icon: rollIcon("run", "#8fd0ff"), title: `Сальто — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Уклонение", base, parts: mods.parts ?? [], threshold, rv: roll.total }),
    lines: [`<div class="roll-threshold">«${esc(zoneName)}»: ${ok ? "уходит кувырком, попадания нет" : "не успевает"} (раз в Ход, без Реакции).</div>`]
  }, { rolls: [roll] });
  return ok;
}

/** Где закончится всё движение: последняя точка оставшегося пути, иначе конец текущего отрезка. */
export const movementEnd = movement => movement?.pending?.waypoints?.at?.(-1) ?? movement?.destination ?? null;

/** Зоны, которые снимаются на начале Хода стрелка: писать в них уже нельзя (ядро само кричит ошибкой). */
const expiring = new Set();

/** Запомнить попадание в Раунде; зону как раз снимают (последний Раунд) — помнить нечего. */
async function logHit(sys, tokenId, key) {
  const id = sys.region?.id;
  if (id && (expiring.has(id) || sys.region?.parent?.regions?.has?.(id) === false)) return;
  await sys.behavior.update({ [`system.hitLog.${tokenId}`]: key });
}

/**
 * Выход из огня или химии (стр. 169): тест отмены как от Спрея с +20 (бросается сам);
 * Провал — Сальто (без Реакции) или Уклонение за Реакцию, если она есть. true — попадания нет.
 */
export async function stepOutOfZone(actor, damageData, zoneName, turnKey) {
  const { _performSprayCancel } = await import("../combat/defense.mjs");
  const attacker = damageData.attackerUuid ? await fromUuid(damageData.attackerUuid).catch(() => null) : null;
  const cancelled = await _performSprayCancel(actor, { attacker, bonus: LINGER_ESCAPE_BONUS, bonusLabel: "выход из зоны",
    title: `Выход из «${esc(zoneName)}» (Acrobatics A+0)` });
  if (cancelled) return true;
  if (await saltoEvades(actor, zoneName, turnKey)) return true;
  // Нет ног, Борьба, Полная Атака, Ярость, терминаторская броня — Уклонения нет, и Реакция цела.
  const { dodgeRefusal } = await import("../combat/defense.mjs");
  if (dodgeRefusal(actor)) return false;
  if (!canSpendReaction(actor, { forDefense: true }) || !(await spendReaction(actor, { forDefense: true }))) return false;
  const base = Number(actor.system?.skills?.dodge?.total) || 0;
  const mods = collectTestMods(actor, { kind: "skill", key: "dodge", char: "ag" });
  const threshold = base + mods.total;
  const roll = await new Roll("1d100").evaluate();
  const ok = testOutcome(roll.total, threshold).success;
  await postTestCard(actor, {
    icon: rollIcon("run"), title: `Уклонение от «${esc(zoneName)}» — ${esc(actor.name)}`,
    threshold: rollStatLine({ label: "Уклонение", base, parts: mods.parts ?? [], threshold, rv: roll.total }),
    lines: [`<div class="roll-threshold">${ok ? "Перепрыгивает огонь — попадания нет" : "Не успевает — попадание проходит"} (потрачена Реакция).</div>`]
  }, { rolls: [roll] });
  return ok;
}

/**
 * Создать персистентный Region с зоной «Остаётся» на текущей сцене — та же
 * фигура (круг/конус из templates.mjs), что и у разового Шаблона, только
 * с прикреплённым RegionBehaviorType и сроком жизни в «ходах стрелка».
 * @param {object} shape         Данные фигуры (blastCircleShape/sprayConeShape).
 * @param {object} damageData    damageData для applyDamageToActor — переносится
 *                               с исходного попадания без изменений.
 * @param {number} rounds        roundsTotal (X) — сколько ходов стрелка зона держится.
 * @param {number} [driftMeters] Y — на сколько метров зона дрейфует каждый ход стрелка; 0 — не дрейфует.
 * @param {string} [name]
 * @param {number|null} [elevationTop]  Радиус зоны в МЕТРАХ для ограничения по
 *   высоте (bottom:0, top:elevationTop) — тот же приём и то же приближение
 *   («сфера радиусом с саму зону»), что у placeAttackTemplate
 *   (module/combat/templates.mjs, wdbc-x1nz.2): без него Region по умолчанию
 *   не ограничен по elevation, и персонаж, летящий НАД зоной на любой
 *   высоте, засекался бы TOKEN_ENTER/TOKEN_TURN_START наравне со стоящим
 *   в ней. null/0 — не ограничивать (например, для конуса Распыления).
 * @returns {Promise<RegionDocument|null>}  null — размещение отменено (ПКМ).
 */
export async function placeLingerZone(shape, damageData, rounds, driftMeters = 0, name = "Остаётся", elevationTop = null, extraBehaviors = [],
  { endless = false, driftFormula = "", mode = "", radiusMeters = 0, flags = null, prepare = null } = {}) {
  if (!canvas.ready) throw new Error("Нет активной сцены");
  // Персистентный Region ставит ГМ (zone-place.mjs) — игрок получает его документ так же.
  const attackerToken = (driftMeters > 0 || driftFormula) && damageData.attackerUuid
    ? (await fromUuid(damageData.attackerUuid).catch(() => null))?.getActiveTokens?.(false)?.[0] : null;
  return placeZoneRegion({
    name,
    shapes: [shape],
    color: game.user.color.toString(),
    highlightMode: "coverage",
    displayMeasurements: true,
    visibility: CONST.REGION_VISIBILITY.ALWAYS,
    ...(Number(elevationTop) > 0 ? { elevation: { bottom: 0, top: Number(elevationTop) } } : {}),
    behaviors: [{
      name: "Остаётся",
      type: LINGER_ZONE_TYPE,
      system: { roundsTotal: Math.max(1, rounds || 1), turnsPassed: 0, driftMeters, facingDeg: 0, damageData, hitLog: {},
        endless: !!endless, driftFormula: driftFormula || "", mode: mode || "", radiusMeters: Number(radiusMeters) || 0 }
    }, ...(extraBehaviors || [])],
    ...(flags ? { flags: { "warhammer-dbc": flags } } : {})
  }, { prepare: async full => {
    if (prepare && (await prepare(full)) === false) return false;
    // «Вперёд» для будущего дрейфа = направление стрелок → место размещения, один раз,
    // до создания (игроку правка поведения после создания запрещена).
    if (attackerToken) {
      const shapeData = full.shapes[0];
      const ac = attackerToken.center;
      let facingDeg = Math.toDegrees(Math.atan2(shapeData.y - ac.y, shapeData.x - ac.x));
      if (facingDeg < 0) facingDeg += 360;
      full.behaviors[0].system.facingDeg = facingDeg;
    }
  } });
}

/**
 * Дёрнуть все зоны «Остаётся», созданные атакующим `combatant`, на начале
 * его Хода: посчитать очередной ход, удалить зону, если её X ходов вышло,
 * иначе продрейфовать (если Y > 0). Вызывается из hooks.mjs по updateCombat
 * при смене хода (любого — свой ход стрелка вычисляется здесь же).
 * @param {Combatant} combatant  Актуальный combat.combatant (чей ход начался).
 */
export async function processShooterTurnStart(combatant) {
  if (!game.user.isGM || !combatant?.actor) return;
  const attackerUuid = combatant.actor.uuid;

  // Зоны живут на сцене боя (там их размещали) — полный обход всех сцен
  // мира на каждую смену хода был бы и тратой, и ошибкой: _drift()/
  // tokensInRegion читают canvas, который валиден только для текущей сцены.
  const combatScene = combatant.combat?.scene ?? canvas?.scene;
  for (const scene of combatScene ? [combatScene] : []) {
    const toDelete = [];
    for (const region of [...scene.regions]) {
      const behavior = region.behaviors.find(b => b.type === LINGER_ZONE_TYPE && !b.disabled);
      if (!behavior || behavior.system.damageData?.attackerUuid !== attackerUuid) continue;

      const sys = behavior.system;
      const turnsPassed = (sys.turnsPassed ?? 0) + 1;
      if (!sys.endless && turnsPassed >= (sys.roundsTotal ?? 1)) {
        toDelete.push(region.id); expiring.add(region.id); // сразу: «конец Хода» цели может прийти посреди обхода
        continue;
      }
      await behavior.update({ "system.turnsPassed": turnsPassed });
      // Вихревая: свой шаг (d8 и d10 — направление и метры, совпали — конец).
      if (sys.mode === LINGER_MODES.vortex) {
        if (await sys._vortexTurn()) toDelete.push(region.id);
        continue;
      }
      if (sys.driftMeters > 0 || sys.driftFormula) await sys._drift();
      // Наниты растут после смещения.
      if (sys.mode === LINGER_MODES.nanite) await sys._naniteGrow();
    }
    if (toDelete.length) {
      for (const id of toDelete) expiring.add(id);
      try { await scene.deleteEmbeddedDocuments("Region", toDelete); }
      finally { for (const id of toDelete) expiring.delete(id); }
    }
  }
}

/**
 * Убрать ВСЕ ещё живые зоны «Остаётся» — бой закончился, считать ходы
 * больше не от чего («X ходов стрелка» вне боя не имеет смысла).
 * Вызывается из hooks.mjs по deleteCombat.
 */
export async function clearAllLingerZones() {
  if (!game.user.isGM) return;
  for (const scene of game.scenes) {
    const ids = [];
    for (const region of scene.regions) {
      if ([...region.behaviors].some(b => b.type === LINGER_ZONE_TYPE)) ids.push(region.id);
    }
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
}
