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
