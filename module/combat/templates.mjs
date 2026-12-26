// module/combat/templates.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Разовый Шаблон зоны поражения — Взрывное (круг) и Распыление (конус 30°).
//  Тикет wdbc-1pa/wdbc-wlwf.
//
//  Foundry v14: MeasuredTemplate deprecated (client/canvas/placeables/
//  template.mjs — "since 14, until 16"), его функциональность объединена в
//  Region. Поэтому здесь используется штатный canvas.regions.placeRegion() —
//  интерактивное размещение мышью (перетаскивание/поворот — весь UX даёт
//  core Foundry, свой слой писать не пришлось). Регион создаётся эфемерным
//  (create:false) — в сцену не пишется вообще, нужен только для testPoint(),
//  и сам исчезает вместе с превью; чистить за собой не нужно.
//
//  Кто накрыт — токены, чья База (круг вписанный в токен) хотя бы частично
//  попадает в фигуру (wdbc-x1nz.2.18, стр. 31: «воздействуют на персонажа,
//  если они хотя бы частично накрывают его Базу — просто касания
//  недостаточно»), не только чей ЦЕНТР (testPoint) в ней. Region не даёт
//  готовой проверки «фигура пересекает круг», поэтому Base приближается
//  сэмплом точек по её окружности (baseSamplePoints) — если testPoint()
//  прошёл хотя бы для одной из них (включая центр), токен считается
//  накрытым. Найденные токены становятся целями пользователя
//  (canvas.tokens.setTargets), после чего дальше работает уже готовый
//  showApplyDamageDialog() (module/combat/damage.mjs) — «один бросок урона
//  на всех попавших», он и раньше умел применять один и тот же damageData
//  к game.user.targets («Всем»), просто раньше цели туда ГМ отмечал вручную
//  (см. doombc-blast-scatter).
// ═══════════════════════════════════════════════════════════════════════════

import { tokenPositionNow } from "../helpers/token-after-update.mjs";
import { baseAreaPoints, coveredShare } from "../rules/linger-escape.mjs";

/**
 * Пикселей на 1 метр текущей сцены — тот же приём у Шаблонов/Остаётся/
 * Тактической карты.
 *
 * wdbc-8zi (п.4): фолбэк (когда `canvas.dimensions` ещё не готов — сцена не
 * загружена/тест без канваса) раньше отдавал голый `grid.size` — это
 * пикселей на ОДНУ КЛЕТКУ, а не на метр. На сетке, где клетка = 2 метра
 * (`grid.distance = 2`, обычное дело для сцен большого масштаба), Взрывное
 * и Распыление рисовались бы вдвое крупнее, чем должны, — раньше сцена почти
 * всегда грузилась до первого измерения, поэтому баг не проявлялся. Верная
 * формула та же, что использует сам Foundry для distancePixels: клетка,
 * делённая на количество метров в клетке.
 */
export function pxPerMeter() {
  if (canvas?.dimensions?.distancePixels) return canvas.dimensions.distancePixels;
  const size     = canvas?.grid?.size || canvas?.scene?.grid?.size || 100;
  const distance = canvas?.grid?.distance || canvas?.scene?.grid?.distance || 1;
  return size / distance;
}

/**
 * Круг радиусом `meters` — Взрывное (blastRating).
 * @param {number} meters
 * @param {number} pxPerMeter  Пикселей на 1 метр сцены (canvas.dimensions.distancePixels).
 */
export function blastCircleShape(meters, pxPerMeter) {
  return { type: "circle", x: 0, y: 0, radius: meters * pxPerMeter };
}

/**
 * Конус углом `angleDeg` (30° — Распыление по книге), длиной `meters`
 * (равна Rng режима оружия со свойством Spray).
 * @param {number} meters
 * @param {number} pxPerMeter
 * @param {number} [angleDeg]
 */
export function sprayConeShape(meters, pxPerMeter, angleDeg = 30) {
  return { type: "cone", x: 0, y: 0, radius: meters * pxPerMeter, angle: angleDeg, rotation: 0 };
}

/**
 * Разместить разовую зону поражения мышью (core-плейсмент Region-документа,
 * не сохраняется в сцену) и вернуть токены, чьи центры внутри неё.
 *
 * `elevationTop` (wdbc-x1nz.2, вопрос пользователя «задевает ли шаблон
 * гранаты летящего НАД этой точкой?») — без него RegionDocument по умолчанию
 * не ограничен по высоте (`elevation.bottom/top` уходят в ±Infinity,
 * подтверждено по исходнику Foundry client/documents/region.mjs), поэтому
 * ЛЮБОЙ токен на любой высоте полёта засчитывался бы попавшим — граната,
 * взорвавшаяся у земли, доставала бы персонажа на Высокой высоте (elevation
 * 25) так же, как стоящего рядом. Приближение «сфера радиусом с само
 * Взрывное» (bottom:0, top:radiusM) книгой не описано текстом — это чтение,
 * а не буква правила, но без него высота полёта не имела бы значения для
 * шаблонов вовсе. Спрей (конус) без bottom/top не трогаем — это горизонтальная
 * струя, не взрыв, вертикальный охват для него книга не подразумевает.
 * @param {object} shape         Данные фигуры (blastCircleShape/sprayConeShape).
 * @param {string} [name]
 * @param {number|null} [elevationTop]  Радиус зоны В МЕТРАХ для вертикального
 *   охвата (bottom:0, top:elevationTop) — null/0 оставляет высоту неограниченной.
 * @returns {Promise<{tokens: Token[], region: RegionDocument}|null>}  null — размещение отменено (ПКМ).
 */
export async function placeAttackTemplate(shape, name = "Зона поражения", elevationTop = null) {
  if (!canvas.ready) throw new Error("Нет активной сцены");
  const region = await canvas.regions.placeRegion({
    name,
    shapes: [shape],
    color: game.user.color.toString(),
    highlightMode: "coverage",
    displayMeasurements: true,
    ...(Number(elevationTop) > 0 ? { elevation: { bottom: 0, top: Number(elevationTop) } } : {})
  }, { create: false });
  if (!region) return null;
  // region отдаём наружу тоже — эфемерный (create:false), в canvas.scene.regions
  // не попадает, поэтому это единственный способ передать его дальше (например,
  // как options.templateData для Automated Animations, см. module/hooks.mjs).
  return { tokens: tokensInRegion(region), region };
}

/** Центр токена в позиции из хука (гекс — тем же расчётом, что у документа). */
function pendingCenter(doc, pos, size) {
  if (typeof doc?.getCenterPoint === "function") {
    const c = doc.getCenterPoint({ x: pos.x, y: pos.y, width: pos.width, height: pos.height });
    return { x: c.x, y: c.y };
  }
  return { x: pos.x + (pos.width * size) / 2, y: pos.y + (pos.height * size) / 2 };
}

/**
 * Точки на окружности Базы токена (плюс центр), в пикселях сцены — приближение
 * круглой Базы (радиус = половина меньшей стороны токена в клетках) для
 * проверки «фигура хотя бы частично накрывает Базу» через testPoint(),
 * раз Region не даёт готового пересечения фигуры с кругом.
 * @param {Token} token
 * @param {number} [samples]  точек по окружности, не считая центра
 */
/** Доля круглой базы токена под регионом (0…1) — для выхода из зоны «Остаётся» (rules/linger-escape.mjs). */
export function tokenBaseShare(token, region, destination = null) {
  // Событие региона даёт документ токена (event.data.token), не объект на канвасе — принимаем оба (QA 19:50).
  const doc = token.document ?? token;
  const size = canvas?.grid?.size || 100;
  const now = tokenPositionNow(doc);
  // Ядро режет движение у границы зоны: TOKEN_ENTER приходит на промежуточной точке — считаем по концу пути (QA 20:35).
  const pos = destination ? { x: Number(destination.x ?? now.x), y: Number(destination.y ?? now.y),
    width: Number(destination.width ?? now.width) || 1, height: Number(destination.height ?? now.height) || 1 } : now;
  const c = pendingCenter(doc, pos, size);
  const radiusPx = (Math.min(pos.width, pos.height) / 2) * size;
  const elevation = destination?.elevation ?? doc.elevation ?? 0;
  return coveredShare(baseAreaPoints(c, radiusPx), p => region.testPoint({ x: p.x, y: p.y, elevation }));
}

function baseSamplePoints(token, samples = 12) {
  const size = canvas?.grid?.size || 100;
  // Позиция после апдейта, а не документ посреди анимации (helpers/token-after-update.mjs).
  const pos = tokenPositionNow(token.document);
  const c = pos.pending ? pendingCenter(token.document, pos, size) : token.center;
  const radiusPx = (Math.min(pos.width, pos.height) / 2) * size;
  const points = [{ x: c.x, y: c.y }];
  for (let i = 0; i < samples; i++) {
    const angle = (i / samples) * Math.PI * 2;
    points.push({ x: c.x + radiusPx * Math.cos(angle), y: c.y + radiusPx * Math.sin(angle) });
  }
  return points;
}

/**
 * Токены сцены, чья База хотя бы частично внутри фигуры Region (testPoint по
 * сэмплу точек Базы, см. baseSamplePoints) — переиспользуется и разовым
 * Шаблоном, и дрейфом зоны «Остаётся» (module/regions/linger-zone.mjs).
 * @param {RegionDocument} region
 * @returns {Token[]}
 */
export function tokensInRegion(region, { footprint = false } = {}) {
  return canvas.tokens.placeables.filter(t => {
    if (!t.actor) return false;
    const elevation = t.document.elevation ?? 0;
    const pts = footprint ? footprintSamplePoints(tokenPositionNow(t.document), canvas?.grid?.size || 100) : baseSamplePoints(t);
    return pts.some(p => region.testPoint({ x: p.x, y: p.y, elevation }));
  });
}

/**
 * То же, что tokensInRegion, но по документам сцены самого Region — без канваса:
 * сцена шаблона может быть не той, что ГМ сейчас смотрит (шаблон Техночуда,
 * regions/tech-zone.mjs). База — тот же круг, центр по итоговой позиции (_source).
 * @param {RegionDocument} region
 * @returns {TokenDocument[]}
 */
export function tokenDocsInRegion(region, samples = 12) {
  const scene = region?.parent;
  const size = Number(scene?.grid?.size) || 100;
  const docs = scene?.tokens?.contents ?? [...(scene?.tokens ?? [])];
  return docs.filter(doc => {
    if (!doc?.actor) return false;
    const pos = tokenPositionNow(doc);
    const c = pendingCenter(doc, pos, size);
    const r = (Math.min(pos.width, pos.height) / 2) * size;
    const elevation = doc.elevation ?? 0;
    const pts = [{ x: c.x, y: c.y }];
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    }
    return pts.some(p => region.testPoint({ x: p.x, y: p.y, elevation }));
  });
}

/**
 * Точки занятых токеном клеток (центр каждой клетки + углы, утопленные на
 * 2 px внутрь — касание стены снаружи не считается) — для «помещений»
 * (Руническая Вязь), где важна клетка, а не круг Базы. Чистая функция.
 * @param {{x:number,y:number,width:number,height:number}} doc  TokenDocument
 */
export function footprintSamplePoints(doc, size = 100) {
  const w = Number(doc.width) || 1, h = Number(doc.height) || 1;
  const x0 = Number(doc.x) || 0, y0 = Number(doc.y) || 0, inset = 2;
  const W = w * size, H = h * size, pts = [];
  for (let i = 0; i < Math.ceil(w); i++) for (let j = 0; j < Math.ceil(h); j++) {
    pts.push({ x: x0 + (i * size + Math.min((i + 1) * size, W)) / 2, y: y0 + (j * size + Math.min((j + 1) * size, H)) / 2 });
  }
  pts.push({ x: x0 + inset, y: y0 + inset }, { x: x0 + W - inset, y: y0 + inset },
    { x: x0 + inset, y: y0 + H - inset }, { x: x0 + W - inset, y: y0 + H - inset });
  return pts;
}

/** Заменить цели пользователя на накрытые шаблоном токены. */
export function targetTokens(tokens) {
  canvas.tokens.setTargets(tokens.map(t => t.id));
}

/**
 * Токены, чья База хотя бы частично в круге (центр и радиус в пикселях сцены) —
 * для зоны, поставленной не мышью, а в вычисленную точку (Выдержанный Взрыв
 * Питати: «в 1 м позади цели»). Та же выборка точек Базы, что у tokensInRegion.
 */
export function tokensInCircle(center, radiusPx) {
  const r2 = radiusPx * radiusPx;
  return canvas.tokens.placeables.filter(t => t.actor
    && baseSamplePoints(t).some(p => (p.x - center.x) ** 2 + (p.y - center.y) ** 2 <= r2));
}
