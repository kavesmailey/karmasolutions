import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { SupplierForm } from "@/components/supplier-form"

export default async function NewSupplierPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!roleRow || (roleRow.role !== "admin" && roleRow.role !== "editor")) {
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
        isAdmin={roleRow.role === "admin"}
      />
    </main>
  )
}
