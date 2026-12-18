import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getRokovi } from "@/lib/rokovi-data";
import { nextOccurrence, rokRelative } from "@/lib/rokovnik";
import { daysBetween, fmtHr, todayZagreb } from "@/lib/school-calendar";
import { sendEmail } from "@/lib/email";
import { getServerEnv } from "@/lib/env";

/**
 * Daily e-mail reminders before important dates.
 *
 * Two sources: global legal deadlines (`rokovi`) and a principal's own school
 * dates (`school_dates`). Each principal opts in per source (users.notify_* ).
 * Reminders fire at three lead windows — 15, 7 and 1 day before — and every send
 * is recorded in `obavijesti_log`, whose UNIQUE key makes each (principal, event,
 * date, window) fire at most once. That keeps the job idempotent: safe to re-run,
 * and it still catches up a window if a day was missed.
 *
 * The whole engine is fail-safe: a missing migration, a DB error, or one bad
 * principal never throws — the run just reports what it managed to do.
 */

/** Lead windows in days, ascending. */
const LEADS = [1, 7, 15] as const;
const MAX_LEAD = 15;

/**
 * The reminder window a date currently falls in: the tightest (smallest) lead
 * that still contains `daysUntil`. Returns null when the date is in the past or
 * further away than the widest window. As the date approaches, the bucket steps
 * 15 → 7 → 1, and the dedup log sends each step once.
 *   daysUntil 15→15, 8→15, 7→7, 2→7, 1→1, 0→1, 16→null, -1→null
 */
export function bucketFor(daysUntil: number): number | null {
  if (daysUntil < 0 || daysUntil > MAX_LEAD) return null;
  for (const L of LEADS) if (daysUntil <= L) return L;
  return null;
}

/** ISO date `n` days after `iso` (UTC math; dates are plain calendar days). */
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

interface DueItem {
  izvor: "rok" | "skolski";
  kljuc: string;
  datum: string; // ISO
  datumHr: string;
  naslov: string;
  daysUntil: number;
  lead: number;
}

export interface ObavijestiSummary {
  ok: boolean;
  today: string;
  /** Opted-in principals with an e-mail that were considered. */
  principals: number;
  /** Digest e-mails actually sent. */
  emailsSent: number;
  /** Individual reminders successfully logged (across all digests). */
  itemsLogged: number;
  /** Reminders sent but whose dedup log write failed (may re-send next run). */
  logFailed: number;
  /** Principals whose digest failed to send. */
  failed: number;
  disabled?: boolean;
  note?: string;
}

/** Build one principal's digest text from their due reminders. */
function buildDigest(items: DueItem[]): { subject: string; text: string } {
  const sorted = [...items].sort((a, b) => a.datum.localeCompare(b.datum));
  const lines = sorted.map(
    (it) => `• ${it.naslov} — ${it.datumHr} (${rokRelative(it.daysUntil)})`,
  );
  const subject =
    sorted.length === 1
      ? `Podsjetnik: ${sorted[0].naslov} — ${rokRelative(sorted[0].daysUntil)}`
      : `Podsjetnik: ${sorted.length} nadolazeća roka`;
  const text = [
    "Poštovani,",
    "",
    "podsjećamo na nadolazeće važne datume:",
    "",
    ...lines,
    "",
    "Detalje možete vidjeti u aplikaciji e-Ravnatelj (Kalendar).",
    "",
    "—",
    "e-Ravnatelj",
    "Ove obavijesti možete isključiti u Postavkama.",
  ].join("\n");
  return { subject, text };
}

/**
 * Run the daily reminder pass. Call once a day (cron). `todayIso` defaults to
 * today in Europe/Zagreb — pass an explicit date only for testing.
 */
export async function sendDueReminders(
  todayIso: string = todayZagreb(),
): Promise<ObavijestiSummary> {
  const empty: ObavijestiSummary = {
    ok: true,
    today: todayIso,
    principals: 0,
    emailsSent: 0,
    itemsLogged: 0,
    logFailed: 0,
    failed: 0,
  };

  if (!getServerEnv("RESEND_API_KEY")) {
    return { ...empty, ok: false, disabled: true, note: "RESEND_API_KEY nije postavljen." };
  }

  const sb = getSupabaseAdmin();

  // Opted-in principals with an e-mail. If the notify_* columns don't exist yet
  // (migration 0017 not applied), this errors and we bail out cleanly.
  const { data: usersData, error: usersErr } = await sb
    .from("users")
    .select("id, email, notify_rokovi, notify_school_dates")
    .not("email", "is", null)
    .or("notify_rokovi.eq.true,notify_school_dates.eq.true");

  if (usersErr) {
    return { ...empty, ok: false, note: usersErr.message.slice(0, 300) };
  }

  const principals = (usersData ?? []).filter(
    (u) => typeof u.email === "string" && u.email.trim(),
  );
  if (principals.length === 0) return empty;

  // Global deadlines → concrete upcoming date + bucket (computed once, shared).
  const rokDue = (await getRokovi())
    .map((r) => {
      const datum = nextOccurrence(r.md, todayIso);
      const daysUntil = daysBetween(todayIso, datum);
      return { slug: r.slug, naziv: r.naziv, datum, daysUntil, lead: bucketFor(daysUntil) };
    })
    .filter((x): x is typeof x & { lead: number } => x.lead !== null);

  const horizon = addDays(todayIso, MAX_LEAD);
  let emailsSent = 0;
  let itemsLogged = 0;
  let logFailed = 0;
  let failed = 0;

  for (const p of principals) {
    try {
      const email = (p.email as string).trim();
      const due: DueItem[] = [];

      if (p.notify_rokovi) {
        for (const x of rokDue) {
          due.push({
            izvor: "rok",
            kljuc: x.slug,
            datum: x.datum,
            datumHr: fmtHr(x.datum),
            naslov: x.naziv,
            daysUntil: x.daysUntil,
            lead: x.lead,
          });
        }
      }

      if (p.notify_school_dates) {
        const { data: sd } = await sb
          .from("school_dates")
          .select("id, d, label")
          .eq("user_id", p.id)
          .gte("d", todayIso)
          .lte("d", horizon);
        for (const row of sd ?? []) {
          const datum = String(row.d);
          const daysUntil = daysBetween(todayIso, datum);
          const lead = bucketFor(daysUntil);
          if (lead === null) continue;
          due.push({
            izvor: "skolski",
            kljuc: String(row.id),
            datum,
            datumHr: fmtHr(datum),
            naslov: String(row.label || "Važan datum"),
            daysUntil,
            lead,
          });
        }
      }

      if (due.length === 0) continue;

      // Drop reminders already sent (dedup). One query per principal: all future
      // log rows, matched by a composite key in memory.
      const { data: logRows } = await sb
        .from("obavijesti_log")
        .select("izvor, kljuc, datum, lead_days")
        .eq("user_id", p.id)
        .gte("datum", todayIso);
      const sent = new Set(
        (logRows ?? []).map((r) => `${r.izvor}|${r.kljuc}|${r.datum}|${r.lead_days}`),
      );
      const fresh = due.filter(
        (it) => !sent.has(`${it.izvor}|${it.kljuc}|${it.datum}|${it.lead}`),
      );
      if (fresh.length === 0) continue;

      const { subject, text } = buildDigest(fresh);
      const res = await sendEmail({ to: email, subject, text });
      if (!res.ok) {
        failed++;
        continue;
      }
      emailsSent++;

      // Record what we sent. upsert + ignoreDuplicates guards against a re-run
      // racing in the same day; a logging error doesn't undo the delivered mail.
      const rows = fresh.map((it) => ({
        user_id: p.id,
        izvor: it.izvor,
        kljuc: it.kljuc,
        datum: it.datum,
        lead_days: it.lead,
        email,
        provider_id: res.id,
      }));
      const { error: insErr } = await sb
        .from("obavijesti_log")
        .upsert(rows, {
          onConflict: "user_id,izvor,kljuc,datum,lead_days",
          ignoreDuplicates: true,
        });
      if (insErr) {
        // Mail went out but the dedup record didn't land → it may re-send next
        // run. Surface it in the summary rather than counting it as logged.
        console.error("obavijesti_log upsert:", insErr.message);
        logFailed += rows.length;
      } else {
        itemsLogged += rows.length;
      }
    } catch (e) {
      failed++;
      console.error("sendDueReminders principal error:", e);
    }
  }

  return { ok: true, today: todayIso, principals: principals.length, emailsSent, itemsLogged, logFailed, failed };
}

export interface NotifySettings {
  rokovi: boolean;
  schoolDates: boolean;
  /** The e-mail reminders would be sent to (migration 0016), or null. */
  email: string | null;
}

/**
 * The signed-in principal's notification settings. Fail-safe: any error or a
 * not-yet-applied migration yields all-off with no e-mail, so the settings page
 * always renders.
 */
export async function getNotifySettings(uid: string): Promise<NotifySettings> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("users")
      .select("email, notify_rokovi, notify_school_dates")
      .eq("id", uid)
      .maybeSingle();
    if (error || !data) return { rokovi: false, schoolDates: false, email: null };
    const email = typeof data.email === "string" ? data.email.trim() : "";
    return {
      rokovi: !!data.notify_rokovi,
      schoolDates: !!data.notify_school_dates,
      email: email || null,
    };
  } catch {
    return { rokovi: false, schoolDates: false, email: null };
  }
}
