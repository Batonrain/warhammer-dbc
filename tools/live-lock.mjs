// tools/live-lock.mjs
// ════════════════════════════════════════════════════════════════════════
//  ЛОК НА ЖИВОЙ FOUNDRY (агент live-tester, команда «Тестирование»).
//
//  Мир, вкладка Chrome и аккаунт «Пантеон» одни на все сессии машины. До
//  21.12.2026 лок держала задача bd wdbc-a4l; bd снят, теперь это файл в
//  домашней папке: он общий для всех сессий и рабочих копий (worktree),
//  создаётся атомарно (флаг wx), а снять его может только тот, кто занял.
//
//    node tools/live-lock.mjs take <владелец>     # 0 — занят тобой; 1 — уже держит другой
//    node tools/live-lock.mjs show                # кто держит и сколько минут
//    node tools/live-lock.mjs release <владелец>  # 0 — снят или был свободен; 1 — держит другой
//
//  Лок, брошенный упавшей сессией, снимает человек: удаляет файл, путь
//  печатает show.
// ════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const LOCK_FILE = path.join(os.homedir(), ".wdbc-live-lock.json");

/** Держатель лока или null, если свободен. Недописанный файл — тоже занят. */
export function readLock(file = LOCK_FILE) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  try { return JSON.parse(text); } catch { return { owner: "(файл ещё пишется)" }; }
}

export function takeLock(owner, file = LOCK_FILE, now = new Date()) {
  try {
    fs.writeFileSync(file, JSON.stringify({ owner, since: now.toISOString() }), { flag: "wx" });
    return { ok: true };
  } catch (e) {
    if (e.code === "EEXIST") return { ok: false, holder: readLock(file) };
    throw e;
  }
}

export function releaseLock(owner, file = LOCK_FILE) {
  const holder = readLock(file);
  if (!holder) return { ok: true };
  if (holder.owner !== owner) return { ok: false, holder };
  fs.unlinkSync(file);
  return { ok: true };
}

function main([cmd, owner]) {
  const who = (h) => `${h.owner}${h.since ? `, ${Math.round((Date.now() - Date.parse(h.since)) / 60000)} мин` : ""}`;
  if (cmd === "take" && owner) {
    const r = takeLock(owner);
    console.log(r.ok ? `занят тобой: ${owner}` : `держит другой: ${who(r.holder)}`);
    return r.ok ? 0 : 1;
  }
  if (cmd === "release" && owner) {
    const r = releaseLock(owner);
    console.log(r.ok ? "свободен" : `не снят, держит другой: ${who(r.holder)}`);
    return r.ok ? 0 : 1;
  }
  if (cmd === "show") {
    const h = readLock();
    console.log(h ? `держит: ${who(h)} (файл ${LOCK_FILE})` : "свободен");
    return 0;
  }
  console.error("node tools/live-lock.mjs take <владелец> | release <владелец> | show");
  return 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2));
