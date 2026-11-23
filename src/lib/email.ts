import "server-only";
import { getServerEnv } from "@/lib/env";

/**
 * Minimal e-mail sending via the Resend REST API (https://resend.com).
 *
 * No SDK dependency — a single `fetch` to their HTTP endpoint keeps the surface
 * tiny and version-free. Resend's free tier (3.000 / month, 100 / day) is more
 * than enough for the low volume of "contact the author" messages this app sends.
 *
 * Server-only: the API key must never reach the browser.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/** Default sender when `RESEND_FROM` is unset. Resend's shared onboarding domain
 *  works WITHOUT verifying a domain, but only delivers to the address that owns
 *  the Resend account — which here is the author (the recipient), so it's fine
 *  as a zero-setup default. Set `RESEND_FROM` to a verified-domain address
 *  (e.g. "e-Ravnatelj <asistent@e-ravnatelj.hr>") to send to anyone. */
const DEFAULT_FROM = "e-Ravnatelj <onboarding@resend.dev>";

/** True when e-mail sending is configured (an API key is present). */
export function emailEnabled(): boolean {
  return Boolean(getServerEnv("RESEND_API_KEY"));
}

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  /** Optional Reply-To so the recipient can answer the real sender directly. */
  replyTo?: string;
}

export type SendEmailResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string; disabled?: boolean };

/**
 * Send a plain-text e-mail. Never throws — returns a typed result so callers
 * can decide what to tell the user. `disabled: true` means "not configured"
 * (no API key), distinct from a real send failure.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = getServerEnv("RESEND_API_KEY");
  if (!apiKey) return { ok: false, error: "E-mail nije konfiguriran.", disabled: true };

  const from = getServerEnv("RESEND_FROM") ?? DEFAULT_FROM;

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      // Don't let a hung provider hold the request open indefinitely.
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("resend send failed:", res.status, detail.slice(0, 500));
      return { ok: false, error: `Slanje nije uspjelo (${res.status}).` };
    }

    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: data?.id ?? null };
  } catch (e) {
    console.error("resend send error:", e);
    return { ok: false, error: "Slanje nije uspjelo. Pokušajte ponovno." };
  }
}
