import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { requestPasswordReset, resetPassword } from "@/lib/auth-client";
import { ForgotPasswordForm } from "../forgot-password/forgot-password-form";
import { ResetPasswordForm } from "../reset-password/reset-password-form";

let mockParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockParams,
}));

vi.mock("@/lib/auth-client", () => ({
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));

describe("ForgotPasswordForm", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = new URLSearchParams();
  });

  test("pre-fills email from query string, calls requestPasswordReset, and shows confirmation", async () => {
    mockParams = new URLSearchParams("email=lagleder@example.com");
    vi.mocked(requestPasswordReset).mockResolvedValue({
      data: { status: true },
      error: null,
    } as never);

    render(<ForgotPasswordForm />);

    const emailInput = screen.getByLabelText("E-post");
    expect(emailInput).toHaveValue("lagleder@example.com");

    fireEvent.click(
      screen.getByRole("button", { name: /Send tilbakestillingslenke/i }),
    );

    await waitFor(() => {
      expect(requestPasswordReset).toHaveBeenCalledWith({
        email: "lagleder@example.com",
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
    });

    expect(
      screen.getByRole("heading", { name: /Sjekk e-posten din/i }),
    ).toBeInTheDocument();
  });
});

describe("ResetPasswordForm", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = new URLSearchParams();
  });

  test("shows invalid link state when token is missing or error=INVALID_TOKEN", () => {
    mockParams = new URLSearchParams("error=INVALID_TOKEN");

    render(<ResetPasswordForm />);

    expect(
      screen.getByRole("heading", { name: /Ugyldig eller utløpt lenke/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Be om ny lenke/i }),
    ).toHaveAttribute("href", "/auth/forgot-password");
  });

  test("validates password confirmation and submits new password with token", async () => {
    mockParams = new URLSearchParams("token=valid-token-123");
    vi.mocked(resetPassword).mockResolvedValue({
      data: { status: true },
      error: null,
    } as never);

    render(<ResetPasswordForm />);

    fireEvent.change(screen.getByLabelText("Nytt passord"), {
      target: { value: "NyttPassord123!" },
    });
    fireEvent.change(screen.getByLabelText("Bekreft nytt passord"), {
      target: { value: "FeilMatch123!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Lagre nytt passord/i }),
    );

    expect(
      screen.getByText("Passordene stemmer ikke overens."),
    ).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Bekreft nytt passord"), {
      target: { value: "NyttPassord123!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Lagre nytt passord/i }),
    );

    await waitFor(() => {
      expect(resetPassword).toHaveBeenCalledWith({
        newPassword: "NyttPassord123!",
        token: "valid-token-123",
      });
    });

    expect(
      screen.getByRole("heading", { name: /Passordet er oppdatert/i }),
    ).toBeInTheDocument();
  });
});
