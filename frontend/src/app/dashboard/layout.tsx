import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { LiveClock } from "@/components/live-clock"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { DashboardNav } from "@/components/dashboard-nav"
import { SignOutMenuItem } from "@/components/sign-out-menu-item"

export default async function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  const email = user.email ?? ""
  const role = roleRow?.role ?? "ندارد"

  const now = new Date()
  const weekday = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    weekday: "long",
  }).format(now)
  const day = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
  }).format(now)
  const month = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    month: "long",
  }).format(now)
  const year = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
  }).format(now)
  const date = `${weekday}، ${day} ${month} ${year}`

  return (
    <TooltipProvider>
      <div className="flex min-h-svh flex-col">
        <header className="mx-3 flex h-16 items-center justify-between border-b px-2">
          <div className="flex items-center gap-2 text-sm">
            <span dir="rtl">{date}</span>
            <span className="mx-1" aria-hidden="true" />
            <LiveClock />
          </div>

          <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Avatar>
                    <AvatarFallback>
                      {email.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                }
              />
            <DropdownMenuContent align="end" className="w-80">
              <div className="px-2 py-1.5 text-sm">
                <p className="truncate">{email}</p>
                <p className="truncate text-muted-foreground">{role}</p>
              </div>
              <DropdownMenuSeparator />
              <SignOutMenuItem />
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <SidebarProvider className="min-h-0 flex-1">
          <div className="flex flex-1">
          <Sidebar side="right" collapsible="icon">
            <SidebarHeader className="flex flex-row items-center justify-between py-4">
              <img src="/karmalogo.svg" alt="کارما" className="h-8 w-auto" />
              <SidebarTrigger />
            </SidebarHeader>
            <SidebarContent>
              <DashboardNav />
            </SidebarContent>
          </Sidebar>

            <SidebarInset>
              <main className="pt-3 pb-6 ps-6 pe-4">{children}</main>
            </SidebarInset>
          </div>
        </SidebarProvider>
      </div>
    </TooltipProvider>
  )
}
