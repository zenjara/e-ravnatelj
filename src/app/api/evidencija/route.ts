import { getSession } from "@/lib/session";
import { getCurrentSchool, getSchoolMeta } from "@/lib/school";
import { getTeachers } from "@/app/app/ucitelji/actions";
import { getSchoolDates } from "@/app/app/calendar-actions";
import {
  buildMonth,
  DEFAULT_SATI,
  mjesecGodina,
  type DayEntry,
  type DayStatus,
} from "@/lib/evidencija/evidencija";
import {
  evidencijaDoc,
  evidencijaCombinedDoc,
  type EvSkola,
  type EvZaposlenik,
} from "@/lib/evidencija/evidencija-html";
import { renderHtmlToPdfLandscape } from "@/lib/pdf/render";

// Headless Chrome (PDF) + session (node:crypto) require the Node.js runtime.
export const runtime = "nodejs";
export const maxDuration = 60;

const STATUSI: DayStatus[] = ["rad", "godisnji", "bolovanje", "placeni", "neplaceni", "x"];

const asciiSlug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "evidencija";

function fileStream(bytes: Uint8Array, contentType: string, filename: string): Response {
  const CHUNK = 1 << 16;
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (offset >= bytes.length) return ctrl.close();
      ctrl.enqueue(bytes.subarray(offset, offset + CHUNK));
      offset += CHUNK;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

const clampSati = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(24, Math.max(0, Math.round(n * 100) / 100));
};

const clampDnevni = (v: unknown): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SATI;
  return Math.min(24, Math.round(n * 100) / 100);
};

/** Overlay the client's per-day {status, sati} onto a server-built month. */
function applyDays(base: DayEntry[], days: unknown): DayEntry[] {
  if (!Array.isArray(days)) return base;
  const map = new Map<number, { status: DayStatus; sati: number }>();
  for (const d of days) {
    const o = d as Record<string, unknown>;
    const dan = Number(o.dan);
    const status = STATUSI.includes(o.status as DayStatus) ? (o.status as DayStatus) : null;
    if (!Number.isInteger(dan) || !status) continue;
    map.set(dan, { status, sati: status === "x" ? 0 : clampSati(o.sati) });
  }
  return base.map((e) => {
    const ov = map.get(e.dan);
    return ov ? { ...e, status: ov.status, sati: ov.sati } : e;
  });
}

/**
 * POST /api/evidencija — generate the monthly "Evidencija o radnom vremenu" PDF.
 * School header (naziv, adresa, MB, OIB, tajnik, ravnatelj) comes from the
 * session's school (authoritative), never the client. Two modes:
 *   - single: one employee with the edited grid (`days`);
 *   - all: every teacher in the roster, default full-time, one per page.
 * Nothing is persisted.
 */
export async function POST(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) return Response.json({ error: "Niste prijavljeni." }, { status: 401 });

  const school = await getCurrentSchool();
  if (!school) {
    return Response.json({ error: "Vašem računu nije dodijeljena škola." }, { status: 409 });
  }
  const meta = await getSchoolMeta();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Neispravan zahtjev." }, { status: 400 });
  }

  const year = Number(body.year);
  const month = Number(body.month);
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return Response.json({ error: "Neispravan mjesec ili godina." }, { status: 400 });
  }
  const dnevniSati = clampDnevni(body.dnevniSati);
  const clampTjedni = (v: unknown): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return dnevniSati * 5;
    return Math.min(60, Math.round(n * 100) / 100);
  };
  const tjedniSati = body.tjedniSati != null ? clampTjedni(body.tjedniSati) : dnevniSati * 5;

  const evSkola: EvSkola = {
    naziv: school.naziv,
    mjesto: school.mjesto,
    adresa: school.adresa,
    maticni_broj: meta.maticni_broj,
    oib: meta.oib,
    tajnik: meta.tajnik,
    ravnatelj: school.ravnatelj,
  };
  const cfg = { year, month };

  // School/city non-working days (authoritative, server-side) → auto-"X".
  const schoolDates = await getSchoolDates();
  const neradniMap = new Map(schoolDates.filter((s) => s.neradni).map((s) => [s.d, s.label]));

  try {
    if (body.mode === "all") {
      const teachers = await getTeachers();
      if (teachers.length === 0) {
        return Response.json({ error: "Nema spremljenih djelatnika (uvezite ih iz e-Matice)." }, { status: 409 });
      }
      const people: EvZaposlenik[] = teachers.map((t) => ({
        ime: t.ime ?? "",
        prezime: t.prezime ?? "",
        radnoMjesto: t.radno_mjesto ?? "",
        dnevniSati,
        tjedniSati,
        entries: buildMonth(year, month, dnevniSati, neradniMap),
      }));
      const html = evidencijaCombinedDoc(people, evSkola, cfg);
      const bytes = await renderHtmlToPdfLandscape(html);
      return fileStream(bytes, "application/pdf", `Evidencija-${asciiSlug(mjesecGodina(year, month))}-svi.pdf`);
    }

    // single
    const ime = String(body.ime ?? "").trim().slice(0, 120);
    const prezime = String(body.prezime ?? "").trim().slice(0, 120);
    const radnoMjesto = String(body.radnoMjesto ?? "").trim().slice(0, 200);
    if (!ime && !prezime) {
      return Response.json({ error: "Nedostaje ime zaposlenika." }, { status: 400 });
    }
    const entries = applyDays(buildMonth(year, month, dnevniSati, neradniMap), body.days);
    const z: EvZaposlenik = { ime, prezime, radnoMjesto, dnevniSati, tjedniSati, entries };
    const html = evidencijaDoc(z, evSkola, cfg);
    const bytes = await renderHtmlToPdfLandscape(html);
    const base = `Evidencija-${asciiSlug(`${prezime} ${ime}`)}-${asciiSlug(mjesecGodina(year, month))}`;
    return fileStream(bytes, "application/pdf", `${base}.pdf`);
  } catch (e) {
    console.error("generate evidencija:", e);
    return Response.json(
      { error: (e as Error).message || "Generiranje nije uspjelo." },
      { status: 500 },
    );
  }
}
