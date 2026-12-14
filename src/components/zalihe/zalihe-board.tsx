"use client";

import { useState, useTransition } from "react";
import { MapPinIcon, PencilIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { setRaspodela } from "@/actions/zalihe";
import { fonisChip, fonisPill } from "@/components/fonis-styles";
import { LokacijaForm, ProizvodForm, StanjeForm, ZaliheDialog } from "@/components/zalihe/zalihe-dialogs";
import { canWork, type LogistikaAccess } from "@/lib/auth/roles";
import type { SalaIzbor } from "@/lib/data/zalihe";
import { cn } from "@/lib/utils";
import { formatPaketi, raspodeljeno, slobodno, type Lokacija, type Proizvod } from "@/lib/zalihe";

type Tab = "stanje" | "raspodela";
type Open =
  | { kind: "proizvod"; proizvod: Proizvod | null }
  | { kind: "stanje"; proizvod: Proizvod }
  | { kind: "lokacija"; lokacija: Lokacija | null };

const iconButton = "rounded-full p-2 text-muted-foreground hover:bg-white/10 hover:text-white";
const th = "px-3 py-2 text-left text-xs font-normal tracking-widest text-muted-foreground uppercase";

/** Stock and where it is, for one project. */
export function ZaliheBoard({
  projekat,
  proizvodi,
  lokacije,
  sale,
  role,
}: {
  projekat: string;
  proizvodi: Proizvod[];
  lokacije: Lokacija[];
  sale: SalaIzbor[];
  role: LogistikaAccess;
}) {
  const [tab, setTab] = useState<Tab>("stanje");
  const [open, setOpen] = useState<Open | null>(null);
  const edit = canWork(role);
  const close = () => setOpen(null);

  const zaPorucivanje = proizvodi.filter((p) => p.poruciti > 0);
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "stanje", label: "Stanje", count: zaPorucivanje.length || undefined },
    { id: "raspodela", label: "Raspodela" },
  ];

  return (
    <section className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Zalihe" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-active={tab === t.id} onClick={() => setTab(t.id)} className={fonisChip}>
              {t.label}
              {t.count !== undefined && <span className="rounded-full bg-fonis-accent/80 px-1.5 text-[10px] text-white">{t.count}</span>}
            </button>
          ))}
        </div>
        {edit && tab === "stanje" && (
          <button type="button" onClick={() => setOpen({ kind: "proizvod", proizvod: null })} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" /> Novi proizvod
          </button>
        )}
        {edit && tab === "raspodela" && (
          <button type="button" onClick={() => setOpen({ kind: "lokacija", lokacija: null })} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" /> Nova lokacija
          </button>
        )}
      </div>

      {tab === "stanje" && <StanjeTab proizvodi={proizvodi} edit={edit} setOpen={setOpen} />}
      {tab === "raspodela" && <RaspodelaTab projekat={projekat} proizvodi={proizvodi} lokacije={lokacije} sale={sale} edit={edit} setOpen={setOpen} />}

      <ZaliheDialog open={open !== null} onOpenChange={(o) => !o && close()}>
        {open?.kind === "proizvod" && <ProizvodForm projekat={projekat} proizvod={open.proizvod} onDone={close} />}
        {open?.kind === "stanje" && <StanjeForm projekat={projekat} proizvod={open.proizvod} onDone={close} />}
        {open?.kind === "lokacija" && <LokacijaForm projekat={projekat} lokacija={open.lokacija} sale={sale} onDone={close} />}
      </ZaliheDialog>
    </section>
  );
}

function Kolicina({ n, pakovanje }: { n: number; pakovanje: number }) {
  return (
    <span className="tabular-nums">
      {n}
      {pakovanje > 1 && n >= pakovanje && <span className="ml-1.5 text-xs text-muted-foreground">({formatPaketi(n, pakovanje)})</span>}
    </span>
  );
}

function StanjeTab({ proizvodi, edit, setOpen }: { proizvodi: Proizvod[]; edit: boolean; setOpen: (o: Open) => void }) {
  if (proizvodi.length === 0) {
    return <p className="text-sm text-muted-foreground">Još nema proizvoda. Dodaj sokove, vodu, čaše... i koliko ih treba.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-white/10">
            <th className={th}>Proizvod</th>
            <th className={th}>Na stanju</th>
            <th className={th}>Idealno</th>
            <th className={th}>Poručiti</th>
            <th className={th}>Nije raspoređeno</th>
            {edit && <th className={th}><span className="sr-only">Radnje</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {proizvodi.map((p) => (
            <tr key={p.id}>
              <td className="px-3 py-3">
                <span className="font-medium">{p.naziv}</span>
                {p.pakovanje > 1 && <span className="ml-2 text-xs text-muted-foreground">pak. {p.pakovanje}</span>}
                {p.napomena && <p className="text-xs text-muted-foreground">{p.napomena}</p>}
              </td>
              <td className="px-3 py-3">
                {edit ? (
                  <button type="button" onClick={() => setOpen({ kind: "stanje", proizvod: p })} className="rounded-full px-2 py-1 hover:bg-white/10" aria-label={`Promeni stanje: ${p.naziv}`}>
                    <Kolicina n={p.stanje} pakovanje={p.pakovanje} />
                  </button>
                ) : (
                  <Kolicina n={p.stanje} pakovanje={p.pakovanje} />
                )}
              </td>
              <td className="px-3 py-3"><Kolicina n={p.idealno} pakovanje={p.pakovanje} /></td>
              <td className={cn("px-3 py-3", p.poruciti > 0 ? "text-fonis-accent" : "text-muted-foreground")}>
                {p.poruciti > 0 ? <Kolicina n={p.poruciti} pakovanje={p.pakovanje} /> : "—"}
              </td>
              <td className="px-3 py-3 text-muted-foreground tabular-nums">{slobodno(p)}</td>
              {edit && (
                <td className="px-3 py-3">
                  <span className="flex justify-end gap-1">
                    <button type="button" onClick={() => setOpen({ kind: "proizvod", proizvod: p })} className={iconButton} aria-label={`Izmeni ${p.naziv}`}>
                      <PencilIcon className="size-4" />
                    </button>
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RaspodelaTab({
  projekat,
  proizvodi,
  lokacije,
  sale,
  edit,
  setOpen,
}: {
  projekat: string;
  proizvodi: Proizvod[];
  lokacije: Lokacija[];
  sale: SalaIzbor[];
  edit: boolean;
  setOpen: (o: Open) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const salaNaziv = (id: string | null) => sale.find((s) => s.id === id)?.naziv;

  if (lokacije.length === 0) {
    return <p className="text-sm text-muted-foreground">Još nema lokacija. Dodaj gde se zalihe nose, npr. Amfiteatar 4 ili pomoćna prostorija.</p>;
  }
  if (proizvodi.length === 0) {
    return <p className="text-sm text-muted-foreground">Prvo dodaj proizvode na kartici Stanje.</p>;
  }

  function save(p: Proizvod, l: Lokacija, text: string, before: number) {
    if (text.trim() === String(before) || (text.trim() === "" && before === 0)) return;
    startTransition(async () => {
      const result = await setRaspodela(projekat, p.id, l.id, text);
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Upiši koliko čega ide gde (može i 2×24). Prazno ili 0 skida proizvod sa lokacije.</p>
      <div className="overflow-x-auto">
        <table className={cn("w-full text-sm", isPending && "opacity-70")}>
          <thead>
            <tr className="border-b border-white/10">
              <th className={th}>Proizvod</th>
              {lokacije.map((l) => (
                <th key={l.id} className={th}>
                  {edit ? (
                    <button type="button" onClick={() => setOpen({ kind: "lokacija", lokacija: l })} className="inline-flex items-center gap-1 normal-case tracking-normal hover:text-white" aria-label={`Izmeni lokaciju ${l.naziv}`}>
                      {l.naziv}
                      <PencilIcon className="size-3" />
                    </button>
                  ) : (
                    <span className="normal-case tracking-normal">{l.naziv}</span>
                  )}
                  {salaNaziv(l.salaId) && (
                    <span className="mt-0.5 flex items-center gap-1 text-[10px] normal-case tracking-normal">
                      <MapPinIcon className="size-3" /> {salaNaziv(l.salaId)}
                    </span>
                  )}
                </th>
              ))}
              <th className={th}>Nije raspoređeno</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {proizvodi.map((p) => (
              <tr key={p.id}>
                <td className="px-3 py-2 font-medium">
                  {p.naziv}
                  <span className="block text-xs font-normal text-muted-foreground">
                    stanje {p.stanje}, raspoređeno {raspodeljeno(p)}
                  </span>
                </td>
                {lokacije.map((l) => {
                  const tu = p.raspodela.find((r) => r.lokacijaId === l.id)?.kolicina ?? 0;
                  return (
                    <td key={l.id} className="px-3 py-2">
                      {edit ? (
                        <input
                          key={`${p.id}:${l.id}:${tu}`}
                          defaultValue={tu || ""}
                          placeholder="0"
                          aria-label={`${p.naziv} u ${l.naziv}`}
                          onBlur={(e) => save(p, l, e.target.value, tu)}
                          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                          className="h-9 w-24 rounded-full border border-input bg-white/5 px-3 text-sm tabular-nums outline-none focus-visible:border-fonis-accent"
                        />
                      ) : (
                        <span className="tabular-nums">{tu || "—"}</span>
                      )}
                    </td>
                  );
                })}
                <td className={cn("px-3 py-2 tabular-nums", slobodno(p) > 0 ? "text-fonis-accent" : "text-muted-foreground")}>{slobodno(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
