import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import { NotificationItem, type Notification } from "@/components/notification-item"

export default async function DashboardPage() {
  const currentUser = await getCurrentUserWithRole()

  if (currentUser?.role === "vendor") {
    redirect("/dashboard/my-company")
  }

  const supabase = await createClient()

  const { data: notifications, error } = await supabase
    .from("notifications")
    .select(
      "id, type, actor_email, created_at, supplier_id, suppliers(name, rejection_reason)",
    )
    .is("read_at", null)
    .order("created_at", { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (
    <div>
      <div className="rounded-xl border bg-card p-6">
        <h1 className="mb-4 text-2xl font-semibold">اعلان‌ها</h1>

        {!notifications || notifications.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            اعلان جدیدی وجود ندارد.
          </p>
        ) : (
          <div>
            {notifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification as unknown as Notification}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
