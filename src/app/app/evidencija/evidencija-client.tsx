"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MJESECI, DANI, todayZagreb } from "@/lib/school-calendar";
import {
  buildMonth,
  applyOverride,
  fillPunoRadnoVrijeme,
  summarize,
  STATUS_LABEL,
  DEFAULT_SATI,
  type DayEntry,
  type DayStatus,
} from "@/lib/evidencija/evidencija";
import { PdfPreview, downloadBlob } from "../godisnji-odmori/pdf-preview";

export interface EvTeacher {
  id: string;
  ime: string;
  prezime: string;
  radno_mjesto: string;
}

export interface NeradniDan {
  d: string; // ISO yyyy-mm-dd
  label: string;
}

const STATUS_ORDER: DayStatus[] = ["rad", "godisnji", "bolovanje", "placeni", "neplaceni", "x"];

/** Monday-first weekday letter for a JS weekday (0=Sun…6=Sat). */
const dow = (wd: number) => DANI[(wd + 6) % 7];

// Shared native-select styling: custom chevron (matches feedback-widget) with
// right padding so the arrow never crowds the text.
const CHEVRON_STYLE = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%239a9488' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 0.85rem center",
} as const;
const SELECT_CLS =
  "appearance-none rounded-lg border border-line bg-surface px-3 py-2 pr-10 text-sm text-ink outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-accent/10";

/** Card colour follows the day's status, so exceptions stand out; fields stay white. */
function dayCardCls(e: DayEntry): string {
  if (e.status === "rad") return "border-line bg-bg-tint";
  if (e.status !== "x") return "border-bad/25 bg-bad-weak";
  return "border-gold/40 bg-gold-weak"; // weekend, holiday or other non-working day
}

const teacherLabel = (t: EvTeacher) =>
  `${t.prezime} ${t.ime}${t.radno_mjesto ? ` — ${t.radno_mjesto}` : ""}`;

/** Searchable single-select for the employee list (type to filter, keyboard-navigable). */
function TeacherCombobox({
  teachers,
  value,
  onChange,
}: {
  teachers: EvTeacher[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = teachers.find((t) => t.id === value) ?? null;
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? teachers.filter((t) => teacherLabel(t).toLowerCase().includes(s)) : teachers;
  }, [teachers, q]);

  function toggle() {
    setOpen((o) => {
      const next = !o;
      if (next) {
        setQ("");
        const idx = teachers.findIndex((t) => t.id === value);
        setActive(idx < 0 ? 0 : idx);
      }
      return next;
    });
  }
  function choose(t: EvTeacher) {
    onChange(t.id);
    setOpen(false);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const t = filtered[active];
      if (t) choose(t);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  }

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // Focus the search box when the panel opens.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  // Keep the active option in view during keyboard navigation.
  useEffect(() => {
    const el = listRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={CHEVRON_STYLE}
        className={`flex w-full min-w-[240px] items-center rounded-lg border bg-surface py-2 pl-3 pr-10 text-left text-sm text-ink outline-none transition-colors focus:ring-4 focus:ring-accent/10 ${
          open ? "border-accent" : "border-line"
        }`}
      >
        <span className={`truncate ${selected ? "" : "text-muted"}`}>
          {selected ? teacherLabel(selected) : "Odaberi…"}
        </span>
      </button>
      {open ? (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lg)]">
          <div className="p-2">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Pretraži zaposlenika…"
              className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm text-ink outline-none transition-colors placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/10"
            />
          </div>
          <ul ref={listRef} role="listbox" className="max-h-64 overflow-y-auto px-1 pb-1">
            {filtered.length === 0 ? (
              <li className="px-2.5 py-2 text-sm text-muted">Nema rezultata.</li>
            ) : (
              filtered.map((t, i) => (
                <li key={t.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={t.id === value}
                    data-active={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(t)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-ink transition-colors ${
                      i === active ? "bg-bg-tint" : ""
                    }`}
                  >
                    <span className="truncate">
                      <span className={t.id === value ? "font-semibold" : ""}>
                        {t.prezime} {t.ime}
                      </span>
                      {t.radno_mjesto ? <span className="text-muted"> — {t.radno_mjesto}</span> : null}
                    </span>
                    {t.id === value ? <span className="shrink-0 text-accent">✓</span> : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

interface PdfBody {
  mode: "single" | "all";
  year: number;
  month: number;
  dnevniSati: number;
  tjedniSati?: number;
  ime?: string;
  prezime?: string;
  radnoMjesto?: string;
  days?: { dan: number; status: DayStatus; sati: number }[];
}

async function fetchEvidencijaPdf(body: PdfBody): Promise<Blob> {
  const res = await fetch("/api/evidencija", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => null);
    throw new Error(e?.error ?? "Generiranje nije uspjelo.");
  }
  return res.blob();
}

export function EvidencijaClient({
  schoolName,
  metaComplete,
  teachers,
  neradni,
}: {
  schoolName: string | null;
  metaComplete: boolean;
  teachers: EvTeacher[];
  neradni: NeradniDan[];
}) {
  const today = todayZagreb();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [dnevniSati, setDnevniSati] = useState(DEFAULT_SATI);
  const [teacherId, setTeacherId] = useState<string>(teachers[0]?.id ?? "");
  // Editable job title — prefilled from the teacher, overridable when e-Matica
  // didn't export one (then it's empty on the roster).
  const [radnoMjesto, setRadnoMjesto] = useState<string>(teachers[0]?.radno_mjesto ?? "");
  function onTeacher(id: string) {
    setTeacherId(id);
    setRadnoMjesto(teachers.find((t) => t.id === id)?.radno_mjesto ?? "");
  }
  // School/city non-working days (ISO → label) that auto-"X" in the grid.
  const neradniMap = useMemo(() => new Map(neradni.map((n) => [n.d, n.label])), [neradni]);
  const [entries, setEntries] = useState<DayEntry[]>(() =>
    buildMonth(year, month, DEFAULT_SATI, new Map(neradni.map((n) => [n.d, n.label]))),
  );

  const [busy, setBusy] = useState<"single" | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob; name: string } | null>(null);

  const teacher = teachers.find((t) => t.id === teacherId) ?? null;
  const summary = useMemo(() => summarize(entries), [entries]);

  // Rebuild the month grid for a new month/year/dnevniSati (resets manual edits).
  function rebuild(y: number, m: number, h: number) {
    setEntries(buildMonth(y, m, h, neradniMap));
  }

  function onMonth(m: number) {
    setMonth(m);
    rebuild(year, m, dnevniSati);
  }
  function onYear(y: number) {
    setYear(y);
    rebuild(y, month, dnevniSati);
  }
  function onDnevni(h: number) {
    const safe = Number.isFinite(h) && h > 0 ? Math.min(24, h) : DEFAULT_SATI;
    setDnevniSati(safe);
    rebuild(year, month, safe);
  }

  function setStatus(dan: number, status: DayStatus) {
    setEntries((es) => applyOverride(es, dan, status, undefined, dnevniSati));
  }
  function setSati(dan: number, sati: number) {
    setEntries((es) => applyOverride(es, dan, "rad", Number.isFinite(sati) ? sati : 0, dnevniSati));
  }

  async function generate(mode: "single" | "all") {
    setError(null);
    if (mode === "single" && !teacher) {
      setError("Odaberite zaposlenika.");
      return;
    }
    setBusy(mode);
    try {
      const body: PdfBody =
        mode === "all"
          ? { mode, year, month, dnevniSati }
          : {
              mode,
              year,
              month,
              dnevniSati,
              ime: teacher!.ime,
              prezime: teacher!.prezime,
              radnoMjesto: radnoMjesto.trim(),
              days: entries.map((e) => ({ dan: e.dan, status: e.status, sati: e.sati })),
            };
      const blob = await fetchEvidencijaPdf(body);
      const name =
        mode === "all"
          ? `Evidencija-${MJESECI[month - 1]}-${year}-svi.pdf`
          : `Evidencija-${teacher!.prezime}-${teacher!.ime}-${MJESECI[month - 1]}-${year}.pdf`;
      if (preview) URL.revokeObjectURL(preview.url);
      setPreview({ url: URL.createObjectURL(blob), blob, name });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const years = [year - 1, year, year + 1];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-5 pt-5 pb-28 sm:px-8 sm:pt-8">
      <div>
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-gold">
          Alati za ravnatelje
        </p>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight tracking-tight text-ink">
          Evidencija radnog vremena
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Mjesečna evidencija po zaposleniku. Vikendi i blagdani označe se
          automatski s „X”, radni dani popune se punim radnim vremenom — vi samo
          doradite iznimke (godišnji, bolovanje, dopust).
          {schoolName ? <> Škola: <span className="font-medium text-ink">{schoolName}</span>.</> : null}
        </p>
      </div>

      {!metaComplete ? (
        <div className="rounded-xl border border-gold/40 bg-gold-weak/50 p-4 text-sm text-ink">
          Za potpuno zaglavlje (Matični broj, OIB, ime tajnice) ispunite podatke u{" "}
          <a href="/app/postavke" className="font-medium text-accent underline">Postavke → Škola</a>.
          Dokument se svejedno može generirati — polja koja nedostaju ostaju prazna.
        </div>
      ) : null}

      {teachers.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          Nema spremljenih djelatnika. Najprije ih uvezite u{" "}
          <a href="/app/ucitelji" className="font-medium text-accent underline">Popis djelatnika</a> (iz e-Matice).
        </div>
      ) : (
        <>
          {/* Controls */}
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-bg-tint p-4">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink">Mjesec</span>
              <select
                value={month}
                onChange={(e) => onMonth(Number(e.target.value))}
                style={CHEVRON_STYLE}
                className={SELECT_CLS}
              >
                {MJESECI.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink">Godina</span>
              <select
                value={year}
                onChange={(e) => onYear(Number(e.target.value))}
                style={CHEVRON_STYLE}
                className={SELECT_CLS}
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}.</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink">Zaposlenik</span>
              <TeacherCombobox teachers={teachers} value={teacherId} onChange={onTeacher} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink">Radno mjesto</span>
              <input
                type="text"
                value={radnoMjesto}
                onChange={(e) => setRadnoMjesto(e.target.value)}
                placeholder="npr. učitelj/ica razredne nastave"
                maxLength={200}
                className="min-w-[220px] rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/10"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-ink">Dnevni sati</span>
              <input
                type="number"
                min={1}
                max={24}
                step={0.5}
                value={dnevniSati}
                onChange={(e) => onDnevni(Number(e.target.value))}
                className="w-24 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-accent/10"
              />
            </label>
            <button
              type="button"
              onClick={() => setEntries(fillPunoRadnoVrijeme(entries, dnevniSati))}
              className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm font-medium text-ink transition-colors hover:border-accent"
            >
              Puno radno vrijeme
            </button>
          </div>

          {/* Summary */}
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
            <span>Radnih dana: <b className="text-ink">{summary.danaRada}</b></span>
            <span>Sati rada: <b className="text-ink">{summary.satiRada}</b></span>
            {summary.godisnji ? <span>Godišnji: <b className="text-ink">{summary.godisnji}</b></span> : null}
            {summary.bolovanje ? <span>Bolovanje: <b className="text-ink">{summary.bolovanje}</b></span> : null}
            {summary.placeni ? <span>Plaćeni: <b className="text-ink">{summary.placeni}</b></span> : null}
            {summary.neplaceni ? <span>Neplaćeni: <b className="text-ink">{summary.neplaceni}</b></span> : null}
            <span>Neradnih (X): <b className="text-ink">{summary.neradnih}</b></span>
          </div>

          {/* Day grid (editable) */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
            {entries.map((e) => {
              const neradniDan = e.weekend || e.blagdan || e.neradniSkolski;
              return (
                <div
                  key={e.dan}
                  className={`flex flex-col gap-1.5 rounded-lg border p-2 ${dayCardCls(e)}`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-sm font-semibold text-ink">
                      {e.dan}. <span className="text-xs font-normal text-muted">{dow(e.weekday)}</span>
                    </span>
                    {e.blagdan ? (
                      <span className="truncate text-[0.65rem] text-gold" title={e.blagdanNaziv}>blagdan</span>
                    ) : e.neradniSkolski ? (
                      <span className="truncate text-[0.65rem] text-gold" title={e.neradniNaziv}>{e.neradniNaziv ?? "neradni"}</span>
                    ) : e.weekend ? (
                      <span className="text-[0.65rem] text-gold">vikend</span>
                    ) : null}
                  </div>
                  <select
                    value={e.status}
                    onChange={(ev) => setStatus(e.dan, ev.target.value as DayStatus)}
                    aria-label={`Status, dan ${e.dan}`}
                    style={{ ...CHEVRON_STYLE, backgroundPosition: "right 0.5rem center", backgroundSize: "14px" }}
                    className="w-full appearance-none truncate rounded-md border border-line bg-surface py-1 pl-2 pr-7 text-xs text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/10"
                  >
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                  {e.status === "rad" ? (
                    <input
                      type="number"
                      min={0}
                      max={24}
                      step={0.5}
                      value={e.sati}
                      onChange={(ev) => setSati(e.dan, Number(ev.target.value))}
                      className="w-full rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/10"
                      aria-label={`Sati, dan ${e.dan}`}
                    />
                  ) : (
                    <div className="px-1 py-1 text-xs text-faint">
                      {e.status === "x" ? (neradniDan ? "— neradni —" : "ne radi") : `${e.sati} h`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => generate("single")}
              disabled={busy !== null}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {busy === "single" ? "Generiram…" : "Pregled / PDF (odabrani)"}
            </button>
            <button
              type="button"
              onClick={() => generate("all")}
              disabled={busy !== null}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-bg-tint disabled:opacity-50"
            >
              {busy === "all" ? "Generiram…" : `Generiraj za sve djelatnike (${MJESECI[month - 1]})`}
            </button>
            {error ? <span role="alert" className="text-sm text-bad">{error}</span> : null}
          </div>

          <p className="text-xs text-faint">
            Napomena: evidencija se ne sprema u aplikaciju — preuzmite ili isprintajte
            PDF i pohranite ga u arhivu. „Generiraj za sve” daje jedan PDF, svaki
            djelatnik na svojoj stranici (puno radno vrijeme; iznimke po potrebi
            doradite pojedinačno).
          </p>
        </>
      )}

      {preview ? (
        <PdfPreview
          url={preview.url}
          title={preview.name}
          onDownload={() => downloadBlob(preview.blob, preview.name)}
          onClose={() => {
            URL.revokeObjectURL(preview.url);
            setPreview(null);
          }}
        />
      ) : null}
    </main>
  );
}
