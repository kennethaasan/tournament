import { beforeEach, describe, expect, it, vi } from "vitest";

const loadEnv = async () => (await import("@/env")).env;
const loadShouldSendEmails = async () =>
  (await import("@/server/email/ses")).shouldSendEmails;

beforeEach(() => {
  vi.resetModules();
});

describe.each(["SES_ENABLED", "CI"] as const)("env.%s", (name) => {
  it.each(["false", "0"])('parses "%s" as false', async (value) => {
    vi.stubEnv(name, value);

    expect((await loadEnv())[name]).toBe(false);
  });

  it.each(["true", "1"])('parses "%s" as true', async (value) => {
    vi.stubEnv(name, value);

    expect((await loadEnv())[name]).toBe(true);
  });
});

describe("env.SES_ENABLED defaults and validation", () => {
  it.each([undefined, ""])("is false when set to %j", async (value) => {
    vi.stubEnv("SES_ENABLED", value);

    expect((await loadEnv()).SES_ENABLED).toBe(false);
  });

  it("rejects unrecognised values instead of guessing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("SES_ENABLED", "treu");

    await expect(loadEnv()).rejects.toThrow("Invalid environment variables");
  });
});

describe("email switch in production", () => {
  it.each([
    { value: "false", expected: false },
    { value: "true", expected: true },
  ])('SES_ENABLED="$value" gives $expected', async ({ value, expected }) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SES_ENABLED", value);

    const shouldSendEmails = await loadShouldSendEmails();

    expect(shouldSendEmails()).toBe(expected);
  });
});
