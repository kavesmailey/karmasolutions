"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { getNavItems } from "@/components/dashboard-nav"

// SVG files live in public/icons/nav/<name>.svg (24x24, single colour).
// They are drawn through a CSS mask, so they take the text colour and opacity.
const ICON_FILES: Record<string, string> = {
  "/dashboard": "home",
  "/dashboard/suppliers": "suppliers",
  "/dashboard/users": "users",
  "/dashboard/my-company": "my-company",
  "/dashboard/my-company/documents": "documents",
  "/dashboard/my-company/products": "products",
}

function NavIcon({ name }: { name: string }) {
  const url = `url(/icons/nav/${name}.svg)`
  return (
    <span
      aria-hidden="true"
      className="block size-6 bg-current"
      style={{
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        WebkitMaskSize: "contain",
        maskSize: "contain",
      }}
    />
  )
}

// On phones the sidebar is hidden, so the same entries live in a floating bar.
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
      className="fixed inset-x-4 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 md:hidden"
    >
      <ul className="flex rounded-[28px] bg-primary p-1.5 text-primary-foreground shadow-lg shadow-black/25">
        {items.map((item) => {
          const isActive = active?.href === item.href
          const file = ICON_FILES[item.href]
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={
                  "flex h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] transition-opacity " +
                  (isActive ? "font-bold opacity-100" : "font-normal opacity-50")
                }
              >
                {file ? <NavIcon name={file} /> : <item.icon className="size-6" />}
                <span className="w-full truncate text-center">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
