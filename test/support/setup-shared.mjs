// test/support/setup-shared.mjs
//
// Только для проекта shared (vitest.config.mjs), перед setup-file.mjs.
//
// Источники правил модули регистрируют один раз, при загрузке, а в общем
// воркере модуль загружается один раз на все файлы. Тест, очистивший реестр
// (clearRuleSources) или подставивший свои источники, оставил бы следующим
// файлам пустой или чужой реестр. Поэтому воркер в начале грузит все модули,
// которые регистрируют источники (их находит поиск по тексту module/), и
// запоминает полный реестр, а после каждого файла возвращает его.
//
// В изолированном проекте этого нет: там модули идут через vitest, и та же
// загрузка стоила бы ~15 секунд на файл.
import fs from "node:fs";
import path from "node:path";
import { afterAll } from "vitest";
import { installFoundryGlobals } from "./foundry-stub.mjs";
import { getRuleSources, clearRuleSources, registerRuleSource } from "../../module/rules/source-registry.mjs";

if (!globalThis.__wdbcRuleSources) {
  const dir = path.resolve(import.meta.dirname, "../../module");
  const registering = fs.readdirSync(dir, { recursive: true })
    .map(f => f.replaceAll("\\", "/"))
    .filter(f => f.endsWith(".mjs") && /^registerRuleSource\(/m.test(fs.readFileSync(path.join(dir, f), "utf8")));
  // Модулям при загрузке нужны глобали Foundry; свой набор файлу поставит setup-file.mjs.
  installFoundryGlobals();
  for (const f of registering) await import(/* @vite-ignore */ `../../module/${f}`);
  globalThis.__wdbcRuleSources = new Map(getRuleSources());
}

afterAll(() => {
  clearRuleSources();
  for (const [key, fn] of globalThis.__wdbcRuleSources) registerRuleSource(key, fn);
});
