/** FONIS projects the logistika panel covers (rows of "public-logistika".projekat). */
export interface Projekat {
  slug: string;
  naziv: string;
  opis: string;
}

export const PROJEKTI = [
  { slug: "fon-hakaton", naziv: "FON Hakaton", opis: "Hakaton za studente: sale, agenda, ketering i zalihe." },
  { slug: "hzs", naziv: "HZS", opis: "Hakaton za srednjoškolce." },
  { slug: "s2s", naziv: "S2S", opis: "Student to Student radionice." },
] as const satisfies readonly Projekat[];

export type ProjekatSlug = (typeof PROJEKTI)[number]["slug"];

export const isProjekat = (value: unknown): value is ProjekatSlug =>
  PROJEKTI.some((p) => p.slug === value);

export function projekatNaziv(slug: ProjekatSlug): string {
  return PROJEKTI.find((p) => p.slug === slug)!.naziv;
}
