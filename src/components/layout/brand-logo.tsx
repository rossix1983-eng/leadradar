import { cn } from "@/lib/utils";

/**
 * LeadRadar wordmark + radar mark. The mark is a concentric-sweep radar with a
 * single locked target dot — a distinctive, non-templated brand signature.
 */
export function BrandLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <RadarMark className="size-5" />
      </span>
      {!collapsed && (
        <span className="font-display text-lg font-bold tracking-tight text-foreground">
          Lead<span className="text-primary">Radar</span>
        </span>
      )}
    </div>
  );
}

function RadarMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 12 4.5 5.5" opacity="0.5" />
      <path d="M19.5 12a7.5 7.5 0 1 0-7.5 7.5" />
      <path d="M16 12a4 4 0 1 0-4 4" opacity="0.7" />
      <circle cx="17.5" cy="6.5" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
