import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 224 96" role="img" aria-label="wtr." className={cn("h-auto w-[3.75rem]", className)}>
      <path
        fill="currentColor"
        d="M4 27h20l11 38 13-38h18l13 38 11-38h20L91 82H70L57 47 44 82H23L4 27Zm113-17h20v17h14v16h-14v17c0 5 3 7 8 7 2 0 4 0 6-1v16c-4 1-8 2-13 2-14 0-21-7-21-22V43h-10V27h10V10Zm41 17h19v10c6-8 14-12 25-11v19c-10-1-17 1-21 6-3 4-4 9-4 17v14h-19V27Z"
      />
      <circle cx="211" cy="72" r="10" className="fill-accent" />
    </svg>
  );
}
