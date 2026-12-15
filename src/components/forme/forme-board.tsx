"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { CopyIcon, ExternalLinkIcon, FileTextIcon, Loader2Icon, PencilIcon, PlusIcon, TableIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { napraviFormu, skiniFormu } from "@/actions/forme";
import { fieldLabel, FormDialog } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MAX_NASLOV, MAX_OPIS, openEditor, type Forma } from "@/lib/forme";
import { cn } from "@/lib/utils";

export type FormaKartica = Forma & { mozeDaSkine: boolean };

const akcija =
  "inline-flex h-9 items-center gap-2 rounded-full border border-white/15 px-3 text-xs text-white transition-colors hover:border-fonis-accent hover:text-fonis-accent disabled:opacity-50";

/** The project's Google forms, with "Nova forma" for logistika. */
export function FormeBoard({ projekat, forme, canEdit }: { projekat: string; forme: FormaKartica[]; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-6">
      {canEdit && (
        <div className="flex justify-end">
          <button type="button" onClick={() => setOpen(true)} className={fonisPill}>
            <PlusIcon className="size-4" /> Nova forma
          </button>
        </div>
      )}
      {forme.length === 0 ? (
        <p className="text-sm text-muted-foreground">Još nema formi.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {forme.map((f) => (
            <Kartica key={f.googleFormId} projekat={projekat} forma={f} canEdit={canEdit} />
          ))}
        </ul>
      )}
      {canEdit && (
        <FormDialog open={open} onOpenChange={setOpen}>
          <NovaForma projekat={projekat} onDone={() => setOpen(false)} />
        </FormDialog>
      )}
    </div>
  );
}

function Kartica({ projekat, forma: f, canEdit }: { projekat: string; forma: FormaKartica; canEdit: boolean }) {
  const [isPending, startTransition] = useTransition();
  const [potvrda, setPotvrda] = useState(false);

  async function kopiraj() {
    if (!f.linkZaPopunjavanje) return;
    try {
      await navigator.clipboard.writeText(f.linkZaPopunjavanje);
      toast.success("Link za popunjavanje je kopiran.");
    } catch {
      toast.error("Kopiranje nije uspelo; otvori formu i kopiraj adresu.");
    }
  }

  function skini() {
    setPotvrda(false);
    startTransition(async () => {
      const r = await skiniFormu(projekat, f.googleFormId);
      if (r.ok) toast.success("Forma je skinuta sa spiska (u Google-u ostaje).");
      else toast.error(r.error);
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-start gap-3">
        <FileTextIcon className="mt-0.5 size-5 shrink-0 text-fonis-accent" />
        <div className="min-w-0">
          <h3 className="font-medium break-words">{f.naslov ?? "Forma nije dostupna u Google-u"}</h3>
          <p className="text-xs text-muted-foreground">
            {f.vlasnikEmail} · {new Date(f.createdAt).toLocaleDateString("sr-Latn-RS", { timeZone: "Europe/Belgrade" })}
          </p>
          {f.opis && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{f.opis}</p>}
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <Link href={`/${projekat}/forme/${f.googleFormId}`} className={akcija}>
          <TableIcon className="size-3.5" /> Odgovori
        </Link>
        {f.linkZaPopunjavanje && (
          <>
            <button type="button" onClick={kopiraj} className={akcija}>
              <CopyIcon className="size-3.5" /> Kopiraj link
            </button>
            <a href={f.linkZaPopunjavanje} target="_blank" rel="noreferrer" className={akcija}>
              <ExternalLinkIcon className="size-3.5" /> Popuni
            </a>
          </>
        )}
        {canEdit && (
          <button type="button" onClick={() => openEditor(f.googleFormId)} className={akcija}>
            <PencilIcon className="size-3.5" /> Uredi u Google Forms
          </button>
        )}
        {f.mozeDaSkine &&
          (potvrda ? (
            <span className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Skinuti sa spiska?</span>
              <button type="button" className="font-bold text-destructive hover:underline" onClick={skini}>
                Da
              </button>
              <button type="button" className="font-bold hover:underline" onClick={() => setPotvrda(false)}>
                Ne
              </button>
            </span>
          ) : (
            <button
              type="button"
              aria-label={`Skini ${f.naslov ?? "formu"} sa spiska`}
              title="Skini sa spiska"
              disabled={isPending}
              onClick={() => setPotvrda(true)}
              className={cn(akcija, "hover:border-destructive hover:text-destructive")}
            >
              <Trash2Icon className="size-3.5" />
            </button>
          ))}
      </div>
    </li>
  );
}

function NovaForma({ projekat, onDone }: { projekat: string; onDone: () => void }) {
  const [isPending, startTransition] = useTransition();
  const [naslov, setNaslov] = useState("");
  const [opis, setOpis] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (naslov.trim() === "") return;
    setError(null);
    startTransition(async () => {
      const r = await napraviFormu(projekat, naslov, opis);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      onDone();
      // A window opened after the request may be blocked; then offer a button.
      if (openEditor(r.googleFormId)) toast.success("Forma je napravljena. Pitanja dodaj u Google Forms.");
      else toast.success("Forma je napravljena.", { action: { label: "Otvori u Google Forms", onClick: () => openEditor(r.googleFormId) } });
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Nova forma</DialogTitle>
        <DialogDescription>
          Pravi se na tvom FONIS Google nalogu i otvara u Google Forms, gde dodaješ pitanja. Popunjava je bilo ko sa linkom.
        </DialogDescription>
      </DialogHeader>
      <label className="block">
        <span className={fieldLabel}>Naslov</span>
        <input value={naslov} onChange={(e) => setNaslov(e.target.value)} maxLength={MAX_NASLOV} required className={fonisField} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Opis (nije obavezan)</span>
        <textarea value={opis} onChange={(e) => setOpis(e.target.value)} maxLength={MAX_OPIS} rows={3} className={cn(fonisField, "resize-y")} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={isPending || naslov.trim() === ""} className={cn(fonisPill, "disabled:opacity-50")}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />} Napravi formu
        </button>
      </div>
    </form>
  );
}
