import { describe, it, expect } from "vitest";
import { choirWaitHtml, choirWaitDone, CHOIR_WAIT_STATUS } from "../../module/apps/choir-wait-window.mjs";

describe("окно «Хор: ждём согласия»", () => {
  const choristers = [{ uuid: "A", name: "Вирд" }, { uuid: "B", name: "Астропат" }, { uuid: "C", name: "Санкционированный" }];

  it("строки со статусами и таймер", () => {
    const html = choirWaitHtml({ masterName: "Сол", powerName: "Шторм", choristers, statuses: { A: "accepted", B: "refused" }, left: 42 });
    expect(html).toContain("✓</span> <b>Вирд</b> — в Хоре");
    expect(html).toContain("✕</span> <b>Астропат</b> — отказался");
    expect(html).toContain("⏳</span> <b>Санкционированный</b> — ждём");
    expect(html).toContain("<b>42</b> с");
  });

  it("все статусы Кода имеют подпись", () => {
    for (const s of ["waiting", "accepted", "refused", "timeout", "skipped", "absent"]) expect(CHOIR_WAIT_STATUS[s]?.label).toBeTruthy();
  });

  it("подпись «чьё ожидание» только в зеркале у ГМа", () => {
    const base = { masterName: "Квинт", choristers, statuses: {}, left: 10 };
    expect(choirWaitHtml({ ...base, remote: true, hostUserName: "Вася" })).toContain("Хормейстер Квинт · ждёт игрок Вася");
    expect(choirWaitHtml(base)).not.toContain("ждёт игрок");
  });

  it("закрывается, когда никто не ждёт", () => {
    expect(choirWaitDone({ A: "accepted", B: "waiting" })).toBe(false);
    expect(choirWaitDone({ A: "accepted", B: "timeout", C: "absent" })).toBe(true);
  });
});
