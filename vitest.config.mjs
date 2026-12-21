import fs from "node:fs";
import { defineConfig, configDefaults } from "vitest/config";

// Прогон без изоляции: модули системы грузятся в воркере один раз, а не в
// каждом из ~2000 файлов (21.12.2026: 580 с → ~140 с локально). Чистое начало
// каждому файлу даёт test/support/setup-file.mjs.
//
// С изоляцией идут файлы, которые меняют то, что в общем воркере не вернуть:
// - vi.mock/vi.doMock: подмена не доходит до модулей, уже лежащих в кэше,
//   и протекает в соседние файлы;
// - vi.resetModules: следующие файлы воркера получили бы вторые копии модулей;
// - подмена globalThis.Hooks целиком: файл ловит регистрации, а хуки, которые
//   модуль вешает при загрузке, достались бы заглушке прежнего файла;
// - clearRuleSources/registerRuleSource: модули регистрируют источники правил
//   один раз при загрузке, и очищенный реестр в общем воркере не восстановить;
// - пометка «@isolate» в комментарии — нужно чистое состояние модулей.
// Список собирается по тексту файлов, править его руками не нужно.
const ISOLATED = fs.readdirSync("test", { recursive: true })
  .filter(f => f.endsWith(".test.mjs"))
  .map(f => "test/" + f.replaceAll("\\", "/"))
  .filter(f => /\bvi\.((do)?[mM]ock\(|resetModules)|globalThis\.Hooks\s*=[^=]|\b(clear|register)RuleSources?\b|@isolate\b/.test(fs.readFileSync(f, "utf8")));

export default defineConfig({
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
    setupFiles: ["test/support/setup-file.mjs"],
    projects: [
      { extends: true, test: { name: "shared",
        exclude: [...configDefaults.exclude, "**/.claude/worktrees/**", ...ISOLATED] } },
      { extends: true, test: { name: "isolated", isolate: true, poolOptions: { forks: { isolate: true } },
        include: ISOLATED.length ? ISOLATED : ["__none__"] } }
    ],
  },
});
