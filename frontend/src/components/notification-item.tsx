"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { SupplierDecisionActions } from "@/components/supplier-decision-actions"
import { markNotificationRead } from "@/app/dashboard/actions"

export type Notification = {
  id: string
  type: string
  actor_email: string | null
  created_at: string
  supplier_id: string | null
  suppliers: {
    name: string
    rejection_reason: string | null
    status_reason: string | null
  } | null
}

export function NotificationItem({
  notification,
}: {
  notification: Notification
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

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

          {notification.type === "updated" && (
            <p>
              اطلاعات «{supplierName}» توسط {notification.actor_email} ویرایش شد
              و منتظر بررسی است.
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

          {notification.type === "needs_revision" && (
            <>
              <p>اطلاعات «{supplierName}» نیاز به اصلاح دارد.</p>
              <p className="text-muted-foreground">
                دلیل: {notification.suppliers?.status_reason}
              </p>
            </>
          )}

          {notification.type === "inactive" && (
            <>
              <p>شرکت «{supplierName}» غیرفعال شد.</p>
              <p className="text-muted-foreground">
                دلیل: {notification.suppliers?.status_reason}
              </p>
            </>
          )}

          <p className="text-xs text-muted-foreground">{date}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(notification.type === "submitted" ||
            notification.type === "updated") &&
            notification.supplier_id && (
            <Button nativeButton={false}
              variant="ghost"
              size="sm"
              render={
                <Link
                  href={`/dashboard/suppliers/${notification.supplier_id}?from=home`}
                />
              }
            >
              مشاهده جزئیات
            </Button>
          )}

          {(notification.type === "approved" ||
            notification.type === "rejected" ||
            notification.type === "needs_revision" ||
            notification.type === "inactive") && (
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

      {(notification.type === "submitted" ||
        notification.type === "updated") &&
        notification.supplier_id && (
        <div className="mt-3">
          <SupplierDecisionActions supplierId={notification.supplier_id} />
        </div>
      )}

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
