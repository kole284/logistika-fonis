"use client";

import { useState, useTransition, type FormEvent } from "react";
import { PackageCheckIcon, PencilIcon, PlusIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { deletePaket, savePaket, setPaketPrimljen } from "@/actions/faza2";
import { fieldLabel, FormDialog, FormFooter, iconButton, useSubmit } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dayLabel, isoToBelgrade } from "@/lib/agenda";
import { todayInBelgrade, type Clan } from "@/lib/aktivnosti";
import type { Paket, PaketInput } from "@/lib/oprema";
import { cn } from "@/lib/utils";
import { formatPaketi, type Proizvod } from "@/lib/zalihe";

/** Packages from partners (with CR): expected, who receives, received. */
export function PaketiBoard({
  projekat,
  paketi,
  clanovi,
  proizvodi,
  canEdit,
}: {
  projekat: string;
  paketi: Paket[];
  clanovi: Clan[];
  proizvodi: Proizvod[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState<{ p: Paket | null } | null>(null);
  const [isPending, startTransition] = useTransition();
  const clan = new Map(clanovi.map((c) => [c.id, c.ime]));
  const proizvod = new Map(proizvodi.map((p) => [p.id, p]));
  const danas = todayInBelgrade();

  function primi(p: Paket, primljen: boolean) {
    const pr = p.proizvodId ? proizvod.get(p.proizvodId) : undefined;
    let naStanje = false;
    if (primljen && pr && p.kolicina) {
      naStanje = window.confirm(`Dodati ${formatPaketi(p.kolicina, pr.pakovanje)} (${p.kolicina} kom) na zalihe „${pr.naziv}“?`);
    }
    startTransition(async () => {
      const r = await setPaketPrimljen(projekat, p.id, primljen, naStanje);
      if (r.ok) toast.success(primljen ? (naStanje ? "Primljeno i dodato na zalihe." : "Primljeno.") : "Vraćeno na najavljeno.");
      else toast.error(r.error);
    });
  }

  const najavljeni = paketi.filter((p) => p.status === "najavljen");
  const primljeni = paketi.filter((p) => p.status === "primljen");

  function row(p: Paket) {
    const pr = p.proizvodId ? proizvod.get(p.proizvodId) : undefined;
    const kasni = p.status === "najavljen" && p.ocekujeSe !== null && p.ocekujeSe < danas;
    return (
      <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <div className="min-w-48 flex-1">
          <p className="font-medium">
            {p.partner} <span className="font-normal text-muted-foreground">· {p.sadrzaj}</span>
          </p>
          <p className={cn("text-xs text-muted-foreground", kasni && "text-amber-300")}>
            {p.status === "primljen" && p.primljenAt
              ? `primljeno ${dayLabel(isoToBelgrade(p.primljenAt).date)} u ${isoToBelgrade(p.primljenAt).time}`
              : p.ocekujeSe
                ? `stiže ${dayLabel(p.ocekujeSe)}${kasni ? " (kasni)" : ""}`
                : "datum nije poznat"}
            {p.primaId && ` · prima ${clan.get(p.primaId) ?? "?"}`}
            {pr && p.kolicina && ` · ${formatPaketi(p.kolicina, pr.pakovanje)} → ${pr.naziv}`}
          </p>
          {p.napomena && <p className="text-xs text-muted-foreground">{p.napomena}</p>}
        </div>
        {canEdit &&
          (p.status === "najavljen" ? (
            <button type="button" disabled={isPending} onClick={() => primi(p, true)} className={cn(fonisPill, "px-4 py-1.5 text-sm")}>
              <PackageCheckIcon className="size-4" /> Primljeno
            </button>
          ) : (
            <button type="button" disabled={isPending} onClick={() => primi(p, false)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-white/10 hover:text-white">
              <Undo2Icon className="size-3.5" /> Nije primljeno
            </button>
          ))}
        {canEdit && (
          <button type="button" onClick={() => setOpen({ p })} className={iconButton} aria-label={`Izmeni paket ${p.partner}`}>
            <PencilIcon className="size-4" />
          </button>
        )}
      </li>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Najavljeno {najavljeni.length}, primljeno {primljeni.length}. Paket sa proizvodom i količinom se pri prijemu može dodati na zalihe.
        </p>
        {canEdit && (
          <button type="button" onClick={() => setOpen({ p: null })} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" /> Novi paket
          </button>
        )}
      </div>
      {paketi.length === 0 && <p className="rounded-3xl bg-fonis-ink/70 p-6 text-sm text-muted-foreground">Nema najavljenih paketa. CR javlja šta partneri šalju.</p>}
      {najavljeni.length > 0 && (
        <div className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
          <h2 className="mb-1 text-xs tracking-widest text-fonis-accent uppercase">Stiže</h2>
          <ul className="divide-y divide-white/5">{najavljeni.map(row)}</ul>
        </div>
      )}
      {primljeni.length > 0 && (
        <div className="rounded-3xl bg-fonis-ink/50 p-4 backdrop-blur-sm sm:p-6">
          <h2 className="mb-1 text-xs tracking-widest text-muted-foreground uppercase">Primljeno</h2>
          <ul className="divide-y divide-white/5">{primljeni.map(row)}</ul>
        </div>
      )}

      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open && <PaketForm projekat={projekat} paket={open.p} clanovi={clanovi} proizvodi={proizvodi} onDone={() => setOpen(null)} />}
      </FormDialog>
    </section>
  );
}

function PaketForm({
  projekat,
  paket,
  clanovi,
  proizvodi,
  onDone,
}: {
  projekat: string;
  paket: Paket | null;
  clanovi: Clan[];
  proizvodi: Proizvod[];
  onDone: () => void;
}) {
  const pakovanje = (id: string) => proizvodi.find((p) => p.id === id)?.pakovanje ?? 1;
  const [value, setValue] = useState<PaketInput>(() => ({
    partner: paket?.partner ?? "",
    sadrzaj: paket?.sadrzaj ?? "",
    ocekujeSe: paket?.ocekujeSe ?? "",
    primaId: paket?.primaId ?? "",
    proizvodId: paket?.proizvodId ?? "",
    kolicina: paket?.kolicina ? formatPaketi(paket.kolicina, pakovanje(paket.proizvodId ?? "")) : "",
    napomena: paket?.napomena ?? "",
  }));
  const { error, isPending, run } = useSubmit(onDone);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => savePaket(projekat, paket?.id ?? null, value), paket ? "Paket je sačuvan." : "Paket je dodat.");
  }
  function remove() {
    if (!paket || !window.confirm("Obrisati paket? Zalihe se ne menjaju.")) return;
    run(() => deletePaket(projekat, paket.id), "Paket je obrisan.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{paket ? "Izmena paketa" : "Novi paket"}</DialogTitle>
        <DialogDescription>Ko šalje, šta i kada. Količina ide u zalihe tek kad se paket primi.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="paket-partner" className={fieldLabel}>Partner</label>
          <input id="paket-partner" required maxLength={120} value={value.partner} onChange={(e) => setValue({ ...value, partner: e.target.value })} className={fonisField} />
        </div>
        <div>
          <label htmlFor="paket-datum" className={fieldLabel}>Stiže</label>
          <input id="paket-datum" type="date" value={value.ocekujeSe} onChange={(e) => setValue({ ...value, ocekujeSe: e.target.value })} className={fonisField} />
        </div>
      </div>
      <div>
        <label htmlFor="paket-sadrzaj" className={fieldLabel}>Šta stiže</label>
        <input id="paket-sadrzaj" required maxLength={500} value={value.sadrzaj} onChange={(e) => setValue({ ...value, sadrzaj: e.target.value })} placeholder="6 gajbi sokova, majice" className={fonisField} />
      </div>
      <div>
        <label htmlFor="paket-prima" className={fieldLabel}>Prima</label>
        <select id="paket-prima" value={value.primaId} onChange={(e) => setValue({ ...value, primaId: e.target.value })} className={fonisField}>
          <option value="">Niko još</option>
          {clanovi.map((c) => (
            <option key={c.id} value={c.id}>{c.ime}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="paket-proizvod" className={fieldLabel}>Proizvod (zalihe)</label>
          <select id="paket-proizvod" value={value.proizvodId} onChange={(e) => setValue({ ...value, proizvodId: e.target.value })} className={fonisField}>
            <option value="">Bez</option>
            {proizvodi.map((p) => (
              <option key={p.id} value={p.id}>{p.naziv}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="paket-kolicina" className={fieldLabel}>Količina</label>
          <input id="paket-kolicina" inputMode="text" maxLength={40} value={value.kolicina} onChange={(e) => setValue({ ...value, kolicina: e.target.value })} placeholder={value.proizvodId && pakovanje(value.proizvodId) > 1 ? `6×${pakovanje(value.proizvodId)} ili 6p` : "144"} className={fonisField} />
        </div>
      </div>
      <div>
        <label htmlFor="paket-napomena" className={fieldLabel}>Napomena</label>
        <textarea id="paket-napomena" rows={2} maxLength={2000} value={value.napomena} onChange={(e) => setValue({ ...value, napomena: e.target.value })} className={fonisField} />
      </div>
      <FormFooter error={error} isPending={isPending} onDelete={paket ? remove : undefined} />
    </form>
  );
}
