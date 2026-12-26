// module/apps/content-sync-app.mjs
// ════════════════════════════════════════════════════════════════════════
//  Окно «Обновить мир» — превью и применение сверки предметов актёров с
//  паком (движок и правила см. module/apps/content-sync.mjs). Открывается
//  пунктом системных Настроек (warhammer-dbc.mjs, game.settings.registerMenu).
//
//  Единица применения — ЗАПИСЬ (один предмет одного актёра, одно поле), не
//  вся группа: у одноимённого поля разные актёры могут разойтись по-разному
//  (кто-то чисто, кто-то в конфликте). Строка-заголовок группы — просто
//  раскрывашка со сводным чекбоксом «отметить всё в группе» для удобства.
//
//  wdbc-1ccm: у свёрнутой группы единственный элемент управления в DOM —
//  агрегатный toggle-row чекбокс; отдельные data-entry чекбоксы каждой записи
//  рендерятся только когда group.expanded. ГМ, желавший поправить ОДНУ запись
//  внутри свёрнутой группы, физически не мог — переключался весь toggle-row.
//  Починка: любое использование toggle-row сразу разворачивает свою группу
//  (см. обработчик ниже), так что результат массового переключения виден
//  тут же и отдельные записи сразу доступны для точечной правки — не нужно
//  отдельно вспоминать про маленькую стрелку «▸ N акт.».
// ════════════════════════════════════════════════════════════════════════

import { buildLiveSyncReport, defaultSyncSelection, cleanSyncSelection, applySyncReport, fieldLabel, describeValue } from "./content-sync.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

// wdbc-1ccm: группы, которые стоит показать развёрнутыми сразу, а не
// свёрнутыми за агрегатным toggle-row. У группы с >1 записью, где выбор
// неоднороден (часть entryKey в selected, часть нет — типично «чистые» уже
// отмечены, «конфликтные» ещё нет), единственным видимым в свёрнутом виде
// элементом управления был бы toggle-row, а его переключение молча стёрло бы
// это различие вместо того, чтобы дать ГМу решить по каждой записи отдельно.
// Чистая функция — не зависит от rendering/DOM, тестируется напрямую.
export function rowsNeedingExpansion(rows, selected) {
  const keys = new Set();
  for (const row of rows) {
    if (row.entries.length <= 1) continue;
    const checkedCount = row.entries.filter(e => selected.has(e.entryKey)).length;
    if (checkedCount > 0 && checkedCount < row.entries.length) keys.add(row.key);
  }
  return keys;
}

function fmtVal(v, path) {
  // Механика Конструктора (wdbc-lddr) — дерево групп и записей: её JSON занял
  // бы весь экран и ничего бы не сказал, показываем сводку по записям.
  const summary = path ? describeValue(path, v) : null;
  if (summary !== null) return summary;
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// ApplicationV2 (не голый Application): game.settings.registerMenu (Foundry
// v14) требует FormApplication/ApplicationV2 у пункта меню и синхронно бросает
// иначе — этот бросок обрывал ВЕСЬ остаток общего Hooks.once("init", ...) в
// warhammer-dbc.mjs, из-за чего все настройки, зарегистрированные ПОСЛЕ этого
// пункта меню (sceneGroups, imperialCalendar/timeFlow и т.д. — десятки штук),
// не регистрировались вовсе на живом мире. Окно не использует настоящую
// сдачу формы (кнопки/чекбоксы уже сами всё обрабатывают в _onRender), поэтому
// блок form в DEFAULT_OPTIONS не нужен — ApplicationV2 его не требует.
export class ContentSyncApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-content-sync",
    classes: ["warhammer-dbc", "wh-holo", "wh-content-sync"],
    window: { title: "Обновить мир", resizable: true },
    position: { width: 820, height: 700 }
  };

  static PARTS = {
    body: {
      template: "systems/warhammer-dbc/templates/apps/content-sync.hbs",
      root: true, scrollable: [".wh-cs-body"]
    }
  };

  constructor(options = {}) {
    super(options);
    /** @type {{rows: object[], unmatched: object[]} | null} */
    this.report = null;
    this.selected = new Set();   // entryKey = "<actorId>::<itemId>::<path>"
    this.expanded = new Set();   // row.key раскрытых групп
  }

  async _ensureReport() {
    if (this.report) return;
    this.report = await buildLiveSyncReport();
    this.selected = defaultSyncSelection(this.report.rows);
    // Конфликт вперемешку с чистыми записями внутри одной группы — раскрыть
    // сразу, до первого клика ГМа (wdbc-1ccm). ДОБАВЛЯЕМ в this.expanded, а не
    // заменяем его целиком (wdbc-5tz): «Обновить список»/«Применить» сбрасывают
    // только this.report (перечитать пак и акторов заново), this.expanded —
    // память уже сделанных ГМом раскрытий (toggle-group/toggle-row ниже) и
    // должна её пережить. Замена целиком молча схлопывала бы то, что ГМ
    // раскрыл руками, при каждом «Обновить список».
    for (const key of rowsNeedingExpansion(this.report.rows, this.selected)) {
      this.expanded.add(key);
    }
  }

  _rowVM(row) {
    const entries = row.entries
      .slice()
      .sort((a, b) => a.actorName.localeCompare(b.actorName, "ru"))
      .map(e => ({
        ...e,
        checked: this.selected.has(e.entryKey),
        baseValStr: fmtVal(e.baseVal, row.path),
        actorValStr: fmtVal(e.actorVal, row.path)
      }));
    const checkedCount = entries.filter(e => e.checked).length;
    return {
      key: row.key, packName: row.packName, itemTypeLabel: row.itemTypeLabel,
      path: fieldLabel(row.path), packValStr: fmtVal(row.packVal, row.path),
      count: entries.length, checkedCount,
      allChecked: checkedCount === entries.length,
      noneChecked: checkedCount === 0,
      anyConflict: entries.some(e => e.status === "conflict"),
      // Соло-запись уже полностью показана в строке-заголовке (её же чекбокс) —
      // отдельный список из одного элемента ниже был бы просто дублем.
      expanded: entries.length > 1 && this.expanded.has(row.key),
      soloEntry: entries.length === 1 ? entries[0] : null,
      entries
    };
  }

  async _prepareContext(options) {
    await this._ensureReport();
    const rows = this.report.rows
      .slice()
      .sort((a, b) => a.packName.localeCompare(b.packName, "ru") || a.path.localeCompare(b.path, "ru"))
      .map(r => this._rowVM(r));
    const unmatched = this.report.unmatched
      .slice()
      .sort((a, b) => a.actorName.localeCompare(b.actorName, "ru") || a.itemName.localeCompare(b.itemName, "ru"));
    return {
      isGM: game.user.isGM,
      hasRows: rows.length > 0,
      rows,
      hasUnmatched: unmatched.length > 0,
      unmatchedCount: unmatched.length,
      unmatched,
      selectedCount: this.selected.size
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    const on = (sel, evt, fn) => el.querySelectorAll(sel).forEach(n => n.addEventListener(evt, fn));

    on("[data-act=toggle-group]", "click", e => {
      const key = e.currentTarget.closest("[data-row]")?.dataset.row;
      if (!key) return;
      if (this.expanded.has(key)) this.expanded.delete(key); else this.expanded.add(key);
      this.render(false);
    });

    on("[data-entry]", "change", e => {
      const key = e.currentTarget.dataset.entry;
      if (e.currentTarget.checked) this.selected.add(key); else this.selected.delete(key);
      this.render(false);
    });

    on("[data-act=toggle-row]", "change", e => {
      const rowKey = e.currentTarget.dataset.row;
      const row = this.report?.rows.find(r => r.key === rowKey);
      if (!row) return;
      for (const entry of row.entries) {
        if (e.currentTarget.checked) this.selected.add(entry.entryKey);
        else this.selected.delete(entry.entryKey);
      }
      // wdbc-1ccm: разворачиваем группу сразу после массового переключения —
      // ГМ должен увидеть, какие именно записи затронуты, и иметь возможность
      // тут же снять/поставить одну из них, не трогая соседние (data-entry
      // ниже, per-entry обработчик уже это умеет).
      this.expanded.add(rowKey);
      this.render(false);
    });

    // Полу-состояние группового чекбокса, когда отмечена только часть записей
    // (например чистые — да, конфликтные — ещё нет): HTML не выразит это
    // атрибутом checked, доставляем свойством после отрисовки.
    el.querySelectorAll("[data-act=toggle-row]").forEach(cb => {
      const row = this.report?.rows.find(r => r.key === cb.dataset.row);
      if (!row) return;
      const checkedCount = row.entries.filter(e => this.selected.has(e.entryKey)).length;
      cb.indeterminate = checkedCount > 0 && checkedCount < row.entries.length;
    });

    el.querySelector("[data-act=refresh]")?.addEventListener("click", () => {
      this.report = null;
      this.render(true);
    });

    el.querySelector("[data-act=select-clean]")?.addEventListener("click", () => {
      for (const key of cleanSyncSelection(this.report?.rows ?? [])) this.selected.add(key);
      this.render(false);
    });

    el.querySelector("[data-act=apply]")?.addEventListener("click", () => this._applySelected());
  }

  async _applySelected() {
    if (!this.selected.size) { ui.notifications?.info("Ничего не отмечено — нечего применять."); return; }
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Обновить мир" },
      content: `<p>Будет применено полей: <b>${this.selected.size}</b>. Это правит предметы актёров напрямую.</p>
                 <p>Рекомендуем перед этим сделать бэкап мира (Настройки → Управление мирами → Бэкап).</p>`,
      rejectClose: false
    });
    if (!ok) return;

    const { actors, items } = await applySyncReport(this.report, this.selected);
    ui.notifications?.info(`Обновление мира: ${this.selected.size} полей на ${items} предметах, ${actors} актёров.`);
    this.report = null;
    this.render(true);
  }
}

export function openContentSync() {
  if (!game.user.isGM) { ui.notifications?.warn("«Обновить мир» — только для МИ."); return; }
  new ContentSyncApp().render(true);
}
