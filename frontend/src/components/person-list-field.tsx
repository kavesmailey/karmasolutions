"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type PersonRow = {
  fullName: string
  phone: string
}

type PersonListFieldProps = {
  label: string
  addLabel: string
  idPrefix: string
  rows: PersonRow[]
  onChange: (rows: PersonRow[]) => void
}

export function PersonListField({
  label,
  addLabel,
  idPrefix,
  rows,
  onChange,
}: PersonListFieldProps) {
  function updateRow(index: number, patch: Partial<PersonRow>) {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function removeRow(index: number) {
    onChange(rows.filter((_, i) => i !== index))
  }

  function addRow() {
    onChange([...rows, { fullName: "", phone: "" }])
  }

  return (
    <div className="space-y-3">
      <Label>{label}</Label>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          هنوز موردی اضافه نشده است.
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                id={`${idPrefix}-name-${index}`}
                value={row.fullName}
                onChange={(e) => updateRow(index, { fullName: e.target.value })}
                placeholder="نام و نام خانوادگی"
              />
              <Input
                id={`${idPrefix}-phone-${index}`}
                value={row.phone}
                onChange={(e) => updateRow(index, { phone: e.target.value })}
                placeholder="تلفن"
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
        {addLabel}
      </Button>
    </div>
  )
}
