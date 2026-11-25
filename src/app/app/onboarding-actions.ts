"use server";

import { requireSession } from "@/lib/session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Mark the animated welcome as seen for the current principal, so it plays
 * exactly once. Fail-open: if the column doesn't exist yet (migration 0015 not
 * applied) or the write fails, we swallow the error — the worst case is the
 * welcome showing again on the next first-login redirect, never a broken page.
 */
export async function markWelcomeSeen(): Promise<void> {
  try {
    const session = await requireSession();
    await getSupabaseAdmin()
      .from("users")
      .update({ onboarding_seen_at: new Date().toISOString() })
      .eq("id", session.uid)
      .is("onboarding_seen_at", null);
  } catch (e) {
    console.error("markWelcomeSeen:", e);
  }
}
