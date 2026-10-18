import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { StatusBadge } from "@/components/status-badge"
import { SupplierDecisionActions } from "@/components/supplier-decision-actions"
import { SupplierStatusActions } from "@/components/supplier-status-actions"
import type { SupplierStatus } from "@/lib/supplier-status"

type SupplierOffering = {
  categories: { name: string } | null
  brands: { name_fa: string | null; name_en: string | null } | null
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value))
}

function brandLabel(brand: { name_fa: string | null; name_en: string | null }): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

export default async function SupplierDetailPage({
  params,
  searchParams,
}: PageProps<"/dashboard/suppliers/[id]">) {
  const { id } = await params
  const { from } = await searchParams
  const supabase = await createClient()

  const back =
    from === "home"
      ? { href: "/dashboard", label: "بازگشت به اعلان‌ها" }
      : { href: "/dashboard/suppliers", label: "بازگشت به لیست" }

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .select(
      "*, rejection_reason, supplier_offerings(categories(name), brands(name_fa, name_en))",
    )
    .eq("id", id)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  if (!supplier) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
          {back.label}
        </Button>
        <p className="py-12 text-center text-sm text-muted-foreground">
          تامین‌کننده یافت نشد.
        </p>
      </div>
    )
  }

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

  const canDecide =
    roleRow?.role === "admin" && supplier.status === "pending_review"

  const canChangeStatus =
    roleRow?.role === "admin" &&
    (supplier.status === "published" ||
      supplier.status === "needs_revision" ||
      supplier.status === "inactive")

  const offerings: string[] = (
    supplier.supplier_offerings as unknown as SupplierOffering[]
  ).map((offering) => {
    const categoryName = offering.categories?.name ?? ""
    const brand = offering.brands ? brandLabel(offering.brands) : ""
    return `${categoryName} — ${brand}`
  })

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
      <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
        {back.label}
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{supplier.name}</CardTitle>
          <div className="flex flex-col items-end gap-1">
            <StatusBadge status={supplier.status} />
            {supplier.status === "rejected" && (
              <p className="text-sm text-muted-foreground">
                دلیل رد: {supplier.rejection_reason}
              </p>
            )}
            {(supplier.status === "needs_revision" ||
              supplier.status === "inactive") && (
              <p className="text-sm text-muted-foreground">
                دلیل: {supplier.status_reason}
              </p>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="font-medium text-muted-foreground">شناسه</dt>
            <dd>
              <span dir="ltr" className="font-mono">
                {supplier.vendor_id}
              </span>
            </dd>

            <dt className="font-medium text-muted-foreground">توضیحات</dt>
            <dd>{supplier.description || "—"}</dd>

            <dt className="font-medium text-muted-foreground">تلفن</dt>
            <dd>{supplier.phone || "—"}</dd>

            <dt className="font-medium text-muted-foreground">ایمیل</dt>
            <dd>{supplier.email || "—"}</dd>

            <dt className="font-medium text-muted-foreground">وبسایت</dt>
            <dd>{supplier.website || "—"}</dd>

            <dt className="font-medium text-muted-foreground">آدرس</dt>
            <dd>{supplier.address || "—"}</dd>

            <dt className="font-medium text-muted-foreground">دسته‌بندی و برند</dt>
            <dd>
              {offerings.length > 0 ? (
                <ul className="space-y-1">
                  {offerings.map((offering, index) => (
                    <li key={index}>{offering}</li>
                  ))}
                </ul>
              ) : (
                "—"
              )}
            </dd>

            <dt className="font-medium text-muted-foreground">تاریخ ثبت</dt>
            <dd>{formatDate(supplier.created_at)}</dd>
          </dl>
          {canDecide && (
            <div className="mt-6 w-full border-t pt-4">
              <SupplierDecisionActions supplierId={supplier.id} />
            </div>
          )}
          {canChangeStatus && (
            <div className="mt-6 w-full border-t pt-4">
              <SupplierStatusActions
                supplierId={supplier.id}
                currentStatus={supplier.status as SupplierStatus}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
