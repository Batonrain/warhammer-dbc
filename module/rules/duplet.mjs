// module/rules/duplet.mjs
// Дуплет (core стр. 171): Двуствольный Дробовик, Обрез и Тяжёлый Дробовик — «Recoil(6) при
// Maximal или Twin-Linked». Число берётся из строки «special» самого оружия, а не по списку id:
// копии в мире несут ту же строку. Макет строки окна атаки одобрен Сергеем 25.12.

const DUPLET_RE = /Recoil\s*\((\d+)\)\s*при\s*Maximal/i;

/** Отдача дуплета у оружия или 0. */
export function dupletRecoil(sys) {
  const m = DUPLET_RE.exec(String(sys?.special ?? ""));
  return m ? Number(m[1]) : 0;
}

/** Стреляет ли дуплетом: Максимальный режим или Спаренный залп отмечены в окне атаки. */
export const dupletActive = (sys, f = {}) => dupletRecoil(sys) > 0 && (!!f.maximal || f.twinVolley === true);
