// module/combat/choir-consent.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Согласие Хориста чужого игрока (Психический Хор, стр. 291: «связать … с
//  отражениями других СОГЛАСНЫХ псайкеров»). Вариант Б (решение Сергея
//  30.11.2026): Хормейстер ПЕРЕД проявлением силы ждёт ответа до 60 секунд;
//  «Согласен» — Хорист входит в Хор; отказ или молчание — сила проявляется без него.
//
//  Поток:
//   Хормейстер: requestChoirConsent(chorister, master, power) → Promise<boolean>
//     — сокет {action:"choirConsentAsk"} игроку-владельцу Хориста, таймер 60 с.
//   Владелец:   onChoirConsentAsk(data) (сокет-обработчик module/socket-handlers.mjs) →
//     CHOIR_CONSENT.prompt(data) — показ вопроса; ответ уходит answerChoirConsent.
//   Хормейстер: onChoirConsentAnswer(data) → промис разрешается.
//
//  ТОЧКИ ВХОДА ДЛЯ UI:
//   • CHOIR_CONSENT.prompt = async data => {...} — подменить показ вопроса своей
//     карточкой; data: { requestId, masterName, choristerName, powerName, timeoutMs }.
//     Умолчание — стандартное окно DialogV2.confirm (вернёт true/false).
//     Если prompt сам ничего не возвращает (карточка с кнопками) — верните null,
//     а кнопки «Согласен/Отказ» пусть зовут answerChoirConsent(requestId, true|false).
//   • answerChoirConsent(requestId, accepted) — ответ с кнопки (data-request-id).
//
//  ЗЕРКАЛО ОКНА ОЖИДАНИЯ (30.11, Сергей): события Start/Status идут не только
//  на клиенте того, кто кастует (хост ожидания), но и сокетом {action:
//  "choirConsentMirror"} — у ГМа и у владельцев Хормейстера те же хуки
//  срабатывают с полями remote:true, hostUserId, hostUserName. «Не ждать» у
//  такого клиента — skipChoirConsent(groupId) уходит сокетом {action:
//  "choirConsentSkip"} хосту; хост принимает от ГМа или владельца Хормейстера.
//  Хост своих зеркал не получает — двойной обработки нет.
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/utils.mjs";

const SOCKET = "system.warhammer-dbc";
export const CHOIR_CONSENT_TIMEOUT_MS = 60000;

/** Ожидание одного ответа с таймаутом (чистая часть, для теста). */
export function createConsentWaiter(timeoutMs = CHOIR_CONSENT_TIMEOUT_MS, { setTimer = setTimeout, clearTimer = clearTimeout, onDone = null } = {}) {
  let settle;
  const promise = new Promise(resolve => { settle = resolve; });
  let done = false, reason = "";
  // reason: "accepted" | "refused" | "timeout" | "skipped" — для статуса в окне Хормейстера.
  const finish = (v, why = v ? "accepted" : "refused") => {
    if (done) return; done = true; reason = why; clearTimer(timer); onDone?.(!!v, why); settle(!!v);
  };
  const timer = setTimer(() => finish(false, "timeout"), timeoutMs);
  return { promise, answer: finish, isDone: () => done, reason: () => reason };
}

/** Событие статуса Хориста для окна Хормейстера (UI). */
export const CHOIR_STATUS_HOOK = "wdbcChoirConsentStatus";
export const CHOIR_START_HOOK = "wdbcChoirConsentStart";

/** Кому показывать зеркало окна: ГМ или владелец Хормейстера, не сам хост. */
export function shouldMirrorTo(user, hostUserId, master) {
  if (!user || user.id === hostUserId) return false;
  if (user.isGM) return true;
  const owner = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return !!master?.testUserPermission?.(user, owner);
}

/** Событие у себя + зеркало ГМу и владельцам Хормейстера. */
function emitHook(hook, payload, masterUuid) {
  globalThis.Hooks?.callAll?.(hook, payload);
  const me = globalThis.game?.user;
  globalThis.game?.socket?.emit(SOCKET, { action: "choirConsentMirror", hook, masterUuid: masterUuid ?? "",
    hostUserId: me?.id ?? "", hostUserName: me?.name ?? "", payload });
}
const emitStatus = (data, masterUuid) => emitHook(CHOIR_STATUS_HOOK, data, masterUuid);

const pending = new Map();        // requestId → waiter (у Хормейстера)
const groups = new Map();         // groupId → [requestId] (один каст — одна группа)
const asked = new Map();          // requestId → { fromUserId } (у владельца Хориста)
const masterOf = new Map();       // groupId|requestId → uuid Хормейстера (у хоста, для права «Не ждать»)
const remote = new Map();         // groupId|requestId → { hostUserId, groupId } (у зеркала)
const remoteWaiting = new Map();  // requestId → groupId, пока у зеркала статус "waiting"

/**
 * Кого спрашивать о согласии Хориста: активный игрок-владелец (не ГМ); нет такого —
 * спрашиваем активного ГМа: это и NPC под управлением ГМа (QA лист 7, fl-0: раньше
 * NPC-Хорист у Хормейстера-игрока сразу считался «нет в игре» и в Хор не входил),
 * и персонаж игрока, которого нет в игре, — за отсутствующего решает Мастер
 * (то же правило «за отсутствующего игрока ходит ГМ»). Никого активного — null.
 */
export function consentUserFor(chorister, users = globalThis.game?.users) {
  const all = users?.contents ?? (typeof users?.[Symbol.iterator] === "function" ? [...users] : []);
  const list = all.filter(u => u?.active && !u.isGM);
  const owner = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return list.find(u => u.character?.uuid === chorister?.uuid)
    ?? list.find(u => chorister?.testUserPermission?.(u, owner))
    ?? all.find(u => u?.active && u.isGM) ?? null;
}

/**
 * Спросить игрока-владельца Хориста. Нет такого в игре — сразу false.
 * @returns {Promise<boolean>} вошёл ли Хорист в Хор
 */
export async function requestChoirConsent(chorister, master, power, { timeoutMs = CHOIR_CONSENT_TIMEOUT_MS, groupId = "" } = {}) {
  const to = consentUserFor(chorister);
  const requestId = globalThis.foundry?.utils?.randomID?.() ?? String(Math.random()).slice(2);
  const base = { groupId, requestId, choristerUuid: chorister?.uuid ?? "", choristerName: chorister?.name ?? "" };
  const mu = master?.uuid ?? "";
  if (!to) { emitStatus({ ...base, status: "absent" }, mu); return false; }
  const waiter = createConsentWaiter(timeoutMs, { onDone: (_v, why) => emitStatus({ ...base, status: why }, mu) });
  pending.set(requestId, waiter);
  masterOf.set(requestId, mu);
  if (groupId) groups.set(groupId, [...(groups.get(groupId) ?? []), requestId]);
  emitStatus({ ...base, status: "waiting", timeoutMs }, mu);
  globalThis.game?.socket?.emit(SOCKET, { action: "choirConsentAsk", requestId, toUserId: to.id, fromUserId: globalThis.game?.user?.id,
    masterName: master?.name ?? "", choristerName: chorister?.name ?? "", powerName: power?.name ?? "", timeoutMs });
  try { return await waiter.promise; } finally { pending.delete(requestId); masterOf.delete(requestId); }
}

/**
 * Спросить всех чужих Хористов одного каста разом. Перед вопросами — событие
 * «wdbcChoirConsentStart» {groupId, masterName, powerName, timeoutMs, choristers:[{uuid,name}]},
 * затем на каждого — «wdbcChoirConsentStatus» {groupId, requestId, choristerUuid, choristerName,
 * status: "waiting"|"accepted"|"refused"|"timeout"|"skipped"|"absent"}.
 * @returns {Promise<boolean[]>} вошёл ли каждый (в том же порядке)
 */
export async function requestChoirConsents(choristers, master, power, { timeoutMs = CHOIR_CONSENT_TIMEOUT_MS } = {}) {
  const groupId = globalThis.foundry?.utils?.randomID?.() ?? String(Math.random()).slice(2);
  const mu = master?.uuid ?? "";
  masterOf.set(groupId, mu);
  emitHook(CHOIR_START_HOOK, { groupId, masterName: master?.name ?? "", masterUuid: mu, powerName: power?.name ?? "", timeoutMs,
    choristers: (choristers ?? []).map(a => ({ uuid: a?.uuid ?? "", name: a?.name ?? "" })) }, mu);
  try { return await Promise.all((choristers ?? []).map(a => requestChoirConsent(a, master, power, { timeoutMs, groupId }))); }
  finally { groups.delete(groupId); masterOf.delete(groupId); }
}

/**
 * «Не ждать» (окно Хормейстера): досрочно завершить ожидание — неответившие
 * считаются отказом (статус "skipped"). id — groupId всего каста или requestId одного Хориста.
 * @returns {number} сколько ожиданий завершено
 */
export function skipChoirConsent(id) {
  const ids = groups.get(id) ?? [id];
  let n = 0;
  for (const rid of ids) {
    const w = pending.get(rid);
    if (w && !w.isDone()) { w.answer(false, "skipped"); n++; }
  }
  if (n || groups.has(id) || pending.has(id)) return n;
  // Ожидание живёт у другого клиента (ГМ смотрит зеркало) — просим хоста.
  const r = remote.get(id);
  if (!r) return 0;
  globalThis.game?.socket?.emit(SOCKET, { action: "choirConsentSkip", id, toUserId: r.hostUserId, fromUserId: globalThis.game?.user?.id });
  return [...remoteWaiting].filter(([rid, g]) => rid === id || g === id).length;
}

/** Зеркало окна (сокет): ГМ и владельцы Хормейстера видят те же события. */
export function onChoirConsentMirror(data, { user = globalThis.game?.user, master } = {}) {
  if (!data?.hook || !data.payload) return false;
  const m = master ?? globalThis.fromUuidSync?.(data.masterUuid);
  if (!shouldMirrorTo(user, data.hostUserId, m)) return false;
  const p = data.payload;
  const link = { hostUserId: data.hostUserId, groupId: p.groupId ?? "" };
  if (p.groupId) remote.set(p.groupId, link);
  if (p.requestId) {
    if (p.status === "waiting") { remote.set(p.requestId, link); remoteWaiting.set(p.requestId, p.groupId ?? ""); }
    else { remoteWaiting.delete(p.requestId); remote.delete(p.requestId); }
  }
  globalThis.Hooks?.callAll?.(data.hook, { ...p, remote: true, hostUserId: data.hostUserId, hostUserName: data.hostUserName ?? "" });
  return true;
}

/** Хост получил «Не ждать» от ГМа/владельца Хормейстера (сокет). */
export function onChoirConsentSkip(data, { users = globalThis.game?.users, master } = {}) {
  if (data?.toUserId !== globalThis.game?.user?.id) return 0;
  const from = users?.get?.(data.fromUserId) ?? [...(users ?? [])].find(u => u?.id === data.fromUserId);
  const m = master ?? globalThis.fromUuidSync?.(masterOf.get(data.id));
  if (!from || !(from.isGM || shouldMirrorTo(from, "", m))) return 0;
  return skipChoirConsent(data.id);
}

/** Показ вопроса владельцу (подменяется UI). */
export const CHOIR_CONSENT = {
  prompt: async (data) => {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!DialogV2) return false;
    return !!(await DialogV2.confirm({
      window: { title: "Психический Хор" }, rejectClose: false,
      content: `<p>${esc(data.masterName)} зовёт ${esc(data.choristerName)} в Психический Хор для «${esc(data.powerName)}». Войти в Хор? (ответ ждут ${Math.round(data.timeoutMs / 1000)} с)</p>`
    }));
  }
};

/** Владелец Хориста получил вопрос (сокет). */
export async function onChoirConsentAsk(data) {
  if (data?.toUserId !== globalThis.game?.user?.id) return;
  asked.set(data.requestId, { fromUserId: data.fromUserId });
  const res = await CHOIR_CONSENT.prompt(data);
  if (res === true || res === false) answerChoirConsent(data.requestId, res);
}

/** Ответ владельца — кнопкой карточки UI или из окна по умолчанию. */
export function answerChoirConsent(requestId, accepted) {
  const q = asked.get(requestId);
  if (!q) return false;
  asked.delete(requestId);
  globalThis.game?.socket?.emit(SOCKET, { action: "choirConsentAnswer", requestId, toUserId: q.fromUserId, accepted: !!accepted });
  return true;
}

/** Хормейстер получил ответ (сокет). */
export function onChoirConsentAnswer(data) {
  if (data?.toUserId !== globalThis.game?.user?.id) return;
  pending.get(data.requestId)?.answer(!!data.accepted);
}
