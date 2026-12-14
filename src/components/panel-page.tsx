import type { ReactNode } from "react";
import Link from "next/link";
import { FonisShell } from "@/components/fonis-shell";
import { FonisUserMenu } from "@/components/fonis-user-menu";
import { ROLE_LABELS, type Access, type LogistikaAccess } from "@/lib/auth/roles";
import { modules } from "@/lib/modules";
import { projekatNaziv, type ProjekatSlug } from "@/lib/projekti";
import { cn } from "@/lib/utils";

/** A module page of one project: FONIS frame, links to the project's modules, title. */
export function PanelPage({
  access,
  projekat,
  role,
  current,
  title,
  description,
  actions,
  children,
}: {
  access: Access;
  projekat: ProjekatSlug;
  role: LogistikaAccess;
  current: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const ready = modules.filter((m) => m.ready);
  return (
    <FonisShell headerRight={<FonisUserMenu email={access.email} roleLabel={ROLE_LABELS[role]} />} wide>
      <nav aria-label="Moduli" className="mb-8 flex flex-wrap gap-2 text-sm">
        <Link href="/" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-white">
          Projekti
        </Link>
        <Link
          href={`/${projekat}`}
          className="rounded-full border border-fonis-accent/40 px-3 py-1.5 text-fonis-accent hover:text-white"
        >
          {projekatNaziv(projekat)}
        </Link>
        {ready.map((m) => (
          <Link
            key={m.slug}
            href={`/${projekat}/${m.slug}`}
            aria-current={m.slug === current ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-muted-foreground hover:text-white",
              m.slug === current && "bg-fonis-accent/15 text-white",
            )}
          >
            {m.name}
          </Link>
        ))}
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs tracking-widest text-fonis-accent uppercase">{projekatNaziv(projekat)}</p>
          <h1 className="text-3xl font-medium tracking-wider uppercase">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </FonisShell>
  );
}

export function PageError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm">
      {message}
    </p>
  );
}
