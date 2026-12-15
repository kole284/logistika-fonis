import { ExcelBar } from "@/components/excel/excel-bar";
import { PaketiBoard } from "@/components/paketi/paketi-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchClanovi } from "@/lib/data/aktivnosti";
import { fetchPaketi } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";
import { fetchZalihe } from "@/lib/data/zalihe";

export const metadata = { title: "Paketi | FONIS Logistika" };

export default async function PaketiPage({ params }: PageProps<"/[projekat]/paketi">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [paketi, clanovi, zalihe] = await Promise.all([fetchPaketi(projekat), fetchClanovi(projekat), fetchZalihe(projekat)]);
    return { paketi, clanovi, proizvodi: zalihe.proizvodi };
  });

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="paketi"
      title="Paketi"
      description="Šta partneri šalju, kad stiže i ko prima. Pri prijemu se količina može dodati na zalihe."
      actions={data ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "paketi", paketi: data.paketi, clanovi: data.clanovi, proizvodi: data.proizvodi }} /> : undefined}
    >
      {error !== null ? <PageError message={error} /> : <PaketiBoard projekat={projekat} canEdit={canWork(role)} {...data} />}
    </PanelPage>
  );
}
