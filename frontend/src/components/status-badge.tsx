import { Badge } from "@/components/ui/badge"

export const statusStyles: Record<string, { label: string; className: string }> = {
  published: { label: "منتشرشده", className: "bg-success text-foreground" },
  pending_review: { label: "در حال بررسی", className: "bg-warning text-foreground" },
  rejected: { label: "رد شده", className: "bg-destructive text-white" },
  draft: { label: "پیش‌نویس", className: "bg-muted text-muted-foreground" },
  needs_revision: { label: "نیازمند اصلاح", className: "bg-info text-white" },
  inactive: { label: "غیرفعال", className: "bg-muted-foreground text-white" },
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
