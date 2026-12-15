import { ExcelBar } from "@/components/excel/excel-bar";
import { OpremaBoard } from "@/components/oprema/oprema-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchOprema, fetchSaleNazivi } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";

export const metadata = { title: "Oprema | FONIS Logistika" };

export default async function OpremaPage({ params }: PageProps<"/[projekat]/oprema">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [oprema, sale] = await Promise.all([fetchOprema(projekat), fetchSaleNazivi()]);
    return { oprema, sale };
  });

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="oprema"
      title="Oprema"
      description="Produžni kablovi i kuvala koje članovi donose: čije je, gde je i da li je vraćeno."
      actions={data ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "oprema", oprema: data.oprema, sale: data.sale }} /> : undefined}
    >
      {error !== null ? (
        <PageError message={error} />
      ) : (
        <OpremaBoard projekat={projekat} myEmail={access.email.toLowerCase()} canWork={canWork(role)} {...data} />
      )}
    </PanelPage>
  );
}
