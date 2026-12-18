import { SCHOOL_YEAR, isoLocal, MJESECI } from "@/lib/school-calendar";

/**
 * Pure model for the monthly "Evidencija o radnom vremenu". No DB, no I/O:
 * builds one entry per calendar day with a sensible default (weekends and public
 * holidays → "X"; every other day → a full working day), which the principal/
 * secretary then tweaks per day. The official A4 layout is rendered separately in
 * evidencija-html.ts from this same model.
 */

export type DayStatus =
  | "rad" // worked (sati hours)
  | "godisnji" // annual leave
  | "bolovanje" // sick leave
  | "placeni" // paid leave
  | "neplaceni" // unpaid leave
  | "x"; // non-working day (weekend / holiday) or simply not worked

export interface DayEntry {
  dan: number; // 1..N
  iso: string; // yyyy-mm-dd
  weekday: number; // 0=Sun … 6=Sat
  weekend: boolean;
  blagdan: boolean; // national public holiday
  blagdanNaziv?: string;
  neradniSkolski: boolean; // school/city non-working day (from school_dates.neradni)
  neradniNaziv?: string; // its label, e.g. "Dan grada"
  status: DayStatus;
  sati: number; // hours attributed to this day's status row (0 for "x")
}

/** Fixed-date Croatian public holidays (MM-DD) — valid every year. */
const FIKSNI_BLAGDANI: Record<string, string> = {
  "01-01": "Nova godina",
  "01-06": "Sveta tri kralja",
  "05-01": "Praznik rada",
  "05-30": "Dan državnosti",
  "06-22": "Dan antifašističke borbe",
  "08-05": "Dan pobjede i domovinske zahvalnosti",
  "08-15": "Velika Gospa",
  "11-01": "Svi sveti",
  "11-18": "Dan sjećanja",
  "12-25": "Božić",
  "12-26": "Sveti Stjepan",
};

/** Western (Gregorian) Easter Sunday for `year` — Meeus/Jones/Butcher algorithm. */
function uskrs(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const addDays = (dt: Date, n: number) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);

const movableCache = new Map<number, Record<string, string>>();

/** Movable Croatian public holidays (ISO → name) for a given year: Uskrs, Uskrsni ponedjeljak, Tijelovo. */
function pomicniBlagdani(year: number): Record<string, string> {
  const cached = movableCache.get(year);
  if (cached) return cached;
  const easter = uskrs(year);
  const map: Record<string, string> = {
    [isoLocal(easter)]: "Uskrs",
    [isoLocal(addDays(easter, 1))]: "Uskrsni ponedjeljak",
    [isoLocal(addDays(easter, 60))]: "Tijelovo", // Corpus Christi = Easter + 60 days
  };
  movableCache.set(year, map);
  return map;
}

/**
 * Is `iso` a public holiday? Both fixed-date and movable (Easter-based) holidays
 * are computed for any year, so the evidence grid marks them correctly outside
 * the currently configured school year too.
 */
export function blagdanNaziv(iso: string): string | null {
  const mmdd = iso.slice(5);
  if (FIKSNI_BLAGDANI[mmdd]) return FIKSNI_BLAGDANI[mmdd];
  const pomicni = pomicniBlagdani(Number(iso.slice(0, 4)))[iso];
  if (pomicni) return pomicni;
  if (SCHOOL_YEAR.blagdani[iso]) return SCHOOL_YEAR.blagdani[iso];
  return null;
}

export const DEFAULT_SATI = 8;

/** Number of days in a given month (month is 1–12). */
export function danaUMjesecu(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Build the default month: weekend/holiday → "X" (0 h), every other day → a full
 * working day of `dnevniSati` hours. `month` is 1–12.
 */
export function buildMonth(
  year: number,
  month: number,
  dnevniSati: number = DEFAULT_SATI,
  /** School/city non-working days (ISO → label), auto-marked "X". */
  neradniSkolski?: Map<string, string> | null,
): DayEntry[] {
  const n = danaUMjesecu(year, month);
  const out: DayEntry[] = [];
  for (let dan = 1; dan <= n; dan++) {
    const dt = new Date(year, month - 1, dan);
    const iso = isoLocal(dt);
    const weekday = dt.getDay();
    const weekend = weekday === 0 || weekday === 6;
    const naziv = blagdanNaziv(iso);
    const blagdan = naziv != null;
    const skolskiNaziv = neradniSkolski?.get(iso);
    const neradniSk = skolskiNaziv != null;
    const neradni = weekend || blagdan || neradniSk;
    out.push({
      dan,
      iso,
      weekday,
      weekend,
      blagdan,
      blagdanNaziv: naziv ?? undefined,
      neradniSkolski: neradniSk,
      neradniNaziv: skolskiNaziv,
      status: neradni ? "x" : "rad",
      sati: neradni ? 0 : dnevniSati,
    });
  }
  return out;
}

/**
 * Change one day's status (and optionally its hours). "x" always forces 0 h;
 * any working/absence status with no explicit hours falls back to `dnevniSati`.
 * Returns a new array (immutable update).
 */
export function applyOverride(
  entries: DayEntry[],
  dan: number,
  status: DayStatus,
  sati?: number,
  dnevniSati: number = DEFAULT_SATI,
): DayEntry[] {
  return entries.map((e) => {
    if (e.dan !== dan) return e;
    const h = status === "x" ? 0 : sati != null ? sati : e.status === status ? e.sati : dnevniSati;
    return { ...e, status, sati: Math.max(0, h) };
  });
}

/** Set every working day to `dnevniSati` hours; weekends/holidays/non-working days stay "X". */
export function fillPunoRadnoVrijeme(entries: DayEntry[], dnevniSati: number = DEFAULT_SATI): DayEntry[] {
  return entries.map((e) =>
    e.weekend || e.blagdan || e.neradniSkolski
      ? { ...e, status: "x", sati: 0 }
      : { ...e, status: "rad", sati: dnevniSati },
  );
}

export interface Summary {
  danaRada: number;
  satiRada: number;
  godisnji: number; // hours
  bolovanje: number;
  placeni: number;
  neplaceni: number;
  neradnih: number; // count of "x" days
}

/** Monthly totals per category (hours, except day counts where noted). */
export function summarize(entries: DayEntry[]): Summary {
  const s: Summary = { danaRada: 0, satiRada: 0, godisnji: 0, bolovanje: 0, placeni: 0, neplaceni: 0, neradnih: 0 };
  for (const e of entries) {
    switch (e.status) {
      case "rad":
        if (e.sati > 0) s.danaRada++;
        s.satiRada += e.sati;
        break;
      case "godisnji": s.godisnji += e.sati; break;
      case "bolovanje": s.bolovanje += e.sati; break;
      case "placeni": s.placeni += e.sati; break;
      case "neplaceni": s.neplaceni += e.sati; break;
      case "x": s.neradnih++; break;
    }
  }
  return s;
}

export const STATUS_LABEL: Record<DayStatus, string> = {
  rad: "Rad",
  godisnji: "Godišnji odmor",
  bolovanje: "Bolovanje",
  placeni: "Plaćeni dopust",
  neplaceni: "Neplaćeni dopust",
  x: "Neradno (X)",
};

/** "prosinac 2026." */
export function mjesecGodina(year: number, month: number): string {
  return `${MJESECI[month - 1]} ${year}.`;
}
