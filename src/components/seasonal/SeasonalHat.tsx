import { useSeason } from "@/lib/context/ThemeContext";
import { cn } from "@/lib/utils";

/**
 * A Santa hat perched on the top-left corner of its parent, which must be
 * `relative`. Renders nothing outside the Christmas window or when the
 * member has seasonal touches off. Decorative only.
 */
export function SeasonalHat({ className }: { className?: string }) {
  if (useSeason() !== "christmas") return null;
  return (
    <svg
      viewBox="0 0 32 28"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute -left-2.5 -top-4 z-10 h-[24px] w-[27px] -rotate-[18deg] drop-shadow-sm",
        className,
      )}
    >
      <path d="M4 22 C6 10 14 3 22 4 C26 5 29 9 30 14 L26 13 C24 10 20 9 18 11 C24 14 26 18 27 22 Z" fill="#d42a2a" />
      <rect x="2" y="20" width="27" height="6" rx="3" fill="#ffffff" stroke="#e5e7eb" strokeWidth="0.75" />
      <circle cx="29" cy="15" r="3" fill="#ffffff" stroke="#e5e7eb" strokeWidth="0.75" />
    </svg>
  );
}
