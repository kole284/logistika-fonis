/**
 * Shared class names for the FONIS look, after fonis.rs: orange on charcoal,
 * wide-tracked uppercase headings, light pill buttons and thin glow lines.
 */

/** Outlined pill with a faint orange wash, the site's secondary button. */
export const fonisPill =
  "inline-flex items-center justify-center gap-2 rounded-full border border-fonis-accent/60 bg-linear-to-tl from-transparent to-fonis-accent/35 px-7 py-2.5 text-sm font-light tracking-widest text-white transition-all hover:border-fonis-accent hover:to-fonis-accent/55";

/** Section title: medium, uppercase, widely tracked. */
export const fonisHeading =
  "text-center text-2xl font-medium tracking-widest text-white uppercase sm:text-3xl";

/** 2px line under a section title, fading out at both ends. */
export const fonisDivider =
  "mx-auto h-0.5 w-56 bg-linear-to-r from-transparent via-fonis-accent to-transparent sm:w-96";

/** 1px orange glow along the bottom of the header. */
export const fonisGlowLine =
  "h-px w-full bg-radial from-fonis-accent to-fonis-ink to-94%";

/** A bento tile on the home page: soft dark glass with a faint outline. */
export const fonisTile =
  "rounded-4xl border border-white/10 bg-fonis-ink/70 backdrop-blur-sm";
