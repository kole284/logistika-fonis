"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangleIcon, MapPinIcon, PlusIcon } from "lucide-react";
import { StavkaDialog } from "@/components/agenda/stavka-dialog";
import { fonisPill } from "@/components/fonis-styles";
import {
  dayLabel,
  groupByDay,
  isoToBelgrade,
  nowAndNext,
  outsideRoomWindow,
  roomConflicts,
  type AgendaStavka,
} from "@/lib/agenda";
import { todayInBelgrade } from "@/lib/aktivnosti";
import { canWork, type LogistikaAccess } from "@/lib/auth/roles";
import type { Sala } from "@/lib/sale";
import { cn } from "@/lib/utils";

function timeRange(s: AgendaStavka): string {
  const start = isoToBelgrade(s.pocetak).time;
  return s.kraj ? `${start}–${isoToBelgrade(s.kraj).time}` : start;
}

/** The current time, set only after mount so server and client render the same. */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

/** Agenda by day, with room clashes and a "now / next" strip. */
export function AgendaBoard({
  projekat,
  stavke,
  sale,
  role,
}: {
  projekat: string;
  stavke: AgendaStavka[];
  sale: Sala[];
  role: LogistikaAccess;
}) {
  const work = canWork(role);
  const now = useNow();
  const [dialog, setDialog] = useState<{ open: boolean; stavka: AgendaStavka | null }>({ open: false, stavka: null });
  const saleById = useMemo(() => new Map(sale.map((s) => [s.id, s])), [sale]);
  const days = groupByDay(stavke);

  // stavka id → "Sala (with: other item)" lines
  const clashes = useMemo(() => {
    const byId = new Map(stavke.map((s) => [s.id, s]));
    const out = new Map<string, string[]>();
    for (const c of roomConflicts(stavke)) {
      const sala = saleById.get(c.salaId)?.naziv ?? "?";
      out.set(c.a, [...(out.get(c.a) ?? []), `${sala} (i „${byId.get(c.b)?.naziv}“)`]);
      out.set(c.b, [...(out.get(c.b) ?? []), `${sala} (i „${byId.get(c.a)?.naziv}“)`]);
    }
    return out;
  }, [stavke, saleById]);

  const live = now ? nowAndNext(stavke, now) : null;
  const lastDay = days.at(-1)?.date ?? todayInBelgrade();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {stavke.length} {stavke.length === 1 ? "stavka" : "stavki"} · {clashes.size > 0 ? `${clashes.size} sa preklapanjem sala` : "bez preklapanja"}
        </p>
        {work && (
          <button type="button" onClick={() => setDialog({ open: true, stavka: null })} className={fonisPill}>
            <PlusIcon className="size-4" />
            Nova stavka
          </button>
        )}
      </div>

      {live && (live.now.length > 0 || live.next) && (
        <section aria-label="Sada i sledeće" className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-fonis-accent/50 bg-fonis-accent/10 p-4">
            <p className="mb-1 text-xs tracking-widest text-fonis-accent uppercase">Sada</p>
            {live.now.length > 0 ? (
              live.now.map((s) => (
                <p key={s.id} className="text-white">
                  {s.naziv} <span className="text-sm text-muted-foreground">{timeRange(s)}</span>
                </p>
              ))
            ) : (
              <p className="text-muted-foreground">Ništa po agendi.</p>
            )}
          </div>
          <div className="rounded-2xl border border-white/10 p-4">
            <p className="mb-1 text-xs tracking-widest text-muted-foreground uppercase">Sledeće</p>
            {live.next ? (
              <p className="text-white">
                {live.next.naziv}{" "}
                <span className="text-sm text-muted-foreground">
                  {dayLabel(isoToBelgrade(live.next.pocetak).date)} · {timeRange(live.next)}
                </span>
              </p>
            ) : (
              <p className="text-muted-foreground">Kraj agende.</p>
            )}
          </div>
        </section>
      )}

      {days.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center text-sm text-muted-foreground">
          Agenda je prazna.{work ? " Dodaj prvu stavku." : ""}
        </div>
      )}

      {days.map((day) => (
        <section key={day.date} aria-label={dayLabel(day.date)}>
          <h2 className="mb-3 text-sm font-medium tracking-widest text-white uppercase">{dayLabel(day.date)}</h2>
          <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">
            {day.stavke.map((s) => {
              const isNow = live?.now.some((n) => n.id === s.id) ?? false;
              const clash = clashes.get(s.id);
              const outside = outsideRoomWindow(s, saleById);
              const Row = work ? "button" : "div";
              return (
                <li key={s.id}>
                  <Row
                    {...(work ? { type: "button" as const, onClick: () => setDialog({ open: true, stavka: s }) } : {})}
                    className={cn(
                      "grid w-full gap-1 px-4 py-3 text-left sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4",
                      work && "hover:bg-white/5",
                      isNow && "bg-fonis-accent/10",
                      clash && "bg-red-500/10",
                    )}
                  >
                    <span className="text-sm tabular-nums text-fonis-accent">{timeRange(s)}</span>
                    <span className="min-w-0 space-y-1">
                      <span className="block text-white">{s.naziv}</span>
                      {s.sale.length > 0 && (
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPinIcon className="size-3.5" />
                          {s.sale.map((id) => saleById.get(id)?.naziv ?? "?").join(", ")}
                        </span>
                      )}
                      {s.napomena && <span className="block text-xs text-muted-foreground">{s.napomena}</span>}
                      {clash && (
                        <span className="flex items-start gap-1.5 text-xs text-red-300">
                          <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                          Preklapanje: {clash.join(", ")}
                        </span>
                      )}
                      {outside.length > 0 && (
                        <span className="flex items-start gap-1.5 text-xs text-amber-300">
                          <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                          Van perioda korišćenja: {outside.map((x) => x.naziv).join(", ")}
                        </span>
                      )}
                    </span>
                  </Row>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      <StavkaDialog
        projekat={projekat}
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        stavka={dialog.stavka}
        stavke={stavke}
        sale={sale}
        defaultDatum={lastDay}
      />
    </div>
  );
}
