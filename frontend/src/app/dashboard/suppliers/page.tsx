import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ClickableRow } from "@/components/clickable-row"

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

export default async function SuppliersPage() {
  const supabase = await createClient()

  const { data: suppliers } = await supabase
    .from("suppliers")
    .select(
      "*, supplier_categories(categories(name)), supplier_brands(brands(name_fa, name_en))",
    )
    .order("created_at", { ascending: false })

  return (
    <div className="mx-auto max-w-4xl">
      <div className="rounded-xl border bg-card p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">تامین‌کنندگان</h1>
          <Button
            className="px-6"
            render={<Link href="/dashboard/suppliers/new" />}
          >
            افزودن تامین‌کننده جدید
          </Button>
        </div>

        {!suppliers || suppliers.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            هنوز تامین‌کننده‌ای ثبت نشده است.
          </p>
        ) : (
          <Table className="w-full">
          <TableHeader>
            <TableRow>
              <TableHead>نام</TableHead>
              <TableHead>وضعیت</TableHead>
              <TableHead>دسته‌بندی‌ها</TableHead>
              <TableHead>برندها</TableHead>
              <TableHead>تاریخ ثبت</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {suppliers.map((supplier) => {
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
                <ClickableRow
                  key={supplier.id}
                  href={`/dashboard/suppliers/${supplier.id}`}
                >
                  <TableCell className="py-4">{supplier.name}</TableCell>
                  <TableCell className="py-4">
                    <Badge variant={status.variant} className={status.className}>
                      {status.label}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-4">{categoryNames || "—"}</TableCell>
                  <TableCell className="py-4">{brandNames || "—"}</TableCell>
                  <TableCell className="py-4">
                    {formatDate(supplier.created_at)}
                  </TableCell>
                </ClickableRow>
              )
            })}
          </TableBody>
        </Table>
        )}
      </div>
    </div>
  )
}
