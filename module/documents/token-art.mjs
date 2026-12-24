// module/documents/token-art.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Портрет, картинка токена и кольцо вокруг него.
//
//  Токен-портрет (картинка та же, что у актора) получает кольцо Foundry: оно
//  обрезает портрет по кругу. Своя картинка токена (рамка из Tokenizer) кольца
//  не получает — иначе вышла бы рамка в рамке — и смену портрета переживает.
// ════════════════════════════════════════════════════════════════════════════

/** Токену этих типов кольцо не нужно: корабль, техника и карта системы рисуются целиком. */
const NO_RING_TYPES = new Set(["ship", "vehicle", "starSystem"]);

/** Та же картинка? Метка времени после «?» (её дописывает Tokenizer) не в счёт. */
const samePicture = (a, b) => String(a ?? "").split("?")[0] === String(b ?? "").split("?")[0];

/** Нужно ли актору кольцо Foundry вокруг токена. */
export function wantsTokenRing({ type, img, tokenSrc }) {
  return !NO_RING_TYPES.has(type) && samePicture(img, tokenSrc);
}

/**
 * Какую картинку дать токену при смене портрета; undefined — токен не трогать.
 * @param {string} oldImg      портрет до правки
 * @param {string} newImg      портрет после правки
 * @param {string} tokenSrc    картинка токена до правки
 * @param {string} [explicit]  картинка токена, заданная той же правкой
 */
export function tokenSrcForPortrait({ oldImg, newImg, tokenSrc, explicit }) {
  if (explicit) return undefined;
  return !tokenSrc || samePicture(oldImg, tokenSrc) ? newImg : undefined;
}
