import "server-only";
import { cache } from "react";
import { requireSession } from "@/lib/session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export interface CurrentSchool {
  id: string;
  naziv: string;
  mjesto: string | null;
  zupanija: string | null;
  ravnatelj: string | null;
  adresa: string | null;
}

/**
 * The school the current principal is bound to (users.school_id → schools).
 * Server-authoritative: the binding is set by the admin at account creation,
 * never chosen by the user. Returns null when no school is assigned yet.
 * Memoized per request.
 */
export const getCurrentSchool = cache(async (): Promise<CurrentSchool | null> => {
  const session = await requireSession();
  const { data, error } = await getSupabaseAdmin()
    .from("users")
    .select("school:school_id (id, naziv, mjesto, zupanija, ravnatelj, adresa)")
    .eq("id", session.uid)
    .maybeSingle();
  if (error || !data?.school) return null;
  // The embedded resource is returned as an object (or array on some clients).
  const s = Array.isArray(data.school) ? data.school[0] : data.school;
  return s ? (s as CurrentSchool) : null;
});

/**
 * School identity fields used on the "Evidencija o radnom vremenu" (Matični broj,
 * OIB of the school, secretary/controller name). Added in migration 0018 — read
 * fail-safe so the app works before it is applied (all fields come back null).
 */
export interface SchoolMeta {
  maticni_broj: string | null;
  oib: string | null;
  tajnik: string | null;
}

const EMPTY_META: SchoolMeta = { maticni_broj: null, oib: null, tajnik: null };

/** Current school's evidence-header fields. Never throws; null-filled on error. */
export const getSchoolMeta = cache(async (): Promise<SchoolMeta> => {
  const school = await getCurrentSchool();
  if (!school) return EMPTY_META;
  const { data, error } = await getSupabaseAdmin()
    .from("schools")
    .select("maticni_broj, oib, tajnik")
    .eq("id", school.id)
    .maybeSingle();
  if (error || !data) return EMPTY_META;
  return {
    maticni_broj: data.maticni_broj ?? null,
    oib: data.oib ?? null,
    tajnik: data.tajnik ?? null,
  };
});
