import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import { NotificationItem, type Notification } from "@/components/notification-item"

export default async function DashboardPage() {
  const currentUser = await getCurrentUserWithRole()

  const supabase = await createClient()

  if (currentUser?.role === "vendor") {
    const { data: suppliers } = await supabase
      .from("suppliers")
      .select("id")
      .limit(1)

    if (!suppliers || suppliers.length === 0) {
      redirect("/dashboard/register")
    }
  }

  const { data: notifications, error } = await supabase
    .from("notifications")
    .select(
      "id, type, actor_email, created_at, supplier_id, suppliers(name, rejection_reason, status_reason)",
    )
    .is("read_at", null)
    .order("created_at", { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  return (
    <div>
      <div className="rounded-xl border bg-card p-6">
        <h1 className="mb-4 font-heading text-2xl font-bold">اعلان‌ها</h1>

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
