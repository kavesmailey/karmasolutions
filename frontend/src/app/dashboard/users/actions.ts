"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"

export type SetRoleResult = {
  error: string | null
}

const ASSIGNABLE_ROLES = ["admin", "editor", "viewer"]

const ERROR_MESSAGES: Record<string, string> = {
  "42501": "فقط ادمین می‌تواند نقش را تغییر دهد.",
  P0020: "نقش انتخاب‌شده معتبر نیست.",
  P0021: "نقش خودت را نمی‌توانی تغییر بدهی.",
  P0022: "کاربر پیدا نشد.",
  P0023: "نقش تأمین‌کننده از اینجا قابل تغییر نیست.",
}

export async function setUserRole(
  userId: string,
  role: string,
): Promise<SetRoleResult> {
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return { error: ERROR_MESSAGES.P0020 }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("set_user_role", {
    p_user_id: userId,
    p_role: role,
  })

  if (error) {
    return { error: ERROR_MESSAGES[error.code] ?? "تغییر نقش انجام نشد." }
  }

  revalidatePath("/dashboard/users")
  return { error: null }
}
