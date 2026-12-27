import { cn } from "@/lib/utils"

/**
 * The mark: an open book on a tile in the theme's primary colour. Drawn with
 * the primary tokens, so it follows the customizer. app/icon.svg is the same
 * drawing with fixed colours; change both together.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4 shrink-0", className)}>
      <rect width="24" height="24" rx="6.5" className="fill-primary" />
      <path d="M11.2 8.2C9.7 7.1 7.6 6.6 5 6.7v9.6c2.6-.1 4.7.4 6.2 1.5zM12.8 8.2c1.5-1.1 3.6-1.6 6.2-1.5v9.6c-2.6-.1-4.7.4-6.2 1.5z" className="fill-primary-foreground" />
    </svg>
  )
}
