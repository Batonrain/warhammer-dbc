// module/sheets/v2-helpers.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Обвязка листов на ApplicationV2 (этап 6, эпик wdbc-ff4.10).
//
//  ApplicationV2 зовёт обработчик [data-action] с this = лист и элементом-
//  источником вторым аргументом. Всё, что при этом получается одинаковым у
//  всех листов, живёт здесь: до выделения whenEditable была скопирована в
//  четыре листа, onTab — в четыре, filePicker — в два (wdbc-7vt).
// ════════════════════════════════════════════════════════════════════════════

/**
 * Правящее действие — только для того, кто может править лист.
 * Права на конкретный документ проверяет уже само действие.
 */
export const whenEditable = fn => function (event, target) {
  if (this.isEditable) return fn.call(this, event, target);
};

/** Переключение вкладки: id и группа лежат на самой кнопке навигации. */
export function onTab(event, target) {
  this.changeTab(target.dataset.tab, target.dataset.group);
}

/** В v13 FilePicker переехал в namespace, глобальный помечен устаревшим. */
export const filePicker = () =>
  foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

/**
* Корневой DOM-узел из того, что пришло в обработчики: у листов, снятых с
 * jQuery, это сам элемент, у остальных — обёртка.
 *
 * Разворачивать обёртку привычным `root?.[0] ?? root` НЕЛЬЗЯ: у листов на
 * ApplicationV2 корень — <form>, а форма индексируется своими полями, и
 * `form[0]` возвращает ПЕРВЫЙ КОНТРОЛ вместо самой формы. Из-за этого все
 * слушатели вешались на случайную кнопку, и поле «Фракция» на листе молчало.
 */
export function rootEl(root) {
  if (!root) return root;
  // Признак обёртки — её собственное поле `jquery`, а не наличие [0]: индекс
  // есть и у формы, только там это её контрол.
  return root.jquery ? root[0] : root;
}

/**
 * Textarea (одно имя через строку) → массив строк для `ArrayField(StringField)`.
 * Foundry сам собирает массив примитивов из формы только когда одно имя поля
 * дают НЕСКОЛЬКО input'ов (чекбоксы и т.п.) — одиночная textarea шлёт одну
 * строку, и без разбора она уйдёт в поле как есть. Пустые и пробельные строки
 * отбрасываются, чтобы не плодить в массиве бессмысленные "" элементы.
 */
export const linesToArray = text =>
  String(text ?? "").split("\n").map(s => s.trim()).filter(Boolean);

/** Портрет листа: в V1 клик по data-edit="img" обрабатывал ActorSheet сам, у V2 его нет (wdbc-bg0). */
export function onPortrait() {
  const FP = filePicker();
  return new FP({
    type: "image", current: this.actor.img || "",
    callback: path => this.actor.update({ img: path })
  }).render(true);
}

/** Аватар листа, у которого свой _setAvatar (портрет вместе с токеном). */
export function onAvatar() {
  const FP = filePicker();
  return new FP({ type: "image", current: this.actor.img, callback: p => this._setAvatar(p) }).render(true);
}

/** Открыть лист актора, на чью карточку ([data-uuid]) нажали. */
export async function openByUuid(event, target) {
  const uuid = target.closest("[data-uuid]")?.dataset.uuid;
  if (!uuid) return;
  const doc = await fromUuid(uuid);
  (doc?.actor ?? doc)?.sheet?.render(true);
}
