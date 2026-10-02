"use client"

import { useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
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

export type SupplierRow = {
  id: string
  name: string
  status: string
  created_at: string
  supplier_categories: { categories: { name: string } | null }[]
  supplier_brands: { brands: { name_fa: string | null; name_en: string | null } | null }[]
}

type SuppliersTableProps = {
  suppliers: SupplierRow[]
}

export function SuppliersTable({ suppliers }: SuppliersTableProps) {
  const [query, setQuery] = useState("")

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) {
      return suppliers
    }

    return suppliers.filter((supplier) => {
      const categoryNames = supplier.supplier_categories
        .map((link) => link.categories?.name ?? "")
        .join(" ")
      const brandNames = supplier.supplier_brands
        .map((link) => link.brands?.name_fa ?? link.brands?.name_en ?? "")
        .join(" ")

      return [supplier.name, categoryNames, brandNames]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    })
  }, [suppliers, query])

  return (
    <div className="space-y-4">
      <Input
        placeholder="جستجوی تامین‌کننده..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          موردی یافت نشد.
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
            {rows.map((supplier) => {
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
  )
}
