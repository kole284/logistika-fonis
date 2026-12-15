import { ExcelBar } from "@/components/excel/excel-bar";
import { AgendaBoard } from "@/components/agenda/agenda-board";
import { PageError, PanelPage } from "@/components/panel-page";
import type { AgendaStavka } from "@/lib/agenda";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchAgenda, fetchSale } from "@/lib/data/sale";
import type { Sala } from "@/lib/sale";

export const metadata = { title: "Agenda | FONIS Logistika" };

export default async function AgendaPage({ params }: PageProps<"/[projekat]/agenda">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  let stavke: AgendaStavka[] = [];
  let sale: Sala[] = [];
  let loadError: string | null = null;
  try {
    [stavke, sale] = await Promise.all([fetchAgenda(projekat), fetchSale(projekat)]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="agenda"
      title="Agenda"
      description="Satnica po danima. Crveno: ista sala je zauzeta u isto vreme."
      actions={!loadError ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "agenda", agenda: stavke, sale }} /> : undefined}
    >
      {loadError ? <PageError message={loadError} /> : <AgendaBoard projekat={projekat} stavke={stavke} sale={sale} role={role} />}
    </PanelPage>
  );
}
