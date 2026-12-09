import { describe, it, expect } from "vitest";
import { choirConsentCardHtml, consentSecondsLeft } from "../../module/apps/choir-consent-card.mjs";

describe("карточка «Зов в Психический Хор»", () => {
  it("называет Хормейстера, Хориста, силу, пояснение и обе кнопки; отсчёт по timeoutMs", () => {
    const html = choirConsentCardHtml({ requestId: "r1", masterName: "Сол <Гореш>", choristerName: "Вирд", powerName: "Огненный Шторм",
      expiresAt: 61000, answerUserId: "u2", timeoutMs: 60000 });
    expect(html).toContain("🎶 Зов в Психический Хор");
    expect(html).toContain("Сол &lt;Гореш&gt;");
    expect(html).toContain("«Огненный Шторм»");
    expect(html).toContain("не проявляет и не поддерживает психосилы");
    expect(html).toContain("+1 к ПР");
    expect(html).toContain("✓ Войти в Хор");
    expect(html).toContain("✕ Отказаться");
    expect(html).toContain('data-answer-user="u2"');
    expect(html).toContain('<b class="choir-consent-left">60</b>');
  });

  it("отсчёт: округление вверх, после срока 0", () => {
    expect(consentSecondsLeft(61000, 1000)).toBe(60);
    expect(consentSecondsLeft(61000, 60500)).toBe(1);
    expect(consentSecondsLeft(61000, 70000)).toBe(0);
  });
});
