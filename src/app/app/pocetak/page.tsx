import Link from "next/link";
import { requireSession } from "@/lib/session";
import { getOnboardingStatus } from "@/lib/onboarding";
import { WelcomeOverlay } from "../welcome-overlay";

/**
 * "Počnite ovdje" — the first-login guide and a checklist the principal can
 * return to anytime. Steps auto-complete from real data (see getOnboardingStatus),
 * so nothing to tick by hand. On the very first login (reached via the login
 * redirect with ?welcome=1) an animated welcome plays over this page.
 */

interface Step {
  key: "dates" | "teachers" | "asked";
  icon: string;
  title: string;
  desc: string;
  href: string;
  cta: string;
}

const STEPS: Step[] = [
  {
    key: "dates",
    icon: "📅",
    title: "Dodajte važne datume škole",
    desc: "Dan škole, Dan grada ili općine, nenastavne radne dane… Prikazuju se u kalendaru zajedno sa zakonskim rokovima, pa imate sve na jednom mjestu.",
    href: "/app",
    cta: "Otvori kalendar",
  },
  {
    key: "teachers",
    icon: "👥",
    title: "Uvezite djelatnike iz e-Matice",
    desc: "U e-Matici odaberite Djelatnici → Lista djelatnika → XLSX → Preuzmi i učitajte datoteku. Spremaju se samo ime i radno mjesto (bez OIB-a). Time otključavate odluke o zaduženjima, godišnje odmore i evidenciju rada.",
    href: "/app/ucitelji",
    cta: "Uvezi djelatnike",
  },
  {
    key: "asked",
    icon: "💬",
    title: "Isprobajte pravnog asistenta",
    desc: "Postavite pitanje o propisima i dobit ćete odgovor s navedenim člankom zakona. Za složenije situacije možete se javiti i autoru izravno iz aplikacije.",
    href: "/app/pitanja",
    cta: "Postavi pitanje",
  },
];

export default async function PocetakPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  await requireSession();
  const status = await getOnboardingStatus();
  const { welcome } = await searchParams;
  const showWelcome = welcome === "1" && !status.seenWelcome;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 p-5 sm:p-8">
      {showWelcome ? (
        <WelcomeOverlay name={status.principalName} schoolName={status.schoolName} />
      ) : null}

      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-gold">
        Počnite ovdje
      </p>
      <h1 className="font-serif text-[1.9rem] font-semibold leading-tight tracking-tight text-ink">
        {status.allDone ? "Sve je spremno 🎉" : "Postavimo aplikaciju"}
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        {status.allDone
          ? "Prošli ste sve korake. Ovu stranicu možete otvoriti bilo kada iz izbornika."
          : "Nekoliko koraka da aplikacija radi najbolje za vas. Ne morate sve odjednom — vratite se ovamo kad želite, koraci pamte što je napravljeno."}
      </p>

      {/* Progress */}
      <div className="mt-5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-tint">
          <div
            className="h-full rounded-full bg-gold transition-[width] duration-500"
            style={{ width: `${(status.completed / status.total) * 100}%` }}
          />
        </div>
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
          {status.completed}/{status.total}
        </span>
      </div>

      {/* Steps */}
      <ol className="mt-6 flex flex-col gap-3">
        {STEPS.map((step, i) => {
          const done = status.steps[step.key];
          return (
            <li
              key={step.key}
              className={`rounded-xl border p-4 transition-colors sm:p-5 ${
                done
                  ? "border-line bg-bg-tint/40"
                  : "border-line bg-surface shadow-[var(--shadow)]"
              }`}
            >
              <div className="flex items-start gap-3.5">
                {/* Status bullet */}
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    done
                      ? "bg-good text-white"
                      : "bg-gold-weak text-gold ring-1 ring-gold/25"
                  }`}
                  aria-hidden
                >
                  {done ? "✓" : i + 1}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      className={`font-serif text-base font-semibold ${
                        done ? "text-muted" : "text-ink"
                      }`}
                    >
                      <span aria-hidden className="mr-1.5">
                        {step.icon}
                      </span>
                      {step.title}
                    </h2>
                    {done ? (
                      <span className="rounded-full bg-good-weak px-2 py-0.5 text-[0.68rem] font-medium text-good">
                        Gotovo
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    {step.desc}
                  </p>
                  <Link
                    href={step.href}
                    className={`mt-3 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                      done
                        ? "border border-line text-ink hover:bg-bg-tint"
                        : "bg-accent text-accent-ink hover:bg-accent-hover"
                    }`}
                  >
                    {done ? "Otvori" : step.cta} →
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* What's next, once the roster is in */}
      {status.steps.teachers ? (
        <div className="mt-7 rounded-xl border border-gold/30 bg-gold-weak/40 p-4 sm:p-5">
          <h3 className="font-serif text-base font-semibold text-ink">Što dalje?</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Sad kad su djelatnici uvezeni, možete generirati:
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Link
              href="/app/godisnji-odmori"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-bg-tint"
            >
              🏖️ Godišnji odmori
            </Link>
            <Link
              href="/app/zaduzenja"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-bg-tint"
            >
              📄 Odluke o zaduženjima
            </Link>
            <Link
              href="/app/evidencija"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-bg-tint"
            >
              🕑 Evidencija rada
            </Link>
          </div>
        </div>
      ) : null}

      <p className="mt-7 text-xs text-faint">
        Ovu stranicu uvijek možete ponovno otvoriti preko „{status.allDone ? "Upute za početak" : "Počnite ovdje"}” u izborniku.
      </p>
    </main>
  );
}
