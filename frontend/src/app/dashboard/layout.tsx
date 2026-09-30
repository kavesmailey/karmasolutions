import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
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

  return (
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar side="right">
          <SidebarContent>
            <DashboardNav />
          </SidebarContent>
        </Sidebar>

        <SidebarInset>
          <header className="flex items-center justify-between border-b p-2">
            <SidebarTrigger />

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

          <main className="p-6 pe-4">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
