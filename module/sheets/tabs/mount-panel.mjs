// module/sheets/tabs/mount-panel.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Блок «ВЕРХОМ» на вкладке БОЙ (корбук стр. 477-478).
//
//  Блока нет, пока скакун не выбран, — только узкая полоса-приглашение с зоной
//  переноса: пустая панель со всеми переключателями у пехотинца занимала бы
//  половину вкладки БОЙ ни за чем.
//
//  Скорость скакуна в текущем Ходу — состояние боя, а не свойство персонажа,
//  и переключается она руками: система не знает, сколько метров прошёл токен и
//  каким действием, а от этого зависят и штраф стрельбы, и доступные углы
//  поворота, и высота падения. Один переключатель честнее трёх догадок.
//
//  Пороги и таблицы берутся из rules/mount.mjs; сводку панель собирает сама
//  (mountPanelContext ниже), напрямую из тех же данных.
// ════════════════════════════════════════════════════════════════════════════

import { MOUNT_SPEEDS, MOUNT_ROLES, MOUNT_TRAIT_DEFS, RIDER_ACTOR_TYPES,
         MOUNT_ACTOR_TYPES, isBike, mountTraits, riderControl, testMod, STAY_MOD,
         handsNeeded, bonusHalfAction, sizeFits, pairInitiative, passengerCount,
         maneuverMods, skidInfo, mountRangedPenalty, isBroken,
         possessionOf, isPossessed, mountControlSkill, skillValue, BLADES_TIER_USES,
         hasTalent, passengerTestMod, minionLacksSteed} from "../../rules/mount.mjs";
import { spendActionPoints } from "../../combat/action-economy.mjs";
import { unstablePlatformPenalty } from "../../rules/damage-talents.mjs";
import { esc } from "../../helpers/utils.mjs";

/** Лимит атак Лезвиями в Ход по рангу Навыка управления (стр. 478). */

const rootEl = root => (root?.jquery ? root[0] : root);

/** Русские подписи Черт верхового боя для строки «Черты» в панели. */
const TRAIT_LABELS = {
  ablativePlating: "Аблативное Бронирование", allTerrain: "Вездеход", aquatic: "Водный",
  blades: "Лезвия", flyer: "Летающий", hoverer: "Парящий",
  integralWeapon: "Интегрированное Оружие", legion: "Легион", machine: "Машина",
  maneuverable: "Манёвренный", sidecar: "Коляска", stand: "Стойка",
  unruly: "Непослушный", warTrained: "Боевая Тренировка", daemonic: "Демонический"
};

/**
 * Контекст блока. `mountActor` находится синхронно по списку акторов мира: на
 * листе он нужен при каждой перерисовке, а `fromUuid` — обещание, и панель
 * мигала бы пустой на каждом рендере.
 */
export function mountPanelContext(actor, actors = []) {
  if (!RIDER_ACTOR_TYPES.includes(actor?.type)) return { mountAvailable: false };

  const state = actor.system?.mount ?? {};
  const mount = state.uuid ? actors.find(a => a?.uuid === state.uuid) : null;

  if (!mount) {
    return {
      mountAvailable: true, mountActor: null,
      mountSpeeds: speedOptions(state.speed),
      mountRoles: roleOptions(state.role)
    };
  }

  const traits     = mountTraits(mount);
  const control    = riderControl(actor, mount, traits);
  const speedKey   = state.speed in MOUNT_SPEEDS ? state.speed : "still";
  const passengers = passengerCount(mount, actors);
  const bike       = isBike(mount);
  const hands      = handsNeeded(speedKey, mount, { traits, linked: !!state.linked });
  const man        = maneuverMods(actor, mount, { passengers, traits });
  const skid       = skidInfo(speedKey, actor, mount, { passengers, traits });
  const possessed  = isPossessed(mount);
  const init       = pairInitiative(actor, mount, { sync: !!state.sync, possessed });
  const rangedBase = mountRangedPenalty(speedKey, mount, { rider: actor, actors });
  // Драгун / Мастер-Драгун (rules/damage-talents.mjs): штраф нестабильной платформы меньше или снят — но только для
  // пистолетов и винтовок; окно атаки считает по классу оружия, а панель показывает общее число, поэтому рядом — вторая цифра.
  const lightGun   = unstablePlatformPenalty(actor, { weaponClass: "pistol", base: rangedBase });

  return {
    mountAvailable: true,
    mountActor: {
      uuid: mount.uuid, name: mount.name, img: mount.img,
      kind: bike ? "Байк" : "Скакун",
      // У байка запас — Структура, у живого скакуна — Раны: показываем то, что
      // у него на самом деле есть, а не общее «здоровье».
      poolLabel: bike ? "Структура" : "Раны",
      poolValue: bike ? (mount.system?.structure?.value ?? 0) : (mount.system?.wounds?.value ?? 0),
      poolMax:   bike ? (mount.system?.structure?.max   ?? 0) : (mount.system?.wounds?.max   ?? 0),
      broken: bike && isBroken(mount),
      size: mount.system?.sizeTotal ?? mount.system?.size ?? 0
    },
    mountIsBike: bike,
    mountSpeeds: speedOptions(speedKey),
    // Стойка (core стр. 477): пассажиров на таком скакуне быть не может.
    mountRoles:  roleOptions(state.role).filter(r => !("stand" in traits) || r.key !== "passenger" || r.selected),
    mountSync:   !!state.sync,
    mountLinked: !!state.linked,
    // Переехать (макет UI п.3): байк доработан ¼ смены — галочка .mount-tuned-toggle.
    mountTuned: !!state.uuid && state.tunedBikeUuid === state.uuid,
    mountTunedShow: bike && hasTalent(actor, "Roadkill", "Переехать"),
    mountSkidUsed: !!state.skidUsed,
    mountControl: {
      label: control.label, value: control.value,
      trained: !control.combined,
      stayMod: testMod(STAY_MOD, mount)
    },
    // Штраф стрельбы показывается для ОБЫЧНОГО оружия: интегрированное и
    // турель в Коляске считаются от своего оружия, а не от седла, и подставлять
    // их в общую строку значило бы обещать скидку всему арсеналу.
    mountRanged: rangedBase,
    mountRangedLight: lightGun.note ? lightGun.value : null,
    mountRangedLightNote: lightGun.note,
    // Штраф самого пассажира на все физические действия (стр. 477); Рысь снимает (0 не показываем).
    mountPassengerMod: state.role === "passenger"
      ? passengerTestMod(actor, { kind: "attack" }, { actors }) : 0,
    mountPossession: possessed ? possessionOf(mount) : null,
    mountHands: hands,
    mountBonusAction: bonusHalfAction(actor, mount, traits),
    mountSizeFits: sizeFits(actor, mount),
    mountPassengers: passengers,
    mountManoeuvre: man.mod,
    mountManoeuvreParts: man.parts,
    mountSkidAllowed: skid.allowed,
    mountSkidBlocked: skid.blockedBySidecar,
    mountBlades: bladesInfo(actor, mount, traits),
    mountInitiative: init,
    mountTraitChips: Object.entries(traits).map(([key, rating]) => ({
      key,
      label: TRAIT_LABELS[key] || key,
      rating: MOUNT_TRAIT_DEFS[key]?.rated && rating ? rating : null
    }))
  };
}

/** Состояние Лезвий (X) для панели: доступна ли кнопка и сколько ещё осталось. */
function bladesInfo(rider, mount, traits) {
  if (!("blades" in traits)) return { available: false };
  const sv  = skillValue(rider, mountControlSkill(mount, traits));
  const max = BLADES_TIER_USES[sv.rank] || 0;
  const used = Number(rider.system?.mount?.bladesUsed) || 0;
  return { available: true, max, used, rankLabel: sv.rank, allowed: max > 0 && used < max };
}

const speedOptions = current => Object.entries(MOUNT_SPEEDS).map(([key, def]) => ({
  key, label: def.label, ranged: def.ranged,
  selected: key === (current in MOUNT_SPEEDS ? current : "still")
}));

const roleOptions = current => Object.entries(MOUNT_ROLES).map(([key, def]) => ({
  key, label: def.label, selected: key === (current || "rider")
}));

// ── Правка связи ──────────────────────────────────────────────────────────

/**
 * Saddle Jump / Прыжок в Седло (Талант Всадника, стр. 112): «Он может
 * Оседлать/Спешиться за свободное действие» — вместо Полудействия (стр. 477),
 * то есть ОД не тратится ни на то, ни на другое.
 */
export const hasSaddleJump = actor => hasTalent(actor, "Saddle Jump", "Прыжок в Седло");

/**
 * Stand / Стойка (Черта скакуна, «Трейты скакунов»): «Он может Оседлать /
 * Спешиться свободным действием вместо полудействия» — то же, что Прыжок в
 * Седло, но даёт его скакун, а не Талант всадника (Sahara trait-stand, п.2).
 */
export const mountHasStand = mount => "stand" in mountTraits(mount);

/** Оседлать/Спешиться бесплатно: Талант всадника «Прыжок в Седло» или Черта скакуна «Стойка». */
const freeMounting = (actor, mount) => hasSaddleJump(actor) || mountHasStand(mount);

/**
 * Сесть в седло (стр. 477, wdbc-x1nz.2.35: Полудействие; с Прыжком в Седло —
 * свободное действие) — Размер проверяется, но не запрещает: решение за
 * столом. ОД проверяется ДО связи, чтобы заблокированная попытка не оставляла
 * актора наполовину «оседлавшим».
 */
export async function setMount(actor, target) {
  if (!target) return;
  if (!MOUNT_ACTOR_TYPES.includes(target.type)) {
    return ui.notifications?.warn("Скакуном может быть Персонаж, Демон, миньон или Техника (байк).");
  }
  if (target.uuid === actor.uuid) {
    return ui.notifications?.warn("Сесть верхом на самого себя нельзя.");
  }
  if (!freeMounting(actor, target) && !await spendActionPoints(actor, 1, { physical: true })) {
    return ui.notifications?.warn("⚠️ Не хватает ОД (Оседлать — полудействие, стр. 477).");
  }
  if (minionLacksSteed(target)) {
    ui.notifications?.warn(
      `У Миньона «${target.name}» нет Трейта Steed / Скакун — по книге на нём не ездят (стр. 112). Связь всё равно заведена.`);
  }
  if (!sizeFits(actor, target)) {
    ui.notifications?.warn(
      `«${target.name}» не крупнее седока на Размер — по книге он такого не понесёт (стр. 477). Связь всё равно заведена.`);
  }
  if (unlinkedSceneTwin(target)) {
    ui.notifications?.warn(`На сцене у «${target.name}» несвязанный токен — посажен актор из списка мира, ранения и ход скакуна на сцене с ним не совпадут. Перетащите на панель сам токен со сцены или свяжите токен с актором.`, { permanent: true });
  }
  await actor.update({ "system.mount.uuid": target.uuid, "system.mount.skidUsed": false, "system.mount.bladesUsed": 0 });
}

/** Скакун взят из списка мира, а на текущей сцене стоит его несвязанный токен (аудит 25.12, порция 3, п.5). */
export function unlinkedSceneTwin(target, tokens = globalThis.canvas?.scene?.tokens ?? []) {
  if (!target || target.isToken) return false;
  return [...tokens].some(t => !t.actorLink && t.actorId === target.id);
}

/**
 * Аварийный выход ГМа (wdbc-bjy1.12): ОД на Спешиться нет, а в седло посадили
 * по ошибке — ГМ снимает связь без траты ОД, но только явным подтверждением,
 * иначе ГМ за НПЦ молча обходил бы Полудействие в честной игре. Игроку не
 * предлагается.
 */
async function gmDismountCorrection(actor) {
  if (!game.user?.isGM) return false;
  return !!await foundry.applications.api.DialogV2.confirm({
    window: { title: "Спешиться без ОД" },
    content: `<p>У «${esc(actor.name)}» нет ОД на Спешиться. Снять с седла без траты ОД как исправление ошибки?</p>`,
    rejectClose: false
  });
}

/**
 * Спешиться (стр. 477, wdbc-x1nz.2.35: Полудействие; с Прыжком в Седло —
 * свободное действие): связь снимается, скорость возвращается к стоянке.
 */
export async function clearMount(actor) {
  // Скакуна находим по связи: Стойка — Черта скакуна, а не всадника. Не нашли — считаем как без неё.
  const mountUuid = actor?.system?.mount?.uuid;
  const mount = mountUuid ? await globalThis.fromUuid?.(mountUuid)?.catch?.(() => null) : null;
  if (!freeMounting(actor, mount) && !await spendActionPoints(actor, 1, { physical: true }) && !await gmDismountCorrection(actor)) {
    return ui.notifications?.warn("⚠️ Не хватает ОД (Спешиться — полудействие, стр. 477).");
  }
  await actor.update({
    "system.mount.uuid": "", "system.mount.speed": "still", "system.mount.skidUsed": false,
    "system.mount.bladesUsed": 0
  });
}

// ── Слушатели ─────────────────────────────────────────────────────────────

/**
 * Кнопки и переключатели панели. Диалоги верховых тестов подтягиваются лениво
 * (`await import`): combat/mount.mjs тянет за собой Roll и ChatMessage, а лист
 * рисуется и там, где ни одного броска не будет.
 */
export function activateMountPanelListeners(root, actor, { editable = true } = {}) {
  const el = rootEl(root);
  if (!el?.querySelector) return;

  el.querySelectorAll(".mount-open-link").forEach(node =>
    node.addEventListener("click", () => {
      if (!node.dataset.uuid) return;
      fromUuid(node.dataset.uuid).then(d => d?.sheet?.render(true)).catch(() => {});
    }));

  if (!editable) return;

  el.querySelectorAll(".mount-speed-select").forEach(node =>
    node.addEventListener("change", ev =>
      actor.update({ "system.mount.speed": ev.currentTarget.value })));

  el.querySelectorAll(".mount-role-select").forEach(node =>
    node.addEventListener("change", ev =>
      actor.update({ "system.mount.role": ev.currentTarget.value })));

  el.querySelectorAll(".mount-flag-toggle").forEach(node =>
    node.addEventListener("change", ev =>
      actor.update({ [`system.mount.${ev.currentTarget.dataset.flag}`]: ev.currentTarget.checked })));

  // «Доработан под Переехать (¼ смены)» — запоминается именно этот байк.
  el.querySelectorAll(".mount-tuned-toggle").forEach(node =>
    node.addEventListener("change", ev =>
      actor.update({ "system.mount.tunedBikeUuid": ev.currentTarget.checked ? (actor.system?.mount?.uuid ?? "") : "" })));

  el.querySelectorAll(".mount-dismount-btn").forEach(node =>
    node.addEventListener("click", () => clearMount(actor)));

  el.querySelectorAll(".mount-action-btn").forEach(node =>
    node.addEventListener("click", async ev => {
      const action = ev.currentTarget.dataset.mountAction;
      const mod = await import("../../combat/mount.mjs");
      switch (action) {
        case "turn":    return mod.showTurnDialog(actor);
        case "skid":    return mod.showSkidDialog(actor);
        case "blades":  return mod.showBladesDialog(actor);
        case "terrain": return mod.showMountTerrainDialog(actor);
        case "hit":     return mod.showHitAllocationDialog(actor);
        case "damage":  return mod.showMountDamageTest(actor);
        case "saddle":  return mod.saddleTest(actor, { kind: "acrobatics", reason: "проверка вручную" });
        case "repair": {
          const mount = await mod.mountOf(actor);
          return mount ? mod.showBikeRepairDialog(mount) : null;
        }
      }
    }));

  // Зона переноса: скакуна перетаскивают из боковой панели или со сцены.
  const zone = el.querySelector(".mount-drop-zone");
  if (!zone) return;
  zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("social-drop-hover"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("social-drop-hover"));
  zone.addEventListener("drop", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    zone.classList.remove("social-drop-hover");
    let data = null;
    try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { /* не наш дроп */ }
    if (!data?.uuid) return;
    const doc = await fromUuid(data.uuid).catch(() => null);
    await setMount(actor, doc?.documentName === "Token" ? doc.actor : doc);
  });
}
