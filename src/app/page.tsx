import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { FonisShell } from "@/components/fonis-shell";
import { fonisTile } from "@/components/fonis-styles";
import { FonisUserMenu } from "@/components/fonis-user-menu";
import { requireAccess } from "@/lib/auth/dal";
import { logistikaAccess, ROLE_LABELS } from "@/lib/auth/roles";
import { PROJEKTI } from "@/lib/projekti";
import { cn } from "@/lib/utils";

/** Home: one card per project, like the HR panel; each opens that project's logistika. */
export default async function Home() {
  const { access } = await requireAccess();
  const roles = Object.values(access.uloge);
  const mainRole =
    access.platformRole === "super"
      ? ROLE_LABELS.super
      : ROLE_LABELS[roles.includes("lead") ? "lead" : roles.includes("member") ? "member" : "viewer"];

  return (
    <FonisShell headerRight={<FonisUserMenu email={access.email} roleLabel={mainRole} />}>
      <div className="mb-8 space-y-2">
        <p className="text-sm tracking-widest text-fonis-accent uppercase">FONIS</p>
        <h1 className="text-3xl font-medium tracking-wider uppercase">Logistika</h1>
        <p className="text-sm text-muted-foreground">Izaberi projekat.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PROJEKTI.map(({ slug, naziv, opis }, i) => {
          const role = logistikaAccess(access, slug);
          return (
            <li key={slug}>
              <Link
                href={`/${slug}`}
                className={cn(
                  fonisTile,
                  "group flex h-full flex-col gap-3 p-6 transition-colors hover:border-fonis-accent/50",
                  i === 0 && "border-fonis-accent/40",
                )}
              >
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-medium tracking-wider uppercase">{naziv}</h2>
                  <ArrowRightIcon className="ml-auto size-5 text-fonis-accent transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{opis}</p>
                <p className={cn("mt-auto text-sm", role === "viewer" ? "text-muted-foreground" : "text-fonis-accent")}>
                  {ROLE_LABELS[role]}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </FonisShell>
  );
}
