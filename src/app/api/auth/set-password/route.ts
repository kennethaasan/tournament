import { APIError } from "better-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createProblem } from "@/lib/errors/problem";
import { createApiHandler } from "@/server/api/handler";
import { auth } from "@/server/auth";

const setPasswordSchema = z.object({
  new_password: z.string().min(8).max(128),
});

export const POST = createApiHandler(
  async ({ request }) => {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw createProblem({
        type: "https://tournament.app/problems/invalid-json",
        title: "Ugyldig forespørsel",
        status: 400,
        detail: "Forespørselen inneholdt ugyldig JSON.",
      });
    }

    const parsed = setPasswordSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw createProblem({
        type: "https://tournament.app/problems/validation-error",
        title: "Ugyldig passord",
        status: 400,
        detail: "Passordet må være mellom 8 og 128 tegn.",
      });
    }

    try {
      await auth.api.setPassword({
        body: {
          newPassword: parsed.data.new_password,
        },
        headers: request.headers,
      });

      return NextResponse.json({ status: true }, { status: 200 });
    } catch (error) {
      if (error instanceof APIError) {
        const code =
          typeof error.body === "object" && error.body && "code" in error.body
            ? String(error.body.code)
            : "";
        if (code.includes("PASSWORD_ALREADY_SET")) {
          throw createProblem({
            type: "https://tournament.app/problems/auth/password-already-set",
            title: "Passord allerede satt",
            status: 409,
            detail: "Denne kontoen har allerede et passord.",
          });
        }
        throw createProblem({
          type: "https://tournament.app/problems/auth/set-password-failed",
          title: "Kunne ikke lagre passord",
          status: 400,
          detail: error.message || "Kunne ikke lagre passordet. Prøv igjen.",
        });
      }
      throw error;
    }
  },
  {
    requireAuth: true,
  },
);
