// module/apps/choir-consent-card.mjs
// ════════════════════════════════════════════════════════════════════════════
//  КАРТОЧКА «🎶 ЗОВ В ПСИХИЧЕСКИЙ ХОР» (макет Псайканы, Хор — вариант Б,
//  Сергей 30.11). Логика ожидания — у Кода (combat/choir-consent.mjs): на
//  клиенте игрока-владельца Хориста он зовёт CHOIR_CONSENT.prompt(data).
//  Здесь prompt подменён карточкой в чат — шёпотом этому игроку и ГМу:
//  пояснение, «✓ Войти в Хор» / «✕ Отказаться», обратный отсчёт; по
//  истечении — «время вышло», кнопки гаснут. prompt возвращает null, ответ
//  уходит кнопкой через answerChoirConsent (только у адресата — у ГМа карточка
//  для сведения).
// ════════════════════════════════════════════════════════════════════════════

import { CHOIR_CONSENT, answerChoirConsent } from "../combat/choir-consent.mjs";

import { esc } from "../helpers/utils.mjs";

/** Секунды до конца (не меньше 0). */
export function consentSecondsLeft(expiresAt, now) {
  return Math.max(0, Math.ceil((Number(expiresAt) - Number(now)) / 1000));
}

/** HTML карточки (чистая функция — для теста). */
export function choirConsentCardHtml({ requestId, masterName, choristerName, powerName, expiresAt, answerUserId, timeoutMs }) {
  const s = Math.round((Number(timeoutMs) || 60000) / 1000);
  return `<div class="wh-roll-result choir-consent-card" data-request-id="${esc(requestId)}"
      data-answer-user="${esc(answerUserId)}" data-expires="${Number(expiresAt) || 0}">
    <div class="roll-header">🎶 Зов в Психический Хор</div>
    <div class="roll-threshold">Хормейстер <b>${esc(masterName)}</b> зовёт <b>${esc(choristerName)}</b> в Хор${powerName ? ` — «${esc(powerName)}»` : ""}.</div>
    <div class="choir-consent-note">Пока ${esc(choristerName)} в Хоре, он не проявляет и не поддерживает психосилы — и до конца своего Хода после выхода. ${esc(masterName)} получает +1 к ПР за каждого Хориста.</div>
    <div class="choir-consent-timer">⏳ осталось <b class="choir-consent-left">${s}</b> с · молчание — отказ</div>
    <div class="choir-consent-buttons">
      <button type="button" class="choir-consent-yes">✓ Войти в Хор</button>
      <button type="button" class="choir-consent-no">✕ Отказаться</button>
    </div>
    <div class="choir-consent-result"></div>
  </div>`;
}

const CLOSED = new Map(); // requestId → текст итога (на этом клиенте)

function closeCard(card, text) {
  card.classList.add("is-closed");
  for (const b of card.querySelectorAll("button")) b.disabled = true;
  card.querySelector(".choir-consent-timer")?.remove();
  const out = card.querySelector(".choir-consent-result");
  if (out && text) out.textContent = text;
}

function bindCard(root) {
  const card = root?.querySelector?.(".choir-consent-card");
  if (!card || card.dataset.bound) return;
  card.dataset.bound = "1";
  const requestId = card.dataset.requestId;
  const expiresAt = Number(card.dataset.expires) || 0;
  const mine = card.dataset.answerUser === game.user?.id;
  if (!mine) card.querySelector(".choir-consent-buttons")?.remove(); // у ГМа — для сведения

  const left = card.querySelector(".choir-consent-left");
  const tick = () => {
    if (CLOSED.has(requestId)) { closeCard(card, CLOSED.get(requestId)); return false; }
    const s = consentSecondsLeft(expiresAt, Date.now());
    if (s <= 0) { closeCard(card, "✕ время вышло — в Хор не вошёл"); return false; }
    if (left) left.textContent = String(s);
    return true;
  };
  if (tick()) {
    const iv = setInterval(() => { if (!card.isConnected || !tick()) clearInterval(iv); }, 1000);
  }
  const send = accept => {
    if (consentSecondsLeft(expiresAt, Date.now()) <= 0) return;
    const ok = answerChoirConsent(requestId, accept);
    const text = !ok ? "✕ запрос уже закрыт" : (accept ? "✓ ответ отправлен: вхожу в Хор" : "✕ ответ отправлен: отказ");
    CLOSED.set(requestId, text);
    closeCard(card, text);
  };
  card.querySelector(".choir-consent-yes")?.addEventListener("click", () => send(true));
  card.querySelector(".choir-consent-no")?.addEventListener("click", () => send(false));
}

/** Подмена показа вопроса Кода: карточка в чат, ответ — кнопками. */
async function promptCard(data) {
  const timeoutMs = Number(data?.timeoutMs) || 60000;
  const gmIds = game.users.filter(u => u.isGM && u.id !== game.user.id).map(u => u.id);
  await ChatMessage.create({
    speaker: { alias: data?.masterName || "Хормейстер" },
    whisper: [game.user.id, ...gmIds],
    content: choirConsentCardHtml({ ...data, timeoutMs, expiresAt: Date.now() + timeoutMs, answerUserId: game.user.id })
  });
  return null;
}

// Модуль импортирует лист, а его — тесты без Foundry: хуки только при живом ядре.
if (globalThis.Hooks) {
  Hooks.once("init", () => { CHOIR_CONSENT.prompt = promptCard; });
  Hooks.on("renderChatMessageHTML", (_msg, html) => bindCard(html instanceof HTMLElement ? html : html?.[0]));
}
