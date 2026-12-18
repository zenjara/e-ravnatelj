"use server";

import { requireSession } from "@/lib/session";
import { getCurrentSchool } from "@/lib/school";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export interface SaveNotifyState {
  ok?: boolean;
  error?: string;
}

/**
 * Save the school's evidence-header fields (Matični broj, OIB, ime tajnice).
 * Session-scoped to the principal's own school. Fail-safe: typed error instead
 * of throwing. Requires migration 0018 (new columns); before it, the update
 * errors and a friendly message is returned.
 */
export async function saveSchoolMeta(input: {
  maticni_broj: string;
  oib: string;
  tajnik: string;
}): Promise<SaveNotifyState> {
  await requireSession();
  const school = await getCurrentSchool();
  if (!school) return { error: "Vašem računu nije dodijeljena škola." };
  const trim = (s: string) => s.trim().slice(0, 120) || null;
  try {
    const { error } = await getSupabaseAdmin()
      .from("schools")
      .update({
        maticni_broj: trim(input.maticni_broj),
        oib: trim(input.oib),
        tajnik: trim(input.tajnik),
      })
      .eq("id", school.id);
    if (error) {
      console.error("saveSchoolMeta:", error.message);
      return { error: "Spremanje nije uspjelo. Provjerite je li primijenjena migracija 0018." };
    }
    return { ok: true };
  } catch (e) {
    console.error("saveSchoolMeta:", e);
    return { error: "Došlo je do greške. Pokušajte ponovno." };
  }
}

/**
 * Save the principal's notification opt-ins. Server-side and session-scoped —
 * a principal can only change their own row. Fail-safe: returns a typed error
 * instead of throwing (except the session redirect, which must propagate).
 */
export async function saveNotifySettings(input: {
  rokovi: boolean;
  schoolDates: boolean;
}): Promise<SaveNotifyState> {
  const session = await requireSession();
  try {
    const { error } = await getSupabaseAdmin()
      .from("users")
      .update({
        notify_rokovi: !!input.rokovi,
        notify_school_dates: !!input.schoolDates,
      })
      .eq("id", session.uid);
    if (error) {
      console.error("saveNotifySettings:", error.message);
      return { error: "Spremanje nije uspjelo. Pokušajte ponovno." };
    }
    return { ok: true };
  } catch (e) {
    console.error("saveNotifySettings:", e);
    return { error: "Došlo je do greške. Pokušajte ponovno." };
  }
}
