import { BRAND } from "@/config/brand"
import { cn } from "@/lib/utils"

/** The mark and a name, set in the UI font. Pass `name` where the library's own name is known. */
export function BrandLogo({ name = BRAND.name, className }: { name?: string; className?: string }) {
  const Mark = BRAND.mark
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 font-semibold tracking-tight", className)}>
      <Mark className="size-6" />
      <span className="truncate">{name}</span>
    </span>
  )
}
