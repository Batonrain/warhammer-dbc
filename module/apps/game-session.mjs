// module/apps/game-session.mjs
// ════════════════════════════════════════════════════════════════════════
//  Игровая Сессия / Сцена — общая для стола хронология поверх календаря.
//  Действия (triggerNewScene/triggerSessionEnd) вызываются кнопками,
//  встроенными прямо в тело виджета «Летоисчисление»
//  (см. module/apps/imperial-calendar.mjs) — виден только ГМ, две кнопки:
//    🎬 Новая сцена   — откатывает разовые-за-СЦЕНУ эффекты
//                        (flags.warhammer-dbc.usageLimit.scope === "scene").
//    ⏻ Конец сессии   — откатывает разовые-за-СЕССИЮ эффекты
//                        (scope === "session") и восполняет пул
//                        Очков Судьбы/Бесчестия (system.fate.value = .max,
//                        плюс system.dp.ip у Демон-Принца).
//  Оба клика — публичное чат-сообщение и 3-секундная надпись на экране
//  у ВСЕХ клиентов (сокет-бродкаст поверх общего канала "system.warhammer-dbc",
//  тот же, что уже используется для остальной системы — см. warhammer-dbc.mjs).
//
//  Метка «разово за сцену/сессию» (flags.warhammer-dbc.usageLimit =
//  {scope:"scene"|"session", used:bool}) — общий примитив для ПРЕДМЕТОВ: эта
//  панель откатывает used→false по scope у всего, что такую метку носит.
//  У возможностей из реестра правил предмета-носителя нет, поэтому у них своя
//  метка на самом акторе — flags.warhammer-dbc.usageLimits.<возможность>,
//  см. isRuleUsageUsed/markRuleUsageUsed ниже. Ею живёт «Абсолютная вера в
//  прошлое» (Мир-кладбище): один раз за столкновение.
//
//  Все четыре формы «разово» (round/battle/scene/session) — тонкие обёртки
//  этого файла над module/rules/cooldown.mjs (wdbc-f4jt): там единая метка
//  usageLimits.<key> и чтение/запись ОДНОЙ записи, здесь остаётся то, что
//  реально Foundry-тяжёлое и специфично для этой панели — массовый скан всех
//  актёров/предметов по кнопке (resetUsageLimit), сами кнопки, чат-баннеры и
//  восполнение пулов Судьбы/Бесчестия. Имена и поведение экспортов здесь
//  сохранены ради существующих вызывающих мест — новый код пусть берёт
//  cooldown.mjs напрямую.
// ════════════════════════════════════════════════════════════════════════

import {
  isCapabilityAvailable, markCapabilityUsed,
  isRuleUsageUsed as cooldownIsRuleUsageUsed, markRuleUsageUsed as cooldownMarkRuleUsageUsed
} from "../rules/cooldown.mjs";
import { actorInfamyMax } from "./infamy-points.mjs";
import { breakBloodFlameOnSceneEnd } from "../combat/blood-flame.mjs";
import { revertSunderingOnSceneEnd } from "../combat/sundering.mjs";
import { revertLegacyKillerOnSceneEnd } from "../combat/legacy-weapon-killer.mjs";
import { endBattleFormsOnSceneEnd } from "./battle-forms.mjs";
import { endInspiredWrathOnSceneEnd } from "../combat/inspire-wrath.mjs";
import { DIVINE_PROTECTION_FLAG } from "../rules/death-save.mjs";
import { wakeDivineProtected } from "../sheets/tabs/death.mjs";
import { worldAndTokenActors } from "../migrations/unlinked-tokens.mjs";
import { refillResourcePools } from "./resource-pools.mjs";

const BANNER_TEXT = {
  scene:   "Поворот судьбы",
  session: "Боги отворачивают взор"
};

function bannerCard(title, text) {
  return `<div class="wh-sess-chat-card">
      <div class="wh-sess-chat-title">${title}</div>
      <div class="wh-sess-chat-text">${text}</div>
    </div>`;
}

/**
 * Показать 3-секундную надпись поверх экрана (локально на этом клиенте).
 * `fontFamily` — необязательный CSS font-family stack, переопределяет
 * дефолтный Oswald только у ЭТОГО баннера (используется календарём — свой
 * шрифт титра, см. imperial-calendar.mjs); Сессия/Сцена его не передают и
 * остаются на дефолтном шрифте.
 */
export function showFateTurnBanner(text, { fontFamily } = {}) {
  try {
    const el = document.createElement("div");
    el.className = "wh-sess-banner";
    const span = document.createElement("span");
    span.className = "wh-sess-banner-text";
    span.textContent = text; // textContent, не innerHTML — text может быть произвольным GM-вводом
    if (fontFamily) span.style.fontFamily = fontFamily;
    el.appendChild(span);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  } catch (e) { console.warn("Warhammer DBC | game-session banner", e); }
}

/** Разослать баннер всем клиентам — сокет не возвращается себе, поэтому себе показываем сразу. */
function broadcastBanner(text) {
  showFateTurnBanner(text);
  try { game.socket.emit("system.warhammer-dbc", { action: "sessionSceneBanner", text }); } catch (e) {}
}

// ── Разовые-за-сцену возможности актора ─────────────────────────────────────
// Метка usageLimit выше лежит на ПРЕДМЕТЕ, и это годится, пока у способности
// есть предмет-носитель. У возможности из реестра правил (grantFlag) носителя
// нет: правило приходит от Происхождения, расы или книги, а не от предмета.
// Поэтому вторая, такая же по смыслу метка живёт на самом акторе и ключуется
// именем возможности — см. заголовок файла, тонкая обёртка над cooldown.mjs.

/** Израсходована ли разовая возможность актора в текущем scope. */
export function isRuleUsageUsed(actor, flag) {
  return cooldownIsRuleUsageUsed(actor, flag);
}

/** Отметить разовую возможность актора израсходованной до конца сцены/сессии. */
export async function markRuleUsageUsed(actor, flag, scope = "scene") {
  return cooldownMarkRuleUsageUsed(actor, flag, scope);
}

// ── Разовые-за-РАУНД возможности актора ─────────────────────────────────────
// См. заголовок файла — обёртки над module/rules/cooldown.mjs (unit="round").

/** Доступна ли Раз-в-Раунд возможность актора в текущем Раунде боя. */
export function isRoundCapabilityAvailable(actor, flag) {
  return isCapabilityAvailable(actor, flag, "round");
}

/** Отметить Раз-в-Раунд возможность актора потраченной в текущем Раунде. */
export async function markRoundCapabilityUsed(actor, flag) {
  return markCapabilityUsed(actor, flag, "round");
}

/** Патч сброса одного usageLimits-словаря (плоского {key: {scope, used, count}}) по scope — used→false, count→0. */
function usageLimitsResetPatch(limits, scope, prefix) {
  const patch = {};
  for (const [key, entry] of Object.entries(limits || {})) {
    if (entry?.scope !== scope) continue;
    if (entry.used) patch[`${prefix}.${key}.used`] = false;
    if (entry.count) patch[`${prefix}.${key}.count`] = 0;
  }
  return patch;
}

/**
 * Сбросить разовые-за-scope эффекты: метки usageLimit у предметов, метки
 * usageLimits (round/battle/scene/session, булевые И счётчики — wdbc-f4jt)
 * возможностей у самих акторов, и ТЕ ЖЕ usageLimits на предметах — с
 * появлением кнопки «▶ Запустить» (module/apps/mechanics.mjs) флаг
 * перезарядки scene/session-записи kind:"script" живёт на предмете, а не
 * акторе (тем же приёмом, что slowReload оружия корабля), и без этой ветки
 * никогда бы не откатывался.
 */
export async function resetUsageLimit(scope) {
  let n = 0;
  for (const actor of worldAndTokenActors()) {
    const updates = [];
    for (const it of actor.items) {
      const patch = {};
      const ul = it.getFlag("warhammer-dbc", "usageLimit");
      if (ul?.scope === scope && ul?.used) patch["flags.warhammer-dbc.usageLimit.used"] = false;
      Object.assign(patch, usageLimitsResetPatch(
        it.getFlag("warhammer-dbc", "usageLimits"), scope, "flags.warhammer-dbc.usageLimits"
      ));
      if (Object.keys(patch).length) updates.push({ _id: it.id, ...patch });
    }
    if (updates.length) {
      await actor.updateEmbeddedDocuments("Item", updates);
      n += updates.length;
    }
    const actorUpd = usageLimitsResetPatch(
      actor.getFlag("warhammer-dbc", "usageLimits"), scope, "flags.warhammer-dbc.usageLimits"
    );
    if (Object.keys(actorUpd).length) {
      await actor.update(actorUpd);
      n += Object.keys(actorUpd).length;
    }
  }
  return n;
}

/**
 * Восполнить Очки Судьбы/Бесчестия всем акторам (system.fate + Демон-Принц
 * system.dp.ip).
 *
 * Максимум Хаосита (alignment "heretic") — Inf.b, не хранимый
 * system.fate.max (wdbc-k1hc, тот же разбор, что у actor-sheet.mjs::
 * _infamyMax/hud.mjs): восполнение до fate.max откатывало пул Бесчестия не к
 * реальному потолку персонажа, а к постороннему числу (Судьба обычного
 * Персонажа для Хаосита самой роли не играет). actorInfamyMax считает нужный
 * максимум по типу/alignment сама.
 */
export async function refillFatePools() {
  for (const actor of worldAndTokenActors()) {
    const upd = {};
    if (actor.type === "demonPrince") {
      upd["system.dp.ip"] = actorInfamyMax(actor);
    } else {
      const max = actorInfamyMax(actor);
      if (max > 0) upd["system.fate.value"] = max;
    }
    if (Object.keys(upd).length) await actor.update(upd);
  }
}

/**
 * Божественная Защита (rules/death-save.mjs) держится «до конца сессии» —
 * неуязвимость и только полудвижения снимаются здесь у всех актёров мира.
 * Конец сессии — и конец сцены: сперва будим (wakeDivineProtected ищет
 * именно этот флаг), потом снимаем флаг — иначе «Без сознания» навсегда.
 */
async function endDivineProtection() {
  const actors = worldAndTokenActors();
  await wakeDivineProtected(actors);
  for (const actor of actors) {
    if (actor.getFlag?.("warhammer-dbc", DIVINE_PROTECTION_FLAG)) {
      await actor.unsetFlag("warhammer-dbc", DIVINE_PROTECTION_FLAG);
    }
  }
}

export async function triggerNewScene() {
  if (!game.user.isGM) return;
  await resetUsageLimit("scene");
  // Кровавое Пламя (Дар Кхорна): книга ломает оружие «по окончании боя ИЛИ
  // СЦЕНЫ». Конец боя ловится по deleteCombat, конец сцены — здесь.
  await breakBloodFlameOnSceneEnd();
  // Ревенант: временное Оружие Наследия — «до конца боя» или сцены.
  await (await import("../combat/revenant-pact.mjs")).clearRevenantOnSceneEnd();
  // Sundering/Разделение (wdbc-1rno, Тзинч): «в конце сцены обе копии
  // исчезают» — тот же такт конца сцены, что и Кровавое Пламя выше.
  await revertSunderingOnSceneEnd();
  // Убийца, Оружие Наследия (wdbc-t3c3t.4): Felling «до конца боя или сцены».
  await revertLegacyKillerOnSceneEnd();
  // Боевые формы субрас Зверолюда (apps/battle-forms.mjs): «до конца боя или сцены».
  await endBattleFormsOnSceneEnd();
  // Вдохновить Гнев (combat/inspire-wrath.mjs): временная Ненависть слушателей «до конца сцены».
  await endInspiredWrathOnSceneEnd();
  // Страх (стр. 53): пройденные рейтинги и штраф Шока «до конца сцены».
  await (await import("../combat/fear.mjs")).clearFearSceneState();
  // Божественная Защита: без сознания «до конца сцены или боя».
  await wakeDivineProtected(worldAndTokenActors());
  // Таланты, включённые «до конца боя или сцены» (apps/item-activation.mjs).
  await (await import("./item-activation.mjs")).clearActivationsOnSceneEnd();
  await (await import("../combat/resplendent-raiment.mjs")).clearRaimentMarks();
  // Пулы ресурсов архетипов, что восполняются «с новой сценой» (Очки Мести).
  await refillResourcePools("scene");
  await ChatMessage.create({
    speaker: { alias: "МИ" },
    content: bannerCard("🎬 Новая сцена", BANNER_TEXT.scene)
  });
  broadcastBanner(BANNER_TEXT.scene);
}

export async function triggerSessionEnd() {
  if (!game.user.isGM) return;
  // Конец сессии подразумевает и конец текущей сцены — откатываем то же,
  // что triggerNewScene(), но БЕЗ её собственного чата/баннера («Поворот
  // судьбы»): игроки увидят только одно объявление — про конец сессии.
  await resetUsageLimit("scene");
  await resetUsageLimit("session");
  await breakBloodFlameOnSceneEnd();
  // Ревенант: временное Оружие Наследия — «до конца боя» или сцены.
  await (await import("../combat/revenant-pact.mjs")).clearRevenantOnSceneEnd();
  // Sundering/Разделение (wdbc-1rno, Тзинч): «в конце сцены обе копии
  // исчезают» — тот же такт конца сцены, что и Кровавое Пламя выше.
  await revertSunderingOnSceneEnd();
  // Убийца, Оружие Наследия (wdbc-t3c3t.4): Felling «до конца боя или сцены».
  await revertLegacyKillerOnSceneEnd();
  await endBattleFormsOnSceneEnd();
  await (await import("./item-activation.mjs")).clearActivationsOnSceneEnd();
  await (await import("../combat/resplendent-raiment.mjs")).clearRaimentMarks();
  await endInspiredWrathOnSceneEnd();
  // Страх (стр. 53): пройденные рейтинги и штраф Шока «до конца сцены».
  await (await import("../combat/fear.mjs")).clearFearSceneState();
  await endDivineProtection();
  await refillFatePools();
  // Конец сессии — и конец сцены: пулы «с новой сценой» и «в конце сессии».
  await refillResourcePools("session");
  await ChatMessage.create({
    speaker: { alias: "МИ" },
    content: bannerCard("⏻ Конец сессии", BANNER_TEXT.session)
  });
  broadcastBanner(BANNER_TEXT.session);
}
