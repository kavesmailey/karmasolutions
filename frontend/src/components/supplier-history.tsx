import { createClient } from "@/lib/supabase/server"
import {
  STATUS_LABELS,
  describeEdit,
  type ChangeLogChanges,
} from "@/lib/change-log-format"

type LogRow = {
  id: string
  event: "created" | "edit" | "admin_edit" | "status"
  actor_email: string | null
  created_at: string
  changes: ChangeLogChanges & {
    status?: string
    from?: string
    to?: string
    reason?: string
  }
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))
}

// History of one company: registration, status decisions and vendor edits.
// Only admin and editor can read the log (RLS), so for anyone else this
// renders nothing.
export async function SupplierHistory({ supplierId }: { supplierId: string }) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("supplier_change_log")
    .select("id, event, actor_email, created_at, changes")
    .eq("supplier_id", supplierId)
    .order("created_at", { ascending: false })

  if (error || !data || data.length === 0) {
    return null
  }

  const rows = data as unknown as LogRow[]

  return (
    <div className="space-y-3 rounded-xl border bg-card p-6">
      <h3 className="font-heading text-base font-bold">تاریخچه</h3>

      <ol className="space-y-4">
        {rows.map((row) => (
          <li key={row.id} className="border-b pb-4 text-sm last:border-b-0 last:pb-0">
            <p className="text-xs text-muted-foreground">
              {formatDateTime(row.created_at)}
              {row.actor_email ? ` — ${row.actor_email}` : ""}
            </p>

            {row.event === "created" && (
              <p className="mt-1">
                شرکت ثبت شد (وضعیت: {STATUS_LABELS[row.changes.status ?? ""] ?? row.changes.status}).
              </p>
            )}

            {row.event === "status" && (
              <div className="mt-1 space-y-1">
                <p>
                  وضعیت از «{STATUS_LABELS[row.changes.from ?? ""] ?? row.changes.from}» به «
                  {STATUS_LABELS[row.changes.to ?? ""] ?? row.changes.to}» تغییر کرد.
                </p>
                {row.changes.reason && (
                  <p className="text-muted-foreground">دلیل: {row.changes.reason}</p>
                )}
              </div>
            )}

            {(row.event === "edit" || row.event === "admin_edit") && (
              <div className="mt-1 space-y-1">
                <p>
                  {row.event === "edit"
                    ? "اطلاعات توسط تأمین‌کننده ویرایش شد:"
                    : "اطلاعات توسط ادمین ویرایش شد:"}
                </p>
                <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
                  {describeEdit(row.changes).map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
