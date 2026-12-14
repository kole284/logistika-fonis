import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { FonisShell } from "@/components/fonis-shell";
import { fonisTile } from "@/components/fonis-styles";
import { FonisUserMenu } from "@/components/fonis-user-menu";
import { requireProjekat } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { modules } from "@/lib/modules";
import { projekatNaziv } from "@/lib/projekti";
import { cn } from "@/lib/utils";

/** A project's home: its modules as tiles; ones not built yet are marked "uskoro". */
export default async function ProjekatPage({ params }: PageProps<"/[projekat]">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  return (
    <FonisShell headerRight={<FonisUserMenu email={access.email} roleLabel={ROLE_LABELS[role]} />}>
      <div className="mb-8 space-y-2">
        <Link href="/" className="text-sm text-muted-foreground hover:text-white">
          ← Svi projekti
        </Link>
        <p className="text-sm tracking-widest text-fonis-accent uppercase">{projekatNaziv(projekat)}</p>
        <h1 className="text-3xl font-medium tracking-wider uppercase">Logistika</h1>
        <p className="text-sm text-muted-foreground">Tvoja uloga ovde: {ROLE_LABELS[role]}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map(({ slug, name, description, icon: Icon, ready }) => {
          const body = (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-fonis-accent/15 text-fonis-accent">
                  <Icon className="size-5" />
                </span>
                <h2 className="text-lg font-medium tracking-wide">{name}</h2>
                {ready ? (
                  <ArrowRightIcon className="ml-auto size-4 text-fonis-accent transition-transform group-hover:translate-x-0.5" />
                ) : (
                  <span className="ml-auto rounded-full border border-white/15 px-2 py-0.5 text-xs text-muted-foreground">
                    uskoro
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            </>
          );
          return (
            <li key={slug}>
              {ready ? (
                <Link
                  href={`/${projekat}/${slug}`}
                  className={cn(fonisTile, "group flex h-full flex-col gap-3 p-5 transition-colors hover:border-fonis-accent/50")}
                >
                  {body}
                </Link>
              ) : (
                <div className={cn(fonisTile, "flex h-full flex-col gap-3 p-5 opacity-70")}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </FonisShell>
  );
}
