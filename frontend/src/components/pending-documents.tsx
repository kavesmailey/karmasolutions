"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export type PendingDocument = {
  key: string
  title: string
  expiry: string
  file: File | null
}

// Documents chosen on a new-company form; they are sent after the company is saved.
export function PendingDocuments({
  rows,
  onChange,
}: {
  rows: PendingDocument[]
  onChange: (rows: PendingDocument[]) => void
}) {
  function update(key: string, patch: Partial<PendingDocument>) {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  return (
    <section className="space-y-4 border-t pt-6">
      <h3 className="font-heading text-base font-bold">مدارک</h3>
      <p className="text-sm text-muted-foreground">PDF، JPG یا PNG، حداکثر ۵ مگابایت</p>

      {rows.map((row) => (
        <div key={row.key} className="space-y-2 rounded-lg border p-3">
          <Input
            value={row.title}
            onChange={(e) => update(row.key, { title: e.target.value })}
            placeholder="عنوان سند"
            aria-label="عنوان سند"
          />
          <Input
            value={row.expiry}
            onChange={(e) => update(row.key, { expiry: e.target.value })}
            placeholder="تاریخ انقضا: ۱۴۰۶/۰۳/۱۵ (اختیاری)"
            aria-label="تاریخ انقضا"
          />
          <Input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            onChange={(e) => update(row.key, { file: e.target.files?.[0] ?? null })}
            aria-label="فایل سند"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(rows.filter((other) => other.key !== row.key))}
          >
            حذف
          </Button>
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        onClick={() =>
          onChange([...rows, { key: crypto.randomUUID(), title: "", expiry: "", file: null }])
        }
      >
        افزودن مدرک
      </Button>
    </section>
  )
}
