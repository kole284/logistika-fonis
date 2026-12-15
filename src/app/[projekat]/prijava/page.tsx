import { ExcelBar } from "@/components/excel/excel-bar";
import { PageError, PanelPage } from "@/components/panel-page";
import { PrijavaBoard } from "@/components/prijava/prijava-board";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchPrijave, fetchSmene } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";

export const metadata = { title: "Pomoćna logistika | FONIS Logistika" };

export default async function PrijavaPage({ params }: PageProps<"/[projekat]/prijava">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [prijave, smene] = await Promise.all([fetchPrijave(projekat), fetchSmene(projekat)]);
    return { prijave, smene };
  });

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="prijava"
      title="Pomoćna logistika"
      description="Prijava za smene na danima projekta, umesto Google forme. Logistika prihvata i raspoređuje."
      actions={data && canWork(role) ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "prijava", prijave: data.prijave, smene: data.smene }} /> : undefined}
    >
      {error !== null ? (
        <PageError message={error} />
      ) : (
        <PrijavaBoard projekat={projekat} myEmail={access.email.toLowerCase()} canWork={canWork(role)} {...data} />
      )}
    </PanelPage>
  );
}
