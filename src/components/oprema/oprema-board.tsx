"use client";

import { useOptimistic, useState, useTransition, type FormEvent } from "react";
import { PencilIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteOprema, saveOprema, setOpremaStanje } from "@/actions/faza2";
import { fieldLabel, FormDialog, FormFooter, iconButton, useSubmit } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SalaNaziv } from "@/lib/data/faza2";
import { nijeVraceno, VRSTA_LABELS, VRSTE, type Oprema, type OpremaInput } from "@/lib/oprema";
import { imeIzMejla } from "@/lib/pomocna";
import { cn } from "@/lib/utils";

/** Cords and kettles members bring: who, where, brought, returned. */
export function OpremaBoard({
  projekat,
  oprema: saved,
  sale,
  myEmail,
  canWork,
}: {
  projekat: string;
  oprema: Oprema[];
  sale: SalaNaziv[];
  myEmail: string;
  canWork: boolean;
}) {
  const [open, setOpen] = useState<{ o: Oprema | null } | null>(null);
  const [isPending, startTransition] = useTransition();
  // Checkboxes flip at once; the server's list replaces this after the action.
  const [oprema, flip] = useOptimistic(saved, (list, { id, polje }: { id: string; polje: "doneto" | "vraceno" }) =>
    list.map((o) => (o.id === id ? { ...o, [polje]: !o[polje] } : o)),
  );
  const sala = new Map(sale.map((s) => [s.id, s.naziv]));
  const vani = nijeVraceno(oprema);

  function toggle(o: Oprema, polje: "doneto" | "vraceno") {
    startTransition(async () => {
      flip({ id: o.id, polje });
      const r = await setOpremaStanje(projekat, o.id, polje, !o[polje]);
      if (!r.ok) toast.error(r.error);
    });
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {canWork
            ? `Ukupno ${oprema.length}, doneto ${oprema.filter((o) => o.doneto).length}, još nije vraćeno ${vani}.`
            : "Upiši šta donosiš, da logistika zna čije je i da ti se vrati."}
        </p>
        <button type="button" onClick={() => setOpen({ o: null })} className={cn(fonisPill, "px-5 py-2")}>
          <PlusIcon className="size-4" /> Donosim opremu
        </button>
      </div>

      {oprema.length === 0 && <p className="rounded-3xl bg-fonis-ink/70 p-6 text-sm text-muted-foreground">Još niko nije upisao opremu.</p>}

      {VRSTE.map((vrsta) => {
        const list = oprema.filter((o) => o.vrsta === vrsta);
        if (list.length === 0) return null;
        return (
          <div key={vrsta} className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
            <h2 className="mb-3 text-xs tracking-widest text-fonis-accent uppercase">
              {VRSTA_LABELS[vrsta]} <span className="text-muted-foreground">({list.length})</span>
            </h2>
            <ul className="divide-y divide-white/5">
              {list.map((o) => {
                const moje = canWork || o.email === myEmail;
                return (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <div className="min-w-40 flex-1">
                      <p className="font-medium">
                        {o.vlasnik}
                        {o.oznaka && <span className="ml-2 text-sm text-muted-foreground">{o.oznaka}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {o.salaId ? sala.get(o.salaId) ?? "sala" : "sala nije upisana"}
                        {o.napomena && ` · ${o.napomena}`}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={o.doneto} disabled={!moje || isPending} onChange={() => toggle(o, "doneto")} className="size-4 accent-fonis-accent" />
                      Doneto
                    </label>
                    <label className={cn("flex items-center gap-2 text-sm", o.doneto && !o.vraceno && "text-amber-300")}>
                      <input type="checkbox" checked={o.vraceno} disabled={!moje || isPending || !o.doneto} onChange={() => toggle(o, "vraceno")} className="size-4 accent-fonis-accent" />
                      Vraćeno
                    </label>
                    {moje && (
                      <button type="button" onClick={() => setOpen({ o })} className={iconButton} aria-label={`Izmeni ${o.vlasnik}`}>
                        <PencilIcon className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        {open && <OpremaForm projekat={projekat} oprema={open.o} sale={sale} myEmail={myEmail} canWork={canWork} onDone={() => setOpen(null)} />}
      </FormDialog>
    </section>
  );
}

function OpremaForm({
  projekat,
  oprema,
  sale,
  myEmail,
  canWork,
  onDone,
}: {
  projekat: string;
  oprema: Oprema | null;
  sale: SalaNaziv[];
  myEmail: string;
  canWork: boolean;
  onDone: () => void;
}) {
  const [value, setValue] = useState<OpremaInput>(() => ({
    vrsta: oprema?.vrsta ?? "produzni",
    oznaka: oprema?.oznaka ?? "",
    vlasnik: oprema?.vlasnik ?? imeIzMejla(myEmail),
    email: oprema ? oprema.email ?? "" : myEmail,
    salaId: oprema?.salaId ?? "",
    napomena: oprema?.napomena ?? "",
  }));
  const { error, isPending, run } = useSubmit(onDone);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => saveOprema(projekat, oprema?.id ?? null, value), "Sačuvano.");
  }
  function remove() {
    if (!oprema || !window.confirm("Obrisati ovu opremu sa spiska?")) return;
    run(() => deleteOprema(projekat, oprema.id), "Obrisano.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{oprema ? "Izmena opreme" : "Donosim opremu"}</DialogTitle>
        <DialogDescription>Obeleži kabl ili kuvalo (traka sa imenom), pa to upiši kao oznaku.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="oprema-vrsta" className={fieldLabel}>Vrsta</label>
          <select id="oprema-vrsta" value={value.vrsta} onChange={(e) => setValue({ ...value, vrsta: e.target.value as OpremaInput["vrsta"] })} className={fonisField}>
            {VRSTE.map((v) => (
              <option key={v} value={v}>{VRSTA_LABELS[v]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="oprema-oznaka" className={fieldLabel}>Oznaka</label>
          <input id="oprema-oznaka" maxLength={120} value={value.oznaka} onChange={(e) => setValue({ ...value, oznaka: e.target.value })} placeholder="5m, 6 utičnica, plava traka" className={fonisField} />
        </div>
      </div>
      <div>
        <label htmlFor="oprema-vlasnik" className={fieldLabel}>Čije je</label>
        <input id="oprema-vlasnik" required maxLength={120} value={value.vlasnik} onChange={(e) => setValue({ ...value, vlasnik: e.target.value })} className={fonisField} />
      </div>
      {canWork && (
        <div>
          <label htmlFor="oprema-email" className={fieldLabel}>Mejl vlasnika</label>
          <input id="oprema-email" type="email" maxLength={254} value={value.email} onChange={(e) => setValue({ ...value, email: e.target.value })} placeholder="ime.prezime@fonis.rs" className={fonisField} />
          <p className="mt-1 text-xs text-muted-foreground">Vlasnik sa ovim mejlom i sam vidi i menja svoju stavku.</p>
        </div>
      )}
      <div>
        <label htmlFor="oprema-sala" className={fieldLabel}>Gde je</label>
        <select id="oprema-sala" value={value.salaId} onChange={(e) => setValue({ ...value, salaId: e.target.value })} className={fonisField}>
          <option value="">Nije upisano</option>
          {sale.map((s) => (
            <option key={s.id} value={s.id}>{s.naziv}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="oprema-napomena" className={fieldLabel}>Napomena</label>
        <textarea id="oprema-napomena" rows={2} maxLength={2000} value={value.napomena} onChange={(e) => setValue({ ...value, napomena: e.target.value })} className={fonisField} />
      </div>
      <FormFooter error={error} isPending={isPending} onDelete={oprema ? remove : undefined} />
    </form>
  );
}
