"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  approveSupplier,
  markNotificationRead,
  rejectSupplier,
} from "@/app/dashboard/actions"

type Notification = {
  id: string
  type: string
  actor_email: string | null
  created_at: string
  supplier_id: string | null
  suppliers: {
    name: string
    rejection_reason: string | null
  } | null
}

export function NotificationItem({
  notification,
}: {
  notification: Notification
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isRejecting, setIsRejecting] = useState(false)
  const [reason, setReason] = useState("")

  const supplierName = notification.suppliers?.name ?? ""
  const date = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "medium",
  }).format(new Date(notification.created_at))

  function run(action: () => Promise<{ error: string | null }>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      setError(result.error)
    })
  }

  return (
    <div className="border-b py-4 last:border-b-0">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 text-sm">
          {notification.type === "submitted" && (
            <p>
              «{supplierName}» توسط {notification.actor_email} ثبت شد و منتظر
              بررسی است.
            </p>
          )}

          {notification.type === "approved" && (
            <p>تامین‌کننده «{supplierName}» تایید شد.</p>
          )}

          {notification.type === "rejected" && (
            <>
              <p>تامین‌کننده «{supplierName}» رد شد.</p>
              <p className="text-muted-foreground">
                دلیل: {notification.suppliers?.rejection_reason}
              </p>
            </>
          )}

          <p className="text-xs text-muted-foreground">{date}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {notification.type === "submitted" && notification.supplier_id && (
            <>
              <Button
                variant="ghost"
                size="sm"
                render={
                  <Link
                    href={`/dashboard/suppliers/${notification.supplier_id}`}
                  />
                }
              >
                مشاهده جزئیات
              </Button>
              <Button
                size="sm"
                disabled={isPending}
                onClick={() =>
                  run(() => approveSupplier(notification.supplier_id!))
                }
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
            </>
          )}

          {(notification.type === "approved" ||
            notification.type === "rejected") && (
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() =>
                run(() => markNotificationRead(notification.id))
              }
            >
              خوانده شد
            </Button>
          )}
        </div>
      </div>

      {isRejecting && (
        <div className="mt-3 space-y-2">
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
              onClick={() =>
                run(() => rejectSupplier(notification.supplier_id!, reason))
              }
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
    </div>
  )
}
