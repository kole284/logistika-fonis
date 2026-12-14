import { PageError, PanelPage } from "@/components/panel-page";
import { SaleBoard } from "@/components/sale/sale-board";
import type { Clan } from "@/lib/aktivnosti";
import { requireAccess } from "@/lib/auth/dal";
import { fetchClanovi } from "@/lib/data/aktivnosti";
import { fetchSale } from "@/lib/data/sale";
import type { Sala } from "@/lib/sale";

export const metadata = { title: "Sale i ključevi | FONIS Logistika" };

export default async function SalePage() {
  const { access, role } = await requireAccess();

  let sale: Sala[] = [];
  let clanovi: Clan[] = [];
  let loadError: string | null = null;
  try {
    [sale, clanovi] = await Promise.all([fetchSale(), fetchClanovi()]);
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      role={role}
      current="sale"
      title="Sale i ključevi"
      description="Klikni salu na mapi da vidiš namenu, period i ko drži ključ."
    >
      {loadError ? <PageError message={loadError} /> : <SaleBoard sale={sale} clanovi={clanovi} role={role} />}
    </PanelPage>
  );
}
