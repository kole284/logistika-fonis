"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteLokacija, deleteProizvod, promeniStanje, saveLokacija, saveProizvod, type PromenaStanja } from "@/actions/zalihe";
import type { ActionResult } from "@/actions/result";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SalaIzbor } from "@/lib/data/zalihe";
import { cn } from "@/lib/utils";
import { formatPaketi, parseKolicina, type Lokacija, type Proizvod, type ProizvodInput } from "@/lib/zalihe";

const label = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";

/** Dialog frame; the form inside mounts fresh each time it opens. */
export function ZaliheDialog({ open, onOpenChange, children }: { open: boolean; onOpenChange: (o: boolean) => void; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">{open && children}</DialogContent>
    </Dialog>
  );
}

/** Save and (optionally) delete buttons, the error line, and the pending state. */
function useSubmit(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>, success: string) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(success);
      onDone();
    });
  }
  return { error, isPending, run };
}

function Footer({ error, isPending, onDelete, saveLabel = "Sačuvaj" }: { error: string | null; isPending: boolean; onDelete?: () => void; saveLabel?: string }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 pt-2">
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2Icon className="size-4" />
            Obriši
          </button>
        ) : (
          <span />
        )}
        <button type="submit" disabled={isPending} className={cn(fonisPill, "px-6 py-2")}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />}
          {saveLabel}
        </button>
      </div>
    </>
  );
}

/** Live "= 111 kom" under an amount field, so "4×24 + 15" is checked while typing. */
function Ukupno({ text, pakovanje }: { text: string; pakovanje: number }) {
  if (!text.trim()) return null;
  const n = parseKolicina(text, pakovanje);
  return (
    <p className={cn("mt-1 text-xs", n === null ? "text-destructive" : "text-muted-foreground")}>
      {n === null ? "Nije ispravno: npr. 151, 6×24 + 7 ili 6p + 7" : `= ${n} kom${pakovanje > 1 ? ` (${formatPaketi(n, pakovanje)})` : ""}`}
    </p>
  );
}

export function ProizvodForm({ projekat, proizvod, onDone }: { projekat: string; proizvod: Proizvod | null; onDone: () => void }) {
  const [value, setValue] = useState<ProizvodInput>({
    naziv: proizvod?.naziv ?? "",
    pakovanje: String(proizvod?.pakovanje ?? 1),
    stanje: String(proizvod?.stanje ?? ""),
    idealno: String(proizvod?.idealno ?? ""),
    napomena: proizvod?.napomena ?? "",
  });
  const { error, isPending, run } = useSubmit(onDone);
  const pak = Number(value.pakovanje) >= 1 ? Math.floor(Number(value.pakovanje)) : 1;
  const set = (k: keyof ProizvodInput) => (e: { target: { value: string } }) => setValue({ ...value, [k]: e.target.value });

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => saveProizvod(projekat, proizvod?.id ?? null, value), proizvod ? "Proizvod je sačuvan." : "Proizvod je dodat.");
  }
  function remove() {
    if (!proizvod || !window.confirm(`Obrisati „${proizvod.naziv}“? Briše se i raspodela po lokacijama.`)) return;
    run(() => deleteProizvod(projekat, proizvod.id), "Proizvod je obrisan.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{proizvod ? "Izmena proizvoda" : "Novi proizvod"}</DialogTitle>
        <DialogDescription>Količine možeš da upišeš i po pakovanjima: 6×24 + 7 ili 6p + 7.</DialogDescription>
      </DialogHeader>
      <div>
        <label htmlFor="p-naziv" className={label}>Naziv</label>
        <input id="p-naziv" required maxLength={120} value={value.naziv} onChange={set("naziv")} placeholder="Pepsi max 0,5 l" className={fonisField} />
      </div>
      <div>
        <label htmlFor="p-pak" className={label}>Komada u pakovanju</label>
        <input id="p-pak" inputMode="numeric" value={value.pakovanje} onChange={set("pakovanje")} className={fonisField} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-stanje" className={label}>Na stanju</label>
          <input id="p-stanje" value={value.stanje} onChange={set("stanje")} placeholder="0" className={fonisField} />
          <Ukupno text={value.stanje} pakovanje={pak} />
        </div>
        <div>
          <label htmlFor="p-idealno" className={label}>Idealno</label>
          <input id="p-idealno" value={value.idealno} onChange={set("idealno")} placeholder="0" className={fonisField} />
          <Ukupno text={value.idealno} pakovanje={pak} />
        </div>
      </div>
      <div>
        <label htmlFor="p-napomena" className={label}>Napomena</label>
        <textarea id="p-napomena" rows={2} maxLength={2000} value={value.napomena} onChange={set("napomena")} className={fonisField} />
      </div>
      <Footer error={error} isPending={isPending} onDelete={proizvod ? remove : undefined} />
    </form>
  );
}

export function StanjeForm({ projekat, proizvod, onDone }: { projekat: string; proizvod: Proizvod; onDone: () => void }) {
  const [koliko, setKoliko] = useState("");
  const [nacin, setNacin] = useState<PromenaStanja>("dodaj");
  const { error, isPending, run } = useSubmit(onDone);
  const n = parseKolicina(koliko, proizvod.pakovanje);
  const posle = n === null ? null : nacin === "postavi" ? n : nacin === "dodaj" ? proizvod.stanje + n : proizvod.stanje - n;

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => promeniStanje(projekat, proizvod.id, nacin, koliko), "Stanje je promenjeno.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">Stanje: {proizvod.naziv}</DialogTitle>
        <DialogDescription>
          Sada: {proizvod.stanje} kom{proizvod.pakovanje > 1 ? ` (${formatPaketi(proizvod.stanje, proizvod.pakovanje)})` : ""}.
        </DialogDescription>
      </DialogHeader>
      <div role="radiogroup" aria-label="Promena" className="flex gap-2">
        {(["dodaj", "oduzmi", "postavi"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={nacin === v}
            onClick={() => setNacin(v)}
            className={cn(
              "flex-1 rounded-full border px-3 py-2 text-sm capitalize",
              nacin === v ? "border-fonis-accent bg-fonis-accent/15 text-white" : "border-white/15 text-muted-foreground",
            )}
          >
            {v === "dodaj" ? "Dodaj" : v === "oduzmi" ? "Oduzmi" : "Postavi na"}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="s-koliko" className={label}>Koliko</label>
        <input id="s-koliko" required autoFocus value={koliko} onChange={(e) => setKoliko(e.target.value)} placeholder={proizvod.pakovanje > 1 ? `2×${proizvod.pakovanje} ili 2p` : "10"} className={fonisField} />
        {koliko.trim() && (
          <p className={cn("mt-1 text-xs", posle === null || posle < 0 ? "text-destructive" : "text-muted-foreground")}>
            {posle === null ? "Nije ispravno" : posle < 0 ? `Na stanju je samo ${proizvod.stanje}` : `Posle: ${posle} kom`}
          </p>
        )}
      </div>
      <Footer error={error} isPending={isPending} />
    </form>
  );
}

export function LokacijaForm({ projekat, lokacija, sale, onDone }: { projekat: string; lokacija: Lokacija | null; sale: SalaIzbor[]; onDone: () => void }) {
  const [naziv, setNaziv] = useState(lokacija?.naziv ?? "");
  const [salaId, setSalaId] = useState(lokacija?.salaId ?? "");
  const { error, isPending, run } = useSubmit(onDone);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => saveLokacija(projekat, lokacija?.id ?? null, { naziv, salaId }), lokacija ? "Lokacija je sačuvana." : "Lokacija je dodata.");
  }
  function remove() {
    if (!lokacija || !window.confirm(`Obrisati lokaciju „${lokacija.naziv}“? Sa nje se briše i raspodela.`)) return;
    run(() => deleteLokacija(projekat, lokacija.id), "Lokacija je obrisana.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{lokacija ? "Izmena lokacije" : "Nova lokacija"}</DialogTitle>
        <DialogDescription>Gde se zalihe nose i čuvaju: sala, ostava, pomoćna prostorija.</DialogDescription>
      </DialogHeader>
      <div>
        <label htmlFor="l-naziv" className={label}>Naziv</label>
        <input id="l-naziv" required maxLength={80} value={naziv} onChange={(e) => setNaziv(e.target.value)} placeholder="Pomoćna prostorija 1" className={fonisField} />
      </div>
      <div>
        <label htmlFor="l-sala" className={label}>Sala na mapi (nije obavezno)</label>
        <select id="l-sala" value={salaId} onChange={(e) => setSalaId(e.target.value)} className={fonisField}>
          <option value="">Bez sale</option>
          {sale.map((s) => (
            <option key={s.id} value={s.id}>{s.naziv}</option>
          ))}
        </select>
      </div>
      <Footer error={error} isPending={isPending} onDelete={lokacija ? remove : undefined} />
    </form>
  );
}
