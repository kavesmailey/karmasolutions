"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { SupplierDecisionActions } from "@/components/supplier-decision-actions"
import { markNotificationRead } from "@/app/dashboard/actions"
import { createClient } from "@/lib/supabase/client"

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

type ChangeLog = {
  id: string
  created_at: string
  changes: {
    fields?: { field: string; before: unknown; after: unknown }[]
    added?: Record<string, Record<string, string>[]>
    removed?: Record<string, Record<string, string>[]>
  }
}

const FIELD_LABELS: Record<string, string> = {
  description: "توضیحات",
  email: "ایمیل شرکت",
  website: "وب‌سایت",
  registration_number: "شماره ثبت",
  registration_year: "سال ثبت",
  activity_types: "حیطه فعالیت",
}

const ACTIVITY_LABELS: Record<string, string> = {
  production: "تولید",
  supply: "تأمین",
}

const CONTACT_LABELS: Record<string, string> = {
  ceo: "مدیرعامل",
  board_member: "عضو هیئت‌مدیره",
  sales_manager: "مدیر فروش",
  technical_manager: "مدیر فنی",
}

function formatFieldValue(field: string, value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        field === "activity_types" ? (ACTIVITY_LABELS[String(item)] ?? String(item)) : String(item),
      )
      .join("، ")
  }
  return value === null || value === undefined ? "" : String(value)
}

function describeItem(group: string, item: Record<string, string>): string {
  if (group === "locations") {
    const kind = item.kind === "head_office" ? "دفتر مرکزی" : "کارخانه"
    return [kind, item.address, item.phone].filter(Boolean).join(" | ")
  }
  if (group === "contacts") {
    const role = CONTACT_LABELS[item.role] ?? item.role
    return [role, item.full_name, item.phone].filter(Boolean).join(" | ")
  }
  const brand =
    item.brand_fa && item.brand_en
      ? `${item.brand_fa} (${item.brand_en})`
      : item.brand_fa || item.brand_en
  return [item.category, brand].filter(Boolean).join(" — ")
}

const GROUP_LABELS: Record<string, string> = {
  locations: "آدرس",
  contacts: "فرد",
  offerings: "برند و دسته‌بندی",
}

function changeLines(logs: ChangeLog[]): string[] {
  const lines: string[] = []
  for (const log of logs) {
    for (const f of log.changes.fields ?? []) {
      const label = FIELD_LABELS[f.field] ?? f.field
      const before = formatFieldValue(f.field, f.before)
      const after = formatFieldValue(f.field, f.after)
      lines.push(
        before
          ? `${label}: از «${before}» به «${after}»`
          : `${label} پر شد: «${after}»`,
      )
    }
    for (const [group, items] of Object.entries(log.changes.added ?? {})) {
      for (const item of items) {
        lines.push(`${GROUP_LABELS[group] ?? group} اضافه شد: ${describeItem(group, item)}`)
      }
    }
    for (const [group, items] of Object.entries(log.changes.removed ?? {})) {
      for (const item of items) {
        lines.push(`${GROUP_LABELS[group] ?? group} حذف شد: ${describeItem(group, item)}`)
      }
    }
  }
  return lines
}

export function NotificationItem({
  notification,
}: {
  notification: Notification
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [changes, setChanges] = useState<ChangeLog[]>([])

  // The notice is created at the first edit; later edits while the company
  // is still waiting for review add log rows but no new notice, so show every
  // log row from the notice onwards.
  useEffect(() => {
    if (notification.type !== "updated" || !notification.supplier_id) {
      return
    }
    let cancelled = false
    createClient()
      .from("supplier_change_log")
      .select("id, created_at, changes")
      .eq("supplier_id", notification.supplier_id)
      .gte("created_at", notification.created_at)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setChanges((data ?? []) as unknown as ChangeLog[])
        }
      })
    return () => {
      cancelled = true
    }
  }, [notification.type, notification.supplier_id, notification.created_at])

  const changeList = changeLines(changes)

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

          {notification.type === "updated" && changeList.length > 0 && (
            <div className="space-y-1">
              <p className="font-medium">تغییرات:</p>
              <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
                {changeList.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            </div>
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

          {notification.type === "document_submitted" && (
            <p>«{supplierName}» سند جدید فرستاده و منتظر بررسی است.</p>
          )}

          {notification.type === "document_approved" && (
            <p>مدرک «{supplierName}» تأیید شد.</p>
          )}

          {notification.type === "document_rejected" && (
            <p>مدرک «{supplierName}» رد شد. در «اطلاعات من» ببینید.</p>
          )}

          <p className="text-xs text-muted-foreground">{date}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {(notification.type === "submitted" ||
            notification.type === "updated" ||
            notification.type === "document_submitted") &&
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
            notification.type === "inactive" ||
            notification.type === "document_approved" ||
            notification.type === "document_rejected") && (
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

      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}
