import { AktivnostiBoard } from "@/components/aktivnosti/aktivnosti-board";
import { PageError, PanelPage } from "@/components/panel-page";
import { todayInBelgrade, type Aktivnost, type Clan } from "@/lib/aktivnosti";
import { requireAccess } from "@/lib/auth/dal";
import { fetchAktivnosti, fetchClanovi } from "@/lib/data/aktivnosti";

export const metadata = { title: "Aktivnosti | FONIS Logistika" };

export default async function AktivnostiPage() {
  const { access, role } = await requireAccess();

  let aktivnosti: Aktivnost[] = [];
  let clanovi: Clan[] = [];
  let loadError: string | null = null;
  try {
    [aktivnosti, clanovi] = await Promise.all([fetchAktivnosti(), fetchClanovi()]);
  } catch (e) {
    // Shown here (not error.tsx): production builds redact Server Component errors.
    loadError = e instanceof Error ? e.message : String(e);
  }

  const myClanId = clanovi.find((c) => c.email === access.email)?.id ?? null;

  return (
    <PanelPage
      access={access}
      role={role}
      current="aktivnosti"
      title="Aktivnosti"
      description="Rokovi i statusi logistike. Crveno: rok je prošao, a aktivnost nije odobrena."
    >
      {loadError ? (
        <PageError message={loadError} />
      ) : (
        <AktivnostiBoard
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
