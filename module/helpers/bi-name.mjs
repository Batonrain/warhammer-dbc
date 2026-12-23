// module/helpers/bi-name.mjs
// Двуязычное имя «English / Русское» одной строкой в узкую ячейку листа не
// помещается: показываем русское, а английское кладём под ним мелко. Хранится
// имя по-прежнему целиком, по нему ищут компендиумы.

const CYR = /[а-яё]/i;

/**
 * @returns {{main: string, alt: string}} alt пуст, если имя не двуязычное:
 *   «Кулак / Пинок» — два русских слова, а не перевод, и делить их нельзя.
 */
export function splitBiName(name) {
  const full = String(name ?? "").trim();
  const cut  = full.indexOf(" / ");
  if (cut < 0) return { main: full, alt: "" };
  const a = full.slice(0, cut).trim(), b = full.slice(cut + 3).trim();
  if (!a || !b || CYR.test(a) === CYR.test(b)) return { main: full, alt: "" };
  return CYR.test(a) ? { main: a, alt: b } : { main: b, alt: a };
}

/** «High Gothic — Высокий Готик» → «Высокий Готик»: специализация в тесной строке Навыка. */
export const shortSpecialty = name => String(name ?? "").replace(/^.* — /, "");

/** Русская часть имени без номера впереди («1. Рубрика Аримана» → «Рубрика Аримана»). */
export const mainName = name => splitBiName(name).main.replace(/^\d+\.\s*/, "");
