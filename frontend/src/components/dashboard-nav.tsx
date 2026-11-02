"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Building2, Users, FileText, Package } from "lucide-react"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

const items = [
  { href: "/dashboard", label: "خانه", icon: Home },
  {
    href: "/dashboard/suppliers",
    label: "لیست تامین‌کنندگان",
    icon: Building2,
    hiddenFor: ["vendor"],
  },
  { href: "/dashboard/users", label: "کاربران", icon: Users, adminOnly: true },
]

const vendorItems = [
  { href: "/dashboard", label: "خانه", icon: Home },
  { href: "/dashboard/my-company", label: "اطلاعات من", icon: Building2 },
  {
    href: "/dashboard/my-company/documents",
    label: "رزومه و کاتالوگ",
    icon: FileText,
  },
  { href: "/dashboard/my-company/products", label: "محصولات", icon: Package },
]

// Same menu entries for the sidebar and the mobile bottom bar.
export function getNavItems(role: string) {
  if (role === "vendor") return vendorItems
  return items.filter(
    (item) =>
      (!item.adminOnly || role === "admin") &&
      (!item.hiddenFor || !item.hiddenFor.includes(role)),
  )
}

export function DashboardNav({ role }: { role: string }) {
  const pathname = usePathname()

  if (role === "vendor") {
    return (
      <SidebarMenu>
        {vendorItems.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={pathname === item.href}
              tooltip={item.label}
              render={<Link href={item.href} />}
            >
              <item.icon />
              <span>{item.label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    )
  }

  const visibleItems = items.filter(
    (item) =>
      (!item.adminOnly || role === "admin") &&
      (!item.hiddenFor || !item.hiddenFor.includes(role)),
  )

  return (
    <SidebarMenu>
      {visibleItems.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton
            isActive={pathname === item.href}
            tooltip={item.label}
            render={<Link href={item.href} />}
          >
            <item.icon />
            <span>{item.label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}
