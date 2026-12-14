"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangleIcon, PlusIcon, SearchIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { setStatus } from "@/actions/aktivnosti";
import { AktivnostDialog } from "@/components/aktivnosti/aktivnost-dialog";
import { fonisChip, fonisPill, fonisSelect } from "@/components/fonis-styles";
import {
  filterAktivnosti,
  isDueSoon,
  isLate,
  sortAktivnosti,
  STATUS_LABELS,
  STATUSI,
  statusOptions,
  TIM_LABELS,
  type Aktivnost,
  type Clan,
  type Filter,
  type Status,
} from "@/lib/aktivnosti";
import { canWork, type LogistikaAccess } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<Status, string> = {
  ceka_se: "border-white/20 text-muted-foreground",
  dodeljeno: "border-sky-400/50 text-sky-300",
  poslato_na_proveru: "border-fonis-accent/70 text-fonis-accent",
  odobreno: "border-emerald-400/60 text-emerald-300",
};

function formatRok(rok: string | null): string {
  if (!rok) return "bez roka";
  const [y, m, d] = rok.split("-");
  return `${Number(d)}.${Number(m)}.${y}.`;
}

/** Activities table with filters, inline status and the add/edit dialog. */
export function AktivnostiBoard({
  projekat,
  aktivnosti,
  clanovi,
  role,
  myClanId,
  today,
}: {
  projekat: string;
  aktivnosti: Aktivnost[];
  clanovi: Clan[];
  role: LogistikaAccess;
  /** The signed-in user's row in `clan` (matched by email), for "moje". */
  myClanId: string | null;
  today: string;
}) {
  const [filter, setFilter] = useState<Filter>(myClanId ? "moje" : "sve");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Aktivnost | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const work = canWork(role);
  const names = useMemo(() => new Map(clanovi.map((c) => [c.id, c.ime])), [clanovi]);

  const counts = useMemo(
    () => ({
      sve: aktivnosti.length,
      moje: filterAktivnosti(aktivnosti, "moje", { today, clanId: myClanId }).length,
      kasni: filterAktivnosti(aktivnosti, "kasni", { today, clanId: myClanId }).length,
    }),
    [aktivnosti, today, myClanId],
  );
  const shown = sortAktivnosti(filterAktivnosti(aktivnosti, filter, { today, clanId: myClanId, query }));

  function open(a: Aktivnost | null) {
    setEditing(a);
    setDialogOpen(true);
  }

  function changeStatus(a: Aktivnost, status: Status) {
    startTransition(async () => {
      const result = await setStatus(projekat, a.id, status);
      if (!result.ok) toast.error(result.error);
      else toast.success(`${a.naziv}: ${STATUS_LABELS[status]}`);
    });
  }

  const filters: { value: Filter; label: string; count?: number }[] = [
    { value: "moje", label: "Moje", count: counts.moje },
    { value: "sve", label: "Sve", count: counts.sve },
    { value: "kasni", label: "Kasne", count: counts.kasni },
    ...STATUSI.map((s) => ({ value: s as Filter, label: STATUS_LABELS[s] })),
  ];

  return (
    <section className="rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              data-active={filter === f.value}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(fonisChip, f.value === "kasni" && counts.kasni > 0 && "text-red-300")}
            >
              {f.label}
              {f.count !== undefined && <span className="opacity-70">{f.count}</span>}
            </button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Pretraga po nazivu</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pretraga"
            className="h-9 w-full rounded-full border border-input bg-white/5 pr-4 pl-10 text-sm text-white outline-none placeholder:text-muted-foreground focus-visible:border-fonis-accent"
          />
        </label>
        {work && (
          <button type="button" onClick={() => open(null)} className={cn(fonisPill, "px-5 py-2")}>
            <PlusIcon className="size-4" />
            Nova
          </button>
        )}
      </div>

      {filter === "moje" && !myClanId && (
        <p className="mb-4 text-sm text-muted-foreground">
          Tvoj mejl nije upisan ni kod jednog člana, pa „Moje“ pokazuje samo aktivnosti celog tima. Upiši ga na
          strani Članovi.
        </p>
      )}

      {/* Phones: one card per activity; from md up: the table. */}
      <ul className="divide-y divide-white/10 md:hidden">
        {shown.map((a) => (
          <li key={a.id} className={cn("space-y-2 py-3", isLate(a, today) && "-mx-2 rounded-xl bg-red-500/[0.06] px-2")}>
            <Naziv a={a} work={work} onOpen={open} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Rok a={a} today={today} />
              <StatusPicker a={a} role={role} disabled={isPending} onChange={changeStatus} />
            </div>
            <Zaduzeni a={a} names={names} />
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="text-xs tracking-widest text-muted-foreground uppercase">
            <tr>
              <th scope="col" className="pb-3 font-normal">Aktivnost</th>
              <th scope="col" className="pb-3 font-normal">Rok</th>
              <th scope="col" className="pb-3 font-normal">Zaduženi</th>
              <th scope="col" className="pb-3 font-normal">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {shown.map((a) => (
              <tr key={a.id} className={cn(isLate(a, today) && "bg-red-500/[0.06]")}>
                <td className="max-w-md py-3 pr-4 align-top">
                  <Naziv a={a} work={work} onOpen={open} />
                </td>
                <td className="py-3 pr-4 align-top whitespace-nowrap">
                  <Rok a={a} today={today} />
                </td>
                <td className="py-3 pr-4 align-top">
                  <Zaduzeni a={a} names={names} />
                </td>
                <td className="py-3 align-top">
                  <StatusPicker a={a} role={role} disabled={isPending} onChange={changeStatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {aktivnosti.length === 0 ? "Još nema aktivnosti." : "Nema aktivnosti za ovaj filter."}
        </p>
      )}

      <AktivnostDialog
        projekat={projekat}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        aktivnost={editing}
        clanovi={clanovi}
        role={role}
      />
    </section>
  );
}

function Naziv({ a, work, onOpen }: { a: Aktivnost; work: boolean; onOpen: (a: Aktivnost) => void }) {
  return (
    <div>
      <button
        type="button"
        onClick={() => onOpen(a)}
        disabled={!work}
        className="text-left font-medium hover:text-fonis-accent disabled:hover:text-inherit"
      >
        {a.naziv}
      </button>
      {(a.saradnja.length > 0 || a.napomena) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {a.saradnja.length > 0 && <>sa {a.saradnja.map((t) => TIM_LABELS[t]).join(", ")}</>}
          {a.saradnja.length > 0 && a.napomena && " · "}
          {a.napomena}
        </p>
      )}
    </div>
  );
}

function Rok({ a, today }: { a: Aktivnost; today: string }) {
  const late = isLate(a, today);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        late && "font-medium text-red-300",
        isDueSoon(a, today) && "text-fonis-accent",
        !a.rok && "text-muted-foreground",
      )}
    >
      {late && <AlertTriangleIcon className="size-3.5" aria-label="Rok je prošao" />}
      {formatRok(a.rok)}
    </span>
  );
}

function Zaduzeni({ a, names }: { a: Aktivnost; names: Map<string, string> }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {a.ceoTim && (
        <span className="inline-flex items-center gap-1 rounded-full bg-fonis-accent/15 px-2 py-0.5 text-xs">
          <UsersIcon className="size-3" />
          Ceo tim
        </span>
      )}
      {a.zaduzeni.map((id) => (
        <span key={id} className="rounded-full bg-white/10 px-2 py-0.5 text-xs">
          {names.get(id) ?? "?"}
        </span>
      ))}
      {!a.ceoTim && a.zaduzeni.length === 0 && <span className="text-xs text-muted-foreground">niko</span>}
    </span>
  );
}

function StatusPicker({
  a,
  role,
  disabled,
  onChange,
}: {
  a: Aktivnost;
  role: LogistikaAccess;
  disabled: boolean;
  onChange: (a: Aktivnost, status: Status) => void;
}) {
  const options = statusOptions(role, a.status);
  if (options.length <= 1) {
    return (
      <span className={cn("inline-flex h-9 items-center rounded-full border px-3 text-sm", STATUS_STYLE[a.status])}>
        {STATUS_LABELS[a.status]}
      </span>
    );
  }
  return (
    <select
      aria-label={`Status: ${a.naziv}`}
      value={a.status}
      disabled={disabled}
      onChange={(e) => onChange(a, e.target.value as Status)}
      className={cn(fonisSelect, STATUS_STYLE[a.status])}
    >
      {options.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  );
}
