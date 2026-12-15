import { ExcelBar } from "@/components/excel/excel-bar";
import { AktivnostiBoard } from "@/components/aktivnosti/aktivnosti-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { todayInBelgrade, type Aktivnost, type Clan } from "@/lib/aktivnosti";
import { requireProjekat } from "@/lib/auth/dal";
import { canWork } from "@/lib/auth/roles";
import { fetchAktivnosti, fetchClanovi } from "@/lib/data/aktivnosti";

export const metadata = { title: "Aktivnosti | FONIS Logistika" };

export default async function AktivnostiPage({ params }: PageProps<"/[projekat]/aktivnosti">) {
  const { access, projekat, role } = await requireProjekat((await params).projekat);

  let aktivnosti: Aktivnost[] = [];
  let clanovi: Clan[] = [];
  let loadError: string | null = null;
  try {
    [aktivnosti, clanovi] = await Promise.all([fetchAktivnosti(projekat), fetchClanovi(projekat)]);
  } catch (e) {
    // Shown here (not error.tsx): production builds redact Server Component errors.
    loadError = e instanceof Error ? e.message : String(e);
  }

  const myClanId = clanovi.find((c) => c.email === access.email)?.id ?? null;

  return (
    <PanelPage
      access={access}
      projekat={projekat}
      role={role}
      current="aktivnosti"
      title="Aktivnosti"
      description="Rokovi i statusi logistike. Crveno: rok je prošao, a aktivnost nije odobrena."
      actions={!loadError ? <ExcelBar projekat={projekat} canEdit={canWork(role)} data={{ modul: "aktivnosti", aktivnosti, clanovi }} /> : undefined}
    >
      {loadError ? (
        <PageError message={loadError} />
      ) : (
        <AktivnostiBoard
          projekat={projekat}
          aktivnosti={aktivnosti}
          clanovi={clanovi}
          role={role}
          myClanId={myClanId}
          today={todayInBelgrade()}
        />
      )}
    </PanelPage>
  );
}
