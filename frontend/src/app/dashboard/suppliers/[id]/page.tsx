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

export default async function SupplierDetailPage({
  params,
}: PageProps<"/dashboard/suppliers/[id]">) {
  const { id } = await params
  const supabase = await createClient()

  const { data: supplier } = await supabase
    .from("suppliers")
    .select(
      "*, supplier_categories(categories(name)), supplier_brands(brands(name_fa, name_en))",
    )
    .eq("id", id)
    .maybeSingle()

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

  const categoryNames = supplier.supplier_categories
    .map((link) => link.categories?.name)
    .filter(Boolean)
    .join("، ")

  const brandNames = supplier.supplier_brands
    .map((link) => link.brands?.name_fa ?? link.brands?.name_en)
    .filter(Boolean)
    .join("، ")

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
      <Button variant="outline" render={<Link href="/dashboard/suppliers" />}>
        بازگشت به لیست
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{supplier.name}</CardTitle>
          <Badge variant={status.variant} className={status.className}>
            {status.label}
          </Badge>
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

            <dt className="font-medium text-muted-foreground">دسته‌بندی‌ها</dt>
            <dd>{categoryNames || "—"}</dd>

            <dt className="font-medium text-muted-foreground">برندها</dt>
            <dd>{brandNames || "—"}</dd>

            <dt className="font-medium text-muted-foreground">تاریخ ثبت</dt>
            <dd>{formatDate(supplier.created_at)}</dd>
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
