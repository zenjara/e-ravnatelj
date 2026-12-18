import { requireSession } from "@/lib/session";
import { getCurrentSchool, getSchoolMeta } from "@/lib/school";
import { getTeachers } from "../ucitelji/actions";
import { getSchoolDates } from "../calendar-actions";
import { EvidencijaClient, type EvTeacher, type NeradniDan } from "./evidencija-client";

/**
 * "Evidencija radnog vremena": mjesečna evidencija po zaposleniku (Pravilnik o
 * sadržaju i načinu vođenja evidencije o radnicima). Koristi listu djelatnika
 * uvezenu u "Učitelji"; mreža se otvara već popunjena (vikendi/blagdani → „X",
 * radni dani → puno radno vrijeme), a izlaz je službeni A4 PDF (ispis/skidanje).
 */
export default async function EvidencijaPage() {
  await requireSession();
  const school = await getCurrentSchool();
  const teachers = school ? await getTeachers() : [];
  const meta = school ? await getSchoolMeta() : { maticni_broj: null, oib: null, tajnik: null };
  const metaComplete = Boolean(meta.maticni_broj && meta.oib && meta.tajnik);

  const list: EvTeacher[] = teachers
    .filter((t) => t.id)
    .map((t) => ({ id: t.id as string, ime: t.ime ?? "", prezime: t.prezime ?? "", radno_mjesto: t.radno_mjesto ?? "" }));

  // School/city non-working days the principal marked → propagate to the grid as "X".
  const schoolDates = school ? await getSchoolDates() : [];
  const neradni: NeradniDan[] = schoolDates
    .filter((s) => s.neradni)
    .map((s) => ({ d: s.d, label: s.label }));

  return (
    <EvidencijaClient
      schoolName={school?.naziv ?? null}
      metaComplete={metaComplete}
      teachers={list}
      neradni={neradni}
    />
  );
}
