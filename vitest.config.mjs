import fs from "node:fs";
import { defineConfig, configDefaults } from "vitest/config";

// Прогон без изоляции: модули системы грузятся в воркере один раз, а не в
// каждом из ~2000 файлов (21.12.2026: 580 с → ~140 с локально; родная загрузка
// module/ и test/, см. nativeModules, — ещё в 1,5 раза быстрее). Чистое начало
// каждому файлу дают test/support/setup-file.mjs и setup-shared.mjs (реестр
// источников правил).
//
// С изоляцией идут файлы, которые меняют то, что в общем воркере не вернуть:
// - vi.mock/vi.doMock: подмена не доходит до модулей, уже лежащих в кэше,
//   и протекает в соседние файлы;
// - vi.resetModules: следующие файлы воркера получили бы вторые копии модулей;
// - подмена globalThis.Hooks целиком: файл ловит регистрации, а хуки, которые
//   модуль вешает при загрузке, достались бы заглушке прежнего файла;
// - vi.spyOn по пространству имён модуля (import * as m, await import): в общем
//   проекте module/ и test/ грузит сам Node (см. nativeModules ниже), а экспорты
//   родного модуля не подменить. Пропустит детектор такого шпиона — vitest
//   скажет «Cannot spy on export…», и файлу хватит пометки @isolate;
// - пометка «@isolate» в комментарии — нужно чистое состояние модулей.
// Список собирается по тексту файлов, править его руками не нужно.
function spiesOnNamespace(src) {
  if (/vi\.spyOn\(\s*\(?\s*await\s+import\(/.test(src)) return true;
  const names = [...src.matchAll(/import\s*\*\s*as\s+(\w+)\s+from|(?:const|let|var)\s+(\w+)\s*=\s*await\s+import\(/g)]
    .map(m => m[1] ?? m[2]);
  return names.some(n => new RegExp(String.raw`vi\.spyOn\(\s*${n}\s*,`).test(src));
}
const ISOLATED = fs.readdirSync("test", { recursive: true })
  .filter(f => f.endsWith(".test.mjs"))
  .map(f => "test/" + f.replaceAll("\\", "/"))
  .filter(f => {
    const src = fs.readFileSync(f, "utf8");
    return /\bvi\.((do)?[mM]ock\(|resetModules)|globalThis\.Hooks\s*=[^=]|@isolate\b/.test(src)
      || spiesOnNamespace(src);
  });

// Модули системы (module/) и тестовые файлы (test/) в общем проекте грузит сам
// Node, без преобразования vitest: граф из ~1600 модулей поднимается в 13–15 раз
// быстрее (combat/defense.mjs со всем, что тянет: 0,8 с против 11–16 с), а
// главный процесс не преобразует 2000 тестовых файлов. Заодно Node, в отличие
// от vitest, падает на импорте несуществующего экспорта. Vitest пропускает через
// себя все .mjs вне node_modules (правило в server.deps.inline, конфигом не
// снимается), поэтому плагин у проекта shared исключает module/ и test/ из
// этого правила и вносит их в server.deps.external. setup-файлы vitest
// по-прежнему пропускает через себя (server.deps.inlineFiles). vite-node читает
// эти списки при каждом запросе (vitest 3.2). Не найдя правила (скажем, после
// обновления vitest), плагин предупредит: тесты останутся верными, но прогон
// снова станет долгим. В режиме наблюдения (npm run test:watch) плагин
// выключен: Node не выгружает загруженный модуль, и повторный прогон мог бы
// взять старый код.
const INLINE_MJS = String.raw`^(?!.*node_modules).*\.mjs$`;
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, ch => "\\" + ch);
const toArr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const nativeModules = {
  name: "wdbc-native-module",
  configureVitest({ project, vitest }) {
    if (project.name !== "shared" || vitest.config.watch) return;
    const deps = project.config.server.deps;
    const i = Array.isArray(deps.inline) ? deps.inline.findIndex(re => re instanceof RegExp && re.source === INLINE_MJS) : -1;
    if (i < 0) {
      console.warn("[vitest.config] нет правила inline для .mjs: module/ и test/ идут через vitest, прогон медленный");
      return;
    }
    const dirs = escapeRe(project.config.root.replaceAll("\\", "/") + "/") + "(?:module|test)/";
    deps.inline[i] = new RegExp(String.raw`^(?!.*node_modules)(?!.*${dirs}).*\.mjs$`, "i");
    // setup-файлы — мимо внешних: vitest перезапускает их перед каждым файлом.
    // Его исключение (server.deps.inlineFiles) на Windows не срабатывает, если в
    // пути пробел («Foundry VTT»): там file://-адрес с %20, а сверяется с пробелом.
    // Тогда Node грузил их один раз на воркер, сброс глобалей между файлами не
    // шёл, и тысячи тестов падали ложно («game is not defined»).
    const setups = toArr(project.config.setupFiles).map(f => escapeRe(String(f).replaceAll("\\", "/").split("/").pop()));
    const skipSetup = setups.length ? String.raw`(?!.*/(?:${setups.join("|")})$)` : "";
    deps.external = [...(deps.external ?? []), new RegExp(String.raw`${dirs}${skipSetup}.*\.mjs$`, "i")];
  }
};

export default defineConfig({
  plugins: [nativeModules],
  test: {
    exclude: [...configDefaults.exclude, "**/.claude/worktrees/**"],
    // Дефолтные 5 секунд малы этому проекту (wdbc-lxyl). Три десятка проверок
    // читают содержимое packs-src, а это 6774 файла и ~2.5 секунды чистого
    // ввода-вывода на свободной машине; под параллельной нагрузкой воркеров
    // заметно больше. Падали они по очереди и случайно: красным оказывался
    // каждый раз другой файл, и настоящую поломку в таком прогоне легко
    // проглядеть.
    //
    // Сначала я поднимал таймаут точечно и трижды промахнулся мимо файлов,
    // которые в тот момент просто успели. Гоняться за ними по одному —
    // проигранная игра: любой новый тест по пакам заводит ту же мину.
    //
    // Довод против глобального потолка («спрячет настоящее зависание») при
    // 20 секундах не работает: обычный тест здесь идёт миллисекунды, и
    // зависший всё равно падает — просто позже. Прятать было бы минуту.
    // Самым тяжёлым, что идут по ВСЕМУ packs-src, этого мало, и у них свой
    // PACK_SCAN_TIMEOUT (test/support/pack-docs.mjs).
    //
    // 03.12.2026 (задача testtimeout): 20 секунд тоже мало. Под полным прогоном
    // на Windows ложно краснели sheets/conditions, combat/action-economy,
    // condition-effects, data/damage-subtype-parent, data/embedded-item-key,
    // helpers/esc (13–27 с), поодиночке все зелёные; QA и Код каждый раз
    // перепроверяли их вручную. Зависший тест ждёт минуту вместо 20 секунд.
    testTimeout: 60_000,
    isolate: false,
    projects: [
      { extends: true, test: { name: "shared",
        setupFiles: ["test/support/setup-shared.mjs", "test/support/setup-file.mjs"],
        exclude: [...configDefaults.exclude, "**/.claude/worktrees/**", ...ISOLATED] } },
      { extends: true, test: { name: "isolated", isolate: true, poolOptions: { forks: { isolate: true } },
        setupFiles: ["test/support/setup-file.mjs"],
        include: ISOLATED.length ? ISOLATED : ["__none__"] } }
    ],
  },
});
