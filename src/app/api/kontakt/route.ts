import { getSession } from "@/lib/session";
import { getCurrentSchool } from "@/lib/school";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getServerEnv } from "@/lib/env";
import { getCurrentUserEmail } from "@/lib/user";
import { emailEnabled, sendEmail } from "@/lib/email";

// node:crypto (session) + outbound fetch require the Node.js runtime.
export const runtime = "nodejs";

/** Max contact e-mails one principal may send per calendar day (abuse / quota
 *  guard; the author is the only recipient, so this stays generous). */
const KONTAKT_DAILY_LIMIT = (() => {
  const n = Math.trunc(Number(process.env.KONTAKT_DAILY_LIMIT));
  return Number.isFinite(n) && n > 0 ? n : 20;
})();

const SUBJECT_MAX = 200;
const BODY_MAX = 8000;
const REPLYTO_MAX = 200;

// Pragmatic e-mail check — enough to reject obvious junk in the optional
// reply-to field without over-policing valid addresses.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/**
 * POST /api/kontakt — body: { subject, body, replyTo? }
 *
 * Sends a principal's "contact the author" message from the app to the author's
 * inbox. Requires an authenticated session. The AI answer, if attached, was put
 * into `body` on the client; this route adds no new content beyond a small
 * footer identifying the sender (school + username), so the author has context.
 */
export async function POST(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return Response.json({ error: "Niste prijavljeni." }, { status: 401 });
  }

  if (!emailEnabled()) {
    return Response.json(
      { error: "Slanje e-maila trenutno nije dostupno.", disabled: true },
      { status: 503 },
    );
  }

  const to = getServerEnv("SUPPORT_EMAIL") ?? process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  if (!to) {
    return Response.json(
      { error: "Primatelj nije konfiguriran.", disabled: true },
      { status: 503 },
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Neispravan zahtjev." }, { status: 400 });
  }

  const subject = str(payload.subject).slice(0, SUBJECT_MAX);
  const body = str(payload.body).slice(0, BODY_MAX);
  const replyToRaw = str(payload.replyTo).slice(0, REPLYTO_MAX);
  let replyTo = replyToRaw && EMAIL_RE.test(replyToRaw) ? replyToRaw : undefined;

  if (!subject || !body) {
    return Response.json({ error: "Predmet i poruka su obavezni." }, { status: 400 });
  }
  if (replyToRaw && !replyTo) {
    return Response.json({ error: "Neispravna e-mail adresa za odgovor." }, { status: 400 });
  }

  // If the principal didn't type a reply-to, fall back to the e-mail stored on
  // their account (migration 0016). This is what lets the author reply straight
  // to the right person. Fail-safe: getCurrentUserEmail() is null when there's
  // no column/value, in which case we simply send without a reply-to.
  if (!replyTo) {
    const stored = await getCurrentUserEmail();
    if (stored && EMAIL_RE.test(stored)) replyTo = stored;
  }

  // Daily per-user cap. Counts today's sends; fails OPEN (a DB hiccup or a
  // not-yet-applied migration must not block a legitimate message).
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const { count, error } = await getSupabaseAdmin()
      .from("kontakt_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.uid)
      .gte("created_at", startOfToday.toISOString());
    if (!error && typeof count === "number" && count >= KONTAKT_DAILY_LIMIT) {
      return Response.json(
        { error: "Dosegnut je dnevni limit poruka. Pokušajte ponovno sutra." },
        { status: 429 },
      );
    }
  } catch (e) {
    console.error("kontakt_log count:", e);
  }

  // Footer so the author knows who wrote and how to reply — appended server-side
  // (authoritative), never taken from client input.
  const footerLines = ["", "—", `Pošiljatelj: ${session.usr || "ravnatelj"} · ${session.school || "škola"}`];
  if (replyTo) footerLines.push(`Za odgovor: ${replyTo}`);
  const text = `${body}\n${footerLines.join("\n")}`;

  const result = await sendEmail({ to, subject, text, replyTo });
  if (!result.ok) {
    return Response.json(
      { error: result.error, disabled: result.disabled },
      { status: result.disabled ? 503 : 502 },
    );
  }

  // Audit trail (fail-open: the message is already delivered, so a logging error
  // must not turn a successful send into a user-facing failure).
  try {
    const school = await getCurrentSchool().catch(() => null);
    await getSupabaseAdmin().from("kontakt_log").insert({
      user_id: session.uid,
      school_id: school?.id ?? null,
      username: session.usr || null,
      school: session.school || null,
      reply_to: replyTo ?? null,
      predmet: subject,
      poruka: text,
      provider_id: result.id,
    });
  } catch (e) {
    console.error("kontakt_log insert:", e);
  }

  return Response.json({ ok: true });
}
