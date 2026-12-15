import { ExcelBar } from "@/components/excel/excel-bar";
import { MasterplanBoard } from "@/components/masterplan/masterplan-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchMasterplan, fetchSaleNazivi, fetchSmene } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";

export const metadata = { title: "Masterplan | FONIS Logistika" };

export default async function MasterplanPage({ params }: PageProps<"/[projekat]/masterplan">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [koraci, smene, sale] = await Promise.all([fetchMasterplan(projekat), fetchSmene(projekat), fetchSaleNazivi()]);
    return { koraci, smene, sale };
  });

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="masterplan"
      title="Masterplan"
      description="Redosled aktivnosti po satima: ko je zadužen i koliko ljudi treba. Pokrivenost se računa iz smena."
      actions={data ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "masterplan", koraci: data.koraci, sale: data.sale }} /> : undefined}
    >
      {error !== null ? <PageError message={error} /> : <MasterplanBoard projekat={projekat} canEdit={canWork(role)} {...data} />}
    </PanelPage>
  );
}
