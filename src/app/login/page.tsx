import { redirect } from "next/navigation";
import { LogOutIcon, ShieldAlertIcon } from "lucide-react";
import { signInWithGoogle, signOut } from "@/actions/auth";
import { FonisShell } from "@/components/fonis-shell";
import { fonisDivider, fonisPill } from "@/components/fonis-styles";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { LoginForm } from "@/components/login-form";
import { getViewer } from "@/lib/auth/dal";
import { safeNextPath } from "@/lib/auth/paths";

export const metadata = { title: "Prijava | FONIS Logistika" };

const ERRORS: Record<string, string> = {
  samo_fonis: "Google prijava je samo za @fonis.rs naloge.",
  nema_pristup: "Ovaj nalog nema pristup FONIS panelu.",
  greska: "Prijava nije uspela. Pokušaj ponovo.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const errorKey = typeof params.error === "string" ? params.error : null;

  const viewer = await getViewer();
  if (viewer?.access) redirect(next);

  return (
    <FonisShell>
      <section className="mx-auto flex max-w-md flex-col items-center gap-6 rounded-3xl bg-fonis-ink/70 px-6 py-12 text-center backdrop-blur-sm sm:px-10">
        <div className="space-y-3">
          <p className="text-lg font-light">
            Can we help you with <span className="text-fonis-accent">logistika</span>?
          </p>
          <h1 className="text-4xl leading-tight">Logistika panel</h1>
          <div className={fonisDivider} />
        </div>

        {viewer ? (
          // Signed in, but not in public.member (or removed from it).
          <div className="flex w-full flex-col items-center gap-5">
            <p
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-left text-sm"
            >
              <ShieldAlertIcon className="mt-0.5 size-5 shrink-0 text-destructive" />
              Nalog {viewer.email} nije FONIS član platforme. Javi se nekome iz HR tima da te doda.
            </p>
            <form action={signOut}>
              <button type="submit" className={fonisPill}>
                <LogOutIcon className="size-4" />
                Odjavi se
              </button>
            </form>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Isti FONIS nalog kao za HR panel.
            </p>
            {errorKey && ERRORS[errorKey] && (
              <p
                role="alert"
                className="w-full rounded-2xl border border-destructive/60 bg-destructive/15 px-4 py-3 text-sm"
              >
                {ERRORS[errorKey]}
              </p>
            )}
            <form action={signInWithGoogle} className="w-full">
              <input type="hidden" name="next" value={next} />
              <GoogleSignInButton />
            </form>
            <div className="flex w-full items-center gap-3 text-xs tracking-widest text-muted-foreground uppercase">
              <span className="h-px flex-1 bg-white/10" />
              ili lozinkom
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <LoginForm next={next} />
          </>
        )}
      </section>
    </FonisShell>
  );
}
