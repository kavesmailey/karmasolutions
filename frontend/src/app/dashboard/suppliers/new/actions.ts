"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"

export type CreateSupplierInput = {
  name: string
  description: string
  phone: string
  email: string
  website: string
  address: string
  categoryIds: string[]
}

export type CreateSupplierResult = {
  error: string | null
}

export async function createSupplier(
  input: CreateSupplierInput,
): Promise<CreateSupplierResult> {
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
    return { error: "شما اجازه ایجاد تأمین‌کننده را ندارید." }
  }

  const name = input.name.trim()
  if (!name) {
    return { error: "وارد کردن نام الزامی است." }
  }

  const { data: supplier, error: supplierError } = await supabase
    .from("suppliers")
    .insert({
      name,
      description: input.description.trim() || null,
      phone: input.phone.trim() || null,
      email: input.email.trim() || null,
      website: input.website.trim() || null,
      address: input.address.trim() || null,
      created_by: user.id,
    })
    .select("id")
    .single()

  if (supplierError || !supplier) {
    return { error: supplierError?.message ?? "ایجاد تأمین‌کننده ناموفق بود." }
  }

  if (input.categoryIds.length > 0) {
    const { error: linksError } = await supabase
      .from("supplier_categories")
      .insert(
        input.categoryIds.map((categoryId) => ({
          supplier_id: supplier.id,
          category_id: categoryId,
        })),
      )

    if (linksError) {
      // Compensating rollback: remove the supplier we just created so we
      // don't leave a partial record with no categories.
      await supabase.from("suppliers").delete().eq("id", supplier.id)
      return { error: linksError.message }
    }
  }

  redirect("/dashboard")
}
