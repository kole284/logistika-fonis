import { AgendaBoard } from "@/components/agenda/agenda-board";
import { PageError, PanelPage } from "@/components/panel-page";
import type { AgendaStavka } from "@/lib/agenda";
import { requireAccess } from "@/lib/auth/dal";
import { fetchAgenda, fetchSale } from "@/lib/data/sale";
import type { Sala } from "@/lib/sale";

export const metadata = { title: "Agenda | FONIS Logistika" };

export default async function AgendaPage() {
  const { access, role } = await requireAccess();

  let stavke: AgendaStavka[] = [];
  let sale: Sala[] = [];
  let loadError: string | null = null;
  try {
    [stavke, sale] = await Promise.all([fetchAgenda(), fetchSale()]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      role={role}
      current="agenda"
      title="Agenda"
      description="Satnica po danima. Crveno: ista sala je zauzeta u isto vreme."
    >
      {loadError ? <PageError message={loadError} /> : <AgendaBoard stavke={stavke} sale={sale} role={role} />}
    </PanelPage>
  );
}
