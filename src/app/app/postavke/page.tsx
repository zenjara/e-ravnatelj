import { requireSession } from "@/lib/session";
import { getNotifySettings } from "@/lib/obavijesti";
import { getSchoolMeta } from "@/lib/school";
import { PostavkeForm } from "./postavke-form";

/**
 * Postavke — notification opt-ins (e-mail reminders) + school identity fields
 * used on the "Evidencija o radnom vremenu" header. Both are read fail-safe, so
 * the page renders even before migrations 0017/0018 are applied.
 */
export default async function PostavkePage() {
  const session = await requireSession();
  const settings = await getNotifySettings(session.uid);
  const meta = await getSchoolMeta();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-5 sm:p-8">
      <div>
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-gold">
          Postavke
        </p>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight tracking-tight text-ink">
          Obavijesti i škola
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Podsjetnici e-mailom prije važnih datuma te podaci o školi koji se
          ispisuju na evidenciji radnog vremena.
        </p>
      </div>

      <PostavkeForm initial={settings} meta={meta} />
    </main>
  );
}
