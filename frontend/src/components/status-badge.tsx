import { Badge } from "@/components/ui/badge"

export const statusStyles: Record<string, { label: string; className: string }> = {
  published: { label: "منتشرشده", className: "bg-green-600 text-white" },
  pending_review: { label: "در حال بررسی", className: "bg-orange-500 text-white" },
  rejected: { label: "رد شده", className: "bg-red-600 text-white" },
  draft: { label: "پیش‌نویس", className: "bg-muted text-muted-foreground" },
  needs_revision: { label: "نیازمند اصلاح", className: "bg-purple-600 text-white" },
  inactive: { label: "غیرفعال", className: "bg-gray-500 text-white" },
}

const fallbackStyle = statusStyles.draft

type StatusBadgeProps = {
  status: string
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const style = statusStyles[status] ?? {
    label: status,
    className: fallbackStyle.className,
  }

  return <Badge className={style.className}>{style.label}</Badge>
}
