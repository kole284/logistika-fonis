import { ExcelBar } from "@/components/excel/excel-bar";
import { PageError, PanelPage } from "@/components/panel-page";
import { SaleBoard } from "@/components/sale/sale-board";
import type { Clan } from "@/lib/aktivnosti";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchClanovi } from "@/lib/data/aktivnosti";
import { fetchSale } from "@/lib/data/sale";
import type { Sala } from "@/lib/sale";

export const metadata = { title: "Sale i ključevi | FONIS Logistika" };

export default async function SalePage({ params }: PageProps<"/[projekat]/sale">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  let sale: Sala[] = [];
  let clanovi: Clan[] = [];
  let loadError: string | null = null;
  try {
    [sale, clanovi] = await Promise.all([fetchSale(projekat), fetchClanovi(projekat)]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="sale"
      title="Sale i ključevi"
      description="Klikni salu na mapi da vidiš namenu, period i ko drži ključ."
      actions={!loadError ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "sale", sale }} /> : undefined}
    >
      {loadError ? <PageError message={loadError} /> : <SaleBoard projekat={projekat} sale={sale} clanovi={clanovi} role={role} />}
    </PanelPage>
  );
}
