import { cn } from "@/lib/utils";

/** Initials from an address like "ana.anic@fonis.rs" → "AA", in an orange circle. */
export function UserAvatar({ email, className }: { email: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-fonis-accent text-xs font-medium text-fonis-ink uppercase",
        className,
      )}
    >
      {initials(email)}
    </span>
  );
}

function initials(email: string) {
  return email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}
