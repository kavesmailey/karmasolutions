"use client"

import { useState, useTransition } from "react"
import { setUserRole } from "@/app/dashboard/users/actions"

type Props = {
  userId: string
  role: string | null
}

const OPTIONS = [
  { value: "admin", label: "ادمین" },
  { value: "editor", label: "ویرایشگر" },
  { value: "viewer", label: "بیننده" },
]

export function UserRoleSelect({ userId, role }: Props) {
  const [value, setValue] = useState(role ?? "")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleChange(next: string) {
    const previous = value
    setValue(next)
    setError(null)
    startTransition(async () => {
      const result = await setUserRole(userId, next)
      if (result.error) {
        setValue(previous)
        setError(result.error)
      }
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <select
        value={value}
        disabled={isPending}
        onChange={(event) => handleChange(event.target.value)}
        className="h-9 rounded-lg border bg-background px-2 text-sm disabled:opacity-50"
      >
        {value === "" && (
          <option value="" disabled>
            بدون نقش
          </option>
        )}
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="rounded-md bg-destructive px-2 py-1 text-xs font-bold text-white">
          {error}
        </p>
      )}
    </div>
  )
}
