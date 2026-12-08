// test/sheets/mutations.test.mjs
//
// Бросок Мутации / Дара Бога (корбук, стр. 440-460) — вторая подсистема,
// которую шаг 5.3 выносит из листа персонажа. Тест написан до выноса и на
// выносе не менялся, кроме точки вызова.
//
// Диалог больше не принимает ручной сдвиг: он сам перебирает диапазон
// ± Inf.b и показывает все достижимые записи таблицы списком — mutationPool()
// вынесена отдельно ровно ради этого расчёта и проверяется здесь без
// Foundry. Выбор из списка симулируется через скрытые поля #mg-pick-name /
// #mg-pick-god, которые в диалоге ставит клик по строке (см. mutations.mjs).
// Разметка диалога не проверяется — она смотрится руками в Foundry.

import "../support/foundry-stub.mjs";

import { describe, it, expect, beforeEach } from "vitest";
import { captured, resetCaptured, sheetOf, fakeHtml } from "../support/foundry-stub.mjs";
import { rollMutationOrGift, mutationPool } from "../../module/sheets/tabs/mutations.mjs";
import { packDocById } from "../support/pack-doc.mjs";

const AHRIMAN = packDocById("packs-src/traits/Элитные_архетипы/Колдун_Рубрики", "9sJhwVzdna4nEq1K");

// Рубрика Аримана (Sahara 1-54b9): настоящая Черта из пака на акторе с покровителем Тзинчем.
function rubricMutant() {
  const item = { id: "trait-ahriman", name: AHRIMAN.name, type: "trait", system: AHRIMAN.system, flags: AHRIMAN.flags };
  return sheetOf(class {}, { patronGod: "tzeentch", characteristics: { inf: { bonus: 0 } }, items: [item] }).actor;
}

/** Еретик с Бонусом Влияния 3 и заданным покровителем. */
function mutant(patronGod = "khorne") {
  return sheetOf(class {}, { patronGod, characteristics: { inf: { bonus: 3 } } }).actor;
}

// wdbc-gzuf (Серый Человек): «не получает физических мутаций» — грант
// capabilityKey:"mutation.physicalImmune", тот же формат, что у трейта на
// акторе в реальной игре.
function immuneMutant(patronGod = "khorne") {
  const item = {
    id: "trait-immune", name: "Oteshii Physiology / Физиология Отеший", type: "trait",
    flags: { "warhammer-dbc": { mechanics: [{ id: "g", operator: "AND", entries: [
      { id: "e", kind: "capability", capabilityKey: "mutation.physicalImmune", label: "" }
    ] }] } }
  };
  return sheetOf(class {}, { patronGod, characteristics: { inf: { bonus: 3 } }, items: [item] }).actor;
}

/** Нажать «Получить» в открытом диалоге с заданными полями; ответ окна — его результат. */
const submit = fields => { captured.dialog.buttons.ok.callback(fakeHtml(fields)); return captured.mutationResult; };

/** Дождаться, пока откроется окно мутаций (заглушка его не рендерит, а запоминает). */
async function untilMutationDialog() {
  for (let n = 0; n < 200 && !captured.dialog?.title?.includes("Мутация"); n++) await new Promise(r => setTimeout(r, 0));
  if (!captured.dialog?.title?.includes("Мутация")) throw new Error("окно мутаций не открылось");
}

/**
 * Окно мутаций ждёт ответа (П10.1): тест не ждёт закрытия, а дожидается открытия.
 * Обещание ответа лежит в captured.mutationResult.
 */
async function openMutationDialog(actor, opts) {
  captured.mutationResult = rollMutationOrGift(actor, opts);
  await untilMutationDialog();
}

describe("пул достижимых результатов (mutationPool)", () => {
  it("сдвиг ограничен Бонусом Влияния", () => {
    // Бросок 42, Inf.b 3 — достижимы записи под 39..45, но не под 38 или 46.
    const names = mutationPool("mutation", "", 42, null, 3, false).map(x => x.name);
    expect(names).toContain("Освежеванный");   // 45 = 42+3
    expect(names).not.toContain("Безголовый"); // 46 = 42+4, за пределами сдвига
  });

  it("Порча за Провал закрывает и сдвиг, и второй бросок Неделимого", () => {
    const pool = mutationPool("mutation", "", 42, 77, 3, true);
    expect(pool.map(x => x.name)).toEqual(["Иллюзия Нормальности"]); // ровно 41-42, без сдвига и без 77
  });

  it("покровитель Неделимый — достижимы записи под обоими бросками", () => {
    const names = mutationPool("mutation", "", 42, 77, 0, false).map(x => x.name);
    expect(names).toContain("Иллюзия Нормальности"); // 42
    expect(names).toContain("Рука Смерти");           // 77
  });

  it("Дар Бога берётся из таблицы покровителя, второй бросок не участвует", () => {
    const names = mutationPool("gift", "khorne", 42, 77, 3, false).map(x => x.name);
    expect(names).toContain("Ведьмоискатель"); // 45 = 42+3, диапазон Кхорна 44-47
  });
});

describe("бросок Мутации / Дара Бога", () => {
  beforeEach(() => resetCaptured());

  it("выбор строки из списка выдаёт именно её", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" });

    expect(captured.created).toHaveLength(1);
    expect(captured.created[0].name).toBe("Освежеванный");
    expect(captured.created[0].type).toBe("mutation");
  });

  it("покровитель Неделимый бросает дважды, игрок выбирает бросок", async () => {
    captured.dice = [42, 77];
    await openMutationDialog(mutant("undivided"));
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Рука Смерти" });

    expect(captured.created[0].name).toBe("Рука Смерти");
  });

  it("Рубрика Аримана бросает дважды при любом покровителе: выбор между двумя записями", async () => {
    captured.dice = [42, 77];
    await openMutationDialog(rubricMutant());
    expect(captured.rolls).toEqual(["1d100", "1d100"]);
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Рука Смерти" });
    expect(captured.created[0].name).toBe("Рука Смерти");
    expect(captured.chat[0].content).toContain("42, 77");
    expect(captured.dialog.content).toContain("mg-rubric-test");
  });

  it("без Рубрики кнопки теста W−30 в окне нет", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant("tzeentch"));
    expect(captured.dialog.content).not.toContain("mg-rubric-test");
  });

  it("у прочих покровителей бросок один", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant("nurgle"));

    expect(captured.rolls).toEqual(["1d100"]);
  });

  it("Дар Бога берётся из таблицы покровителя", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    await submit({ "#mg-type": "gift", "#mg-god": "khorne", "#mg-pick-name": "Ведьмоискатель", "#mg-pick-god": "khorne" });

    expect(captured.created[0].name).toBe("Ведьмоискатель");
  });

  it("ничего не выбрано в списке — уходит бросок без сдвига", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    await submit({ "#mg-type": "mutation" });

    expect(captured.created[0].name).toBe("Иллюзия Нормальности"); // mutationByRoll(42), значение по умолчанию
  });

  it("мутация с субмутациями сразу бросает субмутацию и пишет её в предмет", async () => {
    // d100 = 3 → «Животный Гибрид» (таблица субмутаций), d10 = 4 → «Кошка».
    captured.dice = [3, 4];
    await openMutationDialog(mutant());
    const done = submit({ "#mg-type": "mutation", "#mg-pick-name": "Животный Гибрид" });

    // Окно субмутации открывается следом за выдачей мутации.
    await new Promise(resolve => setTimeout(resolve, 0));
    await captured.dialog.buttons.ok.callback(fakeHtml({ "#sm-shift": "0" }));
    await done;

    expect(captured.rolls).toEqual(["1d100", "1d10"]);
    expect(captured.updates).toContainEqual(expect.objectContaining({
      "system.submutation.name": "Кошка"
    }));
  });

  it("карточка в чат несёт оба броска и итог", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" });

    expect(captured.chat).toHaveLength(1);
    expect(captured.chat[0].content).toContain("Освежеванный");
    expect(captured.chat[0].content).toContain("42");
  });
});

describe("иммунитет к физическим мутациям (wdbc-gzuf, Серый Человек)", () => {
  beforeEach(() => resetCaptured());

  it("тип «Мутация» не предлагается в диалоге, только Дар Бога", async () => {
    captured.dice = [42];
    await openMutationDialog(immuneMutant());
    expect(captured.dialog.content).not.toContain('value="mutation"');
    expect(captured.dialog.content).toContain("Не получает физических мутаций");
  });

  it("Неделимый второй бросок не бросается — Мутация ему всё равно недоступна", async () => {
    captured.dice = [42];
    await openMutationDialog(immuneMutant("undivided"));
    expect(captured.rolls).toEqual(["1d100"]);
  });

  it("выбор Дара Бога из списка по-прежнему работает как обычно", async () => {
    captured.dice = [42];
    await openMutationDialog(immuneMutant());
    await submit({ "#mg-type": "gift", "#mg-god": "khorne", "#mg-pick-name": "Ведьмоискатель", "#mg-pick-god": "khorne" });
    expect(captured.created[0].name).toBe("Ведьмоискатель"); // из таблицы Даров Кхорна, не Общих мутаций
  });
});

// Ревью Б2 (ponytail п.1, pr-reviewer п.7): Рубрика Аримана перебрасывает старую мутацию —
// старая удаляется только по «Получить» новой; «Отмена»/закрытое окно её не теряют.
// Метка «переброс сделан» ставится выбором (ревью Б2, круг 2): иначе «Отмена» давала
// бросать d100 заново до нужной мутации.
import { fakeForm } from "../support/foundry-stub.mjs";
import { rerollOldMutations, RUBRIC_REROLL_FLAG } from "../../module/combat/rubric-reroll.mjs";
describe("Рубрика Аримана: переброс старой мутации", () => {
  beforeEach(() => resetCaptured());
  function sorcererWithOld() {
    const actor = rubricMutant();
    actor.items.push({ id: "old1", name: "Освежеванный", type: "mutation", system: {}, flags: {} });
    actor.deleted = [];
    actor.deleteEmbeddedDocuments = async (_t, ids) => {
      actor.deleted.push(...ids);
      for (const id of ids) actor.items.splice(actor.items.findIndex(i => i.id === id), 1);
      return ids;
    };
    return actor;
  }
  // Окно мутаций ждёт ответа: переброс не завершается, пока окно открыто.
  async function startReroll(actor, ids = ["old1"]) {
    const run = rerollOldMutations(actor);
    await captured.press("ok", fakeForm({}, { "input[name=pick]:checked": ids.map(value => ({ value })) }));
    await untilMutationDialog();
    return { run }; // не само обещание: async-функция дождалась бы его
  }
  it("«Отмена» в окне мутаций: старая на месте, но право на переброс потрачено", async () => {
    globalThis.game.user = { isGM: false };
    const actor = sorcererWithOld();
    captured.dice = [42, 77];
    await startReroll(actor);
    expect(captured.dialog.buttons.cancel).toBeTruthy(); // открыто окно мутаций, «Отмена» колбэка не имеет
    expect(actor.deleted).toEqual([]);
    expect(actor.getFlag("warhammer-dbc", RUBRIC_REROLL_FLAG)).toBe(true);
  });
  it("«Получить»: новая выдана, старая удалена, метка стоит", async () => {
    globalThis.game.user = { isGM: false };
    const actor = sorcererWithOld();
    captured.dice = [42, 77];
    const { run } = await startReroll(actor);
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Рука Смерти" });
    await run;
    expect(captured.created.map(d => d.name)).toEqual(["Рука Смерти"]);
    expect(actor.deleted).toEqual(["old1"]);
    expect(actor.getFlag("warhammer-dbc", RUBRIC_REROLL_FLAG)).toBe(true);
  });
  // П10.1: окна идут по одному — второе открывается только после ответа на первое,
  // и «Отмена» (закрытие) первого не удаляет ничего.
  it("две старые мутации: окна по очереди, «Отмена» первого её не теряет", async () => {
    globalThis.game.user = { isGM: false };
    const actor = sorcererWithOld();
    actor.items.push({ id: "old2", name: "Рука Смерти", type: "mutation", system: {}, flags: {} });
    captured.dice = [42, 77, 10, 20];
    const { run } = await startReroll(actor, ["old1", "old2"]);
    const first = captured.dialog;
    await new Promise(r => setTimeout(r, 0));
    expect(captured.dialog).toBe(first); // второе окно ещё не открыто
    captured.dialog = null;
    first.close();                       // «Отмена» / крестик
    await untilMutationDialog();
    expect(actor.deleted).toEqual([]);
    await submit({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" });
    await run;
    expect(actor.deleted).toEqual(["old2"]);
  });
});

describe("окно мутаций ждёт ответа (П10.1)", () => {
  beforeEach(() => resetCaptured());
  it("«Получить» — ответ окна выданный предмет", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    const item = await submit({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" });
    expect(item?.name).toBe("Освежеванный");
  });
  it("«Отмена» или крестик — ответ null, ничего не выдано", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    captured.dialog.close();
    expect(await captured.mutationResult).toBeNull();
    expect(captured.created).toEqual([]);
  });
  it("close после «Получить» не перебивает ответ (Dialog v1 закрывает окно, не дождавшись колбэка)", async () => {
    captured.dice = [42];
    await openMutationDialog(mutant());
    captured.dialog.buttons.ok.callback(fakeHtml({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" }));
    captured.dialog.close();
    expect((await captured.mutationResult)?.name).toBe("Освежеванный");
  });
});

// Сергей 07.12 (вопрос «Отмена» в окне мутации с карточки, вариант 1): от мутации с карточки
// Порога Порчи и Ответа Богов не уйти — закрытое окно не гасит карточку, повтор показывает тот же бросок.
import { rollMutationFromCard } from "../../module/sheets/tabs/mutations.mjs";
import { handleCorruptionButton } from "../../module/combat/corruption-thresholds.mjs";
describe("мутация с карточки: «Отмена» не уводит от мутации", () => {
  beforeEach(() => resetCaptured());
  it("закрыл окно — карточка не гаснет; повтор — тот же d100; «Получить» — гаснет", async () => {
    const actor = mutant();
    actor.isOwner = true;
    captured.dice = [42, 90];
    let done = rollMutationFromCard(actor, "msg1");
    await untilMutationDialog();
    captured.dialog.close();
    expect(await done).toBe(false);
    expect(captured.created).toEqual([]);
    captured.dialog = null;
    done = rollMutationFromCard(actor, "msg1");
    await untilMutationDialog();
    expect(captured.dialog.content).toContain("<b>42</b>");   // не 90: d100 не перебрасывается
    expect(captured.rolls.filter(f => f === "1d100")).toHaveLength(1);
    captured.dialog.buttons.ok.callback(fakeHtml({ "#mg-type": "mutation", "#mg-pick-name": "Освежеванный" }));
    expect(await done).toBe(true);
    expect(actor.getFlag("warhammer-dbc", "cardMutationRolls.msg1")).toBeUndefined();
  });
  it("карточка Порога: закрытое окно — кнопка остаётся рабочей (false для runCardOnce)", async () => {
    const actor = mutant();
    actor.isOwner = true;
    captured.dice = [42];
    const done = handleCorruptionButton("mutation", actor, { messageId: "m2" });
    await untilMutationDialog();
    captured.dialog.close();
    expect(await done).toBe(false);
    expect(actor.getFlag("warhammer-dbc", "cardMutationRolls.m2")).toEqual([42, null]);
  });
});
