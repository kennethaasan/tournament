import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { db } from "@/server/db/client";
import { accounts, sessions, users, verifications } from "@/server/db/schema";

const mockSendPasswordResetEmail = vi.fn().mockResolvedValue({
  status: "sent",
});

vi.mock("better-auth/next-js", () => ({
  nextCookies: vi.fn(() => ({})),
}));

vi.mock("@/server/email/password-reset", () => ({
  sendPasswordResetEmail: mockSendPasswordResetEmail,
}));

vi.mock("@/lib/logger/powertools", () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
    appendKeys: vi.fn(),
    removeKeys: vi.fn(),
  },
}));

let auth: typeof import("@/server/auth").auth;

const loadAuthModule = async () => {
  vi.resetModules();
  const module = await import("@/server/auth");
  auth = module.auth;
};

beforeEach(async () => {
  vi.clearAllMocks();
  await loadAuthModule();
  await db.delete(verifications);
  await db.delete(sessions);
  await db.delete(accounts);
  await db.delete(users);
});

describe("password reset integration", () => {
  test("sends reset email, resets password, revokes existing sessions, and prevents token reuse", async () => {
    const signUpResult = await auth.api.signUpEmail({
      body: {
        email: "lagleder@example.com",
        password: "OldPassword123!",
        name: "Ola Lagleder",
      },
    });

    const initialSessions = await db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, signUpResult.user.id));
    expect(initialSessions.length).toBeGreaterThan(0);

    const requestRes = await auth.api.requestPasswordReset({
      body: {
        email: "lagleder@example.com",
        redirectTo: "http://localhost:3000/auth/reset-password",
      },
    });
    expect(requestRes.status).toBe(true);
    expect(mockSendPasswordResetEmail).toHaveBeenCalledTimes(1);

    const emailCall = mockSendPasswordResetEmail.mock.calls[0]?.[0] as {
      toEmail: string;
      recipientName: string;
      resetUrl: string;
    };
    expect(emailCall.toEmail).toBe("lagleder@example.com");
    expect(emailCall.recipientName).toBe("Ola Lagleder");
    expect(emailCall.resetUrl).toContain("/reset-password/");

    const tokenMatch = emailCall.resetUrl.match(/\/reset-password\/([^?]+)/);
    const token = tokenMatch?.[1];
    expect(token).toBeTruthy();

    // Reset password using the token
    const resetRes = await auth.api.resetPassword({
      body: {
        newPassword: "NewStrongPassword456!",
        token: token as string,
      },
    });
    expect(resetRes.status).toBe(true);

    // Existing sessions must be revoked
    const remainingSessions = await db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, signUpResult.user.id));
    expect(remainingSessions).toHaveLength(0);

    // Old password no longer works
    await expect(
      auth.api.signInEmail({
        body: {
          email: "lagleder@example.com",
          password: "OldPassword123!",
        },
      }),
    ).rejects.toThrow();

    // New password works
    const signInRes = await auth.api.signInEmail({
      body: {
        email: "lagleder@example.com",
        password: "NewStrongPassword456!",
      },
    });
    expect(signInRes.user.email).toBe("lagleder@example.com");

    // Token cannot be reused
    await expect(
      auth.api.resetPassword({
        body: {
          newPassword: "AnotherPassword789!",
          token: token as string,
        },
      }),
    ).rejects.toThrow();
  });

  test("returns generic success without sending email for unknown address", async () => {
    const requestRes = await auth.api.requestPasswordReset({
      body: {
        email: "finnes-ikke@example.com",
        redirectTo: "http://localhost:3000/auth/reset-password",
      },
    });

    expect(requestRes.status).toBe(true);
    expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
  });
});
