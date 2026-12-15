import { ExcelBar } from "@/components/excel/excel-bar";
import { PageError, PanelPage } from "@/components/panel-page";
import { ZaliheBoard } from "@/components/zalihe/zalihe-board";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchZalihe } from "@/lib/data/zalihe";

export const metadata = { title: "Zalihe | FONIS Logistika" };

export default async function ZalihePage({ params }: PageProps<"/[projekat]/zalihe">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  let data: Awaited<ReturnType<typeof fetchZalihe>> | null = null;
  let loadError: string | null = null;
  try {
    data = await fetchZalihe(projekat);
  } catch (e) {
    // Shown here (not error.tsx): production builds redact Server Component errors.
    loadError = e instanceof Error ? e.message : String(e);
  }

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="zalihe"
      title="Zalihe"
      description="Šta ima, šta fali i gde je. Količine se upisuju i po pakovanjima (6×24 + 7)."
      actions={data ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "zalihe", proizvodi: data.proizvodi, lokacije: data.lokacije }} /> : undefined}
    >
      {loadError || !data ? (
        <PageError message={loadError ?? "Zalihe nisu učitane"} />
      ) : (
        <ZaliheBoard projekat={projekat} role={role} {...data} />
      )}
    </PanelPage>
  );
}
