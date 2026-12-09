import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured } from "../support/foundry-stub.mjs";
import {
  rollAddictionTest,
  applyEffectExtras,
  applyDrug,
  triggerAfterEffect,
  deactivateDrugEffect,
  removeDrugAddiction,
  activateDrugListeners,
  LORD_OF_SLOTH_CAPABILITY
} from "../../module/sheets/tabs/drugs.mjs";
import { computeWoundHealing } from "../../module/sheets/tabs/wounds.mjs";
import { packDocuments } from "../support/pack-docs.mjs";

function drug({ id = "drug-1", name = "Пыльца", system = null } = {}) {
  const updates = [];
  const item = {
    id,
    name,
    type: "drug",
    updates,
    system: system ?? { addiction: { hasAddiction: true, isAddicted: false } },
    update: async data => {
      updates.push(data);
      for (const [path, value] of Object.entries(data)) {
        const parts = path.split(".");
        let target = item;
        for (const part of parts.slice(0, -1)) {
          target[part] ??= {};
          target = target[part];
        }
        target[parts.at(-1)] = value;
      }
      return data;
    },
    toObject: () => ({ _id: id, name: item.name, type: item.type, system: structuredClone(item.system) })
  };
  return item;
}

/** Предмет-Дар с записью Конструктора «Возможность» — как он лежит в паке (см. test/rules/ability-by-key.test.mjs). */
function capabilityItem(key, { id = "gift-1", name = "Дар" } = {}) {
  return {
    id, name, type: "mutation", system: {},
    flags: { "warhammer-dbc": { mechanics: [{
      id: "grp1", operator: "AND",
      entries: [{ id: "e1", kind: "capability", capabilityKey: key, when: { negate: false, conditions: [] } }]
    }] } }
  };
}

/**
 * `addicted` — препараты, от которых актор уже зависим: зависимость хранится
 * флагом АКТОРА drugWithdrawal (task-9717), а не полем предмета.
 */
function actor({ items = [], fatigue = 0, t = 40, wp = 35, addicted = [] } = {}) {
  const updates = [];
  const list = [...items];
  list.get = id => list.find(i => i.id === id) ?? null;
  const flags = { "warhammer-dbc": { drugWithdrawal: Object.fromEntries(addicted.map(i =>
    [i.name, { addicted: true, name: i.name, addiction: {}, lastDose: null, doneTo: 0, tested: 0 }])) } };
  const a = {
    name: "Подставной",
    updates,
    items: list,
    flags,
    getFlag: (_s, k) => a.flags["warhammer-dbc"][k],
    setFlag: async (_s, k, v) => { a.flags["warhammer-dbc"][k] = foundry.utils.mergeObject(a.flags["warhammer-dbc"][k] ?? {}, v, { inplace: false }); },
    system: {
      fatigue: { value: fatigue },
      conditions: {},
      wounds: { value: 5, max: 10, critical: 0 },
      characteristics: {
        t: { total: t, bonus: Math.floor(t / 10) },
        wp: { total: wp, bonus: Math.floor(wp / 10) },
        int: { total: 40, value: 40, bonus: 4 }
      },
      corruptionBonus: 0
    },
    update: async data => {
      updates.push(data);
      for (const [path, value] of Object.entries(data)) {
        const parts = path.split(".");
        let target = a;
        for (const part of parts.slice(0, -1)) {
          target[part] ??= {};
          target = target[part];
        }
        target[parts.at(-1)] = value;
      }
      return data;
    }
  };
  return a;
}

beforeEach(resetCaptured);

beforeEach(() => {
  game.time = { worldTime: 123 };
  Item.create = async (data, options = {}) => {
    captured.created.push({ data, parent: options.parent });
    return data;
  };
});

describe("drug addiction test", () => {
  it("провал ставит зависимость флагом АКТОРА (предмет не трогается) и состояние на актора", async () => {
    const item = drug();
    const a = actor({ items: [item], fatigue: 1, t: 40 });
    captured.nextRoll = 50;

    await rollAddictionTest(a, item, "wp", 0);

    expect(item.updates).toEqual([]);
    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toMatchObject({ addicted: true, name: "Пыльца", lastDose: 123 });
    expect(a.updates[0]).toEqual({ "system.conditions.addicted": true });
    expect(captured.chat[0].content).toContain("<label>Порог</label><b>25</b>");
    expect(captured.chat[0].content).toContain("Персонаж стал зависим");
  });

  it("успех снимает общее состояние, если других зависимостей нет", async () => {
    const item = drug();
    const a = actor({ items: [item], t: 40, addicted: [item] });
    captured.nextRoll = 20;

    await rollAddictionTest(a, item, "t", 0);

    expect(item.updates).toEqual([]);
    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toBeNull();
    expect(a.updates[0]).toEqual({ "system.conditions.addicted": false });
    expect(captured.chat[0].content).toContain("Зависимость преодолена");
  });

  it("успех не снимает общее состояние, если есть другая активная зависимость", async () => {
    const item = drug({ id: "drug-1" });
    const other = drug({ id: "drug-2", name: "Другой" });
    const a = actor({ items: [item, other], t: 40, addicted: [item, other] });
    captured.nextRoll = 20;

    await rollAddictionTest(a, item, "t", 0);

    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toBeNull();
    expect(a.flags["warhammer-dbc"].drugWithdrawal["Другой"]).toMatchObject({ addicted: true });
    expect(a.updates).toEqual([]);
  });

  // task-9717: колет ДРУГОЙ персонаж — зависимость пишется получателю, а не в предмет колющего.
  it("доза от другого персонажа: зависимость ложится на получателя, предмет колющего не меняется", async () => {
    const medicsItem = drug({ id: "medic-drug" });
    const patient = actor({ items: [], t: 40 });
    captured.nextRoll = 99;

    await rollAddictionTest(patient, medicsItem, "t", 0);

    expect(medicsItem.updates).toEqual([]);
    expect(patient.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toMatchObject({ addicted: true });
  });

  it("зависимость переживает удаление препарата: срыв работает без предмета на листе", async () => {
    const item = drug();
    const a = actor({ items: [], t: 40, addicted: [item] });
    captured.nextRoll = 20;

    await rollAddictionTest(a, item, "t", 0);

    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toBeNull();
    expect(captured.chat[0].content).toContain("Зависимость преодолена");
  });

  it("имя препарата в заголовке карточки экранируется (postTestCard вставляет title как есть)", async () => {
    const item = drug({ name: "<b>X</b>" });
    const a = actor({ items: [item], t: 40 });
    captured.nextRoll = 20;

    await rollAddictionTest(a, item, "t", 0);

    expect(captured.chat[0].content).not.toContain("<b>X</b>");
    expect(captured.chat[0].content).toContain("&lt;b&gt;X&lt;/b&gt;");
  });
});

describe("Lord of Sloth / Владыка Праздности (gift.slaanesh.lordOfSloth) — иммунитет к зависимости от наркотиков (wdbc-1rno)", () => {
  it("провальный бросок не ставит зависимость носителю Дара", async () => {
    const item = drug();
    const gift = capabilityItem(LORD_OF_SLOTH_CAPABILITY);
    const a = actor({ items: [item, gift], t: 40 });
    captured.nextRoll = 99; // худший возможный бросок — тест не должен даже дойти до него

    await rollAddictionTest(a, item, "t", 0);

    expect(item.updates).toEqual([]);
    expect(a.updates).toEqual([]);
    expect(captured.chat[0].content).toContain("Владыка Праздности");
    expect(captured.chat[0].content).toContain("Зависимость невозможна");
  });

  it("без Дара тот же провальный бросок ставит зависимость как обычно (регресс)", async () => {
    const item = drug();
    const a = actor({ items: [item], t: 40 });
    captured.nextRoll = 99;

    await rollAddictionTest(a, item, "t", 0);

    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toMatchObject({ addicted: true });
    expect(a.updates[0]).toEqual({ "system.conditions.addicted": true });
  });

  it("носитель Дара с уже стоящей (по ошибке/наследству) зависимостью — тест всё равно не идёт, флаг не трогается", async () => {
    const item = drug();
    const gift = capabilityItem(LORD_OF_SLOTH_CAPABILITY);
    const a = actor({ items: [item, gift], t: 40, addicted: [item] });
    const before = structuredClone(a.flags["warhammer-dbc"].drugWithdrawal);
    captured.nextRoll = 1; // лучший возможный бросок — тоже не должен потребоваться

    await rollAddictionTest(a, item, "t", 0);

    expect(item.updates).toEqual([]);
    expect(a.updates).toEqual([]);
    expect(a.flags["warhammer-dbc"].drugWithdrawal).toEqual(before);
  });
});

describe("drug special effects", () => {
  it("computeWoundHealing сначала снимает критический урон, потом лечит Раны", () => {
    expect(computeWoundHealing({
      wounds: { value: 4, max: 10, critical: 3 }
    }, 5)).toEqual({
      "system.wounds.value": 6,
      "system.wounds.critical": 0
    });
  });

  it("applyEffectExtras собирает апдейты, строки чата и броски", async () => {
    const a = actor({ fatigue: 1, t: 40 });
    a.system.conditions = { haemorrhaging: true, haemorrhagingLevel: 3 };
    a.system.wounds = { value: 5, max: 10, critical: 0, firstAidUsed: true };
    captured.nextRoll = 2;

    const result = await applyEffectExtras(a, {
      removesHaemorrhagingLevels: 2,
      grantsFatigue: 1,
      healFormula: "1d5",
      woundDamage: "1d5"
    });

    expect(result.updates).toMatchObject({
      "system.conditions.haemorrhagingLevel": 1,
      "system.conditions.haemorrhaging": true,
      "system.wounds.value": 3,
      "system.wounds.critical": 0,
      "system.wounds.firstAidUsed": false
    });
    // wdbc-x1nz.2.95: доп. Усталость — дельтой, а не записью fatigue.value:
    // вызывающий складывает её с остальными изменениями Усталости препарата
    // и пишет одним патчем через порог обморока.
    expect(result.updates).not.toHaveProperty("system.fatigue.value");
    expect(result.fatigueDelta).toBe(1);
    expect(result.rolls).toHaveLength(2);
    expect(result.lines.join("\n")).toContain("Обескровливания");
  });
});

describe("applyDrug", () => {
  it("самоприменение расходует дозу, активирует эффект, применяет спецэффекты и пишет чат", async () => {
    const item = drug({ system: {
      quantity: 2,
      drugCategory: "medicine",
      deliveryMethod: "injection",
      duration: "1d5",
      effect: "Бодрит",
      statMods: { t: 5 },
      specialEffects: {
        removesBleedingLevels: 1,
        grantsCondition: "stunned",
        grantsConditionLevel: 1
      },
      activeEffect: {}
    } });
    const a = actor({ items: [item] });
    a.system.conditions = { bleeding: true, bleedingLevel: 2, stunned: false };
    captured.nextRoll = 3;

    await applyDrug(a, item);

    expect(item.updates[0]).toMatchObject({
      "system.quantity": 1,
      "system.activeEffect.isActive": true,
      "system.activeEffect.appliedAt": 123,
      "system.activeEffect.roundsRemaining": 3
    });
    expect(a.updates[0]).toMatchObject({
      "system.conditions.bleedingLevel": 1,
      "system.conditions.bleeding": true,
      "system.conditions.stunned": true
    });
    expect(captured.chat[0].content).toContain("Длительность");
    expect(captured.chat[0].content).toContain("Осталось: 1");
  });

  it("применение на цель расходует дозу владельца и создаёт активную копию при длящемся эффекте", async () => {
    const item = drug({ system: {
      quantity: 1,
      drugCategory: "narcotic",
      duration: "1d5",
      statMods: { s: 10 },
      specialEffects: {},
      activeEffect: {}
    } });
    const owner = actor({ items: [item] });
    owner.name = "Медик";
    const target = actor();
    target.name = "Цель";
    captured.nextRoll = 4;

    await applyDrug(owner, item, target);

    expect(item.updates[0]).toEqual({ "system.quantity": 0 });
    expect(captured.created).toHaveLength(1);
    expect(captured.created[0].parent).toBe(target);
    expect(captured.created[0].data.system).toMatchObject({
      quantity: 0,
      activeEffect: {
        isActive: true,
        isAfterEffect: false,
        appliedAt: 123,
        roundsRemaining: 4
      }
    });
    expect(captured.chat[0].content).toContain("Медик");
    expect(captured.chat[0].content).toContain("Цель");
  });

  // Warp-Touched / Затронутый Варпом, субмутация 10 (wdbc-1rno.26): медикамент,
  // вылечивший Раны, вколол ДРУГОЙ — это «лечение не от себя».
  describe("Недоверие к Лечению (Затронутый Варпом, 10)", () => {
    const healer = () => drug({ system: {
      quantity: 2, drugCategory: "medicine", specialEffects: { removesWounds: 3 }, activeEffect: {}
    } });
    const withFlags = a => {
      const flags = {};
      a.getFlag = (ns, k) => flags[`${ns}.${k}`];
      a.setFlag = async (ns, k, v) => { flags[`${ns}.${k}`] = v; };
      return a;
    };

    it("вколол другой — метка на час и строка в карточке", async () => {
      const item = healer();
      const owner = withFlags(actor({ items: [item] }));
      const target = withFlags(actor({ items: [capabilityItem("mutation.warpTouched.healMistrust")] }));
      await applyDrug(owner, item, target);
      expect(target.system.wounds.value).toBe(8);
      expect(target.getFlag("warhammer-dbc", "healMistrustUntil")).toBe(123 + 3600);
      expect(captured.chat[0].content).toContain("Недоверие к Лечению");
    });

    it("вколол себе — метки нет", async () => {
      const item = healer();
      const self = withFlags(actor({ items: [item, capabilityItem("mutation.warpTouched.healMistrust")] }));
      await applyDrug(self, item);
      expect(self.system.wounds.value).toBe(8);
      expect(self.getFlag("warhammer-dbc", "healMistrustUntil")).toBeUndefined();
    });

    it("препарат другого без лечения Ран — метки нет", async () => {
      const item = drug({ system: { quantity: 2, drugCategory: "narcotic", specialEffects: {}, activeEffect: {} } });
      const owner = withFlags(actor({ items: [item] }));
      const target = withFlags(actor({ items: [capabilityItem("mutation.warpTouched.healMistrust")] }));
      await applyDrug(owner, item, target);
      expect(target.getFlag("warhammer-dbc", "healMistrustUntil")).toBeUndefined();
    });
  });

  it("не применяет препарат с нулевым запасом", async () => {
    const item = drug({ system: { quantity: 0, specialEffects: {}, activeEffect: {} } });
    const a = actor({ items: [item] });

    await applyDrug(a, item);

    expect(item.updates).toEqual([]);
    expect(a.updates).toEqual([]);
    expect(captured.chat).toEqual([]);
  });

  // wdbc-fejd: эти ветки идут через единую точку conditionAdjustFields/
  // conditionApplyFields/conditionRemoveFields вместо ручной сборки пары
  // «флаг+счётчик» — тесты фиксируют НАБЛЮДАЕМЫЙ результат (что видит игрок
  // на листе), а не то, каким способом он посчитан.
  describe("removesCondition / grantsCondition / removesRadiation", () => {
    it("removesCondition с уровнем (Оглушение) снижает счётчик, снимает флаг на нуле", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        removesCondition: "stunned", removesConditionLevel: 5
      }, activeEffect: {} } });
      const a = actor({ items: [item] });
      a.system.conditions = { stunned: true, stunnedRounds: 2 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({
        "system.conditions.stunned": false, "system.conditions.stunnedRounds": 0
      });
    });

    it("removesCondition с уровнем — счётчик не уходит в 0, если снятого меньше остатка", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        removesCondition: "bleeding", removesConditionLevel: 1
      }, activeEffect: {} } });
      const a = actor({ items: [item] });
      a.system.conditions = { bleeding: true, bleedingLevel: 3 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({
        "system.conditions.bleeding": true, "system.conditions.bleedingLevel": 2
      });
    });

    it("removesCondition без счётчика (Отравление) — только флаг", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        removesCondition: "poisoned"
      }, activeEffect: {} } });
      const a = actor({ items: [item] });
      a.system.conditions = { poisoned: true };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({ "system.conditions.poisoned": false });
    });

    it("removesRadiation — флаг и уровень обнулены", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: { removesRadiation: true }, activeEffect: {} } });
      const a = actor({ items: [item] });
      a.system.conditions = { radiation: true, radiationLevel: 4 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({
        "system.conditions.radiation": false, "system.conditions.radiationLevel": 0
      });
    });

    it("grantsCondition с уровнем (Оглушение) — прибавляет к текущему счётчику", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        grantsCondition: "stunned", grantsConditionLevel: 2
      }, activeEffect: {} } });
      const a = actor({ items: [item] });
      a.system.conditions = { stunned: false, stunnedRounds: 1 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({
        "system.conditions.stunned": true, "system.conditions.stunnedRounds": 3
      });
    });

    it("grantsCondition без счётчика (Отравление) — только флаг", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: { grantsCondition: "poisoned" }, activeEffect: {} } });
      const a = actor({ items: [item] });

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({ "system.conditions.poisoned": true });
    });

    it("removesFatigueLevels — снимает и уровень Усталости, и реальный fatigue.value", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: { removesFatigueLevels: 2 }, activeEffect: {} } });
      const a = actor({ items: [item], fatigue: 5 });
      a.system.conditions = { fatigued: true, fatiguedLevel: 5 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({ "system.fatigue.value": 3 });
    });

    it("removesCondition:'fatigued' — снимает реальный fatigue.value (тег fatigued лишь зеркалит его)", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        removesCondition: "fatigued", removesConditionLevel: 2
      }, activeEffect: {} } });
      const a = actor({ items: [item], fatigue: 5 });
      a.system.conditions = { fatigued: true, fatiguedLevel: 5 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({ "system.fatigue.value": 3 });
    });

    it("grantsCondition:'fatigued' — поднимает реальный fatigue.value", async () => {
      const item = drug({ system: { quantity: 1, specialEffects: {
        grantsCondition: "fatigued", grantsConditionLevel: 2
      }, activeEffect: {} } });
      const a = actor({ items: [item], fatigue: 1 });
      a.system.conditions = { fatigued: true, fatiguedLevel: 1 };

      await applyDrug(a, item);

      expect(a.updates[0]).toMatchObject({ "system.fatigue.value": 3 });
    });
  });
});

describe("triggerAfterEffect", () => {
  it("не трогает препарат без пост-эффекта", async () => {
    const item = drug({ system: { hasAfterEffect: false, activeEffect: {} } });
    const a = actor({ items: [item] });

    await triggerAfterEffect(a, item);

    expect(item.updates).toEqual([]);
    expect(a.updates).toEqual([]);
    expect(captured.chat).toEqual([]);
  });

  it("активирует пост-эффект, применяет спецэффекты, урон в характеристику и пишет чат", async () => {
    const item = drug({ system: {
      hasAfterEffect: true,
      drugCategory: "poison",
      afterEffect: "Откат",
      afterEffectDice: "1d5",
      afterEffectStatMods: { wp: -5 },
      afterEffectCharDamage: { stat: "int", formula: "1d5" },
      afterEffectSpecial: {
        removesBleedingLevels: 1,
        removesWounds: 2,
        grantsCondition: "stunned",
        customEffect: "Побочный эффект"
      },
      activeEffect: { isActive: true, roundsRemaining: 1 }
    } });
    const a = actor({ items: [item] });
    a.system.conditions = { bleeding: true, bleedingLevel: 2, stunned: false };
    captured.nextRoll = 2;

    await triggerAfterEffect(a, item);

    expect(a.updates[0]).toMatchObject({
      "system.conditions.bleedingLevel": 1,
      "system.conditions.bleeding": true,
      "system.wounds.value": 7,
      "system.wounds.critical": 0,
      "system.conditions.stunned": true
    });
    expect(item.updates[0]).toMatchObject({
      "system.activeEffect.isActive": true,
      "system.activeEffect.isAfterEffect": true,
      "system.activeEffect.roundsRemaining": 0,
      // Урон в Характеристику — обычный урон (system.charLoss), не временная
      // правка пост-эффекта: он остаётся и после «Эффект завершён».
      "system.activeEffect.charDamageStat": "",
      "system.activeEffect.charDamageAmount": 0
    });
    expect(a.updates.some(u => u["system.charLoss.int"] === 2)).toBe(true);
    expect(captured.chat[0].content).toContain("Пост-эффект");
    expect(captured.chat[0].content).toContain("Модификаторы");
    expect(captured.chat[0].content).toContain("Урон в характеристику");
    expect(captured.chat[0].content).toContain("Побочный эффект");
    expect(captured.chat[0].rolls).toHaveLength(2);
  });
});

// Струп / Scab (Основная книга, стр. 284): «Пост-Эффект: Жидкость выходит из
// него в потоке рвоты, Оглушая персонажа на 1d10 Раундов. Если персонаж не имеет
// Покровительства Нургла, за каждый Ход Оглушения он получает 1 Порчи.»
// Решение владельца 26.10.2026: вместо «1d10 урона в T» — Оглушение на 1d10
// Раундов. Кубы пост-эффекта у препарата с Оглушением задают срок Оглушения.
// Порча по Ходам Оглушения идёт в бою сама (wdbc-777vf, test/combat/stun-taint.test.mjs),
// в карточке пост-эффекта остаётся напоминанием для игры вне боя.
describe("Струп: пост-эффект по книге", () => {
  const realScab = () => {
    const found = packDocuments("chemistry", "drug").find(({ doc }) => /Scab/.test(doc.name));
    expect(found).toBeTruthy();
    const system = structuredClone(found.doc.system);
    system.activeEffect = { isActive: true, roundsRemaining: 0 };
    return drug({ name: found.doc.name, system });
  };

  it("данные пака: кубы 1d10 Оглушению, урона в T нет, Порча — напоминанием в карточке", () => {
    const { system } = realScab();
    expect(system.afterEffectDice).toBe("1d10");
    expect(system.afterEffectSpecial.grantsCondition).toBe("stunned");
    expect(system.afterEffectCharDamage).toEqual({ stat: "", formula: "" });
    expect(system.afterEffect).toMatch(/Оглуш\S+ его на 1d10 Раундов/);
    expect(system.afterEffect).not.toMatch(/урон\S* в T/);
    expect(system.afterEffectSpecial.customEffect).toMatch(/Покровительств\S* Нургла/);
    expect(system.afterEffectSpecial.customEffect).toMatch(/1 Порч/);
  });

  it("пост-эффект: бросок 1d10 = срок Оглушения в Раундах, урона в T нет, один бросок", async () => {
    const item = realScab();
    const a = actor({ items: [item] });
    // Очередь кубов: второй бросок вместо переиспользованного взял бы 3, и карточка разошлась бы с Оглушением.
    captured.dice = [7, 3];
    await triggerAfterEffect(a, item);
    expect(a.updates[0]).toMatchObject({ "system.conditions.stunned": true, "system.conditions.stunnedRounds": 7 });
    expect(item.updates[0]).toMatchObject({ "system.activeEffect.charDamageStat": "", "system.activeEffect.charDamageAmount": 0 });
    expect(captured.chat[0].content).toContain("Порч");
    expect(captured.chat[0].content).toMatch(/<b[^>]*>7<\/b>/);
    expect(captured.chat[0].content).not.toMatch(/<b[^>]*>3<\/b>/);
    expect(captured.dice).toEqual([3]);          // взят ровно один кубик
    expect(captured.chat[0].rolls).toHaveLength(1);
  });

  it("Оглушение складывается с уже идущим (как уровни у других Состояний)", async () => {
    const item = realScab();
    const a = actor({ items: [item] });
    a.system.conditions = { stunned: true, stunnedRounds: 2 };
    captured.nextRoll = 4;
    await triggerAfterEffect(a, item);
    expect(a.updates[0]["system.conditions.stunnedRounds"]).toBe(6);
  });

  it("без Кубов пост-эффекта Оглушение даёт прежние grantsConditionLevel Раундов (Шквал, Детокс не меняются)", async () => {
    const item = drug({ system: { hasAfterEffect: true, afterEffect: "Откат",
      afterEffectSpecial: { grantsCondition: "stunned", grantsConditionLevel: 1 },
      activeEffect: { isActive: true, roundsRemaining: 0 } } });
    const a = actor({ items: [item] });
    await triggerAfterEffect(a, item);
    expect(a.updates[0]["system.conditions.stunnedRounds"]).toBe(1);
  });
});

// New Men / Новые Люди (Йигори): «уменьшает время действия любого яда,
// наркотика или медикамента вдвое (окр.▼) и игнорирует побочные эффекты. Если
// медикамент действует мгновенно или разово, уменьшает эффект вдвое (окр.▼)».
describe("New Men / Новые Люди (newMen.drugs)", () => {
  const yigori = items => actor({ items: [capabilityItem("newMen.drugs", { id: "nm", name: "New Men / Новые Люди" }), ...items] });

  it("срок препарата вдвое, окр.▼: 1d5 = 5 → 2", async () => {
    const item = drug({ system: { quantity: 1, drugCategory: "narcotic", duration: "1d5", activeEffect: {} } });
    const a = yigori([item]);
    captured.nextRoll = 5;
    await applyDrug(a, item);
    expect(item.updates[0]["system.activeEffect.roundsRemaining"]).toBe(2);
    expect(captured.chat[0].content).toContain("Новые Люди");
  });

  it("разовое лечение медикамента вдвое: 5 Ран → 2", async () => {
    const item = drug({ system: { quantity: 1, drugCategory: "medicine", specialEffects: { removesWounds: 5 }, activeEffect: {} } });
    const a = yigori([item]);
    a.system.wounds = { value: 1, max: 10, critical: 0 };
    await applyDrug(a, item);
    expect(a.updates[0]["system.wounds.value"]).toBe(3);
  });

  it("формула лечения медикамента вдвое после броска: 7 → 3", async () => {
    const item = drug({ system: { quantity: 1, drugCategory: "medicine", specialEffects: { healFormula: "1d10" }, activeEffect: {} } });
    const a = yigori([item]);
    a.system.wounds = { value: 1, max: 10, critical: 0 };
    captured.nextRoll = 7;
    await applyDrug(a, item);
    expect(a.updates[0]["system.wounds.value"]).toBe(4);
  });

  it("без Черты — прежний срок и полное лечение (регресс)", async () => {
    const item = drug({ system: { quantity: 1, drugCategory: "medicine", duration: "1d5", specialEffects: { removesWounds: 5 }, activeEffect: {} } });
    const a = actor({ items: [item] });
    a.system.wounds = { value: 1, max: 10, critical: 0 };
    captured.nextRoll = 5;
    await applyDrug(a, item);
    expect(item.updates[0]["system.activeEffect.roundsRemaining"]).toBe(5);
    expect(a.updates[0]["system.wounds.value"]).toBe(6);
  });

  it("пост-эффект не наступает: ничего не применено, эффект завершён", async () => {
    const item = drug({ system: {
      hasAfterEffect: true, drugCategory: "narcotic", afterEffect: "Откат",
      afterEffectSpecial: { removesWounds: 2, grantsCondition: "stunned" },
      afterEffectCharDamage: { stat: "int", formula: "1d5" },
      activeEffect: { isActive: true, roundsRemaining: 1 }
    } });
    const a = yigori([item]);
    await triggerAfterEffect(a, item);
    expect(a.updates).toEqual([]);
    expect(item.updates[0]).toMatchObject({ "system.activeEffect.isActive": false, "system.activeEffect.isAfterEffect": false });
    expect(captured.chat[0].content).toContain("Новые Люди");
    expect(captured.rolls).toHaveLength(0);
  });
});

describe("drug sheet listeners", () => {
  it("deactivateDrugEffect завершает активный эффект препарата", async () => {
    const item = drug({ system: {
      activeEffect: {
        isActive: true,
        isAfterEffect: true,
        roundsRemaining: 3,
        charDamageStat: "int",
        charDamageAmount: 2
      }
    } });

    await deactivateDrugEffect(item);

    expect(item.updates[0]).toEqual({
      "system.activeEffect.isActive": false,
      "system.activeEffect.isAfterEffect": false,
      // Отметка конца по игровому времени гасится вместе с эффектом (drug-expiry, Sahara task-3ab7).
      "system.activeEffect.expiresAt": null,
      "system.activeEffect.roundsRemaining": 0,
      "system.activeEffect.charDamageStat": "",
      "system.activeEffect.charDamageAmount": 0
    });
  });

  it("removeDrugAddiction снимает общее состояние только если других зависимостей нет", async () => {
    const item = drug({ id: "drug-1" });
    const other = drug({ id: "drug-2", name: "Другой" });
    const a = actor({ items: [item, other], addicted: [item, other] });

    await removeDrugAddiction(a, item);

    expect(a.flags["warhammer-dbc"].drugWithdrawal["Пыльца"]).toBeNull();
    expect(a.updates).toEqual([]);

    // Ключ вместо предмета — зависимость от уже удалённого препарата («✕» в панели).
    await removeDrugAddiction(a, "Другой");

    expect(a.flags["warhammer-dbc"].drugWithdrawal["Другой"]).toBeNull();
    expect(a.updates[0]).toEqual({ "system.conditions.addicted": false });
  });

  it("activateDrugListeners привязывает обработчики препаратов к actor-only API", async () => {
    const handlers = {};
    const html = {
      find: selector => ({
        click: fn => { handlers[selector] = fn; }
      })
    };
    const item = drug({ system: { activeEffect: { isActive: true } } });
    const a = actor({ items: [item] });

    activateDrugListeners(html, a);

    await handlers[".effect-deactivate-btn"]({
      preventDefault: () => {},
      currentTarget: { dataset: { itemId: item.id } }
    });

    expect(item.updates[0]).toMatchObject({
      "system.activeEffect.isActive": false,
      "system.activeEffect.isAfterEffect": false
    });
  });
});

// Сверка Основной книги, пачка 4 «Химия». Книга, стр. 276: «Иммунитет к ядам
// также дает иммунитет к пост-эффектам Химии», но «Иммунитет к ядам не дает
// иммунитета к эффектам зависимости». Урон пост-эффекта — обычный урон в
// Характеристику («Наносит 1d5 урона в S и T», Шквал): лечится как урон и не
// пропадает по кнопке «Эффект завершён».
describe("пачка 4: пост-эффект по книге", () => {
  beforeEach(() => resetCaptured());

  const afterDrug = (extra = {}) => drug({ system: {
    hasAfterEffect: true, drugCategory: "narcotic", afterEffect: "Откат",
    afterEffectCharDamage: { stat: "s,t", formula: "1d5" },
    activeEffect: { isActive: true }, ...extra
  } });
  const withST = a => {
    a.system.characteristics.s = { total: 40, bonus: 4 };
    return a;
  };

  it("иммунитет к ядам гасит пост-эффект", async () => {
    const item = afterDrug();
    const a = withST(actor({ items: [item, capabilityItem("poison.immune", { name: "Неумирающий" })] }));
    captured.nextRoll = 3;
    await triggerAfterEffect(a, item);
    expect(a.updates.some(u => "system.charLoss.s" in u)).toBe(false);
    expect(captured.chat[0].content).toContain("иммунитет к пост-эффектам");
    expect(item.system.activeEffect.isActive).toBe(false);
  });

  it("иммунитет к ядам не спасает от теста Зависимости", async () => {
    const { drugAftermathImmunity } = await import("../../module/sheets/tabs/drugs.mjs");
    const a = actor({ items: [capabilityItem("poison.immune")] });
    expect(drugAftermathImmunity(a)).toBe("");
  });

  it("урон «в S и T» — один бросок, обычным уроном в обе Характеристики", async () => {
    const item = afterDrug();
    const a = withST(actor({ items: [item] }));
    captured.nextRoll = 3;
    await triggerAfterEffect(a, item);
    expect(a.updates.some(u => u["system.charLoss.s"] === 3)).toBe(true);
    expect(a.updates.some(u => u["system.charLoss.t"] === 3)).toBe(true);
    expect(item.system.activeEffect.charDamageAmount).toBe(0);
    expect(captured.chat[0].content).toContain("восстанавливается по 1 в час");
  });

  it("срок пост-эффекта в часах ставит отметку конца", async () => {
    globalThis.game.time = { worldTime: 1000 };
    const item = afterDrug({ afterEffectCharDamage: { stat: "", formula: "" },
      afterEffectDuration: "1", afterEffectDurationUnit: "hours", afterEffectTestMods: "basedon:wp=-20" });
    const a = actor({ items: [item] });
    captured.nextRoll = 1;
    try { await triggerAfterEffect(a, item); } finally { delete globalThis.game.time; }
    expect(item.system.activeEffect.expiresAt).toBe(1000 + 3600);
    expect(item.system.activeEffect.isAfterEffect).toBe(true);
    expect(captured.chat[0].content).toContain("тесты W −20");
  });
});
