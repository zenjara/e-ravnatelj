import type { DayEntry } from "./evidencija";
import { summarize, mjesecGodina } from "./evidencija";

/**
 * HTML za službenu "Evidenciju o radnom vremenu" (Pravilnik o sadržaju i načinu
 * vođenja evidencije o radnicima). A4 landscape, print-ready, self-contained CSS.
 * Jedna tablica po zaposleniku; dani 1..N kao stupci, kategorije kao retci.
 */

export interface EvSkola {
  naziv: string;
  mjesto: string | null;
  adresa: string | null;
  maticni_broj: string | null;
  oib: string | null;
  tajnik: string | null;
  ravnatelj: string | null;
}

export interface EvZaposlenik {
  ime: string;
  prezime: string;
  radnoMjesto: string;
  dnevniSati: number;
  tjedniSati: number;
  entries: DayEntry[];
}

export interface EvCfg {
  year: number;
  month: number; // 1–12
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const num = (n: number) => (n ? String(n) : ""); // per-day cell: blank for 0
const tot = (n: number) => String(n); // Ukupno column: show a real 0, not blank

/** Category rows: label + per-day cell value, in official order. */
interface Row {
  label: string;
  value: (e: DayEntry) => string;
  total?: (entries: DayEntry[]) => string;
}

const ROWS: Row[] = [
  {
    label: "Sati rada",
    value: (e) => (e.status === "rad" ? num(e.sati) : e.status === "x" ? "X" : ""),
    total: (es) => tot(summarize(es).satiRada),
  },
  { label: "Početak rada", value: () => "" },
  { label: "Završetak rada", value: () => "" },
  { label: "Rad u smjenama (S1, S2)", value: () => "" },
  { label: "Sati rada noću", value: () => "" },
  { label: "Sati prekovremenog rada", value: () => "" },
  { label: "* Sati rada u preraspodijeljenom radnom vremenu", value: () => "" },
  { label: "Sati rada nedjeljom, blagdanom ili neradnim danima", value: () => "" },
  { label: "Sati na službenom putu", value: () => "" },
  { label: "Sati terenskog rada", value: () => "" },
  { label: "Sati pripravnosti te sati rada po pozivu", value: () => "" },
  {
    label: "Sati godišnjeg odmora",
    value: (e) => (e.status === "godisnji" ? num(e.sati) : ""),
    total: (es) => tot(summarize(es).godisnji),
  },
  {
    label: "Bolovanje",
    value: (e) => (e.status === "bolovanje" ? num(e.sati) : ""),
    total: (es) => tot(summarize(es).bolovanje),
  },
  { label: "** Rodiljni, roditeljski dopust", value: () => "" },
  {
    label: "Sati plaćenog dopusta",
    value: (e) => (e.status === "placeni" ? num(e.sati) : ""),
    total: (es) => tot(summarize(es).placeni),
  },
  {
    label: "Sati neplaćenog dopusta",
    value: (e) => (e.status === "neplaceni" ? num(e.sati) : ""),
    total: (es) => tot(summarize(es).neplaceni),
  },
  { label: "Sati provedeni u štrajku", value: () => "" },
  { label: "Sati isključenja s rada", value: () => "" },
];

function evidencijaSection(z: EvZaposlenik, school: EvSkola, cfg: EvCfg): string {
  const ime = `${z.ime} ${z.prezime}`.trim();
  const adresa = [school.mjesto, school.adresa].filter(Boolean).join(", ");

  const neradniNaziv = (e: DayEntry) =>
    e.blagdan ? e.blagdanNaziv : e.neradniSkolski ? e.neradniNaziv : undefined;

  const dayHead = z.entries
    .map((e) => {
      const cls = e.blagdan || e.neradniSkolski ? "d bl" : e.weekend ? "d we" : "d";
      const naz = neradniNaziv(e);
      const title = naz ? ` title="${esc(naz)}"` : "";
      return `<th class="${cls}"${title}>${e.dan}</th>`;
    })
    .join("");

  const bodyRows = ROWS.map((r) => {
    const cells = z.entries
      .map((e) => {
        const cls = e.blagdan || e.neradniSkolski ? "c bl" : e.weekend ? "c we" : "c";
        return `<td class="${cls}">${esc(r.value(e))}</td>`;
      })
      .join("");
    const tot = r.total ? r.total(z.entries) : "";
    return `<tr><th class="rl">${esc(r.label)}</th>${cells}<td class="tot">${esc(tot)}</td></tr>`;
  }).join("");

  return `<section class="ev">
  <div class="top">
    <div class="sch">
      <div class="nm">${esc(school.naziv)}</div>
      <div class="ad">${esc(adresa)}</div>
      <div class="ids">Matični broj: ${esc(school.maticni_broj ?? "—")} &nbsp;&nbsp; OIB: ${esc(school.oib ?? "—")}</div>
    </div>
  </div>

  <h1>EVIDENCIJA O RADNOM VREMENU</h1>
  <div class="mj">za mjesec ${esc(mjesecGodina(cfg.year, cfg.month))} godine</div>

  <div class="emp">
    <div><b>Ime i prezime radnika:</b> ${esc(ime)}</div>
    <div><b>Radno mjesto:</b> ${esc(z.radnoMjesto || "—")}</div>
    <div><b>Ugovorena satnica:</b> ${esc(z.dnevniSati)} sati dnevno — ${esc(z.tjedniSati)} sati tjedno</div>
  </div>

  <table class="grid">
    <thead>
      <tr><th class="rl">Nadnevak</th>${dayHead}<th class="tot">Ukupno</th></tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>

  <div class="legend">
    * Sati rada u preraspodijeljenom radnom vremenu i razdoblje preraspodjele radnog vremena;
    ** Rodiljni, roditeljski dopust ili korištenje drugih prava prema posebnom propisu.
  </div>

  <div class="sign">
    <div class="sg">
      Kontrolu evidencije obavio/la:<br><br>_____________________________<br>
      <span class="who">${esc(school.tajnik ?? "tajnik/ca Škole")}</span>
    </div>
    <div class="sg">
      Ravnatelj/ica:<br><br>_____________________________<br>
      <span class="who">${esc(school.ravnatelj ?? "")}</span>
    </div>
  </div>
</section>`;
}

const BASE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: "Liberation Sans", "Arial", sans-serif; color:#000; margin:0; font-size:9pt; }
  .ev { padding:0; }
  .top { display:flex; justify-content:space-between; margin-bottom:16px; }
  .sch .nm { font-weight:bold; font-size:11pt; }
  .sch .ad { font-size:9pt; }
  .sch .ids { font-size:8.5pt; margin-top:3px; }
  h1 { text-align:center; font-size:14pt; letter-spacing:1px; margin:0 0 4px; }
  .mj { text-align:center; font-size:10.5pt; margin-bottom:22px; }
  .emp { display:flex; flex-wrap:wrap; gap:6px 28px; font-size:9.5pt; line-height:1.5; margin-bottom:16px; }
  table.grid { width:100%; border-collapse:collapse; table-layout:fixed; }
  table.grid tr { height:5.8mm; } /* fills the A4 landscape page, still one page per person */
  table.grid th, table.grid td { border:0.6pt solid #000; padding:1px; text-align:center; overflow:hidden; }
  table.grid thead th { font-weight:bold; font-size:8pt; background:#eee; }
  .rl { width:46mm; text-align:left !important; font-size:7.5pt; line-height:1.1; font-weight:normal; padding:1px 3px !important; }
  thead .rl { font-weight:bold; }
  .d, .c { font-size:8pt; }
  .tot { width:13mm; font-size:8pt; font-weight:bold; background:#f6f6f6; }
  .we { background:#f0f0f0; }
  .bl { background:#e0e0e0; font-weight:bold; }
  .legend { font-size:7.5pt; margin-top:8px; color:#222; }
  .sign { display:flex; justify-content:space-between; margin-top:26px; font-size:9pt; }
  .sign .sg { text-align:center; } .sign .who { font-size:8.5pt; }
`;

const docShell = (css: string, body: string) =>
  `<!doctype html><html lang="hr"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;

// Orientation and page margins are applied by the renderer (renderHtmlToPdfLandscape),
// so @page here only controls page breaks between employees.
/** Jedna evidencija (jedan zaposlenik). */
export function evidencijaDoc(z: EvZaposlenik, school: EvSkola, cfg: EvCfg): string {
  const css = `.ev { page-break-after: auto; } ${BASE_CSS}`;
  return docShell(css, evidencijaSection(z, school, cfg));
}

/** Više evidencija u jednom dokumentu (po jedna na stranicu). */
export function evidencijaCombinedDoc(
  people: EvZaposlenik[],
  school: EvSkola,
  cfg: EvCfg,
): string {
  const css = `.ev { page-break-after: always; } .ev:last-child { page-break-after: auto; } ${BASE_CSS}`;
  const body = people.map((z) => evidencijaSection(z, school, cfg)).join("\n");
  return docShell(css, body);
}
