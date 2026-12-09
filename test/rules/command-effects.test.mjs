// test/rules/command-effects.test.mjs
//
// Бонусы Команд в бросках подчинённых (глава «Командование», wdbc-x1nz.2).
// Раньше Команды жили только карточкой в чате — игрок прибавлял «+6» сам.

import { describe, it, expect } from "vitest";
import { commandRulesFor, shortCommandEligible, matchesGeneralKind,
         braveryActive, moraleCommandActive, detailSpentOf, commandEffectNode,
         syncAssaultBonus, volleySuppressionMod, trainingSuccessCap,
         effectivePresence } from "../../module/rules/command-effects.mjs";
import { DETAIL_COMMANDS } from "../../module/constants/squad.mjs";

const soldier = (over = {}) => ({
  uuid: "Actor.s", type: "character",
  system: { characteristics: { wp: { total: 30 }, per: { bonus: 4 } }, conditions: {}, ...over }
});

const node = (over = {}) => ({
  label: "Отряд «Копьё»",
  presence: { active: false, benefit: "extreme" },
  presenceWp: 50,
  short: { active: false },
  detail: { active: false, picks: [] },
  ...over
});

const bonusOf = rules => rules.filter(r => r.effects[0].kind === "rollBonus")
  .reduce((s, r) => s + r.effects[0].value, 0);

const ATTACK = { kind: "attack", isMelee: false };
const DODGE  = { kind: "skill", skill: "dodge", char: "ag" };
const MORALE = { kind: "skill", char: "wp", morale: true };

describe("Короткие Команды: к каким тестам", () => {
  it("атака, навык, Мораль — да; соц. навык, психосила, голые T/W — нет", () => {
    expect(shortCommandEligible(ATTACK)).toBe(true);
    expect(shortCommandEligible(DODGE)).toBe(true);
    expect(shortCommandEligible(MORALE)).toBe(true);
    expect(shortCommandEligible({ kind: "skill", skill: "charm", char: "fel" })).toBe(false);
    expect(shortCommandEligible({ kind: "power" })).toBe(false);
    expect(shortCommandEligible({ kind: "skill", char: "t" })).toBe(false);
    expect(shortCommandEligible({ kind: "skill", char: "wp" })).toBe(false);
    expect(shortCommandEligible({ kind: "skill", char: "t", poisonTest: true })).toBe(false);
    // Бросок Запугивания атакующего несёт morale:true, но тестом Морали не является.
    expect(shortCommandEligible({ kind: "skill", skill: "intimidate", char: "wp", morale: true })).toBe(false);
  });

  it("Общая Команда — только выбранный вид тестов", () => {
    expect(matchesGeneralKind("evasion", DODGE)).toBe(true);
    expect(matchesGeneralKind("evasion", ATTACK)).toBe(false);
    expect(matchesGeneralKind("skill:awareness", { kind: "skill", skill: "awareness" })).toBe(true);
    expect(matchesGeneralKind("terrain", { kind: "skill", char: "ag", terrain: true })).toBe(true);
  });
});

describe("commandRulesFor", () => {
  it("Воодушевление: +Успехи ко всем подходящим тестам", () => {
    const n = node({ short: { active: true, key: "inspire", successes: 4 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], ATTACK))).toBe(4);
    expect(bonusOf(commandRulesFor(soldier(), [n], { kind: "power" }))).toBe(0);
  });

  it("Общая: ×3 на свой вид, Личная: ×5 только получателю", () => {
    const gen = node({ short: { active: true, key: "general", successes: 2, testKind: "evasion" } });
    expect(bonusOf(commandRulesFor(soldier(), [gen], DODGE))).toBe(6);
    expect(bonusOf(commandRulesFor(soldier(), [gen], ATTACK))).toBe(0);
    const pers = node({ short: { active: true, key: "personal", successes: 2, recipientUuid: "Actor.s" } });
    expect(bonusOf(commandRulesFor(soldier(), [pers], ATTACK))).toBe(10);
    expect(bonusOf(commandRulesFor({ ...soldier(), uuid: "Actor.x" }, [pers], ATTACK))).toBe(0);
  });

  it("Фантазм Поле (core стр. 223): +1 Успех к эффекту полученной Команды, к неотданной — ничего", () => {
    const n = node({ short: { active: true, key: "inspire", successes: 2 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], ATTACK, { extraSuccesses: 1 }))).toBe(3);
    const none = node({ short: { active: true, key: "inspire", successes: 0 } });
    expect(bonusOf(commandRulesFor(soldier(), [none], ATTACK, { extraSuccesses: 1 }))).toBe(0);
  });

  it("несколько Коротких Команд не складываются — берётся наибольшая", () => {
    const a = node({ short: { active: true, key: "inspire", successes: 3 } });
    const b = node({ label: "Сержант", short: { active: true, key: "inspire", successes: 5 } });
    const rules = commandRulesFor(soldier(), [a, b], ATTACK);
    expect(bonusOf(rules)).toBe(5);
    expect(rules[0].label).toContain("Сержант");
  });

  it("Воля Командира: разница W к тесту Морали, только если выше своей", () => {
    const n = node({ presence: { active: true, benefit: "morale" }, presenceWp: 50 });
    expect(bonusOf(commandRulesFor(soldier(), [n], MORALE))).toBe(20);
    expect(bonusOf(commandRulesFor(soldier(), [{ ...n, presenceWp: 20 }], MORALE))).toBe(0);
    expect(bonusOf(commandRulesFor(soldier(), [n], ATTACK))).toBe(0);
  });

  it("Укрепление Морали ×5 и Воля Командира складываются (Присутствие — не Короткая Команда)", () => {
    const n = node({ presence: { active: true, benefit: "morale" }, presenceWp: 40,
                     short: { active: true, key: "morale", successes: 2 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], MORALE))).toBe(20);
  });

  it("Храбрость — переброс Морали, Прикрытие — вложенные Успехи ×3 к Избеганию", () => {
    const n = node({ detail: { active: true, picks: ["bravery", "cover"], coverSuccesses: 4 } });
    const moraleRules = commandRulesFor(soldier(), [n], MORALE);
    expect(moraleRules.some(r => r.effects[0].kind === "rollMode")).toBe(true);
    expect(bonusOf(commandRulesFor(soldier(), [n], DODGE))).toBe(12);
    expect(braveryActive(soldier(), [n])).toBe(true);
  });

  it("проваливший Мораль слышит только «Укрепление Морали» и «Храбрость»", () => {
    const inspire = node({ moraleLost: true, short: { active: true, key: "inspire", successes: 4 } });
    expect(commandRulesFor(soldier(), [inspire], ATTACK)).toEqual([]);
    const morale = node({ moraleLost: true, short: { active: true, key: "morale", successes: 2 },
                          detail: { active: true, picks: ["bravery", "cover"], coverSuccesses: 3 } });
    expect(bonusOf(commandRulesFor(soldier(), [morale], MORALE))).toBe(10);
    expect(bonusOf(commandRulesFor(soldier(), [morale], DODGE))).toBe(0);
    expect(braveryActive(soldier(), [morale])).toBe(true);
    expect(moraleCommandActive(soldier(), [morale])).toBe(true);
    // Метка на самом акторе (проваленный Страх/Подавление) — то же самое.
    expect(commandRulesFor(soldier(), [node({ short: { active: true, key: "inspire", successes: 4 } })],
      ATTACK, { commandLost: true })).toEqual([]);
  });

  it("Оглохший и Орда Коротких Команд не получают; сверх F.b×2 — тоже", () => {
    const n = node({ short: { active: true, key: "inspire", successes: 4 } });
    expect(commandRulesFor(soldier({ conditions: { deafened: true } }), [n], ATTACK)).toEqual([]);
    expect(commandRulesFor({ ...soldier(), type: "horde" }, [n], ATTACK)).toEqual([]);
    expect(commandRulesFor(soldier(), [{ ...n, overCapacity: true }], ATTACK)).toEqual([]);
  });

  it("не больше ½ P.b командиров: при P.b 2 — один, сильнейший", () => {
    const a = node({ short: { active: true, key: "general", successes: 5, testKind: "evasion" } });
    const b = node({ label: "Сержант", short: { active: true, key: "inspire", successes: 2 } });
    const dull = soldier({ characteristics: { wp: { total: 30 }, per: { bonus: 2 } } });
    // Остаётся только a (5 Успехов) — его Общая на атаку не действует.
    expect(bonusOf(commandRulesFor(dull, [a, b], ATTACK))).toBe(0);
    expect(bonusOf(commandRulesFor(soldier(), [a, b], ATTACK))).toBe(2);
  });
});

describe("detailSpentOf", () => {
  it("Прикрытие стоит вложенные Успехи, не меньше 3", () => {
    expect(detailSpentOf({ picks: ["bravery", "cover"], coverSuccesses: 5 }, DETAIL_COMMANDS)).toBe(6);
    expect(detailSpentOf({ picks: ["cover"], coverSuccesses: 0 }, DETAIL_COMMANDS)).toBe(3);
  });
});

describe("остатки главы: Натиск, Залп, Дрессировка, эффект узла", () => {
  it("Синхронный Натиск: +10 за соратника в контакте", () => {
    expect(syncAssaultBonus(2)).toBe(20);
    expect(syncAssaultBonus(0)).toBe(0);
  });

  it("Залповый Огонь: Подавление +20 от трёх стрелков, −5 за каждые следующие три", () => {
    expect(volleySuppressionMod(2)).toBe(null);
    expect(volleySuppressionMod(3)).toBe(20);
    expect(volleySuppressionMod(6)).toBe(15);
    expect(volleySuppressionMod(9)).toBe(10);
  });

  it("Дрессировка: лимит 2 + продвижения Awareness и Survival (пример книги: +10 и +30 → 6)", () => {
    expect(trainingSuccessCap(10, 30)).toBe(6);
    expect(trainingSuccessCap(-20, 0)).toBe(2);
  });

  it("эффект Детальной Команды доходит до слышащего; «Храбрость» — и до проваливших Мораль", () => {
    const n = node({ detail: { active: true, picks: ["volley", "bravery"] } });
    expect(commandEffectNode(soldier(), [n], "volley")).toBe(n);
    expect(commandEffectNode(soldier(), [{ ...n, moraleLost: true }], "volley")).toBe(null);
    expect(commandEffectNode(soldier(), [{ ...n, moraleLost: true }], "bravery")).toBeTruthy();
    const p = node({ presence: { active: true, benefit: "focus" } });
    expect(commandEffectNode(soldier(), [p], "presence:focus")).toBe(p);
    expect(commandEffectNode({ ...soldier(), type: "horde" }, [p], "presence:focus")).toBe(null);
  });
});

// Pack Consciousness / Сознание Стаи (Йигори, сверка главы I): «сработавшиеся
// друг с другом Йигори удваивают любые бонусы от Командования и всегда
// получают все три эффекта Командного Присутствия, даже без наличия Командира
// (используя наибольшее значение W среди членов стаи вместо W Командира)».
// Узел-стаю помечает combat/command-state.mjs (node.pack) — здесь чистая часть.
describe("стая Йигори (node.pack)", () => {
  const pack = (over = {}) => node({ pack: { wp: 45 }, presenceWp: null, ...over });

  it("Короткая Команда вдвое: Воодушевление 4 → +8", () => {
    const n = pack({ short: { active: true, key: "inspire", successes: 4 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], ATTACK))).toBe(8);
  });

  it("«Прикрытие» вдвое: 3 Успеха → +18 к Избеганию", () => {
    const n = pack({ detail: { active: true, picks: ["cover"], coverSuccesses: 3 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], DODGE))).toBe(18);
  });

  it("Воля Командира без отданного Присутствия и без Командира: W наибольшая в стае", () => {
    const n = pack(); // presence.active:false, presenceWp:null
    const rules = commandRulesFor(soldier(), [n], MORALE);
    expect(rules.find(r => r.id === "command.presenceWill")?.effects[0].value).toBe(15); // 45 − 30
  });

  it("Концентрация огня и Экстр. урон — эффекты Присутствия есть всегда", () => {
    const n = pack();
    expect(commandEffectNode(soldier(), [n], "presence:focus")).toBe(n);
    expect(commandEffectNode(soldier(), [n], "presence:extreme")).toBe(n);
  });

  it("без стаи — как было: Присутствие не отдано, эффектов нет", () => {
    const n = node({ short: { active: true, key: "inspire", successes: 4 } });
    expect(bonusOf(commandRulesFor(soldier(), [n], ATTACK))).toBe(4);
    expect(commandEffectNode(soldier(), [n], "presence:focus")).toBe(null);
  });

  it("Оглох — до бойца стаи тоже ничего не доходит", () => {
    const n = pack();
    expect(commandEffectNode(soldier({ conditions: { deafened: true } }), [n], "presence:focus")).toBe(null);
  });
});

// War Chant / Боевая Песнь (Лидер, Талант главы 3): «раздаёт все 3 эффекта
// Командного Присутствия всем подчинённым, что слышат песнь (макс. W.b×2, W.b×20
// с Air of Authority)». Узел помечает combat/command-state.mjs::commandNodesFor
// (node.chant = {wp, cap, over}: W певца, лимит, этот боец сверх лимита) — здесь
// чистая часть. От стаи отличается тем, что бонусы Команд НЕ удваиваются.
describe("Боевая Песнь (node.chant)", () => {
  const chant = (over = {}, chantOver = {}) => node({ chant: { wp: 45, cap: 10, over: false, ...chantOver }, presenceWp: null, ...over });

  it("effectivePresence: все три эффекта и наибольшая W, пока боец в лимите", () => {
    const p = effectivePresence(chant());
    expect(p.active).toBe(true);
    expect(p.benefits).toEqual(["extreme", "focus", "morale"]);
    expect(p.wp).toBe(45);
  });

  it("effectivePresence: W — большая из W командира узла и W певца", () => {
    expect(effectivePresence(chant({ presenceWp: 60 })).wp).toBe(60);
    expect(effectivePresence(chant({ presenceWp: 30 })).wp).toBe(45);
  });

  it("сверх лимита W.b×2 — песня не доходит, остаётся обычное Присутствие узла", () => {
    const p = effectivePresence(chant({ presence: { active: true, benefit: "morale" }, presenceWp: 50 }, { over: true }));
    expect(p).toEqual({ active: true, benefits: ["morale"], wp: 50 });
    expect(effectivePresence(chant({}, { over: true })).active).toBe(false);
  });

  it("Концентрация огня и Экстр. урон — эффекты Присутствия есть, хотя Командир ничего не выбирал", () => {
    const n = chant();
    expect(commandEffectNode(soldier(), [n], "presence:focus")).toBe(n);
    expect(commandEffectNode(soldier(), [n], "presence:extreme")).toBe(n);
    expect(commandEffectNode(soldier(), [n], "presence:morale")).toBe(n);
  });

  it("Воля певца идёт к тесту Морали: W 45 против своей 30 → +15", () => {
    const rules = commandRulesFor(soldier(), [chant()], MORALE);
    expect(rules.find(r => r.id === "command.presenceWill")?.effects[0].value).toBe(15);
  });

  it("бонусы Короткой Команды и Прикрытия НЕ удваиваются (в отличие от стаи Йигори)", () => {
    const s = chant({ short: { active: true, key: "inspire", successes: 4 } });
    expect(bonusOf(commandRulesFor(soldier(), [s], ATTACK))).toBe(4);
    const c = chant({ detail: { active: true, picks: ["cover"], coverSuccesses: 3 } });
    expect(bonusOf(commandRulesFor(soldier(), [c], DODGE))).toBe(9);
  });

  it("сверх лимита — эффектов Присутствия нет", () => {
    const n = chant({}, { over: true });
    expect(commandEffectNode(soldier(), [n], "presence:focus")).toBe(null);
    expect(commandRulesFor(soldier(), [n], MORALE).some(r => r.id === "command.presenceWill")).toBe(false);
  });

  it("лимит F.b×2 самого командования сильнее песни: overCapacity — ничего не доходит", () => {
    const n = chant({ overCapacity: true });
    expect(commandEffectNode(soldier(), [n], "presence:focus")).toBe(null);
    expect(commandRulesFor(soldier(), [n], MORALE)).toEqual([]);
  });

  it("Оглох — песню не слышит", () => {
    expect(commandEffectNode(soldier({ conditions: { deafened: true } }), [chant()], "presence:focus")).toBe(null);
  });

  it("Орда получает от песни только эффекты 1 и 3 (как от обычного Присутствия)", () => {
    const horde = { ...soldier(), type: "horde" };
    expect(commandEffectNode(horde, [chant()], "presence:focus")).toBe(null);
    expect(commandEffectNode(horde, [chant()], "presence:extreme")).toBeTruthy();
  });
});

// Доктрина Императив (task-c2d9, стр. 147): машинный слуга под активным Присутствием
// Архимагоса — все три эффекта Присутствия и Прикрытие «с 1 Успехом» (+3 Избеганию).
import { doctrinaReaches } from "../../module/rules/archmagos-talents.mjs";
describe("Доктрина Императив (node.doctrina)", () => {
  const doc = (over = {}) => node({ doctrina: true, presence: { active: true, benefit: "extreme" }, ...over });
  it("все три эффекта Присутствия, пока Присутствие активно", () => {
    expect(effectivePresence(doc()).benefits).toHaveLength(3);
    expect(effectivePresence(doc({ presence: { active: false, benefit: "extreme" } })).benefits).toEqual(["extreme"]);
  });
  it("Прикрытие +3 на Избегание; Детальное Прикрытие больше — берётся оно", () => {
    expect(bonusOf(commandRulesFor(soldier(), [doc()], DODGE))).toBe(3);
    expect(bonusOf(commandRulesFor(soldier(), [doc()], ATTACK))).toBe(0);
    expect(bonusOf(commandRulesFor(soldier(), [doc({ presence: { active: false } })], DODGE))).toBe(0);
    expect(bonusOf(commandRulesFor(soldier(), [doc({ detail: { active: true, picks: ["cover"], coverSuccesses: 4 } })], DODGE))).toBe(12);
  });
  it("доходит только машинному слуге Архимагоса с Доктриной", () => {
    const arch = { items: [{ type: "trait", name: "Doctrina Imperative / Доктрина Императив" }] };
    const servitor = { items: [{ type: "trait", name: "Machine (2) / Машина (2)" }] };
    expect(doctrinaReaches(arch, servitor)).toBe(true);
    expect(doctrinaReaches(arch, { items: [] })).toBe(false);
    expect(doctrinaReaches({ items: [] }, servitor)).toBe(false);
  });
});
