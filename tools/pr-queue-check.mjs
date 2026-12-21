// tools/pr-queue-check.mjs
// ════════════════════════════════════════════════════════════════════════
//  СТОРОЖ «ПРОВЕРКИ И РАЗБОР ИЗ ОПИСАНИЙ PR» (шаг «Конца сессии», 19.11.2026).
//
//  Облачные сессии не видят t и Sahara, поэтому всё, что надо проверить
//  живьём или разобрать позже, пишут блоками в описание PR:
//    ## Проверить в Foundry (очередь testing)
//    ## Разобрать (не автоматизировано…)
//  Эти блоки должна перенести в t (проверка — `t add -t check --due …`,
//  разбор — `t add "Разобрать: …"`, в тексте — ссылка #N) и в Sahara
//  («[Проверить #N] …» / «[Разобрать #N] …») первая же сессия на машине
//  владельца. До 21.12.2026 вместо t был bd. 19.11.2026 так остались висеть
//  блоки пяти PR (#571–575), пока владелец не заметил сам.
//
//  Скрипт только находит долг, сам ничего не заводит: Sahara пишется лишь
//  через MCP (createTask), а нарезку пунктов на задачи лучше делает сессия.
//
//    node tools/pr-queue-check.mjs          # открытые PR + влитые за 14 дней
//    node tools/pr-queue-check.mjs --json   # для скриптов
//
//  Код выхода 1 — есть PR, где пункты в блоках есть, а задач в t нет.
// ════════════════════════════════════════════════════════════════════════

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const HEADS = [
  { kind: "testing", re: /^#{1,4}\s*Проверить в Foundry/i },
  { kind: "razobrat", re: /^#{1,4}\s*Разобрать/i },
];

/**
 * Пункты блоков «Проверить в Foundry» и «Разобрать» в описании PR.
 * Пункт — строка списка верхнего уровня («- », «* », «1. », «- [ ] »);
 * вложенные строки относятся к предыдущему пункту. Блок кончается на
 * следующем заголовке, «Для игры» или «---».
 * @returns {{testing: string[], razobrat: string[]}}
 */
export function parseQueueBlocks(body = "") {
  const out = { testing: [], razobrat: [] };
  let kind = null;
  for (const raw of String(body).split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, "");
    if (/^#{1,6}\s/.test(line)) {
      kind = HEADS.find((h) => h.re.test(line))?.kind ?? null;
      continue;
    }
    if (!kind) continue;
    if (/^(\*\*)?Для игры/i.test(line) || /^---+$/.test(line)) { kind = null; continue; }
    const m = line.match(/^(?:[-*]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.*)$/);
    if (m) out[kind].push(m[1].trim());
    else if (/^\s+\S/.test(line) && out[kind].length) out[kind][out[kind].length - 1] += " " + line.trim();
  }
  return out;
}

/** Сравнение пунктов PR с задачами t, ссылающимися на PR. */
export function queueDebt(prs, tasks) {
  const rows = [];
  for (const pr of prs) {
    const blocks = parseQueueBlocks(pr.body);
    // Своей задачей PR считается та, что ссылается на него в заголовке или
    // описании (#N, pull/N, gh-N).
    const mention = new RegExp(`(?:#|pull/|gh-)${pr.number}(?!\\d)`);
    const mine = tasks.filter((i) => mention.test(`${i.title ?? ""} ${i.description ?? ""}`));
    // Пункт, где уже назван id задачи (t: warhammer-dbc-xxxx, старый bd: wdbc-xxxx), заведён раньше.
    for (const k of ["testing", "razobrat"]) blocks[k] = blocks[k].filter((t) => !/\b(?:warhammer-dbc|wdbc)-[a-z0-9]{3,}/.test(t));
    const have = {
      testing: mine.filter((i) => i.issue_type === "check").length,
      razobrat: mine.filter((i) => /^Разобрать/i.test(i.title ?? "")).length,
    };
    const need = { testing: blocks.testing.length, razobrat: blocks.razobrat.length };
    if (!need.testing && !need.razobrat) continue;
    // Пункт можно законно склеить или разбить, поэтому долг — только когда
    // задач этого вида нет совсем, а в PR пункты есть.
    const missing = ["testing", "razobrat"].filter((k) => need[k] > 0 && have[k] === 0);
    rows.push({ number: pr.number, title: pr.title, state: pr.state, need, have, missing, items: blocks });
  }
  return rows;
}

function sh(cmd, args) {
  // На Windows t и gh могут быть .cmd-обёртками — их находит только
  // оболочка. Аргументы здесь простые, без пробелов и кавычек.
  return execFileSync(cmd, args, {
    encoding: "utf8", maxBuffer: 64 << 20, shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function main() {
  const json = process.argv.includes("--json");
  const fields = "number,title,body,state,mergedAt";
  const open = JSON.parse(sh("gh", ["pr", "list", "--state", "open", "--limit", "100", "--json", fields]));
  const since = Date.now() - 14 * 864e5;
  const merged = JSON.parse(sh("gh", ["pr", "list", "--state", "merged", "--limit", "60", "--json", fields]))
    .filter((p) => Date.parse(p.mergedAt) >= since);
  // Проект — явно: в рабочей копии (worktree) t взял бы имя её папки.
  const tasks = JSON.parse(sh("t", ["ls", "-P", "warhammer-dbc", "--closed-days", "60", "--json"]));
  const rows = queueDebt([...open, ...merged], tasks);
  const debt = rows.filter((r) => r.missing.length);
  if (json) {
    console.log(JSON.stringify(rows, null, 1));
  } else if (!debt.length) {
    console.log(`Долга нет: блоки «Проверить/Разобрать» в ${rows.length} PR уже в t.`);
  } else {
    for (const r of debt) {
      console.log(`#${r.number} [${r.state}] ${r.title}`);
      for (const k of r.missing) {
        console.log(`  нет в t (${k}, #${r.number}): ${r.need[k]} пункт(ов)`);
        for (const it of r.items[k]) console.log(`    • ${it.slice(0, 140)}`);
      }
    }
    console.log("\nПеренести: t add -t check --due <дата> \"Проверить … (#N)\" / t add \"Разобрать: … (#N)\", плюс задача Sahara «[Проверить #N] …» / «[Разобрать #N] …».");
  }
  process.exitCode = debt.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
