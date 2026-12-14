"use client";

import { useMemo, useState, useTransition } from "react";
import { KeyRoundIcon, MapPinIcon, MapPinOffIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { setKljuc, setMapa } from "@/actions/sale";
import { FonMapa, type Floor } from "@/components/fon-mapa";
import { fonisPill, fonisSelect } from "@/components/fonis-styles";
import { SalaDialog } from "@/components/sale/sala-dialog";
import { isoToBelgrade } from "@/lib/agenda";
import type { Clan } from "@/lib/aktivnosti";
import { canWork, type LogistikaAccess } from "@/lib/auth/roles";
import { floorTabs, overlappingRooms, spratLabel, ZGRADA_LABELS, type Rect, type Sala } from "@/lib/sale";
import { cn } from "@/lib/utils";

function formatWhen(iso: string): string {
  const { date, time } = isoToBelgrade(iso);
  const [, m, d] = date.split("-").map(Number);
  return `${d}.${m}. ${time}`;
}

function period(s: Sala): string | null {
  if (!s.koristiSeOd && !s.koristiSeDo) return null;
  return `${s.koristiSeOd ? formatWhen(s.koristiSeOd) : "…"} – ${s.koristiSeDo ? formatWhen(s.koristiSeDo) : "…"}`;
}

/** Rooms on the FON map: draw them, pick one to see who has the key. */
export function SaleBoard({
  projekat,
  sale,
  clanovi,
  role,
}: {
  projekat: string;
  sale: Sala[];
  clanovi: Clan[];
  role: LogistikaAccess;
}) {
  const work = canWork(role);
  const [floor, setFloor] = useState<Floor>(() => {
    const first = sale.find((s) => s.mapa) ?? sale[0];
    return first ? { zgrada: first.zgrada, sprat: first.sprat } : { zgrada: "nova", sprat: 0 };
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; sala: Sala | null }>({ open: false, sala: null });
  const [isPending, startTransition] = useTransition();
  const names = useMemo(() => new Map(clanovi.map((c) => [c.id, c.ime])), [clanovi]);

  const selected = sale.find((s) => s.id === selectedId) ?? null;
  const drawing = sale.find((s) => s.id === drawingId) ?? null;
  const onFloor = sale.filter((s) => s.zgrada === floor.zgrada && s.sprat === floor.sprat);
  const unplaced = sale.filter((s) => !s.mapa);
  const elsewhere = sale.filter((s) => s.mapa && !(s.zgrada === floor.zgrada && s.sprat === floor.sprat));

  function select(s: Sala) {
    setSelectedId(s.id);
    setFloor({ zgrada: s.zgrada, sprat: s.sprat });
  }

  function startDrawing(s: Sala) {
    setSelectedId(s.id);
    setDrawingId(s.id);
    setFloor({ zgrada: s.zgrada, sprat: s.sprat });
  }

  function draw(rect: Rect) {
    if (!drawing) return;
    const overlaps = overlappingRooms(sale, rect, drawing, drawing.id);
    if (
      overlaps.length > 0 &&
      !window.confirm(`Preklapa se sa: ${overlaps.map((s) => s.naziv).join(", ")}. Ipak sačuvati?`)
    ) {
      return;
    }
    const sala = drawing;
    startTransition(async () => {
      const result = await setMapa(projekat, sala.id, rect);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Sala „${sala.naziv}“ je ucrtana.`);
      setDrawingId(null);
    });
  }

  function removeFromMap(s: Sala) {
    startTransition(async () => {
      const result = await setMapa(projekat, s.id, null);
      if (result.ok) toast.success(`Sala „${s.naziv}“ je skinuta sa mape.`);
      else toast.error(result.error);
    });
  }

  function changeKljuc(s: Sala, clanId: string) {
    startTransition(async () => {
      const result = await setKljuc(projekat, s.id, clanId || null);
      if (result.ok) toast.success(clanId ? `Ključ od „${s.naziv}“ je kod: ${names.get(clanId)}.` : "Ključ je vraćen na portirnicu.");
      else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-6">
      {work && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {drawing && (
            <button
              type="button"
              onClick={() => setDrawingId(null)}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-muted-foreground hover:text-white"
            >
              <XIcon className="size-4" />
              Otkaži crtanje
            </button>
          )}
          <button type="button" onClick={() => setDialog({ open: true, sala: null })} className={fonisPill}>
            <PlusIcon className="size-4" />
            Nova sala
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Mapa fakulteta">
          {sale.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 px-6 py-12 text-center text-sm text-muted-foreground">
              <p className="mb-2 text-white">Još nema sala.</p>
              <p>
                Javna mapa FON-a ne postoji, pa salu ucrtavaš sam: dodaj je, pa je prevuci po mreži sprata. Uzmi
                evakuacioni plan sa sprata kao uzor.
              </p>
            </div>
          ) : (
            <FonMapa
              sale={sale}
              floor={floor}
              floors={floorTabs(sale, floor)}
              onFloorChange={(f) => {
                if (!drawing) setFloor(f);
              }}
              tone={(s) => (s.id === selectedId ? "selected" : "normal")}
              onRoomClick={(s) => setSelectedId(s.id === selectedId ? null : s.id)}
              drawing={drawing}
              onDraw={draw}
            />
          )}
          {isPending && <p className="mt-2 text-xs text-muted-foreground">Čuvam…</p>}
        </section>

        <aside className="space-y-6">
          {selected && (
            <div className="space-y-4 rounded-2xl border border-fonis-accent/40 bg-fonis-accent/5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium text-white">{selected.naziv}</h2>
                  <p className="text-xs text-muted-foreground">
                    {ZGRADA_LABELS[selected.zgrada]} · {spratLabel(selected.zgrada, selected.sprat)}
                    {selected.kapacitet ? ` · ${selected.kapacitet} mesta` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Zatvori"
                  onClick={() => setSelectedId(null)}
                  className="rounded-full p-1 text-muted-foreground hover:text-white"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
              {selected.namena && <p className="text-sm">{selected.namena}</p>}
              {period(selected) && <p className="text-sm text-muted-foreground">Koristimo: {period(selected)}</p>}
              {selected.napomena && <p className="text-sm text-muted-foreground">{selected.napomena}</p>}

              <div>
                <label htmlFor="kljuc" className="mb-1.5 flex items-center gap-1.5 text-xs tracking-widest text-muted-foreground uppercase">
                  <KeyRoundIcon className="size-3.5" />
                  Ključ je kod
                </label>
                <select
                  id="kljuc"
                  value={selected.kljucKod ?? ""}
                  disabled={!work || isPending}
                  onChange={(e) => changeKljuc(selected, e.target.value)}
                  className={cn(fonisSelect, "w-full")}
                >
                  <option value="">Portirnica</option>
                  {selected.kljucKod && !names.has(selected.kljucKod) && (
                    <option value={selected.kljucKod}>{selected.kljucIme ?? "?"} (drugi projekat)</option>
                  )}
                  {clanovi.map((c) => (
                    <option key={c.id} value={c.id}>{c.ime}</option>
                  ))}
                </select>
              </div>

              {work && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDialog({ open: true, sala: selected })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs hover:border-fonis-accent/60"
                  >
                    <PencilIcon className="size-3.5" />
                    Izmeni
                  </button>
                  <button
                    type="button"
                    onClick={() => startDrawing(selected)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs hover:border-fonis-accent/60"
                  >
                    <MapPinIcon className="size-3.5" />
                    {selected.mapa ? "Ucrtaj ponovo" : "Ucrtaj na mapi"}
                  </button>
                  {selected.mapa && (
                    <button
                      type="button"
                      onClick={() => removeFromMap(selected)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-muted-foreground hover:text-white"
                    >
                      <MapPinOffIcon className="size-3.5" />
                      Skini sa mape
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <SalaList title={`${ZGRADA_LABELS[floor.zgrada]} · ${spratLabel(floor.zgrada, floor.sprat)}`} sale={onFloor.filter((s) => s.mapa)} names={names} selectedId={selectedId} onSelect={select} />
          <SalaList
            title="Nisu ucrtane"
            sale={unplaced}
            names={names}
            selectedId={selectedId}
            onSelect={select}
            action={work ? { label: "Ucrtaj", run: startDrawing } : undefined}
          />
          <SalaList title="Ostali spratovi" sale={elsewhere} names={names} selectedId={selectedId} onSelect={select} />
        </aside>
      </div>

      <SalaDialog
        projekat={projekat}
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        sala={dialog.sala}
        floor={floor}
        onSaved={(id, isNew) => {
          setSelectedId(id);
          if (isNew) setDrawingId(id);
        }}
      />
    </div>
  );
}

function SalaList({
  title,
  sale,
  names,
  selectedId,
  onSelect,
  action,
}: {
  title: string;
  sale: Sala[];
  names: Map<string, string>;
  selectedId: string | null;
  onSelect: (s: Sala) => void;
  action?: { label: string; run: (s: Sala) => void };
}) {
  if (sale.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 text-xs tracking-widest text-muted-foreground uppercase">{title}</h3>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10">
        {sale.map((s) => (
          <li key={s.id} className={cn("flex items-center gap-2 px-3 py-2", s.id === selectedId && "bg-fonis-accent/10")}>
            <button type="button" onClick={() => onSelect(s)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-sm text-white">{s.naziv}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {s.mapa ? "" : `${ZGRADA_LABELS[s.zgrada]} · ${spratLabel(s.zgrada, s.sprat)} · `}
                {s.kljucKod ? `ključ: ${s.kljucIme ?? names.get(s.kljucKod) ?? "?"}` : "ključ: portirnica"}
              </span>
            </button>
            {action && (
              <button
                type="button"
                onClick={() => action.run(s)}
                className="shrink-0 rounded-full border border-fonis-accent/50 px-2.5 py-1 text-xs text-fonis-accent hover:bg-fonis-accent/10"
              >
                {action.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
