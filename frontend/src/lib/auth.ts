import { createClient } from "@/lib/supabase/server"

export type CurrentUserWithRole = {
  userId: string
  email: string
  phone: string
  role: string | null
}

export async function getCurrentUserWithRole(): Promise<CurrentUserWithRole | null> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  return {
    userId: user.id,
    email: user.email ?? "",
    phone: user.phone ?? "",
    role: roleRow?.role ?? null,
  }
}
