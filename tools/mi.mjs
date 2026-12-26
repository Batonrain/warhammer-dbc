// tools/mi.mjs — мастер игры в системе везде называется «МИ» (решение Сергея 17.12 и 25.12.2026).
// «МИ» не склоняется: «решает МИ», «у МИ», «с МИ».
//
//   node tools/mi.mjs                 — показать, что осталось (код выхода 1, если осталось)
//   node tools/mi.mjs --write         — заменить
//   node tools/mi.mjs --write <папка> — то же в папке вне системы (пакет «Логис-кельи»)
//
// В коде меняются только строки и шаблонные строки, комментарии не трогаются.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as acorn from "acorn";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const L = "А-Яа-яЁё";

/** Слово «ГМ» во всех падежах; «ГМ-надбавка» → «МИ-надбавка». */
const GM = new RegExp(`(?<![${L}])ГМ(?:['’-]?(?:ами|ом|ам|ах|ов|а|у|е|А|У|ОМ))?(?![${L}])`, "g");

/** «Мастер» в значении «мастер игры» — в коде и шаблонах: всё, кроме званий, Талантов, ступени Пути «Мастер» и окна «Мастер создания». */
const MASTER = new RegExp(`(?<![${L}-])Мастер(?:а|у|ом)?(?: Игры)?(?![${L}_-])`, "g");
const NOT_FILE = /(aeldari-(origins|paths|panels)|archetypes?|drukhari-factions|talents-library|elite-archetypes|legions|disciplines|haemonculus|harlequin-masques|tarot(-images)?|ship|character-wizard|races|star-system|walker)\.(mjs|hbs)$/;
const NOT_NEXT = /^ (создани|Судьбы|Клинка|Боя|Зверей|Казней|Труппы|Плоти|Технологий|Души|Человечества|пустотных|вокса|авгуров|полёта|плети|порядка|наведения)/;
const NOT_PREV = /( \/ |уровне |окне |Оружейный |Безоружный |Почтенный )$/;

/** То же в компендиумах и книгах: там «Мастер» чаще ступень Пути, поэтому наоборот — только явные случаи. */
const PACK_MASTER = [
  /(?<=(?:усмотрени[ею]|решению|разрешения|согласия|позволения|одобрения) (?:игрока и )?)[Мм]астера(?![А-Яа-яЁё-]| Труппы)/g,
  /(?<=(?:отмечает|проводит|последствия ставит|его ведёт|воспоминания определяет|волну гонит|W до 0 —|может только|метку может|чужому —|Оглушение) )Мастер(?![А-Яа-яЁё-])/g,
  /(?<=(?:запросить у|идёт через) )Мастера(?![А-Яа-яЁё-])/g,
  /(?<=играется )[Мм]астером(?![А-Яа-яЁё-])/g,
  /(?<=Подсказка )Мастеру(?![А-Яа-яЁё-])/g,
  /(?<![А-Яа-яЁё-])[Мм]астер(?= (?:определяет, какие именно|может дать ему|может снижать поглощение))/g
];
const LEADER = /(?<![А-Яа-яЁё])[Вв]едущ(?:ий|его|ему|им)(?![А-Яа-яЁё])(?! самолёт)/g;
const LEADER_FILE = /books[\\/](battles|origins-book|power-armour)\.json$/;

const clean = s => s.replace(GM, "МИ");
const cleanCode = (s, file) => NOT_FILE.test(file) ? clean(s) : clean(s).replace(MASTER, (m, at, all) =>
  NOT_NEXT.test(all.slice(at + m.length)) || NOT_PREV.test(all.slice(0, at)) || all.slice(1, -1) === "Мастер" ? m : "МИ");

/** Текст файла с заменой. */
export function fix(file, text) {
  if (!/ГМ|[Мм]астер|[Вв]едущ/.test(text)) return text;
  if (file.endsWith(".mjs")) {
    const cuts = [];
    for (const t of acorn.tokenizer(text, { ecmaVersion: "latest", sourceType: "module", allowHashBang: true }))
      if (["string", "template", "regexp"].includes(t.type.label)) cuts.push([t.start, t.end]);
    let out = "", at = 0;
    for (const [a, b] of cuts) { out += text.slice(at, a) + cleanCode(text.slice(a, b), file); at = b; }
    return out + text.slice(at);
  }
  if (file.endsWith(".hbs"))
    return text.split(/(\{\{!--[\s\S]*?--\}\}|<!--[\s\S]*?-->)/).map((p, i) => i % 2 ? p : cleanCode(p, file)).join("");
  let out = clean(text);
  for (const re of PACK_MASTER) out = out.replace(re, "МИ");
  return LEADER_FILE.test(file) ? out.replace(LEADER, "МИ") : out;
}

async function files(dir) {
  if (!(await fs.promises.stat(dir)).isDirectory()) return [dir];
  const out = await Promise.all((await fs.promises.readdir(dir, { withFileTypes: true })).map(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(mjs|hbs|json|html)$/.test(e.name) && !/^mi\.(test\.)?mjs$/.test(e.name) ? [p] : [];
  }));
  return out.flat();
}

const dir = d => path.join(ROOT, d);
/** То, что видит игрок и МИ. */
export const VISIBLE = ["module", "templates", "packs-src"].map(dir);

/** Что ещё не «МИ»: [{ file, line, before, after }] по одной записи на строку. */
export async function leftovers(dirs = VISIBLE, write = false) {
  const list = (await Promise.all(dirs.map(files))).flat(), out = [];
  let i = 0;
  await Promise.all(Array.from({ length: 48 }, async () => {
    while (i < list.length) {
      const file = list[i++], text = await fs.promises.readFile(file, "utf8"), next = fix(file, text);
      if (next === text) continue;
      const a = text.split("\n"), b = next.split("\n");
      a.forEach((line, n) => { if (line !== b[n]) out.push({ file, line: n + 1, before: line, after: b[n] }); });
      if (write) await fs.promises.writeFile(file, next);
    }
  }));
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes("--write"), dirs = process.argv.slice(2).filter(a => !a.startsWith("--"));
  const found = await leftovers(dirs.length ? dirs.map(d => path.resolve(d)) : [...VISIBLE, dir("test"), dir("tools")], write);
  for (const f of found.slice(0, 40)) console.log(`${path.relative(ROOT, f.file)}:${f.line}`);
  console.log(`${write ? "Заменено" : "Осталось"}: строк ${found.length}, файлов ${new Set(found.map(f => f.file)).size}`);
  if (found.length && !write) process.exitCode = 1;
}
