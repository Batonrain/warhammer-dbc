import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured, fakeHtml } from "../support/foundry-stub.mjs";
import { splitTopLevel } from "../../module/helpers/utils.mjs";
import { grantCreationSkills, resolveCreation, creationCharSum,
         rollFormulaAdvantage, rollFormulaForChar } from "../../module/apps/creation.mjs";

/** Обновление по плоскому пути: Foundry меняет документ на месте, тесты — тоже. */
function applyPath(target, path, value) {
  const keys = path.split(".");
  let cur = target;
  for (const key of keys.slice(0, -1)) cur = (cur[key] ??= {});
  cur[keys.at(-1)] = value;
}

function actor({ skills = {}, groupSkills = {}, characteristics = {},
                 wounds = { max: 0, value: 0 } } = {}) {
  const a = {
    name: "Подставной",
    system: { skills, groupSkills, characteristics, wounds },
    items: [],
    flags: {},
    updates: [],
    created: [],
    update: async data => {
      a.updates.push(data);
      for (const [path, value] of Object.entries(data)) applyPath(a, path, value);
      return data;
    },
    createEmbeddedDocuments: async (_type, docs) => { a.created.push(...docs); return docs; },
    setFlag: async (scope, key, value) => { (a.flags[scope] ??= {})[key] = value; }
  };
  return a;
}

/** Диалог выбора резолвится не сам: даём промису дойти до `new Dialog`. */
const tick = () => new Promise(r => setTimeout(r, 0));

/** Ответ на диалог выбора: значения по индексу строки. */
function answerDialog(values) {
  const selects = values.map((value, i) => ({ dataset: { i: String(i) }, value }));
  captured.dialog.buttons.ok.callback(fakeHtml({}, { "select[data-i]": selects }));
}

beforeEach(resetCaptured);

describe("splitTopLevel", () => {
  it("режет по запятым верхнего уровня, скобки не трогает", () => {
    expect(splitTopLevel("Awareness, Trade (Armourer, Weaponsmith), Dodge"))
      .toEqual(["Awareness", "Trade (Armourer, Weaponsmith)", "Dodge"]);
  });

  it("пустые куски выбрасывает", () => {
    expect(splitTopLevel("Dodge, , Parry")).toEqual(["Dodge", "Parry"]);
  });
});

describe("выдача стартовых навыков", () => {
  it("«+10» даёт ранг Обученный бесплатно", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Awareness +10" } });
    expect(a.system.skills.awareness).toMatchObject({
      grantedRank: "trained", rank: "trained", cost: 0
    });
  });

  it("уже купленный ранг не понижается", async () => {
    const a = actor({ skills: { awareness: { rank: "expert", cost: 550 } } });
    await grantCreationSkills(a, { race: { skills: "Awareness" } });
    expect(a.system.skills.awareness.rank).toBe("expert");
    expect(a.system.skills.awareness.grantedRank).toBe("knows");
  });

  it("специализации через запятую становятся отдельными записями", async () => {
    const a = actor();
    await grantCreationSkills(a, { arch: { skills: "Trade (Armourer, Weaponsmith)" } });
    expect(a.system.groupSkills.trade.map(e => e.specialty)).toEqual(["Бронник", "Оружейник"]);
    expect(a.system.groupSkills.trade.every(e => e.cost === 0)).toBe(true);
  });

  it("специализация получает specKey — иначе Таланты с требованием Trade(Armourer) не находят её на русской подписи", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Trade (Voidfarer)+10" } });
    expect(a.system.groupSkills.trade).toEqual([
      expect.objectContaining({ specialty: "Космоход", specKey: "voidfarer" })
    ]);
  });

  it("«Warp, Daemons and Psykers» — одна специализация, запятая внутри имени", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Forbidden Lore (Warp, Daemons and Psykers)" } });
    expect(a.system.groupSkills.forbiddenLore.map(e => e.specialty))
      .toEqual(["Варп, Демоны и Псайкеры"]);
  });

  it("«(War, любое 1)» даёт названную специализацию и один свободный слот", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Common Lore (War, любое 1) +10" } });
    const arr = a.system.groupSkills.commonLore;
    expect(arr.map(e => e.specialty)).toEqual(["Война", "— выбери —"]);
    expect(arr.find(e => e.wildSlot)).toMatchObject({ rank: "trained", grantedRank: "trained" });
  });

  it("повторный прогон Мастера не удваивает свободные слоты", async () => {
    const a = actor();
    const src = { race: { skills: "Common Lore (любое 2)" } };
    await grantCreationSkills(a, src);
    await grantCreationSkills(a, src);
    expect(a.system.groupSkills.commonLore.filter(e => e.wildSlot)).toHaveLength(2);
  });

  it("выбранная игроком специализация переживает повторный прогон", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Common Lore (любое 1)" } });
    a.system.groupSkills.commonLore[0].specialty = "Империум";
    a.system.groupSkills.commonLore[0].wild = false;
    await grantCreationSkills(a, { race: { skills: "Common Lore (любое 1)" } });
    expect(a.system.groupSkills.commonLore.map(e => e.specialty)).toEqual(["Империум"]);
  });

  it("нераспознанная запись не теряется молча — ГМ получает предупреждение", async () => {
    const a = actor();
    await grantCreationSkills(a, { race: { skills: "Ловля бабочек" } });
    expect(captured.warnings.join(" ")).toContain("Ловля бабочек");
  });

  it("«или» спрашивает игрока и выдаёт только выбранное", async () => {
    const a = actor();
    const done = grantCreationSkills(a, { arch: { skills: "Awareness или Dodge" } });
    await tick();
    answerDialog(["Dodge"]);
    await done;
    expect(a.system.skills.dodge?.grantedRank).toBe("knows");
    expect(a.system.skills.awareness).toBeUndefined();
  });

  it("выбор внутри скобок — одна специализация из трёх, а не все три", async () => {
    const a = actor();
    const done = grantCreationSkills(a, { arch: { skills: "For. Lore (Archeotech/Xenos/Warp)" } });
    await tick();
    expect(captured.dialog.content).toContain("Ксеносы");
    answerDialog(["For. Lore (Xenos)"]);
    await done;
    expect(a.system.groupSkills.forbiddenLore.map(e => e.specialty)).toEqual(["Ксеносы"]);
  });
});

describe("резолв выбора мастера", () => {
  it("Прошлое Иннари подмешивает бывшую расу", () => {
    const { past, pastKey } = resolveCreation({ raceKey: "ynnari", ynnariPast: "azuriane" });
    expect(pastKey).toBe("azuriane");
    expect(past?.chars).toBeTruthy();
  });

  it("Прошлое чужой расы игнорируется", () => {
    expect(resolveCreation({ raceKey: "human", ynnariPast: "azuriane" }).past).toBeNull();
  });
});

describe("база характеристик до броска", () => {
  it("складывает расу и бонус архетипа", () => {
    const { race, arch, sub } = resolveCreation({ raceKey: "human", archKey: "renegade" });
    const sum = creationCharSum({ race, arch, sub });
    expect(sum.bs).toBe(30);   // 25 у Человека + 5 Ренегата
    expect(sum.ws).toBe(27);
  });
});

describe("rollFormulaAdvantage: бросок «с Преимуществом» (wdbc-0tzr)", () => {
  it("N бросков — оставляет больший итог, отброшенные видны в чате", async () => {
    captured.dice = [3, 4]; // «19+1d5»: 19+3=22, 19+4=23 — второй больше
    const v = await rollFormulaAdvantage({}, "19+1d5", 2, "Стартовое Бесчестие");
    expect(v).toBe(23);
    expect(captured.rolls).toEqual(["19+1d5", "19+1d5"]);
    expect(captured.chat).toHaveLength(1);
    expect(captured.chat[0].flavor).toContain("Преимущество ×2");
    expect(captured.chat[0].flavor).toContain("отброшено: 22");
  });

  it("n≤1 ведёт себя как обычный одиночный бросок", async () => {
    captured.nextRoll = 21;
    const v = await rollFormulaAdvantage({}, "19+1d5", 1, "Стартовое Бесчестие");
    expect(v).toBe(21);
    expect(captured.rolls).toHaveLength(1);
  });

  it("пустая формула — 0, без обращения к Roll", async () => {
    expect(await rollFormulaAdvantage({}, "", 3, "x")).toBe(0);
    expect(captured.rolls).toHaveLength(0);
  });
});

// Эльданар объявляет charRollAdvantage:{char:"inf",rolls:3} на реальном паке
// (packs-src/races/Субрасы/Eldanar...json).
describe("Субраса с charRollAdvantage кидает Inf N раз (wdbc-0tzr, Эльданар)", () => {
  const eldanar = { charRollAdvantage: { char: "inf", rolls: 3 } };

  it("кидает формулу трижды и берёт лучший итог", async () => {
    captured.dice = [1, 3, 2];
    expect(await rollFormulaForChar({}, "1d5", "inf", eldanar, "x")).toBe(3);
    expect(captured.rolls).toEqual(["1d5", "1d5", "1d5"]);
  });

  it("другая характеристика или субраса без преимущества — один бросок", async () => {
    captured.dice = [4, 2];
    expect(await rollFormulaForChar({}, "1d5", "ws", eldanar, "x")).toBe(4);
    expect(await rollFormulaForChar({}, "1d5", "inf", null, "x")).toBe(2);
    expect(captured.rolls).toHaveLength(2);
  });
});
