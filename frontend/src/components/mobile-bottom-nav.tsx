"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { getNavItems } from "@/components/dashboard-nav"

// On phones the sidebar is hidden, so the same entries live in a bottom bar.
export function MobileBottomNav({ role }: { role: string }) {
  const pathname = usePathname()
  const items = getNavItems(role)

  if (items.length < 2) return null

  // longest matching address wins, so sub-pages keep their parent highlighted
  const active = [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.href === "/dashboard"
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(item.href + "/"),
    )

  return (
    <nav
      aria-label="منوی اصلی"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {items.map((item) => {
          const isActive = active?.href === item.href
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={
                  "flex h-16 flex-col items-center justify-center gap-1 border-t-2 px-1 text-xs " +
                  (isActive
                    ? "border-primary font-medium text-primary"
                    : "border-transparent text-muted-foreground")
                }
              >
                <item.icon className="size-5" />
                <span className="w-full truncate text-center">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
