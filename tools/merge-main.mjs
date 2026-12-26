// tools/merge-main.mjs
// ════════════════════════════════════════════════════════════════════════
//  СТОРОЖ ПЕРЕД MERGE origin/main В ОБЩУЮ РАБОЧУЮ КОПИЮ (wdbc-cwq2f).
//
//  Инцидент 21.09.2026 (сессия «Оружие Наследия», wdbc-1rno.35): в общей
//  рабочей копии `main` (не в изолированном worktree) выполнили `git merge
//  origin/main`, конфликт разобрали чем-то вроде `git checkout -- .` — это
//  откатило ВСЕ несохранённые правки другой сессии до старого коммита.
//  Тот же класс аварии, что wdbc-bncx (`npm run packs:unpack` стирал чужой
//  packs-src) — общая рабочая копия без изоляции, только для всего репо,
//  не только packs-src.
//
//  Тот же fix-vs-symptom, что у tools/unpack.mjs: раньше единственной мерой
//  был текст в памяти/скилле («мерджить только в worktree») — сработал не
//  всегда, потому что читается лишь если агент перечитал именно этот кусок
//  контекста перед действием. Здесь — проверяемый гейт в самом инструменте:
//  .claude/skills/dbc-workflow/SKILL.md, раздел «Git и трекер»,
//  использует ЭТОТ скрипт вместо голого `git merge
//  origin/main` на шаге «подтянуть origin/main» общей рабочей копии.
//
//  Порядок после сторожа воспроизводит уже описанный в dbc-workflow: сперва
//  `--ff-only`, не перемотало — сухая проверка конфликтов через
//  `git merge-tree --write-tree`, конфликтов нет — обычный `git merge origin/main`,
//  конфликты есть — стоп ДО слияния (дерево не остаётся полуслитым), показать
//  файлы и по каждому куску — входит ли ваша сторона в сторону main.
//
//  Предложения П46.1, П46.2, П48.1 (приняты Сергеем 25.12): сторож останавливает
//  только незакоммиченное, которое ПЕРЕСЕКАЕТСЯ с файлами, что меняет origin/main
//  (чужие правки .claude/tools, которых main не трогает, слиянию не мешают);
//  .beads снимается из индекса сам (bd кладёт туда issues.jsonl).
// ════════════════════════════════════════════════════════════════════════

import { execFileSync } from "node:child_process";
import { uncommittedRepoPaths } from "./git-status.mjs";
import { ROOT } from "./packs.mjs";

const FORCE = process.argv.includes("--force");

/** Есть ли в тексте реальные конфликтные маркеры. */
export function mergeTreeHasConflicts(output) {
  return /^<{7}/m.test(output || "");
}

/**
 * Незакоммиченные пути, которые трогает и origin/main, — только они мешают слиянию.
 * Неотслеживаемая папка приходит из git status одной строкой «папка/» — мешает, если
 * main кладёт что-то внутрь неё.
 */
export function blockingDirtyPaths(dirty, changedByMain) {
  const norm = p => String(p).replace(/\\/g, "/").replace(/^"|"$/g, "");
  const main = (changedByMain || []).map(norm);
  const hit = new Set(main);
  return (dirty || []).filter(p => {
    const d = norm(p);
    return d.endsWith("/") ? main.some(m => m.startsWith(d)) : hit.has(d);
  });
}

/**
 * Вывод `git merge-tree --write-tree --name-only --no-messages`: первая строка —
 * дерево результата, дальше — конфликтные файлы (пусто — конфликтов нет).
 */
export function parseMergeTree(output) {
  const lines = String(output || "").split("\n").map(l => l.replace(/\r$/, "")).filter(Boolean);
  return { tree: lines[0] || "", conflicted: [...new Set(lines.slice(1))] };
}

/**
 * Куски с маркерами в файле: стороны и подсказка. oursInTheirs — каждая непустая строка
 * вашей стороны есть в стороне main (типично «моя правка + доработка ревью»): кусок можно
 * взять из main, ничего своего не потеряв. Иначе — объединять руками.
 */
export function conflictHunks(text) {
  const out = [];
  let cur = null, side = null;
  for (const line of String(text || "").split("\n")) {
    if (/^<{7}/.test(line)) { cur = { ours: [], theirs: [] }; side = "ours"; continue; }
    if (cur && /^\|{7}/.test(line)) { side = "base"; continue; }
    if (cur && /^={7}$/.test(line.replace(/\r$/, ""))) { side = "theirs"; continue; }
    if (cur && /^>{7}/.test(line)) {
      const theirs = new Set(cur.theirs.map(s => s.trim()));
      cur.oursInTheirs = cur.ours.every(s => !s.trim() || theirs.has(s.trim()));
      out.push(cur); cur = null; side = null; continue;
    }
    if (cur && side !== "base") cur[side].push(line);
  }
  return out;
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

/** git, у которого ненулевой выход — не ошибка (merge-tree с конфликтами выходит с 1). */
function gitSoft(args) {
  try { return { code: 0, out: git(args) }; }
  catch (err) { return { code: err.status ?? 1, out: err.stdout ? String(err.stdout) : "" }; }
}

function main() {
  // bd кладёт .beads/issues.jsonl в индекс — снять, не трогая файлы на диске.
  const stagedBeads = gitSoft(["diff", "--cached", "--name-only", "--", ".beads"]).out.trim();
  if (stagedBeads) { git(["restore", "--staged", "--", ".beads"]); console.log("Снял из индекса .beads (файлы на диске целы)."); }

  git(["fetch", "origin"]);
  const base = git(["merge-base", "HEAD", "origin/main"]).trim();
  const changedByMain = git(["diff", "--name-only", base, "origin/main"]).split("\n").map(s => s.trim()).filter(Boolean);
  const dirty = uncommittedRepoPaths();
  const blocking = blockingDirtyPaths(dirty, changedByMain);
  if (blocking.length && !FORCE) {
    console.error("Незакоммиченные правки в файлах, которые меняет origin/main, — слияние может их стереть:");
    for (const path of blocking) console.error(`  ${path}`);
    console.error("");
    console.error("Сохраните их первым делом: git add -- <файлы> && git commit");
    console.error("Если точно уверены, что это только ваша WIP и её можно временно накрыть мерджем — git stash, либо повторите с --force.");
    return 1;
  }
  if (dirty.length) console.log(`Незакоммиченное вне файлов main (${dirty.length}) слиянию не мешает и не трогается.`);

  if (gitSoft(["merge", "--ff-only", "origin/main"]).code === 0) {
    console.log("origin/main подтянут перемоткой (--ff-only).");
    return 0;
  }
  // Не перемоталось — обычное дело (в локальной main есть свои неотправленные коммиты).

  const dry = gitSoft(["merge-tree", "--write-tree", "--name-only", "--no-messages", "HEAD", "origin/main"]);
  const { tree, conflicted } = parseMergeTree(dry.out);
  if (dry.code !== 0 || conflicted.length) {
    console.error(`Конфликты при слиянии origin/main — слияние НЕ начато, дерево не тронуто (${conflicted.length} файл.):`);
    for (const path of conflicted) {
      const text = tree ? gitSoft(["show", `${tree}:${path}`]).out : "";
      const hunks = conflictHunks(text);
      const fromMain = hunks.filter(h => h.oursInTheirs).length;
      console.error(`  ${path}: кусков ${hunks.length}, из них ваша сторона целиком входит в main — ${fromMain}`);
      hunks.forEach((h, i) => console.error(`    кусок ${i + 1}: ${h.oursInTheirs ? "можно взять main" : "разные правки — объединить руками"}`));
    }
    console.error("");
    console.error("Подсказка: куски «можно взять main» — берите сторону main ПО КУСКАМ (не git checkout --theirs целиком: он сотрёт ваши непересекающиеся правки файла).");
    return 1;
  }

  git(["merge", "origin/main"]);
  console.log("origin/main влит обычным merge (конфликтов не было).");
  return 0;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("tools/merge-main.mjs"))
  process.exit(main());
