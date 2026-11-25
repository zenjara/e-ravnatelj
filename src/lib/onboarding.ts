import "server-only";
import { cache } from "react";
import { requireSession } from "@/lib/session";
import { getCurrentSchool } from "@/lib/school";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * First-login onboarding status for the current principal.
 *
 * Every checklist step is DERIVED from real data, so the list is always true to
 * what the principal has actually done (and stays correct if they come back to
 * it later). Only "has the welcome animation played" is a stored flag
 * (users.onboarding_seen_at, migration 0015).
 *
 * Fully fail-safe: any query error (e.g. a migration not yet applied) degrades
 * to a sensible default so neither the nav nor login ever breaks.
 */

export interface OnboardingStatus {
  steps: {
    /** Added at least one school-specific important date. */
    dates: boolean;
    /** Imported the staff roster from e-Matica. */
    teachers: boolean;
    /** Tried the legal assistant at least once. */
    asked: boolean;
  };
  /** Number of completed steps. */
  completed: number;
  /** Total number of steps. */
  total: number;
  /** True when every step is done. */
  allDone: boolean;
  /** False only when we positively know the welcome hasn't played yet. */
  seenWelcome: boolean;
  /** Public principal name (schools.ravnatelj), for the greeting. May be null. */
  principalName: string | null;
  /** School name, for the greeting. */
  schoolName: string | null;
}

/** Count rows with a filter; returns 0 on any error (fail-safe). */
async function countRows(
  table: string,
  column: string,
  value: string,
): Promise<number> {
  try {
    const { count, error } = await getSupabaseAdmin()
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq(column, value);
    if (error || typeof count !== "number") return 0;
    return count;
  } catch {
    return 0;
  }
}

export const getOnboardingStatus = cache(
  async (): Promise<OnboardingStatus> => {
    const session = await requireSession();
    const school = await getCurrentSchool().catch(() => null);

    // Has the welcome animation already played? Unknown/error → treat as "yes"
    // so a missing column (migration 0015 not applied) never re-triggers it.
    let seenWelcome = true;
    try {
      const { data, error } = await getSupabaseAdmin()
        .from("users")
        .select("onboarding_seen_at")
        .eq("id", session.uid)
        .maybeSingle();
      if (!error && data && data.onboarding_seen_at == null) seenWelcome = false;
    } catch {
      seenWelcome = true;
    }

    const [dateCount, teacherCount, askCount] = await Promise.all([
      countRows("school_dates", "user_id", session.uid),
      school ? countRows("teachers", "school_id", school.id) : Promise.resolve(0),
      countRows("ask_log", "user_id", session.uid),
    ]);

    const steps = {
      dates: dateCount > 0,
      teachers: teacherCount > 0,
      asked: askCount > 0,
    };
    const completed = Object.values(steps).filter(Boolean).length;
    const total = Object.keys(steps).length;

    return {
      steps,
      completed,
      total,
      allDone: completed === total,
      seenWelcome,
      principalName: school?.ravnatelj?.trim() || null,
      schoolName: school?.naziv ?? session.school ?? null,
    };
  },
);

/** Lightweight nav badge data (counts only), reusing the memoized full status. */
export async function getOnboardingProgress(): Promise<{
  completed: number;
  total: number;
  allDone: boolean;
}> {
  const s = await getOnboardingStatus();
  return { completed: s.completed, total: s.total, allDone: s.allDone };
}
