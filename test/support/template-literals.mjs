// test/support/template-literals.mjs
//
// Шаблонные строки исходника целиком (а не построчно): текстовые куски и
// подстановки ${…}, со вложенными `…` внутри подстановок. Нужен сторожам,
// которым важно, что строка В ЦЕЛОМ — разметка, а имя стоит на другой её
// строке (test/helpers/esc.test.mjs, аудит 28). Простой лексер: строки,
// комментарии и шаблоны; регулярные выражения не разбирает — шаблонную
// кавычку внутри регэкспа он примет за начало строки (в module/ таких нет).

/** @returns {Array<{start:number, text:string, exprs:string[]}>} */
export function templateLiterals(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  const skipQuoted = q => { i++; while (i < n && src[i] !== q) { if (src[i] === "\\") i++; i++; } i++; };
  const skipComment = () => {
    if (src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; return true; }
    if (src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; return true; }
    return false;
  };
  function readTemplate() {
    const t = { start: i, text: "", exprs: [] };
    i++;
    let from = i;
    while (i < n) {
      const c = src[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "`") { t.text += src.slice(from, i); i++; out.push(t); return; }
      if (c === "$" && src[i + 1] === "{") {
        t.text += src.slice(from, i);
        i += 2;
        const es = i;
        let depth = 1;
        while (i < n) {
          const d = src[i];
          if (d === "`") { readTemplate(); continue; }
          if (d === "'" || d === "\"") { skipQuoted(d); continue; }
          if (d === "/" && skipComment()) continue;
          if (d === "{") depth++;
          else if (d === "}" && --depth === 0) break;
          i++;
        }
        t.exprs.push(src.slice(es, i));
        i++;
        from = i;
        continue;
      }
      i++;
    }
  }
  while (i < n) {
    const c = src[i];
    if (c === "/" && skipComment()) continue;
    if (c === "'" || c === "\"") { skipQuoted(c); continue; }
    if (c === "`") { readTemplate(); continue; }
    i++;
  }
  return out;
}
