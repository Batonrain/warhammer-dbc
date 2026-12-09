// module/apps/choir-wait-window.mjs
// ════════════════════════════════════════════════════════════════════════════
//  ОКНО «🎶 ХОР: ЖДЁМ СОГЛАСИЯ» у Хормейстера (макет Псайканы, Хор — вариант
//  Б, Сергей 30.11). Сигналы — у Кода (combat/choir-consent.mjs):
//    wdbcChoirConsentStart  {groupId, masterName, powerName, timeoutMs, choristers}
//    wdbcChoirConsentStatus {groupId, requestId, choristerUuid, choristerName, status}
//  Список Хористов со статусами, общий таймер, «Не ждать» → skipChoirConsent;
//  окно закрывается само, когда ответили все. Сигналы идут на клиенте
//  Хормейстера — окно видит он (у ГМа — если Хормейстер его NPC).
// ════════════════════════════════════════════════════════════════════════════

import { skipChoirConsent } from "../combat/choir-consent.mjs";

import { esc } from "../helpers/utils.mjs";

export const CHOIR_WAIT_STATUS = Object.freeze({
  waiting:  { icon: "⏳", label: "ждём" },
  accepted: { icon: "✓", label: "в Хоре" },
  refused:  { icon: "✕", label: "отказался" },
  timeout:  { icon: "⌛", label: "время вышло" },
  skipped:  { icon: "—", label: "не дождались" },
  absent:   { icon: "✕", label: "игрок не в сети" }
});

/** Все ли ответили (никто не ждёт). */
export function choirWaitDone(statuses) {
  return Object.values(statuses ?? {}).every(s => s !== "waiting");
}

/** Подпись «чьё это ожидание» — только в зеркале окна (у ГМа / владельца). */
export function choirWaitOwnerLine({ remote, masterName, hostUserName }) {
  return remote ? `Хормейстер ${masterName ?? ""} · ждёт игрок ${hostUserName ?? ""}` : "";
}

/** HTML окна (чистая функция — для теста). */
export function choirWaitHtml({ masterName, powerName, choristers, statuses, left, remote = false, hostUserName = "" }) {
  const who = choirWaitOwnerLine({ remote, masterName, hostUserName });
  const rows = (choristers ?? []).map(c => {
    const s = statuses?.[c.uuid] ?? "waiting";
    const st = CHOIR_WAIT_STATUS[s] ?? CHOIR_WAIT_STATUS.waiting;
    return `<li class="choir-wait-row is-${esc(s)}"><span class="choir-wait-icon">${st.icon}</span> <b>${esc(c.name)}</b> — ${esc(st.label)}</li>`;
  }).join("");
  return `<div class="choir-wait">
    <div class="psy-variant-plate">🎶 ${esc(masterName)} собирает Хор${powerName ? ` — «${esc(powerName)}»` : ""}</div>
    ${who ? `<div class="choir-wait-owner">${esc(who)}</div>` : ""}
    <ul class="choir-wait-list">${rows}</ul>
    <div class="choir-consent-timer">⏳ осталось <b>${Math.max(0, Number(left) || 0)}</b> с · молчание — отказ</div></div>`;
}

const WINDOWS = new Map(); // groupId → {dlg, data, statuses, expiresAt, timer}

function redraw(w) {
  const el = w.dlg?.element?.querySelector?.(".choir-wait");
  if (!el) return;
  const left = Math.max(0, Math.ceil((w.expiresAt - Date.now()) / 1000));
  el.outerHTML = choirWaitHtml({ ...w.data, statuses: w.statuses, left });
}

function closeWindow(groupId) {
  const w = WINDOWS.get(groupId);
  if (!w) return;
  WINDOWS.delete(groupId);
  clearInterval(w.timer);
  try { w.dlg?.close?.(); } catch { /* уже закрыто */ }
}

function onStart(data) {
  if (!data?.groupId || !(data.choristers ?? []).length) return;
  const statuses = Object.fromEntries(data.choristers.map(c => [c.uuid, "waiting"]));
  const w = { data, statuses, expiresAt: Date.now() + (Number(data.timeoutMs) || 60000), dlg: null, timer: null };
  WINDOWS.set(data.groupId, w);
  w.dlg = new foundry.applications.api.DialogV2({
    window: { title: "🎶 Хор: ждём согласия" },
    classes: ["wh-choir-wait-window"],
    content: choirWaitHtml({ ...data, statuses, left: Math.ceil((w.expiresAt - Date.now()) / 1000) }),
    buttons: [{ action: "skip", label: "Не ждать", default: true, callback: () => "skip" }],
    submit: result => { if (result === "skip") skipChoirConsent(data.groupId); WINDOWS.delete(data.groupId); clearInterval(w.timer); }
  });
  w.dlg.render({ force: true });
  w.timer = setInterval(() => { if (Date.now() >= w.expiresAt + 2000) closeWindow(data.groupId); else redraw(w); }, 1000);
}

function onStatus(data) {
  const w = WINDOWS.get(data?.groupId);
  if (!w || !data.choristerUuid) return;
  w.statuses[data.choristerUuid] = data.status;
  redraw(w);
  if (choirWaitDone(w.statuses)) setTimeout(() => closeWindow(data.groupId), 1200);
}

// Модуль импортирует лист, а его — тесты без Foundry: хуки только при живом ядре.
if (globalThis.Hooks) {
  Hooks.on("wdbcChoirConsentStart", onStart);
  Hooks.on("wdbcChoirConsentStatus", onStatus);
}
