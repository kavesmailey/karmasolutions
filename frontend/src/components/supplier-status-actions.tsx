"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { changeSupplierStatus } from "@/app/dashboard/actions"
import {
  REASON_REQUIRED_STATUSES,
  STATUS_CHANGE_TARGETS,
  type SupplierStatus,
} from "@/lib/supplier-status"

const TARGET_LABELS: Record<SupplierStatus, string> = {
  draft: "پیش‌نویس",
  pending_review: "در انتظار بررسی",
  published: "فعال‌سازی مجدد",
  rejected: "رد شده",
  needs_revision: "نیازمند اصلاح",
  inactive: "غیرفعال کردن",
}

export function SupplierStatusActions({
  supplierId,
  currentStatus,
}: {
  supplierId: string
  currentStatus: SupplierStatus
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [pendingTarget, setPendingTarget] = useState<SupplierStatus | null>(null)
  const [reason, setReason] = useState("")

  const targets = STATUS_CHANGE_TARGETS[currentStatus] ?? []

  function run(target: SupplierStatus, reasonText: string) {
    setError(null)
    startTransition(async () => {
      const result = await changeSupplierStatus(supplierId, target, reasonText)
      setError(result.error)
      if (!result.error) {
        setPendingTarget(null)
        setReason("")
      }
    })
  }

  function handleClick(target: SupplierStatus) {
    if (REASON_REQUIRED_STATUSES.includes(target)) {
      setError(null)
      setPendingTarget(target)
      setReason("")
      return
    }
    run(target, "")
  }

  return (
    <div className="w-full">
      {pendingTarget === null && (
        <div className="flex items-center gap-2">
          {targets.map((target) => (
            <Button
              key={target}
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => handleClick(target)}
            >
              {TARGET_LABELS[target]}
            </Button>
          ))}
        </div>
      )}

      {pendingTarget !== null && (
        <div className="w-full rounded-xl border bg-background focus-within:ring-3 focus-within:ring-ring/50">
          <Textarea
            id="status-change-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="دلیل را بنویسید..."
            autoFocus
            className="min-h-28 w-full border-0 shadow-none focus-visible:ring-0"
          />
          <div className="flex items-center justify-end gap-2 p-2">
            <Button
              size="sm"
              disabled={isPending || reason.trim() === ""}
              onClick={() => run(pendingTarget, reason)}
            >
              ثبت
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setPendingTarget(null)
                setReason("")
              }}
            >
              انصراف
            </Button>
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}
