// module/sheets/tabs/body.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Вкладка ТЕЛО: тип фигуры, окно имплантации, Жизненные потребности,
//  констатация смерти и сторона имплантов парных органов.
//  Функции принимают актора, а не лист.
// ════════════════════════════════════════════════════════════════════════════

import { openSurgeon } from "../../apps/surgeon.mjs";
import { syncItemEffectsDisabled } from "../../apps/effects.mjs";
import { syncGrantedEquipment } from "../../apps/mechanics.mjs";
import { on } from "../../helpers/utils.mjs";
import { showDeathSaveDialog, doResurrect, _deathResolvedFields, DECEASED_AT_FLAG } from "./death.mjs";
import { VITAL_TIME_FIELD } from "../../constants/vitals.mjs";
import { releaseFatigueLockFields } from "../../rules/fatigue-locks.mjs";
import { satisfyAddiction, setAddictionSubstance } from "../../rules/addiction.mjs";
import { offerReaperAfterKill } from "../../combat/reaper-chain.mjs";
import { offerTrophyAfterKill } from "../../combat/trophy-kill.mjs";
import { offerFinalExecutionFearAfterKill } from "../../combat/final-execution.mjs";
import { registerBloodFlameKill, LAST_DAMAGE_WEAPON_FLAG } from "../../combat/blood-flame.mjs";
import { registerLegacyDreadfulKill } from "../../combat/legacy-weapon-kill-credit.mjs";
import { registerVengeanceKill } from "../../combat/vengeance.mjs";
import { registerKhorneKill } from "../../combat/khorne-berserker.mjs";
import { registerSlaughterFedKill } from "../../combat/daemon-weapon-props.mjs";
import { registerLegacySlaughterKill } from "../../rules/legacy-weapon.mjs";
import { takeSerum, rollLifespan } from "../../combat/replicant.mjs";
import { offerSuperiorMinionLoss } from "../../combat/superior-minion.mjs";

/** Стадия Голода/Жажды/Сна — целое 0…3, за границы не выходит. */
export async function setVital(actor, key, value) {
  const v = Math.max(0, Math.min(3, Math.round(Number(value) || 0)));
  await actor.update({ [`system.vitals.${key}`]: v });
  return v;
}

export async function adjustVital(actor, key, delta) {
  const cur = Math.round(Number(actor.system.vitals?.[key]) || 0);
  return setVital(actor, key, cur + Number(delta));
}

/** «Поесть/Попить/Поспать»: стадия → 0 И метка времени → сейчас (wdbc-jnqj) —
 *  иначе автопрогресс по game.time.worldTime тут же снова поднимет стадию по
 *  старой метке (vitalEffectiveStage в constants/vitals.mjs). */
export async function satisfyVital(actor, key) {
  const field = VITAL_TIME_FIELD[key];
  const now = game.time?.worldTime ?? 0;
  const update = { [`system.vitals.${key}`]: 0 };
  if (field) update[`system.vitals.${field}`] = now;
  // Замок Усталости этой потребности (core-11): «можно будет снять, только
  // когда он основательно напьется/наестся» — напился, и Усталость стала
  // обычной; запертый ею урон в Характеристики снова восстанавливается.
  // Сон снимает свой замок целиком — выспался.
  const { patch } = releaseFatigueLockFields(actor, key === "sleep" ? ["sleep", "sleepW"] : key, now);
  if (key === "sleep") delete patch["system.fatigue.value"];
  await actor.update({ ...update, ...patch });
}

/**
 * Единственная точка, где система признаёт смерть: и ручная галочка на вкладке
 * Тело, и кнопка «Констатировать смерть» в крит-строке приходят сюда.
 *
 * Поэтому здесь же засчитывается убийство Кровавому Пламени («+2 урона за
 * каждого убитого этим оружием»), а не в обработчике одной кнопки: та рисуется
 * только при крите с текстом, прямо утверждающим смерть, так что обычная смерть
 * счётчик не трогала вовсе. Оружие берётся с самой жертвы — конвейер урона
 * помечает её последним ранившим оружием (combat/damage.mjs).
 *
 * Зачёт идёт ТОЛЬКО на переходе «был жив → мёртв»: кнопку видят и ГМ, и
 * владелец цели, каждый на своём клиенте, а защита `el.disabled` живёт лишь до
 * следующей перерисовки карточки — два клика по одному трупу давали +4 урона
 * вместо +2, и откатить это было нечем.
 */
export async function setDeceased(actor, deceased) {
  const was = !!actor?.getFlag?.("warhammer-dbc", "deceased");
  await actor.setFlag("warhammer-dbc", "deceased", deceased);
  // Момент смерти — для Таланта «Реанимировать» («умер не более Cor.b Раундов
  // назад», combat/reanimate.mjs). Метка гасится вместе с остальными метками
  // смерти (death.mjs::_deathResolvedFields). Только на переходе «жив → мёртв».
  if (deceased && !was) {
    const combat = game.combat;
    await actor.setFlag("warhammer-dbc", DECEASED_AT_FLAG, {
      worldTime: game.time?.worldTime ?? 0,
      combatId: combat?.id ?? null,
      round: Number.isFinite(combat?.round) ? combat.round : null
    });
  }
  // Снятая галочка — та смерть разрешилась (ГМ «оживил» руками): её метки
  // (провал Спасения, попытка Анимации, провал Игрушки Богов, причина) не
  // должны закрывать Спасение и Анимацию на следующую смерть.
  if (!deceased && was) {
    const clear = _deathResolvedFields(actor);
    if (Object.keys(clear).length) await actor.update(clear);
  }
  if (!deceased || was) return;
  // Превосходящий Миньон (core-12-m п.7): «Потеря стоит Хозяину 1d5 Бесчестия».
  await offerSuperiorMinionLoss(actor);
  // Разведка п.3: «Вампир знает, когда умер его Раб»; Экземптус — псайкер умер на глазах у Архимага.
  try {
    await (await import("../../combat/blood-slaves.mjs")).offerBloodSlaveDeath(actor);
    await (await import("../../combat/archmagus.mjs")).offerExemptusOnDeath(actor);
  } catch (err) { console.error("warhammer-dbc | карточки смерти:", err); }
  const uuid = actor.getFlag("warhammer-dbc", LAST_DAMAGE_WEAPON_FLAG);
  const weapon = uuid ? await fromUuid(uuid).catch(() => null) : null;
  // Болезни на смерти (combat/disease-course.mjs): восстание Зомби, Чумонос из
  // Гнили Нургла, заражение/восстание убитого рукопашной носителя болезни.
  try { await (await import("../../combat/disease-course.mjs")).diseaseOnDeath(actor, weapon); }
  catch (err) { console.error("warhammer-dbc | болезни на смерти:", err); }
  if (weapon) {
    await registerBloodFlameKill(weapon);
    // Ужасающее, Оружие Наследия (wdbc-1rno.35, merciless 1-2, стр. 428) —
    // тот же такт «признана смерть», что Кровавое Пламя выше.
    await registerLegacyDreadfulKill(weapon);
    // Наследие Бойни (H1, стр. 426) — тот же такт.
    await registerLegacySlaughterKill(weapon);
    // Месть (Талант Берсерка, combat/vengeance.mjs): убит лидер/чемпион Ненавистных в рукопашной.
    await registerVengeanceKill(actor, weapon);
    // Кровавое Подношение и Подношение Черепов (Таланты Берсерка Кхорна, combat/khorne-berserker.mjs).
    await registerKhorneKill(actor, weapon);
    // Питаемый Бойней (демоническое оружие Кхорна, 8-core п.3): владелец восстанавливает Раны или Усталость.
    await registerSlaughterFedKill(actor, weapon);
    // Жнец (Талант «Рукопашных», combat/reaper-chain.mjs): смерть констатирована после удара Натиском — карточка с кнопкой.
    await offerReaperAfterKill(actor, weapon);
    // Трофей (Мастер Казней, combat/trophy-kill.mjs): убийца-носитель Очков Трофеев — карточка с кнопкой «Трофей», решает ГМ.
    await offerTrophyAfterKill(actor, weapon);
    // Окончательная Казнь (combat/final-execution.mjs): убила добычу — убийце Страх (2) на 1 Раунд.
    await offerFinalExecutionFearAfterKill(actor);
  }
}

// wdbc-ycgk.1: полный ре-рендер листа вставляет .bc-death-actions уже в
// конечном виде (показан/скрыт) — обычный CSS-transition на insert/remove
// сработать не успевает. Помним последнее состояние по актору и, если оно
// реально сменилось, на миг форсируем инлайн-стилем ПРОТИВОПОЛОЖНОЕ значение
// перед снятием — тогда браузеру есть от чего анимировать переход к тому,
// что уже задаёт CSS-класс .bc-death-actions--show.
const _lastDeceased = new WeakMap();
function animateDeathActions(root, actor, deceased) {
  const el = root.querySelector(".bc-death-actions");
  if (!el) return;
  const prev = _lastDeceased.get(actor);
  _lastDeceased.set(actor, deceased);
  if (prev === undefined || prev === deceased) return; // первый рендер/без смены — не анимируем
  el.style.transition = "none";
  if (deceased) {
    el.style.maxHeight = "0px"; el.style.opacity = "0";
    el.style.marginTop = "0px"; el.style.marginBottom = "0px";
  } else {
    el.style.maxHeight = "60px"; el.style.opacity = "1";
  }
  void el.offsetHeight; // форс рефлоу — иначе браузер схлопнёт оба присвоения в одно
  el.style.transition = "";
  requestAnimationFrame(() => {
    el.style.maxHeight = "";
    el.style.opacity = "";
    el.style.marginTop = "";
    el.style.marginBottom = "";
  });
}

/** Л/П для имплантов конечностей и глаз: повторный клик по той же стороне снимает её. */
export async function toggleImplantSide(item, side) {
  if (!item) return;
  if (item.getFlag("warhammer-dbc", "bodySide") === side) {
    await item.unsetFlag("warhammer-dbc", "bodySide");
  } else {
    await item.setFlag("warhammer-dbc", "bodySide", side);
  }
}

/** Подсказки при наведении на импланты фигуры — чистый DOM, актор не нужен. */
function attachImplantTooltips(figPanel) {
  let tipEl = figPanel.querySelector(".bc-imp-tip");
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "bc-imp-tip";
    figPanel.appendChild(tipEl);
  }
  figPanel.querySelectorAll(".body-implants .imp-tipwrap[data-tip]").forEach(gEl => {
    gEl.addEventListener("mouseenter", () => {
      tipEl.textContent = gEl.getAttribute("data-tip");
      tipEl.classList.add("show");
    });
    gEl.addEventListener("mousemove", ev => {
      const r = figPanel.getBoundingClientRect();
      const x = Math.min(ev.clientX - r.left + 12, figPanel.clientWidth - 208);
      const y = Math.min(ev.clientY - r.top + 12, figPanel.clientHeight - 44);
      tipEl.style.left = Math.max(4, x) + "px";
      tipEl.style.top  = Math.max(4, y) + "px";
    });
    gEl.addEventListener("mouseleave", () => tipEl.classList.remove("show"));
  });
}

export function activateBodyListeners(root, actor, { openSurgeonWindow = openSurgeon } = {}) {
  on(root, ".bc-surgeon-btn", "click", ev => {
    ev.preventDefault();
    openSurgeonWindow(actor);
  });

  on(root, "[data-vital-adj]", "click", ev => {
    ev.preventDefault();
    const b = ev.currentTarget;
    adjustVital(actor, b.dataset.vitalAdj, b.dataset.dir);
  });
  on(root, "[data-vital-reset]", "click", ev => {
    ev.preventDefault();
    satisfyVital(actor, ev.currentTarget.dataset.vitalReset);
  });

  // Зависимость (wdbc-5inv): «Удовлетворить» сбрасывает таймер, поле —
  // редактируемый объект зависимости (авто-подстановка идёт из submutation
  // только пока поле пустое, см. satisfyAddiction/rules/addiction.mjs).
  on(root, "[data-dep-satisfy]", "click", ev => {
    ev.preventDefault();
    const item = actor.items.get(ev.currentTarget.dataset.depSatisfy);
    if (item) satisfyAddiction(item);
  });
  on(root, "[data-dep-substance]", "change", ev => {
    const item = actor.items.get(ev.currentTarget.dataset.depSubstance);
    if (item) setAddictionSubstance(item, ev.currentTarget.value);
  });

  // Репликант: «Принять сыворотку» и бросок срока жизни (combat/replicant.mjs).
  on(root, "[data-serum-take]", "click", ev => {
    ev.preventDefault();
    takeSerum(actor);
  });
  on(root, "[data-lifespan-roll]", "click", ev => {
    ev.preventDefault();
    rollLifespan(actor);
  });

  const figPanel = root.querySelector(".bc-figure-panel");
  if (figPanel) attachImplantTooltips(figPanel);

  // Плавное появление/скрытие блока Спасение/Воскресить (wdbc-ycgk.1) — до
  // прочих слушателей смерти, чтобы состояние «до» бралось не из уже
  // перерисованного DOM.
  animateDeathActions(root, actor, !!actor.getFlag?.("warhammer-dbc", "deceased"));

  // Констатация смерти — останавливает кардиомонитор (плоская линия).
  on(root, ".bc-death-toggle", "change", async ev => {
    await setDeceased(actor, ev.currentTarget.checked);
  });

  // Стр. 232-233 («Смерть»): Спасение — Чудесное/Божественная Защита/
  // Замедленная Анимация; Воскресить — без формулы, только пока «мёртв».
  on(root, ".bc-death-save-btn", "click", () => showDeathSaveDialog(actor));
  on(root, ".bc-resurrect-btn", "click", () => doResurrect(actor));

  on(root, ".bc-side-btn", "click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const el = ev.currentTarget;
    await toggleImplantSide(actor.items.get(el.dataset.itemId), el.dataset.side);
  });
}
