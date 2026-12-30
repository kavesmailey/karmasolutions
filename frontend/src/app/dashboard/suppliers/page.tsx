import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import {
  SupplierDirectoryTable,
  SuppliersTable,
  type SupplierDirectoryRow,
} from "@/components/suppliers-table"
import { StatusFilter } from "@/components/status-filter"
import { isSupplierStatus } from "@/lib/supplier-status"

const NO_ROLE_MESSAGE =
  "حساب شما هنوز نقشی ندارد. لطفاً با مدیر سامانه تماس بگیرید."

export default async function SuppliersPage({
  searchParams,
}: PageProps<"/dashboard/suppliers">) {
  const { status } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: roleRow } = user
    ? await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null }

  const role = roleRow?.role ?? null

  if (role !== "admin" && role !== "editor" && role !== "viewer") {
    return (
      <div>
        <div className="rounded-xl border bg-card p-6">
          <p className="py-12 text-center text-sm text-muted-foreground">
            {NO_ROLE_MESSAGE}
          </p>
        </div>
      </div>
    )
  }

  if (role === "viewer") {
    const { data, error } = await supabase
      .from("supplier_directory")
      .select(
        "id, vendor_id, name, supplier_directory_offerings(category_name, brand_name_fa, brand_name_en)",
      )
      .order("name", { ascending: true })

    if (error) {
      throw new Error(error.message)
    }

    const suppliers = (data ?? []) as unknown as SupplierDirectoryRow[]

    return (
      <div>
        <div className="rounded-xl border bg-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="font-heading text-2xl font-bold">تامین‌کنندگان</h1>
          </div>

          {suppliers.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              هنوز تامین‌کننده‌ای ثبت نشده است.
            </p>
          ) : (
            <SupplierDirectoryTable suppliers={suppliers} />
          )}
        </div>
      </div>
    )
  }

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
          <h1 className="font-heading text-2xl font-bold">تامین‌کنندگان</h1>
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
