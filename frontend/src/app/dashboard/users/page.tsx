import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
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
  email: string
  role: string | null
  created_at: string
}

const roleLabels: Record<string, string> = {
  admin: "ادمین",
  editor: "ویرایشگر",
  viewer: "بیننده",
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

  const users = (data ?? []) as UserRow[]

  return (
    <div className="rounded-xl border bg-card p-6">
      <h1 className="mb-4 text-2xl font-semibold">کاربران</h1>

      {users.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          کاربری یافت نشد.
        </p>
      ) : (
        <Table className="w-full">
          <TableHeader>
            <TableRow>
              <TableHead>ایمیل</TableHead>
              <TableHead>نقش</TableHead>
              <TableHead>تاریخ ساخت</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="py-4">
                  <span dir="ltr">{user.email}</span>
                </TableCell>
                <TableCell className="py-4">
                  {user.role ? (
                    (roleLabels[user.role] ?? user.role)
                  ) : (
                    <span className="text-muted-foreground">بدون نقش</span>
                  )}
                </TableCell>
                <TableCell className="py-4">
                  {formatDate(user.created_at)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
