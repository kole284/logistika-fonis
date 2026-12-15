import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";
import { OdgovoriTabela } from "@/components/forme/odgovori-tabela";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { fetchOdgovori } from "@/lib/data/forme";
import { editUrl } from "@/lib/forme";

export const metadata = { title: "Odgovori | FONIS Logistika" };

export default async function OdgovoriPage({ params }: PageProps<"/[projekat]/forme/[id]">) {
  const { projekat: slug, id } = await params;
  const { access, projekat, role } = await requireProjekat(slug);
  const r = await fetchOdgovori(id);
  // A form of another project opens under its own project.
  if (r.ok && r.data.projekat !== projekat) notFound();

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="forme"
      title={r.ok ? r.data.naslov || "(bez naslova)" : "Odgovori"}
      description={r.ok ? (r.data.opis ?? undefined) : undefined}
      actions={
        <Link href={`/${projekat}/forme`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-white">
          <ArrowLeftIcon className="size-4" /> Sve forme
        </Link>
      }
    >
      {r.ok ? (
        <OdgovoriTabela projekat={projekat} data={r.data} />
      ) : (
        <div className="space-y-3">
          <PageError message={r.error} />
          {r.needsAccess && (
            <a href={editUrl(id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm text-fonis-accent hover:underline">
              <ExternalLinkIcon className="size-4" /> Otvori formu u Google-u i zatraži pristup
            </a>
          )}
        </div>
      )}
    </PanelPage>
  );
}
