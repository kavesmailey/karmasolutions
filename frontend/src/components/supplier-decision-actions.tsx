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
    <>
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

      {isRejecting && (
        <div className="mt-3 w-full space-y-2">
          <label className="text-sm font-medium" htmlFor="rejection-reason">
            دلیل رد
          </label>
          <Textarea
            id="rejection-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex items-center gap-2">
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

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </>
  )
}
