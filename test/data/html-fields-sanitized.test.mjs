// Сервер Foundry чистит от скриптов только те HTML-поля, что перечислены в
// system.json → documentTypes.<Документ>.<тип>.htmlFields. Поле, забытое там,
// позволяет игроку положить в описание предмета код, который исполнится у ГМа.
import "../support/foundry-stub.mjs";

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { ITEM_DATA_MODELS, ACTOR_DATA_MODELS } from "../../module/data/index.mjs";

const manifest = JSON.parse(fs.readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
const { HTMLField, SchemaField } = foundry.data.fields;

function htmlPaths(fields, prefix = "") {
  return Object.entries(fields).flatMap(([key, f]) =>
    f instanceof HTMLField ? [prefix + key]
      : f instanceof SchemaField ? htmlPaths(f.fields, `${prefix}${key}.`) : []);
}

describe.each([["Actor", ACTOR_DATA_MODELS], ["Item", ITEM_DATA_MODELS]])("%s: HTML-поля чистит сервер", (doc, models) => {
  it.each(Object.keys(models))("%s", type => {
    const declared = manifest.documentTypes[doc][type].htmlFields ?? [];
    expect([...declared].sort()).toEqual(htmlPaths(models[type].defineSchema()).sort());
  });
});
