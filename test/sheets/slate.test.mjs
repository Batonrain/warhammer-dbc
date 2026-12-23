// test/sheets/slate.test.mjs
// Раскладка «Стойка»: кнопки шагов развития, карточка в чат, права зрителя,
// строки «Талантов» и фильтры каталога.

import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { advStep, enableViewControls, itemCardHtml, paintPrice, shiftStep } from "../../module/sheets/tabs/slate.mjs";
import { SKILL_RANK_STEPS } from "../../module/sheets/tabs/advance.mjs";
import { slateContext } from "../../module/sheets/slate-context.mjs";
import { pickRowMatches } from "../../module/sheets/item-picker.mjs";

function applyPath(target, path, value) {
  const keys = path.split(".");
  let cur = target;
  for (const key of keys.slice(0, -1)) cur = (cur[key] ??= {});
  cur[keys.at(-1)] = value;
}

function actor(system = {}, items = []) {
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const a = {
    type: "character", flags: {}, items: list,
    system: { aptitudes: [], characteristics: {}, skills: {}, groupSkills: {}, advanceTalents: [],
              experience: { total: 10000, spent: 0, current: 10000 }, ...system },
    update: async data => { for (const [path, value] of Object.entries(data)) applyPath(a, path, value); return data; },
    updateEmbeddedDocuments: async (_type, docs) => docs
  };
  return a;
}

const talent = (id, name, system = {}) => ({ id, name, type: "talent", flags: {}, img: "", system: { tier: 1, aptitudes: [], ...system } });

beforeEach(resetCaptured);

describe("шаг развития", () => {
  it("соседняя ступень есть только внутри списка", () => {
    expect(shiftStep(SKILL_RANK_STEPS, "untrained", 1)).toBe("knows");
    expect(shiftStep(SKILL_RANK_STEPS, "untrained", -1)).toBeNull();
    expect(shiftStep(SKILL_RANK_STEPS, "expert", 1)).toBeNull();
    expect(shiftStep(SKILL_RANK_STEPS, "нет такой", 1)).toBe("knows");
  });

  it("покупка и возврат Навыка сходятся по рангу и опыту", async () => {
    const a = actor({ skills: { dodge: { rank: "untrained", cost: 0 } } });
    await advStep(a, { scope: "skill", key: "dodge", dir: "1" });
    expect(a.system.skills.dodge.rank).toBe("knows");
    expect(a.system.skills.dodge.cost).toBeGreaterThan(0);
    await advStep(a, { scope: "skill", key: "dodge", dir: "-1" });
    expect(a.system.skills.dodge).toMatchObject({ rank: "untrained", cost: 0 });
  });

  it("Характеристика идёт по своей лестнице и не проваливается ниже нуля", async () => {
    const a = actor({ characteristics: { ag: { improvement: "none", cost: 0 } } });
    expect(await advStep(a, { scope: "char", key: "ag", dir: "-1" })).toBe(false);
    await advStep(a, { scope: "char", key: "ag", dir: "1" });
    expect(a.system.characteristics.ag.improvement).toBe("simple");
  });

  it("исчезнувшая специализация не ломает лист", async () => {
    expect(await advStep(actor(), { scope: "group", key: "commonLore", index: "4", dir: "1" })).toBe(false);
  });
});

describe("карточка Таланта в чат", () => {
  it("имя, специализация и правило экранированы: их правит игрок", () => {
    const html = itemCardHtml(talent("t", "<b>Имя</b>", { specialization: "<i>x</i>", benefit: "<p>Правило</p> a < b" }));
    expect(html).not.toMatch(/<b>|<i>|<p>/);
    expect(html).toContain("Правило");
  });

  it("пустое описание отправляет к книге", () => {
    expect(itemCardHtml(talent("t", "Имя"))).toContain("см. книгу");
  });
});

describe("зритель", () => {
  it("лист возвращает кнопки просмотра после того, как ядро погасило всё", async () => {
    // Ядро гасит поля уже после _onRender (super там асинхронный), поэтому
    // включать их нужно в _toggleDisabled: прежде это делал _onRender, и у
    // зрителя не раскрывалась ни одна строка.
    const { WarhammerCharacterSheet } = await import("../../module/sheets/actor-sheet.mjs");
    const button = { disabled: true };
    let asked = "";
    const element = { querySelectorAll: sel => { asked = sel; return [button]; } };
    WarhammerCharacterSheet.prototype._toggleDisabled.call({ element }, true);
    expect(button.disabled).toBe(false);
    for (const action of ["rowOpen", "abilityDetail", "gearModsToggle"]) expect(asked).toContain(`[data-action="${action}"]`);
  });

  it("кнопки, которые меняют персонажа, в список просмотра не входят", () => {
    let asked = "";
    enableViewControls({ querySelectorAll: sel => { asked = sel; return []; } });
    for (const action of ["advStep", "itemToChat", "talentManualAdd", "patronOpen"]) expect(asked).not.toContain(action);
  });
});

describe("стойка", () => {
  it("не повторяет вкладку «Досье»: ни расы, ни архетипов, ни бога", () => {
    const rail = readFileSync("templates/actor/parts/header.hbs", "utf8");
    expect(rail).toContain('data-tab="dossier"');
    for (const twin of ["raceSlot", "archetype", "patronOpen", "aptitudesOpen", "infamy-buy"]) expect(rail).not.toContain(twin);
  });
});

describe("Бесчестие среди Характеристик", () => {
  const inf = (system = {}, buy = { can: true, bought: 1, cost: 100, limit: 45 }) => slateContext(actor(system), {
    chars: [{ key: "inf", abbr: "Inf", improvement: system.improvement ?? "none", grantedImp: "none", cost: 0, aptCat: "enemy" }],
    skillsAdvance: [], groupSkillsAdvance: [], infamyBuy: buy
  }, { dev: true }).devChars[0];

  it("покупается по единице: цена из книги, улучшений за 500 в ячейке нет", () => {
    expect(inf()).toMatchObject({ cat: "book", cant: false, pips: [], infamy: { cost: 100, bought: 1 } });
    expect(inf({}, { can: false, bought: 0, cost: 100, limit: 45 }).cant).toBe(true);
  });

  it("улучшение, взятое раньше, видно и возвращается", () => {
    const { pips } = inf({ improvement: "simple" });
    expect(pips.filter(p => p.on)).toHaveLength(1);
    expect(pips.some(p => p.undo)).toBe(true);
  });
});

describe("подсветка цен", () => {
  const el = dataset => ({ dataset, attrs: {}, cls: new Set(),
    classList: { toggle(c, on) { this.owner.cls[on ? "add" : "delete"](c); } }, setAttribute(k, v) { this.attrs[k] = v; } });
  const own = e => { e.classList.owner = e; return e; };

  it("гасит строки с другой ценой, «все» возвращает как было", () => {
    const root = own(el({})), rows = [own(el({ cat: "ally" })), own(el({ cat: "enemy" }))], buttons = [own(el({ price: "" })), own(el({ price: "ally" }))];
    root.querySelectorAll = sel => sel.includes("priceCat") ? buttons : rows;

    paintPrice(root, "ally");
    expect(root.cls.has("apt-dim")).toBe(true);
    expect(rows.map(r => r.cls.has("apt-hit"))).toEqual([true, false]);
    expect(buttons.map(b => b.attrs["aria-pressed"])).toEqual(["false", "true"]);

    paintPrice(root, "");
    expect(root.cls.has("apt-dim")).toBe(false);
    expect(buttons.map(b => b.attrs["aria-pressed"])).toEqual(["true", "false"]);
  });

  it("зрителю подсветка доступна", () => {
    let asked = "";
    enableViewControls({ querySelectorAll: sel => { asked = sel; return []; } });
    expect(asked).toContain('[data-action="priceCat"]');
  });
});

describe("вкладка «Таланты»", () => {
  const items = [
    talent("a", "Resistance / Сопротивление", { cost: 0, granted: true, specialization: "Cold / Холод" }),
    talent("b", "Resistance / Сопротивление", { cost: 0, granted: true, specialization: "Heat / Жар" }),
    talent("c", "Nexus Of Souls / Узы Душ", { cost: 300, purchased: true, tier: 2, specialization: "Элитный архетип: Колдун Рубрики" })
  ];
  const view = dev => slateContext(actor({}, items), { chars: [], skillsAdvance: [], groupSkillsAdvance: [] }, { dev }).slateTalents;

  it("в игре одноимённые выданные Таланты стоят одной строкой, и счётчик считает строки", () => {
    const t = view(false), free = t.groups.find(g => g.key === "free");
    expect(t.count).toBe(2);
    expect(free.rows.map(r => r.main)).toEqual(["Сопротивление"]);
    expect(free.rows[0].sub).toMatch(/Resistance · .+, .+/);
  });

  it("в развитии каждая покупка на своей строке: у неё своя цена", () => {
    const t = view(true);
    expect(t.count).toBe(3);
    expect(t.sum).toBe(300);
    expect(t.groups.map(g => g.key)).toEqual(["free", "t1", "t2", "t3"]);
  });

  it("пометка «Элитный архетип: …» не выдаёт себя за специализацию", () => {
    const row = view(false).groups.find(g => g.key === "t2").rows[0];
    expect(row.sub).toBe("Nexus Of Souls");
  });
});

describe("фильтры каталога Талантов", () => {
  const row = { name: "фокус на прицеле aim focus", tier: "1", req: "ok", cost: "250" };

  it("без фильтров проходит любая строка", () => expect(pickRowMatches(row)).toBe(true));
  it("поиск, уровень и требования отсекают по одному", () => {
    expect(pickRowMatches(row, { q: "прицел" })).toBe(true);
    expect(pickRowMatches(row, { q: "меч" })).toBe(false);
    expect(pickRowMatches(row, { tier: 2 })).toBe(false);
    expect(pickRowMatches({ ...row, req: "fail" }, { req: true })).toBe(false);
    expect(pickRowMatches({ ...row, req: "unknown" }, { req: true })).toBe(true);
  });
  it("«По карману» пропускает цену, равную остатку, и Таланты без цены", () => {
    expect(pickRowMatches(row, { afford: true, xp: 250 })).toBe(true);
    expect(pickRowMatches(row, { afford: true, xp: 249 })).toBe(false);
    expect(pickRowMatches({ ...row, cost: "" }, { afford: true, xp: 0 })).toBe(true);
  });
});

// Ядро возвращает курсор после перерисовки только полю с id или name
// (HandlebarsApplicationMixin, _preSyncPartState), а name увёл бы строку в форму.
describe("строка поиска переживает чужую правку актора", () => {
  it.each([["tab-talents", "pane-find"], ["tab-traits", "pane-find"], ["tab-psy", "psy-find"]])("%s: у поля есть id и нет name", (file, cls) => {
    const html = readFileSync(new URL(`../../templates/actor/parts/${file}.hbs`, import.meta.url), "utf8");
    const field = html.match(new RegExp(`<input[^>]*class="${cls}"[^>]*>`))[0];
    expect(field).toMatch(/\sid="find-\w+-\{\{actor\.uuid\}\}"/);
    expect(field).not.toMatch(/\sname="/);
  });
});
