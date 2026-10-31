"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, Building2, Users } from "lucide-react"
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

export function DashboardNav({ role }: { role: string }) {
  const pathname = usePathname()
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
