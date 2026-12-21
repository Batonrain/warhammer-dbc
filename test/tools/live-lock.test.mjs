// test/tools/live-lock.test.mjs
//
// Лок на живой Foundry (tools/live-lock.mjs): занять может только один, снять —
// только тот, кто занял. 28.09.2026 четыре live-tester при прежнем локе в bd
// вошли в мир одновременно, и один стёр чужие сообщения чата.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { takeLock, releaseLock, readLock } from "../../tools/live-lock.mjs";

describe("live-lock", () => {
  let dir, file;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "live-lock-")); file = path.join(dir, "lock.json"); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("свободный лок берётся, второй претендент получает отказ и имя держателя", () => {
    expect(takeLock("a", file).ok).toBe(true);
    const r = takeLock("b", file);
    expect(r.ok).toBe(false);
    expect(r.holder.owner).toBe("a");
    expect(readLock(file).owner).toBe("a");
  });

  it("чужой не снимет; свой снимает, после чего лок свободен", () => {
    takeLock("a", file);
    expect(releaseLock("b", file).ok).toBe(false);
    expect(readLock(file).owner).toBe("a");
    expect(releaseLock("a", file).ok).toBe(true);
    expect(readLock(file)).toBeNull();
    expect(takeLock("b", file).ok).toBe(true);
  });

  it("снять свободный лок — не ошибка", () => {
    expect(releaseLock("a", file).ok).toBe(true);
  });

  it("недописанный файл лока считается занятым, а не свободным", () => {
    fs.writeFileSync(file, "");
    expect(takeLock("a", file).ok).toBe(false);
    expect(readLock(file)).not.toBeNull();
  });
});
