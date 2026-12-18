// module/helpers/token-after-update.mjs
// Позиция токена после апдейта — общая для всех хуков updateToken, которые
// меряют геометрию (Свободная атака, Караул, Протискивание, поле ЭМИ).

/**
 * Где токен стоит ПОСЛЕ апдейта. Обычное перетаскивание мышью в Foundry v14 —
 * анимированное перемещение: в хуке updateToken документ ещё показывает
 * старые x/y (живая проверка 21.11.2026, Sahara task-bc09), и разрыв контакта
 * не находился — Свободную атаку не предлагали. Новые координаты приходят в
 * самих changes, поэтому они важнее документа; без них — документ как есть.
 * @returns {object} плоская копия с id/x/y/width/height/disposition
 */
export function tokenDocAfterUpdate(tokenDoc, changes = {}) {
  if (!tokenDoc) return tokenDoc;
  const pick = key => {
    const v = changes?.[key];
    return v === undefined || v === null || !Number.isFinite(Number(v)) ? tokenDoc[key] : Number(v);
  };
  return {
    id: tokenDoc.id, uuid: tokenDoc.uuid, name: tokenDoc.name, actor: tokenDoc.actor, parent: tokenDoc.parent,
    disposition: changes?.disposition ?? tokenDoc.disposition,
    x: pick("x"), y: pick("y"), width: pick("width"), height: pick("height")
  };
}

/* ─────────── Позиция «сейчас» для пересчётов по сцене ─────────── */
// Шаблоны Техночудес, Ауры, Вязи пересчитываются прогоном по всей сцене, а не
// по одному токену из хука — changes туда не доходят. В v14 анимация перемещения
// пишет промежуточные x/y в поля ДОКУМЕНТА (Token#animateFrame → mergeObject
// (this.document, …)), а _source уже хранит итоговую позицию (updateSource идёт
// до _onUpdate и хука). Поэтому мерим по _source (возврат QA 01.12: шаблон
// отставал на шаг — задетый появлялся/снимался только при следующем перемещении).
const POSITION_KEYS = ["x", "y", "width", "height"];

/**
 * Где токен стоит на самом деле: _source документа (итог апдейта), без него —
 * поля документа. pending — документ ещё посреди анимации.
 * @returns {{x:number, y:number, width:number, height:number, pending:boolean}}
 */
export function tokenPositionNow(tokenDoc) {
  const shown = { x: Number(tokenDoc?.x) || 0, y: Number(tokenDoc?.y) || 0,
    width: Number(tokenDoc?.width) || 1, height: Number(tokenDoc?.height) || 1 };
  const src = tokenDoc?._source;
  if (!src) return { ...shown, pending: false };
  const real = { x: Number(src.x ?? shown.x) || 0, y: Number(src.y ?? shown.y) || 0,
    width: Number(src.width ?? shown.width) || 1, height: Number(src.height ?? shown.height) || 1 };
  return { ...real, pending: POSITION_KEYS.some(k => real[k] !== shown[k]) };
}

/** Меняет ли апдейт место токена на сцене. */
export const movesPosition = changes => Object.hasOwn(changes, "x") || Object.hasOwn(changes, "y");
