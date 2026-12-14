"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { createAktivnost, deleteAktivnost, updateAktivnost } from "@/actions/aktivnosti";
import { fonisChip, fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  STATUS_LABELS,
  statusOptions,
  TIM_LABELS,
  TIMOVI,
  type Aktivnost,
  type AktivnostInput,
  type Clan,
  type Tim,
} from "@/lib/aktivnosti";
import type { LogistikaAccess } from "@/lib/auth/roles";

const label = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";

function emptyInput(): AktivnostInput {
  return { naziv: "", opis: "", rok: "", status: "ceka_se", ceoTim: false, saradnja: [], napomena: "", zaduzeni: [] };
}

function toInput(a: Aktivnost): AktivnostInput {
  return {
    naziv: a.naziv,
    opis: a.opis ?? "",
    rok: a.rok ?? "",
    status: a.status,
    ceoTim: a.ceoTim,
    saradnja: a.saradnja,
    napomena: a.napomena ?? "",
    zaduzeni: a.zaduzeni,
  };
}

/** Add or edit one activity. `aktivnost` null: a new one. */
export function AktivnostDialog({
  projekat,
  open,
  onOpenChange,
  aktivnost,
  clanovi,
  role,
}: {
  projekat: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  aktivnost: Aktivnost | null;
  clanovi: Clan[];
  role: LogistikaAccess;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {/* Remount per activity so the form starts from its values. */}
        {open && (
          <AktivnostForm
            key={aktivnost?.id ?? "nova"}
            projekat={projekat}
            aktivnost={aktivnost}
            clanovi={clanovi}
            role={role}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AktivnostForm({
  projekat,
  aktivnost,
  clanovi,
  role,
  onDone,
}: {
  projekat: string;
  aktivnost: Aktivnost | null;
  clanovi: Clan[];
  role: LogistikaAccess;
  onDone: () => void;
}) {
  const [value, setValue] = useState<AktivnostInput>(() => (aktivnost ? toInput(aktivnost) : emptyInput()));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const set = <K extends keyof AktivnostInput>(key: K, v: AktivnostInput[K]) =>
    setValue((prev) => ({ ...prev, [key]: v }));
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const statuses = statusOptions(role, aktivnost?.status ?? "ceka_se");

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = aktivnost ? await updateAktivnost(projekat, aktivnost.id, value) : await createAktivnost(projekat, value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(aktivnost ? "Aktivnost je sačuvana." : "Aktivnost je dodata.");
      onDone();
    });
  }

  function remove() {
    if (!aktivnost || !window.confirm(`Obrisati aktivnost „${aktivnost.naziv}“?`)) return;
    startTransition(async () => {
      const result = await deleteAktivnost(projekat, aktivnost.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Aktivnost je obrisana.");
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{aktivnost ? "Izmena aktivnosti" : "Nova aktivnost"}</DialogTitle>
        <DialogDescription>Rok, zaduženi i status. Odobrava samo koordinator logistike.</DialogDescription>
      </DialogHeader>

      <div>
        <label htmlFor="naziv" className={label}>Naziv</label>
        <input
          id="naziv"
          required
          maxLength={200}
          value={value.naziv}
          onChange={(e) => set("naziv", e.target.value)}
          placeholder="npr. Forma za pomoćnu logistiku"
          className={fonisField}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="rok" className={label}>Rok</label>
          <input id="rok" type="date" value={value.rok} onChange={(e) => set("rok", e.target.value)} className={fonisField} />
        </div>
        <div>
          <label htmlFor="status" className={label}>Status</label>
          <select
            id="status"
            value={value.status}
            onChange={(e) => set("status", e.target.value as AktivnostInput["status"])}
            className={fonisField}
          >
            {statuses.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className={label}>Zaduženi</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-active={value.ceoTim}
            aria-pressed={value.ceoTim}
            onClick={() => set("ceoTim", !value.ceoTim)}
            className={fonisChip}
          >
            Ceo tim
          </button>
          {clanovi.map((c) => (
            <button
              key={c.id}
              type="button"
              data-active={value.zaduzeni.includes(c.id)}
              aria-pressed={value.zaduzeni.includes(c.id)}
              onClick={() => set("zaduzeni", toggle(value.zaduzeni, c.id))}
              className={fonisChip}
            >
              {c.ime}
            </button>
          ))}
        </div>
        {clanovi.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">Nema članova. Dodaj ih na strani Članovi.</p>
        )}
      </fieldset>

      <fieldset>
        <legend className={label}>Radi se sa</legend>
        <div className="flex flex-wrap gap-2">
          {TIMOVI.map((t: Tim) => (
            <button
              key={t}
              type="button"
              data-active={value.saradnja.includes(t)}
              aria-pressed={value.saradnja.includes(t)}
              onClick={() => set("saradnja", toggle(value.saradnja, t))}
              className={fonisChip}
            >
              {TIM_LABELS[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="opis" className={label}>Opis</label>
        <textarea
          id="opis"
          rows={3}
          maxLength={5000}
          value={value.opis}
          onChange={(e) => set("opis", e.target.value)}
          placeholder="Šta tačno treba uraditi"
          className={fonisField}
        />
      </div>

      <div>
        <label htmlFor="napomena" className={label}>Napomena</label>
        <input
          id="napomena"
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
        {aktivnost ? (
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
