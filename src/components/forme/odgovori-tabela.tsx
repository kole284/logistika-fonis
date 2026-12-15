"use client";

import { useTransition } from "react";
import { DownloadIcon, ExternalLinkIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { preuzmi } from "@/components/excel/excel-bar";
import { todayInBelgrade } from "@/lib/aktivnosti";
import type { Odgovori } from "@/lib/forme";
import { izvozOdgovori } from "@/lib/izvoz";

const dugme = "inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50";

const vreme = (iso: string) =>
  new Date(iso).toLocaleString("sr-Latn-RS", { timeZone: "Europe/Belgrade", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Responses of one form as a table, with an Excel export. */
export function OdgovoriTabela({ projekat, data }: { projekat: string; data: Odgovori }) {
  const [izvozi, startIzvoz] = useTransition();
  const saMejlom = data.odgovori.some((o) => o.email);

  function onIzvoz() {
    startIzvoz(async () => {
      try {
        await preuzmi(`${projekat}-forma-${todayInBelgrade()}`, [izvozOdgovori(data)]);
      } catch (e) {
        toast.error(`Izvoz nije uspeo: ${e instanceof Error ? e.message : e}`);
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">
          Odgovora: <b>{data.odgovori.length}</b>
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          {data.linkZaPopunjavanje && (
            <a href={data.linkZaPopunjavanje} target="_blank" rel="noreferrer" className={dugme}>
              <ExternalLinkIcon className="size-4" /> Popuni
            </a>
          )}
          <button type="button" onClick={onIzvoz} disabled={izvozi || data.odgovori.length === 0} className={dugme}>
            {izvozi ? <Loader2Icon className="size-4 animate-spin" /> : <DownloadIcon className="size-4" />} Izvoz .xlsx
          </button>
        </div>
      </div>
      {data.odgovori.length === 0 ? (
        <p className="text-sm text-muted-foreground">Još niko nije popunio formu.</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-normal whitespace-nowrap">Poslato</th>
                {saMejlom && <th className="px-3 py-2 font-normal">Mejl</th>}
                {data.pitanja.map((p) => (
                  <th key={p.id} className="min-w-40 px-3 py-2 font-normal">
                    {p.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.odgovori.map((o) => (
                <tr key={o.id} className="border-t border-white/5 align-top">
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{vreme(o.submitted)}</td>
                  {saMejlom && <td className="px-3 py-2">{o.email}</td>}
                  {data.pitanja.map((p) => (
                    <td key={p.id} className="px-3 py-2 whitespace-pre-wrap">
                      {o.answers[p.id] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
