"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import {
  mapRpcError,
  prepareSupplierInput,
  type SupplierFormField,
  type SupplierInput,
} from "@/lib/supplier-save"

export type UpdateMySupplierResult = {
  error: string | null
  field?: SupplierFormField
}

// A vendor edits their own company. Every rule (locked fields, fill-only-if-
// empty, back to pending_review, admin notice) is enforced inside the
// update_my_supplier database function; this action only validates the
// input shape and maps errors to Persian messages.
export async function updateMySupplier(
  input: SupplierInput,
): Promise<UpdateMySupplierResult> {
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
    return { error: "فقط تأمین‌کننده می‌تواند اطلاعات شرکت خود را ویرایش کند." }
  }

  if (input.offerings.length === 0) {
    return { error: "لطفاً حداقل یک برند و دسته‌بندی ثبت کنید." }
  }

  const prepared = prepareSupplierInput(input, false)
  if (!prepared.ok) {
    return { error: prepared.error, field: prepared.field }
  }

  const offerings = input.offerings.map((offering) =>
    offering.brand.kind === "existing"
      ? { brand_id: offering.brand.id, category_id: offering.category_id }
      : {
          brand_name_fa: offering.brand.name_fa,
          brand_name_en: offering.brand.name_en,
          category_id: offering.category_id,
        },
  )

  const { error } = await supabase.rpc("update_my_supplier", {
    p_supplier: prepared.data.supplier,
    p_locations: prepared.data.locations,
    p_contacts: prepared.data.contacts,
    p_offerings: offerings,
  })

  if (error) {
    switch (error.code) {
      case "P0009":
        redirect("/dashboard/register")
      case "P0010":
        return {
          error:
            "شرکت شما غیرفعال است و فقط ادمین می‌تواند آن را تغییر دهد.",
        }
      case "P0011":
        return { error: "تغییری برای ثبت وجود ندارد." }
      case "P0014":
        return { error: "لطفاً حداقل یک برند و دسته‌بندی ثبت کنید." }
      case "P0005":
        return { error: "نام برند را وارد کنید." }
      case "P0006":
        return { error: "نام برند نباید بیشتر از ۱۰۰ نویسه باشد." }
      case "P0007":
        return { error: "حداکثر ۳۰ مورد برند و دسته‌بندی می‌توان ثبت کرد." }
      case "P0008":
        return { error: "در هر ویرایش حداکثر ۱۰ برند جدید می‌توان اضافه کرد." }
      case "P0012":
        return { error: "حداکثر ۲۰ آدرس می‌توان ثبت کرد." }
      case "P0013":
        return { error: "حداکثر ۵۰ نفر می‌توان ثبت کرد." }
      case "42501":
        return {
          error: "فقط تأمین‌کننده می‌تواند اطلاعات شرکت خود را ویرایش کند.",
        }
    }
    return mapRpcError(error)
  }

  redirect("/dashboard/my-company")
}
