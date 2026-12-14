"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteSala, saveSala } from "@/actions/sale";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isoToBelgrade } from "@/lib/agenda";
import { spratLabel, SPRATOVI, ZGRADA_LABELS, ZGRADE, type Sala, type SalaInput, type Zgrada } from "@/lib/sale";

const label = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";

function toLocal(iso: string | null): string {
  if (!iso) return "";
  const { date, time } = isoToBelgrade(iso);
  return `${date}T${time}`;
}

function toInput(s: Sala | null, floor: { zgrada: Zgrada; sprat: number }): SalaInput {
  return {
    naziv: s?.naziv ?? "",
    namena: s?.namena ?? "",
    zgrada: s?.zgrada ?? floor.zgrada,
    sprat: s?.sprat ?? floor.sprat,
    kapacitet: s?.kapacitet?.toString() ?? "",
    napomena: s?.napomena ?? "",
    od: toLocal(s?.koristiSeOd ?? null),
    do: toLocal(s?.koristiSeDo ?? null),
  };
}

/** Add or edit a room. `onSaved` gets the id, so a new room can go straight to drawing. */
export function SalaDialog({
  projekat,
  open,
  onOpenChange,
  sala,
  floor,
  onSaved,
}: {
  projekat: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sala: Sala | null;
  floor: { zgrada: Zgrada; sprat: number };
  onSaved: (id: string, isNew: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {open && (
          <SalaForm
            key={sala?.id ?? "nova"}
            projekat={projekat}
            sala={sala}
            floor={floor}
            onSaved={(id, isNew) => {
              onOpenChange(false);
              onSaved(id, isNew);
            }}
            onDeleted={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SalaForm({
  projekat,
  sala,
  floor,
  onSaved,
  onDeleted,
}: {
  projekat: string;
  sala: Sala | null;
  floor: { zgrada: Zgrada; sprat: number };
  onSaved: (id: string, isNew: boolean) => void;
  onDeleted: () => void;
}) {
  const [value, setValue] = useState<SalaInput>(() => toInput(sala, floor));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof SalaInput>(key: K, v: SalaInput[K]) => setValue((prev) => ({ ...prev, [key]: v }));
  const movesFloor = sala?.mapa && (sala.zgrada !== value.zgrada || sala.sprat !== value.sprat);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveSala(projekat, sala?.id ?? null, value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(sala ? "Sala je sačuvana." : "Sala je dodata. Sad je ucrtaj na mapi.");
      onSaved(result.id, !sala);
    });
  }

  function remove() {
    if (!sala || !window.confirm(`Obrisati salu „${sala.naziv}“? Sala je zajednička: nestaje iz svih projekata i sa svih stavki agende.`)) return;
    startTransition(async () => {
      const result = await deleteSala(projekat, sala.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Sala je obrisana.");
      onDeleted();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{sala ? "Izmena sale" : "Nova sala"}</DialogTitle>
        <DialogDescription>
          Naziv, sprat i kapacitet su zajednički za sve projekte. Namena, period i napomena važe samo za ovaj projekat.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="sala-naziv" className={label}>Naziv</label>
          <input
            id="sala-naziv"
            required
            maxLength={80}
            value={value.naziv}
            onChange={(e) => set("naziv", e.target.value)}
            placeholder="npr. 006, Amfiteatar, C1"
            className={fonisField}
          />
        </div>
        <div>
          <label htmlFor="sala-kapacitet" className={label}>Kapacitet</label>
          <input
            id="sala-kapacitet"
            type="number"
            min={1}
            max={2000}
            inputMode="numeric"
            value={value.kapacitet}
            onChange={(e) => set("kapacitet", e.target.value)}
            className={fonisField}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sala-zgrada" className={label}>Zgrada</label>
          <select
            id="sala-zgrada"
            value={value.zgrada}
            onChange={(e) => {
              const zgrada = e.target.value as Zgrada;
              // The other building may not have this floor: fall back to its ground floor.
              setValue((prev) => ({ ...prev, zgrada, sprat: SPRATOVI[zgrada].includes(prev.sprat) ? prev.sprat : 0 }));
            }}
            className={fonisField}
          >
            {ZGRADE.map((z) => (
              <option key={z} value={z}>{ZGRADA_LABELS[z]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sala-sprat" className={label}>Sprat</label>
          <select
            id="sala-sprat"
            value={value.sprat}
            onChange={(e) => set("sprat", Number(e.target.value))}
            className={fonisField}
          >
            {SPRATOVI[value.zgrada].map((s) => (
              <option key={s} value={s}>{spratLabel(value.zgrada, s)}</option>
            ))}
          </select>
        </div>
      </div>
      {movesFloor && (
        <p className="text-xs text-amber-300">Sala ostaje na istom mestu mreže na novom spratu. Proveri je na mapi.</p>
      )}

      <div>
        <label htmlFor="sala-namena" className={label}>Namena</label>
        <input
          id="sala-namena"
          maxLength={200}
          value={value.namena}
          onChange={(e) => set("namena", e.target.value)}
          placeholder="npr. rad timova, obroci, žiri"
          className={fonisField}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sala-od" className={label}>Koristimo od</label>
          <input id="sala-od" type="datetime-local" value={value.od} onChange={(e) => set("od", e.target.value)} className={fonisField} />
        </div>
        <div>
          <label htmlFor="sala-do" className={label}>Koristimo do</label>
          <input id="sala-do" type="datetime-local" value={value.do} onChange={(e) => set("do", e.target.value)} className={fonisField} />
        </div>
      </div>

      <div>
        <label htmlFor="sala-napomena" className={label}>Napomena</label>
        <input
          id="sala-napomena"
          maxLength={2000}
          value={value.napomena}
          onChange={(e) => set("napomena", e.target.value)}
          placeholder="npr. projektor ne radi, ključ kod portira"
          className={fonisField}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        {sala ? (
          <button
            type="button"
            onClick={remove}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2Icon className="size-4" />
            Obriši
          </button>
        ) : (
          <span />
        )}
        <button type="submit" disabled={isPending} className={fonisPill}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />}
          Sačuvaj
        </button>
      </div>
    </form>
  );
}
