// test/combat/card-once.test.mjs
//
// Одноразовые действия с карточки чата (module/combat/card-once.mjs,
// wdbc-6rjtc.2/.3): отметка «уже сделано» живёт во флаге самого ChatMessage;
// чужую карточку помечает активный ГМ сокетом; двойной клик, пришедший, пока
// первый ещё работает, не проходит.
//
// Ниже — сторож стыковки по исходникам (как test/rules/delegate-test-wiring):
// бесплатный переброс Огневой Точки раньше брал «уже переброшено» только из
// opts.skipAmmo кликнутой карточки — у исходной его нет, и пункт меню
// жался с неё бесконечно; платный переброс её тоже не помечал.

import "../support/foundry-stub.mjs";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs   from "node:fs";
import path from "node:path";
import { CARD_ONCE_FLAGS, cardOnceUsed, markCardOnce, runCardOnce } from "../../module/combat/card-once.mjs";

const NS = "warhammer-dbc";
let seq = 0;

/** Сообщение-заглушка: у владельца setFlag пишет, у чужого — падает, как в Foundry. */
function fakeMessage({ isOwner = true } = {}) {
  return {
    id: `m${++seq}`, isOwner, flags: {}, setFlagCalls: 0,
    getFlag(ns, k) { return this.flags[ns]?.[k]; },
    async setFlag(ns, k, v) {
      if (!this.isOwner) throw new Error("нет прав на сообщение");
      this.setFlagCalls++;
      (this.flags[ns] ??= {})[k] = v;
    }
  };
}

let prev;
let emitted;
beforeEach(() => {
  resetCaptured();
  emitted = [];
  prev = { socket: game.socket, users: game.users, user: game.user };
  game.socket = { emit: (ch, d) => emitted.push({ ch, ...d }) };
  game.users = Object.assign([], { activeGM: { id: "gm" } });
  game.user = { id: "u1" };
});
afterEach(() => { Object.assign(game, prev); });

describe("runCardOnce — раз на карточку", () => {
  it("своя карточка: двойной клик — действие один раз, флаг на сообщении", async () => {
    const message = fakeMessage();
    let runs = 0;
    const run = async () => { runs++; await new Promise(r => setTimeout(r, 5)); return true; };
    const [a, b] = await Promise.all([
      runCardOnce(message, "attackRerolled", run),
      runCardOnce(message, "attackRerolled", run)
    ]);
    expect([a, b]).toEqual([true, false]);
    expect(runs).toBe(1);
    expect(message.flags[NS].attackRerolled).toBe(true);
    expect(cardOnceUsed(message, "attackRerolled")).toBe(true);
    expect(await runCardOnce(message, "attackRerolled", run)).toBe(false);
    expect(runs).toBe(1);
  });

  it("чужая карточка при МИ в игре: отметку ставит МИ сокетом, setFlag не зовётся", async () => {
    const message = fakeMessage({ isOwner: false });
    let runs = 0;
    expect(await runCardOnce(message, "legionSurgeryUsed", async () => { runs++; return true; })).toBe(true);
    expect(runs).toBe(1);
    expect(emitted).toEqual([{ ch: "system.warhammer-dbc", action: "messageUsedFlag",
      messageId: message.id, key: "legionSurgeryUsed" }]);
    // Пока ГМ не записал флаг — повтор на этом клиенте всё равно закрыт.
    expect(await runCardOnce(message, "legionSurgeryUsed", async () => { runs++; return true; })).toBe(false);
    expect(runs).toBe(1);
  });

  it("чужая карточка без МИ: действие не выполняется (отметить некому)", async () => {
    game.users = Object.assign([], { activeGM: null });
    const message = fakeMessage({ isOwner: false });
    let runs = 0;
    expect(await runCardOnce(message, "infamyFailSuccessUsed", async () => { runs++; return true; })).toBe(false);
    expect(runs).toBe(0);
    expect(captured.warnings.at(-1)).toMatch(/МИ нет/);
  });

  it("действие не состоялось (нет Очка) — карточка не помечена, можно снова", async () => {
    const message = fakeMessage();
    expect(await runCardOnce(message, "infamyFailSuccessUsed", async () => false)).toBe(false);
    expect(cardOnceUsed(message, "infamyFailSuccessUsed")).toBe(false);
    expect(await runCardOnce(message, "infamyFailSuccessUsed", async () => true)).toBe(true);
  });

  it("markCardOnce без действия (платный переброс) закрывает карточку", async () => {
    const message = fakeMessage();
    await markCardOnce(message, "attackRerolled");
    expect(message.flags[NS].attackRerolled).toBe(true);
    expect(await runCardOnce(message, "attackRerolled", async () => true)).toBe(false);
  });
});

// ── Стыковка по исходникам ────────────────────────────────────────────────
const ROOT  = path.resolve(import.meta.dirname, "../..");
const read  = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const HOOKS = read("module/hooks.mjs");

describe("стыковка: Огневая Точка (wdbc-6rjtc.2)", () => {
  it("пункт меню гаснет на уже переброшенной исходной карточке", () => {
    const at = HOOKS.indexOf("const rerolled = ");
    expect(at).toBeGreaterThan(0);
    expect(HOOKS.slice(at, at + 200)).toMatch(/cardOnceUsed\(message, "attackRerolled"\)/);
  });

  it("бесплатный переброс идёт через runCardOnce по исходному сообщению", () => {
    const at = HOOKS.indexOf("btnFirePoint?.addEventListener");
    expect(HOOKS.slice(at, at + 600)).toMatch(/runCardOnce\(message, "attackRerolled"/);
  });

  it("платный переброс атаки тоже помечает исходную карточку", () => {
    const at = HOOKS.indexOf("const doReroll");
    const atkBranch = HOOKS.slice(at, HOOKS.indexOf("// Перебрасываем все кости из сообщения", at));
    expect(atkBranch).toMatch(/markCardOnce\(message, "attackRerolled"\)/);
  });
});

describe("стыковка: Хирургия Легиона и «провал → успех» (wdbc-6rjtc.3)", () => {
  it("пункт Хирургии Легиона гаснет на уже засчитанной карточке, обработчик передаёт сообщение", () => {
    const at = HOOKS.indexOf("const btnLegionSurgery");
    expect(HOOKS.slice(at, at + 300)).toMatch(/!cardOnceUsed\(message, "legionSurgeryUsed"\)/);
    const click = HOOKS.indexOf("btnLegionSurgery?.addEventListener");
    expect(HOOKS.slice(click, click + 400)).toMatch(/legionSurgeryOnCard\(actor, [^)]*, message\)/);
  });

  it("кнопка «провал → успех» гаснет по той же отметке, что ставит обработчик", () => {
    const at = HOOKS.indexOf('".wh-infamy-fail-success-btn"');
    expect(HOOKS.slice(at, at + 200)).toMatch(/cardOnceUsed\(message, "infamyFailSuccessUsed"\)/);
  });
});

describe("стыковка: ретрансляция отметки МИ", () => {
  it("МИ (module/socket-handlers.mjs) принимает messageUsedFlag только из белого списка", () => {
    const main = read("module/socket-handlers.mjs");
    const at = main.indexOf("messageUsedFlag: async (data, requester)");
    expect(at).toBeGreaterThan(0);
    expect(main.slice(at, at + 600)).toMatch(/CARD_ONCE_FLAGS\.includes\(data\.key\)/);
  });

  it("каждый ключ, переданный в cardOnceUsed/markCardOnce/runCardOnce, есть в белом списке", () => {
    // Ключ — литерал на месте вызова, строковая константа (своя или
    // импортированная: `HAMSTRING_CARD_FLAG`) или поле таблицы (`F.neverDieUsed`).
    // Без констант сторож видел бы меньше половины ключей: их заводят именно
    // там, где одна отметка нужна и кнопке, и обработчику.
    const texts = fs.readdirSync(path.join(ROOT, "module"), { withFileTypes: true, recursive: true })
      .filter(e => !e.isDirectory() && e.name.endsWith(".mjs"))
      .map(e => fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8"));
    const exported = new Map();
    const fields = new Map(); // поле → значения
    for (const t of texts) {
      for (const m of t.matchAll(/export\s+const\s+([A-Za-z_$][\w$]*)\s*=\s*"([^"]*)"/g)) exported.set(m[1], m[2]);
      for (const m of t.matchAll(/([A-Za-z_$][\w$]*):\s*"([^"]*)"/g)) (fields.get(m[1]) ?? fields.set(m[1], new Set()).get(m[1])).add(m[2]);
    }
    const keys = new Map(); // ключ → как записан
    const unresolved = new Set();
    for (const t of texts) {
      const own = new Map([...t.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*"([^"]*)"/g)].map(m => [m[1], m[2]]));
      for (const m of t.matchAll(/(?<!function\s)(?:cardOnceUsed|markCardOnce|runCardOnce)\([^,()]+,\s*("[^"]+"|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?)/g)) {
        const arg = m[1];
        const field = arg.includes(".") ? [...(fields.get(arg.split(".")[1]) ?? [])] : [];
        const key = arg.startsWith("\"") ? arg.slice(1, -1)
          : own.get(arg) ?? exported.get(arg) ?? (field.length === 1 ? field[0] : undefined);
        if (key !== undefined) keys.set(key, arg);
        else unresolved.add(arg);
      }
    }
    // Ключ, собранный в рантайме, сторож не видит. Здесь только известные такие
    // места (общая обёртка card-once.mjs, строки Снайпера Ужаса, onceKey кнопок
    // hooks.mjs, цена окна атаки); новое имя — разберите или впишите с причиной.
    // Сюда же попадёт поле таблицы, у которого в module/ появилось второе значение.
    // arcUsedKey/k — ключи «Дуги» arcUsed0..19 собираются в рантайме (rules/arc-extra.mjs, пачка Г п.12):
    // белый список проверяется отдельно ниже.
    expect([...unresolved].sort()).toEqual(["arcUsedKey", "k", "key", "onceKey", "pay.cardKey", "rowKey"]);
    for (let i = 0; i < 20; i++) expect(CARD_ONCE_FLAGS).toContain(`arcUsed${i}`);
    // Порог ловит сузившийся разбор: сторож, видящий меньше ключей, зелёный.
    expect(keys.size).toBeGreaterThanOrEqual(40);
    expect([...keys.values()]).toEqual(expect.arrayContaining(["HAMSTRING_CARD_FLAG", "F.neverDieUsed", "\"grenadierReduceUsed\""]));
    const missing = [...keys].filter(([k]) => !CARD_ONCE_FLAGS.includes(k)).map(([k, arg]) => `${k} (${arg})`);
    expect(missing, "ключ отметки карточки не в белом списке — МИ не сможет пометить чужую карточку").toEqual([]);
  });
});

describe("стыковка: Гренадер и Снайпер Ужаса — раз на карточку флагом сообщения (Sahara pyromaniac-20 п.2)", () => {
  it("ключи строк Снайпера Ужаса есть в белом списке сокета (собираются в рантайме — сторож выше их не видит)", () => {
    for (let i = 0; i < 20; i++) expect(CARD_ONCE_FLAGS).toContain(`terrorSuppress${i}`);
  });

  it("обработчики идут через runCardOnce и гасят кнопку по флагу при отрисовке", () => {
    expect(HOOKS).toMatch(/runCardOnce\(message, "grenadierReduceUsed"/);
    expect(HOOKS).toMatch(/runCardOnce\(message, "grenadierRerollUsed"/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, "grenadierReduceUsed"\)/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, "grenadierRerollUsed"\)/);
    expect(HOOKS).toMatch(/terrorSuppressOnCard\(message, rowIndex/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, rowKey\)/);
  });
});

describe("стыковка: переброс защиты и седло Непослушного скакуна (ревью #581)", () => {
  it("hooks.mjs берёт ключ переброса защиты из rules/defence-reroll.mjs, а не литералом", () => {
    expect(HOOKS).not.toMatch(/"defenceRerolled"/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, DEFENCE_REROLLED_FLAG\)/);
  });

  it("«удержаться в седле» — раз на строку карточки: runCardOnce и гашение по той же отметке", () => {
    const at = HOOKS.indexOf('".wh-unruly-saddle-btn"');
    const block = HOOKS.slice(at, at + 1200);
    expect(block).toMatch(/const key = unrulySaddleKey\(Number\(btn\.dataset\.row\)\)/);
    expect(block).toMatch(/cardOnceUsed\(message, key\)\) btn\.disabled = true/);
    expect(block).toMatch(/runCardOnce\(message, key, \(\) => showMountDamageTest\(rider\)/);
    for (let i = 0; i < 4; i++) expect(CARD_ONCE_FLAGS).toContain(`unrulySaddle${i}`);
  });
});

describe("стыковка: Вуаль Лжи и Танец Боли — раз на карточку (приёмка #597)", () => {
  it("обработчики идут через runCardOnce и гасят кнопку по флагу при отрисовке", () => {
    expect(HOOKS).toMatch(/runCardOnce\(message, "veilProxyUsed"/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, "veilProxyUsed"\)\) btn\.disabled = true/);
    expect(HOOKS).toMatch(/runCardOnce\(message, "danceOfPainUsed"/);
    expect(HOOKS).toMatch(/cardOnceUsed\(message, "danceOfPainUsed"\)\) btn\.disabled = true/);
  });

  it("метка «раз в Ход» Танца Боли пишется атакующему через МИ, не только своему", () => {
    const at = HOOKS.indexOf('runCardOnce(message, "danceOfPainUsed"');
    const block = HOOKS.slice(at, at + 600);
    expect(block).toMatch(/updateOrRelay\(atkActor, \{ "flags\.warhammer-dbc\.danceOfPainThisTurn": true \}\)/);
    expect(block).not.toMatch(/isOwner\) await atkActor\.setFlag/);
  });
});
