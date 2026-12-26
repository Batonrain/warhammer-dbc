// Аудит 25.12, баг 3: снятие поддержания психосилы — сверка Механики пересоздаёт эффекты,
// а параллельное включение/выключение правило уже удалённые id («ActiveEffect … does not
// exist», цикл снятия обрывался). Теперь обе работы идут одной очередью по предмету.
import "../support/foundry-stub.mjs";
import { it, expect, beforeEach } from "vitest";
import { syncMechanicsEffects } from "../../module/apps/mechanics.mjs";
import { syncItemEffectsDisabled } from "../../module/apps/effects.mjs";

const FLAG = "warhammer-dbc";
const tick = () => new Promise(r => setTimeout(r, 5));

beforeEach(() => { globalThis.game.user = { isGM: true }; globalThis.game.packs = new Map(); });

it("включение эффектов ждёт идущую сверку и не трогает удалённый эффект", async () => {
  const own = { mechanics: [{ id: "g1", operator: "AND", entries: [{ id: "e1", kind: "characteristic", charKey: "ag", field: "total", op: "add", value: "5", when: null }] }] };
  const actor = new Actor();
  actor.system = { characteristics: {} };
  actor.items = [];
  let seq = 0;
  const errors = [];
  const item = {
    id: "item-q", uuid: "Actor.a.Item.item-q", type: "mutation", name: "Сила", img: "", system: {}, parent: actor,
    // Старый эффект записи e1 с прежним числом и выключен — сверка его удалит и создаст новый.
    effects: [{ id: "old", name: "Сила", disabled: true, system: { changes: [{ key: "system.characteristics.ag.totalFx", type: "add", value: "3", phase: "initial", priority: 0 }] },
      getFlag: (_s, k) => (k === "mechEntry" ? "e1" : undefined), flags: { [FLAG]: { mechEntry: "e1" } } }],
    getFlag: (_s, k) => own[k], setFlag: async (_s, k, v) => { own[k] = v; }, update: async () => item,
    createEmbeddedDocuments: async (_t, docs) => {
      await tick();
      const made = docs.map(d => ({ id: `fx-${seq++}`, name: d.name, disabled: false, system: d.system, flags: d.flags, getFlag: (_s, k) => d.flags?.[FLAG]?.[k] }));
      item.effects.push(...made);
      return made;
    },
    deleteEmbeddedDocuments: async (_t, ids) => { await tick(); item.effects = item.effects.filter(f => !ids.includes(f.id)); return ids; },
    updateEmbeddedDocuments: async (_t, ups) => {
      await new Promise(r => setTimeout(r, 30));   // ответ сервера дольше, чем удаление у сверки
      for (const u of ups) {
        const fx = item.effects.find(f => f.id === u._id);
        if (!fx) { errors.push(`ActiveEffect ${u._id} does not exist`); throw new Error(errors.at(-1)); }
        Object.assign(fx, u);
      }
      return ups;
    }
  };
  await Promise.all([syncMechanicsEffects(item), syncItemEffectsDisabled(item)]);
  expect(errors).toEqual([]);
  expect(item.effects.map(f => f.id)).not.toContain("old");
  expect(item.effects.every(f => f.disabled === false)).toBe(true);
});
