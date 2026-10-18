import Link from "next/link"
import { Button } from "@/components/ui/button"
import { statusStyles } from "@/components/status-badge"
import { SUPPLIER_STATUSES, type SupplierStatus } from "@/lib/supplier-status"

type StatusFilterProps = {
  currentStatus: SupplierStatus | null
}

export function StatusFilter({ currentStatus }: StatusFilterProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant={currentStatus === null ? "default" : "outline"}
        size="sm"
        nativeButton={false} render={<Link href="/dashboard/suppliers" />}
      >
        همه
      </Button>
      {SUPPLIER_STATUSES.map((status) => (
        <Button
          key={status}
          variant={currentStatus === status ? "default" : "outline"}
          size="sm"
          nativeButton={false} render={<Link href={`/dashboard/suppliers?status=${status}`} />}
        >
          {statusStyles[status].label}
        </Button>
      ))}
    </div>
  )
}
