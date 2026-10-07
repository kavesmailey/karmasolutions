import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { SuppliersTable } from "@/components/suppliers-table"

export default async function SuppliersPage() {
  const supabase = await createClient()

  const { data: suppliers, error } = await supabase
    .from("suppliers")
    .select(
      "*, supplier_offerings(categories(name), brands(name_fa, name_en))",
    )
    .order("created_at", { ascending: false })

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

        {!suppliers || suppliers.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            هنوز تامین‌کننده‌ای ثبت نشده است.
          </p>
        ) : (
          <SuppliersTable suppliers={suppliers} />
        )}
      </div>
    </div>
  )
}
