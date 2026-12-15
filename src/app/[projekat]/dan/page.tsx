import { DanBoard } from "@/components/dan/dan-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { requireProjekat } from "@/lib/auth/dal";
import { fetchClanovi } from "@/lib/data/aktivnosti";
import { fetchMasterplan, fetchPaketi, fetchSaleNazivi, fetchSmene } from "@/lib/data/faza2";
import { tryLoad } from "@/lib/data/load";
import { fetchAgenda } from "@/lib/data/sale";
import { fetchZalihe } from "@/lib/data/zalihe";

export const metadata = { title: "Dan-D | FONIS Logistika" };

export default async function DanPage({ params }: PageProps<"/[projekat]/dan">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);
  const { data, error } = await tryLoad(async () => {
    const [koraci, smene, agenda, clanovi, zalihe, paketi, sale] = await Promise.all([
      fetchMasterplan(projekat),
      fetchSmene(projekat),
      fetchAgenda(projekat),
      fetchClanovi(projekat),
      fetchZalihe(projekat),
      fetchPaketi(projekat),
      fetchSaleNazivi(),
    ]);
    return { koraci, smene, agenda, clanovi, proizvodi: zalihe.proizvodi, paketi, sale };
  });
  const email = access.email.toLowerCase();
  const myClanId = data?.clanovi.find((c) => c.email?.toLowerCase() === email)?.id ?? null;

  return (
    <PanelPage access={access} projekat={projekat} role={role} current="dan" compact title="Dan-D" description="Šta je sada, ko je na dužnosti i šta fali. Za telefon, na dan projekta.">
      {error !== null ? <PageError message={error} /> : <DanBoard myClanId={myClanId} {...data} />}
    </PanelPage>
  );
}
