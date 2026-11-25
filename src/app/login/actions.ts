"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { createSession } from "@/lib/session";

export interface LoginState {
  error?: string;
}

/**
 * Server Action: validate credentials against the `users` table and, on
 * success, create a session cookie and redirect home.
 *
 * Security notes:
 * - Runs server-side only; the password never reaches the client after submit.
 * - bcrypt.compare against the stored hash; plaintext is never stored/logged.
 * - A single generic message for both "unknown user" and "wrong password" so
 *   we don't reveal which usernames exist.
 */
export async function login(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "Unesite korisničko ime i lozinku." };
  }

  const invalid: LoginState = {
    error: "Pogrešno korisničko ime ili lozinka.",
  };

  // Where to land after a successful login. First-time principals go to the
  // onboarding guide (with the one-time welcome); everyone else to the app.
  let target = "/app";

  try {
    const supabase = getSupabaseAdmin();
    const { data: user, error } = await supabase
      .from("users")
      .select("id, username, password_hash, school_name, role")
      .eq("username", username)
      .maybeSingle();

    if (error || !user) return invalid;

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return invalid;

    const role = user.role ?? "principal";
    await createSession({
      uid: user.id,
      usr: user.username,
      school: user.school_name ?? "",
      role,
    });

    // First-login detection — principals only, and fully fail-safe: if the
    // column doesn't exist yet (migration 0015 not applied) the query errors
    // and we simply fall back to "/app", never blocking login.
    if (role !== "admin") {
      const { data: flags } = await supabase
        .from("users")
        .select("onboarding_seen_at")
        .eq("id", user.id)
        .maybeSingle();
      if (flags && flags.onboarding_seen_at == null) {
        target = "/app/pocetak?welcome=1";
      }
    }
  } catch (e) {
    console.error("login error:", e);
    return { error: "Došlo je do greške. Pokušajte ponovno." };
  }

  // Must be outside the try/catch: redirect() works by throwing internally.
  redirect(target);
}
