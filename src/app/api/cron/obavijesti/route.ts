import { timingSafeEqual } from "node:crypto";
import { sendDueReminders } from "@/lib/obavijesti";
import { getServerEnv } from "@/lib/env";

/** Constant-time string compare that never short-circuits on length. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Compare against self so timing doesn't leak the length mismatch.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

// DB + outbound e-mail require the Node.js runtime; never statically cached.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Low volume expected; headroom for sending digests sequentially. (Hobby caps
// this lower, which is fine for a handful of principals.)
export const maxDuration = 60;

/**
 * GET /api/cron/obavijesti — the daily reminder pass (see vercel.json).
 *
 * Protected by CRON_SECRET: Vercel Cron sends it as `Authorization: Bearer
 * <CRON_SECRET>`. The route refuses to run when the secret is unset (so it is
 * never an open endpoint) or the header doesn't match. To trigger manually:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/obavijesti
 */
export async function GET(req: Request): Promise<Response> {
  const secret = getServerEnv("CRON_SECRET");
  if (!secret) {
    return Response.json({ error: "Cron nije konfiguriran." }, { status: 503 });
  }
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ error: "Zabranjeno." }, { status: 401 });
  }

  const summary = await sendDueReminders();
  // `disabled` (reminders not configured) is a no-op, not a run failure — keep it
  // 200 so Vercel Cron doesn't report a daily false alarm; 500 only on real errors.
  const status = summary.ok || summary.disabled ? 200 : 500;
  return Response.json(summary, { status });
}
