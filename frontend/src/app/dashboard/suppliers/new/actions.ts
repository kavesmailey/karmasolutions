"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { normalizeBrandName } from "@/lib/brand-names"
import type { Offering } from "@/components/offering-picker"

export type CreateSupplierInput = {
  name: string
  description: string
  phone: string
  email: string
  website: string
  address: string
  offerings: Offering[]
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

  const offeringRows: {
    supplier_id: string
    brand_id: string
    category_id: string
  }[] = []

  for (const offering of input.offerings) {
    let brandId: string

    if (offering.brand.kind === "existing") {
      brandId = offering.brand.id
    } else {
      const nameFa = normalizeBrandName(offering.brand.name_fa)
      const nameEn = normalizeBrandName(offering.brand.name_en)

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
        brandId = existingBrand.id
      } else {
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
              brandId = retryBrand.id
            } else {
              await supabase.from("suppliers").delete().eq("id", supplier.id)
              return { error: brandError.message }
            }
          } else {
            await supabase.from("suppliers").delete().eq("id", supplier.id)
            return { error: brandError.message }
          }
        } else {
          brandId = createdBrand.id
        }
      }
    }

    offeringRows.push({
      supplier_id: supplier.id,
      brand_id: brandId,
      category_id: offering.category_id,
    })
  }

  const { error: offeringsError } = await supabase
    .from("supplier_offerings")
    .insert(offeringRows)

  if (offeringsError) {
    await supabase.from("suppliers").delete().eq("id", supplier.id)
    return { error: offeringsError.message }
  }

  redirect("/dashboard")
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, (char) => `\\${char}`)
}
