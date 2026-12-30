import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { UserRoleSelect } from "@/components/user-role-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type UserRow = {
  id: string
  email: string | null
  phone: string | null
  role: string | null
  created_at: string
  company_name: string | null
  vendor_id: string | null
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value))
}

export default async function UsersPage() {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc("list_users")

  if (error) {
    if (error.code === "42501") {
      redirect("/dashboard")
    }
    throw new Error(error.message)
  }

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser()

  const users = (data ?? []) as UserRow[]

  return (
    <div className="rounded-xl border bg-card p-6">
      <h1 className="mb-4 font-heading text-2xl font-bold">کاربران</h1>

      {users.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          کاربری یافت نشد.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <Table className="w-full">
            <TableHeader>
              <TableRow>
                <TableHead>ایمیل / موبایل</TableHead>
                <TableHead>نقش</TableHead>
                <TableHead>شرکت</TableHead>
                <TableHead>تاریخ ساخت</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => {
                const isVendor = user.role === "vendor"
                const isSelf = user.id === currentUser?.id

                return (
                  <TableRow key={user.id}>
                    <TableCell className="py-4">
                      <span dir="ltr">{user.email ?? user.phone ?? "—"}</span>
                    </TableCell>
                    <TableCell className="py-4">
                      {isVendor ? (
                        "تأمین‌کننده"
                      ) : isSelf ? (
                        "ادمین (خودت)"
                      ) : (
                        <UserRoleSelect userId={user.id} role={user.role} />
                      )}
                    </TableCell>
                    <TableCell className="py-4">
                      {user.company_name ? (
                        <>
                          {user.company_name}{" "}
                          <span dir="ltr" className="text-muted-foreground">
                            {user.vendor_id}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-4">
                      {formatDate(user.created_at)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
