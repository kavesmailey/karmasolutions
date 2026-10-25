"use client"

import { useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ClickableRow } from "@/components/clickable-row"
import { StatusBadge } from "@/components/status-badge"

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value))
}

export type SupplierRow = {
  id: string
  vendor_id: string
  name: string
  status: string
  created_at: string
  supplier_offerings: {
    categories: { name: string } | null
    brands: { name_fa: string | null; name_en: string | null } | null
  }[]
}

export type SupplierDirectoryRow = {
  id: string
  vendor_id: string
  name: string
  supplier_directory_offerings: {
    category_name: string | null
    brand_name_fa: string | null
    brand_name_en: string | null
  }[]
}

function brandLabel(brand: { name_fa: string | null; name_en: string | null }): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

function uniqueCategoryNames(supplier: SupplierRow): string[] {
  return Array.from(
    new Set(
      supplier.supplier_offerings
        .map((offering) => offering.categories?.name)
        .filter((name): name is string => Boolean(name)),
    ),
  )
}

function uniqueBrandLabels(supplier: SupplierRow): string[] {
  return Array.from(
    new Set(
      supplier.supplier_offerings
        .map((offering) => (offering.brands ? brandLabel(offering.brands) : ""))
        .filter((label) => label.length > 0),
    ),
  )
}

function directoryCategoryNames(supplier: SupplierDirectoryRow): string[] {
  return Array.from(
    new Set(
      supplier.supplier_directory_offerings
        .map((offering) => offering.category_name)
        .filter((name): name is string => Boolean(name)),
    ),
  )
}

function directoryBrandLabels(supplier: SupplierDirectoryRow): string[] {
  return Array.from(
    new Set(
      supplier.supplier_directory_offerings
        .map((offering) =>
          brandLabel({
            name_fa: offering.brand_name_fa,
            name_en: offering.brand_name_en,
          }),
        )
        .filter((label) => label.length > 0),
    ),
  )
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
      const categoryNames = uniqueCategoryNames(supplier).join(" ")
      const brandNames = uniqueBrandLabels(supplier).join(" ")

      return [supplier.vendor_id, supplier.name, categoryNames, brandNames]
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
              <TableHead>شناسه</TableHead>
              <TableHead>نام</TableHead>
              <TableHead>وضعیت</TableHead>
              <TableHead>دسته‌بندی‌ها</TableHead>
              <TableHead>برندها</TableHead>
              <TableHead>تاریخ ثبت</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((supplier) => {
              const categoryNames = uniqueCategoryNames(supplier).join("، ")
              const brandNames = uniqueBrandLabels(supplier).join("، ")

              return (
                <ClickableRow
                  key={supplier.id}
                  href={`/dashboard/suppliers/${supplier.id}`}
                >
                  <TableCell className="py-4">
                    <span dir="ltr" className="font-mono text-sm">
                      {supplier.vendor_id}
                    </span>
                  </TableCell>
                  <TableCell className="py-4">{supplier.name}</TableCell>
                  <TableCell className="py-4">
                    <StatusBadge status={supplier.status} />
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

type SupplierDirectoryTableProps = {
  suppliers: SupplierDirectoryRow[]
}

export function SupplierDirectoryTable({ suppliers }: SupplierDirectoryTableProps) {
  const [query, setQuery] = useState("")

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    if (!normalizedQuery) {
      return suppliers
    }

    return suppliers.filter((supplier) => {
      const categoryNames = directoryCategoryNames(supplier).join(" ")
      const brandNames = directoryBrandLabels(supplier).join(" ")

      return [supplier.vendor_id, supplier.name, categoryNames, brandNames]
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
              <TableHead>شناسه</TableHead>
              <TableHead>نام</TableHead>
              <TableHead>دسته‌بندی‌ها</TableHead>
              <TableHead>برندها</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((supplier) => {
              const categoryNames = directoryCategoryNames(supplier).join("، ")
              const brandNames = directoryBrandLabels(supplier).join("، ")

              return (
                <ClickableRow
                  key={supplier.id}
                  href={`/dashboard/suppliers/${supplier.id}`}
                >
                  <TableCell className="py-4">
                    <span dir="ltr" className="font-mono text-sm">
                      {supplier.vendor_id}
                    </span>
                  </TableCell>
                  <TableCell className="py-4">{supplier.name}</TableCell>
                  <TableCell className="py-4">{categoryNames || "—"}</TableCell>
                  <TableCell className="py-4">{brandNames || "—"}</TableCell>
                </ClickableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
