// «Обновить мир»: что отмечено сразу. Корабли мира не отмечаются — их узлы ГМ
// подбирает под кампанию, одно «Применить» переписало бы их (QA 24.12, «Алое Слово»).
import { describe, it, expect } from "vitest";
import { defaultSyncSelection, cleanSyncSelection } from "../../module/apps/content-sync.mjs";

const row = (...entries) => ({ entries });
const e = (entryKey, actorType, status = "clean") => ({ entryKey, actorType, status });

describe("«Обновить мир»: отметка по умолчанию", () => {
  it("чистые записи персонажей отмечены, корабли и конфликты — нет", () => {
    const sel = defaultSyncSelection([row(e("a", "character"), e("b", "ship"), e("c", "npc", "conflict"))]);
    expect([...sel]).toEqual(["a"]);
  });
  it("«Отметить без правок» берёт и поля без своей опоры, но не корабли, не конфликты, не найденное по имени", () => {
    const rows = [row({ ...e("a", "character"), soft: true }, e("b", "ship"), e("c", "npc", "conflict"), { ...e("d", "npc"), soft: true, byName: true })];
    expect([...defaultSyncSelection(rows)]).toEqual([]);
    expect([...cleanSyncSelection(rows)]).toEqual(["a"]);
  });
});
