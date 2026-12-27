import Link from "next/link"

import { BrandLogo } from "@/components/brand/brand-logo"
import { buttonVariants } from "@/components/ui/button"
import { StatusPage } from "@/kit/states/status-page"
import { cn } from "@/lib/utils"

/**
 * A full-page error outside the shell: the brand, the Kit's StatusPage and a
 * way back to the dashboard. `action` is an extra button, such as a retry.
 */
export function ErrorScreen({ code, title, description, action }: { code: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-svh flex-col bg-background text-foreground">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:48px_48px] opacity-50 [mask-image:radial-gradient(ellipse_50%_45%_at_50%_45%,black,transparent)]"
      />
      <header className="px-4 py-4 sm:px-8">
        <Link href="/" className="flex min-h-11 w-fit max-w-full items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <BrandLogo />
        </Link>
      </header>
      <main className="flex flex-1 flex-col">
        <StatusPage
          code={code}
          title={title}
          description={description}
          actions={
            <>
              {action}
              <Link href="/dashboard" className={cn(buttonVariants({ size: "lg", variant: action ? "outline" : "default" }), "h-11 px-4 sm:h-9")}>
                Ke dashboard
              </Link>
            </>
          }
        />
      </main>
    </div>
  )
}
