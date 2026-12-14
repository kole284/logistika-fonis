import Image from "next/image";
import { cn } from "@/lib/utils";

/** The FONIS wordmark (public/fonis-logo.png, 478x120). */
export function FonisLogo({
  className,
  priority,
  alt = "FONIS",
}: {
  className?: string;
  priority?: boolean;
  /** Pass "" where the logo repeats and is only decoration. */
  alt?: string;
}) {
  return (
    <Image
      src="/fonis-logo.png"
      alt={alt}
      width={478}
      height={120}
      unoptimized
      priority={priority}
      className={cn("h-8 w-auto", className)}
    />
  );
}
