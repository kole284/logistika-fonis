"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangleIcon, MapPinIcon, PencilIcon, PlusIcon, UsersIcon } from "lucide-react";
import { deleteKorak, saveKorak } from "@/actions/faza2";
import { fieldLabel, FormDialog, FormFooter, iconButton, RangeFields, useNow, useSubmit } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dayLabel } from "@/lib/agenda";
import { todayInBelgrade } from "@/lib/aktivnosti";
import type { SalaNaziv } from "@/lib/data/faza2";
import { pokrivenost, type Korak, type KorakInput, type Smena } from "@/lib/masterplan";
import { cn } from "@/lib/utils";
import { byDay, isNow, rangeLabel, toRangeInput } from "@/lib/vreme";

/** The day plan: steps by day, with who does them and whether shifts cover them. */
export function MasterplanBoard({
  projekat,
  koraci,
  smene,
  sale,
  canEdit,
}: {
  projekat: string;
  koraci: Korak[];
  smene: Smena[];
  sale: SalaNaziv[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState<{ korak: Korak | null; datum: string } | null>(null);
  const now = useNow();
  const salaNaziv = new Map(sale.map((s) => [s.id, s.naziv]));
  const days = byDay(koraci);
  const fali = koraci.filter((k) => pokrivenost(k, smene).fali).length;
  const lastDay = days.at(-1)?.date ?? todayInBelgrade();

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {fali > 0 ? (
          <p className="flex items-center gap-2 text-sm text-amber-300">
            <AlertTriangleIcon className="size-4" />
            {fali === 1 ? "1 korak nema dovoljno ljudi na smeni." : `${fali} koraka nemaju dovoljno ljudi na smenama.`}
          </p>
        ) : (
          <span />
        )}
        {canEdit && (
          <button type="button" onClick={() => setOpen({ korak: null, datum: lastDay })} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" /> Novi korak
          </button>
        )}
      </div>

      {days.length === 0 && (
        <p className="rounded-3xl bg-fonis-ink/70 p-6 text-sm text-muted-foreground">
          Masterplan je prazan. Dodaj korake dana: od dolaska logistike i preuzimanja ključeva do pospremanja.
        </p>
      )}

      {days.map(({ date, items }) => (
        <div key={date} className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
          <h2 className="mb-4 text-xs tracking-widest text-fonis-accent uppercase">{dayLabel(date)}</h2>
          <ol className="space-y-3">
            {items.map((k) => {
              const p = pokrivenost(k, smene);
              const sada = now !== null && isNow(k, now);
              return (
                <li
                  key={k.id}
                  className={cn(
                    "grid gap-x-4 gap-y-1 rounded-2xl border border-white/10 p-4 sm:grid-cols-[7rem_1fr_auto]",
                    sada && "border-fonis-accent/70 bg-fonis-accent/10",
                  )}
                >
                  <div className="text-sm tabular-nums text-muted-foreground">
                    {rangeLabel(k)}
                    {sada && <span className="ml-2 rounded-full bg-fonis-accent px-1.5 text-[10px] text-fonis-ink uppercase">sada</span>}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium">{k.naziv}</p>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {k.zaduzeni && <span>{k.zaduzeni}</span>}
                      {k.salaId && salaNaziv.get(k.salaId) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPinIcon className="size-3" /> {salaNaziv.get(k.salaId)}
                        </span>
                      )}
                    </p>
                    {k.podzadaci && (
                      <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
                        {k.podzadaci.split("\n").map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex items-start gap-2 sm:justify-end">
                    <span
                      title={p.bezSmene ? "Nijedna smena nije u ovo vreme" : `${p.ima} ljudi na smenama u ovo vreme`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs tabular-nums",
                        p.fali ? "border-amber-400/60 text-amber-300" : "border-white/15 text-muted-foreground",
                      )}
                    >
                      <UsersIcon className="size-3" />
                      {p.treba === null ? `svi slobodni (${p.ima})` : `${p.ima}/${p.treba}`}
                    </span>
                    {canEdit && (
                      <button type="button" onClick={() => setOpen({ korak: k, datum: date })} className={iconButton} aria-label={`Izmeni ${k.naziv}`}>
                        <PencilIcon className="size-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}

      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} wide>
        {open && <KorakForm projekat={projekat} korak={open.korak} datum={open.datum} sale={sale} onDone={() => setOpen(null)} />}
      </FormDialog>
    </section>
  );
}

function KorakForm({ projekat, korak, datum, sale, onDone }: { projekat: string; korak: Korak | null; datum: string; sale: SalaNaziv[]; onDone: () => void }) {
  const [value, setValue] = useState<KorakInput>(() => ({
    ...toRangeInput(korak, datum),
    naziv: korak?.naziv ?? "",
    zaduzeni: korak?.zaduzeni ?? "Logistika",
    brojLjudi: korak?.brojLjudi ? String(korak.brojLjudi) : "",
    podzadaci: korak?.podzadaci ?? "",
    salaId: korak?.salaId ?? "",
  }));
  const { error, isPending, run } = useSubmit(onDone);
  const set = (k: keyof KorakInput) => (e: { target: { value: string } }) => setValue({ ...value, [k]: e.target.value });

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => saveKorak(projekat, korak?.id ?? null, value), korak ? "Korak je sačuvan." : "Korak je dodat.");
  }
  function remove() {
    if (!korak || !window.confirm(`Obrisati korak „${korak.naziv}“?`)) return;
    run(() => deleteKorak(projekat, korak.id), "Korak je obrisan.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{korak ? "Izmena koraka" : "Novi korak"}</DialogTitle>
        <DialogDescription>Kao red u masterplanu: vreme, aktivnost, ko je zadužen i koliko ljudi treba.</DialogDescription>
      </DialogHeader>
      <RangeFields id="korak" value={value} onChange={(r) => setValue({ ...value, ...r })} />
      <div>
        <label htmlFor="korak-naziv" className={fieldLabel}>Aktivnost</label>
        <input id="korak-naziv" required maxLength={200} value={value.naziv} onChange={set("naziv")} placeholder="Donošenje pića i hrane" className={fonisField} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="korak-zaduzeni" className={fieldLabel}>Zadužen/a</label>
          <input id="korak-zaduzeni" list="korak-timovi" maxLength={200} value={value.zaduzeni} onChange={set("zaduzeni")} className={fonisField} />
          <datalist id="korak-timovi">
            {["Logistika", "Pomoćna logistika", "Koordinator logistike", "HR", "CR", "PR", "IT"].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="korak-ljudi" className={fieldLabel}>Broj ljudi</label>
          <input id="korak-ljudi" inputMode="numeric" value={value.brojLjudi} onChange={set("brojLjudi")} placeholder="prazno: svi slobodni" className={fonisField} />
        </div>
      </div>
      <div>
        <label htmlFor="korak-sala" className={fieldLabel}>Sala</label>
        <select id="korak-sala" value={value.salaId} onChange={set("salaId")} className={fonisField}>
          <option value="">Bez sale</option>
          {sale.map((s) => (
            <option key={s.id} value={s.id}>{s.naziv}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="korak-podzadaci" className={fieldLabel}>Podzadaci (jedan po redu)</label>
        <textarea id="korak-podzadaci" rows={4} maxLength={4000} value={value.podzadaci} onChange={set("podzadaci")} placeholder={"Preneti piće i grickalice u salu 12\nRazvrstati akreditacije"} className={fonisField} />
      </div>
      <FormFooter error={error} isPending={isPending} onDelete={korak ? remove : undefined} />
    </form>
  );
}
