export const SUPPLIER_STATUSES = [
  "draft",
  "pending_review",
  "published",
  "rejected",
  "needs_revision",
  "inactive",
] as const

export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number]

export function isSupplierStatus(value: unknown): value is SupplierStatus {
  return (
    typeof value === "string" &&
    (SUPPLIER_STATUSES as readonly string[]).includes(value)
  )
}

export const STATUS_CHANGE_TARGETS: Partial<
  Record<SupplierStatus, readonly SupplierStatus[]>
> = {
  published: ["needs_revision", "inactive"],
  needs_revision: ["published"],
  inactive: ["published"],
}

export const REASON_REQUIRED_STATUSES: readonly SupplierStatus[] = [
  "needs_revision",
  "inactive",
]
