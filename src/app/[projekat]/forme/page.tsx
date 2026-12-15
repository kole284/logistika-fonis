import { FormeBoard } from "@/components/forme/forme-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchForme } from "@/lib/data/forme";
import { tryLoad } from "@/lib/data/load";
import { mozeDaSkine } from "@/lib/forme";

export const metadata = { title: "Forme | FONIS Logistika" };

export default async function FormePage({ params }: PageProps<"/[projekat]/forme">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(() => fetchForme(projekat));

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="forme"
      title="Forme"
      description="Google forme projekta (prijave, ankete, potrebe). Pitanja se uređuju u Google Forms, odgovori se čitaju ovde uživo."
    >
      {error !== null ? (
        <PageError message={error} />
      ) : (
        <FormeBoard projekat={projekat} canEdit={canWork(role)} forme={data.map((f) => ({ ...f, mozeDaSkine: mozeDaSkine(role, f) }))} />
      )}
    </PanelPage>
  );
}
