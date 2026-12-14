"use client";

import { useState, useTransition, type FormEvent } from "react";
import { CheckIcon, PhoneIcon, Undo2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { prihvatiPrijavu, savePrijava, setPrijavaStatus, withdrawPrijava } from "@/actions/faza2";
import type { ActionResult } from "@/actions/result";
import { ChipPicker, fieldLabel, FormDialog, FormFooter, useSubmit } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dayLabel, isoToBelgrade } from "@/lib/agenda";
import { redniBrojevi, type Smena } from "@/lib/masterplan";
import { imeIzMejla, PRIJAVA_LABELS, type Prijava, type PrijavaStatus } from "@/lib/pomocna";
import { cn } from "@/lib/utils";
import { rangeLabel } from "@/lib/vreme";

const STATUS_STYLE: Record<PrijavaStatus, string> = {
  nova: "border-amber-400/50 text-amber-200",
  prihvacena: "border-emerald-400/50 text-emerald-200",
  odbijena: "border-white/15 text-muted-foreground",
};

function smenaLabels(smene: Smena[]) {
  const rb = redniBrojevi(smene);
  return smene.map((s) => ({
    id: s.id,
    label: `${rb.get(s.id)}. smena`,
    hint: `${dayLabel(isoToBelgrade(s.pocetak).date)} ${rangeLabel(s)}`,
  }));
}

/**
 * Pomoćna logistika: every FONIS member applies here (instead of the Google
 * form); logistika sees all applications and puts people on shifts.
 */
export function PrijavaBoard({
  projekat,
  prijave,
  smene,
  myEmail,
  canWork,
}: {
  projekat: string;
  prijave: Prijava[];
  smene: Smena[];
  myEmail: string;
  canWork: boolean;
}) {
  const moja = prijave.find((p) => p.email === myEmail) ?? null;
  const items = smenaLabels(smene);

  return (
    <section className="space-y-8">
      <MojaPrijava projekat={projekat} prijava={moja} smene={items} myEmail={myEmail} />
      {canWork && <SvePrijave projekat={projekat} prijave={prijave} smene={smene} />}
    </section>
  );
}

function MojaPrijava({
  projekat,
  prijava,
  smene,
  myEmail,
}: {
  projekat: string;
  prijava: Prijava | null;
  smene: { id: string; label: string; hint: string }[];
  myEmail: string;
}) {
  const [value, setValue] = useState(() => ({
    ime: prijava?.ime ?? imeIzMejla(myEmail),
    telefon: prijava?.telefon ?? "",
    napomena: prijava?.napomena ?? "",
    smene: prijava?.smene ?? [],
  }));
  const { error, isPending, run } = useSubmit(() => {});
  const zakljucana = prijava !== null && prijava.status !== "nova";

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => savePrijava(projekat, value), prijava ? "Prijava je izmenjena." : "Prijavljen si. Logistika će te rasporediti.");
  }
  function withdraw() {
    if (!window.confirm("Povući prijavu?")) return;
    run(() => withdrawPrijava(projekat), "Prijava je povučena.");
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6" aria-label="Moja prijava">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs tracking-widest text-fonis-accent uppercase">Moja prijava</h2>
        {prijava && <span className={cn("rounded-full border px-2.5 py-0.5 text-xs", STATUS_STYLE[prijava.status])}>{PRIJAVA_LABELS[prijava.status]}</span>}
      </div>
      {zakljucana ? (
        <p className="text-sm text-muted-foreground">
          {prijava.status === "prihvacena"
            ? "Prihvaćen si. Tvoje smene su u modulu Smene i na Dan-D ekranu."
            : "Ovaj put nisi raspoređen. Za pitanja se javi logistici."}
        </p>
      ) : smene.length === 0 ? (
        <p className="text-sm text-muted-foreground">Logistika još nije objavila smene. Navrati kasnije.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prijava-ime" className={fieldLabel}>Ime i prezime</label>
              <input id="prijava-ime" required maxLength={120} value={value.ime} onChange={(e) => setValue({ ...value, ime: e.target.value })} className={fonisField} />
            </div>
            <div>
              <label htmlFor="prijava-telefon" className={fieldLabel}>Telefon</label>
              <input id="prijava-telefon" type="tel" maxLength={32} value={value.telefon} onChange={(e) => setValue({ ...value, telefon: e.target.value })} placeholder="06x xxx xxxx" className={fonisField} />
            </div>
          </div>
          <ChipPicker label="Smene koje možeš" items={smene} selected={value.smene} onChange={(ids) => setValue({ ...value, smene: ids })} empty="" />
          <div>
            <label htmlFor="prijava-napomena" className={fieldLabel}>Napomena</label>
            <textarea id="prijava-napomena" rows={2} maxLength={2000} value={value.napomena} onChange={(e) => setValue({ ...value, napomena: e.target.value })} placeholder="npr. mogu samo do 18h" className={fonisField} />
          </div>
          <FormFooter error={error} isPending={isPending} onDelete={prijava ? withdraw : undefined} saveLabel={prijava ? "Sačuvaj izmene" : "Prijavi se"} />
        </>
      )}
    </form>
  );
}

function SvePrijave({ projekat, prijave, smene }: { projekat: string; prijave: Prijava[]; smene: Smena[] }) {
  const [prihvata, setPrihvata] = useState<Prijava | null>(null);
  const [isPending, startTransition] = useTransition();
  const rb = redniBrojevi(smene);
  const brojPoSmeni = new Map<string, number>();
  for (const p of prijave) if (p.status === "nova") for (const s of p.smene) brojPoSmeni.set(s, (brojPoSmeni.get(s) ?? 0) + 1);

  function act(action: () => Promise<ActionResult>, success: string) {
    startTransition(async () => {
      const r = await action();
      if (r.ok) toast.success(success);
      else toast.error(r.error);
    });
  }

  const redom = [...prijave].sort((a, b) => (a.status === b.status ? 0 : a.status === "nova" ? -1 : b.status === "nova" ? 1 : 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs tracking-widest text-fonis-accent uppercase">Sve prijave ({prijave.length})</h2>
        {brojPoSmeni.size > 0 && (
          <p className="text-xs text-muted-foreground">
            Na čekanju po smeni: {smene.filter((s) => brojPoSmeni.has(s.id)).map((s) => `${rb.get(s.id)}. → ${brojPoSmeni.get(s.id)}`).join(", ")}
          </p>
        )}
      </div>
      {prijave.length === 0 ? (
        <p className="rounded-3xl bg-fonis-ink/70 p-6 text-sm text-muted-foreground">Još nema prijava. Pošalji link ove strane u FONIS grupu.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {redom.map((p) => (
            <li key={p.id} className="space-y-2 rounded-2xl border border-white/10 bg-fonis-ink/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{p.ime}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.email}</p>
                </div>
                <span className={cn("shrink-0 rounded-full border px-2.5 py-0.5 text-xs", STATUS_STYLE[p.status])}>{PRIJAVA_LABELS[p.status]}</span>
              </div>
              {p.telefon && (
                <a href={`tel:${p.telefon.replace(/[\s/-]/g, "")}`} className="inline-flex items-center gap-1 text-xs text-fonis-accent hover:underline">
                  <PhoneIcon className="size-3" /> {p.telefon}
                </a>
              )}
              <p className="text-sm">
                {p.smene.length === 0 ? (
                  <span className="text-muted-foreground">Smene su obrisane.</span>
                ) : (
                  smene.filter((s) => p.smene.includes(s.id)).map((s) => `${rb.get(s.id)}. (${rangeLabel(s)})`).join(", ")
                )}
              </p>
              {p.napomena && <p className="text-xs text-muted-foreground">{p.napomena}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {p.status !== "prihvacena" && (
                  <button type="button" disabled={isPending} onClick={() => setPrihvata(p)} className={cn(fonisPill, "px-4 py-1.5 text-sm")}>
                    <CheckIcon className="size-4" /> Prihvati
                  </button>
                )}
                {p.status === "nova" && (
                  <button type="button" disabled={isPending} onClick={() => act(() => setPrijavaStatus(projekat, p.id, "odbijena"), "Prijava je odbijena.")} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-1.5 text-sm hover:bg-white/10">
                    <XIcon className="size-4" /> Odbij
                  </button>
                )}
                {p.status !== "nova" && (
                  <button type="button" disabled={isPending} onClick={() => act(() => setPrijavaStatus(projekat, p.id, "nova"), "Prijava je vraćena na čekanje.")} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-white/10 hover:text-white">
                    <Undo2Icon className="size-3.5" /> Na čekanje
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Prihvatanje dodaje osobu u Članove kao pomoćnu logistiku i stavlja je u izabrane smene. „Na čekanje“ ne skida nikog sa smena; to se radi u modulu Smene.
      </p>

      <FormDialog open={prihvata !== null} onOpenChange={(o) => !o && setPrihvata(null)}>
        {prihvata && <PrihvatiForm projekat={projekat} prijava={prihvata} smene={smene} onDone={() => setPrihvata(null)} />}
      </FormDialog>
    </div>
  );
}

function PrihvatiForm({ projekat, prijava, smene, onDone }: { projekat: string; prijava: Prijava; smene: Smena[]; onDone: () => void }) {
  const [izabrane, setIzabrane] = useState(prijava.smene);
  const { error, isPending, run } = useSubmit(onDone);
  const items = smenaLabels(smene).map((s) => (prijava.smene.includes(s.id) ? { ...s, hint: `${s.hint} ✓` } : s));

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => prihvatiPrijavu(projekat, prijava.id, izabrane), `${prijava.ime} je u pomoćnoj logistici.`);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">Prihvati: {prijava.ime}</DialogTitle>
        <DialogDescription>Izaberi smene u koje ide. Označene sa ✓ je sam izabrao.</DialogDescription>
      </DialogHeader>
      <ChipPicker label="Smene" items={items} selected={izabrane} onChange={setIzabrane} empty="Nema smena." />
      <FormFooter error={error} isPending={isPending} saveLabel="Prihvati" />
    </form>
  );
}
