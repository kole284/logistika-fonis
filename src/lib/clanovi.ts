import type { Validated } from "@/lib/aktivnosti";

export interface ClanInput {
  ime: string;
  email: string;
  telefon: string;
  pomocna: boolean;
}

/** Same limits as the `clan` table. The email links a member to their FONIS account ("moje"). */
export function validateClan(input: ClanInput): Validated<{
  ime: string;
  email: string | null;
  telefon: string | null;
  pomocna: boolean;
}> {
  const ime = input.ime.trim().replace(/\s+/g, " ");
  if (!ime) return { ok: false, error: "Unesi ime i prezime" };
  if (ime.length > 120) return { ok: false, error: "Ime je duže od 120 karaktera" };

  const email = input.email.trim().toLowerCase();
  if (email && (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) {
    return { ok: false, error: "Mejl nije ispravan" };
  }

  const telefon = input.telefon.trim();
  if (telefon && !/^\+?[\d\s/-]{6,32}$/.test(telefon)) {
    return { ok: false, error: "Telefon nije ispravan" };
  }

  return { ok: true, value: { ime, email: email || null, telefon: telefon || null, pomocna: input.pomocna } };
}
