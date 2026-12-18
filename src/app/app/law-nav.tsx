"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Law = { slug: string; title: string; kind: string };

/** One collapsible category of laws (Zakoni / Pravilnici) in the sidebar. */
function LawGroup({
  label,
  laws,
  pathname,
  activeSlug,
}: {
  label: string;
  laws: Law[];
  pathname: string;
  activeSlug: string | null;
}) {
  const hasActive = activeSlug != null && laws.some((l) => l.slug === activeSlug);
  // Collapsed by default; follows the active law until the user toggles it.
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? hasActive;

  if (laws.length === 0) return null;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation(); // don't close the mobile drawer
          setManual(!open);
        }}
        className="mt-1 mb-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-faint transition-colors hover:text-ink"
      >
        <span className="text-left">{label}</span>
        <span className="flex items-center gap-1.5 tracking-normal normal-case">
          <span>{laws.length}</span>
          <span
            aria-hidden
            className={`inline-block text-[0.7em] transition-transform ${open ? "rotate-90" : ""}`}
          >
            ▶
          </span>
        </span>
      </button>

      {open
        ? laws.map((l) => {
            const href = `/app/zakoni/${l.slug}`;
            return (
              <Link
                key={l.slug}
                href={href}
                title={l.title}
                className={`block truncate rounded-lg px-3 py-1.5 text-[0.82rem] transition-colors ${
                  pathname === href
                    ? "bg-accent-weak font-medium text-accent"
                    : "text-muted hover:bg-bg-tint hover:text-ink"
                }`}
              >
                {l.title}
              </Link>
            );
          })
        : null}
    </>
  );
}

/**
 * Umbrella "Zakoni i propisi" section: a collapsible header holding the category
 * subgroups (Zakoni / Pravilnici / Kolektivni ugovori / Državni pedagoški
 * standardi). Collapsed by default; opens by itself while a law is being read.
 */
function DocumentsSection({
  groups,
  pathname,
  activeSlug,
}: {
  groups: { label: string; laws: Law[] }[];
  pathname: string;
  activeSlug: string | null;
}) {
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? activeSlug != null;
  const total = groups.reduce((n, g) => n + g.laws.length, 0);

  if (total === 0) return null;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation(); // don't close the mobile drawer
          setManual(!open);
        }}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-[0.9rem] text-ink/75 transition-colors hover:bg-bg-tint hover:text-ink"
      >
        <span className="flex items-center gap-2.5">
          <span aria-hidden className="text-base leading-none">📚</span>
          Zakoni i propisi
        </span>
        <span className="flex items-center gap-1.5 text-xs text-faint">
          <span>{total}</span>
          <span
            aria-hidden
            className={`inline-block text-[0.7em] transition-transform ${open ? "rotate-90" : ""}`}
          >
            ▶
          </span>
        </span>
      </button>

      {open ? (
        <div className="ml-3 border-l border-line pl-1.5">
          {groups.map((g) => (
            <LawGroup
              key={g.label}
              label={g.label}
              laws={g.laws}
              pathname={pathname}
              activeSlug={activeSlug}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

const cls = (active: boolean) =>
  `flex items-center gap-2.5 truncate rounded-lg px-3 py-2 text-[0.9rem] transition-colors ${
    active
      ? "bg-accent-weak font-medium text-accent"
      : "text-ink/75 hover:bg-bg-tint hover:text-ink"
  }`;

/** Small uppercase heading above a group of links. */
function GroupHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-5 mb-1 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-faint">
      {children}
    </p>
  );
}

/** Sidebar navigation: primary links + laws grouped by category, active highlight. */
export function LawNav({
  laws,
  isAdmin,
  onboarding,
}: {
  laws: Law[];
  isAdmin: boolean;
  onboarding?: { completed: number; total: number; allDone: boolean } | null;
}) {
  const pathname = usePathname();

  // Split by category. The four known kinds each get their own group; anything
  // with an unexpected kind falls back into Zakoni so nothing ever disappears.
  const pravilnici = laws.filter((l) => l.kind === "pravilnik");
  const kolektivni = laws.filter((l) => l.kind === "kolektivni-ugovor");
  const standardi = laws.filter((l) => l.kind === "pedagoski-standard");
  const zakoni = laws.filter(
    (l) => !["pravilnik", "kolektivni-ugovor", "pedagoski-standard"].includes(l.kind),
  );

  // Ordered subgroups shown under the "Zakoni i propisi" umbrella (empty ones hide).
  const documentGroups: { label: string; laws: Law[] }[] = [
    { label: "Zakoni", laws: zakoni },
    { label: "Pravilnici", laws: pravilnici },
    { label: "Kolektivni ugovori", laws: kolektivni },
    { label: "Državni pedagoški standardi", laws: standardi },
  ];

  // Slug of the law currently being read, so its group auto-expands.
  const prefix = "/app/zakoni/";
  const activeSlug = pathname.startsWith(prefix)
    ? pathname.slice(prefix.length)
    : null;

  return (
    <nav className="flex flex-col gap-0.5">
      {/* Highlighted onboarding entry — principals only, until every step is done
          (then it moves to SidebarFooterNav as "Upute za početak"). */}
      {!isAdmin && onboarding && !onboarding.allDone ? (
        <Link
          href="/app/pocetak"
          className={`mb-1.5 flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[0.9rem] font-medium transition-colors ${
            pathname === "/app/pocetak"
              ? "border-gold/45 bg-gold-weak text-gold"
              : "border-gold/35 bg-gold-weak/50 text-ink hover:bg-gold-weak"
          }`}
        >
          <span aria-hidden className="text-base leading-none">🚀</span>
          <span className="flex-1 truncate">Počnite ovdje</span>
          <span className="rounded-full bg-gold px-1.5 py-0.5 text-[0.65rem] font-semibold tabular-nums text-white">
            {onboarding.completed}/{onboarding.total}
          </span>
        </Link>
      ) : null}

      <Link href="/app" className={cls(pathname === "/app")}>
        <span aria-hidden className="text-base leading-none">📅</span>
        Kalendar
      </Link>

      <Link href="/app/pitanja" className={cls(pathname === "/app/pitanja")}>
        <span aria-hidden className="text-base leading-none">💬</span>
        Postavi pitanje
      </Link>

      <DocumentsSection
        groups={documentGroups}
        pathname={pathname}
        activeSlug={activeSlug}
      />

      {/* Alati za ravnatelje — skriveni u admin sučelju (otac ih ne koristi). */}
      {!isAdmin ? (
        <>
          <GroupHeading>Djelatnici</GroupHeading>
          <Link href="/app/ucitelji" className={cls(pathname.startsWith("/app/ucitelji"))}>
            <span aria-hidden className="text-base leading-none">👥</span>
            Popis djelatnika
          </Link>
          <Link href="/app/zaduzenja" className={cls(pathname.startsWith("/app/zaduzenja"))}>
            <span aria-hidden className="text-base leading-none">📄</span>
            Odluke o zaduženjima
          </Link>
          <Link href="/app/godisnji-odmori" className={cls(pathname.startsWith("/app/godisnji-odmori"))}>
            <span aria-hidden className="text-base leading-none">🏖️</span>
            Godišnji odmori
          </Link>
          <Link href="/app/evidencija" className={cls(pathname.startsWith("/app/evidencija"))}>
            <span aria-hidden className="text-base leading-none">🕑</span>
            Evidencija rada
          </Link>
        </>
      ) : null}

      {isAdmin ? (
        <>
          <GroupHeading>Administracija</GroupHeading>
          <Link
            href="/app/admin/promjene"
            className={cls(pathname.startsWith("/app/admin/promjene"))}
          >
            <span aria-hidden className="text-base leading-none">⚙️</span>
            Promjene zakona
          </Link>
          <Link
            href="/app/admin/pitanja"
            className={cls(pathname.startsWith("/app/admin/pitanja"))}
          >
            <span aria-hidden className="text-base leading-none">❓</span>
            Pitanja ravnatelja
          </Link>
          <Link
            href="/app/admin/prijedlozi"
            className={cls(pathname.startsWith("/app/admin/prijedlozi"))}
          >
            <span aria-hidden className="text-base leading-none">📨</span>
            Prijedlozi (beta)
          </Link>
        </>
      ) : null}
    </nav>
  );
}

/** Rarely used links pinned to the bottom of the sidebar, above "Odjava". */
export function SidebarFooterNav({ onboardingDone }: { onboardingDone: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Postavke i upute" className="mb-2 flex flex-col gap-0.5">
      {onboardingDone ? (
        <Link href="/app/pocetak" className={cls(pathname === "/app/pocetak")}>
          <span aria-hidden className="text-base leading-none">🚀</span>
          Upute za početak
        </Link>
      ) : null}
      <Link href="/app/postavke" className={cls(pathname.startsWith("/app/postavke"))}>
        <span aria-hidden className="text-base leading-none">⚙️</span>
        Postavke
      </Link>
    </nav>
  );
}
