"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { approveSupplier, rejectSupplier } from "@/app/dashboard/actions"

export function SupplierDecisionActions({
  supplierId,
}: {
  supplierId: string
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isRejecting, setIsRejecting] = useState(false)
  const [reason, setReason] = useState("")

  function run(action: () => Promise<{ error: string | null }>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      setError(result.error)
    })
  }

  return (
    <div className="w-full">
      {!isRejecting && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            disabled={isPending}
            onClick={() => run(() => approveSupplier(supplierId))}
          >
            تایید
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => setIsRejecting(true)}
          >
            رد
          </Button>
        </div>
      )}

      {isRejecting && (
        <div className="w-full rounded-xl border bg-background focus-within:ring-3 focus-within:ring-ring/50">
          <Textarea
            id="rejection-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="دلیل رد را بنویسید..."
            autoFocus
            className="min-h-28 w-full border-0 shadow-none focus-visible:ring-0"
          />
          <div className="flex items-center justify-end gap-2 p-2">
            <Button
              size="sm"
              disabled={isPending || reason.trim() === ""}
              onClick={() => run(() => rejectSupplier(supplierId, reason))}
            >
              ثبت رد
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setIsRejecting(false)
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
