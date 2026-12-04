import { AskForm } from "../ask-form";
import { getCurrentUserEmail } from "@/lib/user";

// Author/expert contact shown on the page (env-configured, no PII in the repo).
// NEXT_PUBLIC_* so it can render in the client card; unset channels are hidden.
const support = {
  name: process.env.NEXT_PUBLIC_SUPPORT_NAME,
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE,
};

export default async function PitanjaPage() {
  // Pre-fill the "reply-to" field with the principal's e-mail on file (if any),
  // so a message sent from the app already carries where to answer. Fail-safe:
  // null when no address is stored (migration 0016 not applied, or empty).
  const senderEmail = await getCurrentUserEmail();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-5 sm:p-8">
      <div>
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-gold">
          Pravni asistent
        </p>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight tracking-tight text-ink">
          Postavi pitanje
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Odgovor se temelji na dostupnom tekstu zakona i navodi članak na koji
          se poziva. Cijele tekstove možete pročitati i sami — odaberite propis u
          izborniku lijevo.
        </p>
      </div>

      <AskForm
        support={support}
        sendEnabled={Boolean(process.env.RESEND_API_KEY)}
        senderEmail={senderEmail ?? undefined}
      />

      <p className="mt-auto pt-2 text-xs text-faint">
        Informativno, nije pravni savjet. Provjeri citirani izvor.
      </p>
    </main>
  );
}
