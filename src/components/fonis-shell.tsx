import type { ReactNode } from "react";
import Link from "next/link";
import { FonisLogo } from "@/components/fonis-logo";
import { fonisGlowLine } from "@/components/fonis-styles";
import { cn } from "@/lib/utils";

/**
 * The FONIS pages' frame (home, login, tim): dark header with the wordmark and
 * a glow line, then the page. With `fit` the whole page fills exactly one
 * screen on desktop and scales with it (`.fonis-fit` in globals.css).
 */
export function FonisShell({
  children,
  headerRight,
  fit = false,
  wide = false,
}: {
  children: ReactNode;
  headerRight?: ReactNode;
  fit?: boolean;
  /** Tables: wider than the default 5xl column. */
  wide?: boolean;
}) {
  const width = cn(
    "mx-auto w-full max-w-5xl px-4 sm:px-6",
    wide && "max-w-7xl",
    fit && "lg:max-w-none lg:px-12",
  );

  return (
    <div
      className={cn(
        "flex min-h-dvh flex-col bg-fonis-gray bg-[radial-gradient(ellipse_80%_50%_at_50%_0%,rgb(246_170_27/0.12),transparent)]",
        fit && "fonis-fit lg:h-[calc(100*var(--app-dvh))] lg:min-h-0",
      )}
    >
      <header className="sticky top-0 z-10 bg-fonis-ink/95 backdrop-blur-sm">
        <div className={cn(width, "flex items-center justify-between gap-4 py-4")}>
          <Link href="/" aria-label="FONIS Logistika početna">
            <FonisLogo className="h-8 sm:h-9" priority />
          </Link>
          {headerRight}
        </div>
        <div className={fonisGlowLine} />
      </header>

      <main
        className={cn(
          width,
          "flex-1",
          fit ? "py-6 sm:py-8 lg:flex lg:min-h-0 lg:flex-col" : wide ? "py-6 sm:py-10" : "py-10 sm:py-16",
        )}
      >
        {children}
      </main>
    </div>
  );
}
