import { ExcelBar } from "@/components/excel/excel-bar";
import { ClanoviTable } from "@/components/clanovi/clanovi-table";
import { PageError, PanelPage } from "@/components/panel-page";
import type { Clan } from "@/lib/aktivnosti";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchClanovi } from "@/lib/data/aktivnosti";

export const metadata = { title: "Članovi | FONIS Logistika" };

export default async function ClanoviPage({ params }: PageProps<"/[projekat]/clanovi">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  let clanovi: Clan[] = [];
  let loadError: string | null = null;
  try {
    clanovi = await fetchClanovi(projekat);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="clanovi"
      title="Članovi"
      description="Tim logistike i pomoćna logistika. Mejl povezuje člana sa njegovim FONIS nalogom (filter „Moje“)."
      actions={!loadError ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "clanovi", clanovi }} /> : undefined}
    >
      {loadError ? <PageError message={loadError} /> : <ClanoviTable projekat={projekat} clanovi={clanovi} canEdit={canWork(role)} />}
    </PanelPage>
  );
}
