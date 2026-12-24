// module/documents/token-round-portrait.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Круглый портрет внутри кольца токена.
//
//  Foundry рисует кольцо ПОД картинкой и картинку не обрезает: оно рассчитано на
//  вырезанные фигуры. Квадратный портрет закрывает кольцо целиком. Поэтому
//  портрет перед показом вырезается кругом под внутренний край кольца, а само
//  кольцо растягивается на всю клетку. Файлы и данные токена не меняются.
//
//  Отдельную картинку для кольца (ring.subject.texture, её задаёт Tokenizer в
//  режиме динамического кольца) не трогаем: она уже вырезана.
// ════════════════════════════════════════════════════════════════════════════

/** Внутренний радиус кольца в долях листа колец (#defaultSubjectThickness ядра) с заходом под край. */
const INNER_RADIUS = 0.68;
const SIZE = 512;

/** Вырезанные круги: исходная текстура → { радиус: текстура }. */
const cache = new WeakMap();
const cropped = new WeakSet();

function roundTexture(texture, radius) {
  const base = texture?.baseTexture;
  const source = base?.resource?.source;
  if (!texture?.valid || !source || source instanceof HTMLVideoElement) return null;
  const byRadius = cache.get(base) ?? {};
  cache.set(base, byRadius);
  if (byRadius[radius]) return byRadius[radius];

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const r = radius * SIZE / 2;
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, r, 0, Math.PI * 2);
  ctx.clip();
  // Портрет заполняет круг; у высокого портрета берётся верх, где лицо.
  const { width, height } = base;
  const scale = 2 * r / Math.min(width, height);
  ctx.drawImage(source, (SIZE - width * scale) / 2, SIZE / 2 - r, width * scale, height * scale);
  const round = PIXI.Texture.from(canvas);
  cropped.add(round);
  return byRadius[radius] = round;
}

/** Класс токена на холсте, у которого портрет в кольце круглый. */
export function withRoundPortrait(Base) {
  return class WarhammerToken extends Base {
    /** @override */
    _refreshMeshSizeAndScale() {
      const portrait = this.hasDynamicRing && this.mesh && !this.document.hasDistinctSubjectTexture;
      // В режиме «grid» ядро само растягивает кольцо до клетки, в «subject» — нет.
      const grid = CONFIG.Token.ring.isGridFitMode;
      const outer = 1 / (this.ring?.subjectScaleAdjustment || 1);
      if (portrait && !cropped.has(this.mesh.texture)) {
        const round = roundTexture(this.mesh.texture, INNER_RADIUS / (grid ? 1 : outer));
        if (round) this.mesh.texture = round;
      }
      super._refreshMeshSizeAndScale();
      if (!portrait || grid || !cropped.has(this.mesh.texture)) return;
      const { width, height } = this.document.getSize();
      const { fit, scaleX, scaleY } = this.document.texture;
      this.ring.configureSize({ fit, scaleMultiplier: outer });
      this.mesh.resize(width, height, { fit, scaleX, scaleY });
    }
  };
}
