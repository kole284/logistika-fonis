"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangleIcon, CrownIcon, PencilIcon, PhoneIcon, PlusIcon } from "lucide-react";
import { deleteSmena, saveSmena } from "@/actions/faza2";
import { ChipPicker, fieldLabel, FormDialog, FormFooter, iconButton, RangeFields, useNow, useSubmit } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dayLabel } from "@/lib/agenda";
import { todayInBelgrade, type Clan } from "@/lib/aktivnosti";
import { duplaZaduzenja, pokrivenost, redniBrojevi, type Korak, type Smena, type SmenaInput } from "@/lib/masterplan";
import { cn } from "@/lib/utils";
import { byDay, isNow, rangeLabel, rangesOverlap, toRangeInput } from "@/lib/vreme";

/** Shifts by day: head, people, and warnings when the masterplan needs more. */
export function SmeneBoard({
  projekat,
  smene,
  koraci,
  clanovi,
  myClanId,
  canEdit,
}: {
  projekat: string;
  smene: Smena[];
  koraci: Korak[];
  clanovi: Clan[];
  myClanId: string | null;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState<{ smena: Smena | null; datum: string } | null>(null);
  const now = useNow();
  const clan = new Map(clanovi.map((c) => [c.id, c]));
  const rb = redniBrojevi(smene);
  const days = byDay(smene);
  const dupla = duplaZaduzenja(smene);
  const lastDay = days.at(-1)?.date ?? todayInBelgrade();

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          {dupla.map((d, i) => (
            <p key={i} className="flex items-center gap-2 text-sm text-amber-300">
              <AlertTriangleIcon className="size-4 shrink-0" />
              {clan.get(d.clanId)?.ime ?? "Član"} je u isto vreme u {rb.get(d.a.id)}. i {rb.get(d.b.id)}. smeni.
            </p>
          ))}
        </div>
        {canEdit && (
          <button type="button" onClick={() => setOpen({ smena: null, datum: lastDay })} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" /> Nova smena
          </button>
        )}
      </div>

      {days.length === 0 && (
        <p className="rounded-3xl bg-fonis-ink/70 p-6 text-sm text-muted-foreground">
          Nema smena. Dodaj ih po danima, sa šefom smene i ljudima. Pomoćna logistika se prijavljuje u modulu Prijava.
        </p>
      )}

      {days.map(({ date, items }) => (
        <div key={date} className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
          <h2 className="mb-4 text-xs tracking-widest text-fonis-accent uppercase">{dayLabel(date)}</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {items.map((s) => {
              const sef = s.sefId ? clan.get(s.sefId) : undefined;
              const sada = now !== null && isNow(s, now);
              const moja = myClanId !== null && (s.sefId === myClanId || s.clanovi.includes(myClanId));
              const nedostaje = koraci
                .filter((k) => rangesOverlap(k, s))
                .map((k) => ({ k, p: pokrivenost(k, smene) }))
                .filter(({ p }) => p.fali);
              return (
                <li key={s.id} className={cn("space-y-3 rounded-2xl border border-white/10 p-4", sada && "border-fonis-accent/70 bg-fonis-accent/10")}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {rb.get(s.id)}. smena <span className="ml-1 tabular-nums text-muted-foreground">{rangeLabel(s)}</span>
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-2 text-xs">
                        {sada && <span className="rounded-full bg-fonis-accent px-1.5 text-fonis-ink uppercase">sada</span>}
                        {moja && <span className="rounded-full border border-fonis-accent/60 px-1.5 text-fonis-accent">tvoja smena</span>}
                      </p>
                    </div>
                    {canEdit && (
                      <button type="button" onClick={() => setOpen({ smena: s, datum: date })} className={iconButton} aria-label={`Izmeni ${rb.get(s.id)}. smenu`}>
                        <PencilIcon className="size-4" />
                      </button>
                    )}
                  </div>
                  <p className="flex items-center gap-2 text-sm">
                    <CrownIcon className="size-4 text-fonis-accent" />
                    {sef ? sef.ime : <span className="text-muted-foreground">bez šefa smene</span>}
                    {sef?.telefon && (
                      <a href={`tel:${sef.telefon.replace(/[\s/-]/g, "")}`} className="inline-flex items-center gap-1 text-xs text-fonis-accent hover:underline">
                        <PhoneIcon className="size-3" /> {sef.telefon}
                      </a>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {s.clanovi.length === 0 ? (
                      <span className="text-sm text-muted-foreground">Još niko nije u smeni.</span>
                    ) : (
                      s.clanovi.map((id) => (
                        <span key={id} className={cn("rounded-full border px-2.5 py-1 text-xs", clan.get(id)?.pomocna ? "border-sky-400/40 text-sky-200" : "border-white/15")}>
                          {clan.get(id)?.ime ?? "?"}
                        </span>
                      ))
                    )}
                  </div>
                  {s.napomena && <p className="text-xs text-muted-foreground">{s.napomena}</p>}
                  {nedostaje.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-amber-300">
                      {nedostaje.map(({ k, p }) => (
                        <li key={k.id} className="flex items-center gap-1.5">
                          <AlertTriangleIcon className="size-3 shrink-0" />
                          {rangeLabel(k)} {k.naziv}: treba {p.treba}, na smenama {p.ima}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        Plavo: pomoćna logistika. Upozorenje se javlja kad masterplan u to vreme traži više ljudi nego što ih ima na svim smenama zajedno.
      </p>

      <FormDialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)} wide>
        {open && <SmenaForm projekat={projekat} smena={open.smena} datum={open.datum} clanovi={clanovi} onDone={() => setOpen(null)} />}
      </FormDialog>
    </section>
  );
}

function SmenaForm({ projekat, smena, datum, clanovi, onDone }: { projekat: string; smena: Smena | null; datum: string; clanovi: Clan[]; onDone: () => void }) {
  const [value, setValue] = useState<SmenaInput>(() => ({
    ...toRangeInput(smena, datum),
    sefId: smena?.sefId ?? "",
    clanovi: smena?.clanovi ?? [],
    napomena: smena?.napomena ?? "",
  }));
  const { error, isPending, run } = useSubmit(onDone);
  const logistika = clanovi.filter((c) => !c.pomocna);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => saveSmena(projekat, smena?.id ?? null, value), smena ? "Smena je sačuvana." : "Smena je dodata.");
  }
  function remove() {
    if (!smena || !window.confirm("Obrisati smenu? Ljudi se skidaju sa nje, a prijave za nju ostaju bez te smene.")) return;
    run(() => deleteSmena(projekat, smena.id), "Smena je obrisana.");
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">{smena ? "Izmena smene" : "Nova smena"}</DialogTitle>
        <DialogDescription>Noćna smena: kraj upiši manji od početka (23:00–06:00), pa se računa sledeći dan.</DialogDescription>
      </DialogHeader>
      <RangeFields id="smena" value={value} onChange={(r) => setValue({ ...value, ...r })} endRequired />
      <div>
        <label htmlFor="smena-sef" className={fieldLabel}>Šef smene</label>
        <select id="smena-sef" value={value.sefId} onChange={(e) => setValue({ ...value, sefId: e.target.value })} className={fonisField}>
          <option value="">Bez šefa</option>
          {logistika.map((c) => (
            <option key={c.id} value={c.id}>{c.ime}</option>
          ))}
        </select>
      </div>
      <ChipPicker
        label="Logistika"
        items={logistika.filter((c) => c.id !== value.sefId).map((c) => ({ id: c.id, label: c.ime }))}
        selected={value.clanovi}
        onChange={(ids) => setValue({ ...value, clanovi: ids })}
        empty="Dodaj članove logistike u modulu Članovi."
      />
      <ChipPicker
        label="Pomoćna logistika"
        items={clanovi.filter((c) => c.pomocna).map((c) => ({ id: c.id, label: c.ime }))}
        selected={value.clanovi}
        onChange={(ids) => setValue({ ...value, clanovi: ids })}
        empty="Niko još nije prihvaćen. Prijave su u modulu Prijava."
      />
      <div>
        <label htmlFor="smena-napomena" className={fieldLabel}>Napomena</label>
        <textarea id="smena-napomena" rows={2} maxLength={2000} value={value.napomena} onChange={(e) => setValue({ ...value, napomena: e.target.value })} placeholder="sastanak smene u sali 12" className={fonisField} />
      </div>
      <FormFooter error={error} isPending={isPending} onDelete={smena ? remove : undefined} />
    </form>
  );
}
