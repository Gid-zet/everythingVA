import { cn } from "@/lib/utils";

// Plain drawings with no browser code, so server-rendered pages can use them. The styles in
// globals.css hide them unless the Christmas look is on (see festive.tsx).

/** A string of lights. The bulbs glow in turn (two layers fading, nothing repainted). */
export function FestiveLights({ className }: { className?: string }) {
  return (
    <div className={cn("festive-lights", className)} aria-hidden data-glass-skip="">
      <i />
      <i />
    </div>
  );
}

/** A Santa hat for the corner of a logo or an avatar; the parent must be positioned. */
export function SantaHat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 26" className={cn("festive-hat", className)} aria-hidden>
      <path d="M4 19C5 9 12 2 20 3c5 .6 8 4 9 9-3-2-5-2-6-1 1 3 2 5 2 8Z" fill="#b3172f" />
      <circle cx="28.5" cy="13" r="3" fill="#fff" stroke="#d5dee3" strokeWidth=".6" />
      <rect x="2" y="17.5" width="25" height="6.5" rx="3.25" fill="#fff" stroke="#d5dee3" strokeWidth=".6" />
    </svg>
  );
}
