"use client";

import { useState, useTransition } from "react";
import { saveNotifySettings, saveSchoolMeta } from "./postavke-actions";
import type { NotifySettings } from "@/lib/obavijesti";
import type { SchoolMeta } from "@/lib/school";

/** A small accessible on/off switch styled with the app's tokens. */
function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-4 focus:ring-accent/15 ${
        checked ? "bg-accent" : "bg-line-strong"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[1.375rem]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

/** School-identity fields for the Evidencija header (Matični broj, OIB, tajnica). */
function SchoolMetaForm({ meta }: { meta: SchoolMeta }) {
  const [maticni, setMaticni] = useState(meta.maticni_broj ?? "");
  const [oib, setOib] = useState(meta.oib ?? "");
  const [tajnik, setTajnik] = useState(meta.tajnik ?? "");
  const [base, setBase] = useState({
    maticni: meta.maticni_broj ?? "",
    oib: meta.oib ?? "",
    tajnik: meta.tajnik ?? "",
  });
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = maticni !== base.maticni || oib !== base.oib || tajnik !== base.tajnik;

  function save() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await saveSchoolMeta({ maticni_broj: maticni, oib, tajnik });
      if (res.error) {
        setError(res.error);
        return;
      }
      setBase({ maticni, oib, tajnik });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    });
  }

  const field = "rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold text-ink">Podaci o školi (evidencija rada)</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-muted">
          Ispisuju se u zaglavlju i podnožju evidencije radnog vremena. Unose se jednom.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Matični broj</span>
          <input value={maticni} onChange={(e) => setMaticni(e.target.value)} className={field} inputMode="numeric" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">OIB škole</span>
          <input value={oib} onChange={(e) => setOib(e.target.value)} className={field} inputMode="numeric" />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          <span className="font-medium text-ink">Ime tajnice/tajnika (kontrolu obavlja)</span>
          <input value={tajnik} onChange={(e) => setTajnik(e.target.value)} className={field} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Spremam…" : "Spremi podatke o školi"}
        </button>
        {saved ? <span className="text-sm font-medium text-good">✓ Spremljeno</span> : null}
        {error ? <span role="alert" className="text-sm text-bad">{error}</span> : null}
      </div>
    </div>
  );
}

export function PostavkeForm({ initial, meta }: { initial: NotifySettings; meta: SchoolMeta }) {
  const [rokovi, setRokovi] = useState(initial.rokovi);
  const [schoolDates, setSchoolDates] = useState(initial.schoolDates);
  // Baseline we compare against, updated after a successful save.
  const [base, setBase] = useState({ rokovi: initial.rokovi, schoolDates: initial.schoolDates });
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = rokovi !== base.rokovi || schoolDates !== base.schoolDates;
  const hasEmail = Boolean(initial.email);

  function save() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await saveNotifySettings({ rokovi, schoolDates });
      if (res.error) {
        setError(res.error);
        return;
      }
      setBase({ rokovi, schoolDates });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Where reminders go */}
      <div className="rounded-xl border border-line bg-bg-tint/40 p-4 text-sm">
        {hasEmail ? (
          <p className="text-muted">
            Obavijesti se šalju na:{" "}
            <span className="font-medium text-ink">{initial.email}</span>
          </p>
        ) : (
          <p className="text-muted">
            <span className="font-medium text-ink">Nemate upisan e-mail.</span>{" "}
            Obavijesti se neće slati dok se adresa ne doda — obratite se autoru da
            je upiše. Postavke možete uključiti već sada.
          </p>
        )}
      </div>

      {/* Toggles */}
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex items-start justify-between gap-4 p-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink">Zakonski rokovi</h3>
            <p className="mt-0.5 text-sm leading-relaxed text-muted">
              Podsjetnik 15, 7 i 1 dan prije važnih zakonskih rokova (rokovnik
              ravnatelja).
            </p>
          </div>
          <Switch checked={rokovi} onChange={setRokovi} label="Zakonski rokovi" />
        </div>

        <div className="flex items-start justify-between gap-4 p-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-ink">Školski datumi</h3>
            <p className="mt-0.5 text-sm leading-relaxed text-muted">
              Podsjetnik 15, 7 i 1 dan prije datuma koje ste sami unijeli u
              kalendar (Dan škole, Dan grada…).
            </p>
          </div>
          <Switch
            checked={schoolDates}
            onChange={setSchoolDates}
            label="Školski datumi"
          />
        </div>
      </div>

      {/* Save */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || pending}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "Spremam…" : "Spremi"}
        </button>
        {saved ? (
          <span className="text-sm font-medium text-good">✓ Spremljeno</span>
        ) : null}
        {error ? (
          <span role="alert" className="text-sm text-bad">
            {error}
          </span>
        ) : null}
      </div>

      <p className="text-xs text-faint">
        Obavijesti su neobavezne i možete ih isključiti bilo kada. Šalju se jednom
        dnevno, ujutro.
      </p>

      <hr className="border-line" />
      <SchoolMetaForm meta={meta} />
    </div>
  );
}
