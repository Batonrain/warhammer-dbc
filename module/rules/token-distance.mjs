// module/rules/token-distance.mjs
// Отношение токенов по диспозиции и дистанции между токенами-документами —
// чистые функции без canvas. Вынесено из regions/auras.mjs (core-6 6b): их читают
// и ауры, и правила целей психосил (rules/psychic-sustain-target.mjs), а auras.mjs
// тянет apps/mechanics.mjs — из rules его не импортировать.

/**
 * Отношение между источником и целью по их диспозициям на сцене
 * (CONST.TOKEN_DISPOSITIONS: HOSTILE -1, NEUTRAL 0, FRIENDLY 1, SECRET -2).
 * Союзники — равные не-нейтральные диспозиции, враги — противоположные
 * не-нейтральные; нейтральные (и SECRET) — никому не союзники и не враги,
 * включая друг друга.
 * @param {number} sourceDisposition
 * @param {number} targetDisposition
 * @returns {"ally"|"enemy"|"neutral"}
 */
export function tokenRelationship(sourceDisposition, targetDisposition) {
  const s = Number(sourceDisposition) || 0;
  const t = Number(targetDisposition) || 0;
  // Только HOSTILE(-1)/FRIENDLY(1) участвуют в отношениях; NEUTRAL(0) и
  // SECRET(-2) — ни союзники, ни враги никому.
  if (Math.abs(s) !== 1 || Math.abs(t) !== 1) return "neutral";
  return s === t ? "ally" : "enemy";
}

/** Плоская (2D) дистанция центров токенов-документов, в метрах сцены. */
function centerFlatMeters(a, b, grid) {
  const size = Number(grid?.size) || 100;
  const unit = Number(grid?.distance) || 1;
  const c = t => [(Number(t.x) || 0) + ((Number(t.width) || 1) * size) / 2, (Number(t.y) || 0) + ((Number(t.height) || 1) * size) / 2];
  const [ax, ay] = c(a), [bx, by] = c(b);
  return Math.hypot(ax - bx, ay - by) / size * unit;
}

/**
 * Дистанция между двумя токенами ПО ДОКУМЕНТАМ (x/y/width/height/elevation),
 * в единицах сцены (метрах), центр-к-центру, с учётом высоты. Placeable
 * (token.object) сознательно не используется: он существует только у сцены
 * на канвасе — замер через него на фоновой сцене давал Infinity и молча
 * стирал все выданные ауры; к тому же он ездит вместе с анимацией движения,
 * а документ сразу несёт конечные координаты.
 * @param {{x:number,y:number,width:number,height:number,elevation?:number}} a
 * @param {{x:number,y:number,width:number,height:number,elevation?:number}} b
 * @param {{size:number, distance:number}} grid  scene.grid
 */
export function tokenDocDistance(a, b, grid) {
  const flat = centerFlatMeters(a, b, grid);
  const dz = (Number(a.elevation) || 0) - (Number(b.elevation) || 0);
  return Math.hypot(flat, dz);
}

/**
 * Дистанция «от края Базы до края Базы» между токенами-документами (wdbc-x1nz.2.18)
 * — как rules/tactical-map.mjs::edgeDistanceMeters, но по документам (без
 * placeable) и с учётом высоты. Именно так книга требует мерить Ауры и
 * подобные радиусные эффекты (стр. 31: «Ауры и прочие эффекты, что действуют
 * "в пределах Х м от персонажа", расходятся от краёв его Базы, а не от
 * центра») — используется sweepAurasOnScene ниже и tokensWithinRadius
 * (rules/aoe-target.mjs, разовые способности вида «Костяная Песнь»).
 * tokenDocDistance выше НАРОЧНО не тронута: у её остальных потребителей
 * (the-hunter/vulture/vision-target/purity-of-battle/runic-weave-zone) своя
 * книжная основа для центра, править их — вне этого тикета.
 * @param {{x:number,y:number,width:number,height:number,elevation?:number}} a
 * @param {{x:number,y:number,width:number,height:number,elevation?:number}} b
 * @param {{size:number, distance:number}} grid  scene.grid
 */
export function tokenDocEdgeDistance(a, b, grid) {
  const unit = Number(grid?.distance) || 1;
  const flat = centerFlatMeters(a, b, grid);
  const rA = (Math.min(Number(a.width) || 1, Number(a.height) || 1) / 2) * unit;
  const rB = (Math.min(Number(b.width) || 1, Number(b.height) || 1) / 2) * unit;
  const edgeFlat = Math.max(0, flat - rA - rB);
  const dz = (Number(a.elevation) || 0) - (Number(b.elevation) || 0);
  return Math.hypot(edgeFlat, dz);
}

