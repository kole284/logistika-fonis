"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Links to the project's modules. On a phone one row that scrolls sideways,
 * with the current module brought into view; wider screens wrap.
 */
export function ModuleNav({
  projekat,
  projekatNaziv,
  current,
  modules,
}: {
  projekat: string;
  projekatNaziv: string;
  current: string;
  modules: { slug: string; name: string }[];
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [current]);

  return (
    <nav
      ref={ref}
      aria-label="Moduli"
      className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 text-sm whitespace-nowrap [scrollbar-width:none] sm:mx-0 sm:mb-8 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <Link href="/" className="shrink-0 rounded-full px-3 py-1.5 text-muted-foreground hover:text-white">
        Projekti
      </Link>
      <Link
        href={`/${projekat}`}
        className="shrink-0 rounded-full border border-fonis-accent/40 px-3 py-1.5 text-fonis-accent hover:text-white"
      >
        {projekatNaziv}
      </Link>
      {modules.map((m) => (
        <Link
          key={m.slug}
          href={`/${projekat}/${m.slug}`}
          aria-current={m.slug === current ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-full px-3 py-1.5 text-muted-foreground hover:text-white",
            m.slug === current && "bg-fonis-accent/15 text-white",
          )}
        >
          {m.name}
        </Link>
      ))}
    </nav>
  );
}
