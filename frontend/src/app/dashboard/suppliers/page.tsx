import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { SuppliersTable } from "@/components/suppliers-table"
import { StatusFilter } from "@/components/status-filter"
import { isSupplierStatus } from "@/lib/supplier-status"

export default async function SuppliersPage({
  searchParams,
}: PageProps<"/dashboard/suppliers">) {
  const { status } = await searchParams
  const supabase = await createClient()

  const statusFilter = isSupplierStatus(status) ? status : null

  let query = supabase
    .from("suppliers")
    .select(
      "*, supplier_offerings(categories(name), brands(name_fa, name_en))",
    )
    .order("created_at", { ascending: false })

  if (statusFilter) {
    query = query.eq("status", statusFilter)
  }

  const { data: suppliers, error } = await query

  if (error) {
    throw new Error(error.message)
  }

  return (
    <div>
      <div className="rounded-xl border bg-card p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">تامین‌کنندگان</h1>
          <Button
            className="px-6"
            nativeButton={false} render={<Link href="/dashboard/suppliers/new" />}
          >
            افزودن تامین‌کننده جدید
          </Button>
        </div>

        <div className="mb-4">
          <StatusFilter currentStatus={statusFilter} />
        </div>

        {!suppliers || suppliers.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {statusFilter
              ? "موردی با این وضعیت یافت نشد."
              : "هنوز تامین‌کننده‌ای ثبت نشده است."}
          </p>
        ) : (
          <SuppliersTable suppliers={suppliers} />
        )}
      </div>
    </div>
  )
}
