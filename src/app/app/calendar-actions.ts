"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { SchoolDate } from "@/lib/school-calendar";

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Load the current school's own calendar dates (for the logged-in principal). */
export async function getSchoolDates(): Promise<SchoolDate[]> {
  const session = await requireSession();
  const supabase = getSupabaseAdmin();
  // Prefer the `neradni` flag (0019); fall back gracefully if not migrated yet,
  // so the calendar keeps working before the migration is applied.
  const withFlag = await supabase
    .from("school_dates")
    .select("id, d, label, neradni")
    .eq("user_id", session.uid)
    .order("d", { ascending: true });
  if (!withFlag.error) return (withFlag.data ?? []) as SchoolDate[];

  const base = await supabase
    .from("school_dates")
    .select("id, d, label")
    .eq("user_id", session.uid)
    .order("d", { ascending: true });
  if (base.error) {
    console.error("getSchoolDates:", base.error.message);
    return [];
  }
  return (base.data ?? []) as SchoolDate[];
}

/**
 * Add (or update the label of) one school-entered date. Bound to the add form.
 * Scoped to the current principal via user_id; `upsert` keeps one row per day.
 */
export async function addSchoolDate(formData: FormData): Promise<void> {
  const session = await requireSession();
  const d = String(formData.get("d") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim().slice(0, 120);
  const neradni = formData.get("neradni") != null; // checkbox present → non-working
  if (!ISO_RE.test(d) || !label) return;

  const supabase = getSupabaseAdmin();
  const row = { user_id: session.uid, d, label, neradni };
  const res = await supabase.from("school_dates").upsert(row, { onConflict: "user_id,d" });
  if (res.error) {
    // Fall back for pre-0019 schemas (no `neradni` column) so adding still works.
    const retry = await supabase
      .from("school_dates")
      .upsert({ user_id: session.uid, d, label }, { onConflict: "user_id,d" });
    if (retry.error) {
      console.error("addSchoolDate:", retry.error.message);
      throw new Error("Spremanje datuma nije uspjelo.");
    }
  }
  revalidatePath("/app");
}

/** Remove one school-entered date — only if it belongs to the current principal. */
export async function removeSchoolDate(id: string): Promise<void> {
  const session = await requireSession();
  const { error } = await getSupabaseAdmin()
    .from("school_dates")
    .delete()
    .eq("id", id)
    .eq("user_id", session.uid);
  if (error) {
    console.error("removeSchoolDate:", error.message);
    throw new Error("Brisanje datuma nije uspjelo.");
  }
  revalidatePath("/app");
}
