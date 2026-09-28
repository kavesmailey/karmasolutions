"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { normalizeBrandName } from "@/lib/brand-names"
import type { SelectedBrand } from "@/components/brand-picker"

export type CreateSupplierInput = {
  name: string
  description: string
  phone: string
  email: string
  website: string
  address: string
  categoryIds: string[]
  brands: SelectedBrand[]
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

  const brandIds = new Set<string>()

  for (const brand of input.brands) {
    if (brand.kind === "existing") {
      brandIds.add(brand.id)
      continue
    }

    const nameFa = normalizeBrandName(brand.name_fa)
    const nameEn = normalizeBrandName(brand.name_en)

    const { data: existingBrand, error: lookupError } = await supabase
      .from("brands")
      .select("id")
      .or(
        [
          nameFa ? `name_fa.eq.${nameFa}` : null,
          nameEn ? `name_en.ilike.${escapeLike(nameEn)}` : null,
        ]
          .filter(Boolean)
          .join(","),
      )
      .maybeSingle()

    if (lookupError) {
      await supabase.from("suppliers").delete().eq("id", supplier.id)
      return { error: lookupError.message }
    }

    if (existingBrand) {
      brandIds.add(existingBrand.id)
      continue
    }

    const { data: createdBrand, error: brandError } = await supabase
      .from("brands")
      .insert({
        name_fa: nameFa || null,
        name_en: nameEn || null,
      })
      .select("id")
      .single()

    if (brandError) {
      if (brandError.code === "23505") {
        const { data: retryBrand } = await supabase
          .from("brands")
          .select("id")
          .or(
            [
              nameFa ? `name_fa.eq.${nameFa}` : null,
              nameEn ? `name_en.ilike.${escapeLike(nameEn)}` : null,
            ]
              .filter(Boolean)
              .join(","),
          )
          .maybeSingle()

        if (retryBrand) {
          brandIds.add(retryBrand.id)
          continue
        }
      }

      await supabase.from("suppliers").delete().eq("id", supplier.id)
      return { error: brandError.message }
    }

    brandIds.add(createdBrand.id)
  }

  if (brandIds.size > 0) {
    const { error: brandLinksError } = await supabase
      .from("supplier_brands")
      .insert(
        [...brandIds].map((brandId) => ({
          supplier_id: supplier.id,
          brand_id: brandId,
        })),
      )

    if (brandLinksError) {
      await supabase.from("suppliers").delete().eq("id", supplier.id)
      return { error: brandLinksError.message }
    }
  }

  redirect("/dashboard")
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, (char) => `\\${char}`)
}
