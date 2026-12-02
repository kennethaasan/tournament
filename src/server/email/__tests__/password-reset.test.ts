import { beforeEach, describe, expect, test, vi } from "vitest";
import { sendPasswordResetEmail } from "@/server/email/password-reset";
import { sendEmailBestEffort } from "@/server/email/send-email";

vi.mock("@/server/email/send-email", () => ({
  sendEmailBestEffort: vi.fn(),
}));

const mockSendEmailBestEffort = vi.mocked(sendEmailBestEffort);

describe("sendPasswordResetEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("sends Norwegian text and HTML reset email with escaped link", async () => {
    mockSendEmailBestEffort.mockResolvedValue({ status: "sent" });

    const result = await sendPasswordResetEmail({
      toEmail: "lagleder@example.com",
      recipientName: "Ola <Nordmann>",
      resetUrl:
        "https://turnering.vanvikil.no/api/auth/reset-password/tok-123?callbackURL=https%3A%2F%2Fturnering.vanvikil.no%2Fauth%2Freset-password",
    });

    expect(result).toEqual({ status: "sent" });
    expect(mockSendEmailBestEffort).toHaveBeenCalledTimes(1);

    const payload = mockSendEmailBestEffort.mock.calls[0]?.[0];
    expect(payload?.toEmail).toBe("lagleder@example.com");
    expect(payload?.subject).toContain("Tilbakestill passordet ditt");
    expect(payload?.textBody).toContain("Hei Ola <Nordmann>!");
    expect(payload?.textBody).toContain("tok-123");
    expect(payload?.htmlBody).toContain("Hei Ola &lt;Nordmann&gt;!");
    expect(payload?.htmlBody).toContain("Tilbakestill passord");
    expect(payload?.context).toEqual({ kind: "password_reset" });
  });

  test("uses generic greeting when recipient name is omitted", async () => {
    mockSendEmailBestEffort.mockResolvedValue({ status: "skipped" });

    await sendPasswordResetEmail({
      toEmail: "user@example.com",
      resetUrl: "https://turnering.vanvikil.no/api/auth/reset-password/abc",
    });

    const payload = mockSendEmailBestEffort.mock.calls[0]?.[0];
    expect(payload?.textBody).toContain("Hei!");
  });
});
