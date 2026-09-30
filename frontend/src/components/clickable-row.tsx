"use client"

import { useRouter } from "next/navigation"
import { TableRow } from "@/components/ui/table"

type ClickableRowProps = React.ComponentProps<typeof TableRow> & {
  href: string
}

export function ClickableRow({ href, className, ...props }: ClickableRowProps) {
  const router = useRouter()

  return (
    <TableRow
      className={`cursor-pointer ${className ?? ""}`}
      onClick={() => router.push(href)}
      {...props}
    />
  )
}
