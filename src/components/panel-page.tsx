import type { ReactNode } from "react";
import { FonisShell } from "@/components/fonis-shell";
import { FonisUserMenu } from "@/components/fonis-user-menu";
import { ModuleNav } from "@/components/module-nav";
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
  compact,
  children,
}: {
  access: Access;
  projekat: ProjekatSlug;
  role: LogistikaAccess;
  current: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Phone screens show no title block (the page has its own header). */
  compact?: boolean;
  children: ReactNode;
}) {
  const ready = modules.filter((m) => m.ready);
  return (
    <FonisShell headerRight={<FonisUserMenu email={access.email} roleLabel={ROLE_LABELS[role]} />} wide>
      <ModuleNav projekat={projekat} projekatNaziv={projekatNaziv(projekat)} current={current} modules={ready.map(({ slug, name }) => ({ slug, name }))} />
      <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", compact && "max-sm:sr-only")}>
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
