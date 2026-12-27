import type { NavLink } from "./types"

/** The app root every signed-in page sits under. */
export const HOME_HREF = "/dashboard"

/** A link is active on its own page and on any page below it; home only on its own page. */
export function isActive(pathname: string, href: string): boolean {
  if (href === HOME_HREF) {
    return pathname === HOME_HREF
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * The most specific link that matches the pathname, so "/products/inventory"
 * highlights Inventory, not All products.
 */
export function activeHref(pathname: string, links: NavLink[]): string | null {
  let best: string | null = null
  const visit = (items: NavLink[]) => {
    for (const link of items) {
      if (isActive(pathname, link.href) && (!best || link.href.length > best.length)) {
        best = link.href
      }
      if (link.items) {
        visit(link.items)
      }
    }
  }
  visit(links)
  return best
}
