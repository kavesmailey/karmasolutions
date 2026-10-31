"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import {
  mapRpcError,
  prepareSupplierInput,
  type SupplierFormField,
  type SupplierInput,
} from "@/lib/supplier-save"

export type RegisterSupplierResult = {
  error: string | null
  field?: SupplierFormField
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Self-registration of a vendor company. All writes happen inside the
// register_supplier database function; this action never inserts brands or
// any other row directly.
export async function registerSupplier(
  input: SupplierInput,
): Promise<RegisterSupplierResult> {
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

  if (roleRow?.role !== "vendor") {
    return { error: "فقط تأمین‌کننده می‌تواند ثبت‌نام کند." }
  }

  const loginEmail = (input.login?.email ?? "").trim()
  if (!loginEmail) {
    return { error: "وارد کردن ایمیل الزامی است.", field: "loginEmail" }
  }
  if (!EMAIL_RE.test(loginEmail)) {
    return { error: "ایمیل معتبر نیست.", field: "loginEmail" }
  }

  if (input.offerings.length === 0) {
    return { error: "لطفاً حداقل یک برند و دسته‌بندی اضافه کنید." }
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

  const { error } = await supabase.rpc("register_supplier", {
    p_supplier: prepared.data.supplier,
    p_locations: prepared.data.locations,
    p_contacts: prepared.data.contacts,
    p_offerings: offerings,
    p_email: loginEmail,
  })

  if (error) {
    switch (error.code) {
      case "P0003":
        // already registered: nothing to do here
        redirect("/dashboard")
      case "P0004":
        return { error: "شماره موبایل حساب شما معتبر نیست." }
      case "P0005":
        return { error: "نام برند را وارد کنید.", field: undefined }
      case "P0006":
        return { error: "نام برند نباید بیشتر از ۱۰۰ نویسه باشد." }
      case "P0007":
        return { error: "حداکثر ۳۰ مورد برند و دسته‌بندی می‌توان ثبت کرد." }
      case "P0008":
        return { error: "در هر ثبت‌نام حداکثر ۱۰ برند جدید می‌توان اضافه کرد." }
      case "42501":
        return { error: "فقط تأمین‌کننده می‌تواند ثبت‌نام کند." }
    }
    return mapRpcError(error)
  }

  redirect("/dashboard")
}
