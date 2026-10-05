import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const statusLabels: Record<
  string,
  { label: string; variant: "secondary" | "default" | "destructive"; className?: string }
> = {
  draft: { label: "پیش‌نویس", variant: "secondary" },
  pending_review: { label: "در حال بررسی", variant: "default" },
  published: { label: "منتشرشده", variant: "default", className: "bg-green-600" },
  rejected: { label: "رد شده", variant: "destructive" },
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
}: PageProps<"/dashboard/suppliers/[id]">) {
  const { id } = await params
  const supabase = await createClient()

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
        <Button variant="outline" render={<Link href="/dashboard/suppliers" />}>
          بازگشت به لیست
        </Button>
        <p className="py-12 text-center text-sm text-muted-foreground">
          تامین‌کننده یافت نشد.
        </p>
      </div>
    )
  }

  const status = statusLabels[supplier.status] ?? {
    label: supplier.status,
    variant: "secondary" as const,
  }

  const offerings = supplier.supplier_offerings.map((offering) => {
    const categoryName = offering.categories?.name ?? ""
    const brand = offering.brands ? brandLabel(offering.brands) : ""
    return `${categoryName} — ${brand}`
  })

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
      <Button variant="outline" render={<Link href="/dashboard/suppliers" />}>
        بازگشت به لیست
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{supplier.name}</CardTitle>
          <div className="flex flex-col items-end gap-1">
            <Badge variant={status.variant} className={status.className}>
              {status.label}
            </Badge>
            {supplier.status === "rejected" && (
              <p className="text-sm text-muted-foreground">
                دلیل رد: {supplier.rejection_reason}
              </p>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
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
        </CardContent>
      </Card>
    </div>
  )
}
