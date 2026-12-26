// Дуплет (core стр. 171, макет одобрен 25.12): Двуствольный Дробовик, Обрез, Тяжёлый Дробовик —
// «Recoil(6) при Maximal или Twin-Linked». Отдача гейтит стрельбу одной рукой (S.b ≥ Отдачи).
import "../support/foundry-stub.mjs";
import { describe, it, expect, beforeEach } from "vitest";
import { resetCaptured } from "../support/foundry-stub.mjs";
import { actorFor, weaponFor } from "../support/combat-fixtures.mjs";
import { packDocById } from "../support/pack-doc.mjs";
import { buildSelection } from "../../module/sheets/attack/selection.mjs";
import { dupletRecoil, dupletActive } from "../../module/rules/duplet.mjs";

const DIR = "packs-src/weapons/Имперское/Стрелковое/Дробовики";
const ids = ["PctoBKhAJa7RroDz", "v6salbGdwb8Ia3K3", "6nINfIHIrlEG9Eyx"];

function grips(sBonus, form) {
  const doc = packDocById(DIR, "6nINfIHIrlEG9Eyx");
  const item = weaponFor({ ...doc.system }, { name: doc.name });
  const { resolveSelectionSafe, computeGripOptions } = buildSelection({
    actor: actorFor({}), atkProfiles: [], bowMarkedMod: 0, categoryFor: () => "", fullAttackForced: false,
    gripKey: "2р", gripList: ["2р", "1р"], hasShieldEquipped: false, isMelee: false, isMounted: false, item,
    maneuverKeyDefault: "standard", meleeBaseKey: "standard", primGrip: "2р", profIdx: -1, sBonus,
    stance: "standard", sys: item.system, targetActor: null, trainingFor: () => ({ trained: true, source: "" }),
    wp: { recoilRating: 4, extraHits: "twinLinked" }
  });
  if (form) resolveSelectionSafe(form);
  return computeGripOptions(-1).find(o => o.key === "1р");
}

beforeEach(() => resetCaptured());

describe("Дуплет", () => {
  it("у трёх дробовиков пака Отдача дуплета 6", () => {
    for (const id of ids) expect(dupletRecoil(packDocById(DIR, id).system), id).toBe(6);
    expect(dupletRecoil({ special: "" })).toBe(0);
  });
  it("дуплет — Максимальный режим или Спаренный залп", () => {
    const sys = { special: "Recoil (6) при Maximal или Twin-Linked." };
    expect(dupletActive(sys, { maximal: false, twinVolley: false })).toBe(false);
    expect(dupletActive(sys, { maximal: true, twinVolley: false })).toBe(true);
    expect(dupletActive(sys, { maximal: false, twinVolley: true })).toBe(true);
  });
  it("S.b 5: одной рукой нельзя, пока дуплет (по умолчанию Спаренный залп отмечен)", () => {
    expect(grips(5).allowed).toBe(false);
    expect(grips(5).reason).toContain("дуплета");
  });
  it("S.b 5, залп снят и Максимального нет — Отдача (4), одной рукой можно", () => {
    expect(grips(5, { maximal: false, twinVolley: false }).allowed).toBe(true);
  });
  it("S.b 6 — одной рукой можно и дуплетом", () => {
    expect(grips(6, { maximal: true, twinVolley: true }).allowed).toBe(true);
  });
});

// Возврат QA 25.12 (пачка Д, 1): S.b 5, Обрез, снять «Спаренный залп» — в живом окне
// «Хват» оставался «только 2р»: список пересобирался по ключу без состояния дуплета.
describe("Дуплет в живом окне: Хват пересобирается", async () => {
  const { showAttackDialog } = await import("../../module/sheets/attack-dialog.mjs");
  const { captured, fakeForm } = await import("../support/foundry-stub.mjs");
  it("снят Спаренный залп — «1р» снова доступен", () => {
    const doc = packDocById(DIR, "6nINfIHIrlEG9Eyx");
    const weapon = weaponFor({ ...doc.system }, { name: doc.name, id: "w1" });
    const actor = actorFor({ items: [weapon], fatigue: { value: 0 }, aiming: "none" });
    actor.system.characteristics.s = { value: 50, total: 50, bonus: 5 };
    showAttackDialog(actor, weapon);
    const grip = { innerHTML: "", disabled: false, value: "2р", options: [1, 2], addEventListener() {} };
    const volley = { checked: true, dataset: {}, addEventListener() {} };
    const handlers = {};
    const form = fakeForm({ "#atk-char": "bs", "#atk-modifier": "0", "#atk-aim": "", "#atk-grip": grip, "#atk-grip option:checked": { value: "2р" },
      "#atk-twin-volley": volley, "#atk-maximal": false,
      "#atk-total-display": { textContent: "", className: "", style: {}, classList: { add() {}, remove() {}, toggle() {} } },
      "#atk-threshold-breakdown": { innerHTML: "" } });
    form.addEventListener = (ev, fn) => { handlers[ev] = fn; };
    captured.rerender(form);
    const oneHand = () => grip.innerHTML.match(/<option value="1р"[^>]*>/)?.[0] ?? "";
    expect(oneHand()).toBe("");   // недоступный вариант в список не попадает
    volley.checked = false;
    handlers.change();
    expect(oneHand()).not.toBe("");
    expect(oneHand()).not.toMatch(/disabled/);
  });
});
