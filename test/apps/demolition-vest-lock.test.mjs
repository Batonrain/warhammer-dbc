// QA 07.12 (task-c40e): Подрывной Жилет снимался игроком, а описание — «снять или обезвредить его
// самостоятельно нельзя». Снимает и выбрасывает теперь только ГМ.
import "../support/foundry-stub.mjs";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PACKS_SRC } from "../support/pack-docs.mjs";

const { demolitionVestLocked } = await import("../../warhammer-dbc.mjs");

const dir = path.join(PACKS_SRC, "gear/Разное");
const vestSrc = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(f => f.startsWith("Demolition_Vest"))), "utf8"));
const asItem = (src, parent) => ({ ...structuredClone(src), parent, getFlag: (s, k) => src.flags?.[s]?.[k] });

describe("Подрывной Жилет: снять может только ГМ", () => {
  const actor = new Actor();
  it("игрок — заперт, ГМ — нет", () => {
    expect(demolitionVestLocked(asItem(vestSrc, actor), false)).toBe(true);
    expect(demolitionVestLocked(asItem(vestSrc, actor), true)).toBe(false);
  });
  it("вне актора и обычное снаряжение — не заперты", () => {
    expect(demolitionVestLocked(asItem(vestSrc, null), false)).toBe(false);
    expect(demolitionVestLocked(asItem({ ...vestSrc, flags: {} }, actor), false)).toBe(false);
  });
});
