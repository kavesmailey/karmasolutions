import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { SupplierForm } from "@/components/supplier-form"

// 989121234567 -> 09121234567
function toLocalMobile(phone: string | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "")
  return /^989\d{9}$/.test(digits) ? `0${digits.slice(2)}` : digits
}

export default async function RegisterSupplierPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/vendor")
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  if (roleRow?.role !== "vendor") {
    redirect("/dashboard")
  }

  // RLS lets a vendor see only their own company, so any row means "already registered".
  const { data: existing } = await supabase
    .from("suppliers")
    .select("id")
    .limit(1)

  if (existing && existing.length > 0) {
    redirect("/dashboard")
  }

  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, parent_id, slug")
    .order("parent_id", { ascending: true })
    .order("name", { ascending: true })

  const { data: brands } = await supabase
    .from("brands")
    .select("id, name_fa, name_en")
    .order("name_fa", { ascending: true })

  return (
    <main className="mx-auto max-w-2xl p-6">
      <SupplierForm
        categories={categories ?? []}
        brands={brands ?? []}
        userId={user.id}
        isAdmin={false}
        mode="register"
        verifiedPhone={toLocalMobile(user.phone)}
      />
    </main>
  )
}
