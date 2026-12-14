"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { deleteClan, saveClan } from "@/actions/clanovi";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Clan } from "@/lib/aktivnosti";
import type { ClanInput } from "@/lib/clanovi";
import { cn } from "@/lib/utils";

const label = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";

export function ClanoviTable({ projekat, clanovi, canEdit }: { projekat: string; clanovi: Clan[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<Clan | null>(null);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function edit(c: Clan | null) {
    setEditing(c);
    setOpen(true);
  }

  function remove(c: Clan) {
    if (!window.confirm(`Ukloniti člana ${c.ime}? Skida se i sa aktivnosti na kojima je zadužen.`)) return;
    startTransition(async () => {
      const result = await deleteClan(projekat, c.id);
      if (!result.ok) toast.error(result.error);
      else toast.success(`${c.ime} je uklonjen/a.`);
    });
  }

  const groups = [
    { title: "Logistika", list: clanovi.filter((c) => !c.pomocna) },
    { title: "Pomoćna logistika", list: clanovi.filter((c) => c.pomocna) },
  ];

  return (
    <section className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
      {canEdit && (
        <div className="mb-5 flex justify-end">
          <button type="button" onClick={() => edit(null)} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" />
            Novi član
          </button>
        </div>
      )}
      {groups.map(({ title, list }) => (
        <div key={title} className="mb-8 last:mb-0">
          <h2 className="mb-3 text-xs tracking-widest text-muted-foreground uppercase">
            {title} <span className="opacity-70">{list.length}</span>
          </h2>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nema nikoga.</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {list.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3 text-sm">
                  <span className="min-w-40 font-medium">{c.ime}</span>
                  <span className="min-w-56 text-muted-foreground">{c.email ?? "bez mejla"}</span>
                  {c.telefon ? (
                    <a href={`tel:${c.telefon.replace(/[\s/-]/g, "")}`} className="text-fonis-accent hover:underline">
                      {c.telefon}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">bez telefona</span>
                  )}
                  {canEdit && (
                    <span className="ml-auto flex gap-1">
                      <button
                        type="button"
                        onClick={() => edit(c)}
                        aria-label={`Izmeni ${c.ime}`}
                        className="rounded-full p-2 text-muted-foreground hover:bg-white/10 hover:text-white"
                      >
                        <PencilIcon className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(c)}
                        disabled={isPending}
                        aria-label={`Ukloni ${c.ime}`}
                        className="rounded-full p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2Icon className="size-4" />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          {open && <ClanForm key={editing?.id ?? "novi"} projekat={projekat} clan={editing} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ClanForm({ projekat, clan, onDone }: { projekat: string; clan: Clan | null; onDone: () => void }) {
  const [value, setValue] = useState<ClanInput>({
    ime: clan?.ime ?? "",
    email: clan?.email ?? "",
    telefon: clan?.telefon ?? "",
    pomocna: clan?.pomocna ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveClan(projekat, clan?.id ?? null, value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(clan ? "Član je sačuvan." : "Član je dodat.");
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{clan ? "Izmena člana" : "Novi član"}</DialogTitle>
        <DialogDescription>Mejl upiši ako član ima FONIS nalog, da vidi svoje aktivnosti.</DialogDescription>
      </DialogHeader>
      <div>
        <label htmlFor="ime" className={label}>Ime i prezime</label>
        <input id="ime" required maxLength={120} value={value.ime} onChange={(e) => setValue({ ...value, ime: e.target.value })} className={fonisField} />
      </div>
      <div>
        <label htmlFor="email" className={label}>Mejl</label>
        <input id="email" type="email" value={value.email} onChange={(e) => setValue({ ...value, email: e.target.value })} placeholder="ime.prezime@fonis.rs" className={fonisField} />
      </div>
      <div>
        <label htmlFor="telefon" className={label}>Telefon</label>
        <input id="telefon" type="tel" value={value.telefon} onChange={(e) => setValue({ ...value, telefon: e.target.value })} placeholder="+381..." className={fonisField} />
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" checked={value.pomocna} onChange={(e) => setValue({ ...value, pomocna: e.target.checked })} className="size-4 accent-fonis-accent" />
        Pomoćna logistika
      </label>
      {error && (
        <p role="alert" className="rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm">{error}</p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={isPending} className={fonisPill}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />}
          Sačuvaj
        </button>
      </div>
    </form>
  );
}
