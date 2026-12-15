"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, CrownIcon, PhoneIcon, WifiOffIcon } from "lucide-react";
import { useNow } from "@/components/form-kit";
import { dayLabel, isoToBelgrade, type AgendaStavka } from "@/lib/agenda";
import { todayInBelgrade, type Clan } from "@/lib/aktivnosti";
import type { SalaNaziv } from "@/lib/data/faza2";
import { mojeSmene, pokrivenost, redniBrojevi, type Korak, type Smena } from "@/lib/masterplan";
import type { Paket } from "@/lib/oprema";
import { cn } from "@/lib/utils";
import { endMs, rangeLabel, sadaISledece } from "@/lib/vreme";
import { formatPaketi, type Proizvod } from "@/lib/zalihe";

const REFRESH_MS = 60_000;

function Card({ title, children, accent }: { title: string; children: ReactNode; accent?: boolean }) {
  return (
    <section className={cn("rounded-3xl bg-fonis-ink/70 p-4 backdrop-blur-sm", accent && "ring-1 ring-fonis-accent/60")}>
      <h2 className="mb-3 text-xs tracking-widest text-fonis-accent uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Tel({ broj }: { broj: string | null }) {
  if (!broj) return null;
  return (
    <a
      href={`tel:${broj.replace(/[\s/-]/g, "")}`}
      aria-label={`Pozovi ${broj}`}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-fonis-accent/50 px-3 text-sm text-fonis-accent tabular-nums active:bg-fonis-accent/20 sm:min-h-0 sm:border-0 sm:px-0 sm:hover:underline"
    >
      <PhoneIcon className="size-3.5" /> {broj}
    </a>
  );
}

const Prazno = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

/**
 * The event-day screen, built for a phone: what is on now and next, my
 * shift, who is on duty (with phones), what is running out. Reloads itself.
 */
export function DanBoard({
  koraci,
  smene,
  agenda,
  clanovi,
  proizvodi,
  paketi,
  sale,
  myClanId,
}: {
  koraci: Korak[];
  smene: Smena[];
  agenda: AgendaStavka[];
  clanovi: Clan[];
  proizvodi: Proizvod[];
  paketi: Paket[];
  sale: SalaNaziv[];
  myClanId: string | null;
}) {
  const router = useRouter();
  const now = useNow(30_000);

  const [online, setOnline] = useState(true);
  const [osvezeno, setOsvezeno] = useState<Date | null>(null);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      router.refresh();
      setOsvezeno(new Date());
    };
    const mreza = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) refresh();
    };
    const first = setTimeout(() => {
      setOnline(navigator.onLine);
      setOsvezeno(new Date());
    }, 0);
    const id = setInterval(refresh, REFRESH_MS);
    // A phone that was locked or offline shows old data: reload as soon as it is back.
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", mreza);
    window.addEventListener("offline", mreza);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", mreza);
      window.removeEventListener("offline", mreza);
    };
  }, [router]);

  if (!now) return <p className="text-sm text-muted-foreground">Učitavam…</p>;

  const clan = new Map(clanovi.map((c) => [c.id, c]));
  const sala = new Map(sale.map((s) => [s.id, s.naziv]));
  const rb = redniBrojevi(smene);
  const t = now.getTime();
  const danas = todayInBelgrade(now);

  const moje = mojeSmene(smene, myClanId).filter((s) => endMs(s) > t);
  const dezurni = smene.filter((s) => Date.parse(s.pocetak) <= t && t < endMs(s));
  const sledecaSmena = smene.filter((s) => Date.parse(s.pocetak) > t).sort((a, b) => Date.parse(a.pocetak) - Date.parse(b.pocetak))[0];
  const mp = sadaISledece(koraci, now);
  const ag = sadaISledece(agenda, now, 2);
  const fali = proizvodi.filter((p) => p.poruciti > 0).sort((a, b) => b.poruciti / Math.max(b.idealno, 1) - a.poruciti / Math.max(a.idealno, 1));
  const paketiDanas = paketi.filter((p) => p.status === "najavljen" && p.ocekujeSe !== null && p.ocekujeSe <= danas);

  const korak = (k: Korak, sad: boolean) => {
    const p = pokrivenost(k, smene);
    return (
      <li key={k.id} className={cn("rounded-2xl border border-white/10 p-3", sad && "border-fonis-accent/60 bg-fonis-accent/10")}>
        <p className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{k.naziv}</span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {isoToBelgrade(k.pocetak).date !== danas && `${dayLabel(isoToBelgrade(k.pocetak).date)} `}
            {rangeLabel(k)}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {k.zaduzeni ?? "bez zaduženog"}
          {k.salaId && ` · ${sala.get(k.salaId) ?? "sala"}`}
          {" · "}
          <span className={cn(p.fali && "text-amber-300")}>
            {p.ima}/{p.treba} ljudi
          </span>
        </p>
        {sad && k.podzadaci && <p className="mt-1 text-sm whitespace-pre-line">{k.podzadaci}</p>}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="-mx-4 flex items-center justify-between gap-3 bg-fonis-ink/95 px-4 py-2 backdrop-blur-sm max-sm:sticky max-sm:top-16 max-sm:z-[5] sm:mx-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
        <div className="min-w-0 text-sm leading-tight">
          <p className="font-medium text-white">Dan-D · {dayLabel(danas)}</p>
          {online ? (
            <p className="text-xs text-muted-foreground">osveženo {osvezeno ? isoToBelgrade(osvezeno.toISOString()).time : "…"}</p>
          ) : (
            <p role="status" className="flex items-center gap-1 text-xs text-amber-300">
              <WifiOffIcon className="size-3.5" /> bez interneta, podaci od {osvezeno ? isoToBelgrade(osvezeno.toISOString()).time : "ranije"}
            </p>
          )}
        </div>
        <span className="text-3xl font-semibold text-white tabular-nums">{isoToBelgrade(now.toISOString()).time}</span>
      </div>

      {myClanId && (
        <Card title="Moja smena" accent={moje.length > 0 && Date.parse(moje[0].pocetak) <= t}>
          {moje.length === 0 ? (
            <Prazno>Nemaš više smena.</Prazno>
          ) : (
            <div className="space-y-1">
              <p className="text-lg font-medium">
                {rb.get(moje[0].id)}. smena, {Date.parse(moje[0].pocetak) <= t ? "sada" : dayLabel(isoToBelgrade(moje[0].pocetak).date)} {rangeLabel(moje[0])}
              </p>
              {moje[0].sefId && moje[0].sefId !== myClanId && (
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  šef: {clan.get(moje[0].sefId)?.ime} <Tel broj={clan.get(moje[0].sefId)?.telefon ?? null} />
                </p>
              )}
              {moje[0].napomena && <p className="text-sm text-muted-foreground">{moje[0].napomena}</p>}
              {moje.length > 1 && <p className="text-xs text-muted-foreground">Posle toga još {moje.length - 1}.</p>}
            </div>
          )}
        </Card>
      )}

      <Card title="Na dužnosti">
        {dezurni.length === 0 ? (
          <Prazno>
            Trenutno nema smene.
            {sledecaSmena && ` Sledeća: ${rb.get(sledecaSmena.id)}. ${dayLabel(isoToBelgrade(sledecaSmena.pocetak).date)} ${rangeLabel(sledecaSmena)}.`}
          </Prazno>
        ) : (
          <div className="space-y-4">
            {dezurni.map((s) => {
              const sef = s.sefId ? clan.get(s.sefId) : undefined;
              return (
                <div key={s.id} className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    {rb.get(s.id)}. smena · {rangeLabel(s)}
                  </p>
                  {sef && (
                    <p className="flex flex-wrap items-center gap-2">
                      <CrownIcon className="size-4 text-fonis-accent" /> <span className="font-medium">{sef.ime}</span> <Tel broj={sef.telefon} />
                    </p>
                  )}
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {s.clanovi.map((id) => (
                      <li key={id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm sm:justify-start">
                        {clan.get(id)?.ime ?? "?"} <Tel broj={clan.get(id)?.telefon ?? null} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Masterplan">
        {mp.sada.length === 0 && mp.sledece.length === 0 ? (
          <Prazno>Nema više koraka masterplana.</Prazno>
        ) : (
          <ul className="space-y-2">
            {mp.sada.map((k) => korak(k, true))}
            {mp.sledece.map((k) => korak(k, false))}
          </ul>
        )}
      </Card>

      <Card title="Agenda">
        {ag.sada.length === 0 && ag.sledece.length === 0 ? (
          <Prazno>Nema više stavki agende.</Prazno>
        ) : (
          <ul className="space-y-1.5 text-sm">
            {[...ag.sada, ...ag.sledece].map((a) => (
              <li key={a.id} className={cn("flex items-baseline gap-3", ag.sada.includes(a) && "font-medium text-white")}>
                <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{rangeLabel(a)}</span>
                <span>
                  {a.naziv}
                  {a.sale.length > 0 && <span className="text-muted-foreground"> · {a.sale.map((id) => sala.get(id) ?? "?").join(", ")}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(fali.length > 0 || paketiDanas.length > 0) && (
        <Card title="Pazi">
          <ul className="space-y-1.5 text-sm">
            {paketiDanas.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <AlertTriangleIcon className="size-4 shrink-0 text-amber-300" />
                Paket: {p.partner} ({p.sadrzaj}){p.primaId && `, prima ${clan.get(p.primaId)?.ime ?? "?"}`}
              </li>
            ))}
            {fali.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <AlertTriangleIcon className="size-4 shrink-0 text-amber-300" />
                {p.naziv}: ima {formatPaketi(p.stanje, p.pakovanje)}, fali {formatPaketi(p.poruciti, p.pakovanje)}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="pb-4 text-center text-xs text-muted-foreground">Osvežava se svakog minuta i čim otključaš telefon.</p>
    </div>
  );
}
