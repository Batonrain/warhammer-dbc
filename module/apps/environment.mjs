// ════════════════════════════════════════════════════════════════════════
//  Окружающая Среда — окно ГМа (когитаторный стиль) + экранный виджет.
//  • Окно: левое меню-категории (Погода/Температура/Гравитация/Радиация),
//    справа — редактор с живым предпросмотром механики (корбук 483-484).
//    Только ГМ. Правки авто-сохраняются во флаг текущей сцены.
//  • Виджет: в левом-нижнем углу (справа от списка игроков) — видят ВСЕ.
// ════════════════════════════════════════════════════════════════════════

import {
  WEATHER, WEATHER_GROUPS, RAD_TABLE, RAD_PROTECTION, envView, defaultEnv
} from "../constants/environment.mjs";
import { resolveEnvContainer, readEnvForScene, primaryGroupForScene, envSceneHasOverride } from "../constants/scene-nexus.mjs";
import { esc } from "../helpers/utils.mjs";
import { rollTempHazardTest } from "../combat/temperature-hazard.mjs";
import { HAZARD_FREQ_OPTIONS } from "../rules/temperature-hazard.mjs";
import { radiationExposure, shelterOptions } from "../combat/radiation-scene.mjs";
import { RAD_SHELTER_FLAG } from "../rules/radiation-scene.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
function currentScene() { return canvas?.scene ?? game.scenes?.current ?? null; }

const CATS = [
  { key: "weather", label: "Погода",      icon: "🌤" },
  { key: "temp",    label: "Температура",  icon: "🌡" },
  { key: "gravity", label: "Гравитация",   icon: "🪐" },
  { key: "rad",     label: "Радиация",     icon: "☢" },
  { key: "vacuum",  label: "Вакуум",       icon: "🌌" }
];

export class EnvironmentApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-environment",
    classes: ["warhammer-dbc", "wh-holo", "wh-environment"],
    window: { title: "Окружающая Среда", resizable: true },
    position: { width: 720, height: 560 }
  };

  static PARTS = {
    body: {
      template: "systems/warhammer-dbc/templates/apps/environment.hbs",
      root: true
    }
  };

  constructor(...args) { super(...args); this.uiState = { cat: "weather", target: null }; }

  async _prepareContext(options) {
    const isGM  = game.user.isGM;
    const scene = currentScene();
    const group = scene ? primaryGroupForScene(scene.id) : null;
    const inGroup = !!group;
    const hasOverride = envSceneHasOverride(scene);
    // Область правки: по умолчанию — группа (если сцена в группе), иначе сцена.
    if (this.uiState.target == null) this.uiState.target = hasOverride ? "scene" : (inGroup ? "group" : "scene");
    if (!inGroup) this.uiState.target = "scene";
    const target = this.uiState.target;
    // Для показа: если правим сцену без override — показываем унаследованное от группы.
    const shown = (target === "scene" && !hasOverride) ? readEnvForScene(scene) : resolveEnvContainer(scene, target).read();
    const v = envView(shown);
    return {
      isGM,
      sceneName: scene?.name || "— нет активной сцены —",
      inGroup, groupName: group?.name || "", target,
      isTargetGroup: target === "group", isTargetScene: target === "scene",
      hasOverride,
      cat: this.uiState.cat,
      cats: CATS.map(c => ({ ...c, active: c.key === this.uiState.cat })),
      isWeather: this.uiState.cat === "weather",
      isTemp:    this.uiState.cat === "temp",
      isGravity: this.uiState.cat === "gravity",
      isRad:     this.uiState.cat === "rad",
      isVacuum:  this.uiState.cat === "vacuum",
      env: v,
      // Частоты тестов на Холод и удушье (core-11) — только известные движку.
      coldFreqOptions:   freqOptions(v.temp.coldFreq),
      oxygenFreqOptions: freqOptions(v.oxygen.freq),
      weatherGroups: WEATHER_GROUPS.map(g => ({
        label: g.label,
        items: WEATHER.filter(w => w.grp === g.grp).map(w => ({ ...w, selected: w.key === v.weather.key && !v.weather.custom }))
      })),
      weatherCustom: v.weather.custom ? v.raw.weatherText : "",
      gravPresets: [0, 0.2, 0.5, 0.8, 1, 1.5, 2, 3].map(g => ({ g, selected: Number(v.raw.gravity) === g })),
      radLevels: [0, ...RAD_TABLE.map(r => r.lvl)].map(l => ({ l, selected: v.rad.value === l })),
      radTable: RAD_TABLE,
      radProtection: RAD_PROTECTION,
      radTokens: isGM ? this._radTokens(scene) : [],
      note: v.note
    };
  }

  /** Персонажи сцены с их защитой и укрытием — радиация сцены считается по ним (wdbc-c5vf0). */
  _radTokens(scene) {
    const out = [];
    const seen = new Set();
    for (const t of scene?.tokens ?? []) {
      const actor = t.actor;
      if (!actor || actor.type !== "character" || seen.has(t.id)) continue;
      seen.add(t.id);
      const ex = radiationExposure(actor);
      out.push({
        tokenId: t.id, name: t.name || actor.name,
        protection: ex?.protection.immune ? "иммунитет" : (ex?.protection.parts.join(", ") || "—"),
        effective: ex?.effective ?? 0,
        shelters: shelterOptions(actor.getFlag("warhammer-dbc", RAD_SHELTER_FLAG))
      });
    }
    return out;
  }

  async _patch(patch) {
    const scene = currentScene();
    if (!scene) { ui.notifications?.warn("Окружение: нет активной сцены."); return; }
    const c = resolveEnvContainer(scene, this.uiState.target);
    // Первое сохранение override сцены — засеять текущим эффективным окружением.
    const base = (this.uiState.target === "scene" && !envSceneHasOverride(scene)) ? readEnvForScene(scene) : c.read();
    await c.write({ ...base, ...patch });
    this.render(false);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;

    // Категории (левое меню)
    el.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => { this.uiState.cat = b.dataset.cat; this.render(false); }));

    if (!game.user.isGM) return;   // редактирование — только ГМ

    // Область правки: Группа / Сцена
    el.querySelectorAll("[data-target]").forEach(b => b.addEventListener("click", () => { this.uiState.target = b.dataset.target; this.render(false); }));
    // Убрать переопределение сцены → вернуться к окружению группы
    el.querySelector("[data-act=clearOverride]")?.addEventListener("click", async () => {
      const scene = currentScene(); if (!scene) return;
      await resolveEnvContainer(scene, "scene").clear?.();
      this.uiState.target = "group";
      this.render(false);
    });

    // Погода
    el.querySelectorAll("[data-weather]").forEach(b => b.addEventListener("click", () => this._patch({ weather: b.dataset.weather, weatherText: "" })));
    el.querySelector("[name=weatherText]")?.addEventListener("change", e => this._patch({ weatherText: e.target.value.trim() }));

    // Температура
    const tempIn = el.querySelector("[name=temp]");
    tempIn?.addEventListener("change", e => this._patch({ temp: Math.round(Number(e.target.value) || 0) }));
    el.querySelector("[name=tempRange]")?.addEventListener("input", e => { if (tempIn) tempIn.value = e.target.value; });
    el.querySelector("[name=tempRange]")?.addEventListener("change", e => this._patch({ temp: Math.round(Number(e.target.value) || 0) }));
    el.querySelectorAll("[data-tempstep]").forEach(b => b.addEventListener("click", () => {
      this._patch({ temp: Math.round((readEnvForScene(currentScene()).temp || 0) + Number(b.dataset.tempstep)) });
    }));

    // Холод и «мало кислорода» (core-11): модификатор и частота ГМа, 🎲 — тест.
    el.querySelector("[name=coldMod]")?.addEventListener("change", e => this._patch({ coldMod: Math.round(Number(e.target.value) || 0) }));
    el.querySelector("[name=coldFreq]")?.addEventListener("change", e => this._patch({ coldFreq: e.target.value }));
    el.querySelector("[name=lowOxygen]")?.addEventListener("change", e => this._patch({ lowOxygen: e.target.checked }));
    el.querySelector("[name=oxygenMod]")?.addEventListener("change", e => this._patch({ oxygenMod: Math.round(Number(e.target.value) || 0) }));
    el.querySelector("[name=oxygenFreq]")?.addEventListener("change", e => this._patch({ oxygenFreq: e.target.value }));
    el.querySelector("[data-act=coldRoll]")?.addEventListener("click", () => rollEnvHazard("temp"));
    el.querySelector("[data-act=oxygenRoll]")?.addEventListener("click", () => rollEnvHazard("oxygen"));

    // Гравитация
    el.querySelector("[name=gravity]")?.addEventListener("change", e => this._patch({ gravity: Math.max(0, Number(e.target.value) || 0) }));
    el.querySelectorAll("[data-grav]").forEach(b => b.addEventListener("click", () => this._patch({ gravity: Number(b.dataset.grav) })));

    // Радиация
    el.querySelectorAll("[data-rad]").forEach(b => b.addEventListener("click", () => this._patch({ rad: Number(b.dataset.rad) })));
    el.querySelector("[name=radRange]")?.addEventListener("change", e => this._patch({ rad: Number(e.target.value) || 0 }));

    // Вакуум (корбук стр. 483): флаг сцены и Взрывная Декомпрессия (шаблон на сцене).
    el.querySelectorAll("[data-vacuum]").forEach(b => b.addEventListener("click", () => this._patch({ vacuum: b.dataset.vacuum === "on" })));
    el.querySelector("[data-act=decompress]")?.addEventListener("click", async () => {
      const width = Number(el.querySelector("[name=breachWidth]")?.value);
      const { placeDecompression } = await import("../combat/vacuum.mjs");
      await placeDecompression(width);
    });

    // Укрытие персонажа (здание/бункер) — часть защиты от радиации сцены.
    el.querySelectorAll("[data-rad-shelter]").forEach(sel => sel.addEventListener("change", async e => {
      const token = currentScene()?.tokens?.get(sel.dataset.radShelter);
      if (!token?.actor) return;
      await token.actor.setFlag("warhammer-dbc", RAD_SHELTER_FLAG, e.target.value);
      this.render(false);
    }));

    // Заметка ГМа (видна игрокам в виджете)
    el.querySelector("[name=note]")?.addEventListener("change", e => this._patch({ note: e.target.value.trim() }));

    // Сброс к норме. Селектор нарочно скопирован в границы своего контейнера
    // (.wh-env) — на общей странице «Сцена» (scene-settings.mjs) el общий для
    // Окружения и Завесы, а у обеих кнопок одинаковый data-act=reset
    // (wdbc-gyj: без .wh-env первый querySelector на общем корне находил
    // именно эту кнопку, и клик по ней стирал Завесу вместо Окружения).
    el.querySelector(".wh-env [data-act=reset]")?.addEventListener("click", () => this._patch(defaultEnv()));
  }
}

// Своего окна у Окружения больше нет (wdbc-59if). EnvironmentApp остался
// строительным блоком объединённой страницы «Сцена» (module/apps/
// scene-settings.mjs) — она берёт отсюда и разметку, и методы. Прежние
// openEnvironment()/refreshEnvironment() удалены НАМЕРЕННО: пока у старого
// окна оставался собственный вход, кнопка «Окружающая Среда» и клик по
// виджету вели в него, и объединения ГМ не видел. Открывать и обновлять —
// openSceneSettings("env") / refreshSceneSettings().

// ══════════════════════════ ЭКРАННЫЙ ВИДЖЕТ ════════════════════════════════
// Постоянная панель в левом-нижнем углу (справа от списка игроков) — для ВСЕХ.
function _widgetHTML(v) {
  const rows = [];
  rows.push(`<div class="wh-env-w-row" style="--c:${v.weather.tone}">
    <span class="wh-env-w-ic">${v.weather.icon}</span>
    <span class="wh-env-w-k">${esc(v.weather.rowLabel)}</span>
    <span class="wh-env-w-v">${esc(v.weather.label)}</span>
  </div>`);
  const tSign = v.temp.testSigned ? `T${v.temp.testSigned}` : "";
  // Тест на Жару/Холод (wdbc-1rno) — раньше temp.test был только отображением
  // (constants/environment.mjs::tempEffect подключён исключительно сюда),
  // теперь combat/temperature-hazard.mjs::rollTempHazardTest катает его по-настоящему
  // (T+модификатор, провал — Усталость+1), кнопка появляется только в жаре
  // (холод книга отдаёт ГМу) — виджет открыт всем игрокам, не только ГМу.
  const isCold = v.temp.kind === "cold";
  const coldSign = v.temp.coldMod ? (v.temp.coldMod > 0 ? `+${v.temp.coldMod}` : `${v.temp.coldMod}`) : "+0";
  const tempBtn = (v.temp.active || isCold)
    ? `<button type="button" class="wh-env-w-temp-btn" title="Тест T (${isCold ? `Холод, T${coldSign}` : tSign})">🎲</button>` : "";
  rows.push(`<div class="wh-env-w-row" style="--c:${v.temp.tone}">
    <span class="wh-env-w-ic">🌡</span>
    <span class="wh-env-w-k">Температура</span>
    <span class="wh-env-w-v">${v.temp.value}°C${tSign ? ` <b class="wh-env-w-t">${tSign}</b>` : ""}</span>
    ${tempBtn}
  </div>`);
  rows.push(`<div class="wh-env-w-row" style="--c:${v.gravity.tone}">
    <span class="wh-env-w-ic">🪐</span>
    <span class="wh-env-w-k">Гравитация</span>
    <span class="wh-env-w-v">${v.gravity.kind === "zero" ? "0G" : Number(v.gravity.value).toFixed(1) + "G"}</span>
  </div>`);
  const radCls = v.rad.active ? " danger" : "";
  rows.push(`<div class="wh-env-w-row${radCls}" style="--c:${v.rad.tone}">
    <span class="wh-env-w-ic">☢</span>
    <span class="wh-env-w-k">Радиация</span>
    <span class="wh-env-w-v">${v.rad.active ? `ур. ${v.rad.value}` : "норма"}</span>
  </div>`);
  // Вакуум (стр. 483): строка видна, только пока сцена без воздуха; кнопка —
  // тест вакуума (combat/vacuum.mjs) за выделенные токены или моего персонажа.
  if (v.vacuum.active) {
    rows.push(`<div class="wh-env-w-row danger" style="--c:${v.vacuum.tone}">
    <span class="wh-env-w-ic">🌌</span>
    <span class="wh-env-w-k">Вакуум</span>
    <span class="wh-env-w-v">T+0 каждый Ход</span>
    <button type="button" class="wh-env-w-vacuum-btn" title="Тест вакуума: T+0 (Trade (Voidfarer)(T)+10), задержка дыхания −30">🎲</button>
  </div>`);
  }
  // Мало кислорода (core-11): строка и 🎲 — тест на удушье.
  if (v.oxygen?.active) {
    const oSign = v.oxygen.mod ? (v.oxygen.mod > 0 ? `+${v.oxygen.mod}` : `${v.oxygen.mod}`) : "+0";
    rows.push(`<div class="wh-env-w-row danger" style="--c:#c8a0ff">
    <span class="wh-env-w-ic">🫁</span>
    <span class="wh-env-w-k">Мало кислорода</span>
    <span class="wh-env-w-v">T${oSign}${v.oxygen.freq ? ` · ${esc(v.oxygen.freq)}` : ""}</span>
    <button type="button" class="wh-env-w-oxygen-btn" title="Тест на удушье: T${oSign}">🎲</button>
  </div>`);
  }
  const note = v.note ? `<div class="wh-env-w-note">${esc(v.note)}</div>` : "";
  return `<div class="wh-env-w-head"><span class="wh-env-w-led"></span><span class="wh-env-w-title">ОКРУЖЕНИЕ</span><span class="wh-env-w-collapse" title="Свернуть/развернуть">▾</span></div>
    <div class="wh-env-w-body">${rows.join("")}</div>${note}`;
}

// Восстанавливает позицию из localStorage или ставит дефолт правее списка игроков.
function _applyEnvPos(el) {
  let pos = null;
  try { pos = JSON.parse(localStorage.getItem("wh-env-pos") || "null"); } catch (e) {}
  if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
    el.style.left = `${pos.left}px`; el.style.top = `${pos.top}px`;
  } else {
    // Дефолт: правее списка игроков и выше нижнего HUD (можно перетащить).
    el.style.left = "232px";
    el.style.top  = `${Math.max(10, (window.innerHeight || 800) - 340)}px`;
  }
  el.style.right = "auto"; el.style.bottom = "auto";
}

// Перетаскивание за шапку (позиция сохраняется на клиенте).
function _wireEnvDrag(el) {
  const head = el.querySelector(".wh-env-w-head");
  if (!head) return;
  head.addEventListener("mousedown", ev => {
    if (ev.target.closest(".wh-env-w-collapse")) return;   // клик по «свернуть» — не тащим
    ev.preventDefault();
    const r = el.getBoundingClientRect();
    const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    el.classList.add("dragging");
    const move = e => {
      const left = Math.max(0, Math.min(window.innerWidth  - 40, e.clientX - dx));
      const top  = Math.max(0, Math.min(window.innerHeight - 24, e.clientY - dy));
      el.style.left = `${left}px`; el.style.top = `${top}px`;
      el.style.right = "auto"; el.style.bottom = "auto";
    };
    const up = () => {
      el.classList.remove("dragging");
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      try { localStorage.setItem("wh-env-pos", JSON.stringify({ left: parseFloat(el.style.left), top: parseFloat(el.style.top) })); } catch (e) {}
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });
}

/**
 * За кого катать тест на Жару/Холод с виджета: выделенные токены (у каждого
 * свой актор, без повторов), иначе назначенный персонаж (wdbc-4umq).
 */
/** Варианты частоты для выпадашки: «— без ограничения —» и известные движку. */
function freqOptions(cur) {
  return [{ v: "", l: "— без ограничения —" }, ...HAZARD_FREQ_OPTIONS.map(o => ({ v: o, l: o }))]
    .map(o => ({ ...o, selected: o.v === (cur || "") }));
}

/**
 * За кого бросать тест окружения: выделенные токены, иначе «мой персонаж»;
 * у ГМа без выделения — все персонажи игроков на сцене (core-11, макет).
 */
function envRollActors() {
  const actors = envTestActors(canvas?.tokens?.controlled, game.user?.character);
  if (actors.length || !game.user?.isGM) return actors;
  return [...new Set((currentScene()?.tokens ?? []).map(t => t.actor).filter(a => a?.hasPlayerOwner))];
}

/** 🎲 Холод/Жара («temp») или удушье («oxygen») за envRollActors(). */
async function rollEnvHazard(kind) {
  const actors = envRollActors();
  if (!actors.length) return ui.notifications?.warn("Выделите токены или назначьте персонажа (User → Character) — тест не за кого катать.");
  if (kind === "oxygen") {
    const { rollThinAirTest } = await import("../combat/thin-air.mjs");
    for (const actor of actors) await rollThinAirTest(actor);
  } else {
    for (const actor of actors) await rollTempHazardTest(actor);
  }
}

export function envTestActors(controlledTokens = [], userCharacter = null) {
  const fromTokens = [...new Set((controlledTokens ?? []).map(t => t?.actor).filter(Boolean))];
  if (fromTokens.length) return fromTokens;
  return userCharacter ? [userCharacter] : [];
}

export function refreshEnvWidget() {
  try {
    const scene = currentScene();
    let el = document.getElementById("wh-env-widget");
    if (!scene) { el?.remove(); return; }
    const fresh = !el;
    if (!el) {
      el = document.createElement("div");
      el.id = "wh-env-widget";
      document.body.appendChild(el);
      if (localStorage.getItem("wh-env-collapsed") === "1") el.classList.add("collapsed");
    }
    el.classList.toggle("gm", game.user.isGM);
    el.innerHTML = _widgetHTML(envView(readEnvForScene(scene)));
    if (fresh) _applyEnvPos(el);
    _wireEnvDrag(el);
    // Свернуть/развернуть.
    el.querySelector(".wh-env-w-collapse")?.addEventListener("click", ev => {
      ev.stopPropagation();
      const c = el.classList.toggle("collapsed");
      try { localStorage.setItem("wh-env-collapsed", c ? "1" : "0"); } catch (e) {}
    });
    // Тест на Жару/Холод (wdbc-1rno) — за выделенные токены, а если их нет,
    // за «моего персонажа» (User#character). Виджет глобальный, не листа; у ГМа
    // назначенного персонажа обычно нет — его способ указать «за кого» —
    // выделение токенов (wdbc-4umq).
    el.querySelector(".wh-env-w-temp-btn")?.addEventListener("click", ev => { ev.stopPropagation(); rollEnvHazard("temp"); });
    el.querySelector(".wh-env-w-oxygen-btn")?.addEventListener("click", ev => { ev.stopPropagation(); rollEnvHazard("oxygen"); });
    // Тест вакуума (trade-voidfarer-10-wdbc-dbveg) — за тех же, кого катает кнопка Жары/Холода.
    el.querySelector(".wh-env-w-vacuum-btn")?.addEventListener("click", async ev => {
      ev.stopPropagation();
      const actors = envTestActors(canvas?.tokens?.controlled, game.user?.character);
      if (!actors.length) return ui.notifications?.warn("Выделите токены или назначьте персонажа (User → Character) — тест не за кого катать.");
      const { askAndRollVacuum } = await import("../combat/vacuum.mjs");
      for (const actor of actors) await askAndRollVacuum(actor);
    });
    // Клик по телу открывает окно (только ГМ) — объединённую страницу «Сцена»
    // на разделе «Окружение», а не старое отдельное окно (wdbc-59if). Импорт
    // динамический: scene-settings.mjs сам берёт EnvironmentApp отсюда, и
    // статический импорт замкнул бы кольцо.
    el.querySelector(".wh-env-w-body")?.addEventListener("click", () => {
      if (!game.user.isGM) return;
      import("./scene-settings.mjs").then(m => m.openSceneSettings("env"))
        .catch(e => console.warn("warhammer-dbc | env widget → Сцена", e));
    });
  } catch (e) { console.warn("warhammer-dbc | env widget", e); }
}
