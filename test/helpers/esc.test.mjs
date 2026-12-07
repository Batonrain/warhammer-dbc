import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import "../support/foundry-stub.mjs";
import { esc } from "../../module/helpers/utils.mjs";
import { templateLiterals } from "../support/template-literals.mjs";

const root = path.resolve(import.meta.dirname, "../..");

/** Все .mjs модуля — по ним идут инварианты ниже. */
function moduleFiles(dir = path.join(root, "module"), out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) moduleFiles(p, out);
    else if (e.name.endsWith(".mjs")) out.push(p);
  }
  return out;
}
const FILES = moduleFiles();
const rel = p => path.relative(root, p);

describe("esc", () => {
  it("экранирует всё, чем можно выйти из текста и из атрибута", () => {
    expect(esc(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#x27;");
  });

  // Локальные копии писали String(s ?? ""): без этого пустое поле выводилось
  // бы словом «null», а Foundry в escapeHTML такого не делает.
  it("пустое значение даёт пустую строку, а не «null»", () => {
    expect(esc(null)).toBe("");
    expect(esc(undefined)).toBe("");
    expect(esc(0)).toBe("0");
  });
});

// ── Инвариант 1: экранирование одно на проект ────────────────────────────────
// Двадцать четыре локальные копии разошлись: часть не закрывала ">", часть '"',
// а creation.mjs — только "<". Пока копию легко завести, разойдутся и новые.
describe("своих экранировщиков в module/ нет", () => {
  it("нигде не собирают HTML-сущности через .replace", () => {
    // helpers/utils.mjs — сам канонический экранировщик: храповик ловит его
    // КОПИИ, а не оригинал. Запасной путь там нужен, чтобы esc работал без
    // Foundry — иначе чистые модули, зовущие его, тянули бы заглушку в
    // каждый свой тест (wdbc-ec0r).
    const CANONICAL = path.join(root, "module", "helpers", "utils.mjs");
    const guilty = FILES.filter(f => f !== CANONICAL).filter(f => {
      const flat = fs.readFileSync(f, "utf8").replace(/\s+/g, "");
      return /\.replace\([^;]{0,200}?(&amp;|&lt;|&gt;|&quot;)/.test(flat);
    }).map(rel);
    expect(guilty, "заменить на esc из helpers/utils.mjs").toEqual([]);
  });
});

// ── Инвариант 2: имена в любой собираемой разметке экранированы ──────────────
// Диалог видит один ГМ, а чат-карточка уходит всей партии: имя актора или
// предмета задаёт игрок у себя на листе, и разметка в названии исполняется у
// каждого, кому карточка пришла (wdbc-5q7).
describe("имена документов в разметке", () => {
  // Признак разметки — открывающий тег или content: в той же строке. Проверка
  // построчная: шаблонные строки тут многострочные и с вложенными ${`…`},
  // разбирать их ради теста дороже, чем он стоит. Цена — подстановка в строке
  // без тега не проверяется; такие места ловит ревью.
  const HTML_LINE = /<(?:p|b|i|em|strong|div|span|li|ul|ol|option|h[1-6]|img|td|tr|table|label|input|a|form|select|textarea|g)\b|content:|title="/;

  it("везде, где собирается HTML, ${…name} идёт через esc", () => {
    const guilty = [];
    for (const f of FILES) {
      fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (!HTML_LINE.test(line)) return;
        for (const [, expr] of line.matchAll(/\$\{([^}]*)\}/g)) {
          if (!/\.name\b/.test(expr) || /\besc\(/.test(expr)) continue;
          guilty.push(`${rel(f)}:${i + 1}`);
        }
      });
    }
    expect(guilty).toEqual([]);
  });

  // Построчная проверка выше не видит имя на другой строке той же разметки
  // (data-attacker="${actor.name}" под строкой с <button>). Здесь разметкой
  // считается вся шаблонная строка, если в ней есть тег (аудит 28). Подстановка
  // — простое имя (a.b?.name), сложные выражения отдают имя в функцию, которая
  // экранирует сама (charDamageButtonHtml, rows и т.п.).
  it("в шаблонной строке с тегом ${…name} идёт через esc, на какой бы строке ни стояло", () => {
    const TAG = /<(?:p|b|i|em|strong|div|span|li|ul|ol|option|h[1-6]|img|td|tr|th|table|label|input|a|form|select|textarea|button|section|small|br|hr|code|pre|u|s)\b/;
    const SIMPLE = /^[\w$.?[\]"' ]+(\s*(\?\?|\|\|)\s*("[^"]*"|'[^']*'|[\w$.?]+))?$/;
    const guilty = [];
    for (const f of FILES) {
      for (const t of templateLiterals(fs.readFileSync(f, "utf8"))) {
        if (!TAG.test(t.text)) continue;
        for (const expr of t.exprs) {
          if (!/\.name\b/.test(expr) || /\besc\(|escapeHTML\(/.test(expr) || !SIMPLE.test(expr.trim())) continue;
          guilty.push(`${rel(f)}: \${${expr.trim()}}`);
        }
      }
    }
    expect(guilty).toEqual([]);
  });

  it("лексер шаблонных строк видит многострочную разметку и вложенные шаблоны", () => {
    const src = "const a = `<b>\n${x.name}${y ? `<i>${z.name}</i>` : \"\"}</b>`; // `не шаблон`";
    const ts = templateLiterals(src);
    expect(ts.map(t => t.exprs.length)).toEqual([1, 2]);
    expect(ts[1].exprs[0]).toBe("x.name");
  });
});

// ── Инвариант 3: имена в диалогах экранированы ───────────────────────────────
// content диалога разбирается как HTML, а имена предметов и акторов задаёт
// игрок у себя на листе — разметка в названии исполняется у того, кто диалог
// видит, обычно у ГМа (wdbc-84g).
describe("Dialog.confirm", () => {
  /** Строки одного вызова confirm: до строки, закрывающей его «})». */
  function confirmBlocks(src) {
    const lines = src.split("\n");
    const blocks = [];
    for (let i = 0; i < lines.length; i++) {
      const at = lines[i].search(/\b(Dialog|DialogV2)\.confirm\(/);
      if (at < 0) continue;
      if (lines[i].slice(at).includes("})")) { blocks.push(lines[i]); continue; }
      const rest = [lines[i]];
      while (++i < lines.length) { rest.push(lines[i]); if (/^\s*\}\)/.test(lines[i])) break; }
      blocks.push(rest.join("\n"));
    }
    return blocks;
  }

  /** Только content: заголовок окна рисуется текстом, экранировать его нельзя —
   *  в шапке появится сам «&amp;». */
  const contentOf = block => block.slice(Math.max(0, block.indexOf("content:")));

  it("имена и названия подставляются только через esc", () => {
    const guilty = [];
    for (const f of FILES) {
      for (const block of confirmBlocks(fs.readFileSync(f, "utf8"))) {
        for (const [, expr] of contentOf(block).matchAll(/\$\{([^}]*)\}/g)) {
          if (!/\b\w*(name|label)\b/i.test(expr)) continue;
          if (/\besc\(|escapeHTML\(/.test(expr)) continue;
          guilty.push(`${rel(f)}: \${${expr}}`);
        }
      }
    }
    expect(guilty).toEqual([]);
  });

  // Проверка самой проверки: без неё блоки могли бы разбираться пустыми и
  // инвариант выше был бы зелёным всегда.
  it("разбор находит все вызовы confirm в проекте", () => {
    const n = FILES.reduce((s, f) => s + confirmBlocks(fs.readFileSync(f, "utf8")).length, 0);
    expect(n).toBe(FILES.reduce(
      (s, f) => s + (fs.readFileSync(f, "utf8").match(/\b(Dialog|DialogV2)\.confirm\(/g) || []).length, 0));
    expect(n).toBeGreaterThan(10);
  });
});

// wdbc-ec0r: esc обязан работать и там, где Foundry нет вовсе — иначе любой
// чистый модуль, экранирующий текст, тянет заглушку в каждый свой тест.
describe("esc без Foundry", () => {
  it("даёт тот же результат, что и через foundry.utils.escapeHTML", () => {
    // esc читает глобаль в момент ВЫЗОВА, а не импорта, поэтому переимпорт
    // не нужен: достаточно убрать глобаль на время проверки.
    const saved = globalThis.foundry;
    delete globalThis.foundry;
    try {
      expect(esc(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#x27;");
      expect(esc(null)).toBe("");
      expect(esc(0)).toBe("0");
    } finally {
      globalThis.foundry = saved;
    }
    // И с Foundry результат тот же — иначе разошлись бы две ветки одной
    // функции, и разницу нашли бы только по кривому имени в чате.
    expect(esc(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#x27;");
  });
});
