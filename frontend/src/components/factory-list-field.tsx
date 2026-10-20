"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type FactoryRow = {
  address: string
  phone: string
}

type FactoryListFieldProps = {
  rows: FactoryRow[]
  onChange: (rows: FactoryRow[]) => void
}

export function FactoryListField({ rows, onChange }: FactoryListFieldProps) {
  function updateRow(index: number, patch: Partial<FactoryRow>) {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function removeRow(index: number) {
    onChange(rows.filter((_, i) => i !== index))
  }

  function addRow() {
    onChange([...rows, { address: "", phone: "" }])
  }

  return (
    <div className="space-y-3">
      <Label>کارخانه‌ها</Label>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          هنوز کارخانه‌ای اضافه نشده است.
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                id={`factory-address-${index}`}
                value={row.address}
                onChange={(e) => updateRow(index, { address: e.target.value })}
                placeholder="آدرس کارخانه"
              />
              <Input
                id={`factory-phone-${index}`}
                value={row.phone}
                onChange={(e) => updateRow(index, { phone: e.target.value })}
                placeholder="تلفن کارخانه"
                dir="ltr"
                inputMode="tel"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeRow(index)}
                aria-label="حذف"
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Button type="button" variant="outline" size="sm" onClick={addRow}>
        افزودن کارخانه
      </Button>
    </div>
  )
}
