import { escapeHtml } from "@/server/email/email-utils";
import {
  type SendEmailResult,
  sendEmailBestEffort,
} from "@/server/email/send-email";

export type PasswordResetEmailInput = {
  toEmail: string;
  recipientName?: string | null;
  resetUrl: string;
};

export async function sendPasswordResetEmail(
  input: PasswordResetEmailInput,
): Promise<SendEmailResult> {
  const greetingName = input.recipientName?.trim();
  const greeting = greetingName ? `Hei ${greetingName}!` : "Hei!";
  const subject = "Tilbakestill passordet ditt – Turneringsadmin";

  const textBody = [
    greeting,
    "",
    "Vi har mottatt en forespørsel om å tilbakestille passordet ditt i Turneringsadmin.",
    "",
    "Bruk lenken under for å velge et nytt passord:",
    input.resetUrl,
    "",
    "Lenken er gyldig i 1 time og kan kun brukes én gang.",
    "",
    "Hvis du ikke ba om å tilbakestille passordet, kan du trygt se bort fra denne e-posten.",
  ].join("\n");

  const safeUrl = escapeHtml(input.resetUrl);
  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #0f172a; max-width: 560px;">
      <p>${escapeHtml(greeting)}</p>
      <p>Vi har mottatt en forespørsel om å tilbakestille passordet ditt i <strong>Turneringsadmin</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 20px; background: #1d4ed8; color: #ffffff; font-weight: 600; border-radius: 8px; text-decoration: none;">
          Tilbakestill passord
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">
        Lenken er gyldig i 1 time og kan kun brukes én gang. Hvis knappen ikke fungerer, kan du kopiere og lime inn denne adressen i nettleseren din:
      </p>
      <p style="font-size: 12px; word-break: break-all; color: #334155;">${safeUrl}</p>
      <p style="font-size: 13px; color: #64748b; margin-top: 24px;">
        Hvis du ikke ba om å tilbakestille passordet, kan du trygt se bort fra denne e-posten.
      </p>
    </div>
  `;

  return sendEmailBestEffort({
    toEmail: input.toEmail,
    subject,
    textBody,
    htmlBody,
    context: {
      kind: "password_reset",
    },
  });
}
