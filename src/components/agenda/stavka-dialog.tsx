"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteStavka, saveStavka } from "@/actions/sale";
import { FonMapa, type Floor } from "@/components/fon-mapa";
import { fonisChip, fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { effectiveEnd, isoToBelgrade, validateStavka, type AgendaStavka, type StavkaInput } from "@/lib/agenda";
import { floorsInUse, spratLabel, type Sala } from "@/lib/sale";

const label = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";

function toInput(s: AgendaStavka | null, datum: string): StavkaInput {
  if (!s) return { naziv: "", datum, pocetak: "", kraj: "", napomena: "", sale: [] };
  const start = isoToBelgrade(s.pocetak);
  return {
    naziv: s.naziv,
    datum: start.date,
    pocetak: start.time,
    kraj: s.kraj ? isoToBelgrade(s.kraj).time : "",
    napomena: s.napomena ?? "",
    sale: s.sale,
  };
}

/** Add or edit an agenda item; rooms are picked on the map. */
export function StavkaDialog({
  projekat,
  open,
  onOpenChange,
  stavka,
  stavke,
  sale,
  defaultDatum,
}: {
  projekat: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stavka: AgendaStavka | null;
  stavke: AgendaStavka[];
  sale: Sala[];
  defaultDatum: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        {open && (
          <StavkaForm
            key={stavka?.id ?? "nova"}
            projekat={projekat}
            stavka={stavka}
            stavke={stavke}
            sale={sale}
            defaultDatum={defaultDatum}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function StavkaForm({
  projekat,
  stavka,
  stavke,
  sale,
  defaultDatum,
  onDone,
}: {
  projekat: string;
  stavka: AgendaStavka | null;
  stavke: AgendaStavka[];
  sale: Sala[];
  defaultDatum: string;
  onDone: () => void;
}) {
  const [value, setValue] = useState<StavkaInput>(() => toInput(stavka, defaultDatum));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof StavkaInput>(key: K, v: StavkaInput[K]) => setValue((prev) => ({ ...prev, [key]: v }));
  const toggleSala = (id: string) =>
    set("sale", value.sale.includes(id) ? value.sale.filter((x) => x !== id) : [...value.sale, id]);

  const placed = sale.filter((s) => s.mapa);
  const floors = floorsInUse(placed);
  const [floor, setFloor] = useState<Floor>(() => {
    const first = sale.find((s) => s.mapa && value.sale.includes(s.id)) ?? placed[0];
    return first ? { zgrada: first.zgrada, sprat: first.sprat } : { zgrada: "nova", sprat: 0 };
  });

  // Rooms another item already uses at the chosen time.
  const busy = useMemo(() => {
    const valid = validateStavka({ ...value, naziv: value.naziv || "x" });
    if (!valid.ok) return new Map<string, string>();
    const me = { pocetak: valid.value.pocetak, kraj: valid.value.kraj };
    const start = Date.parse(me.pocetak);
    const end = effectiveEnd(me);
    const out = new Map<string, string>();
    for (const other of stavke) {
      if (other.id === stavka?.id) continue;
      if (Date.parse(other.pocetak) < end && start < effectiveEnd(other)) {
        for (const id of other.sale) out.set(id, other.naziv);
      }
    }
    return out;
  }, [value, stavke, stavka]);

  const clashes = value.sale.filter((id) => busy.has(id));
  const names = new Map(sale.map((s) => [s.id, s.naziv]));

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveStavka(projekat, stavka?.id ?? null, value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(stavka ? "Stavka je sačuvana." : "Stavka je dodata.");
      onDone();
    });
  }

  function remove() {
    if (!stavka || !window.confirm(`Obrisati „${stavka.naziv}“ iz agende?`)) return;
    startTransition(async () => {
      const result = await deleteStavka(projekat, stavka.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Stavka je obrisana.");
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{stavka ? "Izmena stavke" : "Nova stavka agende"}</DialogTitle>
        <DialogDescription>Kraj pre početka znači da se završava sledećeg dana.</DialogDescription>
      </DialogHeader>

      <div>
        <label htmlFor="stavka-naziv" className={label}>Naziv</label>
        <input
          id="stavka-naziv"
          required
          maxLength={200}
          value={value.naziv}
          onChange={(e) => set("naziv", e.target.value)}
          placeholder="npr. Otvaranje, Ručak, Konsultacije"
          className={fonisField}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="stavka-datum" className={label}>Datum</label>
          <input id="stavka-datum" type="date" required value={value.datum} onChange={(e) => set("datum", e.target.value)} className={fonisField} />
        </div>
        <div>
          <label htmlFor="stavka-pocetak" className={label}>Početak</label>
          <input id="stavka-pocetak" type="time" required value={value.pocetak} onChange={(e) => set("pocetak", e.target.value)} className={fonisField} />
        </div>
        <div>
          <label htmlFor="stavka-kraj" className={label}>Kraj</label>
          <input id="stavka-kraj" type="time" value={value.kraj} onChange={(e) => set("kraj", e.target.value)} className={fonisField} />
        </div>
      </div>

      <fieldset>
        <legend className={label}>Sale</legend>
        {placed.length > 0 && (
          <FonMapa
            sale={sale}
            floor={floor}
            floors={floors}
            onFloorChange={setFloor}
            tone={(s) => (value.sale.includes(s.id) ? (busy.has(s.id) ? "warn" : "selected") : busy.has(s.id) ? "muted" : "normal")}
            onRoomClick={(s) => toggleSala(s.id)}
          />
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {sale.map((s) => (
            <button
              key={s.id}
              type="button"
              data-active={value.sale.includes(s.id)}
              aria-pressed={value.sale.includes(s.id)}
              onClick={() => toggleSala(s.id)}
              title={s.mapa ? undefined : `${spratLabel(s.zgrada, s.sprat)}, nije ucrtana`}
              className={fonisChip}
            >
              {s.naziv}
            </button>
          ))}
        </div>
        {sale.length === 0 && <p className="text-xs text-muted-foreground">Nema sala. Dodaj ih na strani Sale i ključevi.</p>}
        {placed.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">Klikni salu na mapi ili ispod. Tamnije sale su u to vreme zauzete.</p>
        )}
        {clashes.length > 0 && (
          <p role="status" className="mt-2 text-sm text-red-300">
            Zauzeto u to vreme: {clashes.map((id) => `${names.get(id)} (${busy.get(id)})`).join(", ")}.
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="stavka-napomena" className={label}>Napomena</label>
        <input
          id="stavka-napomena"
          maxLength={2000}
          value={value.napomena}
          onChange={(e) => set("napomena", e.target.value)}
          className={fonisField}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        {stavka ? (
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
