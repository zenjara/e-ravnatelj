import { cache } from "react";
import { getSession } from "@/lib/session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * The signed-in principal's stored contact e-mail, or null.
 *
 * Fail-safe by design: no session, a missing `email` column (migration 0016 not
 * applied yet), or any query error all resolve to null. Callers treat null as
 * "no address on file" and fall back to the manually typed reply-to, so this can
 * never block sending or break a page. Memoized per request via React `cache`
 * (same pattern as getCurrentSchool), so the DB is hit at most once per request.
 */
export const getCurrentUserEmail = cache(async (): Promise<string | null> => {
  try {
    const session = await getSession();
    if (!session) return null;

    const { data, error } = await getSupabaseAdmin()
      .from("users")
      .select("email")
      .eq("id", session.uid)
      .maybeSingle();

    if (error || !data) return null;
    const email = typeof data.email === "string" ? data.email.trim() : "";
    return email || null;
  } catch {
    return null;
  }
});
