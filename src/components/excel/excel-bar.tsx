"use client";

import { useMemo, useState, useTransition, type ChangeEvent } from "react";
import { AlertTriangleIcon, DownloadIcon, Loader2Icon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { uvozAgenda, uvozAktivnosti, uvozClanovi, uvozMasterplan, uvozSmene, uvozZalihe, type UvozResult } from "@/actions/uvoz";
import { fieldLabel, FormDialog } from "@/components/form-kit";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { validateStavka, type AgendaStavka } from "@/lib/agenda";
import { todayInBelgrade, validateAktivnost, type Aktivnost, type Clan } from "@/lib/aktivnosti";
import { validateClan } from "@/lib/clanovi";
import * as excel from "@/lib/excel";
import type { Cell, Sheet, Uvoz } from "@/lib/excel";
import * as izvoz from "@/lib/izvoz";
import type { Tabela } from "@/lib/izvoz";
import { validateKorak, validateSmena, type Korak, type Smena } from "@/lib/masterplan";
import type { Oprema, Paket } from "@/lib/oprema";
import type { Prijava } from "@/lib/pomocna";
import type { Sala } from "@/lib/sale";
import { cn } from "@/lib/utils";
import { validateProizvod, type Lokacija, type Proizvod } from "@/lib/zalihe";

type Naziv = { id: string; naziv: string };

/** What a module page hands over: its data, for export and for matching names on import. */
export type ExcelData =
  | { modul: "aktivnosti"; aktivnosti: Aktivnost[]; clanovi: Clan[] }
  | { modul: "clanovi"; clanovi: Clan[] }
  | { modul: "sale"; sale: Sala[] }
  | { modul: "agenda"; agenda: AgendaStavka[]; sale: Naziv[] }
  | { modul: "zalihe"; proizvodi: Proizvod[]; lokacije: Lokacija[] }
  | { modul: "masterplan"; koraci: Korak[]; sale: Naziv[] }
  | { modul: "smene"; smene: Smena[]; clanovi: Clan[] }
  | { modul: "prijava"; prijave: Prijava[]; smene: Smena[] }
  | { modul: "oprema"; oprema: Oprema[]; sale: Naziv[] }
  | { modul: "paketi"; paketi: Paket[]; clanovi: Clan[]; proizvodi: Proizvod[] };

function tabele(d: ExcelData): Tabela[] {
  switch (d.modul) {
    case "aktivnosti":
      return [izvoz.izvozAktivnosti(d.aktivnosti, d.clanovi)];
    case "clanovi":
      return [izvoz.izvozClanovi(d.clanovi)];
    case "sale":
      return [izvoz.izvozSale(d.sale)];
    case "agenda":
      return [izvoz.izvozAgenda(d.agenda, d.sale)];
    case "zalihe":
      return izvoz.izvozZalihe(d.proizvodi, d.lokacije);
    case "masterplan":
      return [izvoz.izvozMasterplan(d.koraci, d.sale)];
    case "smene":
      return [izvoz.izvozSmene(d.smene, d.clanovi)];
    case "prijava":
      return [izvoz.izvozPrijave(d.prijave, d.smene)];
    case "oprema":
      return [izvoz.izvozOprema(d.oprema, d.sale)];
    case "paketi":
      return [izvoz.izvozPaketi(d.paketi, d.clanovi, d.proizvodi)];
  }
}

/** How a module reads a sheet; absent: export only. */
interface Uvoznik<T> {
  /** Times without a date need the first day of the project. */
  prviDan: boolean;
  primer: string;
  parse: (sheet: Sheet, prviDan: string) => Uvoz<T>;
  validate: (input: T) => { ok: true } | { ok: false; error: string };
  save: (projekat: string, inputs: T[]) => Promise<UvozResult>;
}

function uvoznik(d: ExcelData): Uvoznik<never> | null {
  const u = <T,>(x: Uvoznik<T>) => x as unknown as Uvoznik<never>;
  switch (d.modul) {
    case "aktivnosti":
      return u({ prviDan: false, primer: "Deadline.xlsx: AKTIVNOST, ROK, STATUS, NAPOMENA", parse: excel.uvozAktivnosti, validate: validateAktivnost, save: uvozAktivnosti });
    case "clanovi":
      return u({ prviDan: false, primer: "Ime, Email, Telefon, Pomoćna (da/ne)", parse: excel.uvozClanovi, validate: validateClan, save: uvozClanovi });
    case "agenda":
      return u({ prviDan: true, primer: "Agenda.xlsx: AKTIVNOST, POCETAK, KRAJ, SALA, NAPOMENA", parse: (s, dan) => excel.uvozAgenda(s, dan, d.sale), validate: validateStavka, save: uvozAgenda });
    case "masterplan":
      return u({ prviDan: true, primer: "Masterplan: Početak, Kraj, Aktivnost, Zadužen/a, Broj ljudi; red bez vremena je podzadatak", parse: (s, dan) => excel.uvozMasterplan(s, dan, d.sale), validate: validateKorak, save: uvozMasterplan });
    case "smene":
      return u({ prviDan: true, primer: "Smene: Šef smene, Početak, Kraj, Dan (Subota), Podredjeni (prezimena)", parse: (s, dan) => excel.uvozSmene(s, dan, d.clanovi), validate: validateSmena, save: uvozSmene });
    case "zalihe":
      return u({ prviDan: false, primer: "Zalihe.xlsx: proizvod, stanje (12*3 + 2), idealna količina, pakovanje", parse: excel.uvozZalihe, validate: validateProizvod, save: uvozZalihe });
    default:
      return null;
  }
}

/** An xlsx file as plain cells; merged cells only in their first cell (the HZS masterplan merges times). */
async function procitaj(file: File): Promise<Sheet[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  return wb.worksheets
    .filter((ws) => ws.state === "visible")
    .map((ws) => {
      const rows: Cell[][] = [];
      for (let r = 1; r <= Math.min(ws.rowCount, 2000); r++) {
        const row = ws.getRow(r);
        rows.push(
          Array.from({ length: Math.min(ws.columnCount, 40) }, (_, i): Cell => {
            const cell = row.getCell(i + 1);
            if (cell.isMerged && cell.master !== cell) return null;
            const v = cell.value;
            if (v === null || v === undefined) return null;
            if (v instanceof Date || typeof v !== "object") return v as Cell;
            if ("richText" in v) return v.richText.map((t) => t.text).join("");
            if ("result" in v) return (v.result ?? null) as Cell;
            if ("text" in v) return String(v.text);
            return null;
          }),
        );
      }
      return { name: ws.name, rows };
    });
}

export async function preuzmi(naziv: string, list: Tabela[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "FONIS Logistika";
  for (const t of list) {
    const ws = wb.addWorksheet(t.naziv.slice(0, 31));
    ws.columns = t.kolone.map((k) => ({ header: k.naslov, width: k.sirina }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    t.redovi.forEach((r) => ws.addRow(r));
  }
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${naziv}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const dugme = "inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50";

/** Export and import buttons for a module page. */
export function ExcelBar({ projekat, data, canEdit }: { projekat: string; data: ExcelData; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [izvozi, startIzvoz] = useTransition();
  const u = canEdit ? uvoznik(data) : null;

  function onIzvoz() {
    startIzvoz(async () => {
      try {
        await preuzmi(`${projekat}-${data.modul}-${todayInBelgrade()}`, tabele(data));
      } catch (e) {
        toast.error(`Izvoz nije uspeo: ${e instanceof Error ? e.message : e}`);
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={onIzvoz} disabled={izvozi} className={dugme}>
        {izvozi ? <Loader2Icon className="size-4 animate-spin" /> : <DownloadIcon className="size-4" />} Izvoz .xlsx
      </button>
      {u && (
        <button type="button" onClick={() => setOpen(true)} className={dugme}>
          <UploadIcon className="size-4" /> Uvoz iz Excel-a
        </button>
      )}
      {u && (
        <FormDialog open={open} onOpenChange={setOpen} wide>
          <UvozForm projekat={projekat} uvoznik={u} onDone={() => setOpen(false)} />
        </FormDialog>
      )}
    </div>
  );
}

function UvozForm({ projekat, uvoznik: u, onDone }: { projekat: string; uvoznik: Uvoznik<never>; onDone: () => void }) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [prviDan, setPrviDan] = useState(todayInBelgrade());
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const pregled = useMemo(() => {
    if (!sheets?.[sheetIdx]) return null;
    const r = u.parse(sheets[sheetIdx], prviDan);
    return {
      napomene: r.napomene,
      redovi: r.redovi.map((x) => {
        if (x.greska) return x;
        const v = u.validate(x.input);
        return v.ok ? x : { ...x, greska: v.error };
      }),
    };
  }, [sheets, sheetIdx, prviDan, u]);
  const dobri = pregled?.redovi.filter((r) => !r.greska) ?? [];

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setError(null);
    setSheets(null);
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      setError("Treba .xlsx fajl (Google Sheets: Datoteka → Preuzmi → Microsoft Excel).");
      return;
    }
    try {
      const list = await procitaj(file);
      // Start on the first sheet this module can read.
      const i = list.findIndex((s) => u.parse(s, prviDan).redovi.length > 0);
      setSheets(list);
      setSheetIdx(Math.max(i, 0));
    } catch (err) {
      setError(`Fajl nije pročitan: ${err instanceof Error ? err.message : err}`);
    }
  }

  function onUvoz() {
    setError(null);
    startTransition(async () => {
      const r = await u.save(
        projekat,
        dobri.map((x) => x.input),
      );
      if (!r.ok) {
        setError(r.error);
        return;
      }
      const delovi = [r.dodato && `dodato ${r.dodato}`, r.izmenjeno && `izmenjeno ${r.izmenjeno}`, r.preskoceno && `preskočeno ${r.preskoceno} (već postoje)`].filter(Boolean);
      toast.success(`Uvoz: ${delovi.join(", ") || "ništa novo"}.`);
      if (r.upozorenje) toast.warning(r.upozorenje);
      onDone();
    });
  }

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg tracking-wide">Uvoz iz Excel-a</DialogTitle>
        <DialogDescription>{u.primer}. Pre upisa vidiš šta će ući; redovi koji već postoje se preskaču.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="uvoz-fajl" className={fieldLabel}>Fajl (.xlsx)</label>
          <input id="uvoz-fajl" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} className={cn(fonisField, "file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-white")} />
        </div>
        {u.prviDan && (
          <div>
            <label htmlFor="uvoz-dan" className={fieldLabel}>Prvi dan projekta</label>
            <input id="uvoz-dan" type="date" value={prviDan} onChange={(e) => setPrviDan(e.target.value)} className={fonisField} />
          </div>
        )}
        {sheets && sheets.length > 1 && (
          <div>
            <label htmlFor="uvoz-sheet" className={fieldLabel}>Sheet</label>
            <select id="uvoz-sheet" value={sheetIdx} onChange={(e) => setSheetIdx(Number(e.target.value))} className={fonisField}>
              {sheets.map((s, i) => (
                <option key={i} value={i}>{s.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {pregled && (
        <>
          <p className="text-sm">
            Za uvoz: <strong>{dobri.length}</strong>
            {pregled.redovi.length > dobri.length && <span className="text-amber-300">, sa greškom (preskačem): {pregled.redovi.length - dobri.length}</span>}
          </p>
          {pregled.napomene.length > 0 && (
            <ul className="max-h-28 space-y-1 overflow-y-auto text-xs text-amber-300">
              {pregled.napomene.map((n, i) => (
                <li key={i} className="flex gap-1.5">
                  <AlertTriangleIcon className="mt-0.5 size-3 shrink-0" /> {n}
                </li>
              ))}
            </ul>
          )}
          {pregled.redovi.length > 0 && (
            <div className="max-h-72 overflow-y-auto rounded-2xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-fonis-ink text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-normal">Red</th>
                    <th className="px-3 py-2 font-normal">Šta</th>
                  </tr>
                </thead>
                <tbody>
                  {pregled.redovi.map((r) => (
                    <tr key={r.red} className={cn("border-t border-white/5", r.greska && "text-amber-300")}>
                      <td className="px-3 py-1.5 tabular-nums text-muted-foreground">{r.red}</td>
                      <td className="px-3 py-1.5">
                        {r.opis}
                        {r.greska && <span className="ml-2">({r.greska})</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end pt-1">
        <button type="button" onClick={onUvoz} disabled={isPending || dobri.length === 0} className={cn(fonisPill, "px-6 py-2")}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />}
          Uvezi {dobri.length || ""}
        </button>
      </div>
    </div>
  );
}
