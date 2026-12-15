import { ExcelBar } from "@/components/excel/excel-bar";
import { PageError, PanelPage } from "@/components/panel-page";
import { SmeneBoard } from "@/components/smene/smene-board";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchClanovi } from "@/lib/data/aktivnosti";
import { fetchMasterplan, fetchSmene } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";

export const metadata = { title: "Smene | FONIS Logistika" };

export default async function SmenePage({ params }: PageProps<"/[projekat]/smene">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [smene, koraci, clanovi] = await Promise.all([fetchSmene(projekat), fetchMasterplan(projekat), fetchClanovi(projekat)]);
    return { smene, koraci, clanovi };
  });
  const email = access.email.toLowerCase();
  const myClanId = data?.clanovi.find((c) => c.email?.toLowerCase() === email)?.id ?? null;

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="smene"
      title="Smene"
      description="Šef smene i ljudi po smenama. Upozorenje kad masterplan u nekom trenutku traži više ljudi."
      actions={data ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "smene", smene: data.smene, clanovi: data.clanovi }} /> : undefined}
    >
      {error !== null ? <PageError message={error} /> : <SmeneBoard projekat={projekat} myClanId={myClanId} canEdit={canWork(role)} {...data} />}
    </PanelPage>
  );
}
